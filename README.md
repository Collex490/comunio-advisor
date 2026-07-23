# Comunio Advisor Web

Responsive Mehrbenutzer-Web-App für genau eine gemeinsame Premier-League-Comunio-Liga. Jeder Benutzer besitzt genau ein Team; private Daten werden über die serverseitige Sitzung und benutzerbezogene Datenbankgrenzen getrennt.

## Stack

- React, TypeScript und Vite
- Node.js, TypeScript und Express
- SQLite mit `better-sqlite3` und expliziten SQL-Migrationen
- gemeinsame Zod-Verträge in `packages/contracts`
- Vitest, Supertest, Docker und Docker Compose

Die Comunio-Integration ist weiterhin ein deaktivierter Stub. Es werden keine echten Logins oder Netzwerkanfragen ausgeführt.

## Lokal starten

Vorausgesetzt wird Node.js 20 LTS.

```bash
cp .env.example .env
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Unter Windows PowerShell können `Copy-Item .env.example .env` und `npm.cmd` erforderlich sein. Web-App: `http://127.0.0.1:5173`, API: `http://127.0.0.1:8787`.

Lokale Seed-Anmeldung (nur Entwicklung):

- E-Mail: `cono@example.invalid`
- Passwort: `Cono-Dev-2026!`

Die Werte lassen sich vor dem Seed über `SEED_USER_PASSWORD` und `SEED_RIVAL_PASSWORD` ändern. Niemals für Produktion verwenden; dort muss `SEED_ON_START=false` bleiben.

## Qualitätsprüfung

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm audit
```

## Docker

```bash
docker compose up --build -d
docker compose down
```

Die lokale Compose-Konfiguration veröffentlicht die Web-App unter `http://127.0.0.1:8080` und verwendet persistente Volumes für SQLite und Uploads. Vor NAS- oder Internetbetrieb sind eigene Secrets, HTTPS und ein Reverse Proxy erforderlich.

Weitere Einzelheiten: `docs/architecture.md`, `docs/security.md`, `docs/development.md`, `docs/deployment.md` und `docs/api.md`.

Quellenbasierte Spielerberichte: `docs/news.md`.
Grounded KI-Einordnung: `docs/ai-insights.md`.
Lokale Benachrichtigungen: `docs/notifications.md`.
Lokale Vereinsidentität: `docs/club-profile.md`.
Vereinsrekorde: `docs/club-records.md`.

## Phase 3A Read-only-Import

Der Importer ist durch `COMMUNIO_READ_ONLY_ENABLED=false` standardmäßig deaktiviert. Sobald er aktiviert wird, sendet der Remote-Transport ausschließlich GET-Anfragen und persistiert Snapshots atomar. Der Comunio-Login bleibt bis zur manuellen Verifikation des echten Premier-League-Ablaufs gesperrt; Details und Stop-Kriterien stehen in `docs/comunio-research.md`, `docs/comunio-verification-checklist.md` und `docs/ROADMAP.md`.
