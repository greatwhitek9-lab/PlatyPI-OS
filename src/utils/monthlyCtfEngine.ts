import type { CompanionId, EvolutionStageNumber } from '../data/seedData.ts';
import type { CyberDiscipline } from './cyberBondEngine.ts';

export type CtfCategory =
  | 'Crypto & Encoding'
  | 'Network & PCAP'
  | 'Web & AppSec'
  | 'DFIR & Logs'
  | 'Purple Boss';

export type CtfDifficulty = 'Rookie' | 'Operator' | 'Specialist' | 'Elite';

export interface MonthlyCtfChallenge {
  id: string;
  monthKey: string; // YYYY-MM
  category: CtfCategory;
  discipline: CyberDiscipline;
  difficulty: CtfDifficulty;
  title: string;
  briefing: string;
  artifactLabel: string;
  artifactContent: string;
  hint1: string;
  hint2: string;
  flag: string;
  xpReward: number;
  evolutionPointsReward: number;
  bondReward: number;
  iqReward: number;
  debrief: string;
  mitreOrOwaspRef: string;
}

export interface MonthlyCtfSeason {
  monthKey: string; // YYYY-MM
  year: number;
  monthIndex: number; // 0..11
  monthName: string;
  seasonCodeName: string;
  themeSummary: string;
  completionBonusXp: number;
  completionBonusEp: number;
  challenges: MonthlyCtfChallenge[];
}

export interface SolvedCtfRecord {
  challengeId: string;
  monthKey: string;
  companionId: CompanionId;
  solvedAt: string;
  xpAwarded: number;
  epAwarded: number;
  usedHint2: boolean;
}

export interface MonthlyCtfWorkspaceState {
  evolutionPoints: Record<CompanionId, number>;
  solvedByCompanion: Record<CompanionId, SolvedCtfRecord[]>;
  claimedMonthBonuses: Record<CompanionId, string[]>; // list of monthKeys claimed
  revealedHints: Record<string, 1 | 2>; // key: `${companionId}:${challengeId}`
}

export const PLATYPI_MONTHLY_CTF_STORAGE_KEY = 'platypi_monthly_ctf_state_v1';

const ALL_COMPANION_IDS: CompanionId[] = [
  'platygotchi',
  'koalagotchi',
  'gatorgotchi',
  'dingogotchi',
  'echidnagotchi',
  'wombatgotchi',
  'tassiegotchi',
];

export const STAGE_EVOLUTION_POINTS_THRESHOLD: Record<EvolutionStageNumber, number> = {
  1: 0,
  2: 60,
  3: 140,
  4: 240,
  5: 360,
  6: 500,
};

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

interface SeasonTemplate {
  codeName: string;
  themeSummary: string;
  cryptoWord: string;
  pcapDomain: string;
  pcapSecret: string;
  webRoleFlag: string;
  webEndpoint: string;
  dfirHost: string;
  dfirEventCode: string;
  dfirToken: string;
  bossMitre: string;
  bossSignal: string;
  bossWord: string;
}

const SEASON_TEMPLATES: SeasonTemplate[] = [
  {
    codeName: 'Operation Zero-Day Dawn',
    themeSummary: 'Kick off the year decoding beacon frames, JWT tokens, and Windows Event telemetry.',
    cryptoWord: 'DAWN_BEACON',
    pcapDomain: 'telemetry-jan.lab.local',
    pcapSecret: 'DNS_PULSE_01',
    webRoleFlag: 'BOLA_SCOPE_GUARD',
    webEndpoint: '/api/v1/reports/4092',
    dfirHost: 'ws-outback-01',
    dfirEventCode: '4688',
    dfirToken: 'AUDIT_TRAIL_JAN',
    bossMitre: 'T1558.003',
    bossSignal: 'TicketEncryptionType=0x17',
    bossWord: 'GMSA_SHIELD',
  },
  {
    codeName: 'Operation Red Dust Recon',
    themeSummary: 'Passive DNS, SPF/DMARC hygiene, and adversary kill-chain signals across the Outback.',
    cryptoWord: 'RED_DUST_OSINT',
    pcapDomain: 'mx-audit-feb.lab.local',
    pcapSecret: 'DMARC_REJECT_02',
    webRoleFlag: 'CORS_ORIGIN_LOCK',
    webEndpoint: '/api/v2/profiles/881',
    dfirHost: 'dc-redrock-02',
    dfirEventCode: '4769',
    dfirToken: 'TGS_WATCH_FEB',
    bossMitre: 'T1071.004',
    bossSignal: 'TXT_ENTROPY_HIGH',
    bossWord: 'DNS_HUNTER',
  },
  {
    codeName: 'Operation Packet Monsoon',
    themeSummary: 'Deep packet forensics, 802.11w PMF verification, and encrypted DNS hunting.',
    cryptoWord: 'MONSOON_PCAP',
    pcapDomain: 'wlan-mar.lab.local',
    pcapSecret: 'WPA3_PMF_REQ',
    webRoleFlag: 'CSP_NONCE_STRICT',
    webEndpoint: '/api/v1/search?q=test',
    dfirHost: 'gw-monsoon-03',
    dfirEventCode: '5156',
    dfirToken: 'FLOW_GUARD_MAR',
    bossMitre: 'T1059.001',
    bossSignal: 'SysmonID=1_WinwordToPS',
    bossWord: 'SCRIPT_BLOCK',
  },
  {
    codeName: 'Operation Signal Mirage',
    themeSummary: 'BLE GATT characteristic decoding, SSRF cloud metadata defense, and memory triage.',
    cryptoWord: 'MIRAGE_GATT',
    pcapDomain: 'ble-sync-apr.lab.local',
    pcapSecret: 'RPA_ROTATE_04',
    webRoleFlag: 'IMDSV2_EGRESS_OK',
    webEndpoint: '/api/preview?url=https://example.org',
    dfirHost: 'edge-mirage-04',
    dfirEventCode: '4104',
    dfirToken: 'MEM_CAPTURE_APR',
    bossMitre: 'T1021.002',
    bossSignal: 'SMB_Peer445_Denied',
    bossWord: 'LAPS_VAULT',
  },
  {
    codeName: 'Operation Cipher Outback',
    themeSummary: 'Applied cryptography, TLS certificate transparency checks, and Blue Team Sigma logic.',
    cryptoWord: 'OUTBACK_CIPHER',
    pcapDomain: 'ctlog-may.lab.local',
    pcapSecret: 'TLS13_SAN_CLEAN',
    webRoleFlag: 'HSTS_PRELOAD_ON',
    webEndpoint: '/api/v1/sessions/active',
    dfirHost: 'srv-cipher-05',
    dfirEventCode: '4624',
    dfirToken: 'LOGON_TYPE3_MAY',
    bossMitre: 'T1098',
    bossSignal: 'PrivilegedGroupDelta',
    bossWord: 'LEAST_PRIV',
  },
  {
    codeName: 'Operation Solstice Sentinel',
    themeSummary: 'Mid-year Purple Team gauntlet pairing authorized API pentesting with SIEM detection.',
    cryptoWord: 'SOLSTICE_KEY',
    pcapDomain: 'soc-jun.lab.local',
    pcapSecret: 'SIGMA_MATCH_06',
    webRoleFlag: 'JWT_AUD_VERIFIED',
    webEndpoint: '/api/v2/admin/audit',
    dfirHost: 'soc-solstice-06',
    dfirEventCode: '1102',
    dfirToken: 'LOG_INTEGRITY_JUN',
    bossMitre: 'T1070.001',
    bossSignal: 'SecurityLogCleared',
    bossWord: 'SIEM_FORWARD',
  },
  {
    codeName: 'Operation Kernel Winter',
    themeSummary: 'Firmware magic-byte triage, Linux forensic timelines, and container least-privilege.',
    cryptoWord: 'KERNEL_FROST',
    pcapDomain: 'fw-jul.lab.local',
    pcapSecret: 'ELF_MAGIC_7F45',
    webRoleFlag: 'COOKIE_HTTPONLY',
    webEndpoint: '/api/v1/auth/refresh',
    dfirHost: 'lin-kernel-07',
    dfirEventCode: 'SYSCALL_59',
    dfirToken: 'SHA256_CHAIN_JUL',
    bossMitre: 'T1547.001',
    bossSignal: 'RunKeyPersistenceCheck',
    bossWord: 'AUTORUN_LOCK',
  },
  {
    codeName: 'Operation Quantum Billabong',
    themeSummary: 'Post-quantum TLS awareness, RF spectrum inspection, and responsible CVSS triage.',
    cryptoWord: 'BILLABONG_RF',
    pcapDomain: 'sdr-aug.lab.local',
    pcapSecret: 'ADSB_1090_CLEAN',
    webRoleFlag: 'CVSS_TRIAGE_PRO',
    webEndpoint: '/api/v1/webhooks/verify',
    dfirHost: 'sdr-node-08',
    dfirEventCode: '5140',
    dfirToken: 'SHARE_AUDIT_AUG',
    bossMitre: 'T1190',
    bossSignal: 'WAF_InputSanitized',
    bossWord: 'PATCH_FIRST',
  },
  {
    codeName: 'Operation Purple Horizon',
    themeSummary: 'End-to-end Red-vs-Blue tabletop emulation, Sysmon lineage, and API rate limiting.',
    cryptoWord: 'PURPLE_HORIZON',
    pcapDomain: 'purple-sep.lab.local',
    pcapSecret: 'SYSMON_TREE_09',
    webRoleFlag: 'RATE_LIMIT_GUARD',
    webEndpoint: '/api/v1/tokens/issue',
    dfirHost: 'lab-horizon-09',
    dfirEventCode: '4625',
    dfirToken: 'LOCKOUT_SAFE_SEP',
    bossMitre: 'T1110.003',
    bossSignal: 'PasswordSprayVelocity',
    bossWord: 'MFA_FIDO2',
  },
  {
    codeName: 'Operation Shadow Lantern',
    themeSummary: 'Threat hunting in dark logs, unknown BLE tracker safety, and OWASP injection defense.',
    cryptoWord: 'LANTERN_HUNT',
    pcapDomain: 'hunt-oct.lab.local',
    pcapSecret: 'BEACON_DULT_10',
    webRoleFlag: 'PARAM_SQL_SAFE',
    webEndpoint: '/api/v1/orders/lookup',
    dfirHost: 'hunt-lantern-10',
    dfirEventCode: '7045',
    dfirToken: 'SERVICE_AUDIT_OCT',
    bossMitre: 'T1543.003',
    bossSignal: 'NewServiceInstalled',
    bossWord: 'SIGNED_SVC',
  },
  {
    codeName: 'Operation Iron Bastion',
    themeSummary: 'Hardening workstations, SBOM supply-chain integrity, and zero-trust VLAN boundaries.',
    cryptoWord: 'IRON_BASTION',
    pcapDomain: 'sbom-nov.lab.local',
    pcapSecret: 'SBOM_HASH_OK11',
    webRoleFlag: 'SSRF_ALLOWLIST',
    webEndpoint: '/api/v2/fetch/metadata',
    dfirHost: 'bastion-11',
    dfirEventCode: '4720',
    dfirToken: 'ACCOUNT_WATCH_NOV',
    bossMitre: 'T1136.001',
    bossSignal: 'LocalAccountCreated',
    bossWord: 'ZERO_TRUST',
  },
  {
    codeName: 'Operation Southern Cross Finals',
    themeSummary: 'Year-end championship CTF uniting Crypto, Wireshark, OWASP AppSec, DFIR, and Purple Boss.',
    cryptoWord: 'SOUTHERN_CROSS',
    pcapDomain: 'finals-dec.lab.local',
    pcapSecret: 'WPA3_DOH_LOCK12',
    webRoleFlag: 'ROE_ETHICAL_PRO',
    webEndpoint: '/api/v1/invoices/2026',
    dfirHost: 'citadel-dec-12',
    dfirEventCode: '4769',
    dfirToken: 'VOLATILITY_RAM_12',
    bossMitre: 'T1558.003',
    bossSignal: 'KerberosRC4Downgrade',
    bossWord: 'APEX_KAIJU',
  },
];

// Pure UTF-8 / ASCII safe Base64 & Hex encoders (works identically in browser and Node.js)
export function encodeBase64Ascii(input: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(input, 'utf8').toString('base64');
  }
  return btoa(unescape(encodeURIComponent(input)));
}

export function decodeBase64Safe(input: string): string {
  const cleaned = input.trim().replace(/\s+/g, '');
  if (!cleaned) return '';
  // Support Base64URL (used in JWTs)
  const normalized = cleaned.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  try {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(padded, 'base64').toString('utf8');
    }
    return decodeURIComponent(escape(atob(padded)));
  } catch {
    return 'Invalid Base64 input';
  }
}

export function encodeHexAscii(input: string): string {
  return Array.from(input)
    .map((ch) => ch.charCodeAt(0).toString(16).padStart(2, '0'))
    .join(' ');
}

export function decodeHexSafe(input: string): string {
  const hexOnly = input.replace(/[^0-9a-fA-F]/g, '');
  if (hexOnly.length < 2 || hexOnly.length % 2 !== 0) {
    return 'Enter valid even-length hex bytes (e.g. 50 4C 41 54 59)';
  }
  let out = '';
  for (let i = 0; i < hexOnly.length; i += 2) {
    out += String.fromCharCode(parseInt(hexOnly.slice(i, i + 2), 16));
  }
  return out;
}

export function applyCaesarShift(input: string, shift: number): string {
  const normShift = ((shift % 26) + 26) % 26;
  return input.replace(/[a-zA-Z]/g, (ch) => {
    const base = ch >= 'a' ? 97 : 65;
    return String.fromCharCode(((ch.charCodeAt(0) - base + normShift) % 26) + base);
  });
}

export function decodeJwtPayloadSafe(jwtToken: string): string {
  const parts = jwtToken.trim().split('.');
  if (parts.length < 2) return 'Paste a valid 3-part JWT (header.payload.signature)';
  const decoded = decodeBase64Safe(parts[1]);
  try {
    return JSON.stringify(JSON.parse(decoded), null, 2);
  } catch {
    return decoded;
  }
}

export function getActiveCtfMonthKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function parseMonthKey(monthKey: string): { year: number; monthIndex: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  }
  const year = Math.max(2024, Math.min(2099, Number(match[1])));
  const monthIndex = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return { year, monthIndex };
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const { year, monthIndex } = parseMonthKey(monthKey);
  const d = new Date(year, monthIndex + deltaMonths, 1);
  return getActiveCtfMonthKey(d);
}

export function getTimeUntilNextCtfDrop(now: Date = new Date()): {
  nextMonthKey: string;
  nextMonthLabel: string;
  days: number;
  hours: number;
  label: string;
} {
  const nextStart = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);
  const diffMs = Math.max(0, nextStart.getTime() - now.getTime());
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const nextMonthKey = getActiveCtfMonthKey(nextStart);
  const nextMonthLabel = `${MONTH_NAMES[nextStart.getMonth()]} ${nextStart.getFullYear()}`;
  return {
    nextMonthKey,
    nextMonthLabel,
    days,
    hours,
    label: `${days}d ${hours}h until ${nextMonthLabel} CTF Drop`,
  };
}

export function getMonthlyCtfSeason(monthKey: string): MonthlyCtfSeason {
  const { year, monthIndex } = parseMonthKey(monthKey);
  const canonicalKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const monthName = MONTH_NAMES[monthIndex];
  const tpl = SEASON_TEMPLATES[monthIndex];
  const shortYear = String(year).slice(-2);

  // 1. Crypto & Encoding (Base64 encoded flag)
  const cryptoFlag = `PLATYPI{${tpl.cryptoWord}_${shortYear}}`;
  const cryptoEncoded = encodeBase64Ascii(cryptoFlag);

  // 2. Network & PCAP Forensics (Hex encoded DNS TXT telemetry)
  const pcapFlag = `PLATYPI{${tpl.pcapSecret}_${shortYear}}`;
  const pcapHex = encodeHexAscii(pcapFlag);

  // 3. Web AppSec & Ethical Hacking (Real JWT payload inspection)
  const webFlag = `PLATYPI{${tpl.webRoleFlag}_${shortYear}}`;
  const jwtHeader = encodeBase64Ascii(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const jwtPayload = encodeBase64Ascii(
    JSON.stringify({
      sub: 'lab_auditor',
      scope: 'authorized-readonly',
      endpoint: tpl.webEndpoint,
      audit_flag: webFlag,
      owasp: 'API1-BOLA-GUARD',
    })
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const sampleJwt = `${jwtHeader}.${jwtPayload}.lab_sig_verify_only`;

  // 4. DFIR & Log Hunting (ROT13 obfuscated incident artifact inside log)
  const dfirFlag = `PLATYPI{${tpl.dfirToken}_${shortYear}}`;
  const dfirRot13 = applyCaesarShift(dfirFlag, 13);

  // 5. Purple Team Boss Flag (Two-layer Hex -> Base64 challenge combining Red & Blue)
  const bossFlag = `PLATYPI{${tpl.bossWord}_${shortYear}}`;
  const bossLayer1 = encodeBase64Ascii(bossFlag);
  const bossLayer2Hex = encodeHexAscii(bossLayer1);

  const challenges: MonthlyCtfChallenge[] = [
    {
      id: `ctf-${canonicalKey}-crypto`,
      monthKey: canonicalKey,
      category: 'Crypto & Encoding',
      discipline: 'ethical-hacker',
      difficulty: 'Rookie',
      title: `${monthName} Telemetry Beacon Decode`,
      briefing: `Your cyber pet intercepted a benign lab heartbeat packet encoded in Base64. Decode the payload using the built-in CTF Decoder below (or your terminal) to capture the flag.`,
      artifactLabel: 'Captured Base64 Heartbeat Payload',
      artifactContent: `SOURCE: platypi-beacon-${canonicalKey}\nENCODING: Base64 (RFC 4648)\nPAYLOAD:\n${cryptoEncoded}`,
      hint1: 'Notice the "=" padding or standard Base64 alphabet. Paste the PAYLOAD line into the Base64 Decoder tool below.',
      hint2: `Terminal command: echo "${cryptoEncoded}" | base64 -d`,
      flag: cryptoFlag,
      xpReward: 45,
      evolutionPointsReward: 15,
      bondReward: 3,
      iqReward: 22,
      debrief: 'Base64 is an encoding (not encryption!). Blue Teams routinely decode Base64 in PowerShell Event ID 4104 and HTTP headers during triage.',
      mitreOrOwaspRef: 'MITRE T1140 · Deobfuscate/Decode',
    },
    {
      id: `ctf-${canonicalKey}-pcap`,
      monthKey: canonicalKey,
      category: 'Network & PCAP',
      discipline: 'blue-team',
      difficulty: 'Operator',
      title: `Wireshark DNS TXT Hex Stream`,
      briefing: `A lab capture on ${tpl.pcapDomain} contains a suspicious DNS TXT response payload dumped as raw ASCII hex bytes. Reconstruct the hidden UTF-8 flag from the hex stream.`,
      artifactLabel: 'tshark DNS TXT Field Dump',
      artifactContent: `tshark -r ${canonicalKey}_dns.pcap -Y "dns.qry.name == \\"${tpl.pcapDomain}\\"" -T fields -e dns.txt\nHEX_BYTES:\n${pcapHex}`,
      hint1: 'Each two-character hex pair represents one ASCII byte (50 = "P", 4C = "L"...). Paste HEX_BYTES into the Hex → UTF-8 decoder below.',
      hint2: `Terminal command: echo "${pcapHex}" | xxd -r -p`,
      flag: pcapFlag,
      xpReward: 60,
      evolutionPointsReward: 20,
      bondReward: 4,
      iqReward: 28,
      debrief: 'DNS TXT records are frequently inspected by Blue Teams with tshark to catch covert telemetry or verify SPF/DMARC domain authentication posture.',
      mitreOrOwaspRef: 'MITRE T1071.004 · DNS Protocol Hunting',
    },
    {
      id: `ctf-${canonicalKey}-web`,
      monthKey: canonicalKey,
      category: 'Web & AppSec',
      discipline: 'ethical-hacker',
      difficulty: 'Operator',
      title: `Authorized API JWT Claim Audit`,
      briefing: `During an authorized staging audit of ${tpl.webEndpoint}, you captured a bearer JWT. Inspect the Base64URL-encoded JWT payload (middle segment) to extract the embedded audit flag.`,
      artifactLabel: 'HTTP Authorization Bearer Token (Staging Lab)',
      artifactContent: `GET ${tpl.webEndpoint} HTTP/1.1\nHost: staging.platypi-lab.local\nAuthorization: Bearer ${sampleJwt}`,
      hint1: 'A JWT has three dot-separated segments: header.payload.signature. JWT payloads are Base64URL-encoded JSON — never store secrets inside them!',
      hint2: 'Paste the full Bearer token (starting with eyJ...) into the JWT Payload Inspector tool below.',
      flag: webFlag,
      xpReward: 70,
      evolutionPointsReward: 25,
      bondReward: 4,
      iqReward: 32,
      debrief: 'JWT claims are readable by anyone holding the token unless encrypted (JWE). Always verify signatures, aud/iss claims, and object ownership server-side.',
      mitreOrOwaspRef: 'OWASP API1 / API2 · Broken Auth & BOLA',
    },
    {
      id: `ctf-${canonicalKey}-dfir`,
      monthKey: canonicalKey,
      category: 'DFIR & Logs',
      discipline: 'blue-team',
      difficulty: 'Specialist',
      title: `Incident Log ROT13 Artifact Recovery`,
      briefing: `While investigating host ${tpl.dfirHost} (Event ${tpl.dfirEventCode}), Wombatgotchi flagged a note obfuscated with a classic ROT13 Caesar cipher inside the forensic timeline. Recover the cleartext flag.`,
      artifactLabel: `Forensic Event Log (${tpl.dfirHost})`,
      artifactContent: `TIMESTAMP: ${canonicalKey}-14T09:42:11Z\nHOST: ${tpl.dfirHost} | EVENT_ID: ${tpl.dfirEventCode}\nNOTE_CIPHER: ROT13\nARTIFACT: ${dfirRot13}`,
      hint1: 'ROT13 shifts every English letter by 13 places (A↔N, P↔C). Digits and braces stay unchanged.',
      hint2: 'Paste the ARTIFACT string into the ROT13 Decoder tool below to reveal the PLATYPI{...} flag.',
      flag: dfirFlag,
      xpReward: 80,
      evolutionPointsReward: 30,
      bondReward: 5,
      iqReward: 36,
      debrief: 'Simple substitution ciphers like ROT13 appear in legacy registry UserAssist keys and quick evasion scripts — DFIR analysts decode them cleanly without modifying original evidence.',
      mitreOrOwaspRef: 'RFC 3227 · DFIR Timeline & Artifact Triage',
    },
    {
      id: `ctf-${canonicalKey}-boss`,
      monthKey: canonicalKey,
      category: 'Purple Boss',
      discipline: 'red-team',
      difficulty: 'Elite',
      title: `Purple Boss: ${tpl.bossMitre} Dual-Layer Signal`,
      briefing: `Final monthly boss challenge! An authorized Purple Team emulation (${tpl.bossMitre} · ${tpl.bossSignal}) wrapped its verification marker in TWO layers: first Base64, then ASCII Hex. Peel both layers to earn maximum XP & Evolution Points!`,
      artifactLabel: `Purple Team Telemetry Capsule (${tpl.bossMitre})`,
      artifactContent: `TECHNIQUE: ${tpl.bossMitre} (${tpl.bossSignal})\nLAYERS: Outer=Hex -> Inner=Base64\nCAPSULE:\n${bossLayer2Hex}`,
      hint1: 'Step 1: Decode CAPSULE using Hex → UTF-8 to get a Base64 string. Step 2: Paste that Base64 output into Base64 Decode.',
      hint2: `Intermediate Base64 string after Hex decode starts with "${bossLayer1.slice(0, 10)}...". Run Hex → UTF-8 first, then Base64 Decode!`,
      flag: bossFlag,
      xpReward: 110,
      evolutionPointsReward: 45,
      bondReward: 6,
      iqReward: 45,
      debrief: `Multi-layer encoding is common in Purple Team emulation tests (${tpl.bossMitre}). Pairing automated telemetry decoding with behavioral detections shuts down obfuscation reliably.`,
      mitreOrOwaspRef: `MITRE ATT&CK ${tpl.bossMitre}`,
    },
  ];

  return {
    monthKey: canonicalKey,
    year,
    monthIndex,
    monthName,
    seasonCodeName: tpl.codeName,
    themeSummary: tpl.themeSummary,
    completionBonusXp: 100,
    completionBonusEp: 50,
    challenges,
  };
}

export function getBrowsableCtfMonthKeys(now: Date = new Date()): Array<{
  monthKey: string;
  label: string;
  status: 'live' | 'archive' | 'upcoming';
}> {
  const liveKey = getActiveCtfMonthKey(now);
  const prev1 = shiftMonthKey(liveKey, -1);
  const prev2 = shiftMonthKey(liveKey, -2);
  const next1 = shiftMonthKey(liveKey, 1);

  const fmt = (key: string) => {
    const { year, monthIndex } = parseMonthKey(key);
    return `${MONTH_NAMES[monthIndex].slice(0, 3)} ${year}`;
  };

  return [
    { monthKey: liveKey, label: `${fmt(liveKey)} · Live`, status: 'live' },
    { monthKey: prev1, label: `${fmt(prev1)} · Archive`, status: 'archive' },
    { monthKey: prev2, label: `${fmt(prev2)} · Archive`, status: 'archive' },
    { monthKey: next1, label: `${fmt(next1)} · Next Drop`, status: 'upcoming' },
  ];
}

export function createInitialMonthlyCtfState(): MonthlyCtfWorkspaceState {
  return {
    evolutionPoints: {
      platygotchi: 0,
      koalagotchi: 0,
      gatorgotchi: 0,
      dingogotchi: 0,
      echidnagotchi: 0,
      wombatgotchi: 0,
      tassiegotchi: 0,
      cassogotchi: 0,
      netgotchi: 0,
    },
    solvedByCompanion: {
      platygotchi: [],
      koalagotchi: [],
      gatorgotchi: [],
      dingogotchi: [],
      echidnagotchi: [],
      wombatgotchi: [],
      tassiegotchi: [],
      cassogotchi: [],
      netgotchi: [],
    },
    claimedMonthBonuses: {
      platygotchi: [],
      koalagotchi: [],
      gatorgotchi: [],
      dingogotchi: [],
      echidnagotchi: [],
      wombatgotchi: [],
      tassiegotchi: [],
      cassogotchi: [],
      netgotchi: [],
    },
    revealedHints: {},
  };
}

export function normalizeMonthlyCtfState(raw: unknown): MonthlyCtfWorkspaceState {
  const defaults = createInitialMonthlyCtfState();
  if (!raw || typeof raw !== 'object') return defaults;
  const parsed = raw as Partial<MonthlyCtfWorkspaceState>;

  const evolutionPoints = { ...defaults.evolutionPoints };
  const solvedByCompanion = { ...defaults.solvedByCompanion };
  const claimedMonthBonuses = { ...defaults.claimedMonthBonuses };
  const revealedHints: Record<string, 1 | 2> = {};

  for (const id of ALL_COMPANION_IDS) {
    const ep = parsed.evolutionPoints?.[id];
    if (typeof ep === 'number' && Number.isFinite(ep)) {
      evolutionPoints[id] = Math.max(0, Math.floor(ep));
    }
    if (Array.isArray(parsed.solvedByCompanion?.[id])) {
      solvedByCompanion[id] = parsed.solvedByCompanion[id].filter(
        (r) => r && typeof r.challengeId === 'string' && typeof r.monthKey === 'string'
      );
    }
    if (Array.isArray(parsed.claimedMonthBonuses?.[id])) {
      claimedMonthBonuses[id] = Array.from(
        new Set(parsed.claimedMonthBonuses[id].filter((k) => typeof k === 'string'))
      );
    }
  }

  if (parsed.revealedHints && typeof parsed.revealedHints === 'object') {
    for (const [k, v] of Object.entries(parsed.revealedHints)) {
      if (v === 1 || v === 2) revealedHints[k] = v;
    }
  }

  return {
    evolutionPoints,
    solvedByCompanion,
    claimedMonthBonuses,
    revealedHints,
  };
}

export function verifyCtfFlagSubmission(params: {
  challenge: MonthlyCtfChallenge;
  submittedFlag: string;
  alreadySolved: boolean;
  usedHint2: boolean;
  bondIqBonusPercent: number;
}): {
  ok: boolean;
  alreadySolved?: boolean;
  feedback: string;
  xpAwarded: number;
  epAwarded: number;
  bondAwarded: number;
  iqAwarded: number;
} {
  const cleaned = params.submittedFlag.trim();
  if (!cleaned) {
    return {
      ok: false,
      feedback: 'Enter a flag in PLATYPI{...} format before submitting.',
      xpAwarded: 0,
      epAwarded: 0,
      bondAwarded: 0,
      iqAwarded: 0,
    };
  }

  const expectedUpper = params.challenge.flag.toUpperCase();
  const submittedUpper = cleaned.toUpperCase();
  const innerExpected = expectedUpper.replace(/^PLATYPI\{/, '').replace(/\}$/, '');

  if (submittedUpper === innerExpected && !submittedUpper.startsWith('PLATYPI{')) {
    return {
      ok: false,
      feedback: `You found the inner token! Wrap it cleanly as ${params.challenge.flag} to lock the capture.`,
      xpAwarded: 0,
      epAwarded: 0,
      bondAwarded: 0,
      iqAwarded: 0,
    };
  }

  if (submittedUpper !== expectedUpper) {
    return {
      ok: false,
      feedback: 'Flag mismatch — check your decoded output, casing, or use Hint 1 / Built-in Decoder below.',
      xpAwarded: 0,
      epAwarded: 0,
      bondAwarded: 0,
      iqAwarded: 0,
    };
  }

  if (params.alreadySolved) {
    return {
      ok: true,
      alreadySolved: true,
      feedback: 'Flag verified! Your companion has already claimed XP & Evolution Points for this monthly CTF.',
      xpAwarded: 0,
      epAwarded: 0,
      bondAwarded: 0,
      iqAwarded: 0,
    };
  }

  const bondMult = 1 + Math.max(0, params.bondIqBonusPercent) / 100;
  const hintFactor = params.usedHint2 ? 0.85 : 1;
  const xpAwarded = Math.round(params.challenge.xpReward * bondMult * hintFactor);
  const epAwarded = params.challenge.evolutionPointsReward; // Full Evolution Points always awarded!
  const iqAwarded = Math.round(params.challenge.iqReward * bondMult);
  const bondAwarded = params.challenge.bondReward;

  return {
    ok: true,
    alreadySolved: false,
    feedback: `FLAG CAPTURED! +${xpAwarded} XP · +${epAwarded} Evolution Points · +${iqAwarded} Cyber IQ · +${bondAwarded} Bond!`,
    xpAwarded,
    epAwarded,
    bondAwarded,
    iqAwarded,
  };
}
