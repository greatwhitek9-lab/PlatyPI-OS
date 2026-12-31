import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLE_HARDWARE_VARIANTS,
  BLE_TOOL_CATALOG,
  bleChannelToFrequencyMhz,
  buildBleCommand,
  buildBleInstallScript,
  filterBleTools,
  getBleChannelPlan,
  parseBluezScanOutput,
} from './bleToolSuiteEngine.ts';

describe('bleToolSuiteEngine', () => {
  it('includes Kali BlueZ, Ubertooth, and major open-source sniffer variants', () => {
    const ids = new Set(BLE_TOOL_CATALOG.map((t) => t.id));
    assert.ok(ids.has('bluez-bluetoothctl'));
    assert.ok(ids.has('bluez-hcitool'));
    assert.ok(ids.has('bluez-btmon'));
    assert.ok(ids.has('uber-btle'));
    assert.ok(ids.has('oss-sniffle'));
    assert.ok(ids.has('oss-btlejack'));
    assert.ok(ids.has('oss-whsniff'));
    assert.ok(ids.has('oss-ice9'));
    assert.ok(ids.has('nrf-sniffer'));
    assert.ok(BLE_HARDWARE_VARIANTS.length >= 6);
  });

  it('builds sanitized commands across interfaces, channels, MACs, and PCAP filenames', () => {
    const tool = BLE_TOOL_CATALOG.find((t) => t.id === 'uber-btle')!;
    const cmd = buildBleCommand(tool, {
      iface: 'hci1;rm -rf /',
      advChannel: 39,
      targetMac: 'invalid',
      serialPort: '/dev/ttyACM0',
      pcapFile: 'lab_ble.pcap',
    });
    assert.equal(cmd, 'ubertooth-btle -A 39 -f -q lab_ble.pcap');

    const gatt = BLE_TOOL_CATALOG.find((t) => t.id === 'bluez-gatttool')!;
    const gattCmd = buildBleCommand(gatt, {
      iface: 'hci1',
      advChannel: 37,
      targetMac: 'd8:3a:dd:10:44:9b',
      serialPort: '/dev/ttyACM0',
      pcapFile: 'x.pcap',
    });
    assert.equal(gattCmd, 'gatttool -i hci1 -b D8:3A:DD:10:44:9B --primary');
  });

  it('filters catalog accurately and maps BLE channels 0-39 to MHz frequencies', () => {
    assert.ok(filterBleTools('opensource-variants', 'sniffle').length === 1);
    assert.ok(filterBleTools('kali-bluez', '').length >= 10);
    assert.equal(bleChannelToFrequencyMhz(37), 2402);
    assert.equal(bleChannelToFrequencyMhz(38), 2426);
    assert.equal(bleChannelToFrequencyMhz(39), 2480);
    assert.equal(bleChannelToFrequencyMhz(0), 2404);
    assert.equal(bleChannelToFrequencyMhz(11), 2428);
    assert.equal(bleChannelToFrequencyMhz(40), null);
    assert.equal(getBleChannelPlan().length, 40);
  });

  it('parses hcitool lescan and bluetoothctl devices output and deduplicates MACs', () => {
    const sample = `
LE Scan ...
AA:BB:CC:11:22:33 (unknown)
AA:BB:CC:11:22:33 Tile Mate
Device D8:3A:DD:10:44:9B PlatyPi Sensor
`;
    const parsed = parseBluezScanOutput(sample);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].name, 'Tile Mate');
    assert.equal(parsed[1].source, 'bluetoothctl');
  });

  it('generates valid install scripts for Kali, Arch, macOS, and Termux', () => {
    assert.match(buildBleInstallScript('kali-debian'), /ubertooth/);
    assert.match(buildBleInstallScript('kali-debian'), /Sniffle/);
    assert.match(buildBleInstallScript('arch'), /pacman/);
    assert.match(buildBleInstallScript('macos'), /brew install/);
    assert.match(buildBleInstallScript('termux'), /termux-api/);
  });
});
