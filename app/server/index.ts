import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { LIMITS, type ErrorCode, type RunRequest } from '../shared/types.ts';
import { config, isMock } from './config.ts';
import { CRITERIA, getCriterion, listCriteria } from './criteria.ts';
import { isAllowedModel, listModels } from './models.ts';
import { getDailyLimit } from './openrouter.ts';
import { RunError, runEval } from './runEval.ts';

const app = express();
app.use(express.json({ limit: '64kb' }));

// Log only metadata: never the prompt or the model's answer.
app.use((req, res, next) => {
  const started = Date.now();
  res.on('finish', () => {
    const model = req.path === '/api/run' ? ` model=${(req.body as RunRequest)?.modelId}` : '';
    console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - started}ms${model}`);
  });
  next();
});

const criterionOrder = (id: unknown) => {
  const i = CRITERIA.findIndex((c) => c.id === id);
  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
};

function sendError(res: Response, status: number, code: ErrorCode, message: string, resetAt?: number) {
  res.status(status).json({ error: { code, message, ...(resetAt ? { resetAt } : {}) } });
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, mock: isMock });
});

app.get('/api/models', (_req, res) => {
  res.json(listModels());
});

app.get('/api/criteria', (_req, res) => {
  res.json(listCriteria());
});

// The key's free daily allowance, as last reported by OpenRouter. Costs no request.
app.get('/api/status', (_req, res) => {
  const { reached, remaining, limit, resetAt } = getDailyLimit();
  res.json({ dailyLimit: { reached, remaining, limit, resetAt } });
});

app.post('/api/run', async (req: Request, res: Response) => {
  const body = req.body as Partial<RunRequest> | undefined;
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  const modelId = typeof body?.modelId === 'string' ? body.modelId : '';
  // De-duplicated and in the registry's order, so score cards always appear in the same order.
  const requested = Array.isArray(body?.criteria) ? new Set(body.criteria) : new Set<unknown>();
  const criteria = [...requested].sort((a, b) => criterionOrder(a) - criterionOrder(b)) as string[];

  if (!prompt) return sendError(res, 400, 'BAD_REQUEST', 'Enter a prompt.');
  if (prompt.length > LIMITS.maxPromptChars)
    return sendError(res, 400, 'BAD_REQUEST', `Prompt is longer than ${LIMITS.maxPromptChars} characters.`);
  if (!isAllowedModel(modelId)) return sendError(res, 400, 'BAD_REQUEST', 'Unknown model.');
  if (criteria.length === 0) return sendError(res, 400, 'BAD_REQUEST', 'Pick at least one criterion.');
  if (criteria.length > LIMITS.maxCriteria || !criteria.every((c) => typeof c === 'string' && getCriterion(c)))
    return sendError(res, 400, 'BAD_REQUEST', 'Unknown criterion.');
  if (!isMock && !config.apiKey)
    return sendError(res, 500, 'INTERNAL', 'OPENROUTER_API_KEY is not set on the server.');
  const daily = getDailyLimit();
  if (daily.reached)
    return sendError(res, 429, 'DAILY_LIMIT', 'Your OpenRouter key has used its free requests for today.', daily.resetAt);

  // Abort the work if the browser cancels or we hit the time limit.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);
  res.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });

  try {
    const result = await runEval(prompt, modelId, criteria, controller.signal);
    if (!res.headersSent) res.json(result);
  } catch (err) {
    if (res.headersSent || res.destroyed) return;
    if (err instanceof RunError) {
      const status = { MODEL_BUSY: 503, MODEL_UNAVAILABLE: 502, DAILY_LIMIT: 429, TIMEOUT: 504, INTERNAL: 500 }[err.code];
      return sendError(res, status, err.code, err.message, err.resetAt);
    }
    console.error('run failed:', err instanceof Error ? err.message : err);
    sendError(res, 500, 'INTERNAL', 'Something went wrong running the evaluation.');
  } finally {
    clearTimeout(timer);
  }
});

app.use('/api', (_req, res) => sendError(res, 404, 'BAD_REQUEST', 'Not found.'));

// In production, serve the built UI from the same server.
if (process.env.NODE_ENV === 'production') {
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist');
  app.use(express.static(dist));
  app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// Bind to this computer only by default, so nobody else on the network can use the API key.
app.listen(config.port, config.host, () => {
  // No background model checks: every OpenRouter request counts against the free daily limit.
  console.log(`Playground API on http://${config.host}:${config.port}${isMock ? ' (mock models)' : ''}`);
});
