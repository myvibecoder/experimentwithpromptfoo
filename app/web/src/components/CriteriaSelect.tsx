import { useEffect, useId, useRef, useState } from 'react';
import type { CriterionInfo } from '../../../shared/types.ts';

interface Props {
  options: CriterionInfo[];
  value: string[];
  onChange: (ids: string[]) => void;
}

/** Multi-select dropdown: a button that opens a list of checkboxes. */
export function CriteriaSelect({ options, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const labelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  const labels = options.filter((o) => value.includes(o.id)).map((o) => o.label);
  const summary = labels.length === 0 ? 'Choose criteria' : labels.join(', ');

  return (
    <div className="field" ref={rootRef}>
      <span className="field-label" id={labelId}>
        Scoring criteria
      </span>
      <button
        type="button"
        className="multiselect-trigger"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={labelId}
        aria-describedby={`${listId}-summary`}
        onClick={() => setOpen((o) => !o)}
      >
        <span id={`${listId}-summary`} className={labels.length === 0 ? 'placeholder' : undefined}>
          {summary}
        </span>
        <span aria-hidden="true">▾</span>
      </button>
      {open ? (
        <div className="multiselect-menu" id={listId} role="group" aria-labelledby={labelId}>
          {options.map((o) => (
            <label key={o.id} className="multiselect-option">
              <input type="checkbox" checked={value.includes(o.id)} onChange={() => toggle(o.id)} />
              <span>
                <span className="option-label">{o.label}</span>
                <span className="option-desc">{o.description}</span>
              </span>
            </label>
          ))}
        </div>
      ) : null}
      {value.length === 0 ? <span className="hint hint-error">Pick at least one criterion.</span> : null}
    </div>
  );
}
