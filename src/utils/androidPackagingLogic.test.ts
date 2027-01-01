import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANDROID_APK_README_TXT,
  BUILD_APK_BAT,
  BUILD_APK_SH,
  buildBubblewrapTwaManifest,
  buildCapacitorConfigJson,
  buildCapacitorPackageJson,
  DEFAULT_ANDROID_APP_ID,
  DEFAULT_ANDROID_SHARED_URL,
  GITHUB_ACTIONS_BUILD_APK_YML,
  normalizeAndroidServerUrl,
  sanitizeAndroidPackageId,
  TERMUX_ANDROID_START_SH,
} from './androidPackagingLogic.ts';

describe('androidPackagingLogic', () => {
  it('validates and normalizes http/https Android backend URLs while blocking unsafe schemes', () => {
    assert.equal(
      normalizeAndroidServerUrl('https://ais-pre-example.us-west1.run.app/guide?tab=1'),
      'https://ais-pre-example.us-west1.run.app'
    );
    assert.equal(normalizeAndroidServerUrl('http://192.168.1.44:3000/'), 'http://192.168.1.44:3000');
    assert.equal(normalizeAndroidServerUrl('javascript:alert(1)'), '');
    assert.equal(normalizeAndroidServerUrl('file:///etc/passwd'), '');
    assert.equal(normalizeAndroidServerUrl('not-a-url'), '');
  });

  it('sanitizes Android package IDs safely with sensible fallback', () => {
    assert.equal(sanitizeAndroidPackageId('App.PlatyPi.Mobile'), 'app.platypi.mobile');
    assert.equal(sanitizeAndroidPackageId('invalid space id!'), DEFAULT_ANDROID_APP_ID);
    assert.equal(sanitizeAndroidPackageId('singleword'), DEFAULT_ANDROID_APP_ID);
  });

  it('builds valid Capacitor configs across hosted, termux-local, and offline-static modes', () => {
    const hosted = JSON.parse(
      buildCapacitorConfigJson({
        mode: 'hosted',
        serverUrl: 'https://platypi.example.com/cockpit',
      })
    );
    assert.equal(hosted.appId, DEFAULT_ANDROID_APP_ID);
    assert.equal(hosted.webDir, 'www');
    assert.equal(hosted.server.url, 'https://platypi.example.com');
    assert.equal(hosted.server.cleartext, false);

    const termux = JSON.parse(buildCapacitorConfigJson({ mode: 'termux-local' }));
    assert.equal(termux.server.url, 'http://127.0.0.1:3000');
    assert.equal(termux.server.cleartext, true);
    assert.equal(termux.android.allowMixedContent, true);

    const offline = JSON.parse(buildCapacitorConfigJson({ mode: 'offline-static' }));
    assert.equal(offline.server, undefined);
    assert.equal(offline.webDir, 'www');
  });

  it('generates valid Bubblewrap TWA manifest, Capacitor package.json, and Gradle APK scripts', () => {
    const twa = JSON.parse(
      buildBubblewrapTwaManifest({ mode: 'hosted', serverUrl: DEFAULT_ANDROID_SHARED_URL })
    );
    assert.equal(twa.packageId, DEFAULT_ANDROID_APP_ID);
    assert.equal(twa.display, 'standalone');
    assert.match(twa.iconUrl, /pwa-512x512\.png$/);

    const pkg = JSON.parse(buildCapacitorPackageJson());
    assert.equal(pkg.scripts['apk:debug'], 'cd android && ./gradlew assembleDebug');
    assert.ok(pkg.dependencies['@capacitor/android']);

    assert.match(BUILD_APK_SH, /gradlew assembleDebug/);
    assert.match(BUILD_APK_SH, /ic_launcher_foreground\.png/);
    assert.match(BUILD_APK_SH, /READ_EXTERNAL_STORAGE/);
    assert.match(BUILD_APK_SH, /WRITE_EXTERNAL_STORAGE/);
    assert.match(BUILD_APK_SH, /2118/);
    assert.match(BUILD_APK_SH, /9047/);
    assert.match(BUILD_APK_BAT, /gradlew\.bat assembleDebug/);
    assert.match(BUILD_APK_BAT, /ic_launcher_round\.png/);
    assert.match(BUILD_APK_BAT, /READ_EXTERNAL_STORAGE/);
    assert.match(BUILD_APK_BAT, /WRITE_EXTERNAL_STORAGE/);
    assert.match(BUILD_APK_BAT, /2118/);
    assert.match(BUILD_APK_BAT, /9047/);
    assert.match(GITHUB_ACTIONS_BUILD_APK_YML, /upload-artifact@v4/);
    assert.match(GITHUB_ACTIONS_BUILD_APK_YML, /app-debug\.apk/);
    assert.match(GITHUB_ACTIONS_BUILD_APK_YML, /ic_launcher\.png/);
    assert.match(GITHUB_ACTIONS_BUILD_APK_YML, /READ_EXTERNAL_STORAGE/);
    assert.match(GITHUB_ACTIONS_BUILD_APK_YML, /WRITE_EXTERNAL_STORAGE/);
    assert.match(GITHUB_ACTIONS_BUILD_APK_YML, /2118/);
    assert.match(GITHUB_ACTIONS_BUILD_APK_YML, /9047/);
    assert.match(TERMUX_ANDROID_START_SH, /portable-server\.mjs/);
    assert.match(TERMUX_ANDROID_START_SH, /PLATYPI_IW_PATH/);
    assert.match(TERMUX_ANDROID_START_SH, /PLATYPI_IS_ADMIN/);
    assert.match(TERMUX_ANDROID_START_SH, /install_termux_pkg node nodejs-lts nodejs/);
    assert.ok(TERMUX_ANDROID_START_SH.includes('is_bin_runnable'));
    assert.ok(TERMUX_ANDROID_START_SH.includes('repair_node_shared_libs'));
    assert.ok(TERMUX_ANDROID_START_SH.includes('dist-upgrade'));
    assert.ok(!TERMUX_ANDROID_START_SH.includes('pkg install'));
    assert.ok(!TERMUX_ANDROID_START_SH.includes('${p%%-*}'));
    assert.match(ANDROID_APK_README_TXT, /PlatyPi-debug\.apk/);
  });

  it('passes bash syntax check for TERMUX_ANDROID_START_SH', async () => {
    const { execFileSync } = await import('node:child_process');
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const tmpFile = path.join(os.tmpdir(), `platypi-termux-kit-${process.pid}.sh`);
    fs.writeFileSync(tmpFile, TERMUX_ANDROID_START_SH, 'utf8');
    try {
      execFileSync('bash', ['-n', tmpFile], { stdio: 'pipe' });
    } finally {
      fs.rmSync(tmpFile, { force: true });
    }
  });

  it('never emits null origin URLs when window.location.origin is opaque', async () => {
    const { buildSafeOriginUrl, getSafeWindowOrigin } = await import('./browserDownload.ts');
    assert.equal(getSafeWindowOrigin('null'), '');
    assert.equal(getSafeWindowOrigin('javascript:alert(1)'), '');
    assert.equal(getSafeWindowOrigin('https://example.run.app'), 'https://example.run.app');
    assert.equal(
      buildSafeOriginUrl('/api/installer/android', DEFAULT_ANDROID_SHARED_URL),
      `${DEFAULT_ANDROID_SHARED_URL}/api/installer/android`
    );
  });
});
