import type {
  ComunioImportedPlayer,
  ComunioSquadAnalysisResponse,
  ComunioTransferMarketAnalysisResponse,
  PlayerHistoryResponse
} from "@comunio/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { matchRoutes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { APP_NAVIGATION, APP_ROUTES, isNavigationActive } from "../src/app/routes.js";
import { loadComunioBundle } from "../src/comunio/comunio-data-loader.js";
import { canRenderRemoteMedia, ClubBadge, PlayerAvatar } from "../src/components/MediaFallbacks.js";
import { ErrorState, Loading } from "../src/components/States.js";
import { HistoryEmptyState } from "../src/pages/HistoryPage.js";
import { PLAYER_DETAIL_PLACEHOLDERS } from "../src/pages/player-detail-placeholders.js";
import { PlayerHistorySections, ReasonList, ScoreBreakdown } from "../src/pages/LocalPlayerPage.js";
import { NotificationsPage } from "../src/pages/NotificationsPage.js";
import {
  dashboardImportantItems,
  filterAndSortSquad,
  filterAndSortTransfer,
  findLocalPlayer,
  positionComparison,
  topBuyRecommendation,
  topSellRecommendation
} from "../src/pages/comunio-view-model.js";

function player(id: string, overrides: Partial<ComunioImportedPlayer> = {}): ComunioImportedPlayer {
  return {
    id, playerUuid: overrides.playerUuid ?? "40000000-0000-4000-8000-000000000001", remotePlayerId: overrides.remotePlayerId ?? id, name: id, clubId: null, clubName: "Example FC", position: "midfielder",
    marketValue: 1_000_000, recommendedPrice: null, points: 50, lastPoints: null,
    averagePoints: null, matchdayPoints: null, livePoints: null, status: "fit",
    statusInfo: null, linedUp: false, watched: null, onMarket: false, substitute: null,
    matchStatus: null, ...overrides
  };
}

function playerHistory(multiple: boolean): PlayerHistoryResponse {
  const point = (snapshotId: string, syncRunId: string, capturedAt: string, marketValue: number) => ({
    snapshotId, communityId: "community", remoteUserId: "user", capturedAt, syncRunId, syncStatus: "success" as const,
    snapshotStatus: "complete" as const, schemaVersion: 1, availableAreas: { squad: true, transferMarket: true, standings: true, matchday: true, lineup: true },
    playerId: "40000000-0000-4000-8000-000000000999", playerUuid: "40000000-0000-4000-8000-000000000999", remotePlayerId: "historic-player", playerName: "Historic Player", clubKey: null, clubName: "Example FC", position: "midfielder" as const,
    marketValue, points: 20, status: "fit", inSquad: true, onTransferMarket: false, linedUp: true,
    inRecommendedLineup: true, buyScore: null, sellScore: 10, lineupScore: 70
  });
  const first = point("11111111-1111-4111-8111-111111111111", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "2026-07-21T08:00:00.000Z", 1_000_000);
  const last = multiple ? point("22222222-2222-4222-8222-222222222222", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "2026-07-22T08:00:00.000Z", 1_200_000) : first;
  return { player: { playerId: first.playerId, playerUuid: first.playerUuid, remotePlayerId: first.remotePlayerId, playerName: first.playerName, clubKey: null, clubName: first.clubName, position: first.position }, firstEntry: first, lastEntry: last,
    points: multiple ? [first, last] : [first], marketValue: { sinceFirst: { previous: first.marketValue, current: last.marketValue, absolute: multiple ? 200_000 : 0, percentage: multiple ? .2 : 0 }, sincePrevious: { previous: first.marketValue, current: last.marketValue, absolute: multiple ? 200_000 : 0, percentage: multiple ? .2 : 0 }, highest: last.marketValue, lowest: first.marketValue },
    pointsChange: { previous: 20, current: 20, absolute: 0, percentage: 0 }, statusChange: { previous: "fit", current: "fit", firstObservedChangeAt: null }, dataGaps: [] };
}

function transferAnalysis(): ComunioTransferMarketAnalysisResponse {
  const buy = (id: string, category: "strong_buy" | "consider" | "neutral" | "avoid" | "unaffordable", score: number, affordable: boolean) => ({
    player: player(id), score, category, affordable, remainingBudget: 1_000_000, budgetShare: 0.5,
    efficiency: 50, purchaseWithoutSale: affordable, saleRequired: !affordable, alreadyInSquad: false,
    scoreComponents: { points: 20, efficiency: 20, positionNeed: 20, affordability: 20, status: 10 },
    reasons: [{ code: "POSITION_NEEDED", text: "Verstärkt eine dünn besetzte Position." }]
  });
  return {
    summary: { marketPlayerCount: 3, affordableCount: 2, strongBuyCount: 1, considerCount: 1, unaffordableCount: 1, unknownAffordabilityCount: 0, saleCandidateCount: 1, balance: 2_000_000 },
    dataQuality: { missingBalance: false, missingMarketValues: 0, missingPoints: 0 },
    buyRecommendations: [buy("strong", "strong_buy", 90, true), buy("consider", "consider", 70, true), buy("expensive", "unaffordable", 99, false)],
    sellRecommendations: [{
      player: player("sell"), score: 80, category: "sale_candidate", efficiency: 2, alreadyOnMarket: false,
      scoreComponents: { lowPoints: 25, lowEfficiency: 20, strongPosition: 15, onMarket: 0, unusualStatus: 10, highValueLowPoints: 15 },
      reasons: [{ code: "LOW_POINTS", text: "Niedriger belegter Punktestand." }]
    }]
  };
}

function squadAnalysis(): ComunioSquadAnalysisResponse {
  return {
    summary: { playerCount: 2, squadMarketValue: 2_000_000, balance: 1_000_000, totalWealth: 3_000_000, totalPoints: 100, averagePoints: 50, playersWithPointsCount: 2, transferMarketPlayerCount: 3, unusualStatusCount: 1, highestMarketValue: null, topScorer: null },
    positionBreakdown: [],
    rankings: { topByPoints: [], topByMarketValue: [], topByEfficiency: [], lowestMarketValue: null, lowestPoints: null },
    insights: Array.from({ length: 7 }, (_, index) => ({ code: `WARNING_${index}`, title: `Warnung ${index}`, explanation: "Belegte lokale Analyse.", severity: "warning" as const }))
  };
}

describe("Phase 3 Navigation und Seitenstruktur", () => {
  it("enthält alle geforderten Hauptnavigationseinträge", () => {
    expect(APP_NAVIGATION.map(({ label }) => label)).toEqual(["Dashboard", "Kader", "Transfermarkt", "Aufstellung", "Historie", "Benachrichtigungen"]);
  });

  it("markiert die aktive Route einschließlich Unterrouten korrekt", () => {
    expect(isNavigationActive("/squad", "/squad")).toBe(true);
    expect(isNavigationActive("/squad/player", "/squad")).toBe(true);
    expect(isNavigationActive("/transfer-market", "/squad")).toBe(false);
  });

  it("löst jede direkte App-Route einschließlich Spielerdetail auf", () => {
    const definitions = APP_ROUTES.map((path) => ({ path }));
    for (const path of APP_ROUTES) {
      const actual = path === "/players/:playerId" ? "/players/remote-42" : path;
      expect(matchRoutes(definitions, actual), actual).not.toBeNull();
    }
  });

  it("begrenzt Heute wichtig auf fünf und priorisiert Warnungen", () => {
    const items = dashboardImportantItems(squadAnalysis(), transferAnalysis(), null, 5);
    expect(items).toHaveLength(5);
    expect(items.every(({ severity }) => severity === "warning")).toBe(true);
  });

  it("wählt den priorisierten finanzierbaren Kauf und Verkaufskandidaten", () => {
    const analysis = transferAnalysis();
    expect(topBuyRecommendation(analysis)?.player.id).toBe("strong");
    expect(topSellRecommendation(analysis)?.player.id).toBe("sell");
  });

  it("filtert, sucht und sortiert den Kader deterministisch", () => {
    const items = [
      { player: player("alpha", { name: "Alpha", clubName: "North FC", points: 20, position: "defender", linedUp: true }), efficiency: 10, sellCategory: "hold" as const },
      { player: player("beta", { name: "Beta", clubName: "South FC", points: 80, position: "forward", status: "special" }), efficiency: 40, sellCategory: "sale_candidate" as const }
    ];
    expect(filterAndSortSquad(items, { query: "south", position: "all", flag: "all", sort: "name" }).map(({ player }) => player.id)).toEqual(["beta"]);
    expect(filterAndSortSquad(items, { query: "", position: "defender", flag: "lined_up", sort: "points" }).map(({ player }) => player.id)).toEqual(["alpha"]);
    expect(filterAndSortSquad(items, { query: "", position: "all", flag: "all", sort: "efficiency" }).map(({ player }) => player.id)).toEqual(["beta", "alpha"]);
  });

  it("filtert und sortiert Transferempfehlungen nach Kategorie und Score", () => {
    const analysis = transferAnalysis();
    expect(filterAndSortTransfer(analysis.buyRecommendations, { affordability: "affordable", category: "all", position: "all", club: "all", status: "all" }).map(({ player }) => player.id)).toEqual(["strong", "consider"]);
    expect(filterAndSortTransfer(analysis.buyRecommendations, { affordability: "all", category: "unaffordable", position: "all", club: "all", status: "all" }).map(({ player }) => player.id)).toEqual(["expensive"]);
  });

  it("findet lokale Spieler aus Squad und Transfermarkt kontrolliert", () => {
    expect(findLocalPlayer("squad", [player("squad")], [player("market")])?.id).toBe("squad");
    expect(findLocalPlayer("market", [player("squad")], [player("market")])?.id).toBe("market");
    expect(findLocalPlayer("missing", [player("squad")], [player("market")])).toBeNull();
  });

  it("rendert Avatar und Vereinsbadge ohne freigegebene Quelle als Fallback", () => {
    const avatar = renderToStaticMarkup(<PlayerAvatar name="Ada Example" media={{ playerId: "1", imageUrl: "https://untrusted.invalid/image.jpg", thumbnailUrl: null, attribution: null, license: null, fetchedAt: null, status: "available", source: "static" }} allowedDomains={["trusted.invalid"]} />);
    const badge = renderToStaticMarkup(<ClubBadge clubName="Example FC" />);
    expect(avatar).toContain("AE");
    expect(avatar).not.toContain("<img");
    expect(badge).toContain("EF");
    expect(badge).not.toContain("<img");
  });

  it("rendert erlaubte HTTPS-Medien sicher und fällt nach Ladefehler zurück", () => {
    const media = { playerId: "1", imageUrl: "https://media.example.invalid/player.jpg", thumbnailUrl: null, attribution: "Example", license: "Test", fetchedAt: null, status: "available" as const, source: "static" as const };
    const club = { clubKey: "club", logoUrl: "https://media.example.invalid/logo.svg", attribution: "Example", license: "Test", primaryColor: null, secondaryColor: null, fetchedAt: null, status: "available" as const, source: "static" as const };
    const avatar = renderToStaticMarkup(<PlayerAvatar name="Ada Example" media={media} allowedDomains={["media.example.invalid"]} />);
    const badge = renderToStaticMarkup(<ClubBadge clubName="Example FC" media={club} allowedDomains={["media.example.invalid"]} />);
    expect(avatar).toContain("<img");
    expect(avatar).toContain('loading="lazy"');
    expect(avatar).toContain('referrerPolicy="no-referrer"');
    expect(avatar).not.toMatch(/authorization|cookie|token/i);
    expect(badge).toContain("<img");
    expect(canRenderRemoteMedia(media, ["media.example.invalid"], true)).toBe(false);
    expect(canRenderRemoteMedia({ ...media, imageUrl: "http://media.example.invalid/player.jpg" }, ["media.example.invalid"])).toBe(false);
    const hero = renderToStaticMarkup(<PlayerAvatar name="Ada Example" size="hero" media={media} allowedDomains={["media.example.invalid"]} />);
    expect(hero).toContain('loading="eager"');
    expect(hero).toContain('fetchPriority="high"');
  });

  it("berechnet Positionsränge und kennzeichnet fehlende Vergleichswerte", () => {
    const target = player("target", { points: 50, marketValue: 2_000_000, position: "forward" });
    const comparison = positionComparison(target, [
      player("better", { points: 80, marketValue: 3_000_000, position: "forward" }),
      target,
      player("missing", { points: null, marketValue: null, position: "forward" })
    ]);
    expect(comparison).toEqual({ comparisonPlayerCount: 3, pointsRank: 2, marketValueRank: 2, efficiencyRank: 2 });
    expect(positionComparison(player("market-only", { position: "forward" }), [target])).toMatchObject({ comparisonPlayerCount: 1, pointsRank: null, marketValueRank: null, efficiencyRank: null });
  });

  it("stellt lokale Detail-Scores zugänglich und Gründe getrennt dar", () => {
    const score = renderToStaticMarkup(<ScoreBreakdown values={{ points: 20, efficiency: null }} maxima={{ points: 55, efficiency: 20 }} />);
    const reasons = renderToStaticMarkup(<ReasonList title="Kaufgründe" reasons={[{ code: "AFFORDABLE", text: "Der Spieler ist mit dem lokalen Kontostand finanzierbar." }]} />);
    expect(score).toContain('role="progressbar"');
    expect(score).toContain("20 von 55");
    expect(score).toContain("nicht verfügbar");
    expect(reasons).toContain("Kaufgründe");
    expect(reasons).toContain("finanzierbar");
  });

  it("behält nur spätere Berichte, KI und Benachrichtigungen als ehrliche Platzhalter", () => {
    expect(PLAYER_DETAIL_PLACEHOLDERS.find(({ title }) => title === "Aktuelle Berichte")?.text).toContain("folgen in einer späteren Phase");
    expect(PLAYER_DETAIL_PLACEHOLDERS.find(({ title }) => title === "ChatGPT-Zusammenfassung")?.text).toContain("Keine KI-Anbindung");
    expect(PLAYER_DETAIL_PLACEHOLDERS.find(({ title }) => title === "Marktwertentwicklung")).toBeUndefined();
    expect(PLAYER_DETAIL_PLACEHOLDERS.find(({ title }) => title === "Spielerhistorie")).toBeUndefined();
  });

  it("zeigt echte leere Historie, Benachrichtigungen, Loading und Fehlerzustände", () => {
    const history = renderToStaticMarkup(<HistoryEmptyState />);
    const notifications = renderToStaticMarkup(<NotificationsPage />);
    expect(history).toContain("keine Fake-Diagramme");
    expect(notifications).toContain("keine Benachrichtigungslogik");
    expect(renderToStaticMarkup(<Loading />)).toContain("geladen");
    expect(renderToStaticMarkup(<ErrorState message="Kontrollierter Fehler" />)).toContain("Kontrollierter Fehler");
  });

  it("zeigt echte Spielerverläufe und einen kontrollierten Ein-Snapshot-Zustand", () => {
    const one = renderToStaticMarkup(<PlayerHistorySections history={playerHistory(false)} />);
    const multiple = renderToStaticMarkup(<PlayerHistorySections history={playerHistory(true)} />);
    expect(one).toContain("Ein Wert ist gespeichert");
    expect(multiple).toContain("Marktwertverlauf");
    expect(multiple).toContain("1.200.000");
    expect(multiple).not.toContain("Ein Wert ist gespeichert");
  });

  it("lädt jede lokale Ressource trotz paralleler Aufrufer nur einmal", async () => {
    const emptySquadAnalysis = squadAnalysis();
    const bodies: Record<string, unknown> = {
      "/me/comunio/squad": { observedAt: null, tactic: null, players: [] },
      "/me/comunio/lineup": { observedAt: null, tactic: null, players: [] },
      "/me/comunio/transfer-market": { observedAt: null, nextTransfersAt: null, remaining: null, players: [] },
      "/me/comunio/standings": { observedAt: null, items: [] },
      "/me/comunio/matchday": { observedAt: null, id: null, matchdayKey: null, season: null, started: null, finished: null, matches: [] },
      "/me/comunio/balance": { observedAt: null, budget: null, teamValue: null, teamCount: null, teamCountLinedup: null, credit: null, offers: [] },
      "/me/comunio/analysis/squad": emptySquadAnalysis,
      "/me/comunio/analysis/transfer-market": { ...transferAnalysis(), buyRecommendations: [], sellRecommendations: [] },
      "/me/comunio/analysis/lineup": {
        summary: { availablePlayerCount: 0, eligiblePlayerCount: 0, formationCount: 0, recommendedFormation: null, totalScore: null, currentLineupScore: null, scoreDifference: null },
        recommendation: null, alternatives: [],
        comparison: { available: false, currentFormation: null, currentLineupComplete: false, recommendedIn: [], recommendedOut: [], changeCount: null, currentLineupScore: null, scoreDifference: null },
        insights: []
      },
      "/me/comunio/sync/latest": { run: null },
      "/me/comunio/session": { status: "not_connected" }
      ,"/media/catalog": { players: [], clubs: [], allowedDomains: [] },
      "/me/comunio/history/summary": { availability: { hasSnapshots: false, snapshotCount: 0, firstCapturedAt: null, lastCapturedAt: null, timezone: "Europe/Berlin", latestSnapshotPersistence: "not_attempted", latestSnapshotErrorCode: null }, firstSnapshot: null, lastSnapshot: null, current: null, previous: null, changes: null },
      "/me/comunio/history/team?granularity=raw&limit=400": { granularity: "raw", timezone: "Europe/Berlin", points: [], dataGaps: [] },
      "/me/comunio/history/squad-events?limit=100": { events: [] }
    };
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      const path = Object.keys(bodies).find((candidate) => url.endsWith(candidate));
      return new Response(JSON.stringify(path ? bodies[path] : null), { status: path ? 200 : 404, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const [first, second] = await Promise.all([loadComunioBundle(true), loadComunioBundle()]);
      expect(fetchMock).toHaveBeenCalledTimes(Object.keys(bodies).length);
      expect(first).toBe(second);
      expect(first.errors).toEqual({});
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
