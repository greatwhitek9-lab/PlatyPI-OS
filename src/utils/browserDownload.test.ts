import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendQueryParams,
  buildClientStoreZip,
  canUseTopLevelSavePicker,
  clearVerifiedDownloadsStoreForTests,
  dismissVerifiedDownload,
  downloadFromEndpoint,
  downloadFromPostEndpoint,
  extractFilenameFromDisposition,
  formatDownloadSize,
  getVerifiedDownloads,
  inferMimeTypeForFilename,
  isOfflineFileRuntime,
  looksLikeHtmlPayload,
  sanitizeDownloadFilename,
  selectSafeBlobMimeType,
  subscribeVerifiedDownloads,
  validateCompletedArchiveTrailer,
  validateDownloadedHeader,
} from './browserDownload';
import { buildZipArchive } from './zipBuilder';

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
    appendQueryParams('/api/portable-bundle', { chunkOffset: 0, chunkLength: 4194304 }),
    '/api/portable-bundle?chunkOffset=0&chunkLength=4194304'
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

  const zipHtmlCheck = validateDownloadedHeader('PlatyPi-USB.zip', htmlErr, htmlErr.length, 'text/html');
  assert.equal(zipHtmlCheck.ok, false);

  const apkHtmlCheck = validateDownloadedHeader('PlatyPi.apk', htmlErr, htmlErr.length, 'application/octet-stream');
  assert.equal(apkHtmlCheck.ok, false);

  const validZip = new Uint8Array(64);
  validZip.set([0x50, 0x4b, 0x03, 0x04], 0);
  assert.deepEqual(validateDownloadedHeader('PlatyPi-USB.zip', validZip, 1024, 'application/zip'), { ok: true });
  assert.deepEqual(validateDownloadedHeader('PlatyPi.apk', validZip, 1024, 'application/vnd.android.package-archive'), { ok: true });

  const validExe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);
  assert.deepEqual(validateDownloadedHeader('PlatyPi.exe', validExe, 4096, 'application/octet-stream'), { ok: true });
});

test('validateCompletedArchiveTrailer verifies PKZIP EOCD trailer and rejects truncated or HTML trailers', () => {
  const realZip = buildZipArchive([
    { path: 'README.txt', content: 'PlatyPi Release Archive' },
  ]);
  assert.deepEqual(
    validateCompletedArchiveTrailer('PlatyPi-USB.zip', realZip, realZip.length),
    { ok: true }
  );

  // Truncate off EOCD bytes -> must fail
  const truncated = realZip.subarray(0, realZip.length - 12);
  const truncRes = validateCompletedArchiveTrailer('PlatyPi-USB.zip', truncated, truncated.length);
  assert.equal(truncRes.ok, false);

  // HTML trailer -> must fail
  const htmlTail = new TextEncoder().encode('<!DOCTYPE html><html><body>Cookie error</body></html>');
  const htmlRes = validateCompletedArchiveTrailer('PlatyPi-USB.zip', htmlTail, htmlTail.length);
  assert.equal(htmlRes.ok, false);

  // Non-archive files bypass EOCD check
  assert.deepEqual(
    validateCompletedArchiveTrailer('PlatyPi.exe', new Uint8Array([0x4d, 0x5a, 0x90, 0x00]), 4),
    { ok: true }
  );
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

function buildLargerTestZip(minSizeBytes = 700 * 1024): Uint8Array {
  const incompressible = new Uint8Array(minSizeBytes);
  for (let i = 0; i < incompressible.length; i++) {
    incompressible[i] = ((i * 73) ^ (i >> 3)) & 0xff;
  }
  const zipBuf = buildZipArchive([
    { path: 'platypi_system/payload.bin', content: incompressible, compress: false },
  ]);
  return new Uint8Array(zipBuf);
}

test('downloadFromEndpoint probes GET ?meta=1, reassembles chunks, verifies PKZIP EOCD, and populates store', async () => {
  clearVerifiedDownloadsStoreForTests();
  const payload = buildLargerTestZip(650 * 1024);

  const origFetch = globalThis.fetch;
  const origCreateUrl = URL.createObjectURL;
  const origRevokeUrl = URL.revokeObjectURL;
  let createdBlob: Blob | null = null;
  let metaCalls = 0;

  URL.createObjectURL = ((blob: Blob) => {
    createdBlob = blob;
    return 'blob:test-platypi-zip';
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;

  globalThis.fetch = (async (input: string | URL | Request) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    const u = new URL(urlStr, 'http://localhost');
    if (u.searchParams.get('meta') === '1') {
      metaCalls += 1;
      return new Response(
        JSON.stringify({
          ok: true,
          meta: true,
          filename: 'PlatyPi-USB.zip',
          bytes: payload.length,
          contentType: 'application/zip',
          chunkSupport: true,
        }),
        { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } }
      );
    }
    const off = Number(u.searchParams.get('chunkOffset') ?? 0);
    const len = Number(u.searchParams.get('chunkLength') ?? payload.length);
    return new Response(payload.slice(off, off + len).buffer, {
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
      concurrency: 2,
    });
    assert.equal(res.ok, true);
    assert.equal(metaCalls, 1);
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

test('downloadFromEndpoint falls back to HEAD when ?meta=1 returns 404, catches opaqueredirect, and aborts .zip when metadata fails', async () => {
  clearVerifiedDownloadsStoreForTests();
  const payload = buildLargerTestZip(300 * 1024);

  const origFetch = globalThis.fetch;
  const origCreateUrl = URL.createObjectURL;
  const origRevokeUrl = URL.revokeObjectURL;

  URL.createObjectURL = (() => 'blob:test-head-fallback') as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;

  let headCalls = 0;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    const u = new URL(urlStr, 'http://localhost');
    if (u.searchParams.get('meta') === '1') {
      return new Response(null, { status: 404 });
    }
    if (init?.method === 'HEAD') {
      headCalls += 1;
      return new Response(null, {
        status: 200,
        headers: {
          'content-type': 'application/zip',
          'content-disposition': 'attachment; filename="PlatyPi-Setup-Launcher.zip"',
          'x-platypi-total-bytes': String(payload.length),
          'x-platypi-chunk-support': '1',
        },
      });
    }
    const off = Number(u.searchParams.get('chunkOffset') ?? 0);
    const len = Number(u.searchParams.get('chunkLength') ?? payload.length);
    return new Response(payload.slice(off, off + len).buffer, {
      status: 200,
      headers: { 'content-type': 'application/octet-stream' },
    });
  }) as typeof fetch;

  try {
    const headRes = await downloadFromEndpoint('/api/portable-launcher?format=zip', 'PlatyPi-Setup-Launcher.zip', {
      chunkSizeBytes: 128 * 1024,
      concurrency: 2,
    });
    assert.equal(headRes.ok, true);
    assert.equal(headCalls, 1);

    // Opaqueredirect (302 session redirect) yields actionable proxy message
    globalThis.fetch = (async () => ({ type: 'opaqueredirect', status: 0, ok: false }) as unknown as Response) as typeof fetch;
    const redirRes = await downloadFromEndpoint('/api/portable-bundle', 'PlatyPi-USB.zip');
    assert.equal(redirRes.ok, false);
    if (!redirRes.ok) {
      assert.match(redirRes.error, /cookie expired|proxy redirected/i);
    }

    // Repeated network error on metadata probe for .zip must abort cleanly instead of doing unchunked single fetch
    let getFallbackCalled = false;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      const u = new URL(urlStr, 'http://localhost');
      if (u.searchParams.get('meta') !== '1' && init?.method !== 'HEAD') {
        getFallbackCalled = true;
      }
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;

    const failRes = await downloadFromEndpoint('/api/portable-bundle', 'PlatyPi-USB.zip');
    assert.equal(failRes.ok, false);
    assert.equal(getFallbackCalled, false);
  } finally {
    clearVerifiedDownloadsStoreForTests();
    globalThis.fetch = origFetch;
    URL.createObjectURL = origCreateUrl;
    URL.revokeObjectURL = origRevokeUrl;
  }
});

test('buildClientStoreZip builds valid PKZIP archive and APK download populates octet-stream blob plus preview-safe zip fallback', async () => {
  clearVerifiedDownloadsStoreForTests();
  const fakeApk = buildLargerTestZip(320 * 1024);

  const wrappedZip = buildClientStoreZip([
    { path: 'PlatyPi.apk', bytes: fakeApk },
    { path: 'INSTALL-ANDROID.txt', bytes: new TextEncoder().encode('Extract and tap PlatyPi.apk\n') },
  ]);
  assert.deepEqual(
    validateDownloadedHeader('PlatyPi-APK.zip', wrappedZip, wrappedZip.length, 'application/zip'),
    { ok: true }
  );
  assert.deepEqual(
    validateCompletedArchiveTrailer('PlatyPi-APK.zip', wrappedZip, wrappedZip.length),
    { ok: true }
  );

  const origFetch = globalThis.fetch;
  const origCreateUrl = URL.createObjectURL;
  const origRevokeUrl = URL.revokeObjectURL;
  const createdBlobs: Blob[] = [];
  let blobIdx = 0;

  URL.createObjectURL = ((blob: Blob) => {
    createdBlobs.push(blob);
    blobIdx += 1;
    return `blob:test-apk-${blobIdx}`;
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;

  globalThis.fetch = (async (input: string | URL | Request) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    const u = new URL(urlStr, 'http://localhost');
    if (u.searchParams.get('meta') === '1') {
      return new Response(
        JSON.stringify({
          ok: true,
          meta: true,
          filename: 'PlatyPi.apk',
          bytes: fakeApk.length,
          contentType: 'application/vnd.android.package-archive',
          chunkSupport: true,
        }),
        { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } }
      );
    }
    const off = Number(u.searchParams.get('chunkOffset') ?? 0);
    const len = Number(u.searchParams.get('chunkLength') ?? fakeApk.length);
    return new Response(fakeApk.slice(off, off + len).buffer, {
      status: 200,
      headers: { 'content-type': 'application/octet-stream' },
    });
  }) as typeof fetch;

  try {
    const res = await downloadFromEndpoint('/api/android-apk?mode=offline-static', 'PlatyPi.apk', {
      chunkSizeBytes: 256 * 1024,
      concurrency: 2,
    });
    assert.equal(res.ok, true);
    assert.equal(createdBlobs.length, 2);
    // Primary APK blob uses application/octet-stream so browsers do not intercept or block blob: APK saves
    assert.equal(createdBlobs[0].type, 'application/octet-stream');
    // Companion preview-safe ZIP fallback uses application/zip
    assert.equal(createdBlobs[1].type, 'application/zip');

    const [item] = getVerifiedDownloads();
    assert.equal(item.filename, 'PlatyPi.apk');
    assert.equal(item.objectUrl, 'blob:test-apk-1');
    assert.equal(item.zipFallbackObjectUrl, 'blob:test-apk-2');
    assert.equal(item.zipFallbackFilename, 'PlatyPi-APK.zip');
  } finally {
    clearVerifiedDownloadsStoreForTests();
    globalThis.fetch = origFetch;
    URL.createObjectURL = origCreateUrl;
    URL.revokeObjectURL = origRevokeUrl;
  }
});

test('validateDownloadedHeader and inferMimeTypeForFilename validate .img.gz OS image archives cleanly', () => {
  assert.equal(
    inferMimeTypeForFilename('PlatyPi-Pi5-Direct.img.gz', 'text/html'),
    'application/gzip'
  );
  assert.equal(
    inferMimeTypeForFilename('PlatyPi-Pi5-Direct.img.gz', 'application/octet-stream'),
    'application/octet-stream'
  );
  const validGzip = new Uint8Array(32);
  validGzip.set([0x1f, 0x8b, 0x08, 0x00], 0);
  assert.deepEqual(
    validateDownloadedHeader('PlatyPi-Pi5-Direct.img.gz', validGzip, 1024 * 1024, 'application/gzip'),
    { ok: true }
  );
  const corruptGzip = new Uint8Array(32);
  corruptGzip.set([0x50, 0x4b, 0x03, 0x04], 0);
  const bad = validateDownloadedHeader('PlatyPi-Pi5-Direct.img.gz', corruptGzip, 1024, 'application/gzip');
  assert.equal(bad.ok, false);
});

test('selectSafeBlobMimeType uses application/octet-stream for executables, scripts, APKs, and disk images while keeping zip', () => {
  assert.equal(selectSafeBlobMimeType('PlatyPi.apk', 'application/vnd.android.package-archive'), 'application/octet-stream');
  assert.equal(selectSafeBlobMimeType('PlatyPi-OS-Pi5.img.gz', 'application/gzip'), 'application/octet-stream');
  assert.equal(selectSafeBlobMimeType('RUN-PLATYPI-LIVE.bat', 'application/x-msdos-program'), 'application/octet-stream');
  assert.equal(selectSafeBlobMimeType('write-platypi-usb.sh', 'text/x-shellscript'), 'application/octet-stream');
  assert.equal(selectSafeBlobMimeType('Write-PlatyPi-USB.ps1', 'text/plain'), 'application/octet-stream');
  assert.equal(selectSafeBlobMimeType('PlatyPi-OS-Windows-USB-Kit.zip', 'application/zip'), 'application/zip');
});

test('downloadFromPostEndpoint stages large POST builds into 4 MiB chunks with live progress and returns verified objectUrl', async () => {
  clearVerifiedDownloadsStoreForTests();
  const payload = buildLargerTestZip(700 * 1024);

  const origFetch = globalThis.fetch;
  const origCreateUrl = URL.createObjectURL;
  const origRevokeUrl = URL.revokeObjectURL;
  let createdBlob: Blob | null = null;
  let postSawStagedFlag = false;
  let chunkCalls = 0;

  URL.createObjectURL = ((blob: Blob) => {
    createdBlob = blob;
    return 'blob:test-staged-post-zip';
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    const u = new URL(urlStr, 'http://localhost');
    if (init?.method === 'POST') {
      postSawStagedFlag = u.searchParams.get('staged') === '1';
      return new Response(
        JSON.stringify({
          ok: true,
          staged: true,
          token: 'a1b2c3d4e5f6a1b2c3d4',
          downloadUrl: '/api/downloads/prepared/a1b2c3d4e5f6a1b2c3d4',
          filename: 'PlatyPi-OS-Windows-USB-Kit.zip',
          bytes: payload.length,
          contentType: 'application/zip',
          chunkSupport: true,
        }),
        { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } }
      );
    }
    if (u.pathname === '/api/downloads/prepared/a1b2c3d4e5f6a1b2c3d4') {
      chunkCalls += 1;
      const off = Number(u.searchParams.get('chunkOffset') ?? 0);
      const len = Number(u.searchParams.get('chunkLength') ?? payload.length);
      return new Response(payload.slice(off, off + len).buffer, {
        status: 200,
        headers: { 'content-type': 'application/octet-stream' },
      });
    }
    return new Response('Not found', { status: 404 });
  }) as typeof fetch;

  const progressPercents: number[] = [];
  try {
    const res = await downloadFromPostEndpoint(
      '/api/windows-usb/build-kit',
      'PlatyPi-OS-Windows-USB-Kit.zip',
      { config: {} },
      {
        chunkSizeBytes: 256 * 1024,
        concurrency: 2,
        onProgress: ({ percent }) => progressPercents.push(percent),
      }
    );
    assert.equal(postSawStagedFlag, true);
    assert.equal(res.ok, true);
    assert.ok(chunkCalls >= 3, `Expected multiple staged chunks, got ${chunkCalls}`);
    if (res.ok) {
      assert.equal(res.filename, 'PlatyPi-OS-Windows-USB-Kit.zip');
      assert.equal(res.bytes, payload.length);
      assert.equal(res.objectUrl, 'blob:test-staged-post-zip');
    }
    assert.ok(createdBlob);
    const assembled = new Uint8Array(await (createdBlob as Blob).arrayBuffer());
    assert.deepEqual(assembled, payload);
    assert.ok(progressPercents.includes(100));
  } finally {
    clearVerifiedDownloadsStoreForTests();
    globalThis.fetch = origFetch;
    URL.createObjectURL = origCreateUrl;
    URL.revokeObjectURL = origRevokeUrl;
  }
});

test('downloadFromPostEndpoint gracefully falls back to direct binary response for legacy POST endpoints', async () => {
  clearVerifiedDownloadsStoreForTests();
  const gzipBytes = new Uint8Array(128);
  gzipBytes.set([0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00], 0);

  const origFetch = globalThis.fetch;
  const origCreateUrl = URL.createObjectURL;
  const origRevokeUrl = URL.revokeObjectURL;

  URL.createObjectURL = (() => 'blob:test-direct-post-gz') as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;

  globalThis.fetch = (async () =>
    new Response(gzipBytes.buffer, {
      status: 200,
      headers: {
        'content-type': 'application/gzip',
        'content-disposition': 'attachment; filename="PlatyPi-OS-Pi5-Direct.img.gz"',
      },
    })) as typeof fetch;

  try {
    const res = await downloadFromPostEndpoint('/api/pi5-os/build-direct-image', 'fallback.img.gz', {});
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.filename, 'PlatyPi-OS-Pi5-Direct.img.gz');
      assert.equal(res.bytes, gzipBytes.length);
      assert.equal(res.objectUrl, 'blob:test-direct-post-gz');
    }
  } finally {
    clearVerifiedDownloadsStoreForTests();
    globalThis.fetch = origFetch;
    URL.createObjectURL = origCreateUrl;
    URL.revokeObjectURL = origRevokeUrl;
  }
});
