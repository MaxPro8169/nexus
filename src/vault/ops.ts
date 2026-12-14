// Vault-Aktionen: anlegen, umbenennen (mit Link-Anpassung), Tagesnotiz, Vorlagen, Import/Export (Obsidian-kompatibel)
import { db, put, putMany, del, getSettings } from '../lib/db';
import type { Note } from '../lib/types';
import { uid, today, WD, pD, fmtD } from '../lib/util';
import { renameLinks, applyTemplate, keyOf } from './vaultIndex';

const allNotes = async () => (await db.items.where('k').equals('note').toArray()).filter(n => !n.del) as Note[];
export const cleanTitle = (t: string) => t.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Unbenannt';

export async function uniqueTitle(base: string) {
  const have = new Set((await allNotes()).map(n => keyOf(n.title)));
  let t = cleanTitle(base), i = 1;
  while (have.has(keyOf(t))) t = cleanTitle(base) + ' ' + ++i;
  return t;
}
export async function findByTitle(title: string) {
  const k = keyOf(title);
  return (await allNotes()).find(n => keyOf(n.title) === k);
}
export async function createNote(title: string, body = '', folder = ''): Promise<Note> {
  const n: Note = { id: uid('n'), k: 'note', title: await uniqueTitle(title), body, folder, ts: Date.now() };
  await put(n);
  return n;
}
/** Öffnet eine Notiz per Titel; legt sie an, wenn es sie noch nicht gibt (wie Klick auf einen roten Link in Obsidian). */
export async function ensureNote(title: string, folder = '') {
  return (await findByTitle(title)) || createNote(title, '', folder);
}
export async function renameNote(n: Note, newTitle: string) {
  newTitle = cleanTitle(newTitle);
  if (newTitle === n.title) return 0;
  const clash = await findByTitle(newTitle);
  if (clash && clash.id !== n.id) throw new Error('Es gibt schon eine Notiz mit diesem Namen');
  const others = (await allNotes()).filter(o => o.id !== n.id && o.body?.toLowerCase().includes('[[' + n.title.toLowerCase()));
  const changed = others.map(o => ({ ...o, body: renameLinks(o.body, n.title, newTitle) })).filter((o, i) => o.body !== others[i].body);
  if (changed.length) await putMany(changed);
  await put({ ...n, title: newTitle });
  return changed.length; // Anzahl angepasster Notizen
}
export const deleteNote = (n: Note) => del(n.id);

export async function dailyNote(day = today()) {
  const s = await getSettings();
  const folder = s.dailyFolder ?? 'Tagesnotizen';
  const ex = await findByTitle(day);
  if (ex) return ex;
  const tpl = (await allNotes()).find(n => keyOf(n.title) === 'vorlage tagesnotiz');
  const d = pD(day);
  const body = tpl ? applyTemplate(tpl.body, day) : `# ${WD[d.getDay()]}, ${fmtD(day)}\n\n## Plan\n- [ ] \n\n## Notizen\n\n\n## Rückblick\n- Was lief gut?\n- Was nehme ich mit?\n`;
  const n: Note = { id: uid('n'), k: 'note', title: day, body, folder, ts: Date.now() };
  await put(n);
  return n;
}
export async function templates() {
  const s = await getSettings();
  const folder = (s.templFolder ?? 'Vorlagen').toLowerCase();
  return (await allNotes()).filter(n => (n.folder || '').toLowerCase() === folder || n.title.toLowerCase().startsWith('vorlage '));
}

/* ---------- Import: Obsidian-Vault-Ordner oder einzelne .md-Dateien ---------- */
export async function importFiles(files: FileList | File[]) {
  const list = [...files].filter(f => /\.md$/i.test(f.name) && !/(^|\/)\.(obsidian|trash|git)\//.test((f as File & { webkitRelativePath?: string }).webkitRelativePath || ''));
  const existing = await allNotes();
  const byPath = new Map(existing.map(n => [((n.folder ? n.folder + '/' : '') + n.title).toLowerCase(), n]));
  const out: Note[] = [];
  for (const f of list) {
    const rel = ((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name).split('/');
    if (rel.length > 1 && (f as File & { webkitRelativePath?: string }).webkitRelativePath) rel.shift(); // Vault-Ordnername weg
    const title = cleanTitle(rel.pop()!.replace(/\.md$/i, ''));
    const folder = rel.join('/');
    const body = await f.text();
    const prev = byPath.get(((folder ? folder + '/' : '') + title).toLowerCase());
    out.push(prev ? { ...prev, body } : { id: uid('n'), k: 'note', title, folder, body, ts: f.lastModified || Date.now() });
  }
  if (out.length) await putMany(out);
  return out.length;
}

/* ---------- Export: ZIP (ohne Kompression), öffnet sich direkt als Obsidian-Vault ---------- */
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export async function exportZip() {
  const notes = await allNotes();
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let off = 0;
  const seen = new Set<string>();
  for (const n of notes) {
    let path = (n.folder ? n.folder + '/' : '') + cleanTitle(n.title) + '.md';
    while (seen.has(path.toLowerCase())) path = path.replace(/\.md$/, ' (2).md');
    seen.add(path.toLowerCase());
    const name = enc.encode(path), data = enc.encode(n.body || ''), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const csize = central.reduce((a, b) => a + b.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, notes.length, true); e.setUint16(10, notes.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  const blob = new Blob([...parts, ...central, new Uint8Array(e.buffer)] as BlobPart[], { type: 'application/zip' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'Nexus-Vault-' + today() + '.zip'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return notes.length;
}
