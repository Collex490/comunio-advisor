# Comunio-Historie (Phase 3D)

Die Historie beginnt mit dem ersten erfolgreichen Sync nach Aktivierung dieser Migration. Es gibt keine Rückdatierung und keine Rekonstruktion aus aktuellen Daten.

- Nach der erfolgreichen lokalen Datenpersistenz wird genau ein Snapshot pro `local_user_id`, `community_id` und `sync_run_id` geschrieben.
- Snapshot-Metadaten, Accountwerte, Spielerwerte und Transfermarktkontext werden gemeinsam in einer SQLite-Transaktion gespeichert.
- Der externe Sync-Status und der Status der Snapshot-Persistenz sind getrennt. Scheitert nur der Snapshot, bleibt der Comunio-Sync erfolgreich; `history_snapshot_attempts` enthält einen sicheren lokalen Fehlerstatus.
- Produktiv existiert keine Route zum freien oder rückdatierten Erstellen von Snapshots.
- `daily` wählt deterministisch den letzten echten Snapshot jedes Kalendertags in `Europe/Berlin`; es werden keine Mittel- oder Zwischenwerte erzeugt.
- Alle Snapshots werden vorerst unbegrenzt behalten. Eine spätere Retention kann alte Rohsnapshots kontrolliert verdichten, ist aber nicht aktiviert.

Das erwartete Wachstum ist ungefähr linear: ein Metadatensatz und ein Accountdatensatz sowie je ein Spielerwert pro im Kader, Transfermarkt oder Lineup beobachtetem Spieler und erfolgreichem Sync. Indizes optimieren Account-Zeitreihen und Spielerabfragen.

Die History-API besteht ausschließlich aus lokalen GET-Endpunkten. Sie löst keine zusätzlichen Comunio-Aufrufe aus und speichert weder Cookie noch Authorization, Token, Header oder Verschlüsselungsmaterial.
