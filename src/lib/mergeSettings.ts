// Einstellungen liegen in EINEM Eintrag (Stundenplan, Profil, Gym-Plan …). Würde beim Sync einfach der neuere
// Eintrag gewinnen, löscht ein Gerät mit unvollständigem Stand alles andere. Deshalb: Feld für Feld zusammenführen.
import type { Settings } from './types';

type Rec = Record<string, unknown>;
const META = new Set(['id', 'k', 'upd', 'del', 'dirty', 'fu']);
const fu = (s: Rec) => (s.fu as Record<string, number>) || {};

/** Lokaler, noch nicht hochgeladener Stand + Serverstand. Je Feld gewinnt die spätere Änderung (fu), ohne Zeitangabe der Server. */
export function mergeSettings(local: Settings, server: Settings): { val: Settings; push: boolean } {
  const l = local as unknown as Rec, s = server as unknown as Rec, lf = fu(l), sf = fu(s);
  const out: Rec = { ...s }, times = { ...sf };
  let push = false;
  for (const key of new Set([...Object.keys(l), ...Object.keys(lf)])) {
    if (META.has(key)) continue;
    if ((lf[key] || 0) > (sf[key] || 0) || (!(key in s) && !sf[key])) { out[key] = l[key]; push = true; if (lf[key]) times[key] = lf[key]; }
  }
  if (Object.keys(times).length) out.fu = times;
  return { val: out as unknown as Settings, push };
}

const emptyTT = (v: unknown) => { const t = v as Settings['tt']; return !t || !(Object.keys(t.cells || {}).length + Object.keys(t.cellsB || {}).length); };
const isEmpty = (key: string, v: unknown) => key === 'tt' ? emptyTT(v) : v == null || v === '' || (typeof v === 'object' && !Object.keys(v as object).length);

/** Felder aus einer Sicherung, die hier fehlen oder leer sind (vorhandene bleiben unangetastet). */
export function missingSettings(cur: Settings, backup: Settings): Partial<Settings> {
  const c = cur as unknown as Rec, out: Rec = {};
  for (const [key, v] of Object.entries(backup)) if (!META.has(key) && !isEmpty(key, v) && isEmpty(key, c[key])) out[key] = v;
  return out as Partial<Settings>;
}
