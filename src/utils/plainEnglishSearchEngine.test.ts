import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLATYPI_SEARCH_CATALOG,
  rankPlainEnglishSearch,
  tokenizePlainEnglish,
} from './plainEnglishSearchEngine';
import { ALL_NAV_TAB_IDS } from './workspaceNavigation';

test('tokenizePlainEnglish strips filler stop words while keeping meaningful intent words', () => {
  assert.deepEqual(tokenizePlainEnglish('How do I flash my pi 5 sd card?'), [
    'flash',
    'pi',
    '5',
    'sd',
    'card',
  ]);
  assert.deepEqual(tokenizePlainEnglish('download android apk for my phone'), [
    'download',
    'android',
    'apk',
    'phone',
  ]);
});

test('plain-English queries rank the most likely tab, tool, download, or activity first', () => {
  const pi5 = rankPlainEnglishSearch('how do i flash my raspberry pi 5 sd card');
  assert.ok(pi5.length > 0);
  assert.equal(pi5[0].entry.id, 'dl-pi5-os');
  assert.equal(pi5[0].entry.devicePlatform, 'pi5');
  assert.equal(pi5[0].confidence, 'Best Match');

  const apk = rankPlainEnglishSearch('download android app for my phone');
  assert.ok(apk.length > 0);
  assert.equal(apk[0].entry.id, 'dl-android-apk');
  assert.equal(apk[0].entry.devicePlatform, 'android');

  const win = rankPlainEnglishSearch('make a windows 11 usb stick');
  assert.ok(win.length > 0);
  assert.equal(win[0].entry.id, 'dl-windows-usb');
  assert.equal(win[0].entry.devicePlatform, 'windows');

  const linux = rankPlainEnglishSearch('kali and parrot linux usb drive');
  assert.ok(linux.length > 0);
  assert.equal(linux[0].entry.id, 'dl-linux-usb');
  assert.equal(linux[0].entry.devicePlatform, 'linux');

  const wifi = rankPlainEnglishSearch('capture live wifi handshakes and packets');
  assert.ok(wifi.length > 0);
  assert.equal(wifi[0].entry.actionId, 'open-packet-viewer');

  const watch = rankPlainEnglishSearch('install samsung galaxy watch apk');
  assert.ok(watch.length > 0);
  assert.equal(watch[0].entry.id, 'dl-watch-apk');

  const cli = rankPlainEnglishSearch('open kali command line terminal');
  assert.ok(cli.length > 0);
  assert.equal(cli[0].entry.targetTab, 'terminal');

  const heltec = rankPlainEnglishSearch('order heltec t114 v2 naughty platypus');
  assert.ok(heltec.length > 0);
  assert.equal(heltec[0].entry.actionId, 'open-hardware-store');

  const cashout = rankPlainEnglishSearch('cash out urban poacher tokens for dollars');
  assert.ok(cashout.length > 0);
  assert.equal(cashout[0].entry.actionId, 'open-cashout-desk');

  const bills = rankPlainEnglishSearch('pay big brain token bill');
  assert.ok(bills.length > 0);
  assert.equal(bills[0].entry.actionId, 'open-big-brain-bills');
});

test('search engine tolerates minor typos and supports category filters', () => {
  const typo = rankPlainEnglishSearch('wirshark');
  assert.ok(typo.length > 0);
  assert.ok(
    typo.some((r) => r.entry.id === 'dl-captures' || r.entry.id === 'tool-wifi-monitor' || r.entry.id === 'tool-github')
  );

  const onlyDownloads = rankPlainEnglishSearch('android', { category: 'downloads' });
  assert.ok(onlyDownloads.length > 0);
  assert.ok(onlyDownloads.every((r) => r.entry.category === 'downloads'));
});

test('catalog covers every single workspace navigation tab so every page is reachable', () => {
  const coveredTabs = new Set(
    PLATYPI_SEARCH_CATALOG.map((item) => item.targetTab).filter(Boolean)
  );
  for (const tabId of ALL_NAV_TAB_IDS) {
    assert.ok(coveredTabs.has(tabId), `Expected tab "${tabId}" to be indexed in PLATYPI_SEARCH_CATALOG`);
  }
});
