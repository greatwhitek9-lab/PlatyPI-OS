// Pure TypeScript PlatyPiOS Kali CLI & Multi-Language (Bash, Python, JavaScript) Engine
// Zero Node-only imports so both browser UI and server runtime share exact rules and templates.

export type CodeLanguageId = 'bash' | 'python' | 'javascript';

export interface CodeLanguageSpec {
  id: CodeLanguageId;
  label: string;
  extension: string;
  runtimeCommand: string;
  cliInvocation: string;
  description: string;
}

export const CODE_LANGUAGE_SPECS: CodeLanguageSpec[] = [
  {
    id: 'bash',
    label: 'Bash',
    extension: '.sh',
    runtimeCommand: '/usr/bin/bash',
    cliInvocation: 'bash',
    description: 'Kali / POSIX shell scripting for system hygiene, pipes, loops, and LAN checks.',
  },
  {
    id: 'python',
    label: 'Python 3',
    extension: '.py',
    runtimeCommand: '/usr/bin/python3',
    cliInvocation: 'python3',
    description: 'Python 3 standard library for telemetry parsing, hashing, subnet math, and log audits.',
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    extension: '.js',
    runtimeCommand: '/usr/local/bin/node',
    cliInvocation: 'node',
    description: 'Node.js JavaScript runtime for JSON capture analysis, JWT inspection, and event pipelines.',
  },
];

export interface KaliStarterScript {
  id: string;
  language: CodeLanguageId;
  filename: string;
  title: string;
  summary: string;
  code: string;
}

export const KALI_STARTER_SCRIPTS: KaliStarterScript[] = [
  {
    id: 'bash-net-audit',
    language: 'bash',
    filename: 'scripts/net_audit.sh',
    title: 'Kali Network & Lab Workspace Audit',
    summary: 'Inspects sandbox workspace structure, sample captures, and runtime versions.',
    code: `#!/usr/bin/env bash
echo "=== PlatyPiOS Kali Terminal Environment ==="
echo "User: $USER | Host: $HOSTNAME | Home: $HOME"
echo "Bash: $BASH_VERSION"
echo ""
echo "--- Workspace Captures & Scripts ---"
ls -lh "$HOME/captures" "$HOME/scripts"
echo ""
echo "--- Top SSIDs from sample_beacons.json ---"
grep -E '"ssid"|"security"|"rssi"' "$HOME/captures/sample_beacons.json" || true
`,
  },
  {
    id: 'bash-capture-summary',
    language: 'bash',
    filename: 'scripts/capture_summary.sh',
    title: 'Capture Telemetry Line & Hash Check',
    summary: 'Computes SHA-256 integrity hashes on captures and counts wordlist entries.',
    code: `#!/usr/bin/env bash
echo "--- File Integrity (SHA-256) ---"
sha256sum "$HOME/captures/sample_beacons.json" "$HOME/wordlists/top_lab_words.txt"
echo ""
echo "--- Wordlist Entry Count ---"
wc -l "$HOME/wordlists/top_lab_words.txt"
`,
  },
  {
    id: 'bash-subnet-loop',
    language: 'bash',
    filename: 'scripts/lab_subnet_check.sh',
    title: '6v6 Lab Subnet Inventory Loop',
    summary: 'Generates the RFC1918 host range inventory for a PlatyPi PvP Arena subnet.',
    code: `#!/usr/bin/env bash
SUBNET="10.42.0"
echo "=== PlatyPi 6v6 Private Lab Host Map ($SUBNET.0/24) ==="
for host in 1 10 20 30 40 50; do
  printf "  Node %-2s -> %s.%d (RFC1918 Private Lab)\\n" "$host" "$SUBNET" "$host"
done
`,
  },
  {
    id: 'py-beacon-analyzer',
    language: 'python',
    filename: 'scripts/beacon_analyzer.py',
    title: 'Wi-Fi & LoRa Beacon Telemetry Analyzer',
    summary: 'Reads ~/captures/sample_beacons.json, scores signal quality, and flags weak encryption.',
    code: `#!/usr/bin/env python3
import json
import os

capture_path = os.path.join(os.environ["HOME"], "captures", "sample_beacons.json")
with open(capture_path, "r", encoding="utf-8") as f:
    frames = json.load(f)

print(f"Loaded {len(frames)} captured beacon frame(s):")
for item in sorted(frames, key=lambda x: x["rssi"], reverse=True):
    sec = item.get("security", "Unknown")
    flag = "WEAK" if sec in ("Open", "WEP", "WPA-TKIP") else "OK"
    print(f"  [{flag:4}] {item['ssid']:20} | {item['band']:5} | {item['rssi']:4} dBm | {sec}")
`,
  },
  {
    id: 'py-hash-check',
    language: 'python',
    filename: 'scripts/hash_check.py',
    title: 'SHA-256 Digest & Wordlist Strength Checker',
    summary: 'Hashes entries from ~/wordlists/top_lab_words.txt and evaluates password entropy bits.',
    code: `#!/usr/bin/env python3
import hashlib
import math
import os

wl_path = os.path.join(os.environ["HOME"], "wordlists", "top_lab_words.txt")
with open(wl_path, "r", encoding="utf-8") as f:
    words = [line.strip() for line in f if line.strip()]

def entropy_bits(pw: str) -> float:
    charset = 0
    if any(c.islower() for c in pw): charset += 26
    if any(c.isupper() for c in pw): charset += 26
    if any(c.isdigit() for c in pw): charset += 10
    if any(not c.isalnum() for c in pw): charset += 32
    return round(len(pw) * math.log2(max(1, charset)), 1)

print(f"Auditing {len(words)} sample lab credential(s):")
for w in words[:8]:
    digest = hashlib.sha256(w.encode()).hexdigest()[:16]
    bits = entropy_bits(w)
    verdict = "STRONG" if bits >= 60 else "FAIR" if bits >= 40 else "WEAK"
    print(f"  {w:18} | sha256={digest}... | {bits:5} bits [{verdict}]")
`,
  },
  {
    id: 'py-cidr-inventory',
    language: 'python',
    filename: 'scripts/cidr_inventory.py',
    title: 'Private Lab CIDR & WireGuard Planner',
    summary: 'Uses Python ipaddress to slice private 10.42.0.0/24 and 172.24.0.0/24 lab VLANs.',
    code: `#!/usr/bin/env python3
import ipaddress

lab_net = ipaddress.ip_network("10.42.0.0/24")
print(f"Network: {lab_net} | Usable Hosts: {lab_net.num_addresses - 2}")
for idx, subnet in enumerate(lab_net.subnets(new_prefix=26), start=1):
    hosts = list(subnet.hosts())
    print(f"  VLAN-{idx}: {str(subnet):15} | First: {hosts[0]} | Last: {hosts[-1]}")
`,
  },
  {
    id: 'js-packet-parse',
    language: 'javascript',
    filename: 'scripts/packet_parse.js',
    title: 'Node.js Capture Telemetry Aggregator',
    summary: 'Parses ~/captures/sample_beacons.json and aggregates band distribution + strongest AP.',
    code: `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');

const file = path.join(process.env.HOME, 'captures', 'sample_beacons.json');
const frames = JSON.parse(fs.readFileSync(file, 'utf8'));

const byBand = {};
for (const frame of frames) {
  byBand[frame.band] = (byBand[frame.band] || 0) + 1;
}

const strongest = [...frames].sort((a, b) => b.rssi - a.rssi)[0];
console.log('Total frames parsed:', frames.length);
console.log('Frames by band:', JSON.stringify(byBand));
if (strongest) {
  console.log(\`Strongest signal: \${strongest.ssid} (\${strongest.rssi} dBm, \${strongest.security})\`);
}
`,
  },
  {
    id: 'js-jwt-inspector',
    language: 'javascript',
    filename: 'scripts/jwt_inspector.js',
    title: 'JWT Claim & Header Hygiene Inspector',
    summary: 'Safely base64url-decodes a sample lab JWT without executing or trusting unverified claims.',
    code: `#!/usr/bin/env node
const sampleJwt =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
  'eyJzdWIiOiJwbGF0eXBpLW9wIiwicm9sZSI6ImJsdWUtZGVmZW5kZXIiLCJsYWIiOiIxMC40Mi4wLjEwIn0.' +
  'sample_signature_placeholder';

function decodeB64Url(segment) {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((segment.length + 3) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
}

const [rawHdr, rawPayload] = sampleJwt.split('.');
const header = decodeB64Url(rawHdr);
const payload = decodeB64Url(rawPayload);

console.log('JWT Header :', JSON.stringify(header));
console.log('JWT Payload:', JSON.stringify(payload));
console.log('Alg check  :', header.alg === 'none' ? 'UNSAFE alg=none!' : \`Header alg=\${header.alg} (verify signature server-side)\`);
`,
  },
  {
    id: 'js-log-anomaly',
    language: 'javascript',
    filename: 'scripts/log_anomaly.js',
    title: 'SOC Auth Log Spike Detector',
    summary: 'Analyzes sample SSH/auth log lines to detect brute-force spikes by private lab IP.',
    code: `#!/usr/bin/env node
const logs = [
  '10.42.0.22 FAILED ssh user=admin',
  '10.42.0.10 ACCEPTED ssh user=platypi',
  '10.42.0.22 FAILED ssh user=root',
  '10.42.0.22 FAILED ssh user=kali',
  '10.42.0.15 ACCEPTED ssh user=blue1',
  '10.42.0.22 FAILED ssh user=ubuntu',
];

const failedByIp = new Map();
for (const line of logs) {
  if (!line.includes('FAILED')) continue;
  const ip = line.split(' ')[0];
  failedByIp.set(ip, (failedByIp.get(ip) || 0) + 1);
}

console.log('=== SOC Failed Login Tally ===');
for (const [ip, count] of failedByIp.entries()) {
  const status = count >= 3 ? 'ALERT (Rate-Limit / Block)' : 'Monitor';
  console.log(\`  \${ip.padEnd(14)} -> \${count} failures -> \${status}\`);
}
`,
  },
];

export const KALI_CLI_HELP_ENTRIES: Array<{ cmd: string; desc: string }> = [
  { cmd: 'ls [-la] [path]', desc: 'List files inside your jailed Kali workspace' },
  { cmd: 'cd [dir]', desc: 'Change working directory (~, scripts, captures, wordlists)' },
  { cmd: 'pwd / tree', desc: 'Print current directory or visual file tree' },
  { cmd: 'cat / head / tail <file>', desc: 'Inspect script, capture JSON, or wordlist contents' },
  { cmd: 'grep <pattern> <file>', desc: 'Search lines inside workspace files' },
  { cmd: 'mkdir / touch / rm / cp / mv', desc: 'Manage folders & files inside your Kali home' },
  { cmd: 'bash <file.sh> | bash -c "..."', desc: 'Execute real Bash scripts using /usr/bin/bash' },
  { cmd: 'python3 <file.py> | python3 -c "..."', desc: 'Execute real Python 3 scripts using /usr/bin/python3' },
  { cmd: 'node <file.js> | node -e "..."', desc: 'Execute real JavaScript using Node.js' },
  { cmd: 'sha256sum / md5sum / base64', desc: 'Hash or encode/decode lab artifacts & strings' },
  { cmd: 'ip a / ss -tuln / uname -a', desc: 'Inspect PlatyPiOS host identity, LAN IPs & ports' },
  { cmd: 'kali-tools / platypi', desc: 'Show installed Kali, Parrot & Windows tools + runtimes' },
  { cmd: 'tools [kali|parrot|windows]', desc: 'Inspect cross-OS pentest & security tool bridge status' },
  { cmd: 'clear / history / help', desc: 'Clear screen, inspect command history, or show help' },
];

export type SecurityToolOsScope = 'kali' | 'parrot' | 'windows';

export type SecurityToolCategory =
  | 'recon'
  | 'wireless'
  | 'credentials'
  | 'reverse'
  | 'web'
  | 'forensics'
  | 'hardware'
  | 'reporting'
  | 'defense';

export interface CrossOsToolSpec {
  id: string;
  platypiToolId?: string;
  name: string;
  kaliEquivalent: string;
  parrotEquivalent?: string;
  category: SecurityToolCategory;
  linuxBin: string;
  windowsBin: string;
  osAvailability: SecurityToolOsScope[];
  kaliPackage: string;
  parrotPackage: string;
  windowsPackage: string;
  summary: string;
  safeCommandExample: string;
  windowsCommandExample: string;
}

export const CROSS_OS_SECURITY_TOOLS: CrossOsToolSpec[] = [
  {
    id: 'nmap',
    platypiToolId: 'network-scanner-audit',
    name: 'Platypus Bill-Probe',
    kaliEquivalent: 'Nmap & Masscan',
    parrotEquivalent: 'Parrot Nmap, Zenmap & Masscan',
    category: 'recon',
    linuxBin: 'nmap',
    windowsBin: 'nmap.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y nmap masscan',
    parrotPackage: 'sudo apt install -y nmap masscan',
    windowsPackage: 'winget install Insecure.Nmap',
    summary: 'Network host discovery, port state checks, and service banner inspection.',
    safeCommandExample: 'nmap -sV 127.0.0.1',
    windowsCommandExample: 'nmap.exe -sV 127.0.0.1',
  },
  {
    id: 'theharvester',
    platypiToolId: 'kali-osint-scent-trail',
    name: 'Dingo Scent-Trail',
    kaliEquivalent: 'theHarvester, Amass & SpiderFoot',
    parrotEquivalent: 'Parrot Recon-ng, Amass & Maltego OSINT',
    category: 'recon',
    linuxBin: 'theHarvester',
    windowsBin: 'theHarvester.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y theharvester amass recon-ng spiderfoot',
    parrotPackage: 'sudo apt install -y theharvester amass recon-ng',
    windowsPackage: 'pip install theHarvester spiderfoot',
    summary: 'Passive OSINT subdomain enumeration, DNS/ASN mapping, and public intelligence gathering.',
    safeCommandExample: 'theHarvester --help',
    windowsCommandExample: 'theHarvester --help',
  },
  {
    id: 'netdiscover',
    platypiToolId: 'kali-arp-billabong-sweep',
    name: 'Billabong Net-Sweep',
    kaliEquivalent: 'Netdiscover & ARP-Scan',
    parrotEquivalent: 'Parrot Netdiscover & ARP-Scan',
    category: 'recon',
    linuxBin: 'netdiscover',
    windowsBin: 'arp.exe',
    osAvailability: ['kali', 'parrot'],
    kaliPackage: 'sudo apt install -y netdiscover arp-scan',
    parrotPackage: 'sudo apt install -y netdiscover arp-scan',
    windowsPackage: 'Built-in arp -a / winget install Insecure.Nmap',
    summary: 'Passive and active local LAN ARP discovery for spotting rogue endpoints on Pi 5 subnets.',
    safeCommandExample: 'netdiscover -h',
    windowsCommandExample: 'arp -a',
  },
  {
    id: 'tshark',
    platypiToolId: 'wireshark-tshark-bridge',
    name: 'Platypus Wire-Dive',
    kaliEquivalent: 'Wireshark / TShark',
    parrotEquivalent: 'Parrot Wireshark & TShark Dissector',
    category: 'recon',
    linuxBin: 'tshark',
    windowsBin: 'tshark.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y tshark wireshark',
    parrotPackage: 'sudo apt install -y tshark wireshark',
    windowsPackage: 'winget install WiresharkFoundation.Wireshark',
    summary: 'Deep packet capture, display filter analysis, and protocol dissection.',
    safeCommandExample: 'tshark -D',
    windowsCommandExample: 'tshark.exe -D',
  },
  {
    id: 'nikto',
    platypiToolId: 'kali-vuln-echidna-quill',
    name: 'Echidna Quill-Scanner',
    kaliEquivalent: 'Nikto, Nuclei & WPScan',
    parrotEquivalent: 'Parrot Nikto & Nuclei Scanner',
    category: 'web',
    linuxBin: 'nikto',
    windowsBin: 'nuclei.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y nikto nuclei wpscan',
    parrotPackage: 'sudo apt install -y nikto nuclei',
    windowsPackage: 'choco install nuclei -y',
    summary: 'Template-driven web vulnerability checks, security header audits, and CMS hygiene verification.',
    safeCommandExample: 'nikto -Version',
    windowsCommandExample: 'nuclei.exe -version',
  },
  {
    id: 'lynis',
    platypiToolId: 'kali-vuln-outback-auditor',
    name: 'Outback Vault-Auditor',
    kaliEquivalent: 'Lynis & OpenVAS (GVM)',
    parrotEquivalent: 'Parrot Lynis & System Hardening Audit',
    category: 'defense',
    linuxBin: 'lynis',
    windowsBin: 'powershell.exe',
    osAvailability: ['kali', 'parrot'],
    kaliPackage: 'sudo apt install -y lynis gvm',
    parrotPackage: 'sudo apt install -y lynis',
    windowsPackage: 'Use Windows Security Compliance Toolkit / OpenVAS Docker',
    summary: 'Linux and Raspberry Pi 5 system hardening compliance auditing and vulnerability checks.',
    safeCommandExample: 'lynis --version',
    windowsCommandExample: 'Get-MpComputerStatus',
  },
  {
    id: 'burp-zap',
    platypiToolId: 'kali-web-gator-proxy',
    name: 'Gator Glass-Proxy',
    kaliEquivalent: 'Burp Suite / OWASP ZAP',
    parrotEquivalent: 'Parrot OWASP ZAP, Burp & Mitmproxy',
    category: 'web',
    linuxBin: 'zaproxy',
    windowsBin: 'zap.bat',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y burpsuite zaproxy mitmproxy',
    parrotPackage: 'sudo apt install -y burpsuite zaproxy mitmproxy',
    windowsPackage: 'winget install PortSwigger.BurpSuite.Community',
    summary: 'HTTP/API proxy interceptor and authorized web application testing workbench.',
    safeCommandExample: 'zaproxy -version',
    windowsCommandExample: 'zap.bat -version',
  },
  {
    id: 'gobuster',
    platypiToolId: 'kali-web-burrow-fuzzer',
    name: 'Platypus Burrow-Fuzzer',
    kaliEquivalent: 'Gobuster, Feroxbuster & ffuf',
    parrotEquivalent: 'Parrot Gobuster, Feroxbuster & Dirsearch',
    category: 'web',
    linuxBin: 'gobuster',
    windowsBin: 'gobuster.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y gobuster feroxbuster ffuf dirb',
    parrotPackage: 'sudo apt install -y gobuster feroxbuster ffuf',
    windowsPackage: 'choco install gobuster ffuf -y',
    summary: 'High-speed web directory, virtual host, and API route discovery fuzzer for lab targets.',
    safeCommandExample: 'gobuster version',
    windowsCommandExample: 'gobuster.exe version',
  },
  {
    id: 'sqlmap',
    platypiToolId: 'kali-web-query-probe',
    name: 'Billabong Query-Probe',
    kaliEquivalent: 'SQLMap, WhatWeb & WafW00f',
    parrotEquivalent: 'Parrot SQLMap, WhatWeb & WafW00f',
    category: 'web',
    linuxBin: 'sqlmap',
    windowsBin: 'sqlmap.py',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y sqlmap whatweb wafw00f',
    parrotPackage: 'sudo apt install -y sqlmap whatweb wafw00f',
    windowsPackage: 'pip install sqlmap wafw00f',
    summary: 'Authorized SQL injection validation, web stack fingerprinting, and WAF detection.',
    safeCommandExample: 'sqlmap --version',
    windowsCommandExample: 'python sqlmap.py --version',
  },
  {
    id: 'metasploit',
    platypiToolId: 'kali-exploit-venom-console',
    name: 'Platypus Venom-Console',
    kaliEquivalent: 'Metasploit & SearchSploit',
    parrotEquivalent: 'Parrot Metasploit & ExploitDB',
    category: 'web',
    linuxBin: 'msfconsole',
    windowsBin: 'msfconsole.bat',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y metasploit-framework exploitdb',
    parrotPackage: 'sudo apt install -y metasploit-framework exploitdb',
    windowsPackage: 'choco install metasploit -y',
    summary: 'Authorized private-lab ExploitDB offline lookup and Metasploit validation console.',
    safeCommandExample: 'msfconsole -v',
    windowsCommandExample: 'msfconsole.bat -v',
  },
  {
    id: 'netexec',
    platypiToolId: 'kali-ad-wombat-mapper',
    name: 'Wombat Domain-Mapper',
    kaliEquivalent: 'Impacket, NetExec, BloodHound & Responder',
    parrotEquivalent: 'Parrot NetExec, Impacket & BloodHound',
    category: 'recon',
    linuxBin: 'nxc',
    windowsBin: 'nxc.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y netexec python3-impacket bloodhound responder evil-winrm',
    parrotPackage: 'sudo apt install -y netexec python3-impacket bloodhound responder',
    windowsPackage: 'pipx install netexec impacket',
    summary: 'Authorized Active Directory & SMB graph auditing, protocol utilities, and Responder lab diagnostics.',
    safeCommandExample: 'nxc --version',
    windowsCommandExample: 'nxc.exe --version',
  },
  {
    id: 'socat',
    platypiToolId: 'kali-pivot-tunnel-burrow',
    name: 'Platypus Tunnel-Burrow',
    kaliEquivalent: 'Chisel, Socat & Proxychains4',
    parrotEquivalent: 'Parrot Socat, Ncat & Proxychains4',
    category: 'defense',
    linuxBin: 'socat',
    windowsBin: 'ncat.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y socat ncat proxychains4 chisel',
    parrotPackage: 'sudo apt install -y socat ncat proxychains4',
    windowsPackage: 'winget install Insecure.Nmap (includes ncat)',
    summary: 'Encrypted SOCKS5 tunnels, port-forwarding relays, and multi-hop proxy chains for lab networks.',
    safeCommandExample: 'socat -V',
    windowsCommandExample: 'ncat.exe --version',
  },
  {
    id: 'john',
    platypiToolId: 'hashcat-john-exporter',
    name: 'Platypus Ripper-Cracker',
    kaliEquivalent: 'John the Ripper',
    parrotEquivalent: 'Parrot John the Ripper',
    category: 'credentials',
    linuxBin: 'john',
    windowsBin: 'john.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y john',
    parrotPackage: 'sudo apt install -y john',
    windowsPackage: 'choco install john -y',
    summary: 'Offline password hash auditing and wordlist strength verification.',
    safeCommandExample: 'john --list=formats | head -n 10',
    windowsCommandExample: 'john.exe --list=formats',
  },
  {
    id: 'hashcat',
    platypiToolId: 'hashcat-john-exporter',
    name: 'Platypus Hash-Crusher',
    kaliEquivalent: 'Hashcat 22000',
    parrotEquivalent: 'Parrot Hashcat & John the Ripper',
    category: 'credentials',
    linuxBin: 'hashcat',
    windowsBin: 'hashcat.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y hashcat',
    parrotPackage: 'sudo apt install -y hashcat',
    windowsPackage: 'choco install hashcat -y',
    summary: 'GPU/CPU-accelerated credential strength verification and WPA2/PMKID key recovery audit.',
    safeCommandExample: 'hashcat --version',
    windowsCommandExample: 'hashcat.exe --version',
  },
  {
    id: 'hydra',
    platypiToolId: 'kali-pass-dingo-lockbreaker',
    name: 'Dingo Lock-Breaker',
    kaliEquivalent: 'THC-Hydra & Medusa',
    parrotEquivalent: 'Parrot THC-Hydra & Medusa',
    category: 'credentials',
    linuxBin: 'hydra',
    windowsBin: 'hydra.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y hydra medusa ncrack',
    parrotPackage: 'sudo apt install -y hydra medusa',
    windowsPackage: 'Use Kali WSL2: sudo apt install -y hydra',
    summary: 'Authorized multi-protocol login rate-limit and lockout-policy resilience testing.',
    safeCommandExample: 'hydra -h',
    windowsCommandExample: 'hydra.exe -h',
  },
  {
    id: 'crunch',
    platypiToolId: 'kali-pass-lexicon-forge',
    name: 'Outback Lexicon-Forge',
    kaliEquivalent: 'SecLists, Crunch & CeWL',
    parrotEquivalent: 'Parrot SecLists, Crunch & CeWL',
    category: 'credentials',
    linuxBin: 'crunch',
    windowsBin: 'crunch.exe',
    osAvailability: ['kali', 'parrot'],
    kaliPackage: 'sudo apt install -y seclists crunch cewl wordlists',
    parrotPackage: 'sudo apt install -y seclists crunch cewl',
    windowsPackage: 'git clone https://github.com/danielmiessler/SecLists',
    summary: 'Custom password dictionary generator, site vocabulary builder, and Kali SecLists/RockYou vault.',
    safeCommandExample: 'crunch -v',
    windowsCommandExample: 'crunch.exe -v',
  },
  {
    id: 'aircrack-ng',
    platypiToolId: 'rf-radar-skymap',
    name: 'Platypus Horizon-Radar',
    kaliEquivalent: 'Aircrack-ng Suite',
    parrotEquivalent: 'Parrot Wireless Aircrack-ng & RTL-SDR',
    category: 'wireless',
    linuxBin: 'aircrack-ng',
    windowsBin: 'aircrack-ng.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y aircrack-ng',
    parrotPackage: 'sudo apt install -y aircrack-ng',
    windowsPackage: 'Download Aircrack-ng Win64 Suite',
    summary: '802.11 monitor mode checks, PCAP handshake verification, and WPA2/WPA3 lab auditing.',
    safeCommandExample: 'aircrack-ng --help | head -n 8',
    windowsCommandExample: 'aircrack-ng.exe --help',
  },
  {
    id: 'kismet',
    platypiToolId: 'kali-wifi-air-prowler',
    name: 'Platypus Air-Prowler',
    kaliEquivalent: 'Kismet, Wifite2 & Reaver',
    parrotEquivalent: 'Parrot Kismet, Wifite2 & Reaver',
    category: 'wireless',
    linuxBin: 'kismet',
    windowsBin: 'kismet.exe',
    osAvailability: ['kali', 'parrot'],
    kaliPackage: 'sudo apt install -y kismet wifite reaver bully',
    parrotPackage: 'sudo apt install -y kismet wifite reaver',
    windowsPackage: 'Run Kismet on Raspberry Pi 5 / Kali WSL2',
    summary: 'Continuous headless Wi-Fi, Bluetooth, and SDR wardriving daemon plus automated lab checks.',
    safeCommandExample: 'kismet --version',
    windowsCommandExample: 'kismet --version',
  },
  {
    id: 'ubertooth',
    platypiToolId: 'ubertooth-one-ble-lab',
    name: 'Koala Ubertooth-One Lab',
    kaliEquivalent: 'Ubertooth-BTLE, Ubertooth-SpecAn & Ubertooth-RX',
    parrotEquivalent: 'Parrot Ubertooth 2.4 GHz BLE Sniffer',
    category: 'wireless',
    linuxBin: 'ubertooth-util',
    windowsBin: 'usbipd.exe',
    osAvailability: ['kali', 'parrot'],
    kaliPackage: 'sudo apt install -y ubertooth libbtbb1',
    parrotPackage: 'sudo apt install -y ubertooth libbtbb1',
    windowsPackage: 'Zadig WinUSB (1D50:6002) or usbipd-win -> WSL2 Kali',
    summary: 'Passive BLE Ch 37/38/39 connection following, 2.4 GHz CC2400 spectrum analysis, and Classic BT LAP/UAP surveys.',
    safeCommandExample: 'ubertooth-util -v',
    windowsCommandExample: 'usbipd.exe list',
  },
  {
    id: 'bettercap',
    platypiToolId: 'kali-sniff-koala-stealth',
    name: 'Koala Stealth-Mask',
    kaliEquivalent: 'Bettercap, Ettercap & Macchanger',
    parrotEquivalent: 'Parrot Bettercap, Ettercap & Macchanger',
    category: 'wireless',
    linuxBin: 'bettercap',
    windowsBin: 'bettercap.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y bettercap ettercap-text-only macchanger',
    parrotPackage: 'sudo apt install -y bettercap ettercap-text-only macchanger',
    windowsPackage: 'choco install bettercap -y',
    summary: 'Modular Wi-Fi/BLE/LAN telemetry sniffing, authorized MITM diagnostics, and MAC privacy spoofing.',
    safeCommandExample: 'bettercap -version',
    windowsCommandExample: 'bettercap.exe -version',
  },
  {
    id: 'ghidra',
    platypiToolId: 'kali-rev-wombat-decompiler',
    name: 'Wombat Relic-Decompiler',
    kaliEquivalent: 'Ghidra & GDB-PEDA',
    parrotEquivalent: 'Parrot Ghidra, GDB & Binary Tools',
    category: 'reverse',
    linuxBin: 'ghidra',
    windowsBin: 'ghidraRun.bat',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y ghidra gdb python3-pwntools',
    parrotPackage: 'sudo apt install -y ghidra gdb',
    windowsPackage: 'choco install ghidra -y',
    summary: 'NSA reverse-engineering suite, ARM64/x86 binary decompiler, and GDB interactive debugging.',
    safeCommandExample: 'ghidra --help',
    windowsCommandExample: 'ghidraRun.bat',
  },
  {
    id: 'binwalk',
    platypiToolId: 'kali-rev-wombat-firmware',
    name: 'Wombat Firmware-Cracker',
    kaliEquivalent: 'Binwalk, Radare2 & Rizin',
    parrotEquivalent: 'Parrot Binwalk, Radare2 & Rizin',
    category: 'reverse',
    linuxBin: 'binwalk',
    windowsBin: 'r2.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y binwalk radare2 rizin',
    parrotPackage: 'sudo apt install -y binwalk radare2 rizin',
    windowsPackage: 'choco install radare2 -y',
    summary: 'Embedded router/IoT firmware unpacking, SquashFS extraction, and binary disassembly.',
    safeCommandExample: 'binwalk --help',
    windowsCommandExample: 'r2.exe -v',
  },
  {
    id: 'apktool',
    platypiToolId: 'kali-rev-apk-dissector',
    name: 'Platypus APK-Dissector',
    kaliEquivalent: 'APKTool & JADX',
    parrotEquivalent: 'Parrot APKTool, JADX & ADB',
    category: 'reverse',
    linuxBin: 'apktool',
    windowsBin: 'apktool.bat',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y apktool jadx adb',
    parrotPackage: 'sudo apt install -y apktool jadx adb',
    windowsPackage: 'choco install apktool jadx -y',
    summary: 'Android APK manifest inspection, DEX/Java decompilation, and PlatyPi companion app auditing.',
    safeCommandExample: 'apktool --version',
    windowsCommandExample: 'apktool.bat --version',
  },
  {
    id: 'sleuthkit',
    platypiToolId: 'kali-forensics-dingo-relic',
    name: 'Dingo Relic-Forensics',
    kaliEquivalent: 'Autopsy, Sleuth Kit & Volatility 3',
    parrotEquivalent: 'Parrot Forensics Autopsy, Sleuth Kit & Foremost',
    category: 'forensics',
    linuxBin: 'fls',
    windowsBin: 'autopsy64.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y autopsy sleuthkit volatility3 foremost',
    parrotPackage: 'sudo apt install -y autopsy sleuthkit foremost',
    windowsPackage: 'winget install SleuthKit.Autopsy',
    summary: 'Digital forensics disk timeline inspection, RAM dump analysis (Volatility 3), and file carving.',
    safeCommandExample: 'fls -V',
    windowsCommandExample: 'autopsy64.exe --version',
  },
  {
    id: 'exiftool',
    platypiToolId: 'kali-forensics-echidna-sifter',
    name: 'Echidna Artifact-Sifter',
    kaliEquivalent: 'ExifTool, YARA & TestDisk',
    parrotEquivalent: 'Parrot ExifTool, YARA & TestDisk',
    category: 'forensics',
    linuxBin: 'exiftool',
    windowsBin: 'exiftool.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y libimage-exiftool-perl yara testdisk',
    parrotPackage: 'sudo apt install -y libimage-exiftool-perl yara testdisk',
    windowsPackage: 'choco install exiftool yara -y',
    summary: 'Metadata inspection and stripping, YARA malware signature scanning, and partition recovery.',
    safeCommandExample: 'exiftool -ver',
    windowsCommandExample: 'exiftool.exe -ver',
  },
  {
    id: 'flashrom',
    platypiToolId: 'kali-hw-silicon-probe',
    name: 'Wombat Silicon-Probe',
    kaliEquivalent: 'Flashrom, OpenOCD & Minicom',
    parrotEquivalent: 'Parrot Flashrom, OpenOCD & Minicom',
    category: 'hardware',
    linuxBin: 'flashrom',
    windowsBin: 'openocd.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y flashrom openocd minicom screen',
    parrotPackage: 'sudo apt install -y flashrom openocd minicom',
    windowsPackage: 'choco install openocd -y',
    summary: 'SPI/EEPROM flash dumping, JTAG/SWD chip debugging, and UART serial console on Pi 5 GPIO.',
    safeCommandExample: 'flashrom --version',
    windowsCommandExample: 'openocd.exe --version',
  },
  {
    id: 'cherrytree',
    platypiToolId: 'kali-report-field-dossier',
    name: 'Outback Field-Dossier',
    kaliEquivalent: 'CherryTree, Faraday & GoPhish',
    parrotEquivalent: 'Parrot CherryTree Engagement Notes',
    category: 'reporting',
    linuxBin: 'cherrytree',
    windowsBin: 'cherrytree.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y cherrytree python3-faraday set gophish',
    parrotPackage: 'sudo apt install -y cherrytree',
    windowsPackage: 'winget install GiuseppePenone.CherryTree',
    summary: 'Structured engagement notes, vulnerability reporting trees, and phishing-awareness labs.',
    safeCommandExample: 'cherrytree --version',
    windowsCommandExample: 'cherrytree.exe --version',
  },
  {
    id: 'anonsurf-parrot',
    platypiToolId: 'tor-privacy-router',
    name: 'Gator Onion-Shield',
    kaliEquivalent: 'Parrot AnonSurf, Tor & Privacy Stack',
    parrotEquivalent: 'Parrot AnonSurf & Tor Transproxy',
    category: 'defense',
    linuxBin: 'anonsurf',
    windowsBin: 'netsh.exe',
    osAvailability: ['parrot', 'kali'],
    kaliPackage: 'Use Tor / proxychains4 (sudo apt install -y tor proxychains4)',
    parrotPackage: 'Pre-installed on Parrot Security OS (anonsurf status)',
    windowsPackage: 'Use WireGuard / Tor Expert Bundle on Windows',
    summary: 'Parrot OS & Kali system-wide privacy routing and network anonymization wrapper.',
    safeCommandExample: 'anonsurf status',
    windowsCommandExample: 'netsh interface show interface',
  },
  {
    id: 'suricata',
    platypiToolId: 'kali-defense-sentinel-ids',
    name: 'Gator Sentinel-IDS',
    kaliEquivalent: 'Suricata IDS / Zeek',
    parrotEquivalent: 'Parrot Suricata IDS & Packet Monitor',
    category: 'defense',
    linuxBin: 'suricata',
    windowsBin: 'suricata.exe',
    osAvailability: ['kali', 'parrot', 'windows'],
    kaliPackage: 'sudo apt install -y suricata zeek',
    parrotPackage: 'sudo apt install -y suricata',
    windowsPackage: 'winget install OISF.Suricata',
    summary: 'Real-time intrusion detection signatures and live SOC alert telemetry.',
    safeCommandExample: 'suricata -V',
    windowsCommandExample: 'suricata.exe -V',
  },
  {
    id: 'firejail',
    platypiToolId: 'parrot-sandbox-koala-vault',
    name: 'Koala Sand-Vault',
    kaliEquivalent: 'Firejail & AppArmor Sandbox',
    parrotEquivalent: 'Parrot Firejail, AppArmor & GUFW Sandbox',
    category: 'defense',
    linuxBin: 'firejail',
    windowsBin: 'powershell.exe',
    osAvailability: ['parrot', 'kali'],
    kaliPackage: 'sudo apt install -y firejail apparmor-utils ufw',
    parrotPackage: 'sudo apt install -y firejail apparmor-utils gufw',
    windowsPackage: 'Use Windows Sandbox / Defender Application Guard',
    summary: 'Parrot Security OS application sandboxing (Firejail), AppArmor confinement, and GUFW host isolation.',
    safeCommandExample: 'firejail --version',
    windowsCommandExample: 'Get-WindowsOptionalFeature -Online -FeatureName Containers-DisposableClientVM',
  },
  {
    id: 'onionshare',
    platypiToolId: 'parrot-anon-drop-vault',
    name: 'Gator Drop-Vault',
    kaliEquivalent: 'OnionShare & MAT2 Metadata Cleaner',
    parrotEquivalent: 'Parrot OnionShare & MAT2 Anonymizer',
    category: 'defense',
    linuxBin: 'mat2',
    windowsBin: 'onionshare-cli.exe',
    osAvailability: ['parrot', 'kali', 'windows'],
    kaliPackage: 'sudo apt install -y onionshare mat2 tor',
    parrotPackage: 'sudo apt install -y onionshare mat2 tor',
    windowsPackage: 'winget install MicahLee.OnionShare',
    summary: 'Anonymous Tor onion file sharing (OnionShare) paired with EXIF/PDF document metadata sanitization (MAT2).',
    safeCommandExample: 'mat2 --version',
    windowsCommandExample: 'onionshare-cli.exe --version',
  },
  {
    id: 'airgeddon',
    platypiToolId: 'parrot-airgeddon-prowler',
    name: 'Dingo Air-Matrix',
    kaliEquivalent: 'Airgeddon & Wifite 1 / 2 / 3',
    parrotEquivalent: 'Parrot Airgeddon, Wifite 1/2/3 & Pixiewps',
    category: 'wireless',
    linuxBin: 'wifite',
    windowsBin: 'wsl.exe',
    osAvailability: ['parrot', 'kali', 'windows'],
    kaliPackage: 'sudo apt install -y wifite pixiewps aircrack-ng (Wifite2; v1/v3 via GitHub)',
    parrotPackage: 'sudo apt install -y airgeddon wifite pixiewps (Wifite2; v1/v3 via GitHub)',
    windowsPackage: 'Windows 10/11: Use native Wifit3 (derv82/wifit3) via WinUSB/Zadig, or run Wifite 1/2 in WSL2 (usbipd-win) / Pi 5',
    summary: 'Wireless audit catalog covering Airgeddon, Wifite v1 (legacy Python 2), Wifite2 (Python 3), Wifite3/Wifit3, and Pixiewps for authorized lab verification.',
    safeCommandExample: 'wifite --help',
    windowsCommandExample: 'wsl -d kali-linux -- wifite --help',
  },
  {
    id: 'wifit3',
    platypiToolId: 'wifit3-native-windows',
    name: 'Dingo Wifit3 (Native Windows USB)',
    kaliEquivalent: 'Wifit3 / Wifite 3 (derv82/wifit3)',
    parrotEquivalent: 'Wifit3 Cross-Platform USB Auditor',
    category: 'wireless',
    linuxBin: 'wifit3',
    windowsBin: 'wifit3-windows-x64.exe',
    osAvailability: ['windows', 'kali', 'parrot'],
    kaliPackage: 'git clone https://github.com/derv82/wifit3.git && cd wifit3 && uv sync',
    parrotPackage: 'git clone https://github.com/derv82/wifit3.git && cd wifit3 && uv sync',
    windowsPackage: 'Download wifit3-windows-x64.exe (GitHub Releases) or uv run wifit3 + Zadig WinUSB driver (AR9271 / MT7921AU / RTL8812AU)',
    summary: 'Native cross-platform pure-Python 3 Wifite 3 rewrite (derv82/wifit3) communicating directly with supported USB Wi-Fi adapters in userland via PyUSB/WinUSB on Windows 10/11, Linux, macOS, and Pi 5.',
    safeCommandExample: 'wifit3 --help',
    windowsCommandExample: 'wifit3-windows-x64.exe --help',
  },
  {
    id: 'win-secops',
    platypiToolId: 'defense-osint-suite',
    name: 'Outback Windows-Guard',
    kaliEquivalent: 'Windows SecOps, Sysinternals & Defender',
    parrotEquivalent: 'Parrot OSINT Dig, Whois & GUFW Hardening',
    category: 'defense',
    linuxBin: 'ss',
    windowsBin: 'powershell.exe',
    osAvailability: ['windows'],
    kaliPackage: 'Linux equivalents: ss, ufw, nft, lynis',
    parrotPackage: 'Parrot equivalents: ss, gufw, firejail',
    windowsPackage: 'Built into Windows 10/11 + winget install Microsoft.Sysinternals.Suite',
    summary: 'Windows Firewall, NetTCPConnection, Wi-Fi WLAN profiles, Sysmon, and Defender telemetry.',
    safeCommandExample: 'ss -tuln',
    windowsCommandExample: 'Get-NetFirewallProfile | Select-Object Name,Enabled',
  },
];

export const KALI_AUTOCOMPLETE_COMMANDS = [
  'ls',
  'll',
  'cd',
  'pwd',
  'cat',
  'head',
  'tail',
  'grep',
  'find',
  'mkdir',
  'touch',
  'rm',
  'cp',
  'mv',
  'echo',
  'wc',
  'sort',
  'uniq',
  'tree',
  'clear',
  'history',
  'help',
  'whoami',
  'id',
  'hostname',
  'uname',
  'date',
  'env',
  'which',
  'sha256sum',
  'md5sum',
  'base64',
  'ip',
  'ifconfig',
  'ss',
  'kali-tools',
  'platypi',
  'tools',
  'nmap',
  'theHarvester',
  'netdiscover',
  'tshark',
  'nikto',
  'lynis',
  'zaproxy',
  'gobuster',
  'sqlmap',
  'msfconsole',
  'nxc',
  'socat',
  'john',
  'hashcat',
  'hydra',
  'crunch',
  'aircrack-ng',
  'kismet',
  'bettercap',
  'ubertooth-util',
  'ubertooth-btle',
  'ubertooth-rx',
  'ubertooth-specan',
  'ghidra',
  'binwalk',
  'apktool',
  'fls',
  'exiftool',
  'flashrom',
  'cherrytree',
  'anonsurf',
  'suricata',
  'firejail',
  'mat2',
  'onionshare-cli',
  'wifite',
  'wifit3',
  'wifit3-windows-x64.exe',
  'airgeddon',
  'bash',
  'python3',
  'python',
  'node',
  'js',
];

const BLOCKED_SANDBOX_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;?\s*:/,
    reason: 'Fork-bomb process exhaustion patterns are blocked in the PlatyPiOS sandbox.',
  },
  {
    pattern: /\brm\s+(-[a-zA-Z]*r[a-zA-Z]*f?|-[a-zA-Z]*f[a-zA-Z]*r?)\s+\/(\s|$|\*)/i,
    reason: 'Root filesystem deletion commands are blocked.',
  },
  {
    pattern: /\b(mkfs(\.[a-z0-9]+)?|fdisk|parted|shutdown|reboot|poweroff|halt|init\s+0)\b/i,
    reason: 'Disk formatting and host power commands are disabled in the sandbox.',
  },
  {
    pattern: /\/etc\/(shadow|sudoers|passwd)|\/proc\/self\/environ|\/app\/applet|(?:^|[\s/\\'"])\.env(?:\.local|\.production|\.development)?(?:$|[\s'"/])/i,
    reason: 'Access to host system credentials, environment files, or app source root is blocked.',
  },
  {
    pattern: /169\.254\.169\.254|metadata\.google\.internal|metadata\.azure/i,
    reason: 'Cloud instance metadata endpoints are blocked.',
  },
  {
    pattern: /\b(nc|ncat|netcat)\b[^\n]*\s-e\s|\/dev\/tcp\//i,
    reason: 'Interactive reverse-shell constructs are blocked in the PlatyPiOS sandbox.',
  },
  {
    pattern: /\b(sudo|su\s+-|passwd|chown\s+root|chmod\s+[0-7]*777\s+\/)\b/i,
    reason: 'Host privilege escalation commands are disabled in the unprivileged sandbox.',
  },
];

export function validateSandboxCode(
  code: string,
  language: CodeLanguageId
): { valid: boolean; error?: string } {
  if (typeof code !== 'string') {
    return { valid: false, error: 'Code payload must be text.' };
  }
  if (!code.trim()) {
    return { valid: false, error: `Write or load a ${language} script before running.` };
  }
  if (code.length > 8192) {
    return { valid: false, error: 'Script size is limited to 8,192 characters per sandbox run.' };
  }
  for (const rule of BLOCKED_SANDBOX_PATTERNS) {
    if (rule.pattern.test(code)) {
      return { valid: false, error: rule.reason };
    }
  }
  // Guard Python / Node scripts from reading parent directories or /etc /app
  if (language === 'python' || language === 'javascript') {
    if (/(open|readFile|readFileSync|readdir|readdirSync|chdir)\s*\(\s*['"](\/etc|\/app|\/proc|\/root|\/var)/i.test(code)) {
      return {
        valid: false,
        error: 'Scripts are confined to your PlatyPiOS Kali home workspace ($HOME / ~).',
      };
    }
  }
  return { valid: true };
}

export function validateCliLine(line: string): { valid: boolean; error?: string } {
  if (typeof line !== 'string') {
    return { valid: false, error: 'Command must be a string.' };
  }
  if (line.length > 1024) {
    return { valid: false, error: 'Command line length is capped at 1,024 characters.' };
  }
  for (const rule of BLOCKED_SANDBOX_PATTERNS) {
    if (rule.pattern.test(line)) {
      return { valid: false, error: rule.reason };
    }
  }
  return { valid: true };
}

export function sanitizeSessionId(raw: unknown): string {
  if (typeof raw !== 'string') return 'default';
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  return cleaned.length >= 4 ? cleaned : 'default';
}

export function tokenizeShellCommand(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escaping = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (escaping) {
      current += ch;
      escaping = false;
      continue;
    }
    if (ch === '\\' && quote !== "'") {
      escaping = true;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

export function formatKaliPromptLines(displayCwd: string, user = 'platypi', host = 'kali'): {
  topLine: string;
  bottomLine: string;
} {
  return {
    topLine: `┌──(${user}㉿${host})-[${displayCwd || '~'}]`,
    bottomLine: '└─$ ',
  };
}
