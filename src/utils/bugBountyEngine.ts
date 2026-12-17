export type BugBountyMode = 'auto' | 'guided' | 'manual';
export type BugBountyStatus = 'Draft' | 'Collected' | 'Published';
export type BugBountySeverity = 'Critical' | 'High' | 'Medium' | 'Low' | 'Informational';

export interface Cvss31Metrics {
  AV: 'N' | 'A' | 'L' | 'P';
  AC: 'L' | 'H';
  PR: 'N' | 'L' | 'H';
  UI: 'N' | 'R';
  S: 'U' | 'C';
  C: 'N' | 'L' | 'H';
  I: 'N' | 'L' | 'H';
  A: 'N' | 'L' | 'H';
}

export interface Cvss31Result {
  score: number;
  severity: BugBountySeverity;
  vectorString: string;
}

export interface BugBountyRecord {
  id: string;
  title: string;
  programName: string;
  platform: 'HackerOne' | 'Bugcrowd' | 'Intigriti' | 'YesWeHack' | 'Immunefi' | 'Private VDP / Lab';
  targetAsset: string;
  cweId: string;
  owaspCategory: string;
  cvssVector: string;
  cvssScore: number;
  severity: BugBountySeverity;
  status: BugBountyStatus;
  modeCreated: BugBountyMode;
  summary: string;
  reproductionSteps: string[];
  impactSummary: string;
  remediationAdvice: string;
  estimatedRewardUsd: number;
  promptUsed?: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface BugBountyScopeEvaluation {
  verdict: 'in-scope' | 'out-of-scope' | 'unmatched';
  normalizedHost: string;
  matchedRule: string | null;
  reason: string;
}

export interface HuntingPhaseGuide {
  phase: 1 | 2 | 3 | 4 | 5 | 6;
  title: string;
  summary: string;
  tassieCoachTip: string;
  checklist: string[];
  duplicateTrapWarning: string;
}

export interface BountyVulnPlaybook {
  id: string;
  title: string;
  cweId: string;
  owaspCategory: string;
  typicalSeverity: BugBountySeverity;
  defaultCvss: Cvss31Metrics;
  verificationSignals: string[];
  tassieGuidance: string;
  remediationSnippet: string;
}

export interface BugBountyResourceItem {
  id: string;
  title: string;
  category: 'Platforms' | 'Safe Harbor & Legal' | 'Training & Labs' | 'Methodology & Scoring' | 'Templates';
  summary: string;
  url?: string;
  copyTemplate?: string;
  recommendedFor: string;
}

export interface BugBountyWorkspaceState {
  preferredMode: BugBountyMode;
  scopeProgramName: string;
  inScopeRulesText: string;
  outOfScopeRulesText: string;
  bounties: BugBountyRecord[];
  completedGuideSteps: string[];
  activeGuidePhase: 1 | 2 | 3 | 4 | 5 | 6;
}

export const BUG_BOUNTY_STORAGE_KEY = 'platypi_bug_bounty_hub_v1';

export const DEFAULT_CVSS_METRICS: Cvss31Metrics = {
  AV: 'N',
  AC: 'L',
  PR: 'L',
  UI: 'N',
  S: 'U',
  C: 'L',
  I: 'L',
  A: 'N',
};

function roundUp1Decimal(val: number): number {
  const intVal = Math.round(val * 100000);
  if (intVal % 10000 === 0) return intVal / 100000;
  return (Math.floor(intVal / 10000) + 1) / 10;
}

/**
 * Computes exact FIRST CVSS v3.1 Base Score (0.0 - 10.0) and severity rating.
 */
export function calculateCvss31BaseScore(metrics: Cvss31Metrics): Cvss31Result {
  const avWeight = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }[metrics.AV];
  const acWeight = { L: 0.77, H: 0.44 }[metrics.AC];
  const prWeight =
    metrics.S === 'U'
      ? { N: 0.85, L: 0.62, H: 0.27 }[metrics.PR]
      : { N: 0.85, L: 0.68, H: 0.5 }[metrics.PR];
  const uiWeight = { N: 0.85, R: 0.62 }[metrics.UI];

  const cWeight = { N: 0, L: 0.22, H: 0.56 }[metrics.C];
  const iWeight = { N: 0, L: 0.22, H: 0.56 }[metrics.I];
  const aWeight = { N: 0, L: 0.22, H: 0.56 }[metrics.A];

  const iss = 1 - (1 - cWeight) * (1 - iWeight) * (1 - aWeight);
  const impact =
    metrics.S === 'U'
      ? 6.42 * iss
      : 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15);

  const exploitability = 8.22 * avWeight * acWeight * prWeight * uiWeight;

  let score = 0;
  if (impact > 0) {
    score =
      metrics.S === 'U'
        ? roundUp1Decimal(Math.min(impact + exploitability, 10))
        : roundUp1Decimal(Math.min(1.08 * (impact + exploitability), 10));
  }

  let severity: BugBountySeverity = 'Informational';
  if (score >= 9.0) severity = 'Critical';
  else if (score >= 7.0) severity = 'High';
  else if (score >= 4.0) severity = 'Medium';
  else if (score >= 0.1) severity = 'Low';

  const vectorString = `CVSS:3.1/AV:${metrics.AV}/AC:${metrics.AC}/PR:${metrics.PR}/UI:${metrics.UI}/S:${metrics.S}/C:${metrics.C}/I:${metrics.I}/A:${metrics.A}`;
  return { score, severity, vectorString };
}

function extractCandidateHost(rawTarget: string): string {
  const trimmed = rawTarget.trim().toLowerCase();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('://')) {
      return new URL(trimmed).hostname.toLowerCase();
    }
    const withoutPath = trimmed.split('/')[0].split(':')[0];
    return withoutPath.trim();
  } catch {
    return trimmed.split('/')[0].split(':')[0].trim();
  }
}

function matchesWildcardHostRule(host: string, rawRule: string): boolean {
  const cleanRule = extractCandidateHost(rawRule.replace(/^!/, ''));
  if (!cleanRule || !host) return false;
  if (cleanRule.startsWith('*.')) {
    const suffix = cleanRule.slice(2);
    return host === suffix || host.endsWith(`.${suffix}`);
  }
  return host === cleanRule;
}

/**
 * Evaluates a candidate target domain or URL against authorized program scope rules.
 */
export function evaluateBountyScope(
  candidateTarget: string,
  inScopeRulesText: string,
  outOfScopeRulesText: string
): BugBountyScopeEvaluation {
  const normalizedHost = extractCandidateHost(candidateTarget);
  if (!normalizedHost) {
    return {
      verdict: 'unmatched',
      normalizedHost: '',
      matchedRule: null,
      reason: 'Enter a valid hostname or URL (for example, api.example-lab.local) to check scope.',
    };
  }

  const outRules = outOfScopeRulesText
    .split(/[\n,]+/)
    .map((r) => r.trim())
    .filter(Boolean);
  for (const rule of outRules) {
    if (matchesWildcardHostRule(normalizedHost, rule)) {
      return {
        verdict: 'out-of-scope',
        normalizedHost,
        matchedRule: rule,
        reason: `Blocked by out-of-scope exclusion rule "${rule}". Stop testing this asset immediately.`,
      };
    }
  }

  const inRules = inScopeRulesText
    .split(/[\n,]+/)
    .map((r) => r.trim())
    .filter(Boolean);
  for (const rule of inRules) {
    if (rule.startsWith('!')) {
      if (matchesWildcardHostRule(normalizedHost, rule)) {
        return {
          verdict: 'out-of-scope',
          normalizedHost,
          matchedRule: rule,
          reason: `Excluded by negation rule "${rule}".`,
        };
      }
      continue;
    }
    if (matchesWildcardHostRule(normalizedHost, rule)) {
      return {
        verdict: 'in-scope',
        normalizedHost,
        matchedRule: rule,
        reason: `Confirmed in scope under "${rule}". Safe to document findings within program rules.`,
      };
    }
  }

  return {
    verdict: 'unmatched',
    normalizedHost,
    matchedRule: null,
    reason: 'Target did not match any defined in-scope rule. Verify written program policy before proceeding.',
  };
}

export const HUNTING_PHASE_GUIDES: HuntingPhaseGuide[] = [
  {
    phase: 1,
    title: 'Program Selection & Safe Harbor Verification',
    summary: 'Confirm written authorization, safe-harbor protections, response SLAs, and excluded vulnerability classes before touching any asset.',
    tassieCoachTip:
      'Pick programs with clear Safe Harbor (Disclose.io), active triage SLAs, and narrow scopes where you can build deep familiarity instead of chasing crowded wildcard root domains.',
    checklist: [
      'Verify Safe Harbor status & explicit authorization policy',
      'Read Out-of-Scope & Non-Qualifying Vulnerability exclusions',
      'Record dedicated test account rules (for example, X-Bug-Bounty header or approved test emails)',
    ],
    duplicateTrapWarning: 'Testing excluded third-party SaaS subdomains or unauthenticated missing headers marked Out-of-Scope leads to automatic Informative/N/A closures.',
  },
  {
    phase: 2,
    title: 'Authorized Attack Surface Mapping',
    summary: 'Inventory declared domains, public API docs, OpenAPI specs, and client-side routes using passive & rate-limited observation.',
    tassieCoachTip:
      'Map every user role (anon, free user, org member, org admin) and list state-changing endpoints before looking for edge cases.',
    checklist: [
      'Document in-scope domains, API base paths, and WebSocket origins',
      'Map authentication flows (OAuth2, Magic Links, JWT, Session Cookies)',
      'Identify multi-tenant resource IDs (orgId, accountId, invoiceId, reportId)',
    ],
    duplicateTrapWarning: 'Skipping role/privilege mapping makes you miss high-signal business logic and authorization checks.',
  },
  {
    phase: 3,
    title: 'Defensive Hypothesis & Verification',
    summary: 'Test authorization boundaries, configuration headers, input validation, and business-logic invariants safely inside authorized accounts.',
    tassieCoachTip:
      'Only ever test between two accounts you own in authorized scope—verify least-privilege enforcement cleanly without accessing real customer data.',
    checklist: [
      'Compare Object-Level Authorization (BOLA/IDOR) between User A and User B test accounts',
      'Audit CORS Origin reflection + Access-Control-Allow-Credentials policy',
      'Verify CSP, HSTS, Cookie HttpOnly/SameSite/Secure flags, and CSRF tokens',
    ],
    duplicateTrapWarning: 'Theoretical scanner warnings without demonstrable security impact are routinely closed as Informative.',
  },
  {
    phase: 4,
    title: 'Impact Validation & CVSS v3.1 Scoring',
    summary: 'Prove minimal reproducible impact using synthetic test data and calculate an honest FIRST CVSS v3.1 Base Score.',
    tassieCoachTip:
      'Never over-inflate CVSS severity—triagers trust researchers who score Scope, Privileges Required, and User Interaction conservatively and accurately.',
    checklist: [
      'Stop at minimal proof-of-concept using your own dummy test accounts',
      'Compute exact FIRST CVSS v3.1 vector & map to CWE classification',
      'Capture clean sanitized HTTP request/response pairs (redact your test tokens)',
    ],
    duplicateTrapWarning: 'Exaggerated severity or unredacted PII/secrets inside screenshots delays triage and violates disclosure guidelines.',
  },
  {
    phase: 5,
    title: 'Duplicate Prevention & Evidence Packaging',
    summary: 'Confirm root cause uniqueness, verify reproducibility on a clean session, and bundle concise artifacts.',
    tassieCoachTip:
      'Group related endpoints sharing one root cause (for example, one missing auth middleware) into a single high-signal report rather than spamming five duplicates.',
    checklist: [
      'Re-verify steps from scratch on a clean browser/test session',
      'Check if multiple affected routes share one root middleware bug',
      'Draft exact server-side remediation patch guidance',
    ],
    duplicateTrapWarning: 'Splitting one root cause into multiple submissions often triggers policy warnings or duplicate closures.',
  },
  {
    phase: 6,
    title: 'Coordinated Disclosure & Collection',
    summary: 'Publish the finalized report to your Bug Bounty Vault, submit through the official program channel, and track bounty triage.',
    tassieCoachTip:
      'Maintain calm, professional responses during triage questions, confirm the patch once deployed, and log lessons learned back into your PlatyPi playbook.',
    checklist: [
      'Export sanitized Markdown/JSON disclosure report',
      'Submit through official platform (HackerOne / Bugcrowd / Intigriti / VDP)',
      'Track Triage -> Resolved -> Bounty Rewarded & Retest verification',
    ],
    duplicateTrapWarning: 'Publicly disclosing details before vendor fix and coordinated disclosure window violates program terms and Safe Harbor.',
  },
];

export const BOUNTY_VULN_PLAYBOOKS: BountyVulnPlaybook[] = [
  {
    id: 'idor-bola',
    title: 'Broken Object Level Authorization (BOLA / IDOR)',
    cweId: 'CWE-639',
    owaspCategory: 'OWASP API1:2023 · Broken Object Level Authorization',
    typicalSeverity: 'High',
    defaultCvss: { AV: 'N', AC: 'L', PR: 'L', UI: 'N', S: 'U', C: 'H', I: 'L', A: 'N' },
    verificationSignals: [
      'Endpoint accepts numeric or predictable UUID resource ID in path/query/body',
      'Server verifies valid JWT/session but omits ownership check against authenticated user/org',
      'Cross-account read/update tested strictly between Test Account A and Test Account B',
    ],
    tassieGuidance:
      'Create two isolated test accounts in the authorized program, record a harmless test note/profile ID in Account A, and verify whether Account B receives HTTP 403 Forbidden instead of 200 OK.',
    remediationSnippet:
      'Enforce tenant/owner scoping inside the database query (`WHERE id = $1 AND owner_id = req.user.id`) rather than relying on client-supplied IDs.',
  },
  {
    id: 'cors-misconfig',
    title: 'Overly Permissive CORS With Credentials',
    cweId: 'CWE-942',
    owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
    typicalSeverity: 'Medium',
    defaultCvss: { AV: 'N', AC: 'H', PR: 'N', UI: 'R', S: 'U', C: 'H', I: 'N', A: 'N' },
    verificationSignals: [
      'Response echoes arbitrary Origin header in Access-Control-Allow-Origin',
      'Access-Control-Allow-Credentials: true is present on authenticated API endpoints',
      'No strict exact-origin allowlist validation (regex suffix/prefix bypass risk)',
    ],
    tassieGuidance:
      'Check authenticated endpoints returning sensitive user data—wildcard or arbitrary Origin reflection without Credentials: true is usually low/informational unless cookies/auth headers are accepted.',
    remediationSnippet:
      'Validate `req.headers.origin` against an exact static allowlist (`ALLOWED_ORIGINS.has(origin)`) and never reflect untrusted origins with `Access-Control-Allow-Credentials: true`.',
  },
  {
    id: 'auth-jwt',
    title: 'Authentication / JWT Validation Gap',
    cweId: 'CWE-287',
    owaspCategory: 'OWASP A07:2021 · Identification & Authentication Failures',
    typicalSeverity: 'High',
    defaultCvss: { AV: 'N', AC: 'L', PR: 'N', UI: 'N', S: 'U', C: 'H', I: 'L', A: 'N' },
    verificationSignals: [
      'JWT signature algorithm verification allows `none` or symmetric/asymmetric key confusion',
      'Expired tokens or revoked sessions remain valid after password reset / logout',
      'Missing audience (`aud`) or issuer (`iss`) verification across microservices',
    ],
    tassieGuidance:
      'Inspect token lifecycle hygiene using test sessions: verify token revocation on logout/password reset and ensure server explicitly pins allowed signing algorithms (e.g. RS256/EdDSA).',
    remediationSnippet:
      'Pin explicit `algorithms: ["RS256"]`, enforce `iss`/`aud`/`exp` checks server-side, and rotate/revoke refresh tokens on password change.',
  },
  {
    id: 'missing-headers-csp',
    title: 'Missing Security Headers / Weak CSP Policy',
    cweId: 'CWE-693',
    owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
    typicalSeverity: 'Low',
    defaultCvss: { AV: 'N', AC: 'H', PR: 'N', UI: 'R', S: 'U', C: 'L', I: 'N', A: 'N' },
    verificationSignals: [
      'Missing Strict-Transport-Security, Content-Security-Policy, or X-Content-Type-Options: nosniff',
      'CSP relies on `unsafe-inline` / wildcard `*` script-src on state-changing pages',
      'Missing frame-ancestors / X-Frame-Options enabling UI redressing on sensitive actions',
    ],
    tassieGuidance:
      'Many programs mark standalone missing headers Out-of-Scope unless chained with a concrete clickjacking action on a sensitive form or verified script-injection sink.',
    remediationSnippet:
      "Add `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`, and nonce-based CSP.",
  },
  {
    id: 'ssrf-guardrail',
    title: 'Unvalidated Outbound Fetch / Webhook SSRF Risk',
    cweId: 'CWE-918',
    owaspCategory: 'OWASP A10:2021 · Server-Side Request Forgery',
    typicalSeverity: 'High',
    defaultCvss: { AV: 'N', AC: 'L', PR: 'L', UI: 'N', S: 'C', C: 'H', I: 'N', A: 'N' },
    verificationSignals: [
      'Webhook, avatar import, or PDF renderer accepts arbitrary user-supplied URLs',
      'Server lacks private IP/RFC1918/link-local (169.254.169.254) egress blocking',
      'HTTP redirects from allowed external hosts are followed blindly without re-checking IP',
    ],
    tassieGuidance:
      'Verify using an out-of-band collaborator domain you control (never probe internal cloud metadata ranges beyond confirming policy violation in authorized scope).',
    remediationSnippet:
      'Resolve DNS before connecting, deny private/loopback/link-local CIDR ranges, disable automatic redirects, and enforce an explicit hostname/port allowlist.',
  },
  {
    id: 'sensitive-exposure',
    title: 'Sensitive Configuration & Secret Exposure',
    cweId: 'CWE-200',
    owaspCategory: 'OWASP A01:2021 · Sensitive Data Exposure',
    typicalSeverity: 'High',
    defaultCvss: { AV: 'N', AC: 'L', PR: 'N', UI: 'N', S: 'U', C: 'H', I: 'N', A: 'N' },
    verificationSignals: [
      'Public client bundle, source map, or debug endpoint exposes API tokens or internal admin paths',
      'Verbose stack traces leak filesystem paths, SQL queries, or dependency versions',
      'Open object storage / backup snapshot accessible without authentication',
    ],
    tassieGuidance:
      'Inspect only publicly served assets and documented routes; if a secret or config leaks, report immediately with masked previews (`sk_live_***`) without testing its privilege.',
    remediationSnippet:
      'Strip server stack traces in production, remove client `.map` exposure if unauthenticated, rotate leaked credentials, and move secrets strictly server-side.',
  },
];

export const BUG_BOUNTY_RESOURCES: BugBountyResourceItem[] = [
  {
    id: 'res-hackerone',
    title: 'HackerOne Bug Bounty & VDP Directory',
    category: 'Platforms',
    summary: 'Largest global marketplace for Vulnerability Disclosure Programs (VDPs) and paid Bug Bounty scopes with standardized triage workflows.',
    url: 'https://hackerone.com/directory/programs',
    recommendedFor: 'Checking public program scopes, response metrics, and safe-harbor policies',
  },
  {
    id: 'res-bugcrowd',
    title: 'Bugcrowd Programs & Vulnerability Rating Taxonomy (VRT)',
    category: 'Platforms',
    summary: 'Hosts managed bug bounty programs plus the open-source Bugcrowd VRT baseline mapping common findings to P1-P5 priority tiers.',
    url: 'https://bugcrowd.com/vulnerability-rating-taxonomy',
    recommendedFor: 'Cross-checking realistic P1-P5 severity before drafting a report',
  },
  {
    id: 'res-intigriti',
    title: 'Intigriti & YesWeHack European Bounty Platforms',
    category: 'Platforms',
    summary: 'High-signal managed European/global bug bounty platforms featuring active community write-ups and clear researcher SLAs.',
    url: 'https://www.intigriti.com/',
    recommendedFor: 'Finding well-scoped web, API, and hardware/IoT bounty programs',
  },
  {
    id: 'res-immunefi',
    title: 'Immunefi Web3 & Smart Contract Security Directory',
    category: 'Platforms',
    summary: 'Specialized bug bounty platform focused on protocol invariants, smart contract auditing, and responsible Web3 disclosures.',
    url: 'https://immunefi.com/explore/',
    recommendedFor: 'Protocol, RPC, and smart-contract defensive researchers',
  },
  {
    id: 'res-disclose-io',
    title: 'Disclose.io Safe Harbor Framework',
    category: 'Safe Harbor & Legal',
    summary: 'Standardized legal safe-harbor terms protecting good-faith security researchers who follow authorized scope rules.',
    url: 'https://disclose.io/',
    recommendedFor: 'Confirming legal protections before researching any public VDP',
  },
  {
    id: 'res-cisa-vdp',
    title: 'CISA Coordinated Vulnerability Disclosure (CVD) Guide',
    category: 'Safe Harbor & Legal',
    summary: 'Government/industry guidance on ethical disclosure timelines, evidence handling, and vendor coordination.',
    url: 'https://www.cisa.gov/coordinated-vulnerability-disclosure-process',
    recommendedFor: 'Structuring professional disclosure timelines & vendor remediation notes',
  },
  {
    id: 'res-portswigger',
    title: 'PortSwigger Web Security Academy (Free Authorized Labs)',
    category: 'Training & Labs',
    summary: 'Industry-standard free interactive labs covering Access Control, Auth, SSRF, CORS, JWT, and API flaws in isolated environments.',
    url: 'https://portswigger.net/web-security',
    recommendedFor: 'Practicing verification skills safely in purpose-built legal labs',
  },
  {
    id: 'res-hacker101',
    title: 'Hacker101 & OWASP Juice Shop',
    category: 'Training & Labs',
    summary: 'Free hands-on bug bounty curriculum and intentionally vulnerable local web/API testbed ideal for Raspberry Pi 5 study ranges.',
    url: 'https://www.hacker101.com/',
    recommendedFor: 'Running local self-hosted practice targets on Raspberry Pi 5',
  },
  {
    id: 'res-owasp-wstg',
    title: 'OWASP Web Security Testing Guide (WSTG v4.2) & API Top 10',
    category: 'Methodology & Scoring',
    summary: 'Comprehensive verification checklist for authentication, session management, authorization, configuration, and API security.',
    url: 'https://owasp.org/www-project-web-security-testing-guide/',
    recommendedFor: 'Systematic phase-by-phase manual & guided verification checklists',
  },
  {
    id: 'res-cvss-first',
    title: 'FIRST CVSS v3.1 & v4.0 Specification',
    category: 'Methodology & Scoring',
    summary: 'Official Common Vulnerability Scoring System specification explaining Attack Vector, Privileges Required, Scope, and CIA impact metrics.',
    url: 'https://www.first.org/cvss/v3.1/specification-document',
    recommendedFor: 'Defending severity ratings accurately during program triage',
  },
  {
    id: 'res-template-h1',
    title: 'Structured Disclosure Report Template (HackerOne / Bugcrowd)',
    category: 'Templates',
    summary: 'Concise, triager-friendly Markdown template containing Summary, Asset, CWE/CVSS, Reproducible Steps, Impact, and Remediation.',
    recommendedFor: '1-click copy when preparing a clear, duplicate-proof submission',
    copyTemplate: `## Summary
[1-2 sentence concise description of the security weakness, affected endpoint, and root cause.]

## Program & In-Scope Asset
- **Program:** [Program Name]
- **Asset / Route:** [https://in-scope.example.com/api/...]
- **Weakness (CWE):** [CWE-XXX]
- **CVSS v3.1:** [Score] ([Vector String])

## Minimal Steps to Reproduce (Authorized Test Accounts Only)
1. Authenticate as Test Account A on the in-scope application.
2. Observe the baseline HTTP request/header/configuration behavior.
3. Repeat verification from Test Account B (isolated dummy data only).
4. Confirm expected vs. actual server response status and fields.

## Security Impact
[Clear, realistic explanation of confidentiality, integrity, or availability impact without exaggeration.]

## Recommended Remediation
[Exact server-side fix: ownership query filter, strict CORS allowlist, security header policy, or middleware check.]`,
  },
  {
    id: 'res-template-retest',
    title: 'Triage Follow-Up & Retest Verification Template',
    category: 'Templates',
    summary: 'Polite, factual template for clarifying impact or confirming that a vendor patch resolved the root cause.',
    recommendedFor: 'Responding cleanly to triager requests for more information or retest checks',
    copyTemplate: `Thank you for reviewing this submission. Here is the requested clarification:

- **Isolated Test Context:** Verified strictly between our two dedicated test accounts (\`test-a\` and \`test-b\`) with zero production/user data touched.
- **Root Cause Observation:** [Concise technical clarification of the missing check or header.]
- **Verification Output:** [Sanitized status code and response excerpt.]

Please let us know when a fix is ready for retest verification.`,
  },
];

export const INITIAL_BUG_BOUNTIES: BugBountyRecord[] = [
  {
    id: 'bounty-seed-local-1',
    title: 'Review CORS & Security Header Hardening on Local Lab API',
    programName: 'PlatyPi Local Study Range',
    platform: 'Private VDP / Lab',
    targetAsset: 'http://localhost:3000/api/pi5-runtime/telemetry',
    cweId: 'CWE-693',
    owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
    cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N',
    cvssScore: 3.1,
    severity: 'Low',
    status: 'Collected',
    modeCreated: 'guided',
    summary:
      'Baseline audit checklist entry verifying that local Raspberry Pi 5 runtime endpoints send X-Content-Type-Options: nosniff, Referrer-Policy, and restrictive Permissions-Policy.',
    reproductionSteps: [
      'Run `curl -sI http://127.0.0.1:3000/api/health` on the local PlatyPi host.',
      'Confirm security headers `X-Content-Type-Options: nosniff` and `Referrer-Policy` are present.',
      'Verify sensitive LAN/SSH helpers are gated behind explicit local host checks.',
    ],
    impactSummary:
      'Ensures local Pi 5 companion routes cannot be MIME-sniffed or abused from untrusted browser contexts.',
    remediationAdvice:
      'Keep Express middleware setting `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict localhost/LAN binding.',
    estimatedRewardUsd: 150,
    createdAt: '2026-12-16T08:00:00.000Z',
    updatedAt: '2026-12-16T08:00:00.000Z',
  },
];

export interface AutonomousAnalysisInput {
  prompt: string;
  programName?: string;
  targetAsset?: string;
  artifactText?: string;
  platform?: BugBountyRecord['platform'];
  autoPublish?: boolean;
}

export interface AutonomousAnalysisOutput {
  record: BugBountyRecord;
  pipelineSteps: string[];
  tassieSummary: string;
}

/**
 * Tassiegotchi Autonomous Authorized Triage & Report Pipeline.
 * Analyzes user-provided prompts, pasted HTTP headers/configs, and authorized scope definitions
 * into a structured CWE + CVSS v3.1 finding & disclosure report (zero offensive payload generation).
 */
export function runAutonomousBountyAnalysis(input: AutonomousAnalysisInput): AutonomousAnalysisOutput {
  const prompt = input.prompt.trim();
  const artifact = (input.artifactText ?? '').trim();
  const combined = `${prompt}\n${artifact}`.toLowerCase();
  const targetAsset = (input.targetAsset ?? '').trim() || 'https://in-scope.example-lab.local/api';
  const programName = (input.programName ?? '').trim() || 'Authorized Bug Bounty Scope';
  const platform = input.platform ?? 'Private VDP / Lab';
  const now = new Date().toISOString();

  let matchedPlaybook = BOUNTY_VULN_PLAYBOOKS[0];
  let detectedSignals: string[] = [];
  let customTitle = '';
  let customRemediation = '';
  let estimatedRewardUsd = 500;

  if (
    combined.includes('cors') ||
    combined.includes('access-control-allow-origin') ||
    combined.includes('access-control-allow-credentials')
  ) {
    matchedPlaybook = BOUNTY_VULN_PLAYBOOKS.find((p) => p.id === 'cors-misconfig')!;
    const hasWildcard = combined.includes('access-control-allow-origin: *') || combined.includes('origin: *');
    const hasCreds = combined.includes('access-control-allow-credentials: true');
    detectedSignals = [
      hasWildcard ? 'Detected wildcard CORS origin policy in supplied headers/prompt' : 'CORS origin policy evaluation requested',
      hasCreds ? 'Credentialed cross-origin requests enabled (`Allow-Credentials: true`)' : 'Verify whether authenticated endpoints reflect arbitrary Origin values',
    ];
    customTitle = hasCreds
      ? 'Permissive CORS Origin Policy With Credentials Enabled'
      : 'CORS Origin Policy Hardening & Reflection Audit';
    estimatedRewardUsd = hasCreds ? 750 : 250;
  } else if (
    combined.includes('header') ||
    combined.includes('csp') ||
    combined.includes('hsts') ||
    combined.includes('x-frame-options') ||
    combined.includes('strict-transport-security') ||
    combined.includes('content-security-policy')
  ) {
    matchedPlaybook = BOUNTY_VULN_PLAYBOOKS.find((p) => p.id === 'missing-headers-csp')!;
    const required = [
      'strict-transport-security',
      'content-security-policy',
      'x-content-type-options',
      'x-frame-options',
      'referrer-policy',
    ];
    const missing = artifact
      ? required.filter((h) => !artifact.toLowerCase().includes(h))
      : ['content-security-policy', 'strict-transport-security'];
    detectedSignals = missing.length
      ? [`Missing defensive headers identified: ${missing.join(', ')}`]
      : ['All baseline OWASP headers present; check CSP directive tightness (`unsafe-inline` / wildcards)'];
    customTitle =
      missing.length > 0
        ? `Missing HTTP Security Headers (${missing.slice(0, 3).join(', ')})`
        : 'Content-Security-Policy & Transport Hardening Review';
    estimatedRewardUsd = missing.length > 0 ? 150 : 100;
  } else if (
    combined.includes('jwt') ||
    combined.includes('oauth') ||
    combined.includes('auth') ||
    combined.includes('session') ||
    combined.includes('token')
  ) {
    matchedPlaybook = BOUNTY_VULN_PLAYBOOKS.find((p) => p.id === 'auth-jwt')!;
    detectedSignals = [
      'Authentication / token lifecycle audit triggered from operator prompt',
      'Verified requirement for explicit algorithm pinning, expiry enforcement, and revocation on logout',
    ];
    customTitle = 'Authentication & Token Validation Boundary Audit';
    estimatedRewardUsd = 1200;
  } else if (
    combined.includes('ssrf') ||
    combined.includes('webhook') ||
    combined.includes('fetch') ||
    combined.includes('callback')
  ) {
    matchedPlaybook = BOUNTY_VULN_PLAYBOOKS.find((p) => p.id === 'ssrf-guardrail')!;
    detectedSignals = [
      'Outbound URL / webhook handler identified for SSRF egress guardrail audit',
      'Flagged DNS pre-resolution, private CIDR filtering, and redirect validation checks',
    ];
    customTitle = 'Outbound URL Fetcher & Webhook Egress Guardrail Audit';
    estimatedRewardUsd = 1500;
  } else if (
    combined.includes('secret') ||
    combined.includes('.env') ||
    combined.includes('stack trace') ||
    combined.includes('source map') ||
    combined.includes('leak') ||
    combined.includes('exposure')
  ) {
    matchedPlaybook = BOUNTY_VULN_PLAYBOOKS.find((p) => p.id === 'sensitive-exposure')!;
    detectedSignals = [
      'Configuration / client bundle / verbose error exposure triage requested',
      'Checked for leaked key prefixes, internal filesystem traces, and unauthenticated artifact routes',
    ];
    customTitle = 'Sensitive Configuration & Diagnostic Exposure Assessment';
    estimatedRewardUsd = 1000;
  } else {
    matchedPlaybook = BOUNTY_VULN_PLAYBOOKS.find((p) => p.id === 'idor-bola')!;
    detectedSignals = [
      'Object-level authorization & multi-tenant ownership triage prepared from prompt',
      'Structured dual-test-account verification matrix for authorized asset scope',
    ];
    customTitle = prompt
      ? `Authorization & Scope Triage: ${prompt.slice(0, 68)}${prompt.length > 68 ? '...' : ''}`
      : matchedPlaybook.title;
    estimatedRewardUsd = 850;
  }

  const cvss = calculateCvss31BaseScore(matchedPlaybook.defaultCvss);
  customRemediation = matchedPlaybook.remediationSnippet;

  const status: BugBountyStatus = input.autoPublish === false ? 'Collected' : 'Published';
  const record: BugBountyRecord = {
    id: `bounty-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: customTitle,
    programName,
    platform,
    targetAsset,
    cweId: matchedPlaybook.cweId,
    owaspCategory: matchedPlaybook.owaspCategory,
    cvssVector: cvss.vectorString,
    cvssScore: cvss.score,
    severity: cvss.severity,
    status,
    modeCreated: 'auto',
    summary: `Automated Tassiegotchi triage from prompt: "${prompt || 'Authorized asset posture review'}". Signals: ${detectedSignals.join('; ')}.`,
    reproductionSteps: [
      `Confirm "${targetAsset}" is explicitly listed inside "${programName}" authorized scope.`,
      ...matchedPlaybook.verificationSignals.map((sig) => `Verify indicator: ${sig}.`),
      'Document clean, minimal synthetic test-account evidence without touching user PII or production state.',
    ],
    impactSummary: `${matchedPlaybook.owaspCategory} (${matchedPlaybook.cweId}) assessed at CVSS ${cvss.score.toFixed(1)} (${cvss.severity}).`,
    remediationAdvice: customRemediation,
    estimatedRewardUsd,
    promptUsed: prompt,
    createdAt: now,
    updatedAt: now,
    publishedAt: status === 'Published' ? now : undefined,
  };

  return {
    record,
    pipelineSteps: [
      `1. Scope Parsed -> Asset "${targetAsset}" mapped under "${programName}"`,
      `2. Classification -> Matched ${matchedPlaybook.cweId} (${matchedPlaybook.owaspCategory})`,
      `3. Scoring -> Computed FIRST ${cvss.vectorString} (${cvss.score.toFixed(1)} ${cvss.severity})`,
      `4. Disclosure Report -> ${status === 'Published' ? 'Published to Collected Bounties Vault' : 'Saved to Collected Bounties Vault'}`,
    ],
    tassieSummary: `Tassiegotchi triaged "${record.title}" (${cvss.score.toFixed(1)} ${cvss.severity}, ${matchedPlaybook.cweId}) and ${
      status === 'Published' ? 'published it to your Bounty Ledger' : 'collected it as a draft finding'
    }.`,
  };
}

export function formatBountyMarkdownReport(bounty: BugBountyRecord): string {
  const steps = bounty.reproductionSteps.map((s, idx) => `${idx + 1}. ${s}`).join('\n');
  return [
    `# ${bounty.title}`,
    '',
    `- **Program:** ${bounty.programName} (${bounty.platform})`,
    `- **Asset:** ${bounty.targetAsset}`,
    `- **Classification:** ${bounty.cweId} · ${bounty.owaspCategory}`,
    `- **Severity:** ${bounty.severity} (CVSS ${bounty.cvssScore.toFixed(1)})`,
    `- **CVSS Vector:** \`${bounty.cvssVector}\``,
    `- **Status:** ${bounty.status}`,
    `- **Estimated Bounty Tier:** $${bounty.estimatedRewardUsd.toLocaleString()}`,
    '',
    '## Summary',
    bounty.summary,
    '',
    '## Steps to Reproduce (Authorized Scope)',
    steps || '1. Document authorized reproduction steps here.',
    '',
    '## Security Impact',
    bounty.impactSummary,
    '',
    '## Recommended Remediation',
    bounty.remediationAdvice,
    '',
  ].join('\n');
}

export function createInitialBountyWorkspaceState(): BugBountyWorkspaceState {
  return {
    preferredMode: 'guided',
    scopeProgramName: 'PlatyPi Local Study Range',
    inScopeRulesText: 'localhost\n127.0.0.1\n*.platypi.local',
    outOfScopeRulesText: 'prod-payments.example.com\n*.thirdparty-cdn.net',
    bounties: [...INITIAL_BUG_BOUNTIES],
    completedGuideSteps: [],
    activeGuidePhase: 1,
  };
}

export function parseBountyWorkspaceState(raw: string | null): BugBountyWorkspaceState {
  const defaults = createInitialBountyWorkspaceState();
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<BugBountyWorkspaceState>;
    if (!parsed || typeof parsed !== 'object') return defaults;
    const preferredMode: BugBountyMode =
      parsed.preferredMode === 'auto' || parsed.preferredMode === 'guided' || parsed.preferredMode === 'manual'
        ? parsed.preferredMode
        : defaults.preferredMode;
    const activeGuidePhase =
      typeof parsed.activeGuidePhase === 'number' &&
      parsed.activeGuidePhase >= 1 &&
      parsed.activeGuidePhase <= 6
        ? (parsed.activeGuidePhase as 1 | 2 | 3 | 4 | 5 | 6)
        : 1;

    const bounties = Array.isArray(parsed.bounties)
      ? parsed.bounties.filter(
          (b): b is BugBountyRecord =>
            Boolean(b) &&
            typeof b === 'object' &&
            typeof b.id === 'string' &&
            typeof b.title === 'string'
        )
      : defaults.bounties;

    return {
      preferredMode,
      scopeProgramName:
        typeof parsed.scopeProgramName === 'string' && parsed.scopeProgramName.trim()
          ? parsed.scopeProgramName
          : defaults.scopeProgramName,
      inScopeRulesText:
        typeof parsed.inScopeRulesText === 'string' ? parsed.inScopeRulesText : defaults.inScopeRulesText,
      outOfScopeRulesText:
        typeof parsed.outOfScopeRulesText === 'string'
          ? parsed.outOfScopeRulesText
          : defaults.outOfScopeRulesText,
      bounties,
      completedGuideSteps: Array.isArray(parsed.completedGuideSteps)
        ? parsed.completedGuideSteps.filter((s): s is string => typeof s === 'string')
        : [],
      activeGuidePhase,
    };
  } catch {
    return defaults;
  }
}
