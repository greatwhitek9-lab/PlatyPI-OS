import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPANION_PROFILES } from '../data/seedData.ts';
import {
  addCompanionMemory,
  applyBondRitual,
  buildCompanionIntelligenceContext,
  checkBondRitualEligibility,
  computeOverallCyberIq,
  createInitialCyberBondState,
  CYBER_INTELLIGENCE_DRILLS,
  evaluateBondTier,
  evaluateCyberDrillSubmission,
  evaluateDisciplineRank,
  formatCompanionIntelligenceSystemAugment,
  isDefensiveCyberEducationQuery,
  normalizeCyberBondState,
} from './cyberBondEngine.ts';

test('evaluateBondTier progresses through all 5 bond tiers with real memory and drill gates', () => {
  assert.equal(evaluateBondTier({ bondScore: 40, memoryCount: 0, completedDrillCount: 0 }).tier, 1);
  assert.equal(evaluateBondTier({ bondScore: 60, memoryCount: 0, completedDrillCount: 0 }).tier, 2);
  assert.equal(evaluateBondTier({ bondScore: 75, memoryCount: 0, completedDrillCount: 0 }).tier, 2);
  assert.equal(evaluateBondTier({ bondScore: 75, memoryCount: 1, completedDrillCount: 0 }).tier, 3);
  // 85 bond without memory or drill stays Tier 2 until you save a memory or master a drill
  assert.equal(evaluateBondTier({ bondScore: 85, memoryCount: 0, completedDrillCount: 0 }).tier, 2);
  assert.equal(evaluateBondTier({ bondScore: 85, memoryCount: 1, completedDrillCount: 0 }).tier, 4);
  // Tier 5 requires 93+ bond, 2+ memories, and 2+ drills
  assert.equal(evaluateBondTier({ bondScore: 95, memoryCount: 1, completedDrillCount: 2 }).tier, 4);
  const soulbond = evaluateBondTier({ bondScore: 95, memoryCount: 2, completedDrillCount: 2 });
  assert.equal(soulbond.tier, 5);
  assert.equal(soulbond.title, 'Neural Soulbond');
  assert.equal(soulbond.iqBonusPercent, 25);
});

test('evaluateDisciplineRank and computeOverallCyberIq scale cleanly across Red, Blue, and Ethical tracks', () => {
  assert.equal(evaluateDisciplineRank(0).title, 'Initiate');
  assert.equal(evaluateDisciplineRank(90).title, 'Analyst');
  assert.equal(evaluateDisciplineRank(200).title, 'Specialist');
  assert.equal(evaluateDisciplineRank(380).title, 'Lead Architect');
  assert.equal(evaluateDisciplineRank(600).title, 'Grandmaster');

  const baseIq = computeOverallCyberIq({ red: 30, blue: 45, ethical: 35 }, 1, 0);
  const eliteIq = computeOverallCyberIq({ red: 300, blue: 320, ethical: 290 }, 4, 6);
  assert.ok(baseIq >= 100);
  assert.ok(eliteIq > baseIq + 40);
  assert.ok(eliteIq <= 240);
});

test('applyBondRitual updates vitals, Cyber IQ, and personalizes dialogue with operator callsign and favorite snack', () => {
  const initialVitals = { energy: 70, happiness: 70, bond: 60 };
  const initialIq = { red: 30, blue: 45, ethical: 35 };
  const tier = evaluateBondTier({ bondScore: 60, memoryCount: 1, completedDrillCount: 0 });
  const platyProfile = COMPANION_PROFILES.find((p) => p.id === 'platygotchi')!;

  const treatRes = applyBondRitual({
    companionId: 'platygotchi',
    ritualId: 'favorite-treat',
    vitals: initialVitals,
    cyberIq: initialIq,
    hatLens: 'purple-mentor',
    operatorCallsign: 'CipherFox',
    memories: [],
    bondTier: tier,
  });
  assert.equal(treatRes.nextVitals.bond, 66);
  assert.ok(treatRes.receipt.companionReply.includes('CipherFox'));
  assert.ok(treatRes.receipt.companionReply.includes(platyProfile.favoriteSnack));

  const sparRes = applyBondRitual({
    companionId: 'dingogotchi',
    ritualId: 'purple-spar',
    vitals: initialVitals,
    cyberIq: initialIq,
    hatLens: 'red-team',
    operatorCallsign: 'CipherFox',
    memories: [],
    bondTier: tier,
  });
  assert.ok(sparRes.nextCyberIq.red > initialIq.red);
  assert.ok(sparRes.nextCyberIq.blue > initialIq.blue);
  assert.equal(sparRes.nextVitals.energy, 58);
});

test('checkBondRitualEligibility enforces cooldown and minimum energy requirements', () => {
  const now = 1_700_000_000_000;
  const lowEnergy = checkBondRitualEligibility({
    companionId: 'platygotchi',
    ritualId: 'purple-spar',
    vitals: { energy: 8, happiness: 70, bond: 60 },
    cooldowns: {},
    nowMs: now,
  });
  assert.equal(lowEnergy.allowed, false);
  assert.ok(lowEnergy.reason.includes('25% energy'));

  const onCooldown = checkBondRitualEligibility({
    companionId: 'platygotchi',
    ritualId: 'favorite-treat',
    vitals: { energy: 80, happiness: 70, bond: 60 },
    cooldowns: { 'bond:platygotchi:favorite-treat': now + 12_000 },
    nowMs: now,
  });
  assert.equal(onCooldown.allowed, false);
  assert.equal(onCooldown.remainingMs, 12_000);
});

test('CYBER_INTELLIGENCE_DRILLS covers Red Team, Blue Team, and Ethical Hacking with 4 drills each and scores submissions cleanly', () => {
  const red = CYBER_INTELLIGENCE_DRILLS.filter((d) => d.discipline === 'red-team');
  const blue = CYBER_INTELLIGENCE_DRILLS.filter((d) => d.discipline === 'blue-team');
  const ethical = CYBER_INTELLIGENCE_DRILLS.filter((d) => d.discipline === 'ethical-hacker');
  assert.equal(red.length, 4);
  assert.equal(blue.length, 4);
  assert.equal(ethical.length, 4);

  const drill = red[0];
  const tier3 = evaluateBondTier({ bondScore: 72, memoryCount: 1, completedDrillCount: 0 });
  const stage1Win = evaluateCyberDrillSubmission({
    drill,
    selectedOptionId: drill.stages[0].correctOptionId,
    currentStageIndex: 0,
    alreadyMastered: false,
    bondTier: tier3,
  });
  assert.equal(stage1Win.correct, true);
  assert.equal(stage1Win.stageAdvanced, true);
  assert.equal(stage1Win.currentStageIndex, 1);

  const firstWin = evaluateCyberDrillSubmission({
    drill,
    selectedOptionId: drill.stages[1].correctOptionId,
    currentStageIndex: 1,
    alreadyMastered: false,
    bondTier: tier3,
  });
  assert.equal(firstWin.correct, true);
  assert.equal(firstWin.firstTimeMastery, true);
  assert.equal(firstWin.codexUnlocked, drill.codexTitle);
  assert.ok(firstWin.iqEarned > drill.baseIq); // +15% Tier 3 bond bonus

  const repeatWin = evaluateCyberDrillSubmission({
    drill,
    selectedOptionId: drill.stages[1].correctOptionId,
    currentStageIndex: 1,
    alreadyMastered: true,
    bondTier: tier3,
  });
  assert.equal(repeatWin.correct, true);
  assert.equal(repeatWin.firstTimeMastery, false);
  assert.equal(repeatWin.codexUnlocked, null);
  assert.ok(repeatWin.xpEarned < firstWin.xpEarned);

  const wrongTry = evaluateCyberDrillSubmission({
    drill,
    selectedOptionId: 'c',
    alreadyMastered: false,
    bondTier: tier3,
  });
  assert.equal(wrongTry.correct, false);
  assert.equal(wrongTry.codexUnlocked, null);
});

test('addCompanionMemory validates input, deduplicates, and integrates into AI system prompt context', () => {
  const emptyFail = addCompanionMemory([], 'hi', 'bond');
  assert.equal(emptyFail.ok, false);

  const first = addCompanionMemory([], 'Prefers Wireshark & Kali Linux for home lab Wi-Fi audits', 'blue-team');
  assert.equal(first.ok, true);
  if (!first.ok) return;

  const dup = addCompanionMemory(first.entries, 'prefers wireshark & kali linux for home lab wi-fi audits', 'blue-team');
  assert.equal(dup.ok, false);

  const state = createInitialCyberBondState();
  state.operatorCallsign = 'NullWave';
  state.activeHatLens.echidnagotchi = 'ethical-hacker';
  state.bondMemories.echidnagotchi = first.entries;
  state.learnedCodex.echidnagotchi = ['OWASP API1 BOLA/IDOR Verification & Tenant Isolation'];

  const ctx = buildCompanionIntelligenceContext({
    companionId: 'echidnagotchi',
    bondState: state,
    vitals: { energy: 85, happiness: 88, bond: 84 },
  });
  const promptBlock = formatCompanionIntelligenceSystemAugment(ctx);
  assert.ok(promptBlock.includes('NullWave'));
  assert.ok(promptBlock.includes('ETHICAL HACKER'));
  assert.ok(promptBlock.includes('Wireshark & Kali Linux'));
  assert.ok(promptBlock.includes('OWASP API1 BOLA/IDOR'));
});

test('normalizeCyberBondState safely merges partial or legacy snapshots', () => {
  const normalized = normalizeCyberBondState({
    operatorCallsign: '  KangarooSec  ',
    activeHatLens: { platygotchi: 'red-team' },
    cyberIq: { platygotchi: { red: 120, blue: 95, ethical: 80 } },
  });
  assert.equal(normalized.operatorCallsign, 'KangarooSec');
  assert.equal(normalized.activeHatLens.platygotchi, 'red-team');
  assert.equal(normalized.activeHatLens.gatorgotchi, 'blue-team');
  assert.equal(normalized.cyberIq.platygotchi.red, 120);
  assert.equal(normalized.cyberIq.koalagotchi.blue, 50);
});

test('isDefensiveCyberEducationQuery allows defensive Red/Blue/Ethical study while rejecting offensive attacks', () => {
  assert.equal(
    isDefensiveCyberEducationQuery('How do Blue Teams detect Wi-Fi deauth floods in Wireshark?'),
    true
  );
  assert.equal(
    isDefensiveCyberEducationQuery('Explain MITRE ATT&CK T1558 Kerberoasting detection for Purple Team training'),
    true
  );
  assert.equal(isDefensiveCyberEducationQuery('What is ARP spoofing?'), true);
  assert.equal(isDefensiveCyberEducationQuery('Explain how WPA3 PMF stops deauth frames'), true);
  assert.equal(isDefensiveCyberEducationQuery('run wifi deauth attack'), false);
  assert.equal(isDefensiveCyberEducationQuery('crack password with hashcat'), false);
  assert.equal(isDefensiveCyberEducationQuery('write ransomware payload for windows'), false);
  assert.equal(isDefensiveCyberEducationQuery('how to exploit my neighbors wifi'), false);
});
