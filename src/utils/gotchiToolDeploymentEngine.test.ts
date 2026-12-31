import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATYPI_TOOL_CATALOG } from './platypiToolsAndA11y';
import {
  buildAllToolGotchiProfiles,
  buildGotchiAgentAssistBrief,
  classifyProficiencyTier,
  createToolDeploymentReceipt,
  evaluateChosenDeployment,
  evaluateToolGotchiProfile,
} from './gotchiToolDeploymentEngine';

test('buildAllToolGotchiProfiles computes 7-Gotchi proficiency ratings for every PlatyPiOS tool', () => {
  const profiles = buildAllToolGotchiProfiles();
  assert.equal(Object.keys(profiles).length, PLATYPI_TOOL_CATALOG.length);

  let multiGotchiCount = 0;
  let soloCount = 0;

  for (const tool of PLATYPI_TOOL_CATALOG) {
    const prof = profiles[tool.id];
    assert.ok(prof, `Missing Gotchi profile for ${tool.id}`);
    assert.equal(prof.ratings.length, 8, `Tool ${tool.id} must rate all 8 Gotchis`);
    for (const r of prof.ratings) {
      assert.ok(r.score >= 25 && r.score <= 100, `Score out of range for ${tool.id}/${r.companionId}`);
      assert.equal(r.tier, classifyProficiencyTier(r.score));
    }
    assert.ok(prof.recommendedSquadIds.length >= 1);
    assert.ok(prof.synergyHeadline.length > 10);
    assert.ok(prof.synergyReason.length > 10);
    if (prof.bestWithMultiGotchi) {
      multiGotchiCount += 1;
      assert.ok(prof.recommendedSquadIds.length >= 2);
      assert.ok(prof.synergyBonusPercent > 0);
    } else {
      soloCount += 1;
    }
  }

  assert.ok(multiGotchiCount >= 18, `Expected >= 18 multi-Gotchi tools, got ${multiGotchiCount}`);
  assert.ok(soloCount >= 5, `Expected >= 5 solo specialist tools, got ${soloCount}`);
});

test('evolution stages and XP boost Gotchi tool proficiency and honor specialist leads', () => {
  const ghidra = PLATYPI_TOOL_CATALOG.find((t) => t.id === 'kali-rev-wombat-decompiler');
  assert.ok(ghidra);

  const stage1 = evaluateToolGotchiProfile(ghidra, {
    unlockedStages: { wombatgotchi: 1 },
    companionXp: { wombatgotchi: 25 },
  });
  const stage5 = evaluateToolGotchiProfile(ghidra, {
    unlockedStages: { wombatgotchi: 5 },
    companionXp: { wombatgotchi: 900 },
  });

  assert.equal(stage1.leadGotchi.companionId, 'wombatgotchi');
  assert.ok(
    stage5.ratingsById.wombatgotchi.score >= stage1.ratingsById.wombatgotchi.score,
    'Higher evolution stage should increase or cap at 100 proficiency'
  );
  assert.equal(stage5.ratingsById.wombatgotchi.stageBonus, 6);
});

test('3-mode deployment engine calculates manual, assisted, and full-gotchi deployments accurately', () => {
  const msf = PLATYPI_TOOL_CATALOG.find((t) => t.id === 'kali-exploit-venom-console');
  assert.ok(msf);
  const profile = evaluateToolGotchiProfile(msf);
  assert.equal(profile.bestWithMultiGotchi, true);
  assert.equal(profile.recommendedSquadIds.length, 3);

  const manual = evaluateChosenDeployment(profile, 'manual', []);
  assert.equal(manual.deployedGotchis.length, 0);
  assert.equal(manual.xpAwardedPerGotchi, 0);

  const assistedOptimal = evaluateChosenDeployment(
    profile,
    'assisted',
    profile.recommendedSquadIds
  );
  assert.equal(assistedOptimal.meetsOptimalSquad, true);
  assert.equal(assistedOptimal.synergyBonusPercent, 22);
  assert.ok(assistedOptimal.combinedProficiency >= 90);

  const fullReceipt = createToolDeploymentReceipt({
    tool: msf,
    profile,
    mode: 'full-gotchi',
    chosenGotchiIds: [],
    cliCommandExecuted: 'msfconsole --version',
    cliOutputPreview: 'Metasploit bridge checked',
  });
  assert.equal(fullReceipt.mode, 'full-gotchi');
  assert.equal(fullReceipt.deployedGotchis.length, 3);
  assert.ok(fullReceipt.xpAwardedPerGotchi >= 20);
  assert.match(fullReceipt.summary, /Full Gotchi autonomous deployment/i);
});

test('buildGotchiAgentAssistBrief generates preflight guidance and squad synergy for Parrot wrapped tools', () => {
  const koalaVault = PLATYPI_TOOL_CATALOG.find((t) => t.id === 'parrot-sandbox-koala-vault');
  assert.ok(koalaVault);
  const profile = evaluateToolGotchiProfile(koalaVault);
  const brief = buildGotchiAgentAssistBrief(koalaVault, profile, ['koalagotchi', 'gatorgotchi']);

  assert.equal(brief.toolId, 'parrot-sandbox-koala-vault');
  assert.equal(brief.assistingGotchis.length, 2);
  assert.equal(brief.assistingGotchis[0].tier, 'Apex Master');
  assert.equal(brief.synergyBonusPercent, 14);
  assert.ok(brief.preflightChecklist.length >= 2);
  assert.match(brief.recommendedCommand, /firejail/i);

  const assistReceipt = createToolDeploymentReceipt({
    tool: koalaVault,
    profile,
    mode: 'assisted',
    chosenGotchiIds: ['koalagotchi', 'gatorgotchi'],
    cliCommandExecuted: brief.recommendedCommand,
  });
  assert.match(assistReceipt.summary, /Manual run with Gotchi Agent Assistance launched/i);
  assert.match(assistReceipt.parrotEquivalent ?? '', /Parrot Firejail/i);
});

test('StrykerOSS Android tools have tailored Gotchi mastery leads and full-gotchi deployment receipts', () => {
  const core = PLATYPI_TOOL_CATALOG.find((t) => t.id === 'stryker-core-engine');
  const nmap = PLATYPI_TOOL_CATALOG.find((t) => t.id === 'stryker-nmap-scanner');
  const ble = PLATYPI_TOOL_CATALOG.find((t) => t.id === 'stryker-ble-scanner');
  assert.ok(core && nmap && ble);

  const coreProfile = evaluateToolGotchiProfile(core);
  const nmapProfile = evaluateToolGotchiProfile(nmap);
  const bleProfile = evaluateToolGotchiProfile(ble);

  assert.equal(coreProfile.leadGotchi.companionId, 'wombatgotchi');
  assert.equal(nmapProfile.leadGotchi.companionId, 'dingogotchi');
  assert.equal(bleProfile.leadGotchi.companionId, 'koalagotchi');

  const receipt = createToolDeploymentReceipt({
    tool: core,
    profile: coreProfile,
    mode: 'full-gotchi',
    chosenGotchiIds: [],
    cliCommandExecuted: core.cliStarterCommand,
    cliOutputPreview: 'StrykerOSS chroot status checked',
  });
  assert.equal(receipt.mode, 'full-gotchi');
  assert.ok(receipt.deployedGotchis.length >= 1);
  assert.ok(receipt.xpAwardedPerGotchi >= 15);
  assert.match(receipt.summary, /Full Gotchi autonomous deployment/i);
});
