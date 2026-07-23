import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { seedIds } from "../src/database/seed.js";
import { createApp } from "../src/app.js";
import { createTestApplication, testOptions } from "./helpers.js";

let context: ReturnType<typeof createTestApplication>;
const credentials = { email: "cono@example.invalid", password: "Cono-Dev-2026!" };

function cookieValue(response: request.Response): string {
  const headers = response.headers["set-cookie"] as unknown as string[];
  return headers[0]!.split(";")[0]!;
}

beforeEach(() => { context = createTestApplication(); });
afterEach(() => { context?.cleanup(); });

describe("Session-Authentifizierung", () => {
  it("registriert einen Benutzer, normalisiert die E-Mail und setzt ein HttpOnly-Cookie", async () => {
    const response = await request(context.app).post("/api/v1/auth/register").send({
      displayName: "Ada",
      email: "  ADA@Example.COM ",
      password: "SicheresPasswort2026"
    });
    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe("ada@example.com");
    const cookie = (response.headers["set-cookie"] as unknown as string[])[0]!;
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).not.toContain("Secure");
    expect(context.repositories.auth.findUserByEmail("ADA@example.com")?.email).toBe("ada@example.com");
  });

  it("verhindert doppelte normalisierte E-Mail-Adressen", async () => {
    const response = await request(context.app).post("/api/v1/auth/register").send({
      displayName: "Cono Zwei",
      email: " CONO@EXAMPLE.INVALID ",
      password: "AnderesPasswort2026"
    });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
  });

  it("meldet den Seed-Benutzer erfolgreich an", async () => {
    const response = await request(context.app).post("/api/v1/auth/login").send(credentials);
    expect(response.status).toBe(200);
    expect(response.body.user.displayName).toBe("Cono");
    expect(cookieValue(response)).toMatch(/^test_session=/);
  });

  it("verwendet für falsches Passwort und unbekannte E-Mail dieselbe Meldung", async () => {
    const wrong = await request(context.app).post("/api/v1/auth/login")
      .send({ email: credentials.email, password: "FalschFalsch2026" });
    const unknown = await request(context.app).post("/api/v1/auth/login")
      .send({ email: "unknown@example.com", password: "FalschFalsch2026" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it("lehnt eine abgelaufene Session ab", async () => {
    const login = await request(context.app).post("/api/v1/auth/login").send(credentials);
    const cookie = cookieValue(login);
    const token = cookie.split("=")[1]!;
    context.repositories.auth.expireSession(context.services.auth.tokenHash(token));
    expect((await request(context.app).get("/api/v1/me").set("Cookie", cookie)).status).toBe(401);
  });

  it("invalidiert die Session beim Logout", async () => {
    const agent = request.agent(context.app);
    await agent.post("/api/v1/auth/login").send(credentials);
    expect((await agent.get("/api/v1/me")).status).toBe(200);
    expect((await agent.post("/api/v1/auth/logout")).status).toBe(200);
    expect((await agent.get("/api/v1/me")).status).toBe(401);
    expect(context.repositories.auth.countSessionsForUser(seedIds.conoUser)).toBe(0);
  });

  it("rotiert eine bestehende Session beim erneuten Login", async () => {
    const first = await request(context.app).post("/api/v1/auth/login").send(credentials);
    const firstCookie = cookieValue(first);
    const second = await request(context.app).post("/api/v1/auth/login")
      .set("Cookie", firstCookie).send(credentials);
    const secondCookie = cookieValue(second);
    expect(secondCookie).not.toBe(firstCookie);
    expect((await request(context.app).get("/api/v1/me").set("Cookie", firstCookie)).status).toBe(401);
    expect((await request(context.app).get("/api/v1/me").set("Cookie", secondCookie)).status).toBe(200);
  });

  it("setzt in Produktion das Secure-Attribut", async () => {
    const production = createApp(context.db, { ...testOptions, nodeEnv: "production" });
    const response = await request(production.app).post("/api/v1/auth/login").send(credentials);
    const cookie = (response.headers["set-cookie"] as unknown as string[])[0]!;
    expect(cookie).toContain("Secure");
  });

  it("kann freie Registrierung fÃ¼r Produktion deaktivieren", async () => {
    const production = createApp(context.db, {
      ...testOptions,
      nodeEnv: "production",
      openRegistrationEnabled: false
    });
    const response = await request(production.app).post("/api/v1/auth/register").send({
      displayName: "Prod User",
      email: "prod-user@example.invalid",
      password: "SicheresPasswort2026"
    });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("REGISTRATION_DISABLED");
  });
});
