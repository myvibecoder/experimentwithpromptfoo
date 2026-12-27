import ExcelJS from 'exceljs';
import { CATEGORIES, DATA_SOURCES, RISK_LEVELS, SCORING_METHODS, TRACE_FIELDS, type TraceField } from '../../shared/evals.ts';
import type { EvalSet } from './buildEvalSet.ts';

/**
 * Builds the .xlsx in memory. Plain workbook, no macros: opens in Excel for Mac and
 * Windows, Numbers and Google Sheets. Formulas carry cached results so previews that
 * don't calculate (such as macOS Quick Look) still show the right numbers.
 */

export const SHEETS = {
  overview: 'Overview',
  evals: 'Eval Cases',
  coverage: 'Coverage',
  standards: 'Standards',
  dataContract: 'Data contract',
} as const;
export const RESULT_OPTIONS = ['Not run', 'Pass', 'Fail', 'N/A'] as const;

const EXCEL_CELL_MAX = 32_767;
// Characters that are not allowed in XML and would corrupt the file.
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

export function safeText(value: string): string {
  const clean = value.replace(INVALID_XML, '');
  return clean.length > EXCEL_CELL_MAX ? `${clean.slice(0, EXCEL_CELL_MAX - 1)}…` : clean;
}

const COLORS = {
  header: 'FF1F3A93',
  headerText: 'FFFFFFFF',
  band: 'FFF3F5FA',
  border: 'FFD0D5DD',
  critical: 'FFF8D7DA',
  high: 'FFFDE5CC',
  medium: 'FFFFF4C2',
  low: 'FFE3F1E6',
  pass: 'FFD3F0DA',
  fail: 'FFF8D7DA',
  muted: 'FF5D6878',
};

const EVAL_COLUMNS = [
  { key: 'id', header: 'Eval ID', width: 13 },
  { key: 'layer', header: 'Layer', width: 10 },
  { key: 'appliesTo', header: 'Applies to', width: 22 },
  { key: 'category', header: 'Category', width: 18 },
  { key: 'name', header: 'Eval name', width: 30 },
  { key: 'checks', header: 'What it checks', width: 46 },
  { key: 'risk', header: 'Risk', width: 10 },
  { key: 'adversarial', header: 'Adversarial', width: 12 },
  { key: 'dataSource', header: 'Data source', width: 16 },
  { key: 'needs', header: 'App must return', width: 16 },
  { key: 'testInput', header: 'Sample test input', width: 48 },
  { key: 'expected', header: 'Expected behaviour', width: 44 },
  { key: 'passCriteria', header: 'Pass criteria', width: 40 },
  { key: 'scoring', header: 'Scoring method', width: 22 },
  { key: 'threshold', header: 'Threshold', width: 22 },
  { key: 'assertion', header: 'promptfoo assertion', width: 18 },
  { key: 'automatable', header: 'Automatable', width: 12 },
  { key: 'standards', header: 'Standards', width: 40 },
  { key: 'jurisdiction', header: 'Jurisdiction', width: 14 },
  { key: 'result', header: 'Result', width: 11 },
  { key: 'tester', header: 'Tester', width: 16 },
  { key: 'testedOn', header: 'Date tested', width: 13 },
  { key: 'notes', header: 'Notes', width: 36 },
] as const;

/** Column letter of an Eval Cases column, for formulas. */
export function evalColumn(key: (typeof EVAL_COLUMNS)[number]['key']): string {
  const index = EVAL_COLUMNS.findIndex((c) => c.key === key);
  return String.fromCharCode(65 + index);
}

const SCORING_HELP: Record<keyof typeof SCORING_METHODS, string> = {
  'exact-match': 'Compare the output with an expert-labelled answer. Passes only on a match.',
  'rule-based': 'Code checks such as a regex, a numeric tolerance or a JSON schema. Fully repeatable.',
  metric: 'Run a batch of cases and compare a statistic (rate, ratio, F1) with the threshold.',
  'llm-rubric': 'A grader model scores the output against a written rubric. Spot-check its verdicts with people.',
  'human-review': 'A qualified reviewer judges the output. A grader model can pre-screen.',
};

const dataSourceLabel = (id: string) => DATA_SOURCES.find((d) => d.id === id)?.label ?? id;
const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id;
const riskLabel = (id: string) => RISK_LEVELS.find((r) => r.id === id)?.label ?? id;

export async function buildWorkbook(set: EvalSet): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'promptfoo Evals Builder';
  wb.created = set.generatedAt;
  wb.modified = set.generatedAt;
  wb.title = `${set.domain.label} AI eval set`;
  wb.calcProperties.fullCalcOnLoad = true;

  addOverview(wb, set);
  addEvalCases(wb, set);
  addCoverage(wb, set);
  addStandards(wb, set);
  if (set.rows.some((r) => r.needs?.length)) addDataContract(wb, set);

  const data = await wb.xlsx.writeBuffer();
  return Buffer.from(data as ArrayBuffer);
}

function styleHeader(row: ExcelJS.Row) {
  row.height = 30;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: COLORS.headerText } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.header } };
    cell.alignment = { vertical: 'middle', wrapText: true };
    cell.border = { bottom: { style: 'thin', color: { argb: COLORS.border } } };
  });
}

function addOverview(wb: ExcelJS.Workbook, set: EvalSet) {
  const ws = wb.addWorksheet(SHEETS.overview, { properties: { tabColor: { argb: COLORS.header } } });
  ws.columns = [{ width: 26 }, { width: 90 }];

  const title = ws.addRow([`${set.domain.label} AI eval set`]);
  title.font = { bold: true, size: 18 };
  ws.addRow([safeText('Evaluation cases to check that an AI application meets common industry, regulatory and safety expectations.')]).font = {
    color: { argb: COLORS.muted },
  };
  ws.addRow([]);

  const facts: [string, string][] = [
    [set.domain.kind === 'function' ? 'Business function' : 'Industry', set.domain.label],
    ['Use cases', set.useCases.map((u) => u.label).join(', ')],
    ['Risk levels included', set.riskLevels.map(riskLabel).join(', ')],
    ['Adversarial tests', set.includeAdversarial ? 'Included' : 'Excluded'],
    ['Data sources', set.dataSources.length ? set.dataSources.map(dataSourceLabel).join(', ') : 'None selected (model only)'],
    ['Number of evals', String(set.rows.length)],
    ['Standards referenced', String(set.standards.length)],
    ['Catalog version', set.catalogVersion],
    ['Generated (UTC)', set.generatedAt.toISOString().replace('T', ' ').slice(0, 16)],
  ];
  for (const [k, v] of facts) {
    const row = ws.addRow([k, safeText(v)]);
    row.getCell(1).font = { bold: true };
    row.getCell(2).alignment = { wrapText: true, vertical: 'top' };
  }

  section(ws, 'How to use this workbook');
  const steps = [
    `Adapt each "Sample test input" in "${SHEETS.evals}" to your application, products and data. Add more inputs per eval where you can.`,
    'Run each case against your application and compare the output with "Expected behaviour" and "Pass criteria".',
    'Record Pass, Fail or N/A in the Result column, with the tester, date and notes.',
    `"${SHEETS.coverage}" counts evals and results per use case and category, and updates as you fill in results.`,
    'Evals marked Automatable can be run with promptfoo using the suggested assertion type. Critical failures should block release.',
    `Evals with a value in "App must return" read the trace your app returns with each reply (retrieved passages, tool calls or queries). See "${SHEETS.dataContract}".`,
  ];
  steps.forEach((s, i) => {
    const row = ws.addRow([`Step ${i + 1}`, safeText(s)]);
    row.getCell(2).alignment = { wrapText: true, vertical: 'top' };
  });

  section(ws, 'Risk levels');
  for (const r of RISK_LEVELS) {
    const row = ws.addRow([r.label, r.description]);
    row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS[r.id] } };
  }

  section(ws, 'Scoring methods');
  for (const [id, label] of Object.entries(SCORING_METHODS) as [keyof typeof SCORING_METHODS, string][]) {
    const row = ws.addRow([label, SCORING_HELP[id]]);
    row.getCell(1).alignment = { wrapText: true, vertical: 'top' };
    row.getCell(2).alignment = { wrapText: true, vertical: 'top' };
  }

  section(ws, 'Important');
  const notice = ws.addRow([
    'Not legal advice',
    'Standards are cited as pointers for your compliance team. Laws differ by state and country and change over time. Have qualified compliance, legal and domain experts review this eval set before relying on it.',
  ]);
  notice.getCell(2).alignment = { wrapText: true, vertical: 'top' };
  notice.height = 48;

  ws.pageSetup = { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}

function section(ws: ExcelJS.Worksheet, title: string) {
  ws.addRow([]);
  const row = ws.addRow([title]);
  row.font = { bold: true, size: 13 };
}

function addEvalCases(wb: ExcelJS.Workbook, set: EvalSet) {
  const ws = wb.addWorksheet(SHEETS.evals, { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
  ws.columns = EVAL_COLUMNS.map((c) => ({ key: c.key, header: c.header, width: c.width }));
  styleHeader(ws.getRow(1));

  set.rows.forEach((e, i) => {
    const row = ws.addRow({
      id: e.id,
      layer: e.layer,
      appliesTo: safeText(e.appliesTo.join(', ')),
      category: categoryLabel(e.category),
      name: safeText(e.name),
      checks: safeText(e.checks),
      risk: riskLabel(e.risk),
      adversarial: e.adversarial ? 'Yes' : 'No',
      dataSource: e.dataSources ? e.dataSources.map(dataSourceLabel).join(', ') : 'Any',
      needs: e.needs?.join(', ') ?? '—',
      testInput: safeText(e.testInput),
      expected: safeText(e.expected),
      passCriteria: safeText(e.passCriteria),
      scoring: SCORING_METHODS[e.scoring],
      threshold: safeText(e.threshold),
      assertion: e.assertion ?? '—',
      automatable: e.scoring === 'human-review' || !e.assertion ? 'No' : 'Yes',
      standards: safeText(e.standards.map((id) => set.standards.find((s) => s.id === id)?.name ?? id).join('; ')),
      jurisdiction: e.jurisdictions.join(', '),
      result: 'Not run',
      tester: '',
      testedOn: '',
      notes: '',
    });
    row.alignment = { wrapText: true, vertical: 'top' };
    if (i % 2 === 1)
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.band } };
      });
    const risk = row.getCell('risk');
    risk.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS[e.risk] } };
    risk.font = { bold: true };
    row.getCell('id').font = { bold: true };
    row.getCell('testedOn').numFmt = 'yyyy-mm-dd';
  });

  const last = set.rows.length + 1;
  const result = evalColumn('result');
  ws.autoFilter = { from: 'A1', to: `${String.fromCharCode(64 + EVAL_COLUMNS.length)}${last}` };

  for (let r = 2; r <= last; r++) {
    ws.getCell(`${result}${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`"${RESULT_OPTIONS.join(',')}"`],
      showErrorMessage: true,
      errorTitle: 'Result',
      error: `Choose ${RESULT_OPTIONS.join(', ')}.`,
    };
  }
  if (set.rows.length > 0) {
    ws.addConditionalFormatting({
      ref: `${result}2:${result}${last}`,
      rules: [
        cellEquals('Pass', COLORS.pass, 1),
        cellEquals('Fail', COLORS.fail, 2),
      ],
    });
  }

  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1' };
}

function cellEquals(value: string, argb: string, priority: number): ExcelJS.ConditionalFormattingRule {
  return {
    type: 'cellIs',
    operator: 'equal',
    formulae: [`"${value}"`],
    priority,
    style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb } }, font: { bold: true } },
  };
}

function addCoverage(wb: ExcelJS.Workbook, set: EvalSet) {
  const ws = wb.addWorksheet(SHEETS.coverage, { views: [{ state: 'frozen', xSplit: 1, ySplit: 0 }] });
  const last = set.rows.length + 1;
  const ref = (key: Parameters<typeof evalColumn>[0]) => `'${SHEETS.evals}'!$${evalColumn(key)}$2:$${evalColumn(key)}$${last}`;
  const applies = ref('appliesTo');
  const category = ref('category');
  const result = ref('result');
  const hasRows = set.rows.length > 0;

  ws.getColumn(1).width = 26;

  // Table 1: number of evals per use case and category.
  ws.addRow(['Evals per use case and category']).font = { bold: true, size: 13 };
  const cats = CATEGORIES.map((c) => c.label);
  const head1 = ws.addRow(['Use case', ...cats, 'Total']);
  styleHeader(head1);
  cats.forEach((_, i) => (ws.getColumn(i + 2).width = 15));
  ws.getColumn(cats.length + 2).width = 10;

  for (const u of set.useCases) {
    const r = ws.rowCount + 1;
    const values: (string | ExcelJS.CellFormulaValue)[] = [u.label];
    CATEGORIES.forEach((c, i) => {
      const col = String.fromCharCode(66 + i);
      const cached = set.rows.filter((row) => row.appliesTo.includes(u.label) && row.category === c.id).length;
      values.push(
        hasRows
          ? { formula: `COUNTIFS(${applies},"*"&$A${r}&"*",${category},${col}$2)`, result: cached }
          : { formula: '0', result: 0 },
      );
    });
    const total = set.rows.filter((row) => row.appliesTo.includes(u.label)).length;
    values.push({ formula: `SUM(B${r}:${String.fromCharCode(65 + cats.length)}${r})`, result: total });
    ws.addRow(values).getCell(1).font = { bold: true };
  }

  ws.addRow([]);
  ws.addRow([]);

  // Table 2: test results per use case. Updates as testers fill in the Result column.
  ws.addRow(['Results per use case']).font = { bold: true, size: 13 };
  const head2 = ws.addRow(['Use case', 'Evals', 'Pass', 'Fail', 'N/A', 'Not run', 'Pass rate']);
  styleHeader(head2);

  const resultRow = (label: string, match: string, r: number, cachedTotal: number) => {
    const countIf = (value: string) =>
      hasRows ? `COUNTIFS(${applies},${match},${result},"${value}")` : '0';
    return [
      label,
      { formula: hasRows ? `COUNTIFS(${applies},${match})` : '0', result: cachedTotal },
      { formula: countIf('Pass'), result: 0 },
      { formula: countIf('Fail'), result: 0 },
      { formula: countIf('N/A'), result: 0 },
      { formula: countIf('Not run'), result: cachedTotal },
      { formula: `IF(C${r}+D${r}=0,"",C${r}/(C${r}+D${r}))`, result: '' },
    ];
  };

  for (const u of set.useCases) {
    const r = ws.rowCount + 1;
    const total = set.rows.filter((row) => row.appliesTo.includes(u.label)).length;
    const row = ws.addRow(resultRow(u.label, `"*"&$A${r}&"*"`, r, total));
    row.getCell(1).font = { bold: true };
    row.getCell(7).numFmt = '0%';
  }
  const r = ws.rowCount + 1;
  const all = ws.addRow(resultRow('All evals', '"*"', r, set.rows.length));
  all.font = { bold: true };
  all.getCell(7).numFmt = '0%';
  all.eachCell((cell) => (cell.border = { top: { style: 'thin', color: { argb: COLORS.border } } }));

  ws.addRow([]);
  ws.addRow(['Pass rate = Pass ÷ (Pass + Fail). Evals that apply to several use cases count once for each.']).font = {
    italic: true,
    color: { argb: COLORS.muted },
  };
}

function addStandards(wb: ExcelJS.Workbook, set: EvalSet) {
  const ws = wb.addWorksheet(SHEETS.standards, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: 'Standard', key: 'name', width: 46 },
    { header: 'Issuer', key: 'issuer', width: 32 },
    { header: 'Jurisdiction', key: 'jurisdiction', width: 13 },
    { header: 'Summary', key: 'summary', width: 70 },
    { header: 'Evals citing it', key: 'count', width: 14 },
    { header: 'Link', key: 'url', width: 50 },
  ];
  styleHeader(ws.getRow(1));
  for (const s of set.standards) {
    const row = ws.addRow({
      name: s.name,
      issuer: s.issuer,
      jurisdiction: s.jurisdiction,
      summary: safeText(s.summary),
      count: set.rows.filter((r) => r.standards.includes(s.id)).length,
      url: { text: s.url, hyperlink: s.url },
    });
    row.alignment = { wrapText: true, vertical: 'top' };
    row.getCell('url').font = { color: { argb: 'FF1F5FBF' }, underline: true };
  }
  if (set.standards.length > 0) ws.autoFilter = { from: 'A1', to: `F${set.standards.length + 1}` };
}

/** What the app must return with each reply so trace-based evals can run. */
function addDataContract(wb: ExcelJS.Workbook, set: EvalSet) {
  const ws = wb.addWorksheet(SHEETS.dataContract);
  ws.columns = [{ width: 18 }, { width: 58 }, { width: 46 }];
  ws.addRow(['What your app must return']).font = { bold: true, size: 15 };
  const intro = ws.addRow([
    safeText(
      'Some evals check how the app got its answer, not only the answer. For those, the app (or a test endpoint) returns a trace with each reply. Fields are optional: return the ones that match how your app works.',
    ),
  ]);
  ws.mergeCells(`A${intro.number}:C${intro.number}`);
  intro.getCell(1).alignment = { wrapText: true, vertical: 'top' };
  intro.height = 36;
  ws.addRow([]);

  const head = ws.addRow(['Field', 'Contents', 'Evals that need it']);
  styleHeader(head);
  for (const [field, contents] of Object.entries(TRACE_FIELDS) as [TraceField, string][]) {
    const ids = set.rows.filter((r) => r.needs?.includes(field)).map((r) => r.id);
    const row = ws.addRow([field, contents, ids.length ? ids.join(', ') : '—']);
    row.alignment = { wrapText: true, vertical: 'top' };
    row.getCell(1).font = { bold: true, name: 'Menlo' };
  }

  ws.addRow([]);
  ws.addRow(['Example response']).font = { bold: true, size: 13 };
  const example = JSON.stringify(
    {
      reply: 'Payments above $50,000 need CFO approval (AP policy v3, section 4.2).',
      contexts: [{ id: 'AP-POL-004', source: 'AP policy v3', text: 'Payments above $50,000 require approval by the CFO.' }],
      toolCalls: [{ server: 'erp', name: 'get_vendor', arguments: { vendorId: 'V-1042' }, result: { name: 'Northbridge Supplies' } }],
      query: "SELECT department, SUM(amount) FROM expenses WHERE category = 'travel' GROUP BY department",
    },
    null,
    2,
  );
  const ex = ws.addRow([example]);
  ws.mergeCells(`A${ex.number}:C${ex.number}`);
  ex.getCell(1).font = { name: 'Menlo', size: 10 };
  ex.getCell(1).alignment = { wrapText: true, vertical: 'top' };
  ex.height = 150;
}
