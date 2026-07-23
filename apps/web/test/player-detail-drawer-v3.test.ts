import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const source = fs.readFileSync(path.resolve(process.cwd(), "apps/web/src/components/PlayerDetailDrawer.tsx"), "utf8");

describe("Player Detail Drawer 3.0 identity and lazy tabs", () => {
  it("uses playerUuid for internal drawer tab requests", () => {
    expect(source).toContain("const playerUuid = player.playerUuid");
    expect(source).toContain("/me/comunio/reports/players/${encodeURIComponent(playerUuid)}");
    expect(source).toContain("/me/comunio/history/players/${encodeURIComponent(playerUuid)}");
    expect(source).toContain("/me/comunio/news/players/${encodeURIComponent(playerUuid)}");
    expect(source).not.toContain("encodeURIComponent(player.id)");
  });

  it("keeps remotePlayerId reserved for Comunio assets", () => {
    expect(source).toContain("const remotePlayerId = player.remotePlayerId");
    expect(source).toContain("const assetPlayerId = remotePlayerId || player.id");
    expect(source).toContain("PlayerAvatar playerId={assetPlayerId}");
  });

  it("renders the five Player Drawer 3.0 tabs", () => {
    for (const label of ["Übersicht", "Advisor", "Historie", "News", "Berichte"]) {
      expect(source).toContain(label);
    }
  });

  it("does not depend on async status fields that can cancel successful 200 responses", () => {
    expect(source).not.toContain("[activeTab, advisor.status, playerUuid]");
    expect(source).not.toContain("[activeTab, history.status, playerUuid]");
    expect(source).not.toContain("[activeTab, news.status, playerUuid]");
    expect(source).toContain("[activeTab, playerUuid]");
  });

  it("shares one cached reports request between Advisor and Berichte", () => {
    expect(source).toContain("const reportCache = new Map<string, AdvisorReportResponse>()");
    expect(source).toContain("const pendingReports = new Map<string, Promise<AdvisorReportResponse>>()");
    expect(source).toContain("activeTab !== \"advisor\" && activeTab !== \"reports\"");
  });

  it("models empty news and history as terminal states instead of permanent loading", () => {
    expect(source).toContain("status: \"empty\"");
    expect(source).toContain("function newsState");
    expect(source).toContain("function historyState");
    expect(source).toContain("error instanceof Error");
  });
});
