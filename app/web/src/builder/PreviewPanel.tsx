import type { EvalSetPreview } from '../../../shared/evals.ts';

export type PreviewState =
  | { kind: 'empty' }
  | { kind: 'loading' }
  | { kind: 'ready'; data: EvalSetPreview; stale: boolean }
  | { kind: 'error'; message: string };

export function PreviewPanel({ state, catalogVersion }: { state: PreviewState; catalogVersion: string }) {
  if (state.kind === 'empty')
    return (
      <div className="empty preview-empty">
        <p>
          <strong>Your eval set will appear here</strong>
        </p>
        <p>Choose an industry or business function and at least one use case.</p>
      </div>
    );
  if (state.kind === 'loading')
    return (
      <div className="empty preview-empty" aria-busy="true">
        <div className="spinner" aria-hidden="true" />
      </div>
    );
  if (state.kind === 'error')
    return (
      <p className="alert" role="alert">
        {state.message}
      </p>
    );

  const { data, stale } = state;
  const maxCat = Math.max(1, ...data.byCategory.map((c) => c.count));
  return (
    <div className={`preview${stale ? ' stale' : ''}`} aria-busy={stale} data-testid="eval-preview">
      <h2 className="panel-title">Your eval set</h2>
      <p className="preview-total">
        <span className="big-number" data-testid="eval-total">
          {data.total}
        </span>{' '}
        evals · {data.standards.length} standards referenced
      </p>

      <h3 className="subhead">By use case</h3>
      <ul className="usecase-counts">
        {data.byUseCase.map((u) => (
          <li key={u.id}>
            <span>{u.label}</span>
            <span className="count">{u.count}</span>
          </li>
        ))}
      </ul>

      {data.byDataSource.length > 0 ? (
        <>
          <h3 className="subhead">Data access evals</h3>
          <ul className="usecase-counts" data-testid="data-source-counts">
            {data.byDataSource.map((d) => (
              <li key={d.id}>
                <span>{d.label}</span>
                <span className="count">{d.count}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h3 className="subhead">By category</h3>
      <ul className="cat-bars">
        {data.byCategory
          .filter((c) => c.count > 0)
          .map((c) => (
            <li key={c.id}>
              <span className="cat-label">{c.label}</span>
              <span className="bar" aria-hidden="true">
                <span className="bar-fill fill-accent" style={{ width: `${(c.count / maxCat) * 100}%` }} />
              </span>
              <span className="count">{c.count}</span>
            </li>
          ))}
      </ul>

      <h3 className="subhead">By risk</h3>
      <ul className="risk-counts">
        {data.byRisk.map((r) => (
          <li key={r.id} className={`risk-chip risk-${r.id}`}>
            {r.label} <strong>{r.count}</strong>
          </li>
        ))}
      </ul>

      <details className="standards-list">
        <summary>Standards referenced ({data.standards.length})</summary>
        <ul>
          {data.standards.map((s) => (
            <li key={s.id}>{s.name}</li>
          ))}
        </ul>
      </details>

      <h3 className="subhead">promptfoo kit</h3>
      <p className="kit-summary" data-testid="kit-summary">
        <strong>{data.kit.tests}</strong> ready-to-run tests · <strong>{data.kit.datasetEvals}</strong> need your own data
        {data.kit.traceTests > 0 ? (
          <>
            {' '}
            · <strong>{data.kit.traceTests}</strong> read your app’s trace (retrieved passages, tool calls or queries)
          </>
        ) : null}
      </p>

      <p className="meta">
        Files: <code>{data.fileName}</code>, <code>{data.kit.fileName}</code> · Catalog {catalogVersion}
      </p>
      <p className="meta disclaimer">
        Standards are cited as pointers, not legal or accounting advice. Have compliance and domain experts review the eval set before relying on it.
      </p>
    </div>
  );
}
