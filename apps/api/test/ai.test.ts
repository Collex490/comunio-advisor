import request from "supertest";
import { describe, expect, it } from "vitest";
import { createTestApplication } from "./helpers.js";
import { NewsService } from "../src/services/news-service.js";
import { NewsSourceRegistry } from "../src/news/source-registry.js";
import { StaticTestNewsProvider } from "../src/news/provider.js";
import { AiService } from "../src/services/ai-service.js";
import { StaticTestPlayerInsightProvider } from "../src/ai/provider.js";

const playerId = "40000000-0000-4000-8000-000000000001";

describe("Phase 3E.2 grounded AI", () => {
  it("NullProvider liefert provider_disabled ohne externe Anfrage", async () => {
    const context = createTestApplication();
    try {
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      const refresh = await agent.post(`/api/v1/me/comunio/ai/players/${playerId}/refresh`);
      expect(refresh.status).toBe(202);
      const view = await agent.get(`/api/v1/me/comunio/ai/players/${playerId}`);
      expect(view.body.insight.status).toBe("no_sources");
      expect(view.body.insight.recommendation).toBe("no_recommendation");
    } finally { context.cleanup(); }
  });

  it("speichert eine schema-valide Static-Auswertung und validiert Zitate", async () => {
    const context = createTestApplication();
    try {
      const registry = new NewsSourceRegistry();
      const news = new NewsService(context.repositories.news, context.repositories.players, registry, new StaticTestNewsProvider([{ title: "Milo Beispiel training update", url: "https://www.premierleague.com/news/milo-ai", snippet: "Milo Beispiel returned to training in the Premier League." }]));
      await news.refreshPlayer(playerId);
      const article = context.repositories.news.listArticles(playerId, { limit: 8, includeStale: false })[0];
      const provider = new StaticTestPlayerInsightProvider({ summary: "Lokale Faktenlage.", currentSituation: "Training gemeldet.", comunioImpact: "Einsatzlage beobachten.", recommendation: "monitor", recommendationStrength: "weak", confidence: "medium", evidenceQuality: "single_high", riskFactors: [], positiveSignals: ["Training"], openQuestions: [], citedArticleIds: [article.id] });
      const service = new AiService(context.repositories.ai, context.repositories.news, context.repositories.players, context.services.comunioSync, provider, 8, 6);
      const result = await service.refreshPlayer("40000000-0000-4000-8000-000000000001", playerId);
      expect(result.status).toBe("success");
      expect(service.getPlayerInsight("40000000-0000-4000-8000-000000000001", playerId).insight?.citedArticleIds).toEqual([article.id]);
    } finally { context.cleanup(); }
  });

  it("verwirft unbekannte Quellenreferenzen", async () => {
    const context = createTestApplication();
    try {
      const news = new NewsService(context.repositories.news, context.repositories.players, new NewsSourceRegistry(), new StaticTestNewsProvider([{ title: "Milo Beispiel training update", url: "https://www.premierleague.com/news/milo-invalid", snippet: "Milo Beispiel returned to training in the Premier League." }]));
      await news.refreshPlayer(playerId);
      const provider = new StaticTestPlayerInsightProvider({ summary: "x", currentSituation: "x", comunioImpact: "x", recommendation: "monitor", recommendationStrength: "weak", confidence: "low", evidenceQuality: "mixed", riskFactors: [], positiveSignals: [], openQuestions: [], citedArticleIds: ["50000000-0000-4000-8000-000000000001"] });
      const service = new AiService(context.repositories.ai, context.repositories.news, context.repositories.players, context.services.comunioSync, provider, 8, 6);
      await expect(service.refreshPlayer("40000000-0000-4000-8000-000000000001", playerId)).rejects.toThrow("Quellenreferenz");
    } finally { context.cleanup(); }
  });

  it("erzeugt deterministische Intelligence-Fingerprints und nutzt playerUuid plus remotePlayerId korrekt", () => {
    const context = createTestApplication();
    try {
      const service = context.services.ai;
      const input = service.buildInput(playerId, playerId);
      const second = service.buildInput(playerId, playerId);
      expect(input.player.id).toBe(playerId);
      expect(input.player.remotePlayerId).toBe("example-001");
      expect(service.fingerprint(input)).toBe(service.fingerprint(second));
      expect(input.dataQuality.missingData).toContain("lokale News/Quellen");
    } finally { context.cleanup(); }
  });

  it("liefert einen persistenten Advisor-Report über UUID und Legacy-Remote-ID", async () => {
    const context = createTestApplication();
    try {
      context.db.prepare("UPDATE players SET provider='comunio' WHERE id=?").run(playerId);
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      await agent.post(`/api/v1/me/comunio/ai/players/${playerId}/refresh`);
      const byUuid = await agent.get(`/api/v1/me/comunio/reports/players/${playerId}`);
      const byRemote = await agent.get("/api/v1/me/comunio/reports/players/example-001");
      expect(byUuid.status).toBe(200);
      expect(byUuid.body.report.playerUuid).toBe(playerId);
      expect(byUuid.body.report.remotePlayerId).toBe("example-001");
      expect(byUuid.body.report.reportType).toBe("advisor");
      expect(byUuid.body.report.recommendation).toBe("insufficient_data");
      expect(byRemote.body.report.playerUuid).toBe(playerId);
    } finally { context.cleanup(); }
  });

  it("verwendet gültige Reports bei gleichem Fingerprint wieder", async () => {
      const context = createTestApplication();
    try {
      const first = await context.services.ai.refreshPlayer(playerId, playerId);
      const second = await context.services.ai.refreshPlayer(playerId, playerId);
      const refreshCount = (context.db.prepare("SELECT COUNT(*) AS count FROM player_ai_refreshes WHERE player_id=?").get(playerId) as { count: number }).count;
      const insightCount = (context.db.prepare("SELECT COUNT(*) AS count FROM player_ai_insights WHERE player_id=?").get(playerId) as { count: number }).count;
      expect(second.status).toBe("success");
      expect(second.refreshId).not.toBe(first.refreshId);
      expect(refreshCount).toBe(1);
      expect(insightCount).toBe(1);
    } finally { context.cleanup(); }
  });
});
