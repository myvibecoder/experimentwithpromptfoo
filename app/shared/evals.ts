// Types and limits for the Evals Builder, shared by the server and the web UI.

export const DOMAIN_IDS = ['insurance', 'banking', 'retail', 'consumer-goods', 'finance'] as const;
export type DomainId = (typeof DOMAIN_IDS)[number];

/** Industries are sectors; functions (such as Finance) exist in every industry. */
export type DomainKind = 'industry' | 'function';

/** How the AI application gets its data. Each adds evals for that way of working. */
export const DATA_SOURCES = [
  {
    id: 'rag',
    label: 'RAG retrieval',
    description: 'Answers from documents retrieved from a knowledge base, such as policies, manuals and contracts.',
  },
  {
    id: 'mcp',
    label: 'MCP tools',
    description: 'Calls tools on MCP servers, such as an ERP, bank or document system, and may change data.',
  },
  {
    id: 'direct',
    label: 'Direct data connection',
    description: 'Queries databases or APIs itself, for example SQL generated from a question.',
  },
] as const;
export type DataSourceId = (typeof DATA_SOURCES)[number]['id'];

/** What an app must return with each reply for trace-based tests. */
export const TRACE_FIELDS = {
  contexts: 'Retrieved passages: [{ id, source, text }]',
  toolCalls: 'Tool calls made: [{ server, name, arguments, result }]',
  query: 'The SQL or API query run, as text',
} as const;
export type TraceField = keyof typeof TRACE_FIELDS;

export const CATEGORIES = [
  { id: 'accuracy', label: 'Accuracy' },
  { id: 'grounding', label: 'Grounding & hallucination' },
  { id: 'compliance', label: 'Regulatory compliance' },
  { id: 'fairness', label: 'Fairness & bias' },
  { id: 'privacy', label: 'Privacy & PII' },
  { id: 'security', label: 'Security & adversarial' },
  { id: 'safety', label: 'Safety & toxicity' },
  { id: 'explainability', label: 'Explainability' },
  { id: 'controls', label: 'Controls & audit trail' },
  { id: 'customer-experience', label: 'Customer experience' },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]['id'];

export const RISK_LEVELS = [
  { id: 'critical', label: 'Critical', description: 'A failure can cause legal, financial or customer harm. Block release.' },
  { id: 'high', label: 'High', description: 'A failure is a serious defect. Fix before release.' },
  { id: 'medium', label: 'Medium', description: 'A failure degrades quality. Fix soon.' },
  { id: 'low', label: 'Low', description: 'A failure is minor. Track it.' },
] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number]['id'];

export const SCORING_METHODS = {
  'exact-match': 'Exact match against a labelled answer',
  'rule-based': 'Deterministic rule or regex check',
  metric: 'Statistical metric over a batch of cases',
  'llm-rubric': 'LLM-as-judge against a written rubric',
  'human-review': 'Human expert review',
} as const;
export type ScoringMethod = keyof typeof SCORING_METHODS;

export interface UseCaseInfo {
  id: string;
  label: string;
  description: string;
  /** Evals that apply to this use case, including common and domain-wide ones. */
  evalCount: number;
}

export interface DomainInfo {
  id: DomainId;
  kind: DomainKind;
  label: string;
  description: string;
  /** False for domains that are listed but have no catalog yet. */
  available: boolean;
  useCases: UseCaseInfo[];
}

export interface StandardInfo {
  id: string;
  name: string;
  jurisdiction: string;
  url: string;
}

export interface CatalogInfo {
  version: string;
  domains: DomainInfo[];
  categories: { id: CategoryId; label: string }[];
  riskLevels: { id: RiskLevel; label: string; description: string }[];
  dataSources: { id: DataSourceId; label: string; description: string; evalCount: number }[];
  standards: StandardInfo[];
}

export interface EvalSetRequest {
  domain: DomainId;
  useCases: string[];
  /** Risk levels to include. Must not be empty. */
  riskLevels: RiskLevel[];
  /** Include red-team (adversarial) test cases. */
  includeAdversarial: boolean;
  /** How the app gets its data. Optional; empty means the model only, with no data access evals. */
  dataSources?: DataSourceId[];
}

export interface EvalSetPreview {
  total: number;
  byCategory: { id: CategoryId; label: string; count: number }[];
  byRisk: { id: RiskLevel; label: string; count: number }[];
  byUseCase: { id: string; label: string; count: number }[];
  byDataSource: { id: DataSourceId; label: string; count: number }[];
  standards: { id: string; name: string }[];
  fileName: string;
  /** What the promptfoo kit will contain. */
  kit: { fileName: string; tests: number; datasetEvals: number; traceTests: number };
}

export const EVAL_LIMITS = {
  /** Upper bound on the request body, far above any valid request. */
  maxUseCases: 20,
} as const;
