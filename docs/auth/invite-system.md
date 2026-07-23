# Invite-System und Adminbereich

Stand: 2026-07-23

## Ziel

Die freie Registrierung ist für den Produktbetrieb geschlossen. Neue normale Benutzer entstehen ausschließlich über zeitlich begrenzte Einladungslinks, die ein Administrator erzeugt.

## Bestehende Auth-Basis

- Benutzer stehen in `users`.
- Rollen existieren bereits als `admin` und `user`.
- Passwörter werden mit bcrypt gehasht.
- Sessions liegen serverseitig in `sessions`; der Browser erhält nur ein HttpOnly-Cookie.
- Cookies sind in Produktion `Secure` und `SameSite=Lax`.
- Schreibende Browser-Requests werden per Origin-Prüfung geschützt.
- Login und Registrierung sind rate-limitiert.

## Datenmodell

Migration `015_invite_system.sql` ergänzt `user_invites`:

- `id`
- `token_hash`
- `email`
- `display_name`
- `expires_at`
- `created_at`
- `created_by`
- `used_at`
- `used_by`
- `revoked_at`
- `revoked_by`

Der Klartext-Token wird niemals gespeichert.

## Rollenmodell

- `superadmin`: darf Benutzer, Einladungen und Rollen verwalten.
- `admin`: darf Benutzer und Einladungen verwalten, aber keine Rollen ändern.
- `user`: normaler Advisor-Benutzer.

Adminrechte werden ausschließlich serverseitig anhand der Session geprüft. Normale Benutzer können ihre Rolle nicht per API setzen.

Der erste Superadmin wird über den bestehenden Seed-/Bootstrap-Mechanismus angelegt. Migration `016_superadmin_password_reset.sql` hebt auf bestehenden Installationen den ersten vorhandenen Admin auf `superadmin`, falls noch kein Superadmin existiert. Für Produktion muss dieser Bootstrap kontrolliert ausgeführt werden; freie Registrierung ist dort per `OPEN_REGISTRATION_ENABLED=false` deaktiviert.

## Invite-Ablauf

1. Administrator erzeugt Einladung.
2. Server erzeugt 32 zufällige Bytes und gibt daraus einen Base64url-Token einmalig zurück.
3. Server speichert nur `sha256(token)`.
4. Benutzer öffnet `/invite/:token`.
5. Frontend validiert den Token über die API.
6. Benutzer setzt Anzeigename, E-Mail und Passwort.
7. Server prüft Tokenstatus, Benutzerlimit und Passwortregeln.
8. Benutzerkonto und Team werden erstellt.
9. Einladung wird mit `used_at` und `used_by` entwertet.
10. Der neue Benutzer wird angemeldet.

## Benutzerlimit

Es sind maximal drei aktive normale Benutzer erlaubt. Administratoren zählen nicht gegen dieses Limit.

Wenn das Limit erreicht ist:

- Admin kann keine weitere Einladung erzeugen.
- Invite-Registrierung bricht mit `USER_LIMIT_REACHED` ab.

## API

Öffentlich:

- `GET /api/v1/auth/invites/:token`
- `POST /api/v1/auth/invites/register`

Geschützt, nur Admin:

- `GET /api/v1/admin/users`
- `POST /api/v1/admin/users/:userId/deactivate`
- `POST /api/v1/admin/users/:userId/activate`
- `POST /api/v1/admin/users/:userId/reset-password`
- `POST /api/v1/admin/users/:userId/end-sessions`
- `GET /api/v1/admin/invites`
- `POST /api/v1/admin/invites`
- `POST /api/v1/admin/invites/:inviteId/revoke`
- `GET /api/v1/admin/system`

Geschützt, nur Superadmin:

- `POST /api/v1/admin/users/:userId/role`

Geschützt, angemeldeter Benutzer:

- `POST /api/v1/auth/change-password`

Freie Registrierung:

- `POST /api/v1/auth/register` bleibt für Entwicklung konfigurierbar, ist in Produktion aber über `OPEN_REGISTRATION_ENABLED=false` abzuschalten.

## Frontend

Neue Seiten:

- `/invite/:token`
- `/admin`
- `/admin/users`
- `/admin/invites`
- `/admin/system`

`/register` zeigt keine freie Kontoanlage mehr, sondern erklärt, dass ein Einladungslink nötig ist.

## Sicherheit

- mindestens 32 Byte Token-Entropie
- nur Token-Hash in der Datenbank
- einmalige Verwendung
- Ablaufdatum
- Widerruf
- Adminschutz serverseitig
- Benutzerlimit serverseitig
- keine Passwörter, Comunio-Daten oder Klartext-Tokens in Links außer dem notwendigen Einmal-Token
- Einladungslisten enthalten den Klartext-Token nicht
- Admin kann normale Benutzer deaktivieren/reaktivieren, aber keine Benutzer löschen
- Admin kann bestehende Sessions eines anderen Benutzers beenden
- Passwortreset nimmt ein neues temporäres Passwort entgegen, speichert nur den Hash, beendet bestehende Sessions und setzt `mustChangePassword`
- Nach Login mit temporärem Passwort muss der Benutzer ein neues Passwort setzen
- Superadmin-Rolle ist geschützt; nur Superadmins dürfen Rollen ändern
- Die eigene letzte Superadmin-Rolle kann nicht über die Admin-API entfernt werden

## Offene Punkte

- Passwort-Reset ist weiterhin nicht implementiert.
- E-Mail-Versand für Einladungen ist nicht implementiert; der Admin kopiert den Einmal-Link manuell.
- Ein dedizierter produktiver Admin-Bootstrap ohne Seed-Daten ist sinnvoll für die nächste Härtung.
- Der Backup-Status im Admin-Systembereich ist vorerst ein Platzhalter, bis der Produktionsserver tatsächliche Backup-Metadaten bereitstellt.
