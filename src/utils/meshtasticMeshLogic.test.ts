import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MESHTASTIC_MAX_PAYLOAD_BYTES,
  getInitialMeshNodes,
  getInitialMeshMessages,
  validateMeshMessage,
  encodeWardriveMeshPacket,
  parseMeshtasticSerialLine,
  buildMeshtasticCliCommands,
  buildMeshWardriveGeoJson,
} from './meshtasticMeshLogic.ts';

test('getInitialMeshNodes seeds local Heltec T114 and peer nodes for monitored areas', () => {
  const nodes = getInitialMeshNodes('sydney-harbour', '2026-12-04T12:00:00.000Z');
  assert.ok(nodes.length >= 4);
  const local = nodes.find((n) => n.isLocal);
  assert.ok(local);
  assert.match(local.hardware, /T114/);
  assert.equal(local.hopsAway, 0);

  const msgs = getInitialMeshMessages('darwin-outback');
  assert.ok(msgs.some((m) => m.kind === 'wardrive-relay'));
});

test('validateMeshMessage enforces non-empty text and 228-byte LoRa payload limit', () => {
  assert.equal(validateMeshMessage('', 0).valid, false);
  assert.equal(validateMeshMessage('Relay check from T114', 1).valid, true);
  assert.equal(validateMeshMessage('A'.repeat(MESHTASTIC_MAX_PAYLOAD_BYTES + 1), 0).valid, false);
  assert.equal(validateMeshMessage('Test', 9).valid, false);
});

test('encodeWardriveMeshPacket packs Wi-Fi/BLE sightings cleanly within LoRa payload ceiling', () => {
  const encoded = encodeWardriveMeshPacket({
    nodeShortName: 'GD01',
    type: 'BLE',
    ssid: 'GotchiLab-Sensor',
    mac: 'd4:25:8b:41:90:12',
    channel: '37',
    rssiDbm: -56.4,
    lat: -33.8568,
    lon: 151.2153,
  });
  assert.equal(encoded.withinLoRaLimit, true);
  assert.ok(encoded.byteLength < MESHTASTIC_MAX_PAYLOAD_BYTES);
  assert.equal(
    encoded.payload,
    'WD|GD01|BLE|GotchiLab-Sensor|D4:25:8B:41:90:12|CH37|-56|-33.85680,151.21530'
  );
});

test('parseMeshtasticSerialLine parses raw wardrive packets, mesh chat messages, and node telemetry', () => {
  const wdEvent = parseMeshtasticSerialLine(
    'WD|KOAL|WIFI|SydneyMesh-AP|AA:BB:CC:DD:EE:FF|CH11|-63|-33.85680,151.21530',
    '2026-12-04T12:00:00.000Z'
  );
  assert.ok(wdEvent && wdEvent.kind === 'message');
  assert.ok(wdEvent.wardrive);
  assert.equal(wdEvent.wardrive.type, 'WIFI');
  assert.equal(wdEvent.wardrive.ssid, 'SydneyMesh-AP');
  assert.equal(wdEvent.wardrive.rssiDbm, -63);

  const chatEvent = parseMeshtasticSerialLine(
    'MESH_MSG|!m88c12|OUTB|0|6.5|1|Ridge repeater signal strong',
    '2026-12-04T12:00:00.000Z'
  );
  assert.ok(chatEvent && chatEvent.kind === 'message');
  assert.equal(chatEvent.message.fromShortName, 'OUTB');
  assert.equal(chatEvent.message.text, 'Ridge repeater signal strong');

  const nodeEvent = parseMeshtasticSerialLine(
    'MESH_NODE|!p73b04|PLAT|Platypus Scout|TRACKER|3.5|-92|1|82|-33.861,151.211'
  );
  assert.ok(nodeEvent && nodeEvent.kind === 'node');
  assert.equal(nodeEvent.node.id, '!p73b04');
  assert.equal(nodeEvent.node.role, 'TRACKER');
  assert.equal(nodeEvent.node.batteryPct, 82);
  assert.equal(nodeEvent.node.lat, -33.861);
  assert.equal(nodeEvent.node.lon, 151.211);
});

test('buildMeshtasticCliCommands and buildMeshWardriveGeoJson produce valid configs and GeoJSON', () => {
  const cmds = buildMeshtasticCliCommands('AU_915', 'SHORT_FAST', 'TRACKER', 'WardriveRelay', 'windows', 'COM8');
  assert.equal(cmds.length, 3);
  assert.match(cmds[0].command, /--port COM8/);
  assert.match(cmds[0].command, /lora\.region AU_915/);
  assert.match(cmds[0].command, /lora\.modem_preset SHORT_FAST/);
  assert.match(cmds[1].command, /position\.gps_mode ENABLED/);

  const nodes = getInitialMeshNodes('sydney-harbour');
  const geo = JSON.parse(
    buildMeshWardriveGeoJson(
      nodes,
      [
        {
          id: 'wd-1',
          fromNodeId: '!t114a01',
          fromShortName: 'GD01',
          type: 'BLE',
          ssid: 'LabNode',
          mac: 'D4:25:8B:41:90:12',
          channel: '37',
          rssiDbm: -55,
          lat: -33.8568,
          lon: 151.2153,
          timestampIso: '2026-12-04T12:00:00.000Z',
          rawPacket: 'WD|GD01|BLE|LabNode|D4:25:8B:41:90:12|CH37|-55|-33.85680,151.21530',
        },
      ],
      'AU_915'
    )
  );
  assert.equal(geo.type, 'FeatureCollection');
  assert.equal(geo.features.length, nodes.length + 1);
  assert.equal(geo.metadata.region, 'AU_915');
});
