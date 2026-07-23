import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import type { ComunioImportedPlayer } from "@comunio/contracts";
import { seedIds } from "../src/database/seed.js";
import { normalizeStoredBoolean } from "../src/repositories/comunio-sync-repository.js";
import { createTestApplication } from "./helpers.js";

const player: ComunioImportedPlayer = {
  id: "remote-player-1",
  playerUuid: "40000000-0000-4000-8000-000000000901",
  remotePlayerId: "remote-player-1",
  name: "Example Player",
  clubId: "remote-club-1",
  clubName: "Example FC",
  position: "midfielder",
  marketValue: 1_200_000,
  recommendedPrice: 1_250_000,
  points: 42,
  lastPoints: null,
  averagePoints: 4.2,
  matchdayPoints: 6,
  livePoints: null,
  status: "fit",
  statusInfo: null,
  linedUp: true,
  watched: null,
  onMarket: false,
  substitute: null,
  matchStatus: null
};

function persistRealisticViews(context: ReturnType<typeof createTestApplication>, squadPlayers = [player], lineupPlayers = squadPlayers) {
  const attachMapping = (players: ComunioImportedPlayer[]) => {
    const mapped = context.repositories.players.getOrCreateManyByExternalId("comunio", players.map((item) => ({
      externalPlayerId: item.id,
      name: item.name,
      position: item.position,
      club: item.clubName ?? "Verein unbekannt"
    })));
    return players.map((item) => ({
      ...item,
      remotePlayerId: item.id,
      playerUuid: mapped.get(item.id)!.id
    }));
  };
  const mappedSquadPlayers = attachMapping(squadPlayers);
  const mappedLineupPlayers = attachMapping(lineupPlayers);
  const mappedMarketPlayers = attachMapping([{ ...player, id: "market-player-1", remotePlayerId: "market-player-1", linedUp: null, onMarket: true }]);
  const connection = context.services.comunioConnections.saveOwn(seedIds.conoUser, {
    accountLabel: "Local view fixture",
    externalUsername: "remote-user",
    secret: "synthetic-connection-secret"
  });
  const runId = context.repositories.comunioSync.startRun(seedIds.conoUser, connection.id);
  context.repositories.comunioSync.persistData({
    userId: seedIds.conoUser,
    connectionId: connection.id,
    runId,
    remoteUserId: "remote-user",
    communityId: "remote-community",
    sourceEndpoints: {
      root: "/api/", squad: "/squad", lineup: "/lineup", market: "/market", offers: "/offers",
      standings: "/standings", stats: "/stats", matchday: "/matchday"
    },
    data: {
      root: { budget: 500_000, teamValue: 1_200_000, teamCount: 1, teamCountLinedup: 1 },
      squad: { tactic: "4-3-3", players: mappedSquadPlayers },
      lineup: { tactic: "4-3-3", players: mappedLineupPlayers },
      market: { observedAt: null, nextTransfersAt: null, remaining: 3, players: mappedMarketPlayers },
      offers: { credit: 500_000, items: [] },
      standings: { items: [{
        remoteUserId: "standing-user-1",
        displayName: "Example Manager",
        position: 0,
        totalPoints: 123,
        lastPoints: 7,
        livePoints: 2,
        teamValue: 50_000_000,
        blocked: false,
        negativeBudget: true
      }] },
      stats: { points: null, position: null, trend: null },
      matchday: {
        id: "matchday-1",
        matchdayKey: "1",
        season: { id: "season-1" },
        started: true,
        finished: false,
        matches: [{
          id: "match-1",
          homeId: "home-1",
          homeName: "Home FC",
          homeGoals: 2,
          guestId: "guest-1",
          guestName: "Guest FC",
          guestGoals: 1,
          kickoff: "2026-07-21T18:00:00.000Z",
          started: true,
          matchReportPresent: false
        }]
      }
    }
  });

  context.repositories.comunioSync.finishRun({ userId: seedIds.conoUser, runId, status: "success" });
}

describe("lokale Comunio Read-Views", () => {
  it("liefert die Kaderanalyse ausschließlich aus lokalen synchronisierten Views", async () => {
    const context = createTestApplication();
    const remoteFetch = vi.fn(() => { throw new Error("Remote fetch must not be called"); });
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", remoteFetch);
    try {
      persistRealisticViews(context);
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      const response = await agent.get("/api/v1/me/comunio/analysis/squad");
      expect(response.status).toBe(200);
      expect(response.body.summary).toMatchObject({
        playerCount: 1, squadMarketValue: 1_200_000, balance: 500_000,
        totalWealth: 1_700_000, totalPoints: 42, averagePoints: 42,
        transferMarketPlayerCount: 1
      });
      expect(response.body.positionBreakdown.find((entry: { position: string }) => entry.position === "midfielder")).toMatchObject({ playerCount: 1, coverage: "thin" });
      expect(response.body.rankings.topByPoints[0]).toMatchObject({ id: "remote-player-1", points: 42 });
      expect(remoteFetch).not.toHaveBeenCalled();
      expect(JSON.stringify([...warning.mock.calls, ...error.mock.calls])).not.toContain("synthetic-connection-secret");
    } finally {
      vi.unstubAllGlobals();
      warning.mockRestore();
      error.mockRestore();
      context.cleanup();
    }
  });

  it("liefert die Transfermarktanalyse ohne externen Comunio-Request", async () => {
    const context = createTestApplication();
    const remoteFetch = vi.fn(() => { throw new Error("Remote fetch must not be called"); });
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", remoteFetch);
    try {
      persistRealisticViews(context);
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      const response = await agent.get("/api/v1/me/comunio/analysis/transfer-market");
      expect(response.status).toBe(200);
      expect(response.body.summary).toMatchObject({
        marketPlayerCount: 1, affordableCount: 0, unaffordableCount: 1,
        balance: 500_000
      });
      expect(response.body.buyRecommendations[0]).toMatchObject({
        player: expect.objectContaining({ id: "market-player-1" }),
        affordable: false, remainingBudget: -700_000, category: "unaffordable"
      });
      expect(remoteFetch).not.toHaveBeenCalled();
      expect(JSON.stringify([...warning.mock.calls, ...error.mock.calls])).not.toContain("synthetic-connection-secret");
    } finally {
      vi.unstubAllGlobals();
      warning.mockRestore();
      error.mockRestore();
      context.cleanup();
    }
  });

  it("liefert die Aufstellungsempfehlung nur aus lokalen Views und ohne Secret-Logs", async () => {
    const context = createTestApplication();
    const remoteFetch = vi.fn(() => { throw new Error("Remote fetch must not be called"); });
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", remoteFetch);
    try {
      const squadPlayers = [
        { ...player, id: "g1", name: "Goalkeeper", position: "goalkeeper" as const },
        ...Array.from({ length: 5 }, (_, index) => ({ ...player, id: `d${index + 1}`, name: `Defender ${index + 1}`, position: "defender" as const, points: 50 - index, linedUp: index < 4 })),
        ...Array.from({ length: 5 }, (_, index) => ({ ...player, id: `m${index + 1}`, name: `Midfielder ${index + 1}`, position: "midfielder" as const, points: 50 - index, linedUp: index < 3 })),
        ...Array.from({ length: 3 }, (_, index) => ({ ...player, id: `f${index + 1}`, name: `Forward ${index + 1}`, position: "forward" as const, points: 50 - index, linedUp: true }))
      ];
      const lineupPlayers = [squadPlayers[0]!, ...squadPlayers.slice(1, 5), ...squadPlayers.slice(6, 9), ...squadPlayers.slice(11, 14)];
      persistRealisticViews(context, squadPlayers, lineupPlayers);
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      const response = await agent.get("/api/v1/me/comunio/analysis/lineup");

      expect(response.status).toBe(200);
      expect(response.body.summary).toMatchObject({ availablePlayerCount: 14, eligiblePlayerCount: 14, formationCount: 7 });
      expect(response.body.recommendation.selectedPlayers).toHaveLength(11);
      expect(new Set(response.body.recommendation.selectedPlayers.map(({ player: item }: { player: { id: string } }) => item.id)).size).toBe(11);
      expect(response.body.comparison).toMatchObject({ available: true, currentLineupComplete: true, currentFormation: "4-3-3" });
      expect(remoteFetch).not.toHaveBeenCalled();
      const logs = JSON.stringify([...warning.mock.calls, ...error.mock.calls]);
      expect(logs).not.toContain("synthetic-connection-secret");
      expect(logs).not.toContain("Example Player");
    } finally {
      vi.unstubAllGlobals();
      warning.mockRestore();
      error.mockRestore();
      context.cleanup();
    }
  });

  it("liefert ohne Sync den bestehenden Daten-fehlen-Fehler", async () => {
    const context = createTestApplication();
    try {
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      const response = await agent.get("/api/v1/me/comunio/analysis/squad");
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("COMUNIO_DATA_NOT_SYNCED");
      const marketResponse = await agent.get("/api/v1/me/comunio/analysis/transfer-market");
      expect(marketResponse.status).toBe(404);
      expect(marketResponse.body.error.code).toBe("COMUNIO_DATA_NOT_SYNCED");
      const lineupResponse = await agent.get("/api/v1/me/comunio/analysis/lineup");
      expect(lineupResponse.status).toBe(404);
      expect(lineupResponse.body.error.code).toBe("COMUNIO_DATA_NOT_SYNCED");
    } finally {
      context.cleanup();
    }
  });

  it("liefert Squad und Transfermarkt aus persistierten kanonischen Daten mit 200", async () => {
    const context = createTestApplication();
    try {
      persistRealisticViews(context);
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });

      const squad = await agent.get("/api/v1/me/comunio/squad");
      const market = await agent.get("/api/v1/me/comunio/transfer-market");

      expect(squad.status).toBe(200);
      expect(squad.body.players[0]).toMatchObject({
        id: "remote-player-1", remotePlayerId: "remote-player-1", position: "midfielder", linedUp: true, onMarket: false,
        lastPoints: null, statusInfo: null
      });
      expect(squad.body.players[0].playerUuid).toMatch(/^[0-9a-f-]{36}$/);
      expect(typeof squad.body.players[0].linedUp).toBe("boolean");
      expect(typeof squad.body.players[0].onMarket).toBe("boolean");
      expect(market.status).toBe(200);
      expect(market.body.players[0]).toMatchObject({
        id: "market-player-1", remotePlayerId: "market-player-1", lastPoints: null, linedUp: null, onMarket: null
      });
      expect(market.body.players[0].playerUuid).toMatch(/^[0-9a-f-]{36}$/);
    } finally {
      context.cleanup();
    }
  });

  it("liefert Standings und Matchday mit echten Booleans aus SQLite-Flags", async () => {
    const context = createTestApplication();
    try {
      persistRealisticViews(context);
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });

      const standings = await agent.get("/api/v1/me/comunio/standings");
      const matchday = await agent.get("/api/v1/me/comunio/matchday");

      expect(standings.status).toBe(200);
      expect(standings.body.items[0]).toMatchObject({ blocked: false, negativeBudget: true });
      expect(standings.body.items[0].position).toBe(1);
      expect(typeof standings.body.items[0].blocked).toBe("boolean");
      expect(typeof standings.body.items[0].negativeBudget).toBe("boolean");
      expect(matchday.status).toBe(200);
      expect(matchday.body).toMatchObject({ started: true, finished: false });
      expect(matchday.body.matches[0]).toMatchObject({
        homeName: "Home FC", guestName: "Guest FC", homeGoals: 2, guestGoals: 1,
        kickoff: "2026-07-21T18:00:00.000Z", started: true, matchReportPresent: false
      });
      expect(typeof matchday.body.matches[0].started).toBe("boolean");
      expect(typeof matchday.body.matches[0].matchReportPresent).toBe("boolean");
    } finally {
      context.cleanup();
    }
  });

  it("korrigiert bestehende unknown-Lineups beim Lesen aus dem Squad desselben Sync-Laufs", async () => {
    const context = createTestApplication();
    try {
      persistRealisticViews(context);
      const snapshot = context.db.prepare("SELECT id,lineup_json AS lineup FROM comunio_lineup_snapshots ORDER BY observed_at DESC LIMIT 1").get() as { id: string; lineup: string };
      const stored = JSON.parse(snapshot.lineup) as Array<Record<string, unknown>>;
      context.db.prepare("UPDATE comunio_lineup_snapshots SET lineup_json = ? WHERE id = ?").run(JSON.stringify(stored.map((entry) => ({ ...entry, position: "unknown" }))), snapshot.id);
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });

      const lineup = await agent.get("/api/v1/me/comunio/lineup");
      expect(lineup.status).toBe(200);
      expect(lineup.body.players[0].position).toBe("midfielder");
    } finally {
      context.cleanup();
    }
  });

  it("konvertiert nur persistierte Booleans und 0/1 kontrolliert", () => {
    expect(normalizeStoredBoolean(true)).toBe(true);
    expect(normalizeStoredBoolean(false)).toBe(false);
    expect(normalizeStoredBoolean(1)).toBe(true);
    expect(normalizeStoredBoolean(0)).toBe(false);
    expect(normalizeStoredBoolean(null)).toBeNull();
    expect(() => normalizeStoredBoolean(2)).toThrow("Invalid persisted boolean representation");
    expect(() => normalizeStoredBoolean(-1)).toThrow("Invalid persisted boolean representation");
    expect(() => normalizeStoredBoolean("1")).toThrow("Invalid persisted boolean representation");
  });

  it("lehnt ungueltige Standings- und Matchday-Kernstrukturen weiterhin mit 400 ab", async () => {
    const context = createTestApplication();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      vi.spyOn(context.services.comunioSync, "view").mockImplementation((_userId, kind) => {
        if (kind === "standings") return { observedAt: null, items: [{ privateText: "DO_NOT_LOG_PAYLOAD" }] } as never;
        return { observedAt: null, id: null, matchdayKey: null, season: null, started: null, finished: null, matches: [{ privateText: "DO_NOT_LOG_PAYLOAD" }] } as never;
      });
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });

      expect((await agent.get("/api/v1/me/comunio/standings")).status).toBe(400);
      expect((await agent.get("/api/v1/me/comunio/matchday")).status).toBe(400);
      const logs = JSON.stringify(warning.mock.calls);
      expect(logs).toContain("items.0.remoteUserId");
      expect(logs).toContain("matches.0.id");
      expect(logs).not.toContain("DO_NOT_LOG_PAYLOAD");
    } finally {
      warning.mockRestore();
      context.cleanup();
    }
  });

  it("loggt in test vollstaendige Zod-Pfade, aber keine Payloadwerte", async () => {
    const context = createTestApplication();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      vi.spyOn(context.services.comunioSync, "view").mockReturnValue({
        observedAt: null,
        tactic: null,
        players: [{ id: "DO_NOT_LOG_PRIVATE_VALUE", privateText: "DO_NOT_LOG_PAYLOAD" }]
      } as never);
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      const response = await agent.get("/api/v1/me/comunio/squad");
      const logs = JSON.stringify(warning.mock.calls);

      expect(response.status).toBe(400);
      expect(logs).toContain("players.0.name");
      expect(logs).toContain("players.0.position");
      expect(logs).not.toContain("DO_NOT_LOG_PRIVATE_VALUE");
      expect(logs).not.toContain("DO_NOT_LOG_PAYLOAD");
      expect(JSON.stringify(response.body)).not.toContain("DO_NOT_LOG_PRIVATE_VALUE");
      expect(JSON.stringify(response.body)).not.toContain("DO_NOT_LOG_PAYLOAD");
    } finally {
      warning.mockRestore();
      context.cleanup();
    }
  });

  it("deaktiviert die Zod-Pfad-Diagnose in production", async () => {
    const context = createTestApplication({ nodeEnv: "production" });
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      vi.spyOn(context.services.comunioSync, "view").mockReturnValue({ observedAt: null, tactic: null, players: [{}] } as never);
      const login = await request(context.app).post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      const response = await request(context.app)
        .get("/api/v1/me/comunio/squad")
        .set("Cookie", login.headers["set-cookie"]);
      expect(response.status).toBe(400);
      expect(warning).not.toHaveBeenCalled();
    } finally {
      warning.mockRestore();
      context.cleanup();
    }
  });
});
