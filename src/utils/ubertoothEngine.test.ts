import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLE_ADV_CHANNEL_FREQ,
  buildUbertoothArgv,
  decodeBleLinkLayerHex,
  describe24GhzCoexistence,
  parseUbertoothBtleOutput,
  parseUbertoothRxOutput,
  parseUbertoothSpecanOutput,
  parseUbertoothUtilOutput,
  UBERTOOTH_BOARD_SPECS,
  UBERTOOTH_UDEV_RULES,
  UBERTOOTH_USB_FILTERS,
  ubertoothPacketToFusedDetection,
  ubertoothPacketToHeltecFrame,
  validateSpecanBounds,
  validateUbertoothTargetMac,
} from './ubertoothEngine.ts';
import { buildBlePcapBytes } from './heltecT114Logic.ts';

test('Ubertooth One USB hardware specs and udev rules cover 1d50:6002 and DFU 6003', () => {
  assert.equal(UBERTOOTH_BOARD_SPECS.usbId, '1d50:6002');
  assert.equal(UBERTOOTH_BOARD_SPECS.vendorDecimal, 7504);
  assert.equal(UBERTOOTH_BOARD_SPECS.productDecimal, 24578);
  assert.ok(UBERTOOTH_USB_FILTERS.some((f) => f.vendorId === 0x1d50 && f.productId === 0x6002));
  assert.ok(UBERTOOTH_USB_FILTERS.some((f) => f.vendorId === 0x1d50 && f.productId === 0x6003));
  assert.match(UBERTOOTH_UDEV_RULES, /idVendor\}=="1d50".*idProduct\}=="6002"/);
  assert.equal(BLE_ADV_CHANNEL_FREQ[37], 2402);
  assert.equal(BLE_ADV_CHANNEL_FREQ[38], 2426);
  assert.equal(BLE_ADV_CHANNEL_FREQ[39], 2480);
});

test('validateUbertoothTargetMac and validateSpecanBounds enforce safe parameters', () => {
  assert.equal(validateUbertoothTargetMac('').valid, true);
  assert.equal(validateUbertoothTargetMac('aa-bb-cc-11-22-33').normalized, 'AA:BB:CC:11:22:33');
  assert.equal(validateUbertoothTargetMac('not-a-mac').valid, false);

  assert.equal(validateSpecanBounds(2402, 2480).valid, true);
  assert.equal(validateSpecanBounds(2300, 2480).valid, false);
  assert.equal(validateSpecanBounds(2450, 2440).valid, false);
});

test('buildUbertoothArgv builds exact safe CLI flags for all Ubertooth specialties', () => {
  const utilCmd = buildUbertoothArgv({ action: 'util-version' });
  assert.equal(utilCmd.binary, 'ubertooth-util');
  assert.deepEqual(utilCmd.args, ['-v']);

  const bleCmd = buildUbertoothArgv({
    action: 'ble-follow',
    advChannel: 38,
    targetMac: 'aa:bb:cc:dd:ee:ff',
    pcapFilename: 'lab_ble_trace',
  });
  assert.equal(bleCmd.binary, 'ubertooth-btle');
  assert.deepEqual(bleCmd.args, ['-f', '-A', '38', '-t', 'AA:BB:CC:DD:EE:FF', '-c', 'lab_ble_trace.pcap']);

  const rxCmd = buildUbertoothArgv({ action: 'bt-lap-survey' });
  assert.equal(rxCmd.binary, 'ubertooth-rx');
  assert.deepEqual(rxCmd.args, ['-z']);

  const specCmd = buildUbertoothArgv({ action: 'specan-sweep', lowMhz: 2402, highMhz: 2480 });
  assert.equal(specCmd.binary, 'ubertooth-specan');
  assert.deepEqual(specCmd.args, ['-l', '2402', '-u', '2480']);
});

test('parseUbertoothUtilOutput parses real firmware version, API, part ID, and serial', () => {
  const sample = [
    'Firmware version: 2020-12-R1 (API:1.07)',
    'Part ID: 26013F37',
    'Serial No: 0F0E0D0C0B0A09080706050403020100',
  ].join('\n');
  const parsed = parseUbertoothUtilOutput(sample);
  assert.equal(parsed.firmwareVersion, '2020-12-R1 (API:1.07)');
  assert.equal(parsed.partId, '26013F37');
  assert.match(parsed.serialNumber ?? '', /^0F0E0D/);
});

test('decodeBleLinkLayerHex dissects BLE Access Address, PDU header, little-endian AdvA MAC, and AD structures', () => {
  // Access Address: D6 BE 89 8E (LE for 0x8E89BED6)
  // Header: 0x40 (ADV_IND + TxAdd Random), Length: 21 (0x15)
  // AdvA (LE): 66 55 44 33 22 11 -> 11:22:33:44:55:66
  // AD1: 02 01 06 (Flags)
  // AD2: 03 03 AA FE (16-bit Service UUID 0xFEAA Eddystone)
  // AD3: 07 09 50 6C 61 74 79 31 ("Platy1")
  const rawHex = 'D6 BE 89 8E 40 15 66 55 44 33 22 11 02 01 06 03 03 AA FE 07 09 50 6C 61 74 79 31';
  const decoded = decodeBleLinkLayerHex(rawHex);
  assert.equal(decoded.valid, true);
  assert.equal(decoded.hasAccessAddress, true);
  assert.equal(decoded.accessAddressHex, '8E89BED6');
  assert.equal(decoded.pduTypeName, 'ADV_IND');
  assert.equal(decoded.txAddRandom, true);
  assert.equal(decoded.advertiserMac, '11:22:33:44:55:66');
  assert.equal(decoded.localName, 'Platy1');
  assert.deepEqual(decoded.serviceUuids, ['0xFEAA']);
  assert.equal(decoded.adStructures.length, 3);
});

test('parseUbertoothBtleOutput, sensor fusion mapping, and DLT 256 PCAP export work end-to-end', () => {
  const sample = [
    'systime=1735000000 freq=2426 addr=8e89bed6 delta_t=1.20 ms rssi=-51',
    'AdvA: 11:22:33:44:55:66 (random)',
    'Type: ADV_IND',
    'Data: 40 15 66 55 44 33 22 11 02 01 06 03 03 FA FF 07 09 52 49 44 2D 30 31',
  ].join('\n');

  const packets = parseUbertoothBtleOutput(sample, '2026-12-17T00:00:00.000Z');
  assert.equal(packets.length, 1);
  assert.equal(packets[0].channel, 38);
  assert.equal(packets[0].rssiDbm, -51);
  assert.equal(packets[0].mac, '11:22:33:44:55:66');
  assert.equal(packets[0].deviceName, 'RID-01');
  assert.equal(packets[0].serviceUuid, '0xFFFA');

  const fused = ubertoothPacketToFusedDetection(packets[0]);
  assert.equal(fused.primarySource, 'ubertooth-one');
  assert.equal(fused.category, 'drone');
  assert.match(fused.matchedSignature ?? '', /0xFFFA/);

  const heltecFrame = ubertoothPacketToHeltecFrame(packets[0]);
  const pcap = Buffer.from(buildBlePcapBytes([heltecFrame]));
  assert.equal(pcap.readUInt32LE(0), 0xa1b2c3d4);
  assert.equal(pcap.readUInt32LE(20), 256);
});

test('parseUbertoothRxOutput extracts Classic BT LAP/UAP observations', () => {
  const sample = [
    'systime=1735000010 ch=39 LAP=9e8b33 UAP=0x4c err=0 clkn=1234 clk_offset=999 s=-54 n=-89 snr=35',
    'systime=1735000011 ch=12 LAP=3a4f12 err=1 clkn=5678 clk_offset=120 s=-68 n=-90 snr=22',
  ].join('\n');

  const obs = parseUbertoothRxOutput(sample);
  assert.equal(obs.length, 2);
  assert.equal(obs[0].lap, '9E8B33');
  assert.equal(obs[0].uap, '4C');
  assert.equal(obs[0].snrDb, 35);
  assert.equal(obs[1].lap, '3A4F12');
  assert.equal(obs[1].uap, null);
});

test('parseUbertoothSpecanOutput aggregates 2.4 GHz RSSI sweeps and labels Wi-Fi/BLE coexistence', () => {
  const sample = [
    '2402 MHz: -58 dBm',
    '2412 MHz: -42 dBm',
    '2426 MHz: -64 dBm',
    '2480 MHz: -71 dBm',
  ].join('\n');
  const points = parseUbertoothSpecanOutput(sample);
  assert.equal(points.length, 4);
  assert.equal(points[0].freqMhz, 2402);
  assert.equal(points[0].bleChannel, 'BLE ADV CH 37');
  assert.equal(points[1].wifiOverlap, 'Wi-Fi CH 1');
  assert.equal(points[3].bleChannel, 'BLE ADV CH 39');
  assert.equal(describe24GhzCoexistence(2437).wifiOverlap, 'Wi-Fi CH 6');
});
