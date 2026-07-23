import {
  ComunioExchangeMarketResponseSchema,
  ComunioLineupResponseSchema,
  ComunioMatchdayResponseSchema,
  ComunioOffersCurrentResponseSchema,
  ComunioRootResponseSchema,
  ComunioSquadResponseSchema,
  ComunioStandingsResponseSchema,
  ComunioUserStatsResponseSchema,
  type ComunioExchangeMarketResponse,
  type ComunioLineupResponse,
  type ComunioMatchdayResponse,
  type ComunioOffersCurrentResponse,
  type ComunioSquadResponse,
  type ComunioStandingsResponse,
  type ComunioUserStatsResponse
} from "@comunio/contracts";
import { AppError } from "../../errors.js";
import { ComunioHttpClient, type ComunioDataArea } from "./http-client.js";
import type { ComunioConnectionReference } from "./types.js";

export type ReadOnlyRemoteData = {
  squad: ComunioSquadResponse;
  lineup: ComunioLineupResponse;
  market: ComunioExchangeMarketResponse;
  offers: ComunioOffersCurrentResponse;
  root: import("@comunio/contracts").ComunioRootResponse;
  standings: ComunioStandingsResponse;
  stats: ComunioUserStatsResponse;
  matchday: ComunioMatchdayResponse;
};

export type ReadOnlyClientConfig = {
  enabled: boolean;
  communityId: string;
  remoteUserId: string;
};

/**
 * The only remote client in Phase 3A. Every operation is a GET and the
 * login flow is deliberately not guessed; a future verified session provider
 * may populate the in-memory cookie jar without changing this transport.
 */
export class ComunioReadOnlyClient {
  constructor(
    private readonly http: ComunioHttpClient,
    private readonly config: ReadOnlyClientConfig
  ) {}

  async fetchAll(connection: ComunioConnectionReference): Promise<ReadOnlyRemoteData> {
    if (!this.config.enabled) throw new AppError(503, "COMUNIO_READ_ONLY_DISABLED", "Der read-only Comunio-Importer ist noch nicht aktiviert.");
    const communityId = connection.communityId || this.config.communityId;
    const remoteUserId = connection.remoteUserId || this.config.remoteUserId;
    if (!communityId || !remoteUserId) throw new AppError(503, "COMUNIO_ID_NOT_CONFIGURED", "Comunio Community- und User-ID sind nicht konfiguriert.");
    const key = connection.userId;
    const path = (template: string) => template.replace("{communityId}", encodeURIComponent(communityId)).replace("{userId}", encodeURIComponent(remoteUserId));
    const get = <T>(dataArea: ComunioDataArea, endpoint: string, schema: { parse(value: unknown): T }, query: Record<string, string | null | undefined> = {}) =>
      this.http.getJson(key, endpoint, query, (value) => schema.parse(value), dataArea);

    // Intentionally sequential: it is easier to rate-limit, audit and stop
    // this read-only importer than a burst of parallel requests.
    return {
      root: await get("root", "/api/", ComunioRootResponseSchema),
      squad: await get("squad", path("/api/users/{userId}/squad"), ComunioSquadResponseSchema, { communityId }),
      lineup: await get("lineup", path("/api/communities/{communityId}/users/{userId}/lineup"), ComunioLineupResponseSchema, { communityId }),
      market: await get("market", path("/api/communities/{communityId}/users/{userId}/exchangemarket"), ComunioExchangeMarketResponseSchema, { communityId }),
      offers: await get("offers", path("/api/communities/{communityId}/users/{userId}/offers"), ComunioOffersCurrentResponseSchema, { current: null, communityId }),
      standings: await get("standings", path("/api/communities/{communityId}/standings"), ComunioStandingsResponseSchema, { period: "total", wpe: "true", communityId }),
      stats: await get("stats", "/api/portlets/users/stats", ComunioUserStatsResponseSchema, { userId: remoteUserId }),
      matchday: await get("matchday", "/api/matchdays/current", ComunioMatchdayResponseSchema, { forContent: "standing" })
    };
  }

  async fetchPlayerDetail(connection: ComunioConnectionReference, playerId: string): Promise<unknown> {
    if (!this.config.enabled) throw new AppError(503, "COMUNIO_READ_ONLY_DISABLED", "Der read-only Comunio-Importer ist noch nicht aktiviert.");
    const communityId = connection.communityId || this.config.communityId;
    const remoteUserId = connection.remoteUserId || this.config.remoteUserId;
    if (!communityId || !remoteUserId) throw new AppError(503, "COMUNIO_ID_NOT_CONFIGURED", "Comunio Community- und User-ID sind nicht konfiguriert.");
    return this.http.getJson(connection.userId, `/api/communities/${encodeURIComponent(communityId)}/users/${encodeURIComponent(remoteUserId)}/players/${encodeURIComponent(playerId)}`, {}, (value) => value);
  }
}
