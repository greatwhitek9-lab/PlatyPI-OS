import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCacheBustedModuleUrl,
  extractSameOriginModuleUrl,
  isDynamicImportError,
  retryModuleImport,
} from './lazyWithRetry.ts';

describe('lazyWithRetry', () => {
  it('identifies dynamic import and chunk fetch errors', () => {
    assert.equal(
      isDynamicImportError(new TypeError('Failed to fetch dynamically imported module: https://host/src/components/AkademiaLab.tsx')),
      true
    );
    assert.equal(isDynamicImportError(new Error('Loading chunk 42 failed')), true);
    assert.equal(isDynamicImportError(new TypeError("Cannot read properties of undefined")), false);
  });

  it('extracts only validated same-origin /src or /assets module URLs', () => {
    const origin = 'https://app.example.com';
    assert.equal(
      extractSameOriginModuleUrl(
        new TypeError('Failed to fetch dynamically imported module: https://app.example.com/src/components/RadarSkymapLab.tsx'),
        origin
      ),
      'https://app.example.com/src/components/RadarSkymapLab.tsx'
    );
    assert.equal(
      extractSameOriginModuleUrl(
        new TypeError('Failed to fetch dynamically imported module: https://evil.example.net/src/components/RadarSkymapLab.tsx'),
        origin
      ),
      null
    );
    assert.equal(
      extractSameOriginModuleUrl(
        new TypeError('Failed to fetch dynamically imported module: https://app.example.com/api/secret'),
        origin
      ),
      null
    );
    assert.equal(
      extractSameOriginModuleUrl(new TypeError('Importing a module script failed.'), origin),
      null
    );
  });

  it('appends cache-busting platypi_retry param while keeping existing query params', () => {
    assert.equal(
      buildCacheBustedModuleUrl('https://app.example.com/src/components/RadarSkymapLab.tsx?v=123', 2, 999),
      'https://app.example.com/src/components/RadarSkymapLab.tsx?v=123&platypi_retry=999-2'
    );
  });

  it('retries transient dynamic import failures and resolves when server recovers', async () => {
    let attempts = 0;
    const result = await retryModuleImport(
      async () => {
        attempts += 1;
        if (attempts < 3) {
          throw new TypeError('Failed to fetch dynamically imported module');
        }
        return { default: 'ok' };
      },
      [1, 1]
    );
    assert.equal(attempts, 3);
    assert.deepEqual(result, { default: 'ok' });
  });

  it('falls back to a cache-busted same-origin URL when the cached import specifier fails', async () => {
    const requestedUrls: string[] = [];
    const result = await retryModuleImport(
      async () => {
        throw new TypeError(
          'Failed to fetch dynamically imported module: https://app.example.com/src/components/RadarSkymapLab.tsx'
        );
      },
      [1, 1],
      {
        origin: 'https://app.example.com',
        exportName: 'RadarSkymapLab',
        cacheBustToken: 42,
        allowUrlFallback: true,
        loadByUrl: async (url) => {
          requestedUrls.push(url);
          return { RadarSkymapLab: 'recovered-component' };
        },
      }
    );
    assert.deepEqual(requestedUrls, [
      'https://app.example.com/src/components/RadarSkymapLab.tsx?platypi_retry=42-1',
    ]);
    assert.deepEqual(result, { default: 'recovered-component' });
  });

  it('ignores cross-origin URLs during fallback retries', async () => {
    let urlLoaderCalls = 0;
    let loaderCalls = 0;
    const result = await retryModuleImport(
      async () => {
        loaderCalls += 1;
        if (loaderCalls === 1) {
          throw new TypeError(
            'Failed to fetch dynamically imported module: https://attacker.invalid/src/components/RadarSkymapLab.tsx'
          );
        }
        return { default: 'from-loader' };
      },
      [1],
      {
        origin: 'https://app.example.com',
        exportName: 'RadarSkymapLab',
        allowUrlFallback: true,
        loadByUrl: async () => {
          urlLoaderCalls += 1;
          return { RadarSkymapLab: 'should-not-run' };
        },
      }
    );
    assert.equal(urlLoaderCalls, 0);
    assert.equal(loaderCalls, 2);
    assert.deepEqual(result, { default: 'from-loader' });
  });

  it('falls back to primary loader if cache-busted URL fetch fails', async () => {
    let loaderCalls = 0;
    let urlCalls = 0;
    const result = await retryModuleImport(
      async () => {
        loaderCalls += 1;
        if (loaderCalls === 1) {
          throw new TypeError(
            'Failed to fetch dynamically imported module: https://app.example.com/src/components/Gotchi3DStage.tsx'
          );
        }
        return { default: 'recovered-from-primary-loader' };
      },
      [1],
      {
        origin: 'https://app.example.com',
        exportName: 'Gotchi3DStage',
        allowUrlFallback: true,
        loadByUrl: async () => {
          urlCalls += 1;
          throw new TypeError(
            'Failed to fetch dynamically imported module: https://app.example.com/src/components/Gotchi3DStage.tsx?platypi_retry=1-1'
          );
        },
      }
    );
    assert.equal(urlCalls, 1);
    assert.equal(loaderCalls, 2);
    assert.deepEqual(result, { default: 'recovered-from-primary-loader' });
  });

  it('falls back to primary loader if cache-busted URL fetch fails', async () => {
    let loaderCalls = 0;
    let urlCalls = 0;
    const result = await retryModuleImport(
      async () => {
        loaderCalls += 1;
        if (loaderCalls === 1) {
          throw new TypeError(
            'Failed to fetch dynamically imported module: https://app.example.com/src/components/Gotchi3DStage.tsx'
          );
        }
        return { default: 'recovered-from-primary-loader' };
      },
      [1],
      {
        origin: 'https://app.example.com',
        exportName: 'Gotchi3DStage',
        allowUrlFallback: true,
        loadByUrl: async () => {
          urlCalls += 1;
          throw new TypeError(
            'Failed to fetch dynamically imported module: https://app.example.com/src/components/Gotchi3DStage.tsx?platypi_retry=1-1'
          );
        },
      }
    );
    assert.equal(urlCalls, 1);
    assert.equal(loaderCalls, 2);
    assert.deepEqual(result, { default: 'recovered-from-primary-loader' });
  });

  it('does not swallow non-import runtime errors', async () => {
    let attempts = 0;
    await assert.rejects(
      () =>
        retryModuleImport(
          async () => {
            attempts += 1;
            throw new ReferenceError('bad reference');
          },
          [1, 1]
        ),
      /bad reference/
    );
    assert.equal(attempts, 1);
  });
});
