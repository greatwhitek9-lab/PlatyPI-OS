import { CompanionId } from '../data/seedData';

export type TrainingPlayMode = 'cooperative' | 'competitive';

export type TrainingScenarioCategory =
  | 'rogue-ap'
  | 'synthetic-pcap'
  | 'spoofing-indicators'
  | 'defensive-alerts'
  | 'incident-response';

export interface TrainingOperator {
  id: 'operator-a' | 'operator-b';
  callsign: string;
  companionId: CompanionId;
  consentChecked: boolean;
  optedIn: boolean;
  optedInAt: string | null;
  score: number;
  correctCount: number;
}

export interface TrainingEvidenceRow {
  label: string;
  value: string;
  flag?: 'normal' | 'indicator';
}

export interface TrainingOption {
  id: string;
  label: string;
  rationale: string;
  isCorrect: boolean;
  points: number;
}

export interface TrainingScenario {
  id: string;
  category: TrainingScenarioCategory;
  categoryLabel: string;
  title: string;
  briefing: string;
  evidenceTitle: string;
  evidenceRows: TrainingEvidenceRow[];
  question: string;
  options: TrainingOption[];
}

export interface TrainingLogEntry {
  id: string;
  timestampIso: string;
  actor: 'SYSTEM' | 'OPERATOR-A' | 'OPERATOR-B';
  level: 'info' | 'consent' | 'result' | 'stop';
  message: string;
}

export interface TrainingSessionState {
  sessionCode: string;
  mode: TrainingPlayMode;
  status: 'consent' | 'active' | 'completed' | 'stopped';
  operatorA: TrainingOperator;
  operatorB: TrainingOperator;
  currentScenarioIndex: number;
  answeredByA: string | null;
  answeredByB: string | null;
  logs: TrainingLogEntry[];
}

export const TRAINING_SCENARIOS: TrainingScenario[] = [
  {
    id: 'scen-rogue-ap',
    category: 'rogue-ap',
    categoryLabel: 'Rogue AP Identification',
    title: 'Detecting a Simulated Evil-Twin Beacon',
    briefing:
      'Review the synthetic passive Wi-Fi beacon capture collected on Channel 6 and Channel 149 around the Sydney Harbour training lab. Identify which access point exhibits rogue AP indicators.',
    evidenceTitle: 'Synthetic Beacon Telemetry Table',
    evidenceRows: [
      { label: 'AP-01 · HarbourCorp-Staff', value: 'BSSID D4:6E:0E:84:12:A1 · CH 149 (5 GHz) · WPA3-Enterprise · PMF Required · -52 dBm', flag: 'normal' },
      { label: 'AP-02 · HarbourCorp-Staff', value: 'BSSID 02:9F:44:10:01:FE (Locally Administered) · CH 6 (2.4 GHz) · Open / No Encryption · -34 dBm', flag: 'indicator' },
      { label: 'AP-03 · HarbourCorp-Guest', value: 'BSSID D4:6E:0E:84:12:A2 · CH 36 (5 GHz) · WPA2-AES · Vendor Ubiquiti · -58 dBm', flag: 'normal' },
    ],
    question: 'Which finding confirms AP-02 as the simulated rogue access point?',
    options: [
      {
        id: 'opt-rogue-correct',
        label: 'AP-02 duplicates the corporate SSID with a locally-administered MAC, downgraded Open auth, and anomalous -34 dBm signal on 2.4 GHz.',
        rationale: 'Correct! Legitimate corporate SSIDs match approved OUI prefixes, enforce WPA3/PMF, and do not suddenly broadcast Open on a mismatched band.',
        isCorrect: true,
        points: 100,
      },
      {
        id: 'opt-rogue-wrong1',
        label: 'AP-01 is rogue because 5 GHz Channel 149 requires Protected Management Frames.',
        rationale: 'PMF (802.11w) is a mandatory defensive hardening feature of WPA3, not a rogue indicator.',
        isCorrect: false,
        points: 15,
      },
      {
        id: 'opt-rogue-wrong2',
        label: 'AP-03 is rogue because its BSSID differs by one hex digit from AP-01.',
        rationale: 'Sequential BSSID suffixes on the same enterprise OUI are normal for multi-SSID access points.',
        isCorrect: false,
        points: 15,
      },
    ],
  },
  {
    id: 'scen-synthetic-pcap',
    category: 'synthetic-pcap',
    categoryLabel: 'Synthetic PCAP Analysis',
    title: 'Inspecting an 802.11 Management Frame Burst',
    briefing:
      'Analyze this synthetic Wireshark summary exported from a receive-only external USB adapter in monitor mode.',
    evidenceTitle: 'Synthetic PCAP Frame Summary',
    evidenceRows: [
      { label: 'Filter Applied', value: 'wlan.fc.type == 0 && (wlan.fc.type_subtype == 0x0c || wlan.fc.type_subtype == 0x0a)' },
      { label: 'Burst Rate', value: '142 management disassociation frames in 1.8 seconds targeting broadcast ff:ff:ff:ff:ff:ff', flag: 'indicator' },
      { label: 'PMF / 802.11w Status', value: 'Station interfaces report Management Frame Protection: Disabled on legacy VLAN', flag: 'indicator' },
    ],
    question: 'What is the correct defensive interpretation and remediation from this synthetic PCAP?',
    options: [
      {
        id: 'opt-pcap-wrong1',
        label: 'Normal roaming handoff traffic; lower router transmit power to ignore it.',
        rationale: '142 broadcast disassociation frames in 1.8 seconds is abnormal and not standard roaming.',
        isCorrect: false,
        points: 15,
      },
      {
        id: 'opt-pcap-correct',
        label: 'Abnormal unprotected management-frame flood; enable WPA3-SAE / 802.11w PMF and log the capture for wireless IDS alerting.',
        rationale: 'Correct! Enforcing 802.11w Protected Management Frames cryptographically protects clients from forged disassociation frames.',
        isCorrect: true,
        points: 100,
      },
      {
        id: 'opt-pcap-wrong2',
        label: 'Switch all clients to WEP encryption to hide management headers.',
        rationale: 'WEP is deprecated and broken; WPA3-SAE with PMF is the modern standard.',
        isCorrect: false,
        points: 10,
      },
    ],
  },
  {
    id: 'scen-spoofing',
    category: 'spoofing-indicators',
    categoryLabel: 'Spoofing Indicator Detection',
    title: 'Evaluating Synthetic BLE & ARP Identity Anomalies',
    briefing:
      'Compare the local LAN ARP cache and passive BLE advertising log from the synthetic training feed.',
    evidenceTitle: 'Synthetic Identity Telemetry',
    evidenceRows: [
      { label: 'Gateway IP 192.168.10.1', value: 'MAC changed twice in 45s (aa:bb:cc:11:22:33 -> de:ad:be:ef:00:09) while original switch port stayed up', flag: 'indicator' },
      { label: 'BLE Beacon 0xFD6F', value: 'Signal persisted at -58 dBm across 3 separate training checkpoints over 22 minutes', flag: 'indicator' },
      { label: 'DNS Resolver', value: 'TLS 1.3 DoH certificate fingerprint verified cleanly against pinned root', flag: 'normal' },
    ],
    question: 'Which paired defensive response addresses both spoofing indicators accurately?',
    options: [
      {
        id: 'opt-spoof-correct',
        label: 'Flag the duplicate gateway MAC for Dynamic ARP Inspection review and run OS Unknown Tracker Alerts to verify the persistent BLE beacon.',
        rationale: 'Correct! Rapid gateway MAC oscillation points to ARP spoofing risk, while persistent cross-location BLE beacons warrant built-in OS tracker verification.',
        isCorrect: true,
        points: 100,
      },
      {
        id: 'opt-spoof-wrong1',
        label: 'Disable DNS-over-HTTPS because TLS 1.3 hides ARP packets.',
        rationale: 'DoH protects DNS privacy and is unrelated to Layer 2 ARP table changes.',
        isCorrect: false,
        points: 10,
      },
      {
        id: 'opt-spoof-wrong2',
        label: 'Ignore the gateway MAC change since Ethernet gateways rotate MACs every minute.',
        rationale: 'Default gateway routers maintain a static burned-in or VRRP MAC address unless failing over.',
        isCorrect: false,
        points: 15,
      },
    ],
  },
  {
    id: 'scen-alerts',
    category: 'defensive-alerts',
    categoryLabel: 'Defensive Alert Configuration',
    title: 'Tuning Passive Wireless IDS Alert Thresholds',
    briefing:
      'You are configuring Gatorgotchi alert policies for a busy public co-working floor. Choose the alert rule that catches real threats without drowning operators in false positives.',
    evidenceTitle: 'Proposed Alert Rule Matrix',
    evidenceRows: [
      { label: 'Rule Alpha', value: 'Alert on ANY single probe request frame from any smartphone.' },
      { label: 'Rule Bravo', value: 'Alert when an approved corporate SSID appears on an unauthorized BSSID/OUI, OR when deauth/disassoc rate exceeds 25 frames/sec.', flag: 'indicator' },
      { label: 'Rule Charlie', value: 'Disable all wireless logging to save USB storage space.' },
    ],
    question: 'Which alert policy provides high-signal defensive visibility?',
    options: [
      {
        id: 'opt-alert-wrong1',
        label: 'Rule Alpha — alert on every single probe request.',
        rationale: 'Every mobile device sends frequent probe requests; this causes severe alert fatigue.',
        isCorrect: false,
        points: 15,
      },
      {
        id: 'opt-alert-correct',
        label: 'Rule Bravo — baseline approved corporate BSSIDs and threshold management-frame spikes.',
        rationale: 'Correct! Baselining authorized BSSIDs + rate-thresholding management frames delivers actionable, low-noise defensive alerts.',
        isCorrect: true,
        points: 100,
      },
      {
        id: 'opt-alert-wrong2',
        label: 'Rule Charlie — disable wireless logging completely.',
        rationale: 'Turning off telemetry removes forensic visibility during an incident.',
        isCorrect: false,
        points: 10,
      },
    ],
  },
  {
    id: 'scen-ir',
    category: 'incident-response',
    categoryLabel: 'Incident-Response Decision',
    title: 'Containment & Evidence Preservation Under Pressure',
    briefing:
      'A workstation in the training scenario briefly associated with a simulated unencrypted look-alike Wi-Fi network. Decide the proper incident-response sequence.',
    evidenceTitle: 'Synthetic Incident Context',
    evidenceRows: [
      { label: 'Affected Host', value: 'Portable Workstation #04 (Windows 11, Defender + Firewall active)' },
      { label: 'Observed Exposure', value: 'Associated for 40 seconds; browser attempted HTTPS connections only' },
      { label: 'Available Evidence', value: 'Receive-only USB PCAP log + Windows Event Viewer WLAN-AutoConfig logs' },
    ],
    question: 'What is the best-practice defensive incident-response sequence?',
    options: [
      {
        id: 'opt-ir-correct',
        label: 'Disconnect the host from the untrusted SSID, forget the profile, preserve WLAN & PCAP logs, verify TLS/session integrity, and rotate any exposed tokens.',
        rationale: 'Correct! Clean containment, profile removal, evidence preservation, and targeted credential hygiene follow NIST incident-response guidance.',
        isCorrect: true,
        points: 100,
      },
      {
        id: 'opt-ir-wrong1',
        label: 'Attempt to disconnect the rogue access point by transmitting counter-frames.',
        rationale: 'Counter-transmitting frames is unsafe and unauthorized; always isolate your own endpoints and follow defensive escalation.',
        isCorrect: false,
        points: 0,
      },
      {
        id: 'opt-ir-wrong2',
        label: 'Wipe the WLAN logs immediately so the alert clears from the dashboard.',
        rationale: 'Deleting logs destroys forensic evidence needed to verify what happened.',
        isCorrect: false,
        points: 10,
      },
    ],
  },
];

export function generateSessionCode(seedNumber = Date.now()): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const a = letters[seedNumber % letters.length];
  const b = letters[Math.floor(seedNumber / 7) % letters.length];
  const num = String((seedNumber % 9000) + 1000);
  return `GD-${a}${b}-${num}`;
}

export function createInitialTrainingState(
  mode: TrainingPlayMode = 'cooperative',
  seedNumber = 2026
): TrainingSessionState {
  const code = generateSessionCode(seedNumber);
  return {
    sessionCode: code,
    mode,
    status: 'consent',
    operatorA: {
      id: 'operator-a',
      callsign: 'Operator-Alpha',
      companionId: 'gatorgotchi',
      consentChecked: false,
      optedIn: false,
      optedInAt: null,
      score: 0,
      correctCount: 0,
    },
    operatorB: {
      id: 'operator-b',
      callsign: 'Operator-Bravo',
      companionId: 'platygotchi',
      consentChecked: false,
      optedIn: false,
      optedInAt: null,
      score: 0,
      correctCount: 0,
    },
    currentScenarioIndex: 0,
    answeredByA: null,
    answeredByB: null,
    logs: [
      {
        id: `log-init-${seedNumber}`,
        timestampIso: new Date().toISOString(),
        actor: 'SYSTEM',
        level: 'info',
        message: `Training room ${code} created (${mode}). Waiting for explicit opt-in from both operators.`,
      },
    ],
  };
}

export function canStartTrainingSession(state: TrainingSessionState): {
  allowed: boolean;
  reason?: string;
} {
  if (!state.operatorA.callsign.trim() || !state.operatorB.callsign.trim()) {
    return { allowed: false, reason: 'Both participants must enter a callsign.' };
  }
  if (!state.operatorA.consentChecked || !state.operatorA.optedIn) {
    return { allowed: false, reason: `${state.operatorA.callsign} has not explicitly opted in.` };
  }
  if (!state.operatorB.consentChecked || !state.operatorB.optedIn) {
    return { allowed: false, reason: `${state.operatorB.callsign} has not explicitly opted in.` };
  }
  return { allowed: true };
}

export function confirmOperatorOptIn(
  state: TrainingSessionState,
  operatorId: 'operator-a' | 'operator-b',
  nowIso = new Date().toISOString()
): TrainingSessionState {
  const key = operatorId === 'operator-a' ? 'operatorA' : 'operatorB';
  const target = state[key];
  if (!target.consentChecked || !target.callsign.trim()) {
    return state;
  }

  const nextOp: TrainingOperator = {
    ...target,
    optedIn: true,
    optedInAt: nowIso,
  };

  return {
    ...state,
    [key]: nextOp,
    logs: [
      {
        id: `log-optin-${operatorId}-${Date.now()}`,
        timestampIso: nowIso,
        actor: operatorId === 'operator-a' ? 'OPERATOR-A' : 'OPERATOR-B',
        level: 'consent',
        message: `${nextOp.callsign} explicitly opted in to synthetic defensive training (${state.mode}).`,
      },
      ...state.logs,
    ],
  };
}

export function startTrainingSession(
  state: TrainingSessionState,
  nowIso = new Date().toISOString()
): TrainingSessionState {
  const gate = canStartTrainingSession(state);
  if (!gate.allowed) return state;

  return {
    ...state,
    status: 'active',
    currentScenarioIndex: 0,
    answeredByA: null,
    answeredByB: null,
    logs: [
      {
        id: `log-start-${Date.now()}`,
        timestampIso: nowIso,
        actor: 'SYSTEM',
        level: 'consent',
        message: `Mutual opt-in verified (${state.operatorA.callsign} + ${state.operatorB.callsign}). Starting ${state.mode} defensive training.`,
      },
      ...state.logs,
    ],
  };
}

export function submitOperatorAnswer(
  state: TrainingSessionState,
  operatorId: 'operator-a' | 'operator-b',
  optionId: string,
  nowIso = new Date().toISOString()
): TrainingSessionState {
  if (state.status !== 'active') return state;
  const scenario = TRAINING_SCENARIOS[state.currentScenarioIndex];
  if (!scenario) return state;

  const option = scenario.options.find((o) => o.id === optionId);
  if (!option) return state;

  if (operatorId === 'operator-a' && state.answeredByA) return state;
  if (operatorId === 'operator-b' && state.answeredByB) return state;

  const isA = operatorId === 'operator-a';
  const op = isA ? state.operatorA : state.operatorB;
  const updatedOp: TrainingOperator = {
    ...op,
    score: op.score + option.points,
    correctCount: op.correctCount + (option.isCorrect ? 1 : 0),
  };

  const nextLog: TrainingLogEntry = {
    id: `log-ans-${operatorId}-${scenario.id}-${Date.now()}`,
    timestampIso: nowIso,
    actor: isA ? 'OPERATOR-A' : 'OPERATOR-B',
    level: 'result',
    message: `${op.callsign} answered "${scenario.categoryLabel}": ${
      option.isCorrect ? 'VERIFIED CORRECT' : 'NEEDS REVIEW'
    } (+${option.points} pts).`,
  };

  return {
    ...state,
    operatorA: isA ? updatedOp : state.operatorA,
    operatorB: isA ? state.operatorB : updatedOp,
    answeredByA: isA ? optionId : state.answeredByA,
    answeredByB: isA ? state.answeredByB : optionId,
    logs: [nextLog, ...state.logs],
  };
}

export function advanceTrainingScenario(
  state: TrainingSessionState,
  nowIso = new Date().toISOString()
): TrainingSessionState {
  if (state.status !== 'active') return state;
  if (!state.answeredByA || !state.answeredByB) return state;

  const nextIndex = state.currentScenarioIndex + 1;
  if (nextIndex >= TRAINING_SCENARIOS.length) {
    const combined = state.operatorA.score + state.operatorB.score;
    return {
      ...state,
      status: 'completed',
      logs: [
        {
          id: `log-complete-${Date.now()}`,
          timestampIso: nowIso,
          actor: 'SYSTEM',
          level: 'result',
          message: `Session ${state.sessionCode} completed. Combined score: ${combined} pts (${state.operatorA.callsign}: ${state.operatorA.score}, ${state.operatorB.callsign}: ${state.operatorB.score}).`,
        },
        ...state.logs,
      ],
    };
  }

  return {
    ...state,
    currentScenarioIndex: nextIndex,
    answeredByA: null,
    answeredByB: null,
    logs: [
      {
        id: `log-next-${nextIndex}-${Date.now()}`,
        timestampIso: nowIso,
        actor: 'SYSTEM',
        level: 'info',
        message: `Advanced to Scenario ${nextIndex + 1}/${TRAINING_SCENARIOS.length}: ${TRAINING_SCENARIOS[nextIndex].title}.`,
      },
      ...state.logs,
    ],
  };
}

/**
 * Immediate emergency stop control: halts the session instantly, revokes active opt-ins, and records an audit event.
 */
export function triggerImmediateStop(
  state: TrainingSessionState,
  triggeredBy: string,
  nowIso = new Date().toISOString()
): TrainingSessionState {
  return {
    ...state,
    status: 'stopped',
    answeredByA: null,
    answeredByB: null,
    operatorA: { ...state.operatorA, consentChecked: false, optedIn: false, optedInAt: null },
    operatorB: { ...state.operatorB, consentChecked: false, optedIn: false, optedInAt: null },
    logs: [
      {
        id: `log-stop-${Date.now()}`,
        timestampIso: nowIso,
        actor: 'SYSTEM',
        level: 'stop',
        message: `IMMEDIATE STOP triggered by ${triggeredBy}. Session halted cleanly and mutual consent reset.`,
      },
      ...state.logs,
    ],
  };
}

export function serializeTrainingAuditLog(state: TrainingSessionState): string {
  return JSON.stringify(
    {
      schema: 'platypi.training-audit.v1',
      sessionCode: state.sessionCode,
      mode: state.mode,
      status: state.status,
      participants: [
        {
          callsign: state.operatorA.callsign,
          companion: state.operatorA.companionId,
          score: state.operatorA.score,
          correctCount: state.operatorA.correctCount,
        },
        {
          callsign: state.operatorB.callsign,
          companion: state.operatorB.companionId,
          score: state.operatorB.score,
          correctCount: state.operatorB.correctCount,
        },
      ],
      logs: [...state.logs].reverse(),
    },
    null,
    2
  );
}
