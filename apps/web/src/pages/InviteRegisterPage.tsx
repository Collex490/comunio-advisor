import { CompleteInviteRegistrationRequestSchema, InviteValidationResponseSchema } from "@comunio/contracts";
import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { fetchApi } from "../api/client";
import { useAuth } from "../auth/useAuth";
import { Loading } from "../components/States";

const inviteMessages = {
  invalid: "Dieser Einladungslink ist ungültig.",
  expired: "Dieser Einladungslink ist abgelaufen.",
  used: "Dieser Einladungslink wurde bereits verwendet.",
  revoked: "Dieser Einladungslink wurde widerrufen."
} as const;

export function InviteRegisterPage() {
  const { token = "" } = useParams();
  const { user, registerWithInvite } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState<"loading" | "active" | "invalid" | "expired" | "used" | "revoked">("loading");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchApi(`/auth/invites/${encodeURIComponent(token)}`, InviteValidationResponseSchema)
      .then((result) => {
        setStatus(result.status);
        setDisplayName(result.invite?.displayName ?? "");
        setEmail(result.invite?.email ?? "");
      })
      .catch(() => setStatus("invalid"));
  }, [token]);

  if (user) return <Navigate to="/dashboard" replace />;
  if (status === "loading") return <main className="auth-shell"><section className="auth-card"><Loading /></section></main>;
  if (status !== "active") return <InviteError message={inviteMessages[status]} />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const parsed = CompleteInviteRegistrationRequestSchema.safeParse({ token, displayName, email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Bitte prüfe deine Eingaben.");
      return;
    }
    setSubmitting(true);
    try {
      await registerWithInvite(parsed.data);
      navigate("/dashboard", { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Registrierung fehlgeschlagen.");
    } finally {
      setSubmitting(false);
    }
  }

  return <main className="auth-shell">
    <Link className="auth-brand" to="/"><span className="brand-mark">CA</span> Comunio Advisor</Link>
    <form className="auth-card" onSubmit={submit}>
      <span className="hero-kicker">Einladung angenommen</span>
      <h1>Account erstellen</h1>
      <p>Lege dein Passwort fest. Der Einladungslink wird danach ungültig.</p>
      <label>Anzeigename<input autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required /></label>
      <label>E-Mail<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
      <label>Passwort<input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
      <small className="password-hint">Mindestens 12 Zeichen, Groß-/Kleinbuchstabe und Zahl.</small>
      {error && <div className="form-error" role="alert">{error}</div>}
      <button className="button" disabled={submitting}>{submitting ? "Account wird erstellt …" : "Account erstellen"}</button>
    </form>
  </main>;
}

function InviteError({ message }: { message: string }) {
  return <main className="auth-shell">
    <Link className="auth-brand" to="/"><span className="brand-mark">CA</span> Comunio Advisor</Link>
    <section className="auth-card">
      <span className="hero-kicker">Einladung nicht gültig</span>
      <h1>Registrierung nicht möglich</h1>
      <p>{message}</p>
      <Link className="button" to="/login">Zur Anmeldung</Link>
    </section>
  </main>;
}
