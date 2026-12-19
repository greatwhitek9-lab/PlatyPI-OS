import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildApkParityMetadata,
  buildOfflineOsSetupGuide,
  buildOfflinePi5ProbePayload,
  OFFLINE_SHIMMED_ENDPOINTS,
} from './offlineParityLogic.ts';

test('OFFLINE_SHIMMED_ENDPOINTS covers Pi 5 link, driver, and hardware scan routes', () => {
  assert.ok(OFFLINE_SHIMMED_ENDPOINTS.includes('/api/pi5-os/ssh-probe'));
  assert.ok(OFFLINE_SHIMMED_ENDPOINTS.includes('/api/host-link/info'));
  assert.ok(OFFLINE_SHIMMED_ENDPOINTS.includes('/api/pi5-os/health'));
  assert.ok(OFFLINE_SHIMMED_ENDPOINTS.includes('/api/pi5-os/repos-status'));
  assert.ok(OFFLINE_SHIMMED_ENDPOINTS.includes('/api/drivers/probe'));
  assert.ok(OFFLINE_SHIMMED_ENDPOINTS.includes('/api/drivers/lookup'));
  assert.ok(OFFLINE_SHIMMED_ENDPOINTS.includes('/api/hardware/profiles'));
  assert.ok(OFFLINE_SHIMMED_ENDPOINTS.includes('/api/hardware/scan'));
  assert.ok(OFFLINE_SHIMMED_ENDPOINTS.includes('/api/hardware/auto-setup'));

  // No duplicate entries
  assert.equal(new Set(OFFLINE_SHIMMED_ENDPOINTS).size, OFFLINE_SHIMMED_ENDPOINTS.length);
});

test('buildApkParityMetadata deduplicates asset paths and counts image assets accurately', () => {
  const meta = buildApkParityMetadata({
    versionName: '1.1.4',
    versionCode: 29950114,
    sourceFingerprint: 'abc123def456',
    apkMode: 'offline-local',
    assetPaths: [
      '/assets/www/index.html',
      'assets/www/index.html',
      'assets/www/offline-app.js',
      'assets/www/src/assets/images/logo.jpg',
      'assets/www/pwa-512x512.png',
    ],
  });

  assert.equal(meta.versionName, '1.1.4');
  assert.equal(meta.versionCode, 29950114);
  assert.equal(meta.assetCount, 4);
  assert.equal(meta.imageAssetCount, 2);
  assert.equal(meta.shimmedEndpointCount, OFFLINE_SHIMMED_ENDPOINTS.length);
  assert.equal(meta.offlineReady, true);
});

test('buildOfflinePi5ProbePayload strictly reports offline and not detected (no false positives)', () => {
  const payload = buildOfflinePi5ProbePayload({
    host: '10.42.0.1',
    sshUser: 'platypi',
    sshPort: 22,
    httpPort: 3000,
    transport: 'pi5-hotspot',
    sshCommand: 'ssh platypi@10.42.0.1',
    webUrl: 'http://10.42.0.1:3000',
  });

  assert.equal(payload.online, false);
  assert.equal(payload.sshAvailable, false);
  assert.equal(payload.httpReady, false);
  assert.equal(payload.offline, true);
  assert.equal(payload.latencyMs, null);
  assert.match(payload.statusNote, /not detected/i);
});

test('buildOfflineOsSetupGuide returns clear steps for Android APK, Pi OS, Linux/Kali, and Windows PC', () => {
  for (const target of ['android-apk', 'pi-os', 'linux-kali', 'windows-pc'] as const) {
    const guide = buildOfflineOsSetupGuide(target);
    assert.equal(guide.target, target);
    assert.ok(guide.title.length > 0);
    assert.ok(guide.summary.length > 0);
    assert.ok(guide.steps.length >= 3);
  }
});
