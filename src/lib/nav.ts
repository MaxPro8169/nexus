// Navigation über die Adresse (#/bereich/param) + kleine Ereignisse zwischen Bereichen
import { useEffect, useState } from 'react';

export interface ViewDef { id: string; t: string; s: string; icon: string }
export const VIEWS: ViewDef[] = [
  { id: 'cockpit', t: 'Cockpit', s: 'Dein Tag auf einen Blick', icon: 'home' },
  { id: 'briefing', t: 'Briefing', s: 'Dein Morgenbriefing', icon: 'sun' },
  { id: 'kalender', t: 'Kalender', s: 'Termine, Training, Spiele und Fristen', icon: 'cal' },
  { id: 'aufgaben', t: 'Aufgaben', s: 'Aufgaben und Erinnerungen', icon: 'task' },
  { id: 'vault', t: 'Vault', s: 'Verlinkte Notizen wie in Obsidian', icon: 'note' },
  { id: 'jarvis', t: 'Jarvis', s: 'Dein Assistent', icon: 'spark' },
  { id: 'schule', t: 'Schule', s: 'Stundenplan, Abi und Lernplan', icon: 'school' },
  { id: 'handball', t: 'Handball', s: 'Spiele, Training und D-Jugend', icon: 'ball' },
  { id: 'gym', t: 'Gym', s: 'Trainingsplan, Splits und Gewichte', icon: 'gym' },
  { id: 'ernaehrung', t: 'Ernährung', s: 'Kalorien und Eiweiß aus dem, was du isst', icon: 'food' },
  { id: 'schlaf', t: 'Schlaf', s: 'Schlafdauer, Rhythmus und was er bewirkt', icon: 'moon' },
  { id: 'ziele', t: 'Ziele & Plan', s: 'Fahrplan und Wochenrückblick', icon: 'target' },
  { id: 'bewerbungen', t: 'Bewerbungen', s: 'Vom Merken bis zur Zusage', icon: 'brief' },
  { id: 'chancen', t: 'Chancen', s: 'Duales Studium und Minijobs', icon: 'star' },
  { id: 'news', t: 'Nachrichten', s: 'Deutschland, Politik, Region und Handball', icon: 'news' },
  { id: 'system', t: 'Einstellungen', s: 'Konto, Sync, Mitteilungen und Daten', icon: 'gear' },
];
export const TABS0 = ['cockpit', 'kalender', 'vault', 'jarvis'];

export function parseHash() {
  const [v, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  return { view: VIEWS.some(x => x.id === v) ? v : 'cockpit', param: decodeURIComponent(rest.join('/')) };
}
export const go = (view: string, param?: string) => { location.hash = '/' + view + (param ? '/' + encodeURIComponent(param) : ''); };
export function useRoute() {
  const [r, setR] = useState(parseHash);
  useEffect(() => { const f = () => setR(parseHash()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}

type Ev = { type: 'palette'; mode?: 'cmd' | 'switch' } | { type: 'ask'; q: string; send?: boolean } | { type: 'openNote'; title: string; line?: number } | { type: 'dialog'; name: string; id?: string; pre?: Record<string, unknown> };
const L = new Set<(e: Ev) => void>();
export const emit = (e: Ev) => L.forEach(f => f(e));
export function useBus(f: (e: Ev) => void) {
  useEffect(() => { L.add(f); return () => { L.delete(f); }; }, [f]);
}
/** Jarvis mit einer Frage öffnen */
export const ask = (q: string, send = true) => { go('jarvis'); setTimeout(() => emit({ type: 'ask', q, send }), 60); };
export const openDialog = (name: string, id?: string, pre?: Record<string, unknown>) => emit({ type: 'dialog', name, id, pre });
