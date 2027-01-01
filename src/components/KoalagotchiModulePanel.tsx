/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bluetooth,
  Download,
  HardDrive,
  Headphones,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import type { CaptureRecord } from '../data/seedData';
import { buildBleGattPcapBytes } from '../utils/gotchiModulesEngine';
import { encodeUint8ArrayToBase64 } from '../utils/capturesFolderEngine';
import { downloadBinaryFile } from '../utils/browserDownload';
import {
  AUDIO_EQ_PRESETS,
  BLE_GATT_PRESETS,
  DEFAULT_KOALA_AUDIO_PREFS,
  getAudioEqPreset,
  getBleGattPreset,
  KOALA_AUDIO_PREFS_STORAGE_KEY,
  normalizeKoalaAudioPrefs,
  type KoalaAudioPreferences,
} from '../utils/bleAudioPresets';

interface HciControllerInfo {
  name: string;
  address: string;
  status: 'UP' | 'DOWN';
  bus: string;
}

interface GattLogItem {
  id: string;
  timestamp: string;
  deviceName: string;
  serviceUuid: string;
  characteristicUuid: string;
  hexPayload: string;
}

interface KoalagotchiModulePanelProps {
  onCaptureCollected?: (capture: CaptureRecord, templateKey: string) => number;
}

interface WebBluetoothCharacteristicLike {
  uuid: string;
  properties?: { read?: boolean };
  readValue?: () => Promise<DataView>;
}

interface WebBluetoothServiceLike {
  uuid: string;
  getCharacteristics: () => Promise<WebBluetoothCharacteristicLike[]>;
}

interface WebBluetoothDeviceLike {
  name?: string;
  id?: string;
  gatt?: {
    connected?: boolean;
    connect: () => Promise<{
      getPrimaryServices: () => Promise<WebBluetoothServiceLike[]>;
    }>;
    disconnect?: () => void;
  };
}

export const KoalagotchiModulePanel: React.FC<KoalagotchiModulePanelProps> = ({
  onCaptureCollected,
}) => {
  const [hciControllers, setHciControllers] = useState<HciControllerInfo[]>([]);
  const [hciNote, setHciNote] = useState<string>('');
  const [probingHci, setProbingHci] = useState<boolean>(false);

  const [gattStatus, setGattStatus] = useState<string>(
    'Ready to connect an authorized BLE peripheral via Web Bluetooth GATT.'
  );
  const [gattLogs, setGattLogs] = useState<GattLogItem[]>([]);
  const [connectingGatt, setConnectingGatt] = useState<boolean>(false);
  const [pcapStatus, setPcapStatus] = useState<string>('');

  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedSinkId, setSelectedSinkId] = useState<string>('default');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState<string>('');
  const [audioPrefs, setAudioPrefs] = useState<KoalaAudioPreferences>(() => {
    try {
      const raw = window.localStorage.getItem(KOALA_AUDIO_PREFS_STORAGE_KEY);
      return raw ? normalizeKoalaAudioPrefs(JSON.parse(raw)) : { ...DEFAULT_KOALA_AUDIO_PREFS };
    } catch {
      return { ...DEFAULT_KOALA_AUDIO_PREFS };
    }
  });
  const [audioNotice, setAudioNotice] = useState<string>('');
  const [activeToneHz, setActiveToneHz] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const bassFilterRef = useRef<BiquadFilterNode | null>(null);
  const midFilterRef = useRef<BiquadFilterNode | null>(null);
  const trebleFilterRef = useRef<BiquadFilterNode | null>(null);
  const pannerRef = useRef<StereoPannerNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const testOscRef = useRef<OscillatorNode | null>(null);

  const activeBlePreset = getBleGattPreset(audioPrefs.blePresetId);
  const activeEqPreset = getAudioEqPreset(audioPrefs.presetId);
  const gainPercent = audioPrefs.gainPercent;
  const loopAudio = audioPrefs.loopAudio;

  const probeHci = useCallback(async () => {
    setProbingHci(true);
    try {
      const resp = await fetch('/api/ble/hci-status');
      const data = await resp.json();
      if (resp.ok && data?.ok) {
        setHciControllers(Array.isArray(data.controllers) ? data.controllers : []);
        setHciNote(typeof data.note === 'string' ? data.note : '');
      } else {
        setHciNote('Unable to query host Bluetooth HCI controllers.');
      }
    } catch {
      setHciNote('Bluetooth HCI status endpoint did not respond.');
    } finally {
      setProbingHci(false);
    }
  }, []);

  const refreshAudioOutputs = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      setAudioNotice('Browser audio output selection is unavailable in this context.');
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices.filter((d) => d.kind === 'audiooutput');
      setAudioDevices(outputs);
      if (outputs.length === 0) {
        setAudioNotice('Using system default audio output (connect headphones or speaker to route).');
      } else {
        setAudioNotice(`Found ${outputs.length} audio output device(s).`);
      }
    } catch {
      setAudioNotice('Audio device enumeration requires browser permission; default output remains active.');
    }
  }, []);

  useEffect(() => {
    void probeHci();
    void refreshAudioOutputs();
  }, [probeHci, refreshAudioOutputs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(KOALA_AUDIO_PREFS_STORAGE_KEY, JSON.stringify(audioPrefs));
    } catch {
      // Ignore storage access errors
    }
  }, [audioPrefs]);

  useEffect(() => {
    return () => {
      try {
        testOscRef.current?.stop();
        testOscRef.current?.disconnect();
      } catch {
        // Already stopped
      }
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const ensureEqGraph = useCallback(() => {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContextCtor();
    }
    const ctx = audioCtxRef.current;
    if (!bassFilterRef.current) {
      const bass = ctx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 180;
      const mid = ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1100;
      mid.Q.value = 1.1;
      const treble = ctx.createBiquadFilter();
      treble.type = 'highshelf';
      treble.frequency.value = 4200;
      const gain = ctx.createGain();
      bass.connect(mid);
      mid.connect(treble);
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        treble.connect(panner);
        panner.connect(gain);
        pannerRef.current = panner;
      } else {
        treble.connect(gain);
      }
      gain.connect(ctx.destination);
      bassFilterRef.current = bass;
      midFilterRef.current = mid;
      trebleFilterRef.current = treble;
      masterGainRef.current = gain;
    }
    return ctx;
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, gainPercent / 100));
    }
    if (audioCtxRef.current) {
      const t = audioCtxRef.current.currentTime;
      bassFilterRef.current?.gain.setValueAtTime(audioPrefs.bassDb, t);
      midFilterRef.current?.gain.setValueAtTime(audioPrefs.midDb, t);
      trebleFilterRef.current?.gain.setValueAtTime(audioPrefs.trebleDb, t);
      pannerRef.current?.pan.setValueAtTime(audioPrefs.pan, t);
      masterGainRef.current?.gain.setValueAtTime(
        activeToneHz ? Math.max(0.05, gainPercent / 250) : Math.max(0, Math.min(1, gainPercent / 100)),
        t
      );
    }
  }, [gainPercent, audioPrefs.bassDb, audioPrefs.midDb, audioPrefs.trebleDb, audioPrefs.pan, activeToneHz]);

  const attachElementToEq = useCallback(() => {
    if (!audioRef.current || mediaSourceRef.current) return;
    try {
      const ctx = ensureEqGraph();
      if (ctx.state === 'suspended') void ctx.resume();
      const src = ctx.createMediaElementSource(audioRef.current);
      src.connect(bassFilterRef.current!);
      mediaSourceRef.current = src;
    } catch {
      // Fallback to native audio element playback without EQ graph
    }
  }, [ensureEqGraph]);

  const toggleTestTone = (freqHz: number) => {
    try {
      if (testOscRef.current) {
        testOscRef.current.stop();
        testOscRef.current.disconnect();
        testOscRef.current = null;
      }
      if (activeToneHz === freqHz) {
        setActiveToneHz(null);
        setAudioNotice('Stopped reference calibration tone.');
        return;
      }
      const ctx = ensureEqGraph();
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqHz, ctx.currentTime);
      osc.connect(bassFilterRef.current!);
      osc.start();
      testOscRef.current = osc;
      setActiveToneHz(freqHz);
      setAudioNotice(`Playing ${freqHz} Hz test tone with "${activeEqPreset.label}" EQ preset.`);
    } catch {
      setActiveToneHz(null);
      setAudioNotice('Audio playback unavailable in this browser context.');
    }
  };

  const handleSinkChange = async (sinkId: string) => {
    setSelectedSinkId(sinkId);
    const el = audioRef.current as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (!el || typeof el.setSinkId !== 'function') {
      setAudioNotice('Output routing (setSinkId) requires Chromium/Edge over HTTPS or localhost.');
      return;
    }
    try {
      await el.setSinkId(sinkId);
      setAudioNotice('Routed custom audio stream to selected connected device.');
    } catch (err: unknown) {
      setAudioNotice(err instanceof Error ? err.message : 'Could not switch audio output device.');
    }
  };

  const handleConnectWebBleGatt = async () => {
    const nav = navigator as Navigator & {
      bluetooth?: {
        requestDevice: (opts: {
          acceptAllDevices: boolean;
          optionalServices: string[];
        }) => Promise<WebBluetoothDeviceLike>;
      };
    };
    if (!nav.bluetooth || typeof nav.bluetooth.requestDevice !== 'function') {
      setGattStatus(
        'Web Bluetooth is unavailable in this browser (use Chromium/Edge over HTTPS or localhost, or use Linux HCI/Ubertooth).'
      );
      return;
    }

    setConnectingGatt(true);
    setGattStatus('Select your BLE peripheral in the browser pairing prompt...');
    try {
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: activeBlePreset.optionalServices,
      });
      const devName = device.name || device.id || 'BLE Peripheral';
      if (!device.gatt) {
        setGattStatus(`${devName} does not expose a GATT server.`);
        return;
      }
      const server = await device.gatt.connect();
      const services = await server.getPrimaryServices();
      const discovered: GattLogItem[] = [];
      const nowIso = new Date().toISOString().slice(11, 19);

      for (const svc of services.slice(0, 4)) {
        const chars = await svc.getCharacteristics().catch(() => []);
        for (const ch of chars.slice(0, 4)) {
          let hexPayload = '(notify/write)';
          if (ch.properties?.read && typeof ch.readValue === 'function') {
            try {
              const dv = await ch.readValue();
              const arr = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
              hexPayload = Array.from(arr)
                .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
                .join(' ');
            } catch {
              hexPayload = '(protected/unreadable)';
            }
          }
          discovered.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: nowIso,
            deviceName: devName,
            serviceUuid: svc.uuid,
            characteristicUuid: ch.uuid,
            hexPayload: hexPayload || '(empty)',
          });
        }
      }

      if (discovered.length === 0) {
        discovered.push({
          id: `${Date.now()}-conn`,
          timestamp: nowIso,
          deviceName: devName,
          serviceUuid: 'generic_access',
          characteristicUuid: 'connected',
          hexPayload: '43 4F 4E 4E 45 43 54 45 44',
        });
      }

      setGattLogs((prev) => [...discovered, ...prev].slice(0, 40));
      setGattStatus(`Connected to ${devName} and logged ${discovered.length} GATT characteristic(s).`);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'NotFoundError') {
        setGattStatus('BLE pairing prompt cancelled.');
      } else {
        setGattStatus(err instanceof Error ? err.message : 'GATT connection failed.');
      }
    } finally {
      setConnectingGatt(false);
    }
  };

  const handleExportBlePcap = async () => {
    if (gattLogs.length === 0) {
      setPcapStatus('Connect a BLE device first to collect real GATT/HCI records into a .pcap.');
      return;
    }

    const bytes = buildBleGattPcapBytes(
      gattLogs.map((row) => {
        const cleanHex = row.hexPayload.replace(/[^0-9a-fA-F]/g, '');
        const rawBytes =
          cleanHex.length >= 2
            ? cleanHex.match(/.{1,2}/g)!.map((h) => parseInt(h, 16))
            : Array.from(new TextEncoder().encode(`${row.deviceName}:${row.serviceUuid}`)).slice(0, 32);
        return {
          timestampMs: Date.now(),
          payload: new Uint8Array(rawBytes),
        };
      })
    );

    const filename = `koalagotchi_ble_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.pcap`;
    downloadBinaryFile(bytes, filename, 'application/vnd.tcpdump.pcap');

    const b64 = encodeUint8ArrayToBase64(bytes);
    const record: CaptureRecord = {
      id: `cap-koala-${Date.now()}`,
      filename,
      folder: '/captures/ble',
      protocol: 'BLE',
      summary: `Koalagotchi BLE GATT capture (${gattLogs.length} characteristic record(s))`,
      timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
      sizeBytes: bytes.length,
      frequency: '2.402–2.480 GHz BLE',
      sourceLabel: 'Koalagotchi GATT / HCI Bridge',
      framePreview: gattLogs
        .slice(0, 4)
        .map((l) => `${l.timestamp} ${l.deviceName} ${l.serviceUuid} -> ${l.hexPayload}`)
        .join('\n'),
      wiresharkFilter: 'btatt || btle',
      educationalNotes: 'Captured via Koalagotchi BLE GATT inspection deck for Wireshark analysis.',
      rawPcapBase64: b64,
    };

    onCaptureCollected?.(record, `koala-pcap:${filename}`);

    try {
      const resp = await fetch('/api/captures/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename,
          pcapBase64: b64,
          protocol: 'BLE',
          frequency: '2.402–2.480 GHz BLE',
          summary: record.summary,
          sourceLabel: record.sourceLabel,
        }),
      });
      if (resp.ok) {
        setPcapStatus(`Saved ${filename} (${bytes.length} B) and routed into backend captures/.`);
        return;
      }
    } catch {
      // Offline fallback already downloaded locally
    }
    setPcapStatus(`Downloaded ${filename} (${bytes.length} bytes) ready for Wireshark.`);
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const nextUrl = URL.createObjectURL(file);
    setAudioUrl(nextUrl);
    setAudioName(file.name);
    setAudioNotice(`Loaded "${file.name}" for playback over your connected audio device.`);
    e.target.value = '';
  };

  return (
    <div className="space-y-5" data-testid="koalagotchi-module-panel">
      <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono text-[#38BDF8]">Koalagotchi Specialty Module</p>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC] mt-0.5">
              BLE GATT / HCI Connections, PCAP Collection &amp; Custom Audio Streaming
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void probeHci()}
            disabled={probingHci}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#2B3748] bg-[#161E28] text-slate-200 hover:bg-[#1E2A38] disabled:opacity-50 self-start"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${probingHci ? 'animate-spin' : ''}`} aria-hidden="true" />
            {probingHci ? 'Probing HCI...' : 'Refresh HCI'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg border border-[#222D3A] bg-[#0B0F14] p-3.5 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[#F8FAFC]">
              <HardDrive className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
              Host Bluetooth HCI Controllers
            </div>
            {hciControllers.length === 0 ? (
              <p className="text-[#8A9DB2]">{hciNote || 'No HCI controllers detected on this host.'}</p>
            ) : (
              <ul className="space-y-1 font-mono text-[11px]">
                {hciControllers.map((c) => (
                  <li key={c.name} className="flex items-center justify-between gap-2 text-[#CBD5E1]">
                    <span>
                      {c.name} ({c.bus}) · {c.address}
                    </span>
                    <span className={c.status === 'UP' ? 'text-[#4ADE80]' : 'text-[#F59E0B]'}>
                      {c.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-lg border border-[#222D3A] bg-[#0B0F14] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-semibold text-[#F8FAFC]">
                <Bluetooth className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
                Web Bluetooth GATT Connection
              </span>
              <span className="font-mono text-[11px] text-[#9FB0C3]">{gattLogs.length} records</span>
            </div>
            <div className="space-y-1.5">
              <span className="text-[11px] text-[#8A9DB2] block">BLE GATT Service Preset</span>
              <div className="flex flex-wrap gap-1.5">
                {BLE_GATT_PRESETS.map((bp) => (
                  <button
                    key={bp.id}
                    type="button"
                    data-testid={`koala-ble-preset-${bp.id}`}
                    onClick={() => {
                      setAudioPrefs((prev) => ({ ...prev, blePresetId: bp.id }));
                      setGattStatus(`${bp.label}: ${bp.targetHint}`);
                    }}
                    className={`px-2 py-1 text-[11px] rounded border transition-colors ${
                      audioPrefs.blePresetId === bp.id
                        ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-[#E0F2FE]'
                        : 'bg-[#11161D] border-[#263344] text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    {bp.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-[#8A9DB2]">{activeBlePreset.summary}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={connectingGatt}
                onClick={() => void handleConnectWebBleGatt()}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white disabled:opacity-50"
              >
                {connectingGatt ? 'Connecting...' : 'Connect GATT Device'}
              </button>
              <button
                type="button"
                onClick={() => void handleExportBlePcap()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412]"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Collect BLE .pcap
              </button>
            </div>
            <p className="text-[11px] text-[#9FB0C3]">{gattStatus}</p>
            {pcapStatus && <p className="text-[11px] font-mono text-[#14B8A6]">{pcapStatus}</p>}
          </div>
        </div>

        {gattLogs.length > 0 && (
          <div className="rounded-lg border border-[#222D3A] bg-[#090C10] max-h-44 overflow-auto divide-y divide-[#1A222D] font-mono text-[11px]">
            {gattLogs.map((row) => (
              <div key={row.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#F8FAFC]">{row.deviceName}</span>
                <span className="text-[#38BDF8]">{row.serviceUuid}</span>
                <span className="text-[#9FB0C3] truncate max-w-[260px]">{row.hexPayload}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Custom Audio Streaming Deck */}
      <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Headphones className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
            <h3 className="text-base font-display font-semibold text-[#F8FAFC]">
              Custom Audio Streaming Deck (Connected Output Device)
            </h3>
          </div>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-xs font-semibold text-[#F8FAFC] cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            Load Audio File
            <input type="file" accept="audio/*" onChange={handleAudioUpload} className="sr-only" />
          </label>
        </div>

        {/* Audio Output Presets */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#CBD5E1]">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              Audio Deck EQ Presets
            </span>
            <span className="text-[11px] text-[#8A9DB2]">{activeEqPreset.summary}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {AUDIO_EQ_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={`koala-eq-preset-${preset.id}`}
                onClick={() => {
                  setAudioPrefs((prev) => ({
                    ...prev,
                    presetId: preset.id,
                    gainPercent: preset.gainPercent,
                    bassDb: preset.bassDb,
                    midDb: preset.midDb,
                    trebleDb: preset.trebleDb,
                    pan: preset.pan,
                  }));
                  setAudioNotice(`Applied "${preset.label}" audio preset.`);
                }}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  audioPrefs.presetId === preset.id
                    ? 'bg-[#14B8A6] border-[#14B8A6] text-[#041412]'
                    : 'bg-[#0B0F14] border-[#263344] text-[#CBD5E1] hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs items-end">
          <div className="space-y-1">
            <label htmlFor="koala-audio-sink" className="font-medium text-[#CBD5E1] block">
              Target Audio Output
            </label>
            <select
              id="koala-audio-sink"
              value={selectedSinkId}
              onChange={(e) => void handleSinkChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]"
            >
              <option value="default">System Default Output</option>
              {audioDevices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Audio Output (${d.deviceId.slice(0, 8)})`}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="koala-gain" className="font-medium text-[#CBD5E1] inline-flex items-center gap-1">
                <Volume2 className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                Gain
              </label>
              <span className="font-mono text-[#14B8A6]">{gainPercent}%</span>
            </div>
            <input
              id="koala-gain"
              type="range"
              min={0}
              max={100}
              value={gainPercent}
              onChange={(e) =>
                setAudioPrefs((prev) => ({ ...prev, gainPercent: Number(e.target.value) }))
              }
              className="w-full accent-[#14B8A6]"
            />
          </div>

          <label className="inline-flex items-center gap-2 p-2 rounded-lg bg-[#0B0F14] border border-[#222D3A] text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={loopAudio}
              onChange={(e) =>
                setAudioPrefs((prev) => ({ ...prev, loopAudio: e.target.checked }))
              }
              className="accent-[#E65C2E]"
            />
            Loop custom stream
          </label>
        </div>

        {/* 3-Band EQ & Stereo Balance */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
          {[
            { key: 'bassDb' as const, label: 'Bass (180 Hz)', val: audioPrefs.bassDb, min: -12, max: 12, step: 0.5, unit: ' dB' },
            { key: 'midDb' as const, label: 'Mid (1.1 kHz)', val: audioPrefs.midDb, min: -12, max: 12, step: 0.5, unit: ' dB' },
            { key: 'trebleDb' as const, label: 'Treble (4.2 kHz)', val: audioPrefs.trebleDb, min: -12, max: 12, step: 0.5, unit: ' dB' },
            { key: 'pan' as const, label: 'Balance (L/R)', val: audioPrefs.pan, min: -1, max: 1, step: 0.1, unit: '' },
          ].map((ctrl) => (
            <div key={ctrl.key} className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[#9FB0C3]">{ctrl.label}</span>
                <span className="font-mono text-[#CBD5E1]">
                  {ctrl.val > 0 && ctrl.key !== 'pan' ? `+${ctrl.val}` : ctrl.val}
                  {ctrl.unit}
                </span>
              </div>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                step={ctrl.step}
                value={ctrl.val}
                onChange={(e) =>
                  setAudioPrefs((prev) => ({ ...prev, [ctrl.key]: Number(e.target.value) }))
                }
                className="w-full accent-[#14B8A6]"
              />
            </div>
          ))}
        </div>

        {/* Reference Test Tones for quick paired speaker/headphone checks */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] text-[#8A9DB2] mr-1">Quick Test Tones:</span>
          {[
            { label: '250 Hz Bass', hz: 250 },
            { label: '440 Hz A4', hz: 440 },
            { label: '1 kHz Ref', hz: 1000 },
          ].map((tone) => {
            const playing = activeToneHz === tone.hz;
            return (
              <button
                key={tone.hz}
                type="button"
                onClick={() => toggleTestTone(tone.hz)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border transition-colors ${
                  playing
                    ? 'bg-[#E65C2E] border-[#E65C2E] text-white'
                    : 'bg-[#0B0F14] border-[#263344] text-[#CBD5E1] hover:text-white'
                }`}
              >
                {playing ? (
                  <Square className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <Play className="w-3 h-3 text-[#14B8A6]" aria-hidden="true" />
                )}
                {tone.label}
              </button>
            );
          })}
        </div>

        {audioUrl ? (
          <div className="space-y-1.5">
            <p className="text-xs font-mono text-[#CBD5E1] truncate">{audioName}</p>
            <audio
              ref={audioRef}
              controls
              loop={loopAudio}
              src={audioUrl}
              onPlay={attachElementToEq}
              className="w-full h-10"
            />
          </div>
        ) : (
          <p className="text-xs text-[#8A9DB2]">
            Upload any local MP3, WAV, OGG, or FLAC track or trigger a reference tone to test your paired Bluetooth headphones, speaker, or car head-unit.
          </p>
        )}

        {audioNotice && <p className="text-[11px] font-mono text-[#9FB0C3]">{audioNotice}</p>}
      </div>
    </div>
  );
};
