import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdapterSetupCommands,
  buildStandardPcapBytes,
  parseImportedPcapMetadata,
  SUPPORTED_WIFI_ADAPTERS,
  validateAdapterCaptureConfig,
} from './wifiAdapterLogic';
import type { CaptureRecord } from '../data/seedData';

test('SUPPORTED_WIFI_ADAPTERS includes Panda PAU0F, Alfa, and TP-Link TL-WN722N with driver metadata', () => {
  const ids = SUPPORTED_WIFI_ADAPTERS.map((a) => a.id);
  assert.ok(ids.includes('panda-pau0f'));
  assert.ok(ids.includes('alfa-awus036nha'));
  assert.ok(ids.includes('alfa-awus036acm'));
  assert.ok(ids.includes('tplink-tl-wn722n'));

  const panda = SUPPORTED_WIFI_ADAPTERS.find((a) => a.id === 'panda-pau0f')!;
  assert.match(panda.model, /AXE3000/i);
  assert.equal(panda.chipset, 'MediaTek MT7921AU');
  assert.equal(panda.usbVendorIdHex, '0x0E8D');
  assert.equal(panda.usbProductIdHex, '0x7961');
  assert.match(panda.bands, /6 GHz/);
  assert.match(panda.linuxDriver.kernelModule, /mt7921u/);

  for (const adapter of SUPPORTED_WIFI_ADAPTERS) {
    assert.ok(adapter.windowsDriver.packageName.length > 0);
    assert.ok(adapter.linuxDriver.kernelModule.length > 0);
    assert.equal(adapter.supportsPromiscuous, true);
  }
});

test('validateAdapterCaptureConfig enforces external USB adapter binding and receive-only lock', () => {
  const noAdapter = validateAdapterCaptureConfig({
    internalHostNicLabel: 'Internal Host Wi-Fi (OS Only)',
    boundAdapterId: null,
    mode: 'monitor',
    channel: 6,
    hostOs: 'windows',
    receiveOnlyLocked: true,
  });
  assert.equal(noAdapter.ready, false);
  assert.ok(noAdapter.reason?.includes('Internal host Wi-Fi'));

  const transmitUnlocked = validateAdapterCaptureConfig({
    internalHostNicLabel: 'Internal Host Wi-Fi (OS Only)',
    boundAdapterId: 'panda-pau0f',
    mode: 'monitor',
    channel: 36,
    hostOs: 'linux',
    receiveOnlyLocked: false,
  });
  assert.equal(transmitUnlocked.ready, false);

  const valid = validateAdapterCaptureConfig({
    internalHostNicLabel: 'Internal Host Wi-Fi (OS Only)',
    boundAdapterId: 'panda-pau0f',
    mode: 'monitor',
    channel: 36,
    hostOs: 'linux',
    receiveOnlyLocked: true,
  });
  assert.equal(valid.ready, true);
  assert.equal(valid.adapter?.id, 'panda-pau0f');
});

test('buildAdapterSetupCommands generates passive Windows and Linux commands keeping host NIC isolated', () => {
  const panda = SUPPORTED_WIFI_ADAPTERS.find((a) => a.id === 'panda-pau0f')!;
  const winCmds = buildAdapterSetupCommands(panda, 'promiscuous', 36, 'windows');
  assert.ok(winCmds.commands.includes('tshark'));
  assert.ok(winCmds.commands.includes('Get-NetAdapter'));
  assert.ok(winCmds.isolationNote.includes('Internal host Wi-Fi'));

  const linuxMon = buildAdapterSetupCommands(panda, 'monitor', 36, 'linux');
  assert.ok(linuxMon.commands.includes('set monitor control'));
  assert.ok(linuxMon.commands.includes('set channel 36'));
  assert.ok(linuxMon.commands.includes('tcpdump -i wlan1'));
});

test('buildStandardPcapBytes writes valid libpcap magic header and round-trips through parseImportedPcapMetadata', () => {
  const sampleCapture: CaptureRecord = {
    id: 'test-pcap-1',
    filename: 'lab_capture.pcap',
    folder: '/captures/wifi',
    protocol: 'Wi-Fi',
    frequency: '2.437 GHz (Ch 6)',
    sizeBytes: 2048,
    timestamp: '2026-12-11 08:00',
    sourceLabel: 'Panda PAU0F',
    summary: 'Real captured 802.11 management frames',
    educationalNotes: 'Unit test fixture.',
    wiresharkFilter: 'wlan.fc.type_subtype == 0x08',
    framePreview: '802.11 Beacon Frame',
  };
  const bytes = buildStandardPcapBytes(sampleCapture);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getUint32(0, true), 0xa1b2c3d4);
  assert.equal(view.getUint16(4, true), 2);
  assert.equal(view.getUint16(6, true), 4);

  const parsed = parseImportedPcapMetadata('lab_capture.pcap', bytes, 'Panda PAU0F');
  assert.equal(parsed.protocol, 'Wi-Fi');
  assert.ok(parsed.framePreview.includes('0xA1B2C3D4'));
  assert.equal(parsed.sizeBytes, bytes.length);
});

import {
  diagnoseHostMissingDrivers,
  isSafeHttpUrl,
  resolveMissingWifiDrivers,
  WIFI_DRIVER_CATALOG,
} from './wifiAdapterLogic';

test('Every driver download link uses safe HTTPS URLs and resolves missing adapters by chipset or USB ID', () => {
  assert.equal(isSafeHttpUrl('https://npcap.com/#download'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>'), false);

  for (const adapter of SUPPORTED_WIFI_ADAPTERS) {
    assert.ok(adapter.driverLinks.length >= 2);
    for (const link of adapter.driverLinks) {
      assert.equal(isSafeHttpUrl(link.url), true, `Invalid URL for ${adapter.id}: ${link.url}`);
    }
  }

  for (const entry of WIFI_DRIVER_CATALOG) {
    assert.ok(entry.links.length >= 1);
    for (const link of entry.links) {
      assert.equal(isSafeHttpUrl(link.url), true);
    }
  }

  const byUsbId = resolveMissingWifiDrivers('Bus 001 Device 004: ID 0bda:8812 Realtek');
  assert.ok(byUsbId.length >= 1);
  assert.equal(byUsbId[0].id, 'rtl8812au-8821au');
  assert.ok(byUsbId[0].links.some((l) => l.url.includes('8812au')));

  const exactScoped = resolveMissingWifiDrivers('0bda:8812', 'windows');
  assert.equal(exactScoped.length, 1);
  assert.equal(exactScoped[0].id, 'rtl8812au-8821au');

  const byPanda = resolveMissingWifiDrivers('Panda PAU0F AXE-3000');
  assert.ok(byPanda.some((e) => e.id === 'mt7921au'));

  const byNpcap = resolveMissingWifiDrivers('Missing wpcap.dll / Npcap driver');
  assert.ok(byNpcap.some((e) => e.id === 'npcap-windows'));
});

test('diagnoseHostMissingDrivers detects missing Linux kernel module and missing Windows Npcap driver', () => {
  const linuxMissing = diagnoseHostMissingDrivers({
    platform: 'linux',
    lsusbOutput: 'Bus 001 Device 002: ID 0bda:b812 Realtek Semiconductor Corp. RTL88x2bu',
    lsmodOutput: 'usbcore 311296 4',
  });
  assert.equal(linuxMissing.length, 1);
  assert.equal(linuxMissing[0].status, 'missing-driver');
  assert.equal(linuxMissing[0].catalogId, 'rtl8812bu-8822bu');
  assert.ok(linuxMissing[0].links.some((l) => l.url.includes('88x2bu')));

  const winMissing = diagnoseHostMissingDrivers({
    platform: 'win32',
    npcapInstalled: false,
    windowsAdaptersOutput: 'Realtek RTL8812AU Error Code 28 driver not installed',
  });
  assert.ok(winMissing.some((f) => f.status === 'missing-npcap'));
  assert.ok(winMissing.some((f) => f.links.some((l) => l.url === 'https://npcap.com/#download')));
});

