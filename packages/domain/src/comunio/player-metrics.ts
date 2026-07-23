export const HEALTHY_PLAYER_STATUSES = ["fit", "available", "active", "ok"] as const;

export function finiteMetricOrNull(value: number | null): number | null {
  return value !== null && Number.isFinite(value) ? value : null;
}

export function pointsPerMillion(player: { points: number | null; marketValue: number | null }): number | null {
  const points = finiteMetricOrNull(player.points);
  const marketValue = finiteMetricOrNull(player.marketValue);
  if (points === null || marketValue === null || marketValue <= 0) return null;
  return Math.round((points / (marketValue / 1_000_000)) * 100) / 100;
}

export function hasUnusualPlayerStatus(status: string | null): boolean {
  if (status === null) return false;
  return !HEALTHY_PLAYER_STATUSES.includes(status.trim().toLowerCase() as typeof HEALTHY_PLAYER_STATUSES[number]);
}
