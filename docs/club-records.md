# Phase 11A – Vereinsrekorde

Die Rekordberechnung verwendet ausschließlich lokale `history_snapshots`, `history_player_values` und `history_account_values`. Aktuell werden der höchste erfasste Marktwert, der punktbeste erfasste Spieler, der wertvollste historische Kader, die größte Kadergröße und die häufigste Formation berechnet.

Nicht vorhandene tatsächliche Kauf-/Verkaufspreise werden nicht aus Marktwerten abgeleitet. Deshalb erscheinen „teuerster Transfer“, Transfergewinn und Transferverlust nur, wenn später ein eigenes belegtes Transferpreis-Modell vorhanden ist. Snapshot-Zugänge und -Abgänge werden nicht als Käufe oder Verkäufe bezeichnet.

Jeder Datensatz trägt Kategorie, Confidence (`exact`, `derived`, `partial`, `insufficient`), SourceType, Berechnungsversion und Zeitraum. Rekorde mit unzureichender Datengrundlage werden nicht als Tatsachen angezeigt. Die Antwort weist den Beginn der lokalen Aufzeichnung aus.

## API und Freigaben

- `GET /api/v1/me/club-records` liefert lokale Rekorde für den angemeldeten Benutzer.
- `GET /api/v1/club-records/:userId` liefert ausschließlich nach Opt-in freigegebene öffentliche Rekorde.

Die Freigaben liegen im lokalen Club-Profil und sind standardmäßig deaktiviert. Private Budgets, offene Angebote, Transferziele, Scores, KI-Empfehlungen und Source-IDs werden nicht veröffentlicht. Die Vereinsprofilseite enthält einen Bereich „Rekorde & Kuriositäten“ mit Confidence- und Quellenhinweis.
