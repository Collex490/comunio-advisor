import { DashboardResponseSchema } from "@comunio/contracts";
import { centsToEuro } from "@comunio/domain";
import { useApi } from "../api/useApi";
import { ErrorState, Loading, PageIntro } from "../components/States";
import { ComunioSyncPanel } from "../components/ComunioSyncPanel";

export function DashboardPage() {
  const { data, error, loading } = useApi("/me/dashboard", DashboardResponseSchema);
  if (loading) return <Loading />;
  if (error || !data) return <ErrorState message={error || "Keine Daten"} />;

  return (
    <>
      <PageIntro eyebrow={`Hallo ${data.user.displayName}`} title={data.team.name}>
        {data.league.name}
      </PageIntro>
      <ComunioSyncPanel />
      <section className="stat-grid">
        <article><span>Budget</span><strong>{centsToEuro(data.budgetCents)}</strong></article>
        <article><span>Kaderwert</span><strong>{centsToEuro(data.squadValueCents)}</strong></article>
        <article><span>Spieler</span><strong>{data.playerCount}</strong></article>
        <article><span>Marktangebote</span><strong>{data.transferMarket.length}</strong></article>
      </section>
      <div className="split-grid">
        <section className="panel">
          <div className="panel-heading"><span>Persönlich</span><h2>Empfehlungen</h2></div>
          <div className="card-list">
            {data.recommendations.map((item) => (
              <article className="recommendation" key={item.id}>
                <span>{item.type} · {item.confidence || "offen"}</span>
                <h3>{item.title}</h3>
                <p>{item.reason}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading"><span>Gemeinsame Liga</span><h2>Transfermarkt</h2></div>
          <div className="compact-list">
            {data.transferMarket.map((entry) => (
              <div key={entry.id}>
                <span><strong>{entry.player.name}</strong><small>{entry.player.position} · {entry.player.club}</small></span>
                <b>{centsToEuro(entry.askingPriceCents)}</b>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
