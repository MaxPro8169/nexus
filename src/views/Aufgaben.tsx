// Aufgaben + Erinnerungen
import { useState } from 'react';
import { useData, AREAS } from '../lib/data';
import { put, del } from '../lib/db';
import { openDialog } from '../lib/nav';
import { today, uid, fmtD, cls } from '../lib/util';
import { Card, Empty, Icon, Chips } from '../components/ui';
import { TaskLi } from '../components/items';
import type { Task } from '../lib/types';

export default function Aufgaben() {
  const d = useData();
  const [f, setF] = useState<'offen' | 'heute' | 'woche' | 'erledigt'>('offen');
  const [area, setArea] = useState('alle');
  const [qt, setQt] = useState('');
  const t = today(), wk = new Date(); wk.setDate(wk.getDate() + 7);
  const wkK = wk.toISOString().slice(0, 10);
  let l = d.task.filter(x => area === 'alle' || x.area === area);
  l = f === 'erledigt' ? l.filter(x => x.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 60)
    : l.filter(x => !x.done && (f === 'offen' || (f === 'heute' ? x.due && x.due <= t : x.due && x.due <= wkK)));
  const groups: [string, Task[]][] = f === 'erledigt' ? [['Erledigt', l]] : [
    ['Überfällig', l.filter(x => x.due && x.due < t)], ['Heute', l.filter(x => x.due === t)],
    ['Demnächst', l.filter(x => x.due && x.due > t).sort((a, b) => a.due!.localeCompare(b.due!))], ['Ohne Datum', l.filter(x => !x.due)],
  ];
  const rems = d.rem.filter(r => !r.sent && (r.at ? Date.parse(r.at) > Date.now() - 3600_000 : r.date >= t)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const old = d.rem.filter(r => !rems.includes(r));

  return <div className="g12">
    <div className="s8">
      <div className="row mb"><Chips value={f} onChange={setF} opts={[['offen', 'Alle offenen'], ['heute', 'Heute'], ['woche', '7 Tage'], ['erledigt', 'Erledigt']]} /><span className="sp1" /><button className="btn pri" onClick={() => openDialog('task')}><Icon n="plus" s={16} /> Aufgabe</button></div>
      <div className="chips mb">{['alle', ...AREAS].map(a => <button key={a} className={cls('chip', area === a && 'on')} onClick={() => setArea(a)}>{a === 'alle' ? 'Alle Bereiche' : a}</button>)}</div>
      <Card>
        <form className="row nowrap mb" onSubmit={e => { e.preventDefault(); if (!qt.trim()) return; put({ id: uid('t'), k: 'task', title: qt.trim(), due: f === 'heute' ? t : '', area: area === 'alle' ? 'Privat' : area, prio: 'normal', done: false } as Task); setQt(''); }}>
          <input value={qt} onChange={e => setQt(e.target.value)} placeholder="Neue Aufgabe … (Enter)" autoComplete="off" /><button className="btn pri" aria-label="Hinzufügen"><Icon n="plus" s={18} /></button>
        </form>
        {groups.map(([g, list]) => list.length ? <div key={g}><h4 className={cls('sub', g === 'Überfällig' && 'red')}>{g} · {list.length}</h4>{list.map(x => <TaskLi key={x.id} t={x} />)}</div> : null)}
        {!l.length && <Empty>{f === 'erledigt' ? 'Noch nichts erledigt.' : 'Alles erledigt 🎉'}</Empty>}
      </Card>
    </div>
    <div className="s4">
      <Card title="Erinnerungen" extra={<button className="btn sm pri" onClick={() => openDialog('rem')}><Icon n="plus" s={15} /> Neu</button>}>
        {rems.length ? rems.map(r => <div key={r.id} className="li click" onClick={() => openDialog('rem', r.id)}><span className="time">{r.time}</span><div className="t">{r.t}<small>{fmtD(r.date)}</small></div><Icon n="bell" s={16} /></div>) : <Empty>Keine anstehenden Erinnerungen.</Empty>}
        {old.length > 0 && <><h4 className="sub">Erledigt</h4>{old.slice(0, 8).map(r => <div key={r.id} className="li done"><div className="t">{r.t}<small>{fmtD(r.date)} {r.time}</small></div><button className="ib xs" onClick={() => del(r.id)} aria-label="Entfernen"><Icon n="x" s={14} /></button></div>)}</>}
        <p className="small dim">Erinnerungen kommen als Mitteilung aufs Handy – auch wenn Nexus geschlossen ist.</p>
      </Card>
    </div>
  </div>;
}
