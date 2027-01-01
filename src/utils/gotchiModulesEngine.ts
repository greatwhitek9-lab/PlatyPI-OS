/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure defensive analysis helpers for Gotchi specialty modules:
 * - Gatorgotchi: passive detection of deauth floods, ARP/gateway MITM, and evil-twin spoofing.
 * - Wombatgotchi: firmware magic-byte / header triage.
 * - Echidnagotchi: OWASP HTTP security header & CSP audit.
 * - Dingogotchi: passive SPF / DMARC record posture check.
 * - Tassiegotchi: CVSS v3.1 simplified base score calculator.
 * - CassoGotchi: IPv4 CIDR subnet & segmentation calculator.
 *
 * Strictly passive & defensive: zero offensive attack execution or packet injection.
 */

export type ThreatCategory = 'deauth' | 'mitm' | 'spoofing';
export type ThreatSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface ThreatFinding {
  id: string;
  category: ThreatCategory;
  severity: ThreatSeverity;
  title: string;
  evidence: string;
  mitigation: string;
}

export interface ArpEntry {
  ip: string;
  mac: string;
}

export interface ApObservation {
  ssid: string;
  bssid: string;
  security: string;
  channel: number;
  rssiDbm?: number;
}

export interface DeauthStatsInput {
  deauthFramesPerMin: number;
  disassocFramesPerMin: number;
  uniqueTargetCount?: number;
  reasonCodes?: number[];
}

export function analyzeDeauthFloodIndicators(input: DeauthStatsInput): ThreatFinding[] {
  const findings: ThreatFinding[] = [];
  const total = Math.max(0, input.deauthFramesPerMin) + Math.max(0, input.disassocFramesPerMin);
  if (total === 0) return findings;

  const isBroadcastSurge = (input.uniqueTargetCount ?? 0) >= 3;
  const suspiciousReason = (input.reasonCodes ?? []).some((c) => c === 1 || c === 2 || c === 7 || c === 9);

  if (total >= 30 || (total >= 15 && isBroadcastSurge)) {
    findings.push({
      id: 'deauth-flood-high',
      category: 'deauth',
      severity: total >= 60 ? 'critical' : 'high',
      title: 'Potential 802.11 Deauthentication / Disassociation Flood',
      evidence: `${input.deauthFramesPerMin} deauth + ${input.disassocFramesPerMin} disassoc frames/min${
        isBroadcastSurge ? ` across ${input.uniqueTargetCount} clients` : ''
      }.`,
      mitigation:
        'Enable 802.11w Protected Management Frames (PMF = Required) on WPA2/WPA3 APs, verify client reconnect stability, and monitor RSSI/channel history in CapturesLab.',
    });
  } else if (total >= 8 || suspiciousReason) {
    findings.push({
      id: 'deauth-spike-elevated',
      category: 'deauth',
      severity: 'medium',
      title: 'Elevated Management Disconnect Frames',
      evidence: `${total} disconnect frames/min${
        suspiciousReason ? ` with reason code(s) ${(input.reasonCodes ?? []).join(', ')}` : ''
      }.`,
      mitigation:
        'Check for roaming clients or AP power/interference before escalating. Confirm PMF is enabled on critical SSIDs.',
    });
  }
  return findings;
}

export function parseArpTableText(raw: string): ArpEntry[] {
  const entries: ArpEntry[] = [];
  const lineRe = /\b(\d{1,3}(?:\.\d{1,3}){3})\b.*?([0-9a-fA-F]{2}(?:[:-][0-9a-fA-F]{2}){5})/;
  for (const line of String(raw ?? '').split(/\r?\n/)) {
    const m = lineRe.exec(line);
    if (!m) continue;
    const mac = m[2].replace(/-/g, ':').toLowerCase();
    if (mac === 'ff:ff:ff:ff:ff:ff' || mac === '00:00:00:00:00:00') continue;
    entries.push({ ip: m[1], mac });
  }
  return entries;
}

export function analyzeMitmArpAnomalies(entries: ArpEntry[], expectedGatewayIp?: string): ThreatFinding[] {
  const findings: ThreatFinding[] = [];
  const macToIps = new Map<string, Set<string>>();
  const ipToMacs = new Map<string, Set<string>>();

  for (const e of entries) {
    const normMac = e.mac.toLowerCase().replace(/-/g, ':');
    if (!macToIps.has(normMac)) macToIps.set(normMac, new Set());
    macToIps.get(normMac)!.add(e.ip);
    if (!ipToMacs.has(e.ip)) ipToMacs.set(e.ip, new Set());
    ipToMacs.get(e.ip)!.add(normMac);
  }

  for (const [ip, macs] of ipToMacs.entries()) {
    if (macs.size > 1) {
      const isGw = expectedGatewayIp && ip === expectedGatewayIp.trim();
      findings.push({
        id: `mitm-dup-ip-${ip}`,
        category: 'mitm',
        severity: isGw ? 'critical' : 'high',
        title: isGw ? 'Conflicting MAC Addresses for Default Gateway' : `Conflicting MAC Addresses for ${ip}`,
        evidence: `${ip} maps to ${Array.from(macs).join(', ')}.`,
        mitigation:
          'Verify legitimate dual-NIC/failover hardware. Otherwise isolate the offending switch port, enable Dynamic ARP Inspection (DAI), and pin static ARP for the gateway if needed.',
      });
    }
  }

  for (const [mac, ips] of macToIps.entries()) {
    if (ips.size >= 3) {
      findings.push({
        id: `mitm-multi-ip-${mac}`,
        category: 'mitm',
        severity: 'high',
        title: 'Single MAC Claiming Multiple IPv4 Addresses',
        evidence: `${mac} is associated with ${ips.size} IPs: ${Array.from(ips).slice(0, 6).join(', ')}.`,
        mitigation:
          'Confirm whether this host is a router/proxy/VM bridge. If unexpected, audit DHCP snooping logs and check for ARP spoofing on the LAN segment.',
      });
    }
  }
  return findings;
}

export function analyzeEvilTwinSpoofing(observations: ApObservation[]): ThreatFinding[] {
  const findings: ThreatFinding[] = [];
  const bySsid = new Map<string, ApObservation[]>();

  for (const ap of observations) {
    const ssid = ap.ssid.trim();
    if (!ssid || ssid === '<hidden>') continue;
    if (!bySsid.has(ssid)) bySsid.set(ssid, []);
    bySsid.get(ssid)!.push(ap);
  }

  for (const [ssid, list] of bySsid.entries()) {
    if (list.length < 2) continue;
    const secSet = new Set(list.map((a) => a.security.trim().toUpperCase() || 'UNKNOWN'));
    const hasOpen = Array.from(secSet).some((s) => s.includes('OPEN') || s === 'NONE');
    const hasEncrypted = Array.from(secSet).some((s) => s.includes('WPA') || s.includes('SAE') || s.includes('802.1X'));

    if (hasOpen && hasEncrypted) {
      findings.push({
        id: `spoof-downgrade-${ssid}`,
        category: 'spoofing',
        severity: 'critical',
        title: `Possible Evil-Twin Security Downgrade on "${ssid}"`,
        evidence: `SSID advertises conflicting security profiles: ${Array.from(secSet).join(' vs ')}.`,
        mitigation:
          'Do not connect to the unencrypted BSSID. Disable auto-join on clients, compare BSSIDs against your known AP inventory, and report rogue hardware on your managed property.',
      });
    } else if (secSet.size > 1) {
      findings.push({
        id: `spoof-sec-mismatch-${ssid}`,
        category: 'spoofing',
        severity: 'medium',
        title: `Mixed Encryption Modes Detected for "${ssid}"`,
        evidence: `BSSIDs for "${ssid}" report different modes: ${Array.from(secSet).join(', ')}.`,
        mitigation:
          'Verify whether an AP transition mode (e.g., WPA2/WPA3) is intentionally configured. Align all APs to a consistent WPA3-SAE or WPA2-AES policy.',
      });
    }

    const ouis = new Set(list.map((a) => a.bssid.slice(0, 8).toUpperCase()));
    if (ouis.size >= 3) {
      findings.push({
        id: `spoof-oui-spread-${ssid}`,
        category: 'spoofing',
        severity: 'medium',
        title: `Multiple Hardware Vendors Broadcasting "${ssid}"`,
        evidence: `${ouis.size} distinct OUI prefixes seen across ${list.length} BSSIDs (${Array.from(ouis).slice(0, 4).join(', ')}).`,
        mitigation:
          'Cross-check your authorized AP BSSID inventory to ensure no unauthorized repeater or rogue AP is imitating your SSID.',
      });
    }
  }
  return findings;
}

export interface FirmwareSignatureResult {
  format: string;
  confidence: 'exact' | 'probable' | 'unknown';
  magicHex: string;
  notes: string;
}

export function identifyFirmwareMagicBytes(bytes: Uint8Array): FirmwareSignatureResult {
  const hex = Array.from(bytes.slice(0, 8))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(' ')
    .toUpperCase();

  if (bytes.length >= 4 && bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) {
    return { format: 'ELF Executable / Firmware Object', confidence: 'exact', magicHex: hex, notes: 'Standard Linux/embedded ELF binary (check architecture via readelf).' };
  }
  if (bytes.length >= 2 && bytes[0] === 0x4d && bytes[1] === 0x5a) {
    return { format: 'PE / DOS Executable (MZ)', confidence: 'exact', magicHex: hex, notes: 'Windows executable or UEFI EFI image.' };
  }
  if (bytes.length >= 4 && bytes[0] === 0x68 && bytes[1] === 0x73 && bytes[2] === 0x71 && bytes[3] === 0x73) {
    return { format: 'SquashFS (little-endian)', confidence: 'exact', magicHex: hex, notes: 'Common compressed read-only router/IoT root filesystem.' };
  }
  if (bytes.length >= 4 && bytes[0] === 0x73 && bytes[1] === 0x71 && bytes[2] === 0x73 && bytes[3] === 0x68) {
    return { format: 'SquashFS (big-endian)', confidence: 'exact', magicHex: hex, notes: 'Big-endian embedded SquashFS root filesystem.' };
  }
  if (bytes.length >= 4 && bytes[0] === 0x27 && bytes[1] === 0x05 && bytes[2] === 0x19 && bytes[3] === 0x56) {
    return { format: 'U-Boot uImage Header', confidence: 'exact', magicHex: hex, notes: 'Embedded bootloader image header containing kernel/ramdisk metadata.' };
  }
  if (bytes.length >= 4 && bytes[0] === 0x0a && bytes[1] === 0x0d && bytes[2] === 0x0d && bytes[3] === 0x0a) {
    return { format: 'PCAPNG Capture File', confidence: 'exact', magicHex: hex, notes: 'Wireshark Next-Generation Section Header Block.' };
  }
  if (bytes.length >= 4 && ((bytes[0] === 0xd4 && bytes[1] === 0xc3 && bytes[2] === 0xb2 && bytes[3] === 0xa1) || (bytes[0] === 0xa1 && bytes[1] === 0xb2 && bytes[2] === 0xc3 && bytes[3] === 0xd4))) {
    return { format: 'libpcap Capture File', confidence: 'exact', magicHex: hex, notes: 'Standard Wireshark/tcpdump binary packet capture.' };
  }
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    return { format: 'gzip Compressed Archive', confidence: 'exact', magicHex: hex, notes: 'Compressed tarball, initramfs, or firmware image.' };
  }
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return { format: 'ZIP / APK / JAR Archive', confidence: 'exact', magicHex: hex, notes: 'Container archive (verify contents and signatures before extracting).' };
  }
  if (bytes.length >= 8 && bytes[0] === 0x55 && bytes[1] === 0x46 && bytes[2] === 0x32 && bytes[3] === 0x0a) {
    return { format: 'Microsoft UF2 Bootloader Image', confidence: 'exact', magicHex: hex, notes: 'USB Flashing Format used by nRF52840 / Heltec T114 / RP2040 boards.' };
  }
  return { format: 'Unrecognized / Raw Binary', confidence: 'unknown', magicHex: hex || '(empty)', notes: 'Header did not match known signatures; inspect entropy and offset strings.' };
}

export interface HeaderAuditResult {
  score: number;
  checks: Array<{
    header: string;
    present: boolean;
    value: string;
    recommendation: string;
  }>;
}

const REQUIRED_SECURITY_HEADERS: Array<{ key: string; label: string; recommendation: string }> = [
  { key: 'content-security-policy', label: 'Content-Security-Policy', recommendation: "Define a strict default-src 'self' policy to limit script injection." },
  { key: 'strict-transport-security', label: 'Strict-Transport-Security', recommendation: 'Set max-age=31536000; includeSubDomains over HTTPS.' },
  { key: 'x-content-type-options', label: 'X-Content-Type-Options', recommendation: 'Set to nosniff to prevent MIME-type sniffing.' },
  { key: 'x-frame-options', label: 'X-Frame-Options', recommendation: 'Set DENY or SAMEORIGIN (or CSP frame-ancestors) to guard against clickjacking.' },
  { key: 'referrer-policy', label: 'Referrer-Policy', recommendation: 'Use strict-origin-when-cross-origin or no-referrer.' },
  { key: 'permissions-policy', label: 'Permissions-Policy', recommendation: 'Restrict unused browser features (camera, microphone, geolocation).' },
];

export function auditOwaspHttpHeaders(rawHeaders: string): HeaderAuditResult {
  const map = new Map<string, string>();
  for (const line of String(rawHeaders ?? '').split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key && val) map.set(key, val);
  }

  const checks = REQUIRED_SECURITY_HEADERS.map((item) => {
    const value = map.get(item.key) ?? '';
    return {
      header: item.label,
      present: value.length > 0,
      value,
      recommendation: item.recommendation,
    };
  });
  const presentCount = checks.filter((c) => c.present).length;
  return {
    score: Math.round((presentCount / checks.length) * 100),
    checks,
  };
}

export interface EmailDnsPostureResult {
  hasSpf: boolean;
  spfStatus: string;
  hasDmarc: boolean;
  dmarcPolicy: string;
  recommendations: string[];
}

export function auditEmailDnsTxtRecords(rawTxt: string): EmailDnsPostureResult {
  const text = String(rawTxt ?? '');
  const hasSpf = /v=spf1\b/i.test(text);
  const spfMatch = /v=spf1[^\r\n"]*/i.exec(text);
  const hasStrictSpf = spfMatch ? /\s-all\b/.test(spfMatch[0]) : false;
  const hasDmarc = /v=dmarc1\b/i.test(text);
  const policyMatch = /\bp=(none|quarantine|reject)\b/i.exec(text);
  const dmarcPolicy = policyMatch ? policyMatch[1].toLowerCase() : hasDmarc ? 'unspecified' : 'missing';

  const recommendations: string[] = [];
  if (!hasSpf) recommendations.push('Add a v=spf1 TXT record authorizing only legitimate mail senders.');
  else if (!hasStrictSpf) recommendations.push('Review SPF qualifier: transition from ~all/?all toward -all once senders are verified.');
  if (!hasDmarc) recommendations.push('Publish a _dmarc TXT record (start with p=none + rua monitoring, then move to quarantine/reject).');
  else if (dmarcPolicy === 'none') recommendations.push('DMARC is in monitoring-only mode (p=none); plan migration to p=quarantine or p=reject.');

  return {
    hasSpf,
    spfStatus: !hasSpf ? 'missing' : hasStrictSpf ? 'strict (-all)' : 'soft/neutral',
    hasDmarc,
    dmarcPolicy,
    recommendations,
  };
}

export function computeCvssQuickScore(params: {
  attackVector: 'N' | 'A' | 'L' | 'P';
  attackComplexity: 'L' | 'H';
  privilegesRequired: 'N' | 'L' | 'H';
  userInteraction: 'N' | 'R';
  impactLevel: 'L' | 'M' | 'H';
}): { score: number; severity: ThreatSeverity | 'none' } {
  const av = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }[params.attackVector];
  const ac = { L: 0.77, H: 0.44 }[params.attackComplexity];
  const pr = { N: 0.85, L: 0.62, H: 0.27 }[params.privilegesRequired];
  const ui = { N: 0.85, R: 0.62 }[params.userInteraction];
  const imp = { L: 0.22, M: 0.42, H: 0.56 }[params.impactLevel];
  const iss = 1 - Math.pow(1 - imp, 3);
  const exploitability = 8.22 * av * ac * pr * ui;
  const raw = iss <= 0 ? 0 : Math.min(10, Math.ceil((6.42 * iss + exploitability) * 10) / 10);
  const severity: ThreatSeverity | 'none' =
    raw === 0 ? 'none' : raw >= 9 ? 'critical' : raw >= 7 ? 'high' : raw >= 4 ? 'medium' : 'low';
  return { score: Number(raw.toFixed(1)), severity };
}

export interface CidrSummary {
  ok: true;
  networkAddress: string;
  broadcastAddress: string;
  netmask: string;
  usableHosts: number;
  isRfc1918Private: boolean;
}

function ipToUint32(ip: string): number | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    num = (num * 256) + n;
  }
  return num >>> 0;
}

function uint32ToIp(val: number): string {
  return [
    (val >>> 24) & 255,
    (val >>> 16) & 255,
    (val >>> 8) & 255,
    val & 255,
  ].join('.');
}

export function analyzeIpv4Cidr(cidr: string): CidrSummary | { ok: false; error: string } {
  const trimmed = String(cidr ?? '').trim();
  const [ipStr, prefixStr] = trimmed.split('/');
  const ip = ipToUint32(ipStr ?? '');
  const prefix = Number(prefixStr);
  if (ip === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return { ok: false, error: 'Enter a valid IPv4 CIDR block (e.g. 192.168.10.0/24).' };
  }
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const total = Math.pow(2, 32 - prefix);
  const usableHosts = prefix >= 31 ? total : Math.max(0, total - 2);
  const firstOctet = (network >>> 24) & 255;
  const secondOctet = (network >>> 16) & 255;
  const isRfc1918Private =
    firstOctet === 10 ||
    (firstOctet === 172 && secondOctet >= 16 && secondOctet <= 31) ||
    (firstOctet === 192 && secondOctet === 168);

  return {
    ok: true,
    networkAddress: uint32ToIp(network),
    broadcastAddress: uint32ToIp(broadcast),
    netmask: uint32ToIp(mask),
    usableHosts,
    isRfc1918Private,
  };
}

/**
 * Encodes BLE GATT inspection records into a valid little-endian libpcap binary
 * (DLT_USER0 = 147) so captures open cleanly in Wireshark and store in captures/.
 */
export function buildBleGattPcapBytes(
  frames: Array<{ timestampMs: number; payload: Uint8Array }>
): Uint8Array {
  const validFrames = frames.filter((f) => f.payload && f.payload.length > 0);
  const totalPayload = validFrames.reduce((sum, f) => sum + 16 + f.payload.length, 0);
  const out = new Uint8Array(24 + totalPayload);
  const view = new DataView(out.buffer);

  // Standard libpcap global header (little-endian)
  view.setUint32(0, 0xa1b2c3d4, true);
  view.setUint16(4, 2, true);
  view.setUint16(6, 4, true);
  view.setInt32(8, 0, true);
  view.setUint32(12, 0, true);
  view.setUint32(16, 65535, true);
  view.setUint32(20, 147, true); // DLT_USER0

  let offset = 24;
  for (const frame of validFrames) {
    const sec = Math.floor(frame.timestampMs / 1000);
    const usec = Math.floor((frame.timestampMs % 1000) * 1000);
    const len = frame.payload.length;
    view.setUint32(offset, sec >>> 0, true);
    view.setUint32(offset + 4, usec >>> 0, true);
    view.setUint32(offset + 8, len, true);
    view.setUint32(offset + 12, len, true);
    out.set(frame.payload, offset + 16);
    offset += 16 + len;
  }
  return out;
}

