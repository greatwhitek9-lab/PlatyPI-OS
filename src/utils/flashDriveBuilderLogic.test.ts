import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnixFlashDriveSh,
  buildWindowsFlashDrivePs1,
  computeCapacityUsagePercent,
  computeFlashDrivePlan,
  countActiveCustomDifferences,
  DEFAULT_FLASH_DRIVE_OPTIONS,
  deleteCustomUsbProfile,
  formatCustomBundleFilename,
  isCustomizedFromEdition,
  upsertCustomUsbProfile,
  validateUsbMountTarget,
} from './flashDriveBuilderLogic';

test('computeFlashDrivePlan detects capacity mismatch when 16 GB stick selects 27B AI pack', () => {
  const plan = computeFlashDrivePlan({
    ...DEFAULT_FLASH_DRIVE_OPTIONS,
    capacityTier: '16gb',
    aiPackId: 'hybrid-27b',
  });
  assert.equal(plan.fitsSelectedCapacity, false);
  assert.equal(plan.recommendedMinTier, '32gb');
  assert.ok(plan.capacityWarning && plan.capacityWarning.includes('16 GB'));

  const compactPlan = computeFlashDrivePlan({
    ...DEFAULT_FLASH_DRIVE_OPTIONS,
    capacityTier: '16gb',
    aiPackId: 'edge-4b',
  });
  assert.equal(compactPlan.fitsSelectedCapacity, true);
  assert.equal(compactPlan.capacityWarning, null);
});

test('computeFlashDrivePlan includes snapshot and captures in estimated size and groups', () => {
  const plan = computeFlashDrivePlan(DEFAULT_FLASH_DRIVE_OPTIONS, 12);
  assert.ok(plan.fitsSelectedCapacity);
  assert.ok(plan.groups.every((g) => g.included));
  assert.ok(plan.totalEstimatedGb > 21);
});

test('validateUsbMountTarget blocks system drives, root paths, and traversal', () => {
  assert.equal(validateUsbMountTarget('C:\\').valid, false);
  assert.equal(validateUsbMountTarget('c:\\Users').valid, false);
  assert.equal(validateUsbMountTarget('/').valid, false);
  assert.equal(validateUsbMountTarget('/etc').valid, false);
  assert.equal(validateUsbMountTarget('/Volumes/../etc').valid, false);
  assert.equal(validateUsbMountTarget('/app/applet').valid, false);

  assert.equal(validateUsbMountTarget('E:\\').valid, true);
  assert.equal(validateUsbMountTarget('E:\\').normalizedPath, 'E:\\');
  assert.equal(validateUsbMountTarget('/Volumes/Ventoy/').valid, true);
  assert.equal(validateUsbMountTarget('/Volumes/Ventoy/').normalizedPath, '/Volumes/Ventoy');
  assert.equal(validateUsbMountTarget('/media/pi/PLATYPI').valid, true);
});

test('Windows and Unix provisioning scripts embed selected origin, PKZIP guard, and SHA256 check', () => {
  const ps1 = buildWindowsFlashDrivePs1(
    { ...DEFAULT_FLASH_DRIVE_OPTIONS, aiPackId: 'hybrid-14b' },
    'https://platypi.local:3000/'
  );
  assert.ok(ps1.includes('https://platypi.local:3000/api/ventoy-master-pkg'));
  assert.ok(ps1.includes('SHA256SUMS.txt'));
  assert.ok(ps1.includes('Download-AI-Models.bat'));
  assert.ok(ps1.includes('0x50'));

  const sh = buildUnixFlashDriveSh(
    { ...DEFAULT_FLASH_DRIVE_OPTIONS, aiPackId: 'edge-4b' },
    'https://platypi.local:3000/'
  );
  assert.ok(sh.includes('https://platypi.local:3000/api/ventoy-master-pkg'));
  assert.ok(sh.includes('sha256sum -c SHA256SUMS.txt'));
  assert.ok(sh.includes('unzip -oq'));
});

test('custom USB profile helpers track diffs, format filenames, and save/delete cleanly', () => {
  assert.equal(isCustomizedFromEdition(DEFAULT_FLASH_DRIVE_OPTIONS, DEFAULT_FLASH_DRIVE_OPTIONS), false);
  const tweaked = {
    ...DEFAULT_FLASH_DRIVE_OPTIONS,
    targetLabel: 'FIELD_32',
    aiPackId: 'edge-4b' as const,
    includeAndroidKit: false,
  };
  assert.equal(isCustomizedFromEdition(tweaked, DEFAULT_FLASH_DRIVE_OPTIONS), true);
  assert.equal(countActiveCustomDifferences(tweaked, DEFAULT_FLASH_DRIVE_OPTIONS), 3);

  assert.equal(formatCustomBundleFilename(' field_32! '), 'PlatyPi-Custom-FIELD_32.zip');
  assert.equal(formatCustomBundleFilename('   '), 'PlatyPi-Custom-USB.zip');

  const plan = computeFlashDrivePlan(tweaked, 0);
  const pct = computeCapacityUsagePercent(plan);
  assert.ok(pct >= 2 && pct <= 100);

  const saved = upsertCustomUsbProfile([], {
    name: '  Field   32GB  ',
    baseEditionId: 'os',
    options: tweaked,
    savedAtIso: '2026-12-14T00:00:00.000Z',
  });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].name, 'Field 32GB');

  // Re-saving same name (case-insensitive) updates in place without duplicates
  const updated = upsertCustomUsbProfile(saved, {
    name: 'field 32gb',
    baseEditionId: 'lite',
    options: { ...tweaked, targetLabel: 'LITE_32' },
    savedAtIso: '2026-12-14T01:00:00.000Z',
  });
  assert.equal(updated.length, 1);
  assert.equal(updated[0].options.targetLabel, 'LITE_32');

  const afterDelete = deleteCustomUsbProfile(updated, updated[0].id);
  assert.equal(afterDelete.length, 0);
});
