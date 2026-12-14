// Daten von außen holen (Supabase Edge Function), weil der Browser fremde Seiten nicht direkt lesen darf:
// { action: 'news' }          → Schlagzeilen (Tagesschau, rbb24, kicker Handball) als RSS
// { action: 'ical', url }     → Termine aus deinem privaten Google-Kalender-Link (iCal)
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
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

/* ---------- iCal (Google Kalender „Privatadresse im iCal-Format“) ---------- */
function icsDate(v: string, _params: string): { d: string; h: string } {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?/.exec(v);
  if (!m) return { d: '', h: '' };
  if (!m[4]) return { d: `${m[1]}-${m[2]}-${m[3]}`, h: '' }; // ganztägig
  if (!m[6]) return { d: `${m[1]}-${m[2]}-${m[3]}`, h: `${m[4]}:${m[5]}` }; // Ortszeit (TZID, meist Europe/Berlin)
  const date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])); // UTC → Berlin
  const p = Object.fromEntries(new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date).map(x => [x.type, x.value]));
  return { d: `${p.year}-${p.month}-${p.day}`, h: `${p.hour}:${p.minute}` };
}
async function ical(url: string) {
  if (!/^https:\/\/calendar\.google\.com\/calendar\/ical\/.+\.ics$/i.test(url) && !/^https:\/\/[^/]+\/.+\.ics(\?.*)?$/i.test(url)) throw new Error('Bitte den iCal-Link (endet auf .ics) einfügen');
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('Kalender nicht erreichbar (' + r.status + ')');
  const txt = (await r.text()).replace(/\r?\n[ \t]/g, '');
  const now = new Date(), from = new Date(now.getTime() - 7 * 864e5), to = new Date(now.getTime() + 120 * 864e5);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  const ev: { d: string; h: string; e?: string; t: string; p?: string }[] = [];
  for (const b of txt.matchAll(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/g)) {
    const lines = b[1].split(/\r?\n/);
    const get = (k: string) => { const l = lines.find(x => x.startsWith(k + ':') || x.startsWith(k + ';')); if (!l) return null; const i = l.indexOf(':'); return { params: l.slice(0, i), v: l.slice(i + 1) }; };
    const st = get('DTSTART'); if (!st) continue;
    const s = icsDate(st.v, st.params), en = get('DTEND');
    const t = (get('SUMMARY')?.v || '(ohne Titel)').replace(/\\,/g, ',').replace(/\\n/g, ' ').replace(/\\;/g, ';');
    const p = get('LOCATION')?.v.replace(/\\,/g, ',').replace(/\\n/g, ' ');
    const rr = get('RRULE')?.v;
    const add = (d: string) => { if (d >= iso(from) && d <= iso(to)) ev.push({ d, h: s.h, e: en ? icsDate(en.v, en.params).h : undefined, t, p }); };
    if (rr && /FREQ=WEEKLY/.test(rr)) { // wöchentliche Serien (häufigster Fall)
      const until = /UNTIL=(\d{8})/.exec(rr)?.[1];
      const end = until ? `${until.slice(0, 4)}-${until.slice(4, 6)}-${until.slice(6, 8)}` : iso(to);
      const step = Number(/INTERVAL=(\d+)/.exec(rr)?.[1] || 1) * 7;
      for (let d = new Date(s.d + 'T12:00:00Z'); iso(d) <= end && d <= to; d = new Date(d.getTime() + step * 864e5)) add(iso(d));
    } else add(s.d);
  }
  return ev.sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h)).slice(0, 800);
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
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
    return json({ error: 'Unbekannte Aktion' }, 400);
  } catch (e) { return json({ error: (e as Error).message }, 400); }
});
