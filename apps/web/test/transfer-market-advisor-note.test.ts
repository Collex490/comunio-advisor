import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const source = fs.readFileSync(path.resolve(process.cwd(), "apps/web/src/pages/ComunioTransferPage.tsx"), "utf8");

describe("Transfermarkt Advisor integration", () => {
  it("does not mass-generate AI reports from transfer market cards", () => {
    expect(source).toContain("Advisor-Bericht");
    expect(source).toContain("keine automatische Massengenerierung");
    expect(source).not.toContain("/me/comunio/reports/players/");
    expect(source).not.toContain("/me/comunio/ai/players/");
  });
});
