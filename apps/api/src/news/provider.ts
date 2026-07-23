import type { PlayerSearchIdentity } from "@comunio/contracts";
import type { ProviderArticle } from "./normalizer.js";
import { NewsSourceRegistry } from "./source-registry.js";
import { validateNewsTarget } from "./url-security.js";

export interface PlayerNewsProvider {
  readonly name: string;
  searchPlayerNews(identity: PlayerSearchIdentity, signal: AbortSignal): Promise<ProviderArticle[]>;
}

export class NullNewsProvider implements PlayerNewsProvider {
  readonly name = "null";
  async searchPlayerNews(): Promise<ProviderArticle[]> { return []; }
}

export class StaticTestNewsProvider implements PlayerNewsProvider {
  readonly name = "static-test";
  constructor(private readonly articles: ProviderArticle[] = []) {}
  async searchPlayerNews(identity: PlayerSearchIdentity): Promise<ProviderArticle[]> {
    const name = identity.normalizedName;
    return this.articles.filter((item) => `${item.title} ${item.snippet ?? ""}`.toLowerCase().includes(name));
  }
}

export class ConfiguredRssNewsProvider implements PlayerNewsProvider {
  readonly name = "rss";
  constructor(private readonly feeds: string[], private readonly registry: NewsSourceRegistry, private readonly timeoutMs = 8000, private readonly maxResults = 20) {}

  async searchPlayerNews(identity: PlayerSearchIdentity, signal: AbortSignal): Promise<ProviderArticle[]> {
    const results: ProviderArticle[] = [];
    const query = encodeURIComponent(identity.fullName);
    const club = encodeURIComponent(identity.clubName ?? "");
    const competition = encodeURIComponent(identity.competition ?? "");
    for (const template of this.feeds.slice(0, 5)) {
      const feedUrl = template.replace("{player}", query).replace("{club}", club).replace("{competition}", competition);
      await validateNewsTarget(feedUrl, this.registry);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      const abort = () => controller.abort();
      signal.addEventListener("abort", abort, { once: true });
      try {
        const response = await fetch(feedUrl, { method: "GET", redirect: "manual", signal: controller.signal, headers: { accept: "application/rss+xml, application/atom+xml, text/xml" } });
        if (!response.ok) continue;
        const xml = (await response.text()).slice(0, 1_000_000);
        results.push(...parseFeed(xml).slice(0, this.maxResults - results.length));
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
      }
      if (results.length >= this.maxResults) break;
    }
    return results.slice(0, this.maxResults);
  }
}

function decode(value: string): string { return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim(); }
function parseFeed(xml: string): ProviderArticle[] {
  return [...xml.matchAll(/<item[\s\S]*?<\/item>/gi)].map((match) => {
    const block = match[0];
    const get = (tag: string) => { const found = block.match(new RegExp(`<${tag}(?:[^>]*)>([\\s\\S]*?)<\\/${tag}>`, "i")); return found ? decode(found[1]) : ""; };
    const title = get("title");
    const url = get("link") || get("guid");
    return { title, url, snippet: get("description") || null, publishedAt: get("pubDate") || null, externalId: get("guid") || null };
  }).filter((item) => item.title && item.url);
}
