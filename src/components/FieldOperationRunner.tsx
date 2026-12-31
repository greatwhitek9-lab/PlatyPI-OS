import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crosshair,
  Loader2,
  Play,
  Radio,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import {
  CaptureRecord,
  CompanionId,
  CompanionProfile,
  CompanionSkill,
  DefenseChecklistItem,
  DefenseEvent,
  EvolutionStageNumber,
} from '../data/seedData';
import {
  CompanionVitals,
  computeSkillPerformance,
  getRemainingCooldownMs,
  getSkillCooldownKey,
  SkillRunRecord,
} from '../utils/tamagotchiEngine';
import { decodeHexToUtf8AndDecimal } from '../utils/workbenchLogic';
import { validateWiresharkDisplayFilter } from '../utils/wiresharkNpcapLogic';
import { scanScriptSafety } from '../utils/scriptStudioLogic';
import {
  auditOwaspSecurityHeaders,
  buildPhase1Evaluation,
  calculateDomainLevel,
  DomainXpMap,
  getFieldOperationBlueprint,
  getSkillMasteryRank,
  identifyFirmwareMagic,
  OperationPhase1Result,
  OperationTallyReceipt,
  TacticalDecisionOption,
  tallyOperationOutcome,
} from '../utils/fieldOperationsEngine';
import { getOperationNextStepSuggestions } from '../utils/nextStepEngine';
import {
  derivePhysicalAdaptersFromInventory,
  loadHardwareInventory,
  PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT,
  saveHardwareInventory,
} from '../utils/hardwareInventoryEngine';
import { playSoundCue } from '../utils/soundEffectsEngine';
import { CtfCelebrationParticles } from './CtfCelebrationParticles';
import {
  finishGotchiRun,
  formatPlainEnglishStep,
  logGotchiEvent,
  startGotchiRun,
} from '../utils/gotchiLiveFeedEngine';

export interface OperationWorkspaceSideEffect {
  newCapture?: CaptureRecord;
  resolveAlertId?: string;
  completeChecklistId?: string;
}

interface FieldOperationRunnerProps {
  profile: CompanionProfile;
  activeCompanion: CompanionId;
  stage: EvolutionStageNumber;
  stageTitle: string;
  powerRating: number;
  vitals: CompanionVitals;
  domainXp: DomainXpMap;
  skillMastery: Record<string, number>;
  lastSkillId: string | null;
  currentStreak: number;
  cooldowns: Record<string, number>;
  nowMs: number;
  captures: CaptureRecord[];
  checklist: DefenseChecklistItem[];
  events: DefenseEvent[];
  operationReceipts: OperationTallyReceipt[];
  onOperationStateChange?: (active: boolean, message?: string) => void;
  onNavigateTab?: (tabId: string, cliCommand?: string) => void;
  onCommitOperationTally: (payload: {
    companionId: CompanionId;
    receipt: OperationTallyReceipt;
    nextVitals: CompanionVitals;
    nextStreak: number;
    nextSkillMasteryPoints: number;
    skillRunRecord: SkillRunRecord;
    sideEffect: OperationWorkspaceSideEffect;
  }) => void;
}

type RunnerPhase = 'idle' | 'phase1-running' | 'phase2-decide' | 'phase3-tally';

interface PendingTallyState {
  receipt: OperationTallyReceipt;
  nextVitals: CompanionVitals;
  nextStreak: number;
  nextSkillMasteryPoints: number;
  skillRunRecord: SkillRunRecord;
  sideEffect: OperationWorkspaceSideEffect;
}

async function safeFetchJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, init);
    const json = (await res.json()) as T;
    return json;
  } catch {
    return null;
  }
}

async function runSafeStereoAudioSweep(): Promise<{
  sampleRate: number;
  baseLatencyMs: number;
  tonePlayed: boolean;
}> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return { sampleRate: 48000, baseLatencyMs: 12, tonePlayed: false };
    }
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    const sampleRate = ctx.sampleRate || 48000;
    const baseLatencyMs = Math.max(4, Math.round(((ctx.baseLatency ?? 0.01) as number) * 1000));
    if (ctx.state !== 'running') {
      await ctx.close().catch(() => {});
      return { sampleRate, baseLatencyMs, tonePlayed: false };
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.035, ctx.currentTime + 0.04);
    gain.gain.linearRampToValueAtTime(0.035, ctx.currentTime + 0.36);
    gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.42);

    if (panner) {
      panner.pan.setValueAtTime(-0.9, ctx.currentTime);
      panner.pan.linearRampToValueAtTime(0, ctx.currentTime + 0.2);
      panner.pan.linearRampToValueAtTime(0.9, ctx.currentTime + 0.4);
      osc.connect(gain);
      gain.connect(panner);
      panner.connect(ctx.destination);
    } else {
      osc.connect(gain);
      gain.connect(ctx.destination);
    }

    osc.start();
    osc.stop(ctx.currentTime + 0.44);
    await new Promise((resolve) => window.setTimeout(resolve, 460));
    await ctx.close().catch(() => {});
    return { sampleRate, baseLatencyMs, tonePlayed: true };
  } catch {
    return { sampleRate: 48000, baseLatencyMs: 12, tonePlayed: false };
  }
}

function normalizeOsintLookupPayload(raw: Record<string, unknown> | null): {
  ok?: boolean;
  vendor?: string;
  summary?: string;
  records?: string[];
  riskLevel?: string;
  error?: string;
} {
  if (!raw) return { ok: false, error: 'Host OSINT lookup service unreachable.' };
  if (typeof raw.error === 'string') return { ok: false, error: raw.error };
  const macInfo = raw.macInfo as { vendor?: string; classificationNote?: string } | undefined;
  const summaryLines = Array.isArray(raw.summaryLines)
    ? raw.summaryLines.map((s) => String(s))
    : [];
  const dnsObj = raw.dns as
    | { a?: string[]; aaaa?: string[]; mx?: string[]; ns?: string[]; txt?: string[]; dmarc?: string[] }
    | undefined;
  const records: string[] = [];
  if (dnsObj) {
    if (Array.isArray(dnsObj.a)) records.push(...dnsObj.a.map((v) => `A ${v}`));
    if (Array.isArray(dnsObj.mx)) records.push(...dnsObj.mx.map((v) => `MX ${v}`));
    if (Array.isArray(dnsObj.ns)) records.push(...dnsObj.ns.map((v) => `NS ${v}`));
    if (Array.isArray(dnsObj.dmarc)) records.push(...dnsObj.dmarc.map((v) => `DMARC ${v}`));
  }
  return {
    ok: Boolean(raw.ok),
    vendor: macInfo?.vendor,
    summary: summaryLines.slice(0, 2).join(' · ') || macInfo?.classificationNote,
    records: records.length > 0 ? records : summaryLines,
  };
}

function buildOperationCapture(
  skill: CompanionSkill,
  phase1: OperationPhase1Result,
  customInput: string
): CaptureRecord {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const timeTag = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

  if (skill.id === 'platy-filter') {
    return {
      id: `op-cap-${Date.now()}`,
      filename: `filter_audit_${timeTag}.pcapng`,
      folder: '/captures/wifi',
      protocol: 'Wi-Fi',
      timestamp: stamp,
      summary: `Verified Wireshark filter (${customInput.trim() || 'baseline'}) across ${phase1.matchedCaptureCount ?? 0} trace(s)`,
      sizeBytes: 2480,
      frequency: '2.4 / 5 GHz',
      sourceLabel: 'Platygotchi Filter Synthesis Op',
      framePreview: phase1.evidenceLines.join('\n') || 'Verified Wireshark filter audit log.',
      wiresharkFilter: customInput.trim() || 'wlan.fc.type == 0 || tls.handshake.type == 1 || dns',
      educationalNotes: 'Generated from a completed Platygotchi Field Operation tally.',
    };
  }

  if (skill.id === 'platy-sdr') {
    return {
      id: `op-cap-${Date.now()}`,
      filename: `adsb_1090mhz_${timeTag}.iq.json`,
      folder: '/captures/sdr',
      protocol: 'SDR',
      timestamp: stamp,
      summary: phase1.summaryLine,
      sizeBytes: 4096,
      frequency: '1090 MHz ADS-B',
      sourceLabel: 'Platygotchi SDR Receive-Only Op',
      framePreview: phase1.evidenceLines.join('\n') || '1090 MHz ADS-B receive-only log.',
      wiresharkFilter: 'adsb || mode_s',
      educationalNotes: 'Receive-only 1090 MHz transponder telemetry captured during Field Operation.',
    };
  }

  if (skill.id === 'koala-gatt' || skill.id === 'koala-hci') {
    const decoded = skill.id === 'koala-gatt' ? decodeHexToUtf8AndDecimal(customInput) : null;
    return {
      id: `op-cap-${Date.now()}`,
      filename: `${skill.id.replace('-', '_')}_${timeTag}.btsnoop`,
      folder: '/captures/ble',
      protocol: 'BLE',
      timestamp: stamp,
      summary:
        decoded && decoded.decimal.length > 0
          ? `Decoded GATT payload (${decoded.decimal.length}B -> "${decoded.utf8}")`
          : phase1.summaryLine,
      sizeBytes: 1640,
      frequency: '2.402 GHz (BLE)',
      sourceLabel: 'Koalagotchi BLE Field Op',
      framePreview:
        decoded && decoded.decimal.length > 0
          ? `HEX: ${customInput.trim()}\nUTF-8: ${decoded.utf8}\nDEC: [${decoded.decimal.join(', ')}]`
          : phase1.evidenceLines.join('\n'),
      wiresharkFilter: 'btatt || bthci_evt',
      educationalNotes: 'Logged from Koalagotchi BLE GATT/HCI Field Operation.',
    };
  }

  if (skill.id.startsWith('dingo-')) {
    return {
      id: `op-cap-${Date.now()}`,
      filename: `${skill.id.replace(/-/g, '_')}_${timeTag}.osint.json`,
      folder: '/captures/wifi',
      protocol: 'Wi-Fi',
      timestamp: stamp,
      summary: `Dingogotchi OSINT dossier (${customInput.trim() || 'public scope'}): ${phase1.summaryLine}`,
      sizeBytes: 2180,
      frequency: 'Public DNS / RDAP',
      sourceLabel: 'Dingogotchi OSINT Recon Op',
      framePreview: phase1.evidenceLines.join('\n') || phase1.summaryLine,
      wiresharkFilter: 'dns || tls.handshake.type == 1',
      educationalNotes: 'Read-only OSINT footprint dossier recorded from Dingogotchi Field Operation.',
    };
  }

  if (skill.id.startsWith('echidna-')) {
    return {
      id: `op-cap-${Date.now()}`,
      filename: `${skill.id.replace(/-/g, '_')}_${timeTag}.appsec.txt`,
      folder: '/captures/wifi',
      protocol: 'Wi-Fi',
      timestamp: stamp,
      summary: `Echidnagotchi AppSec audit: ${phase1.summaryLine}`,
      sizeBytes: 1960,
      frequency: 'HTTPS / API Layer',
      sourceLabel: 'Echidnagotchi AppSec Audit Op',
      framePreview: customInput.trim() || phase1.evidenceLines.join('\n'),
      wiresharkFilter: 'http || tls',
      educationalNotes: 'Authorized AppSec / OWASP defensive review logged by Echidnagotchi.',
    };
  }

  if (skill.id.startsWith('wombat-')) {
    return {
      id: `op-cap-${Date.now()}`,
      filename: `${skill.id.replace(/-/g, '_')}_${timeTag}.dfir.log`,
      folder: '/captures/wifi',
      protocol: 'Wi-Fi',
      timestamp: stamp,
      summary: `Wombatgotchi DFIR / Firmware artifact: ${phase1.summaryLine}`,
      sizeBytes: 2840,
      frequency: 'UART / Host DFIR',
      sourceLabel: 'Wombatgotchi DFIR Forensics Op',
      framePreview: customInput.trim() || phase1.evidenceLines.join('\n'),
      wiresharkFilter: 'frame.time_relative >= 0',
      educationalNotes: 'Read-only firmware magic-byte / DFIR timeline artifact recorded by Wombatgotchi.',
    };
  }

  return {
    id: `op-cap-${Date.now()}`,
    filename: `field_sweep_${timeTag}.cap`,
    folder: '/captures/wifi',
    protocol: 'Wi-Fi',
    timestamp: stamp,
    summary: phase1.summaryLine,
    sizeBytes: 3120,
    frequency: 'Multi-Band',
    sourceLabel: `${skill.name} Field Operation`,
    framePreview: phase1.evidenceLines.join('\n') || phase1.summaryLine,
    wiresharkFilter: 'wlan.fc.type == 0 || btle || dns',
    educationalNotes: 'Recorded from an actionable PlatyPi Field Operation sweep.',
  };
}

export const FieldOperationRunner: React.FC<FieldOperationRunnerProps> = ({
  profile,
  activeCompanion,
  stage,
  stageTitle,
  powerRating,
  vitals,
  domainXp,
  skillMastery,
  lastSkillId,
  currentStreak,
  cooldowns,
  nowMs,
  captures,
  checklist,
  events,
  operationReceipts,
  onOperationStateChange,
  onNavigateTab,
  onCommitOperationTally,
}) => {
  const [phase, setPhase] = useState<RunnerPhase>('idle');
  const [activeSkill, setActiveSkill] = useState<CompanionSkill | null>(null);
  const [phase1Result, setPhase1Result] = useState<OperationPhase1Result | null>(null);
  const [customInput, setCustomInput] = useState('');
  const [isFinalizingDecision, setIsFinalizingDecision] = useState(false);
  const [liveLookupPreview, setLiveLookupPreview] = useState<string>('');
  const [pendingTally, setPendingTally] = useState<PendingTallyState | null>(null);
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);
  const [opCelebrationActive, setOpCelebrationActive] = useState<boolean>(false);
  const [hardwareInventory, setHardwareInventory] = useState(() => loadHardwareInventory());
  const [launchedNextStepTitle, setLaunchedNextStepTitle] = useState<string>('');

  useEffect(() => {
    const syncHardware = () => setHardwareInventory(loadHardwareInventory());
    window.addEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, syncHardware);
    window.addEventListener('storage', syncHardware);
    return () => {
      window.removeEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, syncHardware);
      window.removeEventListener('storage', syncHardware);
    };
  }, []);

  const physicalAdapters = useMemo(
    () => derivePhysicalAdaptersFromInventory(hardwareInventory),
    [hardwareInventory]
  );

  const nextSteps = useMemo(() => {
    if (!pendingTally) return [];
    return getOperationNextStepSuggestions(pendingTally.receipt, skillMastery, physicalAdapters);
  }, [pendingTally, skillMastery, physicalAdapters]);

  const domainLevels = useMemo(
    () => [
      calculateDomainLevel('analysis', domainXp.analysis),
      calculateDomainLevel('wireless', domainXp.wireless),
      calculateDomainLevel('defense', domainXp.defense),
    ],
    [domainXp]
  );

  const companionReceipts = useMemo(
    () => operationReceipts.filter((r) => r.companionId === activeCompanion).slice(0, 6),
    [operationReceipts, activeCompanion]
  );

  // Reset active workbench cleanly if the user switches companions mid-idle
  const isWrongCompanionActive =
    activeSkill && getFieldOperationBlueprint(activeSkill.id).companionId !== activeCompanion;
  if (isWrongCompanionActive && phase !== 'idle') {
    setPhase('idle');
    setActiveSkill(null);
    setPhase1Result(null);
    setPendingTally(null);
    setCustomInput('');
    setLiveLookupPreview('');
  }

  const resetRunner = () => {
    setPhase('idle');
    setActiveSkill(null);
    setPhase1Result(null);
    setPendingTally(null);
    setCustomInput('');
    setLiveLookupPreview('');
    setIsFinalizingDecision(false);
    onOperationStateChange?.(false);
  };

  const handleLaunchOperation = async (skill: CompanionSkill) => {
    if (phase !== 'idle') return;
    const cooldownKey = getSkillCooldownKey(activeCompanion, skill.id);
    if (
      getRemainingCooldownMs(cooldowns, cooldownKey, Date.now()) > 0 ||
      vitals.energy < skill.energyCost
    ) {
      return;
    }

    const bp = getFieldOperationBlueprint(skill.id);
    const startedAtMs = Date.now();
    setActiveSkill(skill);
    setPhase('phase1-running');
    setPhase1Result(null);
    setPendingTally(null);
    setLiveLookupPreview('');
    onOperationStateChange?.(true, `${profile.name}: ${bp.phase1Label}...`);

    // Execute REAL live backend/browser actions based on the specific skill
    let wifiScan:
      | { hardwareAvailable?: boolean; detections?: Array<{ ssid?: string; bssid?: string; security?: string; channel?: string | number }>; note?: string }
      | undefined;
    let wiresharkStatus:
      | { tsharkInstalled?: boolean; wiresharkInstalled?: boolean; readyForLiveCapture?: boolean; platform?: string }
      | undefined;
    let sdrProbe:
      | { hackrfAvailable?: boolean; rtlSdrAvailable?: boolean; note?: string }
      | undefined;
    let airspace:
      | { aircraft?: Array<{ callsign?: string; hex?: string; altitudeFt?: number; category?: string }>; source?: string }
      | undefined;
    let osintEnv: { platform?: string; tools?: Record<string, boolean> } | undefined;
    let osintLookup:
      | { ok?: boolean; vendor?: string; summary?: string; records?: string[]; riskLevel?: string }
      | undefined;
    let audioMetrics: { sampleRate?: number; baseLatencyMs?: number; tonePlayed?: boolean } | undefined;

    const runId = startGotchiRun({
      title: `${skill.name} (${bp.phase1Label})`,
      mode: skill.id === 'dingo-cert-ct' || skill.id === 'wombat-sbom-lint' || skill.id === 'platy-sdr' ? 'multi-tool' : 'full-auto',
      gotchiName: profile.name,
      toolName: bp.phase1Label,
      command: skill.id,
      plainEnglishStep: formatPlainEnglishStep(
        profile.name,
        bp.phase1Label,
        'executing automated field check',
        skill.name
      ),
      input: { skillId: skill.id, companion: profile.name, objective: bp.phase1Label },
      progressTotal: 2,
      autoOpen: true,
    });

    if (skill.id === 'platy-sweep') {
      logGotchiEvent(runId, { kind: 'command', toolName: 'Host Wi-Fi Radio', command: 'GET /api/live/wifi-scan', summary: `${profile.name} queried nearby wireless access points.` });
      wifiScan = (await safeFetchJson('/api/live/wifi-scan')) ?? undefined;
      logGotchiEvent(runId, { kind: 'output', toolName: 'Host Wi-Fi Radio', summary: `Host radio returned ${wifiScan?.detections?.length ?? 0} AP(s).`, payload: wifiScan ?? { note: 'No response' }, progressDone: 1 });
    } else if (skill.id === 'platy-filter') {
      logGotchiEvent(runId, { kind: 'command', toolName: 'Wireshark / tshark', command: 'GET /api/live/wireshark/status', summary: `${profile.name} checked packet-capture tool availability.` });
      wiresharkStatus = (await safeFetchJson('/api/live/wireshark/status')) ?? undefined;
      logGotchiEvent(runId, { kind: 'output', toolName: 'Wireshark / tshark', summary: `tshark installed: ${String(Boolean(wiresharkStatus?.tsharkInstalled))}.`, payload: wiresharkStatus ?? { note: 'No response' }, progressDone: 1 });
    } else if (skill.id === 'platy-sdr') {
      logGotchiEvent(runId, { kind: 'command', toolName: 'SDR Probe', command: 'GET /api/live/sdr-probe', summary: `${profile.name} probed HackRF / RTL-SDR hardware.` });
      sdrProbe = (await safeFetchJson<typeof sdrProbe>('/api/live/sdr-probe')) ?? undefined;
      logGotchiEvent(runId, { kind: 'output', toolName: 'SDR Probe', summary: `SDR status checked.`, payload: sdrProbe ?? { note: 'No response' }, progressDone: 1 });
      try {
        const storedLoc = window.localStorage.getItem('platypi_user_sensor_location_v1');
        const parsedLoc = storedLoc ? (JSON.parse(storedLoc) as { lat?: number | null; lon?: number | null }) : null;
        if (
          parsedLoc &&
          typeof parsedLoc.lat === 'number' &&
          typeof parsedLoc.lon === 'number' &&
          Number.isFinite(parsedLoc.lat) &&
          Number.isFinite(parsedLoc.lon)
        ) {
          const airUrl = `/api/live/airspace?lat=${encodeURIComponent(parsedLoc.lat)}&lon=${encodeURIComponent(parsedLoc.lon)}&radiusNm=40`;
          logGotchiEvent(runId, { kind: 'command', toolName: 'ADS-B Airspace', command: `GET ${airUrl}`, summary: `${profile.name} checked live airspace around saved sensor coordinates.` });
          airspace = (await safeFetchJson<typeof airspace>(airUrl)) ?? undefined;
          logGotchiEvent(runId, { kind: 'output', toolName: 'ADS-B Airspace', summary: `Received ${airspace?.aircraft?.length ?? 0} live aircraft track(s).`, payload: airspace ?? { note: 'No aircraft data' }, progressDone: 1 });
        }
      } catch {
        // No stored selected area yet — do not pull out-of-area flights
      }
    } else if (skill.id === 'koala-hci') {
      const target = 'D8:3A:DD:10:44:9B';
      logGotchiEvent(runId, { kind: 'input', toolName: 'OUI Vendor Lookup', command: 'POST /api/osint/lookup', summary: `${profile.name} sent BLE/HCI MAC prefix to vendor lookup.`, payload: { target } });
      const raw = await safeFetchJson<Record<string, unknown>>('/api/osint/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      osintLookup = normalizeOsintLookupPayload(raw);
      logGotchiEvent(runId, { kind: 'output', toolName: 'OUI Vendor Lookup', summary: osintLookup?.summary || 'OUI lookup completed.', payload: osintLookup ?? { note: 'No response' }, progressDone: 1 });
    } else if (skill.id === 'koala-stereo') {
      logGotchiEvent(runId, { kind: 'step', toolName: 'Web Audio Stereo Test', summary: `${profile.name} is running a safe stereo audio tone sweep.` });
      audioMetrics = await runSafeStereoAudioSweep();
      logGotchiEvent(runId, { kind: 'output', toolName: 'Web Audio Stereo Test', summary: `Audio sweep complete (${audioMetrics?.sampleRate ?? 'n/a'} Hz).`, payload: audioMetrics ?? {}, progressDone: 1 });
    } else if (skill.id === 'gator-tracker') {
      const target = '24:0A:C4:11:22:33';
      logGotchiEvent(runId, { kind: 'input', toolName: 'OUI Tracker Lookup', command: 'POST /api/osint/lookup', summary: `${profile.name} sent tracker MAC prefix for lookup.`, payload: { target } });
      const raw = await safeFetchJson<Record<string, unknown>>('/api/osint/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      osintLookup = normalizeOsintLookupPayload(raw);
      logGotchiEvent(runId, { kind: 'output', toolName: 'OUI Tracker Lookup', summary: osintLookup?.summary || 'Tracker lookup completed.', payload: osintLookup ?? { note: 'No response' }, progressDone: 1 });
    } else if (skill.id === 'gator-hygiene') {
      const target = 'cloudflare-dns.com';
      logGotchiEvent(runId, { kind: 'input', toolName: 'DNS Hygiene Check', command: 'POST /api/osint/lookup', summary: `${profile.name} checked DNS hygiene for ${target}.`, payload: { target } });
      const raw = await safeFetchJson<Record<string, unknown>>('/api/osint/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      osintLookup = normalizeOsintLookupPayload(raw);
      logGotchiEvent(runId, { kind: 'output', toolName: 'DNS Hygiene Check', summary: osintLookup?.summary || 'DNS check completed.', payload: osintLookup ?? { note: 'No response' }, progressDone: 1 });
    } else if (skill.id === 'gator-firewall' || skill.id === 'echidna-nmap-audit') {
      logGotchiEvent(runId, { kind: 'command', toolName: 'Host Tool Audit', command: 'GET /api/osint/env', summary: `${profile.name} inspected installed security tools and firewall posture.` });
      osintEnv = (await safeFetchJson('/api/osint/env')) ?? undefined;
      logGotchiEvent(runId, { kind: 'output', toolName: 'Host Tool Audit', summary: `Host environment probe finished (${osintEnv?.platform ?? 'unknown OS'}).`, payload: osintEnv ?? { note: 'No response' }, progressDone: 1 });
    } else if (skill.id === 'dingo-dns-recon') {
      const target = 'cloudflare.com';
      logGotchiEvent(runId, { kind: 'input', toolName: 'DNS Recon', command: 'POST /api/osint/lookup', summary: `${profile.name} queried public DNS records for ${target}.`, payload: { target } });
      const raw = await safeFetchJson<Record<string, unknown>>('/api/osint/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      osintLookup = normalizeOsintLookupPayload(raw);
      logGotchiEvent(runId, { kind: 'output', toolName: 'DNS Recon', summary: osintLookup?.summary || 'DNS recon completed.', payload: osintLookup ?? { note: 'No response' }, progressDone: 1 });
    } else if (skill.id === 'dingo-whois-footprint') {
      const target = '1.1.1.1';
      logGotchiEvent(runId, { kind: 'input', toolName: 'WHOIS / IP Lookup', command: 'POST /api/osint/lookup', summary: `${profile.name} inspected public routing metadata for ${target}.`, payload: { target } });
      const raw = await safeFetchJson<Record<string, unknown>>('/api/osint/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      osintLookup = normalizeOsintLookupPayload(raw);
      logGotchiEvent(runId, { kind: 'output', toolName: 'WHOIS / IP Lookup', summary: osintLookup?.summary || 'IP lookup completed.', payload: osintLookup ?? { note: 'No response' }, progressDone: 1 });
    } else if (skill.id === 'dingo-cert-ct') {
      logGotchiEvent(runId, { kind: 'command', toolName: 'OSINT Env + CT Lookup', command: 'GET /api/osint/env & POST /api/osint/lookup', summary: `${profile.name} ran parallel environment & domain certificate checks for example.org.`, payload: { target: 'example.org' } });
      const [envData, rawLookup] = await Promise.all([
        safeFetchJson<typeof osintEnv>('/api/osint/env'),
        safeFetchJson<Record<string, unknown>>('/api/osint/lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target: 'example.org' }),
        }),
      ]);
      osintEnv = envData ?? undefined;
      osintLookup = normalizeOsintLookupPayload(rawLookup);
      logGotchiEvent(runId, { kind: 'output', toolName: 'OSINT Env + CT Lookup', summary: osintLookup?.summary || 'Parallel cert/env audit finished.', payload: { env: osintEnv ?? null, lookup: osintLookup ?? null }, progressDone: 1 });
    } else if (skill.id === 'wombat-sbom-lint') {
      logGotchiEvent(runId, { kind: 'command', toolName: 'SBOM & Packet Tool Probe', command: 'GET /api/osint/env & GET /api/live/wireshark/status', summary: `${profile.name} probed host toolchain and packet analyzers in parallel.` });
      const [envData, wsData] = await Promise.all([
        safeFetchJson<typeof osintEnv>('/api/osint/env'),
        safeFetchJson<typeof wiresharkStatus>('/api/live/wireshark/status'),
      ]);
      osintEnv = envData ?? undefined;
      wiresharkStatus = wsData ?? undefined;
      logGotchiEvent(runId, { kind: 'output', toolName: 'SBOM & Packet Tool Probe', summary: 'Toolchain status collected.', payload: { env: osintEnv ?? null, wireshark: wiresharkStatus ?? null }, progressDone: 1 });
    }

    finishGotchiRun(runId, {
      status: 'completed',
      summary: `${profile.name} finished ${bp.phase1Label} and prepared your Phase 2 review.`,
      output: wifiScan ?? wiresharkStatus ?? sdrProbe ?? osintLookup ?? osintEnv ?? audioMetrics ?? { status: 'done' },
    });

    const evaluatedPhase1 = buildPhase1Evaluation({
      skill,
      companionId: activeCompanion,
      startedAtMs,
      completedAtMs: Date.now(),
      captures,
      checklist,
      events,
      wifiScan,
      wiresharkStatus,
      sdrProbe,
      airspace,
      osintEnv,
      osintLookup,
      audioMetrics,
    });

    setPhase1Result(evaluatedPhase1);
    setCustomInput(evaluatedPhase1.interactiveInputDefault ?? '');
    setPhase('phase2-decide');
    playSoundCue('skill-phase-ready');
    onOperationStateChange?.(
      true,
      `${skill.name}: ${evaluatedPhase1.summaryLine} Choose your tactical response.`
    );
  };

  const handleTestLiveOsintInput = async () => {
    const trimmed = customInput.trim();
    if (!trimmed) return;
    setLiveLookupPreview('Querying /api/osint/lookup...');
    const raw = await safeFetchJson<Record<string, unknown>>('/api/osint/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: trimmed }),
    });
    const parsed = normalizeOsintLookupPayload(raw);
    if (parsed.ok) {
      setLiveLookupPreview(parsed.summary || parsed.vendor || `Verified ${trimmed}`);
    } else {
      setLiveLookupPreview(parsed.error || `Lookup rejected for "${trimmed}".`);
    }
  };

  const handleSelectDecision = async (decision: TacticalDecisionOption) => {
    if (!activeSkill || !phase1Result || isFinalizingDecision) return;
    setIsFinalizingDecision(true);

    let phase2OsintResult:
      | { ok?: boolean; summary?: string; vendor?: string; records?: string[]; error?: string }
      | undefined;

    // For live OSINT skills with custom input, perform the real lookup on the user's target now
    if (
      (activeSkill.id === 'koala-hci' ||
        activeSkill.id === 'gator-hygiene' ||
        activeSkill.id === 'dingo-dns-recon' ||
        activeSkill.id === 'dingo-whois-footprint') &&
      customInput.trim()
    ) {
      const raw = await safeFetchJson<Record<string, unknown>>('/api/osint/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: customInput.trim() }),
      });
      phase2OsintResult = normalizeOsintLookupPayload(raw);
    }

    const tallied = tallyOperationOutcome({
      skill: activeSkill,
      companionId: activeCompanion,
      stage,
      stageTitle,
      powerRating,
      vitals,
      phase1: phase1Result,
      decision,
      customInput,
      lastSkillId,
      currentStreak,
      currentSkillMasteryPoints: skillMastery[activeSkill.id] ?? 0,
      captures,
      phase2OsintResult,
      completedAtMs: Date.now(),
    });

    // Determine concrete workspace side effect from the chosen tactical action
    const sideEffect: OperationWorkspaceSideEffect = {};
    if (
      decision.sideEffectKind === 'log-capture' ||
      (decision.sideEffectKind === 'validate-filter' &&
        decision.quality === 'optimal' &&
        tallied.receipt.grade !== 'C') ||
      (decision.sideEffectKind === 'decode-gatt' &&
        decision.quality === 'optimal' &&
        tallied.receipt.grade !== 'C')
    ) {
      sideEffect.newCapture = buildOperationCapture(activeSkill, phase1Result, customInput);
    } else if (decision.sideEffectKind === 'resolve-alert' && phase1Result.targetAlertId) {
      sideEffect.resolveAlertId = phase1Result.targetAlertId;
    } else if (decision.sideEffectKind === 'complete-checklist' && phase1Result.targetChecklistId) {
      sideEffect.completeChecklistId = phase1Result.targetChecklistId;
    }

    // Annotate receipt with the exact workspace side effect to be applied on claim
    const effectNotes: string[] = [];
    if (tallied.receipt.workspaceEffectApplied) {
      effectNotes.push(tallied.receipt.workspaceEffectApplied);
    }
    if (sideEffect.newCapture) {
      effectNotes.push(`Saves ${sideEffect.newCapture.filename} to ${sideEffect.newCapture.folder}`);
    }
    if (sideEffect.resolveAlertId) {
      const alertObj = events.find((e) => e.id === sideEffect.resolveAlertId);
      effectNotes.push(`Mitigates Defense Lab alert "${alertObj?.title ?? sideEffect.resolveAlertId}"`);
    }
    if (sideEffect.completeChecklistId) {
      const chkObj = checklist.find((c) => c.id === sideEffect.completeChecklistId);
      effectNotes.push(`Marks hardening control "${chkObj?.title ?? sideEffect.completeChecklistId}" verified`);
    }

    const annotatedReceipt: OperationTallyReceipt = {
      ...tallied.receipt,
      workspaceEffectApplied: effectNotes.join(' · ') || tallied.receipt.workspaceEffectApplied,
    };

    setPendingTally({
      receipt: annotatedReceipt,
      nextVitals: tallied.nextVitals,
      nextStreak: tallied.nextStreak,
      nextSkillMasteryPoints: tallied.nextSkillMasteryPoints,
      skillRunRecord: tallied.skillRunRecord,
      sideEffect,
    });
    setPhase('phase3-tally');
    setIsFinalizingDecision(false);
    playSoundCue('skill-phase-ready');
    onOperationStateChange?.(
      true,
      `Tally ready: Grade ${annotatedReceipt.grade} · +${annotatedReceipt.totalXp} XP earned. Claim to deliver.`
    );
  };

  const handleClaimTally = () => {
    if (!pendingTally) return;
    setOpCelebrationActive(true);
    window.setTimeout(() => setOpCelebrationActive(false), 2200);
    onCommitOperationTally({
      companionId: activeCompanion,
      receipt: pendingTally.receipt,
      nextVitals: pendingTally.nextVitals,
      nextStreak: pendingTally.nextStreak,
      nextSkillMasteryPoints: pendingTally.nextSkillMasteryPoints,
      skillRunRecord: pendingTally.skillRunRecord,
      sideEffect: pendingTally.sideEffect,
    });
    setExpandedReceiptId(pendingTally.receipt.id);
    resetRunner();
  };

  // Live preview calculations for Phase 2 custom operator inputs
  const liveFilterCheck = useMemo(() => {
    if (activeSkill?.id !== 'platy-filter') return null;
    const trimmed = customInput.trim();
    if (!trimmed) return { valid: false, error: 'Enter a display filter expression.', matchCount: 0 };
    const check = validateWiresharkDisplayFilter(trimmed);
    const tokens = trimmed
      .toLowerCase()
      .split(/[^a-z0-9_.]+/)
      .filter((t) => t.length >= 2);
    const matchCount = check.valid
      ? captures.filter((c) => {
          const hay = `${c.wiresharkFilter} ${c.protocol} ${c.framePreview} ${c.summary}`.toLowerCase();
          return tokens.some((tok) => hay.includes(tok));
        }).length
      : 0;
    return { valid: check.valid, error: check.error, matchCount };
  }, [activeSkill?.id, customInput, captures]);

  const liveHexDecode = useMemo(() => {
    if (activeSkill?.id !== 'koala-gatt') return null;
    return decodeHexToUtf8AndDecimal(customInput);
  }, [activeSkill?.id, customInput]);

  const liveOwaspHeaderCheck = useMemo(() => {
    if (activeSkill?.id !== 'echidna-owasp-headers') return null;
    return auditOwaspSecurityHeaders(customInput);
  }, [activeSkill?.id, customInput]);

  const liveScriptSafetyCheck = useMemo(() => {
    if (activeSkill?.id !== 'echidna-nmap-audit') return null;
    const trimmed = customInput.trim();
    if (!trimmed) return { safe: false, message: 'Enter an authorized read-only command to lint.' };
    const findings = scanScriptSafety(trimmed);
    return findings.length === 0
      ? { safe: true, message: 'Safety lint passed · 0 blocked flags detected.' }
      : { safe: false, message: `Blocked: ${findings[0] ?? 'Unsafe syntax detected.'}` };
  }, [activeSkill?.id, customInput]);

  const liveFirmwareMagic = useMemo(() => {
    if (activeSkill?.id !== 'wombat-firmware-hex') return null;
    return identifyFirmwareMagic(customInput);
  }, [activeSkill?.id, customInput]);

  const activeBlueprint = activeSkill ? getFieldOperationBlueprint(activeSkill.id) : null;

  return (
    <div
      data-testid="field-operations-arena"
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5 relative"
    >
      <CtfCelebrationParticles active={opCelebrationActive} />
      {/* Header + Rotation Streak */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-display font-semibold text-[#F8FAFC]">
            Actionable Field Operations &amp; XP Tally
          </h2>
          <p className="text-xs text-[#9FB0C3] mt-0.5">
            Each operation runs real live probes, lets you inspect findings &amp; act on them, then tallies exact XP from the actual outcome.
          </p>
        </div>
        <div className="text-xs font-mono text-[#14B8A6] tabular-nums whitespace-nowrap">
          Rotation Streak: x{currentStreak} · Rating {powerRating}
        </div>
      </div>

      {/* Domain Mastery Tracks */}
      <div
        data-testid="domain-mastery-strip"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-[#222D3A] py-3.5"
      >
        {domainLevels.map((dom) => (
          <div key={dom.track} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#E2E8F0] truncate">{dom.label}</span>
              <span className="font-mono text-[#14B8A6] tabular-nums shrink-0">
                Lv.{dom.level}
                {dom.statBonus > 0 ? ` (+${dom.statBonus})` : ''}
              </span>
            </div>
            <div className="h-1.5 bg-[#1B2430] rounded-full overflow-hidden">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${dom.progressPercent}%`,
                  backgroundColor:
                    dom.track === 'analysis'
                      ? '#38BDF8'
                      : dom.track === 'wireless'
                      ? '#14B8A6'
                      : '#E65C2E',
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-[#8A9DB2] tabular-nums">
              <span>{dom.intoLevelXp} / {dom.nextLevelXp} Domain XP</span>
              <span>{dom.xp} total</span>
            </div>
          </div>
        ))}
      </div>

      {/* Interactive 3-Phase Live Workbench */}
      {phase !== 'idle' && activeSkill && activeBlueprint && (
        <div
          data-testid="field-operation-workbench"
          className="rounded-xl bg-[#0B0F14] border border-[var(--cp-accent)]/55 p-5 space-y-5"
        >
          {/* Workbench Top Bar */}
          <div className="flex items-start justify-between gap-3 border-b border-[#1E2936] pb-3.5">
            <div className="space-y-1">
              <p className="text-[11px] font-mono text-[var(--cp-accent)]">
                {phase === 'phase1-running'
                  ? 'Phase 1 of 3 · Executing Live Field Check'
                  : phase === 'phase2-decide'
                  ? 'Phase 2 of 3 · Inspect Telemetry & Choose Tactical Action'
                  : 'Phase 3 of 3 · After-Action Tally & XP Delivery'}
              </p>
              <h3 className="text-base font-display font-semibold text-[#F8FAFC]">
                {activeSkill.name} — {activeBlueprint.actionTypeLabel}
              </h3>
            </div>
            {phase !== 'phase1-running' && (
              <button
                type="button"
                onClick={resetRunner}
                aria-label="Abort field operation"
                className="p-1.5 rounded-lg text-[#9FB0C3] hover:text-white hover:bg-[#19222D] transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* PHASE 1: Live Probe Running */}
          {phase === 'phase1-running' && (
            <div className="py-8 flex flex-col items-center justify-center text-center space-y-3">
              <Loader2 className="w-7 h-7 text-[var(--cp-accent)] animate-spin" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#F8FAFC]">{activeBlueprint.phase1Label}</p>
                <p className="text-xs text-[#9FB0C3] max-w-md">
                  Querying real host endpoints and live workspace artifacts before tallying results...
                </p>
              </div>
            </div>
          )}

          {/* PHASE 2: Real Evidence + Interactive Input + Tactical Decision */}
          {phase === 'phase2-decide' && phase1Result && (
            <div className="space-y-5" data-testid="operation-phase2-panel">
              {/* Step-by-Step Real Events Collected */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#E2E8F0] inline-flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                    Live Field Telemetry Collected
                  </span>
                  <span className="font-mono text-[#8A9DB2] tabular-nums">
                    Source: {phase1Result.probeSource} · {phase1Result.liveDataCount} data pts
                  </span>
                </div>

                <div className="space-y-2">
                  {phase1Result.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-start justify-between gap-3 rounded-lg bg-[#11161D] border border-[#222D3A] px-3.5 py-2.5 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 font-medium text-[#F8FAFC]">
                          {ev.status === 'verified' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E] shrink-0" aria-hidden="true" />
                          ) : ev.status === 'flagged' ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" aria-hidden="true" />
                          )}
                          <span>{ev.title}</span>
                        </div>
                        <p className="text-[#9FB0C3] leading-relaxed pl-5">{ev.detail}</p>
                      </div>
                      {ev.metricValue && (
                        <span className="font-mono text-[11px] text-[#5EEAD4] whitespace-nowrap shrink-0 tabular-nums">
                          {ev.metricValue}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {/* Collected Evidence Lines */}
                {phase1Result.evidenceLines.length > 0 && (
                  <div className="rounded-lg bg-[#090D12] border border-[#1C2530] p-3 space-y-1 font-mono text-[11px] text-[#CBD5E1]">
                    {phase1Result.evidenceLines.map((line, i) => (
                      <div key={i} className="truncate">
                        {line}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional Hands-On Operator Input (Wireshark Filter / GATT Hex / MAC OUI / DNS Domain) */}
              {activeBlueprint.supportsCustomInput && phase1Result.interactiveInputLabel && (
                <div className="rounded-lg bg-[#11161D] border border-[#293748] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="field-op-custom-input"
                      className="text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5"
                    >
                      <Terminal className="w-3.5 h-3.5 text-[var(--cp-secondary)]" aria-hidden="true" />
                      {phase1Result.interactiveInputLabel}
                    </label>
                    {(activeSkill.id === 'koala-hci' ||
                      activeSkill.id === 'gator-hygiene' ||
                      activeSkill.id === 'dingo-dns-recon' ||
                      activeSkill.id === 'dingo-whois-footprint') && (
                      <button
                        type="button"
                        onClick={handleTestLiveOsintInput}
                        className="text-[11px] font-semibold text-[#5EEAD4] hover:text-white underline underline-offset-2"
                      >
                        Run Live Lookup Preview
                      </button>
                    )}
                  </div>

                  <input
                    id="field-op-custom-input"
                    data-testid="field-op-custom-input"
                    type="text"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder={phase1Result.interactiveInputDefault}
                    className="w-full rounded-lg bg-[#0B0F14] border border-[#2D3B4C] focus:border-[var(--cp-accent)] px-3 py-2 text-xs font-mono text-[#F8FAFC] outline-none"
                  />

                  {phase1Result.interactiveInputHint && (
                    <p className="text-[11px] text-[#8A9DB2]">{phase1Result.interactiveInputHint}</p>
                  )}

                  {/* Instant live validation / decode feedback */}
                  {liveFilterCheck && (
                    <div
                      data-testid="live-filter-feedback"
                      className={`text-xs font-mono ${
                        liveFilterCheck.valid ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                      }`}
                    >
                      {liveFilterCheck.valid
                        ? `Valid display filter · Matches ${liveFilterCheck.matchCount} / ${captures.length} stored capture(s)`
                        : `Filter warning: ${liveFilterCheck.error}`}
                    </div>
                  )}

                  {liveHexDecode && (
                    <div
                      data-testid="live-hex-feedback"
                      className={`text-xs font-mono ${
                        liveHexDecode.decimal.length > 0 ? 'text-[#5EEAD4]' : 'text-[#F59E0B]'
                      }`}
                    >
                      {liveHexDecode.decimal.length > 0
                        ? `Decoded ${liveHexDecode.decimal.length} bytes (${liveHexDecode.bitLength}-bit) · UTF-8: "${liveHexDecode.utf8}" · Dec: [${liveHexDecode.decimal.slice(0, 8).join(', ')}]`
                        : 'Enter space-separated hex bytes (00–FF) to decode.'}
                    </div>
                  )}

                  {liveOwaspHeaderCheck && (
                    <div
                      data-testid="live-owasp-feedback"
                      className={`text-xs font-mono ${
                        liveOwaspHeaderCheck.scorePercent >= 80 ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                      }`}
                    >
                      OWASP Header Score: {liveOwaspHeaderCheck.scorePercent}% ({liveOwaspHeaderCheck.present.length}/5)
                      {liveOwaspHeaderCheck.missing.length > 0
                        ? ` · Missing: ${liveOwaspHeaderCheck.missing.join(', ')}`
                        : ' · All 5 core headers verified'}
                    </div>
                  )}

                  {liveScriptSafetyCheck && (
                    <div
                      data-testid="live-script-lint-feedback"
                      className={`text-xs font-mono ${
                        liveScriptSafetyCheck.safe ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                      }`}
                    >
                      {liveScriptSafetyCheck.message}
                    </div>
                  )}

                  {liveFirmwareMagic && (
                    <div
                      data-testid="live-firmware-feedback"
                      className={`text-xs font-mono ${
                        liveFirmwareMagic.valid ? 'text-[#5EEAD4]' : 'text-[#F59E0B]'
                      }`}
                    >
                      {liveFirmwareMagic.valid
                        ? `${liveFirmwareMagic.format} · ${liveFirmwareMagic.byteCount}B · ASCII: "${liveFirmwareMagic.utf8}"`
                        : 'Enter at least 4 space-separated hex bytes (e.g. 7F 45 4C 46) to classify.'}
                    </div>
                  )}

                  {liveLookupPreview && (
                    <div className="text-xs font-mono text-[#5EEAD4]">{liveLookupPreview}</div>
                  )}
                </div>
              )}

              {/* Tactical Decision Branches */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#E2E8F0] inline-flex items-center gap-1.5">
                  <Crosshair className="w-3.5 h-3.5 text-[var(--cp-accent)]" aria-hidden="true" />
                  {activeBlueprint.phase2Prompt}
                </p>

                <div className="grid grid-cols-1 gap-2.5">
                  {activeBlueprint.decisions.map((dec) => (
                    <button
                      key={dec.id}
                      type="button"
                      data-testid={`decision-btn-${dec.id}`}
                      disabled={isFinalizingDecision}
                      onClick={() => void handleSelectDecision(dec)}
                      className="w-full text-left rounded-lg bg-[#131A24] hover:bg-[#1B2534] border border-[#2C3B4D] hover:border-[var(--cp-accent)] px-4 py-3 transition-colors disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-[#F8FAFC]">{dec.label}</span>
                        <span className="text-[11px] font-mono text-[var(--cp-secondary)] whitespace-nowrap shrink-0">
                          Execute &amp; Tally →
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9FB0C3] mt-1 leading-relaxed">
                        {dec.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* PHASE 3: Transparent After-Action Tally & Itemized XP Delivery */}
          {phase === 'phase3-tally' && pendingTally && (
            <div className="space-y-5" data-testid="operation-phase3-tally">
              {/* Grade & End Result Summary */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg bg-[#11161D] border border-[#293748] p-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <Award
                      className={`w-5 h-5 ${
                        pendingTally.receipt.grade === 'S'
                          ? 'text-[#22C55E]'
                          : pendingTally.receipt.grade === 'A'
                          ? 'text-[#14B8A6]'
                          : pendingTally.receipt.grade === 'B'
                          ? 'text-[#38BDF8]'
                          : 'text-[#F59E0B]'
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      data-testid="tally-grade-heading"
                      className="text-base font-display font-bold text-[#F8FAFC]"
                    >
                      Grade {pendingTally.receipt.grade} — {pendingTally.receipt.outcome}
                    </span>
                  </div>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    {pendingTally.receipt.endResultSummary}
                  </p>
                  {pendingTally.receipt.workspaceEffectApplied && (
                    <p className="text-[11px] font-mono text-[#5EEAD4]">
                      Action Effect: {pendingTally.receipt.workspaceEffectApplied}
                    </p>
                  )}
                </div>

                <div className="text-left sm:text-right font-mono tabular-nums shrink-0 space-y-0.5">
                  <div
                    data-testid="tally-total-xp"
                    className="text-xl font-bold text-[#22C55E]"
                  >
                    +{pendingTally.receipt.totalXp} XP
                  </div>
                  <div className="text-xs text-[#F59E0B]">
                    +{pendingTally.receipt.bondGained} Bond · -{pendingTally.receipt.energySpent} Energy
                  </div>
                  <div className="text-[11px] text-[#9FB0C3]">
                    {pendingTally.receipt.elapsedMs} ms · Streak x{pendingTally.receipt.streakCount}
                  </div>
                </div>
              </div>

              {/* Chronological Turn of Events */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-[#CBD5E1]">
                  Turn of Events ({pendingTally.receipt.events.length} verified steps)
                </h4>
                <ol className="space-y-1.5 border-l border-[#293748] pl-3.5 text-xs">
                  {pendingTally.receipt.events.map((ev) => (
                    <li key={ev.id} className="space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#F8FAFC]">
                          {ev.title}
                        </span>
                        <span className="font-mono text-[11px] text-[#8A9DB2] tabular-nums">
                          {ev.metricValue ? `${ev.metricValue} · ` : ''}
                          {ev.timestamp}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9FB0C3]">{ev.detail}</p>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Itemized XP & Domain Mastery Breakdown */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-[#CBD5E1]">
                  Itemized XP &amp; Mastery Tally
                </h4>
                <div className="rounded-lg bg-[#11161D] border border-[#222D3A] divide-y divide-[#1C2530] text-xs">
                  {pendingTally.receipt.xpBreakdown.map((line) => (
                    <div
                      key={line.id}
                      className="px-3.5 py-2 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#EDF2F7]">{line.label}</div>
                        <div className="text-[11px] text-[#8A9DB2] truncate">{line.reason}</div>
                      </div>
                      <span
                        className={`font-mono font-semibold tabular-nums shrink-0 ${
                          line.amount < 0 ? 'text-[#F59E0B]' : 'text-[#22C55E]'
                        }`}
                      >
                        {line.amount >= 0 ? `+${line.amount}` : line.amount} XP
                      </span>
                    </div>
                  ))}
                  <div className="px-3.5 py-2.5 flex items-center justify-between bg-[#0E141C] font-semibold">
                    <span className="text-[#F8FAFC]">Total Delivered</span>
                    <span className="font-mono text-[#22C55E] tabular-nums">
                      +{pendingTally.receipt.totalXp} XP
                    </span>
                  </div>
                </div>

                {/* Domain XP & Skill Mastery Summary */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#9FB0C3] tabular-nums pt-1">
                  {pendingTally.receipt.domainXpGained.analysis > 0 && (
                    <span className="text-[#38BDF8]">
                      +{pendingTally.receipt.domainXpGained.analysis} Analysis Domain XP
                    </span>
                  )}
                  {pendingTally.receipt.domainXpGained.wireless > 0 && (
                    <span className="text-[#14B8A6]">
                      +{pendingTally.receipt.domainXpGained.wireless} Wireless Domain XP
                    </span>
                  )}
                  {pendingTally.receipt.domainXpGained.defense > 0 && (
                    <span className="text-[#E65C2E]">
                      +{pendingTally.receipt.domainXpGained.defense} Defense Domain XP
                    </span>
                  )}
                  <span>
                    Skill Mastery: Rank {pendingTally.receipt.skillMasteryBefore}
                    {pendingTally.receipt.skillMasteryAfter > pendingTally.receipt.skillMasteryBefore
                      ? ` → Rank ${pendingTally.receipt.skillMasteryAfter} (Level Up!)`
                      : ` (${pendingTally.nextSkillMasteryPoints} pts)`}
                  </span>
                </div>
              </div>

              {/* Next Step Suggestions under Outcome Banner */}
              <div className="space-y-3 pt-3 border-t border-[#222D3A]" data-testid="next-step-suggestions-section">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-[#CBD5E1] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                    Recommended Next Step Possibilities &amp; Mission Readiness
                  </h4>
                  <span className="text-[11px] font-mono text-[#8A9DB2]">
                    Physical Tools &amp; Gotchi Skill Gate
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  {nextSteps.map((ns) => (
                    <div
                      key={ns.id}
                      className={`rounded-lg border p-3.5 transition-colors ${
                        ns.missionComplete
                          ? 'bg-[#111A24] border-[#1E3A34]'
                          : 'bg-[#141216] border-[#3A2219]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-[#F8FAFC]">{ns.title}</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold ${
                                ns.missionComplete
                                  ? 'bg-[#064E3B] text-[#34D399] border border-[#059669]'
                                  : 'bg-[#78350F] text-[#FBBF24] border border-[#D97706]'
                              }`}
                            >
                              {ns.missionComplete ? 'Mission Complete = TRUE' : 'Mission Complete = FALSE'}
                            </span>
                          </div>
                          <p className="text-xs text-[#9FB0C3] leading-relaxed">{ns.description}</p>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-[#8A9DB2] pt-1">
                            <span>Tools: {ns.requiredTools.join(' · ')}</span>
                            <span>Gotchis Needed: {ns.requiredGotchis.join(', ')} ({ns.unlockedGotchiCount}/{ns.minGotchisNeeded} Unlocked)</span>
                            {ns.requiresPhysicalTool && (
                              <span className={ns.isPhysicalToolConnected ? 'text-[#34D399]' : 'text-[#FBBF24]'}>
                                {ns.isPhysicalToolConnected ? `[✓] Connected: ${ns.physicalToolName}` : `[!] Needed: ${ns.physicalToolName} (Disconnected)`}
                              </span>
                            )}
                          </div>
                          {ns.missingReason && (
                            <p className="text-[11px] text-[#FBBF24] font-mono">{ns.missingReason}</p>
                          )}
                        </div>

                        <div className="shrink-0 flex flex-wrap items-center gap-2 pt-1 sm:pt-0">
                          {ns.requiresPhysicalTool && !ns.isPhysicalToolConnected && (
                            <button
                              type="button"
                              onClick={() => {
                                const current = loadHardwareInventory();
                                const next = {
                                  ...current,
                                  enabledCategories: { ...current.enabledCategories },
                                  ownedItemIds: { ...current.ownedItemIds },
                                };
                                if (ns.physicalToolType === 'wifi-adapter') {
                                  next.enabledCategories.wifi = true;
                                  next.ownedItemIds['wifi-ar9271'] = true;
                                } else if (ns.physicalToolType === 'ble-ubertooth') {
                                  next.enabledCategories.ble = true;
                                  next.ownedItemIds['ble-ubertooth'] = true;
                                } else if (ns.physicalToolType === 'sdr-hackrf') {
                                  next.enabledCategories.sdr = true;
                                  next.ownedItemIds['sdr-hackrf'] = true;
                                } else if (ns.physicalToolType === 'lora-node') {
                                  next.enabledCategories.sdr = true;
                                  next.ownedItemIds['sdr-heltect114'] = true;
                                }
                                saveHardwareInventory(next);
                                setHardwareInventory(next);
                              }}
                              className="px-3 py-1.5 rounded bg-[#92400E] hover:bg-[#B45309] text-white text-[11px] font-semibold transition-colors shadow"
                            >
                              Check Off in Hardware Gear
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!ns.missionComplete}
                            onClick={() => {
                              setLaunchedNextStepTitle(ns.title);
                              onNavigateTab?.(ns.recommendedTab, ns.recommendedCliCommand);
                            }}
                            className="px-3.5 py-1.5 rounded bg-[#134E4A] hover:bg-[#115E59] disabled:opacity-40 disabled:cursor-not-allowed text-[#5EEAD4] text-[11px] font-semibold transition-colors border border-[#0D9488]"
                          >
                            {ns.missionComplete ? 'Utilize & Launch Next Step' : 'Requirements Not Met'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {launchedNextStepTitle && (
                  <p className="text-xs font-mono text-[#5EEAD4]">
                    Dispatched next step: {launchedNextStepTitle}
                  </p>
                )}
              </div>

              {/* Claim & Deliver CTA */}
              <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={resetRunner}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#2C3B4D] text-[#9FB0C3] hover:text-white hover:bg-[#19222D] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Discard
                </button>
                <button
                  type="button"
                  data-testid="claim-tally-btn"
                  onClick={handleClaimTally}
                  style={{
                    backgroundColor: 'var(--cp-accent)',
                    color: 'var(--cp-accent-fg)',
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg hover:brightness-110 transition-all whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Claim Tally &amp; Deliver +{pendingTally.receipt.totalXp} XP
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Actionable Field Operations List */}
      <div className="divide-y divide-[#222D3A]">
        {profile.skills.map((skill) => {
          const blueprint = getFieldOperationBlueprint(skill.id);
          const perf = computeSkillPerformance({
            skill,
            stage,
            powerRating,
            vitals,
          });
          const masteryInfo = getSkillMasteryRank(skillMastery[skill.id] ?? 0);
          const lowEnergy = vitals.energy < skill.energyCost;
          const skillCooldownMs = getRemainingCooldownMs(
            cooldowns,
            getSkillCooldownKey(activeCompanion, skill.id),
            nowMs
          );
          const isRepeat = lastSkillId === skill.id;
          const isActiveSkill = activeSkill?.id === skill.id && phase !== 'idle';

          return (
            <div key={skill.id} className="py-3.5 space-y-1.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-sm font-semibold text-[#F8FAFC]">
                    {skill.name}{' '}
                    <span className="text-xs font-mono font-normal text-[#8A9DB2]">
                      · {blueprint.actionTypeLabel} · Rank {masteryInfo.rank} ({masteryInfo.title})
                    </span>
                    {isRepeat && (
                      <span className="ml-2 text-[11px] font-mono font-normal text-[#F59E0B]">
                        · Repeat (-45% XP)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#9FB0C3] leading-relaxed">
                    {blueprint.realActionDescription}
                  </p>
                  <p className="text-[11px] font-mono text-[#14B8A6] tabular-nums">
                    {perf.accuracyPercent}% precision · {perf.successRatePercent}% reliability · -{skill.energyCost} Energy
                    {blueprint.supportsCustomInput ? ' · Interactive operator input' : ''}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid={`launch-op-${skill.id}`}
                  disabled={phase !== 'idle' || lowEnergy || skillCooldownMs > 0}
                  onClick={() => void handleLaunchOperation(skill)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1A2431] hover:bg-[#233142] disabled:opacity-45 disabled:cursor-not-allowed border border-[#324357] text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
                  {isActiveSkill
                    ? 'In Progress'
                    : skillCooldownMs > 0
                    ? `Cooldown (${Math.ceil(skillCooldownMs / 1000)}s)`
                    : lowEnergy
                    ? 'Low Energy'
                    : 'Launch Operation'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Persistent After-Action XP & Event Ledger */}
      {companionReceipts.length > 0 && (
        <div
          data-testid="operation-xp-ledger"
          className="pt-3 border-t border-[#222D3A] space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <h3 className="font-semibold text-[#CBD5E1] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              Completed Operations &amp; XP Receipts ({profile.name})
            </h3>
            <span className="font-mono text-[11px] text-[#8A9DB2] tabular-nums">
              Select a receipt for full event tally
            </span>
          </div>

          <div className="divide-y divide-[#1C2530] border border-[#222D3A] rounded-lg overflow-hidden bg-[#0D1219]">
            {companionReceipts.map((rec) => {
              const expanded = expandedReceiptId === rec.id;
              return (
                <div key={rec.id}>
                  <button
                    type="button"
                    onClick={() => setExpandedReceiptId(expanded ? null : rec.id)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#141C27] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F8FAFC] truncate">
                        {rec.skillName}{' '}
                        <span className="font-mono font-normal text-[#8A9DB2]">
                          · Grade {rec.grade} ({rec.outcome}) · {rec.timestamp}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9FB0C3] truncate mt-0.5">
                        {rec.workspaceEffectApplied || rec.decisionLabel}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono text-xs tabular-nums">
                      <span className="text-[#22C55E] font-semibold">+{rec.totalXp} XP</span>
                      <span className="text-[#F59E0B] text-[11px]">+{rec.bondGained} Bond</span>
                      {expanded ? (
                        <ChevronUp className="w-4 h-4 text-[#8A9DB2]" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#8A9DB2]" aria-hidden="true" />
                      )}
                    </div>
                  </button>

                  {expanded && (
                    <div className="px-4 pb-3.5 pt-2 bg-[#090D12] border-t border-[#1C2530] space-y-2.5 text-[11px]">
                      <div className="space-y-1">
                        {rec.events.map((ev) => (
                          <div key={ev.id} className="flex items-baseline justify-between gap-2">
                            <span className="text-[#CBD5E1]">
                              <strong className="text-[#F8FAFC]">{ev.title}:</strong> {ev.detail}
                            </span>
                            <span className="font-mono text-[#64748B] shrink-0">{ev.timestamp}</span>
                          </div>
                        ))}
                      </div>
                      <div className="pt-2 border-t border-[#1C2530] flex flex-wrap gap-x-4 gap-y-1 font-mono text-[#9FB0C3]">
                        {rec.xpBreakdown.map((l) => (
                          <span key={l.id} className={l.amount < 0 ? 'text-[#F59E0B]' : 'text-[#5EEAD4]'}>
                            {l.label}: {l.amount >= 0 ? `+${l.amount}` : l.amount}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
