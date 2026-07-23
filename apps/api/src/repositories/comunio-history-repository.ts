import { randomUUID } from "node:crypto";
import type {
  HistoryGranularity, HistorySnapshotMetadata, HistorySummary, PlayerHistoryPoint,
  PlayerHistoryResponse, SquadHistoryEvent, TeamHistoryPoint, TeamHistoryResponse
} from "@comunio/contracts";
import { calculateValueChange, HISTORY_TIMEZONE, nullableExtrema, selectDailyLast } from "@comunio/domain";
import type { SqliteDatabase } from "../database/database.js";
import type { NormalizedPlayer, NormalizedSyncData } from "../integrations/comunio/response-normalizer.js";
import { AppError } from "../errors.js";
import { normalizeStoredBoolean } from "./comunio-sync-repository.js";

const HISTORY_SCHEMA_VERSION = 1;
type Areas = { squad: boolean; transferMarket: boolean; standings: boolean; matchday: boolean; lineup: boolean };
export type HistoryCaptureInput = {
  userId: string; communityId: string; remoteUserId: string; syncRunId: string; capturedAt?: string;
  syncStatus?: "success" | "partial"; areas?: Partial<Areas>; data: NormalizedSyncData;
  squadAnalysis: { summary: { squadMarketValue: number; totalWealth: number | null; totalPoints: number } };
  transferAnalysis: {
    buyRecommendations: Array<{ player: { id: string }; score: number; category: string; affordable: boolean | null }>;
    sellRecommendations: Array<{ player: { id: string }; score: number }>;
  };
  lineupAnalysis: {
    summary: { recommendedFormation: string | null; totalScore: number | null };
    recommendation: { selectedPlayers: Array<{ player: { id: string }; score: number }> } | null;
  };
};

type SnapshotRow = {
  snapshotId: string; communityId: string; remoteUserId: string; capturedAt: string; syncRunId: string;
  syncStatus: "success" | "partial"; status: "complete" | "partial"; schemaVersion: number;
  hasSquad: number; hasTransferMarket: number; hasStandings: number; hasMatchday: number; hasLineup: number;
};
type TeamRow = SnapshotRow & {
  balance: number | null; squadMarketValue: number | null; totalWealth: number | null; totalPoints: number | null;
  leaguePosition: number | null; squadSize: number | null; transferMarketCount: number | null;
  recommendedFormation: string | null; lineupScore: number | null;
};
type PlayerRow = SnapshotRow & {
  playerId: string; playerUuid: string | null; remotePlayerId: string; playerName: string; clubKey: string | null; clubName: string | null; position: PlayerHistoryPoint["position"];
  marketValue: number | null; points: number | null; playerStatus: string | null; inSquad: number; onTransferMarket: number;
  linedUp: number | null; inRecommendedLineup: number | null; buyScore: number | null; sellScore: number | null; lineupScore: number | null;
};

function bool(value: boolean | null): number | null { return value === null ? null : value ? 1 : 0; }
function requiredBool(value: unknown): boolean {
  const normalized = normalizeStoredBoolean(value);
  if (normalized === null) throw new Error("Persisted history flag must not be null.");
  return normalized;
}
function metadata(row: SnapshotRow): HistorySnapshotMetadata {
  return {
    snapshotId: row.snapshotId, communityId: row.communityId, remoteUserId: row.remoteUserId,
    capturedAt: row.capturedAt, syncRunId: row.syncRunId, syncStatus: row.syncStatus,
    snapshotStatus: row.status, schemaVersion: row.schemaVersion,
    availableAreas: {
      squad: requiredBool(row.hasSquad), transferMarket: requiredBool(row.hasTransferMarket),
      standings: requiredBool(row.hasStandings), matchday: requiredBool(row.hasMatchday), lineup: requiredBool(row.hasLineup)
    }
  };
}
function teamPoint(row: TeamRow): TeamHistoryPoint {
  return { ...metadata(row), balance: row.balance, squadMarketValue: row.squadMarketValue, totalWealth: row.totalWealth,
    totalPoints: row.totalPoints, leaguePosition: row.leaguePosition, squadSize: row.squadSize,
    transferMarketCount: row.transferMarketCount, recommendedFormation: row.recommendedFormation, lineupScore: row.lineupScore };
}
function playerPoint(row: PlayerRow): PlayerHistoryPoint {
  return { ...metadata(row), playerId: row.playerUuid ?? row.playerId, playerUuid: row.playerUuid, remotePlayerId: row.remotePlayerId, playerName: row.playerName, clubKey: row.clubKey,
    clubName: row.clubName, position: row.position, marketValue: row.marketValue, points: row.points, status: row.playerStatus,
    inSquad: requiredBool(row.inSquad), onTransferMarket: requiredBool(row.onTransferMarket),
    linedUp: normalizeStoredBoolean(row.linedUp), inRecommendedLineup: normalizeStoredBoolean(row.inRecommendedLineup),
    buyScore: row.buyScore, sellScore: row.sellScore, lineupScore: row.lineupScore };
}

const snapshotSelect = `s.id AS snapshotId,s.community_id AS communityId,s.remote_user_id AS remoteUserId,
  s.captured_at AS capturedAt,s.sync_run_id AS syncRunId,s.sync_status AS syncStatus,s.status,
  s.schema_version AS schemaVersion,s.has_squad AS hasSquad,s.has_transfer_market AS hasTransferMarket,
  s.has_standings AS hasStandings,s.has_matchday AS hasMatchday,s.has_lineup AS hasLineup`;
const teamSelect = `${snapshotSelect},a.balance,a.squad_market_value AS squadMarketValue,a.total_wealth AS totalWealth,
  a.total_points AS totalPoints,a.league_position AS leaguePosition,a.squad_size AS squadSize,
  a.transfer_market_count AS transferMarketCount,a.recommended_formation AS recommendedFormation,a.lineup_score AS lineupScore`;
const playerSelect = `${snapshotSelect},COALESCE(p.player_uuid,p.player_id) AS playerId,p.player_uuid AS playerUuid,p.player_id AS remotePlayerId,p.player_name AS playerName,p.club_key AS clubKey,p.club_name AS clubName,
  p.position,p.market_value AS marketValue,p.points,p.status AS playerStatus,p.in_squad AS inSquad,
  p.on_transfer_market AS onTransferMarket,p.lined_up AS linedUp,p.in_recommended_lineup AS inRecommendedLineup,
  p.buy_score AS buyScore,p.sell_score AS sellScore,p.lineup_score AS lineupScore`;

export class ComunioHistoryRepository {
  constructor(private readonly db: SqliteDatabase) {}

  capture(input: HistoryCaptureInput): { snapshotId: string; created: boolean } {
    const existing = this.db.prepare("SELECT id FROM history_snapshots WHERE local_user_id = ? AND community_id = ? AND sync_run_id = ?")
      .get(input.userId, input.communityId, input.syncRunId) as { id: string } | undefined;
    if (existing) return { snapshotId: existing.id, created: false };
    const capturedAt = input.capturedAt ?? new Date().toISOString();
    const areas: Areas = { squad: true, transferMarket: true, standings: true, matchday: true, lineup: true, ...input.areas };
    const status = Object.values(areas).every(Boolean) ? "complete" : "partial";
    const run = this.db.prepare("SELECT status FROM comunio_sync_runs WHERE id = ? AND user_id = ?").get(input.syncRunId, input.userId) as { status: string } | undefined;
    if (!run || !["success", "partial"].includes(run.status)) throw new Error("History snapshots require a completed sync run.");
    const snapshotId = randomUUID();
    const ownStanding = input.data.standings.items.find((item) => item.remoteUserId === input.remoteUserId);
    const leaguePosition = ownStanding?.position ?? input.data.stats.position;
    const squadMarketValue = input.data.squad.players.length === 0 ? 0 : input.data.squad.players.some((player) => player.marketValue !== null) ? input.squadAnalysis.summary.squadMarketValue : null;
    const squadPoints = input.data.squad.players.some((player) => player.points !== null) ? input.squadAnalysis.summary.totalPoints : null;
    const totalWealth = input.data.root.budget === null || squadMarketValue === null ? null : input.data.root.budget + squadMarketValue;
    const lineupIds = new Set(input.data.lineup.players.map((player) => player.id));
    const marketIds = new Set(input.data.market.players.map((player) => player.id));
    const recommendedIds = new Set(input.lineupAnalysis.recommendation?.selectedPlayers.map((item) => item.player.id) ?? []);
    const recommendedAvailable = input.lineupAnalysis.recommendation !== null;
    const buyById = new Map(input.transferAnalysis.buyRecommendations.map((item) => [item.player.id, item]));
    const sellById = new Map(input.transferAnalysis.sellRecommendations.map((item) => [item.player.id, item]));
    const lineupById = new Map(input.lineupAnalysis.recommendation?.selectedPlayers.map((item) => [item.player.id, item]) ?? []);
    const squadIds = new Set(input.data.squad.players.map((player) => player.id));
    const players = new Map<string, NormalizedPlayer>();
    for (const player of input.data.market.players) players.set(player.id, player);
    for (const player of input.data.lineup.players) players.set(player.id, { ...(players.get(player.id) ?? player), ...player });
    for (const player of input.data.squad.players) players.set(player.id, { ...(players.get(player.id) ?? player), ...player });

    this.db.transaction(() => {
      this.db.prepare(`INSERT INTO history_snapshots
        (id,community_id,local_user_id,remote_user_id,captured_at,sync_run_id,sync_status,status,schema_version,
         has_squad,has_transfer_market,has_standings,has_matchday,has_lineup,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(snapshotId, input.communityId, input.userId, input.remoteUserId,
          capturedAt, input.syncRunId, input.syncStatus ?? (run.status as "success" | "partial"), status, HISTORY_SCHEMA_VERSION,
          bool(areas.squad), bool(areas.transferMarket), bool(areas.standings), bool(areas.matchday), bool(areas.lineup), capturedAt);
      this.db.prepare(`INSERT INTO history_account_values
        (snapshot_id,balance,squad_market_value,total_wealth,total_points,league_position,squad_size,transfer_market_count,recommended_formation,lineup_score)
        VALUES (?,?,?,?,?,?,?,?,?,?)`).run(snapshotId, input.data.root.budget, squadMarketValue,
          totalWealth, ownStanding?.totalPoints ?? input.data.stats.points ?? squadPoints,
          leaguePosition === 0 ? 1 : leaguePosition, input.data.squad.players.length, input.data.market.players.length,
          input.lineupAnalysis.summary.recommendedFormation, input.lineupAnalysis.summary.totalScore);
      const insertPlayer = this.db.prepare(`INSERT INTO history_player_values
        (snapshot_id,captured_at,player_id,player_uuid,player_name,club_key,club_name,position,market_value,points,status,in_squad,on_transfer_market,lined_up,in_recommended_lineup,buy_score,sell_score,lineup_score)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
      for (const player of players.values()) insertPlayer.run(snapshotId, capturedAt, player.remotePlayerId ?? player.id, player.playerUuid ?? null,
        player.name, player.clubId, player.clubName, player.position, player.marketValue, player.points, player.status, bool(squadIds.has(player.id)), bool(marketIds.has(player.id)),
        bool(lineupIds.has(player.id)), recommendedAvailable ? bool(recommendedIds.has(player.id)) : null,
        buyById.get(player.id)?.score ?? null, sellById.get(player.id)?.score ?? null, lineupById.get(player.id)?.score ?? null);
      const insertMarket = this.db.prepare(`INSERT INTO history_transfer_market_values
        (snapshot_id,player_id,player_uuid,market_value,status,buy_category,affordable) VALUES (?,?,?,?,?,?,?)`);
      for (const player of input.data.market.players) {
        const recommendation = buyById.get(player.id);
        insertMarket.run(snapshotId, player.id, player.playerUuid ?? null, player.marketValue, player.status, recommendation?.category ?? null, bool(recommendation?.affordable ?? null));
      }
      this.db.prepare(`INSERT INTO history_snapshot_attempts(sync_run_id,local_user_id,status,snapshot_id,attempted_at,error_code,error_message)
        VALUES (?,?,'success',?,?,NULL,NULL)
        ON CONFLICT(sync_run_id,local_user_id) DO UPDATE SET status='success',snapshot_id=excluded.snapshot_id,attempted_at=excluded.attempted_at,error_code=NULL,error_message=NULL`)
        .run(input.syncRunId, input.userId, snapshotId, capturedAt);
    })();
    return { snapshotId, created: true };
  }

  recordFailure(userId: string, syncRunId: string, attemptedAt = new Date().toISOString()): void {
    this.db.prepare(`INSERT INTO history_snapshot_attempts(sync_run_id,local_user_id,status,snapshot_id,attempted_at,error_code,error_message)
      VALUES (?,?,'failed',NULL,?,'HISTORY_SNAPSHOT_FAILED','Der historische Snapshot konnte lokal nicht gespeichert werden.')
      ON CONFLICT(sync_run_id,local_user_id) DO UPDATE SET status='failed',snapshot_id=NULL,attempted_at=excluded.attempted_at,error_code=excluded.error_code,error_message=excluded.error_message`)
      .run(syncRunId, userId, attemptedAt);
  }

  private teamRows(userId: string, query: { from?: string; to?: string; limit: number }): TeamRow[] {
    const conditions = ["s.local_user_id = ?"];
    const params: unknown[] = [userId];
    if (query.from) { conditions.push("s.captured_at >= ?"); params.push(query.from); }
    if (query.to) { conditions.push("s.captured_at <= ?"); params.push(query.to); }
    params.push(query.limit);
    const rows = this.db.prepare(`SELECT * FROM (SELECT ${teamSelect} FROM history_snapshots s
      JOIN history_account_values a ON a.snapshot_id=s.id WHERE ${conditions.join(" AND ")}
      ORDER BY s.captured_at DESC,s.id DESC LIMIT ?) ORDER BY capturedAt ASC,snapshotId ASC`).all(...params) as TeamRow[];
    return rows;
  }

  summary(userId: string): HistorySummary {
    const rows = this.teamRows(userId, { limit: 2 });
    const aggregate = this.db.prepare(`SELECT COUNT(*) AS count,MIN(captured_at) AS firstCapturedAt,MAX(captured_at) AS lastCapturedAt FROM history_snapshots WHERE local_user_id=?`)
      .get(userId) as { count: number; firstCapturedAt: string | null; lastCapturedAt: string | null };
    const attempt = this.db.prepare("SELECT status,error_code AS errorCode FROM history_snapshot_attempts WHERE local_user_id=? ORDER BY attempted_at DESC LIMIT 1")
      .get(userId) as { status: "success" | "failed"; errorCode: string | null } | undefined;
    const availability = { hasSnapshots: aggregate.count > 0, snapshotCount: aggregate.count, firstCapturedAt: aggregate.firstCapturedAt,
      lastCapturedAt: aggregate.lastCapturedAt, timezone: HISTORY_TIMEZONE, latestSnapshotPersistence: attempt?.status ?? "not_attempted" as const,
      latestSnapshotErrorCode: attempt?.errorCode ?? null };
    if (rows.length === 0) return { availability, firstSnapshot: null, lastSnapshot: null, current: null, previous: null, changes: null };
    const current = teamPoint(rows.at(-1)!);
    const previous = rows.length > 1 ? teamPoint(rows.at(-2)!) : null;
    const first = this.db.prepare(`SELECT ${snapshotSelect} FROM history_snapshots s WHERE local_user_id=? ORDER BY captured_at ASC,id ASC LIMIT 1`).get(userId) as SnapshotRow;
    const changes = previous ? {
      balance: calculateValueChange(previous.balance, current.balance), squadMarketValue: calculateValueChange(previous.squadMarketValue, current.squadMarketValue),
      totalWealth: calculateValueChange(previous.totalWealth, current.totalWealth), totalPoints: calculateValueChange(previous.totalPoints, current.totalPoints),
      leaguePosition: calculateValueChange(previous.leaguePosition, current.leaguePosition), squadSize: calculateValueChange(previous.squadSize, current.squadSize),
      transferMarketCount: calculateValueChange(previous.transferMarketCount, current.transferMarketCount), lineupScore: calculateValueChange(previous.lineupScore, current.lineupScore)
    } : null;
    return { availability, firstSnapshot: metadata(first), lastSnapshot: metadata(rows.at(-1)!), current, previous, changes };
  }

  team(userId: string, query: { from?: string; to?: string; limit: number; granularity: HistoryGranularity }): TeamHistoryResponse {
    const raw = this.teamRows(userId, query).map(teamPoint);
    const points = query.granularity === "daily" ? selectDailyLast(raw) : raw;
    const fields = ["balance","squadMarketValue","totalWealth","totalPoints","leaguePosition","squadSize","transferMarketCount","lineupScore"] as const;
    const dataGaps = points.flatMap((point) => [
      ...fields.flatMap((field) => point[field] === null ? [{ snapshotId: point.snapshotId, capturedAt: point.capturedAt, field, reason: "missing_value" as const }] : []),
      ...(point.snapshotStatus === "partial" ? [{ snapshotId: point.snapshotId, capturedAt: point.capturedAt, field: "availableAreas", reason: "partial_snapshot" as const }] : [])
    ]);
    return { granularity: query.granularity, timezone: HISTORY_TIMEZONE, points, dataGaps };
  }

  player(userId: string, playerId: string, query: { from?: string; to?: string; limit: number; granularity: HistoryGranularity }): PlayerHistoryResponse {
    const conditions = ["s.local_user_id = ?", "(p.player_uuid = ? OR p.player_id = ?)"];
    const params: unknown[] = [userId, playerId];
    params.push(playerId);
    if (query.from) { conditions.push("s.captured_at >= ?"); params.push(query.from); }
    if (query.to) { conditions.push("s.captured_at <= ?"); params.push(query.to); }
    params.push(query.limit);
    const rows = this.db.prepare(`SELECT * FROM (SELECT ${playerSelect} FROM history_player_values p JOIN history_snapshots s ON s.id=p.snapshot_id
      WHERE ${conditions.join(" AND ")} ORDER BY s.captured_at DESC,s.id DESC LIMIT ?) ORDER BY capturedAt ASC,snapshotId ASC`).all(...params) as PlayerRow[];
    let points = rows.map(playerPoint);
    if (query.granularity === "daily") points = selectDailyLast(points);
    if (points.length === 0) throw new AppError(404, "HISTORY_PLAYER_NOT_FOUND", "Für diesen Spieler liegt keine lokale Historie vor.");
    const first = points[0]; const last = points.at(-1)!; const previous = points.at(-2) ?? first;
    const extrema = nullableExtrema(points.map((point) => point.marketValue));
    let firstObservedChangeAt: string | null = null;
    for (let index = 1; index < points.length; index += 1) {
      if (points[index - 1].status !== null && points[index].status !== null && points[index - 1].status !== points[index].status) { firstObservedChangeAt = points[index].capturedAt; break; }
    }
    const fields = ["marketValue","points","status","linedUp","inRecommendedLineup","buyScore","sellScore","lineupScore"] as const;
    const dataGaps = points.flatMap((point) => [
      ...fields.flatMap((field) => point[field] === null ? [{ snapshotId: point.snapshotId, capturedAt: point.capturedAt, field, reason: "missing_value" as const }] : []),
      ...(point.snapshotStatus === "partial" ? [{ snapshotId: point.snapshotId, capturedAt: point.capturedAt, field: "availableAreas", reason: "partial_snapshot" as const }] : [])
    ]);
    return { player: { playerId: last.playerId, playerUuid: last.playerUuid, remotePlayerId: last.remotePlayerId, playerName: last.playerName, clubKey: last.clubKey, clubName: last.clubName, position: last.position },
      firstEntry: first, lastEntry: last, points, marketValue: { sinceFirst: calculateValueChange(first.marketValue, last.marketValue),
        sincePrevious: calculateValueChange(previous.marketValue, last.marketValue), ...extrema }, pointsChange: calculateValueChange(previous.points, last.points),
      statusChange: { previous: previous.status, current: last.status, firstObservedChangeAt }, dataGaps };
  }

  events(userId: string, query: { from?: string; to?: string; limit: number }): { events: SquadHistoryEvent[] } {
    const snapshots = this.teamRows(userId, { from: query.from, to: query.to, limit: Math.min(query.limit + 1, 1000) });
    const events: SquadHistoryEvent[] = [];
    for (let index = 1; index < snapshots.length; index += 1) {
      const before = snapshots[index - 1]; const after = snapshots[index];
      const previousRows = this.db.prepare(`SELECT COALESCE(player_uuid,player_id) AS playerId,player_name AS playerName,status,in_squad AS inSquad,on_transfer_market AS onMarket,lined_up AS linedUp FROM history_player_values WHERE snapshot_id=?`).all(before.snapshotId) as Array<{playerId:string;playerName:string;status:string|null;inSquad:number;onMarket:number;linedUp:number|null}>;
      const currentRows = this.db.prepare(`SELECT COALESCE(player_uuid,player_id) AS playerId,player_name AS playerName,status,in_squad AS inSquad,on_transfer_market AS onMarket,lined_up AS linedUp FROM history_player_values WHERE snapshot_id=?`).all(after.snapshotId) as typeof previousRows;
      const previous = new Map(previousRows.map((row) => [row.playerId, row])); const current = new Map(currentRows.map((row) => [row.playerId, row]));
      const ids = new Set([...previous.keys(), ...current.keys()]);
      const add = (type: SquadHistoryEvent["type"], playerId: string | null, playerName: string | null, title: string, explanation: string, previousValue: string | null = null, currentValue: string | null = null) =>
        events.push({ id: `${after.snapshotId}:${type}:${playerId ?? "team"}`, type, capturedAt: after.capturedAt, snapshotId: after.snapshotId, playerId, playerName, title, explanation, previous: previousValue, current: currentValue });
      for (const id of ids) {
        const old = previous.get(id); const now = current.get(id); const name = now?.playerName ?? old?.playerName ?? null;
        if ((!old || !requiredBool(old.inSquad)) && now && requiredBool(now.inSquad)) add("player_joined_squad", id, name, "Neu im Kader beobachtet", `${name ?? "Der Spieler"} ist seit dem Snapshot vom ${after.capturedAt} neu im Kader.`);
        if (old && requiredBool(old.inSquad) && (!now || !requiredBool(now.inSquad))) add("player_left_squad", id, name, "Nicht mehr im Kader beobachtet", `${name ?? "Der Spieler"} ist seit dem Snapshot vom ${after.capturedAt} nicht mehr im Kader.`);
        if ((!old || !requiredBool(old.onMarket)) && now && requiredBool(now.onMarket)) add("player_added_market", id, name, "Neu auf dem Transfermarkt beobachtet", `${name ?? "Der Spieler"} wird seit diesem Snapshot auf dem Transfermarkt beobachtet.`);
        if (old && requiredBool(old.onMarket) && (!now || !requiredBool(now.onMarket))) add("player_removed_market", id, name, "Nicht mehr auf dem Transfermarkt beobachtet", `${name ?? "Der Spieler"} wird seit diesem Snapshot nicht mehr auf dem Transfermarkt beobachtet.`);
        if (old?.status !== null && old?.status !== undefined && now?.status !== null && now?.status !== undefined && old.status !== now.status) add("status_changed", id, name, "Statusänderung beobachtet", `Der gespeicherte Status von ${name ?? "dem Spieler"} hat sich geändert.`, old.status, now.status);
        const wasLinedUp = old ? normalizeStoredBoolean(old.linedUp) : false; const isLinedUp = now ? normalizeStoredBoolean(now.linedUp) : false;
        if (wasLinedUp !== true && isLinedUp === true) add("lineup_added", id, name, "Neu in der Aufstellung beobachtet", `${name ?? "Der Spieler"} ist seit diesem Snapshot aufgestellt.`);
        if (wasLinedUp === true && isLinedUp !== true) add("lineup_removed", id, name, "Nicht mehr in der Aufstellung beobachtet", `${name ?? "Der Spieler"} ist seit diesem Snapshot nicht mehr aufgestellt.`);
      }
      if (before.recommendedFormation !== after.recommendedFormation && (before.recommendedFormation !== null || after.recommendedFormation !== null)) add("formation_changed", null, null, "Empfohlene Formation geändert", "Die lokal empfohlene Formation hat sich zwischen zwei Snapshots geändert.", before.recommendedFormation, after.recommendedFormation);
    }
    return { events: events.sort((left, right) => right.capturedAt.localeCompare(left.capturedAt) || left.id.localeCompare(right.id)).slice(0, query.limit) };
  }
}
