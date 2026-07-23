import type { RequestHandler } from "express";
import { AppError } from "../errors.js";
import type { Services } from "../services/services.js";

function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return undefined;
}

export function sessionAuth(services: Services, cookieName: string): RequestHandler {
  return (req, _res, next) => {
    try {
      const token = readCookie(req.headers.cookie, cookieName);
      req.sessionToken = token;
      const user = services.auth.authenticate(token);
      if (user) req.user = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export const requireUser: RequestHandler = (req, _res, next) => {
  if (!req.user) {
    next(new AppError(401, "UNAUTHENTICATED", "Anmeldung erforderlich."));
    return;
  }
  next();
};
