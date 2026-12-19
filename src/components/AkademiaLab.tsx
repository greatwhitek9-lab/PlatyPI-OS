/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Cpu,
  Flag,
  GraduationCap,
  Shield,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import { COMPANION_PROFILES, type CompanionId } from '../data/seedData';
import type { TargetOsDistro } from '../utils/osintEngineLogic';
import {
  CYBER_INTELLIGENCE_DRILLS,
  computeOverallCyberIq,
  evaluateBondTier,
  type CyberBondWorkspaceState,
  type CyberDiscipline,
  type CyberIntelligenceDrill,
} from '../utils/cyberBondEngine';
import type { CompanionVitals } from '../utils/tamagotchiEngine';
import type {
  MonthlyCtfChallenge,
  MonthlyCtfWorkspaceState,
} from '../utils/monthlyCtfEngine';
import {
  OSINT_CERTIFICATION_COURSES,
  OSINT_INFO_BLOG_POSTS,
} from '../utils/osintCoursesLogic';
import {
  derivePhysicalAdaptersFromInventory,
  loadHardwareInventory,
  PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT,
  type SavedHardwareInventoryState,
} from '../utils/hardwareInventoryEngine';
import { OsintAcademyPanel, type OsintAcademySection } from './OsintAcademyPanel';
import { MonthlyCtfArenaPanel } from './MonthlyCtfArenaPanel';
import { TrainingArenaPanel } from './TrainingArenaPanel';
import { CyberRangeMultiplayerLab } from './CyberRangeMultiplayerLab';

export type AkademiaSectionId =
  | 'overview'
  | 'osint-certs'
  | 'ctf'
  | 'field-drills'
  | 'sandbox-2p'
  | 'warfare-6v6';

export interface AkademiaLabProps {
  activeCompanion: CompanionId;
  vitals: CompanionVitals;
  cyberBondState: CyberBondWorkspaceState;
  monthlyCtfState: MonthlyCtfWorkspaceState;
  onSubmitCtfFlag: (
    companionId: CompanionId,
    challenge: MonthlyCtfChallenge,
    submittedFlag: string
  ) => {
    ok: boolean;
    alreadySolved?: boolean;
    stageAdvanced?: boolean;
    currentStageIndex: number;
    totalStages: number;
    challengeCompleted?: boolean;
    feedback: string;
    xpAwarded: number;
    epAwarded: number;
    bondAwarded: number;
    iqAwarded: number;
    seasonBonusUnlocked?: boolean;
  };
  onRevealCtfHint: (companionId: CompanionId, challengeId: string, level: 1 | 2) => void;
  onSubmitCyberDrill: (
    companionId: CompanionId,
    drill: CyberIntelligenceDrill,
    selectedOptionId: string
  ) => {
    correct: boolean;
    xpEarned: number;
    iqEarned: number;
    bondEarned: number;
    firstTimeMastery: boolean;
    codexUnlocked: string | null;
  };
  onEarnTrainingXp: (rewardKey: string, amount: number, reason: string) => void;
  onDispatchToStudio: (promptText: string) => void;
  onNavigateTab: (tabId: string, cliCommand?: string) => void;
}

const AKADEMIA_SECTIONS: Array<{
  id: AkademiaSectionId;
  label: string;
  Icon: React.FC<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}> = [
  { id: 'overview', label: 'Overview & Labs', Icon: GraduationCap },
  { id: 'osint-certs', label: 'OSINT, Certs & Quizzes', Icon: BookOpen },
  { id: 'ctf', label: 'Monthly CTF Arena', Icon: Flag },
  { id: 'field-drills', label: 'Field Exercises & Drills', Icon: Swords },
  { id: 'sandbox-2p', label: '2-Player Sandbox', Icon: Users },
  { id: 'warfare-6v6', label: '6v6 Blue vs Red Range', Icon: Shield },
];

interface HardwareFieldExerciseSpec {
  id: string;
  title: string;
  discipline: string;
  requires: 'wifi' | 'ble' | 'sdr' | 'any';
  requirementLabel: string;
  objective: string;
  steps: string[];
  targetTab: string;
  targetLabel: string;
  cliHint?: string;
}

const FIELD_EXERCISES: HardwareFieldExerciseSpec[] = [
  {
    id: 'ex-wifi-pmf',
    title: 'Field Exercise 01: Passive 802.11 Beacon & Deauth Audit',
    discipline: 'Wireless Blue/Red',
    requires: 'wifi',
    requirementLabel: 'External Wi-Fi Adapter (Monitor Mode)',
    objective:
      'Verify management frame protection (802.11w PMF) and detect rogue deauthentication bursts on an authorized lab AP.',
    steps: [
      'Confirm your external adapter (AR9271 / RTL8812AU / MT7612U) is checked off in Hardware Gear.',
      'Enable monitor interface with airmon-ng / iw dev and inspect beacon security capabilities.',
      'Export sanitized capture frames into Captures Vault for Wireshark review.',
    ],
    targetTab: 'radar',
    targetLabel: 'Open Radar Skymap',
    cliHint: 'iw dev && tshark -D',
  },
  {
    id: 'ex-ble-gatt',
    title: 'Field Exercise 02: BLE Peripheral GATT & Rogue Tracker Inspection',
    discipline: 'Bluetooth Low Energy',
    requires: 'ble',
    requirementLabel: 'Bluetooth / BLE Adapter or Ubertooth One',
    objective:
      'Inspect advertising channels (37/38/39), decode manufacturer OUI bytes, and catalog unauthorized BLE trackers.',
    steps: [
      'Register your BLE dongle or Ubertooth One in Hardware Gear.',
      'Scan active HCI peripherals via BLE Audio Lab or Bettercap GitHub playbook.',
      'Cross-check unknown OUI prefixes using OSINT Academy OUI/RDAP lookups.',
    ],
    targetTab: 'ble-audio',
    targetLabel: 'Open BLE Audio Lab',
    cliHint: 'bluetoothctl devices',
  },
  {
    id: 'ex-sdr-ism',
    title: 'Field Exercise 03: Sub-GHz ISM Telemetry & LoRa Mesh Check',
    discipline: 'SDR & RF Spectrum',
    requires: 'sdr',
    requirementLabel: 'RTL-SDR / HackRF / Heltec T114',
    objective:
      'Demodulate 433.92 MHz / 915 MHz ISM sensor telemetry receive-only and validate Meshtastic node encryption.',
    steps: [
      'Check off RTL-SDR, HackRF One, or Heltec T114 in Hardware Gear.',
      'Run rtl_433 receive-only decoding or test Heltec UF2 WebFlasher connectivity.',
      'Correlate spectrum peaks with local GNSS coordinates in Radar Skymap.',
    ],
    targetTab: 'radar',
    targetLabel: 'Open Radar Spectrum',
    cliHint: 'rtl_433 -V',
  },
  {
    id: 'ex-osint-cidrs',
    title: 'Field Exercise 04: Pure-Passive OSINT Footprint & CIDR Segmentation',
    discipline: 'OSINT & Blue Team Defense',
    requires: 'any',
    requirementLabel: 'Software Only (Zero External Radio Required)',
    objective:
      'Perform full-scope DNS/SPF/DMARC, Certificate Transparency, and IPv4 CIDR blast-radius analysis without touching targets.',
    steps: [
      'Open OSINT, Certs & Quizzes -> Study Info Blogs and run the CIDR Subnet Lab.',
      'Complete at least 3 Blue Team Cyber IQ Drills and unlock Codex entries.',
      'Test live defensive queries in the 2-Player Practice Sandbox or 6v6 Warfare Range.',
    ],
    targetTab: 'defense',
    targetLabel: 'Open Defense & OSINT',
  },
];

export const AkademiaLab: React.FC<AkademiaLabProps> = ({
  activeCompanion,
  vitals,
  cyberBondState,
  monthlyCtfState,
  onSubmitCtfFlag,
  onRevealCtfHint,
  onSubmitCyberDrill,
  onEarnTrainingXp,
  onDispatchToStudio,
  onNavigateTab,
}) => {
  const [section, setSection] = useState<AkademiaSectionId>('overview');
  const [osintSection, setOsintSection] = useState<OsintAcademySection>('courses');
  const [selectedDistro, setSelectedDistro] = useState<TargetOsDistro>('kali');
  const [hardwareInventory, setHardwareInventory] = useState<SavedHardwareInventoryState>(() =>
    loadHardwareInventory()
  );

  // Field Drills interactive state
  const [disciplineFilter, setDisciplineFilter] = useState<'all' | CyberDiscipline>('all');
  const [selectedDrillId, setSelectedDrillId] = useState<string>(CYBER_INTELLIGENCE_DRILLS[0].id);
  const [selectedOptionId, setSelectedOptionId] = useState<string>('');
  const [drillFeedback, setDrillFeedback] = useState<string>('');
  const [completedExercises, setCompletedExercises] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const syncHardware = () => setHardwareInventory(loadHardwareInventory());
    window.addEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, syncHardware);
    window.addEventListener('storage', syncHardware);
    return () => {
      window.removeEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, syncHardware);
      window.removeEventListener('storage', syncHardware);
    };
  }, []);

  const profile = useMemo(
    () => COMPANION_PROFILES.find((p) => p.id === activeCompanion) ?? COMPANION_PROFILES[0],
    [activeCompanion]
  );
  const physicalAdapters = useMemo(
    () => derivePhysicalAdaptersFromInventory(hardwareInventory),
    [hardwareInventory]
  );

  const completedDrills = cyberBondState.completedDrillIds[activeCompanion] ?? [];
  const learnedCodex = cyberBondState.learnedCodex[activeCompanion] ?? [];
  const memories = cyberBondState.bondMemories[activeCompanion] ?? [];
  const cyberIq = cyberBondState.cyberIq[activeCompanion] ?? { red: 30, blue: 30, ethical: 30 };
  const bondTier = evaluateBondTier({
    bondScore: vitals.bond,
    memoryCount: memories.length,
    completedDrillCount: completedDrills.length,
  });
  const overallIq = computeOverallCyberIq(cyberIq, bondTier.tier, learnedCodex.length);

  const solvedCtfCount = useMemo(
    () => (monthlyCtfState.solvedByCompanion?.[activeCompanion] ?? []).length,
    [monthlyCtfState.solvedByCompanion, activeCompanion]
  );
  const ctfEvolutionPoints = monthlyCtfState.evolutionPoints?.[activeCompanion] ?? 0;

  const filteredDrills = useMemo(() => {
    if (disciplineFilter === 'all') return CYBER_INTELLIGENCE_DRILLS;
    return CYBER_INTELLIGENCE_DRILLS.filter((d) => d.discipline === disciplineFilter);
  }, [disciplineFilter]);

  const activeDrill = useMemo(
    () => filteredDrills.find((d) => d.id === selectedDrillId) ?? filteredDrills[0] ?? CYBER_INTELLIGENCE_DRILLS[0],
    [filteredDrills, selectedDrillId]
  );

  const handleExerciseToggle = (exerciseId: string, title: string) => {
    setCompletedExercises((prev) => {
      const nextVal = !prev[exerciseId];
      if (nextVal) {
        onEarnTrainingXp(`akademia-ex-${exerciseId}`, 25, `Completed Akademia ${title}`);
      }
      return { ...prev, [exerciseId]: nextVal };
    });
  };

  const handleRunDrillSubmit = () => {
    if (!selectedOptionId || !activeDrill) return;
    const outcome = onSubmitCyberDrill(activeCompanion, activeDrill, selectedOptionId);
    setDrillFeedback(
      outcome.correct
        ? `Correct! +${outcome.xpEarned} XP · +${outcome.iqEarned} Cyber IQ · +${outcome.bondEarned} Bond${
            outcome.codexUnlocked ? ` · Codex Unlocked: ${outcome.codexUnlocked}` : ''
          }`
        : `Not optimal — review the telemetry snippet and ask ${profile.name} for a walkthrough.`
    );
  };

  return (
    <div className="space-y-6" data-testid="akademia-lab">
      {/* Top Akademia Masthead & Navigation */}
      <section className="rounded-xl border border-[#24303D] bg-[#0B1017] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
              Akademia — Unified Cyber Training, OSINT, CTF &amp; Warfare Center
            </h1>
            <p className="text-xs sm:text-sm text-[#9FB0C3] max-w-3xl">
              Master OSINT reconnaissance, certification exam tracks, monthly CTFs, hardware field
              exercises, 2-player practice sandboxes, and full 6v6 Blue Team vs Red Team cyber warfare.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="rounded-lg border border-[#222D3A] bg-[#070B10] px-3.5 py-2 text-right font-mono tabular-nums">
              <div className="text-[10px] text-[#8A9DB2]">Active Scholar · Cyber IQ</div>
              <div className="text-sm font-bold text-[#5EEAD4]">
                {profile.name} · IQ {overallIq}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('tools')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-cyan-500/40 bg-[#101A24] text-cyan-200 hover:bg-[#162433] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              GitHub Tool Discovery
            </button>
          </div>
        </div>

        {/* Clean Single-Line Section Switcher */}
        <div
          role="tablist"
          aria-label="Akademia curriculum sections"
          className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#1A2430]"
        >
          {AKADEMIA_SECTIONS.map(({ id, label, Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`akademia-subtab-${id}`}
                onClick={() => setSection(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#14B8A6] border-[#14B8A6] text-[#041412]'
                    : 'bg-[#11161D] border-[#222D3A] text-[#CBD5E1] hover:text-white hover:border-[#3A4A5E]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 1: OVERVIEW & LEARNING PATH */}
      {section === 'overview' && (
        <div className="space-y-6" data-testid="akademia-overview-section">
          {/* Metric Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-4 space-y-1">
              <div className="text-xs text-[#9FB0C3]">Cert Courses &amp; Briefings</div>
              <div className="font-mono text-xl font-bold text-[#F8FAFC] tabular-nums">
                {OSINT_CERTIFICATION_COURSES.length} Tracks · {OSINT_INFO_BLOG_POSTS.length} Briefs
              </div>
              <button
                type="button"
                onClick={() => {
                  setOsintSection('courses');
                  setSection('osint-certs');
                }}
                className="text-xs font-semibold text-[#5EEAD4] hover:text-white pt-1 inline-block"
              >
                Open OSINT &amp; Certs →
              </button>
            </div>

            <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-4 space-y-1">
              <div className="text-xs text-[#9FB0C3]">Monthly CTF Progress</div>
              <div className="font-mono text-xl font-bold text-[#F8FAFC] tabular-nums">
                {solvedCtfCount} Solved · {ctfEvolutionPoints} EP
              </div>
              <button
                type="button"
                onClick={() => setSection('ctf')}
                className="text-xs font-semibold text-[#5EEAD4] hover:text-white pt-1 inline-block"
              >
                Enter CTF Arena →
              </button>
            </div>

            <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-4 space-y-1">
              <div className="text-xs text-[#9FB0C3]">Cyber IQ Drills &amp; Codex</div>
              <div className="font-mono text-xl font-bold text-[#F8FAFC] tabular-nums">
                {completedDrills.length} / {CYBER_INTELLIGENCE_DRILLS.length} Mastered
              </div>
              <button
                type="button"
                onClick={() => setSection('field-drills')}
                className="text-xs font-semibold text-[#5EEAD4] hover:text-white pt-1 inline-block"
              >
                Run Field Drills →
              </button>
            </div>

            <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-4 space-y-1">
              <div className="text-xs text-[#9FB0C3]">Multiplayer Ranges</div>
              <div className="font-mono text-xl font-bold text-[#F8FAFC]">
                2P Sandbox · 6v6 Range
              </div>
              <div className="flex items-center gap-3 pt-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setSection('sandbox-2p')}
                  className="text-[#5EEAD4] hover:text-white"
                >
                  2P Sandbox →
                </button>
                <button
                  type="button"
                  onClick={() => setSection('warfare-6v6')}
                  className="text-amber-300 hover:text-white"
                >
                  6v6 Warfare →
                </button>
              </div>
            </div>
          </div>

          {/* All 6 Curriculum Tracks */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[#24303D] bg-[#0B1017] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <GraduationCap className="w-4 h-4 text-cyan-400" aria-hidden="true" />
                  OSINT Academy &amp; Certificate Courses
                </div>
                <p className="text-xs text-[#9FB0C3] leading-relaxed">
                  CompTIA Security+, CySA+, eJPT, and Passive OSINT modules with downloadable study
                  guides, distro-aware lab commands, CIDR calculator, and briefings.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOsintSection('courses');
                    setSection('osint-certs');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400"
                >
                  Courses
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOsintSection('exam');
                    setSection('osint-certs');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#2B3748] bg-[#131B26] text-slate-200 text-xs font-semibold hover:bg-[#1B2635]"
                >
                  Cert Quizzes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOsintSection('blogs');
                    setSection('osint-certs');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#2B3748] bg-[#131B26] text-slate-200 text-xs font-semibold hover:bg-[#1B2635]"
                >
                  Info Blogs
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#24303D] bg-[#0B1017] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Flag className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  Monthly Capture The Flag (CTF) Arena
                </div>
                <p className="text-xs text-[#9FB0C3] leading-relaxed">
                  Multi-stage seasonal challenges with Base64, Hex, ROT13, and JWT payload forensic
                  decoders—awards XP, Evolution Points, Bond, and Cyber IQ.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSection('ctf')}
                className="self-start px-3.5 py-1.5 rounded-lg bg-[#14B8A6] text-[#041412] text-xs font-semibold hover:brightness-110"
              >
                Launch CTF Arena
              </button>
            </div>

            <div className="rounded-xl border border-[#24303D] bg-[#0B1017] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Swords className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  Field Exercises &amp; Red/Blue IQ Drills
                </div>
                <p className="text-xs text-[#9FB0C3] leading-relaxed">
                  12 telemetry-driven MITRE/OWASP scenarios plus hardware-matched practical field
                  exercises synced directly to your Hardware Gear inventory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSection('field-drills')}
                className="self-start px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
              >
                Open Field Exercises
              </button>
            </div>

            <div className="rounded-xl border border-[#24303D] bg-[#0B1017] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Users className="w-4 h-4 text-sky-400" aria-hidden="true" />
                  2-Player Sandbox &amp; AI Rival
                </div>
                <p className="text-xs text-[#9FB0C3] leading-relaxed">
                  Mutual opt-in 2-operator wireless training arena supporting human partners or
                  offline AI opponents (Rookie, Analyst, Apex) with JSON audit logs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSection('sandbox-2p')}
                className="self-start min-h-[44px] px-4 py-2 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400"
              >
                Play Sandbox / vs AI
              </button>
            </div>

            <div className="rounded-xl border border-[#24303D] bg-[#0B1017] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Shield className="w-4 h-4 text-rose-400" aria-hidden="true" />
                  Versus Arena vs AI &amp; 6v6 Range
                </div>
                <p className="text-xs text-[#9FB0C3] leading-relaxed">
                  Play 1v1–6v6 offline against AI squads or online in team rooms with an interactive
                  network topology map and scrubbable match timeline replay.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSection('warfare-6v6')}
                className="self-start min-h-[44px] px-4 py-2 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:bg-rose-400"
              >
                Enter Versus Arena
              </button>
            </div>

            <div className="rounded-xl border border-[#24303D] bg-[#0B1017] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Cpu className="w-4 h-4 text-purple-400" aria-hidden="true" />
                  Hardware-Matched Readiness
                </div>
                <p className="text-xs text-[#9FB0C3] leading-relaxed">
                  {physicalAdapters.activeAdapterNames.length > 0
                    ? `Active Gear: ${physicalAdapters.activeAdapterNames.slice(0, 3).join(', ')}${
                        physicalAdapters.activeAdapterNames.length > 3 ? '...' : ''
                      }. Hardware exercises unlocked!`
                    : 'No physical adapters checked off yet. Software OSINT & CTFs are ready, or register adapters in Hardware Gear.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('hardware')}
                className="self-start px-3.5 py-1.5 rounded-lg border border-[#2B3748] bg-[#131B26] text-slate-200 text-xs font-semibold hover:bg-[#1B2635]"
              >
                Configure Hardware Gear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: OSINT ACADEMY, CERTIFICATE COURSES & QUIZZES */}
      {section === 'osint-certs' && (
        <div className="space-y-4" data-testid="akademia-osint-section">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#24303D] bg-[#11161D] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'courses', label: 'Certificate Courses & CIDR Lab' },
                  { id: 'exam', label: 'Certification Quizzes & Exam Sim' },
                  { id: 'blogs', label: 'OSINT Info Blogs & Guides' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setOsintSection(item.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    osintSection === item.id
                      ? 'bg-[#14B8A6] text-[#041412]'
                      : 'bg-[#0B1017] text-[#CBD5E1] border border-[#222D3A] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#9FB0C3]">Target OS Syntax:</span>
              {(['kali', 'parrot', 'ubuntu'] as TargetOsDistro[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDistro(d)}
                  className={`px-2.5 py-1 rounded font-mono text-[11px] uppercase ${
                    selectedDistro === d
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                      : 'text-[#8A9DB2] hover:text-white'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <OsintAcademyPanel
            key={osintSection}
            initialSection={osintSection}
            selectedDistro={selectedDistro}
            onEarnTrainingXp={onEarnTrainingXp}
            onDispatchToStudio={onDispatchToStudio}
          />
        </div>
      )}

      {/* SECTION 3: MONTHLY CTF ARENA */}
      {section === 'ctf' && (
        <div
          data-testid="akademia-ctf-section"
          className="rounded-xl border border-[#24303D] bg-[#11161D] p-5 sm:p-6"
        >
          <MonthlyCtfArenaPanel
            profile={profile}
            activeCompanion={activeCompanion}
            ctfState={monthlyCtfState}
            bondIqBonusPercent={bondTier.iqBonusPercent}
            onSubmitFlag={onSubmitCtfFlag}
            onRevealHint={onRevealCtfHint}
            onAskCompanionHint={(prompt) => onDispatchToStudio(prompt)}
          />
        </div>
      )}

      {/* SECTION 4: FIELD EXERCISES, CYBER DRILLS & CODEX */}
      {section === 'field-drills' && (
        <div className="space-y-6" data-testid="akademia-field-drills-section">
          {/* Guided Hardware & Software Field Exercises */}
          <section className="rounded-xl border border-[#24303D] bg-[#11161D] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
                  Practical Field Exercises (Hardware-Synced)
                </h2>
                <p className="text-xs text-[#9FB0C3]">
                  Exercises adapt to the hardware adapters checked off in your Hardware Gear inventory.
                </p>
              </div>
              <span className="font-mono text-xs text-[#5EEAD4] tabular-nums">
                {Object.values(completedExercises).filter(Boolean).length} / {FIELD_EXERCISES.length}{' '}
                Exercises Checked
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {FIELD_EXERCISES.map((ex) => {
                const isReady =
                  ex.requires === 'any'
                    ? true
                    : ex.requires === 'wifi'
                    ? physicalAdapters.wifiAdapterBound
                    : ex.requires === 'ble'
                    ? physicalAdapters.bleAdapterConnected
                    : physicalAdapters.sdrHackRfConnected || physicalAdapters.loraNodeConnected;
                const done = Boolean(completedExercises[ex.id]);

                return (
                  <div
                    key={ex.id}
                    className={`rounded-xl border p-4 space-y-3 flex flex-col justify-between ${
                      done
                        ? 'border-emerald-500/40 bg-emerald-950/15'
                        : isReady
                        ? 'border-cyan-500/35 bg-[#0B1017]'
                        : 'border-[#24303D] bg-[#0B1017]/80'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-mono text-[#5EEAD4]">{ex.discipline}</div>
                          <h3 className="text-sm font-bold text-white">{ex.title}</h3>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold shrink-0 ${
                            isReady
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-amber-950/60 text-amber-300 border border-amber-500/40'
                          }`}
                        >
                          {isReady ? 'Gear Ready' : 'Needs Hardware'}
                        </span>
                      </div>
                      <p className="text-xs text-[#CBD5E1] leading-relaxed">{ex.objective}</p>
                      <div className="text-[11px] font-mono text-[#8A9DB2]">
                        Required: {ex.requirementLabel}
                      </div>
                      <ol className="list-decimal list-inside space-y-1 text-xs text-[#9FB0C3]">
                        {ex.steps.map((st, idx) => (
                          <li key={idx}>{st}</li>
                        ))}
                      </ol>
                    </div>

                    <div className="pt-2 border-t border-[#1D2836] flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleExerciseToggle(ex.id, ex.title)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          done
                            ? 'bg-emerald-600 text-white'
                            : 'border border-[#2B3748] bg-[#131B26] text-slate-200 hover:bg-[#1B2635]'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {done ? 'Exercise Completed' : 'Mark Exercise Complete (+25 XP)'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          isReady
                            ? onNavigateTab(ex.targetTab, ex.cliHint)
                            : onNavigateTab('hardware')
                        }
                        className="text-xs font-semibold text-cyan-300 hover:text-white"
                      >
                        {isReady ? `${ex.targetLabel} →` : 'Check Off Gear →'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Interactive Cyber IQ Telemetry Drills + Codex */}
          <section className="rounded-xl border border-[#24303D] bg-[#11161D] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
                  Cyber Intelligence Drills &amp; Knowledge Codex ({completedDrills.length} /{' '}
                  {CYBER_INTELLIGENCE_DRILLS.length} Mastered)
                </h2>
                <p className="text-xs text-[#9FB0C3]">
                  Inspect live packet, DNS, firmware, and auth telemetry to train {profile.name} and
                  unlock permanent Cyber Codex entries.
                </p>
              </div>
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg">
                {(
                  [
                    { id: 'all', label: 'All (12)' },
                    { id: 'red-team', label: 'Red Team' },
                    { id: 'blue-team', label: 'Blue Team' },
                    { id: 'ethical-hacker', label: 'Ethical' },
                  ] as const
                ).map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => {
                      setDisciplineFilter(flt.id);
                      setDrillFeedback('');
                      setSelectedOptionId('');
                    }}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                      disciplineFilter === flt.id
                        ? 'bg-[#1D2836] text-[#F8FAFC]'
                        : 'text-[#8A9DB2] hover:text-white'
                    }`}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-5 space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                {filteredDrills.map((drill) => {
                  const mastered = completedDrills.includes(drill.id);
                  const active = drill.id === activeDrill.id;
                  return (
                    <button
                      key={drill.id}
                      type="button"
                      onClick={() => {
                        setSelectedDrillId(drill.id);
                        setSelectedOptionId('');
                        setDrillFeedback('');
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors space-y-1 ${
                        active
                          ? 'bg-[#17212E] border-[#5EEAD4]/60 text-[#F8FAFC]'
                          : 'bg-[#0B0F14] border-[#222D3A] text-[#CBD5E1] hover:border-[#334155]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span className="text-[#5EEAD4]">{drill.mitreOrOwaspRef}</span>
                        {mastered && (
                          <span className="inline-flex items-center gap-1 text-[#22C55E]">
                            <Check className="w-3 h-3" aria-hidden="true" />
                            Mastered
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold">{drill.title}</div>
                    </button>
                  );
                })}
              </div>

              <div className="md:col-span-7 bg-[#0B0F14] border border-[#222D3A] rounded-lg p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-[#5EEAD4]">
                    {activeDrill.mitreOrOwaspRef} · {activeDrill.difficulty}
                  </span>
                  <span className="text-[#FDBA74] tabular-nums">
                    +{activeDrill.baseIq} IQ · +{activeDrill.baseBond} Bond
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#F8FAFC]">{activeDrill.title}</h3>
                <p className="text-xs text-[#CBD5E1] leading-relaxed">{activeDrill.scenario}</p>
                <pre className="p-3 rounded-md bg-[#05080C] border border-[#1E293B] text-[#E2E8F0] font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
                  {activeDrill.telemetrySnippet}
                </pre>
                <p className="text-xs font-semibold text-[#F8FAFC]">{activeDrill.question}</p>

                <div className="space-y-2">
                  {activeDrill.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedOptionId(opt.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs transition-colors ${
                        selectedOptionId === opt.id
                          ? 'bg-[#172330] border-[#5EEAD4] text-[#F8FAFC]'
                          : 'bg-[#11161D] border-[#24303D] text-[#CBD5E1] hover:border-[#3A4A5E]'
                      }`}
                    >
                      <span className="font-mono text-[#5EEAD4] mr-2 uppercase">{opt.id}.</span>
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!selectedOptionId}
                    onClick={handleRunDrillSubmit}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] text-[#041412] hover:brightness-110 disabled:opacity-45"
                  >
                    <Award className="w-3.5 h-3.5" aria-hidden="true" />
                    Submit Answer &amp; Train {profile.name}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onDispatchToStudio(
                        `Explain ${activeDrill.title} (${activeDrill.mitreOrOwaspRef}) — Red Team indicator vs Blue Team remediation.`
                      )
                    }
                    className="text-xs font-semibold text-[#9FB0C3] hover:text-[#5EEAD4]"
                  >
                    Ask Script Assistant →
                  </button>
                </div>

                {drillFeedback && (
                  <div
                    role="status"
                    className="rounded-lg border border-cyan-500/40 bg-cyan-950/30 px-3.5 py-2 text-xs text-cyan-100"
                  >
                    {drillFeedback}
                  </div>
                )}
              </div>
            </div>

            {learnedCodex.length > 0 && (
              <div className="pt-3 border-t border-[#222D3A] space-y-2">
                <h3 className="text-xs font-semibold text-[#F8FAFC]">
                  Unlocked Knowledge Codex ({learnedCodex.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {learnedCodex.map((entry, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-[#222D3A] bg-[#0B0F14] px-3 py-2 text-xs text-[#CBD5E1]"
                    >
                      {entry}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 5: 2-PLAYER PRACTICE SANDBOX */}
      {section === 'sandbox-2p' && (
        <div data-testid="akademia-sandbox-2p-section">
          <TrainingArenaPanel onEarnTrainingXp={onEarnTrainingXp} />
        </div>
      )}

      {/* SECTION 6: 6v6 BLUE TEAM VS RED TEAM CYBER WARFARE RANGE */}
      {section === 'warfare-6v6' && (
        <div data-testid="akademia-warfare-6v6-section">
          <CyberRangeMultiplayerLab operatorCallsign={cyberBondState.operatorCallsign} />
        </div>
      )}
    </div>
  );
};
