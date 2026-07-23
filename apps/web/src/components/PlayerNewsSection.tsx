import { NewsRefreshResponseSchema, PlayerNewsResponseSchema, type PlayerNewsResponse } from "@comunio/contracts";
import { useState } from "react";
import { fetchApi } from "../api/client";

export function PlayerNewsSection({ playerId, initial }: { playerId: string; initial: PlayerNewsResponse | null }) {
  const [data, setData] = useState(initial);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function refresh() {
    setRefreshing(true); setMessage(null);
    try {
      await fetchApi(`/me/comunio/news/players/${encodeURIComponent(playerId)}/refresh`, NewsRefreshResponseSchema, { method: "POST" });
      setData(await fetchApi(`/me/comunio/news/players/${encodeURIComponent(playerId)}`, PlayerNewsResponseSchema));
      setMessage("Berichte aktualisiert.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Aktualisierung fehlgeschlagen."); }
    finally { setRefreshing(false); }
  }
  return <section className="panel player-news" aria-label="Aktuelle Berichte"><div className="panel-heading"><span>{data?.cacheStatus ?? "empty"}</span><h2>Aktuelle Berichte</h2><button className="button button--secondary" onClick={refresh} disabled={refreshing}>{refreshing ? "Lädt …" : "Berichte aktualisieren"}</button></div>
    {message && <p className="muted" role="status">{message}</p>}
    {!data?.articles.length && <p className="empty-state">Keine lokalen quellenbasierten Berichte verfügbar. Ein Refresh nutzt nur den konfigurierten Provider.</p>}
    <div className="news-card-list">{data?.articles.map((article) => <article className="news-card" key={article.id}><div><span className="card-kicker">{article.sourceName} · {article.reliabilityTier} · {article.confirmationLevel}</span><h3>{article.title}</h3>{article.summarySnippet && <p>{article.summarySnippet}</p>}<small>{article.publishedAt ? new Date(article.publishedAt).toLocaleString("de-DE") : "Datum unbekannt"} · {article.relevanceTags.join(", ")}</small></div><a href={article.articleUrl} target="_blank" rel="noopener noreferrer">Original öffnen</a></article>)}</div>
  </section>;
}
