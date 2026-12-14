// Markdown-Editor (CodeMirror 6) mit [[Link]]- und #Tag-Vervollständigung, Strg/Cmd-Klick öffnet Links
import { useEffect, useRef } from 'react';
import { EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap, Decoration, MatchDecorator, ViewPlugin, type DecorationSet, type ViewUpdate, placeholder, drawSelection, highlightActiveLine } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { syntaxHighlighting, HighlightStyle, bracketMatching } from '@codemirror/language';
import { autocompletion, closeBrackets, closeBracketsKeymap, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { tags as t } from '@lezer/highlight';

export interface EditorApi { view: EditorView | null }
interface Props {
  value: string; docId: string;
  onChange: (v: string) => void;
  titles: () => string[]; tagList: () => string[]; headingsOf: (title: string) => string[];
  onOpenLink: (title: string) => void;
  api?: React.MutableRefObject<EditorApi>;
  jumpLine?: number | null;
}

const hl = HighlightStyle.define([
  { tag: t.heading1, fontSize: '1.6em', fontWeight: '700', color: 'var(--ink)' },
  { tag: t.heading2, fontSize: '1.35em', fontWeight: '700', color: 'var(--ink)' },
  { tag: t.heading3, fontSize: '1.15em', fontWeight: '700', color: 'var(--ink)' },
  { tag: [t.heading4, t.heading5, t.heading6], fontWeight: '700' },
  { tag: t.strong, fontWeight: '700', color: 'var(--ink)' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through', opacity: '.6' },
  { tag: t.link, color: 'var(--acc2)' }, { tag: t.url, color: 'var(--mut)' },
  { tag: t.monospace, fontFamily: 'var(--mono)', color: '#f0a58a' },
  { tag: t.quote, color: 'var(--mut)', fontStyle: 'italic' },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: 'var(--dim)' },
  { tag: t.list, color: 'var(--acc)' },
  { tag: t.keyword, color: '#ff7b72' }, { tag: t.string, color: '#a5d6ff' }, { tag: t.comment, color: 'var(--dim)' },
  { tag: [t.number, t.bool], color: '#79c0ff' }, { tag: t.function(t.variableName), color: '#d2a8ff' },
]);

const theme = EditorView.theme({
  '&': { color: 'var(--ink2)', backgroundColor: 'transparent', fontSize: '16px', height: '100%' },
  '.cm-content': { fontFamily: 'var(--sans)', lineHeight: '1.7', padding: '18px 4px 40vh', caretColor: 'var(--acc)', maxWidth: '820px', margin: '0 auto' },
  '.cm-scroller': { overflow: 'auto' },
  '&.cm-focused': { outline: 'none' },
  '.cm-cursor': { borderLeftColor: 'var(--acc)', borderLeftWidth: '2px' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': { backgroundColor: 'rgba(225,6,0,.28) !important' },
  '.cm-activeLine': { backgroundColor: 'rgba(255,255,255,.025)' },
  '.cm-tooltip': { background: 'var(--bg3)', border: '1px solid var(--line)', borderRadius: '10px', overflow: 'hidden' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { background: 'var(--acc)', color: '#fff' },
  '.cm-completionDetail': { color: 'var(--dim)', marginLeft: '8px', fontStyle: 'normal' },
  '.cm-placeholder': { color: 'var(--dim)' },
}, { dark: true });

const wlDeco = new MatchDecorator({
  regexp: /!?\[\[[^\]\n]+\]\]|(?:^|(?<=\s))#[\p{L}\p{N}_\-/]*[\p{L}_\-/][\p{L}\p{N}_\-/]*/gu,
  decoration: m => Decoration.mark({ class: m[0].includes('[[') ? 'cm-wl' : 'cm-tagm' }),
});
const wlPlugin = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(v: EditorView) { this.decorations = wlDeco.createDeco(v); }
  update(u: ViewUpdate) { this.decorations = wlDeco.updateDeco(u, this.decorations); }
}, { decorations: v => v.decorations });

const wrap = (mark: string) => (v: EditorView) => {
  const tr = v.state.changeByRange(r => {
    const txt = v.state.sliceDoc(r.from, r.to);
    return { changes: { from: r.from, to: r.to, insert: mark + txt + mark }, range: { anchor: r.from + mark.length, head: r.to + mark.length } as never };
  });
  v.dispatch(tr); return true;
};

export default function Editor(p: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const props = useRef(p); props.current = p;

  useEffect(() => {
    const complete = (c: CompletionContext): CompletionResult | null => {
      const link = c.matchBefore(/\[\[[^\]\n]*$/);
      if (link) {
        const q = link.text.slice(2);
        const hash = q.indexOf('#');
        if (hash >= 0) {
          const title = q.slice(0, hash);
          return { from: link.from + 2 + hash + 1, options: props.current.headingsOf(title).map(h => ({ label: h, type: 'text', apply: h + ']]' })), validFor: /^[^\]#]*$/ };
        }
        return {
          from: link.from + 2,
          options: props.current.titles().map(tt => ({ label: tt, type: 'text', apply: tt + ']]', detail: 'Notiz' })),
          validFor: /^[^\]]*$/,
        };
      }
      const tag = c.matchBefore(/(?:^|\s)#[\p{L}\p{N}_\-/]*$/u);
      if (tag && (tag.text.trim().length > 1 || c.explicit)) {
        const from = tag.from + tag.text.indexOf('#') + 1;
        return { from, options: props.current.tagList().map(tg => ({ label: tg, type: 'keyword' })), validFor: /^[\p{L}\p{N}_\-/]*$/u };
      }
      return null;
    };
    const ext: Extension[] = [
      history(), drawSelection(), highlightActiveLine(), bracketMatching(), closeBrackets(), highlightSelectionMatches(),
      markdown({ base: markdownLanguage, codeLanguages: languages }),
      syntaxHighlighting(hl), theme, wlPlugin, EditorView.lineWrapping,
      placeholder('Schreib los … [[ für Links, # für Tags'),
      autocompletion({ override: [complete], icons: false }),
      keymap.of([
        { key: 'Mod-b', run: wrap('**') }, { key: 'Mod-i', run: wrap('*') }, { key: 'Mod-Shift-h', run: wrap('==') },
        { key: 'Mod-Enter', run: v => { // Checkbox umschalten
          const line = v.state.doc.lineAt(v.state.selection.main.head);
          const m = /^(\s*[-*] )\[( |x|X)\] /.exec(line.text);
          if (m) v.dispatch({ changes: { from: line.from + m[1].length + 1, to: line.from + m[1].length + 2, insert: m[2] === ' ' ? 'x' : ' ' } });
          else { const lm = /^(\s*)([-*] )?/.exec(line.text)!; v.dispatch({ changes: { from: line.from + lm[0].length, insert: (lm[2] ? '' : '- ') + '[ ] ' } }); }
          return true;
        } },
        ...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab,
      ]),
      EditorView.updateListener.of(u => { if (u.docChanged) props.current.onChange(u.state.doc.toString()); }),
      EditorView.domEventHandlers({
        mousedown: (e, v) => {
          if (!(e.metaKey || e.ctrlKey)) return false;
          const pos = v.posAtCoords({ x: e.clientX, y: e.clientY });
          if (pos == null) return false;
          const line = v.state.doc.lineAt(pos);
          for (const m of line.text.matchAll(/\[\[([^\]\n]+)\]\]/g)) {
            const s = line.from + m.index!, en = s + m[0].length;
            if (pos >= s && pos <= en) { e.preventDefault(); props.current.onOpenLink(m[1].split('|')[0].split('#')[0].trim()); return true; }
          }
          return false;
        },
      }),
    ];
    const v = new EditorView({ state: EditorState.create({ doc: p.value, extensions: ext }), parent: host.current! });
    view.current = v;
    if (p.api) p.api.current.view = v;
    return () => { v.destroy(); view.current = null; if (p.api) p.api.current.view = null; };
    // Editor nur beim Notizwechsel neu aufbauen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.docId]);

  // Externe Änderung (z. B. Sync von einem anderen Gerät) übernehmen, wenn nicht gerade getippt wird
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const cur = v.state.doc.toString();
    if (cur !== p.value && !v.hasFocus) v.dispatch({ changes: { from: 0, to: cur.length, insert: p.value } });
  }, [p.value]);

  useEffect(() => {
    const v = view.current;
    if (!v || p.jumpLine == null) return;
    const line = v.state.doc.line(Math.min(v.state.doc.lines, Math.max(1, p.jumpLine + 1)));
    v.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 60 }) });
    v.focus();
  }, [p.jumpLine]);

  return <div className="cm-host" ref={host} />;
}
