import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { MAIN_NAVIGATION } from "../app/routes";
import { useAuth } from "../auth/useAuth";
import { useComunioData } from "../comunio/ComunioDataContext";
import { useEffect, useState } from "react";
import { NotificationSummarySchema } from "@comunio/contracts";
import { fetchApi } from "../api/client";
import { useOptionalClubBranding } from "../club/useClubBranding";

export function Layout({ showComunioStatus = false }: { showComunioStatus?: boolean }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const branding = useOptionalClubBranding();
  const [unread,setUnread]=useState(0);
  useEffect(()=>{if(!user)return; void fetchApi("/me/comunio/notifications/summary",NotificationSummarySchema).then(v=>setUnread(v.unreadTotal)).catch(()=>setUnread(0));},[user]);

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return <div className="shell">
    <header className="topbar">
      <NavLink className="brand" to="/">
        <span className="brand-mark">{branding?.profile?.shortName?.slice(0,3) ?? "CA"}</span>
        <span><strong>{branding?.profile?.clubName ?? "Comunio Advisor"}</strong><small>{branding?.profile?.shortName ? "Lokale Vereinsidentität" : "Lokale, regelbasierte Entscheidungshilfe"}</small></span>
      </NavLink>
      {showComunioStatus && <HeaderComunioStatus />}
      <nav className="main-navigation" aria-label="Hauptnavigation">
        {user && MAIN_NAVIGATION.map(({ to, label }) => (
          <NavLink key={to} to={to} className={({ isActive }) => isActive ? "active" : undefined}>{label}{to==="/notifications" && unread>0 && <span className="nav-badge" aria-label={`${unread} ungelesene Benachrichtigungen`}>{unread>99?"99+":unread}</span>}</NavLink>
        ))}
        {user?.role === "admin" && <NavLink to="/admin" className={({ isActive }) => isActive ? "active" : undefined}>Admin</NavLink>}
        {user && <NavLink to="/settings/comunio" className={({ isActive }) => isActive ? "active" : undefined}>Comunio</NavLink>}
        {user ? <button className="nav-button" onClick={handleLogout}>Abmelden</button> : <>
          <NavLink to="/login">Anmelden</NavLink><NavLink to="/register">Registrieren</NavLink>
        </>}
      </nav>
    </header>
    <main className="page">
      <div className="dev-banner">Lokale Entwicklungsfassung · keine Comunio-Schreibzugriffe</div>
      <Outlet />
    </main>
  </div>;
}

function HeaderComunioStatus() {
  const { data } = useComunioData();
  const status = data?.sessionStatus?.status ?? "not_connected";
  const label = status === "connected" ? "Verbunden" : status === "session_expired" ? "Sitzung abgelaufen" : "Nicht verbunden";
  const run = data?.syncStatus?.run;
  return <div className="header-status" aria-label="Comunio-Status">
    <span className={`status-dot status-dot--${status}`} aria-hidden="true" />
    <span><strong>{label}</strong><small>{run ? `Sync: ${new Date(run.startedAt).toLocaleString("de-DE")}` : "Noch kein Sync"}</small></span>
    <NavLink to="/settings/comunio">Verwalten</NavLink>
  </div>;
}
