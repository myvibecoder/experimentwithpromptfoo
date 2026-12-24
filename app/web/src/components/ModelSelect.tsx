import type { ModelInfo } from '../../../shared/types.ts';

const STATUS_SUFFIX: Record<ModelInfo['status'], string> = {
  available: '',
  unknown: '',
  busy: ' — busy, may fail',
  unavailable: ' — unavailable',
};

const STATUS_HINT: Partial<Record<ModelInfo['status'], string>> = {
  busy: 'Rate-limited at the last check (rechecked every 2 minutes). You can still try it.',
};

interface Props {
  models: ModelInfo[];
  value: string;
  onChange: (id: string) => void;
  highlight?: boolean;
}

export function ModelSelect({ models, value, onChange, highlight }: Props) {
  const current = models.find((m) => m.id === value);
  return (
    <label className="field">
      <span className="field-label">Model</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={highlight ? 'select-highlight' : undefined}
        disabled={models.length === 0}
      >
        {models.length === 0 ? <option value="">Loading models…</option> : null}
        {models.map((m) => (
          // Busy models stay selectable (they often recover within minutes);
          // models no longer offered for free can't be picked.
          <option key={m.id} value={m.id} disabled={m.status === 'unavailable'}>
            {m.label}
            {STATUS_SUFFIX[m.status]}
          </option>
        ))}
      </select>
      {current ? (
        <span className={`hint ${STATUS_HINT[current.status] ? 'hint-warn' : ''}`}>
          {STATUS_HINT[current.status] ?? current.description}
        </span>
      ) : null}
    </label>
  );
}
