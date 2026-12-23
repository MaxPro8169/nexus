// Ziele & Plan, Bewerbungen, Chancen, Nachrichten
import { useEffect, useState } from 'react';
import { useData, agenda, games, STAGES, studies, jobs, closed, chancenStand, portals, news, wdOf } from '../lib/data';
import { put, patchSettings, setRef } from '../lib/db';
import { ask, go, openDialog } from '../lib/nav';
import { feeds } from '../lib/push';
import { today, addDays, fmtD, MON, WD, pD, dUntil, rel, pad, uid, cls } from '../lib/util';
import { Card, Empty, Icon, Ext, Ring, Chips, Check, toast } from '../components/ui';
import { TaskLi } from '../components/items';
import { createNote, findByTitle } from '../vault/ops';
import type { App, Job, NewsItem, Study } from '../lib/types';

/* ---------- Ziele & Plan ---------- */
export function Ziele() {
  const d = useData();
  const [tab, setTab] = useState<'plan' | 'woche'>(new Date().getDay() === 0 ? 'woche' : 'plan');
  const months: string[] = [];
  const start = new Date(); start.setDate(1);
  for (let i = -1; i < 11; i++) { const x = new Date(start.getFullYear(), start.getMonth() + i, 1); months.push(x.getFullYear() + '-' + pad(x.getMonth() + 1)); }
  const cur = today().slice(0, 7);
  return <div>
    <div className="mb"><Chips value={tab} onChange={setTab} opts={[['plan', 'Fahrplan & Ziele'], ['woche', 'Wochenrückblick']]} /></div>
    {tab === 'woche' ? <Card title="Wochenrückblick & Wochenplanung"><Week /></Card> : <>
      <Card title="Fahrplan" extra={<button className="btn sm" onClick={() => openDialog('ms')}><Icon n="plus" s={15} /> Meilenstein</button>}>
        <div className="road">{months.map(m => { const l = d.ms.filter(x => x.m === m); const [y, mo] = m.split('-');
          return <div key={m} className={cls('mo', m === cur && 'now')}><h4>{MON[+mo - 1]} {y.slice(2)}</h4>
            {l.map(x => <button key={x.id} className={cls('ms', x.done && 'dn')} onClick={() => put({ ...x, done: !x.done })} onContextMenu={e => { e.preventDefault(); openDialog('ms', x.id); }}><span className={cls('ck', x.done && 'on')} />{x.title}</button>)}
            {!l.length && <span className="small dim">—</span>}</div>; })}</div>
        <p className="small dim m0">Tippen hakt ab · lange drücken/Rechtsklick bearbeitet.</p>
      </Card>
      <div className="row mt24 mb"><h3 className="h22 m0">Ziele</h3><span className="sp1" /><button className="btn pri sm" onClick={() => openDialog('goal')}><Icon n="plus" s={15} /> Ziel</button></div>
      <div className="grid3">{d.goal.map(g => { const k = g.krs || []; const p = k.length ? k.filter(x => x.d).length / k.length : 0;
        return <section key={g.id} className="card"><div className="row nowrap top"><Ring p={p} /><div className="fl1"><h3 className="m0">{g.title}</h3><span className="tag">{g.area}</span>{g.date && <span className="tag">bis {fmtD(g.date)}</span>}</div><button className="ib" onClick={() => openDialog('goal', g.id)} aria-label="Bearbeiten"><Icon n="edit" s={17} /></button></div>
          {g.why && <p className="small mut">{g.why}</p>}
          {k.map((x, i) => <div key={i} className={cls('li', x.d && 'done')}><Check on={x.d} label="Schritt erledigt" onClick={() => put({ ...g, krs: k.map((y, j) => (j === i ? { ...y, d: !y.d } : y)) })} /><div className="t">{x.t}</div></div>)}
        </section>; })}
        {!d.goal.length && <Empty>Noch keine Ziele.</Empty>}</div>
    </>}
  </div>;
}

function Week() {
  const d = useData();
  const t = today(), mon = addDays(t, 1 - wdOf(t)), nextMon = addDays(mon, 7), weekAgo = Date.now() - 7 * 864e5;
  const done = d.task.filter(x => x.done && (x.doneAt || x.upd || 0) > weekAgo).length;
  const notes = d.note.filter(n => (n.ts || 0) > weekAgo).length;
  const nextDays = [...Array(7)].map((_, i) => addDays(nextMon, i));
  const g = games(d).filter(x => x.d >= nextMon && x.d < addDays(nextMon, 7));
  const evs = nextDays.flatMap(x => agenda(d, x).filter(a => ['local', 'ics', 'dl', 'bday'].includes(a.src)).map(a => ({ ...a, d: x })));
  const tk = d.task.filter(x => !x.done && x.due && x.due >= nextMon && x.due < addDays(nextMon, 7));
  const trainings = nextDays.reduce((n, x) => n + d.training.filter(z => z.wd === wdOf(x)).length, 0);
  return <div className="g12">
    <div className="s4"><h4 className="sub">Letzte 7 Tage</h4><p className="m0"><b className="big">{done}</b> Aufgaben erledigt<br /><b className="big">{notes}</b> neue Notizen</p></div>
    <div className="s8"><h4 className="sub">Nächste Woche ({fmtD(nextMon)} – {fmtD(addDays(nextMon, 6))})</h4>
      <p className="small mut m0">{trainings} Trainingseinheiten · {g.length} Spiel{g.length === 1 ? '' : 'e'} · {tk.length} Aufgaben mit Datum</p>
      {g.map((x, i) => <div key={'g' + i} className="li"><span className="time">{WD[pD(x.d).getDay()].slice(0, 2)}</span><div className="t">{x.home} – {x.away}<small>{x.h}</small></div><span className="tag r">Spiel</span></div>)}
      {evs.map((a, i) => <div key={i} className="li"><span className="time">{WD[pD(a.d).getDay()].slice(0, 2)}</span><div className="t">{a.t}</div></div>)}
      {tk.map(x => <TaskLi key={x.id} t={x} />)}
    </div>
    <div className="s12 row">
      <button className="btn sm pri" onClick={async () => { const title = 'Woche ' + fmtD(nextMon); const ex = await findByTitle(title); const n = ex || await createNote(title, `# Woche ab ${fmtD(nextMon)}\n\n## Rückblick\n- Erledigt: ${done} Aufgaben\n- Was lief gut?\n- Was will ich ändern?\n\n## Plan\n${nextDays.map(x => '- **' + WD[pD(x).getDay()] + '**: ').join('\n')}\n\n## Wichtig\n${[...g.map(x => '- Spiel ' + x.home + ' – ' + x.away + ' (' + WD[pD(x.d).getDay()].slice(0, 2) + ')'), ...tk.map(x => '- [ ] ' + x.title + ' (' + fmtD(x.due!) + ')')].join('\n')}\n`, 'Wochen'); go('vault', n.id); }}>Wochenplanung im Vault</button>
      <button className="btn sm" onClick={() => ask('Mach mit mir einen kurzen Wochenrückblick und plane die nächste Woche. Schau dir dafür meine Termine und Aufgaben an.')}><Icon n="spark" s={15} /> Mit Jarvis planen</button>
    </div>
  </div>;
}

/* ---------- Bewerbungen ---------- */
const DOCS: [string, string][] = [['cv', 'Lebenslauf (aktuell, mit Foto)'], ['zeug', 'Letzte zwei Zeugnisse als PDF'], ['ansch', 'Anschreiben-Vorlage'], ['mail', 'Seriöse E-Mail-Adresse'], ['praktika', 'Praktikums- und Job-Nachweise'], ['test', 'Einstellungstest geübt'], ['outfit', 'Outfit fürs Vorstellungsgespräch']];
export function Bewerbungen() {
  const d = useData();
  const A = d.app, s = d.settings.check || {};
  const [drag, setDrag] = useState<string | null>(null);
  const [out, setOut] = useState('');
  const move = (a: App, n: number) => { const i = STAGES.findIndex(x => x[0] === a.stage); const j = Math.max(0, Math.min(STAGES.length - 1, i + n)); put({ ...a, stage: STAGES[j][0] }); };
  const letter = async (v: Record<string, string>) => {
    const p = d.settings.profile || {};
    const an = v.person ? 'Sehr geehrte' + (/^frau/i.test(v.person) ? '' : 'r') + ' ' + v.person + ',' : 'Sehr geehrte Damen und Herren,';
    const tpl = await findByTitle('Vorlage Anschreiben' + (v.art === 'mini' ? ' Minijob' : ''));
    const body = tpl?.body || `${p.name || '[Name]'}\n[Straße Hausnummer]\n[PLZ] ${p.ort || '[Ort]'}\n[Telefon] · [E-Mail]\n\n{{firma}}\n[Adresse]\n\n${p.ort || '[Ort]'}, {{datum}}\n\nBewerbung als {{stelle}}\n\n{{anrede}}\n\n[Warum diese Stelle? Was bringe ich mit? Ein konkretes Beispiel.]\n\nÜber eine Einladung zu einem persönlichen Gespräch freue ich mich sehr.\n\nMit freundlichen Grüßen\n\n${p.name || '[Name]'}\n\nAnlagen: Lebenslauf, Zeugnisse`;
    setOut(body.replace(/\{\{firma\}\}/g, v.firma).replace(/\{\{stelle\}\}/g, v.stelle).replace(/\{\{anrede\}\}/g, an).replace(/\{\{datum\}\}/g, new Date().toLocaleDateString('de-DE')));
  };
  return <div>
    <div className="row mb">{STAGES.map(([k, l]) => <span key={k} className="pill">{l}: <b className="ink">{A.filter(a => a.stage === k).length}</b></span>)}<span className="sp1" /><button className="btn pri" onClick={() => openDialog('app')}><Icon n="plus" s={16} /> Bewerbung</button></div>
    <div className="kan">{STAGES.map(([k, l]) => { const col = A.filter(a => a.stage === k).sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9'));
      return <div key={k} className={cls('col', drag && 'dropzone')} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const a = A.find(x => x.id === e.dataTransfer.getData('text/plain')); if (a) put({ ...a, stage: k }); setDrag(null); }}>
        <h4>{l} <span>{col.length}</span></h4>
        {col.map(a => { const n = a.deadline ? dUntil(a.deadline) : null; return <div key={a.id} className="kc" draggable onDragStart={e => { e.dataTransfer.setData('text/plain', a.id); setDrag(a.id); }} onDragEnd={() => setDrag(null)}>
          <b>{a.company}</b><span className="small mut">{a.role}</span>
          <div className="row"><span className={cls('tag', a.type === 'dual' && 'r')}>{a.type === 'dual' ? 'Duales Studium' : a.type === 'minijob' ? 'Minijob' : 'Sonstiges'}</span>{a.deadline && <span className={cls('tag', n != null && n <= 14 && n >= 0 && 'y')}>{fmtD(a.deadline)}</span>}</div>
          <div className="row"><button className="ib xs" onClick={() => move(a, -1)} aria-label="Zurück">‹</button><button className="ib xs" onClick={() => move(a, 1)} aria-label="Weiter">›</button><span className="sp1" />{a.link && /^https:/.test(a.link) && <a className="ib xs" href={a.link} target="_blank" rel="noopener" aria-label="Anzeige"><Icon n="ext" s={14} /></a>}<button className="ib xs" onClick={() => openDialog('app', a.id)} aria-label="Bearbeiten"><Icon n="edit" s={14} /></button></div>
        </div>; })}
        {!col.length && <div className="small dim pad8">Hierher ziehen</div>}
      </div>; })}</div>
    <div className="g12 mt16">
      <Card title="Bewerbungsmappe" extra={DOCS.filter(x => s[x[0]]).length + '/' + DOCS.length} className="s5">
        {DOCS.map(([k, l]) => <div key={k} className={cls('li', s[k] && 'done')}><Check on={!!s[k]} label={l} onClick={() => patchSettings({ check: { ...s, [k]: !s[k] } })} /><div className="t">{l}</div></div>)}
      </Card>
      <Card title="Anschreiben" className="s7">
        <form className="g12 gap10" onSubmit={e => { e.preventDefault(); letter(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>); }}>
          <label className="f s6">Firma<input name="firma" required placeholder="z. B. Musterfirma GmbH" /></label>
          <label className="f s6">Stelle<input name="stelle" required placeholder="Duales Studium BWL" /></label>
          <label className="f s6">Ansprechperson (optional)<input name="person" placeholder="Frau Muster" /></label>
          <label className="f s6">Art<select name="art"><option value="dual">Duales Studium</option><option value="mini">Minijob</option></select></label>
          <button className="btn s6">Vorlage erstellen</button>
          <button type="button" className="btn pri s6" onClick={e => { const f = (e.currentTarget as HTMLButtonElement).form!; const v = Object.fromEntries(new FormData(f)) as Record<string, string>; if (!v.firma || !v.stelle) { toast('Firma und Stelle eintragen'); return; } ask('Schreib mir ein kurzes, ehrliches Anschreiben für ' + v.stelle + ' bei ' + v.firma + (v.person ? ' (Ansprechperson: ' + v.person + ')' : '') + '. Nutze, was du aus meinen Notizen über mich weißt (such im Vault nach Lebenslauf und Vorlage Anschreiben). Ohne erfundene Erfahrungen, Lücken in [eckigen Klammern]. Leg es danach als Notiz „Anschreiben ' + v.firma + '“ im Ordner Bewerbungen an.'); }}><Icon n="spark" s={15} /> Jarvis schreibt es</button>
        </form>
        {out && <><div className="row mt mb8"><b>Dein Entwurf</b><span className="sp1" /><button className="btn sm" onClick={() => { navigator.clipboard?.writeText(out); toast('Kopiert'); }}>Kopieren</button><button className="btn sm" onClick={async () => { const n = await createNote('Anschreiben ' + out.split('\n').find(l => l.startsWith('Bewerbung als'))?.slice(14), out, 'Bewerbungen'); go('vault', n.id); }}>In den Vault</button></div><pre className="out">{out}</pre><p className="small dim">Ergänze die Stellen in [eckigen Klammern]. Eigene Vorlage: Notiz „Vorlage Anschreiben“ mit {'{{firma}} {{stelle}} {{anrede}} {{datum}}'}.</p></>}
      </Card>
    </div>
  </div>;
}

/* ---------- Chancen ---------- */
const later = (s?: string) => !!s && dUntil(s) > 0;
const gone = (s?: string) => !!s && dUntil(s) < 0;
const Points = ({ t, l }: { t: string; l?: string[] }) => l?.length ? <><h4 className="sub">{t}</h4><ul className="pts">{l.map(x => <li key={x}>{x}</li>)}</ul></> : null;
const Save = ({ x, type }: { x: Study | Job; type: 'dual' | 'minijob' }) => {
  const app = useData().app.find(a => a.src === x.id);
  const dl = 'dl' in x && !x.soft ? x.dl || '' : '';
  if (!app) return <button className="btn sm pri" onClick={() => { put({ id: uid('a'), k: 'app', src: x.id, company: x.o, role: x.t, type, stage: 'merk', deadline: dl, link: x.u, notes: '' } as App); toast('Auf die Merkliste gesetzt'); }}>Merken</button>;
  if (dl && app.deadline !== dl) return <button className="btn sm" onClick={() => { put({ ...app, deadline: dl, link: x.u }); toast('Frist aktualisiert'); }}>Gemerkt · Frist auf {fmtD(dl)} setzen</button>;
  return <span className="tag y">Gemerkt</span>;
};

export function Chancen() {
  const d = useData();
  const [tab, setTab] = useState<'studium' | 'jobs'>('studium');
  const [jf, setJf] = useState('alle');
  const tabs = <><div className="row mb"><Chips value={tab} onChange={setTab} opts={[['studium', 'Duales Studium'], ['jobs', 'Minijobs']]} /></div>
    <p className="small mut">An den Originalanzeigen geprüft am {fmtD(chancenStand)}. „Nicht genannt“ heißt: Es steht nicht in der Anzeige.</p></>;
  if (tab === 'jobs') {
    const L = jobs.filter(j => jf === 'alle' || j.cat === jf);
    return <div>{tabs}
      <div className="chips mb">{[['alle', 'Alle'], ['handel', 'Einzelhandel'], ['fahren', 'Austragen']].map(([k, l]) => <button key={k} className={cls('chip', jf === k && 'on')} onClick={() => setJf(k)}>{l}</button>)}</div>
      <div className="grid3">{L.map(j => <section key={j.id} className="card"><h3 className="m0">{j.t}</h3><span className="mut">{j.o}</span>
        <dl className="facts"><dt>Ort</dt><dd>{j.ort}</dd><dt>Lohn</dt><dd>{j.pay}</dd><dt>Zeiten</dt><dd>{j.zeit}</dd><dt>Bewerben ab</dt><dd>{j.opent}</dd><dt>Bewerben bis</dt><dd>{j.dlt}</dd></dl>
        <Points t="Voraussetzungen" l={j.req} /><Points t="Das solltest du mitbringen" l={j.skills} />
        <p className="small mut">{j.how}</p>
        <div className="row"><Save x={j} type="minijob" /><Ext u={j.u}>Anzeige</Ext></div></section>)}</div>
      {portals(d).length > 0 && <Card title="Selbst suchen" className="mt16"><div className="row">{portals(d).map(([n, u]) => <Ext key={u} u={u}>{n}</Ext>)}</div></Card>}
    </div>;
  }
  const L = studies.filter(s => !gone(s.dl)).sort((a, b) => (a.dl || '9').localeCompare(b.dl || '9'));
  const soon = L.filter(s => s.dl && dUntil(s.dl) <= 14);
  const out = [...studies.filter(s => gone(s.dl)).map(s => ({ id: s.id, o: s.o + ' – ' + s.t, why: 'Die Frist endete am ' + fmtD(s.dl!) + '.', u: s.u })), ...closed];
  return <div>{tabs}
    {soon.length > 0 && <div className="banner"><b>{soon.length === 1 ? 'Eine Frist endet' : soon.length + ' Fristen enden'} in den nächsten 14 Tagen:</b> <span>{soon.map(s => s.o).join(', ')}</span></div>}
    <div className="grid3">{L.map(s => <section key={s.id} className="card"><h3 className="m0">{s.t}</h3><span className="mut">{s.o}</span>
      <dl className="facts"><dt>Bewerben ab</dt><dd>{s.open ? (s.soft ? 'üblich ab ' : later(s.open) ? 'ab ' : 'läuft seit ') + fmtD(s.open) : s.opent}</dd>
        <dt>Bewerben bis</dt><dd>{s.dl ? <span className={cls(dUntil(s.dl) <= 30 && 'gold')}>{s.soft && 'üblich bis '}{fmtD(s.dl)} ({rel(dUntil(s.dl))})</span> : s.dlt}</dd>
        <dt>Start</dt><dd>{s.start}</dd><dt>Ort</dt><dd>{s.ort}</dd><dt>Geld</dt><dd>{s.pay}</dd></dl>
      <Points t="Voraussetzungen" l={s.req} /><Points t="Das solltest du mitbringen" l={s.skills} />
      <details className="more"><summary>Bewerbung und Auswahl</summary><p className="small">{s.how}</p>{s.sel && <><h4 className="sub">Auswahlverfahren</h4><p className="small">{s.sel}</p></>}<Points t="Unterlagen" l={s.docs} /></details>
      <div className="row mt"><Save x={s} type="dual" /><Ext u={s.u}>Zur Bewerbung</Ext>{s.src && <Ext u={s.src}>Quelle</Ext>}</div>
    </section>)}</div>
    <Card title="Zurzeit nicht offen" className="mt16">{out.map(c => <div key={c.id} className="li"><div className="t">{c.o}<small>{c.why}</small></div>{c.u && <Ext u={c.u}>Seite</Ext>}</div>)}</Card>
  </div>;
}

/* ---------- Nachrichten ---------- */
export function News() {
  const d = useData();
  const n = news(d);
  const [f, setF] = useState('alle');
  const [busy, setBusy] = useState(false);
  const load = async (quiet = false) => {
    setBusy(true);
    try { const r = await feeds<{ at: string; items: NewsItem[] }>({ action: 'news' }); await setRef('news', r); if (!quiet) toast(r.items.length + ' Schlagzeilen geladen'); }
    catch (e) { if (!quiet) toast('Nachrichten: ' + (e as Error).message); }
    setBusy(false);
  };
  useEffect(() => { if (!n.at || Date.now() - Date.parse(n.at) > 30 * 60_000) load(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const L = n.items.filter(i => f === 'alle' || i.c === f);
  return <div>
    <div className="row mb"><Chips value={f} onChange={setF} opts={[['alle', 'Alle'], ['de', 'Deutschland'], ['pol', 'Politik & Welt'], ['lokal', 'Region'], ['sport', 'Handball']]} /><span className="sp1" />{n.at && <span className="small dim">Stand {new Date(n.at).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}<button className="btn sm" disabled={busy} onClick={() => load()}>{busy ? 'Lädt …' : 'Aktualisieren'}</button></div>
    <div className="g12">
      <Card title="Schlagzeilen" className="s8">{L.length ? L.slice(0, 40).map((it, i) => <div key={i} className="li news"><div className="t"><a href={it.u} target="_blank" rel="noopener"><b className="fw6">{it.t}</b></a><small>{it.s}{it.at ? ' · ' + new Date(it.at).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</small>{it.sum && <span className="small mut">{it.sum}</span>}</div></div>) : <Empty>{busy ? 'Lädt …' : 'Noch keine Nachrichten.'}</Empty>}</Card>
      <Card title="Briefing" className="s4"><p className="small mut m0">Lass dir die wichtigsten Nachrichten des Tages kurz zusammenfassen.</p><button className="btn sm pri mt" onClick={() => ask('Fass mir die wichtigsten Nachrichten von heute in 5 kurzen Punkten zusammen (Deutschland, Politik, Region Brandenburg, Handball). Nutze get_news und wenn nötig die Websuche.')}><Icon n="spark" s={15} /> Briefing von Jarvis</button></Card>
    </div>
  </div>;
}
