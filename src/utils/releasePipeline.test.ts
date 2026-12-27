import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import {
  buildAllReleaseFiles,
  buildOfflineWebViewAssetsSync,
  buildPi5BootfsBundleZipSync,
  buildPi5BundledFlashInstallerSync,
  buildPi5FlagshipKitZipBufferSync,
  buildPi5OneShotInstallerBufferSync,
  computeReleaseSourceFingerprint,
  DEFAULT_ANDROID_OFFLINE_ENTRY_URL,
  ensureFreshReleaseFiles,
  LAUNCH_PLATYPI_AUTO_SH,
  LAUNCH_PLATYPI_WIN_BAT,
  loadOrCreateReleaseSigningIdentity,
  provisionFlashDriveDirectorySync,
  provisionPi5AlongsideBootfsSync,
  provisionPi5BootfsDirectorySync,
} from './releasePipeline.ts';
import { PI5_PRESETS } from './pi5ImageBuilderLogic.ts';
import {
  PLATYPI_RPI_IMAGER_MANIFEST_FILENAME,
  PLATYPI_RPI_SD_KIT_FILENAME,
} from './rpiSdImageBuilder.ts';

describe('releasePipeline', () => {
  it('validates universal Launch-PlatyPi.sh bash syntax and multi-OS host auto-detection', () => {
    const tmpFile = path.join(os.tmpdir(), `platypi-auto-${process.pid}.sh`);
    fs.writeFileSync(tmpFile, LAUNCH_PLATYPI_AUTO_SH, 'utf8');
    try {
      execFileSync('bash', ['-n', tmpFile], { stdio: 'pipe' });
    } finally {
      fs.rmSync(tmpFile, { force: true });
    }
    assert.ok(LAUNCH_PLATYPI_AUTO_SH.includes('PlatyPi-Termux.sh'));
    assert.ok(LAUNCH_PLATYPI_AUTO_SH.includes('PlatyPi-macOS.command'));
    assert.ok(LAUNCH_PLATYPI_AUTO_SH.includes('PlatyPi-Kali.run'));
    assert.ok(LAUNCH_PLATYPI_AUTO_SH.includes('PlatyPi-Parrot.run'));
    assert.ok(LAUNCH_PLATYPI_AUTO_SH.includes('PlatyPi-PiOS.run'));
    assert.ok(LAUNCH_PLATYPI_WIN_BAT.includes('PlatyPi.exe'));
  });

  it('builds a 100% local offline PlatyPi.apk by default and automatically rebuilds + increments versionCode on any src/ change', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'platypi-rel-'));
    try {
      fs.mkdirSync(path.join(tmpRoot, 'public'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'dist'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'src', 'assets', 'images'), { recursive: true });
      fs.writeFileSync(path.join(tmpRoot, 'package.json'), JSON.stringify({ version: '2.4.0' }));
      fs.writeFileSync(path.join(tmpRoot, 'portable-server.mjs'), 'console.log("ok-v1");\n');
      fs.writeFileSync(path.join(tmpRoot, 'src', 'feature.ts'), 'export const BUILD_TAG = "v1";\n');
      fs.writeFileSync(path.join(tmpRoot, 'dist', 'index.html'), '<!doctype html><title>PlatyPi v1</title>');
      const samplePng = fs.existsSync('public/pwa-512x512.png')
        ? fs.readFileSync('public/pwa-512x512.png')
        : Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
      fs.writeFileSync(path.join(tmpRoot, 'public', 'pwa-512x512.png'), samplePng);
      fs.writeFileSync(
        path.join(tmpRoot, 'src', 'assets', 'images', 'platypi_firmware_logo_1796663874803.jpg'),
        Buffer.from('ffd8ffe000104a4649460001', 'hex')
      );

      const id1 = loadOrCreateReleaseSigningIdentity(tmpRoot);
      const id2 = loadOrCreateReleaseSigningIdentity(tmpRoot);
      assert.equal(id1.sha256Fingerprint, id2.sha256Fingerprint);

      const manifest = buildAllReleaseFiles(tmpRoot);
      assert.equal(manifest.packageId, 'app.platypi.companion');
      assert.equal(manifest.apkMode, 'offline-local');
      assert.equal(manifest.apkEntryUrl, DEFAULT_ANDROID_OFFLINE_ENTRY_URL);
      assert.ok(manifest.versionName.startsWith('2.4.0-r'));
      assert.ok(manifest.apkBytes > 5000);
      assert.equal(manifest.sourceFingerprint, computeReleaseSourceFingerprint(tmpRoot));

      // Verify APK boots 100% locally from file:///android_asset/www/index.html?touch=1 with zero remote web link
      const apkPath = path.join(tmpRoot, 'releases', 'PlatyPi.apk');
      const apkEntries = execFileSync('unzip', ['-Z1', apkPath], { encoding: 'utf8' })
        .trim()
        .split('\n');
      assert.equal(new Set(apkEntries).size, apkEntries.length, 'APK ZIP must have zero duplicate entries');
      assert.ok(apkEntries.includes('assets/www/index.html'));
      assert.ok(apkEntries.includes('assets/www/offline-app.js'));
      assert.ok(apkEntries.includes('assets/www/release.json'));

      const apkIndexHtml = execFileSync('unzip', ['-p', apkPath, 'assets/www/index.html'], { encoding: 'utf8' });
      const inlineScriptMatch = apkIndexHtml.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(inlineScriptMatch && inlineScriptMatch[1].length > 50, 'APK index.html must contain offline shim script');
      new vm.Script(inlineScriptMatch[1]);

      const dexBytes = execFileSync('unzip', ['-p', apkPath, 'classes.dex']);
      const dexAscii = dexBytes.toString('latin1');
      assert.ok(
        dexAscii.includes(DEFAULT_ANDROID_OFFLINE_ENTRY_URL),
        'classes.dex must load local embedded file:///android_asset/www/index.html?touch=1'
      );
      assert.ok(
        dexAscii.includes('setAllowFileAccessFromFileURLs'),
        'classes.dex must enable setAllowFileAccessFromFileURLs(true) for local assets'
      );
      assert.ok(
        !dexAscii.includes('https://ais-pre-'),
        'Default PlatyPi.apk must NOT link to a remote hosted web page'
      );

      const expectedNames = [
        'PlatyPi.apk',
        'PlatyPi.exe',
        'PlatyPi-macOS.command',
        'PlatyPi-Kali.run',
        'PlatyPi-Parrot.run',
        'PlatyPi-PiOS.run',
        'PlatyPi-Termux.sh',
        'Launch-PlatyPi.sh',
        'Launch-PlatyPi.bat',
        PLATYPI_RPI_SD_KIT_FILENAME,
        PLATYPI_RPI_IMAGER_MANIFEST_FILENAME,
        'PlatyPi-USB.zip',
      ];
      for (const name of expectedNames) {
        assert.ok(fs.existsSync(path.join(tmpRoot, 'releases', name)), `missing release artifact ${name}`);
      }
      assert.equal(fs.existsSync(path.join(tmpRoot, 'releases', 'PlatyPi-Ventoy-Master-Pkg.zip')), false);

      const usbListing = execFileSync('unzip', ['-Z1', path.join(tmpRoot, 'releases', 'PlatyPi-USB.zip')], {
        encoding: 'utf8',
      });
      assert.ok(usbListing.includes('PlatyPi.apk'));
      assert.ok(usbListing.includes('PlatyPi.exe'));
      assert.ok(usbListing.includes('Launch-PlatyPi.sh'));
      assert.ok(usbListing.includes('Launch-PlatyPi.bat'));
      assert.ok(usbListing.includes('Download-AI-Models.bat'));
      assert.ok(usbListing.includes('Download-AI-Models.sh'));
      assert.ok(usbListing.includes('Download-AI-Models-macOS.command'));
      assert.ok(usbListing.includes('platypi_system/models/README-AI-MODELS.txt'));
      assert.ok(usbListing.includes('platypi_system/models/models-manifest.json'));
      assert.ok(usbListing.includes('platypi_system/release-info.json'));
      assert.equal(usbListing.includes('.ventoyignore'), false);

      const dlAiScript = execFileSync(
        'unzip',
        ['-p', path.join(tmpRoot, 'releases', 'PlatyPi-USB.zip'), 'Download-AI-Models.sh'],
        { encoding: 'utf8' }
      );
      const tmpAiSh = path.join(tmpRoot, 'dl-ai.sh');
      fs.writeFileSync(tmpAiSh, dlAiScript, 'utf8');
      execFileSync('bash', ['-n', tmpAiSh], { stdio: 'pipe' });

      const rpiListing = execFileSync(
        'unzip',
        ['-Z1', path.join(tmpRoot, 'releases', PLATYPI_RPI_SD_KIT_FILENAME)],
        { encoding: 'utf8' }
      );
      assert.ok(rpiListing.includes('build-platypi-rpi-image.sh'));
      assert.ok(rpiListing.includes('platypi_system/release-info.json'));
      assert.ok(rpiListing.includes('platypi_system/models/README-AI-MODELS.txt'));
      assert.ok(rpiListing.includes('platypi_system/models/models-manifest.json'));
      assert.ok(rpiListing.includes('platypi_system/PlatyPi.apk'));

      // Unchanged sources return cached manifest cleanly
      const cached = ensureFreshReleaseFiles(tmpRoot);
      assert.equal(cached.sourceFingerprint, manifest.sourceFingerprint);
      assert.equal(cached.apkSha256, manifest.apkSha256);
      assert.equal(cached.versionCode, manifest.versionCode);

      // Any src/ code fix (even within the same minute!) immediately rebuilds PlatyPi.apk & ALL OS images
      // with a strictly incremented versionCode and the exact same signing identity for clean upgrades.
      fs.writeFileSync(path.join(tmpRoot, 'src', 'feature.ts'), 'export const BUILD_TAG = "v2-fix";\n');
      const rebuilt = ensureFreshReleaseFiles(tmpRoot);
      assert.notEqual(rebuilt.sourceFingerprint, manifest.sourceFingerprint);
      assert.ok(
        rebuilt.versionCode > manifest.versionCode,
        'versionCode must strictly increment on every fix/addition'
      );
      assert.equal(
        rebuilt.signingFingerprint,
        manifest.signingFingerprint,
        'signing identity must stay persistent so Android upgrades cleanly over previous installs'
      );
      const rpiReleaseInfo = JSON.parse(
        execFileSync(
          'unzip',
          ['-p', path.join(tmpRoot, 'releases', PLATYPI_RPI_SD_KIT_FILENAME), 'platypi_system/release-info.json'],
          { encoding: 'utf8' }
        )
      ) as { sourceFingerprint: string; apkMode: string };
      assert.equal(rpiReleaseInfo.sourceFingerprint, rebuilt.sourceFingerprint);
      assert.equal(rpiReleaseInfo.apkMode, 'offline-local');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('compiles the full PlatyPi React app into a self-contained classic IIFE bundle with local relative asset paths and compiled CSS', () => {
    const repoRoot = process.cwd();
    const offlineAssets = buildOfflineWebViewAssetsSync(repoRoot);
    const byPath = new Map(offlineAssets.map((a) => [a.path, a.content]));

    const indexHtml = String(byPath.get('assets/www/index.html') ?? '');
    assert.ok(indexHtml.includes('<script src="./offline-app.js"></script>'));
    assert.ok(!indexHtml.includes('type="module"'), 'Offline APK HTML must NOT use ES modules over file://');
    const embeddedCssPaths = Array.from(byPath.keys()).filter((p) => p.startsWith('assets/www/styles/') && p.endsWith('.css'));
    assert.ok(embeddedCssPaths.length > 0, 'Offline APK must embed compiled Tailwind CSS in assets/www/styles/');
    assert.ok(indexHtml.includes('<link rel="stylesheet" href="./styles/'), 'Offline APK index.html must link embedded stylesheet');

    const bundleBuf = byPath.get('assets/www/offline-app.js');
    assert.ok(bundleBuf, 'assets/www/offline-app.js must be generated');
    const bundleText = typeof bundleBuf === 'string' ? bundleBuf : bundleBuf.toString('utf8');
    assert.ok(bundleText.length > 100_000, `Expected full React bundle > 100KB, got ${bundleText.length} bytes`);
    assert.ok(
      !bundleText.includes('"/src/assets/'),
      'Offline IIFE bundle must rewrite root-relative "/src/assets/" paths to "./src/assets/"'
    );
    assert.ok(
      bundleText.includes('./src/assets/images/platypi_firmware_logo_1796663874803.jpg'),
      'Offline bundle must reference relative local firmware crest logo'
    );
    assert.ok(
      byPath.has('assets/www/src/assets/images/platypi_firmware_logo_1796663874803.jpg'),
      'Firmware crest logo must be embedded inside assets/www/src/assets/images/'
    );
    assert.ok(
      byPath.has('assets/www/src/assets/images/platygotchi_base_3d_1796415892530.jpg'),
      'Gotchi 3D artwork must be embedded inside assets/www/src/assets/images/'
    );

    // Offline shim must return complete schemas (especially tools: [] and distroId for /api/osint/env)
    assert.ok(
      indexHtml.includes("distroId: 'kali'") && indexHtml.includes('tools: []'),
      'Offline shim /api/osint/env must include tools: [] and valid distroId so OSINT & Defense never crashes'
    );
    assert.ok(
      indexHtml.includes("wigleSource: 'none'") && indexHtml.includes("wardriftSource: 'none'"),
      'Offline shim /api/wardrive/status must include full WardriveStatusResponse fields'
    );
    assert.ok(
      indexHtml.includes('wiresharkInstalled: false') && indexHtml.includes('findings: []'),
      'Offline shim must include schema-complete responses for Wireshark status and Wi-Fi adapter findings'
    );
    assert.ok(
      indexHtml.includes('/api/tools/catalog') &&
        indexHtml.includes('"binariesDetected":0') &&
        indexHtml.includes('"toolStatus":{'),
      'Offline shim must handle /api/tools/catalog with valid summary.binariesDetected and toolStatus'
    );
    assert.ok(
      indexHtml.includes('data-platypi-boot-shell="1"') && indexHtml.includes('Loading Offline Companion...'),
      'Offline APK index.html must render an immediate visible boot shell instead of an empty root'
    );
    assert.ok(
      indexHtml.includes('__platypi_ls_probe__') &&
        indexHtml.includes('showBootFailurePanel') &&
        indexHtml.includes('__PLATYPI_REACT_MOUNTED__') &&
        indexHtml.includes('beginFileSave') &&
        indexHtml.includes('appendFileChunk') &&
        indexHtml.includes('finishFileSave'),
      'Offline shim must guard localStorage access and surface fatal boot errors instead of a silent black screen'
    );
  });

  it('provisions a complete ready-to-go flash drive directory directly with verifiers and live snapshot', () => {
    const repoRoot = process.cwd();
    const tmpUsbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'platypi-test-usb-'));
    try {
      const mockSnapshot = JSON.stringify({
        version: '3.0',
        exportedAt: new Date().toISOString(),
        activeCompanion: 'platygotchi',
        companionXp: { platygotchi: 100 },
        captures: [{ id: 'cap-1', title: 'Test Wi-Fi beacon' }],
      });

      const res = provisionFlashDriveDirectorySync({
        rootDir: repoRoot,
        targetDir: tmpUsbDir,
        includePiSdKit: true,
        includeAndroidKit: true,
        includeOfflineApk: true,
        includeWiresharkDrivers: true,
        workspaceSnapshotJson: mockSnapshot,
        captureExports: [
          { filename: 'deauth_sample.pcapng', content: 'PCAP_TEST_DATA_FRAME' },
        ],
      });

      assert.ok(res.filesWritten >= 15, `Expected >=15 files written, got ${res.filesWritten}`);
      assert.ok(res.totalBytes > 10_000, `Expected >10KB written, got ${res.totalBytes}`);
      assert.ok(res.verifiedChecksums > 0, `Expected verified checksums > 0, got ${res.verifiedChecksums}`);
      assert.deepEqual(res.checksumMismatches, [], 'Expected zero checksum mismatches');
      assert.equal(res.snapshotWritten, true, 'Expected workspace snapshot to be written');
      assert.equal(res.capturesWritten, 1, 'Expected 1 capture file written');

      // Check root launchers
      assert.ok(fs.existsSync(path.join(tmpUsbDir, 'PlatyPi.exe')));
      assert.ok(fs.existsSync(path.join(tmpUsbDir, 'Launch-PlatyPi.sh')));
      assert.ok(fs.existsSync(path.join(tmpUsbDir, 'Launch-PlatyPi.bat')));
      assert.ok(fs.existsSync(path.join(tmpUsbDir, 'PlatyPi.apk')));
      assert.ok(fs.existsSync(path.join(tmpUsbDir, 'platypi_usb_snapshot.json')));

      // Check verification helpers and confirm zero legacy Ventoy files
      assert.ok(fs.existsSync(path.join(tmpUsbDir, 'VERIFY-FLASH-DRIVE.bat')));
      assert.ok(fs.existsSync(path.join(tmpUsbDir, 'verify-flash-drive.sh')));
      assert.ok(fs.existsSync(path.join(tmpUsbDir, 'START-HERE-PLATYPI.txt')));
      assert.equal(fs.existsSync(path.join(tmpUsbDir, 'ventoy')), false);
      assert.equal(fs.existsSync(path.join(tmpUsbDir, 'platypi_system', '.ventoyignore')), false);
      assert.ok(fs.existsSync(path.join(tmpUsbDir, 'captures', 'deauth_sample.pcapng')));
      assert.ok(fs.existsSync(path.join(tmpUsbDir, '.platypi-flash-receipt.json')));

      // Check Wireshark helpers
      assert.ok(fs.existsSync(path.join(tmpUsbDir, 'wireshark', 'install_wireshark_npcap_win.bat')));
      assert.ok(fs.existsSync(path.join(tmpUsbDir, 'wireshark', 'install_wireshark_pi5.sh')));

      // Validate POSIX executable bit on shell scripts if not Windows
      if (process.platform !== 'win32') {
        const statSh = fs.statSync(path.join(tmpUsbDir, 'Launch-PlatyPi.sh'));
        assert.ok((statSh.mode & 0o111) !== 0, 'Launch-PlatyPi.sh must have executable bit set');
        const statVerify = fs.statSync(path.join(tmpUsbDir, 'verify-flash-drive.sh'));
        assert.ok((statVerify.mode & 0o111) !== 0, 'verify-flash-drive.sh must have executable bit set');
      }

      // Receipt validation
      const receipt = JSON.parse(
        fs.readFileSync(path.join(tmpUsbDir, '.platypi-flash-receipt.json'), 'utf8')
      );
      assert.equal(receipt.schema, 'platypi.flash-drive-receipt.v1');
      assert.equal(receipt.snapshotWritten, true);
      assert.equal(receipt.capturesWritten, 1);
    } finally {
      fs.rmSync(tmpUsbDir, { recursive: true, force: true });
    }
  });

  it('merges Quick Flash and Bare-Metal OS assets in Kit ZIP and converts a standard-flashed Pi 5 bootfs directory idempotently', () => {
    const repoRoot = process.cwd();
    const config = { ...PI5_PRESETS['pi5-field'].defaultConfig, hostname: 'field-pi5' };
    const kit = buildPi5FlagshipKitZipBufferSync({
      rootDir: repoRoot,
      config,
      sshConfig: { sshUser: 'fieldop', sshPort: 2222 },
    });

    const tmpZipDir = fs.mkdtempSync(path.join(os.tmpdir(), 'platypi-pi5-kit-'));
    const tmpBootfs = fs.mkdtempSync(path.join(os.tmpdir(), 'platypi-bootfs-'));
    try {
      const zipPath = path.join(tmpZipDir, kit.filename);
      fs.writeFileSync(zipPath, kit.buffer);
      const listing = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' }).split('\n');
      for (const expected of [
        'build-platypi-standalone-os.sh',
        '.github/workflows/build-platypi-standalone-os.yml',
        'firstrun.sh',
        'platypi-firstrun.sh',
        'platypi_os/50-platypi-os.conf',
        'platypi_os/platypi-ctl',
        'platypi_os/platypi-resize-rootfs.sh',
        'platypi_os/platypi-firewall-port80.sh',
        'platypi_os/platypi-kiosk.sh',
        'platypi_os/client-ssh-config.txt',
      ]) {
        assert.ok(listing.includes(expected), `Merged Pi 5 kit missing ${expected}`);
      }

      // Simulate a standard Raspberry Pi OS / Debian bootfs drive before conversion
      const origCfg = 'arm_64bit=1\ndtoverlay=vc4-kms-v3d-pi5\n';
      const origCmd = 'console=serial0,115200 root=PARTUUID=12345678-02 rootfstype=ext4 rootwait quiet splash\n';
      fs.writeFileSync(path.join(tmpBootfs, 'config.txt'), origCfg, 'utf8');
      fs.writeFileSync(path.join(tmpBootfs, 'cmdline.txt'), origCmd, 'utf8');

      const res1 = provisionPi5BootfsDirectorySync({
        rootDir: repoRoot,
        targetDir: tmpBootfs,
        config,
        sshConfig: { sshUser: 'fieldop', sshPort: 2222 },
      });
      assert.deepEqual(res1.checksumMismatches, []);
      assert.equal(fs.readFileSync(path.join(tmpBootfs, 'config.txt.platypi-bak'), 'utf8'), origCfg);
      assert.equal(fs.readFileSync(path.join(tmpBootfs, 'cmdline.txt.platypi-bak'), 'utf8'), origCmd);

      const convertedCfg = fs.readFileSync(path.join(tmpBootfs, 'config.txt'), 'utf8');
      assert.match(convertedCfg, /PlatyPi OS Flagship — Raspberry Pi 5 Hardware Profile/);
      assert.match(convertedCfg, /dtoverlay=dwc2,dr_mode=peripheral/);

      const convertedCmd = fs.readFileSync(path.join(tmpBootfs, 'cmdline.txt'), 'utf8');
      assert.match(convertedCmd, /modules-load=dwc2,g_ether/);
      assert.match(convertedCmd, /systemd\.run=\/boot\/firmware\/platypi-firstrun\.sh/);
      assert.ok(fs.existsSync(path.join(tmpBootfs, 'platypi_os', '50-platypi-os.conf')));

      // Running converter a second time must be idempotent without duplicating snippets
      provisionPi5BootfsDirectorySync({
        rootDir: repoRoot,
        targetDir: tmpBootfs,
        config,
        sshConfig: { sshUser: 'fieldop', sshPort: 2222 },
      });
      const cfgMatches = fs
        .readFileSync(path.join(tmpBootfs, 'config.txt'), 'utf8')
        .match(/PlatyPi OS Flagship — Raspberry Pi 5 Hardware Profile/g);
      assert.equal(cfgMatches?.length, 1, 'config.txt snippet must not be appended twice');
    } finally {
      fs.rmSync(tmpZipDir, { recursive: true, force: true });
      fs.rmSync(tmpBootfs, { recursive: true, force: true });
    }
  });

  it('builds self-contained PlatyPi-Pi5-OneShot.sh installer carrying full runtime, udev rules, snapshot, and captures', () => {
    const repoRoot = process.cwd();
    const built = buildPi5OneShotInstallerBufferSync({
      rootDir: repoRoot,
      config: {
        enableHotspotAndUsbGadget: true,
        includeWorkspaceSnapshot: true,
        includeCapturesFolder: true,
      },
      workspaceSnapshotJson: JSON.stringify({ version: '3.0', activeCompanion: 'platygotchi' }),
      captureExports: [{ filename: 'field_scan.json', content: '{"ok":true}' }],
    });

    assert.equal(built.filename, 'PlatyPi-Pi5-OneShot.sh');
    const text = built.buffer.toString('utf8');
    const markerIdx = text.indexOf('__PLATYPI_PAYLOAD_BEGIN__\n');
    assert.ok(markerIdx > 0, 'Payload marker must be present in one-shot installer');

    const scriptOnly = text.slice(0, markerIdx);
    const payloadZipBuf = Buffer.from(
      text.slice(markerIdx + '__PLATYPI_PAYLOAD_BEGIN__\n'.length).replace(/\s+/g, ''),
      'base64'
    );

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'platypi-oneshot-pkg-'));
    try {
      const shPath = path.join(tmpDir, built.filename);
      const zipPath = path.join(tmpDir, 'payload.zip');
      fs.writeFileSync(shPath, scriptOnly, 'utf8');
      fs.writeFileSync(zipPath, payloadZipBuf);
      execFileSync('bash', ['-n', shPath], { stdio: 'pipe' });

      const listing = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' }).split('\n');
      assert.ok(listing.includes('platypi_system/portable-server.mjs'));
      assert.ok(listing.includes('platypi_system/dist/index.html'));
      assert.ok(listing.includes('platypi_system/platypi_usb_snapshot.json'));
      assert.ok(listing.includes('platypi_system/captures/field_scan.json'));
      assert.ok(listing.includes('platypi_os/99-platypi-t114.rules'));
      assert.ok(listing.includes('platypi_os/platypi-pi5-network.sh'));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('builds Custom Pi 5 OS Imager (PlatyPi-Pi5-Imager.sh) with Kali & Parrot repos, bootfs bundle zip, and provisions bootfs non-destructively', () => {
    const repoRoot = process.cwd();
    const bundledFlash = buildPi5BundledFlashInstallerSync({ rootDir: repoRoot });
    assert.equal(bundledFlash.filename, 'PlatyPi-Pi5-Imager.sh');
    const flashText = bundledFlash.buffer.toString('utf8');
    const markerIdx = flashText.indexOf('__PLATYPI_PAYLOAD_BEGIN__\n');
    assert.ok(markerIdx > 0, 'Custom Pi 5 Imager must carry embedded payload marker');
    assert.match(flashText, /platypi-kali\.list/);
    assert.match(flashText, /platypi-parrot\.list/);
    assert.match(flashText, /Pin-Priority: 100/);

    const bootfsZip = buildPi5BootfsBundleZipSync({ rootDir: repoRoot });
    assert.equal(bootfsZip.filename, 'PlatyPi-PiOS-Bootfs-Bundle.zip');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'platypi-bundled-bootfs-'));
    const mockBootfs = path.join(tmpDir, 'bootfs');
    fs.mkdirSync(mockBootfs, { recursive: true });
    try {
      const shPath = path.join(tmpDir, bundledFlash.filename);
      fs.writeFileSync(shPath, flashText.slice(0, markerIdx), 'utf8');
      execFileSync('bash', ['-n', shPath], { stdio: 'pipe' });

      const payloadZip = path.join(tmpDir, 'flash-payload.zip');
      fs.writeFileSync(
        payloadZip,
        Buffer.from(
          flashText.slice(markerIdx + '__PLATYPI_PAYLOAD_BEGIN__\n'.length).replace(/\s+/g, ''),
          'base64'
        )
      );
      const payloadListing = execFileSync('unzip', ['-Z1', payloadZip], { encoding: 'utf8' }).split('\n');
      assert.ok(payloadListing.includes('platypi_system/portable-server.mjs'));
      assert.ok(payloadListing.includes('platypi_system/dist/index.html'));

      const bootfsZipPath = path.join(tmpDir, bootfsZip.filename);
      fs.writeFileSync(bootfsZipPath, bootfsZip.buffer);
      const zipListing = execFileSync('unzip', ['-Z1', bootfsZipPath], { encoding: 'utf8' }).split('\n');
      for (const expected of [
        'PlatyPi-Pi5-OneShot.sh',
        'platypi-firstrun.sh',
        'inject-bootfs.sh',
        'inject-bootfs.ps1',
        'README-FIRSTBOOT.txt',
      ]) {
        assert.ok(zipListing.includes(expected), `Bootfs bundle zip missing ${expected}`);
      }

      // Mock freshly flashed Raspberry Pi OS bootfs with Imager's firstrun.sh untouched
      const origCfg = 'arm_64bit=1\ndtoverlay=vc4-kms-v3d-pi5\n';
      const origCmd = 'console=serial0,115200 root=PARTUUID=abcdef01-02 rootfstype=ext4 rootwait quiet splash\n';
      fs.writeFileSync(path.join(mockBootfs, 'config.txt'), origCfg, 'utf8');
      fs.writeFileSync(path.join(mockBootfs, 'cmdline.txt'), origCmd, 'utf8');
      fs.writeFileSync(path.join(mockBootfs, 'firstrun.sh'), '#!/bin/bash\necho imager\n', 'utf8');

      const receipt = provisionPi5AlongsideBootfsSync({
        rootDir: repoRoot,
        targetDir: mockBootfs,
        config: { configureTouchDisplay2: true },
      });
      assert.deepEqual(receipt.checksumMismatches, []);
      assert.ok(fs.existsSync(path.join(mockBootfs, 'PlatyPi-Pi5-OneShot.sh')));
      assert.ok(fs.existsSync(path.join(mockBootfs, 'platypi-firstrun.sh')));
      assert.equal(
        fs.readFileSync(path.join(mockBootfs, 'firstrun.sh'), 'utf8'),
        '#!/bin/bash\necho imager\n',
        'Existing Pi Imager firstrun.sh must stay untouched'
      );
      assert.match(fs.readFileSync(path.join(mockBootfs, 'config.txt'), 'utf8'), /display_auto_detect=1/);
      const armedCmd = fs.readFileSync(path.join(mockBootfs, 'cmdline.txt'), 'utf8');
      assert.match(armedCmd, /systemd\.run=\/boot\/firmware\/platypi-firstrun\.sh/);
      assert.doesNotMatch(armedCmd, /AllowUsers/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('includes bundled PDF manual and updated live host/download handlers in offline APK WebView assets', () => {
    const repoRoot = process.cwd();
    const assets = buildOfflineWebViewAssetsSync(repoRoot, {
      versionName: '1.1.0-test',
      versionCode: 99,
      sourceFingerprint: 'test-fp',
    });
    const paths = assets.map((a) => a.path);
    assert.ok(paths.includes('assets/www/PlatyPi-OS-1.1-User-Manual.pdf'));
    const htmlEntry = assets.find((a) => a.path === 'assets/www/index.html');
    assert.ok(htmlEntry);
    const htmlStr = String(htmlEntry.content);
    assert.match(htmlStr, /\/api\/manual\/pdf/);
    assert.match(htmlStr, /\/api\/bug-bounty\/live-check/);
    assert.match(htmlStr, /\/api\/host-link\/info/);
    assert.match(htmlStr, /\/api\/electron-installer-kit/);
  });
});

