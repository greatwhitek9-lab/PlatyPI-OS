import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPcapBytes,
  filterPackets,
  frequencyMhzToChannel,
  LINKTYPE_IEEE802_11_RADIOTAP,
  parsePcapBuffer,
  type DecodedPacket,
} from './packetViewerEngine.ts';

function macBytes(mac: string): number[] {
  return mac.split(':').map((h) => Number.parseInt(h, 16));
}

function buildRadiotap(freqMhz: number, rssiDbm: number): number[] {
  // Minimal 14-byte radiotap header: version=0, pad=0, len=14, present=flags(1)|rate(2)|channel(3)|dbm(5)
  const present = (1 << 1) | (1 << 2) | (1 << 3) | (1 << 5);
  const b = new Array<number>(14).fill(0);
  b[2] = 14;
  b[3] = 0;
  b[4] = present & 0xff;
  b[5] = (present >> 8) & 0xff;
  b[6] = (present >> 16) & 0xff;
  b[7] = (present >> 24) & 0xff;
  // flags=0 @ 8, rate=12 @ 9, channel freq LE @ 10..11, channel flags @ 12..13, antenna signal @ 14 -> wait make len 16
  const rt = new Array<number>(16).fill(0);
  rt[2] = 16;
  rt[4] = present & 0xff;
  rt[5] = (present >> 8) & 0xff;
  rt[6] = (present >> 16) & 0xff;
  rt[7] = (present >> 24) & 0xff;
  rt[8] = 0x00; // flags
  rt[9] = 12; // rate
  rt[10] = freqMhz & 0xff;
  rt[11] = (freqMhz >> 8) & 0xff;
  rt[12] = 0xa0;
  rt[13] = 0x00;
  rt[14] = rssiDbm < 0 ? 256 + rssiDbm : rssiDbm;
  return rt;
}

function buildBeaconFrame(bssid: string, ssid: string, freqMhz = 5180, rssiDbm = -52): Uint8Array {
  const rt = buildRadiotap(freqMhz, rssiDbm);
  const ssidBytes = Array.from(ssid).map((c) => c.charCodeAt(0));
  const frame = [
    ...rt,
    0x80, 0x00, // Beacon
    0x00, 0x00, // Duration
    ...macBytes('ff:ff:ff:ff:ff:ff'),
    ...macBytes(bssid),
    ...macBytes(bssid),
    0x00, 0x00, // Seq
    0, 0, 0, 0, 0, 0, 0, 0, // Timestamp
    0x64, 0x00, // Beacon interval
    0x11, 0x04, // Capability
    0x00, ssidBytes.length, ...ssidBytes, // SSID IE
  ];
  return Uint8Array.from(frame);
}

function buildEapolFrame(opts: {
  bssid: string;
  station: string;
  fromAp: boolean;
  keyInfo: number;
  replay: number;
  nonceFill: number;
  micNonZero: boolean;
  keyDataLen?: number;
}): Uint8Array {
  const rt = buildRadiotap(5180, -48);
  const fcLow = 0x08; // Data
  const fcHigh = opts.fromAp ? 0x02 : 0x01; // FromDS vs ToDS
  const addr1 = opts.fromAp ? opts.station : opts.bssid;
  const addr2 = opts.fromAp ? opts.bssid : opts.station;
  const addr3 = opts.bssid;
  const keyDataLen = opts.keyDataLen ?? 0;
  const eapolBodyLen = 95 + keyDataLen;

  const keyDesc = new Array<number>(eapolBodyLen).fill(0);
  keyDesc[0] = 2; // RSN
  keyDesc[1] = (opts.keyInfo >> 8) & 0xff;
  keyDesc[2] = opts.keyInfo & 0xff;
  keyDesc[12] = opts.replay & 0xff;
  for (let i = 0; i < 32; i++) keyDesc[13 + i] = opts.nonceFill;
  if (opts.micNonZero) keyDesc[77] = 0xaa;
  keyDesc[93] = (keyDataLen >> 8) & 0xff;
  keyDesc[94] = keyDataLen & 0xff;

  const eapol = [
    0x02, // version 802.1X-2004
    0x03, // EAPOL-Key
    (eapolBodyLen >> 8) & 0xff,
    eapolBodyLen & 0xff,
    ...keyDesc,
  ];

  const llcSnap = [0xaa, 0xaa, 0x03, 0x00, 0x00, 0x00, 0x88, 0x8e];
  const frame = [
    ...rt,
    fcLow, fcHigh,
    0x00, 0x00,
    ...macBytes(addr1),
    ...macBytes(addr2),
    ...macBytes(addr3),
    0x00, 0x00,
    ...llcSnap,
    ...eapol,
  ];
  return Uint8Array.from(frame);
}

test('frequencyMhzToChannel converts 2.4/5/6 GHz channels accurately', () => {
  assert.equal(frequencyMhzToChannel(2412), 1);
  assert.equal(frequencyMhzToChannel(2437), 6);
  assert.equal(frequencyMhzToChannel(2484), 14);
  assert.equal(frequencyMhzToChannel(5180), 36);
  assert.equal(frequencyMhzToChannel(5955), 1);
});

test('parsePcapBuffer decodes beacons and complete EAPOL 4-way handshake M1–M4 and round-trips via buildPcapBytes', () => {
  const bssid = 'aa:bb:cc:11:22:33';
  const station = '66:77:88:44:55:66';
  const frames: Array<{ ts: number; raw: Uint8Array }> = [
    { ts: 1700000000.1, raw: buildBeaconFrame(bssid, 'Lab-WiFi6E', 5180, -52) },
    {
      ts: 1700000000.2,
      raw: buildEapolFrame({ bssid, station, fromAp: true, keyInfo: 0x008a, replay: 1, nonceFill: 0x11, micNonZero: false }),
    },
    {
      ts: 1700000000.3,
      raw: buildEapolFrame({ bssid, station, fromAp: false, keyInfo: 0x010a, replay: 1, nonceFill: 0x22, micNonZero: true, keyDataLen: 22 }),
    },
    {
      ts: 1700000000.4,
      raw: buildEapolFrame({ bssid, station, fromAp: true, keyInfo: 0x13ca, replay: 2, nonceFill: 0x11, micNonZero: true, keyDataLen: 48 }),
    },
    {
      ts: 1700000000.5,
      raw: buildEapolFrame({ bssid, station, fromAp: false, keyInfo: 0x030a, replay: 2, nonceFill: 0x00, micNonZero: true }),
    },
  ];

  const fakePackets: DecodedPacket[] = frames.map((f, idx) => ({
    number: idx + 1,
    timestampSec: f.ts,
    relativeTimeSec: f.ts - frames[0].ts,
    capturedLen: f.raw.length,
    originalLen: f.raw.length,
    linkType: LINKTYPE_IEEE802_11_RADIOTAP,
    category: 'data',
    protocol: '802.11',
    source: '',
    destination: '',
    bssid: null,
    ssid: null,
    channel: null,
    frequencyMhz: null,
    rssiDbm: null,
    frameTypeLabel: '',
    info: '',
    eapol: null,
    hexPreview: '',
    rawBytes: f.raw,
  }));

  const pcapBytes = buildPcapBytes(fakePackets, LINKTYPE_IEEE802_11_RADIOTAP);
  const parsed = parsePcapBuffer(pcapBytes);

  assert.equal(parsed.ok, true);
  assert.equal(parsed.linkType, LINKTYPE_IEEE802_11_RADIOTAP);
  assert.equal(parsed.packets.length, 5);
  assert.equal(parsed.packets[0].frameTypeLabel, 'Beacon');
  assert.equal(parsed.packets[0].ssid, 'Lab-WiFi6E');
  assert.equal(parsed.packets[0].channel, 36);
  assert.equal(parsed.packets[0].rssiDbm, -52);

  assert.equal(parsed.packets[1].eapol?.messageNumber, 1);
  assert.equal(parsed.packets[2].eapol?.messageNumber, 2);
  assert.equal(parsed.packets[3].eapol?.messageNumber, 3);
  assert.equal(parsed.packets[4].eapol?.messageNumber, 4);

  assert.equal(parsed.handshakes.length, 1);
  assert.equal(parsed.handshakes[0].complete4Way, true);
  assert.deepEqual(parsed.handshakes[0].messagesSeen, [1, 2, 3, 4]);
  assert.equal(parsed.handshakes[0].ssid, 'Lab-WiFi6E');
  assert.equal(parsed.stats.complete4WayCount, 1);

  const hsOnly = filterPackets(parsed.packets, 'handshake', '');
  assert.equal(hsOnly.length, 4);
  const beaconSearch = filterPackets(parsed.packets, 'all', 'lab-wifi6e');
  assert.equal(beaconSearch.length, 1);

  // Round-trip re-encode produces identical packet count and magic header
  const reencoded = buildPcapBytes(parsed.packets, parsed.linkType);
  const reparsed = parsePcapBuffer(reencoded);
  assert.equal(reparsed.ok, true);
  assert.equal(reparsed.packets.length, 5);
  assert.equal(reparsed.handshakes[0].complete4Way, true);
});

test('parsePcapBuffer cleanly rejects invalid or pcapng files', () => {
  const bad = parsePcapBuffer(Uint8Array.from([1, 2, 3, 4, 5]));
  assert.equal(bad.ok, false);

  const pcapng = new Uint8Array(28);
  pcapng[0] = 0x0a;
  pcapng[1] = 0x0d;
  pcapng[2] = 0x0d;
  pcapng[3] = 0x0a;
  const ngRes = parsePcapBuffer(pcapng);
  assert.equal(ngRes.ok, false);
  assert.match(ngRes.error ?? '', /pcapng/i);
});
