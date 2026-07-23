import { useMemo, useState } from "react";
import { useComunioData } from "../comunio/ComunioDataContext";
import { ClubBadge, clubMediaFromCatalog, PlayerAvatar, playerMediaFromCatalog } from "../components/MediaFallbacks";
import { ErrorState, Loading, PageIntro } from "../components/States";
import { PlayerDetailTrigger } from "../components/PlayerDetailDrawer";
import {
  coverageLabel,
  filterAndSortSquad,
  formatDecimal,
  formatMoney,
  formatNumber,
  positionLabel,
  sellCategoryLabel,
  type SquadFilters
} from "./comunio-view-model";

const defaultFilters: SquadFilters = { query: "", position: "all", flag: "all", sort: "points" };

export function ComunioSquadPage() {
  const { data, loading, errors } = useComunioData();
  const [filters, setFilters] = useState(defaultFilters);
  const items = useMemo(() => {
    const sellById = new Map(data?.transferAnalysis?.sellRecommendations.map((item) => [item.player.id, item]) ?? []);
    return (data?.squad?.players ?? []).map((player) => {
      const efficiency = player.points !== null && player.marketValue !== null && player.marketValue > 0 ? Math.round((player.points / (player.marketValue / 1_000_000)) * 100) / 100 : null;
      return { player, efficiency, sellCategory: sellById.get(player.id)?.category ?? "hold" as const };
    });
  }, [data]);
  const visible = useMemo(() => filterAndSortSquad(items, filters), [items, filters]);
  if (loading) return <Loading />;
  if (!data?.squad) return <ErrorState message={errors.squad ?? "Noch keine lokalen Kaderdaten vorhanden."} />;
  const analysis = data.squadAnalysis;

  return <>
    <PageIntro eyebrow="Lokale Kaderdaten" title="Kader">Vollständiger Kader mit Analyse, Suche, Filtern und Verkaufshinweisen.</PageIntro>
    <section className="stat-grid">
      <article><span>Spieler</span><strong>{data.squad.players.length}</strong></article>
      <article><span>Kaderwert</span><strong>{formatMoney(analysis?.summary.squadMarketValue ?? null)}</strong></article>
      <article><span>Gesamtpunkte</span><strong>{formatNumber(analysis?.summary.totalPoints ?? null)}</strong></article>
      <article><span>Auffälliger Status</span><strong>{analysis?.summary.unusualStatusCount ?? 0}</strong></article>
    </section>

    <section className="panel analysis-section">
      <div className="panel-heading"><span>Positionsabdeckung</span><h2>Kaderstruktur</h2></div>
      <div className="position-analysis-grid">{analysis?.positionBreakdown.map((item) => <article key={item.position}>
        <span className={`coverage coverage--${item.coverage}`}>{coverageLabel(item.coverage)}</span>
        <h3>{positionLabel(item.position)}</h3><strong>{item.playerCount} Spieler</strong>
        <small>{formatMoney(item.marketValue)} · {formatNumber(item.totalPoints)} Punkte</small>
      </article>)}</div>
    </section>

    <section className="panel data-section">
      <div className="panel-heading"><span>{visible.length} Treffer</span><h2>Spielerliste</h2></div>
      <div className="filter-bar" aria-label="Kader filtern und sortieren">
        <label>Suche<input type="search" value={filters.query} placeholder="Spieler oder Verein" onChange={(event) => setFilters({ ...filters, query: event.target.value })} /></label>
        <label>Position<select value={filters.position} onChange={(event) => setFilters({ ...filters, position: event.target.value as SquadFilters["position"] })}>
          <option value="all">Alle Positionen</option><option value="goalkeeper">Torwart</option><option value="defender">Abwehr</option><option value="midfielder">Mittelfeld</option><option value="forward">Sturm</option><option value="unknown">Unbekannt</option>
        </select></label>
        <label>Merkmal<select value={filters.flag} onChange={(event) => setFilters({ ...filters, flag: event.target.value as SquadFilters["flag"] })}>
          <option value="all">Alle Spieler</option><option value="unusual_status">Auffälliger Status</option><option value="lined_up">Aktuell aufgestellt</option><option value="on_market">Auf Transfermarkt</option><option value="sale_candidate">Verkaufshinweis</option>
        </select></label>
        <label>Sortierung<select value={filters.sort} onChange={(event) => setFilters({ ...filters, sort: event.target.value as SquadFilters["sort"] })}>
          <option value="points">Punkte absteigend</option><option value="market_value">Marktwert absteigend</option><option value="efficiency">Effizienz absteigend</option><option value="name">Name alphabetisch</option><option value="position">Position</option>
        </select></label>
      </div>
      <div className="player-card-grid">{visible.map(({ player, efficiency, sellCategory }) => <article className="sport-player-card" key={player.id}>
        <PlayerAvatar playerId={player.id} name={player.name} position={player.position} media={playerMediaFromCatalog(data.mediaCatalog, player.id)} allowedDomains={data.mediaCatalog?.allowedDomains} />
        <div className="player-card-title"><h3>{player.name}</h3><p><ClubBadge clubId={player.clubId} clubName={player.clubName} media={clubMediaFromCatalog(data.mediaCatalog, player.clubId, player.clubName)} allowedDomains={data.mediaCatalog?.allowedDomains} /> {player.clubName ?? "Verein unbekannt"} · {positionLabel(player.position)}</p><PlayerDetailTrigger player={player} catalog={data.mediaCatalog} /></div>
        <dl><div><dt>Marktwert</dt><dd>{formatMoney(player.marketValue)}</dd></div><div><dt>Punkte</dt><dd>{formatNumber(player.points)}</dd></div><div><dt>Effizienz</dt><dd>{formatDecimal(efficiency)} P/Mio.</dd></div><div><dt>Status</dt><dd>{player.status ?? "Unbekannt"}</dd></div></dl>
        <div className="card-tags"><span>{player.linedUp ? "Aufgestellt" : "Nicht aufgestellt"}</span><span>{player.onMarket ? "Auf Transfermarkt" : "Nicht auf Transfermarkt"}</span><span>{sellCategoryLabel(sellCategory)}</span></div>
      </article>)}</div>
      {visible.length === 0 && <p className="empty-state">Keine Spieler entsprechen den aktiven Filtern.</p>}
    </section>

    <section className="panel analysis-section">
      <div className="panel-heading"><span>Deterministisch</span><h2>Kaderhinweise</h2></div>
      <div className="insight-grid">{analysis?.insights.map((insight) => <article className={`insight insight--${insight.severity}`} key={insight.code}><span>{insight.severity}</span><h3>{insight.title}</h3><p>{insight.explanation}</p></article>)}</div>
    </section>
  </>;
}
