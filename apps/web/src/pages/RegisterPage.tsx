import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

export function RegisterPage() {
  const { user } = useAuth();
  if (user) return <Navigate to="/dashboard" replace />;

  return (
    <main className="auth-shell">
      <Link className="auth-brand" to="/"><span className="brand-mark">CA</span> Comunio Advisor</Link>
      <section className="auth-card">
        <span className="hero-kicker">Einladung erforderlich</span>
        <h1>Registrierung geschlossen</h1>
        <p>Neue Benutzerkonten werden ausschließlich über zeitlich begrenzte Einladungslinks erstellt.</p>
        <Link className="button" to="/login">Zur Anmeldung</Link>
      </section>
    </main>
  );
}
