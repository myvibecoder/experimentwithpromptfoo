import { expect, test } from '@playwright/test';
import ExcelJS from 'exceljs';
import type { EvalSetRequest } from '../../app/shared/evals.ts';
import {
  buildEvalSet,
  buildFileName,
  catalogInfo,
  catalogProblems,
  previewOf,
  validateRequest,
} from '../../app/server/evals/buildEvalSet.ts';
import { allEvals, listDomainDefinitions } from '../../app/server/evals/catalog/index.ts';
import { INSURANCE } from '../../app/server/evals/catalog/insurance.ts';
import { STANDARDS } from '../../app/server/evals/standards.ts';
import { RESULT_OPTIONS, SHEETS, buildWorkbook, evalColumn, safeText } from '../../app/server/evals/workbook.ts';
import { rateLimit } from '../../app/server/rateLimit.ts';

// Unit tests for the eval catalog, set assembly and workbook. No server needed.

const ALL_RISKS = ['critical', 'high', 'medium', 'low'] as const;
const base: EvalSetRequest = { domain: 'insurance', useCases: ['claims'], riskLevels: [...ALL_RISKS], includeAdversarial: true };
const fixedDate = new Date('2026-12-25T10:30:00Z');

test.describe('Eval catalog', () => {
  test('is internally consistent', () => {
    const problems = catalogProblems(allEvals(), listDomainDefinitions().flatMap((d) => d.useCases));
    expect(problems).toEqual([]);
  });

  test('covers the requested insurance use cases with enough depth', () => {
    const ids = INSURANCE.useCases.map((u) => u.id);
    expect(ids).toEqual(expect.arrayContaining(['underwriting', 'claims', 'policy-issuance']));
    for (const u of INSURANCE.useCases) {
      const categories = new Set(u.evals.map((e) => e.category));
      expect(categories.size, `${u.id} category spread`).toBeGreaterThanOrEqual(5);
      expect(u.evals.some((e) => e.risk === 'critical'), `${u.id} has critical evals`).toBe(true);
    }
  });

  test('every standard is cited and has an https link', () => {
    const cited = new Set(allEvals().flatMap((e) => e.standards));
    for (const s of STANDARDS) {
      expect(cited.has(s.id), `${s.id} is cited`).toBe(true);
      expect(s.url).toMatch(/^https:\/\//);
    }
  });

  test('catalog info lists industries, then business functions, with planned ones unavailable', () => {
    const info = catalogInfo();
    expect(info.domains.map((d) => [d.id, d.kind, d.available])).toEqual([
      ['insurance', 'industry', true],
      ['banking', 'industry', false],
      ['retail', 'industry', false],
      ['consumer-goods', 'industry', false],
      ['finance', 'function', true],
    ]);
    const claims = info.domains[0].useCases.find((u) => u.id === 'claims')!;
    const expected = allEvals().filter((e) => e.id.startsWith('COM-') || e.id.startsWith('INS-GEN-') || e.id.startsWith('INS-CL-'));
    expect(claims.evalCount).toBe(expected.length);
  });
});

test.describe('Request validation', () => {
  const cases: [string, unknown, string][] = [
    ['no body', null, 'Send a JSON body.'],
    ['unknown domain', { ...base, domain: 'mining' }, 'Unknown domain.'],
    ['planned domain', { ...base, domain: 'banking' }, 'not available yet'],
    ['no use cases', { ...base, useCases: [] }, 'Pick at least one use case.'],
    ['use case of another domain', { ...base, useCases: ['claims', 'loans'] }, 'Unknown use case'],
    ['non-string use case', { ...base, useCases: [1] }, 'Unknown use case'],
    ['too many use cases', { ...base, useCases: Array(21).fill('claims') }, 'Too many use cases.'],
    ['no risk levels', { ...base, riskLevels: [] }, 'Pick at least one risk level.'],
    ['unknown risk level', { ...base, riskLevels: ['severe'] }, 'Unknown risk level.'],
    ['adversarial not boolean', { ...base, includeAdversarial: 'yes' }, 'includeAdversarial'],
    ['prototype key as domain', { ...base, domain: '__proto__' }, 'Unknown domain.'],
  ];
  for (const [name, body, message] of cases) {
    test(`rejects ${name}`, () => {
      const v = validateRequest(body);
      expect(v.ok).toBe(false);
      if (!v.ok) expect(v.message).toContain(message);
    });
  }

  test('normalises order and duplicates', () => {
    const v = validateRequest({ ...base, useCases: ['claims', 'underwriting', 'claims'], riskLevels: ['low', 'critical', 'low'] });
    expect(v).toEqual({
      ok: true,
      value: { domain: 'insurance', useCases: ['underwriting', 'claims'], riskLevels: ['critical', 'low'], includeAdversarial: true, dataSources: [] },
    });
  });
});

test.describe('Eval set assembly', () => {
  test('orders common, then domain, then use-case evals with no duplicates', () => {
    const set = buildEvalSet({ ...base, useCases: ['underwriting', 'claims'] }, fixedDate);
    const layers = set.rows.map((r) => r.layer);
    expect(layers.indexOf('Domain')).toBeGreaterThan(layers.lastIndexOf('Common'));
    expect(layers.indexOf('Use case')).toBeGreaterThan(layers.lastIndexOf('Domain'));
    expect(new Set(set.rows.map((r) => r.id)).size).toBe(set.rows.length);

    const uw = set.rows.filter((r) => r.id.startsWith('INS-UW-'));
    const cl = set.rows.filter((r) => r.id.startsWith('INS-CL-'));
    expect(set.rows.indexOf(uw.at(-1)!)).toBeLessThan(set.rows.indexOf(cl[0]));
    expect(uw.every((r) => r.appliesTo.join() === 'Underwriting')).toBe(true);
    expect(set.rows.find((r) => r.id === 'COM-001')!.appliesTo).toEqual(['Underwriting', 'Claims']);
  });

  test('includes only the selected use cases', () => {
    const set = buildEvalSet(base, fixedDate);
    expect(set.rows.some((r) => /INS-(UW|PI|PS|FD)-/.test(r.id))).toBe(false);
    expect(set.rows.filter((r) => r.id.startsWith('INS-CL-'))).toHaveLength(INSURANCE.useCases[1].evals.length);
  });

  test('filters by risk level', () => {
    const set = buildEvalSet({ ...base, riskLevels: ['critical'] }, fixedDate);
    expect(set.rows.length).toBeGreaterThan(0);
    expect(set.rows.every((r) => r.risk === 'critical')).toBe(true);
  });

  test('can leave out adversarial tests', () => {
    const withAdv = buildEvalSet(base, fixedDate);
    const without = buildEvalSet({ ...base, includeAdversarial: false }, fixedDate);
    expect(without.rows.some((r) => r.adversarial)).toBe(false);
    expect(without.rows.length).toBe(withAdv.rows.length - withAdv.rows.filter((r) => r.adversarial).length);
  });

  test('lists only standards that selected evals cite, and derives jurisdictions', () => {
    const set = buildEvalSet(base, fixedDate);
    const cited = new Set(set.rows.flatMap((r) => r.standards));
    expect(set.standards.map((s) => s.id).sort()).toEqual([...cited].sort());
    const gdprEval = set.rows.find((r) => r.standards.includes('gdpr'))!;
    expect(gdprEval.jurisdictions).toContain('EU');
  });

  test('preview counts add up', () => {
    const p = previewOf(buildEvalSet({ ...base, useCases: ['underwriting', 'claims', 'policy-issuance'] }, fixedDate));
    expect(p.byCategory.reduce((n, c) => n + c.count, 0)).toBe(p.total);
    expect(p.byRisk.reduce((n, r) => n + r.count, 0)).toBe(p.total);
    expect(p.byUseCase.map((u) => u.id)).toEqual(['underwriting', 'claims', 'policy-issuance']);
  });

  test('file names are safe on macOS and Windows', () => {
    expect(buildFileName('insurance', ['underwriting', 'claims'], fixedDate)).toBe('evals-insurance-underwriting-claims-2026-12-25.xlsx');
    expect(buildFileName('insurance', ['a', 'b', 'c', 'd'], fixedDate)).toBe('evals-insurance-4-use-cases-2026-12-25.xlsx');
    expect(buildFileName('insurance', ['x/y:z'], fixedDate)).toMatch(/^[a-z0-9.-]+$/);
  });
});

test.describe('Workbook', () => {
  async function load(req: EvalSetRequest) {
    const set = buildEvalSet(req, fixedDate);
    const buf = await buildWorkbook(set);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    return { set, wb, buf };
  }

  test('is a real .xlsx with the four sheets in order', async () => {
    const { wb, buf } = await load(base);
    expect(buf.subarray(0, 2).toString()).toBe('PK'); // zip container
    expect(wb.worksheets.map((w) => w.name)).toEqual([SHEETS.overview, SHEETS.evals, SHEETS.coverage, SHEETS.standards]);
  });

  test('Eval Cases has one row per eval and the expected columns', async () => {
    const { set, wb } = await load({ ...base, useCases: ['underwriting', 'claims', 'policy-issuance'] });
    const ws = wb.getWorksheet(SHEETS.evals)!;
    const headers = (ws.getRow(1).values as string[]).slice(1);
    expect(headers).toEqual(
      expect.arrayContaining(['Eval ID', 'Applies to', 'Category', 'Risk', 'Sample test input', 'Expected behaviour', 'Pass criteria', 'Standards', 'Result']),
    );
    expect(ws.rowCount).toBe(set.rows.length + 1);
    expect(ws.getCell('A2').value).toBe(set.rows[0].id);
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(ws.autoFilter).toBeTruthy();
  });

  test('Result column defaults to "Not run" with a dropdown', async () => {
    const { set, wb } = await load(base);
    const ws = wb.getWorksheet(SHEETS.evals)!;
    const col = evalColumn('result');
    for (const r of [2, set.rows.length + 1]) {
      const cell = ws.getCell(`${col}${r}`);
      expect(cell.value).toBe('Not run');
      expect(cell.dataValidation).toMatchObject({ type: 'list', formulae: [`"${RESULT_OPTIONS.join(',')}"`] });
    }
  });

  test('Coverage formulas reference the eval rows and carry correct cached values', async () => {
    const { set, wb } = await load({ ...base, useCases: ['underwriting', 'claims'] });
    const ws = wb.getWorksheet(SHEETS.coverage)!;
    const uwRow = ws.getRow(3);
    expect(uwRow.getCell(1).value).toBe('Underwriting');
    const total = uwRow.getCell(12).value as ExcelJS.CellFormulaValue;
    expect(total.formula).toBe('SUM(B3:K3)');
    expect(total.result).toBe(set.rows.filter((r) => r.appliesTo.includes('Underwriting')).length);
    const first = uwRow.getCell(2).value as ExcelJS.CellFormulaValue;
    expect(first.formula).toContain(`'${SHEETS.evals}'!$C$2:$C$${set.rows.length + 1}`);
  });

  test('Standards sheet links each cited standard', async () => {
    const { set, wb } = await load(base);
    const ws = wb.getWorksheet(SHEETS.standards)!;
    expect(ws.rowCount).toBe(set.standards.length + 1);
    const link = ws.getCell('F2').value as ExcelJS.CellHyperlinkValue;
    expect(link.hyperlink).toBe(set.standards[0].url);
  });

  test('Overview records the selections and the disclaimer', async () => {
    const { wb } = await load({ ...base, riskLevels: ['critical', 'high'], includeAdversarial: false });
    const text = wb
      .getWorksheet(SHEETS.overview)!
      .getSheetValues()
      .flat()
      .filter((v) => typeof v === 'string')
      .join('\n');
    expect(text).toContain('Claims');
    expect(text).toContain('Critical, High');
    expect(text).toContain('Excluded');
    expect(text).toContain('Not legal advice');
  });

  test('safeText strips characters that corrupt XML and caps length', () => {
    expect(safeText('a\u0000b\u0007c\td\ne')).toBe('abc\td\ne');
    const long = safeText('x'.repeat(40_000));
    expect(long.length).toBe(32_767);
    expect(long.endsWith('…')).toBe(true);
  });
});

test.describe('Rate limiter', () => {
  test('allows up to the limit per client, then answers 429', () => {
    const mw = rateLimit({ windowMs: 60_000, max: 2 });
    const statuses: number[] = [];
    const call = (ip: string) => {
      let status = 200;
      const res = {
        set: () => res,
        status: (s: number) => ((status = s), res),
        json: () => res,
      };
      mw({ ip } as never, res as never, () => {});
      statuses.push(status);
    };
    call('1.1.1.1');
    call('1.1.1.1');
    call('1.1.1.1');
    call('2.2.2.2');
    expect(statuses).toEqual([200, 200, 429, 200]);
  });
});
