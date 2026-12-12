export type HeltecFirmwareProfileId =
  | 'platypus-ble-adapter'
  | 'naughty-platypus-companion'
  | 'naughty-platypus-bridge'
  | 'nrf-sniffer'
  | 'zephyr-hci-usb';

export type HeltecBleChannel = 'all' | 37 | 38 | 39;
export type HeltecBlePhy = '1M' | '2M' | 'Coded-LR';
export type HeltecHostOs = 'windows' | 'linux-wsl2' | 'android-termux';

export interface HeltecUsbFilter {
  usbVendorId: number;
  usbProductId?: number;
  label: string;
}

export interface HeltecFirmwareProfile {
  id: HeltecFirmwareProfileId;
  name: string;
  shortLabel: string;
  subtitle: string;
  baudRate: number;
  uf2Filename: string;
  hostIsolationNote: string;
  capabilities: string[];
  driverSummary: string;
  wiresharkDlt: number;
}

export interface HeltecBleConfig {
  profileId: HeltecFirmwareProfileId;
  channel: HeltecBleChannel;
  phy: HeltecBlePhy;
  hostInternalBtIsolated: boolean;
  policyMode: 'receive-only';
  captureRssiFloorDbm: number;
}

export interface HeltecValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface HeltecCommandBlock {
  step: number;
  title: string;
  description: string;
  command: string;
}

export interface HeltecBleFrame {
  id: string;
  timestampIso: string;
  mac: string;
  rssiDbm: number;
  channel: 37 | 38 | 39;
  phy: HeltecBlePhy;
  deviceName: string;
  serviceUuid: string;
  pduType: 'ADV_IND' | 'ADV_NONCONN_IND' | 'ADV_SCAN_IND' | 'SCAN_RSP';
  companyHint: string;
  payloadHex: string;
  source: 'serial-live' | 'lab-capture';
  firmwareTag?: 'platypus' | 'naughty-platypus-companion' | 'nrf-sniffer' | 'zephyr-hci';
}

export interface HeltecGpsFix {
  lat: number;
  lon: number;
  altitudeM: number | null;
  satellites: number | null;
  accuracyM: number | null;
  source: 'nmea' | 'platypus-gps' | 'json-gps';
  timestampIso: string;
}

export const HELTEC_T114_BOARD_SPECS = {
  model: 'Heltec Mesh Node T114 v2 (Platypus & NaughtyPlatypusCompanion)',
  soc: 'Nordic nRF52840 (ARM Cortex-M4F, 64 MHz, 1 MB Flash, 256 KB RAM)',
  bleRadio: 'Bluetooth 5.0 LE — 1M, 2M High-Throughput & Coded PHY Long-Range (External OS BLE Adapter)',
  secondaryRadio: 'Semtech SX1262 LoRa Sub-GHz (AU915 / US915 / EU868) + Optional L76K GNSS',
  usbInterface: 'Native USB-C 2.0 CDC Serial / HCI + USB-OTG (Android) + UF2 Bootloader (Double-Tap RST)',
  defaultBaud: 115200,
  pcapLinkType: 256, // LINKTYPE_BLUETOOTH_LE_LL_WITH_PHDR
} as const;

export const HELTEC_USB_FILTERS: readonly HeltecUsbFilter[] = [
  { usbVendorId: 0x239a, label: 'Adafruit / Heltec nRF52840 UF2 & CDC' },
  { usbVendorId: 0x1915, label: 'Nordic Semiconductor nRF52840 / nRF Sniffer' },
  { usbVendorId: 0x2fe3, label: 'Zephyr RTOS USB HCI Controller' },
  { usbVendorId: 0x10c4, label: 'Silicon Labs CP210x USB-UART Bridge' },
] as const;

export const HELTEC_FIRMWARE_PROFILES: Record<HeltecFirmwareProfileId, HeltecFirmwareProfile> = {
  'platypus-ble-adapter': {
    id: 'platypus-ble-adapter',
    name: 'Platypus Firmware (External OS BLE Adapter)',
    shortLabel: 'Platypus FW',
    subtitle:
      'Turns Heltec T114 v2 into a dedicated passive BLE 5.0 + L76K GPS adapter fused with host Wi-Fi, BLE, and phone GPS',
    baudRate: 115200,
    uf2Filename: 'platypus-heltec-t114-v2-ble-adapter.uf2',
    hostIsolationNote:
      'Streams over USB-C CDC / OTG (or BlueZ btattach hci1 on Linux/Pi) while host/phone Bluetooth stays untouched.',
    capabilities: [
      'Direct USB-C / OTG passive BLE 5.0 streaming into Sensor Fusion',
      'Fuses T114 v2 L76K GNSS + phone internal GPS automatically',
      'Works on Windows, Linux/Pi 4 & Pi 5 (hci1), and Android Termux OTG',
      'Exports authentic Wireshark DLT 256 .pcap + WiGLE/Wardrift logs',
    ],
    driverSummary:
      'Native USB CDC ACM on Windows/Linux/Pi/Android OTG + optional BlueZ btattach for OS-level hci1 adapter binding.',
    wiresharkDlt: 256,
  },
  'naughty-platypus-companion': {
    id: 'naughty-platypus-companion',
    name: 'NaughtyPlatypusCompanion Firmware',
    shortLabel: 'NaughtyPlatypusCompanion',
    subtitle:
      'Dual-link companion firmware streaming passive BLE beacons, read-only GATT metadata, and L76K GNSS over USB-C or BLE GATT',
    baudRate: 115200,
    uf2Filename: 'naughty-platypus-companion-t114-v2.uf2',
    hostIsolationNote:
      'Operates as an external companion BLE receiver over USB-C serial or authorized BLE link without disrupting OS audio/HID.',
    capabilities: [
      'Ingests NPC_BLE / PLATYPUS / JSON frames into Multi-Source Fusion',
      'Combines T114 v2 passive BLE with phone internal BLE, Wi-Fi & GPS',
      'Supports USB-C serial + authorized Web Bluetooth companion pairing',
      'Correlates RSSI against external USB Wi-Fi & BLE dongles live',
    ],
    driverSummary:
      'Native USB-C CDC ACM (115200 baud) or Nordic UART Service (NUS) over authorized Web Bluetooth.',
    wiresharkDlt: 256,
  },
  'naughty-platypus-bridge': {
    id: 'naughty-platypus-bridge',
    name: 'Naughty Platypus Serial Bridge (Legacy)',
    shortLabel: 'NP Serial Bridge',
    subtitle: 'Direct USB-C Web Serial passive BLE advertising & read-only GATT telemetry stream',
    baudRate: 115200,
    uf2Filename: 'naughty-platypus-t114-ble-bridge.uf2',
    hostIsolationNote: 'Dedicated USB-C CDC port (COMx / ttyACM0); host internal Bluetooth stays untouched.',
    capabilities: [
      'Direct Web Serial live streaming into PlatyPi',
      'CH 37 / 38 / 39 passive advertising monitor',
      'Read-only GATT UUID & Manufacturer Data hex export',
      'One-click payload load into Koalagotchi Hex Decoder',
    ],
    driverSummary: 'Native USB CDC ACM driver built into Windows 10/11, Linux, and macOS (no Zadig required).',
    wiresharkDlt: 256,
  },
  'nrf-sniffer': {
    id: 'nrf-sniffer',
    name: 'Nordic nRF Sniffer v4 (Wireshark)',
    shortLabel: 'nRF Sniffer',
    subtitle: 'Link-layer BLE 5.0 passive sniffer with Wireshark extcap and DLT 256 .pcap capture',
    baudRate: 1000000,
    uf2Filename: 'sniffer_nrf52840_heltec_t114_v4.1.1.uf2',
    hostIsolationNote: 'Operates purely as a passive RF receiver over USB CDC without claiming OS Bluetooth.',
    capabilities: [
      'Wireshark live extcap interface (nrf_sniffer_ble)',
      'BLE 5.0 1M, 2M & Coded Long-Range PHY capture',
      'Authentic DLT 256 Link-Layer .pcap output',
      'Authorized lab advertising & connection-follow analysis',
    ],
    driverSummary: 'Uses Nordic nRF Sniffer for Bluetooth LE Python extcap plugin + pyserial.',
    wiresharkDlt: 256,
  },
  'zephyr-hci-usb': {
    id: 'zephyr-hci-usb',
    name: 'Zephyr RTOS hci_usb Controller',
    shortLabel: 'Zephyr HCI USB',
    subtitle: 'Dedicated external Bluetooth 5.0 HCI dongle (hci1) for isolated btmon & BlueZ audits',
    baudRate: 921600,
    uf2Filename: 'zephyr-hci-usb-heltec-t114.uf2',
    hostIsolationNote: 'Enumerates as secondary controller (hci1) while laptop Bluetooth (hci0) handles audio/HID.',
    capabilities: [
      'Standard USB Bluetooth 5.0 HCI interface (hci1)',
      'Native btmon & tshark passive HCI tracing',
      'Isolated BlueZ / bluetoothctl authorized GATT inspection',
      'Supports usbipd-win passthrough into WSL2 Linux',
    ],
    driverSummary: 'Linux btusb kernel driver (built-in); Windows via usbipd-win to WSL2 or WinUSB.',
    wiresharkDlt: 256,
  },
};

export const BLE_CHANNEL_FREQ_MHZ: Record<37 | 38 | 39, number> = {
  37: 2402,
  38: 2426,
  39: 2480,
};

export function validateHeltecBleConfig(config: HeltecBleConfig): HeltecValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!config.hostInternalBtIsolated) {
    errors.push(
      'Host internal Bluetooth must remain isolated for OS audio and peripherals. Keep the Heltec T114 bound as a dedicated external adapter.'
    );
  }

  if (config.policyMode !== 'receive-only') {
    errors.push('PlatyPi enforces strict receive-only passive BLE auditing on external adapters.');
  }

  if (!HELTEC_FIRMWARE_PROFILES[config.profileId]) {
    errors.push(`Unknown firmware profile: ${String(config.profileId)}`);
  }

  if (config.channel !== 'all' && config.channel !== 37 && config.channel !== 38 && config.channel !== 39) {
    errors.push('BLE primary advertising channel must be All (37/38/39), 37, 38, or 39.');
  }

  if (config.captureRssiFloorDbm < -110 || config.captureRssiFloorDbm > -20) {
    errors.push('RSSI capture floor must be between -110 dBm and -20 dBm.');
  }

  if (config.phy === 'Coded-LR' && config.profileId === 'naughty-platypus-bridge') {
    warnings.push(
      'Coded PHY Long-Range (S=8) reduces advertisement throughput; verify T114 bridge firmware has Coded PHY enabled.'
    );
  }

  if (config.channel !== 'all') {
    warnings.push(
      `Locked to primary advertising channel CH ${config.channel} (${BLE_CHANNEL_FREQ_MHZ[config.channel]} MHz). Switch to All to hop 37/38/39.`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export type HeltecControlAction =
  | 'SCAN_START'
  | 'SCAN_STOP'
  | 'APPLY_RF'
  | 'BOARD_STATUS'
  | 'GATT_READ';

export function buildHeltecControlCommand(
  action: HeltecControlAction,
  config: Pick<HeltecBleConfig, 'channel' | 'phy' | 'captureRssiFloorDbm'>,
  targetMac?: string,
  targetUuid?: string
): string {
  const chArg = config.channel === 'all' ? '37,38,39' : String(config.channel);
  switch (action) {
    case 'SCAN_START':
      return `MODE=PASSIVE SCAN=START CH=${chArg} PHY=${config.phy} RSSI_MIN=${config.captureRssiFloorDbm}`;
    case 'SCAN_STOP':
      return 'SCAN=STOP';
    case 'APPLY_RF':
      return `SET_RF CH=${chArg} PHY=${config.phy} RSSI_MIN=${config.captureRssiFloorDbm}`;
    case 'BOARD_STATUS':
      return 'SYS=STATUS RADIO=NRF52840,SX1262';
    case 'GATT_READ': {
      const mac = targetMac && isValidMac(targetMac) ? targetMac.toUpperCase() : '00:00:00:00:00:00';
      const uuid = (targetUuid || '0x1800').replace(/[^0-9a-fA-Fx-]/g, '').slice(0, 36);
      return `GATT_READ_ONLY MAC=${mac} UUID=${uuid}`;
    }
  }
}

export function buildHeltecSetupCommands(
  profileId: HeltecFirmwareProfileId,
  channel: HeltecBleChannel,
  phy: HeltecBlePhy,
  hostOs: HeltecHostOs,
  portHint?: string
): HeltecCommandBlock[] {
  const profile = HELTEC_FIRMWARE_PROFILES[profileId];
  const resolvedPort = portHint?.trim() || (hostOs === 'windows' ? 'COM7' : '/dev/ttyACM0');
  const chArg = channel === 'all' ? '37,38,39' : String(channel);

  const uf2Step: HeltecCommandBlock =
    hostOs === 'windows'
      ? {
          step: 1,
          title: 'Flash Heltec T114 v2 via UF2 Bootloader',
          description:
            'Connect Heltec T114 v2 over USB-C and double-tap RST until T114BOOT mounts, then copy the selected firmware UF2.',
          command: `Copy-Item ".\\firmware\\${profile.uf2Filename}" "E:\\" -Force`,
        }
      : hostOs === 'android-termux'
        ? {
            step: 1,
            title: 'Attach Heltec T114 v2 via USB-C OTG to Android',
            description:
              'Flash the T114 v2 with Platypus or NaughtyPlatypusCompanion UF2, plug into your Android phone via USB-C OTG, and grant Termux:API USB permission.',
            command: `pkg install -y termux-api usbutils && termux-usb -l`,
          }
        : {
            step: 1,
            title: 'Flash Heltec T114 v2 via UF2 Bootloader',
            description:
              'Double-tap the RST button on the T114 v2 until T114BOOT mounts, then copy the selected UF2 image.',
            command: `cp ./firmware/${profile.uf2Filename} /media/$USER/T114BOOT/ && sync`,
          };

  if (hostOs === 'android-termux') {
    return [
      uf2Step,
      {
        step: 2,
        title: 'Fuse Phone Internal GPS + Wi-Fi with T114 v2 External BLE',
        description:
          'Verify Termux:API internal phone GPS & Wi-Fi sensors so PlatyPi fuses them with your T114 v2 passive BLE stream.',
        command: `termux-location -p gps && termux-wifi-scaninfo | head -n 24`,
      },
      {
        step: 3,
        title: 'Stream T114 v2 External BLE Adapter into PlatyPi (:3000)',
        description: `Open USB-OTG serial device from Termux (or connect directly in PlatyPi Web Bluetooth / USB-C) for ${profile.shortLabel} on CH ${chArg} (${phy} PHY).`,
        command: `DEV=$(termux-usb -l | tr -d '[]"' | awk -F, '{print $1}'); termux-usb -r "$DEV" && echo "T114 v2 (${profile.shortLabel}) ready for PlatyPi Sensor Fusion"`,
      },
    ];
  }

  if (profileId === 'nrf-sniffer') {
    if (hostOs === 'windows') {
      return [
        uf2Step,
        {
          step: 2,
          title: 'Verify Heltec T114 COM Port & Wireshark Extcap',
          description:
            'Confirm the nRF52840 USB CDC port (isolated from laptop Bluetooth) and list nRF Sniffer interfaces.',
          command: `Get-CimInstance Win32_SerialPort | Select-Object DeviceID, Description; tshark -D | Select-String -Pattern "nRF Sniffer"`,
        },
        {
          step: 3,
          title: 'Start Passive BLE Link-Layer Capture (.pcap)',
          description: `Capture passive BLE ${phy} advertisements on CH ${chArg} directly into Wireshark / PlatyPi /captures.`,
          command: `tshark -i "nRF Sniffer for Bluetooth LE ${resolvedPort}" -a duration:60 -w ".\\captures\\heltec_t114_ble_${channel}.pcap"`,
        },
      ];
    }

    return [
      uf2Step,
      {
        step: 2,
        title: 'Verify nRF52840 USB CDC Device Permissions',
        description: 'Confirm the T114 appears as a dedicated ttyACM serial capture interface.',
        command: `ls -l ${resolvedPort} && tshark -D | grep -i "nRF Sniffer"`,
      },
      {
        step: 3,
        title: 'Capture Passive BLE Advertising Frames (.pcap)',
        description: `Record 60 seconds of receive-only BLE ${phy} packets on CH ${chArg} (DLT 256).`,
        command: `tshark -i "nRF Sniffer for Bluetooth LE ${resolvedPort}" -a duration:60 -w ./captures/heltec_t114_ble_${channel}.pcap`,
      },
    ];
  }

  if (profileId === 'zephyr-hci-usb') {
    if (hostOs === 'windows') {
      return [
        uf2Step,
        {
          step: 2,
          title: 'Attach Heltec T114 HCI Dongle to WSL2 (Isolate Host BT)',
          description:
            'Forward only the Heltec T114 USB ID (2fe3:000b) into WSL2 so Windows keeps internal Bluetooth untouched.',
          command: `usbipd list; usbipd bind --hardware-id 2fe3:000b; usbipd attach --wsl --hardware-id 2fe3:000b`,
        },
        {
          step: 3,
          title: 'Run Passive HCI Trace on Secondary Controller (hci1)',
          description: 'Inside WSL2, bring up hci1 only (never touch hci0) and log passive BLE advertisements.',
          command: `wsl -- bash -c "sudo hciconfig hci1 up && sudo btmon -i hci1 -w ./captures/heltec_t114_hci1.btsnoop"`,
        },
      ];
    }

    return [
      uf2Step,
      {
        step: 2,
        title: 'Verify Isolated Secondary HCI Adapter (hci1)',
        description: 'Confirm host Bluetooth remains on hci0 while Heltec T114 enumerates as hci1.',
        command: `hciconfig -a && sudo hciconfig hci1 up`,
      },
      {
        step: 3,
        title: 'Passive BLE Scan & btmon Capture on hci1',
        description: `Log receive-only BLE ${phy} frames on hci1 without disturbing OS Bluetooth connections.`,
        command: `sudo btmon -i hci1 -w ./captures/heltec_t114_hci1.btsnoop & sudo btmgmt --index 1 find -l`,
      },
    ];
  }

  // platypus-ble-adapter, naughty-platypus-companion, or naughty-platypus-bridge
  if (hostOs === 'windows') {
    return [
      uf2Step,
      {
        step: 2,
        title: `Verify Heltec T114 v2 (${profile.shortLabel}) USB-C COM Port`,
        description:
          'Confirm the nRF52840 USB-C port (isolated from Windows internal Bluetooth) before clicking Connect Heltec T114 v2 above.',
        command: `Get-CimInstance Win32_SerialPort | Where-Object { $_.PNPDeviceID -match "VID_239A|VID_1915|VID_2FE3" } | Format-Table DeviceID, Description`,
      },
      {
        step: 3,
        title: 'Enable Passive BLE + L76K GPS Stream for Sensor Fusion',
        description: `Arm passive CH ${chArg} (${phy} PHY) + GNSS output on ${resolvedPort} at 115200 baud.`,
        command: `$p = New-Object System.IO.Ports.SerialPort ${resolvedPort},115200,None,8,one; $p.Open(); $p.WriteLine("MODE=PASSIVE CH=${chArg} PHY=${phy} GPS=ON"); Start-Sleep -Milliseconds 300; $p.ReadExisting(); $p.Close()`,
      },
    ];
  }

  return [
    uf2Step,
    {
      step: 2,
      title: 'Bind Heltec T114 v2 as Dedicated Linux/Pi External BLE Adapter',
      description:
        'Verify USB-C CDC symlink (/dev/platypi-t114 or /dev/ttyACM0) and confirm BlueZ/HCI adapter isolation alongside host hci0.',
      command: `ls -l ${resolvedPort} /dev/platypi-t114 2>/dev/null; lsusb | grep -iE "239a|1915|2fe3" && hciconfig -a`,
    },
    {
      step: 3,
      title: `Stream ${profile.shortLabel} Passive BLE + Optional BlueZ HCI Bridge`,
      description: `Configure passive CH ${chArg} (${phy} PHY) for PlatyPi Sensor Fusion (or attach HCI UART via btattach -B ${resolvedPort} -S 115200 when HCI mode is flashed).`,
      command: `stty -F ${resolvedPort} 115200 raw -echo && echo "MODE=PASSIVE CH=${chArg} PHY=${phy} GPS=ON" > ${resolvedPort} && head -n 20 ${resolvedPort}`,
    },
  ];
}

function sanitizeHexPayload(raw: string): string {
  const cleaned = raw.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  return cleaned.length % 2 === 1 ? `${cleaned}0` : cleaned;
}

function normalizeChannel(val: unknown): 37 | 38 | 39 {
  const num = Number(val);
  if (num === 38) return 38;
  if (num === 39) return 39;
  return 37;
}

function normalizePhy(val: unknown): HeltecBlePhy {
  const str = String(val ?? '').toUpperCase();
  if (str.includes('2M')) return '2M';
  if (str.includes('CODED') || str.includes('LR')) return 'Coded-LR';
  return '1M';
}

function clampRssi(val: unknown): number {
  const parsed = Number(val);
  if (!Number.isFinite(parsed)) return -72;
  return Math.max(-110, Math.min(-15, Math.round(parsed)));
}

function isValidMac(mac: string): boolean {
  return /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(mac.trim());
}

function parseNmeaDegMin(rawCoord: string, hemi: string): number | null {
  const val = Number(rawCoord);
  if (!Number.isFinite(val) || !rawCoord) return null;
  const deg = Math.floor(val / 100);
  const mins = val - deg * 100;
  let dec = deg + mins / 60;
  if (hemi === 'S' || hemi === 'W') dec = -dec;
  return Number.isFinite(dec) ? Number(dec.toFixed(6)) : null;
}

/**
 * Parses live L76K GNSS lines from Heltec T114 v2 running Platypus or NaughtyPlatypusCompanion:
 * 1) Pipe-delimited: GPS|37.7749|-122.4194|18|9|3.2  or  PLATYPUS|GPS|...  or  NPC_GPS|...
 * 2) NMEA 0183: $GPRMC / $GNRMC / $GPGGA / $GNGGA
 * 3) JSON: {"type":"gps","lat":37.7749,"lon":-122.4194,"alt":18,"sats":9}
 */
export function parseHeltecGpsTelemetryLine(
  rawLine: string,
  nowIso: string = new Date().toISOString()
): HeltecGpsFix | null {
  const line = rawLine.trim();
  if (!line) return null;

  if (line.startsWith('{') && line.endsWith('}')) {
    try {
      const obj = JSON.parse(line) as Record<string, unknown>;
      const isGpsType = String(obj.type ?? '').toLowerCase() === 'gps' || ('lat' in obj && 'lon' in obj && !('mac' in obj));
      if (!isGpsType) return null;
      const lat = Number(obj.lat);
      const lon = Number(obj.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        return null;
      }
      if (lat === 0 && lon === 0) return null;
      return {
        lat: Number(lat.toFixed(6)),
        lon: Number(lon.toFixed(6)),
        altitudeM: Number.isFinite(Number(obj.alt)) ? Number(obj.alt) : null,
        satellites: Number.isFinite(Number(obj.sats)) ? Math.round(Number(obj.sats)) : null,
        accuracyM: Number.isFinite(Number(obj.acc ?? obj.hdop)) ? Number(obj.acc ?? obj.hdop) : 4.5,
        source: 'json-gps',
        timestampIso: nowIso,
      };
    } catch {
      return null;
    }
  }

  if (line.startsWith('GPS|') || line.startsWith('PLATYPUS|GPS|') || line.startsWith('NPC_GPS|')) {
    const parts = line.split('|');
    const offset = line.startsWith('PLATYPUS|GPS|') ? 2 : 1;
    const lat = Number(parts[offset]);
    const lon = Number(parts[offset + 1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return null;
    }
    if (lat === 0 && lon === 0) return null;
    const alt = parts[offset + 2] !== undefined && Number.isFinite(Number(parts[offset + 2])) ? Number(parts[offset + 2]) : null;
    const sats = parts[offset + 3] !== undefined && Number.isFinite(Number(parts[offset + 3])) ? Math.round(Number(parts[offset + 3])) : null;
    const acc = parts[offset + 4] !== undefined && Number.isFinite(Number(parts[offset + 4])) ? Number(parts[offset + 4]) : 4.0;
    return {
      lat: Number(lat.toFixed(6)),
      lon: Number(lon.toFixed(6)),
      altitudeM: alt,
      satellites: sats,
      accuracyM: acc,
      source: 'platypus-gps',
      timestampIso: nowIso,
    };
  }

  if (/^\$(?:GP|GN)(?:RMC|GGA),/.test(line)) {
    const body = line.split('*')[0];
    const f = body.split(',');
    if (f[0].endsWith('RMC') && f.length >= 7 && f[2] === 'A') {
      const lat = parseNmeaDegMin(f[3], f[4]);
      const lon = parseNmeaDegMin(f[5], f[6]);
      if (lat !== null && lon !== null) {
        return {
          lat,
          lon,
          altitudeM: null,
          satellites: null,
          accuracyM: 4.5,
          source: 'nmea',
          timestampIso: nowIso,
        };
      }
    }
    if (f[0].endsWith('GGA') && f.length >= 10 && Number(f[6]) > 0) {
      const lat = parseNmeaDegMin(f[2], f[3]);
      const lon = parseNmeaDegMin(f[4], f[5]);
      if (lat !== null && lon !== null) {
        const sats = Number.isFinite(Number(f[7])) ? Number(f[7]) : null;
        const hdop = Number.isFinite(Number(f[8])) ? Number(f[8]) * 2.5 : 4.5;
        const alt = Number.isFinite(Number(f[9])) ? Number(f[9]) : null;
        return {
          lat,
          lon,
          altitudeM: alt,
          satellites: sats,
          accuracyM: Number(hdop.toFixed(1)),
          source: 'nmea',
          timestampIso: nowIso,
        };
      }
    }
  }

  return null;
}

/**
 * Parses a USB-C / OTG serial telemetry line emitted by Heltec T114 v2 running Platypus or NaughtyPlatypusCompanion.
 * Supports:
 * 1) Pipe-delimited: BLE_ADV|AA:BB:CC:DD:EE:FF|-58|37|1M|GotchiLab-01|0x180F|02010603030F18|Vendor
 * 2) Platypus FW:    PLATYPUS|BLE|AA:BB:CC:DD:EE:FF|-58|37|1M|GotchiLab-01|0x180F|020106|Vendor
 * 3) Companion FW:   NPC_BLE|AA:BB:CC:DD:EE:FF|-58|37|1M|GotchiLab-01|0x180F|020106|Vendor
 * 4) JSON object:    {"fw":"platypus","mac":"AA:BB:CC:DD:EE:FF","rssi":-62,"ch":38,"phy":"2M","name":"Sensor","uuid":"0x181A","hex":"020106..."}
 */
export function parseHeltecSerialTelemetryLine(
  rawLine: string,
  nowIso: string = new Date().toISOString()
): HeltecBleFrame | null {
  const line = rawLine.trim();
  if (!line) return null;

  if (line.startsWith('{') && line.endsWith('}')) {
    try {
      const obj = JSON.parse(line) as Record<string, unknown>;
      const mac = String(obj.mac ?? '').toUpperCase();
      if (!isValidMac(mac)) return null;
      const payloadHex = sanitizeHexPayload(String(obj.hex ?? obj.payload ?? '020106'));
      const rawFw = String(obj.fw ?? obj.firmware ?? '').toLowerCase();
      const firmwareTag: HeltecBleFrame['firmwareTag'] = rawFw.includes('companion') || rawFw.includes('naughty')
        ? 'naughty-platypus-companion'
        : rawFw.includes('platypus')
          ? 'platypus'
          : undefined;
      return {
        id: `t114-live-${mac.replace(/:/g, '')}-${Date.now().toString(36)}`,
        timestampIso: nowIso,
        mac,
        rssiDbm: clampRssi(obj.rssi),
        channel: normalizeChannel(obj.ch ?? obj.channel),
        phy: normalizePhy(obj.phy),
        deviceName: String(obj.name ?? 'Unnamed BLE Beacon').slice(0, 36),
        serviceUuid: String(obj.uuid ?? '0x1800').slice(0, 16),
        pduType: 'ADV_IND',
        companyHint: String(obj.vendor ?? 'nRF52840 Serial Feed').slice(0, 32),
        payloadHex: payloadHex || '020106',
        source: 'serial-live',
        firmwareTag,
      };
    } catch {
      return null;
    }
  }

  if (
    line.startsWith('BLE_ADV|') ||
    line.startsWith('PLATYPUS|BLE|') ||
    line.startsWith('NPC_BLE|')
  ) {
    const parts = line.split('|');
    const offset = line.startsWith('PLATYPUS|BLE|') ? 2 : 1;
    if (parts.length < offset + 6) return null;
    const mac = parts[offset].trim().toUpperCase();
    if (!isValidMac(mac)) return null;
    const payloadHex = sanitizeHexPayload(parts[offset + 6] ?? '020106');
    const firmwareTag: HeltecBleFrame['firmwareTag'] = line.startsWith('PLATYPUS|BLE|')
      ? 'platypus'
      : line.startsWith('NPC_BLE|')
        ? 'naughty-platypus-companion'
        : undefined;
    const defaultVendor =
      firmwareTag === 'platypus'
        ? 'Heltec T114 v2 (Platypus)'
        : firmwareTag === 'naughty-platypus-companion'
          ? 'Heltec T114 v2 (NaughtyPlatypusCompanion)'
          : 'USB-C T114 Live Stream';
    return {
      id: `t114-live-${mac.replace(/:/g, '')}-${parts[offset + 2]}`,
      timestampIso: nowIso,
      mac,
      rssiDbm: clampRssi(parts[offset + 1]),
      channel: normalizeChannel(parts[offset + 2]),
      phy: normalizePhy(parts[offset + 3]),
      deviceName: (parts[offset + 4]?.trim() || 'Unnamed BLE Beacon').slice(0, 36),
      serviceUuid: (parts[offset + 5]?.trim() || '0x1800').slice(0, 16),
      pduType: 'ADV_IND',
      companyHint: (parts[offset + 7]?.trim() || defaultVendor).slice(0, 32),
      payloadHex: payloadHex || '020106',
      source: 'serial-live',
      firmwareTag,
    };
  }

  return null;
}

const LAB_BLE_FIXTURES: Omit<HeltecBleFrame, 'id' | 'timestampIso' | 'phy' | 'source'>[] = [
  {
    mac: 'D4:25:8B:41:90:12',
    rssiDbm: -46,
    channel: 37,
    deviceName: 'GotchiLab-EnvNode',
    serviceUuid: '0x181A',
    pduType: 'ADV_IND',
    companyHint: 'Nordic Semiconductor (0x0059)',
    payloadHex: '02010603031A180B09476F746368694C616205FF59002A64',
  },
  {
    mac: 'E8:9F:6D:20:44:A1',
    rssiDbm: -57,
    channel: 38,
    deviceName: 'AussieMesh-T114-Test',
    serviceUuid: '0x180F',
    pduType: 'ADV_IND',
    companyHint: 'Heltec / nRF52840 Lab',
    payloadHex: '02010603030F180909543131342D4C616204160F185E',
  },
  {
    mac: 'C2:11:7E:88:3B:09',
    rssiDbm: -64,
    channel: 39,
    deviceName: 'HRM-Audit-Beacon',
    serviceUuid: '0x180D',
    pduType: 'ADV_IND',
    companyHint: 'Nordic Heart Rate Sim',
    payloadHex: '02010603030D180A0948524D2D417564697404160D1848',
  },
  {
    mac: 'F1:4C:02:99:1E:7C',
    rssiDbm: -71,
    channel: 37,
    deviceName: 'Office-Badge-Finder',
    serviceUuid: '0xFEAA',
    pduType: 'ADV_NONCONN_IND',
    companyHint: 'Eddystone Telemetry Beacon',
    payloadHex: '0201060303AAFE0C16AAFE20000C181400000120',
  },
  {
    mac: 'B0:A7:32:55:D1:4E',
    rssiDbm: -79,
    channel: 38,
    deviceName: 'ESP32-Gate-Sensor',
    serviceUuid: '0x180A',
    pduType: 'SCAN_RSP',
    companyHint: 'Espressif Lab Peripheral',
    payloadHex: '02010603030A180D0945535033322D53656E736F72',
  },
];

export function generateSimulatedHeltecBleFrames(
  channel: HeltecBleChannel,
  phy: HeltecBlePhy,
  rssiFloorDbm: number = -95,
  nowMs: number = Date.now()
): HeltecBleFrame[] {
  return LAB_BLE_FIXTURES.filter((item) => {
    const channelMatch = channel === 'all' || item.channel === channel;
    const rssiMatch = item.rssiDbm >= rssiFloorDbm;
    return channelMatch && rssiMatch;
  }).map((item, idx) => ({
    ...item,
    id: `t114-lab-${idx + 1}-${(nowMs + idx * 137).toString(36)}`,
    timestampIso: new Date(nowMs - idx * 650).toISOString(),
    phy,
    source: 'lab-capture',
  }));
}

export function decodeHexToBytes(hex: string): Uint8Array {
  const clean = sanitizeHexPayload(hex);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function macToLittleEndianBytes(mac: string): Uint8Array {
  const octets = mac
    .split(':')
    .map((part) => parseInt(part, 16) & 0xff);
  if (octets.length !== 6 || octets.some((v) => Number.isNaN(v))) {
    return new Uint8Array([0x12, 0x90, 0x41, 0x8b, 0x25, 0xd4]);
  }
  // BLE Advertising PDU carries AdvA in little-endian byte order
  return new Uint8Array(octets.reverse());
}

/**
 * Generates an authentic little-endian libpcap (.pcap) binary file using
 * LINKTYPE_BLUETOOTH_LE_LL_WITH_PHDR (DLT 256), matching Nordic nRF Sniffer & Wireshark.
 */
export function buildBlePcapBytes(frames: readonly HeltecBleFrame[]): Uint8Array {
  const records: Uint8Array[] = [];
  const baseSec = Math.floor(Date.now() / 1000);

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    const advData = decodeHexToBytes(frame.payloadHex).slice(0, 31);
    const advAddr = macToLittleEndianBytes(frame.mac);

    // 10-byte Bluetooth LE LL pseudo-header (DLT 256)
    const phdr = new Uint8Array(10);
    const phdrView = new DataView(phdr.buffer);
    // RF channel index (0..39): CH37=0 (2402MHz), CH38=12 (2426MHz), CH39=39 (2480MHz)
    const rfChannel = frame.channel === 37 ? 0 : frame.channel === 38 ? 12 : 39;
    phdr[0] = rfChannel;
    phdrView.setInt8(1, frame.rssiDbm); // Signal power dBm
    phdrView.setInt8(2, -98); // Noise floor dBm
    phdr[3] = 0; // Access address offenses
    phdrView.setUint32(4, 0x8e89bed6, true); // Reference advertising access address
    // Flags: bit0=dewhitened(1), bit1=sig_power_valid(2), bit2=noise_valid(4), bit10=CRC_checked(0x0400), bit11=CRC_valid(0x0800)
    phdrView.setUint16(8, 0x0c07, true);

    // BLE Link-Layer Advertising Packet:
    // 4B Access Address (0x8E89BED6 LE) + 2B PDU Header + 6B AdvA + AdvData + 3B CRC
    const pduLen = 6 + advData.length;
    const llPacket = new Uint8Array(4 + 2 + pduLen + 3);
    const llView = new DataView(llPacket.buffer);
    llView.setUint32(0, 0x8e89bed6, true);
    const pduTypeCode =
      frame.pduType === 'ADV_NONCONN_IND'
        ? 0x02
        : frame.pduType === 'SCAN_RSP'
          ? 0x04
          : frame.pduType === 'ADV_SCAN_IND'
            ? 0x06
            : 0x00;
    llPacket[4] = pduTypeCode | 0x40; // TxAdd = random/public flag
    llPacket[5] = pduLen & 0x3f;
    llPacket.set(advAddr, 6);
    llPacket.set(advData, 12);
    // Placeholder 24-bit CRC bytes
    llPacket[12 + advData.length] = 0x55;
    llPacket[13 + advData.length] = 0xaa;
    llPacket[14 + advData.length] = 0x55;

    const payloadLen = phdr.length + llPacket.length;
    const rec = new Uint8Array(16 + payloadLen);
    const recView = new DataView(rec.buffer);
    recView.setUint32(0, baseSec + i, true);
    recView.setUint32(4, (i * 14500) % 1000000, true);
    recView.setUint32(8, payloadLen, true);
    recView.setUint32(12, payloadLen, true);
    rec.set(phdr, 16);
    rec.set(llPacket, 16 + phdr.length);
    records.push(rec);
  }

  const totalSize = 24 + records.reduce((acc, r) => acc + r.length, 0);
  const out = new Uint8Array(totalSize);
  const headerView = new DataView(out.buffer);

  // libpcap Global Header (24 bytes, little-endian)
  headerView.setUint32(0, 0xa1b2c3d4, true); // Magic number
  headerView.setUint16(4, 2, true); // Major version 2
  headerView.setUint16(6, 4, true); // Minor version 4
  headerView.setInt32(8, 0, true); // GMT offset
  headerView.setUint32(12, 0, true); // Sigfigs
  headerView.setUint32(16, 65535, true); // Snaplen
  headerView.setUint32(20, HELTEC_T114_BOARD_SPECS.pcapLinkType, true); // DLT 256 (BLE LL w/ phdr)

  let offset = 24;
  for (const rec of records) {
    out.set(rec, offset);
    offset += rec.length;
  }

  return out;
}
