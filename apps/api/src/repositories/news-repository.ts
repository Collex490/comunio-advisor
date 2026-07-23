import { randomUUID } from "node:crypto";
import type { ArticleStatus, NewsQuery, NewsSource, PlayerNewsArticle } from "@comunio/contracts";
import type { SqliteDatabase } from "../database/database.js";
import type { SourceDefinition } from "../news/source-registry.js";

export class NewsRepository {
  constructor(private readonly db: SqliteDatabase) {}

  upsertSource(source: SourceDefinition): NewsSource {
    const now = new Date().toISOString();
    const existing = this.db.prepare("SELECT id FROM news_sources WHERE domain = ?").get(source.domain) as { id: string } | undefined;
    const id = existing?.id ?? source.id ?? randomUUID();
    this.db.prepare(`INSERT INTO news_sources(id,name,domain,source_type,reliability_tier,language,active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,COALESCE((SELECT created_at FROM news_sources WHERE id = ?),?),?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,source_type=excluded.source_type,reliability_tier=excluded.reliability_tier,language=excluded.language,active=excluded.active,updated_at=excluded.updated_at`).run(id, source.name, source.domain, source.sourceType, source.reliabilityTier, source.language, source.active ? 1 : 0, id, now, now);
    return { ...source, id } as NewsSource;
  }

  listSources(): NewsSource[] { return this.db.prepare("SELECT id,name,domain,source_type AS sourceType,reliability_tier AS reliabilityTier,language,active FROM news_sources WHERE active = 1 ORDER BY reliability_tier, name").all().map((row) => { const value = row as Record<string, unknown>; return { id: value.id as string, name: value.name as string, domain: value.domain as string, allowedSubdomains: [], sourceType: value.sourceType as NewsSource["sourceType"], reliabilityTier: value.reliabilityTier as NewsSource["reliabilityTier"], language: value.language as string | null, active: Boolean(value.active), urlRules: ["https-only", "no-credentials"], usageHint: null, directContentAllowed: false, metadataOnly: true }; }); }

  startRefresh(playerId: string, provider: string): string { const id = randomUUID(); this.db.prepare("INSERT INTO player_news_refreshes(id,player_id,started_at,status,provider) VALUES(?,?,?,'running',?)").run(id, playerId, new Date().toISOString(), provider); return id; }
  finishRefresh(input: { id: string; status: string; queryCount: number; resultCount: number; acceptedCount: number; rejectedCount: number; errorCode?: string | null }): void { this.db.prepare("UPDATE player_news_refreshes SET completed_at=?,status=?,query_count=?,result_count=?,accepted_count=?,rejected_count=?,error_code=? WHERE id=?").run(new Date().toISOString(), input.status, input.queryCount, input.resultCount, input.acceptedCount, input.rejectedCount, input.errorCode ?? null, input.id); }

  saveArticles(articles: PlayerNewsArticle[], sourceIds: Map<string, string>): number {
    const insert = this.db.prepare(`INSERT INTO player_news_articles(id,player_id,player_name,title,snippet,source_id,source_domain,article_url,canonical_url,external_id,published_at,discovered_at,author,language,image_url,content_fingerprint,confirmation_level,status,fetched_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(player_id,canonical_url) DO UPDATE SET title=excluded.title,snippet=excluded.snippet,published_at=excluded.published_at,fetched_at=excluded.fetched_at,expires_at=excluded.expires_at,status='active'`);
    const tagInsert = this.db.prepare("INSERT OR IGNORE INTO player_news_tags(article_id,tag) VALUES(?,?)");
    let accepted = 0;
    const transaction = this.db.transaction(() => { for (const article of articles) { const sourceId = sourceIds.get(article.sourceDomain); if (!sourceId) continue; try { insert.run(article.id, article.playerId, article.playerName, article.title, article.summarySnippet, sourceId, article.sourceDomain, article.articleUrl, article.articleUrl, article.externalId, article.publishedAt, article.discoveredAt, article.author, article.language, article.imageUrl, article.contentFingerprint, article.confirmationLevel, article.status, article.fetchedAt, article.expiresAt); const row = this.db.prepare("SELECT id FROM player_news_articles WHERE player_id=? AND canonical_url=?").get(article.playerId, article.articleUrl) as { id: string }; for (const tag of article.relevanceTags) tagInsert.run(row.id, tag); accepted += 1; } catch { /* duplicate fingerprint or malformed source is rejected, not exposed */ } } });
    transaction(); return accepted;
  }

  listArticles(playerId: string, query: NewsQuery): PlayerNewsArticle[] {
    const clauses = ["a.player_id = ?", "a.status IN ('active','stale')"]; const params: unknown[] = [playerId];
    if (!query.includeStale) clauses.push("a.status = 'active'");
    if (query.from) { clauses.push("COALESCE(a.published_at,a.discovered_at) >= ?"); params.push(query.from); }
    if (query.to) { clauses.push("COALESCE(a.published_at,a.discovered_at) <= ?"); params.push(query.to); }
    if (query.sourceType) { clauses.push("s.source_type = ?"); params.push(query.sourceType); }
    if (query.confirmationLevel) { clauses.push("a.confirmation_level = ?"); params.push(query.confirmationLevel); }
    if (query.tag) { clauses.push("EXISTS (SELECT 1 FROM player_news_tags filter_tag WHERE filter_tag.article_id = a.id AND filter_tag.tag = ?)"); params.push(query.tag); }
    params.push(query.limit);
    const rows = this.db.prepare(`SELECT a.*,s.name AS sourceName,s.source_type AS sourceType,s.reliability_tier AS reliabilityTier,s.domain AS sourceDomain FROM player_news_articles a JOIN news_sources s ON s.id=a.source_id WHERE ${clauses.join(" AND ")} ORDER BY CASE a.confirmation_level WHEN 'confirmed' THEN 0 WHEN 'reported' THEN 1 WHEN 'rumor' THEN 2 ELSE 3 END, COALESCE(a.published_at,a.discovered_at) DESC LIMIT ?`).all(...params) as Array<Record<string, unknown>>;
    return rows.map((row) => this.toArticle(row));
  }

  latestRefresh(playerId: string) { return this.db.prepare("SELECT id,completed_at AS completedAt,status,error_code AS errorCode FROM player_news_refreshes WHERE player_id=? ORDER BY started_at DESC LIMIT 1").get(playerId) as { id: string; completedAt: string | null; status: string; errorCode: string | null } | undefined; }
  private toArticle(row: Record<string, unknown>): PlayerNewsArticle { const tags = this.db.prepare("SELECT tag FROM player_news_tags WHERE article_id=? ORDER BY tag").all(row.id).map((tag) => (tag as { tag: PlayerNewsArticle["relevanceTags"][number] }).tag); return { id: row.id as string, playerId: row.player_id as string, playerName: row.player_name as string, title: row.title as string, summarySnippet: row.snippet as string | null, sourceName: row.sourceName as string, sourceDomain: row.sourceDomain as string, sourceType: row.sourceType as PlayerNewsArticle["sourceType"], articleUrl: row.article_url as string, publishedAt: row.published_at as string | null, discoveredAt: row.discovered_at as string, language: row.language as string | null, author: row.author as string | null, imageUrl: row.image_url as string | null, externalId: row.external_id as string | null, contentFingerprint: row.content_fingerprint as string, reliabilityTier: row.reliabilityTier as PlayerNewsArticle["reliabilityTier"], confirmationLevel: row.confirmation_level as PlayerNewsArticle["confirmationLevel"], relevanceTags: tags, status: row.status as ArticleStatus, fetchedAt: row.fetched_at as string, expiresAt: row.expires_at as string | null }; }
}
