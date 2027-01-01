import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bluetooth, Play, Square, Upload, Volume2 } from 'lucide-react';
import { CaptureRecord, GATT_SERVICES } from '../data/seedData';
import { decodeHexToUtf8AndDecimal } from '../utils/workbenchLogic';
import { classifyRealSignalDevice } from '../utils/liveSignalEngine';
import {
  FusedGpsFix,
  FusedRfDetection,
  liveDetectionToFusedDetection,
} from '../utils/sensorFusionEngine';
import { HeltecT114BlePanel } from './HeltecT114BlePanel';
import { UbertoothOnePanel } from './UbertoothOnePanel';
import { BleToolSuitePanel } from './BleToolSuitePanel';
import { KoalagotchiModulePanel } from './KoalagotchiModulePanel';
import { BlePacketSnifferPanel } from './BlePacketSnifferPanel';
import {
  type BleSnifferPacket,
  createAdvertisementPacket,
  createGattReadPacket,
} from '../utils/blePacketSnifferEngine';

interface BleAudioLabProps {
  onCaptureCollected?: (capture: CaptureRecord, templateKey: string) => number;
  onOpenDriversFlasher?: () => void;
  onOpenKaliCli?: (command?: string) => void;
  activeFusedGps?: FusedGpsFix | null;
  fusedDetectionCount?: number;
  onIngestFusedDetections?: (incoming: FusedRfDetection[]) => void;
  onUpdateFusedGps?: (fix: FusedGpsFix) => void;
  onEarnGuardedXp: (
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => number;
}

const TEST_TONES = [
  { label: '250 Hz Bass Check', freq: 250 },
  { label: '440 Hz Reference A4', freq: 440 },
  { label: '1,000 Hz Calibration', freq: 1000 },
  { label: '4,000 Hz Clarity', freq: 4000 },
];

export const BleAudioLab: React.FC<BleAudioLabProps> = ({
  onCaptureCollected,
  onOpenDriversFlasher,
  onOpenKaliCli,
  activeFusedGps = null,
  fusedDetectionCount = 0,
  onIngestFusedDetections,
  onUpdateFusedGps,
  onEarnGuardedXp,
}) => {
  const [bleSection, setBleSection] = useState<'koalagotchi' | 'sniffer' | 'suite' | 'ubertooth' | 'heltec' | 'gatt-audio'>('koalagotchi');
  const [selectedServiceUuid, setSelectedServiceUuid] = useState(GATT_SERVICES[0].uuid);
  const [customHex, setCustomHex] = useState('4B 6F 61 6C 61 4C 61 62 73');
  const [bleStatus, setBleStatus] = useState(
    'Complete BLE Tool Suite active. Use BLE Packet Sniffer, Web Bluetooth, Ubertooth, Heltec T114, or the GATT/Audio Deck.'
  );
  const [snifferPackets, setSnifferPackets] = useState<BleSnifferPacket[]>([]);
  const snifferNextSeqRef = useRef(1);
  const snifferSessionStartRef = useRef(Date.now());

  const appendSnifferPackets = (incoming: BleSnifferPacket[]) => {
    if (incoming.length === 0) return;
    setSnifferPackets((prev) => [...incoming.slice().reverse(), ...prev].slice(0, 300));
  };

  const [activeFreq, setActiveFreq] = useState(440);
  const [isPlayingTone, setIsPlayingTone] = useState(false);
  const [balance, setBalance] = useState(0);
  const [volume, setVolume] = useState(0.25);
  const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(null);
  const [localAudioName, setLocalAudioName] = useState('');

  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const pannerRef = useRef<StereoPannerNode | null>(null);

  const selectedService =
    GATT_SERVICES.find((s) => s.uuid === selectedServiceUuid) ?? GATT_SERVICES[0];

  const decodedHex = useMemo(() => decodeHexToUtf8AndDecimal(customHex), [customHex]);

  const stopTone = () => {
    try {
      oscRef.current?.stop();
      oscRef.current?.disconnect();
    } catch {
      // Already stopped
    }
    oscRef.current = null;
    setIsPlayingTone(false);
  };

  const startTone = (freq: number) => {
    stopTone();
    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContextCtor();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(volume, ctx.currentTime);

      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(balance, ctx.currentTime);
        osc.connect(gain);
        gain.connect(panner);
        panner.connect(ctx.destination);
        pannerRef.current = panner;
      } else {
        osc.connect(gain);
        gain.connect(ctx.destination);
      }

      osc.start();
      oscRef.current = osc;
      gainRef.current = gain;
      setActiveFreq(freq);
      setIsPlayingTone(true);
      onEarnGuardedXp(
        `ble:tone:${freq}`,
        12,
        'one-time',
        `Calibrated ${freq} Hz reference tone with Koalagotchi (+12 XP one-time).`
      );
    } catch {
      setIsPlayingTone(false);
    }
  };

  useEffect(() => {
    if (gainRef.current && audioCtxRef.current) {
      gainRef.current.gain.setValueAtTime(volume, audioCtxRef.current.currentTime);
    }
  }, [volume]);

  useEffect(() => {
    if (pannerRef.current && audioCtxRef.current) {
      pannerRef.current.pan.setValueAtTime(balance, audioCtxRef.current.currentTime);
    }
  }, [balance]);

  useEffect(() => {
    return () => {
      stopTone();
      if (localAudioUrl) {
        URL.revokeObjectURL(localAudioUrl);
      }
    };
  }, [localAudioUrl]);

  const handleRequestAuthorizedBle = async () => {
    const nav = navigator as Navigator & {
      bluetooth?: {
        requestDevice: (options: {
          acceptAllDevices: boolean;
          optionalServices: string[];
        }) => Promise<{
          name?: string;
          id: string;
          gatt?: {
            connect: () => Promise<{
              getPrimaryServices: () => Promise<
                Array<{
                  uuid: string;
                  getCharacteristics: () => Promise<
                    Array<{
                      uuid: string;
                      properties?: { read?: boolean; notify?: boolean };
                      readValue?: () => Promise<DataView>;
                    }>
                  >;
                }>
              >;
            }>;
          };
        }>;
      };
    };

    if (!nav.bluetooth) {
      setBleStatus('Web Bluetooth unavailable here; probing host built-in Bluetooth controller...');
      try {
        const res = await fetch('/api/live/ble-scan');
        const data = (await res.json()) as {
          detections?: Array<Parameters<typeof liveDetectionToFusedDetection>[0]>;
          note?: string;
        };
        const items = Array.isArray(data.detections) ? data.detections : [];
        if (items.length > 0 && onIngestFusedDetections) {
          onIngestFusedDetections(
            items.map((d) =>
              liveDetectionToFusedDetection(d, 'host-internal-ble', 'Host Built-In Bluetooth', activeFusedGps)
            )
          );
        }
        if (items.length > 0) {
          const advPackets = items.map((d) =>
            createAdvertisementPacket({
              seq: snifferNextSeqRef.current++,
              relativeMs: Date.now() - snifferSessionStartRef.current,
              deviceName: d.label,
              macOrDeviceId: d.identifier,
              channel: 37,
              rssiDbm: d.rssiDbm,
              rawHex: '02 01 06',
              source: 'host-hci',
              notes: `${d.vendor} · ${d.channelOrUuid}`,
            })
          );
          appendSnifferPackets(advPackets);
        }
        setBleStatus(
          data.note ||
            (items.length > 0
              ? `Collected ${items.length} host built-in Bluetooth peripheral(s) into Sensor Fusion & BLE Sniffer.`
              : 'Host built-in Bluetooth controller probed (0 visible peripherals). GATT library and BLE Sniffer ready.')
        );
      } catch {
        setBleStatus(
          'Host Bluetooth probe unavailable in this preview context. Continue exploring the built-in BLE Packet Sniffer and Bluetooth SIG GATT library.'
        );
      }
      return;
    }

    try {
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['battery_service', 'device_information', 'generic_access', 'heart_rate'],
      });
      const devLabel = device.name || 'Unnamed BLE Peripheral';
      let loggedGattReads = 0;

      if (device.gatt) {
        try {
          const server = await device.gatt.connect();
          const services = await server.getPrimaryServices();
          const gattPkts: BleSnifferPacket[] = [];
          for (const svc of services.slice(0, 4)) {
            const chars = await svc.getCharacteristics().catch(() => []);
            for (const ch of chars.slice(0, 6)) {
              if (ch.properties?.read && typeof ch.readValue === 'function') {
                try {
                  const dv = await ch.readValue();
                  const bytes = Array.from(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
                  gattPkts.push(
                    createGattReadPacket({
                      seq: snifferNextSeqRef.current++,
                      relativeMs: Date.now() - snifferSessionStartRef.current,
                      deviceName: devLabel,
                      macOrDeviceId: device.id,
                      serviceUuid: svc.uuid,
                      characteristicUuid: ch.uuid,
                      bytes,
                      source: 'web-bluetooth-gatt',
                    })
                  );
                } catch {
                  // Characteristic read protected
                }
              }
            }
          }
          if (gattPkts.length > 0) {
            appendSnifferPackets(gattPkts);
            loggedGattReads = gattPkts.length;
          }
        } catch {
          // GATT connection optional if peripheral is non-connectable
        }
      }

      setBleStatus(
        loggedGattReads > 0
          ? `Authorized device ${devLabel} (${device.id}) connected — logged ${loggedGattReads} GATT read(s) to BLE Sniffer & Sensor Fusion.`
          : `Authorized read-only device selected: ${devLabel} (${device.id}) — fused into Multi-Source Sensor Fusion.`
      );
      if (onIngestFusedDetections) {
        const classified = classifyRealSignalDevice({
          transport: 'BLE',
          nameOrSsid: devLabel,
          mac: device.id,
        });
        const fused = liveDetectionToFusedDetection(
          {
            id: `host-ble-${device.id}`,
            transport: 'BLE',
            category: classified.category,
            label: devLabel,
            identifier: device.id.toUpperCase(),
            vendor: classified.vendorHint,
            band: 'BLE 2.4 GHz',
            channelOrUuid: 'Host WebBLE GATT',
            securityOrClass: classified.matchedSignature || 'Authorized BLE Peripheral',
            rssiDbm: 0,
            matchedSignature: classified.matchedSignature,
            source: 'web-bluetooth',
            observedAtIso: new Date().toISOString(),
          },
          'host-internal-ble',
          'Phone / Host Internal BLE',
          activeFusedGps
        );
        onIngestFusedDetections([fused]);
      }
      onEarnGuardedXp(
        'ble:device-inspect',
        18,
        'cooldown',
        'Inspected authorized BLE peripheral with Koalagotchi (+18 XP).',
        45_000
      );
    } catch {
      setBleStatus(
        'Device picker cancelled or unavailable in embedded preview. BLE Packet Sniffer and GATT inspector remain ready.'
      );
    }
  };

  const handleLocalAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localAudioUrl) {
      URL.revokeObjectURL(localAudioUrl);
    }
    const url = URL.createObjectURL(file);
    setLocalAudioUrl(url);
    setLocalAudioName(file.name);
    onEarnGuardedXp(
      'ble:audio-upload',
      10,
      'cooldown',
      `Loaded local audio test track "${file.name}" into Koalagotchi Studio (+10 XP).`,
      45_000
    );
  };

  return (
    <section aria-label="Koalagotchi BLE GATT and Local Audio Lab" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#222D3A] pb-5">
        <div>
          <p className="text-xs font-mono text-[#E65C2E]">
            Koalagotchi Specialty Bay · Standard GATT Profiles & Local Audio Deck
          </p>
          <h1 className="text-2xl font-display font-bold text-[#F8FAFC] mt-1">
            Bluetooth GATT Explorer & Local Audio Studio
          </h1>
          <p className="text-sm text-[#9FB0C3] mt-1 max-w-2xl">
            Decode standard Bluetooth SIG GATT UUIDs and HCI payloads, and calibrate your own paired headphones, speakers, or car stereo through standard local OS audio output.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRequestAuthorizedBle}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <Bluetooth className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
          Inspect Authorized BLE Device
        </button>
      </div>

      <p
        className="text-xs text-[#CBD5E1] bg-[#11161D] border border-[#24303D] rounded-lg px-4 py-2.5"
        role="status"
      >
        {bleStatus}
      </p>

      <div
        role="tablist"
        aria-label="BLE Lab sections"
        className="flex flex-wrap items-center gap-1.5 p-1 bg-[#0B1017] border border-[#24303D] rounded-lg self-start"
      >
        {(
          [
            ['koalagotchi', 'Koalagotchi GATT / HCI & Audio'],
            ['sniffer', snifferPackets.length > 0 ? `BLE Packet Sniffer (${snifferPackets.length})` : 'BLE Packet Sniffer'],
            ['suite', 'Complete BLE Tool Suite'],
            ['ubertooth', 'Ubertooth One Lab'],
            ['heltec', 'Heltec T114 BLE'],
            ['gatt-audio', 'GATT Explorer & Audio Deck'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={bleSection === id}
            data-testid={`ble-section-${id}`}
            onClick={() => setBleSection(id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              bleSection === id
                ? 'bg-[#E65C2E] text-white'
                : 'text-[#9FB0C3] hover:text-white hover:bg-[#161E28]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {bleSection === 'koalagotchi' && (
        <KoalagotchiModulePanel onCaptureCollected={onCaptureCollected} />
      )}

      {bleSection === 'sniffer' && (
        <BlePacketSnifferPanel
          packets={snifferPackets}
          onAppendPackets={appendSnifferPackets}
          onClearPackets={() => setSnifferPackets([])}
          nextSeqRef={snifferNextSeqRef}
          sessionStartRef={snifferSessionStartRef}
          onLoadHexPayload={(hexPayload, sourceLabel) => {
            setCustomHex(hexPayload);
            setBleSection('gatt-audio');
            setBleStatus(`Loaded payload from ${sourceLabel} into the GATT Hex Decoder below.`);
          }}
          onCaptureCollected={onCaptureCollected}
          activeFusedGps={activeFusedGps}
          onIngestFusedDetections={onIngestFusedDetections}
          onEarnGuardedXp={onEarnGuardedXp}
        />
      )}

      {bleSection === 'suite' && (
        <BleToolSuitePanel
          onOpenKaliCli={onOpenKaliCli}
          onJumpToUbertooth={() => setBleSection('ubertooth')}
          onJumpToHeltec={() => setBleSection('heltec')}
        />
      )}

      {bleSection === 'heltec' && (
        <HeltecT114BlePanel
          onLoadHexPayload={(hexPayload, sourceLabel) => {
            setCustomHex(hexPayload);
            setBleSection('gatt-audio');
            setBleStatus(`Loaded Heltec T114 BLE payload from ${sourceLabel} into the GATT Hex Decoder below.`);
          }}
          onCaptureCollected={onCaptureCollected}
          onOpenDriversFlasher={onOpenDriversFlasher}
          activeFusedGps={activeFusedGps}
          fusedDetectionCount={fusedDetectionCount}
          onFusedBleFrame={(detection) => {
            onIngestFusedDetections?.([detection]);
            appendSnifferPackets([
              createAdvertisementPacket({
                seq: snifferNextSeqRef.current++,
                relativeMs: Date.now() - snifferSessionStartRef.current,
                deviceName: detection.label,
                macOrDeviceId: detection.identifier,
                channel: 37,
                rssiDbm: detection.rssiDbm,
                serviceUuid: detection.channelOrUuid,
                rawHex: '02 01 06',
                source: 'btmon-ingest',
                notes: `Heltec T114 · ${detection.band}`,
              }),
            ]);
          }}
          onFusedGpsFix={(fix) => onUpdateFusedGps?.(fix)}
          onEarnGuardedXp={onEarnGuardedXp}
        />
      )}

      {bleSection === 'ubertooth' && (
        <UbertoothOnePanel
          onLoadHexPayload={(hexPayload, sourceLabel) => {
            setCustomHex(hexPayload);
            setBleSection('gatt-audio');
            setBleStatus(`Loaded Ubertooth One BLE Link-Layer payload from ${sourceLabel} into the GATT Hex Decoder below.`);
          }}
          onCaptureCollected={onCaptureCollected}
          onOpenDriversFlasher={onOpenDriversFlasher}
          onOpenKaliCli={onOpenKaliCli}
          activeFusedGps={activeFusedGps}
          fusedDetectionCount={fusedDetectionCount}
          onFusedBleDetection={(detection) => {
            onIngestFusedDetections?.([detection]);
            appendSnifferPackets([
              createAdvertisementPacket({
                seq: snifferNextSeqRef.current++,
                relativeMs: Date.now() - snifferSessionStartRef.current,
                deviceName: detection.label,
                macOrDeviceId: detection.identifier,
                channel: 37,
                rssiDbm: detection.rssiDbm,
                serviceUuid: detection.channelOrUuid,
                rawHex: '02 01 06',
                source: 'btmon-ingest',
                notes: `Ubertooth One · ${detection.securityOrClass}`,
              }),
            ]);
          }}
          onEarnGuardedXp={onEarnGuardedXp}
        />
      )}

      {bleSection === 'gatt-audio' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: BLE GATT Profile Explorer & Hex Decoder */}
        <div className="lg:col-span-7 bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
              Standard Bluetooth SIG GATT Services
            </h2>
            <span className="text-xs font-mono text-[#8A9DB2]">Read-Only Spec Reference</span>
          </div>

          <div className="flex flex-wrap gap-1.5 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg">
            {GATT_SERVICES.map((svc) => (
              <button
                key={svc.uuid}
                type="button"
                onClick={() => {
                  setSelectedServiceUuid(svc.uuid);
                  setCustomHex(svc.characteristics[0]?.sampleHex ?? '');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedServiceUuid === svc.uuid
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-white'
                }`}
              >
                {svc.uuid} · {svc.name}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <p className="text-xs font-mono text-[#14B8A6]">
              Service UUID {selectedService.uuid} · {selectedService.category}
            </p>
            <p className="text-sm text-[#CBD5E1]">{selectedService.description}</p>
          </div>

          <div className="divide-y divide-[#222D3A] border-t border-[#222D3A]">
            {selectedService.characteristics.map((char) => {
              const parsed = decodeHexToUtf8AndDecimal(char.sampleHex);
              return (
                <div key={char.uuid} className="py-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#F8FAFC]">
                      {char.name}{' '}
                      <span className="font-mono font-normal text-xs text-[#8A9DB2]">
                        ({char.uuid})
                      </span>
                    </span>
                    <span className="text-xs font-mono text-[#8A9DB2]">
                      Properties: {char.properties.join(', ')}
                    </span>
                  </div>
                  <p className="text-xs text-[#9FB0C3]">{char.description}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#CBD5E1] pt-1 tabular-nums">
                    <span>Sample Hex: {char.sampleHex}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Decimal: [{parsed.decimal.join(', ')}]
                      {char.unit && parsed.decimal.length > 0
                        ? ` (${parsed.decimal[parsed.decimal.length - 1]} ${char.unit})`
                        : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCustomHex(char.sampleHex)}
                      className="text-[#14B8A6] hover:underline font-sans font-medium"
                    >
                      Load into Decoder
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Characteristic Hex Decoder */}
          <div className="pt-4 border-t border-[#222D3A] space-y-3">
            <label htmlFor="gatt-hex-input" className="block text-xs font-semibold text-[#F8FAFC]">
              Interactive GATT / HCI Payload Hex Decoder
            </label>
            <input
              id="gatt-hex-input"
              type="text"
              value={customHex}
              onChange={(e) => setCustomHex(e.target.value)}
              placeholder="e.g. 4B 6F 61 6C 61 4C 61 62 73"
              className="w-full px-3.5 py-2 text-xs font-mono rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3 tabular-nums">
              <div>
                <div className="text-[11px] font-sans text-[#8A9DB2]">UTF-8 / ASCII</div>
                <div className="text-[#14B8A6] font-semibold mt-0.5 break-all">{decodedHex.utf8}</div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-[#8A9DB2]">Decimal Bytes</div>
                <div className="text-[#F8FAFC] font-semibold mt-0.5 break-all">
                  {decodedHex.decimal.length > 0 ? decodedHex.decimal.join(', ') : 'None'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-[#8A9DB2]">Payload Size</div>
                <div className="text-[#F8FAFC] font-semibold mt-0.5">
                  {decodedHex.decimal.length} bytes ({decodedHex.bitLength} bits)
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Local Audio Calibration & Paired Speaker Test Deck */}
        <div className="lg:col-span-5 bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
              <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                Local Audio Calibration Deck
              </h2>
            </div>
            <span className="text-xs font-mono text-[#14B8A6]">
              {isPlayingTone ? `Playing ${activeFreq} Hz` : 'Idle'}
            </span>
          </div>

          <p className="text-xs text-[#9FB0C3] leading-relaxed">
            Outputs clean test tones or your own audio files strictly through your system’s active paired output (Bluetooth headphones, desk speakers, or your own paired car stereo).
          </p>

          <div className="space-y-2.5">
            <span className="text-xs font-semibold text-[#F8FAFC] block">
              Reference Sine Tones
            </span>
            <div className="grid grid-cols-2 gap-2">
              {TEST_TONES.map((tone) => {
                const active = isPlayingTone && activeFreq === tone.freq;
                return (
                  <button
                    key={tone.freq}
                    type="button"
                    onClick={() => (active ? stopTone() : startTone(tone.freq))}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#E65C2E] border-[#E65C2E] text-white'
                        : 'bg-[#161E28] border-[#2D3B4C] text-[#EDF2F7] hover:bg-[#1E2936]'
                    }`}
                  >
                    {active ? (
                      <Square className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                    )}
                    {tone.label}
                  </button>
                );
              })}
            </div>
            {isPlayingTone && (
              <button
                type="button"
                onClick={stopTone}
                className="w-full py-2 text-xs font-semibold rounded-lg bg-[#E65C2E] text-white hover:bg-[#D14D20]"
              >
                Stop Tone Output
              </button>
            )}
          </div>

          <div className="space-y-4 pt-3 border-t border-[#222D3A]">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="stereo-balance" className="font-medium text-[#CBD5E1]">
                  Stereo Channel Balance
                </label>
                <span className="font-mono text-[#14B8A6] tabular-nums">
                  {balance === 0
                    ? 'Center (0.0)'
                    : balance < 0
                    ? `Left ${Math.round(Math.abs(balance) * 100)}%`
                    : `Right ${Math.round(balance * 100)}%`}
                </span>
              </div>
              <input
                id="stereo-balance"
                type="range"
                min={-1}
                max={1}
                step={0.1}
                value={balance}
                onChange={(e) => setBalance(Number(e.target.value))}
                className="w-full accent-[#E65C2E]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="audio-volume" className="font-medium text-[#CBD5E1]">
                  Output Gain
                </label>
                <span className="font-mono text-[#14B8A6] tabular-nums">
                  {Math.round(volume * 100)}%
                </span>
              </div>
              <input
                id="audio-volume"
                type="range"
                min={0.05}
                max={0.8}
                step={0.05}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-full accent-[#14B8A6]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#222D3A] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F8FAFC]">
                Play Local Audio Track
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2936] text-[#F8FAFC] cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                Choose Audio File
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleLocalAudioUpload}
                  className="sr-only"
                />
              </label>
            </div>

            {localAudioUrl ? (
              <div className="space-y-2">
                <p className="text-xs font-mono text-[#CBD5E1] truncate">{localAudioName}</p>
                <audio controls src={localAudioUrl} className="w-full h-9" />
              </div>
            ) : (
              <p className="text-xs text-[#8A9DB2]">
                Load any local MP3 or WAV audio file to verify your paired speaker or car head-unit playback.
              </p>
            )}
          </div>
        </div>
      </div>
      )}
    </section>
  );
};
