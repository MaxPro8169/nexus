// Daten von außen holen (Supabase Edge Function), weil der Browser fremde Seiten nicht direkt lesen darf:
// { action: 'news' }          → Schlagzeilen (Tagesschau, rbb24, kicker Handball) als RSS
// { action: 'ical', url }     → Termine aus deinem privaten Google-Kalender-Link (iCal)
// { action: 'handball' }      → Spiele, Ergebnisse und Tabelle deiner Teams von nuLiga neu laden
// POST mit Header x-cron-key  → dasselbe automatisch (pg_cron, morgens und abends)
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { ical } from './ical.ts';
import { refresh, type HB } from './nuliga.ts';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-key', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const FEEDS: [string, string][] = [
  ['de', 'https://www.tagesschau.de/inland/index~rss2.xml'],
  ['pol', 'https://www.tagesschau.de/inland/innenpolitik/index~rss2.xml'],
  ['pol', 'https://www.tagesschau.de/ausland/index~rss2.xml'],
  ['lokal', 'https://www.rbb24.de/aktuell/index.xml/feed=rss.xml'],
  ['sport', 'https://newsfeed.kicker.de/news/handball'],
];
const ent = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const tagOf = (x: string, t: string) => { const m = new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>', 'i').exec(x); return m ? ent(m[1]) : ''; };

async function news() {
  const out: { t: string; u: string; s: string; sum: string; c: string; at: string }[] = [];
  await Promise.all(FEEDS.map(async ([c, url]) => {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Nexus-App/1.0 (RSS)' }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) return;
      const xml = await r.text();
      const src = new URL(url).hostname.replace(/^www\.|^newsfeed\./, '');
      for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
        const it = m[0];
        const u = tagOf(it, 'link');
        if (!/^https:\/\//.test(u)) continue;
        out.push({ t: tagOf(it, 'title').slice(0, 200), u, s: src, sum: tagOf(it, 'description').slice(0, 280), c, at: new Date(tagOf(it, 'pubDate') || Date.now()).toISOString() });
        if (out.filter(x => x.c === c).length >= 15) break;
      }
    } catch { /* Quelle gerade nicht erreichbar */ }
  }));
  const seen = new Set<string>();
  return out.filter(x => !seen.has(x.u) && seen.add(x.u)).sort((a, b) => b.at.localeCompare(a.at));
}

/* ---------- Handball ---------- */
function berlinNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}` };
}
/** Liest ref_handball des Besitzers, lädt nuLiga neu und speichert das Ergebnis zurück (Sync verteilt es auf alle Geräte). */
async function handball(db: SupabaseClient, userId: string) {
  const { data: row, error } = await db.from('items').select('data').eq('user_id', userId).eq('id', 'ref_handball').maybeSingle();
  if (error) throw new Error('Daten nicht lesbar');
  const data = (row?.data || { id: 'ref_handball', k: 'ref', key: 'handball', val: {} }) as { val?: HB };
  const now = berlinNow();
  const val = await refresh(data.val || {}, now.date, now.hm);
  const { error: e2 } = await db.from('items').upsert({ user_id: userId, id: 'ref_handball', k: 'ref', data: { ...data, id: 'ref_handball', k: 'ref', key: 'handball', val }, upd: Date.now(), del: false }, { onConflict: 'user_id,id' });
  if (e2) throw new Error('Speichern fehlgeschlagen');
  return val;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const cron = req.headers.get('x-cron-key');
  if (cron) {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const cfg = async (key: string) => (await admin.from('app_config').select('value').eq('key', key).maybeSingle()).data?.value as string | undefined;
    if (cron !== (await cfg('cron_key'))) return json({ error: 'Kein Zugriff' }, 403);
    const owner = await cfg('owner');
    if (!owner) return json({ note: 'kein Besitzer' });
    try { const v = await handball(admin, owner); return json({ ok: true, games: v.games?.length || 0, err: v.err }); }
    catch (e) { return json({ error: (e as Error).message }, 500); }
  }
  const auth = req.headers.get('Authorization') || '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY') || req.headers.get('apikey') || '', { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: u } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
  if (!u?.user) return json({ error: 'Nicht angemeldet' }, 401);
  const { data: owner } = await sb.rpc('nexus_is_owner');
  if (owner !== true) return json({ error: 'Kein Zugriff' }, 403);
  let body: { action?: string; url?: string };
  try { body = await req.json(); } catch { return json({ error: 'Ungültige Anfrage' }, 400); }
  try {
    if (body.action === 'news') return json({ at: new Date().toISOString(), items: await news() });
    if (body.action === 'ical' && body.url) return json({ at: new Date().toISOString(), ev: await ical(body.url) });
    if (body.action === 'handball') return json({ hb: await handball(sb, u.user.id) });
    return json({ error: 'Unbekannte Aktion' }, 400);
  } catch (e) { return json({ error: (e as Error).message }, 400); }
});
