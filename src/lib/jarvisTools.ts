// Werkzeuge, die Jarvis in der App ausführt (Daten bleiben auf deinen Geräten / in deiner Datenbank)
import { db, put, del, getSettings } from './db';
import { group, agenda, tasksDue, deadlines, schoolDay, freeDay, freeNext, tt, ttWeek, ttCells, abi, handball, games, studies, jobs, closed, chancenStand, news, bdays, STAGES, type Data } from './data';
import type { Task, Rem, Ev, Note } from './types';
import { uid, today, addDays, WD, pD, fmtD } from './util';
import { buildIndex, snippet } from '../vault/vaultIndex';
import { ensureNote, findByTitle, createNote, dailyNote } from '../vault/ops';
import { go } from './nav';
import { DRILLS } from '../data/drills';

type In = Record<string, unknown>;
const load = async (): Promise<Data> => group(await db.items.toArray());
const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^\d{1,2}:\d{2}$/;
const str = (v: unknown, name: string, req = false) => { if (v == null || v === '') { if (req) throw new Error(name + ' fehlt'); return undefined; } if (typeof v !== 'string') throw new Error(name + ' muss Text sein'); return v.slice(0, 20000); };
const date = (v: unknown, name: string, req = false) => { const s = str(v, name, req); if (s && !DATE.test(s)) throw new Error(name + ' muss JJJJ-MM-TT sein'); return s; };
const time = (v: unknown, name: string, req = false) => { const s = str(v, name, req); if (s && !TIME.test(s)) throw new Error(name + ' muss HH:MM sein'); return s?.padStart(5, '0'); };
const oneOf = <T extends string>(v: unknown, opts: readonly T[], name: string) => { if (v == null) return undefined; if (!opts.includes(v as T)) throw new Error(name + ' ungültig'); return v as T; };

const fmtTask = (t: Task) => ({ id: t.id, title: t.title, due: t.due || null, area: t.area || null, prio: t.prio || 'normal', done: !!t.done });

export const TOOL_LABEL: Record<string, string> = {
  get_overview: 'schaut in deinen Tag', list_tasks: 'liest Aufgaben', add_task: 'trägt Aufgabe ein', update_task: 'ändert Aufgabe',
  add_reminder: 'stellt Erinnerung', add_event: 'trägt Termin ein', delete_item: 'löscht Eintrag', search_notes: 'durchsucht den Vault',
  read_note: 'liest Notiz', write_note: 'schreibt Notiz', daily_note: 'öffnet Tagesnotiz', get_timetable: 'liest Stundenplan', get_school: 'liest Abi-Infos',
  get_handball: 'liest Handball', get_career: 'liest Bewerbungen', get_news: 'liest Nachrichten', open_view: 'öffnet Bereich', web_search: 'sucht im Web', web_fetch: 'liest Webseite',
};

export async function runTool(name: string, x: In): Promise<unknown> {
  const d = await load();
  switch (name) {
    case 'get_overview': {
      const from = date(x.from, 'from') || today();
      const days = Math.min(14, Math.max(1, Number(x.days) || 1));
      const out = [];
      for (let i = 0; i < days; i++) {
        const day = addDays(from, i), sd = schoolDay(d, day);
        out.push({
          datum: day, wochentag: WD[pD(day).getDay()],
          schule: sd && !sd.empty ? { woche: sd.w, von: sd.first.s, bis: sd.last.e, faecher: sd.subjects } : null,
          schulfrei: freeDay(day)?.n,
          termine: agenda(d, day).map(a => ({ zeit: a.h || 'ganztägig', bis: a.end || undefined, was: a.t, ort: a.p || undefined, art: a.src, id: a.id })),
          aufgaben_faellig: tasksDue(d, day).map(fmtTask),
        });
      }
      const overdue = d.task.filter(t => !t.done && t.due && t.due < today()).map(fmtTask);
      return { tage: out, ueberfaellig: overdue, naechste_fristen: deadlines(d, 6) };
    }
    case 'list_tasks': {
      const f = oneOf(x.filter, ['offen', 'heute', 'überfällig', 'erledigt', 'alle'] as const, 'filter') || 'offen';
      const t = today();
      let l = d.task;
      if (f === 'offen') l = l.filter(a => !a.done); else if (f === 'heute') l = l.filter(a => !a.done && a.due === t);
      else if (f === 'überfällig') l = l.filter(a => !a.done && a.due && a.due < t); else if (f === 'erledigt') l = l.filter(a => a.done);
      if (x.area) l = l.filter(a => (a.area || '').toLowerCase() === String(x.area).toLowerCase());
      return l.sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 80).map(fmtTask);
    }
    case 'add_task': {
      const t: Task = { id: uid('t'), k: 'task', title: str(x.title, 'title', true)!, due: date(x.due, 'due') || '', area: str(x.area, 'area') || 'Privat', prio: oneOf(x.prio, ['hoch', 'normal', 'niedrig'] as const, 'prio') || 'normal', notes: str(x.notes, 'notes'), done: false };
      await put(t); return { ok: true, id: t.id, aufgabe: fmtTask(t) };
    }
    case 'update_task': {
      const t = d.task.find(a => a.id === str(x.id, 'id', true));
      if (!t) throw new Error('Aufgabe nicht gefunden');
      const n: Task = { ...t };
      if (typeof x.done === 'boolean') { n.done = x.done; n.doneAt = x.done ? Date.now() : undefined; }
      if (x.title) n.title = str(x.title, 'title')!;
      if (x.due !== undefined) n.due = date(x.due, 'due') || '';
      if (x.prio) n.prio = oneOf(x.prio, ['hoch', 'normal', 'niedrig'] as const, 'prio');
      await put(n); return { ok: true, aufgabe: fmtTask(n) };
    }
    case 'add_reminder': {
      const dd = date(x.date, 'date', true)!, tm = time(x.time, 'time', true)!;
      const at = new Date(dd + 'T' + tm);
      if (!(at.getTime() > Date.now())) throw new Error('Zeitpunkt liegt in der Vergangenheit');
      const r: Rem = { id: uid('r'), k: 'rem', t: str(x.text, 'text', true)!, date: dd, time: tm, at: at.toISOString() };
      await put(r); return { ok: true, id: r.id, erinnerung: { text: r.t, am: fmtD(dd), um: tm }, hinweis: 'Push kommt, wenn Mitteilungen in den Einstellungen aktiviert sind.' };
    }
    case 'add_event': {
      const e: Ev = { id: uid('e'), k: 'event', title: str(x.title, 'title', true)!, date: date(x.date, 'date', true)!, time: time(x.time, 'time') || '', end: time(x.end, 'end') || '', place: str(x.place, 'place') || '' };
      await put(e); return { ok: true, id: e.id, termin: e };
    }
    case 'delete_item': {
      const id = str(x.id, 'id', true)!;
      const it = d.all.find(a => a.id === id);
      if (!it || !['task', 'rem', 'event'].includes(it.k)) throw new Error('Nur Aufgaben, Erinnerungen und Termine können gelöscht werden');
      await del(id); return { ok: true };
    }
    case 'search_notes': {
      const q = str(x.query, 'query', true)!;
      const idx = buildIndex(d.note);
      if (/^#\S+$/.test(q)) return (idx.tags.get(q.slice(1).toLowerCase()) || []).slice(0, 25).map(i => ({ titel: i.note.title, ordner: i.note.folder || '' }));
      const hits = idx.search.search(q, { combineWith: 'OR' }).slice(0, 12);
      return hits.map(h => { const n = d.note.find(z => z.id === h.id)!; return { titel: n.title, ordner: n.folder || '', ausschnitt: snippet(n.body || '', h.terms, 220) }; });
    }
    case 'read_note': {
      const n = await findByTitle(str(x.title, 'title', true)!);
      if (!n) { const idx = buildIndex(d.note); const near = idx.search.search(String(x.title), { fuzzy: 0.3 }).slice(0, 5).map(h => (h as unknown as { title: string }).title); return { gefunden: false, aehnlich: near }; }
      const idx = buildIndex(d.note);
      return { titel: n.title, ordner: n.folder || '', inhalt: n.body.slice(0, 60000), verlinkt_von: (idx.backlinks.get(n.id) || []).map(b => b.note.title) };
    }
    case 'write_note': {
      const title = str(x.title, 'title', true)!, body = str(x.body, 'body', true)!, folder = str(x.folder, 'folder');
      const mode = oneOf(x.mode, ['create', 'append', 'replace'] as const, 'mode') || 'create';
      const ex = await findByTitle(title);
      if (ex && mode === 'append') { await put({ ...ex, body: (ex.body || '').replace(/\s*$/, '') + '\n\n' + body }); return { ok: true, titel: ex.title, aktion: 'angehängt' }; }
      if (ex && mode === 'replace') { await put({ ...ex, body, folder: folder ?? ex.folder }); return { ok: true, titel: ex.title, aktion: 'ersetzt' }; }
      const n = await createNote(title, body, folder || '');
      return { ok: true, titel: n.title, aktion: ex ? 'neu angelegt (Name war vergeben)' : 'neu angelegt' };
    }
    case 'daily_note': {
      const n: Note = await dailyNote(date(x.date, 'date') || today());
      const add = str(x.append, 'append');
      if (add) await put({ ...n, body: (n.body || '').replace(/\s*$/, '') + '\n' + add });
      return { ok: true, titel: n.title, inhalt: add ? undefined : n.body };
    }
    case 'get_timetable': {
      const T = tt(d), day = date(x.date, 'date') || today();
      if (x.week) {
        const w = ttWeek(T, day), cells = ttCells(T, w);
        return { woche: w, bloecke: T.times.map((tm, i) => ({ block: i + 1, zeit: tm.s + '–' + tm.e, mo: cells['1-' + (i + 1)]?.f, di: cells['2-' + (i + 1)]?.f, mi: cells['3-' + (i + 1)]?.f, do: cells['4-' + (i + 1)]?.f, fr: cells['5-' + (i + 1)]?.f })) };
      }
      const sd = schoolDay(d, day), free = freeDay(day);
      if (free) return { datum: day, hinweis: 'schulfrei: ' + free.n + (free.bis > day ? ' bis ' + fmtD(free.bis) : ''), naechste_freie_zeiten: freeNext(day).slice(0, 5) };
      return sd ? { datum: day, woche: sd.w, stunden: sd.list.map(l => ({ block: l.p, von: l.s, bis: l.e, fach: l.f, raum: l.r, lehrer: l.l })), naechste_freie_zeiten: freeNext(day).slice(0, 5) } : { datum: day, hinweis: 'Wochenende' };
    }
    case 'get_school': {
      const s = d.settings.abi || {};
      return abi(d).map(a => ({ fach: a.n, art: a.k, pruefung: a.d, tage_bis: Math.round((pD(a.d).getTime() - pD(today()).getTime()) / 864e5), themen: a.topics.map((t, i) => ({ bereich: t[0], thema: t[1], kann_ich: !!s[a.id + i] })) }));
    }
    case 'get_handball': {
      const hb = handball(d);
      return { naechste_spiele: games(d).slice(0, 8), training: d.training.map(t => ({ tag: ['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][t.wd], von: t.from, bis: t.to, was: t.t, ort: t.where, trainer: !!t.coach })), teams: hb.teams, letzte_ergebnisse: (hb.results || []).slice(0, 5), tabellen: (hb.tables || (hb.table ? [hb.table] : [])).map(t => ({ team: t.team, zeilen: t.rows.map(r => r.join(' | ')) })), stand: hb.at, uebungen_d_jugend: DRILLS.map(x => ({ name: x.n, kategorie: x.cat, minuten: x.min })) };
    }
    case 'get_career': {
      const w = oneOf(x.what, ['bewerbungen', 'studium', 'jobs', 'ziele'] as const, 'what');
      if (w === 'bewerbungen') return d.app.map(a => ({ firma: a.company, stelle: a.role, status: STAGES.find(s => s[0] === a.stage)?.[1], frist: a.deadline, art: a.type }));
      if (w === 'studium') return { geprueft_am: chancenStand, angebote: studies.map(s => ({ titel: s.t, anbieter: s.o, ort: s.ort, start: s.start, gehalt: s.pay, bewerbung_ab: s.open || s.opent, bewerbungsschluss: s.dl || s.dlt, frist_nur_ueblich: !!s.soft, voraussetzungen: s.req, eigenschaften: s.skills, auswahl: s.sel, unterlagen: s.docs, bewerbung: s.how, link: s.u })), nicht_offen: closed.map(c => c.o + ': ' + c.why) };
      if (w === 'jobs') return { geprueft_am: chancenStand, jobs: jobs.map(j => ({ titel: j.t, firma: j.o, ort: j.ort, lohn: j.pay, zeiten: j.zeit, voraussetzungen: j.req, eigenschaften: j.skills, bewerbung: j.how, link: j.u })) };
      return d.goal.map(g => ({ ziel: g.title, bereich: g.area, bis: g.date, schritte: (g.krs || []).map(k => (k.d ? '✓ ' : '○ ') + k.t) }));
    }
    case 'get_news': {
      const c = oneOf(x.category, ['alle', 'de', 'pol', 'lokal', 'sport'] as const, 'category') || 'alle';
      const n = news(d);
      return { stand: n.at, schlagzeilen: n.items.filter(i => c === 'alle' || i.c === c).slice(0, 15).map(i => ({ titel: i.t, quelle: i.s, kurz: i.sum, link: i.u })) };
    }
    case 'open_view': {
      const v = str(x.view, 'view', true)!;
      if (v === 'vault' && x.note) { const n = await ensureNote(String(x.note)); go('vault', n.id); }
      else go(v);
      return { ok: true };
    }
  }
  throw new Error('Unbekanntes Werkzeug: ' + name);
}

/** Kontext, der jeder Nutzernachricht beigelegt wird (Uhrzeit, Profil) – damit „morgen um 7“ richtig umgerechnet wird */
export async function contextLine() {
  const s = await getSettings();
  const n = new Date();
  const p = s.profile || {};
  const b = bdays(await load()).filter(x => x.in <= 1).map(x => x.name + (x.in === 0 ? ' (heute)' : ' (morgen)'));
  return `Jetzt: ${WD[n.getDay()]}, ${fmtD(today())}, ${n.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr (Europe/Berlin).` +
    (p.name ? ` Nutzer: ${p.name}${p.ort ? ', ' + p.ort : ''}${p.schule ? ', ' + p.schule : ''}.` : '') + (b.length ? ' Geburtstage: ' + b.join(', ') + '.' : '');
}
