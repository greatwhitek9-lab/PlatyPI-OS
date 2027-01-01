import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {
  DEFAULT_WINDOWS_USB_CONFIG,
  formatWindowsUsbImageFilename,
  formatWindowsUsbKitFilename,
  generateWindowsInstallerPs1,
  generateWindowsLiveLauncherBat,
  normalizeWindowsUsbConfig,
  validateWindowsUsbConfig,
} from './windowsUsbImageLogic';
import {
  buildWindowsUsbKitZipSync,
  buildWindowsWritableUsbImageSync,
} from './windowsUsbImageBuilder';
import {
  PI5_BOOTFS_START_LBA,
  PI5_SECTOR_SIZE,
} from './pi5DirectImageBuilder';

test('Windows writable USB config normalization and validation work cleanly', () => {
  const cfg = normalizeWindowsUsbConfig({
    volumeLabel: 'win-platypi!',
    appPort: 3000,
    defaultLaunchMode: 'live-persistent',
  });
  assert.equal(cfg.volumeLabel, 'WIN_PLATYPI');
  assert.equal(formatWindowsUsbImageFilename(), 'PlatyPi-OS-Windows-Writable-USB.img.gz');
  assert.equal(formatWindowsUsbKitFilename(), 'PlatyPi-OS-Windows-USB-Kit.zip');
  assert.equal(validateWindowsUsbConfig(cfg).valid, true);
});

test('buildWindowsWritableUsbImageSync emits a valid writable FAT32 USB .img.gz with BAT and PS1 scripts', () => {
  const built = buildWindowsWritableUsbImageSync({
    config: DEFAULT_WINDOWS_USB_CONFIG,
    versionName: '1.1.0-test',
    workspaceSnapshotJson: JSON.stringify({ companion: 'platygotchi' }),
    captureExports: [{ filename: 'win_cap.json', content: '{"ok":true}' }],
  });

  assert.equal(built.filename, 'PlatyPi-OS-Windows-Writable-USB.img.gz');
  assert.equal(built.gzippedBuffer[0], 0x1f);
  assert.equal(built.gzippedBuffer[1], 0x8b);
  assert.match(built.sha256Manifest, /RUN-PLATYPI-LIVE\.bat/);
  assert.match(built.sha256Manifest, /INSTALL-PLATYPI-WINDOWS\.ps1/);
  assert.match(built.sha256Manifest, /platypi-data\/README\.txt/);

  const raw = zlib.gunzipSync(built.gzippedBuffer);
  assert.equal(raw.length, built.extractSize);
  assert.equal(crypto.createHash('sha256').update(raw).digest('hex'), built.extractSha256);
  assert.equal(raw[0x1fe], 0x55);
  assert.equal(raw[0x1ff], 0xaa);

  const bootOff = PI5_BOOTFS_START_LBA * PI5_SECTOR_SIZE;
  assert.equal(raw.subarray(bootOff + 82, bootOff + 90).toString('ascii'), 'FAT32   ');
});

test('Windows kit ZIP and launchers expose Live View, Temp mode, Install, and Uninstall', () => {
  const kit = buildWindowsUsbKitZipSync({
    config: DEFAULT_WINDOWS_USB_CONFIG,
    versionName: '1.1.0-test',
  });
  assert.equal(kit.zipBuffer[0], 0x50);
  assert.equal(kit.zipBuffer[1], 0x4b);
  assert.ok(kit.fileCount >= 8);

  const bat = generateWindowsLiveLauncherBat(DEFAULT_WINDOWS_USB_CONFIG, '1.1.0');
  assert.match(bat, /EnableDelayedExpansion/);
  assert.match(bat, /--persistent/);
  assert.match(bat, /--temp/);
  assert.match(bat, /--install/);
  assert.match(bat, /--check/);
  assert.match(bat, /\r\n/);
  // Must check both portable-server.mjs and dist\index.html before launching
  assert.match(bat, /platypi_system\\portable-server\.mjs/);
  assert.match(bat, /platypi_system\\dist\\index\.html/);
  // Must NOT open browser before Node binds the port (eliminates ERR_CONNECTION_REFUSED race)
  assert.doesNotMatch(bat, /set "NO_OPEN=1"/);
  assert.doesNotMatch(bat, /start "" "http:\/\/127\.0\.0\.1:/);
  // Must search common Windows Node.js install locations when not in Explorer PATH
  assert.match(bat, /ProgramFiles.*\\nodejs\\node\.exe/);
  assert.match(bat, /ProgramFiles\(x86\).*\\nodejs\\node\.exe/);
  // Must pause on non-zero exit so errors remain readable
  assert.match(bat, /if not "!EXIT_CODE!"=="0"/);
  // Must self-elevate for USB Wi-Fi mode switching (with --no-admin opt-out and loop guard)
  assert.match(bat, /net session >nul 2>&1/);
  assert.match(bat, /Start-Process.*-Verb RunAs/);
  assert.match(bat, /--no-admin/);
  assert.match(bat, /--elevated-attempt/);
  assert.match(bat, /PLATYPI_IS_ADMIN/);
  // Must locate Npcap wlanhelper.exe (incl. WOW64 Sysnative) and export path to portable-server.mjs
  assert.match(bat, /PLATYPI_WLANHELPER_PATH/);
  assert.match(bat, /Sysnative\\Npcap\\wlanhelper\.exe/);
  assert.match(bat, /Get-NetAdapter/);

  // Default live-temp mode must initialize PERSIST=0 even if enablePersistence is true
  const tempBat = generateWindowsLiveLauncherBat(
    { ...DEFAULT_WINDOWS_USB_CONFIG, defaultLaunchMode: 'live-temp', enablePersistence: true },
    '1.1.0'
  );
  assert.match(tempBat, /set "MODE=live-temp"/);
  assert.match(tempBat, /set "PERSIST=0"/);

  const ps1 = generateWindowsInstallerPs1(DEFAULT_WINDOWS_USB_CONFIG, '1.1.0');
  assert.match(ps1, /-Uninstall/);
  assert.match(ps1, /-SkipWinget/);
  assert.match(ps1, /CreateShortcut/);
  assert.match(ps1, /platypi_system\\dist\\index\.html/);
});

test('Windows USB image and kit always include platypi_system/dist/index.html when built from workspace rootDir', () => {
  const builtImg = buildWindowsWritableUsbImageSync({
    config: DEFAULT_WINDOWS_USB_CONFIG,
    versionName: '1.1.0-test',
    rootDir: process.cwd(),
  });
  assert.match(builtImg.sha256Manifest, /platypi_system\/portable-server\.mjs/);
  assert.match(builtImg.sha256Manifest, /platypi_system\/dist\/index\.html/);
  assert.match(builtImg.sha256Manifest, /RUN-PLATYPI-LIVE\.bat/);
  assert.ok(builtImg.filesWritten >= 10);

  const kit = buildWindowsUsbKitZipSync({
    config: DEFAULT_WINDOWS_USB_CONFIG,
    versionName: '1.1.0-test',
    rootDir: process.cwd(),
  });
  assert.ok(kit.fileCount >= 10);
});
