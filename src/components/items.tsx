// Listeneinträge, die mehrere Bereiche nutzen
import type { AgendaEntry, Frei, Task } from '../lib/types';
import { put } from '../lib/db';
import { openDialog } from '../lib/nav';
import { dUntil, rel, fmtD, cls } from '../lib/util';
import { Check } from './ui';

const SRC: Record<string, [string, string]> = { local: ['Termin', ''], ics: ['Google', 'b'], train: ['Training', 'r'], game: ['Spiel', 'r'], dl: ['Frist', 'y'], bday: ['Geburtstag', 'y'], rem: ['Erinnerung', ''], school: ['Schule', ''] };

export function AgendaLi({ a, showDate }: { a: AgendaEntry; showDate?: boolean }) {
  const [label, c] = SRC[a.src] || ['', ''];
  const click = a.src === 'local' ? () => openDialog('event', a.id) : a.src === 'rem' ? () => openDialog('rem', a.id) : a.src === 'train' && a.id ? () => openDialog('training', a.id) : a.src === 'dl' && a.id?.startsWith('d_') ? () => openDialog('deadline', a.id) : undefined;
  return <div className={cls('li', click && 'click')} onClick={click}>
    <span className="time">{a.h || '–'}{a.end ? <small>{a.end}</small> : null}</span>
    <div className="t"><b className="fw6">{a.t}</b>{(a.p || showDate) && <small>{showDate && a.d ? fmtD(a.d) + (a.p ? ' · ' : '') : ''}{a.p}</small>}</div>
    <span className={cls('tag', c)}>{a.coach ? 'Trainer' : label}</span>
  </div>;
}

export function TaskLi({ t }: { t: Task }) {
  const n = t.due ? dUntil(t.due) : null;
  return <div className={cls('li', t.done && 'done')}>
    <Check on={t.done} label="Erledigt" onClick={() => put({ ...t, done: !t.done, doneAt: !t.done ? Date.now() : undefined })} />
    <div className="t click" onClick={() => openDialog('task', t.id)}>{t.title}<small className={cls(n != null && n < 0 && !t.done && 'red', n === 0 && 'gold')}>{[t.area, t.due ? (n != null && Math.abs(n) <= 7 ? rel(n) : fmtD(t.due)) : '', t.prio === 'hoch' ? '❗ wichtig' : ''].filter(Boolean).join(' · ')}</small></div>
  </div>;
}

/** Ferien oder Feiertag als Zeile in Tageslisten */
export const FreeLi = ({ f }: { f: Frei }) => <div className="li"><div className="t"><b className="fw6">{f.n}</b><small>{f.von === f.bis ? 'Schulfrei' : 'Schulfrei bis ' + fmtD(f.bis)}{f.art === 'variabel' ? ' · die Schule kann den Tag verlegen' : ''}</small></div><span className="tag g">{f.art === 'feiertag' ? 'Feiertag' : 'Ferien'}</span></div>;
