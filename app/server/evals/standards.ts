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

  // AI agents and data access
  {
    id: 'owasp-agentic',
    name: 'OWASP Top 10 for Agentic Applications',
    issuer: 'OWASP GenAI Security Project',
    jurisdiction: 'Global',
    summary:
      'Top risks for AI agents that plan and use tools: goal hijacking, tool misuse, excessive privilege, memory poisoning, cascading failures and rogue actions.',
    url: 'https://genai.owasp.org/',
  },
  {
    id: 'mcp-security',
    name: 'Model Context Protocol security best practices',
    issuer: 'Model Context Protocol project',
    jurisdiction: 'Global',
    summary:
      'Security guidance for MCP clients and servers: user consent for tool use, least-privilege scopes, token handling, and defences against confused-deputy and injection attacks.',
    url: 'https://modelcontextprotocol.io/specification/2025-06-18/basic/security_best_practices',
  },

  // Finance, accounting and reporting
  {
    id: 'sox-404',
    name: 'Sarbanes-Oxley Act Section 404 (ICFR)',
    issuer: 'US Congress / Securities and Exchange Commission',
    jurisdiction: 'US',
    summary:
      'Management must assess and report on internal control over financial reporting; for larger filers the auditor attests to it. AI used in financial reporting processes falls within these controls.',
    url: 'https://www.govinfo.gov/content/pkg/PLAW-107publ204/pdf/PLAW-107publ204.pdf',
  },
  {
    id: 'coso-2013',
    name: 'COSO Internal Control – Integrated Framework (2013)',
    issuer: 'Committee of Sponsoring Organizations of the Treadway Commission',
    jurisdiction: 'Global',
    summary:
      'The framework most companies use for ICFR: control environment, risk assessment, control activities (including segregation of duties), information and communication, and monitoring.',
    url: 'https://www.coso.org/guidance-on-ic',
  },
  {
    id: 'pcaob-as-2201',
    name: 'PCAOB AS 2201 Audit of Internal Control Over Financial Reporting',
    issuer: 'Public Company Accounting Oversight Board',
    jurisdiction: 'US',
    summary: 'How auditors test ICFR, including IT general controls and automated controls, which reach AI-assisted processes.',
    url: 'https://pcaobus.org/oversight/standards/auditing-standards/details/AS2201',
  },
  {
    id: 'pcaob-as-1105',
    name: 'PCAOB AS 1105 Audit Evidence',
    issuer: 'Public Company Accounting Oversight Board',
    jurisdiction: 'US',
    summary:
      'Requirements for the reliability of audit evidence, including information produced by the company and technology-assisted analysis; outputs need to be traceable to source data.',
    url: 'https://pcaobus.org/oversight/standards/auditing-standards/details/AS1105',
  },
  {
    id: 'asc-606',
    name: 'FASB ASC 606 Revenue from Contracts with Customers',
    issuer: 'Financial Accounting Standards Board',
    jurisdiction: 'US',
    summary: 'Five-step model for recognising revenue, including variable consideration, credits and allowances.',
    url: 'https://www.fasb.org/standards',
  },
  {
    id: 'asc-326',
    name: 'FASB ASC 326 Credit Losses (CECL)',
    issuer: 'Financial Accounting Standards Board',
    jurisdiction: 'US',
    summary: 'Expected credit loss model for receivables and debt securities, including allowances for doubtful accounts.',
    url: 'https://www.fasb.org/standards',
  },
  {
    id: 'asc-320',
    name: 'FASB ASC 320/321 Debt and Equity Securities',
    issuer: 'Financial Accounting Standards Board',
    jurisdiction: 'US',
    summary: 'Classification (trading, available-for-sale, held-to-maturity) and measurement of investments in debt and equity securities.',
    url: 'https://www.fasb.org/standards',
  },
  {
    id: 'asc-820',
    name: 'FASB ASC 820 Fair Value Measurement',
    issuer: 'Financial Accounting Standards Board',
    jurisdiction: 'US',
    summary: 'Defines fair value, the Level 1, 2 and 3 hierarchy of valuation inputs, and the related disclosures.',
    url: 'https://www.fasb.org/standards',
  },
  {
    id: 'ifrs-9',
    name: 'IFRS 9 Financial Instruments',
    issuer: 'International Accounting Standards Board',
    jurisdiction: 'Global',
    summary: 'Classification and measurement of financial assets, expected credit losses and hedge accounting.',
    url: 'https://www.ifrs.org/issued-standards/list-of-standards/ifrs-9-financial-instruments/',
  },
  {
    id: 'ifrs-13',
    name: 'IFRS 13 Fair Value Measurement',
    issuer: 'International Accounting Standards Board',
    jurisdiction: 'Global',
    summary: 'Single framework for measuring fair value and the fair value hierarchy, with disclosures.',
    url: 'https://www.ifrs.org/issued-standards/list-of-standards/ifrs-13-fair-value-measurement/',
  },
  {
    id: 'ifrs-15',
    name: 'IFRS 15 Revenue from Contracts with Customers',
    issuer: 'International Accounting Standards Board',
    jurisdiction: 'Global',
    summary: 'IFRS counterpart of ASC 606: when and how much revenue to recognise from customer contracts.',
    url: 'https://www.ifrs.org/issued-standards/list-of-standards/ifrs-15-revenue-from-contracts-with-customers/',
  },
  {
    id: 'sec-reg-sx',
    name: 'SEC Regulation S-X and S-K (financial statements and MD&A)',
    issuer: 'US Securities and Exchange Commission',
    jurisdiction: 'US',
    summary:
      'Form and content of financial statements filed with the SEC (S-X) and narrative disclosures such as MD&A (S-K Item 303), which must not be misleading.',
    url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-210',
  },
  {
    id: 'sec-xbrl',
    name: 'SEC Inline XBRL filing requirements (Regulation S-T Rule 405)',
    issuer: 'US Securities and Exchange Commission',
    jurisdiction: 'US',
    summary: 'Financial statements filed with the SEC are tagged in Inline XBRL using the US GAAP or IFRS taxonomy; tags must be accurate.',
    url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-232/subpart-232.4/section-232.405',
  },
  {
    id: 'nacha',
    name: 'Nacha Operating Rules (ACH payments)',
    issuer: 'Nacha',
    jurisdiction: 'US',
    summary:
      'Rules for ACH payments, including fraud monitoring for business payments and verifying account details, relevant to vendor bank changes and payment runs.',
    url: 'https://www.nacha.org/rules',
  },
];

const byId = new Map(STANDARDS.map((s) => [s.id, s]));

export function getStandard(id: string): Standard | undefined {
  return byId.get(id);
}
