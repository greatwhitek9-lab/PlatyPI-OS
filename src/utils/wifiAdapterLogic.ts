import type { CaptureRecord } from '../data/seedData.ts';

export type AdapterCaptureMode = 'promiscuous' | 'monitor';
export type HostOsTarget = 'windows' | 'linux';

export interface DriverDownloadLink {
  label: string;
  os: 'Windows' | 'Linux / Kali / Parrot' | 'Cross-OS';
  url: string;
  packageOrCommand: string;
  notes: string;
}

export interface DriverCatalogEntry {
  id: string;
  chipset: string;
  commonAdapters: string[];
  usbIds: string[];
  keywords: string[];
  links: DriverDownloadLink[];
}

export interface MissingDriverFinding {
  catalogId: string;
  detectedHardware: string;
  chipset: string;
  status: 'missing-driver' | 'missing-npcap' | 'installed';
  reason: string;
  links: DriverDownloadLink[];
}

export interface WifiAdapterProfile {
  id: string;
  brand: 'Panda Wireless' | 'Alfa Network' | 'TP-Link';
  model: string;
  chipset: string;
  usbVendorIdHex: string;
  usbProductIdHex: string;
  bands: string;
  supportsPromiscuous: boolean;
  supportsMonitorWindowsNpcap: 'Native' | 'Limited (Use WSL2/Linux)' | 'Hardware Revision Dependent';
  supportsMonitorLinux: boolean;
  windowsDriver: {
    packageName: string;
    notes: string;
    officialSource: string;
  };
  linuxDriver: {
    kernelModule: string;
    notes: string;
  };
  driverLinks: DriverDownloadLink[];
  recommendedChannels: number[];
}

export interface AdapterSessionConfig {
  internalHostNicLabel: string;
  boundAdapterId: string | null;
  mode: AdapterCaptureMode;
  channel: number;
  hostOs: HostOsTarget;
  receiveOnlyLocked: boolean;
}

export interface AdapterValidationResult {
  ready: boolean;
  reason?: string;
  adapter?: WifiAdapterProfile;
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const WIFI_DRIVER_CATALOG: DriverCatalogEntry[] = [
  {
    id: 'rtl8812bu-8822bu',
    chipset: 'Realtek RTL8812BU / RTL8822BU',
    commonAdapters: ['Edimax EW-7822ULC', 'BrosTrend AC1200', 'Cudy WU1300S', 'TP-Link Archer T3U'],
    usbIds: ['0bda:b812', '0bda:b82c', '7392:b822', '2357:012d'],
    keywords: ['8812bu', '8822bu', '88x2bu', 'rtw88_8822bu', '0bda:b812', 'ew-7822ulc', 't3u'],
    links: [
      {
        label: 'BrosTrend / Realtek RTL88x2BU Windows 10/11 Driver',
        os: 'Windows',
        url: 'https://github.com/morrownr/88x2bu-20210702',
        packageOrCommand: 'Use vendor Windows 10/11 AC1200 driver package + Npcap',
        notes: 'Enables standard AC1200 Wi-Fi & Npcap promiscuous captures on Windows.',
      },
      {
        label: 'Linux / Kali / Parrot 88x2bu DKMS Driver (morrownr)',
        os: 'Linux / Kali / Parrot',
        url: 'https://github.com/morrownr/88x2bu-20210702',
        packageOrCommand: 'sudo apt update && sudo apt install -y realtek-rtl88xxau-dkms || git clone https://github.com/morrownr/88x2bu-20210702',
        notes: 'Supports kernel < 6.2 or enables full monitor mode flags on Kali/Parrot/Ubuntu.',
      },
      {
        label: 'Npcap Windows Packet Capture Driver',
        os: 'Windows',
        url: 'https://npcap.com/#download',
        packageOrCommand: 'Install Npcap with WinPcap API-compatible & 802.11 raw options',
        notes: 'Required by Wireshark/tshark on Windows to capture packets from USB adapters.',
      },
    ],
  },
  {
    id: 'ar9271-ath9k',
    chipset: 'Qualcomm Atheros AR9271',
    commonAdapters: ['Alfa AWUS036NHA', 'TP-Link TL-WN722N v1', 'Atheros AR9271 USB'],
    usbIds: ['0cf3:9271', '0cf3:7015'],
    keywords: ['ar9271', 'ath9k', 'ath9k_htc', 'awus036nha', 'wn722n v1', '0cf3:9271'],
    links: [
      {
        label: 'Alfa AWUS036NHA Windows Driver Repository (files.alfa.com.tw)',
        os: 'Windows',
        url: 'https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS036NHA',
        packageOrCommand: 'Download AR9271 Windows NDIS driver package (docs.alfa.com.tw/Product/AWUS036NHA/)',
        notes: 'Official Alfa Windows driver files and documentation.',
      },
      {
        label: 'Linux firmware-atheros (ath9k_htc)',
        os: 'Linux / Kali / Parrot',
        url: 'https://git.kernel.org/pub/scm/linux/kernel/git/firmware/linux-firmware.git/tree/ath9k_htc',
        packageOrCommand: 'sudo apt update && sudo apt install -y firmware-atheros',
        notes: 'Fixes missing htc_9271.fw firmware error on Kali, Parrot, Debian, and Raspberry Pi.',
      },
      {
        label: 'Npcap Windows Packet Capture Driver',
        os: 'Windows',
        url: 'https://npcap.com/#download',
        packageOrCommand: 'Run official Npcap installer',
        notes: 'Required for Wireshark/tshark packet capture on Windows.',
      },
    ],
  },
  {
    id: 'mt7612u',
    chipset: 'MediaTek MT7612U',
    commonAdapters: ['Alfa AWUS036ACM', 'Panda PAU0D', 'Netgear A6210'],
    usbIds: ['0e8d:7612', '0e8d:7632', '0846:9053'],
    keywords: ['mt7612u', 'mt76x2u', 'awus036acm', 'pau0d', '0e8d:7612', 'mediatek'],
    links: [
      {
        label: 'Alfa Official Windows Driver Repository (AWUS036ACM)',
        os: 'Windows',
        url: 'https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS036ACM',
        packageOrCommand: 'Download AWUS036ACM Windows 10/11 driver ZIP (docs.alfa.com.tw/Product/AWUS036ACM/)',
        notes: 'Official Alfa Windows USB driver download.',
      },
      {
        label: 'Linux Kernel mt76x2u / linux-firmware',
        os: 'Linux / Kali / Parrot',
        url: 'https://wireless.wiki.kernel.org/en/users/Drivers/mt76',
        packageOrCommand: 'sudo apt update && sudo apt install -y firmware-misc-nonfree',
        notes: 'Built into mainline Linux kernels; install firmware-misc-nonfree if mt7662u_rom_patch.bin is missing.',
      },
      {
        label: 'USB-WiFi Linux Adapter Compatibility Matrix',
        os: 'Cross-OS',
        url: 'https://github.com/morrownr/USB-WiFi',
        packageOrCommand: 'Check Plug-and-Play in-kernel MT7612U setup notes',
        notes: 'Community-verified Linux monitor mode reference.',
      },
    ],
  },
  {
    id: 'rtl8812au-8821au',
    chipset: 'Realtek RTL8812AU / RTL8821AU',
    commonAdapters: ['Alfa AWUS036ACH', 'Alfa AWUS036AC', 'TP-Link Archer T4U v1'],
    usbIds: ['0bda:8812', '0bda:881a', '0bda:0811', '2357:0101'],
    keywords: ['8812au', '88xxau', '8821au', 'awus036ach', 'awus036ac', '0bda:8812'],
    links: [
      {
        label: 'Alfa AWUS036ACH Official Windows Driver Repository',
        os: 'Windows',
        url: 'https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS036ACH/Windows',
        packageOrCommand: 'Download AWUS036ACH Windows 10/11 Driver ZIP (docs.alfa.com.tw/Product/AWUS036ACH/)',
        notes: 'Official Alfa Windows NDIS driver repository for RTL8812AU.',
      },
      {
        label: 'RTL8812AU DKMS Driver (morrownr/8812au-20210629)',
        os: 'Linux / Kali / Parrot',
        url: 'https://github.com/morrownr/8812au-20210629',
        packageOrCommand: 'sudo apt update && sudo apt install -y realtek-rtl88xxau-dkms',
        notes: 'Use apt package on Kali/Parrot or morrownr DKMS on Debian/Ubuntu/Pi.',
      },
    ],
  },
  {
    id: 'rtl8814au',
    chipset: 'Realtek RTL8814AU (AC1900)',
    commonAdapters: ['Alfa AWUS1900', 'TP-Link Archer T9UH'],
    usbIds: ['0bda:8813', '2357:0106'],
    keywords: ['8814au', 'awus1900', 't9uh', '0bda:8813'],
    links: [
      {
        label: 'Alfa AWUS1900 Windows Driver Repository',
        os: 'Windows',
        url: 'https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS1900',
        packageOrCommand: 'Download AWUS1900 Windows Driver ZIP (docs.alfa.com.tw/Product/AWUS1900/)',
        notes: 'Official Alfa Windows driver repository for 4-antenna RTL8814AU adapters.',
      },
      {
        label: 'Linux / Kali RTL8814AU DKMS Driver (morrownr/8814au)',
        os: 'Linux / Kali / Parrot',
        url: 'https://github.com/morrownr/8814au',
        packageOrCommand: 'sudo apt update && sudo apt install -y realtek-rtl8814au-dkms',
        notes: 'Required on Linux because RTL8814AU uses an out-of-tree DKMS driver.',
      },
    ],
  },
  {
    id: 'mt7921au',
    chipset: 'MediaTek MT7921AU / MT7921U (Wi-Fi 6 / 6E)',
    commonAdapters: ['Panda PAU0F AXE3000', 'Alfa AWUS036AXML', 'Netgear A8000', 'MSI AXE5400 USB'],
    usbIds: ['0e8d:7961', '0e8d:7922', '0e8d:0616', '0846:9060'],
    keywords: ['mt7921', 'mt7921au', 'mt7921u', 'pau0f', 'panda pau0f', 'axe3000', 'axe-3000', 'awus036axml', 'a8000', 'wi-fi 6e', '0e8d:7961'],
    links: [
      {
        label: 'Panda Wireless Official Windows Driver (PAU0F AXE3000)',
        os: 'Windows',
        url: 'https://www.pandawireless.com/download.html',
        packageOrCommand: 'Download PAU0F AXE3000 Windows 10/11 Setup ZIP',
        notes: 'Official Panda Wireless Windows 10/11 driver for PAU0F Wi-Fi 6E (AXE3000).',
      },
      {
        label: 'Alfa / MediaTek Wi-Fi 6E Windows Driver Repository',
        os: 'Windows',
        url: 'https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS036AXML',
        packageOrCommand: 'Download AWUS036AXML Windows 10/11 Wi-Fi + BT Driver ZIP',
        notes: 'Official Windows 10/11 USB 3.0 driver for MT7921AU adapters.',
      },
      {
        label: 'Linux Kernel mt7921u + linux-firmware',
        os: 'Linux / Kali / Parrot',
        url: 'https://git.kernel.org/pub/scm/linux/kernel/git/firmware/linux-firmware.git/tree/mediatek',
        packageOrCommand: 'sudo apt update && sudo apt install -y firmware-misc-nonfree',
        notes: 'Requires Linux kernel 5.18+ (5.19+ AP mode) and MT7961 firmware binaries.',
      },
    ],
  },
  {
    id: 'rtl8188eu',
    chipset: 'Realtek RTL8188EUS / RTL8188FTV',
    commonAdapters: ['TP-Link TL-WN722N v2 / v3', 'TP-Link TL-WN725N'],
    usbIds: ['2357:010c', '0bda:8179', '0bda:f179'],
    keywords: ['8188eu', 'r8188eu', '8188eus', '8188ftv', 'wn722n', 'tp-link', '2357:010c'],
    links: [
      {
        label: 'TP-Link TL-WN722N Official Windows Driver Center',
        os: 'Windows',
        url: 'https://www.tp-link.com/us/support/download/tl-wn722n/',
        packageOrCommand: 'Choose Hardware Version (V2 or V3) on TP-Link page',
        notes: 'Match exact hardware revision printed on the USB adapter label.',
      },
      {
        label: 'Linux RTL8188EUS Driver (lwfinger/rtl8188eu)',
        os: 'Linux / Kali / Parrot',
        url: 'https://github.com/lwfinger/rtl8188eu',
        packageOrCommand: 'sudo apt install -y linux-headers-$(uname -r) build-essential dkms',
        notes: 'Provides monitor mode support for v2/v3 RTL8188EUS revisions.',
      },
    ],
  },
  {
    id: 'rtl8821cu',
    chipset: 'Realtek RTL8821CU / RTL8811CU',
    commonAdapters: ['TP-Link Archer T2U Plus / Nano', 'BrosTrend AC650'],
    usbIds: ['0bda:c811', '0bda:1a2b', '2357:0120'],
    keywords: ['8821cu', '8811cu', 't2u', '0bda:c811', '0bda:1a2b'],
    links: [
      {
        label: 'TP-Link Official Support & Driver Downloads',
        os: 'Windows',
        url: 'https://www.tp-link.com/us/support/download/',
        packageOrCommand: 'Search Archer T2U Plus / Nano for Windows driver',
        notes: 'Note: 0bda:1a2b on Linux needs usb-modeswitch to exit CD-ROM installer mode.',
      },
      {
        label: 'Linux RTL8821CU DKMS Driver (morrownr/8821cu-20210916)',
        os: 'Linux / Kali / Parrot',
        url: 'https://github.com/morrownr/8821cu-20210916',
        packageOrCommand: 'sudo apt install -y usb-modeswitch linux-headers-$(uname -r)',
        notes: 'Switches adapter out of virtual driver-CD mode and installs rtw88/8821cu.',
      },
    ],
  },
  {
    id: 'ralink-rt5370-3070',
    chipset: 'Ralink RT3070 / RT5370 / RT5572',
    commonAdapters: ['Panda PAU05 / PAU06 / PAU09', 'Ralink USB Wi-Fi'],
    usbIds: ['148f:3070', '148f:5370', '148f:5572'],
    keywords: ['rt3070', 'rt5370', 'rt5572', 'rt2800usb', 'pau05', 'pau06', 'pau09', '148f:'],
    links: [
      {
        label: 'Panda Wireless Official Windows Driver Downloads',
        os: 'Windows',
        url: 'https://www.pandawireless.com/download.html',
        packageOrCommand: 'Select PAU05 / PAU06 / PAU09 Windows 10/11 package',
        notes: 'Official Panda Wireless drivers for Ralink/MediaTek USB models.',
      },
      {
        label: 'Linux Kernel rt2800usb + firmware-misc-nonfree',
        os: 'Linux / Kali / Parrot',
        url: 'https://wireless.wiki.kernel.org/en/users/Drivers/rt2800usb',
        packageOrCommand: 'sudo apt update && sudo apt install -y firmware-misc-nonfree',
        notes: 'In-kernel Linux driver; needs rt2870.bin firmware from firmware-misc-nonfree.',
      },
    ],
  },
  {
    id: 'npcap-windows',
    chipset: 'Npcap Packet Capture Driver (Windows)',
    commonAdapters: ['All Windows USB & Ethernet Adapters for Wireshark / tshark'],
    usbIds: [],
    keywords: ['npcap', 'winpcap', 'wpcap', 'wpcap.dll', 'wireshark', 'tshark', 'packet'],
    links: [
      {
        label: 'Npcap Official Installer Download (npcap.com)',
        os: 'Windows',
        url: 'https://npcap.com/#download',
        packageOrCommand: 'Download and run npcap-<version>.exe',
        notes: 'Required for Wireshark and tshark packet capture on Windows 10/11.',
      },
      {
        label: 'Wireshark Official Multi-OS Download',
        os: 'Cross-OS',
        url: 'https://www.wireshark.org/download.html',
        packageOrCommand: 'Install Wireshark (includes tshark CLI + Npcap prompt on Windows)',
        notes: 'Includes Wireshark GUI, tshark CLI, and dumpcap.',
      },
    ],
  },
];

export function resolveMissingWifiDrivers(
  query: string,
  preferredOs?: HostOsTarget
): DriverCatalogEntry[] {
  const cleaned = query.trim().toLowerCase();
  if (!cleaned) return [];

  const tokens = cleaned
    .replace(/0x/g, '')
    .split(/[\s,;|/]+/)
    .filter((t) => t.length >= 2);

  const scored = WIFI_DRIVER_CATALOG.map((entry) => {
    let score = 0;
    const haystack = [
      entry.id,
      entry.chipset,
      ...entry.commonAdapters,
      ...entry.usbIds,
      ...entry.keywords,
    ]
      .join(' ')
      .toLowerCase();

    for (const usbId of entry.usbIds) {
      if (cleaned.includes(usbId.toLowerCase())) {
        score += 12;
      }
    }
    for (const kw of entry.keywords) {
      if (cleaned.includes(kw.toLowerCase())) {
        score += 6;
      }
    }
    for (const tok of tokens) {
      if (haystack.includes(tok)) {
        score += 2;
      }
    }

    if (score > 0 && preferredOs) {
      const osTag = preferredOs === 'windows' ? 'Windows' : 'Linux / Kali / Parrot';
      if (entry.links.some((l) => l.os === osTag)) {
        score += 1;
      }
    }

    return { entry, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.entry);

  return scored;
}

export function diagnoseHostMissingDrivers(params: {
  platform: string;
  lsusbOutput?: string;
  lsmodOutput?: string;
  windowsAdaptersOutput?: string;
  npcapInstalled?: boolean;
}): MissingDriverFinding[] {
  const findings: MissingDriverFinding[] = [];
  const lsusb = (params.lsusbOutput ?? '').toLowerCase();
  const lsmod = (params.lsmodOutput ?? '').toLowerCase();
  const winOut = (params.windowsAdaptersOutput ?? '').toLowerCase();
  const isWin = params.platform === 'win32';

  if (isWin && params.npcapInstalled === false) {
    const npcapEntry = WIFI_DRIVER_CATALOG.find((e) => e.id === 'npcap-windows')!;
    findings.push({
      catalogId: npcapEntry.id,
      detectedHardware: 'Windows Packet Capture Layer',
      chipset: npcapEntry.chipset,
      status: 'missing-npcap',
      reason: 'Npcap kernel driver (wpcap.dll) was not detected in System32\\Npcap.',
      links: npcapEntry.links,
    });
  }

  for (const entry of WIFI_DRIVER_CATALOG) {
    if (entry.usbIds.length === 0) continue;
    const matchedUsbId = entry.usbIds.find((id) => lsusb.includes(id.toLowerCase()) || winOut.includes(id.replace(':', '&pid_').toLowerCase()));
    const matchedWinName =
      isWin && entry.commonAdapters.some((model) => winOut.includes(model.split(' ')[1]?.toLowerCase() ?? '__none__'));

    if (!matchedUsbId && !matchedWinName) continue;

    if (!isWin) {
      const hasModuleLoaded =
        (entry.id === 'rtl8812bu-8822bu' && /(rtw88_8822bu|88x2bu|rtl88x2bu)/.test(lsmod)) ||
        (entry.id === 'ar9271-ath9k' && /ath9k_htc/.test(lsmod)) ||
        (entry.id === 'mt7612u' && /mt76x2u/.test(lsmod)) ||
        (entry.id === 'rtl8812au-8821au' && /(88xxau|8812au|rtl8812au)/.test(lsmod)) ||
        (entry.id === 'rtl8814au' && /(8814au|rtl8814au)/.test(lsmod)) ||
        (entry.id === 'mt7921au' && /mt7921u/.test(lsmod)) ||
        (entry.id === 'rtl8188eu' && /(r8188eu|8188eu)/.test(lsmod)) ||
        (entry.id === 'rtl8821cu' && /(8821cu|rtw88_8821cu)/.test(lsmod)) ||
        (entry.id === 'ralink-rt5370-3070' && /rt2800usb/.test(lsmod));

      findings.push({
        catalogId: entry.id,
        detectedHardware: matchedUsbId ? `USB Device ${matchedUsbId}` : entry.commonAdapters[0],
        chipset: entry.chipset,
        status: hasModuleLoaded ? 'installed' : 'missing-driver',
        reason: hasModuleLoaded
          ? `Detected ${entry.chipset} with active Linux kernel driver loaded.`
          : `Detected ${entry.chipset} via USB (${matchedUsbId}), but its Linux kernel module is not loaded. Use the official driver links below.`,
        links: entry.links,
      });
    } else {
      const hasWinProblem = /(error|degraded|unknown|driver not installed|code 28)/.test(winOut);
      findings.push({
        catalogId: entry.id,
        detectedHardware: matchedWinName ? entry.commonAdapters[0] : `USB ID ${matchedUsbId}`,
        chipset: entry.chipset,
        status: hasWinProblem ? 'missing-driver' : 'installed',
        reason: hasWinProblem
          ? `Windows PnP reports a missing or degraded driver for ${entry.chipset}.`
          : `Detected ${entry.chipset} on Windows. Official driver & Npcap links attached.`,
        links: entry.links,
      });
    }
  }

  return findings;
}

export const SUPPORTED_WIFI_ADAPTERS: WifiAdapterProfile[] = [
  {
    id: 'panda-pau0f',
    brand: 'Panda Wireless',
    model: 'Panda PAU0F (AXE3000 Tri-Band Wi-Fi 6E)',
    chipset: 'MediaTek MT7921AU',
    usbVendorIdHex: '0x0E8D',
    usbProductIdHex: '0x7961',
    bands: '2.4 GHz, 5 GHz & 6 GHz (802.11ax Wi-Fi 6E · AXE3000)',
    supportsPromiscuous: true,
    supportsMonitorWindowsNpcap: 'Limited (Use WSL2/Linux)',
    supportsMonitorLinux: true,
    windowsDriver: {
      packageName: 'Panda Wireless PAU0F AXE3000 Windows 10/11 Driver + Npcap',
      notes:
        'Install the official Panda Wireless PAU0F Windows 10/11 driver for Tri-Band Wi-Fi 6E (WPA3, up to 1.2 Gbps on 5/6 GHz) and Npcap for promiscuous captures. For raw 802.11 access natively on Windows, bind WinUSB via Zadig for Wifit3 (derv82/wifit3, Grade A MT7921AU support) — or pass through to WSL2/Linux via usbipd-win.',
      officialSource: 'pandawireless.com/download (PAU0F) + npcap.com',
    },
    linuxDriver: {
      kernelModule: 'mt7921u (in-kernel since Linux 5.18 · AP mode 5.19+)',
      notes: 'Native plug-and-play monitor mode across 2.4/5/6 GHz with linux-firmware / firmware-misc-nonfree installed. Kernel 6.6+ recommended for best stability.',
    },
    driverLinks: [...WIFI_DRIVER_CATALOG[5].links, ...WIFI_DRIVER_CATALOG[9].links],
    recommendedChannels: [1, 6, 11, 36, 44, 149],
  },
  {
    id: 'alfa-awus036nha',
    brand: 'Alfa Network',
    model: 'Alfa AWUS036NHA (2.4 GHz High-Gain)',
    chipset: 'Qualcomm Atheros AR9271',
    usbVendorIdHex: '0x0CF3',
    usbProductIdHex: '0x9271',
    bands: '2.4 GHz (802.11b/g/n)',
    supportsPromiscuous: true,
    supportsMonitorWindowsNpcap: 'Limited (Use WSL2/Linux)',
    supportsMonitorLinux: true,
    windowsDriver: {
      packageName: 'Atheros AR9271 Windows NDIS Driver + Npcap',
      notes:
        'Works reliably in promiscuous mode with Wireshark/Npcap on Windows. Plug-and-play native monitor mode when attached to Linux or WSL2.',
      officialSource: 'files.alfa.com.tw + docs.alfa.com.tw + npcap.com',
    },
    linuxDriver: {
      kernelModule: 'ath9k_htc (built into Linux kernel + firmware-atheros)',
      notes: 'Gold-standard plug-and-play passive monitor mode with zero out-of-tree compilation.',
    },
    driverLinks: WIFI_DRIVER_CATALOG[1].links,
    recommendedChannels: [1, 6, 11],
  },
  {
    id: 'alfa-awus036acm',
    brand: 'Alfa Network',
    model: 'Alfa AWUS036ACM / AWUS036ACH (Dual-Band)',
    chipset: 'MediaTek MT7612U (ACM) / Realtek RTL8812AU (ACH)',
    usbVendorIdHex: '0x0E8D',
    usbProductIdHex: '0x7612',
    bands: '2.4 GHz & 5 GHz (802.11ac)',
    supportsPromiscuous: true,
    supportsMonitorWindowsNpcap: 'Limited (Use WSL2/Linux)',
    supportsMonitorLinux: true,
    windowsDriver: {
      packageName: 'Alfa Official Windows 10/11 USB Driver + Npcap',
      notes:
        'AWUS036ACM (MT7612U) is recommended for dual-band passive monitor work because Linux includes the mt76x2u driver natively without DKMS builds.',
      officialSource: 'files.alfa.com.tw + docs.alfa.com.tw + npcap.com',
    },
    linuxDriver: {
      kernelModule: 'mt76x2u (in-kernel for ACM) / 88XXau DKMS (for ACH)',
      notes: 'Supports full 2.4 GHz & 5 GHz passive 802.11 frame inspection.',
    },
    driverLinks: [...WIFI_DRIVER_CATALOG[2].links, WIFI_DRIVER_CATALOG[3].links[1]],
    recommendedChannels: [1, 6, 11, 36, 40, 149],
  },
  {
    id: 'tplink-tl-wn722n',
    brand: 'TP-Link',
    model: 'TP-Link TL-WN722N (v1 AR9271 / v2-v3 RTL8188EUS)',
    chipset: 'Atheros AR9271 (v1) or Realtek RTL8188EUS (v2/v3)',
    usbVendorIdHex: '0x2357',
    usbProductIdHex: '0x010C',
    bands: '2.4 GHz (802.11b/g/n)',
    supportsPromiscuous: true,
    supportsMonitorWindowsNpcap: 'Hardware Revision Dependent',
    supportsMonitorLinux: true,
    windowsDriver: {
      packageName: 'TP-Link TL-WN722N Windows Driver (Match v1/v2/v3 Label) + Npcap',
      notes:
        'Check the sticker on the back of your dongle: v1 (AR9271) is native plug-and-play in Linux; v2/v3 (RTL8188EUS) supports Windows Npcap promiscuous captures and requires the r8188eu/8188eu driver on Linux for passive monitor mode.',
      officialSource: 'tp-link.com/support/download/tl-wn722n + npcap.com',
    },
    linuxDriver: {
      kernelModule: 'ath9k_htc (v1) or r8188eu / 8188eu DKMS (v2/v3)',
      notes: 'Always verify hardware revision with lsusb before selecting the kernel driver.',
    },
    driverLinks: [...WIFI_DRIVER_CATALOG[6].links, WIFI_DRIVER_CATALOG[1].links[1]],
    recommendedChannels: [1, 6, 11],
  },
];

export const WEBUSB_ADAPTER_FILTERS = [
  { vendorId: 0x0bda }, // Realtek (Alfa ACH, RTL8812BU)
  { vendorId: 0x0cf3 }, // Qualcomm Atheros (Alfa NHA, TP-Link v1)
  { vendorId: 0x0e8d }, // MediaTek (Panda PAU0F AXE3000, Alfa ACM/AXML)
  { vendorId: 0x148f }, // Ralink / MediaTek legacy
  { vendorId: 0x2357 }, // TP-Link (TL-WN722N v2/v3)
];

/**
 * Strictly validates that OS/internet traffic stays on the internal host NIC
 * and PlatyPi passive capture actions ONLY bind to a dedicated external USB adapter.
 */
export function validateAdapterCaptureConfig(
  config: AdapterSessionConfig
): AdapterValidationResult {
  if (!config.receiveOnlyLocked) {
    return {
      ready: false,
      reason: 'Receive-Only Passive Policy must remain enabled. Active transmission is disabled.',
    };
  }

  if (!config.boundAdapterId) {
    return {
      ready: false,
      reason:
        'No external USB Wi-Fi adapter bound. Internal host Wi-Fi is reserved exclusively for normal OS connectivity.',
    };
  }

  const adapter = SUPPORTED_WIFI_ADAPTERS.find((a) => a.id === config.boundAdapterId);
  if (!adapter) {
    return {
      ready: false,
      reason: 'Selected external USB Wi-Fi adapter profile was not found.',
    };
  }

  return { ready: true, adapter };
}

/**
 * Generates strictly passive, receive-only OS commands to isolate the host internal Wi-Fi NIC
 * and run Wireshark/tshark/tcpdump PCAP collection solely on the external USB Wi-Fi adapter.
 */
export function buildAdapterSetupCommands(
  adapter: WifiAdapterProfile,
  mode: AdapterCaptureMode,
  channel: number,
  hostOs: HostOsTarget
): {
  title: string;
  commands: string;
  isolationNote: string;
} {
  const safeChannel = Math.max(1, Math.min(165, Math.floor(channel)));
  const pcapName = `platypi_${adapter.id}_ch${safeChannel}_${mode}.pcap`;

  if (hostOs === 'windows') {
    const modeFlag = mode === 'monitor' ? '-I ' : '-p ';
    const commands = `# 1. Verify internal host Wi-Fi stays on normal internet while external USB adapter is separate:
Get-NetAdapter -Physical | Select-Object Name, InterfaceDescription, Status, MacAddress | Format-Table -AutoSize

# 2. List Npcap / Wireshark interfaces (identify your ${adapter.brand} USB adapter index — do NOT select built-in Wi-Fi):
tshark -D

# 3. Start receive-only ${mode} capture on ONLY the external USB adapter (replace <USB_IFACE_ID>):
#    Note: For raw 802.11 monitor mode on ${adapter.model}, attach the USB adapter to WSL2 via:
#    usbipd list  &&  usbipd attach --wsl --busid <BUSID>
tshark -i <USB_IFACE_ID> ${modeFlag}-a duration:60 -w "${pcapName}"`;

    return {
      title: `Windows PowerShell + Npcap (${adapter.model})`,
      commands,
      isolationNote:
        'Internal host Wi-Fi remains untouched for OS/browser connectivity; only <USB_IFACE_ID> captures passive frames.',
    };
  }

  const commands =
    mode === 'monitor'
      ? `# 1. Confirm USB adapter detected (${adapter.usbVendorIdHex}:${adapter.usbProductIdHex}) and leave internal wlan0 connected:
lsusb | grep -iE "${adapter.usbVendorIdHex.replace('0x', '')}|realtek|atheros|mediatek|tp-link"
iw dev

# 2. Switch ONLY external USB interface (e.g. wlan1) into passive receive-only monitor mode:
sudo ip link set wlan1 down
sudo iw wlan1 set monitor control
sudo ip link set wlan1 up
sudo iw dev wlan1 set channel ${safeChannel}

# 3. Collect standard .pcap file passively on channel ${safeChannel} (Ctrl+C to stop):
sudo tcpdump -i wlan1 -w "${pcapName}"`
      : `# 1. Confirm external USB interface (wlan1) is isolated from host internal Wi-Fi (wlan0):
ip -br link show

# 2. Collect standard .pcap in promiscuous mode on ONLY external USB interface wlan1:
sudo tcpdump -i wlan1 -w "${pcapName}"`;

  return {
    title: `Linux / WSL2 Passive Capture (${adapter.model})`,
    commands,
    isolationNote:
      'Host internal NIC (wlan0) stays connected to your normal Wi-Fi; only external USB interface wlan1 enters passive capture.',
  };
}

/**
 * Generates a genuine standard libpcap (.pcap) binary buffer (little-endian 0xA1B2C3D4)
 * containing an educational Ethernet/IPv4/UDP diagnostic frame so exported .pcap files
 * open cleanly in Wireshark.
 */
export function buildStandardPcapBytes(record: CaptureRecord): Uint8Array {
  const payloadText = `PlatyPi Passive Study Capture | ${record.filename} | ${record.protocol} | ${record.frequency} | ${record.summary}`;
  const payloadBytes = new TextEncoder().encode(payloadText);

  // Build minimal valid Ethernet + IPv4 + UDP header carrying the study payload
  const udpLen = 8 + payloadBytes.length;
  const ipTotalLen = 20 + udpLen;
  const frameLen = 14 + ipTotalLen;

  const globalHeaderLen = 24;
  const packetHeaderLen = 16;
  const totalBytes = globalHeaderLen + packetHeaderLen + frameLen;
  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  // Libpcap Global Header (little-endian)
  view.setUint32(0, 0xa1b2c3d4, true); // magic_number
  view.setUint16(4, 2, true); // version_major
  view.setUint16(6, 4, true); // version_minor
  view.setInt32(8, 0, true); // thiszone
  view.setUint32(12, 0, true); // sigfigs
  view.setUint32(16, 65535, true); // snaplen
  view.setUint32(20, 1, true); // network = LINKTYPE_ETHERNET (1)

  // Packet Header
  const nowSec = Math.floor(Date.now() / 1000);
  view.setUint32(24, nowSec, true);
  view.setUint32(28, 0, true);
  view.setUint32(32, frameLen, true);
  view.setUint32(36, frameLen, true);

  // Ethernet II Header (14 bytes at offset 40)
  const ethOff = 40;
  out.set([0x02, 0x67, 0x6f, 0x74, 0x63, 0x01], ethOff); // local admin dst MAC
  out.set([0x02, 0x67, 0x6f, 0x74, 0x63, 0x02], ethOff + 6); // local admin src MAC
  view.setUint16(ethOff + 12, 0x0800, false); // EtherType IPv4

  // IPv4 Header (20 bytes at offset 54)
  const ipOff = ethOff + 14;
  out[ipOff] = 0x45; // IPv4, IHL 5
  out[ipOff + 1] = 0x00;
  view.setUint16(ipOff + 2, ipTotalLen, false);
  view.setUint16(ipOff + 4, 0x1337, false);
  view.setUint16(ipOff + 6, 0x4000, false); // DF
  out[ipOff + 8] = 64; // TTL
  out[ipOff + 9] = 17; // UDP
  view.setUint16(ipOff + 10, 0, false); // header checksum placeholder
  out.set([192, 0, 2, 10], ipOff + 12); // RFC 5737 TEST-NET-1 src
  out.set([192, 0, 2, 20], ipOff + 16); // RFC 5737 TEST-NET-1 dst

  // UDP Header (8 bytes at offset 74)
  const udpOff = ipOff + 20;
  view.setUint16(udpOff, 55100, false); // src port
  view.setUint16(udpOff + 2, 55101, false); // dst port
  view.setUint16(udpOff + 4, udpLen, false);
  view.setUint16(udpOff + 6, 0, false);

  // Study Payload
  out.set(payloadBytes, udpOff + 8);
  return out;
}

/**
 * Inspects an imported .pcap / .pcapng / .cap file header safely in-browser
 * and creates a structured CaptureRecord for /captures/wifi.
 */
export function parseImportedPcapMetadata(
  filename: string,
  bytes: Uint8Array,
  adapterLabel: string
): CaptureRecord {
  let formatDetail = 'Raw .cap study trace';
  if (bytes.length >= 4) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magicLE = view.getUint32(0, true);
    const magicBE = view.getUint32(0, false);
    if (magicLE === 0xa1b2c3d4 || magicBE === 0xa1b2c3d4) {
      formatDetail = 'Valid standard libpcap (.pcap) header verified (0xA1B2C3D4)';
    } else if (magicLE === 0x0a0d0d0a) {
      formatDetail = 'Valid PCAP-NG (.pcapng) Section Header Block verified (0x0A0D0D0A)';
    }
  }

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  return {
    id: `cap-import-${Date.now()}`,
    filename,
    folder: '/captures/wifi',
    protocol: 'Wi-Fi',
    summary: `Imported passive capture (${filename}) via ${adapterLabel}.`,
    timestamp,
    sizeBytes: bytes.length,
    frequency: '2.4 / 5 GHz (External USB NIC)',
    sourceLabel: adapterLabel,
    framePreview: `${formatDetail} | File Size: ${bytes.length} bytes | Mode: Receive-Only Passive Import`,
    wiresharkFilter: 'wlan.fc.type == 0 || tls || dns',
    educationalNotes:
      'Captured externally on a dedicated USB Wi-Fi adapter while keeping the internal host Wi-Fi card isolated for normal network traffic.',
  };
}
