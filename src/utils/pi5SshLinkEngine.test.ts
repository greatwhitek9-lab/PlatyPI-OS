import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderedProbeCandidates,
  buildPi5ConnectionStatusSummary,
  buildPi5SshCommand,
  buildPi5WebUrl,
  buildSimulatedPi5OnlinePresence,
  DEFAULT_PI5_SSH_LINK_CONFIG,
  isAllowedPi5LinkHost,
  normalizePi5SshLinkConfig,
  shouldShowPi5LinkPopup,
} from './pi5SshLinkEngine.ts';

test('isAllowedPi5LinkHost permits private LAN, Pi 5 hotspot, USB-C gadget, and .local mDNS while blocking public hosts', () => {
  assert.equal(isAllowedPi5LinkHost('10.42.0.1'), true);
  assert.equal(isAllowedPi5LinkHost('10.55.0.1'), true);
  assert.equal(isAllowedPi5LinkHost('192.168.1.42'), true);
  assert.equal(isAllowedPi5LinkHost('172.16.5.20'), true);
  assert.equal(isAllowedPi5LinkHost('platypi.local'), true);
  assert.equal(isAllowedPi5LinkHost('127.0.0.1'), true);

  // Public IPs / arbitrary internet domains must be rejected to prevent SSRF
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

  // SSH not ready -> do not pop
  assert.equal(
    shouldShowPi5LinkPopup({
      mode: 'standalone-wifi',
      presence: { ...onlineSsh, sshAvailable: false },
      dismissedForHost: null,
      autoWatchPi5: true,
    }),
    false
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
});
