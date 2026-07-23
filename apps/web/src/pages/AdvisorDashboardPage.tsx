import type { ComunioImportedPlayer, MediaCatalogResponse } from "@comunio/contracts";
import { Link } from "react-router-dom";
import { useComunioData } from "../comunio/ComunioDataContext";
import { ClubBadge, clubMediaFromCatalog, PlayerAvatar, playerMediaFromCatalog } from "../components/MediaFallbacks";
import { ErrorState, Loading, PageIntro } from "../components/States";
import { PlayerDetailTrigger } from "../components/PlayerDetailDrawer";
import {
  buyCategoryLabel,
  dashboardImportantItems,
  formatKickoff,
  formatMoney,
  formatNumber,
  matchStatus,
  positionLabel,
  sellCategoryLabel,
  topBuyRecommendation,
  topSellRecommendation
} from "./comunio-view-model";

export function AdvisorDashboardPage() {
  const { data, loading } = useComunioData();
  if (loading) return <Loading />;
  if (!data) return <ErrorState message="Die lokalen Comunio-Daten konnten nicht geladen werden." />;
  const { squad, standings, matchday, balance, squadAnalysis, transferAnalysis, lineupAnalysis, syncStatus, sessionStatus, historySummary } = data;
  const historicalChange = historySummary?.changes?.squadMarketValue.absolute;
  const historyHints = historicalChange !== null && historicalChange !== undefined && historicalChange !== 0 ? [{ code: "HISTORY_SQUAD_VALUE", title: "Kaderwert verändert", explanation: `Seit dem vorherigen Snapshot: ${historicalChange > 0 ? "+" : ""}${formatMoney(historicalChange)}.`, severity: historicalChange > 0 ? "positive" as const : "warning" as const, source: "history" as const }] : [];
  const important = [...historyHints, ...dashboardImportantItems(squadAnalysis, transferAnalysis, lineupAnalysis, 5 - historyHints.length)];
  const buy = topBuyRecommendation(transferAnalysis);
  const sell = topSellRecommendation(transferAnalysis);
  const matchingStandings = standings?.items.filter(({ totalPoints }) => totalPoints !== null && totalPoints === squadAnalysis?.summary.totalPoints) ?? [];
  const ownStanding = matchingStandings.length === 1 ? matchingStandings[0] : standings?.items.length === 1 ? standings.items[0] : null;
  const status = sessionStatus?.status === "connected" ? "Verbunden" : sessionStatus?.status === "session_expired" ? "Sitzung abgelaufen" : "Nicht verbunden";
  const currentMatches = [...(matchday?.matches ?? [])].sort((left, right) => (left.kickoff ?? "").localeCompare(right.kickoff ?? "")).slice(0, 3);
  const topPlayers = [...(squad?.players ?? [])].sort((a, b) => (b.marketValue ?? -1) - (a.marketValue ?? -1)).slice(0, 5);

  return <>
    <PageIntro eyebrow="Dein Überblick" title="Comunio Advisor">
      {status} · {syncStatus?.run ? `letzter Sync ${new Date(syncStatus.run.startedAt).toLocaleString("de-DE")}` : "noch kein erfolgreicher Sync"}
      {historySummary?.availability.lastCapturedAt ? ` · letzter Snapshot ${new Date(historySummary.availability.lastCapturedAt).toLocaleString("de-DE")}` : ""}
    </PageIntro>
    <section className="dashboard-actions" aria-label="Schnellzugriff">
      <Link className="button" to="/settings/comunio">Comunio synchronisieren</Link>
      <span>{matchday?.matchdayKey ? `Spieltag ${matchday.matchdayKey}` : "Spieltag nicht bekannt"}</span>
    </section>

    <section className="stat-grid dashboard-kpis" aria-label="Zentrale Kennzahlen">
      <article><span>Kontostand</span><strong>{formatMoney(balance?.budget ?? null)}</strong></article>
      <article><span>Kaderwert</span><strong>{formatMoney(squadAnalysis?.summary.squadMarketValue ?? null)}</strong><small>{historyChangeLabel(historySummary?.changes?.squadMarketValue.absolute ?? null)}</small></article>
      <article><span>Gesamtvermögen</span><strong>{formatMoney(squadAnalysis?.summary.totalWealth ?? null)}</strong><small>{historyChangeLabel(historySummary?.changes?.totalWealth.absolute ?? null)}</small></article>
      <article><span>Gesamtpunkte</span><strong>{formatNumber(squadAnalysis?.summary.totalPoints ?? null)}</strong></article>
      <article><span>Tabellenplatz</span><strong>{ownStanding?.position ?? "—"}</strong><small>{ownStanding ? "eindeutig aus lokalen Daten zugeordnet" : "nicht eindeutig zuordenbar"}</small></article>
      <article><span>Empfohlene Formation</span><strong>{lineupAnalysis?.summary.recommendedFormation ?? "—"}</strong></article>
    </section>

    <div className="dashboard-grid">
      <section className="panel dashboard-important">
        <div className="panel-heading"><span>Maximal fünf priorisierte Hinweise</span><h2>Heute wichtig</h2></div>
        {important.length === 0 ? <p className="empty-state">Aus den lokalen Analysen ergeben sich aktuell keine Hinweise.</p> :
          <div className="insight-list">{important.map((item) => <article className={`insight insight--${item.severity}`} key={`${item.source}-${item.code}`}>
            <span>{item.source === "history" ? "Historie" : item.source === "transfer" ? "Transfermarkt" : item.source === "lineup" ? "Aufstellung" : "Kader"}</span>
            <h3>{item.title}</h3><p>{item.explanation}</p>
          </article>)}</div>}
      </section>

      <RecommendationPreview mediaCatalog={data.mediaCatalog} title="Top-Kaufempfehlung" empty="Kein finanzierbarer Kaufhinweis vorhanden" player={buy?.player ?? null} meta={buy ? `${buyCategoryLabel(buy.category)} · Score ${buy.score}/100 · ${formatMoney(buy.player.marketValue)}` : null} reasons={buy?.reasons.map(({ text }) => text) ?? []} allLink="/transfer-market" />
      <RecommendationPreview mediaCatalog={data.mediaCatalog} title="Wichtigster Verkaufshinweis" empty="Kein konkreter Verkaufshinweis vorhanden" player={sell?.player ?? null} meta={sell ? `${sellCategoryLabel(sell.category)} · ${formatMoney(sell.player.marketValue)}` : null} reasons={sell?.reasons.map(({ text }) => text) ?? []} allLink="/squad" />

      <section className="panel dashboard-top-players"><div className="panel-heading"><span>Nach Marktwert</span><h2>Wertvollste Spieler</h2></div><div className="dashboard-player-list">{topPlayers.length === 0 ? <p className="empty-state">Keine Kaderspieler vorhanden.</p> : topPlayers.map((player) => <article key={player.id}><PlayerAvatar playerId={player.id} name={player.name} position={player.position} size="small" media={playerMediaFromCatalog(data.mediaCatalog, player.id)} allowedDomains={data.mediaCatalog?.allowedDomains} /><ClubBadge clubId={player.clubId} clubName={player.clubName} media={clubMediaFromCatalog(data.mediaCatalog, player.clubId, player.clubName)} allowedDomains={data.mediaCatalog?.allowedDomains} /><span><strong>{player.name}</strong><small>{positionLabel(player.position)} · {formatMoney(player.marketValue)} · {formatNumber(player.points)} P</small></span><PlayerDetailTrigger player={player} catalog={data.mediaCatalog} /></article>)}</div></section>
      <section className="panel">
        <div className="panel-heading"><span>Regelbasiert</span><h2>Aufstellung</h2></div>
        <div className="compact-metrics"><strong>{lineupAnalysis?.summary.recommendedFormation ?? "Keine Formation"}</strong><span>Score {lineupAnalysis?.summary.totalScore ?? "—"}</span><span>{lineupAnalysis?.comparison.changeCount ?? "—"} Änderungen</span></div>
        <MediaPlayerList label="Rein" players={lineupAnalysis?.comparison.recommendedIn.slice(0, 3).map(({ player }) => player) ?? []} catalog={data.mediaCatalog} />
        <MediaPlayerList label="Raus" players={lineupAnalysis?.comparison.recommendedOut.slice(0, 3).map(({ player }) => player) ?? []} catalog={data.mediaCatalog} />
        <Link className="text-link" to="/lineup">Aufstellung ansehen</Link>
      </section>

      <section className="panel">
        <div className="panel-heading"><span>{matchday?.matchdayKey ? `Spieltag ${matchday.matchdayKey}` : "Aktueller Spieltag"}</span><h2>Partien</h2></div>
        <p>{matchday?.finished ? "Beendet" : matchday?.started ? "Läuft" : "Geplant"} · {matchday?.matches.length ?? 0} Begegnungen</p>
        <div className="compact-list">{currentMatches.map((match) => <div key={match.id}><span><strong>{match.homeName ?? "Heimteam"} – {match.guestName ?? "Auswärtsteam"}</strong><small>{formatKickoff(match.kickoff)}</small></span><b>{matchStatus(match, matchday?.finished ?? null)}</b></div>)}</div>
      </section>

      <section className="panel">
        <div className="panel-heading"><span>Kompakt</span><h2>Kaderübersicht</h2></div>
        <p><strong>{squad?.players.length ?? 0}</strong> Spieler · <strong>{squadAnalysis?.summary.unusualStatusCount ?? 0}</strong> auffällige Statuswerte</p>
        <div className="position-summary">{squadAnalysis?.positionBreakdown.filter(({ position }) => position !== "unknown").map((item) => <span key={item.position}>{positionLabel(item.position)} <b>{item.playerCount}</b></span>)}</div>
        <Link className="text-link" to="/squad">Zum vollständigen Kader</Link>
      </section>
    </div>
  </>;
}

function historyChangeLabel(value: number | null): string { return value === null ? "Noch kein historischer Vergleich" : `${value > 0 ? "+" : ""}${formatMoney(value)} zum vorherigen Snapshot`; }

function RecommendationPreview({ title, empty, player, meta, reasons, allLink, mediaCatalog }: {
  title: string; empty: string; player: ComunioImportedPlayer | null; meta: string | null; reasons: string[]; allLink: string; mediaCatalog: MediaCatalogResponse | null;
}) {
  return <section className="panel">
    <div className="panel-heading"><span>Lokale Analyse</span><h2>{title}</h2></div>
    {!player ? <p className="empty-state">{empty}</p> : <div className="recommendation-preview">
      <PlayerAvatar playerId={player.id} name={player.name} position={player.position} media={playerMediaFromCatalog(mediaCatalog, player.id)} allowedDomains={mediaCatalog?.allowedDomains} />
      <ClubBadge clubId={player.clubId} clubName={player.clubName} media={clubMediaFromCatalog(mediaCatalog, player.clubId, player.clubName)} allowedDomains={mediaCatalog?.allowedDomains} />
      <div><h3>{player.name}</h3><p>{positionLabel(player.position)} · {player.clubName ?? "Verein unbekannt"}</p><strong>{meta}</strong></div>
      <ul>{reasons.slice(0, 2).map((reason) => <li key={reason}>{reason}</li>)}</ul>
      <PlayerDetailTrigger player={player} catalog={mediaCatalog} />
    </div>}
    <Link className="text-link" to={allLink}>Vollständige Ansicht</Link>
  </section>;
}

function MediaPlayerList({ label, players, catalog }: { label: string; players: ComunioImportedPlayer[]; catalog: MediaCatalogResponse | null }) {
  return <div className="media-player-list"><strong>{label}:</strong>{players.length === 0 ? <span>niemand</span> : players.map((player) => <div key={player.id}>
    <PlayerAvatar playerId={player.id} size="small" name={player.name} position={player.position} media={playerMediaFromCatalog(catalog, player.id)} allowedDomains={catalog?.allowedDomains} /><span>{player.name}</span><PlayerDetailTrigger player={player} catalog={catalog} />
  </div>)}</div>;
}
