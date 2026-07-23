import { randomUUID } from "node:crypto";
import type { ComunioConnectionMetadata } from "@comunio/contracts";
import type { SqliteDatabase } from "../database/database.js";

export type ComunioConnectionRow = {
  id: string;
  user_id: string;
  provider: string;
  account_label: string;
  external_username: string;
  encrypted_secret: string;
  encryption_key_version: string;
  status: string;
  last_verified_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ComunioPersistentSessionRow = {
  connection_id: string;
  user_id: string;
  encrypted_cookie_header: string | null;
  encrypted_authorization_header: string | null;
  encryption_key_version: string;
  status: "connected" | "expired";
  created_at: string;
  updated_at: string;
  encrypted_refresh_token: string | null;
  token_type: string | null;
  token_expires_at: string | null;
};

export class ComunioConnectionRepository {
  constructor(private readonly db: SqliteDatabase) {}

  upsert(input: {
    userId: string; provider: string; accountLabel: string; externalUsername: string;
    encryptedSecret: string; encryptionKeyVersion: string;
  }): ComunioConnectionMetadata {
    const now = new Date().toISOString();
    const existing = this.findRawForOwner(input.userId, input.provider);
    if (existing) {
      this.db.prepare(`
        UPDATE comunio_connections
        SET account_label = ?, external_username = ?, encrypted_secret = ?,
            encryption_key_version = ?, status = 'unverified', last_verified_at = NULL, updated_at = ?
        WHERE id = ? AND user_id = ?
      `).run(input.accountLabel, input.externalUsername, input.encryptedSecret,
        input.encryptionKeyVersion, now, existing.id, input.userId);
      return this.toMetadata(this.findRawByIdForOwner(input.userId, existing.id)!);
    }
    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO comunio_connections
        (id, user_id, provider, account_label, external_username, encrypted_secret,
         encryption_key_version, status, last_verified_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'unverified', NULL, ?, ?)
    `).run(id, input.userId, input.provider, input.accountLabel, input.externalUsername,
      input.encryptedSecret, input.encryptionKeyVersion, now, now);
    return this.toMetadata(this.findRawByIdForOwner(input.userId, id)!);
  }

  findMetadataForOwner(userId: string, provider: string): ComunioConnectionMetadata | null {
    const row = this.findRawForOwner(userId, provider);
    return row ? this.toMetadata(row) : null;
  }

  findRawForOwner(userId: string, provider: string): ComunioConnectionRow | undefined {
    return this.db.prepare("SELECT * FROM comunio_connections WHERE user_id = ? AND provider = ?")
      .get(userId, provider) as ComunioConnectionRow | undefined;
  }

  findRawByIdForOwner(userId: string, id: string): ComunioConnectionRow | undefined {
    return this.db.prepare("SELECT * FROM comunio_connections WHERE id = ? AND user_id = ?")
      .get(id, userId) as ComunioConnectionRow | undefined;
  }

  removeForOwner(userId: string, id: string): boolean {
    return this.db.prepare("DELETE FROM comunio_connections WHERE id = ? AND user_id = ?")
      .run(id, userId).changes === 1;
  }

  updateStatus(userId: string, id: string, status: string, verifiedAt: string | null): boolean {
    return this.db.prepare(`
      UPDATE comunio_connections
      SET status = ?, last_verified_at = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(status, verifiedAt, new Date().toISOString(), id, userId).changes === 1;
  }

  upsertSession(input: {
    connectionId: string;
    userId: string;
    encryptedCookieHeader: string;
    encryptedAuthorizationHeader: string | null;
    encryptionKeyVersion: string;
    encryptedRefreshToken?: string | null;
    tokenType?: string | null;
    tokenExpiresAt?: string | null;
  }): void {
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO comunio_persistent_sessions
        (connection_id, user_id, encrypted_cookie_header, encrypted_authorization_header,
        encryption_key_version, status, created_at, updated_at,
        encrypted_refresh_token, token_type, token_expires_at)
      VALUES (?, ?, ?, ?, ?, 'connected', ?, ?, ?, ?, ?)
      ON CONFLICT(connection_id) DO UPDATE SET
        encrypted_cookie_header = excluded.encrypted_cookie_header,
        encrypted_authorization_header = excluded.encrypted_authorization_header,
        encryption_key_version = excluded.encryption_key_version,
        status = 'connected', encrypted_refresh_token = excluded.encrypted_refresh_token,
        token_type = excluded.token_type, token_expires_at = excluded.token_expires_at,
        updated_at = excluded.updated_at
    `).run(input.connectionId, input.userId, input.encryptedCookieHeader,
      input.encryptedAuthorizationHeader, input.encryptionKeyVersion, now, now,
      input.encryptedRefreshToken ?? null, input.tokenType ?? null, input.tokenExpiresAt ?? null);
  }

  updateTokenSession(userId: string, connectionId: string, input: { encryptedAuthorizationHeader: string; encryptedRefreshToken: string | null; tokenType: string; tokenExpiresAt: string }): void {
    this.db.prepare(`UPDATE comunio_persistent_sessions SET encrypted_authorization_header=?, encrypted_refresh_token=?, token_type=?, token_expires_at=?, status='connected', updated_at=? WHERE user_id=? AND connection_id=?`).run(input.encryptedAuthorizationHeader, input.encryptedRefreshToken, input.tokenType, input.tokenExpiresAt, new Date().toISOString(), userId, connectionId);
  }

  findSessionForOwner(userId: string, connectionId: string): ComunioPersistentSessionRow | undefined {
    return this.db.prepare(`
      SELECT * FROM comunio_persistent_sessions
      WHERE user_id = ? AND connection_id = ?
    `).get(userId, connectionId) as ComunioPersistentSessionRow | undefined;
  }

  listConnectedSessions(): ComunioPersistentSessionRow[] {
    return this.db.prepare(`
      SELECT * FROM comunio_persistent_sessions
      WHERE status = 'connected'
      ORDER BY created_at
    `).all() as ComunioPersistentSessionRow[];
  }

  removeSessionForOwner(userId: string, connectionId: string): void {
    this.db.prepare("DELETE FROM comunio_persistent_sessions WHERE user_id = ? AND connection_id = ?")
      .run(userId, connectionId);
  }

  expireSessionForOwner(userId: string, connectionId: string): void {
    this.db.prepare(`
      UPDATE comunio_persistent_sessions
      SET encrypted_cookie_header = NULL, encrypted_authorization_header = NULL,
          encrypted_refresh_token = NULL, token_type = NULL, token_expires_at = NULL,
          status = 'expired', updated_at = ?
      WHERE user_id = ? AND connection_id = ?
    `).run(new Date().toISOString(), userId, connectionId);
  }

  markSessionReauthenticationRequired(userId: string, connectionId: string): void {
    const now = new Date().toISOString();
    this.db.transaction(() => {
      this.db.prepare(`
        UPDATE comunio_persistent_sessions
        SET encrypted_cookie_header = NULL, encrypted_authorization_header = NULL,
            encrypted_refresh_token = NULL, token_type = NULL, token_expires_at = NULL,
            status = 'expired', updated_at = ?
        WHERE user_id = ? AND connection_id = ?
      `).run(now, userId, connectionId);
      this.db.prepare(`
        UPDATE comunio_connections
        SET status = 'error', last_verified_at = NULL, updated_at = ?
        WHERE user_id = ? AND id = ?
      `).run(now, userId, connectionId);
    })();
  }

  private toMetadata(row: ComunioConnectionRow): ComunioConnectionMetadata {
    return {
      id: row.id,
      provider: row.provider,
      accountLabel: row.account_label,
      externalUsername: row.external_username,
      encryptionKeyVersion: row.encryption_key_version,
      status: row.status,
      lastVerifiedAt: row.last_verified_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}
