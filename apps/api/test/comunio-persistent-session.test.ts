import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { seedIds } from "../src/database/seed.js";
import { ComunioHttpClient } from "../src/integrations/comunio/http-client.js";
import { createTestApplication, testOptions } from "./helpers.js";

const cookieSecret = "session=VERY_SECRET_PERSISTED_COOKIE";
const authorizationSecret = "Bearer VERY_SECRET_PERSISTED_AUTH";

describe("Persistente Comunio-Session", () => {
  it("speichert Cookie und Authorization getrennt verschlüsselt und niemals im Klartext", () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true });
    try {
      const connection = context.services.comunioConnections.saveOwn(seedIds.conoUser, {
        accountLabel: "Test", externalUsername: "remote-test", secret: "synthetic-account-secret"
      });
      context.services.comunioSync.loadSession(seedIds.conoUser, cookieSecret, authorizationSecret);
      const row = context.repositories.comunioConnections.findSessionForOwner(seedIds.conoUser, connection.id)!;
      const serialized = JSON.stringify(row);
      expect(row.status).toBe("connected");
      expect(row.encrypted_cookie_header).toMatch(/^v1\.test-v1\./);
      expect(row.encrypted_authorization_header).toMatch(/^v1\.test-v1\./);
      expect(row.encrypted_cookie_header).not.toBe(row.encrypted_authorization_header);
      expect(serialized).not.toContain(cookieSecret);
      expect(serialized).not.toContain(authorizationSecret);
    } finally { context.cleanup(); }
  });

  it("lädt eine verschlüsselte Session beim Erstellen der API automatisch in den HTTP-Client", () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true });
    try {
      context.services.comunioConnections.saveOwn(seedIds.conoUser, {
        accountLabel: "Test", externalUsername: "remote-test", secret: "synthetic-account-secret"
      });
      context.services.comunioSync.loadSession(seedIds.conoUser, cookieSecret, authorizationSecret);
      const setSession = vi.spyOn(ComunioHttpClient.prototype, "setSessionHeaders");
      createApp(context.db, { ...testOptions, comunioReadOnlyEnabled: true });
      expect(setSession).toHaveBeenCalledWith(seedIds.conoUser, {
        cookieHeader: cookieSecret,
        authorizationHeader: authorizationSecret
      });
      setSession.mockRestore();
    } finally { context.cleanup(); }
  });

  it("überspringt eine beschädigte Session, verlangt Neuanmeldung und stellt weitere Sessions wieder her", () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true });
    const warningLog = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const setSession = vi.spyOn(ComunioHttpClient.prototype, "setSessionHeaders");
    try {
      const broken = context.services.comunioConnections.saveOwn(seedIds.conoUser, {
        accountLabel: "Defekt", externalUsername: "remote-broken", secret: "synthetic-broken-secret"
      });
      context.services.comunioConnections.saveSession(seedIds.conoUser, {
        cookieHeader: "session=BROKEN_COOKIE", authorizationHeader: "Bearer BROKEN_AUTH"
      });
      const valid = context.services.comunioConnections.saveOwn(seedIds.rivalUser, {
        accountLabel: "Valide", externalUsername: "remote-valid", secret: "synthetic-valid-secret"
      });
      context.services.comunioConnections.saveSession(seedIds.rivalUser, {
        cookieHeader: "session=VALID_COOKIE", authorizationHeader: "Bearer VALID_AUTH"
      });
      context.db.prepare(`
        UPDATE comunio_persistent_sessions
        SET encrypted_authorization_header = ?
        WHERE connection_id = ?
      `).run("v1.test-v1.invalid.invalid.invalid", broken.id);

      expect(() => createApp(context.db, { ...testOptions, comunioReadOnlyEnabled: true })).not.toThrow();

      expect(context.repositories.comunioConnections.findSessionForOwner(seedIds.conoUser, broken.id)).toMatchObject({
        status: "expired",
        encrypted_cookie_header: null,
        encrypted_authorization_header: null,
        encrypted_refresh_token: null
      });
      expect(context.repositories.comunioConnections.findRawByIdForOwner(seedIds.conoUser, broken.id)).toMatchObject({
        status: "error",
        last_verified_at: null
      });
      expect(context.repositories.comunioConnections.findSessionForOwner(seedIds.rivalUser, valid.id)?.status).toBe("connected");
      expect(setSession).toHaveBeenCalledWith(seedIds.rivalUser, {
        cookieHeader: "session=VALID_COOKIE",
        authorizationHeader: "Bearer VALID_AUTH"
      });
      expect(warningLog).toHaveBeenCalledWith(
        "Comunio session restore skipped: reauthentication required",
        expect.objectContaining({
          connectionId: broken.id,
          userId: seedIds.conoUser,
          encryptedField: "authorization_header",
          errorCode: "ENCRYPTED_SECRET_INVALID",
          sessionStatus: "expired"
        })
      );
      const logs = JSON.stringify(warningLog.mock.calls);
      expect(logs).not.toContain("BROKEN_COOKIE");
      expect(logs).not.toContain("BROKEN_AUTH");
      expect(logs).not.toContain("v1.test-v1.invalid.invalid.invalid");
    } finally {
      setSession.mockRestore();
      warningLog.mockRestore();
      context.cleanup();
    }
  });

  it("lässt Fehler der Verschlüsselungskonfiguration weiterhin den Start abbrechen", () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true });
    try {
      context.services.comunioConnections.saveOwn(seedIds.conoUser, {
        accountLabel: "Test", externalUsername: "remote-test", secret: "synthetic-account-secret"
      });
      context.services.comunioConnections.saveSession(seedIds.conoUser, { cookieHeader: cookieSecret });
      expect(() => createApp(context.db, {
        ...testOptions,
        comunioReadOnlyEnabled: true,
        encryptionKey: ""
      })).toThrowError(expect.objectContaining({ code: "ENCRYPTION_NOT_CONFIGURED" }));
    } finally { context.cleanup(); }
  });

  it("vernichtet gespeicherte Secrets nach 401 und markiert die Session als abgelaufen", async () => {
    const context = createTestApplication({
      comunioReadOnlyEnabled: true,
      comunioApiBaseUrl: "https://comunio.example",
      comunioCommunityId: "community-test",
      comunioRemoteUserId: "user-test"
    });
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const warningLog = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 401 })));
    try {
      const connection = context.services.comunioConnections.saveOwn(seedIds.conoUser, {
        accountLabel: "Test", externalUsername: "remote-test", secret: "synthetic-account-secret"
      });
      context.services.comunioSync.loadSession(seedIds.conoUser, cookieSecret, authorizationSecret);
      await expect(context.services.comunioSync.sync(seedIds.conoUser)).rejects.toMatchObject({
        code: "COMUNIO_SESSION_EXPIRED",
        message: "Die Comunio-Sitzung ist abgelaufen. Bitte einmal neu verbinden."
      });
      const row = context.repositories.comunioConnections.findSessionForOwner(seedIds.conoUser, connection.id)!;
      expect(row).toMatchObject({
        status: "expired",
        encrypted_cookie_header: null,
        encrypted_authorization_header: null
      });
      expect(context.services.comunioSync.sessionStatus(seedIds.conoUser)).toBe("session_expired");
      const logs = JSON.stringify([...errorLog.mock.calls, ...warningLog.mock.calls]);
      expect(logs).not.toContain(cookieSecret);
      expect(logs).not.toContain(authorizationSecret);
    } finally {
      vi.unstubAllGlobals();
      errorLog.mockRestore();
      warningLog.mockRestore();
      context.cleanup();
    }
  });

  it("löscht die persistente und die In-Memory-Session über die bestehende Bridge", () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true });
    try {
      const connection = context.services.comunioConnections.saveOwn(seedIds.conoUser, {
        accountLabel: "Test", externalUsername: "remote-test", secret: "synthetic-account-secret"
      });
      context.services.comunioSync.loadSession(seedIds.conoUser, cookieSecret, authorizationSecret);
      context.services.comunioSync.clearSession(seedIds.conoUser);
      expect(context.repositories.comunioConnections.findSessionForOwner(seedIds.conoUser, connection.id)).toBeUndefined();
      expect(context.services.comunioSync.sessionStatus(seedIds.conoUser)).toBe("not_connected");
    } finally { context.cleanup(); }
  });

  it("liefert die sicheren UI-Statuswerte ohne Session-Material", async () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true });
    try {
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      await agent.put("/api/v1/me/comunio-connection").send({
        accountLabel: "Test", externalUsername: "remote-test", secret: "synthetic-account-secret"
      });
      expect((await agent.get("/api/v1/me/comunio/session")).body).toEqual({ status: "not_connected" });
      await agent.post("/api/v1/me/comunio/session").send({
        cookieHeader: cookieSecret,
        authorizationHeader: authorizationSecret
      });
      const connected = await agent.get("/api/v1/me/comunio/session");
      expect(connected.body).toEqual({ status: "connected" });
      expect(JSON.stringify(connected.body)).not.toContain("VERY_SECRET");
      await agent.delete("/api/v1/me/comunio/session");
      expect((await agent.get("/api/v1/me/comunio/session")).body).toEqual({ status: "not_connected" });
    } finally { context.cleanup(); }
  });
});
