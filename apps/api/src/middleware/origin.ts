import type { RequestHandler } from "express";
import { AppError } from "../errors.js";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export function requireTrustedOrigin(webOrigin: string): RequestHandler {
  return (req, _res, next) => {
    const origin = req.headers.origin;
    if (!safeMethods.has(req.method) && origin && origin !== webOrigin) {
      next(new AppError(403, "UNTRUSTED_ORIGIN", "Anfrage von einer nicht erlaubten Herkunft."));
      return;
    }
    next();
  };
}
