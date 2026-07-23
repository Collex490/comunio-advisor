import { z } from "zod";

/** Remote Comunio payloads are deliberately permissive: the service must
 * tolerate additive fields and the minor type inconsistencies observed in
 * different endpoints (for example numeric strings and "-"). */
export const ComunioRemoteIdSchema = z.preprocess(
  (value) => (typeof value === "number" ? String(value) : value),
  z.string().min(1)
);

export const ComunioRemoteNumberSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined || value === "" || value === "-") return null;
    if (typeof value === "string") {
      const trimmed = value.trim();
      const normalized = trimmed.includes(",")
        ? trimmed.replace(/\./g, "").replace(",", ".")
        : /^[-+]?\d{1,3}(?:\.\d{3})+$/.test(trimmed)
          ? trimmed.replace(/\./g, "")
          : trimmed;
      const parsed = Number(normalized);
      return Number.isFinite(parsed) ? parsed : value;
    }
    return value;
  },
  z.number().nullable().optional()
);

export const ComunioRemoteBooleanSchema = z.preprocess(
  (value) => {
    if (value === "true") return true;
    if (value === "false") return false;
    if (value === 1) return true;
    if (value === 0) return false;
    if (value === "" || value === null || value === undefined) return null;
    return value;
  },
  z.boolean().nullable().optional()
);

export const ComunioRemoteDateSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined || value === "") return null;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === "string") {
      const parsed = new Date(value);
      return Number.isNaN(parsed.valueOf()) ? value : parsed.toISOString();
    }
    return value;
  },
  z.string().datetime().nullable().optional()
);

export const ComunioCanonicalPositionSchema = z.enum(["goalkeeper", "defender", "midfielder", "forward", "unknown"]);
export type ComunioCanonicalPosition = z.infer<typeof ComunioCanonicalPositionSchema>;

export function normalizeComunioPosition(value: unknown): ComunioCanonicalPosition {
  if (typeof value !== "string") return "unknown";
  const normalized = value.trim().toLowerCase();
  if (["tor", "torwart", "gk", "goalkeeper", "keeper", "goalie"].includes(normalized)) return "goalkeeper";
  if (["abw", "abwehr", "def", "defender", "defence", "defense"].includes(normalized)) return "defender";
  if (["mf", "mid", "midfield", "midfielder", "mittelfeld"].includes(normalized)) return "midfielder";
  if (["st", "sturm", "fw", "fwd", "forward", "striker", "angreifer"].includes(normalized)) return "forward";
  return "unknown";
}

export const ComunioPositionSchema = z.preprocess(normalizeComunioPosition, ComunioCanonicalPositionSchema);

const ComunioLinksSchema = z.record(z.string(), z.unknown()).optional();
const ComunioClubSchema = z.object({
  id: ComunioRemoteIdSchema.optional(),
  name: z.string().optional()
}).passthrough().optional();

const ComunioPlayerBaseSchema = z.object({
  id: ComunioRemoteIdSchema,
  name: z.string().optional(),
  club: z.union([ComunioClubSchema, z.string()]).optional(),
  points: ComunioRemoteNumberSchema,
  lastPoints: ComunioRemoteNumberSchema,
  averagePoints: ComunioRemoteNumberSchema,
  matchdayPoints: ComunioRemoteNumberSchema,
  livePoints: ComunioRemoteNumberSchema,
  status: z.string().nullable().optional(),
  statusInfo: z.string().nullable().optional(),
  position: ComunioPositionSchema.optional(),
  pos: ComunioPositionSchema.optional(),
  type: ComunioPositionSchema.optional(),
  quotedprice: ComunioRemoteNumberSchema,
  quotedPrice: ComunioRemoteNumberSchema,
  recommendedprice: ComunioRemoteNumberSchema,
  recommendedPrice: ComunioRemoteNumberSchema,
  marketValue: ComunioRemoteNumberSchema,
  linedup: ComunioRemoteBooleanSchema,
  withinSquad: ComunioRemoteBooleanSchema,
  watched: ComunioRemoteBooleanSchema,
  matchStatus: z.string().nullable().optional(),
  isExchangeable: ComunioRemoteBooleanSchema,
  substitute: ComunioRemoteBooleanSchema,
  onMarket: ComunioRemoteBooleanSchema,
  purchaseInfo: z.unknown().optional(),
  nextMatch: z.unknown().optional(),
  owner: z.unknown().optional(),
  nextSeason: z.unknown().optional(),
  purchasePrice: ComunioRemoteNumberSchema,
  trend: ComunioRemoteNumberSchema,
  _links: ComunioLinksSchema
}).passthrough();

export const ComunioSquadPlayerSchema = ComunioPlayerBaseSchema;
export type ComunioSquadPlayer = z.infer<typeof ComunioSquadPlayerSchema>;

export const ComunioSquadResponseSchema = z.object({
  items: z.array(ComunioSquadPlayerSchema).default([]),
  tactic: z.unknown().optional(),
  _links: ComunioLinksSchema
}).passthrough();
export type ComunioSquadResponse = z.infer<typeof ComunioSquadResponseSchema>;

export const ComunioLineupPlayerSchema = ComunioPlayerBaseSchema;
export type ComunioLineupPlayer = z.infer<typeof ComunioLineupPlayerSchema>;
export const ComunioLineupResponseSchema = z.object({
  tactic: z.unknown().optional(),
  items: z.object({ lineup: z.record(z.string(), ComunioLineupPlayerSchema).optional() }).passthrough().optional(),
  _links: ComunioLinksSchema
}).passthrough();
export type ComunioLineupResponse = z.infer<typeof ComunioLineupResponseSchema>;

export const ComunioExchangeMarketPlayerSchema = ComunioPlayerBaseSchema;
export type ComunioExchangeMarketPlayer = z.infer<typeof ComunioExchangeMarketPlayerSchema>;
export const ComunioExchangeMarketItemSchema = z.object({
  _embedded: z.object({
    player: ComunioExchangeMarketPlayerSchema.optional(),
    owner: z.unknown().optional()
  }).passthrough().optional(),
  player: ComunioExchangeMarketPlayerSchema.optional(),
  date: ComunioRemoteDateSchema,
  remaining: ComunioRemoteNumberSchema,
  watched: ComunioRemoteBooleanSchema,
  _links: ComunioLinksSchema
}).passthrough();
export type ComunioExchangeMarketItem = z.infer<typeof ComunioExchangeMarketItemSchema>;
export const ComunioExchangeMarketResponseSchema = z.object({
  items: z.array(ComunioExchangeMarketItemSchema).default([]),
  date: ComunioRemoteDateSchema,
  remaining: ComunioRemoteNumberSchema,
  watched: ComunioRemoteBooleanSchema,
  nextTransfersDateTime: ComunioRemoteDateSchema,
  dailyTransfersProcessed: ComunioRemoteBooleanSchema,
  _links: ComunioLinksSchema
}).passthrough();
export type ComunioExchangeMarketResponse = z.infer<typeof ComunioExchangeMarketResponseSchema>;

export const ComunioOffersCurrentResponseSchema = z.object({
  credit: ComunioRemoteNumberSchema,
  items: z.array(z.unknown()).default([]),
  hasMore: ComunioRemoteBooleanSchema,
  _links: ComunioLinksSchema
}).passthrough();
export type ComunioOffersCurrentResponse = z.infer<typeof ComunioOffersCurrentResponseSchema>;

export const ComunioRootUserSchema = z.object({
  budget: ComunioRemoteNumberSchema,
  teamValue: ComunioRemoteNumberSchema,
  teamCount: ComunioRemoteNumberSchema,
  teamCountLinedup: ComunioRemoteNumberSchema
}).passthrough();
export const ComunioRootResponseSchema = z.object({ user: ComunioRootUserSchema }).passthrough();
export type ComunioRootResponse = z.infer<typeof ComunioRootResponseSchema>;

export const ComunioStandingItemSchema = z.object({
  id: ComunioRemoteIdSchema.optional(),
  totalPoints: ComunioRemoteNumberSchema,
  lastPoints: ComunioRemoteNumberSchema,
  totalPerennialPoints: ComunioRemoteNumberSchema,
  livePoints: ComunioRemoteNumberSchema,
  playersPossiblyScoredAmount: ComunioRemoteNumberSchema,
  _embedded: z.object({
    user: z.object({ id: ComunioRemoteIdSchema.optional(), name: z.string().optional(), blocked: ComunioRemoteBooleanSchema, negativeBudget: ComunioRemoteBooleanSchema, position: ComunioRemoteNumberSchema }).passthrough().optional(),
    teamInfo: z.object({ teamValue: ComunioRemoteNumberSchema, tactic: z.unknown().optional(), badges: z.unknown().optional(), _links: ComunioLinksSchema }).passthrough().optional()
  }).passthrough().optional(),
  _links: ComunioLinksSchema
}).passthrough();
export type ComunioStandingItem = z.infer<typeof ComunioStandingItemSchema>;
export const ComunioStandingsResponseSchema = z.object({
  id: ComunioRemoteIdSchema.optional(),
  items: z.array(ComunioStandingItemSchema),
  restartItems: z.array(z.unknown()).nullable().optional(),
  historicalItems: z.array(z.unknown()).nullable().optional(),
  secondHalfStarted: ComunioRemoteBooleanSchema,
  _links: ComunioLinksSchema
}).passthrough();
export type ComunioStandingsResponse = z.infer<typeof ComunioStandingsResponseSchema>;

export const ComunioUserStatsResponseSchema = z.object({
  points: ComunioRemoteNumberSchema,
  position: ComunioRemoteNumberSchema,
  trend: ComunioRemoteNumberSchema
}).passthrough();
export type ComunioUserStatsResponse = z.infer<typeof ComunioUserStatsResponseSchema>;

export const ComunioMatchdayMatchSchema = z.object({
  id: ComunioRemoteIdSchema,
  home: z.object({ id: ComunioRemoteIdSchema.optional(), name: z.string().optional(), short: z.string().optional(), goals: ComunioRemoteNumberSchema }).passthrough().optional(),
  guest: z.object({ id: ComunioRemoteIdSchema.optional(), name: z.string().optional(), short: z.string().optional(), goals: ComunioRemoteNumberSchema }).passthrough().optional(),
  kickoff: ComunioRemoteDateSchema,
  started: ComunioRemoteBooleanSchema,
  matchReportPresent: ComunioRemoteBooleanSchema,
  odds: z.unknown().optional(),
  predictionTrendData: z.unknown().optional(),
  _links: ComunioLinksSchema
}).passthrough();
export type ComunioMatchdayMatch = z.infer<typeof ComunioMatchdayMatchSchema>;
export const ComunioMatchdayResponseSchema = z.object({
  id: ComunioRemoteIdSchema.optional(),
  matchdayKey: ComunioRemoteIdSchema.nullable().optional(),
  items: z.array(ComunioMatchdayMatchSchema),
  eventInfo: z.unknown().optional(),
  started: ComunioRemoteBooleanSchema,
  finished: ComunioRemoteBooleanSchema,
  type: z.string().nullable().optional(),
  season: z.unknown().optional(),
  _links: ComunioLinksSchema
}).passthrough();
export type ComunioMatchdayResponse = z.infer<typeof ComunioMatchdayResponseSchema>;
