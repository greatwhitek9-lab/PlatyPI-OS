import {
  EXTERNAL_ADAPTER_DRIVERS,
  type AdapterCategory,
  type ExternalAdapterDriver,
} from './driverManagerEngine';
import {
  detectAndroidUsbBridge,
  listAndroidUsbDevices,
  requestAndroidUsbDevicePermission,
  type AndroidPlatyPiUsbBridge,
} from './androidUsbFlasher';

export type OtgTransport = 'native-apk-otg' | 'webusb' | 'webserial';

export type OtgSupportTier =
  | 'mass-storage-direct'
  | 'webusb-serial-direct'
  | 'wifi-otg-bridge-required'
  | 'unknown-otg';

export interface OtgTransportCapabilities {
  nativeApkBridge: boolean;
  webUsb: boolean;
  webSerial: boolean;
  standaloneOnline: boolean;
  navigatorOnline: boolean;
}

export interface AttachedOtgAdapter {
  id: string;
  transport: OtgTransport;
  deviceId: number | null;
  vendorId: number;
  productId: number;
  vidPid: string;
  productName: string;
  manufacturerName: string;
  hasPermission: boolean;
  massStorage: boolean;
  matchedDriver: ExternalAdapterDriver | null;
  supportTier: OtgSupportTier;
  supportLabel: string;
  androidNote: string;
}

export interface OtgScanResult {
  ok: boolean;
  devices: AttachedOtgAdapter[];
  capabilities: OtgTransportCapabilities;
  note: string;
  error?: string;
}

export interface SupportedOtgFamily {
  id: string;
  label: string;
  vendorIdsHex: string[];
  examples: string;
  tier: OtgSupportTier;
  androidNote: string;
}

export const SUPPORTED_OTG_FAMILIES: SupportedOtgFamily[] = [
  {
    id: 'wifi-adapters',
    label: 'USB Wi-Fi Adapters',
    vendorIdsHex: ['0bda', '0cf3', '0e8d', '0846', '2357', '148f'],
    examples: 'Realtek RTL8812AU/8813AU, Atheros AR9271, MediaTek MT7612U/MT7921AU (incl. Netgear 0846), TP-Link, Ralink RT5370',
    tier: 'wifi-otg-bridge-required',
    androidNote:
      'Detected & granted permission via USB OTG on Android. Raw 802.11 monitor mode & injection require a Termux/NetHunter/chroot kernel driver, Kali/Parrot Linux USB overlay, or Pi 5 host.',
  },
  {
    id: 'sdr-rf',
    label: 'SDR & RF Receivers',
    vendorIdsHex: ['0bda', '1d50', '0451'],
    examples: 'RTL-SDR (RTL2832U/2838), HackRF One, PandwaRF (Classic / Rogue / Marauder, CC1111), Yard Stick One / GreatFET',
    tier: 'webusb-serial-direct',
    androidNote:
      'Direct USB OTG access via WebUSB / Android USB Host API with zero root required for receive-only sweeps, authorized Sub-1 GHz inspection, and ADS-B pipelines.',
  },
  {
    id: 'ble-ubertooth',
    label: 'BLE & Ubertooth',
    vendorIdsHex: ['1d50', '1915'],
    examples: 'Ubertooth One (1d50:6002 / 6003), Nordic nRF52840 dongles',
    tier: 'webusb-serial-direct',
    androidNote:
      'Matches @xml/device_filter directly on plug-in. Supported over USB OTG WebUSB / serial without rooting Android.',
  },
  {
    id: 'lora-wardrive',
    label: 'LoRa, Biscuit & Serial',
    vendorIdsHex: ['239a', '303a', '10c4', '1a86', '0403'],
    examples: 'Heltec T114 v2, Biscuit / Biscuit Pro ESP32-S3, CP210x, CH340/CH9102, FTDI',
    tier: 'webusb-serial-direct',
    androidNote:
      'Works directly over USB-C OTG for UF2/serial telemetry, GPS wardriving feeds, and Meshtastic node management.',
  },
  {
    id: 'gnss-gps',
    label: 'GNSS / GPS Receivers',
    vendorIdsHex: ['1546'],
    examples: 'u-blox M8 / M9 / F9P USB GPS receivers',
    tier: 'webusb-serial-direct',
    androidNote:
      'Streams NMEA position & satellite fixes directly alongside Android built-in GPS when attached via USB OTG.',
  },
  {
    id: 'mass-storage',
    label: 'USB-C Storage Readers',
    vendorIdsHex: ['class:08'],
    examples: 'microSD & NVMe USB-C OTG card readers',
    tier: 'mass-storage-direct',
    androidNote:
      'Flashes Raspberry Pi 5 standalone SSD/SD images directly from PlatyPi.apk via SCSI BBB over USB OTG.',
  },
];

const KNOWN_WIFI_VENDORS = new Set([0x0bda, 0x0cf3, 0x0e8d, 0x0846, 0x2357, 0x148f]);
const KNOWN_DIRECT_USB_VENDORS = new Set([0x1d50, 0x0451, 0x239a, 0x1915, 0x303a, 0x10c4, 0x1a86, 0x0403, 0x1546]);

export function formatVidPidHex(vendorId: number, productId: number): string {
  const v = (Number(vendorId) & 0xffff).toString(16).padStart(4, '0');
  const p = (Number(productId) & 0xffff).toString(16).padStart(4, '0');
  return `${v}:${p}`;
}

export function matchDriverByVidPid(
  vendorId: number,
  productId: number,
  drivers: ExternalAdapterDriver[] = EXTERNAL_ADAPTER_DRIVERS
): ExternalAdapterDriver | null {
  const targetExact = formatVidPidHex(vendorId, productId).toLowerCase();
  const targetVendorPrefix = `${(Number(vendorId) & 0xffff).toString(16).padStart(4, '0')}:`;

  for (const drv of drivers) {
    if (drv.usbIds.some((id) => id.toLowerCase() === targetExact)) {
      return drv;
    }
  }
  for (const drv of drivers) {
    if (drv.usbIds.some((id) => id.toLowerCase().startsWith(targetVendorPrefix))) {
      return drv;
    }
  }
  return null;
}

export function classifyOtgSupport(input: {
  vendorId: number;
  productId: number;
  massStorage: boolean;
  matchedDriver: ExternalAdapterDriver | null;
}): { tier: OtgSupportTier; label: string; androidNote: string } {
  if (input.massStorage) {
    return {
      tier: 'mass-storage-direct',
      label: 'USB Mass Storage (Direct Flash)',
      androidNote:
        'Ready for direct SCSI BBB image flashing to microSD or NVMe inside PlatyPi.apk.',
    };
  }

  const cat: AdapterCategory | null = input.matchedDriver?.category ?? null;
  if (cat === 'wifi' || (KNOWN_WIFI_VENDORS.has(input.vendorId) && input.productId !== 0x2838 && input.productId !== 0x2832)) {
    return {
      tier: 'wifi-otg-bridge-required',
      label: 'USB Wi-Fi Adapter (OTG Detected)',
      androidNote:
        'Detected on Android USB OTG. Stock unrooted Android kernels block raw nl80211 monitor mode & injection inside WebView apps — pair with Termux/NetHunter/chroot kernel drivers, Linux USB overlay, or Pi 5 for full monitor mode.',
    };
  }

  if (
    cat === 'sdr-rf' ||
    cat === 'bluetooth' ||
    cat === 'serial-lora' ||
    cat === 'gps-nfc' ||
    KNOWN_DIRECT_USB_VENDORS.has(input.vendorId) ||
    input.productId === 0x2838 ||
    input.productId === 0x2832
  ) {
    return {
      tier: 'webusb-serial-direct',
      label: 'Direct USB OTG (WebUSB / Serial)',
      androidNote:
        'Compatible with direct Android USB OTG access (no root required) for passive receive, telemetry, or serial flashing.',
    };
  }

  return {
    tier: 'unknown-otg',
    label: 'USB OTG Device Attached',
    androidNote:
      'Recognized by Android USB Host API. Use the Driver Manager catalog below to check chipset-specific Kali/Linux, Windows, or Termux setup commands.',
  };
}

export function detectOtgCapabilities(
  bridgeOverride?: AndroidPlatyPiUsbBridge | null
): OtgTransportCapabilities {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { usb?: unknown; serial?: unknown }) : null;
  const win = typeof window !== 'undefined' ? (window as Window & { __PLATYPI_STANDALONE_ONLINE__?: boolean }) : null;
  const nativeInfo = detectAndroidUsbBridge(bridgeOverride);
  const navigatorOnline = nav && typeof nav.onLine === 'boolean' ? nav.onLine : true;

  return {
    nativeApkBridge: nativeInfo.available,
    webUsb: Boolean(nav && nav.usb),
    webSerial: Boolean(nav && nav.serial),
    standaloneOnline: Boolean(win?.__PLATYPI_STANDALONE_ONLINE__ || navigatorOnline),
    navigatorOnline,
  };
}

export async function scanAllAndroidOtgAdapters(
  bridgeOverride?: AndroidPlatyPiUsbBridge | null
): Promise<OtgScanResult> {
  const capabilities = detectOtgCapabilities(bridgeOverride);
  const byKey = new Map<string, AttachedOtgAdapter>();

  // 1. Native PlatyPi.apk UsbManager enumeration (lists ALL attached USB OTG devices, not just storage)
  if (capabilities.nativeApkBridge) {
    const listed = listAndroidUsbDevices(bridgeOverride);
    if (listed.ok) {
      for (const dev of listed.devices) {
        const vidPid = formatVidPidHex(dev.vendorId, dev.productId);
        const matchedDriver = matchDriverByVidPid(dev.vendorId, dev.productId);
        const support = classifyOtgSupport({
          vendorId: dev.vendorId,
          productId: dev.productId,
          massStorage: dev.massStorage,
          matchedDriver,
        });
        const id = `apk-${dev.deviceId}-${vidPid}`;
        byKey.set(id, {
          id,
          transport: 'native-apk-otg',
          deviceId: dev.deviceId,
          vendorId: dev.vendorId,
          productId: dev.productId,
          vidPid,
          productName: dev.productName || matchedDriver?.name || `USB Device ${vidPid}`,
          manufacturerName: dev.manufacturerName || matchedDriver?.vendor || 'Unknown Vendor',
          hasPermission: dev.hasPermission,
          massStorage: dev.massStorage,
          matchedDriver,
          supportTier: support.tier,
          supportLabel: support.label,
          androidNote: support.androidNote,
        });
      }
    }
  }

  // 2. WebUSB fallback (Chromium Android / Desktop) for previously granted devices
  if (capabilities.webUsb) {
    try {
      const usbApi = (navigator as Navigator & {
        usb?: {
          getDevices?: () => Promise<
            Array<{
              vendorId: number;
              productId: number;
              productName?: string;
              manufacturerName?: string;
            }>
          >;
        };
      }).usb;
      if (usbApi && typeof usbApi.getDevices === 'function') {
        const webDevices = await usbApi.getDevices();
        for (const dev of webDevices) {
          const vidPid = formatVidPidHex(dev.vendorId, dev.productId);
          const alreadyListed = Array.from(byKey.values()).some((d) => d.vidPid === vidPid);
          if (alreadyListed) continue;
          const matchedDriver = matchDriverByVidPid(dev.vendorId, dev.productId);
          const support = classifyOtgSupport({
            vendorId: dev.vendorId,
            productId: dev.productId,
            massStorage: false,
            matchedDriver,
          });
          const id = `webusb-${vidPid}`;
          byKey.set(id, {
            id,
            transport: 'webusb',
            deviceId: null,
            vendorId: dev.vendorId,
            productId: dev.productId,
            vidPid,
            productName: dev.productName || matchedDriver?.name || `USB Device ${vidPid}`,
            manufacturerName: dev.manufacturerName || matchedDriver?.vendor || 'Unknown Vendor',
            hasPermission: true,
            massStorage: false,
            matchedDriver,
            supportTier: support.tier,
            supportLabel: support.label,
            androidNote: support.androidNote,
          });
        }
      }
    } catch {
      // Ignore WebUSB policy restrictions inside sandboxed iframes
    }
  }

  const devices = Array.from(byKey.values());
  let note: string;
  if (devices.length > 0) {
    note = `Detected ${devices.length} attached USB OTG device${devices.length === 1 ? '' : 's'}.`;
  } else if (capabilities.nativeApkBridge) {
    note = 'No USB OTG adapters attached yet. Plug in a Wi-Fi adapter, SDR, BLE dongle, LoRa/Biscuit board, GPS, or card reader via USB-C OTG and tap Scan again.';
  } else if (capabilities.webUsb) {
    note = 'WebUSB ready. Tap Pair USB Adapter to grant browser access to an attached OTG Wi-Fi, SDR, BLE, or serial device.';
  } else {
    note = 'Native Android OTG bridge is active inside PlatyPi.apk; Chromium Android also supports WebUSB pairing directly in standalone tabs.';
  }

  return {
    ok: true,
    devices,
    capabilities,
    note,
  };
}

export async function requestWebUsbOtgDevice(): Promise<{
  ok: boolean;
  adapter?: AttachedOtgAdapter;
  error?: string;
}> {
  if (typeof navigator === 'undefined') {
    return { ok: false, error: 'Browser navigator API unavailable.' };
  }
  const usbApi = (navigator as Navigator & {
    usb?: {
      requestDevice?: (options: { filters: Array<{ vendorId?: number }> }) => Promise<{
        vendorId: number;
        productId: number;
        productName?: string;
        manufacturerName?: string;
      }>;
    };
  }).usb;

  if (!usbApi || typeof usbApi.requestDevice !== 'function') {
    return {
      ok: false,
      error: 'WebUSB is unavailable in this browser/iframe. Open in Chrome/Edge standalone tab or install PlatyPi.apk on Android for USB OTG Host access.',
    };
  }

  try {
    const dev = await usbApi.requestDevice({ filters: [] });
    const vidPid = formatVidPidHex(dev.vendorId, dev.productId);
    const matchedDriver = matchDriverByVidPid(dev.vendorId, dev.productId);
    const support = classifyOtgSupport({
      vendorId: dev.vendorId,
      productId: dev.productId,
      massStorage: false,
      matchedDriver,
    });
    return {
      ok: true,
      adapter: {
        id: `webusb-${vidPid}`,
        transport: 'webusb',
        deviceId: null,
        vendorId: dev.vendorId,
        productId: dev.productId,
        vidPid,
        productName: dev.productName || matchedDriver?.name || `USB Device ${vidPid}`,
        manufacturerName: dev.manufacturerName || matchedDriver?.vendor || 'Unknown Vendor',
        hasPermission: true,
        massStorage: false,
        matchedDriver,
        supportTier: support.tier,
        supportLabel: support.label,
        androidNote: support.androidNote,
      },
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'USB pairing cancelled.';
    return { ok: false, error: msg };
  }
}

export async function requestNativeOtgPermission(
  deviceId: number,
  bridgeOverride?: AndroidPlatyPiUsbBridge | null
): Promise<{ granted: boolean; error?: string }> {
  return requestAndroidUsbDevicePermission(deviceId, { bridge: bridgeOverride });
}
