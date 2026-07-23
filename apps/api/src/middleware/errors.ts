import type { ErrorRequestHandler, RequestHandler } from "express";
import { ApiErrorSchema } from "@comunio/contracts";
import { ZodError } from "zod";
import { AppError } from "../errors.js";

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, "ROUTE_NOT_FOUND", "Route nicht gefunden."));
};

type NodeEnvironment = "development" | "test" | "production";

function safeZodIssues(error: ZodError) {
  return error.issues.map((issue) => {
    const typedIssue = issue as typeof issue & { expected?: unknown; received?: unknown };
    return {
      path: issue.path.map(String).join(".") || "<root>",
      code: issue.code,
      ...(issue.code === "invalid_type" && typeof typedIssue.expected === "string" ? { expectedType: typedIssue.expected } : {}),
      ...(issue.code === "invalid_type" && typeof typedIssue.received === "string" ? { receivedType: typedIssue.received } : {})
    };
  });
}

export function createErrorHandler(nodeEnv: NodeEnvironment): ErrorRequestHandler {
  return (error, req, res, _next) => {
  void _next;
  if (error instanceof ZodError && nodeEnv !== "production" && req.method === "GET") {
    console.warn("API response validation diagnostic", {
      method: req.method,
      path: req.path,
      issues: safeZodIssues(error)
    });
  }
  if (!(error instanceof AppError) && !(error instanceof ZodError)) {
    console.error("Unexpected API error", error);
  }
  const appError = error instanceof AppError
    ? error
    : error instanceof ZodError
      ? new AppError(400, "VALIDATION_ERROR", "Ungültige Anfrage.", error.flatten())
      : new AppError(500, "INTERNAL_ERROR", "Interner Serverfehler.");

  const body = ApiErrorSchema.parse({
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details === undefined ? {} : { details: appError.details })
    }
  });
  res.status(appError.status).json(body);
  };
}
