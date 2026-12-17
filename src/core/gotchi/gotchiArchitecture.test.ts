import test from 'node:test';
import assert from 'node:assert/strict';
import { getGotchiModule, GOTCHI_REGISTRY } from './registry';
import {
  INITIAL_CAPTURES,
  INITIAL_DEFENSE_CHECKLIST,
  INITIAL_DEFENSE_EVENTS,
} from '../../data/seedData';

test('all Gotchi modules implement the shared capture management interface', () => {
  for (const mod of Object.values(GOTCHI_REGISTRY)) {
    assert.ok(mod.captures.defaultFolder.startsWith('/captures'));
    assert.ok(mod.captures.supportedProtocols.length >= 1);

    const owned = mod.captures.filterOwnedCaptures(INITIAL_CAPTURES);
    assert.ok(owned.length >= 1);
    assert.ok(owned.every((c) => mod.captures.supportedProtocols.includes(c.protocol)));

    const exported = mod.captures.exportCaptures([owned[0]], {
      wiresharkFilter: true,
      jsonLog: true,
      csvTable: false,
      studyReport: false,
    });
    assert.equal(exported.length, 2);
  }
});

test('Platygotchi General/SDR specialty classifies frequency bands', () => {
  const platy = getGotchiModule('platygotchi');
  assert.equal(platy.specialty.classifyBand('433.920 MHz'), 'Sub-GHz');
  assert.equal(platy.specialty.classifyBand('162.550 MHz'), 'SDR');
  assert.equal(platy.specialty.classifyBand('13.56 MHz'), 'NFC');
  assert.equal(platy.specialty.classifyBand('5.180 GHz'), 'Wi-Fi');
});

test('Koalagotchi BLE specialty lists GATT services and decodes payloads', () => {
  const koala = getGotchiModule('koalagotchi');
  assert.ok(koala.specialty.listGattServices().length >= 4);
  const decoded = koala.specialty.decodeCharacteristicHex('54');
  assert.deepEqual(decoded.decimal, [84]);
});

test('Gatorgotchi Security specialty evaluates readiness and guards prompts', () => {
  const gator = getGotchiModule('gatorgotchi');
  const readiness = gator.specialty.evaluateReadiness(
    INITIAL_DEFENSE_CHECKLIST,
    INITIAL_DEFENSE_EVENTS
  );
  assert.equal(readiness.totalCount, INITIAL_DEFENSE_CHECKLIST.length);
  const guarded = gator.specialty.resolveDefensiveScript('run wifi deauth');
  assert.equal(guarded.status, 'defensive-redirect');
});

test('Dingogotchi, Echidnagotchi, Wombatgotchi, and Tassiegotchi domain modules expose specialized tools', () => {
  assert.equal(Object.keys(GOTCHI_REGISTRY).length, 7);

  const dingo = getGotchiModule('dingogotchi');
  assert.equal(dingo.specialty.classifyTargetType('example.org'), 'domain');
  assert.equal(dingo.specialty.classifyTargetType('1.1.1.1'), 'ipv4');
  assert.equal(dingo.specialty.classifyTargetType('D8:3A:DD:10:44:9B'), 'mac-oui');

  const echidna = getGotchiModule('echidnagotchi');
  const hdrAudit = echidna.specialty.auditSecurityHeaders(
    'Strict-Transport-Security: max-age=31536000; Content-Security-Policy: default-src self; X-Content-Type-Options: nosniff; X-Frame-Options: DENY; Referrer-Policy: no-referrer'
  );
  assert.equal(hdrAudit.scorePercent, 100);
  assert.equal(hdrAudit.missing.length, 0);

  const wombat = getGotchiModule('wombatgotchi');
  const elfInfo = wombat.specialty.identifyMagicBytes('7F 45 4C 46 02 01');
  assert.ok(elfInfo.format.includes('ELF'));
  assert.equal(elfInfo.decoded.decimal.length, 6);

  const tassie = getGotchiModule('tassiegotchi');
  const scopeOk = tassie.specialty.evaluateScope('api.platypi.local', '*.platypi.local', 'payments.platypi.local');
  assert.equal(scopeOk.verdict, 'in-scope');
  const cvss = tassie.specialty.scoreCvss31({
    AV: 'N',
    AC: 'L',
    PR: 'L',
    UI: 'N',
    S: 'U',
    C: 'H',
    I: 'L',
    A: 'N',
  });
  assert.ok(cvss.score >= 6.0 && cvss.vectorString.startsWith('CVSS:3.1/'));
});
