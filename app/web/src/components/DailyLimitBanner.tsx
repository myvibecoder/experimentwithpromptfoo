import type { StatusResponse } from '../../../shared/types.ts';

export type DailyLimit = StatusResponse['dailyLimit'];

export function formatReset(resetAt: number, now = Date.now()): string {
  const time = new Date(resetAt).toLocaleString(undefined, {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
  const mins = Math.max(0, Math.round((resetAt - now) / 60_000));
  const inText = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
  return `${time} (in ${inText})`;
}

/** Shown when the OpenRouter key has used its free requests for the day. */
export function DailyLimitBanner({ limit }: { limit: DailyLimit }) {
  if (!limit.reached) return null;
  return (
    <div className="alert banner" role="alert" data-testid="daily-limit-banner">
      <strong>Daily free limit reached</strong>
      <p>
        Your OpenRouter key has used all {limit.limit ?? 'its'} free model requests for today
        {limit.resetAt ? <>. They reset {formatReset(limit.resetAt)}.</> : '.'} Adding $10 of credit on
        OpenRouter raises the free allowance to 1,000 requests a day.
      </p>
    </div>
  );
}
