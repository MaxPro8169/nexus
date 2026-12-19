// Kleine Diagramme für Ernährung, Schlaf und Gym (reines SVG, keine Bibliothek)
import type { ReactNode } from 'react';
import { cls } from '../lib/util';

/** Großer Ring mit Wert in der Mitte */
export function BigRing({ v, max, size = 148, stroke = 12, color = 'url(#rg-red)', label, sub }: { v: number; max: number; size?: number; stroke?: number; color?: string; label: ReactNode; sub?: ReactNode }) {
  const r = size / 2 - stroke, c = 2 * Math.PI * r, p = max > 0 ? Math.min(1, v / max) : 0, over = max > 0 && v > max * 1.05;
  return <div className="bigring" style={{ width: size, height: size }}>
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id="rg-red" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff7a52" /><stop offset="1" stopColor="#e10600" /></linearGradient>
        <linearGradient id="rg-blue" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#9fd0ff" /><stop offset="1" stopColor="#4b8dff" /></linearGradient>
        <linearGradient id="rg-green" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8ff0c4" /><stop offset="1" stopColor="#22b07a" /></linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth={stroke} />
      {p > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={over ? 'var(--gold)' : color} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${(c * p).toFixed(1)} ${c.toFixed(1)}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dasharray .6s cubic-bezier(.2,.8,.2,1)' }} />}
    </svg>
    <div className="bigring-l"><b>{label}</b>{sub && <span>{sub}</span>}</div>
  </div>;
}

/** Waagerechter Balken mit Beschriftung: „Eiweiß 92 / 140 g“ */
export function Meter({ label, v, max, unit = 'g', color }: { label: string; v: number; max: number; unit?: string; color?: string }) {
  const p = max > 0 ? Math.min(100, (v / max) * 100) : 0;
  return <div className="meter">
    <div className="row between nowrap"><span className="small mut">{label}</span><span className="small tnum"><b className="ink">{Math.round(v)}</b><span className="dim"> / {Math.round(max)} {unit}</span></span></div>
    <div className="bar"><i style={{ width: p + '%', ...(color ? { background: color } : {}) }} /></div>
  </div>;
}

/** Säulen für die letzten Tage, optional mit Zielbereich (lo–hi) */
export function Bars({ data, lo, hi, fmt = (v: number) => String(Math.round(v)), height = 120, color = 'var(--acc2)', onPick, sel }: {
  data: { k: string; label: string; v: number | null }[]; lo?: number; hi?: number; fmt?: (v: number) => string; height?: number; color?: string; onPick?: (k: string) => void; sel?: string;
}) {
  const max = Math.max(1, hi ?? 0, ...data.map(d => d.v || 0)) * 1.12;
  const y = (v: number) => height - (v / max) * height;
  return <div className="bars">
    <div className="bars-plot" style={{ height }}>
      {lo != null && hi != null && <div className="bars-band" style={{ top: y(hi), height: Math.max(2, y(lo) - y(hi)) }} />}
      {lo != null && hi == null && <div className="bars-line" style={{ top: y(lo) }} />}
      {data.map(d => <button key={d.k} className={cls('bars-col', sel === d.k && 'on')} onClick={() => onPick?.(d.k)} title={d.v != null ? fmt(d.v) : 'kein Eintrag'} disabled={!onPick}>
        {d.v != null && d.v > 0 && <i style={{ height: (d.v / max) * height, background: color }}><em>{fmt(d.v)}</em></i>}
      </button>)}
    </div>
    <div className="bars-x">{data.map(d => <span key={d.k} className={cls(sel === d.k && 'on')}>{d.label}</span>)}</div>
  </div>;
}

/** Kleine Kennzahl */
export const Stat = ({ v, l, tone }: { v: ReactNode; l: ReactNode; tone?: 'good' | 'warn' | 'bad' }) =>
  <div className={cls('kpi', tone)}><b>{v}</b><span>{l}</span></div>;
