import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendQueryParams,
  canUseTopLevelSavePicker,
  clearVerifiedDownloadsStoreForTests,
  dismissVerifiedDownload,
  downloadFromEndpoint,
  extractFilenameFromDisposition,
  formatDownloadSize,
  getVerifiedDownloads,
  inferMimeTypeForFilename,
  isOfflineFileRuntime,
  looksLikeHtmlPayload,
  sanitizeDownloadFilename,
  subscribeVerifiedDownloads,
  validateDownloadedHeader,
} from './browserDownload';

test('sanitizeDownloadFilename strips illegal filesystem characters and falls back cleanly', () => {
  assert.equal(sanitizeDownloadFilename('Start-PlatyPi.bat'), 'Start-PlatyPi.bat');
  assert.equal(sanitizeDownloadFilename('../../evil:file?.zip'), '.._.._evil_file_.zip');
  assert.equal(sanitizeDownloadFilename('   ', 'fallback.zip'), 'fallback.zip');
});

test('extractFilenameFromDisposition parses quoted and UTF-8 Content-Disposition headers', () => {
  assert.equal(
    extractFilenameFromDisposition('attachment; filename="Start-PlatyPi.bat"', 'fallback.bat'),
    'Start-PlatyPi.bat'
  );
  assert.equal(
    extractFilenameFromDisposition(
      "attachment; filename*=UTF-8''PlatyPi-Portable-USB.zip",
      'fallback.zip'
    ),
    'PlatyPi-Portable-USB.zip'
  );
  assert.equal(extractFilenameFromDisposition(null, 'Start-PlatyPi-Launcher.zip'), 'Start-PlatyPi-Launcher.zip');
});

test('isOfflineFileRuntime distinguishes offline APK file/shim contexts from online preview iframes', () => {
  assert.equal(isOfflineFileRuntime({ protocol: 'file:', search: '?touch=1' }), true);
  assert.equal(isOfflineFileRuntime({ protocol: 'http:', search: '?touch=1&offlineShim=1' }), true);
  assert.equal(isOfflineFileRuntime({ protocol: 'https:', search: '' }), false);
  assert.equal(isOfflineFileRuntime({ protocol: 'http:', search: '?touch=1' }), false);
});

test('formatDownloadSize formats MB, KB, bytes, and empty sizes cleanly', () => {
  assert.equal(formatDownloadSize(17_500_000), '16.69 MB');
  assert.equal(formatDownloadSize(4096), '4.0 KB');
  assert.equal(formatDownloadSize(512), '512 bytes');
  assert.equal(formatDownloadSize(0), '');
});

test('appendQueryParams preserves existing query strings cleanly', () => {
  assert.equal(
    appendQueryParams('/api/ventoy-master-pkg', { chunkOffset: 0, chunkLength: 4194304 }),
    '/api/ventoy-master-pkg?chunkOffset=0&chunkLength=4194304'
  );
  assert.equal(
    appendQueryParams('/api/android-apk?mode=offline-static', { chunkOffset: 4194304, chunkLength: 4194304 }),
    '/api/android-apk?mode=offline-static&chunkOffset=4194304&chunkLength=4194304'
  );
});

test('validateDownloadedHeader blocks HTML cookie-error pages disguised as ZIP or APK and accepts valid binary headers', () => {
  const htmlErr = new TextEncoder().encode('<!DOCTYPE html><html><head><title>Cookie Error</title></head></html>');
  assert.equal(looksLikeHtmlPayload(htmlErr, 'text/html; charset=utf-8'), true);
  assert.equal(looksLikeHtmlPayload(htmlErr, 'application/zip'), true);

  const zipHtmlCheck = validateDownloadedHeader('PlatyPi-Ventoy-Master-Pkg.zip', htmlErr, htmlErr.length, 'text/html');
  assert.equal(zipHtmlCheck.ok, false);

  const apkHtmlCheck = validateDownloadedHeader('PlatyPi.apk', htmlErr, htmlErr.length, 'application/octet-stream');
  assert.equal(apkHtmlCheck.ok, false);

  const validZip = new Uint8Array(64);
  validZip.set([0x50, 0x4b, 0x03, 0x04], 0);
  assert.deepEqual(validateDownloadedHeader('PlatyPi-Ventoy-Master-Pkg.zip', validZip, 1024, 'application/zip'), { ok: true });
  assert.deepEqual(validateDownloadedHeader('PlatyPi.apk', validZip, 1024, 'application/vnd.android.package-archive'), { ok: true });

  const validExe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);
  assert.deepEqual(validateDownloadedHeader('PlatyPi.exe', validExe, 4096, 'application/octet-stream'), { ok: true });
});

test('canUseTopLevelSavePicker disables native picker inside iframes and infers strict binary MIME types', () => {
  const fakeTop = {};
  const fakeChild = {};
  assert.equal(
    canUseTopLevelSavePicker({ self: fakeChild, top: fakeTop, showSaveFilePicker: () => {} }),
    false
  );
  assert.equal(
    canUseTopLevelSavePicker({ self: fakeTop, top: fakeTop, showSaveFilePicker: () => {}, navigator: { webdriver: false } }),
    true
  );
  assert.equal(
    canUseTopLevelSavePicker({ self: fakeTop, top: fakeTop, showSaveFilePicker: () => {}, navigator: { webdriver: true } }),
    false
  );
  assert.equal(
    canUseTopLevelSavePicker({
      self: fakeTop,
      top: fakeTop,
      showSaveFilePicker: () => {},
      navigator: { webdriver: false, userAgent: 'Mozilla/5.0 HeadlessChrome/130.0.0.0' },
    }),
    false
  );

  assert.equal(inferMimeTypeForFilename('PlatyPi-USB.zip', 'text/html; charset=utf-8'), 'application/zip');
  assert.equal(
    inferMimeTypeForFilename('PlatyPi.apk', 'text/html'),
    'application/vnd.android.package-archive'
  );
});

test('downloadFromEndpoint reassembles parallel chunks, validates PKZIP header, and populates verified downloads store', async () => {
  clearVerifiedDownloadsStoreForTests();
  const payload = new Uint8Array(700 * 1024);
  payload.set([0x50, 0x4b, 0x03, 0x04], 0);
  for (let i = 4; i < payload.length; i++) {
    payload[i] = i & 0xff;
  }

  const origFetch = globalThis.fetch;
  const origCreateUrl = URL.createObjectURL;
  const origRevokeUrl = URL.revokeObjectURL;
  let createdBlob: Blob | null = null;

  URL.createObjectURL = ((blob: Blob) => {
    createdBlob = blob;
    return 'blob:test-platypi-zip';
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    const u = new URL(urlStr, 'http://localhost');
    if (init?.method === 'HEAD') {
      return new Response(null, {
        status: 200,
        headers: {
          'content-type': 'application/zip',
          'content-disposition': 'attachment; filename="PlatyPi-USB.zip"',
          'x-platypi-total-bytes': String(payload.length),
          'x-platypi-chunk-support': '1',
        },
      });
    }
    const off = Number(u.searchParams.get('chunkOffset') ?? 0);
    const len = Number(u.searchParams.get('chunkLength') ?? payload.length);
    return new Response(payload.subarray(off, off + len), {
      status: 200,
      headers: { 'content-type': 'application/octet-stream' },
    });
  }) as typeof fetch;

  const updates: number[] = [];
  const unsub = subscribeVerifiedDownloads((items) => {
    const item = items.find((i) => i.filename === 'PlatyPi-USB.zip');
    if (item) updates.push(item.percent);
  });

  try {
    const res = await downloadFromEndpoint('/api/portable-bundle', 'PlatyPi-USB.zip', {
      chunkSizeBytes: 256 * 1024,
      concurrency: 3,
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.filename, 'PlatyPi-USB.zip');
      assert.equal(res.bytes, payload.length);
    }
    assert.ok(createdBlob);
    assert.equal((createdBlob as Blob).type, 'application/zip');
    const assembled = new Uint8Array(await (createdBlob as Blob).arrayBuffer());
    assert.deepEqual(assembled, payload);

    const items = getVerifiedDownloads();
    assert.equal(items.length, 1);
    assert.equal(items[0].status, 'ready');
    assert.equal(items[0].objectUrl, 'blob:test-platypi-zip');
    assert.equal(items[0].verifiedMagic, true);
    assert.ok(updates.includes(100));

    dismissVerifiedDownload('PlatyPi-USB.zip');
    assert.equal(getVerifiedDownloads().length, 0);
  } finally {
    unsub();
    clearVerifiedDownloadsStoreForTests();
    globalThis.fetch = origFetch;
    URL.createObjectURL = origCreateUrl;
    URL.revokeObjectURL = origRevokeUrl;
  }
});
