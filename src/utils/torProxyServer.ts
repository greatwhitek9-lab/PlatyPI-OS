import { execFile } from 'node:child_process';
import dns from 'node:dns/promises';
import net from 'node:net';
import { promisify } from 'node:util';
import {
  extractSanitizedPageContent,
  isOnionHostname,
  isRestrictedIpAddress,
  parseTorAddressInput,
  type SanitizedPageExtract,
  type TorBrowseMode,
  type TorSecurityLevel,
} from './torBrowserEngine.ts';

const execFileAsync = promisify(execFile);

const TOR_SOCKS_CANDIDATE_PORTS = [9050, 9150] as const;
const MAX_RESPONSE_BYTES = 256 * 1024;
const MAX_REDIRECTS = 3;
const REQUEST_TIMEOUT_MS = 12_000;

export interface TorDaemonStatus {
  torSocksAvailable: boolean;
  socksHost: string;
  socksPort: number | null;
  curlAvailable: boolean;
  torBinaryPath: string | null;
  checkedAt: string;
  modeSummary: string;
}

export interface TorBrowseResponse {
  ok: boolean;
  torOffline?: boolean;
  error?: string;
  mode: TorBrowseMode;
  securityLevel: TorSecurityLevel;
  requestedUrl: string;
  finalUrl: string;
  statusCode: number;
  contentType: string;
  transport: 'tor-socks5' | 'direct-https' | 'blocked';
  socksEndpoint: string | null;
  onionLocationHeader: string | null;
  hstsEnabled: boolean;
  cspPresent: boolean;
  strippedTrackers: number;
  durationMs: number;
  page?: SanitizedPageExtract;
}

function checkLocalTcpPort(port: number, timeoutMs = 450): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    let settled = false;
    const finish = (open: boolean) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(open);
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
    sock.connect(port, '127.0.0.1');
  });
}

async function resolveHostBin(bin: string): Promise<string | null> {
  if (!/^[a-zA-Z0-9._-]+$/.test(bin)) return null;
  const cmd = process.platform === 'win32' ? 'where' : 'which';
  try {
    const { stdout } = await execFileAsync(cmd, [bin], {
      shell: false,
      timeout: 1200,
      maxBuffer: 4096,
    });
    const first = stdout.trim().split(/\r?\n/)[0]?.trim();
    return first || null;
  } catch {
    return null;
  }
}

export async function probeTorDaemonStatus(): Promise<TorDaemonStatus> {
  const [p9050, p9150, torBinaryPath, curlPath] = await Promise.all([
    checkLocalTcpPort(TOR_SOCKS_CANDIDATE_PORTS[0]),
    checkLocalTcpPort(TOR_SOCKS_CANDIDATE_PORTS[1]),
    resolveHostBin('tor'),
    resolveHostBin('curl'),
  ]);

  const activePort = p9050 ? 9050 : p9150 ? 9150 : null;
  const torSocksAvailable = activePort !== null && Boolean(curlPath);

  return {
    torSocksAvailable,
    socksHost: '127.0.0.1',
    socksPort: activePort,
    curlAvailable: Boolean(curlPath),
    torBinaryPath,
    checkedAt: new Date().toISOString(),
    modeSummary: torSocksAvailable
      ? `Tor SOCKS5 active on 127.0.0.1:${activePort} (both WWW and .onion traffic routed through Tor)`
      : 'Local Tor SOCKS5 daemon not running (ports 9050/9150 offline). WWW Clearnet HTTPS browsing is ready now; start Tor on your host to browse .onion services.',
  };
}

/**
 * Resolves a clearnet hostname via DNS and verifies EVERY returned A/AAAA IP address
 * is a public routable IP (blocks loopback, RFC1918 private networks, link-local, metadata).
 */
export async function assertPublicWwwHost(hostname: string): Promise<void> {
  if (isOnionHostname(hostname)) {
    throw new Error('Refusing clearnet DNS lookup for .onion hostname.');
  }
  const bareHost = hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(bareHost) !== 0) {
    if (isRestrictedIpAddress(bareHost)) {
      throw new Error('Direct private, loopback, or reserved IP targets are blocked.');
    }
    return;
  }
  const records = await dns.lookup(bareHost, { all: true });
  if (!records || records.length === 0) {
    throw new Error(`Could not resolve hostname "${bareHost}".`);
  }
  for (const rec of records) {
    if (isRestrictedIpAddress(rec.address)) {
      throw new Error(`Blocked restricted destination IP resolved for "${bareHost}".`);
    }
  }
}

function parseRawHttpHeaders(headerBlock: string): {
  statusCode: number;
  headers: Record<string, string>;
} {
  const lines = headerBlock.split(/\r?\n/);
  let statusCode = 200;
  const headers: Record<string, string> = {};
  for (const line of lines) {
    const statusMatch = /^HTTP\/[0-9.]+\s+(\d{3})/i.exec(line);
    if (statusMatch) {
      statusCode = Number(statusMatch[1]);
      continue;
    }
    const colon = line.indexOf(':');
    if (colon > 0) {
      const k = line.slice(0, colon).trim().toLowerCase();
      const v = line.slice(colon + 1).trim();
      headers[k] = v;
    }
  }
  return { statusCode, headers };
}

async function fetchViaTorSocks5(
  url: string,
  socksPort: number
): Promise<{
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}> {
  const { stdout } = await execFileAsync(
    'curl',
    [
      '--silent',
      '--show-error',
      '--include',
      '--socks5-hostname',
      `127.0.0.1:${socksPort}`,
      '--proto',
      '=http,https',
      '--max-redirs',
      '0',
      '--max-time',
      '12',
      '--max-filesize',
      String(MAX_RESPONSE_BYTES),
      '--user-agent',
      'Mozilla/5.0 (Windows NT 10.0; rv:128.0) Gecko/20100101 Firefox/128.0',
      '--header',
      'Accept: text/html,text/plain;q=0.9,*/*;q=0.5',
      '--',
      url,
    ],
    {
      shell: false,
      timeout: REQUEST_TIMEOUT_MS + 1000,
      maxBuffer: MAX_RESPONSE_BYTES + 32 * 1024,
      env: { PATH: '/usr/local/bin:/usr/bin:/bin', LANG: 'C.UTF-8' },
    }
  );

  const splitIdx = stdout.indexOf('\r\n\r\n');
  const altSplitIdx = stdout.indexOf('\n\n');
  const headerEnd = splitIdx >= 0 ? splitIdx : altSplitIdx;
  const headerBlock = headerEnd >= 0 ? stdout.slice(0, headerEnd) : '';
  const body = headerEnd >= 0 ? stdout.slice(headerEnd + (splitIdx >= 0 ? 4 : 2)) : stdout;
  const { statusCode, headers } = parseRawHttpHeaders(headerBlock);
  return { statusCode, headers, body: body.slice(0, MAX_RESPONSE_BYTES) };
}

async function fetchViaDirectHttps(
  url: string
): Promise<{
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; rv:128.0) Gecko/20100101 Firefox/128.0',
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
        DNT: '1',
      },
    });

    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });

    const reader = response.body?.getReader();
    let body = '';
    if (reader) {
      const decoder = new TextDecoder('utf-8', { fatal: false });
      let received = 0;
      while (received < MAX_RESPONSE_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          received += value.byteLength;
          body += decoder.decode(value, { stream: true });
        }
      }
      body += decoder.decode();
      reader.cancel().catch(() => {});
    }

    return {
      statusCode: response.status,
      headers,
      body: body.slice(0, MAX_RESPONSE_BYTES),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function browseViaPlatyPiTor(opts: {
  url: string;
  mode: TorBrowseMode;
  securityLevel: TorSecurityLevel;
}): Promise<TorBrowseResponse> {
  const started = Date.now();
  const parsed = parseTorAddressInput(opts.url, opts.mode, opts.securityLevel);
  if (!parsed.ok || !parsed.normalizedUrl || !parsed.hostname) {
    return {
      ok: false,
      error: parsed.error || 'Invalid address.',
      mode: opts.mode,
      securityLevel: opts.securityLevel,
      requestedUrl: String(opts.url ?? ''),
      finalUrl: '',
      statusCode: 400,
      contentType: 'text/plain',
      transport: 'blocked',
      socksEndpoint: null,
      onionLocationHeader: null,
      hstsEnabled: false,
      cspPresent: false,
      strippedTrackers: 0,
      durationMs: Date.now() - started,
    };
  }

  const daemon = await probeTorDaemonStatus();
  const effectiveMode = parsed.effectiveMode ?? opts.mode;

  // .onion addresses MUST ONLY route through local Tor SOCKS5 (never leak to clearnet DNS)
  if (parsed.isOnion && !daemon.torSocksAvailable) {
    return {
      ok: false,
      torOffline: true,
      error:
        'Local Tor SOCKS5 proxy (127.0.0.1:9050 or 9150) is not running on this host. PlatyPiOS blocked clearnet DNS lookup to prevent leaking this .onion request.',
      mode: 'onion',
      securityLevel: opts.securityLevel,
      requestedUrl: parsed.normalizedUrl,
      finalUrl: parsed.normalizedUrl,
      statusCode: 503,
      contentType: 'text/plain',
      transport: 'blocked',
      socksEndpoint: null,
      onionLocationHeader: null,
      hstsEnabled: false,
      cspPresent: false,
      strippedTrackers: parsed.strippedTrackers ?? 0,
      durationMs: Date.now() - started,
    };
  }

  let currentUrl = parsed.normalizedUrl;
  let currentIsOnion = Boolean(parsed.isOnion);
  let lastStatus = 200;
  let lastHeaders: Record<string, string> = {};
  let lastBody = '';
  const useTorSocks = daemon.torSocksAvailable && daemon.socksPort !== null;

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const hopUrl = new URL(currentUrl);
      currentIsOnion = isOnionHostname(hopUrl.hostname);

      if (currentIsOnion && !useTorSocks) {
        throw new Error('Redirect to .onion requires an active local Tor SOCKS5 daemon.');
      }

      if (!currentIsOnion) {
        await assertPublicWwwHost(hopUrl.hostname);
      }

      const resp = useTorSocks
        ? await fetchViaTorSocks5(currentUrl, daemon.socksPort!)
        : await fetchViaDirectHttps(currentUrl);

      lastStatus = resp.statusCode;
      lastHeaders = resp.headers;
      lastBody = resp.body;

      // Follow safe http(s) redirects manually after re-validating the target URL
      if (resp.statusCode >= 300 && resp.statusCode < 400 && resp.headers.location && hop < MAX_REDIRECTS) {
        const nextResolved = new URL(resp.headers.location, currentUrl).toString();
        const nextCheck = parseTorAddressInput(nextResolved, currentIsOnion ? 'onion' : 'www', opts.securityLevel);
        if (!nextCheck.ok || !nextCheck.normalizedUrl) {
          throw new Error(nextCheck.error || 'Redirect target blocked by security policy.');
        }
        currentUrl = nextCheck.normalizedUrl;
        continue;
      }
      break;
    }

    const contentType = lastHeaders['content-type'] || 'text/html';
    const rawOnionLoc = lastHeaders['onion-location']?.trim() || null;
    let safeOnionLocation: string | null = null;
    if (rawOnionLoc) {
      const checkOnion = parseTorAddressInput(rawOnionLoc, 'onion', opts.securityLevel);
      if (checkOnion.ok && checkOnion.isOnion && checkOnion.normalizedUrl) {
        safeOnionLocation = checkOnion.normalizedUrl;
      }
    }

    const page = contentType.toLowerCase().includes('html')
      ? extractSanitizedPageContent(lastBody, currentUrl)
      : {
          title: currentUrl,
          metaDescription: `Raw ${contentType} response (${lastBody.length} bytes)`,
          headings: [],
          paragraphs: lastBody
            .split(/\r?\n\r?\n/)
            .map((p) => p.trim())
            .filter(Boolean)
            .slice(0, 25),
          links: [],
          plainTextExcerpt: lastBody.slice(0, 4500),
        };

    return {
      ok: lastStatus >= 200 && lastStatus < 400,
      mode: currentIsOnion ? 'onion' : effectiveMode,
      securityLevel: opts.securityLevel,
      requestedUrl: parsed.normalizedUrl,
      finalUrl: currentUrl,
      statusCode: lastStatus,
      contentType,
      transport: useTorSocks ? 'tor-socks5' : 'direct-https',
      socksEndpoint: useTorSocks ? `127.0.0.1:${daemon.socksPort}` : null,
      onionLocationHeader: safeOnionLocation,
      hstsEnabled: Boolean(lastHeaders['strict-transport-security']),
      cspPresent: Boolean(lastHeaders['content-security-policy']),
      strippedTrackers: parsed.strippedTrackers ?? 0,
      durationMs: Date.now() - started,
      page,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to fetch requested destination.',
      mode: currentIsOnion ? 'onion' : effectiveMode,
      securityLevel: opts.securityLevel,
      requestedUrl: parsed.normalizedUrl,
      finalUrl: currentUrl,
      statusCode: 502,
      contentType: 'text/plain',
      transport: useTorSocks ? 'tor-socks5' : 'direct-https',
      socksEndpoint: useTorSocks ? `127.0.0.1:${daemon.socksPort}` : null,
      onionLocationHeader: null,
      hstsEnabled: false,
      cspPresent: false,
      strippedTrackers: parsed.strippedTrackers ?? 0,
      durationMs: Date.now() - started,
    };
  }
}
