// Graph-Ansicht wie in Obsidian (global oder lokal um die offene Notiz)
import { useEffect, useRef } from 'react';
import type { VaultIndex } from './vaultIndex';

interface GNode { id: string; name: string; deg: number; ghost?: boolean; cur?: boolean; x?: number; y?: number }
interface Props { idx: VaultIndex; focusId?: string | null; depth?: number; onOpen: (id: string | null, title: string) => void; height?: number; showOrphans?: boolean; showGhosts?: boolean }

export default function Graph({ idx, focusId, depth = 0, onOpen, height = 420, showOrphans = true, showGhosts = false }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const openRef = useRef(onOpen); openRef.current = onOpen;

  useEffect(() => {
    let g: { _destructor: () => void; width: (n: number) => unknown } | null = null;
    let alive = true;
    const nodes = new Map<string, GNode>();
    const links: { source: string; target: string }[] = [];
    for (const i of idx.notes) nodes.set(i.note.id, { id: i.note.id, name: i.note.title, deg: 0, cur: i.note.id === focusId });
    for (const i of idx.notes) for (const l of i.links) {
      const t = idx.resolve(l);
      if (t && t !== i) links.push({ source: i.note.id, target: t.note.id });
      else if (!t && showGhosts) { const gid = 'ghost:' + l.toLowerCase(); if (!nodes.has(gid)) nodes.set(gid, { id: gid, name: l, deg: 0, ghost: true }); links.push({ source: i.note.id, target: gid }); }
    }
    for (const l of links) { nodes.get(l.source)!.deg++; nodes.get(l.target)!.deg++; }
    let N = [...nodes.values()], L = links;
    if (focusId && depth > 0) {
      const keep = new Set([focusId]);
      for (let d = 0; d < depth; d++) for (const l of links) { if (keep.has(l.source)) keep.add(l.target); else if (keep.has(l.target)) keep.add(l.source); }
      N = N.filter(n => keep.has(n.id)); L = links.filter(l => keep.has(l.source) && keep.has(l.target));
    } else if (!showOrphans) N = N.filter(n => n.deg > 0);

    import('force-graph').then(({ default: ForceGraph }) => {
      if (!alive || !host.current) return;
      const fg = new ForceGraph<GNode>(host.current)
        .width(host.current.clientWidth).height(height)
        .backgroundColor('rgba(0,0,0,0)')
        .graphData({ nodes: N, links: L.map(l => ({ ...l })) })
        .nodeRelSize(4)
        .linkColor(() => 'rgba(255,255,255,.14)')
        .linkWidth(1)
        .cooldownTicks(120)
        .nodeCanvasObject((n, ctx, scale) => {
          const r = 3 + Math.sqrt(n.deg) * 1.6;
          ctx.beginPath(); ctx.arc(n.x!, n.y!, r, 0, Math.PI * 2);
          ctx.fillStyle = n.cur ? '#e10600' : n.ghost ? 'rgba(255,255,255,.25)' : n.deg > 2 ? '#c9c2bf' : '#8d8582';
          ctx.fill();
          if (scale > 1.2 || n.cur || n.deg > 3) {
            ctx.font = `${Math.max(10 / scale, 2.5)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
            ctx.fillStyle = n.cur ? '#fff' : 'rgba(244,240,238,.75)';
            ctx.fillText(n.name.length > 28 ? n.name.slice(0, 27) + '…' : n.name, n.x!, n.y! + r + 1.5);
          }
        })
        .nodePointerAreaPaint((n, color, ctx) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(n.x!, n.y!, 8, 0, Math.PI * 2); ctx.fill(); })
        .onNodeClick(n => openRef.current(n.ghost ? null : n.id, n.name))
        .onEngineStop(() => (fg as unknown as { zoomToFit: (d: number, p: number) => void }).zoomToFit(400, 30));
      g = fg as unknown as typeof g;
    });
    const ro = new ResizeObserver(() => { if (g && host.current) g.width(host.current.clientWidth); });
    if (host.current) ro.observe(host.current);
    return () => { alive = false; ro.disconnect(); g?._destructor(); if (host.current) host.current.innerHTML = ''; };
  }, [idx, focusId, depth, height, showOrphans, showGhosts]);

  return <div ref={host} className="graph" style={{ height }} />;
}
