import type { SquadHistoryEvent, ValueChange } from "@comunio/contracts";
import { HistoryChart } from "../components/HistoryChart";
import { ErrorState, Loading, PageIntro } from "../components/States";
import { useComunioData } from "../comunio/ComunioDataContext";
import { formatMoney, formatNumber } from "./comunio-view-model";

export function HistoryPage() {
  const { data, errors, loading } = useComunioData();
  if (loading) return <Loading />;
  if (!data?.historySummary || !data.teamHistory || !data.historyEvents) return <ErrorState message={errors.historySummary ?? errors.teamHistory ?? errors.historyEvents ?? "Historische Daten konnten nicht geladen werden."} />;
  const { historySummary: summary, teamHistory: history, historyEvents } = data;
  if (!summary.availability.hasSnapshots) return <HistoryEmptyState failed={summary.availability.latestSnapshotPersistence === "failed"} />;
  const current = summary.current!;
  const changes = summary.changes;
  return <>
    <PageIntro eyebrow={`${summary.availability.snapshotCount} Snapshots · Europe/Berlin`} title="Historie">
      Verfügbar von {formatTimestamp(summary.availability.firstCapturedAt)} bis {formatTimestamp(summary.availability.lastCapturedAt)}. Die Historie beginnt erst mit tatsächlich gespeicherten Snapshots.
    </PageIntro>
    {summary.availability.latestSnapshotPersistence === "failed" && <SnapshotWarning />}
    <section className="stat-grid history-kpis" aria-label="Historische Teamkennzahlen">
      <HistoryCard label="Kontostand" value={formatMoney(current.balance)} change={changes?.balance ?? null} capturedAt={current.capturedAt} money />
      <HistoryCard label="Kaderwert" value={formatMoney(current.squadMarketValue)} change={changes?.squadMarketValue ?? null} capturedAt={current.capturedAt} money />
      <HistoryCard label="Gesamtvermögen" value={formatMoney(current.totalWealth)} change={changes?.totalWealth ?? null} capturedAt={current.capturedAt} money />
      <HistoryCard label="Gesamtpunkte" value={formatNumber(current.totalPoints)} change={changes?.totalPoints ?? null} capturedAt={current.capturedAt} />
      <HistoryCard label="Tabellenplatz" value={formatNumber(current.leaguePosition)} change={changes?.leaguePosition ?? null} capturedAt={current.capturedAt} invert />
    </section>
    <section className="history-chart-grid" aria-label="Echte gespeicherte Zeitreihen">
      <HistoryChart title="Kaderwertverlauf" data={series(history.points, "squadMarketValue")} formatValue={formatMoney} />
      <HistoryChart title="Gesamtvermögensverlauf" data={series(history.points, "totalWealth")} formatValue={formatMoney} />
      <HistoryChart title="Kontostandverlauf" data={series(history.points, "balance")} formatValue={formatMoney} />
      <HistoryChart title="Punkteverlauf" data={series(history.points, "totalPoints")} formatValue={formatNumber} />
    </section>
    <section className="panel">
      <div className="panel-heading"><span>Neutral aus aufeinanderfolgenden Snapshots erkannt</span><h2>Ereignisverlauf</h2></div>
      {historyEvents.events.length === 0 ? <p className="empty-state">Zwischen den gespeicherten Snapshots wurden noch keine Änderungen beobachtet.</p> :
        <ol className="history-events">{historyEvents.events.map((event) => <HistoryEventItem key={event.id} event={event} />)}</ol>}
    </section>
  </>;
}

export function HistoryEmptyState({ failed = false }: { failed?: boolean }) {
  return <>
    <PageIntro eyebrow="Historie ab Aktivierung" title="Noch keine Snapshots">Historische Werte werden nicht rückwirkend rekonstruiert.</PageIntro>
    <section className="panel placeholder-page"><h2>Der erste Verlauf beginnt mit dem nächsten erfolgreichen Sync</h2><p>Der nächste erfolgreiche lokale Comunio-Sync legt automatisch den ersten Snapshot an. Bis dahin zeigt diese Seite bewusst keine Beispieldaten und keine Fake-Diagramme.</p></section>
    {failed && <SnapshotWarning />}
  </>;
}

function series(points: Array<{ capturedAt: string; balance: number | null; squadMarketValue: number | null; totalWealth: number | null; totalPoints: number | null }>, field: "balance" | "squadMarketValue" | "totalWealth" | "totalPoints") {
  return points.map((point) => ({ capturedAt: point.capturedAt, value: point[field] }));
}
function HistoryCard({ label, value, change, capturedAt, money = false, invert = false }: { label: string; value: string; change: ValueChange | null; capturedAt: string; money?: boolean; invert?: boolean }) {
  const absolute = change?.absolute ?? null;
  const direction = absolute === null || absolute === 0 ? "neutral" : (invert ? absolute < 0 : absolute > 0) ? "positive" : "negative";
  return <article><span>{label}</span><strong>{value}</strong><small className={`history-change history-change--${direction}`}>{absolute === null ? "Noch kein Vergleich" : `${absolute > 0 ? "+" : ""}${money ? formatMoney(absolute) : formatNumber(absolute)} zum vorherigen Snapshot`}</small><small>{formatTimestamp(capturedAt)}</small></article>;
}
function HistoryEventItem({ event }: { event: SquadHistoryEvent }) {
  return <li><time dateTime={event.capturedAt}>{formatTimestamp(event.capturedAt)}</time><div><strong>{event.title}</strong><p>{event.explanation}</p>{event.previous !== null || event.current !== null ? <small>{event.previous ?? "nicht verfügbar"} → {event.current ?? "nicht verfügbar"}</small> : null}</div></li>;
}
function SnapshotWarning() { return <section className="state-card state-card--error" role="status"><h2>Letzte Snapshot-Speicherung fehlgeschlagen</h2><p>Der externe Sync blieb erfolgreich. Beim nächsten erfolgreichen Sync wird die lokale Historienpersistenz erneut versucht.</p></section>; }
function formatTimestamp(value: string | null): string { return value ? new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(value)) : "nicht verfügbar"; }
