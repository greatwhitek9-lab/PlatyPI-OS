import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeLiveHttpPosture,
  buildBugBountyRecordFromLiveFinding,
  buildHostTrendHistory,
  buildLiveHeaderEvidenceText,
  computeLivePostureDiff,
  exportLivePostureHtmlReport,
  exportLivePostureMarkdownReport,
  findPreviousReportForHost,
  isBlockedIpAddress,
  parseLiveCheckHistory,
  parseSecurityTxt,
  sanitizeSetCookieHeader,
  validateLiveTargetUrl,
  type LiveHttpSnapshot,
} from './bugBountyLiveCheck';

describe('bugBountyLiveCheck', () => {
  it('blocks loopback, RFC1918, link-local, metadata, and IPv6 private addresses', () => {
    assert.equal(isBlockedIpAddress('127.0.0.1'), true);
    assert.equal(isBlockedIpAddress('10.0.0.5'), true);
    assert.equal(isBlockedIpAddress('172.16.12.1'), true);
    assert.equal(isBlockedIpAddress('192.168.1.10'), true);
    assert.equal(isBlockedIpAddress('169.254.169.254'), true);
    assert.equal(isBlockedIpAddress('0.0.0.0'), true);
    assert.equal(isBlockedIpAddress('::1'), true);
    assert.equal(isBlockedIpAddress('fe80::1'), true);
    assert.equal(isBlockedIpAddress('fc00::1'), true);
    assert.equal(isBlockedIpAddress('::ffff:127.0.0.1'), true);
    assert.equal(isBlockedIpAddress('::ffff:7f00:1'), true);
    assert.equal(isBlockedIpAddress('93.184.216.34'), false);
    assert.equal(isBlockedIpAddress('1.1.1.1'), false);
  });

  it('validates live target URLs and blocks unsafe schemes, credentials, and internal hosts', () => {
    const okRes = validateLiveTargetUrl('example.com');
    assert.equal(okRes.valid, true);
    if (okRes.valid) {
      assert.equal(okRes.normalizedUrl, 'https://example.com/');
      assert.equal(okRes.hostname, 'example.com');
    }
    assert.equal(validateLiveTargetUrl('file:///etc/passwd').valid, false);
    assert.equal(validateLiveTargetUrl('javascript:alert(1)').valid, false);
    assert.equal(validateLiveTargetUrl('http://user:pass@example.com').valid, false);
    assert.equal(validateLiveTargetUrl('http://localhost:3000').valid, false);
    assert.equal(validateLiveTargetUrl('http://127.0.0.1/api').valid, false);
    assert.equal(validateLiveTargetUrl('http://169.254.169.254/latest/meta-data').valid, false);
    assert.equal(validateLiveTargetUrl('https://router.local').valid, false);
  });

  it('redacts cookie values while preserving security flags', () => {
    const sanitized = sanitizeSetCookieHeader('session=super-secret-token-xyz; Path=/; Secure; HttpOnly; SameSite=Lax');
    assert.equal(sanitized.includes('super-secret-token-xyz'), false);
    assert.match(sanitized, /^session=\[REDACTED\]/);
    assert.match(sanitized, /Secure/);
    assert.match(sanitized, /HttpOnly/);
    assert.match(sanitized, /SameSite=Lax/);
  });

  it('returns grade A and zero findings for a fully hardened HTTPS response', () => {
    const parsedTxt = parseSecurityTxt(
      'Contact: mailto:security@example.com\nExpires: 2099-01-01T00:00:00.000Z\nPolicy: https://example.com/security'
    );
    const snapshot: LiveHttpSnapshot = {
      requestedUrl: 'https://example.com/',
      finalUrl: 'https://example.com/',
      hostname: 'example.com',
      resolvedIps: ['93.184.216.34'],
      statusCode: 200,
      statusText: 'OK',
      latencyMs: 120,
      redirectChain: [],
      headers: {
        'strict-transport-security': 'max-age=31536000; includeSubDomains',
        'content-security-policy': "default-src 'self'; script-src 'nonce-abc123'; frame-ancestors 'none'",
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'strict-origin-when-cross-origin',
        'permissions-policy': 'camera=(), microphone=(), geolocation=()',
      },
      sanitizedSetCookies: ['sid=[REDACTED]; Secure; HttpOnly; SameSite=Lax'],
      securityTxt: {
        checked: true,
        found: true,
        url: 'https://example.com/.well-known/security.txt',
        statusCode: 200,
        ...parsedTxt,
      },
      checkedAt: '2026-12-26T00:00:00.000Z',
    };

    const report = analyzeLiveHttpPosture(snapshot);
    assert.equal(report.grade, 'A');
    assert.equal(report.findings.length, 0);
    assert.ok(report.passedChecks.length >= 6);
  });

  it('reports real observed header gaps and converts them into Vault records & history', () => {
    const snapshot: LiveHttpSnapshot = {
      requestedUrl: 'https://unhardened.example.com/',
      finalUrl: 'https://unhardened.example.com/',
      hostname: 'unhardened.example.com',
      resolvedIps: ['93.184.216.34'],
      statusCode: 200,
      statusText: 'OK',
      latencyMs: 88,
      redirectChain: [],
      headers: {
        'x-powered-by': 'Express',
        'access-control-allow-origin': '*',
        'access-control-allow-credentials': 'true',
      },
      sanitizedSetCookies: ['auth=[REDACTED]'],
      securityTxt: {
        checked: true,
        found: false,
        url: 'https://unhardened.example.com/.well-known/security.txt',
        statusCode: 404,
        contacts: [],
        expires: null,
        policyUrl: null,
        preview: '',
      },
      checkedAt: '2026-12-26T00:00:00.000Z',
    };

    const report = analyzeLiveHttpPosture(snapshot);
    assert.ok(report.grade === 'F' || report.grade === 'D');
    assert.ok(report.findings.some((f) => f.id === 'missing-hsts'));
    assert.ok(report.findings.some((f) => f.id === 'missing-csp'));
    assert.ok(report.findings.some((f) => f.id === 'cors-wildcard-creds'));
    assert.ok(report.findings.some((f) => f.id === 'cookie-flags'));
    assert.ok(report.findings.some((f) => f.id === 'banner-disclosure'));

    const record = buildBugBountyRecordFromLiveFinding(report, report.findings[0], {
      programName: 'Example Program',
      platform: 'HackerOne',
      publishImmediately: true,
    });
    assert.equal(record.targetAsset, 'https://unhardened.example.com/');
    assert.equal(record.status, 'Published');
    assert.match(record.summary, /HTTP 200/);

    const evidence = buildLiveHeaderEvidenceText(snapshot);
    assert.match(evidence, /x-powered-by: Express/);
    assert.match(evidence, /Values Redacted/);

    const parsedHistory = parseLiveCheckHistory(JSON.stringify([report]));
    assert.equal(parsedHistory.length, 1);
    assert.equal(parsedHistory[0].id, report.id);
  });

  it('computes posture diffs, chronological host trends, and XSS-safe HTML/Markdown exports', () => {
    const baseSnapshot: LiveHttpSnapshot = {
      requestedUrl: 'https://trend.example.com/',
      finalUrl: 'https://trend.example.com/',
      hostname: 'trend.example.com',
      resolvedIps: ['93.184.216.34'],
      statusCode: 200,
      statusText: 'OK',
      latencyMs: 140,
      redirectChain: [],
      headers: {
        'x-powered-by': 'OldServer/1.0',
      },
      sanitizedSetCookies: [],
      securityTxt: {
        checked: true,
        found: false,
        url: 'https://trend.example.com/.well-known/security.txt',
        statusCode: 404,
        contacts: [],
        expires: null,
        policyUrl: null,
        preview: '',
      },
      checkedAt: '2026-12-25T10:00:00.000Z',
    };

    const improvedSnapshot: LiveHttpSnapshot = {
      ...baseSnapshot,
      latencyMs: 95,
      headers: {
        'strict-transport-security': 'max-age=31536000; includeSubDomains',
        'x-content-type-options': 'nosniff',
        'x-custom-note': '<script>alert("xss")</script>',
      },
      checkedAt: '2026-12-26T10:00:00.000Z',
    };

    const earlierReport = analyzeLiveHttpPosture(baseSnapshot);
    const laterReport = analyzeLiveHttpPosture(improvedSnapshot);
    const history = [laterReport, earlierReport];

    const previous = findPreviousReportForHost(history, laterReport);
    assert.equal(previous?.id, earlierReport.id);

    const diff = computeLivePostureDiff(laterReport, earlierReport);
    assert.ok(diff.scoreDelta > 0);
    assert.ok(diff.resolvedFindings.some((f) => f.id === 'missing-hsts'));
    assert.ok(diff.resolvedFindings.some((f) => f.id === 'banner-disclosure'));
    assert.ok(diff.headerChanges.some((h) => h.name === 'strict-transport-security' && h.kind === 'added'));
    assert.ok(diff.headerChanges.some((h) => h.name === 'x-powered-by' && h.kind === 'removed'));

    const trend = buildHostTrendHistory(history, 'TREND.EXAMPLE.COM');
    assert.equal(trend.length, 2);
    assert.equal(trend[0].reportId, earlierReport.id);
    assert.equal(trend[1].reportId, laterReport.id);

    const md = exportLivePostureMarkdownReport(laterReport, diff);
    assert.match(md, /## Change vs Previous Scan/);
    assert.match(md, /Score Delta: \+/);
    assert.match(md, /\[Added\] strict-transport-security/);

    const html = exportLivePostureHtmlReport(laterReport, diff);
    assert.match(html, /Content-Security-Policy/);
    assert.equal(html.includes('<script>alert("xss")</script>'), false);
    assert.ok(html.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));
  });
});
