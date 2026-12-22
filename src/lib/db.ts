// Lokaler Speicher (IndexedDB über Dexie): App läuft offline, Sync mit Supabase im Hintergrund.
import Dexie, { type Table } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Item, Settings, Ref } from './types';

class NexusDB extends Dexie {
  items!: Table<Item, string>;
  kv!: Table<{ key: string; val: unknown }, string>;
  constructor() {
    super('nexus');
    this.version(1).stores({ items: 'id, k, dirty, upd', kv: 'key' });
  }
}
export const db = new NexusDB();

type Listener = () => void;
const listeners = new Set<Listener>();
export const onLocalChange = (f: Listener) => { listeners.add(f); return () => listeners.delete(f); };
const notify = () => listeners.forEach(f => f());

/** Speichert/aktualisiert einen Eintrag und markiert ihn für den Sync. */
export async function put<T extends Item>(x: T): Promise<T> {
  const v = { ...x, upd: Date.now(), dirty: 1 as const };
  await db.items.put(v);
  notify();
  return v;
}
export async function putMany(xs: Item[]) {
  const t = Date.now();
  await db.items.bulkPut(xs.map((x, i) => ({ ...x, upd: t + i, dirty: 1 as const })));
  notify();
}
/** Löschen = Grabstein, damit das Löschen auf alle Geräte synchronisiert wird. */
export async function del(id: string) {
  const x = await db.items.get(id);
  if (!x) return;
  await db.items.put({ id: x.id, k: x.k, del: true, upd: Date.now(), dirty: 1 });
  notify();
}
export const get = (id: string) => db.items.get(id);
export const allOf = async <T extends Item>(k: string) => (await db.items.where('k').equals(k).toArray()).filter(x => !x.del) as T[];

export function useItems<T extends Item>(k: string): T[] {
  return useLiveQuery(() => allOf<T>(k), [k]) ?? [];
}
export function useItem<T extends Item>(id: string | undefined): T | undefined {
  return useLiveQuery(() => (id ? db.items.get(id) : undefined), [id]) as T | undefined;
}

export const SETTINGS_ID = 'settings';
export function useSettings(): Settings {
  const s = useLiveQuery(() => db.items.get(SETTINGS_ID), []) as Settings | undefined;
  return s && !s.del ? s : { id: SETTINGS_ID, k: 'settings' };
}
export async function getSettings(): Promise<Settings> {
  const s = (await db.items.get(SETTINGS_ID)) as Settings | undefined;
  return s && !s.del ? s : { id: SETTINGS_ID, k: 'settings' };
}
export async function patchSettings(p: Partial<Settings>) {
  const t = Date.now();
  await db.transaction('rw', db.items, async () => {
    const s = await getSettings();
    const fu = { ...s.fu }; for (const key of Object.keys(p)) fu[key] = t;
    await db.items.put({ ...s, ...p, fu, id: SETTINGS_ID, k: 'settings', upd: t, dirty: 1 });
  });
  notify();
}

/** Persönliche Stammdaten (Abi-Themen, Studienplätze, Jobs, Handball-Teams …) */
export function useStamm<T>(key: string, fallback: T): T {
  const r = useLiveQuery(() => db.items.get('ref_' + key), [key]) as Ref | undefined;
  return r && !r.del ? (r.val as T) : fallback;
}
export async function getRef<T>(key: string, fallback: T): Promise<T> {
  const r = (await db.items.get('ref_' + key)) as Ref | undefined;
  return r && !r.del ? (r.val as T) : fallback;
}
export const setRef = (key: string, val: unknown) => put({ id: 'ref_' + key, k: 'ref', key, val } as Ref);

export const kvGet = async <T>(key: string, fb: T): Promise<T> => ((await db.kv.get(key))?.val as T) ?? fb;
export const kvSet = (key: string, val: unknown) => db.kv.put({ key, val });
