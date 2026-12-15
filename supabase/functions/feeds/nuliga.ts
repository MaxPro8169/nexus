// Handball-Daten von nuLiga (öffentliche Staffelseiten) lesen: Tabelle, Spielplan und Ergebnisse.
// Welche Mannschaften gelesen werden, steht NICHT im Code, sondern in deinen privaten Daten (ref "handball").

export type Team = { id: string; n: string; l?: string; u?: string; g?: string };
export type Game = { team: string; d: string; h: string; home: string; away: string; hall?: string; note?: string };
export type Result = { team: string; d: string; home: string; away: string; r: string };
export type HB = { at?: string; atH?: string; teams?: Team[]; games?: Game[]; results?: Result[]; table?: { team: string; rows: (string | number)[][] }; tables?: { team: string; rows: (string | number)[][] }[]; err?: string[] };

// Kein eigener User-Agent: nuLiga (Akamai) lehnt unbekannte Browser-Kennungen ab, die Standardkennung von Deno geht.

const text = (s: string) => s
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

/** Alle Tabellen mit class="result-set" als Zeilen aus Zellentexten */
export function tables(html: string): string[][][] {
  const out: string[][][] = [];
  for (const tb of html.matchAll(/<table[^>]*class="result-set"[^>]*>([\s\S]*?)<\/table>/gi)) {
    const rows: string[][] = [];
    for (const tr of tb[1].matchAll(/<tr[\s>][\s\S]*?<\/tr>/gi)) rows.push([...tr[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => text(c[1])));
    out.push(rows);
  }
  return out;
}

/** Nur nuLiga-Seiten über https zulassen */
export function okUrl(u?: string) {
  if (!u) return null;
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && /(^|\.)liga\.nu$/.test(x.hostname) && x.pathname.includes('/nuLiga') ? x : null;
  } catch { return null; }
}

async function get(u: URL) {
  const r = await fetch(u, { headers: { 'Accept-Language': 'de-DE' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('nuLiga antwortet mit ' + r.status);
  return await r.text();
}

const isoDate = (s: string) => { const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };

/** Tabelle (erste result-set-Tabelle mit Spalte "Rang") */
export function standings(html: string): (string | number)[][] {
  const t = tables(html).find(rows => rows[0]?.includes('Rang') && rows[0]?.includes('Mannschaft'));
  if (!t) return [];
  const head = t[0], ix = (n: string) => head.indexOf(n);
  const iR = ix('Rang'), iN = ix('Mannschaft'), iB = ix('Begegnungen'), iT = ix('Tore'), iP = ix('Punkte');
  return t.slice(1).filter(r => r[iN]).map(r => r.length >= head.length
    ? [+r[iR] || r[iR], r[iN], +r[iB] || 0, r[iT] || '', r[iP] || '']
    : [+r[iR] || r[iR], r[iN], '', '', (r[iN + 2] || r[iN + 1] || '').replace(/^zurückgezogen.*/i, 'zurückgezogen')]);
}

/** Spielplan (Tabelle mit Heim-/Gastmannschaft); Tag und Datum stehen nur in der ersten Zeile eines Tages */
export function meetings(html: string) {
  const t = tables(html).find(rows => rows[0]?.includes('Heimmannschaft'));
  if (!t) return [];
  const head = t[0], iD = head.indexOf('Datum'), iZ = head.indexOf('Zeit'), iH = head.indexOf('Heimmannschaft'), iG = head.indexOf('Gastmannschaft');
  let day = '';
  const out: { d: string; h: string; flag: string; home: string; away: string; r: string }[] = [];
  for (const r of t.slice(1)) {
    if (r.length < iG + 1) continue;
    if (r[iD]) day = isoDate(r[iD]) || day;
    const z = /^(\d{1,2}:\d{2})\s*(.*)$/.exec(r[iZ] || '');
    if (!day || !r[iH] || !r[iG]) continue;
    out.push({ d: day, h: z ? z[1].padStart(5, '0') : '', flag: z ? z[2].trim() : (r[iZ] || ''), home: r[iH], away: r[iG], r: r[iG + 1] || '' });
  }
  return out;
}

/** Link "Spielplan (Gesamt)" auf der Staffelseite finden */
function fullPlan(html: string, base: URL) {
  const m = /href="([^"]*displayDetail=meetings[^"]*)"/i.exec(html);
  return m ? new URL(m[1].replace(/&amp;/g, '&'), base) : null;
}

/** Ein Team aktualisieren. g = Staffelseite (groupPage); sonst u, falls das schon eine Staffelseite ist. */
export async function team(t: Team, today: string) {
  const u = okUrl(t.g) || okUrl(t.u);
  if (!u || !/groupPage/.test(u.pathname)) throw new Error(`${t.n}: kein Link zur Staffelseite (groupPage)`);
  const page = await get(u);
  const rows = standings(page);
  const planUrl = /displayDetail=meetings/.test(u.search) ? u : fullPlan(page, u);
  const plan = planUrl ? meetings(planUrl === u ? page : await get(planUrl)) : meetings(page);
  const mine = plan.filter(x => x.home === t.n || x.away === t.n);
  if (!mine.length && !rows.length) throw new Error(`${t.n}: nichts gefunden – Seite hat sich vielleicht geändert`);
  const games: Game[] = [], results: Result[] = [];
  for (const x of mine) {
    if (/^\d+:\d+$/.test(x.r)) results.push({ team: t.id, d: x.d, home: x.home, away: x.away, r: x.r });
    else if (x.d >= today) games.push({ team: t.id, d: x.d, h: x.h, home: x.home, away: x.away, ...(/v/.test(x.flag) ? { note: 'verlegt' } : {}) });
  }
  return { games, results, rows };
}

/** Alle Teams neu laden. Bei Fehlern bleiben die alten Daten des Teams erhalten. */
export async function refresh(old: HB, today: string, hm: string): Promise<HB> {
  const teams = old.teams || [];
  const err: string[] = [];
  let games: Game[] = [], results: Result[] = [];
  const tbls: { team: string; rows: (string | number)[][] }[] = [];
  let ok = 0;
  for (const t of teams) {
    try {
      const r = await team(t, today);
      // Halle aus den alten Daten übernehmen, falls dort eingetragen
      for (const g of r.games) { const o = (old.games || []).find(x => x.team === t.id && x.d === g.d && x.home === g.home && x.away === g.away); if (o?.hall) g.hall = o.hall; }
      games.push(...r.games); results.push(...r.results);
      if (r.rows.length) tbls.push({ team: t.id, rows: r.rows });
      ok++;
    } catch (e) {
      err.push((e as Error).message);
      games.push(...(old.games || []).filter(x => x.team === t.id && x.d >= today));
      results.push(...(old.results || []).filter(x => x.team === t.id));
      const ot = (old.tables || (old.table ? [old.table] : [])).find(x => x.team === t.id);
      if (ot) tbls.push(ot);
    }
  }
  if (!ok) throw new Error(err.join(' · ') || 'Keine Mannschaften eingetragen');
  games = games.sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h));
  results = results.sort((a, b) => b.d.localeCompare(a.d)).slice(0, 40);
  const out: HB = { ...old, at: today, atH: hm, games, results, tables: tbls, table: tbls[0] };
  if (err.length) out.err = err; else delete out.err;
  return out;
}
