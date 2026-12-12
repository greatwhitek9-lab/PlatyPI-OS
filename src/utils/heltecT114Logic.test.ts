import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HELTEC_T114_BOARD_SPECS,
  HELTEC_FIRMWARE_PROFILES,
  HELTEC_USB_FILTERS,
  validateHeltecBleConfig,
  buildHeltecControlCommand,
  buildHeltecSetupCommands,
  parseHeltecSerialTelemetryLine,
  parseHeltecGpsTelemetryLine,
  generateSimulatedHeltecBleFrames,
  buildBlePcapBytes,
} from './heltecT114Logic.ts';

test('Heltec T114 hardware specs expose nRF52840, USB VIDs, and DLT 256', () => {
  assert.match(HELTEC_T114_BOARD_SPECS.soc, /nRF52840/i);
  assert.equal(HELTEC_T114_BOARD_SPECS.pcapLinkType, 256);
  const vids = HELTEC_USB_FILTERS.map((f) => f.usbVendorId);
  assert.ok(vids.includes(0x239a));
  assert.ok(vids.includes(0x1915));
  assert.ok(vids.includes(0x2fe3));
  assert.equal(Object.keys(HELTEC_FIRMWARE_PROFILES).length, 5);
  assert.ok(HELTEC_FIRMWARE_PROFILES['platypus-ble-adapter']);
  assert.ok(HELTEC_FIRMWARE_PROFILES['naughty-platypus-companion']);
});

test('validateHeltecBleConfig enforces host internal Bluetooth isolation and channel bounds', () => {
  const ok = validateHeltecBleConfig({
    profileId: 'naughty-platypus-bridge',
    channel: 'all',
    phy: '1M',
    hostInternalBtIsolated: true,
    policyMode: 'receive-only',
    captureRssiFloorDbm: -90,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.errors.length, 0);

  const rejected = validateHeltecBleConfig({
    profileId: 'nrf-sniffer',
    channel: 37,
    phy: '2M',
    hostInternalBtIsolated: false,
    policyMode: 'receive-only',
    captureRssiFloorDbm: -90,
  });
  assert.equal(rejected.valid, false);
  assert.ok(rejected.errors.some((e) => e.includes('Host internal Bluetooth must remain isolated')));

  const codedWarn = validateHeltecBleConfig({
    profileId: 'naughty-platypus-bridge',
    channel: 38,
    phy: 'Coded-LR',
    hostInternalBtIsolated: true,
    policyMode: 'receive-only',
    captureRssiFloorDbm: -85,
  });
  assert.equal(codedWarn.valid, true);
  assert.equal(codedWarn.warnings.length, 2);
});

test('buildHeltecSetupCommands generates OS-specific commands for all firmware profiles', () => {
  const winSniffer = buildHeltecSetupCommands('nrf-sniffer', 37, '2M', 'windows', 'COM9');
  assert.equal(winSniffer.length, 3);
  assert.match(winSniffer[0].command, /sniffer_nrf52840_heltec_t114_v4\.1\.1\.uf2/);
  assert.match(winSniffer[2].command, /tshark.*COM9/);

  const linuxHci = buildHeltecSetupCommands('zephyr-hci-usb', 'all', '1M', 'linux-wsl2');
  assert.equal(linuxHci.length, 3);
  assert.match(linuxHci[1].command, /hciconfig hci1 up/);
  assert.match(linuxHci[2].command, /btmon -i hci1/);

  const winBridge = buildHeltecSetupCommands('naughty-platypus-bridge', 39, 'Coded-LR', 'windows', 'COM5');
  assert.match(winBridge[2].command, /COM5/);
  assert.match(winBridge[2].command, /CH=39 PHY=Coded-LR/);

  const androidPlatypus = buildHeltecSetupCommands('platypus-ble-adapter', 'all', '1M', 'android-termux');
  assert.equal(androidPlatypus.length, 3);
  assert.match(androidPlatypus[1].command, /termux-usb|termux-wifi-scaninfo|termux-location/i);

  const linuxCompanion = buildHeltecSetupCommands('naughty-platypus-companion', 37, '2M', 'linux-wsl2');
  assert.equal(linuxCompanion.length, 3);
  assert.match(linuxCompanion[1].command, /platypi-t114|ttyACM0|btattach/i);
});

test('parseHeltecSerialTelemetryLine parses Platypus, NaughtyPlatypusCompanion, BLE_ADV, and JSON lines', () => {
  const pipeFrame = parseHeltecSerialTelemetryLine(
    'BLE_ADV|d4:25:8b:41:90:12|-54|38|2M|Platypus-Beacon|0x181A|02010603031A18|Nordic Lab',
    '2026-12-04T12:00:00.000Z'
  );
  assert.ok(pipeFrame);
  assert.equal(pipeFrame.mac, 'D4:25:8B:41:90:12');
  assert.equal(pipeFrame.rssiDbm, -54);
  assert.equal(pipeFrame.channel, 38);
  assert.equal(pipeFrame.phy, '2M');
  assert.equal(pipeFrame.deviceName, 'Platypus-Beacon');
  assert.equal(pipeFrame.payloadHex, '02010603031A18');
  assert.equal(pipeFrame.source, 'serial-live');

  const platypusFrame = parseHeltecSerialTelemetryLine(
    'PLATYPUS|BLE|11:22:33:44:55:66|-48|37|2M|Platypus-Adapter-Node|0xFFFA|0201060303FAFF',
    '2026-12-04T12:00:00.000Z'
  );
  assert.ok(platypusFrame);
  assert.equal(platypusFrame.mac, '11:22:33:44:55:66');
  assert.equal(platypusFrame.firmwareTag, 'platypus');
  assert.equal(platypusFrame.rssiDbm, -48);

  const npcFrame = parseHeltecSerialTelemetryLine(
    'NPC_BLE|aa:11:bb:22:cc:33|-61|39|Coded-LR|Companion-Relay|0x180F|02010603030F18',
    '2026-12-04T12:00:00.000Z'
  );
  assert.ok(npcFrame);
  assert.equal(npcFrame.mac, 'AA:11:BB:22:CC:33');
  assert.equal(npcFrame.firmwareTag, 'naughty-platypus-companion');
  assert.equal(npcFrame.phy, 'Coded-LR');

  const jsonFrame = parseHeltecSerialTelemetryLine(
    '{"mac":"aa:bb:cc:dd:ee:ff","rssi":-68,"ch":39,"phy":"Coded-LR","name":"LoRa-BLE-Node","uuid":"0x180F","hex":"02 01 06 03 03 0F 18","fw":"platypus"}'
  );
  assert.ok(jsonFrame);
  assert.equal(jsonFrame.mac, 'AA:BB:CC:DD:EE:FF');
  assert.equal(jsonFrame.channel, 39);
  assert.equal(jsonFrame.phy, 'Coded-LR');
  assert.equal(jsonFrame.payloadHex, '02010603030F18');
  assert.equal(jsonFrame.firmwareTag, 'platypus');

  assert.equal(parseHeltecSerialTelemetryLine('INVALID_LINE'), null);
  assert.equal(parseHeltecSerialTelemetryLine('BLE_ADV|NOT_A_MAC|-50|37|1M|Test|0x180F|020106'), null);
});

test('parseHeltecGpsTelemetryLine parses Platypus GPS pipes, NMEA sentences, and JSON fixes', () => {
  const pipeGps = parseHeltecGpsTelemetryLine(
    'GPS|37.7749|-122.4194|22.5|10|2.8',
    '2026-12-10T10:00:00.000Z'
  );
  assert.ok(pipeGps);
  assert.equal(pipeGps.lat, 37.7749);
  assert.equal(pipeGps.lon, -122.4194);
  assert.equal(pipeGps.altitudeM, 22.5);
  assert.equal(pipeGps.satellites, 10);
  assert.equal(pipeGps.accuracyM, 2.8);

  const platypusGps = parseHeltecGpsTelemetryLine(
    'PLATYPUS|GPS|-33.8688|151.2093|14|9|3.1',
    '2026-12-10T10:00:00.000Z'
  );
  assert.ok(platypusGps);
  assert.equal(platypusGps.lat, -33.8688);
  assert.equal(platypusGps.lon, 151.2093);

  const nmeaRmc = parseHeltecGpsTelemetryLine(
    '$GPRMC,123519,A,4807.038,N,01131.000,E,022.4,084.4,230394,003.1,W*6A',
    '2026-12-10T10:00:00.000Z'
  );
  assert.ok(nmeaRmc);
  assert.ok(Math.abs(nmeaRmc.lat - 48.1173) < 0.001);
  assert.ok(Math.abs(nmeaRmc.lon - 11.516667) < 0.001);

  const jsonGps = parseHeltecGpsTelemetryLine(
    '{"type":"gps","lat":40.7128,"lon":-74.006,"alt":12,"sats":8,"acc":4.2}'
  );
  assert.ok(jsonGps);
  assert.equal(jsonGps.lat, 40.7128);
  assert.equal(jsonGps.lon, -74.006);

  assert.equal(parseHeltecGpsTelemetryLine('NOT_A_GPS_LINE'), null);
});

test('buildBlePcapBytes creates valid little-endian libpcap with DLT 256 (BLE LL w/ phdr)', () => {
  const frames = generateSimulatedHeltecBleFrames('all', '1M', -90, 1733300000000);
  assert.ok(frames.length >= 4);

  const bytes = buildBlePcapBytes(frames);
  assert.ok(bytes.length > 24);

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getUint32(0, true), 0xa1b2c3d4);
  assert.equal(view.getUint16(4, true), 2);
  assert.equal(view.getUint16(6, true), 4);
  assert.equal(view.getUint32(20, true), 256);

  // Verify first packet record lengths match and BLE Advertising Access Address is present
  const inclLen = view.getUint32(24 + 8, true);
  const origLen = view.getUint32(24 + 12, true);
  assert.equal(inclLen, origLen);
  assert.ok(inclLen >= 25);
  // Access address sits at offset 24 (global hdr) + 16 (rec hdr) + 10 (BLE phdr) = 50
  assert.equal(view.getUint32(50, true), 0x8e89bed6);
});

test('buildHeltecControlCommand generates sanitized serial control commands', () => {
  const startCmd = buildHeltecControlCommand('SCAN_START', {
    channel: 37,
    phy: '2M',
    captureRssiFloorDbm: -86,
  });
  assert.equal(startCmd, 'MODE=PASSIVE SCAN=START CH=37 PHY=2M RSSI_MIN=-86');

  const gattCmd = buildHeltecControlCommand(
    'GATT_READ',
    { channel: 'all', phy: '1M', captureRssiFloorDbm: -90 },
    'd4:25:8b:41:90:12',
    '0x181A'
  );
  assert.equal(gattCmd, 'GATT_READ_ONLY MAC=D4:25:8B:41:90:12 UUID=0x181A');

  const statusCmd = buildHeltecControlCommand('BOARD_STATUS', {
    channel: 'all',
    phy: '1M',
    captureRssiFloorDbm: -90,
  });
  assert.match(statusCmd, /NRF52840,SX1262/);
});
