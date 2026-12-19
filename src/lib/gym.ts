// Gym: Übungsdatenbank (free-exercise-db, Unlicense + eigene Ergänzungen), Splits, Auswertung (1RM, Volumen, Rekorde)
import type { Workout, WoEx, SetLog, GymPlan } from './types';

export interface Exercise { id: string; en: string; de: string; alias?: string[]; pm: string[]; sm: string[]; eq: string; cat: string; lvl: string; mech?: string | null; img?: string; top?: boolean }
export interface SplitEx { id: string; sets: number; reps: string; rest?: string; note?: string }
export interface SplitDay { name: string; focus?: string[]; ex: SplitEx[] }
export interface Split { id: string; name: string; tpw?: number | string; level?: string; goal?: string; desc?: string; pattern?: string; pros?: string[]; cons?: string[]; forWhom?: string; src?: string | string[]; days: SplitDay[] }
export interface Guide { sections: { title: string; points: string[]; src?: string | string[] }[] }
export interface GymDB { ex: Exercise[]; byId: Map<string, Exercise>; cues: Record<string, string[]>; splits: Split[]; guide: Guide }

let cache: Promise<GymDB> | null = null;
export function loadGym(): Promise<GymDB> {
  return cache ??= Promise.all([
    import('../data/exercises.json'), import('../data/exercise-cues.json'), import('../data/splits.json'), import('../data/gym-guide.json'),
  ]).then(([e, c, s, g]) => {
    const ex = (e.default as unknown as Exercise[]);
    const splits = (s.default as unknown as Split[] | { splits: Split[] });
    return { ex, byId: new Map(ex.map(x => [x.id, x])), cues: c.default as unknown as Record<string, string[]>, splits: Array.isArray(splits) ? splits : splits.splits, guide: g.default as unknown as Guide };
  });
}

export const MUSCLE: Record<string, string> = {
  brust: 'Brust', lat: 'Latissimus', ruecken: 'Oberer Rücken', unterer_ruecken: 'Unterer Rücken', nacken: 'Nacken', schultern: 'Schultern',
  bizeps: 'Bizeps', trizeps: 'Trizeps', unterarme: 'Unterarme', bauch: 'Bauch', quadrizeps: 'Quadrizeps', beinbeuger: 'Beinbeuger',
  po: 'Po', waden: 'Waden', adduktoren: 'Adduktoren', abduktoren: 'Abduktoren', hals: 'Hals',
};
export const EQ: Record<string, string> = {
  langhantel: 'Langhantel', kurzhantel: 'Kurzhantel', kabelzug: 'Kabelzug', maschine: 'Maschine', koerpergewicht: 'Körpergewicht', kettlebell: 'Kettlebell',
  'sz-stange': 'SZ-Stange', baender: 'Bänder', medizinball: 'Medizinball', gymnastikball: 'Gymnastikball', faszienrolle: 'Faszienrolle', sonstiges: 'Sonstiges',
};
export const LVL: Record<string, string> = { beginner: 'Anfänger', intermediate: 'Fortgeschritten', expert: 'Profi' };
export const CAT: Record<string, string> = { kraft: 'Kraft', dehnen: 'Dehnen', plyometrie: 'Sprungkraft', powerlifting: 'Powerlifting', gewichtheben: 'Gewichtheben', cardio: 'Cardio', strongman: 'Strongman' };
/** Muskelgruppen für die Filter-Chips (zusammengefasst) */
export const MGROUPS: [string, string, string[]][] = [
  ['brust', 'Brust', ['brust']], ['ruecken', 'Rücken', ['lat', 'ruecken', 'unterer_ruecken', 'nacken']], ['schultern', 'Schultern', ['schultern']],
  ['bizeps', 'Bizeps', ['bizeps', 'unterarme']], ['trizeps', 'Trizeps', ['trizeps']], ['beine', 'Beine', ['quadrizeps', 'beinbeuger', 'adduktoren', 'abduktoren']],
  ['po', 'Po', ['po']], ['waden', 'Waden', ['waden']], ['bauch', 'Bauch', ['bauch']],
];

const IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
export const imgUrl = (img?: string, n = 0) => img ? IMG_BASE + img.replace(/\/\d\.jpg$/, `/${n}.jpg`) : '';

export const fold = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
export function searchEx(db: GymDB, q: string, f: { group?: string; eq?: string; all?: boolean } = {}, limit = 60) {
  const qq = fold(q), words = qq ? qq.split(' ') : [];
  const grp = f.group ? MGROUPS.find(g => g[0] === f.group)?.[2] : null;
  const out: [number, Exercise][] = [];
  for (const x of db.ex) {
    if (grp && !x.pm.some(m => grp.includes(m))) continue;
    if (f.eq && x.eq !== f.eq) continue;
    if (!f.all && !words.length && !x.top) continue;
    let score = x.top ? 2 : 0;
    if (words.length) {
      const hay = fold([x.de, x.en, ...(x.alias || [])].join(' '));
      if (!words.every(w => hay.includes(w))) continue;
      const de = fold(x.de);
      if (de.startsWith(qq)) score += 6; else if (de.includes(qq)) score += 4; else if (hay.includes(qq)) score += 2;
    }
    if (x.cat === 'kraft') score += 1;
    out.push([score, x]);
  }
  return out.sort((a, b) => b[0] - a[0] || a[1].de.localeCompare(b[1].de, 'de')).slice(0, limit).map(o => o[1]);
}

/** geschätztes 1-Wiederholungs-Maximum nach Epley (nur bis ca. 12 Wdh. sinnvoll) */
export const e1rm = (kg: number, reps: number) => reps <= 1 ? kg : kg * (1 + Math.min(reps, 12) / 30);
export const done = (s: SetLog) => !!s.done && (s.reps ?? 0) > 0;
export const volume = (w: Workout) => w.ex.reduce((a, e) => a + e.sets.filter(done).reduce((b, s) => b + (s.kg || 0) * (s.reps || 0), 0), 0);
export const setsDone = (w: Workout) => w.ex.reduce((a, e) => a + e.sets.filter(done).length, 0);
export const fmtKg = (n: number) => (Math.round(n * 10) / 10).toLocaleString('de-DE');
export const fmtSet = (s: SetLog) => s.kg ? `${fmtKg(s.kg)} kg × ${s.reps ?? '–'}` : `${s.reps ?? '–'} Wdh.`;

/** Letzte Einheit mit dieser Übung (vor dem Workout `skip`) */
export function lastFor(ws: Workout[], exId: string, skip?: string): { date: string; sets: SetLog[] } | null {
  let best: Workout | null = null;
  for (const w of ws) { if (w.id === skip || !w.ex.some(e => e.ex === exId && e.sets.some(done))) continue; if (!best || w.date > best.date || (w.date === best.date && (w.start || 0) > (best.start || 0))) best = w; }
  if (!best) return null;
  return { date: best.date, sets: best.ex.filter(e => e.ex === exId).flatMap(e => e.sets.filter(done)) };
}
/** Bestwerte einer Übung */
export function bestFor(ws: Workout[], exId: string) {
  let kg = 0, rm = 0, kgReps = 0;
  const hist: { date: string; rm: number; top: number }[] = [];
  for (const w of [...ws].sort((a, b) => a.date.localeCompare(b.date))) {
    const ss = w.ex.filter(e => e.ex === exId).flatMap(e => e.sets.filter(done));
    if (!ss.length) continue;
    let dRm = 0, dTop = 0;
    for (const s of ss) { const k = s.kg || 0, r = s.reps || 0; if (k > kg || (k === kg && r > kgReps)) { kg = k; kgReps = r; } const x = e1rm(k, r); if (x > rm) rm = x; if (x > dRm) dRm = x; if (k > dTop) dTop = k; }
    hist.push({ date: w.date, rm: dRm, top: dTop });
  }
  return { kg, kgReps, rm, hist };
}
/** Rekord in diesem Satz? (schwerer als alles davor oder höheres 1RM) */
export function isPR(ws: Workout[], w: Workout, exId: string, s: SetLog) {
  if (!done(s) || !s.kg) return false;
  const prev = bestFor(ws.filter(x => x.id !== w.id && x.date <= w.date), exId);
  return prev.rm > 0 && e1rm(s.kg, s.reps || 0) > prev.rm + 0.01;
}
/** Sätze pro Muskel (Hauptmuskel = 1, Hilfsmuskel = 0,5) */
export function setsPerMuscle(db: GymDB, ws: Workout[]) {
  const m: Record<string, number> = {};
  for (const w of ws) for (const e of w.ex) {
    const x = db.byId.get(e.ex); if (!x) continue; const n = e.sets.filter(done).length; if (!n) continue;
    for (const p of x.pm) m[p] = (m[p] || 0) + n;
    for (const p of x.sm) m[p] = (m[p] || 0) + n * 0.5;
  }
  return m;
}
/** Pause aus Text wie „90 s“, „2–3 min“, „60-90s“ in Sekunden (obere Grenze) */
export function restSec(r?: string): number {
  if (!r) return 90;
  const nums = (r.match(/\d+(?:[.,]\d+)?/g) || []).map(x => +x.replace(',', '.'));
  if (!nums.length) return 90;
  const v = Math.max(...nums);
  return /min/i.test(r) ? Math.round(v * 60) : Math.round(v);
}
/** Neues Workout aus einem Plantag, Gewichte vom letzten Mal vorgeschlagen */
export function fromDay(db: GymDB | null, ws: Workout[], plan: GymPlan, i: number, id: string, date: string): Workout {
  const day = plan.days[i];
  const ex: WoEx[] = day.ex.map(p => {
    const last = lastFor(ws, p.id);
    const n = Math.max(1, Math.min(10, p.sets || 3));
    const sets: SetLog[] = Array.from({ length: n }, (_, j) => ({ kg: last?.sets[Math.min(j, last.sets.length - 1)]?.kg ?? null, reps: null, done: false }));
    return { ex: p.id, n: db?.byId.get(p.id)?.de || p.id, sets, target: `${n} × ${p.reps}`, ...(p.rest ? { note: p.rest } : {}) };
  });
  return { id, k: 'workout', date, name: day.name, day: i, ex, start: Date.now() };
}
/** Welcher Plantag ist als Nächstes dran? */
export function nextDay(ws: Workout[], plan?: GymPlan) {
  if (!plan?.days.length) return 0;
  const last = ws.filter(w => w.done && w.day != null).sort((a, b) => (b.date + (b.start || 0)).localeCompare(a.date + (a.start || 0)))[0];
  return last ? ((last.day! + 1) % plan.days.length) : 0;
}
