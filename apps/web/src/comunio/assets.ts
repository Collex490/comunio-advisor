export type ComunioPlayerPhotoSize = "s" | "m" | "b";

function validId(value: string | number | null | undefined): string | null {
  const normalized = value === null || value === undefined ? "" : String(value).trim();
  return /^[A-Za-z0-9_-]+$/.test(normalized) ? normalized : null;
}

/** Builds the public Comunio player-photo URL from the stable remote player id. */
export function getComunioPlayerPhotoUrl(playerId: string | number | null | undefined, size: ComunioPlayerPhotoSize = "b"): string | null {
  const id = validId(playerId);
  return id === null ? null : `https://www.comunio.co.uk/api/players/${encodeURIComponent(id)}/photo?size=${size}`;
}

/** Builds the public Comunio club-logo URL from the stable remote club id. */
export function getComunioClubLogoUrl(clubId: string | number | null | undefined, size: number | string = 25): string | null {
  const id = validId(clubId);
  const normalizedSize = String(size).trim();
  return id === null || !/^\d+$/.test(id) || !/^\d+$/.test(normalizedSize)
    ? null
    : `https://classic.comunio.co.uk/clubImg.phtml/${encodeURIComponent(id)}.gif?size=${normalizedSize}`;
}
