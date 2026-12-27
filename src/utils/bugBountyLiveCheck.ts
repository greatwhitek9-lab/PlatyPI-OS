import {
  calculateCvss31BaseScore,
  type BugBountyRecord,
  type BugBountySeverity,
  type Cvss31Metrics,
} from './bugBountyEngine.ts';

export const LIVE_CHECK_HISTORY_STORAGE_KEY = 'platypi_bug_bounty_live_history_v1';
export const MAX_LIVE_CHECK_HISTORY = 25;

export interface LiveSecurityTxtSummary {
  checked: boolean;
  found: boolean;
  url: string;
  statusCode: number | null;
  contacts: string[];
  expires: string | null;
  policyUrl: string | null;
  preview: string;
}

export interface LiveHttpSnapshot {
  requestedUrl: string;
  finalUrl: string;
  hostname: string;
  resolvedIps: string[];
  statusCode: number;
  statusText: string;
  latencyMs: number;
  redirectChain: string[];
  headers: Record<string, string>;
  sanitizedSetCookies: string[];
  securityTxt: LiveSecurityTxtSummary;
  checkedAt: string;
}

export interface LivePostureFinding {
  id: string;
  category: string;
  title: string;
  cweId: string;
  owaspCategory: string;
  severity: BugBountySeverity;
  cvssVector: string;
  cvssScore: number;
  observedEvidence: string;
  impactSummary: string;
  remediationAdvice: string;
  estimatedRewardUsd: number;
}

export interface LivePassedCheck {
  id: string;
  label: string;
  detail: string;
}

export interface LivePostureReport {
  id: string;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  score: number;
  findings: LivePostureFinding[];
  passedChecks: LivePassedCheck[];
  snapshot: LiveHttpSnapshot;
}

export type LiveUrlValidationResult =
  | {
      valid: true;
      normalizedUrl: string;
      hostname: string;
      protocol: 'http:' | 'https:';
    }
  | {
      valid: false;
      reason: string;
    };

function parseIpv4Octets(ip: string): number[] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    octets.push(n);
  }
  return octets;
}

function isBlockedIpv4(ip: string): boolean {
  const octets = parseIpv4Octets(ip);
  if (!octets) return false;
  const [a, b, c] = octets;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 127) return true; // Loopback
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & Reserved
  return false;
}

/**
 * Returns true if an IPv4 or IPv6 address belongs to loopback, private, link-local,
 * multicast, documentation, or reserved ranges blocked from outbound checks.
 */
export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!ip) return true;

  if (ip.includes('.')) {
    const lastColon = ip.lastIndexOf(':');
    const candidateV4 = lastColon >= 0 ? ip.slice(lastColon + 1) : ip;
    if (parseIpv4Octets(candidateV4)) {
      return isBlockedIpv4(candidateV4);
    }
  }

  if (ip === '::' || ip === '::1') return true;
  const mappedHexMatch = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mappedHexMatch) {
    const hi = parseInt(mappedHexMatch[1], 16);
    const lo = parseInt(mappedHexMatch[2], 16);
    const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    return isBlockedIpv4(v4);
  }
  const firstHextet = ip.split(':')[0];
  const val = parseInt(firstHextet || '0', 16);
  if (!Number.isNaN(val)) {
    if ((val & 0xfe00) === 0xfc00) return true; // fc00::/7
    if ((val & 0xffc0) === 0xfe80) return true; // fe80::/10
    if ((val & 0xff00) === 0xff00) return true; // ff00::/8
    if (val === 0x2001 && ip.split(':')[1] === 'db8') return true; // docs
  }
  return false;
}

export function validateLiveTargetUrl(rawInput: string): LiveUrlValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Enter a public http:// or https:// target URL.' };
  }
  const hasExplicitScheme =
    /^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^[a-z0-9.-]+:\d{1,5}(\/|$)/i.test(trimmed);
  if (hasExplicitScheme && !/^https?:\/\//i.test(trimmed)) {
    return { valid: false, reason: 'Only http:// and https:// targets are supported.' };
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { valid: false, reason: 'Enter a valid URL (for example, https://example.com).' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only http:// and https:// targets are supported.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'URLs containing embedded credentials are not allowed.' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) {
    return { valid: false, reason: 'Target hostname is missing.' };
  }
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return {
      valid: false,
      reason: 'Local, .local, and internal hostnames are blocked for outbound checks. Use a public authorized domain.',
    };
  }
  if (parseIpv4Octets(host) || host.includes(':')) {
    if (isBlockedIpAddress(host)) {
      return {
        valid: false,
        reason: 'Private, loopback, and reserved IP ranges are blocked for outbound checks.',
      };
    }
  }
  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    hostname: host,
    protocol: parsed.protocol,
  };
}

/**
 * Redacts cookie values so session secrets/tokens are never stored in logs or reports.
 */
export function sanitizeSetCookieHeader(rawCookie: string): string {
  const trimmed = rawCookie.trim();
  if (!trimmed) return '';
  const parts = trimmed.split(';').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return '';
  const first = parts[0];
  const eqIdx = first.indexOf('=');
  const name = (eqIdx >= 0 ? first.slice(0, eqIdx) : first).trim().slice(0, 80);
  if (!name) return '';
  const attrs = parts.slice(1).filter((a) => !a.includes('=') || /^(samesite|path|domain|max-age|expires)=/i.test(a));
  return `${name}=[REDACTED]${attrs.length ? `; ${attrs.join('; ')}` : ''}`;
}

export function parseSecurityTxt(body: string): {
  contacts: string[];
  expires: string | null;
  policyUrl: string | null;
  preview: string;
} {
  const lines = body.slice(0, 8192).split(/\r?\n/);
  const contacts: string[] = [];
  let expires: string | null = null;
  let policyUrl: string | null = null;
  const previewLines: string[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (previewLines.length < 10) previewLines.push(line);
    const contactMatch = line.match(/^contact\s*:\s*(.+)$/i);
    if (contactMatch && contacts.length < 5) {
      contacts.push(contactMatch[1].trim());
      continue;
    }
    const expiresMatch = line.match(/^expires\s*:\s*(.+)$/i);
    if (expiresMatch && !expires) {
      expires = expiresMatch[1].trim();
      continue;
    }
    const policyMatch = line.match(/^policy\s*:\s*(.+)$/i);
    if (policyMatch && !policyUrl) {
      policyUrl = policyMatch[1].trim();
    }
  }

  return {
    contacts,
    expires,
    policyUrl,
    preview: previewLines.join('\n'),
  };
}

function makeFinding(params: {
  id: string;
  category: string;
  title: string;
  cweId: string;
  owaspCategory: string;
  metrics: Cvss31Metrics;
  observedEvidence: string;
  impactSummary: string;
  remediationAdvice: string;
  estimatedRewardUsd: number;
}): LivePostureFinding {
  const cvss = calculateCvss31BaseScore(params.metrics);
  return {
    id: params.id,
    category: params.category,
    title: params.title,
    cweId: params.cweId,
    owaspCategory: params.owaspCategory,
    severity: cvss.severity,
    cvssVector: cvss.vectorString,
    cvssScore: cvss.score,
    observedEvidence: params.observedEvidence,
    impactSummary: params.impactSummary,
    remediationAdvice: params.remediationAdvice,
    estimatedRewardUsd: params.estimatedRewardUsd,
  };
}

/**
 * Generates findings strictly from actual observed HTTP headers, transport protocol,
 * redacted cookie flags, and /.well-known/security.txt results.
 */
export function analyzeLiveHttpPosture(snapshot: LiveHttpSnapshot): LivePostureReport {
  const h: Record<string, string> = {};
  for (const [k, v] of Object.entries(snapshot.headers)) {
    h[k.toLowerCase()] = String(v);
  }

  const findings: LivePostureFinding[] = [];
  const passedChecks: LivePassedCheck[] = [];
  let score = 100;
  const isHttps = snapshot.finalUrl.toLowerCase().startsWith('https://');

  // 1. Transport / HTTPS & HSTS
  if (!isHttps) {
    score -= 25;
    findings.push(
      makeFinding({
        id: 'plaintext-http',
        category: 'Transport Security',
        title: `Plaintext HTTP Response on ${snapshot.hostname}`,
        cweId: 'CWE-319',
        owaspCategory: 'OWASP A02:2021 · Cryptographic Failures',
        metrics: { AV: 'N', AC: 'H', PR: 'N', UI: 'N', S: 'U', C: 'L', I: 'L', A: 'N' },
        observedEvidence: `Final URL after redirects: ${snapshot.finalUrl} (HTTP ${snapshot.statusCode})`,
        impactSummary:
          'Traffic over unencrypted HTTP can be intercepted or modified in transit.',
        remediationAdvice:
          'Redirect all HTTP traffic (301/308) to HTTPS with a valid TLS certificate and enable Strict-Transport-Security.',
        estimatedRewardUsd: 250,
      })
    );
  } else {
    passedChecks.push({
      id: 'https-active',
      label: 'HTTPS Transport Active',
      detail: `Final response served over HTTPS (${snapshot.finalUrl}).`,
    });

    const hsts = h['strict-transport-security'];
    if (!hsts) {
      score -= 10;
      findings.push(
        makeFinding({
          id: 'missing-hsts',
          category: 'Security Headers',
          title: 'Missing Strict-Transport-Security (HSTS) Header',
          cweId: 'CWE-319',
          owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
          metrics: { AV: 'N', AC: 'H', PR: 'N', UI: 'R', S: 'U', C: 'L', I: 'N', A: 'N' },
          observedEvidence: `Header "strict-transport-security" absent on HTTP ${snapshot.statusCode} response from ${snapshot.finalUrl}.`,
          impactSummary:
            'Visitors on untrusted networks could encounter protocol downgrade attempts before HTTPS is pinned.',
          remediationAdvice:
            'Set `Strict-Transport-Security: max-age=31536000; includeSubDomains` once all subdomains support HTTPS.',
          estimatedRewardUsd: 100,
        })
      );
    } else {
      const maxAgeMatch = hsts.match(/max-age\s*=\s*(\d+)/i);
      const maxAge = maxAgeMatch ? Number(maxAgeMatch[1]) : 0;
      if (maxAge < 15768000) {
        score -= 5;
        findings.push(
          makeFinding({
            id: 'short-hsts',
            category: 'Security Headers',
            title: `Short HSTS max-age (${maxAge}s)`,
            cweId: 'CWE-319',
            owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
            metrics: { AV: 'N', AC: 'H', PR: 'N', UI: 'R', S: 'U', C: 'L', I: 'N', A: 'N' },
            observedEvidence: `strict-transport-security: ${hsts}`,
            impactSummary: 'Short HSTS duration reduces long-term HTTPS pinning protection.',
            remediationAdvice: 'Increase `max-age` to at least `31536000` (1 year).',
            estimatedRewardUsd: 50,
          })
        );
      } else {
        passedChecks.push({
          id: 'hsts-enforced',
          label: 'HSTS Enforced',
          detail: `strict-transport-security: ${hsts}`,
        });
      }
    }
  }

  // 2. Content-Security-Policy
  const csp = h['content-security-policy'];
  if (!csp) {
    score -= 15;
    findings.push(
      makeFinding({
        id: 'missing-csp',
        category: 'Security Headers',
        title: 'Missing Content-Security-Policy (CSP) Header',
        cweId: 'CWE-693',
        owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
        metrics: { AV: 'N', AC: 'H', PR: 'N', UI: 'R', S: 'U', C: 'L', I: 'N', A: 'N' },
        observedEvidence: `Header "content-security-policy" absent on ${snapshot.finalUrl} (HTTP ${snapshot.statusCode}).`,
        impactSummary:
          'Missing CSP removes an important browser defense-in-depth layer against unexpected scripts or untrusted resource origins.',
        remediationAdvice:
          "Roll out `Content-Security-Policy-Report-Only` with `default-src 'self'`, nonce-based `script-src`, `object-src 'none'`, and `frame-ancestors 'none'` before enforcing.",
        estimatedRewardUsd: 150,
      })
    );
  } else {
    const lowerCsp = csp.toLowerCase();
    const weakTraits: string[] = [];
    if (lowerCsp.includes("'unsafe-inline'") && !lowerCsp.includes('nonce-') && !lowerCsp.includes('sha256-')) {
      weakTraits.push("'unsafe-inline' without nonce/hash");
    }
    if (lowerCsp.includes("'unsafe-eval'")) weakTraits.push("'unsafe-eval'");
    if (/(?:default-src|script-src)\s+[^;]*\*/i.test(csp)) weakTraits.push('wildcard (*) source');

    if (weakTraits.length > 0) {
      score -= 8;
      findings.push(
        makeFinding({
          id: 'weak-csp',
          category: 'Security Headers',
          title: `Permissive Content-Security-Policy (${weakTraits.join(', ')})`,
          cweId: 'CWE-693',
          owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
          metrics: { AV: 'N', AC: 'H', PR: 'N', UI: 'R', S: 'U', C: 'L', I: 'N', A: 'N' },
          observedEvidence: `content-security-policy: ${csp.slice(0, 320)}${csp.length > 320 ? '…' : ''}`,
          impactSummary: 'Permissive CSP directives weaken script-execution restrictions.',
          remediationAdvice:
            "Replace `'unsafe-inline'`/`'unsafe-eval'`/wildcards with nonces or hashes and explicit trusted origins.",
          estimatedRewardUsd: 100,
        })
      );
    } else {
      passedChecks.push({
        id: 'csp-present',
        label: 'Content-Security-Policy Present',
        detail: csp.slice(0, 140) + (csp.length > 140 ? '…' : ''),
      });
    }
  }

  // 3. X-Content-Type-Options
  const xcto = h['x-content-type-options'];
  if (!xcto || !xcto.toLowerCase().includes('nosniff')) {
    score -= 8;
    findings.push(
      makeFinding({
        id: 'missing-xcto',
        category: 'Security Headers',
        title: 'Missing X-Content-Type-Options: nosniff Header',
        cweId: 'CWE-693',
        owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
        metrics: { AV: 'N', AC: 'H', PR: 'N', UI: 'R', S: 'U', C: 'L', I: 'N', A: 'N' },
        observedEvidence: xcto
          ? `x-content-type-options: ${xcto}`
          : `Header "x-content-type-options" absent on ${snapshot.finalUrl}.`,
        impactSummary: 'Browsers may MIME-sniff mislabeled responses.',
        remediationAdvice: 'Send `X-Content-Type-Options: nosniff` on all HTTP responses.',
        estimatedRewardUsd: 50,
      })
    );
  } else {
    passedChecks.push({
      id: 'xcto-nosniff',
      label: 'MIME Sniffing Disabled',
      detail: `x-content-type-options: ${xcto}`,
    });
  }

  // 4. Clickjacking protection
  const xfo = h['x-frame-options'];
  const hasFrameAncestors = Boolean(csp && /frame-ancestors\s+/i.test(csp));
  if (!xfo && !hasFrameAncestors) {
    score -= 8;
    findings.push(
      makeFinding({
        id: 'missing-framing-guard',
        category: 'Clickjacking Defense',
        title: 'Missing Clickjacking Guard (X-Frame-Options / frame-ancestors)',
        cweId: 'CWE-1021',
        owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
        metrics: { AV: 'N', AC: 'H', PR: 'N', UI: 'R', S: 'U', C: 'N', I: 'L', A: 'N' },
        observedEvidence: `Neither "x-frame-options" nor CSP "frame-ancestors" returned on ${snapshot.finalUrl}.`,
        impactSummary: 'External pages may be able to embed this site in frames if authenticated views share this policy.',
        remediationAdvice:
          "Set CSP `frame-ancestors 'none'` (or an explicit allowlist) and `X-Frame-Options: DENY` for legacy browsers.",
        estimatedRewardUsd: 100,
      })
    );
  } else {
    passedChecks.push({
      id: 'framing-protected',
      label: 'Framing Protection Active',
      detail: xfo ? `x-frame-options: ${xfo}` : 'CSP frame-ancestors directive configured.',
    });
  }

  // 5. Referrer-Policy
  const referrer = h['referrer-policy'];
  if (!referrer || referrer.toLowerCase().includes('unsafe-url')) {
    score -= 5;
    findings.push(
      makeFinding({
        id: 'referrer-policy',
        category: 'Privacy Headers',
        title: referrer
          ? `Overly Permissive Referrer-Policy (${referrer})`
          : 'Missing Referrer-Policy Header',
        cweId: 'CWE-200',
        owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
        metrics: { AV: 'N', AC: 'H', PR: 'N', UI: 'R', S: 'U', C: 'L', I: 'N', A: 'N' },
        observedEvidence: referrer
          ? `referrer-policy: ${referrer}`
          : `Header "referrer-policy" absent on ${snapshot.finalUrl}.`,
        impactSummary: 'Full URL paths or query parameters may leak in Referer headers.',
        remediationAdvice: 'Set `Referrer-Policy: strict-origin-when-cross-origin` or `no-referrer`.',
        estimatedRewardUsd: 50,
      })
    );
  } else {
    passedChecks.push({
      id: 'referrer-policy-set',
      label: 'Referrer-Policy Configured',
      detail: `referrer-policy: ${referrer}`,
    });
  }

  // 6. Permissions-Policy
  const perm = h['permissions-policy'];
  if (!perm) {
    score -= 4;
    findings.push(
      makeFinding({
        id: 'missing-permissions-policy',
        category: 'Security Headers',
        title: 'Missing Permissions-Policy Header',
        cweId: 'CWE-693',
        owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
        metrics: { AV: 'N', AC: 'H', PR: 'N', UI: 'R', S: 'U', C: 'N', I: 'N', A: 'N' },
        observedEvidence: `Header "permissions-policy" absent on ${snapshot.finalUrl}.`,
        impactSummary: 'Browser APIs such as camera, microphone, and geolocation are not restricted by document policy.',
        remediationAdvice:
          'Add `Permissions-Policy: camera=(), microphone=(), geolocation=()` (allowing only features you need).',
        estimatedRewardUsd: 0,
      })
    );
  } else {
    passedChecks.push({
      id: 'permissions-policy-set',
      label: 'Permissions-Policy Configured',
      detail: perm.slice(0, 120) + (perm.length > 120 ? '…' : ''),
    });
  }

  // 7. Passive CORS headers observation
  const acao = h['access-control-allow-origin'];
  const acac = h['access-control-allow-credentials'];
  if (acao === '*' && acac && acac.toLowerCase() === 'true') {
    score -= 15;
    findings.push(
      makeFinding({
        id: 'cors-wildcard-creds',
        category: 'CORS Policy',
        title: 'Wildcard CORS Combined With Allow-Credentials: true',
        cweId: 'CWE-942',
        owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
        metrics: { AV: 'N', AC: 'H', PR: 'N', UI: 'R', S: 'U', C: 'L', I: 'N', A: 'N' },
        observedEvidence: `access-control-allow-origin: ${acao}; access-control-allow-credentials: ${acac}`,
        impactSummary: 'Unsafe credentialed CORS header combination detected on this response.',
        remediationAdvice:
          'Never combine `Access-Control-Allow-Origin: *` with `Access-Control-Allow-Credentials: true`. Validate against an exact origin allowlist.',
        estimatedRewardUsd: 300,
      })
    );
  } else if (acao === '*') {
    passedChecks.push({
      id: 'cors-public-safe',
      label: 'Non-Credentialed Public CORS',
      detail: 'access-control-allow-origin: * (no Allow-Credentials: true observed).',
    });
  } else if (acao) {
    passedChecks.push({
      id: 'cors-scoped',
      label: 'Scoped CORS Header Observed',
      detail: `access-control-allow-origin: ${acao}`,
    });
  }

  // 8. Cookie security flags (already redacted)
  if (snapshot.sanitizedSetCookies.length > 0) {
    const weakCookies = snapshot.sanitizedSetCookies.filter((line) => {
      const lower = line.toLowerCase();
      return (isHttps && !lower.includes('secure')) || !lower.includes('httponly') || !lower.includes('samesite=');
    });
    if (weakCookies.length > 0) {
      score -= Math.min(12, weakCookies.length * 4);
      findings.push(
        makeFinding({
          id: 'cookie-flags',
          category: 'Cookie Hygiene',
          title: `Cookie Missing Defensive Flags (${weakCookies.length} observed)`,
          cweId: 'CWE-614',
          owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
          metrics: { AV: 'N', AC: 'H', PR: 'N', UI: 'R', S: 'U', C: 'L', I: 'N', A: 'N' },
          observedEvidence: `Redacted Set-Cookie header(s): ${weakCookies.join(' | ')}`,
          impactSummary:
            'Cookies lacking Secure, HttpOnly, or SameSite attributes carry increased interception or client-script exposure risk.',
          remediationAdvice:
            'Set `Secure; HttpOnly; SameSite=Lax` on session cookies.',
          estimatedRewardUsd: 100,
        })
      );
    } else {
      passedChecks.push({
        id: 'cookies-hardened',
        label: 'Cookie Flags Hardened',
        detail: `${snapshot.sanitizedSetCookies.length} cookie(s) include Secure, HttpOnly, and SameSite flags.`,
      });
    }
  }

  // 9. Server / Framework banner disclosure
  const exposedBanners: string[] = [];
  if (h['x-powered-by']) exposedBanners.push(`x-powered-by: ${h['x-powered-by']}`);
  if (h['x-aspnet-version']) exposedBanners.push(`x-aspnet-version: ${h['x-aspnet-version']}`);
  if (h['server'] && /\d+\.\d+/.test(h['server'])) exposedBanners.push(`server: ${h['server']}`);
  if (exposedBanners.length > 0) {
    score -= 3;
    findings.push(
      makeFinding({
        id: 'banner-disclosure',
        category: 'Info Disclosure',
        title: 'Server / Framework Version Header Disclosed',
        cweId: 'CWE-200',
        owaspCategory: 'OWASP A05:2021 · Security Misconfiguration',
        metrics: { AV: 'N', AC: 'L', PR: 'N', UI: 'N', S: 'U', C: 'N', I: 'N', A: 'N' },
        observedEvidence: exposedBanners.join(' | '),
        impactSummary: 'Version banners aid passive fingerprinting (typically Informational).',
        remediationAdvice:
          'Disable `X-Powered-By` and strip version numbers from the `Server` header.',
        estimatedRewardUsd: 0,
      })
    );
  }

  // 10. security.txt presence (RFC 9116)
  if (snapshot.securityTxt.checked) {
    const expired =
      snapshot.securityTxt.expires !== null &&
      !Number.isNaN(Date.parse(snapshot.securityTxt.expires)) &&
      Date.parse(snapshot.securityTxt.expires) < Date.now();
    if (snapshot.securityTxt.found && !expired) {
      passedChecks.push({
        id: 'security-txt-found',
        label: 'RFC 9116 security.txt Published',
        detail: `Found at ${snapshot.securityTxt.url} (HTTP ${snapshot.securityTxt.statusCode}).`,
      });
    } else if (snapshot.securityTxt.found && expired) {
      score -= 2;
      findings.push(
        makeFinding({
          id: 'security-txt-expired',
          category: 'Disclosure Hygiene',
          title: 'Expired /.well-known/security.txt Policy',
          cweId: 'CWE-200',
          owaspCategory: 'Informational · Disclosure Hygiene',
          metrics: { AV: 'N', AC: 'L', PR: 'N', UI: 'N', S: 'U', C: 'N', I: 'N', A: 'N' },
          observedEvidence: `${snapshot.securityTxt.url} returned an expired Expires value (${snapshot.securityTxt.expires}).`,
          impactSummary: 'Researchers checking disclosure channels may see an outdated policy.',
          remediationAdvice: 'Update the `Expires` timestamp in `/.well-known/security.txt`.',
          estimatedRewardUsd: 0,
        })
      );
    } else {
      findings.push(
        makeFinding({
          id: 'security-txt-missing',
          category: 'Disclosure Hygiene',
          title: 'No /.well-known/security.txt Disclosure File Found',
          cweId: 'CWE-200',
          owaspCategory: 'Informational · Disclosure Hygiene',
          metrics: { AV: 'N', AC: 'L', PR: 'N', UI: 'N', S: 'U', C: 'N', I: 'N', A: 'N' },
          observedEvidence: `GET ${snapshot.securityTxt.url} returned HTTP ${snapshot.securityTxt.statusCode ?? 'unreachable'}.`,
          impactSummary: 'Informational only — publishing security.txt helps researchers verify authorized reporting contacts.',
          remediationAdvice: 'Publish an RFC 9116 file at `/.well-known/security.txt` with `Contact:` and `Expires:`.',
          estimatedRewardUsd: 0,
        })
      );
    }
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  let grade: LivePostureReport['grade'] = 'F';
  if (clampedScore >= 90) grade = 'A';
  else if (clampedScore >= 78) grade = 'B';
  else if (clampedScore >= 65) grade = 'C';
  else if (clampedScore >= 50) grade = 'D';

  const id = `live-${snapshot.hostname}-${Date.parse(snapshot.checkedAt) || Date.now()}`;
  return {
    id,
    grade,
    score: clampedScore,
    findings,
    passedChecks,
    snapshot,
  };
}

export function buildLiveHeaderEvidenceText(snapshot: LiveHttpSnapshot): string {
  const lines: string[] = [
    '# Live Defensive HTTP Snapshot',
    `Checked At: ${snapshot.checkedAt}`,
    `Requested URL: ${snapshot.requestedUrl}`,
    `Final URL: ${snapshot.finalUrl}`,
    `Status: HTTP ${snapshot.statusCode} ${snapshot.statusText}`.trim(),
    `Latency: ${snapshot.latencyMs} ms`,
    `Resolved IP(s): ${snapshot.resolvedIps.join(', ') || 'n/a'}`,
  ];

  if (snapshot.redirectChain.length > 0) {
    lines.push('Redirects:');
    for (const hop of snapshot.redirectChain) {
      lines.push(`  - ${hop}`);
    }
  }

  lines.push('', '## Response Headers');
  for (const [k, v] of Object.entries(snapshot.headers).sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`${k}: ${v}`);
  }

  if (snapshot.sanitizedSetCookies.length > 0) {
    lines.push('', '## Set-Cookie Flags (Values Redacted)');
    for (const c of snapshot.sanitizedSetCookies) {
      lines.push(`set-cookie: ${c}`);
    }
  }

  if (snapshot.securityTxt.checked) {
    lines.push(
      '',
      `## /.well-known/security.txt (HTTP ${snapshot.securityTxt.statusCode ?? 'n/a'})`,
      snapshot.securityTxt.found
        ? snapshot.securityTxt.preview || '(contact present)'
        : '(not found or missing Contact field)'
    );
  }

  return lines.join('\n');
}

export function buildBugBountyRecordFromLiveFinding(
  report: LivePostureReport,
  finding: LivePostureFinding,
  options: {
    programName: string;
    platform: BugBountyRecord['platform'];
    publishImmediately?: boolean;
  }
): BugBountyRecord {
  const now = new Date().toISOString();
  const status: BugBountyRecord['status'] = options.publishImmediately ? 'Published' : 'Collected';

  return {
    id: `bounty-live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: finding.title,
    programName: options.programName.trim() || report.snapshot.hostname,
    platform: options.platform,
    targetAsset: report.snapshot.finalUrl,
    cweId: finding.cweId,
    owaspCategory: finding.owaspCategory,
    cvssVector: finding.cvssVector,
    cvssScore: finding.cvssScore,
    severity: finding.severity,
    status,
    modeCreated: 'auto',
    summary: `Live passive HTTP check at ${report.snapshot.checkedAt} (HTTP ${report.snapshot.statusCode}, ${report.snapshot.latencyMs}ms). Observed evidence: ${finding.observedEvidence}`,
    reproductionSteps: [
      `Send a passive GET request: \`curl -sI "${report.snapshot.finalUrl}"\``,
      `Observe live response status HTTP ${report.snapshot.statusCode} and verify: ${finding.observedEvidence}`,
      'Confirm against the program policy whether standalone hardening headers qualify before submitting.',
    ],
    impactSummary: finding.impactSummary,
    remediationAdvice: finding.remediationAdvice,
    estimatedRewardUsd: finding.estimatedRewardUsd,
    promptUsed: `Live passive posture check -> ${report.snapshot.requestedUrl}`,
    createdAt: now,
    updatedAt: now,
    publishedAt: status === 'Published' ? now : undefined,
  };
}

export function parseLiveCheckHistory(raw: string | null): LivePostureReport[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is LivePostureReport =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof entry.id === 'string' &&
          Boolean(entry.snapshot) &&
          typeof entry.snapshot.finalUrl === 'string' &&
          Array.isArray(entry.findings) &&
          Array.isArray(entry.passedChecks)
      )
      .slice(0, MAX_LIVE_CHECK_HISTORY);
  } catch {
    return [];
  }
}

export interface LiveHeaderChange {
  name: string;
  kind: 'added' | 'removed' | 'changed';
  previousValue: string | null;
  currentValue: string | null;
}

export interface LivePostureDiff {
  previousReportId: string;
  previousCheckedAt: string;
  scoreDelta: number;
  previousGrade: LivePostureReport['grade'];
  currentGrade: LivePostureReport['grade'];
  newFindings: LivePostureFinding[];
  resolvedFindings: LivePostureFinding[];
  unchangedCount: number;
  headerChanges: LiveHeaderChange[];
}

export interface LiveHostTrendPoint {
  reportId: string;
  checkedAt: string;
  score: number;
  grade: LivePostureReport['grade'];
  findingsCount: number;
  statusCode: number;
  latencyMs: number;
}

function normalizeHostKey(hostname: string): string {
  return hostname.trim().toLowerCase();
}

export function findPreviousReportForHost(
  history: LivePostureReport[],
  current: LivePostureReport
): LivePostureReport | null {
  const hostKey = normalizeHostKey(current.snapshot.hostname);
  const currentTs = Date.parse(current.snapshot.checkedAt) || 0;
  const sameHost = history.filter(
    (entry) => entry.id !== current.id && normalizeHostKey(entry.snapshot.hostname) === hostKey
  );
  if (sameHost.length === 0) return null;

  const older = sameHost
    .filter((entry) => (Date.parse(entry.snapshot.checkedAt) || 0) <= currentTs)
    .sort((a, b) => (Date.parse(b.snapshot.checkedAt) || 0) - (Date.parse(a.snapshot.checkedAt) || 0));

  if (older.length > 0) return older[0];
  return null;
}

export function computeLivePostureDiff(
  current: LivePostureReport,
  previous: LivePostureReport
): LivePostureDiff {
  const prevFindingsMap = new Map(previous.findings.map((f) => [f.id, f]));
  const currFindingsMap = new Map(current.findings.map((f) => [f.id, f]));

  const newFindings: LivePostureFinding[] = [];
  let unchangedCount = 0;
  for (const finding of current.findings) {
    if (prevFindingsMap.has(finding.id)) {
      unchangedCount += 1;
    } else {
      newFindings.push(finding);
    }
  }

  const resolvedFindings: LivePostureFinding[] = [];
  for (const finding of previous.findings) {
    if (!currFindingsMap.has(finding.id)) {
      resolvedFindings.push(finding);
    }
  }

  const prevHeaders = new Map(
    Object.entries(previous.snapshot.headers).map(([k, v]) => [k.toLowerCase(), String(v)])
  );
  const currHeaders = new Map(
    Object.entries(current.snapshot.headers).map(([k, v]) => [k.toLowerCase(), String(v)])
  );

  const allHeaderNames = Array.from(
    new Set([...prevHeaders.keys(), ...currHeaders.keys()])
  ).sort((a, b) => a.localeCompare(b));

  const headerChanges: LiveHeaderChange[] = [];
  for (const name of allHeaderNames) {
    const prevVal = prevHeaders.has(name) ? prevHeaders.get(name)! : null;
    const currVal = currHeaders.has(name) ? currHeaders.get(name)! : null;
    if (prevVal === null && currVal !== null) {
      headerChanges.push({ name, kind: 'added', previousValue: null, currentValue: currVal });
    } else if (prevVal !== null && currVal === null) {
      headerChanges.push({ name, kind: 'removed', previousValue: prevVal, currentValue: null });
    } else if (prevVal !== currVal) {
      headerChanges.push({ name, kind: 'changed', previousValue: prevVal, currentValue: currVal });
    }
  }

  return {
    previousReportId: previous.id,
    previousCheckedAt: previous.snapshot.checkedAt,
    scoreDelta: current.score - previous.score,
    previousGrade: previous.grade,
    currentGrade: current.grade,
    newFindings,
    resolvedFindings,
    unchangedCount,
    headerChanges,
  };
}

export function buildHostTrendHistory(
  history: LivePostureReport[],
  hostname: string,
  maxPoints = 12
): LiveHostTrendPoint[] {
  const hostKey = normalizeHostKey(hostname);
  return history
    .filter((entry) => normalizeHostKey(entry.snapshot.hostname) === hostKey)
    .sort((a, b) => (Date.parse(a.snapshot.checkedAt) || 0) - (Date.parse(b.snapshot.checkedAt) || 0))
    .slice(-Math.max(1, maxPoints))
    .map((entry) => ({
      reportId: entry.id,
      checkedAt: entry.snapshot.checkedAt,
      score: entry.score,
      grade: entry.grade,
      findingsCount: entry.findings.length,
      statusCode: entry.snapshot.statusCode,
      latencyMs: entry.snapshot.latencyMs,
    }));
}

export function escapeHtmlForReport(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportLivePostureMarkdownReport(
  report: LivePostureReport,
  diff?: LivePostureDiff | null
): string {
  const lines: string[] = [
    buildLiveHeaderEvidenceText(report.snapshot),
    '',
    `## Posture Grade: ${report.grade} (${report.score}/100)`,
  ];

  if (diff) {
    const sign = diff.scoreDelta > 0 ? '+' : '';
    lines.push(
      '',
      '## Change vs Previous Scan',
      `- Previous Scan: ${diff.previousCheckedAt} (Grade ${diff.previousGrade})`,
      `- Score Delta: ${sign}${diff.scoreDelta} pts (${diff.previousGrade} -> ${diff.currentGrade})`,
      `- New Gaps: ${diff.newFindings.length}`,
      `- Resolved Gaps: ${diff.resolvedFindings.length}`,
      `- Unchanged Gaps: ${diff.unchangedCount}`,
      `- Changed Headers: ${diff.headerChanges.length}`
    );
    if (diff.resolvedFindings.length > 0) {
      lines.push(
        '### Resolved Findings',
        ...diff.resolvedFindings.map((f) => `- [Resolved] ${f.title} (${f.severity})`)
      );
    }
    if (diff.newFindings.length > 0) {
      lines.push(
        '### New Findings',
        ...diff.newFindings.map((f) => `- [New] ${f.title} (${f.severity})`)
      );
    }
    if (diff.headerChanges.length > 0) {
      lines.push(
        '### Header Changes',
        ...diff.headerChanges.map((h) => {
          if (h.kind === 'added') return `- [Added] ${h.name}: ${h.currentValue}`;
          if (h.kind === 'removed') return `- [Removed] ${h.name}: ${h.previousValue}`;
          return `- [Changed] ${h.name}: "${h.previousValue}" -> "${h.currentValue}"`;
        })
      );
    }
  }

  lines.push(
    '',
    `## Observed Findings (${report.findings.length})`,
    report.findings.length === 0
      ? 'No header or configuration gaps detected.'
      : report.findings
          .map(
            (f, i) =>
              `${i + 1}. **${f.title}** (${f.severity}, CVSS ${f.cvssScore.toFixed(1)}, ${f.cweId})\n   - Evidence: ${f.observedEvidence}\n   - Fix: ${f.remediationAdvice}`
          )
          .join('\n'),
    '',
    `## Passed Checks (${report.passedChecks.length})`,
    report.passedChecks.length === 0
      ? 'None recorded.'
      : report.passedChecks.map((p) => `- ${p.label}: ${p.detail}`).join('\n'),
    ''
  );

  return lines.join('\n');
}

export function exportLivePostureHtmlReport(
  report: LivePostureReport,
  diff?: LivePostureDiff | null
): string {
  const esc = escapeHtmlForReport;
  const headerRows = Object.entries(report.snapshot.headers)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([k, v]) => `<tr><td class="hdr-name">${esc(k)}</td><td class="hdr-val">${esc(v)}</td></tr>`
    )
    .join('\n');

  const cookieRows = report.snapshot.sanitizedSetCookies
    .map((c) => `<tr><td class="hdr-name">set-cookie</td><td class="hdr-val">${esc(c)}</td></tr>`)
    .join('\n');

  const findingsHtml =
    report.findings.length === 0
      ? `<div class="ok-box">All checked transport, header, cookie, and disclosure checks passed on this response.</div>`
      : report.findings
          .map(
            (f) => `<article class="finding">
  <div class="finding-head">
    <strong>${esc(f.title)}</strong>
    <span class="sev sev-${esc(f.severity.toLowerCase())}">${esc(f.severity)} · CVSS ${esc(f.cvssScore.toFixed(1))}</span>
  </div>
  <div class="meta">${esc(f.category)} · ${esc(f.cweId)} · ${esc(f.owaspCategory)}</div>
  <pre class="evidence">${esc(f.observedEvidence)}</pre>
  <p class="fix"><strong>Fix:</strong> ${esc(f.remediationAdvice)}</p>
</article>`
          )
          .join('\n');

  const passedHtml =
    report.passedChecks.length === 0
      ? `<p class="muted">No checks passed on this response.</p>`
      : `<ul class="passed-list">${report.passedChecks
          .map(
            (p) => `<li><strong>${esc(p.label)}</strong>: <span>${esc(p.detail)}</span></li>`
          )
          .join('')}</ul>`;

  const diffSign = diff && diff.scoreDelta > 0 ? '+' : '';
  const diffSection = diff
    ? `<section class="card">
  <h2>Change vs Previous Scan</h2>
  <div class="kpi-grid">
    <div class="kpi"><div class="kpi-label">Score Delta</div><div class="kpi-val">${esc(`${diffSign}${diff.scoreDelta} pts`)}</div></div>
    <div class="kpi"><div class="kpi-label">Grade Shift</div><div class="kpi-val">${esc(`${diff.previousGrade} -> ${diff.currentGrade}`)}</div></div>
    <div class="kpi"><div class="kpi-label">New / Resolved</div><div class="kpi-val">${esc(`${diff.newFindings.length} / ${diff.resolvedFindings.length}`)}</div></div>
    <div class="kpi"><div class="kpi-label">Header Changes</div><div class="kpi-val">${esc(diff.headerChanges.length)}</div></div>
  </div>
  <p class="muted">Compared against scan at ${esc(diff.previousCheckedAt)}.</p>
  ${
    diff.headerChanges.length > 0
      ? `<table><thead><tr><th>Header</th><th>Change</th><th>Detail</th></tr></thead><tbody>${diff.headerChanges
          .map(
            (h) =>
              `<tr><td class="hdr-name">${esc(h.name)}</td><td>${esc(h.kind)}</td><td class="hdr-val">${esc(
                h.kind === 'added'
                  ? h.currentValue ?? ''
                  : h.kind === 'removed'
                    ? h.previousValue ?? ''
                    : `${h.previousValue ?? ''} -> ${h.currentValue ?? ''}`
              )}</td></tr>`
          )
          .join('')}</tbody></table>`
      : ''
  }
</section>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';" />
  <title>PlatyPi Live Posture Report — ${esc(report.snapshot.hostname)}</title>
  <style>
    :root { color-scheme: dark; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #090c10; color: #edf2f7; line-height: 1.5; }
    .wrap { max-width: 960px; margin: 0 auto; padding: 32px 20px 64px; }
    header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 1px solid #222d3a; padding-bottom: 20px; margin-bottom: 24px; }
    h1 { margin: 4px 0 0; font-size: 24px; letter-spacing: -0.02em; }
    h2 { margin: 0 0 12px; font-size: 16px; color: #f8fafc; }
    .eyebrow { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; color: #5eead4; text-transform: uppercase; letter-spacing: 0.06em; }
    .grade-box { border: 1px solid #2a3746; background: #11161d; border-radius: 10px; padding: 10px 18px; text-align: center; }
    .grade { font-size: 32px; font-weight: 800; line-height: 1.1; color: #5eead4; }
    .score { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; color: #9fb0c3; }
    .card { background: #11161d; border: 1px solid #222d3a; border-radius: 12px; padding: 20px; margin-bottom: 20px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 12px; }
    .kpi { background: #0b0f14; border: 1px solid #1e293b; border-radius: 8px; padding: 12px; }
    .kpi-label { font-size: 11px; color: #9fb0c3; }
    .kpi-val { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 15px; font-weight: 700; color: #f8fafc; margin-top: 2px; }
    .finding { background: #0b0f14; border: 1px solid #222d3a; border-radius: 8px; padding: 14px; margin-bottom: 12px; }
    .finding-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; align-items: baseline; }
    .sev { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; font-weight: 600; }
    .sev-critical { color: #fda4af; }
    .sev-high { color: #fdba74; }
    .sev-medium { color: #fde047; }
    .sev-low { color: #5eead4; }
    .sev-informational { color: #94a3b8; }
    .meta { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11px; color: #94a3b8; margin: 4px 0 8px; }
    .evidence { margin: 0 0 8px; padding: 8px 10px; background: #11161d; border: 1px solid #1e293b; border-radius: 6px; font-size: 12px; white-space: pre-wrap; word-break: break-word; color: #cbd5e1; }
    .fix { margin: 0; font-size: 13px; color: #cbd5e1; }
    .ok-box { background: #0b1f1e; border: 1px solid #0f766e; color: #5eead4; border-radius: 8px; padding: 12px 14px; font-size: 13px; }
    .passed-list { margin: 0; padding-left: 18px; font-size: 13px; color: #cbd5e1; }
    .passed-list li { margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; font-family: ui-monospace, SFMono-Regular, monospace; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #1e293b; vertical-align: top; }
    th { color: #9fb0c3; font-weight: 600; }
    .hdr-name { color: #5eead4; white-space: nowrap; }
    .hdr-val { color: #cbd5e1; word-break: break-all; }
    .muted { color: #9fb0c3; font-size: 12px; margin: 4px 0 0; }
    footer { text-align: center; font-size: 12px; color: #64748b; margin-top: 28px; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <div class="eyebrow">PlatyPi OS · Passive Defensive HTTP Snapshot</div>
        <h1>${esc(report.snapshot.finalUrl)}</h1>
        <p class="muted">Checked ${esc(report.snapshot.checkedAt)} · Resolved IP(s): ${esc(report.snapshot.resolvedIps.join(', ') || 'n/a')}</p>
      </div>
      <div class="grade-box">
        <div class="grade">${esc(report.grade)}</div>
        <div class="score">${esc(`${report.score}/100`)}</div>
      </div>
    </header>

    <section class="card">
      <div class="kpi-grid">
        <div class="kpi"><div class="kpi-label">HTTP Status</div><div class="kpi-val">${esc(report.snapshot.statusCode)} ${esc(report.snapshot.statusText)}</div></div>
        <div class="kpi"><div class="kpi-label">Latency</div><div class="kpi-val">${esc(`${report.snapshot.latencyMs} ms`)}</div></div>
        <div class="kpi"><div class="kpi-label">Observed Gaps</div><div class="kpi-val">${esc(report.findings.length)}</div></div>
        <div class="kpi"><div class="kpi-label">Passed Checks</div><div class="kpi-val">${esc(report.passedChecks.length)}</div></div>
      </div>
      ${
        report.snapshot.redirectChain.length > 0
          ? `<p class="muted">Redirects: ${esc(report.snapshot.redirectChain.join(' -> '))}</p>`
          : ''
      }
    </section>

    ${diffSection}

    <section class="card">
      <h2>Observed Gaps (${esc(report.findings.length)})</h2>
      ${findingsHtml}
    </section>

    <section class="card">
      <h2>Passed Checks (${esc(report.passedChecks.length)})</h2>
      ${passedHtml}
    </section>

    <section class="card">
      <h2>Response Headers (Cookie Values Redacted)</h2>
      <table>
        <thead><tr><th>Header</th><th>Value</th></tr></thead>
        <tbody>
          ${headerRows || '<tr><td colspan="2" class="muted">(No response headers returned)</td></tr>'}
          ${cookieRows}
        </tbody>
      </table>
    </section>

    <footer>Generated locally by PlatyPi OS · Offline-ready defensive posture report</footer>
  </div>
</body>
</html>`;
}

