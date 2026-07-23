# Phase 4 – Vereinsidentität

Vereinsprofile sind vollständig lokal und beziehen sich auf den konfigurierten Community-Kontext. Ohne Datensatz liefert die API eine neutrale Identität (`Mein Verein`) und die Anwendung bleibt nutzbar.

## API

- `GET /api/v1/me/club-profile`
- `PUT /api/v1/me/club-profile`
- `POST /api/v1/me/club-profile/reset`
- `POST /api/v1/me/club-profile/media/logo`
- `POST /api/v1/me/club-profile/media/trainer`
- `DELETE /api/v1/me/club-profile/media/:mediaId`
- `GET /api/v1/me/club-profile/media/:mediaId/:variant`

Profil-Updates ändern ausschließlich lokale Tabellen. Medien-Uploads akzeptieren JSON mit `dataBase64` und einem der MIME-Typen `image/png`, `image/jpeg` oder `image/webp`. Die tatsächlichen Magic Bytes, Dateigröße und Bildabmessungen werden serverseitig geprüft. Storage-Keys werden ausschließlich aus zufälligen IDs gebildet; absolute Dateipfade werden nie ausgegeben.

## Datenmodell und Sicherheit

Migration `009_club_profile.sql` legt `club_profiles`, `uploaded_media` und `uploaded_media_variants` an. Die Ownership wird bei jedem Profil- und Medienzugriff über den authentifizierten Benutzer geprüft. Medien werden privat mit kontrolliertem Content-Type ausgeliefert. SVG, externe Uploads, automatische Veröffentlichung und Comunio-Schreibzugriffe sind nicht aktiviert.

Die Vereinsprofilseite `/settings/club` hält Änderungen zunächst im Formular und speichert erst nach ausdrücklicher Bestätigung. Farben werden auf sechsstellige Hex-Werte begrenzt; Texte werden getrimmt, begrenzt und als Text gerendert.

Trainerpräferenzen sind vorbereitet, standardmäßig deaktiviert und beeinflussen keine Analysewerte.
