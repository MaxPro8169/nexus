import ICAL from 'npm:ical.js@2.2.1';

/* ---------- iCal (Google Kalender „Privatadresse im iCal-Format“) ----------
   ical.js (Mozilla, MPL-2.0, ohne Abhängigkeiten) versteht Serien (täglich/wöchentlich/monatlich/jährlich,
   BYDAY, COUNT, UNTIL), gelöschte (EXDATE) und verschobene Einzeltermine sowie Zeitzonen. */
type IcalTime = ICAL.Time;
const BERLIN = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const p2 = (n: number) => String(n).padStart(2, '0');
/** Zeitpunkt → Berliner Datum/Uhrzeit. Ganztägig → nur Datum. „Schwebende“ Zeiten ohne Zone gelten als Berliner Ortszeit. */
function berlin(t: IcalTime): { d: string; h: string } {
  const wall = { d: `${t.year}-${p2(t.month)}-${p2(t.day)}`, h: t.isDate ? '' : `${p2(t.hour)}:${p2(t.minute)}` };
  const tz = t.zone?.tzid;
  if (t.isDate || !tz || tz === 'floating' || tz === 'Europe/Berlin') return wall;
  const p = Object.fromEntries(BERLIN.formatToParts(t.toJSDate()).map(x => [x.type, x.value]));
  return { d: `${p.year}-${p.month}-${p.day}`, h: `${p.hour}:${p.minute}` };
}
const addDay = (d: string, n: number) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

export async function ical(url: string) {
  if (!/^https:\/\/calendar\.google\.com\/calendar\/ical\/.+\.ics$/i.test(url) && !/^https:\/\/[^/]+\/.+\.ics(\?.*)?$/i.test(url)) throw new Error('Bitte den iCal-Link (endet auf .ics) einfügen');
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('Kalender nicht erreichbar (' + r.status + ') – ist der Link noch gültig?');
  const txt = await r.text();
  if (txt.length > 15_000_000) throw new Error('Kalender ist zu groß');
  return parseIcs(txt);
}

/** Kalenderdatei → Einträge (7 Tage zurück bis 180 Tage voraus), Zeiten in Berliner Zeit */
export function parseIcs(txt: string, now = Date.now()) {
  let root: ICAL.Component;
  try { root = new ICAL.Component(ICAL.parse(txt)); } catch { throw new Error('Das ist keine gültige Kalenderdatei'); }
  for (const tz of root.getAllSubcomponents('vtimezone')) { try { ICAL.TimezoneService.register(tz); } catch { /* doppelt */ } }

  const fromD = new Date(now - 7 * 864e5).toISOString().slice(0, 10), toD = new Date(now + 180 * 864e5).toISOString().slice(0, 10);
  const toJs = new Date(now + 181 * 864e5);
  const ev: { d: string; h: string; e?: string; t: string; p?: string }[] = [];
  const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const push = (item: ICAL.Event, st: IcalTime, en: IcalTime | null) => {
    if (String(item.component.getFirstPropertyValue('status') || '').toUpperCase() === 'CANCELLED') return;
    const t = clean(item.summary) || '(ohne Titel)', p = clean(item.location) || undefined;
    const s = berlin(st);
    if (st.isDate) { // ganztägig, ggf. über mehrere Tage (Ende ist exklusiv)
      const last = en ? addDay(berlin(en).d, -1) : s.d;
      for (let d = s.d, i = 0; d <= last && i < 60; d = addDay(d, 1), i++) if (d >= fromD && d <= toD) ev.push({ d, h: '', t, p });
      return;
    }
    const e = en ? berlin(en) : null;
    if (s.d >= fromD && s.d <= toD) ev.push({ d: s.d, h: s.h, e: e && e.d === s.d ? e.h : undefined, t, p });
  };

  const events = root.getAllSubcomponents('vevent').map(v => new ICAL.Event(v));
  const masters = new Map<string, ICAL.Event>();
  for (const e of events) if (!e.isRecurrenceException()) masters.set(e.uid, e);
  for (const e of events) if (e.isRecurrenceException()) { const m = masters.get(e.uid); if (m) m.relateException(e); else push(e, e.startDate, e.endDate); }

  for (const e of masters.values()) {
    if (!e.startDate) continue;
    if (!e.isRecurring()) { push(e, e.startDate, e.endDate); continue; }
    const it = e.iterator();
    for (let n = 0, next = it.next(); next && n < 20000; next = it.next(), n++) {
      if (next.toJSDate() > toJs) break;
      const o = e.getOccurrenceDetails(next);
      if (o.endDate && berlin(o.endDate).d < fromD && !o.startDate.isDate) continue;
      push(o.item, o.startDate, o.endDate);
    }
  }
  return ev.sort((a, b) => (a.d + (a.h || '00:00')).localeCompare(b.d + (b.h || '00:00'))).slice(0, 1500);
}
