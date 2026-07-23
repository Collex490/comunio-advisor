import {
  ComunioExchangeMarketResponseSchema,
  ComunioLineupResponseSchema,
  ComunioMatchdayResponseSchema,
  ComunioOffersCurrentResponseSchema,
  ComunioRootResponseSchema,
  ComunioSquadResponseSchema,
  ComunioStandingsResponseSchema,
  ComunioUserStatsResponseSchema,
  normalizeComunioPosition,
  type ComunioExchangeMarketResponse,
  type ComunioLineupResponse,
  type ComunioMatchdayResponse,
  type ComunioOffersCurrentResponse,
  type ComunioRootResponse,
  type ComunioSquadResponse,
  type ComunioStandingsResponse,
  type ComunioUserStatsResponse,
  type ComunioCanonicalPosition
} from "@comunio/contracts";

export type NormalizedPlayer = {
  /** Legacy API id during the migration: still the Comunio remote player id. */
  id: string;
  playerUuid?: string;
  remotePlayerId?: string;
  name: string;
  clubId: string | null;
  clubName: string | null;
  position: ComunioCanonicalPosition;
  marketValue: number | null;
  recommendedPrice: number | null;
  points: number | null;
  lastPoints: number | null;
  averagePoints: number | null;
  matchdayPoints: number | null;
  livePoints: number | null;
  status: string | null;
  statusInfo: string | null;
  linedUp: boolean | null;
  watched: boolean | null;
  onMarket: boolean | null;
  substitute: boolean | null;
  matchStatus: string | null;
};

export type NormalizedSyncData = {
  root: { budget: number | null; teamValue: number | null; teamCount: number | null; teamCountLinedup: number | null };
  squad: { tactic: unknown; players: NormalizedPlayer[] };
  lineup: { tactic: unknown; players: NormalizedPlayer[] };
  market: { observedAt: string | null; nextTransfersAt: string | null; remaining: number | null; players: NormalizedPlayer[] };
  offers: { credit: number | null; items: unknown[] };
  standings: { items: Array<{ remoteUserId: string; displayName: string | null; position: number | null; totalPoints: number | null; lastPoints: number | null; livePoints: number | null; teamValue: number | null; blocked: boolean | null; negativeBudget: boolean | null }> };
  stats: { points: number | null; position: number | null; trend: number | null };
  matchday: { id: string | null; matchdayKey: string | null; season: unknown; started: boolean | null; finished: boolean | null; matches: Array<{ id: string; homeId: string | null; homeName: string | null; homeGoals: number | null; guestId: string | null; guestName: string | null; guestGoals: number | null; kickoff: string | null; started: boolean | null; matchReportPresent: boolean | null }> };
};

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "" || value === "-") return null;
  const text = String(value).trim();
  const normalized = text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : /^[-+]?\d{1,3}(?:\.\d{3})+$/.test(text) ? text.replace(/\./g, "") : text;
  const number = typeof value === "number" ? value : Number(normalized);
  return Number.isFinite(number) ? number : null;
}

function booleanOrNull(value: unknown): boolean | null {
  if (value === true || value === "true" || value === 1 || value === "1") return true;
  if (value === false || value === "false" || value === 0 || value === "0") return false;
  return null;
}

function stringOrNull(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

const financialFieldPattern = /(?:credit|balance|budget|money|cash|account|total|value|assets?|wealth|offers?|bids?|debt|reserved|available)/i;

function diagnosticValue(value: unknown): unknown {
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return `[array:${value.length}]`;
  if (typeof value === "object") return "[object]";
  return typeof value;
}

function player(input: Record<string, unknown>, fallbackPosition?: unknown): NormalizedPlayer {
  const club = input.club;
  const clubRecord = club && typeof club === "object" ? club as Record<string, unknown> : undefined;
  const directPosition = normalizeComunioPosition(input.position ?? input.pos ?? input.type);
  return {
    id: String(input.id),
    name: String(input.name ?? ""),
    clubId: stringOrNull(clubRecord?.id),
    clubName: stringOrNull(clubRecord?.name ?? (typeof club === "string" ? club : null)),
    position: directPosition === "unknown" ? normalizeComunioPosition(fallbackPosition) : directPosition,
    marketValue: numberOrNull(input.marketValue ?? input.quotedprice ?? input.quotedPrice),
    recommendedPrice: numberOrNull(input.recommendedprice ?? input.recommendedPrice),
    points: numberOrNull(input.points),
    lastPoints: numberOrNull(input.lastPoints),
    averagePoints: numberOrNull(input.averagePoints),
    matchdayPoints: numberOrNull(input.matchdayPoints),
    livePoints: numberOrNull(input.livePoints),
    status: stringOrNull(input.status),
    statusInfo: stringOrNull(input.statusInfo),
    linedUp: booleanOrNull(input.linedup),
    watched: booleanOrNull(input.watched),
    onMarket: booleanOrNull(input.onMarket),
    substitute: booleanOrNull(input.substitute),
    matchStatus: stringOrNull(input.matchStatus)
  };
}

export class ComunioResponseNormalizer {
  private readonly reportedUnknownPositions = new Set<string>();

  constructor(private readonly nodeEnv: "development" | "test" | "production" = "production") {}

  private diagnoseUnknownPosition(value: unknown, dataArea: "squad" | "lineup" | "market"): void {
    if (this.nodeEnv === "production" || value === undefined || value === null || normalizeComunioPosition(value) !== "unknown") return;
    const receivedType = Array.isArray(value) ? "array" : typeof value;
    const numericCode = typeof value === "number" && Number.isFinite(value) ? value : undefined;
    const signature = `${dataArea}:${receivedType}:${numericCode ?? "unknown"}`;
    if (this.reportedUnknownPositions.has(signature)) return;
    this.reportedUnknownPositions.add(signature);
    console.warn("Comunio position diagnostic", {
      dataArea,
      receivedType,
      ...(numericCode === undefined ? {} : { numericCode })
    });
  }

  normalizeSquad(raw: unknown) {
    if (raw && typeof raw === "object" && Array.isArray((raw as { items?: unknown }).items)) {
      for (const item of (raw as { items: unknown[] }).items) {
        if (item && typeof item === "object") {
          const record = item as Record<string, unknown>;
          this.diagnoseUnknownPosition(record.position ?? record.pos ?? record.type, "squad");
        }
      }
    }
    const response: ComunioSquadResponse = ComunioSquadResponseSchema.parse(raw);
    return { tactic: response.tactic ?? null, players: response.items.map((item) => player(item as Record<string, unknown>)) };
  }

  normalizeLineup(raw: unknown) {
    if (raw && typeof raw === "object") {
      const rawLineup = (raw as { items?: { lineup?: unknown } }).items?.lineup;
      if (rawLineup && typeof rawLineup === "object") {
        for (const item of Object.values(rawLineup)) {
          if (item && typeof item === "object") {
            const record = item as Record<string, unknown>;
            this.diagnoseUnknownPosition(record.position ?? record.pos ?? record.type, "lineup");
          }
        }
      }
    }
    const response: ComunioLineupResponse = ComunioLineupResponseSchema.parse(raw);
    const lineup = response.items?.lineup ?? {};
    return { tactic: response.tactic ?? null, players: Object.entries(lineup).map(([slot, item]) => player(item as Record<string, unknown>, slot)) };
  }

  normalizeMarket(raw: unknown) {
    if (raw && typeof raw === "object" && Array.isArray((raw as { items?: unknown }).items)) {
      for (const item of (raw as { items: unknown[] }).items) {
        if (!item || typeof item !== "object") continue;
        const record = item as { player?: unknown; _embedded?: { player?: unknown } };
        const candidate = record._embedded?.player ?? record.player;
        if (candidate && typeof candidate === "object") {
          const playerRecord = candidate as Record<string, unknown>;
          this.diagnoseUnknownPosition(playerRecord.position ?? playerRecord.pos ?? playerRecord.type, "market");
        }
      }
    }
    const response: ComunioExchangeMarketResponse = ComunioExchangeMarketResponseSchema.parse(raw);
    const players = response.items.flatMap((item) => {
      const candidate = item._embedded?.player ?? item.player;
      return candidate ? [player(candidate as Record<string, unknown>)] : [];
    });
    return { observedAt: response.date ?? null, nextTransfersAt: response.nextTransfersDateTime ?? null, remaining: numberOrNull(response.remaining), players };
  }

  normalizeOffers(raw: unknown) {
    this.diagnoseFinancialFields(raw);
    const response: ComunioOffersCurrentResponse = ComunioOffersCurrentResponseSchema.parse(raw);
    return { credit: numberOrNull(response.credit), items: response.items };
  }

  normalizeRoot(raw: unknown) {
    const response: ComunioRootResponse = ComunioRootResponseSchema.parse(raw);
    return {
      budget: numberOrNull(response.user.budget),
      teamValue: numberOrNull(response.user.teamValue),
      teamCount: numberOrNull(response.user.teamCount),
      teamCountLinedup: numberOrNull(response.user.teamCountLinedup)
    };
  }

  private diagnoseFinancialFields(raw: unknown): void {
    if (this.nodeEnv !== "development" || raw === null || typeof raw !== "object") return;
    const findings: Array<{ path: string; field: string; type: string; originalValue: unknown; normalizedValue: number | null }> = [];
    const visit = (value: unknown, path: string, depth: number): void => {
      if (depth > 8 || value === null || typeof value !== "object") return;
      for (const [field, child] of Object.entries(value as Record<string, unknown>)) {
        const childPath = `${path}.${field}`;
        if (financialFieldPattern.test(field)) findings.push({ path: childPath, field, type: Array.isArray(child) ? "array" : child === null ? "null" : typeof child, originalValue: diagnosticValue(child), normalizedValue: numberOrNull(child) });
        if (child !== null && typeof child === "object") visit(child, childPath, depth + 1);
      }
    };
    visit(raw, "$", 0);
    if (findings.length > 0) console.info("Comunio financial response diagnostic", { fields: findings });
  }

  normalizeStandings(raw: unknown) {
    const response: ComunioStandingsResponse = ComunioStandingsResponseSchema.parse(raw);
    return { items: response.items.map((item) => {
      const embedded = item._embedded;
      const user = embedded?.user;
      const team = embedded?.teamInfo;
      return {
        remoteUserId: String(user?.id ?? item.id ?? "unknown"),
        displayName: stringOrNull(user?.name),
        position: numberOrNull(user?.position),
        totalPoints: numberOrNull(item.totalPoints),
        lastPoints: numberOrNull(item.lastPoints),
        livePoints: numberOrNull(item.livePoints),
        teamValue: numberOrNull(team?.teamValue),
        blocked: booleanOrNull(user?.blocked),
        negativeBudget: booleanOrNull(user?.negativeBudget)
      };
    }) };
  }

  normalizeStats(raw: unknown) {
    const response: ComunioUserStatsResponse = ComunioUserStatsResponseSchema.parse(raw);
    return { points: numberOrNull(response.points), position: numberOrNull(response.position), trend: numberOrNull(response.trend) };
  }

  normalizeMatchday(raw: unknown) {
    const response: ComunioMatchdayResponse = ComunioMatchdayResponseSchema.parse(raw);
    return {
      id: response.id ?? null,
      matchdayKey: response.matchdayKey ?? null,
      season: response.season ?? null,
      started: booleanOrNull(response.started),
      finished: booleanOrNull(response.finished),
      matches: response.items.map((match) => ({
        id: String(match.id), homeId: stringOrNull(match.home?.id), homeName: stringOrNull(match.home?.name), homeGoals: numberOrNull(match.home?.goals),
        guestId: stringOrNull(match.guest?.id), guestName: stringOrNull(match.guest?.name), guestGoals: numberOrNull(match.guest?.goals),
        kickoff: match.kickoff ?? null, started: booleanOrNull(match.started), matchReportPresent: booleanOrNull(match.matchReportPresent)
      }))
    };
  }
}
