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
  { id: 'mock/limit', label: 'Mock Daily Limit', description: 'Test model · key out of free requests' },
];

const MODELS = isMock ? MOCK_MODELS : LIVE_MODELS;

// Status is learned only from real runs: the app never sends a request just to
// check a model, because every request counts against the free daily limit.
// A "busy" mark expires after BUSY_TTL_MS so the model shows as worth trying again.
const BUSY_TTL_MS = 5 * 60_000;

interface Seen {
  status: ModelStatus;
  at: number;
}

const seen = new Map<string, Seen>(
  isMock ? [['mock/busy', { status: 'busy', at: Number.POSITIVE_INFINITY }]] : [],
);

function currentStatus(id: string): ModelStatus {
  if (isMock && !seen.has(id)) return 'available';
  const s = seen.get(id);
  if (!s) return 'unknown';
  if (s.status === 'busy' && Date.now() - s.at > BUSY_TTL_MS) return 'unknown';
  return s.status;
}

export function listModels(): ModelInfo[] {
  return MODELS.map((m) => ({ ...m, status: currentStatus(m.id) }));
}

export function isAllowedModel(id: string): boolean {
  return MODELS.some((m) => m.id === id);
}

/**
 * Record what a real run learned about a model. A daily-limit error says nothing
 * about the model (it's the key's allowance), so it leaves the status unchanged.
 */
export function recordModelResult(
  id: string,
  errorKind: 'daily_limit' | 'busy' | 'unavailable' | 'cancelled' | 'other' | null,
): void {
  if (!MODELS.some((m) => m.id === id)) return;
  if (errorKind === null) seen.set(id, { status: 'available', at: Date.now() });
  else if (errorKind === 'busy') seen.set(id, { status: 'busy', at: Date.now() });
  else if (errorKind === 'unavailable') seen.set(id, { status: 'unavailable', at: Date.now() });
}
