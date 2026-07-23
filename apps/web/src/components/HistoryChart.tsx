import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type HistoryChartDatum = { capturedAt: string; value: number | null };

export function HistoryChart({ title, data, formatValue }: { title: string; data: HistoryChartDatum[]; formatValue: (value: number | null) => string }) {
  const available = data.filter((point): point is { capturedAt: string; value: number } => point.value !== null);
  return <figure className="history-chart" aria-label={title}>
    <figcaption><strong>{title}</strong><span>{available.length} gespeicherte Werte · Lücken werden nicht verbunden</span></figcaption>
    <div className="history-chart-canvas" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="capturedAt" tickFormatter={formatShortDate} minTickGap={28} />
          <YAxis width={72} tickFormatter={(value: number) => compactNumber(value)} />
          <Tooltip labelFormatter={(label) => formatDate(String(label))} formatter={(value) => [formatValue(typeof value === "number" ? value : null), title]} />
          <Line type="linear" dataKey="value" stroke="var(--lime)" strokeWidth={2.5} connectNulls={false} dot={{ r: 3 }} activeDot={{ r: 5 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
    <p className="history-chart-summary">{available.length === 0 ? "Keine gespeicherten Werte verfügbar." : `Vom ersten Wert ${formatValue(available[0].value)} bis zum letzten Wert ${formatValue(available.at(-1)!.value)}.`}</p>
  </figure>;
}

function formatShortDate(value: string): string { return new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit" }).format(new Date(value)); }
function formatDate(value: string): string { return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(value)); }
function compactNumber(value: number): string { return new Intl.NumberFormat("de-DE", { notation: "compact", maximumFractionDigits: 1 }).format(value); }
