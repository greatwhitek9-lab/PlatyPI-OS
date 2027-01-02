/**
 * PlatyPi OS 1.1 — Comprehensive Operator User Manual Content
 *
 * Single source of truth pulled directly from the live workspace registries
 * (6 workspaces / 20 views, 8 cyber companions, 64 tools, 26 hardware drivers,
 * 23 gear items, 8 SecLists wordlists, 20 curated GitHub repos, themes, layouts,
 * keyboard shortcuts, and security permission gates) so the downloadable PDF
 * manual always matches the real application.
 */

import { COMPANION_PROFILES } from '../data/seedData.ts';
import { CORE_WORKSPACES } from './workspaceNavigation.ts';
import {
  PLATYPI_KEYBOARD_SHORTCUTS,
  PLATYPI_TOOL_CATALOG,
  PLATYPI_TOOL_CATEGORIES,
} from './platypiToolsAndA11y.ts';
import { PERMISSION_SPECS } from './securityPermissionsLogic.ts';
import { HARDWARE_INVENTORY_CATEGORIES } from './hardwareInventoryEngine.ts';
import { EXTERNAL_ADAPTER_DRIVERS } from './driverManagerEngine.ts';
import { CYBERPUNK_LAYOUTS, CYBERPUNK_THEMES } from './cyberpunkThemes.ts';
import { SEC_LISTS_DATABASE } from './wordlistsDatabase.ts';
import { CURATED_GITHUB_TOOL_REPOS } from './githubToolsEngine.ts';

export const MANUAL_VERSION = '1.1.0';
export const MANUAL_FILENAME = 'PlatyPi-OS-1.1-User-Manual.pdf';
export const MANUAL_TITLE = 'PlatyPi OS 1.1';
export const MANUAL_SUBTITLE = 'Complete Operator User Manual & Technical Reference';

export interface ManualTable {
  headers: string[];
  rows: string[][];
  colWeights?: number[];
}

export type ManualBlock =
  | { type: 'heading'; level: 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bullets'; items: Array<{ label?: string; text: string }> }
  | { type: 'steps'; items: Array<{ title: string; text: string }> }
  | { type: 'callout'; tone: 'tip' | 'caution' | 'safety'; title: string; text: string }
  | { type: 'code'; title?: string; code: string }
  | { type: 'table'; table: ManualTable };

export interface ManualChapter {
  id: string;
  number: string;
  title: string;
  summary: string;
  blocks: ManualBlock[];
}

function buildWorkspaceTable(): ManualTable {
  return {
    headers: ['Workspace', 'Sub-Tab', 'Tab ID', 'Primary Purpose'],
    colWeights: [1.1, 1.15, 0.85, 2.5],
    rows: CORE_WORKSPACES.flatMap((ws) =>
      ws.subTabs.map((sub, idx) => [
        idx === 0 ? ws.label : '',
        sub.label,
        sub.id,
        WORKSPACE_TAB_PURPOSE[sub.id] ?? ws.label,
      ])
    ),
  };
}

const WORKSPACE_TAB_PURPOSE: Record<string, string> = {
  studio: '8-Gotchi 3D stage, care & skill cycles, Cyber Pet Bond, Squad Ops, themes & layouts, Next Steps deck.',
  hardware: 'Personal inventory of 23+ Wi-Fi, BLE, SDR/LoRa, MCU, and GPS gear items plus custom entries.',
  assistant: 'Natural-language Scripts Studio (DuckyScript, .gs, PowerShell, JSON), safety linter & Hybrid AI Router.',
  radar: 'Real-signal 3D live radar, ADS-B aircraft/satellite skymaps, continuous Wi-Fi sweep & Biscuit wardriving.',
  captures: 'Unified Wi-Fi Monitor (Packets, Handshakes, Deauth Detector), /captures Wireshark auto-export, HackRF & RTL-SDR.',
  'ble-audio': 'Ubertooth One BTLE/LAP/SpecAn, Heltec T114 BLE 5.0 sniffer, GATT hex decoder & WebAudio calibration.',
  'api-keys': 'Secure credential vault for WiGLE v1.4, Wardrift, and passive recon/upload integrations.',
  tools: 'Curated GitHub security tool discovery, install commands, HexStrike arsenal & Gotchi tool deployment.',
  terminal: 'Sandboxed Kali/Parrot/Windows Bash/Python/Node IDE, Plain-English AI Defensive Script Builder & SecLists Vault.',
  drivers: 'Live USB/PCI/kernel probe for 26 adapters across Kali/Debian, Pi OS, Arch, Windows & macOS.',
  bounty: 'Tassiegotchi wildcard scope validator, FIRST CVSS v3.1 calculator, 6-phase hunt coach & disclosure export.',
  defense: 'Passive OSINT (DNS/SPF/DMARC/RDAP/OUI), Deep Research briefs, tracker alerts & hardening checklists.',
  openwrt: 'CassoGotchi OpenWrt hostapd/dnsmasq rogue-AP config auditor & Pi 5 Pineapple lab diagnostics.',
  tor: 'Tor daemon health check, TransProxy routing verification & privacy-first browser circuit diagnostics.',
  akademia: 'Rotating Monthly CTFs (Evolution Points), OSINT Academy courses, Cyber Bond drills & 2-Player sandbox.',
  arena: 'Live WebSocket 1v1–6v6 Cyber Range Versus Arena, Offline AI Arena & topology replay.',
  tutorials: 'Interactive visual diagrams, multi-platform setup walkthroughs & topology guides.',
  'flash-drive': 'Writable Windows USB, Kali & Parrot USB overlay, standalone Pi 5 SSD image, EXE & Android APK builders.',
  'control-center': 'SHA-256 signed release verification, atomic updates, edition bundles, health & diagnostic exports.',
  guide: 'Interactive field handbook, button reference, firmware crest & one-click downloadable PDF manual.',
};

function buildEvolutionTable(): ManualTable {
  return {
    headers: ['Stage', 'XP Required', 'Bond', 'Skill Drills', 'Gear Gate', 'Performance Unlock'],
    colWeights: [1.35, 0.75, 0.55, 0.75, 0.75, 1.85],
    rows: [
      ['Stage 1 · Starter', '0 XP', '0%', '0', '0 Tier 2', 'Baseline speed (~1.0x) and ~75% parsing accuracy.'],
      ['Stage 2 · Analyst / Specialist', '200–250 XP', '55%', '3 Passed', '0 Tier 2', '+10 all stats; faster parsing and ~84% accuracy.'],
      ['Stage 3 · Cyber-Ranger / Warden', '480 XP', '66%', '5 Passed', '1 Tier 2', '3D Apex tier unlock; wideband & multi-tool accuracy boost.'],
      ['Stage 4 · Apex Armored Form', '820 XP', '76%', '8 Passed', '2 Tier 2', 'Armored tactical form; ~2.5x speed and ~95% accuracy.'],
      ['Stage 5 · Aussie Kaiju Form', '1,250 XP', '88%', '12 Passed', '2 Tier 2', 'Colossal 3D Aussie Kaiju; up to 6x speed and ~99% accuracy.'],
      ['Stage 6 · Sovereign / Legend', '1,850 XP', '95%', '16 Passed', '3 Tier 2', 'Peak orbital cyberpunk Legend form; max precision & speed.'],
    ],
  };
}

function buildCompanionRows(): ManualBlock[] {
  return [
    {
      type: 'table',
      table: {
        headers: ['Companion', 'Role & Specialty', 'Primary Lab', 'Core Domain Capabilities'],
        colWeights: [1.05, 1.45, 0.85, 2.25],
        rows: COMPANION_PROFILES.map((p) => [
          p.name,
          p.role,
          COMPANION_PRIMARY_LAB[p.id] ?? 'Cockpit',
          COMPANION_CAPS[p.id] ?? p.role,
        ]),
      },
    },
  ];
}

const COMPANION_PRIMARY_LAB: Record<string, string> = {
  platygotchi: 'Captures & SDR',
  koalagotchi: 'Audio & BLE',
  gatorgotchi: 'Defense Lab',
  dingogotchi: 'Defense & OSINT',
  echidnagotchi: 'Defense & AppSec',
  wombatgotchi: 'Captures & DFIR',
  tassiegotchi: 'Bug Bounty',
  cassogotchi: 'OpenWrt AP',
};

const COMPANION_CAPS: Record<string, string> = {
  platygotchi: 'Cross-band capture ingestion (/captures), MHz/GHz classification, Wireshark/JSON/CSV/MD exports.',
  koalagotchi: 'Bluetooth SIG GATT service & UUID lookup, hex-to-UTF-8/decimal decoder, WebAudio reference tone checks.',
  gatorgotchi: 'Unknown-tracker & open-SSID advisories, workstation hardening checklists, defensive script guardrails.',
  dingogotchi: 'Passive DNS, SPF/DMARC & MX posture recon, read-only RDAP/WHOIS/ASN lookup, CT SAN footprint hygiene.',
  echidnagotchi: 'OWASP HTTP header audits (CSP, HSTS, XFO, CORS), JWT/OAuth2/cookie review, authorized Nmap XML lint.',
  wombatgotchi: 'Firmware magic-byte triage (ELF, SquashFS, U-Boot, ZIP/APK, GZIP), DFIR timelines, SBOM integrity.',
  tassiegotchi: 'Wildcard safe-harbor scope checking, exact FIRST CVSS v3.1 scoring, 6-phase hunt coach, Markdown disclosures.',
  cassogotchi: 'Subnet/VLAN segmentation & ACL audits, BGP/ASN perimeter checks, OpenWrt hostapd/dnsmasq rogue-AP lint.',
};

function buildWordlistsTable(): ManualTable {
  return {
    headers: ['Filename', 'Category', 'Entries', 'Size', 'Typical Use'],
    colWeights: [1.5, 0.9, 0.6, 0.55, 2.05],
    rows: SEC_LISTS_DATABASE.map((wl) => [
      wl.filename,
      wl.category,
      String(wl.entryCount),
      `${wl.sizeKb} KB`,
      wl.description,
    ]),
  };
}

function buildGithubReposTable(): ManualTable {
  return {
    headers: ['Repository', 'Category', 'Lang', 'What It Does & Why Use It'],
    colWeights: [1.35, 0.9, 0.6, 2.75],
    rows: CURATED_GITHUB_TOOL_REPOS.map((repo) => [
      repo.fullName,
      repo.category,
      repo.language,
      `${repo.description}`,
    ]),
  };
}

function buildFullToolCatalogBlocks(): ManualBlock[] {
  const blocks: ManualBlock[] = [
    {
      type: 'paragraph',
      text: `PlatyPi OS ships a unified catalog of ${PLATYPI_TOOL_CATALOG.length} tools organized across ${PLATYPI_TOOL_CATEGORIES.length} categories. Press Ctrl+K (or Cmd+K on macOS) anywhere in the interface to search, inspect live host binary availability, view Kali/Parrot equivalents, and jump directly to a tool's workspace.`,
    },
  ];
  for (const cat of PLATYPI_TOOL_CATEGORIES) {
    const items = PLATYPI_TOOL_CATALOG.filter((t) => t.category === cat);
    if (items.length === 0) continue;
    blocks.push({ type: 'heading', level: 3, text: `${cat} (${items.length} tools)` });
    blocks.push({
      type: 'table',
      table: {
        headers: ['PlatyPi Tool', 'Kali / Parrot Equivalent', 'Tab', 'Summary'],
        colWeights: [1.45, 1.35, 0.7, 2.2],
        rows: items.map((t) => [
          t.name,
          t.kaliEquivalent || t.parrotEquivalent || 'Built-in',
          t.tabId,
          t.summary,
        ]),
      },
    });
  }
  return blocks;
}

function buildHardwareMatrixBlocks(): ManualBlock[] {
  const blocks: ManualBlock[] = [
    {
      type: 'heading',
      level: 2,
      text: `Supported Hardware Gear Inventory (${HARDWARE_INVENTORY_CATEGORIES.reduce((n, c) => n + c.items.length, 0)} Profiles)`,
    },
    {
      type: 'paragraph',
      text: 'Track owned adapters and field radios in Cockpit -> Hardware Gear. Custom devices can also be added manually and linked to their recommended lab.',
    },
  ];
  for (const cat of HARDWARE_INVENTORY_CATEGORIES) {
    blocks.push({ type: 'heading', level: 3, text: cat.categoryLabel });
    blocks.push({
      type: 'table',
      table: {
        headers: ['Device Name', 'Chipset', 'Recommended Lab'],
        colWeights: [2.2, 1.3, 1.5],
        rows: cat.items.map((item) => [item.name, item.chipset, item.recommendedLabLabel]),
      },
    });
  }

  blocks.push({
    type: 'heading',
    level: 2,
    text: `Driver Manager Adapter Matrix (${EXTERNAL_ADAPTER_DRIVERS.length} Drivers)`,
  });
  blocks.push({
    type: 'paragraph',
    text: 'Tools & CLI -> Drivers probes connected USB/PCI hardware and loaded kernel modules, then generates OS-specific install commands for Kali/Parrot/Debian, Raspberry Pi OS, Arch/BlackArch, Windows 10/11, and macOS.',
  });
  blocks.push({
    type: 'table',
    table: {
      headers: ['Driver / Adapter', 'Category', 'Chipset', 'Key USB VID:PID'],
      colWeights: [2.05, 0.95, 1.25, 1.15],
      rows: EXTERNAL_ADAPTER_DRIVERS.map((d) => [
        d.name,
        d.categoryLabel,
        d.chipset,
        d.usbIds.slice(0, 3).join(', ') || 'PCI / Layer',
      ]),
    },
  });

  return blocks;
}

export const MANUAL_CHAPTERS: ManualChapter[] = [
  {
    id: 'ch-1',
    number: '01',
    title: 'Welcome & System Architecture',
    summary: 'Core philosophy, the 6-workspace layout across all 20 views, offline-first operation, Cloud Sync, Hybrid AI routing, and safety guardrails.',
    blocks: [
      {
        type: 'paragraph',
        text: 'PlatyPi OS 1.1 is a portable, offline-ready defensive cybersecurity, RF inspection, and training workspace. It runs uniformly across web browsers, Windows 10/11 (writable USB overlay or native desktop launcher), Kali Linux and Parrot OS (writable USB overlay running on top of your existing Linux host), Raspberry Pi 5 (single standalone write-to-SSD OS image), and Android (universal standalone APK with automatic Pi 5 SSH linking).',
      },
      {
        type: 'callout',
        tone: 'safety',
        title: 'Receive-Only & Defensive Safety Guarantee',
        text: 'PlatyPi OS enforces strictly passive public-record OSINT (DNS, RDAP, IEEE OUI, CT SANs), receive-only RF/SDR/BLE monitoring, and authorized safe-harbor scope validation. Destructive, unauthorized, or active exploitation actions are blocked by default across browser sessions, USB images, Raspberry Pi 5 OS, and Android.',
      },
      { type: 'heading', level: 2, text: 'The 6 Core Workspaces & 20 Views' },
      {
        type: 'paragraph',
        text: 'Every feature in PlatyPi OS lives inside 6 streamlined top-level workspaces containing 20 specialized views. On desktop, tabs appear in the top header or left Netrunner Rail; on Android and Raspberry Pi Touch Display 2, a thumb-friendly bottom dock keeps navigation fast.',
      },
      { type: 'table', table: buildWorkspaceTable() },
      { type: 'heading', level: 2, text: 'Data Storage, Offline Parity & Cross-Device Cloud Sync' },
      {
        type: 'bullets',
        items: [
          { label: 'Offline-First Local State', text: 'Your companion XP, evolution stages, bond memories, hardware gear, captures, CTF solutions, checklist progress, and UI preferences are saved locally in browser storage so the app works with zero internet.' },
          { label: 'Operator Sync Code (Cloud Sync)', text: 'Click Cloud Sync in the top header to generate or paste an Operator Sync Code (format PLATYPI-XXXX-...). Data is stored server-side by SHA-256 hash with a 512 KB cap—no email or external account required. Use Push Local -> Cloud on one device and Pull Cloud -> Local on another, or enable Auto-Sync.' },
          { label: 'Portable JSON Snapshots', text: 'Use Save Snapshot / Load Snapshot in the footer to export or import platypi_usb_snapshot.json for air-gapped USB backups. Imports are schema-validated before applying.' },
          { label: 'Hybrid AI Router', text: 'Scripts Studio and Companion Chat can operate in Auto Hybrid, Local Only, or Cloud Heavy mode. Sensitive internal IPs and MAC addresses are privacy-locked to local llama.cpp (port 8080 via platypi_router.py) whenever local AI is available, with optional cloud acceleration via server-side Gemini API routes.' },
        ],
      },
      { type: 'heading', level: 2, text: '6 Security Permission Gates' },
      {
        type: 'paragraph',
        text: 'PlatyPi OS separates capabilities behind six explicit runtime permissions managed in System Control Center and the All Tools modal:',
      },
      {
        type: 'table',
        table: {
          headers: ['Permission Key', 'Label', 'Risk', 'Scope & Controls'],
          colWeights: [1.25, 1.15, 0.7, 2.5],
          rows: PERMISSION_SPECS.map((p) => [p.key, p.label, p.riskLevel, p.scope]),
        },
      },
      { type: 'heading', level: 2, text: 'Urban Poacher AI Coin Economy' },
      {
        type: 'paragraph',
        text: 'PlatyPi includes an optional Urban Poacher AI Coin Wallet ledger backed by /api/ai-wallet/* endpoints for voucher redemption, coin transfers, receipt verification, ledger exports, and cost-profile monitoring of local vs. cloud AI model usage.',
      },
    ],
  },
  {
    id: 'ch-2',
    number: '02',
    title: 'Quick Start & Interface Personalization',
    summary: 'First-boot setup, Touch Mode for 5" and 7" Pi displays and Android, visual themes, HUD layouts, screen fitting, and keyboard shortcuts.',
    blocks: [
      { type: 'heading', level: 2, text: '5-Minute First Launch Checklist' },
      {
        type: 'steps',
        items: [
          { title: 'Complete the First-Boot Wizard', text: 'On initial launch, choose your starter companion, set your Operator Callsign, and confirm safe-mode / permission preferences.' },
          { title: 'Pick Your Theme & Layout', text: 'Open Cockpit -> Overview -> Themes & Layouts to select from 5 cyberpunk color themes and 3 HUD layouts.' },
          { title: 'Check Hardware & Drivers', text: 'Visit Cockpit -> Hardware Gear to tick off owned Wi-Fi, BLE, SDR, LoRa, or GPS adapters, then verify host detection in Tools & CLI -> Drivers.' },
          { title: 'Save Your First Backup or Sync Code', text: 'Click Cloud Sync in the header to create an Operator Sync Code, or export platypi_usb_snapshot.json from the footer.' },
          { title: 'Run One Drill & One Capture Check', text: 'Rotate your companion’s 3 skills in Cockpit, run a passive OSINT lookup in Defense Lab, or inspect a real .pcap file in Recon & RF -> Captures.' },
        ],
      },
      { type: 'heading', level: 2, text: '5 Themes & 3 HUD Layouts' },
      {
        type: 'table',
        table: {
          headers: ['Theme Name', 'Visual Palette & Mood', 'Default Layout'],
          colWeights: [1.5, 2.7, 1.2],
          rows: CYBERPUNK_THEMES.map((t) => [t.name, t.subtitle, t.defaultLayout]),
        },
      },
      {
        type: 'table',
        table: {
          headers: ['Layout Mode', 'Description'],
          colWeights: [1.5, 4.0],
          rows: CYBERPUNK_LAYOUTS.map((l) => [l.name, l.description]),
        },
      },
      { type: 'heading', level: 2, text: 'Streamlined Boot Splash & Unified Top Header Bar' },
      {
        type: 'bullets',
        items: [
          { label: 'Fast-Enter Cyberpunk Boot Splash', text: 'Displays live boot diagnostics with 1-click entry (or automatic launch via ?autostart=1) directly into your 6-workspace desktop.' },
          { label: '1-Click Wi-Fi Monitor Button', text: 'Opens the Unified Wi-Fi Monitor (Packets, Handshakes, and Real-Time Deauth Detector) from anywhere without hunting across overlapping windows.' },
          { label: 'Pi 5, Hardware & Tools Popover', text: 'Header controls give single-row access to Pi 5 / Host Link, Hardware Manager (MT7921AU Monitor/Regular/Promiscuous state), Save USB, and the Tools popover (Touch Mode, Accessibility, All Tools Ctrl+K, and Quick Actions).' },
          { label: 'Touch / Touch ON Toggle', text: 'Switches the interface to 44–50 px thumb-friendly tap targets, enables the swipeable bottom Touch Control Dock, adds a one-tap 8-Gotchi Quick Deck, and offers a Fullscreen kiosk toggle.' },
          { label: '5" & 7" Pi Touch Display 2 Presets', text: 'Switch density live between 5" HiDPI (1.35x), 7" native (1.0x), and Auto detection from the Cockpit Quick-Start Card or Touch Quick Control Deck. On Pi 4/5 standalone images, configure PANEL_SIZE, DISPLAY_SCALE, ROTATION=270, and ENABLE_OSK=1 in /boot/firmware/platypi_os/touch2.conf on the FAT32 bootfs partition.' },
          { label: 'First-Run Quick-Start Cockpit Card', text: 'Provides a dismissible 4-step launch checklist at the top of Cockpit -> Overview covering Pi 5 & Touch Display 2 presets, Drivers check, live Free Monthly AI Quota (0 UPC local AI), and direct User Guide / Wiki access.' },
          { label: 'Built-In Hacker’s Virtual Keyboard', text: 'Provides Ctrl, Alt, Tab, Esc, arrows, and terminal symbols on touch screens without needing a physical keyboard.' },
          { label: 'Screen Fit Control', text: 'Fine-tune viewport padding, overscan compensation, and UI scaling for HDMI TVs, small field monitors, and tablets.' },
        ],
      },
      { type: 'heading', level: 2, text: 'Keyboard Accessibility Shortcuts' },
      {
        type: 'table',
        table: {
          headers: ['Keys', 'Action', 'Scope'],
          colWeights: [1.55, 3.0, 1.0],
          rows: PLATYPI_KEYBOARD_SHORTCUTS.map((s) => [s.keys, s.action, s.scope]),
        },
      },
    ],
  },
  {
    id: 'ch-3',
    number: '03',
    title: 'The 8 Living Cyber Companions & Evolution System',
    summary: 'Complete roster of all 8 Gotchis, care & skill cooldowns, 6-stage evolution gates, Cyber Pet Bond, Squad Ops, and appearance customization.',
    blocks: [
      {
        type: 'paragraph',
        text: 'PlatyPi OS pairs every security discipline with one of 8 Aussie cyber companions rendered on an interactive 3D stage. Each companion tracks independent XP, Bond percentage, Evolution Stage (1–6), Skill Drills Passed, Modular Gear, Cyber IQ Drills, and a persistent 24-entry Memory Journal.',
      },
      ...buildCompanionRows(),
      { type: 'heading', level: 2, text: 'Care Cycles, Anti-Spam Cooldowns & Skill Rotation' },
      {
        type: 'bullets',
        items: [
          { label: 'Feed Snack (30s cooldown)', text: 'Restores companion energy and grants a small bond boost before intensive lab sessions.' },
          { label: 'Play & Spar (45s cooldown)', text: 'Builds morale, bond chemistry, and readiness across sparring drills.' },
          { label: 'Rest (40s cooldown)', text: 'Recharges stamina fully so automated workflows run at maximum precision.' },
          { label: 'Skill Execution (20s cooldown)', text: 'Rotate across all 3 domain skills rather than repeating one back-to-back to earn 100% XP and count toward Skill Drills Passed.' },
        ],
      },
      { type: 'heading', level: 2, text: '6-Stage Earned Evolution Gates' },
      {
        type: 'paragraph',
        text: 'Evolutions cannot be spammed: each stage unlocks only when all four milestones are met (XP, Bond %, Skill Drills Passed, and Tier 2 Modular Gear equipped). Monthly CTF seasons also award Evolution Points (EP).',
      },
      { type: 'table', table: buildEvolutionTable() },
      { type: 'heading', level: 2, text: 'Cyber Pet Bond, Appearance Customizer & Squad Ops' },
      {
        type: 'bullets',
        items: [
          { label: 'Cyber Pet Bond Studio', text: 'Progress through 5 Bond Tiers, complete 12 Cyber IQ Drills, set your Operator Callsign, run Bonding Rituals, and review up to 24 saved memories per Gotchi.' },
          { label: 'Appearance Customizer', text: 'Personalize skin tone (Natural, Chrome Cyan, Crimson Oni, Bio Phosphor, Synth Violet, Solar Gold), finish (Matte, Chrome, Stealth, Holo-Scan), hairstyle, and headwear (Cyber Akubra, AR Visor, Holo Cat Ears, Oni Horns, Neural Crown).' },
          { label: 'Gotchi Squad Ops', text: 'Assemble Solo, Duo, Trio, or Full-Squad teams to run multi-domain diagnostic operations. Teaming companions builds Pairwise Squad Chemistry and awards bonus Squad XP and EP.' },
          { label: 'Companion Chat', text: 'Ask your active Gotchi questions directly for offline contextual guidance or hybrid AI explanations.' },
        ],
      },
    ],
  },
  {
    id: 'ch-4',
    number: '04',
    title: 'Cockpit Workspace (Overview, Gear & Scripts)',
    summary: 'Daily command deck, Next Steps engine, hardware inventory, Scripts Studio, Command Conversion Table, and Hybrid AI Router.',
    blocks: [
      { type: 'heading', level: 2, text: 'Overview & Next Steps Deck' },
      {
        type: 'paragraph',
        text: 'Cockpit -> Overview hosts the active Gotchi 3D stage, status logs, care/skill controls, themes & layouts switcher, Squad Ops launcher, and the Next Steps Deck. The Next Steps engine automatically highlights your most productive next action—such as fixing a missing driver, resolving a defense alert, rotating a skill, or backing up a snapshot.',
      },
      { type: 'heading', level: 2, text: 'Hardware Gear Inventory' },
      {
        type: 'paragraph',
        text: 'Cockpit -> Hardware Gear tracks all 23 built-in adapters across Wi-Fi, Bluetooth/BLE, SDR/Sub-GHz/LoRa, MCU/Hosts, and GPS/NFC. Check the gear you own to unlock direct jump links into each device’s matching lab, or register custom adapters.',
      },
      { type: 'heading', level: 2, text: 'Scripts Studio & Command Conversion Table' },
      {
        type: 'bullets',
        items: [
          { label: 'Multi-Target Generator', text: 'Convert plain-English instructions or voice prompts into structured DuckyScript, GS (.gs), PowerShell, or JSON automation blueprints.' },
          { label: 'Dry-Run Safety Linter', text: 'Automatically scans every generated script and blocks destructive, credential-stealing, or unauthorized payloads before export or copy.' },
          { label: 'Command Conversion Table', text: 'Translates common Kali/Parrot/Linux commands into Windows PowerShell/CMD equivalents and flags whether each tool runs natively on Windows, requires WSL2, or is Linux/Pi 5 only.' },
        ],
      },
      { type: 'heading', level: 2, text: 'Hybrid AI Router & Offline Model Vault' },
      {
        type: 'paragraph',
        text: 'The Hybrid AI Router coordinates local llama.cpp models (default port 8080 via platypi_router.py) alongside optional cloud endpoints. Three modes are supported: Auto Hybrid (routes sensitive internal IPs/MACs locally while escalating heavy summaries), Local Only (100% air-gapped), and Cloud Heavy. Use Wake/Sleep controls in the Model Vault to reclaim RAM on 4 GB or 8 GB Raspberry Pi 5 builds.',
      },
      {
        type: 'code',
        title: 'Quick Check — Hybrid AI Router & Local Health Endpoints',
        code: `# Verify local router status and wake/sleep controls\ncurl http://localhost:3000/api/router/status\ncurl http://localhost:3000/api/ai/cost-profile\ncurl http://localhost:3000/api/models/vault`,
      },
    ],
  },
  {
    id: 'ch-5',
    number: '05',
    title: 'Recon & RF Workspace (Radar, Captures, BLE & Keys)',
    summary: 'Real-signal 3D Radar & ADS-B skymap, Biscuit wardriving, PCAP/SDR waterfalls, nRF24/Deauth monitors, Ubertooth One BLE, and API Keys vault.',
    blocks: [
      { type: 'heading', level: 2, text: 'Radar Skymap (Zero-Emulation Live Signals)' },
      {
        type: 'paragraph',
        text: 'Recon & RF -> Radar Skymap renders strictly real detected signals—never fake or simulated targets. Use your real browser GPS or enter custom latitude/longitude coordinates to plot:',
      },
      {
        type: 'bullets',
        items: [
          { label: 'Host Wi-Fi & BLE Sweeps', text: 'Continuous Wi-Fi sweep merges detected APs, signal strength, channels, and encryption status into the live 3D scene and telemetry charts.' },
          { label: 'Live ADS-B Airspace & Satellites', text: 'Polls aircraft and helicopters from airplanes.live, OpenSky Network, or local dump1090/RTL-SDR receivers alongside overhead satellite passes.' },
          { label: 'Biscuit & Biscuit Pro Wardriving', text: 'Connects ESP32 / ESP32-S3 wardriving boards over Web Serial (115200 baud) or /dev/platypi-biscuit to stream NMEA GNSS coordinates and export WiGLE v1.4 CSV or Wardrift JSON.' },
          { label: 'Heltec T114 Meshtastic Mesh', text: 'Monitors SX1262 LoRa mesh packets with 228-byte payload validation across AU_915, US_915, EU_868, and NZ_865 regions.' },
          { label: 'Remote ID & ALPR Awareness', text: 'Tracks passive broadcast Remote ID drones and public optical/ALPR camera markers when real feeds are attached.' },
        ],
      },
      { type: 'heading', level: 2, text: 'Unified Wi-Fi Monitor (Packets, Handshakes & Real-Time Deauth Detector)' },
      {
        type: 'paragraph',
        text: 'Launch the Unified Wi-Fi Monitor from the top header (Wi-Fi Monitor) or Recon & RF -> Captures. All three wireless analysis workflows operate in one synchronized window:',
      },
      {
        type: 'bullets',
        items: [
          { label: 'Packets Tab (Live tshark/Npcap + Offline .pcap)', text: 'Inspect real IEEE 802.11 / Radiotap / Ethernet frames, filter by protocol/SSID/BSSID, examine hex + ASCII byte dumps, and stage snapshots straight into /captures with Save to /captures.' },
          { label: 'Handshakes Tab (EAPOL M1–M4 Reconstruction)', text: 'Tracks real 4-way EAPOL exchanges by BSSID/STA, displays key-message completeness (M1–M4), and logs captured sessions into /captures/handshakes with Wireshark .pcap and audit exports.' },
          { label: 'Real-Time Deauth Detector Tab', text: 'Evaluates 0x0C Deauthentication and 0x0A Disassociation bursts in real time, displays CLEAR / ELEVATED / CRITICAL alert rates and per-BSSID tallies, logs incidents to /api/deauth/alerts with automated .pcap snippet capture, exports JSON/CSV logs, and jumps to matching frames with Inspect.' },
          { label: 'Live Band & Channel Hopper (2.4 / 5 / 6 GHz PSC)', text: 'Switch between Locked Channel, 2.4 GHz (1/6/11 or full), 5 GHz, 6 GHz PSC, or Tri-Band automated scan loops. Tunes compatible host adapters directly via POST /api/packets/channel.' },
          { label: 'MT7921AU Wi-Fi 6E & Multi-Mode Hardware Control', text: 'Supports Panda PAU0F AXE3000 & Alfa AWUS036AXML (0e8d:7961) WebUSB pairing plus accurate host kernel switching and verification across Monitor, Regular (Managed), and Promiscuous modes on Windows (RUN-PLATYPI-LIVE.bat), Kali/Parrot, Pi 5 OS, and Android.' },
        ],
      },
      { type: 'heading', level: 2, text: '/captures Folder, Auto-Export Checkboxes & SDR Waterfall' },
      {
        type: 'bullets',
        items: [
          { label: '/captures Auto-Routing & Wireshark Checkboxes', text: 'Captures and EAPOL handshakes automatically populate /captures/wifi and /captures/handshakes. Persistent checkboxes control Wireshark Binary Capture (.pcap), Wireshark Display Filter (.txt), Structured JSON (.json), CSV Table (.csv), Study Report (.md), and Auto-export on capture / handshake. Hashcat (.hc22000) and John the Ripper cracking exports remain disabled under defensive safety policy.' },
          { label: 'HackRF One & RTL-SDR Live Spectrum', text: 'Connect HackRF One (1 MHz–6 GHz) or RTL-SDR Blog V3/V4 (500 kHz–1.766 GHz) via WebUSB or host hackrf_sweep / rtl_power bridges to view live dBm waterfall bins. Also imports saved .csv sweeps.' },
          { label: 'nRF24L01+ / CC1101 Inspector', text: 'Receive-only Sub-GHz (315/433/868/915 MHz) and 2.4 GHz spectral inspection for sensor and ISM band diagnostics.' },
        ],
      },
      { type: 'heading', level: 2, text: 'Audio & BLE Lab (Ubertooth One & Heltec T114)' },
      {
        type: 'bullets',
        items: [
          { label: 'Ubertooth One (1D50:6002)', text: 'Passive BLE advertising channel (37/38/39) capture, Bluetooth Classic LAP surveys, and 2.4 GHz spectrum sweeps via WebUSB or host ubertooth-* binaries, exporting Wireshark DLT 256 .pcap files.' },
          { label: 'Heltec T114 BLE 5.0 Sniffer', text: 'Pairs with Nordic nRF52840 USB-C dongles running Platypus or Naughty Platypus BLE firmware over Web Serial / NUS telemetry.' },
          { label: 'Bluetooth SIG GATT Hex Decoder', text: 'Paste raw hex bytes to decode UTF-8 text, decimal values, and standard Bluetooth SIG service UUIDs.' },
          { label: 'WebAudio Stereo Calibration', text: 'Local reference tone generator (250 Hz, 440 Hz, 1 kHz, 4 kHz) for audio-path verification.' },
        ],
      },
      { type: 'heading', level: 2, text: 'Wardrive API Keys Vault' },
      {
        type: 'paragraph',
        text: 'Recon & RF -> API Keys stores credentials for WiGLE v1.4 and Wardrift uploads server-side via /api/wardrive/credentials. Keys are never shown in plain telemetry logs and can be added, tested, or deleted at any time.',
      },
    ],
  },
  {
    id: 'ch-6',
    number: '06',
    title: 'Tools & CLI Workspace (GitHub, Kali CLI, Drivers & Bounty)',
    summary: 'Sandboxed Bash/Python/Node shell, 8 SecLists wordlists, 20 curated GitHub repos, 26-driver probe, and Tassiegotchi Bug Bounty workbench.',
    blocks: [
      { type: 'heading', level: 2, text: 'Plain-English AI Defensive Script Builder (Kali CLI)' },
      {
        type: 'paragraph',
        text: 'Above the Split Terminal & IDE in Tools & CLI -> Kali CLI, enter a plain-English defensive goal (such as auditing staged captures, summarizing beacon telemetry, or scanning ~/wordlists) to synthesize and optionally auto-run a safe Bash, Python 3, or Node.js script via the Gemini Interactions API (POST /api/terminal/nl-script, with deterministic offline fallback).',
      },
      {
        type: 'callout',
        tone: 'safety',
        title: 'Defensive Sandbox Policy Gate',
        text: 'Both the NL prompt validator and generated-code linter enforce strict read-only workspace boundaries (~/) inside platypi-kali-sandbox. Requests for offensive pentesting, deauth floods, exploitation, spoofing, or Hashcat/John credential cracking are rejected automatically.',
      },
      { type: 'heading', level: 2, text: 'Kali CLI Sandbox & 3 Gotchi Execution Modes' },
      {
        type: 'paragraph',
        text: 'Tools & CLI -> Kali CLI provides a workspace-jailed terminal supporting Bash, Python 3, and JavaScript (Node) alongside guided wrappers for Kali, Parrot, and Windows tools. Switch execution modes anytime:',
      },
      {
        type: 'bullets',
        items: [
          { label: 'Manual Mode', text: 'You type and execute every command directly with syntax guidance and safety linting.' },
          { label: 'Gotchi Assist Mode', text: 'Your active Gotchi recommends flags, wordlists, and next-step commands while waiting for your confirmation.' },
          { label: 'Fully Gotchi Squad Mode', text: 'Assigns a read-only multi-step defensive pipeline to your companion squad for automated reporting inside sandbox bounds.' },
        ],
      },
      { type: 'heading', level: 2, text: 'SecLists Wordlists Vault & Custom Wordlist Forge' },
      {
        type: 'paragraph',
        text: 'Stage any built-in wordlist directly into ~/wordlists/ for authorized offline password auditing, fuzzing, and training exercises, or build tailored lists with the Custom Wordlist Forge:',
      },
      { type: 'table', table: buildWordlistsTable() },
      { type: 'heading', level: 2, text: 'Curated GitHub Tool Discovery (20 Featured Repositories)' },
      {
        type: 'paragraph',
        text: 'Tools & CLI -> GitHub Tools searches live GitHub security repositories (/api/github/search-tools), inspects README highlights, shows hardware prerequisites, and pairs each tool with the best Gotchi companion. Core curated picks include:',
      },
      { type: 'table', table: buildGithubReposTable() },
      { type: 'heading', level: 2, text: 'Drivers Manager' },
      {
        type: 'paragraph',
        text: 'Tools & CLI -> Drivers probes connected USB/PCI devices (lsusb, lspci, lsmod, modinfo, pnputil) and classifies all 26 supported adapters as Installed, Missing Driver, or Needs Verify. Generates downloadable one-click scripts for Kali/Parrot/Debian, Raspberry Pi OS (with DKMS headers), Arch/BlackArch, Windows (Npcap, tshark, COM drivers, Zadig WinUSB, usbipd-win), and macOS. See Chapter 11 for the full 26-driver matrix.',
      },
      { type: 'heading', level: 2, text: 'Tassiegotchi Bug Bounty Workbench' },
      {
        type: 'bullets',
        items: [
          { label: 'Wildcard Safe-Harbor Scope Validator', text: 'Test targets against explicit in-scope and out-of-scope rules (including *.example.com wildcards) before doing any research.' },
          { label: 'Exact FIRST CVSS v3.1 Calculator', text: 'Score Attack Vector, Complexity, Privileges Required, User Interaction, Scope, and CIA impacts to compute precise base scores and severity ratings.' },
          { label: '6-Phase Hunt Coaching & Ledger', text: 'Track program targets, triage status, payout notes, and step-by-step responsible disclosure checklists.' },
          { label: 'Markdown Disclosure Export', text: 'One-click export formatted for HackerOne, Bugcrowd, Intigriti, or direct vendor security teams.' },
        ],
      },
    ],
  },
  {
    id: 'ch-7',
    number: '07',
    title: 'Defense & Net Workspace (Defense Lab, OpenWrt & Tor)',
    summary: 'Passive OSINT command center, Deep Research threat briefs, hardening checklists, OpenWrt AP rogue-audit linter, and Tor circuit diagnostics.',
    blocks: [
      { type: 'heading', level: 2, text: 'Defense Lab: Passive OSINT & Endpoint Hardening' },
      {
        type: 'bullets',
        items: [
          { label: 'Passive OSINT Lookups', text: 'Inspect public DNS records (A, AAAA, MX, NS, TXT, SPF, DKIM, DMARC), RDAP/ASN ownership, IEEE MAC OUI vendors, and TLS Certificate Transparency SANs for domains and IPs you own or are authorized to assess.' },
          { label: 'Deep Research Agent', text: 'Launch structured defensive threat briefs (/api/deep-research/*) with editable plans, cited summaries, and follow-up Q&A.' },
          { label: 'Hardening Checklists & Advisories', text: 'Step through workstation, Wi-Fi, and Bluetooth privacy hardening items (+18 XP per item and +15 XP per resolved advisory, strictly one-time awards).' },
          { label: 'Unknown-Tracker Alerts', text: 'Flags persistent unknown BLE beacons and open-SSID risks so you can audit personal gear proactively.' },
        ],
      },
      { type: 'heading', level: 2, text: 'OpenWrt AP & Pi 5 Pineapple Rogue-Audit Lab' },
      {
        type: 'paragraph',
        text: 'Led by CassoGotchi, Defense & Net -> OpenWrt AP inspects wireless access-point configurations (hostapd, dnsmasq, firewall ACLs, VLANs, WPA2/WPA3 settings), flags plaintext Telnet or default credentials, and supports defensive rogue-AP awareness on isolated lab subnets.',
      },
      { type: 'heading', level: 2, text: 'Tor Browser & TransProxy Diagnostics' },
      {
        type: 'paragraph',
        text: 'Defense & Net -> Tor probes local Tor daemon readiness, verifies TransProxy/Torsocks routing status, selects browse security levels, and checks circuit connectivity via /utils/torProxyServer.ts before sensitive research.',
      },
    ],
  },
  {
    id: 'ch-8',
    number: '08',
    title: 'Akademia Workspace (Training, Versus Arena & Tutorials)',
    summary: 'Monthly CTF seasons, OSINT Academy quizzes, Cyber Bond 2-Player drills, live 1v1–6v6 WebSocket Cyber Range, and interactive tutorials.',
    blocks: [
      { type: 'heading', level: 2, text: 'Monthly CTF Arena & Evolution Points (EP)' },
      {
        type: 'paragraph',
        text: 'Each calendar month rotates a 5-challenge CTF season spanning Crypto & Encoding, Network & PCAP, Web & AppSec, DFIR & Logs, and a Purple Boss challenge. Every challenge contains 3 progressive stages with artifacts, two hint tiers, MITRE/OWASP references, and instant Evolution Points (EP), XP, Bond, and Cyber IQ rewards upon solving—plus a full-season completion bonus.',
      },
      { type: 'heading', level: 2, text: 'OSINT Academy & Consent-Gated 2-Player Drills' },
      {
        type: 'bullets',
        items: [
          { label: 'OSINT Academy Courses', text: 'Structured lessons and certification quizzes covering DNS hygiene, metadata minimization, public-record triage, and defensive footprinting.' },
          { label: 'Cyber Bond Academy', text: 'Guided discipline drills that grow your active companion’s Cyber IQ score and Bond tier.' },
          { label: '2-Player Mutual-Opt-In Sandbox', text: 'Consent-gated training exercises requiring both participants to opt in, featuring a persistent STOP SESSION emergency halt button.' },
        ],
      },
      { type: 'heading', level: 2, text: 'Versus Arena (1v1–6v6 WebSocket & Offline AI Arena)' },
      {
        type: 'paragraph',
        text: 'Create or join a Room Code to battle friends over LAN or HTTPS WebSockets (1v1 up to 6v6 tactical Cyber Range teams) using your evolved Gotchi squads. When offline, switch immediately to the single-player Offline AI Arena. After any match, inspect network traffic flows inside the Range Topology Replay panel.',
      },
      { type: 'heading', level: 2, text: 'Tutorials Lab' },
      {
        type: 'paragraph',
        text: 'Interactive topology diagrams and step-by-step setup guides covering 6v6 PvP arena wiring, Windows installation, Raspberry Pi 5 flashing, and field radio connections.',
      },
    ],
  },
  {
    id: 'ch-9',
    number: '09',
    title: 'Device & OS — USB, SSD, Desktop & Mobile Deployment',
    summary: 'Complete setup guides for Windows writable USB, Kali & Parrot writable USB overlay, standalone Raspberry Pi 5 SSD image, EXE, Android APK & T114 WebFlasher.',
    blocks: [
      {
        type: 'paragraph',
        text: 'Open Device & OS -> Pi 5 OS & APK to access the three-platform image switcher (Windows USB, Kali & Parrot USB, Pi 5 SSD Image) plus an expandable drawer for the native Windows desktop app, Android APK, and custom Raspberry Pi tools. All generated disk images embed your latest workspace snapshot and optional captures.',
      },
      { type: 'heading', level: 2, text: '1. Windows Writable USB Image (Windows 10 / 11)' },
      {
        type: 'paragraph',
        text: 'Launches PlatyPi OS directly from a writable FAT32 USB flash drive on top of Windows 10 or 11—never replacing or modifying Windows. Includes both a portable Live View and a clean Install/Uninstall option.',
      },
      {
        type: 'bullets',
        items: [
          { label: 'Direct Disk Image', text: 'PlatyPi-OS-Windows-Writable-USB.img.gz — spec-compliant DOS MBR + FAT32 writable image built via POST /api/windows-usb/build-image.' },
          { label: 'Portable Kit ZIP', text: 'PlatyPi-OS-Windows-USB-Kit.zip — extract directly onto any FAT32/exFAT USB stick without raw flashing.' },
          { label: 'Live View Launcher & USB Adapter Control', text: 'Double-click RUN-PLATYPI-LIVE.bat to launch PlatyPi OS directly from the USB drive with host Npcap/tshark & WebUSB/WinUSB adapter control (including MT7921AU Panda PAU0F / Alfa AWUS036AXML).' },
          { label: 'Install & Uninstall Option', text: 'Run INSTALL-PLATYPI-WINDOWS.ps1 to install cleanly onto Windows, or pass -Uninstall to remove cleanly without touching user data.' },
          { label: 'USB Writer Script', text: 'Write-PlatyPi-USB.ps1 formats and writes the image safely with drive-letter verification.' },
        ],
      },
      { type: 'heading', level: 2, text: '2. Kali & Parrot Writable USB Overlay' },
      {
        type: 'paragraph',
        text: 'Important: This is NOT a Kali or Parrot replacement OS image. It is a single writable PlatyPi OS overlay image (volume label PLATYPI_OS) designed to run ON TOP OF your existing Kali Linux or Parrot OS machine with both Live View and Install options, including elevated iw/airmon-ng kernel mode control for MT7921AU and companion Wi-Fi adapters.',
      },
      {
        type: 'bullets',
        items: [
          { label: 'Image & Kit Downloads', text: 'PlatyPi-OS-Writable-USB-<arch>.img.gz and PlatyPi-OS-Writable-USB-Kit.zip via /api/linux-usb/build-image and /api/linux-usb/build-kit.' },
          { label: 'Live View', text: 'Run RUN-PLATYPI-LIVE.sh directly from the USB drive to launch PlatyPi OS over your live Kali or Parrot desktop with USB Wi-Fi Monitor/Regular/Promiscuous switching.' },
          { label: 'Install Option', text: 'Run INSTALL-PLATYPI-OS.sh to install PlatyPi OS cleanly alongside your existing Kali/Parrot tools and desktop launcher (PlatyPi-OS.desktop).' },
          { label: 'USB Writer', text: 'write-platypi-usb.sh (Linux/macOS) or Write-PlatyPi-USB.ps1 (Windows), plus included GRUB2 and Syslinux overlay menu configs.' },
        ],
      },
      { type: 'heading', level: 2, text: '3. Raspberry Pi 5 Standalone Write-to-SSD OS Image' },
      {
        type: 'paragraph',
        text: 'Streamlined into a single standalone write-to-SSD OS image supporting PCIe NVMe Gen 3 HATs or USB 3.0 SSDs. Toggle your boot media, hostname (default platypi), Wi-Fi Hotspot, USB-C Gadget Mode, workspace snapshot, and captures folder before downloading via POST /api/pi5-os/build-direct-image.',
      },
      {
        type: 'code',
        title: 'Write Standalone Pi 5 SSD Image (Linux / macOS)',
        code: `# Replace /dev/sdX with your verified SSD device (double-check with lsblk!)\ngzip -dc PlatyPi-OS-Pi5-PLATYPI-NVME.img.gz | sudo dd of=/dev/sdX bs=4M status=progress conv=fsync && sync`,
      },
      {
        type: 'table',
        table: {
          headers: ['Pi 5 Access Method', 'URL / Address', 'Notes'],
          colWeights: [1.55, 1.85, 2.2],
          rows: [
            ['Built-in Wi-Fi Hotspot', 'http://10.42.0.1:3000', 'Connect any device to SSID PlatyPi-5G (WPA2).'],
            ['mDNS Local Hostname', 'http://platypi.local:3000', 'Works on the hotspot or shared LAN.'],
            ['USB-C Ethernet Gadget', 'http://10.55.0.1:3000', 'Single USB-C cable (dwc2 + g_ether) for RF-silent rooms.'],
          ],
        },
      },
      {
        type: 'callout',
        tone: 'tip',
        title: 'Alternative: Raspberry Pi Imager + bootfs Bundle',
        text: 'Flash official Raspberry Pi OS (64-bit) with Raspberry Pi Imager (set hostname platypi and enable SSH), then extract PlatyPi-PiOS-Bootfs-Bundle.zip onto the bootfs partition and run inject-bootfs.ps1 (Windows) or bash ./inject-bootfs.sh (macOS/Linux). Power the Pi 5 with a 27W (5V/5A) USB-C PD supply and wait 3–5 minutes on first boot.',
      },
      { type: 'heading', level: 2, text: '4. Native Windows App, Android APK & Heltec T114 WebFlasher' },
      {
        type: 'bullets',
        items: [
          { label: 'Windows Desktop App (PlatyPi.exe)', text: 'Single standalone chromeless desktop launcher, or download PlatyPi-Windows-Native-Kit.zip with Install-PlatyPi-Windows.ps1, LAN pairing toggle (port 3000 firewall rule), and Electron tray kit.' },
          { label: 'Universal Android APK (PlatyPi.apk)', text: 'Single install for Android 10+. Runs 100% standalone using phone Wi-Fi and automatically shows a Link to PlatyPi OS pop-up whenever your Raspberry Pi 5 (SSH port 22) comes online. Preview-safe PlatyPi-APK.zip and Android Studio Source Kit are also provided.' },
          { label: 'Heltec T114 UF2 WebFlasher', text: 'Flash Platypus, Naughty Platypus BLE, or Meshtastic UF2 firmware onto Heltec T114 (nRF52840 + SX1262) boards directly over USB-C bootloader mount (/api/t114-flasher/*).' },
        ],
      },
      { type: 'heading', level: 2, text: '5. System Control Center' },
      {
        type: 'paragraph',
        text: 'Device & OS -> Control Center verifies SHA-256 checksums across all signed release artifacts in /releases/, checks system health (/api/system/health), applies atomic updates with rollback support, builds edition bundles, and exports diagnostic reports.',
      },
    ],
  },
  {
    id: 'ch-10',
    number: '10',
    title: 'Complete 64-Tool Catalog Reference',
    summary: 'Every tool in the unified PlatyPi OS registry with Kali/Parrot equivalents, workspace locations, and summaries.',
    blocks: buildFullToolCatalogBlocks(),
  },
  {
    id: 'ch-11',
    number: '11',
    title: 'Hardware & Driver Compatibility Matrix',
    summary: 'All 23 supported hardware gear profiles and 26 adapter drivers with chipsets and USB VID:PID identifiers.',
    blocks: buildHardwareMatrixBlocks(),
  },
  {
    id: 'ch-12',
    number: '12',
    title: 'Urban Poacher Token System, AI Big Brain Billing, Storefront & Legal Guide',
    summary: 'Complete reference for live AI Big Brain Token parity, 1:1 monthly free allowance, seamless zero-overdraft auto-pay, 5-SKU pre-flashed hardware storefront, 0% fee holder USD cash-out, and all 6 regulatory compliance pillars.',
    blocks: [
      { type: 'heading', level: 2, text: '1. Live AI Big Brain Token Parity & 1:1 Monthly Free Allowance' },
      {
        type: 'paragraph',
        text: 'Urban Poacher Token (UPC) is PlatyPi OS’s closed-loop utility credit pegged 1:1 to the current dollar value of an AI Big Brain Token (default $0.0100 USD per token / 100 UPC = $1.00 USD, synchronized via GET /api/ai-wallet/rate and configurable via URBAN_POACHER_AI_BIG_BRAIN_USD_PER_TOKEN or the Owner Admin Console). Your monthly Free Tokens strictly equal the monthly free AI Big Brain usage allowed (1:1 via URBAN_POACHER_FREE_BIG_BRAIN_USAGE, default 500). Free monthly compute tokens are for AI compute only and have $0.00 cash surrender value.',
      },
      {
        type: 'bullets',
        items: [
          { label: 'Spend Order & Typical AI Costs', text: 'Billing draws from your synced Free Monthly Allowance first (resets monthly, $0.00 cash value), then permanent purchased/received UPC (never expires). Local AI (llama.cpp / Ollama): 0 UPC · Standard Cloud AI: 15 UPC (~$0.15) · Heavy --big Escalation: 35 UPC (~$0.35).' },
          { label: 'Easy Payment Checkout & Bundle Packs', text: 'Purchase Urban Poacher Tokens at live parity with 0% platform fee via Credit/Debit Card, Apple Pay / Google Pay, Bank ACH Transfer, or PayPal/Venmo (POST /api/ai-wallet/usd-exchange), or pick discounted fixed bundles (Outback Scout 500 = $5.00, Netrunner Syndicate 1,500 = $12.00, Kaiju Fleet 5,000 = $30.00). Tokens credit immediately and generate a SHA-256 hash-chained 3rd-party receipt.' },
          { label: 'Live Parity Ticker', text: 'The Urban Poacher modal header shows the live USD/UPC rate and includes a 1-click Sync Rate button so buyers, AI billing, hardware checkout, and holder cash-outs always reflect the exact current AI Big Brain token dollar value.' },
        ],
      },
      { type: 'heading', level: 2, text: '2. Seamless Automatic AI Big Brain Billing & Strict Zero-Overdraft Pausing' },
      {
        type: 'paragraph',
        text: 'All AI Big Brain workloads (Deep Research Agent, Gotchi Squad Sprints, Script Alchemist, Command Conversion Table, OSINT Command Center, and custom Big Brain invoices) accept Urban Poacher Tokens seamlessly and automatically when Auto-Pay is enabled. Billing draws from your synced Free Monthly Big Brain allowance first, then your purchased/received UPC balance.',
      },
      {
        type: 'callout',
        tone: 'tip',
        title: 'Strict Zero-Overdraft Guarantee (HTTP 402 Pause & Resume)',
        text: 'PlatyPi OS never deducts below 0 UPC and never overdrafts your wallet. If a Big Brain task or bill exceeds your available balance, it pauses safely (status paused-insufficient-balance), shows the exact shortfall plus the approximate UPC & USD needed to finish, and provides a 1-click Add Tokens to Finish button that pre-fills the Buy Tokens checkout. After adding tokens, click Resume & Pay to finish cleanly.',
      },
      { type: 'heading', level: 2, text: '3. Pre-Flashed Plug & Play Hardware Storefront (5 Separate Listings)' },
      {
        type: 'paragraph',
        text: 'Open Urban Poacher Token Store -> Hardware ($20+) to order separate bench-flashed, plug-and-play drives and RF hardware payable in USD or live-pegged Urban Poacher Tokens. Every listing includes itemized Shipping & Handling (S&H), SHA-256 manifest verification, and a 30-day DOA replacement warranty.',
      },
      {
        type: 'table',
        table: {
          headers: ['SKU', 'Hardware Listing', 'Positioning & Highlight', 'Base Price'],
          colWeights: [1.1, 2.0, 2.1, 0.9],
          rows: [
            ['PLTY-WIN-ZT20', 'PlatyPi OS — Windows Edition (USB 3.2 / NVMe SSD)', 'ZERO=TRACE · PLUG & PLAY — zero host Windows Registry or disk writes.', '$20.00 + S&H'],
            ['PLTY-KALI-ZT20', 'PlatyPi OS — Kali Linux Edition (USB 3.2 / NVMe SSD)', 'ZERO=TRACE · PLUG & PLAY — live overlay with zero host partition changes.', '$20.00 + S&H'],
            ['PLTY-PARROT-ZT20', 'PlatyPi OS — Parrot OS Edition (USB 3.2 / NVMe SSD)', 'ZERO=TRACE · PLUG & PLAY — privacy-first isolated Tor & security kit.', '$20.00 + S&H'],
            ['PLTY-PI5-FULLOS20', 'PlatyPi OS — Raspberry Pi 5 Full Operating System', 'FULL OPERATING SYSTEM · STANDALONE — boots directly into full-screen PlatyPi OS.', '$20.00 + S&H'],
            ['PLTY-T114-NP59', 'Heltec Mesh Node T114 v2 — Naughty Platypus', 'PRE-FLASHED · NAUGHTY PLATYPUS — nRF52840 + SX1262 LoRa + L76K GNSS (US915/EU868).', '$59.00 + S&H'],
          ],
        },
      },
      { type: 'heading', level: 2, text: '4. Easy Holder & Receiver USD Cash-Out (0% Platform Fee)' },
      {
        type: 'bullets',
        items: [
          { label: 'Eligible Redeemable Balance', text: 'Any holder or peer receiver of purchased/received Urban Poacher Tokens can redeem them for their current live AI Big Brain USD value at 0% platform fee ($1.00 min, $500.00 single-tx cap; POST /api/ai-wallet/cashout). Free monthly compute tokens are non-redeemable ($0 cash surrender value).' },
          { label: '4 Payout Rails', text: 'ACH Direct Deposit (1–2 business days), PayPal / Venmo (instant), Instant Debit Push (under 30 min), and USPS Certified Check (5–7 business days).' },
          { label: 'PCI-DSS v4.0 Input Guard', text: 'Raw 13–19 digit payment card PANs and raw bank routing/account numbers are strictly blocked client-side and server-side (HTTP 400 PCI_DSS_RAW_CARD_BLOCKED). Enter only tokenized payout aliases, PayPal emails, or @venmo handles.' },
        ],
      },
      { type: 'heading', level: 2, text: '5. Legal, Regulatory & Compliance Disclosures (6 Pillars)' },
      {
        type: 'bullets',
        items: [
          { label: '1. SEC / Howey Non-Security Utility Token', text: 'Urban Poacher Token (UPC) is a closed-loop software utility credit pegged 1:1 to AI Big Brain compute value. It is NOT a security, investment contract, equity share, or legal tender, and carries no expectation of speculative profit.' },
          { label: '2. FinCEN BSA / AML / OFAC & IRS 1099', text: 'Holder USD cash-outs are capped at $500.00 per single transaction, screened for OFAC sanctions & BSA/AML compliance, and subject to IRS Form W-9 / 1099-K or 1099-MISC tax reporting at $600.00+ per calendar year.' },
          { label: '3. UCC Stored-Value Redemption Rights', text: 'Purchased and peer-received UPC held in good standing are redeemable for USD at live parity with 0% platform fee; free monthly compute allowances equal monthly free Big Brain usage and hold $0 cash value.' },
          { label: '4. FTC Act § 5, Zero Overdraft & 30-Day Hardware Warranty', text: 'Live USD/UPC parity and itemized S&H are disclosed before every confirmation. Auto-Pay strictly pauses with zero overdraft. Pre-flashed hardware carries a 30-day DOA replacement warranty.' },
          { label: '5. PCI-DSS v4.0 & GLBA Privacy', text: 'PlatyPi OS never collects, logs, or stores raw credit/debit card numbers, CVVs, or raw bank routing numbers; only tokenized aliases and SHA-256 ledger receipt hashes are persisted.' },
          { label: '6. CFAA (18 U.S.C. § 1030) & FCC Part 15 / ETSI ISM', text: 'Pre-flashed Windows, Kali, Parrot, and Pi 5 drives and Heltec T114 v2 Naughty Platypus hardware are provided solely for authorized defensive auditing, education, and regional unlicensed ISM radio compliance (US 915 MHz / EU 868 MHz).' },
        ],
      },
    ],
  },
  {
    id: 'app-a',
    number: 'A',
    title: 'Appendix A — Ports, Endpoints & Quick Reference',
    summary: 'Key network ports, server API groups, snapshot/sync limits, and local service addresses.',
    blocks: [
      {
        type: 'table',
        table: {
          headers: ['Service / Feature', 'Port / Path / Limit', 'Notes'],
          colWeights: [1.7, 1.8, 2.2],
          rows: [
            ['PlatyPi Web & API Server', 'TCP :3000', 'Primary HTTP/WebSocket cockpit across Pi 5, PC & dev server.'],
            ['Local llama.cpp AI Router', 'TCP :8080', 'Private local inference endpoint managed by platypi_router.py.'],
            ['Pi 5 Hotspot / Gadget SSH', 'TCP :22', 'Auto-probed by Android APK at 10.42.0.1 / 10.55.0.1 / platypi.local.'],
            ['Cloud Sync Code Payload', '512 KB max', 'Operator Sync Code hashed with SHA-256; Push/Pull/Auto-Sync.'],
            ['Manual PDF Download', 'GET /api/manual/pdf', 'Serves PlatyPi-OS-1.1-User-Manual.pdf directly.'],
            ['Unified Monitor Channel Hopper', 'POST /api/packets/channel', 'Tunes host Wi-Fi adapters across 2.4 / 5 / 6 GHz PSC channels.'],
            ['Real-Time Deauth Alerts Log', 'GET & DELETE /api/deauth/alerts', 'Persists automated deauth spike alerts & PCAP snippets.'],
            ['Kali NL Defensive Script API', 'POST /api/terminal/nl-script', 'Synthesizes & runs read-only Bash/Python/Node audit scripts in ~/ sandbox.'],
            ['USB Image Endpoints', '/api/windows-usb/* & /api/linux-usb/*', 'Build writable .img.gz, .zip kits, launchers, and writer scripts.'],
            ['Pi 5 SSD Image Endpoint', 'POST /api/pi5-os/build-direct-image', 'Builds standalone NVMe / USB 3.0 SSD .img.gz with embedded snapshot.'],
            ['Android APK Endpoints', '/api/android-apk & /api/android-apk-kit', 'Add &wrap=zip for preview-safe archive downloads.'],
            ['Release Verification', 'GET /api/release/verify', 'Validates SHA-256 integrity of every artifact in ./releases/.'],
            ['Live Token Parity Oracle', 'GET /api/ai-wallet/rate', 'Returns live AI Big Brain USD/token parity & 1:1 free monthly allowance.'],
            ['Big Brain Auto-Pay Bills', 'GET/POST /api/ai-wallet/big-brain-bills', 'Seamless 1:1 UPC settlement with HTTP 402 strict zero-overdraft pausing.'],
            ['Hardware Storefront Orders', 'POST /api/ai-wallet/hardware-order', 'Orders $20+ S&H Zero=Trace/Pi5 drives & $59 Heltec T114 v2 in USD or UPC.'],
            ['Holder USD Cash-Out', 'POST /api/ai-wallet/cashout', '0% fee USD redemption ($500 FinCEN cap, PCI-DSS raw card block).'],
          ],
        },
      },
      { type: 'heading', level: 2, text: 'Key Backend API Route Groups (140+ Routes)' },
      {
        type: 'bullets',
        items: [
          { label: '/api/live/*', text: 'Host Wi-Fi/BLE scans, adapters, MT7921AU kernel mode switch, Ubertooth, Biscuit, GPS location, satellites, airspace, SDR probe/sweep, and Wireshark/tshark.' },
          { label: '/api/packets/* & /api/deauth/alerts', text: 'Unified Wi-Fi Monitor live capture streaming, Band/Channel Hopper tuning, and automated deauth alert snippet storage.' },
          { label: '/api/terminal/*', text: 'Sandboxed Bash/Python/Node terminal, file IDE, and Plain-English AI Defensive Script Builder (nl-script).' },
          { label: '/api/flash-drive/* & /api/pi5-os/*', text: 'Drive discovery, provisioning, custom bundles, standalone SSD image, one-shot/bootfs builders, and SSH probing.' },
          { label: '/api/windows-usb/* & /api/linux-usb/*', text: 'Writable USB images, portable kits, Live View launchers (RUN-PLATYPI-LIVE.bat/.sh), and USB writer scripts for Windows, Kali, and Parrot.' },
          { label: '/api/t114-flasher/*', text: 'UF2 firmware catalog, board detection, bootloader flashing, and adapter state binding.' },
          { label: '/api/router/*, /api/models/* & /api/ai-wallet/*', text: 'Hybrid AI routing, Wake/Sleep model vault controls, cost profiles, and Urban Poacher AI Coin ledger.' },
          { label: '/api/osint/*, /api/deep-research/* & /api/wardrive/*', text: 'Passive DNS/RDAP/OUI lookups, structured threat research briefs, and WiGLE/Wardrift uploads.' },
          { label: '/api/release/*, /api/tools/* & /api/github/*', text: 'Signed manifests, atomic updates, live binary readiness catalog, and GitHub security tool search.' },
        ],
      },
    ],
  },
  {
    id: 'app-b',
    number: 'B',
    title: 'Appendix B — Troubleshooting & Safety FAQ',
    summary: 'Solutions for USB flashing, Windows drivers, Raspberry Pi 5 boot issues, browser USB/Serial access, and iframe downloads.',
    blocks: [
      {
        type: 'steps',
        items: [
          { title: 'Windows prompts "Format disk" after flashing Pi 5 SSD', text: 'Click Cancel immediately. Windows cannot read Linux ext4 partitions—only the small FAT32 bootfs partition is readable on Windows.' },
          { title: 'Raspberry Pi 5 fails to boot or drops USB radios', text: 'Verify you are using a genuine 27W (5V/5A) USB-C PD power supply. High-power Wi-Fi adapters, HackRF, and NVMe SSDs can brown out underpowered supplies. Wait 3–5 minutes on first boot.' },
          { title: 'WebUSB / Web Serial cannot see HackRF, Ubertooth, or Biscuit', text: 'Use a Chromium-based browser (Chrome/Edge) over HTTPS or localhost, check for a data-capable USB-C cable (not charge-only), and on Windows bind WinUSB/libusbK via Zadig for SDRs or install CP210x/CH9102 drivers for serial boards.' },
          { title: 'Browser blocks direct .apk or .img.gz download inside an iframe', text: 'Use the companion preview-safe .zip download button (e.g., PlatyPi-APK.zip or PlatyPi-OS-Windows-USB-Kit.zip), extract the file locally, and install or flash from disk.' },
          { title: 'Windows SmartScreen warns when launching PlatyPi.exe or .ps1', text: 'Verify the file SHA-256 checksum against Control Center -> Release Verification first, then click More info -> Run anyway or run PowerShell scripts with -ExecutionPolicy Bypass for the current session.' },
          { title: 'Lost progress or switching to a new device', text: 'Open Cloud Sync and pull using your Operator Sync Code (PLATYPI-XXXX-...), or restore platypi_usb_snapshot.json via Load Snapshot in the footer.' },
          { title: 'How to stop a 2-Player drill immediately', text: 'Tap the persistent STOP SESSION button inside Akademia’s mutual-opt-in 2-Player sandbox to halt all active exercises instantly.' },
          { title: 'Why does Radar Skymap show zero targets indoors?', text: 'PlatyPi OS strictly enforces zero fake/emulated targets. Grant GPS/location permission, step near open sky or connect an RTL-SDR/Biscuit receiver, or poll live airplanes.live/OpenSky airspace data.' },
          { title: 'Why did my AI Big Brain task pause instead of completing?', text: 'PlatyPi OS enforces strict Zero-Overdraft Protection. When a Big Brain task requires more tokens than your available balance, it pauses safely without going negative, shows the approximate tokens and USD needed to finish, and gives a 1-click Add Tokens button.' },
          { title: 'Can I cash out Free Monthly Tokens or enter a raw card number for payout?', text: 'No. Free Monthly Tokens strictly equal your monthly free AI Big Brain usage allowed (compute-only, $0 cash value) — only purchased or peer-received UPC can be cashed out for USD. For PCI-DSS v4.0 safety, never enter raw card PANs or bank routing numbers; use a tokenized alias, PayPal email, or @venmo handle.' },
        ],
      },
      {
        type: 'callout',
        tone: 'caution',
        title: 'Authorized Use Reminder',
        text: 'Always obtain written authorization before inspecting networks, domains, hardware, or wireless environments you do not own. Keep wireless adapters in receive-only mode unless operating inside an isolated, authorized lab.',
      },
    ],
  },
];
