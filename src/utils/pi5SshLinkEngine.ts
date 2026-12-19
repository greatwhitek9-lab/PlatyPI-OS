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

export type Pi5TransportKind = 'pi5-hotspot' | 'pi5-usbgadget' | 'pi5-lan-mdns' | 'custom';

export interface Pi5SshLinkConfig {
  host: string;
  sshPort: number;
  httpPort: number;
  sshUser: string;
  autoWatchPi5: boolean;
  preferredTransport: Pi5TransportKind;
}

export interface Pi5OnlinePresence {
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
}

export interface Pi5ProbeCandidate {
  host: string;
  transport: Pi5TransportKind;
  label: string;
}

export const PLATYPI_PI5_LINK_STORAGE_KEY = 'platypi_android_pi5_ssh_link_v1';

export const DEFAULT_PI5_SSH_LINK_CONFIG: Pi5SshLinkConfig = {
  host: '10.42.0.1',
  sshPort: 22,
  httpPort: 3000,
  sshUser: 'platypi',
  autoWatchPi5: true,
  preferredTransport: 'pi5-hotspot',
};

export const DEFAULT_PI5_PROBE_CANDIDATES: Pi5ProbeCandidate[] = [
  { host: '10.42.0.1', transport: 'pi5-hotspot', label: 'Pi 5 Wi-Fi Hotspot (PlatyPi-5G)' },
  { host: '10.55.0.1', transport: 'pi5-usbgadget', label: 'Pi 5 USB-C Ethernet Gadget' },
  { host: 'platypi.local', transport: 'pi5-lan-mdns', label: 'Pi 5 Local LAN (mDNS)' },
];

/**
 * Strict host allowlist for Pi 5 SSH/HTTP reachability checks:
 * permits only RFC1918 private LAN IPs, link-local, loopback, and `.local` mDNS hostnames
 * to prevent arbitrary public SSRF from the probe endpoint.
 */
export function isAllowedPi5LinkHost(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase();
  if (!host || host.length > 120) return false;
  if (/[\s/@:?#\\]/.test(host)) return false;

  if (host === 'localhost' || host === '127.0.0.1') return true;

  // mDNS .local hostnames (e.g. platypi.local, pi5-field.local)
  if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.local$/.test(host)) {
    return true;
  }

  // IPv4 RFC1918 private + link-local ranges
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((v) => Number(v));
    if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
    const [a, b] = octets;
    if (a === 10) return true; // 10.0.0.0/8 (includes 10.42.0.1 & 10.55.0.1)
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local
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

export function inferPi5Transport(host: string): Pi5TransportKind {
  const normalized = host.trim().toLowerCase();
  if (normalized === '10.42.0.1') return 'pi5-hotspot';
  if (normalized === '10.55.0.1') return 'pi5-usbgadget';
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
    default:
      return 'Custom Local LAN';
  }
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
  const seen = new Set<string>();
  const list: Pi5ProbeCandidate[] = [];

  if (isAllowedPi5LinkHost(config.host)) {
    const h = config.host.trim().toLowerCase();
    seen.add(h);
    const transport = inferPi5Transport(h);
    list.push({
      host: h,
      transport,
      label: formatTransportLabel(transport),
    });
  }

  for (const candidate of DEFAULT_PI5_PROBE_CANDIDATES) {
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
  const rawHost = typeof obj.host === 'string' ? obj.host.trim().toLowerCase() : '';
  const host = isAllowedPi5LinkHost(rawHost) ? rawHost : DEFAULT_PI5_SSH_LINK_CONFIG.host;
  const sshPort = clampPort(obj.sshPort, DEFAULT_PI5_SSH_LINK_CONFIG.sshPort);
  const httpPort = clampPort(obj.httpPort, DEFAULT_PI5_SSH_LINK_CONFIG.httpPort);
  const sshUser =
    typeof obj.sshUser === 'string'
      ? sanitizeSshUsername(obj.sshUser)
      : DEFAULT_PI5_SSH_LINK_CONFIG.sshUser;
  const autoWatchPi5 =
    typeof obj.autoWatchPi5 === 'boolean'
      ? obj.autoWatchPi5
      : DEFAULT_PI5_SSH_LINK_CONFIG.autoWatchPi5;
  const preferredTransport = inferPi5Transport(host);

  return {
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
 * Only triggers when:
 *  - The phone/app is currently in standalone Wi-Fi mode (not already linked)
 *  - Auto-watch is enabled
 *  - Pi 5 is detected online AND its SSH link (port 22) is confirmed available
 *  - The operator has not already dismissed the popup for this host in the current session
 */
export function shouldShowPi5LinkPopup(params: {
  mode: PhoneLinkMode;
  presence: Pi5OnlinePresence | null;
  dismissedForHost: string | null;
  autoWatchPi5: boolean;
}): boolean {
  if (params.mode !== 'standalone-wifi') return false;
  if (!params.autoWatchPi5) return false;
  if (!params.presence) return false;
  if (!params.presence.online || !params.presence.sshAvailable) return false;
  if (params.dismissedForHost && params.dismissedForHost === params.presence.host) return false;
  return true;
}

/**
 * Builds a realistic online + SSH-ready presence snapshot for live preview/testing
 * before a physical Pi 5 is powered on in range.
 */
export function buildSimulatedPi5OnlinePresence(
  config: Pi5SshLinkConfig = DEFAULT_PI5_SSH_LINK_CONFIG
): Pi5OnlinePresence {
  const host = isAllowedPi5LinkHost(config.host) ? config.host.trim().toLowerCase() : '10.42.0.1';
  const sshUser = sanitizeSshUsername(config.sshUser);
  const sshPort = clampPort(config.sshPort, 22);
  const httpPort = clampPort(config.httpPort, 3000);
  const transport = inferPi5Transport(host);
  return {
    online: true,
    sshAvailable: true,
    httpReady: true,
    host,
    sshPort,
    httpPort,
    sshUser,
    transport,
    sshCommand: buildPi5SshCommand(host, sshUser, sshPort),
    webUrl: buildPi5WebUrl(host, httpPort),
    latencyMs: 14,
    checkedAt: new Date().toISOString(),
    simulated: true,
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
 * and Pi 5 SSH Link modal without inventing false connectivity messages.
 */
export function buildPi5ConnectionStatusSummary(params: {
  mode: PhoneLinkMode;
  presence: Pi5OnlinePresence | null;
  isProbing: boolean;
  sshPort: number;
}): Pi5ConnectionStatusSummary {
  if (params.isProbing) {
    return {
      state: 'probing',
      headline: `Scanning for Pi 5 + SSH port ${params.sshPort}...`,
      detail: 'Checking configured local LAN, Pi 5 Hotspot (10.42.0.1), USB-C Gadget, and .local mDNS hosts.',
      badgeLabel: 'Scanning...',
    };
  }
  if (params.mode === 'linked-pi5-ssh') {
    const host = params.presence?.host || 'Pi 5';
    return {
      state: 'linked',
      headline: `Linked · ${host}`,
      detail: params.presence?.statusNote || `SSH bridge active on TCP port ${params.sshPort}.`,
      badgeLabel: 'Pi 5 Linked',
    };
  }
  if (params.presence?.online && params.presence?.sshAvailable) {
    const latency = params.presence.latencyMs ? ` (${params.presence.latencyMs}ms)` : '';
    const previewSuffix = params.presence.simulated ? ' (Preview)' : '';
    return {
      state: 'ready',
      headline: `Online · SSH Port ${params.sshPort} Ready${latency}`,
      detail: `${formatTransportLabel(params.presence.transport)} · ${params.presence.host}${previewSuffix}`,
      badgeLabel: params.presence.simulated ? 'Pi 5 Preview' : 'Pi 5 Ready',
    };
  }
  if (params.presence?.offline) {
    return {
      state: 'offline-apk',
      headline: 'Pi 5 Not Detected (Offline APK Mode)',
      detail:
        params.presence.statusNote ||
        'Standalone APK cannot open raw TCP port 22 probes directly. Connect over Termux or the local PlatyPi host bridge.',
      badgeLabel: 'Standalone',
    };
  }
  return {
    state: 'not-found',
    headline: 'Pi 5 Not Detected (Watching in Background)',
    detail:
      params.presence?.statusNote ||
      'No Pi 5 responded on local hotspot, USB-C gadget, or .local mDNS yet. Staying in standalone phone mode.',
    badgeLabel: 'Pi 5 Link',
  };
}

