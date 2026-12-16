import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOneShotExtractCommand,
  buildOneShotUsbTreePreview,
  getLaunchFromUsbGuide,
  getVentoyCreationSteps,
  USB_WIZARD_STEPS,
  type LaunchTargetOs,
  type UsbHostOs,
} from './ventoyUsbWorkflowLogic';
import { PLATYPI_EDITION_ORDER } from './editionBundlesLogic';
import {
  buildAllVariantBootPackEntries,
  buildOneShotUsbRootEntries,
} from './variantBootPackBuilder';

test('USB wizard covers all 4 end-to-end stages from Ventoy creation to launching from USB', () => {
  assert.deepEqual(
    USB_WIZARD_STEPS.map((s) => s.id),
    ['ventoy', 'variant', 'flash', 'launch']
  );

  for (const host of ['windows', 'linux', 'macos'] as UsbHostOs[]) {
    const steps = getVentoyCreationSteps(host);
    assert.ok(steps.length >= 3, `Expected >= 3 Ventoy steps for ${host}`);
    for (const step of steps) {
      assert.ok(step.title.length > 5);
      assert.ok(step.detail.length > 10);
    }
  }
});

test('One-shot USB tree preview, extract commands, and launch guides stay consistent across all 3 variants', () => {
  for (const editionId of PLATYPI_EDITION_ORDER) {
    const tree = buildOneShotUsbTreePreview(editionId);
    const paths = tree.map((n) => n.path);
    assert.ok(paths.includes('BOOT-PLATYPI.bat'));
    assert.ok(paths.includes('BOOT-PLATYPI.sh'));
    assert.ok(paths.includes('BOOT-PLATYPI-macOS.command'));
    assert.ok(paths.includes('ventoy/ventoy.json'));
    assert.ok(paths.includes('ISOs/'));

    const winCmd = buildOneShotExtractCommand(editionId, 'windows', 'http://localhost:3000', 'E:\\');
    assert.ok(winCmd.includes(`/api/edition-bundle/${editionId}`));
    assert.ok(winCmd.includes('BOOT-PLATYPI.bat'));

    const unixCmd = buildOneShotExtractCommand(editionId, 'unix', 'http://localhost:3000', '/Volumes/VENTOY');
    assert.ok(unixCmd.includes(`/api/edition-bundle/${editionId}`));
    assert.ok(unixCmd.includes('BOOT-PLATYPI.sh'));

    for (const target of ['windows', 'macos', 'linux', 'pi', 'android', 'ventoy'] as LaunchTargetOs[]) {
      const guide = getLaunchFromUsbGuide(editionId, target);
      assert.ok(guide.steps.length >= 3, `Launch guide for ${editionId}/${target} needs >= 3 steps`);
      assert.ok(guide.quickCommand.length > 5);
    }
  }
});

test('Variant boot pack and one-shot USB root pack include .ventoyignore protection and direct USB launchers', () => {
  for (const editionId of PLATYPI_EDITION_ORDER) {
    const variantEntries = buildAllVariantBootPackEntries(editionId, '1.1.0');
    const variantPaths = new Set(variantEntries.map((e) => e.path));
    assert.ok(variantPaths.has('.ventoyignore'));
    assert.ok(variantPaths.has('BOOT-PLATYPI.sh'));
    assert.ok(variantPaths.has('BOOT-PLATYPI.bat'));
    assert.ok(variantPaths.has('BOOT-PLATYPI-macOS.command'));
    assert.ok(variantPaths.has('boot/.ventoyignore'));
    assert.ok(variantPaths.has('drivers/.ventoyignore'));
    assert.ok(variantPaths.has('tor/.ventoyignore'));
    assert.ok(variantPaths.has('pentest/.ventoyignore'));

    const bootSh = String(variantEntries.find((e) => e.path === 'BOOT-PLATYPI.sh')?.content ?? '');
    assert.ok(bootSh.includes('portable-server.mjs'), 'BOOT-PLATYPI.sh should support direct zero-copy launch from USB');

    const rootEntries = buildOneShotUsbRootEntries(editionId, '1.1.0', '{"control":[]}');
    const rootPaths = new Set(rootEntries.map((e) => e.path));
    assert.ok(rootPaths.has('BOOT-PLATYPI.sh'));
    assert.ok(rootPaths.has('BOOT-PLATYPI.bat'));
    assert.ok(rootPaths.has('BOOT-PLATYPI-macOS.command'));
    assert.ok(rootPaths.has('ventoy/ventoy.json'));
    assert.ok(rootPaths.has('ISOs/PUT-BOOTABLE-ISOS-HERE.txt'));
  }
});
