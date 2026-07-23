import { ChangeOwnPasswordRequestSchema } from "@comunio/contracts";
import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

export function ChangePasswordPage() {
  const { user, loading, changePassword } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && !user) return <Navigate to="/login" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const parsed = ChangeOwnPasswordRequestSchema.safeParse({
      currentPassword: currentPassword || undefined,
      newPassword,
      confirmPassword
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Bitte prüfe deine Eingaben.");
      return;
    }
    setSubmitting(true);
    try {
      await changePassword(parsed.data);
      navigate("/dashboard", { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Passwort konnte nicht geändert werden.");
    } finally {
      setSubmitting(false);
    }
  }

  return <main className="auth-shell">
    <form className="auth-card auth-card--large" onSubmit={submit}>
      <span className="hero-kicker">Football Lab Sicherheit</span>
      <h1>Neues Passwort setzen</h1>
      <p>{user?.mustChangePassword ? "Dein temporäres Passwort muss jetzt ersetzt werden." : "Ändere dein Passwort sicher."}</p>
      {!user?.mustChangePassword && <label>Aktuelles Passwort<input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>}
      <label>Neues Passwort<input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></label>
      <label>Neues Passwort bestätigen<input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>
      <small className="password-hint">Mindestens 12 Zeichen, Groß-/Kleinbuchstabe und Zahl.</small>
      {error && <div className="form-error" role="alert">{error}</div>}
      <button className="button" disabled={submitting}>{submitting ? "Passwort wird gespeichert …" : "Passwort speichern"}</button>
    </form>
  </main>;
}
