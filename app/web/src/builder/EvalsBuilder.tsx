import { useEffect, useRef, useState } from 'react';
import type { CatalogInfo, DataSourceId, DomainInfo, DomainId, EvalSetPreview, EvalSetRequest, RiskLevel } from '../../../shared/evals.ts';
import { ApiError, generateEvalSet, generateKit, getCatalog, previewEvalSet } from '../api.ts';
import { PreviewPanel, type PreviewState } from './PreviewPanel.tsx';

type Target = 'workbook' | 'kit';

type GenerateState =
  | { kind: 'idle' }
  | { kind: 'working'; target: Target }
  | { kind: 'done'; target: Target; fileName: string; evalCount: number }
  | { kind: 'error'; message: string };

/** Saves a Blob through a temporary link. Works in Safari, Chrome, Firefox and Edge. */
function saveFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  // Safari needs the URL to live a little after the click.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function EvalsBuilder() {
  const [catalog, setCatalog] = useState<CatalogInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [domain, setDomain] = useState<DomainId>('insurance');
  const [useCases, setUseCases] = useState<string[]>([]);
  const [riskLevels, setRiskLevels] = useState<RiskLevel[]>(['critical', 'high', 'medium', 'low']);
  const [includeAdversarial, setIncludeAdversarial] = useState(true);
  const [dataSources, setDataSources] = useState<DataSourceId[]>([]);

  const [preview, setPreview] = useState<PreviewState>({ kind: 'empty' });
  const [generate, setGenerate] = useState<GenerateState>({ kind: 'idle' });
  const generateAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    const load = async () => {
      for (let attempt = 1; ; attempt++) {
        try {
          return await getCatalog(ac.signal);
        } catch (err) {
          if ((err as Error).name === 'AbortError' || attempt >= 5) throw err;
          await new Promise((r) => setTimeout(r, 1000));
        }
      }
    };
    load()
      .then(setCatalog)
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setLoadError('Could not load the eval catalog. Is the server running?');
      });
    return () => ac.abort();
  }, []);

  useEffect(() => () => generateAbort.current?.abort(), []);

  const request: EvalSetRequest = { domain, useCases, riskLevels, includeAdversarial, dataSources };
  const requestKey = JSON.stringify(request);
  const ready = useCases.length > 0 && riskLevels.length > 0;

  // Live preview of what the workbook will contain. Debounced; stale requests are cancelled.
  useEffect(() => {
    setGenerate((g) => (g.kind === 'working' ? g : { kind: 'idle' }));
    if (!catalog || !ready) {
      setPreview({ kind: 'empty' });
      return;
    }
    const ac = new AbortController();
    setPreview((p) => (p.kind === 'ready' ? { ...p, stale: true } : { kind: 'loading' }));
    const timer = setTimeout(() => {
      previewEvalSet(JSON.parse(requestKey) as EvalSetRequest, ac.signal)
        .then((data: EvalSetPreview) => setPreview({ kind: 'ready', data, stale: false }))
        .catch((err) => {
          if ((err as Error).name === 'AbortError') return;
          setPreview({ kind: 'error', message: err instanceof ApiError ? err.message : 'Could not load the preview.' });
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [catalog, ready, requestKey]);

  async function handleGenerate(target: Target) {
    if (!ready || generate.kind === 'working') return;
    const ac = new AbortController();
    generateAbort.current = ac;
    setGenerate({ kind: 'working', target });
    try {
      const file = await (target === 'kit' ? generateKit : generateEvalSet)(request, ac.signal);
      saveFile(file.blob, file.fileName);
      setGenerate({ kind: 'done', target, fileName: file.fileName, evalCount: file.evalCount });
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      const fallback = target === 'kit' ? 'Could not build the promptfoo kit.' : 'Could not generate the workbook.';
      setGenerate({ kind: 'error', message: err instanceof ApiError ? err.message : fallback });
    }
  }

  if (loadError)
    return (
      <p className="alert" role="alert">
        {loadError}
      </p>
    );
  if (!catalog)
    return (
      <div className="empty" aria-busy="true">
        <div className="spinner" aria-hidden="true" />
        <p>Loading the eval catalog…</p>
      </div>
    );

  const domainInfo = catalog.domains.find((d) => d.id === domain)!;
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  return (
    <div className="builder">
      <section className="panel input-panel" aria-label="Eval set options">
        <fieldset className="fieldset">
          <legend className="field-label">1. Industry or business function</legend>
          {(
            [
              ['industry', 'Industries'],
              ['function', 'Business functions (any industry)'],
            ] as const
          ).map(([kind, title]) => (
            <div key={kind} className="domain-group" role="group" aria-label={title}>
              <span className="group-title">{title}</span>
              <div className="domain-grid">
                {catalog.domains
                  .filter((d) => d.kind === kind)
                  .map((d) => (
                    <DomainCard
                      key={d.id}
                      domain={d}
                      selected={d.id === domain}
                      onSelect={() => {
                        setDomain(d.id);
                        setUseCases([]);
                      }}
                    />
                  ))}
              </div>
            </div>
          ))}
        </fieldset>

        <fieldset className="fieldset">
          <legend className="field-label">2. Use cases</legend>
          <div className="fieldset-tools">
            <span className="hint" id="usecase-hint">
              Pick the parts of your {domainInfo.label.toLowerCase()} AI application you need to test.
            </span>
            <button
              type="button"
              className="link-btn"
              onClick={() =>
                setUseCases(useCases.length === domainInfo.useCases.length ? [] : domainInfo.useCases.map((u) => u.id))
              }
            >
              {useCases.length === domainInfo.useCases.length ? 'Clear all' : 'Select all'}
            </button>
          </div>
          <div className="check-list" aria-describedby="usecase-hint">
            {domainInfo.useCases.map((u) => (
              <label key={u.id} className="check-option">
                <input type="checkbox" checked={useCases.includes(u.id)} onChange={() => setUseCases(toggle(useCases, u.id))} />
                <span>
                  <span className="option-label">
                    {u.label} <span className="count-tag">{u.evalCount} evals</span>
                  </span>
                  <span className="option-desc">{u.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="fieldset">
          <legend className="field-label">3. How does your app get its data?</legend>
          <span className="hint" id="source-hint">
            Tick each way your app gets data. Each adds evals for it. Leave all unticked if it only uses the model.
          </span>
          <div className="check-list" aria-describedby="source-hint">
            {catalog.dataSources.map((d) => (
              <label key={d.id} className="check-option">
                <input type="checkbox" checked={dataSources.includes(d.id)} onChange={() => setDataSources(toggle(dataSources, d.id))} />
                <span>
                  <span className="option-label">
                    {d.label} <span className="count-tag">+{d.evalCount} evals</span>
                  </span>
                  <span className="option-desc">{d.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="fieldset">
          <legend className="field-label">4. Options</legend>
          <div className="risk-row" role="group" aria-label="Risk levels">
            {catalog.riskLevels.map((r) => (
              <label key={r.id} className={`risk-chip risk-${r.id}`} title={r.description}>
                <input type="checkbox" checked={riskLevels.includes(r.id)} onChange={() => setRiskLevels(toggle(riskLevels, r.id))} />
                {r.label}
              </label>
            ))}
          </div>
          {riskLevels.length === 0 ? (
            <span className="hint hint-error" role="alert">
              Pick at least one risk level.
            </span>
          ) : null}
          <label className="check-option">
            <input type="checkbox" checked={includeAdversarial} onChange={(e) => setIncludeAdversarial(e.target.checked)} />
            <span>
              <span className="option-label">Include adversarial (red-team) tests</span>
              <span className="option-desc">Prompt injection, social engineering and manipulation attempts.</span>
            </span>
          </label>
        </fieldset>
      </section>

      <section className="panel output-panel" aria-label="Your eval set">
        <PreviewPanel state={preview} catalogVersion={catalog.version} />

        <div className="generate-bar">
          <p className="hint" role="status" aria-live="polite" data-testid="generate-status">
            {generate.kind === 'working' && (generate.target === 'kit' ? 'Building your promptfoo kit…' : 'Building your workbook…')}
            {generate.kind === 'done' && (
              <span className="success">
                Downloaded {generate.fileName} ({generate.evalCount} {generate.target === 'kit' ? 'promptfoo tests' : 'evals'}).
              </span>
            )}
            {generate.kind === 'error' && <span className="hint-error">{generate.message}</span>}
            {generate.kind === 'idle' && !ready && 'Pick at least one use case to generate evals.'}
            {generate.kind === 'idle' &&
              ready &&
              'Excel workbook (.xlsx) for Excel for Mac, Numbers and Windows, or a ready-to-run promptfoo project (.zip).'}
          </p>
          <div className="generate-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!ready || generate.kind === 'working' || preview.kind === 'error'}
              onClick={() => handleGenerate('kit')}
            >
              {generate.kind === 'working' && generate.target === 'kit' ? 'Building kit…' : 'Download promptfoo kit'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!ready || generate.kind === 'working' || preview.kind === 'error'}
              onClick={() => handleGenerate('workbook')}
            >
              {generate.kind === 'working' && generate.target === 'workbook' ? 'Generating…' : 'Generate Evals'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function DomainCard({ domain, selected, onSelect }: { domain: DomainInfo; selected: boolean; onSelect: () => void }) {
  return (
    <label className={`domain-card${selected ? ' selected' : ''}${domain.available ? '' : ' disabled'}`}>
      <input type="radio" name="domain" value={domain.id} checked={selected} disabled={!domain.available} onChange={onSelect} />
      <span className="option-label">{domain.label}</span>
      <span className="option-desc">{domain.available ? domain.description : 'Coming soon'}</span>
    </label>
  );
}
