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
  resolveHostLinkTargetKind,
  sanitizeSshUsername,
  type HostLinkTargetKind,
  type PhoneLinkMode,
  type Pi5OnlinePresence,
  type Pi5TransportKind,
} from './pi5SshLinkEngine';
import {
  buildWindowsEnableOpenSshCommand,
  buildWindowsPhonePairingFirewallCommand,
  buildWindowsShowIpUrlsCommand,
} from './windowsDesktopEngine';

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

export const WINDOWS_TRANSPORT_PRESETS: HeadlessTransportPreset[] = [
  {
    id: 'win-hotspot',
    host: '192.168.137.1',
    label: 'Windows Mobile Hotspot (No Router)',
    shortLabel: 'PC Hotspot',
    summary:
      'Turn on Windows Settings → Network → Mobile hotspot and join it from your Android phone while traveling.',
    steps: [
      'Open PlatyPi.exe on Windows with "LAN Access" enabled in Device & OS → Windows App.',
      'Enable Windows Mobile Hotspot (default gateway IP is 192.168.137.1) and connect your Android phone.',
      'Tap Scan Windows PC below to connect directly to http://192.168.137.1:3000.',
    ],
    needsWifiRouter: false,
  },
  {
    id: 'win-tailscale',
    host: '100.64.0.1',
    label: 'Tailscale / Mesh VPN (Anywhere 4G/5G)',
    shortLabel: 'Tailscale VPN',
    summary:
      'Use your Windows PC PlatyPi workspace from anywhere on cell data or hotel Wi-Fi over an encrypted private mesh VPN — zero port forwarding.',
    steps: [
      'Install Tailscale on both your Windows PC and Android phone and sign into the same account.',
      'Enter your PC’s real 100.x.y.z IP (or pc-name.tailnet.ts.net) in the host box.',
      'Tap Scan Windows PC or save your PC URL to use PlatyPi seamlessly on the go.',
    ],
    needsWifiRouter: false,
  },
  {
    id: 'win-lan-mdns',
    host: 'desktop.local',
    label: 'Home / Office Wi-Fi (mDNS)',
    shortLabel: 'Wi-Fi LAN',
    summary:
      'Both your Android phone and Windows PC share the same trusted home, lab, or travel router Wi-Fi.',
    steps: [
      'Ensure PlatyPi.exe has "LAN Access" enabled and TCP 3000 allowed on Private Wi-Fi.',
      'Connect your Android phone to the same Wi-Fi network as your Windows PC.',
      'Tap Scan Windows PC using your PC hostname.local or LAN IPv4 (192.168.x.x).',
    ],
    needsWifiRouter: true,
  },
];

export const HEADLESS_WINDOWS_CHECKLIST: string[] = [
  'Launch PlatyPi.exe (or Start-PlatyPi.bat) on Windows with "LAN Access" enabled — your Windows monitor stays active.',
  'Allow inbound TCP port 3000 on Private networks using the one-line Windows Firewall PowerShell rule.',
  'For traveling away from home Wi-Fi, install Tailscale on both Windows and Android and connect via your PC 100.x.y.z IP.',
  'Turn ON "Keep Screen Awake" and "Fullscreen" on your phone while your PC monitor and phone run side-by-side in Dual Display mode.',
  'Optional: enable Windows OpenSSH Server to tunnel securely or run PowerShell commands from Termux on Android.',
];

export const LINUX_TRANSPORT_PRESETS: HeadlessTransportPreset[] = [
  {
    id: 'linux-lan-mdns',
    host: 'kali.local',
    label: 'Kali / Parrot / Ubuntu Wi-Fi (mDNS)',
    shortLabel: 'Linux LAN',
    summary:
      'Both your Android phone and Linux machine share the same Wi-Fi or travel router while the Linux monitor stays active.',
    steps: [
      'Launch ./PlatyPi-Kali.run or ./PlatyPi-Parrot.run on your Linux workstation (keeps local monitor active).',
      'Connect your Android phone to the same Wi-Fi network.',
      'Tap Scan Linux below using kali.local (or your Linux IPv4 from hostname -I).',
    ],
    needsWifiRouter: true,
  },
  {
    id: 'linux-tailscale',
    host: '100.64.0.1',
    label: 'Tailscale / Mesh VPN (Anywhere 4G/5G)',
    shortLabel: 'Tailscale VPN',
    summary:
      'Reach your Kali, Parrot, or Ubuntu PlatyPi workspace from anywhere on phone data without altering home firewall rules.',
    steps: [
      'Install Tailscale on Linux and Android and sign into the same tailnet.',
      'Enter your Linux host 100.x.y.z IP (tailscale ip -4) or *.ts.net MagicDNS hostname.',
      'Tap Scan Linux to pair while your Linux monitor continues working independently.',
    ],
    needsWifiRouter: false,
  },
  {
    id: 'linux-usbc',
    host: '10.42.0.1',
    label: 'Linux Hotspot / USB-C Tether Bridge',
    shortLabel: 'Hotspot / USB',
    summary:
      'Use NetworkManager Wi-Fi Hotspot (10.42.0.1) or Android USB tethering for field work with zero external router.',
    steps: [
      'Start a Wi-Fi Hotspot on Linux or enable USB Tethering from Android.',
      'Ensure firewalld / ufw allows TCP 3000 (and optional SSH port 22).',
      'Tap Scan Linux to link directly over http://10.42.0.1:3000.',
    ],
    needsWifiRouter: false,
  },
];

export const HEADLESS_LINUX_CHECKLIST: string[] = [
  'Launch PlatyPi on Kali, Parrot, or Ubuntu (localhost & 0.0.0.0:3000) — your desktop monitor stays open and interactive.',
  'Ensure Avahi mDNS (kali.local) or your Linux LAN IP (hostname -I) is reachable and allow TCP 3000 in ufw if enabled.',
  'For roaming over cellular data, install Tailscale on Linux + Android and connect to your 100.x.y.z VPN IP.',
  'Phone APK acts as a Dual-Display Companion touchscreen without blanking or locking your Linux monitor.',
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
  'Boot PlatyPi OS on Pi 5 with HDMI/DSI touchscreen OR screenless — connecting a phone never disables the Pi 5 local touchscreen.',
  'Connect phone to Pi 5 via USB-C cable (10.55.0.1), PlatyPi-5G hotspot (10.42.0.1), or same Wi-Fi (platypi.local).',
  'Tap "Scan Pi 5" to verify live reachability — PlatyPi only shows Connected when the Pi 5 responds.',
  'Turn ON "Keep Screen Awake" and "Fullscreen" so your phone runs side-by-side as a dual Pi 5 touchscreen.',
  'If behind strict NAT, use Termux with the SSH Tunnel command to reach the live Pi 5 web dashboard securely.',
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
  targetKind?: HostLinkTargetKind;
  mode: PhoneLinkMode;
  presence: Pi5OnlinePresence | null;
  host: string;
  httpPort: number;
}): LivePi5ScreenAvailability {
  const target = resolveHostLinkTargetKind(params.targetKind ?? params.presence?.targetKind);
  const isWin = target === 'windows';
  const isLinux = target === 'linux';
  const deviceLabel = isWin ? 'Windows PC' : isLinux ? 'Linux Host' : 'Pi 5';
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
      reason: isWin
        ? 'No live Windows PC bridge was detected from offline APK. Join PC Wi-Fi/Hotspot/Tailscale and scan again, or use Termux SSH tunnel.'
        : isLinux
          ? 'No live Linux host bridge was detected from offline APK. Join the same Wi-Fi/Hotspot/Tailscale and scan again, or use Termux SSH tunnel.'
          : 'No live Pi 5 host bridge was detected. Use the built-in phone cockpit offline, or connect via USB-C/Wi-Fi + scan again.',
      liveScreenUrl,
    };
  }

  if (params.presence?.simulated) {
    return {
      canOpenLiveScreen: false,
      isSimulatedPreview: true,
      statusLabel: 'Preview Mode Only (Not Physically Detected)',
      reason: isWin
        ? 'Simulated presence is active for testing layout. Start PlatyPi.exe on Windows with LAN Access enabled before opening the live screen URL.'
        : isLinux
          ? 'Simulated presence is active for testing layout. Start PlatyPi on your Linux machine before opening the live dashboard URL.'
          : 'Simulated presence is active for testing layout. Physically power and link your Pi 5 before opening the live dashboard URL.',
      liveScreenUrl,
    };
  }

  if (params.presence?.online && (params.presence.httpReady || params.mode === 'linked-pi5-ssh')) {
    return {
      canOpenLiveScreen: true,
      isSimulatedPreview: false,
      statusLabel: `${deviceLabel} Touch Screen Ready (${activeHost}:${clampPort(activePort, 3000)})`,
      reason: isWin
        ? 'Windows PC responded on the network. Dual-Display active: your Windows monitor stays live while your phone operates alongside it.'
        : isLinux
          ? 'Linux workstation responded on the network. Dual-Display active: your Linux monitor stays live while your phone operates alongside it.'
          : 'Pi 5 responded on the local network. Dual-Display active: your Pi 5 HDMI/DSI touchscreen stays live alongside your phone.',
      liveScreenUrl,
    };
  }

  if (params.presence?.online && params.presence.sshAvailable) {
    return {
      canOpenLiveScreen: false,
      isSimulatedPreview: false,
      statusLabel: `${deviceLabel} SSH Ready (Dashboard Not Responding Yet)`,
      reason: `SSH is reachable at ${activeHost}, but HTTP port ${clampPort(activePort, 3000)} did not respond yet. Start ${isWin ? 'PlatyPi.exe with LAN Access' : 'the PlatyPi service'} or use the SSH tunnel command.`,
      liveScreenUrl,
    };
  }

  return {
    canOpenLiveScreen: false,
    isSimulatedPreview: false,
    statusLabel: `${deviceLabel} Not Detected`,
    reason: isWin
      ? 'No Windows PC responded yet on Mobile Hotspot (192.168.137.1), Tailscale VPN, or LAN (.local). Keep using this phone standalone until your PC is reachable.'
      : isLinux
        ? 'No Linux host responded yet on kali.local, Tailscale VPN, or Hotspot (10.42.0.1). Keep using this phone standalone until Linux is reachable.'
        : 'No Pi 5 responded yet on USB-C (10.55.0.1), Hotspot (10.42.0.1), or LAN (.local). You can keep using this phone standalone until your Pi 5 is plugged in.',
    liveScreenUrl,
  };
}

/**
 * Generates copyable, safe operator commands for linking an Android phone to a
 * Windows PC running PlatyPi OS on the go (LAN, Mobile Hotspot, or Tailscale VPN).
 */
export function buildWindowsOnTheGoCommands(params: {
  host: string;
  sshUser: string;
  sshPort: number;
  httpPort: number;
}): HeadlessOperatorCommand[] {
  const safeHost = isAllowedPi5LinkHost(params.host)
    ? params.host.trim().toLowerCase()
    : '192.168.137.1';
  const safeUser = sanitizeSshUsername(params.sshUser || 'Administrator');
  const safeSshPort = clampPort(params.sshPort, 22);
  const safeHttpPort = clampPort(params.httpPort, 3000);
  const sshCmd = buildPi5SshCommand(safeHost, safeUser, safeSshPort);
  const sshTunnelCmd = sshCmd.replace(
    /^ssh\s+/,
    `ssh -N -L ${safeHttpPort}:127.0.0.1:${safeHttpPort} `
  );

  return [
    {
      id: 'win-firewall',
      title: 'Windows Firewall: Allow Android Link',
      purpose: `Run in Admin PowerShell on your PC to allow phone connections on Private Wi-Fi (TCP ${safeHttpPort}).`,
      command: buildWindowsPhonePairingFirewallCommand(safeHttpPort),
      category: 'connect',
    },
    {
      id: 'win-show-ips',
      title: 'Show Windows PC Pairing URLs',
      purpose: 'Print your PC’s real Wi-Fi LAN, Mobile Hotspot, and Tailscale VPN links for Android.',
      command: buildWindowsShowIpUrlsCommand(safeHttpPort),
      category: 'status',
    },
    {
      id: 'win-tailscale-status',
      title: 'Tailscale VPN IP (On the Go Anywhere)',
      purpose: 'Get your PC’s encrypted 100.x.y.z IP so your phone works over 4G/5G anywhere.',
      command: 'tailscale ip -4',
      category: 'connect',
    },
    {
      id: 'win-enable-ssh',
      title: 'Enable Windows OpenSSH Server (Optional)',
      purpose: 'Run in Admin PowerShell if you want encrypted SSH tunnels and remote CLI from Termux.',
      command: buildWindowsEnableOpenSshCommand(),
      category: 'connect',
      caution: 'Requires Administrator PowerShell on Windows 10/11.',
    },
    {
      id: 'win-termux-tunnel',
      title: 'Android Termux: Encrypted Tunnel to PC',
      purpose: `Forward your Windows PC PlatyPi UI to http://127.0.0.1:${safeHttpPort}/?touch=1&kiosk=1`,
      command: sshTunnelCmd,
      category: 'connect',
    },
    {
      id: 'win-ssh-shell',
      title: 'Android Termux: Remote PC Shell',
      purpose: 'Open an SSH session to your Windows PC over Wi-Fi, Hotspot, or Tailscale.',
      command: sshCmd,
      category: 'hardware',
    },
  ];
}

/**
 * Generates copyable, safe operator commands for linking an Android phone to a
 * Linux workstation (Kali, Parrot, Ubuntu) while keeping the Linux monitor active.
 */
export function buildLinuxOnTheGoCommands(params: {
  host: string;
  sshUser: string;
  sshPort: number;
  httpPort: number;
}): HeadlessOperatorCommand[] {
  const safeHost = isAllowedPi5LinkHost(params.host)
    ? params.host.trim().toLowerCase()
    : 'kali.local';
  const safeUser = sanitizeSshUsername(params.sshUser || 'kali');
  const safeSshPort = clampPort(params.sshPort, 22);
  const safeHttpPort = clampPort(params.httpPort, 3000);
  const sshCmd = buildPi5SshCommand(safeHost, safeUser, safeSshPort);
  const sshTunnelCmd = sshCmd.replace(
    /^ssh\s+/,
    `ssh -N -L ${safeHttpPort}:127.0.0.1:${safeHttpPort} `
  );

  return [
    {
      id: 'linux-show-ips',
      title: 'Linux: Show Pairing URLs & Status',
      purpose: 'Run on your Linux host to verify all LAN, Hotspot, and Tailscale IPs + live pairing endpoint.',
      command: `hostname -I; curl -s http://127.0.0.1:${safeHttpPort}/api/host-link/info | head -c 260`,
      category: 'status',
    },
    {
      id: 'linux-firewall',
      title: 'Linux UFW: Allow Android Link Port',
      purpose: `Permit LAN phones on TCP ${safeHttpPort} (and OpenSSH 22) without disabling your firewall.`,
      command: `sudo ufw allow ${safeHttpPort}/tcp && sudo ufw allow ${safeSshPort}/tcp`,
      category: 'connect',
    },
    {
      id: 'linux-tailscale',
      title: 'Tailscale VPN IP (On the Go Anywhere)',
      purpose: 'Show your Linux machine 100.x.y.z VPN IP for roaming access over 4G/5G.',
      command: 'tailscale ip -4',
      category: 'connect',
    },
    {
      id: 'linux-termux-tunnel',
      title: 'Android Termux: Encrypted Tunnel to Linux',
      purpose: `Forward your Linux PlatyPi UI to http://127.0.0.1:${safeHttpPort}/?touch=1&kiosk=1`,
      command: sshTunnelCmd,
      category: 'connect',
    },
    {
      id: 'linux-ssh-shell',
      title: 'Android Termux: Remote Linux Shell',
      purpose: 'Open an SSH session to your Kali/Parrot/Ubuntu machine while its desktop display stays live.',
      command: sshCmd,
      category: 'hardware',
    },
  ];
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

