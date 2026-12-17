import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';

const ROOT_DIR = path.resolve(import.meta.dirname, '..', '..');
const EXPECTED_GOTCHIS = [
  'platygotchi',
  'koalagotchi',
  'gatorgotchi',
  'dingogotchi',
  'echidnagotchi',
  'wombatgotchi',
];

test('portable-server.mjs passes syntax check and defines all 6 Gotchi personas', () => {
  const serverPath = path.join(ROOT_DIR, 'portable-server.mjs');
  execFileSync(process.execPath, ['--check', serverPath], { stdio: 'pipe' });

  const source = fs.readFileSync(serverPath, 'utf8');
  for (const id of EXPECTED_GOTCHIS) {
    assert.ok(source.includes(`${id}:`), `Expected ${id} persona in portable-server.mjs`);
  }
  assert.ok(source.includes('/api/ai-wallet'), 'Expected /api/ai-wallet endpoint in portable-server.mjs');
  assert.ok(source.includes('/api/router/test-local'), 'Expected /api/router/test-local endpoint in portable-server.mjs');
  assert.ok(source.includes('/api/router/test-model'), 'Expected /api/router/test-model endpoint in portable-server.mjs');
  assert.ok(source.includes('/api/convert-command'), 'Expected /api/convert-command endpoint in portable-server.mjs');
});

test('platypi_router.py defines all 6 Gotchi actors and CLI cast aliases', () => {
  const routerPath = path.join(ROOT_DIR, 'platypi_router.py');
  const source = fs.readFileSync(routerPath, 'utf8');
  for (const id of EXPECTED_GOTCHIS) {
    assert.ok(source.includes(`"${id}":`), `Expected ${id} actor in platypi_router.py`);
  }
  for (const alias of ['"dingo"', '"echidna"', '"wombat"']) {
    assert.ok(source.includes(alias), `Expected CLI alias ${alias} in platypi_router.py`);
  }
});

test('portable-server.mjs serves live health, ai-wallet, release manifest, driver check, command convert, and 6-Gotchi routing', async () => {
  const testPort = 3197;
  const serverPath = path.join(ROOT_DIR, 'portable-server.mjs');
  const child = spawn(process.execPath, [serverPath], {
    cwd: ROOT_DIR,
    env: { ...process.env, PORT: String(testPort), NO_OPEN: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    // Wait until portable-server.mjs is listening
    let ready = false;
    for (let i = 0; i < 30; i += 1) {
      try {
        const probe = await fetch(`http://127.0.0.1:${testPort}/api/health`);
        if (probe.ok) {
          ready = true;
          break;
        }
      } catch {
        // retry shortly
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(ready, true, 'portable-server.mjs failed to start on test port');

    const healthRes = await fetch(`http://127.0.0.1:${testPort}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as {
      ok: boolean;
      mode: string;
      companions: string[];
    };
    assert.equal(health.ok, true);
    assert.equal(health.mode, 'portable-zero-deps');
    assert.deepEqual(health.companions, EXPECTED_GOTCHIS);

    const walletRes = await fetch(`http://127.0.0.1:${testPort}/api/ai-wallet`);
    assert.equal(walletRes.status, 200);
    const wallet = (await walletRes.json()) as { ok: boolean; localIsAlwaysFree: boolean };
    assert.equal(wallet.ok, true);
    assert.equal(wallet.localIsAlwaysFree, true);

    const manifestRes = await fetch(`http://127.0.0.1:${testPort}/api/release/manifest`);
    assert.equal(manifestRes.status, 200);
    const manifestJson = (await manifestRes.json()) as { ok: boolean };
    assert.equal(manifestJson.ok, true);

    const sysHealthRes = await fetch(`http://127.0.0.1:${testPort}/api/system/health`);
    assert.equal(sysHealthRes.status, 200);
    const sysHealthJson = (await sysHealthRes.json()) as { ok: boolean; host: { cpuCores: number } };
    assert.equal(sysHealthJson.ok, true);
    assert.ok(sysHealthJson.host.cpuCores >= 1);

    const verifyRes = await fetch(`http://127.0.0.1:${testPort}/api/release/verify`);
    assert.equal(verifyRes.status, 200);
    const verifyJson = (await verifyRes.json()) as { ok: boolean; summary: { total: number } };
    assert.equal(verifyJson.ok, true);
    assert.ok(verifyJson.summary.total >= 2);

    const updatesRes = await fetch(`http://127.0.0.1:${testPort}/api/release/updates`);
    assert.equal(updatesRes.status, 200);
    const updatesJson = (await updatesRes.json()) as { ok: boolean; channel: string };
    assert.equal(updatesJson.ok, true);
    assert.ok(updatesJson.channel === 'stable' || updatesJson.channel === 'beta');

    const vaultRes = await fetch(`http://127.0.0.1:${testPort}/api/models/vault`);
    assert.equal(vaultRes.status, 200);
    const vaultJson = (await vaultRes.json()) as { ok: boolean; installedFiles: unknown[] };
    assert.equal(vaultJson.ok, true);
    assert.ok(Array.isArray(vaultJson.installedFiles));

    const drvRes = await fetch(`http://127.0.0.1:${testPort}/api/wifi-adapters/missing-drivers`);
    assert.equal(drvRes.status, 200);
    const drvJson = (await drvRes.json()) as { ok: boolean; catalogCount: number };
    assert.equal(drvJson.ok, true);
    assert.ok(drvJson.catalogCount >= 10);

    const testModelRes = await fetch(`http://127.0.0.1:${testPort}/api/router/test-model`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileId: 'gemma4-e4b',
        companion: 'dingogotchi',
        prompt: 'Explain DMARC p=reject in two bullets.',
      }),
    });
    assert.equal(testModelRes.status, 200);
    const testModelData = (await testModelRes.json()) as { companion: string; profileId: string };
    assert.equal(testModelData.companion, 'dingogotchi');
    assert.equal(testModelData.profileId, 'gemma4-e4b');

    const convertRes = await fetch(`http://127.0.0.1:${testPort}/api/convert-command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: 'wlan.fc.type_subtype == 0x08',
        routingMode: 'local-only',
      }),
    });
    assert.equal(convertRes.status, 200);
    const convertJson = (await convertRes.json()) as { conversions: { bash: string; python: string } };
    assert.ok(convertJson.conversions.bash.includes('tshark'));
    assert.ok(
      convertJson.conversions.python.includes('subprocess') ||
        convertJson.conversions.python.includes('tshark') ||
        convertJson.conversions.python.includes('pyshark') ||
        convertJson.conversions.python.includes('scapy')
    );

    const guardRes = await fetch(`http://127.0.0.1:${testPort}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companion: 'echidnagotchi',
        prompt: 'Run a deauth attack on wifi',
        targetLanguage: 'PowerShell',
      }),
    });
    assert.equal(guardRes.status, 200);
    const guardData = (await guardRes.json()) as { redirected: boolean; companion: string };
    assert.equal(guardData.redirected, true);
    assert.equal(guardData.companion, 'echidnagotchi');

    const biscuitStatusRes = await fetch(`http://127.0.0.1:${testPort}/api/live/biscuit/status`);
    assert.equal(biscuitStatusRes.status, 200);
    const biscuitStatus = (await biscuitStatusRes.json()) as {
      ok: boolean;
      acceptedUsbIds: string[];
      defaultBaudRate: number;
    };
    assert.equal(biscuitStatus.ok, true);
    assert.ok(biscuitStatus.acceptedUsbIds.includes('303a:1001'));
    assert.equal(biscuitStatus.defaultBaudRate, 115200);

    const uberStatusRes = await fetch(`http://127.0.0.1:${testPort}/api/live/ubertooth/status`);
    assert.equal(uberStatusRes.status, 200);
    const uberStatus = (await uberStatusRes.json()) as { ok: boolean; acceptedUsbIds: string[] };
    assert.equal(uberStatus.ok, true);
    assert.ok(uberStatus.acceptedUsbIds.includes('1d50:6002'));
  } finally {
    child.kill('SIGTERM');
  }
});
