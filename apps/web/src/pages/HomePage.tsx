import { Link } from "react-router-dom";

export function HomePage() {
  return (
    <section className="hero">
      <div>
        <span className="hero-kicker">Read-only · lokal · transparent</span>
        <h1>Deine Liga.<br />Dein Team.<br /><em>Deine Entscheidungen.</em></h1>
        <p>
          Dein responsives Sport-Dashboard für synchronisierte Comunio-Daten,
          regelbasierte Analysen und nachvollziehbare Empfehlungen.
        </p>
        <div className="hero-actions">
          <Link className="button" to="/dashboard">Dashboard öffnen</Link>
          <Link className="button button--ghost" to="/settings/comunio">Comunio verwalten</Link>
        </div>
      </div>
      <aside className="hero-card">
        <div className="pitch-lines" />
        <span>Deine Bereiche</span>
        <strong>Kader & Transfermarkt</strong>
        <strong>Aufstellung</strong>
        <strong>lokale Analysen</strong>
        <small>Keine automatischen Comunio-Änderungen</small>
      </aside>
    </section>
  );
}
