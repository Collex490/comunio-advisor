import { describe, expect, it } from "vitest";
import { analyzeTransferMarket, TRANSFER_MARKET_ANALYSIS_RULES, type SquadAnalysisPlayer, type SquadPosition } from "../src/index.js";

function player(id: string, position: SquadPosition, marketValue: number | null, points: number | null, overrides: Partial<SquadAnalysisPlayer> = {}): SquadAnalysisPlayer {
  return { id, name: id, position, marketValue, points, status: "fit", onMarket: false, ...overrides };
}

const baseSquad = [
  player("g1", "goalkeeper", 1_000_000, 20),
  player("d1", "defender", 1_000_000, 20), player("d2", "defender", 1_000_000, 20), player("d3", "defender", 1_000_000, 20),
  player("m1", "midfielder", 1_000_000, 20), player("m2", "midfielder", 1_000_000, 20), player("m3", "midfielder", 1_000_000, 20),
  player("m4", "midfielder", 1_000_000, 20), player("m5", "midfielder", 1_000_000, 20),
  player("f1", "forward", 1_000_000, 20)
];

describe("regelbasierte Transfermarktanalyse", () => {
  it("erkennt finanzierbare Spieler und berechnet Restbudget sowie Budgetanteil", () => {
    const result = analyzeTransferMarket({ squadPlayers: baseSquad, marketPlayers: [player("buy", "forward", 2_000_000, 100)], balance: 10_000_000 });
    expect(result.buyRecommendations[0]).toMatchObject({
      affordable: true, remainingBudget: 8_000_000, budgetShare: 0.2,
      purchaseWithoutSale: true, saleRequired: false, category: "strong_buy"
    });
  });

  it("ordnet einen sicher nicht finanzierbaren Spieler als unaffordable ein", () => {
    const result = analyzeTransferMarket({ squadPlayers: baseSquad, marketPlayers: [player("expensive", "forward", 11_000_000, 200)], balance: 10_000_000 });
    expect(result.buyRecommendations[0]).toMatchObject({ affordable: false, remainingBudget: -1_000_000, category: "unaffordable", saleRequired: true });
    expect(result.buyRecommendations[0]?.reasons.map(({ code }) => code)).toContain("UNAFFORDABLE");
  });

  it("bewertet dünne Positionen höher und gibt starken Positionen keinen Bedarfsbonus", () => {
    const result = analyzeTransferMarket({
      squadPlayers: baseSquad,
      marketPlayers: [player("needed", "forward", 1_000_000, 50), player("covered", "midfielder", 1_000_000, 50)],
      balance: 10_000_000
    });
    const needed = result.buyRecommendations.find(({ player }) => player.id === "needed")!;
    const covered = result.buyRecommendations.find(({ player }) => player.id === "covered")!;
    expect(needed.score - covered.score).toBe(TRANSFER_MARKET_ANALYSIS_RULES.positionNeedPoints.thin);
    expect(needed.reasons.map(({ code }) => code)).toContain("POSITION_NEEDED");
    expect(covered.reasons.map(({ code }) => code)).toContain("POSITION_STRONG");
  });

  it("berechnet Effizienz und vermeidet Division durch 0", () => {
    const result = analyzeTransferMarket({
      squadPlayers: baseSquad,
      marketPlayers: [player("efficient", "forward", 2_000_000, 40), player("zero", "forward", 0, 40)],
      balance: 10_000_000
    });
    expect(result.buyRecommendations.find(({ player }) => player.id === "efficient")?.efficiency).toBe(20);
    expect(result.buyRecommendations.find(({ player }) => player.id === "zero")?.efficiency).toBeNull();
    const zeroBudget = analyzeTransferMarket({ squadPlayers: [], marketPlayers: [player("free", "forward", 0, 10)], balance: 0 });
    expect(zeroBudget.buyRecommendations[0]).toMatchObject({ affordable: true, remainingBudget: 0, budgetShare: 0, efficiency: null });
  });

  it("wendet für ungewöhnlichen Status einen transparenten Malus an", () => {
    const result = analyzeTransferMarket({
      squadPlayers: baseSquad,
      marketPlayers: [player("fit", "forward", 2_000_000, 40), player("status", "forward", 2_000_000, 40, { status: "special-status" })],
      balance: 10_000_000
    });
    const fit = result.buyRecommendations.find(({ player }) => player.id === "fit")!;
    const status = result.buyRecommendations.find(({ player }) => player.id === "status")!;
    expect(fit.score - status.score).toBe(TRANSFER_MARKET_ANALYSIS_RULES.buyWeights.status);
    expect(status.reasons.map(({ code }) => code)).toContain("UNUSUAL_STATUS");
  });

  it("erzeugt deterministische Kategorien und sortiert nach Kategorie, Score, Punkten und Preis", () => {
    const input = {
      squadPlayers: baseSquad,
      marketPlayers: [
        player("unaffordable", "forward", 20_000_000, 200),
        player("strong", "forward", 1_000_000, 100),
        player("consider", "midfielder", 2_000_000, 40),
        player("avoid", "unknown", 9_000_000, 0, { status: "special-status" })
      ],
      balance: 10_000_000
    };
    const first = analyzeTransferMarket(input);
    expect(first).toEqual(analyzeTransferMarket(input));
    expect(first.buyRecommendations.map(({ category }) => category)).toEqual(["strong_buy", "consider", "avoid", "unaffordable"]);
  });

  it("erkennt sachliche Verkaufskandidaten und Marktüberschneidungen", () => {
    const defenders = [
      player("candidate", "defender", 5_000_000, 0, { status: "special-status" }),
      player("d2", "defender", 1_000_000, 50), player("d3", "defender", 1_000_000, 50),
      player("d4", "defender", 1_000_000, 50), player("d5", "defender", 1_000_000, 50)
    ];
    const result = analyzeTransferMarket({ squadPlayers: defenders, marketPlayers: [player("candidate", "defender", 5_000_000, 0)], balance: 1_000_000 });
    expect(result.buyRecommendations[0]).toMatchObject({ alreadyInSquad: true, category: "neutral" });
    expect(result.sellRecommendations[0]).toMatchObject({ player: expect.objectContaining({ id: "candidate" }), category: "sale_candidate", alreadyOnMarket: true });
    expect(result.sellRecommendations[0]?.reasons.map(({ code }) => code)).toEqual([
      "LOW_POINTS", "LOW_EFFICIENCY", "STRONG_POSITION_COVERAGE", "ALREADY_ON_MARKET", "UNUSUAL_STATUS", "HIGH_VALUE_LOW_POINTS"
    ]);
  });

  it("behandelt leeren Markt, fehlende Werte, negative Budgets und nicht-finite Zahlen ohne NaN", () => {
    const empty = analyzeTransferMarket({ squadPlayers: [], marketPlayers: [], balance: null });
    expect(empty.summary).toMatchObject({ marketPlayerCount: 0, affordableCount: 0, balance: null });
    expect(empty.buyRecommendations).toEqual([]);
    const result = analyzeTransferMarket({
      squadPlayers: [],
      marketPlayers: [player("missing", "unknown", Number.NaN, Number.POSITIVE_INFINITY), player("missing", "forward", 1, 1)],
      balance: -100
    });
    expect(result.buyRecommendations[0]).toMatchObject({ affordable: null, efficiency: null, category: "neutral" });
    expect(result.dataQuality).toMatchObject({ missingMarketValues: 1, missingPoints: 1 });
    expect(JSON.stringify(result)).not.toMatch(/NaN|Infinity/);
  });
});
