import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractSanitizedPageContent,
  isRestrictedIpAddress,
  parseTorAddressInput,
  TOR_VERIFIED_BOOKMARKS,
} from './torBrowserEngine';
import { browseViaPlatyPiTor, probeTorDaemonStatus } from './torProxyServer';

test('parseTorAddressInput validates WWW, Tor v3 .onion, search queries, and blocks unsafe URLs', () => {
  // Valid WWW auto-upgrades to HTTPS in Safer mode and strips UTM trackers
  const www = parseTorAddressInput('http://example.com/news?utm_source=tracker&id=7', 'www', 'safer');
  assert.equal(www.ok, true);
  assert.equal(www.effectiveMode, 'www');
  assert.equal(www.normalizedUrl, 'https://example.com/news?id=7');
  assert.equal(www.strippedTrackers, 1);

  // Valid Tor v3 56-character .onion address
  const ddgOnion = 'https://duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion/';
  const onion = parseTorAddressInput(ddgOnion, 'onion', 'safest');
  assert.equal(onion.ok, true);
  assert.equal(onion.isOnion, true);
  assert.equal(onion.effectiveMode, 'onion');

  // Search query routes to Onion DuckDuckGo in onion mode and HTML DuckDuckGo in www mode
  const searchWww = parseTorAddressInput('kali linux docs', 'www', 'safer');
  assert.equal(searchWww.ok, true);
  assert.match(searchWww.normalizedUrl!, /^https:\/\/html\.duckduckgo\.com\/html\/\?q=kali/);

  const searchOnion = parseTorAddressInput('kali linux docs', 'onion', 'safer');
  assert.equal(searchOnion.ok, true);
  assert.equal(searchOnion.isOnion, true);

  // Retired 16-char v2 .onion rejected clearly
  const v2 = parseTorAddressInput('http://facebookcorewwwi.onion/', 'onion', 'safer');
  assert.equal(v2.ok, false);
  assert.match(v2.error!, /v2/i);

  // Dangerous schemes, embedded credentials, non-standard ports, and localhost blocked
  assert.equal(parseTorAddressInput('javascript:alert(1)', 'www').ok, false);
  assert.equal(parseTorAddressInput('file:///etc/passwd', 'www').ok, false);
  assert.equal(parseTorAddressInput('http://localhost:3000/api/terminal/status', 'www').ok, false);
  assert.equal(parseTorAddressInput('https://user:pass@example.com/', 'www').ok, false);
  assert.equal(parseTorAddressInput('https://example.com:8443/', 'www').ok, false);

  assert.ok(TOR_VERIFIED_BOOKMARKS.length >= 5);
});

test('isRestrictedIpAddress blocks loopback, RFC1918 private, metadata, and allows public IPs', () => {
  assert.equal(isRestrictedIpAddress('127.0.0.1'), true);
  assert.equal(isRestrictedIpAddress('169.254.169.254'), true);
  assert.equal(isRestrictedIpAddress('10.0.0.5'), true);
  assert.equal(isRestrictedIpAddress('172.16.4.2'), true);
  assert.equal(isRestrictedIpAddress('192.168.1.1'), true);
  assert.equal(isRestrictedIpAddress('::1'), true);
  assert.equal(isRestrictedIpAddress('::ffff:127.0.0.1'), true);
  assert.equal(isRestrictedIpAddress('93.184.216.34'), false);
  assert.equal(isRestrictedIpAddress('1.1.1.1'), false);
});

test('extractSanitizedPageContent strips scripts/iframes/javascript: links and keeps clean text & http links', () => {
  const html = `
    <html>
      <head>
        <title>Safe &amp; Private Page</title>
        <meta name="description" content="Zero script reader test" />
        <script>alert("xss")</script>
      </head>
      <body>
        <h1>Tor Privacy Heading</h1>
        <p>This paragraph contains clean readable content for the PlatyPi Tor reader view.</p>
        <iframe src="https://evil.example/track"></iframe>
        <a href="javascript:alert(1)">Bad Link</a>
        <a href="/docs">Relative Docs</a>
        <a href="http://2gzyxa5ihm7nsggfxnu52rck2vv4rvmdlkiu3zzui5du4xyclen53wid.onion/">Tor Onion Mirror</a>
      </body>
    </html>
  `;
  const extracted = extractSanitizedPageContent(html, 'https://example.com/');
  assert.equal(extracted.title, 'Safe & Private Page');
  assert.equal(extracted.metaDescription, 'Zero script reader test');
  assert.deepEqual(extracted.headings, ['Tor Privacy Heading']);
  assert.ok(!extracted.plainTextExcerpt.includes('alert("xss")'));
  assert.equal(extracted.links.length, 2);
  assert.equal(extracted.links[0].href, 'https://example.com/docs');
  assert.equal(extracted.links[1].isOnion, true);
});

test('browseViaPlatyPiTor enforces SSRF blocks and never leaks .onion when local Tor SOCKS5 is offline', async () => {
  const status = await probeTorDaemonStatus();
  assert.equal(typeof status.torSocksAvailable, 'boolean');

  const blockedMeta = await browseViaPlatyPiTor({
    url: 'http://169.254.169.254/latest/meta-data/',
    mode: 'www',
    securityLevel: 'safest',
  });
  assert.equal(blockedMeta.ok, false);

  if (!status.torSocksAvailable) {
    const onionRes = await browseViaPlatyPiTor({
      url: 'http://2gzyxa5ihm7nsggfxnu52rck2vv4rvmdlkiu3zzui5du4xyclen53wid.onion/',
      mode: 'onion',
      securityLevel: 'safest',
    });
    assert.equal(onionRes.ok, false);
    assert.equal(onionRes.torOffline, true);
    assert.equal(onionRes.transport, 'blocked');
  }
});
