// Handball: Spiele, Training, Tabelle, D-Jugend-Übungen und Trainingsplaner
import { useState } from 'react';
import { useData, handball, games, wdOf } from '../lib/data';
import { put, patchSettings } from '../lib/db';
import { ask, openDialog } from '../lib/nav';
import { today, fmtD, WD, pD, rel, dUntil, uid, cls } from '../lib/util';
import { Card, Empty, Icon, Ext, toast } from '../components/ui';
import { DRILLS, DRILL_CATS } from '../data/drills';
import type { DrillPlan, Item } from '../lib/types';

export default function Handball() {
  const d = useData();
  const hb = handball(d), g = games(d), plan = d.settings.dplan || [];
  const [cat, setCat] = useState('alle');
  const drills = DRILLS.filter(x => cat === 'alle' || x.cat === cat);
  const planMin = plan.reduce((n, id) => n + (DRILLS.find(x => x.id === id)?.min || 0), 0);
  const setPlan = (p: string[]) => patchSettings({ dplan: p });
  const plans = [...d.plan].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const isHome = (home: string) => (hb.teams || []).some(t => home.includes(t.n));

  return <div>
    <div className="g12">
      <Card title="Nächste Spiele" className="s7" extra={hb.at ? 'Stand ' + fmtD(hb.at) : ''}>
        {g.slice(0, 8).map((x, i) => <div key={i} className="li"><span className="time">{x.h}</span><div className="t"><b className="fw6">{x.home} – {x.away}</b><small>{WD[pD(x.d).getDay()].slice(0, 2)}, {fmtD(x.d)} ({rel(dUntil(x.d))}) · {isHome(x.home) ? 'Heimspiel' : 'Auswärts'}{x.hall ? ' · ' + x.hall : ''}</small></div><span className="tag r">{(hb.teams || []).find(t => t.id === x.team)?.n.split(' ').pop() || x.team}</span></div>)}
        {!g.length && <Empty>Keine Spiele eingetragen.</Empty>}
        <button className="btn sm mt" onClick={() => ask('Such im Web nach den nächsten Spielen und dem aktuellen Tabellenstand meiner Handball-Teams und fass es kurz zusammen.')}><Icon n="spark" s={15} /> Jarvis: aktuelle Ergebnisse suchen</button>
      </Card>
      <Card title="Training" className="s5" extra={<button className="ib xs" onClick={() => openDialog('training')} aria-label="Training hinzufügen"><Icon n="plus" s={15} /></button>}>
        {[...d.training].sort((a, b) => a.wd - b.wd || a.from.localeCompare(b.from)).map(t => <div key={t.id} className={cls('li click', t.wd === wdOf(today()) && 'hl')} onClick={() => openDialog('training', t.id)}><span className="time">{['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][t.wd]}</span><div className="t">{t.t}<small>{t.from}–{t.to}{t.where ? ' · ' + t.where : ''}</small></div>{t.coach && <span className="tag y">Trainer</span>}</div>)}
        {!d.training.length && <Empty>Noch keine Trainingszeiten.</Empty>}
        <div className="row mt">{(hb.teams || []).map(t => <Ext key={t.id} u={t.u}>{t.n}</Ext>)}</div>
      </Card>
      {hb.table?.rows && <Card title="Tabelle" className="s7"><div className="scroll"><table className="tbl"><thead><tr><th>#</th><th>Mannschaft</th><th>Sp.</th><th>Tore</th><th>Pkt.</th></tr></thead><tbody>{hb.table.rows.map((r, i) => <tr key={i} className={cls((hb.teams || []).some(t => r[1]?.includes(t.n)) && 'me')}>{r.slice(0, 5).map((c, j) => <td key={j} className={j > 1 ? 'num' : ''}>{c}</td>)}</tr>)}</tbody></table></div></Card>}
      {(hb.results || []).length > 0 && <Card title="Letzte Ergebnisse" className="s5">{hb.results!.slice(0, 6).map((r, i) => <div key={i} className="li"><div className="t">{r.home} – {r.away}<small>{fmtD(r.d)}</small></div><b className="res">{r.r}</b></div>)}</Card>}
    </div>

    <div className="row mt24 mb"><h3 className="h22 m0">D-Jugend: Übungen & Trainingsplan</h3></div>
    <div className="g12">
      <section className="card s8">
        <div className="chips mb"><button className={cls('chip', cat === 'alle' && 'on')} onClick={() => setCat('alle')}>Alle</button>{DRILL_CATS.map(([k, l]) => <button key={k} className={cls('chip', cat === k && 'on')} onClick={() => setCat(k)}>{l}</button>)}</div>
        <div className="drills">{drills.map(x => <div key={x.id} className="drill">
          <div className="row nowrap top"><div className="fl1"><b>{x.n}</b><div className="small mut">{x.min} min · {x.mat}</div></div>
            <button className={cls('btn sm', !plan.includes(x.id) && 'pri')} onClick={() => setPlan(plan.includes(x.id) ? plan.filter(p => p !== x.id) : [...plan, x.id])}>{plan.includes(x.id) ? 'Im Plan' : '+ Plan'}</button></div>
          <p className="small m0 mt8">{x.d}</p><span className="tag mt8">{x.f}</span></div>)}</div>
      </section>
      <section className="card s4">
        <h3>Trainingsplan<span className="x">{planMin} / 90 min</span></h3>
        <div className="bar mb"><i style={{ width: Math.min(100, Math.round(planMin / 90 * 100)) + '%' }} /></div>
        {plan.length ? plan.map((id, i) => { const x = DRILLS.find(z => z.id === id); return x ? <div key={id} className="li"><span className="time">{i + 1}.</span><div className="t">{x.n}<small>{x.min} min</small></div>
          <button className="ib xs" disabled={!i} onClick={() => { const p = [...plan]; [p[i - 1], p[i]] = [p[i], p[i - 1]]; setPlan(p); }} aria-label="Nach oben">↑</button>
          <button className="ib xs" onClick={() => setPlan(plan.filter((_, j) => j !== i))} aria-label="Entfernen"><Icon n="x" s={14} /></button></div> : null; }) : <Empty>Füge links Übungen hinzu.</Empty>}
        {plan.length > 0 && <div className="row mt">
          <button className="btn sm pri" onClick={() => { put({ id: uid('p'), k: 'plan', date: today(), items: plan } as DrillPlan as unknown as Item); toast('Plan gespeichert'); }}>Speichern</button>
          <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(plan.map((id, i) => { const x = DRILLS.find(z => z.id === id)!; return `${i + 1}. ${x.n} (${x.min} min) – ${x.d}`; }).join('\n')); toast('Kopiert'); }}>Kopieren</button>
          <button className="btn sm" onClick={() => setPlan([])}>Leeren</button></div>}
        <button className="btn sm mt wide" onClick={() => ask('Erstelle mir einen 90-Minuten-Trainingsplan für meine Handball-D-Jugend am Freitag. Frag mich zuerst kurz nach dem Schwerpunkt.')}><Icon n="spark" s={15} /> Jarvis plant mit mir</button>
        {plans.length > 0 && <><h4 className="sub">Gespeicherte Pläne</h4>{plans.map(p => <div key={p.id} className="li"><div className="t">{fmtD(p.date)}<small>{p.items.length} Übungen</small></div><button className="btn sm" onClick={() => setPlan(p.items)}>Laden</button></div>)}</>}
      </section>
    </div>
  </div>;
}
