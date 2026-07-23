import { AppError } from "../errors.js";
import type { ComunioReadOnlyClient } from "../integrations/comunio/read-only-client.js";
import type { ComunioHttpClient } from "../integrations/comunio/http-client.js";
import { ComunioResponseNormalizer } from "../integrations/comunio/response-normalizer.js";
import type { ComunioSyncRepository } from "../repositories/comunio-sync-repository.js";
import type { ComunioHistoryRepository } from "../repositories/comunio-history-repository.js";
import type { ComunioConnectionService } from "./comunio-connection-service.js";
import type { PlayerRepository, TeamRepository } from "../repositories/repositories.js";
import { ComunioBalanceViewResponseSchema, ComunioLineupViewResponseSchema, ComunioSquadViewResponseSchema, ComunioTransferMarketViewResponseSchema } from "@comunio/contracts";
import { analyzeLineup, analyzeSquad, analyzeTransferMarket } from "@comunio/domain";

export type ComunioSyncConfig = { provider: string; communityId: string; remoteUserId: string; enabled: boolean; nodeEnv: "development" | "test" | "production" };

const sourceEndpoints = {
  root: "/api/",
  squad: "/api/users/{userId}/squad?communityId={communityId}",
  lineup: "/api/communities/{communityId}/users/{userId}/lineup",
  market: "/api/communities/{communityId}/users/{userId}/exchangemarket",
  offers: "/api/communities/{communityId}/users/{userId}/offers?current",
  standings: "/api/communities/{communityId}/standings?period=total&wpe=true",
  stats: "/api/portlets/users/stats?userId={userId}",
  matchday: "/api/matchdays/current?forContent=standing"
};

export class ComunioSyncService {
  private readonly inFlight = new Map<string, Promise<NonNullable<ReturnType<ComunioSyncRepository["latestRun"]>>>>();
  constructor(
    private readonly syncRepository: ComunioSyncRepository,
    private readonly historyRepository: ComunioHistoryRepository,
    private readonly connections: ComunioConnectionService,
    private readonly teams: TeamRepository,
    private readonly players: PlayerRepository,
    private readonly client: ComunioReadOnlyClient,
    private readonly normalizer: ComunioResponseNormalizer,
    private readonly config: ComunioSyncConfig,
    private readonly http: ComunioHttpClient,
    private readonly notificationEngine?: { generateFromSnapshot(userId:string, triggerId:string):number; generateSnapshotFailure(userId:string,communityId:string,runId:string):void }
  ) {}

  loadSession(userId: string, cookieHeader: string, authorizationHeader?: string): void {
    this.requireSessionBridge();
    this.connections.rawForIntegration(userId);
    const session = { cookieHeader, authorizationHeader };
    this.connections.saveSession(userId, session);
    this.http.setSessionHeaders(userId, session);
  }

  clearSession(userId: string): void {
    this.requireSessionBridge();
    this.http.clearSession(userId);
    this.connections.clearSession(userId);
  }

  sessionStatus(userId: string) { return this.connections.sessionStatus(userId); }

  httpClient() { return this.http; }

  removeConnection(userId: string): void {
    this.http.clearSession(userId);
    this.connections.clearSession(userId);
    this.connections.removeOwn(userId);
  }

  private requireSessionBridge(): void {
    if (this.config.nodeEnv === "production") throw new AppError(404, "COMUNIO_SESSION_BRIDGE_UNAVAILABLE", "Die lokale Comunio-Session-Bridge ist nicht verfügbar.");
    if (!this.config.enabled) throw new AppError(503, "COMUNIO_READ_ONLY_DISABLED", "Der read-only Comunio-Importer ist noch nicht aktiviert.");
  }

  async sync(userId: string): Promise<NonNullable<ReturnType<ComunioSyncRepository["latestRun"]>>> {
    if (!this.config.enabled) throw new AppError(503, "COMUNIO_READ_ONLY_DISABLED", "Der read-only Comunio-Importer ist noch nicht aktiviert.");
    const key = `${userId}:${this.config.communityId}`;
    const existing = this.inFlight.get(key);
    if (existing) return existing;
    const run = this.performSync(userId);
    this.inFlight.set(key, run);
    try { return await run; } finally { if (this.inFlight.get(key) === run) this.inFlight.delete(key); }
  }

  private async performSync(userId: string): Promise<NonNullable<ReturnType<ComunioSyncRepository["latestRun"]>>> {
    const connection = this.connections.rawForIntegration(userId);
    const team = this.teams.getForUser(userId);
    const runId = this.syncRepository.startRun(userId, connection.id);
    const communityId = this.config.communityId;
    const remoteUserId = this.config.remoteUserId || connection.external_username;
    const reference = { userId, teamId: team.id, provider: connection.provider, communityId, remoteUserId };
    try {
      await this.connections.ensureSession(userId, this.http);
      let remote;
      try {
        remote = await this.client.fetchAll(reference);
      } catch (error) {
        if (!(error instanceof AppError) || !["COMUNIO_SESSION_EXPIRED", "COMUNIO_FORBIDDEN"].includes(error.code)) throw error;
        if (!this.connections.shouldAutoLogin()) throw error;
        await this.connections.ensureSession(userId, this.http);
        remote = await this.client.fetchAll(reference);
      }
      const data = {
        root: this.normalizer.normalizeRoot(remote.root),
        squad: this.normalizer.normalizeSquad(remote.squad),
        lineup: this.normalizer.normalizeLineup(remote.lineup),
        market: this.normalizer.normalizeMarket(remote.market),
        offers: this.normalizer.normalizeOffers(remote.offers),
        standings: this.normalizer.normalizeStandings(remote.standings),
        stats: this.normalizer.normalizeStats(remote.stats),
        matchday: this.normalizer.normalizeMatchday(remote.matchday)
      };
      this.attachPlayerUuids(data);
      this.syncRepository.persistData({ userId, connectionId: connection.id, runId, remoteUserId, communityId, sourceEndpoints, data });
      this.syncRepository.finishRun({ userId, runId, status: "success" });
      try {
        const squadAnalysis = analyzeSquad({ players: data.squad.players, balance: data.root.budget, transferMarketPlayerCount: data.market.players.length });
        const transferAnalysis = analyzeTransferMarket({ squadPlayers: data.squad.players, marketPlayers: data.market.players, balance: data.root.budget });
        const lineupAnalysis = analyzeLineup({ squadPlayers: data.squad.players, currentLineup: data.lineup.players });
        const snapshot = this.historyRepository.capture({ userId, communityId, remoteUserId, syncRunId: runId, data, squadAnalysis, transferAnalysis, lineupAnalysis });
        console.info("Comunio history snapshot", { snapshotId: snapshot.snapshotId, status: snapshot.created ? "created" : "already_exists" });
        this.notificationEngine?.generateFromSnapshot(userId, snapshot.snapshotId);
      } catch {
        try { this.historyRepository.recordFailure(userId, runId); } catch { /* The sync result must remain independent from local history storage. */ }
        console.warn("Comunio history snapshot failed", { syncRunId: runId, errorCode: "HISTORY_SNAPSHOT_FAILED" });
        this.notificationEngine?.generateSnapshotFailure(userId, communityId, runId);
      }
      return this.syncRepository.latestRun(userId)!;
    } catch (error) {
      let appError = error instanceof AppError ? error : new AppError(502, "COMUNIO_SYNC_FAILED", "Der Comunio-Synchronisationslauf ist fehlgeschlagen.");
      if (appError.code === "COMUNIO_SESSION_EXPIRED") {
        appError = new AppError(401, "COMUNIO_SESSION_EXPIRED", "Die Comunio-Sitzung ist abgelaufen. Bitte einmal neu verbinden.");
      }
      this.syncRepository.finishRun({ userId, runId, status: "failed", errorCode: appError.code, errorMessage: appError.message });
      throw appError;
    }
  }

  latest(userId: string) { return this.syncRepository.latestRun(userId); }

  private attachPlayerUuids(data: {
    squad: { players: Array<{ id: string; playerUuid?: string; remotePlayerId?: string; name: string; position: string; clubName: string | null }> };
    lineup: { players: Array<{ id: string; playerUuid?: string; remotePlayerId?: string; name: string; position: string; clubName: string | null }> };
    market: { players: Array<{ id: string; playerUuid?: string; remotePlayerId?: string; name: string; position: string; clubName: string | null }> };
  }): void {
    const byRemoteId = new Map<string, { externalPlayerId: string; name: string; position: string; club: string }>();
    for (const source of [data.market.players, data.lineup.players, data.squad.players]) {
      for (const player of source) {
        const remotePlayerId = String(player.id);
        const existing = byRemoteId.get(remotePlayerId);
        byRemoteId.set(remotePlayerId, {
          externalPlayerId: remotePlayerId,
          name: player.name || existing?.name || "Unbekannter Comunio-Spieler",
          position: player.position || existing?.position || "unknown",
          club: player.clubName || existing?.club || "Verein unbekannt"
        });
      }
    }
    const mapped = this.players.getOrCreateManyByExternalId("comunio", [...byRemoteId.values()]);
    for (const source of [data.squad.players, data.lineup.players, data.market.players]) {
      for (const player of source) {
        const remotePlayerId = String(player.id);
        const mappedPlayer = mapped.get(remotePlayerId);
        if (!mappedPlayer) throw new AppError(500, "COMUNIO_PLAYER_MAPPING_FAILED", "Ein Comunio-Spieler konnte keiner internen Spieler-ID zugeordnet werden.");
        player.remotePlayerId = remotePlayerId;
        player.playerUuid = mappedPlayer.id;
      }
    }
  }

  view(userId: string, kind: "squad" | "lineup" | "market" | "standings" | "matchday" | "balance") {
    const value = this.syncRepository.latestView(userId, kind);
    if (!value) throw new AppError(404, "COMUNIO_DATA_NOT_SYNCED", "Für dieses Comunio-Datenobjekt liegt noch keine Synchronisierung vor.");
    return value;
  }

  squadAnalysis(userId: string) {
    const squad = ComunioSquadViewResponseSchema.parse(this.view(userId, "squad"));
    const market = ComunioTransferMarketViewResponseSchema.parse(this.view(userId, "market"));
    const balance = ComunioBalanceViewResponseSchema.parse(this.view(userId, "balance"));
    return analyzeSquad({
      players: squad.players,
      balance: balance.budget,
      transferMarketPlayerCount: market.players.length
    });
  }

  transferMarketAnalysis(userId: string) {
    const squad = ComunioSquadViewResponseSchema.parse(this.view(userId, "squad"));
    const market = ComunioTransferMarketViewResponseSchema.parse(this.view(userId, "market"));
    const balance = ComunioBalanceViewResponseSchema.parse(this.view(userId, "balance"));
    return analyzeTransferMarket({
      squadPlayers: squad.players,
      marketPlayers: market.players,
      balance: balance.budget
    });
  }

  lineupAnalysis(userId: string) {
    const squad = ComunioSquadViewResponseSchema.parse(this.view(userId, "squad"));
    const storedLineup = this.syncRepository.latestView(userId, "lineup");
    const lineup = storedLineup === null ? null : ComunioLineupViewResponseSchema.parse(storedLineup);
    return analyzeLineup({ squadPlayers: squad.players, currentLineup: lineup?.players ?? null });
  }

  historySummary(userId: string) { return this.historyRepository.summary(userId); }
  teamHistory(userId: string, query: { from?: string; to?: string; limit: number; granularity: "raw" | "daily" }) { return this.historyRepository.team(userId, query); }
  playerHistory(userId: string, playerId: string, query: { from?: string; to?: string; limit: number; granularity: "raw" | "daily" }) { return this.historyRepository.player(userId, playerId, query); }
  historyEvents(userId: string, query: { from?: string; to?: string; limit: number }) { return this.historyRepository.events(userId, query); }
}
