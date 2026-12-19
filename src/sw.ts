/// <reference lib="webworker" />
// Service Worker: App offline verfügbar + Push-Mitteilungen anzeigen
import { precacheAndRoute, cleanupOutdatedCaches, getCacheKeyForURL } from 'workbox-precaching';
import { clientsClaim } from 'workbox-core';

declare let self: ServiceWorkerGlobalScope;
self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// Nachgeladene Teile (z. B. Diagramme) beim ersten Abruf merken, danach offline verfügbar
const LAZY = 'nexus-lazy-v1';
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.includes('/assets/')) return;
  if (getCacheKeyForURL(e.request.url)) return; // schon im Offline-Speicher
  e.respondWith(caches.open(LAZY).then(async c => {
    const hit = await c.match(e.request);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok) c.put(e.request, res.clone());
    return res;
  }));
});

// Übungsbilder (free-exercise-db auf GitHub) nach dem ersten Laden offline verfügbar halten
const IMG = 'nexus-ex-img-v1';
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname !== 'raw.githubusercontent.com' || !u.pathname.startsWith('/yuhonas/free-exercise-db/')) return;
  e.respondWith(caches.open(IMG).then(async c => {
    const hit = await c.match(e.request);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok || res.type === 'opaque') {
      c.put(e.request, res.clone());
      c.keys().then(ks => { if (ks.length > 400) ks.slice(0, ks.length - 400).forEach(k => c.delete(k)); });
    }
    return res;
  }));
});

self.addEventListener('push', e => {
  let m: { title?: string; body?: string; tag?: string; url?: string } = {};
  try { m = e.data?.json() ?? {}; } catch { m = { body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Nexus', {
    body: m.body || '', tag: m.tag, icon: 'icon-192.png', badge: 'icon-192.png', data: { url: m.url || '#/cockpit' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data?.url as string) || '#/cockpit', self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) { await (c as WindowClient).navigate(url).catch(() => null); return (c as WindowClient).focus(); } }
    return self.clients.openWindow(url);
  })());
});
