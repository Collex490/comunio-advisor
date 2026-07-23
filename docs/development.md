# Lokale Entwicklung

## Einrichtung

```bash
cp .env.example .env
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Vite läuft auf Port 5173 und leitet `/api` sowie `/health` an Port 8787 weiter. Migrationen werden alphabetisch ausgeführt und in `schema_migrations` protokolliert. Der Seed ist idempotent.

## Entwicklungsbenutzer

| Zweck | E-Mail | Standardpasswort |
|---|---|---|
| primärer Seed | `cono@example.invalid` | `Cono-Dev-2026!` |
| Eigentumsgrenzentest | `seed-rival@example.invalid` | `Rival-Dev-2026!` |

Nur lokale Beispieldaten. Anpassungen erfolgen vor dem Seed über `SEED_USER_PASSWORD` und `SEED_RIVAL_PASSWORD`.

## Verschlüsselung lokal aktivieren

Einen 32-Byte-Schlüssel erzeugen und nur in der nicht eingecheckten `.env` ablegen:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Ohne Schlüssel funktionieren Anmeldung und Fachansichten; das Speichern einer Comunio-Verbindung liefert bewusst `ENCRYPTION_NOT_CONFIGURED`.

## Prüfungen

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm audit
```

Der Testbefehl baut zuerst die gemeinsamen Pakete, damit API und Web aktuelle Contracts verwenden.
