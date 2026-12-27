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
  assert.match(bat, /--persistent/);
  assert.match(bat, /--temp/);
  assert.match(bat, /--install/);
  assert.match(bat, /\r\n/);

  const ps1 = generateWindowsInstallerPs1(DEFAULT_WINDOWS_USB_CONFIG, '1.1.0');
  assert.match(ps1, /-Uninstall/);
  assert.match(ps1, /-SkipWinget/);
  assert.match(ps1, /CreateShortcut/);
});
