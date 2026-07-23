import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../src/app.js";
import { openDatabase, runMigrations } from "../src/database/database.js";
import { seedDatabase } from "../src/database/seed.js";

export const testOptions = {
  nodeEnv: "test" as const,
  webOrigin: "http://127.0.0.1:5173",
  trustProxy: false,
  openRegistrationEnabled: true,
  sessionCookieName: "test_session",
  sessionTtlSeconds: 3600,
  sessionSecret: "test-session-secret-with-at-least-32-characters",
  passwordHashRounds: 4,
  comunioProvider: "premier-league",
  encryptionKey: Buffer.alloc(32, 7).toString("base64"),
  encryptionKeyVersion: "test-v1",
  comunioApiBaseUrl: "",
  comunioReadOnlyEnabled: false,
  comunioCommunityId: "",
  comunioRemoteUserId: "",
  comunioSyncTimeoutMs: 1000,
  comunioMaxRedirects: 1
  ,newsProvider: "null" as const,
  newsRssFeeds: "",
  newsTimeoutMs: 1000
  ,aiProvider: "null" as const,
  openAiApiKey: "",
  openAiModel: "test-model",
  aiTimeoutMs: 1000,
  aiMaxArticles: 8,
  aiCacheTtlHours: 6
};

export function createTestApplication(overrides: Partial<Omit<typeof testOptions, "nodeEnv">> & { nodeEnv?: "development" | "test" | "production" } = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "comunio-advisor-"));
  const databasePath = path.join(directory, "test.sqlite");
  const migrationsDir = path.resolve(process.cwd(), "database/migrations");
  const db = openDatabase(databasePath);
  runMigrations(db, migrationsDir);
  seedDatabase(db, { passwordHashRounds: 4 });
  const context = createApp(db, { ...testOptions, ...overrides });

  return {
    ...context,
    db,
    cleanup() {
      db.close();
      fs.rmSync(directory, { recursive: true, force: true });
    }
  };
}
