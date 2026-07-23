import { randomUUID } from "node:crypto";
import type { NewsSource, NewsSourceType, ReliabilityTier } from "@comunio/contracts";

export type SourceDefinition = Omit<NewsSource, "id"> & { id?: string };

export const defaultNewsSources: SourceDefinition[] = [
  { name: "Premier League", domain: "premierleague.com", allowedSubdomains: ["www"], sourceType: "official_league", reliabilityTier: "primary", language: "en", active: true, urlRules: ["https-only", "no-credentials"], usageHint: "Nur erlaubte Metadaten und Snippets verarbeiten.", directContentAllowed: false, metadataOnly: true },
  { name: "BBC Sport", domain: "bbc.com", allowedSubdomains: ["www"], sourceType: "established_media", reliabilityTier: "high", language: "en", active: true, urlRules: ["https-only", "no-credentials"], usageHint: null, directContentAllowed: false, metadataOnly: true },
  { name: "Sky Sports", domain: "skysports.com", allowedSubdomains: ["www"], sourceType: "established_media", reliabilityTier: "high", language: "en", active: true, urlRules: ["https-only", "no-credentials"], usageHint: null, directContentAllowed: false, metadataOnly: true }
];

export class NewsSourceRegistry {
  private readonly sources: NewsSource[];
  constructor(definitions: SourceDefinition[] = defaultNewsSources) {
    this.sources = definitions.map((item) => ({ ...item, id: item.id ?? randomUUID() }));
  }
  list(): NewsSource[] { return this.sources.filter((source) => source.active).map((source) => ({ ...source, allowedSubdomains: [...source.allowedSubdomains], urlRules: [...source.urlRules] })); }
  getByDomain(hostname: string): NewsSource | undefined {
    const host = hostname.toLowerCase();
    return this.sources.find((source) => source.active && (host === source.domain || source.allowedSubdomains.some((sub) => host === `${sub}.${source.domain}`)));
  }
  getById(id: string): NewsSource | undefined { return this.sources.find((source) => source.id === id && source.active); }
}

export function sourceTypeLabel(sourceType: NewsSourceType): string { return sourceType; }
export function reliabilityLabel(tier: ReliabilityTier): string { return tier; }
