import { ComunioSyncStatusResponseSchema, ComunioSyncTriggerResponseSchema } from "@comunio/contracts";
import { useEffect, useState } from "react";
import { fetchApi } from "../api/client";

type SyncRun = {
  id: string; status: "running" | "success" | "partial" | "failed"; startedAt: string; finishedAt: string | null; errorCode: string | null; errorMessage: string | null; connectionId: string;
};

export function ComunioSyncPanel({ onSynchronized, initialRun }: { onSynchronized?: () => void | Promise<void>; initialRun?: SyncRun | null }) {
  const [run, setRun] = useState<SyncRun | null>(initialRun ?? null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialRun !== undefined) {
      setRun(initialRun);
      setLoading(false);
      return;
    }
    fetchApi("/me/comunio/sync/latest", ComunioSyncStatusResponseSchema)
      .then((result) => setRun(result.run))
      .catch(() => setError("Noch keine Comunio-Synchronisierung vorhanden."))
      .finally(() => setLoading(false));
  }, [initialRun]);

  async function synchronize() {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchApi("/me/comunio/sync", ComunioSyncTriggerResponseSchema, { method: "POST" });
      setRun(result.run);
      await onSynchronized?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Synchronisierung fehlgeschlagen.");
    } finally { setLoading(false); }
  }

  return <section className="panel" aria-label="Comunio-Synchronisierung">
    <div className="panel-heading"><span>Read-only Import</span><h2>Comunio synchronisieren</h2></div>
    <p>Es werden ausschließlich bestätigte GET-Endpunkte abgefragt. Angebote, Aufstellung und Transfermarkt bleiben unverändert.</p>
    <button className="button" type="button" onClick={synchronize} disabled={loading}>{loading ? "Prüfe …" : "Comunio synchronisieren"}</button>
    {run && <p className="muted">Letzter Lauf: {new Date(run.startedAt).toLocaleString("de-DE")} · {run.status}</p>}
    {error && <p className="state-card state-card--error">{error}</p>}
  </section>;
}
