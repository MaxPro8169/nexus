// Leichte Hilfen ohne Abhängigkeiten (Links und Eigenschaften) – damit der App-Start nicht den ganzen Markdown-Renderer laden muss
export function parseLink(raw: string) {
  const [target0, alias] = raw.split('|');
  const [title, sub] = target0.split('#');
  return { title: title.trim(), sub: (sub || '').trim(), alias: (alias || '').trim() };
}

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
