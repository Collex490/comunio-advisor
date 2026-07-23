# Phase 3A – echter read-only Integrationstest

## Lokale Session-Bridge

Für den manuellen Integrationstest sind zusätzlich vorhanden:

```text
POST   /api/v1/me/comunio/session   { "cookieHeader": "name=value; name2=value2" }
DELETE /api/v1/me/comunio/session
```

Die Development-Session-Bridge speichert Cookie und optionalen Authorization-Header ausschlieÃŸlich im Arbeitsspeicher des API-Prozesses. `tsx watch` fÃ¼hrt `src/server.ts` bei beobachteten CodeÃ¤nderungen erneut aus. Dadurch wird ein neuer `ComunioHttpClient` erzeugt und die In-Memory-Session ist leer. Nach jedem API-Start oder Watch-Rerun muss die Session erneut Ã¼ber `POST /api/v1/me/comunio/session` geladen werden. Das ist beabsichtigt und Ã¤ndert das Sicherheitsmodell nicht.

Beide Endpunkte sind nur außerhalb von Produktion und nur bei `COMMUNIO_READ_ONLY_ENABLED=true` verfügbar. Der POST lädt den bereits im Browser vorhandenen Cookie ausschließlich in den In-Memory-Jar; die Antwort enthält nur `{"status":"session_loaded"}`. Der DELETE entfernt den Jar und antwortet nur mit `{"status":"session_cleared"}`.

Manueller Ablauf: im Browser bei Comunio anmelden, den verifizierten Cookie-Header kopieren, per lokalem POST laden, anschließend den bestehenden Sync-POST ausführen, `/api/v1/me/comunio/sync/latest` sowie die Snapshot-Endpunkte prüfen und zum Schluss den lokalen Session-DELETE ausführen. Cookie-Werte dürfen nicht in Shell-Historie, Screenshots, Logs oder Dokumentation übernommen werden.

## Konfiguration

| Variable | Bedeutung | Beispielwert | Pflicht/optional |
|---|---|---|---|
| `COMMUNIO_READ_ONLY_ENABLED` | Schaltet den Importer frei; standardmäßig aus | `true` | Pflicht für einen echten Test |
| `COMMUNIO_API_BASE_URL` | Basis-URL, an die der GET-only-Transport die bestätigten Pfade anhängt | `https://<verifizierter-host>` | Pflicht |
| `COMMUNIO_COMMUNITY_ID` | Fallback-ID der Ziel-Community | `<verifizierte-community-id>` | Pflicht, sofern nicht an der Verbindung hinterlegt |
| `COMMUNIO_REMOTE_USER_ID` | Fallback-ID des eigenen Comunio-Benutzers | `<verifizierte-user-id>` | Pflicht, sofern nicht an der Verbindung hinterlegt |
| `COMMUNIO_SYNC_TIMEOUT_MS` | Timeout je Remote-GET | `10000` | Optional, Default `10000` |
| `COMMUNIO_MAX_REDIRECTS` | Maximale manuelle Weiterleitungen | `3` | Optional, Default `3` |
| `COMMUNIO_PROVIDER` | Provider-Kennung | `premier-league` | Optional, Default `premier-league` |
| `COMMUNIO_BASE_URL` | Dokumentations-/Plattformbasis; wird vom aktuellen GET-Client nicht direkt verwendet | `https://<verifizierter-host>` | Optional |
| `COMMUNIO_LOGIN_URL` | Reserviert für eine später verifizierte Login-Integration; wird aktuell nicht aufgerufen | leer | Optional |
| `EXTERNAL_ACCOUNT_ENCRYPTION_KEY` | Schlüssel zum Verschlüsseln der lokalen Comunio-Verbindungsdaten | lokales Secret | Für gespeicherte Verbindung im laufenden System erforderlich |
| `DATABASE_PATH` | SQLite-Datenbank mit Verbindung und Snapshots | `./storage/database/comunio-advisor.sqlite` | Optional, Default siehe `.env.example` |
| `WEB_ORIGIN` | Lokale Web-Origin/CORS-Konfiguration | `http://127.0.0.1:5173` | Optional, Default siehe `.env.example` |

Die Platzhalterwerte `<...>` sind absichtlich keine echten IDs oder URLs. Sie müssen aus der verifizierten Test-Community stammen. `COMMUNIO_READ_ONLY_ENABLED=true` allein reicht nicht: Ohne Basis-URL, IDs, gespeicherte Verbindung und Session antwortet der Sync mit einer Konfigurations-/Session-Fehlermeldung.

## Lokal starten

1. `.env.example` nach `.env` kopieren.
2. Nur lokale, redigierte Testwerte eintragen; keine Cookies in Git, Fixtures oder Logs speichern.
3. Migrationen und Seed ausführen:

   ```powershell
   npm.cmd run db:migrate
   npm.cmd run db:seed
   ```

4. API und Web starten:

   ```powershell
   npm.cmd run dev
   ```

   API: `http://127.0.0.1:8787`, Web: `http://127.0.0.1:5173`.

5. Im lokalen Konto eine Comunio-Verbindung mit der verifizierten Community-/User-Zuordnung hinterlegen. Das vorhandene Formular speichert die Zugangsinformation verschlüsselt; es führt keinen Comunio-Login aus.

## Session/Cookie-Ist-Zustand

`UnverifiedComunioSessionProvider` ist derzeit ein bewusster Platzhalter und wirft `COMUNIO_LOGIN_FLOW_UNVERIFIED`. Es wird kein Login automatisiert und kein Cookie aus einer Umgebungsvariable gelesen.

Der `ComunioHttpClient` akzeptiert intern über `setCookieHeader(connectionKey, cookieHeader)` eine bereits vorhandene Cookie-Zeichenkette. Er erwartet keine fest codierten Cookie-Namen: Alle `name=value`-Paare werden übernommen. Welche Namen tatsächlich nötig sind, muss aus einer redigierten Browser-Netzwerkaufzeichnung der Zielplattform verifiziert werden; Namen dürfen nicht geraten werden.

Die Cookies liegen aktuell nur im Prozessspeicher (`Map`), unter dem Schlüssel der lokalen Benutzer-ID (`connection.userId`). Sie werden nicht in SQLite, `.env`, Browser-Storage oder Logs gespeichert und gehen bei einem Neustart verloren. Es gibt derzeit keinen API-Endpunkt, über den ein Browser-Cookie sicher eingespielt werden kann.

Die minimale spätere Änderung für eine vorhandene Browser-Session wäre ausschließlich die Verdrahtung eines verifizierten SessionProviders, der serverseitig vor `fetchAll` einmal `http.setCookieHeader(connection.userId, redigierterCookieHeader)` aufruft. Die Cookie-Werte müssten dabei aus einem sicheren lokalen Secret-Mechanismus kommen; sie dürfen nicht über das Frontend oder eine öffentliche API übertragen werden. Die Remote-Anfragen blieben dadurch weiterhin GET-only. Diese Änderung ist nicht Bestandteil dieses Vorbereitungsschritts.

## Erster echter Sync

Der vorhandene lokale Trigger ist:

```text
POST http://127.0.0.1:8787/api/v1/me/comunio/sync
```

Der POST ist ausschließlich ein lokaler Start des Imports. Der `ComunioHttpClient` sendet danach an Comunio weiterhin ausschließlich GET-Anfragen. Der Aufruf benötigt die lokale Anwendungssitzung (`comunio_session`) und eine gespeicherte eigene Comunio-Verbindung.

Bei einem erfolgreichen Lauf liefert die lokale API HTTP `202` mit ungefähr folgender Struktur (IDs und Zeitstempel sind dynamisch):

```json
{
  "run": {
    "id": "<lokale-run-id>",
    "connectionId": "<lokale-connection-id>",
    "status": "success",
    "startedAt": "<iso-zeit>",
    "finishedAt": "<iso-zeit>",
    "errorCode": null,
    "errorMessage": null
  }
}
```

Danach können die Snapshots read-only über `/api/v1/me/comunio/squad`, `/lineup`, `/transfer-market`, `/standings`, `/matchday` und `/balance` gelesen werden. Typische Fehler sind `COMUNIO_READ_ONLY_DISABLED`, `COMUNIO_API_NOT_CONFIGURED`, `COMUNIO_ID_NOT_CONFIGURED`, `COMUNIO_LOGIN_FLOW_UNVERIFIED`, `COMUNIO_SESSION_EXPIRED` oder `COMUNIO_RATE_LIMITED`.
