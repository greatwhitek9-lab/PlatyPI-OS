import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INSTALL_WIRESHARK_NPCAP_WIN_BAT,
  INSTALL_WIRESHARK_PI5_SH,
  parseTsharkInterfaces,
  parseTsharkSummaryOutput,
  validateCaptureParams,
  validateWiresharkDisplayFilter,
  WIRESHARK_FILTER_PRESETS,
} from './wiresharkNpcapLogic';

test('parseTsharkInterfaces parses Windows Npcap and Linux interfaces accurately', () => {
  const sample = [
    '1. \\Device\\NPF_{A1B2C3D4-1111-2222-3333-444455556666} (Wi-Fi)',
    '2. \\Device\\NPF_Loopback (Adapter for loopback traffic capture)',
    '3. eth0',
    '4. wlan0 (Wireless LAN)',
  ].join('\n');

  const parsed = parseTsharkInterfaces(sample);
  assert.equal(parsed.length, 4);

  assert.equal(parsed[0].index, '1');
  assert.equal(parsed[0].device, '\\Device\\NPF_{A1B2C3D4-1111-2222-3333-444455556666}');
  assert.equal(parsed[0].friendlyName, 'Wi-Fi');
  assert.equal(parsed[0].isWireless, true);
  assert.equal(parsed[0].isLoopback, false);

  assert.equal(parsed[1].isLoopback, true);
  assert.equal(parsed[2].device, 'eth0');
  assert.equal(parsed[2].friendlyName, 'eth0');
  assert.equal(parsed[3].isWireless, true);
});

test('parseTsharkSummaryOutput parses tab-separated fields and standard one-line fallback', () => {
  const tabOutput = [
    '1\t0.000000\t192.168.1.20\t1.1.1.1\tDNS\t74\tStandard query 0x1a2b A example.com',
    '2\t0.014210\t1.1.1.1\t192.168.1.20\tDNS\t90\tStandard query response 0x1a2b A 93.184.216.34',
  ].join('\n');

  const tabPackets = parseTsharkSummaryOutput(tabOutput);
  assert.equal(tabPackets.length, 2);
  assert.equal(tabPackets[0].number, 1);
  assert.equal(tabPackets[0].protocol, 'DNS');
  assert.equal(tabPackets[0].lengthBytes, 74);
  assert.match(tabPackets[1].info, /93\.184\.216\.34/);

  const fallbackOutput = '  3 0.042000 10.0.0.5 -> 10.0.0.1 TLSv1.3 517 Client Hello (SNI=example.org)';
  const fallbackPackets = parseTsharkSummaryOutput(fallbackOutput);
  assert.equal(fallbackPackets.length, 1);
  assert.equal(fallbackPackets[0].number, 3);
  assert.equal(fallbackPackets[0].protocol, 'TLSv1.3');
  assert.equal(fallbackPackets[0].lengthBytes, 517);
});

test('validateWiresharkDisplayFilter accepts curated presets and blocks shell injection', () => {
  for (const preset of WIRESHARK_FILTER_PRESETS) {
    const res = validateWiresharkDisplayFilter(preset.filter);
    assert.equal(res.valid, true, `Preset "${preset.id}" should be valid`);
    assert.equal(res.sanitized, preset.filter);
  }

  assert.equal(validateWiresharkDisplayFilter('').valid, true);
  assert.equal(validateWiresharkDisplayFilter('dns; whoami').valid, false);
  assert.equal(validateWiresharkDisplayFilter('$(cat /etc/passwd)').valid, false);
  assert.equal(validateWiresharkDisplayFilter('`id`').valid, false);
  assert.equal(validateWiresharkDisplayFilter('-w /tmp/evil.pcap').valid, false);
  assert.equal(validateWiresharkDisplayFilter('dns\nwhoami').valid, false);
  assert.equal(validateWiresharkDisplayFilter('a'.repeat(161)).valid, false);
});

test('validateCaptureParams clamps duration/packet limits and rejects flag injection', () => {
  const ok = validateCaptureParams({
    interfaceId: '1',
    durationSec: 99,
    packetLimit: 500,
    displayFilter: 'dns && !mdns',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.durationSec, 15);
  assert.equal(ok.packetLimit, 50);
  assert.equal(ok.displayFilter, 'dns && !mdns');

  const badIface = validateCaptureParams({
    interfaceId: '--write=/tmp/out',
    durationSec: 5,
    packetLimit: 10,
  });
  assert.equal(badIface.valid, false);

  const badFilter = validateCaptureParams({
    interfaceId: 'eth0',
    displayFilter: 'http; rm -rf /',
  });
  assert.equal(badFilter.valid, false);
});

test('Windows and Raspberry Pi 5 installer scripts reference official Wireshark & Npcap paths', () => {
  assert.match(INSTALL_WIRESHARK_NPCAP_WIN_BAT, /WiresharkFoundation\.Wireshark/);
  assert.match(INSTALL_WIRESHARK_NPCAP_WIN_BAT, /https:\/\/npcap\.com\/#download/);
  assert.match(INSTALL_WIRESHARK_NPCAP_WIN_BAT, /System32\\Npcap\\wpcap\.dll/);

  assert.match(INSTALL_WIRESHARK_PI5_SH, /apt-get install -y wireshark tshark/);
  assert.match(INSTALL_WIRESHARK_PI5_SH, /usermod -aG wireshark/);
  assert.match(INSTALL_WIRESHARK_PI5_SH, /cap_net_raw,cap_net_admin=eip/);
});
