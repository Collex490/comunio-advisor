# Architektur

## Struktur und Abhängigkeiten

Das npm-Workspace-Monorepo trennt `apps/web` (React), `apps/api` (Express), `packages/contracts` (Zod/DTOs), `packages/domain` (Geschäftslogik), `database/migrations`, Dokumentation und persistente Laufzeitdaten.

```text
Web -> Contracts
API-Routen -> Services -> Repositories -> SQLite
Services -> Contracts + Domain
```

Routen enthalten kein SQL. Repositorys kapseln Datenzugriffe; Services erzwingen Eigentums- und Sicherheitsregeln. Antworten werden gegen gemeinsame Zod-Verträge validiert.

## Authentifizierung und Eigentum

Die API erzeugt nach Registrierung oder Login einen zufälligen Sitzungstoken. Im Browser liegt nur das HttpOnly-Cookie; SQLite speichert ausschließlich einen HMAC-SHA-256-Hash des Tokens. Die Middleware ermittelt `req.user` aus der Sitzung. Private Routen akzeptieren weder Benutzer-ID-Header noch frei wählbare Benutzer-IDs.

`teams.user_id` ist eindeutig. Private Fachtabellen verwenden Benutzer-/Team-Fremdschlüssel. Comunio-Verbindungen sind durch `(user_id, provider)` eindeutig und werden ausschließlich mit der Sitzungs-Benutzer-ID gelesen oder verändert.

Die öffentliche Startseite und die bewusst gemeinsamen Liga-Endpunkte bleiben öffentlich. Dashboard, Kader, Transfermarkt-Oberfläche, Spieleransichten und `/mirror` sind geschützt. Der Mirror zeigt Budget, Team und persönliche Empfehlungen und ist deshalb nicht öffentlich; sein DTO schließt Notizen, Gebote und unveröffentlichte Empfehlungen aus.

## Comunio-Integration

`ComunioClient` und `PremierLeagueComunioStub` definieren nur die spätere Integrationsgrenze. Der Stub führt keine Netzwerkzugriffe aus und macht keine Annahmen über alte WM-Endpunkte. URLs und Community-ID bleiben konfigurierbar und müssen nach Öffnung der neuen Premier-League-Liga verifiziert werden.

Zugangsdaten sind benutzerbezogene `comunio_connections`, nicht globale Umgebungsvariablen. Nur der künftige serverseitige Adapter darf ein Secret unmittelbar vor Verwendung entschlüsseln.
