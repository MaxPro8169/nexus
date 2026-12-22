// Supabase: Anmeldung + Sync aller Einträge zwischen Handy, iPad und PC.
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import { db, onLocalChange, kvGet, kvSet } from './db';
import { mergeSettings } from './mergeSettings';
import type { Item, Settings } from './types';
import { useEffect, useState } from 'react';

const LS = 'nexus.supa';
export function supaConfig(): { url: string; key: string } | null {
  try {
    const o = JSON.parse(localStorage.getItem(LS) || 'null');
    if (o?.url && o?.key) return o;
  } catch { /* leer */ }
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && key ? { url, key } : null;
}
export function setSupaConfig(url: string, key: string) {
  localStorage.setItem(LS, JSON.stringify({ url: url.trim().replace(/\/$/, ''), key: key.trim() }));
  location.reload();
}

let client: SupabaseClient | null = null;
export function supa(): SupabaseClient | null {
  if (client) return client;
  const c = supaConfig();
  if (!c) return null;
  client = createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'nexus.auth' } });
  return client;
}
export const fnUrl = (name: string) => (supaConfig()?.url || '') + '/functions/v1/' + name;

export function useSession(): Session | null | undefined {
  const [s, setS] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    const c = supa();
    if (!c) { setS(null); return; }
    c.auth.getSession().then(r => setS(r.data.session));
    const { data } = c.auth.onAuthStateChange((_e, sess) => setS(sess));
    return () => data.subscription.unsubscribe();
  }, []);
  return s;
}

/* ---------- Sync ---------- */
type Row = { id: string; k: string; data: Record<string, unknown>; upd: number; del: boolean; srv?: string };
export type SyncState = 'aus' | 'offline' | 'sync' | 'ok' | 'fehler';
let state: SyncState = 'aus';
const stateL = new Set<(s: SyncState) => void>();
const setState = (s: SyncState) => { state = s; stateL.forEach(f => f(s)); };
export function useSyncState() {
  const [s, setS] = useState(state);
  useEffect(() => { stateL.add(setS); return () => { stateL.delete(setS); }; }, []);
  return s;
}

const strip = (x: Item) => { const { dirty: _d, upd: _u, del: _x, ...rest } = x as Item & Record<string, unknown>; return rest; };
let running = false, again = false;

export async function syncNow(): Promise<void> {
  const c = supa();
  if (!c) { setState('aus'); return; }
  const { data: sd } = await c.auth.getSession();
  if (!sd.session) { setState('aus'); return; }
  if (!navigator.onLine) { setState('offline'); return; }
  if (running) { again = true; return; }
  running = true; setState('sync');
  try {
    // 1) Erst Änderungen von anderen Geräten holen, damit ein leeres/älteres Gerät nichts überschreibt
    const since = await kvGet<string>('srv', '1970-01-01T00:00:00Z');
    let last = since;
    for (let page = 0; page < 50; page++) {
      const { data, error } = await c.from('items').select('id,k,data,upd,del,srv').gt('srv', last).order('srv').limit(500);
      if (error) throw error;
      if (!data?.length) break;
      await merge(data as Row[]);
      last = (data[data.length - 1] as Row).srv!;
      if (data.length < 500) break;
    }
    if (last !== since) await kvSet('srv', last);
    // 2) Lokale Änderungen hochladen
    const dirty = await db.items.where('dirty').equals(1).toArray();
    for (let i = 0; i < dirty.length; i += 200) {
      const chunk = dirty.slice(i, i + 200);
      const rows = chunk.map(x => ({ user_id: sd.session!.user.id, id: x.id, k: x.k, data: strip(x), upd: x.upd || Date.now(), del: !!x.del }));
      const { error } = await c.from('items').upsert(rows, { onConflict: 'user_id,id' });
      if (error) throw error;
      await db.transaction('rw', db.items, async () => {
        for (const x of chunk) {
          const cur = await db.items.get(x.id);
          if (cur && cur.upd === x.upd) await db.items.update(x.id, { dirty: 0 });
        }
      });
    }
    setState('ok');
  } catch (e) {
    console.warn('Sync-Fehler', e);
    setState('fehler');
  } finally {
    running = false;
    if (again) { again = false; setTimeout(syncNow, 300); }
  }
}

async function merge(rows: Row[]) {
  await db.transaction('rw', db.items, async () => {
    for (const r of rows) {
      const cur = await db.items.get(r.id);
      if (r.k === 'settings' && cur?.dirty && !cur.del && !r.del) {
        const m = mergeSettings(cur as Settings, { ...(r.data as object), id: r.id, k: r.k } as Settings);
        await db.items.put({ ...m.val, id: r.id, k: 'settings', upd: Math.max(cur.upd || 0, r.upd), dirty: m.push ? 1 : 0 });
        continue;
      }
      if (cur?.dirty && (cur.upd || 0) > r.upd) continue; // lokale Änderung ist neuer
      if (r.del) await db.items.put({ id: r.id, k: r.k, del: true, upd: r.upd, dirty: 0 });
      else await db.items.put({ ...(r.data as object), id: r.id, k: r.k, upd: r.upd, dirty: 0 } as Item);
    }
  });
}

let started = false;
export function startSync() {
  if (started) return; started = true;
  const c = supa();
  if (!c) return;
  let t: ReturnType<typeof setTimeout>;
  const soon = () => { clearTimeout(t); t = setTimeout(syncNow, 800); };
  onLocalChange(soon);
  addEventListener('online', soon);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(); });
  setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 60_000);
  c.auth.onAuthStateChange((_e, s) => {
    if (!s) return;
    soon();
    // Live-Updates: Änderung am Handy erscheint sofort am PC
    c.channel('items-' + s.user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: 'user_id=eq.' + s.user.id }, () => soon())
      .subscribe();
  });
}
