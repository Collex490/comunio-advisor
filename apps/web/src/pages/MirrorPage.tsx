import { MirrorResponseSchema } from "@comunio/contracts";
import { centsToEuro } from "@comunio/domain";
import { useApi } from "../api/useApi";
import { ErrorState, Loading } from "../components/States";

export function MirrorPage() {
  const { data, error, loading } = useApi("/mirror", MirrorResponseSchema);
  if (loading) return <div className="mirror"><Loading /></div>;
  if (error || !data) return <div className="mirror"><ErrorState message={error || "Keine Daten"} /></div>;

  return (
    <main className="mirror">
      <header>
        <div><span>Comunio Advisor · Mirror</span><h1>{data.teamName}</h1></div>
        <p>{data.leagueName}</p>
      </header>
      <section className="mirror-stats">
        <article><span>Budget</span><strong>{centsToEuro(data.budgetCents)}</strong></article>
        <article><span>Kaderwert</span><strong>{centsToEuro(data.squadValueCents)}</strong></article>
        <article><span>Kader</span><strong>{data.playerCount} Spieler</strong></article>
      </section>
      <section className="mirror-content">
        <article>
          <span>Freigegebene Empfehlungen</span>
          {data.publishedRecommendations.map((item) => (
            <div className="mirror-line" key={item.id}><b>{item.title}</b><p>{item.reason}</p></div>
          ))}
        </article>
        <article>
          <span>Transfermarkt</span>
          {data.transferMarket.map((entry) => (
            <div className="mirror-market" key={entry.id}>
              <b>{entry.player.name}</b><strong>{centsToEuro(entry.askingPriceCents)}</strong>
            </div>
          ))}
        </article>
      </section>
      <footer>Seed-Daten · Keine privaten Notizen oder Gebote · {new Date(data.generatedAt).toLocaleTimeString("de-DE")}</footer>
    </main>
  );
}
