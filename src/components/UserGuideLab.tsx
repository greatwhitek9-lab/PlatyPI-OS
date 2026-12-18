import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Cable,
  Check,
  Copy,
  Cpu,
  Download,
  HardDrive,
  ShieldCheck,
  Smartphone,
  Wifi,
} from 'lucide-react';
import {
  downloadFromEndpoint,
  formatDownloadSize,
  getVerifiedDownloads,
  subscribeVerifiedDownloads,
  type VerifiedDownloadItem,
} from '../utils/browserDownload';
import { PWAInstallButton } from './PWAInstallButton';

export interface UserGuideLabProps {
  onNavigateTab?: (tabId: string) => void;
  phoneLinkMode?: 'standalone-wifi' | 'linked-pi5-ssh';
  onOpenPi5SshLinkPopup?: (simulateOnline?: boolean) => void;
}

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
    whatItDoes: 'Activates thumb-friendly 44–50px tap targets, swipeable bottom Touch Control Dock, 5" vs 7" Pi Touch Display 2 density presets, one-tap 7-Gotchi Quick Deck, Fullscreen kiosk toggle, and built-in On-Screen Virtual Keyboard (with QWERTY + 123/CMD macros).',
    ruleOrCooldown: 'Auto-scales for 5" (HiDPI) & 7" Raspberry Pi Touch Display 2 + Android APK · Manual toggle on any PC',
    howToUse: 'Tap Touch in the top bar or switch between 5" Pi Touch 2, 7" Pi Touch 2, and Auto right inside the Touch Quick Control Deck.',
  },
  {
    area: 'Top Bar & USB',
    control: 'Save Snapshot',
    whatItDoes: 'Exports all companion XP, evolution stages, gear, captures, checklist progress, and cooldowns into platypi_usb_snapshot.json.',
    ruleOrCooldown: 'Anytime · Resolves the Backup advisory once',
    howToUse: 'Click before wiping or reflashing your Pi 5 OS or Android Companion so your entire cockpit carries over cleanly.',
  },
  {
    area: 'Top Bar & USB',
    control: 'Load Snapshot (Footer)',
    whatItDoes: 'Imports a previously exported platypi_usb_snapshot.json file and restores every companion and lab state.',
    ruleOrCooldown: 'Validates JSON structure safely before loading',
    howToUse: 'Click Load Snapshot in the footer and select your saved JSON file from your Raspberry Pi 5, Android device, or workstation.',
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
    howToUse: 'Pick Live Browser GPS or Heltec T114 L76K GNSS, start logging on your Raspberry Pi 5 rig or Android phone, then export, upload, or relay sightings to the LoRa mesh.',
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
    howToUse: 'Verify each setting on your own Pi 5, workstation, and phone, then check it off to raise readiness.',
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
    whatItDoes: 'Automatically routes offline or sensitive target queries (private IPs, MACs, internal hosts) to your local llama.cpp server (127.0.0.1:8080) and routes heavy online defensive synthesis to your frontier cloud API, with a zero-dependency Python router (platypi_router.py) and LiteLLM config included.',
    ruleOrCooldown: 'Privacy lock strictly blocks sending sensitive target data to the cloud · Loopback-only local endpoints',
    howToUse: 'Pick Auto Hybrid, Local Only (:8080), or Cloud Heavy in Script Studio, toggle Sensitive Target Data when needed, or open Router Setup to download platypi_router.py / litellm_config.yaml.',
  },
  {
    area: 'Script Studio',
    control: 'Convert To / Copy / Download / Run Dry-Run Simulation',
    whatItDoes: 'Converts pasted scripts and payloads across DuckyScript, GS, PowerShell, and JSON, safety-lints every line or field, estimates timing, and prepares files for local Windows testing.',
    ruleOrCooldown: 'Unlimited dry-runs · Automatically blocks destructive or offensive syntax',
    howToUse: 'Paste or edit any script or JSON payload, run Dry-Run Simulation to verify 100% safety, then Copy or Download.',
  },
];

const PI5_ACCESS_SNIPPET = `# Raspberry Pi 5 Flagship OS — Direct Browser Access (No Client Install Required)
# 1) Built-in Wi-Fi Hotspot (connect any laptop, tablet, or phone to SSID: PlatyPi-5G):
#      http://10.42.0.1:3000   or   http://platypi.local:3000
# 2) USB-C Ethernet Gadget Mode (single USB-C cable from laptop/phone to Pi 5):
#      http://10.55.0.1:3000
# 3) Maintained Android Phone Companion App:
#      Install PlatyPi.apk (100% offline local mode OR paired directly with Pi 5)`;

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

export const UserGuideLab: React.FC<UserGuideLabProps> = ({
  onNavigateTab,
  phoneLinkMode = 'standalone-wifi',
  onOpenPi5SshLinkPopup,
}) => {
  const [selectedArea, setSelectedArea] = useState<GuideSectionFilter>('All');
  const [copiedAccess, setCopiedAccess] = useState(false);
  const [logoStatus, setLogoStatus] = useState('');
  const [apkStatus, setApkStatus] = useState('');
  const [isDownloadingApkKit, setIsDownloadingApkKit] = useState(false);
  const [isDownloadingApk, setIsDownloadingApk] = useState(false);
  const [isDownloadingApkZip, setIsDownloadingApkZip] = useState(false);
  const [readyApkDownload, setReadyApkDownload] = useState<VerifiedDownloadItem | null>(
    () =>
      getVerifiedDownloads().find(
        (item) => item.filename === 'PlatyPi.apk' && item.status === 'ready'
      ) ?? null
  );

  useEffect(() => {
    return subscribeVerifiedDownloads((items) => {
      const apkItem =
        items.find((item) => item.filename === 'PlatyPi.apk' && item.status === 'ready') ?? null;
      setReadyApkDownload(apkItem);
    });
  }, []);

  const androidApkPath = '/api/android-apk?mode=offline-static';
  const androidKitPath = '/api/android-apk-kit?mode=offline-static';

  const visibleButtons = useMemo(
    () =>
      selectedArea === 'All'
        ? BUTTON_REFERENCE
        : BUTTON_REFERENCE.filter((item) => item.area === selectedArea),
    [selectedArea]
  );

  const handleCopyAccess = async () => {
    try {
      await navigator.clipboard.writeText(PI5_ACCESS_SNIPPET);
      setCopiedAccess(true);
      window.setTimeout(() => setCopiedAccess(false), 1800);
    } catch {
      setCopiedAccess(false);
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

  const handleDownloadDirectApk = async () => {
    setIsDownloadingApk(true);
    setApkStatus(
      'Downloading unified standalone + Pi 5 SSH auto-link PlatyPi.apk...'
    );
    const result = await downloadFromEndpoint(androidApkPath, 'PlatyPi.apk', {
      onProgress: ({ loadedBytes, totalBytes, percent }) => {
        setApkStatus(
          `Downloading PlatyPi.apk: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
        );
      },
    });
    setIsDownloadingApk(false);
    if (result.ok) {
      const sizeLabel = formatDownloadSize(result.bytes);
      setApkStatus(
        `Verified signed APK package ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. If the preview iframe blocked direct .apk save, tap "Save PlatyPi-APK.zip (Preview-Safe)" below.`
      );
    } else {
      setApkStatus(result.error);
    }
  };

  const handleDownloadWrappedApkZip = async () => {
    setIsDownloadingApkZip(true);
    setApkStatus('Downloading preview-safe PlatyPi-APK.zip (contains signed PlatyPi.apk)...');
    const wrappedUrl = `${androidApkPath}&wrap=zip`;
    const result = await downloadFromEndpoint(wrappedUrl, 'PlatyPi-APK.zip', {
      onProgress: ({ loadedBytes, totalBytes, percent }) => {
        setApkStatus(
          `Downloading PlatyPi-APK.zip: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
        );
      },
    });
    setIsDownloadingApkZip(false);
    if (result.ok) {
      const sizeLabel = formatDownloadSize(result.bytes);
      setApkStatus(
        `Verified preview-safe archive ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Extract PlatyPi.apk and tap it on Android to install.`
      );
    } else {
      setApkStatus(result.error);
    }
  };

  const FIRMWARE_LOGO_URL = '/src/assets/images/platypi_firmware_logo_1796663874803.jpg';

  return (
    <section aria-label="PlatyPi OS Raspberry Pi 5 and Android APK Field Manual" className="space-y-7">
      {/* Header */}
      <div className="border-b border-[#222D3A] pb-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-mono text-[#14B8A6]">
            Flagship Raspberry Pi 5 OS · Built-In Hotspot &amp; USB-C Gadget · Maintained Android APK
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#F8FAFC]">
            PlatyPi Field Manual — Pi 5 OS &amp; Android Companion
          </h1>
          <p className="text-sm text-[#9FB0C3] max-w-3xl leading-relaxed">
            PlatyPi runs directly on <strong className="text-[#EDF2F7]">Raspberry Pi 5</strong> (microSD, USB 3.0 SSD, or PCIe NVMe HAT+) so any laptop, tablet, or phone connects over its built-in Wi-Fi Hotspot or USB-C Ethernet Gadget—paired with our maintained native <strong className="text-[#EDF2F7]">Android Companion App (PlatyPi.apk)</strong>.
          </p>
        </div>
        {onNavigateTab && (
          <button
            type="button"
            onClick={() => onNavigateTab('flash-drive')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#14B8A6] text-[#042F2E] font-semibold text-xs hover:opacity-90 transition-opacity whitespace-nowrap self-start md:self-auto shrink-0 shadow-md"
          >
            Open Pi 5 OS &amp; APK Studio &rarr;
          </button>
        )}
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
              Official Firmware Identity · Founding Triad &amp; 7-Gotchi Cyber Roster
            </p>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
              PlatyPi Firmware Crest
            </h2>
            <p className="text-xs text-[#9FB0C3] max-w-xl leading-relaxed">
              Honors the founding progression crest — newborn <strong className="text-[#E2E8F0]">Platygotchi</strong>, tactical <strong className="text-[#E2E8F0]">Koalagotchi</strong>, and armored <strong className="text-[#E2E8F0]">Gatorgotchi Kaiju</strong> — leading the full 7-companion PlatyPi OS squad alongside <strong className="text-[#E2E8F0]">Dingogotchi</strong>, <strong className="text-[#E2E8F0]">Echidnagotchi</strong>, <strong className="text-[#E2E8F0]">Wombatgotchi</strong>, and <strong className="text-[#E2E8F0]">Tassiegotchi</strong>.
            </p>
            {logoStatus && (
              <p className="text-xs font-mono text-[#5EEAD4] pt-1">{logoStatus}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          data-testid="download-firmware-logo"
          onClick={async () => {
            setLogoStatus('Downloading PlatyPi-Firmware-Logo.jpg...');
            const res = await downloadFromEndpoint('/api/firmware-logo', 'PlatyPi-Firmware-Logo.jpg');
            if (res.ok) {
              const sizeLabel = formatDownloadSize(res.bytes);
              setLogoStatus(
                `Downloaded ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''}.`
              );
            } else {
              setLogoStatus(res.error);
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border border-[#14B8A6]/60 bg-[#0B1C1B] hover:bg-[#112A28] text-[#5EEAD4] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Download Firmware Logo</span>
        </button>
      </div>

      {/* Flagship Raspberry Pi 5 OS Architecture Overview */}
      <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono text-[#5EEAD4]">Single Hardware Flagship · Universal Browser Access</p>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC] mt-0.5">
              How Raspberry Pi 5 Powers Every Device in Your Kit
            </h2>
          </div>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('flash-drive')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#14B8A6]/50 bg-[#0B1C1B] hover:bg-[#112A28] text-[#5EEAD4] transition-colors self-start sm:self-auto"
            >
              <Cpu className="w-4 h-4" aria-hidden="true" />
              Flash Pi 5 Media
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-4 space-y-2">
            <div className="flex items-center gap-2 text-[#14B8A6]">
              <HardDrive className="w-4 h-4 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                1. Flash with Raspberry Pi Imager
              </h3>
            </div>
            <p className="text-xs text-[#9FB0C3] leading-relaxed">
              Use <strong className="text-[#EDF2F7]">Raspberry Pi Imager (Pi Flasher)</strong> on Windows, macOS, or Linux to flash <strong className="text-[#EDF2F7]">Raspberry Pi OS (64-bit)</strong> onto a 32 GB+ microSD, USB 3.0 SSD, or M.2 NVMe drive, then inject the PlatyPi <span className="font-mono text-[#5EEAD4]">bootfs</span> bundle.
            </p>
          </div>

          <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-4 space-y-2">
            <div className="flex items-center gap-2 text-[#14B8A6]">
              <Wifi className="w-4 h-4 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                2. Built-In Wi-Fi Hotspot
              </h3>
            </div>
            <p className="text-xs text-[#9FB0C3] leading-relaxed">
              On first boot, Pi 5 automatically stands up an offline WPA2 hotspot (<span className="font-mono text-[#5EEAD4]">PlatyPi-5G</span>) and serves the full cockpit at <span className="font-mono text-[#EDF2F7]">http://10.42.0.1:3000</span> or <span className="font-mono text-[#EDF2F7]">http://platypi.local:3000</span>.
            </p>
          </div>

          <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-4 space-y-2">
            <div className="flex items-center gap-2 text-[#F59E0B]">
              <Cable className="w-4 h-4 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                3. USB-C Ethernet Gadget Mode
              </h3>
            </div>
            <p className="text-xs text-[#9FB0C3] leading-relaxed">
              Plug one USB-C data cable between your laptop or phone and the Pi 5. Zero-driver <span className="font-mono text-[#F8FAFC]">dwc2 + g_ether</span> exposes a private <span className="font-mono text-[#FCD34D]">http://10.55.0.1:3000</span> cockpit link even in RF-silent rooms.
            </p>
          </div>
        </div>

        {/* Thorough Raspberry Pi Imager Walkthrough */}
        <div
          data-testid="guide-pi-imager-walkthrough"
          className="bg-[#0B0F14] border border-[#222D3A] rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono text-[#5EEAD4]">
                Recommended Workflow · Windows · macOS · Linux
              </p>
              <h3 className="text-sm font-display font-bold text-[#F8FAFC]">
                Thorough Raspberry Pi Imager (Pi Flasher) Checklist
              </h3>
            </div>
            <a
              href="https://www.raspberrypi.com/software/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-mono text-[#5EEAD4] hover:underline whitespace-nowrap"
            >
              raspberrypi.com/software &rarr;
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#CBD5E1] leading-relaxed">
            <ol className="list-decimal list-inside space-y-2">
              <li>
                <strong className="text-[#F8FAFC]">Choose Device &amp; OS:</strong> Open Raspberry Pi Imager, pick <span className="font-mono text-[#5EEAD4]">Raspberry Pi 5</span> (or Pi 4), then choose <span className="font-mono text-[#5EEAD4]">Raspberry Pi OS (64-bit)</span> (or <span className="font-mono text-[#E2E8F0]">Use custom</span> for a pre-baked <span className="font-mono">.img.xz/.img.gz</span>).
              </li>
              <li>
                <strong className="text-[#F8FAFC]">Choose Storage:</strong> Select your 32 GB+ microSD card, USB 3.0 SSD, or M.2 NVMe adapter. Double-check the drive size before proceeding.
              </li>
              <li>
                <strong className="text-[#F8FAFC]">OS Customisation (Edit Settings):</strong> Click <strong className="text-[#F8FAFC]">Next &rarr; Edit Settings</strong>. Under <em>General</em>, set hostname (<span className="font-mono">platypi</span>), username/password, Wi-Fi SSID &amp; country code. Under <em>Services</em>, enable <strong className="text-[#5EEAD4]">SSH</strong>.
              </li>
            </ol>
            <ol start={4} className="list-decimal list-inside space-y-2">
              <li>
                <strong className="text-[#F8FAFC]">Write, Verify &amp; Re-Insert:</strong> Flash and let Pi Imager finish verifying. Unplug and re-plug the reader so <span className="font-mono text-[#5EEAD4]">bootfs</span> mounts (click <strong className="text-[#F8FAFC]">Cancel</strong> if Windows asks to format the Linux <span className="font-mono">ext4</span> partition).
              </li>
              <li>
                <strong className="text-[#F8FAFC]">Inject PlatyPi OS onto bootfs:</strong> In the <strong className="text-[#F8FAFC]">Pi 5 OS</strong> tab, download <span className="font-mono">PlatyPi-Bootfs-Bundle.zip</span>, unzip, and run <span className="font-mono text-[#E2E8F0]">inject-bootfs.ps1</span> (Windows) or <span className="font-mono text-[#E2E8F0]">bash ./inject-bootfs.sh</span> (macOS/Linux).
              </li>
              <li>
                <strong className="text-[#F8FAFC]">First Boot (3–5 Minutes):</strong> Safely eject <span className="font-mono">bootfs</span>, insert into the Pi 5, power with a 27W (5V/5A) USB-C PD supply, and wait 3–5 minutes for first-boot setup to launch <span className="font-mono text-[#5EEAD4]">http://platypi.local:3000</span>.
              </li>
            </ol>
          </div>
        </div>

        {/* Copyable Connection Quick Reference */}
        <div className="bg-[#0B0F14] border border-[#222D3A] rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono text-[#9FB0C3]">
              Pi 5 Connection Endpoints &amp; Android Companion Quick Reference
            </span>
            <button
              type="button"
              onClick={handleCopyAccess}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7]"
            >
              {copiedAccess ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy Endpoints
                </>
              )}
            </button>
          </div>
          <pre className="p-3 rounded-lg bg-[#070A0E] border border-[#1E293B] text-[#E2E8F0] font-mono text-[11px] whitespace-pre-wrap break-words leading-relaxed">
            <code>{PI5_ACCESS_SNIPPET}</code>
          </pre>
        </div>
      </div>

      {/* Maintained Unified Native Android App (Single Install Type: PlatyPi.apk) */}
      <div
        data-testid="guide-android-apk-section"
        className="bg-[#11161D] border border-[#14B8A6]/40 rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[#5EEAD4]">
              <Smartphone className="w-4 h-4" aria-hidden="true" />
              <span>Single Universal Install · Android 10+ (Standalone Phone Wi-Fi + Live Pi 5 SSH Link)</span>
            </div>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
              PlatyPi Android App (PlatyPi.apk)
            </h2>
            <p className="text-xs text-[#9FB0C3] max-w-3xl leading-relaxed">
              Just one APK install handles everything: runs <strong className="text-[#EDF2F7]">100% on its own</strong> using your phone&apos;s Wi-Fi whenever connectivity is needed, and shows a live <strong className="text-[#5EEAD4]">Link to PlatyPi OS</strong> pop-up automatically whenever your Raspberry Pi 5 comes online with its SSH link available.
            </p>
          </div>
          <div className="shrink-0">
            <PWAInstallButton />
          </div>
        </div>

        {/* Unified Single-Install Capabilities */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-lg border border-[#24303D] bg-[#0B0F14] space-y-1">
            <p className="text-xs font-semibold text-[#F8FAFC]">
              100% Standalone on Your Phone
            </p>
            <p className="text-[11px] text-[#9FB0C3] leading-relaxed">
              Compiled cockpit, all 6 Gotchis, and local tools run directly on Android with zero Pi 5 required—using your phone&apos;s Wi-Fi whenever online connectivity is needed.
            </p>
          </div>
          <div className="p-3.5 rounded-lg border border-[#24303D] bg-[#0B0F14] space-y-1">
            <p className="text-xs font-semibold text-[#5EEAD4]">
              Automatic Pi 5 Online + SSH Link Pop-Up
            </p>
            <p className="text-[11px] text-[#9FB0C3] leading-relaxed">
              Watches for PlatyPi OS on Raspberry Pi 5 (10.42.0.1, 10.55.0.1, platypi.local, SSH port 22). When online, pops up an option to link over SSH—or stay standalone.
            </p>
          </div>
        </div>

        {/* Download & Live Pop-Up Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isDownloadingApk}
            data-testid="guide-download-android-apk"
            onClick={handleDownloadDirectApk}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] transition-colors disabled:opacity-60"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isDownloadingApk ? 'Packaging PlatyPi.apk...' : 'Download PlatyPi.apk (Universal)'}</span>
          </button>

          {onOpenPi5SshLinkPopup && (
            <button
              type="button"
              data-testid="guide-preview-pi5-ssh-popup"
              onClick={() => onOpenPi5SshLinkPopup(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold border border-[#14B8A6]/45 bg-[#0B2A27] hover:bg-[#0E3632] text-[#5EEAD4] transition-colors"
            >
              <Wifi className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {phoneLinkMode === 'linked-pi5-ssh'
                  ? 'Manage Pi 5 SSH Link'
                  : 'Test Pi 5 Online + SSH Pop-Up'}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={isDownloadingApkZip}
            data-testid="guide-download-android-apk-zip"
            onClick={handleDownloadWrappedApkZip}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#E2E8F0] transition-colors disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isDownloadingApkZip ? 'Zipping...' : 'Save PlatyPi-APK.zip (Preview-Safe)'}</span>
          </button>

          <button
            type="button"
            disabled={isDownloadingApkKit}
            data-testid="guide-download-android-kit"
            onClick={handleDownloadAndroidKit}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold border border-[#334155] bg-[#0B0F14] hover:bg-[#161E28] text-[#CBD5E1] transition-colors disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isDownloadingApkKit ? 'Packaging Kit...' : 'Android Studio Source Kit (.zip)'}</span>
          </button>

          {readyApkDownload?.objectUrl && (
            <a
              href={readyApkDownload.objectUrl}
              download={readyApkDownload.filename}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono text-[#5EEAD4] border border-[#14B8A6]/40 bg-[#0B1C1B]"
            >
              Re-save {readyApkDownload.filename}
            </a>
          )}
        </div>

        {apkStatus && (
          <p className="text-xs font-mono text-[#5EEAD4] bg-[#0B0F14] border border-[#1E293B] rounded-lg px-3 py-2">
            {apkStatus}
          </p>
        )}
      </div>

      {/* Passive Guarantee Banner */}
      <div className="p-4 rounded-xl bg-[#0B0F14] border border-[#222D3A] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <p className="font-semibold text-[#F8FAFC] inline-flex items-center gap-2 shrink-0">
          <ShieldCheck className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
          Passive OSINT &amp; Defensive Sandbox Guarantee
        </p>
        <p className="text-[#9FB0C3] leading-relaxed">
          PlatyPi executes strictly passive public-record OSINT (DNS, RDAP, IEEE OUI) and defensive diagnostics—unsafe scanning or exploitation tools remain blocked by default on Raspberry Pi 5 OS, browser sessions, and the Android Companion APK.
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
