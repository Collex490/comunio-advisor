# Advisor-Konto und Comunio-Verbindung – Bestandsaufnahme

Stand: 2026-07-22

## Bereits vorhanden

- Advisor-Registrierung, Login, Logout und serverseitige Session-Cookies sind
  vorhanden. Passwörter werden als Hash gespeichert; Session-IDs liegen nicht im
  Local Storage.
- `comunio_connections` ordnet eine externe Verbindung über `user_id` eindeutig dem
  aktuell angemeldeten Advisor-Benutzer zu.
- Das externe Secret wird über `ExternalAccountEncryptionService` verschlüsselt.
  Cookies und optionale Authorization-Header werden in
  `comunio_persistent_sessions` ebenfalls verschlüsselt gespeichert.
- Repository-Abfragen filtern immer nach aktuellem `user_id`; eine frei übergebene
  Connection-ID reicht nicht für den Zugriff.
- Beim Neustart werden verbundene persistente Sessions wieder in den
  benutzerspezifischen In-Memory-Cookie-Jar geladen.
- Ein nicht mehr authentifizierbarer verschlüsselter Session-Datensatz blockiert
  den Serverstart nicht. Die betroffene Verbindung wird ohne Secret-Inhalte mit
  Connection-ID, Benutzer-ID und betroffenem Feld protokolliert, auf `error`
  gesetzt und ihre Session als `expired` markiert. Cookie, Authorization-Header,
  Refresh-Token und Token-Metadaten werden dabei atomar verworfen; andere
  Verbindungen werden weiter wiederhergestellt. Die API meldet danach
  `session_expired`, sodass eine erneute Anmeldung erforderlich ist.
- Bei der Startwiederherstellung werden nur der verschlüsselte Cookie-Header und
  der optionale verschlüsselte Authorization-Header entschlüsselt. Das gespeicherte
  Comunio-Passwort und der Refresh-Token werden in diesem Pfad nicht entschlüsselt.
  Ein falsches Format, eine abweichende Key-Version, beschädigte Ciphertext-Daten
  oder ein gewechselter AES-Schlüssel führen zu `ENCRYPTED_SECRET_INVALID`.
  Konfigurationsfehler des Verschlüsselungsdienstes wie ein fehlender oder
  ungültiger Master-Key werden nicht abgefangen und dürfen den Start weiterhin
  abbrechen.
- Comunio-Transportanfragen bleiben GET-only. Der lokale Session-POST dient nur dem
  Laden bereits vorhandener Sessiondaten.

## Verifizierter Login

Der Login-Provider verwendet ausschließlich den verifizierten festen Endpoint
`POST https://www.comunio.co.uk/api/login` mit
`application/x-www-form-urlencoded` und den Feldern `username`, `password` und
`tzoffset`. Der Header `x-timezone` wird aus der konfigurierten Zeitzone abgeleitet;
standardmäßig gilt `Europe/Berlin`.

Die Antwort wird strikt auf `access_token`, positives `expires_in`, `token_type` und
optional `refresh_token` validiert. Der Access-Token wird als verschlüsselter
Authorization-Header gespeichert, der Refresh-Token separat verschlüsselt. Die
Ablaufzeit enthält eine Sicherheitsmarge von 45 Sekunden.

Die Verbindung wird anschließend mit dem bereits verwendeten `GET /api/` validiert.
Bei Ablauf wird höchstens ein erneuter Login durchgeführt und der ursprüngliche
GET-Sync genau einmal wiederholt. Parallele Erneuerungen werden pro Verbindung über
Single-Flight zusammengeführt.

Ein Refresh-Endpunkt wurde nicht verifiziert und wird nicht verwendet. Der
`refresh_token` wird nur sicher gespeichert.

## Nicht implementiert und bewusst blockiert

Der zuvor unverifizierte Login ist durch den oben beschriebenen verifizierten
Bearer-Login ersetzt. Nicht implementiert werden weiterhin CAPTCHA-/2FA-Umgehung,
Browser-Automation und ein nicht belegter Refresh-Endpunkt.

Ein 401 leert die aktive Sitzung und markiert die persistente Session als abgelaufen.
Der zentrale Sync-Service führt danach höchstens einen erneuten Login und einen
einmaligen GET-Retry aus.

## Development-Fallback

Warum die alte Oberfläche weiterhin sichtbar war: `ComunioSessionPanel` wird sowohl
auf der Comunio-Seite als auch in den Verbindungseinstellungen verwendet und enthielt
bereits beide Flows. Die frühere Bedingung prüfte ausschließlich `import.meta.env.DEV`;
damit wurden Cookie-, Authorization- und „Verschlüsselt speichern“-Felder in jedem
lokalen Vite-Dev-Start automatisch eingeblendet, obwohl der produktive
Benutzername/Passwort-Flow bereits vorhanden war.

Die manuelle Cookie-/Authorization-Eingabe ist standardmäßig ausgeblendet. Sie wird
nur in einem Vite-Development-Build mit dem expliziten Opt-in
`VITE_COMMUNIO_SESSION_FALLBACK=true` sichtbar. Produktions-Builds zeigen niemals
technische Sessionfelder. Secrets werden nicht in Responses zurückgegeben und nicht
geloggt.

Für einen lokalen Test muss weiterhin zuerst eine `ComunioConnection` für den
Advisor-Benutzer bestehen; anschließend kann die vorhandene Browser-Session über die
Development-Bridge geladen werden. Das ist ausdrücklich keine dauerhafte
Produktlösung.

## Erforderliche Verifikation vor automatischer Anmeldung

Vor einer späteren Implementierung müssen mit einem separaten Testkonto und einer
manuellen Browser-Netzwerkaufzeichnung bestätigt werden:

1. echte Login-URL und HTTP-Methode
2. exakte Formularfelder und eventuelle CSRF-/Origin-Anforderungen
3. Set-Cookie-/Authorization-Verhalten und Redirects
4. Session-Ablauf und Logout
5. CAPTCHA-, Bot-Schutz- oder 2FA-Verhalten
6. ein sicherer GET zur Sitzungsvalidierung

Wenn diese Punkte nicht reproduzierbar verifiziert werden können, bleibt die sichere
Übergangslösung (verschlüsselte Session + erneute manuelle Bereitstellung) bestehen.

## Sicherheitsgrenzen

- Keine Comunio-Passwörter, Cookies oder Bearer-Tokens im Frontend-Storage.
- Keine Secrets in Logs, HTML, API-Responses oder Test-Snapshots.
- Keine globale Session und keine Verbindung eines anderen Benutzers als Fallback.
- Keine Comunio-Schreibzugriffe.
- Historien-, News-, KI- und Vereinsheimdaten werden beim Entfernen der Verbindung
  nicht automatisch gelöscht.
