export function centsToEuro(cents: number): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  }).format(cents / 100);
}

export function assertTeamOwnership(userId: string, teamUserId: string): void {
  if (userId !== teamUserId) {
    throw new Error("OWNERSHIP_VIOLATION");
  }
}

export * from "./comunio/squad-analysis.js";
export * from "./comunio/transfer-market-analysis.js";
export * from "./comunio/history.js";
export * from "./comunio/player-metrics.js";
export * from "./comunio/lineup-analysis.js";
