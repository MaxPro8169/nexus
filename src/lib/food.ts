// Ernährung: Freitext („3 Eier mit Toastbrot und Schinken“) → Lebensmittel, Mengen, Kalorien und Makros.
// Läuft komplett offline mit einer eigenen Nährwerttabelle (src/data/foods.json, Werte je 100 g bzw. 100 ml).
import type { FoodLine, Body, FoodGoals, MealType } from './types';

export interface Food {
  id: string; n: string; cat: string; syn: string[]; ml?: boolean;
  per100: { kcal: number; p: number; c: number; f: number; fib?: number; alc?: number };
  units: Record<string, number>; def: { u: string; q: number }; src?: string;
}
interface UnitDef { names: string[]; g: number }
interface Filler { k?: string; addFatG?: number; addCarbsG?: number; addProteinG?: number; addCheeseG?: number; fatFood?: string }
interface UnitsFile { units: Record<string, UnitDef>; numbers: Record<string, number>; sizes: Record<string, number>; stopwords: string[]; fillers_cooking?: Record<string, Filler> }

/** ä → ae usw., Kleinbuchstaben, ß → ss */
export const fold = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/é|è/g, 'e');

export interface FoodDB {
  foods: Food[]; byId: Map<string, Food>;
  phrases: Map<string, Food>;          // gefaltete Synonyme (auch mehrwortig)
  maxWords: number;
  unitOf: Map<string, string>;         // Wort → Einheitenschlüssel
  unitG: Record<string, number>;       // Einheitenschlüssel → Gramm (allgemein)
  numbers: Record<string, number>; sizes: Record<string, number>; stop: Set<string>;
  cook: Map<string, Filler>;           // „gebraten“, „in Butter“, „überbacken“ → Fett/Käse dazu
}

let dbP: Promise<FoodDB> | null = null;
export function loadFoods(): Promise<FoodDB> {
  dbP ||= Promise.all([import('../data/foods.json'), import('../data/food-units.json')]).then(([a, b]) => buildDB(a.default as unknown as Food[], b.default as unknown as UnitsFile));
  return dbP;
}

const phraseKey = (s: string) => fold(s).replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Eigene Produkte (gescannt/gespeichert) zusätzlich im Freitext erkennen – sie haben Vorrang vor allgemeinen Einträgen */
export function extendDB(db: FoodDB, extra: Food[]): FoodDB {
  if (!extra.length) return db;
  const phrases = new Map(db.phrases), byId = new Map(db.byId); let maxWords = db.maxWords;
  for (const f of extra) {
    byId.set(f.id, f);
    for (const s of [f.n, ...f.syn]) { const k = phraseKey(s); if (k.length < 3) continue; phrases.set(k, f); maxWords = Math.max(maxWords, k.split(' ').length); }
  }
  return { ...db, phrases, byId, maxWords };
}

export function buildDB(foods: Food[], u: UnitsFile): FoodDB {
  const phrases = new Map<string, Food>(); let maxWords = 1;
  for (const f of foods) for (const s of [f.n, ...f.syn]) {
    const k = phraseKey(s);
    if (!k || phrases.has(k)) continue;
    phrases.set(k, f); maxWords = Math.max(maxWords, k.split(' ').length);
  }
  const unitOf = new Map<string, string>(), unitG: Record<string, number> = {};
  for (const [key, d] of Object.entries(u.units)) { unitG[key] = d.g; for (const n of [key, ...d.names]) unitOf.set(fold(n), key); }
  // Einheiten, die nur bei einzelnen Lebensmitteln vorkommen (z. B. „riegel“, „kugel“), auch erkennen
  for (const f of foods) for (const k of Object.keys(f.units)) if (!unitOf.has(fold(k))) unitOf.set(fold(k), k);
  // Mehrzahl der Einheiten
  for (const [w, k] of [...unitOf]) for (const suf of ['n', 'en', 'e', 's']) if (!unitOf.has(w + suf) && !phrases.has(w + suf)) unitOf.set(w + suf, k);
  for (const [w, k] of [['g', 'g'], ['gr', 'g'], ['gramm', 'g'], ['kg', 'kg'], ['kilo', 'kg'], ['ml', 'ml'], ['l', 'l'], ['liter', 'l'], ['cl', 'cl'], ['dl', 'dl']] as const) unitOf.set(w, k);
  const numbers: Record<string, number> = {}; for (const [k, v] of Object.entries(u.numbers)) numbers[fold(k)] = v;
  const sizes: Record<string, number> = {}; for (const [k, v] of Object.entries(u.sizes)) sizes[fold(k)] = v;
  return { foods, byId: new Map(foods.map(f => [f.id, f])), phrases, maxWords, unitOf, unitG, numbers, sizes, stop: new Set(u.stopwords.map(fold)), cook: new Map(Object.entries(u.fillers_cooking || {}).map(([k, v]) => [fold(k), { ...v, k }])) };
}

const r1 = (x: number) => Math.round(x * 10) / 10;
/** Nährwerte für g Gramm eines Lebensmittels */
export function lineFor(f: Food, g: number): FoodLine {
  const k = g / 100, v = f.per100;
  return { fid: f.id, n: f.n, g: Math.round(g), kcal: Math.round(v.kcal * k), p: r1(v.p * k), c: r1(v.c * k), f: r1(v.f * k), fib: r1((v.fib || 0) * k) };
}

/** Gramm aus Menge + Einheit; null = Einheit passt nicht zum Lebensmittel */
function grams(db: FoodDB, f: Food, q: number | null, unit: string | null, size: number): number {
  const fixed: Record<string, number> = { g: 1, kg: 1000, ml: 1, l: 1000, cl: 10, dl: 100 };
  let g: number;
  if (unit && fixed[unit] != null) g = (q ?? 1) * fixed[unit];
  else if (unit && f.units[unit] != null) g = (q ?? 1) * f.units[unit];
  else if (unit && db.unitG[unit] != null) g = (q ?? 1) * db.unitG[unit];
  else if (q != null) {
    // „3 Eier“: Stück, sonst die Standard-Einheit des Lebensmittels
    // Bruchteile („halbe Pizza“) beziehen sich auf das Ganze, also die Standard-Einheit
    const whole = q < 1 && f.def.u !== 'g' && f.def.u !== 'ml' && f.units[f.def.u] != null;
    // „eine Pizza“ = ganze Pizza (Stück wäre nur ein Pizzastück)
    const u = whole || f.def.u === 'pizza' ? f.def.u : f.units['stück'] != null ? 'stück' : f.def.u;
    g = q * (f.units[u] ?? (u === 'g' || u === 'ml' ? 1 : 100));
    if (u === 'g' || u === 'ml') g = q > 20 ? q : q * 100; // „2 Nudeln“ ergibt keinen Sinn → 2 Portionen à 100 g
  } else {
    const u = f.def.u; g = f.def.q * (f.units[u] ?? (u === 'g' || u === 'ml' ? 1 : 100));
  }
  return g * size;
}

export interface Parsed { items: (FoodLine & { q: string })[]; unknown: string[] }

/** Freitext zerlegen. Erkennt Mengen („3“, „200g“, „eine“, „halbe“), Einheiten („Scheiben“, „EL“, „Glas“), Größen („große“). */
export function parseMeal(db: FoodDB, text: string): Parsed {
  const out: Parsed = { items: [], unknown: [] };
  const norm = fold(text)
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d)\s*\/\s*(\d)/g, (_m, a, b) => String(+a / +b))
    .replace(/½/g, ' 0.5 ').replace(/¼/g, ' 0.25 ')
    .replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[^a-z0-9. ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const tok = norm.split(' ').filter(Boolean);
  let q: number | null = null, unit: string | null = null, size = 1, qText: string[] = [];
  const reset = () => { q = null; unit = null; size = 1; qText = []; };
  for (let i = 0; i < tok.length;) {
    const w = tok[i];
    if (/^\d+(\.\d+)?$/.test(w)) { const prevNum = /^\d/.test(qText[qText.length - 1] || ''); q = q != null && unit == null && prevNum ? q + +w : +w; qText.push(w); i++; continue; }
    // Zubereitung: „gebraten“, „in Butter“, „mit Käse überbacken“ → geschätztes Fett / Käse als eigene Zeile
    let ck: Filler | undefined, ckLen = 0;
    for (let n = Math.min(3, tok.length - i); n >= 1 && !ck; n--) { const f = db.cook.get(tok.slice(i, i + n).join(' ')); if (f) { ck = f; ckLen = n; } }
    if (ck) {
      const label = ck.k || tok.slice(i, i + ckLen).join(' ');
      if (ck.addFatG) { const ff = db.byId.get(ck.fatFood || 'rapsoel') || db.byId.get('rapsoel'); if (ff) out.items.push({ ...lineFor(ff, ck.addFatG), n: `${ff.n} (${label}, geschätzt)`, q: label }); }
      if (ck.addCheeseG) { const ch = db.byId.get('gouda'); if (ch) out.items.push({ ...lineFor(ch, ck.addCheeseG), n: `Käse (${label}, geschätzt)`, q: label }); }
      if (ck.addCarbsG) { const pn = db.byId.get('paniermehl') || db.byId.get('semmelbroesel'); if (pn) out.items.push({ ...lineFor(pn, Math.round(ck.addCarbsG / Math.max(.1, pn.per100.c / 100))), n: `Panade (geschätzt)`, q: label }); }
      i += ckLen; continue;
    }
    // Lebensmittel (längste Wortgruppe zuerst)
    let hit: Food | undefined, len = 0;
    for (let n = Math.min(db.maxWords, tok.length - i); n >= 1 && !hit; n--) {
      const ph = tok.slice(i, i + n).join(' ');
      const f = db.phrases.get(ph);
      if (f) { hit = f; len = n; }
    }
    if (!hit && !db.unitOf.has(w) && db.numbers[w] == null && db.sizes[w] == null && !db.stop.has(w) && w.length >= 4) {
      // Mehrzahl / Zusammensetzungen: „Vollkorntoasts“ → „toast“
      for (const cand of [w.replace(/(en|n|s|e)$/, ''), w.replace(/(chen|lein)$/, '')]) { const f = db.phrases.get(cand); if (f) { hit = f; len = 1; break; } }
      if (!hit) for (let cut = 1; cut <= w.length - 4 && !hit; cut++) { const f = db.phrases.get(w.slice(cut)) || db.phrases.get(w.slice(cut).replace(/(en|n|s|e)$/, '')); if (f) { hit = f; len = 1; } }
    }
    if (hit) {
      let used = tok.slice(i, i + len).join(' ');
      // Menge dahinter: „Haferflocken 80 g“ (nur wenn danach kein neues Lebensmittel mit dieser Menge beginnt)
      const n1 = tok[i + len], u1 = tok[i + len + 1], n2 = tok[i + len + 2];
      if (q == null && unit == null && n1 && /^\d+(\.\d+)?$/.test(n1) && u1 && ['g', 'kg', 'ml', 'l', 'cl', 'dl'].includes(db.unitOf.get(u1) || '') && !(n2 && (db.phrases.has(n2) || db.phrases.has(n2.replace(/(en|n|s|e)$/, ''))))) {
        q = +n1; unit = db.unitOf.get(u1)!; used += ` ${n1} ${u1}`; len += 2;
      }
      const g = grams(db, hit, q, unit, size);
      const ln = lineFor(hit, g);
      const prev = out.items[out.items.length - 1];
      // „Rührei aus 4 Eiern“, „Omelett aus 3 Eiern“: die Zutat bestimmt die Menge des Gerichts, wird aber nicht doppelt gezählt
      if (prev && tok[i - qText.length - 1] === 'aus' && qText.length && prev.fid && prev.fid !== hit.id) {
        const pf = db.byId.get(prev.fid)!;
        out.items[out.items.length - 1] = { ...lineFor(pf, Math.round(g * 1.1)), q: `${prev.q} aus ${[...qText, used].join(' ')}` };
      } else out.items.push({ ...ln, q: [...qText, used].join(' ') });
      reset(); i += len; continue;
    }
    if (db.numbers[w] != null) {
      // „ein paar“, „eine halbe“ → Zahlen verrechnen
      const v = db.numbers[w];
      if (w === 'paar' && q != null) q = 3; else if (v < 1 && q != null) q = q * v; else q = v;
      qText.push(w); i++; continue;
    }
    if (db.unitOf.has(w)) { unit = db.unitOf.get(w)!; qText.push(w); i++; continue; }
    if (db.sizes[w] != null) { size *= db.sizes[w]; qText.push(w); i++; continue; }
    if (!db.stop.has(w) && w.length > 2 && !/^\d/.test(w)) out.unknown.push(w);
    i++;
  }
  return out;
}

export const sum = (xs: FoodLine[]) => xs.reduce((a, x) => ({ kcal: a.kcal + x.kcal, p: a.p + x.p, c: a.c + x.c, f: a.f + x.f, fib: a.fib + (x.fib || 0) }), { kcal: 0, p: 0, c: 0, f: 0, fib: 0 });

/** Suche in der Tabelle (für „Lebensmittel hinzufügen“) */
export function searchFoods(db: FoodDB, q: string, n = 12): Food[] {
  const s = fold(q).trim(); if (!s) return [];
  const score = (f: Food) => {
    let best = 0;
    for (const t of [f.n, ...f.syn]) { const x = fold(t); if (x === s) best = Math.max(best, 100); else if (x.startsWith(s)) best = Math.max(best, 60 - x.length / 10); else if (x.includes(s)) best = Math.max(best, 30 - x.length / 10); }
    return best;
  };
  return db.foods.map(f => [f, score(f)] as const).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
}

/** Mahlzeit nach Uhrzeit vorschlagen */
export const mealTypeAt = (hm: string): MealType => { const h = +hm.slice(0, 2); return h < 11 ? 'frueh' : h < 15 ? 'mittag' : h >= 17 && h < 22 ? 'abend' : 'snack'; };
export const MEAL_T: Record<MealType, string> = { frueh: 'Frühstück', mittag: 'Mittagessen', abend: 'Abendessen', snack: 'Snack' };

/** Alter in Jahren aus „YYYY-MM-DD“ */
export const ageOf = (geb?: string, at = new Date()) => { if (!geb) return null; const [y, m, d] = geb.split('-').map(Number); let a = at.getFullYear() - y; if (at.getMonth() + 1 < m || (at.getMonth() + 1 === m && at.getDate() < d)) a--; return a; };

/**
 * Tagesziele: Grundumsatz nach Mifflin-St Jeor × Aktivitätsfaktor (PAL), dann je nach Ziel ±.
 * Eiweiß 1,6–2,2 g/kg für Kraftsportler (ISSN Position Stand 2017) → 1,8 g/kg, bei Definition 2,0 g/kg.
 * Fett ca. 25–30 % der Energie, Rest Kohlenhydrate. Eigene Werte (foodGoals) haben Vorrang.
 */
export function goals(body: Body | undefined, age: number | null, own?: FoodGoals) {
  const b = body || {};
  let kcal = 2600, p = 130;
  const ok = b.kg && b.cm && age != null;
  if (ok) {
    const bmr = 10 * b.kg! + 6.25 * b.cm! - 5 * age! + (b.sex === 'w' ? -161 : 5);
    const tdee = bmr * (b.pal || 1.7);
    kcal = Math.round((tdee + (b.goal === 'aufbau' ? 300 : b.goal === 'definition' ? -400 : 0)) / 10) * 10;
    p = Math.round(b.kg! * (b.goal === 'definition' ? 2.0 : 1.8));
  }
  const f = Math.round(kcal * 0.28 / 9);
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
  return { kcal: own?.kcal || kcal, p: own?.p || p, c: own?.c || c, f: own?.f || f, computed: !!ok };
}
