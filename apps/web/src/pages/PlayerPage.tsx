import { PlayerDetailsSchema } from "@comunio/contracts";
import { useParams } from "react-router-dom";
import { useApi } from "../api/useApi";
import { ErrorState, Loading, PageIntro } from "../components/States";

export function PlayerPage() {
  const { playerId = "" } = useParams();
  const { data, error, loading } = useApi(`/players/${encodeURIComponent(playerId)}`, PlayerDetailsSchema);
  if (loading) return <Loading />;
  if (error || !data) return <ErrorState message={error || "Keine Daten"} />;

  return (
    <>
      <PageIntro eyebrow={`${data.position} · ${data.club}`} title={data.name} />
      <section className="player-detail">
        <div className="player-monogram">{data.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}</div>
        <dl>
          <div><dt>Verein</dt><dd>{data.club}</dd></div>
          <div><dt>Position</dt><dd>{data.position}</dd></div>
          <div><dt>Interne playerId</dt><dd><code>{data.id}</code></dd></div>
          <div><dt>Datenquelle</dt><dd>{data.provider} · Beispieldaten</dd></div>
        </dl>
        <aside>
          <span>Spätere Erweiterung</span>
          <h2>KI-Spielerberichte</h2>
          <p>Berichte werden in einer späteren Phase als eigene Datensätze ergänzt und verändern keine Spielerstammdaten.</p>
        </aside>
      </section>
    </>
  );
}
