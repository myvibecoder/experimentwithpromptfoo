import type { ModelInfo, RunResponse } from '../../../shared/types.ts';
import { ScoreCards } from './ScoreCards.tsx';

export type RunState =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'done'; result: RunResponse }
  | { kind: 'error'; code: string; message: string };

export function OutputPanel({ run, models }: { run: RunState; models: ModelInfo[] }) {
  if (run.kind === 'idle') {
    return (
      <div className="empty">
        <p>Write a prompt, pick a model and criteria, then run the evaluation.</p>
        <p className="hint">Nothing you type here is saved.</p>
      </div>
    );
  }

  if (run.kind === 'running') {
    return (
      <div className="empty" role="status">
        <span className="spinner" aria-hidden="true" />
        <p>Running the model and grading the answer…</p>
        <p className="hint">Free models can take 10–30 seconds.</p>
      </div>
    );
  }

  if (run.kind === 'error') {
    return (
      <div className="alert" role="alert">
        <strong>
          {run.code === 'MODEL_BUSY' ? 'Model busy' : run.code === 'DAILY_LIMIT' ? 'Daily free limit reached' : 'Run failed'}
        </strong>
        <p>{run.message}</p>
      </div>
    );
  }

  const { result } = run;
  const label = models.find((m) => m.id === result.modelId)?.label ?? result.modelId;
  return (
    <>
      <h2 className="panel-title">Output</h2>
      <pre className="output" data-testid="model-output">
        {result.output}
      </pre>
      <h2 className="panel-title">Scores</h2>
      <ScoreCards scores={result.scores} />
      <p className="meta" data-testid="run-meta">
        {(result.latencyMs / 1000).toFixed(1)}s
        {result.tokens.total ? ` · ${result.tokens.total} tokens` : ''} · {label}
      </p>
    </>
  );
}
