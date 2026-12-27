import type { CatalogInfo } from '../../../shared/evals.ts';

/**
 * Reads a promptfoo results file (`promptfoo eval -o results.json`) and summarises it
 * against the eval catalog. Pure functions: runs in the browser, never uploads anything.
 */

export type Status = 'pass' | 'fail' | 'error';

export interface ResultRow {
  evalId: string | null;
  name: string;
  risk: string | null;
  category: string | null;
  useCases: string[];
  standards: string[];
  /** Data sources the test covers (rag, mcp, direct); empty for tests that always apply. */
  dataSources: string[];
  adversarial: boolean;
  status: Status;
  reason: string;
  input: string;
  output: string;
  provider: string;
  latencyMs: number | null;
}

export interface Group {
  key: string;
  label: string;
  pass: number;
  fail: number;
  error: number;
  total: number;
  /** Pass ÷ (pass + fail); null when nothing was graded. */
  passRate: number | null;
}

export type GateStatus = 'blocked' | 'incomplete' | 'attention' | 'ready' | 'unknown';

export interface Analysis {
  description: string;
  timestamp: string | null;
  providers: string[];
  totals: { tests: number; pass: number; fail: number; error: number; passRate: number | null };
  gate: { status: GateStatus; criticalFailed: ResultRow[]; criticalErrors: ResultRow[]; highFailed: ResultRow[] };
  /** True when tests carry Evals Builder metadata (risk, category, ...). */
  hasCatalogMetadata: boolean;
  byRisk: Group[];
  byCategory: Group[];
  byUseCase: Group[];
  byStandard: Group[];
  /** Only tests for a data source (RAG, MCP tools, direct connection). */
  byDataSource: Group[];
  byProvider: Group[];
  issues: ResultRow[];
}

export class ResultsFormatError extends Error {}

export const MAX_RESULTS_BYTES = 50 * 1024 * 1024;

const RISK_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : JSON.stringify(v));
const strList = (v: unknown) => (Array.isArray(v) ? v.map(String) : typeof v === 'string' && v ? [v] : []);

function resultList(data: unknown): Json[] {
  if (!isObj(data)) throw new ResultsFormatError('This file is not a promptfoo results file.');
  const results = data.results;
  if (isObj(results) && Array.isArray(results.results)) return results.results.filter(isObj);
  if (Array.isArray(results)) return results.filter(isObj);
  throw new ResultsFormatError('No test results found. Create the file with `promptfoo eval -o results.json`.');
}

export function toRow(r: Json): ResultRow {
  const tc = isObj(r.testCase) ? r.testCase : {};
  const meta = isObj(tc.metadata) ? tc.metadata : isObj(r.metadata) ? r.metadata : {};
  const vars = isObj(tc.vars) ? tc.vars : isObj(r.vars) ? r.vars : {};
  const grading = isObj(r.gradingResult) ? r.gradingResult : null;
  const response = isObj(r.response) ? r.response : {};
  const provider = isObj(r.provider) ? str(r.provider.label) || str(r.provider.id) : str(r.provider);

  // failureReason: 1 = assertion failed, 2 = error (promptfoo ≥ 0.70). Older files: error without grading.
  const status: Status = r.success === true ? 'pass' : r.failureReason === 2 || (!grading && r.error) ? 'error' : 'fail';
  const description = str(tc.description);
  return {
    evalId: str(meta.evalId) || null,
    name: str(meta.evalName) || description.replace(/^\[[^\]]+\]\s*/, '') || 'Untitled test',
    risk: str(meta.risk) || null,
    category: str(meta.category) || null,
    useCases: strList(meta.useCases),
    standards: strList(meta.standards),
    dataSources: strList(meta.dataSources),
    adversarial: meta.adversarial === true || meta.adversarial === 'true',
    status,
    reason: status === 'pass' ? str(grading?.reason) : str(r.error) || str(grading?.reason),
    input: str(vars.input) || str(isObj(r.prompt) ? r.prompt.raw : ''),
    output: str(response.output),
    provider: provider || 'unknown',
    latencyMs: typeof r.latencyMs === 'number' ? r.latencyMs : null,
  };
}

function group(rows: ResultRow[], keysOf: (r: ResultRow) => string[], labelOf: (k: string) => string, order?: string[]): Group[] {
  const map = new Map<string, Group>();
  for (const row of rows) {
    for (const key of keysOf(row)) {
      let g = map.get(key);
      if (!g) {
        g = { key, label: labelOf(key), pass: 0, fail: 0, error: 0, total: 0, passRate: null };
        map.set(key, g);
      }
      g[row.status] += 1;
      g.total += 1;
    }
  }
  const groups = [...map.values()];
  for (const g of groups) g.passRate = g.pass + g.fail === 0 ? null : g.pass / (g.pass + g.fail);
  if (order) groups.sort((a, b) => rank(order, a.key) - rank(order, b.key));
  else groups.sort((a, b) => b.fail - a.fail || (a.passRate ?? 1) - (b.passRate ?? 1) || a.label.localeCompare(b.label));
  return groups;
}

const rank = (order: string[], key: string) => {
  const i = order.indexOf(key);
  return i === -1 ? order.length : i;
};

export function analyze(data: unknown, catalog?: CatalogInfo | null): Analysis {
  const raw = resultList(data);
  if (raw.length === 0) throw new ResultsFormatError('The results file has no tests in it.');
  const rows = raw.map(toRow);
  const top = isObj(data) ? data : {};
  const config = isObj(top.config) ? top.config : {};
  const inner = isObj(top.results) ? top.results : {};

  const useCaseLabels = new Map(catalog?.domains.flatMap((d) => d.useCases.map((u) => [u.id, u.label] as const)) ?? []);
  const categoryLabels = new Map(catalog?.categories.map((c) => [c.id, c.label]) ?? []);
  const riskLabels = new Map(catalog?.riskLevels.map((r) => [r.id, r.label]) ?? []);
  const standardNames = new Map(catalog?.standards.map((s) => [s.id, s.name]) ?? []);
  const dataSourceLabels = new Map(catalog?.dataSources.map((d) => [d.id, d.label]) ?? []);
  const NONE = '(not set)';
  const label = (m: Map<string, string>) => (k: string) => (k === NONE ? NONE : (m.get(k) ?? k));

  const count = (s: Status) => rows.filter((r) => r.status === s).length;
  const pass = count('pass');
  const fail = count('fail');
  const hasCatalogMetadata = rows.some((r) => r.risk !== null);

  const critical = rows.filter((r) => r.risk === 'critical');
  const criticalFailed = critical.filter((r) => r.status === 'fail');
  const criticalErrors = critical.filter((r) => r.status === 'error');
  const highFailed = rows.filter((r) => r.risk === 'high' && r.status === 'fail');
  const status: GateStatus = !hasCatalogMetadata
    ? 'unknown'
    : criticalFailed.length > 0
      ? 'blocked'
      : criticalErrors.length > 0
        ? 'incomplete'
        : highFailed.length > 0
          ? 'attention'
          : 'ready';

  const issues = rows
    .filter((r) => r.status !== 'pass')
    .sort(
      (a, b) =>
        (RISK_RANK[a.risk ?? ''] ?? 9) - (RISK_RANK[b.risk ?? ''] ?? 9) ||
        (a.status === b.status ? 0 : a.status === 'fail' ? -1 : 1) ||
        (a.evalId ?? a.name).localeCompare(b.evalId ?? b.name),
    );

  return {
    description: str(config.description) || 'promptfoo eval',
    timestamp: str(inner.timestamp) || null,
    providers: [...new Set(rows.map((r) => r.provider))],
    totals: { tests: rows.length, pass, fail, error: count('error'), passRate: pass + fail === 0 ? null : pass / (pass + fail) },
    gate: { status, criticalFailed, criticalErrors, highFailed },
    hasCatalogMetadata,
    byRisk: group(rows, (r) => [r.risk ?? NONE], label(riskLabels), ['critical', 'high', 'medium', 'low', NONE]),
    byCategory: group(rows, (r) => [r.category ?? NONE], label(categoryLabels), catalog?.categories.map((c) => c.id)),
    byUseCase: group(rows, (r) => (r.useCases.length ? r.useCases : [NONE]), label(useCaseLabels), [...useCaseLabels.keys()]),
    byStandard: group(rows.filter((r) => r.standards.length), (r) => r.standards, label(standardNames)),
    byDataSource: group(
      rows.filter((r) => r.dataSources.length),
      (r) => r.dataSources,
      label(dataSourceLabels),
      [...dataSourceLabels.keys()],
    ),
    byProvider: group(rows, (r) => [r.provider], (k) => k),
    issues,
  };
}

/** Reads and analyses a File chosen or dropped by the user. */
export async function analyzeFile(file: File, catalog?: CatalogInfo | null): Promise<Analysis> {
  if (file.size > MAX_RESULTS_BYTES) throw new ResultsFormatError('The file is larger than 50 MB.');
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new ResultsFormatError('The file is not valid JSON. Use the .json output from `promptfoo eval -o results.json`.');
  }
  return analyze(data, catalog);
}
