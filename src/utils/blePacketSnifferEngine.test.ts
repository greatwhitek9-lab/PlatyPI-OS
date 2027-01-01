/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSnifferPcapBytes,
  computeSnifferStats,
  createAdvertisementPacket,
  createGattReadPacket,
  createSigReferenceBurstPackets,
  decodeBluetoothSigGattValue,
  filterSnifferPackets,
  formatHexAsciiRows,
  formatSnifferExportCsv,
  formatSnifferExportJson,
  normalizeBleUuid,
  normalizeHexPayload,
  parseSnifferIngestText,
  serializeWebBleAdvertisementToAdBytes,
} from './blePacketSnifferEngine';

test('normalizeBleUuid collapses Bluetooth SIG 128-bit base UUIDs and named UUIDs', () => {
  assert.equal(normalizeBleUuid('00002a19-0000-1000-8000-00805f9b34fb'), '0x2A19');
  assert.equal(normalizeBleUuid('180f'), '0x180F');
  assert.equal(normalizeBleUuid('battery_service'), '0x180F');
  assert.equal(
    normalizeBleUuid('6e400001-b5a3-f393-e0a9-e50e24dcca9e'),
    '6E400001-B5A3-F393-E0A9-E50E24DCCA9E'
  );
});

test('decodeBluetoothSigGattValue decodes Battery, Device Info UTF-8, Heart Rate, and Temp characteristics', () => {
  const bat = decodeBluetoothSigGattValue('0x180F', '0x2A19', [84]);
  assert.equal(bat.characteristicName, 'Battery Level');
  assert.equal(bat.formattedValue, '84% Battery');

  const mfg = decodeBluetoothSigGattValue(
    '0x180A',
    '0x2A29',
    [0x4b, 0x6f, 0x61, 0x6c, 0x61, 0x4c, 0x61, 0x62, 0x73]
  );
  assert.equal(mfg.formattedValue, '"KoalaLabs"');

  const hr = decodeBluetoothSigGattValue('0x180D', '0x2A37', [0x06, 72]);
  assert.equal(hr.formattedValue, '72 bpm · Contact OK');

  const temp = decodeBluetoothSigGattValue('0x181A', '0x2A6E', [0xa2, 0x08]); // 0x08A2 = 2210 -> 22.10 °C
  assert.equal(temp.formattedValue, '22.10 °C');
});

test('serializeWebBleAdvertisementToAdBytes encodes Web Bluetooth advertisement fields into valid AD TLV bytes', () => {
  const mfgView = new DataView(new Uint8Array([0x01, 0x02, 0x03]).buffer);
  const svcView = new DataView(new Uint8Array([0x64]).buffer);
  const bytes = serializeWebBleAdvertisementToAdBytes({
    device: { id: 'dev-1', name: 'PlatySensor' },
    txPower: -4,
    uuids: ['0000180f-0000-1000-8000-00805f9b34fb'],
    manufacturerData: new Map([[0x0059, mfgView]]),
    serviceData: new Map([['0x180F', svcView]]),
  });

  const pkt = createAdvertisementPacket({
    seq: 1,
    channel: 37,
    rssiDbm: -58,
    txPowerDbm: -4,
    rawHex: bytes.map((b) => b.toString(16).padStart(2, '0')).join(' '),
    source: 'web-bluetooth-scan',
  });

  assert.equal(pkt.category, 'advertisement');
  assert.equal(pkt.deviceName, 'PlatySensor');
  assert.equal(pkt.serviceUuid, '0x180F');
  assert.equal(pkt.vendorHint, 'Nordic Semiconductor ASA');
  assert.ok(pkt.adStructures.some((ad) => ad.typeHex === '0x09' && ad.decoded === '"PlatySensor"'));
  assert.ok(pkt.adStructures.some((ad) => ad.typeHex === '0xFF' && ad.decoded.includes('Nordic')));
});

test('parseSnifferIngestText handles raw hex AD payloads, GATT lines, and Heltec/btmon telemetry', () => {
  const rawInput = [
    '02 01 06 07 09 50 6C 61 74 79 50',
    'GATT|KoalaTag|D8:3A:DD:10:44:9B|0x180F|0x2A19|54|0x0014',
    'GATT_NOTIFY service=0x180D char=0x2A37 hex="06 48" dev="PulseStrap" mac=AA:BB:CC:11:22:33',
    'PLATYPUS|BLE|11:22:33:44:55:66|-62|39|1M|LabNode|0x181A|02010608094C61624E6F6465',
  ].join('\n');

  const parsed = parseSnifferIngestText(rawInput, 10, 1000, 3500);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].category, 'advertisement');
  assert.equal(parsed[0].deviceName, 'PlatyP');

  assert.equal(parsed[1].category, 'gatt-read');
  assert.equal(parsed[1].pduType, 'GATT_READ');
  assert.equal(parsed[1].decodedSummary, 'Battery Level: 84% Battery');
  assert.equal(parsed[1].attHandle, '0x0014');

  assert.equal(parsed[2].category, 'gatt-read');
  assert.equal(parsed[2].pduType, 'GATT_NOTIFY');
  assert.equal(parsed[2].decodedSummary, 'Heart Rate Measurement: 72 bpm · Contact OK');

  assert.equal(parsed[3].category, 'advertisement');
  assert.equal(parsed[3].channel, 39);
  assert.equal(parsed[3].freqMhz, 2480);
});

test('filtering, stats, hex/ascii formatting, and exports work accurately on mixed packets', () => {
  const burst = createSigReferenceBurstPackets(1, 10_000, 12_500);
  assert.equal(burst.length, 4);

  const gattOnly = filterSnifferPackets(burst, {
    category: 'gatt-read',
    channel: 'all',
    query: '',
  });
  assert.equal(gattOnly.length, 2);

  const ch38Only = filterSnifferPackets(burst, {
    category: 'all',
    channel: 38,
    query: 'nordic',
  });
  assert.equal(ch38Only.length, 1);
  assert.equal(ch38Only[0].pduType, 'SCAN_RSP');

  const stats = computeSnifferStats(burst);
  assert.equal(stats.totalCount, 4);
  assert.equal(stats.advCount, 2);
  assert.equal(stats.gattReadCount, 2);
  assert.equal(stats.uniqueDevices, 2);
  assert.equal(stats.channelCounts.ch37, 1);
  assert.equal(stats.channelCounts.ch38, 1);
  assert.equal(stats.channelCounts.gattLink, 2);

  const rows = formatHexAsciiRows([0x4b, 0x6f, 0x61, 0x6c, 0x61, 0x00, 0x54, 0x48, 0x21], 8);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].offsetHex, '0000');
  assert.equal(rows[0].ascii, 'Koala.TH');
  assert.equal(rows[1].offsetHex, '0008');
  assert.equal(rows[1].ascii, '!');

  const pcapBytes = buildSnifferPcapBytes(burst);
  // Little-endian libpcap magic: D4 C3 B2 A1
  assert.equal(pcapBytes[0], 0xd4);
  assert.equal(pcapBytes[1], 0xc3);
  assert.equal(pcapBytes[2], 0xb2);
  assert.equal(pcapBytes[3], 0xa1);

  const csv = formatSnifferExportCsv(burst);
  assert.ok(csv.includes('GATT_READ'));
  assert.ok(csv.includes('KoalaBeacon-ENV'));

  const json = JSON.parse(formatSnifferExportJson(burst)) as { packetCount: number };
  assert.equal(json.packetCount, 4);

  const badHex = normalizeHexPayload('0xABC');
  assert.equal(badHex.valid, false);

  const gattPkt = createGattReadPacket({
    seq: 99,
    deviceName: 'Headset',
    macOrDeviceId: 'AA:BB:CC:DD:EE:FF',
    serviceUuid: '0x184E',
    characteristicUuid: '0x2B7D',
    bytes: [160, 0, 2],
    source: 'web-bluetooth-gatt',
  });
  assert.equal(gattPkt.decodedSummary, 'Volume Control State: Volume 160/255');
});
