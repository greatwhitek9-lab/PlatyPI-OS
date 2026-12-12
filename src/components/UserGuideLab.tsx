import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  HardDrive,
  Laptop,
  ShieldCheck,
  Smartphone,
  Terminal,
} from 'lucide-react';
import {
  buildSafeOriginUrl,
  downloadFromEndpoint,
  formatDownloadSize,
  getSafeWindowOrigin,
} from '../utils/browserDownload';
import {
  type AndroidBackendMode,
  DEFAULT_ANDROID_SHARED_URL,
} from '../utils/androidPackagingLogic';
import {
  type BaseInstallerOs,
  buildAndroidFlashLaunchCommand,
  detectVisitorBaseOs,
  INSTALLER_OS_CATALOG,
} from '../utils/singleFileInstallerLogic';
import { PWAInstallButton } from './PWAInstallButton';
import { VentoyAndOsMasterGuide } from './VentoyAndOsMasterGuide';

type GuideSectionFilter =
  | 'All'
  | 'Top Bar & USB'
  | 'Cockpit'
  | 'Radar & Sky'
  | 'Captures'
  | 'Audio & BLE'
  | 'Defense'
  | 'Script Studio';

interface ActionReferenceItem {
  area: Exclude<GuideSectionFilter, 'All'>;
  control: string;
  whatItDoes: string;
  ruleOrCooldown: string;
  howToUse: string;
}

const BUTTON_REFERENCE: ActionReferenceItem[] = [
  {
    area: 'Top Bar & USB',
    control: 'Touch / Touch ON (5" & 7" Pi Touch Display 2 + Android APK)',
    whatItDoes: 'Activates thumb-friendly 44–50px tap targets, swipeable bottom Touch Control Dock, 5" vs 7" Pi Touch Display 2 density presets, one-tap 6-Gotchi Quick Deck, Fullscreen kiosk toggle, and built-in On-Screen Virtual Keyboard (with QWERTY + 123/CMD macros).',
    ruleOrCooldown: 'Auto-scales for 5" (HiDPI) & 7" Raspberry Pi Touch Display 2 + Android APK · Manual toggle on any PC',
    howToUse: 'Tap Touch in the top bar or switch between 5" Pi Touch 2, 7" Pi Touch 2, and Auto right inside the Touch Quick Control Deck.',
  },
  {
    area: 'Top Bar & USB',
    control: 'Save to USB',
    whatItDoes: 'Exports all companion XP, evolution stages, gear, captures, checklist progress, and cooldowns into platypi_usb_snapshot.json.',
    ruleOrCooldown: 'Anytime · Resolves the USB Backup advisory once',
    howToUse: 'Click before unplugging your portable USB drive so your entire cockpit carries over to another Windows PC.',
  },
  {
    area: 'Top Bar & USB',
    control: 'Load USB Snapshot (Footer)',
    whatItDoes: 'Imports a previously exported platypi_usb_snapshot.json file and restores every companion and lab state.',
    ruleOrCooldown: 'Validates JSON structure safely before loading',
    howToUse: 'Click Load USB Snapshot in the footer and select your saved JSON file from your USB stick.',
  },
  {
    area: 'Top Bar & USB',
    control: 'Reset Cockpit (Footer)',
    whatItDoes: 'Clears local browser storage and resets all three Gotchis back to Stage 1 defaults.',
    ruleOrCooldown: 'Instant · Destructive to unsaved local progress',
    howToUse: 'Save to USB first if you want a backup, then click Reset Cockpit to start a fresh run.',
  },
  {
    area: 'Cockpit',
    control: 'Companion Switcher (Platygotchi / Koalagotchi / Gatorgotchi)',
    whatItDoes: 'Switches the active 3D stage, Tamagotchi vitals, evolution gates, skills, and gear loadout to the chosen Gotchi.',
    ruleOrCooldown: 'Each Gotchi tracks its own independent XP, Bond, Stage, and cooldowns',
    howToUse: 'Switch between companions to train all three toward their Stage 4 Aussie Kaiju forms.',
  },
  {
    area: 'Cockpit',
    control: 'Feed Snack',
    whatItDoes: 'Feeds your companion its favorite Aussie snack (+22 Energy, +8 Happiness, +4 Bond).',
    ruleOrCooldown: '30s cooldown · +8 XP (+4 XP if Energy >= 75%) · Locked when full',
    howToUse: 'Use after running skill drills when Energy drops below 75% to maximize recovery and XP.',
  },
  {
    area: 'Cockpit',
    control: 'Play & Spar',
    whatItDoes: 'Runs an interactive sparring animation (-14 Energy, +16 Happiness, +8 Bond).',
    ruleOrCooldown: '45s cooldown · +14 XP · Requires Energy >= 25%',
    howToUse: 'Best way to raise Companion Bond toward Stage 2 (55), Stage 3 (72), and Stage 4 Kaiju (90).',
  },
  {
    area: 'Cockpit',
    control: 'Rest',
    whatItDoes: 'Recharges companion stamina (+32 Energy, +5 Happiness, +2 Bond).',
    ruleOrCooldown: '40s cooldown · +5 XP · Unlocks only when Energy < 85%',
    howToUse: 'Use when your Gotchi is low on energy from skill execution drills.',
  },
  {
    area: 'Cockpit',
    control: 'Execute [Skill] (Live Skill Arena)',
    whatItDoes: 'Executes a domain-specific defensive drill, logs live speed/accuracy/outcome, and advances Skill Drills Passed.',
    ruleOrCooldown: '20s per-skill cooldown · 15–20 Energy · +20/+28 XP (50% XP if repeated back-to-back)',
    howToUse: 'Rotate through all three skills instead of repeating the same one to earn 100% XP and unlock evolution gates.',
  },
  {
    area: 'Cockpit',
    control: 'Evolve to Stage N',
    whatItDoes: 'Triggers the evolution ceremony, upgrading the 3D form (Base -> Apex -> Aussie Kaiju) and permanently boosting speed & accuracy.',
    ruleOrCooldown: 'Strictly locked until ALL stage gates (XP, Bond, Skill Drills, Tier 2 Gear) are met',
    howToUse: 'Track the Stage Requirements checklist directly above the button; once all checkmarks turn green, click to evolve.',
  },
  {
    area: 'Cockpit',
    control: 'Equip Gear (Optics / Core Rig / Utility Module)',
    whatItDoes: 'Equips unlocked Tier 1 or Tier 2 modules to boost Analysis, Wireless, Defense, and Power Rating.',
    ruleOrCooldown: 'Tier 2 unlocks at 220 / 420 / 750 XP · Required for Stage 3 (1+) and Stage 4 Kaiju (2+)',
    howToUse: 'Switch slot tabs and equip Tier 2 modules as soon as you hit their XP threshold.',
  },
  {
    area: 'Radar & Sky',
    control: '3D Live Signal Radar & ADS-B Skymaps (Zero Emulation)',
    whatItDoes: 'Plots strictly real detected signals: host Wi-Fi APs, Remote ID drones, Flock/ALPR cameras, body-cam telemetry, and live ADS-B helicopters & aircraft from airplanes.live, OpenSky, or local dump1090.',
    ruleOrCooldown: 'Zero fake/emulated targets · Uses your real GPS or custom lat/lon + OUI/UUID signature engine',
    howToUse: 'Click Use My Real GPS, Scan Live Wi-Fi / Cameras, Scan Live BLE / Remote ID, or Poll Live Helis & Aircraft to populate the 3D radar and global skymap.',
  },
  {
    area: 'Radar & Sky',
    control: 'HackRF One & RTL-SDR USB Adapter + Live Spectrum Waterfall',
    whatItDoes: 'Connects a Great Scott Gadgets HackRF One (1 MHz–6 GHz) or RTL-SDR Blog v3/v4 (500 kHz–1.766 GHz) over USB (WebUSB / hackrf_sweep / rtl_power) to capture and plot real RF dBm bins with zero emulation.',
    ruleOrCooldown: 'Receive-only lock enforced · Supports live hardware sweeps and real hackrf_sweep / rtl_power .csv imports',
    howToUse: 'Select HackRF One or RTL-SDR, click Connect (WebUSB) or Probe Local SDR Hardware, then click Run Live Hardware Sweep or Import Real SDR CSV.',
  },
  {
    area: 'Radar & Sky',
    control: 'Passive Wardrive Mode & WiGLE / Wardrift Uploads',
    whatItDoes: 'Logs strictly real geo-tagged Wi-Fi APs, BLE beacons, drones, and camera signatures using Live GPS or Heltec T114 L76K GNSS, exporting WiGLE v1.4 CSV / Wardrift JSON or relaying over LoRa mesh.',
    ruleOrCooldown: '+14 XP one-time per area · Set WIGLE_API_NAME/TOKEN or WARDRIFT_API_URL/KEY in .env',
    howToUse: 'Pick Live Browser GPS or Heltec T114 L76K GNSS, start logging on your portable USB machine, then export, upload, or relay sightings to the LoRa mesh.',
  },
  {
    area: 'Radar & Sky',
    control: 'Heltec T114 Meshtastic LoRa Mesh & Wardrive Relay',
    whatItDoes: 'Utilizes the Heltec T114 onboard Semtech SX1262 LoRa radio and L76K GNSS for multi-hop off-grid mesh messaging, node topology tracking, compact WD|... wardrive packet relays, and GeoJSON map exports.',
    ruleOrCooldown: '228-byte LoRa payload validation · Supports AU_915 / US_915 / EU_868 / NZ_865 & Web Serial',
    howToUse: 'Open Radar & Sky → Meshtastic Mesh, select your SX1262 region and modem preset, connect over USB-C or send messages/wardrive relays across channels, and export GeoJSON.',
  },
  {
    area: 'Captures',
    control: 'USB Wi-Fi Adapter Manager (Panda PAU0F / Alfa / TP-Link TL-WN722N)',
    whatItDoes: 'Binds a dedicated external USB Wi-Fi dongle for passive monitor or promiscuous listening while keeping your internal host Wi-Fi card isolated for normal OS connectivity.',
    ruleOrCooldown: 'Receive-only policy locked · Includes Windows Npcap & Linux/WSL2 driver commands',
    howToUse: 'Select or detect your USB adapter, pick Promiscuous or Passive Monitor + channel, copy the Windows/Linux setup commands, and collect or import .pcap files.',
  },
  {
    area: 'Captures',
    control: 'Import .pcap File & Download .pcap Binary',
    whatItDoes: 'Imports real Wireshark/tshark .pcap/.pcapng files into /captures/wifi (validating magic headers) or downloads genuine libpcap .pcap study files.',
    ruleOrCooldown: 'One-time discovery XP per unique adapter mode or imported file',
    howToUse: 'Capture passively with your external USB adapter, click Import .pcap File to inspect it in PlatyPi, or click Download .pcap Binary to open any trace in Wireshark.',
  },
  {
    area: 'Captures',
    control: 'Log Lab Sample to /captures',
    whatItDoes: 'Saves a new educational protocol trace (DoH, BLE HID, ADS-B) into the /captures directory.',
    ruleOrCooldown: '+15 XP one-time per unique sample template (0 XP on duplicates)',
    howToUse: 'Log samples to study frame anatomy, then select them in the directory table.',
  },
  {
    area: 'Captures',
    control: 'Export Formats Checkboxes & Export Selected Formats',
    whatItDoes: 'Downloads checked safe study formats (.txt Wireshark filter, .json log, .csv table, .md study report).',
    ruleOrCooldown: 'Unlimited exports · Safe educational formats only',
    howToUse: 'Check one or more formats (or Select All), inspect the live preview, and click Export.',
  },
  {
    area: 'Audio & BLE',
    control: 'Reference Sine Tones (250 / 440 / 1000 / 4000 Hz) & Stereo Balance',
    whatItDoes: 'Plays clean sine test tones through your OS default paired headphones, speakers, or car stereo.',
    ruleOrCooldown: '+12 XP one-time per unique frequency · Stereo & Gain sliders update live',
    howToUse: 'Click a frequency to verify L/R speaker alignment, then click Stop Tone Output when done.',
  },
  {
    area: 'Audio & BLE',
    control: 'Heltec Mesh Node T114 (Naughty Platypus) External BLE Adapter',
    whatItDoes: 'Connects a Nordic nRF52840 Heltec T114 over USB-C Web Serial / WebUSB as a dedicated external BLE 5.0 adapter (Naughty Platypus Serial Bridge, Nordic nRF Sniffer v4, or Zephyr hci_usb) while keeping host internal Bluetooth isolated.',
    ruleOrCooldown: 'Receive-only & authorized read-only GATT · Exports Wireshark DLT 256 .pcap to /captures/ble',
    howToUse: 'Select a firmware profile, choose CH 37/38/39 and 1M/2M/Coded-LR PHY, connect over USB-C or run a passive sweep, load any frame into the GATT Hex Decoder, or download a DLT 256 .pcap.',
  },
  {
    area: 'Audio & BLE',
    control: 'GATT UUID Explorer & Payload Hex Decoder',
    whatItDoes: 'Decodes standard Bluetooth SIG service UUIDs and raw hex bytes into UTF-8 text and decimal values.',
    ruleOrCooldown: 'Real-time local decoder · Zero network required',
    howToUse: 'Click Load into Decoder on any characteristic or Heltec T114 frame, or type space-separated hex bytes manually.',
  },
  {
    area: 'Defense',
    control: 'Mark Mitigated & Workstation Hardening Checklist',
    whatItDoes: 'Tracks verified defensive controls (WPA3, Unknown Tracker Alerts, DoH, Firewall profiles) and safety advisories.',
    ruleOrCooldown: '+18 XP per checklist item / +15 XP per advisory (strictly one-time—toggling off/on never double-pays)',
    howToUse: 'Verify each setting on your own Windows PC and phone, then check it off to raise readiness.',
  },
  {
    area: 'Defense',
    control: '2-User Wireless Security Training Mode (Mutual Opt-In)',
    whatItDoes: 'Runs Cooperative or Competitive defensive drills (Rogue APs, Synthetic PCAPs, Spoofing Indicators, Defensive Alerts, Incident Response) with timestamped audit logs and an Immediate Stop button.',
    ruleOrCooldown: 'Strictly blocked until BOTH operators check consent & opt in · +32 XP on completion',
    howToUse: 'Open Defense → 2-User Training Mode, confirm opt-in for both Operator A and Operator B, complete all 5 synthetic drills, or hit STOP SESSION IMMEDIATELY at any time.',
  },
  {
    area: 'Script Studio',
    control: 'Generate DuckyScript / GS / PowerShell / JSON + Speak Plain English',
    whatItDoes: 'Converts plain English (typed or spoken via browser mic) into safe DuckyScript macros, Google Apps Script (.gs), PowerShell, or structured JSON (.json) payloads.',
    ruleOrCooldown: 'Gemini: 30s XP cooldown (+18 XP) · Offline recipes: +10 XP one-time each',
    howToUse: 'Choose DuckyScript, GS (.gs), PowerShell, or JSON (.json), enter your goal, and click Generate.',
  },
  {
    area: 'Script Studio',
    control: 'Hybrid "Big AI" Router (Local llama.cpp :8080 ↔ Frontier Cloud)',
    whatItDoes: 'Automatically routes offline or sensitive target queries (private IPs, MACs, internal hosts) to your local llama.cpp server (127.0.0.1:8080) and routes heavy online defensive synthesis to your frontier cloud API, with a zero-dependency USB Python router (platypi_router.py) and LiteLLM config included.',
    ruleOrCooldown: 'Privacy lock strictly blocks sending sensitive target data to the cloud · Loopback-only local endpoints',
    howToUse: 'Pick Auto Hybrid, Local Only (:8080), or Cloud Heavy in Script Studio, toggle Sensitive Target Data when needed, or open USB Router Setup to download platypi_router.py / litellm_config.yaml.',
  },
  {
    area: 'Script Studio',
    control: 'Convert To / Copy / Download / Run Dry-Run Simulation',
    whatItDoes: 'Converts pasted scripts and payloads across DuckyScript, GS, PowerShell, and JSON, safety-lints every line or field, estimates timing, and prepares files for local Windows testing.',
    ruleOrCooldown: 'Unlimited dry-runs · Automatically blocks destructive or offensive syntax',
    howToUse: 'Paste or edit any script or JSON payload, run Dry-Run Simulation to verify 100% safety, then Copy or Download.',
  },
];

const WINDOWS_LAUNCH_SNIPPET = `# Flash drive root layout (PlatyPi-USB.zip):
#   PlatyPi.exe            <-- Windows 11 / 10 (double-click directly off USB)
#   PlatyPi-macOS.command  <-- Apple macOS (Intel & M-Series)
#   PlatyPi-Kali.run       <-- Kali Linux
#   PlatyPi-Parrot.run     <-- Parrot OS
#   PlatyPi-PiOS.run       <-- Raspberry Pi OS (Pi 4 / Pi 5)
#   PlatyPi-Termux.sh      <-- Android Termux
#   platypi_system/        <-- App runtime & .ventoyignore`;

const EVOLUTION_TABLE = [
  { stage: 'Stage 1 (Starter)', xp: '0 XP', bond: '0%', skills: '0', gear: '0 Tier 2', benefit: 'Baseline speed (~1.0x) and ~75% accuracy' },
  { stage: 'Stage 2 (Analyst / Engineer / Warden)', xp: '250 XP', bond: '55%', skills: '3 Passed', gear: '0 Tier 2', benefit: '+10 all stats · Faster parsing & ~84% accuracy' },
  { stage: 'Stage 3 (Apex Armored Form)', xp: '650 XP', bond: '72%', skills: '7 Passed', gear: '1 Tier 2', benefit: '3D Apex model · ~2x speed & ~93% accuracy' },
  { stage: 'Stage 4 (Aussie Kaiju Form)', xp: '1,250 XP', bond: '90%', skills: '12 Passed', gear: '2 Tier 2', benefit: '3D Aussie Kaiju · Up to 6x speed & 99.8% accuracy' },
];

const AREAS: GuideSectionFilter[] = [
  'All',
  'Top Bar & USB',
  'Cockpit',
  'Radar & Sky',
  'Captures',
  'Audio & BLE',
  'Defense',
  'Script Studio',
];

export const UserGuideLab: React.FC = () => {
  const detectedOs = useMemo<BaseInstallerOs>(() => {
    if (typeof navigator === 'undefined') return 'windows';
    return detectVisitorBaseOs(navigator.userAgent, navigator.platform);
  }, []);

  const [selectedOsId, setSelectedOsId] = useState<BaseInstallerOs>(detectedOs);
  const [selectedArea, setSelectedArea] = useState<GuideSectionFilter>('All');
  const [copiedLaunch, setCopiedLaunch] = useState(false);
  const [copiedFlashCmd, setCopiedFlashCmd] = useState(false);
  const [copiedDirectUrl, setCopiedDirectUrl] = useState(false);
  const [bundleStatus, setBundleStatus] = useState('');
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadingOs, setDownloadingOs] = useState<BaseInstallerOs | null>(null);
  const [installerStatus, setInstallerStatus] = useState('');
  const [copiedInstallerUrlId, setCopiedInstallerUrlId] = useState<BaseInstallerOs | null>(null);
  const [showAdvancedBundles, setShowAdvancedBundles] = useState(false);
  const [androidMode, setAndroidMode] = useState<AndroidBackendMode>('offline-static');
  const [apkStatus, setApkStatus] = useState('');
  const [isDownloadingApkKit, setIsDownloadingApkKit] = useState(false);
  const [isDownloadingApk, setIsDownloadingApk] = useState(false);
  const [copiedApkUrl, setCopiedApkUrl] = useState(false);
  const [copiedAutoUsbCmd, setCopiedAutoUsbCmd] = useState(false);
  const [isDownloadingMasterPkg, setIsDownloadingMasterPkg] = useState(false);
  const [copiedMasterUrl, setCopiedMasterUrl] = useState(false);
  const [masterPkgStatus, setMasterPkgStatus] = useState('');

  const activeOs = useMemo(
    () =>
      INSTALLER_OS_CATALOG.find((item) => item.id === selectedOsId) ??
      INSTALLER_OS_CATALOG[0],
    [selectedOsId]
  );

  const currentOrigin = getSafeWindowOrigin();
  const hostedOrigin =
    currentOrigin && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(currentOrigin)
      ? currentOrigin
      : DEFAULT_ANDROID_SHARED_URL;
  const effectiveFlashCommand = useMemo(
    () =>
      activeOs.id === 'android'
        ? buildAndroidFlashLaunchCommand(hostedOrigin)
        : activeOs.flashLaunchCommand,
    [activeOs, hostedOrigin]
  );
  const androidApkPath = `/api/android-apk?mode=${encodeURIComponent(androidMode)}${
    androidMode === 'hosted' ? `&serverUrl=${encodeURIComponent(hostedOrigin)}` : ''
  }`;
  const directApkUrl = buildSafeOriginUrl(androidApkPath, DEFAULT_ANDROID_SHARED_URL);
  const androidKitPath = `/api/android-apk-kit?mode=${encodeURIComponent(androidMode)}${
    androidMode === 'hosted' ? `&serverUrl=${encodeURIComponent(hostedOrigin)}` : ''
  }`;
  const directApkKitUrl = buildSafeOriginUrl(androidKitPath, DEFAULT_ANDROID_SHARED_URL);
  const universalAutoUsbCommand =
    "s=$(find /media /run/media /mnt /Volumes /storage ~/storage/downloads ~/Downloads -maxdepth 4 -type f -name 'Launch-PlatyPi.sh' 2>/dev/null | head -n1); [ -n \"$s\" ] && bash \"$s\" || echo 'Extract PlatyPi-USB.zip onto your flash drive first.'";

  const visibleButtons = useMemo(
    () =>
      selectedArea === 'All'
        ? BUTTON_REFERENCE
        : BUTTON_REFERENCE.filter((item) => item.area === selectedArea),
    [selectedArea]
  );

  const handleCopyLaunch = async () => {
    try {
      await navigator.clipboard.writeText(WINDOWS_LAUNCH_SNIPPET);
      setCopiedLaunch(true);
      window.setTimeout(() => setCopiedLaunch(false), 1800);
    } catch {
      setCopiedLaunch(false);
    }
  };

  const handleCopyFlashCommand = async () => {
    try {
      await navigator.clipboard.writeText(effectiveFlashCommand);
      setCopiedFlashCmd(true);
      window.setTimeout(() => setCopiedFlashCmd(false), 2000);
    } catch {
      setCopiedFlashCmd(false);
    }
  };

  const handleDownloadUsbBundle = async () => {
    setIsDownloading(true);
    setBundleStatus('Downloading PlatyPi-USB.zip via verified chunked transfer...');
    const result = await downloadFromEndpoint('/api/portable-bundle', 'PlatyPi-USB.zip', {
      onProgress: ({ loadedBytes, totalBytes, percent }) => {
        setBundleStatus(
          `Downloading PlatyPi-USB.zip: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
        );
      },
    });
    setIsDownloading(false);
    if (result.ok) {
      const sizeLabel = formatDownloadSize(result.bytes);
      setBundleStatus(
        `Verified valid PKZIP archive ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Extract onto your flash drive root and run PlatyPi.exe (Windows) or Launch-PlatyPi.sh — or tap Save in the Verified Downloads tray.`
      );
    } else {
      setBundleStatus(result.error);
    }
  };

  const handleCopyDirectUrl = async () => {
    try {
      await navigator.clipboard.writeText(directBundleUrl);
      setCopiedDirectUrl(true);
      setBundleStatus(
        'Copied localhost/LAN PlatyPi-USB.zip URL. Inside the hosted AI Studio preview, always use the Download button above (opening /api links directly in a new tab returns a preview proxy cookie page).'
      );
      window.setTimeout(() => setCopiedDirectUrl(false), 2400);
    } catch {
      setBundleStatus('Use the Download PlatyPi-USB.zip button above inside the preview.');
    }
  };

  const handleDownloadAndroidKit = async () => {
    setIsDownloadingApkKit(true);
    setApkStatus('Downloading PlatyPi-Android-APK-Kit.zip via verified chunked transfer...');
    const result = await downloadFromEndpoint(androidKitPath, 'PlatyPi-Android-APK-Kit.zip', {
      onProgress: ({ loadedBytes, totalBytes, percent }) => {
        setApkStatus(
          `Downloading PlatyPi-Android-APK-Kit.zip: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
        );
      },
    });
    setIsDownloadingApkKit(false);
    if (result.ok) {
      const sizeLabel = formatDownloadSize(result.bytes);
      setApkStatus(
        `Verified valid PKZIP archive ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Extract to build PlatyPi-debug.apk via Gradle/Android Studio or GitHub Actions.`
      );
    } else {
      setApkStatus(result.error);
    }
  };

  const handleCopyApkUrl = async () => {
    try {
      await navigator.clipboard.writeText(directApkKitUrl);
      setCopiedApkUrl(true);
      setApkStatus(
        'Copied localhost/LAN APK Kit URL. Inside the hosted preview, use the Download button above to get the verified .zip archive.'
      );
      window.setTimeout(() => setCopiedApkUrl(false), 2400);
    } catch {
      setApkStatus('Use the Source Kit (.zip) Download button above inside the preview.');
    }
  };

  const handleDownloadSingleInstaller = async (osId: BaseInstallerOs, filename: string) => {
    setDownloadingOs(osId);
    setInstallerStatus(`Downloading ${filename} via verified transfer...`);
    const result = await downloadFromEndpoint(`/api/installer/${osId}`, filename);
    setDownloadingOs(null);
    if (result.ok) {
      const sizeLabel = formatDownloadSize(result.bytes);
      setInstallerStatus(
        `Verified and saved ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Copy it onto your flash drive and run it directly over ${activeOs.name}.`
      );
    } else {
      setInstallerStatus(result.error);
    }
  };

  const directBundleUrl = buildSafeOriginUrl('/api/portable-bundle', DEFAULT_ANDROID_SHARED_URL);
  const directMasterPkgUrl = buildSafeOriginUrl('/api/ventoy-master-pkg', DEFAULT_ANDROID_SHARED_URL);

  const handleDownloadVentoyMasterPkg = async () => {
    setIsDownloadingMasterPkg(true);
    setMasterPkgStatus(
      'Preparing authenticated chunked download for PlatyPi-Ventoy-Master-Pkg.zip (verified PKZIP header, zero cookie redirects)...'
    );
    const result = await downloadFromEndpoint(
      '/api/ventoy-master-pkg',
      'PlatyPi-Ventoy-Master-Pkg.zip',
      {
        onProgress: ({ loadedBytes, totalBytes, percent }) => {
          setMasterPkgStatus(
            `Downloading PlatyPi-Ventoy-Master-Pkg.zip: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
          );
        },
      }
    );
    setIsDownloadingMasterPkg(false);
    if (result.ok) {
      const sizeLabel = formatDownloadSize(result.bytes);
      setMasterPkgStatus(
        `Verified valid PKZIP archive ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Extract onto your Ventoy USB drive (/PlatyPi/) — or tap Save ${result.filename} in the Verified Downloads tray.`
      );
    } else {
      setMasterPkgStatus(result.error);
    }
  };

  const handleCopyMasterUrl = async () => {
    try {
      await navigator.clipboard.writeText(directMasterPkgUrl);
      setCopiedMasterUrl(true);
      setMasterPkgStatus(
        'Copied localhost/LAN PlatyPi-Ventoy-Master-Pkg.zip endpoint. Inside the AI Studio preview, always click the teal Download button above (opening /api links directly in a new tab triggers a preview proxy cookie page).'
      );
      window.setTimeout(() => setCopiedMasterUrl(false), 2400);
    } catch {
      setMasterPkgStatus(
        'Click the teal Download Ventoy Master Pkg button above inside the preview for verified chunked download.'
      );
    }
  };

  const handleDownloadDirectApk = async () => {
    setIsDownloadingApk(true);
    setInstallerStatus('Downloading signed 100% local offline PlatyPi.apk with compiled CSS & embedded assets...');
    const result = await downloadFromEndpoint(androidApkPath, 'PlatyPi.apk', {
      onProgress: ({ loadedBytes, totalBytes, percent }) => {
        setInstallerStatus(
          `Downloading PlatyPi.apk: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
        );
      },
    });
    setIsDownloadingApk(false);
    if (result.ok) {
      const sizeLabel = formatDownloadSize(result.bytes);
      setInstallerStatus(
        `Verified valid APK package ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Tap PlatyPi.apk on Android to install (or tap Save PlatyPi.apk in the Verified Downloads tray).`
      );
    } else {
      setInstallerStatus(result.error);
    }
  };

  const handleCopyAutoUsbCommand = async () => {
    try {
      await navigator.clipboard.writeText(universalAutoUsbCommand);
      setCopiedAutoUsbCmd(true);
      setBundleStatus('Copied universal Launch-PlatyPi.sh flash-drive command! Detects Linux, macOS, and Android Termux automatically.');
      window.setTimeout(() => setCopiedAutoUsbCmd(false), 2200);
    } catch {
      setBundleStatus('Copy failed — run bash Launch-PlatyPi.sh from your extracted flash drive.');
    }
  };

  const handleCopySingleInstallerUrl = async (osId: BaseInstallerOs) => {
    const url =
      osId === 'android'
        ? directApkUrl
        : buildSafeOriginUrl(`/api/installer/${osId}`, DEFAULT_ANDROID_SHARED_URL);
    const labelName = osId === 'android' ? 'PlatyPi.apk' : activeOs.filename;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInstallerUrlId(osId);
      setInstallerStatus(`Copied browser download URL for ${labelName}. Paste it into your web browser address bar to download.`);
      window.setTimeout(() => setCopiedInstallerUrlId(null), 2600);
    } catch {
      setInstallerStatus(`Open ${url} in your web browser address bar to download ${labelName}.`);
    }
  };

const FIRMWARE_LOGO_URL = '/src/assets/images/platypi_firmware_logo_1796663874803.jpg';

  return (
    <section aria-label="PlatyPi Flash Drive Launchers and Field Manual" className="space-y-7">
      {/* Header */}
      <div className="border-b border-[#222D3A] pb-5 space-y-1.5">
        <p className="text-xs font-mono text-[#14B8A6]">
          Flash Drive Launchers · Windows 11 · macOS · Kali · Parrot · Pi OS · Android
        </p>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#F8FAFC]">
          Launch PlatyPi from Your Flash Drive
        </h1>
        <p className="text-sm text-[#9FB0C3] max-w-3xl leading-relaxed">
          Pick your computer or phone below to download <strong className="text-[#EDF2F7]">one file</strong> for your flash drive and copy <strong className="text-[#EDF2F7]">one launch command</strong> that runs PlatyPi straight over the host OS.
        </p>
      </div>

      {/* Official Firmware Crest Showcase (Newborn -> Mid-Evolve -> Kaiju Gotchis) */}
      <div
        data-testid="firmware-logo-showcase"
        className="bg-[#0B0F14] border border-[#24303D] rounded-xl p-5 flex flex-col sm:flex-row items-center justify-between gap-5"
      >
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-xl overflow-hidden border border-[#14B8A6]/40 bg-[#090C10] shrink-0">
            <img
              src={FIRMWARE_LOGO_URL}
              alt="Official PlatyPi Firmware Crest showing newborn Platygotchi hatchling, mid-evolved tactical Koalagotchi, and fully armored Gatorgotchi Kaiju"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="space-y-1.5 text-center sm:text-left">
            <p className="text-xs font-mono text-[#5EEAD4]">
              Official Firmware Identity · Gotchi Evolution Triad
            </p>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
              PlatyPi Firmware Crest
            </h2>
            <p className="text-xs text-[#9FB0C3] max-w-xl leading-relaxed">
              Features all three Aussie cyber companions across their progression path: newborn <strong className="text-[#E2E8F0]">Platygotchi</strong> hatching from a circuit egg, mid-evolve tactical <strong className="text-[#E2E8F0]">Koalagotchi</strong>, and fully armored <strong className="text-[#E2E8F0]">Gatorgotchi Kaiju</strong>.
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="download-firmware-logo"
          onClick={async () => {
            setInstallerStatus('Downloading PlatyPi-Firmware-Logo.jpg...');
            const res = await downloadFromEndpoint('/api/firmware-logo', 'PlatyPi-Firmware-Logo.jpg');
            if (res.ok) {
              const sizeLabel = formatDownloadSize(res.bytes);
              setInstallerStatus(
                `Downloading ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''}.`
              );
            } else {
              setInstallerStatus(res.error);
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border border-[#14B8A6]/60 bg-[#0B1C1B] hover:bg-[#112A28] text-[#5EEAD4] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Download Firmware Logo</span>
        </button>
      </div>

      {/* Focused 1-File & 1-Command Per-OS Launcher Stage */}
      <div data-testid="one-click-installers" className="space-y-4">
        {/* OS Segmented Tabs */}
        <div
          role="tablist"
          aria-label="Target operating system"
          data-testid="os-selector-tabs"
          className="flex flex-wrap gap-1.5 p-1.5 bg-[#0D1218] border border-[#24303D] rounded-xl"
        >
          {INSTALLER_OS_CATALOG.map((item) => {
            const selected = item.id === activeOs.id;
            const isThisDevice = item.id === detectedOs;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                data-testid={`os-tab-${item.id}`}
                onClick={() => setSelectedOsId(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  selected
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-[#F8FAFC] hover:bg-[#161E28]'
                }`}
              >
                {item.id === 'android' ? (
                  <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Laptop className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{item.shortLabel}</span>
                {isThisDevice && (
                  <span
                    className={`text-[10px] font-mono ${
                      selected ? 'text-white/90' : 'text-[#5EEAD4]'
                    }`}
                  >
                    · This PC
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Single Focal Action Card */}
        <div
          data-testid="active-os-panel"
          className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-6"
        >
          {/* Step 1: Single Executable File Download */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-mono text-[#5EEAD4]">
                <span>{activeOs.badge}</span>
                <span aria-hidden="true">·</span>
                <span>{activeOs.filename}</span>
              </div>
              <h2 className="text-xl font-display font-bold text-[#F8FAFC]">{activeOs.name}</h2>
              <p className="text-sm font-medium text-[#E2E8F0]">{activeOs.subtitle}</p>
              <p className="text-xs text-[#9FB0C3] leading-relaxed">{activeOs.runHint}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {activeOs.id === 'android' && (
                <>
                  <button
                    type="button"
                    disabled={isDownloadingApk}
                    data-testid="download-android-apk"
                    onClick={() => void handleDownloadDirectApk()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-xs font-bold bg-[#14B8A6] hover:bg-[#0D9488] text-[#051412] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isDownloadingApk ? 'Packaging APK...' : 'Download PlatyPi.apk'}</span>
                  </button>
                  <PWAInstallButton />
                </>
              )}
              <button
                type="button"
                disabled={downloadingOs === activeOs.id}
                data-testid={`download-installer-${activeOs.id}`}
                onClick={() => void handleDownloadSingleInstaller(activeOs.id, activeOs.filename)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-xs font-bold bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {downloadingOs === activeOs.id ? 'Packaging...' : activeOs.buttonLabel}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopySingleInstallerUrl(activeOs.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-3 rounded-lg text-xs font-medium border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap shrink-0"
              >
                {copiedInstallerUrlId === activeOs.id ? (
                  <Check className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#9FB0C3]" aria-hidden="true" />
                )}
                <span>{copiedInstallerUrlId === activeOs.id ? 'Copied Browser URL' : 'Copy Browser URL'}</span>
              </button>
            </div>
          </div>

          {activeOs.id === 'android' && (
            <div className="border-t border-[#222D3A] pt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono text-[#8A9DB2]">APK Launch Mode:</span>
                {(
                  [
                    { id: 'offline-static', label: '100% Local Offline App (Recommended)' },
                    { id: 'termux-local', label: 'Termux Local (:3000)' },
                    { id: 'hosted', label: 'Hosted Web Link' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAndroidMode(opt.id)}
                    className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
                      androidMode === opt.id
                        ? 'border-[#14B8A6] bg-[#0B1C1B] text-[#5EEAD4]'
                        : 'border-[#24303D] bg-[#090D12] text-[#9FB0C3] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-mono text-[#5EEAD4]">
                Runs 100% locally on-device · Auto-rebuilt on every fix &amp; update
              </span>
            </div>
          )}

          {activeOs.id === 'pios' && (
            <div
              data-testid="rpi-sd-image-panel"
              className="border-t border-[#222D3A] pt-5 space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-xl bg-[#090D12] border border-[#14B8A6]/40">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono text-[#14B8A6] uppercase tracking-wider">
                      Raspberry Pi Imager (Pi Flasher) · Unified 64-bit arm64
                    </span>
                    <span className="text-[11px] font-mono text-[#FDBA74]">
                      Pi 5 &amp; Pi 4 Bootable SD Card
                    </span>
                  </div>
                  <h4 className="text-sm font-display font-bold text-[#F8FAFC]">
                    Flash &amp; Boot PlatyPi OS Directly from SD Card (Pi 5 &amp; Pi 4)
                  </h4>
                  <p className="text-xs text-[#9FB0C3] max-w-2xl leading-relaxed">
                    Insert the flashed SD card into your Raspberry Pi 5 or Pi 4 and power on: PlatyPi automatically provisions Node.js, BlueZ + external USB Wi-Fi/BLE adapter drivers, Heltec T114 v2 <code className="font-mono text-[#CBD5E1]">udev</code> rules (<code className="font-mono text-[#CBD5E1]">/dev/platypi-t114</code>), <code className="font-mono text-[#CBD5E1]">platypi.service</code> on port 3000, and Chromium Kiosk autostart.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="download-rpi-sd-kit"
                    onClick={async () => {
                      setBundleStatus('Downloading PlatyPi-Pi4-Pi5-SD-Kit.zip via verified chunked transfer...');
                      const res = await downloadFromEndpoint('/api/rpi-sd-kit', 'PlatyPi-Pi4-Pi5-SD-Kit.zip', {
                        onProgress: ({ loadedBytes, totalBytes, percent }) => {
                          setBundleStatus(
                            `Downloading PlatyPi-Pi4-Pi5-SD-Kit.zip: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
                          );
                        },
                      });
                      if (res.ok) {
                        const sizeLabel = formatDownloadSize(res.bytes);
                        setBundleStatus(
                          `Verified valid PKZIP archive ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''} for Raspberry Pi 5 & Pi 4 SD cards (also available in Verified Downloads tray).`
                        );
                      } else {
                        setBundleStatus(res.error);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#061217] whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Download Pi 5 / Pi 4 SD Kit (.zip)</span>
                  </button>
                  <button
                    type="button"
                    data-testid="download-rpi-imager-manifest"
                    onClick={async () => {
                      setBundleStatus('Downloading Raspberry Pi Imager manifest...');
                      const res = await downloadFromEndpoint(
                        '/api/rpi-imager-manifest?download=1',
                        'platypi-rpi-imager.json'
                      );
                      if (res.ok) {
                        const sizeLabel = formatDownloadSize(res.bytes);
                        setBundleStatus(
                          `Downloading ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''} for Raspberry Pi Imager.`
                        );
                      } else {
                        setBundleStatus(res.error);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                    <span>Pi Imager JSON</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-lg bg-[#090D12] border border-[#222D3A] space-y-1.5">
                  <p className="font-semibold text-[#F8FAFC]">
                    Method A · Instant SD Card Overlay (Fastest)
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-[#9FB0C3] leading-relaxed">
                    <li>
                      Open <strong className="text-[#E2E8F0]">Raspberry Pi Imager</strong> → select <strong className="text-[#E2E8F0]">Pi 5</strong> or <strong className="text-[#E2E8F0]">Pi 4</strong> → flash <strong className="text-[#E2E8F0]">Raspberry Pi OS (64-bit)</strong> to your microSD card.
                    </li>
                    <li>
                      Extract <code className="font-mono text-[#5EEAD4]">PlatyPi-Pi4-Pi5-SD-Kit.zip</code> and run <code className="font-mono text-[#5EEAD4]">flash-sd-overlay.ps1</code> (Windows) or <code className="font-mono text-[#5EEAD4]">flash-sd-overlay.sh</code> (Linux/macOS) targeting the SD <code className="font-mono text-[#CBD5E1]">bootfs</code> drive.
                    </li>
                    <li>
                      Eject, insert into your Pi 5 or Pi 4, and power on — PlatyPi boots straight into the workspace.
                    </li>
                  </ol>
                </div>

                <div className="p-3.5 rounded-lg bg-[#090D12] border border-[#222D3A] space-y-1.5">
                  <p className="font-semibold text-[#F8FAFC]">
                    Method B · Standalone <code className="font-mono text-[#5EEAD4]">.img.xz</code> for Pi Flasher
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-[#9FB0C3] leading-relaxed">
                    <li>
                      Run <code className="font-mono text-[#5EEAD4]">sudo bash build-platypi-rpi-image.sh</code> on Linux/WSL2 (or trigger the included GitHub Actions <code className="font-mono text-[#CBD5E1]">build-rpi-sd-image.yml</code> release job).
                    </li>
                    <li>
                      Output: unified <code className="font-mono text-[#5EEAD4]">PlatyPi-OS-RPi4-RPi5-arm64.img.xz</code> + <code className="font-mono text-[#CBD5E1]">platypi-rpi-imager.json</code>.
                    </li>
                    <li>
                      In Raspberry Pi Imager, choose <strong className="text-[#E2E8F0]">Use custom</strong> (or launch with <code className="font-mono text-[#CBD5E1]">--repo platypi-rpi-imager.json</code>) and flash straight to SD.
                    </li>
                  </ol>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: One Single Command to Launch from Flash Drive */}
          <div className="border-t border-[#222D3A] pt-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <span className="text-xs font-semibold text-[#F8FAFC]">
                  Single Flash-Drive Launch Command ({activeOs.shortLabel})
                </span>
              </div>
              <button
                type="button"
                data-testid="copy-flash-command"
                onClick={() => void handleCopyFlashCommand()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7] whitespace-nowrap shrink-0"
              >
                {copiedFlashCmd ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#9FB0C3]" aria-hidden="true" />
                    <span>Copy Command</span>
                  </>
                )}
              </button>
            </div>
            <pre
              data-testid="flash-launch-command"
              className="p-3.5 rounded-lg bg-[#090D12] border border-[#222D3A] text-[#5EEAD4] font-mono text-xs whitespace-pre-wrap break-words select-all leading-relaxed"
            >
              <code>{effectiveFlashCommand}</code>
            </pre>
          </div>

          {/* Quiet footer strip for packing ALL OS pre-built releases + auto-OS puller onto one flash drive */}
          <div className="border-t border-[#222D3A] pt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
            <p className="text-[#9FB0C3] inline-flex items-center gap-2">
              <HardDrive className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" aria-hidden="true" />
              <span>
                Flash Drive Release Pack: includes <code className="font-mono text-[#CBD5E1]">PlatyPi.apk</code> + <code className="font-mono text-[#CBD5E1]">PlatyPi.exe</code> + Mac/Kali/Parrot/PiOS/Termux + <code className="font-mono text-[#CBD5E1]">Launch-PlatyPi.sh</code> (auto-pulls the right build for the host OS).
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="copy-auto-usb-command"
                onClick={() => void handleCopyAutoUsbCommand()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap shrink-0"
              >
                {copiedAutoUsbCmd ? (
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#9FB0C3]" aria-hidden="true" />
                )}
                <span>{copiedAutoUsbCmd ? 'Copied Auto-Launch' : 'Copy Auto-Launch USB'}</span>
              </button>
              <button
                type="button"
                disabled={isDownloading}
                data-testid="download-all-os-usb"
                onClick={() => void handleDownloadUsbBundle()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                <span>{isDownloading ? 'Packaging USB Bundle...' : 'Download All-OS USB (.zip)'}</span>
              </button>
            </div>
          </div>
        </div>

        {(installerStatus || bundleStatus) && (
          <p
            role="status"
            data-testid="installer-status-banner"
            className="text-xs font-mono text-[#5EEAD4] bg-[#0B1C1B]/60 border border-[#14B8A6]/40 rounded-lg px-4 py-2.5"
          >
            {installerStatus || bundleStatus}
          </p>
        )}
      </div>

      {/* Complete Ventoy Master Package (All OS Launchers, APK, ZIPs, Images & Checksums) */}
      <div
        data-testid="ventoy-master-pkg-card"
        className="bg-[#0D131A] border border-[#14B8A6]/50 rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#5EEAD4]">
              <span>Master All-in-One Ventoy Archive</span>
              <span aria-hidden="true">·</span>
              <span>PlatyPi-Ventoy-Master-Pkg.zip</span>
              <span aria-hidden="true">·</span>
              <span>Signed &amp; SHA-256 Verified</span>
            </div>
            <h2 className="text-lg sm:text-xl font-display font-bold text-[#F8FAFC]">
              Complete Ventoy Master Package
            </h2>
            <p className="text-xs text-[#CBD5E1] leading-relaxed">
              One master archive bundling every critical PlatyPi file in one verified chunked download: all 6 OS installers (<code className="font-mono text-[#5EEAD4]">PlatyPi.exe</code>, Mac, Kali, Parrot, Pi OS, Termux), 100% offline <code className="font-mono text-[#5EEAD4]">PlatyPi.apk</code>, full portable USB runtime (<code className="font-mono text-[#CBD5E1]">platypi_system/</code>), <code className="font-mono text-[#CBD5E1]">PlatyPi-Pi4-Pi5-SD-Kit.zip</code>, <code className="font-mono text-[#CBD5E1]">PlatyPi-Android-APK-Kit.zip</code>, <code className="font-mono text-[#CBD5E1]">platypi-rpi-imager.json</code>, all 3D Gotchi &amp; icon images, <code className="font-mono text-[#CBD5E1]">platypi-vault.sh</code>, <code className="font-mono text-[#CBD5E1]">ventoy/ventoy.json</code>, and <code className="font-mono text-[#CBD5E1]">SHA256SUMS.txt</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isDownloadingMasterPkg}
              data-testid="download-ventoy-master-pkg"
              onClick={() => void handleDownloadVentoyMasterPkg()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-xs font-bold bg-[#14B8A6] hover:bg-[#0D9488] text-[#051412] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isDownloadingMasterPkg ? 'Downloading Chunks...' : 'Download Ventoy Master Pkg (.zip)'}
              </span>
            </button>
            <button
              type="button"
              data-testid="copy-ventoy-master-url"
              onClick={() => void handleCopyMasterUrl()}
              className="inline-flex items-center gap-1.5 px-3.5 py-3 rounded-lg text-xs font-medium border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap shrink-0"
            >
              {copiedMasterUrl ? (
                <Check className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#9FB0C3]" aria-hidden="true" />
              )}
              <span>{copiedMasterUrl ? 'Copied Master URL' : 'Copy Direct URL'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 text-xs">
          <div className="rounded-lg border border-[#222D3A] bg-[#090D12] px-3.5 py-2.5">
            <div className="font-mono text-[11px] text-[#5EEAD4]">Root &amp; Ventoy</div>
            <div className="mt-0.5 text-[#CBD5E1]">All 6 OS installers, PlatyPi.apk, Launch-PlatyPi.*, &amp; ventoy.json</div>
          </div>
          <div className="rounded-lg border border-[#222D3A] bg-[#090D12] px-3.5 py-2.5">
            <div className="font-mono text-[11px] text-[#5EEAD4]">downloads/ Kits</div>
            <div className="mt-0.5 text-[#CBD5E1]">Pi 4/5 SD Kit, Android APK &amp; Gradle Kit, Pi Imager JSON</div>
          </div>
          <div className="rounded-lg border border-[#222D3A] bg-[#090D12] px-3.5 py-2.5">
            <div className="font-mono text-[11px] text-[#5EEAD4]">images/ &amp; Assets</div>
            <div className="mt-0.5 text-[#CBD5E1]">All 3D Gotchi JPEGs, Firmware Crest &amp; OS icons</div>
          </div>
          <div className="rounded-lg border border-[#222D3A] bg-[#090D12] px-3.5 py-2.5">
            <div className="font-mono text-[11px] text-[#5EEAD4]">AI Vault &amp; Integrity</div>
            <div className="mt-0.5 text-[#CBD5E1]">platypi_system/, platypi-vault.sh &amp; SHA256SUMS.txt</div>
          </div>
        </div>

        {masterPkgStatus && (
          <p
            role="status"
            data-testid="ventoy-master-status-banner"
            className="text-xs font-mono text-[#5EEAD4] bg-[#0B1C1B]/60 border border-[#14B8A6]/40 rounded-lg px-4 py-2.5"
          >
            {masterPkgStatus}
          </p>
        )}
      </div>

      {/* Exhaustive Ventoy Multi-OS Stick Builder & Per-OS Run/Install Playbooks */}
      <VentoyAndOsMasterGuide />

      {/* Collapsible Power-User Bundles (Ventoy Config & Android Studio APK Project Kit) */}
      <div className="bg-[#11161D] border border-[#24303D] rounded-xl overflow-hidden">
        <button
          type="button"
          data-testid="toggle-advanced-bundles"
          aria-expanded={showAdvancedBundles}
          onClick={() => setShowAdvancedBundles((v) => !v)}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#161E28] transition-colors"
        >
          <div>
            <p className="text-sm font-display font-semibold text-[#F8FAFC]">
              Advanced: Multi-OS Ventoy USB Drive &amp; Android Studio APK Project Kit
            </p>
            <p className="text-xs text-[#9FB0C3] mt-0.5">
              Optional raw ZIP bundles (<code className="font-mono text-[#CBD5E1]">PlatyPi-USB.zip</code>, <code className="font-mono text-[#CBD5E1]">ventoy.json</code>, and Capacitor/Gradle <code className="font-mono text-[#CBD5E1]">.apk</code> source kit) for flash drive or Android Studio builds.
            </p>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[#9FB0C3] shrink-0 transition-transform ${
              showAdvancedBundles ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showAdvancedBundles && (
          <div className="border-t border-[#222D3A] p-5 sm:p-6 space-y-6">
            {/* Portable USB Bundle Card */}
            <div
              data-testid="portable-usb-download-card"
              className="bg-[#0B1C1B]/65 border border-[#14B8A6]/50 rounded-xl p-5 space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-mono text-[#14B8A6]">
                    Ventoy Multi-OS Flash Drive Archive
                  </p>
                  <h3 className="text-base font-display font-bold text-[#F8FAFC]">
                    Ventoy 5-OS Flash Drive Bundle (PlatyPi-USB.zip)
                  </h3>
                  <p className="text-xs text-[#CBD5E1] max-w-2xl leading-relaxed">
                    Unzip into <code className="font-mono text-[#5EEAD4]">/PlatyPi/</code> alongside your live ISOs on a Ventoy exFAT drive. Includes <code className="font-mono text-[#5EEAD4]">platypi_system/.ventoyignore</code> so Ventoy keeps your boot menu clean.
                  </p>
                  {bundleStatus && (
                    <p role="status" className="text-xs font-mono text-[#5EEAD4] pt-1">
                      {bundleStatus}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() => void handleDownloadUsbBundle()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold bg-[#E65C2E] hover:bg-[#D14D20] text-white disabled:opacity-60 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    {isDownloading ? 'Packaging PlatyPi-USB.zip...' : 'Download PlatyPi-USB.zip'}
                  </button>
                  <button
                    type="button"
                    data-testid="download-advanced-ventoy-json"
                    onClick={async () => {
                      setBundleStatus('Downloading ventoy.json...');
                      const res = await downloadFromEndpoint('/api/portable-launcher?format=ventoy', 'ventoy.json');
                      setBundleStatus(
                        res.ok
                          ? 'Downloading ventoy.json — place inside /ventoy/ventoy.json on your Ventoy stick.'
                          : res.error
                      );
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                    ventoy.json
                  </button>
                </div>
              </div>

              <div className="bg-[#090D12] border border-[#24303D] rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-semibold text-[#F8FAFC]">Direct PlatyPi-USB.zip URL:</p>
                  <p className="text-[11px] font-mono text-[#5EEAD4] truncate select-all">
                    {directBundleUrl}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyDirectUrl()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7] shrink-0 whitespace-nowrap"
                >
                  {copiedDirectUrl ? (
                    <Check className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#9FB0C3]" aria-hidden="true" />
                  )}
                  {copiedDirectUrl ? 'Copied ZIP URL' : 'Copy Direct ZIP URL'}
                </button>
              </div>
            </div>

            {/* Android Studio / GitHub Actions APK Source Kit Card */}
            <div
              data-testid="android-apk-packager-card"
              className="bg-[#0D1218] border border-[#24303D] rounded-xl p-5 space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-mono text-[#5EEAD4]">
                    Pre-Built Signed Android APK + Optional Capacitor Source Kit
                  </p>
                  <h3 className="text-base font-display font-bold text-[#F8FAFC] flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-[#14B8A6] shrink-0" aria-hidden="true" />
                    <span>Android APK Release &amp; Optional Gradle Kit</span>
                  </h3>
                  <p className="text-xs text-[#CBD5E1] max-w-2xl leading-relaxed">
                    <code className="font-mono text-[#5EEAD4]">PlatyPi.apk</code> embeds the entire compiled app, styles, and 3D Gotchi artwork locally inside the APK so it runs 100% offline on your Android device (not a remote web link), and is automatically rebuilt and re-signed after every fix or addition. The optional ZIP below exports raw Capacitor/Gradle sources.
                  </p>
                  {apkStatus && (
                    <p role="status" className="text-xs font-mono text-[#5EEAD4] pt-1">
                      {apkStatus}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isDownloadingApk}
                    onClick={() => void handleDownloadDirectApk()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold bg-[#14B8A6] hover:bg-[#0D9488] text-[#051412] disabled:opacity-60 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    {isDownloadingApk ? 'Packaging PlatyPi.apk...' : 'Download PlatyPi.apk'}
                  </button>
                  <button
                    type="button"
                    disabled={isDownloadingApkKit}
                    onClick={() => void handleDownloadAndroidKit()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] disabled:opacity-60 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 text-[#9FB0C3]" aria-hidden="true" />
                    {isDownloadingApkKit ? 'Packaging Kit...' : 'Source Kit (.zip)'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono text-[#8A9DB2]">APK Server Mode:</span>
                {(
                  [
                    { id: 'offline-static', label: '100% Local Offline App (Default)' },
                    { id: 'termux-local', label: 'Android Termux (:3000)' },
                    { id: 'hosted', label: 'Hosted Web Link' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAndroidMode(opt.id)}
                    className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
                      androidMode === opt.id
                        ? 'border-[#14B8A6] bg-[#0B1C1B] text-[#5EEAD4]'
                        : 'border-[#24303D] bg-[#090D12] text-[#9FB0C3] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="bg-[#090D12] border border-[#24303D] rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-semibold text-[#F8FAFC]">
                    Direct Android APK Kit URL:
                  </p>
                  <p className="text-[11px] font-mono text-[#5EEAD4] truncate select-all">
                    {directApkKitUrl}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyApkUrl()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7] shrink-0 whitespace-nowrap"
                >
                  {copiedApkUrl ? (
                    <Check className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#9FB0C3]" aria-hidden="true" />
                  )}
                  {copiedApkUrl ? 'Copied APK Kit URL' : 'Copy APK Kit URL'}
                </button>
              </div>
            </div>

            {/* Ventoy CLI Quick Reference */}
            <div className="bg-[#0D1218] border border-[#24303D] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
                  <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                    Manual Ventoy USB &amp; Live ISO Terminal Commands
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleCopyLaunch}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7]"
                >
                  {copiedLaunch ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3.5 rounded-lg bg-[#090C10] border border-[#222D3A] text-[#E2E8F0] font-mono text-[11px] whitespace-pre-wrap break-words leading-relaxed">
                <code>{WINDOWS_LAUNCH_SNIPPET}</code>
              </pre>
            </div>
          </div>
        )}
      </div>

      {/* Passive Guarantee Banner */}
      <div className="p-4 rounded-xl bg-[#0B0F14] border border-[#222D3A] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <p className="font-semibold text-[#F8FAFC] inline-flex items-center gap-2 shrink-0">
          <ShieldCheck className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
          Passive OSINT &amp; Defensive Sandbox Guarantee
        </p>
        <p className="text-[#9FB0C3] leading-relaxed">
          PlatyPi executes strictly passive public-record OSINT (DNS, RDAP, IEEE OUI) and defensive workstation diagnostics—unsafe scanning or exploitation tools remain blocked by default across Windows, macOS, Linux, and Android.
        </p>
      </div>

      {/* Progression & Evolution Gate Rules */}
      <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
              Earned Evolution Gates & Anti-Spam Progression Rules
            </h2>
            <p className="text-xs text-[#9FB0C3] mt-0.5">
              Evolutions cannot be spammed—each stage requires hitting all four milestones across care cycles, skill rotation, gear upgrades, and lab audits.
            </p>
          </div>
          <span className="text-xs font-mono text-[#14B8A6] whitespace-nowrap">
            Care Cooldowns: 30s / 45s / 40s · Skills: 20s
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#222D3A] text-[11px] text-[#8A9DB2] bg-[#0D1218]">
                <th className="py-2.5 px-4">Stage</th>
                <th className="py-2.5 px-3">XP Required</th>
                <th className="py-2.5 px-3">Bond</th>
                <th className="py-2.5 px-3">Skill Drills</th>
                <th className="py-2.5 px-3">Gear Gate</th>
                <th className="py-2.5 px-4">Performance Unlock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A222D] font-mono tabular-nums">
              {EVOLUTION_TABLE.map((row) => (
                <tr key={row.stage}>
                  <td className="py-3 px-4 font-sans font-semibold text-[#F8FAFC]">{row.stage}</td>
                  <td className="py-3 px-3 text-[#14B8A6]">{row.xp}</td>
                  <td className="py-3 px-3 text-[#F59E0B]">{row.bond}</td>
                  <td className="py-3 px-3 text-[#CBD5E1]">{row.skills}</td>
                  <td className="py-3 px-3 text-[#CBD5E1]">{row.gear}</td>
                  <td className="py-3 px-4 font-sans text-[#9FB0C3]">{row.benefit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Complete Filterable Button & Action Reference */}
      <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
            <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
              Complete Button & Action Reference ({visibleButtons.length})
            </h2>
          </div>

          <div className="flex flex-wrap gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg self-start lg:self-auto">
            {AREAS.map((area) => (
              <button
                key={area}
                type="button"
                onClick={() => setSelectedArea(area)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedArea === area
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-white'
                }`}
              >
                {area}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#222D3A] border-t border-[#222D3A]">
          {visibleButtons.map((item) => (
            <div
              key={`${item.area}-${item.control}`}
              className="py-4 grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs"
            >
              <div className="lg:col-span-3 space-y-1">
                <span className="font-mono text-[11px] text-[#E65C2E]">{item.area}</span>
                <h3 className="text-sm font-semibold text-[#F8FAFC]">{item.control}</h3>
              </div>
              <div className="lg:col-span-5 space-y-1">
                <p className="text-[#CBD5E1] leading-relaxed">{item.whatItDoes}</p>
                <p className="font-mono text-[11px] text-[#14B8A6]">{item.ruleOrCooldown}</p>
              </div>
              <div className="lg:col-span-4 text-[#9FB0C3] leading-relaxed">
                <span className="font-semibold text-[#EDF2F7]">How to use:</span> {item.howToUse}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
