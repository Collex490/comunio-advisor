import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { AiConfidenceSchema, AiEvidenceQualitySchema, AiRecommendationSchema, AiRecommendationStrengthSchema, PlayerAiInsightSchema, type AdvisorReport, type AdvisorReportResponse, type AiRefreshResponse, type PlayerAiResponse, type PlayerAiInsight, type PlayerHistoryResponse } from "@comunio/contracts";
import { AppError } from "../errors.js";
import type { AiRepository } from "../repositories/ai-repository.js";
import type { NewsRepository } from "../repositories/news-repository.js";
import type { PlayerRepository } from "../repositories/repositories.js";
import type { ComunioSyncService } from "./comunio-sync-service.js";
import type { PlayerInsightInput, PlayerInsightProvider } from "../ai/provider.js";

const PROMPT_VERSION = "player-insight-v1";
const SCHEMA_VERSION = "1";
const ModelOutputSchema = z.object({ summary: z.string().max(1200), currentSituation: z.string().max(1200), comunioImpact: z.string().max(1200), recommendation: AiRecommendationSchema, recommendationStrength: AiRecommendationStrengthSchema, confidence: AiConfidenceSchema, evidenceQuality: AiEvidenceQualitySchema, riskFactors: z.array(z.string().max(300)).max(8), positiveSignals: z.array(z.string().max(300)).max(8), openQuestions: z.array(z.string().max(300)).max(8), citedArticleIds: z.array(z.string().uuid()).max(8) }).strict();

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, item]) => [key, stable(item)]));
  return value;
}

function dataQualityLevel(score: number): AdvisorReport["dataQuality"]["level"] {
  if (score >= 80) return "high";
  if (score >= 55) return "medium";
  if (score >= 30) return "low";
  return "insufficient";
}

function reportRecommendation(insight: PlayerAiInsight | null): AdvisorReport["recommendation"] {
  switch (insight?.recommendation) {
    case "strong_buy": case "buy": return "buy";
    case "hold": case "start": return "hold";
    case "watch": case "monitor": case "bench": case "consider_buy": case "consider_sell": return "watch";
    case "sell": case "strong_sell": return "sell";
    default: return "insufficient_data";
  }
}

export class AiService {
  private readonly active = new Map<string, Promise<AiRefreshResponse>>();
  private readonly lastRefresh = new Map<string, number>();
  constructor(private readonly ai: AiRepository, private readonly news: NewsRepository, private readonly players: PlayerRepository, private readonly sync: ComunioSyncService, private readonly provider: PlayerInsightProvider, private readonly maxArticles: number, private readonly ttlHours: number) {}

  status() { return { provider: this.provider.name, enabled: this.provider.name !== "null", model: this.provider.model, maxArticles: this.maxArticles, error: this.provider.name === "null" ? "AI_PROVIDER_DISABLED" : null }; }

  getPlayerInsight(userId: string, playerId: string): PlayerAiResponse {
    const input = this.buildInput(userId, playerId);
    const current = this.ai.latest(playerId);
    const valid = current && current.inputFingerprint === this.fingerprint(input) && Date.parse(current.validUntil) > Date.now();
    const articles = this.news.listArticles(playerId, { limit: this.maxArticles, includeStale: true });
    const refresh = this.ai.latestRefresh(playerId);
    const cacheStatus = refresh?.status === "running" ? "refreshing" : refresh?.status === "failed" ? "error" : !current ? "empty" : valid ? "fresh" : "stale";
    return { insight: current, cacheStatus, dataAvailable: Boolean(current), providerError: refresh?.status === "failed" ? refresh.errorCode : null, citedArticles: articles.filter((article) => current?.citedArticleIds.includes(article.id)).map((article) => ({ id: article.id, title: article.title, sourceName: article.sourceName, articleUrl: article.articleUrl, publishedAt: article.publishedAt })) };
  }

  getPlayerAdvisorReport(userId: string, playerId: string): AdvisorReportResponse {
    const input = this.buildInput(userId, playerId);
    const response = this.getPlayerInsight(userId, playerId);
    const insight = response.insight;
    const valid = insight && insight.inputFingerprint === this.fingerprint(input) && Date.parse(insight.validUntil) > Date.now();
    const missingData = input.dataQuality.missingData;
    const status: AdvisorReport["status"] = response.cacheStatus === "refreshing" ? "generating"
      : response.cacheStatus === "error" ? "failed"
      : !insight ? "pending"
      : insight.status === "provider_disabled" ? "provider_disabled"
      : insight.status === "no_sources" || insight.status === "insufficient_evidence" ? "insufficient_data"
      : valid ? "ready" : "stale";
    return { report: {
      id: insight?.id ?? null,
      playerUuid: input.player.id,
      remotePlayerId: input.player.remotePlayerId,
      reportType: "advisor",
      status,
      recommendation: reportRecommendation(insight),
      recommendationConfidence: insight?.confidence ?? dataQualityLevel(input.dataQuality.score),
      recommendationReasons: [
        ...(insight?.positiveSignals ?? []),
        ...(input.comunio.marketValue !== null ? [`Marktwert: ${input.comunio.marketValue}`] : []),
        ...(input.comunio.points !== null ? [`Gesamtpunkte: ${input.comunio.points}`] : [])
      ].slice(0, 10),
      summary: insight?.summary ?? "Noch kein persistierter Advisor-Bericht vorhanden.",
      opportunities: insight?.positiveSignals ?? [],
      risks: insight ? [...insight.riskFactors, ...insight.openQuestions].slice(0, 8) : missingData.slice(0, 8),
      formAssessment: input.history.pointsChange === null ? "Keine belastbare Punktehistorie vorhanden." : `Punkteveränderung zum vorherigen Snapshot: ${input.history.pointsChange}.`,
      marketValueAssessment: input.history.marketValueChange === null ? "Keine belastbare Marktwerthistorie vorhanden." : `Marktwertveränderung zum vorherigen Snapshot: ${input.history.marketValueChange}.`,
      pointsAssessment: input.comunio.points === null ? "Keine aktuellen Punkte vorhanden." : `Aktuell synchronisierte Gesamtpunkte: ${input.comunio.points}.`,
      availabilityAssessment: input.comunio.status ? `Synchronisierter Status: ${input.comunio.status}.` : "Keine gesicherte Statusinformation vorhanden.",
      shortTermOutlook: insight?.currentSituation ?? "Kurzfristige Einschätzung wartet auf genügend lokale Daten.",
      longTermOutlook: insight?.comunioImpact ?? "Langfristige Einordnung wird erst mit belastbareren Verlaufsdaten aussagekräftig.",
      dataQuality: { level: dataQualityLevel(input.dataQuality.score), score: input.dataQuality.score, factors: [`${input.history.observationCount} historische Beobachtungen`, `${input.articles.length} lokale News/Quellen`, input.comunio.marketValue !== null ? "aktueller Marktwert vorhanden" : "aktueller Marktwert fehlt", input.comunio.points !== null ? "aktuelle Punkte vorhanden" : "aktuelle Punkte fehlen"] },
      missingData,
      generatedAt: insight?.generatedAt ?? null,
      validUntil: insight?.validUntil ?? null,
      inputFingerprint: insight?.inputFingerprint ?? this.fingerprint(input),
      model: insight?.model ?? this.provider.model,
      sourceCount: insight?.sourceCount ?? input.articles.length,
      citedArticles: response.citedArticles
    } };
  }

  refreshPlayer(userId: string, playerId: string): Promise<AiRefreshResponse> {
    const existing = this.active.get(playerId); if (existing) return existing;
    const input = this.buildInput(userId, playerId); const fingerprint = this.fingerprint(input);
    const cached = this.ai.latest(playerId); if (cached && cached.inputFingerprint === fingerprint && Date.parse(cached.validUntil) > Date.now()) return Promise.resolve({ refreshId: cached.id, status: "success", completedAt: cached.generatedAt });
    const last = this.lastRefresh.get(playerId); if (last && Date.now() - last < 30_000) throw new AppError(429, "AI_RATE_LIMITED", "Für diesen Spieler ist kurzzeitig kein weiterer KI-Refresh erlaubt.");
    this.lastRefresh.set(playerId, Date.now()); const promise = this.runRefresh(userId, playerId).finally(() => this.active.delete(playerId)); this.active.set(playerId, promise); return promise;
  }

  private async runRefresh(userId: string, playerId: string): Promise<AiRefreshResponse> {
    const input = this.buildInput(userId, playerId); const fingerprint = this.fingerprint(input); const articles = input.articles;
    const cached = this.ai.latest(playerId); if (cached && cached.inputFingerprint === fingerprint && Date.parse(cached.validUntil) > Date.now()) return { refreshId: cached.id, status: "success", completedAt: cached.generatedAt };
    const refreshId = this.ai.startRefresh(playerId, this.provider.name, this.provider.model, fingerprint, articles.length);
    const now = new Date(); const validUntil = new Date(now.getTime() + this.ttlHours * 60 * 60 * 1000).toISOString();
    try {
      if (articles.length === 0) {
        const insight = this.baseInsight(input, fingerprint, now.toISOString(), validUntil, "no_sources", "Keine quellenbasierten Spielerberichte vorhanden."); this.ai.save(insight); this.ai.finishRefresh({ id: refreshId, status: "success" }); return { refreshId, status: "success", completedAt: new Date().toISOString() };
      }
      if (this.provider.name === "null") {
        const insight = this.baseInsight(input, fingerprint, now.toISOString(), validUntil, "provider_disabled", "Die KI-Auswertung ist nicht konfiguriert."); this.ai.save(insight); this.ai.finishRefresh({ id: refreshId, status: "success" }); return { refreshId, status: "success", completedAt: new Date().toISOString() };
      }
      let parsed: z.infer<typeof ModelOutputSchema> | null = null;
      for (let attempt = 0; attempt < 2 && !parsed; attempt += 1) { try { parsed = ModelOutputSchema.parse(await this.provider.generatePlayerInsight(input, attempt === 1)); } catch { if (attempt === 1) throw new AppError(502, "AI_INVALID_OUTPUT", "Die KI-Antwort war nicht schema-konform."); } }
      if (!parsed) throw new AppError(502, "AI_INVALID_OUTPUT", "Keine gültige KI-Auswertung erhalten.");
      const allowed = new Set(articles.map((article) => article.id)); if (parsed.citedArticleIds.some((id) => !allowed.has(id))) throw new AppError(502, "AI_INVALID_CITATION", "Die KI-Antwort enthielt eine unbekannte Quellenreferenz.");
      const newest = articles.map((article) => article.publishedAt).filter((value): value is string => Boolean(value)).sort().at(-1) ?? null; const oldest = articles.map((article) => article.publishedAt).filter((value): value is string => Boolean(value)).sort().at(0) ?? null;
      const insight = PlayerAiInsightSchema.parse({ id: randomUUID(), playerId, generatedAt: now.toISOString(), validUntil, model: this.provider.model ?? "unknown", status: "available", ...parsed, sourceCount: articles.length, newestSourceAt: newest, oldestSourceAt: oldest, inputFingerprint: fingerprint, promptVersion: PROMPT_VERSION, schemaVersion: SCHEMA_VERSION });
      this.ai.save(insight); this.ai.finishRefresh({ id: refreshId, status: "success", ...this.provider.estimateUsage(input) }); return { refreshId, status: "success", completedAt: new Date().toISOString() };
    } catch (error) { const appError = error instanceof AppError ? error : new AppError(502, "AI_PROVIDER_ERROR", "Die KI-Auswertung ist derzeit nicht verfügbar."); this.ai.finishRefresh({ id: refreshId, status: "failed", errorCode: appError.code }); throw appError; }
  }

  buildInput(userId: string, playerId: string): PlayerInsightInput {
    const player = this.players.getById(playerId); const articles = this.news.listArticles(playerId, { limit: this.maxArticles, includeStale: false });
    let comunio = { marketValue: null as number | null, points: null as number | null, status: null as string | null, onMarket: null as boolean | null, linedUp: null as boolean | null, buyScore: null as number | null, sellScore: null as number | null, lineupScore: null as number | null };
    try { const squad = this.sync.view(userId, "squad") as { players: Array<{ id: string; playerUuid?: string; remotePlayerId?: string; marketValue: number | null; points: number | null; status: string | null; onMarket: boolean | null; linedUp: boolean | null }> }; const found = squad.players.find((item) => item.playerUuid === playerId); if (found) comunio = { ...comunio, marketValue: found.marketValue, points: found.points, status: found.status, onMarket: found.onMarket, linedUp: found.linedUp }; } catch { /* no synced Comunio data is an honest missing input */ }
    let history: PlayerInsightInput["history"] = { marketValueChange: null, pointsChange: null, statusChange: null, observationCount: 0, latestCapturedAt: null };
    try { const result = this.sync.playerHistory(userId, playerId, { limit: 50, granularity: "raw" }) as PlayerHistoryResponse; history = { marketValueChange: result.marketValue.sincePrevious.absolute, pointsChange: result.pointsChange.absolute, statusChange: result.statusChange.current !== result.statusChange.previous ? result.statusChange.current : null, observationCount: result.points.length, latestCapturedAt: result.lastEntry.capturedAt }; } catch { /* history is optional input */ }
    const missingData = [
      ...(comunio.marketValue === null ? ["aktueller Marktwert"] : []),
      ...(comunio.points === null ? ["aktuelle Punkte"] : []),
      ...(history.observationCount < 2 ? ["mindestens zwei historische Snapshots"] : []),
      ...(articles.length === 0 ? ["lokale News/Quellen"] : []),
      ...(comunio.status === null ? ["Statusinformation"] : [])
    ];
    const score = Math.max(0, 100 - missingData.length * 18 + Math.min(20, history.observationCount * 2) + Math.min(10, articles.length * 2));
    return { player: { id: player.id, remotePlayerId: player.externalPlayerId, name: player.name, club: player.club, position: player.position }, comunio, history, articles: articles.map((article) => ({ id: article.id, title: article.title, summarySnippet: article.summarySnippet?.slice(0, 500) ?? null, sourceName: article.sourceName, sourceType: article.sourceType, reliabilityTier: article.reliabilityTier, confirmationLevel: article.confirmationLevel, publishedAt: article.publishedAt, relevanceTags: [...article.relevanceTags].sort() })).sort((left, right) => (left.publishedAt ?? "").localeCompare(right.publishedAt ?? "") || left.id.localeCompare(right.id)), dataQuality: { score: Math.min(100, score), missingData } };
  }

  fingerprint(input: PlayerInsightInput): string { return createHash("sha256").update(JSON.stringify(stable({ input, promptVersion: PROMPT_VERSION, schemaVersion: SCHEMA_VERSION, model: this.provider.model }))).digest("hex"); }
  private baseInsight(input: PlayerInsightInput, fingerprint: string, generatedAt: string, validUntil: string, status: "no_sources" | "provider_disabled", message: string): PlayerAiInsight {
    return { id: randomUUID(), playerId: input.player.id, generatedAt, validUntil, model: this.provider.model ?? "none", status, summary: message, currentSituation: message, comunioImpact: "Keine belastbare Einordnung verfügbar.", recommendation: "no_recommendation", recommendationStrength: "none", confidence: "insufficient", evidenceQuality: "insufficient", riskFactors: [], positiveSignals: [], openQuestions: ["Belastbare lokale Quellen erforderlich."], citedArticleIds: [], sourceCount: input.articles.length, newestSourceAt: input.articles[0]?.publishedAt ?? null, oldestSourceAt: input.articles.at(-1)?.publishedAt ?? null, inputFingerprint: fingerprint, promptVersion: PROMPT_VERSION, schemaVersion: SCHEMA_VERSION };
  }
}
