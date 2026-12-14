# Nexus

Persönliches Cockpit für Schule, Termine, Notizen, Handball und Ziele – als installierbare App (PWA) für Handy, iPad und PC.

- **Offline zuerst:** Alles liegt lokal auf dem Gerät (IndexedDB) und wird über Supabase zwischen Geräten abgeglichen.
- **Vault wie Obsidian:** `[[Wikilinks]]`, `![[Einbettungen]]`, `#tags/verschachtelt`, Callouts, `==markiert==`, Aufgaben, LaTeX, Mermaid, Eigenschaften (Frontmatter), Rückverweise, unverlinkte Erwähnungen, Gliederung, Graph, Tagesnotizen, Vorlagen, Umbenennen mit Link-Anpassung, Import eines Obsidian-Ordners, ZIP-Export.
- **Jarvis:** Assistent auf Basis von Claude (Anthropic). Der API-Schlüssel liegt nur als Secret in Supabase – nie in der App.
- **Mitteilungen:** Web-Push für Erinnerungen, Training, Termine, Geburtstage, Fristen und den Morgen-Überblick.

Persönliche Daten gehören **nicht** in dieses Repository – sie liegen nur im eigenen Supabase-Projekt.

## Entwicklung

```bash
npm install
npm run dev      # lokal starten
npm run build    # Typprüfung + Build nach dist/
```

## Einrichtung (einmalig)

1. **Supabase-Projekt** anlegen (Region Frankfurt).
2. Datenbank: `supabase/migrations/0001_nexus.sql` ausführen.
3. Edge Functions deployen: `jarvis`, `feeds` und `push` (`push` ohne JWT-Prüfung, sie wird per Cron-Schlüssel geschützt).
4. Secret `ANTHROPIC_API_KEY` in Supabase → Edge Functions → Secrets setzen.
5. Cron-Job (pg_cron + pg_net), der jede Minute `functions/v1/push` mit dem Header `x-cron-key` aufruft.
6. GitHub → Settings → Pages → Source: **GitHub Actions**. Unter Actions → Variables `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` eintragen (beide öffentlich, kein Geheimnis).
7. App öffnen, Konto anlegen (das erste Konto wird Besitzer), danach in Supabase die Registrierung abschalten.

## Tastenkürzel

| Kürzel | Aktion |
| --- | --- |
| Strg/⌘ + K oder P | Befehle & Suche |
| Strg/⌘ + O | Notiz öffnen |
| Strg/⌘ + J | Jarvis |
| Strg/⌘ + E | Lesen ↔ Bearbeiten |
| Strg/⌘ + Shift + F | Volltextsuche im Vault |
| Strg/⌘ + Alt + N | Neue Notiz |
| Strg/⌘ + Enter | Aufgabe abhaken (im Editor) |
