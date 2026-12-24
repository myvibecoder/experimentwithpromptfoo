import type { ModelInfo, ModelStatus } from '../shared/types.ts';
import { isMock } from './config.ts';

interface ModelDef {
  id: string; // OpenRouter model slug
  label: string;
  description: string;
}

// The allow-list. Only these can be run, so nobody can pick a paid model.
const LIVE_MODELS: ModelDef[] = [
  {
    id: 'nvidia/nemotron-3.5-super-vl:free',
    label: 'Nemotron 3.5 Super',
    description: 'NVIDIA · open-weight · free',
  },
  {
    id: 'nvidia/nemotron-3.5-lightning:free',
    label: 'Nemotron 3.5 Lightning',
    description: 'NVIDIA · open-weight · free · faster',
  },
  { id: 'z-ai/glm-5.3:free', label: 'GLM 5.3', description: 'Z.ai · open-weight · free' },
  {
    id: 'google/gemma-4-31b-it:free',
    label: 'Gemma 4 31B',
    description: 'Google · open-weight · free',
  },
];

// Deterministic stand-ins used when MOCK_LLM=1 (tests and offline work).
const MOCK_MODELS: ModelDef[] = [
  { id: 'mock/echo', label: 'Mock Echo', description: 'Test model · instant reply' },
  { id: 'mock/slow', label: 'Mock Slow', description: 'Test model · replies after 4s' },
  { id: 'mock/busy', label: 'Mock Busy', description: 'Test model · always rate-limited' },
];

const MODELS = isMock ? MOCK_MODELS : LIVE_MODELS;

const status = new Map<string, ModelStatus>(
  MODELS.map((m) => [m.id, isMock ? (m.id === 'mock/busy' ? 'busy' : 'available') : 'unknown']),
);

export function listModels(): ModelInfo[] {
  return MODELS.map((m) => ({ ...m, status: status.get(m.id) ?? 'unknown' }));
}

export function isAllowedModel(id: string): boolean {
  return MODELS.some((m) => m.id === id);
}

export function setModelStatus(id: string, s: ModelStatus): void {
  if (status.has(id)) status.set(id, s);
}

/** Classify an OpenRouter error message into a model status. */
export function statusFromError(message: string): ModelStatus {
  if (/\b429\b|rate.?limit|overloaded|too many requests/i.test(message)) return 'busy';
  if (/\b404\b|not found|unavailable|no endpoints/i.test(message)) return 'unavailable';
  return 'unknown';
}

/**
 * Send one tiny request to each live model and record whether it answers.
 * Free OpenRouter models are often rate-limited; the UI warns about busy ones.
 * With onlyUnhealthy, only models not currently "available" are checked, so a
 * busy model is picked up again soon after it recovers.
 */
export async function probeModels(
  apiKey: string | undefined,
  { onlyUnhealthy = false }: { onlyUnhealthy?: boolean } = {},
): Promise<void> {
  if (isMock || !apiKey) return;
  const targets = onlyUnhealthy ? MODELS.filter((m) => status.get(m.id) !== 'available') : MODELS;
  await Promise.all(
    targets.map(async (m) => {
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: m.id,
            max_tokens: 50,
            messages: [{ role: 'user', content: 'Reply with: ok' }],
          }),
          signal: AbortSignal.timeout(30_000),
        });
        status.set(
          m.id,
          res.ok ? 'available' : res.status === 429 ? 'busy' : res.status === 404 ? 'unavailable' : 'unknown',
        );
      } catch {
        status.set(m.id, 'unknown');
      }
    }),
  );
}
