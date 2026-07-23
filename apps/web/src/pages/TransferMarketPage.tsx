import { TransferMarketResponseSchema } from "@comunio/contracts";
import { centsToEuro } from "@comunio/domain";
import { Link } from "react-router-dom";
import { useApi } from "../api/useApi";
import { ErrorState, Loading, PageIntro } from "../components/States";

export function TransferMarketPage() {
  const { data, error, loading } = useApi("/league/transfer-market", TransferMarketResponseSchema);
  if (loading) return <Loading />;
  if (error || !data) return <ErrorState message={error || "Keine Daten"} />;

  return (
    <>
      <PageIntro eyebrow="Gemeinsame Ligadaten" title="Transfermarkt">
        Beispieldaten, zuletzt beobachtet {new Date(data.observedAt).toLocaleString("de-DE")}.
      </PageIntro>
      <section className="market-grid">
        {data.entries.map((entry) => (
          <Link to={`/players/${entry.player.id}`} className="market-card" key={entry.id}>
            <span className="position-badge">{entry.player.position.slice(0, 2).toUpperCase()}</span>
            <div>
              <small>{entry.player.club}</small>
              <h2>{entry.player.name}</h2>
              <p>Anbieter: {entry.sellerTeamName || "Computer"}</p>
            </div>
            <strong>{centsToEuro(entry.askingPriceCents)}</strong>
          </Link>
        ))}
      </section>
    </>
  );
}
