// Jarvis ohne KI: versteht typische deutsche Sätze direkt auf dem Gerät – kostenlos, offline, ohne Konto.
// Nutzt dieselben Werkzeuge wie der KI-Jarvis (jarvisTools), damit alles gleich geprüft und gespeichert wird.
import { runTool } from './jarvisTools';
import { db } from './db';
import { group, bdays, deadlines, games, abi, freeNext } from './data';
import { today, addDays, pD, dkey, WD, fmtD, pad } from './util';
import type { Task, Meal } from './types';
import { put } from './db';
import { uid, nowHM } from './util';

export interface LocalAnswer { text: string; tools: string[] }

const WDAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
const WORDNUM: Record<string, number> = { ein: 1, eine: 1, einer: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, zwanzig: 20, dreißig: 30 };
const num = (s: string) => (/^\d+$/.test(s) ? +s : WORDNUM[s] ?? NaN);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const hm = (h: number, m: number) => pad(h) + ':' + pad(m);
const dayLabel = (d: string) => (d === today() ? 'heute' : d === addDays(today(), 1) ? 'morgen' : WD[pD(d).getDay()] + ', ' + fmtD(d));

export interface When { date?: string; time?: string; rest: string; relative?: boolean }

/** Zieht Datum und Uhrzeit aus einem Satz („morgen um halb 8“, „am Freitag“, „in 20 Minuten“, „am 3.5. um 18 Uhr“) */
export function parseWhen(input: string, now = new Date()): When {
  let s = ' ' + input + ' ';
  let date: string | undefined, time: string | undefined, relative = false;
  const cut = (re: RegExp) => { s = s.replace(re, ' '); };
  const t0 = dkey(now);

  // relativ: in 20 Minuten / in einer Stunde / in einer halben Stunde / in 3 Tagen
  let m = s.match(/\sin (einer )?halben stunde\s/);
  if (m) { const d = new Date(now.getTime() + 30 * 60_000); date = dkey(d); time = hm(d.getHours(), d.getMinutes()); relative = true; cut(/\sin (einer )?halben stunde\s/); }
  m = s.match(/\sin (\d+|\p{L}+) (minute|minuten|min|stunde|stunden|std|tag|tagen|woche|wochen)\s/u);
  if (m && !Number.isNaN(num(m[1]))) {
    const n = num(m[1]), u = m[2];
    if (/^min/.test(u)) { const d = new Date(now.getTime() + n * 60_000); date = dkey(d); time = hm(d.getHours(), d.getMinutes()); relative = true; }
    else if (/^st/.test(u)) { const d = new Date(now.getTime() + n * 3_600_000); date = dkey(d); time = hm(d.getHours(), d.getMinutes()); relative = true; }
    else if (/^tag/.test(u)) date = addDays(t0, n);
    else date = addDays(t0, 7 * n);
    cut(new RegExp('\\s' + m[0].trim() + '\\s'));
  }
  // Tage
  if (!date) {
    if (/\sübermorgen\s/.test(s)) { date = addDays(t0, 2); cut(/\sübermorgen\s/); }
    else if (/\smorgen\s/.test(s)) { date = addDays(t0, 1); if (/\smorgen ?früh\s/.test(s) && !/\sum\s/.test(s)) time = '07:00'; cut(/\smorgen( ?früh)?\s/); }
    else if (/\sheute\s/.test(s)) { date = t0; cut(/\sheute\s/); }
  }
  if (!date) {
    m = s.match(/\s(?:am |bis |nächsten |kommenden |diesen )*(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)s?\s/);
    if (m) { const w = WDAYS.indexOf(m[1]); let diff = (w - now.getDay() + 7) % 7; if (diff === 0) diff = 7; date = addDays(t0, diff); cut(new RegExp('\\s' + m[0].trim() + '\\s')); }
  }
  if (!date) {
    m = s.match(/\s(?:am |bis |zum )?(\d{1,2})\.(\d{1,2})\.?(\d{2,4})?\s/);
    if (m) {
      const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : now.getFullYear();
      let d = new Date(y, +m[2] - 1, +m[1]);
      if (!m[3] && dkey(d) < t0) d = new Date(y + 1, +m[2] - 1, +m[1]);
      if (+m[2] >= 1 && +m[2] <= 12 && d.getDate() === +m[1]) { date = dkey(d); cut(new RegExp('\\s' + m[0].trim().replace(/\./g, '\\.') + '\\s')); }
    }
  }
  // Uhrzeit (falls nicht schon relativ gesetzt)
  if (!relative) {
    let h: number | undefined, mi = 0;
    if ((m = s.match(/\s(?:um )?halb (\d{1,2}|\p{L}+)(?: uhr)?\s/u)) && !Number.isNaN(num(m[1]))) { h = num(m[1]) - 1; mi = 30; }
    else if ((m = s.match(/\s(?:um )?viertel nach (\d{1,2}|\p{L}+)(?: uhr)?\s/u)) && !Number.isNaN(num(m[1]))) { h = num(m[1]); mi = 15; }
    else if ((m = s.match(/\s(?:um )?viertel vor (\d{1,2}|\p{L}+)(?: uhr)?\s/u)) && !Number.isNaN(num(m[1]))) { h = num(m[1]) - 1; mi = 45; }
    else if ((m = s.match(/\s(?:um |gegen |ab )?(\d{1,2})[:.](\d{2})(?: uhr)?\s/))) { h = +m[1]; mi = +m[2]; }
    else if ((m = s.match(/\s(?:um |gegen |ab )(\d{1,2}|\p{L}+)(?: uhr)?\s/u)) && !Number.isNaN(num(m[1]))) { h = num(m[1]); }
    else if ((m = s.match(/\s(\d{1,2}) uhr\s/))) { h = +m[1]; }
    if (h !== undefined && m) {
      cut(new RegExp('\\s' + m[0].trim().replace(/\./g, '\\.') + '\\s'));
      const pm = /\s(abends|nachmittags|am abend|am nachmittag|heute abend)\s/.test(s);
      const am = /\s(morgens|früh|vormittags|am morgen)\s/.test(s);
      cut(/\s(abends|nachmittags|am abend|am nachmittag|morgens|früh|vormittags|am morgen|mittags)\s/);
      if (pm && h < 12) h += 12;
      // „um 7“ ohne Angabe: wenn 7 Uhr heute schon vorbei ist, aber 19 Uhr noch kommt → 19 Uhr
      if (!pm && !am && h < 12 && (date || t0) === t0) { const cand = new Date(now); cand.setHours(h, mi, 0, 0); if (cand <= now) h += 12; }
      if (h >= 0 && h < 24 && mi < 60) time = hm(h, mi);
    } else if (/\s(heute abend|abends)\s/.test(s)) { time = time || '19:00'; cut(/\s(heute abend|abends)\s/); }
  }
  if (time && !date) { date = t0; const c = new Date(now); const [hh, mm] = time.split(':').map(Number); c.setHours(hh, mm, 0, 0); if (c <= now) date = addDays(t0, 1); }
  return { date, time, relative, rest: s.replace(/\s+/g, ' ').trim() };
}

const clean = (s: string) => s.replace(/^[,:\s-]+|[,:\s-]+$/g, '').replace(/\s+/g, ' ').trim();
const stripLead = (s: string, re: RegExp) => clean(s.replace(re, ''));

const HELP = `Ich bin der **kostenlose Jarvis** – ich laufe direkt auf deinem Gerät, ohne KI und ohne Kosten. Das kann ich:

- **Erinnern:** „Erinnere mich morgen um 7 an die Sportsachen“, „… in 20 Minuten an den Ofen“
- **Aufgaben:** „Neue Aufgabe Bio-Referat bis Freitag“, „Was muss ich noch machen?“, „Erledigt: Bio-Referat“
- **Termine:** „Termin Zahnarzt am 12.1. um 15:30“
- **Überblick:** „Was steht heute an?“, „Was ist morgen?“, „Was steht diese Woche an?“
- **Schule:** „Stundenplan morgen“, „Wann sind die Abi-Prüfungen?“, „Frag mich ab“
- **Handball:** „Wann ist das nächste Spiel?“, „Wann ist Training?“
- **Essen:** „Ich habe 3 Eier mit Toast gegessen“ (rechnet Kalorien und Eiweiß aus und trägt es ein)
- **Notizen:** „Notiz: Idee für Training …“ (landet in der Tagesnotiz), „Neue Notiz Kurvendiskussion“, „Suche Ableitung“
- **Sonst:** „Geburtstage“, „Fristen“, „Öffne Kalender“, „Öffne Gym“, „Öffne Schlaf“

Für freie Fragen und Websuche gibt es den KI-Modus (Claude) in den Einstellungen – der braucht aber einen kostenpflichtigen API-Schlüssel.`;

const VIEW_WORDS: [RegExp, string][] = [
  [/gym|fitness|krafttraining|trainingsplan/, 'gym'], [/ernährung|essen|kalorien/, 'ernaehrung'], [/schlaf/, 'schlaf'], [/briefing/, 'briefing'],
  [/cockpit|start|übersicht/, 'cockpit'], [/kalender/, 'kalender'], [/aufgaben|todo/, 'aufgaben'], [/vault|notizen/, 'vault'], [/schule|stundenplan|abi/, 'schule'],
  [/handball|training/, 'handball'], [/ziele|plan/, 'ziele'], [/bewerbung/, 'bewerbungen'], [/chancen|studium|jobs?/, 'chancen'], [/nachrichten|news/, 'news'], [/einstellung/, 'system'],
];

async function overview(from: string, days: number): Promise<string> {
  const r = await runTool('get_overview', { from, days }) as { tage: { datum: string; schule: { von: string; bis: string; faecher: string[] } | null; schulfrei?: string; termine: { zeit: string; bis?: string; was: string; ort?: string }[]; aufgaben_faellig: { title: string }[] }[]; ueberfaellig: { title: string }[]; naechste_fristen: { d: string; t: string }[] };
  const out: string[] = [];
  for (const t of r.tage) {
    const lines: string[] = [];
    if (t.schulfrei) lines.push(`- 🏖️ **Schulfrei:** ${t.schulfrei}`);
    if (t.schule) lines.push(`- 🏫 **Schule** ${t.schule.von}–${t.schule.bis}: ${t.schule.faecher.join(', ')}`);
    for (const a of t.termine) lines.push(`- **${a.zeit}${a.bis ? '–' + a.bis : ''}** ${a.was}${a.ort ? ' · ' + a.ort : ''}`);
    for (const a of t.aufgaben_faellig) lines.push(`- ☐ ${a.title}`);
    out.push(`### ${cap(dayLabel(t.datum))}\n` + (lines.length ? lines.join('\n') : '- Nichts eingetragen 🎉'));
  }
  if (r.ueberfaellig.length) out.push(`**Überfällig:** ${r.ueberfaellig.slice(0, 6).map(x => x.title).join(', ')}`);
  return out.join('\n\n');
}

/** Offene Rückfrage („Wann soll ich dich erinnern?“) – die nächste Antwort mit Zeitangabe ergänzt sie */
let pending: { kind: 'rem'; text: string; at: number } | null = null;

/** Beantwortet eine Nachricht lokal. */
export async function localAnswer(q: string): Promise<LocalAnswer> {
  let raw = q.trim();
  let urgent = false;
  if (/^(wichtig|dringend)[:!,\s]+/i.test(raw)) { urgent = true; raw = raw.replace(/^(wichtig|dringend)[:!,\s]+/i, ''); }
  const s = raw.toLowerCase().replace(/^(hey |hallo |ok |okay )?jarvis[,!:]?\s*/, '').replace(/\bbitte\b/g, '').replace(/[?!]+$/g, '').replace(/\s+/g, ' ').trim();
  const orig = raw.replace(/^(hey |hallo |ok |okay )?jarvis[,!:]?\s*/i, '').replace(/\bbitte\b/gi, '').replace(/[?!]+$/g, '').replace(/\s+/g, ' ').trim();
  const d = group(await db.items.toArray());
  const tools: string[] = [];
  const tool = async (n: string, x: Record<string, unknown>) => { tools.push(n); return runTool(n, x); };
  /** Originaltext (Groß/klein) für den Teil hinter einem erkannten Anfang */
  const origAfter = (lower: string) => { const i = s.indexOf(lower); return i >= 0 ? orig.slice(i, i + lower.length) : lower; };

  try {
    // Antwort auf eine Rückfrage
    if (pending && Date.now() - pending.at < 10 * 60_000) {
      const w = parseWhen(s);
      if ((w.date || w.time) && w.rest.split(' ').filter(Boolean).length <= 2) {
        const p = pending; pending = null;
        const time = w.time || (w.date === today() ? undefined : '09:00');
        if (!w.date || !time) { pending = p; return { text: 'Um wie viel Uhr? Zum Beispiel „um 18 Uhr“.', tools }; }
        await tool('add_reminder', { date: w.date, time, text: p.text });
        return { text: `⏰ Erinnerung gestellt: **${p.text}** – ${dayLabel(w.date)} um **${time} Uhr**.`, tools };
      }
    }
    pending = null;
    if (!s || /^(hilfe|help|was kannst du|wie funktionierst du|befehle)/.test(s)) return { text: HELP, tools };
    if (/^(danke|dankeschön|super|cool|top|nice)\b/.test(s)) return { text: 'Gern! 👍', tools };
    if (/^(hallo|hi|hey|moin|servus|guten (morgen|tag|abend))\b/.test(s)) return { text: 'Hallo! Frag mich zum Beispiel „Was steht heute an?“ – oder tippe „Hilfe“.', tools };

    // Erinnerung
    if (/^(erinner(e|n)? mich|erinnerung|weck mich)/.test(s)) {
      const body = s.replace(/^(erinner(e|n)? mich|erinnerung|weck mich)( mal)?/, '');
      const w = parseWhen(body);
      let text = stripLead(w.rest, /^(an|daran,?( dass)?|dass|zu|ans|ans?)\s+/);
      if (!text) text = 'Erinnerung';
      // Groß/Kleinschreibung aus dem Original übernehmen, wo möglich
      const io = orig.toLowerCase().lastIndexOf(text); if (io >= 0) text = orig.slice(io, io + text.length);
      if (!w.date) { pending = { kind: 'rem', text, at: Date.now() }; return { text: `Wann soll ich dich an „${text}“ erinnern? Sag zum Beispiel „morgen um 7“ oder „in 30 Minuten“.`, tools }; }
      const time = w.time || (w.date === today() ? undefined : '09:00');
      if (!time) { pending = { kind: 'rem', text, at: Date.now() }; return { text: `Um wie viel Uhr heute? Zum Beispiel „um 18 Uhr“.`, tools }; }
      await tool('add_reminder', { date: w.date, time, text });
      return { text: `⏰ Erinnerung gestellt: **${text}** – ${dayLabel(w.date)} um **${time} Uhr**.\n\nDie Mitteilung kommt aufs Handy, wenn Mitteilungen in den Einstellungen aktiviert sind (dafür brauchst du ein Konto).`, tools };
    }

    // Aufgabe erledigt
    let m = s.match(/^(?:erledigt|fertig|abhaken|hake ab|hab(?:e)? ich (?:gemacht|erledigt))[:\s]+(.+)$/) || s.match(/^(?!was )(.+?) (?:ist )?(?:erledigt|fertig)$/);
    if (m) {
      const what = m[1].replace(/^(die aufgabe|aufgabe)\s+/, '').trim();
      const open = d.task.filter(t => !t.done);
      const hit = open.find(t => t.title.toLowerCase() === what) || open.find(t => t.title.toLowerCase().includes(what)) || open.find(t => what.includes(t.title.toLowerCase()));
      if (!hit) return { text: `Ich finde keine offene Aufgabe zu „${what}“.`, tools };
      await tool('update_task', { id: hit.id, done: true });
      return { text: `✅ Abgehakt: **${hit.title}**`, tools };
    }

    // Neue Aufgabe
    if (/^(neue aufgabe|aufgabe|todo|to-do|to do|ich muss|ich sollte|merk dir|notier dir)\b/.test(s)) {
      const w = parseWhen(s.replace(/^(neue aufgabe|aufgabe|todo|to-do|to do|ich muss|ich sollte|merk dir|notier dir)[:\s]*/, ''));
      let title = stripLead(w.rest.replace(/\s(bis|zum|für)\s*$/, ''), /^(dass ich|noch|:)\s*/).replace(/\s(bis|zum)$/, '').replace(/^(noch )?(den|die|das|dem|der|meine[nm]?|mein) /, '');
      const io = orig.toLowerCase().indexOf(title); if (io >= 0 && title) title = orig.slice(io, io + title.length);
      if (!title) return { text: 'Wie heißt die Aufgabe? Zum Beispiel „Neue Aufgabe Bio-Referat bis Freitag“.', tools };
      const area = /schule|abi|klausur|referat|hausaufgabe|lernen|test|mathe|physik|deutsch|englisch|bio|chemie|geschichte/i.test(title) ? 'Schule' : /handball|training|spiel|trikot/i.test(title) ? 'Handball' : /bewerbung|praktikum|job|studium|lebenslauf/i.test(title) ? 'Karriere' : 'Privat';
      await tool('add_task', { title: cap(title), due: w.date, area, prio: urgent || /wichtig|dringend/.test(s) ? 'hoch' : 'normal' });
      return { text: `☑️ Aufgabe eingetragen: **${cap(title)}**${w.date ? ' – fällig ' + dayLabel(w.date) : ''} · Bereich ${area}`, tools };
    }

    // Termin
    if (/^(neuer termin|termin|trag (einen )?termin ein)\b/.test(s)) {
      const w = parseWhen(s.replace(/^(neuer termin|termin|trag (einen )?termin ein)[:\s]*/, ''));
      let place = '';
      let rest = w.rest;
      const pm = rest.match(/\s(?:in|im|bei|beim) (.+)$/);
      if (pm && w.date) { place = pm[1]; rest = rest.slice(0, pm.index); }
      let title = clean(rest);
      const io = orig.toLowerCase().indexOf(title); if (io >= 0 && title) title = orig.slice(io, io + title.length);
      const po = orig.toLowerCase().indexOf(place); if (po >= 0 && place) place = orig.slice(po, po + place.length);
      if (!w.date || !title) return { text: 'Sag mir Titel und Tag, zum Beispiel „Termin Zahnarzt am 12.1. um 15:30“.', tools };
      await tool('add_event', { title: cap(title), date: w.date, time: w.time, place });
      return { text: `📅 Termin eingetragen: **${cap(title)}** – ${dayLabel(w.date)}${w.time ? ' um ' + w.time + ' Uhr' : ''}${place ? ' · ' + place : ''}`, tools };
    }

    // Notizen
    if (/^(tagesnotiz|heutige notiz|öffne (die )?tagesnotiz)/.test(s)) {
      await tool('open_view', { view: 'vault' }); const r = await tool('daily_note', {}) as { titel: string };
      await tool('open_view', { view: 'vault', note: r.titel });
      return { text: `📓 Tagesnotiz [[${r.titel}]] geöffnet.`, tools };
    }
    if ((m = s.match(/^(neue notiz|leg (eine )?notiz an|erstelle (eine )?notiz)[:\s]+(.+)$/))) {
      const title = origAfter(m[4]);
      await tool('write_note', { title: cap(title), body: '', mode: 'create' }).catch(async () => tool('write_note', { title: cap(title), body: ' ', mode: 'create' }));
      await tool('open_view', { view: 'vault', note: cap(title) });
      return { text: `📝 Notiz [[${cap(title)}]] angelegt und geöffnet.`, tools };
    }
    if ((m = s.match(/^(notiz|notier|schreib (das )?auf|idee)[:\s]+(.+)$/))) {
      const txt = origAfter(m[3]);
      const n = new Date();
      await tool('daily_note', { append: `- ${hm(n.getHours(), n.getMinutes())} ${txt}` });
      return { text: `📝 In die Tagesnotiz geschrieben: „${txt}“`, tools };
    }
    if ((m = s.match(/^(such(e)?|finde?|wo steht)( in (den |meinen )?notizen)?( nach)?[:\s]+(.+)$/))) {
      const term = m[6];
      const r = await tool('search_notes', { query: term }) as { titel: string; ausschnitt?: string }[];
      if (!r.length) return { text: `Keine Notiz zu „${term}“ gefunden.`, tools };
      return { text: `🔎 **${r.length} Treffer** für „${term}“:\n\n` + r.slice(0, 8).map(h => `- [[${h.titel}]]${h.ausschnitt ? ' – ' + h.ausschnitt.replace(/\n/g, ' ') : ''}`).join('\n'), tools };
    }

    // Essen eintragen: „ich habe 3 Eier mit Toast gegessen“, „gegessen: Döner“
    if ((m = s.match(/^(?:ich )?(?:hab(?:e)?|hatte) (?:gerade |eben |heute )?(.+?) (?:gegessen|getrunken|gefrühstückt)$/) || s.match(/^(?:gegessen|essen eintragen|trag (?:mein )?essen ein)[:\s]+(.+)$/))) {
      const { loadFoods, parseMeal, sum, mealTypeAt } = await import('./food');
      const fdb = await loadFoods();
      const r = parseMeal(fdb, m[1]);
      if (r.items.length) {
        const t = nowHM();
        const meal: Meal = { id: uid('meal'), k: 'meal', date: today(), time: t, type: mealTypeAt(t), text: m[1], items: r.items.map(({ q: _q, ...l }) => l) };
        await put(meal); tools.push('add_meal');
        const x = sum(meal.items);
        return { text: `🍽️ Eingetragen: **${x.kcal} kcal**, ${Math.round(x.p)} g Eiweiß, ${Math.round(x.c)} g Kohlenhydrate, ${Math.round(x.f)} g Fett\n\n${meal.items.map(i => `- ${i.n}: ${i.g} g · ${i.kcal} kcal`).join('\n')}${r.unknown.length ? `\n\nNicht erkannt: ${r.unknown.join(', ')}` : ''}\n\nÄndern kannst du das unter Ernährung.`, tools };
      }
    }

    // Öffnen
    if ((m = s.match(/^(öffne|geh (zu|zum|zur|in)|zeig( mir)?|wechsel (zu|zum|zur))\s+(den |die |das |meine |meinen )?(.+)$/)) && !/stundenplan|aufgaben (für|von)|was/.test(s)) {
      const v = VIEW_WORDS.find(([re]) => re.test(m![6]));
      if (v) { await tool('open_view', { view: v[1] }); return { text: `Geöffnet: **${v[1] === 'system' ? 'Einstellungen' : cap(v[1])}**`, tools }; }
    }

    // Ferien und Feiertage
    if (/ferien|feiertag|schulfrei/.test(s)) {
      const l = freeNext(today()).filter(f => !/feiertag/.test(s) || /ferien|schulfrei/.test(s) || f.art === 'feiertag').slice(0, 6);
      return { text: l.length ? '🏖️ **Nächste schulfreie Zeiten in Brandenburg**\n\n' + l.map(f => `- **${f.n}:** ${fmtD(f.von)}${f.bis > f.von ? ' bis ' + fmtD(f.bis) : ''}`).join('\n') : 'Es sind keine weiteren Ferien oder Feiertage hinterlegt.', tools };
    }

    // Stundenplan
    if (/stundenplan|unterricht|welche (fächer|stunden)|wann (hab|habe) ich schule|schule (heute|morgen)|hab(e)? ich (heute|morgen)? ?schule/.test(s)) {
      if (/woche/.test(s)) {
        const r = await tool('get_timetable', { week: true }) as { woche: string; bloecke: { block: number; zeit: string; mo?: string; di?: string; mi?: string; do?: string; fr?: string }[] };
        return { text: `**Stundenplan (${r.woche}-Woche)**\n\n| Block | Mo | Di | Mi | Do | Fr |\n|---|---|---|---|---|---|\n` + r.bloecke.map(b => `| ${b.block} · ${b.zeit} | ${b.mo || ''} | ${b.di || ''} | ${b.mi || ''} | ${b.do || ''} | ${b.fr || ''} |`).join('\n'), tools };
      }
      const w = parseWhen(s);
      const day = w.date || today();
      const r = await tool('get_timetable', { date: day }) as { woche?: string; stunden?: { block: number; von: string; bis: string; fach: string; raum?: string }[]; hinweis?: string };
      if (!r.stunden?.length) return { text: `${cap(dayLabel(day))} ist keine Schule eingetragen${r.hinweis ? ' (' + r.hinweis + ')' : ''}.`, tools };
      return { text: `🏫 **Schule ${dayLabel(day)}** (${r.woche}-Woche)\n\n` + r.stunden.map(x => `- **${x.von}–${x.bis}** ${x.fach}${x.raum ? ' · ' + x.raum : ''}`).join('\n'), tools };
    }

    // Abfrage / Abi
    if (/frag mich|abfragen|quiz|lernfrage/.test(s)) {
      const subs = abi(d);
      const ok = d.settings.abi || {};
      const fm = s.match(/(mathe|physik|deutsch|pb|politik|englisch|bio|geschichte|chemie|informatik)/);
      const fach = fm ? (fm[1] === 'pb' ? 'politi' : fm[1]) : '';
      const pool = subs.flatMap(a => a.topics.map((t, i) => ({ a, t, i }))).filter(x => !ok[x.a.id + x.i] && (!fach || new RegExp(fach, 'i').test(x.a.n)));
      if (!pool.length) return { text: subs.length ? 'Du hast alle Themen als „kann ich“ markiert – stark! 💪' : 'Es sind noch keine Abi-Fächer eingetragen (Bereich Schule).', tools };
      const x = pool[Math.floor(Math.random() * pool.length)];
      tools.push('get_school');
      return { text: `🎓 **${x.a.n} – ${x.t[0]}**\n\nErkläre in eigenen Worten: **${x.t[1]}**\n\nTipp: Sag es laut oder schreib 3–5 Sätze. Wenn du es kannst, hake das Thema unter **Schule** ab. Für ein neues Thema: „Frag mich ab“.`, tools };
    }
    if (/abi|prüfung/.test(s)) {
      const subs = abi(d);
      tools.push('get_school');
      if (!subs.length) return { text: 'Es sind noch keine Abi-Fächer eingetragen.', tools };
      return { text: '🎓 **Abi-Prüfungen**\n\n' + subs.map(a => `- **${a.n}** (${a.k}) – ${fmtD(a.d)}, noch ${Math.max(0, Math.round((pD(a.d).getTime() - pD(today()).getTime()) / 864e5))} Tage`).join('\n'), tools };
    }

    // Handball
    if (/spiel|handball|training|trainier/.test(s)) {
      tools.push('get_handball');
      const out: string[] = [];
      if (!/training|trainier/.test(s) || /spiel/.test(s)) {
        const g = games(d).slice(0, /nächste[sn]? spiel/.test(s) ? 1 : 4);
        out.push(g.length ? '🤾 **Nächste Spiele**\n\n' + g.map(x => `- **${dayLabel(x.d)} ${x.h}** ${x.home} – ${x.away}`).join('\n') : 'Keine Spiele eingetragen.');
      }
      if (/training|trainier/.test(s) || !/spiel/.test(s)) {
        const tr = [...d.training].sort((a, b) => a.wd - b.wd || a.from.localeCompare(b.from));
        out.push(tr.length ? '🏋️ **Training**\n\n' + tr.map(t => `- **${['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][t.wd]} ${t.from}–${t.to}** ${t.t}${t.where ? ' · ' + t.where : ''}`).join('\n') : 'Keine Trainingszeiten eingetragen.');
      }
      return { text: out.join('\n\n'), tools };
    }

    // Geburtstage, Fristen
    if (/geburtstag/.test(s)) {
      const b = bdays(d).slice(0, 6);
      return { text: b.length ? '🎂 **Nächste Geburtstage**\n\n' + b.map(x => `- **${x.name}** – ${x.in === 0 ? 'heute!' : x.in === 1 ? 'morgen' : 'in ' + x.in + ' Tagen (' + fmtD(x.next) + ')'}${x.age ? ' · wird ' + x.age : ''}`).join('\n') : 'Noch keine Geburtstage eingetragen.', tools };
    }
    if (/frist|deadline|bewerbungsschluss/.test(s)) {
      const f = deadlines(d, 8);
      return { text: f.length ? '⏳ **Nächste Fristen**\n\n' + f.map(x => `- **${fmtD(x.d)}** ${x.t}`).join('\n') : 'Keine Fristen eingetragen.', tools };
    }

    // Aufgaben auflisten
    if (/aufgaben|to-?dos?|zu erledigen|was muss ich|was ist offen|was steht noch aus/.test(s)) {
      const all = await tool('list_tasks', { filter: 'offen' }) as ReturnType<typeof fmt>[];
      if (!all.length) return { text: 'Keine offenen Aufgaben – alles erledigt! 🎉', tools };
      const t = today();
      const over = all.filter(a => a.due && a.due < t), now = all.filter(a => a.due === t), later = all.filter(a => !a.due || a.due > t);
      const L = (l: typeof all) => l.slice(0, 12).map(a => `- ☐ ${a.title}${a.due ? ' · ' + dayLabel(a.due) : ''}${a.prio === 'hoch' ? ' ❗' : ''}`).join('\n');
      return { text: [over.length && '**Überfällig**\n' + L(over), now.length && '**Heute**\n' + L(now), later.length && '**Später**\n' + L(later)].filter(Boolean).join('\n\n'), tools };
    }

    // Nachrichten
    if (/nachrichten|news|schlagzeilen|was gibt('s| es) neues/.test(s)) {
      const r = await tool('get_news', {}) as { stand?: string; schlagzeilen: { titel: string; quelle?: string; link?: string }[] };
      if (!r.schlagzeilen.length) { await tool('open_view', { view: 'news' }); return { text: 'Ich habe noch keine Schlagzeilen gespeichert – ich öffne den Bereich **Nachrichten**, dort kannst du sie laden.', tools }; }
      return { text: '📰 **Schlagzeilen**\n\n' + r.schlagzeilen.slice(0, 8).map(x => `- ${x.link ? `[${x.titel}](${x.link})` : x.titel}${x.quelle ? ' · ' + x.quelle : ''}`).join('\n'), tools };
    }

    // Wetter
    if (/wetter|regen|regnet|temperatur|warm|kalt/.test(s)) {
      const p = d.settings.profile || {};
      const lat = p.lat ?? 52.52, lon = p.lon ?? 13.4;
      const w = parseWhen(s);
      const j = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Europe%2FBerlin&forecast_days=7`).then(r => r.json()).catch(() => { throw new Error('Das Wetter konnte gerade nicht geladen werden – bist du offline?'); });
      const i = Math.max(0, (j.daily.time as string[]).indexOf(w.date || today()));
      const desc = (c: number) => (c === 0 ? 'klar ☀️' : c <= 2 ? 'leicht bewölkt 🌤️' : c === 3 ? 'bedeckt ☁️' : c <= 48 ? 'Nebel 🌫️' : c <= 67 || (c >= 80 && c <= 82) ? 'Regen 🌧️' : c <= 86 ? 'Schnee ❄️' : 'Gewitter ⛈️');
      const day = j.daily.time[i];
      return { text: `${cap(dayLabel(day))}${p.ort ? ' in ' + p.ort : ''}: **${desc(j.daily.weather_code[i])}**, ${Math.round(j.daily.temperature_2m_min[i])}–${Math.round(j.daily.temperature_2m_max[i])} °C, Regenrisiko ${j.daily.precipitation_probability_max[i]} %` + (day === today() ? `. Gerade ${Math.round(j.current.temperature_2m)} °C.` : '.'), tools };
    }

    // Überblick
    if (/was steht|was (ist|läuft|liegt|geht|gibt'?s|gibt es) (heute|morgen|übermorgen|am|diese|nächste|so)|was (hab|habe) ich|was ist los|was liegt an|tagesüberblick|überblick|mein tag|plan für|was geht/.test(s) || /^(heute|morgen|übermorgen|diese woche)$/.test(s)) {
      tools.push('get_overview');
      if (/woche/.test(s)) return { text: await overview(today(), 7), tools };
      const w = parseWhen(s);
      return { text: await overview(w.date || today(), 1), tools };
    }

    // Unbekannt: nur eindeutige Notiz-Treffer vorschlagen (exakter Titel)
    const exact = d.note.find(n => n.title.toLowerCase() === s);
    return { text: `Das habe ich nicht verstanden. 🤔${exact ? `\n\nMeinst du die Notiz [[${exact.title}]]?` : ''}\n\nTippe **„Hilfe“**, um zu sehen, was ich kann – oder **„Suche ${orig.slice(0, 40)}“**, um in deinen Notizen zu suchen.`, tools };
  } catch (e) {
    return { text: '⚠️ ' + ((e as Error).message === 'Zeitpunkt liegt in der Vergangenheit' ? 'Der Zeitpunkt liegt schon in der Vergangenheit – sag mir eine spätere Uhrzeit.' : (e as Error).message), tools };
  }
}
const fmt = (t: Task) => ({ id: t.id, title: t.title, due: t.due || null, area: t.area || null, prio: t.prio || 'normal', done: !!t.done });
