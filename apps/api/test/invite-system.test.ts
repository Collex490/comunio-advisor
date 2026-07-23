import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestApplication } from "./helpers.js";

let context: ReturnType<typeof createTestApplication>;

beforeEach(() => { context = createTestApplication(); });
afterEach(() => { context.cleanup(); });

async function adminAgent() {
  const agent = request.agent(context.app);
  await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" }).expect(200);
  return agent;
}

async function userAgent() {
  const agent = request.agent(context.app);
  await agent.post("/api/v1/auth/login").send({ email: "seed-rival@example.invalid", password: "Rival-Dev-2026!" }).expect(200);
  return agent;
}

async function createInvite(agent: request.Agent, email = "invitee@example.invalid") {
  const response = await agent.post("/api/v1/admin/invites").send({ email, displayName: "Invitee", expiresInHours: 24 }).expect(201);
  return response.body as { token: string; inviteUrl: string; invite: { id: string; status: string } };
}

describe("Invite-System und Adminbereich", () => {
  it("erzeugt und listet Einladungen nur für Administratoren", async () => {
    const admin = await adminAgent();
    const created = await createInvite(admin);
    expect(created.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(created.inviteUrl).toContain(`/invite/${created.token}`);
    expect(created.invite.status).toBe("active");
    const stored = context.db.prepare("SELECT token_hash FROM user_invites WHERE id = ?").get(created.invite.id) as { token_hash: string };
    expect(stored.token_hash).not.toBe(created.token);
    expect(stored.token_hash).toMatch(/^[a-f0-9]{64}$/);
    const list = await admin.get("/api/v1/admin/invites").expect(200);
    expect(list.body.invites).toHaveLength(1);
    expect(JSON.stringify(list.body)).not.toContain(created.token);
  });

  it("verweigert Admin-APIs für normale Benutzer und nicht angemeldete Requests", async () => {
    await request(context.app).get("/api/v1/admin/users").expect(401);
    const user = await userAgent();
    const response = await user.get("/api/v1/admin/users").expect(403);
    expect(response.body.error.code).toBe("ADMIN_REQUIRED");
  });

  it("validiert und verwendet eine Einladung genau einmal", async () => {
    const admin = await adminAgent();
    const { token } = await createInvite(admin);
    const valid = await request(context.app).get(`/api/v1/auth/invites/${token}`).expect(200);
    expect(valid.body.status).toBe("active");
    const registered = await request(context.app).post("/api/v1/auth/invites/register").send({
      token,
      displayName: "Neue Nutzerin",
      email: "new-user@example.invalid",
      password: "SicheresPasswort2026"
    }).expect(201);
    expect(registered.body.user.role).toBe("user");
    await request(context.app).post("/api/v1/auth/invites/register").send({
      token,
      displayName: "Nochmal",
      email: "again@example.invalid",
      password: "SicheresPasswort2026"
    }).expect(400);
    const afterUse = await request(context.app).get(`/api/v1/auth/invites/${token}`).expect(200);
    expect(afterUse.body.status).toBe("used");
  });

  it("lehnt Registrierung ohne oder mit manipuliertem Invite ab", async () => {
    await request(context.app).post("/api/v1/auth/invites/register").send({
      displayName: "Ohne",
      email: "without@example.invalid",
      password: "SicheresPasswort2026"
    }).expect(400);
    await request(context.app).post("/api/v1/auth/invites/register").send({
      token: "manipulated-token-that-is-long-enough-for-validation",
      displayName: "Manipuliert",
      email: "tampered@example.invalid",
      password: "SicheresPasswort2026"
    }).expect(400);
  });

  it("widerruft Einladungen", async () => {
    const admin = await adminAgent();
    const { token, invite } = await createInvite(admin, "revoked@example.invalid");
    await admin.post(`/api/v1/admin/invites/${invite.id}/revoke`).expect(200);
    const validation = await request(context.app).get(`/api/v1/auth/invites/${token}`).expect(200);
    expect(validation.body.status).toBe("revoked");
    await request(context.app).post("/api/v1/auth/invites/register").send({
      token,
      displayName: "Widerrufen",
      email: "revoked@example.invalid",
      password: "SicheresPasswort2026"
    }).expect(400);
  });

  it("erkennt abgelaufene Einladungen", async () => {
    const admin = await adminAgent();
    const { token, invite } = await createInvite(admin, "expired@example.invalid");
    context.db.prepare("UPDATE user_invites SET expires_at = ? WHERE id = ?")
      .run(new Date(Date.now() - 1000).toISOString(), invite.id);
    const validation = await request(context.app).get(`/api/v1/auth/invites/${token}`).expect(200);
    expect(validation.body.status).toBe("expired");
    await request(context.app).post("/api/v1/auth/invites/register").send({
      token,
      displayName: "Abgelaufen",
      email: "expired@example.invalid",
      password: "SicheresPasswort2026"
    }).expect(400);
  });

  it("setzt das Limit von drei aktiven normalen Benutzern durch", async () => {
    const admin = await adminAgent();
    for (const index of [1, 2]) {
      const { token } = await createInvite(admin, `limit-${index}@example.invalid`);
      await request(context.app).post("/api/v1/auth/invites/register").send({
        token,
        displayName: `Limit ${index}`,
        email: `limit-${index}@example.invalid`,
        password: "SicheresPasswort2026"
      }).expect(201);
    }
    const response = await admin.post("/api/v1/admin/invites").send({ email: "too-many@example.invalid", expiresInHours: 24 }).expect(409);
    expect(response.body.error.code).toBe("USER_LIMIT_REACHED");
  });

  it("deaktiviert und reaktiviert normale Benutzer, aber nicht den Admin selbst", async () => {
    const admin = await adminAgent();
    const users = await admin.get("/api/v1/admin/users").expect(200);
    const normal = users.body.users.find((user: { role: string }) => user.role === "user");
    await admin.post(`/api/v1/admin/users/${normal.id}/deactivate`).expect(200);
    await admin.post(`/api/v1/admin/users/${normal.id}/activate`).expect(200);
    const self = users.body.users.find((user: { role: string }) => user.role === "superadmin");
    await admin.post(`/api/v1/admin/users/${self.id}/deactivate`).expect(400);
  });

  it("erlaubt Rollenänderungen nur für Superadmins", async () => {
    const admin = await adminAgent();
    const users = await admin.get("/api/v1/admin/users").expect(200);
    const normal = users.body.users.find((user: { role: string }) => user.role === "user");
    await admin.post(`/api/v1/admin/users/${normal.id}/role`).send({ role: "admin" }).expect(200);
    const promoted = await userAgent();
    const self = users.body.users.find((user: { role: string }) => user.role === "superadmin");
    await promoted.post(`/api/v1/admin/users/${self.id}/role`).send({ role: "admin" }).expect(403);
    await admin.post(`/api/v1/admin/users/${self.id}/role`).send({ role: "admin" }).expect(400);
  });

  it("setzt temporäres Passwort, fordert Passwortwechsel und invalidiert alte Sessions", async () => {
    const admin = await adminAgent();
    const user = await userAgent();
    await user.get("/api/v1/me").expect(200);
    const users = await admin.get("/api/v1/admin/users").expect(200);
    const normal = users.body.users.find((item: { role: string }) => item.role === "user");
    await admin.post(`/api/v1/admin/users/${normal.id}/reset-password`).send({ password: "Temporaer2026!" }).expect(200);
    await user.get("/api/v1/me").expect(401);
    const login = await request(context.app).post("/api/v1/auth/login").send({ email: normal.email, password: "Temporaer2026!" }).expect(200);
    expect(login.body.user.mustChangePassword).toBe(true);
    const cookie = (login.headers["set-cookie"] as unknown as string[])[0]!.split(";")[0]!;
    const changed = await request(context.app).post("/api/v1/auth/change-password").set("Cookie", cookie).send({
      newPassword: "NeuesSicheresPasswort2026",
      confirmPassword: "NeuesSicheresPasswort2026"
    }).expect(200);
    expect(changed.body.user.mustChangePassword).toBe(false);
  });

  it("gesperrte Benutzer können sich nicht anmelden und bestehende Sessions nicht weiterverwenden", async () => {
    const admin = await adminAgent();
    const user = await userAgent();
    await user.get("/api/v1/me").expect(200);
    const users = await admin.get("/api/v1/admin/users").expect(200);
    const normal = users.body.users.find((item: { role: string }) => item.role === "user");
    await admin.post(`/api/v1/admin/users/${normal.id}/deactivate`).expect(200);
    await user.get("/api/v1/me").expect(401);
    await request(context.app).post("/api/v1/auth/login").send({ email: normal.email, password: "Rival-Dev-2026!" }).expect(401);
  });

  it("liefert einen schlanken Systemstatus", async () => {
    const admin = await adminAgent();
    const response = await admin.get("/api/v1/admin/system").expect(200);
    expect(response.body.api.status).toBe("ok");
    expect(response.body.database.status).toBe("ok");
    expect(response.body.users.limit).toBe(3);
    expect(response.body.backup.status).toBe("not_configured");
  });
});
