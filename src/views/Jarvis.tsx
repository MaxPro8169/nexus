// Jarvis-Chat: Text oder Mikrofon (nur auf Knopfdruck). Vorlesen ist aus, außer du schaltest es ein.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../lib/data';
import { put, del, patchSettings } from '../lib/db';
import { useBus } from '../lib/nav';
import { converse, listen, canListen, speak, stopSpeaking, type Live, type Msg } from '../lib/jarvis';
import { TOOL_LABEL } from '../lib/jarvisTools';
import { useSession } from '../lib/supa';
import type { Chat } from '../lib/types';
import { uid, cls } from '../lib/util';
import { Icon } from '../components/ui';
import { render } from '../vault/markdown';

const SUGGEST = ['Was steht heute an?', 'Erinnere mich morgen um 7 an meine Sportsachen', 'Was habe ich diese Woche noch zu erledigen?', 'Frag mich Abi-Fragen ab', 'Schreib eine Notiz mit meinen Ideen für die nächste Trainingseinheit', 'Was gibt es Neues in meiner Region?'];

/** Nur die sichtbaren Teile eines Verlaufs (Text von dir und Jarvis) */
function visible(msgs: Msg[]) {
  const out: { role: 'user' | 'assistant'; text: string; tools: string[] }[] = [];
  for (const m of msgs) {
    if (m.role !== 'user' && m.role !== 'assistant') continue;
    if (!m.content) continue;
    if (typeof m.content === 'string') { out.push({ role: m.role, text: m.content, tools: [] }); continue; }
    if (m.role === 'user') {
      const t = m.content.filter(b => b.type === 'text').map(b => (b as { text: string }).text).filter(x => !x.startsWith('<kontext>')).join('\n');
      if (t) out.push({ role: 'user', text: t, tools: [] });
    } else {
      const text = m.content.filter(b => b.type === 'text').map(b => (b as { text: string }).text).join('');
      const tools = m.content.filter(b => b.type === 'tool_use' || b.type === 'server_tool_use').map(b => (b as { name: string }).name);
      const last = out[out.length - 1];
      if (last?.role === 'assistant') { last.text += (last.text && text ? '\n\n' : '') + text; last.tools.push(...tools); }
      else out.push({ role: 'assistant', text, tools });
    }
  }
  return out;
}

export default function Jarvis() {
  const d = useData();
  const sess = useSession();
  const chats = [...d.chat].sort((a, b) => b.ts - a.ts);
  const [chatId, setChatId] = useState<string | null>(() => sessionStorage.getItem('nexus.chat'));
  const chat = chats.find(c => c.id === chatId) || null;
  const [hist, setHist] = useState<Msg[]>((chat?.msgs as Msg[]) || []);
  const [live, setLive] = useState<Live | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const [mic, setMic] = useState(false);
  const [showList, setShowList] = useState(false);
  const stopMic = useRef<() => void>(() => {});
  const abort = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const voiceOut = !!d.settings.voiceOut;
  const effort = d.settings.jarvisEffort || 'medium';
  useEffect(() => { if (chatId) sessionStorage.setItem('nexus.chat', chatId); else sessionStorage.removeItem('nexus.chat'); }, [chatId]);
  useEffect(() => { if (!busy) setHist((chat?.msgs as Msg[]) || []); }, [chat?.id, chat?.upd]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [hist.length, live?.text]);
  useEffect(() => () => { abort.current?.abort(); stopSpeaking(); stopMic.current(); }, []);

  const send = useCallback(async (q: string, byVoice = false) => {
    q = q.trim();
    if (!q || busy) return;
    setErr(''); setText(''); setBusy(true); stopSpeaking();
    const id = chatId || uid('c');
    if (!chatId) setChatId(id);
    const base: Chat = chat || { id, k: 'chat', title: q.slice(0, 60), msgs: [], ts: Date.now() };
    abort.current = new AbortController();
    let latest: Msg[] = hist;
    try {
      latest = await converse(hist, q, effort, l => setLive(l), h => { latest = h; setHist(h); }, abort.current.signal);
      const lastText = visible(latest).filter(m => m.role === 'assistant').pop()?.text || '';
      if (byVoice && voiceOut && lastText) speak(lastText);
    } catch (e) {
      if (!abort.current.signal.aborted) setErr((e as Error).message || 'Fehler');
    } finally {
      // Verlauf speichern (auch Teilantworten). Abgebrochene Werkzeug-Aufrufe ohne Ergebnis vorher entfernen.
      let save = latest;
      const last = save[save.length - 1];
      if (last?.role === 'assistant' && Array.isArray(last.content) && last.content.some(b => b.type === 'tool_use')) save = save.slice(0, -1);
      if (save[save.length - 1]?.role === 'user' && save.length && Array.isArray(save[save.length - 1].content) && (save[save.length - 1].content as { type: string }[]).every(b => b.type === 'text')) save = save.slice(0, -1);
      await put({ ...base, id, msgs: save, ts: Date.now() });
      setHist(save); setLive(null); setBusy(false);
    }
  }, [busy, chat, chatId, hist, effort, voiceOut]);

  useBus(useCallback(e => { if (e.type === 'ask') { if (e.send) { setChatId(null); setHist([]); setTimeout(() => send(e.q), 30); } else setText(e.q); } }, [send]));

  const toggleMic = () => {
    if (mic) { stopMic.current(); return; }
    stopSpeaking();
    let last = '';
    setMic(true);
    stopMic.current = listen((t, fin) => { last = t; setText(t); if (fin) { stopMic.current(); } }, er => { setMic(false); if (er) setErr(er); else if (last.trim()) send(last, true); });
  };
  const vis = useMemo(() => visible(hist), [hist]);
  const html = (t: string) => render(t, { exists: x => d.note.some(n => n.title.toLowerCase() === x.toLowerCase()) });
  const onMdClick = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('a.wl');
    if (a) { e.preventDefault(); import('../lib/nav').then(m => m.emit({ type: 'openNote', title: a.dataset.note || '' })); location.hash = '/vault'; }
  };

  if (sess === null) return <div className="jarvis solo"><div className="j-empty"><div className="orb" /><h2>Jarvis ist noch nicht verbunden</h2>
    <p className="mut">Jarvis läuft über dein eigenes Konto, damit dein API-Schlüssel nie in der App steckt. Melde dich einmal in den Einstellungen an – danach kann Jarvis deine Aufgaben, Termine und Notizen lesen und bearbeiten.</p>
    <a className="btn pri" href="#/system"><Icon n="gear" s={16} /> Zu den Einstellungen</a></div></div>;

  return <div className={cls('jarvis', showList && 'list-open')}>
    <aside className="j-list">
      <button className="btn pri wide" onClick={() => { abort.current?.abort(); setChatId(null); setHist([]); setShowList(false); }}><Icon n="plus" s={16} /> Neuer Chat</button>
      {chats.map(c => <div key={c.id} className={cls('v-row', c.id === chatId && 'on')}><button className="fl1 ell" onClick={() => { setChatId(c.id); setShowList(false); }}>{c.title}</button><button className="ib xs" onClick={() => { if (confirm('Chat löschen?')) { del(c.id); if (c.id === chatId) { setChatId(null); setHist([]); } } }} aria-label="Löschen"><Icon n="trash" s={14} /></button></div>)}
    </aside>
    <div className="j-main">
      <div className="j-bar">
        <button className="ib only-narrow" onClick={() => setShowList(s => !s)} aria-label="Chats"><Icon n="menu" /></button>
        <b className="ell fl1">{chat?.title || 'Neuer Chat'}</b>
        <select value={effort} onChange={e => patchSettings({ jarvisEffort: e.target.value as 'low' | 'medium' | 'high' })} className="auto sm" aria-label="Gründlichkeit" title="Wie gründlich Jarvis nachdenkt">
          <option value="low">Schnell</option><option value="medium">Normal</option><option value="high">Gründlich</option>
        </select>
        <button className={cls('ib', voiceOut && 'on')} onClick={() => { if (voiceOut) stopSpeaking(); patchSettings({ voiceOut: !voiceOut }); }} title={voiceOut ? 'Vorlesen ist an (nur bei Spracheingabe)' : 'Vorlesen ist aus'} aria-label="Vorlesen umschalten"><Icon n={voiceOut ? 'bell' : 'x'} s={17} /><span className="small">{voiceOut ? 'Vorlesen an' : 'Stumm'}</span></button>
      </div>
      <div className="j-msgs">
        {!vis.length && !live && <div className="j-empty">
          <div className="orb" aria-hidden="true" />
          <h2>Hallo! Wie kann ich helfen?</h2>
          <p className="mut">Ich kenne deine Termine, Aufgaben, Notizen, den Stundenplan und kann im Web suchen.</p>
          <div className="chips center">{SUGGEST.map(s => <button key={s} className="chip" onClick={() => send(s)}>{s}</button>)}</div>
        </div>}
        {vis.map((m, i) => <div key={i} className={cls('msg', m.role)}>
          {m.tools.length > 0 && <div className="tools">{[...new Set(m.tools)].map(t => <span key={t} className="pill xs">{TOOL_LABEL[t] || t}</span>)}</div>}
          {m.role === 'assistant' ? <div className="md" onClick={onMdClick} dangerouslySetInnerHTML={{ __html: html(m.text) }} /> : <p>{m.text}</p>}
          {m.role === 'assistant' && m.text && <div className="msg-act"><button className="ib xs" onClick={() => { navigator.clipboard?.writeText(m.text); }} aria-label="Kopieren"><Icon n="copy" s={13} /></button><button className="ib xs" onClick={() => speak(m.text)} aria-label="Vorlesen"><Icon n="bell" s={13} /></button></div>}
        </div>)}
        {live && <div className="msg assistant">
          {live.tools.length > 0 && <div className="tools">{live.tools.map((t, i) => <span key={i} className={cls('pill xs', t.state === 'läuft' && 'pulse', t.state === 'fehler' && 'red')}>{TOOL_LABEL[t.name] || t.name}{t.state === 'fertig' ? ' ✓' : ''}</span>)}</div>}
          {live.text ? <div className="md" dangerouslySetInnerHTML={{ __html: html(live.text) }} /> : <div className="typing"><i /><i /><i /></div>}
        </div>}
        {err && <div className="msg error">⚠️ {err}</div>}
        <div ref={endRef} />
      </div>
      <form className="j-input" onSubmit={e => { e.preventDefault(); send(text); }}>
        {canListen() && <button type="button" className={cls('ib mic', mic && 'on')} onClick={toggleMic} aria-label={mic ? 'Zuhören beenden' : 'Sprechen'} title="Gedrückt sprechen: tippen, sprechen, fertig"><Icon n="mic" /></button>}
        <textarea value={text} onChange={e => setText(e.target.value)} rows={1} placeholder={mic ? 'Ich höre zu …' : 'Frag Jarvis …'} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text); } }} aria-label="Nachricht an Jarvis" />
        {busy ? <button type="button" className="ib send" onClick={() => abort.current?.abort()} aria-label="Stopp"><Icon n="stop" /></button> : <button className="ib send" disabled={!text.trim()} aria-label="Senden"><Icon n="send" /></button>}
      </form>
    </div>
  </div>;
}
