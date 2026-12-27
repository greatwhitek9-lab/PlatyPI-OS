import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHeadlessPi5Commands,
  buildLinuxOnTheGoCommands,
  buildPi5TouchKioskUrl,
  buildTermuxHeadlessSetupScript,
  buildWindowsOnTheGoCommands,
  HEADLESS_LAB_SHORTCUTS,
  HEADLESS_LINUX_CHECKLIST,
  HEADLESS_PI5_CHECKLIST,
  HEADLESS_TRANSPORT_PRESETS,
  HEADLESS_WINDOWS_CHECKLIST,
  LINUX_TRANSPORT_PRESETS,
  PHONE_DISPLAY_PROFILES,
  resolveAdaptivePi5PollPlan,
  resolveLivePi5ScreenAvailability,
  WINDOWS_TRANSPORT_PRESETS,
} from './pi5PhoneDisplayEngine.ts';
import type { Pi5OnlinePresence } from './pi5SshLinkEngine.ts';

function makePresence(overrides: Partial<Pi5OnlinePresence> = {}): Pi5OnlinePresence {
  return {
    online: false,
    sshAvailable: false,
    httpReady: false,
    host: '10.42.0.1',
    sshPort: 22,
    httpPort: 3000,
    sshUser: 'platypi',
    transport: 'pi5-hotspot',
    sshCommand: 'ssh platypi@10.42.0.1',
    webUrl: 'http://10.42.0.1:3000',
    latencyMs: null,
    checkedAt: '2026-12-19T12:00:00.000Z',
    ...overrides,
  };
}

describe('pi5PhoneDisplayEngine', () => {
  it('builds safe touch-kiosk URLs and rejects public/malformed hosts', () => {
    assert.equal(
      buildPi5TouchKioskUrl('10.55.0.1', 3000),
      'http://10.55.0.1:3000/?touch=1&kiosk=1'
    );
    assert.equal(
      buildPi5TouchKioskUrl('platypi.local', 8080, { touch: true, kiosk: false }),
      'http://platypi.local:8080/?touch=1'
    );
    assert.equal(
      buildPi5TouchKioskUrl('https://evil.example.com', 3000),
      'http://10.42.0.1:3000/?touch=1&kiosk=1'
    );
    assert.equal(
      buildPi5TouchKioskUrl('10.42.0.1', 99999),
      'http://10.42.0.1:3000/?touch=1&kiosk=1'
    );
  });

  it('keeps live screen availability strictly honest for offline, missing, simulated, and real states', () => {
    const missing = resolveLivePi5ScreenAvailability({
      mode: 'standalone-wifi',
      presence: null,
      host: '10.42.0.1',
      httpPort: 3000,
    });
    assert.equal(missing.canOpenLiveScreen, false);
    assert.equal(missing.statusLabel, 'Pi 5 Not Detected');

    const offline = resolveLivePi5ScreenAvailability({
      mode: 'standalone-wifi',
      presence: makePresence({ offline: true }),
      host: '10.42.0.1',
      httpPort: 3000,
    });
    assert.equal(offline.canOpenLiveScreen, false);
    assert.match(offline.statusLabel, /Offline APK/i);

    const simulated = resolveLivePi5ScreenAvailability({
      mode: 'standalone-wifi',
      presence: makePresence({ online: true, sshAvailable: true, httpReady: true, simulated: true }),
      host: '10.42.0.1',
      httpPort: 3000,
    });
    assert.equal(simulated.canOpenLiveScreen, false);
    assert.equal(simulated.isSimulatedPreview, true);
    assert.match(simulated.statusLabel, /Preview Mode Only/i);

    const sshOnly = resolveLivePi5ScreenAvailability({
      mode: 'standalone-wifi',
      presence: makePresence({ online: true, sshAvailable: true, httpReady: false }),
      host: '10.55.0.1',
      httpPort: 3000,
    });
    assert.equal(sshOnly.canOpenLiveScreen, false);
    assert.match(sshOnly.statusLabel, /SSH Ready/i);

    const live = resolveLivePi5ScreenAvailability({
      mode: 'linked-pi5-ssh',
      presence: makePresence({ online: true, sshAvailable: true, httpReady: true, host: '10.55.0.1' }),
      host: '10.42.0.1',
      httpPort: 3000,
    });
    assert.equal(live.canOpenLiveScreen, true);
    assert.equal(live.isSimulatedPreview, false);
    assert.equal(live.liveScreenUrl, 'http://10.55.0.1:3000/?touch=1&kiosk=1');
  });

  it('generates sanitized copyable operator commands for screenless Pi 5 control', () => {
    const commands = buildHeadlessPi5Commands({
      host: '10.55.0.1',
      sshUser: 'platypi; rm -rf /',
      sshPort: 2222,
      httpPort: 3000,
    });
    assert.ok(commands.length >= 6);
    const login = commands.find((c) => c.id === 'ssh-login');
    const tunnel = commands.find((c) => c.id === 'ssh-tunnel');
    const hardware = commands.find((c) => c.id === 'check-hardware');
    assert.ok(login && tunnel && hardware);
    assert.equal(login.command, 'ssh -p 2222 platypirm-rf@10.55.0.1');
    assert.match(tunnel.command, /ssh -N -L 3000:127\.0\.0\.1:3000 -p 2222/);
    assert.match(hardware.command, /lsusb/);
  });

  it('computes adaptive polling intervals for USB-C, hotspot, LAN, background, and manual modes', () => {
    const hidden = resolveAdaptivePi5PollPlan({
      autoWatchPi5: true,
      mode: 'standalone-wifi',
      transport: 'pi5-usbgadget',
      isPageVisible: false,
      isDeviceOnline: true,
    });
    assert.equal(hidden.paused, true);
    assert.equal(hidden.intervalMs, null);
    assert.equal(hidden.cadenceKind, 'paused-hidden');

    const manual = resolveAdaptivePi5PollPlan({
      autoWatchPi5: false,
      mode: 'standalone-wifi',
      transport: 'pi5-hotspot',
      isPageVisible: true,
      isDeviceOnline: true,
    });
    assert.equal(manual.paused, true);
    assert.equal(manual.cadenceKind, 'paused-manual');

    const usbc = resolveAdaptivePi5PollPlan({
      autoWatchPi5: true,
      mode: 'standalone-wifi',
      transport: 'pi5-usbgadget',
      isPageVisible: true,
      isDeviceOnline: true,
    });
    const hotspot = resolveAdaptivePi5PollPlan({
      autoWatchPi5: true,
      mode: 'standalone-wifi',
      transport: 'pi5-hotspot',
      isPageVisible: true,
      isDeviceOnline: true,
    });
    const lan = resolveAdaptivePi5PollPlan({
      autoWatchPi5: true,
      mode: 'standalone-wifi',
      transport: 'pi5-lan-mdns',
      isPageVisible: true,
      isDeviceOnline: true,
    });
    assert.ok(usbc.intervalMs! < hotspot.intervalMs!);
    assert.ok(hotspot.intervalMs! < lan.intervalMs!);

    const usbcAwake = resolveAdaptivePi5PollPlan({
      autoWatchPi5: true,
      mode: 'standalone-wifi',
      transport: 'pi5-usbgadget',
      isPageVisible: true,
      isDeviceOnline: true,
      wakeLockActive: true,
    });
    assert.ok(usbcAwake.intervalMs! < usbc.intervalMs!);

    const offlineApk = resolveAdaptivePi5PollPlan({
      autoWatchPi5: true,
      mode: 'standalone-wifi',
      transport: 'pi5-hotspot',
      isPageVisible: true,
      isDeviceOnline: false,
      isOfflineApkRuntime: true,
    });
    assert.equal(offlineApk.paused, true);
    assert.equal(offlineApk.cadenceKind, 'paused-offline');
  });

  it('generates a sanitized one-tap Termux setup script', () => {
    const script = buildTermuxHeadlessSetupScript({
      host: '10.55.0.1',
      sshUser: 'platypi$(whoami)',
      sshPort: 2222,
      httpPort: 3000,
    });
    assert.match(script, /^#!\/data\/data\/com\.termux\/files\/usr\/bin\/bash/);
    assert.match(script, /HostName 10\.55\.0\.1/);
    assert.match(script, /User platypiwhoami/);
    assert.match(script, /Port 2222/);
    assert.match(script, /ssh -N -L 3000:127\.0\.0\.1:3000 platypi5/);
    assert.match(script, /# BEGIN PLATYPI5/);
    assert.match(script, /# END PLATYPI5/);
  });

  it('exposes valid transport presets, display profiles, lab shortcuts, and checklist items', () => {
    assert.equal(HEADLESS_TRANSPORT_PRESETS.length, 3);
    assert.ok(HEADLESS_TRANSPORT_PRESETS.some((t) => t.host === '10.55.0.1'));
    assert.ok(HEADLESS_TRANSPORT_PRESETS.some((t) => t.host === '10.42.0.1'));
    assert.ok(HEADLESS_TRANSPORT_PRESETS.some((t) => t.host === 'platypi.local'));
    assert.equal(PHONE_DISPLAY_PROFILES.length, 3);
    assert.equal(HEADLESS_LAB_SHORTCUTS.length, 6);
    assert.ok(HEADLESS_PI5_CHECKLIST.length >= 4);
  });

  it('supports Windows PC on-the-go presets, checklist, commands, and honest availability', () => {
    assert.equal(WINDOWS_TRANSPORT_PRESETS.length, 3);
    assert.ok(WINDOWS_TRANSPORT_PRESETS.some((t) => t.host === '192.168.137.1'));
    assert.ok(WINDOWS_TRANSPORT_PRESETS.some((t) => t.host === '100.64.0.1'));
    assert.ok(WINDOWS_TRANSPORT_PRESETS.some((t) => t.host === 'desktop.local'));
    assert.ok(HEADLESS_WINDOWS_CHECKLIST.length >= 4);

    const winCmds = buildWindowsOnTheGoCommands({
      host: 'my-pc.tailnet.ts.net',
      sshUser: 'Admin;whoami',
      sshPort: 2222,
      httpPort: 3200,
    });
    assert.ok(winCmds.length >= 5);
    assert.match(winCmds.find((c) => c.id === 'win-firewall')!.command, /LocalPort 3200/);
    assert.match(winCmds.find((c) => c.id === 'win-tailscale-status')!.command, /tailscale ip -4/);
    assert.equal(
      winCmds.find((c) => c.id === 'win-ssh-shell')!.command,
      'ssh -p 2222 Adminwhoami@my-pc.tailnet.ts.net'
    );

    const winMissing = resolveLivePi5ScreenAvailability({
      targetKind: 'windows',
      mode: 'standalone-wifi',
      presence: null,
      host: '192.168.137.1',
      httpPort: 3000,
    });
    assert.equal(winMissing.canOpenLiveScreen, false);
    assert.equal(winMissing.statusLabel, 'Windows PC Not Detected');

    const winLive = resolveLivePi5ScreenAvailability({
      targetKind: 'windows',
      mode: 'standalone-wifi',
      presence: makePresence({
        targetKind: 'windows',
        online: true,
        httpReady: true,
        sshAvailable: false,
        host: '100.64.0.1',
      }),
      host: '192.168.137.1',
      httpPort: 3000,
    });
    assert.equal(winLive.canOpenLiveScreen, true);
    assert.equal(winLive.liveScreenUrl, 'http://100.64.0.1:3000/?touch=1&kiosk=1');
    assert.match(winLive.statusLabel, /Windows PC Touch Screen Ready/i);
  });

  it('supports Linux workstation presets, dual-display checklist, commands, and honest availability', () => {
    assert.equal(LINUX_TRANSPORT_PRESETS.length, 3);
    assert.ok(LINUX_TRANSPORT_PRESETS.some((t) => t.host === 'kali.local'));
    assert.ok(LINUX_TRANSPORT_PRESETS.some((t) => t.host === '100.64.0.1'));
    assert.ok(LINUX_TRANSPORT_PRESETS.some((t) => t.host === '10.42.0.1'));
    assert.ok(HEADLESS_LINUX_CHECKLIST.length >= 4);

    const linuxCmds = buildLinuxOnTheGoCommands({
      host: 'kali.local',
      sshUser: 'kali;id',
      sshPort: 2222,
      httpPort: 3100,
    });
    assert.ok(linuxCmds.length >= 5);
    assert.match(linuxCmds.find((c) => c.id === 'linux-firewall')!.command, /ufw allow 3100\/tcp/);
    assert.equal(
      linuxCmds.find((c) => c.id === 'linux-ssh-shell')!.command,
      'ssh -p 2222 kaliid@kali.local'
    );

    const linuxLive = resolveLivePi5ScreenAvailability({
      targetKind: 'linux',
      mode: 'linked-pi5-ssh',
      presence: makePresence({
        targetKind: 'linux',
        online: true,
        httpReady: true,
        host: 'kali.local',
        httpPort: 3000,
      }),
      host: 'kali.local',
      httpPort: 3000,
    });
    assert.equal(linuxLive.canOpenLiveScreen, true);
    assert.match(linuxLive.reason, /Dual-Display active/i);
  });
});
