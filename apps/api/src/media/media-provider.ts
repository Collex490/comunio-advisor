import type { ClubMedia, MediaCatalogResponse, PlayerMedia } from "@comunio/contracts";

export interface MediaProvider {
  resolvePlayerMedia(playerId: string): PlayerMedia;
  resolveClubMedia(clubKey: string): ClubMedia;
  catalog(): MediaCatalogResponse;
}

export type StaticMediaConfiguration = {
  players: PlayerMedia[];
  clubs: ClubMedia[];
  allowedDomains: string[];
};

export function validateMediaUrl(value: string | null, allowedDomains: ReadonlySet<string>): "valid" | "invalid" | "blocked" {
  if (value === null) return "invalid";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return "invalid";
    return allowedDomains.has(url.hostname.toLowerCase()) ? "valid" : "blocked";
  } catch {
    return "invalid";
  }
}

function missingPlayer(playerId: string): PlayerMedia {
  return { playerId, imageUrl: null, thumbnailUrl: null, source: "none", attribution: null, license: null, fetchedAt: null, status: "missing" };
}

function missingClub(clubKey: string): ClubMedia {
  return { clubKey, logoUrl: null, source: "none", attribution: null, license: null, primaryColor: null, secondaryColor: null, fetchedAt: null, status: "missing" };
}

export class StaticMediaProvider implements MediaProvider {
  private readonly playerCache = new Map<string, PlayerMedia>();
  private readonly clubCache = new Map<string, ClubMedia>();
  private readonly allowedDomains: Set<string>;

  constructor(configuration: StaticMediaConfiguration) {
    this.allowedDomains = new Set(configuration.allowedDomains.map((domain) => domain.trim().toLowerCase()).filter(Boolean));
    for (const item of configuration.players) this.playerCache.set(item.playerId, this.sanitizePlayer(item));
    for (const item of configuration.clubs) this.clubCache.set(item.clubKey, this.sanitizeClub(item));
  }

  resolvePlayerMedia(playerId: string): PlayerMedia {
    const cached = this.playerCache.get(playerId);
    if (cached) return cached;
    const missing = missingPlayer(playerId);
    this.playerCache.set(playerId, missing);
    return missing;
  }

  resolveClubMedia(clubKey: string): ClubMedia {
    const cached = this.clubCache.get(clubKey);
    if (cached) return cached;
    const missing = missingClub(clubKey);
    this.clubCache.set(clubKey, missing);
    return missing;
  }

  catalog(): MediaCatalogResponse {
    return {
      players: [...this.playerCache.values()].filter(({ status }) => status !== "missing"),
      clubs: [...this.clubCache.values()].filter(({ status }) => status !== "missing"),
      allowedDomains: [...this.allowedDomains].sort()
    };
  }

  private sanitizePlayer(item: PlayerMedia): PlayerMedia {
    const candidates = [item.imageUrl, item.thumbnailUrl].filter((value): value is string => value !== null);
    if (candidates.length === 0) return { ...item, imageUrl: null, thumbnailUrl: null, status: "missing" };
    const results = candidates.map((value) => validateMediaUrl(value, this.allowedDomains));
    const status = results.includes("blocked") ? "blocked" : results.includes("invalid") ? "invalid" : "available";
    return status === "available" ? { ...item, status } : { ...item, imageUrl: null, thumbnailUrl: null, status };
  }

  private sanitizeClub(item: ClubMedia): ClubMedia {
    if (item.logoUrl === null) return { ...item, status: "missing" };
    const result = validateMediaUrl(item.logoUrl, this.allowedDomains);
    return result === "valid" ? { ...item, status: "available" } : { ...item, logoUrl: null, status: result };
  }
}

export class NullMediaProvider extends StaticMediaProvider {
  constructor() {
    super({ players: [], clubs: [], allowedDomains: [] });
  }
}
