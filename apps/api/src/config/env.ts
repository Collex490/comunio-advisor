import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

function findProjectRoot(start: string): string {
  let current = path.resolve(start);
  while (true) {
    const packageFile = path.join(current, "package.json");
    if (fs.existsSync(packageFile)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(packageFile, "utf8")) as { name?: string };
        if (pkg.name === "comunio-advisor-web") return current;
      } catch {
        // Continue walking when this is not the workspace root.
      }
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
    }
    current = parent;
  }
}

export const projectRoot = findProjectRoot(process.cwd());
dotenv.config({ path: path.join(projectRoot, ".env") });

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_HOST: z.string().default("127.0.0.1"),
  API_PORT: z.coerce.number().int().positive().default(8787),
  DATABASE_PATH: z.string().default("./storage/database/comunio-advisor.sqlite"),
  MIGRATIONS_DIR: z.string().default("./database/migrations"),
  UPLOAD_DIR: z.string().default("./storage/uploads"),
  SEED_ON_START: z.enum(["true", "false"]).default("false"),
  SEED_USER_PASSWORD: z.string().default("Cono-Dev-2026!"),
  SEED_RIVAL_PASSWORD: z.string().default("Rival-Dev-2026!"),
  PASSWORD_HASH_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  SESSION_COOKIE_NAME: z.string().min(1).default("comunio_session"),
  SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(604800),
  SESSION_SECRET: z.string().min(32).default("development-only-session-secret-change-me"),
  EXTERNAL_ACCOUNT_ENCRYPTION_KEY: z.string().default(""),
  EXTERNAL_ACCOUNT_ENCRYPTION_KEY_VERSION: z.string().min(1).default("v1"),
  WEB_ORIGIN: z.string().url().default("http://127.0.0.1:5173"),
  TRUST_PROXY: z.enum(["true", "false"]).default("false"),
  OPEN_REGISTRATION_ENABLED: z.enum(["auto", "true", "false"]).default("auto"),
  COMMUNIO_PROVIDER: z.string().default("premier-league"),
  COMMUNIO_BASE_URL: z.string().default(""),
  COMMUNIO_LOGIN_URL: z.string().default(""),
  COMMUNIO_API_BASE_URL: z.string().default(""),
  COMMUNIO_COMMUNITY_ID: z.string().default(""),
  COMMUNIO_REMOTE_USER_ID: z.string().default(""),
  COMMUNIO_READ_ONLY_ENABLED: z.enum(["true", "false"]).default("false"),
  COMMUNIO_SYNC_TIMEOUT_MS: z.coerce.number().int().positive().max(30000).default(10000),
  COMMUNIO_MAX_REDIRECTS: z.coerce.number().int().min(0).max(5).default(3),
  NEWS_PROVIDER: z.enum(["null", "rss"]).default("null"),
  NEWS_RSS_FEEDS: z.string().default(""),
  NEWS_TIMEOUT_MS: z.coerce.number().int().positive().max(30000).default(8000)
  ,AI_PROVIDER: z.enum(["null", "openai"]).default("null")
  ,OPENAI_API_KEY: z.string().default("")
  ,OPENAI_MODEL: z.string().default("gpt-5-mini")
  ,AI_TIMEOUT_MS: z.coerce.number().int().positive().max(30000).default(15000)
  ,AI_MAX_ARTICLES: z.coerce.number().int().positive().max(8).default(8)
  ,AI_CACHE_TTL_HOURS: z.coerce.number().positive().max(168).default(6)
  ,NOTIFICATION_MARKET_VALUE_PERCENT: z.coerce.number().positive().default(5)
  ,NOTIFICATION_MARKET_VALUE_ABSOLUTE: z.coerce.number().int().nonnegative().default(500000)
  ,NOTIFICATION_BUDGET_WARNING: z.coerce.number().int().nonnegative().default(1000000)
});

const parsed = EnvSchema.parse(process.env);

if (parsed.NODE_ENV === "production" && parsed.SESSION_SECRET.startsWith("development-only-")) {
  throw new Error("SESSION_SECRET muss in Produktion durch ein eigenes Secret ersetzt werden.");
}
if (parsed.NODE_ENV === "production") {
  const key = Buffer.from(parsed.EXTERNAL_ACCOUNT_ENCRYPTION_KEY, "base64");
  if (key.length !== 32) {
    throw new Error("EXTERNAL_ACCOUNT_ENCRYPTION_KEY muss in Produktion ein Base64-codierter 32-Byte-Schlüssel sein.");
  }
}

function resolveFromRoot(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(projectRoot, value);
}

export const env = {
  ...parsed,
  DATABASE_PATH: resolveFromRoot(parsed.DATABASE_PATH),
  MIGRATIONS_DIR: resolveFromRoot(parsed.MIGRATIONS_DIR),
  UPLOAD_DIR: resolveFromRoot(parsed.UPLOAD_DIR),
  SEED_ON_START: parsed.SEED_ON_START === "true",
  TRUST_PROXY: parsed.TRUST_PROXY === "true",
  OPEN_REGISTRATION_ENABLED: parsed.OPEN_REGISTRATION_ENABLED === "auto"
    ? parsed.NODE_ENV !== "production"
    : parsed.OPEN_REGISTRATION_ENABLED === "true",
  COMMUNIO_READ_ONLY_ENABLED: parsed.COMMUNIO_READ_ONLY_ENABLED === "true"
};
