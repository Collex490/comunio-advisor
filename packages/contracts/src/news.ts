import { z } from "zod";
const IdSchema = z.string().uuid();
const IsoDateSchema = z.string().datetime();

export const NewsSourceTypeSchema = z.enum(["official_club", "official_league", "official_competition", "established_media", "local_media", "specialist_media", "aggregator", "unknown"]);
export type NewsSourceType = z.infer<typeof NewsSourceTypeSchema>;
export const ReliabilityTierSchema = z.enum(["primary", "high", "medium", "low", "unknown"]);
export type ReliabilityTier = z.infer<typeof ReliabilityTierSchema>;
export const ConfirmationLevelSchema = z.enum(["confirmed", "reported", "rumor", "unclear"]);
export type ConfirmationLevel = z.infer<typeof ConfirmationLevelSchema>;
export const ArticleStatusSchema = z.enum(["active", "stale", "inaccessible", "rejected", "duplicate"]);
export type ArticleStatus = z.infer<typeof ArticleStatusSchema>;
export const RelevanceTagSchema = z.enum(["injury", "illness", "suspension", "training", "return", "lineup", "transfer", "contract", "performance", "manager_comment", "squad_status", "general"]);
export type RelevanceTag = z.infer<typeof RelevanceTagSchema>;

export const PlayerSearchIdentitySchema = z.object({
  playerId: IdSchema,
  fullName: z.string().min(1),
  normalizedName: z.string().min(1),
  clubName: z.string().nullable(),
  normalizedClubName: z.string().nullable(),
  position: z.string().nullable(),
  competition: z.string().nullable(),
  aliases: z.array(z.string()),
  excludedMeanings: z.array(z.string()).optional()
});
export type PlayerSearchIdentity = z.infer<typeof PlayerSearchIdentitySchema>;

export const NewsSourceSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  domain: z.string().min(1),
  allowedSubdomains: z.array(z.string()),
  sourceType: NewsSourceTypeSchema,
  reliabilityTier: ReliabilityTierSchema,
  language: z.string().nullable(),
  active: z.boolean(),
  urlRules: z.array(z.string()),
  usageHint: z.string().nullable(),
  directContentAllowed: z.boolean(),
  metadataOnly: z.boolean()
});
export type NewsSource = z.infer<typeof NewsSourceSchema>;

export const PlayerNewsArticleSchema = z.object({
  id: IdSchema,
  playerId: IdSchema,
  playerName: z.string(),
  title: z.string().min(1),
  summarySnippet: z.string().nullable(),
  sourceName: z.string(),
  sourceDomain: z.string(),
  sourceType: NewsSourceTypeSchema,
  articleUrl: z.string().url(),
  publishedAt: IsoDateSchema.nullable(),
  discoveredAt: IsoDateSchema,
  language: z.string().nullable(),
  author: z.string().nullable(),
  imageUrl: z.string().url().nullable(),
  externalId: z.string().nullable(),
  contentFingerprint: z.string().min(1),
  reliabilityTier: ReliabilityTierSchema,
  confirmationLevel: ConfirmationLevelSchema,
  relevanceTags: z.array(RelevanceTagSchema),
  status: ArticleStatusSchema,
  fetchedAt: IsoDateSchema,
  expiresAt: IsoDateSchema.nullable()
});
export type PlayerNewsArticle = z.infer<typeof PlayerNewsArticleSchema>;

export const NewsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  from: IsoDateSchema.optional(),
  to: IsoDateSchema.optional(),
  tag: RelevanceTagSchema.optional(),
  sourceType: NewsSourceTypeSchema.optional(),
  confirmationLevel: ConfirmationLevelSchema.optional(),
  includeStale: z.preprocess((value) => value === true || value === "true", z.boolean()).default(false)
});
export type NewsQuery = z.infer<typeof NewsQuerySchema>;

export const PlayerNewsResponseSchema = z.object({
  player: PlayerSearchIdentitySchema,
  articles: z.array(PlayerNewsArticleSchema),
  lastSuccessfulRefresh: IsoDateSchema.nullable(),
  cacheStatus: z.enum(["fresh", "stale", "empty", "refreshing", "error"]),
  dataAvailable: z.boolean(),
  providerError: z.string().nullable()
});
export type PlayerNewsResponse = z.infer<typeof PlayerNewsResponseSchema>;

export const NewsRefreshResponseSchema = z.object({
  refreshId: IdSchema,
  status: z.enum(["queued", "running", "success", "failed", "rate_limited"]),
  queryCount: z.number().int().nonnegative(),
  acceptedCount: z.number().int().nonnegative(),
  completedAt: IsoDateSchema.nullable()
});
export type NewsRefreshResponse = z.infer<typeof NewsRefreshResponseSchema>;
export const NewsSourcesResponseSchema = z.object({ sources: z.array(NewsSourceSchema) });
