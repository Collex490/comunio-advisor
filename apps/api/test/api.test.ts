import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { seedIds } from "../src/database/seed.js";
import { createTestApplication } from "./helpers.js";

let context: ReturnType<typeof createTestApplication>;

async function loginCono(agent: ReturnType<typeof request.agent>) {
  return agent.post("/api/v1/auth/login").send({
    email: "cono@example.invalid",
    password: "Cono-Dev-2026!"
  });
}

beforeEach(() => { context = createTestApplication(); });
afterEach(() => { context?.cleanup(); });

describe("API und private Daten", () => {
  it("liefert erfolgreiche Healthchecks", async () => {
    expect((await request(context.app).get("/health/live")).body).toEqual({ status: "ok" });
    expect((await request(context.app).get("/health/ready")).body).toEqual({ status: "ok" });
  });

  it("liefert ohne Session einheitlich 401 für private Routen", async () => {
    const response = await request(context.app).get("/api/v1/me/dashboard");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("liefert mit gültiger Session Dashboard und Seed-Daten", async () => {
    const agent = request.agent(context.app);
    expect((await loginCono(agent)).status).toBe(200);
    const response = await agent.get("/api/v1/me/dashboard");
    expect(response.status).toBe(200);
    expect(response.body.user.displayName).toBe("Cono");
    expect(response.body.team.name).toBe("Bellavia Calcio");
    expect(response.body.playerCount).toBe(3);
  });

  it("gibt niemals Passwort-Hash, Passwortwert oder Session-ID aus", async () => {
    const agent = request.agent(context.app);
    await loginCono(agent);
    const responses = await Promise.all([
      agent.get("/api/v1/auth/session"),
      agent.get("/api/v1/me"),
      agent.get("/api/v1/me/dashboard")
    ]);
    for (const response of responses) {
      const value = JSON.stringify(response.body).toLowerCase();
      expect(value).not.toContain("password_hash");
      expect(value).not.toContain("passwordhash");
      expect(value).not.toContain("cono-dev-2026");
      expect(value).not.toContain("session");
      expect(value).not.toContain("token_hash");
    }
  });

  it("weist eine ungültige playerId mit Validierungsfehler zurück", async () => {
    const agent = request.agent(context.app);
    await loginCono(agent);
    const response = await agent.get("/api/v1/players/not-a-uuid");
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("verweigert Benutzer A den fachlichen Zugriff auf Team B", () => {
    expect(() => context.services.app.requireOwnership(seedIds.conoUser, seedIds.rivalTeam))
      .toThrowError(/Kein Zugriff/);
  });

  it("schützt Mirror und gibt dort keine privaten Notizen aus", async () => {
    expect((await request(context.app).get("/api/v1/mirror")).status).toBe(401);
    const agent = request.agent(context.app);
    await loginCono(agent);
    const response = await agent.get("/api/v1/mirror");
    expect(response.status).toBe(200);
    expect(JSON.stringify(response.body).toLowerCase()).not.toContain("private seed");
  });
});
