// Markenprodukte: Offline-Liste beliebter deutscher Produkte + Open Food Facts (Barcode und Suche) + eigene Produkte.
// Daten von Open Food Facts stehen unter der Open Database License (ODbL), © Open-Food-Facts-Mitwirkende.
import type { Product } from './types';
import { fold, type Food } from './food';

export type PInfo = Omit<Product, 'id' | 'k' | 'upd' | 'del' | 'dirty' | 'used'> & { scans?: number; incomplete?: boolean };
type Row = [string, string, string, string, number, number, number, number, number, number, number, number, number, number, number];

let brandsP: Promise<PInfo[]> | null = null;
/** Beliebte Produkte aus Deutschland (offline, ca. 10 000+) */
export function loadBrands(): Promise<PInfo[]> {
  // [code, name, marke, menge, packung g, portion g, kcal, eiweiß, kh, fett, ballast, zucker, salz, ml(0/1), scans]
  // als eigene Datei (?url): wird erst bei Bedarf geladen und dann vom Service Worker offline gehalten
  return brandsP ??= import('../data/produkte-de.json?url').then(m => fetch(m.default)).then(r => { if (!r.ok) throw new Error('Produktliste nicht geladen'); return r.json(); }).then((rows: Row[]) => rows.map(r => ({
    code: r[0], n: r[1], b: r[2] || undefined, qty: r[3] || undefined, pkg: r[4] || undefined, srv: r[5] || undefined,
    per100: { kcal: r[6], p: r[7], c: r[8], f: r[9], fib: r[10], sug: r[11], salt: r[12] }, ml: !!r[13], scans: r[14], src: 'off' as const,
  }))).catch(e => { brandsP = null; throw e; });
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const HAY = new WeakMap<object, string>();
const hay = (p: { n: string; b?: string }) => { let h = HAY.get(p); if (h == null) { h = ' ' + fold(`${p.n} ${p.b || ''}`).replace(/[^a-z0-9]+/g, ' ') + ' '; HAY.set(p, h); } return h; };

/** Suche in Offline-Liste und eigenen Produkten */
export function searchProducts(list: PInfo[], q: string, n = 20): PInfo[] {
  const s = fold(q).replace(/[^a-z0-9]+/g, ' ').trim(); if (s.length < 2) return [];
  const words = s.split(' ');
  const out: [number, PInfo][] = [];
  for (const p of list) {
    const h = hay(p);
    if (!words.every(w => h.includes(w))) continue;
    const name = fold(p.n), brand = fold(p.b || '');
    let sc = Math.log10((p.scans || 0) + 1) * 4;
    if (name.startsWith(s) || `${brand} ${name}`.startsWith(s)) sc += 12;
    if (words.every(w => h.includes(' ' + w))) sc += 6; // ganze Wortanfänge
    if (brand && words.some(w => brand.startsWith(w))) sc += 3;
    sc -= name.length / 40;
    out.push([sc, p]);
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
}

/** Prüfziffer von EAN-8 / UPC-A / EAN-13 / GTIN-14 */
export function validEan(code: string) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const d = code.split('').map(Number), check = d.pop()!;
  const sum = d.reverse().reduce((a, x, i) => a + x * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

const num = (v: unknown) => { const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : typeof v === 'number' ? v : NaN; return isFinite(n) ? n : undefined; };
const cleanBrand = (b: unknown) => {
  const first = (Array.isArray(b) ? b[0] : typeof b === 'string' ? b.split(',')[0] : '') as string;
  const x = (first || '').replace(/^[a-z]{2}:/, '').trim();
  return x ? (x === x.toLowerCase() ? x.replace(/(^|[\s-])(\p{L})/gu, (_m, a, c) => a + c.toUpperCase()) : x) : undefined;
};

/** Open-Food-Facts-Datensatz → PInfo (null, wenn gar keine Nährwerte da sind) */
export function fromOff(h: Record<string, unknown>): PInfo | null {
  const nm = (h.nutriments || {}) as Record<string, unknown>;
  let kcal = num(nm['energy-kcal_100g']);
  const kj = num(nm['energy-kj_100g']) ?? num(nm['energy_100g']);
  if (kcal == null && kj != null) kcal = kj / 4.184;
  const p = num(nm['proteins_100g']), c = num(nm['carbohydrates_100g']), f = num(nm['fat_100g']);
  const name = String(h.product_name_de || h.product_name || h.generic_name_de || h.generic_name || '').trim();
  if (!name && kcal == null) return null;
  const qty = typeof h.quantity === 'string' ? h.quantity.trim() : undefined;
  const unit = String(h.product_quantity_unit || '').toLowerCase();
  const ml = unit === 'ml' || (!unit && !!qty && /\d\s*(ml|cl|l)\b/i.test(qty) && !/\d\s*(g|kg)\b/i.test(qty));
  const pkg = num(h.product_quantity), srv = num(h.serving_quantity);
  return {
    code: String(h.code || ''), n: name ? name[0].toUpperCase() + name.slice(1) : 'Unbenanntes Produkt', b: cleanBrand(h.brands), qty,
    pkg: pkg && pkg > 0 && pkg < 20000 ? r1(pkg) : undefined, srv: srv && srv > 0 && srv < 3000 ? r1(srv) : undefined, ml,
    per100: { kcal: Math.round(kcal ?? 0), p: r1(p ?? 0), c: r1(c ?? 0), f: r1(f ?? 0), fib: r1(num(nm['fiber_100g']) ?? 0), sug: num(nm['sugars_100g']) != null ? r1(num(nm['sugars_100g'])!) : undefined, salt: num(nm['salt_100g']) != null ? r1(num(nm['salt_100g'])!) : undefined },
    img: typeof h.image_front_small_url === 'string' ? h.image_front_small_url : undefined,
    src: 'off', incomplete: kcal == null || p == null || c == null || f == null,
  };
}

const FIELDS = 'code,product_name,product_name_de,generic_name_de,generic_name,brands,quantity,product_quantity,product_quantity_unit,serving_quantity,nutriments,image_front_small_url';

/** Barcode bei Open Food Facts nachschlagen. null = unbekannt. Wirft bei Netzfehler. */
export async function offLookup(code: string): Promise<PInfo | null> {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}?lc=de&fields=${FIELDS}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Open Food Facts antwortet nicht (' + r.status + ')');
  const d = await r.json();
  if (d.status !== 1 || !d.product) return null;
  return fromOff({ ...d.product, code });
}

const cache = new Map<string, PInfo[]>();
/** Volltextsuche bei Open Food Facts (Deutschland bevorzugt). Höchstens ca. 10 Anfragen pro Minute! */
export async function offSearch(q: string): Promise<PInfo[]> {
  const key = fold(q).trim();
  if (cache.has(key)) return cache.get(key)!;
  const go = async (qq: string) => {
    const r = await fetch('https://search.openfoodfacts.org/search?' + new URLSearchParams({ q: qq, langs: 'de', page_size: '25', sort_by: '-unique_scans_n', fields: FIELDS }));
    if (r.status === 429) throw new Error('Zu viele Suchen – kurz warten');
    if (!r.ok) throw new Error('Online-Suche gerade nicht erreichbar');
    const d = await r.json();
    return ((d.hits || []) as Record<string, unknown>[]).map(fromOff).filter((x): x is PInfo => !!x && !!x.code && !x.incomplete);
  };
  const safe = q.replace(/["\\:()]/g, ' ').trim();
  let res = await go(`${safe} AND countries:"en:germany"`);
  if (res.length < 3) res = [...res, ...(await go(safe)).filter(x => !res.some(y => y.code === x.code))];
  cache.set(key, res);
  return res;
}

/** Plausibilität: passen Kalorien zu den Makros? (Etikett-Fehler erkennen) */
export function plausible(p: PInfo['per100']) {
  const calc = 4 * p.p + 4 * p.c + 9 * p.f + 2 * (p.fib || 0);
  return p.kcal < 15 ? calc < 30 : Math.abs(calc - p.kcal) <= Math.max(25, p.kcal * 0.2);
}

export const pName = (p: { n: string; b?: string }) => p.b && !fold(p.n).includes(fold(p.b)) ? `${p.n} (${p.b})` : p.n;

/** Als Food-Objekt, damit die Mengen- und Nährwertrechnung dieselbe ist wie für normale Lebensmittel */
export function toFood(p: PInfo): Food {
  const units: Record<string, number> = {};
  if (p.srv) { units.portion = p.srv; units['stück'] = p.srv; }
  if (p.pkg) units.packung = p.pkg;
  return { id: 'off:' + p.code, n: pName(p), cat: 'Marke', syn: [], ml: p.ml, per100: { kcal: p.per100.kcal, p: p.per100.p, c: p.per100.c, f: p.per100.f, fib: p.per100.fib }, units, def: p.srv ? { u: 'portion', q: 1 } : { u: p.ml ? 'ml' : 'g', q: 100 }, src: p.src === 'off' ? 'Open Food Facts' : 'eigene Angabe' };
}
