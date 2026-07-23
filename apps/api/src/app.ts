import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import type { SqliteDatabase } from "./database/database.js";
import { createRepositories } from "./repositories/repositories.js";
import { createServices } from "./services/services.js";
import { requireUser, sessionAuth } from "./middleware/auth.js";
import { createErrorHandler, notFoundHandler } from "./middleware/errors.js";
import { requireTrustedOrigin } from "./middleware/origin.js";
import { authRoutes, healthRoutes, protectedApiRoutes, publicApiRoutes } from "./routes/routes.js";

export type AppOptions = {
  nodeEnv: "development" | "test" | "production";
  webOrigin: string;
  trustProxy: boolean;
  openRegistrationEnabled: boolean;
  sessionCookieName: string;
  sessionTtlSeconds: number;
  sessionSecret: string;
  passwordHashRounds: number;
  comunioProvider: string;
  encryptionKey: string;
  encryptionKeyVersion: string;
  comunioApiBaseUrl: string;
  comunioReadOnlyEnabled: boolean;
  comunioCommunityId: string;
  comunioRemoteUserId: string;
  comunioSyncTimeoutMs: number;
  comunioMaxRedirects: number;
  newsProvider: "null" | "rss";
  newsRssFeeds: string;
  newsTimeoutMs: number;
  aiProvider: "null" | "openai";
  openAiApiKey: string;
  openAiModel: string;
  aiTimeoutMs: number;
  aiMaxArticles: number;
  aiCacheTtlHours: number;
  uploadDir?: string;
  notificationMarketValuePercent?: number; notificationMarketValueAbsolute?: number; notificationBudgetWarning?: number;
};

export function createApp(db: SqliteDatabase, options: AppOptions) {
  const repositories = createRepositories(db);
  const services = createServices(repositories, options);
  const app = express();
  if (options.trustProxy) app.set("trust proxy", 1);

  app.disable("x-powered-by");
  app.use(cors({ origin: options.webOrigin, credentials: true, methods: ["GET", "POST", "PUT", "DELETE"] }));
  app.use(requireTrustedOrigin(options.webOrigin));
  app.use(express.json({ limit: "8mb" }));
  app.use(healthRoutes(() => {
    try {
      db.prepare("SELECT 1").get();
      return true;
    } catch {
      return false;
    }
  }));

  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: options.nodeEnv === "production",
    path: "/",
    maxAge: options.sessionTtlSeconds * 1000
  };
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: options.nodeEnv === "test" ? 100 : 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Zu viele Anmeldeversuche. Bitte später erneut versuchen." } }
  });

  app.use("/api/v1", sessionAuth(services, options.sessionCookieName));
  app.use(["/api/v1/auth/login", "/api/v1/auth/register", "/api/v1/auth/invites/register"], authLimiter);
  app.use("/api/v1/auth", authRoutes(services, options.sessionCookieName, cookieOptions, options.openRegistrationEnabled));
  app.use("/api/v1", publicApiRoutes(repositories, services));
  app.use("/api/v1", requireUser, protectedApiRoutes(services, repositories));
  app.use(notFoundHandler);
  app.use(createErrorHandler(options.nodeEnv));

  return { app, repositories, services };
}
