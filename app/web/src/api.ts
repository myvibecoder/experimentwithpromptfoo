import type {
  CriterionInfo,
  ErrorCode,
  ErrorResponse,
  ModelInfo,
  RunRequest,
  RunResponse,
} from '../../shared/types.ts';

export class ApiError extends Error {
  constructor(
    public code: ErrorCode | 'NETWORK',
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: globalThis.Response;
  try {
    res = await fetch(url, init);
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError('NETWORK', 'Could not reach the server.');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ErrorResponse | null;
    throw new ApiError(body?.error.code ?? 'INTERNAL', body?.error.message ?? `Request failed (${res.status}).`);
  }
  return (await res.json()) as T;
}

export const getModels = (signal?: AbortSignal) => request<ModelInfo[]>('/api/models', { signal });
export const getCriteria = (signal?: AbortSignal) => request<CriterionInfo[]>('/api/criteria', { signal });

export const runEval = (body: RunRequest, signal: AbortSignal) =>
  request<RunResponse>('/api/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
