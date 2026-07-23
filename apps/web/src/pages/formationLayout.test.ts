import { describe, expect, it } from "vitest";
import type { ComunioImportedPlayer } from "@comunio/contracts";
import { deriveFormation, formationRows, fullSquadGroups, groupPlayersByPosition } from "./formationLayout";

const player = (id: string, position: ComunioImportedPlayer["position"]): ComunioImportedPlayer => ({ id, playerUuid: "40000000-0000-4000-8000-000000000001", remotePlayerId: id, name: id, clubId: null, clubName: null, position, marketValue: null, recommendedPrice: null, points: null, lastPoints: null, averagePoints: null, matchdayPoints: null, livePoints: null, status: null, statusInfo: null, linedUp: null, watched: null, onMarket: null, substitute: null, matchStatus: null });

describe("formation layout", () => {
  it("groups positions and derives a formation", () => {
    const players = [player("g", "goalkeeper"), ...["d1", "d2", "d3", "d4"].map((id) => player(id, "defender")), ...["m1", "m2", "m3"].map((id) => player(id, "midfielder")), ...["f1", "f2", "f3"].map((id) => player(id, "forward"))];
    expect(groupPlayersByPosition(players).map(({ position, players: row }) => [position, row.length])).toEqual([["goalkeeper", 1], ["defender", 4], ["midfielder", 3], ["forward", 3]]);
    expect(deriveFormation(players, null)).toBe("4-3-3");
    expect(formationRows(players)).toHaveLength(4);
  });

  it("keeps unknown positions in a safe fallback row", () => {
    const players = [player("unknown", "unknown")];
    expect(deriveFormation(players, "")).toBe("Formation nicht eindeutig");
    expect(formationRows(players)[0].position).toBe("unknown");
  });

  it("prefers a supplied formation", () => {
    expect(deriveFormation([], "3-5-2")).toBe("3-5-2");
  });

  it("keeps the complete squad, deduplicates ids, and sorts starters first", () => {
    const starter = player("starter", "forward");
    const bench = player("bench", "forward");
    const other = player("other", "forward");
    const groups = fullSquadGroups([other, starter, bench, starter], new Set(["starter"]), new Set(["bench"]));
    expect(groups[0].players.map(({ player: item, status }) => [item.id, status])).toEqual([["starter", "starter"], ["bench", "bench"], ["other", "not_selected"]]);
  });

  it("handles an empty squad", () => {
    expect(fullSquadGroups([], new Set(), new Set())).toEqual([]);
  });
});
