# Comunio-Medienanalyse

Stand: 2026-07-22

## Sicher bekannt

- `ComunioResponseNormalizer` übernimmt aktuell Spieler-ID, Name, Verein, Position und Leistungsdaten.
- Spielerbildfelder werden nicht in das lokale Datenmodell übernommen.
- Vereinslogo- oder Asset-Felder werden nicht in das lokale Datenmodell übernommen.
- `createDefaultMediaProvider()` startet mit leeren Spieler- und Vereinslisten sowie einer leeren Allowlist.
- Die Weboberfläche verwendet deshalb ausschließlich den sicheren Initialen-/Farb-Fallback.
- Es werden keine unverifizierten Premier-League- oder Comunio-Bild-URLs erzeugt.

## Offene Verifikation

Für eine echte Bildintegration müssen anonymisierte Remote-Antworten geprüft werden auf:

- `_links`-Einträge für Spielerbilder oder Thumbnails
- direkte Bildfelder am Spielerobjekt
- Vereinslogo- oder Team-Asset-Felder
- relative Asset-Pfade und ihre Origin-Domain
- Nutzungsrechte, Stabilität und erlaubte Domain

Erst danach dürfen `MediaProvider`, `allowedDomains`, zentrale Spielerbilder und Teamlogos erweitert werden.
