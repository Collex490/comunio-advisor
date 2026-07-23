import { StaticMediaProvider } from "./media-provider.js";

// Kontrollierter Erweiterungspunkt. Derzeit sind keine rechtlich und technisch
// belegten Spielerbilder, Vereinslogos oder Remote-Domains freigegeben.
export function createDefaultMediaProvider() {
  return new StaticMediaProvider({ players: [], clubs: [], allowedDomains: [] });
}
