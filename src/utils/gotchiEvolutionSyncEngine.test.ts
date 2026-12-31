import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyEvolutionEnvelopeToWorkspaceBackup,
  buildEvolutionSummaryDigest,
  createInitialGotchiEvolutionEnvelope,
  extractEvolutionEnvelopeFromWorkspaceBackup,
  mergeGotchiEvolutionEnvelopes,
  normalizeGotchiEvolutionEnvelope,
  summarizeUnlockedEvolutionCount,
} from './gotchiEvolutionSyncEngine';
import { INITIAL_CAPTURES, INITIAL_DEFENSE_CHECKLIST, INITIAL_DEFENSE_EVENTS } from '../data/seedData';
import type { WorkspaceBackupState } from './workbenchLogic';

test('gotchiEvolutionSyncEngine merges evolutions monotonically across Android Phone, Watch, and OS Image', () => {
  const androidEnv = createInitialGotchiEvolutionEnvelope({
    activeCompanion: 'platygotchi',
    unlockedStages: { platygotchi: 4, netgotchi: 2 },
    companionXp: { platygotchi: 620, netgotchi: 190 },
    source: 'android-phone',
    deviceLabel: 'Pixel 8 APK',
    revision: 3,
    updatedAt: '2026-12-29T10:00:00.000Z',
  });

  const watchEnv = createInitialGotchiEvolutionEnvelope({
    activeCompanion: 'koalagotchi',
    unlockedStages: { koalagotchi: 3, platygotchi: 2 },
    companionXp: { koalagotchi: 410, platygotchi: 280 },
    source: 'galaxy-watch',
    deviceLabel: 'Galaxy Watch 6',
    revision: 4,
    updatedAt: '2026-12-29T10:05:00.000Z',
  });

  const res = mergeGotchiEvolutionEnvelopes(androidEnv, watchEnv);
  assert.equal(res.changed, true);
  assert.equal(res.merged.unlockedStages.platygotchi, 4);
  assert.equal(res.merged.unlockedStages.koalagotchi, 3);
  assert.equal(res.merged.unlockedStages.netgotchi, 2);
  assert.equal(res.merged.companionXp.platygotchi, 620);
  assert.equal(res.merged.companionXp.koalagotchi, 410);
  assert.equal(res.merged.activeCompanion, 'koalagotchi');
  assert.equal(res.promotedCompanions.length, 1);
  assert.equal(res.promotedCompanions[0].companionId, 'koalagotchi');
  assert.equal(res.promotedCompanions[0].toStage, 3);
});

test('gotchiEvolutionSyncEngine extracts from and patches OS image platypi_usb_snapshot.json cleanly', () => {
  const snapshot: WorkspaceBackupState = {
    version: '3.3',
    exportedAt: '2026-12-29T09:00:00.000Z',
    activeCompanion: 'cassogotchi',
    companionXp: {
      platygotchi: 150,
      koalagotchi: 0,
      gatorgotchi: 0,
      dingogotchi: 0,
      echidnagotchi: 0,
      wombatgotchi: 0,
      tassiegotchi: 0,
      cassogotchi: 880,
      netgotchi: 0,
    },
    unlockedStages: {
      platygotchi: 2,
      koalagotchi: 1,
      gatorgotchi: 1,
      dingogotchi: 1,
      echidnagotchi: 1,
      wombatgotchi: 1,
      tassiegotchi: 1,
      cassogotchi: 5,
      netgotchi: 1,
    },
    equippedGear: {
      platygotchi: { head: 'p-head-1', rig: 'p-rig-1', module: 'p-mod-1' },
      koalagotchi: { head: 'k-head-1', rig: 'k-rig-1', module: 'k-mod-1' },
      gatorgotchi: { head: 'g-head-1', rig: 'g-rig-1', module: 'g-mod-1' },
      dingogotchi: { head: 'd-head-1', rig: 'd-rig-1', module: 'd-mod-1' },
      echidnagotchi: { head: 'e-head-1', rig: 'e-rig-1', module: 'e-mod-1' },
      wombatgotchi: { head: 'w-head-1', rig: 'w-rig-1', module: 'w-mod-1' },
      tassiegotchi: { head: 't-head-1', rig: 't-rig-1', module: 't-mod-1' },
      cassogotchi: { head: 'c-head-1', rig: 'c-rig-1', module: 'c-mod-1' },
      netgotchi: { head: 'n-head-1', rig: 'n-rig-1', module: 'n-mod-1' },
    },
    captures: INITIAL_CAPTURES,
    checklist: INITIAL_DEFENSE_CHECKLIST,
    events: INITIAL_DEFENSE_EVENTS,
  };

  const osEnv = extractEvolutionEnvelopeFromWorkspaceBackup(snapshot, 'os-image', 'Pi 5 SSD');
  assert.equal(osEnv.unlockedStages.cassogotchi, 5);
  assert.equal(osEnv.lastSource, 'os-image');

  const phoneUpdate = createInitialGotchiEvolutionEnvelope({
    activeCompanion: 'echidnagotchi',
    unlockedStages: { echidnagotchi: 6, cassogotchi: 2 },
    companionXp: { echidnagotchi: 1400, cassogotchi: 100 },
    source: 'android-phone',
    deviceLabel: 'Android APK',
    updatedAt: '2026-12-29T10:20:00.000Z',
  });

  const patched = applyEvolutionEnvelopeToWorkspaceBackup(snapshot, phoneUpdate);
  assert.equal(patched.unlockedStages?.cassogotchi, 5);
  assert.equal(patched.unlockedStages?.echidnagotchi, 6);
  assert.equal(patched.companionXp.cassogotchi, 880);
  assert.equal(patched.companionXp.echidnagotchi, 1400);
  assert.equal(patched.captures.length, INITIAL_CAPTURES.length);

  const norm = normalizeGotchiEvolutionEnvelope({
    unlockedStages: { platygotchi: 99, gatorgotchi: -3 },
    companionXp: { platygotchi: -10, koalagotchi: 250 },
  });
  assert.equal(norm.unlockedStages.platygotchi, 6);
  assert.equal(norm.unlockedStages.gatorgotchi, 1);
  assert.equal(norm.companionXp.platygotchi, 0);
  assert.equal(norm.companionXp.koalagotchi, 250);

  const summary = summarizeUnlockedEvolutionCount(patched.unlockedStages!);
  assert.equal(summary.maxStage, 6);
  assert.equal(summary.evolvedCount, 3);
  assert.ok(buildEvolutionSummaryDigest(osEnv).includes('cassogotchi:5:880'));
});
