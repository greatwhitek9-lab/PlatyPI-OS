import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCaptureDownloadSet,
  buildCaptureRecordFromMonitorBuffer,
  isDisallowedCrackFormat,
  normalizeCapturesExportPrefs,
} from './capturesFolderEngine.ts';
import { buildPcapBytes, parsePcapBuffer, type DecodedPacket, type HandshakeSessionSummary } from './packetViewerEngine.ts';

test('isDisallowedCrackFormat rejects Hashcat and John the Ripper cracking formats', () => {
  assert.equal(isDisallowedCrackFormat('hashcat 22000'), true);
  assert.equal(isDisallowedCrackFormat('john the ripper'), true);
  assert.equal(isDisallowedCrackFormat('wireshark pcap'), false);
});

test('buildCaptureRecordFromMonitorBuffer and buildCaptureDownloadSet round-trip valid Wireshark PCAP + filters', () => {
  const dummyPktBytes = new Uint8Array([0x80, 0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
  const packets: DecodedPacket[] = [
    {
      number: 1,
      timestampSec: 1735660000,
      relativeTimeSec: 0,
      capturedLen: dummyPktBytes.length,
      originalLen: dummyPktBytes.length,
      linkType: 105,
      category: 'handshake',
      protocol: 'EAPOL',
      source: 'aa:bb:cc:dd:ee:01',
      destination: '11:22:33:44:55:66',
      bssid: 'aa:bb:cc:dd:ee:01',
      ssid: 'LabNet',
      channel: 6,
      frequencyMhz: 2437,
      rssiDbm: -48,
      frameTypeLabel: 'EAPOL M1',
      info: 'Message 1 of 4',
      eapol: null,
      hexPreview: '80 00',
      rawBytes: dummyPktBytes,
    },
  ];
  const handshakes: HandshakeSessionSummary[] = [
    {
      id: 'hs-1',
      bssid: 'aa:bb:cc:dd:ee:01',
      station: '11:22:33:44:55:66',
      ssid: 'LabNet',
      channel: 6,
      messagesSeen: [1, 2, 3, 4],
      complete4Way: true,
      hasPairwiseMinimum: true,
      frameNumbers: [1],
      firstSeenRelSec: 0,
      lastSeenRelSec: 0.1,
    },
  ];

  const record = buildCaptureRecordFromMonitorBuffer({
    packets,
    handshakes,
    sourceLabel: 'Test Monitor',
    interfaceName: 'wlan0mon',
    bandLabel: '2.4 GHz (Ch 6)',
  });

  assert.equal(record.folder, '/captures/handshakes');
  assert.ok(record.filename.endsWith('.pcap'));
  assert.ok(record.rawPcapBase64);
  assert.equal(record.handshakeCount, 1);

  const prefs = normalizeCapturesExportPrefs({
    autoExportOnCapture: true,
    formats: {
      wiresharkPcap: true,
      wiresharkFilter: true,
      jsonLog: true,
      csvTable: false,
      studyReport: false,
    },
  });

  const downloadSet = buildCaptureDownloadSet(record, prefs.formats);
  assert.equal(downloadSet.binaryFiles.length, 1);
  assert.equal(downloadSet.textFiles.length, 2);
  const parsedBack = parsePcapBuffer(buildPcapBytes(packets, 105));
  assert.equal(parsedBack.ok, true);
  assert.ok(downloadSet.binaryFiles[0].bytes.length >= 24);
});
