import type { ClubMedia, PlayerMedia } from "@comunio/contracts";
import { useEffect, useState } from "react";
import { getComunioClubLogoUrl, getComunioPlayerPhotoUrl, type ComunioPlayerPhotoSize } from "../comunio/assets";

export function canRenderRemoteMedia(
  media: { imageUrl?: string | null; thumbnailUrl?: string | null; logoUrl?: string | null; source: string; status: string } | null,
  allowedDomains: string[],
  failed = false
): boolean {
  if (failed || media?.status !== "available" || media.source === "none") return false;
  const url = media?.imageUrl ?? media?.logoUrl ?? null;
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password
      && allowedDomains.map((domain) => domain.toLowerCase()).includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function initials(value: string): string {
  const result = value.trim().split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toLocaleUpperCase("de");
  return result || "—";
}

export function PlayerAvatar({ name, position, playerId, media = null, allowedDomains = [], size = "medium" }: {
  name: string; position?: string | null; playerId?: string | null; media?: PlayerMedia | null; allowedDomains?: string[]; size?: "small" | "medium" | "large" | "hero";
}) {
  const [failed, setFailed] = useState(false);
  const photoSize: ComunioPlayerPhotoSize = size === "hero" || size === "large" ? "b" : size === "small" ? "s" : "m";
  const preferredUrl = getComunioPlayerPhotoUrl(playerId ?? (media?.source === "comunio" ? media.playerId : null), photoSize) ?? (size === "small" || size === "medium" ? media?.thumbnailUrl ?? media?.imageUrl ?? null : media?.imageUrl ?? null);
  useEffect(() => setFailed(false), [preferredUrl]);
  const renderableMedia = media && preferredUrl ? { ...media, imageUrl: preferredUrl } : media;
  const directImage = (playerId !== null && playerId !== undefined || media?.source === "comunio") && preferredUrl?.startsWith("https://www.comunio.co.uk/");
  if (!failed && (directImage || canRenderRemoteMedia(renderableMedia, allowedDomains, failed))) return <img
    className={`player-avatar player-avatar--${size}`} src={preferredUrl!} alt={`Spielerbild von ${name}`}
    loading={size === "hero" ? "eager" : "lazy"} fetchPriority={size === "hero" ? "high" : "auto"}
    decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)}
  />;
  return <span className={`player-avatar player-avatar--${size} player-avatar--fallback`} aria-label={`Spielerbild-Fallback für ${name}`}>
    <strong>{initials(name)}</strong>{position && <small>{position.slice(0, 2).toLocaleUpperCase("de")}</small>}
  </span>;
}

export function ClubLogo({ clubName, clubId, media = null, allowedDomains = [], size = "medium" }: {
  clubName: string | null; clubId?: string | null; media?: ClubMedia | null; allowedDomains?: string[]; size?: "small" | "medium" | "large";
}) {
  const [failed, setFailed] = useState(false);
  const name = clubName ?? "Verein unbekannt";
  const directLogo = getComunioClubLogoUrl(clubId ?? (media?.source === "comunio" && /^\d+$/.test(media.clubKey) ? media.clubKey : null));
  const logoUrl = directLogo ?? media?.logoUrl ?? null;
  useEffect(() => setFailed(false), [logoUrl]);
  if (!failed && (directLogo !== null || canRenderRemoteMedia(media, allowedDomains, failed))) return <img
    className={`club-badge club-badge--${size}`} src={logoUrl!} alt={`Vereinslogo von ${name}`}
    loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)}
  />;
  const colors = media?.status === "available" ? { backgroundColor: media.primaryColor ?? undefined, borderColor: media.secondaryColor ?? undefined } : undefined;
  return <span className={`club-badge club-badge--${size} club-badge--fallback`} style={colors} aria-label={`Vereinslogo-Fallback für ${name}`}>{initials(name)}</span>;
}

/** Backwards-compatible name for existing call sites. */
export const ClubBadge = ClubLogo;

export function playerMediaFromCatalog(catalog: { players: PlayerMedia[] } | null | undefined, playerId: string): PlayerMedia | null {
  return catalog?.players.find((item) => item.playerId === playerId) ?? { playerId, imageUrl: getComunioPlayerPhotoUrl(playerId), thumbnailUrl: getComunioPlayerPhotoUrl(playerId, "s"), source: "comunio", attribution: null, license: null, fetchedAt: null, status: "available" };
}

export function normalizedClubKey(clubId: string | null, clubName: string | null): string | null {
  return clubId ?? clubName?.trim().toLocaleLowerCase("de").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") ?? null;
}

export function clubMediaFromCatalog(catalog: { clubs: ClubMedia[] } | null | undefined, clubId: string | null, clubName: string | null): ClubMedia | null {
  const key = normalizedClubKey(clubId, clubName);
  return key === null ? null : catalog?.clubs.find((item) => item.clubKey === key) ?? { clubKey: key, logoUrl: getComunioClubLogoUrl(clubId), source: "comunio", attribution: null, license: null, primaryColor: null, secondaryColor: null, fetchedAt: null, status: "available" };
}
