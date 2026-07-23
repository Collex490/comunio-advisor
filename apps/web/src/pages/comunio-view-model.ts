import type {
  ComunioImportedPlayer,
  ComunioLineupAnalysisResponse,
  ComunioSquadAnalysisResponse,
  ComunioTransferMarketAnalysisResponse
} from "@comunio/contracts";

export const COMUNIO_STAT_LABELS = {
  marketTitle: "Spieler auf dem Transfermarkt",
  marketSubtitle: "Aktuell angebotene Spieler",
  matchdayTitle: "Partien am Spieltag",
  matchdaySubtitle: "Begegnungen des aktuellen Spieltags"
} as const;

const positionOrder: Record<ComunioImportedPlayer["position"], number> = {
  goalkeeper: 0, defender: 1, midfielder: 2, forward: 3, unknown: 4
};

const positionLabels: Record<ComunioImportedPlayer["position"], string> = {
  goalkeeper: "Torwart", defender: "Abwehr", midfielder: "Mittelfeld", forward: "Sturm", unknown: "Unbekannt"
};

export function positionLabel(position: ComunioImportedPlayer["position"]): string {
  return positionLabels[position];
}

export function sortSquadPlayers(players: ComunioImportedPlayer[]): ComunioImportedPlayer[] {
  return [...players].sort((left, right) =>
    positionOrder[left.position] - positionOrder[right.position]
    || (right.points ?? Number.NEGATIVE_INFINITY) - (left.points ?? Number.NEGATIVE_INFINITY)
    || (right.marketValue ?? Number.NEGATIVE_INFINITY) - (left.marketValue ?? Number.NEGATIVE_INFINITY)
    || left.name.localeCompare(right.name, "de")
  );
}

export function formatNumber(value: number | null): string {
  return value === null ? "—" : new Intl.NumberFormat("de-DE").format(value);
}

export function formatMoney(value: number | null): string {
  return value === null ? "—" : new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(value);
}

export function formatDecimal(value: number | null): string {
  return value === null ? "—" : new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 }).format(value);
}

export function coverageLabel(value: "thin" | "sufficient" | "strong"): string {
  return { thin: "Dünn besetzt", sufficient: "Ausreichend besetzt", strong: "Stark besetzt" }[value];
}

export function formatKickoff(value: string | null): string {
  if (value === null) return "Anstoß noch offen";
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

export function matchStatus(match: { started: boolean | null; matchReportPresent: boolean | null }, matchdayFinished: boolean | null): string {
  if (matchdayFinished === true || match.matchReportPresent === true) return "Beendet";
  if (match.started === true) return "Läuft";
  return "Geplant";
}

export function matchResult(homeGoals: number | null, guestGoals: number | null): string {
  return homeGoals !== null && guestGoals !== null ? `${homeGoals}:${guestGoals}` : "—";
}

export function standingPlace(position: number | null, index: number): number {
  return position !== null && position > 0 ? position : index + 1;
}

export function formatPercent(value: number | null): string {
  return value === null ? "—" : new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 1 }).format(value);
}

export function buyCategoryLabel(value: "strong_buy" | "consider" | "neutral" | "avoid" | "unaffordable"): string {
  return { strong_buy: "Starker Kaufhinweis", consider: "Prüfen", neutral: "Neutral", avoid: "Eher vermeiden", unaffordable: "Nicht finanzierbar" }[value];
}

export function sellCategoryLabel(value: "hold" | "consider_sale" | "sale_candidate"): string {
  return { hold: "Halten", consider_sale: "Verkauf prüfen", sale_candidate: "Verkaufskandidat" }[value];
}

export type SquadListItem = {
  player: ComunioImportedPlayer;
  efficiency: number | null;
  sellCategory: "hold" | "consider_sale" | "sale_candidate";
};
export type SquadFilters = {
  query: string;
  position: ComunioImportedPlayer["position"] | "all";
  flag: "all" | "unusual_status" | "lined_up" | "on_market" | "sale_candidate";
  sort: "points" | "market_value" | "efficiency" | "name" | "position";
};

const standardStatuses = new Set(["fit", "available", "active", "ok"]);
export function hasUnusualStatus(status: string | null): boolean {
  return status !== null && !standardStatuses.has(status.trim().toLowerCase());
}

export function filterAndSortSquad(items: SquadListItem[], filters: SquadFilters): SquadListItem[] {
  const query = filters.query.trim().toLocaleLowerCase("de");
  return items.filter(({ player, sellCategory }) => {
    if (filters.position !== "all" && player.position !== filters.position) return false;
    if (query && !`${player.name} ${player.clubName ?? ""}`.toLocaleLowerCase("de").includes(query)) return false;
    if (filters.flag === "unusual_status" && !hasUnusualStatus(player.status)) return false;
    if (filters.flag === "lined_up" && player.linedUp !== true) return false;
    if (filters.flag === "on_market" && player.onMarket !== true) return false;
    if (filters.flag === "sale_candidate" && sellCategory === "hold") return false;
    return true;
  }).sort((left, right) => {
    const l = left.player;
    const r = right.player;
    if (filters.sort === "points") return (r.points ?? Number.NEGATIVE_INFINITY) - (l.points ?? Number.NEGATIVE_INFINITY) || l.name.localeCompare(r.name, "de");
    if (filters.sort === "market_value") return (r.marketValue ?? Number.NEGATIVE_INFINITY) - (l.marketValue ?? Number.NEGATIVE_INFINITY) || l.name.localeCompare(r.name, "de");
    if (filters.sort === "efficiency") return (right.efficiency ?? Number.NEGATIVE_INFINITY) - (left.efficiency ?? Number.NEGATIVE_INFINITY) || l.name.localeCompare(r.name, "de");
    if (filters.sort === "name") return l.name.localeCompare(r.name, "de");
    return positionOrder[l.position] - positionOrder[r.position] || l.name.localeCompare(r.name, "de");
  });
}

type BuyRecommendation = ComunioTransferMarketAnalysisResponse["buyRecommendations"][number];
export type TransferFilters = {
  affordability: "all" | "affordable" | "unaffordable";
  category: BuyRecommendation["category"] | "all";
  position: ComunioImportedPlayer["position"] | "all";
  club: string;
  status: string;
};

const buyCategoryOrder: Record<BuyRecommendation["category"], number> = { strong_buy: 0, consider: 1, neutral: 2, avoid: 3, unaffordable: 4 };
export function filterAndSortTransfer(items: BuyRecommendation[], filters: TransferFilters): BuyRecommendation[] {
  return items.filter((item) => {
    if (filters.affordability === "affordable" && item.affordable !== true) return false;
    if (filters.affordability === "unaffordable" && item.affordable !== false) return false;
    if (filters.category !== "all" && item.category !== filters.category) return false;
    if (filters.position !== "all" && item.player.position !== filters.position) return false;
    if (filters.club !== "all" && item.player.clubName !== filters.club) return false;
    if (filters.status !== "all" && item.player.status !== filters.status) return false;
    return true;
  }).sort((left, right) => buyCategoryOrder[left.category] - buyCategoryOrder[right.category]
    || right.score - left.score
    || (right.player.points ?? Number.NEGATIVE_INFINITY) - (left.player.points ?? Number.NEGATIVE_INFINITY)
    || (right.efficiency ?? Number.NEGATIVE_INFINITY) - (left.efficiency ?? Number.NEGATIVE_INFINITY)
    || (right.player.marketValue ?? Number.NEGATIVE_INFINITY) - (left.player.marketValue ?? Number.NEGATIVE_INFINITY)
    || left.player.name.localeCompare(right.player.name, "de"));
}

export function topBuyRecommendation(analysis: ComunioTransferMarketAnalysisResponse | null) {
  return analysis?.buyRecommendations.find((item) => item.affordable === true && !item.alreadyInSquad && item.category !== "avoid") ?? null;
}

export function topSellRecommendation(analysis: ComunioTransferMarketAnalysisResponse | null) {
  return analysis?.sellRecommendations.find((item) => item.category !== "hold") ?? null;
}

export type DashboardImportantItem = {
  code: string; title: string; explanation: string; severity: "info" | "warning" | "positive"; source: "squad" | "transfer" | "lineup";
};
export function dashboardImportantItems(
  squad: ComunioSquadAnalysisResponse | null,
  transfer: ComunioTransferMarketAnalysisResponse | null,
  lineup: ComunioLineupAnalysisResponse | null,
  limit = 5
): DashboardImportantItem[] {
  const items: Array<DashboardImportantItem & { priority: number }> = [];
  for (const insight of squad?.insights ?? []) items.push({ ...insight, source: "squad", priority: insight.severity === "warning" ? 0 : 4 });
  const buy = topBuyRecommendation(transfer);
  if (buy) items.push({ code: "TOP_BUY", title: `Kaufhinweis: ${buy.player.name}`, explanation: buy.reasons[0]?.text ?? "Regelbasiert priorisierter finanzierbarer Spieler.", severity: "positive", source: "transfer", priority: 1 });
  const sell = topSellRecommendation(transfer);
  if (sell) items.push({ code: "TOP_SELL", title: `Verkauf prüfen: ${sell.player.name}`, explanation: sell.reasons[0]?.text ?? "Regelbasiert priorisierter Verkaufshinweis.", severity: "warning", source: "transfer", priority: 1 });
  for (const insight of lineup?.insights ?? []) items.push({ ...insight, source: "lineup", priority: insight.severity === "warning" ? 0 : 2 });
  return items.sort((left, right) => left.priority - right.priority || left.code.localeCompare(right.code))
    .slice(0, Math.max(0, limit))
    .map(({ code, title, explanation, severity, source }) => ({ code, title, explanation, severity, source }));
}

export function playerImprovementStatements(item: BuyRecommendation, squad: ComunioImportedPlayer[]): string[] {
  const statements: string[] = [];
  if (item.reasons.some(({ code }) => code === "POSITION_NEEDED")) statements.push("Verstärkt eine aktuell dünn besetzte Position.");
  if (item.reasons.some(({ code }) => code === "POSITION_STRONG")) statements.push("Die Position ist im Kader bereits stark besetzt.");
  const samePosition = squad.filter(({ position }) => position === item.player.position);
  if (item.player.points !== null && samePosition.every(({ points }) => points === null || points <= item.player.points!)) statements.push("Wäre nach vorhandenen Gesamtpunkten der beste Spieler dieser Position.");
  const squadEfficiencies = samePosition.flatMap((player) => player.points !== null && player.marketValue !== null && player.marketValue > 0 ? [player.points / (player.marketValue / 1_000_000)] : []);
  if (item.efficiency !== null && squadEfficiencies.every((value) => value <= item.efficiency!)) statements.push("Hätte die beste bekannte Punkte-pro-Million-Effizienz dieser Position.");
  if (item.reasons.some(({ code }) => code === "HIGH_BUDGET_SHARE")) statements.push("Der Kauf bindet einen hohen Anteil des verfügbaren Budgets.");
  return statements;
}

export function findLocalPlayer(playerId: string, squad: ComunioImportedPlayer[], market: ComunioImportedPlayer[]): ComunioImportedPlayer | null {
  const matches = (player: ComunioImportedPlayer) => player.playerUuid === playerId || player.remotePlayerId === playerId || player.id === playerId;
  return squad.find(matches) ?? market.find(matches) ?? null;
}

export type PositionComparison = {
  comparisonPlayerCount: number;
  pointsRank: number | null;
  marketValueRank: number | null;
  efficiencyRank: number | null;
};

export function positionComparison(player: ComunioImportedPlayer, squad: ComunioImportedPlayer[]): PositionComparison {
  const peers = squad.filter(({ position }) => position === player.position);
  const rank = (selector: (item: ComunioImportedPlayer) => number | null): number | null => {
    const target = selector(player);
    if (target === null || !peers.some(({ id }) => id === player.id)) return null;
    const ranked = peers.filter((item) => selector(item) !== null)
      .sort((left, right) => selector(right)! - selector(left)! || left.name.localeCompare(right.name, "de") || left.id.localeCompare(right.id));
    const index = ranked.findIndex(({ id }) => id === player.id);
    return index < 0 ? null : index + 1;
  };
  const efficiency = (item: ComunioImportedPlayer) => item.points !== null && item.marketValue !== null && item.marketValue > 0
    ? item.points / (item.marketValue / 1_000_000) : null;
  return {
    comparisonPlayerCount: peers.length,
    pointsRank: rank((item) => item.points),
    marketValueRank: rank((item) => item.marketValue),
    efficiencyRank: rank(efficiency)
  };
}
