// Jarvis – App-Seite: schickt den Verlauf an die Edge Function, zeigt die Antwort live und führt Werkzeuge aus.
import { BetaMessageStream } from '@anthropic-ai/sdk/lib/BetaMessageStream';
import type { BetaMessageParam, BetaContentBlock, BetaToolResultBlockParam, BetaToolUseBlock } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { supa, fnUrl, supaConfig } from './supa';
import { runTool, contextLine } from './jarvisTools';

export type Msg = BetaMessageParam;
export interface Live { text: string; tools: { name: string; state: 'läuft' | 'fertig' | 'fehler' }[]; thinking: boolean }

async function call(messages: Msg[], effort: string, signal: AbortSignal) {
  const c = supa();
  if (!c) throw new Error('Supabase ist noch nicht eingerichtet (Einstellungen).');
  const { data } = await c.auth.getSession();
  if (!data.session) throw new Error('Bitte zuerst anmelden (Einstellungen).');
  const res = await fetch(fnUrl('jarvis'), {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token, apikey: supaConfig()!.key },
    body: JSON.stringify({ messages, effort }),
  });
  if (!res.ok || !res.body) {
    let msg = 'Fehler ' + res.status;
    try { msg = (await res.json()).error || msg; } catch { /* leer */ }
    throw new Error(msg);
  }
  return BetaMessageStream.fromReadableStream(res.body);
}

/**
 * Ein kompletter Jarvis-Durchgang: Antwort streamen, Werkzeuge ausführen, weiter bis Jarvis fertig ist.
 * Der Verlauf wird nur angehängt (nie verändert) – so bleiben Denkblöcke und Cache gültig.
 */
export async function converse(history: Msg[], userText: string, effort: string, onLive: (l: Live) => void, onHistory: (h: Msg[]) => void, signal: AbortSignal) {
  const msgs: Msg[] = [...history, { role: 'user', content: [{ type: 'text', text: userText }, { type: 'text', text: '<kontext>' + (await contextLine()) + '</kontext>' }] }];
  onHistory(msgs);
  let retries = 0;
  for (let turn = 0; turn < 12; turn++) {
    const live: Live = { text: '', tools: [], thinking: true };
    onLive({ ...live });
    const stream = await call(msgs, effort, signal);
    stream.on('streamEvent', ev => {
      if (ev.type === 'content_block_start') {
        const b = ev.content_block as BetaContentBlock;
        if (b.type === 'text') live.thinking = false;
        if (b.type === 'tool_use' || b.type === 'server_tool_use') live.tools.push({ name: b.name, state: 'läuft' });
        onLive({ ...live, tools: [...live.tools] });
      }
    });
    stream.on('text', delta => { live.text += delta; live.thinking = false; onLive({ ...live, tools: [...live.tools] }); });
    let final;
    try {
      final = await stream.finalMessage();
      retries = 0;
    } catch (e) {
      if (signal.aborted) throw e;
      if (retries++ < 1 && !(e instanceof Error && /Fehler 4\d\d/.test(e.message))) continue; // Verbindung abgerissen: einmal neu versuchen
      throw e;
    }
    msgs.push({ role: 'assistant', content: final.content as unknown as BetaMessageParam['content'] } as BetaMessageParam);
    onHistory([...msgs]);
    if (final.stop_reason === 'pause_turn') continue;
    if (final.stop_reason === 'refusal') { onLive({ text: live.text || 'Dazu kann ich leider nichts sagen.', tools: live.tools, thinking: false }); break; }
    if (final.stop_reason !== 'tool_use') break; // end_turn, max_tokens (abgeschnittene Werkzeug-Eingaben nie ausführen) …

    const uses = final.content.filter((b): b is BetaToolUseBlock => b.type === 'tool_use');
    const results: BetaToolResultBlockParam[] = [];
    for (const u of uses) {
      try {
        if (typeof u.input !== 'object' || u.input === null) throw new Error('INVALID_JSON');
        const r = await runTool(u.name, u.input as Record<string, unknown>);
        results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(r ?? { ok: true }) });
        const t = live.tools.find(x => x.name === u.name && x.state === 'läuft'); if (t) t.state = 'fertig';
      } catch (e) {
        results.push({ type: 'tool_result', tool_use_id: u.id, content: 'Fehler: ' + (e as Error).message, is_error: true });
        const t = live.tools.find(x => x.name === u.name && x.state === 'läuft'); if (t) t.state = 'fehler';
      }
      onLive({ ...live, tools: [...live.tools] });
    }
    msgs.push({ role: 'user', content: results });
    onHistory([...msgs]);
  }
  return msgs;
}

/* ---------- Sprache: nur auf Knopfdruck, nie automatisch ---------- */
type SR = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; abort: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
export const canListen = () => !!((window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition);
export function listen(onText: (t: string, final: boolean) => void, onEnd: (err?: string) => void) {
  const C = (window as unknown as { SpeechRecognition?: new () => SR }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;
  if (!C) { onEnd('Spracheingabe wird von diesem Browser nicht unterstützt – nutze die Diktierfunktion der Tastatur.'); return () => {}; }
  const r = new C();
  r.lang = 'de-DE'; r.interimResults = true; r.continuous = false;
  r.onresult = e => { let t = ''; let fin = false; for (let i = 0; i < e.results.length; i++) { t += e.results[i][0].transcript; fin = e.results[i].isFinal; } onText(t, fin); };
  r.onerror = e => onEnd(e.error === 'not-allowed' ? 'Mikrofon nicht erlaubt' : e.error === 'no-speech' ? undefined : e.error);
  r.onend = () => onEnd();
  r.start();
  return () => r.stop();
}
export function speak(text: string) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const clean = text.replace(/```[\s\S]*?```/g, '').replace(/[#*_`>|[\]]/g, '').replace(/\(https?:[^)]+\)/g, '').slice(0, 1200);
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = 'de-DE'; u.rate = 1.05;
  const v = speechSynthesis.getVoices().find(x => x.lang.startsWith('de') && /Google|Anna|Markus|Helena|Yannick/i.test(x.name)) || speechSynthesis.getVoices().find(x => x.lang.startsWith('de'));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
export const stopSpeaking = () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); };
