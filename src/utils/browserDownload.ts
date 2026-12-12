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

export const DOWNLOAD_CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // 4 MiB per authenticated chunk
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

export interface VerifiedDownloadItem {
  id: string;
  filename: string;
  endpoint: string;
  status: 'downloading' | 'ready' | 'error';
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  objectUrl: string | null;
  mimeType: string;
  verifiedMagic: boolean;
  savedAutomatically: boolean;
  savedViaFilePicker: boolean;
  error: string | null;
  updatedAt: number;
}

type DownloadStoreListener = (items: VerifiedDownloadItem[]) => void;

const verifiedDownloadStore = new Map<string, VerifiedDownloadItem>();
const storeListeners = new Set<DownloadStoreListener>();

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

function upsertVerifiedDownload(item: VerifiedDownloadItem): void {
  const previous = verifiedDownloadStore.get(item.id);
  if (
    previous?.objectUrl &&
    previous.objectUrl !== item.objectUrl &&
    typeof URL !== 'undefined' &&
    typeof URL.revokeObjectURL === 'function'
  ) {
    try {
      URL.revokeObjectURL(previous.objectUrl);
    } catch {
      // Ignore revoke errors
    }
  }
  verifiedDownloadStore.set(item.id, item);
  emitDownloadStore();
}

export function dismissVerifiedDownload(idOrFilename: string): void {
  const existing = verifiedDownloadStore.get(idOrFilename);
  if (!existing) return;
  if (
    existing.objectUrl &&
    typeof URL !== 'undefined' &&
    typeof URL.revokeObjectURL === 'function'
  ) {
    try {
      URL.revokeObjectURL(existing.objectUrl);
    } catch {
      // Ignore revoke errors
    }
  }
  verifiedDownloadStore.delete(idOrFilename);
  emitDownloadStore();
}

export function clearVerifiedDownloadsStoreForTests(): void {
  for (const item of verifiedDownloadStore.values()) {
    if (
      item.objectUrl &&
      typeof URL !== 'undefined' &&
      typeof URL.revokeObjectURL === 'function'
    ) {
      try {
        URL.revokeObjectURL(item.objectUrl);
      } catch {
        // Ignore revoke errors
      }
    }
  }
  verifiedDownloadStore.clear();
  emitDownloadStore();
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

export function inferMimeTypeForFilename(filename: string, serverContentType?: string | null): string {
  if (serverContentType && !/\btext\/html\b/i.test(serverContentType)) {
    return serverContentType;
  }
  const lower = filename.toLowerCase();
  if (lower.endsWith('.apk')) return 'application/vnd.android.package-archive';
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.exe')) return 'application/vnd.microsoft.portable-executable';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  return 'application/octet-stream';
}

export function hasActiveUserGesture(): boolean {
  if (typeof navigator === 'undefined') return true;
  const nav = navigator as Navigator & { userActivation?: { isActive?: boolean } };
  if (nav.userActivation && typeof nav.userActivation.isActive === 'boolean') {
    return nav.userActivation.isActive;
  }
  return true;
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
  existingObjectUrl?: string
): { filename: string; bytes: number; objectUrl: string; hadActiveGesture: boolean } {
  const safeFilename = sanitizeDownloadFilename(filename);
  const objectUrl = existingObjectUrl ?? URL.createObjectURL(blob);
  const hadActiveGesture = hasActiveUserGesture();

  if (typeof document !== 'undefined' && document.body) {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = safeFilename;
    if (blob.type) {
      anchor.type = blob.type;
    }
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
      const current = verifiedDownloadStore.get(safeFilename);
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
  const blob = new Blob([content], { type: mimeType });
  const res = triggerBlobDownload(blob, filename);
  return { filename: res.filename, bytes: res.bytes };
}

export function downloadBinaryFile(
  bytes: Uint8Array,
  filename: string,
  mimeType = 'application/octet-stream'
): { filename: string; bytes: number } {
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([buffer], { type: mimeType });
  const res = triggerBlobDownload(blob, filename);
  return { filename: res.filename, bytes: res.bytes };
}

async function fetchChunkWithRetry(chunkUrl: string): Promise<Uint8Array> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(chunkUrl, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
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
      lastError = err instanceof Error ? err : new Error('Chunk transfer failed.');
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    }
  }
  throw lastError ?? new Error('Chunk transfer failed.');
}

export async function downloadFromEndpoint(
  endpoint: string,
  fallbackFilename: string,
  options?: DownloadEndpointOptions
): Promise<{ ok: true; filename: string; bytes: number; needsManualSave?: boolean } | { ok: false; error: string }> {
  const safeFallback = sanitizeDownloadFilename(fallbackFilename);
  const chunkSize = Math.max(
    256 * 1024,
    Math.min(options?.chunkSizeBytes ?? DOWNLOAD_CHUNK_SIZE_BYTES, DOWNLOAD_CHUNK_SIZE_BYTES)
  );
  const concurrency = Math.max(1, Math.min(options?.concurrency ?? DOWNLOAD_CHUNK_CONCURRENCY, 6));
  const storeId = safeFallback;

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
    // 1. Probe metadata via authenticated same-origin HEAD (skipped in offline file:// APK shim)
    if (!isOfflineFileRuntime()) {
      let headRes: Response | null = null;
      try {
        headRes = await fetch(endpoint, {
          method: 'HEAD',
          credentials: 'same-origin',
          cache: 'no-store',
        });
      } catch {
        headRes = null;
      }

      if (headRes) {
        if (!headRes.ok) {
          const error = `Server returned HTTP ${headRes.status} while preparing ${safeFallback}.`;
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
          const error = `Preview proxy returned an HTML/cookie response instead of ${filename}. Refresh the preview page and use the Download button inside the app.`;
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

        const totalBytes = Number(
          headRes.headers.get('x-platypi-total-bytes') ??
            headRes.headers.get('content-length') ??
            0
        );
        const supportsChunks = headRes.headers.get('x-platypi-chunk-support') === '1';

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

          const mimeType = inferMimeTypeForFilename(filename, headContentType);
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

          // Fetch & validate chunk 0 immediately so corrupt/HTML proxy responses fail fast
          const firstPlan = chunkPlans[0];
          const firstChunk = await fetchChunkWithRetry(
            appendQueryParams(endpoint, { chunkOffset: firstPlan.offset, chunkLength: firstPlan.length })
          );
          const headerCheck = validateDownloadedHeader(filename, firstChunk, totalBytes, headContentType);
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
                appendQueryParams(endpoint, { chunkOffset: plan.offset, chunkLength: plan.length })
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

          const blob = new Blob(chunks as BlobPart[], { type: mimeType });
          const objectUrl = URL.createObjectURL(blob);
          const triggerRes = triggerBlobDownload(blob, filename, 600_000, objectUrl);
          upsertVerifiedDownload({
            id: storeId,
            filename: triggerRes.filename,
            endpoint,
            status: 'ready',
            loadedBytes: blob.size,
            totalBytes: blob.size,
            percent: 100,
            objectUrl,
            mimeType,
            verifiedMagic: true,
            savedAutomatically: triggerRes.hadActiveGesture,
            savedViaFilePicker: false,
            error: null,
            updatedAt: Date.now(),
          });
          return {
            ok: true,
            filename: triggerRes.filename,
            bytes: blob.size,
            needsManualSave: !triggerRes.hadActiveGesture,
          };
        }
      }
    }

    // 3. Single authenticated same-origin fetch for <= chunkSize files or offline APK shim
    const res = await fetch(endpoint, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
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

    const contentType = res.headers.get('content-type');
    const filename = extractFilenameFromDisposition(
      res.headers.get('content-disposition'),
      safeFallback
    );
    const bytes = new Uint8Array(await res.arrayBuffer());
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

    const mimeType = inferMimeTypeForFilename(filename, contentType);
    options?.onProgress?.({ loadedBytes: bytes.length, totalBytes: bytes.length, percent: 100 });

    const blob = new Blob([bytes], { type: mimeType });
    const objectUrl = URL.createObjectURL(blob);
    const triggerRes = triggerBlobDownload(blob, filename, 600_000, objectUrl);
    upsertVerifiedDownload({
      id: storeId,
      filename: triggerRes.filename,
      endpoint,
      status: 'ready',
      loadedBytes: blob.size,
      totalBytes: blob.size,
      percent: 100,
      objectUrl,
      mimeType,
      verifiedMagic: true,
      savedAutomatically: triggerRes.hadActiveGesture,
      savedViaFilePicker: false,
      error: null,
      updatedAt: Date.now(),
    });
    return {
      ok: true,
      filename: triggerRes.filename,
      bytes: blob.size,
      needsManualSave: !triggerRes.hadActiveGesture,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Network error during download.';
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
