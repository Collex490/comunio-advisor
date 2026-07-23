import { z } from "zod";
import { AppError } from "../../errors.js";

const LoginResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
  token_type: z.string().min(1).default("Bearer"),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().optional()
}).strict();

export type ComunioLoginTokens = z.infer<typeof LoginResponseSchema>;

export class VerifiedComunioLoginProvider {
  constructor(private readonly timeoutMs: number, private readonly timezone = "Europe/Berlin") {}

  async login(username: string, password: string): Promise<ComunioLoginTokens> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const body = new URLSearchParams({ username, password, tzoffset: String(this.offsetHours()) });
      const response = await fetch("https://www.comunio.co.uk/api/login", {
        method: "POST",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          accept: "application/json, text/plain, */*",
          "content-type": "application/x-www-form-urlencoded",
          origin: "https://www.comunio.co.uk",
          referer: "https://www.comunio.co.uk/",
          "x-timezone": this.timezone
        },
        body
      });
      if (response.status === 400 || response.status === 401 || response.status === 403) throw new AppError(401, "COMMUNIO_CREDENTIALS_INVALID", "Die Comunio-Zugangsdaten sind ungültig.");
      if (!response.ok) throw new AppError(502, "COMMUNIO_LOGIN_UNAVAILABLE", "Comunio konnte die Anmeldung nicht verarbeiten.");
      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) throw new AppError(502, "COMMUNIO_INVALID_LOGIN_RESPONSE", "Comunio lieferte keine gültige Anmeldeantwort.");
      let payload: unknown;
      try { payload = await response.json(); } catch { throw new AppError(502, "COMMUNIO_INVALID_LOGIN_RESPONSE", "Comunio lieferte keine gültige Anmeldeantwort."); }
      try { return LoginResponseSchema.parse(payload); } catch { throw new AppError(502, "COMMUNIO_INVALID_LOGIN_RESPONSE", "Comunio lieferte keine gültige Anmeldeantwort."); }
    } catch (error) {
      if (error instanceof AppError) throw error;
      if ((error as { name?: string }).name === "AbortError") throw new AppError(504, "COMMUNIO_LOGIN_TIMEOUT", "Die Comunio-Anmeldung hat das Zeitlimit überschritten.");
      throw new AppError(502, "COMMUNIO_LOGIN_ERROR", "Comunio war während der Anmeldung nicht erreichbar.");
    } finally { clearTimeout(timer); }
  }

  private offsetHours(): number {
    const now = new Date();
    const utc = new Date(now.toLocaleString("en-US", { timeZone: "UTC" }));
    const local = new Date(now.toLocaleString("en-US", { timeZone: this.timezone }));
    return Math.round((local.getTime() - utc.getTime()) / 3_600_000);
  }
}
