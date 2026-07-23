import type { ComunioImportedPlayer } from "@comunio/contracts";

export type FormationPosition = "goalkeeper" | "defender" | "midfielder" | "forward" | "unknown";
export type FormationRow = { position: FormationPosition; players: ComunioImportedPlayer[] };
export type SquadStatus = "starter" | "bench" | "not_selected";
export type FullSquadPlayer = { player: ComunioImportedPlayer; status: SquadStatus };

const order: FormationPosition[] = ["goalkeeper", "defender", "midfielder", "forward", "unknown"];

export function groupPlayersByPosition(players: ComunioImportedPlayer[]): FormationRow[] {
  return order.map((position) => ({ position, players: players.filter((player) => player.position === position) })).filter(({ players }) => players.length > 0);
}

export function deriveFormation(players: ComunioImportedPlayer[], supplied: string | null | undefined): string {
  if (supplied?.trim()) return supplied.trim();
  const rows = groupPlayersByPosition(players);
  const goalkeeper = rows.find((row) => row.position === "goalkeeper")?.players.length ?? 0;
  const counts = ["defender", "midfielder", "forward"].map((position) => rows.find((row) => row.position === position)?.players.length ?? 0);
  return goalkeeper === 1 && counts.some((count) => count > 0) ? counts.join("-") : "Formation nicht eindeutig";
}

export function formationRows(players: ComunioImportedPlayer[]): FormationRow[] {
  const rows = groupPlayersByPosition(players);
  const known = rows.filter((row) => row.position !== "unknown");
  return known.length > 0 ? known : [{ position: "unknown", players }];
}

export function fullSquadGroups(players: ComunioImportedPlayer[], starterIds: ReadonlySet<string>, benchIds: ReadonlySet<string>): Array<{ position: FormationPosition; players: FullSquadPlayer[] }> {
  const unique = new Map<string, ComunioImportedPlayer>();
  for (const player of players) if (!unique.has(player.id)) unique.set(player.id, player);
  const rank: Record<SquadStatus, number> = { starter: 0, bench: 1, not_selected: 2 };
  return order.map((position) => ({ position, players: [...unique.values()].filter((player) => player.position === position).map((player) => ({ player, status: starterIds.has(player.id) ? "starter" : benchIds.has(player.id) ? "bench" : "not_selected" as SquadStatus })).sort((a, b) => rank[a.status] - rank[b.status] || a.player.name.localeCompare(b.player.name, "de")) })).filter(({ players: grouped }) => grouped.length > 0);
}
