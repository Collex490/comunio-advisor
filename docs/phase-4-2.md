# Phase 4.2 – Vereinswelt, Ligazentrale und Medienwelt

Die Navigation enthält jetzt `Vereine`, `Medienwelt`, `Benachrichtigungen`, `Einstellungen` und zuletzt `Comunio`. Die Ligazentrale `/league/clubs` liest ausschließlich aktive Teams der lokalen Liga und zeigt für nicht eingerichtete Profile neutrale Fallbacks.

Lokale APIs:

- `GET /api/v1/me/league/clubs`
- `GET /api/v1/me/media` und `/api/v1/me/media/archive`
- `POST /api/v1/me/media` für manuelle Entwürfe
- `POST /api/v1/me/media/:id/publish` und `/archive`
- `GET /api/v1/me/club-timeline/:clubProfileId`
- `PUT /api/v1/me/club-profile/captain`
- `POST/DELETE /api/v1/me/club-profile/legends`

Öffentliche Medienrouten bleiben GET-only. Fiktive Gerüchte und Satire tragen einen ausdrücklichen Disclaimer; KI-Inhalte werden nicht automatisch veröffentlicht. Interne Comunio-Daten, Cookies, Budgets, Scores, Empfehlungen und private Historien werden nicht in die Medienwelt serialisiert.

Die Rollenverwaltung arbeitet lokal mit Intervallen, verhindert doppelte aktive Kapitänsrollen und erlaubt maximal zehn aktive Vereinslegenden. Comunio wird nicht verändert.

Uploads bleiben Base64-JSON mit Magic-Byte-/MIME-/Größen-/Dimensionsprüfung. Echte Bildneuberechnung, EXIF-Entfernung und nicht vorhandene Varianten sind weiterhin bewusst nicht vorgetäuscht.
