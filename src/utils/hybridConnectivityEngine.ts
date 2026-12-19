/**
 * Hybrid Online/Offline Connectivity Engine for PlatyPiOS & Android APK
 *
 * Keeps PlatyPi 100% usable offline (Airplane Mode / local APK WebView) AND
 * seamlessly promotes it to an online app whenever the phone has cell or Wi-Fi
 * and a reachable PlatyPi server origin (linked Raspberry Pi 5, local LAN host,
 * or hosted cloud URL).
 */

export const PLATYPI_ONLINE_SERVER_STORAGE_KEY = 'platypi_online_server_origin_v1';

export type HybridConnectivityMode = 'online-web' | 'online-linked-pi5' | 'online-remote' | 'offline-local';

export interface HybridConnectivityResolution {
  mode: HybridConnectivityMode;
  apiBaseUrl: string | null;
  label: string;
  isOnline: boolean;
}

/**
 * Validates and normalizes an http:// or https:// server origin (no paths, query,
 * credentials, javascript:, or file: schemes). Returns '' when empty or invalid.
 */
export function normalizeOnlineServerOrigin(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (parsed.username || parsed.password) return '';
    return parsed.origin.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

/**
 * Resolves whether API calls & downloads should hit a live server origin
 * (when the phone has cell or Wi-Fi) or run on the embedded local offline runtime.
 */
export function resolveHybridConnectivity(input: {
  isFileProtocol: boolean;
  navigatorOnline: boolean;
  linkedPi5Origin?: string;
  configuredOnlineOrigin?: string;
  bakedDefaultOrigin?: string;
}): HybridConnectivityResolution {
  const linked = normalizeOnlineServerOrigin(input.linkedPi5Origin ?? '');
  const configured = normalizeOnlineServerOrigin(input.configuredOnlineOrigin ?? '');
  const baked = normalizeOnlineServerOrigin(input.bakedDefaultOrigin ?? '');

  if (!input.isFileProtocol) {
    if (!input.navigatorOnline) {
      return {
        mode: 'offline-local',
        apiBaseUrl: null,
        label: 'Offline Mode — Local Cache & Downloads Active',
        isOnline: false,
      };
    }
    return {
      mode: 'online-web',
      apiBaseUrl: '',
      label: 'Online — Cell / Wi-Fi Connected',
      isOnline: true,
    };
  }

  // Android offline APK (file:// WebView)
  if (!input.navigatorOnline) {
    return {
      mode: 'offline-local',
      apiBaseUrl: null,
      label: 'Offline APK — Local Runtime & Downloads Active',
      isOnline: false,
    };
  }

  if (linked) {
    return {
      mode: 'online-linked-pi5',
      apiBaseUrl: linked,
      label: `Online — Linked to Pi 5 (${linked})`,
      isOnline: true,
    };
  }

  if (configured) {
    return {
      mode: 'online-remote',
      apiBaseUrl: configured,
      label: `Online — Connected (${configured})`,
      isOnline: true,
    };
  }

  if (baked) {
    return {
      mode: 'online-remote',
      apiBaseUrl: baked,
      label: `Online — Cloud Connected (${baked})`,
      isOnline: true,
    };
  }

  return {
    mode: 'offline-local',
    apiBaseUrl: null,
    label: 'Cell / Wi-Fi Ready — Set Server URL or Link Pi 5 for Live Cloud Sync',
    isOnline: true,
  };
}

export function buildHybridApiUrl(endpoint: string, apiBaseUrl: string | null): string {
  const safePath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  if (!apiBaseUrl) return safePath;
  const normalizedBase = normalizeOnlineServerOrigin(apiBaseUrl);
  return normalizedBase ? `${normalizedBase}${safePath}` : safePath;
}

export function classifyDownloadEndpoint(
  endpoint: string
): 'zip-archive' | 'shell-script' | 'apk-info' | 'text-bundle' {
  const lower = endpoint.toLowerCase();
  if (lower.includes('/api/android-apk')) return 'apk-info';
  if (
    lower.includes('/api/portable-bundle') ||
    lower.includes('/api/rpi-sd-kit') ||
    lower.includes('/api/pi5-os/bootfs-bundle')
  ) {
    return 'zip-archive';
  }
  if (
    lower.includes('/api/portable-launcher') ||
    lower.includes('/api/router/download') ||
    lower.includes('/api/installer/') ||
    lower.includes('/one-shot-install') ||
    lower.includes('/imager.sh') ||
    lower.includes('/standalone-baker')
  ) {
    return 'shell-script';
  }
  return 'text-bundle';
}

export function loadStoredOnlineServerOrigin(): string {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeOnlineServerOrigin(
      window.localStorage.getItem(PLATYPI_ONLINE_SERVER_STORAGE_KEY) || ''
    );
  } catch {
    return '';
  }
}

export function saveStoredOnlineServerOrigin(rawOrigin: string): string {
  const normalized = normalizeOnlineServerOrigin(rawOrigin);
  if (typeof window !== 'undefined') {
    try {
      if (normalized) {
        window.localStorage.setItem(PLATYPI_ONLINE_SERVER_STORAGE_KEY, normalized);
      } else {
        window.localStorage.removeItem(PLATYPI_ONLINE_SERVER_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }
  return normalized;
}
