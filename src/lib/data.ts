// Alle Daten an einem Ort + Tagesübersicht aus allen Quellen (wie im alten Nexus).
import { createContext, useContext } from 'react';
import type { Item, Task, Rem, Ev, Bday, Note, App, Goal, Deadline, Training, Settings, Ref, Milestone, DrillPlan, Handball, AgendaEntry, Timetable, Frei, TTCell, AbiSubject, Study, Job, Closed, NewsItem, Chat, Meal, Sleep, Workout, Product } from './types';
import chancen from '../data/chancen.json';
import frei from '../data/frei.json';
import { addDays, dkey, dUntil, pD, today } from './util';

export interface Data {
  ready: boolean;
  all: Item[];
  task: Task[]; rem: Rem[]; event: Ev[]; bday: Bday[]; note: Note[]; app: App[]; goal: Goal[]; deadline: Deadline[];
  training: (Training & { coach?: boolean })[]; ms: Milestone[]; plan: DrillPlan[]; chat: Chat[];
  meal: Meal[]; sleep: Sleep[]; workout: Workout[]; product: Product[];
  settings: Settings;
  ref: Record<string, unknown>;
  ics: { d: string; h?: string; t: string; p?: string }[];
}
export const EMPTY: Data = { ready: false, all: [], task: [], rem: [], event: [], bday: [], note: [], app: [], goal: [], deadline: [], training: [], ms: [], plan: [], chat: [], meal: [], sleep: [], workout: [], product: [], settings: { id: 'settings', k: 'settings' }, ref: {}, ics: [] };

export function group(items: Item[]): Data {
  const d: Data = { ...EMPTY, ready: true, all: [], task: [], rem: [], event: [], bday: [], note: [], app: [], goal: [], deadline: [], training: [], ms: [], plan: [], chat: [], meal: [], sleep: [], workout: [], product: [], ref: {}, ics: [] };
  for (const x of items) {
    if (x.del) continue;
    d.all.push(x);
    if (x.k === 'settings') d.settings = x as Settings;
    else if (x.k === 'ref') d.ref[(x as Ref).key] = (x as Ref).val;
    else if (x.k === 'ics') d.ics = ((x as unknown as { ev: Data['ics'] }).ev) || [];
    else if (x.k in d && Array.isArray((d as unknown as Record<string, unknown>)[x.k])) ((d as unknown as Record<string, Item[]>)[x.k]).push(x);
  }
  return d;
}
export const DataCtx = createContext<Data>(EMPTY);
export const useData = () => useContext(DataCtx);

/* ---------- abgeleitete Daten ---------- */
export const handball = (d: Data) => (d.ref.handball as Handball) || {};
export const abi = (d: Data) => (d.ref.abi as AbiSubject[]) || [];
// Öffentliche Fakten aus den Originalanzeigen, siehe docs/quellen/chancen.md
const CH = chancen as { stand: string; studien: Study[]; zu: Closed[]; jobs: Job[] };
export const chancenStand = CH.stand, studies = CH.studien, closed = CH.zu, jobs = CH.jobs;
export const portals = (d: Data) => (d.ref.portals as [string, string][]) || [];
export const news = (d: Data) => (d.ref.news as { at?: string; items: NewsItem[] }) || { items: [] };
export const wdOf = (s: string) => { const w = pD(s).getDay(); return w === 0 ? 7 : w; };

export function bdays(d: Data) {
  const t = today();
  return d.bday.map(b => {
    const [m, dd] = b.md.split('-').map(Number);
    const y = new Date().getFullYear();
    let n = new Date(y, m - 1, dd);
    if (dkey(n) < t) n = new Date(y + 1, m - 1, dd);
    return { ...b, next: dkey(n), in: dUntil(dkey(n)), age: b.y ? n.getFullYear() - b.y : null };
  }).sort((a, b) => a.in - b.in);
}
export const games = (d: Data) => (handball(d).games || []).filter(g => g.d >= today()).sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h));
export const teamName = (d: Data, id: string) => (handball(d).teams || []).find(x => x.id === id)?.n || id;
const OPEN = (a: App) => !['zusage', 'absage', 'beworben'].includes(a.stage || '');

export function agenda(d: Data, day: string): AgendaEntry[] {
  const out: AgendaEntry[] = [];
  d.event.filter(e => e.date === day).forEach(e => out.push({ h: e.time || '', end: e.end || '', t: e.title, p: e.place, src: 'local', id: e.id }));
  d.ics.filter(e => e.d === day).forEach(e => out.push({ h: e.h || '', t: e.t, p: e.p, src: 'ics' }));
  if (!(d.settings.trainOff || {})[day]) d.training.filter(t => t.wd === wdOf(day)).forEach(t => out.push({ h: t.from, end: t.to, t: t.t, p: t.where, src: 'train', coach: !!t.coach, id: t.id }));
  games(d).filter(g => g.d === day).forEach(g => out.push({ h: g.h, t: 'Spiel: ' + g.home + ' – ' + g.away, p: g.hall || '', src: 'game' }));
  d.deadline.filter(x => x.d === day).forEach(x => out.push({ h: '', t: x.t, src: 'dl', id: x.id }));
  d.app.filter(a => a.deadline === day && OPEN(a) && !d.deadline.some(x => x.d === a.deadline)).forEach(a => out.push({ h: '', t: 'Frist: ' + a.company, src: 'dl', id: a.id }));
  bdays(d).filter(b => b.next === day).forEach(b => out.push({ h: '', t: b.name + ' hat Geburtstag' + (b.age ? ' (' + b.age + ')' : ''), src: 'bday', id: b.id }));
  d.rem.filter(r => r.date === day).forEach(r => out.push({ h: r.time, t: '⏰ ' + r.t, src: 'rem', id: r.id }));
  return out.sort((a, b) => (a.h || '00:00').localeCompare(b.h || '00:00'));
}
export const tasksDue = (d: Data, day: string) => d.task.filter(x => !x.done && x.due === day);

export function deadlines(d: Data, n = 6) {
  const t = today();
  const l = [
    ...d.deadline.map(x => ({ d: x.d, t: x.t })),
    ...d.app.filter(a => a.deadline && OPEN(a) && !d.deadline.some(x => x.d === a.deadline)).map(a => ({ d: a.deadline!, t: 'Bewerbung: ' + a.company })),
    ...d.task.filter(x => !x.done && x.due && x.prio === 'hoch').map(x => ({ d: x.due!, t: x.title })),
  ];
  return l.filter(x => x.d >= t).sort((a, b) => a.d.localeCompare(b.d)).slice(0, n);
}
export function upcoming(d: Data, n: number) {
  const t = today(), now = new Date(), hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const out: (AgendaEntry & { d: string })[] = [];
  for (let i = 0; i < 8 && out.length < n; i++) {
    const day = addDays(t, i);
    for (const a of agenda(d, day)) if (a.h && (i > 0 || (a.end || a.h) >= hm)) out.push({ ...a, d: day });
  }
  return out.slice(0, n);
}

/* ---------- Ferien und Feiertage in Brandenburg (docs/quellen/frei.md) ---------- */
const FREI = frei as Frei[];
/** Schulfrei an diesem Tag? Ein Feiertag hat Vorrang vor den Ferien, in denen er liegt. */
export const freeDay = (day: string): Frei | undefined => { const l = FREI.filter(f => f.von <= day && day <= f.bis); return l.find(f => f.art === 'feiertag') || l[0]; };
/** Laufende und kommende freie Zeiten; Feiertage am Wochenende oder mitten in den Ferien fallen weg. */
export const freeNext = (from: string) => FREI.filter(f => f.bis >= from && (f.art === 'ferien' || (wdOf(f.von) <= 5 && !FREI.some(x => x.art === 'ferien' && x.von <= f.von && f.von <= x.bis))));

/* ---------- Stundenplan (A/B-Wochen) ---------- */
export const DEFAULT_TT: Timetable = { ab: false, times: [{ s: '08:00', e: '09:30' }, { s: '09:50', e: '11:20' }, { s: '11:40', e: '13:10' }, { s: '13:30', e: '15:00' }, { s: '15:10', e: '16:40' }], cells: {} };
export const tt = (d: Data): Timetable => d.settings.tt || DEFAULT_TT;
export const monOf = (s: string) => addDays(s, 1 - wdOf(s));
export function ttWeek(t: Timetable, day: string): 'A' | 'B' | null {
  if (!t.ab || !t.anchor) return null;
  const n = Math.round((pD(monOf(day)).getTime() - pD(monOf(t.anchor)).getTime()) / 864e5 / 7);
  return Math.abs(n) % 2 === 0 ? (t.anchorW || 'A') : (t.anchorW === 'B' ? 'A' : 'B');
}
export const ttCells = (t: Timetable, w: 'A' | 'B' | null) => (w === 'B' ? t.cellsB || {} : t.cells);
export function schoolDay(d: Data, day: string) {
  const wd = wdOf(day);
  if (wd > 5) return null;
  const T = tt(d), w = ttWeek(T, day), cells = ttCells(T, w), free = freeDay(day);
  const list: (TTCell & { p: number; s: string; e: string })[] = [];
  if (free) return { empty: true as const, w, list, free };
  for (let p = 1; p <= T.times.length; p++) { const c = cells[wd + '-' + p]; if (c?.f) list.push({ ...c, p, ...(T.times[p - 1] || { s: '', e: '' }) }); }
  if (!list.length) return { empty: true as const, w, list, free };
  return { empty: false as const, w, list, first: list[0], last: list[list.length - 1], subjects: [...new Set(list.map(x => x.f))] };
}

export const AREAS = ['Schule', 'Karriere', 'Handball', 'Privat', 'Geld'];
export const STAGES: [string, string][] = [['merk', 'Merkliste'], ['arbeit', 'In Arbeit'], ['beworben', 'Beworben'], ['gespraech', 'Gespräch / Test'], ['zusage', 'Zusage'], ['absage', 'Absage']];
