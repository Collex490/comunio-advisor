import { randomUUID } from "node:crypto";
import type { SqliteDatabase } from "../database/database.js";
import type { NormalizedSyncData } from "../integrations/comunio/response-normalizer.js";

/** Persistence primitives for read-only Comunio imports.
 *  All methods require the authenticated owner; no remote credentials or
 *  transport payloads are accepted here.
 */
export type ComunioSyncRun = {
  id: string;
  userId: string;
  connectionId: string;
  status: "running" | "success" | "partial" | "failed";
  startedAt: string;
  finishedAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
};

export function normalizeStoredBoolean(value: unknown): boolean | null {
  if (value === null) return null;
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  throw new Error("Invalid persisted boolean representation.");
}

export class ComunioSyncRepository {
  constructor(private readonly db: SqliteDatabase) {}

  startRun(userId: string, connectionId: string, now = new Date().toISOString()): string {
    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO comunio_sync_runs
        (id, user_id, connection_id, status, started_at)
      VALUES (?, ?, ?, 'running', ?)
    `).run(id, userId, connectionId, now);
    return id;
  }

  finishRun(input: {
    userId: string;
    runId: string;
    status: Exclude<ComunioSyncRun["status"], "running">;
    finishedAt?: string;
    errorCode?: string | null;
    errorMessage?: string | null;
  }): boolean {
    return this.db.prepare(`
      UPDATE comunio_sync_runs
      SET status = ?, finished_at = ?, error_code = ?, error_message = ?
      WHERE id = ? AND user_id = ? AND status = 'running'
    `).run(
      input.status,
      input.finishedAt ?? new Date().toISOString(),
      input.errorCode ?? null,
      input.errorMessage ?? null,
      input.runId,
      input.userId
    ).changes === 1;
  }

  latestRun(userId: string): ComunioSyncRun | null {
    const row = this.db.prepare(`
      SELECT id, user_id AS userId, connection_id AS connectionId,
             status, started_at AS startedAt, finished_at AS finishedAt,
             error_code AS errorCode, error_message AS errorMessage
      FROM comunio_sync_runs
      WHERE user_id = ?
      ORDER BY started_at DESC
      LIMIT 1
    `).get(userId) as ComunioSyncRun | undefined;
    return row ?? null;
  }

  persistData(input: { userId: string; connectionId: string; runId: string; remoteUserId: string; communityId: string; sourceEndpoints: Record<string, string>; data: NormalizedSyncData; observedAt?: string }): void {
    const observedAt = input.observedAt ?? new Date().toISOString();
    const bool = (value: boolean | null) => value === null ? null : value ? 1 : 0;
    const run = this.db.prepare("SELECT 1 FROM comunio_sync_runs WHERE id = ? AND user_id = ? AND connection_id = ?").get(input.runId, input.userId, input.connectionId);
    if (!run) throw new Error("Sync-Lauf gehört nicht zum Benutzer.");
    const transaction = this.db.transaction(() => {
      const remoteRow = this.db.prepare("SELECT id FROM comunio_remote_users WHERE user_id = ? AND connection_id = ? AND remote_user_id = ?").get(input.userId, input.connectionId, input.remoteUserId) as { id: string } | undefined;
      const remoteId = remoteRow?.id ?? randomUUID();
      this.db.prepare(`INSERT INTO comunio_remote_users(id,user_id,connection_id,remote_user_id,remote_community_id,display_name,blocked,observed_at,source_endpoint) VALUES(?,?,?,?,NULL,NULL,NULL,?,?) ON CONFLICT(user_id,connection_id,remote_user_id) DO UPDATE SET observed_at=excluded.observed_at, source_endpoint=excluded.source_endpoint`).run(remoteId, input.userId, input.connectionId, input.remoteUserId, observedAt, input.sourceEndpoints.squad);
      const squadId = randomUUID();
      this.db.prepare(`INSERT INTO comunio_squad_snapshots(id,user_id,sync_run_id,remote_user_id,observed_at,source_endpoint,tactic,raw_excerpt) VALUES(?,?,?,?,?,?,?,NULL)`).run(squadId, input.userId, input.runId, input.remoteUserId, observedAt, input.sourceEndpoints.squad, JSON.stringify(input.data.squad.tactic));
      const squadInsert = this.db.prepare(`INSERT INTO comunio_squad_players(id,user_id,snapshot_id,remote_player_id,player_uuid,name,club_id,club_name,position,market_value_cents,recommended_value_cents,points,average_points,matchday_points,status,lined_up,on_market,observed_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
      for (const p of input.data.squad.players) squadInsert.run(randomUUID(), input.userId, squadId, p.remotePlayerId ?? p.id, p.playerUuid ?? null, p.name, p.clubId, p.clubName, p.position, p.marketValue, p.recommendedPrice, p.points, p.averagePoints, p.matchdayPoints, p.status, bool(p.linedUp), bool(p.onMarket), observedAt);
      const lineupId = randomUUID();
      this.db.prepare(`INSERT INTO comunio_lineup_snapshots(id,user_id,sync_run_id,remote_user_id,observed_at,source_endpoint,tactic,lineup_json,raw_excerpt) VALUES(?,?,?,?,?,?,?,?,'')`).run(lineupId, input.userId, input.runId, input.remoteUserId, observedAt, input.sourceEndpoints.lineup, JSON.stringify(input.data.lineup.tactic), JSON.stringify(input.data.lineup.players));
      const marketId = randomUUID();
      this.db.prepare(`INSERT INTO comunio_transfer_market_snapshots(id,user_id,sync_run_id,observed_at,source_endpoint,next_transfers_at,remaining,raw_excerpt) VALUES(?,?,?,?,?,?,?,NULL)`).run(marketId, input.userId, input.runId, observedAt, input.sourceEndpoints.market, input.data.market.nextTransfersAt, input.data.market.remaining);
      const marketInsert = this.db.prepare(`INSERT INTO comunio_transfer_market_players(id,user_id,snapshot_id,remote_player_id,player_uuid,remote_owner_id,name,club_name,position,market_value_cents,recommended_value_cents,asking_price_cents,points,trend,status,observed_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
      for (const p of input.data.market.players) marketInsert.run(randomUUID(), input.userId, marketId, p.remotePlayerId ?? p.id, p.playerUuid ?? null, null, p.name, p.clubName, p.position, p.marketValue, p.recommendedPrice, null, p.points, null, p.status, observedAt);
      const standingsId = randomUUID();
      this.db.prepare(`INSERT INTO comunio_standings_snapshots(id,user_id,sync_run_id,remote_community_id,observed_at,source_endpoint,period) VALUES(?,?,?,?,?,?,?)`).run(standingsId, input.userId, input.runId, input.communityId, observedAt, input.sourceEndpoints.standings, "total");
      const standingInsert = this.db.prepare(`INSERT INTO comunio_standing_entries(id,user_id,snapshot_id,remote_user_id,display_name,position,total_points,last_points,live_points,team_value_cents,blocked,negative_budget) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
      for (const item of input.data.standings.items) standingInsert.run(randomUUID(), input.userId, standingsId, item.remoteUserId, item.displayName, item.position, item.totalPoints, item.lastPoints, item.livePoints, item.teamValue, bool(item.blocked), bool(item.negativeBudget));
      const matchdayId = randomUUID();
      this.db.prepare(`INSERT INTO comunio_matchday_snapshots(id,user_id,sync_run_id,matchday_id,matchday_key,season,observed_at,source_endpoint,started,finished) VALUES(?,?,?,?,?,?,?,?,?,?)`).run(matchdayId, input.userId, input.runId, input.data.matchday.id, input.data.matchday.matchdayKey, JSON.stringify(input.data.matchday.season), observedAt, input.sourceEndpoints.matchday, bool(input.data.matchday.started), bool(input.data.matchday.finished));
      const matchInsert = this.db.prepare(`INSERT INTO comunio_matches(id,user_id,snapshot_id,remote_match_id,home_id,home_name,home_goals,guest_id,guest_name,guest_goals,kickoff_at,started,match_report_present) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`);
      for (const match of input.data.matchday.matches) matchInsert.run(randomUUID(), input.userId, matchdayId, match.id, match.homeId, match.homeName, match.homeGoals, match.guestId, match.guestName, match.guestGoals, match.kickoff, bool(match.started), bool(match.matchReportPresent));
      this.db.prepare("UPDATE comunio_sync_runs SET budget = ?, team_value = ?, team_count = ?, team_count_linedup = ?, credit = ?, offers_json = ? WHERE id = ? AND user_id = ?").run(input.data.root.budget, input.data.root.teamValue, input.data.root.teamCount, input.data.root.teamCountLinedup, input.data.offers.credit, JSON.stringify(input.data.offers.items), input.runId, input.userId);
    });
    transaction();
  }

  latestView(userId: string, kind: "squad" | "lineup" | "market" | "standings" | "matchday" | "balance") {
    if (kind === "squad") {
      const snapshot = this.db.prepare("SELECT s.id, s.observed_at AS observedAt, s.tactic FROM comunio_squad_snapshots s JOIN comunio_sync_runs r ON r.id = s.sync_run_id AND r.status IN ('success','partial') WHERE s.user_id = ? ORDER BY r.started_at DESC, s.observed_at DESC LIMIT 1").get(userId) as { id: string; observedAt: string; tactic: string | null } | undefined;
      if (!snapshot) return null;
      const rows = this.db.prepare("SELECT remote_player_id AS id,player_uuid AS playerUuid,remote_player_id AS remotePlayerId,name,club_id AS clubId,club_name AS clubName,position,market_value_cents AS marketValue,recommended_value_cents AS recommendedPrice,points,NULL AS lastPoints,average_points AS averagePoints,matchday_points AS matchdayPoints,NULL AS livePoints,status,NULL AS statusInfo,lined_up AS linedUp,NULL AS watched,on_market AS onMarket,NULL AS substitute,NULL AS matchStatus FROM comunio_squad_players WHERE user_id = ? AND snapshot_id = ? ORDER BY name").all(userId, snapshot.id) as Array<Record<string, unknown> & { linedUp: number | null; onMarket: number | null }>;
      const players = rows.map((row) => ({
        ...row,
        linedUp: normalizeStoredBoolean(row.linedUp),
        onMarket: normalizeStoredBoolean(row.onMarket)
      }));
      return { observedAt: snapshot.observedAt, tactic: snapshot.tactic ? JSON.parse(snapshot.tactic) : null, players };
    }
    if (kind === "lineup") {
      const snapshot = this.db.prepare("SELECT s.sync_run_id AS syncRunId,s.observed_at AS observedAt,s.tactic,s.lineup_json AS lineup FROM comunio_lineup_snapshots s JOIN comunio_sync_runs r ON r.id = s.sync_run_id AND r.status IN ('success','partial') WHERE s.user_id = ? ORDER BY r.started_at DESC, s.observed_at DESC LIMIT 1").get(userId) as { syncRunId: string; observedAt: string; tactic: string | null; lineup: string } | undefined;
      if (!snapshot) return null;
      const squadPositions = this.db.prepare("SELECT p.remote_player_id AS id,p.player_uuid AS playerUuid,p.position FROM comunio_squad_players p JOIN comunio_squad_snapshots s ON s.id = p.snapshot_id AND s.user_id = p.user_id WHERE p.user_id = ? AND s.sync_run_id = ?").all(userId, snapshot.syncRunId) as Array<{ id: string; playerUuid: string | null; position: string }>;
      const positionByPlayerId = new Map(squadPositions.map(({ id, position }) => [id, position]));
      const uuidByPlayerId = new Map(squadPositions.map(({ id, playerUuid }) => [id, playerUuid]));
      const uuidByRemoteId = this.db.prepare("SELECT id FROM players WHERE provider='comunio' AND external_player_id=?");
      const players = (JSON.parse(snapshot.lineup) as Array<Record<string, unknown>>).map((entry) => ({
        ...entry,
        remotePlayerId: entry.remotePlayerId ?? entry.id,
        playerUuid: entry.playerUuid ?? uuidByPlayerId.get(String(entry.id)) ?? (uuidByRemoteId.get(String(entry.id)) as { id: string } | undefined)?.id ?? null,
        position: entry.position === "unknown" ? positionByPlayerId.get(String(entry.id)) ?? "unknown" : entry.position
      }));
      return { observedAt: snapshot.observedAt, tactic: snapshot.tactic ? JSON.parse(snapshot.tactic) : null, players };
    }
    if (kind === "market") {
      const snapshot = this.db.prepare("SELECT s.id,s.observed_at AS observedAt,s.next_transfers_at AS nextTransfersAt,s.remaining FROM comunio_transfer_market_snapshots s JOIN comunio_sync_runs r ON r.id = s.sync_run_id AND r.status IN ('success','partial') WHERE s.user_id = ? ORDER BY r.started_at DESC, s.observed_at DESC LIMIT 1").get(userId) as { id: string; observedAt: string; nextTransfersAt: string | null; remaining: number | null } | undefined;
      if (!snapshot) return null;
      return { observedAt: snapshot.observedAt, nextTransfersAt: snapshot.nextTransfersAt, remaining: snapshot.remaining, players: this.db.prepare("SELECT remote_player_id AS id,player_uuid AS playerUuid,remote_player_id AS remotePlayerId,name,NULL AS clubId,club_name AS clubName,position,market_value_cents AS marketValue,recommended_value_cents AS recommendedPrice,points,NULL AS lastPoints,NULL AS averagePoints,NULL AS matchdayPoints,NULL AS livePoints,status,NULL AS statusInfo,NULL AS linedUp,NULL AS watched,NULL AS onMarket,NULL AS substitute,NULL AS matchStatus FROM comunio_transfer_market_players WHERE user_id = ? AND snapshot_id = ? ORDER BY name").all(userId, snapshot.id) };
    }
    if (kind === "standings") {
      const snapshot = this.db.prepare("SELECT s.id,s.observed_at AS observedAt FROM comunio_standings_snapshots s JOIN comunio_sync_runs r ON r.id = s.sync_run_id AND r.status IN ('success','partial') WHERE s.user_id = ? ORDER BY r.started_at DESC, s.observed_at DESC LIMIT 1").get(userId) as { id: string; observedAt: string } | undefined;
      if (!snapshot) return null;
      const rows = this.db.prepare("SELECT remote_user_id AS remoteUserId,display_name AS displayName,position,total_points AS totalPoints,last_points AS lastPoints,live_points AS livePoints,team_value_cents AS teamValue,blocked,negative_budget AS negativeBudget FROM comunio_standing_entries WHERE user_id = ? AND snapshot_id = ? ORDER BY position").all(userId, snapshot.id) as Array<Record<string, unknown> & { blocked: unknown; negativeBudget: unknown }>;
      const usesZeroBasedPositions = rows.some((row) => row.position === 0);
      const items = rows.map((row) => ({
        ...row,
        position: usesZeroBasedPositions && typeof row.position === "number" ? row.position + 1 : row.position,
        blocked: normalizeStoredBoolean(row.blocked),
        negativeBudget: normalizeStoredBoolean(row.negativeBudget)
      }));
      return { observedAt: snapshot.observedAt, items };
    }
    if (kind === "matchday") {
      const snapshot = this.db.prepare("SELECT s.id,s.observed_at AS observedAt,s.matchday_id AS idValue,s.matchday_key AS matchdayKey,s.season,s.started,s.finished FROM comunio_matchday_snapshots s JOIN comunio_sync_runs r ON r.id = s.sync_run_id AND r.status IN ('success','partial') WHERE s.user_id = ? ORDER BY r.started_at DESC, s.observed_at DESC LIMIT 1").get(userId) as { id: string; observedAt: string; idValue: string | null; matchdayKey: string | null; season: string; started: number | null; finished: number | null } | undefined;
      if (!snapshot) return null;
      const rows = this.db.prepare("SELECT remote_match_id AS id,home_id AS homeId,home_name AS homeName,home_goals AS homeGoals,guest_id AS guestId,guest_name AS guestName,guest_goals AS guestGoals,kickoff_at AS kickoff,started,match_report_present AS matchReportPresent FROM comunio_matches WHERE user_id = ? AND snapshot_id = ? ORDER BY kickoff_at").all(userId, snapshot.id) as Array<Record<string, unknown> & { started: unknown; matchReportPresent: unknown }>;
      const matches = rows.map((row) => ({
        ...row,
        started: normalizeStoredBoolean(row.started),
        matchReportPresent: normalizeStoredBoolean(row.matchReportPresent)
      }));
      return {
        observedAt: snapshot.observedAt,
        id: snapshot.idValue,
        matchdayKey: snapshot.matchdayKey,
        season: snapshot.season ? JSON.parse(snapshot.season) : null,
        started: normalizeStoredBoolean(snapshot.started),
        finished: normalizeStoredBoolean(snapshot.finished),
        matches
      };
    }
    const row = this.db.prepare("SELECT started_at AS observedAt, budget, team_value AS teamValue, team_count AS teamCount, team_count_linedup AS teamCountLinedup, credit, offers_json AS offers FROM comunio_sync_runs WHERE user_id = ? AND status IN ('success','partial') ORDER BY started_at DESC LIMIT 1").get(userId) as { observedAt: string; budget: number | null; teamValue: number | null; teamCount: number | null; teamCountLinedup: number | null; credit: number | null; offers: string | null } | undefined;
    return row ? { observedAt: row.observedAt, budget: row.budget, teamValue: row.teamValue, teamCount: row.teamCount, teamCountLinedup: row.teamCountLinedup, credit: row.credit, offers: row.offers ? JSON.parse(row.offers) : [] } : null;
  }
}
