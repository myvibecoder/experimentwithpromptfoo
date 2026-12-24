import { useState } from 'react';
import { Playground } from './Playground.tsx';

export function App() {
  // A new key unmounts the old playground: its state, results and any
  // in-flight run are dropped. Nothing is persisted anywhere.
  const [session, setSession] = useState(0);

  return (
    <div className="app">
      <header className="app-header">
        <h1>promptfoo Playground</h1>
        <button type="button" className="btn btn-secondary" onClick={() => setSession((s) => s + 1)}>
          + New playground
        </button>
      </header>
      <Playground key={session} />
    </div>
  );
}
