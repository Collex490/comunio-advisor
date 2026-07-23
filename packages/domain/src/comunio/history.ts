export const HISTORY_TIMEZONE = "Europe/Berlin" as const;

export type NumericChange = {
  previous: number | null;
  current: number | null;
  absolute: number | null;
  percentage: number | null;
};

export function calculateValueChange(previous: number | null, current: number | null): NumericChange {
  if (previous === null || current === null) return { previous, current, absolute: null, percentage: null };
  const absolute = current - previous;
  return { previous, current, absolute, percentage: previous === 0 ? null : absolute / Math.abs(previous) };
}

function calendarDay(isoDate: string, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date(isoDate));
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

/** Selects the chronologically last real observation for every local calendar day. */
export function selectDailyLast<T extends { capturedAt: string }>(points: T[], timezone = HISTORY_TIMEZONE): T[] {
  const sorted = [...points].sort((left, right) => left.capturedAt.localeCompare(right.capturedAt));
  const byDay = new Map<string, T>();
  for (const point of sorted) byDay.set(calendarDay(point.capturedAt, timezone), point);
  return [...byDay.values()];
}

export function nullableExtrema(values: Array<number | null>): { highest: number | null; lowest: number | null } {
  const available = values.filter((value): value is number => value !== null);
  return available.length === 0 ? { highest: null, lowest: null } : { highest: Math.max(...available), lowest: Math.min(...available) };
}
