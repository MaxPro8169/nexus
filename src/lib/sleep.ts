// Schlaf: Dauer, Bewertung nach Altersempfehlung, Schlafschuld, Regelmäßigkeit und passende Hinweise.
// Inhalte und Quellen: src/data/sleep.json (AASM 2016, NSF 2015, Milewski 2014, Mah 2011, Phillips 2017 u. a.)
import S from '../data/sleep.json';
import type { Sleep } from './types';
import { addDays, pD } from './util';

export type Tone = 'bad' | 'warn' | 'ok' | 'good' | 'info';
interface Edge { ref: 'min' | 'max'; h: number }
interface BandDef { id: string; label: string; tone: Tone; text: string; tips: string[]; src?: string; range: { from: Edge | null; to: Edge | null; fromExclusive?: boolean; toInclusive?: boolean } }
interface Rule { if: string; text: string; src?: string; condition?: string }
export const SL = S as unknown as {
  targets: { ageFrom: number; ageTo: number; min: number; max: number; src: string }[];
  bands: BandDef[]; effects: Record<string, { text: string; src: string }>;
  debt: { text: string; tip?: string; levels: { id: string; maxH: number | null; label: string; tone: Tone }[]; src?: string };
  regularity: { goodMaxSdMin: number; warnSdMin: number; text: string; socialJetlagText: string; src?: string };
  rules: Rule[]; tips: string[]; tipsSrc?: string | string[]; disclaimer: string;
};

export const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + (m || 0); };
/** Schlafdauer in Minuten (über Mitternacht) */
export const durMin = (bed: string, wake: string) => { let d = toMin(wake) - toMin(bed); if (d <= 0) d += 1440; return d; };
export const fmtDur = (m: number) => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')} h`;
export const fmtH = (m: number) => (Math.round(m / 6) / 10).toLocaleString('de-DE') + ' h';

export function target(age: number | null) {
  const a = age ?? 17;
  return SL.targets.find(t => a >= t.ageFrom && a <= t.ageTo) || (a < 14 ? SL.targets[0] : SL.targets[SL.targets.length - 1]);
}

export function band(min: number, t: { min: number; max: number }): BandDef {
  const h = min / 60;
  const val = (e: Edge) => (e.ref === 'min' ? t.min : t.max) + e.h;
  return SL.bands.find(b => {
    const r = b.range;
    const okFrom = !r.from || (r.fromExclusive ? h > val(r.from) : h >= val(r.from));
    const okTo = !r.to || (r.toInclusive ? h <= val(r.to) : h < val(r.to));
    return okFrom && okTo;
  }) || SL.bands[SL.bands.length - 1];
}

/** Bettzeit als Minuten auf einer Achse, die über Mitternacht weiterläuft (18:00 → 1080, 01:00 → 1500) */
const bedAxis = (hm: string) => { const m = toMin(hm); return m < 12 * 60 ? m + 1440 : m; };
const sd = (xs: number[]) => { if (xs.length < 3) return null; const mu = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - mu) ** 2, 0) / xs.length); };
const isFree = (wakeDate: string) => { const wd = pD(wakeDate).getDay(); return wd === 0 || wd === 6; };
const mid = (s: Sleep) => bedAxis(s.bed) + s.min / 2;

/** Auswertung über die letzten Nächte bis einschließlich `date` */
export function stats(all: Sleep[], date: string, t: { min: number; max: number }) {
  const byDate = new Map(all.map(s => [s.date, s]));
  const last = (n: number) => Array.from({ length: n }, (_, i) => byDate.get(addDays(date, -i))).filter(Boolean) as Sleep[];
  const w7 = last(7), w14 = last(14);
  const avg7 = w7.length ? w7.reduce((a, s) => a + s.min, 0) / w7.length : null;
  // Schlafschuld: fehlende Minuten unter dem Minimum, Überschuss zählt nur zur Hälfte (Heuristik laut sleep.json)
  let miss = 0, plus = 0;
  for (const s of w7) { const diff = s.min - t.min * 60; if (diff < 0) miss -= diff; else plus += Math.min(diff, (t.max - t.min) * 60 + 60); }
  const debt = Math.max(0, miss - plus * 0.5);
  const debtLvl = SL.debt.levels.find(l => l.maxH == null || debt / 60 < l.maxH)!;
  const sdBed = sd(w14.map(s => bedAxis(s.bed))), sdWake = sd(w14.map(s => toMin(s.wake)));
  const free = w14.filter(s => isFree(s.date)), school = w14.filter(s => !isFree(s.date));
  const jet = free.length && school.length ? (free.reduce((a, s) => a + mid(s), 0) / free.length) - (school.reduce((a, s) => a + mid(s), 0) / school.length) : null;
  let streak = 0; for (let i = 0; i < 14; i++) { const s = byDate.get(addDays(date, -i)); if (s && s.min < t.min * 60) streak++; else break; }
  return { avg7, n7: w7.length, debt, debtLvl, sdBed, sdWake, jet, streak };
}

export interface Ctx { gameTomorrow?: string; examSoon?: string; trainingEnd?: string }
/** Passende Hinweise zur Nacht */
export function hints(s: Sleep, st: ReturnType<typeof stats>, t: { min: number; max: number }, ctx: Ctx) {
  const on = new Set<string>();
  if (s.caf) on.add('caffeine_late');
  if (s.screen) on.add('screen_late');
  if (s.nap) on.add('nap_long');
  const bm = toMin(s.bed);
  if (bm < 5 * 60 && !isFree(s.date)) on.add('bed_after_midnight_on_school_night');
  if (ctx.gameTomorrow) on.add('game_tomorrow');
  if (ctx.examSoon) on.add('exam_soon');
  if (st.jet != null && st.jet > 120) on.add('weekend_shift_gt_2h');
  if (s.q != null && s.q <= 2 && s.min >= t.min * 60) on.add('quality_low_but_duration_ok');
  if (st.streak >= 3) on.add('short_streak_3');
  if (ctx.trainingEnd) { const gap = bedAxis(s.bed) - bedAxis(ctx.trainingEnd); if (gap >= 0 && gap < 120) on.add('training_late'); }
  return SL.rules.filter(r => on.has(r.if));
}

export const TONE_C: Record<Tone, string> = { bad: 'var(--acc2)', warn: 'var(--gold)', ok: '#e8d36a', good: 'var(--green)', info: 'var(--blue)' };
export const EFFECT_T: Record<string, string> = { konzentration: 'Konzentration', lernen: 'Lernen & Gedächtnis', training: 'Training & Leistung', verletzung: 'Verletzungsrisiko', regeneration: 'Regeneration & Muskeln', appetit: 'Appetit & Gewicht', stimmung: 'Stimmung', immunsystem: 'Immunsystem', wachstum: 'Wachstum & Hormone', innere_uhr: 'Innere Uhr', schlafzyklen: 'Schlafzyklen' };
