import { describe, expect, it } from "vitest";
import { analyzeLineup, LINEUP_ANALYSIS_RULES, scoreLineupPlayer, type LineupAnalysisPlayer, type SquadPosition } from "../src/index.js";

function player(id: string, position: SquadPosition, points = 50, overrides: Partial<LineupAnalysisPlayer> = {}): LineupAnalysisPlayer {
  return { id, name: id, position, points, marketValue: 1_000_000, status: "fit", onMarket: false, linedUp: false, ...overrides };
}

function formationSquad(extra: LineupAnalysisPlayer[] = []): LineupAnalysisPlayer[] {
  return [
    player("g1", "goalkeeper"),
    ...Array.from({ length: 5 }, (_, index) => player(`d${index + 1}`, "defender", 50 - index)),
    ...Array.from({ length: 5 }, (_, index) => player(`m${index + 1}`, "midfielder", 50 - index)),
    ...Array.from({ length: 3 }, (_, index) => player(`f${index + 1}`, "forward", 50 - index)),
    ...extra
  ];
}

describe("deterministische Aufstellungsempfehlung", () => {
  it("definiert ausschließlich Formationen mit exakt elf Slots", () => {
    expect(LINEUP_ANALYSIS_RULES.formations.map(({ formation }) => formation)).toEqual(["3-4-3", "3-5-2", "4-3-3", "4-4-2", "4-5-1", "5-3-2", "5-4-1"]);
    for (const rule of LINEUP_ANALYSIS_RULES.formations) expect(rule.goalkeeper + rule.defender + rule.midfielder + rule.forward).toBe(11);
  });

  it("erkennt besetzbare und nicht besetzbare Formationen samt fehlender Position", () => {
    const full = analyzeLineup({ squadPlayers: formationSquad(), currentLineup: null });
    expect(full.summary.formationCount).toBe(7);
    const thin = analyzeLineup({ squadPlayers: formationSquad().filter(({ id }) => id !== "f3"), currentLineup: null });
    expect(thin.alternatives.find(({ formation }) => formation === "3-4-3")).toMatchObject({ available: false, selectedPlayers: [], missingPositions: [{ position: "forward", missing: 1 }] });
  });

  it("wählt pro Position den höchsten Score und nutzt stabile Tie-Breaker", () => {
    const result = analyzeLineup({
      squadPlayers: formationSquad([
        player("high", "forward", 100, { marketValue: 1_000_000 }),
        player("zeta", "midfielder", 50, { name: "Zeta" }),
        player("alpha", "midfielder", 50, { name: "Alpha" })
      ]), currentLineup: null
    });
    expect(result.recommendation?.selectedPlayers.some(({ player }) => player.id === "high")).toBe(true);
    const midfield = result.recommendation?.selectedPlayers.filter(({ player }) => player.position === "midfielder") ?? [];
    expect(midfield.findIndex(({ player }) => player.id === "alpha")).toBeLessThan(midfield.findIndex(({ player }) => player.id === "zeta"));
    expect(result).toEqual(analyzeLineup({ squadPlayers: formationSquad([player("high", "forward", 100), player("zeta", "midfielder", 50, { name: "Zeta" }), player("alpha", "midfielder", 50, { name: "Alpha" })]), currentLineup: null }));
  });

  it("dedupliziert Spieler-IDs und setzt jeden Spieler höchstens einmal ein", () => {
    const squad = formationSquad();
    const result = analyzeLineup({ squadPlayers: [squad[0]!, { ...squad[0]!, name: "Duplicate" }, ...squad.slice(1)], currentLineup: null });
    expect(result.summary.availablePlayerCount).toBe(squad.length);
    const ids = result.recommendation!.selectedPlayers.map(({ player }) => player.id);
    expect(ids).toHaveLength(11);
    expect(new Set(ids).size).toBe(11);
  });

  it("schließt unbekannte Positionen aus und kennzeichnet fehlende Punkte ohne Nullleistung zu erfinden", () => {
    const result = analyzeLineup({ squadPlayers: formationSquad([
      player("unknown", "unknown", 100),
      player("missing-a", "midfielder", 0, { points: null }),
      player("missing-b", "defender", 0, { points: null })
    ]), currentLineup: null });
    expect(result.recommendation?.selectedPlayers.some(({ player }) => player.id === "unknown")).toBe(false);
    expect(result.insights.map(({ code }) => code)).toEqual(expect.arrayContaining(["UNKNOWN_POSITION_EXCLUDED", "MULTIPLE_MISSING_POINTS"]));
    const missing = scoreLineupPlayer(player("missing", "forward", 0, { points: null }));
    expect(missing.scoreComponents.points).toBeNull();
    expect(missing.score).toBe(20);
  });

  it("vermeidet bei Marktwert null oder 0 Divisionen und nicht-finite Ergebnisse", () => {
    expect(scoreLineupPlayer(player("zero", "forward", 40, { marketValue: 0 })).efficiency).toBeNull();
    expect(scoreLineupPlayer(player("null", "forward", 40, { marketValue: null })).efficiency).toBeNull();
    const result = analyzeLineup({ squadPlayers: formationSquad([player("bad", "unknown", 1, { marketValue: Number.POSITIVE_INFINITY, points: Number.NaN })]), currentLineup: null });
    expect(JSON.stringify(result)).not.toMatch(/NaN|Infinity/);
  });

  it("wendet Statusmalus und schwachen Stabilitätsbonus transparent an", () => {
    const fit = scoreLineupPlayer(player("fit", "forward", 40, { linedUp: true }));
    const risk = scoreLineupPlayer(player("risk", "forward", 40, { status: "special-status", linedUp: false }));
    expect(fit.score - risk.score).toBe(LINEUP_ANALYSIS_RULES.scoreWeights.status + LINEUP_ANALYSIS_RULES.scoreWeights.currentLineup);
    expect(risk.scoreComponents.status).toBe(0);
    expect(risk.unusualStatus).toBe(true);
  });

  it("wählt eine Formation deterministisch nach Score und stabiler Reihenfolge", () => {
    const result = analyzeLineup({ squadPlayers: formationSquad(), currentLineup: null });
    expect(result.recommendation?.formation).toBe("3-4-3");
    expect(result.recommendation?.selectedPlayers).toHaveLength(11);
    expect(result.recommendation?.reasons[0]?.code).toBe("BEST_TOTAL_SCORE");
  });

  it("erkennt Spieler rein und raus sowie die aktuelle Formation", () => {
    const squad = formationSquad([player("upgrade", "forward", 100)]);
    const current = [squad[0]!, ...squad.filter(({ position }) => position === "defender").slice(0, 4), ...squad.filter(({ position }) => position === "midfielder").slice(0, 3), ...squad.filter(({ position, id }) => position === "forward" && id !== "upgrade").slice(0, 3)];
    const result = analyzeLineup({ squadPlayers: squad, currentLineup: current });
    expect(result.comparison.currentFormation).toBe("4-3-3");
    expect(result.comparison.currentLineupComplete).toBe(true);
    expect(result.comparison.recommendedIn.map(({ player }) => player.id)).toContain("upgrade");
    expect(result.comparison.recommendedOut.length).toBeGreaterThan(0);
    expect(result.comparison.changeCount).toBeGreaterThan(0);
  });

  it("behandelt unvollständige Aufstellungen und weniger als elf geeignete Spieler offen", () => {
    const few = formationSquad().slice(0, 6);
    const result = analyzeLineup({ squadPlayers: few, currentLineup: few.slice(0, 3) });
    expect(result.recommendation).toBeNull();
    expect(result.comparison).toMatchObject({ available: true, currentLineupComplete: false, currentFormation: null, scoreDifference: null });
    expect(result.insights.map(({ code }) => code)).toEqual(expect.arrayContaining(["NOT_ENOUGH_ELIGIBLE_PLAYERS", "NO_AVAILABLE_FORMATION", "CURRENT_LINEUP_INCOMPLETE"]));
  });

  it("behandelt einen leeren Kader ohne NaN oder erfundene Empfehlung", () => {
    const result = analyzeLineup({ squadPlayers: [], currentLineup: null });
    expect(result.summary).toMatchObject({ availablePlayerCount: 0, eligiblePlayerCount: 0, formationCount: 0, recommendedFormation: null });
    expect(result.recommendation).toBeNull();
    expect(JSON.stringify(result)).not.toMatch(/NaN|Infinity/);
  });
});
