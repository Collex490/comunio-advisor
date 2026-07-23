import { AppError } from "../../errors.js";
import { ZodError } from "zod";

export type ComunioHttpConfig = {
  apiBaseUrl: string;
  timeoutMs: number;
  maxRedirects: number;
  nodeEnv: "development" | "test" | "production";
  onSessionExpired?: (connectionKey: string) => void;
};

export type ComunioDataArea = "root" | "squad" | "lineup" | "market" | "offers" | "standings" | "stats" | "matchday";

export type ComunioQueryValue = string | null | undefined;
export type ComunioQuery = Record<string, ComunioQueryValue>;

type CookieJar = Map<string, string>;

export type ComunioSessionHeaders = {
  cookieHeader: string;
  authorizationHeader?: string;
};

function parseSetCookies(values: string[] | undefined, jar: CookieJar): void {
  for (const value of values ?? []) {
    const first = value.split(";", 1)[0];
    const separator = first.indexOf("=");
    if (separator <= 0) continue;
    jar.set(first.slice(0, separator), first.slice(separator + 1));
  }
}

function setCookieValues(headers: Headers): string[] {
  const getSetCookie = (headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  if (typeof getSetCookie === "function") return getSetCookie.call(headers);
  const value = headers.get("set-cookie");
  return value ? [value] : [];
}

function jsonType(value: unknown): string {
  if (value === null) return "null";
  return Array.isArray(value) ? "array" : typeof value;
}

function structuralSummary(value: unknown) {
  const summary: {
    topLevelType: string;
    topLevelKeys?: string[];
    arrayLength?: number;
    firstElementKeys?: string[];
  } = { topLevelType: jsonType(value) };
  if (Array.isArray(value)) {
    summary.arrayLength = value.length;
    const first = value[0];
    if (first && typeof first === "object" && !Array.isArray(first)) {
      summary.firstElementKeys = Object.keys(first).sort().slice(0, 50);
    }
  } else if (value && typeof value === "object") {
    summary.topLevelKeys = Object.keys(value).sort().slice(0, 50);
  }
  return summary;
}

function zodIssueSummary(issue: ZodError["issues"][number]) {
  const typeIssue = issue as typeof issue & { expected?: unknown; received?: unknown };
  return {
    path: issue.path.map(String).join(".") || "<root>",
    code: issue.code,
    ...(typeof typeIssue.expected === "string" ? { expectedType: typeIssue.expected } : {}),
    ...(typeof typeIssue.received === "string" ? { receivedType: typeIssue.received } : {})
  };
}

export class ComunioHttpClient {
  private readonly jars = new Map<string, CookieJar>();
  private readonly authorizationHeaders = new Map<string, string>();

  constructor(private readonly config: ComunioHttpConfig) {}

  cookieHeader(connectionKey: string): string | undefined {
    const jar = this.jars.get(connectionKey);
    if (!jar || jar.size === 0) return undefined;
    return [...jar.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
  }

  setSessionHeaders(connectionKey: string, input: ComunioSessionHeaders): void {
    const jar: CookieJar = new Map();
    for (const item of input.cookieHeader.split(";")) {
      const separator = item.indexOf("=");
      if (separator > 0) jar.set(item.slice(0, separator).trim(), item.slice(separator + 1).trim());
    }
    if (jar.size > 0) this.jars.set(connectionKey, jar);
    else this.jars.delete(connectionKey);

    if (input.authorizationHeader) this.authorizationHeaders.set(connectionKey, input.authorizationHeader);
    else this.authorizationHeaders.delete(connectionKey);
  }

  clearSession(connectionKey: string): void {
    this.jars.delete(connectionKey);
    this.authorizationHeaders.delete(connectionKey);
  }

  async getJson<T>(connectionKey: string, path: string, query: ComunioQuery, parse: (value: unknown) => T, dataArea?: ComunioDataArea): Promise<T> {
    if (!this.config.apiBaseUrl) {
      throw new AppError(503, "COMUNIO_API_NOT_CONFIGURED", "Die read-only Comunio-API ist nicht konfiguriert.");
    }
    const url = new URL(path, this.config.apiBaseUrl.endsWith("/") ? this.config.apiBaseUrl : `${this.config.apiBaseUrl}/`);
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined) continue;
      if (value === null) {
        const flag = encodeURIComponent(key);
        url.search = `${url.search ? `${url.search}&` : "?"}${flag}`;
      } else {
        url.searchParams.set(key, value);
      }
    }

    const expectedOrigin = new URL(this.config.apiBaseUrl).origin;
    let current = url;
    for (let redirect = 0; redirect <= this.config.maxRedirects; redirect += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
      try {
        const cookieHeader = this.cookieHeader(connectionKey);
        const authorizationHeader = this.authorizationHeaders.get(connectionKey);
        const sendsSessionHeaders = current.origin === expectedOrigin;
        const cookiePresent = sendsSessionHeaders && Boolean(cookieHeader);
        const authorizationPresent = sendsSessionHeaders && Boolean(authorizationHeader);
        const sessionHeaders = sendsSessionHeaders
          ? {
              ...(cookieHeader ? { cookie: cookieHeader } : {}),
              ...(authorizationHeader ? { authorization: authorizationHeader } : {})
            }
          : {};
        if (this.config.nodeEnv === "development") {
          console.info("Comunio request debug", {
            connectionKey,
            cookiePresent,
            authorizationPresent,
            authorizationStartsWithBearer: authorizationPresent && authorizationHeader!.startsWith("Bearer "),
            targetUrl: current.toString(),
            method: "GET"
          });
        }
        const response = await fetch(current, {
          method: "GET",
          redirect: "manual",
          signal: controller.signal,
          headers: {
            accept: "application/json",
            ...sessionHeaders
          }
        });
        if (current.origin === expectedOrigin) parseSetCookies(setCookieValues(response.headers), this.jar(connectionKey));
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get("location");
          if (!location || redirect === this.config.maxRedirects) throw new AppError(502, "COMUNIO_REDIRECT_LIMIT", "Die Comunio-Antwort enthielt zu viele Weiterleitungen.");
          current = new URL(location, current);
          continue;
        }
        if (response.status === 401) {
          this.clearSession(connectionKey);
          this.config.onSessionExpired?.(connectionKey);
          throw new AppError(401, "COMUNIO_SESSION_EXPIRED", "Die Comunio-Sitzung ist abgelaufen. Bitte einmal neu verbinden.");
        }
        if (response.status === 403) throw new AppError(403, "COMUNIO_FORBIDDEN", "Comunio verweigert den read-only Zugriff.");
        if (response.status === 429) throw new AppError(429, "COMUNIO_RATE_LIMITED", "Comunio begrenzt die Anfragefrequenz.");
        if (!response.ok) throw new AppError(502, "COMUNIO_REMOTE_ERROR", `Comunio antwortete mit HTTP ${response.status}.`);
        let payload: unknown;
        try { payload = await response.json(); } catch { throw new AppError(502, "COMUNIO_INVALID_JSON", "Comunio lieferte keine gültige JSON-Antwort."); }
        try {
          return parse(payload);
        } catch (error) {
          if (dataArea && this.config.nodeEnv !== "production") {
            console.warn("Comunio schema diagnostic", {
              dataArea,
              httpStatus: response.status,
              ...structuralSummary(payload),
              issues: error instanceof ZodError
                ? error.issues.slice(0, 50).map(zodIssueSummary)
                : []
            });
          }
          const suffix = dataArea ? `_${dataArea.toUpperCase()}` : "";
          const message = dataArea
            ? `Die Comunio-Antwort fÃ¼r '${dataArea}' entspricht nicht dem erwarteten Vertrag.`
            : "Die Comunio-Antwort entspricht nicht dem erwarteten Vertrag.";
          throw new AppError(502, `COMUNIO_SCHEMA_INVALID${suffix}`, message);
        }
      } catch (error) {
        if (error instanceof AppError) throw error;
        if ((error as { name?: string }).name === "AbortError") throw new AppError(504, "COMUNIO_TIMEOUT", "Die Comunio-Anfrage hat das Zeitlimit überschritten.");
        throw new AppError(502, "COMUNIO_NETWORK_ERROR", "Comunio war nicht erreichbar.");
      } finally { clearTimeout(timer); }
    }
    throw new AppError(502, "COMUNIO_REDIRECT_LIMIT", "Die Comunio-Antwort enthielt zu viele Weiterleitungen.");
  }

  private jar(key: string): CookieJar {
    let jar = this.jars.get(key);
    if (!jar) { jar = new Map(); this.jars.set(key, jar); }
    return jar;
  }
}
