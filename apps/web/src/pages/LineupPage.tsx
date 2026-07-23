import type { ComunioImportedPlayer, ComunioLineupAnalysisResponse, MediaCatalogResponse } from "@comunio/contracts";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useComunioData } from "../comunio/ComunioDataContext";
import type { ComunioBundle } from "../comunio/comunio-data-loader";
import { ClubBadge, clubMediaFromCatalog, PlayerAvatar, playerMediaFromCatalog } from "../components/MediaFallbacks";
import { ErrorState, Loading, PageIntro } from "../components/States";
import { FormationBench, FormationPitch } from "../components/FormationPitch";
import { PlayerDetailTrigger } from "../components/PlayerDetailDrawer";
import { fullSquadGroups } from "./formationLayout";
import { formatDecimal, formatMoney, formatNumber, positionLabel } from "./comunio-view-model";

const positions = ["goalkeeper", "defender", "midfielder", "forward"] as const;

export function LineupPage() {
  const { data, loading, errors, refreshRemote } = useComunioData();
  const [syncing, setSyncing] = useState(false); const [syncError, setSyncError] = useState<string|null>(null);
  if (loading) return <Loading />;
  if (!data?.lineupAnalysis) return <ErrorState message={errors.lineupAnalysis ?? "Noch keine lokale Aufstellungsanalyse vorhanden."} />;
  const analysis = data.lineupAnalysis;
  const recommendation = analysis.recommendation;
  const currentLineup = <><CurrentComunioLineup data={data} />{recommendation && <><FormationPitch entries={recommendation.selectedPlayers} formation={recommendation.formation} catalog={data.mediaCatalog} /><FormationBench players={recommendation.bench.map(({ player }) => player)} catalog={data.mediaCatalog} /></>}</>;

  return <><PremiumMatchdayView data={data} analysis={analysis} recommendation={recommendation} />
    <div className="legacy-lineup-view">{currentLineup}
    <PageIntro eyebrow="Keine automatische Änderung" title="Aufstellungsempfehlung">Die Empfehlung wird aus den vorhandenen Comunio-Daten abgeleitet und verändert die Comunio-Aufstellung nicht. Die Daten werden automatisch aktualisiert.</PageIntro><button className="button button--secondary" disabled={syncing} onClick={()=>{setSyncing(true);setSyncError(null);void refreshRemote().catch(e=>setSyncError(e instanceof Error?e.message:"Synchronisierung fehlgeschlagen.")).finally(()=>setSyncing(false));}}>{syncing?"Comunio-Daten werden aktualisiert …":"Comunio-Daten aktualisieren"}</button>{syncError&&<p className="state-card state-card--error">{syncError} <button className="text-link" onClick={()=>setSyncError(null)}>Erneut versuchen</button></p>}{data.syncStatus?.run&&<p className="muted">Comunio zuletzt synchronisiert: {data.syncStatus.run.finishedAt?new Date(data.syncStatus.run.finishedAt).toLocaleString("de-DE"):"läuft"}</p>}
    <section className="stat-grid">
      <article><span>Formation</span><strong>{analysis.summary.recommendedFormation ?? "Nicht besetzbar"}</strong></article>
      <article><span>Gesamtscore</span><strong>{analysis.summary.totalScore ?? "—"}</strong></article>
      <article><span>Aktueller Score</span><strong>{analysis.summary.currentLineupScore ?? "—"}</strong></article>
      <article><span>Score-Differenz</span><strong>{analysis.summary.scoreDifference ?? "—"}</strong></article>
      <article><span>Änderungen</span><strong>{analysis.comparison.changeCount ?? "—"}</strong></article>
      <article><span>Besetzbare Formationen</span><strong>{analysis.summary.formationCount}</strong></article>
    </section>

    {!recommendation ? <section className="panel data-section"><h2>Keine Startelf berechenbar</h2><p>Mit den lokal bekannten Positionen ist keine unterstützte Formation vollständig besetzbar.</p></section> : <>
      <section className="panel analysis-section" style={{ display: "none" }}>
        <div className="panel-heading"><span>{recommendation.formation} · exakt elf Spieler</span><h2>Empfohlene Startelf</h2></div>
        <div className="lineup-position-grid">{positions.map((position) => <section key={position}>
          <h3>{positionLabel(position)}</h3>
          {recommendation.selectedPlayers.filter(({ player }) => player.position === position).map((item) => <article className="lineup-player lineup-player--detailed" key={item.player.id}>
            <PlayerAvatar name={item.player.name} position={item.player.position} size="small" media={playerMediaFromCatalog(data.mediaCatalog, item.player.id)} allowedDomains={data.mediaCatalog?.allowedDomains} />
            <span><Link to={`/players/${item.player.id}`}><strong>{item.player.name}</strong></Link><small>{item.player.clubName ?? "Verein unbekannt"} · {formatMoney(item.player.marketValue)}</small></span>
            <span><strong>{item.score}/100</strong><small>{formatNumber(item.player.points)} Punkte · {formatDecimal(item.efficiency)} P/Mio.</small></span>
            <dl className="score-components"><div><dt>Punkte</dt><dd>{item.scoreComponents.points ?? "fehlt"}</dd></div><div><dt>Effizienz</dt><dd>{item.scoreComponents.efficiency ?? "fehlt"}</dd></div><div><dt>Status</dt><dd>{item.scoreComponents.status}</dd></div><div><dt>Stabilität</dt><dd>{item.scoreComponents.currentLineup}</dd></div></dl>
          </article>)}
        </section>)}</div>
        <div className="lineup-reasons">{recommendation.reasons.map((reason) => <span key={reason.code}>{reason.text}</span>)}</div>
        <h3>Bank und nicht berücksichtigte Spieler</h3>
        <div className="bench-list">{recommendation.bench.map((item) => <MediaPlayerLink player={item.player} catalog={data.mediaCatalog} key={item.player.id} />)}{recommendation.bench.length === 0 && <p>Keine weiteren Spieler.</p>}</div>
      </section>
    </>}

    <section className="panel analysis-section">
      <div className="panel-heading"><span>{analysis.comparison.currentFormation ?? "Formation nicht ableitbar"}</span><h2>Vergleich mit aktueller Aufstellung</h2></div>
      {!analysis.comparison.currentLineupComplete && <p className="data-quality-note">Die lokale aktuelle Aufstellung ist unvollständig; es werden keine fehlenden Slots erfunden.</p>}
      <div className="lineup-comparison">
        <section><h3>Spieler rein</h3>{analysis.comparison.recommendedIn.map(({ player }) => <MediaPlayerLink player={player} catalog={data.mediaCatalog} key={player.id} />)}{analysis.comparison.recommendedIn.length === 0 && <p>Keine.</p>}</section>
        <section><h3>Spieler raus</h3>{analysis.comparison.recommendedOut.map(({ player }) => <MediaPlayerLink player={player} catalog={data.mediaCatalog} key={player.id} />)}{analysis.comparison.recommendedOut.length === 0 && <p>Keine.</p>}</section>
        <section><h3>Aktuelle Spieler</h3>{(data.lineup?.players ?? []).map((player) => <MediaPlayerLink player={player} catalog={data.mediaCatalog} key={player.id} />)}{!data.lineup?.players.length && <p>Keine lokale Lineup-View.</p>}</section>
      </div>
    </section>

    <section className="panel analysis-section">
      <div className="panel-heading"><span>Stabile Formationsreihenfolge</span><h2>Alternativen</h2></div>
      <div className="formation-list">{analysis.alternatives.map((formation) => <article key={formation.formation}><strong>{formation.formation}</strong><span>{formation.available ? `Score ${formation.totalScore} · Ø ${formation.averageScore}` : `Nicht besetzbar: ${formation.missingPositions.map(({ position, missing }) => `${positionLabel(position)} ${missing}`).join(", ")}`}</span></article>)}</div>
      <div className="insight-grid">{analysis.insights.map((insight) => <article className={`insight insight--${insight.severity}`} key={insight.code}><span>{insight.severity}</span><h3>{insight.title}</h3><p>{insight.explanation}</p></article>)}</div>
    </section>
  </div></>;
}

function PremiumMatchdayView({ data, analysis, recommendation }: { data: ComunioBundle; analysis: ComunioLineupAnalysisResponse; recommendation: ComunioLineupAnalysisResponse["recommendation"] }) {
  const starters = recommendation?.selectedPlayers ?? [];
  const starterIds = new Set(starters.map(({ player }) => player.id));
  const benchIds = new Set((recommendation?.bench ?? []).map(({ player }) => player.id));
  const bench = (data.squad?.players ?? []).filter((player) => !starterIds.has(player.id));
  const groups = fullSquadGroups(data.squad?.players ?? [], starterIds, benchIds).map(({ position, players }) => ({ position, players: players.map(({ player }) => player) }));
  return <main className="premium-matchday"><header className="premium-matchday-header"><span>Live-Daten aus Comunio</span><h1>Aktuell bei Comunio</h1></header>
    <section className="matchday-summary" aria-label="Matchday-Zusammenfassung"><article><small>Formation</small><strong>{analysis.summary.recommendedFormation ?? "Nicht ableitbar"}</strong></article><article><small>Aufgestellte Spieler</small><strong>{starters.length} / 11</strong></article><article><small>Gesamtmarktwert</small><strong>{formatMoney(data.squadAnalysis?.summary.squadMarketValue ?? null)}</strong></article></section>
    {recommendation ? <FormationPitch entries={recommendation.selectedPlayers} formation={recommendation.formation} catalog={data.mediaCatalog} /> : <section className="panel empty-state">Keine vollständige Startelf verfügbar.</section>}
    <FormationBench players={bench} catalog={data.mediaCatalog} />
    <section className="panel full-squad-section"><div className="panel-heading"><span>Alle synchronisierten Spieler</span><h2>Vollständiger Kader</h2></div>{groups.map(({ position, players }) => <section className="full-squad-group" key={position}><h3>{positionLabel(position)}</h3><div className="full-squad-list">{players.map((player) => <article key={player.id}><PlayerAvatar playerId={player.id} name={player.name} position={player.position} size="small" media={playerMediaFromCatalog(data.mediaCatalog, player.id)} allowedDomains={data.mediaCatalog?.allowedDomains} /><ClubBadge clubId={player.clubId} clubName={player.clubName} size="small" media={clubMediaFromCatalog(data.mediaCatalog, player.clubId, player.clubName)} allowedDomains={data.mediaCatalog?.allowedDomains} /><span title={player.name}><strong>{player.name}</strong><small>{positionLabel(player.position)} · {formatMoney(player.marketValue)} · {formatNumber(player.points)} P</small><small>{localLineupAdvice(player)}</small></span></article>)}</div></section>)}</section>
  </main>;
}

function CurrentComunioLineup({ data }: { data: ComunioBundle }) {
  const lineup=data.lineup; if(!lineup)return <section className="panel analysis-section"><div className="panel-heading"><span>Live-Daten aus Comunio</span><h2>Aktuell bei Comunio</h2></div><p className="data-quality-note">Die aktuelle Comunio-Aufstellung konnte nicht vollständig geladen werden.</p></section>;
  const ids=new Set(lineup.players.map(player=>String(player.id))), nonStarters=(data.squad?.players??[]).filter(player=>!ids.has(String(player.id)));
  return <section className="panel analysis-section current-lineup" aria-label="Aktuelle Comunio-Aufstellung"><div className="panel-heading"><span>Live-Daten aus Comunio</span><h2>Aktuell bei Comunio</h2></div><p className="muted">Formation: {formatCurrentFormation(lineup.tactic,lineup.players)} · {lineup.players.length} Starter geladen</p><div className="lineup-position-grid">{positions.map(position=><section key={position}><h3>{positionLabel(position)}</h3>{lineup.players.filter(player=>player.position===position).map(player=><article className="lineup-player lineup-player--detailed" key={String(player.id)}><PlayerAvatar name={player.name} position={player.position} size="small" media={playerMediaFromCatalog(data.mediaCatalog,player.id)} allowedDomains={data.mediaCatalog?.allowedDomains}/><span><strong>{player.name}</strong><small><ClubBadge clubName={player.clubName} media={clubMediaFromCatalog(data.mediaCatalog,player.clubId,player.clubName)} allowedDomains={data.mediaCatalog?.allowedDomains}/> {player.clubName??"Verein unbekannt"} · {formatMoney(player.marketValue)}</small></span><span className="lineup-status lineup-status--starter">AUFGESTELLT</span><PlayerDetailTrigger player={player} catalog={data.mediaCatalog} /></article>)}</section>)}</div><h3>Nicht aufgestellt</h3><div className="bench-list">{nonStarters.map(player=><div className="media-player-link" key={String(player.id)}><PlayerAvatar name={player.name} position={player.position} size="small" media={playerMediaFromCatalog(data.mediaCatalog,player.id)} allowedDomains={data.mediaCatalog?.allowedDomains}/><span>{player.name}<small>Nicht aufgestellt</small></span><PlayerDetailTrigger player={player} catalog={data.mediaCatalog} /></div>)}{nonStarters.length===0&&<p>Alle bekannten Kaderspieler sind aufgestellt.</p>}</div></section>;
}

function formatCurrentFormation(tactic: unknown, players: ComunioImportedPlayer[]): string { if(typeof tactic === "string"&&tactic.trim()) return tactic; const counts=["goalkeeper","defender","midfielder","forward"].map(position=>players.filter(player=>player.position===position).length); return counts[0]===1&&counts.slice(1).some(Boolean)?counts.slice(1).join("-"):"Formation nicht eindeutig verfügbar"; }

export function localLineupAdvice(player: ComunioImportedPlayer): "Aufstellen" | "Eher aufstellen" | "Unsicher" | "Eher Bank" | "Nicht aufstellen" | "Unzureichende Daten" {
  const status = (player.status ?? player.matchStatus ?? "").toLowerCase();
  if (status && !["fit", "active", "ok"].some((value) => status.includes(value))) return "Nicht aufstellen";
  if (player.points === null && player.averagePoints === null && player.matchdayPoints === null && player.livePoints === null) return "Unzureichende Daten";
  const average = player.averagePoints ?? null;
  const recent = player.matchdayPoints ?? player.lastPoints ?? player.livePoints ?? null;
  if (player.linedUp === true && ((average !== null && average >= 4) || (recent !== null && recent >= 4) || (player.points !== null && player.points >= 50))) return "Aufstellen";
  if ((average !== null && average >= 3) || (recent !== null && recent >= 3) || (player.points !== null && player.points >= 35)) return "Eher aufstellen";
  if ((average !== null && average <= 1) || (recent !== null && recent <= 0) || (player.points !== null && player.points < 10)) return "Eher Bank";
  return "Unsicher";
}

function MediaPlayerLink({ player, catalog }: { player: ComunioImportedPlayer; catalog: MediaCatalogResponse | null }) {
  return <div className="media-player-link"><PlayerAvatar name={player.name} position={player.position} size="small" media={playerMediaFromCatalog(catalog, player.id)} allowedDomains={catalog?.allowedDomains} /><span>{player.name}</span><PlayerDetailTrigger player={player} catalog={catalog} /></div>;
}
