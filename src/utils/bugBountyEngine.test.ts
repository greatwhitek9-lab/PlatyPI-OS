import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUG_BOUNTY_RESOURCES,
  calculateCvss31BaseScore,
  createInitialBountyWorkspaceState,
  evaluateBountyScope,
  formatBountyMarkdownReport,
  HUNTING_PHASE_GUIDES,
  parseBountyWorkspaceState,
  runAutonomousBountyAnalysis,
} from './bugBountyEngine';

test('calculates exact FIRST CVSS v3.1 base scores and severity ratings', () => {
  const highRes = calculateCvss31BaseScore({
    AV: 'N',
    AC: 'L',
    PR: 'L',
    UI: 'N',
    S: 'U',
    C: 'H',
    I: 'L',
    A: 'N',
  });
  assert.equal(highRes.score, 7.1);
  assert.equal(highRes.severity, 'High');
  assert.equal(highRes.vectorString, 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:L/A:N');

  const zeroRes = calculateCvss31BaseScore({
    AV: 'N',
    AC: 'L',
    PR: 'N',
    UI: 'N',
    S: 'U',
    C: 'N',
    I: 'N',
    A: 'N',
  });
  assert.equal(zeroRes.score, 0);
  assert.equal(zeroRes.severity, 'Informational');

  const critRes = calculateCvss31BaseScore({
    AV: 'N',
    AC: 'L',
    PR: 'N',
    UI: 'N',
    S: 'C',
    C: 'H',
    I: 'H',
    A: 'H',
  });
  assert.equal(critRes.score, 10);
  assert.equal(critRes.severity, 'Critical');
});

test('validates wildcard in-scope and out-of-scope bounty rules accurately', () => {
  const inScope = '*.acme-lab.org\nlocalhost';
  const outScope = 'payments.acme-lab.org\n!sandbox.acme-lab.org';

  const matchedSub = evaluateBountyScope('https://api.acme-lab.org/v1/profile', inScope, outScope);
  assert.equal(matchedSub.verdict, 'in-scope');
  assert.equal(matchedSub.normalizedHost, 'api.acme-lab.org');

  const blockedOut = evaluateBountyScope('https://payments.acme-lab.org/checkout', inScope, outScope);
  assert.equal(blockedOut.verdict, 'out-of-scope');

  const unmatched = evaluateBountyScope('https://external-site.net', inScope, outScope);
  assert.equal(unmatched.verdict, 'unmatched');
});

test('autonomous bounty analysis generates structured CWE, CVSS, and published report', () => {
  const res = runAutonomousBountyAnalysis({
    prompt: 'Audit CORS policy on our authorized API endpoint',
    artifactText: 'Access-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true',
    programName: 'Acme Bug Bounty',
    targetAsset: 'https://api.acme-lab.org/v1/me',
    platform: 'HackerOne',
    autoPublish: true,
  });

  assert.equal(res.record.cweId, 'CWE-942');
  assert.equal(res.record.status, 'Published');
  assert.equal(res.record.modeCreated, 'auto');
  assert.ok(res.pipelineSteps.length >= 4);

  const markdown = formatBountyMarkdownReport(res.record);
  assert.ok(markdown.includes('CWE-942'));
  assert.ok(markdown.includes('CVSS:3.1/'));
  assert.ok(!markdown.includes('\\n'));
});

test('ships 6 guided hunting phases, curated resources, and resilient persistence', () => {
  assert.equal(HUNTING_PHASE_GUIDES.length, 6);
  assert.ok(BUG_BOUNTY_RESOURCES.some((r) => r.category === 'Platforms'));
  assert.ok(BUG_BOUNTY_RESOURCES.some((r) => r.category === 'Safe Harbor & Legal'));
  assert.ok(BUG_BOUNTY_RESOURCES.some((r) => r.category === 'Templates' && Boolean(r.copyTemplate)));

  const initial = createInitialBountyWorkspaceState();
  const restored = parseBountyWorkspaceState(JSON.stringify(initial));
  assert.equal(restored.bounties.length, initial.bounties.length);
  assert.equal(parseBountyWorkspaceState('not-json').preferredMode, 'guided');
});
