import { describe, expect, it } from "vitest";
import type { ComunioImportedPlayer } from "@comunio/contracts";
import { playerDrawerStatuses, pointsPerMillion } from "../src/components/player-detail-drawer-view-model";

const player = (overrides: Partial<ComunioImportedPlayer> = {}): ComunioImportedPlayer => ({ id: "p1", playerUuid: "40000000-0000-4000-8000-000000000001", remotePlayerId: "p1", name: "Spieler", clubId: null, clubName: null, position: "midfielder", marketValue: 2_000_000, recommendedPrice: null, points: 20, lastPoints: null, averagePoints: null, matchdayPoints: null, livePoints: null, status: null, statusInfo: null, linedUp: null, watched: null, onMarket: null, substitute: null, matchStatus: null, ...overrides });

describe("Player Detail Drawer overview", () => {
  it("uses only existing values for points-per-million", () => {
    expect(pointsPerMillion(player())).toBe(10);
    expect(pointsPerMillion(player({ marketValue: null }))).toBeNull();
  });
  it("derives compact badges from existing status fields", () => {
    expect(playerDrawerStatuses(player({ status: "Aktiv", linedUp: true, onMarket: false, watched: true })).map(({ label }) => label)).toEqual(["Aktiv", "Aufgestellt", "Nicht auf Transfermarkt", "Beobachtet"]);
    expect(playerDrawerStatuses(player({ substitute: true, onMarket: true })).map(({ label }) => label)).toEqual(["Ersatzbank", "Auf dem Transfermarkt"]);
  });
  it("does not create a status when no status field is present", () => {
    expect(playerDrawerStatuses(player())).toEqual([]);
  });
});
