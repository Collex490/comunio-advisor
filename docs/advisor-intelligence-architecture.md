# Advisor Intelligence, Report-Pipeline und Player Drawer 3.0

## Ausgangsarchitektur

`players.id` ist die interne Spieleridentität und wird als `playerUuid` an Frontend und APIs gegeben. `players.provider + players.external_player_id` bildet die externe Comunio-ID ab. Für neue interne Logik wird ausschließlich `playerUuid` verwendet; `remotePlayerId` bleibt für Comunio-spezifische Assets und Legacy-Kompatibilität erhalten.

Vorhandene Bausteine werden weiterverwendet:

- `PlayerRepository` löst UUID und Comunio-Remote-ID zentral auf.
- `ComunioSyncService` liefert aktuelle Squad-, Markt- und Lineup-Snapshots.
- `ComunioHistoryRepository` liefert gespeicherte Verlaufsdaten.
- `NewsService` und `NewsRepository` speichern lokale News nach `playerUuid`.
- `AiService` erzeugt und cached strukturierte Insights.
- `player_ai_insights` und `player_ai_refreshes` bilden die persistente Report-Pipeline.

Es wurde keine parallele Report-Tabelle eingeführt, weil die bestehende Persistenz bereits `player_id`, Status, Recommendation, Confidence, Quellen, Fingerprint, TTL und Refresh-Metadaten enthält.

## Normalisierte Intelligence-Eingabe

`AiService.buildInput()` erzeugt eine strukturierte Eingabe aus:

- `playerUuid` und zentral aufgelöster `remotePlayerId`
- Name, Verein und Position
- aktuellem Comunio-Snapshot, falls vorhanden
- Marktwert-, Punkte- und Statushistorie, falls vorhanden
- lokalen News-Artikeln
- Datenqualität und fehlenden Daten

News werden deterministisch sortiert. Relevance-Tags werden ebenfalls sortiert. Fehlende Teilquellen führen nicht zum Totalfehler, sondern werden in `missingData` sichtbar.

## Fingerprinting

Der Fingerprint wird aus einer stabil sortierten JSON-Struktur gebildet:

- normalisierte Eingabe
- Prompt-Version
- Schema-Version
- Modellkennung

Objekt-Key-Reihenfolge beeinflusst den Fingerprint nicht. Gleiche relevante Daten ergeben denselben Fingerprint und lösen keine neue AI-Generierung aus.

## Report-Lifecycle

Persistente Reports werden aus `player_ai_insights` gelesen und als `AdvisorReport` ausgeliefert.

Statusabbildung:

- kein Insight: `pending`
- laufender Refresh: `generating`
- gültiger Insight: `ready`
- abgelaufener oder geänderter Fingerprint: `stale`
- Providerfehler: `failed`
- keine Quellen / zu wenig Daten: `insufficient_data`
- deaktivierter Provider: `provider_disabled`

Manuelle Refreshes verwenden weiterhin die bestehende AI-Refresh-Route und den neuen Reports-Alias. Gültige Reports mit gleichem Fingerprint werden vor dem Cooldown wiederverwendet.

## Single-Flight und Kostenkontrolle

`AiService` nutzt pro `playerUuid` eine In-Memory-Single-Flight-Map. Parallele identische Refreshes starten keine mehrfachen Provider-Aufrufe. Ein 30-Sekunden-Cooldown schützt echte Neugenerierungen; gültige Cache-Treffer werden davon nicht blockiert.

## API

Neu:

- `GET /api/v1/me/comunio/reports/players/:playerId`
- `POST /api/v1/me/comunio/reports/players/:playerId/refresh`

`:playerId` darf aus Kompatibilitätsgründen UUID oder Comunio-Remote-ID sein. Die Route löst den Wert zentral auf und arbeitet intern sofort mit `playerUuid`.

## Player Drawer 3.0

Der globale Drawer nutzt:

- Snapshot-Daten sofort für `Übersicht`
- `playerUuid` für Advisor-, Historie-, News- und Berichte-Requests
- `remotePlayerId` nur für Comunio-Spielerbilder

Tabs:

- Übersicht
- Advisor
- Historie
- News
- Berichte

Historie, News und Reports laden lazy erst beim Tab-Wechsel. Fehler in einem Tab blockieren die anderen Tabs nicht.

## Bekannte Einschränkungen

- Es werden keine externen Fakten erfunden.
- Ohne lokale News oder belastbare Historie wird `insufficient_data` sichtbar gemacht.
- Es gibt noch keine separate Report-Historisierung über mehrere Berichtstypen; die vorhandene Insight-Persistenz speichert versionierte Einträge.
- Keine Comunio-Schreibzugriffe wurden ergänzt.
- Das Vereinsheim bleibt unverändert.
