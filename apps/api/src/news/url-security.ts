import { isIP } from "node:net";
import dns from "node:dns/promises";
import { AppError } from "../errors.js";
import { NewsSourceRegistry } from "./source-registry.js";

export function validateNewsUrl(value: string, registry: NewsSourceRegistry): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw new AppError(502, "NEWS_URL_INVALID", "Die News-URL ist ungültig."); }
  if (url.protocol !== "https:" || url.username || url.password || url.port) throw new AppError(502, "NEWS_URL_UNSAFE", "Die News-URL ist nicht sicher.");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || isIP(host) || host === "0.0.0.0" || host === "::1" || host.startsWith("127.")) throw new AppError(502, "NEWS_PRIVATE_TARGET", "Private News-Ziele sind nicht erlaubt.");
  if (!registry.getByDomain(host)) throw new AppError(502, "NEWS_DOMAIN_NOT_ALLOWED", "Die News-Domain ist nicht freigegeben.");
  return url;
}

export function canonicalizeNewsUrl(value: string, registry: NewsSourceRegistry): string {
  const url = validateNewsUrl(value, registry);
  for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
  url.hash = "";
  return url.toString();
}

export async function validateNewsTarget(value: string, registry: NewsSourceRegistry): Promise<URL> {
  const url = validateNewsUrl(value, registry);
  const addresses = await dns.lookup(url.hostname, { all: true, verbatim: true });
  if (addresses.some(({ address }) => isPrivateAddress(address))) throw new AppError(502, "NEWS_PRIVATE_TARGET", "Private News-Ziele sind nicht erlaubt.");
  return url;
}

function isPrivateAddress(address: string): boolean {
  if (address.includes(":")) return address === "::1" || address.toLowerCase().startsWith("fc") || address.toLowerCase().startsWith("fd") || address.toLowerCase().startsWith("fe8") || address.toLowerCase().startsWith("fe9") || address.toLowerCase().startsWith("fea") || address.toLowerCase().startsWith("feb");
  const parts = address.split(".").map(Number); return parts[0] === 10 || parts[0] === 127 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168) || parts[0] === 0;
}
