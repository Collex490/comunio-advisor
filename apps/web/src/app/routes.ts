export const APP_NAVIGATION = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/squad", label: "Kader" },
  { to: "/transfer-market", label: "Transfermarkt" },
  { to: "/lineup", label: "Aufstellung" },
  { to: "/history", label: "Historie" },
  { to: "/notifications", label: "Benachrichtigungen" }
] as const;
export const MAIN_NAVIGATION = [
  ...APP_NAVIGATION.slice(0,5),
  { to: "/league/clubs", label: "Vereine" },
  { to: "/media", label: "Medienwelt" },
  APP_NAVIGATION[5],
  { to: "/settings/club", label: "Einstellungen" }
] as const;

export const APP_ROUTES = [
  ...MAIN_NAVIGATION.map(({ to }) => to),
  "/players/:playerId",
  "/league/clubs",
  "/media",
  "/media/archive",
  "/settings/comunio",
  "/admin",
  "/admin/users",
  "/admin/invites",
  "/admin/system",
  "/comunio"
] as const;

export function isNavigationActive(currentPath: string, targetPath: string): boolean {
  return currentPath === targetPath || currentPath.startsWith(`${targetPath}/`);
}
