import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePcapBuffer } from './packetViewerEngine.ts';
import {
  aggregateWifiApSummaries,
  buildBeaconRawBytes,
  buildEapolHandshakeRawBytes,
  buildWifiSnifferCaptureRecord,
  buildWifiSnifferPcapBytes,
  computeWifiSnifferStats,
  create80211ReferenceBurstPackets,
  filterWifiSnifferPackets,
  parse80211FrameBytes,
  parseWifiIngestText,
  parseWifiScanDetectionsToPackets,
} from './wifiPacketSnifferEngine.ts';

test('buildBeaconRawBytes & parse80211FrameBytes dissect SSID, channel, and WPA3 RSN IE', () => {
  const bytes = buildBeaconRawBytes({
    bssid: '18:E8:29:4A:12:C0',
    ssid: 'OutbackSec-5G',
    channel: 36,
    security: 'WPA3-SAE',
  });
  const parsed = parse80211FrameBytes(bytes, {
    seq: 1,
    rssiDbm: -45,
    source: '80211-test-burst',
  });
  assert.equal(parsed.frameKind, 'BEACON');
  assert.equal(parsed.ssid, 'OutbackSec-5G');
  assert.equal(parsed.bssid, '18:E8:29:4A:12:C0');
  assert.equal(parsed.channel, 36);
  assert.equal(parsed.band, '5 GHz');
  assert.equal(parsed.security, 'WPA3-SAE');
  assert.ok(parsed.infoElements.some((ie) => ie.tagId === 0x30));
});

test('buildEapolHandshakeRawBytes encodes EAPOL M1 and M2 handshake state accurately', () => {
  const m1 = parse80211FrameBytes(
    buildEapolHandshakeRawBytes({
      bssid: '18:E8:29:4A:12:C0',
      stationMac: 'D8:3A:DD:77:88:99',
      messageNumber: 1,
    }),
    { seq: 2, source: '80211-test-burst' }
  );
  const m2 = parse80211FrameBytes(
    buildEapolHandshakeRawBytes({
      bssid: '18:E8:29:4A:12:C0',
      stationMac: 'D8:3A:DD:77:88:99',
      messageNumber: 2,
    }),
    { seq: 3, source: '80211-test-burst' }
  );
  assert.equal(m1.frameKind, 'EAPOL_M1');
  assert.equal(m1.eapolMessageNumber, 1);
  assert.equal(m2.frameKind, 'EAPOL_M2');
  assert.equal(m2.eapolMessageNumber, 2);
});

test('create80211ReferenceBurstPackets, AP aggregation, and filtering work end-to-end', () => {
  const burst = create80211ReferenceBurstPackets(1, Date.now());
  assert.equal(burst.length, 5);
  const aps = aggregateWifiApSummaries(burst);
  assert.equal(aps.length, 2);
  const corpAp = aps.find((a) => a.ssid === 'CorpLab-WPA3');
  assert.ok(corpAp);
  assert.equal(corpAp.hasPairwiseHandshake, true);
  assert.deepEqual(corpAp.eapolMessages, [1, 2]);

  const stats = computeWifiSnifferStats(burst, aps);
  assert.equal(stats.totalCount, 5);
  assert.equal(stats.handshakeCount, 2);
  assert.equal(stats.deauthCount, 1);

  const hsOnly = filterWifiSnifferPackets(burst, {
    category: 'handshake',
    channel: 'all',
    selectedBssid: null,
    query: '',
  });
  assert.equal(hsOnly.length, 2);
});

test('parseWifiScanDetectionsToPackets & parseWifiIngestText parse structured, tshark, and raw hex inputs', () => {
  const fromScan = parseWifiScanDetectionsToPackets(
    [{ ssid: 'HostNet', bssid: 'dc:a6:32:11:22:33', channel: 11, band: '2.4 GHz', rssiDbm: -55, security: 'WPA2-PSK' }],
    1,
    Date.now()
  );
  assert.equal(fromScan.length, 1);
  assert.equal(fromScan[0].ssid, 'HostNet');
  assert.equal(fromScan[0].channel, 11);

  const ingested = parseWifiIngestText(
    'AP|FieldAP|A0:36:BC:01:02:03|149|-50|WPA3-SAE\nEAPOL|FieldAP|A0:36:BC:01:02:03|D8:3A:DD:10:20:30|M1|149|-51',
    10,
    Date.now()
  );
  assert.equal(ingested.length, 2);
  assert.equal(ingested[0].frameKind, 'BEACON');
  assert.equal(ingested[1].frameKind, 'EAPOL_M1');
});

test('buildWifiSnifferPcapBytes & buildWifiSnifferCaptureRecord produce valid parseable libpcap', () => {
  const burst = create80211ReferenceBurstPackets(1, Date.now());
  const aps = aggregateWifiApSummaries(burst);
  const pcapBytes = buildWifiSnifferPcapBytes(burst);
  const parsed = parsePcapBuffer(pcapBytes);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.packets.length, 5);

  const record = buildWifiSnifferCaptureRecord(burst, aps);
  assert.equal(record.folder, '/captures/handshakes');
  assert.equal(record.dataKind, 'handshakes');
  assert.equal(record.handshakeCount, 2);
  assert.ok(record.rawPcapBase64 && record.rawPcapBase64.length > 32);
});
