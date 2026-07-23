import type { DashboardResponse, MirrorResponse, UserSummary } from "@comunio/contracts";
import { assertTeamOwnership } from "@comunio/domain";
import { AppError } from "../errors.js";
import type { Repositories } from "../repositories/repositories.js";
import { AuthService } from "./auth-service.js";
import { ComunioConnectionService } from "./comunio-connection-service.js";
import { ComunioSyncService } from "./comunio-sync-service.js";
import { ComunioHttpClient } from "../integrations/comunio/http-client.js";
import { ComunioReadOnlyClient } from "../integrations/comunio/read-only-client.js";
import { ComunioResponseNormalizer } from "../integrations/comunio/response-normalizer.js";
import { createDefaultMediaProvider } from "../media/static-media.js";
import { NewsService } from "./news-service.js";
import { NewsSourceRegistry } from "../news/source-registry.js";
import { ConfiguredRssNewsProvider, NullNewsProvider } from "../news/provider.js";
import { AiService } from "./ai-service.js";
import { NullPlayerInsightProvider, OpenAiPlayerInsightProvider } from "../ai/provider.js";
import { NotificationEngine } from "./notification-engine.js";
import { ClubProfileService } from "./club-profile-service.js";
import { ClubRecordService } from "./club-record-service.js";
import { PublicClubService } from "./public-club-service.js";
import { LeagueWorldService } from "./league-world-service.js";
import { VerifiedComunioLoginProvider } from "../integrations/comunio/login-provider.js";

export class AppService {
  constructor(private readonly repositories: Repositories) {}

  getLeague() {
    return this.repositories.leagues.getSingle();
  }

  getTeam(userId: string) {
    const team = this.repositories.teams.getForUser(userId);
    this.requireOwnership(userId, team.id);
    return team;
  }

  getSquad(userId: string) {
    const team = this.getTeam(userId);
    return this.repositories.teams.getSquad(userId, team.id);
  }

  getBudget(userId: string) {
    const team = this.getTeam(userId);
    return this.repositories.teams.getLatestBudget(userId, team.id);
  }

  getDashboard(user: UserSummary): DashboardResponse {
    const team = this.getTeam(user.id);
    const squad = this.repositories.teams.getSquad(user.id, team.id);
    const budget = this.repositories.teams.getLatestBudget(user.id, team.id);
    return {
      user,
      team,
      league: this.getLeague(),
      budgetCents: budget.amountCents,
      squadValueCents: squad.reduce((sum, player) => sum + player.purchasePriceCents, 0),
      playerCount: squad.length,
      recommendations: this.repositories.teams.getRecommendations(user.id, team.id),
      transferMarket: this.repositories.transferMarket.getLatest().entries
    };
  }

  getMirror(user: UserSummary): MirrorResponse {
    const dashboard = this.getDashboard(user);
    return {
      teamName: dashboard.team.name,
      leagueName: dashboard.league.name,
      budgetCents: dashboard.budgetCents,
      squadValueCents: dashboard.squadValueCents,
      playerCount: dashboard.playerCount,
      publishedRecommendations: this.repositories.teams.getRecommendations(user.id, dashboard.team.id, true),
      transferMarket: dashboard.transferMarket,
      generatedAt: new Date().toISOString()
    };
  }

  requireOwnership(userId: string, teamId: string): void {
    const ownerId = this.repositories.teams.getOwnerId(teamId);
    if (!ownerId) throw new AppError(404, "TEAM_NOT_FOUND", "Team nicht gefunden.");
    try {
      assertTeamOwnership(userId, ownerId);
    } catch {
      throw new AppError(403, "FORBIDDEN", "Kein Zugriff auf dieses Team.");
    }
  }
}

export type ServiceOptions = {
  nodeEnv: "development" | "test" | "production";
  passwordHashRounds: number;
  sessionSecret: string;
  sessionTtlSeconds: number;
  comunioProvider: string;
  encryptionKey: string;
  encryptionKeyVersion: string;
  comunioApiBaseUrl: string;
  comunioReadOnlyEnabled: boolean;
  comunioCommunityId: string;
  comunioRemoteUserId: string;
  comunioSyncTimeoutMs: number;
  comunioMaxRedirects: number;
  newsProvider: "null" | "rss";
  newsRssFeeds: string;
  newsTimeoutMs: number;
  aiProvider: "null" | "openai";
  openAiApiKey: string;
  openAiModel: string;
  aiTimeoutMs: number;
  aiMaxArticles: number;
  aiCacheTtlHours: number;
  notificationMarketValuePercent?: number; notificationMarketValueAbsolute?: number; notificationBudgetWarning?: number;
  uploadDir?: string;
  comunioTimezone?: string;
};

export function createServices(repositories: Repositories, options: ServiceOptions) {
  const comunioConnections = new ComunioConnectionService(repositories.comunioConnections, options.comunioProvider, options.encryptionKey, options.encryptionKeyVersion, new VerifiedComunioLoginProvider(options.comunioSyncTimeoutMs, options.comunioTimezone ?? "Europe/Berlin"), options.nodeEnv !== "test");
  const comunioHttp = new ComunioHttpClient({
    apiBaseUrl: options.comunioApiBaseUrl,
    timeoutMs: options.comunioSyncTimeoutMs,
    maxRedirects: options.comunioMaxRedirects,
    nodeEnv: options.nodeEnv,
    onSessionExpired: (userId) => comunioConnections.expireOwnSession(userId)
  });
  const notificationEngine = new NotificationEngine(repositories.db, repositories.notifications, options.notificationMarketValuePercent, options.notificationMarketValueAbsolute, options.notificationBudgetWarning);
  const clubProfiles = new ClubProfileService(repositories.db, repositories.clubProfiles, options.uploadDir ?? "storage/uploads", options.comunioCommunityId || "local");
  const clubRecords = new ClubRecordService(repositories.db, repositories.clubProfiles, options.comunioCommunityId || "local");
  const publicClubs = new PublicClubService(repositories.db, repositories.clubProfiles, clubProfiles, clubRecords, options.comunioCommunityId || "local");
  const leagueWorld = new LeagueWorldService(repositories.db,repositories.clubProfiles,clubProfiles,options.comunioCommunityId || "local");
  const comunioSync = new ComunioSyncService(
    repositories.comunioSync,
    repositories.comunioHistory,
    comunioConnections,
    repositories.teams,
    repositories.players,
    new ComunioReadOnlyClient(comunioHttp, { enabled: options.comunioReadOnlyEnabled, communityId: options.comunioCommunityId, remoteUserId: options.comunioRemoteUserId }),
    new ComunioResponseNormalizer(options.nodeEnv),
    { provider: options.comunioProvider, communityId: options.comunioCommunityId, remoteUserId: options.comunioRemoteUserId, enabled: options.comunioReadOnlyEnabled, nodeEnv: options.nodeEnv },
    comunioHttp, notificationEngine
  );
  comunioConnections.restoreSessions(comunioHttp);
  const newsRegistry = new NewsSourceRegistry();
  const newsProvider = options.newsProvider === "rss"
    ? new ConfiguredRssNewsProvider(options.newsRssFeeds.split(",").map((value) => value.trim()).filter(Boolean), newsRegistry, options.newsTimeoutMs)
    : new NullNewsProvider();
  const aiProvider = options.aiProvider === "openai" && options.openAiApiKey
    ? new OpenAiPlayerInsightProvider(options.openAiApiKey, options.openAiModel, options.aiTimeoutMs)
    : new NullPlayerInsightProvider();
  return {
    auth: new AuthService(
      repositories.auth,
      options.passwordHashRounds,
      options.sessionSecret,
      options.sessionTtlSeconds
    ),
    app: new AppService(repositories),
    media: createDefaultMediaProvider(),
    comunioConnections,
    comunioSync,
    news: new NewsService(repositories.news, repositories.players, newsRegistry, newsProvider),
    ai: new AiService(repositories.ai, repositories.news, repositories.players, comunioSync, aiProvider, options.aiMaxArticles, options.aiCacheTtlHours), notifications: repositories.notifications, notificationEngine, clubProfiles, clubRecords, publicClubs, leagueWorld
  };
}
export type Services = ReturnType<typeof createServices>;
