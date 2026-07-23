# Sicherheit

## Passwörter und Sitzungen

Passwörter werden mit bcrypt und konfigurierbaren Kosten (`PASSWORD_HASH_ROUNDS`, Standard 12) gespeichert. Unbekannte E-Mail-Adressen durchlaufen einen Dummy-Hash-Vergleich; falsches Passwort und unbekannter Benutzer erhalten denselben Fehler. Login und Registrierung sind rate-limitiert.

Sitzungstoken bestehen aus 32 kryptografisch zufälligen Bytes. Der Browser erhält sie ausschließlich als Cookie mit `HttpOnly`, `SameSite=Lax`, Pfad `/`, konfigurierbarer Laufzeit und `Secure` in Produktion. SQLite enthält nur einen HMAC-SHA-256-Hash mit `SESSION_SECRET`. Erfolgreicher erneuter Login rotiert die Sitzung, Logout löscht sie serverseitig und abgelaufene Einträge werden abgelehnt.

`SESSION_SECRET` muss mindestens 32 Zeichen lang sein. Die bekannte Entwicklungs-Vorgabe wird bei `NODE_ENV=production` abgelehnt.

## CSRF und CORS

Für diese Phase wird SameSite=Lax mit einer exakten `WEB_ORIGIN`-CORS-Freigabe und einer Origin-Prüfung für schreibende Browseranfragen kombiniert. Requests ohne `Origin` bleiben für lokale CLI-/Server-Clients möglich und benötigen weiterhin ein gültiges Cookie. Vor Cross-Origin-Betrieb oder `SameSite=None` ist ein zusätzliches CSRF-Token erforderlich. Die App speichert weder Sitzungstoken noch Passwörter oder Comunio-Secrets im Browserspeicher.

## Externe Konten

Comunio-Secrets werden mit AES-256-GCM, zufälligem 12-Byte-IV und Authentifizierungs-Tag verschlüsselt. Der Base64-Schlüssel aus `EXTERNAL_ACCOUNT_ENCRYPTION_KEY` muss 32 Byte ergeben.

```text
v1.<key-version>.<iv-base64url>.<tag-base64url>.<ciphertext-base64url>
```

APIs liefern nur Metadaten; Klartext, Ciphertext, IV und Tag verlassen den Server nicht. Für eine spätere Rotation wird anhand `encryption_key_version` mit dem alten Schlüssel entschlüsselt, mit dem neuen Schlüssel neu verschlüsselt und transaktional ersetzt. Alte Schlüssel dürfen erst nach geprüfter Umschlüsselung entfernt werden.

## Verbleibende Risiken

- HTTPS, Reverse Proxy und UGREEN-Härtung fehlen.
- Kontosperre, E-Mail-Bestätigung, Passwort-Reset, MFA und Rollenverwaltung fehlen.
- Abgelaufene Sitzungen werden beim Zugriff, noch nicht per Wartungsjob bereinigt.
- Key-Ring, Secret-Manager, Backup/Restore und Audit-Logging fehlen.
- Der Comunio-Adapter ist deaktiviert; echte Endpunkte sind nicht verifiziert.
