import promptfoo from 'promptfoo';
import { LIMITS, type CriterionScore, type RunResponse } from '../shared/types.ts';
import { config, isMock } from './config.ts';
import { getCriterion } from './criteria.ts';
import { recordModelResult } from './models.ts';
import { chat, graderProvider, OpenRouterError } from './openrouter.ts';

// Never write prompts or answers to promptfoo's on-disk cache.
promptfoo.cache.disableCache();

export class RunError extends Error {
  constructor(
    public code: 'MODEL_BUSY' | 'MODEL_UNAVAILABLE' | 'DAILY_LIMIT' | 'TIMEOUT' | 'INTERNAL',
    message: string,
    public resetAt?: number,
  ) {
    super(message);
  }
}

function toRunError(err: unknown): RunError {
  if (!(err instanceof OpenRouterError)) return new RunError('INTERNAL', 'The model call failed.');
  switch (err.kind) {
    case 'daily_limit':
      return new RunError('DAILY_LIMIT', err.message, err.resetAt);
    case 'busy':
      return new RunError('MODEL_BUSY', err.message);
    case 'unavailable':
      return new RunError('MODEL_UNAVAILABLE', err.message);
    case 'cancelled':
      return new RunError('TIMEOUT', err.message);
    default:
      return new RunError('INTERNAL', err.message);
  }
}

export async function runEval(
  prompt: string,
  modelId: string,
  criteria: string[],
  signal: AbortSignal,
): Promise<RunResponse> {
  if (isMock) return runMock(prompt, modelId, criteria, signal);

  const started = Date.now();
  let answer;
  try {
    answer = await chat(modelId, prompt, signal);
    recordModelResult(modelId, null);
  } catch (err) {
    if (err instanceof OpenRouterError) recordModelResult(modelId, err.kind);
    throw toRunError(err);
  }
  const latencyMs = Date.now() - started;
  const output = answer.output;

  // Grade every criterion in parallel; one failing grader call doesn't sink the rest.
  const scores = await Promise.all(
    criteria.map(async (id): Promise<CriterionScore> => {
      const def = getCriterion(id)!;
      const grader = graderProvider(config.graderModel, signal);
      try {
        const result = await promptfoo.assertions.runAssertion({
          prompt,
          assertion: def.build(),
          test: { vars: { userPrompt: prompt }, options: { provider: grader } },
          providerResponse: { output },
          latencyMs,
        });
        if (grader.lastError) {
          return { criterion: id, label: def.label, score: null, pass: false, reason: '', error: grader.lastError };
        }
        return {
          criterion: id,
          label: def.label,
          score: typeof result.score === 'number' ? clamp01(result.score) : null,
          pass: Boolean(result.pass),
          reason: result.reason ?? '',
        };
      } catch (err) {
        return {
          criterion: id,
          label: def.label,
          score: null,
          pass: false,
          reason: '',
          error: grader.lastError ?? (err instanceof Error ? err.message.slice(0, 200) : 'Grading failed.'),
        };
      }
    }),
  );

  return { output, modelId, latencyMs, tokens: answer.tokens, scores };
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

// ---- Mock mode: deterministic, offline, used by the Playwright tests ----

const MOCK_SCORES: Record<string, number> = {
  summarization: 0.86,
  sentiment: 0.92,
  comprehension: 0.78,
  quality: 0.55,
  conciseness: 1,
  latency: 1,
};

async function runMock(
  prompt: string,
  modelId: string,
  criteria: string[],
  signal: AbortSignal,
): Promise<RunResponse> {
  if (modelId === 'mock/busy') {
    throw new RunError('MODEL_BUSY', 'This model is rate-limited right now. Try another model.');
  }
  if (modelId === 'mock/limit') {
    // Fixed reset time so tests can check how it's shown. Doesn't touch real limit state.
    throw new RunError('DAILY_LIMIT', 'Your OpenRouter key has used its free requests for today.', Date.UTC(2030, 0, 1));
  }
  const delay = modelId === 'mock/slow' ? config.mockSlowDelayMs : 150;
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, delay);
    signal.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new RunError('TIMEOUT', 'Request was cancelled.'));
    });
  });
  return {
    output: `Mock response to: ${prompt}`,
    modelId,
    latencyMs: delay,
    tokens: { prompt: 12, completion: 34, total: 46 },
    scores: criteria.map((id) => {
      const score = MOCK_SCORES[id] ?? 0.5;
      return {
        criterion: id,
        label: getCriterion(id)!.label,
        score,
        pass: score >= LIMITS.passThreshold,
        reason: `Mock grader reason for ${id}.`,
      };
    }),
  };
}
