import test from 'node:test';
import assert from 'node:assert/strict';
import { getOperationNextStepSuggestions } from './nextStepEngine';
import type { OperationTallyReceipt } from './fieldOperationsEngine';

const sampleWirelessReceipt: OperationTallyReceipt = {
  id: 'op-test-1',
  companionId: 'platygotchi',
  skillId: 'platy-sweep',
  skillName: 'RF Sweep',
  domainTrack: 'wireless',
  stage: 1,
  stageTitle: 'Scout Hatchling',
  grade: 'A',
  outcome: 'Success',
  elapsedMs: 420,
  accuracyPercent: 94,
  successRatePercent: 96,
  decisionLabel: 'Deep Audit',
  decisionQuality: 'optimal',
  events: [],
  xpBreakdown: [],
  totalXp: 45,
  bondGained: 4,
  energySpent: 10,
  happinessDelta: 2,
  domainXpGained: { analysis: 0, wireless: 45, defense: 0 },
  skillMasteryBefore: 1,
  skillMasteryAfter: 1,
  wasRepeatedSkill: false,
  streakCount: 1,
  timestamp: '12:00:00',
  endResultSummary: 'Completed sweep.',
};

test('getOperationNextStepSuggestions reflects physical hardware inventory readiness accurately', () => {
  const disconnected = getOperationNextStepSuggestions(
    sampleWirelessReceipt,
    { 'platy-sweep': 20 },
    {
      wifiAdapterBound: false,
      bleUbertoothConnected: false,
      sdrHackRfConnected: false,
      loraNodeConnected: false,
    }
  );
  const wifiStep = disconnected.find((s) => s.physicalToolType === 'wifi-adapter');
  const bleStep = disconnected.find((s) => s.physicalToolType === 'ble-ubertooth');
  assert.ok(wifiStep);
  assert.ok(bleStep);
  assert.equal(wifiStep.isPhysicalToolConnected, false);
  assert.equal(wifiStep.missionComplete, false);
  assert.equal(bleStep.isPhysicalToolConnected, false);
  assert.equal(bleStep.missionComplete, false);
  assert.equal(wifiStep.recommendedTab, 'radar');

  const connected = getOperationNextStepSuggestions(
    sampleWirelessReceipt,
    { 'platy-sweep': 20 },
    {
      wifiAdapterBound: true,
      bleUbertoothConnected: true,
      sdrHackRfConnected: false,
      loraNodeConnected: false,
    }
  );
  const wifiReady = connected.find((s) => s.physicalToolType === 'wifi-adapter');
  const bleReady = connected.find((s) => s.physicalToolType === 'ble-ubertooth');
  assert.equal(wifiReady?.missionComplete, true);
  assert.equal(bleReady?.missionComplete, true);
});
