// Vault-Index: Links, Rückverweise, Tags, Überschriften, Volltextsuche
import MiniSearch from 'minisearch';
import type { Note } from '../lib/types';
import { frontmatter, parseLink } from './markdown';

export interface NoteInfo {
  note: Note; key: string; path: string;
  links: string[]; tags: string[]; headings: { level: number; text: string; line: number }[];
  props: Record<string, string | string[]>; words: number; tasks: { open: number; done: number };
}
export interface VaultIndex {
  notes: NoteInfo[];
  byKey: Map<string, NoteInfo>;
  backlinks: Map<string, NoteInfo[]>;
  tags: Map<string, NoteInfo[]>;
  unresolved: Map<string, NoteInfo[]>;
  folders: string[];
  search: MiniSearch;
  resolve: (title: string) => NoteInfo | undefined;
}
export const keyOf = (t: string) => t.trim().toLowerCase();
const stripCode = (s: string) => s.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');

export function analyze(n: Note): NoteInfo {
  const fm = frontmatter(n.body || '');
  const body = stripCode(fm.body);
  const links = [...body.matchAll(/!?\[\[([^\]\n]+)\]\]/g)].map(m => parseLink(m[1]).title).filter(Boolean);
  const tagSet = new Set<string>();
  for (const m of body.matchAll(/(?:^|[\s(])#([\p{L}\p{N}_\-/]*[\p{L}_\-/][\p{L}\p{N}_\-/]*)/gu)) tagSet.add(m[1].toLowerCase());
  const pt = fm.props.tags ?? fm.props.tag;
  (Array.isArray(pt) ? pt : pt ? String(pt).split(/[,\s]+/) : []).forEach(t => t && tagSet.add(t.replace(/^#/, '').toLowerCase()));
  const headings: NoteInfo['headings'] = [];
  let inCode = false;
  fm.body.split('\n').forEach((l, i) => {
    if (/^```/.test(l)) inCode = !inCode;
    const m = !inCode && /^(#{1,6})\s+(.+)$/.exec(l);
    if (m) headings.push({ level: m[1].length, text: m[2].trim(), line: i + fm.lines });
  });
  const open = (body.match(/^\s*[-*] \[ \]/gm) || []).length, done = (body.match(/^\s*[-*] \[[xX]\]/gm) || []).length;
  return {
    note: n, key: keyOf(n.title), path: (n.folder ? n.folder + '/' : '') + n.title,
    links, tags: [...tagSet], headings, props: fm.props,
    words: (fm.body.match(/[\p{L}\p{N}]+/gu) || []).length, tasks: { open, done },
  };
}

export function buildIndex(notes: Note[]): VaultIndex {
  const infos = notes.map(analyze);
  const byKey = new Map<string, NoteInfo>();
  for (const i of infos) {
    byKey.set(i.key, i);
    const al = i.props.aliases ?? i.props.alias;
    (Array.isArray(al) ? al : al ? [al] : []).forEach(a => { if (!byKey.has(keyOf(a))) byKey.set(keyOf(a), i); });
  }
  const resolve = (t: string) => byKey.get(keyOf(t)) || byKey.get(keyOf(t.split('/').pop() || ''));
  const backlinks = new Map<string, NoteInfo[]>(), tags = new Map<string, NoteInfo[]>(), unresolved = new Map<string, NoteInfo[]>();
  const push = <T,>(m: Map<string, T[]>, k: string, v: T) => { const a = m.get(k); if (a) { if (!a.includes(v)) a.push(v); } else m.set(k, [v]); };
  for (const i of infos) {
    for (const l of i.links) {
      const tgt = resolve(l);
      if (tgt) { if (tgt !== i) push(backlinks, tgt.note.id, i); } else push(unresolved, l, i);
    }
    for (const t of i.tags) {
      push(tags, t, i);
      const parts = t.split('/');
      for (let p = 1; p < parts.length; p++) push(tags, parts.slice(0, p).join('/'), i);
    }
  }
  const folders = [...new Set(infos.flatMap(i => { const f = i.note.folder || ''; const parts = f.split('/').filter(Boolean); return parts.map((_, k) => parts.slice(0, k + 1).join('/')); }))].sort((a, b) => a.localeCompare(b, 'de'));
  const search = new MiniSearch<{ id: string; title: string; body: string; tags: string; folder: string }>({
    fields: ['title', 'body', 'tags', 'folder'], storeFields: ['title'],
    searchOptions: { boost: { title: 3, tags: 2 }, prefix: true, fuzzy: 0.15, combineWith: 'AND' },
    processTerm: t => t.toLowerCase().normalize('NFC'),
  });
  search.addAll(infos.map(i => ({ id: i.note.id, title: i.note.title, body: i.note.body || '', tags: i.tags.join(' '), folder: i.note.folder || '' })));
  return { notes: infos, byKey, backlinks, tags, unresolved, folders, search, resolve };
}

/** Erwähnungen ohne Link ("unverlinkte Erwähnungen") */
export function unlinkedMentions(idx: VaultIndex, info: NoteInfo) {
  const t = info.note.title;
  if (t.length < 3) return [];
  const re = new RegExp('(^|[^\\p{L}\\[])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\]])', 'iu');
  return idx.notes.filter(o => o !== info && !o.links.some(l => keyOf(l) === info.key) && re.test(o.note.body || ''));
}

/** Beim Umbenennen alle [[Links]] in anderen Notizen anpassen */
export function renameLinks(body: string, oldTitle: string, newTitle: string) {
  const re = new RegExp('(!?)\\[\\[' + oldTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '((?:#[^\\]|]*)?(?:\\|[^\\]]*)?)\\]\\]', 'gi');
  return body.replace(re, (_m, bang, rest) => bang + '[[' + newTitle + rest + ']]');
}

/** Ausschnitt rund um den Suchbegriff */
export function snippet(body: string, terms: string[], len = 140) {
  const lower = body.toLowerCase();
  let pos = -1;
  for (const t of terms) { pos = lower.indexOf(t.toLowerCase()); if (pos >= 0) break; }
  if (pos < 0) return body.slice(0, len);
  const s = Math.max(0, pos - 50);
  return (s > 0 ? '…' : '') + body.slice(s, s + len).replace(/\n+/g, ' ') + (s + len < body.length ? '…' : '');
}

/** Vorlagen-Variablen wie in Obsidian */
export function applyTemplate(tpl: string, title: string) {
  const n = new Date(), p = (x: number) => String(x).padStart(2, '0');
  const date = n.getFullYear() + '-' + p(n.getMonth() + 1) + '-' + p(n.getDate());
  return tpl.replace(/\{\{\s*(date|time|title|datum|uhrzeit)(?::([^}]+))?\s*\}\}/gi, (_m, k: string, f?: string) => {
    k = k.toLowerCase();
    if (k === 'title') return title;
    if (k === 'time' || k === 'uhrzeit') return p(n.getHours()) + ':' + p(n.getMinutes());
    if (f) return f.replace('YYYY', String(n.getFullYear())).replace('MM', p(n.getMonth() + 1)).replace('DD', p(n.getDate()));
    return k === 'datum' ? p(n.getDate()) + '.' + p(n.getMonth() + 1) + '.' + n.getFullYear() : date;
  });
}
