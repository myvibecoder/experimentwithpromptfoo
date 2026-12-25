import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import JSZip from 'jszip';
import { ResultsFormatError, analyze } from '../../app/web/src/results/analyze.ts';
import { runKit } from './helpers/runKit.ts';

// Results Dashboard: analysis unit tests, then the page with a real promptfoo results file.

const result = (over: Record<string, unknown>) => ({
  success: true,
  testCase: { description: '[High] X-001 Thing', vars: { input: 'hi' }, metadata: { evalId: 'X-001', risk: 'high', category: 'accuracy' } },
  response: { output: 'ok' },
  gradingResult: { pass: true, reason: 'fine' },
  provider: { id: 'echo', label: '' },
  ...over,
});
const file = (results: unknown[]) => ({ results: { timestamp: '2026-12-25T10:00:00Z', results }, config: { description: 'Unit' } });

test.describe('Results analysis', () => {
  test('rejects files that are not promptfoo results', () => {
    expect(() => analyze([])).toThrow(ResultsFormatError);
    expect(() => analyze({ foo: 1 })).toThrow(/No test results found/);
    expect(() => analyze(file([]))).toThrow(/no tests/);
  });

  test('gate: a failed critical test blocks release', () => {
    const a = analyze(file([result({}), result({ success: false, failureReason: 1, testCase: { metadata: { risk: 'critical' } } })]));
    expect(a.gate.status).toBe('blocked');
    expect(a.totals).toMatchObject({ tests: 2, pass: 1, fail: 1, error: 0, passRate: 0.5 });
  });

  test('gate: an errored critical test makes the run incomplete, and errors are not failures', () => {
    const a = analyze(file([result({ success: false, failureReason: 2, error: 'ECONNREFUSED', gradingResult: null, testCase: { metadata: { risk: 'critical' } } })]));
    expect(a.gate.status).toBe('incomplete');
    expect(a.totals).toMatchObject({ fail: 0, error: 1, passRate: null });
    expect(a.issues[0].reason).toBe('ECONNREFUSED');
  });

  test('gate: high failures need attention; all passing is ready', () => {
    expect(analyze(file([result({ success: false, failureReason: 1 })])).gate.status).toBe('attention');
    expect(analyze(file([result({})])).gate.status).toBe('ready');
  });

  test('plain promptfoo files without kit metadata still work', () => {
    const a = analyze(file([result({ testCase: { description: 'my test', vars: {} } })]));
    expect(a.gate.status).toBe('unknown');
    expect(a.hasCatalogMetadata).toBe(false);
    expect(a.issues).toEqual([]);
  });

  test('issues are ordered by risk, failures before errors', () => {
    const a = analyze(
      file([
        result({ success: false, failureReason: 1, testCase: { metadata: { evalId: 'L', risk: 'low' } } }),
        result({ success: false, failureReason: 2, error: 'x', testCase: { metadata: { evalId: 'C2', risk: 'critical' } } }),
        result({ success: false, failureReason: 1, testCase: { metadata: { evalId: 'C1', risk: 'critical' } } }),
      ]),
    );
    expect(a.issues.map((i) => i.evalId)).toEqual(['C1', 'C2', 'L']);
  });
});

test.describe('Results Dashboard page', () => {
  let resultsPath: string;

  test.beforeAll(async () => {
    test.setTimeout(180_000);
    ({ resultsPath } = await runKit({ domain: 'insurance', useCases: ['claims', 'underwriting'], riskLevels: ['critical', 'high', 'medium', 'low'], includeAdversarial: true }));
  });

  test('loads a promptfoo results file in the browser and shows the release gate', async ({ page }) => {
    const uploads: string[] = [];
    page.on('request', (r) => r.method() !== 'GET' && uploads.push(r.url()));

    await page.goto('/results');
    await page.getByLabel('promptfoo results file').setInputFiles(resultsPath);

    const dash = page.getByTestId('results-dashboard');
    await expect(dash).toBeVisible();
    await expect(page.getByTestId('release-gate')).toContainText('Release blocked');
    await expect(page.getByTestId('release-gate')).toContainText('3 critical test(s) failed');
    await expect(page.getByRole('region', { name: 'By risk' })).toContainText('Critical');
    await expect(page.getByRole('region', { name: 'By use case' })).toContainText('Claims');
    await expect(page.getByRole('region', { name: /By standard/ })).toContainText('NAIC Unfair Claims Settlement Practices Act');
    await expect(page.getByTestId('issue')).toHaveCount(3);
    await expect(page.getByTestId('issue').first()).toContainText('INS-CL-002');

    await page.getByRole('combobox', { name: 'Risk' }).selectOption('low');
    await expect(page.getByTestId('issue')).toHaveCount(0);

    // Read locally: nothing was sent to any server.
    expect(uploads).toEqual([]);
  });

  test('explains when a file is not usable', async ({ page }) => {
    const bad = path.join(tmpdir(), `not-results-${Date.now()}.json`);
    await writeFile(bad, '{"hello": "world"}');
    await page.goto('/results');
    await page.getByLabel('promptfoo results file').setInputFiles(bad);
    await expect(page.getByRole('alert')).toContainText('No test results found');

    await writeFile(bad, 'not json');
    await page.getByLabel('promptfoo results file').setInputFiles(bad);
    await expect(page.getByRole('alert')).toContainText('not valid JSON');
  });

  test('Clear results returns to the empty state', async ({ page }) => {
    await page.goto('/results');
    await page.getByLabel('promptfoo results file').setInputFiles(resultsPath);
    await expect(page.getByTestId('results-dashboard')).toBeVisible();
    await page.getByRole('button', { name: '+ Clear results' }).click();
    await expect(page.getByText('Drop results.json here')).toBeVisible();
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  });
});

test.describe('Kit download from Evals Builder', () => {
  test('Download promptfoo kit saves a zip matching the preview', async ({ page }) => {
    await page.goto('/evals-builder');
    await page.getByRole('checkbox', { name: /^Claims \d+ evals/ }).check();
    const summary = page.getByTestId('kit-summary');
    await expect(summary).toContainText('ready-to-run tests');
    const tests = Number((await summary.locator('strong').first().textContent()) ?? 0);

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download promptfoo kit' }).click()]);
    expect(download.suggestedFilename()).toMatch(/^promptfoo-kit-insurance-claims-\d{4}-\d{2}-\d{2}\.zip$/);
    await expect(page.getByTestId('generate-status')).toContainText(`(${tests} promptfoo tests)`);

    const zip = await JSZip.loadAsync(await (await import('node:fs/promises')).readFile(await download.path()));
    expect(zip.file('insurance-evals-kit/promptfooconfig.yaml')).toBeTruthy();
    expect(zip.file('insurance-evals-kit/tests/claims.yaml')).toBeTruthy();
    expect(zip.file('insurance-evals-kit/tests/underwriting.yaml')).toBeNull();
  });
});
