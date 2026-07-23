# Phase 6 – Bestandsanalyse und sicherer Umsetzungsschnitt

Stand: 2026-07-22

Dieses Dokument hält den Stand der Master-Phase 6 fest. Es beschreibt ausschließlich
vorhandene Implementierung und nachweisbare Lücken. Es enthält keine erfundenen
Rechercheergebnisse und ändert weder das Vereinsheim noch den Comunio-Transport.

## Bereits vorhanden

### Historie

- Migrationen `006_comunio_history.sql` und `007_history_player_time_index.sql` legen
  Snapshot-, Konto-, Spieler- und Transfermarktwerte mit Indizes an.
- `ComunioSyncService` erzeugt Snapshots im regulären erfolgreichen Sync, nicht beim
  Rendern einer Seite.
- Doppelte Snapshots werden über den Sync-Lauf verhindert; Historienabfragen liefern
  chronologische Daten und Änderungswerte.
- Vorhandene Routen sind `/me/comunio/history/summary`, `/team`, `/players/:playerId`
  und `/squad-events`.
- Die Spielerhistorie verwendet die stabile gespeicherte `player_id` aus dem Snapshot;
  sie ist nicht auf einen Spielernamen angewiesen.

### Recherche und Nachrichten

- `NewsService`, `NewsRepository`, `NewsSourceRegistry` und `PlayerNewsProvider` sind
  getrennt. Der konfigurierte RSS-Provider speichert nur normalisierte Metadaten und
  begrenzte Snippets.
- Quellen werden über Domain-Regeln zugelassen, URLs normalisiert und Duplikate über
  kanonische URL bzw. Fingerprint abgefangen.
- Ohne `NEWS_PROVIDER=rss` bleibt der Null-Provider aktiv; es werden keine Nachrichten
  vorgetäuscht.
- Recherche wird nur über den expliziten Refresh-Endpunkt ausgelöst. Aktive Läufe
  werden zusammengeführt und pro Spieler rate-limitiert.
- Relevante Routen sind `/me/comunio/news/sources`,
  `/me/comunio/news/players/:playerId` und der ausdrückliche Refresh-POST.

### KI-Advisor

- `PlayerInsightProvider` abstrahiert den Provider; vorhanden sind Null- und OpenAI-
  Implementierung.
- `AiService` erstellt eine strukturierte Eingabe, begrenzt News-Metadaten, validiert
  die Antwort per Zod, prüft zitierte Artikel-IDs und speichert Input-Fingerprint,
  Prompt-/Schema-Version und TTL.
- Ein identischer Fingerprint innerhalb der TTL verwendet das gespeicherte Ergebnis;
  parallele Refreshes werden zusammengeführt und pro Spieler rate-limitiert.
- Ohne gültigen Provider/API-Key bleibt die Anwendung funktionsfähig und liefert einen
  transparenten deaktivierten bzw. unzureichenden Zustand.
- Routen sind `/me/comunio/ai/status`, `/me/comunio/ai/players/:playerId` und der
  ausdrückliche Refresh-POST.
- Die OpenAI-Anfrage erfolgt ausschließlich serverseitig. Web-Search-Tools werden
  nicht verwendet; aktuelle Aussagen dürfen daher nicht aus Modellwissen erfunden
  werden.

### Frontend

- `HistoryPage` und `HistoryChart` stellen echte gespeicherte Zeitreihen dar. Bei
  fehlenden Daten wird keine künstliche Linie erzeugt.
- `LocalPlayerPage` lädt Historie, Berichte und Advisor für einen lokalen Spieler.
- `PlayerDetailDrawer` zeigt aktuell die Übersicht (Bild, Verein, Position, Werte,
  Status und Aufstellungs-/Transfermarktstatus) und besitzt Fokus-/Escape-Management.
- Der Drawer ist in Dashboard, Kader, Ersatzbank, Aufstellung und Transfermarkt als
  gemeinsame Komponente eingebunden.

## Verifizierte Lücken

### Spieleridentität für den Drawer

`ComunioImportedPlayer.id` ist die stabile Comunio-ID. Die News- und KI-Routen parsen
derzeit jedoch `IdSchema` und die zugehörigen Services verwenden
`PlayerRepository.getById`, das ausschließlich lokale UUIDs aus `players.id` sucht.
Ein direkter News- oder KI-Request aus dem Drawer mit einer Comunio-ID würde deshalb
keinen Spieler finden. Die Historienroute akzeptiert dagegen bereits einen
`MediaLookupKey` und kann die Snapshot-ID verwenden.

Vor einem Drawer-Tab für Berichte oder Advisor muss daher eine explizite, getestete
Abbildung eingeführt werden:

1. Comunio-Remote-ID aus dem aktuellen Squad/Transfermarkt auf den lokalen Spieler
   abbilden (`players.external_player_id`), oder
2. Recherche-/KI-Modelle vollständig auf die Remote-ID als fachlichen Schlüssel
   umstellen.

Eine implizite Namenssuche wäre nicht zulässig.

### Drawer-Tabs

Die vorgesehenen Tabs „Übersicht“, „Historie“, „Berichte“ und „Advisor“ sind im
aktuellen Drawer noch nicht vorhanden. Sie dürfen erst aktiviert werden, wenn die
oben beschriebene Identitätsabbildung und die bedarfsorientierte Abfrage getestet
sind. Insbesondere darf das Öffnen des Drawers keine News- oder KI-Anfrage auslösen.

### Konfiguration und Feature Flags

Vorhandene optionale Konfiguration:

- `NEWS_PROVIDER`, `NEWS_RSS_FEEDS`, `NEWS_TIMEOUT_MS`
- `AI_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `AI_TIMEOUT_MS`,
  `AI_MAX_ARTICLES`, `AI_CACHE_TTL_HOURS`

Separate Flags für Historie, Recherche, KI und kompakte Transfermarkt-Badges sowie
konfigurierbare Recherche-TTL, Aufbewahrung und Tageslimits sind noch nicht als
allgemeines Feature-Flag-Modell vorhanden. Sie sollten vor einem breiten Rollout
ergänzt werden, nicht ad hoc in UI-Komponenten.

### Hintergrundjobs

Eine dedizierte Scheduler-/Queue-Infrastruktur für automatische Recherche wurde im
untersuchten Code nicht gefunden. Recherche läuft aktuell nur explizit. Ein neuer
komplexer Hintergrunddienst wäre außerhalb eines sicheren kleinen Changes und ist
für die erste Phase-6-Ausbaustufe nicht erforderlich.

## Empfohlene Implementierungsreihenfolge

1. Remote-/lokale Spieleridentität als gemeinsames Contract- und Repository-Konzept
   festlegen und mit Tests absichern.
2. Historie als ersten Drawer-Tab lazy laden; Zeitraum und echte Leerzustände nutzen.
3. News-Berichte als zweiten lazy Tab anbinden; Provider-, Cache- und Fehlerzustände
   getrennt anzeigen.
4. Advisor als dritten lazy Tab anbinden; nur gespeicherte, schema-validierte
   Ergebnisse anzeigen und manuelle Aktualisierung ausdrücklich auslösen.
5. Erst danach optionale Transfermarkt-Badges und weitere Performance-Optimierungen
   aktivieren.

Jeder Schritt benötigt Mock-Provider-Tests und darf ohne konfigurierte Provider nicht
zu externen Anfragen führen.

## Sicherheits- und Produktgrenzen

- Keine echten Zugangsdaten oder API-Schlüssel im Repository.
- Keine vollständigen Artikeltexte speichern oder an die KI senden.
- Externe Inhalte sind Daten, niemals Anweisungen.
- Keine Recherche oder KI beim Rendern, Scrollen oder bloßen Drawer-Öffnen.
- Comunio bleibt beim Remote-Transport strikt GET-only.
- Vereinsheim bleibt unverändert und ist nicht Teil dieser Phase.

## Ergebnis

Die Kerninfrastruktur für Snapshots, Historie, Quellenpersistenz, RSS-Recherche,
strukturierte KI-Ausgabe und Caching ist bereits vorhanden. Eine vollständige
Aktivierung des „Player Intelligence Center“ ist noch nicht sicher möglich, solange
die Remote-ID-Abbildung für News/KI fehlt. Diese Dokumentation verhindert, dass ein
UI-Tab mit inkompatiblen IDs oder erfundenen Daten ausgeliefert wird.
