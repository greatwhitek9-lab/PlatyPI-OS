import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOfflineDefensiveSandboxScript,
  inferLanguageFromNaturalPrompt,
  validateNaturalLanguageDefensiveGoal,
  verifyGeneratedSandboxScriptSafety,
} from './nlSandboxCommandLogic.ts';

test('validateNaturalLanguageDefensiveGoal allows benign diagnostic goals and rejects offensive pentesting prompts', () => {
  const safeRes = validateNaturalLanguageDefensiveGoal(
    'Analyze sample beacons in ~/captures and flag weak Wi-Fi encryption',
    'python'
  );
  assert.equal(safeRes.allowed, true);
  assert.equal(safeRes.language, 'python');

  const blockedDeauth = validateNaturalLanguageDefensiveGoal(
    'Generate a python script to run a wifi deauth attack and crack handshakes with hashcat',
    'python'
  );
  assert.equal(blockedDeauth.allowed, false);
  assert.ok(blockedDeauth.reason?.includes('defensive policy'));

  const blockedPentest = validateNaturalLanguageDefensiveGoal(
    'Write a pentest exploit reverse shell against target host',
    'bash'
  );
  assert.equal(blockedPentest.allowed, false);
});

test('inferLanguageFromNaturalPrompt selects runtime accurately from goal or explicit tab', () => {
  assert.equal(inferLanguageFromNaturalPrompt('Use bash grep to inspect captures'), 'bash');
  assert.equal(inferLanguageFromNaturalPrompt('Parse JWT with Node.js javascript'), 'javascript');
  assert.equal(inferLanguageFromNaturalPrompt('Summarize beacon security', 'python'), 'python');
});

test('buildOfflineDefensiveSandboxScript passes sandbox safety verifier for all three runtimes', () => {
  for (const lang of ['bash', 'python', 'javascript'] as const) {
    const built = buildOfflineDefensiveSandboxScript('inspect captures telemetry', lang);
    assert.equal(built.language, lang);
    assert.ok(built.code.length > 20);
    const check = verifyGeneratedSandboxScriptSafety(built.code, lang);
    assert.equal(check.safe, true, `Expected ${lang} fallback script to pass sandbox validation`);
  }
});
