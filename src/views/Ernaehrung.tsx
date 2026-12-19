// Ernährung: Essen als Text eintragen → Kalorien, Eiweiß, Kohlenhydrate, Fett. Ziele aus Körperdaten.
import { useEffect, useMemo, useState } from 'react';
import { useData } from '../lib/data';
import { put, del, patchSettings } from '../lib/db';
import { today, addDays, fmtShort, nowHM, uid, cls, WD, pD } from '../lib/util';
import { loadFoods, parseMeal, lineFor, sum, searchFoods, mealTypeAt, MEAL_T, ageOf, goals, type FoodDB, type Food } from '../lib/food';
import { Card, Empty, Icon, toast, Field } from '../components/ui';
import { BigRing, Meter, Bars } from '../components/viz';
import type { Meal, MealType, FoodLine, Body } from '../lib/types';

type Line = FoodLine & { q?: string };
const fmtDay = (d: string) => d === today() ? 'Heute' : d === addDays(today(), -1) ? 'Gestern' : fmtShort(d);

export default function Ernaehrung() {
  const d = useData();
  const [db, setDb] = useState<FoodDB | null>(null);
  useEffect(() => { loadFoods().then(setDb); }, []);
  const [day, setDay] = useState(today());
  const s = d.settings;
  const g = goals(s.body, ageOf(s.profile?.geb), s.foodGoals);
  const meals = useMemo(() => d.meal.filter(m => m.date === day).sort((a, b) => a.time.localeCompare(b.time)), [d.meal, day]);
  const tot = sum(meals.flatMap(m => m.items));

  // Eingabe
  const [text, setText] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [time, setTime] = useState(nowHM());
  const [type, setType] = useState<MealType>(mealTypeAt(nowHM()));
  const [editId, setEditId] = useState<string | null>(null);
  const [touched, setTouched] = useState(false); // Mengen von Hand geändert → nicht mehr neu aus dem Text rechnen
  useEffect(() => {
    if (!db || touched) return;
    const t = setTimeout(() => { const r = parseMeal(db, text); setLines(r.items); setUnknown(r.unknown); }, 160);
    return () => clearTimeout(t);
  }, [text, db, touched]);
  const cur = sum(lines);

  const setGrams = (i: number, gStr: string) => {
    const gNum = Math.max(0, +gStr || 0);
    setTouched(true);
    setLines(ls => ls.map((l, j) => { if (j !== i) return l; const f = l.fid && db?.byId.get(l.fid); return f ? { ...lineFor(f, gNum), q: l.q } : { ...l, g: gNum }; }));
  };
  const addFood = (f: Food) => { setTouched(true); const u = f.def.u; const gg = f.def.q * (f.units[u] ?? 100); setLines(ls => [...ls, { ...lineFor(f, gg), q: f.n }]); setQ(''); };
  const reset = () => { setText(''); setLines([]); setUnknown([]); setEditId(null); setTouched(false); setTime(nowHM()); setType(mealTypeAt(nowHM())); };
  const save = async () => {
    if (!lines.length) { toast('Nichts erkannt – schreib z. B. „2 Scheiben Toast mit Käse“'); return; }
    const m: Meal = { id: editId || uid('meal'), k: 'meal', date: day, time, type, text: text.trim() || lines.map(l => l.n).join(', '), items: lines.map(({ q: _q, ...l }) => l) };
    await put(m); toast(editId ? 'Mahlzeit geändert' : `Eingetragen: ${cur.kcal} kcal · ${Math.round(cur.p)} g Eiweiß`); reset();
  };
  const edit = (m: Meal) => { setEditId(m.id); setText(m.text); setLines(m.items); setTouched(true); setTime(m.time); setType(m.type || mealTypeAt(m.time)); setUnknown([]); scrollTo({ top: 0, behavior: 'smooth' }); };

  // Suche
  const [q, setQ] = useState('');
  const hits = db && q.length > 1 ? searchFoods(db, q, 8) : [];

  // Woche
  const week = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6)).map(k => { const ms = d.meal.filter(m => m.date === k); return { k, label: WD[pD(k).getDay()].slice(0, 2), v: ms.length ? sum(ms.flatMap(m => m.items)).kcal : null, p: ms.length ? sum(ms.flatMap(m => m.items)).p : null }; });
  const logged = week.filter(w => w.v != null);
  const avgK = logged.length ? logged.reduce((a, w) => a + (w.v || 0), 0) / logged.length : 0;
  const avgP = logged.length ? logged.reduce((a, w) => a + (w.p || 0), 0) / logged.length : 0;

  const left = g.kcal - tot.kcal;
  return <div className="g12">
    <Card className="s8 nut-today" title={<><button className="ib xs" onClick={() => setDay(addDays(day, -1))} aria-label="Vorheriger Tag"><Icon n="back" s={16} /></button><span className="day-t">{fmtDay(day)}</span><button className="ib xs" disabled={day >= today()} onClick={() => setDay(addDays(day, 1))} aria-label="Nächster Tag"><Icon n="fwd" s={16} /></button></>}
      extra={day !== today() ? <button className="btn xs" onClick={() => setDay(today())}>Heute</button> : <span>{meals.length} {meals.length === 1 ? 'Mahlzeit' : 'Mahlzeiten'}</span>}>
      <div className="nut-top">
        <BigRing v={tot.kcal} max={g.kcal} label={<>{tot.kcal}<small> kcal</small></>} sub={left >= 0 ? `noch ${left} kcal` : `${-left} kcal drüber`} />
        <div className="nut-meters">
          <Meter label="Eiweiß" v={tot.p} max={g.p} color="linear-gradient(90deg,#4b8dff,#9fd0ff)" />
          <Meter label="Kohlenhydrate" v={tot.c} max={g.c} color="linear-gradient(90deg,#e8a33a,#ffd27a)" />
          <Meter label="Fett" v={tot.f} max={g.f} color="linear-gradient(90deg,#a874ff,#d4b8ff)" />
          <Meter label="Ballaststoffe" v={tot.fib} max={30} color="linear-gradient(90deg,#22b07a,#8ff0c4)" />
        </div>
      </div>
    </Card>

    <Card className="s4" title="Letzte 7 Tage" extra={logged.length ? `Ø ${Math.round(avgK)} kcal · Ø ${Math.round(avgP)} g Eiweiß` : ''}>
      <Bars data={week} lo={g.kcal * 0.9} hi={g.kcal * 1.1} onPick={setDay} sel={day} />
      <p className="small dim m0 mt8">Der helle Streifen ist dein Zielbereich (±10 %). Tipp auf einen Tag, um ihn anzusehen.</p>
    </Card>

    <Card className="s7" title={editId ? 'Mahlzeit bearbeiten' : 'Essen eintragen'} extra={editId ? <button className="btn xs" onClick={reset}>Abbrechen</button> : undefined}>
      <textarea className="nut-in" rows={2} value={text} onChange={e => { setText(e.target.value); if (touched && !editId) setTouched(false); }} placeholder="Was hast du gegessen? z. B. „3 Eier mit 2 Scheiben Toast und Schinken“ oder „200 g Magerquark mit Haferflocken und Banane“" />
      <div className="row mt">
        <div className="chips">{(Object.keys(MEAL_T) as MealType[]).map(k => <button key={k} className={cls('chip', type === k && 'on')} onClick={() => setType(k)}>{MEAL_T[k]}</button>)}</div>
        <input type="time" className="auto" value={time} onChange={e => setTime(e.target.value)} aria-label="Uhrzeit" />
      </div>
      {!db && <p className="small dim">Nährwerttabelle lädt …</p>}
      {lines.length > 0 && <div className="nut-lines mt">
        {lines.map((l, i) => <div key={i} className="nut-line">
          <div className="fl1"><b>{l.n}</b>{l.q && l.q !== l.n && <small>„{l.q}“</small>}</div>
          <label className="nut-g"><input type="number" inputMode="numeric" min={0} value={l.g} onChange={e => setGrams(i, e.target.value)} aria-label={'Menge ' + l.n} /><span>{l.fid && db?.byId.get(l.fid)?.ml ? 'ml' : 'g'}</span></label>
          <span className="nut-k tnum">{l.kcal}<small> kcal</small></span>
          <span className="nut-p tnum">{Math.round(l.p)}<small> g E</small></span>
          <button className="ib xs" onClick={() => { setTouched(true); setLines(ls => ls.filter((_, j) => j !== i)); }} aria-label="Entfernen"><Icon n="x" s={14} /></button>
        </div>)}
        <div className="nut-sum"><span>Zusammen</span><b className="tnum">{cur.kcal} kcal</b><span className="tnum">E {Math.round(cur.p)} g · KH {Math.round(cur.c)} g · F {Math.round(cur.f)} g</span></div>
      </div>}
      {unknown.length > 0 && <p className="small gold m0 mt8">Nicht erkannt: {unknown.join(', ')} – füg es unten über die Suche hinzu oder schreib es anders.</p>}
      <div className="nut-search mt">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Lebensmittel suchen und hinzufügen …" aria-label="Lebensmittel suchen" />
        {hits.length > 0 && <div className="nut-hits">{hits.map(f => <button key={f.id} onClick={() => addFood(f)}><span className="fl1">{f.n}</span><span className="small dim tnum">{f.per100.kcal} kcal · {f.per100.p} g E / 100 {f.ml ? 'ml' : 'g'}</span></button>)}</div>}
      </div>
      <div className="row end mt"><button className="btn pri" onClick={save} disabled={!lines.length}><Icon n="check" s={16} /> {editId ? 'Speichern' : 'Eintragen'}</button></div>
    </Card>

    <Card className="s5" title={fmtDay(day) === 'Heute' ? 'Heute gegessen' : 'Gegessen am ' + fmtShort(day)}>
      {meals.length ? (Object.keys(MEAL_T) as MealType[]).map(t => { const ms = meals.filter(m => (m.type || mealTypeAt(m.time)) === t); if (!ms.length) return null; const st = sum(ms.flatMap(m => m.items)); return <div key={t}>
        <h4 className="sub row between"><span>{MEAL_T[t]}</span><span className="tnum">{st.kcal} kcal · {Math.round(st.p)} g E</span></h4>
        {ms.map(m => { const t2 = sum(m.items); return <div key={m.id} className="li click" onClick={() => edit(m)}>
          <span className="time">{m.time}</span>
          <div className="t">{m.text}<small>{m.items.map(i => `${i.n} ${i.g} g`).join(' · ')}</small></div>
          <span className="small tnum ink">{t2.kcal}</span>
          <button className="ib xs" onClick={e => { e.stopPropagation(); if (confirm('Mahlzeit löschen?')) del(m.id); }} aria-label="Löschen"><Icon n="trash" s={14} /></button>
        </div>; })}
      </div>; }) : <Empty>Noch nichts eingetragen.</Empty>}
    </Card>

    <GoalsCard />
  </div>;
}

function GoalsCard() {
  const d = useData(), s = d.settings, b = s.body || {};
  const age = ageOf(s.profile?.geb);
  const g = goals(s.body, age, s.foodGoals);
  const [open, setOpen] = useState(!g.computed);
  const setB = (p: Partial<Body>) => patchSettings({ body: { ...b, ...p } });
  return <Card className="s12" title="Deine Ziele" extra={<button className="btn xs" onClick={() => setOpen(o => !o)}>{open ? 'Fertig' : 'Anpassen'}</button>}>
    <div className="kpis">
      <div className="kpi"><b>{g.kcal}</b><span>kcal pro Tag</span></div>
      <div className="kpi"><b>{g.p} g</b><span>Eiweiß</span></div>
      <div className="kpi"><b>{g.c} g</b><span>Kohlenhydrate</span></div>
      <div className="kpi"><b>{g.f} g</b><span>Fett</span></div>
    </div>
    {!g.computed && <p className="small gold">Trag Gewicht und Größe ein, dann rechne ich deinen Bedarf genau aus. Bis dahin sind das Richtwerte.</p>}
    {open && <div className="g12 mt16">
      <div className="s6 stack">
        <div className="three">
          <Field label="Gewicht (kg)"><input type="number" inputMode="decimal" value={b.kg ?? ''} onChange={e => setB({ kg: +e.target.value || undefined })} /></Field>
          <Field label="Größe (cm)"><input type="number" inputMode="numeric" value={b.cm ?? ''} onChange={e => setB({ cm: +e.target.value || undefined })} /></Field>
          <Field label="Geschlecht"><select value={b.sex || 'm'} onChange={e => setB({ sex: e.target.value as 'm' | 'w' })}><option value="m">männlich</option><option value="w">weiblich</option></select></Field>
        </div>
        <Field label="Wie aktiv bist du?"><select value={b.pal || 1.7} onChange={e => setB({ pal: +e.target.value })}>
          <option value={1.4}>wenig (Schule, kaum Sport)</option><option value={1.55}>mäßig (2–3× Sport pro Woche)</option><option value={1.7}>aktiv (4–5× Training pro Woche)</option><option value={1.85}>sehr aktiv (fast täglich Training)</option><option value={2.0}>extrem (2× täglich / körperliche Arbeit)</option>
        </select></Field>
        <Field label="Ziel"><select value={b.goal || 'halten'} onChange={e => setB({ goal: e.target.value as Body['goal'] })}><option value="aufbau">Muskelaufbau (+300 kcal)</option><option value="halten">Gewicht halten</option><option value="definition">Definition (−400 kcal)</option></select></Field>
        {age != null && <p className="small dim m0">Alter aus deinem Profil: {age} Jahre.</p>}
      </div>
      <div className="s6 stack">
        <p className="small mut m0">Eigene Ziele (leer lassen = automatisch berechnet):</p>
        <div className="two">
          {(['kcal', 'p', 'c', 'f'] as const).map(k => <Field key={k} label={{ kcal: 'Kalorien', p: 'Eiweiß (g)', c: 'Kohlenhydrate (g)', f: 'Fett (g)' }[k]}><input type="number" inputMode="numeric" placeholder={String(goals(s.body, age).kcal && goals(s.body, age)[k])} value={s.foodGoals?.[k] ?? ''} onChange={e => patchSettings({ foodGoals: { ...s.foodGoals, [k]: +e.target.value || undefined } })} /></Field>)}
        </div>
        <p className="small dim m0">So wird gerechnet: Grundumsatz nach Mifflin-St Jeor × Aktivität, Eiweiß 1,8 g pro kg (2,0 bei Definition, Empfehlung der ISSN für Kraftsportler: 1,6–2,2 g/kg), Fett ca. 28 % der Kalorien, Rest Kohlenhydrate. Die Nährwerte sind Schätzungen aus einer Tabelle (USDA und typische deutsche Packungsangaben) – für einen groben Überblick, nicht grammgenau.</p>
      </div>
    </div>}
  </Card>;
}
