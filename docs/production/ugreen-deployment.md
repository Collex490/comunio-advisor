# Comunio Advisor: Production Readiness & UGREEN Deployment

Stand: 2026-07-23

Diese Anleitung beschreibt die lokale Vorbereitung fÃ¼r den spÃ¤teren Betrieb auf einem UGREEN DH2300 mit UGOS Pro. Sie ersetzt kein echtes Live-Deployment: Domain, Cloudflare-Konto, echte Produktions-Secrets und produktive Datenmigration bleiben manuelle Betreiber-Schritte.

## 1. Ist-Architektur

Das Projekt ist ein NPM-Workspace mit Node.js 20:

- Root-Paket `comunio-advisor-web`
- API: `apps/api`, Express 5, TypeScript, better-sqlite3
- Web-App: `apps/web`, React 19, Vite, Nginx-Container fÃ¼r Produktion
- Contracts: `packages/contracts`, Zod-Schemas und gemeinsame Typen
- Domain: `packages/domain`, fachliche Analysefunktionen
- Migrationen: `database/migrations`
- Persistenz lokal: `storage/database` und `storage/uploads`

Wichtige Befehle:

- Entwicklung: `npm run dev`
- Build: `npm run build`
- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- Tests: `npm test`
- Migrationen: `npm run db:migrate`
- Seed: `npm run db:seed`

Die API lÃ¤dt Konfiguration aus Prozess-Environment und optional aus `.env`. Die Web-App verwendet `VITE_API_BASE_URL`, fÃ¤llt in Produktion aber sinnvoll auf `/api/v1` zurÃ¼ck.

## 2. Zielarchitektur auf UGREEN

Empfohlene Dienste:

- `api`: Node-Produktionsprozess mit SQLite-Datei und Upload-Verzeichnis als persistente Bind-Mounts
- `web`: statische Vite-Web-App Ã¼ber Nginx, Proxy fÃ¼r `/api/` und `/health/`
- `cloudflared`: Cloudflare Tunnel zum Web-Container

Zielpfad:

```text
Internet
-> Cloudflare HTTPS Domain
-> Cloudflare Tunnel
-> Docker-Netzwerk advisor_internal
-> web:80
-> api:8787
-> SQLite-Datei nur als lokaler Volume-/Bind-Mount
```

Die Datenbank erhÃ¤lt keinen Host-Port und ist niemals direkt Ã¶ffentlich erreichbar. In der Produktions-Compose-Datei sind auch Web und API nur per `expose` im internen Docker-Netz sichtbar.

## 3. Datenbankentscheidung

Aktuell verwendet der Code SQLite Ã¼ber `better-sqlite3`.

Bewertung fÃ¼r maximal drei Benutzer:

- geeignet, weil die Last klein ist und keine horizontal skalierte API geplant ist
- WAL ist im Code aktiviert: `PRAGMA journal_mode = WAL`
- Foreign Keys sind aktiviert
- Migrationen laufen beim API-Start
- keine separate PostgreSQL-Integration ist vorhanden

Empfehlung: SQLite beibehalten. Eine PostgreSQL-Migration wÃ¼rde aktuell KomplexitÃ¤t erzeugen, ohne einen klaren Nutzen fÃ¼r drei Benutzer.

Produktionspfade:

- Datenbank: `production-data/database/comunio-advisor.sqlite`
- WAL/SHM: im selben Verzeichnis
- Uploads: `production-data/uploads`
- Migrationstand: Tabelle `schema_migrations`

Backup-Anforderungen:

- immer Datenbankdatei plus `-wal`/`-shm` gemeinsam behandeln
- vor Kopie WAL-Checkpoint ausfÃ¼hren
- Uploads mitsichern
- Migrationen dem Backup beilegen
- Secrets nicht im normalen Backup-Archiv speichern

Restore:

1. Container `api` und `web` stoppen.
2. Backup mit `scripts/production/restore.sh <backup.tar.gz>` einspielen.
3. Container starten.
4. `/health/ready` und Login-Smoke-Test prÃ¼fen.

Risiken:

- SQLite erlaubt viele Leser, aber nur einen Schreiber zur Zeit.
- Lange schreibende Operationen kÃ¶nnen andere SchreibvorgÃ¤nge blockieren.
- Mehrere API-Container auf derselben SQLite-Datei sind nicht empfohlen.

## 4. Produktionsdateien

Neu vorbereitet:

- `compose.production.yml`
- `.dockerignore`
- `.env.production.example`
- `.env.development.example`
- `scripts/production/backup.sh`
- `scripts/production/restore.sh`
- `scripts/production/deploy.sh`
- `scripts/production/update.sh`
- `scripts/production/rollback.sh`
- `scripts/production/status.sh`
- `scripts/production/logs.sh`
- `start-advisor.bat`
- `stop-advisor.bat`

Vorhanden und weiterverwendet:

- `apps/api/Dockerfile`
- `apps/web/Dockerfile`
- `docker/nginx.conf`

## 5. Erstinstallation auf UGREEN

Voraussetzungen:

- Docker/Container Manager in UGOS Pro aktiviert
- Projektdateien auf dem UGREEN abgelegt
- ausgehender Internetzugang fÃ¼r Image-Build und Cloudflare Tunnel
- Cloudflare Domain und Tunnel-Token
- echte Produktionswerte in `.env.production`

Vorgeschlagene Verzeichnisstruktur:

```text
/volume1/docker/comunio-advisor/
  compose.production.yml
  .env.production
  production-data/
    database/
    uploads/
  backups/
  scripts/production/
```

Initial:

```sh
cp .env.production.example .env.production
mkdir -p production-data/database production-data/uploads backups
chmod 700 production-data backups
chmod 600 .env.production
```

Dann `.env.production` vollstÃ¤ndig befÃ¼llen.

## 6. Secret-Generierung

Keine schwachen Standard-Secrets verwenden.

Beispiele auf einem Linux-/UGREEN-Shell-System:

```sh
openssl rand -base64 48
```

fÃ¼r `SESSION_SECRET`, und:

```sh
openssl rand -base64 32
```

fÃ¼r `EXTERNAL_ACCOUNT_ENCRYPTION_KEY`.

Wichtig: Ohne den exakt gleichen `EXTERNAL_ACCOUNT_ENCRYPTION_KEY` kÃ¶nnen gespeicherte Comunio-Zugangsdaten und Sessions nicht mehr entschlÃ¼sselt werden.

## 7. Environment-Variablen

| Variable | Bedeutung | Pflicht Produktion |
| --- | --- | --- |
| `NODE_ENV` | Laufzeitmodus, Produktion muss `production` sein | ja |
| `API_HOST` / `API_PORT` | API bindet im Container an `0.0.0.0:8787` | ja |
| `DATABASE_PATH` | SQLite-Datei im Container | ja |
| `MIGRATIONS_DIR` | SQL-Migrationen | ja |
| `UPLOAD_DIR` | Upload-/Medienverzeichnis | ja |
| `SEED_ON_START` | Seeds beim Start, Produktion `false` | ja |
| `SESSION_SECRET` | HMAC-Secret fÃ¼r Session-Token-Hashes | ja |
| `SESSION_COOKIE_NAME` | Cookie-Name | ja |
| `SESSION_TTL_SECONDS` | Session-Laufzeit | ja |
| `EXTERNAL_ACCOUNT_ENCRYPTION_KEY` | AES-256-GCM Master-Key, Base64 32 Byte | ja |
| `EXTERNAL_ACCOUNT_ENCRYPTION_KEY_VERSION` | Key-Version fÃ¼r verschlÃ¼sselte Daten | ja |
| `WEB_ORIGIN` | exakte Ã¶ffentliche HTTPS-Origin | ja |
| `TRUST_PROXY` | hinter Cloudflare/Nginx `true` | ja |
| `OPEN_REGISTRATION_ENABLED` | freie Registrierung; Produktion `false` | ja |
| `COMMUNIO_API_BASE_URL` | verifizierte Comunio-API-Basis | ja fÃ¼r Sync |
| `COMMUNIO_COMMUNITY_ID` | Comunio-Community-ID | ja fÃ¼r Sync |
| `COMMUNIO_REMOTE_USER_ID` | Comunio-Benutzer-ID | ja fÃ¼r Sync |
| `COMMUNIO_READ_ONLY_ENABLED` | Read-only-Importer aktivieren | ja fÃ¼r Sync |
| `OPENAI_API_KEY` | OpenAI-Key, nur bei `AI_PROVIDER=openai` | optional |
| `AI_PROVIDER` | `null` oder `openai` | optional |
| `NEWS_PROVIDER` | `null` oder `rss` | optional |
| `CLOUDFLARE_TUNNEL_TOKEN` | Tunnel-Token fÃ¼r `cloudflared` | ja fÃ¼r Tunnel |

## 8. Start, Stop, Status und Logs

Validieren:

```sh
docker compose -f compose.production.yml --env-file .env.production config
```

Start:

```sh
scripts/production/deploy.sh
```

Status:

```sh
scripts/production/status.sh
```

Logs:

```sh
scripts/production/logs.sh
scripts/production/logs.sh api
```

Stop:

```sh
docker compose -f compose.production.yml down
```

Die Dienste verwenden `restart: unless-stopped`. Nach einem UGREEN-Neustart startet Docker die Container wieder, sofern Docker selbst beim Systemstart aktiviert ist.

## 9. Cloudflare Tunnel

Noch nicht automatisch angelegt. Manuelle Schritte:

1. In Cloudflare eine Domain verwalten.
2. Tunnel erstellen.
3. Public Hostname auf `http://web:80` zeigen lassen.
4. Tunnel-Token in `.env.production` eintragen.
5. `WEB_ORIGIN` exakt auf die HTTPS-Domain setzen, z. B. `https://advisor.example.com`.

Keine Router-Portfreigabe nÃ¶tig. Datenbank und API bleiben intern.

## 10. Authentifizierung und Registrierung

Ist-Zustand:

- Sessions als HttpOnly-Cookie
- Cookie in Produktion `Secure`
- `SameSite=Lax`
- Login/Register rate-limitiert
- offene Registrierung existierte bisher Ã¼ber `/register` und `/api/v1/auth/register`

Produktionsvorbereitung:

- `OPEN_REGISTRATION_ENABLED=false` deaktiviert freie Registrierung.
- In Produktion sollte der erste Admin aktuell Ã¼ber einen kontrollierten Seed-/Admin-Bootstrap-Prozess angelegt werden.

Einladungsregistrierung ist noch nicht implementiert. Empfohlenes Konzept:

- Admin erzeugt Einladung.
- Klartext-Token wird nur einmal angezeigt.
- Datenbank speichert nur Token-Hash.
- Token ist zeitlich begrenzt und einmalig verwendbar.
- Einladung kann widerrufen werden.
- Maximal drei aktive normale Benutzer.
- EinlÃ¶sung rate-limitiert.
- Keine PasswÃ¶rter oder Comunio-Daten im Link.

Stop-Kriterium vor echtem Mehrbenutzer-Produktivbetrieb: Invite-Flow oder ein anderer dokumentierter Admin-only Benutzeranlageprozess muss implementiert und getestet sein.

## 11. Mehrbenutzersicherheit

GeprÃ¼fte positive Muster:

- geschÃ¼tzte `/me/...`-Routen verwenden serverseitig `currentUser(req).id`
- Teamzugriff prÃ¼ft Ownership
- Comunio-Verbindungen sind `UNIQUE(user_id, provider)`
- persistente Comunio-Sessions enthalten `user_id` und `connection_id`
- Sync-, Historie-, Notification- und Clubdaten speichern lokale Benutzer-/Community-BezÃ¼ge
- Player Drawer verwendet interne UUIDs fÃ¼r Berichte/Historie

Risiken und Empfehlungen:

- Ã–ffentliche Registrierung muss fÃ¼r Produktion deaktiviert bleiben.
- Admin-APIs fehlen noch.
- Cache-SchlÃ¼ssel im Frontend sind teils modulweit; sie verwenden Spieler-UUIDs, aber bei spÃ¤terem Benutzerwechsel im selben Browser sollte weiterhin auf benutzergebundene API-Antworten geachtet werden.
- Logs sollten weiter darauf geprÃ¼ft werden, dass keine Cookies, Tokens, PasswÃ¶rter oder entschlÃ¼sselte Comunio-Daten erscheinen.

## 12. Healthchecks und Smoke-Test

Vorhanden:

- API live: `/health/live`
- API ready mit DB-Test: `/health/ready`
- Web static health: `/health/web`

Smoke-Test ohne externe Comunio-/OpenAI-Secrets:

```sh
curl -fsS https://advisor.example.com/health/web
curl -fsS https://advisor.example.com/health/ready
curl -fsS https://advisor.example.com/login
curl -i https://advisor.example.com/api/v1/me
```

Erwartung:

- Web-Health `ok`
- API-Ready `{"status":"ok"}`
- Login-Seite erreichbar
- `/api/v1/me` ohne Cookie ergibt `401`

Comunio- und OpenAI-AusfÃ¤lle dÃ¼rfen den Basis-Healthcheck nicht auf `unhealthy` setzen.

## 13. Backup

Backup erstellen:

```sh
scripts/production/backup.sh
```

Das Skript:

- fÃ¼hrt einen SQLite-WAL-Checkpoint im API-Container aus
- kopiert `production-data/database`
- kopiert `production-data/uploads`
- legt Migrationen bei
- schreibt `backups/comunio-advisor-<timestamp>.tar.gz`

Aufbewahrung:

- mindestens tÃ¤glich
- zusÃ¤tzlich vor jedem Update
- Empfehlung fÃ¼r den kleinen Betrieb: 14 tÃ¤gliche Backups lokal, zusÃ¤tzlich gelegentlich offline verschlÃ¼sselt sichern

Secrets gehÃ¶ren nicht in normale Backup-Archive. `.env.production` muss separat und geschÃ¼tzt gesichert werden.

## 14. Restore

```sh
scripts/production/restore.sh backups/comunio-advisor-YYYYMMDDTHHMMSSZ.tar.gz
docker compose -f compose.production.yml --env-file .env.production up -d
```

Das Skript verschiebt vorhandene Daten in ein `.before-restore-<timestamp>`-Verzeichnis, statt sie zu lÃ¶schen.

## 15. Update und Rollback

Update:

```sh
scripts/production/update.sh
```

Ablauf:

1. Backup erstellen.
2. Compose-Datei validieren.
3. Images neu bauen.
4. Stack starten.
5. Health und Smoke-Test prÃ¼fen.

Rollback ist absichtlich nicht vollautomatisch, weil Datenbankmigrationen nicht immer rÃ¼ckwÃ¤rts sicher sind. Vor einem Restore muss bewertet werden, ob eine Migration irreversible Ã„nderungen enthielt.

## 16. Logging und Datenschutz

Compose begrenzt Containerlogs per `json-file`:

- `max-size: 10m`
- `max-file: 5`

Nicht loggen:

- PasswÃ¶rter
- Cookies
- Authorization-Header
- Refresh-/Access-Tokens
- entschlÃ¼sselte Comunio-Daten
- vollstÃ¤ndige private Netzwerkantworten

## 17. Produktionssicherheit

Vorbereitet:

- HttpOnly-Session-Cookie
- Secure-Cookie in Produktion
- SameSite=Lax
- exakte CORS-Origin
- Origin-PrÃ¼fung fÃ¼r schreibende Requests
- Rate Limit fÃ¼r Login/Register
- Nginx entfernt Server-Tokens und setzt Basis-Sicherheitsheader
- keine Host-Ports in `compose.production.yml`
- freie Registrierung per `OPEN_REGISTRATION_ENABLED=false` abschaltbar
- Produktionsstart verlangt einen gÃ¼ltigen 32-Byte-Encryption-Key

Offen vor echtem Internetbetrieb:

- Invite-Flow produktionsreif implementieren
- Admin-Minimalfunktionen implementieren
- erster Admin-Bootstrap dokumentieren oder bauen
- echte Domain und Cloudflare Tunnel konfigurieren
- Produktions-Smoke-Test auf Zielhardware ausfÃ¼hren
- Backup und Restore einmal testweise durchspielen

## 18. Klare Empfehlung

Das Projekt ist nach dieser Vorbereitung fÃ¼r einen lokalen Container-Probelauf und eine UGREEN-Deployment-Generalprobe vorbereitet.

FÃ¼r den echten dauerhaften Internetbetrieb ist es noch nicht vollstÃ¤ndig freigegeben, solange diese Punkte offen sind:

1. Einladungsbasierte Registrierung oder gleichwertiger Admin-only Benutzeranlageprozess.
2. Admin-Mindestfunktionen.
3. echte `.env.production` mit starken Secrets.
4. Cloudflare Tunnel und Domain.
5. erfolgreicher Restore-Test.
6. Smoke-Test auf dem UGREEN.

Das Vereinsheim bleibt ausdrÃ¼cklich nachgelagert.
