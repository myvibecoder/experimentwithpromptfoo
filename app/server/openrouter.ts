import type { ApiProvider, ProviderResponse } from 'promptfoo';
import { config } from './config.ts';

/**
 * The one place the app talks to OpenRouter. Every model call and every grader
 * call goes through chat(), so:
 *  - there are no hidden retries (each request counts against the free daily limit),
 *  - rate-limit errors are classified from OpenRouter's own error details,
 *  - the daily-limit headers OpenRouter returns are recorded at no extra cost.
 */

export type OpenRouterErrorKind = 'daily_limit' | 'busy' | 'unavailable' | 'cancelled' | 'other';

export class OpenRouterError extends Error {
  constructor(
    public kind: OpenRouterErrorKind,
    message: string,
    public resetAt?: number,
  ) {
    super(message);
  }
}

export interface DailyLimit {
  limit?: number;
  remaining?: number;
  /** Epoch ms when the free daily allowance resets. */
  resetAt?: number;
}

let daily: DailyLimit = {};

export function getDailyLimit(): DailyLimit & { reached: boolean } {
  // Once the reset time passes, the stored state is stale: forget it.
  if (daily.resetAt && Date.now() >= daily.resetAt) daily = {};
  return { ...daily, reached: daily.remaining === 0 };
}

/** For tests only. */
export function _setDailyLimit(d: DailyLimit): void {
  daily = d;
}

function recordHeaders(headers: Headers): void {
  const num = (name: string) => {
    const v = headers.get(name);
    return v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined;
  };
  const limit = num('x-ratelimit-limit');
  const remaining = num('x-ratelimit-remaining');
  const resetAt = num('x-ratelimit-reset');
  if (limit !== undefined || remaining !== undefined || resetAt !== undefined) {
    daily = {
      limit: limit ?? daily.limit,
      remaining: remaining ?? daily.remaining,
      resetAt: resetAt ?? daily.resetAt,
    };
  }
}

interface ErrorBody {
  error?: {
    code?: number;
    message?: string;
    metadata?: {
      limit_source?: string;
      headers?: Record<string, string>;
      raw?: string;
    };
  };
}

/** Turn an OpenRouter HTTP error into a kind the app can explain. Exported for tests. */
export function classifyError(status: number, body: ErrorBody | null): OpenRouterError {
  const e = body?.error;
  const message = e?.message ?? `HTTP ${status}`;
  const source = e?.metadata?.limit_source ?? '';

  if (status === 429 && (source.includes('daily') || /per-day|per day/i.test(message))) {
    const reset = Number(e?.metadata?.headers?.['X-RateLimit-Reset']);
    return new OpenRouterError(
      'daily_limit',
      'Your OpenRouter key has used its free requests for today.',
      Number.isFinite(reset) && reset > 0 ? reset : undefined,
    );
  }
  if (status === 429) {
    return new OpenRouterError('busy', 'This model is rate-limited right now. Try another model.');
  }
  if (status === 404) {
    return new OpenRouterError('unavailable', 'This model is not available on the free tier any more.');
  }
  return new OpenRouterError('other', `The model call failed (${message.slice(0, 120)}).`);
}

type Message = { role: string; content: unknown };

export interface ChatResult {
  output: string;
  tokens: { prompt?: number; completion?: number; total?: number };
}

export async function chat(
  model: string,
  input: string | Message[],
  signal: AbortSignal,
): Promise<ChatResult> {
  const messages = typeof input === 'string' ? [{ role: 'user', content: input }] : input;
  let res: Response;
  try {
    res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      // Reasoning is returned separately from `content`, so it never reaches graded output.
      body: JSON.stringify({ model, messages, temperature: 0, max_tokens: 2000 }),
      signal,
    });
  } catch (err) {
    if (signal.aborted) throw new OpenRouterError('cancelled', 'Request was cancelled.');
    throw new OpenRouterError('other', 'Could not reach OpenRouter.');
  }

  recordHeaders(res.headers);
  const body = (await res.json().catch(() => null)) as
    | (ErrorBody & {
        choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      })
    | null;

  // OpenRouter can also return an error inside a 200 response.
  if (!res.ok || body?.error) {
    const err = classifyError(body?.error?.code ?? res.status, body);
    if (err.kind === 'daily_limit') {
      daily = { ...daily, remaining: 0, resetAt: err.resetAt ?? daily.resetAt };
    }
    throw err;
  }

  const output = body?.choices?.[0]?.message?.content;
  if (typeof output !== 'string' || output.trim() === '') {
    throw new OpenRouterError('other', 'The model returned no text.');
  }
  return {
    output,
    tokens: {
      prompt: body?.usage?.prompt_tokens,
      completion: body?.usage?.completion_tokens,
      total: body?.usage?.total_tokens,
    },
  };
}

/**
 * A promptfoo provider backed by chat(), used as the grader for llm-rubric
 * checks. promptfoo sends chat-style grading prompts as a JSON message array.
 */
export function graderProvider(model: string, signal: AbortSignal): ApiProvider & { lastError?: string } {
  const provider: ApiProvider & { lastError?: string } = {
    id: () => `openrouter:${model}`,
    handlesOwnRetries: true,
    async callApi(prompt: string): Promise<ProviderResponse> {
      let input: string | Message[] = prompt;
      try {
        const parsed: unknown = JSON.parse(prompt);
        if (Array.isArray(parsed) && parsed.every((m) => m && typeof m === 'object' && 'role' in m)) {
          input = parsed as Message[];
        }
      } catch {
        // Plain-text prompt.
      }
      try {
        const r = await chat(model, input, signal);
        return { output: r.output, tokenUsage: { prompt: r.tokens.prompt, completion: r.tokens.completion, total: r.tokens.total } };
      } catch (err) {
        // Remembered so the score card can say why grading failed (e.g. daily limit).
        provider.lastError = err instanceof Error ? `Grader: ${err.message}` : 'Grader call failed.';
        return { error: provider.lastError };
      }
    },
  };
  return provider;
}
