import { LoginRequestSchema } from "@comunio/contracts";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  if (user) return <Navigate to="/dashboard" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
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
      <Link className="auth-brand" to="/"><span className="brand-mark">CA</span> Comunio Advisor</Link>
      <form className="auth-card" onSubmit={submit}>
        <span className="hero-kicker">Willkommen zurück</span>
        <h1>Anmelden</h1>
        <p>Öffne dein persönliches Team-Dashboard.</p>
        <label>E-Mail<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Passwort<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="button" disabled={submitting}>{submitting ? "Anmeldung läuft …" : "Anmelden"}</button>
        <small>Neue Accounts werden nur per Einladungslink erstellt.</small>
      </form>
    </main>
  );
}
