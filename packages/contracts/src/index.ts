import { z } from "zod";
import { ComunioCanonicalPositionSchema } from "./comunio-remote.js";

export const IdSchema = z.string().uuid();
export const MoneyCentsSchema = z.number().int();
export const IsoDateSchema = z.string().datetime();

export const UserSummarySchema = z.object({
  id: IdSchema,
  email: z.string().email(),
  displayName: z.string().min(1),
  role: z.enum(["superadmin", "admin", "user"]),
  status: z.enum(["active", "disabled"]),
  mustChangePassword: z.boolean()
});
export type UserSummary = z.infer<typeof UserSummarySchema>;

export const LeagueSummarySchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  provider: z.string().min(1)
});
export type LeagueSummary = z.infer<typeof LeagueSummarySchema>;

export const TeamSummarySchema = z.object({
  id: IdSchema,
  leagueId: IdSchema,
  name: z.string().min(1),
  isActive: z.boolean()
});
export type TeamSummary = z.infer<typeof TeamSummarySchema>;

export const RecommendationSchema = z.object({
  id: IdSchema,
  playerId: IdSchema.nullable(),
  type: z.enum(["buy", "sell", "risk", "budget"]),
  title: z.string(),
  reason: z.string(),
  confidence: z.string().nullable(),
  source: z.string(),
  status: z.string()
});
export type Recommendation = z.infer<typeof RecommendationSchema>;

export const SquadPlayerSchema = z.object({
  id: IdSchema,
  playerId: IdSchema,
  name: z.string(),
  position: z.string(),
  club: z.string(),
  purchasePriceCents: MoneyCentsSchema,
  status: z.string()
});
export type SquadPlayer = z.infer<typeof SquadPlayerSchema>;

export const PlayerDetailsSchema = z.object({
  id: IdSchema,
  provider: z.string(),
  externalPlayerId: z.string(),
  name: z.string(),
  position: z.string(),
  club: z.string()
});
export type PlayerDetails = z.infer<typeof PlayerDetailsSchema>;

export const TransferMarketEntrySchema = z.object({
  id: IdSchema,
  player: PlayerDetailsSchema,
  sellerTeamName: z.string().nullable(),
  askingPriceCents: MoneyCentsSchema,
  expiresAt: IsoDateSchema.nullable()
});
export type TransferMarketEntry = z.infer<typeof TransferMarketEntrySchema>;

export const LeagueMemberSchema = z.object({
  teamId: IdSchema,
  teamName: z.string(),
  displayName: z.string()
});

export const DashboardResponseSchema = z.object({
  user: UserSummarySchema,
  team: TeamSummarySchema,
  league: LeagueSummarySchema,
  budgetCents: MoneyCentsSchema,
  squadValueCents: MoneyCentsSchema,
  playerCount: z.number().int().nonnegative(),
  recommendations: z.array(RecommendationSchema),
  transferMarket: z.array(TransferMarketEntrySchema)
});
export type DashboardResponse = z.infer<typeof DashboardResponseSchema>;

export const MirrorResponseSchema = z.object({
  teamName: z.string(),
  leagueName: z.string(),
  budgetCents: MoneyCentsSchema,
  squadValueCents: MoneyCentsSchema,
  playerCount: z.number().int().nonnegative(),
  publishedRecommendations: z.array(RecommendationSchema),
  transferMarket: z.array(TransferMarketEntrySchema),
  generatedAt: IsoDateSchema
});
export type MirrorResponse = z.infer<typeof MirrorResponseSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional()
  })
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const SquadResponseSchema = z.object({ players: z.array(SquadPlayerSchema) });
export const BudgetResponseSchema = z.object({
  amountCents: MoneyCentsSchema,
  observedAt: IsoDateSchema,
  source: z.string()
});
export const LeagueMembersResponseSchema = z.object({ members: z.array(LeagueMemberSchema) });
export const TransferMarketResponseSchema = z.object({
  observedAt: IsoDateSchema,
  source: z.string(),
  entries: z.array(TransferMarketEntrySchema)
});
export const PlayersResponseSchema = z.object({ players: z.array(PlayerDetailsSchema) });
export const HealthResponseSchema = z.object({ status: z.literal("ok") });

export * from "./news.js";
export * from "./ai.js";

export const PasswordSchema = z.string()
  .min(12, "Das Passwort muss mindestens 12 Zeichen lang sein.")
  .max(128, "Das Passwort darf höchstens 128 Zeichen lang sein.")
  .regex(/[a-z]/, "Das Passwort benötigt einen Kleinbuchstaben.")
  .regex(/[A-Z]/, "Das Passwort benötigt einen Großbuchstaben.")
  .regex(/[0-9]/, "Das Passwort benötigt eine Zahl.");

export const RegisterRequestSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: PasswordSchema
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128)
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const AuthSessionResponseSchema = z.object({
  user: UserSummarySchema.nullable()
});
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const AuthSuccessResponseSchema = z.object({ user: UserSummarySchema });
export const LogoutResponseSchema = z.object({ ok: z.literal(true) });

export const InviteStatusSchema = z.enum(["active", "expired", "used", "revoked"]);
export type InviteStatus = z.infer<typeof InviteStatusSchema>;
export const AdminUserSchema = UserSummarySchema.extend({
  createdAt: IsoDateSchema.nullable(),
  updatedAt: IsoDateSchema.nullable(),
  lastLoginAt: IsoDateSchema.nullable(),
  lockedAt: IsoDateSchema.nullable()
});
export type AdminUser = z.infer<typeof AdminUserSchema>;
export const InviteSchema = z.object({
  id: IdSchema,
  email: z.string().email().nullable(),
  displayName: z.string().nullable(),
  status: InviteStatusSchema,
  expiresAt: IsoDateSchema,
  createdAt: IsoDateSchema,
  createdBy: UserSummarySchema.nullable(),
  usedAt: IsoDateSchema.nullable(),
  usedBy: UserSummarySchema.nullable(),
  revokedAt: IsoDateSchema.nullable(),
  revokedBy: UserSummarySchema.nullable()
});
export type Invite = z.infer<typeof InviteSchema>;
export const CreateInviteRequestSchema = z.object({
  email: z.string().trim().email().max(254).optional(),
  displayName: z.string().trim().min(2).max(80).optional(),
  expiresInHours: z.coerce.number().int().min(1).max(24 * 30).default(168)
});
export type CreateInviteRequest = z.infer<typeof CreateInviteRequestSchema>;
export const CreateInviteResponseSchema = z.object({ invite: InviteSchema, inviteUrl: z.string(), token: z.string().min(32) });
export const InvitesResponseSchema = z.object({ invites: z.array(InviteSchema) });
export const InviteValidationResponseSchema = z.object({
  status: InviteStatusSchema.or(z.literal("invalid")),
  invite: InviteSchema.nullable()
});
export const CompleteInviteRegistrationRequestSchema = z.object({
  token: z.string().trim().min(32).max(256),
  displayName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: PasswordSchema
});
export type CompleteInviteRegistrationRequest = z.infer<typeof CompleteInviteRegistrationRequestSchema>;
export const AdminUsersResponseSchema = z.object({ users: z.array(AdminUserSchema), activeUserCount: z.number().int().nonnegative(), userLimit: z.literal(3), freeSlots: z.number().int().nonnegative() });
export const AdminUpdateUserRoleRequestSchema = z.object({ role: z.enum(["admin", "user"]) });
export const AdminResetPasswordRequestSchema = z.object({ password: PasswordSchema });
export const ChangeOwnPasswordRequestSchema = z.object({
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: PasswordSchema,
  confirmPassword: z.string().min(1).max(128)
}).refine((value) => value.newPassword === value.confirmPassword, { path: ["confirmPassword"], message: "Die Passwörter stimmen nicht überein." });
export type ChangeOwnPasswordRequest = z.infer<typeof ChangeOwnPasswordRequestSchema>;
export const AdminSystemStatusResponseSchema = z.object({
  version: z.string(),
  api: z.object({ status: z.literal("ok") }),
  database: z.object({ status: z.literal("ok").or(z.literal("error")) }),
  openAi: z.object({ status: z.enum(["configured", "disabled"]) }),
  comunio: z.object({ status: z.enum(["configured", "disabled"]) }),
  backup: z.object({ status: z.literal("not_configured"), message: z.string() }),
  invites: z.object({ active: z.number().int().nonnegative(), expired: z.number().int().nonnegative() }),
  users: z.object({ active: z.number().int().nonnegative(), freeSlots: z.number().int().nonnegative(), limit: z.literal(3) })
});

export const ComunioConnectionMetadataSchema = z.object({
  id: IdSchema,
  provider: z.string(),
  accountLabel: z.string(),
  externalUsername: z.string(),
  encryptionKeyVersion: z.string(),
  status: z.string(),
  lastVerifiedAt: IsoDateSchema.nullable(),
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema
});
export type ComunioConnectionMetadata = z.infer<typeof ComunioConnectionMetadataSchema>;

export const UpsertComunioConnectionRequestSchema = z.object({
  accountLabel: z.string().trim().min(1).max(80),
  externalUsername: z.string().trim().min(1).max(254),
  secret: z.string().min(1).max(1024)
});
export type UpsertComunioConnectionRequest = z.infer<typeof UpsertComunioConnectionRequestSchema>;

export const ComunioConnectionResponseSchema = z.object({
  connection: ComunioConnectionMetadataSchema.nullable()
});
export const DeleteResponseSchema = z.object({ ok: z.literal(true) });

export const ComunioSyncStatusSchema = z.enum(["running", "success", "partial", "failed"]);
export const ComunioSyncRunSchema = z.object({
  id: IdSchema,
  connectionId: IdSchema,
  status: ComunioSyncStatusSchema,
  startedAt: IsoDateSchema,
  finishedAt: IsoDateSchema.nullable(),
  errorCode: z.string().nullable(),
  errorMessage: z.string().nullable()
});
export const ComunioSyncStatusResponseSchema = z.object({ run: ComunioSyncRunSchema.nullable() });
export const ComunioSyncTriggerResponseSchema = z.object({ run: ComunioSyncRunSchema });

export const ComunioImportedPlayerSchema = z.object({
  id: z.string(), playerUuid: IdSchema, remotePlayerId: z.string().min(1), name: z.string(), clubId: z.string().nullable(), clubName: z.string().nullable(), position: ComunioCanonicalPositionSchema,
  marketValue: z.number().nullable(), recommendedPrice: z.number().nullable(), points: z.number().nullable(),
  lastPoints: z.number().nullable(), averagePoints: z.number().nullable(), matchdayPoints: z.number().nullable(),
  livePoints: z.number().nullable(), status: z.string().nullable(), statusInfo: z.string().nullable(),
  linedUp: z.boolean().nullable(), watched: z.boolean().nullable(), onMarket: z.boolean().nullable(),
  substitute: z.boolean().nullable(), matchStatus: z.string().nullable()
});
export type ComunioImportedPlayer = z.infer<typeof ComunioImportedPlayerSchema>;
export const ComunioSquadViewResponseSchema = z.object({ observedAt: IsoDateSchema.nullable(), tactic: z.unknown().nullable(), players: z.array(ComunioImportedPlayerSchema) });
export const ComunioLineupViewResponseSchema = z.object({ observedAt: IsoDateSchema.nullable(), tactic: z.unknown().nullable(), players: z.array(ComunioImportedPlayerSchema) });
export const ComunioTransferMarketViewResponseSchema = z.object({ observedAt: IsoDateSchema.nullable(), nextTransfersAt: IsoDateSchema.nullable(), remaining: z.number().nullable(), players: z.array(ComunioImportedPlayerSchema) });
export const ComunioBalanceViewResponseSchema = z.object({ observedAt: IsoDateSchema.nullable(), budget: z.number().nullable(), teamValue: z.number().nullable(), teamCount: z.number().nullable(), teamCountLinedup: z.number().nullable(), credit: z.number().nullable(), offers: z.array(z.unknown()) });
export const ComunioStandingsViewResponseSchema = z.object({ observedAt: IsoDateSchema.nullable(), items: z.array(z.object({ remoteUserId: z.string(), displayName: z.string().nullable(), position: z.number().nullable(), totalPoints: z.number().nullable(), lastPoints: z.number().nullable(), livePoints: z.number().nullable(), teamValue: z.number().nullable(), blocked: z.boolean().nullable(), negativeBudget: z.boolean().nullable() })) });
export const ComunioMatchdayViewResponseSchema = z.object({ observedAt: IsoDateSchema.nullable(), id: z.string().nullable(), matchdayKey: z.string().nullable(), season: z.unknown(), started: z.boolean().nullable(), finished: z.boolean().nullable(), matches: z.array(z.object({ id: z.string(), homeId: z.string().nullable(), homeName: z.string().nullable(), homeGoals: z.number().nullable(), guestId: z.string().nullable(), guestName: z.string().nullable(), guestGoals: z.number().nullable(), kickoff: IsoDateSchema.nullable(), started: z.boolean().nullable(), matchReportPresent: z.boolean().nullable() })) });
const ComunioRankedPlayerSchema = z.object({
  id: z.string(), name: z.string(), position: ComunioCanonicalPositionSchema,
  marketValue: z.number().nullable(), points: z.number().nullable(), status: z.string().nullable(),
  onMarket: z.boolean().nullable(), efficiency: z.number().nullable()
});
export const ComunioSquadAnalysisResponseSchema = z.object({
  summary: z.object({
    playerCount: z.number().int().nonnegative(), squadMarketValue: z.number(), balance: z.number().nullable(),
    totalWealth: z.number().nullable(), totalPoints: z.number(), averagePoints: z.number().nullable(),
    playersWithPointsCount: z.number().int().nonnegative(), transferMarketPlayerCount: z.number().int().nonnegative(),
    unusualStatusCount: z.number().int().nonnegative(), highestMarketValue: ComunioRankedPlayerSchema.nullable(),
    topScorer: ComunioRankedPlayerSchema.nullable()
  }),
  positionBreakdown: z.array(z.object({
    position: ComunioCanonicalPositionSchema, playerCount: z.number().int().nonnegative(), marketValue: z.number(),
    totalPoints: z.number(), averagePoints: z.number().nullable(), coverage: z.enum(["thin", "sufficient", "strong"])
  })),
  rankings: z.object({
    topByPoints: z.array(ComunioRankedPlayerSchema), topByMarketValue: z.array(ComunioRankedPlayerSchema),
    topByEfficiency: z.array(ComunioRankedPlayerSchema), lowestMarketValue: ComunioRankedPlayerSchema.nullable(),
    lowestPoints: ComunioRankedPlayerSchema.nullable()
  }),
  insights: z.array(z.object({
    code: z.string().min(1), title: z.string().min(1), explanation: z.string().min(1),
    severity: z.enum(["info", "warning", "positive"]), playerIds: z.array(z.string()).optional()
  }))
});
export type ComunioSquadAnalysisResponse = z.infer<typeof ComunioSquadAnalysisResponseSchema>;
const ComunioRecommendationReasonSchema = z.object({ code: z.string().min(1), text: z.string().min(1) });
export const ComunioTransferMarketAnalysisResponseSchema = z.object({
  summary: z.object({
    marketPlayerCount: z.number().int().nonnegative(), affordableCount: z.number().int().nonnegative(),
    strongBuyCount: z.number().int().nonnegative(), considerCount: z.number().int().nonnegative(),
    unaffordableCount: z.number().int().nonnegative(), unknownAffordabilityCount: z.number().int().nonnegative(),
    saleCandidateCount: z.number().int().nonnegative(), balance: z.number().nullable()
  }),
  dataQuality: z.object({
    missingBalance: z.boolean(), missingMarketValues: z.number().int().nonnegative(), missingPoints: z.number().int().nonnegative()
  }),
  buyRecommendations: z.array(z.object({
    player: ComunioImportedPlayerSchema, score: z.number().min(0).max(100),
    scoreComponents: z.object({ points: z.number(), efficiency: z.number(), positionNeed: z.number(), affordability: z.number(), status: z.number() }),
    category: z.enum(["strong_buy", "consider", "neutral", "avoid", "unaffordable"]),
    affordable: z.boolean().nullable(), remainingBudget: z.number().nullable(), budgetShare: z.number().nullable(),
    efficiency: z.number().nullable(), purchaseWithoutSale: z.boolean().nullable(), saleRequired: z.boolean().nullable(),
    alreadyInSquad: z.boolean(), reasons: z.array(ComunioRecommendationReasonSchema)
  })),
  sellRecommendations: z.array(z.object({
    player: ComunioImportedPlayerSchema, score: z.number().min(0).max(100),
    scoreComponents: z.object({ lowPoints: z.number(), lowEfficiency: z.number(), strongPosition: z.number(), onMarket: z.number(), unusualStatus: z.number(), highValueLowPoints: z.number() }),
    category: z.enum(["hold", "consider_sale", "sale_candidate"]), efficiency: z.number().nullable(),
    alreadyOnMarket: z.boolean(), reasons: z.array(ComunioRecommendationReasonSchema)
  }))
});
export type ComunioTransferMarketAnalysisResponse = z.infer<typeof ComunioTransferMarketAnalysisResponseSchema>;
const ComunioLineupFormationSchema = z.enum(["3-4-3", "3-5-2", "4-3-3", "4-4-2", "4-5-1", "5-3-2", "5-4-1"]);
const ComunioLineupScoredPlayerSchema = z.object({
  player: ComunioImportedPlayerSchema,
  score: z.number().min(0).max(100),
  efficiency: z.number().nullable(),
  unusualStatus: z.boolean(),
  scoreComponents: z.object({
    points: z.number().nullable(), efficiency: z.number().nullable(), status: z.number(), currentLineup: z.number()
  })
});
const ComunioLineupFormationResultSchema = z.object({
  formation: ComunioLineupFormationSchema,
  available: z.boolean(),
  required: z.object({ goalkeeper: z.literal(1), defender: z.number().int().min(3).max(5), midfielder: z.number().int().min(3).max(5), forward: z.number().int().min(1).max(3) }),
  selectedPlayers: z.array(ComunioLineupScoredPlayerSchema),
  bench: z.array(ComunioLineupScoredPlayerSchema),
  totalScore: z.number().nullable(), averageScore: z.number().nullable(), totalPoints: z.number().nullable(),
  playersWithPointsCount: z.number().int().nonnegative(), totalMarketValue: z.number().nullable(),
  averageEfficiency: z.number().nullable(), unusualStatusCount: z.number().int().nonnegative(),
  missingPositions: z.array(z.object({
    position: z.enum(["goalkeeper", "defender", "midfielder", "forward"]),
    required: z.number().int().positive(), available: z.number().int().nonnegative(), missing: z.number().int().positive()
  }))
});
export const ComunioLineupAnalysisResponseSchema = z.object({
  summary: z.object({
    availablePlayerCount: z.number().int().nonnegative(), eligiblePlayerCount: z.number().int().nonnegative(),
    formationCount: z.number().int().nonnegative(), recommendedFormation: ComunioLineupFormationSchema.nullable(),
    totalScore: z.number().nullable(), currentLineupScore: z.number().nullable(), scoreDifference: z.number().nullable()
  }),
  recommendation: ComunioLineupFormationResultSchema.extend({ reasons: z.array(ComunioRecommendationReasonSchema) }).nullable(),
  alternatives: z.array(ComunioLineupFormationResultSchema),
  comparison: z.object({
    available: z.boolean(), currentFormation: ComunioLineupFormationSchema.nullable(), currentLineupComplete: z.boolean(),
    recommendedIn: z.array(ComunioLineupScoredPlayerSchema), recommendedOut: z.array(ComunioLineupScoredPlayerSchema),
    changeCount: z.number().int().nonnegative().nullable(), currentLineupScore: z.number().nullable(), scoreDifference: z.number().nullable()
  }),
  insights: z.array(z.object({
    code: z.string().min(1), severity: z.enum(["info", "warning", "positive"]), title: z.string().min(1),
    explanation: z.string().min(1), playerIds: z.array(z.string()).optional()
  }))
});
export type ComunioLineupAnalysisResponse = z.infer<typeof ComunioLineupAnalysisResponseSchema>;
export const MediaStatusSchema = z.enum(["available", "missing", "blocked", "invalid"]);
export const MediaSourceSchema = z.enum(["static", "comunio", "none"]);
export const MediaLookupKeySchema = z.string().trim().min(1).max(256).regex(/^[\p{L}\p{N} ._:-]+$/u);
export const PlayerMediaSchema = z.object({
  playerId: z.string().min(1),
  imageUrl: z.string().url().nullable(),
  thumbnailUrl: z.string().url().nullable(),
  source: MediaSourceSchema,
  attribution: z.string().nullable(),
  license: z.string().nullable(),
  fetchedAt: IsoDateSchema.nullable(),
  status: MediaStatusSchema
});
export type PlayerMedia = z.infer<typeof PlayerMediaSchema>;
export const ClubMediaSchema = z.object({
  clubKey: z.string().min(1),
  logoUrl: z.string().url().nullable(),
  source: MediaSourceSchema,
  attribution: z.string().nullable(),
  license: z.string().nullable(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable(),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable(),
  fetchedAt: IsoDateSchema.nullable(),
  status: MediaStatusSchema
});
export type ClubMedia = z.infer<typeof ClubMediaSchema>;
export const MediaCatalogResponseSchema = z.object({
  players: z.array(PlayerMediaSchema),
  clubs: z.array(ClubMediaSchema),
  allowedDomains: z.array(z.string().min(1))
});
export type MediaCatalogResponse = z.infer<typeof MediaCatalogResponseSchema>;
export const ComunioSessionLoadRequestSchema = z.object({
  cookieHeader: z.string().trim().min(1).max(4096).regex(/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+=[^;,\s]+(?:;\s*[!#$%&'*+\-.^_`|~0-9A-Za-z]+=[^;,\s]+)*$/),
  authorizationHeader: z.string().trim().min(1).max(4096).optional()
});
export const ComunioSessionStatusResponseSchema = z.object({ status: z.literal("session_loaded").or(z.literal("session_cleared")) });
export const ComunioSessionConnectionStatusSchema = z.enum(["not_connected", "connected", "session_expired"]);
export const ComunioSessionConnectionStatusResponseSchema = z.object({ status: ComunioSessionConnectionStatusSchema });
export type ComunioSessionConnectionStatus = z.infer<typeof ComunioSessionConnectionStatusSchema>;

export const HistoryGranularitySchema = z.enum(["raw", "daily"]);
export type HistoryGranularity = z.infer<typeof HistoryGranularitySchema>;

export const HistorySnapshotStatusSchema = z.enum(["complete", "partial"]);
export const HistorySnapshotMetadataSchema = z.object({
  snapshotId: IdSchema, communityId: z.string().min(1), remoteUserId: z.string().min(1),
  capturedAt: IsoDateSchema, syncRunId: IdSchema, syncStatus: z.enum(["success", "partial"]),
  snapshotStatus: HistorySnapshotStatusSchema, schemaVersion: z.number().int().positive(),
  availableAreas: z.object({ squad: z.boolean(), transferMarket: z.boolean(), standings: z.boolean(), matchday: z.boolean(), lineup: z.boolean() })
});
export type HistorySnapshotMetadata = z.infer<typeof HistorySnapshotMetadataSchema>;
export const ValueChangeSchema = z.object({ previous: z.number().nullable(), current: z.number().nullable(), absolute: z.number().nullable(), percentage: z.number().nullable() });
export type ValueChange = z.infer<typeof ValueChangeSchema>;
export const DataGapSchema = z.object({ snapshotId: IdSchema, capturedAt: IsoDateSchema, field: z.string().min(1), reason: z.enum(["missing_value", "partial_snapshot"]) });
export type DataGap = z.infer<typeof DataGapSchema>;
export const TeamHistoryValuesSchema = z.object({
  balance: z.number().nullable(), squadMarketValue: z.number().nullable(), totalWealth: z.number().nullable(),
  totalPoints: z.number().nullable(), leaguePosition: z.number().nullable(), squadSize: z.number().int().nonnegative().nullable(),
  transferMarketCount: z.number().int().nonnegative().nullable(), recommendedFormation: z.string().nullable(), lineupScore: z.number().nullable()
});
export const TeamHistoryPointSchema = HistorySnapshotMetadataSchema.extend(TeamHistoryValuesSchema.shape);
export type TeamHistoryPoint = z.infer<typeof TeamHistoryPointSchema>;
export const HistoryAvailabilitySchema = z.object({
  hasSnapshots: z.boolean(), snapshotCount: z.number().int().nonnegative(), firstCapturedAt: IsoDateSchema.nullable(),
  lastCapturedAt: IsoDateSchema.nullable(), timezone: z.literal("Europe/Berlin"),
  latestSnapshotPersistence: z.enum(["not_attempted", "success", "failed"]), latestSnapshotErrorCode: z.string().nullable()
});
export type HistoryAvailability = z.infer<typeof HistoryAvailabilitySchema>;
const TeamHistoryChangesSchema = z.object({
  balance: ValueChangeSchema, squadMarketValue: ValueChangeSchema, totalWealth: ValueChangeSchema, totalPoints: ValueChangeSchema,
  leaguePosition: ValueChangeSchema, squadSize: ValueChangeSchema, transferMarketCount: ValueChangeSchema, lineupScore: ValueChangeSchema
});
export const HistorySummarySchema = z.object({
  availability: HistoryAvailabilitySchema, firstSnapshot: HistorySnapshotMetadataSchema.nullable(), lastSnapshot: HistorySnapshotMetadataSchema.nullable(),
  current: TeamHistoryPointSchema.nullable(), previous: TeamHistoryPointSchema.nullable(), changes: TeamHistoryChangesSchema.nullable()
});
export type HistorySummary = z.infer<typeof HistorySummarySchema>;
export const TeamHistoryResponseSchema = z.object({ granularity: HistoryGranularitySchema, timezone: z.literal("Europe/Berlin"), points: z.array(TeamHistoryPointSchema), dataGaps: z.array(DataGapSchema) });
export type TeamHistoryResponse = z.infer<typeof TeamHistoryResponseSchema>;
export const PlayerHistoryPointSchema = HistorySnapshotMetadataSchema.extend({
  playerId: z.string().min(1), playerUuid: IdSchema.nullable(), remotePlayerId: z.string().min(1), playerName: z.string().min(1), clubKey: z.string().nullable(), clubName: z.string().nullable(), position: ComunioCanonicalPositionSchema,
  marketValue: z.number().nullable(), points: z.number().nullable(), status: z.string().nullable(), inSquad: z.boolean(), onTransferMarket: z.boolean(),
  linedUp: z.boolean().nullable(), inRecommendedLineup: z.boolean().nullable(), buyScore: z.number().nullable(), sellScore: z.number().nullable(), lineupScore: z.number().nullable()
});
export type PlayerHistoryPoint = z.infer<typeof PlayerHistoryPointSchema>;
export const PlayerHistoryResponseSchema = z.object({
  player: z.object({ playerId: z.string().min(1), playerUuid: IdSchema.nullable(), remotePlayerId: z.string().min(1), playerName: z.string().min(1), clubKey: z.string().nullable(), clubName: z.string().nullable(), position: ComunioCanonicalPositionSchema }),
  firstEntry: PlayerHistoryPointSchema, lastEntry: PlayerHistoryPointSchema, points: z.array(PlayerHistoryPointSchema),
  marketValue: z.object({ sinceFirst: ValueChangeSchema, sincePrevious: ValueChangeSchema, highest: z.number().nullable(), lowest: z.number().nullable() }),
  pointsChange: ValueChangeSchema,
  statusChange: z.object({ previous: z.string().nullable(), current: z.string().nullable(), firstObservedChangeAt: IsoDateSchema.nullable() }), dataGaps: z.array(DataGapSchema)
});
export type PlayerHistoryResponse = z.infer<typeof PlayerHistoryResponseSchema>;
export const SquadHistoryEventSchema = z.object({
  id: z.string().min(1), type: z.enum(["player_joined_squad", "player_left_squad", "player_added_market", "player_removed_market", "status_changed", "lineup_added", "lineup_removed", "formation_changed"]),
  capturedAt: IsoDateSchema, snapshotId: IdSchema, playerId: z.string().nullable(), playerName: z.string().nullable(), title: z.string().min(1), explanation: z.string().min(1), previous: z.string().nullable(), current: z.string().nullable()
});
export type SquadHistoryEvent = z.infer<typeof SquadHistoryEventSchema>;
export const SquadHistoryEventsResponseSchema = z.object({ events: z.array(SquadHistoryEventSchema) });
export const HistoryQuerySchema = z.object({ from: IsoDateSchema.optional(), to: IsoDateSchema.optional(), limit: z.coerce.number().int().min(1).max(1000).default(200), granularity: HistoryGranularitySchema.default("raw") })
  .superRefine((value, context) => { if (value.from && value.to && value.from > value.to) context.addIssue({ code: z.ZodIssueCode.custom, path: ["from"], message: "from darf nicht nach to liegen." }); });

export * from "./comunio-remote.js";
export * from "./notifications.js";
export * from "./club-profile.js";
export * from "./club-records.js";
export * from "./league-world.js";
