import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_COMPANION_IDS,
  GOTCHI_SPECIALTY_DOSSIERS,
  MAX_GOTCHI_SQUAD_SIZE,
  MULTI_TIER_SQUAD_SCENARIOS,
  analyzeProblemAndAssembleSquad,
  buildCompanionSquadContext,
  createInitialGotchiSquadState,
  evaluatePairSynergyTier,
  formatSquadAwarenessSystemAugment,
  getPairSynergy,
  makeGotchiPairKey,
  normalizeGotchiSquadState,
  recordSquadCollaboration,
} from './gotchiSquadEngine.ts';

test('all 7 Gotchis have real-world tools, blind spots, and 21 unique pairwise synergies initialized', () => {
  assert.equal(ALL_COMPANION_IDS.length, 7);
  assert.equal(MAX_GOTCHI_SQUAD_SIZE, 7);

  for (const id of ALL_COMPANION_IDS) {
    const dossier = GOTCHI_SPECIALTY_DOSSIERS[id];
    assert.ok(dossier, `Missing dossier for ${id}`);
    assert.ok(dossier.realWorldTools.length >= 4, `${id} should list at least 4 real-world tools`);
    assert.ok(dossier.blindSpots.length >= 2, `${id} should know at least 2 blind spots`);
  }

  const initial = createInitialGotchiSquadState();
  // 7 choose 2 = 21 unique pairs
  assert.equal(Object.keys(initial.pairSynergies).length, 21);
  assert.equal(makeGotchiPairKey('wombatgotchi', 'koalagotchi'), 'koalagotchi::wombatgotchi');
});

test('Koalagotchi automatically seeks out specialists for multi-tiered Ettercap, John the Ripper, Burp, and Binwalk problem', () => {
  const state = createInitialGotchiSquadState();
  const multiTierScenario = MULTI_TIER_SQUAD_SCENARIOS[0];
  const plan = analyzeProblemAndAssembleSquad({
    leadCompanionId: 'koalagotchi',
    problemText: multiTierScenario.problemText,
    squadCap: 'auto',
    squadState: state,
  });

  assert.equal(plan.leadCompanionId, 'koalagotchi');
  assert.ok(plan.squadMembers.includes('koalagotchi'));
  assert.ok(plan.squadMembers.includes('platygotchi'), 'Should recruit Platygotchi for Ettercap/ARP LAN layer');
  assert.ok(plan.squadMembers.includes('echidnagotchi'), 'Should recruit Echidnagotchi for Burp/JWT/John the Ripper audit');
  assert.ok(plan.squadMembers.includes('wombatgotchi'), 'Should recruit Wombatgotchi for SquashFS/Binwalk firmware triage');
  assert.ok(plan.squadMembers.length >= 4 && plan.squadMembers.length <= 7);
  assert.equal(plan.uncoveredGaps.length, 0);
  assert.ok(plan.leadCallout.includes('Koalagotchi'));
});

test('squadCap enforces Solo (1), Duo (2), Trio (3), 4-Squad (4) and reports uncovered gaps when capped below problem tiers', () => {
  const state = createInitialGotchiSquadState();
  const fullProblem = MULTI_TIER_SQUAD_SCENARIOS[0].problemText;

  const solo = analyzeProblemAndAssembleSquad({
    leadCompanionId: 'koalagotchi',
    problemText: fullProblem,
    squadCap: 1,
    squadState: state,
  });
  assert.equal(solo.squadMembers.length, 1);
  assert.ok(solo.uncoveredGaps.length >= 2, 'Solo on a multi-tier op should report uncovered specialist gaps');

  const duo = analyzeProblemAndAssembleSquad({
    leadCompanionId: 'koalagotchi',
    problemText: fullProblem,
    squadCap: 2,
    squadState: state,
  });
  assert.equal(duo.squadMembers.length, 2);

  const trio = analyzeProblemAndAssembleSquad({
    leadCompanionId: 'koalagotchi',
    problemText: fullProblem,
    squadCap: 3,
    squadState: state,
  });
  assert.equal(trio.squadMembers.length, 3);

  const quad = analyzeProblemAndAssembleSquad({
    leadCompanionId: 'koalagotchi',
    problemText: fullProblem,
    squadCap: 4,
    squadState: state,
  });
  assert.equal(quad.squadMembers.length, 4);
});

test('recordSquadCollaboration strengthens every pairwise relationship in the squad and scales synergy bonuses', () => {
  const initial = createInitialGotchiSquadState();
  const beforeKoalaEchidna = getPairSynergy(initial, 'koalagotchi', 'echidnagotchi')!.score;
  const beforeKoalaWombat = getPairSynergy(initial, 'koalagotchi', 'wombatgotchi')!.score;
  const beforeEchidnaWombat = getPairSynergy(initial, 'echidnagotchi', 'wombatgotchi')!.score;

  const plan = analyzeProblemAndAssembleSquad({
    leadCompanionId: 'koalagotchi',
    problemText: 'Audit a BLE GATT smart lock, its web API JWT auth with Burp Suite, and Binwalk firmware dump.',
    squadCap: 3,
    manualMembers: ['koalagotchi', 'echidnagotchi', 'wombatgotchi'],
    squadState: initial,
  });

  const { nextState, receipt } = recordSquadCollaboration({
    squadState: initial,
    plan,
    missionTitle: 'Smart Lock 3-Gotchi Audit',
  });

  // 3 Gotchis -> 3 unique pairs updated
  assert.equal(receipt.pairKeysUpdated.length, 3);
  assert.ok(getPairSynergy(nextState, 'koalagotchi', 'echidnagotchi')!.score > beforeKoalaEchidna);
  assert.ok(getPairSynergy(nextState, 'koalagotchi', 'wombatgotchi')!.score > beforeKoalaWombat);
  assert.ok(getPairSynergy(nextState, 'echidnagotchi', 'wombatgotchi')!.score > beforeEchidnaWombat);
  assert.equal(getPairSynergy(nextState, 'koalagotchi', 'echidnagotchi')!.sharedOps, 1);
  assert.equal(nextState.squadMissionHistory.length, 1);

  assert.equal(evaluatePairSynergyTier(15).tier, 1);
  assert.equal(evaluatePairSynergyTier(55).tier, 3);
  assert.equal(evaluatePairSynergyTier(95).tier, 5);
  assert.equal(evaluatePairSynergyTier(95).bonusPercent, 25);
});

test('buildCompanionSquadContext and formatSquadAwarenessSystemAugment inject sibling roster and recruited specialists cleanly', () => {
  const state = createInitialGotchiSquadState();
  const ctx = buildCompanionSquadContext({
    leadCompanionId: 'koalagotchi',
    promptText: 'How do we detect Ettercap ARP spoofing and audit password hashes with John the Ripper in our lab?',
    squadState: state,
  });

  assert.equal(ctx.teammates.length, 6);
  assert.ok(ctx.recruitedForPrompt.some((r) => r.companionId === 'echidnagotchi'));
  const augment = formatSquadAwarenessSystemAugment(ctx);
  assert.ok(augment.includes('BlueZ'));
  assert.ok(augment.includes('Echidnagotchi'));
  assert.ok(augment.includes('MULTI-TIERED PROBLEM DETECTED'));

  const normalized = normalizeGotchiSquadState(JSON.parse(JSON.stringify(state)));
  assert.equal(Object.keys(normalized.pairSynergies).length, 21);
});
