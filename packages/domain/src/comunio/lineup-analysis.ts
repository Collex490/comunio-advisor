import { finiteMetricOrNull, hasUnusualPlayerStatus, pointsPerMillion } from "./player-metrics.js";
import type { InsightSeverity, SquadAnalysisPlayer, SquadPosition } from "./squad-analysis.js";

type FormationPosition = Exclude<SquadPosition, "unknown">;
export type LineupAnalysisPlayer = SquadAnalysisPlayer & {
  clubId?: string | null;
  clubName?: string | null;
  linedUp: boolean | null;
};

export const LINEUP_ANALYSIS_RULES = {
  formations: [
    { formation: "3-4-3", goalkeeper: 1, defender: 3, midfielder: 4, forward: 3 },
    { formation: "3-5-2", goalkeeper: 1, defender: 3, midfielder: 5, forward: 2 },
    { formation: "4-3-3", goalkeeper: 1, defender: 4, midfielder: 3, forward: 3 },
    { formation: "4-4-2", goalkeeper: 1, defender: 4, midfielder: 4, forward: 2 },
    { formation: "4-5-1", goalkeeper: 1, defender: 4, midfielder: 5, forward: 1 },
    { formation: "5-3-2", goalkeeper: 1, defender: 5, midfielder: 3, forward: 2 },
    { formation: "5-4-1", goalkeeper: 1, defender: 5, midfielder: 4, forward: 1 }
  ],
  scoreWeights: { points: 55, efficiency: 20, status: 20, currentLineup: 5 },
  pointsFullScoreAt: 100,
  efficiencyFullScoreAt: 20,
  multipleMissingPointsAt: 2,
  strongLineupDifferenceAt: 6
} as const;

type FormationRule = typeof LINEUP_ANALYSIS_RULES.formations[number];
type ScoredPlayer = ReturnType<typeof scoreLineupPlayer>;
type Insight = { code: string; severity: InsightSeverity; title: string; explanation: string; playerIds?: string[] };

const positions: FormationPosition[] = ["goalkeeper", "defender", "midfielder", "forward"];

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function uniquePlayers<T extends { id: string }>(players: T[]): T[] {
  const seen = new Set<string>();
  return players.filter(({ id }) => !seen.has(id) && Boolean(seen.add(id)));
}

export function scoreLineupPlayer(player: LineupAnalysisPlayer) {
  const points = finiteMetricOrNull(player.points);
  const marketValueValue = finiteMetricOrNull(player.marketValue);
  const marketValue = marketValueValue !== null && marketValueValue >= 0 ? marketValueValue : null;
  const efficiency = pointsPerMillion({ points, marketValue });
  const unusualStatus = hasUnusualPlayerStatus(player.status);
  const pointsComponent = points === null ? null : round(Math.min(Math.max(points, 0) / LINEUP_ANALYSIS_RULES.pointsFullScoreAt, 1) * LINEUP_ANALYSIS_RULES.scoreWeights.points);
  const efficiencyComponent = efficiency === null ? null : round(Math.min(Math.max(efficiency, 0) / LINEUP_ANALYSIS_RULES.efficiencyFullScoreAt, 1) * LINEUP_ANALYSIS_RULES.scoreWeights.efficiency);
  const statusComponent = unusualStatus ? 0 : LINEUP_ANALYSIS_RULES.scoreWeights.status;
  const currentLineupComponent = player.linedUp === true ? LINEUP_ANALYSIS_RULES.scoreWeights.currentLineup : 0;
  const score = Math.max(0, Math.min(100, Math.round((pointsComponent ?? 0) + (efficiencyComponent ?? 0) + statusComponent + currentLineupComponent)));
  return {
    player: { ...player, points, marketValue },
    score,
    efficiency,
    unusualStatus,
    scoreComponents: { points: pointsComponent, efficiency: efficiencyComponent, status: statusComponent, currentLineup: currentLineupComponent }
  };
}

function comparePlayers(left: ScoredPlayer, right: ScoredPlayer): number {
  return right.score - left.score
    || (right.player.points ?? Number.NEGATIVE_INFINITY) - (left.player.points ?? Number.NEGATIVE_INFINITY)
    || (right.efficiency ?? Number.NEGATIVE_INFINITY) - (left.efficiency ?? Number.NEGATIVE_INFINITY)
    || (right.player.marketValue ?? Number.NEGATIVE_INFINITY) - (left.player.marketValue ?? Number.NEGATIVE_INFINITY)
    || left.player.name.localeCompare(right.player.name)
    || left.player.id.localeCompare(right.player.id);
}

function evaluateFormation(rule: FormationRule, players: ScoredPlayer[]) {
  const missingPositions = positions.flatMap((position) => {
    const available = players.filter(({ player }) => player.position === position).length;
    const required = rule[position];
    return available < required ? [{ position, required, available, missing: required - available }] : [];
  });
  const available = missingPositions.length === 0;
  const selectedPlayers = available
    ? positions.flatMap((position) => players.filter(({ player }) => player.position === position).sort(comparePlayers).slice(0, rule[position]))
    : [];
  const selectedIds = new Set(selectedPlayers.map(({ player }) => player.id));
  const bench = players.filter(({ player }) => !selectedIds.has(player.id)).sort(comparePlayers);
  const knownPoints = selectedPlayers.flatMap(({ player }) => player.points === null ? [] : [player.points]);
  const knownMarketValues = selectedPlayers.flatMap(({ player }) => player.marketValue === null ? [] : [player.marketValue]);
  const efficiencies = selectedPlayers.flatMap(({ efficiency }) => efficiency === null ? [] : [efficiency]);
  const totalScore = available ? selectedPlayers.reduce((sum, player) => sum + player.score, 0) : null;
  return {
    formation: rule.formation,
    available,
    required: { goalkeeper: rule.goalkeeper, defender: rule.defender, midfielder: rule.midfielder, forward: rule.forward },
    selectedPlayers,
    bench,
    totalScore,
    averageScore: totalScore === null ? null : round(totalScore / 11),
    totalPoints: available ? knownPoints.reduce((sum, value) => sum + value, 0) : null,
    playersWithPointsCount: knownPoints.length,
    totalMarketValue: available ? knownMarketValues.reduce((sum, value) => sum + value, 0) : null,
    averageEfficiency: available && efficiencies.length > 0 ? round(efficiencies.reduce((sum, value) => sum + value, 0) / efficiencies.length) : null,
    unusualStatusCount: selectedPlayers.filter(({ unusualStatus }) => unusualStatus).length,
    missingPositions
  };
}

function compareFormations(left: ReturnType<typeof evaluateFormation>, right: ReturnType<typeof evaluateFormation>): number {
  return (right.totalScore ?? Number.NEGATIVE_INFINITY) - (left.totalScore ?? Number.NEGATIVE_INFINITY)
    || left.unusualStatusCount - right.unusualStatusCount
    || (right.totalPoints ?? Number.NEGATIVE_INFINITY) - (left.totalPoints ?? Number.NEGATIVE_INFINITY)
    || (right.averageEfficiency ?? Number.NEGATIVE_INFINITY) - (left.averageEfficiency ?? Number.NEGATIVE_INFINITY)
    || LINEUP_ANALYSIS_RULES.formations.findIndex(({ formation }) => formation === left.formation)
      - LINEUP_ANALYSIS_RULES.formations.findIndex(({ formation }) => formation === right.formation);
}

function inferFormation(players: LineupAnalysisPlayer[]): string | null {
  if (players.length !== 11) return null;
  const counts = Object.fromEntries(positions.map((position) => [position, players.filter((player) => player.position === position).length])) as Record<FormationPosition, number>;
  return LINEUP_ANALYSIS_RULES.formations.find((rule) => positions.every((position) => rule[position] === counts[position]))?.formation ?? null;
}

function recommendationReasons(recommendation: ReturnType<typeof evaluateFormation>, availableCount: number, comparisonChangeCount: number | null, unknownCount: number) {
  const reasons = [{ code: "BEST_TOTAL_SCORE", text: "Diese Formation erzielt nach den definierten Regeln den höchsten Gesamtscore." }];
  if (availableCount === 1) reasons.push({ code: "ONLY_AVAILABLE_FORMATION", text: "Dies ist die einzige mit dem aktuellen Kader vollständig besetzbare Formation." });
  if (recommendation.required.midfielder >= 4) reasons.push({ code: "STRONG_MIDFIELD", text: "Die Formation nutzt mindestens vier der bestbewerteten Mittelfeldspieler." });
  if (recommendation.required.forward >= 3) reasons.push({ code: "STRONG_ATTACK", text: "Die Formation nutzt drei der bestbewerteten Stürmer." });
  if (comparisonChangeCount !== null && comparisonChangeCount > 0) reasons.push({ code: "CURRENT_LINEUP_DIFFERS", text: "Die empfohlene Elf unterscheidet sich von der lokal gespeicherten Aufstellung." });
  if (unknownCount > 0) reasons.push({ code: "UNKNOWN_POSITION_EXCLUDED", text: "Spieler mit unbekannter Position konnten keinem regulären Slot zugeordnet werden." });
  return reasons;
}

export function analyzeLineup(input: { squadPlayers: LineupAnalysisPlayer[]; currentLineup: LineupAnalysisPlayer[] | null }) {
  const squadPlayers = uniquePlayers(input.squadPlayers).map(scoreLineupPlayer);
  const currentLineup = input.currentLineup === null ? null : uniquePlayers(input.currentLineup);
  const formationResults = LINEUP_ANALYSIS_RULES.formations.map((rule) => evaluateFormation(rule, squadPlayers));
  const availableFormations = formationResults.filter(({ available }) => available).sort(compareFormations);
  const recommendationBase = availableFormations[0] ?? null;
  const recommendedIds = new Set(recommendationBase?.selectedPlayers.map(({ player }) => player.id) ?? []);
  const currentIds = new Set(currentLineup?.map(({ id }) => id) ?? []);
  const recommendedIn = recommendationBase?.selectedPlayers.filter(({ player }) => !currentIds.has(player.id)) ?? [];
  const currentScored = currentLineup?.map(scoreLineupPlayer) ?? [];
  const recommendedOut = currentScored.filter(({ player }) => !recommendedIds.has(player.id));
  const changeCount = currentLineup === null || recommendationBase === null ? null : recommendedIn.length + recommendedOut.length;
  const currentFormation = currentLineup === null ? null : inferFormation(currentLineup);
  const currentLineupComplete = currentLineup !== null && currentLineup.length === 11 && currentFormation !== null;
  const currentLineupScore = currentLineup === null ? null : currentScored.reduce((sum, player) => sum + player.score, 0);
  const scoreDifference = recommendationBase !== null && currentLineupComplete && currentLineupScore !== null ? recommendationBase.totalScore! - currentLineupScore : null;
  const unknownPlayers = squadPlayers.filter(({ player }) => player.position === "unknown");
  const missingPointsPlayers = squadPlayers.filter(({ player }) => player.points === null);
  const comparison = { available: currentLineup !== null, currentFormation, currentLineupComplete, recommendedIn, recommendedOut, changeCount, currentLineupScore, scoreDifference };
  const recommendation = recommendationBase === null ? null : {
    ...recommendationBase,
    reasons: recommendationReasons(recommendationBase, availableFormations.length, changeCount, unknownPlayers.length)
  };
  const insights: Insight[] = [];
  if (squadPlayers.filter(({ player }) => player.position !== "unknown").length < 11) insights.push({ code: "NOT_ENOUGH_ELIGIBLE_PLAYERS", severity: "warning", title: "Weniger als elf einsetzbare Spieler", explanation: "Der lokale Kader enthält weniger als elf Spieler mit bekannter Position." });
  if (recommendation === null) insights.push({ code: "NO_AVAILABLE_FORMATION", severity: "warning", title: "Keine Formation besetzbar", explanation: "Keine unterstützte Formation lässt sich mit den bekannten Positionen vollständig besetzen." });
  const statusRisks = recommendation?.selectedPlayers.filter(({ unusualStatus }) => unusualStatus) ?? [];
  if (statusRisks.length > 0) insights.push({ code: "RECOMMENDED_STATUS_RISK", severity: "warning", title: "Auffälliger Status in der Empfehlung", explanation: `${statusRisks.length} empfohlene Spieler haben einen Status außerhalb der konfigurierten Standardwerte.`, playerIds: statusRisks.map(({ player }) => player.id) });
  if (unknownPlayers.length > 0) insights.push({ code: "UNKNOWN_POSITION_EXCLUDED", severity: "warning", title: "Unbekannte Position ausgeschlossen", explanation: `${unknownPlayers.length} Spieler konnten keinem Formationsslot zugeordnet werden.`, playerIds: unknownPlayers.map(({ player }) => player.id) });
  if (recommendation !== null && positions.some((position) => squadPlayers.filter(({ player }) => player.position === position).length === recommendation.required[position])) insights.push({ code: "FORMATION_NARROWLY_FILLED", severity: "info", title: "Formation knapp besetzbar", explanation: "Mindestens eine Position ist nur mit exakt der benötigten Spielerzahl besetzt." });
  if (missingPointsPlayers.length >= LINEUP_ANALYSIS_RULES.multipleMissingPointsAt) insights.push({ code: "MULTIPLE_MISSING_POINTS", severity: "info", title: "Mehrere Punktestände fehlen", explanation: `${missingPointsPlayers.length} Spieler werden ohne erfundenen Punktestand bewertet.`, playerIds: missingPointsPlayers.map(({ player }) => player.id) });
  if (currentLineup !== null && !currentLineupComplete) insights.push({ code: "CURRENT_LINEUP_INCOMPLETE", severity: "info", title: "Aktuelle Aufstellung unvollständig", explanation: "Die lokale Aufstellung enthält keine vollständig ableitbare unterstützte Formation." });
  if (changeCount !== null && changeCount >= LINEUP_ANALYSIS_RULES.strongLineupDifferenceAt) insights.push({ code: "CURRENT_LINEUP_DIFFERS_STRONGLY", severity: "info", title: "Deutlicher Aufstellungsunterschied", explanation: `${changeCount} Ein- oder Auswechslungen trennen die lokale Aufstellung von der Empfehlung.` });
  if (recommendation !== null && statusRisks.length === 0) insights.push({ code: "LINEUP_RECOMMENDATION_AVAILABLE", severity: "positive", title: "Aufstellung berechnet", explanation: "Eine vollständige Empfehlung ohne auffälligen Status in der Startelf ist verfügbar." });

  return {
    summary: {
      availablePlayerCount: squadPlayers.length,
      eligiblePlayerCount: squadPlayers.length - unknownPlayers.length,
      formationCount: availableFormations.length,
      recommendedFormation: recommendation?.formation ?? null,
      totalScore: recommendation?.totalScore ?? null,
      currentLineupScore,
      scoreDifference
    },
    recommendation,
    alternatives: formationResults.filter(({ formation }) => formation !== recommendation?.formation),
    comparison,
    insights
  };
}
