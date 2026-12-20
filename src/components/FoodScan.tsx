// Barcode-Scanner (Kamera, Foto oder Nummer eintippen), Produktfenster mit Mengenwahl und eigene Produkte anlegen.
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Modal, Icon, Field, toast } from './ui';
import { validEan, plausible, pName, type PInfo } from '../lib/products';
import { cls } from '../lib/util';

/* ---------------- Scanner ---------------- */
type Detector = { detect: (src: CanvasImageSource | Blob | ImageData) => Promise<{ rawValue: string; format: string }[]> };
let detP: Promise<Detector> | null = null;
/** zxing (WebAssembly) – läuft auf iPhone, iPad, Android und PC gleich; die .wasm-Datei liegt in der App selbst */
function getDetector(): Promise<Detector> {
  return detP ??= Promise.all([import('barcode-detector/ponyfill'), import('zxing-wasm/reader/zxing_reader.wasm?url')]).then(([m, w]) => {
    m.prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => path.endsWith('.wasm') ? w.default : prefix + path }, fireImmediately: true });
    return new m.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] }) as unknown as Detector;
  });
}
/** UPC-A (12 Stellen) als EAN-13 schreiben, damit es zur Datenbank passt */
const norm = (c: string) => (c.length === 12 ? '0' + c : c);

export function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState<null | boolean>(null);
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState(false);
  const stream = useRef<MediaStream | null>(null);
  const done = useRef(false);
  const finish = (code: string) => { if (done.current) return; done.current = true; navigator.vibrate?.(60); stop(); onCode(norm(code)); };
  const stop = () => { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; };

  useEffect(() => {
    let alive = true, timer = 0;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    let last = '', lastAt = 0;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setErr('Dieses Gerät erlaubt hier keinen Kamerazugriff. Nimm ein Foto oder tippe die Nummer ein.'); return; }
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (!alive) { s.getTracks().forEach(t => t.stop()); return; }
        stream.current = s;
        const v = video.current!; v.srcObject = s; await v.play().catch(() => null);
        const track = s.getVideoTracks()[0];
        const caps = (track.getCapabilities?.() || {}) as MediaTrackCapabilities & { torch?: boolean; focusMode?: string[] };
        if (caps.torch) setTorch(false);
        if (caps.focusMode?.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => null);
        setReady(true);
      } catch (e) {
        const n = (e as DOMException).name;
        setErr(n === 'NotAllowedError' ? 'Kein Kamerazugriff erlaubt. Erlaube die Kamera für Nexus in den Einstellungen (iPhone: Einstellungen → Safari → Kamera) – oder nimm unten ein Foto bzw. tippe die Nummer ein.' : n === 'NotFoundError' ? 'Keine Kamera gefunden. Nimm ein Foto oder tippe die Nummer ein.' : 'Kamera konnte nicht gestartet werden (' + n + ').');
        return;
      }
      const det = await getDetector().catch(() => null);
      if (!det) { setErr('Der Scanner konnte nicht geladen werden. Tippe die Nummer ein.'); return; }
      const tick = async () => {
        if (!alive || done.current) return;
        const v = video.current;
        if (v && v.readyState >= 2 && v.videoWidth) {
          // Mittleren Bereich (Zielrahmen) scharf auswerten – schneller und genauer als das ganze Bild
          const w = v.videoWidth, h = v.videoHeight, cw = Math.round(w * 0.86), ch = Math.round(h * 0.5);
          const scale = Math.min(1, 1280 / cw);
          canvas.width = Math.round(cw * scale); canvas.height = Math.round(ch * scale);
          ctx.drawImage(v, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height);
          try {
            const r = (await det.detect(canvas)).map(x => x.rawValue).find(c => validEan(norm(c)));
            if (r) {
              // Erst übernehmen, wenn derselbe Code zweimal kurz hintereinander gelesen wurde (keine Lesefehler)
              const now = Date.now();
              if (r === last && now - lastAt < 1500) { finish(r); return; }
              last = r; lastAt = now;
            }
          } catch { /* einzelnes Bild nicht lesbar */ }
        }
        timer = window.setTimeout(tick, 90);
      };
      tick();
    })();
    return () => { alive = false; clearTimeout(timer); stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleTorch = async () => {
    const t = stream.current?.getVideoTracks()[0]; if (!t) return;
    const on = !torch; await t.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => null); setTorch(on);
  };
  const fromPhoto = async (f?: File) => {
    if (!f) return; setBusy(true);
    try {
      const det = await getDetector();
      const r = (await det.detect(f)).map(x => x.rawValue).find(c => validEan(norm(c)));
      if (r) finish(r); else toast('Auf dem Foto wurde kein Barcode erkannt – näher ran und scharf stellen');
    } catch { toast('Foto konnte nicht gelesen werden'); }
    setBusy(false);
  };
  const submit = () => { const c = manual.replace(/\D/g, ''); if (!validEan(norm(c))) { toast('Die Nummer stimmt nicht – bitte alle Ziffern unter dem Strichcode eintippen'); return; } finish(c); };

  return <Modal title="Barcode scannen" onClose={() => { stop(); onClose(); }} wide>
    <div className="scan">
      {!err && <div className="scan-cam">
        <video ref={video} playsInline muted autoPlay />
        <div className="scan-frame"><i /></div>
        {!ready && <div className="scan-msg">Kamera startet …</div>}
        {torch != null && <button className={cls('ib scan-torch', torch && 'on')} onClick={toggleTorch} aria-label="Licht"><Icon n="bolt" /></button>}
      </div>}
      {err && <p className="scan-err">{err}</p>}
      <p className="small dim m0 mt8">{err ? '' : 'Halte den Strichcode waagerecht in den Rahmen, etwa 10–20 cm entfernt. Erkennung läuft automatisch.'}</p>
      <div className="row mt nowrap">
        <input inputMode="numeric" value={manual} onChange={e => setManual(e.target.value)} onKeyDown={e => e.key === 'Enter' && submit()} placeholder="oder Nummer eintippen, z. B. 4008400240329" aria-label="Barcode-Nummer" />
        <button className="btn" onClick={submit}>OK</button>
      </div>
      <label className="btn sm mt8 scan-photo"><Icon n="up" s={14} /> {busy ? 'Lese Foto …' : 'Foto vom Barcode verwenden'}<input type="file" accept="image/*" capture="environment" hidden onChange={e => fromPhoto(e.target.files?.[0])} /></label>
    </div>
  </Modal>;
}

/* ---------------- Produkt: Menge wählen ---------------- */
export function ProductSheet({ p, onAdd, onClose, onEdit }: { p: PInfo; onAdd: (g: number) => void; onClose: () => void; onEdit: () => void }) {
  const u = p.ml ? 'ml' : 'g';
  const [g, setG] = useState<number>(p.srv || (p.pkg && p.pkg <= 60 ? p.pkg : 100));
  const k = g / 100, v = p.per100;
  const ok = plausible(v);
  const chips: [string, number][] = [];
  if (p.srv) chips.push([`1 Portion (${p.srv} ${u})`, p.srv]);
  if (p.srv && p.pkg && p.pkg / p.srv >= 1.9 && p.pkg / p.srv <= 30) chips.push([`2 Portionen`, p.srv * 2]);
  if (p.pkg && p.pkg !== p.srv && p.pkg <= 3000) { chips.push([`ganze Packung (${p.pkg} ${u})`, p.pkg]); if (p.pkg >= 100) chips.push([`½ Packung`, Math.round(p.pkg / 2)]); }
  for (const x of [30, 50, 100, 150, 200, 250, 330, 500]) if (!chips.some(c => c[1] === x) && chips.length < 8) chips.push([`${x} ${u}`, x]);
  return <Modal title={pName(p)} onClose={onClose}>
    <div className="psheet">
      <div className="row nowrap">
        {p.img && <img src={p.img} alt="" className="psheet-img" />}
        <div className="fl1 small mut">{(p.qty || p.pkg) && <>Packung: {p.qty || `${p.pkg} ${u}`}<br /></>}Barcode {p.code}{p.src === 'eigen' ? ' · von dir eingetragen' : ' · Open Food Facts'}</div>
      </div>
      <table className="tbl psheet-t mt">
        <thead><tr><th /><th>pro 100 {u}</th><th>deine Menge</th></tr></thead>
        <tbody>
          <tr><td>Kalorien</td><td>{v.kcal} kcal</td><td><b>{Math.round(v.kcal * k)} kcal</b></td></tr>
          <tr><td>Eiweiß</td><td>{v.p} g</td><td><b>{fmt(v.p * k)} g</b></td></tr>
          <tr><td>Kohlenhydrate</td><td>{v.c} g</td><td>{fmt(v.c * k)} g</td></tr>
          {v.sug != null && <tr className="dim"><td>davon Zucker</td><td>{v.sug} g</td><td>{fmt(v.sug * k)} g</td></tr>}
          <tr><td>Fett</td><td>{v.f} g</td><td>{fmt(v.f * k)} g</td></tr>
          {!!v.fib && <tr><td>Ballaststoffe</td><td>{v.fib} g</td><td>{fmt(v.fib * k)} g</td></tr>}
          {v.salt != null && <tr className="dim"><td>Salz</td><td>{v.salt} g</td><td>{fmt(v.salt * k)} g</td></tr>}
        </tbody>
      </table>
      {!ok && <p className="small gold">Die Kalorien passen nicht ganz zu Eiweiß, Kohlenhydraten und Fett – vermutlich ein Tippfehler in der Datenbank. Vergleich kurz mit der Packung und korrigiere bei Bedarf.</p>}
      <h4 className="sub">Wie viel hast du gegessen?</h4>
      <div className="chips">{chips.map(([l, x]) => <button key={l} className={cls('chip', g === x && 'on')} onClick={() => setG(x)}>{l}</button>)}</div>
      <div className="row nowrap mt">
        <label className="nut-g psheet-g"><input type="number" inputMode="decimal" min={0} value={g || ''} onChange={e => setG(Math.max(0, +e.target.value.replace(',', '.') || 0))} aria-label="Menge" /><span>{u}</span></label>
        {p.srv ? <span className="small dim">= {fmt(g / p.srv)} Portion{g / p.srv === 1 ? '' : 'en'}</span> : null}
        <span className="sp1" />
        <button className="btn sm" onClick={onEdit}><Icon n="edit" s={14} /> Werte korrigieren</button>
      </div>
      <div className="row end mt16"><button className="btn pri" disabled={!g} onClick={() => onAdd(g)}><Icon n="plus" s={16} /> {Math.round(v.kcal * k)} kcal hinzufügen</button></div>
      {p.src === 'off' && <p className="xs dim m0 mt8">Daten: Open Food Facts (ODbL) – von Nutzern erfasste Packungsangaben.</p>}
    </div>
  </Modal>;
}
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('de-DE');

/* ---------------- Eigenes Produkt / Werte korrigieren ---------------- */
export function ProductForm({ init, onSave, onClose }: { init: Partial<PInfo> & { code: string }; onSave: (p: PInfo) => void; onClose: () => void }) {
  const [v, setV] = useState({ n: init.n || '', b: init.b || '', kcal: init.per100?.kcal ?? '', p: init.per100?.p ?? '', c: init.per100?.c ?? '', f: init.per100?.f ?? '', fib: init.per100?.fib ?? '', sug: init.per100?.sug ?? '', srv: init.srv ?? '', pkg: init.pkg ?? '', ml: !!init.ml });
  const set = (k: keyof typeof v) => (e: ChangeEvent<HTMLInputElement>) => setV(o => ({ ...o, [k]: e.target.value }));
  const n = (x: string | number) => { const r = parseFloat(String(x).replace(',', '.')); return isFinite(r) && r >= 0 ? r : undefined; };
  const save = () => {
    const kcal = n(v.kcal), p = n(v.p), c = n(v.c), f = n(v.f);
    if (!v.n.trim() || kcal == null || p == null || c == null || f == null) { toast('Bitte Name, Kalorien, Eiweiß, Kohlenhydrate und Fett (pro 100 g) eintragen'); return; }
    onSave({ code: init.code, n: v.n.trim(), b: v.b.trim() || undefined, qty: init.qty, img: init.img, ml: v.ml, pkg: n(v.pkg), srv: n(v.srv), per100: { kcal: Math.round(kcal), p, c, f, fib: n(v.fib), sug: n(v.sug) }, src: 'eigen' });
  };
  const u = v.ml ? 'ml' : 'g';
  return <Modal title={init.n ? 'Werte korrigieren' : 'Neues Produkt'} onClose={onClose}>
    <p className="small mut m0">{init.n ? 'Übernimm die Werte von der Packung („Nährwerte pro 100 g“).' : `Dieses Produkt (${init.code}) ist noch in keiner Datenbank. Trag die Werte einmal von der Packung ab – danach kennt Nexus es dauerhaft.`}</p>
    <div className="stack mt">
      <div className="two"><Field label="Name"><input value={v.n} onChange={set('n')} placeholder="z. B. Kinder Überraschung" /></Field><Field label="Marke"><input value={v.b} onChange={set('b')} placeholder="z. B. Ferrero" /></Field></div>
      <label className="row small mut"><input type="checkbox" checked={v.ml} onChange={e => setV(o => ({ ...o, ml: e.target.checked }))} /> Getränk (Angaben pro 100 ml)</label>
      <div className="three">
        <Field label={`Kalorien / 100 ${u}`}><input inputMode="decimal" value={v.kcal} onChange={set('kcal')} /></Field>
        <Field label="Eiweiß (g)"><input inputMode="decimal" value={v.p} onChange={set('p')} /></Field>
        <Field label="Kohlenhydrate (g)"><input inputMode="decimal" value={v.c} onChange={set('c')} /></Field>
        <Field label="Fett (g)"><input inputMode="decimal" value={v.f} onChange={set('f')} /></Field>
        <Field label="Zucker (g)"><input inputMode="decimal" value={v.sug} onChange={set('sug')} /></Field>
        <Field label="Ballaststoffe (g)"><input inputMode="decimal" value={v.fib} onChange={set('fib')} /></Field>
      </div>
      <div className="two"><Field label={`Portion (${u}), optional`}><input inputMode="decimal" value={v.srv} onChange={set('srv')} placeholder="z. B. 20" /></Field><Field label={`Packung (${u}), optional`}><input inputMode="decimal" value={v.pkg} onChange={set('pkg')} /></Field></div>
      <div className="row end"><button className="btn pri" onClick={save}><Icon n="check" s={16} /> Speichern</button></div>
    </div>
  </Modal>;
}
