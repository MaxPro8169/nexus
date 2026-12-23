# Chancen (duale Studien und Minijobs)

Datei: `src/data/chancen.json`. Nur öffentliche Fakten aus den Anzeigen, keine persönlichen Angaben.

- Jede Angabe steht in der Originalanzeige (`u`) oder der zweiten Quelle (`src`). Was dort fehlt, heißt „nicht genannt“.
- `open` / `dl`: Bewerbungsstart und Bewerbungsschluss als Datum. `opent` / `dlt`: Text, wenn kein Datum genannt ist.
- `soft: true`: üblicher Zeitraum, das genaue Datum ist noch nicht bestätigt.
- `req`: Voraussetzungen, `skills`: gewünschte Eigenschaften, `sel`: Auswahlverfahren, `how`: Bewerbungsweg.
- `checked`: Tag der letzten Prüfung an der Quelle, `stand`: letzter Gesamtdurchlauf.
- Gelöschte, besetzte oder unbestätigte Angebote stehen mit Grund in `zu`.
- `id` nie ändern, daran hängt die Merkliste.
