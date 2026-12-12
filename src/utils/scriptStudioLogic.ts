import { containsRestrictedOffensiveIntent } from './workbenchLogic.ts';

export type StudioTargetLanguage = 'DuckyScript' | 'GS' | 'PowerShell' | 'Bash' | 'JSON';

export interface StudioRecipe {
  id: string;
  title: string;
  keywords: string[];
  summary: string;
  duckyScript: string;
  gsScript: string;
  powerShell: string;
  bashScript: string;
  jsonPayload: string;
  windowsTestNotes: string[];
}

export interface ShellMismatchDiagnosis {
  shellTarget: 'powershell-windows' | 'bash-posix' | 'wireshark-display-filter' | 'neutral';
  requiresWindowsPowerShell: boolean;
  isWiresharkFilter: boolean;
  clippedWiresharkPrefix: boolean;
  termuxDetected: boolean;
  clippedFirstChar: boolean;
  repairedCommand: string;
  bashAlternative: string;
  tsharkAlternative: string;
  summary: string;
}

export interface SimulationStep {
  lineNumber: number;
  rawLine: string;
  action: string;
  durationMs: number;
  status: 'ok' | 'warning' | 'blocked';
  detail: string;
}

export interface ScriptSimulationResult {
  language: StudioTargetLanguage;
  safeToTestLocally: boolean;
  totalLines: number;
  executableSteps: number;
  estimatedDurationMs: number;
  effectivenessScore: number;
  safetyFindings: string[];
  syntaxWarnings: string[];
  steps: SimulationStep[];
  simulatedConsoleOutput: string[];
}

const UNSAFE_SCRIPT_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(iex|invoke-expression)\b/i, reason: 'Dynamic expression evaluation (Invoke-Expression / IEX) is blocked.' },
  { pattern: /\b(encodedcommand|-enc\b|-e\s+[a-z0-9+/=]{16,})/i, reason: 'Obfuscated Base64 EncodedCommand execution is blocked.' },
  { pattern: /\b(downloadstring|downloadfile|invoke-webrequest.+\|\s*iex)/i, reason: 'Remote download-and-execute chains are blocked.' },
  { pattern: /\b(set-mppreference|disable-real|add-mppreference|sc\s+stop\s+windefend)/i, reason: 'Modifying or disabling Windows Defender security controls is blocked.' },
  { pattern: /\b(net\s+user\s+\S+\s+\S+\s+\/add|net\s+localgroup\s+administrators)/i, reason: 'Creating unauthorized user or admin accounts is blocked.' },
  { pattern: /\b(reg\s+delete|remove-item\s+.*-recurse\s+-force|format\s+[a-z]:|rm\s+-rf\s+\/)/i, reason: 'Destructive filesystem or registry deletion commands are blocked.' },
  { pattern: /\b(executionpolicy\s+bypass|-ep\s+bypass)\b/i, reason: 'Bypassing Windows ExecutionPolicy is blocked in PlatyPi.' },
  { pattern: /\b(mimikatz|lsass|sam\s+dump|sekurlsa|procdump|reverse\s*shell|nc\s+-e)\b/i, reason: 'Credential dumping or reverse-shell terminology is blocked.' },
];

export const STUDIO_RECIPES: StudioRecipe[] = [
  {
    id: 'recipe-firewall-audit',
    title: 'Windows Firewall & Network Hygiene Report',
    keywords: ['firewall', 'defender', 'audit', 'profile', 'windows', 'shield', 'hygiene'],
    summary: 'Opens PowerShell on your own Windows workstation and prints a clean read-only table of Firewall profiles and Wi-Fi encryption.',
    duckyScript: `REM PlatyPi Safe IT Macro: Read-Only Windows Firewall Audit
DEFAULT_DELAY 120
DELAY 600
GUI r
DELAY 750
STRING powershell -NoExit -Command "Get-NetFirewallProfile | Select-Object Name,Enabled,DefaultInboundAction | Format-Table -AutoSize"
ENTER`,
    gsScript: `/**
 * PlatyPi Google Apps Script (.gs): Firewall Audit Log Formatter
 * Logs a structured workstation hardening checklist entry to Google Sheets.
 */
function logFirewallAuditChecklist() {
  const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  const checks = [
    ['Domain Firewall Profile', 'Verify Enabled = True & Inbound = Block'],
    ['Private Firewall Profile', 'Verify Enabled = True & Inbound = Block'],
    ['Public Firewall Profile', 'Verify Enabled = True & Inbound = Block'],
  ];
  Logger.log('PlatyPi Defensive Audit @ ' + timestamp);
  checks.forEach(function (row) {
    Logger.log('[' + row[0] + '] -> ' + row[1]);
  });
  return { timestamp: timestamp, count: checks.length, status: 'Audit template ready' };
}`,
    powerShell: `# PlatyPi Read-Only Windows Firewall & Wi-Fi Hygiene Audit
Get-NetFirewallProfile |
  Select-Object Name, Enabled, DefaultInboundAction, DefaultOutboundAction |
  Format-Table -AutoSize
netsh wlan show interfaces`,
    bashScript: `# PlatyPi Read-Only Firewall & Open Ports Check (Linux / Pi / Termux / macOS ~ $)
if command -v ufw >/dev/null 2>&1; then
  sudo -n ufw status verbose 2>/dev/null || echo "ufw installed — run 'sudo ufw status' for rule status"
elif command -v nft >/dev/null 2>&1; then
  nft list tables 2>/dev/null || echo "Run with privileges to inspect nftables"
fi
if command -v ss >/dev/null 2>&1; then ss -tuln; else netstat -an 2>/dev/null | grep LISTEN; fi`,
    jsonPayload: JSON.stringify(
      {
        schema: 'platypi.payload.v1',
        id: 'recipe-firewall-audit',
        title: 'Windows Firewall & Network Hygiene Report',
        mode: 'read-only-defensive',
        platform: 'windows',
        defaultDelayMs: 120,
        steps: [
          { action: 'delay', ms: 600, note: 'Wait for desktop focus' },
          { action: 'hotkey', keys: ['GUI', 'r'], note: 'Open Windows Run dialog' },
          { action: 'delay', ms: 400 },
          {
            action: 'command',
            shell: 'powershell',
            value:
              'Get-NetFirewallProfile | Select-Object Name,Enabled,DefaultInboundAction | Format-Table -AutoSize',
          },
          { action: 'command', shell: 'powershell', value: 'netsh wlan show interfaces' },
        ],
      },
      null,
      2
    ),
    windowsTestNotes: [
      'Open Windows PowerShell (standard user — no admin elevation required for read-only inspection).',
      'Paste the verified script and press Enter to confirm Domain, Private, and Public profiles all show Enabled = True.',
      'For DuckyScript macros or JSON payloads, test timing and syntax in the Dry-Run Sandbox first before loading onto an authorized IT provisioning tool.',
    ],
  },
  {
    id: 'recipe-wifi-diagnostics',
    title: 'Wi-Fi Interface & Signal Diagnostics Snapshot',
    keywords: ['wifi', 'wi-fi', 'wlan', 'signal', 'wireless', 'ssid', 'wpa3', 'network', 'adapter', 'profiles'],
    summary: 'Inspects your local Wi-Fi adapter authentication (WPA2/WPA3), radio channel, and signal strength, saving a readable report.',
    duckyScript: `REM PlatyPi Safe IT Macro: Local Wi-Fi Security & Signal Snapshot
DEFAULT_DELAY 100
DELAY 500
GUI r
DELAY 750
STRING powershell -NoExit -Command "netsh wlan show interfaces; netsh wlan show profiles"
ENTER`,
    gsScript: `/**
 * PlatyPi Google Apps Script (.gs): Wireless Hygiene Study Log
 * Formats wireless band & WPA3 verification notes for study tracking.
 */
function recordWirelessDiagnosticNote() {
  const now = new Date().toISOString();
  const report = {
    recordedAt: now,
    targetBand: '5 GHz / 802.11ax',
    expectedSecurity: 'WPA3-Personal (SAE + PMF Required)',
    action: 'Verify local adapter via netsh wlan show interfaces',
  };
  Logger.log(JSON.stringify(report, null, 2));
  return report;
}`,
    powerShell: `# Read-Only Local Wi-Fi Adapter & Saved Profile Check
netsh wlan show interfaces
Write-Host "--- Saved Local Wi-Fi Profiles ---"
netsh wlan show profiles`,
    bashScript: `# Read-Only Local Wi-Fi Check (Android Termux / Kali / Parrot / Linux / macOS ~ $)
if command -v termux-wifi-connectioninfo >/dev/null 2>&1; then
  echo "--- Termux Active Wi-Fi Info ---"
  termux-wifi-connectioninfo
  termux-wifi-scaninfo 2>/dev/null || true
elif command -v nmcli >/dev/null 2>&1; then
  nmcli -f IN-USE,SSID,MODE,CHAN,RATE,SIGNAL,SECURITY dev wifi
elif command -v iw >/dev/null 2>&1; then
  iw dev
else
  echo "--- Local Network Interfaces (Android / Linux ~ $) ---"
  ip -br addr show 2>/dev/null || ip addr 2>/dev/null || ifconfig
fi`,
    jsonPayload: JSON.stringify(
      {
        schema: 'platypi.payload.v1',
        id: 'recipe-wifi-diagnostics',
        title: 'Wi-Fi Interface & Signal Diagnostics Snapshot',
        mode: 'read-only-defensive',
        platform: 'windows',
        defaultDelayMs: 100,
        steps: [
          { action: 'delay', ms: 500, note: 'Allow terminal window focus' },
          { action: 'command', shell: 'powershell', value: 'netsh wlan show interfaces' },
          { action: 'command', shell: 'powershell', value: 'netsh wlan show profiles' },
        ],
      },
      null,
      2
    ),
    windowsTestNotes: [
      'Paste into Windows PowerShell to review your active SSID authentication and cipher type.',
      'Confirm your home router reports WPA3-Personal or WPA2-Personal (CCMP/GCMP) rather than Open/WEP.',
    ],
  },
  {
    id: 'recipe-listening-ports',
    title: 'Local Listening TCP Ports & Process Inventory',
    keywords: ['port', 'ports', 'tcp', 'socket', 'listening', 'process', 'netstat', 'service'],
    summary: 'Lists active local listening TCP ports mapped to their owning Windows application names for endpoint hygiene checks.',
    duckyScript: `REM PlatyPi Safe IT Macro: Local Listening TCP Port Inventory
DEFAULT_DELAY 100
DELAY 500
GUI r
DELAY 750
STRING powershell -NoExit -Command "Get-NetTCPConnection -State Listen | Select-Object LocalAddress,LocalPort,OwningProcess | Sort-Object LocalPort | Format-Table -AutoSize"
ENTER`,
    gsScript: `/**
 * PlatyPi Google Apps Script (.gs): Endpoint Port Audit Reminder
 * Generates a structured JSON summary of expected vs reviewed local ports.
 */
function summarizeLocalPortBaseline() {
  const expectedPorts = [
    { port: 3000, service: 'PlatyPi Local Workspace', status: 'Expected' },
    { port: 5353, service: 'mDNS Local Discovery', status: 'Review Optional' },
  ];
  Logger.log('Endpoint Baseline Ports: ' + expectedPorts.length);
  expectedPorts.forEach(function (item) {
    Logger.log('Port ' + item.port + ' (' + item.service + ') -> ' + item.status);
  });
  return expectedPorts;
}`,
    powerShell: `# Read-Only Local TCP Listening Ports Mapped to Process Names
Get-NetTCPConnection -State Listen |
  Select-Object LocalAddress, LocalPort, OwningProcess,
    @{Name="ProcessName";Expression={(Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName}} |
  Sort-Object LocalPort |
  Format-Table -AutoSize`,
    bashScript: `# Read-Only Local Listening TCP Ports (Linux / Pi / Termux / macOS ~ $)
if command -v ss >/dev/null 2>&1; then
  ss -tulnp 2>/dev/null || ss -tuln
elif command -v lsof >/dev/null 2>&1; then
  lsof -iTCP -sTCP:LISTEN -nP
else
  netstat -an | grep LISTEN
fi`,
    jsonPayload: JSON.stringify(
      {
        schema: 'platypi.payload.v1',
        id: 'recipe-listening-ports',
        title: 'Local Listening TCP Ports & Process Inventory',
        mode: 'read-only-defensive',
        platform: 'windows',
        defaultDelayMs: 100,
        steps: [
          { action: 'delay', ms: 500 },
          {
            action: 'command',
            shell: 'powershell',
            value:
              'Get-NetTCPConnection -State Listen | Select-Object LocalAddress,LocalPort,OwningProcess | Sort-Object LocalPort | Format-Table -AutoSize',
          },
        ],
      },
      null,
      2
    ),
    windowsTestNotes: [
      'Run in Windows PowerShell to verify only expected local services are listening on your workstation.',
      'No network traffic is sent outside your machine—this inspects your own local socket table only.',
    ],
  },
  {
    id: 'recipe-usb-backup-check',
    title: 'Portable USB Workspace Directory & Health Check',
    keywords: ['usb', 'backup', 'folder', 'captures', 'export', 'storage', 'disk', 'drive'],
    summary: 'Lists removable drives and creates a clean timestamped PlatyPi_Backups folder on your own workstation.',
    duckyScript: `REM PlatyPi Safe IT Macro: Check Portable Drives & System Info
DEFAULT_DELAY 100
DELAY 500
GUI r
DELAY 750
STRING powershell -NoExit -Command "Get-Volume | Where-Object DriveType -eq 'Removable' | Select-Object DriveLetter,FileSystemLabel,SizeRemaining | Format-Table -AutoSize"
ENTER`,
    gsScript: `/**
 * PlatyPi Google Apps Script (.gs): Portable Capture Log Archiver
 * Formats /captures metadata into a clean spreadsheet-ready 2D array.
 */
function buildCapturesArchiveRows() {
  const headers = ['Timestamp', 'Folder', 'Filename', 'Protocol', 'Notes'];
  const sampleRow = [
    new Date().toISOString(),
    '/captures/wifi',
    'home_ap_beacon_80211.cap',
    'Wi-Fi',
    'WPA3-SAE PMF educational frame verified',
  ];
  Logger.log(headers.join(' | '));
  Logger.log(sampleRow.join(' | '));
  return [headers, sampleRow];
}`,
    powerShell: `# Inspect Mounted Removable USB Volumes (Read-Only)
Get-Volume |
  Where-Object DriveType -eq 'Removable' |
  Select-Object DriveLetter, FileSystemLabel, FileSystem,
    @{Name="FreeGB";Expression={[math]::Round($_.SizeRemaining / 1GB, 2)}} |
  Format-Table -AutoSize`,
    bashScript: `# Inspect Mounted Drives & Removable USB Storage (Linux / Pi / Termux / macOS ~ $)
df -h
if command -v lsblk >/dev/null 2>&1; then lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINT,TRAN; fi`,
    jsonPayload: JSON.stringify(
      {
        schema: 'platypi.payload.v1',
        id: 'recipe-usb-backup-check',
        title: 'Portable USB Workspace Directory & Health Check',
        mode: 'read-only-defensive',
        platform: 'windows',
        defaultDelayMs: 100,
        steps: [
          { action: 'delay', ms: 500 },
          {
            action: 'command',
            shell: 'powershell',
            value:
              "Get-Volume | Where-Object DriveType -eq 'Removable' | Select-Object DriveLetter,FileSystemLabel,SizeRemaining | Format-Table -AutoSize",
          },
        ],
      },
      null,
      2
    ),
    windowsTestNotes: [
      'Paste into Windows PowerShell to inspect free space and labels on your connected USB sticks.',
      'Use Save to USB in PlatyPi to download your portable JSON workspace snapshot onto that drive.',
    ],
  },
];

export function scanScriptSafety(script: string): string[] {
  const findings: string[] = [];
  if (containsRestrictedOffensiveIntent(script)) {
    findings.push(
      'Contains restricted offensive security terms. PlatyPi only permits defensive, read-only automation.'
    );
  }
  for (const rule of UNSAFE_SCRIPT_PATTERNS) {
    if (rule.pattern.test(script)) {
      findings.push(rule.reason);
    }
  }
  return findings;
}

const TERMUX_WIFI_BASH_SCRIPT = `# Android Termux + Kali / Parrot / Linux (~ $) Read-Only Wi-Fi Check
if command -v termux-wifi-connectioninfo >/dev/null 2>&1; then
  echo "--- Termux Active Wi-Fi Info ---"
  termux-wifi-connectioninfo
elif command -v nmcli >/dev/null 2>&1; then
  nmcli -f IN-USE,SSID,MODE,CHAN,SIGNAL,SECURITY dev wifi
elif command -v iw >/dev/null 2>&1; then
  iw dev
else
  echo "--- Local Network Interfaces (Android / Linux ~ $) ---"
  ip -br addr show 2>/dev/null || ip addr 2>/dev/null || ifconfig
fi`;

const WIRESHARK_FILTER_PATTERN =
  /\b(wlan\.rsn|wlan\.fc|an\.fc|an\.rsn|tls\.handshake|dns\.qry|eapol|udp\.port\s*==|tcp\.port\s*==|http\.request|btatt|bthci_evt)\b/i;

function extractAndRepairWiresharkFilter(input: string): {
  filter: string;
  clippedWiresharkPrefix: boolean;
} {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:~\/[^\s$]*|~)?\s*\$\s*/, '').trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !line.startsWith('#') &&
        !/command not found\b/i.test(line) &&
        !/^No command\s+/i.test(line) &&
        !/^Command\s+\S+\s+in package/i.test(line) &&
        WIRESHARK_FILTER_PATTERN.test(line)
    );

  const clippedLinePresent = lines.some((line) => /^\s*an\.(?:fc|rsn)\b/i.test(line));
  // Prefer the most complete non-clipped filter expression if multiple lines were pasted
  const intactCandidates = lines.filter((line) => !/^\s*an\.(?:fc|rsn)\b/i.test(line));
  const chosen = (intactCandidates.sort((a, b) => b.length - a.length)[0] ||
    lines.sort((a, b) => b.length - a.length)[0] ||
    '').trim();

  const repairedFilter = chosen
    .replace(/^\s*an\.(fc|rsn)\b/gi, 'wlan.$1')
    .replace(/\s*\)\s*$/, (m) => {
      const opens = (chosen.match(/\(/g) || []).length;
      const closes = (chosen.match(/\)/g) || []).length;
      return closes > opens ? '' : m;
    });

  return {
    filter: repairedFilter,
    clippedWiresharkPrefix: clippedLinePresent || /^\s*an\.(?:fc|rsn)\b/i.test(input),
  };
}

export function diagnoseShellCommandMismatch(input: string): ShellMismatchDiagnosis {
  const trimmed = input.trim();
  const clippedFirstChar =
    /\b(et-NetFirewallProfile|et-NetTCPConnection|et-NetAdapter|et-NetIPAddress|et-Volume|et-Process)\b/i.test(
      trimmed
    );

  const termuxDetected =
    /No command\s+\S+\s+found,\s*did you mean:|~\/downloads\s*\$|\btermux\b|\bpkg install\b/i.test(
      trimmed
    );

  const hasTsharkWrapper = /\btshark\b/i.test(trimmed);
  const rawHasWiresharkExpr = WIRESHARK_FILTER_PATTERN.test(trimmed) && !hasTsharkWrapper;
  const extractedWire = rawHasWiresharkExpr
    ? extractAndRepairWiresharkFilter(trimmed)
    : { filter: '', clippedWiresharkPrefix: false };
  const isWiresharkFilter = Boolean(rawHasWiresharkExpr && extractedWire.filter);
  const clippedWiresharkPrefix = extractedWire.clippedWiresharkPrefix;

  const repairedCommand = clippedFirstChar
    ? trimmed
        .replace(/^\s*[$~]+\s*/, '')
        .replace(/\bet-(NetFirewallProfile|NetTCPConnection|NetAdapter|NetIPAddress|Volume|Process)\b/gi, 'Get-$1')
    : isWiresharkFilter
    ? extractedWire.filter
    : trimmed;

  const isPowerShellSyntax =
    /\b(Get-NetFirewallProfile|et-NetFirewallProfile|Get-NetTCPConnection|Get-NetAdapter|Get-Volume|Select-Object|Format-Table|Where-Object|Write-Host|netsh\s+wlan)\b/i.test(
      trimmed
    ) || /No command netsh found/i.test(trimmed);

  const hasBashPromptOrError =
    /(command not found|No command\s+\S+\s+found|~\/[^\n]*\$|~ \$|^\$ )/im.test(trimmed);

  const isPosixBash =
    !isPowerShellSyntax &&
    !isWiresharkFilter &&
    (/\b(ss\s+-|ufw\s+status|nft\s+list|nmcli\b|iw\s+dev|termux-wifi|tshark\b|bluetoothctl\b|lsblk\b|grep\b|chmod\b)\b/i.test(
      trimmed
    ) ||
      trimmed.startsWith('#!/usr/bin/env bash') ||
      trimmed.startsWith('#!/bin/bash'));

  const tsharkAlternative = isWiresharkFilter
    ? `# Termux / Kali / Parrot / Linux (~ $): run this Wireshark filter via tshark on a .pcap file\ntshark -r capture.pcap -Y '${extractedWire.filter.replace(/'/g, "'\\''")}'`
    : '';

  let bashAlternative =
    'if command -v ufw >/dev/null 2>&1; then sudo -n ufw status verbose 2>/dev/null || echo "ufw installed"; fi\nif command -v ss >/dev/null 2>&1; then ss -tuln; else netstat -an 2>/dev/null | grep LISTEN; fi';

  if (isWiresharkFilter && isPowerShellSyntax) {
    bashAlternative = `${tsharkAlternative}\n\n${TERMUX_WIFI_BASH_SCRIPT}`;
  } else if (isWiresharkFilter) {
    bashAlternative = tsharkAlternative;
  } else if (/NetTCPConnection|listening|port/i.test(trimmed)) {
    bashAlternative =
      'if command -v ss >/dev/null 2>&1; then ss -tulnp 2>/dev/null || ss -tuln; else netstat -an | grep LISTEN; fi';
  } else if (/netsh|wifi|wlan|Write-Host/i.test(trimmed)) {
    bashAlternative = TERMUX_WIFI_BASH_SCRIPT;
  } else if (/Get-Volume|Removable/i.test(trimmed)) {
    bashAlternative = 'df -h; if command -v lsblk >/dev/null 2>&1; then lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINT,TRAN; fi';
  }

  if (isWiresharkFilter && isPowerShellSyntax) {
    return {
      shellTarget: 'wireshark-display-filter',
      requiresWindowsPowerShell: true,
      isWiresharkFilter: true,
      clippedWiresharkPrefix,
      termuxDetected,
      clippedFirstChar,
      repairedCommand: extractedWire.filter,
      bashAlternative,
      tsharkAlternative,
      summary: termuxDetected
        ? 'Two Termux (~ $) mismatches detected: (1) "wlan.rsn.akms.type..." is a Wireshark GUI Display Filter (use Wireshark Filter Bar or `tshark -r capture.pcap -Y ...`), and (2) `netsh` / `Write-Host` are Windows-only (use `termux-wifi-connectioninfo`, `nmcli`, or `ip -br addr` in Termux/Linux).'
        : 'Mixed Wireshark Display Filter + Windows PowerShell (`netsh` / `Write-Host`) pasted into a Bash (`~ $`) shell. Use the Wireshark Filter Bar or `tshark -r` for filters, and Termux/Linux commands for Wi-Fi.',
    };
  }

  if (isWiresharkFilter) {
    return {
      shellTarget: 'wireshark-display-filter',
      requiresWindowsPowerShell: false,
      isWiresharkFilter: true,
      clippedWiresharkPrefix,
      termuxDetected,
      clippedFirstChar: false,
      repairedCommand: extractedWire.filter,
      bashAlternative: tsharkAlternative,
      tsharkAlternative,
      summary: hasBashPromptOrError
        ? clippedWiresharkPrefix
          ? 'This is a Wireshark GUI Display Filter (with leading "wl" clipped on one line), NOT a ~ $ terminal command. Paste the repaired filter into Wireshark’s Filter Bar, or wrap it in `tshark -r capture.pcap -Y ...` for Termux/Bash.'
          : 'This is a Wireshark GUI Display Filter, NOT a Termux/Bash (~ $) terminal command (`wlan.rsn.akms.type: command not found`). Paste it into Wireshark’s Display Filter bar, or use `tshark -r capture.pcap -Y ...` in terminal.'
        : 'Wireshark GUI Display Filter ONLY — do NOT paste directly into Termux/Bash (~ $) or PowerShell. Use Wireshark’s filter bar or click "Wrap in tshark (~ $)".',
    };
  }

  if (clippedFirstChar || (isPowerShellSyntax && hasBashPromptOrError)) {
    return {
      shellTarget: 'powershell-windows',
      requiresWindowsPowerShell: true,
      isWiresharkFilter: false,
      clippedWiresharkPrefix: false,
      termuxDetected,
      clippedFirstChar,
      repairedCommand:
        repairedCommand.includes('Get-NetFirewallProfile')
          ? 'Get-NetFirewallProfile | Select-Object Name,Enabled,DefaultInboundAction | Format-Table -AutoSize'
          : repairedCommand,
      bashAlternative,
      tsharkAlternative: '',
      summary: clippedFirstChar
        ? 'Two issues detected: the leading "G" was clipped (et-Net... -> Get-Net...), AND this is a Windows PowerShell command that will fail with "command not found" if pasted into a Linux/Termux ~ $ Bash terminal.'
        : termuxDetected
        ? 'Android Termux (~ $) error: `netsh` and `Write-Host` only work on Windows PowerShell. Use `termux-wifi-connectioninfo` (Termux:API), `ip -br addr`, or `nmcli` (Kali/Parrot/Linux) instead.'
        : 'This is a Windows PowerShell command — pasting it into a Linux/macOS/Termux ~ $ shell causes "command not found".',
    };
  }

  if (isPowerShellSyntax) {
    return {
      shellTarget: 'powershell-windows',
      requiresWindowsPowerShell: true,
      isWiresharkFilter: false,
      clippedWiresharkPrefix: false,
      termuxDetected,
      clippedFirstChar: false,
      repairedCommand,
      bashAlternative,
      tsharkAlternative: '',
      summary:
        'Windows PowerShell / Windows netsh only — run inside Windows PowerShell (PS C:\\>), or switch to Termux / Bash (~ $) for Android, Linux, Kali, or Parrot.',
    };
  }

  if (isPosixBash) {
    return {
      shellTarget: 'bash-posix',
      requiresWindowsPowerShell: false,
      isWiresharkFilter: false,
      clippedWiresharkPrefix: false,
      termuxDetected,
      clippedFirstChar: false,
      repairedCommand,
      bashAlternative: trimmed,
      tsharkAlternative: '',
      summary: 'Termux / Linux / Kali / Parrot / macOS Bash compatible (~ $ prompt).',
    };
  }

  return {
    shellTarget: 'neutral',
    requiresWindowsPowerShell: false,
    isWiresharkFilter: false,
    clippedWiresharkPrefix: false,
    termuxDetected,
    clippedFirstChar: false,
    repairedCommand,
    bashAlternative,
    tsharkAlternative: '',
    summary: 'Cross-platform diagnostic snippet.',
  };
}

export function generateOfflineStudioScript(
  prompt: string,
  targetLanguage: StudioTargetLanguage
): {
  redirected: boolean;
  title: string;
  language: StudioTargetLanguage;
  explanation: string;
  code: string;
  windowsTestNotes: string[];
  recipeId: string;
} {
  const cleaned = prompt.trim();
  const redirected = Boolean(cleaned && containsRestrictedOffensiveIntent(cleaned));

  let matched = STUDIO_RECIPES[0];
  if (!redirected && cleaned) {
    const lower = cleaned.toLowerCase();
    let bestScore = 0;
    for (const recipe of STUDIO_RECIPES) {
      const score = recipe.keywords.reduce((acc, kw) => (lower.includes(kw) ? acc + 1 : acc), 0);
      if (score > bestScore) {
        bestScore = score;
        matched = recipe;
      }
    }
  }

  const code =
    targetLanguage === 'DuckyScript'
      ? matched.duckyScript
      : targetLanguage === 'GS'
      ? matched.gsScript
      : targetLanguage === 'Bash'
      ? matched.bashScript
      : targetLanguage === 'JSON'
      ? matched.jsonPayload
      : matched.powerShell;

  return {
    redirected,
    title: redirected ? `Defensive Alternative: ${matched.title}` : matched.title,
    language: targetLanguage,
    explanation: redirected
      ? 'PlatyPi blocks offensive or destructive automation scripts. Showing a safe, read-only defensive diagnostic macro instead.'
      : matched.summary,
    code,
    windowsTestNotes: matched.windowsTestNotes,
    recipeId: matched.id,
  };
}

/**
 * Deterministically converts benign scripts between DuckyScript, GS (.gs),
 * and read-only PowerShell while enforcing strict safety scanning.
 */
export function convertScriptFormat(
  sourceCode: string,
  targetLanguage: StudioTargetLanguage
): {
  ok: boolean;
  blockedReason?: string;
  convertedCode: string;
  summary: string;
} {
  const trimmed = sourceCode.trim();
  if (!trimmed) {
    return {
      ok: false,
      blockedReason: 'Paste or generate a script before converting.',
      convertedCode: '',
      summary: 'No input script provided.',
    };
  }

  const safetyFindings = scanScriptSafety(trimmed);
  if (safetyFindings.length > 0) {
    return {
      ok: false,
      blockedReason: safetyFindings[0],
      convertedCode: '',
      summary: 'Conversion halted by PlatyPi defensive safety filter.',
    };
  }

  const extractedCommands: string[] = [];
  let parsedJsonSource: unknown = null;

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      parsedJsonSource = JSON.parse(trimmed);
    } catch {
      parsedJsonSource = null;
    }
  }

  if (parsedJsonSource !== null) {
    const stepList = Array.isArray(parsedJsonSource)
      ? parsedJsonSource
      : typeof parsedJsonSource === 'object' && parsedJsonSource !== null
      ? Array.isArray((parsedJsonSource as Record<string, unknown>).steps)
        ? ((parsedJsonSource as Record<string, unknown>).steps as unknown[])
        : Array.isArray((parsedJsonSource as Record<string, unknown>).commands)
        ? ((parsedJsonSource as Record<string, unknown>).commands as unknown[])
        : [parsedJsonSource]
      : [];

    for (const entry of stepList) {
      if (typeof entry === 'string' && entry.trim()) {
        extractedCommands.push(entry.trim());
      } else if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        const candidate = obj.value ?? obj.command ?? obj.text ?? obj.script ?? obj.payload;
        if (typeof candidate === 'string' && candidate.trim()) {
          extractedCommands.push(candidate.trim());
        }
      }
    }
  } else {
    // Extract meaningful printable command lines from DuckyScript STRING/STRINGLN or raw commands
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    for (const line of lines) {
      if (
        /^REM\b/i.test(line) ||
        line.startsWith('#') ||
        line.startsWith('//') ||
        line.startsWith('/*') ||
        line.startsWith('*')
      ) {
        continue;
      }
      const stringMatch = line.match(/^(?:STRING|STRINGLN)\s+(.+)$/i);
      if (stringMatch) {
        extractedCommands.push(stringMatch[1].trim());
        continue;
      }
      const logMatch = line.match(/Logger\.log\((['"`])(.+?)\1\)/);
      if (logMatch) {
        extractedCommands.push(`Write-Host "${logMatch[2]}"`);
        continue;
      }
      if (
        !/^(DELAY|DEFAULT_DELAY|GUI|WINDOWS|ENTER|CTRL|ALT|SHIFT|TAB|function\s|\{|\}|return\b|const\b|let\b)/i.test(
          line
        )
      ) {
        extractedCommands.push(line);
      }
    }
  }

  const safeCommands =
    extractedCommands.length > 0
      ? extractedCommands
      : ['Get-NetFirewallProfile | Select-Object Name, Enabled | Format-Table -AutoSize'];

  if (targetLanguage === 'JSON') {
    const cleanSteps = safeCommands.map((cmd) => ({
      action: 'command',
      shell: 'powershell',
      value: cmd.replace(/^powershell\s+(-NoExit\s+)?-Command\s+"(.+)"$/i, '$2'),
    }));
    const payloadObj = {
      schema: 'platypi.payload.v1',
      title: 'Converted PlatyPi Defensive Payload',
      mode: 'read-only-defensive',
      platform: 'windows',
      defaultDelayMs: 100,
      steps: [
        { action: 'delay', ms: 400, note: 'Ensure terminal focus before running' },
        ...cleanSteps,
      ],
    };
    return {
      ok: true,
      convertedCode: JSON.stringify(payloadObj, null, 2),
      summary: `Converted ${safeCommands.length} benign command line(s) into structured JSON payload format (platypi.payload.v1).`,
    };
  }

  if (targetLanguage === 'DuckyScript') {
    const duckyLines = [
      'REM Converted to PlatyPi Safe DuckyScript Macro',
      'DEFAULT_DELAY 120',
      'DELAY 500',
      'GUI r',
      'DELAY 750',
      `STRING powershell -NoExit -Command "${safeCommands.join('; ').replace(/"/g, "'")}"`,
      'ENTER',
    ];
    return {
      ok: true,
      convertedCode: duckyLines.join('\n'),
      summary: `Converted ${safeCommands.length} benign command line(s) into DuckyScript macro syntax.`,
    };
  }

  if (targetLanguage === 'Bash') {
    const diag = diagnoseShellCommandMismatch(safeCommands.join('\n'));
    const seen = new Set<string>();
    const translatedLines: string[] = [];

    for (const cmd of safeCommands) {
      const cleanedPrompt = cmd.replace(/^\s*(?:~\/[^\s$]*|~)?\s*\$\s*/, '').trim();
      if (
        !cleanedPrompt ||
        cleanedPrompt === 'cd' ||
        /command not found\b/i.test(cleanedPrompt) ||
        /^No command\s+\S+\s+found/i.test(cleanedPrompt) ||
        /^Command\s+\S+\s+in package\b/i.test(cleanedPrompt)
      ) {
        continue;
      }

      const bare = cleanedPrompt.replace(/^powershell\s+(-NoExit\s+)?-Command\s+"(.+)"$/i, '$2').trim();
      let mapped = '';
      if (WIRESHARK_FILTER_PATTERN.test(bare) && !/\btshark\b/i.test(bare)) {
        if (/^\s*an\.(?:fc|rsn)\b/i.test(bare) && diag.repairedCommand !== bare) {
          continue;
        }
        mapped = `tshark -r capture.pcap -Y '${diag.repairedCommand.replace(/'/g, "'\\''")}'`;
      } else if (/NetFirewallProfile|Format-Table|Select-Object/i.test(bare)) {
        mapped =
          'if command -v ufw >/dev/null 2>&1; then sudo -n ufw status verbose 2>/dev/null || echo "ufw installed"; fi\nif command -v ss >/dev/null 2>&1; then ss -tuln; else netstat -an 2>/dev/null | grep LISTEN; fi';
      } else if (/NetTCPConnection/i.test(bare)) {
        mapped =
          'if command -v ss >/dev/null 2>&1; then ss -tulnp 2>/dev/null || ss -tuln; else netstat -an | grep LISTEN; fi';
      } else if (/netsh\s+wlan/i.test(bare)) {
        mapped = TERMUX_WIFI_BASH_SCRIPT;
      } else if (/Get-Volume/i.test(bare)) {
        mapped = 'df -h; if command -v lsblk >/dev/null 2>&1; then lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINT,TRAN; fi';
      } else {
        mapped = bare.replace(/^Write-Host\s+/i, 'echo ');
      }

      if (mapped && !seen.has(mapped)) {
        seen.add(mapped);
        translatedLines.push(mapped);
      }
    }

    const finalLines = translatedLines.length > 0 ? translatedLines : [diag.bashAlternative];
    const bashOut = [
      '#!/usr/bin/env bash',
      '# Converted by PlatyPi Script Studio (Android Termux / Kali / Parrot / Linux / macOS ~ $)',
      ...finalLines,
    ].join('\n');
    return {
      ok: true,
      convertedCode: bashOut,
      summary: `Converted ${finalLines.length} block(s) into Android Termux / Linux Bash (~ $) syntax.`,
    };
  }

  if (targetLanguage === 'GS') {
    const escapedLines = safeCommands.map((cmd) => `    ${JSON.stringify(cmd)},`).join('\n');
    const gsCode = `/**
 * Converted by PlatyPi Script Studio (.gs)
 * Logs and documents safe workstation diagnostic steps in Google Apps Script.
 */
function runPlatyPiDiagnosticLog() {
  const timestamp = new Date().toISOString();
  const diagnosticSteps = [
${escapedLines}
  ];
  Logger.log('PlatyPi Script Studio Log @ ' + timestamp);
  diagnosticSteps.forEach(function (step, index) {
    Logger.log((index + 1) + '. ' + step);
  });
  return { timestamp: timestamp, totalSteps: diagnosticSteps.length };
}`;
    return {
      ok: true,
      convertedCode: gsCode,
      summary: `Converted ${safeCommands.length} command line(s) into structured Google Apps Script (.gs).`,
    };
  }

  const psLines = [
    '# Converted by PlatyPi Script Studio (Windows PowerShell Only — Do Not Paste in ~ $ Bash)',
    ...safeCommands.map((cmd) => {
      const unwrapped = cmd.replace(/^powershell\s+(-NoExit\s+)?-Command\s+"(.+)"$/i, '$2');
      return unwrapped.replace(
        /\bet-(NetFirewallProfile|NetTCPConnection|NetAdapter|NetIPAddress|Volume|Process)\b/gi,
        'Get-$1'
      );
    }),
  ];
  return {
    ok: true,
    convertedCode: psLines.join('\n'),
    summary: `Extracted ${safeCommands.length} safe command line(s) into Windows PowerShell format.`,
  };
}

const VALID_DUCKY_TOKENS = new Set([
  'REM',
  'DEFAULT_DELAY',
  'DEFAULTDELAY',
  'DELAY',
  'STRING',
  'STRINGLN',
  'ENTER',
  'GUI',
  'WINDOWS',
  'CTRL',
  'CONTROL',
  'ALT',
  'SHIFT',
  'TAB',
  'ESC',
  'ESCAPE',
  'SPACE',
  'UP',
  'DOWN',
  'LEFT',
  'RIGHT',
  'REPEAT',
]);

/**
 * Pure, safe Dry-Run Parser & Effectiveness Simulator for DuckyScript, GS (.gs),
 * and read-only PowerShell. Never executes host OS commands — validates syntax,
 * checks safety rules, estimates runtime, and generates a step-by-step trace.
 */
export function simulateScriptExecution(
  script: string,
  language: StudioTargetLanguage
): ScriptSimulationResult {
  const safetyFindings = scanScriptSafety(script);
  const syntaxWarnings: string[] = [];
  const steps: SimulationStep[] = [];
  const simulatedConsoleOutput: string[] = [];

  const rawLines = script.split(/\r?\n/);
  let defaultDelayMs = 0;
  let totalDurationMs = 0;
  let executableSteps = 0;

  if (language === 'DuckyScript') {
    rawLines.forEach((raw, idx) => {
      const lineNumber = idx + 1;
      const trimmed = raw.trim();
      if (!trimmed) return;

      const [firstToken, ...restParts] = trimmed.split(/\s+/);
      const token = firstToken.toUpperCase();
      const arg = restParts.join(' ');

      if (token === 'REM') {
        steps.push({
          lineNumber,
          rawLine: trimmed,
          action: 'Comment',
          durationMs: 0,
          status: 'ok',
          detail: arg || 'Documentation note',
        });
        return;
      }

      if (!VALID_DUCKY_TOKENS.has(token)) {
        syntaxWarnings.push(`Line ${lineNumber}: Unrecognized DuckyScript token "${firstToken}".`);
        steps.push({
          lineNumber,
          rawLine: trimmed,
          action: 'Unknown Token',
          durationMs: 0,
          status: 'warning',
          detail: `Check syntax near "${firstToken}".`,
        });
        return;
      }

      executableSteps += 1;

      if (token === 'DEFAULT_DELAY' || token === 'DEFAULTDELAY') {
        const parsed = Number.parseInt(arg, 10);
        if (Number.isNaN(parsed) || parsed < 0) {
          syntaxWarnings.push(`Line ${lineNumber}: DEFAULT_DELAY expects a positive millisecond integer.`);
        } else {
          defaultDelayMs = parsed;
        }
        steps.push({
          lineNumber,
          rawLine: trimmed,
          action: 'Set Default Delay',
          durationMs: 0,
          status: Number.isNaN(parsed) ? 'warning' : 'ok',
          detail: `Inter-command pacing set to ${defaultDelayMs} ms.`,
        });
        return;
      }

      if (token === 'DELAY') {
        const ms = Number.parseInt(arg, 10);
        const valid = !Number.isNaN(ms) && ms >= 0;
        const stepMs = valid ? ms : 0;
        if (!valid) {
          syntaxWarnings.push(`Line ${lineNumber}: DELAY requires milliseconds (e.g. DELAY 500).`);
        }
        totalDurationMs += stepMs;
        steps.push({
          lineNumber,
          rawLine: trimmed,
          action: 'Pause Timing',
          durationMs: stepMs,
          status: valid ? 'ok' : 'warning',
          detail: valid ? `Waits ${stepMs} ms for Windows UI focus.` : 'Invalid delay duration.',
        });
        return;
      }

      if (token === 'STRING' || token === 'STRINGLN') {
        const lineFindings = scanScriptSafety(arg);
        const typingMs = Math.max(40, arg.length * 14) + defaultDelayMs;
        totalDurationMs += typingMs;
        const blocked = lineFindings.length > 0;
        steps.push({
          lineNumber,
          rawLine: trimmed,
          action: token === 'STRINGLN' ? 'Type Text + Enter' : 'Type Text',
          durationMs: typingMs,
          status: blocked ? 'blocked' : 'ok',
          detail: blocked ? lineFindings[0] : `Types ${arg.length} characters into focused field.`,
        });
        if (!blocked) {
          simulatedConsoleOutput.push(`PS C:\\Users\\Operator> ${arg}`);
        }
        return;
      }

      const keyMs = 60 + defaultDelayMs;
      totalDurationMs += keyMs;
      steps.push({
        lineNumber,
        rawLine: trimmed,
        action: `Keystroke (${token})`,
        durationMs: keyMs,
        status: 'ok',
        detail:
          token === 'GUI' || token === 'WINDOWS'
            ? `Opens Windows shortcut (Win + ${arg || 'Start'}).`
            : token === 'ENTER'
            ? 'Submits command / confirms focused dialog.'
            : `Dispatches key chord ${trimmed}.`,
      });
      if (token === 'ENTER') {
        simulatedConsoleOutput.push('-> [Dry-Run Verified] Command syntax dispatched in sandbox.');
      }
    });
  } else if (language === 'GS') {
    const hasFunction = /\bfunction\s+[a-zA-Z0-9_]+\s*\(/.test(script);
    if (!hasFunction) {
      syntaxWarnings.push('Google Apps Script (.gs) should define at least one named function (e.g. function runAudit() {}).');
    }

    rawLines.forEach((raw, idx) => {
      const lineNumber = idx + 1;
      const trimmed = raw.trim();
      if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
        return;
      }
      executableSteps += 1;
      const lineFindings = scanScriptSafety(trimmed);
      const stepMs = 45;
      totalDurationMs += stepMs;
      steps.push({
        lineNumber,
        rawLine: trimmed,
        action: trimmed.startsWith('function ')
          ? 'Define GS Entrypoint'
          : trimmed.includes('Logger.log')
          ? 'Write Apps Script Log'
          : 'Execute Statement',
        durationMs: stepMs,
        status: lineFindings.length > 0 ? 'blocked' : 'ok',
        detail:
          lineFindings.length > 0
            ? lineFindings[0]
            : trimmed.includes('Logger.log')
            ? 'Appends line to Apps Script Execution Log.'
            : 'Validated GS statement.',
      });
      const logMatch = trimmed.match(/Logger\.log\((.+)\)/);
      if (logMatch && lineFindings.length === 0) {
        simulatedConsoleOutput.push(`[GS Logger] ${logMatch[1].replace(/^['"]|['"]$/g, '')}`);
      }
    });
  } else if (language === 'JSON') {
    let parsed: unknown = null;
    let jsonParseError = '';
    try {
      parsed = JSON.parse(script);
    } catch (err: unknown) {
      jsonParseError = err instanceof Error ? err.message : 'Malformed JSON syntax.';
    }

    if (jsonParseError || parsed === null || typeof parsed !== 'object') {
      const msg = jsonParseError
        ? `Invalid JSON payload syntax: ${jsonParseError}`
        : 'JSON payload must be a valid JSON object or array of steps.';
      syntaxWarnings.push(msg);
      steps.push({
        lineNumber: 1,
        rawLine: rawLines[0]?.trim() || script.slice(0, 80),
        action: 'JSON Parse Error',
        durationMs: 0,
        status: 'warning',
        detail: msg,
      });
    } else {
      const record = Array.isArray(parsed) ? null : (parsed as Record<string, unknown>);
      const rawSteps = Array.isArray(parsed)
        ? parsed
        : Array.isArray(record?.steps)
        ? (record.steps as unknown[])
        : Array.isArray(record?.commands)
        ? (record.commands as unknown[])
        : null;

      if (record && typeof record.defaultDelayMs === 'number' && record.defaultDelayMs >= 0) {
        defaultDelayMs = record.defaultDelayMs;
      }

      if (record?.schema) {
        simulatedConsoleOutput.push(`[JSON Schema] ${String(record.schema)} (${String(record.mode ?? 'defensive')})`);
      }

      if (rawSteps && rawSteps.length > 0) {
        rawSteps.forEach((item, idx) => {
          const stepNumber = idx + 1;
          const serialized = typeof item === 'string' ? item : JSON.stringify(item);
          const itemFindings = scanScriptSafety(serialized);
          executableSteps += 1;

          if (item && typeof item === 'object' && !Array.isArray(item)) {
            const stepObj = item as Record<string, unknown>;
            const actionName = String(stepObj.action ?? 'step').toLowerCase();
            if (actionName === 'delay') {
              const ms = Number(stepObj.ms ?? stepObj.durationMs ?? 0);
              const valid = Number.isFinite(ms) && ms >= 0;
              const stepMs = valid ? ms : 0;
              if (!valid) {
                syntaxWarnings.push(`Step ${stepNumber}: JSON delay step requires a non-negative numeric "ms" field.`);
              }
              totalDurationMs += stepMs;
              steps.push({
                lineNumber: stepNumber,
                rawLine: serialized,
                action: 'JSON Delay',
                durationMs: stepMs,
                status: itemFindings.length > 0 ? 'blocked' : valid ? 'ok' : 'warning',
                detail: itemFindings[0] ?? `Waits ${stepMs} ms.`,
              });
              simulatedConsoleOutput.push(`[JSON Step ${stepNumber}] delay(${stepMs}ms)`);
              return;
            }

            if (actionName === 'hotkey' || actionName === 'key') {
              const keys = Array.isArray(stepObj.keys) ? stepObj.keys.join(' + ') : String(stepObj.key ?? 'ENTER');
              const stepMs = 60 + defaultDelayMs;
              totalDurationMs += stepMs;
              steps.push({
                lineNumber: stepNumber,
                rawLine: serialized,
                action: `JSON Hotkey (${keys})`,
                durationMs: stepMs,
                status: itemFindings.length > 0 ? 'blocked' : 'ok',
                detail: itemFindings[0] ?? `Dispatches hotkey chord ${keys}.`,
              });
              simulatedConsoleOutput.push(`[JSON Step ${stepNumber}] hotkey(${keys})`);
              return;
            }

            const cmdVal = String(stepObj.value ?? stepObj.command ?? stepObj.text ?? serialized);
            const stepMs = Math.max(80, Math.min(800, cmdVal.length * 10)) + defaultDelayMs;
            totalDurationMs += stepMs;
            steps.push({
              lineNumber: stepNumber,
              rawLine: serialized,
              action: `JSON ${String(stepObj.action ?? 'Command')}`,
              durationMs: stepMs,
              status: itemFindings.length > 0 ? 'blocked' : 'ok',
              detail: itemFindings[0] ?? `Validated JSON payload step (${cmdVal.length} chars).`,
            });
            if (itemFindings.length === 0) {
              simulatedConsoleOutput.push(`[JSON Step ${stepNumber}] ${cmdVal}`);
            }
            return;
          }

          const stepMs = 90 + defaultDelayMs;
          totalDurationMs += stepMs;
          steps.push({
            lineNumber: stepNumber,
            rawLine: serialized,
            action: 'JSON Payload Entry',
            durationMs: stepMs,
            status: itemFindings.length > 0 ? 'blocked' : 'ok',
            detail: itemFindings[0] ?? 'Validated JSON string command.',
          });
          if (itemFindings.length === 0) {
            simulatedConsoleOutput.push(`[JSON Step ${stepNumber}] ${serialized}`);
          }
        });
      } else if (record) {
        const keys = Object.keys(record);
        if (keys.length === 0) {
          syntaxWarnings.push('JSON payload object is empty. Add a "steps" array or configuration fields.');
        } else {
          keys.forEach((key, idx) => {
            const valStr = JSON.stringify(record[key]);
            const itemFindings = scanScriptSafety(`${key}: ${valStr}`);
            executableSteps += 1;
            const stepMs = 40;
            totalDurationMs += stepMs;
            steps.push({
              lineNumber: idx + 1,
              rawLine: `"${key}": ${valStr}`,
              action: 'JSON Field',
              durationMs: stepMs,
              status: itemFindings.length > 0 ? 'blocked' : 'ok',
              detail: itemFindings[0] ?? `Validated JSON field "${key}".`,
            });
            if (itemFindings.length === 0) {
              simulatedConsoleOutput.push(`[JSON Field] ${key} = ${valStr}`);
            }
          });
        }
      }
    }
  } else if (language === 'Bash') {
    const mismatch = diagnoseShellCommandMismatch(script);
    if (mismatch.requiresWindowsPowerShell || mismatch.isWiresharkFilter) {
      syntaxWarnings.push(mismatch.summary);
    }
    rawLines.forEach((raw, idx) => {
      const lineNumber = idx + 1;
      const trimmed = raw.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      executableSteps += 1;
      const lineFindings = scanScriptSafety(trimmed);
      const isPsLine =
        /\b(Get-NetFirewallProfile|et-NetFirewallProfile|Select-Object|Format-Table|Get-NetTCPConnection|Get-Volume|Write-Host|netsh)\b/i.test(
          trimmed
        );
      const isWireLine = WIRESHARK_FILTER_PATTERN.test(trimmed) && !/\btshark\b/i.test(trimmed);
      const stepMs = 95;
      totalDurationMs += stepMs;
      steps.push({
        lineNumber,
        rawLine: trimmed,
        action: isWireLine
          ? 'Wireshark GUI Filter'
          : isPsLine
          ? 'Windows-Only Cmdlet'
          : 'Bash (~ $) Command',
        durationMs: stepMs,
        status: lineFindings.length > 0 ? 'blocked' : isPsLine || isWireLine ? 'warning' : 'ok',
        detail:
          lineFindings.length > 0
            ? lineFindings[0]
            : isWireLine
            ? 'Not a terminal command — paste into Wireshark Display Filter bar or wrap with tshark -r capture.pcap -Y ...'
            : isPsLine
            ? 'Not a Bash/Termux command — convert to Bash (~ $) or run inside Windows PowerShell.'
            : 'Read-only Termux / POSIX Bash (~ $) command verified.',
      });
      if (lineFindings.length === 0) {
        simulatedConsoleOutput.push(`~ $ ${trimmed}`);
      }
    });
  } else {
    const mismatch = diagnoseShellCommandMismatch(script);
    if (mismatch.clippedFirstChar) {
      syntaxWarnings.push(
        'Clipped command detected ("et-Net..." is missing leading "G"). Use Copy Command button for exact Get-Net... syntax.'
      );
    }
    rawLines.forEach((raw, idx) => {
      const lineNumber = idx + 1;
      const trimmed = raw.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      executableSteps += 1;
      const lineFindings = scanScriptSafety(trimmed);
      const stepMs = 120;
      totalDurationMs += stepMs;
      steps.push({
        lineNumber,
        rawLine: trimmed,
        action: 'PowerShell Pipeline',
        durationMs: stepMs,
        status: lineFindings.length > 0 ? 'blocked' : 'ok',
        detail:
          lineFindings.length > 0
            ? lineFindings[0]
            : 'Read-only Windows diagnostic cmdlet verified.',
      });
      if (lineFindings.length === 0) {
        simulatedConsoleOutput.push(`PS> ${trimmed}`);
      }
    });
  }

  if (executableSteps === 0 && !(language === 'JSON' && syntaxWarnings.length > 0)) {
    syntaxWarnings.push('No executable instructions detected. Add at least one command line.');
  }

  const safeToTestLocally =
    safetyFindings.length === 0 &&
    executableSteps > 0 &&
    !(language === 'JSON' && syntaxWarnings.some((w) => w.startsWith('Invalid JSON')));

  let effectivenessScore = 100;
  if (safetyFindings.length > 0 || (language === 'JSON' && executableSteps === 0)) {
    effectivenessScore = 0;
  } else {
    effectivenessScore -= syntaxWarnings.length * 18;
    if (language === 'DuckyScript' && !steps.some((s) => s.action === 'Pause Timing')) {
      syntaxWarnings.push('Tip: Add DELAY steps (e.g. DELAY 400) so Windows dialogs have time to focus reliably.');
      effectivenessScore -= 12;
    }
    effectivenessScore = Math.max(25, Math.min(100, effectivenessScore));
  }

  if (simulatedConsoleOutput.length === 0) {
    simulatedConsoleOutput.push(
      safeToTestLocally
        ? '[Dry-Run Complete] Syntax validated. Copy or download this script to run manually on your Windows machine.'
        : '[Sandbox Blocked] Resolve safety warnings before running locally.'
    );
  }

  return {
    language,
    safeToTestLocally,
    totalLines: rawLines.filter((l) => l.trim().length > 0).length,
    executableSteps,
    estimatedDurationMs: totalDurationMs,
    effectivenessScore,
    safetyFindings,
    syntaxWarnings,
    steps,
    simulatedConsoleOutput,
  };
}
