import {
  diagnoseShellCommandMismatch,
  scanScriptSafety,
  StudioTargetLanguage,
} from './scriptStudioLogic';
import { containsRestrictedOffensiveIntent } from './workbenchLogic';

export type ConversionLanguageId =
  | 'bash'
  | 'powershell'
  | 'cmd'
  | 'zsh'
  | 'python'
  | 'javascript'
  | 'gs'
  | 'go'
  | 'rust'
  | 'csharp';

export type ConversionCategory = 'terminal' | 'coding';

export interface ConversionLanguageSpec {
  id: ConversionLanguageId;
  name: string;
  shortLabel: string;
  extension: string;
  category: ConversionCategory;
  runtimeLabel: string;
  sandboxTarget?: StudioTargetLanguage;
}

export const TOP_CONVERSION_LANGUAGES: ConversionLanguageSpec[] = [
  {
    id: 'bash',
    name: 'Bash / Termux',
    shortLabel: 'Bash (~ $)',
    extension: '.sh',
    category: 'terminal',
    runtimeLabel: 'Linux · Kali · Parrot · Termux',
    sandboxTarget: 'Bash',
  },
  {
    id: 'powershell',
    name: 'PowerShell',
    shortLabel: 'PowerShell (PS>)',
    extension: '.ps1',
    category: 'terminal',
    runtimeLabel: 'Windows 10/11 · pwsh 7+',
    sandboxTarget: 'PowerShell',
  },
  {
    id: 'cmd',
    name: 'Windows CMD',
    shortLabel: 'CMD (C:\\>)',
    extension: '.bat',
    category: 'terminal',
    runtimeLabel: 'Windows Command Prompt',
  },
  {
    id: 'zsh',
    name: 'Zsh Terminal',
    shortLabel: 'Zsh (%)',
    extension: '.zsh',
    category: 'terminal',
    runtimeLabel: 'macOS · Kali Default Shell',
    sandboxTarget: 'Bash',
  },
  {
    id: 'python',
    name: 'Python 3',
    shortLabel: 'Python (.py)',
    extension: '.py',
    category: 'coding',
    runtimeLabel: 'Cross-OS · subprocess stdlib',
  },
  {
    id: 'javascript',
    name: 'JavaScript (Node.js)',
    shortLabel: 'Node.js (.mjs)',
    extension: '.mjs',
    category: 'coding',
    runtimeLabel: 'Cross-OS · node:child_process',
  },
  {
    id: 'gs',
    name: 'Google Apps Script',
    shortLabel: 'GS (.gs)',
    extension: '.gs',
    category: 'coding',
    runtimeLabel: 'Google Workspace Cloud JS',
    sandboxTarget: 'GS',
  },
  {
    id: 'go',
    name: 'Go',
    shortLabel: 'Go (.go)',
    extension: '.go',
    category: 'coding',
    runtimeLabel: 'Compiled · os/exec',
  },
  {
    id: 'rust',
    name: 'Rust',
    shortLabel: 'Rust (.rs)',
    extension: '.rs',
    category: 'coding',
    runtimeLabel: 'Compiled · std::process',
  },
  {
    id: 'csharp',
    name: 'C# (.NET)',
    shortLabel: 'C# (.cs)',
    extension: '.cs',
    category: 'coding',
    runtimeLabel: '.NET 8 · System.Diagnostics',
  },
];

export type DetectedSourceKind =
  | 'empty'
  | 'wireshark'
  | 'powershell'
  | 'cmd'
  | 'bash'
  | 'zsh'
  | 'python'
  | 'javascript'
  | 'gs'
  | 'go'
  | 'rust'
  | 'csharp'
  | 'duckyscript'
  | 'json'
  | 'generic';

export type SemanticIntentKind =
  | 'firewall-audit'
  | 'wifi-diagnostics'
  | 'listening-ports'
  | 'usb-storage'
  | 'wireshark-filter'
  | 'process-list'
  | 'network-interfaces'
  | 'dns-lookup'
  | 'ping-check'
  | 'http-headers'
  | 'directory-list'
  | 'system-info'
  | 'print-message'
  | 'generic-command';

export interface ConversionTableRow {
  spec: ConversionLanguageSpec;
  code: string;
  notes: string;
}

export interface CommandConversionResult {
  ok: boolean;
  blocked: boolean;
  blockedReason?: string;
  detectedSource: DetectedSourceKind;
  detectedLabel: string;
  intentKind: SemanticIntentKind;
  normalizedCommand: string;
  repairNotices: string[];
  rows: ConversionTableRow[];
}

export interface ConverterPreset {
  id: string;
  label: string;
  sample: string;
}

export const CONVERTER_PRESETS: ConverterPreset[] = [
  {
    id: 'preset-firewall',
    label: 'Firewall Profiles',
    sample: 'Get-NetFirewallProfile | Select-Object Name,Enabled,DefaultInboundAction | Format-Table -AutoSize',
  },
  {
    id: 'preset-wifi',
    label: 'Wi-Fi Interfaces',
    sample: 'netsh wlan show interfaces',
  },
  {
    id: 'preset-ports',
    label: 'Listening TCP Ports',
    sample: 'ss -tulnp',
  },
  {
    id: 'preset-wireshark',
    label: 'Wireshark WPA3 Filter',
    sample: 'wlan.rsn.akms.type == 8 && (wlan.fc.type_subtype == 8 || wlan.fc.type_subtype == 5)',
  },
  {
    id: 'preset-dns',
    label: 'DNS Lookup',
    sample: 'dig +short example.com A',
  },
  {
    id: 'preset-usb',
    label: 'USB Drives & Disks',
    sample: 'lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINT,TRAN',
  },
];

function escapeSingleBash(str: string): string {
  return `'${str.replace(/'/g, `'\\''`)}'`;
}

function escapeSinglePowerShell(str: string): string {
  return `'${str.replace(/'/g, "''")}'`;
}

function escapeJsonString(str: string): string {
  return JSON.stringify(str);
}

function extractTargetArg(command: string, fallback: string): string {
  const tokens = command
    .replace(/[|;&].*$/, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  for (let i = tokens.length - 1; i >= 1; i -= 1) {
    const t = tokens[i];
    if (!t.startsWith('-') && !t.startsWith('/') && !/^\d+$/.test(t)) {
      return t.replace(/^["']|["']$/g, '');
    }
  }
  return fallback;
}

export function detectSourceFormat(rawInput: string): {
  kind: DetectedSourceKind;
  label: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { kind: 'empty', label: 'Awaiting Input' };
  }

  const diag = diagnoseShellCommandMismatch(trimmed);
  if (diag.isWiresharkFilter) {
    return {
      kind: 'wireshark',
      label: diag.clippedWiresharkPrefix
        ? 'Wireshark Filter (Clipped Prefix Repaired)'
        : 'Wireshark Display Filter',
    };
  }

  if (/^\s*\{[\s\S]*\}\s*$/.test(trimmed) || /^\s*\[[\s\S]*\]\s*$/.test(trimmed)) {
    try {
      JSON.parse(trimmed);
      return { kind: 'json', label: 'JSON Payload' };
    } catch {
      // Not valid JSON; keep checking
    }
  }

  if (/^(?:REM|DEFAULT_DELAY|DELAY|GUI\s+r|STRING\s+)/im.test(trimmed)) {
    return { kind: 'duckyscript', label: 'DuckyScript Macro' };
  }

  if (/\b(?:import\s+subprocess|subprocess\.run\s*\(|import\s+platform|def\s+\w+\s*\(|print\s*\()/i.test(trimmed)) {
    return { kind: 'python', label: 'Python 3' };
  }

  if (/\b(?:Logger\.log|Utilities\.formatDate|SpreadsheetApp)\b/.test(trimmed)) {
    return { kind: 'gs', label: 'Google Apps Script (.gs)' };
  }

  if (/\b(?:child_process|execSync|execFileSync|console\.log\s*\(|process\.platform)\b/.test(trimmed) || /\bconsole\.log\s*\(/.test(trimmed)) {
    return { kind: 'javascript', label: 'JavaScript / Node.js' };
  }

  if (/\b(?:package\s+main)\b/.test(trimmed) || /\b(?:exec\.Command|fmt\.Println)\s*\(/.test(trimmed)) {
    return { kind: 'go', label: 'Go' };
  }

  if (/\bfn\s+main\s*\(/.test(trimmed) || /\b(?:std::process::Command|println!\s*\()/.test(trimmed)) {
    return { kind: 'rust', label: 'Rust' };
  }

  if (/\busing\s+System\b/.test(trimmed) || /\b(?:Console\.WriteLine|ProcessStartInfo|Process\.Start)\s*\(/.test(trimmed)) {
    return { kind: 'csharp', label: 'C# (.NET)' };
  }

  if (
    diag.clippedFirstChar ||
    /\b(?:Get-NetFirewallProfile|Get-NetTCPConnection|Get-Volume|Get-Process|Get-ChildItem|Get-ComputerInfo|Select-Object|Format-Table|Where-Object|Write-Host|Resolve-DnsName|Test-Connection|Invoke-WebRequest|netsh\s+wlan)\b/i.test(
      trimmed
    ) ||
    /^PS\s+[A-Z]:\\/im.test(trimmed)
  ) {
    return {
      kind: 'powershell',
      label: diag.clippedFirstChar ? 'PowerShell (Clipped Cmdlet Repaired)' : 'Windows PowerShell',
    };
  }

  if (
    /\b(?:ipconfig|tasklist|findstr|systeminfo|wmic\b|netsh\s+advfirewall|@echo\s+off)\b/i.test(trimmed) ||
    /^[A-Z]:\\.*>/im.test(trimmed)
  ) {
    return { kind: 'cmd', label: 'Windows CMD / Batch' };
  }

  if (/^#!\/bin\/zsh|\b(?:networksetup|diskutil|socketfilterfw|sw_vers)\b/i.test(trimmed)) {
    return { kind: 'zsh', label: 'Zsh / macOS Terminal' };
  }

  if (
    /^#!\/usr\/bin\/env\s+bash|^#!\/bin\/bash|\b(?:termux-wifi|nmcli|iw\s+dev|ss\s+-|ufw\s+|nft\s+|lsblk|ip\s+-br|ip\s+addr|ifconfig|uname\s+-a|dig\s+|lsof\s+|tshark\b|ls\s+-)\b/i.test(
      trimmed
    ) ||
    /(?:~\/[^\s$]*|~)?\s*\$\s+/.test(trimmed)
  ) {
    return { kind: 'bash', label: 'Bash / Termux / Linux' };
  }

  return { kind: 'generic', label: 'CLI Command / Snippet' };
}

function cleanAndUnwrapInput(rawInput: string, sourceKind: DetectedSourceKind): {
  cleaned: string;
  repairNotices: string[];
} {
  const trimmed = rawInput.trim();
  const repairNotices: string[] = [];
  const diag = diagnoseShellCommandMismatch(trimmed);

  if (diag.clippedFirstChar) {
    repairNotices.push('Restored missing leading "G" on clipped PowerShell cmdlet (et-Net... -> Get-Net...).');
  }
  if (diag.clippedWiresharkPrefix) {
    repairNotices.push('Restored clipped "wl" prefix on Wireshark filter (an.fc... -> wlan.fc...).');
  }
  if (diag.termuxDetected) {
    repairNotices.push('Stripped Termux (~ $) prompt lines and "command not found" error noise.');
  }

  if (sourceKind === 'wireshark') {
    return { cleaned: diag.repairedCommand, repairNotices };
  }

  if (sourceKind === 'json') {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const steps = Array.isArray(parsed.steps)
        ? parsed.steps
        : Array.isArray(parsed.commands)
        ? parsed.commands
        : [];
      const extracted = steps
        .map((s) => {
          if (typeof s === 'string') return s.trim();
          if (s && typeof s === 'object') {
            const obj = s as Record<string, unknown>;
            const val = obj.value ?? obj.command ?? obj.text ?? '';
            return typeof val === 'string' ? val.trim() : '';
          }
          return '';
        })
        .filter(Boolean);
      if (extracted.length > 0) {
        repairNotices.push(`Extracted ${extracted.length} command(s) from JSON payload.`);
        return { cleaned: extracted.join('\n'), repairNotices };
      }
    } catch {
      // Fallback below
    }
  }

  if (sourceKind === 'duckyscript') {
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .map((l) => l.match(/^(?:STRING|STRINGLN)\s+(.+)$/i)?.[1]?.trim() ?? '')
      .filter(Boolean)
      .map((cmd) => cmd.replace(/^powershell\s+(?:-NoExit\s+)?-Command\s+"(.+)"$/i, '$1'));
    if (lines.length > 0) {
      repairNotices.push('Extracted command payload from DuckyScript STRING line(s).');
      return { cleaned: lines.join('\n'), repairNotices };
    }
  }

  // Unwrap print/log single-line idioms cleanly
  const printMatch = trimmed.match(
    /^(?:Write-Host\s+|echo\s+|print\(|console\.log\(|fmt\.Println\(|println!\(|Console\.WriteLine\(|Logger\.log\()\s*(['"`])(.+?)\1\s*\)?;?$/i
  );
  if (printMatch) {
    return { cleaned: `echo ${printMatch[2]}`, repairNotices };
  }

  // Unwrap single exec call in Python / JS / Go / Rust / C# if simple
  const pySubprocessMatch = trimmed.match(/subprocess\.run\(\s*\[([^\]]+)\]/);
  if (pySubprocessMatch) {
    const args = pySubprocessMatch[1]
      .split(',')
      .map((a) => a.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);
    if (args.length > 0) {
      return { cleaned: args.join(' '), repairNotices };
    }
  }

  const jsExecMatch = trimmed.match(/exec(?:File)?Sync\(\s*(['"`])(.+?)\1/);
  if (jsExecMatch) {
    return { cleaned: jsExecMatch[2], repairNotices };
  }

  const cleanLines = trimmed
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s*(?:~\/[^\s$]*|~)?\s*\$\s*/, '')
        .replace(/^\s*PS\s+[A-Z]:\\[^>]*>\s*/i, '')
        .replace(/^\s*[A-Z]:\\[^>]*>\s*/i, '')
        .trim()
    )
    .filter(
      (line) =>
        line.length > 0 &&
        line !== 'cd' &&
        !/command not found\b/i.test(line) &&
        !/^No command\s+/i.test(line) &&
        !/^Command\s+\S+\s+in package/i.test(line) &&
        !/^The term '.+' is not recognized/i.test(line)
    )
    .map((line) =>
      line.replace(
        /\bet-(NetFirewallProfile|NetTCPConnection|NetAdapter|NetIPAddress|Volume|Process)\b/gi,
        'Get-$1'
      )
    );

  return {
    cleaned: cleanLines.join('\n') || trimmed,
    repairNotices,
  };
}

function classifyIntent(cleaned: string, sourceKind: DetectedSourceKind): SemanticIntentKind {
  if (sourceKind === 'wireshark' || /\btshark\b/i.test(cleaned)) {
    return 'wireshark-filter';
  }
  if (/^\s*echo\s+/i.test(cleaned) && !cleaned.includes('\n')) {
    return 'print-message';
  }
  if (/\b(?:Get-NetFirewallProfile|ufw\s+status|nft\s+list|advfirewall|socketfilterfw|firewall)\b/i.test(cleaned)) {
    return 'firewall-audit';
  }
  if (/\b(?:netsh\s+wlan|termux-wifi|nmcli|iw\s+dev|getairportnetwork|wifi|wi-fi|ssid)\b/i.test(cleaned)) {
    return 'wifi-diagnostics';
  }
  if (/\b(?:Get-NetTCPConnection|ss\s+-tuln|lsof\s+-iTCP|netstat\s+-an|listening\s+port|open\s+ports?)\b/i.test(cleaned)) {
    return 'listening-ports';
  }
  if (/\b(?:Get-Volume|lsblk|df\s+-h|diskutil\s+list|logicaldisk|removable|usb\s+drive)\b/i.test(cleaned)) {
    return 'usb-storage';
  }
  if (/\b(?:Get-Process|ps\s+aux|tasklist|running\s+process)/i.test(cleaned)) {
    return 'process-list';
  }
  if (/\b(?:Get-NetIPAddress|ipconfig|ip\s+-br\s+addr|ip\s+addr|ifconfig)\b/i.test(cleaned)) {
    return 'network-interfaces';
  }
  if (/^\s*(?:Resolve-DnsName|dig|nslookup)\b/i.test(cleaned)) {
    return 'dns-lookup';
  }
  if (/^\s*(?:Test-Connection|ping)\b/i.test(cleaned)) {
    return 'ping-check';
  }
  if (/^\s*(?:Invoke-WebRequest|curl(?:\.exe)?)\b/i.test(cleaned) && /(?:-Head|-I|-ILs|--head)\b/i.test(cleaned)) {
    return 'http-headers';
  }
  if (/^\s*(?:Get-ChildItem|ls(?:\s+-[la]+)?|dir(?:\s+\S+)?)\s*$/i.test(cleaned)) {
    return 'directory-list';
  }
  if (/^\s*(?:Get-ComputerInfo|systeminfo|uname\s+-a|sw_vers)\s*$/i.test(cleaned)) {
    return 'system-info';
  }
  return 'generic-command';
}

interface CommandMatrix {
  bash: string;
  powershell: string;
  cmd: string;
  zsh: string;
  noteSuffix: string;
}

function resolveCrossOsShellCommands(
  intent: SemanticIntentKind,
  cleaned: string
): CommandMatrix {
  switch (intent) {
    case 'firewall-audit':
      return {
        bash: `if command -v ufw >/dev/null 2>&1; then sudo -n ufw status verbose 2>/dev/null || echo "ufw installed — run sudo ufw status"; elif command -v nft >/dev/null 2>&1; then nft list tables 2>/dev/null; fi\nss -tuln 2>/dev/null || netstat -an | grep LISTEN`,
        powershell: `Get-NetFirewallProfile | Select-Object Name, Enabled, DefaultInboundAction | Format-Table -AutoSize`,
        cmd: `netsh advfirewall show allprofiles`,
        zsh: `if [[ "$(uname)" == "Darwin" ]]; then /usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate; else ufw status verbose 2>/dev/null || ss -tuln; fi`,
        noteSuffix: 'Native OS firewall profile & listening socket audit.',
      };

    case 'wifi-diagnostics':
      return {
        bash: `if command -v termux-wifi-connectioninfo >/dev/null 2>&1; then termux-wifi-connectioninfo; elif command -v nmcli >/dev/null 2>&1; then nmcli -f IN-USE,SSID,MODE,CHAN,SIGNAL,SECURITY dev wifi; elif command -v iw >/dev/null 2>&1; then iw dev; else ip -br addr; fi`,
        powershell: `netsh wlan show interfaces\nnetsh wlan show profiles`,
        cmd: `netsh wlan show interfaces & netsh wlan show profiles`,
        zsh: `networksetup -getairportnetwork en0 2>/dev/null || nmcli -f IN-USE,SSID,SIGNAL,SECURITY dev wifi`,
        noteSuffix: 'Read-only local wireless adapter & security state check.',
      };

    case 'listening-ports':
      return {
        bash: `ss -tulnp 2>/dev/null || ss -tuln 2>/dev/null || lsof -iTCP -sTCP:LISTEN -nP`,
        powershell: `Get-NetTCPConnection -State Listen | Select-Object LocalAddress, LocalPort, OwningProcess | Sort-Object LocalPort | Format-Table -AutoSize`,
        cmd: `netstat -ano | findstr LISTENING`,
        zsh: `lsof -iTCP -sTCP:LISTEN -nP 2>/dev/null || ss -tulnp`,
        noteSuffix: 'Inspects local listening TCP/UDP sockets without external scans.',
      };

    case 'usb-storage':
      return {
        bash: `df -h\nif command -v lsblk >/dev/null 2>&1; then lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINT,TRAN; fi`,
        powershell: `Get-Volume | Where-Object DriveType -eq 'Removable' | Select-Object DriveLetter, FileSystemLabel, FileSystem, SizeRemaining | Format-Table -AutoSize`,
        cmd: `wmic logicaldisk get caption,description,freespace,size,volumename`,
        zsh: `if command -v diskutil >/dev/null 2>&1; then diskutil list external; else lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINT,TRAN; fi`,
        noteSuffix: 'Lists mounted filesystems and removable USB storage.',
      };

    case 'wireshark-filter': {
      const diag = diagnoseShellCommandMismatch(cleaned);
      const filterExpr = diag.isWiresharkFilter
        ? diag.repairedCommand
        : cleaned.replace(/^.*\s-Y\s+(['"]?)(.+?)\1(?:\s|$).*$/s, '$2').trim();
      const bashTshark = `tshark -r capture.pcap -Y ${escapeSingleBash(filterExpr)}`;
      return {
        bash: bashTshark,
        powershell: `& tshark -r capture.pcap -Y ${escapeSinglePowerShell(filterExpr)}`,
        cmd: `tshark -r capture.pcap -Y "${filterExpr.replace(/"/g, '\\"')}"`,
        zsh: bashTshark,
        noteSuffix: `Wraps Wireshark display filter (${filterExpr}) in tshark CLI.`,
      };
    }

    case 'process-list':
      return {
        bash: `ps aux --sort=-%cpu | head -n 20`,
        powershell: `Get-Process | Sort-Object CPU -Descending | Select-Object -First 20 Name, Id, CPU, WorkingSet | Format-Table -AutoSize`,
        cmd: `tasklist /FO TABLE`,
        zsh: `ps aux -r | head -n 20`,
        noteSuffix: 'Lists top active OS processes.',
      };

    case 'network-interfaces':
      return {
        bash: `ip -br addr 2>/dev/null || ifconfig`,
        powershell: `Get-NetIPAddress -AddressFamily IPv4 | Select-Object InterfaceAlias, IPAddress, PrefixLength | Format-Table -AutoSize`,
        cmd: `ipconfig /all`,
        zsh: `ifconfig | grep -E "^[a-z]|inet "`,
        noteSuffix: 'Displays local network interface IP configuration.',
      };

    case 'dns-lookup': {
      const host = extractTargetArg(cleaned, 'example.com');
      return {
        bash: `dig +short ${escapeSingleBash(host)} A || nslookup ${escapeSingleBash(host)}`,
        powershell: `Resolve-DnsName -Name ${escapeSinglePowerShell(host)} -Type A | Format-Table -AutoSize`,
        cmd: `nslookup ${host}`,
        zsh: `dig +short ${escapeSingleBash(host)} A`,
        noteSuffix: `Performs standard DNS A-record lookup for ${host}.`,
      };
    }

    case 'ping-check': {
      const host = extractTargetArg(cleaned, '1.1.1.1');
      return {
        bash: `ping -c 4 ${escapeSingleBash(host)}`,
        powershell: `Test-Connection -ComputerName ${escapeSinglePowerShell(host)} -Count 4 | Format-Table -AutoSize`,
        cmd: `ping -n 4 ${host}`,
        zsh: `ping -c 4 ${escapeSingleBash(host)}`,
        noteSuffix: `Sends 4 ICMP reachability probes to ${host}.`,
      };
    }

    case 'http-headers': {
      const url = extractTargetArg(cleaned, 'https://example.com');
      return {
        bash: `curl -ILs ${escapeSingleBash(url)}`,
        powershell: `(Invoke-WebRequest -Uri ${escapeSinglePowerShell(url)} -Method Head -UseBasicParsing).Headers`,
        cmd: `curl.exe -ILs "${url.replace(/"/g, '')}"`,
        zsh: `curl -ILs ${escapeSingleBash(url)}`,
        noteSuffix: `Inspects HTTP response headers for ${url}.`,
      };
    }

    case 'directory-list':
      return {
        bash: `ls -la`,
        powershell: `Get-ChildItem -Force | Format-Table Mode, LastWriteTime, Length, Name -AutoSize`,
        cmd: `dir /A`,
        zsh: `ls -laG`,
        noteSuffix: 'Lists files and hidden entries in the current directory.',
      };

    case 'system-info':
      return {
        bash: `uname -a && cat /etc/os-release 2>/dev/null | head -n 5`,
        powershell: `Get-ComputerInfo | Select-Object CsName, OsName, OsVersion, OsArchitecture | Format-List`,
        cmd: `systeminfo | findstr /B /C:"OS Name" /C:"OS Version" /C:"System Type"`,
        zsh: `sw_vers 2>/dev/null || uname -a`,
        noteSuffix: 'Reads host OS name, kernel, and architecture.',
      };

    case 'print-message': {
      const msg = cleaned.replace(/^echo\s+/i, '').replace(/^['"]|['"]$/g, '');
      return {
        bash: `printf '%s\\n' ${escapeSingleBash(msg)}`,
        powershell: `Write-Output ${escapeSinglePowerShell(msg)}`,
        cmd: `echo ${msg}`,
        zsh: `printf '%s\\n' ${escapeSingleBash(msg)}`,
        noteSuffix: 'Prints text output safely without shell evaluation.',
      };
    }

    case 'generic-command':
    default: {
      const oneLine = cleaned.split(/\r?\n/).join(' && ');
      return {
        bash: oneLine,
        powershell: oneLine,
        cmd: oneLine,
        zsh: oneLine,
        noteSuffix: 'Preserves your custom CLI pipeline across shells and runtimes.',
      };
    }
  }
}

function wrapInPython(matrix: CommandMatrix, intent: SemanticIntentKind, cleaned: string): string {
  if (intent === 'print-message') {
    const msg = cleaned.replace(/^echo\s+/i, '').replace(/^['"]|['"]$/g, '');
    return `print(${escapeJsonString(msg)})`;
  }
  const winCmd = matrix.cmd.replace(/\r?\n/g, ' & ');
  const posixCmd = matrix.bash.replace(/\r?\n/g, '; ');
  if (winCmd === posixCmd) {
    return `import shlex, subprocess

cmd = shlex.split(${escapeJsonString(posixCmd)})
result = subprocess.run(cmd, check=False, text=True)
raise SystemExit(result.returncode)`;
  }
  return `import platform, subprocess

system = platform.system()
if system == "Windows":
    cmd = ["powershell", "-NoProfile", "-Command", ${escapeJsonString(matrix.powershell.replace(/\r?\n/g, '; '))}]
elif system == "Darwin":
    cmd = ["zsh", "-c", ${escapeJsonString(matrix.zsh.replace(/\r?\n/g, '; '))}]
else:
    cmd = ["bash", "-c", ${escapeJsonString(posixCmd)}]

subprocess.run(cmd, check=False)`;
}

function wrapInNode(matrix: CommandMatrix, intent: SemanticIntentKind, cleaned: string): string {
  if (intent === 'print-message') {
    const msg = cleaned.replace(/^echo\s+/i, '').replace(/^['"]|['"]$/g, '');
    return `console.log(${escapeJsonString(msg)});`;
  }
  const posixCmd = matrix.bash.replace(/\r?\n/g, '; ');
  if (matrix.cmd === matrix.bash && !posixCmd.includes('|') && !posixCmd.includes('&&')) {
    const parts = posixCmd.split(/\s+/).filter(Boolean);
    const bin = parts[0] ?? 'echo';
    const args = parts.slice(1);
    return `import { execFileSync } from 'node:child_process';

execFileSync(${escapeJsonString(bin)}, ${JSON.stringify(args)}, { stdio: 'inherit' });`;
  }
  return `import { execFileSync } from 'node:child_process';

const plat = process.platform;
if (plat === 'win32') {
  execFileSync('powershell.exe', ['-NoProfile', '-Command', ${escapeJsonString(matrix.powershell.replace(/\r?\n/g, '; '))}], { stdio: 'inherit' });
} else if (plat === 'darwin') {
  execFileSync('zsh', ['-c', ${escapeJsonString(matrix.zsh.replace(/\r?\n/g, '; '))}], { stdio: 'inherit' });
} else {
  execFileSync('bash', ['-c', ${escapeJsonString(posixCmd)}], { stdio: 'inherit' });
}`;
}

function wrapInGoogleAppsScript(matrix: CommandMatrix, intent: SemanticIntentKind, cleaned: string): string {
  if (intent === 'print-message') {
    const msg = cleaned.replace(/^echo\s+/i, '').replace(/^['"]|['"]$/g, '');
    return `function logPlatyPiMessage() {\n  Logger.log(${escapeJsonString(msg)});\n}`;
  }
  return `/**
 * PlatyPi Google Apps Script (.gs) Defensive Step Logger
 */
function runPlatyPiConvertedTask() {
  const payload = {
    recordedAt: new Date().toISOString(),
    posixCommand: ${escapeJsonString(matrix.bash.replace(/\r?\n/g, ' ; '))},
    powerShellCommand: ${escapeJsonString(matrix.powershell.replace(/\r?\n/g, ' ; '))},
  };
  Logger.log(JSON.stringify(payload, null, 2));
  return payload;
}`;
}

function wrapInGo(matrix: CommandMatrix, intent: SemanticIntentKind, cleaned: string): string {
  if (intent === 'print-message') {
    const msg = cleaned.replace(/^echo\s+/i, '').replace(/^['"]|['"]$/g, '');
    return `package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println(${escapeJsonString(msg)})\n}`;
  }
  const posixCmd = matrix.bash.replace(/\r?\n/g, '; ');
  const psCmd = matrix.powershell.replace(/\r?\n/g, '; ');
  return `package main

import (
\t"os"
\t"os/exec"
\t"runtime"
)

func main() {
\tvar cmd *exec.Cmd
\tif runtime.GOOS == "windows" {
\t\tcmd = exec.Command("powershell", "-NoProfile", "-Command", ${escapeJsonString(psCmd)})
\t} else if runtime.GOOS == "darwin" {
\t\tcmd = exec.Command("zsh", "-c", ${escapeJsonString(matrix.zsh.replace(/\r?\n/g, '; '))})
\t} else {
\t\tcmd = exec.Command("bash", "-c", ${escapeJsonString(posixCmd)})
\t}
\tcmd.Stdout, cmd.Stderr = os.Stdout, os.Stderr
\t_ = cmd.Run()
}`;
}

function wrapInRust(matrix: CommandMatrix, intent: SemanticIntentKind, cleaned: string): string {
  if (intent === 'print-message') {
    const msg = cleaned.replace(/^echo\s+/i, '').replace(/^['"]|['"]$/g, '');
    return `fn main() {\n    println!("{}", ${escapeJsonString(msg)});\n}`;
  }
  const posixCmd = matrix.bash.replace(/\r?\n/g, '; ');
  const psCmd = matrix.powershell.replace(/\r?\n/g, '; ');
  return `use std::process::Command;

fn main() {
    let status = if cfg!(target_os = "windows") {
        Command::new("powershell")
            .args(["-NoProfile", "-Command", ${escapeJsonString(psCmd)}])
            .status()
    } else if cfg!(target_os = "macos") {
        Command::new("zsh")
            .args(["-c", ${escapeJsonString(matrix.zsh.replace(/\r?\n/g, '; '))}])
            .status()
    } else {
        Command::new("bash")
            .args(["-c", ${escapeJsonString(posixCmd)}])
            .status()
    };
    if let Err(err) = status {
        eprintln!("Command failed: {err}");
    }
}`;
}

function wrapInCSharp(matrix: CommandMatrix, intent: SemanticIntentKind, cleaned: string): string {
  if (intent === 'print-message') {
    const msg = cleaned.replace(/^echo\s+/i, '').replace(/^['"]|['"]$/g, '');
    return `using System;\n\nConsole.WriteLine(${escapeJsonString(msg)});`;
  }
  const posixCmd = matrix.bash.replace(/\r?\n/g, '; ');
  const psCmd = matrix.powershell.replace(/\r?\n/g, '; ');
  return `using System;
using System.Diagnostics;

var isWin = OperatingSystem.IsWindows();
var psi = new ProcessStartInfo {
    FileName = isWin ? "powershell.exe" : "bash",
    UseShellExecute = false
};
if (isWin) {
    psi.ArgumentList.Add("-NoProfile");
    psi.ArgumentList.Add("-Command");
    psi.ArgumentList.Add(${escapeJsonString(psCmd)});
} else {
    psi.ArgumentList.Add("-c");
    psi.ArgumentList.Add(${escapeJsonString(posixCmd)});
}
using var proc = Process.Start(psi);
proc?.WaitForExit();`;
}

/**
 * Pure deterministic converter that transforms any pasted command, terminal error log,
 * Wireshark filter, or code snippet into all 10 top coding & terminal languages.
 */
export function convertAnyCommandToTable(rawInput: string): CommandConversionResult {
  const trimmed = rawInput.trim();
  const { kind: detectedSource, label: detectedLabel } = detectSourceFormat(trimmed);

  if (!trimmed || detectedSource === 'empty') {
    return {
      ok: false,
      blocked: false,
      detectedSource: 'empty',
      detectedLabel: 'Awaiting Input',
      intentKind: 'generic-command',
      normalizedCommand: '',
      repairNotices: [],
      rows: [],
    };
  }

  const safetyFindings = scanScriptSafety(trimmed);
  if (safetyFindings.length > 0 || containsRestrictedOffensiveIntent(trimmed)) {
    return {
      ok: false,
      blocked: true,
      blockedReason:
        safetyFindings[0] ||
        'PlatyPi blocks offensive, credential-cracking, or destructive commands.',
      detectedSource,
      detectedLabel,
      intentKind: 'generic-command',
      normalizedCommand: '',
      repairNotices: [],
      rows: [],
    };
  }

  const { cleaned, repairNotices } = cleanAndUnwrapInput(trimmed, detectedSource);
  const intentKind = classifyIntent(cleaned, detectedSource);
  const matrix = resolveCrossOsShellCommands(intentKind, cleaned);

  const codeByLang: Record<ConversionLanguageId, { code: string; notes: string }> = {
    bash: {
      code: matrix.bash,
      notes: `POSIX Bash / Termux (~ $). ${matrix.noteSuffix}`,
    },
    powershell: {
      code: matrix.powershell,
      notes: `Windows PowerShell (PS>). ${matrix.noteSuffix}`,
    },
    cmd: {
      code: matrix.cmd,
      notes: `Windows CMD / Batch (C:\\>). ${matrix.noteSuffix}`,
    },
    zsh: {
      code: matrix.zsh,
      notes: `Zsh (macOS / Kali). ${matrix.noteSuffix}`,
    },
    python: {
      code: wrapInPython(matrix, intentKind, cleaned),
      notes: 'Uses standard-library subprocess + platform detection.',
    },
    javascript: {
      code: wrapInNode(matrix, intentKind, cleaned),
      notes: 'Uses Node.js ESM node:child_process with inherited stdio.',
    },
    gs: {
      code: wrapInGoogleAppsScript(matrix, intentKind, cleaned),
      notes: 'Structured Google Apps Script (.gs) audit log wrapper.',
    },
    go: {
      code: wrapInGo(matrix, intentKind, cleaned),
      notes: 'Uses compiled Go os/exec with runtime.GOOS selection.',
    },
    rust: {
      code: wrapInRust(matrix, intentKind, cleaned),
      notes: 'Uses Rust std::process::Command with cfg!(target_os).',
    },
    csharp: {
      code: wrapInCSharp(matrix, intentKind, cleaned),
      notes: 'Uses .NET ProcessStartInfo ArgumentList (safe quoting).',
    },
  };

  const rows: ConversionTableRow[] = TOP_CONVERSION_LANGUAGES.map((spec) => ({
    spec,
    code: codeByLang[spec.id].code,
    notes: codeByLang[spec.id].notes,
  }));

  return {
    ok: true,
    blocked: false,
    detectedSource,
    detectedLabel,
    intentKind,
    normalizedCommand: cleaned,
    repairNotices,
    rows,
  };
}
