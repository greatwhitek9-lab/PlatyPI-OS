import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePi5StoragePlan,
  countPi5CustomDifferences,
  deleteCustomPi5Profile,
  formatPi5KitFilename,
  generatePi5ConfigTxtSnippet,
  generatePi5FirstBootSh,
  generatePi5NetworkSetupSh,
  getPi5BrowserAccessUrls,
  getPi5PresetSpec,
  PI5_PRESETS,
  sanitizePi5Hostname,
  upsertCustomPi5Profile,
  validatePi5AccessConfig,
} from './pi5ImageBuilderLogic.ts';

test('Pi 5 presets cover Field microSD/SSD, NVMe Pro, and Compact Headless with valid defaults', () => {
  const field = getPi5PresetSpec('pi5-field');
  const nvme = getPi5PresetSpec('pi5-nvme-pro');
  const compact = getPi5PresetSpec('pi5-compact');

  assert.equal(field.defaultConfig.bootMedia, 'microsd');
  assert.equal(field.defaultConfig.enableHotspot, true);
  assert.equal(field.defaultConfig.enableUsbGadget, true);

  assert.equal(nvme.defaultConfig.bootMedia, 'nvme');
  assert.equal(nvme.defaultConfig.enablePcieGen3, true);
  assert.equal(nvme.defaultConfig.ramTierGb, 16);

  assert.equal(compact.defaultConfig.displayMode, 'headless');
  assert.equal(compact.defaultConfig.aiPackId, 'none');

  for (const preset of [field, nvme, compact]) {
    const validation = validatePi5AccessConfig(preset.defaultConfig);
    assert.equal(validation.valid, true, `${preset.id} should pass validation`);
  }
});

test('validatePi5AccessConfig enforces hostname format and WPA2 passphrase length when hotspot is enabled', () => {
  const base = { ...PI5_PRESETS['pi5-field'].defaultConfig };

  const badPass = validatePi5AccessConfig({ ...base, hotspotPassword: 'short' });
  assert.equal(badPass.valid, false);
  assert.ok(badPass.errors.some((e) => /8–63/.test(e)));

  const badHost = validatePi5AccessConfig({ ...base, hostname: 'bad host!' });
  assert.equal(badHost.valid, false);
  assert.equal(sanitizePi5Hostname('Recon_Pi5!'), 'recon-pi5');

  const headlessNoAccess = validatePi5AccessConfig({
    ...base,
    displayMode: 'headless',
    enableHotspot: false,
    enableUsbGadget: false,
  });
  assert.equal(headlessNoAccess.valid, true);
  assert.ok(headlessNoAccess.warnings.length > 0);
});

test('computePi5StoragePlan detects RAM mismatch and storage overflow cleanly', () => {
  const base = { ...PI5_PRESETS['pi5-field'].defaultConfig };
  const okPlan = computePi5StoragePlan(base, 4);
  assert.equal(okPlan.fitsStorage, true);
  assert.equal(okPlan.ramFitWarning, null);

  const ramMismatch = computePi5StoragePlan(
    { ...base, ramTierGb: 4, aiPackId: 'edge-4b-coder-7b' },
    4
  );
  assert.ok(ramMismatch.ramFitWarning && ramMismatch.ramFitWarning.includes('16 GB'));

  const overflow = computePi5StoragePlan(
    { ...base, storageGb: 16, aiPackId: 'edge-4b-coder-7b' },
    4
  );
  assert.equal(overflow.fitsStorage, false);
  assert.ok(overflow.storageWarning !== null);
});

test('config.txt, Hotspot/USB-C Gadget network script, and first-boot script embed Pi 5 hardware and browser access settings', () => {
  const cfg = {
    ...PI5_PRESETS['pi5-nvme-pro'].defaultConfig,
    hostname: 'recon-pi5',
    hotspotSsid: 'ReconAP',
    hotspotPassword: 'field-key-2026',
  };

  const configTxt = generatePi5ConfigTxtSnippet(cfg);
  assert.match(configTxt, /\[pi5\]/);
  assert.match(configTxt, /dtparam=pciex1_gen=3/);
  assert.match(configTxt, /dtoverlay=dwc2,dr_mode=peripheral/);
  assert.match(configTxt, /display_auto_detect=1/);

  const netSh = generatePi5NetworkSetupSh(cfg);
  assert.match(netSh, /HOST_NAME="recon-pi5"/);
  assert.match(netSh, /AP_SSID="ReconAP"/);
  assert.match(netSh, /10\.42\.0\.1/);
  assert.match(netSh, /10\.55\.0\.1/);
  assert.match(netSh, /modprobe g_ether/);
  assert.match(netSh, /platypi-usb-gadget\.conf/);

  const firstBoot = generatePi5FirstBootSh(cfg, { sshUser: 'fieldop', sshPort: 2222 });
  assert.match(firstBoot, /\/var\/lib\/platypi-os-provisioned/);
  assert.match(firstBoot, /useradd .*"fieldop"/);
  assert.match(firstBoot, /010-platypi-os/);
  assert.match(firstBoot, /modules-load=dwc2,g_ether/);
  assert.match(firstBoot, /platypi-pi5-network\.service/);
  assert.match(firstBoot, /avahi-daemon/);
  assert.match(firstBoot, /aircrack-ng/);
  assert.match(firstBoot, /platypi-kali\.list/);
  assert.match(firstBoot, /platypi-parrot\.list/);
  assert.match(firstBoot, /Pin-Priority: 100/);
  assert.match(firstBoot, /systemd\\\.run=/);

  const urls = getPi5BrowserAccessUrls(cfg);
  assert.equal(urls.mdnsUrl, 'http://recon-pi5.local:3000');
  assert.equal(urls.hotspotUrl, 'http://10.42.0.1:3000');
  assert.equal(urls.usbGadgetUrl, 'http://10.55.0.1:3000');
  assert.equal(formatPi5KitFilename(cfg), 'PlatyPi-OS-Pi5-RECON-PI5-NVME.zip');
});

test('custom Pi 5 profile helpers track diffs and upsert/delete cleanly', () => {
  const base = PI5_PRESETS['pi5-field'].defaultConfig;
  const custom = {
    ...base,
    bootMedia: 'nvme' as const,
    enablePcieGen3: true,
    hostname: 'field-nvme',
  };
  assert.equal(countPi5CustomDifferences(custom, base), 3);

  const saved = upsertCustomPi5Profile([], { name: 'NVMe Field Rig', config: custom });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].name, 'NVMe Field Rig');

  const updated = upsertCustomPi5Profile(saved, {
    name: 'nvme field rig',
    config: { ...custom, storageGb: 256 },
  });
  assert.equal(updated.length, 1);
  assert.equal(updated[0].config.storageGb, 256);

  const removed = deleteCustomPi5Profile(updated, updated[0].id);
  assert.equal(removed.length, 0);
});
