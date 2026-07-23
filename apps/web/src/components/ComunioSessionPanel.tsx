import {
  ComunioSessionConnectionStatusResponseSchema,
  ComunioConnectionResponseSchema,
  ComunioSessionLoadRequestSchema,
  ComunioSessionStatusResponseSchema,
  type ComunioSessionConnectionStatus
} from "@comunio/contracts";
import { useEffect, useState, type FormEvent } from "react";
import { fetchApi } from "../api/client";

const labels: Record<ComunioSessionConnectionStatus, string> = {
  not_connected: "Nicht verbunden",
  connected: "Verbunden",
  session_expired: "Sitzung abgelaufen"
};
// The browser-session bridge is an explicitly opted-in development tool. A
// local Vite build alone must never expose cookie or Authorization inputs.
const developmentFallbackEnabled = import.meta.env.DEV && import.meta.env.VITE_COMMUNIO_SESSION_FALLBACK === "true";

export function ComunioSessionPanel({ onChanged, initialStatus }: { onChanged?: () => void | Promise<void>; initialStatus?: ComunioSessionConnectionStatus }) {
  const [status, setStatus] = useState<ComunioSessionConnectionStatus>(initialStatus ?? "not_connected");
  const [editing, setEditing] = useState(false);
  const [credentialEditing, setCredentialEditing] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [cookieHeader, setCookieHeader] = useState("");
  const [authorizationHeader, setAuthorizationHeader] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialStatus) {
      setStatus(initialStatus);
      setBusy(false);
      return;
    }
    fetchApi("/me/comunio/session", ComunioSessionConnectionStatusResponseSchema)
      .then((result) => setStatus(result.status))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Session-Status konnte nicht geladen werden."))
      .finally(() => setBusy(false));
  }, [initialStatus]);

  async function connect(event: FormEvent) {
    event.preventDefault();
    setError("");
    const parsed = ComunioSessionLoadRequestSchema.safeParse({ cookieHeader, authorizationHeader });
    if (!parsed.success) {
      setError("Bitte gültige Cookie- und Authorization-Header eingeben.");
      return;
    }
    setBusy(true);
    try {
      await fetchApi("/me/comunio/session", ComunioSessionStatusResponseSchema, {
        method: "POST",
        body: JSON.stringify(parsed.data)
      });
      setCookieHeader("");
      setAuthorizationHeader("");
      setStatus("connected");
      setEditing(false);
      await onChanged?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Comunio-Verbindung konnte nicht gespeichert werden.");
    } finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await fetchApi("/me/comunio/session", ComunioSessionStatusResponseSchema, { method: "DELETE" });
      setCookieHeader("");
      setAuthorizationHeader("");
      setStatus("not_connected");
      setEditing(false);
      await onChanged?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Comunio-Verbindung konnte nicht gelöscht werden.");
    } finally { setBusy(false); }
  }

  async function connectCredentials(event: FormEvent) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      await fetchApi("/me/comunio-connection/connect", ComunioConnectionResponseSchema, { method: "POST", body: JSON.stringify({ accountLabel: username, externalUsername: username, secret: password }) });
      setPassword(""); setCredentialEditing(false); setStatus("connected"); await onChanged?.();
    } catch (reason) { setPassword(""); setError(reason instanceof Error ? reason.message : "Comunio-Verbindung konnte nicht hergestellt werden."); }
    finally { setBusy(false); }
  }

  async function testConnection() {
    setBusy(true); setError("");
    try { await fetchApi("/me/comunio-connection/test", ComunioConnectionResponseSchema, { method: "POST" }); setStatus("connected"); await onChanged?.(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Die Comunio-Verbindung konnte nicht geprüft werden."); }
    finally { setBusy(false); }
  }

  return <section className="panel session-panel" aria-label="Comunio-Verbindung">
    <div className="panel-heading"><span>Session</span><h2>Comunio-Verbindung</h2></div>
    <p className={`session-status session-status--${status}`}><span aria-hidden="true">○</span> {labels[status]}</p>
    {developmentFallbackEnabled && <p className="data-quality-note">Entwickler-Fallback aktiv: Eine bereits bestehende Browser-Session kann temporär geladen werden.</p>}
    {credentialEditing ? <form className="session-form" onSubmit={connectCredentials}>
      <label>Comunio-Benutzername<input value={username} onChange={(event) => setUsername(event.target.value)} required autoComplete="username" /></label>
      <label>Comunio-Passwort<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="current-password" /></label>
      <div className="session-actions"><button className="button" disabled={busy}>Mit Comunio verbinden</button><button className="button button--ghost" type="button" onClick={() => setCredentialEditing(false)} disabled={busy}>Abbrechen</button></div>
    </form> : editing ? <form className="session-form" onSubmit={connect}>
      <label>Cookie
        <textarea value={cookieHeader} onChange={(event) => setCookieHeader(event.target.value)} required autoComplete="off" />
      </label>
      <label>Authorization
        <input type="password" value={authorizationHeader} onChange={(event) => setAuthorizationHeader(event.target.value)} required autoComplete="off" />
      </label>
      <div className="session-actions">
        <button className="button" disabled={busy}>Verschlüsselt speichern</button>
        <button className="button button--ghost" type="button" onClick={() => setEditing(false)} disabled={busy}>Abbrechen</button>
      </div>
    </form> : <div className="session-actions">
      {!developmentFallbackEnabled && <button className="button" type="button" onClick={() => setCredentialEditing(true)} disabled={busy}>{status === "connected" ? "Zugangsdaten aktualisieren" : "Comunio verbinden"}</button>}
      {developmentFallbackEnabled && <button className="button" type="button" onClick={() => setEditing(true)} disabled={busy}>
        {status === "not_connected" ? "Comunio verbinden" : "Verbindung erneuern"}
      </button>}
      {status !== "not_connected" && <><button className="button button--ghost" type="button" onClick={testConnection} disabled={busy}>Verbindung testen</button><button className="button button--ghost" type="button" onClick={remove} disabled={busy}>Verbindung entfernen</button></>}
    </div>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
