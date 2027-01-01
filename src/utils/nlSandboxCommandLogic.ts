/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure validation, defensive guardrail checks, and offline sandbox fallback
 * builder for the Natural Language -> Jailed Kali Sandbox Script runner.
 */

import type { CodeLanguageId } from './kaliTerminalEngine.ts';
import { validateSandboxCode } from './kaliTerminalEngine.ts';
import { containsRestrictedOffensiveIntent } from './workbenchLogic.ts';

export const MAX_NL_SCRIPT_PROMPT_LEN = 600;

export interface NlScriptValidationResult {
  allowed: boolean;
  reason?: string;
  language: CodeLanguageId;
  cleanedPrompt: string;
}

export interface NlGeneratedScriptPayload {
  title: string;
  language: CodeLanguageId;
  filename: string;
  summary: string;
  code: string;
  safetyChecklist: string[];
  engineLabel: string;
}

const EXTRA_OFFENSIVE_EXEC_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /\b(pentest|penetration\s+test|attack\s+target|reverse\s+shell|bind\s+shell|privilege\s+escalation|privesc|buffer\s+overflow|sql\s*injection|sqli|xss\s+payload|metasploit|msfvenom|aircrack|aireplay|wifite|mdk3|mdk4|reaver|bully|hydra|medusa|responder)\b/i,
    label: 'offensive pentesting or exploitation automation',
  },
  {
    pattern: /\b(port\s+scan\s+(external|internet|public)|SYN\s+flood|UDP\s+flood|ARP\s+poison|DHCP\s+starvation|Evil\s*Twin|captive\s+portal\s+phish|crack\s+(handshake|wpa|pmkid|hash|password))\b/i,
    label: 'active network attack or credential cracking',
  },
];

export function normalizeSandboxLanguage(raw: unknown): CodeLanguageId {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'bash' || s === 'sh' || s === 'shell') return 'bash';
  if (s === 'javascript' || s === 'js' || s === 'node') return 'javascript';
  return 'python';
}

export function inferLanguageFromNaturalPrompt(
  prompt: string,
  preferred?: unknown
): CodeLanguageId {
  if (typeof preferred === 'string' && ['bash', 'python', 'javascript'].includes(preferred.toLowerCase())) {
    return normalizeSandboxLanguage(preferred);
  }
  const lower = prompt.toLowerCase();
  if (/\b(bash|shell|sh|grep|awk|sha256sum|ls|wc)\b/.test(lower)) return 'bash';
  if (/\b(javascript|node|nodejs|jwt|json\.parse)\b/.test(lower)) return 'javascript';
  return 'python';
}

export function validateNaturalLanguageDefensiveGoal(
  rawPrompt: string,
  rawLanguage?: unknown
): NlScriptValidationResult {
  const cleanedPrompt = String(rawPrompt ?? '').trim();
  const language = inferLanguageFromNaturalPrompt(cleanedPrompt, rawLanguage);

  if (!cleanedPrompt) {
    return {
      allowed: false,
      language,
      cleanedPrompt,
      reason: 'Enter a plain-English defensive diagnostic, audit, or capture-analysis goal first.',
    };
  }

  if (cleanedPrompt.length > MAX_NL_SCRIPT_PROMPT_LEN) {
    return {
      allowed: false,
      language,
      cleanedPrompt,
      reason: `Instruction exceeds ${MAX_NL_SCRIPT_PROMPT_LEN} characters.`,
    };
  }

  if (containsRestrictedOffensiveIntent(cleanedPrompt)) {
    return {
      allowed: false,
      language,
      cleanedPrompt,
      reason:
        'Blocked by PlatyPi defensive policy: offensive pentesting, exploitation, deauthentication, spoofing, and password cracking (Hashcat / John the Ripper) scripts cannot be generated or executed.',
    };
  }

  for (const rule of EXTRA_OFFENSIVE_EXEC_PATTERNS) {
    if (rule.pattern.test(cleanedPrompt)) {
      return {
        allowed: false,
        language,
        cleanedPrompt,
        reason: `Blocked by PlatyPi defensive policy: ${rule.label} cannot be generated or executed. Request read-only telemetry analysis, capture inspection, or host hardening audits instead.`,
      };
    }
  }

  return {
    allowed: true,
    language,
    cleanedPrompt,
  };
}

export function buildSafeSlugFilename(goal: string, language: CodeLanguageId): string {
  const ext = language === 'python' ? '.py' : language === 'javascript' ? '.js' : '.sh';
  const slug = goal
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return `scripts/nl_${slug || 'diagnostic'}${ext}`;
}

export function buildOfflineDefensiveSandboxScript(
  prompt: string,
  language: CodeLanguageId
): NlGeneratedScriptPayload {
  const lower = prompt.toLowerCase();
  const filename = buildSafeSlugFilename(prompt, language);
  const mentionsCaptures = /\b(capture|beacon|pcap|wifi|wi-fi|rssi|ssid|handshake|security)\b/.test(lower);
  const mentionsWordlist = /\b(wordlist|password|entropy|strength|sha256|hash)\b/.test(lower);

  if (language === 'bash') {
    const code = mentionsCaptures
      ? `#!/usr/bin/env bash
echo "=== PlatyPi Defensive Sandbox Capture Inventory ==="
ls -lh "$HOME/captures" 2>/dev/null || echo "No files in ~/captures"
if [ -f "$HOME/captures/sample_beacons.json" ]; then
  echo "--- Security Posture Summary ---"
  grep -E '"ssid"|"security"|"rssi"' "$HOME/captures/sample_beacons.json" || true
fi
`
      : `#!/usr/bin/env bash
echo "=== PlatyPi Jailed Home Workspace Check ==="
echo "Home: $HOME | User: $USER"
ls -la "$HOME/scripts" "$HOME/captures" "$HOME/notes"
echo "--- SHA-256 Telemetry Checksums ---"
sha256sum "$HOME/captures/"* 2>/dev/null || true
`;
    return {
      title: mentionsCaptures ? 'Defensive Capture Inventory (Bash)' : 'Workspace Hygiene Audit (Bash)',
      language: 'bash',
      filename,
      summary: 'Read-only Bash inspection confined inside your jailed PlatyPi sandbox (~).',
      code,
      safetyChecklist: [
        'Confined to ~/scripts and ~/captures inside the jailed sandbox.',
        'Read-only inspection only — zero packet injection or network exploitation.',
      ],
      engineLabel: 'Offline Defensive Sandbox Builder',
    };
  }

  if (language === 'javascript') {
    const code = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');

const capturesDir = path.join(process.env.HOME, 'captures');
const entries = fs.existsSync(capturesDir) ? fs.readdirSync(capturesDir) : [];
console.log('Sandbox ~/captures entries:', JSON.stringify(entries));

const beaconPath = path.join(capturesDir, 'sample_beacons.json');
if (fs.existsSync(beaconPath)) {
  const frames = JSON.parse(fs.readFileSync(beaconPath, 'utf8'));
  const weak = frames.filter((f) => ['Open', 'WEP', 'WPA-TKIP'].includes(f.security));
  console.log('Total beacons analyzed:', frames.length, '| Weak encryption alerts:', weak.length);
  for (const item of weak) {
    console.log('  [AUDIT]', item.ssid, item.security, item.rssi + ' dBm');
  }
}
`;
    return {
      title: 'Defensive Telemetry Audit (Node.js)',
      language: 'javascript',
      filename,
      summary: 'Audits local sandbox ~/captures telemetry files using pure Node.js standard modules.',
      code,
      safetyChecklist: [
        'Uses built-in fs/path scoped strictly to process.env.HOME.',
        'Performs passive defensive inspection without network sockets.',
      ],
      engineLabel: 'Offline Defensive Sandbox Builder',
    };
  }

  const code = mentionsWordlist
    ? `#!/usr/bin/env python3
import hashlib
import os

wl_path = os.path.join(os.environ["HOME"], "wordlists", "top_lab_words.txt")
print("Auditing passphrase length hygiene in", wl_path)
with open(wl_path, "r", encoding="utf-8") as fh:
    words = [line.strip() for line in fh if line.strip()]
for w in words[:10]:
    tag = "PASS" if len(w) >= 12 else "WEAK (<12 chars)"
    digest = hashlib.sha256(w.encode()).hexdigest()[:12]
    print(f"  [{tag:15}] len={len(w):2} sha256={digest}...")
`
    : `#!/usr/bin/env python3
import json
import os

cap_dir = os.path.join(os.environ["HOME"], "captures")
print("Scanning jailed directory:", cap_dir)
for name in sorted(os.listdir(cap_dir)):
    full = os.path.join(cap_dir, name)
    print(f"  - {name} ({os.path.getsize(full)} bytes)")

beacon_file = os.path.join(cap_dir, "sample_beacons.json")
if os.path.isfile(beacon_file):
    with open(beacon_file, "r", encoding="utf-8") as fh:
        beacons = json.load(fh)
    print("\\nWireless encryption posture audit:")
    for b in sorted(beacons, key=lambda x: x.get("rssi", -100), reverse=True):
        sec = b.get("security", "Unknown")
        flag = "ALERT" if sec in ("Open", "WEP", "WPA-TKIP") else "OK"
        print(f"  [{flag:5}] {b.get('ssid', '?'):20} | {b.get('band', '?'):6} | {b.get('rssi', 0):4} dBm | {sec}")
`;

  return {
    title: mentionsWordlist ? 'Password Policy Length Audit (Python 3)' : 'Capture Security Posture Audit (Python 3)',
    language: 'python',
    filename,
    summary: 'Pure-Python 3 read-only diagnostic analyzing sandboxed files in ~/captures or ~/wordlists.',
    code,
    safetyChecklist: [
      'Validated against BLOCKED_SANDBOX_PATTERNS and offensive intent filters.',
      'Confined inside the unprivileged PlatyPi sandbox workspace ($HOME).',
    ],
    engineLabel: 'Offline Defensive Sandbox Builder',
  };
}

export function verifyGeneratedSandboxScriptSafety(
  code: string,
  language: CodeLanguageId
): { safe: boolean; error?: string } {
  if (containsRestrictedOffensiveIntent(code)) {
    return {
      safe: false,
      error: 'Generated output contained restricted offensive terminology and was discarded.',
    };
  }
  const sandboxCheck = validateSandboxCode(code, language);
  if (!sandboxCheck.valid) {
    return { safe: false, error: sandboxCheck.error };
  }
  return { safe: true };
}
