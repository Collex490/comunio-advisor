import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { seedIds } from "../src/database/seed.js";
import { createTestApplication } from "./helpers.js";
import { seedDatabase } from "../src/database/seed.js";

let context: ReturnType<typeof createTestApplication>;

beforeEach(() => {
  context = createTestApplication();
});

afterEach(() => {
  context?.cleanup();
});

describe("SQLite-Repository", () => {
  it("liest Seed-Daten aus einer temporären SQLite-Datenbank", () => {
    const squad = context.repositories.teams.getSquad(seedIds.conoUser, seedIds.conoTeam);
    expect(squad.map((entry) => entry.name)).toContain("Ravi Demo");
  });

  it("verhindert Benutzer-A/Team-B-Zuordnungen per Fremdschlüssel", () => {
    expect(() => context.repositories.teams.insertBudget({
      id: randomUUID(),
      userId: seedIds.conoUser,
      teamId: seedIds.rivalTeam,
      amountCents: 100,
      now: new Date().toISOString()
    })).toThrow();
  });

  it("hält den Seed bei wiederholter Ausführung idempotent", () => {
    const before = context.db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
    seedDatabase(context.db, { passwordHashRounds: 4 });
    seedDatabase(context.db, { passwordHashRounds: 4 });
    const after = context.db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
    expect(after.count).toBe(before.count);
  });
});
