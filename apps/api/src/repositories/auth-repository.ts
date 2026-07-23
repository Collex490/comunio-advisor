import { randomUUID } from "node:crypto";
import type { AdminUser, Invite, InviteStatus, UserSummary } from "@comunio/contracts";
import type { SqliteDatabase } from "../database/database.js";
import { AppError, NotFoundError } from "../errors.js";

export type UserRow = {
  id: string;
  email: string;
  normalized_email: string;
  password_hash: string;
  display_name: string;
  role: "superadmin" | "admin" | "user";
  status: "active" | "disabled";
  must_change_password: number;
  last_login_at: string | null;
  locked_at: string | null;
};

type InviteRow = {
  id: string;
  email: string | null;
  display_name: string | null;
  expires_at: string;
  created_at: string;
  created_by: string;
  created_by_email: string | null;
  created_by_display_name: string | null;
  created_by_role: "superadmin" | "user" | "admin" | null;
  created_by_status: "active" | "disabled" | null;
  used_at: string | null;
  used_by: string | null;
  used_by_email: string | null;
  used_by_display_name: string | null;
  used_by_role: "superadmin" | "user" | "admin" | null;
  used_by_status: "active" | "disabled" | null;
  revoked_at: string | null;
  revoked_by: string | null;
  revoked_by_email: string | null;
  revoked_by_display_name: string | null;
  revoked_by_role: "superadmin" | "user" | "admin" | null;
  revoked_by_status: "active" | "disabled" | null;
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export class AuthRepository {
  constructor(private readonly db: SqliteDatabase) {}

  findUserByEmail(email: string): UserRow | undefined {
    return this.db.prepare(`
      SELECT id, email, normalized_email, password_hash, display_name, role, status,
             must_change_password, last_login_at, locked_at
      FROM users WHERE normalized_email = ?
    `).get(normalizeEmail(email)) as UserRow | undefined;
  }

  findUserById(id: string): UserRow | undefined {
    return this.db.prepare(`
      SELECT id, email, normalized_email, password_hash, display_name, role, status,
             must_change_password, last_login_at, locked_at
      FROM users WHERE id = ?
    `).get(id) as UserRow | undefined;
  }

  listUsers(): AdminUser[] {
    return this.db.prepare(`
      SELECT id, email, display_name AS displayName, role, status,
             must_change_password AS mustChangePassword,
             created_at AS createdAt, updated_at AS updatedAt, last_login_at AS lastLoginAt, locked_at AS lockedAt
      FROM users ORDER BY role, display_name
    `).all().map((row) => ({ ...(row as Omit<AdminUser, "mustChangePassword"> & { mustChangePassword: number }), mustChangePassword: Boolean((row as { mustChangePassword: number }).mustChangePassword) })) as AdminUser[];
  }

  countActiveNormalUsers(): number {
    return (this.db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'user' AND status = 'active'")
      .get() as { count: number }).count;
  }

  setUserStatus(userId: string, status: "active" | "disabled"): UserSummary {
    const now = new Date().toISOString();
    const result = this.db.prepare("UPDATE users SET status = ?, locked_at = ?, updated_at = ? WHERE id = ? AND role != 'superadmin'")
      .run(status, status === "disabled" ? now : null, now, userId);
    if (result.changes === 0) throw new AppError(404, "USER_NOT_FOUND", "Benutzer nicht gefunden oder nicht änderbar.");
    if (status === "disabled") this.deleteSessionsForUser(userId);
    return this.toSummary(this.findUserById(userId)!);
  }

  updateUserRole(userId: string, role: "admin" | "user"): UserSummary {
    const now = new Date().toISOString();
    const result = this.db.prepare("UPDATE users SET role = ?, updated_at = ? WHERE id = ? AND role != 'superadmin'")
      .run(role, now, userId);
    if (result.changes === 0) throw new AppError(404, "USER_NOT_FOUND", "Benutzer nicht gefunden oder nicht änderbar.");
    return this.toSummary(this.findUserById(userId)!);
  }

  resetPassword(userId: string, passwordHash: string): UserSummary {
    const now = new Date().toISOString();
    const result = this.db.prepare("UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = ? WHERE id = ?")
      .run(passwordHash, now, userId);
    if (result.changes === 0) throw new AppError(404, "USER_NOT_FOUND", "Benutzer nicht gefunden.");
    this.deleteSessionsForUser(userId);
    return this.toSummary(this.findUserById(userId)!);
  }

  changeOwnPassword(userId: string, passwordHash: string): UserSummary {
    const now = new Date().toISOString();
    this.db.prepare("UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?")
      .run(passwordHash, now, userId);
    this.deleteSessionsForUser(userId);
    return this.toSummary(this.findUserById(userId)!);
  }

  countSuperadmins(): number {
    return (this.db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'superadmin' AND status = 'active'")
      .get() as { count: number }).count;
  }

  recordLogin(userId: string): void {
    this.db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?")
      .run(new Date().toISOString(), userId);
  }

  createUserWithTeam(input: { displayName: string; email: string; passwordHash: string }): UserRow {
    return this.db.transaction(() => {
      const league = this.db.prepare("SELECT id FROM leagues LIMIT 1").get() as { id: string } | undefined;
      if (!league) throw new NotFoundError("Keine Liga eingerichtet.");
      const normalizedEmail = normalizeEmail(input.email);
      if (this.findUserByEmail(normalizedEmail)) {
        throw new AppError(409, "EMAIL_ALREADY_REGISTERED", "Diese E-Mail-Adresse ist bereits registriert.");
      }

      const userId = randomUUID();
      const teamId = randomUUID();
      const now = new Date().toISOString();
      const teamName = this.uniqueTeamName(league.id, `${input.displayName.trim()} FC`);
      this.db.prepare(`
        INSERT INTO users
          (id, email, normalized_email, password_hash, display_name, role, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'user', 'active', ?, ?)
      `).run(userId, normalizedEmail, normalizedEmail, input.passwordHash, input.displayName.trim(), now, now);
      this.db.prepare(`
        INSERT INTO teams
          (id, league_id, user_id, name, external_user_id, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, NULL, 1, ?, ?)
      `).run(teamId, league.id, userId, teamName, now, now);
      this.db.prepare(`
        INSERT INTO budgets(id, user_id, team_id, amount_cents, observed_at, source, created_at)
        VALUES (?, ?, ?, 0, ?, 'registration', ?)
      `).run(randomUUID(), userId, teamId, now, now);
      return this.findUserById(userId)!;
    })();
  }

  createInvite(input: { tokenHash: string; email: string | null; displayName: string | null; expiresAt: string; createdBy: string }): Invite {
    const id = randomUUID();
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO user_invites(id, token_hash, email, display_name, expires_at, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, input.tokenHash, input.email, input.displayName, input.expiresAt, now, input.createdBy);
    return this.getInviteById(id)!;
  }

  listInvites(): Invite[] {
    return (this.db.prepare(this.inviteSelectSql("ORDER BY i.created_at DESC")).all() as InviteRow[])
      .map((row) => this.toInvite(row));
  }

  getInviteById(id: string): Invite | null {
    const row = this.db.prepare(this.inviteSelectSql("WHERE i.id = ?")).get(id) as InviteRow | undefined;
    return row ? this.toInvite(row) : null;
  }

  getInviteByTokenHash(tokenHash: string): Invite | null {
    const row = this.db.prepare(this.inviteSelectSql("WHERE i.token_hash = ?")).get(tokenHash) as InviteRow | undefined;
    return row ? this.toInvite(row) : null;
  }

  revokeInvite(inviteId: string, adminId: string): Invite {
    const now = new Date().toISOString();
    const result = this.db.prepare(`
      UPDATE user_invites SET revoked_at = ?, revoked_by = ?
      WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL
    `).run(now, adminId, inviteId);
    if (result.changes === 0) throw new AppError(404, "INVITE_NOT_ACTIVE", "Einladung wurde nicht gefunden oder ist nicht mehr aktiv.");
    return this.getInviteById(inviteId)!;
  }

  completeInviteRegistration(input: { tokenHash: string; displayName: string; email: string; passwordHash: string; userLimit: number }): { user: UserRow; invite: Invite } {
    return this.db.transaction(() => {
      const invite = this.getInviteByTokenHash(input.tokenHash);
      if (!invite || invite.status !== "active") throw new AppError(400, "INVITE_INVALID", "Dieser Einladungslink ist ungültig oder nicht mehr gültig.");
      if (this.countActiveNormalUsers() >= input.userLimit) {
        throw new AppError(409, "USER_LIMIT_REACHED", "Das Benutzerlimit ist erreicht.");
      }
      const normalizedEmail = normalizeEmail(input.email);
      if (this.findUserByEmail(normalizedEmail)) {
        throw new AppError(409, "EMAIL_ALREADY_REGISTERED", "Diese E-Mail-Adresse ist bereits registriert.");
      }
      const league = this.db.prepare("SELECT id FROM leagues LIMIT 1").get() as { id: string } | undefined;
      if (!league) throw new NotFoundError("Keine Liga eingerichtet.");
      const userId = randomUUID();
      const teamId = randomUUID();
      const now = new Date().toISOString();
      const teamName = this.uniqueTeamName(league.id, `${input.displayName.trim()} FC`);
      this.db.prepare(`
        INSERT INTO users
          (id, email, normalized_email, password_hash, display_name, role, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'user', 'active', ?, ?)
      `).run(userId, normalizedEmail, normalizedEmail, input.passwordHash, input.displayName.trim(), now, now);
      this.db.prepare(`
        INSERT INTO teams
          (id, league_id, user_id, name, external_user_id, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, NULL, 1, ?, ?)
      `).run(teamId, league.id, userId, teamName, now, now);
      this.db.prepare(`
        INSERT INTO budgets(id, user_id, team_id, amount_cents, observed_at, source, created_at)
        VALUES (?, ?, ?, 0, ?, 'invite_registration', ?)
      `).run(randomUUID(), userId, teamId, now, now);
      this.db.prepare("UPDATE user_invites SET used_at = ?, used_by = ? WHERE token_hash = ?")
        .run(now, userId, input.tokenHash);
      return { user: this.findUserById(userId)!, invite: this.getInviteByTokenHash(input.tokenHash)! };
    })();
  }

  createSession(input: { userId: string; tokenHash: string; ttlSeconds: number }): void {
    const now = new Date();
    this.db.prepare(`
      INSERT INTO sessions(id, user_id, token_hash, expires_at, created_at, last_seen_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(randomUUID(), input.userId, input.tokenHash,
      new Date(now.getTime() + input.ttlSeconds * 1000).toISOString(), now.toISOString(), now.toISOString());
  }

  findActiveSession(tokenHash: string): UserRow | undefined {
    const now = new Date().toISOString();
    const row = this.db.prepare(`
      SELECT u.id, u.email, u.normalized_email, u.password_hash, u.display_name, u.role, u.status,
             u.must_change_password, u.last_login_at, u.locked_at
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'
    `).get(tokenHash, now) as UserRow | undefined;
    if (!row) this.db.prepare("DELETE FROM sessions WHERE token_hash = ? AND expires_at <= ?").run(tokenHash, now);
    return row;
  }

  deleteSession(tokenHash: string): void {
    this.db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
  }

  deleteSessionsForUser(userId: string): void {
    this.db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
  }

  expireSession(tokenHash: string): void {
    this.db.prepare("UPDATE sessions SET expires_at = ? WHERE token_hash = ?")
      .run(new Date(Date.now() - 1000).toISOString(), tokenHash);
  }

  countSessionsForUser(userId: string): number {
    return (this.db.prepare("SELECT COUNT(*) AS count FROM sessions WHERE user_id = ?")
      .get(userId) as { count: number }).count;
  }

  toSummary(row: UserRow): UserSummary {
    return { id: row.id, email: row.email, displayName: row.display_name, role: row.role, status: row.status, mustChangePassword: Boolean(row.must_change_password) };
  }

  private inviteSelectSql(suffix: string): string {
    return `
      SELECT i.id, i.email, i.display_name, i.expires_at, i.created_at, i.created_by,
        c.email AS created_by_email, c.display_name AS created_by_display_name, c.role AS created_by_role, c.status AS created_by_status,
        i.used_at, i.used_by, u.email AS used_by_email, u.display_name AS used_by_display_name, u.role AS used_by_role, u.status AS used_by_status,
        i.revoked_at, i.revoked_by, r.email AS revoked_by_email, r.display_name AS revoked_by_display_name, r.role AS revoked_by_role, r.status AS revoked_by_status
      FROM user_invites i
      LEFT JOIN users c ON c.id = i.created_by
      LEFT JOIN users u ON u.id = i.used_by
      LEFT JOIN users r ON r.id = i.revoked_by
      ${suffix}
    `;
  }

  private inviteStatus(row: InviteRow): InviteStatus {
    if (row.revoked_at) return "revoked";
    if (row.used_at) return "used";
    if (Date.parse(row.expires_at) <= Date.now()) return "expired";
    return "active";
  }

  private userFromInvite(prefix: "created_by" | "used_by" | "revoked_by", row: InviteRow): UserSummary | null {
    const id = row[prefix];
    const email = row[`${prefix}_email`];
    const displayName = row[`${prefix}_display_name`];
    const role = row[`${prefix}_role`];
    const status = row[`${prefix}_status`];
    return id && email && displayName && role && status ? { id, email, displayName, role, status, mustChangePassword: false } : null;
  }

  private toInvite(row: InviteRow): Invite {
    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      status: this.inviteStatus(row),
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      createdBy: this.userFromInvite("created_by", row),
      usedAt: row.used_at,
      usedBy: this.userFromInvite("used_by", row),
      revokedAt: row.revoked_at,
      revokedBy: this.userFromInvite("revoked_by", row)
    };
  }

  private uniqueTeamName(leagueId: string, base: string): string {
    let candidate = base;
    let suffix = 2;
    const exists = this.db.prepare("SELECT 1 FROM teams WHERE league_id = ? AND name = ?");
    while (exists.get(leagueId, candidate)) candidate = `${base} ${suffix++}`;
    return candidate;
  }
}
