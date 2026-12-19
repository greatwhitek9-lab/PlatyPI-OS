/**
 * PlatyPi Headless Raspberry Pi 5 Phone Touchscreen Engine
 *
 * Pure logic helpers allowing an Android phone (APK or mobile browser) to act
 * as the primary touch display for a screenless Raspberry Pi 5 running PlatyPi OS.
 *
 * Strict honesty rules:
 *  - Never report a Pi 5 live screen as connected unless genuinely detected online.
 *  - Never claim shell commands executed automatically — provide copyable commands
 *    for Termux / SSH on the phone or host computer.
 */

import {
  buildPi5SshCommand,
  clampPort,
  isAllowedPi5LinkHost,
  sanitizeSshUsername,
  type PhoneLinkMode,
  type Pi5OnlinePresence,
  type Pi5TransportKind,
} from './pi5SshLinkEngine';

export type PhoneDisplayProfileId =
  | 'handheld-portrait'
  | 'landscape-kiosk'
  | 'compact-status';

export interface HeadlessTransportPreset {
  id: Exclude<Pi5TransportKind, 'custom'>;
  host: string;
  label: string;
  shortLabel: string;
  summary: string;
  steps: string[];
  needsWifiRouter: boolean;
}

export interface HeadlessOperatorCommand {
  id: string;
  title: string;
  purpose: string;
  command: string;
  category: 'connect' | 'status' | 'hardware' | 'power';
  caution?: string;
}

export interface PhoneDisplayProfile {
  id: PhoneDisplayProfileId;
  label: string;
  shortLabel: string;
  description: string;
  recommendedScaleNote: string;
  recommendedTouchSize: '5in' | '7in' | 'auto';
}

export interface HeadlessLabShortcut {
  id: 'terminal' | 'radar' | 'hardware' | 'drivers' | 'defense' | 'flash-drive';
  label: string;
  subtitle: string;
}

export interface LivePi5ScreenAvailability {
  canOpenLiveScreen: boolean;
  isSimulatedPreview: boolean;
  statusLabel: string;
  reason: string;
  liveScreenUrl: string;
}

export const HEADLESS_TRANSPORT_PRESETS: HeadlessTransportPreset[] = [
  {
    id: 'pi5-usbgadget',
    host: '10.55.0.1',
    label: 'USB-C Direct Cable (No Wi-Fi Needed)',
    shortLabel: 'USB-C Cable',
    summary:
      'Plug your phone straight into the Pi 5 USB-C data port. Zero router, zero HDMI screen, and lowest latency for touch control.',
    steps: [
      'Power the Pi 5 using a dedicated supply or high-output USB-C PD hub.',
      'Connect phone to the Pi 5 USB-C gadget port and enable USB Ethernet / Tethering if prompted.',
      'Tap Scan Pi 5 below to check 10.55.0.1 (SSH port 22 & dashboard port 3000).',
    ],
    needsWifiRouter: false,
  },
  {
    id: 'pi5-hotspot',
    host: '10.42.0.1',
    label: 'Pi 5 Wi-Fi Hotspot (PlatyPi-5G)',
    shortLabel: 'Wi-Fi Hotspot',
    summary:
      'Connect your phone Wi-Fi directly to the Pi 5 field hotspot so you can roam wirelessly with no monitor.',
    steps: [
      'Open Android Wi-Fi settings and join your Pi 5 hotspot (default: PlatyPi-5G).',
      'Return to PlatyPi and keep Mobile Data off if Android warns "No Internet".',
      'Tap Scan Pi 5 below to detect 10.42.0.1.',
    ],
    needsWifiRouter: false,
  },
  {
    id: 'pi5-lan-mdns',
    host: 'platypi.local',
    label: 'Home / Lab LAN (mDNS)',
    shortLabel: 'LAN mDNS',
    summary:
      'Both your phone and Raspberry Pi 5 share the same Wi-Fi router or field travel router.',
    steps: [
      'Ensure your Pi 5 is connected to the router via Ethernet or pre-configured Wi-Fi.',
      'Connect your Android phone to that same Wi-Fi network.',
      'Tap Scan Pi 5 below to resolve platypi.local (or enter your Pi 5 router IP).',
    ],
    needsWifiRouter: true,
  },
];

export const PHONE_DISPLAY_PROFILES: PhoneDisplayProfile[] = [
  {
    id: 'handheld-portrait',
    label: 'Handheld Portrait',
    shortLabel: 'Portrait',
    description: 'One-handed thumb dock and compact cards for walking around with the Pi 5.',
    recommendedScaleNote: 'Auto-fit phone width with bottom Touch Dock.',
    recommendedTouchSize: '5in',
  },
  {
    id: 'landscape-kiosk',
    label: 'Landscape Kiosk (7" Sim)',
    shortLabel: 'Landscape',
    description: 'Rotate phone sideways to mimic a 7-inch Raspberry Pi Touch Display 2.',
    recommendedScaleNote: 'Fullscreen + Keep Screen Awake recommended.',
    recommendedTouchSize: '7in',
  },
  {
    id: 'compact-status',
    label: 'Compact Monitor',
    shortLabel: 'Compact',
    description: 'Maximum visible data per screen when parked on a desk or rig mount.',
    recommendedScaleNote: 'Auto-fit scaled cleanly with no horizontal scroll.',
    recommendedTouchSize: 'auto',
  },
];

export const HEADLESS_LAB_SHORTCUTS: HeadlessLabShortcut[] = [
  { id: 'terminal', label: 'Kali CLI', subtitle: 'SSH & commands' },
  { id: 'radar', label: 'Radar & RF', subtitle: 'Spectrum & Wi-Fi' },
  { id: 'hardware', label: 'Hardware Gear', subtitle: 'USB & BLE dongles' },
  { id: 'drivers', label: 'Drivers', subtitle: 'Kernel modules' },
  { id: 'defense', label: 'Defense Lab', subtitle: 'Monitor & shields' },
  { id: 'flash-drive', label: 'Device & OS', subtitle: 'Pi 5 OS & APK' },
];

export const HEADLESS_PI5_CHECKLIST: string[] = [
  'Flash PlatyPi OS to your Pi 5 microSD/NVMe with SSH enabled (no HDMI monitor needed).',
  'Connect phone to Pi 5 via USB-C cable (10.55.0.1), PlatyPi-5G hotspot (10.42.0.1), or same Wi-Fi (platypi.local).',
  'Tap "Scan Pi 5" to verify live reachability — PlatyPi only shows Connected when the Pi 5 responds.',
  'Turn ON "Keep Screen Awake" and "Fullscreen" so your phone behaves like a dedicated Pi 5 touchscreen.',
  'If running the offline APK, use Termux with the SSH Tunnel command to reach the live Pi 5 web dashboard securely.',
];

/**
 * Builds a validated Pi 5 touch-kiosk URL (`http://<host>:<httpPort>/?touch=1&kiosk=1`).
 * Only allows private LAN / link-local / loopback / `.local` hosts.
 */
export function buildPi5TouchKioskUrl(
  host: string,
  httpPort = 3000,
  options?: { kiosk?: boolean; touch?: boolean }
): string {
  const safeHost = isAllowedPi5LinkHost(host) ? host.trim().toLowerCase() : '10.42.0.1';
  const safePort = clampPort(httpPort, 3000);
  const params = new URLSearchParams();
  if (options?.touch !== false) params.set('touch', '1');
  if (options?.kiosk !== false) params.set('kiosk', '1');
  const qs = params.toString();
  return `http://${safeHost}:${safePort}${qs ? `/?${qs}` : ''}`;
}

/**
 * Honest live-screen availability check: never treats an offline APK shim or
 * unverified host as a connected live Pi 5 display.
 */
export function resolveLivePi5ScreenAvailability(params: {
  mode: PhoneLinkMode;
  presence: Pi5OnlinePresence | null;
  host: string;
  httpPort: number;
}): LivePi5ScreenAvailability {
  const activeHost = params.presence?.host || params.host;
  const activePort = params.presence?.httpPort || params.httpPort;
  const liveScreenUrl = buildPi5TouchKioskUrl(activeHost, activePort, {
    touch: true,
    kiosk: true,
  });

  if (params.presence?.offline) {
    return {
      canOpenLiveScreen: false,
      isSimulatedPreview: false,
      statusLabel: 'Offline APK — Local Cockpit Active',
      reason:
        'No live Pi 5 host bridge was detected. Use the built-in phone cockpit offline, or connect via USB-C/Wi-Fi + Termux SSH tunnel.',
      liveScreenUrl,
    };
  }

  if (params.presence?.simulated) {
    return {
      canOpenLiveScreen: false,
      isSimulatedPreview: true,
      statusLabel: 'Preview Mode Only (Not Physically Detected)',
      reason:
        'Simulated presence is active for testing layout. Physically power and link your Pi 5 before opening the live dashboard URL.',
      liveScreenUrl,
    };
  }

  if (params.presence?.online && (params.presence.httpReady || params.mode === 'linked-pi5-ssh')) {
    return {
      canOpenLiveScreen: true,
      isSimulatedPreview: false,
      statusLabel: `Pi 5 Touch Screen Ready (${activeHost}:${clampPort(activePort, 3000)})`,
      reason: 'Pi 5 responded on the local network. Open the live touch dashboard directly on your phone.',
      liveScreenUrl,
    };
  }

  if (params.presence?.online && params.presence.sshAvailable) {
    return {
      canOpenLiveScreen: false,
      isSimulatedPreview: false,
      statusLabel: 'Pi 5 SSH Ready (Dashboard Not Responding Yet)',
      reason: `SSH is reachable at ${activeHost}, but HTTP port ${clampPort(activePort, 3000)} did not respond yet. Start the PlatyPi service or use the SSH tunnel command.`,
      liveScreenUrl,
    };
  }

  return {
    canOpenLiveScreen: false,
    isSimulatedPreview: false,
    statusLabel: 'Pi 5 Not Detected',
    reason:
      'No Pi 5 responded yet on USB-C (10.55.0.1), Hotspot (10.42.0.1), or LAN (.local). You can keep using this phone standalone until your Pi 5 is plugged in.',
    liveScreenUrl,
  };
}

/**
 * Generates copyable, safe operator commands for controlling a screenless
 * Raspberry Pi 5 from Termux (Android) or any SSH client.
 */
export function buildHeadlessPi5Commands(params: {
  host: string;
  sshUser: string;
  sshPort: number;
  httpPort: number;
}): HeadlessOperatorCommand[] {
  const safeHost = isAllowedPi5LinkHost(params.host)
    ? params.host.trim().toLowerCase()
    : '10.42.0.1';
  const safeUser = sanitizeSshUsername(params.sshUser);
  const safeSshPort = clampPort(params.sshPort, 22);
  const safeHttpPort = clampPort(params.httpPort, 3000);
  const sshCmd = buildPi5SshCommand(safeHost, safeUser, safeSshPort);
  const sshTunnelCmd = sshCmd.replace(
    /^ssh\s+/,
    `ssh -N -L ${safeHttpPort}:127.0.0.1:${safeHttpPort} `
  );

  return [
    {
      id: 'ssh-login',
      title: 'SSH Shell Login',
      purpose: 'Open a full command line on your screenless Pi 5 from Termux.',
      command: sshCmd,
      category: 'connect',
    },
    {
      id: 'ssh-tunnel',
      title: 'Encrypted Touch Screen Tunnel',
      purpose: `Forward Pi 5 PlatyPi dashboard securely to http://127.0.0.1:${safeHttpPort}/?touch=1&kiosk=1`,
      command: sshTunnelCmd,
      category: 'connect',
    },
    {
      id: 'check-health',
      title: 'Check PlatyPi Service & Health',
      purpose: 'Verify Pi 5 temperature, uptime, and PlatyPi web server status.',
      command: `${sshCmd} "hostname -I; uptime; systemctl is-active platypi || true"`,
      category: 'status',
    },
    {
      id: 'check-hardware',
      title: 'List Plugged USB / BLE / Wi-Fi Gear',
      purpose: 'Confirm OS hardware detection for adapters, SDRs, and Heltec T114 dongles.',
      command: `${sshCmd} "lsusb; echo '---'; ls /dev/ttyACM* /dev/ttyUSB* 2>/dev/null || echo 'No serial dongles found'"`,
      category: 'hardware',
    },
    {
      id: 'restart-ui',
      title: 'Restart PlatyPi Dashboard',
      purpose: 'Reload the web UI on the Pi 5 without pulling the power cord.',
      command: `${sshCmd} "sudo systemctl restart platypi"`,
      category: 'status',
    },
    {
      id: 'safe-shutdown',
      title: 'Safe Power Off (Protect SD Card)',
      purpose: 'Cleanly shut down the screenless Pi 5 before unplugging power.',
      command: `${sshCmd} "sudo shutdown -h now"`,
      category: 'power',
      caution: 'Disconnects phone immediately; wait for green LED to stop blinking before unplugging.',
    },
  ];
}

export interface AdaptivePi5PollPlan {
  intervalMs: number | null;
  paused: boolean;
  cadenceKind: 'paused-hidden' | 'paused-offline' | 'paused-manual' | 'fast-usbc' | 'balanced-hotspot' | 'gentle-lan' | 'linked-heartbeat';
  label: string;
  reason: string;
}

/**
 * Computes an adaptive Pi 5 background discovery interval tuned for phone battery life:
 *  - Pauses completely when the app is hidden/backgrounded or auto-watch is off.
 *  - Polls fastest over USB-C Direct (10.55.0.1) because wired plug-in detection is near-zero overhead.
 *  - Balances responsiveness vs battery over Pi 5 Wi-Fi Hotspot (10.42.0.1).
 *  - Uses gentle polling on LAN mDNS / custom Wi-Fi addresses.
 */
export function resolveAdaptivePi5PollPlan(params: {
  autoWatchPi5: boolean;
  mode: PhoneLinkMode;
  transport: Pi5TransportKind;
  isPageVisible: boolean;
  isDeviceOnline: boolean;
  isOfflineApkRuntime?: boolean;
  wakeLockActive?: boolean;
}): AdaptivePi5PollPlan {
  if (!params.autoWatchPi5) {
    return {
      intervalMs: null,
      paused: true,
      cadenceKind: 'paused-manual',
      label: 'Manual Scan Only',
      reason: 'Auto-watch is turned off to maximize phone battery life.',
    };
  }

  if (!params.isPageVisible) {
    return {
      intervalMs: null,
      paused: true,
      cadenceKind: 'paused-hidden',
      label: 'Paused in Background',
      reason: 'Polling pauses automatically while the app is not visible on screen.',
    };
  }

  if (params.isOfflineApkRuntime && !params.isDeviceOnline) {
    return {
      intervalMs: null,
      paused: true,
      cadenceKind: 'paused-offline',
      label: 'Paused (Offline)',
      reason: 'No active network interface detected. Tap Scan Pi 5 after plugging in USB-C or joining hotspot.',
    };
  }

  if (params.mode === 'linked-pi5-ssh') {
    const linkedMs =
      params.transport === 'pi5-usbgadget'
        ? 15_000
        : params.transport === 'pi5-hotspot'
          ? 25_000
          : 35_000;
    return {
      intervalMs: linkedMs,
      paused: false,
      cadenceKind: 'linked-heartbeat',
      label: `Linked Heartbeat · ${Math.round(linkedMs / 1000)}s`,
      reason: 'Low-rate check keeps the Pi 5 screen status honest while already linked.',
    };
  }

  const awakeBoost = params.wakeLockActive ? 0.8 : 1;

  if (params.transport === 'pi5-usbgadget') {
    const ms = Math.round(6_000 * awakeBoost);
    return {
      intervalMs: ms,
      paused: false,
      cadenceKind: 'fast-usbc',
      label: `USB-C Adaptive · ${(ms / 1000).toFixed(1).replace(/\.0$/, '')}s`,
      reason: 'Fast wired detection for direct USB-C cable connection (10.55.0.1).',
    };
  }

  if (params.transport === 'pi5-hotspot') {
    const ms = Math.round(12_000 * awakeBoost);
    return {
      intervalMs: ms,
      paused: false,
      cadenceKind: 'balanced-hotspot',
      label: `Hotspot Adaptive · ${(ms / 1000).toFixed(1).replace(/\.0$/, '')}s`,
      reason: 'Balanced battery/speed polling for Pi 5 Wi-Fi hotspot (10.42.0.1).',
    };
  }

  const ms = Math.round(20_000 * awakeBoost);
  return {
    intervalMs: ms,
    paused: false,
    cadenceKind: 'gentle-lan',
    label: `LAN Adaptive · ${Math.round(ms / 1000)}s`,
    reason: 'Gentle polling on shared Wi-Fi / mDNS (platypi.local) to preserve phone battery.',
  };
}

/**
 * Generates a one-tap copyable Termux setup script that configures SSH alias `platypi5`
 * and a `~/platypi-screen` tunnel launcher for controlling a screenless Pi 5 from Android.
 */
export function buildTermuxHeadlessSetupScript(params: {
  host: string;
  sshUser: string;
  sshPort: number;
  httpPort: number;
}): string {
  const safeHost = isAllowedPi5LinkHost(params.host)
    ? params.host.trim().toLowerCase()
    : '10.42.0.1';
  const safeUser = sanitizeSshUsername(params.sshUser);
  const safeSshPort = clampPort(params.sshPort, 22);
  const safeHttpPort = clampPort(params.httpPort, 3000);

  return [
    '#!/data/data/com.termux/files/usr/bin/bash',
    '# PlatyPi Headless Pi 5 — Android Termux Setup Script',
    '# Safe to re-run anytime. Installs OpenSSH, sets alias `platypi5`,',
    '# and creates ~/platypi-screen to tunnel the live Pi 5 touch UI.',
    'set -euo pipefail',
    '',
    'pkg update -y && pkg install -y openssh',
    'mkdir -p ~/.ssh && chmod 700 ~/.ssh',
    '',
    '# Remove old platypi5 block if present, then write fresh config',
    'touch ~/.ssh/config && chmod 600 ~/.ssh/config',
    'awk \'/^# BEGIN PLATYPI5$/{skip=1} /^# END PLATYPI5$/{skip=0; next} !skip\' ~/.ssh/config > ~/.ssh/config.tmp || true',
    'cat <<EOF >> ~/.ssh/config.tmp',
    '# BEGIN PLATYPI5',
    'Host platypi5',
    `  HostName ${safeHost}`,
    `  User ${safeUser}`,
    `  Port ${safeSshPort}`,
    '  ServerAliveInterval 15',
    '  ServerAliveCountMax 3',
    '# END PLATYPI5',
    'EOF',
    'mv ~/.ssh/config.tmp ~/.ssh/config && chmod 600 ~/.ssh/config',
    '',
    'cat <<EOF > ~/platypi-screen',
    '#!/data/data/com.termux/files/usr/bin/bash',
    `echo "Starting encrypted tunnel to http://127.0.0.1:${safeHttpPort}/?touch=1&kiosk=1 ..."`,
    `exec ssh -N -L ${safeHttpPort}:127.0.0.1:${safeHttpPort} platypi5`,
    'EOF',
    'chmod +x ~/platypi-screen',
    '',
    'echo ""',
    'echo "PlatyPi Termux setup complete!"',
    `echo "1) Shell access:   ssh platypi5"`,
    `echo "2) Live touch UI:  ~/platypi-screen"`,
    `echo "   Then open:      http://127.0.0.1:${safeHttpPort}/?touch=1&kiosk=1"`,
    `echo "3) Check gear:     ssh platypi5 lsusb"`,
  ].join('\n');
}

