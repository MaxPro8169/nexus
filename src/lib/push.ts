// Mitteilungen: Push-Abo für dieses Gerät (iPhone/iPad: nur wenn Nexus auf dem Home-Bildschirm installiert ist)
import { supa, fnUrl, supaConfig } from './supa';

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const b64ToBytes = (b: string) => { const p = '='.repeat((4 - (b.length % 4)) % 4); const s = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)); };

export async function pushState(): Promise<'aus' | 'an' | 'blockiert' | 'nicht-möglich'> {
  if (!pushSupported()) return 'nicht-möglich';
  if (Notification.permission === 'denied') return 'blockiert';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'an' : 'aus';
}

export async function enablePush(): Promise<string> {
  if (!pushSupported()) return isIOS() && !isStandalone() ? 'Auf dem iPhone/iPad zuerst „Zum Home-Bildschirm“ hinzufügen und Nexus von dort öffnen.' : 'Dieser Browser kann keine Mitteilungen.';
  const c = supa();
  if (!c) return 'Supabase ist noch nicht eingerichtet.';
  const { data } = await c.auth.getSession();
  if (!data.session) return 'Bitte zuerst anmelden.';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'Mitteilungen wurden nicht erlaubt.';
  const r = await fetch(fnUrl('push') + '?vapid=1', { headers: { apikey: supaConfig()!.key } });
  const { publicKey } = await r.json();
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  const j = sub.toJSON();
  const device = (isIOS() ? (/iPad/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent) ? 'iPad' : 'iPhone') : /Android/.test(navigator.userAgent) ? 'Android' : /Windows/.test(navigator.userAgent) ? 'PC' : 'Gerät');
  const { error } = await c.from('push_subs').upsert({ endpoint: j.endpoint!, sub: j, device, user_id: data.session.user.id });
  if (error) return 'Speichern fehlgeschlagen: ' + error.message;
  return 'ok';
}
export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await supa()?.from('push_subs').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
}
export async function testPush(): Promise<string> {
  const c = supa(); const { data } = await c!.auth.getSession();
  const r = await fetch(fnUrl('push'), { method: 'POST', headers: { Authorization: 'Bearer ' + data.session!.access_token, apikey: supaConfig()!.key, 'Content-Type': 'application/json' }, body: '{}' });
  const j = await r.json();
  return r.ok ? (j.sent ? 'Testmitteilung an ' + j.sent + ' Gerät(e) gesendet' : 'Kein Gerät angemeldet') : j.error || 'Fehler';
}

/** Neuen Schlüssel fürs Morgenbriefing erzeugen (der alte wird damit ungültig) */
export async function briefKey(): Promise<string> {
  const c = supa(); const { data } = await c!.auth.getSession();
  if (!data.session) throw new Error('Nicht angemeldet');
  const r = await fetch(fnUrl('push'), { method: 'POST', headers: { Authorization: 'Bearer ' + data.session.access_token, apikey: supaConfig()!.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'brief_key' }) });
  const j = await r.json();
  if (!r.ok || !j.key) throw new Error(j.error || 'Fehler ' + r.status);
  return j.key as string;
}

/** Edge-Funktion "feeds" aufrufen (Nachrichten, iCal) */
export async function feeds<T>(body: Record<string, unknown>): Promise<T> {
  const c = supa(); if (!c) throw new Error('Supabase fehlt');
  const { data } = await c.auth.getSession(); if (!data.session) throw new Error('Nicht angemeldet');
  const r = await fetch(fnUrl('feeds'), { method: 'POST', headers: { Authorization: 'Bearer ' + data.session.access_token, apikey: supaConfig()!.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Fehler ' + r.status);
  return j as T;
}
