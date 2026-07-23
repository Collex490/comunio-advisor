# Phase 4.1 – Trikots und öffentliches Vereinsprofil

Phase 4.1 ergänzt Heim- und Auswärtstrikot-Medientypen (`home_kit`, `away_kit`) sowie eine vollständig opt-in geschützte öffentliche Route `/clubs/:slug`.

Öffentliche API:

- `GET /api/v1/public/clubs/:slug`
- `GET /api/v1/public/clubs/:slug/media/:type/:variant`

Nicht veröffentlichte oder unbekannte Slugs liefern denselben kontrollierten 404-Zustand. Antworten enthalten keine lokalen IDs, Storage-Keys, Sessiondaten, Budgets, Transferziele, Scores, News, KI-Daten oder privaten Historien. Öffentliche Antworten setzen `X-Robots-Tag: noindex, nofollow`.

Die Migration heißt wegen der bereits vorhandenen Migration `010_club_records.sql` `011_public_club_profile_and_kits.sql`; ein Reset ist nicht erforderlich. Slugs werden normalisiert und gegen reservierte Begriffe geprüft. Alle Veröffentlichungsflags sind standardmäßig deaktiviert.

Die aktuelle lokale Uploadarchitektur validiert Magic Bytes, MIME, Größe und Dimensionen. Sie erzeugt noch keine echte Bildneuberechnung für `thumbnail`, `card`, `detail` oder `original_normalized`; deshalb werden keine nicht vorhandenen Varianten vorgetäuscht. SVG bleibt deaktiviert.

Kapitän und Vizekapitän sind als lokale Profilfelder vorbereitet. Comunio wird dabei nicht verändert. Rekorde stammen ausschließlich aus lokalen Snapshots und werden öffentlich nur nach aktivierter Hall-of-Fame-Freigabe ausgegeben.
