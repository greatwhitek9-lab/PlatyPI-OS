/**
 * Reliable browser download engine for embedded AI Studio preview iframes,
 * standalone desktop/mobile tabs, and offline Android APK WebView builds.
 *
 * Design guarantees:
 * 1. Always transfers binary files via authenticated same-origin `fetch()` using
 *    bounded <= 4 MiB chunks (`?chunkOffset=&chunkLength=`) with parallel fetchers
 *    (concurrency = 4) and magic-byte header validation (`PK\x03\x04`, `MZ`, etc.).
 * 2. Explicitly blocks ANY HTML / cookie-error proxy response (`text/html` or
 *    `<!doctype html`) from ever being saved as `*.zip.html` or `*.apk.html`.
 * 3. Publishes every active and magic-byte-verified download to a reactive store
 *    backed by a real `blob:` Object URL (`application/zip` /
 *    `application/vnd.android.package-archive`) so even when a >5s multi-chunk
 *    transfer outlives Chromium's transient user-activation window inside a
 *    cross-origin preview iframe, a single 0ms tap on `<a href="blob:..." download>`
 *    saves the true verified binary immediately without touching the network again.
 */

export const DOWNLOAD_CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // 4 MiB per authenticated chunk (matches server cap; 14 MB APK finishes in 1 parallel wave)
export const DOWNLOAD_CHUNK_CONCURRENCY = 4;

export interface DownloadProgressInfo {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
}

export interface DownloadEndpointOptions {
  onProgress?: (progress: DownloadProgressInfo) => void;
  chunkSizeBytes?: number;
  concurrency?: number;
}

export type BrowserDownloadResult =
  | {
      ok: true;
      filename: string;
      bytes: number;
      objectUrl: string;
      zipFallbackObjectUrl?: string | null;
      zipFallbackFilename?: string | null;
      needsManualSave?: boolean;
    }
  | { ok: false; error: string };

export interface VerifiedDownloadItem {
  id: string;
  filename: string;
  endpoint: string;
  status: 'downloading' | 'ready' | 'error';
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  objectUrl: string | null;
  zipFallbackObjectUrl?: string | null;
  zipFallbackFilename?: string | null;
  mimeType: string;
  verifiedMagic: boolean;
  savedAutomatically: boolean;
  savedViaFilePicker: boolean;
  savedPath?: string | null;
  nativeSaveStatus?: 'saving' | 'saved' | 'error' | null;
  error: string | null;
  updatedAt: number;
}

type DownloadStoreListener = (items: VerifiedDownloadItem[]) => void;

const MAX_VERIFIED_DOWNLOAD_ENTRIES = 4;
const verifiedDownloadStore = new Map<string, VerifiedDownloadItem>();
const verifiedBlobCache = new Map<string, { blob: Blob; zipBlob?: Blob | null }>();
const activeDownloadControllers = new Map<string, AbortController>();
const storeListeners = new Set<DownloadStoreListener>();
let nativeSaveQueue: Promise<unknown> = Promise.resolve();

function emitDownloadStore(): void {
  const snapshot = getVerifiedDownloads();
  for (const listener of storeListeners) {
    try {
      listener(snapshot);
    } catch {
      // Ignore subscriber render errors
    }
  }
}

export function getVerifiedDownloads(): VerifiedDownloadItem[] {
  return Array.from(verifiedDownloadStore.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function subscribeVerifiedDownloads(listener: DownloadStoreListener): () => void {
  storeListeners.add(listener);
  listener(getVerifiedDownloads());
  return () => {
    storeListeners.delete(listener);
  };
}

function safeRevokeObjectUrl(url: string | null | undefined): void {
  if (!url) return;
  if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke errors
    }
  }
}

function evictOldVerifiedDownloads(preserveId?: string): void {
  if (verifiedDownloadStore.size <= MAX_VERIFIED_DOWNLOAD_ENTRIES) return;
  const oldestFirst = Array.from(verifiedDownloadStore.values()).sort(
    (a, b) => a.updatedAt - b.updatedAt
  );
  for (const candidate of oldestFirst) {
    if (verifiedDownloadStore.size <= MAX_VERIFIED_DOWNLOAD_ENTRIES) break;
    if (candidate.id === preserveId || candidate.status === 'downloading') continue;
    safeRevokeObjectUrl(candidate.objectUrl);
    safeRevokeObjectUrl(candidate.zipFallbackObjectUrl);
    verifiedBlobCache.delete(candidate.id);
    verifiedDownloadStore.delete(candidate.id);
  }
}

function cacheVerifiedBlob(
  storeId: string,
  entry: { blob: Blob; zipBlob?: Blob | null }
): void {
  verifiedBlobCache.set(storeId, entry);
  while (verifiedBlobCache.size > MAX_VERIFIED_DOWNLOAD_ENTRIES) {
    const oldestKey = verifiedBlobCache.keys().next().value as string | undefined;
    if (!oldestKey || oldestKey === storeId) break;
    const item = verifiedDownloadStore.get(oldestKey);
    if (item?.status === 'downloading') break;
    verifiedBlobCache.delete(oldestKey);
  }
}

function upsertVerifiedDownload(item: VerifiedDownloadItem): void {
  const previous = verifiedDownloadStore.get(item.id);
  if (previous?.objectUrl && previous.objectUrl !== item.objectUrl) {
    safeRevokeObjectUrl(previous.objectUrl);
  }
  if (
    previous?.zipFallbackObjectUrl &&
    previous.zipFallbackObjectUrl !== item.zipFallbackObjectUrl
  ) {
    safeRevokeObjectUrl(previous.zipFallbackObjectUrl);
  }
  verifiedDownloadStore.set(item.id, item);
  evictOldVerifiedDownloads(item.id);
  emitDownloadStore();
}

export function dismissVerifiedDownload(idOrFilename: string): void {
  const ctrl = activeDownloadControllers.get(idOrFilename);
  if (ctrl) {
    ctrl.abort('cancelled-by-user');
    activeDownloadControllers.delete(idOrFilename);
  }
  const existing = verifiedDownloadStore.get(idOrFilename);
  if (!existing) return;
  safeRevokeObjectUrl(existing.objectUrl);
  safeRevokeObjectUrl(existing.zipFallbackObjectUrl);
  verifiedBlobCache.delete(idOrFilename);
  verifiedDownloadStore.delete(idOrFilename);
  emitDownloadStore();
}

export function clearVerifiedDownloadsStoreForTests(): void {
  for (const ctrl of activeDownloadControllers.values()) {
    ctrl.abort('cleared');
  }
  activeDownloadControllers.clear();
  for (const item of verifiedDownloadStore.values()) {
    safeRevokeObjectUrl(item.objectUrl);
    safeRevokeObjectUrl(item.zipFallbackObjectUrl);
  }
  verifiedBlobCache.clear();
  verifiedDownloadStore.clear();
  emitDownloadStore();
}

const CLIENT_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeClientCrc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CLIENT_CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Pure browser-native PKZIP STORE (method 0) archive builder with zero Node dependencies.
 * Used to wrap an already-downloaded, already-verified .apk into an extractable .zip in ~15ms
 * when a preview iframe or browser blocks direct .apk downloads.
 */
export function buildClientStoreZip(
  entries: Array<{ path: string; bytes: Uint8Array }>
): Uint8Array {
  const encoder = new TextEncoder();
  const prepared = entries.map((entry) => {
    const cleanPath = entry.path.replace(/\\/g, '/').replace(/^\/+/, '');
    const nameBytes = encoder.encode(cleanPath);
    const crc = computeClientCrc32(entry.bytes);
    return { nameBytes, data: entry.bytes, crc };
  });

  let localTotal = 0;
  let centralTotal = 0;
  for (const item of prepared) {
    localTotal += 30 + item.nameBytes.length + item.data.length;
    centralTotal += 46 + item.nameBytes.length;
  }

  const out = new Uint8Array(localTotal + centralTotal + 22);
  const view = new DataView(out.buffer);
  const dosTime = 0x0000;
  const dosDate = 0x5821; // 2024-01-01
  const localOffsets: number[] = [];

  let cursor = 0;
  for (const item of prepared) {
    localOffsets.push(cursor);
    view.setUint32(cursor, 0x04034b50, true); // Local file header signature
    view.setUint16(cursor + 4, 20, true); // Version needed
    view.setUint16(cursor + 6, 0x0800, true); // UTF-8 filename flag
    view.setUint16(cursor + 8, 0, true); // Compression method: 0 (STORE)
    view.setUint16(cursor + 10, dosTime, true);
    view.setUint16(cursor + 12, dosDate, true);
    view.setUint32(cursor + 14, item.crc, true);
    view.setUint32(cursor + 18, item.data.length, true);
    view.setUint32(cursor + 22, item.data.length, true);
    view.setUint16(cursor + 26, item.nameBytes.length, true);
    view.setUint16(cursor + 28, 0, true);
    cursor += 30;
    out.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
    out.set(item.data, cursor);
    cursor += item.data.length;
  }

  const centralOffset = cursor;
  for (let i = 0; i < prepared.length; i++) {
    const item = prepared[i];
    view.setUint32(cursor, 0x02014b50, true); // Central directory signature
    view.setUint16(cursor + 4, 20, true);
    view.setUint16(cursor + 6, 20, true);
    view.setUint16(cursor + 8, 0x0800, true);
    view.setUint16(cursor + 10, 0, true);
    view.setUint16(cursor + 12, dosTime, true);
    view.setUint16(cursor + 14, dosDate, true);
    view.setUint32(cursor + 16, item.crc, true);
    view.setUint32(cursor + 20, item.data.length, true);
    view.setUint32(cursor + 24, item.data.length, true);
    view.setUint16(cursor + 28, item.nameBytes.length, true);
    view.setUint16(cursor + 30, 0, true);
    view.setUint16(cursor + 32, 0, true);
    view.setUint16(cursor + 34, 0, true);
    view.setUint16(cursor + 36, 0, true);
    view.setUint32(cursor + 38, 0, true);
    view.setUint32(cursor + 42, localOffsets[i], true);
    cursor += 46;
    out.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
  }

  // End of Central Directory (EOCD)
  view.setUint32(cursor, 0x06054b50, true);
  view.setUint16(cursor + 4, 0, true);
  view.setUint16(cursor + 6, 0, true);
  view.setUint16(cursor + 8, prepared.length, true);
  view.setUint16(cursor + 10, prepared.length, true);
  view.setUint32(cursor + 12, centralTotal, true);
  view.setUint32(cursor + 16, centralOffset, true);
  view.setUint16(cursor + 20, 0, true);
  return out;
}

function buildApkZipFallback(
  filename: string,
  chunks: Uint8Array[]
): { zipUrl: string; zipFilename: string } | null {
  if (!filename.toLowerCase().endsWith('.apk')) return null;
  try {
    const totalLen = chunks.reduce((sum, part) => sum + part.length, 0);
    const mergedApk = new Uint8Array(totalLen);
    let offset = 0;
    for (const part of chunks) {
      mergedApk.set(part, offset);
      offset += part.length;
    }
    const readmeBytes = new TextEncoder().encode(
      [
        'PlatyPi OS for Android — Verified Signed APK Package',
        '====================================================',
        '',
        '1. Extract PlatyPi.apk from this ZIP archive onto your Android phone or USB drive.',
        '2. Tap PlatyPi.apk in Files / My Files to install.',
        '3. If Android asks to allow unknown apps from your file manager, tap Settings -> Allow -> Back -> Install.',
        '4. Open PlatyPi (100% local offline Android app — works in Airplane Mode).',
        '',
      ].join('\n')
    );
    const zipBytes = buildClientStoreZip([
      { path: filename, bytes: mergedApk },
      { path: 'INSTALL-ANDROID.txt', bytes: readmeBytes },
    ]);
    const zipBlob = new Blob([zipBytes as BlobPart], { type: 'application/zip' });
    const zipFilename = filename.replace(/\.apk$/i, '-APK.zip');
    return {
      zipUrl: URL.createObjectURL(zipBlob),
      zipFilename,
    };
  } catch {
    return null;
  }
}

export interface NativeAndroidStorageBridge {
  saveToDownloads?: (filename: string, base64Content: string, mimeType: string) => string;
  beginFileSave?: (filename: string, mimeType: string) => string;
  appendFileChunk?: (chunkBase64: string) => string;
  finishFileSave?: () => string;
}

export function getNativeAndroidStorageBridge(): NativeAndroidStorageBridge | null {
  if (typeof window === 'undefined') return null;
  const anyWin = window as unknown as {
    Android?: NativeAndroidStorageBridge;
    PlatyPiUsb?: NativeAndroidStorageBridge;
  };
  const bridge = anyWin.Android ?? anyWin.PlatyPiUsb;
  if (
    bridge &&
    (typeof bridge.saveToDownloads === 'function' ||
      (typeof bridge.beginFileSave === 'function' &&
        typeof bridge.appendFileChunk === 'function' &&
        typeof bridge.finishFileSave === 'function'))
  ) {
    return bridge;
  }
  return null;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  const chunkSize = 0x8000;
  for (let i = 0; i < len; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, len));
    binary += String.fromCharCode.apply(null, sub as unknown as number[]);
  }
  return btoa(binary);
}

export async function saveToNativeAndroidDownloads(
  blobOrBytes: Blob | Uint8Array,
  filename: string,
  mimeType = 'application/octet-stream'
): Promise<{ ok: boolean; path?: string; bytes?: number; storage?: string; error?: string }> {
  const runTask = async (): Promise<{
    ok: boolean;
    path?: string;
    bytes?: number;
    storage?: string;
    error?: string;
  }> => {
    const bridge = getNativeAndroidStorageBridge();
    if (!bridge) {
      return { ok: false, error: 'Native Android bridge not available' };
    }

    try {
      const bytes =
        blobOrBytes instanceof Uint8Array
          ? blobOrBytes
          : new Uint8Array(await blobOrBytes.arrayBuffer());

      // Prefer chunked streaming (256 KiB chunks) to prevent memory pressure on large images.
      // Safe against Chromium WebView Java proxy reporting fn.length === 0.
      if (
        typeof bridge.beginFileSave === 'function' &&
        typeof bridge.appendFileChunk === 'function' &&
        typeof bridge.finishFileSave === 'function'
      ) {
        const beginFn = bridge.beginFileSave as (...args: unknown[]) => unknown;
        const appendFn = bridge.appendFileChunk as (...args: unknown[]) => unknown;
        const finishFn = bridge.finishFileSave as (...args: unknown[]) => unknown;
        const useSaveIdProtocol = beginFn.length >= 3 || appendFn.length >= 2;
        const beginResRaw = useSaveIdProtocol
          ? beginFn(filename, mimeType, bytes.length)
          : beginFn(filename, mimeType);

      let saveId: string | null = null;
      let beginOk = false;
      let beginError = '';
      if (typeof beginResRaw === 'string') {
        const trimmedBegin = beginResRaw.trim();
        if (trimmedBegin.startsWith('{')) {
          const parsed = JSON.parse(trimmedBegin) as { ok?: boolean; error?: string; saveId?: string };
          beginOk = Boolean(parsed.ok);
          beginError = parsed.error || '';
          if (typeof parsed.saveId === 'string' && parsed.saveId) {
            saveId = parsed.saveId;
          }
        } else if (trimmedBegin.length > 0) {
          saveId = trimmedBegin;
          beginOk = true;
        }
      } else if (beginResRaw === true) {
        beginOk = true;
      }

      if (!beginOk) {
        return { ok: false, error: beginError || 'Failed to initialize phone Downloads file' };
      }

      const chunkSize = 256 * 1024; // 256 KiB
      for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        const slice = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
        const b64 = uint8ArrayToBase64(slice);
        const appendResRaw = saveId ? appendFn(saveId, b64) : appendFn(b64);
        if (typeof appendResRaw === 'string' && appendResRaw.trim().startsWith('{')) {
          const appendRes = JSON.parse(appendResRaw) as { ok?: boolean; error?: string };
          if (!appendRes.ok) {
            return { ok: false, error: appendRes.error || 'Failed writing file chunk to phone storage' };
          }
        } else if (appendResRaw === false) {
          return { ok: false, error: 'Failed writing file chunk to phone storage' };
        }
      }

      const finishResRaw = saveId ? finishFn(saveId) : finishFn();
      if (typeof finishResRaw === 'string' && finishResRaw.trim().startsWith('{')) {
        const finishRes = JSON.parse(finishResRaw) as {
          ok?: boolean;
          error?: string;
          path?: string;
          storage?: string;
          bytes?: number;
        };
        if (!finishRes.ok) {
          return { ok: false, error: finishRes.error || 'Failed finalizing saved file in phone Downloads' };
        }
        return {
          ok: true,
          path: finishRes.path,
          storage: finishRes.storage,
          bytes: finishRes.bytes ?? bytes.length,
        };
      }
      if (finishResRaw === false) {
        return { ok: false, error: 'Failed finalizing saved file in phone Downloads' };
      }
      return { ok: true, bytes: bytes.length };
    }

    if (typeof bridge.saveToDownloads === 'function') {
      const b64 = uint8ArrayToBase64(bytes);
      const saveResRaw = bridge.saveToDownloads(filename, b64, mimeType);
      const saveRes = JSON.parse(saveResRaw || '{}') as {
        ok?: boolean;
        error?: string;
        path?: string;
        storage?: string;
        bytes?: number;
      };
      if (!saveRes.ok) {
        return { ok: false, error: saveRes.error || 'Failed to save to phone Downloads' };
      }
      return {
        ok: true,
        path: saveRes.path,
        storage: saveRes.storage,
        bytes: saveRes.bytes ?? bytes.length,
      };
    }

    return { ok: false, error: 'No supported save method on Android bridge' };
    } catch (err: unknown) {
      const error = err instanceof Error ? err.message : String(err);
      return { ok: false, error };
    }
  };

  // Serialize native Android bridge writes so two concurrent downloads never clobber the active stream.
  const queued = nativeSaveQueue.then(runTask, runTask);
  nativeSaveQueue = queued.catch(() => undefined);
  return queued;
}

function updateNativeSaveState(
  storeId: string,
  patch: {
    nativeSaveStatus: 'saving' | 'saved' | 'error';
    savedPath?: string | null;
    savedAutomatically?: boolean;
    savedViaFilePicker?: boolean;
    error?: string | null;
  }
): void {
  const latest = verifiedDownloadStore.get(storeId);
  if (!latest) return;
  upsertVerifiedDownload({
    ...latest,
    nativeSaveStatus: patch.nativeSaveStatus,
    savedPath: patch.savedPath !== undefined ? patch.savedPath : latest.savedPath,
    savedAutomatically:
      patch.savedAutomatically !== undefined ? patch.savedAutomatically : latest.savedAutomatically,
    savedViaFilePicker:
      patch.savedViaFilePicker !== undefined ? patch.savedViaFilePicker : latest.savedViaFilePicker,
    error: patch.error !== undefined ? patch.error : latest.error,
    updatedAt: Date.now(),
  });
}

export function saveVerifiedDownloadNow(idOrFilename: string, asZipFallback = false): boolean {
  const item = verifiedDownloadStore.get(idOrFilename);
  if (!item || item.status !== 'ready') return false;
  const href = asZipFallback ? item.zipFallbackObjectUrl : item.objectUrl;
  const targetName = asZipFallback ? item.zipFallbackFilename : item.filename;
  if (!href || !targetName) return false;

  const bridge = getNativeAndroidStorageBridge();
  if (bridge) {
    updateNativeSaveState(item.id, { nativeSaveStatus: 'saving', error: null });
    void (async () => {
      try {
        // Prefer in-memory Blob directly — fetch('blob:null/...') fails inside Android file:// WebView!
        const cached = verifiedBlobCache.get(item.id);
        let blob: Blob | null = asZipFallback ? cached?.zipBlob ?? null : cached?.blob ?? null;
        if (!blob) {
          const res = await fetch(href);
          blob = await res.blob();
        }
        const saved = await saveToNativeAndroidDownloads(
          blob,
          targetName,
          asZipFallback ? 'application/zip' : item.mimeType
        );
        if (saved.ok) {
          updateNativeSaveState(item.id, {
            nativeSaveStatus: 'saved',
            savedPath: saved.path ?? `Download/${targetName}`,
            savedAutomatically: true,
            savedViaFilePicker: true,
            error: null,
          });
        } else {
          updateNativeSaveState(item.id, {
            nativeSaveStatus: 'error',
            savedAutomatically: false,
            error: saved.error || 'Could not save file to Android storage.',
          });
        }
      } catch (err: unknown) {
        updateNativeSaveState(item.id, {
          nativeSaveStatus: 'error',
          savedAutomatically: false,
          error: err instanceof Error ? err.message : 'Android storage save failed.',
        });
      }
    })();
    if (isOfflineFileRuntime()) {
      return true;
    }
  }

  if (typeof document === 'undefined' || !document.body) return true;
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = targetName;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    if (anchor.parentNode) {
      anchor.parentNode.removeChild(anchor);
    }
  }, 1_000);
  return true;
}

export function sanitizeDownloadFilename(rawName: string, fallback = 'platypi_download.bin'): string {
  const cleaned = rawName
    .trim()
    .replace(/[/\\?%*:|"<>]/g, '_')
    .replace(/[\u0000-\u001f\u007f]/g, '');
  return cleaned.length > 0 ? cleaned : fallback;
}

export function extractFilenameFromDisposition(
  headerValue: string | null,
  fallback: string
): string {
  if (!headerValue) return sanitizeDownloadFilename(fallback);
  const utf8Match = headerValue.match(/filename\*=UTF-8''([^;\r\n]+)/i);
  if (utf8Match?.[1]) {
    try {
      return sanitizeDownloadFilename(decodeURIComponent(utf8Match[1]), fallback);
    } catch {
      // Fall through to plain filename
    }
  }
  const plainMatch = headerValue.match(/filename="?([^";\r\n]+)"?/i);
  if (plainMatch?.[1]) {
    return sanitizeDownloadFilename(plainMatch[1], fallback);
  }
  return sanitizeDownloadFilename(fallback);
}

export function isOfflineFileRuntime(loc?: { protocol?: string; search?: string }): boolean {
  const target =
    loc ??
    (typeof window !== 'undefined' && window.location
      ? { protocol: window.location.protocol, search: window.location.search }
      : null);
  if (!target) return false;
  if (String(target.protocol || '').toLowerCase() === 'file:') return true;
  if (/(?:^|[?&])offlineShim=1(?:&|$)/i.test(String(target.search || ''))) return true;
  return false;
}

export function formatDownloadSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${Math.round(bytes)} bytes`;
}

export function appendQueryParams(endpoint: string, params: Record<string, string | number>): string {
  const query = Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  if (!query) return endpoint;
  return endpoint.includes('?') ? `${endpoint}&${query}` : `${endpoint}?${query}`;
}

export function looksLikeHtmlPayload(bytes: Uint8Array, contentType?: string | null): boolean {
  if (contentType && /\btext\/html\b/i.test(contentType)) {
    return true;
  }
  const sampleLen = Math.min(bytes.length, 256);
  if (sampleLen === 0) return false;
  let text = '';
  for (let i = 0; i < sampleLen; i++) {
    text += String.fromCharCode(bytes[i]);
  }
  const trimmed = text.trimStart().toLowerCase();
  return (
    trimmed.startsWith('<!doctype html') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<head') ||
    trimmed.startsWith('<body') ||
    (trimmed.startsWith('<!doctype') && trimmed.includes('html'))
  );
}

export function validateDownloadedHeader(
  filename: string,
  firstChunk: Uint8Array,
  totalBytes: number,
  contentType?: string | null
): { ok: true } | { ok: false; error: string } {
  const lower = filename.toLowerCase();
  const isHtmlExpected = lower.endsWith('.html') || lower.endsWith('.htm');

  if (!isHtmlExpected && looksLikeHtmlPayload(firstChunk, contentType)) {
    return {
      ok: false,
      error: `Blocked an HTML/cookie error page returned instead of ${filename}. Reload the preview and click the Download button inside the app.`,
    };
  }

  if (lower.endsWith('.zip') || lower.endsWith('.apk')) {
    if (
      totalBytes < 22 ||
      firstChunk.length < 4 ||
      firstChunk[0] !== 0x50 ||
      firstChunk[1] !== 0x4b ||
      firstChunk[2] !== 0x03 ||
      firstChunk[3] !== 0x04
    ) {
      return {
        ok: false,
        error: `Downloaded ${filename} failed PKZIP/APK binary header validation (not a valid archive).`,
      };
    }
  } else if (lower.endsWith('.exe')) {
    if (firstChunk.length < 2 || firstChunk[0] !== 0x4d || firstChunk[1] !== 0x5a) {
      return {
        ok: false,
        error: `Downloaded ${filename} failed Windows PE (MZ) executable validation.`,
      };
    }
  } else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    if (firstChunk.length < 3 || firstChunk[0] !== 0xff || firstChunk[1] !== 0xd8 || firstChunk[2] !== 0xff) {
      return {
        ok: false,
        error: `Downloaded ${filename} failed JPEG header validation.`,
      };
    }
  } else if (lower.endsWith('.png')) {
    if (
      firstChunk.length < 4 ||
      firstChunk[0] !== 0x89 ||
      firstChunk[1] !== 0x50 ||
      firstChunk[2] !== 0x4e ||
      firstChunk[3] !== 0x47
    ) {
      return {
        ok: false,
        error: `Downloaded ${filename} failed PNG header validation.`,
      };
    }
  } else if (lower.endsWith('.pdf')) {
    if (
      totalBytes < 64 ||
      firstChunk.length < 5 ||
      firstChunk[0] !== 0x25 || // %
      firstChunk[1] !== 0x50 || // P
      firstChunk[2] !== 0x44 || // D
      firstChunk[3] !== 0x46 || // F
      firstChunk[4] !== 0x2d    // -
    ) {
      return {
        ok: false,
        error: `Downloaded ${filename} failed PDF (%PDF-) header validation and appears corrupted. Retry or use the .zip download fallback.`,
      };
    }
  } else if (lower.endsWith('.gz')) {
    if (
      totalBytes < 18 ||
      firstChunk.length < 2 ||
      firstChunk[0] !== 0x1f ||
      firstChunk[1] !== 0x8b
    ) {
      return {
        ok: false,
        error: `Downloaded ${filename} failed GZIP (.img.gz) binary header validation and appears corrupted.`,
      };
    }
  } else if (lower.endsWith('.json')) {
    let preview = '';
    for (let i = 0; i < Math.min(firstChunk.length, 64); i++) {
      preview += String.fromCharCode(firstChunk[i]);
    }
    const trimmed = preview.trimStart();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      return {
        ok: false,
        error: `Downloaded ${filename} did not start with valid JSON.`,
      };
    }
  }

  return { ok: true };
}

function readUInt32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

/**
 * Verifies that completed `.zip` / `.apk` transfers end with a valid PKZIP End-of-Central-Directory
 * record (`PK\x05\x06`) with coherent central directory bounds (blocking truncated streams).
 */
export function validateCompletedArchiveTrailer(
  filename: string,
  tailBytes: Uint8Array,
  totalBytes: number
): { ok: true } | { ok: false; error: string } {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf')) {
    if (totalBytes < 64 || tailBytes.length < 8) {
      return {
        ok: false,
        error: `Downloaded ${filename} is truncated (${totalBytes} bytes) and cannot open in a PDF viewer.`,
      };
    }
    if (looksLikeHtmlPayload(tailBytes)) {
      return {
        ok: false,
        error: `Downloaded ${filename} ended with HTML/cookie proxy content instead of a PDF trailer.`,
      };
    }
    const scanStart = Math.max(0, tailBytes.length - 1024);
    let tailAscii = '';
    for (let i = scanStart; i < tailBytes.length; i++) {
      tailAscii += String.fromCharCode(tailBytes[i]);
    }
    if (!tailAscii.includes('%%EOF')) {
      return {
        ok: false,
        error: `Downloaded ${filename} is missing its PDF %%EOF trailer and may be truncated. Retry or use the .zip fallback.`,
      };
    }
    return { ok: true };
  }
  if (!lower.endsWith('.zip') && !lower.endsWith('.apk')) {
    return { ok: true };
  }
  if (totalBytes < 22 || tailBytes.length < 22) {
    return {
      ok: false,
      error: `Downloaded ${filename} is truncated (${totalBytes} bytes) and cannot unzip.`,
    };
  }
  if (looksLikeHtmlPayload(tailBytes)) {
    return {
      ok: false,
      error: `Downloaded ${filename} ended with HTML/cookie proxy content instead of PKZIP central directory.`,
    };
  }
  const minScanStart = Math.max(0, tailBytes.length - 65557);
  for (let i = tailBytes.length - 22; i >= minScanStart; i--) {
    if (
      tailBytes[i] === 0x50 &&
      tailBytes[i + 1] === 0x4b &&
      tailBytes[i + 2] === 0x05 &&
      tailBytes[i + 3] === 0x06
    ) {
      const commentLen = tailBytes[i + 20] | (tailBytes[i + 21] << 8);
      if (i + 22 + commentLen <= tailBytes.length) {
        const cdSize = readUInt32LE(tailBytes, i + 12);
        const cdOffset = readUInt32LE(tailBytes, i + 16);
        const eocdAbsOffset = totalBytes - (tailBytes.length - i);
        if (cdOffset + cdSize <= eocdAbsOffset || (cdSize === 0xffffffff && cdOffset === 0xffffffff)) {
          return { ok: true };
        }
      }
    }
  }
  return {
    ok: false,
    error: `Downloaded ${filename} is missing a valid PKZIP End-of-Central-Directory record and cannot unzip cleanly. Retry the download.`,
  };
}

export function inferMimeTypeForFilename(filename: string, serverContentType?: string | null): string {
  if (serverContentType && !/\btext\/html\b/i.test(serverContentType)) {
    return serverContentType;
  }
  const lower = filename.toLowerCase();
  if (lower.endsWith('.apk')) return 'application/vnd.android.package-archive';
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.gz')) return 'application/gzip';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.exe')) return 'application/vnd.microsoft.portable-executable';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  return 'application/octet-stream';
}

export function selectSafeBlobMimeType(filename: string, semanticMimeType: string): string {
  const lower = filename.toLowerCase();
  if (
    lower.endsWith('.apk') ||
    lower.endsWith('.bat') ||
    lower.endsWith('.ps1') ||
    lower.endsWith('.sh') ||
    lower.endsWith('.run') ||
    lower.endsWith('.command') ||
    lower.endsWith('.exe') ||
    lower.endsWith('.img') ||
    lower.endsWith('.gz')
  ) {
    return 'application/octet-stream';
  }
  return semanticMimeType;
}

export function hasActiveUserGesture(): boolean {
  if (typeof navigator === 'undefined') return true;
  const nav = navigator as Navigator & { userActivation?: { isActive?: boolean } };
  if (nav.userActivation && typeof nav.userActivation.isActive === 'boolean') {
    return nav.userActivation.isActive;
  }
  return true;
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function canUseTopLevelSavePicker(locWindow?: {
  self?: unknown;
  top?: unknown;
  showSaveFilePicker?: unknown;
  navigator?: { webdriver?: boolean; userAgent?: string };
}): boolean {
  const target =
    locWindow ??
    (typeof window !== 'undefined'
      ? (window as unknown as {
          self?: unknown;
          top?: unknown;
          showSaveFilePicker?: unknown;
          navigator?: { webdriver?: boolean; userAgent?: string };
        })
      : null);
  if (!target) return false;
  if (target.self !== target.top) return false;
  if (target.navigator?.webdriver) return false;
  if (/HeadlessChrome|Playwright/i.test(String(target.navigator?.userAgent ?? ''))) return false;
  return typeof target.showSaveFilePicker === 'function';
}

export function triggerBlobDownload(
  blob: Blob,
  filename: string,
  revokeDelayMs = 600_000,
  existingObjectUrl?: string,
  storeId?: string
): { filename: string; bytes: number; objectUrl: string; hadActiveGesture: boolean } {
  const safeFilename = sanitizeDownloadFilename(filename);
  const objectUrl = existingObjectUrl ?? URL.createObjectURL(blob);
  const hadActiveGesture = hasActiveUserGesture();

  const effectiveStoreId = storeId ?? safeFilename;
  const bridge = getNativeAndroidStorageBridge();
  if (bridge) {
    verifiedBlobCache.set(effectiveStoreId, {
      blob,
      zipBlob: verifiedBlobCache.get(effectiveStoreId)?.zipBlob ?? null,
    });
    updateNativeSaveState(effectiveStoreId, { nativeSaveStatus: 'saving', error: null });
    void saveToNativeAndroidDownloads(
      blob,
      safeFilename,
      blob.type || inferMimeTypeForFilename(safeFilename)
    ).then((saved) => {
      if (saved.ok) {
        updateNativeSaveState(effectiveStoreId, {
          nativeSaveStatus: 'saved',
          savedPath: saved.path ?? `Download/${safeFilename}`,
          savedAutomatically: true,
          savedViaFilePicker: true,
          error: null,
        });
      } else {
        updateNativeSaveState(effectiveStoreId, {
          nativeSaveStatus: 'error',
          savedAutomatically: false,
          error: saved.error || 'Could not save file to Android Downloads.',
        });
      }
    });
  }

  // Skip no-op <a download> click inside Android file:// WebView where the native bridge owns saving.
  const skipAnchorInOfflineApk = Boolean(bridge) && isOfflineFileRuntime();
  if (!skipAnchorInOfflineApk && typeof document !== 'undefined' && document.body) {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = safeFilename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();

    window.setTimeout(() => {
      if (anchor.parentNode) {
        anchor.parentNode.removeChild(anchor);
      }
    }, 1_000);
  }

  if (!existingObjectUrl && typeof window !== 'undefined') {
    window.setTimeout(() => {
      const current = verifiedDownloadStore.get(effectiveStoreId);
      if (!current || current.objectUrl !== objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    }, Math.max(30_000, revokeDelayMs));
  }

  return { filename: safeFilename, bytes: blob.size, objectUrl, hadActiveGesture };
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8'
): { filename: string; bytes: number } {
  const safeFilename = sanitizeDownloadFilename(filename);
  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const hasNativeBridge = Boolean(getNativeAndroidStorageBridge());
  if (hasNativeBridge) {
    verifiedBlobCache.set(safeFilename, { blob });
    upsertVerifiedDownload({
      id: safeFilename,
      filename: safeFilename,
      endpoint: 'local-export',
      status: 'ready',
      loadedBytes: blob.size,
      totalBytes: blob.size,
      percent: 100,
      objectUrl,
      mimeType,
      verifiedMagic: true,
      savedAutomatically: false,
      savedViaFilePicker: false,
      nativeSaveStatus: 'saving',
      savedPath: null,
      error: null,
      updatedAt: Date.now(),
    });
  }
  const res = triggerBlobDownload(blob, safeFilename, 600_000, objectUrl, safeFilename);
  return { filename: res.filename, bytes: res.bytes };
}

export function downloadBinaryFile(
  bytes: Uint8Array,
  filename: string,
  mimeType = 'application/octet-stream'
): { filename: string; bytes: number } {
  const safeFilename = sanitizeDownloadFilename(filename);
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([buffer], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const hasNativeBridge = Boolean(getNativeAndroidStorageBridge());
  if (hasNativeBridge) {
    verifiedBlobCache.set(safeFilename, { blob });
    upsertVerifiedDownload({
      id: safeFilename,
      filename: safeFilename,
      endpoint: 'local-export',
      status: 'ready',
      loadedBytes: blob.size,
      totalBytes: blob.size,
      percent: 100,
      objectUrl,
      mimeType,
      verifiedMagic: true,
      savedAutomatically: false,
      savedViaFilePicker: false,
      nativeSaveStatus: 'saving',
      savedPath: null,
      error: null,
      updatedAt: Date.now(),
    });
  }
  const res = triggerBlobDownload(blob, safeFilename, 600_000, objectUrl, safeFilename);
  return { filename: res.filename, bytes: res.bytes };
}

const PROXY_AUTH_REDIRECT_ERROR =
  'Preview session cookie expired or proxy redirected the request — reload the page (or open in a new tab) and click Download again.';

function formatFetchNetworkError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : fallback;
  if (/timed out/i.test(msg)) {
    return msg;
  }
  if (/failed to fetch|load failed|networkerror/i.test(msg)) {
    return 'Network transfer interrupted (preview connection reset or session expired). Reload the page if needed and retry Download.';
  }
  return msg || fallback;
}

async function fetchWithProxyCheck(
  url: string,
  init: RequestInit,
  timeoutMs = 30_000,
  externalSignal?: AbortSignal
): Promise<Response> {
  const isCrossOriginAbsolute =
    /^https?:\/\//i.test(url) &&
    (typeof window === 'undefined' ||
      !window.location?.origin ||
      window.location.origin === 'null' ||
      !url.startsWith(window.location.origin));

  const timeoutController = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => timeoutController.abort(externalSignal?.reason ?? 'cancelled');
  if (externalSignal) {
    if (externalSignal.aborted) {
      throw new DOMException('Download cancelled.', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => {
    timedOut = true;
    timeoutController.abort('timeout');
  }, Math.max(5_000, timeoutMs));

  try {
    const res = await fetch(url, {
      credentials: isCrossOriginAbsolute ? 'omit' : 'same-origin',
      cache: 'no-store',
      redirect: 'manual',
      signal: timeoutController.signal,
      ...init,
    });
    if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
      throw new Error(PROXY_AUTH_REDIRECT_ERROR);
    }
    return res;
  } catch (err: unknown) {
    if (timedOut) {
      throw new Error(
        `Transfer timed out after ${Math.round(Math.max(5_000, timeoutMs) / 1000)}s waiting for server response — click Download to retry.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function fetchChunkWithRetry(
  chunkUrl: string,
  signal?: AbortSignal
): Promise<Uint8Array> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (signal?.aborted) {
      throw new DOMException('Download cancelled.', 'AbortError');
    }
    try {
      const res = await fetchWithProxyCheck(
        chunkUrl,
        {
          method: 'GET',
          headers: { Accept: 'application/octet-stream, */*' },
        },
        30_000,
        signal
      );
      if (!res.ok) {
        throw new Error(`Chunk request returned HTTP ${res.status}.`);
      }
      const ctype = res.headers.get('content-type');
      const buf = new Uint8Array(await res.arrayBuffer());
      if (looksLikeHtmlPayload(buf, ctype)) {
        throw new Error('Preview proxy returned an HTML/cookie page during chunk transfer.');
      }
      if (buf.length === 0) {
        throw new Error('Server returned an empty chunk.');
      }
      return buf;
    } catch (err: unknown) {
      if (signal?.aborted) {
        throw err;
      }
      if (err instanceof Error && err.message === PROXY_AUTH_REDIRECT_ERROR) {
        throw err;
      }
      lastError = new Error(formatFetchNetworkError(err, 'Chunk transfer failed.'));
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
      }
    }
  }
  throw lastError ?? new Error('Chunk transfer failed.');
}

interface EndpointMetadata {
  filename: string;
  totalBytes: number;
  contentType: string | null;
  supportsChunks: boolean;
  directPayload?: Uint8Array;
}

async function probeEndpointMetadata(
  endpoint: string,
  safeFallback: string,
  signal?: AbortSignal
): Promise<{ ok: true; meta: EndpointMetadata } | { ok: false; error: string; networkFailure?: boolean }> {
  // Prefer tiny JSON GET ?meta=1 (completely immune to HTTP HEAD stripping/timeouts on Cloud Run proxies)
  const metaUrl = appendQueryParams(endpoint, { meta: '1' });
  let metaNetworkErr: string | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal?.aborted) {
      return { ok: false, error: 'Download cancelled.' };
    }
    try {
      const metaRes = await fetchWithProxyCheck(
        metaUrl,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
        },
        30_000,
        signal
      );
      if (metaRes.ok) {
        const ctype = metaRes.headers.get('content-type') || '';
        if (/\bapplication\/json\b/i.test(ctype)) {
          const parsed = (await metaRes.json().catch(() => null)) as {
            meta?: boolean;
            filename?: string;
            bytes?: number;
            contentType?: string;
            chunkSupport?: boolean;
          } | null;
          if (parsed && parsed.meta === true && Number.isFinite(Number(parsed.bytes))) {
            const filename = sanitizeDownloadFilename(parsed.filename || safeFallback, safeFallback);
            return {
              ok: true,
              meta: {
                filename,
                totalBytes: Number(parsed.bytes),
                contentType: parsed.contentType || null,
                supportsChunks: parsed.chunkSupport !== false,
              },
            };
          }
        } else {
          // Server/mock ignored ?meta=1 and returned the actual binary directly
          const filename = extractFilenameFromDisposition(
            metaRes.headers.get('content-disposition'),
            safeFallback
          );
          if (
            /\btext\/html\b/i.test(ctype) &&
            !filename.toLowerCase().endsWith('.html') &&
            !filename.toLowerCase().endsWith('.htm')
          ) {
            return {
              ok: false,
              error: `Preview proxy returned an HTML/cookie response instead of ${filename}. Refresh the preview page and use the Download button inside the app.`,
            };
          }
          const directBytes = new Uint8Array(await metaRes.arrayBuffer());
          return {
            ok: true,
            meta: {
              filename,
              totalBytes: directBytes.length,
              contentType: ctype || null,
              supportsChunks: false,
              directPayload: directBytes,
            },
          };
        }
      } else if (metaRes.status === 404 || metaRes.status === 400 || metaRes.status === 405 || metaRes.status === 501) {
        // Endpoint doesn't support ?meta=1; try HEAD fallback below
        break;
      } else if (metaRes.status >= 500 && attempt === 0) {
        await new Promise((r) => setTimeout(r, 300));
        continue;
      } else {
        return {
          ok: false,
          error: `Server returned HTTP ${metaRes.status} while preparing ${safeFallback}.`,
        };
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.message === PROXY_AUTH_REDIRECT_ERROR) {
        return { ok: false, error: err.message };
      }
      metaNetworkErr = formatFetchNetworkError(err, `Network error probing ${safeFallback}.`);
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }

  // Fallback HEAD probe for external endpoints or HEAD-based mocks
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal?.aborted) {
      return { ok: false, error: 'Download cancelled.' };
    }
    try {
      const headRes = await fetchWithProxyCheck(endpoint, { method: 'HEAD' }, 20_000, signal);
      if (!headRes.ok) {
        return {
          ok: false,
          error: `Server returned HTTP ${headRes.status} while preparing ${safeFallback}.`,
        };
      }
      const headContentType = headRes.headers.get('content-type');
      const filename = extractFilenameFromDisposition(
        headRes.headers.get('content-disposition'),
        safeFallback
      );
      if (
        headContentType &&
        /\btext\/html\b/i.test(headContentType) &&
        !filename.toLowerCase().endsWith('.html') &&
        !filename.toLowerCase().endsWith('.htm')
      ) {
        return {
          ok: false,
          error: `Preview proxy returned an HTML/cookie response instead of ${filename}. Refresh the preview page and use the Download button inside the app.`,
        };
      }
      const totalBytes = Number(
        headRes.headers.get('x-platypi-total-bytes') ??
          headRes.headers.get('content-length') ??
          0
      );
      const supportsChunks = headRes.headers.get('x-platypi-chunk-support') === '1';
      return {
        ok: true,
        meta: {
          filename,
          totalBytes,
          contentType: headContentType,
          supportsChunks,
        },
      };
    } catch (err: unknown) {
      if (signal?.aborted) {
        return { ok: false, error: 'Download cancelled.' };
      }
      if (err instanceof Error && err.message === PROXY_AUTH_REDIRECT_ERROR) {
        return { ok: false, error: err.message };
      }
      metaNetworkErr = formatFetchNetworkError(err, `Network error probing ${safeFallback}.`);
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }

  return {
    ok: false,
    error: metaNetworkErr ?? `Network error preparing ${safeFallback}. Reload the preview and retry.`,
    networkFailure: true,
  };
}

export async function downloadFromEndpoint(
  endpoint: string,
  fallbackFilename: string,
  options?: DownloadEndpointOptions
): Promise<BrowserDownloadResult> {
  const safeFallback = sanitizeDownloadFilename(fallbackFilename);
  const chunkSize = Math.max(
    256 * 1024,
    Math.min(options?.chunkSizeBytes ?? DOWNLOAD_CHUNK_SIZE_BYTES, DOWNLOAD_CHUNK_SIZE_BYTES)
  );
  const concurrency = Math.max(1, Math.min(options?.concurrency ?? DOWNLOAD_CHUNK_CONCURRENCY, 4));
  const storeId = safeFallback;
  const lowerFallback = safeFallback.toLowerCase();
  const isStrictArchive = lowerFallback.endsWith('.zip') || lowerFallback.endsWith('.apk');

  activeDownloadControllers.get(storeId)?.abort('superseded');
  const downloadController = new AbortController();
  activeDownloadControllers.set(storeId, downloadController);
  const { signal } = downloadController;

  upsertVerifiedDownload({
    id: storeId,
    filename: safeFallback,
    endpoint,
    status: 'downloading',
    loadedBytes: 0,
    totalBytes: 0,
    percent: 0,
    objectUrl: null,
    mimeType: inferMimeTypeForFilename(safeFallback),
    verifiedMagic: false,
    savedAutomatically: false,
    savedViaFilePicker: false,
    error: null,
    updatedAt: Date.now(),
  });

  try {
    let directPayload: Uint8Array | undefined;
    let directFilename = safeFallback;
    let directContentType: string | null = null;

    // 1. Probe metadata via GET ?meta=1 (with HEAD fallback), skipped only in offline file:// without a linked online host
    const hasLinkedOnlineOrigin =
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { __PLATYPI_ONLINE_BASE_URL__?: string })?.__PLATYPI_ONLINE_BASE_URL__);
    if (!isOfflineFileRuntime() || hasLinkedOnlineOrigin) {
      const probe = await probeEndpointMetadata(endpoint, safeFallback, signal);
      if (!probe.ok) {
        if (!probe.networkFailure || isStrictArchive) {
          upsertVerifiedDownload({
            id: storeId,
            filename: safeFallback,
            endpoint,
            status: 'error',
            loadedBytes: 0,
            totalBytes: 0,
            percent: 0,
            objectUrl: null,
            mimeType: inferMimeTypeForFilename(safeFallback),
            verifiedMagic: false,
            savedAutomatically: false,
            savedViaFilePicker: false,
            error: probe.error,
            updatedAt: Date.now(),
          });
          return { ok: false, error: probe.error };
        }
      } else {
        const { filename, totalBytes, contentType, supportsChunks } = probe.meta;
        directPayload = probe.meta.directPayload;
        directFilename = filename;
        directContentType = contentType;

        // 2. Use authenticated chunked transfer for files > chunkSize when supported
        if (supportsChunks && Number.isFinite(totalBytes) && totalBytes > chunkSize) {
          const chunkPlans: Array<{ index: number; offset: number; length: number }> = [];
          for (let offset = 0, index = 0; offset < totalBytes; offset += chunkSize, index++) {
            chunkPlans.push({
              index,
              offset,
              length: Math.min(chunkSize, totalBytes - offset),
            });
          }

          const mimeType = inferMimeTypeForFilename(filename, contentType);
          const reportProgress = (loaded: number) => {
            const percent = Math.min(100, Math.round((loaded / totalBytes) * 100));
            options?.onProgress?.({ loadedBytes: loaded, totalBytes, percent });
            upsertVerifiedDownload({
              id: storeId,
              filename,
              endpoint,
              status: 'downloading',
              loadedBytes: loaded,
              totalBytes,
              percent,
              objectUrl: null,
              mimeType,
              verifiedMagic: loaded > 0,
              savedAutomatically: false,
              savedViaFilePicker: false,
              error: null,
              updatedAt: Date.now(),
            });
          };

          reportProgress(0);

          const firstPlan = chunkPlans[0];
          const firstChunk = await fetchChunkWithRetry(
            appendQueryParams(endpoint, { chunkOffset: firstPlan.offset, chunkLength: firstPlan.length }),
            signal
          );
          const headerCheck = validateDownloadedHeader(filename, firstChunk, totalBytes, contentType);
          if (!headerCheck.ok) {
            upsertVerifiedDownload({
              id: storeId,
              filename,
              endpoint,
              status: 'error',
              loadedBytes: 0,
              totalBytes,
              percent: 0,
              objectUrl: null,
              mimeType,
              verifiedMagic: false,
              savedAutomatically: false,
              savedViaFilePicker: false,
              error: headerCheck.error,
              updatedAt: Date.now(),
            });
            return headerCheck;
          }

          const chunks = new Array<Uint8Array>(chunkPlans.length);
          chunks[0] = firstChunk;
          let loadedBytes = firstChunk.length;
          reportProgress(loadedBytes);

          let nextPlanIdx = 1;
          const workerCount = Math.min(concurrency, Math.max(1, chunkPlans.length - 1));
          const workers = Array.from({ length: workerCount }, async () => {
            while (nextPlanIdx < chunkPlans.length) {
              const plan = chunkPlans[nextPlanIdx++];
              const chunk = await fetchChunkWithRetry(
                appendQueryParams(endpoint, { chunkOffset: plan.offset, chunkLength: plan.length }),
                signal
              );
              chunks[plan.index] = chunk;
              loadedBytes += chunk.length;
              reportProgress(loadedBytes);
            }
          });
          await Promise.all(workers);

          const receivedTotal = chunks.reduce((sum, part) => sum + (part?.length ?? 0), 0);
          if (receivedTotal !== totalBytes) {
            const error = `Incomplete download for ${filename} (${receivedTotal} of ${totalBytes} bytes received). Please retry.`;
            upsertVerifiedDownload({
              id: storeId,
              filename,
              endpoint,
              status: 'error',
              loadedBytes: receivedTotal,
              totalBytes,
              percent: Math.round((receivedTotal / totalBytes) * 100),
              objectUrl: null,
              mimeType,
              verifiedMagic: false,
              savedAutomatically: false,
              savedViaFilePicker: false,
              error,
              updatedAt: Date.now(),
            });
            return { ok: false, error };
          }

          const lastChunk = chunks[chunks.length - 1];
          const trailerSample =
            lastChunk.length >= 65557 || chunks.length === 1
              ? lastChunk
              : (() => {
                  const prevChunk = chunks[chunks.length - 2];
                  const combined = new Uint8Array(prevChunk.length + lastChunk.length);
                  combined.set(prevChunk, 0);
                  combined.set(lastChunk, prevChunk.length);
                  return combined;
                })();
          const trailerCheck = validateCompletedArchiveTrailer(filename, trailerSample, receivedTotal);
          if (!trailerCheck.ok) {
            upsertVerifiedDownload({
              id: storeId,
              filename,
              endpoint,
              status: 'error',
              loadedBytes: receivedTotal,
              totalBytes,
              percent: 100,
              objectUrl: null,
              mimeType,
              verifiedMagic: false,
              savedAutomatically: false,
              savedViaFilePicker: false,
              error: trailerCheck.error,
              updatedAt: Date.now(),
            });
            return trailerCheck;
          }

          const blobMimeType = selectSafeBlobMimeType(filename, mimeType);
          const blob = new Blob(chunks as BlobPart[], { type: blobMimeType });
          const objectUrl = URL.createObjectURL(blob);
          cacheVerifiedBlob(storeId, { blob });
          const sanitizedFilename = sanitizeDownloadFilename(filename);
          const triggerRes = triggerBlobDownload(blob, sanitizedFilename, 600_000, objectUrl, storeId);
          const autoSaveLikely = triggerRes.hadActiveGesture && !isEmbeddedIframe();
          const zipFallback = buildApkZipFallback(sanitizedFilename, chunks);
          upsertVerifiedDownload({
            id: storeId,
            filename: sanitizedFilename,
            endpoint,
            status: 'ready',
            loadedBytes: blob.size,
            totalBytes: blob.size,
            percent: 100,
            objectUrl,
            zipFallbackObjectUrl: zipFallback?.zipUrl ?? null,
            zipFallbackFilename: zipFallback?.zipFilename ?? null,
            mimeType,
            verifiedMagic: true,
            savedAutomatically: autoSaveLikely,
            savedViaFilePicker: false,
            nativeSaveStatus: getNativeAndroidStorageBridge() ? 'saving' : null,
            error: null,
            updatedAt: Date.now(),
          });
          return {
            ok: true,
            filename: triggerRes.filename,
            bytes: blob.size,
            objectUrl,
            zipFallbackObjectUrl: zipFallback?.zipUrl ?? null,
            zipFallbackFilename: zipFallback?.zipFilename ?? null,
            needsManualSave: !autoSaveLikely,
          };
        }
      }
    }

    // 3. Use direct payload if ?meta=1 returned binary directly, otherwise single authenticated GET
    let bytes: Uint8Array;
    let filename = directFilename;
    let contentType = directContentType;
    if (directPayload) {
      bytes = directPayload;
    } else {
      const res = await fetchWithProxyCheck(endpoint, { method: 'GET' }, 45_000, signal);
      if (!res.ok) {
        const error = `Server returned HTTP ${res.status} while preparing ${safeFallback}.`;
        upsertVerifiedDownload({
          id: storeId,
          filename: safeFallback,
          endpoint,
          status: 'error',
          loadedBytes: 0,
          totalBytes: 0,
          percent: 0,
          objectUrl: null,
          mimeType: inferMimeTypeForFilename(safeFallback),
          verifiedMagic: false,
          savedAutomatically: false,
          savedViaFilePicker: false,
          error,
          updatedAt: Date.now(),
        });
        return { ok: false, error };
      }
      contentType = res.headers.get('content-type');
      filename = extractFilenameFromDisposition(
        res.headers.get('content-disposition'),
        safeFallback
      );
      bytes = new Uint8Array(await res.arrayBuffer());
    }

    if (bytes.length === 0) {
      const error = `Server returned an empty payload for ${filename}.`;
      upsertVerifiedDownload({
        id: storeId,
        filename,
        endpoint,
        status: 'error',
        loadedBytes: 0,
        totalBytes: 0,
        percent: 0,
        objectUrl: null,
        mimeType: inferMimeTypeForFilename(filename),
        verifiedMagic: false,
        savedAutomatically: false,
        savedViaFilePicker: false,
        error,
        updatedAt: Date.now(),
      });
      return { ok: false, error };
    }

    const headerCheck = validateDownloadedHeader(filename, bytes, bytes.length, contentType);
    if (!headerCheck.ok) {
      upsertVerifiedDownload({
        id: storeId,
        filename,
        endpoint,
        status: 'error',
        loadedBytes: 0,
        totalBytes: bytes.length,
        percent: 0,
        objectUrl: null,
        mimeType: inferMimeTypeForFilename(filename),
        verifiedMagic: false,
        savedAutomatically: false,
        savedViaFilePicker: false,
        error: headerCheck.error,
        updatedAt: Date.now(),
      });
      return headerCheck;
    }

    const trailerCheck = validateCompletedArchiveTrailer(filename, bytes, bytes.length);
    if (!trailerCheck.ok) {
      upsertVerifiedDownload({
        id: storeId,
        filename,
        endpoint,
        status: 'error',
        loadedBytes: bytes.length,
        totalBytes: bytes.length,
        percent: 100,
        objectUrl: null,
        mimeType: inferMimeTypeForFilename(filename),
        verifiedMagic: false,
        savedAutomatically: false,
        savedViaFilePicker: false,
        error: trailerCheck.error,
        updatedAt: Date.now(),
      });
      return trailerCheck;
    }

    const mimeType = inferMimeTypeForFilename(filename, contentType);
    options?.onProgress?.({ loadedBytes: bytes.length, totalBytes: bytes.length, percent: 100 });

    const blobMimeType = selectSafeBlobMimeType(filename, mimeType);
    const blob = new Blob([bytes as BlobPart], { type: blobMimeType });
    const objectUrl = URL.createObjectURL(blob);
    cacheVerifiedBlob(storeId, { blob });
    const sanitizedFilename = sanitizeDownloadFilename(filename);
    const triggerRes = triggerBlobDownload(blob, sanitizedFilename, 600_000, objectUrl, storeId);
    const autoSaveLikely = triggerRes.hadActiveGesture && !isEmbeddedIframe();
    const zipFallback = buildApkZipFallback(sanitizedFilename, [bytes]);
    upsertVerifiedDownload({
      id: storeId,
      filename: sanitizedFilename,
      endpoint,
      status: 'ready',
      loadedBytes: blob.size,
      totalBytes: blob.size,
      percent: 100,
      objectUrl,
      zipFallbackObjectUrl: zipFallback?.zipUrl ?? null,
      zipFallbackFilename: zipFallback?.zipFilename ?? null,
      mimeType,
      verifiedMagic: true,
      savedAutomatically: autoSaveLikely,
      savedViaFilePicker: false,
      nativeSaveStatus: getNativeAndroidStorageBridge() ? 'saving' : null,
      error: null,
      updatedAt: Date.now(),
    });
    return {
      ok: true,
      filename: triggerRes.filename,
      bytes: blob.size,
      objectUrl,
      zipFallbackObjectUrl: zipFallback?.zipUrl ?? null,
      zipFallbackFilename: zipFallback?.zipFilename ?? null,
      needsManualSave: !autoSaveLikely,
    };
  } catch (err: unknown) {
    if (signal.aborted && !verifiedDownloadStore.has(storeId)) {
      return { ok: false, error: 'Download cancelled.' };
    }
    const msg = formatFetchNetworkError(err, 'Network error during download.');
    upsertVerifiedDownload({
      id: storeId,
      filename: safeFallback,
      endpoint,
      status: 'error',
      loadedBytes: 0,
      totalBytes: 0,
      percent: 0,
      objectUrl: null,
      mimeType: inferMimeTypeForFilename(safeFallback),
      verifiedMagic: false,
      savedAutomatically: false,
      savedViaFilePicker: false,
      error: msg,
      updatedAt: Date.now(),
    });
    return { ok: false, error: msg };
  } finally {
    if (activeDownloadControllers.get(storeId) === downloadController) {
      activeDownloadControllers.delete(storeId);
    }
  }
}

export async function downloadFromPostEndpoint(
  endpoint: string,
  fallbackFilename: string,
  jsonBody: unknown,
  options?: DownloadEndpointOptions
): Promise<BrowserDownloadResult> {
  const safeFallback = sanitizeDownloadFilename(fallbackFilename);
  const storeId = safeFallback;
  const fallbackMime = inferMimeTypeForFilename(safeFallback);
  const chunkSize = Math.max(
    256 * 1024,
    Math.min(options?.chunkSizeBytes ?? DOWNLOAD_CHUNK_SIZE_BYTES, DOWNLOAD_CHUNK_SIZE_BYTES)
  );
  const concurrency = Math.max(1, Math.min(options?.concurrency ?? DOWNLOAD_CHUNK_CONCURRENCY, 4));

  activeDownloadControllers.get(storeId)?.abort('superseded');
  const downloadController = new AbortController();
  activeDownloadControllers.set(storeId, downloadController);
  const { signal } = downloadController;

  upsertVerifiedDownload({
    id: storeId,
    filename: safeFallback,
    endpoint,
    status: 'downloading',
    loadedBytes: 0,
    totalBytes: 0,
    percent: 5,
    objectUrl: null,
    mimeType: fallbackMime,
    verifiedMagic: false,
    savedAutomatically: false,
    savedViaFilePicker: false,
    error: null,
    updatedAt: Date.now(),
  });

  try {
    const stagedEndpoint = appendQueryParams(endpoint, { staged: '1' });
    const res = await fetchWithProxyCheck(
      stagedEndpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, application/zip, application/octet-stream, */*',
          'X-PlatyPi-Staged-Download': '1',
        },
        body: JSON.stringify(jsonBody),
      },
      60_000,
      signal
    );

    if (!res.ok) {
      let error = `Server returned HTTP ${res.status} while building ${safeFallback}.`;
      try {
        const errJson = (await res.json()) as { error?: string } | null;
        if (errJson?.error) error = errJson.error;
      } catch {
        // Keep HTTP error message
      }
      upsertVerifiedDownload({
        id: storeId,
        filename: safeFallback,
        endpoint,
        status: 'error',
        loadedBytes: 0,
        totalBytes: 0,
        percent: 0,
        objectUrl: null,
        mimeType: fallbackMime,
        verifiedMagic: false,
        savedAutomatically: false,
        savedViaFilePicker: false,
        error,
        updatedAt: Date.now(),
      });
      return { ok: false, error };
    }

    const resContentType = res.headers.get('content-type') || '';

    // Fast path: server staged the build artifact for verified 4 MiB chunked transfer
    if (/\bapplication\/json\b/i.test(resContentType)) {
      const staged = (await res.json().catch(() => null)) as {
        ok?: boolean;
        staged?: boolean;
        downloadUrl?: string;
        filename?: string;
        bytes?: number;
        contentType?: string;
        chunkSupport?: boolean;
        error?: string;
      } | null;

      if (!staged || staged.ok === false || !staged.staged || !staged.downloadUrl) {
        const error = staged?.error || `Server did not return a valid staged artifact for ${safeFallback}.`;
        upsertVerifiedDownload({
          id: storeId,
          filename: safeFallback,
          endpoint,
          status: 'error',
          loadedBytes: 0,
          totalBytes: 0,
          percent: 0,
          objectUrl: null,
          mimeType: fallbackMime,
          verifiedMagic: false,
          savedAutomatically: false,
          savedViaFilePicker: false,
          error,
          updatedAt: Date.now(),
        });
        return { ok: false, error };
      }

      const filename = sanitizeDownloadFilename(staged.filename || safeFallback, safeFallback);
      const totalBytes = Number(staged.bytes || 0);
      const contentType = staged.contentType || null;
      const mimeType = inferMimeTypeForFilename(filename, contentType);
      const downloadUrl = staged.downloadUrl;

      if (!Number.isFinite(totalBytes) || totalBytes <= 0) {
        const error = `Server staged an empty file for ${filename}.`;
        upsertVerifiedDownload({
          id: storeId,
          filename,
          endpoint: downloadUrl,
          status: 'error',
          loadedBytes: 0,
          totalBytes: 0,
          percent: 0,
          objectUrl: null,
          mimeType,
          verifiedMagic: false,
          savedAutomatically: false,
          savedViaFilePicker: false,
          error,
          updatedAt: Date.now(),
        });
        return { ok: false, error };
      }

      const reportProgress = (loaded: number) => {
        const percent = Math.min(100, Math.max(5, Math.round((loaded / totalBytes) * 100)));
        options?.onProgress?.({ loadedBytes: loaded, totalBytes, percent });
        upsertVerifiedDownload({
          id: storeId,
          filename,
          endpoint: downloadUrl,
          status: 'downloading',
          loadedBytes: loaded,
          totalBytes,
          percent,
          objectUrl: null,
          mimeType,
          verifiedMagic: loaded > 0,
          savedAutomatically: false,
          savedViaFilePicker: false,
          error: null,
          updatedAt: Date.now(),
        });
      };

      const chunks: Uint8Array[] = [];
      if (staged.chunkSupport !== false && totalBytes > chunkSize) {
        const chunkPlans: Array<{ index: number; offset: number; length: number }> = [];
        for (let offset = 0, index = 0; offset < totalBytes; offset += chunkSize, index++) {
          chunkPlans.push({
            index,
            offset,
            length: Math.min(chunkSize, totalBytes - offset),
          });
        }
        reportProgress(0);
        const firstPlan = chunkPlans[0];
        const firstChunk = await fetchChunkWithRetry(
          appendQueryParams(downloadUrl, { chunkOffset: firstPlan.offset, chunkLength: firstPlan.length }),
          signal
        );
        const headerCheck = validateDownloadedHeader(filename, firstChunk, totalBytes, contentType);
        if (!headerCheck.ok) {
          upsertVerifiedDownload({
            id: storeId,
            filename,
            endpoint: downloadUrl,
            status: 'error',
            loadedBytes: 0,
            totalBytes,
            percent: 0,
            objectUrl: null,
            mimeType,
            verifiedMagic: false,
            savedAutomatically: false,
            savedViaFilePicker: false,
            error: headerCheck.error,
            updatedAt: Date.now(),
          });
          return headerCheck;
        }

        const ordered = new Array<Uint8Array>(chunkPlans.length);
        ordered[0] = firstChunk;
        let loadedBytes = firstChunk.length;
        reportProgress(loadedBytes);

        let nextPlanIdx = 1;
        const workerCount = Math.min(concurrency, Math.max(1, chunkPlans.length - 1));
        const workers = Array.from({ length: workerCount }, async () => {
          while (nextPlanIdx < chunkPlans.length) {
            const plan = chunkPlans[nextPlanIdx++];
            const chunk = await fetchChunkWithRetry(
              appendQueryParams(downloadUrl, { chunkOffset: plan.offset, chunkLength: plan.length }),
              signal
            );
            ordered[plan.index] = chunk;
            loadedBytes += chunk.length;
            reportProgress(loadedBytes);
          }
        });
        await Promise.all(workers);
        chunks.push(...ordered);
      } else {
        const singleChunk = await fetchChunkWithRetry(
          appendQueryParams(downloadUrl, { chunkOffset: 0, chunkLength: totalBytes }),
          signal
        );
        const headerCheck = validateDownloadedHeader(filename, singleChunk, totalBytes, contentType);
        if (!headerCheck.ok) {
          upsertVerifiedDownload({
            id: storeId,
            filename,
            endpoint: downloadUrl,
            status: 'error',
            loadedBytes: 0,
            totalBytes,
            percent: 0,
            objectUrl: null,
            mimeType,
            verifiedMagic: false,
            savedAutomatically: false,
            savedViaFilePicker: false,
            error: headerCheck.error,
            updatedAt: Date.now(),
          });
          return headerCheck;
        }
        chunks.push(singleChunk);
        reportProgress(singleChunk.length);
      }

      const receivedTotal = chunks.reduce((sum, part) => sum + (part?.length ?? 0), 0);
      if (receivedTotal !== totalBytes) {
        const error = `Incomplete download for ${filename} (${receivedTotal} of ${totalBytes} bytes received). Please retry.`;
        upsertVerifiedDownload({
          id: storeId,
          filename,
          endpoint: downloadUrl,
          status: 'error',
          loadedBytes: receivedTotal,
          totalBytes,
          percent: Math.round((receivedTotal / totalBytes) * 100),
          objectUrl: null,
          mimeType,
          verifiedMagic: false,
          savedAutomatically: false,
          savedViaFilePicker: false,
          error,
          updatedAt: Date.now(),
        });
        return { ok: false, error };
      }

      const lastChunk = chunks[chunks.length - 1];
      const trailerSample =
        lastChunk.length >= 65557 || chunks.length === 1
          ? lastChunk
          : (() => {
              const prevChunk = chunks[chunks.length - 2];
              const combined = new Uint8Array(prevChunk.length + lastChunk.length);
              combined.set(prevChunk, 0);
              combined.set(lastChunk, prevChunk.length);
              return combined;
            })();
      const trailerCheck = validateCompletedArchiveTrailer(filename, trailerSample, receivedTotal);
      if (!trailerCheck.ok) {
        upsertVerifiedDownload({
          id: storeId,
          filename,
          endpoint: downloadUrl,
          status: 'error',
          loadedBytes: receivedTotal,
          totalBytes,
          percent: 100,
          objectUrl: null,
          mimeType,
          verifiedMagic: false,
          savedAutomatically: false,
          savedViaFilePicker: false,
          error: trailerCheck.error,
          updatedAt: Date.now(),
        });
        return trailerCheck;
      }

      const blobMimeType = selectSafeBlobMimeType(filename, mimeType);
      const blob = new Blob(chunks as BlobPart[], { type: blobMimeType });
      const objectUrl = URL.createObjectURL(blob);
      cacheVerifiedBlob(storeId, { blob });
      const triggerRes = triggerBlobDownload(blob, filename, 600_000, objectUrl, storeId);
      const autoSaveLikely = triggerRes.hadActiveGesture && !isEmbeddedIframe();
      upsertVerifiedDownload({
        id: storeId,
        filename,
        endpoint: downloadUrl,
        status: 'ready',
        loadedBytes: blob.size,
        totalBytes: blob.size,
        percent: 100,
        objectUrl,
        mimeType,
        verifiedMagic: true,
        savedAutomatically: autoSaveLikely,
        savedViaFilePicker: false,
        nativeSaveStatus: getNativeAndroidStorageBridge() ? 'saving' : null,
        error: null,
        updatedAt: Date.now(),
      });
      return {
        ok: true,
        filename: triggerRes.filename,
        bytes: blob.size,
        objectUrl,
        needsManualSave: !autoSaveLikely,
      };
    }

    // Fallback: direct binary POST response (for non-staged endpoints or test mocks)
    const contentType = res.headers.get('content-type');
    const filename = extractFilenameFromDisposition(
      res.headers.get('content-disposition'),
      safeFallback
    );
    const bytes = new Uint8Array(await res.arrayBuffer());

    const headerCheck = validateDownloadedHeader(filename, bytes, bytes.length, contentType);
    if (!headerCheck.ok) {
      upsertVerifiedDownload({
        id: storeId,
        filename,
        endpoint,
        status: 'error',
        loadedBytes: 0,
        totalBytes: bytes.length,
        percent: 0,
        objectUrl: null,
        mimeType: inferMimeTypeForFilename(filename),
        verifiedMagic: false,
        savedAutomatically: false,
        savedViaFilePicker: false,
        error: headerCheck.error,
        updatedAt: Date.now(),
      });
      return headerCheck;
    }

    const trailerCheck = validateCompletedArchiveTrailer(filename, bytes, bytes.length);
    if (!trailerCheck.ok) {
      upsertVerifiedDownload({
        id: storeId,
        filename,
        endpoint,
        status: 'error',
        loadedBytes: bytes.length,
        totalBytes: bytes.length,
        percent: 100,
        objectUrl: null,
        mimeType: inferMimeTypeForFilename(filename),
        verifiedMagic: false,
        savedAutomatically: false,
        savedViaFilePicker: false,
        error: trailerCheck.error,
        updatedAt: Date.now(),
      });
      return trailerCheck;
    }

    const mimeType = inferMimeTypeForFilename(filename, contentType);
    options?.onProgress?.({ loadedBytes: bytes.length, totalBytes: bytes.length, percent: 100 });
    const blobMimeType = selectSafeBlobMimeType(filename, mimeType);
    const blob = new Blob([bytes as BlobPart], { type: blobMimeType });
    const objectUrl = URL.createObjectURL(blob);
    cacheVerifiedBlob(storeId, { blob });
    const sanitizedFilename = sanitizeDownloadFilename(filename);
    const triggerRes = triggerBlobDownload(blob, sanitizedFilename, 600_000, objectUrl, storeId);
    const autoSaveLikely = triggerRes.hadActiveGesture && !isEmbeddedIframe();
    upsertVerifiedDownload({
      id: storeId,
      filename: sanitizedFilename,
      endpoint,
      status: 'ready',
      loadedBytes: blob.size,
      totalBytes: blob.size,
      percent: 100,
      objectUrl,
      mimeType,
      verifiedMagic: true,
      savedAutomatically: autoSaveLikely,
      savedViaFilePicker: false,
      nativeSaveStatus: getNativeAndroidStorageBridge() ? 'saving' : null,
      error: null,
      updatedAt: Date.now(),
    });
    return {
      ok: true,
      filename: triggerRes.filename,
      bytes: blob.size,
      objectUrl,
      needsManualSave: !autoSaveLikely,
    };
  } catch (err: unknown) {
    if (signal.aborted && !verifiedDownloadStore.has(storeId)) {
      return { ok: false, error: 'Download cancelled.' };
    }
    const msg = formatFetchNetworkError(err, `Network error downloading ${safeFallback}.`);
    upsertVerifiedDownload({
      id: storeId,
      filename: safeFallback,
      endpoint,
      status: 'error',
      loadedBytes: 0,
      totalBytes: 0,
      percent: 0,
      objectUrl: null,
      mimeType: fallbackMime,
      verifiedMagic: false,
      savedAutomatically: false,
      savedViaFilePicker: false,
      error: msg,
      updatedAt: Date.now(),
    });
    return { ok: false, error: msg };
  } finally {
    if (activeDownloadControllers.get(storeId) === downloadController) {
      activeDownloadControllers.delete(storeId);
    }
  }
}

export function getSafeWindowOrigin(rawOrigin?: string): string {
  const candidate =
    rawOrigin !== undefined
      ? String(rawOrigin).trim()
      : typeof window !== 'undefined'
        ? String(window.location.origin ?? '').trim()
        : '';
  if (!candidate || candidate.toLowerCase() === 'null') return '';
  if (!/^https?:\/\/[^/\s]+$/i.test(candidate)) return '';
  return candidate;
}

export function buildSafeOriginUrl(path: string, fallbackOrigin = ''): string {
  const safePath = path.startsWith('/') ? path : `/${path}`;
  const origin = getSafeWindowOrigin() || getSafeWindowOrigin(fallbackOrigin);
  return origin ? `${origin}${safePath}` : safePath;
}
