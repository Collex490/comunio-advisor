import type { ComunioImportedPlayer } from "@comunio/contracts";
import { describe, expect, it } from "vitest";
import { localLineupAdvice } from "../src/pages/LineupPage";

function player(overrides: Partial<ComunioImportedPlayer> = {}): ComunioImportedPlayer {
  return {
    id: "remote-1",
    playerUuid: "40000000-0000-4000-8000-000000000001",
    remotePlayerId: "remote-1",
    name: "Test Player",
    clubId: null,
    clubName: null,
    position: "midfielder",
    marketValue: null,
    recommendedPrice: null,
    points: null,
    lastPoints: null,
    averagePoints: null,
    matchdayPoints: null,
    livePoints: null,
    status: null,
    statusInfo: null,
    linedUp: null,
    watched: null,
    onMarket: null,
    substitute: null,
    matchStatus: null,
    ...overrides
  };
}

describe("local lineup advice", () => {
  it("uses existing lineup and point signals without AI calls", () => {
    expect(localLineupAdvice(player({ linedUp: true, points: 80, averagePoints: 4.5 }))).toBe("Aufstellen");
    expect(localLineupAdvice(player({ points: 40, averagePoints: 3.1 }))).toBe("Eher aufstellen");
    expect(localLineupAdvice(player({ points: 5, averagePoints: 0.5 }))).toBe("Eher Bank");
    expect(localLineupAdvice(player({ status: "injured", points: 90 }))).toBe("Nicht aufstellen");
    expect(localLineupAdvice(player())).toBe("Unzureichende Daten");
  });
});
