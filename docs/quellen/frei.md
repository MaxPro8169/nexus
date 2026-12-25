# Ferien und Feiertage in Brandenburg

Datei: `src/data/frei.json`, Schuljahre 2026/27 bis 2029/30 (bis 17.08.2030). Geprüft am 25.12.2026.

- **Ferien** (`ferien`, `variabel`): [Anlage 1 der VV Schulbetrieb](https://bravors.brandenburg.de/sixcms/media.php/66/VV-Schulbetrieb-Anlage-1-2025.pdf), Land Brandenburg. Variable Ferientage gelten, soweit die Schulkonferenz nichts anderes festlegt.
- **Feiertage** (`feiertag`): aus dem Osterdatum berechnet und mit [Nager.Date](https://date.nager.at) (DE-BB) verglichen.
- Die Morgen-Nachricht (`supabase/functions/push`) lädt dieselbe Datei aus diesem Repo.
