import promptfoo from 'promptfoo';
import type { ApiProvider } from 'promptfoo';
import { LIMITS, type CriterionScore, type RunResponse } from '../shared/types.ts';
import { config, isMock } from './config.ts';
import { getCriterion } from './criteria.ts';
import { setModelStatus, statusFromError } from './models.ts';

// Never write prompts or answers to promptfoo's on-disk cache.
promptfoo.cache.disableCache();

export class RunError extends Error {
  constructor(
    public code: 'MODEL_BUSY' | 'MODEL_UNAVAILABLE' | 'TIMEOUT' | 'INTERNAL',
    message: string,
  ) {
    super(message);
  }
}

const providerConfig = { temperature: 0, max_tokens: 2000, showThinking: false };
const providers = new Map<string, Promise<ApiProvider>>();

function getProvider(modelId: string): Promise<ApiProvider> {
  let p = providers.get(modelId);
  if (!p) {
    p = promptfoo.loadApiProvider(`openrouter:${modelId}`, { options: { config: providerConfig } });
    providers.set(modelId, p);
  }
  return p;
}

export async function runEval(
  prompt: string,
  modelId: string,
  criteria: string[],
  signal: AbortSignal,
): Promise<RunResponse> {
  if (isMock) return runMock(prompt, modelId, criteria, signal);

  const provider = await getProvider(modelId);
  const started = Date.now();
  const response = await provider.callApi(prompt, undefined, { abortSignal: signal });
  const latencyMs = Date.now() - started;

  if (signal.aborted) throw new RunError('TIMEOUT', 'Request was cancelled.');
  if (response.error || typeof response.output !== 'string') {
    const msg = String(response.error ?? 'The model returned no text.');
    const status = statusFromError(msg);
    if (status === 'busy') {
      setModelStatus(modelId, 'busy');
      throw new RunError('MODEL_BUSY', 'This model is rate-limited right now. Try another model.');
    }
    if (status === 'unavailable') {
      setModelStatus(modelId, 'unavailable');
      throw new RunError('MODEL_UNAVAILABLE', 'This model is not available on the free tier any more.');
    }
    throw new RunError('INTERNAL', 'The model call failed.');
  }
  setModelStatus(modelId, 'available');

  const output = response.output;
  const grader = { id: `openrouter:${config.graderModel}`, config: providerConfig };

  // Grade every criterion in parallel; one failing grader call doesn't sink the rest.
  const scores = await Promise.all(
    criteria.map(async (id): Promise<CriterionScore> => {
      const def = getCriterion(id)!;
      try {
        const result = await promptfoo.assertions.runAssertion({
          prompt,
          assertion: def.build(),
          test: { vars: { userPrompt: prompt }, options: { provider: grader } },
          providerResponse: { output },
          latencyMs,
        });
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
          error: err instanceof Error ? err.message.slice(0, 200) : 'Grading failed.',
        };
      }
    }),
  );

  return {
    output,
    modelId,
    latencyMs,
    tokens: {
      prompt: response.tokenUsage?.prompt,
      completion: response.tokenUsage?.completion,
      total: response.tokenUsage?.total,
    },
    scores,
  };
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
