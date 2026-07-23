import fs from "node:fs";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { openDatabase, runMigrations } from "./database/database.js";
import { seedDatabase } from "./database/seed.js";

fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });
const db = openDatabase(env.DATABASE_PATH);
runMigrations(db, env.MIGRATIONS_DIR);
if (env.SEED_ON_START) seedDatabase(db, {
  passwordHashRounds: env.PASSWORD_HASH_ROUNDS,
  conoPassword: env.SEED_USER_PASSWORD,
  rivalPassword: env.SEED_RIVAL_PASSWORD
});

const { app } = createApp(db, {
  nodeEnv: env.NODE_ENV,
  webOrigin: env.WEB_ORIGIN,
  trustProxy: env.TRUST_PROXY,
  openRegistrationEnabled: env.OPEN_REGISTRATION_ENABLED,
  sessionCookieName: env.SESSION_COOKIE_NAME,
  sessionTtlSeconds: env.SESSION_TTL_SECONDS,
  sessionSecret: env.SESSION_SECRET,
  passwordHashRounds: env.PASSWORD_HASH_ROUNDS,
  comunioProvider: env.COMMUNIO_PROVIDER,
  encryptionKey: env.EXTERNAL_ACCOUNT_ENCRYPTION_KEY,
  encryptionKeyVersion: env.EXTERNAL_ACCOUNT_ENCRYPTION_KEY_VERSION,
  comunioApiBaseUrl: env.COMMUNIO_API_BASE_URL,
  comunioReadOnlyEnabled: env.COMMUNIO_READ_ONLY_ENABLED,
  comunioCommunityId: env.COMMUNIO_COMMUNITY_ID,
  comunioRemoteUserId: env.COMMUNIO_REMOTE_USER_ID,
  comunioSyncTimeoutMs: env.COMMUNIO_SYNC_TIMEOUT_MS,
  comunioMaxRedirects: env.COMMUNIO_MAX_REDIRECTS,
  newsProvider: env.NEWS_PROVIDER,
  newsRssFeeds: env.NEWS_RSS_FEEDS,
  newsTimeoutMs: env.NEWS_TIMEOUT_MS
  ,aiProvider: env.AI_PROVIDER,
  openAiApiKey: env.OPENAI_API_KEY,
  openAiModel: env.OPENAI_MODEL,
  aiTimeoutMs: env.AI_TIMEOUT_MS,
  aiMaxArticles: env.AI_MAX_ARTICLES,
  aiCacheTtlHours: env.AI_CACHE_TTL_HOURS,
  uploadDir: env.UPLOAD_DIR,
  notificationMarketValuePercent: env.NOTIFICATION_MARKET_VALUE_PERCENT,
  notificationMarketValueAbsolute: env.NOTIFICATION_MARKET_VALUE_ABSOLUTE,
  notificationBudgetWarning: env.NOTIFICATION_BUDGET_WARNING
});

const server = app.listen(env.API_PORT, env.API_HOST, () => {
  console.log(`Comunio Advisor API läuft unter http://${env.API_HOST}:${env.API_PORT}`);
});

function shutdown(): void {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
