// Types shared by the server and the web UI.

export type ModelStatus = 'available' | 'busy' | 'unavailable' | 'unknown';

export interface ModelInfo {
  id: string;
  label: string;
  description: string;
  status: ModelStatus;
}

export interface CriterionInfo {
  id: string;
  label: string;
  description: string;
  /** True when scoring this criterion costs one grader request. */
  usesGrader: boolean;
}

export interface RunRequest {
  prompt: string;
  modelId: string;
  criteria: string[];
}

export interface CriterionScore {
  criterion: string;
  label: string;
  /** 0–1. Null when grading this criterion failed. */
  score: number | null;
  pass: boolean;
  reason: string;
  error?: string;
}

export interface RunResponse {
  output: string;
  modelId: string;
  latencyMs: number;
  tokens: { prompt?: number; completion?: number; total?: number };
  scores: CriterionScore[];
}

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'MODEL_BUSY'
  | 'MODEL_UNAVAILABLE'
  | 'DAILY_LIMIT'
  | 'TIMEOUT'
  | 'RATE_LIMITED'
  | 'INTERNAL';

export interface ErrorResponse {
  /** resetAt (epoch ms) is set for DAILY_LIMIT. */
  error: { code: ErrorCode; message: string; resetAt?: number };
}

export interface StatusResponse {
  dailyLimit: { reached: boolean; remaining?: number; limit?: number; resetAt?: number };
}

export const LIMITS = {
  maxPromptChars: 8000,
  maxCriteria: 6,
  passThreshold: 0.7,
} as const;
