// Ernährung: Essen als Text eintragen → Kalorien, Eiweiß, Kohlenhydrate, Fett. Ziele aus Körperdaten.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../lib/data';
import { put, del, patchSettings } from '../lib/db';
import { today, addDays, fmtShort, nowHM, uid, cls, WD, pD } from '../lib/util';
import { loadFoods, extendDB, parseMeal, lineFor, sum, searchFoods, mealTypeAt, MEAL_T, ageOf, goals, type FoodDB, type Food } from '../lib/food';
import { Card, Empty, Icon, toast, Field } from '../components/ui';
import { BigRing, Meter, Bars } from '../components/viz';
import { Scanner, ProductSheet, ProductForm } from '../components/FoodScan';
import { loadBrands, searchProducts, offLookup, offSearch, toFood, pName, type PInfo } from '../lib/products';
import type { Product } from '../lib/types';
import type { Meal, MealType, FoodLine, Body } from '../lib/types';

type Line = FoodLine & { q?: string; man?: boolean };
const fmtDay = (d: string) => d === today() ? 'Heute' : d === addDays(today(), -1) ? 'Gestern' : fmtShort(d);

export default function Ernaehrung() {
  const d = useData();
  const [db, setDb] = useState<FoodDB | null>(null);
  useEffect(() => { loadFoods().then(setDb); }, []);
  const prodMap = useMemo(() => new Map(d.product.map(p => ['off:' + p.code, toFood(p)])), [d.product]);
  const xdb = useMemo(() => db ? extendDB(db, [...prodMap.values()]) : null, [db, prodMap]);
  const foodOf = (fid?: string) => fid ? (db?.byId.get(fid) || prodMap.get(fid)) : undefined;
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
    if (!xdb || touched) return;
    const t = setTimeout(() => { const r = parseMeal(xdb!, text); setLines(ls => [...r.items, ...ls.filter(l => l.man)]); setUnknown(r.unknown); }, 160);
    return () => clearTimeout(t);
  }, [text, xdb, touched]);
  const cur = sum(lines);

  const setGrams = (i: number, gStr: string) => {
    const gNum = Math.max(0, +gStr || 0);
    setTouched(true);
    setLines(ls => ls.map((l, j) => { if (j !== i) return l; const f = foodOf(l.fid); return f ? { ...lineFor(f, gNum), q: l.q } : { ...l, g: gNum }; }));
  };
  const addFood = (f: Food, g?: number) => { const u = f.def.u; const gg = g ?? f.def.q * (f.units[u] ?? (u === 'g' || u === 'ml' ? 1 : 100)); setLines(ls => [...ls, { ...lineFor(f, gg), q: f.n, man: true }]); };
  const reset = () => { setText(''); setLines([]); setUnknown([]); setEditId(null); setTouched(false); setTime(nowHM()); setType(mealTypeAt(nowHM())); };
  const save = async () => {
    if (!lines.length) { toast('Nichts erkannt – schreib z. B. „2 Scheiben Toast mit Käse“'); return; }
    const m: Meal = { id: editId || uid('meal'), k: 'meal', date: day, time, type, text: text.trim() || lines.map(l => l.n).join(', '), items: lines.map(({ q: _q, man: _m, ...l }) => l) };
    await put(m); toast(editId ? 'Mahlzeit geändert' : `Eingetragen: ${cur.kcal} kcal · ${Math.round(cur.p)} g Eiweiß`); reset();
  };
  const edit = (m: Meal) => { setEditId(m.id); setText(m.text); setLines(m.items); setTouched(true); setTime(m.time); setType(m.type || mealTypeAt(m.time)); setUnknown([]); scrollTo({ top: 0, behavior: 'smooth' }); };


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
          <label className="nut-g"><input type="number" inputMode="numeric" min={0} value={l.g} onChange={e => setGrams(i, e.target.value)} aria-label={'Menge ' + l.n} /><span>{foodOf(l.fid)?.ml ? 'ml' : 'g'}</span></label>
          <span className="nut-k tnum">{l.kcal}<small> kcal</small></span>
          <span className="nut-p tnum">{Math.round(l.p)}<small> g E</small></span>
          <button className="ib xs" onClick={() => { setTouched(true); setLines(ls => ls.filter((_, j) => j !== i)); }} aria-label="Entfernen"><Icon n="x" s={14} /></button>
        </div>)}
        <div className="nut-sum"><span>Zusammen</span><b className="tnum">{cur.kcal} kcal</b><span className="tnum">E {Math.round(cur.p)} g · KH {Math.round(cur.c)} g · F {Math.round(cur.f)} g</span></div>
      </div>}
      {unknown.length > 0 && <p className="small gold m0 mt8">Nicht erkannt: {unknown.join(', ')} – füg es unten über die Suche hinzu oder schreib es anders.</p>}
      <FoodSearch db={db} onAdd={addFood} />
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

/** Suche: eigene Produkte, allgemeine Lebensmittel, Marken (offline) und Open Food Facts (online) + Barcode-Scanner */
function FoodSearch({ db, onAdd }: { db: FoodDB | null; onAdd: (f: Food, g?: number) => void }) {
  const d = useData();
  const [q, setQ] = useState('');
  const [brands, setBrands] = useState<PInfo[] | null>(null);
  const [online, setOnline] = useState<{ q: string; res: PInfo[]; err?: string; busy?: boolean } | null>(null);
  const [sheet, setSheet] = useState<PInfo | null>(null);
  const [form, setForm] = useState<(Partial<PInfo> & { code: string }) | null>(null);
  const [scan, setScan] = useState(false);
  const [looking, setLooking] = useState(false);
  const lastCall = useRef(0);
  const loadB = () => { if (!brands) loadBrands().then(setBrands, () => setBrands([])); };
  const own = useMemo<PInfo[]>(() => [...d.product].sort((a, b) => (b.used || 0) - (a.used || 0)).map(p => ({ ...p, scans: 1000 })), [d.product]);
  const s = q.trim();
  const gen = db && s.length > 1 ? searchFoods(db, s, 6) : [];
  const ownHits = s.length > 1 ? searchProducts(own, s, 5) : [];
  const brandHits = brands && s.length > 1 ? searchProducts(brands, s, 10).filter(x => !ownHits.some(o => o.code === x.code)) : [];
  // Online erst nach kurzer Tipp-Pause und höchstens alle 6,5 s (Open Food Facts erlaubt ca. 10 Suchen pro Minute)
  useEffect(() => {
    if (s.length < 3) return;
    const wait = Math.max(1100, 6500 - (Date.now() - lastCall.current));
    const t = setTimeout(async () => {
      lastCall.current = Date.now();
      setOnline({ q: s, res: [], busy: true });
      try { setOnline({ q: s, res: await offSearch(s) }); } catch (e) { setOnline({ q: s, res: [], err: (e as Error).message }); }
    }, wait);
    return () => clearTimeout(t);
  }, [s]);
  const onHits = online && online.q === s ? online.res.filter(x => !ownHits.some(o => o.code === x.code) && !brandHits.some(o => o.code === x.code)).slice(0, 10) : [];

  const saveProduct = async (p: PInfo) => {
    const { scans: _s, incomplete: _i, ...rest } = p;
    const prev = d.product.find(x => x.code === p.code);
    const item: Product = { ...(prev || {}), ...rest, id: 'prod_' + p.code, k: 'product', used: Date.now() } as Product;
    await put(item); return item;
  };
  const add = async (p: PInfo, g: number) => { const it = await saveProduct(p); onAdd(toFood(it), g); setSheet(null); setQ(''); toast(`${pName(p)} hinzugefügt – jetzt „Eintragen“ tippen`); };
  const onCode = async (code: string) => {
    setScan(false); setLooking(true);
    try {
      const mine = d.product.find(x => x.code === code);
      if (mine) { setSheet(mine); return; }
      const bl = brands || await loadBrands().catch(() => [] as PInfo[]); if (!brands) setBrands(bl);
      const off = bl.find(x => x.code === code);
      if (off) { setSheet(off); return; }
      const r = await offLookup(code);
      if (r && !r.incomplete) setSheet(r);
      else { toast(r ? 'Produkt gefunden, aber Nährwerte fehlen – bitte einmal von der Packung abtippen' : 'Produkt noch nicht in der Datenbank – bitte einmal eintragen'); setForm(r ? { ...r } : { code }); }
    } catch { toast('Keine Verbindung – Werte bitte von der Packung eintragen'); setForm({ code }); }
    finally { setLooking(false); }
  };
  const unit = (p: PInfo) => p.ml ? 'ml' : 'g';
  const PRow = ({ p, tag }: { p: PInfo; tag?: string }) => <button onClick={() => setSheet(p)}>
    <span className="fl1"><span className="ink">{p.n}</span>{p.b && <small> · {p.b}</small>}{(p.qty || p.pkg) && <small className="dim"> · {p.qty || `${p.pkg} ${unit(p)}`}</small>}</span>
    {tag && <span className="tag v">{tag}</span>}
    <span className="small dim tnum">{p.per100.kcal} kcal / 100 {unit(p)}</span>
  </button>;
  const any = gen.length || ownHits.length || brandHits.length || onHits.length || (online && online.q === s);
  return <div className="nut-search mt">
    <div className="row nowrap">
      <input value={q} onChange={e => setQ(e.target.value)} onFocus={loadB} placeholder="Produkt oder Lebensmittel suchen, z. B. „Kinder Überraschung“" aria-label="Lebensmittel suchen" />
      <button className="btn scan-btn" onClick={() => { loadB(); setScan(true); }} aria-label="Barcode scannen"><Icon n="scan" s={18} /><span className="hide-xs">Scannen</span></button>
    </div>
    {!s && own.length > 0 && <div className="chips mt8">{own.slice(0, 8).map(p => <button key={p.code} className="chip xs" onClick={() => setSheet(p)}>{p.n.length > 28 ? p.n.slice(0, 27) + '…' : p.n}</button>)}</div>}
    {looking && <p className="small mut m0 mt8">Suche Produkt …</p>}
    {s.length > 1 && any ? <div className="nut-hits">
      {ownHits.length > 0 && <><div className="nut-hh">Deine Produkte</div>{ownHits.map(p => <PRow key={'o' + p.code} p={p} />)}</>}
      {gen.length > 0 && <><div className="nut-hh">Lebensmittel</div>{gen.map(f => <button key={f.id} onClick={() => { onAdd(f); setQ(''); }}><span className="fl1 ink">{f.n}</span><span className="small dim tnum">{f.per100.kcal} kcal · {f.per100.p} g E / 100 {f.ml ? 'ml' : 'g'}</span></button>)}</>}
      {brandHits.length > 0 && <><div className="nut-hh">Marken</div>{brandHits.map(p => <PRow key={'b' + p.code} p={p} />)}</>}
      {online && online.q === s && <><div className="nut-hh">Online (Open Food Facts){online.busy ? ' – sucht …' : ''}</div>
        {online.err ? <p className="small gold m0 pad8">{online.err}</p> : !online.busy && !onHits.length ? <p className="small dim m0 pad8">Online nichts Weiteres gefunden.</p> : onHits.map(p => <PRow key={'n' + p.code} p={p} />)}</>}
    </div> : null}
    {scan && <Scanner onCode={onCode} onClose={() => setScan(false)} />}
    {sheet && <ProductSheet p={sheet} onClose={() => setSheet(null)} onAdd={g => add(sheet, g)} onEdit={() => { setForm({ ...sheet }); setSheet(null); }} />}
    {form && <ProductForm init={form} onClose={() => setForm(null)} onSave={async p => { await saveProduct(p); setForm(null); setSheet(p); toast('Produkt gespeichert'); }} />}
  </div>;
}
