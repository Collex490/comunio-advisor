import type { ComunioImportedPlayer } from "@comunio/contracts";

export type DrawerStatus = { label: string; tone: "positive" | "neutral" | "warning" };

export function playerDrawerStatuses(player: ComunioImportedPlayer): DrawerStatus[] {
  const statuses: DrawerStatus[] = [];
  if (player.status) statuses.push({ label: player.status, tone: "positive" });
  if (player.linedUp === true) statuses.push({ label: "Aufgestellt", tone: "positive" });
  else if (player.substitute === true) statuses.push({ label: "Ersatzbank", tone: "neutral" });
  if (player.onMarket === true) statuses.push({ label: "Auf dem Transfermarkt", tone: "warning" });
  else if (player.onMarket === false) statuses.push({ label: "Nicht auf Transfermarkt", tone: "neutral" });
  if (player.watched === true) statuses.push({ label: "Beobachtet", tone: "neutral" });
  return statuses;
}

export function pointsPerMillion(player: Pick<ComunioImportedPlayer, "points" | "marketValue">): number | null {
  if (player.points === null || player.marketValue === null || player.marketValue <= 0) return null;
  return player.points / (player.marketValue / 1_000_000);
}
