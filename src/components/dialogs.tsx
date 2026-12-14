// Alle Eingabe-Dialoge (Aufgabe, Erinnerung, Termin, Bewerbung, Ziel, Geburtstag, Meilenstein, Frist, Training)
import { useCallback, useState } from 'react';
import { useBus } from '../lib/nav';
import { put, del, get } from '../lib/db';
import { AREAS, STAGES } from '../lib/data';
import type { Task, Rem, Ev, App, Goal, Bday, Milestone, Deadline, Training, Item } from '../lib/types';
import { uid, today, dkey, pad, safeUrl } from '../lib/util';
import { Modal, Form, Field, toast } from './ui';

type Open = { name: string; item?: Item; pre?: Record<string, unknown> } | null;

function Del({ id, what, close }: { id?: string; what: string; close: () => void }) {
  return id ? <button type="button" className="btn" onClick={async () => { if (confirm(what + ' löschen?')) { await del(id); close(); } }}>Löschen</button> : null;
}

export default function DialogHost() {
  const [o, setO] = useState<Open>(null);
  useBus(useCallback(async e => {
    if (e.type !== 'dialog') return;
    const item = e.id ? await get(e.id) : undefined;
    setO({ name: e.name, item, pre: e.pre });
  }, []));
  if (!o) return null;
  const close = () => setO(null);
  const sel = (name: string, opts: [string, string][] | string[], v?: string) => <select name={name} defaultValue={v}>{opts.map(x => { const [k, l] = Array.isArray(x) ? x : [x, x]; return <option key={k} value={k}>{l}</option>; })}</select>;

  switch (o.name) {
    case 'task': {
      const x = (o.item as Task) || { id: uid('t'), k: 'task', title: '', due: '', area: 'Privat', prio: 'normal', done: false, ...o.pre } as Task;
      return <Modal title={o.item ? 'Aufgabe bearbeiten' : 'Neue Aufgabe'} onClose={close}>
        <Form onSubmit={async v => { await put({ ...x, title: v.title.trim(), due: v.due, area: v.area, prio: v.prio as Task['prio'], notes: v.notes }); close(); }} danger={<Del id={o.item?.id} what="Aufgabe" close={close} />}>
          <Field label="Titel"><input name="title" defaultValue={x.title} required autoFocus autoComplete="off" /></Field>
          <div className="two"><Field label="Fällig"><input type="date" name="due" defaultValue={x.due} /></Field><Field label="Bereich">{sel('area', AREAS, x.area)}</Field></div>
          <Field label="Wichtigkeit">{sel('prio', [['hoch', 'Hoch'], ['normal', 'Normal'], ['niedrig', 'Niedrig']], x.prio)}</Field>
          <Field label="Notizen"><textarea name="notes" rows={3} defaultValue={x.notes} /></Field>
        </Form></Modal>;
    }
    case 'rem': {
      const n = new Date(); n.setMinutes(0); n.setHours(n.getHours() + 1);
      const x = (o.item as Rem) || { id: uid('r'), k: 'rem', t: '', date: dkey(n), time: pad(n.getHours()) + ':00', ...o.pre } as Rem;
      return <Modal title={o.item ? 'Erinnerung bearbeiten' : 'Neue Erinnerung'} onClose={close}>
        <Form onSubmit={async v => {
          const at = new Date(v.date + 'T' + v.time);
          if (!(at.getTime() > Date.now() + 30_000)) { toast('Bitte einen Zeitpunkt in der Zukunft wählen'); return false; }
          await put({ ...x, t: v.t.trim(), date: v.date, time: v.time, at: at.toISOString(), sent: false }); toast('Erinnerung gespeichert'); close();
        }} danger={<Del id={o.item?.id} what="Erinnerung" close={close} />}>
          <Field label="Woran soll ich dich erinnern?"><input name="t" defaultValue={x.t} required autoFocus placeholder="z. B. Sportsachen einpacken" autoComplete="off" /></Field>
          <div className="two"><Field label="Datum"><input type="date" name="date" defaultValue={x.date} required /></Field><Field label="Uhrzeit"><input type="time" name="time" defaultValue={x.time} required /></Field></div>
          <p className="small dim m0">Die Mitteilung kommt aufs Handy, auch wenn Nexus zu ist (Mitteilungen in den Einstellungen aktivieren).</p>
        </Form></Modal>;
    }
    case 'event': {
      const x = (o.item as Ev) || { id: uid('e'), k: 'event', title: '', date: today(), time: '', end: '', place: '', ...o.pre } as Ev;
      return <Modal title={o.item ? 'Termin bearbeiten' : 'Neuer Termin'} onClose={close}>
        <Form onSubmit={async v => { await put({ ...x, title: v.title.trim(), date: v.date, time: v.time, end: v.end, place: v.place }); close(); }} danger={<Del id={o.item?.id} what="Termin" close={close} />}>
          <Field label="Titel"><input name="title" defaultValue={x.title} required autoFocus placeholder="z. B. Klausur Physik" autoComplete="off" /></Field>
          <Field label="Datum"><input type="date" name="date" defaultValue={x.date} required /></Field>
          <div className="two"><Field label="Von"><input type="time" name="time" defaultValue={x.time} /></Field><Field label="Bis"><input type="time" name="end" defaultValue={x.end} /></Field></div>
          <Field label="Ort"><input name="place" defaultValue={x.place} autoComplete="off" /></Field>
        </Form></Modal>;
    }
    case 'app': {
      const x = (o.item as App) || { id: uid('a'), k: 'app', company: '', role: '', type: 'dual', stage: 'merk', deadline: '', link: '', notes: '', ...o.pre } as App;
      return <Modal title={o.item ? 'Bewerbung bearbeiten' : 'Neue Bewerbung'} onClose={close}>
        <Form onSubmit={async v => { if (v.link && !safeUrl(v.link)) { toast('Link muss mit https:// beginnen'); return false; } await put({ ...x, ...v }); close(); }} danger={<Del id={o.item?.id} what="Bewerbung" close={close} />}>
          <Field label="Firma / Behörde"><input name="company" defaultValue={x.company} required autoFocus /></Field>
          <Field label="Stelle"><input name="role" defaultValue={x.role} /></Field>
          <div className="two"><Field label="Art">{sel('type', [['dual', 'Duales Studium'], ['minijob', 'Minijob'], ['sonst', 'Sonstiges']], x.type)}</Field><Field label="Status">{sel('stage', STAGES, x.stage)}</Field></div>
          <div className="two"><Field label="Frist"><input type="date" name="deadline" defaultValue={x.deadline} /></Field><Field label="Link zur Anzeige"><input type="url" name="link" defaultValue={x.link} placeholder="https://" /></Field></div>
          <Field label="Notizen"><textarea name="notes" rows={3} defaultValue={x.notes} /></Field>
        </Form></Modal>;
    }
    case 'goal': {
      const x = (o.item as Goal) || { id: uid('g'), k: 'goal', title: '', area: 'Karriere', date: '', why: '', krs: [] } as Goal;
      return <Modal title={o.item ? 'Ziel bearbeiten' : 'Neues Ziel'} onClose={close}>
        <Form onSubmit={async v => { const old: Record<string, boolean> = {}; (x.krs || []).forEach(k => { old[k.t] = k.d; }); await put({ ...x, title: v.title, area: v.area, date: v.date, why: v.why, krs: v.krs.split('\n').map(s => s.trim()).filter(Boolean).map(t => ({ t, d: !!old[t] })) }); close(); }} danger={<Del id={o.item?.id} what="Ziel" close={close} />}>
          <Field label="Ziel"><input name="title" defaultValue={x.title} required autoFocus /></Field>
          <div className="two"><Field label="Bereich">{sel('area', AREAS, x.area)}</Field><Field label="Bis wann"><input type="date" name="date" defaultValue={x.date} /></Field></div>
          <Field label="Warum ist mir das wichtig?"><input name="why" defaultValue={x.why} /></Field>
          <Field label="Schritte (einer pro Zeile)"><textarea name="krs" rows={5} defaultValue={(x.krs || []).map(k => k.t).join('\n')} /></Field>
        </Form></Modal>;
    }
    case 'bday': {
      const x = o.item as Bday | undefined;
      return <Modal title={x ? 'Geburtstag bearbeiten' : 'Geburtstag eintragen'} onClose={close}>
        <Form onSubmit={async v => { const [y, m, d] = v.date.split('-'); await put({ id: x?.id || uid('b'), k: 'bday', name: v.name.slice(0, 80), md: m + '-' + d, y: v.yk ? Number(y) : null } as Bday); toast('Geburtstag gespeichert'); close(); }} danger={<Del id={x?.id} what="Geburtstag" close={close} />}>
          <Field label="Name"><input name="name" defaultValue={x?.name} required autoFocus placeholder="z. B. Oma" /></Field>
          <div className="two"><Field label="Geburtstag"><input type="date" name="date" required defaultValue={x ? (x.y || 2000) + '-' + x.md : ''} /></Field>
            <label className="f row nowrap"><input type="checkbox" name="yk" defaultChecked={!x || !!x.y} /> Jahr bekannt (Alter anzeigen)</label></div>
        </Form></Modal>;
    }
    case 'ms': {
      const x = (o.item as unknown as Milestone) || { id: uid('m'), k: 'ms', m: today().slice(0, 7), title: '' } as Milestone;
      return <Modal title={o.item ? 'Meilenstein bearbeiten' : 'Neuer Meilenstein'} onClose={close}>
        <Form onSubmit={async v => { await put({ ...x, title: v.title, m: v.m }); close(); }} danger={<Del id={o.item?.id} what="Meilenstein" close={close} />}>
          <Field label="Meilenstein"><input name="title" defaultValue={x.title} required autoFocus /></Field>
          <Field label="Monat"><input type="month" name="m" defaultValue={x.m} required /></Field>
        </Form></Modal>;
    }
    case 'deadline': {
      const x = (o.item as Deadline) || { id: uid('d'), k: 'deadline', d: today(), t: '' } as Deadline;
      return <Modal title={o.item ? 'Frist bearbeiten' : 'Neue Frist'} onClose={close}>
        <Form onSubmit={async v => { await put({ ...x, t: v.t, d: v.d }); close(); }} danger={<Del id={o.item?.id} what="Frist" close={close} />}>
          <Field label="Was"><input name="t" defaultValue={x.t} required autoFocus /></Field>
          <Field label="Datum"><input type="date" name="d" defaultValue={x.d} required /></Field>
        </Form></Modal>;
    }
    case 'training': {
      const x = (o.item as Training) || { id: uid('tr'), k: 'training', wd: 1, from: '17:30', to: '19:00', t: 'Training', where: '' } as Training;
      return <Modal title={o.item ? 'Training bearbeiten' : 'Neues Training'} onClose={close}>
        <Form onSubmit={async v => { await put({ ...x, t: v.t, wd: Number(v.wd), from: v.from, to: v.to, where: v.where, team: v.team, coach: !!v.coach }); close(); }} danger={<Del id={o.item?.id} what="Training" close={close} />}>
          <Field label="Bezeichnung"><input name="t" defaultValue={x.t} required /></Field>
          <div className="two"><Field label="Tag">{sel('wd', [['1', 'Montag'], ['2', 'Dienstag'], ['3', 'Mittwoch'], ['4', 'Donnerstag'], ['5', 'Freitag'], ['6', 'Samstag'], ['7', 'Sonntag']], String(x.wd))}</Field><Field label="Ort"><input name="where" defaultValue={x.where} /></Field></div>
          <div className="two"><Field label="Von"><input type="time" name="from" defaultValue={x.from} required /></Field><Field label="Bis"><input type="time" name="to" defaultValue={x.to} required /></Field></div>
          <div className="two"><Field label="Mannschaft"><input name="team" defaultValue={x.team} /></Field><label className="f row nowrap"><input type="checkbox" name="coach" defaultChecked={!!x.coach} /> Ich bin Trainer</label></div>
        </Form></Modal>;
    }
  }
  return null;
}
