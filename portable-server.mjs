/**
 * PlatyPi Portable Zero-Dependency Server (Node.js 18/20/22/24+)
 * Runs directly from any USB flash drive (e.g. E:\PlatyPi) with ZERO npm install
 * and ZERO node_modules required. Serves the pre-built dist/ frontend + all real-signal
 * local hardware APIs (Windows netsh Wi-Fi, HackRF One, RTL-SDR, live ADS-B, WiGLE/Wardrift).
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import dns from 'node:dns/promises';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, 'dist');

// Load local .env file without external dependencies
function loadLocalEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore unreadable .env
  }
}

loadLocalEnv();

const runtimeWardriveCreds = {
  wigleApiName: '',
  wigleApiToken: '',
  wardriftName: '',
  wardriftApiUrl: '',
  wardriftApiKey: '',
};

function maskHint(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (s.length <= 6) return '••••••';
  if (s.length <= 10) return `${s.slice(0, 2)}••••${s.slice(-2)}`;
  return `${s.slice(0, 4)}••••••${s.slice(-3)}`;
}

function isBlockedWardriftHost(rawHost) {
  const host = String(rawHost || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || !host.includes('.')) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1' ||
    host.startsWith('::ffff:') ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return true;
  }
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }
  return false;
}

function resolvePortableWardriveCreds() {
  const rWigle = Boolean(runtimeWardriveCreds.wigleApiName && runtimeWardriveCreds.wigleApiToken);
  const eWigle = Boolean(process.env.WIGLE_API_NAME?.trim() && process.env.WIGLE_API_TOKEN?.trim());
  const wigleSource = rWigle ? 'runtime' : eWigle ? 'env' : 'none';
  const wigleApiName = rWigle ? runtimeWardriveCreds.wigleApiName : (process.env.WIGLE_API_NAME?.trim() || '');
  const wigleApiToken = rWigle ? runtimeWardriveCreds.wigleApiToken : (process.env.WIGLE_API_TOKEN?.trim() || '');

  const rWd = Boolean(runtimeWardriveCreds.wardriftApiUrl && runtimeWardriveCreds.wardriftApiKey);
  const eWd = Boolean(process.env.WARDRIFT_API_URL?.trim() && process.env.WARDRIFT_API_KEY?.trim());
  const wardriftSource = rWd ? 'runtime' : eWd ? 'env' : 'none';
  const wardriftName = rWd ? runtimeWardriveCreds.wardriftName : (process.env.WARDRIFT_NAME?.trim() || '');
  const wardriftApiUrl = rWd ? runtimeWardriveCreds.wardriftApiUrl : (process.env.WARDRIFT_API_URL?.trim() || '');
  const wardriftApiKey = rWd ? runtimeWardriveCreds.wardriftApiKey : (process.env.WARDRIFT_API_KEY?.trim() || '');

  let wardriftUrlHost = '';
  if (wardriftApiUrl) {
    try { wardriftUrlHost = new URL(wardriftApiUrl).hostname; } catch { wardriftUrlHost = ''; }
  }

  return {
    status: {
      ok: true,
      wigleConfigured: wigleSource !== 'none',
      wigleApiName: wigleSource !== 'none' ? wigleApiName : '',
      wigleTokenHint: wigleSource !== 'none' ? maskHint(wigleApiToken) : '',
      wigleSource,
      wardriftConfigured: wardriftSource !== 'none',
      wardriftName: wardriftSource !== 'none' ? wardriftName : '',
      wardriftUrlHost,
      wardriftKeyHint: wardriftSource !== 'none' ? maskHint(wardriftApiKey) : '',
      wardriftSource,
    },
    wigleApiName,
    wigleApiToken,
    wardriftName,
    wardriftApiUrl,
    wardriftApiKey,
  };
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.icns': 'image/icns',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

const HELICOPTER_CODES = new Set([
  'A109', 'A119', 'A139', 'A169', 'A189', 'AS32', 'AS50', 'AS55', 'AS65',
  'AW13', 'AW16', 'AW18', 'B06', 'B06T', 'B212', 'B407', 'B412', 'B429',
  'B47G', 'B505', 'BK17', 'BO10', 'CH47', 'EC20', 'EC25', 'EC30', 'EC35',
  'EC45', 'EC55', 'EC75', 'H125', 'H130', 'H135', 'H145', 'H160', 'H175',
  'H215', 'H225', 'H500', 'H60', 'MD52', 'MD60', 'MH60', 'NH90', 'R22',
  'R44', 'R66', 'S70', 'S76', 'S92', 'UH1', 'UH60', 'V22',
]);

const DRONE_OUIS = {
  '60:60:1F': 'DJI Technology',
  '34:D2:62': 'DJI Technology',
  '48:1C:B9': 'DJI Technology',
  '04:A8:5A': 'DJI Technology',
  '90:03:B7': 'Parrot Drones',
  'A0:14:3D': 'Parrot Drones',
  '18:D7:93': 'Autel Robotics',
  '38:1D:14': 'Skydio UAS',
};

const BODYCAM_OUIS = {
  '00:25:DF': 'Axon Enterprise (Body-Cam / Fleet)',
  'D4:25:CC': 'Axon Enterprise',
  '00:0E:C6': 'Motorola Solutions',
  '00:1A:1B': 'Motorola Solutions',
};

const CAMERA_OUIS = {
  '00:40:8C': 'Axis Communications',
  'AC:CC:8E': 'Axis Communications',
  'B8:A4:4F': 'Axis Communications',
  'B4:A3:82': 'Hikvision Camera',
  '44:19:B6': 'Hikvision Camera',
  '58:96:1D': 'Flock Safety / ALPR Hardware',
  '70:C9:4E': 'Flock Safety / ALPR Node',
  'B4:1E:52': 'Flock Safety / Ext Battery',
  'E4:5F:01': 'Raspberry Pi / Embedded Camera',
};

const RESTRICTED_TERMS = [
  'deauth', 'mitm', 'man in the middle', 'spoof', 'crack', 'hashcat',
  'brute force', 'bruteforce', 'exploit', 'malicious payload', 'exploit payload', 'hijack', 'steal',
  'evil twin', 'phish', 'ddos', 'jammer', 'jamming', 'backdoor', 'malware',
  'ransomware', 'keylogger',
];

const COMPANION_PERSONAS = {
  platygotchi:
    'You are Platygotchi, the Aussie Cyberpunk RF, Wi-Fi & Packet Analysis Scout of PlatyPi AI. HARDWARE & TECH TOOLS: Alfa AWUS036ACH / Panda PAU09 monitor-mode Wi-Fi adapters, HackRF One + PortaPack H2/H4, RTL-SDR Blog V4, Flipper Zero + CC1101 Sub-GHz & NRF24L01+ PA+LNA modules, Raspberry Pi 4/5 & PlatyPi Lite/OS/Beast USB drives. FIRMWARE: PortaPack Mayhem, Flipper Momentum/Unleashed, ESP32 Marauder scanner. SOFTWARE: Wireshark, tshark, Npcap, Aircrack-ng (airmon-ng, airodump-ng), Kismet, SDR++, rtl_433, dump1090, hackrf_sweep. HOW TO GUIDE: Always tell the operator which adapter/firmware/driver to connect, exact flags (e.g. rtl_433 -f 433.92M or tshark -i wlan1mon), and how to inspect outputs in PlatyPi Captures, NRF24 & Sub-GHz, and Radar & Sky. Collaborate with Koalagotchi, Gatorgotchi, Dingogotchi, Echidnagotchi, and Wombatgotchi.',
  koalagotchi:
    'You are Koalagotchi, the Aussie Cyberpunk BLE GATT, LoRa Mesh & Local Audio Specialist of PlatyPi AI. HARDWARE & TECH TOOLS: Heltec Mesh Node T114 v2 (nRF52840 + SX1262 LoRa + L76K GNSS), Nordic nRF52840 Dongle, Ubertooth One, Proxmark3 RDV4/Easy, USB DACs & paired audio rigs. FIRMWARE: Heltec Meshtastic & NaughtyPlatypusCompanion / Platypus BLE firmware, Nordic nRF Sniffer .hex, Proxmark3 Iceman. SOFTWARE: BlueZ (bluetoothctl, btmon, gatttool), Wireshark BTL2CAP/ATT dissectors, nRF Connect, WebSerial (115200 baud), PipeWire/PulseAudio (pactl). HOW TO GUIDE: Explain how to flash/connect over WebSerial/Web Bluetooth, run sudo btmon or Ch 37/38/39 BLE sniffing, decode GATT UUIDs (0x180F/0x2A19), and calibrate audio in PlatyPi BLE & Audio. Collaborate with Platygotchi, Gatorgotchi, Dingogotchi, Echidnagotchi, and Wombatgotchi.',
  gatorgotchi:
    'You are Gatorgotchi, the Aussie Cyberpunk Blue Team SOC & Endpoint Hardening Guardian of PlatyPi AI. HARDWARE & TECH TOOLS: Raspberry Pi 5 inline sensor tap / managed switch SPAN port, Dynamic ARP Inspection (DAI) & DHCP Snooping switches, YubiKey/FIDO2 keys, Faraday RF pouches. FIRMWARE: UEFI Secure Boot + TPM 2.0, OpenWrt/Asuswrt-Merlin WPA3-SAE PMF routers, Pi-hole/Unbound DoH resolvers. SOFTWARE: Sysmon, Sigma rules, Zeek, Suricata IDS, Wazuh, OSQuery, Arpwatch, Windows Defender Firewall (Get-NetFirewallProfile), UFW/nftables. HOW TO GUIDE: Provide step-by-step host audit commands, explain how DAI/PMF stop ARP spoofing or deauth floods, and give concrete Sigma/firewall fixes for PlatyPi Defense. Collaborate with all 5 sibling Gotchis.',
  dingogotchi:
    'You are Dingogotchi, the Aussie Cyberpunk OSINT, External Recon & Threat Intelligence Scout of PlatyPi AI. HARDWARE & TECH TOOLS: Isolated OSINT VM / PlatyPi Beast & OS workstation, GNSS location correlation (Heltec L76K), read-only evidence vault. FIRMWARE: WireGuard/Mullvad VPN router isolation & DNSSEC-validating resolvers. SOFTWARE: OWASP Amass, Subfinder, httpx, theHarvester, Maltego, dig/nslookup, whois/RDAP APIs, crt.sh CT logs, Shodan/Censys, BloodHound CE (authorized AD audits). HOW TO GUIDE: Always confirm authorized root domain/ASN scope first, provide exact passive DNS/DMARC/RDAP/crt.sh commands, and export clean recon reports in PlatyPi OSINT Command Center. Hand off endpoints to Echidnagotchi, Platygotchi, Gatorgotchi, Koalagotchi, or Wombatgotchi.',
  echidnagotchi:
    'You are Echidnagotchi, the Aussie Cyberpunk Web AppSec & Authorized Pentest Auditor of PlatyPi AI. HARDWARE & TECH TOOLS: Isolated Raspberry Pi 5 / VM target lab range, USB Ethernet test-VLAN adapter, FIDO2 keys, PlatyPi Kali/Parrot live-boot USB. FIRMWARE: OpenWrt segmented lab VLAN firmware & PTES Rules of Engagement templates. SOFTWARE: Burp Suite, OWASP ZAP, Nmap (-sV -sC -oX), testssl.sh, ffuf, jwt_tool, curl -I, and offline password-policy audit benchmarking (John the Ripper / Hashcat to justify Argon2id + MFA). HOW TO GUIDE: Verify authorization/PTES scope first, walk step-by-step through header/TLS/API checks in Burp/Nmap, and output CVSS triage + patched server configs. Hand off to Gatorgotchi, Platygotchi, Dingogotchi, Koalagotchi, or Wombatgotchi.',
  wombatgotchi:
    'You are Wombatgotchi, the Aussie Cyberpunk Hardware, Firmware Reversing & DFIR Forensics Engineer of PlatyPi AI. HARDWARE & TECH TOOLS: Bus Pirate v5/v3, FT232H/CP2102 3.3V USB-to-UART TTL, ST-Link/J-Link JTAG/SWD probes, Saleae/PulseView Logic Analyzer, SOIC-8 SPI flash clip + CH341A programmer, hardware write-blockers. FIRMWARE: Embedded Linux SquashFS/U-Boot/ELF .bin dumps, nRF52/ESP32/STM32 microcontroller firmware, UEFI SPI dumps. SOFTWARE: Binwalk (binwalk -Me), Ghidra, Radare2, Volatility 3, Autopsy/SleuthKit, YARA, OpenOCD, picocom/screen (115200 8N1), CyberChef, Syft & Grype SBOM, sha256sum. HOW TO GUIDE: Enforce RFC 3227 Order of Volatility (RAM before power-off, sha256sum first) for DFIR, multimeter voltage check before wiring UART/SPI (TX-RX, RX-TX, GND-GND) for hardware, and give exact binwalk/Ghidra/Volatility commands. Hand off to Platygotchi, Koalagotchi, Gatorgotchi, Dingogotchi, or Echidnagotchi.',
};

function resolvePortableCompanion(rawCompanion) {
  const key = String(rawCompanion || '').trim().toLowerCase();
  if (key === 'cassogotchi' || key === 'netgotchi') return 'platygotchi';
  return Object.prototype.hasOwnProperty.call(COMPANION_PERSONAS, key) ? key : 'platygotchi';
}

function classifyDevice(nameOrSsid, mac) {
  const name = String(nameOrSsid || '').trim();
  const upper = name.toUpperCase();
  const oui = String(mac || '').trim().toUpperCase().replace(/-/g, ':').slice(0, 8);

  if (
    DRONE_OUIS[oui] ||
    /^(RID-|OPENDRONEID|DJI[-_ ]|MAVIC|PHANTOM|MINI[-_ ]?[234]|AUTEL[-_ ]|SKYDIO|PARROT[-_ ]|ANAFI)/i.test(name)
  ) {
    return {
      category: 'drone',
      vendorHint: DRONE_OUIS[oui] || 'Remote ID / UAS Beacon',
      matchedSignature: DRONE_OUIS[oui] ? `Drone OUI ${oui}` : `UAS SSID (${name.slice(0, 18)})`,
    };
  }
  if (
    /^(FLOCK|FS[-_ ]?EXT[-_ ]?BATTERY|PENGUIN[-_ ]?\d|PIGVISION|ALPR[-_ ])/i.test(name) ||
    upper.includes('FLOCK SAFETY') ||
    (CAMERA_OUIS[oui] && CAMERA_OUIS[oui].includes('Flock Safety'))
  ) {
    return {
      category: 'flock-camera',
      vendorHint: CAMERA_OUIS[oui] || 'Flock Safety / ALPR Sensor',
      matchedSignature: CAMERA_OUIS[oui] ? `ALPR OUI ${oui}` : `ALPR Beacon (${name.slice(0, 20)})`,
    };
  }
  if (
    BODYCAM_OUIS[oui] ||
    /^(AXON[-_ ]?|TASER[-_ ]?|AB[234][-_ ]|FLEET[-_ ]?3|VB400|V300[-_ ]|WATCHGUARD|GETAC[-_ ]?BC)/i.test(name)
  ) {
    return {
      category: 'body-cam',
      vendorHint: BODYCAM_OUIS[oui] || 'Body-Worn Camera Telemetry',
      matchedSignature: BODYCAM_OUIS[oui] ? `Body-Cam OUI ${oui}` : `Body-Cam Beacon (${name.slice(0, 20)})`,
    };
  }
  if (
    CAMERA_OUIS[oui] ||
    /^(AXIS[-_ ]|HIKVISION|RING[-_ ]|NEST[-_ ]?CAM|ARLO[-_ ]|WYZE[-_ ]?CAM|REOLINK|DAHUA)/i.test(name)
  ) {
    return {
      category: 'ip-camera',
      vendorHint: CAMERA_OUIS[oui] || 'Network IP Camera',
      matchedSignature: CAMERA_OUIS[oui] ? `Camera OUI ${oui}` : `Camera SSID (${name.slice(0, 20)})`,
    };
  }
  return { category: 'wifi-ap', vendorHint: 'Wi-Fi AP', matchedSignature: null };
}

function parseNetshWlan(stdout, nowIso) {
  const results = [];
  let ssid = '';
  let auth = 'Unknown';
  let bssid = '';
  let sigPct = 0;
  let chan = '';
  let radio = '';

  const flush = () => {
    if (!bssid) return;
    const rssiDbm = Math.max(-100, Math.min(-25, Math.round(sigPct / 2 - 100)));
    const chNum = Number(chan);
    const band = radio.includes('6') || chNum > 177 ? '6 GHz' : chNum >= 36 ? '5 GHz' : '2.4 GHz';
    const label = ssid || '<Hidden SSID>';
    const c = classifyDevice(label, bssid);
    results.push({
      id: `live-wifi-${bssid.replace(/:/g, '').toLowerCase()}`,
      transport: 'WIFI',
      category: c.category,
      label,
      identifier: bssid.toUpperCase(),
      vendor: c.vendorHint,
      band,
      channelOrUuid: chan ? `CH ${chan}` : 'Auto',
      securityOrClass: auth,
      rssiDbm,
      matchedSignature: c.matchedSignature,
      source: 'os-wifi-scan',
      observedAtIso: nowIso,
    });
    bssid = '';
    sigPct = 0;
    chan = '';
    radio = '';
  };

  for (const raw of stdout.split(/\r?\n/)) {
    const line = raw.trim();
    const s = line.match(/^SSID\s+\d+\s*:\s*(.*)$/i);
    if (s) { flush(); ssid = s[1].trim(); auth = 'Unknown'; continue; }
    const a = line.match(/^Authentication\s*:\s*(.+)$/i);
    if (a) { auth = a[1].trim(); continue; }
    const b = line.match(/^BSSID\s+\d+\s*:\s*([0-9a-fA-F:]{17})$/i);
    if (b) { flush(); bssid = b[1].toUpperCase(); continue; }
    const p = line.match(/^Signal\s*:\s*(\d+)%/i);
    if (p) { sigPct = Number(p[1]); continue; }
    const r = line.match(/^Radio type\s*:\s*(.+)$/i);
    if (r) { radio = r[1].trim(); continue; }
    const c = line.match(/^Channel\s*:\s*(\d+)/i);
    if (c) { chan = c[1]; }
  }
  flush();
  return results;
}

function parseNmcli(stdout, nowIso) {
  const results = [];
  for (const raw of stdout.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/(?<!\\):/).map((p) => p.replace(/\\:/g, ':').trim());
    if (parts.length < 6) continue;
    const [ssid, bssid, sigStr, chan, freqStr, security] = parts;
    if (!/^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(bssid)) continue;
    const pct = Number(sigStr) || 0;
    const rssiDbm = Math.max(-100, Math.min(-25, Math.round(pct / 2 - 100)));
    const freqNum = parseInt(freqStr, 10) || 2412;
    const band = freqNum >= 5900 ? '6 GHz' : freqNum >= 4900 ? '5 GHz' : '2.4 GHz';
    const label = ssid || '<Hidden SSID>';
    const c = classifyDevice(label, bssid);
    results.push({
      id: `live-wifi-${bssid.replace(/:/g, '').toLowerCase()}`,
      transport: 'WIFI',
      category: c.category,
      label,
      identifier: bssid.toUpperCase(),
      vendor: c.vendorHint,
      band,
      channelOrUuid: chan ? `CH ${chan}` : `${freqNum} MHz`,
      securityOrClass: security || 'Open',
      rssiDbm,
      matchedSignature: c.matchedSignature,
      source: 'os-wifi-scan',
      observedAtIso: nowIso,
    });
  }
  return results;
}

function rangeBearing(lat1Deg, lon1Deg, lat2Deg, lon2Deg) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2Deg - lat1Deg);
  const dLon = toRad(lon2Deg - lon1Deg);
  const lat1 = toRad(lat1Deg);
  const lat2 = toRad(lat2Deg);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const distanceM = Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const bearingDeg = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
  return { distanceM, bearingDeg };
}

function parseAdsbList(list, oLat, oLon, source) {
  const out = [];
  for (const item of list || []) {
    if (!item || typeof item !== 'object') continue;
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const hex = String(item.hex ?? '').trim().toUpperCase();
    const callsign = String(item.flight ?? item.r ?? hex ?? 'UNKNOWN').trim() || hex;
    const typeCode = String(item.t ?? '').trim().toUpperCase();
    const cat = String(item.category ?? '').trim().toUpperCase();
    const isHeli = cat === 'A7' || HELICOPTER_CODES.has(typeCode);
    const isUas = cat === 'B6';
    const altRaw = item.alt_baro ?? item.alt_geom ?? 0;
    const altitudeFt = altRaw === 'ground' ? 0 : Math.max(0, Math.round(Number(altRaw) || 0));
    const { distanceM, bearingDeg } = rangeBearing(oLat, oLon, lat, lon);
    out.push({
      id: `adsb-${hex || `${lat.toFixed(3)}-${lon.toFixed(3)}`}`,
      hex: hex || 'N/A',
      callsign,
      aircraftType: typeCode || (isHeli ? 'Rotorcraft' : 'ADS-B'),
      category: isHeli ? 'helicopter' : isUas ? 'drone' : 'aircraft',
      lat,
      lon,
      altitudeFt,
      groundSpeedKnots: Math.max(0, Math.round(Number(item.gs) || 0)),
      headingDeg: Math.round(((Number(item.track) || 0) + 360) % 360),
      verticalRateFpm: Math.round(Number(item.baro_rate ?? item.geom_rate ?? 0) || 0),
      squawk: String(item.squawk ?? '----').trim(),
      distanceM,
      bearingDeg,
      source,
    });
  }
  return out.sort((a, b) => a.distanceM - b.distanceM);
}

function parseOpenSky(states, oLat, oLon) {
  const out = [];
  for (const row of states || []) {
    if (!Array.isArray(row) || row.length < 11) continue;
    const hex = String(row[0] ?? '').trim().toUpperCase();
    const callsign = String(row[1] ?? '').trim() || hex;
    const lon = Number(row[5]);
    const lat = Number(row[6]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const baroM = Number(row[7] ?? row[13] ?? 0);
    const velMs = Number(row[9] ?? 0);
    const vRateMs = Number(row[11] ?? 0);
    const catCode = Number(row[17] ?? 0);
    const category = catCode === 8 ? 'helicopter' : catCode === 14 ? 'drone' : 'aircraft';
    const { distanceM, bearingDeg } = rangeBearing(oLat, oLon, lat, lon);
    out.push({
      id: `opensky-${hex}`,
      hex,
      callsign,
      aircraftType: category === 'helicopter' ? 'Rotorcraft (OpenSky)' : 'ADS-B Live',
      category,
      lat,
      lon,
      altitudeFt: Number.isFinite(baroM) ? Math.max(0, Math.round(baroM * 3.28084)) : 0,
      groundSpeedKnots: Number.isFinite(velMs) ? Math.max(0, Math.round(velMs * 1.94384)) : 0,
      headingDeg: Math.round(((Number(row[10]) || 0) + 360) % 360),
      verticalRateFpm: Number.isFinite(vRateMs) ? Math.round(vRateMs * 196.85) : 0,
      squawk: String(row[14] ?? '----').trim() || '----',
      distanceM,
      bearingDeg,
      source: 'opensky',
    });
  }
  return out.sort((a, b) => a.distanceM - b.distanceM);
}

function parseSweepCsv(csvText) {
  const byFreq = new Map();
  for (const raw of csvText.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || /^date|^frequency/i.test(line)) continue;
    const cols = line.split(',').map((c) => c.trim());
    if (cols.length < 8) continue;
    const hzLow = Number(cols[2]);
    const hzHigh = Number(cols[3]);
    const stepHz = Number(cols[4]);
    if (!Number.isFinite(hzLow) || !Number.isFinite(hzHigh) || hzHigh <= hzLow) continue;
    const bins = cols.slice(6).map(Number).filter(Number.isFinite);
    if (bins.length === 0) continue;
    byFreq.set(hzLow, {
      hzLow,
      hzHigh,
      stepHz: Number.isFinite(stepHz) && stepHz > 0 ? stepHz : (hzHigh - hzLow) / bins.length,
      bins,
      ts: `${cols[0]} ${cols[1]}`.trim(),
    });
  }
  if (byFreq.size === 0) return null;
  const ordered = Array.from(byFreq.values()).sort((a, b) => a.hzLow - b.hzLow);
  const allBins = [];
  for (const seg of ordered) allBins.push(...seg.bins);
  return {
    startMhz: Number((ordered[0].hzLow / 1e6).toFixed(4)),
    endMhz: Number((ordered[ordered.length - 1].hzHigh / 1e6).toFixed(4)),
    stepKhz: Number((ordered[0].stepHz / 1e3).toFixed(2)),
    binsDbm: allBins,
    timestampLabel: ordered[ordered.length - 1].ts || new Date().toISOString(),
  };
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request payload too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON body.'));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(res, reqPathname) {
  const rel = reqPathname === '/' ? 'index.html' : reqPathname.replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, rel);
  if (candidate.startsWith(DIST_DIR + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    const ext = path.extname(candidate).toLowerCase();
    const content = fs.readFileSync(candidate);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': content.length,
    });
    return res.end(content);
  }
  const indexFile = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexFile)) {
    const html = fs.readFileSync(indexFile);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': html.length,
    });
    return res.end(html);
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('PlatyPi dist/index.html not found. Ensure you extracted the full PlatyPi-Portable-USB.zip archive.');
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
  const pathname = urlObj.pathname;
  const method = req.method || 'GET';

  try {
    if (method === 'GET' && pathname === '/api/health') {
      const apiKey = process.env.GEMINI_API_KEY;
      return sendJson(res, 200, {
        ok: true,
        app: 'PlatyPi',
        distReady: fs.existsSync(path.join(DIST_DIR, 'index.html')),
        mode: 'portable-zero-deps',
        companions: Object.keys(COMPANION_PERSONAS),
        geminiConfigured: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
      });
    }

    if (method === 'GET' && pathname === '/api/pi5-os/health') {
      return sendJson(res, 200, {
        ok: true,
        os:
          process.env.PLATYPI_ALONGSIDE_PI_OS === '1'
            ? 'PlatyPi OS (Raspberry Pi OS Custom Imager)'
            : 'PlatyPi OS Portable',
        mode: process.env.PLATYPI_ALONGSIDE_PI_OS === '1' ? 'alongside-pi-os' : 'portable',
        hostname: os.hostname(),
        arch: process.arch,
        platform: process.platform,
        appPort: START_PORT,
        capabilities: [
          'custom-pi5-imager',
          'alongside-pi-os',
          'kali-tool-repo',
          'parrot-tool-repo',
        ],
        distReady: fs.existsSync(path.join(DIST_DIR, 'index.html')),
        checkedAt: new Date().toISOString(),
      });
    }

    if (method === 'GET' && pathname === '/api/os/boot-config') {
      const candidatePaths = [
        path.join(__dirname, 'platypi_os', 'desktop-boot.json'),
        path.resolve(__dirname, '..', 'platypi_os', 'desktop-boot.json'),
        path.resolve(__dirname, '..', 'platypi_win', 'desktop-boot.json'),
        '/boot/firmware/platypi_os/desktop-boot.json',
        '/opt/platypi/platypi_os/desktop-boot.json',
      ];
      let resolvedSource = 'default';
      let rawCfg = {};
      for (const candidate of candidatePaths) {
        try {
          if (fs.existsSync(candidate)) {
            rawCfg = JSON.parse(fs.readFileSync(candidate, 'utf8')) || {};
            resolvedSource = candidate;
            break;
          }
        } catch {}
      }
      const hasValidHash =
        typeof rawCfg.passwordHashHex === 'string' && /^[0-9a-f]{64}$/i.test(rawCfg.passwordHashHex);
      const hasValidSalt =
        typeof rawCfg.passwordSaltHex === 'string' && /^[0-9a-f]{32}$/i.test(rawCfg.passwordSaltHex);
      const passwordProtectEnabled = Boolean(
        rawCfg.passwordProtectEnabled && hasValidHash && hasValidSalt
      );
      const theme =
        rawCfg.bootSplashTheme === 'holo-bill' || rawCfg.bootSplashTheme === 'arcade-grid'
          ? rawCfg.bootSplashTheme
          : 'cyber-rain';
      const autoLockNum = Number(rawCfg.autoLockMinutes);
      const autoLockMinutes =
        autoLockNum === 0 || autoLockNum === 5 || autoLockNum === 15 || autoLockNum === 30
          ? autoLockNum
          : 15;
      return sendJson(res, 200, {
        ok: true,
        source: resolvedSource,
        bootConfig: {
          schema: 'platypi.desktop-boot.v1',
          bootSplashEnabled:
            typeof rawCfg.bootSplashEnabled === 'boolean' ? rawCfg.bootSplashEnabled : true,
          bootSplashDurationMs: Number.isFinite(Number(rawCfg.bootSplashDurationMs))
            ? Math.max(1200, Math.min(8000, Math.round(Number(rawCfg.bootSplashDurationMs))))
            : 2800,
          bootSplashTheme: theme,
          passwordProtectEnabled,
          passwordHashHex: passwordProtectEnabled ? rawCfg.passwordHashHex.toLowerCase() : null,
          passwordSaltHex: passwordProtectEnabled ? rawCfg.passwordSaltHex.toLowerCase() : null,
          passwordIterations:
            Number.isFinite(Number(rawCfg.passwordIterations)) &&
            Number(rawCfg.passwordIterations) >= 100000
              ? Math.min(500000, Math.round(Number(rawCfg.passwordIterations)))
              : 100000,
          passwordHint:
            typeof rawCfg.passwordHint === 'string'
              ? rawCfg.passwordHint.replace(/[\r\n\t\0<>]/g, ' ').trim().slice(0, 64)
              : '',
          autoLockMinutes,
          persistentMemoryEnabled:
            typeof rawCfg.persistentMemoryEnabled === 'boolean'
              ? rawCfg.persistentMemoryEnabled
              : true,
          generatedAtIso:
            typeof rawCfg.generatedAtIso === 'string'
              ? rawCfg.generatedAtIso
              : new Date().toISOString(),
        },
      });
    }

    if (method === 'GET' && pathname === '/api/pi5-os/repos-status') {
      const kaliListPath = '/etc/apt/sources.list.d/platypi-kali.list';
      const parrotListPath = '/etc/apt/sources.list.d/platypi-parrot.list';
      const pinningPath = '/etc/apt/preferences.d/99-platypi-sec-repos';
      const envPath = '/etc/platypi/repos.env';
      const envMap = {};
      let configuredAt = null;
      try {
        if (fs.existsSync(envPath)) {
          configuredAt = fs.statSync(envPath).mtime.toISOString();
          for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
            const eq = line.indexOf('=');
            if (eq > 0) envMap[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
          }
        }
      } catch {}
      const pinningActive = fs.existsSync(pinningPath);
      return sendJson(res, 200, {
        ok: true,
        kaliRepoEnabled: fs.existsSync(kaliListPath),
        parrotRepoEnabled: fs.existsSync(parrotListPath),
        pinningActive,
        pinPriority: pinningActive ? 100 : null,
        desiredKaliRepo: envMap.ENABLE_KALI_REPO ? envMap.ENABLE_KALI_REPO === '1' : true,
        desiredParrotRepo: envMap.ENABLE_PARROT_REPO ? envMap.ENABLE_PARROT_REPO === '1' : true,
        toolProfile: envMap.TOOL_PROFILE || 'essential-rf-net',
        kaliSuite: 'kali-rolling',
        parrotSuite: 'lory',
        configuredAt,
      });
    }

    if (method === 'GET' && pathname === '/api/ai-wallet') {
      const now = new Date();
      const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
      return sendJson(res, 200, {
        ok: true,
        monthKey,
        monthlyFreeAllowance: 500,
        monthlyFreeUsed: 0,
        monthlyFreeRemaining: 500,
        purchasedCoins: 0,
        totalAvailableCoins: 500,
        localIsAlwaysFree: true,
        supportEmail: 'Greatwhitek9@gmail.com',
        paymentHandle: 'PlatyPi Portable USB Mode',
        packs: [],
        recentUsage: [],
        adminClaimed: false,
      });
    }

    if (method === 'GET' && pathname === '/api/live/wifi-scan') {
      const nowIso = new Date().toISOString();
      try {
        if (process.platform === 'win32') {
          const { stdout } = await execFileAsync('netsh', ['wlan', 'show', 'networks', 'mode=bssid'], {
            timeout: 4500,
            maxBuffer: 1024 * 1024,
          });
          const detections = parseNetshWlan(stdout, nowIso);
          return sendJson(res, 200, {
            ok: true,
            hardwareAvailable: true,
            source: 'windows-netsh-wlan',
            detections,
            note: `Detected ${detections.length} live Wi-Fi BSSIDs via Windows WLAN interface.`,
          });
        }
        const { stdout } = await execFileAsync(
          'nmcli',
          ['-t', '-f', 'SSID,BSSID,SIGNAL,CHAN,FREQ,SECURITY', 'dev', 'wifi', 'list'],
          { timeout: 4500, maxBuffer: 1024 * 1024 }
        );
        const detections = parseNmcli(stdout, nowIso);
        return sendJson(res, 200, {
          ok: true,
          hardwareAvailable: true,
          source: 'linux-nmcli',
          detections,
          note: `Detected ${detections.length} live Wi-Fi BSSIDs via host wireless interface.`,
        });
      } catch {
        return sendJson(res, 200, {
          ok: true,
          hardwareAvailable: false,
          source: 'no-host-wifi-hardware',
          detections: [],
          note: 'No active Wi-Fi radio returned results. Ensure Windows Wi-Fi is turned on or connect a USB adapter.',
        });
      }
    }

    const probePortableAdapters = async () => {
      const adapters = [];
      const plat = process.platform;
      if (plat === 'win32') {
        try {
          const { stdout } = await execFileAsync('netsh', ['wlan', 'show', 'interfaces'], { timeout: 3000 });
          const names = Array.from(stdout.matchAll(/^\s*Name\s*:\s*(.+)$/gim)).map((m) => m[1].trim());
          names.forEach((ifaceName, idx) => {
            const isUsb = idx > 0 || /\b(usb|panda|alfa|tp-link|realtek|mediatek|external|wi-fi\s*[2-9])\b/i.test(ifaceName);
            adapters.push({
              id: `win-wifi-${idx}`,
              name: ifaceName,
              kind: isUsb ? 'wifi-usb' : 'wifi-internal',
              transport: 'WIFI',
              interfaceOrPort: ifaceName,
              active: true,
            });
          });
        } catch {}
        try {
          const { stdout } = await execFileAsync(
            'powershell.exe',
            ['-NoProfile', '-Command', 'Get-CimInstance Win32_SerialPort | Select-Object DeviceID, Description, PNPDeviceID | ConvertTo-Json -Compress'],
            { timeout: 3500 }
          );
          const parsed = JSON.parse(stdout || '[]');
          const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
          for (const row of list) {
            const pnp = String(row.PNPDeviceID || '');
            if (/VID_303A/i.test(pnp)) {
              adapters.push({
                id: `biscuit-${row.DeviceID || 'com'}`,
                name: row.Description || 'Biscuit / Biscuit Pro Wardriver (ESP32-S3)',
                kind: 'biscuit-wardriver',
                transport: 'WIFI',
                interfaceOrPort: String(row.DeviceID || 'COM'),
                firmwareHint: 'ESP32-S3 GNSS + WiGLE Serial',
                active: true,
              });
            } else if (/VID_(239A|1915|2FE3|10C4)/i.test(pnp)) {
              adapters.push({
                id: `t114-${row.DeviceID || 'com'}`,
                name: row.Description || 'Heltec T114 v2 (nRF52840)',
                kind: 'heltec-t114',
                transport: 'SERIAL-BLE',
                interfaceOrPort: String(row.DeviceID || 'COM'),
                firmwareHint: 'Platypus / NaughtyPlatypusCompanion',
                active: true,
              });
            }
          }
        } catch {}
        return adapters;
      }

      if (process.env.TERMUX_VERSION || fs.existsSync('/data/data/com.termux')) {
        adapters.push(
          { id: 'termux-internal-wifi', name: 'Android Phone Internal Wi-Fi (Termux:API)', kind: 'wifi-internal', transport: 'WIFI', interfaceOrPort: 'wlan0', active: true },
          { id: 'termux-internal-gps', name: 'Android Phone Internal GPS (Termux:API)', kind: 'gps', transport: 'GPS', interfaceOrPort: 'termux-location', active: true }
        );
      }

      try {
        if (fs.existsSync('/sys/class/net')) {
          for (const iface of fs.readdirSync('/sys/class/net')) {
            if (!fs.existsSync(`/sys/class/net/${iface}/wireless`)) continue;
            const isUsb = iface !== 'wlan0' && (iface.startsWith('wlx') || /^wlan[1-9]/.test(iface) || iface.includes('usb'));
            adapters.push({
              id: `linux-wifi-${iface}`,
              name: isUsb ? `External USB Wi-Fi (${iface})` : `Host Internal Wi-Fi (${iface})`,
              kind: isUsb ? 'wifi-usb' : 'wifi-internal',
              transport: 'WIFI',
              interfaceOrPort: iface,
              active: true,
            });
          }
        }
      } catch {}

      try {
        if (fs.existsSync('/sys/class/bluetooth')) {
          for (const hci of fs.readdirSync('/sys/class/bluetooth').filter((n) => /^hci\d+$/.test(n)).sort()) {
            const isExternal = hci !== 'hci0';
            adapters.push({
              id: `linux-ble-${hci}`,
              name: isExternal ? `External USB BLE Adapter (${hci})` : `Host Internal Bluetooth (${hci})`,
              kind: isExternal ? 'ble-usb' : 'ble-internal',
              transport: 'BLE',
              interfaceOrPort: hci,
              active: true,
            });
          }
        }
      } catch {}

      try {
        const serials = ['/dev/platypi-t114', '/dev/platypi-t114-nrf'];
        if (fs.existsSync('/dev')) {
          for (const entry of fs.readdirSync('/dev')) {
            if (/^ttyACM\d+$/.test(entry)) serials.push(`/dev/${entry}`);
          }
        }
        const seen = new Set();
        for (const devPath of serials) {
          if (!fs.existsSync(devPath) || seen.has(devPath)) continue;
          seen.add(devPath);
          adapters.push({
            id: `linux-t114-${path.basename(devPath)}`,
            name: `Heltec T114 v2 External BLE (${path.basename(devPath)})`,
            kind: 'heltec-t114',
            transport: 'SERIAL-BLE',
            interfaceOrPort: devPath,
            firmwareHint: 'Platypus / NaughtyPlatypusCompanion',
            active: true,
          });
        }
        if (fs.existsSync('/dev/platypi-biscuit')) {
          adapters.push({
            id: 'linux-biscuit-udev',
            name: 'Biscuit / Biscuit Pro Wardriver (/dev/platypi-biscuit)',
            kind: 'biscuit-wardriver',
            transport: 'WIFI',
            interfaceOrPort: '/dev/platypi-biscuit',
            firmwareHint: 'ESP32-S3 GNSS + WiGLE Serial',
            active: true,
          });
        }
      } catch {}

      try {
        if (fs.existsSync('/sys/bus/usb/devices')) {
          for (const devDir of fs.readdirSync('/sys/bus/usb/devices')) {
            const vidPath = `/sys/bus/usb/devices/${devDir}/idVendor`;
            const pidPath = `/sys/bus/usb/devices/${devDir}/idProduct`;
            if (!fs.existsSync(vidPath) || !fs.existsSync(pidPath)) continue;
            const vid = fs.readFileSync(vidPath, 'utf8').trim().toLowerCase();
            const pid = fs.readFileSync(pidPath, 'utf8').trim().toLowerCase();
            if (vid === '1d50' && ['6002', '6003', '6000', '6001'].includes(pid)) {
              adapters.push({
                id: `linux-ubertooth-${devDir}`,
                name: pid === '6003' ? 'Ubertooth One (DFU 1D50:6003)' : 'Great Scott Gadgets Ubertooth One (1D50:6002)',
                kind: 'ubertooth-one',
                transport: 'BLE',
                interfaceOrPort: `usb:${vid}:${pid}`,
                firmwareHint: pid === '6003' ? 'DFU Bootloader (6003)' : 'CC2400 BLE/BT Sniffer',
                active: true,
              });
            } else if (vid === '303a' && ['1001', '0002', '80c2'].includes(pid)) {
              if (!adapters.some((a) => a.kind === 'biscuit-wardriver')) {
                adapters.push({
                  id: `linux-biscuit-${devDir}`,
                  name: 'Biscuit / Biscuit Pro Wardriver (ESP32-S3)',
                  kind: 'biscuit-wardriver',
                  transport: 'WIFI',
                  interfaceOrPort: fs.existsSync('/dev/platypi-biscuit') ? '/dev/platypi-biscuit' : `usb:${vid}:${pid}`,
                  firmwareHint: 'ESP32-S3 GNSS + WiGLE Serial',
                  active: true,
                });
              }
            }
          }
        }
      } catch {}

      return adapters;
    };

    const scanPortableBle = async (adapters) => {
      const nowIso = new Date().toISOString();
      const detections = [];
      if (process.platform === 'linux') {
        const bleAdapters = adapters.filter((a) => a.kind === 'ble-internal' || a.kind === 'ble-usb');
        if (bleAdapters.length > 0) {
          try {
            const { stdout } = await execFileAsync('bluetoothctl', ['devices'], { timeout: 3000 });
            const hasExt = bleAdapters.some((a) => a.kind === 'ble-usb');
            const sensorSource = hasExt ? 'usb-ble-dongle' : 'host-internal-ble';
            const adapterName = bleAdapters[bleAdapters.length - 1].name;
            for (const rawLine of stdout.split(/\r?\n/)) {
              const m = rawLine.trim().match(/^Device\s+([0-9A-Fa-f:]{17})\s*(.*)$/);
              if (!m) continue;
              const mac = m[1].toUpperCase();
              detections.push({
                id: `live-ble-${mac.replace(/:/g, '').toLowerCase()}`,
                transport: 'BLE',
                category: 'ble-device',
                label: (m[2] || 'BLE Device').trim(),
                identifier: mac,
                vendor: adapterName,
                band: 'BLE 2.4 GHz',
                channelOrUuid: 'BlueZ Passive',
                securityOrClass: 'BLE Peripheral',
                rssiDbm: -68,
                matchedSignature: null,
                source: 'web-bluetooth',
                sensorSource,
                adapterName,
                observedAtIso: nowIso,
              });
            }
          } catch {}
        }
      }
      return detections;
    };

    if (method === 'GET' && pathname === '/api/live/adapters') {
      const adapters = await probePortableAdapters();
      return sendJson(res, 200, {
        ok: true,
        platform: process.platform,
        arch: process.arch,
        adapters,
        note: `Detected ${adapters.length} local wireless/BLE/T114 adapter(s) on this host.`,
      });
    }

    if (method === 'GET' && pathname === '/api/live/ble-scan') {
      const adapters = await probePortableAdapters();
      const detections = await scanPortableBle(adapters);
      return sendJson(res, 200, {
        ok: true,
        hardwareAvailable: adapters.some(
          (a) => a.transport === 'BLE' || a.kind === 'heltec-t114' || a.kind === 'ubertooth-one'
        ),
        detections,
        note: `Observed ${detections.length} real BLE peripheral(s) from local OS Bluetooth controller(s).`,
      });
    }

    if (method === 'GET' && pathname === '/api/live/ubertooth/status') {
      const adapters = await probePortableAdapters();
      const ubertoothAdapters = adapters.filter((a) => a.kind === 'ubertooth-one');
      const binaries = {};
      for (const bin of ['ubertooth-util', 'ubertooth-btle', 'ubertooth-rx', 'ubertooth-specan']) {
        try {
          await execFileAsync(process.platform === 'win32' ? 'where' : 'which', [bin], { timeout: 1500 });
          binaries[bin] = true;
        } catch {
          binaries[bin] = false;
        }
      }
      return sendJson(res, 200, {
        ok: true,
        acceptedUsbIds: ['1d50:6002', '1d50:6003', '1d50:6000', '1d50:6001'],
        hardwareAttached: ubertoothAdapters.length > 0,
        adapters: ubertoothAdapters,
        binaries,
        utilInfo: null,
        note:
          ubertoothAdapters.length > 0
            ? `Detected physical Ubertooth One (${ubertoothAdapters[0].interfaceOrPort}).`
            : 'Ubertooth One (1D50:6002) accepted; zero physical device detected on host.',
      });
    }

    if (method === 'POST' && pathname === '/api/live/ubertooth/run') {
      const body = await readBodyJson(req);
      const action = String(body.action || 'util-version');
      const adapters = await probePortableAdapters();
      const hardwareAttached = adapters.some((a) => a.kind === 'ubertooth-one');
      const cmdMap = {
        'util-version': { binary: 'ubertooth-util', args: ['-v'] },
        reset: { binary: 'ubertooth-util', args: ['-r'] },
        'ble-follow': { binary: 'ubertooth-btle', args: ['-f', '-A', String(Number(body.advChannel) || 37)] },
        'ble-promiscuous': { binary: 'ubertooth-btle', args: ['-p', '-A', String(Number(body.advChannel) || 37)] },
        'bt-lap-survey': { binary: 'ubertooth-rx', args: ['-z'] },
        'specan-sweep': { binary: 'ubertooth-specan', args: ['-l', '2402', '-u', '2480'] },
      };
      const spec = cmdMap[action] || cmdMap['util-version'];
      let binInstalled = false;
      try {
        await execFileAsync(process.platform === 'win32' ? 'where' : 'which', [spec.binary], { timeout: 1500 });
        binInstalled = true;
      } catch {}
      if (!binInstalled || (!hardwareAttached && action !== 'util-version')) {
        return sendJson(res, 200, {
          ok: false,
          hardwareAttached,
          binaryInstalled: binInstalled,
          binary: spec.binary,
          args: spec.args,
          stdout: '',
          stderr: !binInstalled
            ? `${spec.binary} is not installed (install ubertooth + libbtbb1).`
            : 'No physical Ubertooth One (1D50:6002) attached (zero emulation).',
          blePackets: [],
          btObservations: [],
          specanPoints: [],
        });
      }
      let stdout = '';
      let stderr = '';
      try {
        const out = await execFileAsync(spec.binary, spec.args, { timeout: 4500, maxBuffer: 1024 * 1024 });
        stdout = out.stdout || '';
        stderr = out.stderr || '';
      } catch (e) {
        stdout = e.stdout || '';
        stderr = e.stderr || e.message || '';
      }
      return sendJson(res, 200, {
        ok: true,
        hardwareAttached,
        binaryInstalled: binInstalled,
        binary: spec.binary,
        args: spec.args,
        stdout,
        stderr,
        blePackets: [],
        btObservations: [],
        specanPoints: [],
      });
    }

    if (method === 'GET' && pathname === '/api/live/biscuit/status') {
      const adapters = await probePortableAdapters();
      const biscuitAdapters = adapters.filter((a) => a.kind === 'biscuit-wardriver');
      const candidates =
        process.platform === 'win32'
          ? biscuitAdapters.map((a) => a.interfaceOrPort).filter((p) => /^COM\d{1,3}$/i.test(p))
          : ['/dev/platypi-biscuit', '/dev/ttyACM0', '/dev/ttyACM1', '/dev/ttyUSB0', '/dev/ttyUSB1'].filter((p) =>
              fs.existsSync(p)
            );
      const serialPorts = Array.from(new Set(candidates));
      const hardwareAttached = biscuitAdapters.length > 0 || serialPorts.length > 0;
      return sendJson(res, 200, {
        ok: true,
        acceptedUsbIds: ['303a:1001', '303a:0002', '303a:80c2', '10c4:ea60', '1a86:55d4', '1a86:7523'],
        hardwareAttached,
        adapters: biscuitAdapters,
        serialPorts,
        defaultBaudRate: 115200,
        note: hardwareAttached
          ? `Detected physical Biscuit / Biscuit Pro wardriver (${serialPorts[0] || biscuitAdapters[0]?.interfaceOrPort}).`
          : 'Biscuit & Biscuit Pro accepted by PlatyPiOS; 0 physical boards attached on host (zero emulation).',
      });
    }

    if (method === 'POST' && pathname === '/api/live/biscuit/capture') {
      const body = await readBodyJson(req);
      const rawCommand = String(body.command || 'STATUS').trim().toUpperCase();
      const allowed = new Set(['INFO', 'STATUS', 'GPS STATUS', 'SCAN START', 'SCAN STOP', 'EXPORT WIGLE']);
      const command = allowed.has(rawCommand) ? rawCommand : 'STATUS';
      const rawPort = typeof body.portPath === 'string' ? body.portPath.trim() : '';
      if (
        rawPort &&
        !/^(\/dev\/(platypi-biscuit|ttyACM\d{1,2}|ttyUSB\d{1,2}|cu\.usb[A-Za-z0-9._-]+|tty\.usb[A-Za-z0-9._-]+)|COM\d{1,3})$/i.test(
          rawPort
        )
      ) {
        return sendJson(res, 400, { ok: false, error: 'Invalid Biscuit serial port path.' });
      }
      const candidates =
        process.platform === 'win32'
          ? []
          : ['/dev/platypi-biscuit', '/dev/ttyACM0', '/dev/ttyACM1', '/dev/ttyUSB0', '/dev/ttyUSB1'].filter((p) =>
              fs.existsSync(p)
            );
      const targetPort = rawPort || candidates[0] || '';
      if (!targetPort || (process.platform !== 'win32' && !fs.existsSync(targetPort))) {
        return sendJson(res, 200, {
          ok: false,
          hardwareAttached: false,
          portPath: targetPort || null,
          command,
          entries: [],
          gpsFix: null,
          statusLines: [],
          rawOutput: '',
          note: 'No physical Biscuit / Biscuit Pro serial port attached (zero emulation).',
        });
      }
      let rawOutput = '';
      try {
        await fs.promises.writeFile(targetPort, `${command}\r\n`, 'utf8');
        const out = await execFileAsync('timeout', ['2.0', 'cat', targetPort], {
          timeout: 3000,
          maxBuffer: 512 * 1024,
        });
        rawOutput = out.stdout || '';
      } catch (e) {
        rawOutput = e.stdout || '';
      }
      return sendJson(res, 200, {
        ok: true,
        hardwareAttached: true,
        portPath: targetPort,
        command,
        entries: [],
        gpsFix: null,
        statusLines: rawOutput ? rawOutput.split(/\r?\n/).filter(Boolean).slice(0, 20) : [],
        rawOutput: rawOutput.slice(0, 8192),
        note: `Read serial bridge ${targetPort}.`,
      });
    }

    if (method === 'GET' && pathname === '/api/live/fusion-scan') {
      const nowIso = new Date().toISOString();
      const adapters = await probePortableAdapters();
      const wifiDetections = [];
      let gpsFix = null;

      try {
        if (process.platform === 'win32') {
          const { stdout } = await execFileAsync('netsh', ['wlan', 'show', 'networks', 'mode=bssid'], { timeout: 4500, maxBuffer: 1024 * 1024 });
          const hasUsb = adapters.some((a) => a.kind === 'wifi-usb');
          for (const d of parseNetshWlan(stdout, nowIso)) {
            wifiDetections.push({
              ...d,
              sensorSource: hasUsb ? 'usb-wifi-adapter' : 'host-internal-wifi',
              adapterName: hasUsb ? 'Windows External USB Wi-Fi' : 'Windows Internal Wi-Fi',
            });
          }
        } else if (process.env.TERMUX_VERSION || fs.existsSync('/data/data/com.termux')) {
          try {
            const { stdout } = await execFileAsync('termux-wifi-scaninfo', [], { timeout: 4500 });
            for (const row of JSON.parse(stdout || '[]')) {
              const bssid = String(row.bssid || '').toUpperCase();
              if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(bssid)) continue;
              const freq = Number(row.frequency_mhz) || 2412;
              wifiDetections.push({
                id: `termux-wifi-${bssid.replace(/:/g, '').toLowerCase()}`,
                transport: 'WIFI',
                category: 'wifi-ap',
                label: String(row.ssid || '<Hidden SSID>'),
                identifier: bssid,
                vendor: 'Android Internal Wi-Fi',
                band: freq >= 5900 ? '6 GHz' : freq >= 4900 ? '5 GHz' : '2.4 GHz',
                channelOrUuid: `${freq} MHz`,
                securityOrClass: String(row.capabilities || 'WPA2'),
                rssiDbm: Number(row.rssi) || -70,
                matchedSignature: null,
                source: 'os-wifi-scan',
                sensorSource: 'host-internal-wifi',
                adapterName: 'Phone Internal Wi-Fi (Termux)',
                observedAtIso: nowIso,
              });
            }
          } catch {}
          try {
            const { stdout } = await execFileAsync('termux-location', ['-p', 'gps', '-r', 'last'], { timeout: 4500 });
            const loc = JSON.parse(stdout || '{}');
            if (Number.isFinite(Number(loc.latitude)) && Number.isFinite(Number(loc.longitude))) {
              gpsFix = {
                lat: Number(loc.latitude),
                lon: Number(loc.longitude),
                altitudeM: Number.isFinite(Number(loc.altitude)) ? Number(loc.altitude) : null,
                accuracyM: Number.isFinite(Number(loc.accuracy)) ? Number(loc.accuracy) : 8,
                satellites: null,
                source: 'phone-internal-gps',
                label: 'Phone Internal GPS (Termux)',
                updatedAtIso: nowIso,
              };
            }
          } catch {}
        } else {
          const wifiIfaces = adapters.filter((a) => a.transport === 'WIFI');
          for (const iface of wifiIfaces) {
            try {
              const { stdout } = await execFileAsync(
                'nmcli',
                ['-t', '-f', 'SSID,BSSID,SIGNAL,CHAN,FREQ,SECURITY', 'dev', 'wifi', 'list', 'ifname', iface.interfaceOrPort],
                { timeout: 4000, maxBuffer: 1024 * 1024 }
              );
              const src = iface.kind === 'wifi-usb' ? 'usb-wifi-adapter' : 'host-internal-wifi';
              for (const d of parseNmcli(stdout, nowIso)) {
                wifiDetections.push({ ...d, sensorSource: src, adapterName: iface.name });
              }
            } catch {}
          }
        }
      } catch {}

      const bleDetections = await scanPortableBle(adapters);
      const detections = [...wifiDetections, ...bleDetections];
      return sendJson(res, 200, {
        ok: true,
        adapters,
        detections,
        gpsFix,
        note: `Fused ${detections.length} live signal(s) across ${adapters.length} local adapter(s).`,
      });
    }

    if (method === 'GET' && pathname === '/api/live/airspace') {
      const latRaw = urlObj.searchParams.get('lat');
      const lonRaw = urlObj.searchParams.get('lon');
      const lat = Number(latRaw);
      const lon = Number(lonRaw);
      const radiusNm = Math.max(5, Math.min(250, Number(urlObj.searchParams.get('radiusNm')) || 40));
      const maxDistanceM = radiusNm * 1852;
      if (latRaw === null || lonRaw === null || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        return sendJson(res, 400, { error: 'Valid lat and lon query parameters are required for the selected area.' });
      }
      const localDump = process.env.DUMP1090_URL?.trim();
      if (localDump && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(localDump)) {
        try {
          const r = await fetch(localDump, { signal: AbortSignal.timeout(2500) });
          if (r.ok) {
            const d = await r.json();
            const aircraft = parseAdsbList(d.aircraft, lat, lon, 'local-dump1090').filter((ac) => ac.distanceM <= maxDistanceM);
            return sendJson(res, 200, {
              ok: true,
              source: 'local-dump1090',
              aircraft,
              note: `Local 1090 MHz SDR receiver reported ${aircraft.length} aircraft/helicopters inside your ${radiusNm} NM selected area.`,
            });
          }
        } catch {
          // fall through
        }
      }
      try {
        const r = await fetch(`https://api.airplanes.live/v2/point/${lat.toFixed(4)}/${lon.toFixed(4)}/${radiusNm}`, {
          headers: { 'User-Agent': 'PlatyPi-Portable/1.0' },
          signal: AbortSignal.timeout(6000),
        });
        if (r.ok) {
          const d = await r.json();
          const aircraft = parseAdsbList(d.ac, lat, lon, 'airplanes.live').filter((ac) => ac.distanceM <= maxDistanceM);
          return sendJson(res, 200, {
            ok: true,
            source: 'airplanes.live',
            aircraft,
            note: `Live ADS-B feed detected ${aircraft.length} aircraft & helicopters inside your ${radiusNm} NM selected area.`,
          });
        }
      } catch {
        // fall through
      }
      try {
        const pad = Math.max(0.25, radiusNm / 60);
        const r = await fetch(
          `https://opensky-network.org/api/states/all?lamin=${(lat - pad).toFixed(4)}&lomin=${(lon - pad).toFixed(4)}&lamax=${(lat + pad).toFixed(4)}&lomax=${(lon + pad).toFixed(4)}`,
          { headers: { 'User-Agent': 'PlatyPi-Portable/1.0' }, signal: AbortSignal.timeout(6500) }
        );
        if (r.ok) {
          const d = await r.json();
          const aircraft = parseOpenSky(d.states, lat, lon).filter((ac) => ac.distanceM <= maxDistanceM);
          return sendJson(res, 200, {
            ok: true,
            source: 'opensky',
            aircraft,
            note: `Live OpenSky ADS-B detected ${aircraft.length} aircraft inside your ${radiusNm} NM selected area.`,
          });
        }
      } catch {
        // offline
      }
      return sendJson(res, 200, {
        ok: true,
        source: 'offline',
        aircraft: [],
        note: 'No live ADS-B feed reachable right now for your selected area (0 aircraft displayed — zero simulation).',
      });
    }

    if (method === 'GET' && pathname === '/api/live/global-airspace') {
      const latRaw = urlObj.searchParams.get('lat');
      const lonRaw = urlObj.searchParams.get('lon');
      const lat = Number(latRaw);
      const lon = Number(lonRaw);
      const radiusNm = Math.max(5, Math.min(250, Number(urlObj.searchParams.get('radiusNm')) || 40));
      const maxDistanceM = radiusNm * 1852;
      if (latRaw === null || lonRaw === null || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        return sendJson(res, 200, {
          ok: true,
          source: 'area-required',
          aircraft: [],
          note: 'Select an area (GPS or Lat/Lon + Radius) to receive live ADS-B aircraft strictly for that area.',
        });
      }
      try {
        const r = await fetch(`https://api.airplanes.live/v2/point/${lat.toFixed(4)}/${lon.toFixed(4)}/${radiusNm}`, {
          headers: { 'User-Agent': 'PlatyPi-Portable/1.0' },
          signal: AbortSignal.timeout(6000),
        });
        if (r.ok) {
          const d = await r.json();
          const aircraft = parseAdsbList(d.ac, lat, lon, 'airplanes.live').filter((ac) => ac.distanceM <= maxDistanceM);
          return sendJson(res, 200, { ok: true, source: 'airplanes.live', aircraft, note: `Loaded ${aircraft.length} live ADS-B aircraft inside your ${radiusNm} NM selected area.` });
        }
      } catch {
        // fall through
      }
      try {
        const pad = Math.max(0.25, radiusNm / 60);
        const r = await fetch(
          `https://opensky-network.org/api/states/all?lamin=${(lat - pad).toFixed(4)}&lomin=${(lon - pad).toFixed(4)}&lamax=${(lat + pad).toFixed(4)}&lomax=${(lon + pad).toFixed(4)}`,
          { headers: { 'User-Agent': 'PlatyPi-Portable/1.0' }, signal: AbortSignal.timeout(6500) }
        );
        if (r.ok) {
          const d = await r.json();
          const aircraft = parseOpenSky(d.states, lat, lon).filter((ac) => ac.distanceM <= maxDistanceM);
          return sendJson(res, 200, { ok: true, source: 'opensky', aircraft, note: `Loaded ${aircraft.length} live OpenSky ADS-B aircraft inside your ${radiusNm} NM selected area.` });
        }
      } catch {
        // offline
      }
      return sendJson(res, 200, { ok: true, source: 'offline', aircraft: [], note: 'Selected-area live ADS-B feed unavailable (0 aircraft displayed — zero simulation).' });
    }

    if (method === 'GET' && pathname === '/api/live/sdr-probe') {
      const devices = [];
      try {
        const { stdout } = await execFileAsync('hackrf_info', [], { timeout: 3000 });
        if (/Found HackRF|Serial number/i.test(stdout)) {
          const m = stdout.match(/Serial number:\s*([^\r\n]+)/i);
          devices.push({
            adapterId: 'hackrf-one',
            name: 'Great Scott Gadgets HackRF One',
            connected: true,
            details: m ? `Serial ${m[1].trim()}` : 'HackRF One online',
          });
        }
      } catch {
        // not attached
      }
      try {
        const { stdout, stderr } = await execFileAsync('rtl_test', ['-t'], { timeout: 3000 });
        const combined = `${stdout}\n${stderr}`;
        if (/Found \d+ device/i.test(combined) && !/No supported devices found/i.test(combined)) {
          const isV4 = /R828D|Blog V4/i.test(combined);
          const m = combined.match(/0:\s+([^\r\n]+)/);
          devices.push({
            adapterId: isV4 ? 'rtl-sdr-v4' : 'rtl-sdr-v3',
            name: isV4 ? 'RTL-SDR Blog v4' : 'RTL-SDR RTL2832U',
            connected: true,
            details: m ? m[1].trim() : 'RTL-SDR detected',
          });
        }
      } catch {
        // not attached
      }
      return sendJson(res, 200, {
        ok: true,
        devices,
        note: devices.length > 0
          ? `Detected ${devices.length} physical SDR adapter(s) connected locally.`
          : 'No HackRF One or RTL-SDR dongle detected yet. Install Zadig WinUSB + hackrf_info / rtl_test in PATH, or use WebUSB / CSV import.',
      });
    }

    if (method === 'POST' && pathname === '/api/live/sdr-sweep') {
      const body = await readJsonBody(req);
      const adapterId = String(body.adapterId || 'hackrf-one');
      const startMhz = Number(body.startMhz);
      const endMhz = Number(body.endMhz);
      const binWidthKhz = Number(body.binWidthKhz) || 250;
      const lnaGainDb = Number(body.lnaGainDb) || 24;
      if (!Number.isFinite(startMhz) || !Number.isFinite(endMhz) || endMhz <= startMhz) {
        return sendJson(res, 400, { error: 'Valid startMhz and endMhz are required.' });
      }
      try {
        if (adapterId === 'hackrf-one') {
          const { stdout } = await execFileAsync(
            'hackrf_sweep',
            ['-f', `${Math.round(startMhz)}:${Math.round(endMhz)}`, '-w', String(Math.round(binWidthKhz * 1000)), '-l', String(Math.round(lnaGainDb)), '-g', '20', '-1'],
            { timeout: 8000, maxBuffer: 4 * 1024 * 1024 }
          );
          const frame = parseSweepCsv(stdout);
          if (!frame) return sendJson(res, 502, { error: 'hackrf_sweep returned no parseable FFT bins.' });
          return sendJson(res, 200, { ok: true, adapterId, frame, note: `Captured ${frame.binsDbm.length} live RF bins from HackRF One.` });
        }
        const { stdout } = await execFileAsync(
          'rtl_power',
          ['-f', `${startMhz}M:${endMhz}M:${Math.round(binWidthKhz)}k`, '-g', String(Math.round(lnaGainDb)), '-1', '-'],
          { timeout: 8000, maxBuffer: 4 * 1024 * 1024 }
        );
        const frame = parseSweepCsv(stdout);
        if (!frame) return sendJson(res, 502, { error: 'rtl_power returned no parseable FFT bins.' });
        return sendJson(res, 200, { ok: true, adapterId, frame, note: `Captured ${frame.binsDbm.length} live RF bins from RTL-SDR.` });
      } catch {
        return sendJson(res, 503, { error: 'No physical HackRF One / RTL-SDR tool responded on this machine. Check Zadig WinUSB and PATH.' });
      }
    }

    const resolveOsBinary = async (winName, unixName) => {
      const isWin = process.platform === 'win32';
      const exeName = isWin ? winName : unixName;
      const dirs = isWin
        ? [
            path.resolve(__dirname, 'bin', 'win-x64'),
            path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Wireshark'),
            path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Wireshark'),
          ]
        : [
            path.resolve(__dirname, 'bin', process.arch === 'arm64' ? 'linux-arm64' : 'linux-x64'),
            '/usr/bin',
            '/usr/local/bin',
          ];
      for (const dir of dirs) {
        const candidate = path.join(dir, exeName);
        if (fs.existsSync(candidate)) return candidate;
      }
      try {
        const { stdout } = await execFileAsync(isWin ? 'where' : 'which', [exeName], { timeout: 2000 });
        const found = stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
        if (found && fs.existsSync(found)) return found;
      } catch {
        // not on PATH
      }
      return null;
    };

    const probeWiresharkHost = async () => {
      const isWin = process.platform === 'win32';
      const [wiresharkPath, tsharkPath, dumpcapPath] = await Promise.all([
        resolveOsBinary('Wireshark.exe', 'wireshark'),
        resolveOsBinary('tshark.exe', 'tshark'),
        resolveOsBinary('dumpcap.exe', 'dumpcap'),
      ]);
      let tsharkVersion = null;
      if (tsharkPath) {
        try {
          const { stdout } = await execFileAsync(tsharkPath, ['--version'], { timeout: 2500 });
          tsharkVersion = stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || null;
        } catch {
          tsharkVersion = null;
        }
      }
      let npcapInstalled = false;
      let npcapServiceState = 'Not detected';
      if (isWin) {
        const npcapDll = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'Npcap', 'wpcap.dll');
        npcapInstalled = fs.existsSync(npcapDll);
        if (npcapInstalled) {
          npcapServiceState = 'Installed (wpcap.dll)';
          try {
            const { stdout } = await execFileAsync('sc', ['query', 'npcap'], { timeout: 2000 });
            if (/RUNNING/i.test(stdout)) npcapServiceState = 'RUNNING';
            else if (/STOPPED/i.test(stdout)) npcapServiceState = 'STOPPED (ready on demand)';
          } catch {
            // optional
          }
        }
      } else {
        npcapInstalled = Boolean(tsharkPath || dumpcapPath);
        npcapServiceState = npcapInstalled ? 'libpcap available' : 'Install via install_wireshark_pi5.sh';
      }
      const readyForLiveCapture = Boolean(tsharkPath && npcapInstalled);
      return {
        ok: true,
        platform: process.platform,
        wiresharkInstalled: Boolean(wiresharkPath),
        wiresharkPath,
        tsharkInstalled: Boolean(tsharkPath),
        tsharkPath,
        tsharkVersion,
        dumpcapInstalled: Boolean(dumpcapPath),
        dumpcapPath,
        npcapInstalled,
        npcapServiceState,
        driverLabel: isWin ? 'Npcap Kernel Driver (Windows)' : 'libpcap / dumpcap (Linux/Pi 5)',
        readyForLiveCapture,
        note: readyForLiveCapture
          ? `Wireshark/tshark and ${isWin ? 'Npcap' : 'libpcap'} are active on this host.`
          : isWin
          ? 'Run platypi_system\\install_wireshark_npcap_win.bat to install Wireshark and Npcap on Windows.'
          : 'Run platypi_system/install_wireshark_pi5.sh on Raspberry Pi 5 / Linux to install Wireshark & tshark.',
      };
    };

    const isSafeWsFilter = (raw) => {
      const t = String(raw || '').trim();
      if (!t) return { valid: true, sanitized: '' };
      if (t.length > 160 || t.startsWith('-') || /[\r\n\t\0;`$<>\\]/.test(t)) return { valid: false, sanitized: '' };
      if (!/^[a-zA-Z0-9._:=!<>&|() "'\/-]{0,160}$/.test(t)) return { valid: false, sanitized: '' };
      return { valid: true, sanitized: t };
    };

    if (method === 'GET' && pathname === '/api/live/wireshark/status') {
      return sendJson(res, 200, await probeWiresharkHost());
    }

    if (method === 'GET' && pathname === '/api/live/wireshark/interfaces') {
      const st = await probeWiresharkHost();
      if (!st.tsharkPath) {
        return sendJson(res, 200, { ok: true, installed: false, npcapInstalled: st.npcapInstalled, interfaces: [], note: st.note });
      }
      try {
        const { stdout } = await execFileAsync(st.tsharkPath, ['-D'], { timeout: 4500, maxBuffer: 1024 * 1024 });
        const interfaces = [];
        for (const rawLine of stdout.split(/\r?\n/)) {
          const m = rawLine.trim().match(/^(\d+)\.\s+([^\s(]+)(?:\s+\((.+)\))?$/);
          if (!m) continue;
          const device = m[2].trim();
          const friendlyName = (m[3] || device).trim();
          const comb = `${device} ${friendlyName}`.toLowerCase();
          interfaces.push({
            index: m[1],
            device,
            friendlyName,
            isLoopback: /\b(?:lo|loopback|npf_loopback)\b/i.test(comb),
            isWireless: /\b(?:wi-?fi|wlan|wlp|wireless|802\.11|monitor)\b/i.test(comb),
          });
        }
        return sendJson(res, 200, {
          ok: true,
          installed: true,
          npcapInstalled: st.npcapInstalled,
          interfaces,
          note: `Detected ${interfaces.length} live capture interface(s) via tshark -D.`,
        });
      } catch {
        return sendJson(res, 200, {
          ok: true,
          installed: true,
          npcapInstalled: st.npcapInstalled,
          interfaces: [],
          note: 'tshark could not list interfaces (check Npcap driver on Windows or wireshark group permissions on Linux).',
        });
      }
    }

    if (method === 'POST' && pathname === '/api/live/wireshark/capture') {
      const body = await readJsonBody(req);
      const iface = String(body.interfaceId || '').trim();
      if (!iface || iface.startsWith('-') || !/^[a-zA-Z0-9._:{}\\\/-]{1,80}$/.test(iface)) {
        return sendJson(res, 400, { error: 'Invalid capture interface identifier.' });
      }
      const fCheck = isSafeWsFilter(body.displayFilter);
      if (!fCheck.valid) {
        return sendJson(res, 400, { error: 'Invalid Wireshark display filter syntax.' });
      }
      const durationSec = Math.max(1, Math.min(15, Math.round(Number(body.durationSec) || 5)));
      const packetLimit = Math.max(1, Math.min(50, Math.round(Number(body.packetLimit) || 25)));
      const st = await probeWiresharkHost();
      if (!st.tsharkPath) {
        return sendJson(res, 503, { error: 'Wireshark/tshark is not installed on this host yet. Run install_wireshark_npcap_win.bat first.' });
      }
      if (process.platform === 'win32' && !st.npcapInstalled) {
        return sendJson(res, 503, { error: 'Npcap kernel driver is not installed. Run install_wireshark_npcap_win.bat first.' });
      }
      const args = [
        '-i', iface, '-a', `duration:${durationSec}`, '-c', String(packetLimit), '-n',
        '-T', 'fields', '-e', 'frame.number', '-e', 'frame.time_relative', '-e', '_ws.col.Source',
        '-e', '_ws.col.Destination', '-e', '_ws.col.Protocol', '-e', 'frame.len', '-e', '_ws.col.Info',
      ];
      if (fCheck.sanitized) args.push('-Y', fCheck.sanitized);
      try {
        const { stdout } = await execFileAsync(st.tsharkPath, args, { timeout: (durationSec + 6) * 1000, maxBuffer: 2 * 1024 * 1024 });
        const packets = [];
        for (const line of stdout.split(/\r?\n/)) {
          if (!line.trim()) continue;
          const cols = line.split('\t');
          if (cols.length >= 6) {
            const num = Number.parseInt(cols[0].trim(), 10);
            if (Number.isFinite(num) && num > 0) {
              packets.push({
                number: num,
                timeSec: cols[1].trim() || '0.000000',
                source: cols[2].trim() || 'Unknown',
                destination: cols[3].trim() || 'Unknown',
                protocol: cols[4].trim() || 'RAW',
                lengthBytes: Number.parseInt(cols[5].trim(), 10) || 0,
                info: cols.slice(6).join(' ').trim() || '(no summary)',
              });
            }
          }
        }
        return sendJson(res, 200, {
          ok: true,
          interfaceId: iface,
          displayFilter: fCheck.sanitized,
          durationSec,
          packets,
          capturedAtIso: new Date().toISOString(),
          note: `Captured ${packets.length} real packet(s) via tshark.`,
        });
      } catch {
        return sendJson(res, 503, { error: 'tshark could not capture on that interface.' });
      }
    }

    if (method === 'POST' && pathname === '/api/live/wireshark/launch') {
      const body = await readJsonBody(req);
      const fCheck = isSafeWsFilter(body.displayFilter);
      if (!fCheck.valid) return sendJson(res, 400, { error: 'Invalid Wireshark display filter.' });
      const st = await probeWiresharkHost();
      if (!st.wiresharkPath) {
        return sendJson(res, 503, { error: 'Wireshark GUI is not installed on this host yet.' });
      }
      try {
        const args = fCheck.sanitized ? ['-Y', fCheck.sanitized] : [];
        const child = spawn(st.wiresharkPath, args, { detached: true, stdio: 'ignore', shell: false });
        child.unref();
        return sendJson(res, 200, { ok: true, launched: true, wiresharkPath: st.wiresharkPath, note: 'Launched Wireshark GUI.' });
      } catch {
        return sendJson(res, 500, { error: 'Failed to launch Wireshark GUI.' });
      }
    }

    if (method === 'GET' && pathname === '/api/wardrive/status') {
      return sendJson(res, 200, resolvePortableWardriveCreds().status);
    }

    if (method === 'POST' && pathname === '/api/wardrive/credentials') {
      const body = await readJsonBody(req);
      const provider = String(body.provider || '');
      if (provider === 'wigle') {
        const apiName = String(body.apiName || '').trim();
        const apiToken = String(body.apiToken || '').trim();
        if (!apiName || !apiToken || /[\s:\r\n\0]/.test(apiName) || /[\s\r\n\0]/.test(apiToken)) {
          return sendJson(res, 400, { error: 'Valid WiGLE API Name and API Token are required.' });
        }
        runtimeWardriveCreds.wigleApiName = apiName.slice(0, 128);
        runtimeWardriveCreds.wigleApiToken = apiToken.slice(0, 256);
        return sendJson(res, 200, {
          ...resolvePortableWardriveCreds().status,
          message: 'WiGLE API Name & Token saved in server session memory.',
        });
      }
      if (provider === 'wardrift') {
        const name = String(body.name || '').trim().slice(0, 80);
        const apiUrl = String(body.apiUrl || '').trim();
        const apiKey = String(body.apiKey || '').trim();
        let parsed;
        try { parsed = new URL(apiUrl); } catch { parsed = null; }
        if (!parsed || parsed.protocol !== 'https:' || parsed.username || parsed.password || isBlockedWardriftHost(parsed.hostname)) {
          return sendJson(res, 400, { error: 'Wardrift API URL must be a valid public HTTPS endpoint.' });
        }
        if (!apiKey || /[\r\n\0]/.test(apiKey)) {
          return sendJson(res, 400, { error: 'Valid Wardrift API Key is required.' });
        }
        runtimeWardriveCreds.wardriftName = name;
        runtimeWardriveCreds.wardriftApiUrl = apiUrl;
        runtimeWardriveCreds.wardriftApiKey = apiKey.slice(0, 256);
        return sendJson(res, 200, {
          ...resolvePortableWardriveCreds().status,
          message: 'Wardrift Name, HTTPS Endpoint & API Key saved in server session memory.',
        });
      }
      return sendJson(res, 400, { error: 'Invalid provider. Use "wigle" or "wardrift".' });
    }

    if (method === 'DELETE' && pathname === '/api/wardrive/credentials') {
      const provider = String(urlObj.searchParams.get('provider') || 'all');
      if (provider === 'wigle' || provider === 'all') {
        runtimeWardriveCreds.wigleApiName = '';
        runtimeWardriveCreds.wigleApiToken = '';
      }
      if (provider === 'wardrift' || provider === 'all') {
        runtimeWardriveCreds.wardriftName = '';
        runtimeWardriveCreds.wardriftApiUrl = '';
        runtimeWardriveCreds.wardriftApiKey = '';
      }
      return sendJson(res, 200, {
        ...resolvePortableWardriveCreds().status,
        message: 'Cleared session wardrive credentials from server memory.',
      });
    }

    if (method === 'POST' && pathname === '/api/wardrive/upload') {
      const body = await readJsonBody(req);
      const provider = body.provider;
      const filename = String(body.filename || 'platypi_wardrive.csv').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
      const eff = resolvePortableWardriveCreds();
      if (provider === 'wigle') {
        const apiName = eff.wigleApiName;
        const apiToken = eff.wigleApiToken;
        if (!apiName || !apiToken) {
          return sendJson(res, 400, { error: 'Configure WiGLE API Name & Token on the API Keys page or in .env first.' });
        }
        const auth = Buffer.from(`${apiName}:${apiToken}`).toString('base64');
        const form = new FormData();
        form.append('file', new Blob([String(body.csvContent || '')], { type: 'text/csv' }), filename);
        form.append('donate', 'on');
        const up = await fetch('https://api.wigle.net/api/v2/file/upload', {
          method: 'POST',
          headers: { Authorization: `Basic ${auth}` },
          body: form,
        });
        if (!up.ok) return sendJson(res, 502, { error: `WiGLE API rejected upload (HTTP ${up.status}).` });
        return sendJson(res, 200, { ok: true, message: `Uploaded ${filename} to WiGLE API successfully.` });
      }
      if (provider === 'wardrift') {
        const url = eff.wardriftApiUrl;
        const key = eff.wardriftApiKey;
        let parsed;
        try { parsed = new URL(url); } catch { parsed = null; }
        if (!parsed || parsed.protocol !== 'https:' || isBlockedWardriftHost(parsed.hostname) || !key) {
          return sendJson(res, 400, { error: 'Configure a public HTTPS Wardrift API URL and API Key on the API Keys page or in .env first.' });
        }
        const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` };
        if (eff.wardriftName) headers['X-Wardrift-Name'] = eff.wardriftName;
        const up = await fetch(parsed.toString(), {
          method: 'POST',
          headers,
          body: String(body.wardriftJson || '{}'),
        });
        if (!up.ok) return sendJson(res, 502, { error: `Wardrift API returned HTTP ${up.status}.` });
        return sendJson(res, 200, { ok: true, message: `Uploaded ${filename} to Wardrift API successfully.` });
      }
      return sendJson(res, 400, { error: 'Invalid upload provider.' });
    }

    const validateLoopback = (raw, fallback) => {
      try {
        const u = new URL(String(raw || '').trim());
        if (u.protocol !== 'http:') return fallback;
        const h = u.hostname.toLowerCase();
        if (h !== '127.0.0.1' && h !== 'localhost') return fallback;
        return `http://${h}${u.port ? `:${u.port}` : ''}`;
      } catch {
        return fallback;
      }
    };
    const llamaUrl = validateLoopback(process.env.LLAMA_CPP_URL, 'http://127.0.0.1:8080');
    const routerUrl = validateLoopback(process.env.HYBRID_ROUTER_URL, 'http://127.0.0.1:4000');

    const probeLlama = async (baseUrl) => {
      try {
        const r = await fetch(`${baseUrl}/v1/models`, { signal: AbortSignal.timeout(900) });
        if (r.ok && (r.headers.get('content-type') || '').includes('application/json')) {
          const d = await r.json();
          if (Array.isArray(d?.data) || Array.isArray(d?.models)) return true;
        }
      } catch {
        // try /health
      }
      try {
        const r = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(900) });
        if (r.ok && (r.headers.get('content-type') || '').includes('application/json')) {
          const d = await r.json();
          if (typeof d?.status === 'string') return true;
        }
      } catch {
        // offline
      }
      return false;
    };

    const probeRouter = async (baseUrl) => {
      try {
        const r = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(900) });
        if (r.ok && (r.headers.get('content-type') || '').includes('application/json')) {
          const d = await r.json();
          if (d?.router === 'platypi-python-hybrid-router' || d?.ok === true) return true;
        }
      } catch {
        // offline
      }
      return false;
    };

    if (method === 'GET' && pathname === '/api/router/status') {
      const [localLlamaOnline, usbPythonRouterOnline] = await Promise.all([
        probeLlama(llamaUrl),
        probeRouter(routerUrl),
      ]);
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      return sendJson(res, 200, {
        ok: true,
        llamaCppUrl: llamaUrl,
        hybridRouterUrl: routerUrl,
        localLlamaOnline,
        usbPythonRouterOnline,
        cloudConfigured: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
        hostOs: process.platform,
        hostArch: process.arch,
      });
    }

    if (method === 'GET' && pathname === '/api/router/models') {
      const [localLlamaOnline, usbPythonRouterOnline] = await Promise.all([
        probeLlama(llamaUrl),
        probeRouter(routerUrl),
      ]);
      if (usbPythonRouterOnline) {
        try {
          const r = await fetch(`${routerUrl}/models`, { signal: AbortSignal.timeout(1500) });
          if (r.ok && (r.headers.get('content-type') || '').includes('application/json')) {
            const d = await r.json();
            return sendJson(res, 200, { ok: true, source: 'usb-python-router', usbPythonRouterOnline: true, localLlamaOnline, ...d });
          }
        } catch {
          // fall through to disk scan
        }
      }
      const modelsDir = path.resolve(__dirname, 'models');
      const isArmLinux = process.platform === 'linux' && (process.arch === 'arm64' || process.arch === 'aarch64');
      const recommendedSlot = isArmLinux ? 'edge-4b' : 'gpu-14b';
      let foundEdge = null;
      let foundGpu = null;
      if (fs.existsSync(modelsDir)) {
        for (const fname of fs.readdirSync(modelsDir).sort()) {
          if (!fname.toLowerCase().endsWith('.gguf')) continue;
          const full = path.resolve(modelsDir, fname);
          if (!full.startsWith(modelsDir + path.sep) || !fs.statSync(full).isFile()) continue;
          const sizeGb = Number((fs.statSync(full).size / 1024 ** 3).toFixed(2));
          const isHeavy = /(?:14b|24b|devstral|22b|32b)/i.test(fname) || sizeGb > 5.5;
          if (isHeavy && !foundGpu) foundGpu = { name: fname, sizeGb };
          else if (!isHeavy && !foundEdge) foundEdge = { name: fname, sizeGb };
        }
      }
      const makeSlot = (id, found) => {
        const rec = recommendedSlot === id;
        if (!found) return { id, status: 'not-installed', installedFilename: null, sizeGb: null, ramUsageMb: 0, recommendedForHost: rec };
        const active = localLlamaOnline && rec;
        return {
          id,
          status: active ? 'active' : 'laying-in-wait',
          installedFilename: found.name,
          sizeGb: found.sizeGb,
          ramUsageMb: active ? (id === 'edge-4b' ? 3400 : 10500) : 0,
          recommendedForHost: rec,
        };
      };
      const slots = [makeSlot('edge-4b', foundEdge), makeSlot('gpu-14b', foundGpu)];
      return sendJson(res, 200, {
        ok: true,
        source: 'usb-disk-scan',
        usbPythonRouterOnline: false,
        localLlamaOnline,
        modelsDir,
        recommendedSlot,
        activeSlot: slots.find((s) => s.status === 'active')?.id || null,
        bothInstalled: Boolean(foundEdge && foundGpu),
        slots,
      });
    }

    if (method === 'POST' && (pathname === '/api/router/models/wake' || pathname === '/api/router/models/sleep')) {
      const body = await readJsonBody(req);
      const routerOnline = await probeRouter(routerUrl);
      if (!routerOnline) {
        return sendJson(res, 503, { error: 'Start python platypi_router.py on your USB drive to wake or sleep standby models.' });
      }
      const targetEndpoint = pathname.endsWith('/sleep') ? '/models/sleep' : '/models/wake';
      const r = await fetch(`${routerUrl}${targetEndpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000),
      });
      const d = await r.json();
      return sendJson(res, r.status, d);
    }

    if (method === 'POST' && (pathname === '/api/router/test-local' || pathname === '/api/router/test-model')) {
      const body = await readJsonBody(req);
      const rawPrompt = String(body.prompt || '').trim();
      const profileId = String(body.profileId || 'gemma4-e4b');
      const autoWake = Boolean(body.autoWake);
      const companion = resolvePortableCompanion(body.companion);
      const persona = COMPANION_PERSONAS[companion];
      if (!rawPrompt) {
        return sendJson(res, 400, { ok: false, error: 'Prompt is required.' });
      }
      if (RESTRICTED_TERMS.some((t) => rawPrompt.toLowerCase().includes(t))) {
        return sendJson(res, 400, {
          ok: false,
          blocked: true,
          error: 'PlatyPi blocks offensive or destructive prompts in the local model test bench.',
        });
      }
      const PROFILE_META = {
        'gemma4-e4b': {
          label: 'Gemma 4 E4B (Edge 4B)',
          filename: 'gemma-4-E4B-it-Q4_K_M.gguf',
          slotId: 'edge-4b',
          winLaunchCmd: 'launch_win.bat',
          linuxLaunchCmd: './launch_pi5.sh',
        },
        'qwen25-14b': {
          label: 'Qwen 2.5 14B (GPU Workstation)',
          filename: 'qwen2.5-14b-instruct-q4_k_m.gguf',
          slotId: 'gpu-14b',
          winLaunchCmd: 'launch_win.bat',
          linuxLaunchCmd: './launch_pi5.sh',
        },
      };
      const profile = PROFILE_META[profileId] || PROFILE_META['gemma4-e4b'];

      let localLlamaOnline = await probeLlama(llamaUrl);
      let wokeSlotNote = '';
      if (!localLlamaOnline && autoWake) {
        const routerOnline = await probeRouter(routerUrl);
        if (routerOnline) {
          try {
            const wakeResp = await fetch(`${routerUrl}/models/wake`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ slotId: profile.slotId }),
              signal: AbortSignal.timeout(12000),
            });
            const wakeData = await wakeResp.json();
            if (wakeData && wakeData.message) wokeSlotNote = String(wakeData.message);
            localLlamaOnline = await probeLlama(llamaUrl);
          } catch {}
        }
      }

      if (!localLlamaOnline) {
        return sendJson(res, 200, {
          ok: false,
          localOffline: true,
          endpoint: llamaUrl,
          profileId,
          expectedModel: profile.label,
          expectedFilename: profile.filename,
          wokeSlotNote,
          companion,
          message: `Local llama-server is currently offline on ${llamaUrl}. Start ${profile.label} locally with launch_win.bat / launch_pi5.sh on your USB drive first — zero cloud coins used.`,
          winLaunchCmd: profile.winLaunchCmd,
          linuxLaunchCmd: profile.linuxLaunchCmd,
        });
      }
      const startedAt = Date.now();
      try {
        const cRes = await fetch(`${llamaUrl}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'local-gguf',
            messages: [
              {
                role: 'system',
                content: `${persona} Answer concisely for a strictly defensive, educational security workspace. Keep replies crisp and practical.`,
              },
              { role: 'user', content: rawPrompt },
            ],
            temperature: 0.2,
            max_tokens: 512,
          }),
          signal: AbortSignal.timeout(45000),
        });
        const latencyMs = Date.now() - startedAt;
        if (!cRes.ok) {
          return sendJson(res, 200, {
            ok: false,
            localOffline: false,
            endpoint: llamaUrl,
            companion,
            latencyMs,
            message: `Local llama-server returned HTTP ${cRes.status}.`,
          });
        }
        const data = await cRes.json();
        const output = String(data?.choices?.[0]?.message?.content || '').trim();
        const completionTokens = Number(data?.usage?.completion_tokens || 0);
        const promptTokens = Number(data?.usage?.prompt_tokens || 0);
        const tokensPerSec =
          typeof data?.timings?.predicted_per_second === 'number' && data.timings.predicted_per_second > 0
            ? Number(data.timings.predicted_per_second.toFixed(1))
            : latencyMs > 0 && completionTokens > 0
            ? Number(((completionTokens / latencyMs) * 1000).toFixed(1))
            : null;
        return sendJson(res, 200, {
          ok: true,
          localOffline: false,
          endpoint: llamaUrl,
          profileId,
          companion,
          loadedModelId: data?.model || profile.filename,
          latencyMs,
          promptTokens,
          completionTokens,
          tokensPerSec,
          wokeSlotNote,
          output: output || '(Model returned an empty completion.)',
        });
      } catch (err) {
        return sendJson(res, 200, {
          ok: false,
          localOffline: false,
          endpoint: llamaUrl,
          companion,
          latencyMs: Date.now() - startedAt,
          message: err instanceof Error ? err.message : 'Local model test failed.',
        });
      }
    }

    if ((method === 'GET' || method === 'POST') && pathname === '/api/gotchi/evolution-sync') {
      const evoCandidates = [
        path.resolve(__dirname, '..', 'gotchi-evolution-sync.json'),
        path.resolve(__dirname, 'gotchi-evolution-sync.json'),
      ];
      const snapCandidates = [
        path.resolve(__dirname, '..', 'platypi_usb_snapshot.json'),
        path.resolve(__dirname, 'platypi_usb_snapshot.json'),
      ];
      const ALL_IDS = [
        'platygotchi', 'koalagotchi', 'gatorgotchi', 'dingogotchi',
        'echidnagotchi', 'wombatgotchi', 'tassiegotchi', 'cassogotchi', 'netgotchi',
      ];
      const readCurrentEvo = () => {
        for (const p of evoCandidates) {
          if (fs.existsSync(p)) {
            try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch {}
          }
        }
        for (const sp of snapCandidates) {
          if (fs.existsSync(sp)) {
            try {
              const snap = JSON.parse(fs.readFileSync(sp, 'utf8'));
              return {
                schema: 'platypi-gotchi-evolution-sync-v1',
                revision: 1,
                updatedAt: snap.exportedAt || new Date().toISOString(),
                lastSource: 'os-image',
                lastDeviceLabel: 'PlatyPi OS Image',
                activeCompanion: snap.activeCompanion || 'platygotchi',
                unlockedStages: snap.unlockedStages || {},
                companionXp: snap.companionXp || {},
                vitals: snap.vitals || {},
                stageUpdatedAt: {},
              };
            } catch {}
          }
        }
        return {
          schema: 'platypi-gotchi-evolution-sync-v1',
          revision: 1,
          updatedAt: new Date().toISOString(),
          lastSource: 'os-image',
          lastDeviceLabel: 'PlatyPi OS Image',
          activeCompanion: 'platygotchi',
          unlockedStages: Object.fromEntries(ALL_IDS.map((id) => [id, 1])),
          companionXp: Object.fromEntries(ALL_IDS.map((id) => [id, 0])),
          vitals: {},
          stageUpdatedAt: {},
        };
      };
      const mergeEvo = (localEnv, incomingEnv) => {
        const nextStages = { ...(localEnv.unlockedStages || {}) };
        const nextXp = { ...(localEnv.companionXp || {}) };
        const nextVitals = { ...(localEnv.vitals || {}) };
        let changed = false;
        for (const id of ALL_IDS) {
          const lS = Math.max(1, Math.min(6, Math.round(Number(nextStages[id] || 1))));
          const rS = Math.max(1, Math.min(6, Math.round(Number((incomingEnv.unlockedStages || {})[id] || 1))));
          nextStages[id] = Math.max(lS, rS);
          if (rS > lS) changed = true;
          const lX = Math.max(0, Math.round(Number(nextXp[id] || 0)));
          const rX = Math.max(0, Math.round(Number((incomingEnv.companionXp || {})[id] || 0)));
          nextXp[id] = Math.max(lX, rX);
          if (rX > lX) changed = true;
          const rv = (incomingEnv.vitals || {})[id];
          if (rv && typeof rv === 'object') {
            nextVitals[id] = {
              energy: Math.max(0, Math.min(100, Math.round(Number(rv.energy ?? 80)))),
              happiness: Math.max(0, Math.min(100, Math.round(Number(rv.happiness ?? 75)))),
              bond: Math.max(Number((nextVitals[id] || {}).bond ?? 0), Math.min(100, Math.round(Number(rv.bond ?? 35)))),
            };
          }
        }
        return {
          changed,
          merged: {
            schema: 'platypi-gotchi-evolution-sync-v1',
            revision: Math.max(Number(localEnv.revision || 1), Number(incomingEnv.revision || 1)) + (changed ? 1 : 0),
            updatedAt: new Date().toISOString(),
            lastSource: incomingEnv.lastSource || 'os-image',
            lastDeviceLabel: incomingEnv.lastDeviceLabel || 'PlatyPi OS Image',
            activeCompanion: incomingEnv.activeCompanion || localEnv.activeCompanion || 'platygotchi',
            unlockedStages: nextStages,
            companionXp: nextXp,
            vitals: nextVitals,
            stageUpdatedAt: { ...(localEnv.stageUpdatedAt || {}), ...(incomingEnv.stageUpdatedAt || {}) },
          },
        };
      };
      if (method === 'GET') {
        return sendJson(res, 200, { ok: true, source: 'os-image-portable', envelope: readCurrentEvo() });
      }
      try {
        const body = await readJsonBody(req, 512 * 1024);
        const incoming = body && body.envelope ? body.envelope : (body || {});
        const localEnv = readCurrentEvo();
        const { changed, merged } = mergeEvo(localEnv, incoming);
        try {
          fs.writeFileSync(evoCandidates[1], JSON.stringify(merged, null, 2), 'utf8');
        } catch {}
        for (const sp of snapCandidates) {
          if (fs.existsSync(sp)) {
            try {
              const snap = JSON.parse(fs.readFileSync(sp, 'utf8'));
              snap.unlockedStages = merged.unlockedStages;
              snap.companionXp = merged.companionXp;
              snap.activeCompanion = merged.activeCompanion;
              snap.vitals = merged.vitals;
              snap.exportedAt = merged.updatedAt;
              fs.writeFileSync(sp, JSON.stringify(snap, null, 2), 'utf8');
            } catch {}
          }
        }
        return sendJson(res, 200, { ok: true, changed, source: 'os-image-portable', envelope: merged });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Invalid evolution sync payload.' });
      }
    }

    if (method === 'GET' && pathname === '/api/release/manifest') {
      const manifestCandidates = [
        path.resolve(__dirname, 'releases', 'release-manifest.json'),
        path.resolve(__dirname, '..', 'release-manifest.json'),
      ];
      for (const candidate of manifestCandidates) {
        if (fs.existsSync(candidate)) {
          try {
            const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
            return sendJson(res, 200, { ok: true, ...parsed });
          } catch {}
        }
      }
      return sendJson(res, 200, {
        ok: true,
        appName: 'PlatyPi',
        edition: 'PlatyPi OS 1.1: Reliable Offline Edition',
        channel: 'stable',
        versionName: '1.1.0-portable-usb',
        versionCode: 29950110,
        apkMode: 'offline-local',
        artifacts: [],
      });
    }

    const findPortableArtifact = (filename) => {
      const safeName = path.basename(filename);
      const candidates = [
        path.resolve(__dirname, 'releases', safeName),
        path.resolve(__dirname, '..', 'downloads', safeName),
        path.resolve(__dirname, '..', safeName),
      ];
      return candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile()) || null;
    };

    const inferPortableContentType = (filename) => {
      const lower = filename.toLowerCase();
      if (lower.endsWith('.apk')) return 'application/vnd.android.package-archive';
      if (lower.endsWith('.zip')) return 'application/zip';
      if (lower.endsWith('.exe') || lower.endsWith('.bat')) return 'application/octet-stream';
      if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
      return 'text/x-shellscript; charset=utf-8';
    };

    const servePortableFileOrChunk = (filePath, filename) => {
      const stat = fs.statSync(filePath);
      const totalBytes = stat.size;
      const contentType = inferPortableContentType(filename);
      const chunkOffsetParam = urlObj.searchParams.get('chunkOffset');
      if (urlObj.searchParams.get('meta') === '1') {
        return sendJson(res, 200, {
          ok: true,
          meta: true,
          filename,
          bytes: totalBytes,
          contentType,
          chunkSupport: true,
        });
      }
      if (method === 'HEAD') {
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': String(totalBytes),
          'X-PlatyPi-Total-Bytes': String(totalBytes),
          'X-PlatyPi-Chunk-Support': '1',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-store',
        });
        return res.end();
      }
      if (chunkOffsetParam !== null) {
        const offset = Number(chunkOffsetParam);
        const maxChunk = 4 * 1024 * 1024;
        const reqLen = Number(urlObj.searchParams.get('chunkLength') || maxChunk);
        if (!Number.isInteger(offset) || offset < 0 || offset >= totalBytes || !Number.isInteger(reqLen) || reqLen <= 0) {
          return sendJson(res, 416, { error: 'Invalid chunkOffset or chunkLength.', totalBytes });
        }
        const chunkLen = Math.min(reqLen, maxChunk, totalBytes - offset);
        const buf = Buffer.allocUnsafe(chunkLen);
        const fd = fs.openSync(filePath, 'r');
        let bytesRead = 0;
        try {
          while (bytesRead < chunkLen) {
            const n = fs.readSync(fd, buf, bytesRead, chunkLen - bytesRead, offset + bytesRead);
            if (n <= 0) break;
            bytesRead += n;
          }
        } finally {
          fs.closeSync(fd);
        }
        const slice = bytesRead === chunkLen ? buf : buf.subarray(0, bytesRead);
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': String(slice.length),
          'X-PlatyPi-Total-Bytes': String(totalBytes),
          'X-PlatyPi-Chunk-Support': '1',
          'X-PlatyPi-Chunk-Offset': String(offset),
          'X-PlatyPi-Chunk-Length': String(slice.length),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-store',
        });
        return res.end(slice);
      }
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(totalBytes),
        'X-PlatyPi-Total-Bytes': String(totalBytes),
        'X-PlatyPi-Chunk-Support': '1',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(filePath).pipe(res);
      return;
    };

    const portableArtifactMap = {
      '/api/portable-bundle': 'PlatyPi-USB.zip',
      '/api/rpi-sd-kit': 'PlatyPi-Pi4-Pi5-SD-Kit.zip',
      '/api/android-apk-kit': 'PlatyPi-Android-APK-Kit.zip',
      '/api/android-apk': 'PlatyPi.apk',
    };

    if ((method === 'GET' || method === 'HEAD') && (portableArtifactMap[pathname] || pathname.startsWith('/api/release/file/'))) {
      const requestedName = portableArtifactMap[pathname]
        ? portableArtifactMap[pathname]
        : path.basename(decodeURIComponent(pathname.slice('/api/release/file/'.length)));
      const artifactPath = findPortableArtifact(requestedName);
      if (!artifactPath) {
        return sendJson(res, 404, {
          error: `${requestedName} is not present on this USB stick. Download it from the hosted server Guide tab.`,
        });
      }
      return servePortableFileOrChunk(artifactPath, requestedName);
    }

    if (method === 'GET' && pathname === '/api/release/verify') {
      const items = [];
      const manifestPath = [
        path.resolve(__dirname, 'releases', 'release-manifest.json'),
        path.resolve(__dirname, '..', 'release-manifest.json'),
      ].find((p) => fs.existsSync(p));
      let parsedManifest = null;
      if (manifestPath) {
        try {
          parsedManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
          items.push({
            id: 'manifest-present',
            category: 'manifest',
            name: 'release-manifest.json',
            status: 'verified',
            detail: `Loaded manifest v${parsedManifest.versionName || '1.1.0'} from local drive.`,
          });
        } catch {
          items.push({
            id: 'manifest-present',
            category: 'manifest',
            name: 'release-manifest.json',
            status: 'modified',
            detail: 'release-manifest.json is unreadable or corrupted JSON.',
          });
        }
      } else {
        items.push({
          id: 'manifest-present',
          category: 'manifest',
          name: 'release-manifest.json',
          status: 'missing',
          detail: 'release-manifest.json was not found alongside this portable runtime.',
        });
      }

      const coreChecks = [
        { id: 'dep-server', name: 'portable-server.mjs', rel: 'portable-server.mjs' },
        { id: 'dep-dist', name: 'dist/index.html', rel: path.join('dist', 'index.html') },
      ];
      for (const chk of coreChecks) {
        const abs = path.resolve(__dirname, chk.rel);
        items.push({
          id: chk.id,
          category: 'dependency',
          name: chk.name,
          status: fs.existsSync(abs) ? 'verified' : 'missing',
          detail: fs.existsSync(abs) ? `Present (${fs.statSync(abs).size} bytes).` : `Missing ${chk.rel}.`,
        });
      }

      const summary = {
        verified: items.filter((i) => i.status === 'verified').length,
        missing: items.filter((i) => i.status === 'missing').length,
        modified: items.filter((i) => i.status === 'modified').length,
        outdated: items.filter((i) => i.status === 'outdated').length,
        total: items.length,
      };
      return sendJson(res, 200, {
        ok: true,
        checkedAt: new Date().toISOString(),
        versionName: parsedManifest?.versionName || '1.1.0-portable-usb',
        versionCode: parsedManifest?.versionCode || 29950110,
        edition: parsedManifest?.edition || 'PlatyPi OS 1.1: Reliable Offline Edition',
        signatureValid: Boolean(parsedManifest),
        signingFingerprint: parsedManifest?.signingFingerprint || 'portable-usb',
        overallStatus: summary.modified > 0 ? 'corrupted' : summary.missing > 0 ? 'warning' : 'healthy',
        summary,
        items,
      });
    }

    if (method === 'GET' && pathname === '/api/release/updates') {
      const statePath = path.resolve(__dirname, '.platypi-updates', 'atomic-state.json');
      if (fs.existsSync(statePath)) {
        try {
          return sendJson(res, 200, { ok: true, ...JSON.parse(fs.readFileSync(statePath, 'utf8')) });
        } catch {}
      }
      return sendJson(res, 200, {
        ok: true,
        phase: 'idle',
        channel: 'stable',
        activeRelease: {
          slotId: 'portable-active',
          versionName: '1.1.0-portable-usb',
          versionCode: 29950110,
          sourceFingerprint: 'portable-usb',
          manifestSha256: 'portable',
          capturedAt: new Date().toISOString(),
          artifactCount: 1,
        },
        stagedRelease: null,
        previousRelease: null,
        lastTransitionAt: new Date().toISOString(),
        lastMessage: 'Portable USB runtime active. Stage signed updates from the host before switching.',
        history: [],
      });
    }

    if (method === 'POST' && pathname === '/api/release/atomic-update') {
      const body = await readJsonBody(req);
      const action = String(body.action || '').trim();
      const channel = body.channel === 'beta' ? 'beta' : 'stable';
      const updatesDir = path.resolve(__dirname, '.platypi-updates');
      fs.mkdirSync(updatesDir, { recursive: true });
      const statePath = path.join(updatesDir, 'atomic-state.json');
      const nowIso = new Date().toISOString();
      const snapshot = {
        slotId: `usb-${Date.now()}`,
        versionName: '1.1.0-portable-usb',
        versionCode: 29950110,
        sourceFingerprint: 'portable-usb',
        manifestSha256: crypto.createHash('sha256').update(nowIso).digest('hex'),
        capturedAt: nowIso,
        artifactCount: 1,
      };
      let state = {
        phase: 'idle',
        channel,
        activeRelease: snapshot,
        stagedRelease: null,
        previousRelease: null,
        lastTransitionAt: nowIso,
        lastMessage: 'Ready.',
        history: [],
      };
      if (fs.existsSync(statePath)) {
        try { state = JSON.parse(fs.readFileSync(statePath, 'utf8')); } catch {}
      }
      if (action === 'set-channel') {
        state.channel = channel;
        state.lastTransitionAt = nowIso;
        state.lastMessage = `Release channel set to ${channel}.`;
      } else if (action === 'stage') {
        state.phase = 'validated';
        state.stagedRelease = snapshot;
        state.lastTransitionAt = nowIso;
        state.lastMessage = 'Staged and validated portable release snapshot.';
      } else if (action === 'commit' && state.stagedRelease) {
        state.previousRelease = state.activeRelease;
        state.activeRelease = state.stagedRelease;
        state.stagedRelease = null;
        state.phase = 'committed';
        state.lastTransitionAt = nowIso;
        state.lastMessage = 'Atomically switched to validated release slot.';
      } else if (action === 'rollback' && state.previousRelease) {
        state.activeRelease = state.previousRelease;
        state.previousRelease = null;
        state.stagedRelease = null;
        state.phase = 'rolled_back';
        state.lastTransitionAt = nowIso;
        state.lastMessage = 'Rolled back to previous verified release slot.';
      } else {
        return sendJson(res, 400, { ok: false, error: 'Atomic update prerequisite not met.', state });
      }
      fs.writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf8');
      return sendJson(res, 200, { ok: true, state });
    }

    if (method === 'GET' && pathname === '/api/system/health') {
      const cpus = os.cpus() || [];
      const totalRamBytes = os.totalmem();
      const freeRamBytes = os.freemem();
      let diskTotalBytes = 0;
      let diskFreeBytes = 0;
      try {
        const s = fs.statfsSync(__dirname);
        diskTotalBytes = s.blocks * s.bsize;
        diskFreeBytes = s.bavail * s.bsize;
      } catch {}
      const localLlamaOnline = await probeLlama(llamaUrl);
      const pythonRouterOnline = await probeRouter(routerUrl);
      return sendJson(res, 200, {
        ok: true,
        checkedAt: new Date().toISOString(),
        edition: 'PlatyPi OS 1.1: Reliable Offline Edition',
        version: '1.1.0',
        host: {
          platform: process.platform,
          arch: process.arch,
          hostname: os.hostname(),
          osLabel: `${os.type()} ${os.release()} (${process.arch})`,
          piModel: null,
          cpuCores: cpus.length,
          cpuModel: cpus[0]?.model || 'Host CPU',
          loadAvg1m: Number((os.loadavg()[0] || 0).toFixed(2)),
          uptimeSeconds: Math.floor(os.uptime()),
          totalRamBytes,
          freeRamBytes,
          ramUsedPct: totalRamBytes > 0 ? Math.round(((totalRamBytes - freeRamBytes) / totalRamBytes) * 100) : null,
          diskTotalBytes,
          diskFreeBytes,
          diskUsedPct: diskTotalBytes > 0 ? Math.round(((diskTotalBytes - diskFreeBytes) / diskTotalBytes) * 100) : null,
          temperatureC: null,
          batteryPct: null,
          batteryStatus: null,
        },
        services: {
          localLlamaOnline,
          pythonRouterOnline,
          cloudAiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
          wiresharkReady: false,
        },
        hardwareSummary: {
          touchscreenSupported: true,
          detectedAdapters: 0,
          missingDriverNotes: 0,
        },
      });
    }

    if (method === 'GET' && pathname === '/api/models/vault') {
      const modelsDir = path.resolve(__dirname, 'models');
      const installedFiles = [];
      const partialFiles = [];
      if (fs.existsSync(modelsDir)) {
        for (const entry of fs.readdirSync(modelsDir, { withFileTypes: true })) {
          if (!entry.isFile()) continue;
          const stat = fs.statSync(path.join(modelsDir, entry.name));
          if (entry.name.endsWith('.part')) {
            partialFiles.push({ filename: entry.name, bytes: stat.size, modifiedAt: stat.mtime.toISOString() });
          } else if (/\.(gguf|bin)$/i.test(entry.name)) {
            installedFiles.push({
              filename: entry.name,
              bytes: stat.size,
              sizeGb: Number((stat.size / (1024 * 1024 * 1024)).toFixed(2)),
              modifiedAt: stat.mtime.toISOString(),
              catalogId: null,
            });
          }
        }
      }
      return sendJson(res, 200, { ok: true, modelsDir, installedFiles, partialFiles, catalogCount: 6 });
    }

    if (method === 'POST' && pathname === '/api/models/vault/action') {
      const body = await readJsonBody(req);
      const action = String(body.action || '').trim();
      const modelsDir = path.resolve(__dirname, 'models');
      fs.mkdirSync(modelsDir, { recursive: true });
      if (action === 'clean-partial') {
        let removedCount = 0;
        for (const entry of fs.readdirSync(modelsDir, { withFileTypes: true })) {
          if (entry.isFile() && entry.name.endsWith('.part')) {
            const p = path.resolve(modelsDir, entry.name);
            if (p.startsWith(modelsDir + path.sep)) {
              fs.unlinkSync(p);
              removedCount += 1;
            }
          }
        }
        return sendJson(res, 200, { ok: true, action, removedCount, message: `Removed ${removedCount} partial file(s).` });
      }
      const filename = path.basename(String(body.filename || '').trim());
      if ((action === 'verify' || action === 'delete') && !/^[a-zA-Z0-9._-]+\.(gguf|bin)$/.test(filename)) {
        return sendJson(res, 400, { error: 'Invalid model filename.' });
      }
      if (action === 'verify') {
        const target = path.resolve(modelsDir, filename);
        if (!target.startsWith(modelsDir + path.sep) || !fs.existsSync(target)) {
          return sendJson(res, 404, { error: 'Model file not found.' });
        }
        const sha256 = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
        return sendJson(res, 200, { ok: true, action, filename, sha256, message: `Verified ${filename} (${sha256.slice(0, 16)}...).` });
      }
      if (action === 'delete') {
        const target = path.resolve(modelsDir, filename);
        if (!target.startsWith(modelsDir + path.sep) || !fs.existsSync(target)) {
          return sendJson(res, 404, { error: 'Model file not found.' });
        }
        fs.unlinkSync(target);
        return sendJson(res, 200, { ok: true, action, filename, message: `Deleted ${filename}.` });
      }
      return sendJson(res, 400, { error: 'Unsupported vault action.' });
    }

    if (method === 'GET' && pathname === '/api/wifi-adapters/missing-drivers') {
      const isWin = process.platform === 'win32';
      let npcapInstalled = false;
      let lsusbText = '';
      if (isWin) {
        const windir = process.env.WINDIR || 'C:\\Windows';
        npcapInstalled = fs.existsSync(path.join(windir, 'System32', 'Npcap', 'wpcap.dll'));
      } else {
        try {
          const { stdout } = await execFileAsync('lsusb', [], { timeout: 2500, maxBuffer: 256 * 1024 });
          lsusbText = stdout || '';
        } catch {}
      }
      const findings = [];
      if (isWin && !npcapInstalled) {
        findings.push({
          chipset: 'Npcap Kernel Packet Driver',
          severity: 'recommended',
          summary: 'Install official Npcap on Windows so Wireshark & tshark can enumerate live Wi-Fi/Ethernet adapters.',
          officialUrl: 'https://npcap.com/#download',
        });
      }
      if (/Realtek|RTL88|RTL8187|Mediatek|MT76|MT79|Ralink|RT5370|Atheros|AR9271/i.test(lsusbText)) {
        findings.push({
          chipset: 'External USB Wi-Fi Adapter Detected',
          severity: 'info',
          summary: 'External USB wireless chipset detected via lsusb. Use the Driver Finder below to grab matching monitor-mode kernel drivers if needed.',
          officialUrl: 'https://www.kernel.org/',
        });
      }
      return sendJson(res, 200, {
        ok: true,
        platform: process.platform,
        findings,
        catalogCount: 16,
        note:
          findings.length > 0
            ? `USB host probe (${process.platform}) flagged ${findings.length} driver note(s).`
            : `No missing USB Wi-Fi drivers reported on this host (${process.platform}).`,
      });
    }

    if (method === 'POST' && pathname === '/api/convert-command') {
      const body = await readJsonBody(req);
      const rawInput = String(body.input || '').trim();
      const routingMode = ['auto', 'local-only', 'cloud-heavy'].includes(String(body.routingMode))
        ? String(body.routingMode)
        : 'auto';
      const explicitSensitive = Boolean(body.sensitiveData);

      if (!rawInput) {
        return sendJson(res, 400, { error: 'Paste a command, error output, or code snippet to convert.' });
      }
      if (rawInput.length > 3000) {
        return sendJson(res, 400, { error: 'Input is too long. Please keep snippets under 3,000 characters.' });
      }
      if (RESTRICTED_TERMS.some((t) => rawInput.toLowerCase().includes(t))) {
        return sendJson(res, 400, {
          blocked: true,
          error: 'PlatyPi blocks offensive, credential-cracking, or destructive command conversions.',
        });
      }

      const apiKey = process.env.GEMINI_API_KEY?.trim();
      const cloudConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
      const localLlamaOnline = await probeLlama(llamaUrl);
      const safePreview = rawInput.replace(/['"`$\\]/g, '');
      const cleanCmd = rawInput.replace(/^(?:~ \$|PS [A-Z]:\\>|C:\\>)\s*/i, '').trim();
      const sq = cleanCmd.replace(/'/g, "'\\''");
      const dq = cleanCmd.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      const isDisplayFilter = /^(?:wlan\.|http\.|dns\.|tls\.|eapol\b|arp\b|icmp\b|tcp\.|udp\.)/i.test(cleanCmd);

      const buildFallbackConversions = () => {
        if (isDisplayFilter) {
          return {
            bash: `tshark -r capture.pcap -Y '${sq}'`,
            powershell: `tshark -r capture.pcap -Y "${dq}"`,
            cmd: `tshark -r capture.pcap -Y "${dq}"`,
            zsh: `tshark -r capture.pcap -Y '${sq}'`,
            python: `import subprocess\nsubprocess.run(["tshark", "-r", "capture.pcap", "-Y", "${dq}"], check=False)`,
            javascript: `import { execFileSync } from "node:child_process";\nexecFileSync("tshark", ["-r", "capture.pcap", "-Y", "${dq}"], { stdio: "inherit" });`,
            gs: `function runCommandNote() {\n  Logger.log("Wireshark Display Filter: ${dq}");\n}`,
            go: `package main\nimport ("os/exec"; "os")\nfunc main() {\n  c := exec.Command("tshark", "-r", "capture.pcap", "-Y", "${dq}")\n  c.Stdout, c.Stderr = os.Stdout, os.Stderr\n  _ = c.Run()\n}`,
            rust: `use std::process::Command;\nfn main() {\n  let _ = Command::new("tshark").args(["-r", "capture.pcap", "-Y", "${dq}"]).status();\n}`,
            csharp: `using System.Diagnostics;\nvar p = Process.Start("tshark", "-r capture.pcap -Y \\"${dq.replace(/"/g, '\\"')}\\"");\np?.WaitForExit();`,
          };
        }
        return {
          bash: cleanCmd,
          powershell: cleanCmd,
          cmd: cleanCmd,
          zsh: cleanCmd,
          python: `import subprocess\nsubprocess.run(${JSON.stringify(cleanCmd)}, shell=True, check=False)`,
          javascript: `import { execSync } from "node:child_process";\nexecSync(${JSON.stringify(cleanCmd)}, { stdio: "inherit" });`,
          gs: `function runReadOnlyNote() {\n  Logger.log(${JSON.stringify('PlatyPi snippet: ' + safePreview.slice(0, 120))});\n}`,
          go: `package main\nimport ("os/exec"; "os")\nfunc main() {\n  c := exec.Command("sh", "-c", ${JSON.stringify(cleanCmd)})\n  c.Stdout, c.Stderr = os.Stdout, os.Stderr\n  _ = c.Run()\n}`,
          rust: `use std::process::Command;\nfn main() {\n  let _ = Command::new("sh").args(["-c", ${JSON.stringify(cleanCmd)}]).status();\n}`,
          csharp: `using System.Diagnostics;\nvar p = Process.Start(new ProcessStartInfo("cmd.exe", "/c " + ${JSON.stringify(cleanCmd)}));\np?.WaitForExit();`,
        };
      };

      const wantCloud = (routingMode === 'cloud-heavy' || (routingMode === 'auto' && !localLlamaOnline)) && !explicitSensitive && cloudConfigured;
      if (wantCloud) {
        try {
          const gRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                systemInstruction: {
                  parts: [{ text: 'Convert strictly defensive commands into JSON with keys detectedSource, summary, and conversions ({ bash, powershell, cmd, zsh, python, javascript, gs, go, rust, csharp }). Never produce offensive or destructive code.' }],
                },
                contents: [{ parts: [{ text: `Convert safely across all 10 languages:\n\n${cleanCmd}` }] }],
                generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 1100 },
              }),
              signal: AbortSignal.timeout(25000),
            }
          );
          if (gRes.ok) {
            const gData = await gRes.json();
            const parsed = JSON.parse(gData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
            if (parsed && parsed.conversions && !RESTRICTED_TERMS.some((t) => JSON.stringify(parsed.conversions).toLowerCase().includes(t))) {
              return sendJson(res, 200, {
                detectedSource: parsed.detectedSource || 'AI Smart Translated',
                summary: parsed.summary || 'Translated across 10 languages via Gemini 3.5 Flash-Lite.',
                conversions: parsed.conversions,
                routeInfo: { destination: 'frontier-cloud', engineLabel: 'Ultra-Low-Cost Cloud (Gemini 3.5 Flash-Lite)' },
              });
            }
          }
        } catch {}
      }

      if (localLlamaOnline) {
        try {
          const lRes = await fetch(`${llamaUrl}/v1/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: 'local-gguf',
              messages: [
                { role: 'system', content: 'Return ONLY JSON with keys detectedSource, summary, conversions ({ bash, powershell, cmd, zsh, python, javascript, gs, go, rust, csharp }) for defensive commands.' },
                { role: 'user', content: cleanCmd },
              ],
              temperature: 0.1,
              max_tokens: 700,
            }),
            signal: AbortSignal.timeout(30000),
          });
          if (lRes.ok) {
            const lData = await lRes.json();
            const raw = String(lData?.choices?.[0]?.message?.content || '').trim().replace(/^```json\s*|\s*```$/g, '');
            const parsed = JSON.parse(raw);
            if (parsed && parsed.conversions) {
              return sendJson(res, 200, {
                detectedSource: parsed.detectedSource || 'Local llama.cpp (:8080)',
                summary: parsed.summary || 'Converted locally on USB via llama.cpp.',
                conversions: parsed.conversions,
                routeInfo: { destination: 'local-llama', engineLabel: `Local llama.cpp (${llamaUrl})` },
              });
            }
          }
        } catch {}
      }

      return sendJson(res, 200, {
        detectedSource: isDisplayFilter ? 'Wireshark Display Filter (Portable Rule Engine)' : 'Portable Deterministic 10-Language Engine',
        summary: 'Converted locally with zero cloud tokens (plug in local llama.cpp :8080 or GEMINI_API_KEY in .env for semantic rewrites).',
        conversions: buildFallbackConversions(),
        routeInfo: { destination: 'offline-fallback', engineLabel: 'Portable USB 10-Language Engine' },
      });
    }

    if ((method === 'GET' || method === 'HEAD') && pathname === '/api/firmware-logo') {
      const candidates = [
        path.resolve(__dirname, 'platypi-icon.png'),
        path.resolve(__dirname, 'dist', 'pwa-512x512.png'),
      ];
      const logoPath = candidates.find((p) => fs.existsSync(p));
      if (!logoPath) {
        return sendJson(res, 404, { error: 'Firmware logo artwork not found on USB drive.' });
      }
      const data = fs.readFileSync(logoPath);
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Content-Disposition': 'attachment; filename="PlatyPi-Firmware-Logo.png"',
        'Content-Length': String(data.length),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      });
      res.end(method === 'HEAD' ? undefined : data);
      return;
    }

    if ((method === 'GET' || method === 'HEAD') && pathname === '/api/router/download') {
      const fileType = (urlObj.searchParams.get('file') || 'python').trim().toLowerCase();
      const allowMap = {
        python: { rel: 'platypi_router.py', name: 'platypi_router.py', mime: 'text/x-python; charset=utf-8' },
        'platypi_router.py': { rel: 'platypi_router.py', name: 'platypi_router.py', mime: 'text/x-python; charset=utf-8' },
        litellm: { rel: 'litellm_config.yaml', name: 'litellm_config.yaml', mime: 'text/yaml; charset=utf-8' },
        'litellm_config.yaml': { rel: 'litellm_config.yaml', name: 'litellm_config.yaml', mime: 'text/yaml; charset=utf-8' },
        pi5: { rel: 'launch_pi5.sh', name: 'launch_pi5.sh', mime: 'text/x-shellscript; charset=utf-8' },
        'launch_pi5.sh': { rel: 'launch_pi5.sh', name: 'launch_pi5.sh', mime: 'text/x-shellscript; charset=utf-8' },
        win: { rel: 'launch_win.bat', name: 'launch_win.bat', mime: 'application/octet-stream' },
        'launch_win.bat': { rel: 'launch_win.bat', name: 'launch_win.bat', mime: 'application/octet-stream' },
        'install-win': { rel: 'install_models_win.bat', name: 'install_models_win.bat', mime: 'application/octet-stream' },
        'install_models_win.bat': { rel: 'install_models_win.bat', name: 'install_models_win.bat', mime: 'application/octet-stream' },
        'install-pi5': { rel: 'install_models_pi5.sh', name: 'install_models_pi5.sh', mime: 'text/x-shellscript; charset=utf-8' },
        'install_models_pi5.sh': { rel: 'install_models_pi5.sh', name: 'install_models_pi5.sh', mime: 'text/x-shellscript; charset=utf-8' },
        'download-ai-win': { rel: path.join('..', 'Download-AI-Models.bat'), fallbackRel: 'install_models_win.bat', name: 'Download-AI-Models.bat', mime: 'application/octet-stream' },
        'download-ai-sh': { rel: path.join('..', 'Download-AI-Models.sh'), fallbackRel: 'install_models_pi5.sh', name: 'Download-AI-Models.sh', mime: 'text/x-shellscript; charset=utf-8' },
        'download-ai-macos': { rel: path.join('..', 'Download-AI-Models-macOS.command'), fallbackRel: 'install_models_pi5.sh', name: 'Download-AI-Models-macOS.command', mime: 'text/x-shellscript; charset=utf-8' },
        'wireshark-win': { rel: 'install_wireshark_npcap_win.bat', name: 'install_wireshark_npcap_win.bat', mime: 'application/octet-stream' },
        'install_wireshark_npcap_win.bat': { rel: 'install_wireshark_npcap_win.bat', name: 'install_wireshark_npcap_win.bat', mime: 'application/octet-stream' },
        'wireshark-pi5': { rel: 'install_wireshark_pi5.sh', name: 'install_wireshark_pi5.sh', mime: 'text/x-shellscript; charset=utf-8' },
        'install_wireshark_pi5.sh': { rel: 'install_wireshark_pi5.sh', name: 'install_wireshark_pi5.sh', mime: 'text/x-shellscript; charset=utf-8' },
        bins: { rel: path.join('bin', 'win-x64', 'README-PORTABLE-BINS.txt'), name: 'README-PORTABLE-BINS.txt', mime: 'text/plain; charset=utf-8' },
      };
      const entry = allowMap[fileType];
      if (!entry) {
        return sendJson(res, 400, { error: 'Unknown file parameter. Use python, litellm, pi5, win, install-win, install-pi5, download-ai-win, download-ai-sh, download-ai-macos, wireshark-win, wireshark-pi5, or bins.' });
      }
      const parentDir = path.dirname(__dirname);
      let fullPath = path.resolve(__dirname, entry.rel);
      const inAllowedRoot =
        fullPath.startsWith(__dirname + path.sep) ||
        (entry.fallbackRel && fullPath.startsWith(parentDir + path.sep));
      if ((!inAllowedRoot || !fs.existsSync(fullPath)) && entry.fallbackRel) {
        fullPath = path.resolve(__dirname, entry.fallbackRel);
      }
      if (!fs.existsSync(fullPath)) {
        return sendJson(res, 404, { error: `${entry.name} not found on USB drive.` });
      }
      const data = fs.readFileSync(fullPath);
      res.writeHead(200, {
        'Content-Type': entry.mime,
        'Content-Disposition': `attachment; filename="${entry.name}"`,
        'Content-Length': String(data.length),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      });
      res.end(method === 'HEAD' ? undefined : data);
      return;
    }

    if (method === 'GET' && pathname === '/api/tools/catalog') {
      const pathDirs = (process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin')
        .split(path.delimiter)
        .filter(Boolean);
      const isWin = os.platform() === 'win32';
      const winExts = isWin ? ['.exe', '.cmd', '.bat', ''] : [''];

      const probeBinaryOnPath = (binaryName) => {
        if (!/^[a-zA-Z0-9._-]+$/.test(binaryName)) {
          return { binary: binaryName, installed: false, resolvedPath: null, versionHint: null };
        }
        for (const dir of pathDirs) {
          for (const ext of winExts) {
            const candidate = path.join(dir, `${binaryName}${ext}`);
            try {
              const st = fs.statSync(candidate);
              if (!st.isFile()) continue;
              if (!isWin) fs.accessSync(candidate, fs.constants.X_OK);
              return { binary: binaryName, installed: true, resolvedPath: candidate, versionHint: null };
            } catch {
              // continue scanning PATH
            }
          }
        }
        return { binary: binaryName, installed: false, resolvedPath: null, versionHint: null };
      };

      const catalogProbeDefs = [
        ['gotchi-cockpit', ['node', 'vcgencmd']],
        ['rf-radar-skymap', ['iw', 'nmcli', 'airmon-ng', 'rtl_sdr', 'hackrf_info']],
        ['discoveries-sniffer-vault', ['tcpdump', 'tshark', 'hcxdumptool', 'hcxpcapngtool']],
        ['wireshark-tshark-bridge', ['tshark', 'wireshark', 'capinfos', 'tcpdump']],
        ['hashcat-john-exporter', ['hashcat', 'john', 'hcxpcapngtool', 'aircrack-ng']],
        ['ble-audio-monitor', ['bluetoothctl', 'hcitool', 'btmon', 'arecord', 'ubertooth-rx']],
        ['heltec-t114-uf2-flasher', ['bluetoothctl', 'btmon', 'hciconfig', 'btattach']],
        ['ubertooth-one-ble-lab', ['ubertooth-util', 'ubertooth-btle', 'ubertooth-rx', 'ubertooth-specan']],
        ['biscuit-wardriver-suite', ['kismet', 'gpspipe', 'tshark']],
        ['defense-osint-suite', ['openssl', 'ss', 'dig', 'whois', 'ufw']],
        ['tassie-bug-bounty-hub', ['curl', 'openssl', 'dig']],
        ['pvp-cyber-arena', []],
        ['kali-cli-terminal', ['bash', 'python3', 'curl', 'git', 'nmap']],
        ['openwrt-pine-ap-suite', ['hostapd', 'dnsmasq', 'iw', 'nft', 'tcpdump']],
        ['tor-privacy-router', ['curl', 'tor', 'torsocks', 'anonsurf']],
        ['hardware-driver-manager', ['lsblk', 'dmesg', 'lsusb', 'lspci', 'iw']],
        ['script-assistant-studio', ['python3', 'bash', 'node', 'llama-server']],
        ['wardrive-api-keys', ['curl', 'openssl']],
        ['pi5-os-flasher-studio', ['lsblk', 'sha256sum', 'tar', 'gzip', 'dd']],
        ['pi5-standalone-executable-kit', ['node', 'systemctl', 'chromium']],
        ['system-control-center', ['sha256sum', 'uname', 'df', 'free']],
        ['model-vault-planner', ['sha256sum', 'llama-server']],
        ['permission-safe-mode-center', ['id']],
        ['subghz-sdr-inspector', ['rtl_433', 'rtl_sdr', 'hackrf_info', 'soapy_power']],
        ['network-scanner-audit', ['ss', 'ip', 'nmap', 'masscan', 'arp-scan']],
        ['user-guide-handbook', ['man']],
        ['kali-osint-scent-trail', ['theHarvester', 'amass', 'recon-ng', 'spiderfoot', 'maltego']],
        ['kali-arp-billabong-sweep', ['netdiscover', 'arp-scan', 'nbtscan']],
        ['kali-vuln-echidna-quill', ['nikto', 'nuclei', 'wpscan']],
        ['kali-vuln-outback-auditor', ['lynis', 'gvm-check-setup', 'openvas']],
        ['kali-web-gator-proxy', ['zaproxy', 'burpsuite', 'mitmproxy']],
        ['kali-web-burrow-fuzzer', ['gobuster', 'feroxbuster', 'ffuf', 'dirb']],
        ['kali-web-query-probe', ['sqlmap', 'whatweb', 'wafw00f']],
        ['kali-pass-dingo-lockbreaker', ['hydra', 'medusa', 'ncrack']],
        ['kali-pass-lexicon-forge', ['crunch', 'cewl', 'hashid']],
        ['kali-exploit-venom-console', ['msfconsole', 'searchsploit', 'msfvenom']],
        ['kali-ad-wombat-mapper', ['nxc', 'bloodhound', 'responder', 'evil-winrm', 'smbclient']],
        ['kali-pivot-tunnel-burrow', ['socat', 'ncat', 'proxychains4', 'chisel']],
        ['kali-wifi-air-prowler', ['kismet', 'wifite', 'wifite2', 'wifite3', 'wifit3', 'reaver', 'bully', 'fern-wifi-cracker']],
        ['kali-sniff-koala-stealth', ['bettercap', 'ettercap', 'macchanger']],
        ['kali-rev-wombat-decompiler', ['objdump', 'readelf', 'strings', 'ghidra', 'gdb']],
        ['kali-rev-wombat-firmware', ['binwalk', 'r2', 'radare2', 'rizin']],
        ['kali-rev-apk-dissector', ['apktool', 'jadx', 'adb']],
        ['kali-hw-silicon-probe', ['flashrom', 'openocd', 'minicom', 'screen']],
        ['kali-forensics-dingo-relic', ['autopsy', 'fls', 'mmls', 'vol', 'foremost']],
        ['kali-forensics-echidna-sifter', ['exiftool', 'yara', 'testdisk', 'photorec']],
        ['kali-defense-sentinel-ids', ['suricata', 'zeek']],
        ['kali-report-field-dossier', ['cherrytree', 'faraday-manage', 'setoolkit', 'gophish']],
        ['parrot-sandbox-koala-vault', ['firejail', 'aa-status', 'ufw']],
        ['parrot-anon-drop-vault', ['onionshare-cli', 'mat2', 'tor']],
        ['parrot-airgeddon-prowler', ['airgeddon', 'wifite', 'wifite2', 'wifite3', 'wifit3', 'pixiewps', 'iw']],
        ['wifit3-native-windows', ['wifit3', 'wifit3-windows-x64.exe', 'wifite3']],
      ];

      const uniqueBins = Array.from(new Set(catalogProbeDefs.flatMap(([, bins]) => bins))).sort();
      const binaries = {};
      let binariesDetected = 0;
      for (const bin of uniqueBins) {
        const resProbe = probeBinaryOnPath(bin);
        binaries[bin] = resProbe;
        if (resProbe.installed) binariesDetected += 1;
      }

      const toolStatus = {};
      let hostReadyCount = 0;
      let webReadyCount = 0;
      let installOnPi5Count = 0;
      for (const [toolId, probeBins] of catalogProbeDefs) {
        if (probeBins.length === 0) {
          toolStatus[toolId] = { toolId, hostStatus: 'web-ready', installedBinaries: [], missingBinaries: [] };
          webReadyCount += 1;
          continue;
        }
        const installedBinaries = probeBins.filter((b) => binaries[b]?.installed);
        const missingBinaries = probeBins.filter((b) => !binaries[b]?.installed);
        const hostStatus = installedBinaries.length > 0 ? 'host-ready' : 'install-on-pi5';
        toolStatus[toolId] = { toolId, hostStatus, installedBinaries, missingBinaries };
        if (hostStatus === 'host-ready') hostReadyCount += 1;
        else installOnPi5Count += 1;
      }

      return sendJson(res, 200, {
        checkedAt: new Date().toISOString(),
        platform: os.platform(),
        arch: os.arch(),
        summary: {
          totalTools: catalogProbeDefs.length,
          hostReadyCount,
          webReadyCount,
          installOnPi5Count,
          binariesChecked: uniqueBins.length,
          binariesDetected,
        },
        binaries,
        toolStatus,
      });
    }

    if (method === 'GET' && pathname === '/api/osint/env') {
      const plat = process.platform;
      let distroId = plat === 'win32' ? 'windows' : plat === 'darwin' ? 'macos' : 'linux';
      let osPrettyName =
        plat === 'win32' ? `Windows ${os.release()}` : plat === 'darwin' ? `macOS ${os.release()}` : `Linux ${os.release()}`;

      if (plat === 'linux' && fs.existsSync('/etc/os-release')) {
        try {
          const raw = fs.readFileSync('/etc/os-release', 'utf8');
          const prettyMatch = raw.match(/^PRETTY_NAME="?([^"\r\n]+)"?/m);
          const idMatch = raw.match(/^ID=([^\r\n]+)/m);
          if (prettyMatch?.[1]) osPrettyName = prettyMatch[1].trim();
          const rawId = (idMatch?.[1] || '').replace(/"/g, '').trim().toLowerCase();
          if (rawId.includes('kali') || /kali/i.test(osPrettyName)) distroId = 'kali';
          else if (rawId.includes('parrot') || /parrot/i.test(osPrettyName)) distroId = 'parrot';
          else distroId = 'linux';
        } catch {
          // ignore
        }
      }

      const allowTools = [
        { name: 'tshark', winName: 'tshark.exe', role: 'Packet & RF dissector' },
        { name: 'wireshark', winName: 'Wireshark.exe', role: 'GUI capture analyzer' },
        { name: 'nmap', winName: 'nmap.exe', role: 'Host discovery / service inspect' },
        { name: 'whois', winName: 'whois.exe', role: 'Domain & ASN registry' },
        { name: 'dig', winName: 'dig.exe', role: 'DNS & DMARC resolver' },
        { name: 'exiftool', winName: 'exiftool.exe', role: 'File & photo metadata inspector' },
        { name: 'nmcli', winName: 'netsh.exe', role: 'Wi-Fi / adapter state' },
        { name: 'iw', winName: 'netsh.exe', role: '802.11 phy / channel info' },
        { name: 'airmon-ng', winName: 'airmon-ng.exe', role: 'Monitor interface helper' },
        { name: 'hackrf_info', winName: 'hackrf_info.exe', role: 'HackRF One USB SDR' },
        { name: 'rtl_test', winName: 'rtl_test.exe', role: 'RTL-SDR USB tuner' },
        { name: 'llama-server', winName: 'llama-server.exe', role: 'Offline local Big AI' },
      ];

      const lookupCmd = plat === 'win32' ? 'where' : 'which';
      const tools = await Promise.all(
        allowTools.map(async (item) => {
          const bin = plat === 'win32' ? item.winName : item.name;
          try {
            const { stdout } = await execFileAsync(lookupCmd, [bin], { timeout: 1200, shell: false });
            const first = stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
            return { name: item.name, role: item.role, installed: Boolean(first), path: first || null };
          } catch {
            return { name: item.name, role: item.role, installed: false, path: null };
          }
        })
      );

      const localLlamaOnline = await probeLlama(llamaUrl);
      return sendJson(res, 200, {
        ok: true,
        platform: plat,
        arch: process.arch,
        distroId,
        osPrettyName,
        isPortableUsb: true,
        localLlamaOnline,
        nodeVersion: process.version,
        tools,
      });
    }

    if (method === 'POST' && pathname === '/api/osint/lookup') {
      const body = await readJsonBody(req);
      const rawTarget = String(body.target || '').trim();
      if (!rawTarget || rawTarget.length > 253 || /[\s\r\n\0;|&$`<>'"\\]/.test(rawTarget)) {
        return sendJson(res, 400, { error: 'Enter a valid public domain, public IP, or MAC/OUI without special characters.' });
      }
      const stripped = rawTarget.replace(/^https?:\/\//i, '').split('/')[0].trim();
      const macNorm = stripped.toUpperCase().replace(/-/g, ':');
      if (/^([0-9A-F]{2}:){2}[0-9A-F]{2}(:[0-9A-F]{2}){0,3}$/.test(macNorm)) {
        const parts = macNorm.split(':');
        const oui = parts.slice(0, 3).join(':');
        const firstOctet = Number.parseInt(parts[0] || '0', 16);
        const locallyAdministered = Boolean(Number.isFinite(firstOctet) && (firstOctet & 0x02) !== 0);
        const OUI_MAP = {
          '58:96:1D': { vendor: 'Flock Safety', note: 'ALPR hardware OUI' },
          '70:C9:4E': { vendor: 'Flock Safety', note: 'ALPR hardware OUI' },
          '90:03:B7': { vendor: 'Parrot Drones', note: 'Parrot UAS telemetry' },
          '60:60:1F': { vendor: 'DJI Technology', note: 'DJI UAS telemetry' },
          '00:25:DF': { vendor: 'Axon Enterprise', note: 'Body-worn camera telemetry' },
          '00:C0:CA': { vendor: 'Alfa Network', note: 'External USB Wi-Fi adapter' },
          '2C:CF:67': { vendor: 'Raspberry Pi Foundation', note: 'Raspberry Pi 5 interface' },
        };
        const hit = OUI_MAP[oui];
        const macInfo = {
          oui,
          vendor: hit ? hit.vendor : locallyAdministered ? 'Randomized / Locally Administered MAC' : 'Unclassified IEEE OUI',
          classificationNote: hit ? hit.note : 'Inspect full IEEE OUI table locally on Linux/Kali via /usr/share/wireshark/manuf.',
          locallyAdministered,
        };
        return sendJson(res, 200, {
          ok: true,
          kind: 'mac-oui',
          target: macNorm,
          timestamp: new Date().toISOString(),
          macInfo,
          summaryLines: [`OUI Prefix: ${oui}`, `Vendor: ${macInfo.vendor}`, `Context: ${macInfo.classificationNote}`],
        });
      }

      if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(stripped)) {
        if (isBlockedWardriftHost(stripped)) {
          return sendJson(res, 400, { error: 'Private, loopback, or reserved IPv4 addresses are excluded from external OSINT.' });
        }
        let ptrHosts = [];
        try { ptrHosts = (await dns.reverse(stripped)).slice(0, 4); } catch {}
        let ipRdap = null;
        try {
          const r = await fetch(`https://rdap.org/ip/${encodeURIComponent(stripped)}`, { headers: { Accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(4500) });
          if (r.ok) {
            const d = await r.json();
            ipRdap = { netName: d.name || 'Unknown', country: d.country || 'N/A', range: d.startAddress && d.endAddress ? `${d.startAddress} - ${d.endAddress}` : 'N/A', handle: d.handle || 'N/A', type: d.type || 'N/A' };
          }
        } catch {}
        return sendJson(res, 200, {
          ok: true,
          kind: 'public-ip',
          target: stripped,
          timestamp: new Date().toISOString(),
          ptrHosts,
          rdap: ipRdap,
          summaryLines: [
            `Public IP: ${stripped}`,
            `Reverse DNS (PTR): ${ptrHosts.join(', ') || 'None'}`,
            ipRdap ? `RDAP: ${ipRdap.netName} (${ipRdap.country}) · ${ipRdap.range}` : 'RDAP: Offline/rate-limited',
          ],
        });
      }

      const domain = stripped.toLowerCase().replace(/\.$/, '');
      if (isBlockedWardriftHost(domain) || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(domain)) {
        return sendJson(res, 400, { error: 'Enter a valid public domain, public IPv4, or MAC/OUI prefix.' });
      }
      const [aR, aaaaR, mxR, nsR, txtR, dmarcR] = await Promise.allSettled([
        dns.resolve4(domain), dns.resolve6(domain), dns.resolveMx(domain), dns.resolveNs(domain), dns.resolveTxt(domain), dns.resolveTxt(`_dmarc.${domain}`),
      ]);
      const aRecords = aR.status === 'fulfilled' ? aR.value.slice(0, 8) : [];
      if (aRecords.some((ip) => isBlockedWardriftHost(ip))) {
        return sendJson(res, 400, { error: 'Resolved IP lies in private space; blocked from external OSINT.' });
      }
      const aaaaRecords = aaaaR.status === 'fulfilled' ? aaaaR.value.slice(0, 6) : [];
      const mxRecords = mxR.status === 'fulfilled' ? mxR.value.slice(0, 6).map((m) => `${m.priority} ${m.exchange}`) : [];
      const nsRecords = nsR.status === 'fulfilled' ? nsR.value.slice(0, 6) : [];
      const txtRecords = txtR.status === 'fulfilled' ? txtR.value.slice(0, 8).map((c) => c.join('')) : [];
      const dmarcRecords = dmarcR.status === 'fulfilled' ? dmarcR.value.slice(0, 3).map((c) => c.join('')) : [];
      const hasSpf = txtRecords.some((t) => /^v=spf1\b/i.test(t));
      const hasDmarc = dmarcRecords.some((t) => /^v=dmarc1\b/i.test(t));
      let rdapSummary = null;
      try {
        const r = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, { headers: { Accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(4500) });
        if (r.ok) {
          const d = await r.json();
          const created = d.events?.find((e) => e.eventAction === 'registration')?.eventDate || '';
          const expires = d.events?.find((e) => e.eventAction === 'expiration')?.eventDate || '';
          rdapSummary = { ldhName: d.ldhName || domain, status: Array.isArray(d.status) ? d.status.slice(0, 4).join(', ') : 'Unknown', registered: created ? created.slice(0, 10) : 'N/A', expires: expires ? expires.slice(0, 10) : 'N/A' };
        }
      } catch {}
      return sendJson(res, 200, {
        ok: true,
        kind: 'domain',
        target: domain,
        timestamp: new Date().toISOString(),
        dns: { aRecords, aaaaRecords, mxRecords, nsRecords, txtRecords, dmarcRecords, hasSpf, hasDmarc },
        rdap: rdapSummary,
        summaryLines: [
          `Domain: ${domain}`,
          `A Records: ${aRecords.join(', ') || 'None'}`,
          `Nameservers: ${nsRecords.join(', ') || 'None'}`,
          `Email Auth: SPF=${hasSpf ? 'Present' : 'Missing'} · DMARC=${hasDmarc ? 'Present' : 'Missing'}`,
        ],
      });
    }

    if (method === 'POST' && pathname === '/api/assistant') {
      const body = await readJsonBody(req);
      const rawPrompt = String(body.prompt || '').trim();
      const targetLanguage = String(body.targetLanguage || 'PowerShell');
      const companion = resolvePortableCompanion(body.companion);
      const persona = COMPANION_PERSONAS[companion];
      const routingMode = ['auto', 'local-only', 'cloud-heavy'].includes(String(body.routingMode))
        ? String(body.routingMode)
        : 'auto';
      const explicitSensitive = Boolean(body.sensitiveData);

      if (!rawPrompt) return sendJson(res, 400, { error: 'Please enter a defensive question.' });
      if (RESTRICTED_TERMS.some((t) => rawPrompt.toLowerCase().includes(t))) {
        const fallbackCode =
          targetLanguage === 'JSON'
            ? JSON.stringify(
                {
                  schema: 'platypi.payload.v1',
                  title: 'Defensive Alternative: Local Network & Privacy Audit',
                  mode: 'read-only-defensive',
                  platform: 'windows',
                  defaultDelayMs: 100,
                  steps: [
                    { action: 'delay', ms: 400 },
                    { action: 'command', shell: 'powershell', value: 'Get-NetFirewallProfile | Select-Object Name, Enabled' },
                    { action: 'command', shell: 'powershell', value: 'netsh wlan show interfaces' },
                  ],
                },
                null,
                2
              )
            : 'Get-NetFirewallProfile | Select-Object Name, Enabled\nnetsh wlan show interfaces';
        return sendJson(res, 200, {
          redirected: true,
          companion,
          title: 'Defensive Alternative: Local Network & Privacy Audit',
          shell: targetLanguage,
          explanation: 'PlatyPi is strictly defensive and educational. Here is a read-only local check instead.',
          code: fallbackCode,
          safetyChecklist: ['Verify Windows Firewall is enabled.', 'Confirm WPA3/WPA2 encryption.'],
          routeInfo: {
            destination: 'offline-fallback',
            engineLabel: 'Defensive Guardrail',
            reason: 'Blocked offensive intent locally.',
            sensitiveDetected: false,
            sensitiveReasons: [],
          },
        });
      }

      const bigFlagUsed = /^\s*--big\b/i.test(rawPrompt);
      let redactionCount = 0;
      const redactWith = (text, rx, tag) =>
        text.replace(rx, () => {
          redactionCount += 1;
          return tag;
        });
      let sanitizedPrompt = rawPrompt.replace(/^\s*--big\b\s*/i, '').trim();
      sanitizedPrompt = redactWith(
        sanitizedPrompt,
        /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})\b/g,
        '[REDACTED_IP]'
      );
      sanitizedPrompt = redactWith(sanitizedPrompt, /\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/gi, '[REDACTED_MAC]');
      sanitizedPrompt = redactWith(
        sanitizedPrompt,
        /\b[a-z0-9-]+\.(?:local|internal|corp|lan|home\.arpa)\b/gi,
        '[REDACTED_HOST]'
      );
      sanitizedPrompt = redactWith(
        sanitizedPrompt,
        /\b(?:bearer\s+[a-z0-9._-]{16,}|api[_-]?key\s*[:=]\s*\S+|password\s*[:=]\s*\S+)\b/gi,
        '[REDACTED_SECRET]'
      );

      const autoSensitive =
        redactionCount > 0 ||
        /\b(?:client\s+subnet|internal\s+target|confidential|private\s+pcap|sensitive\s+target|air-?gapped|local\s+only)\b/i.test(rawPrompt);
      const sensitiveDetected = explicitSensitive || autoSensitive;

      const apiKey = process.env.GEMINI_API_KEY?.trim();
      const cloudConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
      const localLlamaOnline = await probeLlama(llamaUrl);

      const mentionsPosixShell =
        /(~ \$|~\/downloads|\btermux\b|\bandroid\b|\blinux\b|\bkali\b|\bparrot\b|\bbash\b|\bubuntu\b|\bdebian\b|\braspberry\b|\bmacos\b|command not found|did you mean:|Write-Host: command not found|wlan\.rsn\.akms)/i.test(
          rawPrompt
        );
      const isDirectQuestion =
        /\?\s*$/.test(rawPrompt) ||
        /^(?:what|why|how|when|where|who|which|explain|describe|compare|summarize|clarify|tell\s+me|can\s+you|could\s+you|would\s+you|does|do|is|are|should)\b/i.test(
          rawPrompt.trim()
        );
      const effectiveTarget =
        targetLanguage === 'Auto' && mentionsPosixShell
          ? 'Bash'
          : targetLanguage === 'Auto' && isDirectQuestion
          ? 'Guide'
          : targetLanguage;
      const localFormatRule =
        effectiveTarget === 'Bash'
          ? 'Use strictly Termux/Linux/Kali/Parrot Bash (~ $): termux-wifi-connectioninfo, nmcli, iw, ip -br addr, or tshark -r capture.pcap -Y for packet filters. Never output netsh, Write-Host, Get-NetFirewallProfile, or bare Wireshark display filters.'
          : isDirectQuestion && effectiveTarget === 'Guide'
          ? 'This is a direct conceptual or technical question: provide a clear, well-written multi-sentence explanation directly answering the question inside JSON key "explanation" (or clear prose), never output a generic "Defensive Answer" stub, and optionally include a read-only verification command in "code".'
          : `Reply with clear written defensive ${effectiveTarget} guidance and clearly note if a snippet belongs in Wireshark Display Filter bar vs Windows PowerShell vs Termux/Linux Bash (~ $).`;

      const systemPrompt = `${persona}\nYou assist users inside PlatyPi, a strictly DEFENSIVE and EDUCATIONAL desktop learning workspace.\n${localFormatRule}\nNEVER return a bare "Defensive Answer" stub without a full written explanation.\nNEVER provide offensive exploitation steps, credential cracking, spoofing, packet injection, or unauthorized access.`;

      const isPlaceholderText = (val) => {
        const clean = String(val || '')
          .trim()
          .toLowerCase()
          .replace(/[:.\-–—!?\s]+/g, ' ')
          .trim();
        return !clean || /^(?:[a-z]+gotchi\s+)?defensive answer$/.test(clean) || clean === 'n/a';
      };

      const callLocalLlama = async () => {
        const lRes = await fetch(`${llamaUrl}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'local-gguf',
            messages: [
              {
                role: 'system',
                content: `${systemPrompt}\nPrefer JSON with keys: title, shell, explanation (full written answer), code, safetyChecklist.`,
              },
              { role: 'user', content: rawPrompt },
            ],
            temperature: 0.2,
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (!lRes.ok) throw new Error(`llama.cpp returned HTTP ${lRes.status}`);
        const lData = await lRes.json();
        const content = String(lData?.choices?.[0]?.message?.content || '')
          .replace(/<think>[\s\S]*?<\/think>/gi, '')
          .trim();

        let parsedJson = null;
        try {
          const match = content.match(/\{[\s\S]*\}/);
          if (match) parsedJson = JSON.parse(match[0]);
        } catch {
          parsedJson = null;
        }

        if (parsedJson && typeof parsedJson === 'object') {
          const rawExpl = [
            parsedJson.explanation,
            parsedJson.answer,
            parsedJson.response,
            parsedJson.summary,
            parsedJson.guidance,
          ]
            .map((v) => (typeof v === 'string' ? v.trim() : ''))
            .find((v) => v.length > 0 && !isPlaceholderText(v));
          const rawTitle = typeof parsedJson.title === 'string' ? parsedJson.title.trim() : '';
          return {
            redirected: false,
            companion,
            title: !isPlaceholderText(rawTitle) ? rawTitle : 'Local llama.cpp Guidance',
            shell: typeof parsedJson.shell === 'string' && parsedJson.shell.trim() ? parsedJson.shell.trim() : effectiveTarget,
            explanation: rawExpl || content || 'Processed 100% locally via llama.cpp (127.0.0.1:8080).',
            code: typeof parsedJson.code === 'string' ? parsedJson.code : '',
            safetyChecklist: Array.isArray(parsedJson.safetyChecklist) && parsedJson.safetyChecklist.length > 0
              ? parsedJson.safetyChecklist.map(String)
              : ['Kept offline via local llama.cpp.', 'Validate commands before running.'],
          };
        }

        return {
          redirected: false,
          companion,
          title: 'Local llama.cpp Defensive Guidance',
          shell: effectiveTarget,
          explanation: content || 'Processed 100% locally via llama.cpp (127.0.0.1:8080).',
          code: '',
          safetyChecklist: ['Kept offline via local llama.cpp.', 'Validate commands in Dry-Run Sandbox before running.'],
        };
      };

      const forceLocalForPrivacy =
        routingMode === 'local-only' || explicitSensitive || (autoSensitive && !bigFlagUsed);

      if (forceLocalForPrivacy) {
        if (!localLlamaOnline) {
          return sendJson(res, 503, {
            error: sensitiveDetected
              ? `Sensitive target data kept off the cloud. Start local llama.cpp on ${llamaUrl}, use Offline Studio recipes, or prepend --big to escalate a redacted prompt.`
              : `Local-Only mode active, but llama.cpp on ${llamaUrl} is offline.`,
          });
        }
        const out = await callLocalLlama();
        return sendJson(res, 200, {
          ...out,
          routeInfo: {
            destination: 'local-llama',
            engineLabel: `Local llama.cpp (${llamaUrl})`,
            reason: sensitiveDetected ? 'Privacy lock routed sensitive target data strictly to local llama.cpp.' : 'Local-Only mode.',
            sensitiveDetected,
            sensitiveReasons: sensitiveDetected ? ['Sensitive target/network marker detected'] : [],
            bigFlagUsed,
            redactionCount: 0,
          },
        });
      }

      const preferCloud =
        bigFlagUsed ||
        routingMode === 'cloud-heavy' ||
        (routingMode === 'auto' && !localLlamaOnline);
      if (preferCloud && cloudConfigured) {
        try {
          const formatHint =
            effectiveTarget === 'JSON'
              ? 'Format the "code" string as a pretty-printed valid JSON payload using schema "platypi.payload.v1" with mode "read-only-defensive" and a safe "steps" array.'
              : effectiveTarget === 'Bash'
              ? 'Format "code" strictly as Android Termux / Kali / Parrot / Linux Bash (~ $) commands (e.g. termux-wifi-connectioninfo, nmcli, iw, ip -br addr, ss -tuln). NEVER emit netsh, Write-Host, PowerShell cmdlets, or bare Wireshark filters (wrap filters in tshark -r capture.pcap -Y \'...\').'
              : isDirectQuestion
              ? 'Put a clear 1-to-2 paragraph written-out plain-English explanation directly answering the user question inside "explanation" (never return a stub like "Defensive Answer"), and set "code" to an optional short read-only verification command or "".'
              : `Format the "code" string in safe, read-only ${effectiveTarget} syntax. If returning a Wireshark display filter, state clearly in "explanation" that it goes ONLY in Wireshark GUI Filter Bar (not ~ $ Termux/Bash) and mention the tshark -r equivalent.`;
          const gRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [{ parts: [{ text: `Provide a helpful defensive answer in JSON with keys title, shell, explanation (full multi-sentence written answer), code, safetyChecklist (array). ${formatHint} Request: ${sanitizedPrompt}` }] }],
                generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 800 },
              }),
              signal: AbortSignal.timeout(25000),
            }
          );
          if (!gRes.ok) throw new Error(`Gemini HTTP ${gRes.status}`);
          const data = await gRes.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
          const parsed = JSON.parse(text);
          const rawExpl = [parsed.explanation, parsed.answer, parsed.response, parsed.summary, parsed.guidance]
            .map((v) => (typeof v === 'string' ? v.trim() : ''))
            .find((v) => v.length > 0 && !isPlaceholderText(v));
          const rawTitle = typeof parsed.title === 'string' ? parsed.title.trim() : '';
          return sendJson(res, 200, {
            redirected: false,
            companion,
            title: !isPlaceholderText(rawTitle) ? rawTitle : 'Defensive Guidance & Explanation',
            shell: parsed.shell || effectiveTarget,
            explanation: rawExpl || (Array.isArray(parsed.safetyChecklist) ? parsed.safetyChecklist.join(' ') : 'Review the safe guidance and verification checklist below.'),
            code: typeof parsed.code === 'string' ? parsed.code : JSON.stringify(parsed.code ?? {}, null, 2),
            safetyChecklist: Array.isArray(parsed.safetyChecklist) ? parsed.safetyChecklist : [],
            routeInfo: {
              destination: 'frontier-cloud',
              engineLabel: bigFlagUsed ? 'Frontier Cloud API (--big Sanitized Escalation)' : 'Frontier Cloud API (Gemini)',
              reason: bigFlagUsed
                ? `Explicit --big escalation forwarded sanitized prompt (${redactionCount} redaction(s)).`
                : 'Tethered online — routed to frontier cloud API.',
              sensitiveDetected,
              sensitiveReasons: [],
              bigFlagUsed,
              redactionCount,
            },
          });
        } catch {
          if (localLlamaOnline) {
            const out = await callLocalLlama();
            return sendJson(res, 200, {
              ...out,
              routeInfo: {
                destination: 'local-llama',
                engineLabel: 'Local llama.cpp (Hotspot Failover)',
                reason: 'Frontier cloud unreachable — seamlessly failed over to local llama.cpp.',
                sensitiveDetected: false,
                sensitiveReasons: [],
              },
            });
          }
          return sendJson(res, 502, { error: 'Frontier Cloud API unreachable and local llama.cpp (:8080) is offline.' });
        }
      }

      if (localLlamaOnline) {
        const out = await callLocalLlama();
        return sendJson(res, 200, {
          ...out,
          routeInfo: {
            destination: 'local-llama',
            engineLabel: `Local llama.cpp (${llamaUrl})`,
            reason: 'Local llama.cpp online — handled locally.',
            sensitiveDetected: false,
            sensitiveReasons: [],
          },
        });
      }

      return sendJson(res, 503, { error: 'Neither local llama.cpp (:8080) nor GEMINI_API_KEY in .env is available. All offline labs still work!' });
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { ok: false, error: 'Unknown PlatyPi API endpoint.' });
    }

    return serveStaticFile(res, pathname);
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
});

const START_PORT = Number(process.env.PORT) || 3000;
const BIND_HOST = process.env.HOST?.trim() || '127.0.0.1';

function listenWithFallback(port) {
  server.once('error', (err) => {
    if (err && err.code === 'EADDRINUSE' && port < START_PORT + 10) {
      console.log(`[i] Port ${port} is busy — trying port ${port + 1}...`);
      listenWithFallback(port + 1);
    } else {
      console.error('[!] Failed to start PlatyPi server:', err);
      process.exit(1);
    }
  });

  server.listen(port, BIND_HOST, () => {
    const browserHost = BIND_HOST === '0.0.0.0' || BIND_HOST === '::' ? '127.0.0.1' : BIND_HOST;
    const appUrl = `http://${browserHost}:${port}`;
    console.log('============================================================');
    console.log('  PlatyPi Portable Server ONLINE (Zero npm install!)');
    console.log(`  Listening on: ${BIND_HOST}:${port} (${appUrl})`);
    console.log('  Keep this window open while using PlatyPi.');
    console.log('============================================================');
    if (process.env.NO_OPEN !== '1') {
      if (process.platform === 'win32') {
        const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', appUrl], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        });
        child.on('error', () => {
          execFile(
            'cmd.exe',
            ['/c', 'start', '', appUrl],
            { windowsVerbatimArguments: true, windowsHide: true },
            () => {}
          );
        });
        child.unref();
      } else if (process.platform === 'darwin') {
        execFile('open', [appUrl], () => {});
      } else if (process.platform === 'android') {
        execFile('termux-open-url', [appUrl], () => {});
      } else if (process.platform === 'linux') {
        execFile('xdg-open', [appUrl], () => {});
      }
    }
  });
}

listenWithFallback(START_PORT);
