export type AdapterCategory =
  | 'wifi'
  | 'bluetooth'
  | 'sdr-rf'
  | 'serial-lora'
  | 'ethernet'
  | 'gps-nfc'
  | 'capture-layer';

export type TargetOsId = 'kali-debian' | 'pi-os' | 'arch-blackarch' | 'windows' | 'macos';

export interface DriverOsInstallSpec {
  os: TargetOsId;
  osLabel: string;
  packages: string[];
  kernelModules: string[];
  blacklistModules?: string[];
  installCommands: string[];
  verifyCommand: string;
  officialUrl: string;
  notes: string;
}

export interface ExternalAdapterDriver {
  id: string;
  category: AdapterCategory;
  categoryLabel: string;
  name: string;
  chipset: string;
  vendor: string;
  usbIds: string[];
  pciIds?: string[];
  commonAdapters: string[];
  keywords: string[];
  capabilities: string[];
  inKernelSince?: string;
  requiresFirmware?: boolean;
  windowsOnly?: boolean;
  osSpecs: Record<TargetOsId, DriverOsInstallSpec>;
}

export interface MatchedAdapterDiagnosis {
  driverId: string;
  driverName: string;
  category: AdapterCategory;
  chipset: string;
  matchedIdentifier: string;
  detectedLine: string;
  status: 'installed' | 'missing-driver' | 'needs-verify';
  loadedModules: string[];
  missingModules: string[];
  summary: string;
}

export interface HostHardwareProbeReport {
  probedAt: string;
  platform: string;
  arch: string;
  kernelRelease: string;
  isElevated: boolean;
  availableTools: {
    lsusb: boolean;
    lspci: boolean;
    lsmod: boolean;
    modinfo: boolean;
    aptGet: boolean;
    pacman: boolean;
    dkms: boolean;
    pnputil: boolean;
    winget: boolean;
  };
  detectedUsbLines: string[];
  detectedPciLines: string[];
  loadedModuleCount: number;
  diagnoses: MatchedAdapterDiagnosis[];
  note: string;
}

export interface DriverInstallResult {
  ok: boolean;
  driverId: string;
  driverName: string;
  targetOs: TargetOsId;
  action: 'already-installed' | 'installed' | 'script-ready' | 'error';
  message: string;
  checkedModules: Array<{ module: string; loaded: boolean; availableInKernel: boolean }>;
  checkedPackages: Array<{ pkg: string; installed: boolean }>;
  commandOutput: string;
  scriptFilename: string;
  scriptContent: string;
  officialUrl: string;
}

export const ADAPTER_CATEGORIES: Array<{ id: AdapterCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All Adapters' },
  { id: 'wifi', label: 'USB Wi-Fi' },
  { id: 'bluetooth', label: 'Bluetooth / BLE' },
  { id: 'sdr-rf', label: 'SDR & RF' },
  { id: 'serial-lora', label: 'Serial / LoRa / JTAG' },
  { id: 'ethernet', label: 'USB Ethernet' },
  { id: 'gps-nfc', label: 'GPS & NFC/RFID' },
  { id: 'capture-layer', label: 'Packet Capture' },
];

export const TARGET_OS_OPTIONS: Array<{ id: TargetOsId; label: string; shortLabel: string }> = [
  { id: 'kali-debian', label: 'Kali / Parrot / Debian', shortLabel: 'Kali / Debian' },
  { id: 'pi-os', label: 'Raspberry Pi OS (Pi 4 / Pi 5 / Bookworm)', shortLabel: 'Pi OS' },
  { id: 'arch-blackarch', label: 'Arch / BlackArch Linux', shortLabel: 'Arch Linux' },
  { id: 'windows', label: 'Windows 10 / 11', shortLabel: 'Windows' },
  { id: 'macos', label: 'macOS (Apple Silicon / Intel)', shortLabel: 'macOS' },
];

export const SAFE_PKG_NAME_REGEX = /^[a-z0-9][a-z0-9+._-]{0,63}$/i;
export const SAFE_MODULE_NAME_REGEX = /^[a-z0-9_-]{2,48}$/i;
export const USB_VID_PID_REGEX = /^[0-9a-f]{4}:[0-9a-f]{4}$/i;

export function isValidSafeHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildPiOsSpec(
  driverId: string,
  kaliSpec: DriverOsInstallSpec,
  overrides?: Partial<DriverOsInstallSpec>
): DriverOsInstallSpec {
  const isDkms =
    kaliSpec.packages.includes('dkms') ||
    kaliSpec.packages.some((p) => p.includes('dkms'));

  let packages: string[];
  if (overrides?.packages) {
    packages = overrides.packages;
  } else if (isDkms) {
    const basePkgs = kaliSpec.packages.filter(
      (p) => !p.includes('88xxau') && !p.includes('kernel-headers')
    );
    packages = ['raspberrypi-kernel-headers', 'dkms', 'bc', ...basePkgs.filter((p) => p !== 'dkms' && p !== 'bc')];
  } else {
    packages = kaliSpec.packages;
  }

  const kernelModules = overrides?.kernelModules ?? kaliSpec.kernelModules;
  const installCommands =
    overrides?.installCommands ??
    [
      'sudo apt-get update',
      ...(packages.length > 0 ? [`sudo apt-get install -y ${packages.join(' ')}`] : []),
      ...kernelModules.map((m) => `sudo modprobe ${m}`),
    ];

  return {
    os: 'pi-os',
    osLabel: 'Raspberry Pi OS',
    packages,
    kernelModules,
    blacklistModules: overrides?.blacklistModules ?? kaliSpec.blacklistModules,
    installCommands,
    verifyCommand: overrides?.verifyCommand ?? kaliSpec.verifyCommand,
    officialUrl: overrides?.officialUrl ?? kaliSpec.officialUrl,
    notes:
      overrides?.notes ??
      (isDkms
        ? 'Raspberry Pi OS (Pi 4 / Pi 5): compiles driver module against raspberrypi-kernel-headers via DKMS.'
        : `Raspberry Pi OS: module ${kernelModules.join(', ') || 'native'} and standard apt packages.`),
  };
}

const RAW_EXTERNAL_ADAPTER_DRIVERS: Array<
  Omit<ExternalAdapterDriver, 'osSpecs'> & {
    osSpecs: {
      'kali-debian': DriverOsInstallSpec;
      'arch-blackarch': DriverOsInstallSpec;
      windows: DriverOsInstallSpec;
      macos: DriverOsInstallSpec;
      'pi-os'?: DriverOsInstallSpec;
    };
  }
> = [
  {
    id: 'rtl8812au-8821au',
    category: 'wifi',
    categoryLabel: 'USB Wi-Fi',
    name: 'Realtek RTL8812AU / RTL8821AU AC1200',
    chipset: 'Realtek RTL8812AU / RTL8821AU',
    vendor: 'Realtek / Alfa Network',
    usbIds: ['0bda:8812', '0bda:881a', '0bda:0811', '2357:0101', '2357:010d'],
    commonAdapters: ['Alfa AWUS036ACH', 'Alfa AWUS036AC', 'TP-Link Archer T4U v1', 'Edimax EW-7822UAC'],
    keywords: ['8812au', '88xxau', '8821au', 'awus036ach', 'awus036ac', 'alfa', 'monitor', 'injection'],
    capabilities: ['2.4 & 5 GHz', 'Monitor Mode', 'Packet Injection', 'DKMS Out-of-Tree'],
    requiresFirmware: false,
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['realtek-rtl88xxau-dkms', 'dkms', 'bc'],
        kernelModules: ['88XXau', 'rtl8812au'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y realtek-rtl88xxau-dkms dkms bc',
          'sudo modprobe 88XXau',
        ],
        verifyCommand: 'lsmod | grep -i 88xxau && iw dev',
        officialUrl: 'https://github.com/aircrack-ng/rtl8812au',
        notes: 'Kali and Parrot ship realtek-rtl88xxau-dkms directly in apt repositories.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['dkms', 'linux-headers', 'bc'],
        kernelModules: ['88XXau'],
        installCommands: [
          'sudo pacman -Sy --needed dkms linux-headers bc git',
          'yay -S rtl88xxau-aircrack-dkms-git',
          'sudo modprobe 88XXau',
        ],
        verifyCommand: 'dkms status && iw dev',
        officialUrl: 'https://github.com/aircrack-ng/rtl8812au',
        notes: 'Requires matching linux-headers package for DKMS module compilation.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Npcap'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS036ACH/Windows"',
          'if (Test-Path ".\\RTL8812AU") { pnputil /add-driver ".\\RTL8812AU\\*.inf" /subdirs /install } else { Write-Host "Download & extract the AWUS036ACH Windows driver ZIP into .\\RTL8812AU then run pnputil /add-driver .\\RTL8812AU\\*.inf /subdirs /install" -ForegroundColor Yellow }',
          'Get-NetAdapter -Physical | Format-Table Name, InterfaceDescription, Status',
        ],
        verifyCommand: 'Get-PnpDevice -Class Net | Where-Object { $_.FriendlyName -match "Realtek|8812|ALFA" }',
        officialUrl: 'https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS036ACH/Windows',
        notes: 'Download official Windows driver from files.alfa.com.tw (or docs.alfa.com.tw/Product/AWUS036ACH/) + Npcap. Attach via usbipd-win to WSL2 for native 802.11 monitor mode.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: [
          'system_profiler SPUSBDataType | grep -A 8 -i "Realtek\\|0x0bda"',
        ],
        verifyCommand: 'networksetup -listallhardwareports',
        officialUrl: 'https://docs.alfa.com.tw/Product/AWUS036ACH/',
        notes: 'macOS 11+ restricts third-party USB Wi-Fi kexts; pass USB device through to a Linux VM for monitor mode.',
      },
    },
  },
  {
    id: 'rtl8812bu-8822bu',
    category: 'wifi',
    categoryLabel: 'USB Wi-Fi',
    name: 'Realtek RTL8812BU / RTL8822BU AC1200',
    chipset: 'Realtek RTL8812BU / RTL8822BU',
    vendor: 'Realtek / BrosTrend / Edimax',
    usbIds: ['0bda:b812', '0bda:b82c', '7392:b822', '2357:012d', '2357:0115'],
    commonAdapters: ['BrosTrend AC1200', 'Edimax EW-7822ULC', 'TP-Link Archer T3U'],
    keywords: ['8812bu', '8822bu', '88x2bu', 'rtw88_8822bu', 't3u', 'ew-7822ulc'],
    capabilities: ['2.4 & 5 GHz', 'In-Kernel 6.2+', 'Monitor Mode', 'USB 3.0'],
    inKernelSince: 'Linux 6.2 (rtw88_8822bu)',
    requiresFirmware: true,
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['firmware-realtek', 'dkms'],
        kernelModules: ['rtw88_8822bu', '88x2bu'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y firmware-realtek',
          'sudo modprobe rtw88_8822bu',
        ],
        verifyCommand: 'lsmod | grep -iE "rtw88_8822bu|88x2bu" && iw dev',
        officialUrl: 'https://github.com/morrownr/88x2bu-20210702',
        notes: 'Built into Linux 6.2+ via rtw88_8822bu. Install firmware-realtek for rtw8822b_fw.bin.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['linux-firmware'],
        kernelModules: ['rtw88_8822bu'],
        installCommands: [
          'sudo pacman -Sy --needed linux-firmware',
          'sudo modprobe rtw88_8822bu',
        ],
        verifyCommand: 'lsmod | grep rtw88_8822bu',
        officialUrl: 'https://github.com/morrownr/88x2bu-20210702',
        notes: 'Mainline Arch kernel includes rtw88_8822bu.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Npcap'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://github.com/morrownr/88x2bu-20210702"',
          'if (Test-Path ".\\RTL88x2BU") { pnputil /add-driver ".\\RTL88x2BU\\*.inf" /subdirs /install } else { Write-Host "Extract RTL88x2BU driver files into .\\RTL88x2BU first before running pnputil." -ForegroundColor Yellow }',
        ],
        verifyCommand: 'Get-NetAdapter -Physical | Format-Table Name, InterfaceDescription, Status',
        officialUrl: 'https://github.com/morrownr/88x2bu-20210702',
        notes: 'Install vendor Windows 10/11 RTL88x2BU driver package + Npcap.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['system_profiler SPUSBDataType | grep -A 8 -i "0x0bda"'],
        verifyCommand: 'ifconfig -a',
        officialUrl: 'https://github.com/morrownr/88x2bu-20210702',
        notes: 'Recommended via USB passthrough into a PlatyPiOS/Kali Linux VM on macOS.',
      },
    },
  },
  {
    id: 'ar9271-ath9k',
    category: 'wifi',
    categoryLabel: 'USB Wi-Fi',
    name: 'Qualcomm Atheros AR9271 (ath9k_htc)',
    chipset: 'Qualcomm Atheros AR9271',
    vendor: 'Qualcomm Atheros / Alfa',
    usbIds: ['0cf3:9271', '0cf3:7015', '0cf3:b003'],
    commonAdapters: ['Alfa AWUS036NHA', 'TP-Link TL-WN722N v1', 'Atheros AR9271 Dongle'],
    keywords: ['ar9271', 'ath9k', 'ath9k_htc', 'awus036nha', 'wn722n v1', 'atheros'],
    capabilities: ['2.4 GHz', 'Plug & Play Linux', 'Native Monitor Mode', 'Packet Injection'],
    inKernelSince: 'Linux 2.6.35 (ath9k_htc)',
    requiresFirmware: true,
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['firmware-atheros'],
        kernelModules: ['ath9k_htc'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y firmware-atheros',
          'sudo modprobe ath9k_htc',
        ],
        verifyCommand: 'lsmod | grep ath9k_htc && iw list | grep -A 6 "Supported interface modes"',
        officialUrl: 'https://git.kernel.org/pub/scm/linux/kernel/git/firmware/linux-firmware.git/tree/ath9k_htc',
        notes: 'Provides htc_9271.fw firmware required by the built-in ath9k_htc kernel driver.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['linux-firmware'],
        kernelModules: ['ath9k_htc'],
        installCommands: ['sudo pacman -Sy --needed linux-firmware', 'sudo modprobe ath9k_htc'],
        verifyCommand: 'lsmod | grep ath9k_htc',
        officialUrl: 'https://wireless.wiki.kernel.org/en/users/drivers/ath9k_htc',
        notes: 'Fully supported out-of-the-box with linux-firmware.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Npcap'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS036NHA"',
          'if (Test-Path ".\\AR9271") { pnputil /add-driver ".\\AR9271\\*.inf" /subdirs /install } else { Write-Host "Extract the AWUS036NHA Windows driver ZIP into .\\AR9271 then re-run pnputil." -ForegroundColor Yellow }',
        ],
        verifyCommand: 'Get-PnpDevice -Class Net | Where-Object { $_.FriendlyName -match "Atheros|AR9271" }',
        officialUrl: 'https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS036NHA',
        notes: 'Official Alfa AWUS036NHA Windows NDIS driver repository (also see docs.alfa.com.tw/Product/AWUS036NHA/).',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['system_profiler SPUSBDataType | grep -A 6 -i "0x0cf3"'],
        verifyCommand: 'system_profiler SPUSBDataType',
        officialUrl: 'https://docs.alfa.com.tw/Product/AWUS036NHA/',
        notes: 'Pass through to Linux VM via UTM/VMware Fusion for ath9k_htc monitor mode.',
      },
    },
  },
  {
    id: 'mt7612u',
    category: 'wifi',
    categoryLabel: 'USB Wi-Fi',
    name: 'MediaTek MT7612U Dual-Band (mt76x2u)',
    chipset: 'MediaTek MT7612U',
    vendor: 'MediaTek / Alfa Network',
    usbIds: ['0e8d:7612', '0e8d:7632', '0846:9053'],
    commonAdapters: ['Alfa AWUS036ACM', 'Panda PAU0D', 'Netgear A6210'],
    keywords: ['mt7612u', 'mt76x2u', 'awus036acm', 'pau0d', 'a6210', 'mediatek'],
    capabilities: ['2.4 & 5 GHz', 'In-Kernel Plug & Play', 'Monitor Mode', 'Packet Injection'],
    inKernelSince: 'Linux 4.19 (mt76x2u)',
    requiresFirmware: true,
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['firmware-misc-nonfree'],
        kernelModules: ['mt76x2u'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y firmware-misc-nonfree',
          'sudo modprobe mt76x2u',
        ],
        verifyCommand: 'lsmod | grep mt76x2u && iw dev',
        officialUrl: 'https://wireless.wiki.kernel.org/en/users/Drivers/mt76',
        notes: 'Zero DKMS build needed. firmware-misc-nonfree supplies mt7662u_rom_patch.bin.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['linux-firmware'],
        kernelModules: ['mt76x2u'],
        installCommands: ['sudo pacman -Sy --needed linux-firmware', 'sudo modprobe mt76x2u'],
        verifyCommand: 'lsmod | grep mt76x2u',
        officialUrl: 'https://wireless.wiki.kernel.org/en/users/Drivers/mt76',
        notes: 'Plug-and-play in Arch Linux.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Npcap'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS036ACM"',
          'if (Test-Path ".\\AWUS036ACM") { pnputil /add-driver ".\\AWUS036ACM\\*.inf" /subdirs /install } else { Write-Host "Extract the AWUS036ACM Windows driver ZIP into .\\AWUS036ACM then re-run pnputil." -ForegroundColor Yellow }',
        ],
        verifyCommand: 'Get-NetAdapter -Physical | Format-Table Name, InterfaceDescription, Status',
        officialUrl: 'https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS036ACM',
        notes: 'Official Alfa AWUS036ACM Windows 10/11 USB 3.0 driver (docs: docs.alfa.com.tw/Product/AWUS036ACM/).',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['system_profiler SPUSBDataType | grep -A 6 -i "0x0e8d"'],
        verifyCommand: 'system_profiler SPUSBDataType',
        officialUrl: 'https://github.com/morrownr/USB-WiFi',
        notes: 'Use USB passthrough into a Linux VM for monitor mode.',
      },
    },
  },
  {
    id: 'mt7921au',
    category: 'wifi',
    categoryLabel: 'USB Wi-Fi',
    name: 'MediaTek MT7921AU / MT7921U Wi-Fi 6E',
    chipset: 'MediaTek MT7921AU / MT7921U',
    vendor: 'MediaTek / Panda Wireless / Alfa / Netgear',
    usbIds: ['0e8d:7961', '0e8d:7922', '0e8d:0616', '0846:9060'],
    commonAdapters: ['Panda PAU0F AXE3000', 'Alfa AWUS036AXML', 'Netgear A8000', 'MSI AXE5400 USB'],
    keywords: ['mt7921', 'mt7921au', 'mt7921u', 'panda', 'pau0f', 'axe3000', 'axe-3000', 'awus036axml', 'a8000', 'wifi 6e', 'ax'],
    capabilities: ['2.4 / 5 / 6 GHz', 'Wi-Fi 6E AXE3000', 'In-Kernel 5.18+', 'Monitor Mode'],
    inKernelSince: 'Linux 5.18 (mt7921u)',
    requiresFirmware: true,
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['firmware-misc-nonfree'],
        kernelModules: ['mt7921u'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y firmware-misc-nonfree',
          'sudo modprobe mt7921u',
        ],
        verifyCommand: 'lsmod | grep mt7921u && iw dev',
        officialUrl: 'https://git.kernel.org/pub/scm/linux/kernel/git/firmware/linux-firmware.git/tree/mediatek',
        notes: 'Requires Linux kernel 5.18+ and WIFI_RAM_CODE_MT7961_1.bin firmware.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['linux-firmware'],
        kernelModules: ['mt7921u'],
        installCommands: ['sudo pacman -Sy --needed linux-firmware', 'sudo modprobe mt7921u'],
        verifyCommand: 'lsmod | grep mt7921u',
        officialUrl: 'https://wireless.wiki.kernel.org/en/users/Drivers/mt76',
        notes: 'Supported in mainline Arch Linux with linux-firmware.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Npcap'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://www.pandawireless.com/download.html"',
          'if (Test-Path ".\\PAU0F") { pnputil /add-driver ".\\PAU0F\\*.inf" /subdirs /install } else { Write-Host "Extract the PAU0F / AWUS036AXML Windows driver ZIP into .\\PAU0F then re-run pnputil." -ForegroundColor Yellow }',
        ],
        verifyCommand: 'Get-NetAdapter -Physical | Format-Table Name, InterfaceDescription, Status',
        officialUrl: 'https://www.pandawireless.com/download.html',
        notes: 'Download official Panda Wireless PAU0F AXE3000 (or Alfa AWUS036AXML at files.alfa.com.tw) Windows 10/11 driver.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['system_profiler SPUSBDataType | grep -A 6 -i "0x0e8d"'],
        verifyCommand: 'system_profiler SPUSBDataType',
        officialUrl: 'https://github.com/morrownr/USB-WiFi',
        notes: 'Attach via USB passthrough to Linux VM on macOS.',
      },
    },
  },
  {
    id: 'rtl8814au',
    category: 'wifi',
    categoryLabel: 'USB Wi-Fi',
    name: 'Realtek RTL8814AU AC1900 (4-Antenna)',
    chipset: 'Realtek RTL8814AU',
    vendor: 'Realtek / Alfa Network',
    usbIds: ['0bda:8813', '2357:0106'],
    commonAdapters: ['Alfa AWUS1900', 'TP-Link Archer T9UH'],
    keywords: ['8814au', 'awus1900', 't9uh', 'ac1900', 'realtek'],
    capabilities: ['2.4 & 5 GHz', '4x4 MIMO', 'Monitor Mode', 'DKMS Out-of-Tree'],
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['realtek-rtl8814au-dkms', 'dkms'],
        kernelModules: ['8814au'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y realtek-rtl8814au-dkms dkms',
          'sudo modprobe 8814au',
        ],
        verifyCommand: 'lsmod | grep 8814au && iw dev',
        officialUrl: 'https://github.com/morrownr/8814au',
        notes: 'Requires out-of-tree DKMS driver on Linux.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['dkms', 'linux-headers'],
        kernelModules: ['8814au'],
        installCommands: ['sudo pacman -Sy --needed dkms linux-headers', 'yay -S rtl8814au-dkms-git'],
        verifyCommand: 'dkms status',
        officialUrl: 'https://github.com/morrownr/8814au',
        notes: 'Install via AUR rtl8814au-dkms-git.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Npcap'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS1900"',
          'if (Test-Path ".\\AWUS1900") { pnputil /add-driver ".\\AWUS1900\\*.inf" /subdirs /install } else { Write-Host "Extract the AWUS1900 Windows driver ZIP into .\\AWUS1900 then re-run pnputil." -ForegroundColor Yellow }',
        ],
        verifyCommand: 'Get-NetAdapter -Physical | Format-Table Name, InterfaceDescription, Status',
        officialUrl: 'https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS1900',
        notes: 'Official Alfa AWUS1900 Windows driver repository (docs: docs.alfa.com.tw/Product/AWUS1900/).',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['system_profiler SPUSBDataType | grep -A 6 -i "8813"'],
        verifyCommand: 'system_profiler SPUSBDataType',
        officialUrl: 'https://docs.alfa.com.tw/Product/AWUS1900/',
        notes: 'Use USB passthrough into Linux VM.',
      },
    },
  },
  {
    id: 'rtl8821cu',
    category: 'wifi',
    categoryLabel: 'USB Wi-Fi',
    name: 'Realtek RTL8821CU / RTL8811CU (w/ USB ModeSwitch)',
    chipset: 'Realtek RTL8821CU / RTL8811CU',
    vendor: 'Realtek / TP-Link',
    usbIds: ['0bda:c811', '0bda:1a2b', '2357:0120'],
    commonAdapters: ['TP-Link Archer T2U Plus', 'TP-Link Archer T2U Nano', 'BrosTrend AC650'],
    keywords: ['8821cu', '8811cu', 't2u', 'usb-modeswitch', '0bda:1a2b', 'cd-rom'],
    capabilities: ['2.4 & 5 GHz', 'In-Kernel 6.2+', 'Exits Virtual CD Mode'],
    inKernelSince: 'Linux 6.2 (rtw88_8821cu)',
    requiresFirmware: true,
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['usb-modeswitch', 'firmware-realtek'],
        kernelModules: ['rtw88_8821cu', '8821cu'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y usb-modeswitch firmware-realtek',
          'sudo modprobe rtw88_8821cu',
        ],
        verifyCommand: 'lsusb | grep -iE "0bda:c811|2357:0120" && iw dev',
        officialUrl: 'https://github.com/morrownr/8821cu-20210916',
        notes: 'usb-modeswitch automatically switches 0bda:1a2b out of virtual CD-ROM mode into Wi-Fi mode.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['usb_modeswitch', 'linux-firmware'],
        kernelModules: ['rtw88_8821cu'],
        installCommands: ['sudo pacman -Sy --needed usb_modeswitch linux-firmware', 'sudo modprobe rtw88_8821cu'],
        verifyCommand: 'lsmod | grep rtw88_8821cu',
        officialUrl: 'https://github.com/morrownr/8821cu-20210916',
        notes: 'Requires usb_modeswitch if device enumerates as 0bda:1a2b.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: [],
        kernelModules: [],
        installCommands: ['Start-Process "https://www.tp-link.com/us/support/download/archer-t2u-plus/"'],
        verifyCommand: 'Get-NetAdapter -Physical',
        officialUrl: 'https://www.tp-link.com/us/support/download/archer-t2u-plus/',
        notes: 'Official TP-Link Windows 10/11 installer.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['system_profiler SPUSBDataType | grep -A 6 -i "0x0bda\\|0x2357"'],
        verifyCommand: 'system_profiler SPUSBDataType',
        officialUrl: 'https://www.tp-link.com/us/support/download/archer-t2u-plus/',
        notes: 'Recommended via Linux VM USB passthrough.',
      },
    },
  },
  {
    id: 'bt-rtl8761b-csr8510',
    category: 'bluetooth',
    categoryLabel: 'Bluetooth / BLE',
    name: 'Realtek RTL8761B & CSR8510 Bluetooth 5.x USB',
    chipset: 'Realtek RTL8761B / CSR8510 A10',
    vendor: 'Realtek / Cambridge Silicon Radio / TP-Link',
    usbIds: ['0bda:8771', '0bda:a725', '2357:0604', '0a12:0001', '0b05:190e'],
    commonAdapters: ['TP-Link UB500 (BT 5.0/5.3)', 'ASUS USB-BT500', 'Sena UD100', 'CSR 4.0 USB Dongle'],
    keywords: ['bluetooth', 'ble', 'ub500', 'rtl8761b', 'csr8510', 'bt500', 'sena', 'ud100', 'hci', 'bluez'],
    capabilities: ['BLE 5.0/5.3 Scanning', 'BlueZ HCI', 'Bettercap / hcitool', 'Linux & Windows'],
    inKernelSince: 'Linux 5.8 (btusb + btrtl)',
    requiresFirmware: true,
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['firmware-realtek', 'bluez', 'bluetooth'],
        kernelModules: ['btusb', 'btrtl'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y firmware-realtek bluez bluetooth',
          'sudo modprobe btusb && sudo systemctl enable --now bluetooth',
        ],
        verifyCommand: 'hciconfig -a && bluetoothctl list',
        officialUrl: 'https://git.kernel.org/pub/scm/linux/kernel/git/firmware/linux-firmware.git/tree/rtl_bt',
        notes: 'Installs rtl8761b_fw.bin / rtl8761b_config.bin firmware required by TP-Link UB500 & ASUS USB-BT500.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['linux-firmware', 'bluez', 'bluez-utils'],
        kernelModules: ['btusb', 'btrtl'],
        installCommands: [
          'sudo pacman -Sy --needed linux-firmware bluez bluez-utils',
          'sudo systemctl enable --now bluetooth',
        ],
        verifyCommand: 'bluetoothctl list',
        officialUrl: 'https://wiki.archlinux.org/title/Bluetooth',
        notes: 'Enable bluetooth.service after installing bluez-utils.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: [],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://www.tp-link.com/us/support/download/ub500/"',
          'Get-PnpDevice -Class Bluetooth | Format-Table Status, FriendlyName, InstanceId',
        ],
        verifyCommand: 'Get-PnpDevice -Class Bluetooth',
        officialUrl: 'https://www.tp-link.com/us/support/download/ub500/',
        notes: 'Windows Update supplies standard Realtek/CSR Bluetooth drivers; vendor site has latest BT 5.3 pack.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['system_profiler SPBluetoothDataType'],
        verifyCommand: 'system_profiler SPBluetoothDataType',
        officialUrl: 'https://www.tp-link.com/us/support/download/ub500/',
        notes: 'Pass external USB Bluetooth dongles to a Linux VM for raw HCI sniffing.',
      },
    },
  },
  {
    id: 'heltec-t114-platypus-ble',
    category: 'bluetooth',
    categoryLabel: 'Bluetooth / BLE',
    name: 'Heltec T114 Platypus / Naughty Platypus BLE Dongle',
    chipset: 'Nordic nRF52840 + SX1262',
    vendor: 'Heltec Automation / PlatyPi',
    usbIds: ['239a:8029', '1915:521f', '2fe3:0100', '239a:0029', '303a:1001', '1366:1015'],
    commonAdapters: [
      'Heltec Mesh Node T114 v2 (Platypus BLE)',
      'Heltec T114 v2 (Naughty Platypus)',
      'Nordic PCA10059 BLE Sniffer',
    ],
    keywords: [
      'heltec',
      't114',
      'platypus',
      'naughty',
      'nrf52840',
      'ble',
      'dongle',
      'sniffer',
      'cdc_acm',
      'bluetooth',
      'nus',
      'nordic',
    ],
    capabilities: [
      'Nordic nRF52840 BLE 5.0 Sniffing',
      'Nordic NUS Telemetry Bridge',
      'Wireshark Extcap Capture',
      'USB CDC-ACM Interface',
      'PlatyPi Audio & Beacon Inspection',
    ],
    inKernelSince: 'Linux 2.6 (cdc_acm) / BlueZ 5.50+',
    requiresFirmware: false,
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['bluez', 'bluez-tools', 'udev'],
        kernelModules: ['cdc_acm'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y bluez bluez-tools udev',
          'sudo modprobe cdc_acm',
          'sudo usermod -aG dialout "$USER"',
        ],
        verifyCommand: 'lsmod | grep cdc_acm && ls -l /dev/ttyACM*',
        officialUrl: 'https://docs.heltec.org/en/node/nrf/mesh_node_t114/index.html',
        notes:
          'Heltec T114 flashed with Platypus or Naughty Platypus acts as an nRF52840 CDC-ACM BLE sniffer and Nordic UART bridge.',
      },
      'pi-os': {
        os: 'pi-os',
        osLabel: 'Raspberry Pi OS',
        packages: ['bluez', 'bluez-tools', 'udev'],
        kernelModules: ['cdc_acm'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y bluez bluez-tools udev',
          'sudo modprobe cdc_acm',
          'sudo usermod -aG dialout "$USER"',
        ],
        verifyCommand: 'lsmod | grep cdc_acm && ls -l /dev/ttyACM*',
        officialUrl: 'https://docs.heltec.org/en/node/nrf/mesh_node_t114/index.html',
        notes:
          'Raspberry Pi OS natively loads cdc_acm for the nRF52840 USB-C interface. Ensure user is in the dialout group.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['bluez', 'bluez-utils'],
        kernelModules: ['cdc_acm'],
        installCommands: [
          'sudo pacman -Sy --needed bluez bluez-utils',
          'sudo modprobe cdc_acm',
          'sudo usermod -aG uucp "$USER"',
        ],
        verifyCommand: 'ls -l /dev/ttyACM*',
        officialUrl: 'https://docs.heltec.org/en/node/nrf/mesh_node_t114/index.html',
        notes: 'Plug-and-play via cdc_acm.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: [],
        kernelModules: [],
        installCommands: [
          'Get-PnpDevice -Class Ports | Where-Object { $_.FriendlyName -match "USB Serial|nRF52|Heltec" }',
        ],
        verifyCommand: 'Get-PnpDevice -Class Ports',
        officialUrl: 'https://docs.heltec.org/en/node/nrf/mesh_node_t114/index.html',
        notes: 'Windows 10/11 includes native usbser.sys CDC-ACM support.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['ls -l /dev/cu.usbmodem*'],
        verifyCommand: 'ls -l /dev/cu.usbmodem*',
        officialUrl: 'https://docs.heltec.org/en/node/nrf/mesh_node_t114/index.html',
        notes: 'Recognized as native USB modem CDC-ACM port under macOS.',
      },
    },
  },
  {
    id: 'ubertooth-one',
    category: 'bluetooth',
    categoryLabel: 'Bluetooth / BLE',
    name: 'Great Scott Gadgets Ubertooth One',
    chipset: 'NXP LPC175x + TI CC2400',
    vendor: 'Great Scott Gadgets',
    usbIds: ['1d50:6002', '1d50:6003', '1d50:6000', '1d50:6001', 'ffff:0004'],
    commonAdapters: ['Ubertooth One 2.4 GHz Bluetooth Sniffer', 'Ubertooth One DFU Bootloader (1d50:6003)'],
    keywords: ['ubertooth', 'ubertooth one', 'ble sniffer', '2.4ghz', 'cc2400', '1d50:6002', '1d50:6003'],
    capabilities: ['Raw BLE / Classic BT Capture', '2.4 GHz Spectrum', 'Wireshark Pipe'],
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['ubertooth', 'libbtbb1'],
        kernelModules: [],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y ubertooth',
          'sudo usermod -aG plugdev "$USER"',
        ],
        verifyCommand: 'ubertooth-util -v',
        officialUrl: 'https://ubertooth.readthedocs.io/en/latest/getting_started.html',
        notes: 'Installs host CLI tools and udev rules so non-root users can open the USB sniffer.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['ubertooth'],
        kernelModules: [],
        installCommands: ['sudo pacman -Sy --needed ubertooth'],
        verifyCommand: 'ubertooth-util -v',
        officialUrl: 'https://ubertooth.readthedocs.io/en/latest/getting_started.html',
        notes: 'Available in BlackArch / AUR.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Zadig WinUSB'],
        kernelModules: [],
        installCommands: ['Start-Process "https://zadig.akeo.ie/"'],
        verifyCommand: 'Get-PnpDevice | Where-Object { $_.InstanceId -match "VID_1D50&PID_6002" }',
        officialUrl: 'https://zadig.akeo.ie/',
        notes: 'Bind WinUSB driver with Zadig or attach to Linux/WSL2 via usbipd-win.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: ['ubertooth'],
        kernelModules: [],
        installCommands: ['brew install libbtbb ubertooth'],
        verifyCommand: 'ubertooth-util -v',
        officialUrl: 'https://ubertooth.readthedocs.io/en/latest/getting_started.html',
        notes: 'Install via Homebrew on macOS.',
      },
    },
  },
  {
    id: 'rtlsdr-v3-v4',
    category: 'sdr-rf',
    categoryLabel: 'SDR & RF',
    name: 'RTL-SDR Blog V3 / V4 (RTL2832U)',
    chipset: 'Realtek RTL2832U + R820T2 / R828D',
    vendor: 'RTL-SDR Blog / Nooelec',
    usbIds: ['0bda:2838', '0bda:2832'],
    commonAdapters: ['RTL-SDR Blog V4', 'RTL-SDR Blog V3', 'Nooelec NESDR SMArt v5'],
    keywords: ['rtl-sdr', 'rtlsdr', 'rtl2832u', 'r820t2', 'r828d', 'nooelec', 'sdr', 'adsb', 'rtl_433'],
    capabilities: ['500 kHz – 1.76 GHz RX', 'ADS-B / ISM / FM', 'DVB Blacklist Config', 'udev Rules'],
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['rtl-sdr', 'librtlsdr-dev', 'rtl-433'],
        kernelModules: [],
        blacklistModules: ['dvb_usb_rtl28xxu', 'rtl2832', 'rtl2830'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y rtl-sdr librtlsdr-dev',
          'echo "blacklist dvb_usb_rtl28xxu" | sudo tee /etc/modprobe.d/blacklist-rtlsdr.conf',
          'sudo modprobe -r dvb_usb_rtl28xxu || true',
        ],
        verifyCommand: 'rtl_test -t',
        officialUrl: 'https://www.rtl-sdr.com/v4/',
        notes: 'Blacklists the TV tuner kernel driver (dvb_usb_rtl28xxu) so SDR apps can claim the USB device.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['rtl-sdr'],
        kernelModules: [],
        blacklistModules: ['dvb_usb_rtl28xxu'],
        installCommands: [
          'sudo pacman -Sy --needed rtl-sdr',
          'echo "blacklist dvb_usb_rtl28xxu" | sudo tee /etc/modprobe.d/blacklist-rtlsdr.conf',
        ],
        verifyCommand: 'rtl_test -t',
        officialUrl: 'https://www.rtl-sdr.com/v4/',
        notes: 'For Blog V4, ensure librtlsdr includes V4 R828D tuning support.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Zadig WinUSB'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://www.rtl-sdr.com/v4/"',
          'Start-Process "https://zadig.akeo.ie/"',
        ],
        verifyCommand: 'Get-PnpDevice | Where-Object { $_.InstanceId -match "VID_0BDA&PID_2838" }',
        officialUrl: 'https://www.rtl-sdr.com/v4/',
        notes: 'Run Zadig -> List All Devices -> Bulk-In, Interface (Interface 0) -> Replace Driver with WinUSB.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: ['librtlsdr'],
        kernelModules: [],
        installCommands: ['brew install librtlsdr'],
        verifyCommand: 'rtl_test -t',
        officialUrl: 'https://www.rtl-sdr.com/v4/',
        notes: 'Plug-and-play with Homebrew librtlsdr on macOS.',
      },
    },
  },
  {
    id: 'hackrf-one',
    category: 'sdr-rf',
    categoryLabel: 'SDR & RF',
    name: 'Great Scott Gadgets HackRF One / PortaPack',
    chipset: 'MAX2837 + RFFC5072 + LPC4320',
    vendor: 'Great Scott Gadgets',
    usbIds: ['1d50:6089', '1d50:cc15', '1d50:604b'],
    commonAdapters: ['HackRF One', 'HackRF One + PortaPack H2/H4M', 'Jawbreaker'],
    keywords: ['hackrf', 'portapack', 'sdr', '1mhz-6ghz', '1d50:6089', 'rf'],
    capabilities: ['1 MHz – 6 GHz Half-Duplex', '20 MHz Bandwidth', 'hackrf_sweep', 'udev Rules'],
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['hackrf', 'libhackrf-dev'],
        kernelModules: [],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y hackrf libhackrf-dev',
          'sudo udevadm control --reload-rules && sudo udevadm trigger',
        ],
        verifyCommand: 'hackrf_info',
        officialUrl: 'https://hackrf.readthedocs.io/en/latest/installing_hackrf_software.html',
        notes: 'Installs hackrf_info, hackrf_sweep, libhackrf, and plugdev udev rules.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['hackrf'],
        kernelModules: [],
        installCommands: ['sudo pacman -Sy --needed hackrf'],
        verifyCommand: 'hackrf_info',
        officialUrl: 'https://hackrf.readthedocs.io/en/latest/installing_hackrf_software.html',
        notes: 'Includes udev rules for non-root access.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Zadig WinUSB'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://hackrf.readthedocs.io/en/latest/installing_hackrf_software.html"',
          'Start-Process "https://zadig.akeo.ie/"',
        ],
        verifyCommand: 'Get-PnpDevice | Where-Object { $_.InstanceId -match "VID_1D50&PID_6089" }',
        officialUrl: 'https://hackrf.readthedocs.io/en/latest/installing_hackrf_software.html',
        notes: 'Use Zadig to bind WinUSB to HackRF One (VID 1D50, PID 6089).',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: ['hackrf'],
        kernelModules: [],
        installCommands: ['brew install hackrf'],
        verifyCommand: 'hackrf_info',
        officialUrl: 'https://hackrf.readthedocs.io/en/latest/installing_hackrf_software.html',
        notes: 'Install host utilities via Homebrew.',
      },
    },
  },
  {
    id: 'pandwarf-cc1111',
    category: 'sdr-rf',
    categoryLabel: 'SDR & RF',
    name: 'PandwaRF (Classic / Rogue / Marauder — Sub-1 GHz + BLE)',
    chipset: 'Texas Instruments CC1111 + BLE Control Radio',
    vendor: 'ComThings',
    usbIds: ['1d50:60ff', '1d50:605b', '1d50:6048', '1d50:6047', '0451:4715'],
    commonAdapters: [
      'PandwaRF (Standard / Classic)',
      'PandwaRF Rogue Pro / Gov',
      'PandwaRF Marauder Basic / Standard / Ultimate',
      'GollumRF / RfCat CC1111 Compatible',
    ],
    keywords: [
      'pandwarf',
      'comthings',
      'cc1111',
      'sub-ghz',
      'subghz',
      'rogue',
      'marauder',
      'rfcat',
      'gollumrf',
      '315',
      '433',
      '868',
      '915',
      'ask',
      'ook',
      'fsk',
      'msk',
      '1d50:60ff',
      '1d50:605b',
      '0451:4715',
    ],
    capabilities: [
      '300–348 / 391–464 / 782–928 MHz',
      'Half-Duplex ASK/OOK/2-FSK/GFSK/MSK',
      'USB + BLE Control Link',
      '99-pandwarf.rules udev',
    ],
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['python3-usb', 'libusb-1.0-0', 'usbutils'],
        kernelModules: [],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y python3-usb libusb-1.0-0 usbutils',
          'printf \'SUBSYSTEM=="usb", ATTR{idVendor}=="1d50", ATTR{idProduct}=="60ff", MODE="0666", GROUP="plugdev"\\nSUBSYSTEM=="usb", ATTR{idVendor}=="1d50", ATTR{idProduct}=="605b", MODE="0666", GROUP="plugdev"\\nSUBSYSTEM=="usb", ATTR{idVendor}=="0451", ATTR{idProduct}=="4715", MODE="0666", GROUP="plugdev"\\n\' | sudo tee /etc/udev/rules.d/99-pandwarf.rules',
          'sudo udevadm control --reload-rules && sudo udevadm trigger',
          'python3 -m pip install --user git+https://github.com/ComThings/PandwaRF.git',
        ],
        verifyCommand: 'lsusb | grep -iE "1d50:(60ff|605b|6048|6047)|0451:4715"',
        officialUrl: 'https://github.com/ComThings/PandwaRF',
        notes: 'Configures non-root USB plugdev rules (99-pandwarf.rules) and Python PyUSB host transport for authorized Sub-1 GHz inspection and demodulation analysis.',
      },
      'pi-os': {
        os: 'pi-os',
        osLabel: 'Raspberry Pi OS (Pi 4 / Pi 5 / Bookworm)',
        packages: ['python3-usb', 'libusb-1.0-0', 'usbutils'],
        kernelModules: [],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y python3-usb libusb-1.0-0 usbutils',
          'printf \'SUBSYSTEM=="usb", ATTR{idVendor}=="1d50", ATTR{idProduct}=="60ff", MODE="0666", GROUP="plugdev"\\nSUBSYSTEM=="usb", ATTR{idVendor}=="1d50", ATTR{idProduct}=="605b", MODE="0666", GROUP="plugdev"\\nSUBSYSTEM=="usb", ATTR{idVendor}=="0451", ATTR{idProduct}=="4715", MODE="0666", GROUP="plugdev"\\n\' | sudo tee /etc/udev/rules.d/99-pandwarf.rules',
          'sudo udevadm control --reload-rules && sudo udevadm trigger',
          'sudo usermod -aG plugdev "$USER"',
        ],
        verifyCommand: 'lsusb | grep -iE "1d50:(60ff|605b|6048|6047)|0451:4715"',
        officialUrl: 'https://pandwarf.com/',
        notes: 'Raspberry Pi OS Bookworm ships libusb/usbutils via apt; install 99-pandwarf.rules so non-root PlatyPi OS sessions can inspect CC1111 Sub-1 GHz devices over USB.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['python-pyusb', 'libusb', 'usbutils'],
        kernelModules: [],
        installCommands: [
          'sudo pacman -Sy --needed python-pyusb libusb usbutils',
          'printf \'SUBSYSTEM=="usb", ATTR{idVendor}=="1d50", ATTR{idProduct}=="60ff", MODE="0666", GROUP="plugdev"\\nSUBSYSTEM=="usb", ATTR{idVendor}=="1d50", ATTR{idProduct}=="605b", MODE="0666", GROUP="plugdev"\\nSUBSYSTEM=="usb", ATTR{idVendor}=="0451", ATTR{idProduct}=="4715", MODE="0666", GROUP="plugdev"\\n\' | sudo tee /etc/udev/rules.d/99-pandwarf.rules',
          'sudo udevadm control --reload-rules && sudo udevadm trigger',
        ],
        verifyCommand: 'lsusb | grep -iE "1d50:(60ff|605b|6048|6047)|0451:4715"',
        officialUrl: 'https://github.com/ComThings/PandwaRF',
        notes: 'Installs PyUSB/libusb and configures CC1111 udev rules for authorized Sub-1 GHz RF analysis.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Zadig WinUSB', 'Python PyUSB'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://pandwarf.com/"',
          'Start-Process "https://github.com/ComThings/PandwaRF"',
          'Start-Process "https://zadig.akeo.ie/"',
        ],
        verifyCommand: 'Get-PnpDevice | Where-Object { $_.InstanceId -match "VID_1D50&PID_(60FF|605B|6048|6047)|VID_0451&PID_4715" }',
        officialUrl: 'https://pandwarf.com/',
        notes: 'Use Zadig to bind WinUSB to PandwaRF (1D50:60FF, 1D50:605B, or TI CC1111 0451:4715) or pair via the official Android BLE companion app.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: ['libusb', 'python'],
        kernelModules: [],
        installCommands: [
          'brew install libusb python',
          'python3 -m pip install --user pyusb',
        ],
        verifyCommand: 'system_profiler SPUSBDataType | grep -iE "PandwaRF|Gollum|CC1111|1d50|0451"',
        officialUrl: 'https://github.com/ComThings/PandwaRF',
        notes: 'Installs libusb and PyUSB for USB transport alongside PandwaRF BLE control.',
      },
    },
  },
  {
    id: 'cp210x-serial',
    category: 'serial-lora',
    categoryLabel: 'Serial / LoRa / JTAG',
    name: 'Silicon Labs CP210x USB-to-UART Bridge',
    chipset: 'Silicon Labs CP2102 / CP2102N / CP2104',
    vendor: 'Silicon Labs',
    usbIds: ['10c4:ea60', '10c4:ea70', '10c4:ea71'],
    commonAdapters: ['Heltec WiFi LoRa 32 V3', 'ESP32 DevKit', 'Meshtastic Serial Boards', 'USB-TTL UART Adapters'],
    keywords: ['cp2102', 'cp2104', 'cp210x', 'silicon labs', 'uart', 'serial', 'esp32', 'heltec', 'meshtastic', '10c4:ea60'],
    capabilities: ['USB-to-UART Serial', 'In-Kernel Linux', 'Web Serial Ready', 'LoRa / ESP32 Flashing'],
    inKernelSince: 'Linux 2.6 (cp210x)',
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['udev'],
        kernelModules: ['cp210x', 'usbserial'],
        installCommands: [
          'sudo modprobe cp210x',
          'sudo usermod -aG dialout "$USER"',
        ],
        verifyCommand: 'lsmod | grep cp210x && ls -l /dev/ttyUSB*',
        officialUrl: 'https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers',
        notes: 'Built into the Linux kernel. Adding your user to the dialout group unlocks /dev/ttyUSB0 without sudo.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: [],
        kernelModules: ['cp210x'],
        installCommands: ['sudo modprobe cp210x', 'sudo usermod -aG uucp "$USER"'],
        verifyCommand: 'lsmod | grep cp210x && ls -l /dev/ttyUSB*',
        officialUrl: 'https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers',
        notes: 'Arch uses the uucp group for serial port permissions.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['CP210x Universal Windows Driver'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers"',
          'if (Test-Path ".\\CP210x_Universal_Windows_Driver\\silabser.inf") { pnputil /add-driver ".\\CP210x_Universal_Windows_Driver\\silabser.inf" /install } else { Write-Host "Extract CP210x Universal Windows Driver into .\\CP210x_Universal_Windows_Driver first." -ForegroundColor Yellow }',
        ],
        verifyCommand: 'Get-PnpDevice -Class Ports | Where-Object { $_.FriendlyName -match "CP210|Silicon Labs" }',
        officialUrl: 'https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers',
        notes: 'Install the official Silicon Labs Universal Windows Driver for COM port creation.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['ls -l /dev/cu.usbserial* /dev/cu.SLAB*'],
        verifyCommand: 'ls -l /dev/cu.*',
        officialUrl: 'https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers',
        notes: 'macOS includes native AppleUSBCP210x; Silicon Labs also provides a DriverKit VCP installer.',
      },
    },
  },
  {
    id: 'ch340-ch9102-serial',
    category: 'serial-lora',
    categoryLabel: 'Serial / LoRa / JTAG',
    name: 'WCH CH340 / CH341 / CH9102 USB-Serial',
    chipset: 'WCH CH340G / CH341A / CH9102F',
    vendor: 'WCH (QinHeng Electronics)',
    usbIds: ['1a86:7523', '1a86:5523', '1a86:55d4'],
    commonAdapters: ['LilyGO T-Beam', 'Arduino Clones', 'ESP32-S3 / CH9102 Boards', 'CH341A SPI Flasher'],
    keywords: ['ch340', 'ch341', 'ch9102', 'wch', 'lilygo', 't-beam', 'arduino', 'serial', 'spi', '1a86:7523'],
    capabilities: ['USB-to-Serial / SPI', 'In-Kernel Linux', 'Meshtastic & Flashing'],
    inKernelSince: 'Linux 2.6.24 (ch341)',
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['udev'],
        kernelModules: ['ch341', 'cdc_acm'],
        installCommands: [
          'sudo modprobe ch341',
          'sudo usermod -aG dialout "$USER"',
        ],
        verifyCommand: 'lsmod | grep -E "ch341|cdc_acm" && ls -l /dev/ttyUSB* /dev/ttyACM*',
        officialUrl: 'https://www.wch-ic.com/downloads/CH341SER_ZIP.html',
        notes: 'Note: remove brltty if it hijacks CH340 USB-serial ports on Debian/Ubuntu/Kali.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: [],
        kernelModules: ['ch341'],
        installCommands: ['sudo modprobe ch341', 'sudo usermod -aG uucp "$USER"'],
        verifyCommand: 'lsmod | grep ch341',
        officialUrl: 'https://www.wch-ic.com/downloads/CH341SER_ZIP.html',
        notes: 'Built into Arch kernel.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['WCH CH341SER'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://www.wch-ic.com/downloads/CH341SER_EXE.html"',
        ],
        verifyCommand: 'Get-PnpDevice -Class Ports | Where-Object { $_.FriendlyName -match "CH340|CH9102" }',
        officialUrl: 'https://www.wch-ic.com/downloads/CH341SER_EXE.html',
        notes: 'Official WCH CH341SER Windows installer.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['ls -l /dev/cu.wchusbserial* /dev/cu.usbserial*'],
        verifyCommand: 'ls -l /dev/cu.*',
        officialUrl: 'https://www.wch-ic.com/downloads/CH34XSER_MAC_ZIP.html',
        notes: 'macOS 14+ includes native support; WCH also offers a signed DriverKit installer.',
      },
    },
  },
  {
    id: 'ftdi-uart-jtag',
    category: 'serial-lora',
    categoryLabel: 'Serial / LoRa / JTAG',
    name: 'FTDI FT232R / FT2232H Serial & JTAG Adapter',
    chipset: 'FTDI FT232RL / FT2232H / FT232H',
    vendor: 'FTDI Chip',
    usbIds: ['0403:6001', '0403:6010', '0403:6014', '0403:6015'],
    commonAdapters: ['Cisco USB Console Cable', 'Bus Pirate', 'JTAGulator / Tigard', 'FT232H Hardware Debugger'],
    keywords: ['ftdi', 'ft232r', 'ft2232h', 'ft232h', 'jtag', 'tigard', 'console', 'uart', '0403:6001'],
    capabilities: ['UART / JTAG / SWD / SPI', 'In-Kernel ftdi_sio', 'Hardware Reversing'],
    inKernelSince: 'Linux 2.6 (ftdi_sio)',
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['libftdi1-2', 'openocd'],
        kernelModules: ['ftdi_sio'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y libftdi1-2 openocd',
          'sudo modprobe ftdi_sio',
        ],
        verifyCommand: 'lsmod | grep ftdi_sio && ls -l /dev/ttyUSB*',
        officialUrl: 'https://ftdichip.com/drivers/vcp-drivers/',
        notes: 'Includes both VCP serial access and OpenOCD JTAG/SWD debugging support.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['libftdi', 'openocd'],
        kernelModules: ['ftdi_sio'],
        installCommands: ['sudo pacman -Sy --needed libftdi openocd', 'sudo modprobe ftdi_sio'],
        verifyCommand: 'lsmod | grep ftdi_sio',
        officialUrl: 'https://ftdichip.com/drivers/vcp-drivers/',
        notes: 'Built-in ftdi_sio module + libftdi.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['FTDI CDM VCP'],
        kernelModules: [],
        installCommands: ['Start-Process "https://ftdichip.com/drivers/vcp-drivers/"'],
        verifyCommand: 'Get-PnpDevice -Class Ports | Where-Object { $_.FriendlyName -match "FTDI|USB Serial" }',
        officialUrl: 'https://ftdichip.com/drivers/vcp-drivers/',
        notes: 'Official FTDI CDM Windows installer.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: ['libftdi'],
        kernelModules: [],
        installCommands: ['brew install libftdi openocd'],
        verifyCommand: 'ls -l /dev/cu.usbserial*',
        officialUrl: 'https://ftdichip.com/drivers/vcp-drivers/',
        notes: 'Native macOS DriverKit support included.',
      },
    },
  },
  {
    id: 'heltec-t114-nrf52',
    category: 'serial-lora',
    categoryLabel: 'Serial / LoRa / JTAG',
    name: 'Heltec Mesh Node T114 v2 / nRF52840 CDC-ACM',
    chipset: 'Nordic nRF52840 + SX1262 LoRa',
    vendor: 'Heltec / Nordic Semiconductor',
    usbIds: ['239a:8029', '1915:521f', '2fe3:0100', '239a:0029'],
    commonAdapters: ['Heltec Mesh Node T114 v2', 'RAK WisBlock nRF52840', 'Nordic nRF52840 Dongle'],
    keywords: ['heltec', 't114', 'nrf52840', 'sx1262', 'lora', 'meshtastic', 'cdc_acm', 'uf2'],
    capabilities: ['Native USB CDC-ACM', 'UF2 Bootloader', 'LoRa 915/868 MHz', 'BLE 5.0'],
    inKernelSince: 'Linux 2.6 (cdc_acm)',
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['udev'],
        kernelModules: ['cdc_acm'],
        installCommands: [
          'sudo modprobe cdc_acm',
          'sudo usermod -aG dialout "$USER"',
        ],
        verifyCommand: 'lsmod | grep cdc_acm && ls -l /dev/ttyACM*',
        officialUrl: 'https://docs.heltec.org/en/node/nrf/mesh_node_t114/index.html',
        notes: 'Uses native USB CDC-ACM (/dev/ttyACM0); double-tap RESET to mount UF2 firmware drive.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: [],
        kernelModules: ['cdc_acm'],
        installCommands: ['sudo modprobe cdc_acm', 'sudo usermod -aG uucp "$USER"'],
        verifyCommand: 'ls -l /dev/ttyACM*',
        officialUrl: 'https://docs.heltec.org/en/node/nrf/mesh_node_t114/index.html',
        notes: 'Plug-and-play via cdc_acm.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: [],
        kernelModules: [],
        installCommands: [
          'Get-PnpDevice -Class Ports | Where-Object { $_.FriendlyName -match "USB Serial|nRF52|Heltec" }',
        ],
        verifyCommand: 'Get-PnpDevice -Class Ports',
        officialUrl: 'https://docs.heltec.org/en/node/nrf/mesh_node_t114/index.html',
        notes: 'Windows 10/11 includes native usbser.sys CDC-ACM driver automatically.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['ls -l /dev/cu.usbmodem*'],
        verifyCommand: 'ls -l /dev/cu.usbmodem*',
        officialUrl: 'https://docs.heltec.org/en/node/nrf/mesh_node_t114/index.html',
        notes: 'Plug-and-play native USB modem port on macOS.',
      },
    },
  },
  {
    id: 'biscuit-wardriver',
    category: 'serial-lora',
    categoryLabel: 'Serial / LoRa / JTAG',
    name: 'Biscuit & Biscuit Pro Hardware Wardriver Board',
    chipset: 'Espressif ESP32-S3 USB-OTG/CDC + Integrated GNSS (or CP210x / CH9102 Bridge)',
    vendor: 'Biscuit Wardriver / Espressif',
    usbIds: ['303a:1001', '303a:0002', '303a:80c2'],
    commonAdapters: ['Biscuit Wardriver Board', 'Biscuit Pro Wardriver Board (ESP32-S3)', 'ESP32-S3 USB-C GNSS Wardriver'],
    keywords: ['biscuit', 'biscuit pro', 'wardriver', 'wardriving', '303a:1001', '303a:0002', '303a:80c2', 'esp32-s3', 'wigle'],
    capabilities: ['Dual-Radio Wi-Fi + BLE Wardrive', 'USB CDC-ACM / Serial 115200', 'NMEA GNSS Stream', 'Live WiGLE CSV v1.4'],
    inKernelSince: 'Linux 2.6 (cdc_acm / cp210x / ch341)',
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['udev', 'gpsd', 'gpsd-clients'],
        kernelModules: ['cdc_acm', 'cp210x', 'ch341'],
        installCommands: [
          'sudo modprobe cdc_acm cp210x ch341',
          'sudo usermod -aG dialout,plugdev "$USER"',
          'echo \'SUBSYSTEM=="tty", ATTRS{idVendor}=="303a", MODE="0666", GROUP="dialout", SYMLINK+="platypi-biscuit"\' | sudo tee /etc/udev/rules.d/60-platypi-biscuit.rules',
          'sudo udevadm control --reload-rules && sudo udevadm trigger',
        ],
        verifyCommand: 'lsmod | grep -E "cdc_acm|cp210x|ch341" && ls -l /dev/ttyACM* /dev/ttyUSB* /dev/platypi-biscuit',
        officialUrl: 'https://docs.espressif.com/projects/esp-idf/en/latest/esp32s3/api-guides/usb-otg-console.html',
        notes: 'Supports Espressif native USB CDC/JTAG (/dev/ttyACM*), SiLabs CP210x, and WCH CH9102/CH340 bridges used across Biscuit and Biscuit Pro boards.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['gpsd'],
        kernelModules: ['cdc_acm', 'cp210x', 'ch341'],
        installCommands: [
          'sudo modprobe cdc_acm cp210x ch341',
          'sudo usermod -aG uucp "$USER"',
        ],
        verifyCommand: 'ls -l /dev/ttyACM* /dev/ttyUSB*',
        officialUrl: 'https://docs.espressif.com/projects/esp-idf/en/latest/esp32s3/api-guides/usb-otg-console.html',
        notes: 'Arch uses the uucp group for /dev/ttyACM* and /dev/ttyUSB* access.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Windows USB CDC / CP210x / CH341SER'],
        kernelModules: [],
        installCommands: [
          'Get-PnpDevice -Class Ports | Where-Object { $_.InstanceId -match "VID_303A|VID_10C4|VID_1A86" }',
        ],
        verifyCommand: 'Get-PnpDevice -Class Ports',
        officialUrl: 'https://docs.espressif.com/projects/esp-idf/en/latest/esp32s3/api-guides/usb-otg-console.html',
        notes: 'Biscuit Pro ESP32-S3 native USB CDC attaches via inbox usbser.sys; UART bridge revisions use CP210x or WCH CH341SER.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['ls -l /dev/cu.usbmodem* /dev/cu.usbserial*'],
        verifyCommand: 'ls -l /dev/cu.*',
        officialUrl: 'https://docs.espressif.com/projects/esp-idf/en/latest/esp32s3/api-guides/usb-otg-console.html',
        notes: 'Exposes /dev/cu.usbmodem* cleanly for PlatyPiOS Web Serial & live Biscuit wardriving.',
      },
    },
  },
  {
    id: 'rtl8153-8156-usbe',
    category: 'ethernet',
    categoryLabel: 'USB Ethernet',
    name: 'Realtek RTL8153 / RTL8156 USB Gigabit & 2.5GbE',
    chipset: 'Realtek RTL8153 / RTL8156 / RTL8156B',
    vendor: 'Realtek / TP-Link / Anker / Plugable',
    usbIds: ['0bda:8153', '0bda:8156', '0bda:8152', '2357:0601'],
    commonAdapters: ['TP-Link UE300', 'Plugable 2.5GbE USB-C', 'Anker USB-C Gigabit Ethernet'],
    keywords: ['rtl8153', 'rtl8156', 'r8152', 'ethernet', 'gigabit', '2.5gbe', 'ue300', 'usb-c nic'],
    capabilities: ['1 Gbps / 2.5 Gbps', 'VLAN Tagging', 'Promiscuous Capture', 'In-Kernel r8152'],
    inKernelSince: 'Linux 3.10 / 5.13 (r8152)',
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['firmware-realtek', 'ethtool'],
        kernelModules: ['r8152', 'cdc_ncm'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y firmware-realtek ethtool',
          'sudo modprobe r8152',
        ],
        verifyCommand: 'lsmod | grep r8152 && ip -br link show',
        officialUrl: 'https://www.realtek.com/Download/List?cate_id=585',
        notes: 'Built into Linux kernels via r8152; ideal for isolated pentest tap interfaces.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['linux-firmware', 'ethtool'],
        kernelModules: ['r8152'],
        installCommands: ['sudo pacman -Sy --needed linux-firmware ethtool', 'sudo modprobe r8152'],
        verifyCommand: 'ip -br link show',
        officialUrl: 'https://www.realtek.com/Download/List?cate_id=585',
        notes: 'Plug-and-play in mainline Arch.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Realtek USB GbE'],
        kernelModules: [],
        installCommands: ['Start-Process "https://www.realtek.com/Download/List?cate_id=585"'],
        verifyCommand: 'Get-NetAdapter -Physical | Format-Table Name, InterfaceDescription, LinkSpeed',
        officialUrl: 'https://www.realtek.com/Download/List?cate_id=585',
        notes: 'Windows Update provides inbox drivers; Realtek site provides latest 2.5GbE NDIS build.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['networksetup -listallhardwareports'],
        verifyCommand: 'ifconfig -a',
        officialUrl: 'https://www.realtek.com/Download/List?cate_id=585',
        notes: 'Supported natively via macOS AppleUSBECM / Realtek DriverKit.',
      },
    },
  },
  {
    id: 'asix-ax88179-usbe',
    category: 'ethernet',
    categoryLabel: 'USB Ethernet',
    name: 'ASIX AX88179 / AX88179A USB 3.0 Gigabit NIC',
    chipset: 'ASIX AX88179 / AX88179A',
    vendor: 'ASIX / UGREEN / StarTech',
    usbIds: ['0b95:1790', '0b95:178a', '0b95:772b'],
    commonAdapters: ['UGREEN USB 3.0 Gigabit', 'StarTech USB31000S', 'AmazonBasics USB 3.0 Ethernet'],
    keywords: ['asix', 'ax88179', 'ugreen', 'startech', 'ethernet', 'gigabit', '0b95:1790'],
    capabilities: ['1 Gbps Ethernet', 'In-Kernel ax88179_178a', 'Low CPU Overhead'],
    inKernelSince: 'Linux 3.9 (ax88179_178a)',
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['ethtool'],
        kernelModules: ['ax88179_178a', 'cdc_ncm'],
        installCommands: ['sudo apt-get update && sudo apt-get install -y ethtool', 'sudo modprobe ax88179_178a'],
        verifyCommand: 'lsmod | grep ax88179 && ip -br link show',
        officialUrl: 'https://www.asix.com.tw/en/support/download',
        notes: 'Native kernel support on Kali, Parrot, Debian, and Raspberry Pi OS.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['ethtool'],
        kernelModules: ['ax88179_178a'],
        installCommands: ['sudo modprobe ax88179_178a'],
        verifyCommand: 'ip -br link show',
        officialUrl: 'https://www.asix.com.tw/en/support/download',
        notes: 'Built into Linux kernel.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['ASIX AX88179'],
        kernelModules: [],
        installCommands: ['Start-Process "https://www.asix.com.tw/en/support/download"'],
        verifyCommand: 'Get-NetAdapter -Physical',
        officialUrl: 'https://www.asix.com.tw/en/support/download',
        notes: 'Official ASIX signed Windows 10/11 installer.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['networksetup -listallhardwareports'],
        verifyCommand: 'networksetup -listallhardwareports',
        officialUrl: 'https://www.asix.com.tw/en/support/download',
        notes: 'Native CDC-NCM support on macOS 12+ (AX88179A).',
      },
    },
  },
  {
    id: 'usb-gps-ublox-pl2303',
    category: 'gps-nfc',
    categoryLabel: 'GPS & NFC/RFID',
    name: 'u-blox 7/8/M9N & GlobalSat BU-353N USB GPS',
    chipset: 'u-blox 7/8/M9N (CDC-ACM) / Prolific PL2303',
    vendor: 'u-blox / GlobalSat / Prolific',
    usbIds: ['1546:01a7', '1546:01a8', '1546:01a9', '067b:2303', '067b:23a3'],
    commonAdapters: ['GlobalSat BU-353N5 / BU-353S4', 'VK-162 G-Mouse USB GPS', 'u-blox NEO-M8N USB'],
    keywords: ['gps', 'ublox', 'u-blox', 'bu-353', 'bu353', 'vk-162', 'pl2303', 'gpsd', 'wardrive', 'nmea'],
    capabilities: ['NMEA / UBX Positioning', 'gpsd Daemon', 'Kismet Wardrive Ready'],
    inKernelSince: 'Linux 2.6 (cdc_acm / pl2303)',
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['gpsd', 'gpsd-clients'],
        kernelModules: ['cdc_acm', 'pl2303'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y gpsd gpsd-clients',
          'sudo modprobe cdc_acm && sudo modprobe pl2303',
        ],
        verifyCommand: 'gpspipe -w -n 5 || cgps -s',
        officialUrl: 'https://gpsd.gitlab.io/gpsd/installation.html',
        notes: 'Powers live GPS tagging in PlatyPi Radar & Sky and Kismet wardriving.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['gpsd'],
        kernelModules: ['cdc_acm', 'pl2303'],
        installCommands: ['sudo pacman -Sy --needed gpsd', 'sudo systemctl enable --now gpsd'],
        verifyCommand: 'gpspipe -w -n 5',
        officialUrl: 'https://gpsd.gitlab.io/gpsd/installation.html',
        notes: 'Enable gpsd.socket for hotplug USB GPS detection.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['u-blox GNSS Sensor / Prolific PL2303'],
        kernelModules: [],
        installCommands: ['Start-Process "https://www.u-blox.com/en/product/u-center"'],
        verifyCommand: 'Get-PnpDevice -Class Ports | Where-Object { $_.FriendlyName -match "u-blox|Prolific|GPS" }',
        officialUrl: 'https://www.u-blox.com/en/product/u-center',
        notes: 'Install u-blox VCP or Prolific PL2303GC Windows driver depending on chipset.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: ['gpsd'],
        kernelModules: [],
        installCommands: ['brew install gpsd', 'ls -l /dev/cu.usbmodem*'],
        verifyCommand: 'ls -l /dev/cu.*',
        officialUrl: 'https://gpsd.gitlab.io/gpsd/installation.html',
        notes: 'u-blox USB GPS receivers work natively as /dev/cu.usbmodem* on macOS.',
      },
    },
  },
  {
    id: 'nfc-proxmark3-acr122u',
    category: 'gps-nfc',
    categoryLabel: 'GPS & NFC/RFID',
    name: 'Proxmark3 & ACS ACR122U NFC/RFID Reader',
    chipset: 'AT91SAM7S / PN532 NFC Controller',
    vendor: 'Proxmark / ACS',
    usbIds: ['9ac4:4b8f', '2d2d:504d', '072f:2200'],
    commonAdapters: ['Proxmark3 RDV4 / Easy', 'ACS ACR122U NFC Reader', 'PN532 USB'],
    keywords: ['proxmark', 'proxmark3', 'acr122u', 'nfc', 'rfid', 'pn532', 'pcscd', 'libnfc'],
    capabilities: ['125 kHz LF / 13.56 MHz HF', 'PC/SC SmartCard', 'libnfc / pm3'],
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['pcscd', 'libpcsclite1', 'libnfc-bin', 'proxmark3'],
        kernelModules: ['cdc_acm'],
        blacklistModules: ['pn533_usb', 'pn533', 'nfc'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y pcscd libpcsclite1 libnfc-bin proxmark3',
          'sudo systemctl enable --now pcscd',
        ],
        verifyCommand: 'nfc-list || pm3 --list',
        officialUrl: 'https://github.com/RfidResearchGroup/proxmark3',
        notes: 'For ACR122U with libnfc, blacklist pn533_usb so pcscd/libnfc can access the reader cleanly.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['pcsclite', 'ccid', 'libnfc'],
        kernelModules: ['cdc_acm'],
        installCommands: [
          'sudo pacman -Sy --needed pcsclite ccid libnfc',
          'sudo systemctl enable --now pcscd',
        ],
        verifyCommand: 'nfc-list',
        officialUrl: 'https://github.com/RfidResearchGroup/proxmark3',
        notes: 'Install ccid + pcsclite for ACR122U smartcard readers.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['ACS PC/SC Driver'],
        kernelModules: [],
        installCommands: ['Start-Process "https://www.acs.com.hk/en/driver/3/acr122u-usb-nfc-reader/"'],
        verifyCommand: 'Get-PnpDevice | Where-Object { $_.FriendlyName -match "ACR122|Proxmark|Smart Card" }',
        officialUrl: 'https://www.acs.com.hk/en/driver/3/acr122u-usb-nfc-reader/',
        notes: 'Proxmark3 uses inbox usbser.sys COM port; ACR122U uses ACS PC/SC driver.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: ['proxmark3'],
        kernelModules: [],
        installCommands: ['brew tap rfidresearchgroup/proxmark3 && brew install proxmark3'],
        verifyCommand: 'pm3 --list',
        officialUrl: 'https://github.com/RfidResearchGroup/proxmark3',
        notes: 'Official RfidResearchGroup Homebrew tap.',
      },
    },
  },
  {
    id: 'npcap-libpcap-capture',
    category: 'capture-layer',
    categoryLabel: 'Packet Capture',
    name: 'Npcap (Windows) / libpcap & tshark Capture Layer',
    chipset: 'OS Packet Capture Kernel Filter',
    vendor: 'Nmap Project / Wireshark Foundation',
    usbIds: [],
    commonAdapters: ['All External USB Wi-Fi, Ethernet & Loopback Capture Interfaces'],
    keywords: ['npcap', 'winpcap', 'libpcap', 'tshark', 'wireshark', 'tcpdump', 'dumpcap', 'packet capture'],
    capabilities: ['Raw Frame Capture', 'Wireshark / tshark / Nmap', 'Non-Root dumpcap Group'],
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['tshark', 'tcpdump', 'libpcap0.8'],
        kernelModules: ['af_packet'],
        installCommands: [
          'sudo apt-get update',
          'sudo apt-get install -y tshark tcpdump',
          'sudo usermod -aG wireshark "$USER"',
        ],
        verifyCommand: 'tshark -D',
        officialUrl: 'https://www.wireshark.org/download.html',
        notes: 'Grants non-root packet capture via dumpcap and wireshark group.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['wireshark-cli', 'tcpdump'],
        kernelModules: ['af_packet'],
        installCommands: [
          'sudo pacman -Sy --needed wireshark-cli tcpdump',
          'sudo usermod -aG wireshark "$USER"',
        ],
        verifyCommand: 'tshark -D',
        officialUrl: 'https://www.wireshark.org/download.html',
        notes: 'Includes tshark and dumpcap capabilities.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Npcap', 'Wireshark'],
        kernelModules: [],
        installCommands: [
          'winget install --id Insecure.Npcap -e',
          'winget install --id WiresharkFoundation.Wireshark -e',
        ],
        verifyCommand: 'Test-Path "C:\\Windows\\System32\\Npcap\\wpcap.dll"',
        officialUrl: 'https://npcap.com/#download',
        notes: 'Required on Windows 10/11 for Nmap, Wireshark, tshark, and PlatyPi live USB packet captures.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: ['wireshark'],
        kernelModules: [],
        installCommands: ['brew install --cask wireshark-chmodbpf'],
        verifyCommand: 'tshark -D',
        officialUrl: 'https://www.wireshark.org/download.html',
        notes: 'Installs ChmodBPF so non-root users can capture packets cleanly.',
      },
    },
  },
  {
    id: 'zadig-winusb-libusb',
    category: 'sdr-rf',
    categoryLabel: 'SDR & RF',
    name: 'Zadig WinUSB / libusbK Driver Binder (Windows)',
    chipset: 'Generic WinUSB / libusb0 / libusbK',
    vendor: 'Akeo / Microsoft WinUSB',
    usbIds: ['0bda:2838', '1d50:6089', '1d50:6002', '1d50:6018'],
    commonAdapters: ['RTL-SDR Blog V3/V4', 'HackRF One', 'Ubertooth One', 'Airspy / BladeRF / DFU Bootloaders'],
    keywords: ['zadig', 'winusb', 'libusb', 'libusbk', 'windows', 'sdr', 'rtlsdr', 'hackrf', 'ubertooth', 'dfu'],
    capabilities: ['Windows-Only Driver Binder', 'Replaces DVB-T Default', 'libusb Direct Access', 'Signed WinUSB'],
    windowsOnly: true,
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['libusb-1.0-0'],
        kernelModules: [],
        installCommands: ['sudo apt-get update && sudo apt-get install -y libusb-1.0-0 usbutils'],
        verifyCommand: 'lsusb',
        officialUrl: 'https://zadig.akeo.ie/',
        notes: 'Windows-only utility. On Linux/Pi 5, libusb works directly via udev rules without Zadig.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['libusb'],
        kernelModules: [],
        installCommands: ['sudo pacman -Sy --needed libusb usbutils'],
        verifyCommand: 'lsusb',
        officialUrl: 'https://zadig.akeo.ie/',
        notes: 'Windows-only utility; Arch uses libusb and udev rules natively.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Zadig', 'WinUSB'],
        kernelModules: [],
        installCommands: [
          'winget install --id akeo.ie.Zadig -e',
          'Start-Process "https://zadig.akeo.ie/"',
        ],
        verifyCommand: 'Get-PnpDevice | Where-Object { $_.Service -match "WinUSB|libusb" } | Format-Table Status,FriendlyName,Service',
        officialUrl: 'https://zadig.akeo.ie/',
        notes: 'Run Zadig as Administrator -> Options -> List All Devices -> pick Bulk-In Interface 0 / HackRF / Ubertooth -> Install WinUSB.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: ['libusb'],
        kernelModules: [],
        installCommands: ['brew install libusb'],
        verifyCommand: 'system_profiler SPUSBDataType',
        officialUrl: 'https://zadig.akeo.ie/',
        notes: 'Windows-only tool; macOS uses Homebrew libusb.',
      },
    },
  },
  {
    id: 'usbipd-win-wsl2',
    category: 'capture-layer',
    categoryLabel: 'Packet Capture',
    name: 'usbipd-win USB-to-WSL2 Passthrough Driver (Windows)',
    chipset: 'USB/IP Kernel Redirector (Windows -> WSL2)',
    vendor: 'dorssel / Microsoft WSL2',
    usbIds: [],
    commonAdapters: ['Any USB Wi-Fi, BLE, SDR, NFC, Serial or JTAG Adapter Attached to Windows'],
    keywords: ['usbipd', 'usbipd-win', 'wsl', 'wsl2', 'windows', 'passthrough', 'kali', 'usb', 'redirect'],
    capabilities: ['Windows-Only Driver', 'Raw Monitor Mode in WSL2', 'Attach Wi-Fi / SDR / Ubertooth'],
    windowsOnly: true,
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['usbutils', 'linux-tools-generic'],
        kernelModules: [],
        installCommands: ['sudo apt-get update && sudo apt-get install -y usbutils'],
        verifyCommand: 'lsusb',
        officialUrl: 'https://github.com/dorssel/usbipd-win',
        notes: 'Install usbipd-win on the Windows host, then attach devices into WSL2 Kali to see them in lsusb.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['usbutils'],
        kernelModules: [],
        installCommands: ['sudo pacman -Sy --needed usbutils'],
        verifyCommand: 'lsusb',
        officialUrl: 'https://github.com/dorssel/usbipd-win',
        notes: 'Host component runs on Windows 10/11 only.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['usbipd-win'],
        kernelModules: [],
        installCommands: [
          'winget install --id dorssel.usbipd-win -e',
          'usbipd list',
          '# Bind & attach example: usbipd bind --busid <BUSID>; usbipd attach --wsl --busid <BUSID>',
        ],
        verifyCommand: 'usbipd list',
        officialUrl: 'https://github.com/dorssel/usbipd-win',
        notes: 'Essential on Windows 10/11 for giving WSL2 Kali Linux direct USB access to Alfa Wi-Fi, Ubertooth, and Proxmark3.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['system_profiler SPUSBDataType'],
        verifyCommand: 'system_profiler SPUSBDataType',
        officialUrl: 'https://github.com/dorssel/usbipd-win',
        notes: 'Windows-only WSL2 USB passthrough driver.',
      },
    },
  },
  {
    id: 'stlink-cmsis-dap-jtag',
    category: 'serial-lora',
    categoryLabel: 'Serial / LoRa / JTAG',
    name: 'ST-Link V2/V3 & CMSIS-DAP Hardware Debugger',
    chipset: 'STM32 ST-Link / ARM CMSIS-DAP SWD',
    vendor: 'STMicroelectronics / ARM',
    usbIds: ['0483:3748', '0483:374b', '0483:374e', '0483:3754', '0d28:0204'],
    commonAdapters: ['ST-Link V2 USB Dongle', 'ST-Link V3SET', 'CMSIS-DAP Probe', 'Nucleo On-Board Debugger'],
    keywords: ['stlink', 'st-link', 'stm32', 'swd', 'jtag', 'cmsis-dap', 'openocd', 'debug', '0483:3748', 'windows'],
    capabilities: ['SWD / JTAG Flashing', 'OpenOCD Support', 'Firmware Dumping', 'Windows Signed Driver'],
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['stlink-tools', 'openocd'],
        kernelModules: [],
        installCommands: ['sudo apt-get update && sudo apt-get install -y stlink-tools openocd'],
        verifyCommand: 'st-info --probe',
        officialUrl: 'https://www.st.com/en/development-tools/stsw-link009.html',
        notes: 'Provides st-info, st-flash, and OpenOCD ST-Link udev access on Debian/Kali/Pi OS.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['stlink', 'openocd'],
        kernelModules: [],
        installCommands: ['sudo pacman -Sy --needed stlink openocd'],
        verifyCommand: 'st-info --probe',
        officialUrl: 'https://www.st.com/en/development-tools/stsw-link009.html',
        notes: 'Includes udev rules for non-root ST-Link debugging.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['STSW-LINK009 Signed WinUSB'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://www.st.com/en/development-tools/stsw-link009.html"',
          'if (Test-Path ".\\STSW-LINK009") { pnputil /add-driver ".\\STSW-LINK009\\*.inf" /subdirs /install } else { Write-Host "Extract STSW-LINK009 driver files into .\\STSW-LINK009 first." -ForegroundColor Yellow }',
        ],
        verifyCommand: 'Get-PnpDevice | Where-Object { $_.InstanceId -match "VID_0483|VID_0D28" }',
        officialUrl: 'https://www.st.com/en/development-tools/stsw-link009.html',
        notes: 'Official ST signed Windows 10/11 USB driver (STSW-LINK009) for STM32 CubeProgrammer & OpenOCD.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: ['stlink', 'openocd'],
        kernelModules: [],
        installCommands: ['brew install stlink openocd'],
        verifyCommand: 'st-info --probe',
        officialUrl: 'https://www.st.com/en/development-tools/stsw-link009.html',
        notes: 'Supported natively via Homebrew.',
      },
    },
  },
  {
    id: 'intel-ax210-bt-wifi-win',
    category: 'wifi',
    categoryLabel: 'USB Wi-Fi',
    name: 'Intel AX200 / AX210 / BE200 Wi-Fi 6E/7 & Bluetooth',
    chipset: 'Intel Wi-Fi 6E AX210 / Wi-Fi 7 BE200',
    vendor: 'Intel Corporation',
    usbIds: ['8087:0029', '8087:0032', '8087:0036'],
    pciIds: ['8086:2723', '8086:2725', '8086:272b'],
    commonAdapters: ['Intel AX200 M.2', 'Intel AX210 Wi-Fi 6E', 'Intel BE200 Wi-Fi 7', 'Mini-PC & Laptop Built-In Cards'],
    keywords: ['intel', 'ax200', 'ax210', 'be200', 'wifi 6e', 'wifi 7', 'iwlwifi', 'windows', 'bluetooth', '8086:2725'],
    capabilities: ['2.4 / 5 / 6 GHz', 'Bluetooth 5.3 / 5.4', 'Signed Windows NDIS + BT', 'In-Kernel iwlwifi'],
    inKernelSince: 'Linux 5.10 (iwlwifi)',
    requiresFirmware: true,
    osSpecs: {
      'kali-debian': {
        os: 'kali-debian',
        osLabel: 'Kali / Parrot / Debian',
        packages: ['firmware-iwlwifi', 'bluez'],
        kernelModules: ['iwlwifi', 'iwlmvm', 'btusb'],
        installCommands: [
          'sudo apt-get update && sudo apt-get install -y firmware-iwlwifi bluez',
          'sudo modprobe iwlwifi',
        ],
        verifyCommand: 'lsmod | grep iwlwifi && iw dev',
        officialUrl: 'https://www.intel.com/content/www/us/en/support/articles/000005511/wireless.html',
        notes: 'Supported in-kernel with firmware-iwlwifi for AX200/AX210.',
      },
      'arch-blackarch': {
        os: 'arch-blackarch',
        osLabel: 'Arch / BlackArch',
        packages: ['linux-firmware'],
        kernelModules: ['iwlwifi'],
        installCommands: ['sudo pacman -Sy --needed linux-firmware', 'sudo modprobe iwlwifi'],
        verifyCommand: 'lsmod | grep iwlwifi',
        officialUrl: 'https://www.intel.com/content/www/us/en/support/articles/000005511/wireless.html',
        notes: 'Supported out of the box with linux-firmware.',
      },
      windows: {
        os: 'windows',
        osLabel: 'Windows 10 / 11',
        packages: ['Intel Wireless Wi-Fi Driver', 'Intel Wireless Bluetooth'],
        kernelModules: [],
        installCommands: [
          'Start-Process "https://www.intel.com/content/www/us/en/download-center/home.html"',
          'Get-NetAdapter -Physical | Where-Object { $_.InterfaceDescription -match "Intel" }',
        ],
        verifyCommand: 'Get-PnpDevice -Class Net | Where-Object { $_.FriendlyName -match "Intel.*(AX200|AX210|BE200|Wi-Fi)" }',
        officialUrl: 'https://www.intel.com/content/www/us/en/download-center/home.html',
        notes: 'Official Intel PROSet/Wireless Wi-Fi & Bluetooth driver packs for Windows 10/11 PCs and mini-PCs.',
      },
      macos: {
        os: 'macos',
        osLabel: 'macOS',
        packages: [],
        kernelModules: [],
        installCommands: ['system_profiler SPAirPortDataType'],
        verifyCommand: 'system_profiler SPAirPortDataType',
        officialUrl: 'https://www.intel.com/content/www/us/en/support/articles/000005511/wireless.html',
        notes: 'Apple Silicon Macs use built-in Broadcom Wi-Fi; Intel Wi-Fi cards apply to Windows/Linux PCs.',
      },
    },
  },
];

export const EXTERNAL_ADAPTER_DRIVERS: ExternalAdapterDriver[] = RAW_EXTERNAL_ADAPTER_DRIVERS.map(
  (driver) => {
    const kali = driver.osSpecs['kali-debian'];
    const piOsSpec: DriverOsInstallSpec =
      driver.osSpecs['pi-os'] ?? buildPiOsSpec(driver.id, kali);
    return {
      ...driver,
      osSpecs: {
        ...driver.osSpecs,
        'pi-os': piOsSpec,
      } as Record<TargetOsId, DriverOsInstallSpec>,
    };
  }
);

export function getDriverById(driverId: string): ExternalAdapterDriver | undefined {
  return EXTERNAL_ADAPTER_DRIVERS.find((d) => d.id === driverId);
}

export function lookupExternalAdapterDrivers(params: {
  query?: string;
  category?: AdapterCategory | 'all';
  windowsOnly?: boolean;
}): ExternalAdapterDriver[] {
  const category = params.category ?? 'all';
  const rawQuery = (params.query ?? '').trim().toLowerCase();

  let pool =
    category === 'all'
      ? EXTERNAL_ADAPTER_DRIVERS
      : EXTERNAL_ADAPTER_DRIVERS.filter((d) => d.category === category);

  if (params.windowsOnly) {
    pool = pool.filter((d) => Boolean(d.windowsOnly));
  }

  if (!rawQuery) {
    return pool;
  }

  // Extract any VID:PID pairs (handles "0bda:8812", "VID_0BDA&PID_8812", "0x0bda 0x8812")
  const normalizedQuery = rawQuery
    .replace(/vid_([0-9a-f]{4})&pid_([0-9a-f]{4})/gi, '$1:$2')
    .replace(/0x([0-9a-f]{4})\s*[:,\s]\s*0x([0-9a-f]{4})/gi, '$1:$2');

  const extractedVidPids = normalizedQuery.match(/[0-9a-f]{4}:[0-9a-f]{4}/gi) ?? [];
  const tokens = normalizedQuery
    .replace(/0x/g, '')
    .split(/[\s,;|/()]+/)
    .filter((t) => t.length >= 2);

  const scored = pool
    .map((driver) => {
      let score = 0;
      const haystack = [
        driver.id,
        driver.name,
        driver.chipset,
        driver.vendor,
        driver.categoryLabel,
        ...driver.usbIds,
        ...driver.commonAdapters,
        ...driver.keywords,
        ...driver.capabilities,
      ]
        .join(' ')
        .toLowerCase();

      for (const vidPid of extractedVidPids) {
        if (driver.usbIds.includes(vidPid.toLowerCase())) {
          score += 25;
        }
      }

      for (const usbId of driver.usbIds) {
        if (normalizedQuery.includes(usbId.toLowerCase())) {
          score += 20;
        }
      }

      for (const kw of driver.keywords) {
        if (normalizedQuery.includes(kw.toLowerCase())) {
          score += 8;
        }
      }

      for (const token of tokens) {
        if (haystack.includes(token)) {
          score += 3;
        }
      }

      return { driver, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.driver);

  return scored;
}

export function diagnoseDetectedHardwareLines(params: {
  usbLines: string[];
  loadedModules: string[];
}): MatchedAdapterDiagnosis[] {
  const loadedSet = new Set(params.loadedModules.map((m) => m.trim().toLowerCase()).filter(Boolean));
  const diagnoses: MatchedAdapterDiagnosis[] = [];
  const seenDriverIds = new Set<string>();

  for (const rawLine of params.usbLines) {
    const line = rawLine.trim();
    if (!line) continue;
    const normalizedLine = line
      .toLowerCase()
      .replace(/vid_([0-9a-f]{4})&pid_([0-9a-f]{4})/gi, '$1:$2');

    for (const driver of EXTERNAL_ADAPTER_DRIVERS) {
      if (driver.windowsOnly || driver.usbIds.length === 0 || seenDriverIds.has(driver.id)) continue;
      const matchedId = driver.usbIds.find((id) => normalizedLine.includes(id.toLowerCase()));
      if (!matchedId) continue;

      seenDriverIds.add(driver.id);
      const linuxSpec = driver.osSpecs['kali-debian'];
      const expectedMods = linuxSpec.kernelModules;
      const loadedMods = expectedMods.filter((m) => loadedSet.has(m.toLowerCase()));
      const missingMods = expectedMods.filter((m) => !loadedSet.has(m.toLowerCase()));

      let status: MatchedAdapterDiagnosis['status'] = 'needs-verify';
      let summary = `Detected ${driver.name} (${matchedId}). Verify user-space package/udev setup.`;

      if (expectedMods.length > 0) {
        if (loadedMods.length > 0) {
          status = 'installed';
          summary = `Detected ${driver.name} (${matchedId}) with active kernel module (${loadedMods.join(', ')}).`;
        } else {
          status = 'missing-driver';
          summary = `Detected ${driver.name} (${matchedId}), but required kernel module (${expectedMods.join(' / ')}) is not loaded.`;
        }
      }

      diagnoses.push({
        driverId: driver.id,
        driverName: driver.name,
        category: driver.category,
        chipset: driver.chipset,
        matchedIdentifier: matchedId,
        detectedLine: line.slice(0, 180),
        status,
        loadedModules: loadedMods,
        missingModules: missingMods,
        summary,
      });
    }
  }

  return diagnoses;
}

export function buildDriverInstallScript(
  driver: ExternalAdapterDriver,
  targetOs: TargetOsId
): { filename: string; content: string } {
  const spec = driver.osSpecs[targetOs];
  const safeId = driver.id.replace(/[^a-z0-9_-]/gi, '_');

  if (targetOs === 'windows') {
    const lines = [
      `# PlatyPiOS External Adapter Driver Installer (Windows PowerShell)`,
      `# Adapter: ${driver.name}`,
      `# Chipset: ${driver.chipset}`,
      `# Official Source: ${spec.officialUrl}`,
      `Set-StrictMode -Version Latest`,
      `Write-Host "Installing / verifying ${driver.name}..." -ForegroundColor Cyan`,
      '',
      ...spec.installCommands,
      '',
      `Write-Host "Verification check:" -ForegroundColor Green`,
      spec.verifyCommand,
    ];
    return {
      filename: `platypi_install_${safeId}_windows.ps1`,
      content: `${lines.join('\r\n')}\r\n`,
    };
  }

  const lines = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `# PlatyPiOS External Adapter Driver Installer (${spec.osLabel})`,
    `# Adapter: ${driver.name}`,
    `# Chipset: ${driver.chipset}`,
    `# Official Source: ${spec.officialUrl}`,
    `echo "[PlatyPiOS] Configuring driver for ${driver.name}..."`,
    '',
    ...spec.installCommands,
    '',
    'echo "[PlatyPiOS] Verifying adapter & driver status..."',
    `${spec.verifyCommand} || true`,
    'echo "[PlatyPiOS] Done. Re-plug your external USB adapter if needed."',
  ];

  return {
    filename: `platypi_install_${safeId}_${targetOs}.sh`,
    content: `${lines.join('\n')}\n`,
  };
}
