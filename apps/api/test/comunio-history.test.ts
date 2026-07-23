import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { analyzeLineup, analyzeSquad, analyzeTransferMarket, calculateValueChange, selectDailyLast } from "@comunio/domain";
import type { NormalizedPlayer, NormalizedSyncData } from "../src/integrations/comunio/response-normalizer.js";
import { seedIds } from "../src/database/seed.js";
import { createTestApplication } from "./helpers.js";
import { ComunioReadOnlyClient } from "../src/integrations/comunio/read-only-client.js";

const basePlayer: NormalizedPlayer = {
  id: "player-one", name: "Example Player", clubId: "club-one", clubName: "Example FC", position: "midfielder",
  marketValue: 1_000_000, recommendedPrice: null, points: 20, lastPoints: null, averagePoints: null,
  matchdayPoints: null, livePoints: null, status: "fit", statusInfo: null, linedUp: true,
  watched: null, onMarket: false, substitute: null, matchStatus: null
};

function data(overrides: { player?: Partial<NormalizedPlayer>; balance?: number | null; market?: boolean; formation?: string } = {}): NormalizedSyncData {
  const player = { ...basePlayer, ...overrides.player };
  return {
    root: { budget: overrides.balance === undefined ? 500_000 : overrides.balance, teamValue: null, teamCount: null, teamCountLinedup: null },
    squad: { tactic: overrides.formation ?? "4-4-2", players: [player] },
    lineup: { tactic: overrides.formation ?? "4-4-2", players: player.linedUp === false ? [] : [player] },
    market: { observedAt: null, nextTransfersAt: null, remaining: null, players: overrides.market ? [{ ...player, onMarket: true }] : [] },
    offers: { credit: overrides.balance === undefined ? 500_000 : overrides.balance, items: [] },
    standings: { items: [{ remoteUserId: "remote-user", displayName: null, position: 2, totalPoints: player.points, lastPoints: null, livePoints: null, teamValue: null, blocked: null, negativeBudget: null }] },
    stats: { points: player.points, position: 2, trend: null },
    matchday: { id: null, matchdayKey: null, season: null, started: null, finished: null, matches: [] }
  };
}

function capture(context: ReturnType<typeof createTestApplication>, input: NormalizedSyncData, capturedAt: string, runId?: string) {
  const connection = context.services.comunioConnections.getOwn(seedIds.conoUser)
    ?? context.services.comunioConnections.saveOwn(seedIds.conoUser, { accountLabel: "History fixture", externalUsername: "remote-user", secret: "synthetic-secret" });
  const id = runId ?? context.repositories.comunioSync.startRun(seedIds.conoUser, connection.id, capturedAt);
  if (!runId) context.repositories.comunioSync.finishRun({ userId: seedIds.conoUser, runId: id, status: "success", finishedAt: capturedAt });
  const squadAnalysis = analyzeSquad({ players: input.squad.players, balance: input.root.budget, transferMarketPlayerCount: input.market.players.length });
  const transferAnalysis = analyzeTransferMarket({ squadPlayers: input.squad.players, marketPlayers: input.market.players, balance: input.root.budget });
  const lineupAnalysis = analyzeLineup({ squadPlayers: input.squad.players, currentLineup: input.lineup.players });
  return context.repositories.comunioHistory.capture({ userId: seedIds.conoUser, communityId: "community-one", remoteUserId: "remote-user", syncRunId: id, capturedAt, data: input, squadAnalysis, transferAnalysis, lineupAnalysis });
}

describe("Comunio Phase 3D history", () => {
  it("erzeugt den Snapshot automatisch nach erfolgreichem Sync", async () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true, comunioCommunityId: "community-one", comunioRemoteUserId: "remote-user" });
    const fetchAll = vi.spyOn(ComunioReadOnlyClient.prototype, "fetchAll").mockResolvedValue({
      root: { user: { budget: 500_000, teamValue: 1_000_000, teamCount: 1, teamCountLinedup: 1 } },
      squad: { items: [{ id: "player-one", name: "Example Player", position: "midfielder", quotedprice: 1_000_000, points: 20 }], tactic: "4-4-2" },
      lineup: { items: { lineup: { midfielder: { id: "player-one", name: "Example Player", position: "midfielder" } } }, tactic: "4-4-2" },
      market: { items: [], remaining: 0 }, offers: { credit: 500_000, items: [] },
      standings: { items: [{ id: "remote-user", totalPoints: 20, _embedded: { user: { id: "remote-user", position: 2 } } }] },
      stats: { points: 20, position: 2 }, matchday: { id: "one", matchdayKey: "1", items: [] }
    });
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    try {
      context.services.comunioConnections.saveOwn(seedIds.conoUser, { accountLabel: "History sync", externalUsername: "remote-user", secret: "synthetic-secret" });
      const run = await context.services.comunioSync.sync(seedIds.conoUser);
      expect(run.status).toBe("success");
      expect((context.db.prepare("SELECT COUNT(*) AS count FROM history_snapshots").get() as { count: number }).count).toBe(1);
      expect(context.repositories.comunioHistory.summary(seedIds.conoUser).availability.latestSnapshotPersistence).toBe("success");
      expect(JSON.stringify(info.mock.calls)).not.toContain("synthetic-secret");
    } finally { info.mockRestore(); fetchAll.mockRestore(); context.cleanup(); }
  });

  it("hält Snapshotfehler getrennt und lässt erfolgreich synchronisierte aktuelle Daten bestehen", async () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true, comunioCommunityId: "community-one", comunioRemoteUserId: "remote-user" });
    const fetchAll = vi.spyOn(ComunioReadOnlyClient.prototype, "fetchAll").mockResolvedValue({
      root: { user: { budget: null, teamValue: null, teamCount: null, teamCountLinedup: null } },
      squad: { items: [{ id: "player-one", name: "Example Player", position: "midfielder" }] }, lineup: { items: { lineup: {} } },
      market: { items: [] }, offers: { credit: null, items: [] }, standings: { items: [] }, stats: { points: null }, matchday: { items: [] }
    });
    const captureFailure = vi.spyOn(context.repositories.comunioHistory, "capture").mockImplementation(() => { throw new Error("PRIVATE_INTERNAL_DETAIL"); });
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      context.services.comunioConnections.saveOwn(seedIds.conoUser, { accountLabel: "History sync", externalUsername: "remote-user", secret: "synthetic-secret" });
      const run = await context.services.comunioSync.sync(seedIds.conoUser);
      expect(run.status).toBe("success");
      expect(context.repositories.comunioSync.latestView(seedIds.conoUser, "squad")).not.toBeNull();
      expect(context.repositories.comunioHistory.summary(seedIds.conoUser).availability).toMatchObject({ hasSnapshots: false, latestSnapshotPersistence: "failed", latestSnapshotErrorCode: "HISTORY_SNAPSHOT_FAILED" });
      expect(JSON.stringify(warning.mock.calls)).not.toContain("PRIVATE_INTERNAL_DETAIL");
      expect(JSON.stringify(warning.mock.calls)).not.toContain("synthetic-secret");
    } finally { warning.mockRestore(); captureFailure.mockRestore(); fetchAll.mockRestore(); context.cleanup(); }
  });

  it("berechnet Differenzen und Daily-Endstände ohne erfundene Mittelwerte", () => {
    expect(calculateValueChange(100, 125)).toEqual({ previous: 100, current: 125, absolute: 25, percentage: 0.25 });
    expect(calculateValueChange(0, 5).percentage).toBeNull();
    expect(calculateValueChange(null, 5).absolute).toBeNull();
    expect(selectDailyLast([{ capturedAt: "2026-07-21T08:00:00Z", value: 1 }, { capturedAt: "2026-07-21T20:00:00Z", value: 2 }, { capturedAt: "2026-07-22T10:00:00Z", value: 3 }]).map(({ value }) => value)).toEqual([2, 3]);
  });

  it("speichert pro Sync genau einen append-only Snapshot und für einen neuen Sync einen weiteren", () => {
    const context = createTestApplication();
    try {
      const first = capture(context, data(), "2026-07-21T08:00:00.000Z");
      const storedRun = context.db.prepare("SELECT sync_run_id AS id FROM history_snapshots LIMIT 1").get() as { id: string };
      const duplicate = capture(context, data(), "2026-07-21T08:00:00.000Z", storedRun.id);
      expect(duplicate).toEqual({ snapshotId: first.snapshotId, created: false });
      capture(context, data(), "2026-07-22T08:00:00.000Z");
      expect((context.db.prepare("SELECT COUNT(*) AS count FROM history_snapshots").get() as { count: number }).count).toBe(2);
    } finally { context.cleanup(); }
  });

  it("speichert Metadaten, Account- und Spielerwerte samt null unverändert", () => {
    const context = createTestApplication();
    try {
      const snapshot = capture(context, data({ balance: null, player: { marketValue: null, points: null, status: null }, market: true }), "2026-07-21T08:00:00.000Z");
      const account = context.db.prepare("SELECT * FROM history_account_values WHERE snapshot_id=?").get(snapshot.snapshotId) as Record<string, unknown>;
      const player = context.db.prepare("SELECT * FROM history_player_values WHERE snapshot_id=?").get(snapshot.snapshotId) as Record<string, unknown>;
      expect(account.balance).toBeNull(); expect(account.total_wealth).toBeNull();
      expect(player).toMatchObject({ market_value: null, points: null, in_squad: 1, on_transfer_market: 1, lined_up: 1 });
      expect(JSON.stringify([...Object.keys(account), ...Object.keys(player)])).not.toMatch(/cookie|authorization|token|secret/i);
    } finally { context.cleanup(); }
  });

  it("rollt bei einem Detailfehler den vollständigen Snapshot atomar zurück", () => {
    const context = createTestApplication();
    try {
      context.db.exec("CREATE TRIGGER reject_history_player BEFORE INSERT ON history_player_values BEGIN SELECT RAISE(ABORT, 'controlled'); END;");
      expect(() => capture(context, data(), "2026-07-21T08:00:00.000Z")).toThrow("controlled");
      expect((context.db.prepare("SELECT COUNT(*) AS count FROM history_snapshots").get() as { count: number }).count).toBe(0);
      expect((context.db.prepare("SELECT COUNT(*) AS count FROM history_account_values").get() as { count: number }).count).toBe(0);
    } finally { context.cleanup(); }
  });

  it("liefert leere Summary sowie chronologische Team- und Spielerhistorie über lokale GET-Routen", async () => {
    const context = createTestApplication();
    try {
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      const empty = await agent.get("/api/v1/me/comunio/history/summary");
      expect(empty.status).toBe(200); expect(empty.body.availability.hasSnapshots).toBe(false);
      capture(context, data(), "2026-07-21T08:00:00.000Z");
      capture(context, data({ player: { marketValue: 1_500_000, points: 25, status: "injured" }, balance: 400_000, market: true }), "2026-07-22T08:00:00.000Z");
      const summary = await agent.get("/api/v1/me/comunio/history/summary");
      const team = await agent.get("/api/v1/me/comunio/history/team?granularity=raw&limit=20");
      const player = await agent.get("/api/v1/me/comunio/history/players/player-one");
      expect(summary.body).toMatchObject({ availability: { snapshotCount: 2 }, changes: { balance: { absolute: -100000 }, squadMarketValue: { absolute: 500000 } } });
      expect(team.body.points.map((point: { capturedAt: string }) => point.capturedAt)).toEqual(["2026-07-21T08:00:00.000Z", "2026-07-22T08:00:00.000Z"]);
      expect(player.body.marketValue).toMatchObject({ highest: 1500000, lowest: 1000000, sinceFirst: { absolute: 500000 } });
      expect(player.body.statusChange).toMatchObject({ previous: "fit", current: "injured", firstObservedChangeAt: "2026-07-22T08:00:00.000Z" });
    } finally { context.cleanup(); }
  });

  it("erkennt Ereignisse neutral und findet Spieler auch nach Verlassen des aktuellen Kaders", async () => {
    const context = createTestApplication();
    try {
      capture(context, data(), "2026-07-21T08:00:00.000Z");
      const second = data({ formation: "3-5-2" });
      const newcomer = { ...basePlayer, id: "player-two", name: "New Example" };
      second.squad.players = [newcomer]; second.lineup.players = [newcomer]; second.market.players = [{ ...basePlayer, status: "injured", onMarket: true }];
      capture(context, second, "2026-07-22T08:00:00.000Z");
      const snapshots = context.db.prepare("SELECT id FROM history_snapshots ORDER BY captured_at").all() as Array<{ id: string }>;
      context.db.prepare("UPDATE history_account_values SET recommended_formation=? WHERE snapshot_id=?").run("4-4-2", snapshots[0].id);
      context.db.prepare("UPDATE history_account_values SET recommended_formation=? WHERE snapshot_id=?").run("3-5-2", snapshots[1].id);
      const events = context.repositories.comunioHistory.events(seedIds.conoUser, { limit: 100 });
      expect(events.events.map(({ type }) => type)).toEqual(expect.arrayContaining(["player_joined_squad", "player_left_squad", "player_added_market", "status_changed", "lineup_removed", "formation_changed"]));
      expect(JSON.stringify(events)).not.toMatch(/gekauft|verkauft/i);
      expect(context.repositories.comunioHistory.player(seedIds.conoUser, "player-one", { limit: 20, granularity: "raw" }).lastEntry.inSquad).toBe(false);
    } finally { context.cleanup(); }
  });

  it("weist ungültige Zeitfilter, Granularität und zu große Limits kontrolliert zurück", async () => {
    const context = createTestApplication();
    try {
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      expect((await agent.get("/api/v1/me/comunio/history/team?from=2026-07-22T00:00:00.000Z&to=2026-07-21T00:00:00.000Z")).status).toBe(400);
      expect((await agent.get("/api/v1/me/comunio/history/team?granularity=weekly")).status).toBe(400);
      expect((await agent.get("/api/v1/me/comunio/history/team?limit=1001")).status).toBe(400);
    } finally { context.cleanup(); }
  });
});
