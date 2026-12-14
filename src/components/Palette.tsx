// Befehlspalette (Strg/Cmd+K) und Schnellwechsler (Strg/Cmd+O) – wie in Obsidian
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBus, go, VIEWS, openDialog, ask } from '../lib/nav';
import { useData } from '../lib/data';
import { cls } from '../lib/util';
import { Icon } from './ui';
import { createNote, dailyNote, ensureNote } from '../vault/ops';

interface Entry { label: string; hint?: string; icon: string; run: () => void }

export default function Palette() {
  const d = useData();
  const [open, setOpen] = useState<null | 'cmd' | 'switch'>(null);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const inp = useRef<HTMLInputElement>(null);
  const show = (m: 'cmd' | 'switch') => { setOpen(m); setQ(''); setI(0); setTimeout(() => inp.current?.focus(), 20); };
  useBus(useCallback(e => { if (e.type === 'palette') show(e.mode || 'cmd'); }, []));
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && (e.key === 'k' || e.key === 'p') && !e.shiftKey) { e.preventDefault(); show('cmd'); }
      if (mod && e.key === 'o') { e.preventDefault(); show('switch'); }
      if (mod && e.key === 'j') { e.preventDefault(); go('jarvis'); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, []);

  const entries = useMemo<Entry[]>(() => {
    const s = q.trim().toLowerCase();
    const notes: Entry[] = d.note.map(n => ({ label: n.title, hint: n.folder, icon: 'file', run: () => go('vault', n.id) }));
    if (open === 'switch') {
      const l = s ? notes.filter(n => n.label.toLowerCase().includes(s) || (n.hint || '').toLowerCase().includes(s)).sort((a, b) => a.label.toLowerCase().indexOf(s) - b.label.toLowerCase().indexOf(s)) : [...d.note].sort((a, b) => (b.upd || 0) - (a.upd || 0)).map(n => ({ label: n.title, hint: n.folder, icon: 'file', run: () => go('vault', n.id) }));
      const out = l.slice(0, 40);
      if (s && !d.note.some(n => n.title.toLowerCase() === s)) out.push({ label: 'Neue Notiz „' + q.trim() + '“', icon: 'plus', run: async () => { const n = await ensureNote(q.trim()); go('vault', n.id); } });
      return out;
    }
    const cmds: Entry[] = [
      ...VIEWS.map(v => ({ label: 'Öffnen: ' + v.t, icon: v.icon, run: () => go(v.id) })),
      { label: 'Neue Aufgabe', icon: 'task', run: () => openDialog('task') },
      { label: 'Neue Erinnerung', icon: 'bell', run: () => openDialog('rem') },
      { label: 'Neuer Termin', icon: 'cal', run: () => openDialog('event') },
      { label: 'Neue Notiz', icon: 'note', run: async () => { const n = await createNote('Unbenannt'); go('vault', n.id); } },
      { label: 'Tagesnotiz öffnen', icon: 'today', run: async () => { const n = await dailyNote(); go('vault', n.id); } },
      { label: 'Notiz öffnen … (Strg+O)', icon: 'search', run: () => setTimeout(() => show('switch'), 10) },
      { label: 'Neue Bewerbung', icon: 'brief', run: () => openDialog('app') },
      { label: 'Neues Ziel', icon: 'target', run: () => openDialog('goal') },
      { label: 'Geburtstag eintragen', icon: 'star', run: () => openDialog('bday') },
      { label: 'Frist eintragen', icon: 'cal', run: () => openDialog('deadline') },
    ];
    const jarvis = { label: 'Jarvis fragen: „' + q.trim() + '“', icon: 'spark', run: () => ask(q.trim()) };
    const l = s ? cmds.filter(c => c.label.toLowerCase().includes(s)) : cmds;
    return s ? [...notes.filter(n => n.label.toLowerCase().includes(s)).slice(0, 8), ...l, jarvis] : l;
  }, [q, open, d.note]);

  if (!open) return null;
  const run = (e?: Entry) => { if (!e) return; setOpen(null); e.run(); };
  return createPortal(<div className="ov top" onMouseDown={e => { if (e.target === e.currentTarget) setOpen(null); }}>
    <div className="palette" role="dialog" aria-label="Befehle">
      <input ref={inp} value={q} onChange={e => { setQ(e.target.value); setI(0); }} placeholder={open === 'switch' ? 'Notiz suchen oder anlegen …' : 'Befehl, Bereich oder Notiz …'}
        onKeyDown={e => { if (e.key === 'Escape') setOpen(null); if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(entries.length - 1, x + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)); } if (e.key === 'Enter') { e.preventDefault(); run(entries[i]); } }} />
      <div className="pal-list">{entries.map((e, j) => <button key={j} className={cls('pal-row', j === i && 'on')} onMouseEnter={() => setI(j)} onClick={() => run(e)}><Icon n={e.icon} s={16} /><span className="fl1 ell">{e.label}</span>{e.hint && <small className="dim">{e.hint}</small>}</button>)}
        {!entries.length && <p className="empty">Nichts gefunden.</p>}</div>
      <div className="pal-foot small dim">↑↓ wählen · Enter öffnen · Esc schließen</div>
    </div>
  </div>, document.body);
}
