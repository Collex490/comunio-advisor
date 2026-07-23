import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const drawer = fs.readFileSync(path.resolve(process.cwd(), "apps/web/src/components/PlayerDetailDrawer.tsx"), "utf8");
const tooltip = fs.readFileSync(path.resolve(process.cwd(), "apps/web/src/components/InfoTooltip.tsx"), "utf8");
const css = fs.readFileSync(path.resolve(process.cwd(), "apps/web/src/styles.css"), "utf8");
const transfer = fs.readFileSync(path.resolve(process.cwd(), "apps/web/src/pages/ComunioTransferPage.tsx"), "utf8");

describe("Player Drawer 3.1 UX", () => {
  it("maps technical report values to understandable German labels", () => {
    expect(drawer).toContain("Analyse steht noch aus");
    expect(drawer).toContain("Noch nicht genügend Daten");
    expect(drawer).toContain("Gespeicherte KI-Analyse");
    expect(drawer).not.toContain("<h3>Persistenter Advisor-Bericht</h3>");
    expect(drawer).not.toContain("Konfidenz");
    expect(drawer).not.toContain("Datenqualität");
  });

  it("centralizes accessible tooltip text and interactions", () => {
    expect(tooltip).toContain("INFO_TEXTS");
    expect(tooltip).toContain("aria-describedby");
    expect(tooltip).toContain("role=\"tooltip\"");
    expect(tooltip).toContain("onMouseEnter");
    expect(tooltip).toContain("onFocus");
    expect(tooltip).toContain("onClick");
    expect(tooltip).toContain("Escape");
    expect(tooltip).toContain("pointerdown");
  });

  it("implements desktop drawer resizing with limits, persistence and reset", () => {
    expect(drawer).toContain("DRAWER_DEFAULT_WIDTH = 760");
    expect(drawer).toContain("DRAWER_MIN_WIDTH = 560");
    expect(drawer).toContain("DRAWER_MAX_WIDTH = 1050");
    expect(drawer).toContain("localStorage");
    expect(drawer).toContain("onPointerDown");
    expect(drawer).toContain("onDoubleClick");
    expect(drawer).toContain("ArrowLeft");
    expect(drawer).toContain("ArrowRight");
    expect(css).toContain("col-resize");
    expect(css).toContain(".player-drawer-resize");
    expect(css).toContain("@media (max-width: 900px)");
  });

  it("uses container queries for readable history inside resized drawer", () => {
    expect(css).toContain("container-type: inline-size");
    expect(css).toContain("@container (max-width: 780px)");
    expect(css).toContain("@container (max-width: 620px)");
    expect(css).toContain(".history-chart-canvas");
  });

  it("shows transfer market club logos through the shared ClubBadge component", () => {
    expect(transfer).toContain("transfer-club-line");
    expect(transfer).toContain("<ClubBadge size=\"small\"");
    expect(transfer).toContain("clubMediaFromCatalog");
    expect(css).toContain(".transfer-club-line");
  });
});
