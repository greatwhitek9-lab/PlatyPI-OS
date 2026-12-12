import type { RtlPowerFrame } from './liveSignalEngine.ts';

export type SdrAdapterId = 'hackrf-one' | 'rtl-sdr-v4' | 'rtl-sdr-v3';
export type SdrHostOs = 'windows' | 'linux-wsl2';

export interface SdrHardwareProfile {
  id: SdrAdapterId;
  name: string;
  shortLabel: string;
  vendorName: string;
  usbVendorId: number;
  usbProductIds: number[];
  freqMinMhz: number;
  freqMaxMhz: number;
  maxSampleRateMsps: number;
  adcBits: number;
  sweepTool: 'hackrf_sweep' | 'rtl_power';
  probeTool: 'hackrf_info' | 'rtl_test';
  rxCapabilities: string[];
  driverNote: string;
}

export interface SdrSweepConfig {
  adapterId: SdrAdapterId;
  startMhz: number;
  endMhz: number;
  binWidthKhz: number;
  lnaGainDb: number;
  policyMode: 'receive-only';
}

export interface SdrCommandStep {
  step: number;
  title: string;
  description: string;
  command: string;
}

export const SDR_HARDWARE_PROFILES: Record<SdrAdapterId, SdrHardwareProfile> = {
  'hackrf-one': {
    id: 'hackrf-one',
    name: 'Great Scott Gadgets HackRF One',
    shortLabel: 'HackRF One',
    vendorName: 'Great Scott Gadgets',
    usbVendorId: 0x1d50,
    usbProductIds: [0x6089, 0x604b, 0xcc15],
    freqMinMhz: 1,
    freqMaxMhz: 6000,
    maxSampleRateMsps: 20,
    adcBits: 8,
    sweepTool: 'hackrf_sweep',
    probeTool: 'hackrf_info',
    rxCapabilities: [
      '1 MHz – 6 GHz wideband RF spectrum (Sub-GHz, 2.4 GHz, 5 GHz Wi-Fi, BLE, ADS-B, Drone FPV)',
      'Up to 20 MSPS instantaneous capture bandwidth',
      'Fast sweep via hackrf_sweep (up to 8 GHz/sec)',
      'Strict Receive-Only OS lock (TX disabled inside PlatyPi)',
    ],
    driverNote: 'Windows: Zadig WinUSB driver on Interface 0 + hackrf-tools in PATH. Linux: libhackrf + hackrf package.',
  },
  'rtl-sdr-v4': {
    id: 'rtl-sdr-v4',
    name: 'RTL-SDR Blog v4 (R828D + RTL2832U)',
    shortLabel: 'RTL-SDR v4',
    vendorName: 'RTL-SDR Blog / Realtek',
    usbVendorId: 0x0bda,
    usbProductIds: [0x2838, 0x2832],
    freqMinMhz: 0.5,
    freqMaxMhz: 1766,
    maxSampleRateMsps: 3.2,
    adcBits: 8,
    sweepTool: 'rtl_power',
    probeTool: 'rtl_test',
    rxCapabilities: [
      '500 kHz – 1.766 GHz HF/VHF/UHF/L-Band reception with built-in upconverter',
      '1090 MHz ADS-B aircraft & helicopter tracking (dump1090 / readsb)',
      '433 / 868 / 915 MHz ISM & LoRa / TPMS / weather telemetry (rtl_433)',
      'Hardware receive-only architecture (physically incapable of RF TX)',
    ],
    driverNote: 'Windows: Zadig WinUSB on Bulk-In Interface 0 + latest Blog v4 librtlsdr.dll. Linux: librtlsdr / rtl-sdr.',
  },
  'rtl-sdr-v3': {
    id: 'rtl-sdr-v3',
    name: 'RTL-SDR Blog v3 / Generic RTL2832U (R820T2)',
    shortLabel: 'RTL-SDR v3',
    vendorName: 'Realtek Semiconductor',
    usbVendorId: 0x0bda,
    usbProductIds: [0x2838, 0x2832],
    freqMinMhz: 24,
    freqMaxMhz: 1766,
    maxSampleRateMsps: 2.8,
    adcBits: 8,
    sweepTool: 'rtl_power',
    probeTool: 'rtl_test',
    rxCapabilities: [
      '24 MHz – 1.766 GHz VHF/UHF/Sub-GHz & 1090 MHz ADS-B reception',
      '1 PPM TCXO stability for narrowband telemetry & trunking',
      'Native rtl_power spectrum sweeps & dump1090 local airspace feed',
      'Hardware receive-only architecture',
    ],
    driverNote: 'Windows: Zadig WinUSB driver + rtl-sdr binaries in PATH. Linux: blacklist dvb_usb_rtl28xxu + rtl-sdr.',
  },
};

export const SDR_WEBUSB_FILTERS: Array<{ vendorId: number; productId?: number }> = [
  { vendorId: 0x1d50, productId: 0x6089 }, // HackRF One
  { vendorId: 0x1d50, productId: 0x604b }, // HackRF Jawbreaker
  { vendorId: 0x1d50, productId: 0xcc15 }, // Rad1o
  { vendorId: 0x0bda, productId: 0x2838 }, // RTL-SDR RTL2838 / Blog v3 & v4
  { vendorId: 0x0bda, productId: 0x2832 }, // Generic RTL2832U
];

export function validateSdrSweepConfig(config: SdrSweepConfig): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const profile = SDR_HARDWARE_PROFILES[config.adapterId];
  if (!profile) {
    return { valid: false, errors: ['Unknown SDR hardware adapter profile.'] };
  }
  if (config.policyMode !== 'receive-only') {
    errors.push('PlatyPi enforces strictly receive-only operation for all SDR adapters.');
  }
  if (!Number.isFinite(config.startMhz) || !Number.isFinite(config.endMhz)) {
    errors.push('Start and end frequencies must be valid numbers in MHz.');
  } else {
    if (config.startMhz < profile.freqMinMhz || config.endMhz > profile.freqMaxMhz) {
      errors.push(
        `${profile.shortLabel} supports ${profile.freqMinMhz}–${profile.freqMaxMhz} MHz. Adjust frequency span to stay within hardware limits.`
      );
    }
    if (config.endMhz <= config.startMhz) {
      errors.push('End frequency must be strictly greater than start frequency.');
    }
    if (config.endMhz - config.startMhz > 1500) {
      errors.push('Limit single live sweep span to <= 1,500 MHz for responsive FFT plotting.');
    }
  }
  if (config.binWidthKhz < 5 || config.binWidthKhz > 5000) {
    errors.push('FFT bin width must be between 5 kHz and 5,000 kHz.');
  }
  if (config.lnaGainDb < 0 || config.lnaGainDb > 48) {
    errors.push('LNA gain must be between 0 dB and 48 dB.');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Parses real `hackrf_sweep` CSV rows (each row is a 5 MHz sub-band segment) and merges
 * contiguous segments from the latest sweep into sorted frequency/dBm bins.
 * Format: date, time, hz_low, hz_high, hz_bin_width, num_samples, dB, dB, ...
 */
export function parseHackrfSweepCsv(csvText: string): RtlPowerFrame | null {
  const segments: Array<{ hzLow: number; hzHigh: number; stepHz: number; bins: number[]; ts: string }> = [];

  for (const rawLine of csvText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || /^date/i.test(line)) continue;
    const cols = line.split(',').map((c) => c.trim());
    if (cols.length < 8) continue;

    const hzLow = Number(cols[2]);
    const hzHigh = Number(cols[3]);
    const stepHz = Number(cols[4]);
    if (!Number.isFinite(hzLow) || !Number.isFinite(hzHigh) || hzHigh <= hzLow) continue;

    const bins = cols
      .slice(6)
      .map((v) => Number(v))
      .filter((v) => Number.isFinite(v));
    if (bins.length === 0) continue;

    segments.push({
      hzLow,
      hzHigh,
      stepHz: Number.isFinite(stepHz) && stepHz > 0 ? stepHz : (hzHigh - hzLow) / bins.length,
      bins,
      ts: `${cols[0]} ${cols[1]}`.trim(),
    });
  }

  if (segments.length === 0) return null;

  // Deduplicate by hzLow keeping the newest reading for each segment, then sort ascending by frequency
  const byFreq = new Map<number, (typeof segments)[number]>();
  for (const seg of segments) {
    byFreq.set(seg.hzLow, seg);
  }
  const ordered = Array.from(byFreq.values()).sort((a, b) => a.hzLow - b.hzLow);

  const allBins: number[] = [];
  for (const seg of ordered) {
    allBins.push(...seg.bins);
  }

  return {
    startMhz: Number((ordered[0].hzLow / 1e6).toFixed(4)),
    endMhz: Number((ordered[ordered.length - 1].hzHigh / 1e6).toFixed(4)),
    stepKhz: Number((ordered[0].stepHz / 1e3).toFixed(2)),
    binsDbm: allBins,
    timestampLabel: ordered[ordered.length - 1].ts || new Date().toISOString(),
  };
}

export function buildSdrSetupCommands(
  adapterId: SdrAdapterId,
  startMhz: number,
  endMhz: number,
  hostOs: SdrHostOs
): SdrCommandStep[] {
  const s = Math.round(startMhz);
  const e = Math.round(endMhz);

  if (adapterId === 'hackrf-one') {
    if (hostOs === 'windows') {
      return [
        {
          step: 1,
          title: 'Install WinUSB Driver via Zadig & Verify HackRF One',
          description:
            'In Zadig select "HackRF One" (VID 1D50 / PID 6089) → Install WinUSB, then confirm hardware detection.',
          command: 'hackrf_info',
        },
        {
          step: 2,
          title: 'Run Receive-Only Wideband Spectrum Sweep (.csv)',
          description: `Captures real ${s}–${e} MHz RF power bins from your HackRF One for import into PlatyPi.`,
          command: `hackrf_sweep -f ${s}:${e} -w 250000 -l 24 -g 20 -1 -r .\\captures\\hackrf_${s}_${e}mhz.csv`,
        },
        {
          step: 3,
          title: 'Optional: Live 1090 MHz ADS-B Local Feed (No Emulation)',
          description: 'Run readsb/dump1090 with HackRF/SoapySDR and point DUMP1090_URL in .env to http://127.0.0.1:8080/data/aircraft.json.',
          command: 'set DUMP1090_URL=http://127.0.0.1:8080/data/aircraft.json',
        },
      ];
    }

    return [
      {
        step: 1,
        title: 'Install libhackrf Tools & Verify USB Permissions',
        description: 'Confirm HackRF One (1d50:6089) is recognized over USB without root issues.',
        command: 'sudo apt install -y hackrf && lsusb | grep 1d50 && hackrf_info',
      },
      {
        step: 2,
        title: 'Capture Live Receive-Only HackRF Sweep (.csv)',
        description: `Sweeps ${s}–${e} MHz in receive-only mode and outputs standard hackrf_sweep CSV.`,
        command: `hackrf_sweep -f ${s}:${e} -w 250000 -l 24 -g 20 -1 > ./captures/hackrf_${s}_${e}mhz.csv`,
      },
      {
        step: 3,
        title: 'Verify Local PlatyPi Live Probe',
        description: 'Confirm PlatyPi server can read your connected HackRF One directly.',
        command: 'curl -s http://localhost:3000/api/live/sdr-probe',
      },
    ];
  }

  // RTL-SDR v3 / v4
  if (hostOs === 'windows') {
    return [
      {
        step: 1,
        title: 'Install WinUSB via Zadig & Verify RTL-SDR Dongle',
        description:
          'In Zadig pick "Bulk-In, Interface (Interface 0)" (VID 0BDA / PID 2838) → WinUSB, then run rtl_test.',
        command: 'rtl_test -t',
      },
      {
        step: 2,
        title: 'Capture Real RF Spectrum Sweep with rtl_power (.csv)',
        description: `Records genuine measured dBm bins across ${s}–${e} MHz for PlatyPi FFT & Waterfall import.`,
        command: `rtl_power -f ${s}M:${e}M:50k -g 32 -1 .\\captures\\rtlsdr_${s}_${e}mhz.csv`,
      },
      {
        step: 3,
        title: 'Run Local 1090 MHz ADS-B Receiver for Live Aircraft & Helis',
        description: 'Feeds live local 1090 MHz aircraft/helicopters straight into PlatyPi via DUMP1090_URL.',
        command: 'dump1090 --interactive --net --write-json .\\adsb_json',
      },
    ];
  }

  return [
    {
      step: 1,
      title: 'Blacklist DVB Kernel Module & Verify RTL-SDR',
      description: 'Prevents the Linux TV tuner driver from grabbing the RTL2832U dongle.',
      command: 'sudo apt install -y rtl-sdr rtl-433 && lsusb | grep 0bda && rtl_test -t',
    },
    {
      step: 2,
      title: 'Capture Real Sub-GHz / VHF / UHF Sweep (.csv)',
      description: `Captures real measured RF spectrum across ${s}–${e} MHz via rtl_power.`,
      command: `rtl_power -f ${s}M:${e}M:50k -g 32 -1 ./captures/rtlsdr_${s}_${e}mhz.csv`,
    },
    {
      step: 3,
      title: 'Decode Real Sub-GHz ISM Telemetry (433/915 MHz) or ADS-B',
      description: 'Receive real local weather sensors, TPMS, and 1090 MHz aircraft with zero emulation.',
      command: 'rtl_433 -f 915M -F json',
    },
  ];
}
