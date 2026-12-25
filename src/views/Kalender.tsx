// Kalender: Monatsansicht + Tagesliste (eigene Termine, Google-Kalender per iCal, Training, Spiele, Fristen, Geburtstage)
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useData, agenda, schoolDay, freeDay, tasksDue } from '../lib/data';
import { put, patchSettings } from '../lib/db';
import { openDialog } from '../lib/nav';
import { feeds } from '../lib/push';
import { today, addDays, dkey, MON, WD, pD, fmtD, cls, isoWeek } from '../lib/util';
import { Card, Empty, Icon, toast } from '../components/ui';
import { AgendaLi, FreeLi, TaskLi } from '../components/items';

export async function syncIcal(url: string, quiet = false) {
  try {
    const r = await feeds<{ ev: unknown[] }>({ action: 'ical', url });
    await put({ id: 'ics', k: 'ics', name: 'Google Kalender', ev: r.ev, at: Date.now() });
    if (!quiet) toast(r.ev.length + ' Termine aus Google geladen');
  } catch (e) { if (!quiet) toast('Kalender: ' + (e as Error).message); }
}

export default function Kalender() {
  const d = useData();
  const [sel, setSel] = useState(today());
  const [month, setMonth] = useState(today().slice(0, 7));
  const listRef = useRef<HTMLDivElement>(null);
  const ics = d.settings.icalUrl;
  useEffect(() => { if (ics) { const last = (d.all.find(x => x.id === 'ics') as { at?: number } | undefined)?.at || 0; if (Date.now() - last > 30 * 60_000) syncIcal(ics, true); } }, [ics]); // eslint-disable-line react-hooks/exhaustive-deps

  const days = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, i) => { const x = new Date(start); x.setDate(start.getDate() + i); return dkey(x); });
  }, [month]);
  const shift = (n: number) => { const [y, m] = month.split('-').map(Number); const x = new Date(y, m - 1 + n, 1); setMonth(dkey(x).slice(0, 7)); };
  const pick = (x: string) => { setSel(x); if (x.slice(0, 7) !== month) setMonth(x.slice(0, 7)); setTimeout(() => { const el = listRef.current; if (el && innerWidth < 900) { const top = el.getBoundingClientRect().top + scrollY - 70; scrollTo({ top, behavior: 'smooth' }); } }, 30); };
  const ag = agenda(d, sel), sd = schoolDay(d, sel), fr = freeDay(sel), td = tasksDue(d, sel);
  const t = today();
  const [y, m] = month.split('-').map(Number);

  return <div className="g12">
    <Card className="s7 cal" title={<><button className="ib" onClick={() => shift(-1)} aria-label="Voriger Monat"><Icon n="back" s={18} /></button><span className="cal-t">{MON[m - 1]} {y}</span><button className="ib" onClick={() => shift(1)} aria-label="Nächster Monat"><Icon n="fwd" s={18} /></button></>}
      extra={<><button className="btn sm" onClick={() => { setMonth(t.slice(0, 7)); setSel(t); }}>Heute</button><button className="btn sm pri" onClick={() => openDialog('event', undefined, { date: sel })}><Icon n="plus" s={15} /> Termin</button></>}>
      <div className="cal-grid">
        <span className="kw">KW</span>{['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(w => <span key={w} className="wd">{w}</span>)}
        {days.map((x, i) => {
          const a = agenda(d, x), f = freeDay(x);
          const kinds = [...new Set(a.map(e => e.src))];
          return <Fragment key={x}>{i % 7 === 0 && <span className="kw">{isoWeek(pD(x))}</span>}
            <button className={cls('cd', x.slice(0, 7) !== month && 'out', x === t && 'today', x === sel && 'sel', f && 'free', f?.art === 'feiertag' && 'hol')} title={f?.n} onClick={() => pick(x)}>
              <span className="n">{pD(x).getDate()}</span>
              <span className="dots">{kinds.filter(k => k !== 'train').slice(0, 3).map(k => <i key={k} className={'dot ' + k} />)}</span>
              {kinds.includes('train') && <span className="tr" />}
              <span className="ev1">{f && <em className="fr">{f.n}</em>}{a.filter(e => e.src !== 'train').slice(0, 2).map((e, j) => <em key={j}>{e.t}</em>)}</span>
            </button></Fragment>;
        })}
      </div>
      <div className="legend small dim"><span><i className="dot local" />Termin</span><span><i className="dot ics" />Google</span><span><i className="dot game" />Spiel</span><span><i className="dot dl" />Frist</span><span><i className="dot bday" />Geburtstag</span><span><i className="trl" />Training</span><span><i className="frl" />Schulfrei</span></div>
    </Card>
    <div className="s5" ref={listRef}>
      <Card title={WD[pD(sel).getDay()] + ', ' + fmtD(sel)} extra={sel === t ? 'heute' : ''}>
        {fr && <FreeLi f={fr} />}
        {sd && !sd.empty && <div className="li"><span className="time">{sd.first.s}<small>{sd.last.e}</small></span><div className="t"><b className="fw6">Schule</b><small>{sd.subjects.join(', ')}</small></div><span className="tag">{sd.w ? sd.w + '-Woche' : 'Schule'}</span></div>}
        {ag.map((a, i) => <AgendaLi key={i} a={a} />)}
        {td.map(x => <TaskLi key={x.id} t={x} />)}
        {!ag.length && !td.length && !fr && !(sd && !sd.empty) && <Empty>Nichts eingetragen.</Empty>}
        {d.training.some(tr => tr.wd === ((pD(sel).getDay() + 6) % 7) + 1) && <button className="btn sm mt" onClick={() => patchSettings({ trainOff: { ...(d.settings.trainOff || {}), [sel]: !(d.settings.trainOff || {})[sel] } })}>{(d.settings.trainOff || {})[sel] ? 'Training findet doch statt' : 'Training fällt aus'}</button>}
        <div className="row mt"><button className="btn sm" onClick={() => openDialog('event', undefined, { date: sel })}><Icon n="plus" s={15} /> Termin</button><button className="btn sm" onClick={() => openDialog('task', undefined, { due: sel })}><Icon n="plus" s={15} /> Aufgabe</button><button className="btn sm" onClick={() => openDialog('rem', undefined, { date: sel })}><Icon n="bell" s={15} /> Erinnerung</button></div>
      </Card>
      <Card title="Nächste 7 Tage" className="mt16">
        {Array.from({ length: 7 }, (_, i) => addDays(t, i + 1)).map(x => { const a = agenda(d, x).filter(e => e.src !== 'train'); return a.length ? <div key={x}><h4 className="sub">{WD[pD(x).getDay()]}, {fmtD(x)}</h4>{a.map((e, j) => <AgendaLi key={j} a={e} />)}</div> : null; })}
      </Card>
      <Card title="Google Kalender" className="mt16">
        {ics ? <><p className="small mut m0">Verbunden über deinen privaten iCal-Link. Wird automatisch aktualisiert.</p><div className="row mt"><button className="btn sm" onClick={() => syncIcal(ics)}>Jetzt aktualisieren</button><button className="btn sm" onClick={() => patchSettings({ icalUrl: '' })}>Trennen</button></div></>
          : <form className="stack" onSubmit={e => { e.preventDefault(); const u = String(new FormData(e.currentTarget).get('u') || '').trim(); if (!/^https:\/\/.+\.ics/.test(u)) { toast('Der Link muss mit https:// beginnen und .ics enthalten'); return; } patchSettings({ icalUrl: u }).then(() => syncIcal(u)); }}>
            <p className="small mut m0">Google Kalender → Einstellungen → dein Kalender → „Privatadresse im iCal-Format“ kopieren und hier einfügen.</p>
            <input name="u" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" autoComplete="off" /><button className="btn sm pri">Verbinden</button>
          </form>}
      </Card>
    </div>
  </div>;
}
