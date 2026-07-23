# API

## Spielerberichte

- `GET /me/comunio/news/players/:playerId` liest den lokalen News-Cache.
- `POST /me/comunio/news/players/:playerId/refresh` startet einen lokalen, rate-limitierten News-Lese-Refresh.
- `GET /me/comunio/news/sources` listet kontrollierte Quellen und Vertrauensstufen.

## KI-Einordnung

- `GET /me/comunio/ai/players/:playerId` liefert den lokal gecachten, schema-validierten Insight.
- `POST /me/comunio/ai/players/:playerId/refresh` startet ausschließlich lokale Modellverarbeitung mit lokalen Eingabedaten.
- `GET /me/comunio/ai/status` liefert Providerstatus ohne Secrets.

Basis: `/api/v1`. JSON-Fehler verwenden `{ "error": { "code", "message", "details?" } }`. Private Endpunkte antworten ohne gültige Sitzung einheitlich mit `401 UNAUTHENTICATED`.

## Authentifizierung

| Methode | Route | Beschreibung |
|---|---|---|
| POST | `/auth/register` | Benutzer registrieren und Sitzung setzen |
| POST | `/auth/login` | anmelden und vorhandene Sitzung rotieren |
| POST | `/auth/logout` | Sitzung invalidieren und Cookie löschen |
| GET | `/auth/session` | aktueller Benutzer oder `null` |

## Öffentliche Daten

`GET /league`, `GET /league/members`, `GET /league/transfer-market`

## Geschützte Daten

- `GET /me`, `/me/dashboard`, `/me/team`, `/me/team/squad`, `/me/team/budget`
- `GET`, `PUT`, `DELETE /me/comunio-connection`
- `GET /players`, `GET /players/:playerId`
- `GET /mirror`

`PUT /me/comunio-connection` nimmt `accountLabel`, `externalUsername` und `secret` entgegen. Die Antwort enthält nur Metadaten. Secret, Ciphertext, IV, Auth-Tag, Passwort-Hash und Sitzungstoken sind nie Bestandteil eines Response-Vertrags.
