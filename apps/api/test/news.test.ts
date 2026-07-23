import request from "supertest";
import { describe, expect, it } from "vitest";
import { createTestApplication } from "./helpers.js";
import { NewsSourceRegistry } from "../src/news/source-registry.js";
import { validateNewsUrl } from "../src/news/url-security.js";
import { buildPlayerIdentity, classifyConfirmation, normalizeArticle } from "../src/news/normalizer.js";
import { StaticTestNewsProvider } from "../src/news/provider.js";
import { NewsService } from "../src/services/news-service.js";

describe("Phase 3E.1 News-Sicherheit und Quellen", () => {
  it("klassifiziert offizielle Quelle und trennt Gerücht von Bestätigung", () => {
    const registry = new NewsSourceRegistry();
    const source = registry.getByDomain("premierleague.com")!;
    expect(source.sourceType).toBe("official_league");
    expect(source.reliabilityTier).toBe("primary");
    expect(classifyConfirmation(source, "Club confirms player injury")).toBe("confirmed");
    expect(classifyConfirmation(source, "Player could return soon")).toBe("rumor");
  });

  it("akzeptiert nur HTTPS-Allowlist-URLs und blockiert unsichere Ziele", () => {
    const registry = new NewsSourceRegistry();
    expect(validateNewsUrl("https://www.premierleague.com/news/example", registry).protocol).toBe("https:");
    expect(() => validateNewsUrl("http://www.premierleague.com/news/example", registry)).toThrow("nicht sicher");
    expect(() => validateNewsUrl("https://user:pass@www.premierleague.com/news/example", registry)).toThrow("nicht sicher");
    expect(() => validateNewsUrl("https://localhost/news", registry)).toThrow("Private News-Ziele");
    expect(() => validateNewsUrl("https://unknown.example/news", registry)).toThrow("nicht freigegeben");
  });

  it("akzeptiert relevanten Kontext, weist gleichnamige Nicht-Fußballtexte ab", () => {
    const registry = new NewsSourceRegistry();
    const identity = buildPlayerIdentity({ id: "40000000-0000-4000-8000-000000000001", name: "Milo Beispiel", club: "London Sample FC", position: "Torwart" });
    const source = registry.getByDomain("premierleague.com")!;
    expect(normalizeArticle(identity, source, { title: "Milo Beispiel injury update in Premier League", url: "https://www.premierleague.com/news/milo" }, registry)).not.toBeNull();
    expect(normalizeArticle(identity, source, { title: "Milo Beispiel wins a cooking award", url: "https://www.premierleague.com/news/other" }, registry)).toBeNull();
  });
});

describe("News API und Cache", () => {
  it("liefert zunächst lokalen Empty-Cache und aktualisiert explizit", async () => {
    const context = createTestApplication();
    try {
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      const empty = await agent.get("/api/v1/me/comunio/news/players/40000000-0000-4000-8000-000000000001");
      expect(empty.status).toBe(200);
      expect(empty.body.cacheStatus).toBe("empty");
      expect(empty.body.articles).toEqual([]);
    } finally { context.cleanup(); }
  });

  it("speichert nur normalisierte Metadaten eines kontrollierten Providers", async () => {
    const context = createTestApplication();
    try {
      const service = new NewsService(context.repositories.news, context.repositories.players, new NewsSourceRegistry(), new StaticTestNewsProvider([{ title: "Milo Beispiel training update", url: "https://www.premierleague.com/news/training", snippet: "Milo Beispiel returned to training in the Premier League." }]));
      const result = await service.refreshPlayer("40000000-0000-4000-8000-000000000001");
      expect(result.acceptedCount).toBe(1);
      const view = service.getPlayerNews("40000000-0000-4000-8000-000000000001", { limit: 20, includeStale: false });
      expect(view.articles[0].title).toContain("Milo Beispiel");
      expect(view.articles[0]).not.toHaveProperty("fullText");
    } finally { context.cleanup(); }
  });
});
