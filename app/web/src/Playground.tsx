import { useEffect, useRef, useState } from 'react';
import { LIMITS, type CriterionInfo, type ModelInfo } from '../../shared/types.ts';
import { ApiError, getCriteria, getModels, getStatus, runEval } from './api.ts';
import { CriteriaSelect } from './components/CriteriaSelect.tsx';
import { DailyLimitBanner, type DailyLimit } from './components/DailyLimitBanner.tsx';
import { ModelSelect } from './components/ModelSelect.tsx';
import { OutputPanel, type RunState } from './components/OutputPanel.tsx';

export function Playground() {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [criteria, setCriteria] = useState<CriterionInfo[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [prompt, setPrompt] = useState('');
  const [modelId, setModelId] = useState('');
  const [selected, setSelected] = useState<string[]>(['quality']);
  const [run, setRun] = useState<RunState>({ kind: 'idle' });
  const [dailyLimit, setDailyLimit] = useState<DailyLimit>({ reached: false });
  const abortRef = useRef<AbortController | null>(null);

  // Fresh model list (with current availability) for every new playground.
  useEffect(() => {
    const ac = new AbortController();
    // Retry briefly: in dev the UI can load a moment before the API server is up.
    const load = async () => {
      for (let attempt = 1; ; attempt++) {
        try {
          return await Promise.all([getModels(ac.signal), getCriteria(ac.signal), getStatus(ac.signal)]);
        } catch (err) {
          if ((err as Error).name === 'AbortError' || attempt >= 5) throw err;
          await new Promise((r) => setTimeout(r, 1000));
          if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
        }
      }
    };
    load()
      .then(([m, c, st]) => {
        setModels(m);
        setCriteria(c);
        setDailyLimit(st.dailyLimit);
        const firstUsable = m.find((x) => x.status === 'available') ?? m.find((x) => x.status === 'unknown');
        setModelId(firstUsable?.id ?? '');
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setLoadError('Could not load models. Is the server running?');
      });
    return () => ac.abort();
  }, []);

  // Cancel any in-flight run when this playground is replaced.
  useEffect(() => () => abortRef.current?.abort(), []);

  const tooLong = prompt.length > LIMITS.maxPromptChars;
  // Each run costs one model request plus one grader request per graded criterion.
  const cost = 1 + criteria.filter((c) => c.usesGrader && selected.includes(c.id)).length;
  const limitReached = dailyLimit.reached && (!dailyLimit.resetAt || dailyLimit.resetAt > Date.now());
  const canRun =
    prompt.trim().length > 0 && !tooLong && modelId !== '' && selected.length > 0 && run.kind !== 'running' && !limitReached;

  async function handleRun() {
    if (!canRun) return;
    const ac = new AbortController();
    abortRef.current = ac;
    setRun({ kind: 'running' });
    try {
      const result = await runEval({ prompt, modelId, criteria: selected }, ac.signal);
      setRun({ kind: 'done', result });
      // Pick up the requests-left count OpenRouter reported on this run (no extra request).
      getStatus().then((st) => setDailyLimit(st.dailyLimit), () => {});
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setRun({ kind: 'idle' });
        return;
      }
      const e = err instanceof ApiError ? err : new ApiError('INTERNAL', 'Something went wrong.');
      setRun({ kind: 'error', code: e.code, message: e.message });
      if (e.code === 'DAILY_LIMIT') {
        setDailyLimit((d) => ({ ...d, reached: true, remaining: 0, resetAt: e.resetAt ?? d.resetAt }));
        // The server also knows the allowance size from OpenRouter's headers.
        getStatus().then((st) => st.dailyLimit.reached && setDailyLimit(st.dailyLimit), () => {});
      }
      if (e.code === 'MODEL_BUSY' || e.code === 'MODEL_UNAVAILABLE') {
        const status = e.code === 'MODEL_BUSY' ? 'busy' : 'unavailable';
        setModels((ms) => ms.map((m) => (m.id === modelId ? { ...m, status } : m)));
      }
    } finally {
      abortRef.current = null;
    }
  }

  const modelError = run.kind === 'error' && (run.code === 'MODEL_BUSY' || run.code === 'MODEL_UNAVAILABLE');

  return (
    <main className="playground">
      <section className="panel input-panel" aria-label="Inputs">
        <DailyLimitBanner limit={dailyLimit} />
        <label className="field">
          <span className="field-label">Prompt</span>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void handleRun();
            }}
            placeholder="Type a prompt, e.g. “Summarise this review and give its sentiment: …”"
            rows={10}
            aria-invalid={tooLong}
          />
          <span className={`hint ${tooLong ? 'hint-error' : ''}`}>
            {prompt.length.toLocaleString()} / {LIMITS.maxPromptChars.toLocaleString()} characters · ⌘/Ctrl+Enter to run
          </span>
        </label>

        <ModelSelect models={models} value={modelId} onChange={setModelId} highlight={modelError} />
        <CriteriaSelect options={criteria} value={selected} onChange={setSelected} />

        <div className="actions">
          <span className={`hint run-cost ${dailyLimit.remaining !== undefined && cost > dailyLimit.remaining ? 'hint-warn' : ''}`} data-testid="run-cost">
            Uses {cost} OpenRouter request{cost === 1 ? '' : 's'}
            {dailyLimit.remaining !== undefined && !limitReached ? ` · ${dailyLimit.remaining} left today` : ''}
          </span>
          {run.kind === 'running' ? (
            <button type="button" className="btn btn-secondary" onClick={() => abortRef.current?.abort()}>
              Cancel
            </button>
          ) : null}
          <button type="button" className="btn btn-primary" onClick={() => void handleRun()} disabled={!canRun}>
            {run.kind === 'running' ? 'Running…' : 'Run evaluation'}
          </button>
        </div>

        {loadError ? (
          <p className="alert" role="alert">
            {loadError}
          </p>
        ) : null}
      </section>

      <section className="panel output-panel" aria-label="Results" aria-busy={run.kind === 'running'}>
        <OutputPanel run={run} models={models} />
      </section>
    </main>
  );
}
