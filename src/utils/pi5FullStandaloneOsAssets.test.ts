import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  collectAllHardwareDriverAssets,
  collectAllPi5StandaloneToolPackages,
  generatePi5AiAgentsInstallSh,
  generatePi5AiRouterService,
  generatePi5AllToolsInstallSh,
  generatePi5FullscreenKioskService,
  generatePi5HardwareBlacklistConf,
  generatePi5HardwareModulesLoadConf,
  generatePi5HardwareUdevRules,
  generatePi5OsVerifySh,
  generatePi5StandaloneDriversInstallSh,
  generatePi5StandaloneOsManifestJson,
} from './pi5FullStandaloneOsAssets.ts';
import {
  buildPi5DirectFlashImageSync,
  generateStandalonePi5CmdlineTxt,
  generateZeroPiOsStandaloneBakerSh,
} from './pi5DirectImageBuilder.ts';
import { PI5_PRESETS, generatePi5FirstBootSh } from './pi5ImageBuilderLogic.ts';
import { PLATYPI_TOOL_CATALOG } from './platypiToolsAndA11y.ts';
import { EXTERNAL_ADAPTER_DRIVERS } from './driverManagerEngine.ts';
import {
  PLATYPI_BOOT_EMBLEM_ASSET_RELATIVE_PATH,
  PLATYPI_BOOT_EMBLEM_FILENAME,
  generateLinuxDesktopBootSetupSh,
  generatePlymouthThemeScript,
} from './osBootSplashAssets.ts';

test('collectAllPi5StandaloneToolPackages includes ALL catalog tools, Kali/Parrot/Pi5 pkgs, and Nmap/Wireshark/tshark/libpcap with zero truncation', () => {
  const bundle = collectAllPi5StandaloneToolPackages();
  assert.equal(bundle.totalCatalogTools, PLATYPI_TOOL_CATALOG.length);
  assert.ok(bundle.kaliWrappedTools > 10);

  for (const requiredPkg of [
    'nmap',
    'wireshark',
    'tshark',
    'tcpdump',
    'libpcap0.8',
    'libpcap-dev',
    'cage',
    'labwc',
    'seatd',
    'chromium',
    'plymouth',
  ]) {
    assert.ok(
      bundle.allUniquePackages.includes(requiredPkg),
      `Expected core standalone package ${requiredPkg}`
    );
  }

  for (const tool of PLATYPI_TOOL_CATALOG) {
    for (const pkg of tool.pi5AptPackages) {
      assert.ok(
        bundle.pi5AptPackages.includes(pkg),
        `Missing Pi 5 / Kali package ${pkg} from tool ${tool.id}`
      );
    }
    for (const pkg of tool.parrotAptPackages ?? []) {
      assert.ok(
        bundle.parrotAptPackages.includes(pkg),
        `Missing Parrot package ${pkg} from tool ${tool.id}`
      );
    }
  }
});

test('collectAllHardwareDriverAssets covers all listed external hardware adapters, modules, blacklists, and udev rules', () => {
  const drivers = collectAllHardwareDriverAssets();
  assert.equal(drivers.totalAdapters, EXTERNAL_ADAPTER_DRIVERS.length);
  assert.ok(drivers.packages.length > 0);
  assert.ok(drivers.kernelModules.length > 0);
  assert.ok(drivers.blacklistModules.length > 0);
  assert.ok(drivers.usbIds.length >= EXTERNAL_ADAPTER_DRIVERS.length);

  const blacklistConf = generatePi5HardwareBlacklistConf();
  for (const bl of drivers.blacklistModules) {
    assert.ok(blacklistConf.includes(`blacklist ${bl}`));
  }
  const modulesConf = generatePi5HardwareModulesLoadConf();
  assert.ok(modulesConf.includes('af_packet'));
  assert.ok(modulesConf.includes('btusb'));

  const udev = generatePi5HardwareUdevRules();
  assert.ok(udev.includes('0bda')); // RTL-SDR
  assert.ok(udev.includes('1d50')); // HackRF / Ubertooth
  assert.ok(udev.includes('239a')); // Heltec T114
  assert.ok(udev.includes('303a')); // ESP32-S3
  assert.ok(udev.includes('1546')); // u-blox GPS
});

test('standalone Pi 5 scripts configure non-root dumpcap capture, AI agent stack, Wayland full-screen kiosk, and two-stage boot splash', () => {
  const toolsSh = generatePi5AllToolsInstallSh();
  assert.ok(toolsSh.includes('wireshark-common/install-setuid boolean true'));
  assert.ok(toolsSh.includes('setcap cap_net_raw,cap_net_admin=eip'));
  assert.ok(toolsSh.includes('platypi-kali.list'));
  assert.ok(toolsSh.includes('platypi-parrot.list'));

  const driversSh = generatePi5StandaloneDriversInstallSh();
  assert.ok(driversSh.includes('platypi-hardware-blacklist.conf'));
  assert.ok(driversSh.includes('99-platypi-hardware.rules'));

  const aiSh = generatePi5AiAgentsInstallSh();
  assert.ok(aiSh.includes('/opt/platypi/ai-venv'));
  assert.ok(aiSh.includes('ollama.com/install.sh'));
  assert.ok(aiSh.includes('llama-server'));
  assert.ok(aiSh.includes('platypi-install-models.sh'));

  const aiUnit = generatePi5AiRouterService();
  assert.ok(aiUnit.includes('platypi_router.py'));

  const kioskUnit = generatePi5FullscreenKioskService(3000);
  assert.ok(kioskUnit.includes('WantedBy=graphical.target'));
  assert.ok(kioskUnit.includes('cage -s -- /usr/local/bin/platypi-kiosk.sh'));

  const verifySh = generatePi5OsVerifySh();
  assert.ok(verifySh.includes(PLATYPI_BOOT_EMBLEM_FILENAME));
  assert.ok(verifySh.includes('platypi-kiosk.service'));
  assert.ok(verifySh.includes('dumpcap'));
  assert.ok(verifySh.includes('ollama'));

  const plymouthScript = generatePlymouthThemeScript();
  assert.ok(plymouthScript.includes(PLATYPI_BOOT_EMBLEM_FILENAME));
  assert.ok(plymouthScript.includes('gotchi-bootsplash.png'));

  const bootSetupSh = generateLinuxDesktopBootSetupSh();
  assert.equal(PLATYPI_BOOT_EMBLEM_ASSET_RELATIVE_PATH, 'public/pwa-512x512.png');
  assert.ok(bootSetupSh.includes('/opt/platypi/public/pwa-512x512.png'));
  assert.ok(!bootSetupSh.includes('apple-touch-icon_a9638ae6.png'));
});

test('Pi 5 cmdline, first-boot script, bare-metal baker, and direct-flash image embed all standalone OS files and two-stage boot emblem', () => {
  const cfg = { ...PI5_PRESETS['pi5-field'].defaultConfig, bootMedia: 'nvme' as const };
  const cmdline = generateStandalonePi5CmdlineTxt(cfg, '12345678-02');
  assert.ok(cmdline.includes('quiet splash logo.nologo vt.global_cursor_default=0'));
  assert.ok(cmdline.includes('rootdelay=5'));

  const firstBoot = generatePi5FirstBootSh(cfg);
  assert.ok(firstBoot.includes('platypi-install-all-tools.sh'));
  assert.ok(firstBoot.includes('platypi-install-drivers.sh'));
  assert.ok(firstBoot.includes('platypi-install-ai-agents.sh'));
  assert.ok(firstBoot.includes('platypi-kiosk.service'));
  assert.ok(firstBoot.includes('platypi-ai-router.service'));
  assert.ok(firstBoot.includes('systemctl set-default graphical.target'));

  const baker = generateZeroPiOsStandaloneBakerSh(cfg, '1.1.0');
  assert.ok(baker.includes('IMG_SIZE_MB="${IMG_SIZE_MB:-6144}"'));
  assert.ok(baker.includes('platypi-install-all-tools.sh'));
  assert.ok(baker.includes('platypi-install-drivers.sh'));
  assert.ok(baker.includes('platypi-install-ai-agents.sh'));
  assert.ok(baker.includes('platypi-kiosk.service'));
  assert.ok(baker.includes('systemctl set-default graphical.target'));

  const manifest = JSON.parse(generatePi5StandaloneOsManifestJson(cfg, '1.1.0'));
  assert.equal(manifest.fullscreenKiosk, true);
  assert.equal(manifest.bootSequence.length, 3);
  assert.equal(manifest.tools.catalogCount, PLATYPI_TOOL_CATALOG.length);
  assert.equal(manifest.hardwareDrivers.adapterCount, EXTERNAL_ADAPTER_DRIVERS.length);

  const built = buildPi5DirectFlashImageSync({
    config: cfg,
    versionName: '1.1.0',
    rootDir: path.resolve('.'),
  });
  assert.ok(built.freeClusters > 0, 'FAT32 bootfs must have free clusters remaining');
  const raw = zlib.gunzipSync(built.gzippedBuffer);
  const rawUtf8 = raw.toString('latin1');
  assert.ok(rawUtf8.includes('platypi-install-all-tools.sh'));
  assert.ok(rawUtf8.includes('platypi-install-drivers.sh'));
  assert.ok(rawUtf8.includes('platypi-install-ai-agents.sh'));
  assert.ok(rawUtf8.includes('platypi-kiosk.service'));
  assert.ok(rawUtf8.includes('standalone-os-manifest.json'));
  assert.ok(rawUtf8.includes('SPLASH~1PNG') || rawUtf8.includes('SPLASH  PNG'));
  assert.ok(raw.includes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])));
  assert.ok(rawUtf8.includes(PLATYPI_BOOT_EMBLEM_FILENAME));
});
