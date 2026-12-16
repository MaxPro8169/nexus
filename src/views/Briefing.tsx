// Morgenbriefing: das tägliche Briefing von Claude, 1:1 so wie es erstellt wurde (eigene Seite in einem abgeschotteten Rahmen)
import { useEffect, useRef, useState } from 'react';
import { useData } from '../lib/data';
import { today, addDays, fmtD, WD, pD, cls } from '../lib/util';
import { Card, Empty } from '../components/ui';
import type { Brief } from '../lib/types';

export const briefs = (all: { k: string }[]) => (all.filter(x => x.k === 'brief') as unknown as Brief[]).filter(b => b.html).sort((a, b) => b.date.localeCompare(a.date));

const label = (d: string) => d === today() ? 'Heute' : d === addDays(today(), -1) ? 'Gestern' : WD[pD(d).getDay()].slice(0, 2) + ', ' + fmtD(d).slice(0, 6);

/** Links im Briefing öffnen sich in einem neuen Fenster, Skripte laufen nicht (sandbox ohne allow-scripts). */
const prep = (html: string) => {
  const base = '<base target="_blank">';
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + base) : base + html;
};

export default function Briefing() {
  const d = useData();
  const list = briefs(d.all);
  const [sel, setSel] = useState<string | null>(null);
  const cur = list.find(b => b.date === sel) || list[0];
  const ref = useRef<HTMLIFrameElement>(null);
  const [h, setH] = useState(900);

  const ro = useRef<ResizeObserver | null>(null);
  // Höhe an den Inhalt anpassen, damit nur die App scrollt (geht, weil der Rahmen gleiche Herkunft hat, aber keine Skripte ausführt)
  const onLoad = () => {
    const f = ref.current, doc = f?.contentDocument;
    if (!doc?.documentElement) return;
    const fit = () => {
      const bd = doc.body; if (!bd) return;
      const cs = doc.defaultView?.getComputedStyle(bd);
      const m = cs ? parseFloat(cs.marginTop) + parseFloat(cs.marginBottom) : 0;
      setH(Math.max(300, Math.ceil(Math.max(bd.scrollHeight, bd.getBoundingClientRect().height) + m)));
    };
    fit();
    ro.current?.disconnect();
    ro.current = new ResizeObserver(fit);
    if (doc.body) ro.current.observe(doc.body);
  };
  useEffect(() => () => ro.current?.disconnect(), []);

  if (!cur) return <Card title="Morgenbriefing">
    <Empty>Noch kein Briefing da. Es kommt jeden Morgen gegen 8 Uhr automatisch, und du bekommst dann eine Mitteilung.</Empty>
  </Card>;

  return <div>
    <div className="row mb brief-top">
      <div className="chips">{list.slice(0, 7).map(b => <button key={b.date} className={cls('chip', b === cur && 'on')} onClick={() => setSel(b.date)}>{label(b.date)}</button>)}</div>
      {cur.date !== today() && <span className="small mut">Das heutige Briefing ist noch nicht da.</span>}
    </div>
    <div className="brief-frame">
      <iframe key={cur.date} ref={ref} title={'Morgenbriefing ' + fmtD(cur.date)} srcDoc={prep(cur.html)} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" style={{ height: h }} onLoad={onLoad} />
    </div>
  </div>;
}
