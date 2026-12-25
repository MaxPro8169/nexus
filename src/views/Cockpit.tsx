// Cockpit: der Tag auf einen Blick
import { useEffect, useState } from 'react';
import { useData, agenda, upcoming, deadlines, bdays, schoolDay, freeDay, games, news, tasksDue } from '../lib/data';
import { put } from '../lib/db';
import { ask, go, openDialog } from '../lib/nav';
import { today, addDays, WD, MON, pad, greet, dUntil, rel, fmtD, pD, uid, cls } from '../lib/util';
import { Card, Empty, Icon, toast } from '../components/ui';
import { AgendaLi, FreeLi, TaskLi } from '../components/items';
import { createNote, dailyNote } from '../vault/ops';
import { QUICK_LINKS } from '../data/drills';
import type { Task, Brief } from '../lib/types';
import { useWeather, wxText, WeatherCard } from './weather';
import { sum, goals, ageOf } from '../lib/food';
import { nextDay, setsDone } from '../lib/gym';

function Clock() {
  const [n, setN] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setN(new Date()), 1000); return () => clearInterval(t); }, []);
  return <div className="clk">{pad(n.getHours())}:{pad(n.getMinutes())}<small>{pad(n.getSeconds())}</small></div>;
}

export function TodaySchool({ compact }: { compact?: boolean }) {
  const d = useData();
  const t = today(), now = new Date(), hm = pad(now.getHours()) + ':' + pad(now.getMinutes());
  let day = t, sd = schoolDay(d, t), label = 'Heute';
  if (!sd || sd.empty || (sd.last && sd.last.e < hm)) {
    // bis nach den Sommerferien suchen
    for (let i = 1; i < 60; i++) { const x = addDays(t, i), s = schoolDay(d, x); if (s && !s.empty) { day = x; sd = s; label = i === 1 ? 'Morgen' : WD[pD(x).getDay()] + (i < 7 ? '' : ', ' + fmtD(x)); break; } }
  }
  const free = freeDay(t);
  if (!sd || sd.empty) return <Card title="Stundenplan" className="tt-card"><Empty>Noch kein Stundenplan. <a href="#/schule">Jetzt eintragen</a></Empty></Card>;
  return <Card title={<>{label} in der Schule {sd.w && <span className="pill xs">{sd.w}-Woche</span>}</>} extra={<a href="#/schule">Woche</a>} className="tt-card">
    {free && <p className="small m0 mb8"><span className="tag g">Schulfrei</span> Heute: {free.n}{free.bis > t ? ' bis ' + fmtD(free.bis) : ''}. Das ist dein nächster Schultag:</p>}
    <div className={cls('tt-strip', compact && 'compact')}>
      {sd.list.map(l => { const nowOn = day === t && l.s <= hm && hm <= l.e; const past = day === t && l.e < hm;
        return <div key={l.p} className={cls('tt-l', nowOn && 'now', past && 'past')}><span className="time">{l.s}<small>{l.e}</small></span><b>{l.f}</b><small>{[l.r, l.l].filter(Boolean).join(' · ')}</small></div>; })}
    </div>
  </Card>;
}

export default function Cockpit() {
  const d = useData();
  const n = new Date(), t = today(), h = n.getHours();
  const wx = useWeather();
  const tasks = d.task.filter(x => !x.done && (!x.due || x.due <= t)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 7);
  const ag = agenda(d, t), up = upcoming(d, 5), evening = h >= 16;
  const dl = deadlines(d, 5), bd = bdays(d).slice(0, 4), hb = games(d).slice(0, 3), nw = news(d).items.slice(0, 5);
  const [qt, setQt] = useState(''), [qn, setQn] = useState('');
  const countdowns = [...d.deadline].filter(x => x.d >= t).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 3);
  const tom = addDays(t, 1), agT = agenda(d, tom), sdT = schoolDay(d, tom), freeT = freeDay(tom), tasksT = tasksDue(d, tom);

  return <div className="cockpit">
    <section className="card hero">
      <div>
        <p className="gr">{greet()}{d.settings.profile?.name ? ', ' + d.settings.profile.name : ''}</p>
        <Clock />
        <p className="dl">{WD[n.getDay()]}, {n.getDate()}. {MON[n.getMonth()]} {n.getFullYear()}{d.settings.profile?.ort ? ' · ' + d.settings.profile.ort : ''}{wx ? ' · ' + wxText(wx) : ''}</p>
        {countdowns.length > 0 && <div className="cd">{countdowns.map((c, i) => <div key={c.id} className={cls(i === 0 && dUntil(c.d) <= 30 && 'hot')}><b>{dUntil(c.d)}</b><span>{c.t}</span></div>)}</div>}
      </div>
      <div className="next">
        <h4 className="sub">Als Nächstes</h4>
        {up.length ? up.map((a, i) => <div key={i} className="nx"><span>{a.d === t ? '' : a.d === tom ? 'morgen ' : WD[pD(a.d).getDay()].slice(0, 2) + ' '}{a.h}</span><b>{a.t}</b>{a.p && <em>{a.p}</em>}</div>) : <p className="small mut">Nichts mehr geplant.</p>}
        <button className="btn sm pri mt" onClick={() => ask('Was ist heute wichtig? Fass meinen Tag kurz zusammen.')}><Icon n="spark" s={15} /> Jarvis: Was ist heute wichtig?</button>
      </div>
    </section>

    <TodaySchool />

    <div className="g12 mt16">
      {(() => { const b = d.all.find(x => x.id === 'brief_' + today()) as unknown as Brief | undefined; return b ? <Card title="Morgenbriefing" className="s12" extra={<a href="#/briefing">ganz lesen</a>}>
        {(b.points || []).length ? <ul className="brief-pts">{b.points!.slice(0, 8).map((p, i) => <li key={i}>{p}</li>)}</ul> : <p className="m0"><a href="#/briefing">Dein Briefing für heute ist da.</a></p>}
      </Card> : null; })()}
      {evening && <Card title="Morgen" extra="Abendvorschau" className="s5">
        {sdT && !sdT.empty && <div className="li"><span className="time">{sdT.first.s}</span><div className="t"><b className="fw6">Schule bis {sdT.last.e}</b><small>{sdT.subjects.join(', ')}</small></div><span className="tag">{sdT.w ? sdT.w + '-Woche' : 'Schule'}</span></div>}
        {freeT && <FreeLi f={freeT} />}
        {agT.map((a, i) => <AgendaLi key={i} a={a} />)}
        {tasksT.map(x => <TaskLi key={x.id} t={x} />)}
        {!agT.length && !tasksT.length && !freeT && !(sdT && !sdT.empty) && <Empty>Morgen ist noch nichts geplant.</Empty>}
      </Card>}
      <Card title="Heute" extra={ag.length + ' Termine · ' + tasks.length + ' Aufgaben'} className="s7">
        {ag.map((a, i) => <AgendaLi key={i} a={a} />)}
        {tasks.map(x => <TaskLi key={x.id} t={x} />)}
        {!ag.length && !tasks.length && <Empty>Nichts offen für heute.</Empty>}
        <form className="row mt nowrap" onSubmit={e => { e.preventDefault(); if (!qt.trim()) return; put({ id: uid('t'), k: 'task', title: qt.trim(), due: t, area: 'Privat', prio: 'normal', done: false } as Task); setQt(''); }}>
          <input value={qt} onChange={e => setQt(e.target.value)} placeholder="Schnell eine Aufgabe für heute …" aria-label="Neue Aufgabe" autoComplete="off" />
          <button className="btn pri" aria-label="Hinzufügen"><Icon n="plus" s={18} /></button>
        </form>
        <div className="row mt"><button className="btn sm" onClick={() => openDialog('rem')}><Icon n="bell" s={15} /> Erinnerung</button><button className="btn sm" onClick={() => openDialog('event')}><Icon n="cal" s={15} /> Termin</button></div>
      </Card>
      {!evening && <WeatherCard wx={wx} className="s5" />}
      <Card title="Fristen" className="s4" extra={<button className="ib xs" onClick={() => openDialog('deadline')} aria-label="Frist hinzufügen"><Icon n="plus" s={15} /></button>}>
        {dl.length ? dl.map((x, i) => { const n2 = dUntil(x.d); return <div key={i} className="li"><div className="t">{x.t}<small className={cls(n2 <= 14 && 'gold')}>{fmtD(x.d)} · {rel(n2)}</small></div></div>; }) : <Empty>Keine Fristen</Empty>}
      </Card>
      <Card title="Handball" className="s4" extra={<a href="#/handball">alle Spiele</a>}>
        {hb.length ? hb.map((g, i) => <div key={i} className="li"><span className="time">{g.h}</span><div className="t"><b className="fw6">{g.home} – {g.away}</b><small>{WD[pD(g.d).getDay()].slice(0, 2)}, {fmtD(g.d)} ({rel(dUntil(g.d))})</small></div></div>) : <Empty>Keine Spiele eingetragen.</Empty>}
      </Card>
      <Card title="Geburtstage" className="s4" extra={<button className="ib xs" onClick={() => openDialog('bday')} aria-label="Geburtstag hinzufügen"><Icon n="plus" s={15} /></button>}>
        {bd.length ? bd.map(b => <div key={b.id} className="li click" onClick={() => openDialog('bday', b.id)}><div className="t">{b.name}<small className={cls(b.in <= 7 && 'gold')}>{fmtD(b.next)} · {rel(b.in)}{b.age ? ' · wird ' + b.age : ''}</small></div></div>) : <Empty>Noch keine Geburtstage.</Empty>}
      </Card>
      <BodyCard />
      <Card title="Nachrichten" className="s6" extra={<a href="#/news">mehr</a>}>
        {nw.length ? nw.map((it, i) => <div key={i} className="li news"><div className="t"><a href={it.u} target="_blank" rel="noopener"><b className="fw6">{it.t}</b></a><small>{it.s}</small></div></div>) : <Empty>Öffne „Nachrichten“, um Schlagzeilen zu laden.</Empty>}
      </Card>
      <Card title="Schnellnotiz" className="s6">
        <form className="stack" onSubmit={async e => { e.preventDefault(); const b = qn.trim(); if (!b) return; await createNote(b.split('\n')[0].replace(/^#+\s*/, '').slice(0, 60) || 'Schnellnotiz', b, 'Inbox'); setQn(''); toast('In den Vault gelegt (Inbox)'); }}>
          <textarea rows={4} value={qn} onChange={e => setQn(e.target.value)} placeholder="Gedanke, Idee, To-do … Mit [[Titel]] verlinkst du Notizen." aria-label="Schnellnotiz" />
          <div className="row"><button className="btn">In den Vault</button><button type="button" className="btn" onClick={async () => { const nn = await dailyNote(); go('vault', nn.id); }}>Tagesnotiz öffnen</button></div>
        </form>
      </Card>
      <Card title="Schnellstart" className="s12">
        <div className="apps">{[...QUICK_LINKS.map(q => ({ ...q, u: q.n === 'WebUntis' && d.settings.untisUrl ? d.settings.untisUrl : q.u })), ...(d.settings.schulmailUrl ? [{ n: 'Schul-Mail', c: '#7a4cc2', u: d.settings.schulmailUrl }] : []), ...(d.settings.links || []).map(l => ({ n: l.t, c: '#444', u: l.u }))].map(q =>
          <a key={q.n + q.u} className="app" href={q.u} target="_blank" rel="noopener"><span style={{ background: q.c }}>{q.n.slice(0, 1)}</span>{q.n}</a>)}</div>
      </Card>
    </div>
  </div>;
}

/** Körper: heute gegessen, letzte Nacht geschlafen, Training */
function BodyCard() {
  const d = useData(), t = today();
  const age = ageOf(d.settings.profile?.geb);
  const g = goals(d.settings.body, age, d.settings.foodGoals);
  const meals = d.meal.filter(m => m.date === t);
  const tot = sum(meals.flatMap(m => m.items));
  const sl = d.sleep.find(x => x.date === t);
  const min = age != null && age >= 18 ? 7 : 8;
  const wo = d.workout.find(w => w.date === t);
  const plan = d.settings.gym;
  const nd = plan?.days.length ? plan.days[nextDay(d.workout, plan)] : null;
  const h = (m: number) => `${Math.floor(m / 60)}:${pad(Math.round(m % 60))} h`;
  return <Card title="Körper" className="s12">
    <div className="body3">
      <a href="#/ernaehrung" className="body-t"><span className="body-i"><Icon n="food" s={18} /></span><div><small>Ernährung heute</small>
        <b>{tot.kcal} <em>/ {g.kcal} kcal</em></b><span>{meals.length ? `${Math.round(tot.p)} g Eiweiß von ${g.p} g` : 'Noch nichts eingetragen'}</span></div>
        <i className="body-bar"><i style={{ width: Math.min(100, tot.kcal / g.kcal * 100) + '%' }} /></i></a>
      <a href="#/schlaf" className="body-t"><span className="body-i b"><Icon n="moon" s={18} /></span><div><small>Letzte Nacht</small>
        {sl ? <><b className={sl.min >= min * 60 ? 'green' : sl.min >= (min - 1) * 60 ? 'gold' : 'red'}>{h(sl.min)}</b><span>{sl.bed}–{sl.wake} · {sl.min >= min * 60 ? 'genug geschlafen' : 'zu wenig'}</span></> : <><b className="dim">–</b><span>Tippen und Schlaf eintragen</span></>}</div></a>
      <a href="#/gym" className="body-t"><span className="body-i g"><Icon n="gym" s={18} /></span><div><small>Gym</small>
        {wo ? <><b>{wo.name}</b><span>{wo.done ? `erledigt · ${setsDone(wo)} Sätze` : 'läuft gerade'}</span></> : nd ? <><b>{nd.name}</b><span>als Nächstes dran</span></> : <><b className="dim">Kein Plan</b><span>Split auswählen</span></>}</div></a>
    </div>
  </Card>;
}
