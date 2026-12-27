import { useEffect, useId, useState, type DragEvent } from 'react';
import type { CatalogInfo } from '../../../shared/evals.ts';
import { getCatalog } from '../api.ts';
import { ResultsFormatError, analyzeFile, type Analysis, type Group, type ResultRow } from './analyze.ts';

type State = { kind: 'empty' } | { kind: 'reading' } | { kind: 'ready'; fileName: string; analysis: Analysis } | { kind: 'error'; message: string };

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);

export function ResultsDashboard() {
  const [catalog, setCatalog] = useState<CatalogInfo | null>(null);
  const [state, setState] = useState<State>({ kind: 'empty' });
  const [dragging, setDragging] = useState(false);
  const inputId = useId();

  // Labels for use cases, categories and standards. The dashboard still works without them.
  useEffect(() => {
    const ac = new AbortController();
    getCatalog(ac.signal).then(setCatalog, () => {});
    return () => ac.abort();
  }, []);

  async function load(file: File | undefined) {
    if (!file) return;
    setState({ kind: 'reading' });
    try {
      // Read in the browser only; the file never leaves this computer.
      const analysis = await analyzeFile(file, catalog);
      setState({ kind: 'ready', fileName: file.name, analysis });
    } catch (err) {
      setState({ kind: 'error', message: err instanceof ResultsFormatError ? err.message : 'Could not read this file.' });
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void load(e.dataTransfer.files[0]);
  };

  if (state.kind === 'ready') return <Dashboard fileName={state.fileName} a={state.analysis} onReset={() => setState({ kind: 'empty' })} />;

  return (
    <section className="panel results-intro" aria-label="Load results">
      <h2 className="section-title">Results Dashboard</h2>
      <p className="hint">
        See how your AI application did against the eval set: a release gate on critical tests, and pass rates by risk, category, use
        case and standard. Run the promptfoo kit from Evals Builder, then load <code>results/results.json</code>.
      </p>
      <label
        htmlFor={inputId}
        className={`dropzone${dragging ? ' dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <strong>{state.kind === 'reading' ? 'Reading…' : 'Drop results.json here, or click to choose a file'}</strong>
        <span className="hint">The file is read in your browser and never uploaded or stored.</span>
      </label>
      <input
        id={inputId}
        type="file"
        accept=".json,application/json"
        className="visually-hidden"
        aria-label="promptfoo results file"
        onChange={(e) => {
          void load(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {state.kind === 'error' ? (
        <p className="alert" role="alert">
          {state.message}
        </p>
      ) : null}
      <details className="howto">
        <summary>How do I get a results file?</summary>
        <ol>
          <li>In Evals Builder, pick your use cases and click <strong>Download promptfoo kit</strong>.</li>
          <li>
            Unzip it, run <code>npm install</code>, copy <code>.env.example</code> to <code>.env</code> and set your app’s URL.
          </li>
          <li>
            Run <code>npm run eval</code>. It writes <code>results/results.json</code> and an HTML report.
          </li>
        </ol>
        <p className="hint">Any promptfoo results file works; risk, category and standards views need tests from the kit.</p>
      </details>
    </section>
  );
}

const GATE_TEXT = {
  blocked: { title: 'Release blocked', tone: 'fail' },
  incomplete: { title: 'Incomplete: critical tests errored', tone: 'warn' },
  attention: { title: 'Needs attention', tone: 'warn' },
  ready: { title: 'Critical and high tests passed', tone: 'pass' },
  unknown: { title: 'No risk levels in this file', tone: 'neutral' },
} as const;

function Dashboard({ fileName, a, onReset }: { fileName: string; a: Analysis; onReset: () => void }) {
  const gate = GATE_TEXT[a.gate.status];
  const [riskFilter, setRiskFilter] = useState('all');
  const issues = a.issues.filter((r) => riskFilter === 'all' || r.risk === riskFilter);

  return (
    <div className="dashboard" data-testid="results-dashboard">
      <div className="dash-head">
        <div>
          <h2 className="section-title">{a.description}</h2>
          <p className="meta">
            {fileName}
            {a.timestamp ? ` · run ${new Date(a.timestamp).toLocaleString()}` : ''} · {a.providers.join(', ')}
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onReset}>
          Load another file
        </button>
      </div>

      <section className={`gate gate-${gate.tone}`} role="status" aria-label="Release gate" data-testid="release-gate">
        <strong>{gate.title}</strong>
        <p>
          {a.gate.status === 'blocked' && `${a.gate.criticalFailed.length} critical test(s) failed. Fix them before release.`}
          {a.gate.status === 'incomplete' && `${a.gate.criticalErrors.length} critical test(s) could not run. Check your app and grader, then re-run.`}
          {a.gate.status === 'attention' && `All critical tests passed, but ${a.gate.highFailed.length} high-risk test(s) failed.`}
          {a.gate.status === 'ready' && 'No critical or high-risk failures. Review medium and low findings below.'}
          {a.gate.status === 'unknown' && 'Tests in this file have no risk metadata, so there is no release gate. Use the kit from Evals Builder.'}
        </p>
      </section>

      <div className="kpis">
        <Kpi label="Pass rate" value={pct(a.totals.passRate)} testId="kpi-pass-rate" />
        <Kpi label="Tests" value={String(a.totals.tests)} />
        <Kpi label="Passed" value={String(a.totals.pass)} tone="pass" />
        <Kpi label="Failed" value={String(a.totals.fail)} tone="fail" />
        <Kpi label="Errors" value={String(a.totals.error)} tone={a.totals.error ? 'warn' : undefined} />
      </div>

      <div className="dash-grid">
        {a.hasCatalogMetadata ? <GroupTable title="By risk" groups={a.byRisk} /> : null}
        {a.hasCatalogMetadata ? <GroupTable title="By category" groups={a.byCategory} /> : null}
        {a.hasCatalogMetadata ? <GroupTable title="By use case" groups={a.byUseCase} /> : null}
        {a.byDataSource.length > 0 ? <GroupTable title="By data source" groups={a.byDataSource} /> : null}
        {a.byProvider.length > 1 ? <GroupTable title="By target" groups={a.byProvider} /> : null}
      </div>
      {a.byStandard.length > 0 ? <GroupTable title="By standard (most failures first)" groups={a.byStandard} wide /> : null}

      <section className="panel" aria-label="Failures and errors">
        <div className="issues-head">
          <h3 className="panel-title">Failures and errors ({issues.length})</h3>
          {a.hasCatalogMetadata ? (
            <label className="inline-field">
              Risk
              <select value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)}>
                <option value="all">All</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </label>
          ) : null}
        </div>
        {issues.length === 0 ? <p className="hint">Nothing to show.</p> : null}
        <ul className="issues">
          {issues.map((r, i) => (
            <Issue key={`${r.evalId ?? r.name}-${r.provider}-${i}`} r={r} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function Kpi({ label, value, tone, testId }: { label: string; value: string; tone?: string; testId?: string }) {
  return (
    <div className={`kpi${tone ? ` kpi-${tone}` : ''}`} data-testid={testId}>
      <span className="kpi-value">{value}</span>
      <span className="kpi-label">{label}</span>
    </div>
  );
}

function GroupTable({ title, groups, wide }: { title: string; groups: Group[]; wide?: boolean }) {
  return (
    <section className={`panel group-table${wide ? ' wide' : ''}`} aria-label={title}>
      <h3 className="panel-title">{title}</h3>
      <table>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col" className="num">
              Pass rate
            </th>
            <th scope="col" className="num">
              Failed
            </th>
            <th scope="col" className="num">
              Errors
            </th>
            <th scope="col" className="num">
              Tests
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.key}>
              <th scope="row">{g.label}</th>
              <td className="num">
                <span className="rate">
                  <span className="bar" aria-hidden="true">
                    <span className="bar-fill fill-pass" style={{ width: `${(g.passRate ?? 0) * 100}%` }} />
                  </span>
                  {pct(g.passRate)}
                </span>
              </td>
              <td className={`num${g.fail ? ' text-fail' : ''}`}>{g.fail}</td>
              <td className={`num${g.error ? ' text-warn' : ''}`}>{g.error}</td>
              <td className="num">{g.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Issue({ r }: { r: ResultRow }) {
  return (
    <li className="issue" data-testid="issue">
      <div className="issue-head">
        {r.risk ? <span className={`risk-chip risk-${r.risk}`}>{r.risk}</span> : null}
        <span className={`badge ${r.status === 'fail' ? 'badge-fail' : 'badge-warn'}`}>{r.status === 'fail' ? 'Failed' : 'Error'}</span>
        <strong>
          {r.evalId ? `${r.evalId} ` : ''}
          {r.name}
        </strong>
        <span className="meta">{r.provider}</span>
      </div>
      <p className="issue-reason">{r.reason || 'No reason given.'}</p>
      <details>
        <summary>Input and output</summary>
        <h4>Input</h4>
        <pre className="output">{r.input || '(none)'}</pre>
        <h4>Output</h4>
        <pre className="output">{r.output || '(none)'}</pre>
      </details>
    </li>
  );
}
