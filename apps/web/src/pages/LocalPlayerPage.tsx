import { PlayerHistoryResponseSchema, PlayerNewsResponseSchema, type PlayerHistoryResponse } from "@comunio/contracts";
import { Link, useParams } from "react-router-dom";
import { useApi } from "../api/useApi";
import { useComunioData } from "../comunio/ComunioDataContext";
import { HistoryChart } from "../components/HistoryChart";
import { ClubBadge, clubMediaFromCatalog, PlayerAvatar, playerMediaFromCatalog } from "../components/MediaFallbacks";
import { Loading, PageIntro } from "../components/States";
import { PlayerNewsSection } from "../components/PlayerNewsSection";
import { PlayerAiInsightSection } from "../components/PlayerAiInsightSection";
import { PlayerAiResponseSchema } from "@comunio/contracts";
import { buyCategoryLabel, findLocalPlayer, formatDecimal, formatMoney, formatNumber, formatPercent, positionComparison, positionLabel, sellCategoryLabel } from "./comunio-view-model";
import { PLAYER_DETAIL_PLACEHOLDERS } from "./player-detail-placeholders";

export function LocalPlayerPage() {
  const { playerId = "" } = useParams();
  const { data, loading } = useComunioData();
  const history = useApi(`/me/comunio/history/players/${encodeURIComponent(playerId)}?limit=400`, PlayerHistoryResponseSchema);
  const news = useApi(`/me/comunio/news/players/${encodeURIComponent(playerId)}`, PlayerNewsResponseSchema);
  const ai = useApi(`/me/comunio/ai/players/${encodeURIComponent(playerId)}`, PlayerAiResponseSchema);
  if (loading || history.loading || news.loading || ai.loading) return <Loading />;
  const squad = data?.squad?.players ?? [];
  const market = data?.market?.players ?? [];
  const player = findLocalPlayer(playerId, squad, market);
  if (!player && history.data) return <HistoricalOnlyPlayer history={history.data} />;
  if (!player) return <section className="state-card state-card--error" role="status"><h1>Spieler nicht gefunden</h1><p>Die Spieler-ID ist weder in aktuellen lokalen Daten noch in der gespeicherten Historie vorhanden.</p><Link className="text-link" to="/dashboard">Zurück zum Dashboard</Link></section>;

  const buy = data?.transferAnalysis?.buyRecommendations.find((item) => item.player.id === player.id) ?? null;
  const sell = data?.transferAnalysis?.sellRecommendations.find((item) => item.player.id === player.id) ?? null;
  const lineup = data?.lineupAnalysis?.recommendation?.selectedPlayers.find((item) => item.player.id === player.id) ?? null;
  const inSquad = squad.some(({ id }) => id === player.id);
  const onMarket = market.some(({ id }) => id === player.id) || player.onMarket === true;
  const linedUp = data?.lineup?.players.some(({ id }) => id === player.id) ?? player.linedUp === true;
  const efficiency = player.points !== null && player.marketValue !== null && player.marketValue > 0 ? player.points / (player.marketValue / 1_000_000) : null;
  const comparison = positionComparison(player, squad);
  const recommendedIn = data?.lineupAnalysis?.comparison.recommendedIn.some((item) => item.player.id === player.id) ?? false;
  const recommendedOut = data?.lineupAnalysis?.comparison.recommendedOut.some((item) => item.player.id === player.id) ?? false;
  const catalog = data?.mediaCatalog;

  return <>
    <PageIntro eyebrow={`${positionLabel(player.position)} · ${player.clubName ?? "Verein unbekannt"}`} title={player.name}>Alle Angaben stammen aus den lokal synchronisierten Daten und regelbasierten Analysen.</PageIntro>
    <section className="player-profile player-profile--hero">
      <div className="player-profile-identity"><PlayerAvatar name={player.name} position={player.position} size="hero" media={playerMediaFromCatalog(catalog, player.id)} allowedDomains={catalog?.allowedDomains} /><ClubBadge size="large" clubName={player.clubName} media={clubMediaFromCatalog(catalog, player.clubId, player.clubName)} allowedDomains={catalog?.allowedDomains} /><div><h2>{player.name}</h2><p>{player.clubName ?? "Verein unbekannt"} · {positionLabel(player.position)} · {player.status ?? "Status unbekannt"}</p><div className="card-tags"><span>{inSquad ? "Im eigenen Kader" : "Nicht im eigenen Kader"}</span><span>{onMarket ? "Auf Transfermarkt" : "Nicht auf Transfermarkt"}</span><span>{linedUp ? "Aktuell aufgestellt" : "Nicht aufgestellt"}</span></div></div></div>
      <dl className="profile-facts">
        <div><dt>Marktwert</dt><dd>{formatMoney(player.marketValue)}</dd></div><div><dt>Punkte</dt><dd>{formatNumber(player.points)}</dd></div><div><dt>Effizienz</dt><dd>{formatDecimal(efficiency)} P/Mio.</dd></div><div><dt>Status</dt><dd>{player.status ?? "Unbekannt"}</dd></div>
        <div><dt>Kaufscore</dt><dd>{buy?.score ?? "—"}</dd></div><div><dt>Verkaufsscore</dt><dd>{sell?.score ?? "—"}</dd></div><div><dt>Aufstellungsscore</dt><dd>{lineup?.score ?? "—"}</dd></div>
      </dl>
    </section>

    <div className="dashboard-grid player-analysis-grid">
      <section className="panel"><div className="panel-heading"><span>Kaufanalyse</span><h2>{buy ? buyCategoryLabel(buy.category) : "Keine Kaufanalyse"}</h2></div>
        {buy ? <><p>Score {buy.score}/100 · {buy.affordable === true ? "finanzierbar" : buy.affordable === false ? "nicht finanzierbar" : "Bezahlbarkeit unbekannt"}</p><ScoreBreakdown values={buy.scoreComponents} maxima={{ points: 25, efficiency: 25, positionNeed: 20, affordability: 20, status: 10 }} /><ReasonList title="Kaufgründe" reasons={buy.reasons} /></> : <p className="empty-state">Der Spieler ist nicht als lokaler Kaufkandidat vorhanden.</p>}
      </section>
      <section className="panel"><div className="panel-heading"><span>Verkaufsanalyse</span><h2>{sell ? sellCategoryLabel(sell.category) : "Keine Verkaufsanalyse"}</h2></div>
        {sell ? <><p>Score {sell.score}/100</p><ScoreBreakdown values={sell.scoreComponents} maxima={{ lowPoints: 25, lowEfficiency: 20, strongPosition: 15, onMarket: 15, unusualStatus: 10, highValueLowPoints: 15 }} /><ReasonList title="Verkaufsgründe" reasons={sell.reasons} /></> : <p className="empty-state">Für diesen Spieler existiert kein lokaler Verkaufshinweis.</p>}
      </section>
      <section className="panel"><div className="panel-heading"><span>Aufstellungsanalyse</span><h2>{lineup ? `Empfohlen · ${lineup.score}/100` : "Nicht in der Empfehlung"}</h2></div>
        {lineup ? <><ScoreBreakdown values={lineup.scoreComponents} maxima={{ points: 55, efficiency: 20, status: 20, currentLineup: 5 }} /><ReasonList title="Aufstellungsgründe" reasons={data?.lineupAnalysis?.recommendation?.reasons ?? []} /></> : <p className="empty-state">Der Spieler gehört nicht zur aktuell empfohlenen Startelf.</p>}
      </section>
    </div>

    <div className="dashboard-grid player-context-grid">
      <section className="panel"><div className="panel-heading"><span>Eigener Kader · {positionLabel(player.position)}</span><h2>Positionsvergleich</h2></div>
        <p>{comparison.comparisonPlayerCount} Vergleichsspieler inklusive dieses Spielers.</p>
        <dl className="profile-facts"><div><dt>Rang Punkte</dt><dd>{comparison.pointsRank ?? "nicht verfügbar"}</dd></div><div><dt>Rang Marktwert</dt><dd>{comparison.marketValueRank ?? "nicht verfügbar"}</dd></div><div><dt>Rang Effizienz</dt><dd>{comparison.efficiencyRank ?? "nicht verfügbar"}</dd></div></dl>
      </section>
      <section className="panel"><div className="panel-heading"><span>Transfermarkt-Budget</span><h2>{buy ? (buy.affordable === true ? "Finanzierbar" : buy.affordable === false ? "Nicht finanzierbar" : "Unbekannt") : "Nicht auf dem Markt"}</h2></div>
        {buy ? <dl className="profile-facts"><div><dt>Kontostand</dt><dd>{formatMoney(data?.transferAnalysis?.summary.balance ?? null)}</dd></div><div><dt>Marktwert</dt><dd>{formatMoney(player.marketValue)}</dd></div><div><dt>Restbudget</dt><dd>{formatMoney(buy.remainingBudget)}</dd></div><div><dt>Budgetanteil</dt><dd>{formatPercent(buy.budgetShare)}</dd></div></dl> : <p className="empty-state">Keine lokale Kaufsituation vorhanden.</p>}
      </section>
      <section className="panel"><div className="panel-heading"><span>{data?.lineupAnalysis?.summary.recommendedFormation ?? "Keine Formation"}</span><h2>Aufstellungsbezug</h2></div>
        <dl className="profile-facts"><div><dt>Aktuell aufgestellt</dt><dd>{linedUp ? "Ja" : "Nein"}</dd></div><div><dt>Empfohlene Elf</dt><dd>{lineup ? "Ja" : "Nein"}</dd></div><div><dt>Würde hineinwechseln</dt><dd>{recommendedIn ? "Ja" : "Nein"}</dd></div><div><dt>Würde herauswechseln</dt><dd>{recommendedOut ? "Ja" : "Nein"}</dd></div><div><dt>Empfohlener Bereich</dt><dd>{lineup ? positionLabel(lineup.player.position) : "—"}</dd></div></dl>
      </section>
    </div>

    <PlayerHistorySections history={history.data} />

    <PlayerNewsSection playerId={playerId} initial={news.data} />
    <PlayerAiInsightSection playerId={playerId} initial={ai.data} />
    <section className="placeholder-grid" aria-label="Vorbereitete Spielerbereiche">{PLAYER_DETAIL_PLACEHOLDERS.filter((item) => item.title !== "Aktuelle Berichte" && item.title !== "ChatGPT-Zusammenfassung").map((item) => <Placeholder title={item.title} key={item.title}>{item.text}</Placeholder>)}</section>
  </>;
}

const scoreLabels: Record<string, { label: string; explanation: string }> = {
  points: { label: "Punkte", explanation: "Anteil aus vorhandenen Gesamtpunkten." },
  efficiency: { label: "Effizienz", explanation: "Anteil aus Punkten pro Million bei positivem Marktwert." },
  positionNeed: { label: "Positionsbedarf", explanation: "Bonus aus der lokal berechneten Positionsabdeckung." },
  affordability: { label: "Budget", explanation: "Anteil aus belegter Bezahlbarkeit und Budgetbindung." },
  status: { label: "Status", explanation: "Malus bei einem Status außerhalb der Standardwerte." },
  currentLineup: { label: "Bisherige Aufstellung", explanation: "Schwacher Stabilitätsfaktor aus der vorhandenen Aufstellungsmarkierung." },
  lowPoints: { label: "Niedrige Punkte", explanation: "Regelbasiertes Verkaufssignal aus vorhandenen Punkten." },
  lowEfficiency: { label: "Niedrige Effizienz", explanation: "Regelbasiertes Verkaufssignal aus vorhandener Effizienz." },
  strongPosition: { label: "Starke Positionsabdeckung", explanation: "Signal aus einer bereits stark besetzten Position." },
  onMarket: { label: "Bereits auf dem Markt", explanation: "Signal aus der lokalen Marktmarkierung." },
  unusualStatus: { label: "Auffälliger Status", explanation: "Signal aus einem ungewöhnlichen synchronisierten Status." },
  highValueLowPoints: { label: "Hoher Wert, niedrige Punkte", explanation: "Kombiniertes Signal aus Kaderwertanteil und Punkten." }
};

export function ScoreBreakdown({ values, maxima }: { values: Record<string, number | null>; maxima: Record<string, number> }) {
  return <div className="score-breakdown">{Object.entries(values).map(([key, value]) => {
    const maximum = maxima[key] ?? 0;
    const label = scoreLabels[key]?.label ?? key;
    return <article key={key}><div><strong>{label}</strong><span>{value === null ? "nicht verfügbar" : `${value} von ${maximum}`}</span></div>
      <div className="score-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={maximum} aria-valuenow={value ?? undefined}><span style={{ width: maximum > 0 && value !== null ? `${Math.min(100, Math.max(0, value / maximum * 100))}%` : "0%" }} /></div>
      <p>{scoreLabels[key]?.explanation ?? "Deterministisch berechnete Score-Komponente."}</p>
    </article>;
  })}</div>;
}

export function ReasonList({ title, reasons }: { title: string; reasons: Array<{ code: string; text: string }> }) {
  return <section className="reason-group"><h3>{title}</h3>{reasons.length ? <ul>{reasons.map((reason) => <li key={reason.code}>{reason.text}</li>)}</ul> : <p className="muted">Keine zusätzlichen Gründe vorhanden.</p>}</section>;
}

function Placeholder({ title, children }: { title: string; children: string }) {
  return <article><span>Vorbereitet</span><h2>{title}</h2><p>{children}</p></article>;
}

/* placeholders are kept in a separate module so this page exports components only */
const LEGACY_PLAYER_DETAIL_PLACEHOLDERS = [
  { title: "Aktuelle Berichte", text: "Aktuelle, quellenbasierte Spielerberichte folgen in einer späteren Phase." },
  { title: "ChatGPT-Zusammenfassung", text: "Keine KI-Anbindung und keine erfundene Zusammenfassung vorhanden." },
  { title: "Benachrichtigungen", text: "Noch keine belegten Benachrichtigungsereignisse verfügbar." }
] as const;
void LEGACY_PLAYER_DETAIL_PLACEHOLDERS;

export function PlayerHistorySections({ history }: { history: PlayerHistoryResponse | null }) {
  if (!history) return <section className="panel"><div className="panel-heading"><span>Gespeicherte Snapshots</span><h2>Marktwert und Spielerhistorie</h2></div><p className="empty-state">Für diesen Spieler liegt noch kein Snapshot vor. Der nächste erfolgreiche Sync kann den ersten Eintrag anlegen.</p></section>;
  const multiple = history.points.length > 1;
  return <div className="dashboard-grid player-history-grid">
    <section className="panel"><div className="panel-heading"><span>Tatsächlich gespeichert</span><h2>Marktwertentwicklung</h2></div>
      <dl className="profile-facts"><div><dt>Aktuell</dt><dd>{formatMoney(history.lastEntry.marketValue)}</dd></div><div><dt>Zum vorherigen Snapshot</dt><dd>{formatSignedMoney(history.marketValue.sincePrevious.absolute)}</dd></div><div><dt>Seit erstem Eintrag</dt><dd>{formatSignedMoney(history.marketValue.sinceFirst.absolute)}</dd></div><div><dt>Höchster Wert</dt><dd>{formatMoney(history.marketValue.highest)}</dd></div><div><dt>Niedrigster Wert</dt><dd>{formatMoney(history.marketValue.lowest)}</dd></div></dl>
      <HistoryChart title="Marktwertverlauf" data={history.points.map((point) => ({ capturedAt: point.capturedAt, value: point.marketValue }))} formatValue={formatMoney} />
      {!multiple && <p className="empty-state">Ein Wert ist gespeichert; für eine Veränderung wird ein weiterer erfolgreicher Sync benötigt.</p>}
    </section>
    <section className="panel"><div className="panel-heading"><span>{history.points.length} Beobachtungen</span><h2>Spielerhistorie</h2></div>
      <dl className="profile-facts"><div><dt>Punkteänderung</dt><dd>{formatSignedNumber(history.pointsChange.absolute)}</dd></div><div><dt>Status</dt><dd>{history.lastEntry.status ?? "nicht verfügbar"}</dd></div><div><dt>Im Kader</dt><dd>{history.lastEntry.inSquad ? "Ja" : "Nein"}</dd></div><div><dt>Auf Transfermarkt</dt><dd>{history.lastEntry.onTransferMarket ? "Ja" : "Nein"}</dd></div><div><dt>Aufgestellt</dt><dd>{booleanLabel(history.lastEntry.linedUp)}</dd></div><div><dt>Empfohlen</dt><dd>{booleanLabel(history.lastEntry.inRecommendedLineup)}</dd></div><div><dt>Kaufscore</dt><dd>{formatNumber(history.lastEntry.buyScore)}</dd></div><div><dt>Verkaufsscore</dt><dd>{formatNumber(history.lastEntry.sellScore)}</dd></div><div><dt>Lineup-Score</dt><dd>{formatNumber(history.lastEntry.lineupScore)}</dd></div></dl>
      <HistoryChart title="Punkteverlauf" data={history.points.map((point) => ({ capturedAt: point.capturedAt, value: point.points }))} formatValue={formatNumber} />
      {history.dataGaps.length > 0 && <p className="muted">{history.dataGaps.length} fehlende Einzelwerte bleiben transparent als Datenlücken erhalten.</p>}
    </section>
  </div>;
}

function HistoricalOnlyPlayer({ history }: { history: PlayerHistoryResponse }) {
  return <><PageIntro eyebrow={`${positionLabel(history.player.position)} · historischer Spieler`} title={history.player.playerName}>Der Spieler ist aktuell nicht mehr in Kader oder Transfermarkt vorhanden, bleibt aber über echte gespeicherte Snapshots auffindbar.</PageIntro><PlayerHistorySections history={history} /><Link className="text-link" to="/history">Zur Teamhistorie</Link></>;
}
function formatSignedMoney(value: number | null) { return value === null ? "—" : `${value > 0 ? "+" : ""}${formatMoney(value)}`; }
function formatSignedNumber(value: number | null) { return value === null ? "—" : `${value > 0 ? "+" : ""}${formatNumber(value)}`; }
function booleanLabel(value: boolean | null) { return value === null ? "nicht verfügbar" : value ? "Ja" : "Nein"; }
