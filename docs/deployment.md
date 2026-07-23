# Bereitstellung

## Lokales Docker Compose

```bash
docker compose up --build -d
docker compose ps
docker compose down
```

Die Ports sind an `127.0.0.1` gebunden. `comunio_database` persistiert SQLite, `comunio_uploads` spätere Uploads. `docker compose down -v` löscht diese Daten und ist kein normaler Update-Schritt.

## Produktion und UGREEN NAS

Vor einer Bereitstellung müssen mindestens gesetzt werden:

- `NODE_ENV=production`
- eigene starke Werte für `SESSION_SECRET` und `EXTERNAL_ACCOUNT_ENCRYPTION_KEY`
- `WEB_ORIGIN` als exakte HTTPS-Adresse
- `TRUST_PROXY=true` nur hinter einem korrekt konfigurierten Proxy
- `SEED_ON_START=false`

HTTPS ist erforderlich, da das Sitzungscookie in Produktion `Secure` ist. Datenbank, Uploads, `.env` und Verschlüsselungsschlüssel müssen getrennt gesichert werden. Ohne den zugehörigen Schlüssel sind externe Kontosecrets nicht wiederherstellbar.

Compose bleibt eine lokale Entwicklungskonfiguration. NAS-Pfade, Domain, Zertifikate, Reverse Proxy, automatische Backups und Secret-Management folgen in einer späteren Bereitstellungsphase.
