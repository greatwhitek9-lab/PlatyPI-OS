import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHybridApiUrl,
  classifyDownloadEndpoint,
  normalizeOnlineServerOrigin,
  resolveHybridConnectivity,
} from './hybridConnectivityEngine.ts';

test('normalizeOnlineServerOrigin validates http/https origins and rejects unsafe schemes', () => {
  assert.equal(normalizeOnlineServerOrigin('https://platypi.example.com/app?x=1'), 'https://platypi.example.com');
  assert.equal(normalizeOnlineServerOrigin('http://10.42.0.1:3000/'), 'http://10.42.0.1:3000');
  assert.equal(normalizeOnlineServerOrigin('javascript:alert(1)'), '');
  assert.equal(normalizeOnlineServerOrigin('file:///android_asset/www/index.html'), '');
  assert.equal(normalizeOnlineServerOrigin('https://user:pass@10.42.0.1:3000'), '');
  assert.equal(normalizeOnlineServerOrigin(''), '');
});

test('resolveHybridConnectivity switches seamlessly between offline-local and online modes', () => {
  // Normal web online -> same origin
  const webOnline = resolveHybridConnectivity({
    isFileProtocol: false,
    navigatorOnline: true,
  });
  assert.equal(webOnline.mode, 'online-web');
  assert.equal(webOnline.apiBaseUrl, '');
  assert.equal(webOnline.isOnline, true);

  // Normal web offline -> local cache
  const webOffline = resolveHybridConnectivity({
    isFileProtocol: false,
    navigatorOnline: false,
  });
  assert.equal(webOffline.mode, 'offline-local');
  assert.equal(webOffline.apiBaseUrl, null);
  assert.equal(webOffline.isOnline, false);

  // Android APK with no cell/Wi-Fi -> strictly offline local
  const apkOffline = resolveHybridConnectivity({
    isFileProtocol: true,
    navigatorOnline: false,
    configuredOnlineOrigin: 'https://platypi.example.com',
  });
  assert.equal(apkOffline.mode, 'offline-local');
  assert.equal(apkOffline.apiBaseUrl, null);

  // Android APK with cell/Wi-Fi and linked Pi 5 -> prefers Pi 5
  const apkLinked = resolveHybridConnectivity({
    isFileProtocol: true,
    navigatorOnline: true,
    linkedPi5Origin: 'http://10.42.0.1:3000',
    configuredOnlineOrigin: 'https://platypi.example.com',
  });
  assert.equal(apkLinked.mode, 'online-linked-pi5');
  assert.equal(apkLinked.apiBaseUrl, 'http://10.42.0.1:3000');

  // Android APK with cell/Wi-Fi and configured remote server -> online remote
  const apkRemote = resolveHybridConnectivity({
    isFileProtocol: true,
    navigatorOnline: true,
    configuredOnlineOrigin: 'https://platypi.example.com',
  });
  assert.equal(apkRemote.mode, 'online-remote');
  assert.equal(apkRemote.apiBaseUrl, 'https://platypi.example.com');

  // Android APK with cell/Wi-Fi and bakedDefaultOrigin -> promotes online automatically
  const apkBakedOnline = resolveHybridConnectivity({
    isFileProtocol: true,
    navigatorOnline: true,
    bakedDefaultOrigin: 'https://ais-pre-mpn22dwctjsgyshrbvzore-266334406108.us-west1.run.app',
  });
  assert.equal(apkBakedOnline.mode, 'online-remote');
  assert.equal(apkBakedOnline.isOnline, true);
  assert.equal(
    apkBakedOnline.apiBaseUrl,
    'https://ais-pre-mpn22dwctjsgyshrbvzore-266334406108.us-west1.run.app'
  );

  // Android APK with cell/Wi-Fi and no server configured -> stays honest local until set
  const apkReadyNoServer = resolveHybridConnectivity({
    isFileProtocol: true,
    navigatorOnline: true,
  });
  assert.equal(apkReadyNoServer.mode, 'offline-local');
  assert.equal(apkReadyNoServer.isOnline, true);
  assert.equal(apkReadyNoServer.apiBaseUrl, null);
});

test('buildHybridApiUrl and classifyDownloadEndpoint handle routes cleanly', () => {
  assert.equal(buildHybridApiUrl('/api/portable-bundle', 'http://10.42.0.1:3000'), 'http://10.42.0.1:3000/api/portable-bundle');
  assert.equal(buildHybridApiUrl('/api/health', ''), '/api/health');
  assert.equal(buildHybridApiUrl('api/health', null), '/api/health');

  assert.equal(classifyDownloadEndpoint('/api/portable-bundle'), 'zip-archive');
  assert.equal(classifyDownloadEndpoint('/api/rpi-sd-kit'), 'zip-archive');
  assert.equal(classifyDownloadEndpoint('/api/android-apk'), 'apk-info');
  assert.equal(classifyDownloadEndpoint('/api/portable-launcher'), 'shell-script');
  assert.equal(classifyDownloadEndpoint('/api/pi5-os/one-shot-install.sh'), 'shell-script');
});
