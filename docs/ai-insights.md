# Phase 3E.2 – grounded KI-Zusammenfassung

## Provider und Konfiguration

Der Provider-Port umfasst `NullPlayerInsightProvider`, `StaticTestPlayerInsightProvider` und `OpenAiPlayerInsightProvider`. Standard ist `AI_PROVIDER=null`. Für OpenAI müssen serverseitig konfiguriert werden:

```env
AI_PROVIDER=openai
OPENAI_API_KEY=<Secret-Management, niemals Frontend>
OPENAI_MODEL=gpt-5-mini
AI_TIMEOUT_MS=15000
AI_MAX_ARTICLES=8
AI_CACHE_TTL_HOURS=6
```

Die OpenAI-Anfrage enthält ausschließlich die Spieleridentität, begrenzte lokale Comunio-Werte, lokale Historienwerte sowie maximal acht lokal gespeicherte News-Metadaten/Snippets. Es werden keine Cookies, Authorization-Header, Tokens, Rohpayloads, E-Mail-Adressen, Liga-Mitglieder, fremde Kader oder vollständige Artikeltexte gesendet. Web-Search-Tools werden nicht verwendet.

## Grounding und Validierung

Der Systemprompt verpflichtet das Modell auf die bereitgestellten Fakten, trennt `confirmed`, `reported` und `rumor`, verlangt sichtbare Unsicherheit und verbietet Diagnosen, erfundene Verletzungsdauer, Startelfgarantien und Comunio-Aktionen. Die Ausgabe wird gegen ein striktes JSON-Schema validiert. Bei einer ungültigen Antwort erfolgt höchstens ein Reparaturversuch. Danach wird nur ein kontrollierter Fehlerstatus gespeichert; keine Rohantwort gelangt ins Frontend.

Jede `citedArticleId` muss im Eingabeartikelset existieren. Das Frontend erzeugt externe Links ausschließlich aus den bereits gespeicherten Artikelobjekten, niemals aus Modelltext.

## Cache und Persistenz

Der Input-Fingerprint umfasst lokale Spieler-/Comuniowerte, Historie, Artikelmetadaten, Prompt-Version und Modell. Unveränderter Fingerprint mit gültiger TTL verwendet den vorhandenen Insight ohne neue Modellanfrage. Neue/änderte Artikel, Werte, Prompt- oder Modellversion sowie TTL-Ablauf erlauben einen neuen Lauf. Pro Spieler gilt ein Rate-Limit; parallele gleiche Refreshes werden zusammengeführt.

Migration `006_player_ai_insights.sql` legt `player_ai_insights`, `player_ai_insight_sources`, `player_ai_insight_signals` und `player_ai_refreshes` an. Prompts, Rohantworten und Secrets werden nicht dauerhaft gespeichert.

## API und UI

- `GET /api/v1/me/comunio/ai/players/:playerId`
- `POST /api/v1/me/comunio/ai/players/:playerId/refresh`
- `GET /api/v1/me/comunio/ai/status`

Die Spielerdetailseite zeigt Status, aktuelle Lage, Comunio-Auswirkung, Empfehlung, Stärke, Konfidenz, Evidenzqualität, positive Signale, Risiken, offene Fragen und die verwendeten Quellen. Ohne Provider oder ausreichende Quellen wird nichts erfunden. Das Dashboard startet keine automatische Massenanalyse.
