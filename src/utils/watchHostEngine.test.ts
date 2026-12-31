import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyWatchCompanionAction,
  buildWatchAdbSideloadCommands,
  buildWatchGradleKitEntries,
  buildWatchPairingUrls,
  buildWatchQaQuickPrompts,
  buildWatchSystemInstruction,
  DEFAULT_WATCH_APK_FILENAME,
  DEFAULT_WATCH_HTTP_PORT,
  GALAXY_WATCH_COMPATIBILITY_MATRIX,
  GALAXY_WATCH_COMPILE_SDK,
  GALAXY_WATCH_MIN_SDK,
  GALAXY_WATCH_TARGET_SDK,
  getWatchArchitectureSummary,
  isValidWatchLanHost,
  normalizeWatchHostState,
} from './watchHostEngine';
import { INITIAL_VITALS } from './tamagotchiEngine';

test('watchHostEngine builds valid pairing URLs on port 3000 and filters unsafe hosts', () => {
  assert.equal(isValidWatchLanHost('192.168.1.45'), true);
  assert.equal(isValidWatchLanHost('watch.local'), true);
  assert.equal(isValidWatchLanHost('http://bad host'), false);

  const endpoints = buildWatchPairingUrls(['192.168.1.45', 'invalid host', '192.168.1.45'], 3000);
  assert.equal(endpoints.length, 1);
  assert.equal(endpoints[0].directUrl, 'http://192.168.1.45:3000/');
  assert.equal(
    endpoints[0].phonePairUrl,
    'http://192.168.1.45:3000/?pair=1&host=192.168.1.45&port=3000&kind=galaxy-watch'
  );
  assert.equal(endpoints[0].watchUiUrl, 'http://192.168.1.45:3000/?watch=1&touch=1');
});

test('watchHostEngine Pet, Snack, and Train actions update vitals and enforce cooldowns', () => {
  const now = 1_700_000_000_000;
  const petRes = applyWatchCompanionAction('pet', 'platygotchi', INITIAL_VITALS.platygotchi, {}, now);
  assert.equal(petRes.allowed, true);
  assert.equal(petRes.xpDelta, 6);
  assert.ok(petRes.bondDelta > 0);

  const petBlocked = applyWatchCompanionAction(
    'pet',
    'platygotchi',
    petRes.nextVitals,
    petRes.nextCooldowns,
    now + 2000
  );
  assert.equal(petBlocked.allowed, false);
  assert.ok(petBlocked.remainingMs > 0);

  const snackRes = applyWatchCompanionAction(
    'snack',
    'koalagotchi',
    { energy: 50, happiness: 50, bond: 30 },
    {},
    now
  );
  assert.equal(snackRes.allowed, true);
  assert.ok(snackRes.energyDelta > 0);
  assert.ok(snackRes.xpDelta > 0);

  const trainRes = applyWatchCompanionAction(
    'train',
    'gatorgotchi',
    { energy: 80, happiness: 60, bond: 35 },
    {},
    now
  );
  assert.equal(trainRes.allowed, true);
  assert.ok(trainRes.happinessDelta > 0);
  assert.ok(trainRes.xpDelta > 0);
});

test('watchHostEngine normalizes state, ADB commands, Q&A prompts, and Gradle source kit', () => {
  const normalized = normalizeWatchHostState({
    companionId: 'netgotchi',
    port: 3000,
    hostEnabled: true,
    lastActionLabel: 'Fed Snack',
    qaHistory: [{ question: 'Status?', answer: 'Host running on :3000' }],
  });
  assert.equal(normalized.companionId, 'netgotchi');
  assert.equal(normalized.port, DEFAULT_WATCH_HTTP_PORT);
  assert.equal(normalized.qaHistory.length, 1);

  const adb = buildWatchAdbSideloadCommands('192.168.1.77');
  assert.equal(adb.connectCmd, 'adb connect 192.168.1.77:5555');
  assert.equal(adb.installCmd, `adb install -r ${DEFAULT_WATCH_APK_FILENAME}`);
  assert.equal(adb.forwardCmd, 'adb forward tcp:3000 tcp:3000');

  const prompts = buildWatchQaQuickPrompts('tassiegotchi');
  assert.equal(prompts.length, 4);
  const sysPrompt = buildWatchSystemInstruction('tassiegotchi', 'Base persona.');
  assert.match(sysPrompt, /Galaxy Watch/);
  assert.match(sysPrompt, /3000/);

  const kitEntries = buildWatchGradleKitEntries({});
  const manifest = kitEntries.find((e) => e.path.endsWith('AndroidManifest.xml'));
  const buildGradle = kitEntries.find((e) => e.path.endsWith('build.gradle.kts'));
  const serverKt = kitEntries.find((e) => e.path.endsWith('WatchHttpServer.kt'));
  assert.ok(manifest && manifest.content.includes('android.hardware.type.watch'));
  assert.ok(manifest && manifest.content.includes('com.google.android.wearable.standalone'));
  assert.ok(manifest && manifest.content.includes('android.permission.WAKE_LOCK'));
  assert.ok(manifest && manifest.content.includes('android.permission.FOREGROUND_SERVICE'));
  assert.ok(buildGradle && buildGradle.content.includes(`compileSdk = ${GALAXY_WATCH_COMPILE_SDK}`));
  assert.ok(buildGradle && buildGradle.content.includes(`minSdk = ${GALAXY_WATCH_MIN_SDK}`));
  assert.ok(buildGradle && buildGradle.content.includes(`targetSdk = ${GALAXY_WATCH_TARGET_SDK}`));
  assert.ok(buildGradle && buildGradle.content.includes('abiFilters += listOf("armeabi-v7a", "arm64-v8a")'));
  assert.ok(buildGradle && buildGradle.content.includes('useLegacyPackaging = false'));
  assert.ok(serverKt && serverKt.content.includes('ServerSocket(port)'));

  const summary = getWatchArchitectureSummary();
  assert.equal(summary.abiMode, 'universal-dex');
  assert.ok(summary.supportedAbis.includes('armeabi-v7a'));
  assert.ok(summary.supportedAbis.includes('arm64-v8a'));
  assert.equal(summary.pageSizeAligned, true);
  assert.ok(GALAXY_WATCH_COMPATIBILITY_MATRIX.some((row) => row.generation.includes('Watch 4')));
  assert.ok(GALAXY_WATCH_COMPATIBILITY_MATRIX.some((row) => row.generation.includes('Watch 8')));
});
