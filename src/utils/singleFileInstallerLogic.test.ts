import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAndroidFlashLaunchCommand,
  buildSingleFileOsInstaller,
  chunkBase64,
  detectVisitorBaseOs,
  INSTALLER_OS_CATALOG,
  normalizeInstallerOs,
  PAYLOAD_MARKER,
} from './singleFileInstallerLogic.ts';
import { PLATYPI_EXE_MAGIC } from './winPeBuilder.ts';
import { buildZipArchive } from './zipBuilder.ts';

describe('singleFileInstallerLogic', () => {
  it('provides one clean flash-drive launcher & single command per named OS', () => {
    const ids = INSTALLER_OS_CATALOG.map((item) => item.id);
    assert.deepEqual(ids, ['windows', 'macos', 'kali', 'parrot', 'pios', 'android']);
    for (const item of INSTALLER_OS_CATALOG) {
      assert.ok(item.filename.startsWith('PlatyPi'));
      assert.ok(item.flashLaunchCommand.length > 20, `${item.id} needs a 1-line flash launch command`);
      assert.ok(!item.flashLaunchCommand.includes('\n'), `${item.id} launch command must be a single line`);
      assert.ok(item.runHint.length > 10);
    }
    assert.equal(INSTALLER_OS_CATALOG[0].filename, 'PlatyPi.exe');
    assert.equal(INSTALLER_OS_CATALOG[5].filename, 'PlatyPi-Termux.sh');
  });

  it('normalizes OS aliases and detects visitor OS from userAgent/platform', () => {
    assert.equal(normalizeInstallerOs('win'), 'windows');
    assert.equal(normalizeInstallerOs('win11'), 'windows');
    assert.equal(normalizeInstallerOs('mac'), 'macos');
    assert.equal(normalizeInstallerOs('kali'), 'kali');
    assert.equal(normalizeInstallerOs('parrot'), 'parrot');
    assert.equal(normalizeInstallerOs('pi5'), 'pios');
    assert.equal(normalizeInstallerOs('pios'), 'pios');
    assert.equal(normalizeInstallerOs('termux'), 'android');
    assert.equal(normalizeInstallerOs('unknown-os'), null);

    assert.equal(detectVisitorBaseOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'windows');
    assert.equal(detectVisitorBaseOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'), 'macos');
    assert.equal(detectVisitorBaseOs('Mozilla/5.0 (X11; Kali Linux x86_64)'), 'kali');
    assert.equal(detectVisitorBaseOs('Mozilla/5.0 (X11; Parrot Linux x86_64)'), 'parrot');
    assert.equal(detectVisitorBaseOs('Mozilla/5.0 (X11; Linux aarch64)', 'Linux armv8l'), 'pios');
    assert.equal(detectVisitorBaseOs('Mozilla/5.0 (Linux; Android 15; Pixel 9)'), 'android');
  });

  it('builds native PlatyPi.exe for Windows 11 and self-extracting LF executables for macOS/Kali/Parrot/PiOS/Android', () => {
    const sampleZip = buildZipArchive([
      { path: 'platypi_system/portable-server.mjs', content: 'console.log("ok");\n' },
      { path: 'platypi_system/dist/index.html', content: '<!doctype html><title>PlatyPi</title>' },
    ]);

    // Windows 11 builds a genuine PE32+ PlatyPi.exe with binary overlay trailer
    const win = buildSingleFileOsInstaller('windows', sampleZip);
    assert.equal(win.filename, 'PlatyPi.exe');
    assert.equal(win.buffer.subarray(0, 2).toString('ascii'), 'MZ');
    assert.equal(win.buffer.subarray(win.buffer.length - 12).toString('ascii'), PLATYPI_EXE_MAGIC);
    const storedLen = win.buffer.readUInt32LE(win.buffer.length - 16);
    assert.deepEqual(win.buffer.subarray(win.buffer.length - 16 - storedLen, win.buffer.length - 16), sampleZip);

    // Thin USB stub mode (no embedded zip, sits next to platypi_system/, includes HiDPI 256x256 .rsrc icon)
    const usbWin = buildSingleFileOsInstaller('windows');
    assert.equal(usbWin.filename, 'PlatyPi.exe');
    assert.equal(usbWin.buffer.subarray(0, 2).toString('ascii'), 'MZ');
    assert.ok(usbWin.buffer.length < 262144);

    // Unix installers (macOS, Kali, Parrot, Pi OS, Android Termux) use LF endings and valid shebangs
    for (const osId of ['macos', 'kali', 'parrot', 'pios', 'android'] as const) {
      const built = buildSingleFileOsInstaller(osId, sampleZip);
      const text = built.buffer.toString('utf8');
      assert.ok(text.startsWith('#!/usr/bin/env bash\n'));
      assert.ok(!text.includes('\r\n'), `${osId} installer must use clean Unix LF endings`);
      const markerIdx = text.lastIndexOf(PAYLOAD_MARKER);
      assert.ok(markerIdx > 0);
      const decoded = Buffer.from(
        text.slice(markerIdx + PAYLOAD_MARKER.length).replace(/\s+/g, ''),
        'base64'
      );
      assert.deepEqual(decoded, sampleZip);
    }
  });

  it('chunks base64 cleanly to 76-character lines', () => {
    const raw = Buffer.alloc(120, 0x41);
    const lines = chunkBase64(raw, '\n').split('\n');
    assert.ok(lines[0].length === 76);
    assert.equal(Buffer.from(lines.join(''), 'base64').length, 120);
  });

  it('hardens Android Termux installer against pkg "null is unreachable" and passes bash -n', async () => {
    const { execFileSync } = await import('node:child_process');
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');

    const sampleZip = buildZipArchive([
      { path: 'platypi_system/portable-server.mjs', content: 'console.log("ok");\n' },
    ]);

    for (const osId of ['macos', 'kali', 'parrot', 'pios', 'android'] as const) {
      const built = buildSingleFileOsInstaller(osId, sampleZip);
      const tmpFile = path.join(os.tmpdir(), `platypi-syntax-${osId}-${process.pid}.sh`);
      fs.writeFileSync(tmpFile, built.buffer);
      try {
        execFileSync('bash', ['-n', tmpFile], { stdio: 'pipe' });
      } finally {
        fs.rmSync(tmpFile, { force: true });
      }
    }

    const android = buildSingleFileOsInstaller('android', sampleZip).buffer.toString('utf8');
    assert.ok(!android.includes('${p%%-*}'), 'must not strip nodejs-lts to non-existent nodejs binary');
    assert.ok(!android.includes('pkg install'), 'must never call broken Termux pkg wrapper that fails with null is unreachable');
    assert.ok(!android.includes('null is unreachable') || android.includes('# Never invoke'));
    assert.ok(android.includes('install_termux_pkg node nodejs-lts nodejs'));
    assert.ok(android.includes('is_bin_runnable'));
    assert.ok(android.includes('repair_node_shared_libs'));
    assert.ok(android.includes('dist-upgrade'));
    assert.ok(android.includes('libicu libc++ openssl'));
    assert.ok(android.includes('packages-cf.termux.dev/apt/termux-main'));
    assert.ok(android.includes('grimler.se/termux/termux-main'));

    const androidMeta = INSTALLER_OS_CATALOG.find((x) => x.id === 'android')!;
    assert.ok(androidMeta.flashLaunchCommand.includes('PlatyPi-Termux*.sh'));
    assert.ok(androidMeta.flashLaunchCommand.includes('/api/installer/android'));
    assert.ok(androidMeta.flashLaunchCommand.includes("grep -q '^#!'"));
    assert.ok(!androidMeta.flashLaunchCommand.includes('&& bash "$('), 'must guard against empty find before running bash');
    execFileSync('bash', ['-n', '-c', androidMeta.flashLaunchCommand], { stdio: 'pipe' });

    const devAndShared = buildAndroidFlashLaunchCommand('https://ais-dev-example.us-west1.run.app');
    assert.ok(devAndShared.includes('https://ais-dev-example.us-west1.run.app/api/installer/android'));
    assert.ok(devAndShared.includes('/api/installer/android'));
    execFileSync('bash', ['-n', '-c', devAndShared], { stdio: 'pipe' });
  });

  it('keeps Windows 11 flashLaunchCommand safe across PowerShell 5.1, PowerShell 7, CMD, and Win+R', () => {
    const winMeta = INSTALLER_OS_CATALOG.find((x) => x.id === 'windows')!;
    const cmd = winMeta.flashLaunchCommand;
    assert.ok(cmd.startsWith('powershell -NoP -C "') && cmd.endsWith('"'));
    const inner = cmd.slice('powershell -NoP -C "'.length, -1);
    assert.ok(!inner.includes('"'), 'inner PowerShell command must not contain nested double quotes');
    assert.ok(!inner.includes('$'), 'inner PowerShell command must not contain $ that outer PowerShell would expand');
    assert.ok(!inner.includes('%'), 'inner PowerShell command must not contain % that cmd.exe could treat as env var');
    assert.ok(!inner.includes('`'), 'inner PowerShell command must not rely on shell-specific backticks');
    assert.ok(inner.includes('Get-PSDrive -PSProvider FileSystem'));
    assert.ok(inner.includes('Unblock-File -LiteralPath'));
    assert.ok(inner.includes('& (@(Get-Variable f -ValueOnly)[0].FullName)'));
    assert.ok(inner.includes('PlatyPi.exe not found on USB or Downloads'));

    // Also ensure all Unix flashLaunchCommands guard against empty matches before invoking bash
    for (const osId of ['macos', 'kali', 'parrot', 'pios', 'android'] as const) {
      const meta = INSTALLER_OS_CATALOG.find((x) => x.id === osId)!;
      assert.match(meta.flashLaunchCommand, /\[ -n "\$[a-z]" \] && bash "\$[a-z]"/);
    }
  });

  it('embeds OS-native icon wiring across macOS .app, Linux hicolor/.desktop, and Android Termux', () => {
    const sampleZip = buildZipArchive([
      { path: 'platypi_system/portable-server.mjs', content: 'console.log("ok");\n' },
    ]);
    const mac = buildSingleFileOsInstaller('macos', sampleZip).buffer.toString('utf8');
    assert.ok(mac.includes('Contents/Resources/PlatyPi.icns'));
    assert.ok(mac.includes('<key>CFBundleIconFile</key><string>PlatyPi.icns</string>'));

    for (const linuxOs of ['kali', 'parrot', 'pios'] as const) {
      const sh = buildSingleFileOsInstaller(linuxOs, sampleZip).buffer.toString('utf8');
      assert.ok(sh.includes('$HICOLOR_DIR/512x512/apps/platypi.png'));
      assert.ok(sh.includes('$HICOLOR_DIR/192x192/apps/platypi.png'));
      assert.ok(sh.includes('$HICOLOR_DIR/scalable/apps/platypi.svg'));
      assert.ok(sh.includes('StartupWMClass=platypi'));
    }

    const android = buildSingleFileOsInstaller('android', sampleZip).buffer.toString('utf8');
    assert.ok(android.includes('platypi-icon.png'));
    assert.ok(android.includes('.shortcuts/icons/PlatyPi.png'));
  });
});
