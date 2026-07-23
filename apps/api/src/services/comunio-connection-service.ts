import type { ComunioSessionConnectionStatus, UpsertComunioConnectionRequest } from "@comunio/contracts";
import { AppError } from "../errors.js";
import type { ComunioHttpClient, ComunioSessionHeaders } from "../integrations/comunio/http-client.js";
import type { ComunioConnectionRepository } from "../repositories/comunio-connection-repository.js";
import { ExternalAccountEncryptionService } from "../security/encryption.js";
import { VerifiedComunioLoginProvider } from "../integrations/comunio/login-provider.js";

export class ComunioConnectionService {
  private readonly encryption: ExternalAccountEncryptionService;

  constructor(
    private readonly repository: ComunioConnectionRepository,
    private readonly provider: string,
    encryptionKey: string,
    private readonly encryptionKeyVersion: string,
    private readonly loginProvider?: VerifiedComunioLoginProvider,
    private readonly autoLoginEnabled = true
  ) {
    this.encryption = new ExternalAccountEncryptionService(encryptionKey, encryptionKeyVersion);
  }

  private readonly loginFlights = new Map<string, Promise<void>>();

  async connectWithCredentials(userId: string, input: UpsertComunioConnectionRequest, http: ComunioHttpClient): Promise<void> {
    if (!this.loginProvider) throw new AppError(503, "COMUNIO_LOGIN_UNAVAILABLE", "Die automatische Comunio-Anmeldung ist nicht konfiguriert.");
    const tokens = await this.loginProvider.login(input.externalUsername, input.secret);
    this.saveOwn(userId, input);
    await this.storeTokensAndValidate(userId, http, tokens);
  }

  async ensureSession(userId: string, http: ComunioHttpClient): Promise<void> {
    const connection = this.rawForIntegration(userId);
    const session = this.repository.findSessionForOwner(userId, connection.id);
    const expiresAt = session?.token_expires_at ? Date.parse(session.token_expires_at) : 0;
    if (session?.status === "connected" && (!session.token_expires_at || expiresAt > Date.now() + 45_000)) return;
    if (!this.autoLoginEnabled) return;
    await this.loginSingleFlight(userId, http);
  }

  shouldAutoLogin(): boolean { return this.autoLoginEnabled && Boolean(this.loginProvider); }

  async testConnection(userId: string, http: ComunioHttpClient): Promise<void> {
    await this.ensureSession(userId, http);
    await http.getJson(userId, "/api/", {}, (value) => value, "root");
  }

  private async loginSingleFlight(userId: string, http: ComunioHttpClient): Promise<void> {
    const connection = this.rawForIntegration(userId);
    const existing = this.loginFlights.get(connection.id);
    if (existing) return existing;
    const run = this.loginAndValidate(userId, http).finally(() => this.loginFlights.delete(connection.id));
    this.loginFlights.set(connection.id, run);
    return run;
  }

  private async loginAndValidate(userId: string, http: ComunioHttpClient): Promise<void> {
    if (!this.loginProvider) throw new AppError(503, "COMUNIO_LOGIN_UNAVAILABLE", "Die automatische Comunio-Anmeldung ist nicht konfiguriert.");
    const connection = this.rawForIntegration(userId);
    const tokens = await this.loginProvider.login(connection.external_username, this.encryption.decrypt(connection.encrypted_secret));
    await this.storeTokensAndValidate(userId, http, tokens);
  }

  private async storeTokensAndValidate(userId: string, http: ComunioHttpClient, tokens: import("../integrations/comunio/login-provider.js").ComunioLoginTokens): Promise<void> {
    const connection = this.rawForIntegration(userId);
    const expiresAt = new Date(Date.now() + Math.max(30, tokens.expires_in - 45) * 1000).toISOString();
    this.repository.upsertSession({ connectionId: connection.id, userId, encryptedCookieHeader: this.encryption.encrypt(""), encryptedAuthorizationHeader: this.encryption.encrypt(`${tokens.token_type} ${tokens.access_token}`), encryptedRefreshToken: tokens.refresh_token ? this.encryption.encrypt(tokens.refresh_token) : null, tokenType: tokens.token_type, tokenExpiresAt: expiresAt, encryptionKeyVersion: this.encryptionKeyVersion });
    http.setSessionHeaders(userId, { cookieHeader: "", authorizationHeader: `${tokens.token_type} ${tokens.access_token}` });
    await http.getJson(userId, "/api/", {}, (value) => value, "root");
    this.updateOwnStatus(userId, connection.id, "configured", new Date().toISOString());
  }

  saveOwn(userId: string, input: UpsertComunioConnectionRequest) {
    const encryptedSecret = this.encryption.encrypt(input.secret);
    return this.repository.upsert({
      userId,
      provider: this.provider,
      accountLabel: input.accountLabel,
      externalUsername: input.externalUsername,
      encryptedSecret,
      encryptionKeyVersion: this.encryptionKeyVersion
    });
  }

  getOwn(userId: string) {
    return this.repository.findMetadataForOwner(userId, this.provider);
  }

  rawForIntegration(userId: string) {
    const row = this.repository.findRawForOwner(userId, this.provider);
    if (!row) throw new AppError(404, "CONNECTION_NOT_FOUND", "Comunio-Verbindung nicht gefunden.");
    return row;
  }

  getOwnById(userId: string, id: string) {
    const row = this.repository.findRawByIdForOwner(userId, id);
    if (!row) throw new AppError(404, "CONNECTION_NOT_FOUND", "Comunio-Verbindung nicht gefunden.");
    return this.repository.findMetadataForOwner(userId, row.provider);
  }

  removeOwn(userId: string): void {
    const connection = this.repository.findRawForOwner(userId, this.provider);
    if (!connection) return;
    this.repository.removeForOwner(userId, connection.id);
  }

  removeOwnById(userId: string, id: string): void {
    if (!this.repository.removeForOwner(userId, id)) {
      throw new AppError(404, "CONNECTION_NOT_FOUND", "Comunio-Verbindung nicht gefunden.");
    }
  }

  updateOwnStatus(userId: string, id: string, status: string, verifiedAt: string | null): void {
    if (!this.repository.updateStatus(userId, id, status, verifiedAt)) {
      throw new AppError(404, "CONNECTION_NOT_FOUND", "Comunio-Verbindung nicht gefunden.");
    }
  }

  saveSession(userId: string, input: ComunioSessionHeaders): void {
    const connection = this.rawForIntegration(userId);
    this.repository.upsertSession({
      connectionId: connection.id,
      userId,
      encryptedCookieHeader: this.encryption.encrypt(input.cookieHeader),
      encryptedAuthorizationHeader: input.authorizationHeader
        ? this.encryption.encrypt(input.authorizationHeader)
        : null,
      encryptionKeyVersion: this.encryptionKeyVersion
    });
  }

  clearSession(userId: string): void {
    const connection = this.repository.findRawForOwner(userId, this.provider);
    if (connection) this.repository.removeSessionForOwner(userId, connection.id);
  }

  expireSession(userId: string, connectionId: string): void {
    this.repository.expireSessionForOwner(userId, connectionId);
  }

  expireOwnSession(userId: string): void {
    const connection = this.repository.findRawForOwner(userId, this.provider);
    if (connection) this.repository.expireSessionForOwner(userId, connection.id);
  }

  sessionStatus(userId: string): ComunioSessionConnectionStatus {
    const connection = this.repository.findRawForOwner(userId, this.provider);
    if (!connection) return "not_connected";
    const session = this.repository.findSessionForOwner(userId, connection.id);
    if (session?.status === "connected") return "connected";
    return session?.status === "expired" ? "session_expired" : "not_connected";
  }

  restoreSessions(http: ComunioHttpClient): number {
    const sessions = this.repository.listConnectedSessions();
    let restored = 0;
    for (const session of sessions) {
      if (!session.encrypted_cookie_header) continue;
      let encryptedField: "cookie_header" | "authorization_header" = "cookie_header";
      try {
        const cookieHeader = this.encryption.decrypt(session.encrypted_cookie_header);
        encryptedField = "authorization_header";
        const authorizationHeader = session.encrypted_authorization_header
          ? this.encryption.decrypt(session.encrypted_authorization_header)
          : undefined;
        http.setSessionHeaders(session.user_id, { cookieHeader, authorizationHeader });
        restored += 1;
      } catch (error) {
        if (!(error instanceof AppError) || error.code !== "ENCRYPTED_SECRET_INVALID") throw error;

        http.clearSession(session.user_id);
        this.repository.markSessionReauthenticationRequired(session.user_id, session.connection_id);
        console.warn("Comunio session restore skipped: reauthentication required", {
          connectionId: session.connection_id,
          userId: session.user_id,
          encryptedField,
          errorCode: error.code,
          connectionStatus: "error",
          sessionStatus: "expired"
        });
      }
    }
    return restored;
  }

  /** Nur für den späteren serverseitigen Adapter; niemals aus API-Routen aufrufen. */
  decryptForIntegration(userId: string, id: string): string {
    const row = this.repository.findRawByIdForOwner(userId, id);
    if (!row) throw new AppError(404, "CONNECTION_NOT_FOUND", "Comunio-Verbindung nicht gefunden.");
    return this.encryption.decrypt(row.encrypted_secret);
  }
}
