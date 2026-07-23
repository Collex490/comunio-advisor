import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ComunioSquadResponseSchema, normalizeComunioPosition } from "@comunio/contracts";
import { ComunioHttpClient } from "../src/integrations/comunio/http-client.js";
import { ComunioResponseNormalizer } from "../src/integrations/comunio/response-normalizer.js";
import { createTestApplication } from "./helpers.js";

describe("Comunio Phase 3A read-only", () => {
  it("normalisiert inkonsistente Remote-Typen und ignoriert Zusatzfelder", () => {
    const normalizer = new ComunioResponseNormalizer();
    const value = normalizer.normalizeSquad({
      items: [{ id: 99, name: "Anonym Player", club: { id: 7, name: "Example FC" }, quotedprice: "1.234,5", points: "-", linedup: "true", unknownFutureField: { ok: true } }],
      tactic: "4-3-3"
    });
    expect(value.players[0]).toMatchObject({ id: "99", clubId: "7", marketValue: 1234.5, points: null, linedUp: true });
    expect(ComunioSquadResponseSchema.parse({ items: [], extra: "allowed" }).items).toEqual([]);
  });

  it("normalisiert belegte englische und deutsche Positionswerte kanonisch", () => {
    expect([
      "Goalkeeper", "Torwart", "Defender", "Abwehr", "Midfielder", "Mittelfeld", "Forward", "Striker", "Sturm"
    ].map(normalizeComunioPosition)).toEqual([
      "goalkeeper", "goalkeeper", "defender", "defender", "midfielder", "midfielder", "forward", "forward", "forward"
    ]);
  });

  it("nutzt den Lineup-Slot als Positionsquelle und behandelt unbelegte numerische Codes kontrolliert", () => {
    const normalizer = new ComunioResponseNormalizer();
    expect(normalizer.normalizeLineup({ items: { lineup: { goalkeeper: { id: "1", name: "Example" } } } }).players[0]?.position).toBe("goalkeeper");
    expect(normalizeComunioPosition(99)).toBe("unknown");
  });

  it("diagnostiziert unbekannte Positionscodes ohne Spieler-Payload", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const normalizer = new ComunioResponseNormalizer("development");
      const result = normalizer.normalizeSquad({ items: [{ id: "PRIVATE_PLAYER_ID", name: "PRIVATE_PLAYER_NAME", position: 99 }] });
      const logs = JSON.stringify(warning.mock.calls);
      expect(result.players[0]?.position).toBe("unknown");
      expect(logs).toContain('"numericCode":99');
      expect(logs).not.toContain("PRIVATE_PLAYER_ID");
      expect(logs).not.toContain("PRIVATE_PLAYER_NAME");
    } finally {
      warning.mockRestore();
    }
  });

  it("deaktiviert die Positionsdiagnose in production", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      new ComunioResponseNormalizer("production").normalizeSquad({ items: [{ id: "1", position: 99 }] });
      expect(warning).not.toHaveBeenCalled();
    } finally {
      warning.mockRestore();
    }
  });

  it("normalisiert nur 0/1 als Boolean und lehnt andere Zahlen ab", () => {
    const normalizer = new ComunioResponseNormalizer();
    const normalized = normalizer.normalizeSquad({
      items: [{ id: 1, name: "Example", linedup: 1, onMarket: 0 }]
    });
    expect(normalized.players[0]).toMatchObject({ linedUp: true, onMarket: false });
    expect(ComunioSquadResponseSchema.safeParse({
      items: [{ id: 1, name: "Example", linedup: 2 }]
    }).success).toBe(false);
  });

  it("führt ausschließlich GET-Requests aus", async () => {
    const methods: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: URL, init?: RequestInit) => {
      methods.push(init?.method ?? "");
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
    }));
    const http = new ComunioHttpClient({ apiBaseUrl: "https://example.invalid", timeoutMs: 1000, maxRedirects: 0, nodeEnv: "test" });
    await http.getJson("owner-a", "/api/read-only", {}, (value) => value);
    expect(methods).toEqual(["GET"]);
    vi.unstubAllGlobals();
  });
  it("serialisiert Flag-, normale und ausgelassene Query-Parameter", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: URL, init?: RequestInit) => {
      expect(init?.method).toBe("GET");
      urls.push(url.toString());
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }));
    const http = new ComunioHttpClient({ apiBaseUrl: "https://example.invalid", timeoutMs: 1000, maxRedirects: 0, nodeEnv: "test" });
    await http.getJson("owner-a", "/api/offers", { current: null }, (value) => value);
    await http.getJson("owner-a", "/api/standings", { period: "total", wpe: "true", ignored: undefined }, (value) => value);
    expect(urls[0]).toBe("https://example.invalid/api/offers?current");
    expect(urls[1]).toBe("https://example.invalid/api/standings?period=total&wpe=true");
    vi.unstubAllGlobals();
  });
});

describe("Comunio Session-Header im HTTP-Client", () => {
  it("sendet einen Cookie ohne Authorization rueckwaertskompatibel", async () => {
    const requests: Headers[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: URL, init?: RequestInit) => {
      requests.push(new Headers(init?.headers));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }));
    const http = new ComunioHttpClient({ apiBaseUrl: "https://comunio.example", timeoutMs: 1000, maxRedirects: 0, nodeEnv: "test" });
    http.setSessionHeaders("owner-a", { cookieHeader: "session=COOKIE_ONLY" });
    await http.getJson("owner-a", "/api/read-only", {}, (value) => value);
    expect(requests[0].get("cookie")).toBe("session=COOKIE_ONLY");
    expect(requests[0].has("authorization")).toBe(false);
    vi.unstubAllGlobals();
  });

  it("sendet Cookie und Authorization gemeinsam und loescht beide", async () => {
    const requests: Headers[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: URL, init?: RequestInit) => {
      requests.push(new Headers(init?.headers));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }));
    const http = new ComunioHttpClient({ apiBaseUrl: "https://comunio.example", timeoutMs: 1000, maxRedirects: 0, nodeEnv: "test" });
    http.setSessionHeaders("owner-a", {
      cookieHeader: "session=VERY_SECRET_COOKIE_VALUE",
      authorizationHeader: "Bearer VERY_SECRET_AUTH_VALUE"
    });
    await http.getJson("owner-a", "/api/first", {}, (value) => value);
    http.clearSession("owner-a");
    await http.getJson("owner-a", "/api/second", {}, (value) => value);
    expect(requests[0].get("cookie")).toBe("session=VERY_SECRET_COOKIE_VALUE");
    expect(requests[0].get("authorization")).toBe("Bearer VERY_SECRET_AUTH_VALUE");
    expect(requests[1].has("cookie")).toBe(false);
    expect(requests[1].has("authorization")).toBe(false);
    vi.unstubAllGlobals();
  });

  it("sendet Session-Header bei gleichen, aber nie bei fremden Redirect-Origins", async () => {
    const requests: Array<{ url: string; headers: Headers }> = [];
    vi.stubGlobal("fetch", vi.fn(async (url: URL, init?: RequestInit) => {
      requests.push({ url: url.toString(), headers: new Headers(init?.headers) });
      if (requests.length === 1) return new Response(null, { status: 302, headers: { location: "/api/same-origin" } });
      if (requests.length === 2) return new Response(null, { status: 302, headers: { location: "https://foreign.example/redirected" } });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }));
    const http = new ComunioHttpClient({ apiBaseUrl: "https://comunio.example", timeoutMs: 1000, maxRedirects: 2, nodeEnv: "test" });
    http.setSessionHeaders("owner-a", { cookieHeader: "session=SECRET", authorizationHeader: "Bearer SECRET" });
    await http.getJson("owner-a", "/api/start", {}, (value) => value);
    expect(requests[1].headers.get("cookie")).toBe("session=SECRET");
    expect(requests[1].headers.get("authorization")).toBe("Bearer SECRET");
    expect(requests[2].url).toBe("https://foreign.example/redirected");
    expect(requests[2].headers.has("cookie")).toBe(false);
    expect(requests[2].headers.has("authorization")).toBe(false);
    vi.unstubAllGlobals();
  });
});

describe("Comunio lokale Session-Bridge", () => {
  it("erlaubt Development und gibt den Cookie nicht zurÃ¼ck", async () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true });
    try {
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      await agent.put("/api/v1/me/comunio-connection").send({ accountLabel: "Test", externalUsername: "remote-test", secret: "synthetic-secret" });
      const spy = vi.spyOn(ComunioHttpClient.prototype, "setSessionHeaders");
      const response = await agent.post("/api/v1/me/comunio/session").send({ cookieHeader: "session_token=synthetic-value" });
      expect(response.body).toEqual({ status: "session_loaded" });
      expect(JSON.stringify(response.body)).not.toContain("synthetic-value");
      expect(spy).toHaveBeenCalledWith(expect.any(String), {
        cookieHeader: "session_token=synthetic-value",
        authorizationHeader: undefined
      });
    } finally { context.cleanup(); }
  });

  it("verbietet Produktion und deaktiviertes Feature-Flag", async () => {
    const production = createTestApplication({ nodeEnv: "production", comunioReadOnlyEnabled: true });
    try {
      const agent = request.agent(production.app);
      const login = await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      expect((await request(production.app).post("/api/v1/me/comunio/session").set("Cookie", login.headers["set-cookie"]).send({ cookieHeader: "a=b" })).status).toBe(404);
      expect((await request(production.app).delete("/api/v1/me/comunio/session").set("Cookie", login.headers["set-cookie"])).status).toBe(404);
    } finally { production.cleanup(); }

    const disabled = createTestApplication();
    try {
      const agent = request.agent(disabled.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      expect((await agent.post("/api/v1/me/comunio/session").send({ cookieHeader: "a=b" })).status).toBe(503);
    } finally { disabled.cleanup(); }
  });

  it("leert die Session per DELETE und validiert den Cookie-Header", async () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true });
    try {
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      await agent.put("/api/v1/me/comunio-connection").send({ accountLabel: "Test", externalUsername: "remote-test", secret: "synthetic-secret" });
      const clearSpy = vi.spyOn(context.services.comunioSync, "clearSession");
      expect((await agent.post("/api/v1/me/comunio/session").send({ cookieHeader: "a=b" })).body).toEqual({ status: "session_loaded" });
      const cleared = await agent.delete("/api/v1/me/comunio/session");
      expect(cleared.body).toEqual({ status: "session_cleared" });
      expect(clearSpy).toHaveBeenCalledWith(expect.any(String));
      expect((await agent.post("/api/v1/me/comunio/session").send({ cookieHeader: "" })).status).toBe(400);
      expect((await agent.post("/api/v1/me/comunio/session").send({ cookieHeader: "not-a-cookie" })).status).toBe(400);
      expect((await agent.post("/api/v1/me/comunio/session").send({ cookieHeader: "a=b", authorizationHeader: "" })).status).toBe(400);
      expect((await agent.post("/api/v1/me/comunio/session").send({ cookieHeader: "a=b", authorizationHeader: "x".repeat(4097) })).status).toBe(400);
    } finally { context.cleanup(); }
  });
  it("uebernimmt Authorization ohne Secrets in Logs, API oder Sync-Fehlerlauf", async () => {
    const cookieSecret = "session=VERY_SECRET_COOKIE_VALUE";
    const authorizationSecret = "Bearer VERY_SECRET_AUTH_VALUE";
    const context = createTestApplication({
      comunioReadOnlyEnabled: true,
      comunioApiBaseUrl: "https://comunio.example",
      comunioCommunityId: "community-test",
      comunioRemoteUserId: "user-test"
    });
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const remoteHeaders: Headers[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: URL, init?: RequestInit) => {
      remoteHeaders.push(new Headers(init?.headers));
      return new Response(null, { status: 401 });
    }));
    try {
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      await agent.put("/api/v1/me/comunio-connection").send({ accountLabel: "Test", externalUsername: "remote-test", secret: "synthetic-secret" });
      const loaded = await agent.post("/api/v1/me/comunio/session").send({
        cookieHeader: cookieSecret,
        authorizationHeader: authorizationSecret
      });
      const failedSync = await agent.post("/api/v1/me/comunio/sync");
      const latest = await agent.get("/api/v1/me/comunio/sync/latest");
      const exposed = JSON.stringify({ loaded: loaded.body, failedSync: failedSync.body, latest: latest.body });
      const logs = consoleSpy.mock.calls.flat().map((value) => String(value)).join(" ");
      expect(loaded.body).toEqual({ status: "session_loaded" });
      expect(failedSync.status).toBe(401);
      expect(remoteHeaders[0].get("cookie")).toBe(cookieSecret);
      expect(remoteHeaders[0].get("authorization")).toBe(authorizationSecret);
      expect(latest.body.run.errorCode).toBe("COMUNIO_SESSION_EXPIRED");
      expect(exposed).not.toContain("VERY_SECRET_COOKIE_VALUE");
      expect(exposed).not.toContain("VERY_SECRET_AUTH_VALUE");
      expect(logs).not.toContain("VERY_SECRET_COOKIE_VALUE");
      expect(logs).not.toContain("VERY_SECRET_AUTH_VALUE");
    } finally {
      vi.unstubAllGlobals();
      consoleSpy.mockRestore();
      context.cleanup();
    }
  });
});

describe("Comunio Sync API", () => {
  const context = { value: undefined as ReturnType<typeof createTestApplication> | undefined };
  beforeEach(() => { context.value = createTestApplication(); });
  afterEach(() => { context.value?.cleanup(); });

  it("schützt Sync und Datenansichten und bleibt standardmäßig deaktiviert", async () => {
    const app = context.value!.app;
    expect((await request(app).post("/api/v1/me/comunio/sync")).status).toBe(401);
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
    await agent.put("/api/v1/me/comunio-connection").send({ accountLabel: "Test", externalUsername: "remote-test", secret: "synthetic-secret" });
    const response = await agent.post("/api/v1/me/comunio/sync");
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("COMUNIO_READ_ONLY_DISABLED");
  });
});
