# Phase 3E.1 – quellenbasierte Spielerberichte

Die Anwendung besitzt gemeinsame News-Contracts, ein Quellenregister, einen Provider-Port, Normalisierung, Relevanzprüfung, Deduplizierung, lokale SQLite-Snapshots und eine geschützte API. Der Standardprovider ist `null`, damit kein unkontrollierter Abruf stattfindet. Für echte Feeds wird `NEWS_PROVIDER=rss` mit einer kommagetrennten `NEWS_RSS_FEEDS`-Allowlist aktiviert.

Das Quellenregister enthält kontrollierte Beispiele für Premier League, BBC Sport und Sky Sports. Es akzeptiert keine unbekannten Domains, HTTP-URLs, URL-Credentials, localhost- oder privaten Ziele. DNS-Adressen werden vor aktiven Feed-Abrufen zusätzlich auf private Netze geprüft. Comunio-Cookies oder Authorization-Header werden an Newsquellen nie weitergegeben.

`sourceType`/`reliabilityTier` beschreiben die Quelle. `confirmationLevel` beschreibt dagegen die Aussage des konkreten Artikels: offizielle bestätigende Formulierungen können `confirmed`, Medienberichte `reported` und Formulierungen wie „could/may/rumour“ `rumor` werden. Diese Klassifikation ist deterministisch und nicht KI-basiert.

Die Suchidentität kombiniert Spielername, Verein, Position und Wettbewerb. Ein Artikel wird nur akzeptiert, wenn der Spielername und Fußballkontext im Titel/Snippet vorkommen. Relevanz-Tags werden regelbasiert erkannt. Gespeicherte Dubletten werden über kanonische URL und Fingerprint verhindert.

API:

- `GET /api/v1/me/comunio/news/players/:playerId` liest ausschließlich den lokalen Cache.
- `POST /api/v1/me/comunio/news/players/:playerId/refresh` ist ein lokaler Trigger für externe Lesezugriffe; pro Spieler gilt ein Rate-Limit und parallele Refreshes werden zusammengeführt.
- `GET /api/v1/me/comunio/news/sources` liefert die sichtbare Quellenbewertung.

Artikel laufen standardmäßig nach sechs Stunden ab. Fehler löschen keine vorhandenen Artikel. Gespeichert werden Titel, kurzer Snippet, URL und strukturierte Metadaten; vollständige Artikeltexte werden nicht gespeichert oder angezeigt.

Die Spielerdetailseite zeigt Quelle, Vertrauensstufe, Bestätigungslevel, Datum, Tags, Snippet und sichere externe Links. Eine KI-Zusammenfassung, Transferentscheidung, Aufstellungsänderung oder Comunio-Schreibfunktion ist nicht implementiert.
