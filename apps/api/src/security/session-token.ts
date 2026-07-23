import { createHmac, randomBytes } from "node:crypto";
import { AppError } from "../errors.js";

export class SessionTokenService {
  constructor(private readonly secret: string) {
    if (secret.length < 32) {
      throw new AppError(500, "SESSION_CONFIGURATION_INVALID", "Session-Konfiguration ist ungültig.");
    }
  }

  create(): { token: string; tokenHash: string } {
    const token = randomBytes(32).toString("base64url");
    return { token, tokenHash: this.hash(token) };
  }

  hash(token: string): string {
    return createHmac("sha256", this.secret).update(token).digest("hex");
  }
}
