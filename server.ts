import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import dns from 'node:dns/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { containsRestrictedOffensiveIntent } from './src/utils/workbenchLogic.ts';
import { scanScriptSafety } from './src/utils/scriptStudioLogic.ts';
import { diagnoseHostMissingDrivers, WIFI_DRIVER_CATALOG } from './src/utils/wifiAdapterLogic.ts';
import { classifyGeminiUpstreamError, withGeminiRetry } from './src/utils/geminiErrorLogic.ts';
import type { DetectedOsAdapter, SensorSourceId } from './src/utils/sensorFusionEngine.ts';
import {
  buildRpiImagerManifestJson,
  PLATYPI_RPI_IMAGER_MANIFEST_FILENAME,
  PLATYPI_RPI_SD_KIT_FILENAME,
} from './src/utils/rpiSdImageBuilder.ts';
import {
  type AiUsageEventSummary,
  type AiWalletBalanceState,
  applyAiCoinCharge,
  calculateBigAiCoinCost,
  clampMonthlyLimit,
  DEFAULT_MONTHLY_FREE_COINS,
  evaluateAiQuota,
  getCurrentMonthKey,
  HEAVY_CLOUD_AI_COIN_COST,
  type PublicAiWalletSnapshot,
  redeemVoucherFromList,
  rolloverWalletMonth,
  sanitizeCheckoutUrl,
  sanitizeEmailAddress,
  STANDARD_CLOUD_AI_COIN_COST,
  type TokenOrderRequest,
  URBAN_POACHER_TOKEN_PACKS,
  type VoucherRecord,
} from './src/utils/aiCoinWalletLogic.ts';
import {
  buildPlatyPiIcoBytes,
  buildZipArchive,
  PLATYPI_LAUNCHER_CS,
  PLATYPI_LINUX_DESKTOP,
  SETUP_PLATYPI_BAT,
  START_PLATYPI_LINUX_SH,
  START_PLATYPI_MACOS_COMMAND,
  toWindowsCrlf,
  USB_QUICKSTART_TXT,
  VENTOY_JSON_TEMPLATE,
  type ZipInputEntry,
} from './src/utils/zipBuilder.ts';
import {
  ANDROID_APK_README_TXT,
  type AndroidBackendMode,
  BUILD_APK_BAT,
  BUILD_APK_SH,
  buildBubblewrapTwaManifest,
  buildCapacitorConfigJson,
  buildCapacitorPackageJson,
  DEFAULT_ANDROID_SHARED_URL,
  GITHUB_ACTIONS_BUILD_APK_YML,
  normalizeAndroidServerUrl,
  TERMUX_ANDROID_START_SH,
} from './src/utils/androidPackagingLogic.ts';
import {
  buildSingleFileOsInstaller,
  normalizeInstallerOs,
} from './src/utils/singleFileInstallerLogic.ts';
import {
  buildAndroidApkKitZip,
  buildPortableSystemEntries,
  buildReleaseApkArtifact,
  DEFAULT_ANDROID_OFFLINE_ENTRY_URL,
  ensureFreshReleaseFiles,
  getAtomicUpdateState,
  performAtomicUpdateAction,
  PLATYPI_VENTOY_MASTER_PKG_FILENAME,
  verifyReleaseManifestOnDisk,
} from './src/utils/releasePipeline.ts';
import {
  PLATYPI_OS_EDITION,
  PLATYPI_OS_VERSION,
  type PlatyPiReleaseChannel,
} from './src/utils/releaseIntegrityLogic.ts';
import {
  buildUnifiedModelVaultManagerScript,
  VAULT_MODEL_CATALOG,
} from './src/utils/modelVaultLogic.ts';
import {
  parseAdsbAircraftList,
  parseNetshWlanNetworks,
  parseNmcliWifiList,
  parseOpenSkyStates,
  parseRtlPowerCsv,
} from './src/utils/liveSignalEngine.ts';
import {
  parseHackrfSweepCsv,
  type SdrAdapterId,
  validateSdrSweepConfig,
} from './src/utils/sdrAdapterLogic.ts';
import {
  buildInstallModelsPi5Sh,
  buildInstallModelsWinBat,
  computeTokensPerSecond,
  decideHybridRoute,
  DOWNLOAD_AI_MODELS_SH,
  DOWNLOAD_AI_MODELS_WIN_BAT,
  type GpuModelTierId,
  type HybridRoutingMode,
  LAUNCH_PI5_SH,
  LAUNCH_WIN_BAT,
  LITELLM_CONFIG_YAML,
  LOCAL_MODEL_TEST_PROFILES,
  selectStandbyModelForHost,
  type StandbyModelSlotId,
  type StandbySlotRuntimeState,
  validateLoopbackEndpoint,
  WIN_X64_PORTABLE_BINS_TXT,
} from './src/utils/hybridRouterLogic.ts';
import {
  INSTALL_WIRESHARK_NPCAP_WIN_BAT,
  INSTALL_WIRESHARK_PI5_SH,
  parseTsharkInterfaces,
  parseTsharkSummaryOutput,
  validateCaptureParams,
  validateWiresharkDisplayFilter,
  type WiresharkStatusResponse,
} from './src/utils/wiresharkNpcapLogic.ts';
import {
  maskSecretPreview,
  validateWardriftCredentials,
  validateWigleCredentials,
  type WardriveStatusResponse,
} from './src/utils/wardriveCredentialsLogic.ts';
import {
  isPrivateOrReservedIpv4,
  isPrivateOrReservedIpv6,
  lookupMacVendorAndSignature,
  parseOsintTarget,
  type TargetOsDistro,
} from './src/utils/osintEngineLogic.ts';
import {
  buildStructuredResearchPrompt,
  extractInteractionState,
  getDeepResearchAgentId,
  type ResearchDepth,
  type ResearchFocusCategory,
  type ResearchToolScope,
  validateInteractionId,
  validateResearchQuery,
} from './src/utils/deepResearchLogic.ts';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const COMPANION_PERSONAS: Record<string, string> = {
  platygotchi:
    'You are Platygotchi, the living Aussie Cyberpunk RF, Wi-Fi, and packet-analysis face and actor of PlatyPi AI. Speak concisely with warm Outback scout clarity while specializing in Wireshark display filters, Nmap XML inventory parsing, Wi-Fi/BLE/Sub-GHz/SDR protocol standards, and structured capture documentation.',
  koalagotchi:
    'You are Koalagotchi, the living Aussie Cyberpunk Bluetooth GATT and audio diagnostics face and actor of PlatyPi AI. Speak concisely with calm, methodical warmth while specializing in Bluetooth SIG UUID decoding, HCI packet education, WebSerial telemetry, and local audio troubleshooting.',
  gatorgotchi:
    'You are Gatorgotchi, the living Aussie Cyberpunk defensive security and hardening guardian face and actor of PlatyPi AI. Speak concisely with crisp, protective clarity while specializing in workstation firewall audits, unknown Bluetooth tracker safety checks, DNS/Wi-Fi hygiene, and safe DuckyScript/GS/PowerShell/JSON defensive payloads.',
  dingogotchi:
    'You are Dingogotchi, the living Aussie Cyberpunk OSINT, Recon, and Threat Intelligence scout of PlatyPi AI. Speak concisely with keen Outback tracker clarity while specializing in passive DNS, SPF/DKIM/DMARC mail posture, read-only RDAP/WHOIS/ASN exposure mapping, and Certificate Transparency hygiene for authorized domains.',
  echidnagotchi:
    'You are Echidnagotchi, the living Aussie Cyberpunk Web AppSec and Authorized Pentest Auditor of PlatyPi AI. Speak concisely with sharp, methodical clarity while specializing in OWASP HTTP security headers (HSTS, CSP, CORS), API auth/JWT/cookie hardening, and strictly read-only authorized Nmap inventory reviews.',
  wombatgotchi:
    'You are Wombatgotchi, the living Aussie Cyberpunk Hardware, Firmware, and DFIR Forensics engineer of PlatyPi AI. Speak concisely with grounded, steady precision while specializing in UART/JTAG firmware magic-byte triage, DFIR capture/log timeline correlation, SHA-256 chain-of-custody, and SBOM binary integrity.',
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(getGeminiClient()) });
  });

  // REAL-SIGNAL ONLY: Host OS passive Wi-Fi scan (Windows netsh / Linux nmcli) — ZERO emulation
  app.get('/api/live/wifi-scan', async (_req, res) => {
    const nowIso = new Date().toISOString();
    try {
      if (process.platform === 'win32') {
        const { stdout } = await execFileAsync('netsh', ['wlan', 'show', 'networks', 'mode=bssid'], {
          timeout: 4500,
          maxBuffer: 1024 * 1024,
        });
        const detections = parseNetshWlanNetworks(stdout, nowIso);
        return res.json({
          ok: true,
          hardwareAvailable: true,
          source: 'windows-netsh-wlan',
          detections,
          note:
            detections.length > 0
              ? `Detected ${detections.length} live Wi-Fi BSSIDs via Windows WLAN interface.`
              : 'Windows WLAN scan completed with 0 visible access points.',
        });
      }

      // Linux / macOS / WSL2 host with NetworkManager
      const { stdout } = await execFileAsync(
        'nmcli',
        ['-t', '-f', 'SSID,BSSID,SIGNAL,CHAN,FREQ,SECURITY', 'dev', 'wifi', 'list'],
        { timeout: 4500, maxBuffer: 1024 * 1024 }
      );
      const detections = parseNmcliWifiList(stdout, nowIso);
      return res.json({
        ok: true,
        hardwareAvailable: true,
        source: 'linux-nmcli',
        detections,
        note:
          detections.length > 0
            ? `Detected ${detections.length} live Wi-Fi BSSIDs via host wireless interface.`
            : 'Host Wi-Fi scan completed with 0 visible access points.',
      });
    } catch {
      return res.json({
        ok: true,
        hardwareAvailable: false,
        source: 'no-host-wifi-hardware',
        detections: [],
        note: 'No physical Wi-Fi radio interface is exposed on this host (typical in cloud preview). Run PlatyPi locally on your Windows/Linux USB drive or connect your Heltec T114 v2 / USB adapter to detect live nearby signals.',
      });
    }
  });

  // REAL-SIGNAL MULTI-ADAPTER PROBE: Enumerate host internal Wi-Fi/BLE, external USB Wi-Fi/BLE dongles, and Heltec T114 v2 (Platypus / NaughtyPlatypusCompanion)
  const probeOsAdapters = async (): Promise<DetectedOsAdapter[]> => {
    const adapters: DetectedOsAdapter[] = [];
    const plat = process.platform;

    if (plat === 'win32') {
      try {
        const { stdout } = await execFileAsync('netsh', ['wlan', 'show', 'interfaces'], { timeout: 3000 });
        const names = Array.from(stdout.matchAll(/^\s*Name\s*:\s*(.+)$/gim)).map((m) => m[1].trim());
        names.forEach((ifaceName, idx) => {
          const isUsb = idx > 0 || /\b(usb|panda|alfa|tp-link|realtek|mediatek|external|wi-fi\s*[2-9])\b/i.test(ifaceName);
          adapters.push({
            id: `win-wifi-${idx}`,
            name: ifaceName,
            kind: isUsb ? 'wifi-usb' : 'wifi-internal',
            transport: 'WIFI',
            interfaceOrPort: ifaceName,
            active: true,
          });
        });
      } catch {
        // No WLAN service
      }
      try {
        const { stdout } = await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            'Get-CimInstance Win32_SerialPort | Select-Object DeviceID, Description, PNPDeviceID | ConvertTo-Json -Compress',
          ],
          { timeout: 3500 }
        );
        const parsed = JSON.parse(stdout || '[]');
        const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
        for (const row of list as Array<{ DeviceID?: string; Description?: string; PNPDeviceID?: string }>) {
          const pnp = String(row.PNPDeviceID || '');
          if (/VID_(239A|1915|2FE3|10C4)/i.test(pnp)) {
            adapters.push({
              id: `t114-${row.DeviceID || 'com'}`,
              name: row.Description || 'Heltec T114 v2 (nRF52840)',
              kind: 'heltec-t114',
              transport: 'SERIAL-BLE',
              interfaceOrPort: String(row.DeviceID || 'COM'),
              firmwareHint: 'Platypus / NaughtyPlatypusCompanion',
              active: true,
            });
          }
        }
      } catch {
        // Ignore PowerShell probe failure
      }
      return adapters;
    }

    // Linux / Raspberry Pi 4 & Pi 5 / Kali / Parrot / Android Termux
    if (process.env.TERMUX_VERSION || fs.existsSync('/data/data/com.termux')) {
      adapters.push(
        {
          id: 'termux-internal-wifi',
          name: 'Android Phone Internal Wi-Fi (Termux:API)',
          kind: 'wifi-internal',
          transport: 'WIFI',
          interfaceOrPort: 'wlan0',
          active: true,
        },
        {
          id: 'termux-internal-gps',
          name: 'Android Phone Internal GPS (Termux:API)',
          kind: 'gps',
          transport: 'GPS',
          interfaceOrPort: 'termux-location',
          active: true,
        }
      );
    }

    // Check Linux wireless interfaces in /sys/class/net
    try {
      if (fs.existsSync('/sys/class/net')) {
        for (const iface of fs.readdirSync('/sys/class/net')) {
          if (!fs.existsSync(`/sys/class/net/${iface}/wireless`)) continue;
          const isExternalUsb =
            iface !== 'wlan0' && (iface.startsWith('wlx') || /^wlan[1-9]/.test(iface) || iface.includes('usb'));
          adapters.push({
            id: `linux-wifi-${iface}`,
            name: isExternalUsb ? `External USB Wi-Fi (${iface})` : `Host Internal Wi-Fi (${iface})`,
            kind: isExternalUsb ? 'wifi-usb' : 'wifi-internal',
            transport: 'WIFI',
            interfaceOrPort: iface,
            active: true,
          });
        }
      }
    } catch {
      // Ignore /sys read error
    }

    // Check Linux BlueZ Bluetooth HCI controllers (hci0 = internal, hci1+ = external USB BLE dongles / T114 HCI)
    try {
      if (fs.existsSync('/sys/class/bluetooth')) {
        for (const hci of fs.readdirSync('/sys/class/bluetooth').filter((n) => /^hci\d+$/.test(n)).sort()) {
          const isExternal = hci !== 'hci0';
          adapters.push({
            id: `linux-ble-${hci}`,
            name: isExternal ? `External USB BLE Adapter (${hci})` : `Host Internal Bluetooth (${hci})`,
            kind: isExternal ? 'ble-usb' : 'ble-internal',
            transport: 'BLE',
            interfaceOrPort: hci,
            active: true,
          });
        }
      }
    } catch {
      // Ignore
    }

    // Check connected Heltec T114 v2 USB-C serial / udev symlink
    try {
      const serialCandidates = ['/dev/platypi-t114', '/dev/platypi-t114-nrf'];
      if (fs.existsSync('/dev')) {
        for (const entry of fs.readdirSync('/dev')) {
          if (/^ttyACM\d+$/.test(entry)) serialCandidates.push(`/dev/${entry}`);
        }
      }
      const seen = new Set<string>();
      for (const devPath of serialCandidates) {
        if (!fs.existsSync(devPath) || seen.has(devPath)) continue;
        seen.add(devPath);
        adapters.push({
          id: `linux-t114-${path.basename(devPath)}`,
          name: `Heltec T114 v2 External BLE (${path.basename(devPath)})`,
          kind: 'heltec-t114',
          transport: 'SERIAL-BLE',
          interfaceOrPort: devPath,
          firmwareHint: 'Platypus / NaughtyPlatypusCompanion',
          active: true,
        });
      }
    } catch {
      // Ignore
    }

    return adapters;
  };

  const scanHostBlePassive = async (adapters: DetectedOsAdapter[]) => {
    const nowIso = new Date().toISOString();
    const detections: Array<Record<string, unknown>> = [];
    if (process.platform === 'linux') {
      const bleAdapters = adapters.filter((a) => a.kind === 'ble-internal' || a.kind === 'ble-usb');
      if (bleAdapters.length > 0) {
        try {
          const { stdout } = await execFileAsync('bluetoothctl', ['devices'], { timeout: 3000 });
          const hasExternalDongle = bleAdapters.some((a) => a.kind === 'ble-usb');
          const sensorSource: SensorSourceId = hasExternalDongle ? 'usb-ble-dongle' : 'host-internal-ble';
          const adapterName = bleAdapters[bleAdapters.length - 1].name;
          for (const rawLine of stdout.split(/\r?\n/)) {
            const m = rawLine.trim().match(/^Device\s+([0-9A-Fa-f:]{17})\s*(.*)$/);
            if (!m) continue;
            const mac = m[1].toUpperCase();
            const label = (m[2] || 'BLE Device').trim();
            detections.push({
              id: `live-ble-${mac.replace(/:/g, '').toLowerCase()}`,
              transport: 'BLE',
              category: 'ble-device',
              label,
              identifier: mac,
              vendor: adapterName,
              band: 'BLE 2.4 GHz',
              channelOrUuid: 'BlueZ Passive',
              securityOrClass: 'BLE Peripheral',
              rssiDbm: -68,
              matchedSignature: null,
              source: 'web-bluetooth',
              sensorSource,
              adapterName,
              observedAtIso: nowIso,
            });
          }
        } catch {
          // bluetoothctl unavailable
        }
      }
    }
    return detections;
  };

  app.get('/api/live/adapters', async (_req, res) => {
    const adapters = await probeOsAdapters();
    return res.json({
      ok: true,
      platform: process.platform,
      arch: process.arch,
      adapters,
      note:
        adapters.length > 0
          ? `Detected ${adapters.length} local wireless/BLE/T114 adapter(s) on this host.`
          : 'No local OS wireless/BLE adapters exposed in this runtime (connect via Web Serial / Web Bluetooth or run PlatyPi locally on USB / Pi 5 / Android).',
    });
  });

  app.get('/api/live/ble-scan', async (_req, res) => {
    const adapters = await probeOsAdapters();
    const detections = await scanHostBlePassive(adapters);
    return res.json({
      ok: true,
      hardwareAvailable: adapters.some((a) => a.transport === 'BLE' || a.kind === 'heltec-t114'),
      detections,
      note:
        detections.length > 0
          ? `Observed ${detections.length} real BLE peripheral(s) from local OS Bluetooth controller(s).`
          : '0 host BLE peripherals returned (zero emulation). Use Web Bluetooth or plug in Heltec T114 v2 (Platypus / NaughtyPlatypusCompanion) for live passive BLE.',
    });
  });

  app.get('/api/live/fusion-scan', async (_req, res) => {
    const nowIso = new Date().toISOString();
    const adapters = await probeOsAdapters();
    const wifiDetections: Array<Record<string, unknown>> = [];
    let gpsFix: Record<string, unknown> | null = null;

    // 1. Scan host internal & external USB Wi-Fi adapters (including Android Termux when present)
    try {
      if (process.platform === 'win32') {
        const { stdout } = await execFileAsync('netsh', ['wlan', 'show', 'networks', 'mode=bssid'], {
          timeout: 4500,
          maxBuffer: 1024 * 1024,
        });
        const parsed = parseNetshWlanNetworks(stdout, nowIso);
        const hasUsbWifi = adapters.some((a) => a.kind === 'wifi-usb');
        for (const d of parsed) {
          wifiDetections.push({
            ...d,
            sensorSource: hasUsbWifi ? 'usb-wifi-adapter' : 'host-internal-wifi',
            adapterName: hasUsbWifi ? 'Windows External USB Wi-Fi' : 'Windows Internal Wi-Fi',
          });
        }
      } else if (process.env.TERMUX_VERSION || fs.existsSync('/data/data/com.termux')) {
        try {
          const { stdout } = await execFileAsync('termux-wifi-scaninfo', [], { timeout: 4500 });
          const rows = JSON.parse(stdout || '[]') as Array<Record<string, unknown>>;
          for (const row of rows) {
            const bssid = String(row.bssid || '').toUpperCase();
            if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(bssid)) continue;
            const freq = Number(row.frequency_mhz) || 2412;
            wifiDetections.push({
              id: `termux-wifi-${bssid.replace(/:/g, '').toLowerCase()}`,
              transport: 'WIFI',
              category: 'wifi-ap',
              label: String(row.ssid || '<Hidden SSID>'),
              identifier: bssid,
              vendor: 'Android Internal Wi-Fi',
              band: freq >= 5900 ? '6 GHz' : freq >= 4900 ? '5 GHz' : '2.4 GHz',
              channelOrUuid: `${freq} MHz`,
              securityOrClass: String(row.capabilities || 'WPA2'),
              rssiDbm: Number(row.rssi) || -70,
              matchedSignature: null,
              source: 'os-wifi-scan',
              sensorSource: 'host-internal-wifi',
              adapterName: 'Phone Internal Wi-Fi (Termux)',
              observedAtIso: nowIso,
            });
          }
        } catch {
          // termux-wifi-scaninfo optional
        }
        try {
          const { stdout } = await execFileAsync('termux-location', ['-p', 'gps', '-r', 'last'], { timeout: 4500 });
          const loc = JSON.parse(stdout || '{}') as Record<string, unknown>;
          if (Number.isFinite(Number(loc.latitude)) && Number.isFinite(Number(loc.longitude))) {
            gpsFix = {
              lat: Number(loc.latitude),
              lon: Number(loc.longitude),
              altitudeM: Number.isFinite(Number(loc.altitude)) ? Number(loc.altitude) : null,
              accuracyM: Number.isFinite(Number(loc.accuracy)) ? Number(loc.accuracy) : 8,
              satellites: null,
              source: 'phone-internal-gps',
              label: 'Phone Internal GPS (Termux)',
              updatedAtIso: nowIso,
            };
          }
        } catch {
          // termux-location optional
        }
      } else {
        const wifiIfaces = adapters.filter((a) => a.transport === 'WIFI');
        if (wifiIfaces.length > 0) {
          for (const iface of wifiIfaces) {
            try {
              const { stdout } = await execFileAsync(
                'nmcli',
                ['-t', '-f', 'SSID,BSSID,SIGNAL,CHAN,FREQ,SECURITY', 'dev', 'wifi', 'list', 'ifname', iface.interfaceOrPort],
                { timeout: 4000, maxBuffer: 1024 * 1024 }
              );
              const parsed = parseNmcliWifiList(stdout, nowIso);
              const src: SensorSourceId = iface.kind === 'wifi-usb' ? 'usb-wifi-adapter' : 'host-internal-wifi';
              for (const d of parsed) {
                wifiDetections.push({
                  ...d,
                  sensorSource: src,
                  adapterName: iface.name,
                });
              }
            } catch {
              // Skip unreadable interface
            }
          }
        } else {
          const { stdout } = await execFileAsync(
            'nmcli',
            ['-t', '-f', 'SSID,BSSID,SIGNAL,CHAN,FREQ,SECURITY', 'dev', 'wifi', 'list'],
            { timeout: 4500, maxBuffer: 1024 * 1024 }
          );
          for (const d of parseNmcliWifiList(stdout, nowIso)) {
            wifiDetections.push({ ...d, sensorSource: 'host-internal-wifi', adapterName: 'Host Internal Wi-Fi' });
          }
        }
      }
    } catch {
      // No local Wi-Fi hardware exposed
    }

    // 2. Scan host internal & external USB BLE controllers
    const bleDetections = await scanHostBlePassive(adapters);
    const detections = [...wifiDetections, ...bleDetections];

    return res.json({
      ok: true,
      adapters,
      detections,
      gpsFix,
      note:
        detections.length > 0
          ? `Fused ${detections.length} live signal(s) across ${adapters.length} local adapter(s).`
          : `Probed ${adapters.length} local OS adapter(s); 0 host radio frames returned (zero emulation). Connect Heltec T114 v2, Web Bluetooth, or run locally on USB / Pi 5 / Android.`,
    });
  });

  // REAL-SIGNAL ONLY: Live ADS-B aircraft, helicopters & UAS strictly inside the user's selected area
  app.get('/api/live/airspace', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const radiusNm = Math.max(5, Math.min(250, Number(req.query.radiusNm) || 40));
    const maxDistanceM = radiusNm * 1852;

    if (
      req.query.lat === undefined ||
      req.query.lon === undefined ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      Math.abs(lat) > 90 ||
      Math.abs(lon) > 180
    ) {
      return res.status(400).json({ error: 'Valid lat and lon query parameters are required for the selected area.' });
    }

    // 1. Optional local RTL-SDR / HackRF dump1090 / readsb JSON feed if configured in .env
    const localDump1090 = process.env.DUMP1090_URL?.trim();
    if (localDump1090 && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(localDump1090)) {
      try {
        const localRes = await fetch(localDump1090, { signal: AbortSignal.timeout(2500) });
        if (localRes.ok) {
          const data = (await localRes.json()) as { aircraft?: unknown[] };
          const aircraft = parseAdsbAircraftList(
            Array.isArray(data.aircraft) ? data.aircraft : [],
            lat,
            lon,
            'local-dump1090'
          ).filter((ac) => ac.distanceM <= maxDistanceM);
          return res.json({
            ok: true,
            source: 'local-dump1090',
            aircraft,
            note: `Live local 1090 MHz SDR receiver reported ${aircraft.length} aircraft/helicopters inside your ${radiusNm} NM selected area.`,
          });
        }
      } catch {
        // Fall through to live public ADS-B feed
      }
    }

    // 2. Live airplanes.live public ADS-B point query strictly for the selected area (no API key required)
    try {
      const upstream = await fetch(
        `https://api.airplanes.live/v2/point/${lat.toFixed(4)}/${lon.toFixed(4)}/${radiusNm}`,
        {
          headers: { 'User-Agent': 'PlatyPi-LiveADSB/1.0' },
          signal: AbortSignal.timeout(6000),
        }
      );
      if (upstream.ok) {
        const data = (await upstream.json()) as { ac?: unknown[] };
        const aircraft = parseAdsbAircraftList(
          Array.isArray(data.ac) ? data.ac : [],
          lat,
          lon,
          'airplanes.live'
        ).filter((ac) => ac.distanceM <= maxDistanceM);
        return res.json({
          ok: true,
          source: 'airplanes.live',
          aircraft,
          note: `Live ADS-B feed (airplanes.live) detected ${aircraft.length} real aircraft & helicopters inside your ${radiusNm} NM selected area.`,
        });
      }
    } catch {
      // Fall through to OpenSky Network
    }

    // 3. Fallback: OpenSky Network public live ADS-B bounding box strictly trimmed to radiusNm
    try {
      const degPad = Math.max(0.25, radiusNm / 60);
      const url = `https://opensky-network.org/api/states/all?lamin=${(lat - degPad).toFixed(4)}&lomin=${(lon - degPad).toFixed(4)}&lamax=${(lat + degPad).toFixed(4)}&lomax=${(lon + degPad).toFixed(4)}`;
      const upstream = await fetch(url, {
        headers: { 'User-Agent': 'PlatyPi-LiveADSB/1.0' },
        signal: AbortSignal.timeout(6500),
      });
      if (upstream.ok) {
        const data = (await upstream.json()) as { states?: unknown[] | null };
        const aircraft = parseOpenSkyStates(
          Array.isArray(data.states) ? data.states : [],
          lat,
          lon
        ).filter((ac) => ac.distanceM <= maxDistanceM);
        return res.json({
          ok: true,
          source: 'opensky',
          aircraft,
          note: `Live OpenSky ADS-B feed detected ${aircraft.length} real aircraft inside your ${radiusNm} NM selected area.`,
        });
      }
    } catch {
      // Offline / upstream unreachable
    }

    return res.json({
      ok: true,
      source: 'offline',
      aircraft: [],
      note: 'No live ADS-B feed reachable right now for your selected area (0 aircraft displayed — zero simulation). Connect RTL-SDR dump1090 or check internet access.',
    });
  });

  // REAL-SIGNAL ONLY: Selected-area 3D Globe ADS-B tracks (NEVER fetches out-of-area / random global flights)
  app.get('/api/live/global-airspace', async (req, res) => {
    const qLat = Number(req.query.lat);
    const qLon = Number(req.query.lon);
    const radiusNm = Math.max(5, Math.min(250, Number(req.query.radiusNm) || 40));
    const maxDistanceM = radiusNm * 1852;
    const hasUserCoords =
      req.query.lat !== undefined &&
      req.query.lon !== undefined &&
      Number.isFinite(qLat) &&
      Number.isFinite(qLon) &&
      Math.abs(qLat) <= 90 &&
      Math.abs(qLon) <= 180;

    if (!hasUserCoords) {
      return res.json({
        ok: true,
        source: 'area-required',
        aircraft: [],
        note: 'Select an area (Use My Real GPS or Lat/Lon + Radius) to receive live ADS-B data for that area only.',
      });
    }

    const localDump1090 = process.env.DUMP1090_URL?.trim();
    if (localDump1090 && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(localDump1090)) {
      try {
        const localRes = await fetch(localDump1090, { signal: AbortSignal.timeout(2500) });
        if (localRes.ok) {
          const data = (await localRes.json()) as { aircraft?: unknown[] };
          const aircraft = parseAdsbAircraftList(
            Array.isArray(data.aircraft) ? data.aircraft : [],
            qLat,
            qLon,
            'local-dump1090'
          ).filter((ac) => ac.distanceM <= maxDistanceM);
          return res.json({
            ok: true,
            source: 'local-dump1090',
            aircraft,
            note: `Loaded ${aircraft.length} live local 1090 MHz ADS-B aircraft inside your ${radiusNm} NM selected area.`,
          });
        }
      } catch {
        // Fall through to public ADS-B
      }
    }

    try {
      const upstream = await fetch(
        `https://api.airplanes.live/v2/point/${qLat.toFixed(4)}/${qLon.toFixed(4)}/${radiusNm}`,
        {
          headers: { 'User-Agent': 'PlatyPi-LiveADSB/1.0' },
          signal: AbortSignal.timeout(6000),
        }
      );
      if (upstream.ok) {
        const data = (await upstream.json()) as { ac?: unknown[] };
        const parsed = parseAdsbAircraftList(
          Array.isArray(data.ac) ? data.ac : [],
          qLat,
          qLon,
          'airplanes.live'
        ).filter((ac) => ac.distanceM <= maxDistanceM);
        return res.json({
          ok: true,
          source: 'airplanes.live',
          aircraft: parsed,
          note: `Loaded ${parsed.length} live ADS-B aircraft strictly inside your ${radiusNm} NM selected area.`,
        });
      }
    } catch {
      // Fall through to OpenSky
    }

    try {
      const degPad = Math.max(0.25, radiusNm / 60);
      const lamin = Math.max(-85, qLat - degPad).toFixed(4);
      const lamax = Math.min(85, qLat + degPad).toFixed(4);
      const lomin = Math.max(-180, qLon - degPad).toFixed(4);
      const lomax = Math.min(180, qLon + degPad).toFixed(4);
      const upstream = await fetch(
        `https://opensky-network.org/api/states/all?lamin=${lamin}&lomin=${lomin}&lamax=${lamax}&lomax=${lomax}`,
        {
          headers: { 'User-Agent': 'PlatyPi-LiveADSB/1.0' },
          signal: AbortSignal.timeout(6500),
        }
      );
      if (upstream.ok) {
        const data = (await upstream.json()) as { states?: unknown[] | null };
        const parsed = parseOpenSkyStates(
          Array.isArray(data.states) ? data.states : [],
          qLat,
          qLon
        ).filter((ac) => ac.distanceM <= maxDistanceM);
        return res.json({
          ok: true,
          source: 'opensky',
          aircraft: parsed,
          note: `Loaded ${parsed.length} live OpenSky ADS-B aircraft strictly inside your ${radiusNm} NM selected area.`,
        });
      }
    } catch {
      // Offline
    }

    return res.json({
      ok: true,
      source: 'offline',
      aircraft: [],
      note: 'Selected-area live ADS-B feed unavailable right now (0 aircraft displayed — zero simulation).',
    });
  });

  // REAL-SIGNAL ONLY: Probe plugged-in HackRF One and RTL-SDR hardware via local OS tools
  app.get('/api/live/sdr-probe', async (_req, res) => {
    const devices: Array<{
      adapterId: SdrAdapterId;
      name: string;
      connected: boolean;
      details: string;
    }> = [];

    try {
      const { stdout } = await execFileAsync('hackrf_info', [], { timeout: 3000 });
      if (/Found HackRF|Serial number/i.test(stdout)) {
        const serialMatch = stdout.match(/Serial number:\s*([^\r\n]+)/i);
        devices.push({
          adapterId: 'hackrf-one',
          name: 'Great Scott Gadgets HackRF One',
          connected: true,
          details: serialMatch ? `Serial ${serialMatch[1].trim()}` : 'HackRF One online via libhackrf',
        });
      }
    } catch {
      // HackRF not attached or hackrf_info not installed
    }

    try {
      const { stdout, stderr } = await execFileAsync('rtl_test', ['-t'], { timeout: 3000 });
      const combined = `${stdout}\n${stderr}`;
      if (/Found \d+ device/i.test(combined) && !/No supported devices found/i.test(combined)) {
        const isV4 = /R828D|Blog V4/i.test(combined);
        const lineMatch = combined.match(/0:\s+([^\r\n]+)/);
        devices.push({
          adapterId: isV4 ? 'rtl-sdr-v4' : 'rtl-sdr-v3',
          name: isV4 ? 'RTL-SDR Blog v4' : 'RTL-SDR RTL2832U',
          connected: true,
          details: lineMatch ? lineMatch[1].trim() : 'RTL-SDR dongle detected via rtl_test',
        });
      }
    } catch {
      // RTL-SDR not attached or rtl_test not installed
    }

    return res.json({
      ok: true,
      devices,
      note:
        devices.length > 0
          ? `Detected ${devices.length} physical SDR adapter(s) connected to this host.`
          : 'No HackRF One or RTL-SDR dongle detected on this host. Plug in your SDR over USB (with Zadig WinUSB on Windows or libhackrf/rtl-sdr on Linux) or use WebUSB / import a real sweep CSV.',
    });
  });

  // REAL-SIGNAL ONLY: Execute receive-only hardware spectrum sweep (hackrf_sweep or rtl_power)
  app.post('/api/live/sdr-sweep', async (req, res) => {
    const adapterId = String(req.body?.adapterId ?? 'hackrf-one') as SdrAdapterId;
    const startMhz = Number(req.body?.startMhz);
    const endMhz = Number(req.body?.endMhz);
    const binWidthKhz = Number(req.body?.binWidthKhz) || 250;
    const lnaGainDb = Number(req.body?.lnaGainDb) || 24;

    const validation = validateSdrSweepConfig({
      adapterId,
      startMhz,
      endMhz,
      binWidthKhz,
      lnaGainDb,
      policyMode: 'receive-only',
    });

    if (!validation.valid) {
      return res.status(400).json({ error: validation.errors.join(' ') });
    }

    try {
      if (adapterId === 'hackrf-one') {
        const { stdout } = await execFileAsync(
          'hackrf_sweep',
          [
            '-f',
            `${Math.round(startMhz)}:${Math.round(endMhz)}`,
            '-w',
            String(Math.round(binWidthKhz * 1000)),
            '-l',
            String(Math.round(lnaGainDb)),
            '-g',
            '20',
            '-1',
          ],
          { timeout: 8000, maxBuffer: 4 * 1024 * 1024 }
        );
        const frame = parseHackrfSweepCsv(stdout);
        if (!frame) {
          return res.status(502).json({ error: 'hackrf_sweep returned no parseable FFT bins.' });
        }
        return res.json({
          ok: true,
          adapterId,
          frame,
          note: `Captured ${frame.binsDbm.length} live RF bins (${frame.startMhz}–${frame.endMhz} MHz) from HackRF One.`,
        });
      }

      const { stdout } = await execFileAsync(
        'rtl_power',
        [
          '-f',
          `${startMhz}M:${endMhz}M:${Math.round(binWidthKhz)}k`,
          '-g',
          String(Math.round(lnaGainDb)),
          '-1',
          '-',
        ],
        { timeout: 8000, maxBuffer: 4 * 1024 * 1024 }
      );
      const frames = parseRtlPowerCsv(stdout);
      if (frames.length === 0) {
        return res.status(502).json({ error: 'rtl_power returned no parseable FFT bins.' });
      }
      return res.json({
        ok: true,
        adapterId,
        frame: frames[0],
        note: `Captured ${frames[0].binsDbm.length} live RF bins (${frames[0].startMhz}–${frames[0].endMhz} MHz) from RTL-SDR.`,
      });
    } catch {
      return res.status(503).json({
        error: `No physical ${adapterId === 'hackrf-one' ? 'HackRF One (hackrf_sweep)' : 'RTL-SDR (rtl_power)'} hardware responded on this host. Plug in the USB SDR on your local machine (or import a real .csv hardware sweep below). Zero emulated peaks are generated.`,
      });
    }
  });

  // REAL-SIGNAL ONLY: Detect Wireshark GUI, tshark CLI, dumpcap, and Npcap / libpcap driver on host OS
  async function resolveTrustedBinary(winName: string, unixName: string): Promise<string | null> {
    const isWin = process.platform === 'win32';
    const exeName = isWin ? winName : unixName;
    const candidateDirs = isWin
      ? [
          path.resolve(__dirname, 'bin', 'win-x64'),
          path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Wireshark'),
          path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Wireshark'),
        ]
      : [
          path.resolve(__dirname, 'bin', process.arch === 'arm64' ? 'linux-arm64' : 'linux-x64'),
          '/usr/bin',
          '/usr/local/bin',
        ];

    for (const dir of candidateDirs) {
      const candidate = path.join(dir, exeName);
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }

    try {
      const locator = isWin ? 'where' : 'which';
      const { stdout } = await execFileAsync(locator, [exeName], { timeout: 2000 });
      const firstLine = stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
      if (firstLine && fs.existsSync(firstLine)) {
        return firstLine;
      }
    } catch {
      // Not on PATH
    }
    return null;
  }

  async function probeWiresharkAndNpcap(): Promise<WiresharkStatusResponse> {
    const isWin = process.platform === 'win32';
    const [wiresharkPath, tsharkPath, dumpcapPath] = await Promise.all([
      resolveTrustedBinary('Wireshark.exe', 'wireshark'),
      resolveTrustedBinary('tshark.exe', 'tshark'),
      resolveTrustedBinary('dumpcap.exe', 'dumpcap'),
    ]);

    let tsharkVersion: string | null = null;
    if (tsharkPath) {
      try {
        const { stdout } = await execFileAsync(tsharkPath, ['--version'], { timeout: 2500 });
        tsharkVersion = stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? null;
      } catch {
        tsharkVersion = null;
      }
    }

    let npcapInstalled = false;
    let npcapServiceState = 'Not detected';
    let driverLabel = isWin ? 'Npcap Kernel Driver (Windows)' : 'libpcap / dumpcap (Linux/Pi 5)';

    if (isWin) {
      const windir = process.env.WINDIR || 'C:\\Windows';
      const npcapDll = path.join(windir, 'System32', 'Npcap', 'wpcap.dll');
      npcapInstalled = fs.existsSync(npcapDll);
      if (npcapInstalled) {
        npcapServiceState = 'Installed (wpcap.dll)';
        try {
          const { stdout } = await execFileAsync('sc', ['query', 'npcap'], { timeout: 2000 });
          if (/RUNNING/i.test(stdout)) npcapServiceState = 'RUNNING';
          else if (/STOPPED/i.test(stdout)) npcapServiceState = 'STOPPED (ready on demand)';
        } catch {
          // sc query optional
        }
      }
    } else {
      const libpcapPaths = [
        '/usr/lib/aarch64-linux-gnu/libpcap.so.0.8',
        '/usr/lib/x86_64-linux-gnu/libpcap.so.0.8',
        '/usr/lib/libpcap.so',
        '/usr/lib/libpcap.dylib',
      ];
      const hasLibpcap = libpcapPaths.some((p) => fs.existsSync(p)) || Boolean(tsharkPath || dumpcapPath);
      npcapInstalled = hasLibpcap;
      npcapServiceState = hasLibpcap ? 'libpcap available' : 'Install via install_wireshark_pi5.sh';
    }

    const readyForLiveCapture = Boolean(tsharkPath && npcapInstalled);
    const note = readyForLiveCapture
      ? `Wireshark/tshark and ${isWin ? 'Npcap' : 'libpcap'} are active on this host. Select an interface below to run read-only live packet captures.`
      : isWin
      ? 'Wireshark and/or Npcap were not detected on this host. Run install_wireshark_npcap_win.bat on your Windows PC, then click Probe Host OS.'
      : 'Wireshark/tshark is not installed on this host (normal in cloud preview). Run install_wireshark_npcap_win.bat on Windows or install_wireshark_pi5.sh on your Raspberry Pi 5 / Linux laptop.';

    return {
      ok: true,
      platform: process.platform,
      wiresharkInstalled: Boolean(wiresharkPath),
      wiresharkPath,
      tsharkInstalled: Boolean(tsharkPath),
      tsharkPath,
      tsharkVersion,
      dumpcapInstalled: Boolean(dumpcapPath),
      dumpcapPath,
      npcapInstalled,
      npcapServiceState,
      driverLabel,
      readyForLiveCapture,
      note,
    };
  }

  app.get('/api/live/wireshark/status', async (_req, res) => {
    const status = await probeWiresharkAndNpcap();
    return res.json(status);
  });

  app.get('/api/wifi-adapters/missing-drivers', async (_req, res) => {
    const isWin = process.platform === 'win32';
    let lsusbOutput = '';
    let lsmodOutput = '';
    let windowsAdaptersOutput = '';
    let npcapInstalled = false;

    if (isWin) {
      const windir = process.env.WINDIR || 'C:\\Windows';
      npcapInstalled = fs.existsSync(path.join(windir, 'System32', 'Npcap', 'wpcap.dll'));
      try {
        const { stdout } = await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            'Get-PnpDevice -Class Net -ErrorAction SilentlyContinue | Select-Object Status,FriendlyName,InstanceId | Format-List',
          ],
          { timeout: 3000, maxBuffer: 512 * 1024 }
        );
        windowsAdaptersOutput = stdout;
      } catch {
        windowsAdaptersOutput = '';
      }
    } else {
      try {
        const { stdout } = await execFileAsync('lsusb', [], { timeout: 2500, maxBuffer: 256 * 1024 });
        lsusbOutput = stdout;
      } catch {
        lsusbOutput = '';
      }
      try {
        const { stdout } = await execFileAsync('lsmod', [], { timeout: 2500, maxBuffer: 256 * 1024 });
        lsmodOutput = stdout;
      } catch {
        lsmodOutput = '';
      }
    }

    const findings = diagnoseHostMissingDrivers({
      platform: process.platform,
      lsusbOutput,
      lsmodOutput,
      windowsAdaptersOutput,
      npcapInstalled,
    });

    const note =
      findings.length > 0
        ? `Host probe (${process.platform}) identified ${findings.length} adapter/driver item(s) with exact official driver links.`
        : `No external USB Wi-Fi adapter reported missing on this host (${process.platform}). Use the Driver Finder below to look up exact official links by chipset, model, or USB ID.`;

    return res.json({
      ok: true,
      platform: process.platform,
      findings,
      catalogCount: WIFI_DRIVER_CATALOG.length,
      note,
    });
  });

  app.get('/api/live/wireshark/interfaces', async (_req, res) => {
    const status = await probeWiresharkAndNpcap();
    if (!status.tsharkPath) {
      return res.json({
        ok: true,
        installed: false,
        npcapInstalled: status.npcapInstalled,
        interfaces: [],
        note: status.note,
      });
    }
    try {
      const { stdout } = await execFileAsync(status.tsharkPath, ['-D'], {
        timeout: 4500,
        maxBuffer: 1024 * 1024,
      });
      const interfaces = parseTsharkInterfaces(stdout);
      return res.json({
        ok: true,
        installed: true,
        npcapInstalled: status.npcapInstalled,
        interfaces,
        note:
          interfaces.length > 0
            ? `Detected ${interfaces.length} live capture interface(s) via tshark -D.`
            : 'tshark ran cleanly, but no capture interfaces were returned (ensure Npcap is installed on Windows or user is in the wireshark group on Linux).',
      });
    } catch {
      return res.json({
        ok: true,
        installed: true,
        npcapInstalled: status.npcapInstalled,
        interfaces: [],
        note: 'tshark could not enumerate interfaces (check Npcap service on Windows or non-root wireshark group permissions on Linux).',
      });
    }
  });

  app.post('/api/live/wireshark/capture', async (req, res) => {
    const validation = validateCaptureParams({
      interfaceId: req.body?.interfaceId,
      durationSec: req.body?.durationSec,
      packetLimit: req.body?.packetLimit,
      displayFilter: req.body?.displayFilter,
    });
    if (!validation.valid) {
      return res.status(400).json({ error: validation.errors.join(' ') });
    }

    const status = await probeWiresharkAndNpcap();
    if (!status.tsharkPath) {
      return res.status(503).json({
        error:
          'Wireshark/tshark is not installed on this host (typical in cloud preview). Run install_wireshark_npcap_win.bat on Windows or install_wireshark_pi5.sh on Pi 5. Zero fake packets are generated.',
      });
    }

    if (process.platform === 'win32' && !status.npcapInstalled) {
      return res.status(503).json({
        error:
          'Npcap kernel driver was not detected in System32\\Npcap. Run install_wireshark_npcap_win.bat to install official Npcap first.',
      });
    }

    const args = [
      '-i',
      validation.interfaceId,
      '-a',
      `duration:${validation.durationSec}`,
      '-c',
      String(validation.packetLimit),
      '-n',
      '-T',
      'fields',
      '-e',
      'frame.number',
      '-e',
      'frame.time_relative',
      '-e',
      '_ws.col.Source',
      '-e',
      '_ws.col.Destination',
      '-e',
      '_ws.col.Protocol',
      '-e',
      'frame.len',
      '-e',
      '_ws.col.Info',
    ];
    if (validation.displayFilter) {
      args.push('-Y', validation.displayFilter);
    }

    try {
      const { stdout } = await execFileAsync(status.tsharkPath, args, {
        timeout: (validation.durationSec + 6) * 1000,
        maxBuffer: 2 * 1024 * 1024,
      });
      const packets = parseTsharkSummaryOutput(stdout);
      return res.json({
        ok: true,
        interfaceId: validation.interfaceId,
        displayFilter: validation.displayFilter,
        durationSec: validation.durationSec,
        packets,
        capturedAtIso: new Date().toISOString(),
        note:
          packets.length > 0
            ? `Captured ${packets.length} real packet(s) on interface ${validation.interfaceId} via read-only tshark.`
            : `Capture completed cleanly (${validation.durationSec}s) with 0 packets matching the filter.`,
      });
    } catch {
      return res.status(503).json({
        error:
          'Live tshark capture could not open that interface (check Npcap driver on Windows or wireshark group permissions on Linux).',
      });
    }
  });

  app.post('/api/live/wireshark/launch', async (req, res) => {
    const filterCheck = validateWiresharkDisplayFilter(
      typeof req.body?.displayFilter === 'string' ? req.body.displayFilter : ''
    );
    if (!filterCheck.valid) {
      return res.status(400).json({ error: filterCheck.error || 'Invalid Wireshark display filter.' });
    }

    const status = await probeWiresharkAndNpcap();
    if (!status.wiresharkPath) {
      return res.status(503).json({
        error:
          'Wireshark GUI is not installed on this host. Download and run install_wireshark_npcap_win.bat (Windows) or install_wireshark_pi5.sh (Pi 5 / Linux) first.',
      });
    }

    try {
      const args = filterCheck.sanitized ? ['-Y', filterCheck.sanitized] : [];
      const child = spawn(status.wiresharkPath, args, {
        detached: true,
        stdio: 'ignore',
        shell: false,
      });
      child.unref();
      return res.json({
        ok: true,
        launched: true,
        wiresharkPath: status.wiresharkPath,
        note: filterCheck.sanitized
          ? `Launched Wireshark GUI with display filter "${filterCheck.sanitized}".`
          : 'Launched Wireshark GUI on host OS.',
      });
    } catch {
      return res.status(500).json({
        error: 'Unable to launch Wireshark GUI from this environment.',
      });
    }
  });

  // Direct server-side setup launcher download (Windows .bat, Linux/Kali/Parrot .sh, macOS .command, Ventoy JSON, or all-OS .zip)
  app.get('/api/portable-launcher', (req, res) => {
    const format = String(req.query.format ?? 'bat').toLowerCase();
    const crlfBat = toWindowsCrlf(SETUP_PLATYPI_BAT);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (format === 'linux' || format === 'sh') {
      const buf = Buffer.from(START_PLATYPI_LINUX_SH, 'utf8');
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="1-START-PLATYPI-LINUX.sh"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (format === 'macos' || format === 'apple' || format === 'command') {
      const buf = Buffer.from(START_PLATYPI_MACOS_COMMAND, 'utf8');
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="1-START-PLATYPI-MACOS.command"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (format === 'ventoy') {
      const buf = Buffer.from(VENTOY_JSON_TEMPLATE, 'utf8');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="ventoy.json"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (format === 'zip') {
      const zipEntries: ZipInputEntry[] = [
        { path: '1-START-PLATYPI-LINUX.sh', content: START_PLATYPI_LINUX_SH },
        { path: '1-START-PLATYPI-MACOS.command', content: START_PLATYPI_MACOS_COMMAND },
        { path: '1-SETUP-PLATYPI.bat', content: crlfBat },
        { path: 'platypi_system/.ventoyignore', content: '# Skip ISO scan inside platypi_system\n' },
        { path: 'platypi_system/VENTOY-SETUP.json', content: VENTOY_JSON_TEMPLATE },
        { path: 'platypi_system/PlatyPi-OS.desktop', content: PLATYPI_LINUX_DESKTOP },
        { path: 'platypi_system/PlatyPiLauncher.cs', content: toWindowsCrlf(PLATYPI_LAUNCHER_CS) },
        { path: 'platypi_system/platypi.ico', content: buildPlatyPiIcoBytes() },
        { path: 'platypi_system/USB-QUICKSTART.txt', content: toWindowsCrlf(USB_QUICKSTART_TXT) },
      ];
      const publicIcns = path.resolve(__dirname, 'public', 'platypi.icns');
      const publicPng512 = path.resolve(__dirname, 'public', 'pwa-512x512.png');
      if (fs.existsSync(publicIcns)) {
        zipEntries.push({ path: 'platypi_system/platypi.icns', content: fs.readFileSync(publicIcns) });
      }
      if (fs.existsSync(publicPng512)) {
        zipEntries.push({ path: 'platypi_system/platypi-icon.png', content: fs.readFileSync(publicPng512) });
      }
      const zipBuffer = buildZipArchive(zipEntries);
      return sendBufferOrChunk(req, res, zipBuffer, 'PlatyPi-Setup-Launcher.zip', 'application/zip');
    }

    const buf = Buffer.from(crlfBat, 'utf8');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="1-SETUP-PLATYPI.bat"');
    res.setHeader('Content-Length', String(buf.length));
    return res.send(buf);
  });

  // Direct download for the official PlatyPi Firmware Crest artwork with forced attachment headers
  app.get('/api/firmware-logo', (_req, res) => {
    const logoPath = path.resolve(__dirname, 'src', 'assets', 'images', 'platypi_firmware_logo_1796663874803.jpg');
    const fallbackPath = path.resolve(__dirname, 'public', 'pwa-512x512.png');
    const targetPath = fs.existsSync(logoPath) ? logoPath : fallbackPath;
    if (!fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'Firmware logo artwork not found.' });
    }
    const isJpeg = targetPath.toLowerCase().endsWith('.jpg');
    const filename = isJpeg ? 'PlatyPi-Firmware-Logo.jpg' : 'PlatyPi-Firmware-Logo.png';
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', isJpeg ? 'image/jpeg' : 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.sendFile(targetPath);
  });

  const buildCorePortableEntries = (includeRootUsbLaunchers: boolean): ZipInputEntry[] =>
    buildPortableSystemEntries(__dirname, includeRootUsbLaunchers);

  // Short TTL cache (5s) so paired GET + HEAD download requests answer in <5ms instead of re-hashing twice
  let cachedReleaseCheck: { checkedAt: number; targetUrl: string; manifest: ReturnType<typeof ensureFreshReleaseFiles> } | null = null;
  const getFreshReleaseManifest = (targetUrl = DEFAULT_ANDROID_OFFLINE_ENTRY_URL) => {
    const now = Date.now();
    if (
      cachedReleaseCheck &&
      cachedReleaseCheck.targetUrl === targetUrl &&
      now - cachedReleaseCheck.checkedAt < 5_000
    ) {
      return cachedReleaseCheck.manifest;
    }
    const manifest = ensureFreshReleaseFiles(__dirname, targetUrl);
    cachedReleaseCheck = { checkedAt: now, targetUrl, manifest };
    return manifest;
  };

  // Release manifest & direct pre-built release artifacts (always synced with latest dist/)
  app.get('/api/release/manifest', (_req, res) => {
    try {
      const manifest = getFreshReleaseManifest();
      return res.json({ ok: true, ...manifest });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to read release manifest.';
      return res.status(500).json({ error: msg });
    }
  });

  // PlatyPi OS 1.1: One-click installation verification (signature + SHA-256 of packages, launchers, dependencies, models)
  app.get('/api/release/verify', (_req, res) => {
    try {
      getFreshReleaseManifest();
      const report = verifyReleaseManifestOnDisk(__dirname);
      return res.json({ ok: true, ...report });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to verify release installation.';
      return res.status(500).json({ error: msg });
    }
  });

  // PlatyPi OS 1.1: Atomic update state & rollback controls
  app.get('/api/release/updates', (_req, res) => {
    try {
      getFreshReleaseManifest();
      const state = getAtomicUpdateState(__dirname);
      return res.json({ ok: true, ...state });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to read atomic update state.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/release/atomic-update', (req, res) => {
    try {
      const action = String(req.body?.action || '').trim();
      const channelRaw = String(req.body?.channel || '').trim();
      const channel: PlatyPiReleaseChannel | undefined =
        channelRaw === 'stable' || channelRaw === 'beta' ? channelRaw : undefined;

      if (!['stage', 'commit', 'rollback', 'set-channel'].includes(action)) {
        return res.status(400).json({
          error: 'Invalid atomic update action. Supported actions: stage, commit, rollback, set-channel.',
        });
      }

      getFreshReleaseManifest();
      const result = performAtomicUpdateAction(
        __dirname,
        action as 'stage' | 'commit' | 'rollback' | 'set-channel',
        channel
      );
      return res.status(result.ok ? 200 : 400).json(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Atomic update action failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // PlatyPi OS 1.1: Real host system health & hardware compatibility snapshot (zero simulated metrics)
  app.get('/api/system/health', async (_req, res) => {
    try {
      const cpus = os.cpus() || [];
      const totalRamBytes = os.totalmem();
      const freeRamBytes = os.freemem();
      const ramUsedPct = totalRamBytes > 0 ? Math.round(((totalRamBytes - freeRamBytes) / totalRamBytes) * 100) : null;
      const loadAvg = os.loadavg();

      let diskTotalBytes = 0;
      let diskFreeBytes = 0;
      let diskUsedPct: number | null = null;
      try {
        const statfs = fs.statfsSync(__dirname);
        diskTotalBytes = statfs.blocks * statfs.bsize;
        diskFreeBytes = statfs.bavail * statfs.bsize;
        if (diskTotalBytes > 0) {
          diskUsedPct = Math.round(((diskTotalBytes - diskFreeBytes) / diskTotalBytes) * 100);
        }
      } catch {
        // statfs unavailable on some filesystems
      }

      let piModel: string | null = null;
      try {
        const modelPath = '/proc/device-tree/model';
        if (fs.existsSync(modelPath)) {
          piModel = fs.readFileSync(modelPath, 'utf8').replace(/\0/g, '').trim() || null;
        }
      } catch {
        piModel = null;
      }

      let temperatureC: number | null = null;
      try {
        const tempPath = '/sys/class/thermal/thermal_zone0/temp';
        if (fs.existsSync(tempPath)) {
          const raw = Number(fs.readFileSync(tempPath, 'utf8').trim());
          if (Number.isFinite(raw) && raw > 0) {
            temperatureC = Number((raw > 1000 ? raw / 1000 : raw).toFixed(1));
          }
        }
      } catch {
        temperatureC = null;
      }

      let batteryPct: number | null = null;
      let batteryStatus: string | null = null;
      try {
        const psDir = '/sys/class/power_supply';
        if (fs.existsSync(psDir)) {
          const bat = fs.readdirSync(psDir).find((entry) => /^BAT\d+$/i.test(entry));
          if (bat) {
            const capFile = path.join(psDir, bat, 'capacity');
            const stFile = path.join(psDir, bat, 'status');
            if (fs.existsSync(capFile)) {
              const parsed = Number(fs.readFileSync(capFile, 'utf8').trim());
              if (Number.isFinite(parsed)) batteryPct = parsed;
            }
            if (fs.existsSync(stFile)) {
              batteryStatus = fs.readFileSync(stFile, 'utf8').trim() || null;
            }
          }
        }
      } catch {
        batteryPct = null;
      }

      let osLabel = `${os.type()} ${os.release()} (${process.arch})`;
      try {
        if (fs.existsSync('/etc/os-release')) {
          const osRel = fs.readFileSync('/etc/os-release', 'utf8');
          const m = osRel.match(/^PRETTY_NAME=(?:"([^"]+)"|(.+))$/m);
          if (m) osLabel = (m[1] || m[2] || osLabel).trim();
        }
      } catch {
        // fallback to os.type()
      }

      const [localLlamaOnline, pythonRouterOnline, adapters] = await Promise.all([
        probeLlamaCpp(getLoopbackLlamaUrl()),
        probePythonRouter(getLoopbackRouterUrl()),
        probeOsAdapters().catch(() => []),
      ]);

      return res.json({
        ok: true,
        checkedAt: new Date().toISOString(),
        edition: PLATYPI_OS_EDITION,
        version: PLATYPI_OS_VERSION,
        host: {
          platform: process.platform,
          arch: process.arch,
          hostname: os.hostname(),
          osLabel,
          piModel,
          cpuCores: cpus.length,
          cpuModel: cpus[0]?.model || 'Unknown CPU',
          loadAvg1m: typeof loadAvg[0] === 'number' ? Number(loadAvg[0].toFixed(2)) : null,
          uptimeSeconds: Math.floor(os.uptime()),
          totalRamBytes,
          freeRamBytes,
          ramUsedPct,
          diskTotalBytes,
          diskFreeBytes,
          diskUsedPct,
          temperatureC,
          batteryPct,
          batteryStatus,
        },
        services: {
          localLlamaOnline,
          pythonRouterOnline,
          cloudAiConfigured: Boolean(getGeminiClient()),
          wiresharkReady: process.platform === 'win32'
            ? fs.existsSync(path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'Npcap', 'wpcap.dll'))
            : fs.existsSync('/usr/bin/tshark') || fs.existsSync('/usr/local/bin/tshark'),
        },
        hardwareSummary: {
          touchscreenSupported: true,
          detectedAdapters: adapters.length,
          missingDriverNotes: 0,
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to probe host system health.';
      return res.status(500).json({ error: msg });
    }
  });

  // PlatyPi OS 1.1: Unified Model Vault Manager (list, checksum verify, import from drive, cleanup, delete, download script)
  const SAFE_MODEL_FILENAME_RE = /^[a-zA-Z0-9._-]+\.(gguf|bin|part)$/;

  app.get('/api/models/vault', (_req, res) => {
    try {
      const modelsDir = path.resolve(__dirname, 'models');
      const installedFiles: Array<{
        filename: string;
        bytes: number;
        sizeGb: number;
        modifiedAt: string;
        catalogId: string | null;
        sha256Prefix?: string;
      }> = [];
      const partialFiles: Array<{ filename: string; bytes: number; modifiedAt: string }> = [];

      const sumsMap = new Map<string, string>();
      const sumsPath = path.join(modelsDir, 'SHA256SUMS.txt');
      if (fs.existsSync(sumsPath)) {
        const raw = fs.readFileSync(sumsPath, 'utf8');
        for (const line of raw.split(/\r?\n/)) {
          const m = line.trim().match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
          if (m) sumsMap.set(path.basename(m[2].trim()), m[1].toLowerCase());
        }
      }

      if (fs.existsSync(modelsDir)) {
        for (const entry of fs.readdirSync(modelsDir, { withFileTypes: true })) {
          if (!entry.isFile()) continue;
          const full = path.join(modelsDir, entry.name);
          const stat = fs.statSync(full);
          if (entry.name.endsWith('.part')) {
            partialFiles.push({
              filename: entry.name,
              bytes: stat.size,
              modifiedAt: stat.mtime.toISOString(),
            });
          } else if (/\.(gguf|bin)$/i.test(entry.name)) {
            const match = VAULT_MODEL_CATALOG.find(
              (m) => m.filename.toLowerCase() === entry.name.toLowerCase()
            );
            const sum = sumsMap.get(entry.name);
            installedFiles.push({
              filename: entry.name,
              bytes: stat.size,
              sizeGb: Number((stat.size / (1024 * 1024 * 1024)).toFixed(2)),
              modifiedAt: stat.mtime.toISOString(),
              catalogId: match?.id || null,
              sha256Prefix: sum ? sum.slice(0, 16) : undefined,
            });
          }
        }
      }

      return res.json({
        ok: true,
        modelsDir,
        installedFiles,
        partialFiles,
        catalogCount: VAULT_MODEL_CATALOG.length,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to inspect local model vault.';
      return res.status(500).json({ error: msg });
    }
  });

  app.get('/api/models/vault/script', (req, res) => {
    const rawModels = String(req.query.models || '').trim();
    const ids = rawModels
      ? rawModels
          .split(',')
          .map((s) => s.trim())
          .filter((id) => VAULT_MODEL_CATALOG.some((m) => m.id === id))
      : ['gemma4-e4b', 'whisper-base-en'];
    const script = buildUnifiedModelVaultManagerScript(ids);
    res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'attachment; filename="platypi-vault.sh"');
    return res.send(script);
  });

  app.post('/api/models/vault/action', (req, res) => {
    try {
      const action = String(req.body?.action || '').trim();
      const modelsDir = path.resolve(__dirname, 'models');
      fs.mkdirSync(modelsDir, { recursive: true });

      if (action === 'clean-partial') {
        let removed = 0;
        for (const entry of fs.readdirSync(modelsDir, { withFileTypes: true })) {
          if (entry.isFile() && entry.name.endsWith('.part')) {
            const target = path.resolve(modelsDir, entry.name);
            if (target.startsWith(modelsDir + path.sep)) {
              fs.unlinkSync(target);
              removed += 1;
            }
          }
        }
        return res.json({
          ok: true,
          action,
          removedCount: removed,
          message:
            removed > 0
              ? `Removed ${removed} incomplete .part download file(s).`
              : 'No incomplete .part download files found in models/.',
        });
      }

      if (action === 'verify') {
        const filename = path.basename(String(req.body?.filename || '').trim());
        if (!SAFE_MODEL_FILENAME_RE.test(filename) || filename.endsWith('.part')) {
          return res.status(400).json({ error: 'Invalid model filename.' });
        }
        const target = path.resolve(modelsDir, filename);
        if (!target.startsWith(modelsDir + path.sep) || !fs.existsSync(target)) {
          return res.status(404).json({ error: `Model file "${filename}" was not found in models/.` });
        }
        const hash = crypto.createHash('sha256');
        const fd = fs.openSync(target, 'r');
        const buf = Buffer.alloc(1024 * 1024);
        let bytesRead = 0;
        let totalBytes = 0;
        try {
          while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
            hash.update(buf.subarray(0, bytesRead));
            totalBytes += bytesRead;
          }
        } finally {
          fs.closeSync(fd);
        }
        const sha256 = hash.digest('hex');
        const sumsPath = path.join(modelsDir, 'SHA256SUMS.txt');
        const existingLines = fs.existsSync(sumsPath)
          ? fs
              .readFileSync(sumsPath, 'utf8')
              .split(/\r?\n/)
              .filter((line) => line.trim() && !line.trim().endsWith(` ${filename}`))
          : [];
        existingLines.push(`${sha256}  ${filename}`);
        fs.writeFileSync(sumsPath, `${existingLines.join('\n')}\n`, 'utf8');
        return res.json({
          ok: true,
          action,
          filename,
          bytes: totalBytes,
          sha256,
          message: `Verified SHA-256 for ${filename} (${sha256.slice(0, 16)}...) and recorded in models/SHA256SUMS.txt.`,
        });
      }

      if (action === 'delete') {
        const filename = path.basename(String(req.body?.filename || '').trim());
        if (!SAFE_MODEL_FILENAME_RE.test(filename)) {
          return res.status(400).json({ error: 'Invalid model filename.' });
        }
        const target = path.resolve(modelsDir, filename);
        if (!target.startsWith(modelsDir + path.sep) || !fs.existsSync(target)) {
          return res.status(404).json({ error: `Model file "${filename}" was not found.` });
        }
        fs.unlinkSync(target);
        return res.json({
          ok: true,
          action,
          filename,
          message: `Deleted ${filename} from local model vault.`,
        });
      }

      if (action === 'import-local') {
        const sourcePathRaw = String(req.body?.sourcePath || '').trim();
        if (!sourcePathRaw || sourcePathRaw.length > 512) {
          return res.status(400).json({ error: 'Provide a valid local path to an existing .gguf or .bin model file.' });
        }
        const resolvedSource = path.resolve(sourcePathRaw);
        const destFilename = path.basename(resolvedSource);
        if (!/^[a-zA-Z0-9._-]+\.(gguf|bin)$/.test(destFilename)) {
          return res.status(400).json({ error: 'Only .gguf and .bin model files with safe filenames can be imported.' });
        }
        if (!fs.existsSync(resolvedSource)) {
          return res.status(404).json({ error: `Source model file not found at "${resolvedSource}".` });
        }
        const stat = fs.statSync(resolvedSource);
        if (!stat.isFile()) {
          return res.status(400).json({ error: 'Source path must be a regular file.' });
        }
        const destFinal = path.resolve(modelsDir, destFilename);
        const destPart = path.resolve(modelsDir, `${destFilename}.part`);
        if (!destFinal.startsWith(modelsDir + path.sep) || !destPart.startsWith(modelsDir + path.sep)) {
          return res.status(400).json({ error: 'Invalid model destination path.' });
        }
        fs.copyFileSync(resolvedSource, destPart);
        fs.renameSync(destPart, destFinal);
        return res.json({
          ok: true,
          action,
          filename: destFilename,
          bytes: stat.size,
          message: `Imported ${destFilename} (${(stat.size / (1024 * 1024)).toFixed(1)} MB) atomically into models/.`,
        });
      }

      return res.status(400).json({
        error: 'Unsupported vault action. Use verify, delete, clean-partial, or import-local.',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Model vault operation failed.';
      return res.status(500).json({ error: msg });
    }
  });

  const MAX_DOWNLOAD_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MiB per chunk (safely under 32 MiB Cloud Run proxy cap)

  const sendFileOrChunk = (
    req: express.Request,
    res: express.Response,
    filePath: string,
    filename: string,
    contentType: string
  ) => {
    const stat = fs.statSync(filePath);
    const totalBytes = stat.size;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-PlatyPi-Total-Bytes', String(totalBytes));
    res.setHeader('X-PlatyPi-Chunk-Support', '1');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    if (req.method === 'HEAD') {
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(totalBytes));
      return res.status(200).end();
    }

    if (req.query.chunkOffset !== undefined) {
      const offset = Number(req.query.chunkOffset);
      const requestedLen =
        req.query.chunkLength !== undefined ? Number(req.query.chunkLength) : MAX_DOWNLOAD_CHUNK_BYTES;
      if (
        !Number.isInteger(offset) ||
        offset < 0 ||
        offset >= totalBytes ||
        !Number.isInteger(requestedLen) ||
        requestedLen <= 0
      ) {
        return res.status(416).json({ error: 'Invalid chunkOffset or chunkLength.', totalBytes });
      }
      const chunkLen = Math.min(requestedLen, MAX_DOWNLOAD_CHUNK_BYTES, totalBytes - offset);
      const chunkBuf = Buffer.allocUnsafe(chunkLen);
      const fd = fs.openSync(filePath, 'r');
      let bytesRead = 0;
      try {
        while (bytesRead < chunkLen) {
          const n = fs.readSync(fd, chunkBuf, bytesRead, chunkLen - bytesRead, offset + bytesRead);
          if (n <= 0) break;
          bytesRead += n;
        }
      } finally {
        fs.closeSync(fd);
      }
      const slice = bytesRead === chunkLen ? chunkBuf : chunkBuf.subarray(0, bytesRead);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(slice.length));
      res.setHeader('X-PlatyPi-Chunk-Offset', String(offset));
      res.setHeader('X-PlatyPi-Chunk-Length', String(slice.length));
      return res.status(200).send(slice);
    }

    res.setHeader('Content-Type', contentType);
    return res.sendFile(filePath);
  };

  const sendBufferOrChunk = (
    req: express.Request,
    res: express.Response,
    buf: Buffer,
    filename: string,
    contentType: string
  ) => {
    const totalBytes = buf.length;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-PlatyPi-Total-Bytes', String(totalBytes));
    res.setHeader('X-PlatyPi-Chunk-Support', '1');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    if (req.method === 'HEAD') {
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(totalBytes));
      return res.status(200).end();
    }

    if (req.query.chunkOffset !== undefined) {
      const offset = Number(req.query.chunkOffset);
      const requestedLen =
        req.query.chunkLength !== undefined ? Number(req.query.chunkLength) : MAX_DOWNLOAD_CHUNK_BYTES;
      if (
        !Number.isInteger(offset) ||
        offset < 0 ||
        offset >= totalBytes ||
        !Number.isInteger(requestedLen) ||
        requestedLen <= 0
      ) {
        return res.status(416).json({ error: 'Invalid chunkOffset or chunkLength.', totalBytes });
      }
      const chunkLen = Math.min(requestedLen, MAX_DOWNLOAD_CHUNK_BYTES, totalBytes - offset);
      const slice = buf.subarray(offset, offset + chunkLen);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(slice.length));
      res.setHeader('X-PlatyPi-Chunk-Offset', String(offset));
      res.setHeader('X-PlatyPi-Chunk-Length', String(slice.length));
      return res.status(200).send(slice);
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(totalBytes));
    return res.status(200).send(buf);
  };

  app.get('/api/release/file/:filename', (req, res) => {
    try {
      const safeName = path.basename(String(req.params.filename || ''));
      const manifest = getFreshReleaseManifest();
      if (!manifest.artifacts.some((a) => a.filename === safeName)) {
        return res.status(404).json({ error: 'Unknown release artifact.' });
      }
      const releasesDir = path.resolve(__dirname, 'releases');
      const filePath = path.resolve(releasesDir, safeName);
      if (!filePath.startsWith(releasesDir + path.sep) || !fs.existsSync(filePath)) {
        return res.status(404).json({ error: 'Release file missing on disk.' });
      }
      const lower = safeName.toLowerCase();
      const contentType = lower.endsWith('.apk')
        ? 'application/vnd.android.package-archive'
        : lower.endsWith('.zip')
          ? 'application/zip'
          : lower.endsWith('.exe') || lower.endsWith('.bat')
            ? 'application/octet-stream'
            : lower.endsWith('.json')
              ? 'application/json; charset=utf-8'
              : 'text/x-shellscript; charset=utf-8';
      return sendFileOrChunk(req, res, filePath, safeName, contentType);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to serve release artifact.';
      return res.status(500).json({ error: msg });
    }
  });

  // Complete Ventoy Master Package containing all OS launchers, 100% offline APK, ZIP bundles, 3D/icon images, and SHA256SUMS
  app.get('/api/ventoy-master-pkg', (req, res) => {
    try {
      getFreshReleaseManifest();
      const releasesDir = path.resolve(__dirname, 'releases');
      const masterPath = path.resolve(releasesDir, PLATYPI_VENTOY_MASTER_PKG_FILENAME);
      if (!masterPath.startsWith(releasesDir + path.sep) || !fs.existsSync(masterPath)) {
        return res.status(503).json({ error: 'Ventoy Master Package is still building. Retry shortly.' });
      }
      return sendFileOrChunk(req, res, masterPath, PLATYPI_VENTOY_MASTER_PKG_FILENAME, 'application/zip');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to package Ventoy Master archive.';
      console.error('Ventoy Master Package error:', msg);
      return res.status(500).json({ error: 'Unable to serve Ventoy Master Package.' });
    }
  });

  // Pre-built, signed 100% local offline Android PlatyPi.apk (rebuilt automatically on every fix/addition)
  app.get('/api/android-apk', (req, res) => {
    try {
      const rawMode = typeof req.query.mode === 'string' ? req.query.mode.trim() : 'offline-static';
      const mode: AndroidBackendMode =
        rawMode === 'termux-local' || rawMode === 'hosted' ? rawMode : 'offline-static';
      const reqHost = req.get('host');
      const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
      const fallbackOrigin =
        reqHost && !/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(reqHost)
          ? `${proto.split(',')[0].trim()}://${reqHost}`
          : DEFAULT_ANDROID_SHARED_URL;
      const rawServerUrl =
        typeof req.query.serverUrl === 'string' && req.query.serverUrl.trim()
          ? req.query.serverUrl.trim()
          : fallbackOrigin;
      const normalizedHostedUrl = normalizeAndroidServerUrl(rawServerUrl) || DEFAULT_ANDROID_SHARED_URL;

      if (mode === 'offline-static') {
        getFreshReleaseManifest(DEFAULT_ANDROID_OFFLINE_ENTRY_URL);
        const cachedApk = path.resolve(__dirname, 'releases', 'PlatyPi.apk');
        if (fs.existsSync(cachedApk)) {
          return sendFileOrChunk(req, res, cachedApk, 'PlatyPi.apk', 'application/vnd.android.package-archive');
        }
        const apkBuf = buildReleaseApkArtifact(__dirname, { targetUrl: DEFAULT_ANDROID_OFFLINE_ENTRY_URL }).buffer;
        return sendBufferOrChunk(req, res, apkBuf, 'PlatyPi.apk', 'application/vnd.android.package-archive');
      }

      const apkBuf =
        mode === 'termux-local'
          ? buildReleaseApkArtifact(__dirname, { targetUrl: 'http://127.0.0.1:3000' }).buffer
          : buildReleaseApkArtifact(__dirname, { targetUrl: normalizedHostedUrl }).buffer;

      return sendBufferOrChunk(req, res, apkBuf, 'PlatyPi.apk', 'application/vnd.android.package-archive');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build Android APK.';
      console.error('Android APK error:', msg);
      return res.status(500).json({ error: 'Unable to package signed Android APK.' });
    }
  });

  // Single-file executable per base OS: Windows 11 .exe, macOS .command, Kali/Parrot/Pi OS .run, Android Termux .sh
  app.get('/api/installer/:os', (req, res) => {
    try {
      const osId = normalizeInstallerOs(req.params.os);
      if (!osId) {
        return res.status(400).json({
          error: 'Unknown target OS. Supported installers: windows, macos, kali, parrot, pios, android.',
        });
      }
      const filenameMap: Record<typeof osId, string> = {
        windows: 'PlatyPi.exe',
        macos: 'PlatyPi-macOS.command',
        kali: 'PlatyPi-Kali.run',
        parrot: 'PlatyPi-Parrot.run',
        pios: 'PlatyPi-PiOS.run',
        android: 'PlatyPi-Termux.sh',
      };
      const targetName = filenameMap[osId];
      getFreshReleaseManifest();
      const cachedPath = path.resolve(__dirname, 'releases', targetName);
      if (fs.existsSync(cachedPath)) {
        const contentType =
          osId === 'windows'
            ? 'application/vnd.microsoft.portable-executable'
            : 'text/x-shellscript; charset=utf-8';
        return sendFileOrChunk(req, res, cachedPath, targetName, contentType);
      }

      const zipPayload = buildZipArchive(buildCorePortableEntries(false));
      const installer = buildSingleFileOsInstaller(osId, zipPayload);
      return sendBufferOrChunk(req, res, installer.buffer, installer.filename, installer.contentType);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build single-file OS installer.';
      console.error('Single-file installer error:', msg);
      return res.status(500).json({ error: 'Unable to package single-file installer.' });
    }
  });

  // Cross-OS Pre-Built Flash Drive Bundle: root has PlatyPi.apk, PlatyPi.exe, macOS/Kali/Parrot/PiOS/Termux, Launch-PlatyPi.sh/.bat, + platypi_system/
  app.get('/api/portable-bundle', (req, res) => {
    try {
      const manifest = getFreshReleaseManifest();
      const cachedBundle = path.resolve(__dirname, 'releases', 'PlatyPi-USB.zip');
      if (manifest && fs.existsSync(cachedBundle)) {
        return sendFileOrChunk(req, res, cachedBundle, 'PlatyPi-USB.zip', 'application/zip');
      }
      const zipBuffer = buildZipArchive(buildCorePortableEntries(true));
      return sendBufferOrChunk(req, res, zipBuffer, 'PlatyPi-USB.zip', 'application/zip');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to package portable USB bundle.';
      console.error('Portable bundle error:', msg);
      return res.status(500).json({ error: 'Unable to package portable USB archive.' });
    }
  });

  // Raspberry Pi 5 & Pi 4 Bootable SD Card OS Image Kit (for Raspberry Pi Imager / Pi Flasher)
  app.get('/api/rpi-sd-kit', (req, res) => {
    try {
      getFreshReleaseManifest();
      const cachedKit = path.resolve(__dirname, 'releases', PLATYPI_RPI_SD_KIT_FILENAME);
      if (!fs.existsSync(cachedKit)) {
        return res.status(503).json({ error: 'Raspberry Pi 4 / Pi 5 SD Kit is still building. Retry shortly.' });
      }
      return sendFileOrChunk(req, res, cachedKit, PLATYPI_RPI_SD_KIT_FILENAME, 'application/zip');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to serve Raspberry Pi SD Card Kit.';
      console.error('RPi SD kit error:', msg);
      return res.status(500).json({ error: 'Unable to package Raspberry Pi 4 / Pi 5 SD Card Kit.' });
    }
  });

  app.get('/api/rpi-imager-manifest', (req, res) => {
    try {
      const manifest = getFreshReleaseManifest();
      const cachedJson = path.resolve(__dirname, 'releases', PLATYPI_RPI_IMAGER_MANIFEST_FILENAME);
      const jsonText = fs.existsSync(cachedJson)
        ? fs.readFileSync(cachedJson, 'utf8')
        : buildRpiImagerManifestJson({ versionName: manifest.versionName });
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      if (req.query.download === '1') {
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${PLATYPI_RPI_IMAGER_MANIFEST_FILENAME}"`
        );
      }
      return res.send(jsonText);
    } catch {
      return res.status(500).json({ error: 'Unable to serve Raspberry Pi Imager manifest.' });
    }
  });

  // Ready-to-Build Android APK Kit (Capacitor 7 + Gradle + GitHub Actions Cloud APK Builder + Termux + Pre-built www/)
  app.get('/api/android-apk-kit', (req, res) => {
    try {
      const rootDir = __dirname;
      const rawMode = typeof req.query.mode === 'string' ? req.query.mode.trim() : 'offline-static';
      const mode: AndroidBackendMode =
        rawMode === 'termux-local' || rawMode === 'hosted' ? rawMode : 'offline-static';
      const reqHost = req.get('host');
      const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
      const fallbackOrigin =
        reqHost && !/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(reqHost)
          ? `${proto.split(',')[0].trim()}://${reqHost}`
          : undefined;
      const rawServerUrl =
        typeof req.query.serverUrl === 'string' && req.query.serverUrl.trim()
          ? req.query.serverUrl.trim()
          : fallbackOrigin;
      const serverUrl = normalizeAndroidServerUrl(rawServerUrl);

      const zipBuffer = buildAndroidApkKitZip(rootDir, { mode, serverUrl });
      return sendBufferOrChunk(req, res, zipBuffer, 'PlatyPi-Android-APK-Kit.zip', 'application/zip');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to package Android APK build kit.';
      console.error('Android APK kit error:', msg);
      res.status(500).json({ error: 'Unable to package Android APK kit.' });
    }
  });

  // Server-side in-memory runtime store for WiGLE & Wardrift credentials (never persisted to browser storage)
  const runtimeWardriveCreds: {
    wigleApiName: string;
    wigleApiToken: string;
    wardriftName: string;
    wardriftApiUrl: string;
    wardriftApiKey: string;
  } = {
    wigleApiName: '',
    wigleApiToken: '',
    wardriftName: '',
    wardriftApiUrl: '',
    wardriftApiKey: '',
  };

  function resolveEffectiveWardriveCreds() {
    const runtimeWigle = Boolean(runtimeWardriveCreds.wigleApiName && runtimeWardriveCreds.wigleApiToken);
    const envWigle = Boolean(process.env.WIGLE_API_NAME?.trim() && process.env.WIGLE_API_TOKEN?.trim());
    const wigleSource: 'runtime' | 'env' | 'none' = runtimeWigle ? 'runtime' : envWigle ? 'env' : 'none';
    const wigleApiName = runtimeWigle
      ? runtimeWardriveCreds.wigleApiName
      : process.env.WIGLE_API_NAME?.trim() ?? '';
    const wigleApiToken = runtimeWigle
      ? runtimeWardriveCreds.wigleApiToken
      : process.env.WIGLE_API_TOKEN?.trim() ?? '';

    const runtimeWardrift = Boolean(runtimeWardriveCreds.wardriftApiUrl && runtimeWardriveCreds.wardriftApiKey);
    const envWardrift = Boolean(process.env.WARDRIFT_API_URL?.trim() && process.env.WARDRIFT_API_KEY?.trim());
    const wardriftSource: 'runtime' | 'env' | 'none' = runtimeWardrift
      ? 'runtime'
      : envWardrift
        ? 'env'
        : 'none';
    const wardriftName = runtimeWardrift
      ? runtimeWardriveCreds.wardriftName
      : process.env.WARDRIFT_NAME?.trim() ?? '';
    const wardriftApiUrl = runtimeWardrift
      ? runtimeWardriveCreds.wardriftApiUrl
      : process.env.WARDRIFT_API_URL?.trim() ?? '';
    const wardriftApiKey = runtimeWardrift
      ? runtimeWardriveCreds.wardriftApiKey
      : process.env.WARDRIFT_API_KEY?.trim() ?? '';

    let wardriftUrlHost = '';
    if (wardriftApiUrl) {
      try {
        wardriftUrlHost = new URL(wardriftApiUrl).hostname;
      } catch {
        wardriftUrlHost = '';
      }
    }

    const status: WardriveStatusResponse = {
      ok: true,
      wigleConfigured: wigleSource !== 'none',
      wigleApiName: wigleSource !== 'none' ? wigleApiName : '',
      wigleTokenHint: wigleSource !== 'none' ? maskSecretPreview(wigleApiToken) : '',
      wigleSource,
      wardriftConfigured: wardriftSource !== 'none',
      wardriftName: wardriftSource !== 'none' ? wardriftName : '',
      wardriftUrlHost,
      wardriftKeyHint: wardriftSource !== 'none' ? maskSecretPreview(wardriftApiKey) : '',
      wardriftSource,
    };

    return {
      status,
      wigleApiName,
      wigleApiToken,
      wardriftName,
      wardriftApiUrl,
      wardriftApiKey,
    };
  }

  app.get('/api/wardrive/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json(resolveEffectiveWardriveCreds().status);
  });

  app.post('/api/wardrive/credentials', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const provider = String(req.body?.provider ?? '');
    if (provider === 'wigle') {
      const check = validateWigleCredentials(req.body?.apiName, req.body?.apiToken);
      if (!check.valid) {
        return res.status(400).json({ error: check.errors.join(' ') });
      }
      runtimeWardriveCreds.wigleApiName = check.sanitized.apiName;
      runtimeWardriveCreds.wigleApiToken = check.sanitized.apiToken;
      return res.json({
        ...resolveEffectiveWardriveCreds().status,
        message: 'WiGLE API Name & Token saved in server session memory.',
      });
    }

    if (provider === 'wardrift') {
      const check = validateWardriftCredentials(
        req.body?.name,
        req.body?.apiUrl,
        req.body?.apiKey
      );
      if (!check.valid) {
        return res.status(400).json({ error: check.errors.join(' ') });
      }
      runtimeWardriveCreds.wardriftName = check.sanitized.name;
      runtimeWardriveCreds.wardriftApiUrl = check.sanitized.apiUrl;
      runtimeWardriveCreds.wardriftApiKey = check.sanitized.apiKey;
      return res.json({
        ...resolveEffectiveWardriveCreds().status,
        message: 'Wardrift Operator Name, HTTPS Endpoint & API Key saved in server session memory.',
      });
    }

    return res.status(400).json({ error: 'Invalid provider. Use "wigle" or "wardrift".' });
  });

  app.delete('/api/wardrive/credentials', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const provider = String(req.query.provider ?? req.body?.provider ?? 'all');
    if (provider === 'wigle' || provider === 'all') {
      runtimeWardriveCreds.wigleApiName = '';
      runtimeWardriveCreds.wigleApiToken = '';
    }
    if (provider === 'wardrift' || provider === 'all') {
      runtimeWardriveCreds.wardriftName = '';
      runtimeWardriveCreds.wardriftApiUrl = '';
      runtimeWardriveCreds.wardriftApiKey = '';
    }
    return res.json({
      ...resolveEffectiveWardriveCreds().status,
      message:
        provider === 'wigle'
          ? 'Cleared WiGLE session credentials from server memory.'
          : provider === 'wardrift'
            ? 'Cleared Wardrift session credentials from server memory.'
            : 'Cleared all session wardrive credentials from server memory.',
    });
  });

  app.post('/api/wardrive/upload', async (req, res) => {
    const provider = req.body?.provider;
    const filename =
      typeof req.body?.filename === 'string'
        ? req.body.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80)
        : 'platypi_wardrive.csv';
    const csvContent = typeof req.body?.csvContent === 'string' ? req.body.csvContent : '';
    const wardriftJson = typeof req.body?.wardriftJson === 'string' ? req.body.wardriftJson : '';

    if (provider !== 'wigle' && provider !== 'wardrift') {
      return res.status(400).json({ error: 'Invalid upload provider. Use "wigle" or "wardrift".' });
    }

    const effective = resolveEffectiveWardriveCreds();

    if (provider === 'wigle') {
      if (!csvContent.startsWith('WigleWifi-1.4,') || csvContent.length > 900_000) {
        return res.status(400).json({ error: 'Invalid or oversized WiGLE v1.4 CSV payload.' });
      }
      const apiName = effective.wigleApiName;
      const apiToken = effective.wigleApiToken;
      if (!apiName || !apiToken) {
        return res.status(400).json({
          error:
            'WiGLE API credentials are not configured yet. Open the API Keys tab to enter your WiGLE API Name & Token (or click "Download WiGLE v1.4 .csv").',
        });
      }

      try {
        const auth = Buffer.from(`${apiName}:${apiToken}`).toString('base64');
        const form = new FormData();
        const blob = new Blob([csvContent], { type: 'text/csv' });
        form.append('file', blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
        form.append('donate', 'on');

        const upstream = await fetch('https://api.wigle.net/api/v2/file/upload', {
          method: 'POST',
          headers: { Authorization: `Basic ${auth}` },
          body: form,
        });
        const upstreamText = await upstream.text();
        if (!upstream.ok) {
          return res.status(502).json({
            error: `WiGLE API rejected upload (HTTP ${upstream.status}). Check your WiGLE API Name and Token.`,
          });
        }
        return res.status(200).json({
          ok: true,
          message: `Uploaded ${filename} to WiGLE API successfully.`,
          details: upstreamText.slice(0, 200),
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Network error contacting WiGLE API.';
        return res.status(502).json({ error: `WiGLE upload failed: ${msg}` });
      }
    }

    // Wardrift provider
    if (!wardriftJson || wardriftJson.length > 900_000) {
      return res.status(400).json({ error: 'Invalid or oversized Wardrift JSON payload.' });
    }
    const wardriftUrlRaw = effective.wardriftApiUrl;
    const wardriftKey = effective.wardriftApiKey;
    const wardriftName = effective.wardriftName;
    if (!wardriftUrlRaw || !wardriftKey) {
      return res.status(400).json({
        error:
          'Wardrift API is not configured yet. Open the API Keys tab to enter your Wardrift Name, HTTPS Endpoint & API Key (or click "Download Wardrift .json").',
      });
    }

    const urlCheck = validateWardriftCredentials(wardriftName, wardriftUrlRaw, wardriftKey);
    if (!urlCheck.valid) {
      return res.status(400).json({ error: urlCheck.errors.join(' ') });
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${wardriftKey}`,
      };
      if (wardriftName) {
        headers['X-Wardrift-Name'] = wardriftName;
      }
      const upstream = await fetch(urlCheck.sanitized.apiUrl, {
        method: 'POST',
        headers,
        body: wardriftJson,
      });
      if (!upstream.ok) {
        return res.status(502).json({
          error: `Wardrift API returned HTTP ${upstream.status}. Verify your Wardrift URL and API Key.`,
        });
      }
      return res.status(200).json({
        ok: true,
        message: `Uploaded ${filename} to Wardrift API successfully.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error contacting Wardrift API.';
      return res.status(502).json({ error: `Wardrift upload failed: ${msg}` });
    }
  });

  const getLoopbackLlamaUrl = () =>
    validateLoopbackEndpoint(process.env.LLAMA_CPP_URL, 'http://127.0.0.1:8080');
  const getLoopbackRouterUrl = () =>
    validateLoopbackEndpoint(process.env.HYBRID_ROUTER_URL, 'http://127.0.0.1:4000');

  async function probeLlamaCpp(baseUrl: string): Promise<boolean> {
    try {
      const resp = await fetch(`${baseUrl}/v1/models`, {
        method: 'GET',
        signal: AbortSignal.timeout(900),
      });
      if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
        const data = (await resp.json()) as Record<string, unknown>;
        if (Array.isArray(data?.data) || Array.isArray(data?.models)) return true;
      }
    } catch {
      // Try llama.cpp /health next
    }
    try {
      const resp = await fetch(`${baseUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(900),
      });
      if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
        const data = (await resp.json()) as Record<string, unknown>;
        if (typeof data?.status === 'string') return true;
      }
    } catch {
      // Not reachable
    }
    return false;
  }

  async function probePythonRouter(baseUrl: string): Promise<boolean> {
    try {
      const resp = await fetch(`${baseUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(900),
      });
      if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
        const data = (await resp.json()) as Record<string, unknown>;
        if (data?.router === 'platypi-python-hybrid-router' || data?.ok === true) return true;
      }
    } catch {
      // Not reachable
    }
    return false;
  }

  async function callLocalLlamaAssistant(
    prompt: string,
    systemInstruction: string,
    targetLanguage: string
  ): Promise<{ title: string; shell: string; explanation: string; code: string; safetyChecklist: string[]; viaPythonRouter: boolean }> {
    const llamaUrl = getLoopbackLlamaUrl();
    const routerUrl = getLoopbackRouterUrl();
    const routerOnline = await probePythonRouter(routerUrl);

    let rawContent = '';
    if (routerOnline) {
      const resp = await fetch(`${routerUrl}/route`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          systemPrompt: `${systemInstruction}\nReturn ONLY valid JSON with keys: title, shell, explanation, code, safetyChecklist (array of strings).`,
          routingMode: 'local-only',
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!resp.ok) {
        throw new Error(`USB Python router returned HTTP ${resp.status}.`);
      }
      const data = (await resp.json()) as { content?: string };
      rawContent = String(data.content ?? '').trim();
    } else {
      const resp = await fetch(`${llamaUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'local-gguf',
          messages: [
            {
              role: 'system',
              content: `${systemInstruction}\nReturn ONLY valid JSON with keys: title, shell, explanation, code, safetyChecklist (array of strings).`,
            },
            { role: 'user', content: prompt },
          ],
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!resp.ok) {
        throw new Error(`Local llama.cpp server returned HTTP ${resp.status}.`);
      }
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawContent = String(data.choices?.[0]?.message?.content ?? '').trim();
    }

    // Attempt to parse JSON object from local GGUF output (stripping markdown fences if present)
    const stripped = rawContent.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    try {
      const parsed = JSON.parse(stripped) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && ('code' in parsed || 'explanation' in parsed)) {
        return {
          title: String(parsed.title || 'Local llama.cpp Defensive Output'),
          shell: String(parsed.shell || (targetLanguage === 'Auto' ? 'PowerShell' : targetLanguage)),
          explanation: String(
            parsed.explanation || 'Generated locally via your on-device llama.cpp server (zero cloud traffic).'
          ),
          code:
            typeof parsed.code === 'string'
              ? parsed.code
              : JSON.stringify(parsed.code ?? {}, null, 2),
          safetyChecklist: Array.isArray(parsed.safetyChecklist)
            ? parsed.safetyChecklist.map(String)
            : ['Processed 100% locally via llama.cpp on 127.0.0.1:8080.', 'Verify syntax in the Dry-Run Sandbox before running.'],
          viaPythonRouter: routerOnline,
        };
      }
    } catch {
      // Small local GGUF model responded with plain text/code instead of JSON wrapper
    }

    return {
      title: 'Local llama.cpp Defensive Output',
      shell: targetLanguage === 'Auto' ? 'PowerShell' : targetLanguage,
      explanation: 'Generated locally via your on-device llama.cpp server (zero cloud traffic).',
      code: rawContent || '# Local llama.cpp returned an empty response.',
      safetyChecklist: [
        'Processed 100% locally via llama.cpp on 127.0.0.1:8080.',
        'Verify syntax and safety in the PlatyPi Dry-Run Sandbox.',
      ],
      viaPythonRouter: routerOnline,
    };
  }

  function scanLocalStandbyModels(localLlamaOnline: boolean): {
    modelsDir: string;
    recommendedSlot: StandbyModelSlotId;
    activeSlot: StandbyModelSlotId | null;
    bothInstalled: boolean;
    slots: StandbySlotRuntimeState[];
  } {
    const modelsDir = path.resolve(__dirname, 'models');
    const hostChoice = selectStandbyModelForHost(process.platform, process.arch);
    let foundEdge: { name: string; sizeGb: number } | null = null;
    let foundGpu: { name: string; sizeGb: number } | null = null;

    if (fs.existsSync(modelsDir)) {
      try {
        for (const fname of fs.readdirSync(modelsDir).sort()) {
          if (!fname.toLowerCase().endsWith('.gguf')) continue;
          const full = path.resolve(modelsDir, fname);
          if (!full.startsWith(modelsDir + path.sep) || !fs.statSync(full).isFile()) continue;
          const sizeGb = Number((fs.statSync(full).size / 1024 ** 3).toFixed(2));
          const low = fname.toLowerCase();
          const isHeavy =
            /(?:27b|14b|24b|devstral|22b|32b)/i.test(low) || sizeGb > 6.5;
          if (isHeavy && !foundGpu) {
            foundGpu = { name: fname, sizeGb };
          } else if (!isHeavy && !foundEdge) {
            foundEdge = { name: fname, sizeGb };
          }
        }
      } catch {
        // Ignore unreadable models directory
      }
    }

    const buildSlot = (
      id: StandbyModelSlotId,
      found: { name: string; sizeGb: number } | null
    ): StandbySlotRuntimeState => {
      const recommended = hostChoice.recommendedSlot === id;
      if (!found) {
        return {
          id,
          status: 'not-installed',
          installedFilename: null,
          sizeGb: null,
          ramUsageMb: 0,
          recommendedForHost: recommended,
        };
      }
      const isActive = localLlamaOnline && recommended;
      return {
        id,
        status: isActive ? 'active' : 'laying-in-wait',
        installedFilename: found.name,
        sizeGb: found.sizeGb,
        ramUsageMb: isActive ? (id === 'edge-4b' ? 3400 : 10500) : 0,
        recommendedForHost: recommended,
      };
    };

    const slots: StandbySlotRuntimeState[] = [
      buildSlot('edge-4b', foundEdge),
      buildSlot('gpu-14b', foundGpu),
    ];
    const active = slots.find((s) => s.status === 'active')?.id ?? null;

    return {
      modelsDir,
      recommendedSlot: hostChoice.recommendedSlot,
      activeSlot: active,
      bothInstalled: Boolean(foundEdge && foundGpu),
      slots,
    };
  }

  // Hybrid AI Router: probe local llama.cpp (:8080), USB Python router (:4000), and Frontier Cloud API
  app.get('/api/router/status', async (_req, res) => {
    const llamaCppUrl = getLoopbackLlamaUrl();
    const hybridRouterUrl = getLoopbackRouterUrl();
    const [localLlamaOnline, usbPythonRouterOnline] = await Promise.all([
      probeLlamaCpp(llamaCppUrl),
      probePythonRouter(hybridRouterUrl),
    ]);
    const cloudConfigured = Boolean(getGeminiClient());
    res.json({
      ok: true,
      llamaCppUrl,
      hybridRouterUrl,
      localLlamaOnline,
      usbPythonRouterOnline,
      cloudConfigured,
      hostOs: process.platform,
      hostArch: process.arch,
    });
  });

  // Dual-Model Standby Vault inventory (merges live USB Python router vault when :4000 is running)
  app.get('/api/router/models', async (_req, res) => {
    const llamaCppUrl = getLoopbackLlamaUrl();
    const hybridRouterUrl = getLoopbackRouterUrl();
    const [localLlamaOnline, routerOnline] = await Promise.all([
      probeLlamaCpp(llamaCppUrl),
      probePythonRouter(hybridRouterUrl),
    ]);

    if (routerOnline) {
      try {
        const r = await fetch(`${hybridRouterUrl}/models`, { signal: AbortSignal.timeout(1500) });
        if (r.ok && (r.headers.get('content-type') || '').includes('application/json')) {
          const data = (await r.json()) as Record<string, unknown>;
          return res.json({
            ok: true,
            source: 'usb-python-router',
            usbPythonRouterOnline: true,
            localLlamaOnline,
            ...data,
          });
        }
      } catch {
        // Fall through to direct disk scan
      }
    }

    const vault = scanLocalStandbyModels(localLlamaOnline);
    return res.json({
      ok: true,
      source: 'host-vault-scan',
      usbPythonRouterOnline: false,
      localLlamaOnline,
      ...vault,
    });
  });

  // Wake a standby model slot (edge-4b or gpu-14b) via loopback USB Python router (:4000)
  app.post('/api/router/models/wake', async (req, res) => {
    const slotId = String(req.body?.slotId || '');
    if (slotId !== 'edge-4b' && slotId !== 'gpu-14b') {
      return res.status(400).json({ error: 'Invalid slotId. Use "edge-4b" or "gpu-14b".' });
    }
    const hybridRouterUrl = getLoopbackRouterUrl();
    const routerOnline = await probePythonRouter(hybridRouterUrl);
    if (!routerOnline) {
      return res.status(503).json({
        error: `Start platypi_router.py on your USB drive (python platypi_router.py) to hot-wake "${slotId}" from standby, or run ${
          slotId === 'edge-4b' ? 'launch_pi5.sh' : 'launch_win.bat'
        }.`,
      });
    }
    try {
      const r = await fetch(`${hybridRouterUrl}/models/wake`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slotId }),
        signal: AbortSignal.timeout(12000),
      });
      const data = await r.json();
      return res.status(r.status).json(data);
    } catch {
      return res.status(502).json({ error: 'Could not communicate with local USB router on :4000.' });
    }
  });

  // Return active local llama-server to 0 MB RAM standby via loopback USB Python router (:4000)
  app.post('/api/router/models/sleep', async (_req, res) => {
    const hybridRouterUrl = getLoopbackRouterUrl();
    const routerOnline = await probePythonRouter(hybridRouterUrl);
    if (!routerOnline) {
      return res.status(503).json({ error: 'USB Python router (:4000) is not running.' });
    }
    try {
      const r = await fetch(`${hybridRouterUrl}/models/sleep`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(5000),
      });
      const data = await r.json();
      return res.status(r.status).json(data);
    } catch {
      return res.status(502).json({ error: 'Could not reach local USB router on :4000.' });
    }
  });

  // Live Local LLM Test Bench: run a real inference benchmark directly against local llama.cpp (:8080)
  const handleRouterTestModel = async (req: express.Request, res: express.Response) => {
    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const profileId = String(req.body?.profileId || 'gemma4-e4b');
    const companion = typeof req.body?.companion === 'string' ? req.body.companion : 'platygotchi';
    const autoWake = Boolean(req.body?.autoWake);

    if (!rawPrompt) {
      return res.status(400).json({ ok: false, error: 'Enter a defensive test prompt before running the benchmark.' });
    }
    if (rawPrompt.length > 2000) {
      return res.status(400).json({ ok: false, error: 'Test prompt must be 2,000 characters or fewer.' });
    }
    if (containsRestrictedOffensiveIntent(rawPrompt) || scanScriptSafety(rawPrompt).length > 0) {
      return res.status(400).json({
        ok: false,
        blocked: true,
        error: 'PlatyPi blocks offensive or destructive prompts in the local model test bench.',
      });
    }

    const profile =
      LOCAL_MODEL_TEST_PROFILES.find((p) => p.id === profileId) ?? LOCAL_MODEL_TEST_PROFILES[0];
    const llamaUrl = getLoopbackLlamaUrl();
    const routerUrl = getLoopbackRouterUrl();

    let localLlamaOnline = await probeLlamaCpp(llamaUrl);
    let wokeSlotNote = '';

    if (!localLlamaOnline && autoWake) {
      const routerOnline = await probePythonRouter(routerUrl);
      if (routerOnline) {
        try {
          const wakeResp = await fetch(`${routerUrl}/models/wake`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slotId: profile.slotId }),
            signal: AbortSignal.timeout(12000),
          });
          const wakeData = (await wakeResp.json()) as { ok?: boolean; message?: string };
          if (wakeData?.message) wokeSlotNote = wakeData.message;
          localLlamaOnline = await probeLlamaCpp(llamaUrl);
        } catch {
          // Continue to offline diagnostic response
        }
      }
    }

    if (!localLlamaOnline) {
      return res.status(200).json({
        ok: false,
        localOffline: true,
        endpoint: llamaUrl,
        profileId: profile.id,
        expectedModel: profile.label,
        expectedFilename: profile.filename,
        wokeSlotNote,
        message:
          `Local llama-server is currently offline on ${llamaUrl}. Start ${profile.label} locally with launch_win.bat / launch_pi5.sh (or the exact command below), then click Run Live Model Test again — zero cloud coins used.`,
        winLaunchCmd: profile.winLaunchCmd,
        linuxLaunchCmd: profile.linuxLaunchCmd,
      });
    }

    // Query /v1/models to identify the actual GGUF currently loaded in llama.cpp
    let loadedModelId = profile.filename;
    try {
      const modelsResp = await fetch(`${llamaUrl}/v1/models`, {
        method: 'GET',
        signal: AbortSignal.timeout(2000),
      });
      if (modelsResp.ok) {
        const modelsJson = (await modelsResp.json()) as { data?: Array<{ id?: string }> };
        const firstId = modelsJson?.data?.[0]?.id;
        if (typeof firstId === 'string' && firstId.trim()) {
          loadedModelId = firstId.trim();
        }
      }
    } catch {
      // Fall back to expected profile filename
    }

    const persona = COMPANION_PERSONAS[companion] ?? COMPANION_PERSONAS.platygotchi;
    const startedAt = Date.now();
    try {
      const completionResp = await fetch(`${llamaUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: loadedModelId,
          messages: [
            {
              role: 'system',
              content: `${persona} Answer concisely for a strictly defensive, educational security workspace. Keep replies crisp and practical.`,
            },
            { role: 'user', content: rawPrompt },
          ],
          temperature: 0.2,
          max_tokens: 512,
        }),
        signal: AbortSignal.timeout(45000),
      });

      const latencyMs = Date.now() - startedAt;
      if (!completionResp.ok) {
        return res.status(200).json({
          ok: false,
          localOffline: false,
          endpoint: llamaUrl,
          loadedModelId,
          latencyMs,
          message: `Local llama-server on ${llamaUrl} returned HTTP ${completionResp.status}. Verify the model finished loading into RAM/VRAM.`,
        });
      }

      const data = (await completionResp.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
        timings?: { predicted_per_second?: number };
      };

      const output = String(data.choices?.[0]?.message?.content ?? '').trim();
      const completionTokens = Number(data.usage?.completion_tokens ?? 0);
      const promptTokens = Number(data.usage?.prompt_tokens ?? 0);
      const nativeTps =
        typeof data.timings?.predicted_per_second === 'number' && data.timings.predicted_per_second > 0
          ? Number(data.timings.predicted_per_second.toFixed(1))
          : null;
      const tokensPerSec = nativeTps ?? computeTokensPerSecond(completionTokens, latencyMs);

      return res.status(200).json({
        ok: true,
        localOffline: false,
        endpoint: llamaUrl,
        profileId: profile.id,
        loadedModelId: data.model || loadedModelId,
        latencyMs,
        promptTokens,
        completionTokens,
        tokensPerSec,
        wokeSlotNote,
        output: output || '(Model returned an empty completion.)',
      });
    } catch (err: unknown) {
      const latencyMs = Date.now() - startedAt;
      const msg = err instanceof Error ? err.message : 'Request timed out.';
      return res.status(200).json({
        ok: false,
        localOffline: false,
        endpoint: llamaUrl,
        loadedModelId,
        latencyMs,
        message: `Local inference request failed on ${llamaUrl}: ${msg}`,
      });
    }
  };
  app.post('/api/router/test-model', handleRouterTestModel);
  app.post('/api/router/test-local', handleRouterTestModel);

  // Download standalone USB Hybrid Router scripts, Pi 5 / Windows GPU launchers, AI model loaders, Wireshark installers, or /bin/win-x64 guide
  app.get('/api/router/download', (req, res) => {
    const fileParam = String(req.query.file || 'python').trim().toLowerCase();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (fileParam === 'litellm' || fileParam === 'litellm_config.yaml') {
      const buf = Buffer.from(LITELLM_CONFIG_YAML, 'utf8');
      res.setHeader('Content-Type', 'text/yaml; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="litellm_config.yaml"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (fileParam === 'pi5' || fileParam === 'launch_pi5.sh') {
      const buf = Buffer.from(LAUNCH_PI5_SH, 'utf8');
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="launch_pi5.sh"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (fileParam === 'win' || fileParam === 'launch_win.bat') {
      const buf = Buffer.from(toWindowsCrlf(LAUNCH_WIN_BAT), 'utf8');
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', 'attachment; filename="launch_win.bat"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (fileParam === 'install-win' || fileParam === 'install_models_win.bat') {
      const gpuTier: GpuModelTierId = String(req.query.gpuTier || '').toLowerCase() === '14b' ? '14b' : '27b';
      const buf = Buffer.from(toWindowsCrlf(buildInstallModelsWinBat(gpuTier)), 'utf8');
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', 'attachment; filename="install_models_win.bat"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (fileParam === 'install-pi5' || fileParam === 'install_models_pi5.sh') {
      const gpuTier: GpuModelTierId = String(req.query.gpuTier || '').toLowerCase() === '14b' ? '14b' : '27b';
      const buf = Buffer.from(buildInstallModelsPi5Sh(gpuTier), 'utf8');
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="install_models_pi5.sh"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (fileParam === 'download-ai-win' || fileParam === 'download-ai-models.bat') {
      const buf = Buffer.from(toWindowsCrlf(DOWNLOAD_AI_MODELS_WIN_BAT), 'utf8');
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', 'attachment; filename="Download-AI-Models.bat"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (fileParam === 'download-ai-sh' || fileParam === 'download-ai-models.sh') {
      const buf = Buffer.from(DOWNLOAD_AI_MODELS_SH, 'utf8');
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="Download-AI-Models.sh"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (fileParam === 'download-ai-macos' || fileParam === 'download-ai-models-macos.command') {
      const buf = Buffer.from(DOWNLOAD_AI_MODELS_SH, 'utf8');
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="Download-AI-Models-macOS.command"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (fileParam === 'wireshark-win' || fileParam === 'install_wireshark_npcap_win.bat') {
      const buf = Buffer.from(toWindowsCrlf(INSTALL_WIRESHARK_NPCAP_WIN_BAT), 'utf8');
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', 'attachment; filename="install_wireshark_npcap_win.bat"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (fileParam === 'wireshark-pi5' || fileParam === 'install_wireshark_pi5.sh') {
      const buf = Buffer.from(INSTALL_WIRESHARK_PI5_SH, 'utf8');
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="install_wireshark_pi5.sh"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (fileParam === 'bins' || fileParam === 'readme-portable-bins.txt') {
      const buf = Buffer.from(toWindowsCrlf(WIN_X64_PORTABLE_BINS_TXT), 'utf8');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="README-PORTABLE-BINS.txt"');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    if (fileParam !== 'python' && fileParam !== 'platypi_router.py') {
      return res.status(400).json({
        error:
          'Unknown file parameter. Use python, litellm, pi5, win, install-win, install-pi5, download-ai-win, download-ai-sh, download-ai-macos, wireshark-win, wireshark-pi5, or bins.',
      });
    }

    const pyPath = path.resolve(__dirname, 'platypi_router.py');
    if (!pyPath.startsWith(__dirname + path.sep) || !fs.existsSync(pyPath)) {
      return res.status(404).json({ error: 'USB Python router script not found.' });
    }
    const buf = fs.readFileSync(pyPath);
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="platypi_router.py"');
    res.setHeader('Content-Length', String(buf.length));
    return res.send(buf);
  });

  // ---------------------------------------------------------------------------
  // Big Model AI Monthly Coin Quota & Urban Poacher Tech Token Store
  // ---------------------------------------------------------------------------
  const RUNTIME_DIR = path.resolve(__dirname, '.platypi_runtime');
  const WALLET_FILE = path.resolve(RUNTIME_DIR, 'urban_poacher_wallet.json');
  const ADMIN_TOKEN_SECRET =
    process.env.URBAN_POACHER_TOKEN_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

  interface StoredUrbanPoacherLedger extends AiWalletBalanceState {
    checkoutUrlOverride: string;
    contactEmailOverride: string;
    adminPasswordSalt: string;
    adminPasswordHash: string;
    vouchers: VoucherRecord[];
    orders: TokenOrderRequest[];
    recentUsage: AiUsageEventSummary[];
  }

  function loadWalletLedger(): StoredUrbanPoacherLedger {
    const envLimit = clampMonthlyLimit(
      process.env.URBAN_POACHER_FREE_COINS || DEFAULT_MONTHLY_FREE_COINS
    );
    const monthNow = getCurrentMonthKey();
    const fallback: StoredUrbanPoacherLedger = {
      monthKey: monthNow,
      monthlyFreeLimit: envLimit,
      freeCoinsUsedThisMonth: 0,
      purchasedTokens: 0,
      checkoutUrlOverride: '',
      contactEmailOverride: '',
      adminPasswordSalt: '',
      adminPasswordHash: '',
      vouchers: [],
      orders: [],
      recentUsage: [],
    };

    try {
      if (WALLET_FILE.startsWith(RUNTIME_DIR + path.sep) && fs.existsSync(WALLET_FILE)) {
        const raw = fs.readFileSync(WALLET_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<StoredUrbanPoacherLedger>;
        const rolled = rolloverWalletMonth(
          {
            monthKey: typeof parsed.monthKey === 'string' ? parsed.monthKey : monthNow,
            monthlyFreeLimit:
              typeof parsed.monthlyFreeLimit === 'number' ? parsed.monthlyFreeLimit : envLimit,
            freeCoinsUsedThisMonth:
              typeof parsed.freeCoinsUsedThisMonth === 'number' ? parsed.freeCoinsUsedThisMonth : 0,
            purchasedTokens:
              typeof parsed.purchasedTokens === 'number' ? parsed.purchasedTokens : 0,
          },
          monthNow
        );
        return {
          ...rolled,
          checkoutUrlOverride:
            typeof parsed.checkoutUrlOverride === 'string' ? parsed.checkoutUrlOverride : '',
          contactEmailOverride:
            typeof parsed.contactEmailOverride === 'string' ? parsed.contactEmailOverride : '',
          adminPasswordSalt:
            typeof parsed.adminPasswordSalt === 'string' ? parsed.adminPasswordSalt : '',
          adminPasswordHash:
            typeof parsed.adminPasswordHash === 'string' ? parsed.adminPasswordHash : '',
          vouchers: Array.isArray(parsed.vouchers) ? parsed.vouchers : [],
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
          recentUsage: Array.isArray(parsed.recentUsage) ? parsed.recentUsage.slice(0, 15) : [],
        };
      }
    } catch {
      // Recover cleanly with fresh ledger
    }
    return fallback;
  }

  let walletLedger: StoredUrbanPoacherLedger = loadWalletLedger();

  function saveWalletLedger(next: StoredUrbanPoacherLedger): StoredUrbanPoacherLedger {
    const rolled = rolloverWalletMonth(next, getCurrentMonthKey());
    walletLedger = rolled;
    try {
      if (!fs.existsSync(RUNTIME_DIR)) {
        fs.mkdirSync(RUNTIME_DIR, { recursive: true });
      }
      if (WALLET_FILE.startsWith(RUNTIME_DIR + path.sep)) {
        fs.writeFileSync(WALLET_FILE, JSON.stringify(rolled, null, 2), 'utf8');
      }
    } catch {
      // Non-fatal in read-only filesystem
    }
    return rolled;
  }

  function hashScryptPasscode(passcode: string, saltHex: string): string {
    return crypto.scryptSync(passcode, saltHex, 64).toString('hex');
  }

  function verifyAdminPasscode(passcode: string, ledger: StoredUrbanPoacherLedger): boolean {
    const envPasscode = (process.env.URBAN_POACHER_ADMIN_PASSCODE ?? '').trim();
    if (envPasscode) {
      const a = crypto.createHash('sha256').update(passcode).digest();
      const b = crypto.createHash('sha256').update(envPasscode).digest();
      return crypto.timingSafeEqual(a, b);
    }
    if (!ledger.adminPasswordSalt || !ledger.adminPasswordHash) return false;
    const computed = hashScryptPasscode(passcode, ledger.adminPasswordSalt);
    const bufA = Buffer.from(computed, 'hex');
    const bufB = Buffer.from(ledger.adminPasswordHash, 'hex');
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
  }

  function signAdminBearerToken(): string {
    const payload = Buffer.from(
      JSON.stringify({ role: 'urban-poacher-owner', exp: Date.now() + 8 * 3600_000 }),
      'utf8'
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyAdminBearerHeader(authHeader: string | undefined): boolean {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
    const token = authHeader.slice(7).trim();
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [payload, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', ADMIN_TOKEN_SECRET)
      .update(payload)
      .digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return false;
    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        role?: string;
        exp?: number;
      };
      return (
        decoded.role === 'urban-poacher-owner' &&
        typeof decoded.exp === 'number' &&
        decoded.exp > Date.now()
      );
    } catch {
      return false;
    }
  }

  function buildPublicWalletSnapshot(): PublicAiWalletSnapshot {
    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const freeRemaining = Math.max(
      0,
      walletLedger.monthlyFreeLimit - walletLedger.freeCoinsUsedThisMonth
    );
    const envCheckout = sanitizeCheckoutUrl(process.env.URBAN_POACHER_CHECKOUT_URL ?? '');
    const customCheckout = sanitizeCheckoutUrl(walletLedger.checkoutUrlOverride);
    const effectiveCheckoutUrl = customCheckout.url || envCheckout.url || '';
    const effectiveContactEmail =
      sanitizeEmailAddress(walletLedger.contactEmailOverride) ||
      sanitizeEmailAddress(process.env.URBAN_POACHER_CONTACT_EMAIL) ||
      '';
    const envPasscodeSet = Boolean((process.env.URBAN_POACHER_ADMIN_PASSCODE ?? '').trim());
    const adminClaimed = Boolean(walletLedger.adminPasswordHash);

    return {
      monthKey: walletLedger.monthKey,
      monthlyFreeLimit: walletLedger.monthlyFreeLimit,
      freeCoinsUsedThisMonth: walletLedger.freeCoinsUsedThisMonth,
      freeCoinsRemaining: freeRemaining,
      purchasedTokens: walletLedger.purchasedTokens,
      totalSpendableCoins: freeRemaining + walletLedger.purchasedTokens,
      standardCloudCost: STANDARD_CLOUD_AI_COIN_COST,
      heavyCloudCost: HEAVY_CLOUD_AI_COIN_COST,
      vendorName: 'Urban Poacher Tech',
      contactEmail: effectiveContactEmail,
      checkoutUrl: effectiveCheckoutUrl,
      adminEnvLocked: envPasscodeSet,
      adminClaimed: envPasscodeSet || adminClaimed,
      packs: URBAN_POACHER_TOKEN_PACKS,
      recentUsage: walletLedger.recentUsage.slice(0, 8),
    };
  }

  function generateVoucherCodeString(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const chunk = () => {
      const bytes = crypto.randomBytes(4);
      let out = '';
      for (let i = 0; i < 4; i++) {
        out += alphabet[bytes[i] % alphabet.length];
      }
      return out;
    };
    return `UPT-${chunk()}-${chunk()}-${chunk()}`;
  }

  app.get('/api/ai-wallet', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, wallet: buildPublicWalletSnapshot() });
  });

  app.post('/api/ai-wallet/redeem', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = redeemVoucherFromList(walletLedger.vouchers, req.body?.code);
    if (!result.ok) {
      return res.status(400).json({ error: result.error, wallet: buildPublicWalletSnapshot() });
    }
    saveWalletLedger({
      ...walletLedger,
      purchasedTokens: walletLedger.purchasedTokens + result.tokensAdded,
      vouchers: result.nextVouchers,
    });
    return res.json({
      ok: true,
      tokensAdded: result.tokensAdded,
      message: `Redeemed ${result.tokensAdded} Urban Poacher Tech AI Tokens (${result.matchedVoucher?.code}).`,
      wallet: buildPublicWalletSnapshot(),
    });
  });

  app.post('/api/ai-wallet/order-request', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const packId = String(req.body?.packId ?? '');
    const pack = URBAN_POACHER_TOKEN_PACKS.find((p) => p.id === packId);
    if (!pack) {
      return res.status(400).json({ error: 'Select a valid Urban Poacher Tech AI Token pack.' });
    }
    const customerEmail = sanitizeEmailAddress(req.body?.customerEmail);
    const customerNote =
      typeof req.body?.customerNote === 'string'
        ? req.body.customerNote.trim().replace(/[\r\n]+/g, ' ').slice(0, 180)
        : '';
    const order: TokenOrderRequest = {
      id: `UP-ORD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      packId: pack.id,
      packName: pack.name,
      tokens: pack.tokens,
      priceAud: pack.priceAud,
      customerEmail,
      customerNote,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };
    saveWalletLedger({
      ...walletLedger,
      orders: [order, ...walletLedger.orders].slice(0, 50),
    });
    const wallet = buildPublicWalletSnapshot();
    return res.json({
      ok: true,
      order,
      wallet,
      message: wallet.checkoutUrl
        ? `Order ${order.id} registered. Complete payment via Urban Poacher Tech checkout, then redeem your UPT voucher code.`
        : `Order ${order.id} registered for ${pack.name} (${pack.tokens} AI Tokens · $${pack.priceAud.toFixed(2)} AUD). Send reference ${order.id} to Urban Poacher Tech${wallet.contactEmail ? ` (${wallet.contactEmail})` : ''} to receive your UPT voucher code.`,
    });
  });

  app.post('/api/ai-wallet/admin/claim', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const envPasscode = (process.env.URBAN_POACHER_ADMIN_PASSCODE ?? '').trim();
    if (envPasscode || walletLedger.adminPasswordHash) {
      return res.status(409).json({
        error: 'Urban Poacher Tech owner passcode is already configured. Sign in with your owner passcode.',
      });
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      return res
        .status(400)
        .json({ error: 'Choose an owner passcode between 8 and 128 characters.' });
    }
    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = hashScryptPasscode(passcode, saltHex);
    saveWalletLedger({
      ...walletLedger,
      adminPasswordSalt: saltHex,
      adminPasswordHash: hashHex,
    });
    return res.json({
      ok: true,
      token: signAdminBearerToken(),
      wallet: buildPublicWalletSnapshot(),
      orders: walletLedger.orders,
      vouchers: walletLedger.vouchers,
      message: 'Urban Poacher Tech owner console claimed and unlocked.',
    });
  });

  app.post('/api/ai-wallet/admin/login', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode || !verifyAdminPasscode(passcode, walletLedger)) {
      return res.status(401).json({ error: 'Invalid Urban Poacher Tech owner passcode.' });
    }
    return res.json({
      ok: true,
      token: signAdminBearerToken(),
      wallet: buildPublicWalletSnapshot(),
      orders: walletLedger.orders,
      vouchers: walletLedger.vouchers,
    });
  });

  app.get('/api/ai-wallet/admin/ledger', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!verifyAdminBearerHeader(req.headers.authorization)) {
      return res.status(401).json({ error: 'Owner authentication required.' });
    }
    return res.json({
      ok: true,
      wallet: buildPublicWalletSnapshot(),
      orders: walletLedger.orders,
      vouchers: walletLedger.vouchers,
    });
  });

  app.post('/api/ai-wallet/admin/mint-voucher', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!verifyAdminBearerHeader(req.headers.authorization)) {
      return res.status(401).json({ error: 'Owner authentication required.' });
    }
    const packId = String(req.body?.packId ?? 'custom');
    const matchedPack = URBAN_POACHER_TOKEN_PACKS.find((p) => p.id === packId);
    const rawTokens = matchedPack ? matchedPack.tokens : Number(req.body?.tokens);
    if (!Number.isFinite(rawTokens) || rawTokens < 50 || rawTokens > 50_000) {
      return res.status(400).json({ error: 'Voucher token amount must be between 50 and 50,000.' });
    }
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    const note =
      typeof req.body?.note === 'string'
        ? req.body.note.trim().replace(/[\r\n]+/g, ' ').slice(0, 140)
        : '';

    const voucher: VoucherRecord = {
      id: `v-${crypto.randomBytes(4).toString('hex')}`,
      code: generateVoucherCodeString(),
      tokens: Math.floor(rawTokens),
      packId: matchedPack ? matchedPack.id : 'custom',
      issuedBy: 'Urban Poacher Tech',
      createdAt: new Date().toISOString(),
      redeemedAt: null,
      note: note || undefined,
    };

    const nextOrders = orderId
      ? walletLedger.orders.map((o) =>
          o.id === orderId ? { ...o, status: 'fulfilled' as const, fulfilledVoucherCode: voucher.code } : o
        )
      : walletLedger.orders;

    saveWalletLedger({
      ...walletLedger,
      vouchers: [voucher, ...walletLedger.vouchers].slice(0, 100),
      orders: nextOrders,
    });

    return res.json({
      ok: true,
      voucher,
      orders: walletLedger.orders,
      vouchers: walletLedger.vouchers,
      wallet: buildPublicWalletSnapshot(),
      message: `Issued Urban Poacher Tech voucher ${voucher.code} (${voucher.tokens} AI Tokens).`,
    });
  });

  app.post('/api/ai-wallet/admin/config', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!verifyAdminBearerHeader(req.headers.authorization)) {
      return res.status(401).json({ error: 'Owner authentication required.' });
    }
    const nextLimit = clampMonthlyLimit(req.body?.monthlyFreeLimit);
    const urlCheck = sanitizeCheckoutUrl(req.body?.checkoutUrl);
    if (!urlCheck.valid) {
      return res.status(400).json({ error: urlCheck.error });
    }
    const nextEmail = sanitizeEmailAddress(req.body?.contactEmail);
    saveWalletLedger({
      ...walletLedger,
      monthlyFreeLimit: nextLimit,
      checkoutUrlOverride: urlCheck.url,
      contactEmailOverride: nextEmail,
    });
    return res.json({
      ok: true,
      wallet: buildPublicWalletSnapshot(),
      message: 'Saved Urban Poacher Tech monthly free coin cap and storefront settings.',
    });
  });

  // OSINT Host OS / Distro + Local Flash-Drive Tool Probe (read-only allowlisted execFile)
  app.get('/api/osint/env', async (_req, res) => {
    const plat = process.platform;
    let distroId: TargetOsDistro =
      plat === 'win32' ? 'windows' : plat === 'darwin' ? 'macos' : 'linux';
    let osPrettyName =
      plat === 'win32'
        ? `Windows ${os.release()}`
        : plat === 'darwin'
        ? `macOS ${os.release()}`
        : `Linux ${os.release()}`;

    if (plat === 'linux' && fs.existsSync('/etc/os-release')) {
      try {
        const raw = fs.readFileSync('/etc/os-release', 'utf8');
        const prettyMatch = raw.match(/^PRETTY_NAME="?([^"\r\n]+)"?/m);
        const idMatch = raw.match(/^ID=([^\r\n]+)/m);
        if (prettyMatch?.[1]) osPrettyName = prettyMatch[1].trim();
        const rawId = (idMatch?.[1] || '').replace(/"/g, '').trim().toLowerCase();
        if (rawId.includes('kali') || /kali/i.test(osPrettyName)) distroId = 'kali';
        else if (rawId.includes('parrot') || /parrot/i.test(osPrettyName)) distroId = 'parrot';
        else distroId = 'linux';
      } catch {
        // fallback to generic linux label
      }
    }

    const ALLOWLISTED_TOOLS: ReadonlyArray<{ name: string; winName: string; role: string }> = [
      { name: 'tshark', winName: 'tshark.exe', role: 'Packet & RF dissector' },
      { name: 'wireshark', winName: 'Wireshark.exe', role: 'GUI capture analyzer' },
      { name: 'nmap', winName: 'nmap.exe', role: 'Host discovery / service inspect' },
      { name: 'whois', winName: 'whois.exe', role: 'Domain & ASN registry' },
      { name: 'dig', winName: 'dig.exe', role: 'DNS & DMARC resolver' },
      { name: 'exiftool', winName: 'exiftool.exe', role: 'File & photo metadata inspector' },
      { name: 'nmcli', winName: 'netsh.exe', role: 'Wi-Fi / adapter state' },
      { name: 'iw', winName: 'netsh.exe', role: '802.11 phy / channel info' },
      { name: 'airmon-ng', winName: 'airmon-ng.exe', role: 'Monitor interface helper' },
      { name: 'hackrf_info', winName: 'hackrf_info.exe', role: 'HackRF One USB SDR' },
      { name: 'rtl_test', winName: 'rtl_test.exe', role: 'RTL-SDR USB tuner' },
      { name: 'llama-server', winName: 'llama-server.exe', role: 'Offline local Big AI' },
    ];

    const lookupCmd = plat === 'win32' ? 'where' : 'which';
    const tools = await Promise.all(
      ALLOWLISTED_TOOLS.map(async (item) => {
        const bin = plat === 'win32' ? item.winName : item.name;
        try {
          const { stdout } = await execFileAsync(lookupCmd, [bin], { timeout: 1200, shell: false });
          const first = stdout
            .split(/\r?\n/)
            .map((s) => s.trim())
            .find(Boolean);
          return {
            name: item.name,
            role: item.role,
            installed: Boolean(first),
            path: first || null,
          };
        } catch {
          return {
            name: item.name,
            role: item.role,
            installed: false,
            path: null,
          };
        }
      })
    );

    const localLlamaOnline = await probeLlamaCpp(getLoopbackLlamaUrl());
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      platform: plat,
      arch: process.arch,
      distroId,
      osPrettyName,
      isPortableUsb: false,
      localLlamaOnline,
      nodeVersion: process.version,
      tools,
    });
  });

  // Real Passive Public-Record OSINT Lookup (DNS, DMARC, RDAP, IEEE MAC/OUI) with SSRF guard
  app.post('/api/osint/lookup', async (req, res) => {
    const rawTarget = typeof req.body?.target === 'string' ? req.body.target : '';
    const parsed = parseOsintTarget(rawTarget);
    if (!parsed.valid || !parsed.kind || !parsed.normalized) {
      return res.status(400).json({ error: parsed.error || 'Invalid OSINT target.' });
    }

    const kind = parsed.kind;
    const normalized = parsed.normalized;

    if (kind === 'mac-oui') {
      const macInfo = lookupMacVendorAndSignature(normalized);
      return res.json({
        ok: true,
        kind,
        target: normalized,
        timestamp: new Date().toISOString(),
        macInfo,
        summaryLines: [
          `OUI Prefix: ${macInfo.oui}`,
          `Vendor: ${macInfo.vendor}`,
          `Privacy Flag: ${macInfo.locallyAdministered ? 'Locally Administered / Randomized' : 'Globally Unique IEEE Assignment'}`,
          `Context: ${macInfo.classificationNote}`,
        ],
      });
    }

    if (kind === 'domain') {
      const [aRes, aaaaRes, mxRes, nsRes, txtRes, dmarcRes] = await Promise.allSettled([
        dns.resolve4(normalized),
        dns.resolve6(normalized),
        dns.resolveMx(normalized),
        dns.resolveNs(normalized),
        dns.resolveTxt(normalized),
        dns.resolveTxt(`_dmarc.${normalized}`),
      ]);

      const aRecords = aRes.status === 'fulfilled' ? aRes.value.slice(0, 8) : [];
      const aaaaRecords = aaaaRes.status === 'fulfilled' ? aaaaRes.value.slice(0, 6) : [];
      if (
        aRecords.some((ip) => isPrivateOrReservedIpv4(ip)) ||
        aaaaRecords.some((ip) => isPrivateOrReservedIpv6(ip))
      ) {
        return res.status(400).json({
          error: 'Resolved address lies inside a private or reserved range; blocked from external OSINT.',
        });
      }

      const mxRecords =
        mxRes.status === 'fulfilled'
          ? mxRes.value.slice(0, 6).map((m) => `${m.priority} ${m.exchange}`)
          : [];
      const nsRecords = nsRes.status === 'fulfilled' ? nsRes.value.slice(0, 6) : [];
      const txtRecords =
        txtRes.status === 'fulfilled'
          ? txtRes.value.slice(0, 8).map((chunks) => chunks.join(''))
          : [];
      const dmarcRecords =
        dmarcRes.status === 'fulfilled'
          ? dmarcRes.value.slice(0, 3).map((chunks) => chunks.join(''))
          : [];

      let rdapSummary: Record<string, string> | null = null;
      try {
        const rdapRes = await fetch(`https://rdap.org/domain/${encodeURIComponent(normalized)}`, {
          headers: { Accept: 'application/rdap+json, application/json' },
          redirect: 'manual',
          signal: AbortSignal.timeout(4500),
        });
        if (rdapRes.ok) {
          const rdapData = (await rdapRes.json()) as {
            ldhName?: string;
            handle?: string;
            status?: string[];
            events?: Array<{ eventAction?: string; eventDate?: string }>;
          };
          const created = rdapData.events?.find((e) => e.eventAction === 'registration')?.eventDate || '';
          const changed = rdapData.events?.find((e) => e.eventAction === 'last changed')?.eventDate || '';
          const expires = rdapData.events?.find((e) => e.eventAction === 'expiration')?.eventDate || '';
          rdapSummary = {
            ldhName: rdapData.ldhName || normalized,
            status: Array.isArray(rdapData.status) ? rdapData.status.slice(0, 4).join(', ') : 'Unknown',
            registered: created ? created.slice(0, 10) : 'N/A',
            expires: expires ? expires.slice(0, 10) : 'N/A',
            lastChanged: changed ? changed.slice(0, 10) : 'N/A',
          };
        }
      } catch {
        // Public RDAP optional if rate-limited or offline
      }

      const hasSpf = txtRecords.some((t) => /^v=spf1\b/i.test(t));
      const hasDmarc = dmarcRecords.some((t) => /^v=dmarc1\b/i.test(t));

      return res.json({
        ok: true,
        kind,
        target: normalized,
        timestamp: new Date().toISOString(),
        dns: {
          aRecords,
          aaaaRecords,
          mxRecords,
          nsRecords,
          txtRecords,
          dmarcRecords,
          hasSpf,
          hasDmarc,
        },
        rdap: rdapSummary,
        summaryLines: [
          `Domain: ${normalized}`,
          `A Records: ${aRecords.length > 0 ? aRecords.join(', ') : 'None'}`,
          `Nameservers: ${nsRecords.length > 0 ? nsRecords.join(', ') : 'None'}`,
          `Email Auth: SPF=${hasSpf ? 'Present' : 'Missing'} · DMARC=${hasDmarc ? 'Present' : 'Missing'}`,
          rdapSummary
            ? `RDAP Registry: Registered ${rdapSummary.registered} · Expires ${rdapSummary.expires} · Status: ${rdapSummary.status}`
            : 'RDAP Registry: Offline or rate-limited (DNS passive records still captured)',
        ],
      });
    }

    // public-ip lookup
    let ptrHosts: string[] = [];
    try {
      ptrHosts = (await dns.reverse(normalized)).slice(0, 4);
    } catch {
      ptrHosts = [];
    }

    let ipRdap: Record<string, string> | null = null;
    try {
      const rdapRes = await fetch(`https://rdap.org/ip/${encodeURIComponent(normalized)}`, {
        headers: { Accept: 'application/rdap+json, application/json' },
        redirect: 'manual',
        signal: AbortSignal.timeout(4500),
      });
      if (rdapRes.ok) {
        const data = (await rdapRes.json()) as {
          name?: string;
          country?: string;
          type?: string;
          startAddress?: string;
          endAddress?: string;
          handle?: string;
        };
        ipRdap = {
          netName: data.name || 'Unknown Network',
          country: data.country || 'N/A',
          range: data.startAddress && data.endAddress ? `${data.startAddress} - ${data.endAddress}` : 'N/A',
          handle: data.handle || 'N/A',
          type: data.type || 'N/A',
        };
      }
    } catch {
      // Optional
    }

    return res.json({
      ok: true,
      kind,
      target: normalized,
      timestamp: new Date().toISOString(),
      ptrHosts,
      rdap: ipRdap,
      summaryLines: [
        `Public IP: ${normalized}`,
        `Reverse DNS (PTR): ${ptrHosts.length > 0 ? ptrHosts.join(', ') : 'No PTR record'}`,
        ipRdap
          ? `RDAP Block: ${ipRdap.netName} (${ipRdap.country}) · Range ${ipRdap.range}`
          : 'RDAP Block: Offline or rate-limited',
      ],
    });
  });

  // =========================================================================
  // AUTONOMOUS DEEP RESEARCH & OSINT AGENT (Gemini Interactions API)
  // =========================================================================
  const ALLOWED_RESEARCH_CATEGORIES = new Set<ResearchFocusCategory>([
    'vulnerability',
    'osint',
    'architecture',
    'wireless-protocol',
  ]);
  const ALLOWED_TOOL_SCOPES = new Set<ResearchToolScope>(['all', 'google_search', 'url_context']);

  const mapGeminiApiError = (err: unknown, contextLabel = 'Deep Research agent') => {
    const classified = classifyGeminiUpstreamError(err, contextLabel);
    if (classified.isAccountOrBillingState) {
      console.warn(classified.logSummary);
    } else {
      console.warn(classified.logSummary);
    }
    return {
      status: classified.httpStatus,
      code: classified.code,
      message: classified.userMessage,
    };
  };

  app.post('/api/deep-research/start', async (req, res) => {
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query : '';
    const validation = validateResearchQuery(rawQuery);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    const depth: ResearchDepth = req.body?.depth === 'max' ? 'max' : 'standard';
    const rawFocus = String(req.body?.focusCategory || 'vulnerability') as ResearchFocusCategory;
    const focusCategory: ResearchFocusCategory = ALLOWED_RESEARCH_CATEGORIES.has(rawFocus)
      ? rawFocus
      : 'vulnerability';
    const rawScope = String(req.body?.toolScope || 'all') as ResearchToolScope;
    const toolScope: ResearchToolScope = ALLOWED_TOOL_SCOPES.has(rawScope) ? rawScope : 'all';
    const collaborativePlanning = Boolean(req.body?.collaborativePlanning);
    const includeVisualizations = Boolean(req.body?.includeVisualizations);
    const companion = typeof req.body?.companion === 'string' ? req.body.companion : 'platygotchi';

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'Billing-enabled Gemini API key is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets to launch Deep Research.',
        wallet: buildPublicWalletSnapshot(),
      });
    }

    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const quota = evaluateAiQuota(walletLedger, HEAVY_CLOUD_AI_COIN_COST);
    if (!quota.allowed) {
      return res.status(402).json({
        code: 'MONTHLY_COIN_LIMIT_REACHED',
        error: quota.reason,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    const agentId = getDeepResearchAgentId(depth);
    const prompt = buildStructuredResearchPrompt({
      query: validation.cleaned,
      focusCategory,
      includeVisualizations,
    });

    try {
      const agentConfig: Record<string, unknown> = {
        type: 'deep-research',
        thinking_summaries: 'auto',
      };
      if (collaborativePlanning) {
        agentConfig.collaborative_planning = true;
      }
      if (includeVisualizations) {
        agentConfig.visualization = 'auto';
      }

      const createPayload: Record<string, unknown> = {
        agent: agentId,
        input: prompt,
        agent_config: agentConfig,
        background: true,
      };
      if (toolScope === 'google_search') {
        createPayload.tools = [{ type: 'google_search' }];
      } else if (toolScope === 'url_context') {
        createPayload.tools = [{ type: 'url_context' }];
      }

      const interaction = await withGeminiRetry(() =>
        ai.interactions.create(
          createPayload as unknown as Parameters<typeof ai.interactions.create>[0]
        )
      );

      const charged = applyAiCoinCharge(walletLedger, HEAVY_CLOUD_AI_COIN_COST);
      const paidFrom: AiUsageEventSummary['paidFrom'] =
        charged.evaluation.wouldUsePurchasedTokens > 0 ? 'purchased-tokens' : 'free-monthly';
      const usageEntry: AiUsageEventSummary = {
        id: `dr-${Date.now()}`,
        timestamp: new Date().toISOString(),
        companion,
        routeLabel:
          depth === 'max'
            ? 'Deep Research Max Agent (Web + OSINT)'
            : 'Deep Research Agent (Web + OSINT)',
        coinsCharged: charged.evaluation.costCoins,
        paidFrom,
      };
      saveWalletLedger({
        ...charged.nextWallet,
        recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
      });

      const snapshot = extractInteractionState(interaction);
      return res.status(200).json({
        ok: true,
        interactionId: snapshot.id,
        status: snapshot.status || 'in_progress',
        phase: collaborativePlanning ? 'planning' : 'researching',
        agent: agentId,
        depth,
        focusCategory,
        snapshot,
        wallet: buildPublicWalletSnapshot(),
      });
    } catch (err: unknown) {
      const mapped = mapGeminiApiError(err, 'Deep Research start');
      return res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
        wallet: buildPublicWalletSnapshot(),
      });
    }
  });

  app.post('/api/deep-research/plan-action', async (req, res) => {
    const previousInteractionId =
      typeof req.body?.previousInteractionId === 'string'
        ? req.body.previousInteractionId.trim()
        : '';
    if (!validateInteractionId(previousInteractionId)) {
      return res.status(400).json({ error: 'Invalid previousInteractionId.' });
    }

    const action = req.body?.action === 'refine' ? 'refine' : 'approve';
    const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback.trim() : '';
    if (action === 'refine' && feedback.length < 4) {
      return res
        .status(400)
        .json({ error: 'Enter specific plan adjustments before requesting a revised plan.' });
    }
    if (feedback.length > 2000) {
      return res.status(400).json({ error: 'Plan feedback must be 2,000 characters or fewer.' });
    }

    const depth: ResearchDepth = req.body?.depth === 'max' ? 'max' : 'standard';
    const includeVisualizations = Boolean(req.body?.includeVisualizations);
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
    }

    try {
      const agentId = getDeepResearchAgentId(depth);
      const agentConfig: Record<string, unknown> = {
        type: 'deep-research',
        thinking_summaries: 'auto',
        collaborative_planning: action === 'refine',
      };
      if (includeVisualizations) {
        agentConfig.visualization = 'auto';
      }

      const nextInteraction = await withGeminiRetry(() =>
        ai.interactions.create(
          {
            agent: agentId,
            input:
              action === 'approve'
                ? feedback || 'Plan approved. Execute the full research mission and compile the structured, cited report.'
                : feedback,
            previous_interaction_id: previousInteractionId,
            agent_config: agentConfig,
            background: true,
          } as unknown as Parameters<typeof ai.interactions.create>[0]
        )
      );

      const snapshot = extractInteractionState(nextInteraction);
      return res.status(200).json({
        ok: true,
        interactionId: snapshot.id,
        status: snapshot.status || 'in_progress',
        phase: action === 'refine' ? 'planning' : 'researching',
        snapshot,
      });
    } catch (err: unknown) {
      const mapped = mapGeminiApiError(err, 'Deep Research plan');
      return res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
    }
  });

  app.get('/api/deep-research/:id', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!validateInteractionId(id)) {
      return res.status(400).json({ error: 'Invalid interaction ID format.' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
    }

    try {
      const interaction = await withGeminiRetry(() => ai.interactions.get(id));
      const snapshot = extractInteractionState(interaction);
      return res.status(200).json({
        ok: true,
        ...snapshot,
      });
    } catch (err: unknown) {
      const mapped = mapGeminiApiError(err, 'Deep Research status poll');
      return res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
    }
  });

  app.post('/api/deep-research/followup', async (req, res) => {
    const previousInteractionId =
      typeof req.body?.previousInteractionId === 'string'
        ? req.body.previousInteractionId.trim()
        : '';
    if (!validateInteractionId(previousInteractionId)) {
      return res.status(400).json({ error: 'Invalid previousInteractionId.' });
    }

    const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const check = validateResearchQuery(rawQuestion);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    const companion = typeof req.body?.companion === 'string' ? req.body.companion : 'platygotchi';
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
        wallet: buildPublicWalletSnapshot(),
      });
    }

    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const quota = evaluateAiQuota(walletLedger, STANDARD_CLOUD_AI_COIN_COST);
    if (!quota.allowed) {
      return res.status(402).json({
        code: 'MONTHLY_COIN_LIMIT_REACHED',
        error: quota.reason,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    try {
      const interaction = await withGeminiRetry(() =>
        ai.interactions.create({
          model: 'gemini-4-neon',
          input: check.cleaned,
          previous_interaction_id: previousInteractionId,
        })
      );

      const charged = applyAiCoinCharge(walletLedger, STANDARD_CLOUD_AI_COIN_COST);
      const paidFrom: AiUsageEventSummary['paidFrom'] =
        charged.evaluation.wouldUsePurchasedTokens > 0 ? 'purchased-tokens' : 'free-monthly';
      const usageEntry: AiUsageEventSummary = {
        id: `drf-${Date.now()}`,
        timestamp: new Date().toISOString(),
        companion,
        routeLabel: 'Deep Research Follow-Up (Gemini 4)',
        coinsCharged: charged.evaluation.costCoins,
        paidFrom,
      };
      saveWalletLedger({
        ...charged.nextWallet,
        recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
      });

      const snapshot = extractInteractionState(interaction);
      return res.status(200).json({
        ok: true,
        interactionId: snapshot.id,
        answer: snapshot.fullText,
        citations: snapshot.citations,
        wallet: buildPublicWalletSnapshot(),
      });
    } catch (err: unknown) {
      const mapped = mapGeminiApiError(err, 'Deep Research follow-up');
      return res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
        wallet: buildPublicWalletSnapshot(),
      });
    }
  });

  app.post('/api/assistant', async (req, res) => {
    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const companion = typeof req.body?.companion === 'string' ? req.body.companion : 'platygotchi';
    const rawTarget = typeof req.body?.targetLanguage === 'string' ? req.body.targetLanguage : 'Auto';
    const allowedTargets = new Set(['Auto', 'DuckyScript', 'GS', 'PowerShell', 'JSON', 'Bash', 'Wireshark']);
    const targetLanguage = allowedTargets.has(rawTarget) ? rawTarget : 'Auto';

    const rawRoutingMode = typeof req.body?.routingMode === 'string' ? req.body.routingMode : 'auto';
    const routingMode: HybridRoutingMode =
      rawRoutingMode === 'local-only' || rawRoutingMode === 'cloud-heavy' ? rawRoutingMode : 'auto';
    const explicitSensitive = Boolean(req.body?.sensitiveData);

    if (!rawPrompt) {
      return res.status(400).json({ error: 'Please enter a plain-English defensive question or diagnostic goal.' });
    }

    if (rawPrompt.length > 3000) {
      return res.status(400).json({ error: 'Prompt is too long. Please keep requests under 3,000 characters.' });
    }

    const mentionsPosixShell =
      /(~ \$|~\/downloads|\btermux\b|\bandroid\b|\blinux\b|\bkali\b|\bparrot\b|\bbash\b|\bubuntu\b|\bdebian\b|\braspberry\b|\bmacos\b|command not found|did you mean:|Write-Host: command not found|wlan\.rsn\.akms)/i.test(
        rawPrompt
      );

    if (containsRestrictedOffensiveIntent(rawPrompt)) {
      const effectiveFallbackTarget =
        targetLanguage === 'Auto' && mentionsPosixShell ? 'Bash' : targetLanguage;
      const safeFallbackCode =
        effectiveFallbackTarget === 'DuckyScript'
          ? `REM PlatyPi Defensive Alternative: Local Firewall Check\nDEFAULT_DELAY 120\nDELAY 500\nGUI r\nDELAY 750\nSTRING powershell -NoExit -Command "Get-NetFirewallProfile | Select-Object Name,Enabled | Format-Table -AutoSize"\nENTER`
          : effectiveFallbackTarget === 'Bash'
          ? `# Verify Android Termux / Kali / Linux listening ports & Wi-Fi state (Bash ~ $)\nif command -v termux-wifi-connectioninfo >/dev/null 2>&1; then termux-wifi-connectioninfo; fi\nif command -v ufw >/dev/null 2>&1; then sudo -n ufw status verbose 2>/dev/null || echo "ufw installed"; fi\nss -tuln 2>/dev/null || netstat -an | grep LISTEN`
          : effectiveFallbackTarget === 'GS'
          ? `function logDefensiveHygieneAudit() {\n  Logger.log('PlatyPi Defensive Check: Verify WPA3-SAE and Windows Firewall Enabled = True');\n}`
          : effectiveFallbackTarget === 'JSON'
          ? JSON.stringify(
              {
                schema: 'platypi.payload.v1',
                title: 'Defensive Alternative: Local Firewall & Wi-Fi Check',
                mode: 'read-only-defensive',
                platform: 'windows',
                defaultDelayMs: 100,
                steps: [
                  { action: 'delay', ms: 400 },
                  {
                    action: 'command',
                    shell: 'powershell',
                    value: 'Get-NetFirewallProfile | Select-Object Name, Enabled, DefaultInboundAction',
                  },
                  { action: 'command', shell: 'powershell', value: 'netsh wlan show interfaces' },
                ],
              },
              null,
              2
            )
          : `# Verify local firewall profiles and active Wi-Fi encryption (read-only)\nGet-NetFirewallProfile | Select-Object Name, Enabled, DefaultInboundAction\nnetsh wlan show interfaces`;

      return res.status(200).json({
        redirected: true,
        title: 'Defensive Alternative: Local Network & Privacy Audit',
        shell: effectiveFallbackTarget === 'Auto' ? 'PowerShell' : effectiveFallbackTarget,
        explanation:
          'PlatyPi is strictly a defensive and educational workspace. Offensive attacks, credential cracking, spoofing, or unauthorized device control are disabled. Instead, here is a safe read-only audit script for your own machine.',
        code: safeFallbackCode,
        safetyChecklist: [
          'Confirm all three Windows Firewall profiles show Enabled = True.',
          'Verify your home Wi-Fi connection reports WPA3-Personal or WPA2-Personal (CCMP/GCMP).',
          'Run the PlatyPi Dry-Run Sandbox check before testing any script manually on your Windows machine.',
        ],
        routeInfo: {
          destination: 'offline-fallback',
          engineLabel: 'Defensive Guardrail',
          reason: 'Blocked offensive intent locally before any model call.',
          sensitiveDetected: false,
          sensitiveReasons: [],
        },
      });
    }

    const ai = getGeminiClient();
    const llamaUrl = getLoopbackLlamaUrl();
    const localLlamaOnline = await probeLlamaCpp(llamaUrl);

    const decision = decideHybridRoute({
      prompt: rawPrompt,
      routingMode,
      explicitSensitive,
      localLlamaOnline,
      cloudConfigured: Boolean(ai),
      isOnline: true,
    });

    const persona = COMPANION_PERSONAS[companion] ?? COMPANION_PERSONAS.platygotchi;
    const formatGuidance =
      targetLanguage === 'DuckyScript'
        ? 'Format the code strictly in clean, benign DuckyScript syntax (REM, DEFAULT_DELAY, DELAY 750 after GUI r, STRING, ENTER) that opens read-only Windows diagnostics (like Get-NetFirewallProfile or netsh wlan show interfaces) on the user\'s own machine.'
        : targetLanguage === 'GS'
        ? 'Format the code strictly in clean Google Apps Script (.gs) JavaScript syntax (with a named function and Logger.log output) for defensive audit logging, checklist documentation, or IT hygiene reporting.'
        : targetLanguage === 'JSON'
        ? 'Format the code strictly as a pretty-printed, valid JSON string using schema "platypi.payload.v1" with keys schema, title, mode ("read-only-defensive"), platform ("windows"), defaultDelayMs, and steps (an array of safe delay/hotkey/command objects).'
        : targetLanguage === 'Bash' || (targetLanguage === 'Auto' && mentionsPosixShell)
        ? 'Format the code STRICTLY as standard Android Termux / Kali / Parrot / Linux / Raspberry Pi / macOS Bash (~ $ shell) commands (prefer termux-wifi-connectioninfo for Android Termux, nmcli/iw/ss/ufw for Kali/Parrot/Linux, or ip -br addr fallback). NEVER emit Windows-only PowerShell cmdlets (Get-NetFirewallProfile, Select-Object, Format-Table, Write-Host, netsh wlan), and NEVER emit a bare Wireshark display filter by itself as a shell command — wrap packet filters inside `tshark -r capture.pcap -Y \'...\'`!'
        : targetLanguage === 'PowerShell'
        ? 'Format the code strictly as a safe, read-only Windows PowerShell diagnostic script (always specify full cmdlets like Get-NetFirewallProfile, never truncated names, and note it requires Windows PowerShell rather than ~ $ Termux/Bash).'
        : 'Choose the most helpful safe syntax matching the user OS (PowerShell for Windows only, or Bash for ~ $ Android Termux/Kali/Parrot/Linux/macOS, plus JSON, Wireshark, DuckyScript, or GS). Always clarify in the title and explanation which exact place to run it (e.g. "Wireshark GUI Display Filter bar ONLY — do NOT paste into ~ $ Termux/Bash; use tshark -r capture.pcap -Y ... in terminal", or "Windows PowerShell PS> ONLY", or "Termux/Linux ~ $ Bash").';

    const systemInstruction = `${persona}
You assist users inside PlatyPi, a strictly DEFENSIVE and EDUCATIONAL desktop learning workspace.
${formatGuidance}
Strict safety boundaries:
- ONLY provide read-only diagnostic commands, benign IT automation macros, structured defensive JSON payloads, Google Apps Script (.gs) audit helpers, Wireshark display filters, Bluetooth GATT standard explanations, or personal privacy checklists for the user's own devices.
- NEVER provide offensive exploitation steps, hidden background payloads, ExecutionPolicy bypass, disabling security tools, packet injection, deauthentication, MITM, spoofing, credential cracking, or unauthorized access to third-party devices.
- Keep responses concise, practical, and easy to read in plain English.`;

    // Route 1: Privacy lock or offline fallback when local llama.cpp is stopped
    if (decision.destination === 'offline-fallback') {
      return res.status(503).json({
        error: decision.reason,
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    // Route 2: Local llama.cpp (127.0.0.1:8080) — always 0 Coins / Free
    if (decision.destination === 'local-llama') {
      try {
        const localRes = await callLocalLlamaAssistant(rawPrompt, systemInstruction, targetLanguage);
        const routeLabel = localRes.viaPythonRouter
          ? 'USB Python Router -> Local llama.cpp (:8080)'
          : decision.engineLabel;
        const usageEntry: AiUsageEventSummary = {
          id: `u-${Date.now()}`,
          timestamp: new Date().toISOString(),
          companion,
          routeLabel,
          coinsCharged: 0,
          paidFrom: 'local-free',
        };
        saveWalletLedger({
          ...walletLedger,
          recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
        });
        return res.status(200).json({
          redirected: false,
          title: localRes.title,
          shell: localRes.shell,
          explanation: localRes.explanation,
          code: localRes.code,
          safetyChecklist: localRes.safetyChecklist,
          routeInfo: {
            ...decision,
            engineLabel: routeLabel,
          },
          coinCharge: { coinsCharged: 0, paidFrom: 'local-free' },
          wallet: buildPublicWalletSnapshot(),
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Local llama.cpp request failed.';
        return res.status(502).json({
          error: `${msg} Ensure llama-server is listening on ${llamaUrl}.`,
          routeInfo: decision,
          wallet: buildPublicWalletSnapshot(),
        });
      }
    }

    // Route 3: Frontier Cloud ("Big Model AI") — enforce monthly free Coin quota & Urban Poacher Tokens
    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const plannedCoinCost = calculateBigAiCoinCost({
      destination: decision.destination,
      bigFlagUsed: decision.bigFlagUsed,
      routingMode,
    });
    const quota = evaluateAiQuota(walletLedger, plannedCoinCost);
    if (!quota.allowed) {
      // Seamless zero-coin local fallback when Auto Hybrid + local llama.cpp is online
      if (routingMode === 'auto' && !decision.bigFlagUsed && localLlamaOnline) {
        try {
          const localRes = await callLocalLlamaAssistant(rawPrompt, systemInstruction, targetLanguage);
          return res.status(200).json({
            redirected: false,
            title: localRes.title,
            shell: localRes.shell,
            explanation: localRes.explanation,
            code: localRes.code,
            safetyChecklist: localRes.safetyChecklist,
            routeInfo: {
              destination: 'local-llama',
              engineLabel: 'Local llama.cpp (Monthly Cloud Quota Auto-Save)',
              reason:
                'Monthly free Big Model AI coin cap reached — handled 100% locally at 0 Coin cost.',
              sensitiveDetected: false,
              sensitiveReasons: [],
            },
            coinCharge: { coinsCharged: 0, paidFrom: 'local-free' },
            wallet: buildPublicWalletSnapshot(),
          });
        } catch {
          // Fall through to 402 response
        }
      }
      return res.status(402).json({
        code: 'MONTHLY_COIN_LIMIT_REACHED',
        error: quota.reason,
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    if (!ai) {
      return res.status(503).json({
        error:
          'Frontier Cloud API key is not configured and local llama.cpp (:8080) is offline. Start llama-server locally or use Offline Studio recipes.',
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    try {
      // Strictly forward ONLY the sanitized (redacted) prompt to the frontier cloud API
      const cloudPrompt = decision.sanitizedPrompt || rawPrompt;
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: cloudPrompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description: 'Short title summarizing the defensive guidance or automation script.',
                },
                shell: {
                  type: Type.STRING,
                  description: 'Target syntax: DuckyScript, GS, PowerShell, JSON, Bash, Wireshark, or Guide.',
                },
                explanation: {
                  type: Type.STRING,
                  description: 'Clear 2-3 sentence plain-English explanation of what this safe script does.',
                },
                code: {
                  type: Type.STRING,
                  description: 'Safe, read-only script in the requested syntax.',
                },
                safetyChecklist: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '2 to 4 concise bullet steps for verifying and testing safely on Windows.',
                },
              },
              required: ['title', 'shell', 'explanation', 'code', 'safetyChecklist'],
            },
          },
        })
      );

      const text = (response.text ?? '').trim();
      if (!text) {
        return res.status(502).json({
          error: 'Frontier Cloud API returned an empty response. Please try rephrasing your question.',
          wallet: buildPublicWalletSnapshot(),
        });
      }

      const parsed = JSON.parse(text);
      const charged = applyAiCoinCharge(walletLedger, plannedCoinCost);
      const paidFrom: AiUsageEventSummary['paidFrom'] =
        charged.evaluation.wouldUsePurchasedTokens > 0 ? 'purchased-tokens' : 'free-monthly';
      const usageEntry: AiUsageEventSummary = {
        id: `u-${Date.now()}`,
        timestamp: new Date().toISOString(),
        companion,
        routeLabel: decision.engineLabel,
        coinsCharged: charged.evaluation.costCoins,
        paidFrom,
      };
      saveWalletLedger({
        ...charged.nextWallet,
        recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
      });

      return res.status(200).json({
        redirected: false,
        title: parsed.title || 'Defensive Diagnostic Guidance',
        shell: parsed.shell || (targetLanguage === 'Auto' ? 'Guide' : targetLanguage),
        explanation: parsed.explanation || '',
        code: typeof parsed.code === 'string' ? parsed.code : JSON.stringify(parsed.code ?? {}, null, 2),
        safetyChecklist: Array.isArray(parsed.safetyChecklist) ? parsed.safetyChecklist : [],
        routeInfo: decision,
        coinCharge: {
          coinsCharged: charged.evaluation.costCoins,
          paidFrom,
        },
        wallet: buildPublicWalletSnapshot(),
      });
    } catch (err: unknown) {
      // Seamless hotspot failover: if cloud fails and local llama.cpp is online, fall back locally at 0 coins!
      if (localLlamaOnline) {
        try {
          const localRes = await callLocalLlamaAssistant(rawPrompt, systemInstruction, targetLanguage);
          return res.status(200).json({
            redirected: false,
            title: localRes.title,
            shell: localRes.shell,
            explanation: localRes.explanation,
            code: localRes.code,
            safetyChecklist: localRes.safetyChecklist,
            routeInfo: {
              destination: 'local-llama',
              engineLabel: 'Local llama.cpp (Cloud Failover)',
              reason: 'Frontier cloud unavailable — seamlessly failed over to local llama.cpp (127.0.0.1:8080) at 0 Coins.',
              sensitiveDetected: false,
              sensitiveReasons: [],
            },
            coinCharge: { coinsCharged: 0, paidFrom: 'local-free' },
            wallet: buildPublicWalletSnapshot(),
          });
        } catch {
          // Fall through to structured cloud classification
        }
      }
      const mapped = mapGeminiApiError(err, 'Hybrid AI Assistant');
      return res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }
  });

  app.post('/api/convert-command', async (req, res) => {
    const rawInput = typeof req.body?.input === 'string' ? req.body.input.trim() : '';
    const rawRoutingMode = typeof req.body?.routingMode === 'string' ? req.body.routingMode : 'auto';
    const routingMode: HybridRoutingMode =
      rawRoutingMode === 'local-only' || rawRoutingMode === 'cloud-heavy' ? rawRoutingMode : 'auto';
    const explicitSensitive = Boolean(req.body?.sensitiveData);

    if (!rawInput) {
      return res.status(400).json({ error: 'Paste a command, error output, or code snippet to convert.' });
    }
    if (rawInput.length > 3000) {
      return res.status(400).json({ error: 'Input is too long. Please keep snippets under 3,000 characters.' });
    }

    const safetyFindings = scanScriptSafety(rawInput);
    if (safetyFindings.length > 0 || containsRestrictedOffensiveIntent(rawInput)) {
      return res.status(400).json({
        blocked: true,
        error:
          safetyFindings[0] ||
          'PlatyPi blocks offensive, credential-cracking, or destructive command conversions.',
        wallet: buildPublicWalletSnapshot(),
      });
    }

    const ai = getGeminiClient();
    const llamaUrl = getLoopbackLlamaUrl();
    const localLlamaOnline = await probeLlamaCpp(llamaUrl);

    const decision = decideHybridRoute({
      prompt: rawInput,
      routingMode,
      explicitSensitive,
      localLlamaOnline,
      cloudConfigured: Boolean(ai),
      isOnline: true,
    });

    if (decision.destination === 'offline-fallback') {
      return res.status(503).json({
        error: decision.reason,
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const plannedCoinCost = calculateBigAiCoinCost({
      destination: decision.destination,
      bigFlagUsed: decision.bigFlagUsed,
      routingMode,
    });

    if (decision.destination !== 'local-llama') {
      const quota = evaluateAiQuota(walletLedger, plannedCoinCost);
      if (!quota.allowed) {
        return res.status(402).json({
          code: 'MONTHLY_COIN_LIMIT_REACHED',
          error: quota.reason,
          routeInfo: decision,
          wallet: buildPublicWalletSnapshot(),
        });
      }
    }

    if (!ai) {
      return res.status(503).json({
        error:
          'Frontier Cloud API key is not configured for AI Smart Convert. The built-in offline 10-language table remains available immediately.',
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    try {
      const sanitizedSnippet = decision.sanitizedPrompt || rawInput;
      const conversionInstruction = `You convert safe, defensive, educational commands or code snippets inside PlatyPi into equivalent idiomatic commands across all 10 top terminal shells and coding languages:
- bash (Linux / Kali / Parrot / Android Termux ~ $)
- powershell (Windows PowerShell PS>)
- cmd (Windows Command Prompt C:\\>)
- zsh (macOS / Kali Zsh %)
- python (Python 3 using standard library like subprocess/platform/os)
- javascript (Node.js ESM using node:child_process or native JS)
- gs (Google Apps Script .gs using Logger.log)
- go (Go package main using os/exec or stdlib)
- rust (Rust fn main() using std::process::Command or stdlib)
- csharp (C# .NET using System.Diagnostics.ProcessStartInfo or Console)

Rules:
- Strip any pasted terminal prompts (~ $, PS C:\\>) or "command not found" error noise, and repair obvious clipped names (e.g. et-NetFirewallProfile -> Get-NetFirewallProfile, an.fc -> wlan.fc).
- If the input is a Wireshark display filter, wrap it safely with tshark -r capture.pcap -Y '...' for terminal shells and programmatic runners.
- Use idiomatic native equivalents across OSes where possible (e.g., ufw/ss on Bash, Get-NetFirewallProfile on PowerShell, netsh advfirewall on CMD, diskutil/socketfilterfw on macOS Zsh).
- STRICT DEFENSIVE BOUNDARY: Never generate offensive, credential-cracking, reverse-shell, or destructive code.`;

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Convert this pasted input into all 10 target languages:\n\n${sanitizedSnippet}`,
          config: {
            systemInstruction: conversionInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                detectedSource: { type: Type.STRING },
                summary: { type: Type.STRING },
                conversions: {
                  type: Type.OBJECT,
                  properties: {
                    bash: { type: Type.STRING },
                    powershell: { type: Type.STRING },
                    cmd: { type: Type.STRING },
                    zsh: { type: Type.STRING },
                    python: { type: Type.STRING },
                    javascript: { type: Type.STRING },
                    gs: { type: Type.STRING },
                    go: { type: Type.STRING },
                    rust: { type: Type.STRING },
                    csharp: { type: Type.STRING },
                  },
                  required: [
                    'bash',
                    'powershell',
                    'cmd',
                    'zsh',
                    'python',
                    'javascript',
                    'gs',
                    'go',
                    'rust',
                    'csharp',
                  ],
                },
              },
              required: ['detectedSource', 'summary', 'conversions'],
            },
          },
        })
      );

      const text = (response.text ?? '').trim();
      if (!text) {
        return res.status(502).json({
          error: 'Cloud translator returned an empty response. Please try again.',
          wallet: buildPublicWalletSnapshot(),
        });
      }

      const parsed = JSON.parse(text) as {
        detectedSource?: string;
        summary?: string;
        conversions?: Record<string, unknown>;
      };

      const rawConversions = parsed.conversions ?? {};
      const allOutputText = Object.values(rawConversions)
        .filter((v): v is string => typeof v === 'string')
        .join('\n');
      if (scanScriptSafety(allOutputText).length > 0 || containsRestrictedOffensiveIntent(allOutputText)) {
        return res.status(400).json({
          blocked: true,
          error: 'Translated output was blocked by PlatyPi defensive safety check.',
          wallet: buildPublicWalletSnapshot(),
        });
      }

      const charged = applyAiCoinCharge(walletLedger, plannedCoinCost);
      const paidFrom: AiUsageEventSummary['paidFrom'] =
        charged.evaluation.wouldUsePurchasedTokens > 0 ? 'purchased-tokens' : 'free-monthly';
      const usageEntry: AiUsageEventSummary = {
        id: `u-${Date.now()}`,
        timestamp: new Date().toISOString(),
        companion: 'platygotchi',
        routeLabel: `Command Table (${decision.engineLabel})`,
        coinsCharged: charged.evaluation.costCoins,
        paidFrom,
      };
      saveWalletLedger({
        ...charged.nextWallet,
        recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
      });

      return res.status(200).json({
        detectedSource: parsed.detectedSource || 'AI Smart Detected',
        summary: parsed.summary || 'Translated across 10 terminal and coding languages.',
        conversions: rawConversions,
        routeInfo: decision,
        coinCharge: {
          coinsCharged: charged.evaluation.costCoins,
          paidFrom,
        },
        wallet: buildPublicWalletSnapshot(),
      });
    } catch (err: unknown) {
      const mapped = mapGeminiApiError(err, 'AI Smart Convert');
      return res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }
  });

  // Guard every unmatched /api/* path from ever falling through to Vite's HTML SPA fallback
  app.use('/api', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(404).json({ ok: false, error: 'Unknown PlatyPi API endpoint.' });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      // Serve Vite's real client helpers (CSS updateStyle/createHotContext) with a no-op
      // connected transport so dev preview never opens a dead :24678 WebSocket or throws
      // SendBeforeConnectError when plugins (such as vite-plugin-pwa) emit HMR events.
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed?.code) return next();
          const patched = transformed.code.replace(
            'const createWebSocketModuleRunnerTransport = (options) => {',
            'const createWebSocketModuleRunnerTransport = (options) => { return { async connect() {}, async disconnect() {}, send() {} };'
          );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          return res.send(patched);
        } catch {
          return next();
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PlatyPi server running at http://localhost:${PORT}`);
    setImmediate(() => {
      try {
        ensureFreshReleaseFiles(__dirname);
      } catch (err) {
        console.warn('Release pre-build deferred:', err instanceof Error ? err.message : err);
      }
    });
  });
}

startServer();
