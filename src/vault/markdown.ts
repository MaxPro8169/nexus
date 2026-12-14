// Markdown wie in Obsidian: [[Wikilinks]], ![[Einbettungen]], #tags, > [!callout], ==markiert==, - [ ] Aufgaben, $LaTeX$, ```mermaid
import MarkdownIt from 'markdown-it';
import type { StateInline, StateCore } from 'markdown-it';
import katex from 'katex';
import DOMPurify from 'dompurify';

export interface RenderCtx {
  exists: (title: string) => boolean;
  embed?: (title: string, depth: number) => string | null;
  depth?: number;
}
let ctx: RenderCtx = { exists: () => true };

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function parseLink(raw: string) {
  const [target0, alias] = raw.split('|');
  const [title, sub] = target0.split('#');
  return { title: title.trim(), sub: (sub || '').trim(), alias: (alias || '').trim() };
}

function wikilink(state: StateInline, silent: boolean) {
  const src = state.src, pos = state.pos;
  const embed = src.charCodeAt(pos) === 0x21; // !
  const start = embed ? pos + 1 : pos;
  if (src.charCodeAt(start) !== 0x5b || src.charCodeAt(start + 1) !== 0x5b) return false;
  const end = src.indexOf(']]', start + 2);
  if (end < 0) return false;
  const raw = src.slice(start + 2, end);
  if (!raw.trim() || raw.includes('\n')) return false;
  if (!silent) {
    const t = state.push(embed ? 'wikiembed' : 'wikilink', '', 0);
    t.content = raw;
  }
  state.pos = end + 2;
  return true;
}

function tag(state: StateInline, silent: boolean) {
  const src = state.src, pos = state.pos;
  if (src.charCodeAt(pos) !== 0x23) return false; // #
  const prev = pos > 0 ? src[pos - 1] : ' ';
  if (!/\s|\(|^$/.test(prev)) return false;
  const m = /^#([\p{L}\p{N}_\-/]*[\p{L}_\-/][\p{L}\p{N}_\-/]*)/u.exec(src.slice(pos));
  if (!m) return false;
  if (!silent) { const t = state.push('tag', '', 0); t.content = m[1]; }
  state.pos += m[0].length;
  return true;
}

function mark(state: StateInline, silent: boolean) {
  const src = state.src, pos = state.pos;
  if (src.charCodeAt(pos) !== 0x3d || src.charCodeAt(pos + 1) !== 0x3d) return false;
  const end = src.indexOf('==', pos + 2);
  if (end < 0 || end === pos + 2) return false;
  if (!silent) {
    state.push('mark_open', 'mark', 1);
    const old = state.posMax; state.pos = pos + 2; state.posMax = end;
    state.md.inline.tokenize(state);
    state.posMax = old;
    state.push('mark_close', 'mark', -1);
  }
  state.pos = end + 2;
  return true;
}

function mathInline(state: StateInline, silent: boolean) {
  const src = state.src, pos = state.pos;
  if (src.charCodeAt(pos) !== 0x24) return false; // $
  const dbl = src.charCodeAt(pos + 1) === 0x24;
  const open = dbl ? 2 : 1;
  if (!dbl && /\s/.test(src[pos + 1] || ' ')) return false;
  const close = src.indexOf(dbl ? '$$' : '$', pos + open);
  if (close < 0 || close === pos + open) return false;
  if (!dbl && /\s/.test(src[close - 1])) return false;
  if (!silent) { const t = state.push(dbl ? 'math_block_inline' : 'math_inline', '', 0); t.content = src.slice(pos + open, close); }
  state.pos = close + open;
  return true;
}

// Callouts: > [!note] Titel   und   Aufgaben: - [ ] / - [x]
function coreObsidian(state: StateCore) {
  const T = state.tokens;
  for (let i = 0; i < T.length; i++) {
    const t = T[i];
    if (t.type === 'blockquote_open') {
      const inl = T[i + 2];
      if (inl?.type === 'inline') {
        const m = /^\[!(\w+)\]([+-]?)\s*(.*)/.exec(inl.content);
        if (m) {
          const kind = m[1].toLowerCase();
          t.attrJoin('class', 'callout callout-' + kind);
          t.attrSet('data-callout', kind);
          const firstLine = inl.content.split('\n')[0];
          const restText = inl.content.slice(firstLine.length + 1);
          t.meta = { title: m[3] || kind.charAt(0).toUpperCase() + kind.slice(1), fold: m[2] };
          inl.content = restText;
          inl.children = [];
          state.md.inline.parse(restText, state.md, state.env, inl.children);
          if (!restText.trim()) { T[i + 1].hidden = true; T[i + 3].hidden = true; inl.children = []; }
        }
      }
    }
    if (t.type === 'inline' && T[i - 1]?.type === 'paragraph_open' && T[i - 2]?.type === 'list_item_open') {
      const m = /^\[([ xX])\]\s/.exec(t.content);
      if (m && t.children?.length && t.children[0].type === 'text') {
        const done = m[1] !== ' ';
        t.children[0].content = t.children[0].content.replace(/^\[([ xX])\]\s/, '');
        const box = new state.Token('task_box', '', 0);
        box.meta = { done, line: T[i - 1].map?.[0] ?? t.map?.[0] };
        t.children.unshift(box);
        T[i - 2].attrJoin('class', 'task' + (done ? ' done' : ''));
      }
    }
  }
}

export const md = new MarkdownIt({ html: false, linkify: true, typographer: true, breaks: true });
md.inline.ruler.before('link', 'wikilink', wikilink);
md.inline.ruler.before('emphasis', 'mark', mark);
md.inline.ruler.after('wikilink', 'tag', tag);
md.inline.ruler.after('escape', 'math', mathInline);
md.core.ruler.push('obsidian', coreObsidian);
// Mathe-Blöcke: $$ … $$ über mehrere Zeilen
md.block.ruler.before('fence', 'math_block', (state, startLine, endLine, silent) => {
  const s = state.bMarks[startLine] + state.tShift[startLine];
  if (state.src.slice(s, s + 2) !== '$$') return false;
  const first = state.src.slice(s + 2, state.eMarks[startLine]);
  if (first.trim().endsWith('$$')) {
    if (silent) return true;
    const t = state.push('math_block', 'div', 0); t.content = first.trim().slice(0, -2); t.map = [startLine, startLine + 1];
    state.line = startLine + 1; return true;
  }
  let line = startLine + 1; const buf = [first];
  for (; line < endLine; line++) {
    const ls = state.bMarks[line] + state.tShift[line], txt = state.src.slice(ls, state.eMarks[line]);
    if (txt.trim().endsWith('$$')) { buf.push(txt.trim().slice(0, -2)); break; }
    buf.push(txt);
  }
  if (line >= endLine) return false;
  if (silent) return true;
  const t = state.push('math_block', 'div', 0); t.content = buf.join('\n'); t.map = [startLine, line + 1];
  state.line = line + 1; return true;
});

const tex = (s: string, display: boolean) => { try { return katex.renderToString(s, { displayMode: display, throwOnError: false, output: 'html' }); } catch { return '<code>' + esc(s) + '</code>'; } };
md.renderer.rules.math_inline = (t, i) => tex(t[i].content, false);
md.renderer.rules.math_block_inline = (t, i) => tex(t[i].content, true);
md.renderer.rules.math_block = (t, i) => '<div class="math">' + tex(t[i].content, true) + '</div>';
md.renderer.rules.tag = (t, i) => '<a class="tag-link" data-tag="' + esc(t[i].content) + '" href="#">#' + esc(t[i].content) + '</a>';
md.renderer.rules.task_box = (t, i) => '<input type="checkbox" class="task-box" data-line="' + (t[i].meta?.line ?? '') + '"' + (t[i].meta?.done ? ' checked' : '') + '> ';
md.renderer.rules.wikilink = (t, i) => {
  const l = parseLink(t[i].content);
  const ok = ctx.exists(l.title);
  return '<a class="wl' + (ok ? '' : ' unresolved') + '" data-note="' + esc(l.title) + '" data-sub="' + esc(l.sub) + '" href="#">' + esc(l.alias || (l.sub ? l.title + ' › ' + l.sub : l.title)) + '</a>';
};
md.renderer.rules.wikiembed = (t, i) => {
  const l = parseLink(t[i].content);
  if (/^https:\/\/.+\.(png|jpe?g|gif|webp|svg)$/i.test(l.title)) return '<img src="' + esc(l.title) + '" alt="' + esc(l.alias) + '">';
  const depth = (ctx.depth || 0);
  const inner = depth < 2 && ctx.embed ? ctx.embed(l.title, depth + 1) : null;
  return '<div class="embed"><div class="embed-h"><a class="wl" data-note="' + esc(l.title) + '" href="#">' + esc(l.title) + '</a></div>' + (inner ?? '<p class="dim">Notiz nicht gefunden</p>') + '</div>';
};
const bqOpen = md.renderer.rules.blockquote_open || ((t, i, o, _e, s) => s.renderToken(t, i, o));
md.renderer.rules.blockquote_open = (t, i, o, e, s) => {
  const m = t[i].meta as { title: string; fold: string } | undefined;
  if (!m) return bqOpen(t, i, o, e, s);
  const kind = String(t[i].attrGet('data-callout') || 'note');
  if (m.fold) return '<details class="callout callout-' + esc(kind) + '"' + (m.fold === '+' ? ' open' : '') + '><summary class="callout-title">' + esc(m.title) + '</summary><div class="callout-body">';
  return '<div class="callout callout-' + esc(kind) + '"><div class="callout-title">' + esc(m.title) + '</div><div class="callout-body">';
};
md.renderer.rules.blockquote_close = (t, i, o, e, s) => {
  // passendes open-Token suchen
  let depth = 0;
  for (let j = i - 1; j >= 0; j--) {
    if (t[j].type === 'blockquote_close') depth++;
    else if (t[j].type === 'blockquote_open') {
      if (depth === 0) { const m = t[j].meta as { fold: string } | undefined; return m ? (m.fold ? '</div></details>' : '</div></div>') : s.renderToken(t, i, o); }
      depth--;
    }
  }
  void e; return s.renderToken(t, i, o);
};
const fence = md.renderer.rules.fence!;
md.renderer.rules.fence = (t, i, o, e, s) => {
  if (t[i].info.trim() === 'mermaid') return '<div class="mermaid-src" data-src="' + encodeURIComponent(t[i].content) + '"></div>';
  return fence(t, i, o, e, s);
};
const linkOpen = md.renderer.rules.link_open || ((t, i, o, _e, s) => s.renderToken(t, i, o));
md.renderer.rules.link_open = (t, i, o, e, s) => { t[i].attrSet('target', '_blank'); t[i].attrSet('rel', 'noopener'); return linkOpen(t, i, o, e, s); };

/** Frontmatter (--- yaml ---) abtrennen: einfache key: value / Listen */
export function frontmatter(src: string): { props: Record<string, string | string[]>; body: string; lines: number } {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(src);
  if (!m) return { props: {}, body: src, lines: 0 };
  const props: Record<string, string | string[]> = {};
  let key = '';
  for (const line of m[1].split('\n')) {
    const kv = /^([\w\-äöüÄÖÜß ]+):\s*(.*)$/.exec(line);
    if (kv) {
      key = kv[1].trim();
      const v = kv[2].trim();
      if (/^\[.*\]$/.test(v)) props[key] = v.slice(1, -1).split(',').map(x => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
      else props[key] = v.replace(/^["']|["']$/g, '');
    } else {
      const li = /^\s*-\s+(.*)$/.exec(line);
      if (li && key) { const cur = props[key]; props[key] = [...(Array.isArray(cur) ? cur : cur ? [cur] : []), li[1].trim().replace(/^["']|["']$/g, '')]; }
    }
  }
  return { props, body: src.slice(m[0].length), lines: m[0].split('\n').length - 1 };
}

export function render(src: string, c: RenderCtx): string {
  const prev = ctx; ctx = c;
  try {
    const html = md.render(src);
    return DOMPurify.sanitize(html, { ADD_ATTR: ['target', 'data-note', 'data-sub', 'data-tag', 'data-line', 'data-src', 'data-callout'], ADD_TAGS: ['details', 'summary'] });
  } finally { ctx = prev; }
}

let mermaidP: Promise<typeof import('mermaid').default> | null = null;
let mid = 0;
/** Mermaid-Diagramme nach dem Rendern zeichnen (wird nur geladen, wenn gebraucht) */
export async function drawMermaid(root: HTMLElement) {
  const els = root.querySelectorAll<HTMLElement>('.mermaid-src');
  if (!els.length) return;
  mermaidP ||= import('mermaid').then(m => { m.default.initialize({ startOnLoad: false, theme: 'dark', securityLevel: 'strict' }); return m.default; });
  const mm = await mermaidP;
  for (const el of els) {
    try { const { svg } = await mm.render('mmd' + ++mid, decodeURIComponent(el.dataset.src || '')); el.innerHTML = DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, ADD_TAGS: ['foreignObject'] }); el.className = 'mermaid'; }
    catch { el.innerHTML = '<pre class="dim">Mermaid-Fehler</pre>'; }
  }
}
