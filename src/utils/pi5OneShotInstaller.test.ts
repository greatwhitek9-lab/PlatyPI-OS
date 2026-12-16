import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  buildPi5OneShotInstallCommand,
  buildPi5OneShotQueryString,
  DEFAULT_PI5_ONE_SHOT_CONFIG,
  generatePi5AlongsideOneShotScript,
  generatePi5BootfsBundleInjectSh,
  generatePi5BootfsFirstrunWrapperSh,
  generatePi5BundledRaspiosFlashScript,
  generatePi5FirstBootServiceUnit,
  generatePi5OneShotBootstrapSh,
  normalizePi5OneShotConfig,
  parsePi5OneShotConfigFromQuery,
} from './pi5OneShotInstaller.ts';
import { PAYLOAD_MARKER } from './singleFileInstallerLogic.ts';

test('pi5OneShotInstaller defaults keep Raspberry Pi OS hostname & Wi-Fi intact while enabling desktop integration and Kali/Parrot repos', () => {
  const cfg = normalizePi5OneShotConfig();
  assert.equal(cfg.keepExistingHostname, true);
  assert.equal(cfg.installDesktopShortcut, true);
  assert.equal(cfg.enableAutostartKiosk, false);
  assert.equal(cfg.enableHotspotAndUsbGadget, false);
  assert.equal(cfg.enableKaliToolRepo, true);
  assert.equal(cfg.enableParrotToolRepo, true);
  assert.equal(cfg.kaliParrotToolProfile, 'essential-rf-net');
  assert.equal(cfg.appPort, 3000);
});

test('pi5OneShotInstaller query string serialization and parsing round-trips cleanly', () => {
  const custom = normalizePi5OneShotConfig({
    keepExistingHostname: false,
    hostname: 'Pi5 Field!',
    appPort: 3080,
    installDesktopShortcut: false,
    enableAutostartKiosk: true,
    configureTouchDisplay2: false,
    enableHotspotAndUsbGadget: true,
    hotspotSsid: 'FieldNet',
    hotspotBand: '2.4ghz',
    enablePort80Redirect: false,
    installHardwareTools: false,
    enableKaliToolRepo: false,
    enableParrotToolRepo: false,
    kaliParrotToolProfile: 'full-arsenal',
  });
  const qs = buildPi5OneShotQueryString(custom);
  const parsed = parsePi5OneShotConfigFromQuery(Object.fromEntries(new URLSearchParams(qs)));

  assert.equal(parsed.keepExistingHostname, false);
  assert.equal(parsed.hostname, 'pi5-field');
  assert.equal(parsed.appPort, 3080);
  assert.equal(parsed.installDesktopShortcut, false);
  assert.equal(parsed.enableAutostartKiosk, true);
  assert.equal(parsed.configureTouchDisplay2, false);
  assert.equal(parsed.enableHotspotAndUsbGadget, true);
  assert.equal(parsed.hotspotSsid, 'FieldNet');
  assert.equal(parsed.hotspotBand, '2.4ghz');
  assert.equal(parsed.enablePort80Redirect, false);
  assert.equal(parsed.installHardwareTools, false);
  assert.equal(parsed.enableKaliToolRepo, false);
  assert.equal(parsed.enableParrotToolRepo, false);
  assert.equal(parsed.kaliParrotToolProfile, 'full-arsenal');
});

test('buildPi5OneShotInstallCommand outputs concise one-line curl | bash command', () => {
  const cmd = buildPi5OneShotInstallCommand(
    'https://example.run.app/',
    DEFAULT_PI5_ONE_SHOT_CONFIG
  );
  assert.equal(
    cmd,
    'curl -fsSL "https://example.run.app/api/pi5-os/one-shot-install.sh" | bash'
  );

  const customCmd = buildPi5OneShotInstallCommand('https://example.run.app', {
    ...DEFAULT_PI5_ONE_SHOT_CONFIG,
    enableAutostartKiosk: true,
    enableHotspotAndUsbGadget: true,
    kaliParrotToolProfile: 'full-arsenal',
  });
  assert.match(customCmd, /kiosk=1/);
  assert.match(customCmd, /hotspot=1/);
  assert.match(customCmd, /toolProfile=full-arsenal/);
  assert.match(customCmd, /\| bash$/);
});

test('bootstrapper and full alongside-Pi-OS installer pass bash -n syntax check, stay non-destructive, and configure pinned Kali & Parrot repos', () => {
  const bootstrapSh = generatePi5OneShotBootstrapSh(
    'https://example.run.app/api/pi5-os/one-shot-installer.sh'
  );
  const fullSh = generatePi5AlongsideOneShotScript({
    versionName: '1.2.3-r1',
    config: {
      ...DEFAULT_PI5_ONE_SHOT_CONFIG,
      enableHotspotAndUsbGadget: true,
      enableAutostartKiosk: true,
      enableKaliToolRepo: true,
      enableParrotToolRepo: true,
      kaliParrotToolProfile: 'full-arsenal',
    },
    payloadMarker: PAYLOAD_MARKER,
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'platypi-oneshot-test-'));
  try {
    const bootPath = path.join(tmpDir, 'bootstrap.sh');
    const fullPath = path.join(tmpDir, 'PlatyPi-Pi5-OneShot.sh');
    fs.writeFileSync(bootPath, bootstrapSh, 'utf8');
    fs.writeFileSync(fullPath, fullSh, 'utf8');

    execFileSync('bash', ['-n', bootPath], { stdio: 'pipe' });
    execFileSync('bash', ['-n', fullPath], { stdio: 'pipe' });

    // Bootstrapper downloads to a temp file instead of reading payload from $0 during curl | bash
    assert.match(bootstrapSh, /mktemp \/tmp\/platypi-pi5-oneshot/);
    assert.doesNotMatch(bootstrapSh, /__PLATYPI_PAYLOAD_BEGIN__/);
    assert.doesNotMatch(bootstrapSh, /exec sudo/);

    // Non-destructive safety guarantees: must NOT wipe disks, format partitions, or lock out Pi OS users
    assert.doesNotMatch(fullSh, /\bmkfs\b/);
    assert.doesNotMatch(fullSh, /\bparted\b.*\bmklabel\b/);
    assert.doesNotMatch(fullSh, /\bdd\b.*\bof=\/dev\//);
    assert.doesNotMatch(fullSh, /\bAllowUsers\b/);
    assert.doesNotMatch(fullSh, /systemd\.run=/);

    // Essential runtime installation components & Kali + Parrot pinned repos
    assert.match(fullSh, /\/opt\/platypi/);
    assert.match(fullSh, /platypi\.service/);
    assert.match(fullSh, /platypi-ctl/);
    assert.match(fullSh, /99-platypi-t114\.rules/);
    assert.match(fullSh, /PlatyPi-OS\.desktop/);
    assert.match(fullSh, /platypi-kali\.list/);
    assert.match(fullSh, /https:\/\/http\.kali\.org\/kali kali-rolling/);
    assert.match(fullSh, /platypi-parrot\.list/);
    assert.match(fullSh, /https:\/\/deb\.parrot\.sh\/parrot lory/);
    assert.match(fullSh, /99-platypi-sec-repos/);
    assert.match(fullSh, /Pin-Priority: 100/);
    assert.match(fullSh, /install-kali-tools\)/);
    assert.match(fullSh, /install-parrot-tools\)/);
    assert.match(fullSh, /install-tool\)/);
    assert.match(fullSh, /enable-repos\)/);
    assert.match(fullSh, /--uninstall/);
    assert.match(fullSh, /rm -f \/etc\/apt\/sources\.list\.d\/platypi-kali\.list/);
    assert.match(fullSh, /__PLATYPI_PAYLOAD_BEGIN__/);

    // Help flag executes cleanly on non-root Linux without modifying anything
    const helpOut = execFileSync('bash', [fullPath, '--help'], { encoding: 'utf8' });
    assert.match(helpOut, /--uninstall/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('custom Pi 5 imager, bootfs injector, and firstrun wrapper pass bash -n and embed Kali/Parrot repos without separate bare-metal bake', () => {
  const firstrunSh = generatePi5BootfsFirstrunWrapperSh(DEFAULT_PI5_ONE_SHOT_CONFIG);
  const injectSh = generatePi5BootfsBundleInjectSh();
  const bundledFlashSh = generatePi5BundledRaspiosFlashScript({
    versionName: '1.2.3-r1',
    config: DEFAULT_PI5_ONE_SHOT_CONFIG,
    payloadMarker: PAYLOAD_MARKER,
  });
  const serviceUnit = generatePi5FirstBootServiceUnit();

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'platypi-bundled-flash-test-'));
  try {
    const firstrunPath = path.join(tmpDir, 'platypi-firstrun.sh');
    const injectPath = path.join(tmpDir, 'inject-bootfs.sh');
    const bundledPath = path.join(tmpDir, 'PlatyPi-Pi5-Imager.sh');
    fs.writeFileSync(firstrunPath, firstrunSh, 'utf8');
    fs.writeFileSync(injectPath, injectSh, 'utf8');
    fs.writeFileSync(bundledPath, bundledFlashSh, 'utf8');

    execFileSync('bash', ['-n', firstrunPath], { stdio: 'pipe' });
    execFileSync('bash', ['-n', injectPath], { stdio: 'pipe' });
    execFileSync('bash', ['-n', bundledPath], { stdio: 'pipe' });

    // Preserves Raspberry Pi Imager firstrun.sh so Wi-Fi/user choices aren't lost
    assert.match(firstrunSh, /\/firstrun\.sh/);
    assert.match(firstrunSh, /platypi-firstboot-install\.service/);
    assert.doesNotMatch(firstrunSh, /\bmkfs\b|\bAllowUsers\b/);

    // Service unit waits for local-fs & network-online and runs the one-shot installer
    assert.match(serviceUnit, /After=local-fs\.target network-online\.target/);
    assert.match(serviceUnit, /\/boot\/firmware\/PlatyPi-Pi5-OneShot\.sh/);

    // Custom Pi 5 Imager executes --help cleanly and references official Raspberry Pi OS 64-bit + Kali & Parrot
    assert.match(bundledFlashSh, /downloads\.raspberrypi\.com\/raspios_arm64_latest/);
    assert.match(bundledFlashSh, /platypi-node-linux-arm64\.tar\.xz/);
    assert.match(bundledFlashSh, /platypi-firstboot-install\.service/);
    assert.match(bundledFlashSh, /kali-rolling/);
    assert.match(bundledFlashSh, /deb\.parrot\.sh\/parrot lory/);
    assert.doesNotMatch(bundledFlashSh, /\bmmdebstrap\b/);
    const helpOut = execFileSync('bash', [bundledPath, '--help'], { encoding: 'utf8' });
    assert.match(helpOut, /Custom Raspberry Pi 5 OS Imager/);
    assert.match(helpOut, /--desktop/);
    assert.match(helpOut, /--lite/);
    assert.match(helpOut, /--flash=/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

