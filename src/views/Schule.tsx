// Schule: Stundenplan (A/B-Wochen, editierbar), Abi-Fächer mit Themen-Checkliste
import { useState } from 'react';
import { useData, tt as getTT, ttWeek, ttCells, abi, monOf, freeDay, freeNext } from '../lib/data';
import { patchSettings } from '../lib/db';
import { ask } from '../lib/nav';
import type { Timetable, TTCell } from '../lib/types';
import { today, addDays, rel, dUntil, fmtD, WD, pD, cls } from '../lib/util';
import { Card, Empty, Icon, Ext, Modal, Form, Field, Check } from '../components/ui';
import { TodaySchool } from './Cockpit';
import { ensureNote } from '../vault/ops';
import { go } from '../lib/nav';

export default function Schule() {
  const d = useData();
  const T = getTT(d), wNow = ttWeek(T, today());
  const monNow = monOf(today());
  const [mon, setMon] = useState(monNow);
  const wSel = ttWeek(T, mon), days = [0, 1, 2, 3, 4].map(i => addDays(mon, i)), free = days.map(freeDay);
  const [edit, setEdit] = useState<{ c: string } | { p: number } | null>(null);
  const cells = ttCells(T, T.ab ? wSel : null);
  const save = (nt: Timetable) => patchSettings({ tt: nt });
  const s = d.settings.abi || {};
  const subjects = abi(d);

  return <div>
    <TodaySchool />
    <Card title="Ganze Woche" className="mt16" extra={<><Ext u={d.settings.untisUrl || 'https://webuntis.com'}>WebUntis</Ext><Ext u="https://classroom.google.com">Classroom</Ext></>}>
      <div className="row mb">
        <label className="row nowrap small"><input type="checkbox" checked={!!T.ab} onChange={e => save({ ...T, ab: e.target.checked, anchor: T.anchor || today(), anchorW: T.anchorW || 'A' })} /> A/B-Wochen</label>
        {T.ab && <><div className="chips">{(['A', 'B'] as const).map(x => <button key={x} className={cls('chip', wSel === x && 'on')} onClick={() => { if (x !== wSel) setMon(x === wNow ? monNow : addDays(monNow, 7)); }}>{x}-Woche{x === wNow ? ' · jetzt' : ''}</button>)}</div>
          <button className="btn sm" onClick={() => save({ ...T, anchor: today(), anchorW: wNow === 'A' ? 'B' : 'A' })} title="Falls A und B vertauscht sind">A/B tauschen</button></>}
        <span className="sp1" />
        <button className="btn sm" onClick={() => save({ ...T, times: [...T.times, { s: '', e: '' }] })}><Icon n="plus" s={14} /> Block</button>
        {T.times.length > 1 && <button className="btn sm" onClick={() => save({ ...T, times: T.times.slice(0, -1) })}>− Block</button>}
      </div>
      <div className="row mb"><button className="ib" onClick={() => setMon(addDays(mon, -7))} aria-label="Vorige Woche"><Icon n="back" s={18} /></button><b>{fmtD(mon)} – {fmtD(days[4])}</b><button className="ib" onClick={() => setMon(addDays(mon, 7))} aria-label="Nächste Woche"><Icon n="fwd" s={18} /></button>{mon !== monNow && <button className="btn sm" onClick={() => setMon(monNow)}>Diese Woche</button>}</div>
      <p className="small mut m0 mb">{T.ab ? <>Diese Woche ist eine <b>{wNow}-Woche</b>. </> : null}Tippe auf ein Feld zum Ändern und auf einen Block für die Uhrzeit.</p>
      <div className="scroll"><table className="tt"><thead><tr><th>Block</th>{['Mo', 'Di', 'Mi', 'Do', 'Fr'].map((x, i) => <th key={x} className={cls(days[i] === today() && 'now', free[i] && 'free')}>{x} {fmtD(days[i]).slice(0, 6)}{free[i] && <small>{free[i]!.n}</small>}</th>)}</tr></thead>
        <tbody>{T.times.map((tm, p) => <tr key={p}><th><button className="ttm" onClick={() => setEdit({ p: p + 1 })}>{p + 1}<small>{tm.s && tm.e ? tm.s + '–' + tm.e : 'Zeit?'}</small></button></th>
          {[1, 2, 3, 4, 5].map(w => { const c = cells[w + '-' + (p + 1)]; return <td key={w} className={cls(days[w - 1] === today() && 'now', free[w - 1] && 'free')}><button className={cls('ttc', c?.f && 'full')} onClick={() => setEdit({ c: w + '-' + (p + 1) })}>{c?.f ? <>{c.f}{(c.r || c.l) && <small>{[c.r, c.l].filter(Boolean).join(' · ')}</small>}</> : '+'}</button></td>; })}
        </tr>)}</tbody></table></div>
    </Card>

    <Card title="Ferien & Feiertage" extra="Brandenburg" className="mt16">
      <div className="frei">{freeNext(today()).slice(0, 12).map(f => { const n = dUntil(f.von); return <div key={f.von + f.n} className="li"><div className="t"><b className="fw6">{f.n}</b><small>{WD[pD(f.von).getDay()].slice(0, 2)}, {fmtD(f.von)}{f.bis > f.von ? ' – ' + WD[pD(f.bis).getDay()].slice(0, 2) + ', ' + fmtD(f.bis) : ''}{f.art === 'variabel' ? ' · die Schule kann den Tag verlegen' : ''}</small></div><span className={cls('tag', n <= 0 && 'g')}>{n <= 0 ? 'jetzt' : rel(n)}</span></div>; })}</div>
      <p className="small dim m0">Feiertage am Wochenende oder in den Ferien stehen nur im Kalender.</p>
    </Card>

    <div className="row mt24 mb"><h3 className="h22 m0">Abitur</h3></div>
    {subjects.length ? <div className="grid2">{subjects.map(a => {
      const done = a.topics.filter((_, i) => s[a.id + i]).length, p = done / a.topics.length, n = dUntil(a.d);
      const areas = [...new Set(a.topics.map(x => x[0]))];
      return <section key={a.id} className="card">
        <div className="row nowrap top"><div className="fl1"><h3 className="m0">{a.n}</h3><span className="small mut">{a.k} · {WD[pD(a.d).getDay()].slice(0, 2)}, {fmtD(a.d)}</span></div><div className="cnt"><b>{n}</b><span>Tage</span></div></div>
        <div className="fit mt"><div className="bar"><i style={{ width: Math.round(p * 100) + '%' }} /></div><span>{done}/{a.topics.length}</span></div>
        {areas.map(ar => <div key={ar}><h4 className="sub">{ar}</h4>{a.topics.map((x, i) => x[0] !== ar ? null : <div key={i} className={cls('li', s[a.id + i] && 'done')}><Check on={!!s[a.id + i]} label="Kann ich" onClick={() => patchSettings({ abi: { ...s, [a.id + i]: !s[a.id + i] } })} /><div className="t">{x[1]}</div></div>)}</div>)}
        <div className="row mt">
          <button className="btn sm" onClick={async () => { const nn = await ensureNote(a.n + ' – Übersicht', 'Schule'); go('vault', nn.id); }}>Übersicht im Vault</button>
          <Ext u={a.src}>Prüfungsschwerpunkte</Ext>
          <button className="btn sm pri" onClick={() => ask('Frag mich 5 Abi-Fragen zu ' + a.n + ', eine nach der anderen. Bevorzuge Themen, die ich noch nicht abgehakt habe. Warte jeweils auf meine Antwort.')}><Icon n="spark" s={15} /> Abfragen</button>
        </div>
      </section>;
    })}</div> : <Empty>Deine Abi-Fächer erscheinen hier, sobald deine Daten übernommen sind.</Empty>}

    {edit && 'c' in edit && <CellDialog cell={cells[edit.c]} title={['', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'][+edit.c.split('-')[0]] + ', Block ' + edit.c.split('-')[1] + (T.ab ? ' (' + wSel + '-Woche)' : '')}
      onClose={() => setEdit(null)} onSave={c => { const key = T.ab && wSel === 'B' ? 'cellsB' : 'cells'; const nc = { ...(T[key] || {}) }; if (c.f) nc[edit.c] = c; else delete nc[edit.c]; save({ ...T, [key]: nc }); setEdit(null); }} />}
    {edit && 'p' in edit && <Modal title={'Block ' + edit.p + ' – Uhrzeit'} onClose={() => setEdit(null)}>
      <Form onSubmit={v => { const times = [...T.times]; times[edit.p - 1] = { s: v.s, e: v.e }; save({ ...T, times }); setEdit(null); }}>
        <div className="two"><Field label="Beginn"><input type="time" name="s" defaultValue={T.times[edit.p - 1]?.s} required /></Field><Field label="Ende"><input type="time" name="e" defaultValue={T.times[edit.p - 1]?.e} required /></Field></div>
      </Form></Modal>}
  </div>;
}

function CellDialog({ cell, title, onClose, onSave }: { cell?: TTCell; title: string; onClose: () => void; onSave: (c: TTCell) => void }) {
  return <Modal title={title} onClose={onClose}>
    <Form onSubmit={v => onSave({ f: v.f.trim(), r: v.r.trim(), l: v.l.trim() })} danger={cell?.f ? <button type="button" className="btn" onClick={() => onSave({ f: '' })}>Leeren</button> : undefined}>
      <Field label="Fach"><input name="f" defaultValue={cell?.f} autoFocus autoComplete="off" /></Field>
      <div className="two"><Field label="Raum"><input name="r" defaultValue={cell?.r} autoComplete="off" /></Field><Field label="Lehrkraft"><input name="l" defaultValue={cell?.l} autoComplete="off" /></Field></div>
    </Form>
  </Modal>;
}
