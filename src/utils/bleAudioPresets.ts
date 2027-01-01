/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure Bluetooth SIG GATT inspection presets and real Web Audio 3-band EQ / output
 * presets for the Koalagotchi BLE & Custom Audio Streaming Deck.
 */

export interface AudioEqPreset {
  id: string;
  label: string;
  summary: string;
  gainPercent: number;
  bassDb: number;
  midDb: number;
  trebleDb: number;
  pan: number; // -1 left .. 1 right
}

export interface BleGattPreset {
  id: string;
  label: string;
  summary: string;
  optionalServices: string[];
  targetHint: string;
}

export interface KoalaAudioPreferences {
  presetId: string;
  gainPercent: number;
  bassDb: number;
  midDb: number;
  trebleDb: number;
  pan: number;
  loopAudio: boolean;
  blePresetId: string;
}

export const KOALA_AUDIO_PREFS_STORAGE_KEY = 'platypi_koala_audio_preset_v1';

export const AUDIO_EQ_PRESETS: readonly AudioEqPreset[] = [
  {
    id: 'flat',
    label: 'Flat Reference',
    summary: 'Neutral studio response for checking raw speaker/headphone balance.',
    gainPercent: 80,
    bassDb: 0,
    midDb: 0,
    trebleDb: 0,
    pan: 0,
  },
  {
    id: 'headphones-clarity',
    label: 'Headphones Clarity',
    summary: 'Crisp vocal presence and clean high-end sparkle for BLE earbuds & cans.',
    gainPercent: 75,
    bassDb: 1.5,
    midDb: 3,
    trebleDb: 2.5,
    pan: 0,
  },
  {
    id: 'car-stereo',
    label: 'Car Stereo Punch',
    summary: 'Low-end warmth to cut through road noise on paired vehicle head-units.',
    gainPercent: 85,
    bassDb: 6,
    midDb: -1,
    trebleDb: 2,
    pan: 0,
  },
  {
    id: 'night-balanced',
    label: 'Night Low-Volume',
    summary: 'Softened highs and gentle bass boost for comfortable quiet listening.',
    gainPercent: 45,
    bassDb: 3,
    midDb: 1,
    trebleDb: -1.5,
    pan: 0,
  },
  {
    id: 'voice-comms',
    label: 'Speech / Comms',
    summary: 'Tight midrange focus and low-rumble cut for podcasts & radio logs.',
    gainPercent: 82,
    bassDb: -4,
    midDb: 5,
    trebleDb: 1.5,
    pan: 0,
  },
];

export const BLE_GATT_PRESETS: readonly BleGattPreset[] = [
  {
    id: 'common',
    label: 'Common Devices',
    summary: 'Battery, Device Info, and Generic Access services.',
    optionalServices: ['battery_service', 'device_information', 'generic_access'],
    targetHint: 'Great default for general tags, speakers, and dev boards.',
  },
  {
    id: 'audio-media',
    label: 'Audio & Media',
    summary: 'Common info plus standard A2DP / media profile UUID hints.',
    optionalServices: [
      'battery_service',
      'device_information',
      'generic_access',
      '0000110b-0000-1000-8000-00805f9b34fb',
    ],
    targetHint: 'Use with Bluetooth headphones, portable speakers, or car stereos.',
  },
  {
    id: 'wearables',
    label: 'Health & Wearables',
    summary: 'Heart rate, thermometer, battery, and device metadata.',
    optionalServices: [
      'heart_rate',
      'health_thermometer',
      'battery_service',
      'device_information',
    ],
    targetHint: 'Matches smartwatches, fitness straps, and chest monitors.',
  },
  {
    id: 'sensors',
    label: 'Env & IoT Sensors',
    summary: 'Environmental sensing, battery, and hardware identity.',
    optionalServices: [
      'environmental_sensing',
      'battery_service',
      'device_information',
      'generic_access',
    ],
    targetHint: 'Targets temperature, humidity, weather, and ESP32/nRF52 nodes.',
  },
  {
    id: 'hid',
    label: 'HID Peripherals',
    summary: 'Keyboards, controllers, mice, and presenter remotes.',
    optionalServices: [
      'human_interface_device',
      'battery_service',
      'device_information',
    ],
    targetHint: 'Best for wireless input devices reporting battery & HID info.',
  },
];

export const DEFAULT_KOALA_AUDIO_PREFS: KoalaAudioPreferences = {
  presetId: 'flat',
  gainPercent: 80,
  bassDb: 0,
  midDb: 0,
  trebleDb: 0,
  pan: 0,
  loopAudio: false,
  blePresetId: 'common',
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function getAudioEqPreset(id: string): AudioEqPreset {
  return AUDIO_EQ_PRESETS.find((p) => p.id === id) ?? AUDIO_EQ_PRESETS[0];
}

export function getBleGattPreset(id: string): BleGattPreset {
  return BLE_GATT_PRESETS.find((p) => p.id === id) ?? BLE_GATT_PRESETS[0];
}

export function normalizeKoalaAudioPrefs(raw: unknown): KoalaAudioPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_KOALA_AUDIO_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  const preset = getAudioEqPreset(typeof obj.presetId === 'string' ? obj.presetId : 'flat');
  const blePreset = getBleGattPreset(typeof obj.blePresetId === 'string' ? obj.blePresetId : 'common');
  return {
    presetId: preset.id,
    gainPercent: Math.round(clamp(Number(obj.gainPercent ?? preset.gainPercent), 0, 100)),
    bassDb: Math.round(clamp(Number(obj.bassDb ?? preset.bassDb), -12, 12) * 2) / 2,
    midDb: Math.round(clamp(Number(obj.midDb ?? preset.midDb), -12, 12) * 2) / 2,
    trebleDb: Math.round(clamp(Number(obj.trebleDb ?? preset.trebleDb), -12, 12) * 2) / 2,
    pan: Math.round(clamp(Number(obj.pan ?? preset.pan), -1, 1) * 10) / 10,
    loopAudio: Boolean(obj.loopAudio),
    blePresetId: blePreset.id,
  };
}
