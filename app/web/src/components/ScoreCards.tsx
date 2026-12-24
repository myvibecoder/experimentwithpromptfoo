import type { CriterionScore } from '../../../shared/types.ts';

export function ScoreCards({ scores }: { scores: CriterionScore[] }) {
  return (
    <ul className="scores">
      {scores.map((s) => {
        const pct = s.score === null ? null : Math.round(s.score * 100);
        return (
          <li key={s.criterion} className="score-card" data-testid={`score-${s.criterion}`}>
            <div className="score-head">
              <span className="score-label">{s.label}</span>
              {s.error ? (
                <span className="badge badge-error">Error</span>
              ) : (
                <span className={`badge ${s.pass ? 'badge-pass' : 'badge-fail'}`}>{s.pass ? 'Pass' : 'Fail'}</span>
              )}
            </div>
            {pct === null ? (
              <p className="hint hint-error">{s.error ?? 'No score returned.'}</p>
            ) : (
              <div className="score-row">
                <div
                  className="bar"
                  role="meter"
                  aria-label={`${s.label} score`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pct}
                >
                  <div className={`bar-fill ${s.pass ? 'fill-pass' : 'fill-fail'}`} style={{ width: `${pct}%` }} />
                </div>
                <span className="score-value">{pct}</span>
              </div>
            )}
            {s.reason ? (
              <details className="reason">
                <summary>Why</summary>
                <p>{s.reason}</p>
              </details>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
