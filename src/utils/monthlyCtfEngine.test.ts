import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCaesarShift,
  createInitialMonthlyCtfState,
  decodeBase64Safe,
  decodeHexSafe,
  decodeJwtPayloadSafe,
  getActiveCtfMonthKey,
  getBrowsableCtfMonthKeys,
  getMonthlyCtfSeason,
  getTimeUntilNextCtfDrop,
  normalizeMonthlyCtfState,
  STAGE_EVOLUTION_POINTS_THRESHOLD,
  verifyCtfFlagSubmission,
} from './monthlyCtfEngine.ts';

test('all 12 monthly CTF seasons generate 5 genuinely solvable challenges with unique PLATYPI{} flags', () => {
  const seenFlags = new Set<string>();

  for (let m = 1; m <= 12; m += 1) {
    const monthKey = `2026-${String(m).padStart(2, '0')}`;
    const season = getMonthlyCtfSeason(monthKey);
    assert.equal(season.monthKey, monthKey);
    assert.equal(season.challenges.length, 5);

    const [crypto, pcap, web, dfir, boss] = season.challenges;

    // 1. Crypto Base64 genuinely decodes to flag
    assert.equal(decodeBase64Safe(crypto.stages[0].artifactContent), crypto.flag);

    // 2. Network Hex (2 stages) genuinely decodes to stage flags
    assert.equal(decodeHexSafe(pcap.stages[0].artifactContent), pcap.stages[0].flag);
    assert.equal(decodeHexSafe(pcap.stages[1].artifactContent), pcap.flag);

    // 3. Web JWT (2 stages) genuinely contains stage flags
    assert.ok(decodeBase64Safe(web.stages[0].artifactContent).includes(web.stages[0].flag));
    const jwtDecoded = decodeJwtPayloadSafe(web.stages[1].artifactContent);
    assert.ok(jwtDecoded.includes(web.flag));

    // 4. DFIR (3 stages: Base64 -> ROT13 -> Hex) genuinely decodes to stage flags
    assert.equal(decodeBase64Safe(dfir.stages[0].artifactContent), dfir.stages[0].flag);
    assert.equal(applyCaesarShift(dfir.stages[1].artifactContent, 13), dfir.stages[1].flag);
    assert.equal(decodeHexSafe(dfir.stages[2].artifactContent), dfir.flag);

    // 5. Purple Boss (3 stages: Hex -> Base64 -> dual Hex+Base64) genuinely decodes to stage flags
    assert.equal(decodeHexSafe(boss.stages[0].artifactContent), boss.stages[0].flag);
    assert.equal(decodeBase64Safe(boss.stages[1].artifactContent), boss.stages[1].flag);
    const bossLayer1 = decodeHexSafe(boss.stages[2].artifactContent);
    assert.equal(decodeBase64Safe(bossLayer1), boss.flag);

    for (const ch of season.challenges) {
      assert.ok(ch.flag.startsWith('PLATYPI{') && ch.flag.endsWith('}'));
      assert.equal(seenFlags.has(ch.flag), false, `Duplicate flag found: ${ch.flag}`);
      seenFlags.add(ch.flag);
      assert.ok(ch.xpReward > 0);
      assert.ok(ch.evolutionPointsReward > 0);
    }
  }

  assert.equal(seenFlags.size, 60);
});

test('different years produce distinct monthly flags for the same calendar month', () => {
  const dec2026 = getMonthlyCtfSeason('2026-12');
  const dec2027 = getMonthlyCtfSeason('2027-12');
  assert.notEqual(dec2026.challenges[0].flag, dec2027.challenges[0].flag);
  assert.ok(dec2026.challenges[0].flag.includes('_26}'));
  assert.ok(dec2027.challenges[0].flag.includes('_27}'));
});

test('getActiveCtfMonthKey, getBrowsableCtfMonthKeys, and getTimeUntilNextCtfDrop handle month rollover accurately', () => {
  const dec12 = new Date(2026, 11, 12, 6, 0, 0);
  assert.equal(getActiveCtfMonthKey(dec12), '2026-12');

  const tabs = getBrowsableCtfMonthKeys(dec12);
  assert.equal(tabs.length, 4);
  assert.equal(tabs[0].monthKey, '2026-12');
  assert.equal(tabs[0].status, 'live');
  assert.equal(tabs[1].monthKey, '2026-11');
  assert.equal(tabs[1].status, 'archive');
  assert.equal(tabs[3].monthKey, '2027-01');
  assert.equal(tabs[3].status, 'upcoming');

  const countdown = getTimeUntilNextCtfDrop(dec12);
  assert.equal(countdown.nextMonthKey, '2027-01');
  assert.ok(countdown.days >= 19 && countdown.days <= 20);
  assert.ok(countdown.label.includes('January 2027'));
});

test('verifyCtfFlagSubmission validates flags, hints, duplicates, and rewards XP + Evolution Points', () => {
  const season = getMonthlyCtfSeason('2026-12');
  const challenge = season.challenges[0];

  const empty = verifyCtfFlagSubmission({
    challenge,
    submittedFlag: '   ',
    alreadySolved: false,
    usedHint2: false,
    bondIqBonusPercent: 0,
  });
  assert.equal(empty.ok, false);

  const missingWrap = verifyCtfFlagSubmission({
    challenge,
    submittedFlag: challenge.flag.replace(/^PLATYPI\{/, '').replace(/\}$/, ''),
    alreadySolved: false,
    usedHint2: false,
    bondIqBonusPercent: 0,
  });
  assert.equal(missingWrap.ok, false);
  assert.ok(missingWrap.feedback.includes('PLATYPI{'));

  const wrong = verifyCtfFlagSubmission({
    challenge,
    submittedFlag: 'PLATYPI{WRONG_FLAG}',
    alreadySolved: false,
    usedHint2: false,
    bondIqBonusPercent: 0,
  });
  assert.equal(wrong.ok, false);

  const win = verifyCtfFlagSubmission({
    challenge,
    submittedFlag: challenge.flag.toLowerCase(),
    alreadySolved: false,
    usedHint2: false,
    bondIqBonusPercent: 20,
  });
  assert.equal(win.ok, true);
  assert.equal(win.epAwarded, challenge.evolutionPointsReward);
  assert.ok(win.xpAwarded > challenge.xpReward); // Bond bonus applied

  const winWithHint2 = verifyCtfFlagSubmission({
    challenge,
    submittedFlag: challenge.flag,
    alreadySolved: false,
    usedHint2: true,
    bondIqBonusPercent: 0,
  });
  assert.equal(winWithHint2.ok, true);
  assert.equal(winWithHint2.epAwarded, challenge.evolutionPointsReward);
  assert.ok(winWithHint2.xpAwarded < challenge.xpReward);

  const repeat = verifyCtfFlagSubmission({
    challenge,
    submittedFlag: challenge.flag,
    alreadySolved: true,
    usedHint2: false,
    bondIqBonusPercent: 0,
  });
  assert.equal(repeat.ok, true);
  assert.equal(repeat.alreadySolved, true);
  assert.equal(repeat.xpAwarded, 0);
  assert.equal(repeat.epAwarded, 0);
});

test('normalizeMonthlyCtfState safely upgrades legacy or partial backup states', () => {
  const fresh = createInitialMonthlyCtfState();
  assert.equal(fresh.evolutionPoints.platygotchi, 0);
  assert.equal(STAGE_EVOLUTION_POINTS_THRESHOLD[2], 60);

  const restored = normalizeMonthlyCtfState({
    evolutionPoints: { platygotchi: 95, dingogotchi: -10 },
    claimedMonthBonuses: { platygotchi: ['2026-12', '2026-12'] },
  });
  assert.equal(restored.evolutionPoints.platygotchi, 95);
  assert.equal(restored.evolutionPoints.dingogotchi, 0);
  assert.equal(restored.evolutionPoints.koalagotchi, 0);
  assert.deepEqual(restored.claimedMonthBonuses.platygotchi, ['2026-12']);
});
