# Player Detail Drawer V2

Die Premium-Übersicht verwendet ausschließlich Felder aus `ComunioImportedPlayer`.
Es wurden keine Requests, APIs, Datenbanktabellen oder Provider ergänzt.

## Integrierte vorhandene Felder

- Profil: Spielerbild, Vereinslogo, Name, Verein und Position
- Finanzen: Marktwert und – sofern vorhanden – empfohlener Wert
- Leistung: Gesamtpunkte, Spieltagspunkte, Durchschnitt, letzter Spieltag und
  Live-Punkte
- Abgeleitet aus vorhandenen Werten: Punkte pro Million (nur wenn Punkte und ein
  positiver Marktwert vorhanden sind)
- Status: Comunio-Status, Aufstellung, Ersatzbank, Transfermarkt und Beobachtung
- Zusatzinformation: vorhandene Status- und Matchstatus-Texte

## Nicht vorhanden und deshalb nicht angezeigt

Im bestehenden `ComunioImportedPlayer`-Contract gibt es keine Felder für Alter,
Geburtsdatum, Nationalität oder Rückennummer. Diese Informationen wurden nicht
erfunden und keine neue Datenquelle wurde eingeführt.

## Layout

Die Übersicht ist in Profil, Finanzen, Leistung und Status gegliedert. Der Marktwert
ist als primäre Kennzahl hervorgehoben. Auf kleinen Bildschirmen wird der Drawer
vollbreit und die Statistik bleibt zweispaltig ohne horizontale Seite.

Historie, News, Internetrecherche, KI, Advisor und Quellen sind ausdrücklich nicht
Bestandteil dieser Änderung. Die bestehende Drawer-Struktur bleibt für spätere Tabs
erweiterbar.

## Einheitliche Drawer-Nutzung

Alle geprüften Comunio-Spielerlisten verwenden nun `PlayerDetailTrigger`: Dashboard,
Kader, Transfermarkt, Premium-Aufstellung und Ersatzbank. Direkte
`/players/:id`-Einstiege aus diesen Listen wurden entfernt bzw. auf den zentralen
Drawer umgestellt.

Der Drawer besitzt die einheitliche Tab-Reihenfolge:

1. Spielerdetails
2. Spieleranalyse
3. Historie
4. Berichte

Beim Öffnen ist immer „Spielerdetails“ aktiv. Die drei späteren Bereiche zeigen bei
fehlender sicherer Remote-ID-zu-UUID-Zuordnung einen neutralen Zustand. Dadurch werden
keine fremden Spielerinformationen geladen und es entstehen beim Öffnen keine
Recherche-, KI- oder sonstigen zusätzlichen Requests.
