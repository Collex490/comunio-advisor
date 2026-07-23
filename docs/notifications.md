# Phase 3F – Lokale Benachrichtigungen

Benachrichtigungen werden ausschließlich aus bereits gespeicherten lokalen Snapshots und lokalen Analyse-/News-/AI-Daten erzeugt. Die Engine arbeitet deterministisch, verwendet Quellen-Fingerprints und erzeugt keine Meldung bei unverändertem Zustand. Es gibt keine Push-, E-Mail- oder Comunio-Schreibfunktion.

## Regeln

Marktwert-Ereignisse benötigen standardmäßig mindestens 5 Prozent **und** 500.000 (in der lokalen Währung) absolute Änderung. Prioritäten sind feste Regeln: bestätigte Integritätsfehler critical, deutliche Verluste high, moderate Änderungen medium, kleine Systemhinweise low/info. Die Werte sind über `NOTIFICATION_MARKET_VALUE_PERCENT`, `NOTIFICATION_MARKET_VALUE_ABSOLUTE` und `NOTIFICATION_BUDGET_WARNING` konfigurierbar.

## API

- `GET /api/v1/me/comunio/notifications` mit Status-, Kategorie-, Prioritäts-, Spieler- und Zeitfiltern sowie Cursor
- `GET /api/v1/me/comunio/notifications/summary`
- `POST /api/v1/me/comunio/notifications/:id/read|unread|dismiss`
- `POST /api/v1/me/comunio/notifications/read-all`

Die POST-Endpunkte ändern nur lokale Benachrichtigungszustände. Die Navigation zeigt einen zugänglichen Badge (0 ausgeblendet, maximal `99+`), das Dashboard bleibt frei von doppelten Fake-Hinweisen; die Benachrichtigungsseite zeigt Quelle, Zeitpunkt, Priorität und lokale Ziele.

## Persistenz

`notifications` speichert den fachlichen Hinweis ohne Cookies oder Authorization-Daten. `notification_generation_runs` protokolliert lokale Erzeugung, Duplikate und Fehler. Ein Datenbank-Reset ist nicht nötig; Migration `008_notifications.sql` wird regulär angewendet. Nach einem neuen erfolgreichen Sync mit mindestens zwei Snapshots entstehen die ersten Snapshot-Vergleiche.
