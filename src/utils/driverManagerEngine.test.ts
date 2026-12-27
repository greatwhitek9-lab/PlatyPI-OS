import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriverInstallScript,
  diagnoseDetectedHardwareLines,
  EXTERNAL_ADAPTER_DRIVERS,
  isValidSafeHttpsUrl,
  lookupExternalAdapterDrivers,
  SAFE_MODULE_NAME_REGEX,
  SAFE_PKG_NAME_REGEX,
  TARGET_OS_OPTIONS,
} from './driverManagerEngine.ts';
import { probeHostHardwareAndDrivers, verifyAndInstallDriverOnHost } from './driverManagerServer.ts';

test('All catalog driver entries have valid HTTPS URLs and safe allowlisted package/module names', () => {
  assert.ok(EXTERNAL_ADAPTER_DRIVERS.length >= 14);
  for (const driver of EXTERNAL_ADAPTER_DRIVERS) {
    for (const spec of Object.values(driver.osSpecs)) {
      assert.ok(isValidSafeHttpsUrl(spec.officialUrl), `Expected HTTPS URL for ${driver.id}/${spec.os}`);
      for (const mod of spec.kernelModules) {
        assert.ok(SAFE_MODULE_NAME_REGEX.test(mod), `Unsafe module name ${mod} in ${driver.id}`);
      }
      if (spec.os === 'kali-debian' || spec.os === 'arch-blackarch') {
        for (const pkg of spec.packages) {
          assert.ok(SAFE_PKG_NAME_REGEX.test(pkg), `Unsafe Linux package name ${pkg} in ${driver.id}`);
        }
      }
    }
  }
});

test('lookupExternalAdapterDrivers resolves USB VID:PID, Windows PnP IDs, chipsets, and adapter names', () => {
  const alfa = lookupExternalAdapterDrivers({ query: '0bda:8812' });
  assert.equal(alfa[0]?.id, 'rtl8812au-8821au');

  const winId = lookupExternalAdapterDrivers({ query: 'USB\\VID_10C4&PID_EA60\\0001' });
  assert.equal(winId[0]?.id, 'cp210x-serial');

  const sdr = lookupExternalAdapterDrivers({ query: 'RTL-SDR V4', category: 'sdr-rf' });
  assert.equal(sdr[0]?.id, 'rtlsdr-v3-v4');

  const bt = lookupExternalAdapterDrivers({ query: 'TP-Link UB500', category: 'bluetooth' });
  assert.equal(bt[0]?.id, 'bt-rtl8761b-csr8510');

  const biscuit = lookupExternalAdapterDrivers({ query: '303a:1001 Biscuit Pro' });
  assert.equal(biscuit[0]?.id, 'biscuit-wardriver');
});

test('diagnoseDetectedHardwareLines flags missing vs loaded kernel drivers accurately', () => {
  const lsusbSample = [
    'Bus 001 Device 004: ID 0cf3:9271 Qualcomm Atheros Communications AR9271 802.11n',
    'Bus 001 Device 005: ID 0bda:8812 Realtek Semiconductor Corp. RTL8812AU 802.11a/b/g/n/ac',
    'Bus 001 Device 006: ID 0bda:2838 Realtek Semiconductor Corp. RTL2838 DVB-T',
  ];

  const report = diagnoseDetectedHardwareLines({
    usbLines: lsusbSample,
    loadedModules: ['ath9k_htc', 'cfg80211'],
  });

  assert.equal(report.length, 3);
  const ar = report.find((d) => d.driverId === 'ar9271-ath9k');
  const rtl = report.find((d) => d.driverId === 'rtl8812au-8821au');
  const sdr = report.find((d) => d.driverId === 'rtlsdr-v3-v4');

  assert.equal(ar?.status, 'installed');
  assert.equal(rtl?.status, 'missing-driver');
  assert.equal(sdr?.status, 'needs-verify');
});

test('buildDriverInstallScript and server verify/probe endpoints work safely', async () => {
  const rtl = EXTERNAL_ADAPTER_DRIVERS.find((d) => d.id === 'rtl8812au-8821au')!;
  const linuxScript = buildDriverInstallScript(rtl, 'kali-debian');
  assert.ok(linuxScript.filename.endsWith('.sh'));
  assert.ok(linuxScript.content.includes('realtek-rtl88xxau-dkms'));

  const winScript = buildDriverInstallScript(rtl, 'windows');
  assert.ok(winScript.filename.endsWith('.ps1'));
  assert.ok(winScript.content.includes('pnputil'));

  const probe = await probeHostHardwareAndDrivers();
  assert.ok(typeof probe.platform === 'string' && probe.platform.length > 0);
  assert.ok(Array.isArray(probe.detectedUsbLines));

  const badInstall = await verifyAndInstallDriverOnHost({
    driverId: 'nonexistent; rm -rf /',
    targetOs: 'kali-debian',
    executeOnHost: false,
  });
  assert.equal(badInstall.ok, false);

  const validCheck = await verifyAndInstallDriverOnHost({
    driverId: 'cp210x-serial',
    targetOs: 'kali-debian',
    executeOnHost: false,
  });
  assert.equal(validCheck.ok, true);
  assert.ok(validCheck.scriptFilename.includes('cp210x'));
});

test('Heltec T114 Platypus/Naughty Platypus BLE dongle driver is registered under Bluetooth category', () => {
  const t114Ble = EXTERNAL_ADAPTER_DRIVERS.find((d) => d.id === 'heltec-t114-platypus-ble');
  assert.ok(t114Ble, 'heltec-t114-platypus-ble must be in EXTERNAL_ADAPTER_DRIVERS');
  assert.equal(t114Ble.category, 'bluetooth');
  assert.match(t114Ble.chipset, /nRF52840/i);
  assert.ok(t114Ble.keywords.includes('platypus'));
  assert.ok(t114Ble.keywords.includes('naughty'));
  assert.ok(t114Ble.osSpecs['pi-os'], 'Missing pi-os spec for heltec-t114-platypus-ble');
  assert.ok(t114Ble.osSpecs['kali-debian'], 'Missing kali-debian spec for heltec-t114-platypus-ble');
});

test('TARGET_OS_OPTIONS includes dedicated Raspberry Pi OS and every driver provides pi-os spec', () => {
  const piOption = TARGET_OS_OPTIONS.find((o) => o.id === 'pi-os');
  assert.ok(piOption, 'TARGET_OS_OPTIONS must include pi-os');
  assert.match(piOption.label, /Raspberry Pi OS/i);

  for (const driver of EXTERNAL_ADAPTER_DRIVERS) {
    const piSpec = driver.osSpecs['pi-os'];
    assert.ok(piSpec, `Driver ${driver.id} must define a pi-os spec`);
    assert.equal(piSpec.os, 'pi-os');
    assert.ok(isValidSafeHttpsUrl(piSpec.officialUrl), `Official URL for ${driver.id} on pi-os must be valid HTTPS`);
  }
});

test('Windows-only and Windows hardware drivers are registered and filterable via windowsOnly', () => {
  const winOnly = lookupExternalAdapterDrivers({ windowsOnly: true });
  assert.ok(winOnly.some((d) => d.id === 'zadig-winusb-libusb'));
  assert.ok(winOnly.some((d) => d.id === 'usbipd-win-wsl2'));
  assert.ok(winOnly.every((d) => Boolean(d.windowsOnly)));

  const stlink = lookupExternalAdapterDrivers({ query: '0483:3748 ST-Link' });
  assert.equal(stlink[0]?.id, 'stlink-cmsis-dap-jtag');

  const intel = lookupExternalAdapterDrivers({ query: 'Intel AX210', category: 'wifi' });
  assert.equal(intel[0]?.id, 'intel-ax210-bt-wifi-win');
});

test('PandwaRF CC1111 driver resolves by VID:PID and name and generates safe udev setup scripts', () => {
  const byVidPid = lookupExternalAdapterDrivers({ query: '1d50:60ff' });
  assert.equal(byVidPid[0]?.id, 'pandwarf-cc1111');

  const byTiVidPid = lookupExternalAdapterDrivers({ query: '0451:4715', category: 'sdr-rf' });
  assert.equal(byTiVidPid[0]?.id, 'pandwarf-cc1111');

  const byName = lookupExternalAdapterDrivers({ query: 'PandwaRF Rogue' });
  assert.equal(byName[0]?.id, 'pandwarf-cc1111');

  const drv = EXTERNAL_ADAPTER_DRIVERS.find((d) => d.id === 'pandwarf-cc1111')!;
  assert.ok(drv.osSpecs['kali-debian']);
  assert.ok(drv.osSpecs['pi-os']);
  assert.ok(drv.osSpecs['arch-blackarch']);
  assert.ok(drv.osSpecs.windows);
  assert.ok(drv.osSpecs.macos);

  const piScript = buildDriverInstallScript(drv, 'pi-os');
  assert.ok(piScript.filename.endsWith('.sh'));
  assert.match(piScript.content, /99-pandwarf\.rules/);
  assert.match(piScript.content, /1d50/);
});


