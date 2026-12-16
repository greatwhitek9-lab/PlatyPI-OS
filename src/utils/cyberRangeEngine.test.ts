import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTION_COOLDOWN_MS,
  addOrUpdateRoomPlayer,
  addRoomChatMessage,
  applyHostBeaconHeartbeat,
  buildHostBeaconScript,
  createCyberRangeRoom,
  executeRangeAction,
  isPrivateLabIp,
  MAX_PLAYERS_PER_TEAM,
  projectRoomForPlayer,
  registerRealBlueMachine,
  startRangeMatch,
  submitRealMachineFlagCapture,
  tickRangeMatchSecond,
} from './cyberRangeEngine';

test('isPrivateLabIp allows RFC1918/WireGuard/Tailscale/loopback and blocks public internet IPs', () => {
  assert.equal(isPrivateLabIp('192.168.1.44').valid, true);
  assert.equal(isPrivateLabIp('10.42.0.15').valid, true);
  assert.equal(isPrivateLabIp('172.20.1.9').valid, true);
  assert.equal(isPrivateLabIp('100.88.12.5').valid, true); // Tailscale / WireGuard CGNAT
  assert.equal(isPrivateLabIp('127.0.0.1').valid, true);

  // Public IPs MUST be rejected
  assert.equal(isPrivateLabIp('8.8.8.8').valid, false);
  assert.equal(isPrivateLabIp('1.1.1.1').valid, false);
  assert.equal(isPrivateLabIp('172.32.0.1').valid, false);
  assert.equal(isPrivateLabIp('not-an-ip').valid, false);
});

test('Real-Machine 5v5 Mode registers defending computers, hides flags from Red, and tracks live beacon & flag ownership', () => {
  const room = createCyberRangeRoom({
    roomCode: 'REAL-5V5',
    name: 'Home Lab LAN Match',
    mode: 'real-machines',
    durationSec: 120,
    randomFn: () => 0.4,
  });

  addOrUpdateRoomPlayer(room, {
    id: 'b1',
    callsign: 'BlueHost1',
    team: 'blue',
    osPlatform: 'parrot-os',
    toolId: 'suricata-zeek',
    machineHostname: 'parrot-lab-01',
    labIp: '192.168.50.10',
  });
  addOrUpdateRoomPlayer(room, {
    id: 'r1',
    callsign: 'RedKali1',
    team: 'red',
    osPlatform: 'kali-linux',
    toolId: 'metasploit',
    machineHostname: 'kali-box-01',
    labIp: '192.168.50.25',
  });

  // Cannot start real-machine match with 0 enrolled defending machines
  assert.equal(startRangeMatch(room, 'b1').ok, false);

  // Reject public IP enrollment
  const badIp = registerRealBlueMachine(room, {
    playerId: 'b1',
    hostname: 'external-box',
    labIp: '8.8.4.4',
    osPlatform: 'parrot-os',
    consentConfirmed: true,
  });
  assert.equal(badIp.ok, false);

  // Enroll real private lab machine
  const enrolled = registerRealBlueMachine(room, {
    playerId: 'b1',
    hostname: 'parrot-lab-01',
    labIp: '192.168.50.10',
    osPlatform: 'parrot-os',
    exposedPorts: '22, 80, 8080',
    consentConfirmed: true,
    randomFn: () => 0.5,
  });
  assert.equal(enrolled.ok, true);
  assert.equal(room.nodes.length, 1);

  // Start match
  assert.equal(startRangeMatch(room, 'b1', () => 0.5).ok, true);

  // Blue owner sees their own machine flag & beacon secret; Red NEVER sees either!
  const blueView = projectRoomForPlayer(room, 'blue', 'b1');
  const redView = projectRoomForPlayer(room, 'red', 'r1');
  assert.ok(blueView.nodes[0].ownerFlagPreview?.startsWith('PLATY-KOTH-'));
  assert.ok(blueView.nodes[0].agentSecretPreview?.startsWith('AGENT-'));
  assert.equal(redView.nodes[0].ownerFlagPreview, null);
  assert.equal(redView.nodes[0].agentSecretPreview, null);

  // Host beacon rejects invalid secret
  const badBeacon = applyHostBeaconHeartbeat(room, {
    nodeId: room.nodes[0].id,
    agentSecret: 'WRONG-SECRET',
    kingTeam: 'red',
  });
  assert.equal(badBeacon.ok, false);

  // Valid flag capture flips ownership to Red
  const actualFlag = room.nodes[0].ownershipFlag;
  const wrongFlag = submitRealMachineFlagCapture(room, {
    playerId: 'r1',
    nodeId: room.nodes[0].id,
    submittedFlag: 'PLATY-KOTH-FAKE-0000',
  });
  assert.equal(wrongFlag.ok, false);

  const captureOk = submitRealMachineFlagCapture(room, {
    playerId: 'r1',
    nodeId: room.nodes[0].id,
    submittedFlag: actualFlag,
  });
  assert.equal(captureOk.ok, true);
  assert.equal(room.nodes[0].owner, 'red');

  // Host beacon can also flip ownership back to Blue when king.txt changes on the actual computer
  const beaconOk = applyHostBeaconHeartbeat(room, {
    nodeId: room.nodes[0].id,
    agentSecret: room.nodes[0].agentSecret,
    kingTeam: 'blue',
    kingCallsign: 'BlueHost1',
  });
  assert.equal(beaconOk.ok, true);
  assert.equal(beaconOk.ownerChanged, true);
  assert.equal(room.nodes[0].owner, 'blue');

  // Verify beacon scripts generate cleanly for Linux & Windows
  const sh = buildHostBeaconScript({
    os: 'linux',
    serverOrigin: 'https://lab.example',
    roomCode: 'REAL-5V5',
    nodeId: room.nodes[0].id,
    agentSecret: room.nodes[0].agentSecret,
    initialFlag: room.nodes[0].ownershipFlag,
  });
  assert.ok(sh.includes('king.txt') && sh.includes('/api/multiplayer/rooms/REAL-5V5/host-heartbeat'));
});

test('6v6 roster enforces 6 players per team and Sandboxed Mode tracks fog-of-war + timer win', () => {
  const room = createCyberRangeRoom({
    roomCode: 'SBX-6V6',
    mode: 'sandbox-range',
    durationSec: 120,
    randomFn: () => 0.25,
  });

  for (let i = 1; i <= MAX_PLAYERS_PER_TEAM; i++) {
    assert.equal(
      addOrUpdateRoomPlayer(room, {
        id: `b${i}`,
        callsign: `Blue${i}`,
        team: 'blue',
        osPlatform: 'windows-secops',
        toolId: 'wazuh-sysmon',
      }).ok,
      true
    );
  }
  assert.equal(MAX_PLAYERS_PER_TEAM, 6);
  assert.equal(
    addOrUpdateRoomPlayer(room, {
      id: 'b7',
      callsign: 'ExtraBlue',
      team: 'blue',
      osPlatform: 'kali-linux',
      toolId: 'nmap-wireshark',
    }).ok,
    false
  );
  assert.equal(
    addOrUpdateRoomPlayer(room, {
      id: 'r1',
      callsign: 'RedGhidra',
      team: 'red',
      osPlatform: 'arch-blackarch',
      toolId: 'ghidra',
    }).ok,
    true
  );

  startRangeMatch(room, 'b1', () => 0.25);
  let now = 1_700_000_000_000;
  const nodeId = room.nodes[0].id;
  assert.equal(executeRangeAction(room, { playerId: 'r1', nodeId, action: 'red-recon', nowMs: now }).ok, true);
  for (let i = 0; i < 4; i++) {
    now += ACTION_COOLDOWN_MS + 50;
    if (room.nodes[0].vulnerabilities[0].redValidationProgress >= 100) break;
    executeRangeAction(room, { playerId: 'r1', nodeId, action: 'red-analyze', nowMs: now });
  }
  now += ACTION_COOLDOWN_MS + 50;
  assert.equal(executeRangeAction(room, { playerId: 'r1', nodeId, action: 'red-capture', nowMs: now }).ok, true);
  assert.equal(room.nodes[0].owner, 'red');

  addRoomChatMessage(room, 'b1', 'blue', 'Defend Auth Bastion');
  assert.equal(projectRoomForPlayer(room, 'blue', 'b1').chat.length, 1);
  assert.equal(projectRoomForPlayer(room, 'red', 'r1').chat.length, 0);

  while (room.remainingSec > 0) tickRangeMatchSecond(room);
  assert.equal(room.phase, 'finished');
  assert.equal(room.winner, 'blue'); // Blue owns 4-1
});

test('1v1 through 6v6 team sizes enforce exact capacity limits and all 6 scenarios instantiate cleanly', async () => {
  const { RANGE_SCENARIOS, TEAM_SIZE_OPTIONS, buildRoomDirectorySummary } = await import('./cyberRangeEngine');
  assert.equal(TEAM_SIZE_OPTIONS.length, 6);
  assert.equal(TEAM_SIZE_OPTIONS[5].size, 6);
  assert.equal(RANGE_SCENARIOS.length, 6);

  // 1v1 Duel enforces max 1 player per team and scales sandbox topology to 3 tight nodes
  const duelRoom = createCyberRangeRoom({
    roomCode: 'DUEL-1V1',
    mode: 'sandbox-range',
    teamSize: 1,
    scenarioId: 'tactical-wireless-hq',
    randomFn: () => 0.3,
  });
  assert.equal(duelRoom.teamSize, 1);
  assert.equal(duelRoom.nodes.length, 3);
  assert.equal(buildRoomDirectorySummary(duelRoom).maxPerTeam, 1);
  assert.equal(
    addOrUpdateRoomPlayer(duelRoom, {
      id: 'b1',
      callsign: 'SoloBlue',
      team: 'blue',
      osPlatform: 'platypi-os',
      toolId: 'suricata-zeek',
    }).ok,
    true
  );
  // Second Blue player rejected in 1v1
  assert.equal(
    addOrUpdateRoomPlayer(duelRoom, {
      id: 'b2',
      callsign: 'ExtraBlue',
      team: 'blue',
      osPlatform: 'kali-linux',
      toolId: 'nmap-wireshark',
    }).ok,
    false
  );

  // 3v3 Squad across all 6 scenarios produces 5 nodes and enforces 3 per team
  for (const scenario of RANGE_SCENARIOS) {
    const r = createCyberRangeRoom({
      roomCode: `TEST-${scenario.id.slice(0, 4).toUpperCase()}`,
      mode: 'sandbox-range',
      teamSize: 3,
      scenarioId: scenario.id,
      randomFn: () => 0.5,
    });
    assert.equal(r.nodes.length, 5);
    assert.equal(r.teamSize, 3);
  }
});

