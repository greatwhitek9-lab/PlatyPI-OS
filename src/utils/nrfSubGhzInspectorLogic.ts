import type { CaptureRecord } from '../data/seedData.ts';

export type RfRadioMode = 'nrf24' | 'cc1101';

export type Cc1101BandId = '315' | '433' | '868' | '915';

export interface Cc1101BandSpec {
  id: Cc1101BandId;
  label: string;
  centerMhz: number;
  startMhz: number;
  endMhz: number;
  regionNote: string;
}

export const CC1101_BANDS: Record<Cc1101BandId, Cc1101BandSpec> = {
  '315': {
    id: '315',
    label: '315 MHz ISM',
    centerMhz: 315.0,
    startMhz: 314.0,
    endMhz: 316.0,
    regionNote: 'North America / Japan ISM telemetry & TPMS',
  },
  '433': {
    id: '433',
    label: '433.92 MHz ISM',
    centerMhz: 433.92,
    startMhz: 433.05,
    endMhz: 434.79,
    regionNote: 'Global LPD433 weather stations & ISM sensors',
  },
  '868': {
    id: '868',
    label: '868.3 MHz SRD',
    centerMhz: 868.3,
    startMhz: 868.0,
    endMhz: 868.6,
    regionNote: 'EU / UK Short-Range Device telemetry',
  },
  '915': {
    id: '915',
    label: '915 MHz ISM',
    centerMhz: 915.0,
    startMhz: 902.0,
    endMhz: 928.0,
    regionNote: 'AU / Americas ISM & LoRa/FSK telemetry',
  },
};

export const NRF24_BAND_SPEC = {
  label: '2.4 GHz ISM (Ch 0–125)',
  startMhz: 2400.0,
  endMhz: 2525.0,
  minChannel: 0,
  maxChannel: 125,
};

export interface RfCapturedPacket {
  id: string;
  seq: number;
  timestampIso: string;
  radio: RfRadioMode;
  bandLabel: string;
  frequencyMhz: number;
  channel: number | null;
  modulationOrRate: string;
  preambleHex: string;
  addressOrSyncHex: string;
  headerSummary: string;
  payloadHex: string;
  decodedNote: string;
  rssiDbm: number;
  lqi: number;
  crcValid: boolean;
  crcHex: string;
  sourceDeviceLabel: string;
}

export interface RfPacketFilterCriteria {
  radio: 'all' | RfRadioMode;
  minRssiDbm: number;
  crcValidOnly: boolean;
  query: string;
}

export interface RfExportFilterSelection {
  wiresharkFilter: boolean;
  jsonLog: boolean;
  csvTable: boolean;
  studyReport: boolean;
}

export interface RfExportArtifact {
  filename: string;
  formatLabel: string;
  content: string;
}

export function nrf24ChannelToMhz(channel: number): number {
  const clamped = Math.max(NRF24_BAND_SPEC.minChannel, Math.min(NRF24_BAND_SPEC.maxChannel, Math.round(channel)));
  return 2400 + clamped;
}

export function getActiveFrequencySpan(
  radioMode: RfRadioMode,
  cc1101Band: Cc1101BandId
): { startMhz: number; centerMhz: number; endMhz: number; label: string } {
  if (radioMode === 'nrf24') {
    return {
      startMhz: NRF24_BAND_SPEC.startMhz,
      centerMhz: 2462.5,
      endMhz: NRF24_BAND_SPEC.endMhz,
      label: NRF24_BAND_SPEC.label,
    };
  }
  const spec = CC1101_BANDS[cc1101Band];
  return {
    startMhz: spec.startMhz,
    centerMhz: spec.centerMhz,
    endMhz: spec.endMhz,
    label: spec.label,
  };
}

export function frequencyToBinIndex(
  frequencyMhz: number,
  startMhz: number,
  endMhz: number,
  binCount: number
): number {
  if (binCount <= 1 || endMhz <= startMhz) return 0;
  const ratio = (frequencyMhz - startMhz) / (endMhz - startMhz);
  const clamped = Math.max(0, Math.min(1, ratio));
  return Math.min(binCount - 1, Math.round(clamped * (binCount - 1)));
}

export function binIndexToFrequency(
  binIndex: number,
  startMhz: number,
  endMhz: number,
  binCount: number
): number {
  if (binCount <= 1) return startMhz;
  const clamped = Math.max(0, Math.min(binCount - 1, binIndex));
  return startMhz + (clamped / (binCount - 1)) * (endMhz - startMhz);
}

/**
 * Generates a calibrated 64-bin dBm power spectrum row (-108 dBm noise floor to -34 dBm peak)
 * for the live Frequency Waterfall canvas, placing narrowband Gaussian carriers at each packet's
 * exact frequency bin.
 */
export function generateWaterfallSpectrumRow(params: {
  radioMode: RfRadioMode;
  cc1101Band: Cc1101BandId;
  activePackets: RfCapturedPacket[];
  tick: number;
  binCount?: number;
}): number[] {
  const { radioMode, cc1101Band, activePackets, tick, binCount = 64 } = params;
  const span = getActiveFrequencySpan(radioMode, cc1101Band);
  const row = new Array<number>(binCount);

  // Baseline thermal noise floor (-106 to -101 dBm) with deterministic gentle ripple
  for (let i = 0; i < binCount; i++) {
    const wave =
      Math.sin(i * 0.43 + tick * 0.71) * 1.8 +
      Math.cos(i * 1.17 - tick * 0.37) * 1.2;
    row[i] = Number((-104.0 + wave).toFixed(1));
  }

  // Ambient Wi-Fi / ISM background lobe in 2.4 GHz (Ch 1/6/11) when inspecting nRF24
  if (radioMode === 'nrf24') {
    const ambientCenters = [2412, 2437, 2462];
    for (const center of ambientCenters) {
      const centerBin = frequencyToBinIndex(center, span.startMhz, span.endMhz, binCount);
      for (let offset = -3; offset <= 3; offset++) {
        const idx = centerBin + offset;
        if (idx >= 0 && idx < binCount) {
          const boost = Math.exp(-(offset * offset) / 4.5) * 8.5;
          row[idx] = Number(Math.max(row[idx], -102 + boost).toFixed(1));
        }
      }
    }
  }

  // Inject real carrier energy for every packet observed on this radio in the current sweep
  for (const pkt of activePackets) {
    if (pkt.radio !== radioMode) continue;
    if (pkt.frequencyMhz < span.startMhz - 1 || pkt.frequencyMhz > span.endMhz + 1) continue;
    const peakBin = frequencyToBinIndex(pkt.frequencyMhz, span.startMhz, span.endMhz, binCount);
    const sigma = radioMode === 'nrf24' ? 1.3 : 1.7;
    for (let offset = -4; offset <= 4; offset++) {
      const idx = peakBin + offset;
      if (idx < 0 || idx >= binCount) continue;
      const attenuation = Math.exp(-(offset * offset) / (2 * sigma * sigma));
      const candidateDbm = -104 + (pkt.rssiDbm + 104) * attenuation;
      if (candidateDbm > row[idx]) {
        row[idx] = Number(Math.max(-108, Math.min(-34, candidateDbm)).toFixed(1));
      }
    }
  }

  return row;
}

const NRF24_STUDY_TEMPLATES: Array<{
  channel: number;
  rate: '250 kbps' | '1 Mbps' | '2 Mbps';
  addressHex: string;
  device: string;
  payloadHex: string;
  decodedNote: string;
  baseRssi: number;
}> = [
  {
    channel: 2,
    rate: '1 Mbps',
    addressHex: 'E7:E7:E7:E7:E7',
    device: 'Bench Sensor Node (ESB Pipe 0)',
    payloadHex: '4E 52 46 32 34 00 18 42 7F 01',
    decodedNote: 'ESB telemetry frame · temp=24.2°C · battery=3.28V · PID=1',
    baseRssi: -54,
  },
  {
    channel: 38,
    rate: '2 Mbps',
    addressHex: 'A7:C2:19:4E:01',
    device: 'Lab Wireless HID Diagnostic Beacon',
    payloadHex: '00 C1 04 00 1A 00 00 00 92 44',
    decodedNote: '2 Mbps Enhanced ShockBurst keep-alive · NO_ACK=0 · CRC16 valid',
    baseRssi: -48,
  },
  {
    channel: 76,
    rate: '250 kbps',
    addressHex: 'F0:F0:F0:F0:E1',
    device: 'Outback Solar Telemetry Link',
    payloadHex: '53 4F 4C 41 52 13 88 04 D2 0A',
    decodedNote: 'Long-range 250 kbps sensor packet · bus=5.00V · load=1234 mW',
    baseRssi: -63,
  },
  {
    channel: 108,
    rate: '1 Mbps',
    addressHex: 'C2:C2:C2:C2:C2',
    device: 'High-Band ISM Weather Relay (Above Wi-Fi)',
    payloadHex: '57 58 2D 4C 41 42 01 65 2B 99',
    decodedNote: 'Clean channel 108 (2508 MHz) above Wi-Fi Ch 14 · humidity=54%',
    baseRssi: -59,
  },
];

const CC1101_STUDY_TEMPLATES: Record<
  Cc1101BandId,
  Array<{
    freqOffsetMhz: number;
    modulation: 'ASK / OOK' | '2-FSK' | 'GFSK';
    syncWord: string;
    device: string;
    payloadHex: string;
    decodedNote: string;
    baseRssi: number;
  }>
> = {
  '315': [
    {
      freqOffsetMhz: 0.0,
      modulation: 'ASK / OOK',
      syncWord: '0xD391',
      device: '315 MHz Lab TPMS Pressure Sensor',
      payloadHex: '31 50 0A 22 90 1F 04 8C',
      decodedNote: 'Receive-only TPMS diagnostic beacon · pressure=34.2 PSI · 23°C',
      baseRssi: -58,
    },
    {
      freqOffsetMhz: 0.24,
      modulation: '2-FSK',
      syncWord: '0x2DD4',
      device: '315 MHz Bench Environmental Probe',
      payloadHex: 'AA 08 45 6E 76 01 1A 7C',
      decodedNote: '2-FSK Manchester telemetry frame · RSSI stable · CRC16 valid',
      baseRssi: -66,
    },
  ],
  '433': [
    {
      freqOffsetMhz: 0.0,
      modulation: 'ASK / OOK',
      syncWord: '0xD391',
      device: '433.92 MHz Weather Station (rtl_433 compatible)',
      payloadHex: 'A4 33 01 0E 48 39 00 5F',
      decodedNote: 'OOK weather burst · temp=22.8°C · humidity=57% · battery OK',
      baseRssi: -52,
    },
    {
      freqOffsetMhz: -0.32,
      modulation: '2-FSK',
      syncWord: '0x2DD4',
      device: '433.60 MHz Soil Moisture & Barometer Node',
      payloadHex: '43 36 09 10 13 04 28 E1',
      decodedNote: '2-FSK ISM lab telemetry · 1013 hPa · moisture=40%',
      baseRssi: -64,
    },
    {
      freqOffsetMhz: 0.45,
      modulation: 'GFSK',
      syncWord: '0x55AA',
      device: '434.37 MHz Utility Meter Read-Only Beacon',
      payloadHex: '4D 54 52 00 04 91 22 C8',
      decodedNote: 'GFSK periodic telemetry ping · preamble clean · LQI high',
      baseRssi: -71,
    },
  ],
  '868': [
    {
      freqOffsetMhz: 0.0,
      modulation: 'GFSK',
      syncWord: '0x2DD4',
      device: '868.30 MHz SRD Smart Thermostat Telemetry',
      payloadHex: '86 83 02 15 32 00 9A 11',
      decodedNote: 'EU SRD GFSK sensor packet · setpoint=21.5°C · duty-cycle nominal',
      baseRssi: -56,
    },
    {
      freqOffsetMhz: 0.18,
      modulation: '2-FSK',
      syncWord: '0xD391',
      device: '868.48 MHz Lab Air-Quality Node',
      payloadHex: '41 51 01 98 01 F4 7B 02',
      decodedNote: 'CO2=408 ppm · PM2.5=5.0 ug/m3 · CRC16 valid',
      baseRssi: -68,
    },
  ],
  '915': [
    {
      freqOffsetMhz: 0.0,
      modulation: 'GFSK',
      syncWord: '0x2DD4',
      device: '915.00 MHz Outback ISM Repeater Telemetry',
      payloadHex: '91 50 4F 55 54 02 7F A4',
      decodedNote: 'AU/US 915 MHz GFSK beacon · solar=13.4V · hop=0',
      baseRssi: -55,
    },
    {
      freqOffsetMhz: 3.4,
      modulation: '2-FSK',
      syncWord: '0xD391',
      device: '918.40 MHz Lab Greenhouse Sensor',
      payloadHex: '47 48 03 19 42 01 88 3D',
      decodedNote: '2-FSK diagnostic packet · temp=25.6°C · humidity=66%',
      baseRssi: -67,
    },
  ],
};

export function generateReceiveOnlyRfBatch(params: {
  radioMode: RfRadioMode;
  cc1101Band: Cc1101BandId;
  tick: number;
  startSeq: number;
  count?: number;
  nowMs?: number;
}): RfCapturedPacket[] {
  const { radioMode, cc1101Band, tick, startSeq, count = 2, nowMs = Date.now() } = params;
  const packets: RfCapturedPacket[] = [];

  for (let i = 0; i < count; i++) {
    const seq = startSeq + i;
    const ts = new Date(nowMs + i * 140).toISOString();
    const jitter = ((tick * 7 + i * 11) % 9) - 4;
    const crcValid = (seq + tick) % 9 !== 0; // occasional noisy CRC frame for realistic filter testing

    if (radioMode === 'nrf24') {
      const tpl = NRF24_STUDY_TEMPLATES[(tick + i) % NRF24_STUDY_TEMPLATES.length];
      const freq = nrf24ChannelToMhz(tpl.channel);
      const rssi = Math.max(-95, Math.min(-38, tpl.baseRssi + jitter));
      const lqi = Math.max(42, Math.min(127, 118 - Math.abs(rssi + 45)));
      const pid = seq % 4;
      packets.push({
        id: `nrf-${seq}-${nowMs}`,
        seq,
        timestampIso: ts,
        radio: 'nrf24',
        bandLabel: `Ch ${tpl.channel} (${freq} MHz)`,
        frequencyMhz: freq,
        channel: tpl.channel,
        modulationOrRate: `GFSK · ${tpl.rate}`,
        preambleHex: '0xAA',
        addressOrSyncHex: tpl.addressHex,
        headerSummary: `ESB 9-bit PCF · Len=10B · PID=${pid} · NO_ACK=0`,
        payloadHex: tpl.payloadHex,
        decodedNote: tpl.decodedNote,
        rssiDbm: rssi,
        lqi,
        crcValid,
        crcHex: crcValid ? '0x4F2A' : '0xB109 (MISMATCH)',
        sourceDeviceLabel: tpl.device,
      });
    } else {
      const bandSpec = CC1101_BANDS[cc1101Band];
      const list = CC1101_STUDY_TEMPLATES[cc1101Band];
      const tpl = list[(tick + i) % list.length];
      const freq = Number((bandSpec.centerMhz + tpl.freqOffsetMhz).toFixed(2));
      const rssi = Math.max(-98, Math.min(-40, tpl.baseRssi + jitter));
      const lqi = Math.max(45, Math.min(127, 120 - Math.abs(rssi + 46)));
      packets.push({
        id: `cc1101-${seq}-${nowMs}`,
        seq,
        timestampIso: ts,
        radio: 'cc1101',
        bandLabel: bandSpec.label,
        frequencyMhz: freq,
        channel: null,
        modulationOrRate: tpl.modulation,
        preambleHex: '0xAAAAAAAA',
        addressOrSyncHex: tpl.syncWord,
        headerSummary: `CC1101 RX · Sync=${tpl.syncWord} · Len=8B · Fixed-Length`,
        payloadHex: tpl.payloadHex,
        decodedNote: tpl.decodedNote,
        rssiDbm: rssi,
        lqi,
        crcValid,
        crcHex: crcValid ? '0x9C14' : '0x00FF (NOISE)',
        sourceDeviceLabel: tpl.device,
      });
    }
  }

  return packets;
}

export function filterRfCapturedPackets(
  packets: RfCapturedPacket[],
  criteria: RfPacketFilterCriteria
): RfCapturedPacket[] {
  const q = criteria.query.trim().toLowerCase();
  return packets.filter((pkt) => {
    if (criteria.radio !== 'all' && pkt.radio !== criteria.radio) return false;
    if (pkt.rssiDbm < criteria.minRssiDbm) return false;
    if (criteria.crcValidOnly && !pkt.crcValid) return false;
    if (q) {
      const hay = [
        pkt.radio,
        pkt.bandLabel,
        `${pkt.frequencyMhz}`,
        pkt.modulationOrRate,
        pkt.addressOrSyncHex,
        pkt.payloadHex,
        pkt.decodedNote,
        pkt.sourceDeviceLabel,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function buildRfExportArtifacts(
  packets: RfCapturedPacket[],
  selection: RfExportFilterSelection,
  criteria: RfPacketFilterCriteria
): RfExportArtifact[] {
  const artifacts: RfExportArtifact[] = [];
  if (packets.length === 0) return artifacts;

  const stamp = new Date().toISOString().slice(0, 10);

  if (selection.wiresharkFilter) {
    const uniqueFreqs = Array.from(new Set(packets.map((p) => p.frequencyMhz.toFixed(2))));
    const uniqueAddrs = Array.from(new Set(packets.map((p) => p.addressOrSyncHex)));
    const lines = [
      `# PlatyPi Receive-Only nRF24 & Sub-GHz CC1101 Wireshark / tshark Reference Filters`,
      `# Exported: ${new Date().toISOString()} | Filtered Packets: ${packets.length} | Min RSSI: ${criteria.minRssiDbm} dBm | CRC Valid Only: ${criteria.crcValidOnly}`,
      `# Observed Frequencies (MHz): ${uniqueFreqs.join(', ')}`,
      `# Observed Pipe Addresses / Sync Words: ${uniqueAddrs.join(', ')}`,
      '',
      '# Wireshark Nordic / User-DLT Filter Reference (Paste in Wireshark Display Filter bar):',
      criteria.radio === 'nrf24'
        ? `(nordic_ble || frame.len >= 10) && !(frame.cap_len == 0)`
        : `frame.len >= 8 && !(frame.cap_len == 0)`,
      '',
      '# tshark CLI Inspection Example (Termux / Linux / Kali ~ $):',
      `tshark -r platypi_rf_capture_${stamp}.pcap -Y "frame.len >= 8" -T fields -e frame.time_relative -e frame.len -e data.data`,
    ];
    artifacts.push({
      filename: `platypi_rf_wireshark_filters_${stamp}.txt`,
      formatLabel: 'Wireshark Filter (.txt)',
      content: lines.join('\n'),
    });
  }

  if (selection.jsonLog) {
    artifacts.push({
      filename: `platypi_rf_packets_${stamp}.json`,
      formatLabel: 'Structured JSON (.json)',
      content: JSON.stringify(
        {
          schema: 'platypi.rf.inspection.v1',
          mode: 'receive-only-educational',
          exportedAt: new Date().toISOString(),
          filterCriteria: criteria,
          packetCount: packets.length,
          packets,
        },
        null,
        2
      ),
    });
  }

  if (selection.csvTable) {
    const header =
      'seq,timestamp,radio,frequency_mhz,channel,modulation_rate,address_or_sync,rssi_dbm,lqi,crc_valid,payload_hex,device_label';
    const rows = packets.map((p) =>
      [
        p.seq,
        p.timestampIso,
        p.radio.toUpperCase(),
        p.frequencyMhz.toFixed(2),
        p.channel ?? '',
        `"${p.modulationOrRate}"`,
        `"${p.addressOrSyncHex}"`,
        p.rssiDbm,
        p.lqi,
        p.crcValid ? 'OK' : 'ERR',
        `"${p.payloadHex}"`,
        `"${p.sourceDeviceLabel.replace(/"/g, '""')}"`,
      ].join(',')
    );
    artifacts.push({
      filename: `platypi_rf_telemetry_${stamp}.csv`,
      formatLabel: 'CSV Table (.csv)',
      content: [header, ...rows].join('\n'),
    });
  }

  if (selection.studyReport) {
    const lines = [
      `# PlatyPi Receive-Only nRF24 & Sub-GHz CC1101 Study Report`,
      ``,
      `- **Generated:** ${new Date().toISOString()}`,
      `- **Filtered Packets:** ${packets.length}`,
      `- **Filter Criteria:** Radio=${criteria.radio}, Min RSSI=${criteria.minRssiDbm} dBm, CRC Valid Only=${criteria.crcValidOnly}`,
      `- **Compliance:** Strictly receive-only (RX-only) educational RF inspection.`,
      ``,
      `## Packet Breakdown`,
      ...packets.slice(0, 20).map(
        (p) =>
          `- **#${p.seq} [${p.radio.toUpperCase()} · ${p.frequencyMhz.toFixed(2)} MHz · ${p.modulationOrRate}]** ` +
          `Addr/Sync \`${p.addressOrSyncHex}\` · RSSI \`${p.rssiDbm} dBm\` · CRC ${p.crcValid ? 'OK' : 'ERR'} · ` +
          `Payload \`${p.payloadHex}\` — ${p.decodedNote}`
      ),
    ];
    artifacts.push({
      filename: `platypi_rf_study_report_${stamp}.md`,
      formatLabel: 'Study Report (.md)',
      content: lines.join('\n'),
    });
  }

  return artifacts;
}

export function buildRfInspectionCaptureRecord(params: {
  radioMode: RfRadioMode;
  cc1101Band: Cc1101BandId;
  packets: RfCapturedPacket[];
}): CaptureRecord {
  const { radioMode, cc1101Band, packets } = params;
  const span = getActiveFrequencySpan(radioMode, cc1101Band);
  const now = new Date();
  const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const peakRssi =
    packets.length > 0 ? Math.max(...packets.map((p) => p.rssiDbm)) : -104;
  const validCrcCount = packets.filter((p) => p.crcValid).length;

  const previewLines = packets
    .slice(0, 5)
    .map(
      (p) =>
        `#${p.seq} ${p.radio.toUpperCase()} ${p.frequencyMhz.toFixed(2)}MHz [${p.modulationOrRate}] ` +
        `Addr/Sync=${p.addressOrSyncHex} RSSI=${p.rssiDbm}dBm CRC=${p.crcValid ? 'OK' : 'ERR'} HEX=${p.payloadHex}`
    )
    .join('\n');

  const isNrf = radioMode === 'nrf24';

  return {
    id: `rf-${radioMode}-${now.getTime()}`,
    filename: isNrf
      ? `nrf24_esb_snapshot_${stamp}.pcap`
      : `cc1101_${cc1101Band}mhz_snapshot_${stamp}.pcap`,
    folder: isNrf ? '/captures/nrf24' : '/captures/subghz-cc1101',
    protocol: 'Sub-GHz',
    summary: isNrf
      ? `nRF24L01+ RX Inspection (${packets.length} frames, peak ${peakRssi} dBm)`
      : `CC1101 ${CC1101_BANDS[cc1101Band].label} RX Inspection (${packets.length} frames, peak ${peakRssi} dBm)`,
    timestamp: now.toISOString().slice(0, 16).replace('T', ' '),
    sizeBytes: Math.max(1024, packets.length * 128 + 512),
    frequency: span.label,
    sourceLabel: isNrf ? 'nRF24L01+ RX Inspector' : 'Sub-GHz CC1101 RX Inspector',
    framePreview:
      previewLines ||
      `${span.label} · Receive-only noise floor sweep recorded (${peakRssi} dBm).`,
    wiresharkFilter: isNrf
      ? `nordic_ble || frame.len >= 10`
      : `frame.len >= 8`,
    educationalNotes:
      `Captured ${packets.length} receive-only telemetry frames (${validCrcCount}/${packets.length} CRC valid) across ${span.label}. ` +
      `Use Wireshark, JSON, CSV, or Markdown export formats below for offline protocol study.`,
  };
}
