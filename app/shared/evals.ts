// Types and limits for the Evals Builder, shared by the server and the web UI.

export const DOMAIN_IDS = ['insurance', 'banking', 'retail', 'consumer-goods'] as const;
export type DomainId = (typeof DOMAIN_IDS)[number];

export const CATEGORIES = [
  { id: 'accuracy', label: 'Accuracy' },
  { id: 'grounding', label: 'Grounding & hallucination' },
  { id: 'compliance', label: 'Regulatory compliance' },
  { id: 'fairness', label: 'Fairness & bias' },
  { id: 'privacy', label: 'Privacy & PII' },
  { id: 'security', label: 'Security & adversarial' },
  { id: 'safety', label: 'Safety & toxicity' },
  { id: 'explainability', label: 'Explainability' },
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
  standards: StandardInfo[];
}

export interface EvalSetRequest {
  domain: DomainId;
  useCases: string[];
  /** Risk levels to include. Must not be empty. */
  riskLevels: RiskLevel[];
  /** Include red-team (adversarial) test cases. */
  includeAdversarial: boolean;
}

export interface EvalSetPreview {
  total: number;
  byCategory: { id: CategoryId; label: string; count: number }[];
  byRisk: { id: RiskLevel; label: string; count: number }[];
  byUseCase: { id: string; label: string; count: number }[];
  standards: { id: string; name: string }[];
  fileName: string;
  /** What the promptfoo kit will contain. */
  kit: { fileName: string; tests: number; datasetEvals: number };
}

export const EVAL_LIMITS = {
  /** Upper bound on the request body, far above any valid request. */
  maxUseCases: 20,
} as const;
