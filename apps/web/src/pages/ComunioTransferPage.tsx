import { useMemo, useState } from "react";
import { useComunioData } from "../comunio/ComunioDataContext";
import { ClubBadge, clubMediaFromCatalog, PlayerAvatar, playerMediaFromCatalog } from "../components/MediaFallbacks";
import { ErrorState, Loading, PageIntro } from "../components/States";
import { PlayerDetailTrigger } from "../components/PlayerDetailDrawer";
import {
  buyCategoryLabel,
  filterAndSortTransfer,
  formatDecimal,
  formatMoney,
  formatNumber,
  formatPercent,
  playerImprovementStatements,
  positionLabel,
  type TransferFilters
} from "./comunio-view-model";

const defaultFilters: TransferFilters = { affordability: "all", category: "all", position: "all", club: "all", status: "all" };

export function ComunioTransferPage() {
  const { data, loading, errors } = useComunioData();
  const [filters, setFilters] = useState(defaultFilters);
  const recommendations = data?.transferAnalysis?.buyRecommendations ?? [];
  const visible = useMemo(() => filterAndSortTransfer(recommendations, filters), [recommendations, filters]);
  const clubs = [...new Set(recommendations.flatMap(({ player }) => player.clubName ? [player.clubName] : []))].sort((a, b) => a.localeCompare(b, "de"));
  const statuses = [...new Set(recommendations.flatMap(({ player }) => player.status ? [player.status] : []))].sort((a, b) => a.localeCompare(b, "de"));
  if (loading) return <Loading />;
  if (!data?.transferAnalysis) return <ErrorState message={errors.transferAnalysis ?? "Noch keine lokale Transfermarktanalyse vorhanden."} />;
  const analysis = data.transferAnalysis;

  return <>
    <PageIntro eyebrow="Regelbasierte lokale Analyse" title="Transfermarkt">Bezahlbarkeit, Positionsbedarf und Leistung werden ohne externe Daten bewertet.</PageIntro>
    <section className="stat-grid">
      <article><span>Kontostand</span><strong>{formatMoney(analysis.summary.balance)}</strong></article>
      <article><span>Marktspieler</span><strong>{analysis.summary.marketPlayerCount}</strong></article>
      <article><span>Finanzierbar</span><strong>{analysis.summary.affordableCount}</strong></article>
      <article><span>Starke Kaufhinweise</span><strong>{analysis.summary.strongBuyCount}</strong></article>
      <article><span>Zu prüfen</span><strong>{analysis.summary.considerCount}</strong></article>
      <article><span>Nicht finanzierbar</span><strong>{analysis.summary.unaffordableCount}</strong></article>
    </section>

    <section className="panel data-section">
      <div className="panel-heading"><span>{visible.length} Treffer</span><h2>Marktspieler</h2></div>
      <div className="filter-bar filter-bar--wide" aria-label="Transfermarkt filtern">
        <label>Bezahlbarkeit<select value={filters.affordability} onChange={(event) => setFilters({ ...filters, affordability: event.target.value as TransferFilters["affordability"] })}><option value="all">Alle</option><option value="affordable">Finanzierbar</option><option value="unaffordable">Nicht finanzierbar</option></select></label>
        <label>Kategorie<select value={filters.category} onChange={(event) => setFilters({ ...filters, category: event.target.value as TransferFilters["category"] })}><option value="all">Alle</option><option value="strong_buy">Strong Buy</option><option value="consider">Consider</option><option value="neutral">Neutral</option><option value="avoid">Avoid</option><option value="unaffordable">Nicht finanzierbar</option></select></label>
        <label>Position<select value={filters.position} onChange={(event) => setFilters({ ...filters, position: event.target.value as TransferFilters["position"] })}><option value="all">Alle</option><option value="goalkeeper">Torwart</option><option value="defender">Abwehr</option><option value="midfielder">Mittelfeld</option><option value="forward">Sturm</option><option value="unknown">Unbekannt</option></select></label>
        <label>Verein<select value={filters.club} onChange={(event) => setFilters({ ...filters, club: event.target.value })}><option value="all">Alle Vereine</option>{clubs.map((club) => <option key={club}>{club}</option>)}</select></label>
        <label>Status<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="all">Alle Statuswerte</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select></label>
      </div>
      <div className="player-card-grid">{visible.map((item) => {
        const improvements = playerImprovementStatements(item, data.squad?.players ?? []);
        return <article className="sport-player-card transfer-player-card" key={item.player.id}>
          <PlayerAvatar playerId={item.player.id} name={item.player.name} position={item.player.position} media={playerMediaFromCatalog(data.mediaCatalog, item.player.id)} allowedDomains={data.mediaCatalog?.allowedDomains} />
          <div className="player-card-title"><span className={`recommendation-category recommendation-category--${item.category}`}>{buyCategoryLabel(item.category)}</span><h3>{item.player.name}</h3><p className="transfer-club-line"><ClubBadge size="small" clubId={item.player.clubId} clubName={item.player.clubName} media={clubMediaFromCatalog(data.mediaCatalog, item.player.clubId, item.player.clubName)} allowedDomains={data.mediaCatalog?.allowedDomains} /> <span>{item.player.clubName ?? "Verein unbekannt"} · {positionLabel(item.player.position)}</span></p><PlayerDetailTrigger player={item.player} catalog={data.mediaCatalog} /></div>
          <dl><div><dt>Marktwert</dt><dd>{formatMoney(item.player.marketValue)}</dd></div><div><dt>Punkte</dt><dd>{formatNumber(item.player.points)}</dd></div><div><dt>Effizienz</dt><dd>{formatDecimal(item.efficiency)}</dd></div><div><dt>Kaufscore</dt><dd>{item.score}/100</dd></div><div><dt>Restbudget</dt><dd>{formatMoney(item.remainingBudget)}</dd></div><div><dt>Budgetanteil</dt><dd>{formatPercent(item.budgetShare)}</dd></div></dl>
          <p className={item.affordable === true ? "availability availability--positive" : item.affordable === false ? "availability availability--negative" : "availability"}>{item.affordable === true ? "Finanzierbar" : item.affordable === false ? "Nicht finanzierbar" : "Bezahlbarkeit unbekannt"}</p>
          <div className="advisor-compact-note"><strong>Advisor-Bericht</strong><span>Gespeicherte Empfehlung wird kontrolliert im Drawer geladen; keine automatische Massengenerierung auf der Marktübersicht.</span></div>
          <h4>Was würde dieser Spieler verbessern?</h4>
          {improvements.length ? <ul>{improvements.map((statement) => <li key={statement}>{statement}</li>)}</ul> : <p className="muted">Aus den vorhandenen Daten ist keine konkrete Verbesserung ableitbar.</p>}
          <details><summary>Gründe für die Einschätzung</summary><ul>{item.reasons.map((reason) => <li key={reason.code}>{reason.text}</li>)}</ul></details>
        </article>;
      })}</div>
      {visible.length === 0 && <p className="empty-state">Der Transfermarkt ist leer oder kein Spieler entspricht den Filtern.</p>}
    </section>
  </>;
}
