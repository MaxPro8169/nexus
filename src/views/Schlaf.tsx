// Schlaf: Nacht eintragen → Bewertung nach Altersempfehlung, Auswirkungen, Schlafschuld, Rhythmus.
import { useEffect, useMemo, useState } from 'react';
import { useData, handball, abi } from '../lib/data';
import { put, del } from '../lib/db';
import { today, addDays, fmtShort, cls, WD, pD, dUntil } from '../lib/util';
import { ageOf } from '../lib/food';
import { SL, target, band, stats, hints, durMin, fmtDur, fmtH, toMin, TONE_C, EFFECT_T, type Ctx } from '../lib/sleep';
import { Card, Empty, Icon, toast, Field } from '../components/ui';
import { Bars, Stat } from '../components/viz';
import type { Sleep } from '../lib/types';

const Q = ['', 'mies', 'schlecht', 'okay', 'gut', 'top'];
const fmtNight = (d: string) => d === today() ? 'Letzte Nacht' : d === addDays(today(), -1) ? 'Vorletzte Nacht' : 'Nacht auf ' + fmtShort(d);
const srcList = (s?: string | string[]) => (Array.isArray(s) ? s : (s || '').split(' | ')).map(x => x.trim()).filter(Boolean);

export default function Schlaf() {
  const d = useData();
  const age = ageOf(d.settings.profile?.geb);
  const t = target(age);
  const nights = useMemo(() => [...d.sleep].sort((a, b) => b.date.localeCompare(a.date)), [d.sleep]);

  // Eingabe (Datum = Tag, an dem du aufgewacht bist)
  const [date, setDate] = useState(today());
  const ex = d.sleep.find(s => s.date === date);
  const last = nights[0];
  const [bed, setBed] = useState('23:00');
  const [wake, setWake] = useState('06:30');
  const [q, setQ] = useState<number | undefined>();
  const [caf, setCaf] = useState(false), [screen, setScreen] = useState(false), [nap, setNap] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => {
    const s = ex || (last && { ...last, q: undefined, caf: false, screen: false, nap: false, note: '' });
    setBed(s?.bed || '23:00'); setWake(s?.wake || '06:30'); setQ(ex?.q); setCaf(!!ex?.caf); setScreen(!!ex?.screen); setNap(!!ex?.nap); setNote(ex?.note || '');
    // nur beim Wechsel des Datums bzw. wenn der Eintrag von einem anderen Gerät kommt
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, ex?.upd]);
  const min = durMin(bed, wake);
  const save = async () => {
    const s: Sleep = { id: 'sleep_' + date, k: 'sleep', date, bed, wake, min, ...(q ? { q } : {}), ...(caf ? { caf } : {}), ...(screen ? { screen } : {}), ...(nap ? { nap } : {}), ...(note.trim() ? { note: note.trim() } : {}) };
    await put(s); toast(`Gespeichert: ${fmtDur(min)} Schlaf`);
  };

  // Auswertung der gewählten Nacht (gespeichert oder gerade eingegeben)
  const cur: Sleep = ex && ex.bed === bed && ex.wake === wake ? { ...ex, q, caf, screen, nap } : { id: '', k: 'sleep', date, bed, wake, min, q, caf, screen, nap };
  const all = useMemo(() => [...d.sleep.filter(s => s.date !== date), cur], [d.sleep, date, cur.bed, cur.wake]); // eslint-disable-line react-hooks/exhaustive-deps
  const st = stats(all, date, t);
  const b = band(min, t);
  const ctx = useMemo<Ctx>(() => {
    const c: Ctx = {};
    const g = (handball(d).games || []).find(x => x.d === date || x.d === addDays(date, 1));
    if (g) c.gameTomorrow = g.d;
    const exams = [...d.deadline.filter(x => /klausur|prüfung|abi|test|klassenarbeit|lk|vortrag/i.test(x.t)).map(x => x.d), ...abi(d).map(x => x.d)];
    const e = exams.map(x => ({ d: x })).find(x => x.d && x.d > date && x.d <= addDays(date, 3));
    if (e) c.examSoon = e.d;
    const bedDay = toMin(bed) >= 12 * 60 ? addDays(date, -1) : date;
    const wd = pD(bedDay).getDay() || 7;
    const tr = d.training.filter(x => x.wd === wd).sort((a, b2) => b2.to.localeCompare(a.to))[0];
    if (tr) c.trainingEnd = tr.to;
    return c;
  }, [d, date, bed]);
  const hs = hints(cur, st, t, ctx);
  const bad = b.tone === 'bad' || b.tone === 'warn';
  const effects = Object.entries(SL.effects).filter(([k]) => bad ? true : ['innere_uhr', 'schlafzyklen'].includes(k));

  // 14 Nächte
  const chart = Array.from({ length: 14 }, (_, i) => addDays(today(), i - 13)).map(k => { const s = d.sleep.find(x => x.date === k); return { k, label: WD[pD(k).getDay()].slice(0, 2), v: s ? s.min / 60 : null }; });
  const regTone = st.sdBed == null ? undefined : st.sdBed <= SL.regularity.goodMaxSdMin ? 'good' : st.sdBed <= SL.regularity.warnSdMin ? 'warn' : 'bad';

  return <div className="g12">
    <Card className="s5" title={ex ? 'Nacht bearbeiten' : 'Nacht eintragen'} extra={<input type="date" className="auto" value={date} max={today()} onChange={e => e.target.value && setDate(e.target.value)} aria-label="Aufgewacht am" />}>
      <div className="two">
        <Field label="Eingeschlafen"><input type="time" value={bed} onChange={e => setBed(e.target.value)} /></Field>
        <Field label="Aufgewacht"><input type="time" value={wake} onChange={e => setWake(e.target.value)} /></Field>
      </div>
      <div className="sl-dur mt"><span className="small mut">Geschlafen</span><b className="tnum">{fmtDur(min)}</b></div>
      <p className="small mut m0 mt16">Wie erholt fühlst du dich?</p>
      <div className="chips mt8">{[1, 2, 3, 4, 5].map(n => <button key={n} className={cls('chip', q === n && 'on')} onClick={() => setQ(q === n ? undefined : n)}>{Q[n]}</button>)}</div>
      <p className="small mut m0 mt16">Was war gestern?</p>
      <div className="chips mt8">
        <button className={cls('chip', caf && 'on')} onClick={() => setCaf(!caf)}>Koffein am Nachmittag/Abend</button>
        <button className={cls('chip', screen && 'on')} onClick={() => setScreen(!screen)}>Handy im Bett</button>
        <button className={cls('chip', nap && 'on')} onClick={() => setNap(!nap)}>Langes Nickerchen</button>
      </div>
      <input className="mt" value={note} onChange={e => setNote(e.target.value)} placeholder="Notiz (optional), z. B. „oft aufgewacht“" aria-label="Notiz" />
      <div className="row end mt"><button className="btn pri" onClick={save}><Icon n="check" s={16} /> {ex ? 'Speichern' : 'Eintragen'}</button></div>
    </Card>

    <Card className="s7 sl-res" title={fmtNight(date)} extra={ex ? <span>gespeichert</span> : <span className="gold">noch nicht gespeichert</span>}>
      <div className="sl-head">
        <div className="sl-big tnum" style={{ color: TONE_C[b.tone] }}>{fmtDur(min)}</div>
        <div>
          <span className="sl-badge" style={{ color: TONE_C[b.tone], borderColor: TONE_C[b.tone] }}>{b.label}</span>
          <p className="small dim m0 mt8">Empfohlen in deinem Alter{age != null ? ` (${age})` : ''}: {t.min}–{t.max} Stunden</p>
        </div>
      </div>
      <SleepScale min={min} t={t} />
      <p className="sl-text">{b.text}</p>
      {b.tips.length > 0 && <ul className="sl-tips">{b.tips.map((x, i) => <li key={i}>{x}</li>)}</ul>}
      {hs.length > 0 && <div className="sl-hints">{hs.map(h => <div key={h.if} className="sl-hint"><Icon n="bolt" s={15} /><span>{h.text}</span></div>)}</div>}
    </Card>

    <Card className="s12" title="Dein Rhythmus" extra={`${d.sleep.length} ${d.sleep.length === 1 ? 'Nacht' : 'Nächte'} eingetragen`}>
      <div className="kpis">
        <Stat v={st.avg7 != null ? fmtH(st.avg7) : '–'} l={`Ø letzte 7 Nächte${st.n7 && st.n7 < 7 ? ` (${st.n7})` : ''}`} tone={st.avg7 == null ? undefined : st.avg7 >= t.min * 60 ? 'good' : st.avg7 >= (t.min - 1) * 60 ? 'warn' : 'bad'} />
        <Stat v={st.n7 ? fmtH(st.debt) : '–'} l={st.n7 ? st.debtLvl.label : 'Schlafschuld'} tone={st.n7 ? (st.debtLvl.tone as 'good' | 'warn' | 'bad') : undefined} />
        <Stat v={st.sdBed != null ? `± ${Math.round(st.sdBed)} min` : '–'} l="Schwankung der Bettzeit" tone={regTone} />
        <Stat v={st.jet != null ? `${st.jet > 0 ? '+' : ''}${fmtH(st.jet)}` : '–'} l="Wochenende später" tone={st.jet == null ? undefined : st.jet > 120 ? 'bad' : st.jet > 60 ? 'warn' : 'good'} />
      </div>
      <Bars data={chart} lo={t.min} hi={t.max} fmt={v => fmtH(v * 60)} onPick={k => setDate(k)} sel={date} color="linear-gradient(180deg,#9fd0ff,#4b8dff)" height={130} />
      <p className="small dim m0 mt8">Heller Streifen = empfohlene {t.min}–{t.max} h. {SL.debt.text}</p>
      {st.sdBed != null && <p className="small dim m0 mt8">{SL.regularity.text}</p>}
    </Card>

    <Card className="s7" title={bad ? 'Was zu wenig Schlaf bewirkt' : 'Gut zu wissen'}>
      <div className="sl-eff">{effects.map(([k, e]) => <details key={k}><summary>{EFFECT_T[k] || k}</summary><p>{e.text}</p><small>{e.src}</small></details>)}</div>
    </Card>

    <Card className="s5" title="Letzte Nächte">
      {nights.length ? nights.slice(0, 10).map(s => { const bb = band(s.min, t); return <div key={s.id} className={cls('li click', s.date === date && 'sel')} onClick={() => setDate(s.date)}>
        <span className="time">{fmtShort(s.date).slice(0, 2)}</span>
        <div className="t">{fmtDur(s.min)}<small>{s.bed}–{s.wake}{s.q ? ' · ' + Q[s.q] : ''}{dUntil(s.date) === 0 ? ' · heute' : ''}</small></div>
        <span className="tag" style={{ color: TONE_C[bb.tone] }}>{bb.label}</span>
        <button className="ib xs" onClick={e => { e.stopPropagation(); if (confirm('Eintrag löschen?')) del(s.id); }} aria-label="Löschen"><Icon n="trash" s={14} /></button>
      </div>; }) : <Empty>Noch keine Nacht eingetragen.</Empty>}
    </Card>

    <Card className="s12" title="Besser schlafen">
      <ul className="sl-tips two-col">{SL.tips.map((x, i) => <li key={i}>{x}</li>)}</ul>
      <details className="mt"><summary className="small mut">Quellen</summary>
        <ul className="sl-src">{[t.src, ...srcList(SL.tipsSrc), b.src].flatMap(srcList).filter((x, i, a) => a.indexOf(x) === i).map((x, i) => <li key={i}>{x}</li>)}</ul>
      </details>
      <p className="small dim m0 mt16">{SL.disclaimer}</p>
    </Card>
  </div>;
}

/** Skala 4–12 h mit Empfehlungsbereich und Marker */
function SleepScale({ min, t }: { min: number; t: { min: number; max: number } }) {
  const lo = 4, hi = 12, x = (h: number) => ((Math.min(hi, Math.max(lo, h)) - lo) / (hi - lo)) * 100;
  return <div className="sl-scale" aria-hidden="true">
    <div className="sl-track"><i className="sl-zone" style={{ left: x(t.min) + '%', width: x(t.max) - x(t.min) + '%' }} /><b className="sl-mark" style={{ left: x(min / 60) + '%' }} /></div>
    <div className="sl-ticks">{[4, 6, 8, 10, 12].map(h => <span key={h} style={{ left: x(h) + '%' }}>{h} h</span>)}</div>
  </div>;
}
