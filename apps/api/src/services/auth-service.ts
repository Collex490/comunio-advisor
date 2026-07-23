import { createHash, randomBytes } from "node:crypto";
import type { ChangeOwnPasswordRequest, CompleteInviteRegistrationRequest, CreateInviteRequest, UserSummary, LoginRequest, RegisterRequest } from "@comunio/contracts";
import { AppError } from "../errors.js";
import type { AuthRepository } from "../repositories/auth-repository.js";
import { PasswordService } from "../security/password.js";
import { SessionTokenService } from "../security/session-token.js";

export type AuthResult = { user: UserSummary; sessionToken: string };
const NORMAL_USER_LIMIT = 3;

export class AuthService {
  private readonly passwords: PasswordService;
  private readonly tokens: SessionTokenService;

  constructor(
    private readonly repository: AuthRepository,
    passwordHashRounds: number,
    sessionSecret: string,
    private readonly sessionTtlSeconds: number
  ) {
    this.passwords = new PasswordService(passwordHashRounds);
    this.tokens = new SessionTokenService(sessionSecret);
  }

  async register(input: RegisterRequest): Promise<AuthResult> {
    const passwordHash = await this.passwords.hash(input.password);
    const row = this.repository.createUserWithTeam({
      displayName: input.displayName,
      email: input.email,
      passwordHash
    });
    this.repository.recordLogin(row.id);
    return this.startSession(this.repository.toSummary(row));
  }

  createInvite(admin: UserSummary, input: CreateInviteRequest, origin: string): { invite: import("@comunio/contracts").Invite; inviteUrl: string; token: string } {
    this.requireAdmin(admin);
    if (this.repository.countActiveNormalUsers() >= NORMAL_USER_LIMIT) {
      throw new AppError(409, "USER_LIMIT_REACHED", "Das Benutzerlimit ist erreicht.");
    }
    const token = randomBytes(32).toString("base64url");
    const invite = this.repository.createInvite({
      tokenHash: this.inviteTokenHash(token),
      email: input.email?.trim().toLowerCase() ?? null,
      displayName: input.displayName?.trim() ?? null,
      expiresAt: new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000).toISOString(),
      createdBy: admin.id
    });
    return { invite, token, inviteUrl: `${origin.replace(/\/$/, "")}/invite/${token}` };
  }

  listInvites(admin: UserSummary) {
    this.requireAdmin(admin);
    return this.repository.listInvites();
  }

  validateInvite(token: string) {
    const invite = this.repository.getInviteByTokenHash(this.inviteTokenHash(token));
    return { status: invite?.status ?? "invalid" as const, invite };
  }

  revokeInvite(admin: UserSummary, inviteId: string) {
    this.requireAdmin(admin);
    return this.repository.revokeInvite(inviteId, admin.id);
  }

  listUsers(admin: UserSummary) {
    this.requireAdmin(admin);
    const activeUserCount = this.repository.countActiveNormalUsers();
    return { users: this.repository.listUsers(), activeUserCount, userLimit: 3 as const, freeSlots: Math.max(0, NORMAL_USER_LIMIT - activeUserCount) };
  }

  setUserStatus(admin: UserSummary, userId: string, status: "active" | "disabled") {
    this.requireAdmin(admin);
    if (admin.id === userId) throw new AppError(400, "SELF_DISABLE_FORBIDDEN", "Du kannst deinen eigenen Account hier nicht deaktivieren.");
    const target = this.repository.findUserById(userId);
    if (!target) throw new AppError(404, "USER_NOT_FOUND", "Benutzer nicht gefunden.");
    if (target.role === "superadmin") throw new AppError(403, "SUPERADMIN_PROTECTED", "Superadmins können hier nicht gesperrt werden.");
    return this.repository.setUserStatus(userId, status);
  }

  updateUserRole(admin: UserSummary, userId: string, role: "admin" | "user") {
    this.requireSuperadmin(admin);
    if (admin.id === userId) throw new AppError(400, "SELF_ROLE_CHANGE_FORBIDDEN", "Du kannst deine eigene Superadmin-Rolle nicht entfernen.");
    return this.repository.updateUserRole(userId, role);
  }

  async resetPassword(admin: UserSummary, userId: string, password: string) {
    this.requireAdmin(admin);
    const target = this.repository.findUserById(userId);
    if (!target) throw new AppError(404, "USER_NOT_FOUND", "Benutzer nicht gefunden.");
    if (target.role === "superadmin" && admin.role !== "superadmin") {
      throw new AppError(403, "SUPERADMIN_REQUIRED", "Nur Superadmins dürfen Superadmin-Passwörter zurücksetzen.");
    }
    const passwordHash = await this.passwords.hash(password);
    return this.repository.resetPassword(userId, passwordHash);
  }

  endUserSessions(admin: UserSummary, userId: string): void {
    this.requireAdmin(admin);
    if (admin.id === userId) throw new AppError(400, "SELF_SESSION_END_FORBIDDEN", "Du kannst deine eigene Sitzung hier nicht beenden.");
    if (!this.repository.findUserById(userId)) throw new AppError(404, "USER_NOT_FOUND", "Benutzer nicht gefunden.");
    this.repository.deleteSessionsForUser(userId);
  }

  async changeOwnPassword(user: UserSummary, input: ChangeOwnPasswordRequest): Promise<AuthResult> {
    const row = this.repository.findUserById(user.id);
    if (!row || row.status !== "active") throw new AppError(401, "UNAUTHENTICATED", "Anmeldung erforderlich.");
    if (!row.must_change_password) {
      if (!input.currentPassword) throw new AppError(400, "CURRENT_PASSWORD_REQUIRED", "Bitte gib dein aktuelles Passwort ein.");
      const valid = await this.passwords.verify(input.currentPassword, row.password_hash);
      if (!valid) throw new AppError(401, "INVALID_CREDENTIALS", "Das aktuelle Passwort ist ungültig.");
    }
    const passwordHash = await this.passwords.hash(input.newPassword);
    const updated = this.repository.changeOwnPassword(user.id, passwordHash);
    return this.startSession(updated);
  }

  async completeInviteRegistration(input: CompleteInviteRegistrationRequest): Promise<AuthResult> {
    const passwordHash = await this.passwords.hash(input.password);
    const result = this.repository.completeInviteRegistration({
      tokenHash: this.inviteTokenHash(input.token),
      displayName: input.displayName,
      email: input.email,
      passwordHash,
      userLimit: NORMAL_USER_LIMIT
    });
    return this.startSession(this.repository.toSummary(result.user));
  }

  async login(input: LoginRequest, currentToken?: string): Promise<AuthResult> {
    const row = this.repository.findUserByEmail(input.email);
    const valid = row
      ? await this.passwords.verify(input.password, row.password_hash)
      : await this.passwords.verifyForUnknownUser(input.password);
    if (!row || !valid || row.status !== "active") {
      throw new AppError(401, "INVALID_CREDENTIALS", "E-Mail-Adresse oder Passwort ist ungültig.");
    }
    if (currentToken) this.repository.deleteSession(this.tokens.hash(currentToken));
    return this.startSession(this.repository.toSummary(row));
  }

  authenticate(token?: string): UserSummary | null {
    if (!token) return null;
    const row = this.repository.findActiveSession(this.tokens.hash(token));
    return row ? this.repository.toSummary(row) : null;
  }

  logout(token?: string): void {
    if (token) this.repository.deleteSession(this.tokens.hash(token));
  }

  tokenHash(token: string): string {
    return this.tokens.hash(token);
  }

  private startSession(user: UserSummary): AuthResult {
    const session = this.tokens.create();
    this.repository.createSession({
      userId: user.id,
      tokenHash: session.tokenHash,
      ttlSeconds: this.sessionTtlSeconds
    });
    return { user, sessionToken: session.token };
  }

  private inviteTokenHash(token: string): string {
    return createHash("sha256").update(token, "utf8").digest("hex");
  }

  private requireAdmin(user: UserSummary): void {
    if (user.role !== "admin" && user.role !== "superadmin") throw new AppError(403, "ADMIN_REQUIRED", "Administratorrechte erforderlich.");
  }

  private requireSuperadmin(user: UserSummary): void {
    if (user.role !== "superadmin") throw new AppError(403, "SUPERADMIN_REQUIRED", "Superadminrechte erforderlich.");
  }
}
