import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPi5LaunchCommand,
  generatePi5SeaBuildScriptSh,
  generatePi5SeaConfigJson,
  generatePi5SingleFileExecutable,
  generatePi5StandaloneRuntimeMjs,
  generatePi5StandaloneSystemdUnit,
  normalizePi5RuntimeProfile,
  PI5_RUNTIME_PROFILES,
  recommendPi5ProfileFromHardware,
} from './pi5StandaloneFramework';

test('normalizePi5RuntimeProfile and hardware recommender select safe Pi 5 defaults', () => {
  assert.equal(normalizePi5RuntimeProfile('eco'), 'eco');
  assert.equal(normalizePi5RuntimeProfile('performance'), 'performance');
  assert.equal(normalizePi5RuntimeProfile('unknown'), 'balanced');

  assert.equal(recommendPi5ProfileFromHardware(4096, 52), 'eco');
  assert.equal(recommendPi5ProfileFromHardware(8192, 55), 'balanced');
  assert.equal(recommendPi5ProfileFromHardware(16384, 54), 'performance');
  assert.equal(recommendPi5ProfileFromHardware(16384, 78), 'eco');
});

test('formatPi5LaunchCommand formats profile, port, and kiosk flags cleanly', () => {
  assert.equal(
    formatPi5LaunchCommand({ profile: 'balanced', port: 3000, kiosk: true }),
    './platypi-pi5 --profile balanced --port 3000 --kiosk'
  );
  assert.equal(
    formatPi5LaunchCommand({ profile: 'eco', port: 8080, kiosk: false }),
    './platypi-pi5 --profile eco --port 8080'
  );
});

test('standalone Pi 5 executable, runtime, systemd unit, and SEA scripts contain required ARM64 directives', () => {
  const runtime = generatePi5StandaloneRuntimeMjs({ versionName: '1.2.0', defaultPort: 3000 });
  assert.match(runtime, /\/api\/pi5-runtime\/telemetry/);
  assert.match(runtime, /\/sys\/class\/thermal\/thermal_zone0\/temp/);
  assert.match(runtime, /\/proc\/device-tree\/model/);

  const unit = generatePi5StandaloneSystemdUnit({ port: 3000, profile: 'balanced' });
  assert.match(unit, /--max-old-space-size=512/);
  assert.match(unit, /ExecStart=\/usr\/local\/bin\/platypi-pi5/);

  const seaCfg = JSON.parse(generatePi5SeaConfigJson());
  assert.equal(seaCfg.main, './platypi-pi5-runtime.mjs');
  assert.equal(seaCfg.useCodeCache, true);

  const seaSh = generatePi5SeaBuildScriptSh('1.2.0');
  assert.match(seaSh, /--experimental-sea-config sea-config\.json/);
  assert.match(seaSh, /postject/);

  const exe = generatePi5SingleFileExecutable({
    versionName: '1.2.0',
    payloadSha256: 'a'.repeat(64),
    payloadBase64: 'UEsFBgAAAAAAAAAAAAAAAAAAAAAAAA==',
  });
  assert.ok(exe.startsWith('#!/usr/bin/env bash'));
  assert.match(exe, /__PLATYPI_PAYLOAD_BEGIN__/);
  assert.match(exe, /--ozone-platform=wayland/);
  assert.equal(PI5_RUNTIME_PROFILES.eco.avatarFpsCap, 15);
  assert.equal(PI5_RUNTIME_PROFILES.balanced.avatarFpsCap, 30);
  assert.equal(PI5_RUNTIME_PROFILES.performance.avatarFpsCap, 60);
});
