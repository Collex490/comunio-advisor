import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { analyzeLineup, analyzeSquad, analyzeTransferMarket } from "@comunio/domain";
import type { NormalizedPlayer, NormalizedSyncData } from "../src/integrations/comunio/response-normalizer.js";
import { openDatabase, type SqliteDatabase } from "../src/database/database.js";
import { seedDatabase, seedIds } from "../src/database/seed.js";
import { createTestApplication } from "./helpers.js";

const player: NormalizedPlayer = {
  id: "player-one",
  name: "Example Player",
  clubId: "club-one",
  clubName: "Example FC",
  position: "midfielder",
  marketValue: 1_000_000,
  recommendedPrice: null,
  points: 20,
  lastPoints: null,
  averagePoints: null,
  matchdayPoints: null,
  livePoints: null,
  status: "fit",
  statusInfo: null,
  linedUp: true,
  watched: null,
  onMarket: false,
  substitute: null,
  matchStatus: null
};

function syncData(): NormalizedSyncData {
  return {
    root: { budget: 500_000, teamValue: 1_000_000, teamCount: 1, teamCountLinedup: 1 },
    squad: { tactic: "4-4-2", players: [player] },
    lineup: { tactic: "4-4-2", players: [player] },
    market: { observedAt: null, nextTransfersAt: null, remaining: null, players: [] },
    offers: { credit: 500_000, items: [] },
    standings: { items: [{ remoteUserId: "remote-user", displayName: null, position: 2, totalPoints: 20, lastPoints: null, livePoints: null, teamValue: null, blocked: null, negativeBudget: null }] },
    stats: { points: 20, position: 2, trend: null },
    matchday: { id: null, matchdayKey: null, season: null, started: null, finished: null, matches: [] }
  };
}

function captureHistory(context: ReturnType<typeof createTestApplication>, capturedAt: string) {
  const connection = context.services.comunioConnections.saveOwn(seedIds.conoUser, {
    accountLabel: "History fixture",
    externalUsername: "remote-user",
    secret: "synthetic-secret"
  });
  const runId = context.repositories.comunioSync.startRun(seedIds.conoUser, connection.id, capturedAt);
  context.repositories.comunioSync.finishRun({ userId: seedIds.conoUser, runId, status: "success", finishedAt: capturedAt });
  const data = syncData();
  const squadAnalysis = analyzeSquad({ players: data.squad.players, balance: data.root.budget, transferMarketPlayerCount: data.market.players.length });
  const transferAnalysis = analyzeTransferMarket({ squadPlayers: data.squad.players, marketPlayers: data.market.players, balance: data.root.budget });
  const lineupAnalysis = analyzeLineup({ squadPlayers: data.squad.players, currentLineup: data.lineup.players });
  return context.repositories.comunioHistory.capture({
    userId: seedIds.conoUser,
    communityId: "community-one",
    remoteUserId: "remote-user",
    syncRunId: runId,
    capturedAt,
    data,
    squadAnalysis,
    transferAnalysis,
    lineupAnalysis
  });
}

function applyMigration(db: SqliteDatabase, migrationsDir: string, file: string): void {
  const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
  const apply = () => {
    db.exec(sql);
    db.prepare("INSERT OR REPLACE INTO schema_migrations(version, applied_at) VALUES (?, ?)")
      .run(file, new Date().toISOString());
  };
  if (sql.includes("-- @no-transaction")) apply();
  else db.transaction(apply)();
}

function applyMigrationsBefore(db: SqliteDatabase, beforeFile: string): string {
  const migrationsDir = path.resolve(process.cwd(), "database/migrations");
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)");
  for (const file of fs.readdirSync(migrationsDir).filter((entry) => entry.endsWith(".sql")).sort()) {
    if (file >= beforeFile) continue;
    applyMigration(db, migrationsDir, file);
  }
  return migrationsDir;
}

describe("Comunio history survives connection deletion", () => {
  it("deletes the connection and sync runs while preserving long-term history", async () => {
    const context = createTestApplication();
    try {
      const snapshot = captureHistory(context, "2026-07-21T08:00:00.000Z");
      const agent = request.agent(context.app);
      const login = await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      expect(login.status).toBe(200);

      const response = await agent.delete("/api/v1/me/comunio-connection");

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ ok: true });
      expect((context.db.prepare("SELECT COUNT(*) AS count FROM comunio_connections WHERE user_id=?").get(seedIds.conoUser) as { count: number }).count).toBe(0);
      expect((context.db.prepare("SELECT COUNT(*) AS count FROM comunio_sync_runs WHERE user_id=?").get(seedIds.conoUser) as { count: number }).count).toBe(0);
      expect((context.db.prepare("SELECT COUNT(*) AS count FROM history_snapshots WHERE id=?").get(snapshot.snapshotId) as { count: number }).count).toBe(1);
      expect((context.db.prepare("SELECT COUNT(*) AS count FROM history_account_values WHERE snapshot_id=?").get(snapshot.snapshotId) as { count: number }).count).toBe(1);
      expect((context.db.prepare("SELECT COUNT(*) AS count FROM history_player_values WHERE snapshot_id=?").get(snapshot.snapshotId) as { count: number }).count).toBe(1);
      expect((context.db.prepare("SELECT COUNT(*) AS count FROM history_snapshot_attempts WHERE local_user_id=?").get(seedIds.conoUser) as { count: number }).count).toBe(1);

      const summary = await agent.get("/api/v1/me/comunio/history/summary");
      const team = await agent.get("/api/v1/me/comunio/history/team?granularity=raw&limit=20");
      expect(summary.status).toBe(200);
      expect(summary.body.availability).toMatchObject({ hasSnapshots: true, snapshotCount: 1, latestSnapshotPersistence: "success" });
      expect(team.status).toBe(200);
      expect(team.body.points).toHaveLength(1);
    } finally {
      context.cleanup();
    }
  });

  it("migrates existing history rows to provenance-only sync run references", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "comunio-history-migration-"));
    const db = openDatabase(path.join(directory, "test.sqlite"));
    try {
      const migrationsDir = applyMigrationsBefore(db, "017_preserve_history_on_connection_delete.sql");
      seedDatabase(db, { passwordHashRounds: 4 });
      const now = "2026-07-21T08:00:00.000Z";
      db.prepare(`INSERT INTO comunio_connections
        (id,user_id,provider,account_label,external_username,encrypted_secret,encryption_key_version,status,last_verified_at,created_at,updated_at)
        VALUES ('connection-history',?,'premier-league','History','remote-user','encrypted','test-v1','configured',?,?,?)`)
        .run(seedIds.conoUser, now, now, now);
      db.prepare(`INSERT INTO comunio_sync_runs
        (id,user_id,connection_id,status,started_at,finished_at,source_version)
        VALUES ('run-history',?,'connection-history','success',?,?,'test')`)
        .run(seedIds.conoUser, now, now);
      db.prepare(`INSERT INTO history_snapshots
        (id,community_id,local_user_id,remote_user_id,captured_at,sync_run_id,sync_status,status,schema_version,has_squad,has_transfer_market,has_standings,has_matchday,has_lineup,created_at)
        VALUES ('snapshot-history','community-one',?,'remote-user',?,'run-history','success','complete',1,1,1,1,1,1,?)`)
        .run(seedIds.conoUser, now, now);
      db.prepare(`INSERT INTO history_account_values
        (snapshot_id,balance,squad_market_value,total_wealth,total_points,league_position,squad_size,transfer_market_count,recommended_formation,lineup_score)
        VALUES ('snapshot-history',500000,1000000,1500000,20,2,1,0,'4-4-2',10)`)
        .run();
      db.prepare(`INSERT INTO history_player_values
        (snapshot_id,player_id,player_name,club_key,club_name,position,market_value,points,status,in_squad,on_transfer_market,lined_up,in_recommended_lineup,buy_score,sell_score,lineup_score,captured_at,player_uuid)
        VALUES ('snapshot-history','player-one','Example Player','club-one','Example FC','midfielder',1000000,20,'fit',1,0,1,1,NULL,NULL,10,?,NULL)`)
        .run(now);
      db.prepare(`INSERT INTO history_snapshot_attempts
        (sync_run_id,local_user_id,status,snapshot_id,attempted_at,error_code,error_message)
        VALUES ('run-history',?,'success','snapshot-history',?,NULL,NULL)`)
        .run(seedIds.conoUser, now);

      applyMigration(db, migrationsDir, "017_preserve_history_on_connection_delete.sql");

      const snapshotForeignKeys = db.prepare("PRAGMA foreign_key_list('history_snapshots')").all() as Array<{ table: string }>;
      const attemptForeignKeys = db.prepare("PRAGMA foreign_key_list('history_snapshot_attempts')").all() as Array<{ table: string }>;
      expect(snapshotForeignKeys.some(({ table }) => table === "comunio_sync_runs")).toBe(false);
      expect(attemptForeignKeys.some(({ table }) => table === "comunio_sync_runs")).toBe(false);

      db.prepare("DELETE FROM comunio_connections WHERE id='connection-history' AND user_id=?").run(seedIds.conoUser);
      expect((db.prepare("SELECT COUNT(*) AS count FROM comunio_sync_runs WHERE id='run-history'").get() as { count: number }).count).toBe(0);
      expect((db.prepare("SELECT COUNT(*) AS count FROM history_snapshots WHERE id='snapshot-history' AND sync_run_id='run-history'").get() as { count: number }).count).toBe(1);
      expect((db.prepare("SELECT COUNT(*) AS count FROM history_account_values WHERE snapshot_id='snapshot-history'").get() as { count: number }).count).toBe(1);
      expect((db.prepare("SELECT COUNT(*) AS count FROM history_player_values WHERE snapshot_id='snapshot-history'").get() as { count: number }).count).toBe(1);
      expect((db.prepare("SELECT COUNT(*) AS count FROM history_snapshot_attempts WHERE sync_run_id='run-history'").get() as { count: number }).count).toBe(1);
      expect((db.prepare("PRAGMA foreign_key_check").all() as unknown[])).toEqual([]);
    } finally {
      db.close();
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
