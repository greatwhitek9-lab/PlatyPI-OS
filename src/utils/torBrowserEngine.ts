// Pure TypeScript PlatyPiOS Tor Browser (WWW & .onion) URL Validation, Directory & Security Engine
// Zero Node-only imports so browser UI and server proxy share identical parsing & safety rules.

export type TorBrowseMode = 'www' | 'onion';
export type TorSecurityLevel = 'standard' | 'safer' | 'safest';

export interface TorDirectoryBookmark {
  id: string;
  title: string;
  category: 'search' | 'privacy' | 'osint' | 'news' | 'linux';
  wwwUrl: string;
  onionUrl: string;
  description: string;
}

export interface TorSecurityLevelSpec {
  id: TorSecurityLevel;
  label: string;
  summary: string;
  blocksScripts: boolean;
  blocksRemoteMedia: boolean;
  stripsTrackingParams: boolean;
}

export const TOR_SECURITY_LEVELS: TorSecurityLevelSpec[] = [
  {
    id: 'standard',
    label: 'Standard',
    summary: 'Sanitized reader view with link navigation, Onion-Location detection, and tracker stripping.',
    blocksScripts: true,
    blocksRemoteMedia: true,
    stripsTrackingParams: true,
  },
  {
    id: 'safer',
    label: 'Safer',
    summary: 'Disables non-HTTPS WWW downgrades, strips referrers and tracking parameters, text-first rendering.',
    blocksScripts: true,
    blocksRemoteMedia: true,
    stripsTrackingParams: true,
  },
  {
    id: 'safest',
    label: 'Safest',
    summary: 'Strict HTTPS-Only (for WWW) and Onion-v3 strict mode; pure zero-script text and header inspection.',
    blocksScripts: true,
    blocksRemoteMedia: true,
    stripsTrackingParams: true,
  },
];

// Curated legitimate public-interest websites with official WWW and Tor v3 .onion mirrors
export const TOR_VERIFIED_BOOKMARKS: TorDirectoryBookmark[] = [
  {
    id: 'duckduckgo',
    title: 'DuckDuckGo',
    category: 'search',
    wwwUrl: 'https://html.duckduckgo.com/html/',
    onionUrl: 'https://duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion/',
    description: 'Privacy-first search engine with an official Tor v3 hidden service.',
  },
  {
    id: 'torproject',
    title: 'The Tor Project',
    category: 'privacy',
    wwwUrl: 'https://www.torproject.org/',
    onionUrl: 'http://2gzyxa5ihm7nsggfxnu52rck2vv4rvmdlkiu3zzui5du4xyclen53wid.onion/',
    description: 'Official Tor documentation, relay guides, and Tor Browser releases.',
  },
  {
    id: 'propublica',
    title: 'ProPublica',
    category: 'news',
    wwwUrl: 'https://www.propublica.org/',
    onionUrl: 'https://p53lf57qovyuvwsc6xnrppypx3vtzk7l6z6s27k26q3x3w7x6f4j2gid.onion/',
    description: 'Investigative journalism with verified clearnet and Onion routing.',
  },
  {
    id: 'debian',
    title: 'Debian Security',
    category: 'linux',
    wwwUrl: 'https://www.debian.org/security/',
    onionUrl: 'http://2s4yqjx5ul6okpp3f2gaunr2syex5jgbfpfvhjbbjwnrsvbk5v3qbid.onion/',
    description: 'Official Debian security advisories (upstream base for Kali & Parrot OS).',
  },
  {
    id: 'eff',
    title: 'EFF Privacy Lab',
    category: 'privacy',
    wwwUrl: 'https://www.eff.org/',
    onionUrl: 'https://www.eff.org/',
    description: 'Electronic Frontier Foundation digital privacy guides and HTTPS/Tor advocacy.',
  },
  {
    id: 'example-rfc',
    title: 'IANA Example (Test)',
    category: 'osint',
    wwwUrl: 'https://example.com/',
    onionUrl: 'http://2gzyxa5ihm7nsggfxnu52rck2vv4rvmdlkiu3zzui5du4xyclen53wid.onion/',
    description: 'Lightweight clearnet test page to verify WWW reader rendering and headers.',
  },
];

export const TOR_SETUP_COMMANDS = [
  {
    os: 'Kali Linux / Parrot OS / Debian',
    install: 'sudo apt update && sudo apt install -y tor torsocks',
    start: 'sudo systemctl enable --now tor && ss -tuln | grep 9050',
  },
  {
    os: 'Windows (Tor Expert Bundle / Tor Browser)',
    install: 'winget install TorProject.TorBrowser',
    start: 'Launch Tor Browser (opens local SOCKS5 on 127.0.0.1:9150)',
  },
  {
    os: 'macOS (Homebrew)',
    install: 'brew install tor',
    start: 'brew services start tor',
  },
];

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'ref_src',
]);

// Tor v3 onion addresses use 56 base32 characters (a-z, 2-7) before .onion (optional subdomains allowed)
const TOR_V3_ONION_HOST_REGEX = /^(?:[a-z0-9-]+\.)*[a-z2-7]{56}\.onion$/i;
const TOR_V2_RETIRED_REGEX = /^(?:[a-z0-9-]+\.)*[a-z2-7]{16}\.onion$/i;

export interface ParsedBrowseTarget {
  ok: boolean;
  error?: string;
  normalizedUrl?: string;
  hostname?: string;
  protocol?: 'http:' | 'https:';
  isOnion?: boolean;
  effectiveMode?: TorBrowseMode;
  strippedTrackers?: number;
}

export function isOnionHostname(hostname: string): boolean {
  return hostname.toLowerCase().endsWith('.onion');
}

export function isValidTorV3Hostname(hostname: string): boolean {
  return TOR_V3_ONION_HOST_REGEX.test(hostname.trim().toLowerCase());
}

/**
 * Normalizes and validates a user-entered address bar string for WWW or Onion browsing.
 * Supports plain search queries (routed to DuckDuckGo HTML/Onion), bare hostnames (www.example.com
 * or <56-char>.onion), and full http(s) URLs while strictly blocking dangerous schemes and credentials.
 */
export function parseTorAddressInput(
  rawInput: string,
  mode: TorBrowseMode,
  securityLevel: TorSecurityLevel = 'safer'
): ParsedBrowseTarget {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: 'Enter a WWW address, .onion address, or search query.' };
  }
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a WWW address, .onion address, or search query.' };
  }
  if (trimmed.length > 2048) {
    return { ok: false, error: 'URL exceeds maximum length of 2,048 characters.' };
  }

  // Explicitly reject dangerous schemes immediately
  if (/^(javascript|data|vbscript|file|ftp|gopher|blob|about|chrome):/i.test(trimmed)) {
    return { ok: false, error: 'Blocked URL scheme. Only http:// and https:// addresses are allowed.' };
  }

  let candidate = trimmed;
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate);
  const looksLikeSearch =
    !hasScheme && (/\s/.test(candidate) || (!candidate.includes('.') && candidate !== 'localhost'));

  if (looksLikeSearch) {
    const encoded = encodeURIComponent(candidate);
    candidate =
      mode === 'onion'
        ? `https://duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion/html/?q=${encoded}`
        : `https://html.duckduckgo.com/html/?q=${encoded}`;
  } else if (!hasScheme) {
    // Default to http:// for .onion unless user specified https:// (many v3 onions use end-to-end Tor encryption over http)
    const lowerHost = candidate.split('/')[0].toLowerCase();
    candidate = lowerHost.endsWith('.onion') ? `http://${candidate}` : `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'Invalid URL format. Example: https://example.com or <56-char>.onion' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// protocols are permitted.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Embedded URL credentials (user:pass@host) are blocked.' };
  }

  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    return { ok: false, error: 'Only standard HTTP (80) and HTTPS (443) ports are allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  const isOnion = isOnionHostname(host);

  if (isOnion) {
    if (TOR_V2_RETIRED_REGEX.test(host) && !TOR_V3_ONION_HOST_REGEX.test(host)) {
      return {
        ok: false,
        error: 'Retired 16-character Tor v2 .onion addresses are no longer supported by the Tor network. Use a 56-character v3 .onion address.',
      };
    }
    if (!TOR_V3_ONION_HOST_REGEX.test(host)) {
      return {
        ok: false,
        error: 'Invalid .onion address. Tor v3 addresses must contain a 56-character base32 (a-z, 2-7) label before .onion.',
      };
    }
  } else {
    // Reject obvious local/internal hostnames upfront (server also enforces DNS IP checks)
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal'
    ) {
      return {
        ok: false,
        error: 'Localhost and internal network hostnames are blocked from browser proxy requests.',
      };
    }

    // In Safer / Safest mode on WWW, auto-upgrade http:// to https://
    if ((securityLevel === 'safer' || securityLevel === 'safest') && parsed.protocol === 'http:') {
      parsed.protocol = 'https:';
    }
  }

  // Strip common tracking query parameters for Tor privacy hygiene
  let strippedTrackers = 0;
  for (const key of [...parsed.searchParams.keys()]) {
    if (TRACKING_QUERY_PARAMS.has(key.toLowerCase())) {
      parsed.searchParams.delete(key);
      strippedTrackers += 1;
    }
  }

  return {
    ok: true,
    normalizedUrl: parsed.toString(),
    hostname: host,
    protocol: parsed.protocol as 'http:' | 'https:',
    isOnion,
    effectiveMode: isOnion ? 'onion' : 'www',
    strippedTrackers,
  };
}

/**
 * Checks whether an IPv4 or IPv6 address is private, loopback, link-local, metadata, or reserved.
 * Used by the server proxy before every outbound WWW fetch (including redirect targets).
 */
export function isRestrictedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (ip.startsWith('::ffff:')) {
    return isRestrictedIpAddress(ip.slice('::ffff:'.length));
  }

  // IPv4 check
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (v4) {
    const [a, b, c, d] = v4.slice(1).map(Number);
    if ([a, b, c, d].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 private
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 0 && c === 0) return true;
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  // IPv6 check
  if (ip.includes(':')) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // ULA private fc00::/7
    if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) return true; // link-local fe80::/10
    if (ip.startsWith('ff')) return true; // multicast
    return false;
  }

  return true;
}

export interface SanitizedWebLink {
  text: string;
  href: string;
  isOnion: boolean;
}

export interface SanitizedPageExtract {
  title: string;
  metaDescription: string;
  headings: string[];
  paragraphs: string[];
  links: SanitizedWebLink[];
  plainTextExcerpt: string;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 32 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 32 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    });
}

function stripTagsToText(htmlFragment: string): string {
  return decodeHtmlEntities(htmlFragment.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Safely extracts structured plain-text content and http(s) links from raw HTML without
 * ever emitting executable HTML/scripts to the browser DOM.
 */
export function extractSanitizedPageContent(rawHtml: string, baseUrl: string): SanitizedPageExtract {
  const safeInput = typeof rawHtml === 'string' ? rawHtml.slice(0, 256 * 1024) : '';

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(safeInput);
  const title = titleMatch ? stripTagsToText(titleMatch[1]).slice(0, 160) : '';

  const metaDescMatch =
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(safeInput) ||
    /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i.exec(safeInput);
  const metaDescription = metaDescMatch ? decodeHtmlEntities(metaDescMatch[1]).trim().slice(0, 280) : '';

  // Remove script, style, svg, noscript, iframe blocks completely
  const cleaned = safeInput
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, ' ');

  const headings: string[] = [];
  const headingRx = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi;
  let hm: RegExpExecArray | null;
  while ((hm = headingRx.exec(cleaned)) !== null && headings.length < 18) {
    const t = stripTagsToText(hm[1]);
    if (t.length >= 2 && !headings.includes(t)) headings.push(t.slice(0, 140));
  }

  const paragraphs: string[] = [];
  const paraRx = /<(?:p|li|blockquote|pre)[^>]*>([\s\S]*?)<\/(?:p|li|blockquote|pre)>/gi;
  let pm: RegExpExecArray | null;
  while ((pm = paraRx.exec(cleaned)) !== null && paragraphs.length < 40) {
    const t = stripTagsToText(pm[1]);
    if (t.length >= 18 && !paragraphs.includes(t)) paragraphs.push(t.slice(0, 600));
  }

  const links: SanitizedWebLink[] = [];
  const seenHrefs = new Set<string>();
  const linkRx = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let lm: RegExpExecArray | null;
  while ((lm = linkRx.exec(cleaned)) !== null && links.length < 45) {
    const rawHref = decodeHtmlEntities(lm[1]).trim();
    const label = stripTagsToText(lm[2]).slice(0, 100);
    if (!rawHref || rawHref.startsWith('#') || /^(javascript|data|mailto|tel|vbscript):/i.test(rawHref)) {
      continue;
    }
    try {
      const resolved = new URL(rawHref, baseUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue;
      const hrefStr = resolved.toString();
      if (seenHrefs.has(hrefStr)) continue;
      seenHrefs.add(hrefStr);
      links.push({
        text: label || resolved.hostname,
        href: hrefStr,
        isOnion: isOnionHostname(resolved.hostname),
      });
    } catch {
      // skip malformed href
    }
  }

  const plainTextExcerpt = stripTagsToText(cleaned).slice(0, 4500);

  return {
    title: title || baseUrl,
    metaDescription,
    headings,
    paragraphs,
    links,
    plainTextExcerpt,
  };
}
