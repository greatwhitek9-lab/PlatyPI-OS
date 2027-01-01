import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {
  DEFAULT_LINUX_USB_CONFIG,
  formatLinuxUsbImageFilename,
  formatLinuxUsbKitFilename,
  formatLinuxUsbRunnerFilename,
  generateLinuxInstallerSh,
  generateLinuxLiveViewLauncherSh,
  generateLinuxUsbGrubCfg,
  generateLinuxUsbSyslinuxCfg,
  generateLinuxWriteUsbSh,
  getLinuxBootMenuEntries,
  normalizeLinuxUsbConfig,
  validateLinuxUsbConfig,
} from './linuxUsbImageLogic';
import {
  buildLinuxBootableUsbImageSync,
  buildLinuxUnifiedRunnerSh,
  buildLinuxUsbKitZipSync,
} from './linuxUsbImageBuilder';
import {
  PI5_BOOTFS_SECTORS,
  PI5_BOOTFS_START_LBA,
  PI5_ROOTFS_SECTORS,
  PI5_ROOTFS_START_LBA,
  PI5_SECTOR_SIZE,
} from './pi5DirectImageBuilder';

test('PlatyPi OS writable USB config normalization and filenames are PlatyPi-branded', () => {
  const cfg = normalizeLinuxUsbConfig({
    defaultBootMode: 'live-persistent',
    archTarget: 'amd64',
    volumeLabel: 'my-platypi!',
  });
  assert.equal(cfg.volumeLabel, 'MY_PLATYPI');
  assert.equal(formatLinuxUsbImageFilename(cfg), 'PlatyPi-OS-Writable-USB-amd64.img.gz');
  assert.equal(formatLinuxUsbKitFilename(cfg), 'PlatyPi-OS-Writable-USB-Kit.zip');
  assert.equal(formatLinuxUsbRunnerFilename(cfg), 'PlatyPi-OS-LiveInstall.sh');
  assert.equal(validateLinuxUsbConfig(cfg).valid, true);

  const defaultCfg = normalizeLinuxUsbConfig(DEFAULT_LINUX_USB_CONFIG);
  assert.equal(defaultCfg.volumeLabel, 'PLATYPI_OS');
  assert.equal(
    formatLinuxUsbImageFilename(defaultCfg),
    'PlatyPi-OS-Writable-USB-amd64-arm64.img.gz'
  );
});

test('Launch menu, GRUB2, and Syslinux frame PlatyPi OS as an overlay for Kali and Parrot hosts', () => {
  const entries = getLinuxBootMenuEntries(DEFAULT_LINUX_USB_CONFIG, '1.1.0');
  assert.equal(entries.length, 4);
  assert.ok(entries.some((e) => e.mode === 'live-persistent'));
  assert.ok(entries.some((e) => e.mode === 'live'));
  assert.ok(entries.some((e) => e.mode === 'install'));

  const grub = generateLinuxUsbGrubCfg(DEFAULT_LINUX_USB_CONFIG, '1.1.0');
  assert.match(grub, /NOT a Kali or Parrot OS replacement image/i);
  assert.match(grub, /RUN-PLATYPI-LIVE\.sh/);
  assert.match(grub, /INSTALL-PLATYPI-OS\.sh/);

  const syslinux = generateLinuxUsbSyslinuxCfg(DEFAULT_LINUX_USB_CONFIG, '1.1.0');
  assert.match(syslinux, /PlatyPi OS v1\.1\.0/);
  assert.match(syslinux, /LABEL live-persistent/);
  assert.match(syslinux, /LABEL install-machine/);
});

test('buildLinuxBootableUsbImageSync emits a valid writable DOS MBR + FAT32 .img.gz image', () => {
  const built = buildLinuxBootableUsbImageSync({
    config: DEFAULT_LINUX_USB_CONFIG,
    versionName: '1.1.0-test',
    workspaceSnapshotJson: JSON.stringify({ companion: 'platygotchi', ok: true }),
    captureExports: [{ filename: 'sample.json', content: '{"ssid":"TestAP"}' }],
  });

  assert.equal(built.filename, 'PlatyPi-OS-Writable-USB-amd64-arm64.img.gz');
  assert.equal(built.gzippedBuffer[0], 0x1f);
  assert.equal(built.gzippedBuffer[1], 0x8b);
  assert.ok(built.filesWritten >= 14);
  assert.match(built.sha256Manifest, /RUN-PLATYPI-LIVE\.sh/);
  assert.match(built.sha256Manifest, /INSTALL-PLATYPI-OS\.sh/);
  assert.match(built.sha256Manifest, /platypi-data\/README\.txt/);
  assert.doesNotMatch(built.sha256Manifest, /build-full-hybrid-iso\.sh/);

  const raw = zlib.gunzipSync(built.gzippedBuffer);
  assert.equal(raw.length, built.extractSize);
  assert.equal(crypto.createHash('sha256').update(raw).digest('hex'), built.extractSha256);

  assert.equal(raw[0x1fe], 0x55);
  assert.equal(raw[0x1ff], 0xaa);
  assert.equal(raw[0x1be], 0x80);
  assert.equal(raw[0x1be + 4], 0x0c);
  assert.equal(raw.readUInt32LE(0x1be + 8), PI5_BOOTFS_START_LBA);
  assert.equal(raw.readUInt32LE(0x1be + 12), PI5_BOOTFS_SECTORS);
  assert.equal(raw[0x1ce + 4], 0x83);
  assert.equal(raw.readUInt32LE(0x1ce + 8), PI5_ROOTFS_START_LBA);
  assert.equal(raw.readUInt32LE(0x1ce + 12), PI5_ROOTFS_SECTORS);

  const bootOff = PI5_BOOTFS_START_LBA * PI5_SECTOR_SIZE;
  assert.equal(raw.subarray(bootOff + 82, bootOff + 90).toString('ascii'), 'FAT32   ');
  assert.equal(raw[bootOff + 510], 0x55);
  assert.equal(raw[bootOff + 511], 0xaa);
});

test('Kit ZIP and Live/Install/Writer scripts support Kali & Parrot host overlay workflow', () => {
  const kit = buildLinuxUsbKitZipSync({
    config: DEFAULT_LINUX_USB_CONFIG,
    versionName: '1.1.0-test',
  });
  assert.equal(kit.filename, 'PlatyPi-OS-Writable-USB-Kit.zip');
  assert.equal(kit.zipBuffer[0], 0x50);
  assert.equal(kit.zipBuffer[1], 0x4b);
  assert.ok(kit.fileCount >= 12);

  const liveSh = generateLinuxLiveViewLauncherSh(DEFAULT_LINUX_USB_CONFIG, '1.1.0');
  assert.match(liveSh, /--persistent/);
  assert.match(liveSh, /--ram/);
  assert.match(liveSh, /--check/);
  assert.match(liveSh, /--no-root/);
  assert.match(liveSh, /--elevated-attempt/);
  assert.match(liveSh, /sudo -E/);
  assert.match(liveSh, /PLATYPI_IW_PATH/);
  assert.match(liveSh, /PLATYPI_IS_ADMIN/);
  assert.match(liveSh, /\/usr\/sbin/);
  assert.match(liveSh, /DIST_INDEX="\$USB_ROOT\/platypi_system\/dist\/index\.html"/);
  assert.match(liveSh, /trap cleanup EXIT INT TERM/);
  assert.doesNotMatch(liveSh, /^exec node /m);

  const installSh = generateLinuxInstallerSh(DEFAULT_LINUX_USB_CONFIG, '1.1.0');
  assert.match(installSh, /kali/);
  assert.match(installSh, /parrot/);
  assert.match(installSh, /--skip-apt/);
  assert.match(installSh, /--uninstall/);
  assert.match(installSh, /ExecStart=\$NODE_BIN \$INSTALL_DIR\/portable-server\.mjs/);
  assert.match(installSh, /dist\/index\.html/);

  const writerSh = generateLinuxWriteUsbSh(DEFAULT_LINUX_USB_CONFIG, '1.1.0');
  assert.match(writerSh, /PlatyPi-OS-Writable-USB-amd64-arm64\.img\.gz/);

  const runner = buildLinuxUnifiedRunnerSh({
    config: DEFAULT_LINUX_USB_CONFIG,
    versionName: '1.1.0',
  });
  assert.match(runner.content, /--live-persistent/);
  assert.match(runner.content, /--live/);
  assert.match(runner.content, /--install/);
});

test('generateLinuxLiveViewLauncherSh passes bash -n syntax check', async () => {
  const { execFileSync } = await import('node:child_process');
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const liveSh = generateLinuxLiveViewLauncherSh(DEFAULT_LINUX_USB_CONFIG, '1.1.0');
  const tmpFile = path.join(os.tmpdir(), `platypi-live-linux-${process.pid}.sh`);
  fs.writeFileSync(tmpFile, liveSh, 'utf8');
  try {
    execFileSync('bash', ['-n', tmpFile], { stdio: 'pipe' });
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
});
