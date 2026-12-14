// Vault: Dateibaum, Suche, Tags, Lesezeichen | Editor/Lesen | Rückverweise, Gliederung, Graph, Eigenschaften
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../lib/data';
import { put } from '../lib/db';
import type { Note } from '../lib/types';
import { go, useBus, ask } from '../lib/nav';
import { cls, debounce, fmtD, today } from '../lib/util';
import { Icon, Modal, toast, Empty } from '../components/ui';
import { buildIndex, snippet, unlinkedMentions, applyTemplate, type NoteInfo, type VaultIndex } from './vaultIndex';
import { render, drawMermaid, frontmatter } from './markdown';
import Editor, { type EditorApi } from './Editor';
import Graph from './Graph';
import { createNote, ensureNote, renameNote, deleteNote, dailyNote, templates, importFiles, exportZip, cleanTitle } from './ops';

type Mode = 'edit' | 'read' | 'split';
type LeftTab = 'files' | 'search' | 'tags' | 'pins';
type RightTab = 'links' | 'outline' | 'graph' | 'props';

export function useVaultIndex(): VaultIndex {
  const d = useData();
  return useMemo(() => buildIndex(d.note), [d.note]);
}

export default function VaultView({ param }: { param: string }) {
  const d = useData();
  const idx = useVaultIndex();
  const cur = idx.notes.find(i => i.note.id === param) || null;
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem('nexus.vmode') as Mode) || 'edit');
  const [left, setLeft] = useState<LeftTab>('files');
  const [right, setRight] = useState<RightTab>('links');
  const [q, setQ] = useState('');
  const [panel, setPanel] = useState<'none' | 'left' | 'right'>('none');
  const [graphFull, setGraphFull] = useState(false);
  const [jump, setJump] = useState<number | null>(null);
  const [tplOpen, setTplOpen] = useState(false);
  const edApi = useRef<EditorApi>({ view: null });
  useEffect(() => { localStorage.setItem('nexus.vmode', mode); }, [mode]);

  const open = useCallback(async (title: string, line?: number) => {
    const n = idx.resolve(title)?.note || await ensureNote(title);
    go('vault', n.id);
    setPanel('none');
    if (line != null) setTimeout(() => setJump(line), 80);
  }, [idx]);
  useBus(useCallback(e => { if (e.type === 'openNote') open(e.title, e.line); }, [open]));

  // Tastenkürzel wie in Obsidian
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'e') { e.preventDefault(); setMode(m => (m === 'read' ? 'edit' : 'read')); }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); setLeft('search'); setPanel('left'); setTimeout(() => document.getElementById('vq')?.focus(), 50); }
      if (mod && e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); newNote(); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  const newNote = async (folder = cur?.note.folder || '') => { const n = await createNote('Unbenannt', '', folder); go('vault', n.id); setMode('edit'); };
  const openDaily = async () => { const n = await dailyNote(); go('vault', n.id); };

  return (
    <div className={cls('vault', panel !== 'none' && 'panel-' + panel, cur ? 'has-note' : 'no-note')}>
      <aside className="v-left">
        <div className="v-tabs">
          {([['files', 'folder', 'Dateien'], ['search', 'search', 'Suche'], ['tags', 'tag', 'Tags'], ['pins', 'pin', 'Lesezeichen']] as const).map(([k, ic, l]) =>
            <button key={k} className={cls('ib', left === k && 'on')} onClick={() => setLeft(k)} title={l} aria-label={l}><Icon n={ic} s={18} /></button>)}
          <span className="sp1" />
          <button className="ib" onClick={() => newNote()} title="Neue Notiz (Strg+Alt+N)" aria-label="Neue Notiz"><Icon n="plus" s={18} /></button>
          <button className="ib" onClick={openDaily} title="Tagesnotiz" aria-label="Tagesnotiz"><Icon n="today" s={18} /></button>
          <button className="ib" onClick={() => setGraphFull(true)} title="Graph" aria-label="Graph"><Icon n="graph" s={18} /></button>
        </div>
        {left === 'files' && <FileTree idx={idx} curId={cur?.note.id} onNew={newNote} />}
        {left === 'search' && <SearchPane idx={idx} q={q} setQ={setQ} open={open} />}
        {left === 'tags' && <TagPane idx={idx} onTag={t => { setQ('#' + t); setLeft('search'); }} />}
        {left === 'pins' && <div className="v-list">{idx.notes.filter(i => i.note.pinned).map(i => <NoteRow key={i.note.id} i={i} on={i.note.id === cur?.note.id} />)}{!idx.notes.some(i => i.note.pinned) && <Empty>Noch keine Lesezeichen. Öffne eine Notiz und tippe auf die Nadel.</Empty>}</div>}
        <div className="v-foot">
          <label className="btn sm"><Icon n="up" s={15} /> Obsidian-Ordner importieren<input type="file" hidden multiple {...{ webkitdirectory: '' }} onChange={async e => { if (e.target.files) toast((await importFiles(e.target.files)) + ' Notizen importiert'); e.target.value = ''; }} /></label>
          <label className="btn sm"><Icon n="up" s={15} /> .md-Dateien<input type="file" hidden multiple accept=".md,text/markdown" onChange={async e => { if (e.target.files) toast((await importFiles(e.target.files)) + ' Notizen importiert'); e.target.value = ''; }} /></label>
          <button className="btn sm" onClick={async () => toast((await exportZip()) + ' Notizen als ZIP exportiert')}><Icon n="dl" s={15} /> Als ZIP exportieren</button>
        </div>
      </aside>

      <main className="v-main">
        {cur ? <NotePane key={cur.note.id} info={cur} idx={idx} mode={mode} setMode={setMode} open={open} edApi={edApi} jump={jump} setJump={setJump}
          onPanel={p => setPanel(x => (x === p ? 'none' : p))} onTemplate={() => setTplOpen(true)} />
          : <VaultHome idx={idx} onNew={() => newNote()} onDaily={openDaily} open={open} onPanel={() => setPanel('left')} />}
      </main>

      <aside className="v-right">
        <div className="v-tabs">
          {([['links', 'link', 'Rückverweise'], ['outline', 'list', 'Gliederung'], ['graph', 'graph', 'Lokaler Graph'], ['props', 'tag', 'Eigenschaften']] as const).map(([k, ic, l]) =>
            <button key={k} className={cls('ib', right === k && 'on')} onClick={() => setRight(k)} title={l} aria-label={l}><Icon n={ic} s={18} /></button>)}
          <span className="sp1" /><button className="ib only-narrow" onClick={() => setPanel('none')} aria-label="Schließen"><Icon n="x" s={18} /></button>
        </div>
        {cur ? <>
          {right === 'links' && <LinksPane info={cur} idx={idx} open={open} />}
          {right === 'outline' && <div className="v-list">{cur.headings.length ? cur.headings.map((h, i) => <button key={i} className="v-row" style={{ paddingLeft: 8 + (h.level - 1) * 14 }} onClick={() => { setMode(m => (m === 'read' ? 'edit' : m)); setJump(h.line); setPanel('none'); }}>{h.text}</button>) : <Empty>Keine Überschriften.</Empty>}</div>}
          {right === 'graph' && <Graph idx={idx} focusId={cur.note.id} depth={2} height={340} onOpen={(id, t) => (id ? go('vault', id) : open(t))} />}
          {right === 'props' && <PropsPane info={cur} />}
        </> : <Empty>Keine Notiz geöffnet.</Empty>}
      </aside>
      {panel !== 'none' && <div className="v-scrim" onClick={() => setPanel('none')} />}

      {graphFull && <Modal title={'Graph · ' + idx.notes.length + ' Notizen'} onClose={() => setGraphFull(false)} wide>
        <GraphFull idx={idx} onOpen={(id, t) => { setGraphFull(false); if (id) go('vault', id); else open(t); }} />
      </Modal>}
      {tplOpen && cur && <TemplatePicker onClose={() => setTplOpen(false)} onPick={tpl => {
        const v = edApi.current.view; const text = applyTemplate(tpl.body, cur.note.title);
        if (v) { const at = v.state.selection.main.head; v.dispatch({ changes: { from: at, insert: text } }); }
        else put({ ...cur.note, body: (cur.note.body || '') + '\n' + text });
        setTplOpen(false);
      }} />}
      {d.note.length === 0 && null}
    </div>
  );
}

function GraphFull({ idx, onOpen }: { idx: VaultIndex; onOpen: (id: string | null, t: string) => void }) {
  const [orph, setOrph] = useState(true), [ghost, setGhost] = useState(false);
  return <div>
    <div className="row mb"><label className="row nowrap small"><input type="checkbox" checked={orph} onChange={e => setOrph(e.target.checked)} /> Einzelne Notizen</label><label className="row nowrap small"><input type="checkbox" checked={ghost} onChange={e => setGhost(e.target.checked)} /> Fehlende Notizen</label></div>
    <Graph idx={idx} onOpen={onOpen} height={Math.min(innerHeight - 200, 640)} showOrphans={orph} showGhosts={ghost} />
  </div>;
}

function NoteRow({ i, on }: { i: NoteInfo; on?: boolean }) {
  return <button className={cls('v-row', on && 'on')} onClick={() => go('vault', i.note.id)}><Icon n="file" s={15} /><span className="fl1 ell">{i.note.title}</span></button>;
}

function FileTree({ idx, curId, onNew }: { idx: VaultIndex; curId?: string; onNew: (folder: string) => void }) {
  const [closed, setClosed] = useState<Record<string, boolean>>(() => JSON.parse(localStorage.getItem('nexus.vclosed') || '{}'));
  const [sort, setSort] = useState<'name' | 'neu'>('name');
  useEffect(() => { localStorage.setItem('nexus.vclosed', JSON.stringify(closed)); }, [closed]);
  const tree = useMemo(() => {
    type Dir = { name: string; path: string; dirs: Map<string, Dir>; notes: NoteInfo[] };
    const root: Dir = { name: '', path: '', dirs: new Map(), notes: [] };
    for (const i of idx.notes) {
      let dir = root;
      for (const p of (i.note.folder || '').split('/').filter(Boolean)) {
        if (!dir.dirs.has(p)) dir.dirs.set(p, { name: p, path: (dir.path ? dir.path + '/' : '') + p, dirs: new Map(), notes: [] });
        dir = dir.dirs.get(p)!;
      }
      dir.notes.push(i);
    }
    return root;
  }, [idx]);
  type Dir = typeof tree;
  const by = (a: NoteInfo, b: NoteInfo) => sort === 'neu' ? (b.note.upd || 0) - (a.note.upd || 0) : a.note.title.localeCompare(b.note.title, 'de', { numeric: true });
  const renderDir = (dir: Dir, depth: number): React.ReactNode => <>
    {[...dir.dirs.values()].sort((a, b) => a.name.localeCompare(b.name, 'de')).map(sd => <div key={sd.path}>
      <div className="v-row dir" style={{ paddingLeft: 6 + depth * 14 }}>
        <button className="fl1 row nowrap" onClick={() => setClosed(c => ({ ...c, [sd.path]: !c[sd.path] }))}><Icon n="chevron" s={13} className={closed[sd.path] ? '' : 'rot90'} /><span className="ell">{sd.name}</span></button>
        <button className="ib xs" onClick={() => onNew(sd.path)} aria-label={'Neue Notiz in ' + sd.name}><Icon n="plus" s={14} /></button>
      </div>
      {!closed[sd.path] && renderDir(sd, depth + 1)}
    </div>)}
    {[...dir.notes].sort(by).map(i => <button key={i.note.id} className={cls('v-row', i.note.id === curId && 'on')} style={{ paddingLeft: 10 + depth * 14 }} onClick={() => go('vault', i.note.id)}><span className="fl1 ell">{i.note.title}</span>{i.note.pinned && <Icon n="pin" s={12} />}</button>)}
  </>;
  return <div className="v-list">
    <div className="row nowrap small dim pad8"><span>{idx.notes.length} Notizen</span><span className="sp1" /><button className={cls('chip xs', sort === 'name' && 'on')} onClick={() => setSort('name')}>A–Z</button><button className={cls('chip xs', sort === 'neu' && 'on')} onClick={() => setSort('neu')}>Neu</button></div>
    {renderDir(tree, 0)}
  </div>;
}

function SearchPane({ idx, q, setQ, open }: { idx: VaultIndex; q: string; setQ: (s: string) => void; open: (t: string) => void }) {
  const res = useMemo(() => {
    const s = q.trim();
    if (!s) return [];
    const tagM = /^#(\S+)$/.exec(s);
    if (tagM) return (idx.tags.get(tagM[1].toLowerCase()) || []).map(i => ({ i, terms: ['#' + tagM[1]] }));
    const hits = idx.search.search(s);
    return hits.slice(0, 60).map(h => ({ i: idx.notes.find(n => n.note.id === h.id)!, terms: h.terms })).filter(x => x.i);
  }, [q, idx]);
  return <div className="v-list">
    <div className="pad8"><input id="vq" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Suchen … oder #tag" autoComplete="off" /></div>
    {q && <div className="small dim pad8">{res.length} Treffer</div>}
    {res.map(({ i, terms }) => <button key={i.note.id} className="v-hit" onClick={() => open(i.note.title)}>
      <b>{i.note.title}</b><small className="dim">{i.note.folder}</small><span className="small mut">{snippet(i.note.body || '', terms)}</span>
    </button>)}
  </div>;
}

function TagPane({ idx, onTag }: { idx: VaultIndex; onTag: (t: string) => void }) {
  const tags = [...idx.tags.entries()].sort((a, b) => a[0].localeCompare(b[0], 'de'));
  return <div className="v-list">{tags.length ? tags.map(([t, l]) => <button key={t} className="v-row" style={{ paddingLeft: 8 + (t.split('/').length - 1) * 14 }} onClick={() => onTag(t)}><span className="fl1">#{t.split('/').pop()}</span><span className="pill xs">{l.length}</span></button>) : <Empty>Noch keine #tags.</Empty>}</div>;
}

function LinksPane({ info, idx, open }: { info: NoteInfo; idx: VaultIndex; open: (t: string) => void }) {
  const back = idx.backlinks.get(info.note.id) || [];
  const [showUn, setShowUn] = useState(false);
  const un = useMemo(() => (showUn ? unlinkedMentions(idx, info) : []), [showUn, idx, info]);
  const out = [...new Set(info.links)];
  const linkify = async (o: NoteInfo) => {
    const re = new RegExp('(^|[^\\p{L}\\[])(' + info.note.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![\\p{L}\\]])', 'iu');
    await put({ ...o.note, body: o.note.body.replace(re, '$1[[$2]]') }); toast('Verlinkt in „' + o.note.title + '“');
  };
  return <div className="v-list">
    <h4 className="sub pad8">Verlinkt von ({back.length})</h4>
    {back.map(b => <button key={b.note.id} className="v-hit" onClick={() => open(b.note.title)}><b>{b.note.title}</b><span className="small mut">{snippet(b.note.body, ['[[' + info.note.title])}</span></button>)}
    {!back.length && <Empty>Noch keine Notiz verlinkt hierher.</Empty>}
    <h4 className="sub pad8">Ausgehende Links ({out.length})</h4>
    {out.map(l => { const t = idx.resolve(l); return <button key={l} className={cls('v-row', !t && 'unres')} onClick={() => open(l)}><Icon n="link" s={14} /><span className="fl1 ell">{l}</span>{!t && <span className="pill xs">neu</span>}</button>; })}
    <h4 className="sub pad8"><button className="row nowrap" onClick={() => setShowUn(s => !s)}><Icon n="chevron" s={13} className={showUn ? 'rot90' : ''} /> Unverlinkte Erwähnungen</button></h4>
    {showUn && (un.length ? un.map(o => <div key={o.note.id} className="v-hit"><b onClick={() => open(o.note.title)}>{o.note.title}</b><span className="small mut">{snippet(o.note.body, [info.note.title])}</span><button className="btn xs" onClick={() => linkify(o)}>Verlinken</button></div>) : <Empty>Keine.</Empty>)}
  </div>;
}

function PropsPane({ info }: { info: NoteInfo }) {
  const n = info.note;
  return <div className="v-list pad8">
    <dl className="facts">
      <dt>Ordner</dt><dd>{n.folder || '—'}</dd>
      <dt>Wörter</dt><dd>{info.words}</dd>
      <dt>Aufgaben</dt><dd>{info.tasks.done}/{info.tasks.open + info.tasks.done} erledigt</dd>
      <dt>Geändert</dt><dd>{n.upd ? new Date(n.upd).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</dd>
      <dt>Tags</dt><dd>{info.tags.map(t => '#' + t).join(' ') || '—'}</dd>
      {Object.entries(info.props).filter(([k]) => k !== 'tags').map(([k, v]) => <><dt key={k + 'k'}>{k}</dt><dd key={k + 'v'}>{Array.isArray(v) ? v.join(', ') : v}</dd></>)}
    </dl>
    <p className="small dim">Eigenschaften legst du oben in der Notiz zwischen zwei Zeilen <code>---</code> an, z. B. <code>status: offen</code>.</p>
  </div>;
}

function TemplatePicker({ onClose, onPick }: { onClose: () => void; onPick: (n: Note) => void }) {
  const [l, setL] = useState<Note[]>([]);
  useEffect(() => { templates().then(setL); }, []);
  return <Modal title="Vorlage einfügen" onClose={onClose}>
    {l.length ? l.map(t => <button key={t.id} className="v-row" onClick={() => onPick(t)}><Icon n="file" s={15} />{t.title}</button>) : <Empty>Lege Notizen im Ordner „Vorlagen“ an. Platzhalter: {'{{date}}'}, {'{{time}}'}, {'{{title}}'}.</Empty>}
  </Modal>;
}

function VaultHome({ idx, onNew, onDaily, open, onPanel }: { idx: VaultIndex; onNew: () => void; onDaily: () => void; open: (t: string) => void; onPanel: () => void }) {
  const recent = [...idx.notes].sort((a, b) => (b.note.upd || 0) - (a.note.upd || 0)).slice(0, 12);
  const openTasks = idx.notes.reduce((n, i) => n + i.tasks.open, 0);
  return <div className="v-home">
    <div className="row mb"><button className="btn pri" onClick={onNew}><Icon n="plus" s={16} /> Neue Notiz</button><button className="btn" onClick={onDaily}><Icon n="today" s={16} /> Tagesnotiz {fmtD(today())}</button><button className="btn only-narrow" onClick={onPanel}><Icon n="folder" s={16} /> Alle Dateien</button></div>
    <div className="grid3 mb">
      <div className="stat"><b>{idx.notes.length}</b><span>Notizen</span></div>
      <div className="stat"><b>{[...idx.backlinks.values()].reduce((n, l) => n + l.length, 0)}</b><span>Verbindungen</span></div>
      <div className="stat"><b>{openTasks}</b><span>offene - [ ] Punkte</span></div>
    </div>
    <h4 className="sub">Zuletzt bearbeitet</h4>
    <div className="v-cards">{recent.map(i => <button key={i.note.id} className="v-card" onClick={() => go('vault', i.note.id)}><b>{i.note.title}</b><small className="dim">{i.note.folder || 'Vault'}</small><span className="small mut">{frontmatter(i.note.body || '').body.replace(/[#*>`[\]-]/g, '').slice(0, 120)}</span></button>)}</div>
    {idx.unresolved.size > 0 && <><h4 className="sub">Noch nicht angelegt ({idx.unresolved.size})</h4><div className="chips">{[...idx.unresolved.keys()].slice(0, 30).map(t => <button key={t} className="chip" onClick={() => open(t)}>{t}</button>)}</div></>}
    <p className="small dim mt">Tipps: <kbd>Strg</kbd>+<kbd>O</kbd> Notiz öffnen · <kbd>Strg</kbd>+<kbd>K</kbd> Befehle · <kbd>Strg</kbd>+<kbd>E</kbd> Lesen/Bearbeiten · <kbd>[[</kbd> verlinken · <kbd>Strg</kbd>+Klick folgt Link · <kbd>Strg</kbd>+<kbd>Enter</kbd> Checkbox</p>
  </div>;
}

function NotePane({ info, idx, mode, setMode, open, edApi, jump, setJump, onPanel, onTemplate }: {
  info: NoteInfo; idx: VaultIndex; mode: Mode; setMode: (m: Mode) => void; open: (t: string, line?: number) => void;
  edApi: React.MutableRefObject<EditorApi>; jump: number | null; setJump: (n: number | null) => void; onPanel: (p: 'left' | 'right') => void; onTemplate: () => void;
}) {
  const n = info.note;
  const [body, setBody] = useState(n.body || '');
  const [title, setTitle] = useState(n.title);
  const [menu, setMenu] = useState(false);
  const latest = useRef(n); latest.current = n;
  useEffect(() => { setTitle(n.title); }, [n.title]);
  useEffect(() => { setBody(b => (b === n.body ? b : document.activeElement?.closest('.cm-editor') ? b : n.body || '')); }, [n.body]);
  const save = useMemo(() => debounce((v: string) => { put({ ...latest.current, body: v }); }, 400), []);
  useEffect(() => () => { /* beim Verlassen sofort speichern */ }, []);
  const onChange = (v: string) => { setBody(v); save(v); };
  const commitTitle = async () => {
    const t = cleanTitle(title);
    if (t === n.title) return;
    try { const c = await renameNote(n, t); if (c) toast('Umbenannt – Links in ' + c + (c === 1 ? ' Notiz' : ' Notizen') + ' angepasst'); } catch (e) { toast((e as Error).message); setTitle(n.title); }
  };
  const fm = frontmatter(body);
  const ctx = useMemo(() => ({
    exists: (t: string) => !!idx.resolve(t),
    embed: (t: string, depth: number) => { const r = idx.resolve(t); return r ? render(frontmatter(r.note.body || '').body, { exists: x => !!idx.resolve(x), depth }) : null; },
  }), [idx]);
  const html = useMemo(() => (mode === 'edit' ? '' : render(fm.body, ctx)), [fm.body, ctx, mode]);
  const prev = useRef<HTMLDivElement>(null);
  useEffect(() => { if (prev.current) drawMermaid(prev.current); }, [html]);

  const onPrevClick = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    const a = t.closest<HTMLElement>('a.wl');
    if (a) { e.preventDefault(); const target = idx.resolve(a.dataset.note || ''); const h = a.dataset.sub; open(a.dataset.note || '', h && target ? target.headings.find(x => x.text.toLowerCase() === h.toLowerCase())?.line : undefined); return; }
    const tg = t.closest<HTMLElement>('a.tag-link');
    if (tg) { e.preventDefault(); toast('Tag #' + tg.dataset.tag + ': links unter „Suche“'); return; }
    if (t instanceof HTMLInputElement && t.classList.contains('task-box')) {
      const line = Number(t.dataset.line) + fm.lines;
      const lines = body.split('\n');
      if (lines[line] != null) {
        lines[line] = lines[line].replace(/\[( |x|X)\]/, m => (m === '[ ]' ? '[x]' : '[ ]'));
        const v = lines.join('\n'); setBody(v); put({ ...n, body: v });
      }
    }
  };
  const all = () => idx.notes.map(i => i.note.title);
  const tagList = () => [...idx.tags.keys()];
  const headingsOf = (t: string) => idx.resolve(t)?.headings.map(h => h.text) || [];

  return <div className="note">
    <div className="note-bar">
      <button className="ib only-narrow" onClick={() => go('vault')} aria-label="Zurück zur Übersicht"><Icon n="back" /></button>
      <button className="ib hide-narrow" onClick={() => history.back()} aria-label="Zurück"><Icon n="back" s={18} /></button>
      <button className="ib hide-narrow" onClick={() => history.forward()} aria-label="Vor"><Icon n="fwd" s={18} /></button>
      <span className="crumb ell">{n.folder ? n.folder.split('/').join(' › ') + ' ›' : ''}</span>
      <span className="sp1" />
      <div className="seg">
        <button className={cls(mode === 'edit' && 'on')} onClick={() => setMode('edit')} aria-label="Bearbeiten" title="Bearbeiten"><Icon n="edit" s={16} /></button>
        <button className={cls('hide-narrow', mode === 'split' && 'on')} onClick={() => setMode('split')} aria-label="Geteilt" title="Geteilt"><Icon n="split" s={16} /></button>
        <button className={cls(mode === 'read' && 'on')} onClick={() => setMode('read')} aria-label="Lesen" title="Lesen (Strg+E)"><Icon n="eye" s={16} /></button>
      </div>
      <button className="ib" onClick={() => onPanel('right')} aria-label="Rückverweise & Gliederung" title="Rückverweise & Gliederung"><Icon n="link" s={18} /></button>
      <div className="menu-wrap">
        <button className="ib" onClick={() => setMenu(m => !m)} aria-label="Mehr"><Icon n="more" /></button>
        {menu && <div className="menu" onClick={() => setMenu(false)}>
          <button onClick={() => put({ ...n, pinned: !n.pinned })}><Icon n="pin" s={15} /> {n.pinned ? 'Lesezeichen entfernen' : 'Als Lesezeichen'}</button>
          <button onClick={onTemplate}><Icon n="copy" s={15} /> Vorlage einfügen</button>
          <button onClick={() => { const f = prompt('In welchen Ordner verschieben? (z. B. Schule/Physik, leer = oberste Ebene)', n.folder || ''); if (f != null) put({ ...n, folder: f.split('/').map(s => s.trim()).filter(Boolean).join('/') }); }}><Icon n="folder" s={15} /> Verschieben</button>
          <button onClick={() => { navigator.clipboard?.writeText(n.body || ''); toast('Markdown kopiert'); }}><Icon n="copy" s={15} /> Markdown kopieren</button>
          <button onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([n.body || ''], { type: 'text/markdown' })); a.download = n.title + '.md'; a.click(); }}><Icon n="dl" s={15} /> Als .md herunterladen</button>
          <button onClick={() => ask('Fasse meine Notiz „' + n.title + '“ kurz zusammen und schlag mir 3 passende Verlinkungen zu anderen Notizen vor.')}><Icon n="spark" s={15} /> Jarvis: zusammenfassen</button>
          <button className="danger" onClick={async () => { if (confirm('„' + n.title + '“ löschen?')) { await deleteNote(n); go('vault'); } }}><Icon n="trash" s={15} /> Löschen</button>
        </div>}
      </div>
    </div>
    <div className={cls('note-body', 'm-' + mode)}>
      {mode !== 'read' && <div className="note-edit">
        <input className="note-title" value={title} onChange={e => setTitle(e.target.value)} onBlur={commitTitle} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} aria-label="Titel" />
        <Editor value={body} docId={n.id} onChange={onChange} titles={all} tagList={tagList} headingsOf={headingsOf} onOpenLink={t => open(t)} api={edApi} jumpLine={jump} />
      </div>}
      {mode !== 'edit' && <div className="note-read">
        <h1 className="note-title-r">{n.title}</h1>
        {Object.keys(fm.props).length > 0 && <div className="props">{Object.entries(fm.props).map(([k, v]) => <span key={k} className="pill"><b>{k}</b> {Array.isArray(v) ? v.join(', ') : v}</span>)}</div>}
        <div ref={prev} className="md" onClick={onPrevClick} dangerouslySetInnerHTML={{ __html: html }} />
        {(idx.backlinks.get(n.id) || []).length > 0 && <div className="md-back"><h4 className="sub">Verlinkt von</h4>{(idx.backlinks.get(n.id) || []).map(b => <button key={b.note.id} className="chip" onClick={() => open(b.note.title)}>{b.note.title}</button>)}</div>}
      </div>}
    </div>
    <div className="note-status small dim">{info.words} Wörter · {(idx.backlinks.get(n.id) || []).length} Rückverweise{jump != null && <button className="hidden" onClick={() => setJump(null)} />}</div>
  </div>;
}
