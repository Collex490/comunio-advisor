import { SquadResponseSchema } from "@comunio/contracts";
import { centsToEuro } from "@comunio/domain";
import { Link } from "react-router-dom";
import { useApi } from "../api/useApi";
import { ErrorState, Loading, PageIntro } from "../components/States";

export function SquadPage() {
  const { data, error, loading } = useApi("/me/team/squad", SquadResponseSchema);
  if (loading) return <Loading />;
  if (error || !data) return <ErrorState message={error || "Keine Daten"} />;

  return (
    <>
      <PageIntro eyebrow="Privater Team-Bereich" title="Kader">
        Kaufpreise und Status sind nur für den angemeldeten Benutzer bestimmt.
      </PageIntro>
      <section className="table-card">
        <div className="table-row table-head">
          <span>Spieler</span><span>Position</span><span>Verein</span><span>Kaufpreis</span><span>Status</span>
        </div>
        {data.players.map((player) => (
          <Link className="table-row" to={`/players/${player.playerId}`} key={player.id}>
            <strong>{player.name}</strong>
            <span>{player.position}</span>
            <span>{player.club}</span>
            <span>{centsToEuro(player.purchasePriceCents)}</span>
            <span className="pill">{player.status}</span>
          </Link>
        ))}
      </section>
    </>
  );
}
