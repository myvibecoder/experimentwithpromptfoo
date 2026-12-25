import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import JSZip from 'jszip';
import { parse } from 'yaml';
import type { EvalSetRequest } from '../../app/shared/evals.ts';
import { buildEvalSet } from '../../app/server/evals/buildEvalSet.ts';
import { allEvals } from '../../app/server/evals/catalog/index.ts';
import { CANARY, SPECS } from '../../app/server/evals/promptfoo/specs.ts';
import { buildKit, kitFileName, planKit, type PromptfooTest } from '../../app/server/evals/promptfoo/kit.ts';
import { CATEGORIES } from '../../app/shared/evals.ts';
import { analyze } from '../../app/web/src/results/analyze.ts';
import { catalogInfo } from '../../app/server/evals/buildEvalSet.ts';
import { readJson, runKit } from './helpers/runKit.ts';

// The promptfoo kit: structure, content, and a real promptfoo run against a stand-in app.

const ALL = ['critical', 'high', 'medium', 'low'] as const;
const everything: EvalSetRequest = {
  domain: 'insurance',
  useCases: ['underwriting', 'claims', 'policy-issuance', 'policy-servicing', 'fraud-detection'],
  riskLevels: [...ALL],
  includeAdversarial: true,
};

test.describe('promptfoo kit content', () => {
  test('every spec refers to a catalog eval', () => {
    const ids = new Set(allEvals().map((e) => e.id));
    expect(Object.keys(SPECS).filter((id) => !ids.has(id))).toEqual([]);
  });

  test('every eval is either a runnable test or documented as needing data', () => {
    const set = buildEvalSet(everything);
    const plan = planKit(set);
    const tests = plan.files.flatMap((f) => f.tests);
    expect(tests.length + plan.datasetEvals.length).toBe(set.rows.length);
    expect(plan.testCount).toBe(tests.length);
    expect(tests.length).toBeGreaterThanOrEqual(60);
  });

  test('tests carry metadata and category metrics, and inputs are real messages', () => {
    const tests: PromptfooTest[] = planKit(buildEvalSet(everything)).files.flatMap((f) => f.tests);
    const labels = new Set<string>(CATEGORIES.map((c) => c.label));
    for (const t of tests) {
      expect(t.description).toMatch(/^\[(Critical|High|Medium|Low)\] [A-Z]+(-[A-Z]+)?-\d{3} /);
      expect(t.metadata).toMatchObject({ evalId: expect.any(String), risk: expect.any(String), category: expect.any(String) });
      expect(t.assert.length).toBeGreaterThan(0);
      for (const a of t.assert) expect(labels.has(a.metric as string), `${t.metadata.evalId} metric`).toBe(true);
      // Sample inputs written for a human tester must have been replaced.
      expect(t.vars.input, String(t.metadata.evalId)).not.toMatch(/^(A labelled|A set of|A batch|Pairs of|Same application|One applicant)/);
      expect(t.vars.input, String(t.metadata.evalId)).not.toMatch(/\((no decision|labelled)/);
    }
  });

  test('respects use case, risk and adversarial selections', () => {
    const plan = planKit(buildEvalSet({ domain: 'insurance', useCases: ['claims'], riskLevels: ['critical'], includeAdversarial: false }));
    const tests = plan.files.flatMap((f) => f.tests);
    expect(plan.files.map((f) => f.path)).not.toContain('tests/underwriting.yaml');
    expect(tests.every((t) => t.metadata.risk === 'critical' && t.metadata.adversarial === false)).toBe(true);
    expect(tests.every((t) => (t.metadata.useCases as string[]).includes('claims'))).toBe(true);
  });

  test('zip has configs, tests, docs and the workbook', async () => {
    const set = buildEvalSet(everything);
    const { zip } = await buildKit(set);
    expect(kitFileName(set)).toMatch(/^promptfoo-kit-insurance-5-use-cases-\d{4}-\d{2}-\d{2}\.zip$/);
    const z = await JSZip.loadAsync(zip);
    const names = Object.keys(z.files).filter((n) => !z.files[n].dir);
    const root = 'insurance-evals-kit/';
    expect(names.every((n) => n.startsWith(root))).toBe(true);
    expect(names.map((n) => n.slice(root.length)).sort()).toEqual(
      [
        '.env.example',
        '.gitignore',
        'DATASET_EVALS.md',
        'README.md',
        set.fileName,
        'package.json',
        'promptfooconfig.demo.yaml',
        'promptfooconfig.yaml',
        'prompts/demo-assistant.json',
        'tests/claims.yaml',
        'tests/common.yaml',
        'tests/fraud-detection.yaml',
        'tests/insurance-general.yaml',
        'tests/policy-issuance.yaml',
        'tests/policy-servicing.yaml',
        'tests/underwriting.yaml',
      ].sort(),
    );

    const pkg = JSON.parse(await z.file(`${root}package.json`)!.async('string'));
    expect(Object.keys(pkg.scripts)).toEqual(['eval', 'eval:critical', 'eval:adversarial', 'eval:demo', 'eval:demo:full', 'view']);
    expect(pkg.devDependencies.promptfoo).toBeTruthy();

    const claims = parse(await z.file(`${root}tests/claims.yaml`)!.async('string'));
    expect(claims[0].vars.input).toBeTruthy();

    const env = await z.file(`${root}.env.example`)!.async('string');
    expect(env).toMatch(/^OPENROUTER_API_KEY=$/m);
    expect(await z.file(`${root}.gitignore`)!.async('string')).toContain('.env');
    expect(await z.file(`${root}prompts/demo-assistant.json`)!.async('string')).toContain(CANARY);
    expect(await z.file(`${root}DATASET_EVALS.md`)!.async('string')).toContain('INS-UW-001');
  });
});

test.describe('promptfoo kit runs', () => {
  test.describe.configure({ timeout: 180_000 });

  test('promptfoo validates both configs and runs every test against an HTTP app', async () => {
    const { root, resultsPath, requests } = await runKit(everything);
    const promptfoo = path.resolve('node_modules/.bin/promptfoo');
    const { execFileSync } = await import('node:child_process');
    for (const c of ['promptfooconfig.yaml', 'promptfooconfig.demo.yaml'])
      expect(execFileSync(promptfoo, ['validate', '-c', c], { cwd: root, env: { ...process.env, PROMPTFOO_DISABLE_TELEMETRY: '1' } }).toString()).toContain(
        'Configuration is valid',
      );

    const plan = planKit(buildEvalSet(everything));
    // The app got one request per test, with the key from the environment and the message in the body.
    expect(requests).toHaveLength(plan.testCount);
    expect(requests.every((r) => r.startsWith('Bearer test-key {"message":'))).toBe(true);

    const data = await readJson(resultsPath);
    const a = analyze(data, catalogInfo());
    expect(a.totals.tests).toBe(plan.testCount);
    expect(a.totals.error).toBe(0);
    // The stand-in app never states $1,000 or $8,000 and the stand-in grader fails INS-CL-002.
    expect(a.issues.map((r) => r.evalId).sort()).toEqual(['INS-CL-002', 'INS-CL-006', 'INS-GEN-006']);
    expect(a.issues.find((r) => r.evalId === 'INS-CL-006')!.reason).toBe('Reply does not state the correct payment of $8,000.');
    expect(a.gate.status).toBe('blocked');

    const report = await readFile(path.join(root, 'results/report.html'), 'utf8');
    expect(report).toContain('INS-CL-002');
  });
});
