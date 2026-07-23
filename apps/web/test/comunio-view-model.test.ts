import type { ComunioImportedPlayer } from "@comunio/contracts";
import { describe, expect, it } from "vitest";
import { buyCategoryLabel, COMUNIO_STAT_LABELS, coverageLabel, formatKickoff, formatMoney, formatPercent, matchResult, matchStatus, positionLabel, sellCategoryLabel, sortSquadPlayers, standingPlace } from "../src/pages/comunio-view-model.js";

function player(id: string, position: ComunioImportedPlayer["position"], points: number | null): ComunioImportedPlayer {
  return {
    id, playerUuid: "40000000-0000-4000-8000-000000000001", remotePlayerId: id, name: id, clubId: null, clubName: null, position,
    marketValue: null, recommendedPrice: null, points, lastPoints: null,
    averagePoints: null, matchdayPoints: null, livePoints: null,
    status: null, statusInfo: null, linedUp: null, watched: null,
    onMarket: null, substitute: null, matchStatus: null
  };
}

describe("Comunio UI view model", () => {
  it("zeigt kanonische Positionen deutsch und niemals pauschal als unknown", () => {
    expect(["goalkeeper", "defender", "midfielder", "forward", "unknown"].map((value) => positionLabel(value as ComunioImportedPlayer["position"])))
      .toEqual(["Torwart", "Abwehr", "Mittelfeld", "Sturm", "Unbekannt"]);
  });

  it("sortiert nach Position und innerhalb der Position nach Punkten absteigend", () => {
    const sorted = sortSquadPlayers([
      player("unknown", "unknown", 100), player("forward", "forward", 20),
      player("defender-low", "defender", 2), player("goalkeeper", "goalkeeper", 1),
      player("midfielder", "midfielder", 50), player("defender-high", "defender", 8)
    ]);
    expect(sorted.map(({ id }) => id)).toEqual(["goalkeeper", "defender-high", "defender-low", "midfielder", "forward", "unknown"]);
  });

  it("benennt Markt- und Matchday-Zählung verständlich", () => {
    expect(COMUNIO_STAT_LABELS).toEqual({
      marketTitle: "Spieler auf dem Transfermarkt", marketSubtitle: "Aktuell angebotene Spieler",
      matchdayTitle: "Partien am Spieltag", matchdaySubtitle: "Begegnungen des aktuellen Spieltags"
    });
  });

  it("stellt vorhandene Matchdaten dar, ohne fehlende Werte zu erfinden", () => {
    expect(matchStatus({ started: false, matchReportPresent: false }, false)).toBe("Geplant");
    expect(matchStatus({ started: true, matchReportPresent: false }, false)).toBe("Läuft");
    expect(matchStatus({ started: true, matchReportPresent: true }, true)).toBe("Beendet");
    expect(matchResult(2, 1)).toBe("2:1");
    expect(matchResult(null, null)).toBe("—");
    expect(formatKickoff(null)).toBe("Anstoß noch offen");
  });

  it("zeigt bei einem Teilnehmer fachlich Platz 1", () => {
    expect(standingPlace(0, 0)).toBe(1);
    expect(standingPlace(null, 0)).toBe(1);
    expect(standingPlace(3, 0)).toBe(3);
  });

  it("formatiert Geldwerte deutsch und Positionsbewertungen verständlich", () => {
    expect(formatMoney(23_427_500).replace(/\s/g, " ")).toBe("23.427.500 €");
    expect(["thin", "sufficient", "strong"].map((value) => coverageLabel(value as "thin" | "sufficient" | "strong")))
      .toEqual(["Dünn besetzt", "Ausreichend besetzt", "Stark besetzt"]);
  });

  it("stellt Markt-Kategorien und Budgetanteile verständlich dar", () => {
    expect(formatPercent(0.755)).toBe("75,5 %");
    expect(["strong_buy", "consider", "neutral", "avoid", "unaffordable"].map((value) => buyCategoryLabel(value as "strong_buy" | "consider" | "neutral" | "avoid" | "unaffordable")))
      .toEqual(["Starker Kaufhinweis", "Prüfen", "Neutral", "Eher vermeiden", "Nicht finanzierbar"]);
    expect(["hold", "consider_sale", "sale_candidate"].map((value) => sellCategoryLabel(value as "hold" | "consider_sale" | "sale_candidate")))
      .toEqual(["Halten", "Verkauf prüfen", "Verkaufskandidat"]);
  });
});
