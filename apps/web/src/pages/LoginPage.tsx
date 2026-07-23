import { LoginRequestSchema } from "@comunio/contracts";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  if (user) return <Navigate to={user.mustChangePassword ? "/change-password" : "/dashboard"} replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError("");
    const parsed = LoginRequestSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError("Bitte gib eine gültige E-Mail-Adresse und dein Passwort ein.");
      return;
    }
    setSubmitting(true);
    try {
      await login(parsed.data);
      navigate("/dashboard", { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Anmeldung fehlgeschlagen.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-shell">
      <Link className="auth-brand" to="/"><span className="brand-mark">FL</span> Football Lab</Link>
      <form className="auth-card auth-card--large" onSubmit={submit}>
        <span className="hero-kicker">Willkommen zurück</span>
        <h1>Anmelden</h1>
        <p>Öffne dein persönliches Football-Lab-Dashboard.</p>
        <label>E-Mail
          <input className="auth-input-large" type="email" inputMode="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <label>Passwort
          <span className="password-field">
            <input className="auth-input-large" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
            <button type="button" className="button button--ghost" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Passwort verbergen" : "Passwort anzeigen"}>{showPassword ? "Verbergen" : "Anzeigen"}</button>
          </span>
        </label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="button" disabled={submitting}>{submitting ? "Anmeldung läuft …" : "Anmelden"}</button>
        <small>Neue Accounts werden nur per Einladungslink erstellt.</small>
      </form>
    </main>
  );
}
