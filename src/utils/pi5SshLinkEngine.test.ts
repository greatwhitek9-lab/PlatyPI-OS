import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderedProbeCandidates,
  buildPi5ConnectionStatusSummary,
  buildPi5SshCommand,
  buildPi5WebUrl,
  buildSimulatedPi5OnlinePresence,
  DEFAULT_PI5_SSH_LINK_CONFIG,
  DEFAULT_WINDOWS_LINK_HOST,
  formatHostTargetLabel,
  formatTransportLabel,
  inferPi5Transport,
  isAllowedPi5LinkHost,
  isTailscaleCgnatIpv4,
  normalizePi5SshLinkConfig,
  shouldShowPi5LinkPopup,
} from './pi5SshLinkEngine.ts';

test('isAllowedPi5LinkHost permits private LAN, Pi 5 hotspot, USB-C gadget, and .local mDNS while blocking public hosts', () => {
  assert.equal(isAllowedPi5LinkHost('10.42.0.1'), true);
  assert.equal(isAllowedPi5LinkHost('10.55.0.1'), true);
  assert.equal(isAllowedPi5LinkHost('192.168.1.42'), true);
  assert.equal(isAllowedPi5LinkHost('192.168.137.1'), true);
  assert.equal(isAllowedPi5LinkHost('172.16.5.20'), true);
  assert.equal(isAllowedPi5LinkHost('platypi.local'), true);
  assert.equal(isAllowedPi5LinkHost('desktop.local'), true);
  assert.equal(isAllowedPi5LinkHost('127.0.0.1'), true);

  // Tailscale RFC 6598 CGNAT (100.64.0.0/10) and MagicDNS (*.ts.net)
  assert.equal(isTailscaleCgnatIpv4('100.64.0.1'), true);
  assert.equal(isTailscaleCgnatIpv4('100.127.255.254'), true);
  assert.equal(isTailscaleCgnatIpv4('100.63.255.255'), false);
  assert.equal(isTailscaleCgnatIpv4('100.128.0.1'), false);
  assert.equal(isAllowedPi5LinkHost('100.64.0.1'), true);
  assert.equal(isAllowedPi5LinkHost('100.127.255.1'), true);
  assert.equal(isAllowedPi5LinkHost('my-pc.tailnet-abc.ts.net'), true);

  // Public IPs / arbitrary internet domains / lookalikes must be rejected to prevent SSRF
  assert.equal(isAllowedPi5LinkHost('100.63.0.1'), false);
  assert.equal(isAllowedPi5LinkHost('100.128.0.1'), false);
  assert.equal(isAllowedPi5LinkHost('evil.ts.net.attacker.com'), false);
  assert.equal(isAllowedPi5LinkHost('8.8.8.8'), false);
  assert.equal(isAllowedPi5LinkHost('example.com'), false);
  assert.equal(isAllowedPi5LinkHost('http://10.42.0.1'), false);
  assert.equal(isAllowedPi5LinkHost('10.42.0.1; rm -rf /'), false);
});

test('buildPi5SshCommand and buildPi5WebUrl produce safe SSH commands and URLs', () => {
  assert.equal(buildPi5SshCommand('10.42.0.1', 'platypi', 22), 'ssh platypi@10.42.0.1');
  assert.equal(buildPi5SshCommand('platypi.local', 'pi', 2222), 'ssh -p 2222 pi@platypi.local');
  assert.equal(buildPi5WebUrl('10.55.0.1', 3000), 'http://10.55.0.1:3000');
  // Fallback when host is disallowed
  assert.equal(buildPi5SshCommand('evil.com', 'root;id', 22), 'ssh rootid@10.42.0.1');
});

test('shouldShowPi5LinkPopup triggers only when standalone, Pi 5 online + SSH available, and not dismissed', () => {
  const onlineSsh = buildSimulatedPi5OnlinePresence(DEFAULT_PI5_SSH_LINK_CONFIG);

  assert.equal(
    shouldShowPi5LinkPopup({
      mode: 'standalone-wifi',
      presence: onlineSsh,
      dismissedForHost: null,
      autoWatchPi5: true,
    }),
    true
  );

  // Already linked -> do not re-pop
  assert.equal(
    shouldShowPi5LinkPopup({
      mode: 'linked-pi5-ssh',
      presence: onlineSsh,
      dismissedForHost: null,
      autoWatchPi5: true,
    }),
    false
  );

  // SSH not ready -> do not pop for Pi 5
  assert.equal(
    shouldShowPi5LinkPopup({
      mode: 'standalone-wifi',
      presence: { ...onlineSsh, sshAvailable: false },
      dismissedForHost: null,
      autoWatchPi5: true,
    }),
    false
  );

  // Windows PC triggers on HTTP dashboard ready even when OpenSSH is disabled
  const winHttpOnly = {
    ...onlineSsh,
    targetKind: 'windows' as const,
    host: DEFAULT_WINDOWS_LINK_HOST,
    transport: 'win-hotspot' as const,
    sshAvailable: false,
    httpReady: true,
  };
  assert.equal(
    shouldShowPi5LinkPopup({
      mode: 'standalone-wifi',
      presence: winHttpOnly,
      dismissedForHost: null,
      autoWatchPi5: true,
      targetKind: 'windows',
    }),
    true
  );

  // Dismissed for this host -> stay quiet
  assert.equal(
    shouldShowPi5LinkPopup({
      mode: 'standalone-wifi',
      presence: onlineSsh,
      dismissedForHost: '10.42.0.1',
      autoWatchPi5: true,
    }),
    false
  );

  // Auto-watch disabled -> stay quiet
  assert.equal(
    shouldShowPi5LinkPopup({
      mode: 'standalone-wifi',
      presence: onlineSsh,
      dismissedForHost: null,
      autoWatchPi5: false,
    }),
    false
  );
});

test('normalizePi5SshLinkConfig and buildOrderedProbeCandidates preserve custom LAN host first', () => {
  const cfg = normalizePi5SshLinkConfig({
    host: '192.168.4.55',
    sshPort: 2222,
    httpPort: 3000,
    sshUser: 'operator',
    autoWatchPi5: true,
  });
  assert.equal(cfg.host, '192.168.4.55');
  assert.equal(cfg.sshPort, 2222);
  assert.equal(cfg.sshUser, 'operator');

  const candidates = buildOrderedProbeCandidates(cfg);
  assert.equal(candidates[0].host, '192.168.4.55');
  assert.ok(candidates.some((c) => c.host === '10.42.0.1'));
  assert.ok(candidates.some((c) => c.host === '10.55.0.1'));
  assert.ok(candidates.some((c) => c.host === 'platypi.local'));

  // Windows PC defaults & Tailscale inference
  const winCfg = normalizePi5SshLinkConfig({
    targetKind: 'windows',
    host: 'my-pc.tailnet.ts.net',
  });
  assert.equal(winCfg.targetKind, 'windows');
  assert.equal(winCfg.sshUser, 'Administrator');
  assert.equal(winCfg.preferredTransport, 'win-tailscale');
  assert.equal(inferPi5Transport('192.168.137.1', 'windows'), 'win-hotspot');
  assert.equal(inferPi5Transport('desktop.local', 'windows'), 'win-lan-mdns');
  assert.equal(formatHostTargetLabel('windows'), 'Windows PC');
  assert.match(formatTransportLabel('win-tailscale'), /Tailscale/i);

  const winCandidates = buildOrderedProbeCandidates(winCfg);
  assert.equal(winCandidates[0].host, 'my-pc.tailnet.ts.net');
  assert.ok(winCandidates.some((c) => c.host === '192.168.137.1'));
  assert.ok(winCandidates.some((c) => c.host === '100.64.0.1'));
  assert.ok(winCandidates.some((c) => c.host === 'desktop.local'));
});

test('buildPi5ConnectionStatusSummary reports honest offline-apk and not-found messages', () => {
  const probing = buildPi5ConnectionStatusSummary({
    mode: 'standalone-wifi',
    presence: null,
    isProbing: true,
    sshPort: 22,
  });
  assert.equal(probing.state, 'probing');

  const offline = buildPi5ConnectionStatusSummary({
    mode: 'standalone-wifi',
    presence: {
      online: false,
      sshAvailable: false,
      httpReady: false,
      offline: true,
      host: '10.42.0.1',
      sshPort: 22,
      httpPort: 3000,
      sshUser: 'platypi',
      transport: 'pi5-hotspot',
      sshCommand: 'ssh platypi@10.42.0.1',
      webUrl: 'http://10.42.0.1:3000',
      latencyMs: null,
      checkedAt: new Date().toISOString(),
    },
    isProbing: false,
    sshPort: 22,
  });
  assert.equal(offline.state, 'offline-apk');
  assert.match(offline.headline, /Not Detected/i);

  const notFound = buildPi5ConnectionStatusSummary({
    mode: 'standalone-wifi',
    presence: null,
    isProbing: false,
    sshPort: 22,
  });
  assert.equal(notFound.state, 'not-found');
  assert.match(notFound.headline, /Not Detected/i);

  const winReadyHttpOnly = buildPi5ConnectionStatusSummary({
    mode: 'standalone-wifi',
    targetKind: 'windows',
    presence: {
      targetKind: 'windows',
      online: true,
      sshAvailable: false,
      httpReady: true,
      host: '192.168.137.1',
      sshPort: 22,
      httpPort: 3000,
      sshUser: 'Administrator',
      transport: 'win-hotspot',
      sshCommand: 'ssh Administrator@192.168.137.1',
      webUrl: 'http://192.168.137.1:3000',
      latencyMs: 12,
      checkedAt: new Date().toISOString(),
    },
    isProbing: false,
    sshPort: 22,
  });
  assert.equal(winReadyHttpOnly.state, 'ready');
  assert.equal(winReadyHttpOnly.badgeLabel, 'PC Ready');
  assert.match(winReadyHttpOnly.headline, /PlatyPi Web Ready/i);

  const winNotFound = buildPi5ConnectionStatusSummary({
    mode: 'standalone-wifi',
    targetKind: 'windows',
    presence: null,
    isProbing: false,
    sshPort: 22,
  });
  assert.equal(winNotFound.state, 'not-found');
  assert.equal(winNotFound.badgeLabel, 'PC Link');
  assert.match(winNotFound.headline, /Windows PC Not Detected/i);

  const linuxCfg = normalizePi5SshLinkConfig({
    targetKind: 'linux',
    host: 'kali.local',
  });
  assert.equal(linuxCfg.targetKind, 'linux');
  assert.equal(linuxCfg.sshUser, 'kali');
  assert.equal(linuxCfg.preferredTransport, 'linux-lan-mdns');
  assert.equal(formatHostTargetLabel('linux'), 'Linux Host');

  const linuxCandidates = buildOrderedProbeCandidates(linuxCfg);
  assert.equal(linuxCandidates[0].host, 'kali.local');
  assert.ok(linuxCandidates.some((c) => c.host === '100.64.0.1'));
  assert.ok(linuxCandidates.some((c) => c.host === '10.42.0.1'));

  const linuxReady = buildPi5ConnectionStatusSummary({
    mode: 'standalone-wifi',
    targetKind: 'linux',
    presence: {
      targetKind: 'linux',
      online: true,
      sshAvailable: false,
      httpReady: true,
      host: 'kali.local',
      sshPort: 22,
      httpPort: 3000,
      sshUser: 'kali',
      transport: 'linux-lan-mdns',
      sshCommand: 'ssh kali@kali.local',
      webUrl: 'http://kali.local:3000',
      latencyMs: 9,
      checkedAt: new Date().toISOString(),
    },
    isProbing: false,
    sshPort: 22,
  });
  assert.equal(linuxReady.state, 'ready');
  assert.equal(linuxReady.badgeLabel, 'Linux Ready');
  assert.equal(
    shouldShowPi5LinkPopup({
      mode: 'standalone-wifi',
      presence: {
        targetKind: 'linux',
        online: true,
        sshAvailable: false,
        httpReady: true,
        host: 'kali.local',
        sshPort: 22,
        httpPort: 3000,
        sshUser: 'kali',
        transport: 'linux-lan-mdns',
        sshCommand: 'ssh kali@kali.local',
        webUrl: 'http://kali.local:3000',
        latencyMs: 9,
        checkedAt: new Date().toISOString(),
      },
      dismissedForHost: null,
      autoWatchPi5: true,
      targetKind: 'linux',
    }),
    true
  );
});
