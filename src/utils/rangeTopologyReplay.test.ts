import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScenarioPreviewBundle,
  buildTimelineFrames,
  createAiArenaSession,
  isAiBotPlayerId,
  pickAiTrainingOption,
  runAiBotTick,
} from './rangeTopologyReplay';
import { TRAINING_SCENARIOS } from './trainingArenaLogic';
import { tickRangeMatchSecond } from './cyberRangeEngine';

test('createAiArenaSession fills human slot plus allied and opposing AI bots up to teamSize', () => {
  const room = createAiArenaSession({
    scenarioId: 'outback-enterprise',
    teamSize: 3,
    durationSec: 300,
    humanPlayerId: 'human-1',
    humanCallsign: 'CaptainTest',
    humanTeam: 'blue',
    humanOs: 'kali-linux',
    humanToolId: 'nmap-wireshark',
    humanHostname: 'kali-phone',
    humanIp: '10.42.0.9',
    difficulty: 'analyst',
    randomFn: () => 0.42,
  });

  assert.equal(room.phase, 'active');
  assert.equal(room.players.length, 6);
  const blue = room.players.filter((p) => p.team === 'blue');
  const red = room.players.filter((p) => p.team === 'red');
  assert.equal(blue.length, 3);
  assert.equal(red.length, 3);
  assert.equal(blue.filter((p) => !isAiBotPlayerId(p.id)).length, 1);
  assert.equal(red.filter((p) => isAiBotPlayerId(p.id)).length, 3);
  assert.equal(room.nodes.length, 5);
});

test('runAiBotTick drives real game actions and events across multiple ticks', () => {
  let seed = 17;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const room = createAiArenaSession({
    scenarioId: 'tactical-wireless-hq',
    teamSize: 2,
    durationSec: 120,
    humanPlayerId: 'human-2',
    humanCallsign: 'PlayerOne',
    humanTeam: 'red',
    humanOs: 'parrot-os',
    humanToolId: 'metasploit',
    humanHostname: 'parrot-tab',
    humanIp: '10.42.0.12',
    difficulty: 'operator',
    randomFn: rng,
  });

  const startEventCount = room.events.length;
  const t0 = Date.now();
  const r1 = runAiBotTick(room, 'operator', t0, rng);
  assert.ok(r1.executed.length >= 1);

  // Advance clock past operator interval and execute again
  for (let i = 0; i < 6; i++) {
    tickRangeMatchSecond(room);
    runAiBotTick(room, 'operator', t0 + (i + 1) * 3500, rng);
  }
  assert.ok(room.events.length > startEventCount + 2);
});

test('buildTimelineFrames reconstructs historical ownership and supports filtering', () => {
  const preview = buildScenarioPreviewBundle('outback-enterprise', 6);
  const allFrames = buildTimelineFrames(preview.nodes, preview.events, preview.startedAt, 'all');
  assert.equal(allFrames.length, preview.events.length);

  // First event starts with all 5 nodes owned by Blue
  assert.equal(allFrames[0].blueOwnedCount, 5);
  assert.equal(allFrames[0].redOwnedCount, 0);

  // After Red capture of first node (index 2), Blue drops to 4 and Red rises to 1
  const firstRedCap = allFrames.find((f) => f.kind === 'capture' && f.team === 'red');
  assert.ok(firstRedCap);
  assert.equal(firstRedCap.redOwnedCount, 1);
  assert.equal(firstRedCap.blueOwnedCount, 4);

  // Filtered view only contains capture events
  const captures = buildTimelineFrames(preview.nodes, preview.events, preview.startedAt, 'capture');
  assert.equal(captures.length, 3);
  assert.ok(captures.every((f) => f.kind === 'capture'));
});

test('pickAiTrainingOption returns valid option id and favors correct answer on higher difficulty', () => {
  const scen = TRAINING_SCENARIOS[0];
  const correctId = scen.options.find((o) => o.isCorrect)?.id;
  assert.equal(pickAiTrainingOption(scen, 'operator', () => 0.1), correctId);
  const wrongChoice = pickAiTrainingOption(scen, 'rookie', () => 0.99);
  assert.ok(scen.options.some((o) => o.id === wrongChoice));
  assert.notEqual(wrongChoice, correctId);
});
