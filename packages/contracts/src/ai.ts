import { z } from "zod";

const IdSchema = z.string().uuid();
const IsoDateSchema = z.string().datetime();
export const AiRecommendationSchema = z.enum(["strong_buy", "buy", "consider_buy", "hold", "watch", "consider_sell", "sell", "strong_sell", "start", "bench", "monitor", "insufficient_data", "no_recommendation"]);
export const AiRecommendationStrengthSchema = z.enum(["strong", "moderate", "weak", "none"]);
export const AiConfidenceSchema = z.enum(["high", "medium", "low", "insufficient"]);
export const AiEvidenceQualitySchema = z.enum(["primary_confirmed", "multi_source_high", "single_high", "mixed", "rumor_only", "insufficient"]);
export const AiInsightStatusSchema = z.enum(["available", "no_sources", "insufficient_evidence", "provider_disabled", "failed", "stale"]);

export const PlayerAiInsightSchema = z.object({
  id: IdSchema,
  playerId: IdSchema,
  generatedAt: IsoDateSchema,
  validUntil: IsoDateSchema,
  model: z.string(),
  status: AiInsightStatusSchema,
  summary: z.string().max(1200),
  currentSituation: z.string().max(1200),
  comunioImpact: z.string().max(1200),
  recommendation: AiRecommendationSchema,
  recommendationStrength: AiRecommendationStrengthSchema,
  confidence: AiConfidenceSchema,
  evidenceQuality: AiEvidenceQualitySchema,
  riskFactors: z.array(z.string().max(300)).max(8),
  positiveSignals: z.array(z.string().max(300)).max(8),
  openQuestions: z.array(z.string().max(300)).max(8),
  citedArticleIds: z.array(IdSchema).max(8),
  sourceCount: z.number().int().nonnegative(),
  newestSourceAt: IsoDateSchema.nullable(),
  oldestSourceAt: IsoDateSchema.nullable(),
  inputFingerprint: z.string().length(64),
  promptVersion: z.string(),
  schemaVersion: z.string()
}).strict();
export type PlayerAiInsight = z.infer<typeof PlayerAiInsightSchema>;

export const PlayerAiResponseSchema = z.object({
  insight: PlayerAiInsightSchema.nullable(),
  cacheStatus: z.enum(["fresh", "stale", "empty", "refreshing", "error"]),
  dataAvailable: z.boolean(),
  providerError: z.string().nullable(),
  citedArticles: z.array(z.object({ id: IdSchema, title: z.string(), sourceName: z.string(), articleUrl: z.string().url(), publishedAt: IsoDateSchema.nullable() }))
});
export type PlayerAiResponse = z.infer<typeof PlayerAiResponseSchema>;
export const AiRefreshResponseSchema = z.object({ refreshId: IdSchema, status: z.enum(["queued", "running", "success", "failed", "rate_limited"]), completedAt: IsoDateSchema.nullable() });
export type AiRefreshResponse = z.infer<typeof AiRefreshResponseSchema>;
export const AiStatusResponseSchema = z.object({ provider: z.string(), enabled: z.boolean(), model: z.string().nullable(), maxArticles: z.number().int().positive(), error: z.string().nullable() });

export const AdvisorDataQualitySchema = z.object({
  level: z.enum(["high", "medium", "low", "insufficient"]),
  score: z.number().int().min(0).max(100),
  factors: z.array(z.string().min(1)).max(12)
});
export const AdvisorReportSchema = z.object({
  id: IdSchema.nullable(),
  playerUuid: IdSchema,
  remotePlayerId: z.string().min(1),
  reportType: z.literal("advisor"),
  status: z.enum(["pending", "generating", "ready", "stale", "failed", "insufficient_data", "provider_disabled"]),
  recommendation: z.enum(["strong_buy", "buy", "hold", "watch", "sell", "strong_sell", "insufficient_data"]),
  recommendationConfidence: z.enum(["high", "medium", "low", "insufficient"]),
  recommendationReasons: z.array(z.string().min(1)).max(10),
  summary: z.string().max(1200),
  opportunities: z.array(z.string().min(1)).max(8),
  risks: z.array(z.string().min(1)).max(8),
  formAssessment: z.string().max(1200),
  marketValueAssessment: z.string().max(1200),
  pointsAssessment: z.string().max(1200),
  availabilityAssessment: z.string().max(1200),
  shortTermOutlook: z.string().max(1200),
  longTermOutlook: z.string().max(1200),
  dataQuality: AdvisorDataQualitySchema,
  missingData: z.array(z.string().min(1)).max(12),
  generatedAt: IsoDateSchema.nullable(),
  validUntil: IsoDateSchema.nullable(),
  inputFingerprint: z.string().length(64).nullable(),
  model: z.string().nullable(),
  sourceCount: z.number().int().nonnegative(),
  citedArticles: z.array(z.object({ id: IdSchema, title: z.string(), sourceName: z.string(), articleUrl: z.string().url(), publishedAt: IsoDateSchema.nullable() }))
});
export type AdvisorReport = z.infer<typeof AdvisorReportSchema>;
export const AdvisorReportResponseSchema = z.object({ report: AdvisorReportSchema });
export type AdvisorReportResponse = z.infer<typeof AdvisorReportResponseSchema>;
