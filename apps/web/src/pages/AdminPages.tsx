import { AdminResetPasswordRequestSchema, AdminSystemStatusResponseSchema, AdminUpdateUserRoleRequestSchema, AdminUsersResponseSchema, CreateInviteResponseSchema, InvitesResponseSchema } from "@comunio/contracts";
import { useEffect, useState, type FormEvent } from "react";
import { NavLink } from "react-router-dom";
import { fetchApi } from "../api/client";
import { useAuth } from "../auth/useAuth";
import { Loading } from "../components/States";

function AdminNav() {
  return <nav className="admin-tabs" aria-label="Adminbereich">
    <NavLink to="/admin">Dashboard</NavLink>
    <NavLink to="/admin/users">Benutzer</NavLink>
    <NavLink to="/admin/invites">Einladungen</NavLink>
    <NavLink to="/admin/system">System</NavLink>
  </nav>;
}

export function AdminDashboardPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadDashboard>> | null>(null);
  useEffect(() => { void loadDashboard().then(setData); }, []);
  return <section className="panel"><AdminNav /><h1>Admin Dashboard</h1>{!data ? <Loading /> : <div className="metric-grid">
    <article className="metric-card"><span>Aktive Benutzer</span><strong>{data.users.activeUserCount}</strong></article>
    <article className="metric-card"><span>Freie Plätze</span><strong>{data.users.freeSlots}</strong></article>
    <article className="metric-card"><span>Aktive Einladungen</span><strong>{data.invites.invites.filter((invite) => invite.status === "active").length}</strong></article>
    <article className="metric-card"><span>Abgelaufene Einladungen</span><strong>{data.invites.invites.filter((invite) => invite.status === "expired").length}</strong></article>
  </div>}</section>;
}

async function loadDashboard() {
  const [users, invites] = await Promise.all([
    fetchApi("/admin/users", AdminUsersResponseSchema),
    fetchApi("/admin/invites", InvitesResponseSchema)
  ]);
  return { users, invites };
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchUsers>> | null>(null);
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [error, setError] = useState("");
  const refresh = () => fetchUsers().then(setData).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Benutzer konnten nicht geladen werden."));
  useEffect(() => { void refresh(); }, []);
  async function setStatus(userId: string, action: "activate" | "deactivate") {
    setError("");
    try {
      setData(await fetchApi(`/admin/users/${userId}/${action}`, AdminUsersResponseSchema, { method: "POST" }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Status konnte nicht geändert werden.");
    }
  }
  async function changeRole(userId: string, role: "admin" | "user") {
    setError("");
    try {
      setData(await fetchApi(`/admin/users/${userId}/role`, AdminUsersResponseSchema, { method: "POST", body: JSON.stringify(AdminUpdateUserRoleRequestSchema.parse({ role })) }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Rolle konnte nicht geändert werden.");
    }
  }
  async function resetPassword(event: FormEvent) {
    event.preventDefault();
    if (!resetUserId) return;
    setError("");
    try {
      setData(await fetchApi(`/admin/users/${resetUserId}/reset-password`, AdminUsersResponseSchema, { method: "POST", body: JSON.stringify(AdminResetPasswordRequestSchema.parse({ password: temporaryPassword })) }));
      setResetUserId(null);
      setTemporaryPassword("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Passwort konnte nicht zurückgesetzt werden.");
    }
  }
  async function endSessions(userId: string) {
    setError("");
    try {
      setData(await fetchApi(`/admin/users/${userId}/end-sessions`, AdminUsersResponseSchema, { method: "POST" }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sitzungen konnten nicht beendet werden.");
    }
  }
  return <section className="panel"><AdminNav /><h1>Benutzer</h1>{error && <p className="form-error" role="alert">{error}</p>}{!data ? <Loading /> : <>
    <p>{data.activeUserCount} von {data.userLimit} Benutzerplätzen belegt. Freie Plätze: {data.freeSlots}.</p>
    <div className="table-list">{data.users.map((user) => <article className="table-row" key={user.id}>
      <span><strong>{user.displayName}</strong><small>{user.email}</small></span>
      <span>{user.role.toUpperCase()} · {user.status}{user.mustChangePassword ? " · Passwortwechsel nötig" : ""}<small>{user.lastLoginAt ? `Letzter Login ${new Date(user.lastLoginAt).toLocaleString("de-DE")}` : "Noch kein Login erfasst"}</small></span>
      <span>{currentUser?.role === "superadmin" && user.role !== "superadmin" ? <select value={user.role} onChange={(event) => void changeRole(user.id, event.target.value as "admin" | "user")}><option value="user">user</option><option value="admin">admin</option></select> : <small>Rolle geschützt</small>}</span>
      <span className="session-actions">{user.role !== "superadmin" && <button className="button button--secondary" onClick={() => void setStatus(user.id, user.status === "active" ? "deactivate" : "activate")}>{user.status === "active" ? "Sperren" : "Entsperren"}</button>}<button className="button button--secondary" onClick={() => setResetUserId(user.id)}>Passwort resetten</button>{currentUser?.id !== user.id && <button className="button button--secondary" onClick={() => void endSessions(user.id)}>Sessions beenden</button>}</span>
    </article>)}</div>
    {resetUserId && <form className="session-form" onSubmit={resetPassword}>
      <h2>Temporäres Passwort setzen</h2>
      <p>Das Passwort wird nicht angezeigt oder gespeichert; bestehende Sessions des Benutzers werden beendet.</p>
      <label>Neues temporäres Passwort<input type="password" autoComplete="new-password" value={temporaryPassword} onChange={(event) => setTemporaryPassword(event.target.value)} required /></label>
      <div className="session-actions"><button className="button">Speichern</button><button className="button button--secondary" type="button" onClick={() => setResetUserId(null)}>Abbrechen</button></div>
    </form>}
  </>}</section>;
}

async function fetchUsers() {
  return fetchApi("/admin/users", AdminUsersResponseSchema);
}

export function AdminInvitesPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchInvites>> | null>(null);
  const [inviteUrl, setInviteUrl] = useState("");
  const [error, setError] = useState("");
  const refresh = () => fetchInvites().then(setData).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Einladungen konnten nicht geladen werden."));
  useEffect(() => { void refresh(); }, []);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError("");
    const form = new FormData(formElement);
    try {
      const result = await fetchApi("/admin/invites", CreateInviteResponseSchema, {
        method: "POST",
        body: JSON.stringify({
          email: String(form.get("email") || "") || undefined,
          displayName: String(form.get("displayName") || "") || undefined,
          expiresInHours: Number(form.get("expiresInHours") || 168)
        })
      });
      setInviteUrl(result.inviteUrl);
      setData(await fetchInvites());
      formElement.reset();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Einladung konnte nicht erstellt werden.");
    }
  }
  async function revoke(id: string) {
    setError("");
    try {
      setData(await fetchApi(`/admin/invites/${id}/revoke`, InvitesResponseSchema, { method: "POST" }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Einladung konnte nicht widerrufen werden.");
    }
  }
  return <section className="panel"><AdminNav /><h1>Einladungen</h1>
    <form className="session-form" onSubmit={create}>
      <label>E-Mail optional<input name="email" type="email" /></label>
      <label>Anzeigename optional<input name="displayName" /></label>
      <label>Gültig in Stunden<input name="expiresInHours" type="number" min="1" max="720" defaultValue="168" /></label>
      <button className="button">Einladung erstellen</button>
    </form>
    {inviteUrl && <p className="success-state">Einmal-Link: <code>{inviteUrl}</code> <button className="button button--secondary" onClick={() => void navigator.clipboard?.writeText(inviteUrl)}>Kopieren</button></p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {!data ? <Loading /> : <div className="table-list">{data.invites.map((invite) => <article className="table-row" key={invite.id}>
      <span><strong>{invite.email ?? "ohne E-Mail-Vorgabe"}</strong><small>{invite.displayName ?? "ohne Anzeigename"} · Ablauf {new Date(invite.expiresAt).toLocaleString("de-DE")}</small></span>
      <span>{invite.status}</span>
      <span><small>Erstellt von {invite.createdBy?.displayName ?? "unbekannt"} · Verwendet von {invite.usedBy?.displayName ?? "—"}</small></span>
      {invite.status === "active" && <button className="button button--secondary" onClick={() => void revoke(invite.id)}>Widerrufen</button>}
    </article>)}</div>}
  </section>;
}

async function fetchInvites() {
  return fetchApi("/admin/invites", InvitesResponseSchema);
}

export function AdminSystemPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchSystem>> | null>(null);
  useEffect(() => { void fetchSystem().then(setData); }, []);
  return <section className="panel"><AdminNav /><h1>System</h1>{!data ? <Loading /> : <div className="metric-grid">
    <article className="metric-card"><span>Version</span><strong>{data.version}</strong></article>
    <article className="metric-card"><span>API</span><strong>{data.api.status}</strong></article>
    <article className="metric-card"><span>Datenbank</span><strong>{data.database.status}</strong></article>
    <article className="metric-card"><span>OpenAI</span><strong>{data.openAi.status}</strong></article>
    <article className="metric-card"><span>Comunio</span><strong>{data.comunio.status}</strong></article>
    <article className="metric-card"><span>Backup</span><strong>{data.backup.status}</strong><small>{data.backup.message}</small></article>
  </div>}</section>;
}

async function fetchSystem() {
  return fetchApi("/admin/system", AdminSystemStatusResponseSchema);
}
