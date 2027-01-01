import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildCaptureDownloadSet,
  buildCaptureRecordFromMonitorBuffer,
  convertPcapToPcapngBytes,
  createAllPentestFormatsSelection,
  isDisallowedCrackFormat,
  isSafeRelativeCapturePath,
  normalizeCapturesExportPrefs,
  PENTEST_EXPORT_FORMAT_CATALOG,
  sanitizeCaptureFilename,
  validateCaptureExportSettingsInput,
} from './capturesFolderEngine.ts';
import {
  buildStoredCaptureZipBundle,
  deleteStoredCapture,
  getCapturesFolderStats,
  listStoredCaptures,
  readCapturesSettings,
  reexportAllStoredCaptures,
  renameStoredCapture,
  resolveConfinedCapturePath,
  saveCaptureWithConfiguredExports,
  writeCapturesSettings,
} from './capturesStoreServer.ts';
import { switchHostWifiInterfaceMode } from './hardwareAutoSetupServer.ts';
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

test('convertPcapToPcapngBytes and createAllPentestFormatsSelection produce all 9 pentest formats simultaneously', () => {
  const dummyPktBytes = new Uint8Array([0x80, 0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
  const record = buildCaptureRecordFromMonitorBuffer({
    packets: [
      {
        number: 1,
        timestampSec: 1735660000,
        relativeTimeSec: 0,
        capturedLen: dummyPktBytes.length,
        originalLen: dummyPktBytes.length,
        linkType: 105,
        category: 'management',
        protocol: '802.11',
        source: 'aa:bb:cc:dd:ee:01',
        destination: 'ff:ff:ff:ff:ff:ff',
        bssid: 'aa:bb:cc:dd:ee:01',
        ssid: 'AuditLab',
        channel: 36,
        frequencyMhz: 5180,
        rssiDbm: -52,
        frameTypeLabel: 'Beacon',
        info: 'Beacon SSID=AuditLab',
        eapol: null,
        hexPreview: '80 00',
        rawBytes: dummyPktBytes,
      },
    ],
    handshakes: [],
    sourceLabel: 'Test Sniffer',
    interfaceName: 'wlan1',
  });

  const allFormats = createAllPentestFormatsSelection(true);
  const dlSet = buildCaptureDownloadSet(record, allFormats);
  assert.equal(PENTEST_EXPORT_FORMAT_CATALOG.length, 9);
  assert.equal(dlSet.binaryFiles.length, 3); // .pcap, .pcapng, .cap
  assert.equal(dlSet.textFiles.length, 6); // .netxml, .wigle.csv, .txt, .json, .csv, .md
  const pcapngFile = dlSet.binaryFiles.find((f) => f.filename.endsWith('.pcapng'));
  assert.ok(pcapngFile);
  assert.equal(
    new DataView(pcapngFile.bytes.buffer, pcapngFile.bytes.byteOffset).getUint32(0, false),
    0x0a0d0d0a
  );
  const ngFromRaw = convertPcapToPcapngBytes(dlSet.binaryFiles[0].bytes);
  assert.ok(ngFromRaw.length >= 48);
});

test('isDisallowedCrackFormat and validateCaptureExportSettingsInput block hash-cracking converters', () => {
  assert.equal(isDisallowedCrackFormat('hcxpcapngtool'), true);
  assert.equal(isDisallowedCrackFormat('zip2john'), true);
  assert.equal(isDisallowedCrackFormat('wpapcap2hashcat'), true);

  const rejected = validateCaptureExportSettingsInput({
    autoExportOnCapture: true,
    formats: { wiresharkPcap: true, hcxpcapngtool: true },
  });
  assert.equal(rejected.ok, false);

  const accepted = validateCaptureExportSettingsInput({
    autoExportOnCapture: true,
    formats: createAllPentestFormatsSelection(true),
  });
  assert.equal(accepted.ok, true);
});

test('sanitizeCaptureFilename and isSafeRelativeCapturePath block path traversal', () => {
  assert.equal(isSafeRelativeCapturePath('wifi/test_01.pcap'), true);
  assert.equal(isSafeRelativeCapturePath('../etc/passwd'), false);
  assert.equal(isSafeRelativeCapturePath('/etc/passwd'), false);
  assert.equal(isSafeRelativeCapturePath('C:\\Windows\\System32\\cmd.exe'), false);
  assert.equal(isSafeRelativeCapturePath('wifi/../../secret.pcap'), false);
  assert.ok(!sanitizeCaptureFilename('../../evil;rm.pcap').includes('..'));
  assert.ok(!sanitizeCaptureFilename('../../evil;rm.pcap').includes('/'));
});

test('capturesStoreServer routes packets, handshakes, and wireless data with rename, re-export, zip, and delete', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'platypi-captures-test-'));
  try {
    const savedSettings = writeCapturesSettings(
      {
        autoExportOnCapture: true,
        formats: createAllPentestFormatsSelection(true),
      },
      tmpDir
    );
    assert.equal(savedSettings.ok, true);
    assert.equal(readCapturesSettings(tmpDir).formats.kismetNetxml, true);
    assert.equal(readCapturesSettings(tmpDir).formats.wigleCsv, true);

    const invalid = saveCaptureWithConfiguredExports({
      filename: 'bad.pcap',
      pcapBuffer: Buffer.from('not-a-pcap-file-at-all-1234567890'),
      baseDir: tmpDir,
    });
    assert.equal(invalid.ok, false);

    // Valid 24-byte libpcap little-endian header
    const validPcap = Buffer.alloc(24);
    validPcap.writeUInt32LE(0xa1b2c3d4, 0);
    validPcap.writeUInt16LE(2, 4);
    validPcap.writeUInt16LE(4, 6);
    validPcap.writeUInt32LE(65535, 16);
    validPcap.writeUInt32LE(105, 20);

    // 1. Handshake pcap -> captures/handshakes
    const hsSaved = saveCaptureWithConfiguredExports({
      filename: 'handshake_target.pcap',
      pcapBuffer: validPcap,
      interfaceId: 'wlan1mon',
      protocol: 'Wi-Fi',
      dataKind: 'handshakes',
      handshakeCount: 4,
      ssid: 'CorpLab',
      bssid: '18:E8:29:4A:12:C0',
      channel: 36,
      rssiDbm: -45,
      baseDir: tmpDir,
    });
    assert.equal(hsSaved.ok, true);
    if (!hsSaved.ok) return;
    assert.equal(hsSaved.entry.subfolder, 'handshakes');
    assert.equal(hsSaved.entry.exports.length, 9);

    // 2. Wireless survey payload -> captures/wireless
    const wirelessSaved = saveCaptureWithConfiguredExports({
      filename: 'wardrive_survey',
      wirelessPayloadText: JSON.stringify({ ssid: 'FieldAP', channel: 11, rssi: -62 }),
      protocol: 'Wi-Fi',
      dataKind: 'wireless-data',
      ssid: 'FieldAP',
      bssid: '3C:84:6A:91:04:18',
      channel: 11,
      rssiDbm: -62,
      baseDir: tmpDir,
    });
    assert.equal(wirelessSaved.ok, true);
    if (!wirelessSaved.ok) return;
    assert.equal(wirelessSaved.entry.subfolder, 'wireless');
    assert.equal(wirelessSaved.entry.exports.length, 9);

    const stats = getCapturesFolderStats(tmpDir);
    assert.equal(stats.totalCaptures, 2);
    assert.equal(stats.subfolders.handshakes, 1);
    assert.equal(stats.subfolders.wireless, 1);

    for (const exp of hsSaved.entry.exports) {
      const full = resolveConfinedCapturePath(exp.relativePath, tmpDir);
      assert.ok(full && fs.existsSync(full), `Missing exported file ${exp.relativePath}`);
    }
    assert.equal(resolveConfinedCapturePath('../outside.pcap', tmpDir), null);

    // Rename handshake file
    const renamed = renameStoredCapture(hsSaved.entry.id, 'corplab_eapol_m1_m4.pcap', tmpDir);
    assert.equal(renamed.ok, true);
    if (renamed.ok) {
      assert.equal(renamed.entry.filename, 'corplab_eapol_m1_m4.pcap');
      assert.equal(renamed.entry.exports.length, 9);
    }

    // ZIP bundle check (PK header)
    const zipped = buildStoredCaptureZipBundle(hsSaved.entry.id, tmpDir);
    assert.equal(zipped.ok, true);
    if (zipped.ok) {
      assert.equal(zipped.zipBuffer.readUInt16LE(0), 0x4b50); // 'PK'
    }

    // Re-export all with trimmed settings
    const batch = reexportAllStoredCaptures(
      normalizeCapturesExportPrefs({
        autoExportOnCapture: false,
        formats: {
          wiresharkPcap: true,
          wiresharkFilter: false,
          jsonLog: true,
          csvTable: false,
          studyReport: false,
        },
      }),
      tmpDir
    );
    assert.equal(batch.updatedCount, 2);
    assert.equal(batch.entries[0].exports.length, 2);

    // Delete entry
    const deleted = deleteStoredCapture(wirelessSaved.entry.id, tmpDir);
    assert.equal(deleted.ok, true);
    assert.equal(listStoredCaptures(tmpDir).length, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('switchHostWifiInterfaceMode strictly rejects invalid targetMode values', async () => {
  const bad = await switchHostWifiInterfaceMode({
    interfaceName: 'wlan0',
    targetMode: 'ap-inject',
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.statusCode, 400);
});
