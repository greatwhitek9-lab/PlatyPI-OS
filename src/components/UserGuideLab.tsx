import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Cable,
  Check,
  Cloud,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  HardDrive,
  Laptop,
  ShieldCheck,
  Smartphone,
  Watch,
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
import { InlineVerifiedSaveLinks } from './VerifiedDownloadDock';

export interface UserGuideLabProps {
  onNavigateTab?: (tabId: string) => void;
  phoneLinkMode?: 'standalone-wifi' | 'linked-pi5-ssh';
  onOpenPi5SshLinkPopup?: (simulateOnline?: boolean) => void;
}

type GuideSectionFilter =
  | 'All'
  | 'Cloud Sync & Shell'
  | 'Cockpit & 8-Gotchi'
  | 'Recon & RF'
  | 'Captures & SDR'
  | 'Audio & BLE'
  | 'Tools, CLI & Bounty'
  | 'Defense, OpenWrt & Tor'
  | 'Akademia & Arena'
  | 'Windows & Pi 5 OS';

interface ActionReferenceItem {
  area: Exclude<GuideSectionFilter, 'All'>;
  control: string;
  whatItDoes: string;
  ruleOrCooldown: string;
  howToUse: string;
}

const BUTTON_REFERENCE: ActionReferenceItem[] = [
  {
    area: 'Cloud Sync & Shell',
    control: 'Streamlined Boot Splash, 1-Click Wi-Fi Monitor & Tools Popover',
    whatItDoes: 'Fast-enter cyberpunk boot splash drops straight into a single-row top header with 1-click Wi-Fi Monitor launcher, Pi 5 / Host Link, Hardware Manager, Save USB, and a clean Tools utilities popover (Touch Mode, Accessibility Alt+A, All Tools Ctrl+K).',
    ruleOrCooldown: 'Supports ?autostart=1 · Single-row responsive header',
    howToUse: 'Click Wi-Fi Monitor from any tab to launch Packets, Handshakes, and Deauth Detection together, or open Tools for quick desktop utilities.',
  },
  {
    area: 'Cloud Sync & Shell',
    control: 'Online & Cloud Sync (Top Header)',
    whatItDoes: 'Links your Windows PC, Raspberry Pi 5, Android APK, and web browser over HTTPS using an Operator Sync Code (PLATYPI-XXXX-...) with SHA-256 server-side storage—zero external accounts required.',
    ruleOrCooldown: '512 KB cap · Instant Push / Pull + optional Auto-Sync on local edits',
    howToUse: 'Click Cloud Sync inside Tools / Pi 5 Link, generate or paste your Operator Sync Code, then Push Local -> Cloud on one device and Pull Cloud -> Local on any other.',
  },
  {
    area: 'Cloud Sync & Shell',
    control: 'Touch / Touch ON (5" & 7" Pi Touch Display 2 + Android APK)',
    whatItDoes: 'Activates thumb-friendly 44–50px tap targets, swipeable bottom Touch Control Dock, 5" vs 7" Pi Touch Display 2 density presets, one-tap 8-Gotchi Quick Deck, Fullscreen kiosk toggle, and built-in On-Screen Virtual Keyboard.',
    ruleOrCooldown: 'Auto-scales for 5" (HiDPI) & 7" Raspberry Pi Touch Display 2 + Android APK · Manual toggle on any PC',
    howToUse: 'Tap Touch inside the Tools menu or switch between 5" Pi Touch 2, 7" Pi Touch 2, and Auto right inside the Touch Quick Control Deck.',
  },
  {
    area: 'Cloud Sync & Shell',
    control: 'Save Snapshot & Load Snapshot (Footer)',
    whatItDoes: 'Exports or restores all 8 companion XP totals, evolution stages, bond memories, gear, captures, CTF progress, and checklist progress via platypi_usb_snapshot.json.',
    ruleOrCooldown: 'Safe JSON schema validation on import · Anytime',
    howToUse: 'Use Save Snapshot for offline USB/file backups or Cloud Sync for instant online sync across devices.',
  },
  {
    area: 'Cloud Sync & Shell',
    control: '5 Themes & 3 Layout Modes',
    whatItDoes: 'Switches across Outback Chrome, Night City Crimson, Edgerunner Acid, Synthwave Corpo, and Ghost Shell Cryo themes plus Top Canopy, Netrunner Rail, and Tactical Wide HUD layouts.',
    ruleOrCooldown: 'Persisted per device and included in snapshots',
    howToUse: 'Pick your preferred theme and layout from the quick theme switcher in the footer or Cockpit -> Overview.',
  },
  {
    area: 'Cockpit & 8-Gotchi',
    control: '8-Gotchi Switcher & Cyber Pet Bond Studio',
    whatItDoes: 'Switches between Platygotchi, Koalagotchi, Gatorgotchi, Dingogotchi, Echidnagotchi, Wombatgotchi, Tassiegotchi, and CassoGotchi—tracking independent XP, Bond Tiers, Callsign, Bonding Rituals, Cyber Hat Lens, and Persistent Memory Journal.',
    ruleOrCooldown: '5 Bond Tiers · 12 Cyber IQ Drills · 24 saved memories per Gotchi',
    howToUse: 'Switch companions in the 3D stage, set your Operator Callsign, run Bonding Rituals, and coach skills toward Stage 5–6.',
  },
  {
    area: 'Cockpit & 8-Gotchi',
    control: 'Care Cycle (Feed Snack / Play & Spar / Rest) & Skill Execution',
    whatItDoes: 'Maintains Gotchi stamina and runs domain-specific drills to advance Skill Drills Passed and unlock Stage 2–6 Evolution gates.',
    ruleOrCooldown: 'Care cooldowns: 30s / 45s / 40s · Skills: 20s cooldown (rotate all 3 skills for 100% XP)',
    howToUse: 'Rotate skills instead of repeating back-to-back, recharge with Snacks/Rest, and equip Tier 2/3 Modular Gear.',
  },
  {
    area: 'Cockpit & 8-Gotchi',
    control: 'Gotchi Squad Ops & Companion Chat',
    whatItDoes: 'Orchestrates Solo, Duo, Trio, or Full-Squad operations across the 8 Gotchis, building Pairwise Squad Chemistry while executing multi-domain diagnostics.',
    ruleOrCooldown: 'Bonus Squad XP & Evolution Points · Direct offline/cloud hybrid Q&A',
    howToUse: 'Pick a mission in Cockpit -> Overview -> Gotchi Squad Ops or ask your active Gotchi directly in chat.',
  },
  {
    area: 'Cockpit & 8-Gotchi',
    control: 'Scripts Studio & Hybrid AI Router (llama.cpp :8080 <-> Gemini)',
    whatItDoes: 'Converts plain English or voice commands into safe DuckyScript, GS (.gs), PowerShell, or JSON payloads, with privacy lock routing sensitive internal IPs/MACs to local llama.cpp via platypi_router.py.',
    ruleOrCooldown: 'Dry-Run safety linter blocks unsafe/destructive commands automatically',
    howToUse: 'Open Cockpit -> Scripts, select Auto Hybrid / Local Only / Cloud Heavy, and dry-run before copying or downloading.',
  },
  {
    area: 'Recon & RF',
    control: '3D Live Signal Radar & ADS-B Skymaps (Zero Emulation)',
    whatItDoes: 'Plots strictly real detected signals: host Wi-Fi APs, Remote ID drones, Flock/ALPR cameras, and live ADS-B aircraft/helicopters + satellites from airplanes.live, OpenSky, or local dump1090.',
    ruleOrCooldown: 'Zero fake/emulated targets · Uses real GPS or custom lat/lon',
    howToUse: 'Open Recon & RF -> Radar Skymap, click Use My Real GPS, then poll Live Helis & Aircraft or run live scans.',
  },
  {
    area: 'Recon & RF',
    control: 'Biscuit & Biscuit Pro Wardriver + Heltec T114 Meshtastic Mesh',
    whatItDoes: 'Streams NMEA GNSS & wardriving logs from ESP32/ESP32-S3 Biscuit hardware (Web Serial 115200 / /dev/platypi-biscuit), exports WiGLE v1.4 CSV / Wardrift JSON, and relays packets over Heltec T114 SX1262 LoRa mesh.',
    ruleOrCooldown: '228-byte LoRa payload validation · AU_915 / US_915 / EU_868 / NZ_865 regions',
    howToUse: 'Connect Biscuit or Heltec T114 over USB-C, start passive wardrive logging, or configure API Keys for WiGLE/Wardrift uploads.',
  },
  {
    area: 'Captures & SDR',
    control: 'Unified Wi-Fi Monitor (Packets · Handshakes · Real-Time Deauth Detector)',
    whatItDoes: 'Combines live tshark/Npcap packet capture, offline .pcap/.pcapng import, EAPOL M1–M4 handshake tracking, and real-time 0x0C/0x0A Deauth burst alerting with automated PCAP snippet capture and 1-click Inspect navigation.',
    ruleOrCooldown: 'Receive-only policy locked · Includes 2.4 / 5 / 6 GHz PSC Channel Hopper (POST /api/packets/channel)',
    howToUse: 'Click Wi-Fi Monitor in the top bar, pick your adapter & hop band (Locked, 2.4, 5, 6 GHz PSC, or Tri-Band), start capture or import a .pcap file.',
  },
  {
    area: 'Captures & SDR',
    control: '/captures Folder & Wireshark Auto-Export Checkboxes',
    whatItDoes: 'Automatically routes captured traces and EAPOL handshakes into /captures/wifi and /captures/handshakes with persistent checkboxes for Wireshark Binary Capture (.pcap), Wireshark Filter (.txt), JSON, CSV, Study Report (.md), and Auto-export.',
    ruleOrCooldown: 'Hashcat (.hc22000) & John cracking formats disabled under defensive safety policy',
    howToUse: 'Open Recon & RF -> Captures, tick your desired export checkboxes (and optionally Auto-export on capture / handshake), or click Export Checked.',
  },
  {
    area: 'Captures & SDR',
    control: 'HackRF One, RTL-SDR & nRF24L01+/CC1101 Spectrum',
    whatItDoes: 'Connects Great Scott Gadgets HackRF One (1 MHz–6 GHz) or RTL-SDR Blog v3/v4 (500 kHz–1.766 GHz) over USB (WebUSB / hackrf_sweep / rtl_power) and nRF24/CC1101 modules to plot live RF dBm bins.',
    ruleOrCooldown: 'Strictly receive-only · Imports real hackrf_sweep / rtl_power .csv files too',
    howToUse: 'Plug in your HackRF or RTL-SDR, click Connect (WebUSB) or Probe Local SDR Hardware, and run a sweep.',
  },
  {
    area: 'Audio & BLE',
    control: 'Ubertooth One (1D50:6002) & Heltec T114 BLE 5.0 Sniffer',
    whatItDoes: 'Sniffs passive BLE advertising channels (37/38/39), BT Classic LAP surveys, and 2.4 GHz spectrum sweeps over WebUSB or host ubertooth-*/Web Serial bridges, exporting Wireshark DLT 256 .pcap.',
    ruleOrCooldown: 'Receive-only & authorized read-only GATT · Paired with WebAudio stereo calibration',
    howToUse: 'Open Recon & RF -> Audio & BLE, pick Ubertooth One or Heltec T114 profile, connect over USB-C, or load hex bytes into the GATT Decoder.',
  },
  {
    area: 'Tools, CLI & Bounty',
    control: 'Kali CLI Plain-English AI Defensive Script Builder',
    whatItDoes: 'Synthesizes and executes read-only Bash, Python 3, or Node.js diagnostic scripts inside ~/ (platypi-kali-sandbox) from plain English via the Gemini Interactions API (POST /api/terminal/nl-script, with offline fallback).',
    ruleOrCooldown: 'Blocks offensive pentest/exploit/deauth/cracking prompts before generation or execution',
    howToUse: 'Open Tools & CLI -> Kali CLI, type a defensive audit goal in the NL Script box, pick a language, and click Generate & Run.',
  },
  {
    area: 'Tools, CLI & Bounty',
    control: 'Kali CLI Sandbox, 33 Tools & SecLists Wordlists Vault',
    whatItDoes: 'Runs a jailed Bash/Python/Node shell and 33 Kali/Parrot/Windows security tools across Manual, Gotchi Assist, and Fully Gotchi squad modes alongside staged SecLists (rockyou.txt, common.txt, Custom Wordlist Forge).',
    ruleOrCooldown: 'Sandboxed to workspace bounds · Ctrl+K opens full GitHub/All-Tools directory',
    howToUse: 'Open Tools & CLI -> Kali CLI, stage a wordlist into ~/wordlists/, choose a tool & Gotchi mode, and run.',
  },
  {
    area: 'Tools, CLI & Bounty',
    control: 'Drivers Manager (MT7921AU Monitor/Regular/Promiscuous) & Bug Bounty Vault',
    whatItDoes: 'Verifies Windows Npcap/tshark/COM ports, USB Wi-Fi 6E MT7921AU (0e8d:7961) true Monitor/Regular/Promiscuous mode switching across RUN-PLATYPI-LIVE.bat, Kali/Parrot, Pi 5, and Android; scores CVSS v3.1 findings in Bug Bounty.',
    ruleOrCooldown: 'Strictly authorized safe-harbor scope validation before hunting',
    howToUse: 'Check plugged USB gear under Tools & CLI -> Drivers or header Hardware, and manage disclosure reports under Tools & CLI -> Bug Bounty.',
  },
  {
    area: 'Defense, OpenWrt & Tor',
    control: 'Defense Lab (OSINT, Deep Research & Checklists)',
    whatItDoes: 'Runs live DNS/SPF/DKIM/DMARC/RDAP/OUI diagnostics, Deep Research Agent threat briefs, unknown-tracker alerts, and hardened endpoint/Wi-Fi/Bluetooth checklists.',
    ruleOrCooldown: '+18 XP per checklist item / +15 XP per advisory (strictly one-time)',
    howToUse: 'Open Defense & Net -> Defense Lab, run passive OSINT on your own domains/IPs, and audit your endpoints.',
  },
  {
    area: 'Defense, OpenWrt & Tor',
    control: 'OpenWrt AP Rogue-Audit & Tor Diagnostics',
    whatItDoes: 'Audits hostapd/dnsmasq wireless access-point profiles with CassoGotchi in OpenWrt AP, and checks Tor daemon/TransProxy circuit status in Tor.',
    ruleOrCooldown: 'Defensive lab & isolated subnet telemetry',
    howToUse: 'Inspect AP hardening configurations under Defense & Net -> OpenWrt AP and circuit verification under Defense & Net -> Tor.',
  },
  {
    area: 'Akademia & Arena',
    control: 'Monthly CTF Arena, Quizzes & 2-Player Sandbox',
    whatItDoes: 'Presents rotating 5-challenge Monthly CTFs (Crypto, Network, Web, DFIR, Purple Boss) for Evolution Points (EP), OSINT Academy certification quizzes, and consent-gated 2-user training drills.',
    ruleOrCooldown: 'Instant Evolution Points (EP) on solved CTF stages · STOP SESSION button in 2-User mode',
    howToUse: 'Open Akademia -> Training Hub, pick a Monthly CTF challenge or Field Drill, and spend EP to advance Gotchi stages.',
  },
  {
    area: 'Akademia & Arena',
    control: 'Versus Arena (1v1–6v6 WebSocket & Offline AI Arena)',
    whatItDoes: 'Connects players across devices or LAN over live WebSocket rooms (1v1 up to 6v6) for tactical Cyber Range battles, plus a single-player Offline AI Arena fallback.',
    ruleOrCooldown: 'Uses wss:// / ws:// live server when online · Instant AI opponent offline',
    howToUse: 'Open Akademia -> Versus Arena, create or join a Room Code, pick your evolved Gotchi team, and battle.',
  },
  {
    area: 'Windows & Pi 5 OS',
    control: 'Native Windows App (PlatyPi.exe) & Raspberry Pi 5 OS Builders',
    whatItDoes: 'Generates the standalone PlatyPi.exe, PlatyPi-Windows-Native-Kit.zip (with LAN phone pairing & Electron tray kit), PlatyPi-PiOS-Bootfs-Bundle.zip, PlatyPi-Pi5-Imager.sh, and PlatyPi-Pi5-OneShot.sh.',
    ruleOrCooldown: 'Verified chunked downloads · SHA-256 signed manifests in Control Center',
    howToUse: 'Open Device & OS -> Pi 5 OS & APK to download installers for Windows 11/10, Raspberry Pi 5, or Android APK.',
  },
];

const PI5_ACCESS_SNIPPET = `# Raspberry Pi 5 Flagship OS — Direct Browser Access (No Client Install Required)
# 1) Built-in Wi-Fi Hotspot (connect any laptop, tablet, or phone to SSID: PlatyPi-5G):
#      http://10.42.0.1:3000   or   http://platypi.local:3000
# 2) USB-C Ethernet Gadget Mode (single USB-C cable from laptop/phone to Pi 5):
#      http://10.55.0.1:3000
# 3) Native Windows App & Android Companion App:
#      Install PlatyPi.exe (Windows 11/10) or PlatyPi.apk (Android offline + Pi 5 SSH Link)`;

const EVOLUTION_TABLE = [
  { stage: 'Stage 1 (Starter)', xp: '0 XP', bond: '0%', skills: '0', gear: '0 Tier 2', benefit: 'Baseline speed (~1.0x) and ~75% accuracy' },
  { stage: 'Stage 2 (Analyst / Specialist)', xp: '200–250 XP', bond: '55%', skills: '3 Passed', gear: '0 Tier 2', benefit: '+10 all stats · Faster parsing & ~84% accuracy' },
  { stage: 'Stage 3 (Cyber-Ranger / Warden)', xp: '480 XP', bond: '66%', skills: '5 Passed', gear: '1 Tier 2', benefit: '3D Apex tier unlock · Wideband & multi-tool accuracy boost' },
  { stage: 'Stage 4 (Apex Armored Form)', xp: '820 XP', bond: '76%', skills: '8 Passed', gear: '2 Tier 2', benefit: 'Armored tactical form · ~2.5x speed & ~95% accuracy' },
  { stage: 'Stage 5 (Aussie Kaiju Form)', xp: '1,250 XP', bond: '88%', skills: '12 Passed', gear: '2 Tier 2', benefit: 'Colossal 3D Aussie Kaiju · Up to 6x speed & ~99% accuracy' },
  { stage: 'Stage 6 (Sovereign / Legend)', xp: '1,850 XP', bond: '95%', skills: '16 Passed', gear: '3 Tier 2', benefit: 'Peak orbital cyberpunk Legend form · Maximum precision & speed' },
];

const AREAS: GuideSectionFilter[] = [
  'All',
  'Cloud Sync & Shell',
  'Cockpit & 8-Gotchi',
  'Recon & RF',
  'Captures & SDR',
  'Audio & BLE',
  'Tools, CLI & Bounty',
  'Defense, OpenWrt & Tor',
  'Akademia & Arena',
  'Windows & Pi 5 OS',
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
  const [isDownloadingManual, setIsDownloadingManual] = useState(false);
  const [manualStatus, setManualStatus] = useState('');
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
  const androidOnlineApkPath = '/api/android-apk?mode=hosted';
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

  const handleDownloadOnlineApk = async () => {
    setIsDownloadingApk(true);
    setApkStatus('Packaging PlatyPi-Online.apk (launches directly online over cell data / Wi-Fi)...');
    const result = await downloadFromEndpoint(androidOnlineApkPath, 'PlatyPi-Online.apk', {
      onProgress: ({ loadedBytes, totalBytes, percent }) => {
        setApkStatus(
          `Downloading PlatyPi-Online.apk: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
        );
      },
    });
    setIsDownloadingApk(false);
    if (result.ok) {
      const sizeLabel = formatDownloadSize(result.bytes);
      setApkStatus(
        `Verified online APK ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Install it over your old APK to launch straight into Online Mode over phone data or Wi-Fi.`
      );
    } else {
      setApkStatus(result.error);
    }
  };

  const handleDownloadWatchApk = async () => {
    setIsDownloadingApk(true);
    setApkStatus('Packaging Wear OS PlatyPi-GalaxyWatch.apk (with port 3000 Phone Host)...');
    const result = await downloadFromEndpoint('/api/watch-apk', 'PlatyPi-GalaxyWatch.apk', {
      onProgress: ({ loadedBytes, totalBytes, percent }) => {
        setApkStatus(
          `Downloading PlatyPi-GalaxyWatch.apk: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
        );
      },
    });
    setIsDownloadingApk(false);
    if (result.ok) {
      const sizeLabel = formatDownloadSize(result.bytes);
      setApkStatus(
        `Verified signed Galaxy Watch APK ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Sideload via Wireless ADB: adb install -r PlatyPi-GalaxyWatch.apk.`
      );
    } else {
      setApkStatus(result.error);
    }
  };

  const handleDownloadWatchKit = async () => {
    setIsDownloadingApkKit(true);
    setApkStatus('Packaging PlatyPi-GalaxyWatch-Source-Kit.zip...');
    const result = await downloadFromEndpoint('/api/watch-apk-kit', 'PlatyPi-GalaxyWatch-Source-Kit.zip', {
      onProgress: ({ loadedBytes, totalBytes, percent }) => {
        setApkStatus(
          `Downloading PlatyPi-GalaxyWatch-Source-Kit.zip: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
        );
      },
    });
    setIsDownloadingApkKit(false);
    if (result.ok) {
      const sizeLabel = formatDownloadSize(result.bytes);
      setApkStatus(
        `Verified Galaxy Watch Source Kit ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}.`
      );
    } else {
      setApkStatus(result.error);
    }
  };

  const FIRMWARE_LOGO_URL = '/src/assets/images/platypi_firmware_logo_1796663874803.jpg';

  const handleDownloadManualPdf = async () => {
    setIsDownloadingManual(true);
    setManualStatus('Downloading PlatyPi-OS-1.1-User-Manual.pdf...');
    const res = await downloadFromEndpoint(
      '/api/manual/pdf',
      'PlatyPi-OS-1.1-User-Manual.pdf',
      {
        onProgress: ({ loadedBytes, totalBytes, percent }) => {
          setManualStatus(
            `Downloading PlatyPi-OS-1.1-User-Manual.pdf: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
          );
        },
      }
    );
    setIsDownloadingManual(false);
    if (res.ok) {
      const sizeLabel = formatDownloadSize(res.bytes);
      setManualStatus(
        `Verified PDF ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. If your viewer blocks direct PDF blobs, use Save Manual (.zip) or Open PDF.`
      );
    } else {
      setManualStatus(`${res.error} Try Save Manual (.zip) or Open PDF.`);
    }
  };

  const handleDownloadManualZip = async () => {
    setIsDownloadingManual(true);
    setManualStatus('Packaging PlatyPi-OS-1.1-User-Manual-PDF.zip...');
    const res = await downloadFromEndpoint(
      '/api/manual/pdf?wrap=zip',
      'PlatyPi-OS-1.1-User-Manual-PDF.zip',
      {
        onProgress: ({ loadedBytes, totalBytes, percent }) => {
          setManualStatus(
            `Downloading PlatyPi-OS-1.1-User-Manual-PDF.zip: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
          );
        },
      }
    );
    setIsDownloadingManual(false);
    if (res.ok) {
      const sizeLabel = formatDownloadSize(res.bytes);
      setManualStatus(
        `Downloaded ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Unzip it to open PlatyPi-OS-1.1-User-Manual.pdf cleanly in any viewer.`
      );
    } else {
      setManualStatus(res.error);
    }
  };

  return (
    <section aria-label="PlatyPi OS Architecture, Windows and Pi 5 Installation Guide" className="space-y-7">
      {/* Header */}
      <div className="border-b border-[#222D3A] pb-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-mono text-[#14B8A6]">
            6 Workspaces · 20 Views · 8 Evolving Companions · 64 Tools · 26 Drivers
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#F8FAFC]">
            PlatyPi OS Field Manual — Architecture, Features &amp; Setup
          </h1>
          <p className="text-sm text-[#9FB0C3] max-w-3xl leading-relaxed">
            PlatyPi OS is a passive, receive-only cybersecurity &amp; RF inspection workspace that runs online or offline across <strong className="text-[#EDF2F7]">Windows 11/10 (USB &amp; PlatyPi.exe)</strong>, <strong className="text-[#EDF2F7]">Kali &amp; Parrot Linux (USB overlay)</strong>, <strong className="text-[#EDF2F7]">Raspberry Pi 5 OS (SSD)</strong>, and <strong className="text-[#EDF2F7]">Android standalone (PlatyPi.apk + USB OTG)</strong>—with cross-device <strong className="text-[#5EEAD4]">Cloud Sync</strong>.
          </p>
          {manualStatus && (
            <p className="text-xs font-mono text-[#5EEAD4] pt-1">{manualStatus}</p>
          )}
          <InlineVerifiedSaveLinks
            filenames={[
              'PlatyPi-OS-1.1-User-Manual.pdf',
              'PlatyPi-OS-1.1-User-Manual-PDF.zip',
            ]}
            className="pt-1"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto shrink-0">
          <button
            type="button"
            disabled={isDownloadingManual}
            data-testid="download-user-manual-pdf"
            onClick={handleDownloadManualPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#E65C2E] hover:bg-[#cf5127] text-white font-semibold text-xs transition-colors whitespace-nowrap shrink-0 shadow-md disabled:opacity-60"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isDownloadingManual ? 'Preparing...' : 'Download Manual (PDF)'}</span>
          </button>
          <button
            type="button"
            disabled={isDownloadingManual}
            data-testid="download-user-manual-zip"
            onClick={handleDownloadManualZip}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#334155] bg-[#131B26] hover:bg-[#1B2635] text-[#E2E8F0] font-semibold text-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Save Manual (.zip)</span>
          </button>
          <a
            href="/PlatyPi-OS-1.1-User-Manual.pdf"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="open-user-manual-pdf"
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#334155] bg-[#0F151D] hover:bg-[#1A2431] text-[#CBD5E1] font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Open PDF</span>
          </a>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('flash-drive')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#14B8A6] text-[#042F2E] font-semibold text-xs hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 shadow-md"
            >
              Open Device &amp; OS Studio &rarr;
            </button>
          )}
        </div>
      </div>

      {/* What Is PlatyPi OS + 6-Workspace & Cloud Sync Overview */}
      <div
        data-testid="guide-architecture-overview"
        className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono text-[#5EEAD4]">What Is PlatyPi OS? · System Tour</p>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC] mt-0.5">
              6 Workspaces, 8 Companions &amp; Cross-Device Cloud Sync
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#5EEAD4] px-2.5 py-1 rounded border border-[#14B8A6]/40 bg-[#0B1C1B] self-start sm:self-auto">
            <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Operator Sync Code Ready</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-4 space-y-1.5">
            <p className="font-mono text-[11px] text-[#5EEAD4]">1. Cockpit (Overview · Hardware Gear · Scripts)</p>
            <p className="text-[#CBD5E1] leading-relaxed">
              Train all 8 Gotchis across 6 Evolution Stages, track Cyber Pet Bond &amp; IQ Drills, run Multi-Gotchi Squad Ops, manage RF gear, and build safe scripts via the Hybrid AI Router (<code className="text-slate-200">llama.cpp</code> &harr; Gemini).
            </p>
          </div>
          <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-4 space-y-1.5">
            <p className="font-mono text-[11px] text-[#5EEAD4]">2. Recon &amp; RF (Radar Skymap · Captures · Audio &amp; BLE · API Keys)</p>
            <p className="text-[#CBD5E1] leading-relaxed">
              Real-signal 3D ADS-B + Wi-Fi/BLE radar, <strong className="text-[#F8FAFC]">Unified Wi-Fi Monitor</strong> (Packets, EAPOL Handshakes &amp; Deauth Detector + Band/Channel Hopper), <code className="text-slate-200">/captures</code> Wireshark auto-export checkboxes, HackRF/RTL-SDR waterfalls, and Ubertooth One BLE 5.0 sniffing.
            </p>
          </div>
          <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-4 space-y-1.5">
            <p className="font-mono text-[11px] text-[#5EEAD4]">3. Tools &amp; CLI (GitHub Tools · Kali CLI · Drivers · Bug Bounty)</p>
            <p className="text-[#CBD5E1] leading-relaxed">
              Sandboxed Bash/Python/Node IDE with <strong className="text-[#F8FAFC]">Plain-English AI Defensive Script Builder</strong>, SecLists Wordlists Vault, MT7921AU &amp; Npcap driver probes, and Tassiegotchi wildcard scope + CVSS v3.1 Bug Bounty vault.
            </p>
          </div>
          <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-4 space-y-1.5">
            <p className="font-mono text-[11px] text-[#5EEAD4]">4. Defense &amp; Net (Defense Lab · OpenWrt AP · Tor)</p>
            <p className="text-[#CBD5E1] leading-relaxed">
              Passive DNS/SPF/DKIM/DMARC/RDAP OSINT, Deep Research briefs, endpoint hardening checklists, CassoGotchi OpenWrt <code className="text-slate-200">hostapd</code>/<code className="text-slate-200">dnsmasq</code> audits, and Tor proxy checks.
            </p>
          </div>
          <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-4 space-y-1.5">
            <p className="font-mono text-[11px] text-[#5EEAD4]">5. Akademia (Training Hub · Versus Arena)</p>
            <p className="text-[#CBD5E1] leading-relaxed">
              OSINT Academy quizzes, rotating Monthly CTFs awarding Evolution Points (EP), mutual-opt-in 2-Player drills, and live WebSocket 1v1&ndash;6v6 Cyber Range battles.
            </p>
          </div>
          <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-4 space-y-1.5">
            <p className="font-mono text-[11px] text-[#5EEAD4]">6. Device &amp; OS + Cross-Device Cloud Sync</p>
            <p className="text-[#CBD5E1] leading-relaxed">
              Build Windows, Raspberry Pi 5, and Android installers; verify signed releases in Control Center; and sync progress across devices via the header <strong className="text-[#F8FAFC]">Cloud Sync</strong> button.
            </p>
          </div>
        </div>
      </div>

      {/* Official Firmware Crest Showcase (8-Gotchi Roster) */}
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
              Official Firmware Identity · Founding Triad &amp; 8-Gotchi Cyber Roster
            </p>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
              PlatyPi Firmware Crest
            </h2>
            <p className="text-xs text-[#9FB0C3] max-w-xl leading-relaxed">
              Honors the founding triad — <strong className="text-[#E2E8F0]">Platygotchi</strong>, <strong className="text-[#E2E8F0]">Koalagotchi</strong>, and <strong className="text-[#E2E8F0]">Gatorgotchi</strong> — leading all 8 PlatyPi OS companions alongside <strong className="text-[#E2E8F0]">Dingogotchi</strong>, <strong className="text-[#E2E8F0]">Echidnagotchi</strong>, <strong className="text-[#E2E8F0]">Wombatgotchi</strong>, <strong className="text-[#E2E8F0]">Tassiegotchi</strong>, and <strong className="text-[#E2E8F0]">CassoGotchi</strong> across 6 Evolution Stages.
            </p>
            {logoStatus && (
              <p className="text-xs font-mono text-[#5EEAD4] pt-1">{logoStatus}</p>
            )}
            <InlineVerifiedSaveLinks filenames={['PlatyPi-Firmware-Logo.jpg']} className="pt-1" />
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
                <strong className="text-[#F8FAFC]">Inject PlatyPi OS onto bootfs:</strong> In the <strong className="text-[#F8FAFC]">Pi 5 OS &amp; APK</strong> tab, download <span className="font-mono">PlatyPi-PiOS-Bootfs-Bundle.zip</span>, unzip, and run <span className="font-mono text-[#E2E8F0]">inject-bootfs.ps1</span> (Windows) or <span className="font-mono text-[#E2E8F0]">bash ./inject-bootfs.sh</span> (macOS/Linux).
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

      {/* Windows 11 / 10 x64 Native App Installation Guide */}
      <div
        data-testid="guide-windows-install-section"
        className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono text-[#5EEAD4] inline-flex items-center gap-1.5">
              <Laptop className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Windows 11 / 10 x64 · Native Desktop App &amp; Full Kit (.zip)</span>
            </p>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC] mt-0.5">
              Windows Installation Guide (PlatyPi.exe + Drivers + Phone LAN Bridge)
            </h2>
          </div>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('flash-drive')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#14B8A6]/50 bg-[#0B1C1B] hover:bg-[#112A28] text-[#5EEAD4] transition-colors self-start sm:self-auto"
            >
              <Laptop className="w-4 h-4" aria-hidden="true" />
              Open Windows Installer Card
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#CBD5E1] leading-relaxed">
          <ol className="list-decimal list-inside space-y-2">
            <li>
              <strong className="text-[#F8FAFC]">Pick Your Package:</strong> In <strong className="text-[#F8FAFC]">Device &amp; OS &rarr; Pi 5 OS &amp; APK</strong>, choose <span className="font-mono text-[#5EEAD4]">Download PlatyPi.exe</span> for a single standalone launcher, <span className="font-mono text-[#5EEAD4]">Download Full Kit (.zip)</span> for <code className="font-mono">PlatyPi-Windows-Native-Kit.zip</code> (includes <code className="font-mono">Install-PlatyPi-Windows.ps1</code>, shortcuts &amp; Electron NSIS/Tray kit), or copy the One-Line PowerShell Launcher.
            </li>
            <li>
              <strong className="text-[#F8FAFC]">Install &amp; Launch:</strong> Run <span className="font-mono text-[#E2E8F0]">PlatyPi.exe</span> (or extract the kit and run <span className="font-mono text-[#E2E8F0]">Install-PlatyPi-Windows.ps1</span>). It launches a dedicated chromeless Edge/Chrome window wired to your live Online Server URL with automatic offline hybrid fallback.
            </li>
          </ol>
          <ol start={3} className="list-decimal list-inside space-y-2">
            <li>
              <strong className="text-[#F8FAFC]">Optional Hardware Drivers:</strong> For live packet capture and USB radios, open <strong className="text-[#F8FAFC]">Tools &amp; CLI &rarr; Drivers</strong> and install <strong className="text-[#5EEAD4]">Npcap + Wireshark (tshark)</strong> plus USB serial COM drivers (CP210x / CH9102 / ESP32-S3) for Heltec T114, Biscuit Wardrivers, or HackRF.
            </li>
            <li>
              <strong className="text-[#F8FAFC]">Android Phone LAN Pairing:</strong> Toggle <strong className="text-[#F8FAFC]">LAN Access</strong> before downloading the Windows kit, apply the Private Wi-Fi firewall rule for port <code className="font-mono">3000</code>, and pair your phone over hotspot, LAN, or Tailscale.
            </li>
          </ol>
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
              Compiled cockpit, all 8 Gotchis, and local tools run directly on Android with zero Pi 5 required—using your phone&apos;s Wi-Fi whenever online connectivity or Cloud Sync is needed.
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
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isDownloadingApk ? 'Packaging...' : 'Download PlatyPi.apk (Standalone)'}</span>
          </button>

          <button
            type="button"
            disabled={isDownloadingApk}
            data-testid="guide-download-android-online-apk"
            onClick={handleDownloadOnlineApk}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Wifi className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Download PlatyPi-Online.apk (Cell / Wi-Fi)</span>
          </button>

          {onOpenPi5SshLinkPopup && (
            <button
              type="button"
              data-testid="guide-preview-pi5-ssh-popup"
              onClick={() => onOpenPi5SshLinkPopup(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold border border-[#14B8A6]/45 bg-[#0B2A27] hover:bg-[#0E3632] text-[#5EEAD4] transition-colors whitespace-nowrap shrink-0"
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
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#E2E8F0] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isDownloadingApkZip ? 'Zipping...' : 'Save PlatyPi-APK.zip (Preview-Safe)'}</span>
          </button>

          <button
            type="button"
            disabled={isDownloadingApkKit}
            data-testid="guide-download-android-kit"
            onClick={handleDownloadAndroidKit}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold border border-[#334155] bg-[#0B0F14] hover:bg-[#161E28] text-[#CBD5E1] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isDownloadingApkKit ? 'Packaging Kit...' : 'Android Studio Source Kit (.zip)'}</span>
          </button>

          <button
            type="button"
            disabled={isDownloadingApk}
            data-testid="guide-download-watch-apk"
            onClick={handleDownloadWatchApk}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border border-[#14B8A6]/50 bg-[#0B2A27] hover:bg-[#0E3632] text-[#5EEAD4] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Watch className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Download PlatyPi-GalaxyWatch.apk</span>
          </button>

          <button
            type="button"
            disabled={isDownloadingApkKit}
            data-testid="guide-download-watch-kit"
            onClick={handleDownloadWatchKit}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold border border-[#334155] bg-[#0B0F14] hover:bg-[#161E28] text-[#CBD5E1] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Watch Source Kit (.zip)</span>
          </button>

          {readyApkDownload?.objectUrl && (
            <a
              href={readyApkDownload.objectUrl}
              download={readyApkDownload.filename}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono text-[#5EEAD4] border border-[#14B8A6]/40 bg-[#0B1C1B] whitespace-nowrap shrink-0"
            >
              Re-save {readyApkDownload.filename}
            </a>
          )}
        </div>

        {/* How to launch in Online Mode over phone data or Wi-Fi */}
        <div className="p-3.5 rounded-lg border border-[#1E3A4C] bg-[#0A1319] text-xs text-[#CBD5E1] space-y-1.5 leading-relaxed">
          <div className="font-semibold text-[#5EEAD4]">
            How to Launch in Online Mode (Phone Data or Wi-Fi)
          </div>
          <ol className="list-decimal list-inside space-y-1 text-[11px]">
            <li>
              <strong className="text-white">Reinstall the newly built APK:</strong> Download either <span className="font-mono text-[#5EEAD4]">PlatyPi.apk (Standalone)</span> (auto-switches online over cell/Wi-Fi with zero server needed) or <span className="font-mono text-[#38BDF8]">PlatyPi-Online.apk</span> (loads the live web server directly on launch) and install it over any older version.
            </li>
            <li>
              <strong className="text-white">Confirm phone internet &amp; permissions:</strong> Turn off Airplane Mode so mobile data or Wi-Fi is active; allow Network access when prompted.
            </li>
            <li>
              <strong className="text-white">Check live status inside the app:</strong> Tap the top-right <strong className="text-white">Online / Cloud</strong> icon to see live OSINT, ADS-B airspace, and ISS status—or paste your hosted server URL for Gemini AI and Cloud Sync.
            </li>
          </ol>
        </div>

        {apkStatus && (
          <div className="text-xs font-mono text-[#5EEAD4] bg-[#0B0F14] border border-[#1E293B] rounded-lg px-3 py-2 space-y-2">
            <p>{apkStatus}</p>
            <InlineVerifiedSaveLinks
              filenames={[
                'PlatyPi.apk',
                'PlatyPi-Online.apk',
                'PlatyPi-APK.zip',
                'PlatyPi-Android-APK-Kit.zip',
                'PlatyPi-GalaxyWatch.apk',
                'PlatyPi-GalaxyWatch-Source-Kit.zip',
              ]}
            />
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
