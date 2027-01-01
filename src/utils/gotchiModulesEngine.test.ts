/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeDeauthFloodIndicators,
  analyzeEvilTwinSpoofing,
  analyzeIpv4Cidr,
  analyzeMitmArpAnomalies,
  auditEmailDnsTxtRecords,
  auditOwaspHttpHeaders,
  buildBleGattPcapBytes,
  computeCvssQuickScore,
  identifyFirmwareMagicBytes,
  parseArpTableText,
} from './gotchiModulesEngine.ts';

test('analyzeDeauthFloodIndicators detects floods and suspicious reason codes', () => {
  assert.deepEqual(
    analyzeDeauthFloodIndicators({ deauthFramesPerMin: 0, disassocFramesPerMin: 0 }),
    []
  );

  const high = analyzeDeauthFloodIndicators({
    deauthFramesPerMin: 25,
    disassocFramesPerMin: 10,
    uniqueTargetCount: 4,
  });
  assert.equal(high.length, 1);
  assert.equal(high[0].severity, 'high');
  assert.equal(high[0].category, 'deauth');

  const crit = analyzeDeauthFloodIndicators({
    deauthFramesPerMin: 55,
    disassocFramesPerMin: 12,
  });
  assert.equal(crit[0].severity, 'critical');

  const medium = analyzeDeauthFloodIndicators({
    deauthFramesPerMin: 3,
    disassocFramesPerMin: 1,
    reasonCodes: [7],
  });
  assert.equal(medium.length, 1);
  assert.equal(medium[0].severity, 'medium');
});

test('parseArpTableText and analyzeMitmArpAnomalies detect gateway conflicts and multi-IP MACs', () => {
  const sample = [
    '? (192.168.1.1) at aa:bb:cc:dd:ee:01 [ether] on wlan0',
    '? (192.168.1.1) at 11:22:33:44:55:66 [ether] on wlan0',
    '? (192.168.1.10) at 11:22:33:44:55:66 [ether] on wlan0',
    '? (192.168.1.11) at 11:22:33:44:55:66 [ether] on wlan0',
    '? (192.168.1.255) at ff:ff:ff:ff:ff:ff [ether] on wlan0',
  ].join('\n');

  const entries = parseArpTableText(sample);
  assert.equal(entries.length, 4);

  const findings = analyzeMitmArpAnomalies(entries, '192.168.1.1');
  const gwConflict = findings.find((f) => f.id === 'mitm-dup-ip-192.168.1.1');
  assert.ok(gwConflict);
  assert.equal(gwConflict.severity, 'critical');

  const multiIp = findings.find((f) => f.id === 'mitm-multi-ip-11:22:33:44:55:66');
  assert.ok(multiIp);
  assert.equal(multiIp.severity, 'high');
});

test('analyzeEvilTwinSpoofing flags security downgrade and multi-OUI spread', () => {
  const findings = analyzeEvilTwinSpoofing([
    { ssid: 'CorpNet', bssid: 'AA:11:22:00:00:01', security: 'WPA3-SAE', channel: 36 },
    { ssid: 'CorpNet', bssid: 'BB:33:44:00:00:02', security: 'Open', channel: 6 },
    { ssid: 'CorpNet', bssid: 'CC:55:66:00:00:03', security: 'WPA3-SAE', channel: 149 },
  ]);

  assert.ok(findings.some((f) => f.id === 'spoof-downgrade-CorpNet' && f.severity === 'critical'));
  assert.ok(findings.some((f) => f.id === 'spoof-oui-spread-CorpNet' && f.severity === 'medium'));
});

test('identifyFirmwareMagicBytes detects ELF, SquashFS, UF2, libpcap, and unknown', () => {
  assert.match(identifyFirmwareMagicBytes(new Uint8Array([0x7f, 0x45, 0x4c, 0x46])).format, /ELF/);
  assert.match(identifyFirmwareMagicBytes(new Uint8Array([0x68, 0x73, 0x71, 0x73])).format, /SquashFS/);
  assert.match(
    identifyFirmwareMagicBytes(new Uint8Array([0x55, 0x46, 0x32, 0x0a, 0x57, 0x51, 0x5d, 0x9e])).format,
    /UF2/
  );
  assert.match(identifyFirmwareMagicBytes(new Uint8Array([0xd4, 0xc3, 0xb2, 0xa1])).format, /libpcap/);
  assert.equal(identifyFirmwareMagicBytes(new Uint8Array([0xde, 0xad, 0xbe, 0xef])).confidence, 'unknown');
});

test('auditOwaspHttpHeaders scores header coverage accurately', () => {
  const full = [
    "Content-Security-Policy: default-src 'self'",
    'Strict-Transport-Security: max-age=31536000',
    'X-Content-Type-Options: nosniff',
    'X-Frame-Options: DENY',
    'Referrer-Policy: no-referrer',
    'Permissions-Policy: camera=()',
  ].join('\n');
  assert.equal(auditOwaspHttpHeaders(full).score, 100);
  assert.equal(auditOwaspHttpHeaders('X-Content-Type-Options: nosniff').score, 17);
});

test('auditEmailDnsTxtRecords evaluates SPF and DMARC posture', () => {
  const strict = auditEmailDnsTxtRecords('v=spf1 include:_spf.example.com -all\nv=DMARC1; p=reject');
  assert.equal(strict.hasSpf, true);
  assert.equal(strict.spfStatus, 'strict (-all)');
  assert.equal(strict.hasDmarc, true);
  assert.equal(strict.dmarcPolicy, 'reject');
  assert.equal(strict.recommendations.length, 0);

  const missing = auditEmailDnsTxtRecords('');
  assert.equal(missing.hasSpf, false);
  assert.equal(missing.hasDmarc, false);
  assert.equal(missing.recommendations.length, 2);
});

test('computeCvssQuickScore maps high-risk and low-risk vectors', () => {
  const critical = computeCvssQuickScore({
    attackVector: 'N',
    attackComplexity: 'L',
    privilegesRequired: 'N',
    userInteraction: 'N',
    impactLevel: 'H',
  });
  assert.equal(critical.severity, 'critical');
  assert.ok(critical.score >= 9);

  const low = computeCvssQuickScore({
    attackVector: 'P',
    attackComplexity: 'H',
    privilegesRequired: 'H',
    userInteraction: 'R',
    impactLevel: 'L',
  });
  assert.equal(low.severity, 'low');
  assert.ok(low.score < 4);
});

test('analyzeIpv4Cidr computes subnet math and flags invalid inputs', () => {
  const valid = analyzeIpv4Cidr('192.168.10.42/24');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.networkAddress, '192.168.10.0');
    assert.equal(valid.broadcastAddress, '192.168.10.255');
    assert.equal(valid.netmask, '255.255.255.0');
    assert.equal(valid.usableHosts, 254);
    assert.equal(valid.isRfc1918Private, true);
  }

  const invalid = analyzeIpv4Cidr('999.168.1.0/24');
  assert.equal(invalid.ok, false);
});

test('buildBleGattPcapBytes writes little-endian libpcap header with DLT_USER0', () => {
  const payloadA = new Uint8Array([0x01, 0x02, 0x03, 0x04]);
  const payloadB = new Uint8Array([0xaa, 0xbb]);
  const bytes = buildBleGattPcapBytes([
    { timestampMs: 1700000000123, payload: payloadA },
    { timestampMs: 1700000001456, payload: payloadB },
    { timestampMs: 1700000002000, payload: new Uint8Array([]) },
  ]);

  assert.equal(bytes.length, 24 + (16 + 4) + (16 + 2));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getUint32(0, true), 0xa1b2c3d4);
  assert.equal(view.getUint16(4, true), 2);
  assert.equal(view.getUint16(6, true), 4);
  assert.equal(view.getUint32(20, true), 147); // DLT_USER0
  assert.equal(view.getUint32(24, true), 1700000000);
  assert.equal(view.getUint32(28, true), 123000);
  assert.equal(view.getUint32(32, true), 4);
  assert.deepEqual(Array.from(bytes.slice(40, 44)), [0x01, 0x02, 0x03, 0x04]);
});
