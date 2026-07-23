import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export const INFO_TEXTS = {
  recommendedMarketValue: "Orientierungswert auf Basis der vorhandenen Marktwertentwicklung und Spielerdaten. Er ist keine garantierte Kauf- oder Verkaufssumme.",
  Aussagekraft: "Zeigt, wie zuverlässig die Einschätzung ist. Sie steigt, wenn mehr aktuelle und verwertbare Daten vorliegen.",
  Datenlage: "Bewertet, wie vollständig die verfügbaren Marktwert-, Punkte-, Status- und Nachrichtendaten sind.",
  Form: "Fasst zusammen, wie sich die zuletzt gespeicherten Leistungswerte entwickeln.",
  Marktwerttrend: "Zeigt, ob der Marktwert in den gespeicherten Beobachtungen steigt, fällt oder stabil bleibt.",
  Punkteentwicklung: "Zeigt, wie sich die gespeicherten Punktewerte verändert haben.",
  Kaufscore: "Hilft einzuschätzen, wie interessant ein Spieler aktuell für einen Kauf sein könnte. Ein hoher Wert ist keine Kaufgarantie.",
  Verkaufsscore: "Hilft einzuschätzen, ob ein Verkauf aktuell sinnvoll sein könnte. Dabei werden nur die verfügbaren Daten berücksichtigt.",
  LineupScore: "Bewertet, wie sinnvoll ein Einsatz in der aktuellen Aufstellung erscheint.",
  Verfügbarkeit: "Beschreibt, ob aus den vorhandenen Statusdaten ein Risiko für den Einsatz erkennbar ist.",
  GespeicherteAnalyse: "Die zuletzt erfolgreich erstellte Advisor-Analyse. Sie wird gespeichert und kann wieder angezeigt werden, ohne bei jedem Öffnen neu erzeugt zu werden.",
  GueltigBis: "Bis zu diesem Zeitpunkt gilt die gespeicherte Einschätzung als aktuell, sofern sich die zugrunde liegenden Daten nicht vorher ändern.",
  Beobachtungen: "Anzahl der gespeicherten historischen Werte, die für die Einschätzung berücksichtigt werden können.",
  Quellen: "Nachrichten und lokale Quellen, die in der gespeicherten Analyse berücksichtigt wurden.",
  Kurzfristig: "Einschätzung für die nächste relevante Comunio-Phase auf Basis der vorhandenen Daten.",
  Langfristig: "Einordnung über den nächsten Spieltag hinaus. Bei wenigen Daten bleibt diese bewusst vorsichtig."
} as const;

export function InfoTooltip({ label, text, children }: { label: string; text: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const rootRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    const onPointer = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);
  return <span className="info-tooltip" ref={rootRef} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
    {children ?? <span>{label}</span>}
    <button type="button" className="info-tooltip__button" aria-label={`${label} erklären`} aria-describedby={open ? id : undefined} aria-expanded={open} onFocus={() => setOpen(true)} onClick={(event) => { event.stopPropagation(); setOpen((value) => !value); }}>ⓘ</button>
    {open && <span className="info-tooltip__bubble" id={id} role="tooltip">{text}</span>}
  </span>;
}
