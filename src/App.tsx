// App-Rahmen: Navigation (Handy unten, iPad schmale Leiste, PC Seitenleiste) + Bereiche
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './lib/db';
import { DataCtx, group, EMPTY } from './lib/data';
import { useRoute, VIEWS, TABS0, go, emit } from './lib/nav';
import { useSyncState, startSync, supaConfig, useSession } from './lib/supa';
import { greet, today, cls } from './lib/util';
import { Icon, Toaster } from './components/ui';
import DialogHost from './components/dialogs';
import Palette from './components/Palette';
import Cockpit from './views/Cockpit';

const Kalender = lazy(() => import('./views/Kalender'));
const Briefing = lazy(() => import('./views/Briefing'));
const Aufgaben = lazy(() => import('./views/Aufgaben'));
const VaultView = lazy(() => import('./vault/VaultView'));
const Jarvis = lazy(() => import('./views/Jarvis'));
const Schule = lazy(() => import('./views/Schule'));
const Handball = lazy(() => import('./views/Handball'));
const System = lazy(() => import('./views/System'));
const Ernaehrung = lazy(() => import('./views/Ernaehrung'));
const Schlaf = lazy(() => import('./views/Schlaf'));
const Gym = lazy(() => import('./views/Gym'));
const K = () => import('./views/Karriere');
const Ziele = lazy(() => K().then(m => ({ default: m.Ziele })));
const Bewerbungen = lazy(() => K().then(m => ({ default: m.Bewerbungen })));
const Chancen = lazy(() => K().then(m => ({ default: m.Chancen })));
const News = lazy(() => K().then(m => ({ default: m.News })));

export default function App() {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const data = useMemo(() => (items ? group(items) : EMPTY), [items]);
  const { view, param } = useRoute();
  const sync = useSyncState();
  const sess = useSession();
  const [more, setMore] = useState(false);
  useEffect(() => { startSync(); }, []);
  useEffect(() => { setMore(false); window.scrollTo(0, 0); }, [view]);
  useEffect(() => { document.title = (VIEWS.find(v => v.id === view)?.t || 'Nexus') + ' · Nexus'; }, [view]);

  const tabs = (data.settings.tabs?.length ? data.settings.tabs : TABS0).filter(t => VIEWS.some(v => v.id === t)).slice(0, 4);
  const od = data.task.filter(x => !x.done && x.due && x.due <= today()).length;
  const def = VIEWS.find(v => v.id === view)!;
  const full = view === 'vault' || view === 'jarvis';

  const page = (() => {
    switch (view) {
      case 'briefing': return <Briefing />;
      case 'kalender': return <Kalender />;
      case 'aufgaben': return <Aufgaben />;
      case 'vault': return <VaultView param={param} />;
      case 'jarvis': return <Jarvis />;
      case 'schule': return <Schule />;
      case 'handball': return <Handball />;
      case 'ziele': return <Ziele />;
      case 'bewerbungen': return <Bewerbungen />;
      case 'chancen': return <Chancen />;
      case 'news': return <News />;
      case 'system': return <System />;
      case 'ernaehrung': return <Ernaehrung />;
      case 'schlaf': return <Schlaf />;
      case 'gym': return <Gym />;
      default: return <Cockpit />;
    }
  })();

  return <DataCtx.Provider value={data}>
    <div className={cls('shell', full && 'full')}>
      <nav className="side" aria-label="Bereiche">
        <a className="brand" href="#/cockpit" aria-label="Nexus"><img src={import.meta.env.BASE_URL + 'icon-192.png'} alt="" /><span>Nexus</span></a>
        <button className="search-btn" onClick={() => emit({ type: 'palette' })}><Icon n="search" s={16} /><span>Suchen & Befehle</span><kbd>⌘K</kbd></button>
        {VIEWS.map(v => <a key={v.id} href={'#/' + v.id} className={cls('nav', v.id === view && 'on')} title={v.t}><Icon n={v.icon} /><span>{v.t}</span>{v.id === 'aufgaben' && od > 0 && <b className="badge">{od}</b>}</a>)}
        <div className="side-foot small dim"><span className={cls('dot-s', sync)} />{!supaConfig() ? 'Nur auf diesem Gerät' : sess === null ? <a href="#/system">Anmelden</a> : ({ aus: 'Sync aus', offline: 'Offline', sync: 'Abgleich …', ok: 'Synchron', fehler: 'Sync-Fehler' } as Record<string, string>)[sync]}</div>
      </nav>

      <main className={cls('main', full && 'full')}>
        {!full && <header className="top">
          <div className="fl1"><h1>{def.t}</h1><p className="sub-t">{def.s || greet() + (data.settings.profile?.name ? ', ' + data.settings.profile.name : '')}</p></div>
          <button className="ib only-phone" onClick={() => emit({ type: 'palette' })} aria-label="Suchen"><Icon n="search" /></button>
          <button className="ib" onClick={() => go('jarvis')} aria-label="Jarvis"><Icon n="spark" /></button>
        </header>}
        <div className={cls('view', full && 'full')} key={view}>
          <Suspense fallback={<div className="loading" />}>{page}</Suspense>
        </div>
      </main>

      <nav className="tabbar" aria-label="Schnellzugriff">
        {tabs.map(t => { const v = VIEWS.find(x => x.id === t)!; return <a key={t} href={'#/' + t} className={cls('tab', view === t && 'on')}><Icon n={v.icon} s={22} /><span>{v.t.split(' ')[0]}</span>{t === 'aufgaben' && od > 0 && <b className="badge">{od}</b>}</a>; })}
        <button className={cls('tab', (more || !tabs.includes(view)) && 'on')} onClick={() => setMore(m => !m)}><Icon n="menu" s={22} /><span>Mehr</span></button>
      </nav>
      {more && <div className="sheet-ov" onClick={() => setMore(false)}>
        <div className="sheet" onClick={e => e.stopPropagation()}>
          <div className="grab" />
          <div className="tiles">{VIEWS.map(v => <a key={v.id} href={'#/' + v.id} className={cls('tile', v.id === view && 'on')} onClick={() => setMore(false)}><Icon n={v.icon} s={24} />{v.t}</a>)}</div>
        </div>
      </div>}
    </div>
    <DialogHost />
    <Palette />
    <Toaster />
  </DataCtx.Provider>;
}
