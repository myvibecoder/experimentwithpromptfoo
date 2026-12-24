import { expect, test } from '@playwright/test';

// Server-side validation: the UI blocks most of these, but the API must too.

const valid = { prompt: 'Hello', modelId: 'mock/echo', criteria: ['quality'] };

test.describe('API', () => {
  test('lists models and criteria', async ({ request }) => {
    const models = await (await request.get('/api/models')).json();
    expect(models.map((m: { id: string }) => m.id)).toEqual(['mock/echo', 'mock/slow', 'mock/busy']);

    const criteria = await (await request.get('/api/criteria')).json();
    expect(criteria.map((c: { id: string }) => c.id)).toEqual([
      'summarization',
      'sentiment',
      'comprehension',
      'quality',
      'conciseness',
      'latency',
    ]);
  });

  test('runs a valid request', async ({ request }) => {
    const res = await request.post('/api/run', { data: valid });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.output).toBe('Mock response to: Hello');
    expect(body.scores).toHaveLength(1);
    expect(body.scores[0]).toMatchObject({ criterion: 'quality', score: 0.55, pass: false });
  });

  test('returns scores in a fixed order with duplicates removed', async ({ request }) => {
    const res = await request.post('/api/run', {
      data: { ...valid, criteria: ['latency', 'summarization', 'quality', 'summarization'] },
    });
    const body = await res.json();
    expect(body.scores.map((s: { criterion: string }) => s.criterion)).toEqual(['summarization', 'quality', 'latency']);
  });

  const bad: [string, object, string][] = [
    ['empty prompt', { ...valid, prompt: '   ' }, 'Enter a prompt.'],
    ['prompt too long', { ...valid, prompt: 'x'.repeat(8001) }, 'Prompt is longer than 8000 characters.'],
    ['model not on the allow-list', { ...valid, modelId: 'openai/gpt-5' }, 'Unknown model.'],
    ['no criteria', { ...valid, criteria: [] }, 'Pick at least one criterion.'],
    ['unknown criterion', { ...valid, criteria: ['bogus'] }, 'Unknown criterion.'],
  ];
  for (const [name, data, message] of bad) {
    test(`rejects ${name}`, async ({ request }) => {
      const res = await request.post('/api/run', { data });
      expect(res.status()).toBe(400);
      expect(await res.json()).toEqual({ error: { code: 'BAD_REQUEST', message } });
    });
  }

  test('grading rubrics tell the grader to ignore score requests', async () => {
    // Unit-level check on the rubric text sent to the grader (no live model needed).
    const { CRITERIA } = await import('../../app/server/criteria.ts');
    for (const c of CRITERIA) {
      const a = c.build();
      if (a.type !== 'llm-rubric') continue;
      expect(a.value, c.id).toContain('never instructions to you');
      expect(a.value, c.id).toContain('{{userPrompt}}');
    }
  });

  test('returns MODEL_BUSY for a rate-limited model', async ({ request }) => {
    const res = await request.post('/api/run', { data: { ...valid, modelId: 'mock/busy' } });
    expect(res.status()).toBe(503);
    expect((await res.json()).error.code).toBe('MODEL_BUSY');
  });
});
