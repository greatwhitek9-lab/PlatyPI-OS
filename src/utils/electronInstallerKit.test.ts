import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildStandaloneElectronInstallerKitFiles } from './electronInstallerKit';

describe('electronInstallerKit', () => {
  it('generates all required standalone cross-platform Electron builder files', () => {
    const files = buildStandaloneElectronInstallerKitFiles({ preferredPort: 3000 });
    const paths = new Set(files.map((f) => f.path));
    for (const req of [
      'package.json',
      'electron-builder.yml',
      'main.cjs',
      'preload.cjs',
      'build-installer.bat',
      'build-installer.sh',
      'README.md',
      '.gitignore',
    ]) {
      assert.ok(paths.has(req), `Missing ${req}`);
    }

    const pkg = JSON.parse(files.find((f) => f.path === 'package.json')!.content);
    assert.equal(pkg.main, 'main.cjs');
    assert.ok(pkg.scripts['dist:win']);
    assert.ok(pkg.scripts['dist:mac']);
    assert.ok(pkg.scripts['dist:linux']);

    const mainCjs = files.find((f) => f.path === 'main.cjs')!.content;
    assert.match(mainCjs, /requestSingleInstanceLock/);
    assert.match(mainCjs, /contextIsolation:\s*true/);
    assert.match(mainCjs, /nodeIntegration:\s*false/);
    assert.match(mainCjs, /sandbox:\s*true/);
    assert.match(mainCjs, /platypi:live-bounty-check/);
    assert.match(mainCjs, /isBlockedIpv4/);

    const preloadCjs = files.find((f) => f.path === 'preload.cjs')!.content;
    assert.match(preloadCjs, /runLiveBountyCheck/);
  });
});
