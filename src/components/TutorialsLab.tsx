import React, { useMemo, useState } from 'react';
import {
  Banknote,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Coins,
  Cpu,
  ExternalLink,
  Flag,
  HardDrive,
  Laptop,
  Network,
  Radio,
  Scale,
  Shield,
  ShieldAlert,
  Swords,
  Terminal,
  Trophy,
  Users,
  Wrench,
} from 'lucide-react';
import {
  OS_PLATFORM_CATALOG,
  RANGE_SCENARIOS,
  SECURITY_TOOL_CATALOG,
} from '../utils/cyberRangeEngine';
import {
  HARDWARE_STORE_CATALOG,
  URBAN_POACHER_LEGAL_PILLARS,
  formatUsdFromCents,
} from '../utils/urbanPoacherStoreLogic';
import { ArenaTopologyTutorialDiagram } from './ArenaTopologyTutorialDiagram';

export interface TutorialsLabProps {
  onNavigateTab?: (tabId: string) => void;
  onOpenTokenStore?: (tab?: 'store' | 'hardware' | 'bills' | 'cashout' | 'ledger' | 'owner') => void;
}

type TutorialTopic = 'all' | 'pvp-6v6' | 'two-player' | 'os-setup' | 'tokens-billing';

interface WalkthroughStep {
  step: string;
  title: string;
  detail: string;
  highlight?: string;
}

const ARENA_PLAY_MODES = [
  {
    id: 'ai-bots',
    badge: 'Offline & Instant',
    title: '1. Solo / Squad vs AI Bots (Zero Network Needed)',
    accent: 'border-emerald-500/40 bg-emerald-950/15',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    summary:
      'Runs the complete deterministic KotH engine locally in your browser or on a standalone PlatyPi OS unit with live topology, cooldowns, and replay.',
    steps: [
      'Pick 1v1 up to 6v6, select a scenario, choose Solo vs AI Bot, and set difficulty: Rookie Bot, Analyst Bot, or Apex Operator.',
      'Click Launch AI Match — both teams populate immediately and start ticking down the live clock.',
      'Use full Blue or Red node actions and inspect the post-match Timeline Replay.',
    ],
  },
  {
    id: 'sandbox-range',
    badge: 'Online Server (/ws/cyber-range)',
    title: '2. Online Sandboxed Range (3–5 Synthetic Nodes)',
    accent: 'border-cyan-500/40 bg-cyan-950/15',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
    summary:
      'Server-authoritative WebSocket multiplayer across 3–5 synthetic nodes with randomized unknown hidden flaws per match.',
    steps: [
      'Host creates a room with Mode = Sandboxed Practice Range, team size (1v1–6v6), countdown (2–30 min), and scenario.',
      'Teammates and opponents enter their Callsign, Blue/Red side, Host OS, and Tool Kit, then join using the KOTH-XXXX Room Code.',
      'Host clicks Start Match to trigger hidden flaw generation and the 2.5s real-time tactical loop.',
    ],
  },
  {
    id: 'real-machines',
    badge: 'LAN / Tailscale / WireGuard',
    title: '3. Online Real-Machine Lab (Actual Authorized Hosts)',
    accent: 'border-amber-500/40 bg-amber-950/15',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    summary:
      'Bind real defending Linux, Windows, or PlatyPi OS lab boxes on private RFC1918 LAN or Tailscale/WireGuard VPN subnets with 5s Host Beacon heartbeats.',
    steps: [
      'Ensure all lab hosts can reach each other over a private RFC1918 subnet (10.x, 172.16–31.x, 192.168.x) or Tailscale/WireGuard (100.64.0.0/10) — public IPs are blocked.',
      'Defending Blue Team machines click Enroll Your Real Defending Machine, enter Hostname, Private LAN/VPN IP, Role, Exposed Ports, and check authorization consent.',
      'Run the generated Linux (.sh) or Windows (.ps1) Host Beacon on each defending box so /api/multiplayer/rooms/:code/host-heartbeat tracks live king.txt ownership every 5s.',
    ],
  },
];

const SETUP_CHECKLIST: WalkthroughStep[] = [
  {
    step: '01',
    title: 'Verify Your Server & WebSocket Origin',
    detail:
      'All human players in the same 1v1–6v6 match must point to the same PlatyPi OS backend (e.g. Raspberry Pi 5 at http://10.42.0.1:3000, Windows PC LAN URL, or hosted WebSocket URL). Open Header -> Online & Cloud Sync or Pi 5 / Win PC if linking remotely.',
    highlight: 'Required for cross-device /ws/cyber-range synchronization',
  },
  {
    step: '02',
    title: 'Configure Operator & Machine Loadout',
    detail:
      'Inside Akademia -> Versus Arena, set your Callsign, Side (Blue Team Defend or Red Team Attack), Host OS (Kali, Parrot OS, Arch/BlackArch, Windows SecOps, or PlatyPiOS), Security Tool Kit, and Private Lab/VPN IP.',
    highlight: 'Auto-Populate Local Private IP detects your host LAN/VPN IP via /api/multiplayer/host-hints',
  },
  {
    step: '03',
    title: 'Create or Join the Room (1v1 to 6v6)',
    detail:
      'Choose Team Size (1v1 through 6v6 Full Platoon), Match Countdown (2, 5, 10, 15, or 30 min), Scenario & Subnet Hint, then click Create 1v1–6v6 Room. Share the KOTH-XXXX code; players join via Directory or Join Code.',
    highlight: 'Max capacity: 12 operators (6 Blue + 6 Red)',
  },
  {
    step: '04',
    title: 'Enroll Defending Hosts & Start Host Beacon (Real-Machine Mode)',
    detail:
      'On each defending machine, open Enroll Your Real Defending Machine, supply Private IP + Role + Ports, confirm lab authorization, then download & run platypi_host_beacon.sh (Linux/Kali/Pi 5) or platypi_host_beacon.ps1 (Windows).',
    highlight: 'Beacon writes ~/.platypi-koth/flag.txt & reports ~/.platypi-koth/king.txt every 5s',
  },
  {
    step: '05',
    title: 'Start Match & Enact Tactical Loops',
    detail:
      'Host launches the live timer. In Sandboxed Range, run Blue/Red actions on a 2.5s cooldown until 00:00. In Real-Machine Lab, Red Team enumerates real services to recover PLATY-KOTH-XXXX-XXXX flags while Blue Team hunts, defends, or Remediates & Reclaims nodes.',
    highlight: 'Victory goes to the team holding the most nodes at 00:00 (tiebreak: control seconds)',
  },
];

const WINDOWS_INSTALL_STEPS = [
  'Open Device & OS -> Pi 5 OS & APK -> Windows USB or Native Windows Desktop App.',
  'Run RUN-PLATYPI-LIVE.bat from the Windows Writable USB Kit (or PlatyPi.exe) to start PlatyPi OS locally with host USB Wi-Fi & WebUSB adapter control (including MT7921AU Panda PAU0F / Alfa AWUS036AXML).',
  'Optional full backend on Windows: run Install-PlatyPi-Windows.ps1 to install dependencies and launch node server.ts on http://localhost:3000 (or connect PlatyPi.exe to your hosted/Pi 5 URL).',
  'For packet capture and SDR/COM hardware on Windows: install Npcap + TShark/Wireshark, Zadig WinUSB (RTL-SDR/HackRF/MT7921AU WebUSB), and USB COM drivers (CP210x/CH340/FTDI) listed in Tools & CLI -> Drivers.',
];

const PI5_INSTALL_STEPS = [
  'Open Device & OS -> Pi 5 OS & APK -> PlatyPi OS Boot & Flash Studio.',
  'Click Download Boot & OS Bundle (PlatyPi-PiOS-Bootfs-Bundle.zip) or build the standalone Pi 5 SSD image — includes custom Linux ARM64 kiosk launcher, systemd service, hotspot/USB-C gadget scripts, and MT7921AU / Kali-Parrot radio rules.',
  'Either flash the base Debian 12/13 ARM64 microSD/NVMe card with PlatyPi-Pi5-Imager.sh (Linux/macOS) or Raspberry Pi Imager (Windows), OR run the One-Shot Installer directly on a booted Pi 5 terminal.',
  'Reboot the Raspberry Pi 5 into fullscreen kiosk mode and connect over Wi-Fi Hotspot PlatyPi-5G (http://10.42.0.1:3000), USB-C Direct Ethernet (http://10.55.0.1:3000), or Ethernet LAN.',
];

const WORKSPACE_OVERVIEW = [
  {
    ws: 'Cockpit',
    tabs: 'Overview · Hardware Gear · Scripts',
    summary: '8 Aussie Gotchi companions, 6 Evolution Stages, Bonding Rituals, Squad Ops, Hardware Gear, and Hybrid AI Script Alchemist.',
  },
  {
    ws: 'Recon & RF',
    tabs: 'Radar Skymap · Captures · Audio & BLE · API Keys',
    summary: 'Real-only Wi-Fi/BLE/SDR/ADS-B radar, Unified Wi-Fi Monitor (Packets, Handshakes & Deauth Detector + 2.4/5/6 GHz Hopper), /captures Wireshark auto-export checkboxes, and Ubertooth/BLE lab.',
  },
  {
    ws: 'Tools & CLI',
    tabs: 'GitHub Tools · Kali CLI · Drivers · Bug Bounty',
    summary: 'Full Kali & Parrot wrapped tool hub (Ctrl+K), Kali CLI Plain-English AI Defensive Script Builder, MT7921AU Linux/Windows driver readiness, and Tassie Bug Bounty CVSS triage.',
  },
  {
    ws: 'Defense & Net',
    tabs: 'Defense Lab · OpenWrt AP · Tor',
    summary: 'DNS/RDAP/hardening audit, OpenWrt CassoGotchi field AP builder, and Tor/AnonSurf privacy checks.',
  },
  {
    ws: 'Akademia',
    tabs: 'Training Hub · Versus Arena · Tutorials',
    summary: 'OSINT & certification drills, Monthly CTF, Two-Player Wireless Training Sandbox, 1v1–6v6 PvP Cyber Range, and interactive tutorials.',
  },
  {
    ws: 'Device & OS',
    tabs: 'Pi 5 OS & APK · Control Center · User Guide',
    summary: 'Windows Desktop Kit, Pi 5 microSD/NVMe & One-Shot installers, Android APK builder, host telemetry, Safe Mode, and full reference manual.',
  },
];

export const TutorialsLab: React.FC<TutorialsLabProps> = ({ onNavigateTab, onOpenTokenStore }) => {
  const [topic, setTopic] = useState<TutorialTopic>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [beaconTab, setBeaconTab] = useState<'linux' | 'windows'>('linux');

  const showPvp6v6 = topic === 'all' || topic === 'pvp-6v6';
  const showTwoPlayer = topic === 'all' || topic === 'two-player';
  const showOsSetup = topic === 'all' || topic === 'os-setup';
  const showTokensBilling = topic === 'all' || topic === 'tokens-billing';

  const copyCommand = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const linuxBeaconSnippet = useMemo(
    () =>
      `mkdir -p ~/.platypi-koth && chmod +x platypi_host_beacon.sh\n./platypi_host_beacon.sh\n# Writes ~/.platypi-koth/flag.txt & polls ~/.platypi-koth/king.txt every 5s\n# Red Team claims node in real life by setting king.txt to "<RedCallsign>"`,
    []
  );

  const windowsBeaconSnippet = useMemo(
    () =>
      `powershell -ExecutionPolicy Bypass -File .\\platypi_host_beacon.ps1\n# Writes $env:USERPROFILE\\.platypi-koth\\flag.txt\n# Polls $env:USERPROFILE\\.platypi-koth\\king.txt to report live Blue/Red node ownership`,
    []
  );

  const oneShotPiSnippet = useMemo(
    () =>
      `# On your booted Raspberry Pi 5 (Debian 12/13 ARM64):\nunzip PlatyPi-PiOS-Bootfs-Bundle.zip -d platypi-os && cd platypi-os\nsudo bash install-platypi-pi5.sh\n# Reboots into kiosk UI -> Wi-Fi "PlatyPi-5G" (10.42.0.1:3000) or USB-C (10.55.0.1:3000)`,
    []
  );

  return (
    <div className="space-y-6" data-testid="tutorials-lab-view">
      {/* Top Hero Header & Quick Actions */}
      <section className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#0F1722] via-[#111824] to-[#0B1219] p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#5EEAD4]">
              <BookOpen className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
              <span>Akademia Field Manual · Interactive Walkthroughs</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-display font-bold text-[#F8FAFC] tracking-tight">
              PlatyPi OS Tutorials: 6v6 &amp; PvP Arenas, Windows &amp; Raspberry Pi 5
            </h1>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              Step-by-step setup and enactment playbooks for hosting 1v1–6v6 Blue vs. Red cyber ranges
              (AI Bots, Sandboxed WebSocket Range, or Real-Machine Host Beacons), running Two-Player
              Wireless Training duels, and installing PlatyPi OS on Windows 11/10 and Raspberry Pi 5.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {onNavigateTab && (
              <>
                <button
                  type="button"
                  data-testid="tutorials-jump-arena"
                  onClick={() => onNavigateTab('arena')}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#E65C2E] hover:bg-[#D14E22] text-white text-xs font-semibold transition-colors"
                >
                  <Swords className="w-4 h-4" aria-hidden="true" />
                  <span>Open Versus Arena</span>
                </button>
                <button
                  type="button"
                  data-testid="tutorials-jump-training"
                  onClick={() => onNavigateTab('akademia')}
                  className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B2A27] border border-[#14B8A6]/60 hover:bg-[#14B8A6]/20 text-[#5EEAD4] text-xs font-semibold transition-colors"
                >
                  <Users className="w-4 h-4" aria-hidden="true" />
                  <span>Open Training Hub</span>
                </button>
                <button
                  type="button"
                  data-testid="tutorials-jump-installers"
                  onClick={() => onNavigateTab('flash-drive')}
                  className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#161E28] border border-[#334155] hover:border-[#5EEAD4]/60 text-[#E2E8F0] text-xs font-semibold transition-colors"
                >
                  <Cpu className="w-4 h-4 text-[#5EEAD4]" aria-hidden="true" />
                  <span>Pi 5 &amp; Windows Kit</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Topic Filter Bar */}
        <div
          role="group"
          aria-label="Filter tutorial sections"
          className="mt-5 pt-4 border-t border-[#1E293B] flex flex-wrap gap-2"
        >
          {(
            [
              { id: 'all', label: 'All Tutorials' },
              { id: 'pvp-6v6', label: '6v6 & PvP Arena' },
              { id: 'two-player', label: '2-Player Sandbox' },
              { id: 'os-setup', label: 'Windows & Pi 5 Setup' },
              { id: 'tokens-billing', label: 'Urban Poacher Tokens & Billing' },
            ] as const
          ).map((item) => {
            const active = topic === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`tutorials-filter-${item.id}`}
                aria-pressed={active}
                onClick={() => setTopic(item.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-[#14B8A6] border-[#14B8A6] text-[#051412]'
                    : 'bg-[#0B0F14] border-[#263342] text-[#CBD5E1] hover:text-white hover:border-[#3A4D63]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 1: 6v6 & PvP Cyber Arena Setup & Enactment */}
      {showPvp6v6 && (
        <section
          aria-labelledby="tutorial-6v6-heading"
          data-testid="tutorial-section-6v6"
          className="space-y-5"
        >
          <div className="rounded-2xl border border-[#1E293B] bg-[#0E141B] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#1E293B] pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-[#F97316]">
                  <Swords className="w-4 h-4" aria-hidden="true" />
                  <span>TUTORIAL 01 · AKADEMIA → VERSUS ARENA</span>
                </div>
                <h2 id="tutorial-6v6-heading" className="text-lg sm:text-xl font-display font-bold text-[#F8FAFC]">
                  Setting Up &amp; Enacting the 1v1–6v6 PlatyPi PvP Cyber Arena
                </h2>
              </div>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('arena')}
                  className="min-h-[44px] self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E65C2E]/60 bg-[#26140D] text-[#FDBA74] hover:bg-[#E65C2E]/20 text-xs font-semibold transition-colors"
                >
                  <span>Launch Versus Arena</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* 3 Play Modes */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                Part A — Choose Your Arena Mode
              </h3>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {ARENA_PLAY_MODES.map((mode) => (
                  <article
                    key={mode.id}
                    className={`rounded-xl border p-4 space-y-3 ${mode.accent}`}
                  >
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-mono font-semibold ${mode.badgeClass}`}
                    >
                      {mode.badge}
                    </span>
                    <h4 className="text-sm font-bold text-[#F8FAFC]">{mode.title}</h4>
                    <p className="text-xs text-[#CBD5E1] leading-relaxed">{mode.summary}</p>
                    <ol className="space-y-1.5 text-xs text-[#9FB0C3] list-decimal list-inside">
                      {mode.steps.map((st, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {st}
                        </li>
                      ))}
                    </ol>
                  </article>
                ))}
              </div>
            </div>

            {/* Interactive Network Topology Placement Diagram */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#F8FAFC] inline-flex items-center gap-2">
                  <Network className="w-4 h-4 text-[#5EEAD4]" aria-hidden="true" />
                  <span>Interactive Network Topology &amp; Node Placement Map</span>
                </h3>
                <span className="text-[11px] font-mono text-[#9FB0C3]">
                  Switch between 6v6 Sandbox, 6v6 Real-Machine Lab, 1v1 PvP &amp; 2-Player Wireless
                </span>
              </div>
              <ArenaTopologyTutorialDiagram
                initialMode="6v6-sandbox"
                onNavigateTab={onNavigateTab}
              />
            </div>

            {/* 5-Step Setup Flow */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                Part B — Step-by-Step Room &amp; Team Setup (Up to 12 Operators)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
                {SETUP_CHECKLIST.map((item) => (
                  <div
                    key={item.step}
                    className="rounded-xl border border-[#223040] bg-[#0B0F14] p-3.5 flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1.5">
                      <span className="inline-block font-mono text-[11px] font-bold text-[#5EEAD4]">
                        STEP {item.step}
                      </span>
                      <h4 className="text-xs font-bold text-[#F8FAFC] leading-snug">{item.title}</h4>
                      <p className="text-xs text-[#9FB0C3] leading-relaxed">{item.detail}</p>
                    </div>
                    {item.highlight && (
                      <p className="text-[11px] font-mono text-[#5EEAD4] bg-[#0B1E1D] border border-[#14B8A6]/30 rounded-lg px-2 py-1.5">
                        {item.highlight}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Tool Kit Loadouts & Bonuses */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#F8FAFC] inline-flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-[#5EEAD4]" aria-hidden="true" />
                  <span>Part C — Operator OS Platforms &amp; Tool Kit Bonuses</span>
                </h3>
                <span className="text-[11px] font-mono text-[#9FB0C3]">
                  Supported OS: {OS_PLATFORM_CATALOG.map((o) => o.shortLabel).join(' · ')}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {SECURITY_TOOL_CATALOG.map((tool) => (
                  <div
                    key={tool.id}
                    className="rounded-xl border border-[#223040] bg-[#0B0F14] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#F8FAFC]">{tool.name}</span>
                      <span
                        className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${
                          tool.teamAffinity === 'blue'
                            ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                            : tool.teamAffinity === 'red'
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                              : 'bg-teal-500/15 text-teal-300 border-teal-500/35'
                        }`}
                      >
                        {tool.teamAffinity === 'both' ? 'Blue/Red' : tool.teamAffinity}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono font-semibold text-[#5EEAD4]">
                      {tool.bonusLabel}
                    </p>
                    <p className="text-xs text-[#9FB0C3] leading-relaxed">{tool.tagline}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Sandboxed Tactical Loop vs Real-Machine Lab Enactment */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-sky-500/35 bg-[#09131F] p-4 space-y-3">
                <div className="flex items-center gap-2 text-sky-300 text-xs font-mono font-semibold">
                  <Shield className="w-4 h-4" aria-hidden="true" />
                  <span>BLUE TEAM vs RED TEAM TACTICAL ACTIONS (2.5s COOLDOWN)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-sky-500/30 bg-[#0B1929] p-3 space-y-1.5">
                    <div className="font-bold text-sky-300">Blue Team (Defend &amp; Patch)</div>
                    <ul className="space-y-1 text-[#CBD5E1] list-disc list-inside">
                      <li>
                        <strong>Audit &amp; Hunt:</strong> Uncover hidden flaws &amp; detect Red intrusion traces.
                      </li>
                      <li>
                        <strong>Deploy IDS:</strong> Upgrade node monitoring to Tier 1 then Tier 2.
                      </li>
                      <li>
                        <strong>Patch Flaw:</strong> Permanently close discovered vulnerabilities (+node hardening).
                      </li>
                      <li>
                        <strong>IR Reclaim:</strong> Recapture a Red-compromised node after remediation.
                      </li>
                    </ul>
                  </div>
                  <div className="rounded-lg border border-rose-500/30 bg-[#1C0D14] p-3 space-y-1.5">
                    <div className="font-bold text-rose-300">Red Team (Recon &amp; Capture)</div>
                    <ul className="space-y-1 text-[#CBD5E1] list-disc list-inside">
                      <li>
                        <strong>Recon Scan:</strong> Fingerprint services &amp; discover node flaws (can trip Tier 1–2 IDS).
                      </li>
                      <li>
                        <strong>Analyze Flaw:</strong> Advance exploit progress toward 100% readiness.
                      </li>
                      <li>
                        <strong>Capture Node:</strong> Flip unpatched nodes to Red once analysis reaches 100%.
                      </li>
                      <li>
                        <strong>Fortify Hold:</strong> Harden captured footholds against Blue IR Reclaim.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* Real-Machine Host Beacon Runner */}
              <div className="rounded-xl border border-amber-500/35 bg-[#12100B] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-amber-300 text-xs font-mono font-semibold">
                    <Flag className="w-4 h-4" aria-hidden="true" />
                    <span>REAL-MACHINE LAB: HOST BEACON &amp; FLAG CAPTURE</span>
                  </div>
                  <div className="inline-flex rounded-lg border border-[#334155] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setBeaconTab('linux')}
                      className={`px-2.5 py-1 text-[11px] font-mono font-semibold ${
                        beaconTab === 'linux'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-[#0B0F14] text-[#CBD5E1]'
                      }`}
                    >
                      Linux (.sh)
                    </button>
                    <button
                      type="button"
                      onClick={() => setBeaconTab('windows')}
                      className={`px-2.5 py-1 text-[11px] font-mono font-semibold ${
                        beaconTab === 'windows'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-[#0B0F14] text-[#CBD5E1]'
                      }`}
                    >
                      Windows (.ps1)
                    </button>
                  </div>
                </div>

                <p className="text-xs text-[#CBD5E1] leading-relaxed">
                  In <strong>Real-Machine Lab</strong> mode, the room generates per-node flags shaped like{' '}
                  <code className="px-1.5 py-0.5 rounded bg-[#0B0F14] text-[#5EEAD4] font-mono">
                    PLATY-KOTH-XXXX-XXXX
                  </code>
                  . Red operators enumerate the enrolled private IPs with real tools (Nmap, Burp, SSH,
                  Metasploit), read the sandbox flag, and submit it inside the Arena — or Blue hosts
                  click <strong>Remediate &amp; Reclaim</strong> after patching.
                </p>

                <div className="relative rounded-lg border border-[#2C3440] bg-[#090D12] p-3">
                  <pre className="text-[11px] font-mono text-[#E2E8F0] whitespace-pre-wrap break-all pr-16">
                    {beaconTab === 'linux' ? linuxBeaconSnippet : windowsBeaconSnippet}
                  </pre>
                  <button
                    type="button"
                    onClick={() =>
                      void copyCommand(
                        'beacon',
                        beaconTab === 'linux' ? linuxBeaconSnippet : windowsBeaconSnippet
                      )
                    }
                    aria-label="Copy Host Beacon command"
                    className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded bg-[#161E28] border border-[#334155] text-[11px] text-[#5EEAD4] hover:text-white"
                  >
                    {copiedKey === 'beacon' ? (
                      <>
                        <Check className="w-3 h-3" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="w-3 h-3" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* 6 Scenarios & Victory Rules */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 pt-1">
              <div className="xl:col-span-2 rounded-xl border border-[#223040] bg-[#0B0F14] p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#5EEAD4]">
                  <Network className="w-4 h-4" aria-hidden="true" />
                  <span>6 MISSION SCENARIOS &amp; SUBNETS</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {RANGE_SCENARIOS.map((sc) => (
                    <div
                      key={sc.id}
                      className="rounded-lg border border-[#1E293B] bg-[#11161D] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#F8FAFC]">{sc.name}</span>
                        <span className="text-[10px] font-mono text-amber-300">{sc.difficulty}</span>
                      </div>
                      <div className="text-[11px] font-mono text-[#5EEAD4]">
                        {sc.defaultSubnet} · {sc.nodes.length} nodes
                      </div>
                      <p className="text-[11px] text-[#9FB0C3] leading-snug">{sc.subtitle}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-500/35 bg-[#081713] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold text-emerald-300">
                  <Trophy className="w-4 h-4" aria-hidden="true" />
                  <span>WIN CONDITIONS &amp; REPLAY</span>
                </div>
                <ul className="space-y-2 text-xs text-[#CBD5E1] leading-relaxed">
                  <li>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 inline mr-1.5" aria-hidden="true" />
                    <strong>Majority Ownership at 00:00:</strong> The team controlling more nodes when
                    the match timer expires wins.
                  </li>
                  <li>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 inline mr-1.5" aria-hidden="true" />
                    <strong>Control-Time Tiebreaker:</strong> Equal node counts resolve by highest
                    cumulative <code className="text-[#5EEAD4]">blueControlSeconds</code> vs.{' '}
                    <code className="text-rose-300">redControlSeconds</code>.
                  </li>
                  <li>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 inline mr-1.5" aria-hidden="true" />
                    <strong>After-Action Replay:</strong> Step through every node ownership flip,
                    IDS trigger, and flag capture on the live SVG topology map after the buzzer.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 2: Two-User Wireless Training Arena */}
      {showTwoPlayer && (
        <section
          aria-labelledby="tutorial-2p-heading"
          data-testid="tutorial-section-2p"
          className="rounded-2xl border border-[#1E293B] bg-[#0E141B] p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#1E293B] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-[#5EEAD4]">
                <Users className="w-4 h-4" aria-hidden="true" />
                <span>TUTORIAL 02 · AKADEMIA → TRAINING HUB → 2-PLAYER SANDBOX</span>
              </div>
              <h2 id="tutorial-2p-heading" className="text-lg sm:text-xl font-display font-bold text-[#F8FAFC]">
                Two-User Defensive Wireless Training Arena (Co-op or 1v1 Duel)
              </h2>
            </div>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('akademia')}
                className="min-h-[44px] self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#14B8A6]/60 bg-[#0B2A27] text-[#5EEAD4] hover:bg-[#14B8A6]/20 text-xs font-semibold transition-colors"
              >
                <span>Open Training Hub</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <div className="rounded-xl border border-[#223040] bg-[#0B0F14] p-4 space-y-2">
              <div className="text-xs font-mono font-bold text-[#5EEAD4]">1. PICK FORMAT</div>
              <h3 className="text-sm font-bold text-[#F8FAFC]">Co-op or Competitive Duel</h3>
              <p className="text-xs text-[#9FB0C3] leading-relaxed">
                Choose <strong>Human Partner</strong> or <strong>AI Opponent / Bot</strong> (Rookie,
                Analyst, or Apex), then select <strong>Cooperative Blue-Team</strong> (shared defense)
                or <strong>Competitive Analyst Duel</strong> (head-to-head accuracy &amp; speed).
              </p>
            </div>
            <div className="rounded-xl border border-[#223040] bg-[#0B0F14] p-4 space-y-2">
              <div className="text-xs font-mono font-bold text-[#5EEAD4]">2. MUTUAL OPT-IN</div>
              <h3 className="text-sm font-bold text-[#F8FAFC]">Consent Gate Lock</h3>
              <p className="text-xs text-[#9FB0C3] leading-relaxed">
                Assign Callsign &amp; Gotchi Companion for both Operator A and Operator B. Check both
                synthetic-sandbox consent boxes and confirm Opt-In — <strong>Start Training Session</strong>{' '}
                stays locked until both sides opt in.
              </p>
            </div>
            <div className="rounded-xl border border-[#223040] bg-[#0B0F14] p-4 space-y-2">
              <div className="text-xs font-mono font-bold text-[#5EEAD4]">3. RESOLVE 5 DRILLS</div>
              <h3 className="text-sm font-bold text-[#F8FAFC]">Synthetic Wireless Rounds</h3>
              <p className="text-xs text-[#9FB0C3] leading-relaxed">
                Work through all 5 defensive wireless scenarios (rogue AP detection, PMKID hygiene,
                BLE GATT auditing, deauth mitigation). Completing all 5 awards <strong>+32 XP</strong> to
                your active Gotchi.
              </p>
            </div>
            <div className="rounded-xl border border-rose-500/35 bg-[#190D12] p-4 space-y-2">
              <div className="text-xs font-mono font-bold text-rose-300">4. SAFETY &amp; AUDIT LOG</div>
              <h3 className="text-sm font-bold text-[#F8FAFC]">Emergency Stop &amp; Export</h3>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                Either operator can hit{' '}
                <strong className="text-rose-300">
                  <ShieldAlert className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                  STOP SESSION IMMEDIATELY
                </strong>{' '}
                at any second to lock rounds and preserve the transcript, then download{' '}
                <code className="font-mono text-[#5EEAD4]">platypi_training_log_&lt;CODE&gt;.json</code>.
              </p>
            </div>
          </div>
          {!showPvp6v6 && (
            <ArenaTopologyTutorialDiagram
              initialMode="two-player-sandbox"
              onNavigateTab={onNavigateTab}
            />
          )}
        </section>
      )}

      {/* SECTION 3: PlatyPi OS Overview, Windows 11/10 & Raspberry Pi 5 Setup */}
      {showOsSetup && (
        <section
          aria-labelledby="tutorial-os-heading"
          data-testid="tutorial-section-os"
          className="space-y-5"
        >
          {/* Platform Overview */}
          <div className="rounded-2xl border border-[#1E293B] bg-[#0E141B] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#1E293B] pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-[#5EEAD4]">
                  <Radio className="w-4 h-4" aria-hidden="true" />
                  <span>TUTORIAL 03 · PLATYPI OS ARCHITECTURE &amp; INSTALLATION</span>
                </div>
                <h2 id="tutorial-os-heading" className="text-lg sm:text-xl font-display font-bold text-[#F8FAFC]">
                  What PlatyPi OS Is &amp; How All 6 Workspaces Fit Together
                </h2>
              </div>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('guide')}
                  className="min-h-[44px] self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#334155] bg-[#161E28] text-[#E2E8F0] hover:border-[#5EEAD4]/60 text-xs font-semibold transition-colors"
                >
                  <span>Full Button Reference</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              PlatyPi OS is a hybrid security workbench, companion platform, and Raspberry Pi 5 OS that
              runs standalone offline on field hardware or online across Windows, Linux, and Android. It
              pairs <strong>8 Outback Gotchi Companions</strong> (6 Evolution Stages) with real RF/BLE/SDR
              telemetry, Kali &amp; Parrot wrapped tools, Hybrid AI scripting (local{' '}
              <code className="font-mono text-[#5EEAD4]">llama.cpp :8080</code> + cloud Gemini), and
              accountless <strong>Operator Sync Codes</strong> (<code className="font-mono text-[#5EEAD4]">PLATYPI-XXXX-...</code>).
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {WORKSPACE_OVERVIEW.map((item) => (
                <div
                  key={item.ws}
                  className="rounded-xl border border-[#223040] bg-[#0B0F14] p-3.5 space-y-1.5"
                >
                  <div className="text-xs font-bold text-[#F8FAFC]">{item.ws}</div>
                  <div className="text-[11px] font-mono text-[#5EEAD4]">{item.tabs}</div>
                  <p className="text-xs text-[#9FB0C3] leading-relaxed">{item.summary}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Side-by-Side Windows 11/10 & Raspberry Pi 5 Install Guides */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Windows 11/10 */}
            <article className="rounded-2xl border border-sky-500/35 bg-[#0C1420] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sky-300 text-xs font-mono font-semibold">
                  <Laptop className="w-4 h-4" aria-hidden="true" />
                  <span>WINDOWS 11 / 10 INSTALLATION</span>
                </div>
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('flash-drive')}
                    className="px-3 py-1.5 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-200 hover:bg-sky-500/25 text-xs font-semibold"
                  >
                    Open Windows Kit
                  </button>
                )}
              </div>
              <h3 className="text-base font-bold text-[#F8FAFC]">
                Native Windows Desktop App &amp; Local Backend
              </h3>
              <ol className="space-y-2.5 text-xs text-[#CBD5E1] list-decimal list-inside leading-relaxed">
                {WINDOWS_INSTALL_STEPS.map((st, idx) => (
                  <li key={idx}>{st}</li>
                ))}
              </ol>
              <div className="rounded-xl border border-[#233245] bg-[#080D14] p-3 text-xs text-[#9FB0C3] space-y-1">
                <div className="font-mono text-[11px] font-semibold text-sky-300">
                  PHONE ↔ WINDOWS OR PI 5 LINKING
                </div>
                <p>
                  Click <strong>Pi 5 / Win PC</strong> in the header, choose <strong>Windows PC Host</strong>,
                  enter your LAN IP + port <code className="font-mono text-[#5EEAD4]">3000</code>, and mirror
                  or push snapshots between desktop and Android seamlessly.
                </p>
              </div>
            </article>

            {/* Raspberry Pi 5 */}
            <article className="rounded-2xl border border-[#14B8A6]/40 bg-[#0A1717] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#5EEAD4] text-xs font-mono font-semibold">
                  <Cpu className="w-4 h-4" aria-hidden="true" />
                  <span>RASPBERRY PI 5 INSTALLATION (ARM64)</span>
                </div>
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('flash-drive')}
                    className="px-3 py-1.5 rounded-lg bg-[#0B2A27] border border-[#14B8A6]/50 text-[#5EEAD4] hover:bg-[#14B8A6]/20 text-xs font-semibold"
                  >
                    Open Pi 5 Studio
                  </button>
                )}
              </div>
              <h3 className="text-base font-bold text-[#F8FAFC]">
                microSD / NVMe Flash or One-Shot Pi 5 Install
              </h3>
              <ol className="space-y-2.5 text-xs text-[#CBD5E1] list-decimal list-inside leading-relaxed">
                {PI5_INSTALL_STEPS.map((st, idx) => (
                  <li key={idx}>{st}</li>
                ))}
              </ol>

              <div className="relative rounded-xl border border-[#1E3A37] bg-[#070E0E] p-3">
                <pre className="text-[11px] font-mono text-[#CCFBF1] whitespace-pre-wrap break-all pr-16">
                  {oneShotPiSnippet}
                </pre>
                <button
                  type="button"
                  onClick={() => void copyCommand('pi5', oneShotPiSnippet)}
                  aria-label="Copy Pi 5 install commands"
                  className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded bg-[#102624] border border-[#14B8A6]/45 text-[11px] text-[#5EEAD4] hover:text-white"
                >
                  {copiedKey === 'pi5' ? (
                    <>
                      <Check className="w-3 h-3" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <ClipboardCopy className="w-3 h-3" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </article>
          </div>

          {/* Field Add-Ons: Unified Wi-Fi Monitor, /captures Auto-Export & Kali NL Defensive Scripts */}
          <div className="rounded-2xl border border-[#24303D] bg-[#0B0F14] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-display font-bold text-[#F8FAFC]">
                Field Add-Ons: Unified Wi-Fi Monitor, /captures Auto-Export &amp; Plain-English Audit Scripts
              </h3>
              <span className="text-[11px] font-mono text-[#5EEAD4]">
                MT7921AU 6E · 2.4 / 5 / 6 GHz PSC · Defensive Policy Locked
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[#CBD5E1] leading-relaxed">
              <div className="rounded-xl border border-[#223040] bg-[#11161D] p-3.5 space-y-1.5">
                <div className="font-mono text-[11px] text-[#5EEAD4]">1. Unified Wi-Fi Monitor</div>
                <p className="text-[#9FB0C3]">
                  Launch from the top bar (<strong className="text-white">Wi-Fi Monitor</strong>) to inspect live{' '}
                  <strong className="text-white">Packets</strong>, track EAPOL M1–M4 <strong className="text-white">Handshakes</strong>, and monitor real-time{' '}
                  <strong className="text-white">Deauth Detector</strong> alerts with automated <code className="font-mono">.pcap</code> snippet capture and multi-band Channel Hopping.
                </p>
              </div>
              <div className="rounded-xl border border-[#223040] bg-[#11161D] p-3.5 space-y-1.5">
                <div className="font-mono text-[11px] text-[#5EEAD4]">2. /captures Wireshark Checkboxes</div>
                <p className="text-[#9FB0C3]">
                  Handshakes &amp; live captures automatically stage into <code className="font-mono">/captures</code>. Check{' '}
                  <strong className="text-white">Wireshark Binary (.pcap)</strong>, <strong className="text-white">Filter (.txt)</strong>, <strong className="text-white">JSON</strong>, <strong className="text-white">CSV</strong>, <strong className="text-white">Markdown</strong>, or{' '}
                  <strong className="text-white">Auto-export</strong> (Hashcat &amp; John exports disabled).
                </p>
              </div>
              <div className="rounded-xl border border-[#223040] bg-[#11161D] p-3.5 space-y-1.5">
                <div className="font-mono text-[11px] text-[#5EEAD4]">3. Kali NL Defensive Script Builder</div>
                <p className="text-[#9FB0C3]">
                  In <strong className="text-white">Tools &amp; CLI &rarr; Kali CLI</strong>, describe a defensive audit task in plain English to generate and run read-only Bash, Python 3, or Node scripts inside <code className="font-mono">~/</code> while blocking offensive prompts.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 4: Urban Poacher Token System, AI Big Brain Billing, Storefront & Legal Compliance */}
      {showTokensBilling && (
        <section
          aria-labelledby="tutorial-tokens-heading"
          data-testid="tutorial-section-tokens-billing"
          className="rounded-2xl border border-amber-500/35 bg-[#0E141B] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#1E293B] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
                <Coins className="w-4 h-4" aria-hidden="true" />
                <span>TUTORIAL 04 · URBAN POACHER TOKENS, AI BIG BRAIN BILLING &amp; STOREFRONT</span>
              </div>
              <h2
                id="tutorial-tokens-heading"
                className="text-lg sm:text-xl font-display font-bold text-[#F8FAFC]"
              >
                Urban Poacher Token Economy, Zero-Overdraft Billing, Pre-Flashed Hardware &amp; Legal Guide
              </h2>
            </div>
            {onOpenTokenStore && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenTokenStore('bills')}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-500/50 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-500/20 text-xs font-semibold"
                >
                  <Brain className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Open Big Brain Bills</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenTokenStore('hardware')}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-500/50 bg-amber-950/35 text-amber-200 hover:bg-amber-500/20 text-xs font-semibold"
                >
                  <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Open Hardware Store ($20+)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenTokenStore('cashout')}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-500/50 bg-sky-950/35 text-sky-200 hover:bg-sky-500/20 text-xs font-semibold"
                >
                  <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cash Out &amp; Legal</span>
                </button>
              </div>
            )}
          </div>

          {/* 4-Step Token & Billing Guide */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 text-xs">
            <div className="rounded-xl border border-emerald-500/35 bg-[#0A1715] p-4 space-y-1.5">
              <div className="font-mono text-[11px] font-bold text-emerald-300">
                1. LIVE AI BIG BRAIN PARITY &amp; FREE TIER
              </div>
              <h3 className="text-sm font-bold text-white">1 UPC = 1 AI Big Brain Token</h3>
              <p className="text-[#CBD5E1] leading-relaxed">
                Every Urban Poacher Token tracks the live USD value of an AI Big Brain Token
                (default <strong>$0.0100 USD</strong>, 100 UPC = $1.00). Your{' '}
                <strong>Free Monthly Tokens</strong> strictly equal your monthly free AI Big Brain
                usage allowed (1:1, compute-only, $0 cash surrender value).
              </p>
            </div>

            <div className="rounded-xl border border-amber-500/35 bg-[#16130A] p-4 space-y-1.5">
              <div className="font-mono text-[11px] font-bold text-amber-300">
                2. SEAMLESS ZERO-OVERDRAFT BILLING
              </div>
              <h3 className="text-sm font-bold text-white">Auto-Pay That Never Runs Negative</h3>
              <p className="text-[#CBD5E1] leading-relaxed">
                Big Brain token bills automatically settle 1:1 from Free Monthly allowance first,
                then purchased UPC. If a task exceeds your balance, it{' '}
                <strong>pauses cleanly (HTTP 402)</strong> with zero overdraft, displays the exact
                shortfall and approximate tokens needed to finish, and gives a 1-click Top-Up
                button.
              </p>
            </div>

            <div className="rounded-xl border border-rose-500/35 bg-[#170D12] p-4 space-y-1.5">
              <div className="font-mono text-[11px] font-bold text-rose-300">
                3. PRE-FLASHED HARDWARE ($20+ S&amp;H)
              </div>
              <h3 className="text-sm font-bold text-white">Plug &amp; Play OS Drives &amp; T114</h3>
              <p className="text-[#CBD5E1] leading-relaxed">
                Order separate pre-flashed <strong>ZERO=TRACE</strong> USB/SSD drives for Windows,
                Kali, and Parrot ($20 + S&amp;H), the <strong>FULL OPERATING SYSTEM</strong> Pi 5
                standalone media ($20 + S&amp;H), or a <strong>Heltec T114 v2</strong> pre-flashed
                with <strong>Naughty Platypus</strong> ($59 + S&amp;H).
              </p>
            </div>

            <div className="rounded-xl border border-sky-500/35 bg-[#0A131F] p-4 space-y-1.5">
              <div className="font-mono text-[11px] font-bold text-sky-300">
                4. HOLDER USD CASH-OUT (0% FEE)
              </div>
              <h3 className="text-sm font-bold text-white">Redeem Anytime at Live Parity</h3>
              <p className="text-[#CBD5E1] leading-relaxed">
                Holders and receivers can cash out purchased or received UPC for their live USD
                value via ACH Direct Deposit, PayPal/Venmo, Instant Debit Push, or Certified Check
                ($500 FinCEN single-tx cap; $600/yr IRS 1099 notice; zero raw card storage).
              </p>
            </div>
          </div>

          {/* 5-SKU Hardware Quick Table */}
          <div className="rounded-xl border border-[#223040] bg-[#0B0F14] p-4 space-y-2.5">
            <div className="text-xs font-mono font-bold text-amber-300">
              PRE-FLASHED HARDWARE STOREFRONT CATALOG (5 SEPARATE LISTINGS)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              {HARDWARE_STORE_CATALOG.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#1E293B] bg-[#11161D] p-3 space-y-1"
                >
                  <div className="font-mono text-[10px] font-bold text-emerald-300">
                    {item.badgeText}
                  </div>
                  <div className="font-bold text-white leading-snug">{item.title}</div>
                  <div className="font-mono text-[11px] text-amber-300 font-bold">
                    {formatUsdFromCents(item.basePriceCents)} + S&amp;H
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 6 Legal Pillars Summary */}
          <div className="rounded-xl border border-sky-500/30 bg-[#08101A] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-sky-300">
              <Scale className="w-4 h-4" aria-hidden="true" />
              <span>6-PILLAR LEGAL &amp; REGULATORY COMPLIANCE SUMMARY</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {URBAN_POACHER_LEGAL_PILLARS.map((pillar) => (
                <div
                  key={pillar.id}
                  className="rounded-lg border border-[#1E293B] bg-[#0D1622] p-3 space-y-1"
                >
                  <div className="font-mono text-[10px] font-bold text-amber-300">
                    {pillar.code}
                  </div>
                  <div className="font-bold text-white">{pillar.title}</div>
                  <p className="text-[11px] text-[#9FB0C3] leading-relaxed">{pillar.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
