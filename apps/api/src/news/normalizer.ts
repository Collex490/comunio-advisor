import { createHash, randomUUID } from "node:crypto";
import type { ConfirmationLevel, NewsSource, PlayerNewsArticle, PlayerSearchIdentity, RelevanceTag } from "@comunio/contracts";
import { canonicalizeNewsUrl } from "./url-security.js";
import { NewsSourceRegistry } from "./source-registry.js";

export type ProviderArticle = { title: string; url: string; snippet?: string | null; publishedAt?: string | null; author?: string | null; imageUrl?: string | null; externalId?: string | null; language?: string | null };
export function normalizeSearchText(value: string): string { return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }

export function buildPlayerIdentity(player: { id: string; name: string; club?: string | null; position?: string | null }, competition = "Premier League"): PlayerSearchIdentity {
  return { playerId: player.id, fullName: player.name, normalizedName: normalizeSearchText(player.name), clubName: player.club ?? null, normalizedClubName: player.club ? normalizeSearchText(player.club) : null, position: player.position ?? null, competition, aliases: [] };
}

export function relevance(identity: PlayerSearchIdentity, article: ProviderArticle): { score: number; tags: RelevanceTag[]; accepted: boolean } {
  const text = normalizeSearchText(`${article.title} ${article.snippet ?? ""}`);
  const nameMatch = text.includes(identity.normalizedName);
  const clubMatch = Boolean(identity.normalizedClubName && text.includes(identity.normalizedClubName));
  const footballMatch = /football|premier league|injury|training|transfer|suspension|lineup|squad|manager/.test(text);
  const tags: RelevanceTag[] = [];
  const patterns: Array<[RelevanceTag, RegExp]> = [["injury", /injur|injured|fitness/], ["illness", /illness|ill|sick/], ["suspension", /suspend|ban/], ["training", /train/], ["return", /return|comeback/], ["lineup", /lineup|starting xi|bench/], ["transfer", /transfer|sign|move/], ["contract", /contract|deal/], ["manager_comment", /manager|coach|boss/], ["performance", /score|goal|assist|performance/]];
  for (const [tag, pattern] of patterns) if (pattern.test(text)) tags.push(tag);
  if (!tags.length) tags.push("general");
  return { score: (nameMatch ? 60 : 0) + (clubMatch ? 20 : 0) + (footballMatch ? 20 : 0), tags, accepted: nameMatch && footballMatch };
}

export function classifyConfirmation(source: NewsSource, title: string): ConfirmationLevel {
  const text = normalizeSearchText(title);
  if (/rumour|rumor|could|may|likely|interest/.test(text)) return "rumor";
  if (source.reliabilityTier === "primary" && /announce|confirm|official|signs|appointed/.test(text)) return "confirmed";
  if (source.reliabilityTier === "high" || source.reliabilityTier === "medium") return "reported";
  return "unclear";
}

export function normalizeArticle(identity: PlayerSearchIdentity, source: NewsSource, item: ProviderArticle, registry: NewsSourceRegistry, now = new Date().toISOString()): PlayerNewsArticle | null {
  const url = canonicalizeNewsUrl(item.url, registry);
  const result = relevance(identity, item);
  if (!result.accepted) return null;
  const fingerprint = createHash("sha256").update(`${normalizeSearchText(item.title)}|${source.domain}`).digest("hex");
  const publishedAt = item.publishedAt && !Number.isNaN(Date.parse(item.publishedAt)) ? new Date(item.publishedAt).toISOString() : null;
  const imageUrl = item.imageUrl ? canonicalizeNewsUrl(item.imageUrl, registry) : null;
  return { id: randomUUID(), playerId: identity.playerId, playerName: identity.fullName, title: item.title.trim().slice(0, 300), summarySnippet: item.snippet?.trim().slice(0, 500) ?? null, sourceName: source.name, sourceDomain: source.domain, sourceType: source.sourceType, articleUrl: url, publishedAt, discoveredAt: now, language: item.language ?? source.language, author: item.author ?? null, imageUrl, externalId: item.externalId ?? null, contentFingerprint: fingerprint, reliabilityTier: source.reliabilityTier, confirmationLevel: classifyConfirmation(source, item.title), relevanceTags: result.tags, status: "active", fetchedAt: now, expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString() };
}
