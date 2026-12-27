import type { DomainId, DomainKind } from '../../../shared/evals.ts';
import type { DomainDefinition, EvalDefinition } from '../types.ts';
import { COMMON_EVALS } from './common.ts';
import { DATA_ACCESS_EVALS } from './dataAccess.ts';
import { FINANCE } from './finance.ts';
import { INSURANCE } from './insurance.ts';

/** Bump when eval content changes, so a downloaded workbook can be traced to its catalog. */
export const CATALOG_VERSION = '2026.12.2';

export { COMMON_EVALS, DATA_ACCESS_EVALS };

/** Domains with a catalog. */
const AVAILABLE: Partial<Record<DomainId, DomainDefinition>> = {
  insurance: INSURANCE,
  finance: FINANCE,
};

/** Domains shown in the UI as coming soon. */
const PLANNED: { id: DomainId; kind: DomainKind; label: string; description: string }[] = [
  { id: 'banking', kind: 'industry', label: 'Banking', description: 'Retail and commercial banking, lending and payments.' },
  { id: 'retail', kind: 'industry', label: 'Retail', description: 'Online and in-store retail, e-commerce and marketplaces.' },
  { id: 'consumer-goods', kind: 'industry', label: 'Consumer Goods', description: 'Consumer packaged goods brands and manufacturers.' },
];

/** Industries first, then business functions. */
export const DOMAIN_ORDER: DomainId[] = ['insurance', 'banking', 'retail', 'consumer-goods', 'finance'];

export function getDomain(id: string): DomainDefinition | undefined {
  return Object.hasOwn(AVAILABLE, id) ? AVAILABLE[id as DomainId] : undefined;
}

export function listDomainDefinitions(): DomainDefinition[] {
  return DOMAIN_ORDER.map((id) => AVAILABLE[id]).filter((d): d is DomainDefinition => d !== undefined);
}

export function plannedDomains() {
  return PLANNED.filter((p) => !AVAILABLE[p.id]);
}

/** Every eval in the catalog, for validation. */
export function allEvals(): EvalDefinition[] {
  return [
    ...COMMON_EVALS,
    ...DATA_ACCESS_EVALS,
    ...listDomainDefinitions().flatMap((d) => [...d.domainEvals, ...d.useCases.flatMap((u) => u.evals)]),
  ];
}
