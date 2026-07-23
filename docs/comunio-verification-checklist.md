# Comunio Premier League – Verifikationscheckliste für Phase 3A

Diese Checkliste ist ein manueller, passiver Verifikationsplan. Keine echten privaten Zugangsdaten, keine produktiven Konten und keine automatisierten Schreiboperationen verwenden.

## A. Vorbereitung

- [ ] Separates Testkonto ist angelegt und für diese Prüfung freigegeben.
- [ ] Zielcommunity ist eine eigens angelegte oder ausdrücklich freigegebene Premier-League-Comunio-Liga.
- [ ] Browser-Profil ist frisch oder eindeutig vom persönlichen Konto getrennt.
- [ ] DevTools Network: „Preserve log“ aktiviert.
- [ ] Screenshots und HAR-Ausgaben werden lokal gespeichert und nachträglich redigiert.
- [ ] `.env`/Secret-Manager ist lokal vorbereitet; Werte werden nicht angezeigt oder geloggt.
- [ ] Nutzungsbedingungen und Erlaubnis zur vorgesehenen Automatisierung sind geprüft.

## B. Zielplattform und URLs

Für jede tatsächlich erreichte Seite dokumentieren: Status, finale URL, Redirect-Kette, Content-Type und ob sie öffentlich oder authentifiziert ist. Keine URLs raten.

- [ ] `www.comunio.co.uk` und `classic.comunio.co.uk` vergleichen.
- [ ] Moderne `/setup`-Oberfläche gegen klassische Premier-League-Oberfläche prüfen.
- [ ] kanonische Login-URL nach manueller Navigation bestätigen.
- [ ] finale URL der Ziel-Liga bestätigen.
- [ ] eigene Teamseite bestätigen.
- [ ] Transfermarkt bestätigen.
- [ ] Spielerprofil bestätigen.
- [ ] Kalender/Spieltag-/Punkteseite bestätigen.
- [ ] Unterschiede zu anderen Comunio-Varianten dokumentieren.
- [ ] separates Club-Comunio-Produkt nicht versehentlich als Zielplattform verwenden.

## C. Login und Session

Nur mit dem Testkonto ausführen; keine Werte in Notizen oder Screenshots erfassen.

- [ ] Loginformular-Feldnamen und sichtbare Validierung erfassen.
- [ ] Form-Action und HTTP-Methode aus DevTools ablesen.
- [ ] Request-Body nur als redigierte Feldnamen dokumentieren.
- [ ] `Set-Cookie` nur mit Name, Domain, Path, Secure, HttpOnly, SameSite und Ablauf dokumentieren; Cookie-Werte löschen.
- [ ] Redirect-Kette nach Login dokumentieren.
- [ ] Session-Laufzeit durch kontrollierten Ablauf oder Refresh prüfen.
- [ ] Logout-Navigation und Request dokumentieren.
- [ ] Verhalten nach Logout durch erneuten Seitenaufruf prüfen.
- [ ] falsches Passwort mit Testkonto prüfen; Status und generische Fehlermeldung redigiert notieren.
- [ ] CSRF-Token in Formularen, Cookies und Headern prüfen.
- [ ] Origin-/Referer-Anforderungen prüfen.
- [ ] Rate-Limit, Captcha und Bot-Schutz nur beobachten, nicht umgehen.

## D. Passive Datenerhebung

Nur GET-/Navigationsdaten und ausdrücklich erlaubte Testaktionen erfassen. Keine Gebote, Käufe, Verkäufe oder Community-Änderungen ausführen.

- [ ] Liga-Metadaten und Community-ID redigiert dokumentieren.
- [ ] Mitglieder/Rangliste und Ownership-Verhalten prüfen.
- [ ] eigenes Team und Kader prüfen.
- [ ] Budget, Einheit und Saldenlogik prüfen.
- [ ] Transfermarkt-Einträge, Marktwerte, Fristen und Status prüfen.
- [ ] Spielerprofil, stabile Spieler-ID, Position, Verein, Marktwert und Punkte prüfen.
- [ ] Spieltage, Kalender, Live-/Endpunkte und Historie prüfen.
- [ ] HTML, JSON, XHR/fetch oder SOAP nur passiv identifizieren.
- [ ] Response-Feldnamen ohne personenbezogene Werte dokumentieren.
- [ ] Paging, Sortierung, Lokalisierung und Fehlerstatus dokumentieren.
- [ ] mögliche WSDL nur mit freigegebenem Service-Key und ohne Produktivdaten prüfen.

## E. Mobile-Verifikation

- [ ] offizielle App-Version und Plattform dokumentieren.
- [ ] Testkonto ausschließlich in isoliertem Testgerät/-profil verwenden.
- [ ] App-Netzwerk nur mit freigegebener, passiver Aufzeichnung prüfen.
- [ ] keine Zertifikats-Pinning- oder Bot-Schutz-Umgehung.
- [ ] App-API nur verwenden, wenn offiziell erlaubt und vertraglich zulässig.

## F. Artefakt- und Datenschutzprüfung

- [ ] HAR-Dateien enthalten keine Cookie-Werte.
- [ ] Screenshots enthalten keine Passwörter, Session-IDs, E-Mail-Adressen oder privaten Teams.
- [ ] Logs enthalten keine Request-Bodies oder Secrets.
- [ ] Fixtures enthalten nur synthetische IDs und Werte.
- [ ] Testkonto nach Abschluss Passwort ändern oder deaktivieren.
- [ ] alle lokalen Aufzeichnungen verschlüsselt löschen, sobald die Ergebnisse extrahiert sind.

## G. Freigabeentscheidung

### Implementierung stoppen, wenn

- kanonische URL oder Auth-Flow nicht eindeutig sind;
- Cookie-/CSRF-/Session-Verhalten nicht reproduzierbar ist;
- Zugriffserlaubnis oder Nutzungsbedingungen ungeklärt sind;
- nur durch Scraping oder Bot-Schutz-Umgehung auf Daten zugegriffen werden könnte;
- Response-Schemas instabil oder nur aus privaten Daten ableitbar sind;
- Ownership der Zielcommunity nicht sicher nachgewiesen ist;
- Testkonto, Service-Key oder Netzwerkaufzeichnung nicht sicher verwaltet werden können.

### Phase 3A freigeben, wenn

- alle Stop-Kriterien aus `docs/comunio-research.md` erfüllt sind;
- ein schriftlich freigegebener, stabiler Zugriffspfad vorliegt;
- Datenmodell und Fehlerfälle mit redigierten Aufzeichnungen belegt sind;
- Rate-Limits und ein sicherer Retry-Plan feststehen;
- der Adapter zunächst read-only und mit synthetischen Fixtures implementiert werden kann.

Bis zur Freigabe werden keine produktiven Comunio-URLs, Parser, Endpoints, Fixtures oder Adapter implementiert.
# Phase 3A stop checklist

- [ ] Exact Premier-League community, login, logout, squad, lineup, market, standings, stats and matchday URLs captured from a real test session.
- [ ] Every remote request used by the importer is confirmed `GET`; no write request is present in a browser/network capture.
- [ ] Login fields, CSRF token, Referer/Origin, cookie names/flags, redirect chain and session lifetime documented.
- [ ] Captures cover successful login, invalid credentials, logout, expiry, rate limiting and bot/CAPTCHA behavior.
- [ ] Response samples are redacted and validated against tolerant schemas; no private IDs or credentials enter fixtures, logs or docs.
- [ ] Dedicated test account approved; credentials supplied only through local secret storage/environment variables.
- [ ] Read-only feature flag remains off until all unknowns above are resolved and a reviewer signs off.

The current implementation deliberately stops at this boundary. `UnverifiedComunioSessionProvider` prevents accidental guessed login calls.
