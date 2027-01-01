import React from 'react';

export const DEFAULT_RETRY_DELAYS_MS = [400, 1000, 1800, 2800] as const;
export const CHUNK_RELOAD_STORAGE_KEY = 'platypi_chunk_reload_at';
export const CHUNK_RELOAD_COOLDOWN_MS = 15000;

export interface RetryModuleImportOptions<T> {
  origin?: string;
  exportName?: string;
  cacheBustToken?: number;
  allowUrlFallback?: boolean;
  autoReloadOnFailure?: boolean;
  nowMs?: number;
  loadByUrl?: (url: string) => Promise<Record<string, unknown>>;
  selectModule?: (mod: Record<string, unknown>) => { default: T };
  triggerReload?: () => void;
}

export interface LazyWithRetryOptions {
  exportName?: string;
  delaysMs?: readonly number[];
  allowUrlFallback?: boolean;
  autoReloadOnFailure?: boolean;
}

export function isDynamicImportError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';
  return /dynamically imported module|loading chunk|importing a module script failed|fetch/i.test(
    msg
  );
}

/**
 * Extracts a validated same-origin Vite/bundler module URL from a dynamic import error message.
 * Rejects cross-origin URLs and non-module paths so retry logic never executes untrusted imports.
 */
export function extractSameOriginModuleUrl(error: unknown, origin: string): string | null {
  if (!origin) return null;
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';
  const match = msg.match(
    /(?:dynamically imported module|module script failed)[^"'`\s]*:?\s*(https?:\/\/[^\s"'`)]+|\/[^\s"'`)]+)/i
  );
  if (!match?.[1]) return null;
  const candidate = match[1].replace(/[.,;]+$/, '');
  try {
    const expectedOrigin = new URL(origin).origin;
    const parsed = new URL(candidate, expectedOrigin);
    if (parsed.origin !== expectedOrigin) return null;
    if (!/^\/(?:src|assets)\//.test(parsed.pathname)) return null;
    return `${parsed.origin}${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

export function buildCacheBustedModuleUrl(
  moduleUrl: string,
  attempt: number,
  cacheBustToken: number = Date.now()
): string {
  const parsed = new URL(moduleUrl);
  parsed.searchParams.set('platypi_retry', `${cacheBustToken}-${attempt}`);
  return parsed.toString();
}

function isDevRuntime(): boolean {
  try {
    return Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  } catch {
    return false;
  }
}

function resolveDefaultExport<T>(
  mod: Record<string, unknown>,
  exportName?: string
): { default: T } | null {
  if (exportName && exportName in mod && mod[exportName] !== undefined) {
    return { default: mod[exportName] as T };
  }
  if ('default' in mod && mod.default !== undefined) {
    return { default: mod.default as T };
  }
  return null;
}

export function shouldTriggerDebouncedChunkReload(
  nowMs: number = Date.now(),
  cooldownMs: number = CHUNK_RELOAD_COOLDOWN_MS
): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const prevMs = raw ? Number(raw) : 0;
    if (Number.isFinite(prevMs) && prevMs > 0 && nowMs - prevMs < cooldownMs) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(nowMs));
    return true;
  } catch {
    return false;
  }
}

/**
 * Retries a dynamic module loader with backoff before failing. When a browser
 * caches a failed same-origin dev module fetch (e.g. during a server restart),
 * retries with a cache-busted query string so V8 performs a fresh network request,
 * falling back to the primary loader if the cache-busted URL also fails.
 */
export async function retryModuleImport<T>(
  loader: () => Promise<T>,
  delaysMs: readonly number[] = DEFAULT_RETRY_DELAYS_MS,
  options?: RetryModuleImportOptions<T>
): Promise<T> {
  let lastError: unknown;
  const cacheBustToken = options?.cacheBustToken ?? Date.now();
  const origin =
    options?.origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  const canUseUrlFallback = Boolean(
    origin && (options?.loadByUrl || (options?.allowUrlFallback ?? false))
  );
  const urlLoader =
    options?.loadByUrl ??
    ((url: string) => import(/* @vite-ignore */ url) as Promise<Record<string, unknown>>);

  for (let attempt = 0; attempt <= delaysMs.length; attempt += 1) {
    try {
      if (attempt > 0 && canUseUrlFallback) {
        const failedUrl = extractSameOriginModuleUrl(lastError, origin);
        if (failedUrl) {
          try {
            const bustedUrl = buildCacheBustedModuleUrl(failedUrl, attempt, cacheBustToken);
            const loadedMod = await urlLoader(bustedUrl);
            if (options?.selectModule) {
              return options.selectModule(loadedMod) as unknown as T;
            }
            const resolved = resolveDefaultExport<unknown>(loadedMod, options?.exportName);
            if (resolved) {
              return resolved as unknown as T;
            }
          } catch {
            // Fall through to primary loader() retry below before failing this attempt
          }
        }
      }
      return await loader();
    } catch (err) {
      lastError = err;
      if (!isDynamicImportError(err)) {
        throw err;
      }
      if (attempt === delaysMs.length) {
        if (
          options?.autoReloadOnFailure &&
          shouldTriggerDebouncedChunkReload(options?.nowMs)
        ) {
          if (options?.triggerReload) {
            options.triggerReload();
          } else if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
            window.location.reload();
          }
        }
        throw err;
      }
      const waitMs = delaysMs[attempt] ?? 0;
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }
  }
  throw lastError;
}

export function lazyWithRetry<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
  options?: LazyWithRetryOptions
): React.LazyExoticComponent<T> {
  return React.lazy(() =>
    retryModuleImport(loader, options?.delaysMs ?? DEFAULT_RETRY_DELAYS_MS, {
      exportName: options?.exportName,
      allowUrlFallback: options?.allowUrlFallback ?? false,
      autoReloadOnFailure: options?.autoReloadOnFailure ?? true,
    })
  );
}

