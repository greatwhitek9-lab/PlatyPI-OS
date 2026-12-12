import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPassiveOsintPlaybook,
  isPrivateOrReservedIpv4,
  lookupMacVendorAndSignature,
  OS_BOOT_PROFILES,
  parseOsintTarget,
  VENTOY_DRIVE_FOLDERS,
  VENTOY_LIVE_FIND_COMMAND,
} from './osintEngineLogic';

test('parseOsintTarget accepts public domains, public IPs, and MAC/OUI while rejecting private/loopback targets', () => {
  const dom = parseOsintTarget('https://Example.COM/path');
  assert.equal(dom.valid, true);
  assert.equal(dom.kind, 'domain');
  assert.equal(dom.normalized, 'example.com');

  const pubIp = parseOsintTarget('1.1.1.1');
  assert.equal(pubIp.valid, true);
  assert.equal(pubIp.kind, 'public-ip');
  assert.equal(pubIp.normalized, '1.1.1.1');

  const mac = parseOsintTarget('90-03-B7-11-22-33');
  assert.equal(mac.valid, true);
  assert.equal(mac.kind, 'mac-oui');
  assert.equal(mac.normalized, '90:03:B7:11:22:33');

  // Block SSRF / internal targets
  assert.equal(parseOsintTarget('127.0.0.1').valid, false);
  assert.equal(parseOsintTarget('192.168.1.50').valid, false);
  assert.equal(parseOsintTarget('10.0.0.5').valid, false);
  assert.equal(parseOsintTarget('localhost').valid, false);
  assert.equal(parseOsintTarget('nas.local').valid, false);
  assert.equal(parseOsintTarget('example.com; rm -rf /').valid, false);

  assert.equal(isPrivateOrReservedIpv4('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIpv4('8.8.8.8'), false);
});

test('lookupMacVendorAndSignature identifies known OUIs and randomized MAC privacy bits', () => {
  const parrot = lookupMacVendorAndSignature('90:03:B7:aa:bb:cc');
  assert.equal(parrot.oui, '90:03:B7');
  assert.equal(parrot.vendor, 'Parrot Drones');
  assert.equal(parrot.locallyAdministered, false);

  const randomized = lookupMacVendorAndSignature('DA:A1:19:12:34:56');
  assert.equal(randomized.locallyAdministered, true);
  assert.match(randomized.vendor, /Randomized/i);
});

test('OS_BOOT_PROFILES, Ventoy layout, and buildPassiveOsintPlaybook cover Kali, Parrot, Linux, Windows, and Apple macOS', () => {
  const ids = OS_BOOT_PROFILES.map((p) => p.id);
  assert.deepEqual(ids, ['kali', 'parrot', 'linux', 'windows', 'macos']);

  const kaliDns = buildPassiveOsintPlaybook('audit dns and dmarc posture', 'kali');
  assert.equal(kaliDns.shell, 'Bash (~ $)');
  assert.ok(kaliDns.commands.includes('dig'));
  assert.ok(kaliDns.commands.includes('whois'));

  const parrotMeta = buildPassiveOsintPlaybook('check exif metadata on photo', 'parrot');
  assert.equal(parrotMeta.shell, 'Bash (~ $)');
  assert.ok(parrotMeta.commands.includes('exiftool'));

  const winDns = buildPassiveOsintPlaybook('check domain dmarc spf', 'windows');
  assert.equal(winDns.shell, 'PowerShell (Win)');
  assert.ok(winDns.commands.includes('Resolve-DnsName'));

  const macDns = buildPassiveOsintPlaybook('audit dns and dmarc posture', 'macos');
  assert.equal(macDns.shell, 'Zsh / Bash (~ %)');
  assert.ok(macDns.commands.includes('dig'));

  assert.ok(VENTOY_LIVE_FIND_COMMAND.includes('Launch-PlatyPi.sh'));
  assert.equal(VENTOY_DRIVE_FOLDERS.length, 3);
  assert.ok(VENTOY_DRIVE_FOLDERS.some((f) => f.folder.includes('/models/')));
});
