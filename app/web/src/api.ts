import type {
  CriterionInfo,
  ErrorCode,
  ErrorResponse,
  ModelInfo,
  RunRequest,
  RunResponse,
  StatusResponse,
} from '../../shared/types.ts';
import type { CatalogInfo, EvalSetPreview, EvalSetRequest } from '../../shared/evals.ts';

export class ApiError extends Error {
  constructor(
    public code: ErrorCode | 'NETWORK',
    message: string,
    /** Epoch ms; set for DAILY_LIMIT. */
    public resetAt?: number,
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
    throw new ApiError(
      body?.error.code ?? 'INTERNAL',
      body?.error.message ?? `Request failed (${res.status}).`,
      body?.error.resetAt,
    );
  }
  return (await res.json()) as T;
}

export const getModels = (signal?: AbortSignal) => request<ModelInfo[]>('/api/models', { signal });
export const getStatus = (signal?: AbortSignal) => request<StatusResponse>('/api/status', { signal });
export const getCriteria = (signal?: AbortSignal) => request<CriterionInfo[]>('/api/criteria', { signal });

export const runEval = (body: RunRequest, signal: AbortSignal) =>
  request<RunResponse>('/api/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

// Evals Builder

export const getCatalog = (signal?: AbortSignal) => request<CatalogInfo>('/api/evals/catalog', { signal });

export const previewEvalSet = (body: EvalSetRequest, signal: AbortSignal) =>
  request<EvalSetPreview>('/api/evals/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

export interface GeneratedFile {
  blob: Blob;
  fileName: string;
  evalCount: number;
}

/** Asks the server to build a file and returns it as a Blob, ready to save. */
export const generateEvalSet = (body: EvalSetRequest, signal: AbortSignal) => download('/api/evals/generate', body, signal);

/** The promptfoo test kit (.zip). */
export const generateKit = (body: EvalSetRequest, signal: AbortSignal) => download('/api/evals/kit', body, signal);

async function download(url: string, body: EvalSetRequest, signal: AbortSignal): Promise<GeneratedFile> {
  let res: globalThis.Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError('NETWORK', 'Could not reach the server.');
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as ErrorResponse | null;
    throw new ApiError(err?.error.code ?? 'INTERNAL', err?.error.message ?? `Request failed (${res.status}).`);
  }
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'download';
  return { blob: await res.blob(), fileName, evalCount: Number(res.headers.get('X-Eval-Count') ?? 0) };
}
