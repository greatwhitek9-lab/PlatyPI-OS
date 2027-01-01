import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPcapBytes,
  decodeBase64ToUint8Array,
  decodeRawFrame,
  LINKTYPE_IEEE802_11_RADIOTAP,
  parsePcapBuffer,
  type DecodedPacket,
} from './packetViewerEngine.ts';
import {
  buildDeauthPcapSnippet,
  buildRealBssidTallies,
  createDeauthAlertLogEntry,
  evaluateRealDeauthWindow,
  exportDeauthAlertsCsv,
  extractDeauthEventsFromPackets,
  shouldEmitAutomatedAlert,
} from './deauthRealtimeEngine.ts';

function makeRadiotapHeader(freqMhz = 2437, rssiDbm = -54): Uint8Array {
  // Flags: Channel (bit 3) + Antenna Signal (bit 5) = 0x28
  const hdr = new Uint8Array(13);
  hdr[0] = 0; // revision
  hdr[1] = 0; // pad
  hdr[2] = 13; // length LE
  hdr[3] = 0;
  hdr[4] = 0x28; // present word LE
  hdr[8] = freqMhz & 0xff;
  hdr[9] = (freqMhz >> 8) & 0xff;
  hdr[10] = 0x80; // channel flags
  hdr[11] = 0x00;
  hdr[12] = rssiDbm < 0 ? 256 + rssiDbm : rssiDbm;
  return hdr;
}

function makeDeauthPacket(params: {
  num: number;
  tsSec: number;
  subtype: 10 | 12;
  src: number[];
  dst: number[];
  bssid: number[];
  reasonCode: number;
  freqMhz?: number;
  rssiDbm?: number;
}): DecodedPacket {
  const rt = makeRadiotapHeader(params.freqMhz ?? 2437, params.rssiDbm ?? -51);
  const frame = new Uint8Array(rt.length + 26);
  frame.set(rt, 0);
  const o = rt.length;
  frame[o] = (params.subtype << 4) | 0x00; // mgmt frame
  frame[o + 1] = 0x00;
  frame.set(params.dst, o + 4); // addr1 (DA)
  frame.set(params.src, o + 10); // addr2 (SA)
  frame.set(params.bssid, o + 16); // addr3 (BSSID)
  frame[o + 24] = params.reasonCode & 0xff;
  frame[o + 25] = (params.reasonCode >> 8) & 0xff;
  return decodeRawFrame(frame, LINKTYPE_IEEE802_11_RADIOTAP, params.num, params.tsSec, params.tsSec);
}

function makeBeaconPacket(num: number, tsSec: number, bssid: number[], ssid: string): DecodedPacket {
  const rt = makeRadiotapHeader(2437, -50);
  const ssidBytes = new TextEncoder().encode(ssid);
  const frame = new Uint8Array(rt.length + 24 + 12 + 2 + ssidBytes.length);
  frame.set(rt, 0);
  const o = rt.length;
  frame[o] = 0x80; // beacon (type 0, subtype 8)
  frame.set([0xff, 0xff, 0xff, 0xff, 0xff, 0xff], o + 4);
  frame.set(bssid, o + 10);
  frame.set(bssid, o + 16);
  frame[o + 36] = 0; // SSID IE tag
  frame[o + 37] = ssidBytes.length;
  frame.set(ssidBytes, o + 38);
  return decodeRawFrame(frame, LINKTYPE_IEEE802_11_RADIOTAP, num, tsSec, tsSec);
}

test('extractDeauthEventsFromPackets extracts reason codes, SSID hints, and broadcast flags', () => {
  const bssid = [0xcc, 0x40, 0xd0, 0x7f, 0x21, 0x08];
  const client = [0x3c, 0x52, 0x82, 0x10, 0xa4, 0x7b];
  const bcast = [0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
  const baseTs = 1_760_000_000;

  const packets = [
    makeBeaconPacket(1, baseTs, bssid, 'Lab-Test-AP'),
    makeDeauthPacket({ num: 2, tsSec: baseTs + 0.1, subtype: 12, src: bssid, dst: bcast, bssid, reasonCode: 7 }),
    makeDeauthPacket({ num: 3, tsSec: baseTs + 0.2, subtype: 10, src: bssid, dst: client, bssid, reasonCode: 4 }),
  ];

  const events = extractDeauthEventsFromPackets(packets, 'unit');
  assert.equal(events.length, 2);
  assert.equal(events[0].subtype, 'deauth');
  assert.equal(events[0].subtypeHex, '0x0C');
  assert.equal(events[0].isBroadcast, true);
  assert.equal(events[0].reasonCode, 7);
  assert.equal(events[0].ssidHint, 'Lab-Test-AP');
  assert.equal(events[0].channel, 6);
  assert.equal(events[1].subtype, 'disassoc');
  assert.equal(events[1].subtypeHex, '0x0A');
  assert.equal(events[1].isBroadcast, false);
  assert.equal(events[1].reasonCode, 4);

  const tallies = buildRealBssidTallies(events);
  assert.equal(tallies.length, 1);
  assert.equal(tallies[0].deauthCount, 1);
  assert.equal(tallies[0].disassocCount, 1);
  assert.equal(tallies[0].broadcastCount, 1);
  assert.equal(tallies[0].targetedCount, 1);
  assert.equal(tallies[0].ssidHint, 'Lab-Test-AP');
});

test('evaluateRealDeauthWindow escalates from clear to elevated to critical and respects cooldowns', () => {
  const bssid = [0xaa, 0xbb, 0xcc, 0x11, 0x22, 0x33];
  const bcast = [0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
  const baseTs = 1_760_000_100;

  const packets = Array.from({ length: 12 }, (_, idx) =>
    makeDeauthPacket({
      num: idx + 1,
      tsSec: baseTs + idx * 0.05,
      subtype: idx % 4 === 3 ? 10 : 12,
      src: bssid,
      dst: bcast,
      bssid,
      reasonCode: 7,
    })
  );
  const events = extractDeauthEventsFromPackets(packets, 'burst');
  const nowMs = Math.round((baseTs + 0.6) * 1000);

  const critical = evaluateRealDeauthWindow({
    events,
    thresholdPerSec: 4,
    windowDurationSec: 10,
    nowMs,
  });
  assert.equal(critical.level, 'critical');
  assert.equal(critical.activeWarning, true);
  assert.equal(critical.affectedChannel, 6);
  assert.equal(critical.dominantReasonCode, 7);

  const elevated = evaluateRealDeauthWindow({
    events: events.slice(0, 5),
    thresholdPerSec: 4,
    windowDurationSec: 10,
    nowMs,
  });
  assert.equal(elevated.level, 'elevated');

  assert.equal(
    shouldEmitAutomatedAlert({ lastAlertAtMs: 0, nowMs, level: 'elevated', prevLevel: 'clear', cooldownMs: 10_000 }),
    true
  );
  assert.equal(
    shouldEmitAutomatedAlert({ lastAlertAtMs: nowMs - 2000, nowMs, level: 'elevated', prevLevel: 'elevated', cooldownMs: 10_000 }),
    false
  );
  assert.equal(
    shouldEmitAutomatedAlert({ lastAlertAtMs: nowMs - 2000, nowMs, level: 'critical', prevLevel: 'elevated', cooldownMs: 10_000 }),
    true
  );
});

test('buildDeauthPcapSnippet and createDeauthAlertLogEntry produce valid round-trip .pcap files and CSV export', () => {
  const bssid = [0x11, 0x22, 0x33, 0x44, 0x55, 0x66];
  const bcast = [0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
  const baseTs = 1_760_000_200;
  const beacon = makeBeaconPacket(1, baseTs, bssid, 'Corp-WiFi');
  const deauths = Array.from({ length: 5 }, (_, i) =>
    makeDeauthPacket({
      num: i + 2,
      tsSec: baseTs + 0.1 + i * 0.05,
      subtype: 12,
      src: bssid,
      dst: bcast,
      bssid,
      reasonCode: 7,
    })
  );
  const allPackets = [beacon, ...deauths];
  const events = extractDeauthEventsFromPackets(allPackets, 'snip');
  const snippet = buildDeauthPcapSnippet({ triggerEvents: events, contextPackets: allPackets });

  assert.equal(snippet.packetCount, 6);
  const reparsed = parsePcapBuffer(snippet.bytes);
  assert.equal(reparsed.ok, true);
  assert.equal(reparsed.stats.deauthAlerts, 5);
  assert.equal(reparsed.stats.beacons, 1);

  const assessment = evaluateRealDeauthWindow({
    events,
    thresholdPerSec: 4,
    windowDurationSec: 10,
    nowMs: Math.round((baseTs + 0.4) * 1000),
  });
  const alert = createDeauthAlertLogEntry({
    assessment,
    triggerEvents: events,
    contextPackets: allPackets,
    interfaceName: 'wlan1mon',
    thresholdPerSec: 4,
    sourceMode: 'live',
    now: new Date(Math.round((baseTs + 0.4) * 1000)),
  });

  assert.ok(alert.pcapSnippetBase64 && alert.pcapSnippetBase64.length > 0);
  const decodedBytes = decodeBase64ToUint8Array(alert.pcapSnippetBase64);
  const roundTrip = parsePcapBuffer(decodedBytes);
  assert.equal(roundTrip.ok, true);
  assert.equal(roundTrip.packets.length, 6);

  const rawPcapCheck = buildPcapBytes(allPackets);
  assert.equal(rawPcapCheck.length, snippet.bytes.length);

  const csv = exportDeauthAlertsCsv([alert]);
  assert.match(csv, /pcap_snippet_file/);
  assert.match(csv, /wlan1mon/);
  assert.match(csv, /Corp-WiFi/);
});
