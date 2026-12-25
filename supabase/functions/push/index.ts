// Mitteilungen (Supabase Edge Function). Läuft jede Minute über pg_cron.
// GET  ?vapid=1  → öffentlicher Schlüssel für das Push-Abo in der App
// POST (Header x-cron-key) → fällige Erinnerungen, Training, Termine, Geburtstage, Morgen-Überblick senden
// POST {test:true} mit Anmeldung → Testmitteilung an die eigenen Geräte
// POST {action:'brief_key'} mit Anmeldung (nur Besitzer) → neuen Schlüssel fürs Morgenbriefing erzeugen (wird nur einmal angezeigt)
// POST (Header x-briefing-key) {date, html, points} → Morgenbriefing speichern und an alle Geräte melden
import * as webpush from 'npm:web-push@4.0.0';
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-briefing-key', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

async function cfg(key: string) { const { data } = await admin.from('app_config').select('value').eq('key', key).maybeSingle(); return data?.value as string | undefined; }
const setCfg = (key: string, value: string) => admin.from('app_config').upsert({ key, value });

async function vapid() {
  let pub = await cfg('vapid_public'), priv = await cfg('vapid_private');
  if (!pub || !priv) {
    const k = webpush.generateVAPIDKeys();
    await setCfg('vapid_public', k.publicKey); await setCfg('vapid_private', k.privateKey);
    pub = k.publicKey; priv = k.privateKey;
  }
  return { publicKey: pub, privateKey: priv };
}

type Sub = { endpoint: string; sub: { endpoint: string; keys: { p256dh: string; auth: string } } };
async function sendAll(userId: string, msg: { title: string; body: string; tag?: string; url?: string }) {
  const { data: subs } = await admin.from('push_subs').select('endpoint, sub').eq('user_id', userId);
  const v = await vapid();
  let ok = 0;
  for (const s of (subs || []) as Sub[]) {
    try {
      const det = webpush.generateRequestDetails(s.sub, JSON.stringify(msg), { vapidDetails: { subject: 'mailto:nexus-app@users.noreply.github.com', publicKey: v.publicKey, privateKey: v.privateKey }, TTL: 3600, urgency: 'high' });
      const r = await fetch(det.endpoint, { method: det.method, headers: det.headers as Record<string, string>, body: det.body });
      if (r.status === 404 || r.status === 410) await admin.from('push_subs').delete().eq('endpoint', s.endpoint);
      else if (r.ok) ok++;
      else console.warn('Push abgelehnt', r.status, await r.text());
    } catch (e) { console.warn('Push-Fehler', e); }
  }
  return ok;
}

/* ---------- Berliner Zeit ---------- */
function berlin(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  const wd = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'].indexOf(p.weekday.replace('.', ''));
  return { date: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}`, min: +p.hour * 60 + +p.minute, wd: wd === 0 ? 7 : wd };
}
// Schulfreie Tage aus dem öffentlichen Repo; ohne Antwort gilt der normale Stundenplan.
async function freeDay(day: string): Promise<string | undefined> {
  try {
    const l = await (await fetch('https://raw.githubusercontent.com/MaxPro8169/nexus/main/src/data/frei.json', { signal: AbortSignal.timeout(5000) })).json() as { n: string; von: string; bis: string; art: string }[];
    const hit = l.filter(f => f.von <= day && day <= f.bis);
    return (hit.find(f => f.art === 'feiertag') || hit[0])?.n;
  } catch (e) { console.warn('Ferien nicht geladen', e); return undefined; }
}
const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + (m || 0); };

type Row = { id: string; k: string; data: Record<string, any>; upd: number };
async function run() {
  const owner = await cfg('owner');
  if (!owner) return { sent: 0, note: 'kein Besitzer' };
  const now = berlin();
  const { data: rows } = await admin.from('items').select('id,k,data,upd').eq('user_id', owner).eq('del', false).in('k', ['rem', 'settings', 'training', 'event', 'bday', 'task', 'deadline']);
  const items = (rows || []) as Row[];
  // deno-lint-ignore no-explicit-any
  const of = (k: string): any[] => items.filter(r => r.k === k).map(r => ({ ...r.data, id: r.id }));
  const settings = of('settings')[0] || {};
  let sent = 0;

  // Erinnerungen
  const nowIso = Date.now();
  for (const r of of('rem')) {
    if (r.sent || !r.at) continue;
    const at = Date.parse(r.at);
    if (!(at <= nowIso + 30_000)) continue;
    if (nowIso - at < 6 * 3600_000) sent += await sendAll(owner, { title: '⏰ Erinnerung', body: r.t, tag: 'rem-' + r.id, url: '#/aufgaben' });
    const row = items.find(x => x.id === r.id)!;
    await admin.from('items').update({ data: { ...row.data, sent: true }, upd: Date.now() }).eq('user_id', owner).eq('id', r.id);
  }

  // Tageshinweise (je Tag nur einmal)
  const sentKey = 'sent_' + now.date;
  const done = new Set<string>(JSON.parse((await cfg(sentKey)) || '[]'));
  const once = async (key: string, title: string, body: string, url = '#/cockpit') => { if (done.has(key)) return; done.add(key); sent += await sendAll(owner, { title, body, tag: key, url }); };
  const trainOff = settings.trainOff || {};
  if (settings.notifyTraining !== false && !trainOff[now.date]) for (const t of of('training')) {
    if (t.wd !== now.wd || !t.from) continue;
    const diff = toMin(t.from) - now.min;
    if (diff <= 60 && diff > 50) await once('tr' + t.id, t.coach ? 'D-Jugend in 1 Stunde' : 'Training in 1 Stunde', `${t.t} um ${t.from}${t.where ? ' in ' + t.where : ''}. Sachen gepackt?`, '#/handball');
  }
  for (const e of of('event')) {
    if (e.date !== now.date || !e.time) continue;
    const diff = toMin(e.time) - now.min;
    if (diff <= 15 && diff > 5) await once('ev' + e.id, 'Gleich: ' + e.title, `Um ${e.time}${e.place ? ' · ' + e.place : ''}`, '#/kalender');
  }
  const md = now.date.slice(5);
  if (now.min >= 8 * 60) for (const b of of('bday')) if (b.md === md) await once('bd' + b.id, '🎂 Geburtstag', `Heute hat ${b.name} Geburtstag. Gratulieren nicht vergessen!`);
  if (now.min >= 9 * 60) for (const d of of('deadline')) if (d.d === now.date) await once('dl' + d.id, 'Frist heute', d.t);

  // Morgen-Überblick
  const mt = settings.morningTime || (now.wd <= 5 ? '06:40' : '09:00');
  if (settings.morningPush !== false && now.min >= toMin(mt) && now.min < toMin(mt) + 30 && !done.has('morning')) {
    const parts: string[] = [];
    const tt = settings.tt;
    const free = await freeDay(now.date);
    if (free) parts.push('Schulfrei: ' + free);
    else if (tt && now.wd <= 5) {
      let cells = tt.cells || {};
      if (tt.ab && tt.anchor) {
        const mon = (s: string) => { const d = new Date(s + 'T12:00:00Z'); const w = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() - w + 1); return d.getTime(); };
        const n = Math.round((mon(now.date) - mon(tt.anchor)) / 864e5 / 7);
        const w = Math.abs(n) % 2 === 0 ? (tt.anchorW || 'A') : (tt.anchorW === 'B' ? 'A' : 'B');
        if (w === 'B') cells = tt.cellsB || {};
      }
      const lessons = (tt.times || []).map((tm: { s: string }, i: number) => ({ c: cells[now.wd + '-' + (i + 1)], s: tm.s })).filter((x: { c?: { f?: string } }) => x.c?.f);
      if (lessons.length) parts.push(`Schule ab ${lessons[0].s}: ${[...new Set(lessons.map((x: { c: { f: string } }) => x.c.f))].join(', ')}`);
    }
    const evs = of('event').filter(e => e.date === now.date).sort((a, b) => (a.time || '').localeCompare(b.time || '')).map(e => (e.time ? e.time + ' ' : '') + e.title);
    const tr = trainOff[now.date] ? [] : of('training').filter(t => t.wd === now.wd).map(t => t.from + ' ' + t.t);
    if (evs.length || tr.length) parts.push([...evs, ...tr].join(' · '));
    const tasks = of('task').filter(t => !t.done && t.due && t.due <= now.date);
    if (tasks.length) parts.push(`${tasks.length} Aufgabe${tasks.length > 1 ? 'n' : ''}: ${tasks.slice(0, 3).map(t => t.title).join(', ')}${tasks.length > 3 ? ' …' : ''}`);
    const bd = of('bday').filter(b => b.md === md).map(b => b.name);
    if (bd.length) parts.push('🎂 ' + bd.join(', '));
    await once('morning', 'Guten Morgen ☀️', parts.join('\n') || 'Heute ist nichts eingetragen. Schönen Tag!');
  }
  await setCfg(sentKey, JSON.stringify([...done]));
  if (now.min < 5) await admin.from('app_config').delete().like('key', 'sent_%').neq('key', sentKey); // alte Tage aufräumen
  return { sent };
}

/* ---------- Morgenbriefing ---------- */
async function sha256(t: string) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))).map(b => b.toString(16).padStart(2, '0')).join(''); }
function same(a: string, b: string) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
const KEEP_DAYS = 14;

async function briefing(req: Request, key: string) {
  const hash = await cfg('brief_key_hash');
  if (!hash || !same(await sha256(key), hash)) return json({ error: 'Kein Zugriff' }, 403);
  const owner = await cfg('owner');
  if (!owner) return json({ error: 'kein Besitzer' }, 400);
  let b: { date?: string; html?: string; points?: unknown; title?: string; silent?: boolean };
  try { b = await req.json(); } catch { return json({ error: 'Ungültige Anfrage' }, 400); }
  const date = String(b.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: 'date fehlt (YYYY-MM-DD)' }, 400);
  if (typeof b.html !== 'string' || b.html.length < 200 || b.html.length > 3_000_000) return json({ error: 'html fehlt oder ist zu groß' }, 400);
  const points = (Array.isArray(b.points) ? b.points : []).map(x => String(x).slice(0, 300)).slice(0, 12);
  const id = 'brief_' + date;
  const { error } = await admin.from('items').upsert({ user_id: owner, id, k: 'brief', data: { id, k: 'brief', date, html: b.html, points, title: String(b.title || '').slice(0, 200), at: Date.now() }, upd: Date.now(), del: false }, { onConflict: 'user_id,id' });
  if (error) return json({ error: 'Speichern fehlgeschlagen' }, 500);
  // alte Briefings aufräumen
  const old = new Date(Date.now() - KEEP_DAYS * 86400_000).toISOString().slice(0, 10);
  const { data: olds } = await admin.from('items').select('id').eq('user_id', owner).eq('k', 'brief').eq('del', false).lt('id', 'brief_' + old);
  for (const o of olds || []) await admin.from('items').update({ del: true, data: { id: o.id, k: 'brief' }, upd: Date.now() }).eq('user_id', owner).eq('id', o.id);
  if (b.silent) return json({ ok: true, id, sent: 0 });
  const sent = await sendAll(owner, { title: 'Dein Morgenbriefing ☕', body: points.slice(0, 2).join('\n') || 'Dein Briefing für heute ist da.', tag: 'brief-' + date, url: '#/briefing' });
  return json({ ok: true, id, sent });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);
  if (req.method === 'GET' && url.searchParams.has('vapid')) return json({ publicKey: (await vapid()).publicKey });
  if (req.method !== 'POST') return json({ error: 'Methode nicht erlaubt' }, 405);

  const cron = req.headers.get('x-cron-key');
  if (cron) {
    if (cron !== (await cfg('cron_key'))) return json({ error: 'Kein Zugriff' }, 403);
    try { return json(await run()); } catch (e) { console.error(e); return json({ error: String(e) }, 500); }
  }
  const bkey = req.headers.get('x-briefing-key');
  if (bkey) return await briefing(req, bkey);
  // Testmitteilung für angemeldete Nutzer an die eigenen Geräte
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await admin.auth.getUser(token);
  if (!u?.user) return json({ error: 'Nicht angemeldet' }, 401);
  const body = await req.json().catch(() => ({})) as { action?: string };
  if (body.action === 'brief_key') {
    if (u.user.id !== (await cfg('owner'))) return json({ error: 'Kein Zugriff' }, 403);
    const key = 'nxb_' + Array.from(crypto.getRandomValues(new Uint8Array(32))).map(b => b.toString(16).padStart(2, '0')).join('');
    await setCfg('brief_key_hash', await sha256(key));
    return json({ key });
  }
  const n = await sendAll(u.user.id, { title: 'Nexus', body: 'Mitteilungen funktionieren ✅', tag: 'test' });
  return json({ sent: n });
});
