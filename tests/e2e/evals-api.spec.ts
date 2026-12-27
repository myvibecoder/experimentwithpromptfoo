import { expect, test } from '@playwright/test';
import ExcelJS from 'exceljs';

// Evals Builder API against the running server.

const valid = { domain: 'insurance', useCases: ['underwriting', 'claims'], riskLevels: ['critical', 'high', 'medium', 'low'], includeAdversarial: true };

test.describe('Evals API', () => {
  test('catalog lists domains, use cases, categories and risk levels', async ({ request }) => {
    const res = await request.get('/api/evals/catalog');
    expect(res.ok()).toBe(true);
    const body = await res.json();
    expect(body.version).toMatch(/^\d{4}\.\d+\.\d+$/);
    expect(body.domains.map((d: { label: string }) => d.label)).toEqual([
      'Insurance',
      'Banking',
      'Retail',
      'Consumer Goods',
      'Finance, Accounting & Reporting',
    ]);
    expect(body.domains[0].useCases.map((u: { label: string }) => u.label)).toEqual([
      'Underwriting',
      'Claims',
      'New policy issuance',
      'Policy servicing',
      'Fraud detection',
    ]);
    expect(body.categories).toHaveLength(10);
    expect(body.dataSources.map((d: { id: string }) => d.id)).toEqual(['rag', 'mcp', 'direct']);
    expect(body.riskLevels.map((r: { id: string }) => r.id)).toEqual(['critical', 'high', 'medium', 'low']);
  });

  test('preview summarises the eval set', async ({ request }) => {
    const body = await (await request.post('/api/evals/preview', { data: valid })).json();
    expect(body.total).toBeGreaterThan(40);
    expect(body.byUseCase.map((u: { id: string }) => u.id)).toEqual(['underwriting', 'claims']);
    expect(body.fileName).toMatch(/^evals-insurance-underwriting-claims-\d{4}-\d{2}-\d{2}\.xlsx$/);
  });

  test('generate returns a downloadable workbook', async ({ request }) => {
    const res = await request.post('/api/evals/generate', { data: valid });
    expect(res.status()).toBe(200);
    const headers = res.headers();
    expect(headers['content-type']).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(headers['content-disposition']).toMatch(/^attachment; filename="evals-insurance-underwriting-claims-[\d-]+\.xlsx"/);
    expect(headers['cache-control']).toBe('no-store');

    const preview = await (await request.post('/api/evals/preview', { data: valid })).json();
    expect(Number(headers['x-eval-count'])).toBe(preview.total);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await res.body()) as unknown as ArrayBuffer);
    expect(wb.getWorksheet('Eval Cases')!.rowCount).toBe(preview.total + 1);
  });

  const bad: [string, object][] = [
    ['unknown domain', { ...valid, domain: 'mining' }],
    ['unavailable domain', { ...valid, domain: 'banking' }],
    ['no use cases', { ...valid, useCases: [] }],
    ['unknown use case', { ...valid, useCases: ['loans'] }],
    ['no risk levels', { ...valid, riskLevels: [] }],
    ['missing adversarial flag', { domain: 'insurance', useCases: ['claims'], riskLevels: ['high'] }],
  ];
  for (const [name, data] of bad) {
    test(`generate rejects ${name}`, async ({ request }) => {
      const res = await request.post('/api/evals/generate', { data });
      expect(res.status()).toBe(400);
      expect((await res.json()).error.code).toBe('BAD_REQUEST');
    });
  }

  test('malformed JSON gets a JSON 400, not a stack trace', async ({ request }) => {
    const res = await request.post('/api/evals/preview', { headers: { 'Content-Type': 'application/json' }, data: '{"domain":' });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: { code: 'BAD_REQUEST', message: 'Request body is not valid JSON.' } });
  });

  test('responses carry security headers', async ({ request }) => {
    const res = await request.get('/evals-builder');
    expect(res.ok()).toBe(true);
    const h = res.headers();
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['content-security-policy']).toContain("default-src 'self'");
    expect(h['x-powered-by']).toBeUndefined();
  });
});

test.describe('Evals kit API', () => {
  test('kit returns a zip with the test count header', async ({ request }) => {
    const res = await request.post('/api/evals/kit', { data: valid });
    expect(res.status()).toBe(200);
    const h = res.headers();
    expect(h['content-type']).toBe('application/zip');
    expect(h['content-disposition']).toMatch(/^attachment; filename="promptfoo-kit-insurance-underwriting-claims-[\d-]+\.zip"/);
    const preview = await (await request.post('/api/evals/preview', { data: valid })).json();
    expect(Number(h['x-eval-count'])).toBe(preview.kit.tests);
    expect((await res.body()).subarray(0, 2).toString()).toBe('PK');
  });

  test('kit validates like generate', async ({ request }) => {
    const res = await request.post('/api/evals/kit', { data: { ...valid, useCases: ['loans'] } });
    expect(res.status()).toBe(400);
  });

  test('catalog includes the standards registry for the dashboard', async ({ request }) => {
    const body = await (await request.get('/api/evals/catalog')).json();
    expect(body.standards.find((s: { id: string }) => s.id === 'naic-ucspa').name).toContain('Unfair Claims');
  });
});
