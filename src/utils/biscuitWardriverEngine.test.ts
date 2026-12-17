import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BISCUIT_BOARD_SPECS,
  BISCUIT_UDEV_RULES,
  BISCUIT_USB_FILTERS,
  BISCUIT_WEB_SERIAL_FILTERS,
  biscuitEntriesToFusedDetections,
  buildBiscuitSerialCommand,
  parseBiscuitTelemetryStream,
  parseNmeaGpsSentence,
  validateBiscuitSerialPortPath,
} from './biscuitWardriverEngine.ts';
import { generateCustomWordlist, SEC_LISTS_DATABASE } from './wordlistsDatabase.ts';

test('Biscuit and Biscuit Pro hardware definitions cover Espressif USB-C & UART bridge filters and udev rules', () => {
  assert.equal(BISCUIT_BOARD_SPECS.models.length, 2);
  assert.ok(BISCUIT_USB_FILTERS.some((f) => f.vendorId === 0x303a && f.productId === 0x1001));
  assert.ok(BISCUIT_USB_FILTERS.some((f) => f.vendorId === 0x303a && f.productId === 0x80c2));
  assert.ok(BISCUIT_WEB_SERIAL_FILTERS.some((f) => f.usbVendorId === 0x10c4));
  assert.match(BISCUIT_UDEV_RULES, /SYMLINK\+="platypi-biscuit"/);
  assert.equal(buildBiscuitSerialCommand('SCAN START'), 'SCAN START\r\n');
  assert.equal(validateBiscuitSerialPortPath('/dev/platypi-biscuit').valid, true);
  assert.equal(validateBiscuitSerialPortPath('com7').sanitized, 'COM7');
  assert.equal(validateBiscuitSerialPortPath('/dev/ttyACM0; rm -rf /').valid, false);
});

test('parseNmeaGpsSentence parses valid GPGGA/GNGGA coordinates and rejects unfixed zero sentences', () => {
  const valid = parseNmeaGpsSentence('$GNGGA,123519,3746.4960,N,12225.1640,W,1,09,0.9,18.4,M,0.0,M,,*47');
  assert.ok(valid !== null);
  assert.equal(valid.source, 'biscuit-gps');
  assert.ok(Math.abs(valid.lat - 37.774933) < 0.001);
  assert.ok(Math.abs(valid.lon - -122.4194) < 0.001);
  assert.equal(valid.satellites, 9);

  const noFix = parseNmeaGpsSentence('$GPGGA,123519,0000.0000,N,00000.0000,E,0,00,99.9,0.0,M,0.0,M,,*6A');
  assert.equal(noFix, null);
});

test('parseBiscuitTelemetryStream parses WiGLE CSV, pipe telemetry, JSON, and converts to Sensor Fusion detections', () => {
  const stream = [
    'Biscuit Pro v2.4 online',
    'WigleWifi-1.4,appRelease=BiscuitPro,model=BiscuitPro,release=2.4,device=ESP32S3,display=OLED,board=BiscuitPro,brand=Biscuit',
    'MAC,SSID,AuthMode,FirstSeen,Channel,RSSI,CurrentLatitude,CurrentLongitude,AltitudeMeters,AccuracyMeters,Type',
    'AA:BB:CC:11:22:33,Flock-Cam-04,[WPA2-PSK-CCMP][ESS],2026-12-17 02:30:00,6,-54,37.7749,-122.4194,14.5,5.0,WIFI',
    'WD|BLE|11:22:33:44:55:66|RID-Drone-77|[BLE]|37|-61|37.7751,-122.4192|15.0|4.2'.replace(',', '|'),
    '{"ssid":"LabGuest","bssid":"DE:AD:BE:EF:00:01","rssi":-68,"channel":11,"lat":37.7755,"lon":-122.4190,"type":"WIFI"}',
  ].join('\n');

  const parsed = parseBiscuitTelemetryStream(stream, '2026-12-17T02:30:00.000Z');
  assert.equal(parsed.modelDetected, 'biscuit-pro');
  assert.equal(parsed.entries.length, 3);
  assert.equal(parsed.entries[0].ssid, 'Flock-Cam-04');
  assert.equal(parsed.entries[0].authMode, '[WPA2-PSK-CCMP][ESS]');
  assert.equal(parsed.entries[1].type, 'BLE');
  assert.equal(parsed.entries[2].mac, 'DE:AD:BE:EF:00:01');
  assert.ok(parsed.gpsFix !== null);

  const fused = biscuitEntriesToFusedDetections(parsed.entries, 'biscuit-pro');
  assert.equal(fused.length, 3);
  assert.equal(fused[0].primarySource, 'biscuit-wardriver');
  assert.equal(fused[0].category, 'flock-camera');
  assert.equal(fused[0].geoFix?.gpsSource, 'biscuit-gps');
});

test('SEC_LISTS_DATABASE exposes rockyou.txt, wireless/web/subdomain wordlists, and generates custom mutations', () => {
  assert.ok(SEC_LISTS_DATABASE.some((w) => w.id === 'rockyou' && w.filename === 'rockyou.txt'));
  assert.ok(SEC_LISTS_DATABASE.some((w) => w.category === 'WPA/Wireless'));
  const custom = generateCustomWordlist({
    baseWords: ['platypi'],
    appendNumbers: true,
    appendSpecial: true,
    leetSpeak: true,
    minLen: 4,
  });
  assert.ok(custom.includes('platypi123'));
  assert.ok(custom.includes('pl@typ1'));
});
