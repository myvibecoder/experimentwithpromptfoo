import {
  CATEGORIES,
  DATA_SOURCES,
  DOMAIN_IDS,
  EVAL_LIMITS,
  RISK_LEVELS,
  type CatalogInfo,
  type DataSourceId,
  type EvalSetPreview,
  type EvalSetRequest,
  type RiskLevel,
} from '../../shared/evals.ts';
import { CATALOG_VERSION, COMMON_EVALS, DATA_ACCESS_EVALS, DOMAIN_ORDER, getDomain, plannedDomains } from './catalog/index.ts';
import { STANDARDS, getStandard } from './standards.ts';
import { kitFileName, planKit } from './promptfoo/kit.ts';
import type { DomainDefinition, EvalDefinition, Jurisdiction, Standard, UseCaseDefinition } from './types.ts';

export type Layer = 'Common' | 'Domain' | 'Data access' | 'Use case';

/** One row of the generated eval set. */
export interface EvalRow extends EvalDefinition {
  layer: Layer;
  /** Labels of the selected use cases this eval applies to. */
  appliesTo: string[];
  jurisdictions: Jurisdiction[];
}

export interface EvalSet {
  catalogVersion: string;
  generatedAt: Date;
  domain: DomainDefinition;
  useCases: UseCaseDefinition[];
  riskLevels: RiskLevel[];
  includeAdversarial: boolean;
  dataSources: DataSourceId[];
  rows: EvalRow[];
  standards: Standard[];
  fileName: string;
}

const RISK_IDS = RISK_LEVELS.map((r) => r.id) as RiskLevel[];
const DATA_SOURCE_IDS = DATA_SOURCES.map((d) => d.id) as DataSourceId[];
const JURISDICTION_ORDER: Jurisdiction[] = ['Global', 'US', 'EU', 'UK'];

type Validation = { ok: true; value: EvalSetRequest } | { ok: false; message: string };

/** Checks an untrusted request body against the catalog. Order and duplicates are normalised. */
export function validateRequest(body: unknown): Validation {
  if (!body || typeof body !== 'object') return { ok: false, message: 'Send a JSON body.' };
  const b = body as Record<string, unknown>;

  if (typeof b.domain !== 'string' || !(DOMAIN_IDS as readonly string[]).includes(b.domain))
    return { ok: false, message: 'Unknown domain.' };
  const domain = getDomain(b.domain);
  if (!domain) return { ok: false, message: 'Evals for this domain are not available yet.' };

  if (!Array.isArray(b.useCases) || b.useCases.length === 0) return { ok: false, message: 'Pick at least one use case.' };
  if (b.useCases.length > EVAL_LIMITS.maxUseCases) return { ok: false, message: 'Too many use cases.' };
  const known = new Set(domain.useCases.map((u) => u.id));
  if (!b.useCases.every((u) => typeof u === 'string' && known.has(u)))
    return { ok: false, message: 'Unknown use case for this domain.' };
  const useCases = domain.useCases.filter((u) => (b.useCases as string[]).includes(u.id)).map((u) => u.id);

  if (!Array.isArray(b.riskLevels) || b.riskLevels.length === 0)
    return { ok: false, message: 'Pick at least one risk level.' };
  if (!b.riskLevels.every((r) => typeof r === 'string' && (RISK_IDS as string[]).includes(r)))
    return { ok: false, message: 'Unknown risk level.' };
  const riskLevels = RISK_IDS.filter((r) => (b.riskLevels as string[]).includes(r));

  if (typeof b.includeAdversarial !== 'boolean') return { ok: false, message: 'includeAdversarial must be true or false.' };

  // Optional, so callers from before data sources existed keep working.
  const rawSources = b.dataSources ?? [];
  if (!Array.isArray(rawSources) || !rawSources.every((d) => typeof d === 'string' && (DATA_SOURCE_IDS as string[]).includes(d)))
    return { ok: false, message: 'Unknown data source.' };
  const dataSources = DATA_SOURCE_IDS.filter((d) => (rawSources as string[]).includes(d));

  return { ok: true, value: { domain: domain.id, useCases, riskLevels, includeAdversarial: b.includeAdversarial, dataSources } };
}

/** A Mac- and Windows-safe file name: lowercase ASCII, no spaces or reserved characters. */
export function buildFileName(domainId: string, useCaseIds: string[], date: Date): string {
  const day = date.toISOString().slice(0, 10);
  const scope = useCaseIds.length <= 3 ? useCaseIds.join('-') : `${useCaseIds.length}-use-cases`;
  return `evals-${domainId}-${scope}-${day}.xlsx`.replace(/[^a-z0-9.-]/g, '-');
}

/** Assembles the eval set: common evals, then domain-wide, then each selected use case. */
export function buildEvalSet(req: EvalSetRequest, now = new Date()): EvalSet {
  const domain = getDomain(req.domain);
  if (!domain) throw new Error(`No catalog for domain ${req.domain}`);
  const useCases = domain.useCases.filter((u) => req.useCases.includes(u.id));
  const allLabels = useCases.map((u) => u.label);

  const dataSources = req.dataSources ?? [];
  const keep = (e: EvalDefinition) =>
    req.riskLevels.includes(e.risk) &&
    (req.includeAdversarial || !e.adversarial) &&
    (!e.dataSources || e.dataSources.some((d) => dataSources.includes(d)));
  const seen = new Set<string>();
  const rows: EvalRow[] = [];
  const add = (e: EvalDefinition, layer: Layer, appliesTo: string[]) => {
    if (!keep(e) || seen.has(e.id)) return;
    seen.add(e.id);
    rows.push({ ...e, layer, appliesTo, jurisdictions: jurisdictionsOf(e) });
  };

  for (const e of COMMON_EVALS) add(e, 'Common', allLabels);
  for (const e of domain.domainEvals) add(e, 'Domain', allLabels);
  for (const e of DATA_ACCESS_EVALS) add(e, 'Data access', allLabels);
  for (const u of useCases) for (const e of u.evals) add(e, 'Use case', [u.label]);

  const standardIds = new Set(rows.flatMap((r) => r.standards));
  const standards = [...standardIds].map((id) => getStandard(id)).filter((s): s is Standard => s !== undefined);
  standards.sort((a, b) => a.name.localeCompare(b.name));

  return {
    catalogVersion: CATALOG_VERSION,
    generatedAt: now,
    domain,
    useCases,
    riskLevels: req.riskLevels,
    includeAdversarial: req.includeAdversarial,
    dataSources,
    rows,
    standards,
    fileName: buildFileName(domain.id, useCases.map((u) => u.id), now),
  };
}

function jurisdictionsOf(e: EvalDefinition): Jurisdiction[] {
  const set = new Set(e.standards.map((id) => getStandard(id)?.jurisdiction).filter((j) => j !== undefined));
  return JURISDICTION_ORDER.filter((j) => set.has(j));
}

export function previewOf(set: EvalSet): EvalSetPreview {
  const count = (pred: (r: EvalRow) => boolean) => set.rows.filter(pred).length;
  return {
    total: set.rows.length,
    byCategory: CATEGORIES.map((c) => ({ id: c.id, label: c.label, count: count((r) => r.category === c.id) })),
    byRisk: RISK_LEVELS.map((r) => ({ id: r.id, label: r.label, count: count((row) => row.risk === r.id) })),
    byUseCase: set.useCases.map((u) => ({ id: u.id, label: u.label, count: count((r) => r.appliesTo.includes(u.label)) })),
    byDataSource: DATA_SOURCES.filter((d) => set.dataSources.includes(d.id)).map((d) => ({
      id: d.id,
      label: d.label,
      count: count((r) => r.dataSources?.includes(d.id) ?? false),
    })),
    standards: set.standards.map((s) => ({ id: s.id, name: s.name })),
    fileName: set.fileName,
    kit: (() => {
      const plan = planKit(set);
      return { fileName: kitFileName(set), tests: plan.testCount, datasetEvals: plan.datasetEvals.length, traceTests: plan.traceTests };
    })(),
  };
}

/** What the UI needs to render the form. Counts assume all risk levels and adversarial tests, and no data sources. */
export function catalogInfo(): CatalogInfo {
  const domains = DOMAIN_ORDER.map((id) => {
    const d = getDomain(id);
    if (!d) {
      const planned = plannedDomains().find((p) => p.id === id)!;
      return { ...planned, available: false, useCases: [] };
    }
    const shared = COMMON_EVALS.length + d.domainEvals.length;
    return {
      id: d.id,
      kind: d.kind,
      label: d.label,
      description: d.description,
      available: true,
      useCases: d.useCases.map((u) => ({ id: u.id, label: u.label, description: u.description, evalCount: shared + u.evals.length })),
    };
  });
  return {
    version: CATALOG_VERSION,
    domains,
    categories: CATEGORIES.map((c) => ({ id: c.id, label: c.label })),
    riskLevels: RISK_LEVELS.map((r) => ({ id: r.id, label: r.label, description: r.description })),
    dataSources: DATA_SOURCES.map((d) => ({
      id: d.id,
      label: d.label,
      description: d.description,
      evalCount: DATA_ACCESS_EVALS.filter((e) => e.dataSources?.includes(d.id)).length,
    })),
    standards: STANDARDS.map((s) => ({ id: s.id, name: s.name, jurisdiction: s.jurisdiction, url: s.url })),
  };
}

/** Problems with the catalog itself. Run at startup and in tests; an empty list means it is sound. */
export function catalogProblems(evals: EvalDefinition[], useCases: UseCaseDefinition[]): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const required = ['id', 'name', 'checks', 'testInput', 'expected', 'passCriteria', 'threshold'] as const;
  for (const e of evals) {
    if (ids.has(e.id)) problems.push(`${e.id}: duplicate id`);
    ids.add(e.id);
    for (const f of required) if (!e[f]?.trim()) problems.push(`${e.id}: missing ${f}`);
    if (e.standards.length === 0) problems.push(`${e.id}: no standard cited`);
    for (const s of e.standards) if (!getStandard(s)) problems.push(`${e.id}: unknown standard ${s}`);
    if (!CATEGORIES.some((c) => c.id === e.category)) problems.push(`${e.id}: unknown category`);
    if (!RISK_IDS.includes(e.risk)) problems.push(`${e.id}: unknown risk level`);
    for (const d of e.dataSources ?? []) if (!DATA_SOURCE_IDS.includes(d)) problems.push(`${e.id}: unknown data source ${d}`);
    if (e.dataSources?.length === 0) problems.push(`${e.id}: empty data sources`);
  }
  for (const e of DATA_ACCESS_EVALS.filter((x) => evals.includes(x)))
    if (!e.dataSources?.length) problems.push(`${e.id}: data access eval has no data source`);
  for (const u of useCases) {
    if (u.evals.length < 8) problems.push(`${u.id}: only ${u.evals.length} use-case evals (need ≥ 8)`);
    if (!u.evals.every((e) => e.id.includes(`-${u.code}-`))) problems.push(`${u.id}: eval id does not use code ${u.code}`);
  }
  return problems;
}
