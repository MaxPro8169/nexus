// Gemeinsame Bausteine: Icons, Karten, Dialog, Toast, Eingabefelder
import { useEffect, useState, type ReactNode, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { cls } from '../lib/util';

const P: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  check: 'M5 12l5 5L20 7',
  task: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  note: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  school: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5',
  ball: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.5 9.5c3 1 6 0 8.5-6.5M20.5 14.5c-3-1-6 0-8.5 6.5M7 19.5c1-4 5-7 13.5-5',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  brief: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  news: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 13h7M7 16h4',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4', ext: 'M14 4h6v6M20 4l-9 9M18 14v5H5V6h5',
  more: 'M5 12h.01M12 12h.01M19 12h.01', menu: 'M4 6h16M4 12h16M4 18h16',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  send: 'M4 12l16-8-6 16-2-7z', stop: 'M7 7h10v10H7z', bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  folder: 'M3 6h6l2 2h10v11H3z', file: 'M6 3h9l4 4v14H6zM14 3v5h5', graph: 'M6 6a2 2 0 1 0 0 .1M18 8a2 2 0 1 0 0 .1M12 18a2 2 0 1 0 0 .1M7.5 7l9 1M7 7.5l4 9M17 9.5l-4 7',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 7.5h.01', link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  split: 'M4 4h16v16H4zM12 4v16', back: 'M15 5l-7 7 7 7', fwd: 'M9 5l7 7-7 7', pin: 'M12 17v5M8 3h8l-1 6 3 4H6l3-4z',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3', copy: 'M8 8h12v12H8zM4 16V4h12', sun: 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  cloud: 'M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 11 3.5 3.5 0 0 1 18 18z', rain: 'M7 15a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 8 3.5 3.5 0 0 1 18 15zM8 18l-1 3M12 18l-1 3M16 18l-1 3',
  dl: 'M12 4v12M6 11l6 6 6-6M4 20h16', up: 'M12 20V8M6 13l6-6 6 6M4 4h16', today: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M12 14h.01',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z', chevron: 'M9 6l6 6-6 6', dice: 'M5 5h14v14H5zM9 9h.01M15 15h.01M15 9h.01M9 15h.01',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 8v8M11 8v8M14 8v8M17 8v8',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  food: 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 21V3c-2 1.5-3 4-3 7v4h3',
  gym: 'M3 10v4M6 7v10M9 12h6M18 7v10M21 10v4M6 12h3M15 12h3',
  timer: 'M12 8v5l3 2M9 2h6M12 4a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 21h8M9 17h6v4H9z',
  refresh: 'M20 11a8 8 0 0 0-14.9-3.5M4 4v4h4M4 13a8 8 0 0 0 14.9 3.5M20 20v-4h-4',
};
export function Icon({ n, s = 20, className }: { n: string; s?: number; className?: string }) {
  return <svg className={cls('ic', className)} width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n] || P.more} /></svg>;
}

export function Card({ title, extra, className, children, id }: { title?: ReactNode; extra?: ReactNode; className?: string; children: ReactNode; id?: string }) {
  return <section className={cls('card', className)} id={id}>{title != null && <h3>{title}{extra != null && <span className="x">{extra}</span>}</h3>}{children}</section>;
}
/** Zahlenfeld zum freien Tippen: Beim Löschen springt nichts um, Komma und Punkt gehen beide. Ohne onClear bleibt beim Verlassen der alte Wert. */
export function NumIn({ value, onValue, onClear, dec, min = 0, max = 9999, ...rest }: { value?: number | null; onValue: (n: number) => void; onClear?: () => void; dec?: boolean; min?: number; max?: number; className?: string; placeholder?: string; 'aria-label': string }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <input {...rest} type="text" inputMode={dec ? 'decimal' : 'numeric'} autoComplete="off" value={draft ?? (value == null ? '' : String(value).replace('.', ','))}
    onFocus={e => e.target.select()} onBlur={() => setDraft(null)}
    onChange={e => {
      const s = e.target.value.replace('.', ',');
      if (!(dec ? /^\d*(,\d{0,2})?$/ : /^\d*$/).test(s)) return;
      const n = Number(s.replace(',', '.'));
      if (n > max) return;
      setDraft(s);
      if (!/\d/.test(s)) onClear?.(); else if (n >= min) onValue(n);
    }} />;
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;
export const Ext = ({ u, children, pri }: { u?: string; children: ReactNode; pri?: boolean }) =>
  u && /^https:\/\//.test(u) ? <a className={cls('btn sm', pri && 'pri')} href={u} target="_blank" rel="noopener">{children} <Icon n="ext" s={14} /></a> : null;

/* ---------- Dialog ---------- */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [onClose]);
  return createPortal(
    <div className="ov" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={cls('dlg', wide && 'wide')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="dlg-h"><h3>{title}</h3><button className="ib" onClick={onClose} aria-label="Schließen"><Icon n="x" /></button></div>
        {children}
      </div>
    </div>, document.body);
}
export function Form({ onSubmit, children, actions, danger }: { onSubmit: (v: Record<string, string>) => void | false | Promise<void | false>; children: ReactNode; actions?: ReactNode; danger?: ReactNode }) {
  const sub = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v: Record<string, string> = {};
    fd.forEach((val, k) => { v[k] = String(val); });
    e.currentTarget.querySelectorAll<HTMLInputElement>('input[type=checkbox][name]').forEach(c => { v[c.name] = c.checked ? '1' : ''; });
    await onSubmit(v);
  };
  return <form onSubmit={sub} className="stack">{children}<div className="row end">{danger}<span className="sp1" />{actions}<button className="btn pri">Speichern</button></div></form>;
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="f">{label}{children}</label>;

/* ---------- Toast ---------- */
type T = { id: number; msg: string };
let push: ((m: string) => void) | null = null;
export const toast = (m: string) => push?.(m);
export function Toaster() {
  const [l, setL] = useState<T[]>([]);
  useEffect(() => { push = m => { const id = Date.now() + Math.random(); setL(x => [...x, { id, msg: m }]); setTimeout(() => setL(x => x.filter(t => t.id !== id)), 3200); }; return () => { push = null; }; }, []);
  return <div className="toasts" aria-live="polite">{l.map(t => <div key={t.id} className="toast">{t.msg}</div>)}</div>;
}

export function Chips<V extends string>({ value, onChange, opts }: { value: V; onChange: (v: V) => void; opts: [V, string][] }) {
  return <div className="chips">{opts.map(([k, l]) => <button key={k} className={cls('chip', value === k && 'on')} onClick={() => onChange(k)}>{l}</button>)}</div>;
}
export const Check = ({ on, onClick, label }: { on?: boolean; onClick: () => void; label: string }) =>
  <button className={cls('ck', on && 'on')} onClick={onClick} aria-label={label} aria-pressed={!!on} />;

export function Ring({ p, size = 60 }: { p: number; size?: number }) {
  const r = size / 2 - 7, c = 2 * Math.PI * r;
  return <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="gring"><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="6" /><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--acc)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(c * p).toFixed(1)} ${c.toFixed(1)}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /><text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" fontSize={size / 4.2} fontWeight="700" fill="var(--ink)">{Math.round(p * 100)}%</text></svg>;
}
