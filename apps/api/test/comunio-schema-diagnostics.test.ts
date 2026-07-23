import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  ComunioExchangeMarketResponseSchema,
  ComunioLineupResponseSchema,
  ComunioMatchdayResponseSchema,
  ComunioOffersCurrentResponseSchema,
  ComunioRootResponseSchema,
  ComunioSquadResponseSchema,
  ComunioStandingsResponseSchema,
  ComunioUserStatsResponseSchema
} from "@comunio/contracts";
import { AppError } from "../src/errors.js";
import { ComunioHttpClient } from "../src/integrations/comunio/http-client.js";
import { ComunioReadOnlyClient } from "../src/integrations/comunio/read-only-client.js";
import { ComunioResponseNormalizer } from "../src/integrations/comunio/response-normalizer.js";

const config = {
  apiBaseUrl: "https://comunio.example",
  timeoutMs: 1000,
  maxRedirects: 0,
  nodeEnv: "test" as const
};

describe("Comunio schema diagnostics", () => {
  it("loggt unmittelbar vor fetch genau eine wertfreie Request-Diagnose", async () => {
    const cookieSecret = "VERY_SECRET_COOKIE_VALUE";
    const authorizationSecret = "VERY_SECRET_AUTH_VALUE";
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })));
    const http = new ComunioHttpClient({ ...config, nodeEnv: "development" });
    http.setSessionHeaders("owner-a", {
      cookieHeader: `session=${cookieSecret}`,
      authorizationHeader: `Bearer ${authorizationSecret}`
    });
    await http.getJson("owner-a", "/api/read-only", {}, (value) => value);

    expect(info).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith("Comunio request debug", {
      connectionKey: "owner-a",
      cookiePresent: true,
      authorizationPresent: true,
      authorizationStartsWithBearer: true,
      targetUrl: "https://comunio.example/api/read-only",
      method: "GET"
    });
    const diagnostic = JSON.stringify(info.mock.calls);
    expect(diagnostic).not.toContain(cookieSecret);
    expect(diagnostic).not.toContain(authorizationSecret);
    vi.unstubAllGlobals();
    info.mockRestore();
  });

  it("gibt die Request-Diagnose auÃŸerhalb von development nicht aus", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })));
    const http = new ComunioHttpClient(config);
    await http.getJson("owner-a", "/api/read-only", {}, (value) => value);
    expect(info).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    info.mockRestore();
  });

  it("nennt den Datenbereich und loggt nur Struktur und Zod-Pfade", async () => {
    const privateText = "FULL_PRIVATE_PAYLOAD_TEXT";
    const cookieSecret = "VERY_SECRET_COOKIE_VALUE";
    const authorizationSecret = "VERY_SECRET_AUTH_VALUE";
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      items: [{ id: 123, displayName: privateText }],
      privateText
    }), { status: 200 })));
    const http = new ComunioHttpClient(config);
    http.setSessionHeaders("owner", {
      cookieHeader: `session=${cookieSecret}`,
      authorizationHeader: `Bearer ${authorizationSecret}`
    });

    try {
      await http.getJson(
        "owner",
        "/api/standings",
        {},
        (value) => z.object({ items: z.array(z.object({ id: z.string() })) }).parse(value),
        "standings"
      );
      throw new Error("Expected schema validation to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("COMUNIO_SCHEMA_INVALID_STANDINGS");
      expect((error as Error).message).toContain("'standings'");
      const diagnostic = JSON.stringify(warning.mock.calls);
      expect(diagnostic).toContain('"dataArea":"standings"');
      expect(diagnostic).toContain('"httpStatus":200');
      expect(diagnostic).toContain('"topLevelType":"object"');
      expect(diagnostic).toContain('"path":"items.0.id"');
      expect(diagnostic).toContain('"expectedType":"string"');
      expect(diagnostic).toContain('"receivedType":"number"');
      expect(diagnostic).not.toContain(privateText);
      expect(diagnostic).not.toContain(cookieSecret);
      expect(diagnostic).not.toContain(authorizationSecret);
      expect(JSON.stringify({ code: (error as AppError).code, message: (error as Error).message })).not.toContain(privateText);
    } finally {
      vi.unstubAllGlobals();
      warning.mockRestore();
    }
  });

  it("deaktiviert die Strukturdiagnose in production", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ items: "invalid" }), { status: 200 })));
    const http = new ComunioHttpClient({ ...config, nodeEnv: "production" });
    await expect(http.getJson("owner", "/api/squad", {}, (value) => ComunioSquadResponseSchema.parse(value), "squad"))
      .rejects.toMatchObject({ code: "COMUNIO_SCHEMA_INVALID_SQUAD" });
    expect(warning).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    warning.mockRestore();
  });

  it("ordnet einen Fehler im sequentiellen Sammel-Sync eindeutig zu", async () => {
    const responses = [
      { user: { budget: 20_000_000, teamValue: 13_730_000, teamCount: 15, teamCountLinedup: 11 } },
      { items: [] },
      { items: "invalid-lineup-structure" }
    ];
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(responses.shift()), { status: 200 })));
    const http = new ComunioHttpClient(config);
    const client = new ComunioReadOnlyClient(http, { enabled: true, communityId: "community", remoteUserId: "user" });
    await expect(client.fetchAll({
      userId: "owner",
      teamId: "team",
      provider: "premier-league",
      communityId: "community",
      remoteUserId: "user"
    })).rejects.toMatchObject({ code: "COMUNIO_SCHEMA_INVALID_LINEUP" });
    expect(JSON.stringify(warning.mock.calls)).toContain('"dataArea":"lineup"');
    vi.unstubAllGlobals();
    warning.mockRestore();
  });
});

describe("Comunio remote response schemas", () => {
  const validFixtures = [
    ["squad", ComunioSquadResponseSchema, { items: [{ id: 1, name: "Synthetic Player", points: null }], tactic: null }],
    ["lineup", ComunioLineupResponseSchema, { items: { lineup: { goalkeeper: { id: "1", name: "Synthetic Player" } } }, tactic: null }],
    ["market", ComunioExchangeMarketResponseSchema, { items: [{ _embedded: { player: { id: "1", name: "Synthetic Player" } }, remaining: null }], remaining: null, date: null }],
    ["offers", ComunioOffersCurrentResponseSchema, { credit: null, items: [], hasMore: null }],
    ["root", ComunioRootResponseSchema, { user: { budget: "20.000.000", teamValue: "13.730.000", teamCount: 15, teamCountLinedup: 11 } }],
    ["standings", ComunioStandingsResponseSchema, { items: [{ id: "1", totalPoints: null, _embedded: { user: { id: "1", name: "Synthetic User", blocked: null }, teamInfo: { teamValue: null } } }], historicalItems: null, restartItems: null }],
    ["stats", ComunioUserStatsResponseSchema, { points: null, position: "-", trend: null }],
    ["matchday", ComunioMatchdayResponseSchema, { id: "1", matchdayKey: 42, items: [{ id: "match-1", kickoff: null, started: null }], started: null, finished: null }]
  ] as const;

  it.each(validFixtures)("akzeptiert das gueltige %s-Fixture", (_name, schema, fixture) => {
    expect(schema.safeParse(fixture).success).toBe(true);
  });

  it("normalisiert deutsche Tausenderwerte für Kontostand und Marktwerte als Zahlen", () => {
    const offers = ComunioOffersCurrentResponseSchema.parse({ credit: "20.000.000", items: [] });
    const squad = ComunioSquadResponseSchema.parse({ items: [{ id: "p1", name: "Player", quotedprice: "13.730.000" }] });
    expect(offers.credit).toBe(20_000_000);
    expect(squad.items[0].quotedprice).toBe(13_730_000);
  });

  it("liest den bestätigten Root-Finanzdatensatz aus user budget und teamValue", () => {
    const normalized = new ComunioResponseNormalizer("test").normalizeRoot({ user: { budget: "20.000.000", teamValue: "13.730.000", teamCount: "15", teamCountLinedup: "11" } });
    expect(normalized).toEqual({ budget: 20_000_000, teamValue: 13_730_000, teamCount: 15, teamCountLinedup: 11 });
  });

  it("diagnostiziert im Development rekursiv Finanzfelder ohne Response-Geheimnisse", () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const normalizer = new ComunioResponseNormalizer("development");
    expect(normalizer.normalizeOffers({ credit: "23.432.500", account: { balance: "20.000.000" }, items: [] }).credit).toBe(23_432_500);
    expect(info).toHaveBeenCalledWith("Comunio financial response diagnostic", expect.objectContaining({ fields: expect.arrayContaining([
      expect.objectContaining({ path: "$.credit", originalValue: "23.432.500", normalizedValue: 23_432_500 }),
      expect.objectContaining({ path: "$.account.balance", originalValue: "20.000.000", normalizedValue: 20_000_000 })
    ]) }));
    info.mockRestore();
  });

  it.each([
    ["squad", ComunioSquadResponseSchema],
    ["lineup", ComunioLineupResponseSchema],
    ["market", ComunioExchangeMarketResponseSchema],
    ["offers", ComunioOffersCurrentResponseSchema],
    ["standings", ComunioStandingsResponseSchema],
    ["stats", ComunioUserStatsResponseSchema],
    ["matchday", ComunioMatchdayResponseSchema]
  ] as const)("lehnt eine offensichtlich ungueltige %s-Kernstruktur ab", (_name, schema) => {
    expect(schema.safeParse([]).success).toBe(false);
  });

  it("akzeptiert reale nullable Standings-Historien, aber keine ungueltige items-Kernstruktur", () => {
    expect(ComunioStandingsResponseSchema.safeParse({
      items: [],
      historicalItems: null,
      restartItems: null,
      _embedded: {},
      key: "synthetic-key"
    }).success).toBe(true);
    expect(ComunioStandingsResponseSchema.safeParse({ historicalItems: null, restartItems: null }).success).toBe(false);
    expect(ComunioStandingsResponseSchema.safeParse({ items: null, historicalItems: null, restartItems: null }).success).toBe(false);
    expect(ComunioStandingsResponseSchema.safeParse({ items: {}, historicalItems: null, restartItems: null }).success).toBe(false);
  });

  it("normalisiert den real numerischen matchdayKey und validiert die Matchday-Kernstruktur", () => {
    const parsed = ComunioMatchdayResponseSchema.parse({ matchdayKey: 42, items: [] });
    expect(parsed.matchdayKey).toBe("42");
    expect(ComunioMatchdayResponseSchema.safeParse({ matchdayKey: 42 }).success).toBe(false);
    expect(ComunioMatchdayResponseSchema.safeParse({ matchdayKey: 42, items: null }).success).toBe(false);
    expect(ComunioMatchdayResponseSchema.safeParse({ matchdayKey: 42, items: {} }).success).toBe(false);
  });
});
