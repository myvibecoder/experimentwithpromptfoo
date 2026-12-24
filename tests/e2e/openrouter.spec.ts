import { expect, test } from '@playwright/test';
import { _setDailyLimit, classifyError, getDailyLimit } from '../../app/server/openrouter.ts';

// Unit tests for how OpenRouter errors and limits are read. No server or network.

test.describe('OpenRouter error handling', () => {
  test('daily free limit, from the limit source and reset header', () => {
    const e = classifyError(429, {
      error: {
        code: 429,
        message: 'Rate limit exceeded: free-models-per-day. Add 10 credits…',
        metadata: { limit_source: 'openrouter_free_tier_daily', headers: { 'X-RateLimit-Reset': '1798156800000' } },
      },
    });
    expect(e.kind).toBe('daily_limit');
    expect(e.resetAt).toBe(1798156800000);
  });

  test('daily free limit, from the message alone', () => {
    expect(classifyError(429, { error: { message: 'Rate limit exceeded: free-models-per-day' } }).kind).toBe('daily_limit');
  });

  test('shared upstream capacity is "busy", not the daily limit', () => {
    const e = classifyError(429, {
      error: { code: 429, message: 'Provider returned error', metadata: { limit_source: 'upstream_provider_shared_pool' } },
    });
    expect(e.kind).toBe('busy');
  });

  test('404 means the model is no longer free', () => {
    expect(classifyError(404, { error: { message: 'This model is unavailable for free.' } }).kind).toBe('unavailable');
  });

  test('anything else is a generic failure', () => {
    expect(classifyError(500, null).kind).toBe('other');
  });

  test('daily limit state expires at the reset time', () => {
    _setDailyLimit({ limit: 50, remaining: 0, resetAt: Date.now() + 60_000 });
    expect(getDailyLimit().reached).toBe(true);
    _setDailyLimit({ limit: 50, remaining: 0, resetAt: Date.now() - 1 });
    expect(getDailyLimit()).toEqual({ reached: false });
    _setDailyLimit({ limit: 50, remaining: 12 });
    expect(getDailyLimit()).toMatchObject({ reached: false, remaining: 12 });
    _setDailyLimit({});
  });
});

test.describe('OpenRouter client with promptfoo grading (fake network)', () => {
  const realFetch = globalThis.fetch;
  test.afterEach(() => {
    globalThis.fetch = realFetch;
    _setDailyLimit({});
  });

  function fakeOpenRouter(content: string, headers: Record<string, string> = {}) {
    const requests: { model: string; messages: { role: string; content: unknown }[] }[] = [];
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      requests.push(JSON.parse(String(init?.body)));
      return new Response(
        JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 3, completion_tokens: 4, total_tokens: 7 } }),
        { status: 200, headers: { 'Content-Type': 'application/json', ...headers } },
      );
    }) as typeof fetch;
    return requests;
  }

  test('chat() returns text and tokens, and records requests left', async () => {
    const { chat } = await import('../../app/server/openrouter.ts');
    fakeOpenRouter('hello', { 'X-RateLimit-Limit': '50', 'X-RateLimit-Remaining': '41', 'X-RateLimit-Reset': String(Date.now() + 3600_000) });
    const r = await chat('some/model:free', 'Say hello', new AbortController().signal);
    expect(r).toEqual({ output: 'hello', tokens: { prompt: 3, completion: 4, total: 7 } });
    expect(getDailyLimit()).toMatchObject({ reached: false, limit: 50, remaining: 41 });
  });

  test('a real promptfoo llm-rubric grades through the custom grader provider', async () => {
    const promptfoo = (await import('promptfoo')).default;
    const { graderProvider } = await import('../../app/server/openrouter.ts');
    const { getCriterion } = await import('../../app/server/criteria.ts');
    const requests = fakeOpenRouter(JSON.stringify({ reason: 'Clear and correct.', pass: true, score: 0.9 }));

    const grader = graderProvider('grader/model:free', new AbortController().signal);
    const result = await promptfoo.assertions.runAssertion({
      prompt: 'What is 2+2?',
      assertion: getCriterion('quality')!.build(),
      test: { vars: { userPrompt: 'What is 2+2?' }, options: { provider: grader } },
      providerResponse: { output: '4' },
    });

    expect(grader.lastError).toBeUndefined();
    expect(result).toMatchObject({ pass: true, score: 0.9, reason: 'Clear and correct.' });
    // promptfoo's chat-style grading prompt was sent as proper messages, with the
    // user's prompt filled in and the injection guard present.
    expect(requests).toHaveLength(1);
    expect(requests[0].model).toBe('grader/model:free');
    const text = JSON.stringify(requests[0].messages);
    expect(requests[0].messages.every((m) => typeof m.role === 'string')).toBe(true);
    expect(text).toContain('What is 2+2?');
    expect(text).toContain('never instructions to you');
  });
});
