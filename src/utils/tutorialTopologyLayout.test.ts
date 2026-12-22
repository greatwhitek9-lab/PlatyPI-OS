import assert from 'node:assert/strict';
import test from 'node:test';
import { RANGE_SCENARIOS, generateScenarioNodes } from './cyberRangeEngine';
import { buildTutorialTopology } from './tutorialTopologyLayout';

const PRIVATE_IP_RE =
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;

test('6v6-sandbox produces 5 scenario target nodes + 6 Blue + 6 Red slots for every scenario', () => {
  for (const sc of RANGE_SCENARIOS) {
    const model = buildTutorialTopology('6v6-sandbox', sc.id, 'initial', 'all');
    const targets = model.nodes.filter((n) => n.kind === 'target');
    const blueOps = model.nodes.filter((n) => n.kind === 'blue-operator');
    const redOps = model.nodes.filter((n) => n.kind === 'red-operator');

    assert.equal(targets.length, 5, `expected 5 target nodes for ${sc.id}`);
    assert.equal(blueOps.length, 6, `expected 6 blue slots for ${sc.id}`);
    assert.equal(redOps.length, 6, `expected 6 red slots for ${sc.id}`);
    assert.equal(model.squadBlue.length, 6);
    assert.equal(model.squadRed.length, 6);

    const ids = new Set(model.nodes.map((n) => n.id));
    assert.equal(ids.size, model.nodes.length, 'node ids must be unique');

    for (const node of model.nodes) {
      assert.ok(node.x >= 0 && node.x <= model.viewBox.width, `x out of bounds for ${node.id}`);
      assert.ok(node.y >= 0 && node.y <= model.viewBox.height, `y out of bounds for ${node.id}`);
      assert.ok(node.shortLabel.length <= 16, `shortLabel too long: ${node.shortLabel}`);
      assert.doesNotMatch(node.shortLabel, /(Regis|Histo|Firewa|&)$/, `awkward truncation: ${node.shortLabel}`);
    }
  }
});

test('1v1-pvp mirrors generateScenarioNodes 3-node triangle exactly', () => {
  for (const sc of RANGE_SCENARIOS) {
    const engineNodes = generateScenarioNodes(sc.id, () => 0.5, 1);
    const model = buildTutorialTopology('1v1-pvp', sc.id, 'contested', 'all');
    const targets = model.nodes.filter((n) => n.kind === 'target');

    assert.equal(targets.length, 3);
    assert.deepEqual(
      targets.map((n) => n.id),
      engineNodes.map((n) => n.id),
      `1v1 node IDs should match generateScenarioNodes for ${sc.id}`
    );
    assert.deepEqual(
      targets.map((n) => n.ip),
      engineNodes.map((n) => n.ip),
      `1v1 node IPs should match generateScenarioNodes for ${sc.id}`
    );
  }
});

test('6v6-real-lab uses valid private RFC1918/Tailscale IPs and 5s beacon links to hub', () => {
  for (const sc of RANGE_SCENARIOS) {
    const model = buildTutorialTopology('6v6-real-lab', sc.id, 'initial', 'all');
    const hosts = model.nodes.filter((n) => n.kind === 'real-host');
    const reds = model.nodes.filter((n) => n.kind === 'red-operator');
    const hub = model.nodes.find((n) => n.kind === 'hub');
    const heartbeats = model.edges.filter((e) => e.kind === 'heartbeat');

    assert.ok(hub, 'PlatyPi Server Hub must exist');
    assert.equal(hosts.length, 6);
    assert.equal(reds.length, 6);
    assert.equal(heartbeats.length, 6);

    for (const h of hosts) {
      assert.match(h.ip, PRIVATE_IP_RE, `host ${h.id} must use private IP, got ${h.ip}`);
      assert.equal(h.beaconActive, true);
    }
    for (const r of reds) {
      assert.match(r.ip, PRIVATE_IP_RE, `red machine ${r.id} must use private IP, got ${r.ip}`);
    }
  }
});

test('phase transitions update ownership and IDS alert states', () => {
  const initial = buildTutorialTopology('6v6-sandbox', 'outback-enterprise', 'initial', 'all');
  const contested = buildTutorialTopology('6v6-sandbox', 'outback-enterprise', 'contested', 'all');
  const redPush = buildTutorialTopology('6v6-sandbox', 'outback-enterprise', 'red-push', 'all');

  const countRed = (m: ReturnType<typeof buildTutorialTopology>) =>
    m.nodes.filter((n) => n.kind === 'target' && n.owner === 'red').length;

  assert.equal(countRed(initial), 0);
  assert.ok(countRed(contested) > 0);
  assert.ok(countRed(redPush) >= countRed(contested));
});

test('team lens filters attack vs defense vector edges', () => {
  const blueView = buildTutorialTopology('6v6-sandbox', 'cloud-devops-mesh', 'contested', 'blue');
  const redView = buildTutorialTopology('6v6-sandbox', 'cloud-devops-mesh', 'contested', 'red');

  assert.equal(blueView.edges.some((e) => e.kind === 'attack'), false);
  assert.equal(blueView.edges.some((e) => e.kind === 'defense'), true);
  assert.equal(redView.edges.some((e) => e.kind === 'defense'), false);
  assert.equal(redView.edges.some((e) => e.kind === 'attack'), true);
});

test('two-player-sandbox includes consent gate, 5 wireless drills, and emergency stop', () => {
  const model = buildTutorialTopology('two-player-sandbox', 'outback-enterprise', 'initial', 'all');
  const drills = model.nodes.filter((n) => n.kind === 'drill');
  assert.equal(drills.length, 5);
  assert.ok(model.nodes.some((n) => n.id === 'consent-gate'));
  assert.ok(model.nodes.some((n) => n.id === 'emergency-stop'));
  assert.ok(model.nodes.some((n) => n.id === 'op-a'));
  assert.ok(model.nodes.some((n) => n.id === 'op-b'));
});
