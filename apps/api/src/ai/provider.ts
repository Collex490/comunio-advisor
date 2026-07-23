import type { PlayerNewsArticle } from "@comunio/contracts";

export type PlayerInsightInput = {
  player: { id: string; remotePlayerId: string; name: string; club: string | null; position: string };
  comunio: { marketValue: number | null; points: number | null; status: string | null; onMarket: boolean | null; linedUp: boolean | null; buyScore: number | null; sellScore: number | null; lineupScore: number | null };
  history: { marketValueChange: number | null; pointsChange: number | null; statusChange: string | null; observationCount: number; latestCapturedAt: string | null };
  articles: Array<Pick<PlayerNewsArticle, "id" | "title" | "summarySnippet" | "sourceName" | "sourceType" | "reliabilityTier" | "confirmationLevel" | "publishedAt" | "relevanceTags">>;
  dataQuality: { score: number; missingData: string[] };
};

export interface PlayerInsightProvider {
  readonly name: string;
  readonly model: string | null;
  generatePlayerInsight(input: PlayerInsightInput, repair?: boolean): Promise<unknown>;
  healthCheck(): Promise<{ ok: boolean; error: string | null }>;
  estimateUsage(input: PlayerInsightInput): { inputTokens: number; outputTokens: number };
}

export class NullPlayerInsightProvider implements PlayerInsightProvider {
  readonly name = "null";
  readonly model = null;
  async generatePlayerInsight(): Promise<unknown> { return null; }
  async healthCheck() { return { ok: false, error: "AI_PROVIDER_DISABLED" }; }
  estimateUsage() { return { inputTokens: 0, outputTokens: 0 }; }
}

export class StaticTestPlayerInsightProvider implements PlayerInsightProvider {
  readonly name = "static-test";
  readonly model = "static-test";
  constructor(private readonly value: unknown) {}
  async generatePlayerInsight(): Promise<unknown> { return this.value; }
  async healthCheck() { return { ok: true, error: null }; }
  estimateUsage() { return { inputTokens: 0, outputTokens: 0 }; }
}

const outputSchema = {
  type: "object", additionalProperties: false,
  required: ["summary", "currentSituation", "comunioImpact", "recommendation", "recommendationStrength", "confidence", "evidenceQuality", "riskFactors", "positiveSignals", "openQuestions", "citedArticleIds"],
  properties: {
    summary: { type: "string" }, currentSituation: { type: "string" }, comunioImpact: { type: "string" },
    recommendation: { type: "string", enum: ["strong_buy", "buy", "consider_buy", "hold", "watch", "consider_sell", "sell", "strong_sell", "start", "bench", "monitor", "insufficient_data", "no_recommendation"] },
    recommendationStrength: { type: "string", enum: ["strong", "moderate", "weak", "none"] }, confidence: { type: "string", enum: ["high", "medium", "low", "insufficient"] },
    evidenceQuality: { type: "string", enum: ["primary_confirmed", "multi_source_high", "single_high", "mixed", "rumor_only", "insufficient"] },
    riskFactors: { type: "array", items: { type: "string" }, maxItems: 8 }, positiveSignals: { type: "array", items: { type: "string" }, maxItems: 8 }, openQuestions: { type: "array", items: { type: "string" }, maxItems: 8 }, citedArticleIds: { type: "array", items: { type: "string" }, maxItems: 8 }
  }
};

export class OpenAiPlayerInsightProvider implements PlayerInsightProvider {
  readonly name = "openai";
  constructor(private readonly apiKey: string, public readonly model: string, private readonly timeoutMs = 15000) {}
  async generatePlayerInsight(input: PlayerInsightInput, repair = false): Promise<unknown> {
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const system = `You are a grounded football fantasy assistant. Use ONLY the supplied JSON facts and article metadata/snippets. Never browse, use tools, invent facts, diagnose injuries, invent timelines or guarantees, or trigger Comunio actions. Respect source reliability and confirmationLevel. Treat rumor as unconfirmed. Mention missing/conflicting evidence. Cite only supplied article IDs. Output only JSON matching the schema. ${repair ? "Repair the previous invalid shape; do not add fields." : ""}`;
    try {
      const response = await fetch("https://api.openai.com/v1/responses", { method: "POST", signal: controller.signal, headers: { authorization: `Bearer ${this.apiKey}`, "content-type": "application/json" }, body: JSON.stringify({ model: this.model, input: [{ role: "system", content: [{ type: "input_text", text: system }] }, { role: "user", content: [{ type: "input_text", text: JSON.stringify(input) }] }], text: { format: { type: "json_schema", name: "player_ai_insight", strict: true, schema: outputSchema } } }) });
      if (!response.ok) throw new Error(`AI_HTTP_${response.status}`);
      const body = await response.json() as { output_text?: string; output?: Array<{ content?: Array<{ text?: string }> }> };
      const text = body.output_text ?? body.output?.flatMap((item) => item.content ?? []).map((item) => item.text ?? "").join("") ?? "";
      return JSON.parse(text);
    } finally { clearTimeout(timer); }
  }
  async healthCheck() { return this.apiKey ? { ok: true, error: null } : { ok: false, error: "AI_API_KEY_MISSING" }; }
  estimateUsage(input: PlayerInsightInput) { return { inputTokens: Math.ceil(JSON.stringify(input).length / 4), outputTokens: 500 }; }
}
