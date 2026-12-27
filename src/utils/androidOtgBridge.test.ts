import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyOtgSupport,
  formatVidPidHex,
  matchDriverByVidPid,
  scanAllAndroidOtgAdapters,
  SUPPORTED_OTG_FAMILIES,
} from './androidOtgBridge.ts';
import type { AndroidPlatyPiUsbBridge } from './androidUsbFlasher.ts';

test('formatVidPidHex pads decimal vendor and product IDs accurately', () => {
  assert.equal(formatVidPidHex(0x0bda, 0x8812), '0bda:8812');
  assert.equal(formatVidPidHex(0x0403, 0x6001), '0403:6001');
  assert.equal(formatVidPidHex(7504, 24578), '1d50:6002');
});

test('matchDriverByVidPid resolves Realtek Wi-Fi, RTL-SDR, Ubertooth, and CP210x', () => {
  const rtlWifi = matchDriverByVidPid(0x0bda, 0x8812);
  assert.ok(rtlWifi);
  assert.equal(rtlWifi.category, 'wifi');

  const rtlSdr = matchDriverByVidPid(0x0bda, 0x2838);
  assert.ok(rtlSdr);

  const cp210x = matchDriverByVidPid(0x10c4, 0xea60);
  assert.ok(cp210x);
});

test('classifyOtgSupport differentiates Wi-Fi monitor limits, direct OTG SDR/serial, and mass storage', () => {
  const wifi = classifyOtgSupport({
    vendorId: 0x0bda,
    productId: 0x8812,
    massStorage: false,
    matchedDriver: matchDriverByVidPid(0x0bda, 0x8812),
  });
  assert.equal(wifi.tier, 'wifi-otg-bridge-required');
  assert.match(wifi.androidNote, /monitor mode/i);

  const sdr = classifyOtgSupport({
    vendorId: 0x0bda,
    productId: 0x2838,
    massStorage: false,
    matchedDriver: matchDriverByVidPid(0x0bda, 0x2838),
  });
  assert.equal(sdr.tier, 'webusb-serial-direct');

  const storage = classifyOtgSupport({
    vendorId: 0x058f,
    productId: 0x6387,
    massStorage: true,
    matchedDriver: null,
  });
  assert.equal(storage.tier, 'mass-storage-direct');
});

test('scanAllAndroidOtgAdapters reads non-storage Wi-Fi & SDR adapters from native PlatyPiUsb bridge', async () => {
  const fakeBridge: AndroidPlatyPiUsbBridge = {
    getModuleInfo: () =>
      JSON.stringify({
        module: 'UsbManagerMassStorage',
        interfaceName: 'PlatyPiUsb',
        protocol: 'USB_CLASS_MASS_STORAGE_BBB_SCSI',
        usbServiceAvailable: true,
        sdkInt: 34,
        connected: false,
        deviceId: -1,
      }),
    listMassStorageDevices: () =>
      JSON.stringify({
        ok: true,
        devices: [
          {
            deviceId: 101,
            deviceName: '/dev/bus/usb/001/002',
            vendorId: 0x0bda,
            productId: 0x8812,
            productName: 'ALFA AWUS036ACH',
            manufacturerName: 'Realtek',
            hasPermission: false,
            massStorage: false,
          },
          {
            deviceId: 102,
            deviceName: '/dev/bus/usb/001/003',
            vendorId: 0x1d50,
            productId: 0x6002,
            productName: 'Ubertooth One',
            manufacturerName: 'Great Scott Gadgets',
            hasPermission: true,
            massStorage: false,
          },
        ],
      }),
    requestDevicePermission: () => JSON.stringify({ ok: true, granted: true }),
    openDevice: () => JSON.stringify({ ok: true }),
    scsiBbbExchange: () => JSON.stringify({ ok: false }),
    closeDevice: () => JSON.stringify({ ok: true }),
  };

  const result = await scanAllAndroidOtgAdapters(fakeBridge);
  assert.equal(result.ok, true);
  assert.equal(result.capabilities.nativeApkBridge, true);
  assert.equal(result.devices.length, 2);
  assert.equal(result.devices[0].vidPid, '0bda:8812');
  assert.equal(result.devices[0].supportTier, 'wifi-otg-bridge-required');
  assert.equal(result.devices[1].vidPid, '1d50:6002');
  assert.equal(result.devices[1].supportTier, 'webusb-serial-direct');
  assert.ok(SUPPORTED_OTG_FAMILIES.length >= 5);
});

test('PandwaRF CC1111 devices (1d50:60ff and 0451:4715) match driver and classify as direct USB OTG', () => {
  const sdrFamily = SUPPORTED_OTG_FAMILIES.find((f) => f.id === 'sdr-rf');
  assert.ok(sdrFamily);
  assert.ok(sdrFamily.vendorIdsHex.includes('0451'));
  assert.match(sdrFamily.examples, /PandwaRF/i);

  const pandwarfDriver = matchDriverByVidPid(0x1d50, 0x60ff);
  assert.equal(pandwarfDriver?.id, 'pandwarf-cc1111');

  const tiModeDriver = matchDriverByVidPid(0x0451, 0x4715);
  assert.equal(tiModeDriver?.id, 'pandwarf-cc1111');

  const classified = classifyOtgSupport({
    vendorId: 0x0451,
    productId: 0x4715,
    massStorage: false,
    matchedDriver: tiModeDriver,
  });
  assert.equal(classified.tier, 'webusb-serial-direct');
});

