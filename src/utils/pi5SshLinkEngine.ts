/**
 * PlatyPi Android Unified APK — Standalone Wi-Fi + Live Raspberry Pi 5 SSH Link Engine
 *
 * Pure TypeScript module powering the single universal PlatyPi.apk install model:
 *  - Runs 100% standalone on Android using the phone's own Wi-Fi when connectivity is needed.
 *  - Watches for Raspberry Pi 5 PlatyPi OS coming online with an active SSH link (port 22)
 *    across Wi-Fi Hotspot (10.42.0.1), USB-C Ethernet Gadget (10.55.0.1), LAN mDNS (platypi.local),
 *    or a user-specified private LAN host.
 *  - Triggers an optional non-blocking pop-up offering to link to PlatyPi OS via SSH + HTTP bridge,
 *    or stay standalone on the phone's Wi-Fi.
 */

export type PhoneLinkMode = 'standalone-wifi' | 'linked-pi5-ssh';

export type HostLinkTargetKind = 'pi5' | 'windows' | 'linux' | 'galaxy-watch';

export type Pi5TransportKind =
  | 'pi5-hotspot'
  | 'pi5-usbgadget'
  | 'pi5-lan-mdns'
  | 'win-hotspot'
  | 'win-lan-mdns'
  | 'win-tailscale'
  | 'linux-lan-mdns'
  | 'linux-tailscale'
  | 'linux-usbc'
  | 'watch-wifi'
  | 'watch-adb'
  | 'custom';

export interface Pi5SshLinkConfig {
  targetKind?: HostLinkTargetKind;
  host: string;
  sshPort: number;
  httpPort: number;
  sshUser: string;
  autoWatchPi5: boolean;
  preferredTransport: Pi5TransportKind;
}

export interface Pi5OnlinePresence {
  targetKind?: HostLinkTargetKind;
  online: boolean;
  sshAvailable: boolean;
  httpReady: boolean;
  host: string;
  sshPort: number;
  httpPort: number;
  sshUser: string;
  transport: Pi5TransportKind;
  sshCommand: string;
  webUrl: string;
  latencyMs: number | null;
  checkedAt: string;
  simulated?: boolean;
  offline?: boolean;
  statusNote?: string;
  detectedHostname?: string;
  detectedPlatform?: string;
  displayMode?: 'dual-active';
  companionCount?: number;
}

export interface Pi5ProbeCandidate {
  host: string;
  transport: Pi5TransportKind;
  label: string;
}

export const PLATYPI_PI5_LINK_STORAGE_KEY = 'platypi_android_pi5_ssh_link_v1';

export const DEFAULT_PI5_SSH_LINK_CONFIG: Pi5SshLinkConfig = {
  targetKind: 'pi5',
  host: '10.42.0.1',
  sshPort: 22,
  httpPort: 3000,
  sshUser: 'platypi',
  autoWatchPi5: true,
  preferredTransport: 'pi5-hotspot',
};

export const DEFAULT_WINDOWS_LINK_HOST = '192.168.137.1';
export const DEFAULT_LINUX_LINK_HOST = 'kali.local';
export const DEFAULT_WATCH_LINK_HOST = '192.168.1.50';

export function resolveHostLinkTargetKind(raw: unknown): HostLinkTargetKind {
  if (raw === 'windows') return 'windows';
  if (raw === 'linux') return 'linux';
  if (raw === 'galaxy-watch') return 'galaxy-watch';
  return 'pi5';
}

export const DEFAULT_PI5_PROBE_CANDIDATES: Pi5ProbeCandidate[] = [
  { host: '10.42.0.1', transport: 'pi5-hotspot', label: 'Pi 5 Wi-Fi Hotspot (PlatyPi-5G)' },
  { host: '10.55.0.1', transport: 'pi5-usbgadget', label: 'Pi 5 USB-C Ethernet Gadget' },
  { host: 'platypi.local', transport: 'pi5-lan-mdns', label: 'Pi 5 Local LAN (mDNS)' },
];

export const DEFAULT_WINDOWS_PROBE_CANDIDATES: Pi5ProbeCandidate[] = [
  { host: '192.168.137.1', transport: 'win-hotspot', label: 'Windows Mobile Hotspot' },
  { host: '100.64.0.1', transport: 'win-tailscale', label: 'Tailscale / Mesh VPN (On the Go)' },
  { host: 'desktop.local', transport: 'win-lan-mdns', label: 'Windows PC LAN (mDNS)' },
];

export const DEFAULT_LINUX_PROBE_CANDIDATES: Pi5ProbeCandidate[] = [
  { host: 'kali.local', transport: 'linux-lan-mdns', label: 'Linux / Kali LAN (mDNS)' },
  { host: '100.64.0.1', transport: 'linux-tailscale', label: 'Tailscale / Mesh VPN (Linux)' },
  { host: '10.42.0.1', transport: 'linux-usbc', label: 'Linux Wi-Fi Hotspot / USB Bridge' },
];

export const DEFAULT_WATCH_PROBE_CANDIDATES: Pi5ProbeCandidate[] = [
  { host: '192.168.1.50', transport: 'watch-wifi', label: 'Galaxy Watch Wi-Fi LAN (:3000)' },
  { host: 'wearos.local', transport: 'watch-wifi', label: 'Galaxy Watch mDNS (wearos.local:3000)' },
  { host: '127.0.0.1', transport: 'watch-adb', label: 'ADB Forward Tunnel (localhost:3000)' },
];

/**
 * Checks whether an IPv4 string falls inside RFC 6598 CGNAT (100.64.0.0/10),
 * which is the standard private address space used by Tailscale and mesh VPNs.
 */
export function isTailscaleCgnatIpv4(rawHost: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(rawHost.trim());
  if (!match) return false;
  const octets = match.slice(1).map((v) => Number(v));
  if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127;
}

/**
 * Strict host allowlist for Pi 5, Windows PC, and Linux reachability checks:
 * permits only RFC1918 private LAN IPs, RFC 6598 Tailscale/VPN CGNAT IPs (100.64.0.0/10),
 * link-local, loopback, `.local` mDNS hostnames, and `.ts.net` Tailscale MagicDNS hostnames
 * to prevent arbitrary public SSRF from the probe endpoint.
 */
export function isAllowedPi5LinkHost(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase();
  if (!host || host.length > 120) return false;
  if (/[\s/@:?#\\]/.test(host)) return false;

  if (host === 'localhost' || host === '127.0.0.1') return true;

  // mDNS .local hostnames (e.g. platypi.local, desktop.local, kali.local)
  if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.local$/.test(host)) {
    return true;
  }

  // Tailscale MagicDNS hostnames (e.g. my-pc.tailnet-abc.ts.net)
  if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.ts\.net$/.test(host)) {
    return true;
  }

  // IPv4 RFC1918 private + link-local + RFC 6598 Tailscale/CGNAT ranges
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((v) => Number(v));
    if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
    const [a, b] = octets;
    if (a === 10) return true; // 10.0.0.0/8 (includes 10.42.0.1 & 10.55.0.1)
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 (includes Windows Hotspot 192.168.137.1)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 Tailscale / WireGuard CGNAT
    return false;
  }

  return false;
}

export function sanitizeSshUsername(rawUser: string): string {
  const cleaned = rawUser.trim().replace(/[^a-zA-Z0-9._-]/g, '');
  return cleaned.length > 0 ? cleaned.slice(0, 32) : 'platypi';
}

export function clampPort(rawPort: unknown, fallback: number): number {
  const parsed = typeof rawPort === 'number' ? rawPort : Number(rawPort);
  if (!Number.isFinite(parsed)) return fallback;
  const rounded = Math.round(parsed);
  if (rounded < 1 || rounded > 65535) return fallback;
  return rounded;
}

export function inferPi5Transport(
  host: string,
  targetKind: HostLinkTargetKind = 'pi5'
): Pi5TransportKind {
  const normalized = host.trim().toLowerCase();
  if (targetKind === 'galaxy-watch') {
    if (normalized === '127.0.0.1' || normalized === 'localhost') return 'watch-adb';
    return 'watch-wifi';
  }
  if (targetKind === 'windows') {
    if (normalized === '192.168.137.1') return 'win-hotspot';
    if (isTailscaleCgnatIpv4(normalized) || normalized.endsWith('.ts.net')) return 'win-tailscale';
    if (normalized.endsWith('.local')) return 'win-lan-mdns';
    return 'custom';
  }
  if (targetKind === 'linux') {
    if (normalized === '10.42.0.1' || normalized === '10.55.0.1') return 'linux-usbc';
    if (isTailscaleCgnatIpv4(normalized) || normalized.endsWith('.ts.net')) return 'linux-tailscale';
    if (normalized.endsWith('.local')) return 'linux-lan-mdns';
    return 'custom';
  }
  if (normalized === '10.42.0.1') return 'pi5-hotspot';
  if (normalized === '10.55.0.1') return 'pi5-usbgadget';
  if (isTailscaleCgnatIpv4(normalized) || normalized.endsWith('.ts.net')) return 'win-tailscale';
  if (normalized.endsWith('.local')) return 'pi5-lan-mdns';
  return 'custom';
}

export function formatTransportLabel(transport: Pi5TransportKind): string {
  switch (transport) {
    case 'pi5-hotspot':
      return 'Pi 5 Wi-Fi Hotspot';
    case 'pi5-usbgadget':
      return 'Pi 5 USB-C Gadget';
    case 'pi5-lan-mdns':
      return 'Local Wi-Fi / LAN (mDNS)';
    case 'win-hotspot':
      return 'Windows Mobile Hotspot';
    case 'win-lan-mdns':
      return 'Windows PC Wi-Fi / LAN (mDNS)';
    case 'win-tailscale':
      return 'Tailscale / Mesh VPN (On the Go)';
    case 'linux-lan-mdns':
      return 'Linux / Kali Wi-Fi / LAN (mDNS)';
    case 'linux-tailscale':
      return 'Tailscale / Mesh VPN (Linux)';
    case 'linux-usbc':
      return 'Linux Hotspot / USB-C Bridge';
    case 'watch-wifi':
      return 'Galaxy Watch Wi-Fi Host (:3000)';
    case 'watch-adb':
      return 'Galaxy Watch ADB Forward (:3000)';
    default:
      return 'Custom Private / LAN Host';
  }
}

export function formatHostTargetLabel(targetKind: HostLinkTargetKind = 'pi5'): string {
  if (targetKind === 'windows') return 'Windows PC';
  if (targetKind === 'linux') return 'Linux Host';
  if (targetKind === 'galaxy-watch') return 'Samsung Galaxy Watch (:3000)';
  return 'Raspberry Pi 5';
}

export function buildPi5SshCommand(host: string, sshUser = 'platypi', sshPort = 22): string {
  const safeHost = isAllowedPi5LinkHost(host) ? host.trim().toLowerCase() : '10.42.0.1';
  const safeUser = sanitizeSshUsername(sshUser);
  const safePort = clampPort(sshPort, 22);
  return safePort === 22
    ? `ssh ${safeUser}@${safeHost}`
    : `ssh -p ${safePort} ${safeUser}@${safeHost}`;
}

export function buildPi5WebUrl(host: string, httpPort = 3000): string {
  const safeHost = isAllowedPi5LinkHost(host) ? host.trim().toLowerCase() : '10.42.0.1';
  const safePort = clampPort(httpPort, 3000);
  return `http://${safeHost}:${safePort}`;
}

export function buildOrderedProbeCandidates(config: Pi5SshLinkConfig): Pi5ProbeCandidate[] {
  const targetKind = resolveHostLinkTargetKind(config.targetKind);
  const defaults =
    targetKind === 'windows'
      ? DEFAULT_WINDOWS_PROBE_CANDIDATES
      : targetKind === 'linux'
        ? DEFAULT_LINUX_PROBE_CANDIDATES
        : targetKind === 'galaxy-watch'
          ? DEFAULT_WATCH_PROBE_CANDIDATES
          : DEFAULT_PI5_PROBE_CANDIDATES;
  const seen = new Set<string>();
  const list: Pi5ProbeCandidate[] = [];

  if (isAllowedPi5LinkHost(config.host)) {
    const h = config.host.trim().toLowerCase();
    seen.add(h);
    const transport = inferPi5Transport(h, targetKind);
    list.push({
      host: h,
      transport,
      label: formatTransportLabel(transport),
    });
  }

  for (const candidate of defaults) {
    if (!seen.has(candidate.host)) {
      seen.add(candidate.host);
      list.push(candidate);
    }
  }

  return list;
}

export function normalizePi5SshLinkConfig(raw: unknown): Pi5SshLinkConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PI5_SSH_LINK_CONFIG };
  }
  const obj = raw as Record<string, unknown>;
  const targetKind = resolveHostLinkTargetKind(obj.targetKind);
  const fallbackHost =
    targetKind === 'windows'
      ? DEFAULT_WINDOWS_LINK_HOST
      : targetKind === 'linux'
        ? DEFAULT_LINUX_LINK_HOST
        : targetKind === 'galaxy-watch'
          ? DEFAULT_WATCH_LINK_HOST
          : DEFAULT_PI5_SSH_LINK_CONFIG.host;
  const rawHost = typeof obj.host === 'string' ? obj.host.trim().toLowerCase() : '';
  const host = isAllowedPi5LinkHost(rawHost) ? rawHost : fallbackHost;
  const sshPort = clampPort(obj.sshPort, DEFAULT_PI5_SSH_LINK_CONFIG.sshPort);
  const httpPort = clampPort(obj.httpPort, DEFAULT_PI5_SSH_LINK_CONFIG.httpPort);
  const defaultUser =
    targetKind === 'windows'
      ? 'Administrator'
      : targetKind === 'linux'
        ? 'kali'
        : targetKind === 'galaxy-watch'
          ? 'watch'
          : DEFAULT_PI5_SSH_LINK_CONFIG.sshUser;
  const sshUser =
    typeof obj.sshUser === 'string'
      ? sanitizeSshUsername(obj.sshUser)
      : defaultUser;
  const autoWatchPi5 =
    typeof obj.autoWatchPi5 === 'boolean'
      ? obj.autoWatchPi5
      : DEFAULT_PI5_SSH_LINK_CONFIG.autoWatchPi5;
  const preferredTransport = inferPi5Transport(host, targetKind);

  return {
    targetKind,
    host,
    sshPort,
    httpPort,
    sshUser,
    autoWatchPi5,
    preferredTransport,
  };
}

/**
 * Determines whether the non-blocking "Link to PlatyPi OS" pop-up should automatically open.
 *  - For Pi 5: requires online + SSH port 22 confirmed available.
 *  - For Windows PC, Linux host, & Galaxy Watch: triggers when online + EITHER HTTP dashboard (:3000) OR SSH/ADB is ready.
 */
export function shouldShowPi5LinkPopup(params: {
  mode: PhoneLinkMode;
  presence: Pi5OnlinePresence | null;
  dismissedForHost: string | null;
  autoWatchPi5: boolean;
  targetKind?: HostLinkTargetKind;
}): boolean {
  if (params.mode !== 'standalone-wifi') return false;
  if (!params.autoWatchPi5) return false;
  if (!params.presence) return false;
  if (!params.presence.online) return false;
  const target = resolveHostLinkTargetKind(params.targetKind ?? params.presence.targetKind);
  const serviceReady =
    target === 'windows' || target === 'linux' || target === 'galaxy-watch'
      ? params.presence.httpReady || params.presence.sshAvailable
      : params.presence.sshAvailable;
  if (!serviceReady) return false;
  if (params.dismissedForHost && params.dismissedForHost === params.presence.host) return false;
  return true;
}

/**
 * Builds a realistic online presence snapshot for live preview/testing
 * before a physical Pi 5, Windows PC, Linux host, or Galaxy Watch is powered on in range.
 */
export function buildSimulatedPi5OnlinePresence(
  config: Pi5SshLinkConfig = DEFAULT_PI5_SSH_LINK_CONFIG
): Pi5OnlinePresence {
  const targetKind = resolveHostLinkTargetKind(config.targetKind);
  const fallbackHost =
    targetKind === 'windows'
      ? DEFAULT_WINDOWS_LINK_HOST
      : targetKind === 'linux'
        ? DEFAULT_LINUX_LINK_HOST
        : targetKind === 'galaxy-watch'
          ? DEFAULT_WATCH_LINK_HOST
          : '10.42.0.1';
  const host = isAllowedPi5LinkHost(config.host) ? config.host.trim().toLowerCase() : fallbackHost;
  const sshUser = sanitizeSshUsername(config.sshUser);
  const sshPort = clampPort(config.sshPort, 22);
  const httpPort = clampPort(config.httpPort, 3000);
  const transport = inferPi5Transport(host, targetKind);
  return {
    targetKind,
    online: true,
    sshAvailable: targetKind !== 'galaxy-watch',
    httpReady: true,
    host,
    sshPort,
    httpPort,
    sshUser,
    transport,
    sshCommand:
      targetKind === 'galaxy-watch'
        ? `adb connect ${host}:5555 && adb forward tcp:${httpPort} tcp:${httpPort}`
        : buildPi5SshCommand(host, sshUser, sshPort),
    webUrl: buildPi5WebUrl(host, httpPort),
    latencyMs: targetKind === 'windows' ? 18 : targetKind === 'linux' ? 16 : targetKind === 'galaxy-watch' ? 12 : 14,
    checkedAt: new Date().toISOString(),
    simulated: true,
    displayMode: 'dual-active',
  };
}

export interface Pi5ConnectionStatusSummary {
  state: 'probing' | 'linked' | 'ready' | 'offline-apk' | 'not-found';
  headline: string;
  detail: string;
  badgeLabel: string;
}

/**
 * Produces honest, consistent status messaging for the header pill, mobile drawer,
 * and Host Link modal without inventing false connectivity messages.
 */
export function buildPi5ConnectionStatusSummary(params: {
  mode: PhoneLinkMode;
  presence: Pi5OnlinePresence | null;
  isProbing: boolean;
  sshPort: number;
  targetKind?: HostLinkTargetKind;
}): Pi5ConnectionStatusSummary {
  const target = resolveHostLinkTargetKind(params.targetKind ?? params.presence?.targetKind);
  const isWin = target === 'windows';
  const isLinux = target === 'linux';
  const isWatch = target === 'galaxy-watch';
  const deviceLabel = isWin ? 'Windows PC' : isLinux ? 'Linux Host' : isWatch ? 'Galaxy Watch' : 'Pi 5';
  const badgePrefix = isWin ? 'PC' : isLinux ? 'Linux' : isWatch ? 'Watch' : 'Pi 5';

  if (params.isProbing) {
    return {
      state: 'probing',
      headline: isWin
        ? 'Scanning for Windows PC PlatyPi OS...'
        : isLinux
          ? 'Scanning for Linux Host PlatyPi OS...'
          : isWatch
            ? 'Scanning for Galaxy Watch Port 3000 Host...'
            : `Scanning for Pi 5 + SSH port ${params.sshPort}...`,
      detail: isWin
        ? 'Checking configured host, Windows Hotspot (192.168.137.1), Tailscale VPN, and .local mDNS hosts.'
        : isLinux
          ? 'Checking configured host, Kali/Linux LAN (kali.local), Tailscale VPN, and local Hotspot/USB interfaces.'
          : isWatch
            ? 'Checking configured Watch Wi-Fi LAN IP and localhost ADB-forwarded port 3000.'
            : 'Checking configured local LAN, Pi 5 Hotspot (10.42.0.1), USB-C Gadget, and .local mDNS hosts.',
      badgeLabel: 'Scanning...',
    };
  }
  if (params.mode === 'linked-pi5-ssh') {
    const host = params.presence?.host || deviceLabel;
    return {
      state: 'linked',
      headline: `Linked · ${host}`,
      detail:
        params.presence?.statusNote ||
        (isWin
          ? `Dual-display bridge active to Windows PlatyPi OS (${host}) — PC monitor stays live.`
          : isLinux
            ? `Dual-display bridge active to Linux PlatyPi OS (${host}) — Linux monitor stays live.`
            : isWatch
              ? `Connected to Galaxy Watch Port 3000 Host (${host}) — watch dial stays live with full Phone capabilities.`
              : `Dual-display SSH bridge active on TCP port ${params.sshPort} — Pi 5 touchscreen stays live.`),
      badgeLabel: `${badgePrefix} Linked`,
    };
  }
  if (
    params.presence?.online &&
    (isWin || isLinux || isWatch
      ? params.presence.httpReady || params.presence.sshAvailable
      : params.presence.sshAvailable)
  ) {
    const latency = params.presence.latencyMs ? ` (${params.presence.latencyMs}ms)` : '';
    const previewSuffix = params.presence.simulated ? ' (Preview)' : '';
    const readyPart =
      isWatch
        ? `Watch HTTP :${params.presence.httpPort} Ready${latency}`
        : isWin || isLinux
          ? params.presence.httpReady
            ? params.presence.sshAvailable
              ? `${isLinux ? 'Linux' : 'PlatyPi'} Web + SSH Ready${latency}`
              : `${isLinux ? 'Linux' : 'PlatyPi'} Web Ready${latency}`
            : `OpenSSH Port ${params.sshPort} Ready${latency}`
          : `SSH Port ${params.sshPort} Ready${latency}`;
    return {
      state: 'ready',
      headline: `Online · ${readyPart}`,
      detail: `${formatTransportLabel(params.presence.transport)} · ${params.presence.host}${previewSuffix}`,
      badgeLabel: params.presence.simulated ? `${badgePrefix} Preview` : `${badgePrefix} Ready`,
    };
  }
  if (params.presence?.offline) {
    return {
      state: 'offline-apk',
      headline: `${deviceLabel} Not Detected (Offline APK Mode)`,
      detail:
        params.presence.statusNote ||
        (isWin
          ? 'Standalone APK cannot run raw LAN probes directly. Set your Windows PC URL (LAN/Hotspot/Tailscale) below or use Termux tunnel.'
          : isLinux
            ? 'No Linux host responded on LAN/Hotspot/Tailscale yet. Enter your Kali/Ubuntu IPv4 below or scan when on the same Wi-Fi.'
            : isWatch
              ? 'Open PlatyPi-GalaxyWatch on your watch so its Port 3000 HTTP host is listening on Wi-Fi, then enter the Watch IP below.'
              : 'Standalone APK cannot open raw TCP port 22 probes directly. Connect over Termux or the local PlatyPi host bridge.'),
      badgeLabel: 'Standalone',
    };
  }
  return {
    state: 'not-found',
    headline: `${deviceLabel} Not Detected (Watching in Background)`,
    detail:
      params.presence?.statusNote ||
      (isWin
        ? 'No Windows PC responded on Hotspot (192.168.137.1), Tailscale VPN, or .local mDNS yet. Staying in standalone phone mode.'
        : isLinux
          ? 'No Linux host responded on kali.local, Tailscale VPN, or Hotspot yet. Staying in standalone phone mode.'
          : isWatch
            ? 'No Galaxy Watch Port 3000 HTTP host responded yet. Connect watch and phone to the same Wi-Fi and open the Watch APK.'
            : 'No Pi 5 responded on local hotspot, USB-C gadget, or .local mDNS yet. Staying in standalone phone mode.'),
    badgeLabel: `${badgePrefix} Link`,
  };
}


