// Gym: Training mit Gewichten loggen, Plan aus Splits, Übungsdatenbank mit Bildern, Verlauf mit Rekorden.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../lib/data';
import { put, del, patchSettings } from '../lib/db';
import { today, addDays, fmtShort, uid, cls, pD } from '../lib/util';
import { useRoute, go } from '../lib/nav';
import {
  loadGym, searchEx, imgUrl, MUSCLE, EQ, LVL, CAT, MGROUPS, bestFor, lastFor, isPR, volume, setsDone, fmtKg, fmtSet, setsPerMuscle,
  restSec, MAX_SETS, fromDay, nextDay, done as isDone, type GymDB, type Exercise, type Split,
} from '../lib/gym';
import { Card, Empty, Icon, NumIn, toast, Modal } from '../components/ui';
import { Bars, Stat } from '../components/viz';
import type { Workout, WoEx, SetLog, GymPlan } from '../lib/types';

/** Geräte, bei denen ein Satz ohne Gewicht nicht zählt */
const WEIGHTED = ['langhantel', 'kurzhantel', 'kabelzug', 'maschine', 'kettlebell', 'sz-stange'];
type Tab = 'training' | 'plan' | 'uebungen' | 'verlauf';
const TABS: [Tab, string][] = [['training', 'Training'], ['plan', 'Plan'], ['uebungen', 'Übungen'], ['verlauf', 'Verlauf']];
const exName = (db: GymDB | null, id: string, fb?: string) => db?.byId.get(id)?.de || fb || id;
const srcs = (s?: string | string[]) => (Array.isArray(s) ? s : (s || '').split(' | ')).map(x => x.trim()).filter(Boolean);

export default function Gym() {
  const { param } = useRoute();
  const tab: Tab = (TABS.some(t => t[0] === param) ? param : 'training') as Tab;
  const [db, setDb] = useState<GymDB | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { loadGym().then(setDb, e => setErr(String(e))); }, []);
  const [detail, setDetail] = useState<string | null>(null);
  return <>
    <div className="gym-tabs">{TABS.map(([k, l]) => <button key={k} className={cls(tab === k && 'on')} onClick={() => go('gym', k === 'training' ? '' : k)}>{l}</button>)}</div>
    {err && <Card><p className="red m0">Übungen konnten nicht geladen werden: {err}</p></Card>}
    {tab === 'training' && <Training db={db} onInfo={setDetail} />}
    {tab === 'plan' && <Plan db={db} onInfo={setDetail} />}
    {tab === 'uebungen' && <Library db={db} onInfo={setDetail} />}
    {tab === 'verlauf' && <History db={db} onInfo={setDetail} />}
    {detail && db && <ExDetail db={db} id={detail} onClose={() => setDetail(null)} />}
  </>;
}

/* ---------------- Training ---------------- */
function Training({ db, onInfo }: { db: GymDB | null; onInfo: (id: string) => void }) {
  const d = useData();
  const plan = d.settings.gym;
  const active = d.workout.filter(w => !w.done).sort((a, b) => (b.start || 0) - (a.start || 0))[0];
  const nd = nextDay(d.workout, plan);
  const start = async (i: number | null) => {
    const id = uid('wo');
    const w: Workout = i == null || !plan ? { id, k: 'workout', date: today(), name: 'Freies Training', ex: [], start: Date.now() } : fromDay(db, plan, i, id, today());
    await put(w);
  };
  if (active) return <ActiveWorkout key={active.id} db={db} w={active} onInfo={onInfo} />;
  const week = d.workout.filter(w => w.done && w.date > addDays(today(), -7));
  return <div className="g12">
    <Card className="s8 gym-hero" title="Heute trainieren">
      {plan?.days.length ? <>
        <p className="small mut m0">Dein Plan{plan.split && db ? ': ' + (db.splits.find(s => s.id === plan.split)?.name || 'eigener Plan') : ''} · als Nächstes dran:</p>
        <div className="gym-days mt">{plan.days.map((day, i) => <button key={i} className={cls('gym-day', i === nd && 'next')} onClick={() => start(i)}>
          <span className="small dim">Tag {i + 1}{i === nd ? ' · dran' : ''}</span>
          <b>{day.name}</b>
          <span className="small mut">{day.ex.length} Übungen{day.focus?.length ? ' · ' + day.focus.map(f => MUSCLE[f] || f).slice(0, 3).join(', ') : ''}</span>
          <span className="gym-go"><Icon n="fwd" s={16} /></span>
        </button>)}</div>
        <button className="btn sm mt" onClick={() => start(null)}><Icon n="plus" s={14} /> Freies Training ohne Plan</button>
      </> : <>
        <p className="m0">Du hast noch keinen Trainingsplan. Such dir einen Split aus (z. B. Push/Pull/Beine, Oberkörper/Unterkörper oder Arnold-Split) – du kannst ihn danach frei anpassen.</p>
        <div className="row mt16"><button className="btn pri" onClick={() => go('gym', 'plan')}>Split auswählen</button><button className="btn" onClick={() => start(null)}>Freies Training</button></div>
      </>}
    </Card>
    <Card className="s4" title="Diese Woche">
      <div className="kpis one">
        <Stat v={week.length} l={week.length === 1 ? 'Training' : 'Trainings'} />
        <Stat v={fmtKg(week.reduce((a, w) => a + volume(w), 0) / 1000) + ' t'} l="bewegt (kg × Wdh.)" />
        <Stat v={week.reduce((a, w) => a + setsDone(w), 0)} l="Sätze" />
      </div>
    </Card>
    <RecentList db={db} n={4} />
  </div>;
}

function ActiveWorkout({ db, w, onInfo }: { db: GymDB | null; w: Workout; onInfo: (id: string) => void }) {
  const d = useData();
  const [cur, setCur] = useState(w);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef(false), latest = useRef(w);
  const flush = (nw: Workout) => { pending.current = false; put(nw); };
  const save = (nw: Workout, now = false) => { latest.current = nw; setCur(nw); clearTimeout(t.current); pending.current = true; if (now) flush(nw); else t.current = setTimeout(() => flush(nw), 500); };
  useEffect(() => () => { clearTimeout(t.current); if (pending.current) put(latest.current); }, []);
  // Änderungen von einem anderen Gerät übernehmen – aber nie, solange hier noch Eingaben ungespeichert sind
  useEffect(() => { if (pending.current) return; if (JSON.stringify(w.ex) !== JSON.stringify(latest.current.ex) || w.name !== latest.current.name) { latest.current = w; setCur(w); } }, [w]);
  const [rest, setRest] = useState<{ end: number; total: number } | null>(null);
  const [adding, setAdding] = useState(false);
  const planDay = w.day != null ? d.settings.gym?.days[w.day] : undefined;

  const setEx = (i: number, f: (e: WoEx) => WoEx, now = false) => { const c = latest.current; save({ ...c, ex: c.ex.map((e, j) => j === i ? f(e) : e) }, now); };
  const setSet = (i: number, j: number, p: Partial<SetLog>, now = false) => setEx(i, e => ({ ...e, sets: e.sets.map((s, k) => k === j ? { ...s, ...p } : s) }), now);
  const toggle = (i: number, j: number) => {
    const s = latest.current.ex[i].sets[j];
    if (!s.done && !(s.reps! > 0)) { toast('Trag erst die Wiederholungen ein'); return; }
    if (!s.done && s.kg == null && WEIGHTED.includes(db?.byId.get(latest.current.ex[i].ex)?.eq || '')) { toast('Trag erst dein Gewicht ein'); return; }
    setSet(i, j, { done: !s.done }, true);
    if (!s.done) { const sec = restSec(planDay?.ex.find(p => p.id === cur.ex[i].ex)?.rest || cur.ex[i].note); setRest({ end: Date.now() + sec * 1000, total: sec }); }
  };
  const finish = async () => {
    const n = setsDone(latest.current);
    if (!n && !confirm('Noch kein Satz abgehakt. Training trotzdem beenden?')) return;
    clearTimeout(t.current); pending.current = false;
    const c = latest.current;
    await put({ ...c, done: true, end: Date.now(), ex: c.ex.map(e => ({ ...e, sets: e.sets.filter(s => s.done || s.kg || s.reps) })).filter(e => e.sets.length) });
    toast(`Stark! ${n} Sätze · ${fmtKg(volume(cur))} kg bewegt`);
  };
  const cancel = async () => { if (confirm('Training verwerfen? Die Eingaben gehen verloren.')) { clearTimeout(t.current); pending.current = false; await del(cur.id); } };
  const addEx = (x: Exercise) => { { const c = latest.current; save({ ...c, ex: [...c.ex, { ex: x.id, n: x.de, sets: Array.from({ length: 3 }, () => ({ kg: null, reps: null, done: false })), target: '3 × 8–12' }] }, true); } setAdding(false); };
  const mins = Math.max(0, Math.round((Date.now() - (cur.start || Date.now())) / 60000));
  const doneN = setsDone(cur), allN = cur.ex.reduce((a, e) => a + e.sets.length, 0);

  return <div className="gym-active">
    <Card className="gym-head" title={<><span className="live-dot" />{cur.name}</>} extra={<span className="tnum">{mins} min · {doneN}/{allN} Sätze</span>}>
      <div className="bar"><i style={{ width: allN ? (doneN / allN) * 100 + '%' : 0 }} /></div>
      <div className="row mt between">
        <button className="btn sm" onClick={cancel}><Icon n="trash" s={14} /> Verwerfen</button>
        <button className="btn pri" onClick={finish}><Icon n="check" s={16} /> Training beenden</button>
      </div>
    </Card>
    {cur.ex.map((e, i) => <ExLog key={i + e.ex} db={db} w={cur} e={e} i={i} onInfo={onInfo} setSet={setSet} toggle={toggle}
      add={() => setEx(i, x => ({ ...x, sets: [...x.sets, { kg: x.sets[x.sets.length - 1]?.kg ?? null, reps: x.sets[x.sets.length - 1]?.reps ?? null, done: false }] }), true)}
      removeSet={j => setEx(i, x => ({ ...x, sets: x.sets.filter((_, k) => k !== j) }), true)}
      remove={() => { if (confirm(`${exName(db, e.ex, e.n)} aus diesem Training entfernen?`)) { const c = latest.current; save({ ...c, ex: c.ex.filter((_, k) => k !== i) }, true); } }}
      move={dir => { const c = latest.current, ex = [...c.ex]; const k = i + dir; if (k < 0 || k >= ex.length) return; [ex[i], ex[k]] = [ex[k], ex[i]]; save({ ...c, ex }, true); }} />)}
    <button className="btn wide gym-addex" onClick={() => setAdding(true)}><Icon n="plus" s={16} /> Übung hinzufügen</button>
    {adding && db && <Picker db={db} onPick={addEx} onClose={() => setAdding(false)} />}
    {rest && <RestTimer {...rest} onClose={() => setRest(null)} onAdd={s => setRest(r => r && { end: r.end + s * 1000, total: r.total + s })} />}
  </div>;
}

function ExLog({ db, w, e, i, onInfo, setSet, toggle, add, removeSet, remove, move }: {
  db: GymDB | null; w: Workout; e: WoEx; i: number; onInfo: (id: string) => void;
  setSet: (i: number, j: number, p: Partial<SetLog>) => void; toggle: (i: number, j: number) => void; add: () => void; removeSet: (j: number) => void; remove: () => void; move: (d: number) => void;
}) {
  const d = useData();
  const x = db?.byId.get(e.ex);
  const last = useMemo(() => lastFor(d.workout, e.ex, w.id), [d.workout, e.ex, w.id]);
  const best = useMemo(() => bestFor(d.workout.filter(o => o.id !== w.id), e.ex), [d.workout, e.ex, w.id]);
  const bw = !x || x.eq === 'koerpergewicht';
  return <Card className="gym-ex">
    <div className="gym-ex-h">
      {x?.img ? <img src={imgUrl(x.img)} alt="" loading="lazy" onClick={() => onInfo(e.ex)} /> : <span className="gym-ex-ph" onClick={() => onInfo(e.ex)}><Icon n="gym" /></span>}
      <div className="fl1">
        <button className="gym-ex-n" onClick={() => onInfo(e.ex)}>{exName(db, e.ex, e.n)}</button>
        <div className="small dim">{e.target ? 'Ziel ' + e.target : ''}{e.note ? ' · Pause ' + e.note : ''}</div>
        {last ? <div className="small mut">Letztes Mal ({fmtShort(last.date)}): {last.sets.map(fmtSet).join(', ')}</div> : <div className="small dim">Zum ersten Mal – nimm ein Gewicht, mit dem du die Ziel-Wiederholungen sauber schaffst.</div>}
      </div>
      <div className="gym-ex-a">
        <button className="ib xs" onClick={() => move(-1)} aria-label="Nach oben"><Icon n="up" s={14} /></button>
        <button className="ib xs" onClick={remove} aria-label="Übung entfernen"><Icon n="x" s={14} /></button>
      </div>
    </div>
    <div className="gym-sets">
      <div className="gym-set hd"><span>Satz</span><span>{bw ? 'Zusatz kg' : 'kg'}</span><span>Wdh.</span><span /></div>
      {e.sets.map((s, j) => { const pr = isPR(d.workout, w, e.ex, s) && best.rm > 0; return <div key={j} className={cls('gym-set', s.done && 'ok')}>
        <span className="gym-sn">{j + 1}{pr && <em title="Neuer Rekord">PR</em>}</span>
        <NumIn dec value={s.kg} placeholder={last?.sets[j]?.kg != null ? fmtKg(last.sets[j].kg!) : '–'} onValue={kg => setSet(i, j, { kg })} onClear={() => setSet(i, j, { kg: null })} aria-label={`Satz ${j + 1} Gewicht`} />
        <NumIn value={s.reps} placeholder={last?.sets[j]?.reps != null ? String(last.sets[j].reps) : '–'} onValue={reps => setSet(i, j, { reps })} onClear={() => setSet(i, j, { reps: null })} aria-label={`Satz ${j + 1} Wiederholungen`} />
        <span className="gym-set-a">
          <button className={cls('gym-ck', s.done && 'on')} onClick={() => toggle(i, j)} aria-label={s.done ? 'Satz offen' : 'Satz erledigt'} aria-pressed={!!s.done}><Icon n="check" s={16} /></button>
          <button className="ib xs gym-rm" onClick={() => removeSet(j)} aria-label="Satz löschen"><Icon n="x" s={12} /></button>
        </span>
      </div>; })}
    </div>
    <div className="row between mt8">
      <button className="btn xs" onClick={add}><Icon n="plus" s={12} /> Satz</button>
      {best.rm > 0 && <span className="small dim tnum">Bestwert: {fmtKg(best.kg)} kg × {best.kgReps} · 1RM ≈ {fmtKg(best.rm)} kg</span>}
    </div>
  </Card>;
}

function RestTimer({ end, total, onClose, onAdd }: { end: number; total: number; onClose: () => void; onAdd: (s: number) => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  const left = Math.max(0, Math.ceil((end - now) / 1000));
  const fired = useRef(false);
  useEffect(() => { if (left === 0 && !fired.current) { fired.current = true; navigator.vibrate?.([180, 80, 180]); } }, [left]);
  return <div className={cls('rest', left === 0 && 'go')} role="timer">
    <svg viewBox="0 0 40 40" width="40" height="40"><circle cx="20" cy="20" r="16" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="4" /><circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(100.5 * left / total).toFixed(1)} 100.5`} transform="rotate(-90 20 20)" /></svg>
    <div><b className="tnum">{left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Los!'}</b><span>{left ? 'Pause' : 'Nächster Satz'}</span></div>
    <button className="btn xs" onClick={() => onAdd(30)}>+30 s</button>
    <button className="ib xs" onClick={onClose} aria-label="Pause schließen"><Icon n="x" s={14} /></button>
  </div>;
}

/* ---------------- Plan ---------------- */
function Plan({ db, onInfo }: { db: GymDB | null; onInfo: (id: string) => void }) {
  const d = useData();
  const plan = d.settings.gym;
  const [pick, setPick] = useState(!plan?.days.length);
  const [addTo, setAddTo] = useState<number | null>(null);
  const setPlan = (p: GymPlan) => patchSettings({ gym: p });
  const take = (s: Split) => {
    if (plan?.days.length && !confirm(`Deinen aktuellen Plan durch „${s.name}“ ersetzen?`)) return;
    setPlan({ split: s.id, days: s.days.map(x => ({ name: x.name, focus: x.focus, ex: x.ex.map(e => ({ ...e })) })) });
    setPick(false); toast(`„${s.name}“ übernommen – du kannst alles anpassen`); scrollTo({ top: 0, behavior: 'smooth' });
  };
  const upd = (i: number, f: (x: GymPlan['days'][number]) => GymPlan['days'][number]) => plan && setPlan({ ...plan, days: plan.days.map((x, j) => j === i ? f(x) : x) });
  const cur = db && plan?.split ? db.splits.find(s => s.id === plan.split) : undefined;

  return <div className="g12">
    {plan?.days.length ? <Card className="s12" title={cur ? cur.name : 'Dein Plan'} extra={<button className="btn xs" onClick={() => setPick(p => !p)}>{pick ? 'Splits ausblenden' : 'Anderen Split wählen'}</button>}>
      <div className="plan-days">{plan.days.map((day, i) => <div key={i} className="plan-day">
        <div className="row nowrap"><input className="plan-dn" value={day.name} onChange={e => upd(i, x => ({ ...x, name: e.target.value }))} aria-label="Name des Tages" />
          <button className="ib xs" onClick={() => { if (confirm(`Tag „${day.name}“ löschen?`)) setPlan({ ...plan, days: plan.days.filter((_, j) => j !== i) }); }} aria-label="Tag löschen"><Icon n="trash" s={14} /></button></div>
        {day.ex.map((p, k) => { const x = db?.byId.get(p.id); return <div key={k} className="plan-ex">
          <button className="fl1 plan-exn" onClick={() => onInfo(p.id)}>{exName(db, p.id)}{p.note && <small>{p.note}</small>}</button>
          <span className="plan-nums"><label><NumIn className="plan-in" min={1} max={MAX_SETS} value={p.sets} onValue={sets => upd(i, x2 => ({ ...x2, ex: x2.ex.map((q, m) => m === k ? { ...q, sets } : q) }))} aria-label="Sätze" />Sätze</label>
            <label><input className="plan-in w" title={p.reps} value={p.reps} onChange={e => upd(i, x2 => ({ ...x2, ex: x2.ex.map((q, m) => m === k ? { ...q, reps: e.target.value } : q) }))} aria-label="Wiederholungen" />Wdh.</label>
            <label><NumIn dec className="plan-in kg" value={p.kg} placeholder="–" onValue={kg => upd(i, x2 => ({ ...x2, ex: x2.ex.map((q, m) => m === k ? { ...q, kg } : q) }))} onClear={() => upd(i, x2 => ({ ...x2, ex: x2.ex.map((q, m) => m === k ? { ...q, kg: undefined } : q) }))} aria-label="Gewicht in kg" />kg</label></span>
          <span className="gym-ex-a">
            <button className="ib xs" disabled={k === 0} onClick={() => upd(i, x2 => { const ex = [...x2.ex]; [ex[k - 1], ex[k]] = [ex[k], ex[k - 1]]; return { ...x2, ex }; })} aria-label="Nach oben"><Icon n="up" s={13} /></button>
            <button className="ib xs" onClick={() => upd(i, x2 => ({ ...x2, ex: x2.ex.filter((_, m) => m !== k) }))} aria-label={'Entfernen ' + (x?.de || '')}><Icon n="x" s={13} /></button>
          </span>
        </div>; })}
        <button className="btn xs mt8" onClick={() => setAddTo(i)}><Icon n="plus" s={12} /> Übung</button>
      </div>)}
        <button className="plan-day add" onClick={() => setPlan({ ...plan, days: [...plan.days, { name: 'Tag ' + (plan.days.length + 1), ex: [] }] })}><Icon n="plus" /> Tag hinzufügen</button>
      </div>
    </Card> : null}

    {pick && <>
      <h3 className="s12 gym-h">Split auswählen</h3>
      {!db ? <Card className="s12"><p className="dim m0">Lädt …</p></Card> : db.splits.map(s => <Card key={s.id} className="s6 split">
        <div className="row between nowrap"><h3 className="m0">{s.name}</h3><span className="tag">{s.tpw}× pro Woche</span></div>
        <div className="row mt8">{s.level && <span className="tag v">{s.level}</span>}{s.goal && <span className="tag b">{s.goal}</span>}{s.pattern && <span className="tag">{s.pattern}</span>}</div>
        {s.desc && <p className="small mt">{s.desc}</p>}
        {s.forWhom && <p className="small mut m0"><b className="ink">Für wen:</b> {s.forWhom}</p>}
        <div className="split-pc mt">
          {!!s.pros?.length && <ul className="pros">{s.pros.map((p, i) => <li key={i}>{p}</li>)}</ul>}
          {!!s.cons?.length && <ul className="cons">{s.cons.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        </div>
        <details className="mt8"><summary className="small">Tage und Übungen ansehen ({s.days.length} Tage)</summary>
          {s.days.map((day, i) => <div key={i} className="mt8"><b className="small ink">{day.name}</b><div className="small mut">{day.ex.map(e => `${exName(db, e.id)} ${e.sets}×${e.reps}`).join(' · ')}</div></div>)}
          {srcs(s.src).length > 0 && <p className="xs dim mt8">Quellen: {srcs(s.src).join(' · ')}</p>}
        </details>
        <div className="row end mt"><button className={cls('btn sm', plan?.split !== s.id && 'pri')} onClick={() => take(s)}>{plan?.split === s.id ? 'Neu übernehmen' : 'Diesen Split nehmen'}</button></div>
      </Card>)}
    </>}

    {db && <Card className="s12" title="So trainierst du sinnvoll">
      <div className="sl-eff">{db.guide.sections.map((g, i) => <details key={i}><summary>{g.title}</summary><ul className="sl-tips">{g.points.map((p, k) => <li key={k}>{p}</li>)}</ul>{srcs(g.src).length > 0 && <small>{srcs(g.src).join(' · ')}</small>}</details>)}</div>
    </Card>}
    {addTo != null && db && plan && <Picker db={db} onClose={() => setAddTo(null)} onPick={x => { upd(addTo, day => ({ ...day, ex: [...day.ex, { id: x.id, sets: 3, reps: x.mech === 'isolation' ? '10–15' : '8–12', rest: x.mech === 'isolation' ? '60–90 s' : '2 min' }] })); setAddTo(null); toast(x.de + ' hinzugefügt'); }} />}
  </div>;
}

/* ---------------- Übungen ---------------- */
function Library({ db, onInfo }: { db: GymDB | null; onInfo: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('');
  const [eq, setEq] = useState('');
  const [all, setAll] = useState(false);
  const list = useMemo(() => db ? searchEx(db, q, { group, eq, all }, 80) : [], [db, q, group, eq, all]);
  return <Card title="Übungen" extra={db ? `${db.ex.length} Übungen` : ''}>
    <div className="row nowrap"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Suchen, z. B. Bizeps-Curl, Bankdrücken, Lat Pulldown …" aria-label="Übung suchen" />
      <select className="auto" value={eq} onChange={e => setEq(e.target.value)} aria-label="Gerät"><option value="">Alle Geräte</option>{Object.entries(EQ).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
    <div className="chips mt"><button className={cls('chip', !group && 'on')} onClick={() => setGroup('')}>Alle</button>{MGROUPS.map(([k, l]) => <button key={k} className={cls('chip', group === k && 'on')} onClick={() => setGroup(group === k ? '' : k)}>{l}</button>)}</div>
    <label className="row small mut mt"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> Alle Übungen zeigen (sonst nur die wichtigsten)</label>
    {!db ? <p className="dim">Lädt …</p> : list.length ? <div className="lib mt16">{list.map(x => <button key={x.id} className="lib-it" onClick={() => onInfo(x.id)}>
      {x.img ? <img src={imgUrl(x.img)} alt="" loading="lazy" /> : <span className="gym-ex-ph"><Icon n="gym" /></span>}
      <div className="fl1"><b>{x.de}</b><small>{x.pm.map(m => MUSCLE[m] || m).join(', ')} · {EQ[x.eq] || x.eq}</small></div>
      {x.top && <span className="tag r">Top</span>}
    </button>)}</div> : <Empty>Keine Übung gefunden.</Empty>}
  </Card>;
}

function Picker({ db, onPick, onClose }: { db: GymDB; onPick: (x: Exercise) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('');
  const list = useMemo(() => searchEx(db, q, { group, all: !!q }, 40), [db, q, group]);
  return <Modal title="Übung wählen" onClose={onClose} wide>
    <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Suchen …" aria-label="Übung suchen" />
    <div className="chips mt8">{MGROUPS.map(([k, l]) => <button key={k} className={cls('chip xs', group === k && 'on')} onClick={() => setGroup(group === k ? '' : k)}>{l}</button>)}</div>
    <div className="lib mt picker">{list.map(x => <button key={x.id} className="lib-it" onClick={() => onPick(x)}>
      {x.img ? <img src={imgUrl(x.img)} alt="" loading="lazy" /> : <span className="gym-ex-ph"><Icon n="gym" /></span>}
      <div className="fl1"><b>{x.de}</b><small>{x.pm.map(m => MUSCLE[m] || m).join(', ')} · {EQ[x.eq] || x.eq}</small></div>
      <Icon n="plus" s={16} />
    </button>)}</div>
  </Modal>;
}

function ExDetail({ db, id, onClose }: { db: GymDB; id: string; onClose: () => void }) {
  const d = useData();
  const x = db.byId.get(id);
  const [img, setImg] = useState(0);
  useEffect(() => { if (!x?.img) return; const t = setInterval(() => setImg(i => 1 - i), 1400); return () => clearInterval(t); }, [x?.img]);
  const best = useMemo(() => bestFor(d.workout, id), [d.workout, id]);
  const plan = d.settings.gym;
  if (!x) return <Modal title="Übung" onClose={onClose}><p>Unbekannte Übung.</p></Modal>;
  const cues = db.cues[id];
  const add = (i: number) => { if (!plan) return; patchSettings({ gym: { ...plan, days: plan.days.map((day, j) => j === i ? { ...day, ex: [...day.ex, { id, sets: 3, reps: x.mech === 'isolation' ? '10–15' : '8–12', rest: x.mech === 'isolation' ? '60–90 s' : '2 min' }] } : day) } }); toast(`${x.de} zu „${plan.days[i].name}“ hinzugefügt`); };
  return <Modal title={x.de} onClose={onClose} wide>
    <div className="exd">
      {x.img && <div className="exd-img"><img src={imgUrl(x.img, 0)} alt={x.de + ' Start'} className={cls(img === 0 && 'on')} /><img src={imgUrl(x.img, 1)} alt={x.de + ' Ende'} className={cls(img === 1 && 'on')} /></div>}
      <div className="exd-info">
        <p className="small dim m0">{x.en}</p>
        <div className="row mt8"><span className="tag r">{x.pm.map(m => MUSCLE[m] || m).join(', ')}</span>{x.sm.length > 0 && <span className="tag">+ {x.sm.map(m => MUSCLE[m] || m).join(', ')}</span>}</div>
        <div className="row mt8"><span className="tag b">{EQ[x.eq] || x.eq}</span><span className="tag v">{LVL[x.lvl] || x.lvl}</span><span className="tag">{CAT[x.cat] || x.cat}</span>{x.mech && <span className="tag">{x.mech === 'compound' ? 'Mehrgelenkig' : 'Isolation'}</span>}</div>
        {cues?.length ? <><h4 className="sub">So geht's richtig</h4><ul className="sl-tips">{cues.map((c, i) => <li key={i}>{c}</li>)}</ul></> : null}
        {best.hist.length > 0 && <><h4 className="sub">Deine Werte</h4>
          <div className="kpis one3"><Stat v={fmtKg(best.kg) + ' kg'} l={`schwerstes (× ${best.kgReps})`} /><Stat v={fmtKg(best.rm) + ' kg'} l="1RM geschätzt" /><Stat v={best.hist.length} l="Einheiten" /></div>
          {best.hist.length > 1 && <Bars data={best.hist.slice(-10).map(h => ({ k: h.date, label: fmtShort(h.date).slice(4, 9), v: h.rm }))} fmt={v => fmtKg(v)} height={90} color="linear-gradient(180deg,#ff7a52,#e10600)" />}
        </>}
        {plan?.days.length ? <><h4 className="sub">Zum Plan hinzufügen</h4><div className="chips">{plan.days.map((day, i) => <button key={i} className="chip" onClick={() => add(i)}><Icon n="plus" s={12} /> {day.name}</button>)}</div></> : null}
        {x.img && <p className="xs dim mt16">Bilder: free-exercise-db (gemeinfrei)</p>}
      </div>
    </div>
  </Modal>;
}

/* ---------------- Verlauf ---------------- */
function RecentList({ db, n }: { db: GymDB | null; n?: number }) {
  const d = useData();
  const ws = useMemo(() => d.workout.filter(w => w.done).sort((a, b) => b.date.localeCompare(a.date) || (b.start || 0) - (a.start || 0)), [d.workout]);
  const [open, setOpen] = useState<string | null>(null);
  return <Card className="s12" title="Letzte Trainings" extra={n && ws.length > n ? <button className="btn xs" onClick={() => go('gym', 'verlauf')}>Alle</button> : undefined}>
    {ws.length ? ws.slice(0, n || 60).map(w => { const min = w.end && w.start ? Math.round((w.end - w.start) / 60000) : null; return <div key={w.id}>
      <div className={cls('li click', open === w.id && 'sel')} onClick={() => setOpen(open === w.id ? null : w.id)}>
        <span className="time">{fmtShort(w.date).slice(0, 2)}<small>{fmtShort(w.date).slice(4)}</small></span>
        <div className="t">{w.name}<small>{setsDone(w)} Sätze · {fmtKg(volume(w))} kg{min ? ` · ${min} min` : ''}</small></div>
        <button className="ib xs" onClick={e => { e.stopPropagation(); if (confirm('Training löschen?')) del(w.id); }} aria-label="Löschen"><Icon n="trash" s={14} /></button>
      </div>
      {open === w.id && <div className="wo-detail">{w.ex.map((e, i) => <div key={i} className="row nowrap"><b className="small ink fl1">{exName(db, e.ex, e.n)}</b><span className="small mut tnum">{e.sets.filter(isDone).map(fmtSet).join(' · ')}</span></div>)}</div>}
    </div>; }) : <Empty>Noch kein Training eingetragen.</Empty>}
  </Card>;
}

function History({ db, onInfo }: { db: GymDB | null; onInfo: (id: string) => void }) {
  const d = useData();
  const ws = d.workout.filter(w => w.done);
  const weeks = Array.from({ length: 8 }, (_, i) => { const end = addDays(today(), -7 * (7 - i)); const start = addDays(end, -6); const inW = ws.filter(w => w.date >= start && w.date <= end); return { k: end, label: `${pD(start).getDate()}.${pD(start).getMonth() + 1}.`, v: inW.length ? inW.reduce((a, w) => a + volume(w), 0) / 1000 : null }; });
  const prs = useMemo(() => {
    const ids = [...new Set(ws.flatMap(w => w.ex.map(e => e.ex)))];
    return ids.map(id => ({ id, ...bestFor(ws, id) })).filter(x => x.rm > 0).sort((a, b) => b.rm - a.rm);
  }, [ws]); // eslint-disable-line react-hooks/exhaustive-deps
  const mus = db ? setsPerMuscle(db, ws.filter(w => w.date > addDays(today(), -7))) : {};
  const musList = Object.entries(MUSCLE).filter(([k]) => k !== 'hals').map(([k, l]) => ({ k, l, v: mus[k] || 0 }));
  const lastW = [...ws].sort((a, b) => b.date.localeCompare(a.date))[0];
  const thisWeek = ws.filter(w => w.date > addDays(today(), -7));
  return <div className="g12">
    <Card className="s12" title="Überblick">
      <div className="kpis">
        <Stat v={ws.length} l="Trainings gesamt" />
        <Stat v={thisWeek.length} l="letzte 7 Tage" />
        <Stat v={fmtKg(ws.reduce((a, w) => a + volume(w), 0) / 1000) + ' t'} l="insgesamt bewegt" />
        <Stat v={lastW ? fmtShort(lastW.date) : '–'} l="zuletzt trainiert" />
      </div>
      <Bars data={weeks} fmt={v => fmtKg(v) + ' t'} height={110} color="linear-gradient(180deg,#ff7a52,#e10600)" />
      <p className="small dim m0 mt8">Bewegtes Gewicht pro Woche (kg × Wiederholungen, in Tonnen).</p>
    </Card>
    <Card className="s6" title="Sätze pro Muskel (7 Tage)">
      <p className="small dim m0 mb8">Für Muskelaufbau gelten etwa 10–20 harte Sätze pro Muskel und Woche als guter Bereich (Hilfsmuskeln zählen halb).</p>
      {musList.map(m => <div key={m.k} className="mus"><span className="small">{m.l}</span><div className="bar"><i style={{ width: Math.min(100, m.v / 20 * 100) + '%', background: m.v >= 10 ? 'linear-gradient(90deg,#22b07a,#8ff0c4)' : m.v > 0 ? 'linear-gradient(90deg,#e8a33a,#ffd27a)' : undefined }} /></div><span className="small tnum mut">{fmtKg(m.v)}</span></div>)}
    </Card>
    <Card className="s6" title="Deine Rekorde">
      {prs.length ? prs.slice(0, 15).map(p => <div key={p.id} className="li click" onClick={() => onInfo(p.id)}>
        <Icon n="trophy" s={16} className="gold" />
        <div className="t">{exName(db, p.id)}<small>{p.hist.length} Einheiten</small></div>
        <span className="small tnum ink">{fmtKg(p.kg)} kg × {p.kgReps}</span>
        <span className="tag">1RM ≈ {fmtKg(p.rm)}</span>
      </div>) : <Empty>Hier erscheinen deine Bestwerte, sobald du Sätze mit Gewicht abhakst.</Empty>}
    </Card>
    <RecentList db={db} />
    <p className="s12 xs dim m0">1RM = geschätztes Maximalgewicht für eine Wiederholung nach der Epley-Formel (Gewicht × (1 + Wdh./30)). Nur ein Richtwert, kein Grund, es auszutesten.</p>
  </div>;
}
