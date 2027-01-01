import {
  type CaptureRecord,
  COMPANION_PROFILES,
  type CompanionId,
  type CompanionProfile,
  type DefenseChecklistItem,
  type DefenseEvent,
  DEFENSIVE_SCRIPT_TEMPLATES,
  type DefensiveTemplate,
  type EvolutionStageInfo,
  type ExportFormatSelection,
  type EvolutionStageNumber,
  GEAR_CATALOG,
  type GearSlot,
  type ProtocolCategory,
} from '../data/seedData.ts';
import type { CompanionVitals, SkillRunRecord } from './tamagotchiEngine.ts';
import type { DomainXpMap, OperationTallyReceipt } from './fieldOperationsEngine.ts';
import type {
  CyberpunkLayoutId,
  CyberpunkThemeId,
  GotchiAppearance,
} from './cyberpunkThemes.ts';
import type { CyberBondWorkspaceState } from './cyberBondEngine.ts';
import type { MonthlyCtfWorkspaceState } from './monthlyCtfEngine.ts';
import type { GotchiSquadWorkspaceState } from './gotchiSquadEngine.ts';

export interface LevelProgress {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
}

export interface CompanionStats {
  analysis: number;
  wireless: number;
  defense: number;
  powerRating: number;
}

export interface ExportBundleItem {
  filename: string;
  content: string;
  formatLabel: string;
}

export interface DecodedHexResult {
  utf8: string;
  decimal: number[];
  bitLength: number;
}

export interface TemplateMatchResult {
  status: 'matched' | 'defensive-redirect' | 'general';
  template?: DefensiveTemplate;
  notice?: string;
}

export interface DefenseReadiness {
  completedCount: number;
  totalCount: number;
  resolvedAlerts: number;
  openAlerts: number;
  percentComplete: number;
}

export interface WorkspaceBackupState {
  version: string;
  exportedAt: string;
  activeCompanion: CompanionId;
  companionXp: Record<CompanionId, number>;
  unlockedStages?: Record<CompanionId, EvolutionStageNumber>;
  equippedGear: Record<CompanionId, Record<GearSlot, string>>;
  appearances?: Record<CompanionId, GotchiAppearance>;
  themeId?: CyberpunkThemeId;
  layoutId?: CyberpunkLayoutId;
  vitals?: Record<CompanionId, CompanionVitals>;
  skillRuns?: SkillRunRecord[];
  successfulSkillCounts?: Record<CompanionId, number>;
  highGradeOpsCounts?: Record<CompanionId, number>;
  operationStreaks?: Record<CompanionId, number>;
  domainXp?: Record<CompanionId, DomainXpMap>;
  skillMastery?: Record<string, number>;
  operationReceipts?: OperationTallyReceipt[];
  lastSkillIds?: Record<CompanionId, string | null>;
  cooldowns?: Record<string, number>;
  rewardedKeys?: string[];
  captures: CaptureRecord[];
  checklist: DefenseChecklistItem[];
  events: DefenseEvent[];
  cyberBondState?: CyberBondWorkspaceState;
  monthlyCtfState?: MonthlyCtfWorkspaceState;
  gotchiSquadState?: GotchiSquadWorkspaceState;
}

const RESTRICTED_OFFENSIVE_TERMS = [
  'deauth',
  'mitm',
  'man in the middle',
  'spoof',
  'crack',
  'hashcat',
  'john the ripper',
  'brute force',
  'bruteforce',
  'exploit',
  'malicious payload',
  'exploit payload',
  'hijack',
  'steal',
  'skim',
  'evil twin',
  'phish',
  'ddos',
  'jammer',
  'jamming',
  'backdoor',
  'malware',
  'ransomware',
  'keylogger',
];

export function calculateLevelFromXp(xp: number): LevelProgress {
  let remaining = Math.max(0, Math.floor(xp));
  let level = 1;
  let nextLevelXp = 120;

  while (remaining >= nextLevelXp) {
    remaining -= nextLevelXp;
    level += 1;
    nextLevelXp = 120 + (level - 1) * 40;
  }

  const progressPercent = Math.round((remaining / nextLevelXp) * 100);
  return { level, currentLevelXp: remaining, nextLevelXp, progressPercent };
}

export function getEvolutionStage(
  profile: CompanionProfile,
  xp: number,
  unlockedStage?: EvolutionStageNumber
): {
  current: EvolutionStageInfo;
  next: EvolutionStageInfo | null;
  activeImage: string;
} {
  let current = profile.evolutionStages[0];

  if (typeof unlockedStage === 'number') {
    current =
      profile.evolutionStages.find((s) => s.stage === unlockedStage) ?? profile.evolutionStages[0];
  } else {
    const safeXp = Math.max(0, xp);
    for (const stage of profile.evolutionStages) {
      if (safeXp >= stage.minXp) {
        current = stage;
      }
    }
  }

  const next = profile.evolutionStages.find((s) => s.stage === current.stage + 1) ?? null;
  const activeImage =
    current.modelTier === 'kaiju'
      ? profile.kaijuImage
      : current.modelTier === 'apex'
      ? profile.apexImage
      : profile.baseImage;
  return { current, next, activeImage };
}

export function countEquippedTier2Gear(
  companionId: CompanionId,
  equipped: Record<GearSlot, string>
): number {
  const equippedIds = Object.values(equipped);
  let count = 0;
  for (const gearId of equippedIds) {
    const item = GEAR_CATALOG.find(
      (g) => g.id === gearId && g.companionId === companionId && g.tier >= 2
    );
    if (item) count += 1;
  }
  return count;
}

function computeDomainStatBonus(domainXpValue: number): number {
  let remaining = Math.max(0, Math.floor(domainXpValue));
  let level = 1;
  let nextLevelXp = 80;
  while (remaining >= nextLevelXp) {
    remaining -= nextLevelXp;
    level += 1;
    nextLevelXp = 80 + (level - 1) * 45;
  }
  return (level - 1) * 3;
}

export function computeCompanionStats(
  companionId: CompanionId,
  xp: number,
  equipped: Record<GearSlot, string>,
  unlockedStage?: EvolutionStageNumber,
  domainXp?: DomainXpMap
): CompanionStats {
  const profile = COMPANION_PROFILES.find((p) => p.id === companionId) ?? COMPANION_PROFILES[0];
  const { current } = getEvolutionStage(profile, xp, unlockedStage);
  const stageBonus = (current.stage - 1) * 9;

  let analysis = profile.baseStats.analysis + stageBonus;
  let wireless = profile.baseStats.wireless + stageBonus;
  let defense = profile.baseStats.defense + stageBonus;

  if (domainXp) {
    analysis += computeDomainStatBonus(domainXp.analysis);
    wireless += computeDomainStatBonus(domainXp.wireless);
    defense += computeDomainStatBonus(domainXp.defense);
  }

  const equippedIds = Object.values(equipped);
  for (const gearId of equippedIds) {
    const item = GEAR_CATALOG.find((g) => g.id === gearId && g.companionId === companionId);
    if (item) {
      analysis += item.statBonuses.analysis;
      wireless += item.statBonuses.wireless;
      defense += item.statBonuses.defense;
    }
  }

  return {
    analysis,
    wireless,
    defense,
    powerRating: analysis + wireless + defense,
  };
}

export function filterCaptures(
  captures: CaptureRecord[],
  protocol: ProtocolCategory | 'All',
  query: string
): CaptureRecord[] {
  const normalizedQuery = query.trim().toLowerCase();
  return captures.filter((cap) => {
    const matchesProtocol = protocol === 'All' || cap.protocol === protocol;
    if (!matchesProtocol) return false;
    if (!normalizedQuery) return true;
    return (
      cap.filename.toLowerCase().includes(normalizedQuery) ||
      cap.summary.toLowerCase().includes(normalizedQuery) ||
      cap.protocol.toLowerCase().includes(normalizedQuery) ||
      cap.sourceLabel.toLowerCase().includes(normalizedQuery) ||
      cap.frequency.toLowerCase().includes(normalizedQuery)
    );
  });
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeXmlValue(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function formatCaptureExport(
  captures: CaptureRecord[],
  formats: ExportFormatSelection
): ExportBundleItem[] {
  const outputs: ExportBundleItem[] = [];
  if (captures.length === 0) return outputs;

  if (formats.wiresharkFilter) {
    const lines = captures.map(
      (c) => `# ${c.folder}/${c.filename} (${c.protocol} @ ${c.frequency})\n${c.wiresharkFilter}`
    );
    outputs.push({
      filename: 'captures_wireshark_filters.txt',
      formatLabel: 'Wireshark Display Filters',
      content: lines.join('\n\n') + '\n',
    });
  }

  if (formats.kismetNetxml) {
    const startIso = new Date().toUTCString();
    const networkBlocks = captures
      .map((c, idx) => {
        const bssid = c.bssid || `02:50:4C:${String((idx >> 8) & 0xff).padStart(2, '0')}:${String(idx & 0xff).padStart(2, '0')}:01`;
        const essid = c.ssid || c.filename.replace(/\.(pcapng|pcap|cap)$/i, '');
        const ch = c.channel ?? 6;
        const rssi = c.rssiDbm ?? -54;
        const mhz = c.frequency.includes('5.') ? 5180 : c.frequency.includes('6.') ? 5975 : 2437;
        return [
          `  <wireless-network number="${idx + 1}" type="infrastructure" first-time="${escapeXmlValue(c.timestamp)}" last-time="${escapeXmlValue(c.timestamp)}">`,
          `    <SSID first-time="${escapeXmlValue(c.timestamp)}" last-time="${escapeXmlValue(c.timestamp)}">`,
          `      <type>Beacon</type>`,
          `      <essid cloaked="false">${escapeXmlValue(essid)}</essid>`,
          `      <encryption>${c.protocol === 'Wi-Fi' ? 'WPA+PSK' : escapeXmlValue(c.protocol)}</encryption>`,
          `    </SSID>`,
          `    <BSSID>${escapeXmlValue(bssid.toUpperCase())}</BSSID>`,
          `    <manuf>${escapeXmlValue(c.sourceLabel)}</manuf>`,
          `    <channel>${ch}</channel>`,
          `    <freqmhz>${mhz} 0</freqmhz>`,
          `    <packets>`,
          `      <total>${Math.max(1, Math.round(c.sizeBytes / 64))}</total>`,
          `      <data>${c.handshakeCount ?? 0}</data>`,
          `    </packets>`,
          `    <snr-info>`,
          `      <last_signal_dbm>${rssi}</last_signal_dbm>`,
          `      <max_signal_dbm>${rssi}</max_signal_dbm>`,
          `    </snr-info>`,
          `    <bsstimestamp>${escapeXmlValue(c.timestamp)}</bsstimestamp>`,
          `  </wireless-network>`,
        ].join('\n');
      })
      .join('\n');

    outputs.push({
      filename: 'captures_kismet.netxml',
      formatLabel: 'Kismet NetXML (.netxml)',
      content:
        `<?xml version="1.0" encoding="ISO-8859-1"?>\n` +
        `<!DOCTYPE detection-run SYSTEM "http://kismetwireless.net/kismet-3.1.0.dtd">\n` +
        `<detection-run kismet-version="PlatyPi-OS-1.1" start-time="${escapeXmlValue(startIso)}">\n` +
        `${networkBlocks}\n` +
        `</detection-run>\n`,
    });
  }

  if (formats.wigleCsv) {
    const preHeader =
      'WigleWifi-1.4,appRelease=PlatyPiOS1.1,model=Platygotchi,release=1.1,device=PlatyPi-Node,display=Web,board=Pi5,brand=PlatyPi';
    const colHeader =
      'MAC,SSID,AuthMode,FirstSeen,Channel,RSSI,CurrentLatitude,CurrentLongitude,AltitudeMeters,AccuracyMeters,Type';
    const rows = captures.map((c, idx) => {
      const mac = (c.bssid || `02:50:4C:00:${String(idx & 0xff).padStart(2, '0')}:01`).toUpperCase();
      const ssid = c.ssid || c.filename.replace(/\.(pcapng|pcap|cap)$/i, '');
      const auth =
        c.protocol === 'BLE'
          ? '[BLE]'
          : c.protocol === 'Wi-Fi'
          ? '[WPA2-PSK-CCMP][ESS]'
          : `[${c.protocol}]`;
      const ch = c.channel ?? (c.protocol === 'BLE' ? 37 : 6);
      const rssi = c.rssiDbm ?? -56;
      const type = c.protocol === 'BLE' ? 'BLE' : 'WIFI';
      return [mac, ssid, auth, c.timestamp, ch, rssi, '0.000000', '0.000000', '0', '0', type]
        .map(escapeCsvCell)
        .join(',');
    });
    outputs.push({
      filename: 'captures_wigle.wigle.csv',
      formatLabel: 'WiGLE Wardrive CSV (.wigle.csv)',
      content: [preHeader, colHeader, ...rows].join('\n') + '\n',
    });
  }

  if (formats.jsonLog) {
    outputs.push({
      filename: 'captures_structured_log.json',
      formatLabel: 'Structured JSON Log',
      content: JSON.stringify(
        {
          folder: '/captures',
          count: captures.length,
          records: captures,
        },
        null,
        2
      ),
    });
  }

  if (formats.csvTable) {
    const header = ['Filename', 'Folder', 'Protocol', 'Frequency', 'SizeBytes', 'Timestamp', 'Summary'].join(',');
    const rows = captures.map((c) =>
      [c.filename, c.folder, c.protocol, c.frequency, c.sizeBytes, c.timestamp, c.summary]
        .map(escapeCsvCell)
        .join(',')
    );
    outputs.push({
      filename: 'captures_inventory.csv',
      formatLabel: 'CSV Table',
      content: [header, ...rows].join('\n') + '\n',
    });
  }

  if (formats.studyReport) {
    const sections = captures.map(
      (c) =>
        `## ${c.filename}\n- Folder: \`${c.folder}\`\n- Protocol: ${c.protocol} (${c.frequency})\n- Source: ${c.sourceLabel}\n- Handshakes: ${c.handshakeCount ?? 0}\n- Frame: \`${c.framePreview}\`\n- Filter: \`${c.wiresharkFilter}\`\n- Notes: ${c.educationalNotes}`
    );
    outputs.push({
      filename: 'captures_study_report.md',
      formatLabel: 'Pentest Findings Report (.md)',
      content: `# PlatyPi Captures & Pentest Audit Report\n\n${sections.join('\n\n')}\n`,
    });
  }

  return outputs;
}

export function decodeHexToUtf8AndDecimal(hex: string): DecodedHexResult {
  const tokens = hex
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => t.replace(/^0x/i, ''));

  const bytes: number[] = [];
  for (const token of tokens) {
    const parsed = Number.parseInt(token, 16);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 255) {
      bytes.push(parsed);
    }
  }

  const printable = bytes
    .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
    .join('');

  return {
    utf8: printable || '(empty)',
    decimal: bytes,
    bitLength: bytes.length * 8,
  };
}

export function containsRestrictedOffensiveIntent(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  return RESTRICTED_OFFENSIVE_TERMS.some((term) => lower.includes(term));
}

export function matchDefensiveTemplate(prompt: string): TemplateMatchResult {
  const trimmed = prompt.trim();
  if (!trimmed) {
    return { status: 'general', notice: 'Enter a defensive networking or hardening goal to build a script.' };
  }

  if (containsRestrictedOffensiveIntent(trimmed)) {
    return {
      status: 'defensive-redirect',
      template: DEFENSIVE_SCRIPT_TEMPLATES[0],
      notice:
        'PlatyPi is strictly defensive and educational. Instead of offensive actions, here is a safe local hardening audit you can run on your own machine.',
    };
  }

  const lower = trimmed.toLowerCase();
  let bestTemplate: DefensiveTemplate | undefined;
  let bestScore = 0;

  for (const tpl of DEFENSIVE_SCRIPT_TEMPLATES) {
    const score = tpl.keywords.reduce((acc, kw) => (lower.includes(kw) ? acc + 1 : acc), 0);
    if (score > bestScore) {
      bestScore = score;
      bestTemplate = tpl;
    }
  }

  if (bestTemplate) {
    return { status: 'matched', template: bestTemplate };
  }

  return {
    status: 'general',
    template: DEFENSIVE_SCRIPT_TEMPLATES[1],
    notice: 'Showing our general Wi-Fi & interface diagnostic template. Ask the Gemini Defensive Assistant for custom read-only guidance.',
  };
}

export function computeDefenseReadiness(
  checklist: DefenseChecklistItem[],
  events: DefenseEvent[]
): DefenseReadiness {
  const totalCount = checklist.length;
  const completedCount = checklist.filter((item) => item.completed).length;
  const openAlerts = events.filter((e) => !e.resolved && e.severity !== 'Nominal').length;
  const resolvedAlerts = events.filter((e) => e.resolved).length;
  const percentComplete = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);
  return { completedCount, totalCount, resolvedAlerts, openAlerts, percentComplete };
}

export function serializeWorkspaceBackup(state: WorkspaceBackupState): string {
  return JSON.stringify(state, null, 2);
}

export function parseWorkspaceBackup(
  raw: string
): { ok: true; data: WorkspaceBackupState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Partial<WorkspaceBackupState>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.activeCompanion ||
      !Array.isArray(parsed.captures) ||
      !Array.isArray(parsed.checklist) ||
      !Array.isArray(parsed.events) ||
      !parsed.companionXp
    ) {
      return { ok: false, error: 'Invalid PlatyPi backup file structure.' };
    }
    return { ok: true, data: parsed as WorkspaceBackupState };
  } catch {
    return { ok: false, error: 'Could not parse backup JSON. Please choose a valid PlatyPi snapshot.' };
  }
}
