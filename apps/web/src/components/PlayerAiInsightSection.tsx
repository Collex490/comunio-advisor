import { AiRefreshResponseSchema, PlayerAiResponseSchema, type PlayerAiResponse } from "@comunio/contracts";
import { useState } from "react";
import { fetchApi } from "../api/client";
import { INFO_TEXTS, InfoTooltip } from "./InfoTooltip";

const recommendationLabels: Record<string, string> = { strong_buy: "Klarer Kaufkandidat", buy: "Kauf interessant", consider_buy: "Kauf prüfen", hold: "Halten", watch: "Beobachten", consider_sell: "Verkauf prüfen", sell: "Verkauf sinnvoll", strong_sell: "Verkauf dringend prüfen", start: "Aufstellen", bench: "Eher Bank", monitor: "Beobachten", insufficient_data: "Noch nicht genügend Daten", no_recommendation: "Keine Empfehlung" };
const strengthLabels: Record<string, string> = { strong: "stark", moderate: "mittel", weak: "vorsichtig", none: "keine" };
const confidenceLabels: Record<string, string> = { high: "hoch", medium: "mittel", low: "niedrig", insufficient: "noch zu gering" };
const evidenceLabels: Record<string, string> = { primary_confirmed: "sehr gut", multi_source_high: "gut", single_high: "ordentlich", mixed: "gemischt", rumor_only: "nur Gerüchte", insufficient: "noch zu dünn" };

export function PlayerAiInsightSection({ playerId, initial }: { playerId: string; initial: PlayerAiResponse | null }) {
  const [data, setData] = useState(initial); const [busy, setBusy] = useState(false); const [message, setMessage] = useState<string | null>(null);
  async function refresh() { setBusy(true); setMessage(null); try { await fetchApi(`/me/comunio/ai/players/${encodeURIComponent(playerId)}/refresh`, AiRefreshResponseSchema, { method: "POST" }); setData(await fetchApi(`/me/comunio/ai/players/${encodeURIComponent(playerId)}`, PlayerAiResponseSchema)); setMessage("KI-Auswertung aktualisiert."); } catch (error) { setMessage(error instanceof Error ? error.message : "KI-Auswertung nicht verfügbar."); } finally { setBusy(false); } }
  const insight = data?.insight;
  return <section className="panel player-ai-insight" aria-label="KI-Einordnung"><div className="panel-heading"><span>{insight?.status ?? data?.cacheStatus ?? "empty"}</span><h2>KI-Einordnung</h2><button className="button button--secondary" onClick={refresh} disabled={busy}>{busy ? "Lädt …" : "Auswertung aktualisieren"}</button></div>
    {message && <p className="muted" role="status">{message}</p>}
    {!insight && <p className="empty-state">Noch keine KI-Auswertung vorhanden. Die KI nutzt ausschließlich lokale News- und Comunio-Daten.</p>}
    {insight && <><p>{insight.summary}</p><dl className="profile-facts"><div><dt>Aktuelle Lage</dt><dd>{insight.currentSituation}</dd></div><div><dt>Comunio-Auswirkung</dt><dd>{insight.comunioImpact}</dd></div><div><dt>Empfehlung</dt><dd>{recommendationLabels[insight.recommendation] ?? insight.recommendation} · {strengthLabels[insight.recommendationStrength] ?? insight.recommendationStrength}</dd></div><div><dt><InfoTooltip label="Aussagekraft" text={INFO_TEXTS.Aussagekraft} /></dt><dd>{confidenceLabels[insight.confidence] ?? insight.confidence}</dd></div><div><dt><InfoTooltip label="Datenlage" text={INFO_TEXTS.Datenlage} /></dt><dd>{evidenceLabels[insight.evidenceQuality] ?? insight.evidenceQuality} · {insight.sourceCount} Quellen</dd></div></dl><div className="split-grid"><div><h3>Positive Signale</h3><ul>{insight.positiveSignals.map((value) => <li key={value}>{value}</li>)}</ul></div><div><h3>Risiken / offene Fragen</h3><ul>{[...insight.riskFactors, ...insight.openQuestions].map((value) => <li key={value}>{value}</li>)}</ul></div></div><div className="compact-list"><strong>Verwendete Quellen</strong>{data.citedArticles.map((article) => <a key={article.id} href={article.articleUrl} target="_blank" rel="noopener noreferrer">{article.title} · {article.sourceName}</a>)}</div></>}
  </section>;
}
