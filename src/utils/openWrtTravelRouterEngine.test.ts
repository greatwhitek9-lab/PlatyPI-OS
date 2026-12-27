/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TRAVEL_ROUTER_CONFIG,
  OPENWRT_TRAVEL_ROUTER_PRESETS,
  generateTravelRouterAssets,
  isValidIpv4SubnetPrefix,
  sanitizeUciValue,
  validateTravelRouterConfig,
} from './openWrtTravelRouterEngine.ts';

test('all OpenWrt travel router presets have valid HTTPS firmware URLs', () => {
  assert.ok(OPENWRT_TRAVEL_ROUTER_PRESETS.length >= 5);
  for (const preset of OPENWRT_TRAVEL_ROUTER_PRESETS) {
    assert.ok(preset.officialFirmwareUrl.startsWith('https://'), `Expected HTTPS URL for ${preset.id}`);
    assert.ok(preset.wanDevice.length > 0);
    assert.ok(preset.lanBridgeDevice.length > 0);
  }
});

test('validateTravelRouterConfig enforces RFC1918 LAN prefix, SSID, passphrase, and WireGuard port', () => {
  assert.equal(isValidIpv4SubnetPrefix('192.168.88'), true);
  assert.equal(isValidIpv4SubnetPrefix('10.44.0'), true);
  assert.equal(isValidIpv4SubnetPrefix('8.8.8'), false);
  assert.equal(isValidIpv4SubnetPrefix('192.168.999'), false);

  const bad = validateTravelRouterConfig({
    ...DEFAULT_TRAVEL_ROUTER_CONFIG,
    hostname: 'bad host!',
    lanSubnetPrefix: '8.8.8',
    privatePassphrase: 'short',
    countryCode: 'USA',
    wgEndpointPort: 70000,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length >= 5);

  const defaultCheck = validateTravelRouterConfig(DEFAULT_TRAVEL_ROUTER_CONFIG);
  assert.equal(defaultCheck.valid, true);
  assert.ok(defaultCheck.warnings.length >= 1);
});

test('wwan-repeater generates Travelmate config, STA stanza, and WireGuard kill-switch firewall', () => {
  const assets = generateTravelRouterAssets({
    ...DEFAULT_TRAVEL_ROUTER_CONFIG,
    uplinkMode: 'wwan-repeater',
    enableWireguard: true,
    wgKillSwitch: true,
    enableTravelmate: true,
    upstreamSsid: 'GrandHotel-Guest',
  });

  assert.match(assets.wirelessUci, /option mode 'sta'/);
  assert.match(assets.wirelessUci, /GrandHotel-Guest/);
  assert.match(assets.travelmateUci, /option trm_enabled '1'/);
  assert.match(assets.firewallUci, /config forwarding 'lan_to_vpn'/);
  assert.doesNotMatch(assets.firewallUci, /config forwarding 'lan_to_wan'/);
  assert.match(assets.setupScriptSh, /opkg install.*travelmate/);
  assert.match(assets.setupScriptSh, /https-dns-proxy/);
});

test('usb-tether includes Android/iOS USB tethering kernel packages and disables kill-switch forwarding block when off', () => {
  const assets = generateTravelRouterAssets({
    ...DEFAULT_TRAVEL_ROUTER_CONFIG,
    presetId: 'gl-mt2500',
    uplinkMode: 'usb-tether',
    enableWireguard: false,
    wgKillSwitch: false,
    enableDoh: false,
  });

  assert.match(assets.networkUci, /config interface 'tether'/);
  assert.match(assets.networkUci, /option device 'usb0'/);
  assert.match(assets.setupScriptSh, /kmod-usb-net-rndis/);
  assert.match(assets.setupScriptSh, /kmod-usb-net-ipheth/);
  assert.match(assets.firewallUci, /config forwarding 'lan_to_wan'/);
});

test('sanitizeUciValue neutralizes single quotes and control chars in user SSID/hostname fields', () => {
  const nasty = "Hotel'$(id)\nWifi";
  const safe = sanitizeUciValue(nasty);
  assert.equal(safe, "Hotel'\\''$(id)Wifi");
  assert.ok(!safe.includes('\n'));

  const assets = generateTravelRouterAssets({
    ...DEFAULT_TRAVEL_ROUTER_CONFIG,
    privateSsid: "My'Travel\"AP",
  });
  assert.match(assets.wirelessUci, /option ssid 'My'\\''Travel"AP'/);
});
