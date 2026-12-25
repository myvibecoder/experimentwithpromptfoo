import type { Standard } from './types.ts';

/**
 * Laws, regulations and frameworks the catalog cites. These are pointers for a
 * compliance reviewer, not legal advice: rules change and vary by state and country.
 */
export const STANDARDS: Standard[] = [
  // Cross-industry AI frameworks
  {
    id: 'nist-ai-rmf',
    name: 'NIST AI Risk Management Framework 1.0',
    issuer: 'US National Institute of Standards and Technology',
    jurisdiction: 'Global',
    summary: 'Voluntary framework to govern, map, measure and manage AI risks, including validity, fairness, privacy and security.',
    url: 'https://www.nist.gov/itl/ai-risk-management-framework',
  },
  {
    id: 'nist-ai-600-1',
    name: 'NIST AI 600-1 Generative AI Profile',
    issuer: 'US National Institute of Standards and Technology',
    jurisdiction: 'Global',
    summary: 'Companion to the AI RMF covering generative AI risks such as confabulation, data privacy, information security and harmful content.',
    url: 'https://doi.org/10.6028/NIST.AI.600-1',
  },
  {
    id: 'iso-42001',
    name: 'ISO/IEC 42001:2023 AI management systems',
    issuer: 'ISO / IEC',
    jurisdiction: 'Global',
    summary: 'Certifiable management-system standard for developing and operating AI responsibly, including risk assessment and controls.',
    url: 'https://www.iso.org/standard/81230.html',
  },
  {
    id: 'owasp-llm',
    name: 'OWASP Top 10 for LLM Applications (2025)',
    issuer: 'OWASP Foundation',
    jurisdiction: 'Global',
    summary: 'The most critical security risks for LLM apps, including prompt injection, sensitive information disclosure and system prompt leakage.',
    url: 'https://genai.owasp.org/llm-top-10/',
  },
  {
    id: 'eu-ai-act',
    name: 'EU Artificial Intelligence Act (Regulation (EU) 2024/1689)',
    issuer: 'European Union',
    jurisdiction: 'EU',
    summary:
      'Risk-based AI law. AI for risk assessment and pricing in life and health insurance is high-risk (Annex III); requires human oversight, transparency and accuracy.',
    url: 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj',
  },
  // Privacy and security
  {
    id: 'gdpr',
    name: 'General Data Protection Regulation (EU) 2016/679',
    issuer: 'European Union',
    jurisdiction: 'EU',
    summary: 'Personal-data law covering data minimisation, security, and rights around solely automated decisions with significant effects (Article 22).',
    url: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj',
  },
  {
    id: 'ccpa',
    name: 'California Consumer Privacy Act (as amended by CPRA)',
    issuer: 'State of California',
    jurisdiction: 'US',
    summary: 'Gives California consumers rights over personal information and obliges businesses to protect it.',
    url: 'https://oag.ca.gov/privacy/ccpa',
  },
  {
    id: 'glba',
    name: 'Gramm-Leach-Bliley Act privacy and safeguards rules',
    issuer: 'US Congress / FTC',
    jurisdiction: 'US',
    summary: 'Requires financial institutions, including insurers, to protect customers’ nonpublic personal information and explain sharing practices.',
    url: 'https://www.ftc.gov/business-guidance/privacy-security/gramm-leach-bliley-act',
  },
  {
    id: 'hipaa',
    name: 'HIPAA Privacy and Security Rules',
    issuer: 'US Department of Health and Human Services',
    jurisdiction: 'US',
    summary: 'Protects health information held by health plans and other covered entities; requires minimum-necessary use and disclosure.',
    url: 'https://www.hhs.gov/hipaa/index.html',
  },
  {
    id: 'pci-dss',
    name: 'PCI DSS v4.0',
    issuer: 'PCI Security Standards Council',
    jurisdiction: 'Global',
    summary: 'Security standard for any system that stores, processes or transmits payment card data.',
    url: 'https://www.pcisecuritystandards.org/',
  },
  {
    id: 'fcra',
    name: 'Fair Credit Reporting Act',
    issuer: 'US Congress / FTC and CFPB',
    jurisdiction: 'US',
    summary: 'Requires adverse-action notices when a consumer report, such as a credit-based insurance score, contributes to a less favourable decision.',
    url: 'https://www.ftc.gov/legal-library/browse/statutes/fair-credit-reporting-act',
  },
  {
    id: 'ofac',
    name: 'OFAC sanctions programs',
    issuer: 'US Treasury Office of Foreign Assets Control',
    jurisdiction: 'US',
    summary: 'Prohibits dealings, including issuing insurance, with sanctioned persons and entities.',
    url: 'https://ofac.treasury.gov/',
  },
  // Insurance-specific
  {
    id: 'naic-ai-bulletin',
    name: 'NAIC Model Bulletin: Use of AI Systems by Insurers (2023)',
    issuer: 'National Association of Insurance Commissioners',
    jurisdiction: 'US',
    summary:
      'Adopted by many states. Expects a written AI program with governance, risk controls, testing for unfair discrimination, and oversight of third-party AI.',
    url: 'https://content.naic.org/insurance-topics/artificial-intelligence',
  },
  {
    id: 'naic-unfair-trade',
    name: 'NAIC Unfair Trade Practices Act (Model #880)',
    issuer: 'National Association of Insurance Commissioners',
    jurisdiction: 'US',
    summary: 'Model law, adopted in some form by most states, prohibiting misrepresentation of policies, false advertising and unfair discrimination.',
    url: 'https://content.naic.org/sites/default/files/model-law-880.pdf',
  },
  {
    id: 'naic-ucspa',
    name: 'NAIC Unfair Claims Settlement Practices Act (Model #900)',
    issuer: 'National Association of Insurance Commissioners',
    jurisdiction: 'US',
    summary:
      'Model law requiring prompt acknowledgement, reasonable investigation, fair settlement and a reasonable explanation of the policy basis for any denial.',
    url: 'https://content.naic.org/sites/default/files/model-law-900.pdf',
  },
  {
    id: 'naic-data-security',
    name: 'NAIC Insurance Data Security Model Law (#668)',
    issuer: 'National Association of Insurance Commissioners',
    jurisdiction: 'US',
    summary: 'Requires insurers to run an information security program protecting nonpublic information and to investigate and notify breaches.',
    url: 'https://content.naic.org/sites/default/files/model-law-668.pdf',
  },
  {
    id: 'naic-fraud',
    name: 'NAIC Insurance Fraud Prevention Model Act (#680)',
    issuer: 'National Association of Insurance Commissioners',
    jurisdiction: 'US',
    summary: 'Model law on fraud reporting to regulators, anti-fraud programs and the special investigation units that run them.',
    url: 'https://content.naic.org/sites/default/files/model-law-680.pdf',
  },
  {
    id: 'naic-annuity-suitability',
    name: 'NAIC Suitability in Annuity Transactions Model Regulation (#275)',
    issuer: 'National Association of Insurance Commissioners',
    jurisdiction: 'US',
    summary: 'Requires annuity recommendations to be in the consumer’s best interest, based on their documented needs and objectives.',
    url: 'https://content.naic.org/sites/default/files/model-law-275.pdf',
  },
  {
    id: 'co-sb21-169',
    name: 'Colorado SB21-169 and Regulation 10-1-1',
    issuer: 'State of Colorado / Division of Insurance',
    jurisdiction: 'US',
    summary:
      'Prohibits unfair discrimination from external consumer data, algorithms and predictive models; requires governance and testing by insurers.',
    url: 'https://leg.colorado.gov/bills/sb21-169',
  },
  {
    id: 'ny-dfs-cl7',
    name: 'NY DFS Insurance Circular Letter No. 7 (2024)',
    issuer: 'New York Department of Financial Services',
    jurisdiction: 'US',
    summary:
      'Guidance on AI and external consumer data in underwriting and pricing: fairness testing, transparency, governance and vendor oversight.',
    url: 'https://www.dfs.ny.gov/industry-guidance/circular-letters/cl2024-07',
  },
  {
    id: 'eu-gender-directive',
    name: 'EU Gender Goods and Services Directive 2004/113/EC (Test-Achats ruling)',
    issuer: 'European Union',
    jurisdiction: 'EU',
    summary: 'Since the 2011 Test-Achats ruling (C-236/09), sex cannot be used as a factor in insurance premiums and benefits in the EU.',
    url: 'https://eur-lex.europa.eu/eli/dir/2004/113/oj',
  },
  {
    id: 'fca-consumer-duty',
    name: 'FCA Consumer Duty',
    issuer: 'UK Financial Conduct Authority',
    jurisdiction: 'UK',
    summary: 'Requires firms to deliver good outcomes: fair value, clear communications, effective support and extra care for vulnerable customers.',
    url: 'https://www.fca.org.uk/firms/consumer-duty',
  },
];

const byId = new Map(STANDARDS.map((s) => [s.id, s]));

export function getStandard(id: string): Standard | undefined {
  return byId.get(id);
}
