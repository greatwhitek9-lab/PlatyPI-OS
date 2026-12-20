import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSnapshotDigest,
  maskCloudSyncCode,
  normalizeCloudSyncCode,
  sanitizeSyncDeviceLabel,
  summarizeCloudSnapshot,
  validateCloudSyncCode,
} from './cloudSyncEngine.ts';
import type { WorkspaceBackupState } from './workbenchLogic.ts';

test('normalizeCloudSyncCode and validateCloudSyncCode enforce high-entropy safe codes', () => {
  assert.equal(normalizeCloudSyncCode(' platypi-ab12-cd34-ef56-gh78 '), 'PLATYPI-AB12-CD34-EF56-GH78');
  assert.equal(normalizeCloudSyncCode('../etc/passwd'), 'ETCPASSWD');

  const valid = validateCloudSyncCode('platypi-a1b2-c3d4-e5f6-7890');
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized, 'PLATYPI-A1B2-C3D4-E5F6-7890');

  assert.equal(validateCloudSyncCode('').valid, false);
  assert.equal(validateCloudSyncCode('PLATYPI-1234').valid, false);
  assert.equal(validateCloudSyncCode('AAAAAAAAAAAAAAAAAAAA').valid, false);
});

test('maskCloudSyncCode hides code body while keeping prefix and tail', () => {
  assert.equal(maskCloudSyncCode(''), 'Not set');
  assert.equal(maskCloudSyncCode('PLATYPI-AB12-CD34-EF56-9Z8X'), 'PLATYPI-••••-••••-9Z8X');
});

test('sanitizeSyncDeviceLabel strips HTML/control chars and respects fallback', () => {
  assert.equal(sanitizeSyncDeviceLabel('  Windows <Rig>\n 01 '), 'Windows Rig 01');
  assert.equal(sanitizeSyncDeviceLabel('', 'Fallback Device'), 'Fallback Device');
});

test('computeSnapshotDigest produces stable change-detection digests', () => {
  const a = computeSnapshotDigest('{"version":"3.3","xp":100}');
  const b = computeSnapshotDigest('{"version":"3.3","xp":100}');
  const c = computeSnapshotDigest('{"version":"3.3","xp":101}');
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('summarizeCloudSnapshot extracts XP, captures, checklist, and CTF totals', () => {
  const sample = {
    version: '3.3',
    exportedAt: '2026-12-20T08:00:00.000Z',
    activeCompanion: 'platygotchi',
    companionXp: { platygotchi: 120, koalagotchi: 45 },
    unlockedStages: { platygotchi: 2 },
    vitals: { platygotchi: { energy: 90, happiness: 85, bond: 70 } },
    skillRuns: [],
    captures: [{ id: 'cap-1' }, { id: 'cap-2' }],
    checklist: [
      { id: 'c1', completed: true },
      { id: 'c2', completed: false },
    ],
    events: [],
    monthlyCtfState: { evolutionPoints: 85 },
    cyberBondState: { bondMemories: { platygotchi: [{ id: 'm1' }, { id: 'm2' }] } },
  } as unknown as WorkspaceBackupState;

  const summary = summarizeCloudSnapshot(sample);
  assert.equal(summary.totalCompanionXp, 165);
  assert.equal(summary.companionCount, 2);
  assert.equal(summary.captureCount, 2);
  assert.equal(summary.checklistDoneCount, 1);
  assert.equal(summary.checklistTotalCount, 2);
  assert.equal(summary.ctfPoints, 85);
  assert.equal(summary.bondMemoryCount, 2);
});
