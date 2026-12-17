import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPANION_PROFILES,
  INITIAL_CAPTURES,
  INITIAL_DEFENSE_CHECKLIST,
  INITIAL_DEFENSE_EVENTS,
} from '../data/seedData.ts';
import {
  buildPhase1Evaluation,
  calculateDomainLevel,
  evaluateDeepEvolutionReadiness,
  FIELD_OPERATION_BLUEPRINTS,
  getFieldOperationBlueprint,
  getSkillMasteryRank,
  INITIAL_DOMAIN_XP,
  tallyOperationOutcome,
} from './fieldOperationsEngine.ts';
import { INITIAL_VITALS } from './tamagotchiEngine.ts';

describe('fieldOperationsEngine', () => {
  it('defines actionable multi-phase blueprints for all 9 companion skills', () => {
    for (const profile of COMPANION_PROFILES) {
      for (const skill of profile.skills) {
        const bp = FIELD_OPERATION_BLUEPRINTS[skill.id];
        assert.ok(bp, `Missing actionable blueprint for ${skill.id}`);
        assert.equal(bp.companionId, profile.id);
        assert.equal(bp.decisions.length, 3);
        assert.ok(bp.decisions.some((d) => d.quality === 'optimal'));
      }
    }
  });

  it('executes Phase 1 real telemetry evaluation and tallies Grade S/A XP transparently from actual events', () => {
    const platy = COMPANION_PROFILES.find((p) => p.id === 'platygotchi')!;
    const filterSkill = platy.skills.find((s) => s.id === 'platy-filter')!;
    const bp = getFieldOperationBlueprint(filterSkill.id);
    const liveFixtureCaptures = [
      {
        id: 'test-live-cap-1',
        filename: 'live_wlan_capture.pcap',
        folder: '/captures/wifi',
        protocol: 'Wi-Fi' as const,
        frequency: '2.437 GHz (Ch 6)',
        sizeBytes: 16384,
        timestamp: '2026-12-11 08:00',
        sourceLabel: 'Live Host Wi-Fi',
        summary: 'Real captured 802.11 beacon frames',
        educationalNotes: 'Unit test fixture.',
        wiresharkFilter: 'wlan.fc.type == 0 || dns',
        framePreview: 'Beacon SSID=TestLab',
      },
    ];

    const phase1 = buildPhase1Evaluation({
      skill: filterSkill,
      companionId: 'platygotchi',
      startedAtMs: 1_000_000,
      completedAtMs: 1_000_850,
      captures: liveFixtureCaptures,
      checklist: INITIAL_DEFENSE_CHECKLIST,
      events: INITIAL_DEFENSE_EVENTS,
      wiresharkStatus: { tsharkAvailable: true, platform: 'linux' },
    });

    assert.ok(phase1.events.length >= 2);
    assert.ok(phase1.liveDataCount > 0);
    assert.ok(phase1.interactiveInputDefault);

    const optimalDecision = bp.decisions[0];
    const result = tallyOperationOutcome({
      skill: filterSkill,
      companionId: 'platygotchi',
      stage: 1,
      stageTitle: 'Field Scout',
      powerRating: 180,
      vitals: INITIAL_VITALS.platygotchi,
      phase1,
      decision: optimalDecision,
      customInput: 'wlan.fc.type == 0 || dns',
      lastSkillId: 'platy-sweep',
      currentStreak: 1,
      currentSkillMasteryPoints: 1,
      captures: liveFixtureCaptures,
      completedAtMs: 1_002_100,
    });

    assert.equal(result.receipt.grade, 'S');
    assert.equal(result.receipt.outcome, 'Mastered');
    assert.ok(result.receipt.totalXp >= 45);
    assert.equal(
      result.receipt.xpBreakdown.reduce((sum, l) => sum + l.amount, 0),
      result.receipt.totalXp
    );
    assert.ok(result.receipt.domainXpGained.analysis > 0);
    assert.equal(result.nextStreak, 2);
    assert.ok(result.nextSkillMasteryPoints > 1);
    assert.equal(result.nextVitals.energy, INITIAL_VITALS.platygotchi.energy - filterSkill.energyCost);
  });

  it('penalizes invalid custom operator input into Partial/Grade C and applies repeat adjustment', () => {
    const koala = COMPANION_PROFILES.find((p) => p.id === 'koalagotchi')!;
    const gattSkill = koala.skills.find((s) => s.id === 'koala-gatt')!;
    const bp = getFieldOperationBlueprint(gattSkill.id);

    const phase1 = buildPhase1Evaluation({
      skill: gattSkill,
      companionId: 'koalagotchi',
      startedAtMs: 2_000_000,
      completedAtMs: 2_000_500,
      captures: INITIAL_CAPTURES,
      checklist: INITIAL_DEFENSE_CHECKLIST,
      events: INITIAL_DEFENSE_EVENTS,
    });

    const badInputResult = tallyOperationOutcome({
      skill: gattSkill,
      companionId: 'koalagotchi',
      stage: 1,
      stageTitle: 'Acoustic Apprentice',
      powerRating: 170,
      vitals: INITIAL_VITALS.koalagotchi,
      phase1,
      decision: bp.decisions[2], // conservative
      customInput: 'ZZZ NOT HEX !!!',
      lastSkillId: gattSkill.id, // repeated
      currentStreak: 3,
      currentSkillMasteryPoints: 0,
      completedAtMs: 2_001_500,
    });

    assert.equal(badInputResult.receipt.wasRepeatedSkill, true);
    assert.ok(badInputResult.receipt.xpBreakdown.some((l) => l.id === 'repeat-decay' && l.amount < 0));
    assert.ok(badInputResult.receipt.grade === 'B' || badInputResult.receipt.grade === 'C');
    assert.equal(badInputResult.nextStreak, 1);
  });

  it('tracks domain mastery levels, skill mastery ranks, and multi-gate deep evolution readiness', () => {
    const lvl1 = calculateDomainLevel('wireless', 20);
    assert.equal(lvl1.level, 1);
    assert.equal(lvl1.statBonus, 0);

    const lvl3 = calculateDomainLevel('wireless', 180);
    assert.equal(lvl3.level, 3);
    assert.equal(lvl3.statBonus, 6);

    assert.equal(getSkillMasteryRank(0).rank, 1);
    assert.equal(getSkillMasteryRank(1).rank, 2);
    assert.equal(getSkillMasteryRank(6).rank, 4);
    assert.equal(getSkillMasteryRank(10).rank, 5);

    const platy = COMPANION_PROFILES.find((p) => p.id === 'platygotchi')!;
    const locked = evaluateDeepEvolutionReadiness({
      profile: platy,
      currentStage: 1,
      xp: 120,
      bond: 40,
      successfulSkillRuns: 1,
      highGradeOpsCount: 0,
      domainXp: INITIAL_DOMAIN_XP.platygotchi,
      equippedTier2GearCount: 0,
    });
    assert.equal(locked.canEvolve, false);
    assert.ok(locked.checks.some((c) => c.id === 'grade_a_ops' && !c.met));
    assert.ok(locked.checks.some((c) => c.id === 'domain_level' && !c.met));

    const ready = evaluateDeepEvolutionReadiness({
      profile: platy,
      currentStage: 1,
      xp: 260,
      bond: 62,
      successfulSkillRuns: 4,
      highGradeOpsCount: 3,
      domainXp: { analysis: 40, wireless: 95, defense: 20 },
      equippedTier2GearCount: 0,
    });
    assert.equal(ready.canEvolve, true);
    assert.equal(ready.completedPercent, 100);
  });

  it('executes and tallies specialist operations for Dingogotchi, Echidnagotchi, Wombatgotchi, and Tassiegotchi', () => {
    assert.equal(Object.keys(FIELD_OPERATION_BLUEPRINTS).length, 24);

    // Echidnagotchi OWASP HTTP header audit
    const echidna = COMPANION_PROFILES.find((p) => p.id === 'echidnagotchi')!;
    const hdrSkill = echidna.skills.find((s) => s.id === 'echidna-owasp-headers')!;
    const hdrPhase1 = buildPhase1Evaluation({
      skill: hdrSkill,
      companionId: 'echidnagotchi',
      startedAtMs: 3_000_000,
      completedAtMs: 3_000_500,
      captures: INITIAL_CAPTURES,
      checklist: INITIAL_DEFENSE_CHECKLIST,
      events: INITIAL_DEFENSE_EVENTS,
    });
    const hdrTally = tallyOperationOutcome({
      skill: hdrSkill,
      companionId: 'echidnagotchi',
      stage: 1,
      stageTitle: 'Quill-Probe Auditor',
      powerRating: 185,
      vitals: INITIAL_VITALS.echidnagotchi,
      phase1: hdrPhase1,
      decision: getFieldOperationBlueprint(hdrSkill.id).decisions[0],
      customInput:
        "Strict-Transport-Security: max-age=31536000; Content-Security-Policy: default-src 'self'; X-Content-Type-Options: nosniff; X-Frame-Options: DENY; Referrer-Policy: no-referrer",
      lastSkillId: null,
      currentStreak: 0,
      currentSkillMasteryPoints: 0,
      completedAtMs: 3_001_200,
    });
    assert.equal(hdrTally.receipt.grade, 'S');
    assert.ok(hdrTally.receipt.totalXp >= 45);

    // Wombatgotchi ELF magic-byte triage
    const wombat = COMPANION_PROFILES.find((p) => p.id === 'wombatgotchi')!;
    const fwSkill = wombat.skills.find((s) => s.id === 'wombat-firmware-hex')!;
    const fwPhase1 = buildPhase1Evaluation({
      skill: fwSkill,
      companionId: 'wombatgotchi',
      startedAtMs: 4_000_000,
      completedAtMs: 4_000_400,
      captures: INITIAL_CAPTURES,
      checklist: INITIAL_DEFENSE_CHECKLIST,
      events: INITIAL_DEFENSE_EVENTS,
    });
    const fwTally = tallyOperationOutcome({
      skill: fwSkill,
      companionId: 'wombatgotchi',
      stage: 1,
      stageTitle: 'Burrow Bench Tech',
      powerRating: 185,
      vitals: INITIAL_VITALS.wombatgotchi,
      phase1: fwPhase1,
      decision: getFieldOperationBlueprint(fwSkill.id).decisions[0],
      customInput: '7F 45 4C 46 02 01 01 00',
      lastSkillId: null,
      currentStreak: 1,
      currentSkillMasteryPoints: 0,
      completedAtMs: 4_001_000,
    });
    assert.equal(fwTally.receipt.grade, 'S');
    assert.ok(fwTally.receipt.workspaceEffectApplied?.includes('ELF'));

    // Tassiegotchi scope check
    const tassie = COMPANION_PROFILES.find((p) => p.id === 'tassiegotchi')!;
    const scopeSkill = tassie.skills.find((s) => s.id === 'tassie-scope-parse')!;
    const scopePhase1 = buildPhase1Evaluation({
      skill: scopeSkill,
      companionId: 'tassiegotchi',
      startedAtMs: 5_000_000,
      completedAtMs: 5_000_350,
      captures: INITIAL_CAPTURES,
      checklist: INITIAL_DEFENSE_CHECKLIST,
      events: INITIAL_DEFENSE_EVENTS,
    });
    assert.equal(scopePhase1.events[0].metricValue, 'IN SCOPE');
  });
});
