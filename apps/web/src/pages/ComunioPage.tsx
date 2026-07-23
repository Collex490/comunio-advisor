import {
  ComunioBalanceViewResponseSchema,
  ComunioLineupViewResponseSchema,
  ComunioMatchdayViewResponseSchema,
  ComunioSquadViewResponseSchema,
  ComunioStandingsViewResponseSchema,
  ComunioSquadAnalysisResponseSchema,
  ComunioTransferMarketViewResponseSchema,
  ComunioTransferMarketAnalysisResponseSchema,
  ComunioLineupAnalysisResponseSchema
} from "@comunio/contracts";
import { useEffect, useState } from "react";
import { fetchApi } from "../api/client";
import { ErrorState, Loading, PageIntro } from "../components/States";
import { ComunioSessionPanel } from "../components/ComunioSessionPanel";
import {
  COMUNIO_STAT_LABELS,
  buyCategoryLabel,
  coverageLabel,
  formatDecimal,
  formatKickoff,
  formatMoney,
  formatNumber,
  formatPercent,
  matchResult,
  matchStatus,
  positionLabel,
  sortSquadPlayers,
  sellCategoryLabel,
  standingPlace
} from "./comunio-view-model";

export function ComunioPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadComunio>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { loadComunio().then(setData).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Importdaten nicht verfügbar")); }, []);
  return <>
    <PageIntro eyebrow="Read-only Import" title="Comunio-Daten">Nur synchronisierte Daten; diese Ansicht führt keine Comunio-Änderungen aus.</PageIntro>
    <ComunioSessionPanel />
    {error ? <ErrorState message={error} /> : !data ? <Loading /> : <ComunioData data={data} />}
  </>;
}

function ComunioData({ data }: { data: Awaited<ReturnType<typeof loadComunio>> }) {
  const squad = sortSquadPlayers(data.squad.players);
  return <>
    <section className="stat-grid">
      <article><span>Kontostand</span><strong>{formatMoney(data.balance.budget)}</strong></article>
      <article><span>Spieler im Kader</span><strong>{data.squad.players.length}</strong><small>Aktuell synchronisierte Spieler</small></article>
      <article><span>{COMUNIO_STAT_LABELS.marketTitle}</span><strong>{data.market.players.length}</strong><small>{COMUNIO_STAT_LABELS.marketSubtitle}</small></article>
      <article><span>{COMUNIO_STAT_LABELS.matchdayTitle}</span><strong>{data.matchday.matches.length}</strong><small>{COMUNIO_STAT_LABELS.matchdaySubtitle}</small></article>
    </section>

    <section className="panel data-section">
      <div className="panel-heading"><span>Kader</span><h2>Spieler nach Position</h2></div>
      <div className="data-list">{squad.map((player) => <div className="data-row player-row" key={player.id}>
        <span><strong>{player.name}</strong><small>{positionLabel(player.position)} · {player.clubName ?? "Verein unbekannt"}</small></span>
        <span><small>Marktwert</small><strong>{formatMoney(player.marketValue)}</strong></span>
        <span><small>Punkte</small><strong>{formatNumber(player.points)}</strong></span>
        <span><small>Status</small><strong>{player.status ?? "—"}</strong></span>
      </div>)}</div>
    </section>

    <SquadAnalysis analysis={data.analysis} />
    <LineupAnalysis analysis={data.lineupAnalysis} />
    <TransferMarketAnalysis analysis={data.transferAnalysis} />

    <div className="split-grid">
      <section className="panel"><div className="panel-heading"><span>Aktueller Spieltag</span><h2>Partien</h2></div>
        <div className="data-list">{data.matchday.matches.map((match) => <div className="data-row match-row" key={match.id}>
          <span><strong>{match.homeName ?? "Heimteam unbekannt"} – {match.guestName ?? "Auswärtsteam unbekannt"}</strong><small>{formatKickoff(match.kickoff)}</small></span>
          <span><small>{matchStatus(match, data.matchday.finished)}</small><strong>{matchResult(match.homeGoals, match.guestGoals)}</strong></span>
        </div>)}</div>
      </section>
      <section className="panel"><div className="panel-heading"><span>Rangliste</span><h2>Ligatabelle</h2></div>
        <div className="data-list">{data.standings.items.map((item, index) => <div className="data-row standing-row" key={item.remoteUserId}>
          <span><strong>{standingPlace(item.position, index)}. {item.displayName ?? "Anonym"}</strong><small>{formatNumber(item.totalPoints)} Punkte</small></span>
        </div>)}</div>
        {data.standings.items.length === 1 && <p className="panel-note">Derzeit ist nur ein Teilnehmer in dieser Liga.</p>}
      </section>
    </div>
  </>;
}

function LineupAnalysis({ analysis }: { analysis: Awaited<ReturnType<typeof loadComunio>>["lineupAnalysis"] }) {
  const recommendation = analysis.recommendation;
  const grouped = recommendation === null ? [] : (["goalkeeper", "defender", "midfielder", "forward"] as const).map((position) => ({
    position,
    players: recommendation.selectedPlayers.filter(({ player }) => player.position === position)
  }));
  return <section className="panel analysis-section lineup-analysis-section">
    <div className="panel-heading"><span>Deterministisch · keine Aufstellungsänderung</span><h2>Aufstellungsempfehlung</h2></div>
    <div className="analysis-stats">
      <article><small>Empfohlene Formation</small><strong>{analysis.summary.recommendedFormation ?? "Nicht besetzbar"}</strong></article>
      <article><small>Gesamtscore</small><strong>{analysis.summary.totalScore === null ? "—" : `${analysis.summary.totalScore}/1100`}</strong></article>
      <article><small>Besetzbare Formationen</small><strong>{analysis.summary.formationCount}</strong></article>
      <article><small>Geeignete Spieler</small><strong>{analysis.summary.eligiblePlayerCount}</strong></article>
      <article><small>Aktuelle Elf vollständig</small><strong>{analysis.comparison.currentLineupComplete ? "Ja" : "Nein"}</strong></article>
      <article><small>Änderungen rein/raus</small><strong>{analysis.comparison.changeCount ?? "—"}</strong></article>
    </div>

    {recommendation === null ? <p className="data-quality-note">Mit den lokal bekannten Positionen lässt sich derzeit keine unterstützte Formation vollständig besetzen.</p> : <>
      <div className="lineup-reasons">{recommendation.reasons.map((reason) => <span key={reason.code}>{reason.text}</span>)}</div>
      <div className="lineup-position-grid">{grouped.map((group) => <section key={group.position}>
        <h3>{positionLabel(group.position)}</h3>
        {group.players.map((entry) => <article className="lineup-player" key={entry.player.id}>
          <span><strong>{entry.player.name}</strong><small>{entry.player.clubName ?? "Verein unbekannt"}</small></span>
          <span><strong>{entry.score}/100</strong><small>{formatNumber(entry.player.points)} Punkte · {formatDecimal(entry.efficiency)} P/Mio.</small></span>
        </article>)}
      </section>)}</div>
    </>}

    <div className="lineup-comparison">
      <section><h3>Spieler rein</h3>{analysis.comparison.recommendedIn.length === 0 ? <p>Keine.</p> : analysis.comparison.recommendedIn.map(({ player }) => <p key={player.id}>{player.name}</p>)}</section>
      <section><h3>Spieler raus</h3>{analysis.comparison.recommendedOut.length === 0 ? <p>Keine.</p> : analysis.comparison.recommendedOut.map(({ player }) => <p key={player.id}>{player.name}</p>)}</section>
      <section><h3>Vergleich</h3><p>Aktuell: {analysis.comparison.currentFormation ?? "nicht ableitbar"}</p><p>Score-Differenz: {analysis.comparison.scoreDifference ?? "—"}</p></section>
    </div>

    <h3>Alternativformationen</h3>
    <div className="formation-list">{analysis.alternatives.map((formation) => <article key={formation.formation}>
      <strong>{formation.formation}</strong><span>{formation.available ? `${formation.totalScore} Punkte im Modell` : `Nicht besetzbar (${formation.missingPositions.map(({ position, missing }) => `${positionLabel(position)}: ${missing}`).join(", ")})`}</span>
    </article>)}</div>

    <h3>Hinweise</h3>
    <div className="insight-grid">{analysis.insights.map((insight) => <article className={`insight insight--${insight.severity}`} key={insight.code}>
      <span>{insight.severity === "warning" ? "Hinweis" : insight.severity === "positive" ? "Positiv" : "Info"}</span>
      <h4>{insight.title}</h4><p>{insight.explanation}</p>
    </article>)}</div>
  </section>;
}

function TransferMarketAnalysis({ analysis }: { analysis: Awaited<ReturnType<typeof loadComunio>>["transferAnalysis"] }) {
  const buyCandidates = analysis.buyRecommendations.filter((item) => item.category !== "unaffordable" && item.category !== "avoid" && !item.alreadyInSquad).slice(0, 5);
  const unaffordable = analysis.buyRecommendations.filter((item) => item.category === "unaffordable").slice(0, 5);
  const sellCandidates = analysis.sellRecommendations.filter((item) => item.category !== "hold").slice(0, 5);
  return <section className="panel analysis-section market-analysis-section">
    <div className="panel-heading"><span>Deterministisch · keine Marktaktion</span><h2>Transfermarktanalyse</h2></div>
    <div className="analysis-stats">
      <article><small>Marktspieler</small><strong>{analysis.summary.marketPlayerCount}</strong></article>
      <article><small>Finanzierbar</small><strong>{analysis.summary.affordableCount}</strong></article>
      <article><small>Starke Kaufhinweise</small><strong>{analysis.summary.strongBuyCount}</strong></article>
      <article><small>Zu prüfen</small><strong>{analysis.summary.considerCount}</strong></article>
      <article><small>Nicht finanzierbar</small><strong>{analysis.summary.unaffordableCount}</strong></article>
      <article><small>Kontostand</small><strong>{formatMoney(analysis.summary.balance)}</strong></article>
    </div>
    {(analysis.dataQuality.missingBalance || analysis.dataQuality.missingMarketValues > 0 || analysis.dataQuality.missingPoints > 0) && <p className="data-quality-note">
      Datenhinweis: {analysis.dataQuality.missingBalance ? "Kontostand fehlt. " : ""}
      {analysis.dataQuality.missingMarketValues > 0 ? `${analysis.dataQuality.missingMarketValues} Marktwert(e) fehlen. ` : ""}
      {analysis.dataQuality.missingPoints > 0 ? `${analysis.dataQuality.missingPoints} Punktestand/-stände fehlen.` : ""}
    </p>}

    <h3>Top-Kaufempfehlungen</h3>
    <div className="recommendation-grid">{buyCandidates.map((item) => <BuyRecommendation key={item.player.id} item={item} balance={analysis.summary.balance} />)}</div>
    {buyCandidates.length === 0 && <p className="panel-note">Derzeit ergibt sich aus den vorhandenen Daten kein finanzierbarer Kaufkandidat.</p>}

    {unaffordable.length > 0 && <><h3>Nicht finanzierbare Spieler</h3><div className="recommendation-grid">{unaffordable.map((item) => <BuyRecommendation key={item.player.id} item={item} balance={analysis.summary.balance} />)}</div></>}

    <h3>Verkaufshinweise</h3>
    <div className="recommendation-grid">{sellCandidates.map((item) => <article className="analysis-recommendation" key={item.player.id}>
      <span className={`recommendation-category recommendation-category--${item.category}`}>{sellCategoryLabel(item.category)}</span>
      <h4>{item.player.name}</h4><p>{positionLabel(item.player.position)} · Score {item.score}/100</p>
      <ul>{item.reasons.map((reason) => <li key={reason.code}>{reason.text}</li>)}</ul>
    </article>)}</div>
    {sellCandidates.length === 0 && <p className="panel-note">Die Regeln ergeben derzeit keinen konkreten Verkaufskandidaten.</p>}
  </section>;
}

function BuyRecommendation({ item, balance }: {
  item: Awaited<ReturnType<typeof loadComunio>>["transferAnalysis"]["buyRecommendations"][number];
  balance: number | null;
}) {
  return <article className="analysis-recommendation">
    <span className={`recommendation-category recommendation-category--${item.category}`}>{buyCategoryLabel(item.category)}</span>
    <h4>{item.player.name}</h4><p>{positionLabel(item.player.position)} · {item.player.clubName ?? "Verein unbekannt"} · Score {item.score}/100</p>
    <div className="budget-scenario">
      <small>Budget {formatMoney(balance)}</small><small>Marktwert {formatMoney(item.player.marketValue)}</small>
      <small>Restbudget {formatMoney(item.remainingBudget)}</small><small>Budgetanteil {formatPercent(item.budgetShare)}</small>
    </div>
    <ul>{item.reasons.map((reason) => <li key={reason.code}>{reason.text}</li>)}</ul>
  </article>;
}

function SquadAnalysis({ analysis }: { analysis: Awaited<ReturnType<typeof loadComunio>>["analysis"] }) {
  const positions = analysis.positionBreakdown.filter((entry) => entry.position !== "unknown" || entry.playerCount > 0);
  return <section className="panel analysis-section">
    <div className="panel-heading"><span>Regelbasiert · lokale Daten</span><h2>Kaderanalyse</h2></div>
    <div className="analysis-stats">
      <article><small>Gesamtmarktwert</small><strong>{formatMoney(analysis.summary.squadMarketValue)}</strong></article>
      <article><small>Gesamtvermögen</small><strong>{formatMoney(analysis.summary.totalWealth)}</strong></article>
      <article><small>Gesamtpunkte</small><strong>{formatNumber(analysis.summary.totalPoints)}</strong></article>
      <article><small>Ø Punkte pro Spieler</small><strong>{formatDecimal(analysis.summary.averagePoints)}</strong></article>
      <article><small>Spieler auf dem Markt</small><strong>{analysis.summary.transferMarketPlayerCount}</strong></article>
      <article><small>Auffälliger Status</small><strong>{analysis.summary.unusualStatusCount}</strong></article>
    </div>

    <h3>Positionsabdeckung</h3>
    <div className="position-analysis-grid">{positions.map((entry) => <article key={entry.position}>
      <span className={`coverage coverage--${entry.coverage}`}>{coverageLabel(entry.coverage)}</span>
      <h4>{positionLabel(entry.position)}</h4>
      <strong>{entry.playerCount} Spieler</strong>
      <small>{formatMoney(entry.marketValue)} · {formatNumber(entry.totalPoints)} Punkte · Ø {formatDecimal(entry.averagePoints)}</small>
    </article>)}</div>

    <div className="ranking-grid">
      <Ranking title="Top 5 nach Punkten" players={analysis.rankings.topByPoints} value={(player) => `${formatNumber(player.points)} Punkte`} />
      <Ranking title="Top 5 nach Marktwert" players={analysis.rankings.topByMarketValue} value={(player) => formatMoney(player.marketValue)} />
      <Ranking title="Beste Punkte-pro-Million-Effizienz" players={analysis.rankings.topByEfficiency} value={(player) => `${formatDecimal(player.efficiency)} P/Mio.`} />
    </div>

    <h3>Hinweise</h3>
    <div className="insight-grid">{analysis.insights.map((insight) => <article className={`insight insight--${insight.severity}`} key={insight.code}>
      <span>{insight.severity === "warning" ? "Hinweis" : insight.severity === "positive" ? "Positiv" : "Info"}</span>
      <h4>{insight.title}</h4><p>{insight.explanation}</p>
    </article>)}</div>
  </section>;
}

function Ranking({ title, players, value }: {
  title: string;
  players: Awaited<ReturnType<typeof loadComunio>>["analysis"]["rankings"]["topByPoints"];
  value: (player: Awaited<ReturnType<typeof loadComunio>>["analysis"]["rankings"]["topByPoints"][number]) => string;
}) {
  return <section><h3>{title}</h3><div className="data-list">{players.map((player, index) => <div className="data-row ranking-row" key={player.id}>
    <span><strong>{index + 1}. {player.name}</strong><small>{positionLabel(player.position)}</small></span><strong>{value(player)}</strong>
  </div>)}</div></section>;
}

async function loadComunio() {
  const [squad, lineup, market, standings, matchday, balance, analysis, transferAnalysis, lineupAnalysis] = await Promise.all([
    fetchApi("/me/comunio/squad", ComunioSquadViewResponseSchema),
    fetchApi("/me/comunio/lineup", ComunioLineupViewResponseSchema),
    fetchApi("/me/comunio/transfer-market", ComunioTransferMarketViewResponseSchema),
    fetchApi("/me/comunio/standings", ComunioStandingsViewResponseSchema),
    fetchApi("/me/comunio/matchday", ComunioMatchdayViewResponseSchema),
    fetchApi("/me/comunio/balance", ComunioBalanceViewResponseSchema),
    fetchApi("/me/comunio/analysis/squad", ComunioSquadAnalysisResponseSchema),
    fetchApi("/me/comunio/analysis/transfer-market", ComunioTransferMarketAnalysisResponseSchema),
    fetchApi("/me/comunio/analysis/lineup", ComunioLineupAnalysisResponseSchema)
  ]);
  return { squad, lineup, market, standings, matchday, balance, analysis, transferAnalysis, lineupAnalysis };
}
