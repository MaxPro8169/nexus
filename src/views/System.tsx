// Einstellungen: Anmeldung, Sync, Mitteilungen, Tabs, Profil, Links, Datenimport/-export
import { useEffect, useState } from 'react';
import { useData } from '../lib/data';
import { db, getSettings, patchSettings, putMany } from '../lib/db';
import { missingSettings } from '../lib/mergeSettings';
import { supa, supaConfig, setSupaConfig, useSession, useSyncState, syncNow } from '../lib/supa';
import { pushState, enablePush, disablePush, testPush, isIOS, isStandalone, briefKey } from '../lib/push';
import { VIEWS, TABS0 } from '../lib/nav';
import type { Item, Settings } from '../lib/types';
import { cls, today } from '../lib/util';
import { Card, Icon, Field, toast } from '../components/ui';

export default function System() {
  const d = useData();
  const s = d.settings;
  const sess = useSession();
  const sync = useSyncState();
  const [ps, setPs] = useState<string>('…');
  const [bkey, setBkey] = useState('');
  useEffect(() => { pushState().then(setPs); }, []);
  const tabs = s.tabs?.length ? s.tabs : TABS0;
  const cfg = supaConfig();

  return <div className="g12">
    <div className="s6">
      <Card title="Konto & Sync" extra={<span className={cls('pill xs', sync === 'ok' && 'green', sync === 'fehler' && 'red')}>{({ aus: 'aus', offline: 'offline', sync: 'synchronisiert …', ok: 'synchron', fehler: 'Fehler' } as Record<string, string>)[sync]}</span>}>
        {!cfg ? <SupaSetup /> : sess === undefined ? <p className="small mut">…</p> : sess ? <>
          <p className="m0">Angemeldet als <b>{sess.user.email}</b>. Deine Daten werden zwischen Handy, iPad und PC abgeglichen.</p>
          <div className="row mt"><button className="btn sm" onClick={() => syncNow()}>Jetzt abgleichen</button><button className="btn sm" onClick={() => supa()!.auth.signOut()}>Abmelden</button></div>
        </> : <Login />}
      </Card>

      <Card title="Mitteilungen" className="mt16">
        {isIOS() && !isStandalone() && <p className="banner small">Auf iPhone/iPad funktionieren Mitteilungen nur, wenn Nexus über <b>Teilen → Zum Home-Bildschirm</b> installiert ist und du es von dort öffnest.</p>}
        <p className="m0">Status auf diesem Gerät: <b>{({ an: 'an ✅', aus: 'aus', blockiert: 'in den Systemeinstellungen blockiert', 'nicht-möglich': 'nicht möglich in diesem Browser' } as Record<string, string>)[ps] || ps}</b></p>
        <div className="row mt">
          {ps !== 'an' ? <button className="btn sm pri" disabled={!sess} onClick={async () => { const r = await enablePush(); toast(r === 'ok' ? 'Mitteilungen aktiviert' : r); setPs(await pushState()); }}><Icon n="bell" s={15} /> Aktivieren</button>
            : <><button className="btn sm" onClick={async () => toast(await testPush())}>Test senden</button><button className="btn sm" onClick={async () => { await disablePush(); setPs(await pushState()); }}>Ausschalten</button></>}
        </div>
        <h4 className="sub">Was du bekommst</h4>
        <div className="row"><label className="row nowrap"><input type="checkbox" checked={s.morningPush !== false} onChange={e => patchSettings({ morningPush: e.target.checked })} /> Morgen-Überblick um</label> <input type="time" className="auto" value={s.morningTime || '06:40'} onChange={e => patchSettings({ morningTime: e.target.value })} aria-label="Uhrzeit Morgen-Überblick" /> <span className="small dim">(Wochenende 09:00, wenn nichts eingestellt)</span></div>
        <label className="row nowrap"><input type="checkbox" checked={s.notifyTraining !== false} onChange={e => patchSettings({ notifyTraining: e.target.checked })} /> 1 Stunde vor dem Training</label>
        <p className="small dim">Immer: deine Erinnerungen, 15 Min. vor eigenen Terminen, Geburtstage (8 Uhr), Fristen (9 Uhr), dein Morgenbriefing.</p>
      </Card>

      <Card title="Morgenbriefing" className="mt16">
        <p className="small mut m0">Claude erstellt jeden Morgen dein Briefing und schickt es hierher. Dafür braucht Claude einmal einen Schlüssel. Ein neuer Schlüssel macht den alten ungültig.</p>
        {bkey ? <div className="stack mt">
          <input readOnly value={bkey} onFocus={e => e.currentTarget.select()} aria-label="Briefing-Schlüssel" />
          <div className="row"><button className="btn sm pri" onClick={() => { navigator.clipboard?.writeText(bkey); toast('Schlüssel kopiert'); }}>Kopieren</button><button className="btn sm" onClick={() => setBkey('')}>Ausblenden</button></div>
          <p className="small dim m0">Nur einmal sichtbar. Nicht in einen Chat schicken, nur in das Formular von Claude einfügen.</p>
        </div> : <button className="btn sm mt" disabled={!sess} onClick={async () => { if (!confirm('Neuen Schlüssel erzeugen? Der alte funktioniert dann nicht mehr.')) return; try { setBkey(await briefKey()); } catch (e) { toast((e as Error).message); } }}>Schlüssel erzeugen</button>}
      </Card>

      <Card title="Jarvis" className="mt16">
        <Field label="Modus"><select value={s.jarvisMode || 'lokal'} onChange={e => patchSettings({ jarvisMode: e.target.value as 'lokal' })}><option value="lokal">Kostenlos – läuft auf dem Gerät, ohne KI</option><option value="claude">KI (Claude) – braucht Konto und kostenpflichtigen API-Schlüssel</option></select></Field>
        {(s.jarvisMode || 'lokal') === 'claude' && <Field label="Gründlichkeit"><select value={s.jarvisEffort || 'medium'} onChange={e => patchSettings({ jarvisEffort: e.target.value as 'low' })}><option value="low">Schnell (kurze Antworten, günstig)</option><option value="medium">Normal</option><option value="high">Gründlich (langsamer)</option></select></Field>}
        <label className="row nowrap mt"><input type="checkbox" checked={!!s.voiceOut} onChange={e => patchSettings({ voiceOut: e.target.checked })} /> Antworten vorlesen – nur wenn ich per Mikrofon frage</label>
        <p className="small dim">Jarvis hört nie von selbst zu und startet nicht automatisch. Das Mikrofon geht nur an, wenn du auf den Knopf tippst.</p>
      </Card>
    </div>

    <div className="s6">
      <Card title="Untere Leiste (Handy)">
        <p className="small mut m0 mb">Wähle bis zu 4 Bereiche. Alle anderen findest du unter „Mehr“.</p>
        <div className="chips">{VIEWS.filter(v => v.id !== 'system').map(v => { const on = tabs.includes(v.id);
          return <button key={v.id} className={cls('chip', on && 'on')} onClick={() => { const n = on ? tabs.filter(x => x !== v.id) : [...tabs, v.id].slice(-4); if (n.length) patchSettings({ tabs: n }); }}><Icon n={v.icon} s={14} /> {v.t}</button>; })}</div>
      </Card>

      <Card title="Profil" className="mt16">
        <form className="stack" onSubmit={e => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; patchSettings({ profile: { ...s.profile, name: v.name, ort: v.ort, schule: v.schule, lat: Number(v.lat) || undefined, lon: Number(v.lon) || undefined }, untisUrl: v.untis, schulmailUrl: v.mail }); toast('Gespeichert'); }}>
          <div className="two"><Field label="Name"><input name="name" defaultValue={s.profile?.name} /></Field><Field label="Ort"><input name="ort" defaultValue={s.profile?.ort} /></Field></div>
          <Field label="Schule"><input name="schule" defaultValue={s.profile?.schule} /></Field>
          <div className="two"><Field label="Breitengrad (Wetter)"><input name="lat" defaultValue={s.profile?.lat} inputMode="decimal" /></Field><Field label="Längengrad"><input name="lon" defaultValue={s.profile?.lon} inputMode="decimal" /></Field></div>
          <div className="two"><Field label="WebUntis-Link"><input name="untis" defaultValue={s.untisUrl} placeholder="https://…" /></Field><Field label="Schul-Mail-Link"><input name="mail" defaultValue={s.schulmailUrl} placeholder="https://…" /></Field></div>
          <button className="btn sm pri">Speichern</button>
        </form>
      </Card>

      <Card title="Eigene Links (Schnellstart)" className="mt16">
        {(s.links || []).map((l, i) => <div key={i} className="li"><div className="t">{l.t}<small className="ell">{l.u}</small></div><button className="ib xs" onClick={() => patchSettings({ links: (s.links || []).filter((_, j) => j !== i) })} aria-label="Entfernen"><Icon n="x" s={14} /></button></div>)}
        <form className="row nowrap mt" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const t = (f.elements.namedItem('t') as HTMLInputElement).value.trim(), u = (f.elements.namedItem('u') as HTMLInputElement).value.trim(); if (!t || !/^https:\/\//.test(u)) { toast('Name und https://-Link eintragen'); return; } patchSettings({ links: [...(s.links || []), { t, u }] }); f.reset(); }}>
          <input name="t" placeholder="Name" /><input name="u" placeholder="https://…" /><button className="btn sm">+</button>
        </form>
      </Card>

      <Card title="Daten" className="mt16">
        <div className="row">
          <button className="btn sm" onClick={async () => { const all = (await db.items.toArray()).filter(x => !x.del); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'nexus', v: 2, at: new Date().toISOString(), items: all }, null, 1)], { type: 'application/json' })); a.download = 'Nexus-Sicherung-' + today() + '.json'; a.click(); }}><Icon n="dl" s={15} /> Sicherung herunterladen</button>
          <label className="btn sm"><Icon n="up" s={15} /> Sicherung / Umzug importieren<input type="file" accept="application/json,.json" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; try { const n = await importBackup(JSON.parse(await f.text())); toast(n + ' Einträge übernommen'); } catch (er) { toast('Import fehlgeschlagen: ' + (er as Error).message); } e.target.value = ''; }} /></label>
        </div>
        <p className="small dim">{d.all.length} Einträge · {d.note.length} Notizen · Version {__APP_VERSION__}</p>
      </Card>
    </div>
  </div>;
}

/** Sicherung oder Umzugsdatei einspielen: vorhandene Einträge werden nur überschrieben, wenn die Datei neuer ist */
export async function importBackup(j: { items?: Item[] }) {
  if (!Array.isArray(j.items)) throw new Error('Keine Nexus-Datei');
  const items = j.items.filter(x => x && typeof x.id === 'string' && typeof x.k === 'string');
  const out: Item[] = [];
  let n = 0;
  for (const x of items) {
    if (x.k === 'settings') { const miss = missingSettings(await getSettings(), x as Settings); if (Object.keys(miss).length) { await patchSettings(miss); n++; } continue; }
    const cur = await db.items.get(x.id); if (!cur || cur.del || (x.upd || 0) >= (cur.upd || 0)) out.push(x);
  }
  await putMany(out);
  return out.length + n;
}

function SupaSetup() {
  return <form className="stack" onSubmit={e => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; if (!/^https:\/\/.+\.supabase\.co$/.test(v.url.trim().replace(/\/$/, ''))) { toast('Die Projekt-URL sieht so aus: https://xxxx.supabase.co'); return; } setSupaConfig(v.url, v.key); }}>
    <p className="small mut m0">Einmalig: Supabase-Projekt verbinden (Projekt-URL und „anon“/„publishable“ Key aus Supabase → Project Settings → API). Beides ist nicht geheim.</p>
    <Field label="Projekt-URL"><input name="url" placeholder="https://xxxx.supabase.co" required /></Field>
    <Field label="Anon / Publishable Key"><input name="key" required autoComplete="off" /></Field>
    <button className="btn sm pri">Verbinden</button>
  </form>;
}

function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);
  return <form className="stack" onSubmit={async e => {
    e.preventDefault(); setBusy(true);
    const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const c = supa()!;
    const r = mode === 'in' ? await c.auth.signInWithPassword({ email: v.email, password: v.pw }) : await c.auth.signUp({ email: v.email, password: v.pw });
    setBusy(false);
    if (r.error) { const m = r.error.message; toast(m === 'Invalid login credentials' ? 'E-Mail oder Passwort falsch' : /not confirmed/i.test(m) ? 'Bitte zuerst den Link in der Bestätigungs-Mail antippen' : /already registered/i.test(m) ? 'Für diese E-Mail gibt es schon ein Konto – melde dich an' : /rate limit/i.test(m) ? 'Zu viele Versuche – bitte in ein paar Minuten nochmal' : /at least/i.test(m) ? 'Das Passwort braucht mindestens 10 Zeichen' : /signups? not allowed|disabled/i.test(m) ? 'Neue Konten sind gesperrt' : m); }
    else if (mode === 'up' && !r.data.session) toast('Fast fertig: Bestätige die E-Mail, dann hier anmelden.');
    else toast('Angemeldet');
  }}>
    <Field label="E-Mail"><input type="email" name="email" required autoComplete="email" /></Field>
    <Field label="Passwort"><input type="password" name="pw" required minLength={10} placeholder="mindestens 10 Zeichen" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></Field>
    <div className="row"><button className="btn sm pri" disabled={busy}>{mode === 'in' ? 'Anmelden' : 'Konto erstellen'}</button><button type="button" className="btn sm" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Noch kein Konto?' : 'Ich habe schon ein Konto'}</button></div>
    <p className="small dim m0">Das erste Konto wird Besitzer der App. Nur der Besitzer kann den KI-Jarvis benutzen – der kostenlose Jarvis geht auch ohne Konto.</p>
  </form>;
}
