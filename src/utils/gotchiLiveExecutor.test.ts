import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCidrTopology,
  classifyGotchiToolKind,
  extractLiveTargetsFromText,
  resolveHexStrikeEndpointUrl,
  resolveHexStrikeHealthUrl,
  resolveSafeProbeBinary,
} from './gotchiLiveExecutor.ts';

describe('gotchiLiveExecutor', () => {
  it('computes accurate IPv4 CIDR topology for /24, /26, /30, /31, and /32', () => {
    const c24 = calculateCidrTopology('192.168.10.42/24');
    assert.equal(c24.valid, true);
    assert.equal(c24.networkAddress, '192.168.10.0');
    assert.equal(c24.broadcastAddress, '192.168.10.255');
    assert.equal(c24.netmask, '255.255.255.0');
    assert.equal(c24.firstUsable, '192.168.10.1');
    assert.equal(c24.lastUsable, '192.168.10.254');
    assert.equal(c24.usableHosts, 254);
    assert.equal(c24.isPrivate, true);
    assert.equal(c24.recommendedSubnets, 1);

    const c26 = calculateCidrTopology('10.20.30.0/26');
    assert.equal(c26.valid, true);
    assert.equal(c26.usableHosts, 62);
    assert.equal(c26.broadcastAddress, '10.20.30.63');
    assert.equal(c26.recommendedSubnets, 16);

    const c31 = calculateCidrTopology('203.0.113.4/31');
    assert.equal(c31.valid, true);
    assert.equal(c31.usableHosts, 2);

    const c32 = calculateCidrTopology('8.8.8.8/32');
    assert.equal(c32.valid, true);
    assert.equal(c32.usableHosts, 1);
    assert.equal(c32.isPrivate, false);

    assert.equal(calculateCidrTopology('999.0.0.1/24').valid, false);
    assert.equal(calculateCidrTopology('10.0.0.0/33').valid, false);
  });

  it('extracts live URLs, domains, and CIDRs from freeform text', () => {
    const found = extractLiveTargetsFromText(
      'Check https://example.com/status and dns for cloudflare.com plus lab subnet 10.0.0.0/16.'
    );
    assert.deepEqual(found.urls, ['https://example.com/status']);
    assert.ok(found.domains.includes('example.com'));
    assert.ok(found.domains.includes('cloudflare.com'));
    assert.deepEqual(found.cidrs, ['10.0.0.0/16']);
  });

  it('classifies tool commands to accurate real execution backends', () => {
    assert.equal(classifyGotchiToolKind('HTTP Header Audit', 'httpx_scan', 'web-app'), 'http-posture');
    assert.equal(classifyGotchiToolKind('Amass Subdomain Recon', 'amass_enum', 'recon'), 'dns-rdap');
    assert.equal(classifyGotchiToolKind('Subnet Topology', 'cidr_audit'), 'cidr-topology');
    assert.equal(classifyGotchiToolKind('Kismet Wi-Fi Audit', 'kismet_probe', 'wireless'), 'host-wireless');
    assert.equal(classifyGotchiToolKind('Wireshark Capture', 'tshark_check'), 'host-packet');
    assert.equal(classifyGotchiToolKind('Binwalk Firmware Check', 'binwalk_extract', 'dfir'), 'binary-check');
  });

  it('only maps allowlisted static binaries', () => {
    assert.equal(resolveSafeProbeBinary('nmap_scan', 'Nmap Port Audit'), 'nmap');
    assert.equal(resolveSafeProbeBinary('binwalk -e', 'Binwalk'), 'binwalk');
    assert.equal(resolveSafeProbeBinary('rm -rf /', 'Fake Tool'), null);
  });

  it('resolves HexStrike endpoint and health URLs safely across relative, origin, and custom URLs', () => {
    const relNoBase = resolveHexStrikeEndpointUrl('/api/gotchi/execute-tool', null);
    assert.equal(relNoBase.valid, true);
    assert.equal(relNoBase.url, '/api/gotchi/execute-tool');

    const relWithBase = resolveHexStrikeEndpointUrl('/api/gotchi/execute-tool', 'http://192.168.1.42:3000/');
    assert.equal(relWithBase.valid, true);
    assert.equal(relWithBase.url, 'http://192.168.1.42:3000/api/gotchi/execute-tool');
    assert.equal(relWithBase.origin, 'http://192.168.1.42:3000');

    const bareOrigin = resolveHexStrikeEndpointUrl('http://10.42.0.1:3000', null);
    assert.equal(bareOrigin.valid, true);
    assert.equal(bareOrigin.url, 'http://10.42.0.1:3000/api/gotchi/execute-tool');

    const customFull = resolveHexStrikeEndpointUrl('https://my-host.ts.net:3000/api/gotchi/execute-tool', 'http://10.42.0.1:3000');
    assert.equal(customFull.valid, true);
    assert.equal(customFull.url, 'https://my-host.ts.net:3000/api/gotchi/execute-tool');
    assert.equal(resolveHexStrikeHealthUrl('https://my-host.ts.net:3000/api/gotchi/execute-tool', null).url, 'https://my-host.ts.net:3000/api/health');

    assert.equal(resolveHexStrikeEndpointUrl('javascript:alert(1)').valid, false);
    assert.equal(resolveHexStrikeEndpointUrl('http://user:pass@10.42.0.1:3000').valid, false);
  });
});
