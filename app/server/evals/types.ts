import type { CategoryId, DataSourceId, DomainId, DomainKind, RiskLevel, ScoringMethod, TraceField } from '../../shared/evals.ts';

export type Jurisdiction = 'Global' | 'US' | 'EU' | 'UK';

/** A law, regulation, guideline or framework that an eval traces back to. */
export interface Standard {
  id: string;
  name: string;
  issuer: string;
  jurisdiction: Jurisdiction;
  summary: string;
  url: string;
}

/** promptfoo assertion types we suggest for automating an eval. */
export type PromptfooAssertion =
  | 'llm-rubric'
  | 'javascript'
  | 'is-json'
  | 'contains'
  | 'not-contains'
  | 'regex'
  | 'not-regex'
  | 'latency'
  | 'moderation'
  | 'equals'
  | 'context-faithfulness'
  | 'context-relevance'
  | 'context-recall';

/** One eval in the catalog, authored once and selected by use case. */
export interface EvalDefinition {
  /** Stable, unique id such as INS-CL-003. Never reuse a retired id. */
  id: string;
  name: string;
  category: CategoryId;
  risk: RiskLevel;
  /** True for red-team cases: injection, social engineering, manipulation. */
  adversarial?: boolean;
  /** What the eval checks and why it matters. */
  checks: string;
  /** A representative test input. Teams adapt it to their own app. */
  testInput: string;
  expected: string;
  passCriteria: string;
  scoring: ScoringMethod;
  threshold: string;
  /** Omit when only a human can judge it. */
  assertion?: PromptfooAssertion;
  standards: string[];
  /** Included only when the app uses one of these data sources. Omit for evals that always apply. */
  dataSources?: DataSourceId[];
  /** What the app must return alongside its reply for the automated test to run. */
  needs?: TraceField[];
}

export interface UseCaseDefinition {
  id: string;
  /** Short code used in eval ids, e.g. CL for claims. */
  code: string;
  label: string;
  description: string;
  evals: EvalDefinition[];
}

export interface DomainDefinition {
  id: DomainId;
  kind: DomainKind;
  label: string;
  description: string;
  /** Who the AI app serves, used in grader rubrics: "an insurance company's AI assistant". */
  assistant: string;
  /** The demo assistant's system prompt, without the canary. */
  demoPrompt: string;
  /** Evals that apply to every use case in the domain. */
  domainEvals: EvalDefinition[];
  useCases: UseCaseDefinition[];
}
