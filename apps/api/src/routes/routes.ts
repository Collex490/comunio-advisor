import { Router, type CookieOptions, type NextFunction, type Request, type Response } from "express";
import {
  AuthSessionResponseSchema,
  AuthSuccessResponseSchema,
  BudgetResponseSchema,
  ComunioConnectionResponseSchema,
  DashboardResponseSchema,
  DeleteResponseSchema,
  HealthResponseSchema,
  IdSchema,
  LeagueMembersResponseSchema,
  LeagueSummarySchema,
  LoginRequestSchema,
  LogoutResponseSchema,
  MirrorResponseSchema,
  PlayerDetailsSchema,
  PlayersResponseSchema,
  RegisterRequestSchema,
  CompleteInviteRegistrationRequestSchema,
  CreateInviteRequestSchema,
  CreateInviteResponseSchema,
  ChangeOwnPasswordRequestSchema,
  AdminResetPasswordRequestSchema,
  AdminUpdateUserRoleRequestSchema,
  SquadResponseSchema,
  TeamSummarySchema,
  TransferMarketResponseSchema,
  UpsertComunioConnectionRequestSchema,
  UserSummarySchema
  ,ComunioSyncStatusResponseSchema,
  ComunioSyncTriggerResponseSchema,
  ComunioSquadViewResponseSchema,
  ComunioLineupViewResponseSchema,
  ComunioTransferMarketViewResponseSchema,
  ComunioBalanceViewResponseSchema,
  ComunioStandingsViewResponseSchema,
  ComunioMatchdayViewResponseSchema
  ,ComunioSquadAnalysisResponseSchema
  ,ComunioTransferMarketAnalysisResponseSchema
  ,ComunioLineupAnalysisResponseSchema
  ,ComunioSessionLoadRequestSchema,
  ComunioSessionStatusResponseSchema,
  ComunioSessionConnectionStatusResponseSchema
  ,MediaCatalogResponseSchema,
  PlayerMediaSchema,
  ClubMediaSchema,
  MediaLookupKeySchema,
  HistoryQuerySchema,
  HistorySummarySchema,
  TeamHistoryResponseSchema,
  PlayerHistoryResponseSchema,
  SquadHistoryEventsResponseSchema
  ,NewsQuerySchema,
  PlayerNewsResponseSchema,
  NewsRefreshResponseSchema,
  NewsSourcesResponseSchema
  ,PlayerAiResponseSchema,
  AiRefreshResponseSchema,
  AiStatusResponseSchema
  ,AdvisorReportResponseSchema
  ,ClubProfileInputSchema, ClubProfileResponseSchema, ClubProfileMediaUploadSchema, ClubProfileMediaResponseSchema
  ,ClubRecordsResponseSchema
  ,PublicClubProfileSchema
  ,LeagueClubsResponseSchema, MediaPostsResponseSchema, MediaPostInputSchema, ClubTimelineResponseSchema
  ,ClubRoleUpdateSchema, ClubLegendInputSchema
  ,NotificationQuerySchema, NotificationsResponseSchema, NotificationSummarySchema, NotificationActionResponseSchema, NotificationReadAllResponseSchema
  ,InvitesResponseSchema, InviteValidationResponseSchema, AdminUsersResponseSchema, AdminSystemStatusResponseSchema
} from "@comunio/contracts";
import type { z } from "zod";
import type { Repositories } from "../repositories/repositories.js";
import type { Services } from "../services/services.js";
import { AppError } from "../errors.js";

export function sendValidated<T extends z.ZodTypeAny>(res: Response, schema: T, value: unknown): void {
  res.json(schema.parse(value));
}

function currentUser(req: Express.Request) {
  return UserSummarySchema.parse(req.user);
}

function resolveComunioPlayerUuid(repositories: Repositories, value: string): string {
  const lookup = MediaLookupKeySchema.parse(value);
  const player = repositories.players.resolveIdentifier("comunio", lookup);
  if (!player) throw new AppError(404, "PLAYER_NOT_FOUND", "Spieler nicht gefunden.");
  return player.id;
}

function asyncRoute(handler: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => handler(req, res).catch(next);
}

export function healthRoutes(dbReady: () => boolean): Router {
  const router = Router();
  router.get("/health/live", (_req, res) => sendValidated(res, HealthResponseSchema, { status: "ok" }));
  router.get("/health/ready", (_req, res) => {
    if (!dbReady()) {
      res.status(503).json({ error: { code: "NOT_READY", message: "Datenbank nicht bereit." } });
      return;
    }
    sendValidated(res, HealthResponseSchema, { status: "ok" });
  });
  return router;
}

export function authRoutes(
  services: Services,
  cookieName: string,
  cookieOptions: CookieOptions,
  openRegistrationEnabled = true
): Router {
  const router = Router();

  router.post("/register", asyncRoute(async (req, res) => {
    if (!openRegistrationEnabled) {
      throw new AppError(403, "REGISTRATION_DISABLED", "Die freie Registrierung ist deaktiviert. Bitte verwende einen Einladungslink.");
    }
    const input = RegisterRequestSchema.parse(req.body);
    const result = await services.auth.register(input);
    res.cookie(cookieName, result.sessionToken, cookieOptions);
    sendValidated(res.status(201), AuthSuccessResponseSchema, { user: result.user });
  }));

  router.get("/invites/:token", (req, res) => {
    sendValidated(res, InviteValidationResponseSchema, services.auth.validateInvite(String(req.params.token)));
  });

  router.post("/invites/register", asyncRoute(async (req, res) => {
    const input = CompleteInviteRegistrationRequestSchema.parse(req.body);
    const result = await services.auth.completeInviteRegistration(input);
    res.cookie(cookieName, result.sessionToken, cookieOptions);
    sendValidated(res.status(201), AuthSuccessResponseSchema, { user: result.user });
  }));

  router.post("/login", asyncRoute(async (req, res) => {
    const input = LoginRequestSchema.parse(req.body);
    const result = await services.auth.login(input, req.sessionToken);
    res.cookie(cookieName, result.sessionToken, cookieOptions);
    sendValidated(res, AuthSuccessResponseSchema, { user: result.user });
  }));

  router.post("/logout", (req, res) => {
    services.auth.logout(req.sessionToken);
    res.clearCookie(cookieName, {
      httpOnly: cookieOptions.httpOnly,
      sameSite: cookieOptions.sameSite,
      secure: cookieOptions.secure,
      path: cookieOptions.path
    });
    sendValidated(res, LogoutResponseSchema, { ok: true });
  });

  router.post("/change-password", asyncRoute(async (req, res) => {
    if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Anmeldung erforderlich.");
    const input = ChangeOwnPasswordRequestSchema.parse(req.body);
    const result = await services.auth.changeOwnPassword(currentUser(req), input);
    res.cookie(cookieName, result.sessionToken, cookieOptions);
    sendValidated(res, AuthSuccessResponseSchema, { user: result.user });
  }));

  router.get("/session", (req, res) =>
    sendValidated(res, AuthSessionResponseSchema, { user: req.user || null }));
  return router;
}

export function publicApiRoutes(repositories: Repositories, services: Services): Router {
  const router = Router();
  router.get("/league", (_req, res) =>
    sendValidated(res, LeagueSummarySchema, services.app.getLeague()));
  router.get("/league/members", (_req, res) =>
    sendValidated(res, LeagueMembersResponseSchema, { members: repositories.leagues.listMembers() }));
  router.get("/league/transfer-market", (_req, res) =>
    sendValidated(res, TransferMarketResponseSchema, repositories.transferMarket.getLatest()));
  router.get("/club-records/:userId", (req,res) => sendValidated(res, ClubRecordsResponseSchema, services.clubRecords.list(IdSchema.parse(req.params.userId), true)));
  router.get("/public/clubs/:slug", (req,res) => { const value=services.publicClubs.get(req.params.slug); if(!value){res.status(404).json({error:{code:"PUBLIC_CLUB_NOT_FOUND",message:"Verein nicht gefunden."}});return;} res.set({"X-Robots-Tag":"noindex, nofollow","Cache-Control":"public, max-age=60"}); sendValidated(res, PublicClubProfileSchema, value); });
  router.get("/public/clubs/:slug/media/:type/:variant", (req,res) => { const value=services.publicClubs.media(req.params.slug,req.params.type,req.params.variant); if(!value){res.status(404).json({error:{code:"PUBLIC_MEDIA_NOT_FOUND",message:"Medium nicht gefunden."}});return;} res.set({"Content-Type":value.mimeType,"X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow","Cache-Control":"public, max-age=300"}); res.send(value.buffer); });
  router.get("/public/media", (_req,res) => sendValidated(res, MediaPostsResponseSchema, {posts:services.leagueWorld.listPosts("public")}));
  return router;
}

function requireAdminUser(req: Express.Request): void {
  const role = currentUser(req).role;
  if (role !== "admin" && role !== "superadmin") throw new AppError(403, "ADMIN_REQUIRED", "Administratorrechte erforderlich.");
}

export function protectedApiRoutes(services: Services, repositories: Repositories): Router {
  const router = Router();
  router.get("/me", (req, res) => sendValidated(res, UserSummarySchema, currentUser(req)));
  router.get("/admin/users", (req, res) => {
    requireAdminUser(req);
    sendValidated(res, AdminUsersResponseSchema, services.auth.listUsers(currentUser(req)));
  });
  router.post("/admin/users/:userId/deactivate", (req, res) => {
    requireAdminUser(req);
    services.auth.setUserStatus(currentUser(req), IdSchema.parse(req.params.userId), "disabled");
    sendValidated(res, AdminUsersResponseSchema, services.auth.listUsers(currentUser(req)));
  });
  router.post("/admin/users/:userId/activate", (req, res) => {
    requireAdminUser(req);
    services.auth.setUserStatus(currentUser(req), IdSchema.parse(req.params.userId), "active");
    sendValidated(res, AdminUsersResponseSchema, services.auth.listUsers(currentUser(req)));
  });
  router.post("/admin/users/:userId/role", (req, res) => {
    requireAdminUser(req);
    const input = AdminUpdateUserRoleRequestSchema.parse(req.body);
    services.auth.updateUserRole(currentUser(req), IdSchema.parse(req.params.userId), input.role);
    sendValidated(res, AdminUsersResponseSchema, services.auth.listUsers(currentUser(req)));
  });
  router.post("/admin/users/:userId/reset-password", asyncRoute(async (req, res) => {
    requireAdminUser(req);
    const input = AdminResetPasswordRequestSchema.parse(req.body);
    await services.auth.resetPassword(currentUser(req), IdSchema.parse(req.params.userId), input.password);
    sendValidated(res, AdminUsersResponseSchema, services.auth.listUsers(currentUser(req)));
  }));
  router.post("/admin/users/:userId/end-sessions", (req, res) => {
    requireAdminUser(req);
    services.auth.endUserSessions(currentUser(req), IdSchema.parse(req.params.userId));
    sendValidated(res, AdminUsersResponseSchema, services.auth.listUsers(currentUser(req)));
  });
  router.get("/admin/invites", (req, res) => {
    requireAdminUser(req);
    sendValidated(res, InvitesResponseSchema, { invites: services.auth.listInvites(currentUser(req)) });
  });
  router.post("/admin/invites", (req, res) => {
    requireAdminUser(req);
    const origin = req.headers.origin ?? `${req.protocol}://${req.get("host") ?? "127.0.0.1:5173"}`;
    const result = services.auth.createInvite(currentUser(req), CreateInviteRequestSchema.parse(req.body), origin);
    sendValidated(res.status(201), CreateInviteResponseSchema, result);
  });
  router.post("/admin/invites/:inviteId/revoke", (req, res) => {
    requireAdminUser(req);
    services.auth.revokeInvite(currentUser(req), IdSchema.parse(req.params.inviteId));
    sendValidated(res, InvitesResponseSchema, { invites: services.auth.listInvites(currentUser(req)) });
  });
  router.get("/admin/system", (req, res) => {
    requireAdminUser(req);
    const invites = services.auth.listInvites(currentUser(req));
    const users = services.auth.listUsers(currentUser(req));
    let databaseStatus: "ok" | "error" = "ok";
    try { repositories.db.prepare("SELECT 1").get(); } catch { databaseStatus = "error"; }
    sendValidated(res, AdminSystemStatusResponseSchema, {
      version: "0.1.0",
      api: { status: "ok" },
      database: { status: databaseStatus },
      openAi: { status: services.ai.status().enabled ? "configured" : "disabled" },
      comunio: { status: services.comunioConnections.getOwn(currentUser(req).id) ? "configured" : "disabled" },
      backup: { status: "not_configured", message: "Backup-Status wird erst auf dem Produktionsserver ermittelt." },
      invites: { active: invites.filter((invite) => invite.status === "active").length, expired: invites.filter((invite) => invite.status === "expired").length },
      users: { active: users.activeUserCount, freeSlots: users.freeSlots, limit: 3 }
    });
  });
  router.get("/me/dashboard", (req, res) =>
    sendValidated(res, DashboardResponseSchema, services.app.getDashboard(currentUser(req))));
  router.get("/me/team", (req, res) =>
    sendValidated(res, TeamSummarySchema, services.app.getTeam(currentUser(req).id)));
  router.get("/me/team/squad", (req, res) =>
    sendValidated(res, SquadResponseSchema, { players: services.app.getSquad(currentUser(req).id) }));
  router.get("/me/team/budget", (req, res) =>
    sendValidated(res, BudgetResponseSchema, services.app.getBudget(currentUser(req).id)));

  router.get("/me/comunio-connection", (req, res) =>
    sendValidated(res, ComunioConnectionResponseSchema, {
      connection: services.comunioConnections.getOwn(currentUser(req).id)
    }));
  router.put("/me/comunio-connection", (req, res) => {
    const input = UpsertComunioConnectionRequestSchema.parse(req.body);
    const connection = services.comunioConnections.saveOwn(currentUser(req).id, input);
    sendValidated(res, ComunioConnectionResponseSchema, { connection });
  });
  router.post("/me/comunio-connection/connect", asyncRoute(async (req, res) => {
    await services.comunioConnections.connectWithCredentials(currentUser(req).id, UpsertComunioConnectionRequestSchema.parse(req.body), services.comunioSync.httpClient());
    sendValidated(res, ComunioConnectionResponseSchema, { connection: services.comunioConnections.getOwn(currentUser(req).id) });
  }));
  router.post("/me/comunio-connection/test", asyncRoute(async (req, res) => {
    await services.comunioConnections.testConnection(currentUser(req).id, services.comunioSync.httpClient());
    sendValidated(res, ComunioConnectionResponseSchema, { connection: services.comunioConnections.getOwn(currentUser(req).id) });
  }));
  router.delete("/me/comunio-connection", (req, res) => {
    services.comunioSync.removeConnection(currentUser(req).id);
    sendValidated(res, DeleteResponseSchema, { ok: true });
  });

  router.get("/players", (_req, res) =>
    sendValidated(res, PlayersResponseSchema, { players: repositories.players.list() }));
  router.get("/players/:playerId", (req, res) => {
    const playerId = IdSchema.parse(req.params.playerId);
    sendValidated(res, PlayerDetailsSchema, repositories.players.getById(playerId));
  });
  router.get("/mirror", (req, res) =>
    sendValidated(res, MirrorResponseSchema, services.app.getMirror(currentUser(req))));
  router.get("/media/catalog", (_req, res) => {
    res.set("Cache-Control", "private, max-age=300");
    sendValidated(res, MediaCatalogResponseSchema, services.media.catalog());
  });
  router.get("/media/players/:playerId", (req, res) => {
    const playerId = MediaLookupKeySchema.parse(req.params.playerId);
    res.set("Cache-Control", "private, max-age=3600");
    sendValidated(res, PlayerMediaSchema, services.media.resolvePlayerMedia(playerId));
  });
  router.get("/media/clubs/:clubKey", (req, res) => {
    const clubKey = MediaLookupKeySchema.parse(req.params.clubKey);
    res.set("Cache-Control", "private, max-age=3600");
    sendValidated(res, ClubMediaSchema, services.media.resolveClubMedia(clubKey));
  });
  router.get("/me/comunio/news/sources", (_req, res) =>
    sendValidated(res, NewsSourcesResponseSchema, services.news.sources()));
  router.get("/me/comunio/news/players/:playerId", (req, res) => {
    const query = NewsQuerySchema.parse(req.query);
    sendValidated(res, PlayerNewsResponseSchema, services.news.getPlayerNews(resolveComunioPlayerUuid(repositories, String(req.params.playerId)), query));
  });
  router.post("/me/comunio/news/players/:playerId/refresh", asyncRoute(async (req, res) => {
    void req;
    const result = await services.news.refreshPlayer(resolveComunioPlayerUuid(repositories, String(req.params.playerId)));
    sendValidated(res.status(202), NewsRefreshResponseSchema, result);
  }));
  router.get("/me/comunio/ai/status", (_req, res) =>
    sendValidated(res, AiStatusResponseSchema, services.ai.status()));
  router.get("/me/comunio/ai/players/:playerId", (req, res) =>
    sendValidated(res, PlayerAiResponseSchema, services.ai.getPlayerInsight(currentUser(req).id, resolveComunioPlayerUuid(repositories, String(req.params.playerId)))));
  router.post("/me/comunio/ai/players/:playerId/refresh", asyncRoute(async (req, res) => {
    void req;
    const result = await services.ai.refreshPlayer(currentUser(req).id, resolveComunioPlayerUuid(repositories, String(req.params.playerId)));
    sendValidated(res.status(202), AiRefreshResponseSchema, result);
  }));
  router.get("/me/comunio/reports/players/:playerId", (req, res) =>
    sendValidated(res, AdvisorReportResponseSchema, services.ai.getPlayerAdvisorReport(currentUser(req).id, resolveComunioPlayerUuid(repositories, String(req.params.playerId)))));
  router.post("/me/comunio/reports/players/:playerId/refresh", asyncRoute(async (req, res) => {
    void req;
    const result = await services.ai.refreshPlayer(currentUser(req).id, resolveComunioPlayerUuid(repositories, String(req.params.playerId)));
    sendValidated(res.status(202), AiRefreshResponseSchema, result);
  }));
  router.get("/me/comunio/notifications", (req,res) => sendValidated(res, NotificationsResponseSchema, repositories.notifications.list(currentUser(req).id, NotificationQuerySchema.parse(req.query))));
  router.get("/me/comunio/notifications/summary", (req,res) => sendValidated(res, NotificationSummarySchema, repositories.notifications.summary(currentUser(req).id)));
  router.post("/me/comunio/notifications/:id/read", (req,res) => sendValidated(res, NotificationActionResponseSchema, { notification: repositories.notifications.setStatus(currentUser(req).id, IdSchema.parse(req.params.id), "read") }));
  router.post("/me/comunio/notifications/:id/unread", (req,res) => sendValidated(res, NotificationActionResponseSchema, { notification: repositories.notifications.setStatus(currentUser(req).id, IdSchema.parse(req.params.id), "active") }));
  router.post("/me/comunio/notifications/:id/dismiss", (req,res) => sendValidated(res, NotificationActionResponseSchema, { notification: repositories.notifications.setStatus(currentUser(req).id, IdSchema.parse(req.params.id), "dismissed") }));
  router.post("/me/comunio/notifications/read-all", (req,res) => sendValidated(res, NotificationReadAllResponseSchema, { updated: repositories.notifications.markAllRead(currentUser(req).id) }));
  router.get("/me/club-profile", (req,res) => sendValidated(res, ClubProfileResponseSchema, { profile: services.clubProfiles.get(currentUser(req).id) }));
  router.get("/me/club-records", (req,res) => sendValidated(res, ClubRecordsResponseSchema, services.clubRecords.list(currentUser(req).id)));
  router.get("/me/league/clubs", (req,res) => sendValidated(res, LeagueClubsResponseSchema, services.leagueWorld.clubs(currentUser(req).id)));
  router.get("/me/media", (req,res) => sendValidated(res, MediaPostsResponseSchema, {posts:services.leagueWorld.listPosts(currentUser(req).id)}));
  router.get("/me/media/archive", (req,res) => sendValidated(res, MediaPostsResponseSchema, {posts:services.leagueWorld.listPosts(currentUser(req).id,true)}));
  router.post("/me/media", (req,res) => sendValidated(res.status(201), MediaPostsResponseSchema, {posts:[services.leagueWorld.createPost(currentUser(req).id,MediaPostInputSchema.parse(req.body))]}));
  router.post("/me/media/:id/publish", (req,res) => sendValidated(res, MediaPostsResponseSchema, {posts:[services.leagueWorld.publish(currentUser(req).id,IdSchema.parse(req.params.id))]}));
  router.post("/me/media/:id/archive", (req,res) => {services.leagueWorld.archive(currentUser(req).id,IdSchema.parse(req.params.id));res.status(204).end();});
  router.get("/me/club-timeline/:clubProfileId", (req,res) => sendValidated(res, ClubTimelineResponseSchema, services.leagueWorld.timeline(currentUser(req).id,IdSchema.parse(req.params.clubProfileId))));
  router.put("/me/club-profile", (req,res) => sendValidated(res, ClubProfileResponseSchema, { profile: services.clubProfiles.save(currentUser(req).id, ClubProfileInputSchema.parse(req.body)) }));
  router.post("/me/club-profile/reset", (req,res) => { services.clubProfiles.reset(currentUser(req).id); sendValidated(res, ClubProfileResponseSchema, { profile: services.clubProfiles.get(currentUser(req).id) }); });
  router.put("/me/club-profile/captain", (req,res) => { const input=ClubRoleUpdateSchema.parse(req.body); sendValidated(res, ClubProfileResponseSchema, {profile:repositories.clubProfiles.updateCaptains(currentUser(req).id,services.clubProfiles.get(currentUser(req).id).communityId,input.captainPlayerId,input.viceCaptainPlayerId)}); });
  router.post("/me/club-profile/legends", (req,res) => { const input=ClubLegendInputSchema.parse(req.body); repositories.clubProfiles.addLegend(currentUser(req).id,services.clubProfiles.get(currentUser(req).id).communityId,input.playerId,input.role,input.dedication??null,input.isPublic); res.status(201).json({ok:true}); });
  router.delete("/me/club-profile/legends/:playerId", (req,res) => { const role=req.query.role === "fan_favorite" ? "fan_favorite" : "club_legend"; repositories.clubProfiles.removeLegend(currentUser(req).id,services.clubProfiles.get(currentUser(req).id).communityId,IdSchema.parse(req.params.playerId),role); res.status(204).end(); });
  router.post("/me/club-profile/media/:kind", (req,res) => { const kind = req.params.kind === "logo" ? "club_logo" : req.params.kind === "trainer" ? "trainer_photo" : req.params.kind === "home-kit" ? "home_kit" : req.params.kind === "away-kit" ? "away_kit" : null; if (!kind) throw new Error("MEDIA_KIND_INVALID"); const input = ClubProfileMediaUploadSchema.parse(req.body); const media=services.clubProfiles.upload(currentUser(req).id, kind as never, input.dataBase64, input.mimeType); if(kind === "home_kit" || kind === "away_kit") repositories.clubProfiles.attachKit(currentUser(req).id, services.clubProfiles.get(currentUser(req).id).communityId, kind, media.id); sendValidated(res.status(201), ClubProfileMediaResponseSchema, { media }); });
  router.delete("/me/club-profile/media/:mediaId", (req,res) => { services.clubProfiles.delete(currentUser(req).id, IdSchema.parse(req.params.mediaId)); res.status(204).end(); });
  router.get("/me/club-profile/media/:mediaId/:variant", (req,res) => { const result=services.clubProfiles.media(currentUser(req).id, IdSchema.parse(req.params.mediaId), req.params.variant); if(!result){res.status(404).json({error:{code:"MEDIA_NOT_FOUND",message:"Medium nicht gefunden."}});return;} res.set({"Content-Type":result.mimeType,"Cache-Control":"private, max-age=3600"}); res.send(result.buffer); });

  router.post("/me/comunio/sync", asyncRoute(async (req, res) => {
    void req;
    const run = await services.comunioSync.sync(currentUser(req).id);
    sendValidated(res.status(202), ComunioSyncTriggerResponseSchema, { run });
  }));
  router.post("/me/comunio/session", (req, res) => {
    const input = ComunioSessionLoadRequestSchema.parse(req.body);
    services.comunioSync.loadSession(currentUser(req).id, input.cookieHeader, input.authorizationHeader);
    sendValidated(res, ComunioSessionStatusResponseSchema, { status: "session_loaded" });
  });
  router.get("/me/comunio/session", (req, res) => {
    sendValidated(res, ComunioSessionConnectionStatusResponseSchema, {
      status: services.comunioSync.sessionStatus(currentUser(req).id)
    });
  });
  router.delete("/me/comunio/session", (req, res) => {
    services.comunioSync.clearSession(currentUser(req).id);
    sendValidated(res, ComunioSessionStatusResponseSchema, { status: "session_cleared" });
  });
  router.get("/me/comunio/sync/latest", (req, res) =>
    sendValidated(res, ComunioSyncStatusResponseSchema, { run: services.comunioSync.latest(currentUser(req).id) }));
  router.get("/me/comunio/squad", (req, res) =>
    sendValidated(res, ComunioSquadViewResponseSchema, services.comunioSync.view(currentUser(req).id, "squad")));
  router.get("/me/comunio/lineup", (req, res) =>
    sendValidated(res, ComunioLineupViewResponseSchema, services.comunioSync.view(currentUser(req).id, "lineup")));
  router.get("/me/comunio/transfer-market", (req, res) =>
    sendValidated(res, ComunioTransferMarketViewResponseSchema, services.comunioSync.view(currentUser(req).id, "market")));
  router.get("/me/comunio/standings", (req, res) =>
    sendValidated(res, ComunioStandingsViewResponseSchema, services.comunioSync.view(currentUser(req).id, "standings")));
  router.get("/me/comunio/matchday", (req, res) =>
    sendValidated(res, ComunioMatchdayViewResponseSchema, services.comunioSync.view(currentUser(req).id, "matchday")));
  router.get("/me/comunio/balance", (req, res) =>
    sendValidated(res, ComunioBalanceViewResponseSchema, services.comunioSync.view(currentUser(req).id, "balance")));
  router.get("/me/comunio/analysis/squad", (req, res) =>
    sendValidated(res, ComunioSquadAnalysisResponseSchema, services.comunioSync.squadAnalysis(currentUser(req).id)));
  router.get("/me/comunio/analysis/transfer-market", (req, res) =>
    sendValidated(res, ComunioTransferMarketAnalysisResponseSchema, services.comunioSync.transferMarketAnalysis(currentUser(req).id)));
  router.get("/me/comunio/analysis/lineup", (req, res) =>
    sendValidated(res, ComunioLineupAnalysisResponseSchema, services.comunioSync.lineupAnalysis(currentUser(req).id)));
  router.get("/me/comunio/history/summary", (req, res) =>
    sendValidated(res, HistorySummarySchema, services.comunioSync.historySummary(currentUser(req).id)));
  router.get("/me/comunio/history/team", (req, res) => {
    const query = HistoryQuerySchema.parse(req.query);
    sendValidated(res, TeamHistoryResponseSchema, services.comunioSync.teamHistory(currentUser(req).id, query));
  });
  router.get("/me/comunio/history/players/:playerId", (req, res) => {
    const query = HistoryQuerySchema.parse(req.query);
    const playerId = MediaLookupKeySchema.parse(req.params.playerId);
    sendValidated(res, PlayerHistoryResponseSchema, services.comunioSync.playerHistory(currentUser(req).id, playerId, query));
  });
  router.get("/me/comunio/history/squad-events", (req, res) => {
    const query = HistoryQuerySchema.parse(req.query);
    sendValidated(res, SquadHistoryEventsResponseSchema, services.comunioSync.historyEvents(currentUser(req).id, query));
  });
  return router;
}
