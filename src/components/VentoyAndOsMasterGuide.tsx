import React, { useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Download,
  HardDrive,
  Laptop,
  Layers,
  ShieldCheck,
  Smartphone,
  Terminal,
  Usb,
  Wrench,
} from 'lucide-react';
import { downloadFromEndpoint, formatDownloadSize } from '../utils/browserDownload';

export type PlaybookOsId = 'windows' | 'macos' | 'kali' | 'parrot' | 'pios' | 'android';

interface PlatyPiVariantEntry {
  variantName: string;
  targetHostOs: string;
  filename: string;
  ventoyPath: string;
  notes: string;
}

interface OsPlaybook {
  id: PlaybookOsId;
  shortLabel: string;
  fullName: string;
  deliveryType: string;
  targetHostLabel: string;
  variantFilename: string;
  launchHint: string;
  portableRunTitle: string;
  portableRunSteps: string[];
  installTitle: string;
  installSteps: string[];
  afterInstallSteps: string[];
  hardwareNotes: string[];
  commandTitle: string;
  commandSnippet: string;
  troubleshooting: string;
}

const PLATYPI_VARIANT_CATALOG: PlatyPiVariantEntry[] = [
  {
    variantName: 'PlatyPi OS for Windows',
    targetHostOs: 'Existing Windows 11 / 10 (x64)',
    filename: 'PlatyPi.exe + Launch-PlatyPi.bat',
    ventoyPath: '/PlatyPi/',
    notes: 'Native Windows launcher with system-tray control & optional portable Node.js v22 on USB — zero Windows reinstall.',
  },
  {
    variantName: 'PlatyPi OS for Mac',
    targetHostOs: 'Existing macOS (Apple Silicon M1–M4 & Intel)',
    filename: 'PlatyPi-macOS.command + Launch-PlatyPi.sh',
    ventoyPath: '/PlatyPi/',
    notes: 'Auto-detects arm64 vs x86_64 macOS on your exFAT Ventoy drive and runs cleanly right over your existing Mac.',
  },
  {
    variantName: 'PlatyPi OS for Kali Linux',
    targetHostOs: 'Existing Kali Linux (x64 / arm64)',
    filename: 'PlatyPi-Kali.run + Launch-PlatyPi.sh',
    ventoyPath: '/PlatyPi/',
    notes: 'Hooks straight into Kali\'s installed tshark, iw, nmcli, BlueZ, and SDR packages without replacing Kali.',
  },
  {
    variantName: 'PlatyPi OS for Parrot OS',
    targetHostOs: 'Existing Parrot OS Security / Home',
    filename: 'PlatyPi-Parrot.run + Launch-PlatyPi.sh',
    ventoyPath: '/PlatyPi/',
    notes: 'Tailored launcher for Parrot MATE/KDE desktops with automatic adapter and Wireshark/BlueZ detection.',
  },
  {
    variantName: 'PlatyPi OS for Raspberry Pi',
    targetHostOs: 'Existing Pi OS (USB) OR Dedicated Pi 5 / Pi 4 SD Card',
    filename: 'PlatyPi-PiOS.run + PlatyPi-Pi4-Pi5-SD-Kit.zip',
    ventoyPath: '/PlatyPi/ (USB) & microSD via Pi Imager',
    notes: 'Run PlatyPi-PiOS.run on any existing Pi OS, OR flash the Pi 5/4 SD kit for direct SD boot with 5" & 7" Pi Touch 2 support.',
  },
  {
    variantName: 'PlatyPi OS for Android',
    targetHostOs: 'Android 7–15 Phones & Tablets',
    filename: 'PlatyPi.apk + PlatyPi-Termux.sh',
    ventoyPath: '/PlatyPi/',
    notes: '100% locally stored & run offline Android app (no web link required), plus optional Termux local backend.',
  },
];

const VENTOY_TREE_SNIPPET = `VENTOY (exFAT Flash Drive Root — Run Portably Over Host OS OR Install Permanently)
├── ventoy/
│   └── ventoy.json                      <- Optional Ventoy config keeping the stick tidy
└── PlatyPi/                             <- Extracted directly from PlatyPi-USB.zip
    ├── PlatyPi.exe                      <- Run PlatyPi OS for Windows portably off USB
    ├── PlatyPi-macOS.command            <- Run PlatyPi OS for Mac portably off USB
    ├── PlatyPi-Kali.run                 <- Run PlatyPi OS for Kali Linux portably off USB
    ├── PlatyPi-Parrot.run               <- Run PlatyPi OS for Parrot OS portably off USB
    ├── PlatyPi-PiOS.run                 <- Run PlatyPi OS for Raspberry Pi portably off USB
    ├── PlatyPi.apk                      <- PlatyPi OS for Android (100% local offline APK)
    ├── PlatyPi-Termux.sh                <- Optional Android Termux local server
    ├── Launch-PlatyPi.bat               <- Permanent Windows install (+ models) & launch
    ├── Launch-PlatyPi.sh                <- Permanent Mac/Kali/Parrot/PiOS install & launch
    ├── Download-AI-Models.bat           <- 1-Click Edge 4B + Big Brain downloader (Windows)
    ├── Download-AI-Models-macOS.command <- 1-Click Edge 4B + Big Brain downloader (Mac)
    ├── Download-AI-Models.sh            <- 1-Click Edge 4B + Big Brain downloader (Pi5/Linux)
    └── platypi_system/
        ├── .ventoyignore                <- Keeps Ventoy's boot list clean
        ├── models/                      <- LOCAL AI MODELS VAULT (.gguf weights saved here!)
        │   ├── README-AI-MODELS.txt     <- Direct Hugging Face links & setup steps
        │   ├── models-manifest.json     <- Edge 4B + Big Brain 27B/14B catalog
        │   ├── gemma-4-E4B-it-Q4_K_M.gguf     (downloaded via Download-AI-Models.*)
        │   └── Qwen3.5-27B-Q4_K_M.gguf        (downloaded via Download-AI-Models.*)
        ├── platypi_router.py            <- Smart auto-wake Edge 4B / Big Brain router
        ├── portable-server.mjs          <- Zero-dependency local PlatyPi OS runtime
        ├── release-info.json            <- Auto-synced SHA-256 build fingerprint
        ├── USB-QUICKSTART.txt           <- Offline copy of this multi-OS handbook
        └── dist/                        <- Pre-built PlatyPi OS web cockpit & assets`;

const QUICK_LAUNCH_MATRIX = [
  { hostOs: 'Windows 11 / 10', variant: 'PlatyPi OS for Windows', entryFile: 'PlatyPi.exe (or Launch-PlatyPi.bat)', notes: 'Double-click in File Explorer' },
  { hostOs: 'Apple macOS (M1–M4 / Intel)', variant: 'PlatyPi OS for Mac', entryFile: 'PlatyPi-macOS.command (or Launch-PlatyPi.sh)', notes: 'Right-click -> Open (first run)' },
  { hostOs: 'Kali Linux', variant: 'PlatyPi OS for Kali Linux', entryFile: 'PlatyPi-Kali.run (or Launch-PlatyPi.sh)', notes: 'Run in Terminal from mounted USB' },
  { hostOs: 'Parrot OS', variant: 'PlatyPi OS for Parrot OS', entryFile: 'PlatyPi-Parrot.run (or Launch-PlatyPi.sh)', notes: 'Run in MATE Terminal from mounted USB' },
  { hostOs: 'Raspberry Pi 5 / Pi 4', variant: 'PlatyPi OS for Raspberry Pi', entryFile: 'PlatyPi-PiOS.run OR microSD SD Kit', notes: 'Run on existing Pi OS or boot off SD' },
  { hostOs: 'Android Phone / Tablet', variant: 'PlatyPi OS for Android', entryFile: 'PlatyPi.apk (+ optional PlatyPi-Termux.sh)', notes: 'Install via USB-C OTG or direct download' },
];

const PER_OS_PLAYBOOKS: OsPlaybook[] = [
  {
    id: 'windows',
    shortLabel: 'PlatyPi for Windows',
    fullName: 'PlatyPi OS for Windows (Runs on Existing Windows 11 & Windows 10)',
    deliveryType: 'Self-Contained PlatyPi OS Variant (PlatyPi.exe + Launch-PlatyPi.bat)',
    targetHostLabel: 'Existing Windows 11 / 10 (64-bit)',
    variantFilename: 'PlatyPi.exe',
    launchHint: 'Plug Ventoy USB into Windows -> open /PlatyPi/ -> double-click PlatyPi.exe (zero OS reinstall!)',
    portableRunTitle: 'A. Run PlatyPi OS for Windows Directly Off Your Ventoy Stick',
    portableRunSteps: [
      'Plug your Ventoy flash drive into any existing Windows 11 or Windows 10 PC and open File Explorer (Win + E).',
      'Open the Ventoy drive -> open the /PlatyPi/ folder -> double-click PlatyPi.exe.',
      'If Windows SmartScreen displays "Windows protected your PC", click More info -> Run anyway (PlatyPi runs strictly locally on http://localhost:3000).',
      'If Node.js is not installed on that host PC, PlatyPi offers once to download portable Node.js v22 LTS straight into /PlatyPi/platypi_system/node/ so your flash drive stays 100% self-contained.',
      'Your browser opens PlatyPi automatically and a PlatyPi icon appears in the Windows system tray. Right-click the tray icon -> "Stop PlatyPi & Eject Safely" before unplugging the stick.',
    ],
    installTitle: 'B. Install PlatyPi OS for Windows Locally on Your PC (Optional)',
    installSteps: [
      'Double-click /PlatyPi/Launch-PlatyPi.bat on the Ventoy stick to automatically copy PlatyPi.exe and platypi_system\\ into %LOCALAPPDATA%\\PlatyPi\\ and start it immediately.',
      'Pin %LOCALAPPDATA%\\PlatyPi\\PlatyPi.exe to your Start Menu or Desktop so you can launch PlatyPi anytime even when the Ventoy stick is unplugged.',
      'Optional packet/Wi-Fi support: right-click platypi_system\\install_wireshark_npcap_win.bat -> Run as administrator to install Wireshark + Npcap (check WinPcap compatibility + raw 802.11 support).',
      'To install as a standalone app window on Windows, open http://localhost:3000 in Edge or Chrome -> Browser Menu -> Apps -> Install PlatyPi.',
    ],
    afterInstallSteps: [
      'Whenever a new PlatyPi update drops, simply replace /PlatyPi/ on your Ventoy stick from the fresh PlatyPi-USB.zip and run Launch-PlatyPi.bat again to overwrite the local copy cleanly.',
    ],
    hardwareNotes: [
      'Heltec T114 v2 (Platypus / NaughtyPlatypusCompanion): Windows 11 loads usbser.sys automatically over USB-C — connect directly inside PlatyPi Audio & BLE -> Web Serial to fuse T114 BLE scans with your PC.',
      'HackRF One / RTL-SDR: Use Zadig (zadig.akeo.ie) once to bind the WinUSB driver so WebUSB and SDR sweeps detect the radio.',
      'USB Wi-Fi adapters (Alfa / Panda PAU0F): Use Npcap or attach inside WSL2 via usbipd-win for passive monitor captures.',
    ],
    commandTitle: 'Windows PowerShell — Auto-Detect Ventoy Stick & Launch PlatyPi OS for Windows',
    commandSnippet: `# Find /PlatyPi/PlatyPi.exe on your Ventoy flash drive and launch immediately
$p = Get-PSDrive -PSProvider FileSystem | ForEach-Object {
  foreach ($rel in @('PlatyPi\\PlatyPi.exe', 'PlatyPi.exe')) {
    $cand = Join-Path $_.Root $rel
    if (Test-Path $cand) { $cand }
  }
} | Select-Object -First 1
if ($p) { Start-Process $p } else { Write-Warning 'Extract PlatyPi-USB.zip onto your Ventoy stick first.' }`,
    troubleshooting: 'If Windows Defender or SmartScreen blocks execution from a removable USB drive, right-click PlatyPi.exe -> Properties -> check "Unblock" -> Apply, or run Launch-PlatyPi.bat to stage it cleanly under %LOCALAPPDATA%\\PlatyPi.',
  },
  {
    id: 'macos',
    shortLabel: 'PlatyPi for Mac',
    fullName: 'PlatyPi OS for Mac (Runs on Existing Apple Silicon M1–M4 & Intel Macs)',
    deliveryType: 'Self-Contained PlatyPi OS Variant (PlatyPi-macOS.command)',
    targetHostLabel: 'Existing macOS (Apple Silicon & Intel)',
    variantFilename: 'PlatyPi-macOS.command',
    launchHint: 'Plug exFAT Ventoy USB into Mac -> Finder -> Ventoy -> /PlatyPi/ -> open PlatyPi-macOS.command',
    portableRunTitle: 'A. Run PlatyPi OS for Mac Directly Off Your Ventoy Stick',
    portableRunSteps: [
      'Plug your exFAT Ventoy flash drive into your Mac (via USB-C / Thunderbolt adapter if needed). macOS mounts it automatically under /Volumes/Ventoy.',
      'Open Finder -> click Ventoy in the sidebar -> open the /PlatyPi/ folder.',
      'First run only: Right-click (or Control-click) PlatyPi-macOS.command -> select Open -> confirm Open to clear macOS Gatekeeper quarantine.',
      'PlatyPi OS for Mac automatically detects Apple Silicon (arm64) vs Intel (x86_64), uses your Mac\'s Node.js or downloads portable darwin Node.js v22 right into platypi_system/node/ on the USB, and opens http://localhost:3000.',
      'When finished, press Ctrl + C in the Terminal window and click the Eject icon next to Ventoy in Finder before unplugging.',
    ],
    installTitle: 'B. Install PlatyPi OS for Mac Locally on Your Mac (Optional)',
    installSteps: [
      'Open Terminal and run bash /Volumes/Ventoy/PlatyPi/Launch-PlatyPi.sh — it automatically detects macOS, copies PlatyPi OS for Mac into ~/Library/Application Support/PlatyPi/, and starts it immediately.',
      'After that one-time copy, you can launch PlatyPi anytime even without the Ventoy stick by running ~/Library/Application\\ Support/PlatyPi/PlatyPi-macOS.command.',
      'Optional RF & packet companion tools via Homebrew: brew install node wireshark hackrf librtlsdr.',
      'For Web Serial (Heltec T114 v2) and WebUSB (HackRF One / RTL-SDR), open http://localhost:3000 in Google Chrome, Brave, or Edge on macOS (Safari does not expose Web Serial/WebUSB).',
    ],
    afterInstallSteps: [
      'To update your local Mac install later, simply drop the new PlatyPi-USB.zip onto your Ventoy drive and re-run Launch-PlatyPi.sh.',
    ],
    hardwareNotes: [
      'Heltec T114 v2 (Platypus / NaughtyPlatypusCompanion): Appears natively as /dev/cu.usbmodem* on macOS with zero extra drivers — connect directly via Chrome Web Serial!',
      'Built-in Wi-Fi & BLE: PlatyPi OS for Mac uses macOS CoreWLAN / system diagnostics passively alongside any external Heltec T114 v2 BLE feed.',
    ],
    commandTitle: 'macOS Terminal — Clear Quarantine & Launch PlatyPi OS for Mac from Ventoy Stick',
    commandSnippet: `# Clear Gatekeeper quarantine on your Ventoy stick (one-time) & auto-launch PlatyPi OS for Mac
USB_LAUNCH=$(find /Volumes -maxdepth 4 -type f -name 'Launch-PlatyPi.sh' 2>/dev/null | head -n1)
[ -n "$USB_LAUNCH" ] && xattr -dr com.apple.quarantine "$(dirname "$USB_LAUNCH")" 2>/dev/null || true
[ -n "$USB_LAUNCH" ] && bash "$USB_LAUNCH" || echo "Insert your Ventoy USB drive first."`,
    troubleshooting: 'If macOS blocks PlatyPi-macOS.command as an "unidentified developer", go to System Settings -> Privacy & Security -> scroll down -> click "Open Anyway", or run the xattr command above once in Terminal.',
  },
  {
    id: 'kali',
    shortLabel: 'PlatyPi for Kali',
    fullName: 'PlatyPi OS for Kali Linux (Runs on Existing Kali x64 & arm64)',
    deliveryType: 'Self-Contained PlatyPi OS Variant (PlatyPi-Kali.run)',
    targetHostLabel: 'Existing Kali Linux Desktop / Laptop / VM',
    variantFilename: 'PlatyPi-Kali.run',
    launchHint: 'Plug Ventoy USB into Kali -> mount drive -> bash Launch-PlatyPi.sh (or bash PlatyPi-Kali.run)',
    portableRunTitle: 'A. Run PlatyPi OS for Kali Directly Off Your Ventoy Stick',
    portableRunSteps: [
      'Plug your Ventoy flash drive into your existing Kali Linux machine and mount the Ventoy drive in Thunar (usually /media/$USER/Ventoy or /run/media/$USER/Ventoy).',
      'Open a Terminal (Ctrl + Alt + T) and run bash /media/$USER/Ventoy/PlatyPi/Launch-PlatyPi.sh (or directly run bash PlatyPi-Kali.run).',
      'PlatyPi OS for Kali auto-detects Kali Linux via /etc/os-release, links into your existing tshark, iw, nmcli, BlueZ, and SDR binaries, and starts locally on http://localhost:3000.',
      'Your existing Kali desktop, tools, and files remain completely untouched — PlatyPi runs right over Kali with zero OS reinstall.',
    ],
    installTitle: 'B. Install PlatyPi OS for Kali Locally & Enable Hardware Groups',
    installSteps: [
      'Running Launch-PlatyPi.sh automatically stages PlatyPi OS for Kali into ~/.local/share/PlatyPi/ so you can run it offline anytime even with the Ventoy stick unplugged.',
      'Add your user once to hardware groups so Heltec T114 v2, BLE dongles, and Wireshark/tshark work without root: sudo usermod -aG dialout,bluetooth,plugdev,wireshark "$USER" (then log out and back in).',
      'Optional desktop shortcut: copy platypi_system/PlatyPi-OS.desktop into ~/.local/share/applications/ so PlatyPi appears in your Kali application menu.',
    ],
    afterInstallSteps: [
      'Re-run Launch-PlatyPi.sh from an updated Ventoy stick anytime to sync new PlatyPi builds into ~/.local/share/PlatyPi/.',
    ],
    hardwareNotes: [
      'External USB Wi-Fi adapters (Alfa AWUS036ACH / Panda PAU0F / TL-WN722N): Native iw / monitor-mode support pairs seamlessly with Kali\'s internal Wi-Fi for PlatyPi Sensor Fusion.',
      'Heltec T114 v2 (Platypus & NaughtyPlatypusCompanion): Appears immediately at /dev/ttyACM0 over USB-C CDC — connect inside PlatyPi Audio & BLE or Sensor Fusion Hub.',
      'HackRF One & RTL-SDR: Run sudo apt install -y hackrf rtl-sdr tshark bluez if not already installed on your Kali build.',
    ],
    commandTitle: 'Kali Linux Terminal — Enable Hardware Groups & Launch PlatyPi OS for Kali',
    commandSnippet: `# 1. One-time hardware permissions (Heltec T114 v2, BLE, Wireshark, SDR)
sudo apt update && sudo apt install -y nodejs tshark bluez wireless-tools hackrf rtl-sdr
sudo usermod -aG dialout,bluetooth,plugdev,wireshark "$USER"

# 2. Auto-detect Ventoy USB & launch PlatyPi OS for Kali
s=$(find /media /run/media /mnt -maxdepth 4 -type f -name 'Launch-PlatyPi.sh' 2>/dev/null | head -n1)
[ -n "$s" ] && bash "$s" || echo "Mount your Ventoy USB drive in Thunar first."`,
    troubleshooting: 'If bash reports Permission denied when running directly off an exFAT USB mount (noexec mount flag), always invoke it via bash Launch-PlatyPi.sh or bash PlatyPi-Kali.run — it stages an executable copy into ~/.local/share/PlatyPi/ automatically.',
  },
  {
    id: 'parrot',
    shortLabel: 'PlatyPi for Parrot',
    fullName: 'PlatyPi OS for Parrot OS (Runs on Existing Parrot Security / Home)',
    deliveryType: 'Self-Contained PlatyPi OS Variant (PlatyPi-Parrot.run)',
    targetHostLabel: 'Existing Parrot OS Security / Home Edition',
    variantFilename: 'PlatyPi-Parrot.run',
    launchHint: 'Plug Ventoy USB into Parrot OS -> mount drive -> bash Launch-PlatyPi.sh (or bash PlatyPi-Parrot.run)',
    portableRunTitle: 'A. Run PlatyPi OS for Parrot Directly Off Your Ventoy Stick',
    portableRunSteps: [
      'Plug your Ventoy flash drive into your existing Parrot OS computer and click the Ventoy volume in Caja to mount it (typically /media/$USER/Ventoy).',
      'Open MATE Terminal and run bash /media/$USER/Ventoy/PlatyPi/Launch-PlatyPi.sh (or bash PlatyPi-Parrot.run).',
      'PlatyPi detects Parrot OS automatically, pulls portable Node.js if needed, hooks into Parrot\'s built-in Wireshark/tshark/BlueZ stack, and opens http://localhost:3000.',
    ],
    installTitle: 'B. Keep PlatyPi OS for Parrot Installed Locally on Parrot OS',
    installSteps: [
      'Launch-PlatyPi.sh caches the full PlatyPi OS for Parrot runtime under ~/.local/share/PlatyPi/ so you can launch it directly from Parrot even after ejecting the USB drive.',
      'Grant non-root serial/BLE/packet access once: sudo usermod -aG dialout,bluetooth,plugdev,wireshark "$USER", then log out and back in.',
      'Keep your underlying Parrot system updated using sudo parrot-upgrade (never plain apt upgrade).',
    ],
    afterInstallSteps: [
      'Plug in an updated Ventoy drive and re-run Launch-PlatyPi.sh whenever you want to apply the latest PlatyPi OS release.',
    ],
    hardwareNotes: [
      'Parrot Security ships with Wireshark, tshark, Bluetooth tools, and wireless utilities pre-installed — PlatyPi OS for Parrot detects them automatically at launch.',
      'Heltec T114 v2 (Platypus / NaughtyPlatypusCompanion): Plug in over USB-C and check ls /dev/ttyACM* ; binds directly for external BLE fusion.',
    ],
    commandTitle: 'Parrot OS Terminal — Verify RF Adapters & Launch PlatyPi OS for Parrot',
    commandSnippet: `# 1. Check attached Heltec T114 v2, BLE, and Wi-Fi adapters
ls -l /dev/ttyACM* /dev/ttyUSB* 2>/dev/null; hciconfig; iw dev

# 2. Auto-detect Ventoy USB & launch PlatyPi OS for Parrot
s=$(find /media /run/media /mnt -maxdepth 4 -type f -name 'Launch-PlatyPi.sh' 2>/dev/null | head -n1)
[ -n "$s" ] && bash "$s" || echo "Open Ventoy in Caja file manager to mount the flash drive first."`,
    troubleshooting: 'If exFAT mounts with noexec on Parrot OS, run bash /media/$USER/Ventoy/PlatyPi/Launch-PlatyPi.sh (with the explicit bash prefix) so it copies into ~/.local/share/PlatyPi/ and executes cleanly.',
  },
  {
    id: 'pios',
    shortLabel: 'PlatyPi for Pi 5 & 4',
    fullName: 'PlatyPi OS for Raspberry Pi 5 & Pi 4 (USB Variant + Dedicated Bootable SD Card)',
    deliveryType: 'USB Variant (PlatyPi-PiOS.run) + Pi Imager SD Card Kit (PlatyPi-Pi4-Pi5-SD-Kit.zip)',
    targetHostLabel: 'Existing Raspberry Pi OS (USB) OR Standalone Pi 5 / Pi 4 Bootable SD Card',
    variantFilename: 'PlatyPi-PiOS.run & PlatyPi-Pi4-Pi5-SD-Kit.zip',
    launchHint: 'Run PlatyPi-PiOS.run on an existing Pi OS — OR flash the dedicated Pi 5/4 SD Card image in Raspberry Pi Imager!',
    portableRunTitle: 'A. Run PlatyPi OS for Raspberry Pi Off Your Ventoy Stick (Existing Pi OS)',
    portableRunSteps: [
      'Already running Raspberry Pi OS (64-bit Bookworm) on your Pi 5 or Pi 4? Plug your Ventoy flash drive into a blue USB 3.0 port.',
      'Open Terminal on the Pi and run bash /media/$USER/*/PlatyPi/Launch-PlatyPi.sh (or bash PlatyPi-PiOS.run).',
      'PlatyPi auto-detects arm64 Raspberry Pi OS, starts locally on http://localhost:3000, and fuses your Pi\'s onboard Wi-Fi/BLE with any attached Heltec T114 v2 or USB Wi-Fi/BLE dongles.',
    ],
    installTitle: 'B. Flash a Dedicated Self-Booting PlatyPi OS microSD Card in Raspberry Pi Imager (Pi 5 & Pi 4)',
    installSteps: [
      'Download PlatyPi-Pi4-Pi5-SD-Kit.zip from the Raspberry Pi OS tab above and extract it on your computer.',
      'Method A (Fastest — works on Windows, Mac, or Linux right now): Open Raspberry Pi Imager ("Pi Flasher") -> Choose Device: Raspberry Pi 5 or Pi 4 -> Choose OS: Raspberry Pi OS (64-bit) -> Choose Storage: microSD card (32 GB+ A2) -> Next -> Write.',
      'Re-insert the flashed microSD card so the "bootfs" drive mounts -> run flash-sd-overlay.ps1 (Windows PowerShell) or bash flash-sd-overlay.sh (Linux/macOS) from the extracted SD kit.',
      'Method B (Standalone .img.xz for "Use custom" in Pi Flasher): On Linux/WSL2 run sudo bash build-platypi-rpi-image.sh to produce PlatyPi-OS-RPi4-RPi5-arm64.img.xz -> open Pi Imager -> Choose OS -> Use custom -> Write.',
      'Insert the microSD card into your Raspberry Pi 5 or Pi 4 and power on: first-boot auto-installs PlatyPi to /opt/platypi, sets Heltec T114 v2 udev rules (/dev/platypi-t114), configures 5" & 7" Raspberry Pi Touch Display 2, starts platypi.service on port 3000, and launches full-screen Touch Kiosk!',
    ],
    afterInstallSteps: [
      'Monitor boot/service logs over SSH anytime with: journalctl -u platypi.service -f.',
      'Open from another device on your LAN at http://<pi-ip>:3000.',
    ],
    hardwareNotes: [
      'Raspberry Pi Touch Display 2 (BOTH 5" & 7" 720x1280 DSI): Plug-and-play! First-boot enables display_auto_detect=1, auto-detects 5" (1.35x HiDPI compact layout) vs 7" (1.0x native layout) via platypi-touch2-setup.sh (override anytime in /boot/firmware/platypi_os/touch2.conf via PANEL_SIZE=5 or 7, or switch live in the Touch Deck), and opens Chromium in touch-kiosk mode with the bottom Touch Dock & On-Screen Keyboard.',
      'Unified arm64 Bookworm image boots natively on BOTH Raspberry Pi 5 (BCM2712) and Raspberry Pi 4 (BCM2711) from the same SD card.',
      'Pre-installed /etc/udev/rules.d/99-platypi-t114.rules automatically binds Heltec T114 v2 (Platypus & NaughtyPlatypusCompanion), external USB BLE dongles, HackRF One, and RTL-SDR without root.',
    ],
    commandTitle: 'Windows / Linux / Mac — Inject PlatyPi onto Pi Imager SD Card or Build .img.xz',
    commandSnippet: `# Method A (Windows PowerShell right after flashing Pi OS 64-bit in Pi Imager):
powershell -ExecutionPolicy Bypass -File .\\flash-sd-overlay.ps1

# Method A (Linux / macOS right after flashing Pi OS 64-bit in Pi Imager):
bash ./flash-sd-overlay.sh

# Method B (Linux / WSL2 — build standalone .img.xz for Pi Imager "Use custom"):
sudo bash ./build-platypi-rpi-image.sh`,
    troubleshooting: 'On Pi 5, always use a 5V/5A (27W) USB-C PD power supply when running a Pi Touch Display 2 + Heltec T114 v2 + external USB Wi-Fi adapters, or power extra RF dongles via a powered USB 3.0 hub.',
  },
  {
    id: 'android',
    shortLabel: 'PlatyPi for Android',
    fullName: 'PlatyPi OS for Android (100% Local Offline APK + Optional Termux Server)',
    deliveryType: 'Signed PlatyPi.apk (100% Local Offline App) + PlatyPi-Termux.sh',
    targetHostLabel: 'Existing Android 7–15 Phone or Tablet',
    variantFilename: 'PlatyPi.apk & PlatyPi-Termux.sh',
    launchHint: '100% stored & run locally on-device (zero web link needed) — auto-rebuilt & re-released on every update!',
    portableRunTitle: 'A. Install Signed 100% Local Offline PlatyPi.apk (Direct Download or Ventoy USB via OTG)',
    portableRunSteps: [
      'Download PlatyPi.apk directly from the Android tab above — OR plug your Ventoy flash drive into your phone using a USB-C OTG adapter and open /PlatyPi/PlatyPi.apk in Files.',
      'Tap PlatyPi.apk. If Android prompts "Your phone currently isn\'t allowed to install unknown apps from this source", tap Settings -> toggle "Allow from this source" -> Back -> tap Install.',
      'If Google Play Protect shows an unrecognized developer prompt (because PlatyPi is self-signed locally without Play Store tracking), tap "More details" -> "Install anyway".',
      'Tap Open! PlatyPi boots 100% locally from embedded on-device assets (all UI, Tailwind styles, and 3D Gotchi artwork live inside the APK — NOT a link to a web page) with Touch Mode automatically enabled.',
    ],
    installTitle: 'B. Optional Full Node.js Local Hardware Server in Termux (No Root Needed)',
    installSteps: [
      'Install Termux from F-Droid (f-droid.org — avoid the outdated Google Play build) and open it.',
      'Grant shared storage access once: run termux-setup-storage and tap Allow.',
      'Copy PlatyPi-Termux.sh (or mount your Ventoy USB via OTG) into your phone\'s Downloads folder.',
      'Run bash ~/storage/downloads/PlatyPi-Termux.sh — it installs Node.js inside Termux and starts the full local PlatyPi hardware server at http://127.0.0.1:3000.',
    ],
    afterInstallSteps: [
      'Automatic Upgrade Path: Every PlatyPi fix or addition automatically rewrites PlatyPi.apk with a strictly higher versionCode and the exact same persistent signing key, so new APKs install cleanly right over your existing app without losing local data.',
    ],
    hardwareNotes: [
      '100% Offline Local Execution: Default PlatyPi.apk opens instantaneously in Airplane Mode with zero internet connection or remote web server required.',
      'Built-in Touch Control Dock & Swipe Navigation: Auto-activates Touch Mode on Android with 48px+ thumb targets, swipeable bottom navigation dock, and one-tap Gotchi switcher.',
      'Heltec T114 v2 (Platypus & NaughtyPlatypusCompanion): Connect via USB-C OTG or BLE NUS to combine external T114 BLE captures with your phone\'s internal GPS, Wi-Fi, and BLE!',
    ],
    commandTitle: 'Android Termux — Optional Local Node.js Server Launch from Ventoy USB / Downloads',
    commandSnippet: `# 1. One-time Termux setup (install Termux from F-Droid)
pkg update -y && pkg install -y nodejs-lts git curl
termux-setup-storage

# 2. Launch PlatyPi OS for Android Termux from Ventoy USB or Downloads
s=$(find ~/storage/downloads /storage -maxdepth 4 -type f -name 'Launch-PlatyPi.sh' 2>/dev/null | head -n1)
[ -n "$s" ] && bash "$s" || bash ~/storage/downloads/PlatyPi-Termux.sh`,
    troubleshooting: 'If an older pre-fix APK was installed earlier, install the newly downloaded PlatyPi.apk right over it (or uninstall once in Android Settings -> Apps -> PlatyPi -> Uninstall, then install the fresh 100% local PlatyPi.apk).',
  },
];

export const VentoyAndOsMasterGuide: React.FC = () => {
  const [ventoyHost, setVentoyHost] = useState<'windows' | 'linux'>('windows');
  const [selectedPlaybookOs, setSelectedPlaybookOs] = useState<PlaybookOsId>('windows');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadMsg, setDownloadMsg] = useState('');

  const activePlaybook =
    PER_OS_PLAYBOOKS.find((p) => p.id === selectedPlaybookOs) ?? PER_OS_PLAYBOOKS[0];

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div data-testid="ventoy-master-guide" className="space-y-6">
      {/* Section Header */}
      <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#222D3A] pb-4">
          <div className="space-y-1.5">
            <p className="text-xs font-mono text-[#14B8A6] uppercase tracking-wider">
              Exhaustive Field Handbook · Multi-Variant PlatyPi OS Ventoy Stick
            </p>
            <h2 className="text-xl font-display font-bold text-[#F8FAFC] flex items-center gap-2">
              <Usb className="w-5 h-5 text-[#E65C2E] shrink-0" aria-hidden="true" />
              <span>How to Build Your Ventoy PlatyPi Stick &amp; Run Every PlatyPi OS Variant</span>
            </h2>
            <p className="text-xs text-[#9FB0C3] max-w-3xl leading-relaxed">
              Your Ventoy flash drive does <strong className="text-[#EDF2F7]">NOT</strong> store, boot, or install full raw Windows, macOS, or Linux operating system ISOs. Instead, it carries <strong className="text-[#EDF2F7]">every tailored PlatyPi OS variant</strong> (<strong className="text-[#5EEAD4]">PlatyPi OS for Windows</strong>, <strong className="text-[#5EEAD4]">PlatyPi OS for Mac</strong>, <strong className="text-[#5EEAD4]">PlatyPi OS for Kali</strong>, <strong className="text-[#5EEAD4]">PlatyPi OS for Parrot</strong>, <strong className="text-[#5EEAD4]">PlatyPi OS for Raspberry Pi</strong>, and <strong className="text-[#5EEAD4]">PlatyPi OS for Android</strong>) so you can plug one stick into any machine and run PlatyPi straight on top of its existing OS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="ventoy-download-all-variants"
              onClick={async () => {
                setDownloadMsg('Downloading PlatyPi-USB.zip via verified chunked transfer...');
                const res = await downloadFromEndpoint('/api/portable-bundle', 'PlatyPi-USB.zip', {
                  onProgress: ({ loadedBytes, totalBytes, percent }) => {
                    setDownloadMsg(
                      `Downloading PlatyPi-USB.zip: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
                    );
                  },
                });
                const sizeLabel = res.ok ? formatDownloadSize(res.bytes) : '';
                setDownloadMsg(
                  res.ok
                    ? `Verified valid PKZIP archive ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''} — extract into /PlatyPi/ on your Ventoy stick (or tap Save in the Verified Downloads tray).`
                    : res.error
                );
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-[#E65C2E] hover:bg-[#D14D20] text-white whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download All Variants (.zip)</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                setDownloadMsg('Downloading ventoy.json...');
                const res = await downloadFromEndpoint('/api/portable-launcher?format=ventoy', 'ventoy.json');
                setDownloadMsg(
                  res.ok
                    ? 'Downloaded ventoy.json — place it inside /ventoy/ventoy.json on your Ventoy stick.'
                    : res.error
                );
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#14B8A6]/60 bg-[#0B1C1B] hover:bg-[#112A28] text-[#5EEAD4] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download ventoy.json</span>
            </button>
          </div>
        </div>

        {downloadMsg && (
          <p role="status" className="text-xs font-mono text-[#5EEAD4] bg-[#0B1C1B]/60 border border-[#14B8A6]/40 rounded-lg px-3.5 py-2">
            {downloadMsg}
          </p>
        )}

        {/* Prerequisites Bar */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1">
            <p className="font-mono text-[11px] text-[#5EEAD4]">1 · FLASH DRIVE HARDWARE</p>
            <p className="font-semibold text-[#F8FAFC]">16 GB–64 GB USB 3.0+ Stick</p>
            <p className="text-[#9FB0C3] leading-relaxed">
              Because you are storing lightweight <strong className="text-[#E2E8F0]">PlatyPi OS variants</strong> (not 6 GB host OS ISOs), even a 16 GB or 32 GB USB 3.0 stick easily holds all 6 PlatyPi OS variants, portable Node.js runtimes, PCAP captures, and offline snapshots.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1">
            <p className="font-mono text-[11px] text-[#5EEAD4]">2 · CROSS-OS EXFAT PARTITION</p>
            <p className="font-semibold text-[#F8FAFC]">GPT + exFAT (Works Everywhere)</p>
            <p className="text-[#9FB0C3] leading-relaxed">
              Formatting the stick with Ventoy&apos;s <strong className="text-[#E2E8F0]">exFAT</strong> data partition guarantees Windows 11/10, macOS, Kali, Parrot, Raspberry Pi OS, and Android USB-C OTG all read the exact same <code className="font-mono text-[#CBD5E1]">/PlatyPi/</code> folder natively.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1">
            <p className="font-mono text-[11px] text-[#5EEAD4]">3 · AUTO-SYNCED RELEASES</p>
            <p className="font-semibold text-[#F8FAFC]">Rebuilt After Every Fix</p>
            <p className="text-[#9FB0C3] leading-relaxed">
              Every code update or fix automatically rebuilds <code className="font-mono text-[#CBD5E1]">PlatyPi-USB.zip</code>, the 100% local offline <code className="font-mono text-[#CBD5E1]">PlatyPi.apk</code>, all 6 PlatyPi OS launchers, and the Raspberry Pi 5/4 SD kit with a matching SHA-256 fingerprint.
            </p>
          </div>
        </div>

        {/* PHASE 1: Creating the Ventoy USB Stick */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-base font-display font-bold text-[#F8FAFC]">
              Phase 1 · Format &amp; Prepare Your Ventoy Flash Drive
            </h3>
            <div
              role="tablist"
              aria-label="Host computer used to format Ventoy USB"
              className="inline-flex gap-1 p-1 bg-[#090D12] border border-[#222D3A] rounded-lg self-start"
            >
              <button
                type="button"
                role="tab"
                aria-selected={ventoyHost === 'windows'}
                data-testid="ventoy-host-windows"
                onClick={() => setVentoyHost('windows')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                  ventoyHost === 'windows'
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-[#F8FAFC]'
                }`}
              >
                Prepare Stick on Windows
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={ventoyHost === 'linux'}
                data-testid="ventoy-host-linux"
                onClick={() => setVentoyHost('linux')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                  ventoyHost === 'linux'
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-[#F8FAFC]'
                }`}
              >
                Prepare Stick on Linux
              </button>
            </div>
          </div>

          {ventoyHost === 'windows' ? (
            <div
              data-testid="ventoy-steps-windows"
              className="p-4 rounded-xl bg-[#0B0F14] border border-[#222D3A] space-y-3 text-xs"
            >
              <ol className="list-decimal list-inside space-y-2 text-[#CBD5E1] leading-relaxed">
                <li>
                  <strong className="text-[#F8FAFC]">Download Ventoy:</strong> Visit <code className="font-mono text-[#5EEAD4]">https://www.ventoy.net/en/download.html</code> and download the latest <code className="font-mono text-[#CBD5E1]">ventoy-1.x.xx-windows.zip</code>. Right-click the ZIP -&gt; <strong className="text-[#F8FAFC]">Extract All...</strong>.
                </li>
                <li>
                  <strong className="text-[#F8FAFC]">Insert &amp; Back Up Your Flash Drive:</strong> Plug your USB 3.0 stick into your PC. Copy off any important files first—initializing Ventoy erases the drive once.
                </li>
                <li>
                  <strong className="text-[#F8FAFC]">Launch Ventoy2Disk:</strong> Open the extracted folder, right-click <code className="font-mono text-[#5EEAD4]">Ventoy2Disk.exe</code>, and select <strong className="text-[#F8FAFC]">Run as administrator</strong>.
                </li>
                <li>
                  <strong className="text-[#F8FAFC]">Verify Target Drive:</strong> In the <em>Device</em> dropdown, confirm ONLY your USB flash drive is selected (verify capacity &amp; drive letter carefully).
                </li>
                <li>
                  <strong className="text-[#F8FAFC]">Set Cross-Platform Options:</strong> Click <strong className="text-[#F8FAFC]">Option</strong> in the top bar:
                  <ul className="list-disc list-inside ml-5 mt-1 space-y-1 text-[#9FB0C3]">
                    <li><strong className="text-[#E2E8F0]">Partition Style -&gt; GPT</strong> (modern standard across Windows, macOS, and Linux).</li>
                    <li><strong className="text-[#E2E8F0]">Partition Configuration -&gt; exFAT</strong> (default; readable natively on Windows, Mac, Kali, Parrot, Pi OS, and Android OTG).</li>
                  </ul>
                </li>
                <li>
                  <strong className="text-[#F8FAFC]">Install:</strong> Click <strong className="text-[#F8FAFC]">Install</strong>, confirm both erase prompts (type <code className="font-mono text-[#5EEAD4]">YES</code>), and wait ~15 seconds for <em>"Ventoy has been successfully installed"</em>.
                </li>
              </ol>
              <p className="text-[11px] font-mono text-[#14B8A6] pt-1">
                Tip: If you ever update Ventoy later, click "Update" instead of "Install" so your /PlatyPi/ folder and saved snapshots stay intact.
              </p>
            </div>
          ) : (
            <div
              data-testid="ventoy-steps-linux"
              className="p-4 rounded-xl bg-[#0B0F14] border border-[#222D3A] space-y-3 text-xs"
            >
              <ol className="list-decimal list-inside space-y-2 text-[#CBD5E1] leading-relaxed">
                <li>
                  <strong className="text-[#F8FAFC]">Download Ventoy for Linux:</strong> Grab <code className="font-mono text-[#CBD5E1]">ventoy-1.x.xx-linux.tar.gz</code> from <code className="font-mono text-[#5EEAD4]">https://www.ventoy.net/en/download.html</code> and extract it. (On macOS, format the stick as standard exFAT in Disk Utility or initialize Ventoy on a Windows/Linux PC.)
                </li>
                <li>
                  <strong className="text-[#F8FAFC]">Identify Your USB Device Carefully:</strong> Plug in the flash drive and run <code className="font-mono text-[#5EEAD4]">lsblk -o NAME,SIZE,MODEL,TRAN</code>. Note the whole-disk path (e.g. <code className="font-mono text-[#CBD5E1]">/dev/sdb</code>, NOT <code className="font-mono text-[#CBD5E1]">/dev/sdb1</code>).
                </li>
                <li>
                  <strong className="text-[#F8FAFC]">Initialize Ventoy (GPT + exFAT):</strong> Run the command below (replacing <code className="font-mono text-[#CBD5E1]">/dev/sdX</code> with your actual USB disk) OR launch the web GUI with <code className="font-mono text-[#5EEAD4]">sudo ./VentoyWeb.sh</code>.
                </li>
                <li>
                  <strong className="text-[#F8FAFC]">Remount &amp; Verify:</strong> Unplug and replug the stick—your file manager mounts the <code className="font-mono text-[#5EEAD4]">Ventoy</code> exFAT partition ready for your PlatyPi OS variants.
                </li>
              </ol>
              <div className="relative">
                <pre className="p-3 rounded-lg bg-[#090C10] border border-[#222D3A] text-[#5EEAD4] font-mono text-[11px] whitespace-pre-wrap break-words leading-relaxed">
                  <code>{`tar -xzf ventoy-*-linux.tar.gz && cd ventoy-*\nlsblk -o NAME,SIZE,MODEL,TRAN\n# Replace /dev/sdX with your flash drive (e.g. /dev/sdb). -i install, -g GPT, -s Secure Boot:\nsudo ./Ventoy2Disk.sh -i -g -s /dev/sdX`}</code>
                </pre>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      'ventoy-linux-cli',
                      'tar -xzf ventoy-*-linux.tar.gz && cd ventoy-*\nlsblk -o NAME,SIZE,MODEL,TRAN\nsudo ./Ventoy2Disk.sh -i -g -s /dev/sdX'
                    )
                  }
                  className="absolute top-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7]"
                >
                  {copiedId === 'ventoy-linux-cli' ? (
                    <Check className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3 h-3 text-[#9FB0C3]" aria-hidden="true" />
                  )}
                  <span>{copiedId === 'ventoy-linux-cli' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* PHASE 2: Download & Load PlatyPi OS Variants onto Ventoy */}
        <div className="space-y-3 pt-2 border-t border-[#222D3A]">
          <div className="space-y-1">
            <h3 className="text-base font-display font-bold text-[#F8FAFC]">
              Phase 2 · Download &amp; Load Every PlatyPi OS Variant onto Your Ventoy Stick
            </h3>
            <p className="text-xs text-[#9FB0C3] leading-relaxed">
              You do <strong className="text-[#EDF2F7]">not</strong> need any Windows, macOS, or Linux installation ISOs. Simply download <code className="font-mono text-[#5EEAD4]">PlatyPi-USB.zip</code> above and extract it into <code className="font-mono text-[#5EEAD4]">/PlatyPi/</code> on your Ventoy exFAT partition (or download individual PlatyPi OS variants from the OS tabs above). Every tailored variant shares the same pre-built <code className="font-mono text-[#CBD5E1]">platypi_system/</code> core!
            </p>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#222D3A]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#222D3A] bg-[#0B0F14] text-[11px] text-[#8A9DB2]">
                  <th className="py-2.5 px-3.5">PlatyPi OS Variant</th>
                  <th className="py-2.5 px-3">Runs On Existing Host OS</th>
                  <th className="py-2.5 px-3">Variant File(s)</th>
                  <th className="py-2.5 px-3">Stick Location</th>
                  <th className="py-2.5 px-3.5">How It Works</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A222D] bg-[#0D1218]">
                {PLATYPI_VARIANT_CATALOG.map((row) => (
                  <tr key={row.variantName}>
                    <td className="py-2.5 px-3.5 font-semibold text-[#F8FAFC]">{row.variantName}</td>
                    <td className="py-2.5 px-3 text-[#CBD5E1]">{row.targetHostOs}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#5EEAD4]">{row.filename}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#FDBA74]">{row.ventoyPath}</td>
                    <td className="py-2.5 px-3.5 text-[#9FB0C3] leading-relaxed">{row.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Exact Folder Layout + Loading Hygiene */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-[#0B0F14] border border-[#222D3A] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                  <span>Exact Ventoy Flash Drive Folder Layout</span>
                </span>
                <button
                  type="button"
                  onClick={() => void copyText('ventoy-tree', VENTOY_TREE_SNIPPET)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7]"
                >
                  {copiedId === 'ventoy-tree' ? (
                    <Check className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3 h-3 text-[#9FB0C3]" aria-hidden="true" />
                  )}
                  <span>{copiedId === 'ventoy-tree' ? 'Copied' : 'Copy Layout'}</span>
                </button>
              </div>
              <pre className="p-3 rounded-lg bg-[#090C10] border border-[#222D3A] text-[#CBD5E1] font-mono text-[11px] whitespace-pre overflow-x-auto leading-relaxed">
                <code>{VENTOY_TREE_SNIPPET}</code>
              </pre>
            </div>

            <div className="p-4 rounded-xl bg-[#0B0F14] border border-[#222D3A] space-y-3 text-xs">
              <span className="font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
                <span>Loading &amp; Update Best Practices</span>
              </span>
              <ul className="list-disc list-inside space-y-2 text-[#9FB0C3] leading-relaxed">
                <li>
                  <strong className="text-[#E2E8F0]">Keep launchers beside <code className="font-mono text-[#CBD5E1]">platypi_system/</code>:</strong> Extract the entire <code className="font-mono text-[#5EEAD4]">PlatyPi-USB.zip</code> into <code className="font-mono text-[#CBD5E1]">/PlatyPi/</code> so every OS variant shares the same pre-built runtime, UI, and offline <code className="font-mono text-[#CBD5E1]">PlatyPi.apk</code>.
                </li>
                <li>
                  <strong className="text-[#E2E8F0]">Keep <code className="font-mono text-[#CBD5E1]">platypi_system/.ventoyignore</code>:</strong> Tells Ventoy not to scan PlatyPi&apos;s internal runtime folder.
                </li>
                <li>
                  <strong className="text-[#E2E8F0]">No Host OS Replacement Required:</strong> Plug the stick into any machine that is already booted into Windows, macOS, Kali, Parrot, Pi OS, or Android and launch that OS&apos;s PlatyPi variant directly!
                </li>
                <li>
                  <strong className="text-[#E2E8F0]">Always Safely Eject:</strong> Stop PlatyPi cleanly and use Safely Remove Hardware / Eject before pulling the flash drive so your saved snapshots and PCAP captures flush completely.
                </li>
              </ul>
            </div>
          </div>

          {/* Phase 2B: Local LLM (Edge 4B) & Big Brain (27B / 14B) AI Models Vault on Ventoy */}
          <div
            data-testid="ventoy-ai-models-vault-guide"
            className="p-4 sm:p-5 rounded-xl bg-[#0B1218] border border-[#14B8A6]/40 space-y-3"
          >
            <div className="space-y-1">
              <p className="text-[11px] font-mono text-[#14B8A6] uppercase tracking-wider">
                Phase 2B · Local LLM (Edge 4B) &amp; Big Brain (27B / 14B) AI Models on Your Ventoy Stick
              </p>
              <h4 className="text-sm sm:text-base font-display font-bold text-[#F8FAFC]">
                Where Are the LLM &amp; Big Brain Model Files &amp; How Do I Load Them?
              </h4>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                Because the raw <code className="font-mono text-[#5EEAD4]">.gguf</code> AI weights total{' '}
                <strong className="text-[#F8FAFC]">~5.0 GB</strong> (Gemma 4 E4B Edge LLM) plus{' '}
                <strong className="text-[#F8FAFC]">~16.5 GB</strong> (Qwen 3.5 27B Big Brain) ={' '}
                <strong className="text-[#FDBA74]">~21.5 GB total</strong>, they cannot be stuffed inside the ~29 MB{' '}
                <code className="font-mono text-[#5EEAD4]">PlatyPi-USB.zip</code> browser download. Instead,{' '}
                <code className="font-mono text-[#5EEAD4]">PlatyPi-USB.zip</code> creates the{' '}
                <code className="font-mono text-[#5EEAD4]">/PlatyPi/platypi_system/models/</code> vault folder (with{' '}
                <code className="font-mono text-[#CBD5E1]">README-AI-MODELS.txt</code> &amp;{' '}
                <code className="font-mono text-[#CBD5E1]">models-manifest.json</code>) AND places 1-click resumeable model downloaders right in{' '}
                <code className="font-mono text-[#5EEAD4]">/PlatyPi/</code>:
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#090C10] border border-[#222D3A] flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  <p className="font-semibold text-[#F8FAFC]">1. Windows 1-Click Loader</p>
                  <p className="font-mono text-[11px] text-[#5EEAD4]">/PlatyPi/Download-AI-Models.bat</p>
                  <p className="text-[#9FB0C3] leading-relaxed">
                    Double-click to pick Pack [1] Edge 4B + Big Brain 27B (~21.5 GB), Pack [2] Edge 4B + Big Brain 14B (~14 GB), or Pack [3] Edge 4B Only (~5 GB for Pi 5).
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="download-ai-models-win"
                  onClick={async () => {
                    setDownloadMsg('Downloading Download-AI-Models.bat...');
                    const res = await downloadFromEndpoint('/api/router/download?file=download-ai-win', 'Download-AI-Models.bat');
                    setDownloadMsg(
                      res.ok
                        ? 'Downloading Download-AI-Models.bat — place in /PlatyPi/ on your Ventoy stick and double-click to load Edge 4B & Big Brain .gguf models.'
                        : res.error
                    );
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold border border-[#14B8A6]/60 bg-[#0B1C1B] hover:bg-[#112A28] text-[#5EEAD4] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download .bat Loader</span>
                </button>
              </div>
              <div className="p-3 rounded-lg bg-[#090C10] border border-[#222D3A] flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  <p className="font-semibold text-[#F8FAFC]">2. Mac 1-Click Loader</p>
                  <p className="font-mono text-[11px] text-[#5EEAD4]">/PlatyPi/Download-AI-Models-macOS.command</p>
                  <p className="text-[#9FB0C3] leading-relaxed">
                    Right-click → Open in Finder to download directly onto your exFAT Ventoy stick with automatic <code className="font-mono">curl -C -</code> resume support.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="download-ai-models-macos"
                  onClick={async () => {
                    setDownloadMsg('Downloading Download-AI-Models-macOS.command...');
                    const res = await downloadFromEndpoint('/api/router/download?file=download-ai-macos', 'Download-AI-Models-macOS.command');
                    setDownloadMsg(
                      res.ok
                        ? 'Downloading Download-AI-Models-macOS.command — place in /PlatyPi/ on your Ventoy stick and Right-click → Open.'
                        : res.error
                    );
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold border border-[#14B8A6]/60 bg-[#0B1C1B] hover:bg-[#112A28] text-[#5EEAD4] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download macOS Loader</span>
                </button>
              </div>
              <div className="p-3 rounded-lg bg-[#090C10] border border-[#222D3A] flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  <p className="font-semibold text-[#F8FAFC]">3. Pi 5 / Kali / Parrot Loader</p>
                  <p className="font-mono text-[11px] text-[#5EEAD4]">bash /PlatyPi/Download-AI-Models.sh</p>
                  <p className="text-[#9FB0C3] leading-relaxed">
                    Pulls directly into <code className="font-mono">platypi_system/models/</code>. Installing PlatyPi permanently via <code className="font-mono">Launch-PlatyPi.sh/.bat</code> automatically carries your downloaded models onto that machine too!
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="download-ai-models-sh"
                  onClick={async () => {
                    setDownloadMsg('Downloading Download-AI-Models.sh...');
                    const res = await downloadFromEndpoint('/api/router/download?file=download-ai-sh', 'Download-AI-Models.sh');
                    setDownloadMsg(
                      res.ok
                        ? 'Downloading Download-AI-Models.sh — run bash /PlatyPi/Download-AI-Models.sh on Pi 5, Kali, or Parrot.'
                        : res.error
                    );
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold border border-[#14B8A6]/60 bg-[#0B1C1B] hover:bg-[#112A28] text-[#5EEAD4] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download .sh Loader</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* PHASE 3: Plug-and-Run Overview across Existing Host OSes */}
        <div className="space-y-3 pt-2 border-t border-[#222D3A]">
          <h3 className="text-base font-display font-bold text-[#F8FAFC]">
            Phase 3 · Plug In &amp; Launch the Matching PlatyPi OS Variant on Any Machine
          </h3>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            <div className="lg:col-span-5 p-4 rounded-xl bg-[#0B0F14] border border-[#222D3A] space-y-2">
              <p className="font-semibold text-[#F8FAFC]">Universal 3-Step Field Launch</p>
              <ol className="list-decimal list-inside space-y-1.5 text-[#CBD5E1] leading-relaxed">
                <li>Plug your Ventoy flash drive into any already-running Windows, Mac, Kali, Parrot, Raspberry Pi, or Android (via USB-C OTG) device.</li>
                <li>Open the <code className="font-mono text-[#5EEAD4]">/PlatyPi/</code> folder on the Ventoy drive.</li>
                <li>
                  Launch the tailored variant for that host OS (e.g. <code className="font-mono text-[#5EEAD4]">PlatyPi-macOS.command</code> on a Mac, <code className="font-mono text-[#5EEAD4]">PlatyPi.exe</code> on Windows, or <code className="font-mono text-[#5EEAD4]">bash Launch-PlatyPi.sh</code> on any Unix/Linux/Mac/Termux host to auto-detect and run automatically!).
                </li>
                <li>
                  Need a dedicated bootable Raspberry Pi 5 / Pi 4 instead of a host OS? Use the separate <strong className="text-[#F8FAFC]">PlatyPi SD Card Kit</strong> in Raspberry Pi Imager (see the <strong className="text-[#5EEAD4]">PlatyPi for Pi 5 &amp; 4</strong> tab below).
                </li>
              </ol>
            </div>

            <div className="lg:col-span-7 overflow-x-auto rounded-xl border border-[#222D3A] bg-[#0B0F14]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#222D3A] bg-[#0D1218] text-[11px] text-[#8A9DB2]">
                    <th className="py-2 px-3.5">Existing Machine OS</th>
                    <th className="py-2 px-3">PlatyPi OS Variant</th>
                    <th className="py-2 px-3">File to Launch</th>
                    <th className="py-2 px-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A222D]">
                  {QUICK_LAUNCH_MATRIX.map((row) => (
                    <tr key={row.hostOs}>
                      <td className="py-2 px-3.5 font-semibold text-[#F8FAFC]">{row.hostOs}</td>
                      <td className="py-2 px-3 text-[#5EEAD4]">{row.variant}</td>
                      <td className="py-2 px-3 font-mono text-[#CBD5E1]">{row.entryFile}</td>
                      <td className="py-2 px-3 text-[#9FB0C3]">{row.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* PART 2: Per-Variant Exhaustive Run & Install Playbook */}
      <div
        data-testid="per-os-install-playbook"
        className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5"
      >
        <div className="space-y-1.5">
          <p className="text-xs font-mono text-[#E65C2E] uppercase tracking-wider">
            Individual PlatyPi OS Variant Playbooks · Run Off Ventoy USB or Install Locally
          </p>
          <h2 className="text-xl font-display font-bold text-[#F8FAFC]">
            Step-by-Step Instructions for Each PlatyPi OS Variant
          </h2>
          <p className="text-xs text-[#9FB0C3] max-w-3xl leading-relaxed">
            Pick a tailored PlatyPi OS variant below for complete instructions covering <strong className="text-[#EDF2F7]">running straight off your Ventoy stick over an existing OS</strong>, <strong className="text-[#EDF2F7]">installing PlatyPi locally on that machine</strong> (or flashing the standalone Pi 5/4 microSD card), Heltec T114 v2 / USB Wi-Fi / Touch Display hardware setup, and troubleshooting.
          </p>
        </div>

        {/* OS Playbook Tabs */}
        <div
          role="tablist"
          aria-label="Individual PlatyPi OS variant playbook"
          data-testid="playbook-os-tabs"
          className="flex flex-wrap gap-1.5 p-1.5 bg-[#090D12] border border-[#24303D] rounded-xl"
        >
          {PER_OS_PLAYBOOKS.map((pb) => {
            const active = pb.id === activePlaybook.id;
            return (
              <button
                key={pb.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`playbook-tab-${pb.id}`}
                onClick={() => setSelectedPlaybookOs(pb.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#14B8A6] text-[#051412]'
                    : 'text-[#9FB0C3] hover:text-[#F8FAFC] hover:bg-[#161E28]'
                }`}
              >
                {pb.id === 'android' ? (
                  <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : pb.id === 'pios' ? (
                  <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Laptop className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{pb.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Active OS Playbook Body */}
        <div data-testid={`playbook-panel-${activePlaybook.id}`} className="space-y-5">
          {/* OS Metadata Strip */}
          <div className="p-4 rounded-xl bg-[#0B0F14] border border-[#222D3A] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                <span className="text-[#5EEAD4]">{activePlaybook.deliveryType}</span>
                <span aria-hidden="true" className="text-[#475569]">·</span>
                <span className="text-[#FDBA74]">{activePlaybook.variantFilename}</span>
              </div>
              <h3 className="text-lg font-display font-bold text-[#F8FAFC]">{activePlaybook.fullName}</h3>
              <p className="text-xs text-[#9FB0C3]">
                <strong className="text-[#E2E8F0]">Launch Path:</strong> {activePlaybook.launchHint}
              </p>
            </div>
            <div className="text-xs font-mono text-[#9FB0C3] bg-[#090C10] border border-[#222D3A] rounded-lg px-3 py-2 shrink-0">
              Host OS: <span className="text-[#5EEAD4]">{activePlaybook.targetHostLabel}</span>
            </div>
          </div>

          {/* Two-Column Portable USB Run vs Local Install / Pi SD Card */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#0B0F14] border border-[#14B8A6]/40 space-y-3">
              <p className="font-display font-bold text-sm text-[#5EEAD4]">
                {activePlaybook.portableRunTitle}
              </p>
              <ol className="list-decimal list-inside space-y-2 text-[#CBD5E1] leading-relaxed break-words">
                {activePlaybook.portableRunSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="p-4 rounded-xl bg-[#0B0F14] border border-[#E65C2E]/40 space-y-3">
              <p className="font-display font-bold text-sm text-[#FDBA74]">
                {activePlaybook.installTitle}
              </p>
              <ol className="list-decimal list-inside space-y-2 text-[#CBD5E1] leading-relaxed break-words">
                {activePlaybook.installSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
              {activePlaybook.afterInstallSteps.length > 0 && (
                <div className="pt-2 border-t border-[#222D3A] space-y-1.5">
                  <p className="font-mono text-[11px] text-[#5EEAD4] uppercase">Updates &amp; Ongoing Use:</p>
                  <ul className="list-disc list-inside space-y-1 text-[#9FB0C3] leading-relaxed break-words">
                    {activePlaybook.afterInstallSteps.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Copyable OS Command Block */}
          <div className="p-4 rounded-xl bg-[#0B0F14] border border-[#222D3A] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <span>{activePlaybook.commandTitle}</span>
              </span>
              <button
                type="button"
                data-testid={`copy-playbook-cmd-${activePlaybook.id}`}
                onClick={() => void copyText(`pb-${activePlaybook.id}`, activePlaybook.commandSnippet)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7]"
              >
                {copiedId === `pb-${activePlaybook.id}` ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#9FB0C3]" aria-hidden="true" />
                    <span>Copy Commands</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-3.5 rounded-lg bg-[#090C10] border border-[#222D3A] text-[#5EEAD4] font-mono text-[11px] whitespace-pre-wrap break-words leading-relaxed select-all">
              <code>{activePlaybook.commandSnippet}</code>
            </pre>
          </div>

          {/* Hardware & Troubleshooting Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            <div className="lg:col-span-7 p-4 rounded-xl bg-[#0B0F14] border border-[#222D3A] space-y-2">
              <p className="font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                <span>Hardware, Heltec T114 v2 &amp; Touch Notes ({activePlaybook.shortLabel})</span>
              </p>
              <ul className="list-disc list-inside space-y-1.5 text-[#9FB0C3] leading-relaxed">
                {activePlaybook.hardwareNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5 p-4 rounded-xl bg-[#0B0F14] border border-[#222D3A] space-y-2">
              <p className="font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
                <span>Troubleshooting &amp; Safety Check</span>
              </p>
              <p className="text-[#9FB0C3] leading-relaxed">{activePlaybook.troubleshooting}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
