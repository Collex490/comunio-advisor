import { AppError } from "../errors.js";
import type { NewsQuery, NewsRefreshResponse, PlayerNewsResponse } from "@comunio/contracts";
import type { NewsRepository } from "../repositories/news-repository.js";
import type { PlayerRepository } from "../repositories/repositories.js";
import { buildPlayerIdentity, normalizeArticle } from "../news/normalizer.js";
import { NullNewsProvider, type PlayerNewsProvider } from "../news/provider.js";
import { NewsSourceRegistry } from "../news/source-registry.js";

export class NewsService {
  private readonly activeRefreshes = new Map<string, Promise<NewsRefreshResponse>>();
  private readonly lastRefreshAt = new Map<string, number>();
  constructor(private readonly repository: NewsRepository, private readonly players: PlayerRepository, private readonly registry: NewsSourceRegistry, private readonly provider: PlayerNewsProvider = new NullNewsProvider()) {
    for (const source of registry.list()) repository.upsertSource(source);
  }

  sources() { return { sources: this.registry.list() }; }

  getPlayerNews(playerId: string, query: NewsQuery): PlayerNewsResponse {
    const player = this.players.getById(playerId);
    const identity = buildPlayerIdentity({ id: player.id, name: player.name, club: player.club, position: player.position });
    const articles = this.repository.listArticles(playerId, query);
    const refresh = this.repository.latestRefresh(playerId);
    const freshest = articles.some((article) => article.expiresAt && Date.parse(article.expiresAt) > Date.now());
    const cacheStatus = refresh?.status === "running" ? "refreshing" : refresh?.status === "failed" ? "error" : articles.length === 0 ? "empty" : freshest ? "fresh" : "stale";
    return { player: identity, articles, lastSuccessfulRefresh: refresh?.status === "success" ? refresh.completedAt : null, cacheStatus, dataAvailable: articles.length > 0, providerError: refresh?.status === "failed" ? refresh.errorCode : null };
  }

  refreshPlayer(playerId: string): Promise<NewsRefreshResponse> {
    const existing = this.activeRefreshes.get(playerId); if (existing) return existing;
    const last = this.lastRefreshAt.get(playerId);
    if (last && Date.now() - last < 30_000) throw new AppError(429, "NEWS_RATE_LIMITED", "Für diesen Spieler ist kurzzeitig kein weiterer Refresh erlaubt.");
    this.lastRefreshAt.set(playerId, Date.now());
    const promise = this.runRefresh(playerId).finally(() => this.activeRefreshes.delete(playerId));
    this.activeRefreshes.set(playerId, promise); return promise;
  }

  private async runRefresh(playerId: string): Promise<NewsRefreshResponse> {
    const player = this.players.getById(playerId);
    const identity = buildPlayerIdentity({ id: player.id, name: player.name, club: player.club, position: player.position });
    const refreshId = this.repository.startRefresh(playerId, this.provider.name);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const raw = await this.provider.searchPlayerNews(identity, controller.signal);
      const accepted = [];
      const sourceIds = new Map<string, string>();
      for (const source of this.registry.list()) sourceIds.set(source.domain, this.repository.upsertSource(source).id);
      for (const item of raw.slice(0, 50)) { try { const url = new URL(item.url); const source = this.registry.getByDomain(url.hostname); if (!source) continue; const normalized = normalizeArticle(identity, source, item, this.registry); if (normalized) accepted.push(normalized); } catch { /* rejected result is intentionally not exposed */ } }
      const acceptedCount = this.repository.saveArticles(accepted, sourceIds);
      this.repository.finishRefresh({ id: refreshId, status: "success", queryCount: 1, resultCount: raw.length, acceptedCount, rejectedCount: Math.max(0, raw.length - acceptedCount) });
      return { refreshId, status: "success", queryCount: 1, acceptedCount, completedAt: new Date().toISOString() };
    } catch (error) {
      const code = error instanceof Error && error.name === "AbortError" ? "NEWS_TIMEOUT" : "NEWS_PROVIDER_ERROR";
      this.repository.finishRefresh({ id: refreshId, status: "failed", queryCount: 1, resultCount: 0, acceptedCount: 0, rejectedCount: 0, errorCode: code });
      throw new AppError(code === "NEWS_TIMEOUT" ? 504 : 502, code, "Der News-Provider konnte nicht abgerufen werden.");
    } finally { clearTimeout(timer); }
  }
}
