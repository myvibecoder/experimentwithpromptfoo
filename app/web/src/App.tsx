import { useEffect, useState, type MouseEvent } from 'react';
import { Playground } from './Playground.tsx';
import { EvalsBuilder } from './builder/EvalsBuilder.tsx';
import { ResultsDashboard } from './results/ResultsDashboard.tsx';

const TABS = [
  { path: '/', label: 'Playground', newLabel: '+ New playground', title: 'Playground' },
  { path: '/evals-builder', label: 'Evals Builder', newLabel: '+ New eval set', title: 'Evals Builder' },
  { path: '/results', label: 'Results Dashboard', newLabel: '+ Clear results', title: 'Results Dashboard' },
] as const;

const tabFor = (pathname: string) => TABS.find((t) => t.path === pathname) ?? TABS[0];

export function App() {
  const [path, setPath] = useState(() => tabFor(window.location.pathname).path);
  // A new key unmounts the current view: its state and any in-flight request are dropped.
  // Nothing is persisted anywhere.
  const [session, setSession] = useState(0);
  const tab = tabFor(path);

  useEffect(() => {
    const onPop = () => setPath(tabFor(window.location.pathname).path);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    document.title = `${tab.title} · promptfoo Studio`;
  }, [tab]);

  const navigate = (e: MouseEvent<HTMLAnchorElement>, to: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // let the browser open a new tab
    e.preventDefault();
    if (to === path) return;
    window.history.pushState(null, '', to);
    setPath(to as typeof path);
  };

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <h1>promptfoo Studio</h1>
          <nav className="tabs" aria-label="Sections">
            {TABS.map((t) => (
              <a
                key={t.path}
                href={t.path}
                className="tab"
                aria-current={t.path === path ? 'page' : undefined}
                onClick={(e) => navigate(e, t.path)}
              >
                {t.label}
              </a>
            ))}
          </nav>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => setSession((s) => s + 1)}>
          {tab.newLabel}
        </button>
      </header>
      <main>
        {tab.path === '/' && <Playground key={session} />}
        {tab.path === '/evals-builder' && <EvalsBuilder key={session} />}
        {tab.path === '/results' && <ResultsDashboard key={session} />}
      </main>
    </div>
  );
}
