import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { seedIds } from "../src/database/seed.js";
import { createTestApplication, testOptions } from "./helpers.js";

let context: ReturnType<typeof createTestApplication>;
beforeEach(() => { context = createTestApplication(); });
afterEach(() => { context?.cleanup(); });

describe("Comunio-Verbindungsgrundlage", () => {
  it("speichert Secrets verschlüsselt und gibt sie nie in der API aus", async () => {
    const agent = request.agent(context.app);
    await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
    const secret = "Nur-Fuer-Diesen-Test-2026";
    const response = await agent.put("/api/v1/me/comunio-connection").send({
      accountLabel: "Mein Premier-League-Konto",
      externalUsername: "cono-test",
      secret
    });
    expect(response.status).toBe(200);
    const raw = context.repositories.comunioConnections.findRawForOwner(seedIds.conoUser, "premier-league")!;
    expect(raw.encrypted_secret).not.toContain(secret);
    expect(raw.encrypted_secret).toMatch(/^v1\.test-v1\./);
    const serialized = JSON.stringify(response.body);
    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain("encrypted_secret");
    expect(context.services.comunioConnections.decryptForIntegration(seedIds.conoUser, raw.id)).toBe(secret);
  });

  it("verhindert Abruf und Löschung einer fremden Verbindung", () => {
    const own = context.services.comunioConnections.saveOwn(seedIds.conoUser, {
      accountLabel: "Cono", externalUsername: "cono", secret: "test-secret"
    });
    expect(() => context.services.comunioConnections.getOwnById(seedIds.rivalUser, own.id)).toThrowError(/nicht gefunden/);
    expect(() => context.services.comunioConnections.removeOwnById(seedIds.rivalUser, own.id)).toThrowError(/nicht gefunden/);
    expect(context.services.comunioConnections.getOwn(seedIds.conoUser)?.id).toBe(own.id);
  });

  it("liefert bei fehlendem Verschlüsselungsschlüssel einen kontrollierten Fehler", async () => {
    const noKey = createApp(context.db, { ...testOptions, encryptionKey: "" });
    const agent = request.agent(noKey.app);
    await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
    const response = await agent.put("/api/v1/me/comunio-connection").send({
      accountLabel: "Test", externalUsername: "test", secret: "secret"
    });
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("ENCRYPTION_NOT_CONFIGURED");
    expect(JSON.stringify(response.body)).not.toContain("secret");
  });
});
