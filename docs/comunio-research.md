# Comunio Premier League – Research- und Verifikationsphase

Stand: 20.07.2026. Diese Datei dokumentiert ausschließlich öffentlich recherchierbare Fakten. Es wurden keine Zugangsdaten verwendet, keine Loginversuche ausgeführt und keine privaten Netzwerkdaten erhoben.

## Statuslegende

- **Verifiziert:** öffentlich durch eine offizielle Seite oder einen offiziellen Store-Eintrag belegt.
- **Teilweise verifiziert:** öffentliches Indiz vorhanden, aber nicht ausreichend für eine Implementierung.
- **Unbekannt:** muss mit einem separaten Testkonto und reproduzierbarer Netzwerkaufzeichnung geprüft werden.

## 1. Zielplattform

| Information | Status | Ergebnis |
|---|---|---|
| Hauptdomain | verifiziert | `https://www.comunio.co.uk` |
| Öffentliche Game-Info | verifiziert | `https://www.comunio.co.uk/infos` |
| Öffentliche FAQ | verifiziert | `https://www.comunio.co.uk/infos/faq` und klassische `https://classic.comunio.co.uk/faq.phtml` |
| Öffentliche Regeln | verifiziert | `https://classic.comunio.co.uk/rules.phtml` |
| Öffentlicher Kalender | verifiziert | `https://www.comunio.co.uk/infos/calendar` |
| Klassische Oberfläche | verifiziert | `https://classic.comunio.co.uk` |
| PL-Loginpfad | teilweise verifiziert | Öffentlich indexiert: `https://classic.comunio.co.uk/premier_league/login.phtml?no_cookie=1&no_mobile=1`. Die Parameterseite ist ein Diagnose-/Indexfund und darf nicht als normaler Produktionsfluss angenommen werden. Der kanonische Flow muss manuell bestätigt werden. |
| Moderne `/setup`-Oberfläche | teilweise verifiziert | `https://www.comunio.co.uk/setup` ist öffentlich auffindbar; Beziehung zur klassischen PL-Oberfläche und Weiterleitung sind unbekannt. |
| Liga-/Community-Seiten | teilweise verifiziert | Eine öffentliche Beispielseite unter `/teamInfo.phtml?tid=...` zeigt Community-Einstellungen, Rangliste und Transferliste. Sie ist nicht die Zielcommunity und darf nicht als privater API-Vertrag verwendet werden. |
| Transfermarkt | teilweise verifiziert | Offizielle Seiten bestätigen einen täglichen Transfermarkt und Computerangebote; die eingeloggte URL, HTML-Struktur und Schreiboperationen sind unbekannt. |
| Spielerprofile | teilweise verifiziert | Öffentlich indexierte Profile, z. B. `https://www.comunio.co.uk/Premier%20League/players/Haaland-2892`, zeigen zumindest Marktwert-/Punkteinformationen. Stabilität und Feldschema müssen geprüft werden. |
| Mobile Apps | verifiziert | Offizieller Google-Play-Eintrag „Comunio“ nennt die British Premier League; Editionsseiten nennen iPhone-/Android-Apps. |
| JSON-/interne Endpoints | unbekannt | Keine öffentliche API-Spezifikation oder belastbarer JSON-Vertrag gefunden. |
| SOAP-Service | teilweise verifiziert | Die offizielle FAQ dokumentiert eine WSDL-Spur unter `https://www.comunio.co.uk/soapservice.php?wsdl` und Community-Service-Key-Zugriff für Pro Player. Live-Erreichbarkeit, genaue Parameter und Berechtigungen wurden nicht getestet. |

Die moderne Seite `https://premier.clubcomunio.com/en` ist ein separates Club-Comunio-Produkt. Es darf nicht als technische Grundlage für das klassische Premier-League-Comunio angenommen werden.

## 2. Öffentlich bestätigte Fachinformationen

Die offiziellen Regeln und FAQs bestätigen:

- Premier-League-Spieler und -Teams bilden die Datenbasis.
- Benutzer spielen in eigenen Mini-Leagues.
- Aufstellungen und Formationen werden pro Spieltag gespeichert.
- Punkte basieren auf realen Premier-League-Leistungen, Toren und Karten.
- Spielerbewertungen werden laut FAQ mit Sportmonks-Daten erzeugt.
- Der Computer stellt Spieler auf den Transfermarkt; Gebote sind grundsätzlich verdeckt.
- Transferverarbeitung erfolgt nach einem Zeitplan, laut FAQ typischerweise täglich und mit einer 03:00-CET-Frist für bestimmte Aktionen.
- Marktwerte werden durch Transfers und Regeln der Community beeinflusst.
- Öffentliche Plus-/Pro-Beschreibungen nennen Marktwert-/Punkteverläufe, Spielerstatus, Suche, Watchlist und erweiterte Teamfunktionen.

Diese Fakten beschreiben das Fachverhalten, nicht die technische API. HTML-Feldnamen, JSON-Schlüssel, Requests, Authentifizierung und Schreibrechte sind daraus nicht ableitbar.

## 3. Authentifizierung

| Punkt | Status | Ergebnis |
|---|---|---|
| Loginfelder | verifiziert | Öffentliche klassische Seite zeigt „Login name“ und „Password“. |
| Cookies erforderlich | verifiziert | Die Seite meldet ausdrücklich, dass Cookies für das Spiel aktiviert sein müssen. |
| Cookie-Name | unbekannt | Nicht öffentlich dokumentiert. |
| Secure/HttpOnly/SameSite/Domain/Path | unbekannt | Nur mit DevTools und Testkonto erfassen; Werte niemals dokumentieren. |
| CSRF-Token | unbekannt | Hidden Fields, Header oder sonstige Mechanismen nicht öffentlich belegt. |
| Origin/Referer | unbekannt | Nicht durch öffentliche Seiten bestimmbar. |
| Form-Action und HTTP-Methode | unbekannt | Nicht aus den öffentlichen Informationen ableiten. |
| Redirect nach Login | unbekannt | Muss mit Network-Log nachvollzogen werden. |
| Session-Laufzeit | unbekannt | Muss beobachtet und über Ablauf/Refresh geprüft werden. |
| Logout | unbekannt | Kein verifizierter Logout-Pfad oder Request-Vertrag. |
| Falsche Zugangsdaten | unbekannt | Keine Tests mit Konten durchgeführt. |
| Captcha/Bot-Schutz/Rate-Limit | unbekannt | Keine öffentliche belastbare Dokumentation gefunden. |

Die öffentliche HTML-Ausgabe kann technische Diagnoseinformationen wie eine Session-ID-/Server-Footerzeile enthalten. Konkrete Werte wurden nicht übernommen; dieses Verhalten ist vor jeder Automatisierung als Risiko zu prüfen.

## 4. Datenzugriff

| Datenbereich | Status | Was vor Implementierung benötigt wird |
|---|---|---|
| Liga-Metadaten | unbekannt | Authentifizierte URL, Response-Schema, Community-ID und Berechtigungen |
| Mitglieder/Rangliste | teilweise verifiziert | Öffentliches Beispiel vorhanden; private Zielcommunity und Felder unbekannt |
| Eigenes Team | unbekannt | Authentifizierte Navigation, HTML/JSON-Schema und Ownership-Verhalten |
| Budget | unbekannt | Feldname, Einheit, negative Salden und Änderungszeitpunkt |
| Kader | unbekannt | Spieler-ID, Position, Kaufpreis, Status und Paging |
| Transfermarkt | teilweise verifiziert | Fachfunktion öffentlich bestätigt; Angebote, Status, Fristen und Schreibrequests unbekannt |
| Spielerprofile | teilweise verifiziert | Öffentliche Profile existieren; vollständige Felder und stabile IDs unbekannt |
| Marktwerte | teilweise verifiziert | Öffentlich als Funktion bestätigt; genaue Historie, Einheit und Aktualisierung unbekannt |
| Punkte | teilweise verifiziert | Regeln und Sportmonks-Bewertung öffentlich beschrieben; Response-Struktur unbekannt |
| Spieltage/Kalender | teilweise verifiziert | Öffentliche Kalender- und Transferereignisse vorhanden; authentifizierter Vertrag unbekannt |
| HTML/JSON/SOAP | unbekannt | Nur passiv und redigiert mit Testkonto erfassen; kein Vertrag darf geraten werden |

## 5. Zugangsdaten und Datenschutz

Für die spätere Verifikation wird ein separates, eigens dafür angelegtes Testkonto benötigt. Es darf keine reale private Liga, kein persönliches Comunio-Konto und kein wiederverwendetes Passwort sein.

Bereitstellung:

1. Testkonto außerhalb des Repositories anlegen.
2. Zugangsdaten lokal über nicht eingecheckte Umgebungsvariablen oder einen lokalen Secret-Manager bereitstellen.
3. Werte niemals in `.env.example`, Fixtures, Screenshots, HAR-Dateien, Logs, Tickets oder Commits speichern.
4. Netzwerkaufzeichnungen vor Ablage redigieren: Cookies, Authorization-Header, Passwörter, Session-IDs, Community-IDs mit Personenbezug und Response-Geheimnisse entfernen.
5. Nach der Verifikation Passwort widerrufen/ändern und Testdaten löschen.

## 6. Risiken

- Klassische und moderne Oberflächen können unterschiedliche Flows und Verträge haben.
- Automatisierung kann gegen Nutzungsbedingungen oder technische Schutzmaßnahmen verstoßen.
- Session-/Diagnosewerte dürfen nicht in Logs oder Artefakten landen.
- Private Team-, Budget- und Marktdaten benötigen strikte Ownership-Prüfung.
- Änderungen an HTML, JavaScript, Mobile-App oder WSDL können jederzeit auftreten.
- Ein SOAP-Service-Key ist möglicherweise an einen kostenpflichtigen Tarif und eine Community gebunden.
- Sportmonks-Daten sind eine fachliche Quelle, aber kein automatisch nutzbarer Comunio-API-Vertrag.

## 7. Stop-Kriterien vor Implementierung

Phase 3A darf erst beginnen, wenn alle folgenden Punkte schriftlich und reproduzierbar belegt sind:

- kanonische Premier-League-Login-, Liga-, Team-, Transfermarkt- und Spieler-URLs
- erlaubter Automatisierungsweg und Nutzungsbedingungen geklärt
- Login-/Logout-/Session-Verhalten mit Testkonto aufgezeichnet
- Cookie-, CSRF-, Origin-/Referer- und Redirect-Verhalten bekannt
- falsche Zugangsdaten, Rate-Limit und Bot-Schutz sicher bewertet
- stabiles, redigiertes Datenmodell für Liga, Mitglieder, Team, Budget, Kader, Markt, Spieler und Spieltage
- klarer Zugriff nur auf das eigene Konto und die freigegebene Zielcommunity
- Entscheidung zwischen HTML, JSON, SOAP oder offizieller Mobile-Schnittstelle
- owner-approved Testkonto, Rate-Limit und Aufzeichnungsfreigabe
- keine ungeklärten Secrets oder personenbezogenen Daten in Artefakten

Bis dahin bleibt der bestehende `PremierLeagueComunioStub` deaktiviert.

## Öffentliche Quellen

- [Comunio UK Home](https://www.comunio.co.uk/home)
- [Game Info](https://www.comunio.co.uk/infos)
- [FAQ](https://www.comunio.co.uk/infos/faq)
- [Classic Login](https://classic.comunio.co.uk/premier_league/login.phtml?no_cookie=1&no_mobile=1)
- [Classic Rules](https://classic.comunio.co.uk/rules.phtml)
- [Classic FAQ](https://classic.comunio.co.uk/faq.phtml)
- [Calendar](https://www.comunio.co.uk/infos/calendar)
- [Official Android listing](https://play.google.com/store/apps/details?id=de.herrenabend_sport_verein.comuniodroid)
# Phase 3A implementation boundary (2026-07-20)

The read-only importer is implemented behind `COMMUNIO_READ_ONLY_ENABLED=false`. The only remote transport method is HTTP `GET`; the local `POST /api/v1/me/comunio/sync` starts a local import and never writes to Comunio. Confirmed route templates are kept in code and must still be verified against the target Premier-League community before enabling the flag. No login endpoint is guessed or enabled: the server-side session seam returns `COMUNIO_LOGIN_FLOW_UNVERIFIED` until a separate test account and browser capture verify the flow.

Persisted snapshots are written atomically only after all configured reads and normalization succeed. Failed runs retain status/error metadata but do not publish a partial snapshot. Credentials, cookies, authorization headers, and raw private responses are never sent to the browser or written to logs; raw excerpts are bounded and currently unused.

Before Phase 3A production activation, manually capture the exact community URL, login/logout redirects, cookie attributes, CSRF/origin requirements, session expiry, rate limits, bot challenges, response content types, and stable identifiers for the community, user, players, matchdays, and standings. Use a dedicated test account and redact all captures.
