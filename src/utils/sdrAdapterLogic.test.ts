import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SDR_HARDWARE_PROFILES,
  SDR_WEBUSB_FILTERS,
  validateSdrSweepConfig,
  parseHackrfSweepCsv,
  buildSdrSetupCommands,
} from './sdrAdapterLogic.ts';

test('SDR_HARDWARE_PROFILES and WebUSB filters cover HackRF One and RTL-SDR v3/v4', () => {
  assert.equal(SDR_HARDWARE_PROFILES['hackrf-one'].usbVendorId, 0x1d50);
  assert.equal(SDR_HARDWARE_PROFILES['rtl-sdr-v4'].usbVendorId, 0x0bda);
  assert.ok(SDR_WEBUSB_FILTERS.some((f) => f.vendorId === 0x1d50 && f.productId === 0x6089));
  assert.ok(SDR_WEBUSB_FILTERS.some((f) => f.vendorId === 0x0bda && f.productId === 0x2838));
});

test('validateSdrSweepConfig enforces hardware frequency bounds and receive-only policy', () => {
  const validHackrf = validateSdrSweepConfig({
    adapterId: 'hackrf-one',
    startMhz: 2400,
    endMhz: 2500,
    binWidthKhz: 250,
    lnaGainDb: 24,
    policyMode: 'receive-only',
  });
  assert.equal(validHackrf.valid, true);

  const outOfRangeRtl = validateSdrSweepConfig({
    adapterId: 'rtl-sdr-v3',
    startMhz: 2400,
    endMhz: 2485,
    binWidthKhz: 50,
    lnaGainDb: 30,
    policyMode: 'receive-only',
  });
  assert.equal(outOfRangeRtl.valid, false);
  assert.ok(outOfRangeRtl.errors.some((e) => e.includes('24–1766 MHz')));
});

test('parseHackrfSweepCsv merges and sorts real multi-segment hackrf_sweep CSV rows', () => {
  const sampleCsv = [
    '2026-12-04, 15:10:00, 920000000, 925000000, 1000000, 20, -72.1, -61.5, -74.0, -73.8, -75.2',
    '2026-12-04, 15:10:00, 915000000, 920000000, 1000000, 20, -81.0, -80.4, -55.2, -79.9, -82.1',
  ].join('\n');
  const parsed = parseHackrfSweepCsv(sampleCsv);
  assert.ok(parsed);
  assert.equal(parsed.startMhz, 915);
  assert.equal(parsed.endMhz, 925);
  assert.equal(parsed.binsDbm.length, 10);
  // First segment sorted ascending should be 915 MHz (-81.0)
  assert.equal(parsed.binsDbm[0], -81);
});

test('buildSdrSetupCommands generates Windows and Linux commands for HackRF and RTL-SDR', () => {
  const hackWin = buildSdrSetupCommands('hackrf-one', 915, 928, 'windows');
  assert.equal(hackWin.length, 3);
  assert.match(hackWin[0].command, /hackrf_info/);
  assert.match(hackWin[1].command, /hackrf_sweep -f 915:928/);

  const rtlLinux = buildSdrSetupCommands('rtl-sdr-v4', 1088, 1092, 'linux-wsl2');
  assert.match(rtlLinux[0].command, /rtl_test -t/);
  assert.match(rtlLinux[1].command, /rtl_power -f 1088M:1092M/);
});
