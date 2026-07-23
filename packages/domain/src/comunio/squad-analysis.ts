import { finiteMetricOrNull, hasUnusualPlayerStatus, HEALTHY_PLAYER_STATUSES, pointsPerMillion } from "./player-metrics.js";

export type SquadPosition = "goalkeeper" | "defender" | "midfielder" | "forward" | "unknown";

export type SquadAnalysisPlayer = {
  id: string;
  name: string;
  position: SquadPosition;
  marketValue: number | null;
  points: number | null;
  status: string | null;
  onMarket: boolean | null;
};

export type PositionCoverage = "thin" | "sufficient" | "strong";
export type InsightSeverity = "info" | "warning" | "positive";

export const SQUAD_ANALYSIS_RULES = {
  positions: {
    goalkeeper: { minimum: 1, strongAt: 2 },
    defender: { minimum: 3, strongAt: 5 },
    midfielder: { minimum: 3, strongAt: 5 },
    forward: { minimum: 2, strongAt: 4 }
  },
  wealthConcentrationShare: 0.35,
  zeroPointsNoticeAt: 2,
  healthyStatuses: HEALTHY_PLAYER_STATUSES
} as const;

const analyzedPositions: SquadPosition[] = ["goalkeeper", "defender", "midfielder", "forward", "unknown"];
const positionNames: Record<SquadPosition, string> = {
  goalkeeper: "Torwart", defender: "Abwehr", midfielder: "Mittelfeld", forward: "Sturm", unknown: "Unbekannt"
};

export type RankedSquadPlayer = SquadAnalysisPlayer & { efficiency: number | null };

export type SquadAnalysis = ReturnType<typeof analyzeSquad>;

function ranked(player: SquadAnalysisPlayer): RankedSquadPlayer {
  return { ...player, efficiency: pointsPerMillion(player) };
}

function coverage(position: SquadPosition, count: number): PositionCoverage {
  if (position === "unknown") return "thin";
  const rule = SQUAD_ANALYSIS_RULES.positions[position];
  if (count < rule.minimum) return "thin";
  if (count >= rule.strongAt) return "strong";
  return "sufficient";
}

export function analyzeSquad(input: {
  players: SquadAnalysisPlayer[];
  balance: number | null;
  transferMarketPlayerCount: number;
}) {
  const seenPlayerIds = new Set<string>();
  const players = input.players.filter((player) => {
    if (seenPlayerIds.has(player.id)) return false;
    seenPlayerIds.add(player.id);
    return true;
  })
    .map((player) => ({ ...player, marketValue: finiteMetricOrNull(player.marketValue), points: finiteMetricOrNull(player.points) }));
  const knownPoints = players.flatMap((player) => player.points === null ? [] : [player.points]);
  const squadMarketValue = players.reduce((sum, player) => sum + (player.marketValue ?? 0), 0);
  const totalPoints = knownPoints.reduce((sum, points) => sum + points, 0);
  const balance = finiteMetricOrNull(input.balance);
  const byMarketValue = [...players].filter((player) => player.marketValue !== null)
    .sort((left, right) => right.marketValue! - left.marketValue! || left.name.localeCompare(right.name));
  const byPoints = [...players].filter((player) => player.points !== null)
    .sort((left, right) => right.points! - left.points! || left.name.localeCompare(right.name));
  const byEfficiency = players.map(ranked).filter((player) => player.efficiency !== null)
    .sort((left, right) => right.efficiency! - left.efficiency! || left.name.localeCompare(right.name));
  const unusualStatusPlayers = players.filter((player) => hasUnusualPlayerStatus(player.status));
  const squadPlayersOnMarket = players.filter((player) => player.onMarket === true);
  const zeroPointPlayers = players.filter((player) => player.points === 0);

  const positionBreakdown = analyzedPositions.map((position) => {
    const positionPlayers = players.filter((player) => player.position === position);
    const positionKnownPoints = positionPlayers.flatMap((player) => player.points === null ? [] : [player.points]);
    return {
      position,
      playerCount: positionPlayers.length,
      marketValue: positionPlayers.reduce((sum, player) => sum + (player.marketValue ?? 0), 0),
      totalPoints: positionKnownPoints.reduce((sum, points) => sum + points, 0),
      averagePoints: positionKnownPoints.length === 0 ? null : positionKnownPoints.reduce((sum, points) => sum + points, 0) / positionKnownPoints.length,
      coverage: coverage(position, positionPlayers.length)
    };
  });

  const insights: Array<{ code: string; title: string; explanation: string; severity: InsightSeverity; playerIds?: string[] }> = [];
  if (players.length === 0) {
    insights.push({ code: "SQUAD_EMPTY", title: "Kein Kader vorhanden", explanation: "Der synchronisierte Kader enthält derzeit keine Spieler.", severity: "warning" });
  } else {
    for (const item of positionBreakdown.filter((entry) => entry.position !== "unknown")) {
      if (item.coverage === "thin") insights.push({ code: `POSITION_THIN_${item.position.toUpperCase()}`, title: `${positionNames[item.position]} dünn besetzt`, explanation: `Die konfigurierte Mindestbesetzung wird mit ${item.playerCount} Spieler(n) nicht erreicht.`, severity: "warning", playerIds: players.filter((player) => player.position === item.position).map((player) => player.id) });
      if (item.coverage === "strong") insights.push({ code: `POSITION_STRONG_${item.position.toUpperCase()}`, title: `${positionNames[item.position]} zahlenmäßig stark besetzt`, explanation: `${item.playerCount} Spieler erreichen die konfigurierte Schwelle für eine starke Besetzung.`, severity: "positive" });
    }
    const unknownPlayers = players.filter((player) => player.position === "unknown");
    if (unknownPlayers.length > 0) insights.push({ code: "UNKNOWN_POSITIONS", title: "Unbekannte Spielerpositionen", explanation: `Bei ${unknownPlayers.length} Spieler(n) ist keine bekannte Position synchronisiert.`, severity: "warning", playerIds: unknownPlayers.map((player) => player.id) });
    const highest = byMarketValue[0];
    if (highest?.marketValue !== null && squadMarketValue > 0 && highest.marketValue / squadMarketValue >= SQUAD_ANALYSIS_RULES.wealthConcentrationShare) insights.push({ code: "WEALTH_CONCENTRATED", title: "Hohe Wertkonzentration", explanation: "Mindestens 35 % des Kaderwerts stecken in einem einzelnen Spieler.", severity: "info", playerIds: [highest.id] });
    if (zeroPointPlayers.length >= SQUAD_ANALYSIS_RULES.zeroPointsNoticeAt) insights.push({ code: "MULTIPLE_ZERO_POINT_PLAYERS", title: "Mehrere Spieler mit 0 Punkten", explanation: `${zeroPointPlayers.length} Spieler haben einen synchronisierten Punktestand von 0.`, severity: "info", playerIds: zeroPointPlayers.map((player) => player.id) });
    if (squadPlayersOnMarket.length > 0) insights.push({ code: "SQUAD_PLAYERS_ON_MARKET", title: "Kaderspieler auf dem Transfermarkt", explanation: `${squadPlayersOnMarket.length} Spieler aus dem Kader sind aktuell als auf dem Markt markiert.`, severity: "info", playerIds: squadPlayersOnMarket.map((player) => player.id) });
    if (unusualStatusPlayers.length > 0) insights.push({ code: "UNUSUAL_PLAYER_STATUS", title: "Auffälliger Spielerstatus", explanation: `${unusualStatusPlayers.length} Spieler haben einen Status außerhalb der konfigurierten Standardwerte.`, severity: "warning", playerIds: unusualStatusPlayers.map((player) => player.id) });
  }

  return {
    summary: {
      playerCount: players.length,
      squadMarketValue,
      balance,
      totalWealth: balance === null ? null : squadMarketValue + balance,
      totalPoints,
      averagePoints: knownPoints.length === 0 ? null : totalPoints / knownPoints.length,
      playersWithPointsCount: knownPoints.length,
      transferMarketPlayerCount: Number.isFinite(input.transferMarketPlayerCount) ? Math.max(0, Math.trunc(input.transferMarketPlayerCount)) : 0,
      unusualStatusCount: unusualStatusPlayers.length,
      highestMarketValue: byMarketValue[0] ? ranked(byMarketValue[0]) : null,
      topScorer: byPoints[0] ? ranked(byPoints[0]) : null
    },
    positionBreakdown,
    rankings: {
      topByPoints: byPoints.slice(0, 5).map(ranked),
      topByMarketValue: byMarketValue.slice(0, 5).map(ranked),
      topByEfficiency: byEfficiency.slice(0, 5),
      lowestMarketValue: byMarketValue.at(-1) ? ranked(byMarketValue.at(-1)!) : null,
      lowestPoints: byPoints.at(-1) ? ranked(byPoints.at(-1)!) : null
    },
    insights
  };
}
