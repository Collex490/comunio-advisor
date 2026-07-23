import { describe, expect, it } from "vitest";
import { analyzeSquad, SQUAD_ANALYSIS_RULES, type SquadAnalysisPlayer, type SquadPosition } from "../src/index.js";

function player(id: string, position: SquadPosition, marketValue: number | null, points: number | null, overrides: Partial<SquadAnalysisPlayer> = {}): SquadAnalysisPlayer {
  return { id, name: id, position, marketValue, points, status: "fit", onMarket: false, ...overrides };
}

const squad = [
  player("gk", "goalkeeper", 1_000_000, 20),
  player("d1", "defender", 2_000_000, 40),
  player("d2", "defender", 500_000, 0, { onMarket: true }),
  player("d3", "defender", 1_500_000, 30),
  player("m1", "midfielder", 4_000_000, 80),
  player("m2", "midfielder", 1_000_000, 10),
  player("m3", "midfielder", 0, 5),
  player("f1", "forward", 10_000_000, 100, { status: "injured" }),
  player("f2", "forward", null, null)
];

describe("regelbasierte Comunio-Kaderanalyse", () => {
  it("berechnet Gesamtmarktwert, Vermögen, Punkte und Durchschnitt korrekt", () => {
    const result = analyzeSquad({ players: squad, balance: 2_000_000, transferMarketPlayerCount: 11 });
    expect(result.summary).toMatchObject({
      playerCount: 9, squadMarketValue: 20_000_000, balance: 2_000_000,
      totalWealth: 22_000_000, totalPoints: 285, averagePoints: 35.625,
      playersWithPointsCount: 8, transferMarketPlayerCount: 11, unusualStatusCount: 1
    });
  });

  it("zählt Positionen und bewertet sie anhand zentraler Schwellenwerte", () => {
    const result = analyzeSquad({ players: squad, balance: 0, transferMarketPlayerCount: 0 });
    expect(SQUAD_ANALYSIS_RULES.positions).toEqual({
      goalkeeper: { minimum: 1, strongAt: 2 }, defender: { minimum: 3, strongAt: 5 },
      midfielder: { minimum: 3, strongAt: 5 }, forward: { minimum: 2, strongAt: 4 }
    });
    expect(result.positionBreakdown.map(({ position, playerCount, coverage }) => ({ position, playerCount, coverage }))).toEqual([
      { position: "goalkeeper", playerCount: 1, coverage: "sufficient" },
      { position: "defender", playerCount: 3, coverage: "sufficient" },
      { position: "midfielder", playerCount: 3, coverage: "sufficient" },
      { position: "forward", playerCount: 2, coverage: "sufficient" },
      { position: "unknown", playerCount: 0, coverage: "thin" }
    ]);
  });

  it("unterscheidet dünne und starke Positionsbesetzung transparent", () => {
    const result = analyzeSquad({
      players: [player("g1", "goalkeeper", null, 1), player("g2", "goalkeeper", null, 1)],
      balance: 0,
      transferMarketPlayerCount: 0
    });
    expect(result.positionBreakdown.find(({ position }) => position === "goalkeeper")?.coverage).toBe("strong");
    expect(result.positionBreakdown.find(({ position }) => position === "defender")?.coverage).toBe("thin");
    expect(result.insights.map(({ code }) => code)).toEqual([
      "POSITION_STRONG_GOALKEEPER", "POSITION_THIN_DEFENDER", "POSITION_THIN_MIDFIELDER", "POSITION_THIN_FORWARD"
    ]);
  });

  it("sortiert Rankings und berechnet Punkte pro Million ohne Division durch null oder 0", () => {
    const result = analyzeSquad({ players: squad, balance: 0, transferMarketPlayerCount: 0 });
    expect(result.rankings.topByPoints.map(({ id }) => id)).toEqual(["f1", "m1", "d1", "d3", "gk"]);
    expect(result.rankings.topByMarketValue.map(({ id }) => id)).toEqual(["f1", "m1", "d1", "d3", "gk"]);
    expect(result.rankings.topByEfficiency[0]).toMatchObject({ id: "d1", efficiency: 20 });
    expect(result.rankings.topByEfficiency.some(({ id }) => id === "m3")).toBe(false);
    expect(result.rankings.lowestMarketValue?.id).toBe("m3");
    expect(result.rankings.lowestPoints?.id).toBe("d2");
  });

  it("behandelt null, nicht-finite Werte, unbekannte Positionen und doppelte IDs sicher", () => {
    const result = analyzeSquad({
      players: [
        player("same", "unknown", Number.NaN, null),
        player("same", "forward", 99_000_000, 999),
        player("infinite", "unknown", Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY)
      ],
      balance: Number.NaN,
      transferMarketPlayerCount: -4
    });
    expect(result.summary).toMatchObject({ playerCount: 2, squadMarketValue: 0, balance: null, totalWealth: null, totalPoints: 0, averagePoints: null, transferMarketPlayerCount: 0 });
    expect(JSON.stringify(result)).not.toMatch(/NaN|Infinity/);
    expect(result.insights.find(({ code }) => code === "UNKNOWN_POSITIONS")?.playerIds).toEqual(["same", "infinite"]);
  });

  it("erzeugt deterministische Hinweise mit stabilen Codes", () => {
    const first = analyzeSquad({ players: squad, balance: 0, transferMarketPlayerCount: 0 }).insights;
    const second = analyzeSquad({ players: squad, balance: 0, transferMarketPlayerCount: 0 }).insights;
    expect(first).toEqual(second);
    expect(first.map(({ code }) => code)).toEqual(["WEALTH_CONCENTRATED", "SQUAD_PLAYERS_ON_MARKET", "UNUSUAL_PLAYER_STATUS"]);
  });

  it("behandelt einen leeren Kader kontrolliert", () => {
    const result = analyzeSquad({ players: [], balance: null, transferMarketPlayerCount: 0 });
    expect(result.summary).toMatchObject({ playerCount: 0, squadMarketValue: 0, totalPoints: 0, averagePoints: null, totalWealth: null });
    expect(result.rankings.topByPoints).toEqual([]);
    expect(result.insights).toEqual([{ code: "SQUAD_EMPTY", title: "Kein Kader vorhanden", explanation: "Der synchronisierte Kader enthält derzeit keine Spieler.", severity: "warning" }]);
  });
});
