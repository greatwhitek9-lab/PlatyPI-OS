import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  buildAllReleaseFiles,
  buildOfflineWebViewAssetsSync,
  computeReleaseSourceFingerprint,
  DEFAULT_ANDROID_OFFLINE_ENTRY_URL,
  ensureFreshReleaseFiles,
  LAUNCH_PLATYPI_AUTO_SH,
  LAUNCH_PLATYPI_WIN_BAT,
  loadOrCreateReleaseSigningIdentity,
  PLATYPI_VENTOY_MASTER_PKG_FILENAME,
} from './releasePipeline.ts';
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
        PLATYPI_VENTOY_MASTER_PKG_FILENAME,
      ];
      for (const name of expectedNames) {
        assert.ok(fs.existsSync(path.join(tmpRoot, 'releases', name)), `missing release artifact ${name}`);
      }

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

      const masterPkgPath = path.join(tmpRoot, 'releases', PLATYPI_VENTOY_MASTER_PKG_FILENAME);
      execFileSync('unzip', ['-t', masterPkgPath], { stdio: 'pipe' });
      const masterListing = execFileSync('unzip', ['-Z1', masterPkgPath], { encoding: 'utf8' })
        .trim()
        .split('\n');
      assert.equal(new Set(masterListing).size, masterListing.length, 'Ventoy Master Pkg must have zero duplicate entries');
      for (const requiredEntry of [
        'PlatyPi.apk',
        'PlatyPi.exe',
        'PlatyPi-macOS.command',
        'PlatyPi-Kali.run',
        'PlatyPi-Parrot.run',
        'PlatyPi-PiOS.run',
        'PlatyPi-Termux.sh',
        'Launch-PlatyPi.sh',
        'Launch-PlatyPi.bat',
        'platypi-vault.sh',
        'ventoy/ventoy.json',
        'downloads/PlatyPi-Pi4-Pi5-SD-Kit.zip',
        'downloads/PlatyPi-Android-APK-Kit.zip',
        'downloads/platypi-rpi-imager.json',
        'downloads/PlatyPi-Firmware-Logo.jpg',
        'downloads/README-DOWNLOADS.txt',
        'images/gotchi-3d/platypi_firmware_logo_1796663874803.jpg',
        'images/icons/pwa-512x512.png',
        'platypi_system/.ventoyignore',
        'platypi_system/release-info.json',
        'SHA256SUMS.txt',
        'START-HERE-VENTOY-MASTER.txt',
      ]) {
        assert.ok(masterListing.includes(requiredEntry), `Ventoy Master Pkg missing ${requiredEntry}`);
      }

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
  });
});

