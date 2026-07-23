import type { ComunioImportedPlayer, MediaCatalogResponse } from "@comunio/contracts";
import { ClubBadge, clubMediaFromCatalog, PlayerAvatar, playerMediaFromCatalog } from "./MediaFallbacks";
import { PlayerDetailTrigger } from "./PlayerDetailDrawer";
import { deriveFormation, formationRows } from "../pages/formationLayout";
import { formatMoney, formatNumber, positionLabel } from "../pages/comunio-view-model";

type FormationEntry = { player: ComunioImportedPlayer; score?: number | null };

export function FormationPitch({ entries, formation, catalog }: { entries: FormationEntry[]; formation?: string | null; catalog: MediaCatalogResponse | null }) {
  const players = entries.map(({ player }) => player);
  const rows = formationRows(players);
  return <section className="formation-matchday" aria-label="Premium-Aufstellung">
    <div className="formation-pitch-heading"><span>Matchday-Aufstellung</span><strong>{deriveFormation(players, formation)}</strong></div>
    <div className="formation-pitch">
      <div className="pitch-markings" aria-hidden="true"><span className="pitch-box pitch-box--top"/><span className="pitch-box pitch-box--bottom"/><span className="pitch-circle"/><span className="pitch-dot pitch-dot--top"/><span className="pitch-dot pitch-dot--bottom"/></div>
      <div className="formation-rows">{rows.map((row) => <div className={`formation-row formation-row--${row.position}`} key={row.position}>{row.players.map((player) => <FormationPlayerCard key={player.id} entry={entries.find((entry) => entry.player.id === player.id)!} catalog={catalog} />)}</div>)}</div>
    </div>
  </section>;
}

function FormationPlayerCard({ entry, catalog }: { entry: FormationEntry; catalog: MediaCatalogResponse | null }) {
  const { player, score } = entry;
  const label = `${player.name} · ${positionLabel(player.position)}`;
  return <article className="formation-player-card" tabIndex={0} title={`${player.name} · ${player.clubName ?? "Verein unbekannt"} · ${positionLabel(player.position)} · Marktwert ${formatMoney(player.marketValue)} · Punkte ${formatNumber(player.points)}`} aria-label={label}>
    <PlayerAvatar playerId={player.id} name={player.name} position={player.position} size="small" media={playerMediaFromCatalog(catalog, player.id)} allowedDomains={catalog?.allowedDomains} />
    <ClubBadge clubId={player.clubId} clubName={player.clubName} size="small" media={clubMediaFromCatalog(catalog, player.clubId, player.clubName)} allowedDomains={catalog?.allowedDomains} />
    <strong>{shortName(player.name)}</strong><small>{positionLabel(player.position)} · {formatMoney(player.marketValue)}</small><small>{formatNumber(player.points)} P{score === undefined || score === null ? "" : ` · ${score}/100`}</small><PlayerDetailTrigger player={player} catalog={catalog} />
  </article>;
}

function shortName(name: string): string {
  const value = name.trim();
  return value.length > 18 ? `${value.slice(0, 16).trimEnd()}…` : value;
}

export function FormationBench({ players, catalog }: { players: ComunioImportedPlayer[]; catalog: MediaCatalogResponse | null }) {
  return <section className="formation-bench panel" aria-label="Ersatzbank"><div className="panel-heading"><span>Nicht aufgestellt</span><h2>Ersatzbank</h2></div>{players.length === 0 ? <p className="empty-state">Keine weiteren Kaderspieler.</p> : <div className="formation-bench-list">{players.map((player) => <FormationPlayerCard key={player.id} entry={{ player }} catalog={catalog} />)}</div>}</section>;
}
