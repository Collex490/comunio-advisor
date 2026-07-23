import { analyzeSquad, type SquadAnalysisPlayer } from "./squad-analysis.js";
import { finiteMetricOrNull, hasUnusualPlayerStatus, pointsPerMillion } from "./player-metrics.js";

export type BuyCategory = "strong_buy" | "consider" | "neutral" | "avoid" | "unaffordable";
export type SellCategory = "hold" | "consider_sale" | "sale_candidate";
export type RecommendationReason = { code: string; text: string };

export const TRANSFER_MARKET_ANALYSIS_RULES = {
  buyWeights: { points: 25, efficiency: 25, positionNeed: 20, affordability: 20, status: 10 },
  buyThresholds: { strongBuy: 75, consider: 55, neutral: 35 },
  pointsFullScoreAt: 100,
  efficiencyFullScoreAt: 20,
  goodEfficiencyAt: 10,
  highBudgetShareAt: 0.75,
  positionNeedPoints: { thin: 20, sufficient: 8, strong: 0 },
  sellWeights: { lowPoints: 25, lowEfficiency: 20, strongPosition: 15, onMarket: 15, unusualStatus: 10, highValueLowPoints: 15 },
  sellThresholds: { saleCandidate: 60, considerSale: 30 },
  lowPointsAt: 20,
  lowEfficiencyAt: 5,
  highValueShareAt: 0.2
} as const;

type MarketAnalysisPlayer = SquadAnalysisPlayer & { clubName?: string | null };

function uniquePlayers(players: MarketAnalysisPlayer[]): MarketAnalysisPlayer[] {
  const seen = new Set<string>();
  return players.filter((player) => {
    if (seen.has(player.id)) return false;
    seen.add(player.id);
    return true;
  }).map((player) => {
    const marketValue = finiteMetricOrNull(player.marketValue);
    return { ...player, marketValue: marketValue !== null && marketValue >= 0 ? marketValue : null, points: finiteMetricOrNull(player.points) };
  });
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function buyCategory(score: number, affordable: boolean | null, alreadyInSquad: boolean): BuyCategory {
  if (alreadyInSquad) return "neutral";
  if (affordable === false) return "unaffordable";
  if (affordable === null) return "neutral";
  if (score >= TRANSFER_MARKET_ANALYSIS_RULES.buyThresholds.strongBuy) return "strong_buy";
  if (score >= TRANSFER_MARKET_ANALYSIS_RULES.buyThresholds.consider) return "consider";
  if (score >= TRANSFER_MARKET_ANALYSIS_RULES.buyThresholds.neutral) return "neutral";
  return "avoid";
}

export function analyzeTransferMarket(input: {
  squadPlayers: MarketAnalysisPlayer[];
  marketPlayers: MarketAnalysisPlayer[];
  balance: number | null;
}) {
  const squadPlayers = uniquePlayers(input.squadPlayers);
  const marketPlayers = uniquePlayers(input.marketPlayers);
  const balance = finiteMetricOrNull(input.balance);
  const squadIds = new Set(squadPlayers.map(({ id }) => id));
  const marketIds = new Set(marketPlayers.map(({ id }) => id));
  const squadAnalysis = analyzeSquad({ players: squadPlayers, balance, transferMarketPlayerCount: marketPlayers.length });
  const coverageByPosition = new Map(squadAnalysis.positionBreakdown.map((item) => [item.position, item.coverage]));

  const buyRecommendations = marketPlayers.map((player) => {
    const marketValue = player.marketValue;
    const affordable = balance === null || marketValue === null ? null : balance >= 0 && marketValue <= balance;
    const remainingBudget = balance === null || marketValue === null ? null : balance - marketValue;
    const budgetShare = balance === null || marketValue === null || balance < 0
      ? null
      : balance === 0
        ? marketValue === 0 ? 0 : null
        : Math.round((marketValue / balance) * 10_000) / 10_000;
    const playerEfficiency = pointsPerMillion(player);
    const positionCoverage = coverageByPosition.get(player.position) ?? "thin";
    const alreadyInSquad = squadIds.has(player.id);
    const hasUnusualStatus = hasUnusualPlayerStatus(player.status);
    const reasons: RecommendationReason[] = [];

    const pointsComponent = player.points === null ? 0 : Math.min(Math.max(player.points, 0) / TRANSFER_MARKET_ANALYSIS_RULES.pointsFullScoreAt, 1) * TRANSFER_MARKET_ANALYSIS_RULES.buyWeights.points;
    const efficiencyComponent = playerEfficiency === null ? 0 : Math.min(Math.max(playerEfficiency, 0) / TRANSFER_MARKET_ANALYSIS_RULES.efficiencyFullScoreAt, 1) * TRANSFER_MARKET_ANALYSIS_RULES.buyWeights.efficiency;
    const positionComponent = player.position === "unknown" ? 0 : TRANSFER_MARKET_ANALYSIS_RULES.positionNeedPoints[positionCoverage];
    const affordabilityComponent = affordable !== true
      ? 0
      : budgetShare === null || budgetShare <= 0.5
        ? TRANSFER_MARKET_ANALYSIS_RULES.buyWeights.affordability
        : budgetShare <= 0.8 ? 12 : 5;
    const statusComponent = hasUnusualStatus ? 0 : TRANSFER_MARKET_ANALYSIS_RULES.buyWeights.status;
    const score = clampScore(pointsComponent + efficiencyComponent + positionComponent + affordabilityComponent + statusComponent);

    if (alreadyInSquad) reasons.push({ code: "ALREADY_IN_SQUAD", text: "Der Spieler gehört bereits zum eigenen Kader." });
    if (marketValue === null) reasons.push({ code: "MARKET_VALUE_MISSING", text: "Für diesen Spieler ist kein Marktwert synchronisiert." });
    if (balance === null) reasons.push({ code: "BALANCE_MISSING", text: "Ohne synchronisierten Kontostand ist die Bezahlbarkeit nicht bestimmbar." });
    if (affordable === true) reasons.push({ code: "AFFORDABLE", text: "Der Marktwert liegt innerhalb des aktuellen Kontostands." });
    if (affordable === false) reasons.push({ code: "UNAFFORDABLE", text: "Der Marktwert übersteigt den aktuellen Kontostand." });
    if (positionCoverage === "thin" && player.position !== "unknown") reasons.push({ code: "POSITION_NEEDED", text: "Der Spieler verstärkt eine dünn besetzte Position." });
    if (positionCoverage === "strong") reasons.push({ code: "POSITION_STRONG", text: "Diese Position ist bereits stark besetzt; es gibt keinen Bedarfsbonus." });
    if (player.points === null) reasons.push({ code: "POINTS_MISSING", text: "Es ist kein Punktestand synchronisiert." });
    if (playerEfficiency !== null && playerEfficiency >= TRANSFER_MARKET_ANALYSIS_RULES.goodEfficiencyAt) reasons.push({ code: "GOOD_EFFICIENCY", text: "Das vorhandene Punkte-pro-Million-Verhältnis liegt über der konfigurierten Schwelle." });
    if (playerEfficiency === null) reasons.push({ code: "EFFICIENCY_UNAVAILABLE", text: "Ohne positiven Marktwert und Punktestand ist keine Effizienz berechenbar." });
    if (budgetShare !== null && budgetShare > TRANSFER_MARKET_ANALYSIS_RULES.highBudgetShareAt) reasons.push({ code: "HIGH_BUDGET_SHARE", text: "Der Kauf würde einen großen Anteil des verfügbaren Budgets binden." });
    if (hasUnusualStatus) reasons.push({ code: "UNUSUAL_STATUS", text: "Der synchronisierte Status liegt außerhalb der konfigurierten Standardwerte." });

    return {
      player, score, category: buyCategory(score, affordable, alreadyInSquad), affordable,
      scoreComponents: {
        points: Math.round(pointsComponent * 100) / 100,
        efficiency: Math.round(efficiencyComponent * 100) / 100,
        positionNeed: positionComponent,
        affordability: affordabilityComponent,
        status: statusComponent
      },
      remainingBudget, budgetShare, efficiency: playerEfficiency,
      purchaseWithoutSale: affordable, saleRequired: affordable === null ? null : !affordable,
      alreadyInSquad, reasons
    };
  }).sort((left, right) => {
    const categoryOrder: Record<BuyCategory, number> = { strong_buy: 0, consider: 1, neutral: 2, avoid: 3, unaffordable: 4 };
    return categoryOrder[left.category] - categoryOrder[right.category]
      || right.score - left.score
      || (right.player.points ?? Number.NEGATIVE_INFINITY) - (left.player.points ?? Number.NEGATIVE_INFINITY)
      || (left.player.marketValue ?? Number.POSITIVE_INFINITY) - (right.player.marketValue ?? Number.POSITIVE_INFINITY)
      || left.player.name.localeCompare(right.player.name);
  });

  const squadMarketValue = squadPlayers.reduce((sum, player) => sum + (player.marketValue ?? 0), 0);
  const sellRecommendations = squadPlayers.map((player) => {
    const playerEfficiency = pointsPerMillion(player);
    const positionCoverage = coverageByPosition.get(player.position) ?? "thin";
    const isOnMarket = player.onMarket === true || marketIds.has(player.id);
    const hasUnusualStatus = hasUnusualPlayerStatus(player.status);
    const lowPoints = player.points !== null && player.points <= TRANSFER_MARKET_ANALYSIS_RULES.lowPointsAt;
    const lowEfficiency = playerEfficiency !== null && playerEfficiency < TRANSFER_MARKET_ANALYSIS_RULES.lowEfficiencyAt;
    const highValueLowPoints = player.marketValue !== null && squadMarketValue > 0
      && player.marketValue / squadMarketValue >= TRANSFER_MARKET_ANALYSIS_RULES.highValueShareAt && lowPoints;
    const scoreComponents = {
      lowPoints: lowPoints ? TRANSFER_MARKET_ANALYSIS_RULES.sellWeights.lowPoints : 0,
      lowEfficiency: lowEfficiency ? TRANSFER_MARKET_ANALYSIS_RULES.sellWeights.lowEfficiency : 0,
      strongPosition: positionCoverage === "strong" ? TRANSFER_MARKET_ANALYSIS_RULES.sellWeights.strongPosition : 0,
      onMarket: isOnMarket ? TRANSFER_MARKET_ANALYSIS_RULES.sellWeights.onMarket : 0,
      unusualStatus: hasUnusualStatus ? TRANSFER_MARKET_ANALYSIS_RULES.sellWeights.unusualStatus : 0,
      highValueLowPoints: highValueLowPoints ? TRANSFER_MARKET_ANALYSIS_RULES.sellWeights.highValueLowPoints : 0
    };
    let score = Object.values(scoreComponents).reduce((sum, value) => sum + value, 0);
    const reasons: RecommendationReason[] = [];
    if (lowPoints) reasons.push({ code: "LOW_POINTS", text: "Der vorhandene Punktestand liegt unter der konfigurierten Schwelle." });
    if (lowEfficiency) reasons.push({ code: "LOW_EFFICIENCY", text: "Das vorhandene Punkte-pro-Million-Verhältnis liegt unter der konfigurierten Schwelle." });
    if (positionCoverage === "strong") reasons.push({ code: "STRONG_POSITION_COVERAGE", text: "Die Position ist im Kader bereits stark besetzt." });
    if (isOnMarket) reasons.push({ code: "ALREADY_ON_MARKET", text: "Der Spieler ist im synchronisierten Stand bereits auf dem Transfermarkt." });
    if (hasUnusualStatus) reasons.push({ code: "UNUSUAL_STATUS", text: "Der synchronisierte Status liegt außerhalb der konfigurierten Standardwerte." });
    if (highValueLowPoints) reasons.push({ code: "HIGH_VALUE_LOW_POINTS", text: "Ein hoher Anteil des Kaderwerts trifft auf einen Punktestand unter der konfigurierten Schwelle." });
    score = clampScore(score);
    const category: SellCategory = score >= TRANSFER_MARKET_ANALYSIS_RULES.sellThresholds.saleCandidate
      ? "sale_candidate" : score >= TRANSFER_MARKET_ANALYSIS_RULES.sellThresholds.considerSale ? "consider_sale" : "hold";
    if (reasons.length === 0) reasons.push({ code: "NO_SALE_SIGNALS", text: "Die konfigurierten Regeln ergeben derzeit keinen Verkaufshinweis." });
    return { player, score, scoreComponents, category, efficiency: playerEfficiency, alreadyOnMarket: isOnMarket, reasons };
  }).sort((left, right) => {
    const categoryOrder: Record<SellCategory, number> = { sale_candidate: 0, consider_sale: 1, hold: 2 };
    return categoryOrder[left.category] - categoryOrder[right.category] || right.score - left.score || left.player.name.localeCompare(right.player.name);
  });

  return {
    summary: {
      marketPlayerCount: marketPlayers.length,
      affordableCount: buyRecommendations.filter(({ affordable }) => affordable === true).length,
      strongBuyCount: buyRecommendations.filter(({ category }) => category === "strong_buy").length,
      considerCount: buyRecommendations.filter(({ category }) => category === "consider").length,
      unaffordableCount: buyRecommendations.filter(({ category }) => category === "unaffordable").length,
      unknownAffordabilityCount: buyRecommendations.filter(({ affordable }) => affordable === null).length,
      saleCandidateCount: sellRecommendations.filter(({ category }) => category === "sale_candidate").length,
      balance
    },
    dataQuality: {
      missingBalance: balance === null,
      missingMarketValues: marketPlayers.filter(({ marketValue }) => marketValue === null).length,
      missingPoints: marketPlayers.filter(({ points }) => points === null).length
    },
    buyRecommendations,
    sellRecommendations
  };
}
