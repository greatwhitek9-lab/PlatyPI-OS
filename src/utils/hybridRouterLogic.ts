/**
 * Hybrid "Big AI" Routing Policy Engine for PlatyPi.
 *
 * Routes privacy-sensitive or offline queries to a local llama.cpp server
 * (http://127.0.0.1:8080) and routes heavy authorized defensive synthesis
 * to the frontier cloud API when online, with automatic offline failover.
 */

export type HybridRoutingMode = 'auto' | 'local-only' | 'cloud-heavy';

export type HybridRouteDestination =
  | 'local-llama'
  | 'frontier-cloud'
  | 'offline-fallback';

export interface SensitiveDataScanResult {
  isSensitive: boolean;
  reasons: string[];
}

export interface HeavySynthesisScanResult {
  isHeavy: boolean;
  reasons: string[];
}

export interface HybridRouteDecisionInput {
  prompt: string;
  routingMode: HybridRoutingMode;
  explicitSensitive?: boolean;
  localLlamaOnline: boolean;
  cloudConfigured: boolean;
  isOnline?: boolean;
}

export interface HybridRouteDecision {
  destination: HybridRouteDestination;
  engineLabel: string;
  reason: string;
  sensitiveDetected: boolean;
  sensitiveReasons: string[];
  heavyDetected: boolean;
  blockedCloudForPrivacy: boolean;
  bigFlagUsed: boolean;
  sanitizedPrompt: string;
  redactionCount: number;
}

export interface SanitizeResult {
  sanitized: string;
  redactionCount: number;
  redactedTypes: string[];
}

export interface HardwareProfileSpec {
  id: 'pi5-8gb' | 'windows-gpu';
  label: string;
  launcherFilename: string;
  recommendedModels: string;
  ramBudget: string;
  contextWindow: number;
  keyFlags: string;
  notes: string;
}

export interface PortableWinBinaryItem {
  binary: string;
  category: string;
  purpose: string;
  source: string;
}

export const HARDWARE_PROFILES: HardwareProfileSpec[] = [
  {
    id: 'pi5-8gb',
    label: '8GB Raspberry Pi 5 / Kali / Parrot (ARM64 & Thin Laptop)',
    launcherFilename: 'launch_pi5.sh',
    recommendedModels: 'Gemma 4 (E4B) · Q4_K_M (~5.0 GB, ~4.5B active PLE)',
    ramBudget: '~6 GB free after desktop OS (~500 MB KV cache cap)',
    contextWindow: 4096,
    keyFlags: '-t 4 -c 4096 --host 127.0.0.1 --port 8080 (no --mlock)',
    notes: 'Uses all 4 Cortex-A76 cores with --mlock omitted so Linux manages RAM smoothly alongside tshark/Wireshark and Nmap.',
  },
  {
    id: 'windows-gpu',
    label: 'Windows / Linux PC (Vulkan GPU)',
    launcherFilename: 'launch_win.bat',
    recommendedModels: 'Qwen 3.5 (27B) · Q4_K_M (~16.5 GB) or Qwen 3 (14B · ~9.0 GB)',
    ramBudget: 'Full GPU VRAM offload via Vulkan (24GB+ VRAM for 27B; 12–16GB VRAM for 14B)',
    contextWindow: 16384,
    keyFlags: '-ngl 99 -c 16384 --host 127.0.0.1 --port 8080',
    notes: 'Uses the Windows Vulkan build of llama.cpp to offload all layers automatically across NVIDIA, AMD, or Intel GPUs for massive log, PCAP, and OSINT synthesis.',
  },
];

export const PORTABLE_WIN_X64_TOOLS: PortableWinBinaryItem[] = [
  {
    binary: 'llama-server.exe',
    category: 'Local LLM (Vulkan)',
    purpose: 'Serves local Gemma 4 E4B and Qwen 3.5 27B / Qwen 3 14B GGUF models on 127.0.0.1:8080 with -ngl 99 GPU offload.',
    source: 'github.com/ggml-org/llama.cpp (win-vulkan-x64 release)',
  },
  {
    binary: 'nmap.exe',
    category: 'Authorized Inventory',
    purpose: 'Generates structured XML host/port inventories for authorized lab auditing and local LLM parsing.',
    source: 'nmap.org (Windows portable zip)',
  },
  {
    binary: 'Wireshark.exe / tshark.exe / dumpcap.exe',
    category: 'Packet Analysis (Wireshark)',
    purpose: 'Full GUI protocol analyzer and CLI packet capture/dissection for live interfaces and .pcap/.pcapng files.',
    source: 'wireshark.org (install_wireshark_npcap_win.bat or Wireshark Portable)',
  },
  {
    binary: 'Npcap Driver (wpcap.dll)',
    category: 'Packet Capture Driver',
    purpose: 'Signed Windows kernel packet-capture driver required by Wireshark & tshark for live Ethernet, Wi-Fi, and Loopback capture.',
    source: 'npcap.com (official signed installer launched by install_wireshark_npcap_win.bat)',
  },
  {
    binary: 'hackrf_sweep.exe / rtl_power.exe',
    category: 'Receive-Only SDR',
    purpose: 'Captures real RF spectrum CSV sweeps for PlatyPi Spectrum Waterfall with zero transmission.',
    source: 'Great Scott Gadgets / osmocom rtl-sdr Windows builds',
  },
  {
    binary: 'jq.exe',
    category: 'JSON Payloads',
    purpose: 'Validates, formats, and filters PlatyPi JSON payloads and Wardrive GeoJSON exports offline.',
    source: 'jqlang.org (standalone win64 exe)',
  },
];

const SENSITIVE_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})\b/,
    label: 'Private RFC1918 IP address detected',
  },
  {
    pattern: /\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/i,
    label: 'Hardware MAC / BSSID address detected',
  },
  {
    pattern: /\b[a-z0-9-]+\.(?:local|internal|corp|lan|home\.arpa)\b/i,
    label: 'Internal private hostname detected',
  },
  {
    pattern: /\b(?:client\s+subnet|internal\s+target|confidential|private\s+pcap|sensitive\s+target|air-?gapped|local\s+only)\b/i,
    label: 'Sensitive or air-gapped scope marker detected',
  },
  {
    pattern: /\b(?:bearer\s+[a-z0-9._-]{16,}|api[_-]?key\s*[:=]\s*\S+|password\s*[:=]\s*\S+)\b/i,
    label: 'Potential credential or token string detected',
  },
];

const HEAVY_SYNTHESIS_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /\b(?:multi-?step|architecture|threat\s*model|incident\s*response|full\s+audit|comprehensive|deep\s+analysis|correlate|synthesize|synthesis|playbook|parser|decoder)\b/i,
    label: 'Complex multi-step defensive synthesis requested',
  },
  {
    pattern: /\b(?:wireshark|pcap|gatt|ble\s+5|sdr|spectrum|json\s+payload|duckyscript|google\s+apps\s+script|powershell)\b/i,
    label: 'Structured script or protocol synthesis requested',
  },
];

export function detectSensitiveTargetData(prompt: string): SensitiveDataScanResult {
  const reasons: string[] = [];
  for (const rule of SENSITIVE_PATTERNS) {
    if (rule.pattern.test(prompt)) {
      reasons.push(rule.label);
    }
  }
  return {
    isSensitive: reasons.length > 0,
    reasons,
  };
}

export function detectHeavySynthesisNeed(prompt: string): HeavySynthesisScanResult {
  const reasons: string[] = [];
  const trimmed = prompt.trim();
  if (trimmed.length >= 220) {
    reasons.push('Long multi-constraint technical prompt (>220 chars)');
  }
  for (const rule of HEAVY_SYNTHESIS_PATTERNS) {
    if (rule.pattern.test(trimmed)) {
      reasons.push(rule.label);
    }
  }
  return {
    isHeavy: reasons.length > 0,
    reasons,
  };
}

/**
 * Strips the leading `--big` escalation flag (if present) and redacts private
 * network identifiers (RFC1918 IPs, MAC/BSSIDs, internal hostnames, tokens)
 * before a sanitized prompt is escalated to the frontier cloud API.
 */
export function sanitizePromptForCloud(prompt: string): SanitizeResult {
  let out = prompt.replace(/^\s*--big\b\s*/i, '').trim();
  let redactionCount = 0;
  const redactedTypes = new Set<string>();

  const replaceAllWithTag = (rx: RegExp, tag: string, typeLabel: string) => {
    out = out.replace(rx, () => {
      redactionCount += 1;
      redactedTypes.add(typeLabel);
      return tag;
    });
  };

  replaceAllWithTag(
    /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})\b/g,
    '[REDACTED_IP]',
    'Private IP'
  );
  replaceAllWithTag(/\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/gi, '[REDACTED_MAC]', 'MAC/BSSID');
  replaceAllWithTag(
    /\b[a-z0-9-]+\.(?:local|internal|corp|lan|home\.arpa)\b/gi,
    '[REDACTED_HOST]',
    'Internal Host'
  );
  replaceAllWithTag(
    /\b(?:bearer\s+[a-z0-9._-]{16,}|api[_-]?key\s*[:=]\s*\S+|password\s*[:=]\s*\S+)\b/gi,
    '[REDACTED_SECRET]',
    'Credential/Token'
  );

  return {
    sanitized: out,
    redactionCount,
    redactedTypes: Array.from(redactedTypes),
  };
}

/**
 * Strictly validates that a configured local LLM / router endpoint is loopback-only
 * (http://127.0.0.1:<port> or http://localhost:<port>) to prevent SSRF.
 */
export function validateLoopbackEndpoint(rawUrl: string | undefined, fallback: string): string {
  const candidate = (rawUrl ?? '').trim();
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:') return fallback;
    const host = parsed.hostname.toLowerCase();
    if (host !== '127.0.0.1' && host !== 'localhost') return fallback;
    if (parsed.port) {
      const portNum = Number(parsed.port);
      if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return fallback;
    }
    return `${parsed.protocol}//${host}${parsed.port ? `:${parsed.port}` : ''}`;
  } catch {
    return fallback;
  }
}

export function decideHybridRoute(input: HybridRouteDecisionInput): HybridRouteDecision {
  const bigFlagUsed = /^\s*--big\b/i.test(input.prompt);
  const sanitizeRes = sanitizePromptForCloud(input.prompt);
  const sensitiveScan = detectSensitiveTargetData(input.prompt);
  const heavyScan = detectHeavySynthesisNeed(sanitizeRes.sanitized);
  const sensitiveDetected = Boolean(input.explicitSensitive) || sensitiveScan.isSensitive;
  const sensitiveReasons = [
    ...(input.explicitSensitive ? ['Operator enabled Sensitive Target Data lock'] : []),
    ...sensitiveScan.reasons,
  ];
  const cloudAvailable = input.cloudConfigured && input.isOnline !== false;

  // Hard privacy rule: Local-Only mode OR explicit Sensitive Lock ALWAYS stays local.
  // Auto-detected sensitive markers ALSO stay local UNLESS the operator explicitly prepends `--big`
  // to escalate a sanitized (redacted) prompt to the frontier cloud API.
  const forceLocalForPrivacy =
    input.routingMode === 'local-only' ||
    Boolean(input.explicitSensitive) ||
    (sensitiveScan.isSensitive && !bigFlagUsed);

  if (forceLocalForPrivacy) {
    if (input.localLlamaOnline) {
      return {
        destination: 'local-llama',
        engineLabel: 'Local llama.cpp (127.0.0.1:8080)',
        reason: sensitiveDetected
          ? `Privacy lock active (${sensitiveReasons[0] ?? 'sensitive data'}) — routed strictly to local llama.cpp.`
          : 'Local-Only mode active — routed to local llama.cpp server.',
        sensitiveDetected,
        sensitiveReasons,
        heavyDetected: heavyScan.isHeavy,
        blockedCloudForPrivacy: sensitiveDetected,
        bigFlagUsed,
        sanitizedPrompt: sanitizeRes.sanitized,
        redactionCount: sanitizeRes.redactionCount,
      };
    }

    return {
      destination: 'offline-fallback',
      engineLabel: sensitiveDetected
        ? 'Local Privacy Lock (llama.cpp / Ollama Offline)'
        : 'Stock PlatyPiOS ($0 Built-In 7-Gotchi Playbooks)',
      reason: sensitiveDetected
        ? `Sensitive target data kept off the cloud (${sensitiveReasons[0] ?? 'sensitive data'}). Start local llama.cpp (:8080) or Ollama (:11434), use Built-In Playbooks, or prepend --big to escalate a redacted prompt.`
        : 'Stock Local ($0) active — answers instantly at $0 using built-in 7-Gotchi hardware/firmware/software playbooks, or automatically switches to llama.cpp (:8080) / Ollama (:11434) when running.',
      sensitiveDetected,
      sensitiveReasons,
      heavyDetected: heavyScan.isHeavy,
      blockedCloudForPrivacy: sensitiveDetected,
      bigFlagUsed,
      sanitizedPrompt: sanitizeRes.sanitized,
      redactionCount: sanitizeRes.redactionCount,
    };
  }

  // Explicit `--big` escalation OR Cloud Heavy mode (forwards ONLY the sanitized prompt!)
  if (bigFlagUsed || input.routingMode === 'cloud-heavy') {
    if (cloudAvailable) {
      const redactNote =
        sanitizeRes.redactionCount > 0
          ? ` (${sanitizeRes.redactionCount} private marker${sanitizeRes.redactionCount > 1 ? 's' : ''} auto-redacted before cloud call)`
          : '';
      return {
        destination: 'frontier-cloud',
        engineLabel: bigFlagUsed
          ? 'Frontier Cloud API (--big Sanitized Escalation)'
          : 'Frontier Cloud API (Gemini)',
        reason: bigFlagUsed
          ? `Explicit --big escalation active — forwarding sanitized prompt to frontier cloud API${redactNote}.`
          : `Cloud Heavy mode selected for deep defensive synthesis${redactNote}.`,
        sensitiveDetected,
        sensitiveReasons,
        heavyDetected: true,
        blockedCloudForPrivacy: false,
        bigFlagUsed,
        sanitizedPrompt: sanitizeRes.sanitized,
        redactionCount: sanitizeRes.redactionCount,
      };
    }
    if (input.localLlamaOnline) {
      return {
        destination: 'local-llama',
        engineLabel: 'Local llama.cpp (Hotspot Failover)',
        reason: 'Frontier cloud unavailable/offline — seamlessly failed over to local llama.cpp (127.0.0.1:8080).',
        sensitiveDetected,
        sensitiveReasons,
        heavyDetected: heavyScan.isHeavy,
        blockedCloudForPrivacy: false,
        bigFlagUsed,
        sanitizedPrompt: sanitizeRes.sanitized,
        redactionCount: sanitizeRes.redactionCount,
      };
    }
    return {
      destination: 'offline-fallback',
      engineLabel: 'Offline Studio Fallback',
      reason: 'Neither frontier cloud API nor local llama.cpp (127.0.0.1:8080) is reachable.',
      sensitiveDetected,
      sensitiveReasons,
      heavyDetected: heavyScan.isHeavy,
      blockedCloudForPrivacy: false,
      bigFlagUsed,
      sanitizedPrompt: sanitizeRes.sanitized,
      redactionCount: sanitizeRes.redactionCount,
    };
  }

  // Auto Hybrid (Zero-Cost Local-First): ALWAYS prefer free local llama.cpp / Ollama ($0)
  // whenever a local model is online! Only escalate to cloud on explicit `--big`, `cloud-heavy`,
  // or when no local model server is running.
  if (input.localLlamaOnline) {
    return {
      destination: 'local-llama',
      engineLabel: 'Local AI ($0 · llama.cpp :8080 / Ollama :11434)',
      reason: heavyScan.isHeavy
        ? 'Zero-Cost Local-First active — handling complex synthesis 100% locally at $0 (prepend --big to force cloud).'
        : 'Local AI is online — handling query 100% offline at $0 with zero cloud cost.',
      sensitiveDetected: false,
      sensitiveReasons: [],
      heavyDetected: heavyScan.isHeavy,
      blockedCloudForPrivacy: false,
      bigFlagUsed: false,
      sanitizedPrompt: sanitizeRes.sanitized,
      redactionCount: 0,
    };
  }

  if (cloudAvailable) {
    return {
      destination: 'frontier-cloud',
      engineLabel: 'Ultra-Low-Cost Cloud (Gemini 3.5 Flash-Lite)',
      reason:
        'Local llama.cpp (:8080) & Ollama (:11434) are stopped — routed to ultra-low-cost Gemini 3.5 Flash-Lite with minimal thinking & response caching.',
      sensitiveDetected: false,
      sensitiveReasons: [],
      heavyDetected: heavyScan.isHeavy,
      blockedCloudForPrivacy: false,
      bigFlagUsed: false,
      sanitizedPrompt: sanitizeRes.sanitized,
      redactionCount: 0,
    };
  }

  return {
    destination: 'offline-fallback',
    engineLabel: 'Zero-Cost Built-In Gotchi Playbook ($0 Offline)',
    reason:
      'Local llama.cpp/Ollama stopped and cloud unavailable — using built-in 7-Gotchi hardware/firmware/software playbooks at $0.',
    sensitiveDetected: false,
    sensitiveReasons: [],
    heavyDetected: heavyScan.isHeavy,
    blockedCloudForPrivacy: false,
    bigFlagUsed: false,
    sanitizedPrompt: sanitizeRes.sanitized,
    redactionCount: 0,
  };
}

export const LAUNCH_PI5_SH = `#!/usr/bin/env bash
# ==============================================================================
# PlatyPi — 8GB Raspberry Pi 5 / Linux Local LLM Launcher (launch_pi5.sh)
# ==============================================================================
# Optimal 8GB Pi 5 / Kali / Parrot edge memory budget:
#   Model : Gemma 4 (E4B) in Q4_K_M (~5.0 GB, ~4.5B active PLE)
#   Flags : -t 4 (4x Cortex-A76 cores) | -c 4096 (~500 MB KV cache cap)
#           --mlock omitted so Linux manages RAM smoothly alongside Nmap/Wireshark
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
MODELS_DIR="\${SCRIPT_DIR}/models"
BIN_DIR="\${SCRIPT_DIR}/bin/linux-arm64"

LLAMA_BIN=""
if [[ -x "\${BIN_DIR}/llama-server" ]]; then
  LLAMA_BIN="\${BIN_DIR}/llama-server"
elif command -v llama-server >/dev/null 2>&1; then
  LLAMA_BIN="$(command -v llama-server)"
else
  echo "[!] llama-server not found in \${BIN_DIR}/llama-server or PATH."
  echo "    Build llama.cpp on Pi 5 (cmake -B build && cmake --build build -j4) or drop llama-server into \${BIN_DIR}/."
  exit 1
fi

MODEL_FILE="\${1:-}"
if [[ -z "\${MODEL_FILE}" ]]; then
  MODEL_FILE="$(find "\${MODELS_DIR}" -maxdepth 1 -type f \\( -iname "*gemma*4*e4b*q4_k_m*.gguf" -o -iname "*e4b*q4_k_m*.gguf" -o -iname "*4b*q4_k_m*.gguf" -o -iname "*.gguf" \\) 2>/dev/null | head -n 1 || true)"
fi

if [[ -z "\${MODEL_FILE}" || ! -f "\${MODEL_FILE}" ]]; then
  echo "[!] No GGUF model found in \${MODELS_DIR}."
  echo "    Run ./install_models_pi5.sh or drop gemma-4-E4B-it-Q4_K_M.gguf into \${MODELS_DIR}/"
  echo "    Or pass a path: ./launch_pi5.sh /path/to/gemma-4-E4B-it-Q4_K_M.gguf"
  exit 1
fi

echo "============================================================"
echo "  PlatyPi Edge Local LLM Server (Gemma 4 E4B · 8GB Safe Profile)"
echo "  Model   : \${MODEL_FILE}"
echo "  Threads : 4 (Cortex-A76) | Context: 4096 | --mlock: OFF"
echo "  Address : http://127.0.0.1:8080"
echo "============================================================"

exec "\${LLAMA_BIN}" \\
  -m "\${MODEL_FILE}" \\
  --host 127.0.0.1 \\
  --port 8080 \\
  -t 4 \\
  -c 4096 \\
  -b 256
`;

export const LAUNCH_WIN_BAT = `@echo off
setlocal EnableExtensions EnableDelayedExpansion
title PlatyPi Windows GPU Local LLM Server (Vulkan)
cd /d "%~dp0"

REM ============================================================================
REM PlatyPi — Windows Vulkan GPU Launcher (launch_win.bat)
REM   Model : Qwen 3.5 (27B) Q4_K_M (~16.5 GB) or Qwen 3 (14B) Q4_K_M (~9.0 GB)
REM   Flags : -ngl 99 (full Vulkan GPU offload: NVIDIA / AMD / Intel)
REM           -c 16384 (large log, OSINT & capture ingestion context)
REM ============================================================================

set "SYS_DIR=%~dp0"
set "BIN_DIR=%SYS_DIR%bin\\win-x64"
set "MODELS_DIR=%SYS_DIR%models"

set "LLAMA_BIN="
if exist "%BIN_DIR%\\llama-server.exe" set "LLAMA_BIN=%BIN_DIR%\\llama-server.exe"
if not defined LLAMA_BIN (
  for /f "delims=" %%I in ('where llama-server.exe 2^>nul') do (
    if not defined LLAMA_BIN set "LLAMA_BIN=%%I"
  )
)

if not defined LLAMA_BIN (
  echo [!] llama-server.exe ^(Windows Vulkan build^) not found.
  echo     Download llama.cpp win-vulkan-x64 release and place llama-server.exe in:
  echo       %BIN_DIR%\\llama-server.exe
  echo.
  pause
  exit /b 1
)

set "MODEL_FILE=%~1"
if not defined MODEL_FILE (
  for %%F in ("%MODELS_DIR%\\*27b*q4_k_m*.gguf" "%MODELS_DIR%\\*24b*q4_k_m*.gguf" "%MODELS_DIR%\\*14b*q4_k_m*.gguf" "%MODELS_DIR%\\*.gguf") do (
    if not defined MODEL_FILE if exist "%%~fF" set "MODEL_FILE=%%~fF"
  )
)

if not defined MODEL_FILE (
  echo [!] No .gguf model found in %MODELS_DIR%.
  echo     Run install_models_win.bat or drop Qwen3.5-27B-Q4_K_M.gguf / Qwen3-14B-Q4_K_M.gguf into:
  echo       %MODELS_DIR%\\
  echo.
  pause
  exit /b 1
)

echo ============================================================
echo   PlatyPi Windows Vulkan GPU Local LLM Server
echo   Model   : %MODEL_FILE%
echo   GPU     : -ngl 99 ^(Full Vulkan Offload: NVIDIA/AMD/Intel^)
echo   Context : -c 16384 ^(Large Log, OSINT ^& Capture Ingestion^)
echo   Address : http://127.0.0.1:8080
echo ============================================================
echo.

"%LLAMA_BIN%" -m "%MODEL_FILE%" --host 127.0.0.1 --port 8080 -ngl 99 -c 16384
pause
`;

export const WIN_X64_PORTABLE_BINS_TXT = `PLATYPI PORTABLE /bin/win-x64 DEFENSIVE TOOLKIT DIRECTORY
=============================================================

Drop standalone Windows x64 binaries into this folder (E:\\platypi_system\\bin\\win-x64\\)
so PlatyPi and platypi_router.py automatically detect and use them without
needing system-wide installs:

1. llama-server.exe  (Windows Vulkan x64 build of llama.cpp)
   - Used by launch_win.bat with -ngl 99 -c 16384 on NVIDIA, AMD, or Intel GPUs.
   - Official releases: https://github.com/ggml-org/llama.cpp/releases

2. Wireshark.exe / tshark.exe / dumpcap.exe  (Wireshark Packet Analyzer)
   - Full GUI protocol analyzer + CLI capture/dissection for .pcap / .pcapng files.
   - Run install_wireshark_npcap_win.bat (Windows) or install_wireshark_pi5.sh (Pi 5).
   - Official downloads: https://www.wireshark.org/download.html

3. Npcap Kernel Driver  (Windows Live Packet Capture Driver)
   - Required on Windows for live Ethernet, Wi-Fi, and Loopback capture in Wireshark & tshark.
   - Official signed installer: https://npcap.com/#download (WinPcap API-compatible + Loopback).

4. nmap.exe  (Authorized Network Inventory & XML Audits)
   - Export XML with "nmap -sV -oX scan.xml <authorized-host>" and parse locally
     with platypi_router.py --cli on 127.0.0.1:8080.
   - Official downloads: https://nmap.org/download.html

5. hackrf_sweep.exe / rtl_power.exe  (Receive-Only SDR Spectrum Tools)
   - Feeds live RF dBm sweeps straight into PlatyPi's Spectrum Waterfall.

6. jq.exe  (Offline JSON Payload Validator & Formatter)
   - Formats and filters PlatyPi JSON payloads and Wardrive GeoJSON exports.
   - Official downloads: https://jqlang.org/download/

Tip: On Windows, you can also run Linux defensive utilities inside WSL2 while keeping
PlatyPi.exe and platypi_router.py cleanly portable on your USB flash drive.
`;

export const LITELLM_CONFIG_YAML = `# PlatyPi Hybrid "Big AI" Router — Optional LiteLLM Proxy Config
# Place in E:\\platypi_system\\litellm_config.yaml if you prefer running:
#   litellm --config litellm_config.yaml --host 127.0.0.1 --port 4000
#
# Or run the zero-dependency Python router already included on your USB stick:
#   python E:\\platypi_system\\platypi_router.py
#   python E:\\platypi_system\\platypi_router.py --cli   (interactive terminal copilot)

model_list:
  - model_name: gotchi-local
    litellm_params:
      model: openai/local-gguf
      api_base: http://127.0.0.1:8080/v1
      api_key: local-llama-cpp

  - model_name: gotchi-cloud
    litellm_params:
      model: gemini/gemini-2.5-flash
      api_key: os.environ/GEMINI_API_KEY

router_settings:
  routing_strategy: simple-shuffle
  fallbacks:
    - gotchi-cloud: ["gotchi-local"]
  num_retries: 1
  timeout: 20

general_settings:
  host: 127.0.0.1
  port: 4000
`;

export type StandbyModelSlotId = 'edge-4b' | 'gpu-14b';
export type GpuModelTierId = '27b' | '14b';
export type LocalTestModelProfileId = 'gemma4-e4b' | 'qwen35-27b' | 'qwen3-14b';

export type StandbySlotStatus = 'active' | 'laying-in-wait' | 'not-installed';

export interface StandbyModelSlotSpec {
  id: StandbyModelSlotId;
  shortLabel: string;
  modelName: string;
  altModelName: string;
  filename: string;
  diskGb: string;
  ramWhenDormantMb: number;
  ramWhenActive: string;
  targetHost: string;
  launchFlags: string;
  hfDownloadUrl: string;
  hfRepoUrl: string;
  purpose: string;
}

export interface LocalModelTestProfile {
  id: LocalTestModelProfileId;
  slotId: StandbyModelSlotId;
  label: string;
  badge: string;
  filename: string;
  diskGb: string;
  ramRequirement: string;
  targetHosts: string;
  hfDownloadUrl: string;
  hfRepoUrl: string;
  winLaunchCmd: string;
  linuxLaunchCmd: string;
}

export interface LocalModelTestPromptPreset {
  id: string;
  label: string;
  companion: GotchiActorId;
  prompt: string;
}

export interface StandbySlotRuntimeState {
  id: StandbyModelSlotId;
  status: StandbySlotStatus;
  installedFilename: string | null;
  sizeGb: number | null;
  ramUsageMb: number;
  recommendedForHost: boolean;
}

export const GEMMA4_E4B_URL =
  'https://huggingface.co/unsloth/gemma-4-E4B-it-GGUF/resolve/main/gemma-4-E4B-it-Q4_K_M.gguf';
export const GEMMA4_E4B_REPO_URL = 'https://huggingface.co/unsloth/gemma-4-E4B-it-GGUF';
export const GEMMA4_E4B_FILE = 'gemma-4-E4B-it-Q4_K_M.gguf';

export const QWEN35_27B_URL =
  'https://huggingface.co/unsloth/Qwen3.5-27B-GGUF/resolve/main/Qwen3.5-27B-Q4_K_M.gguf';
export const QWEN35_27B_REPO_URL = 'https://huggingface.co/unsloth/Qwen3.5-27B-GGUF';
export const QWEN35_27B_FILE = 'Qwen3.5-27B-Q4_K_M.gguf';

export const QWEN3_14B_URL =
  'https://huggingface.co/Qwen/Qwen3-14B-GGUF/resolve/main/Qwen3-14B-Q4_K_M.gguf';
export const QWEN3_14B_REPO_URL = 'https://huggingface.co/Qwen/Qwen3-14B-GGUF';
export const QWEN3_14B_FILE = 'Qwen3-14B-Q4_K_M.gguf';

export const LLAMA_CPP_RELEASES_URL = 'https://github.com/ggml-org/llama.cpp/releases';

export const LOCAL_MODEL_TEST_PROFILES: LocalModelTestProfile[] = [
  {
    id: 'gemma4-e4b',
    slotId: 'edge-4b',
    label: 'Gemma 4 (E4B · Q4_K_M)',
    badge: 'Edge / Pi 5 / Kali / Parrot',
    filename: GEMMA4_E4B_FILE,
    diskGb: '~5.0 GB',
    ramRequirement: '6–8 GB RAM (~4.5B active PLE)',
    targetHosts: 'Raspberry Pi 5 (8GB), Kali/Parrot laptops, low-RAM USB boots',
    hfDownloadUrl: GEMMA4_E4B_URL,
    hfRepoUrl: GEMMA4_E4B_REPO_URL,
    winLaunchCmd: `bin\\win-x64\\llama-server.exe -m models\\${GEMMA4_E4B_FILE} --host 127.0.0.1 --port 8080 -ngl 99 -c 8192`,
    linuxLaunchCmd: `./llama-server -m models/${GEMMA4_E4B_FILE} --host 127.0.0.1 --port 8080 -t 4 -c 4096 -b 256`,
  },
  {
    id: 'qwen35-27b',
    slotId: 'gpu-14b',
    label: 'Qwen 3.5 (27B · Q4_K_M)',
    badge: 'Workstation Flagship GPU',
    filename: QWEN35_27B_FILE,
    diskGb: '~16.5 GB',
    ramRequirement: '24 GB+ VRAM or 32 GB System RAM',
    targetHosts: 'Windows / Linux Vulkan GPU workstations for deep OSINT & multi-language scripting',
    hfDownloadUrl: QWEN35_27B_URL,
    hfRepoUrl: QWEN35_27B_REPO_URL,
    winLaunchCmd: `bin\\win-x64\\llama-server.exe -m models\\${QWEN35_27B_FILE} --host 127.0.0.1 --port 8080 -ngl 99 -c 16384`,
    linuxLaunchCmd: `./llama-server -m models/${QWEN35_27B_FILE} --host 127.0.0.1 --port 8080 -ngl 99 -c 16384`,
  },
  {
    id: 'qwen3-14b',
    slotId: 'gpu-14b',
    label: 'Qwen 3 (14B · Q4_K_M)',
    badge: 'Portable 12–16GB GPU',
    filename: QWEN3_14B_FILE,
    diskGb: '~9.0 GB',
    ramRequirement: '12–16 GB VRAM or 16 GB System RAM',
    targetHosts: 'Mid-range Windows/Linux gaming laptops and portable USB drives',
    hfDownloadUrl: QWEN3_14B_URL,
    hfRepoUrl: QWEN3_14B_REPO_URL,
    winLaunchCmd: `bin\\win-x64\\llama-server.exe -m models\\${QWEN3_14B_FILE} --host 127.0.0.1 --port 8080 -ngl 99 -c 16384`,
    linuxLaunchCmd: `./llama-server -m models/${QWEN3_14B_FILE} --host 127.0.0.1 --port 8080 -ngl 99 -c 16384`,
  },
];

export const LOCAL_MODEL_TEST_PROMPTS: LocalModelTestPromptPreset[] = [
  {
    id: 'wireshark-wpa3',
    label: 'Wireshark + Termux tshark',
    companion: 'platygotchi',
    prompt:
      'Give a safe Wireshark display filter for WPA3-SAE authentication frames plus the matching read-only tshark command for Kali/Parrot/Termux (~ $).',
  },
  {
    id: 'ble-gatt-battery',
    label: 'BLE GATT UUID Decode',
    companion: 'koalagotchi',
    prompt:
      'Explain Bluetooth GATT Battery Service UUID 0x180F and Battery Level characteristic 0x2A19 in 3 crisp bullet points, including how hex 0x5A decodes.',
  },
  {
    id: 'firewall-cross-os',
    label: 'Win PowerShell vs Linux Bash',
    companion: 'gatorgotchi',
    prompt:
      'Provide one read-only Windows PowerShell command and one Linux/Kali Bash command to inspect firewall status and active listening ports.',
  },
  {
    id: 'osint-dns-check',
    label: 'Defensive OSINT Hygiene',
    companion: 'dingogotchi',
    prompt:
      'List 3 defensive DNS, DMARC, and TLS certificate hygiene checks an operator should verify on their own public domain using dig and openssl.',
  },
  {
    id: 'appsec-owasp-headers',
    label: 'OWASP CSP & Header Audit',
    companion: 'echidnagotchi',
    prompt:
      'Provide a concise OWASP HTTP security header hardening baseline (HSTS, CSP, X-Content-Type-Options, SameSite) for a modern web API.',
  },
  {
    id: 'dfir-firmware-triage',
    label: 'Firmware & DFIR Triage',
    companion: 'wombatgotchi',
    prompt:
      'Explain a safe read-only workflow for verifying firmware magic bytes (ELF/SquashFS) and SHA-256 chain-of-custody hashes during DFIR triage.',
  },
];

export function computeTokensPerSecond(completionTokens: number, latencyMs: number): number | null {
  if (!Number.isFinite(completionTokens) || completionTokens <= 0) return null;
  if (!Number.isFinite(latencyMs) || latencyMs <= 0) return null;
  return Number((completionTokens / (latencyMs / 1000)).toFixed(1));
}

export const STANDBY_MODEL_SLOTS: StandbyModelSlotSpec[] = [
  {
    id: 'edge-4b',
    shortLabel: 'Edge / Pi 5 Standby (Gemma 4 E4B)',
    modelName: 'Gemma 4 (E4B) · Q4_K_M',
    altModelName: 'Qwen 3.5 (4B) · Q4_K_M',
    filename: GEMMA4_E4B_FILE,
    diskGb: '~5.0 GB',
    ramWhenDormantMb: 0,
    ramWhenActive: '~5.4 GB (fits 8GB Pi 5 / Kali / Parrot with 4K KV cache)',
    targetHost: '8GB Raspberry Pi 5 (ARM64) & Kali/Parrot Laptops',
    launchFlags: '-t 4 -c 4096 -b 256 --host 127.0.0.1 --port 8080 (no --mlock)',
    hfDownloadUrl: GEMMA4_E4B_URL,
    hfRepoUrl: GEMMA4_E4B_REPO_URL,
    purpose:
      'Pre-installed on USB and laying in wait at 0 MB RAM. Auto-wakes on 8GB Raspberry Pi 5 or low-RAM laptops for snappy offline packet/BLE/CLI answers.',
  },
  {
    id: 'gpu-14b',
    shortLabel: 'Workstation GPU Standby (Qwen 3.5 27B / 14B)',
    modelName: 'Qwen 3.5 (27B) · Q4_K_M',
    altModelName: 'Qwen 3 (14B) · Q4_K_M (~9.0 GB)',
    filename: QWEN35_27B_FILE,
    diskGb: '~16.5 GB (27B) / ~9.0 GB (14B)',
    ramWhenDormantMb: 0,
    ramWhenActive: '~18.5 GB VRAM (27B) or ~10.5 GB VRAM (14B) via Vulkan (-ngl 99)',
    targetHost: 'Windows / Linux PC (NVIDIA / AMD / Intel Vulkan GPU)',
    launchFlags: '-ngl 99 -c 16384 --host 127.0.0.1 --port 8080',
    hfDownloadUrl: QWEN35_27B_URL,
    hfRepoUrl: QWEN35_27B_REPO_URL,
    purpose:
      'Pre-installed on USB and laying in wait at 0 MB RAM. Auto-wakes on Vulkan GPU workstations for deep 16K-context OSINT synthesis, multi-language conversion, and defensive script auditing.',
  },
];

export interface HostStandbySelection {
  recommendedSlot: StandbyModelSlotId;
  dormantSlot: StandbyModelSlotId;
  reason: string;
}

export function selectStandbyModelForHost(
  hostOs: string | undefined,
  hostArch: string | undefined,
  preferFastEdge = false
): HostStandbySelection {
  const osNorm = (hostOs ?? '').toLowerCase();
  const archNorm = (hostArch ?? '').toLowerCase();
  const isArmLinux =
    (osNorm === 'linux' || osNorm.includes('linux')) &&
    (archNorm === 'arm64' || archNorm === 'aarch64');

  if (preferFastEdge) {
    return {
      recommendedSlot: 'edge-4b',
      dormantSlot: 'gpu-14b',
      reason:
        'Fast Edge slot selected — wakes Gemma 4 E4B Q4_K_M while Workstation Qwen 3.5 27B/14B stays dormant on USB (0 MB RAM).',
    };
  }

  if (isArmLinux) {
    return {
      recommendedSlot: 'edge-4b',
      dormantSlot: 'gpu-14b',
      reason:
        'ARM64 Linux / 8GB Pi 5 detected — wakes Gemma 4 E4B (-t 4 -c 4096, no --mlock) while Workstation Qwen 3.5 27B/14B lays in wait at 0 MB RAM.',
    };
  }

  if (osNorm === 'win32' || osNorm === 'windows') {
    return {
      recommendedSlot: 'gpu-14b',
      dormantSlot: 'edge-4b',
      reason:
        'Windows PC detected — wakes Workstation GPU Qwen 3.5 27B/14B (Vulkan -ngl 99 -c 16384) while Gemma 4 E4B lays in wait at 0 MB RAM.',
    };
  }

  return {
    recommendedSlot: 'gpu-14b',
    dormantSlot: 'edge-4b',
    reason:
      'Desktop x64 host detected — wakes Workstation Qwen 3.5 27B/14B on demand while Gemma 4 E4B lays in wait on USB (0 MB RAM).',
  };
}

export type GotchiActorId =
  | 'platygotchi'
  | 'koalagotchi'
  | 'gatorgotchi'
  | 'dingogotchi'
  | 'echidnagotchi'
  | 'wombatgotchi'
  | 'tassiegotchi'
  | 'cassogotchi';

export interface GotchiAiActorProfile {
  id: GotchiActorId;
  name: string;
  actorTitle: string;
  specialtyBadge: string;
  preferredStandbySlot: StandbyModelSlotId;
  voiceStyle: string;
  thinkingLine: string;
  standbyCue: string;
  accentHex: string;
  keywords: RegExp;
}

export const GOTCHI_AI_ACTORS: Record<GotchiActorId, GotchiAiActorProfile> = {
  platygotchi: {
    id: 'platygotchi',
    name: 'Platygotchi',
    actorTitle: 'RF, Wi-Fi & Packet AI Actor',
    specialtyBadge: 'Packets · Nmap XML · SDR',
    preferredStandbySlot: 'gpu-14b',
    voiceStyle:
      'Sharp, friendly Outback RF & packet scout who explains Wireshark filters, Nmap XML inventories, and SDR spectrum sweeps clearly.',
    thinkingLine: 'Platygotchi is sweeping packet headers & tuning the active AI model...',
    standbyCue: 'Wireshark, Wi-Fi, Nmap XML & SDR telemetry',
    accentHex: '#14B8A6',
    keywords:
      /\b(?:wireshark|tshark|pcap|pcapng|wifi|wi-fi|wlan|bssid|ssid|channel|spectrum|sdr|hackrf|rtl-?sdr|ads-?b|rf|dns|tls|packet|beacon|capture)\b/i,
  },
  koalagotchi: {
    id: 'koalagotchi',
    name: 'Koalagotchi',
    actorTitle: 'BLE, GATT & Audio AI Actor',
    specialtyBadge: 'BLE · GATT UUIDs · Audio',
    preferredStandbySlot: 'edge-4b',
    voiceStyle:
      'Calm, methodical Bluetooth & acoustic engineer who decodes GATT UUIDs, HCI traces, WebSerial telemetry, and audio routing.',
    thinkingLine: 'Koalagotchi is decoding GATT characteristics on the active AI model...',
    standbyCue: 'Bluetooth GATT, HCI traces & audio diagnostics',
    accentHex: '#38BDF8',
    keywords:
      /\b(?:ble|bluetooth|gatt|uuid|hci|audio|headset|microphone|speaker|serial|meshtastic|heltec|t114|a2dp|le\s+audio|beacon\s+uuid)\b/i,
  },
  gatorgotchi: {
    id: 'gatorgotchi',
    name: 'Gatorgotchi',
    actorTitle: 'Defense, Hardening & Payload AI Actor',
    specialtyBadge: 'Firewall · JSON · Hardening',
    preferredStandbySlot: 'gpu-14b',
    voiceStyle:
      'Protective, crisp Outback workstation guardian who builds read-only PowerShell, DuckyScript, GS, and JSON defensive audit payloads.',
    thinkingLine: 'Gatorgotchi is forging a safe defensive audit script on the active AI model...',
    standbyCue: 'Firewall audits, privacy checks & JSON/Ducky payloads',
    accentHex: '#E65C2E',
    keywords:
      /\b(?:firewall|defender|hardening|privacy|tracker|airtag|duckyscript|ducky|json\s+payload|google\s+apps\s+script|\.gs|powershell|compliance|policy|hygiene|port\s+audit)\b/i,
  },
  dingogotchi: {
    id: 'dingogotchi',
    name: 'Dingogotchi',
    actorTitle: 'OSINT, Recon & Threat Intel AI Actor',
    specialtyBadge: 'OSINT · RDAP/ASN · DMARC',
    preferredStandbySlot: 'gpu-14b',
    voiceStyle:
      'Sharp desert horizon scout specializing in passive DNS, SPF/DMARC posture, RDAP/WHOIS/ASN exposure mapping, and Certificate Transparency hygiene.',
    thinkingLine: 'Dingogotchi is mapping public DNS, RDAP & threat intel trails...',
    standbyCue: 'OSINT recon, WHOIS/RDAP, ASN & DMARC hygiene',
    accentHex: '#F59E0B',
    keywords:
      /\b(?:osint|whois|rdap|dmarc|dkim|spf|asn|bgp|subdomain|recon|reconnaissance|footprint|crt\.sh|cert(?:ificate)?\s+transparency|threat\s+intel|shodan|attack\s+surface)\b/i,
  },
  echidnagotchi: {
    id: 'echidnagotchi',
    name: 'Echidnagotchi',
    actorTitle: 'Web AppSec & Authorized Pentest AI Actor',
    specialtyBadge: 'OWASP · API Auth · Nmap',
    preferredStandbySlot: 'gpu-14b',
    voiceStyle:
      'Methodical AppSec & authorized-pentest specialist auditing OWASP HTTP headers, CSP/CORS, JWT/OAuth2 flows, and read-only Nmap inventories.',
    thinkingLine: 'Echidnagotchi is auditing OWASP headers, API auth & scope guardrails...',
    standbyCue: 'OWASP headers, CSP/CORS, API auth & authorized pentest audits',
    accentHex: '#A855F7',
    keywords:
      /\b(?:owasp|appsec|pentest|penetration\s+test|csp|hsts|cors|http\s+header|jwt|oauth|xss|sqli|csrf|ssrf|burp|zap|api\s+security|nmap|vulnerability\s+audit)\b/i,
  },
  wombatgotchi: {
    id: 'wombatgotchi',
    name: 'Wombatgotchi',
    actorTitle: 'Hardware, Firmware & DFIR Forensics AI Actor',
    specialtyBadge: 'Firmware · UART · DFIR',
    preferredStandbySlot: 'edge-4b',
    voiceStyle:
      'Steadfast hardware & digital forensics engineer specializing in UART/JTAG firmware magic-byte triage, DFIR incident timelines, and SBOM integrity.',
    thinkingLine: 'Wombatgotchi is excavating firmware bytes & correlating DFIR artifacts...',
    standbyCue: 'Firmware hex triage, UART/JTAG, DFIR timelines & SBOM checks',
    accentHex: '#10B981',
    keywords:
      /\b(?:firmware|uart|jtag|spi|i2c|binwalk|squashfs|elf\s+header|magic\s+byte|dfir|forensic|forensics|timeline|sbom|sha-?256|supply\s+chain|reverse\s+engineer|hex\s+dump|incident\s+response)\b/i,
  },
  tassiegotchi: {
    id: 'tassiegotchi',
    name: 'Tassiegotchi',
    actorTitle: 'Bug Bounty & Disclosure AI Actor',
    specialtyBadge: 'Bug Bounty · CVSS · Scope',
    preferredStandbySlot: 'gpu-14b',
    voiceStyle:
      'Sharp, disciplined Tasmanian bug bounty hunter & disclosure specialist who validates authorized scope, calculates FIRST CVSS v3.1 vectors, avoids duplicates, and publishes clean remediation reports.',
    thinkingLine: 'Tassiegotchi is checking scope rules, CVSS v3.1 & CWE disclosure criteria...',
    standbyCue: 'Bug bounty scope validation, CVSS v3.1 & disclosure reports',
    accentHex: '#F59E0B',
    keywords:
      /\b(?:bug\s*bounty|bounty|hackerone|bugcrowd|intigriti|yeswehack|immunefi|cvss|cwe|disclose\.io|safe\s+harbor|idor|bola|vdp|disclosure|triage|in-?scope|out-?of-?scope)\b/i,
  },
  cassogotchi: {
    id: 'cassogotchi',
    name: 'CassoGotchi',
    actorTitle: 'Network Engineering & Pentest AI Actor',
    specialtyBadge: 'Subnets · VLANs · OpenWrt / Rogue AP',
    preferredStandbySlot: 'gpu-14b',
    voiceStyle:
      'Expert Australian Cassowary network engineer & infrastructure pentester who knows the ins and outs of building, hardening, and pentesting network architectures, VLAN segmentation, BGP routing, and OpenWrt Pi 5 Rogue AP / WiFi Pineapple auditing.',
    thinkingLine: 'CassoGotchi is analyzing subnet topology, VLANs, OpenWrt & routing tables on the active AI model...',
    standbyCue: 'Network pentesting, VLAN segmentation, BGP/ASN & OpenWrt rogue AP',
    accentHex: '#0284C7',
    keywords:
      /\b(?:network|subnet|vlan|bgp|asn|router|routing|gateway|switch|firewall\s+rule|port\s+forward|cidr|ip\s+address|topology|ping|traceroute|wireshark\s+filter|infrastructure\s+security|openwrt|hostapd|pineapple|karma|rogue\s+ap|dnsmasq)\b/i,
  },
};

export interface CompanionActorCastResult {
  actorId: GotchiActorId;
  autoSwitched: boolean;
  reason: string;
}

/**
 * Automatically casts the best Gotchi AI actor across all specialists
 * as the face and voice for a prompt when autoCast is enabled, or preserves the pinned actor.
 */
export function routeCompanionActor(
  prompt: string,
  currentActor: GotchiActorId,
  autoCast = true
): CompanionActorCastResult {
  const cleaned = prompt.trim();
  if (!autoCast || !cleaned) {
    const actor = GOTCHI_AI_ACTORS[currentActor];
    return {
      actorId: currentActor,
      autoSwitched: false,
      reason: `${actor.name} pinned as active AI actor (${actor.specialtyBadge}).`,
    };
  }

  const order: GotchiActorId[] = [
    'tassiegotchi',
    'koalagotchi',
    'dingogotchi',
    'echidnagotchi',
    'wombatgotchi',
    'cassogotchi',
    'gatorgotchi',
    'platygotchi',
  ];
  for (const id of order) {
    if (GOTCHI_AI_ACTORS[id].keywords.test(cleaned)) {
      const actor = GOTCHI_AI_ACTORS[id];
      return {
        actorId: id,
        autoSwitched: id !== currentActor,
        reason:
          id !== currentActor
            ? `Auto-cast ${actor.name} (${actor.actorTitle}) to handle this topic.`
            : `${actor.name} matched this domain (${actor.specialtyBadge}).`,
      };
    }
  }

  const fallback = GOTCHI_AI_ACTORS[currentActor];
  return {
    actorId: currentActor,
    autoSwitched: false,
    reason: `${fallback.name} leading general defensive guidance.`,
  };
}

export function buildInstallModelsWinBat(gpuTier: GpuModelTierId = '27b'): string {
  const is27b = gpuTier !== '14b';
  const gpuUrl = is27b ? QWEN35_27B_URL : QWEN3_14B_URL;
  const gpuFile = is27b ? QWEN35_27B_FILE : QWEN3_14B_FILE;
  const gpuDesc = is27b
    ? 'Qwen 3.5 (27B) Q4_K_M (~16.5 GB, 24GB+ VRAM / 32GB RAM)'
    : 'Qwen 3 (14B) Q4_K_M (~9.0 GB, 12-16GB VRAM laptop GPU)';

  return `@echo off
setlocal EnableExtensions EnableDelayedExpansion
title PlatyPi Dual-Model Standby Vault Installer (Windows)
cd /d "%~dp0"

REM ============================================================================
REM PlatyPi — Pre-Install BOTH Local Models into Standby Vault (Windows)
REM   1) Edge / Pi 5 Standby  : Gemma 4 (E4B) Q4_K_M (~5.0 GB, 0 MB RAM dormant)
REM   2) Workstation GPU      : ${gpuDesc}
REM Both .gguf models sit pre-installed in platypi_system\\models\\ and lay in
REM wait until platypi_router.py or launch_win.bat / launch_pi5.sh wakes the
REM exact right model for the computer you plug the USB drive into.
REM ============================================================================

set "MODELS_DIR=%~dp0models"
set "BIN_DIR=%~dp0bin\\win-x64"
if not exist "%MODELS_DIR%" mkdir "%MODELS_DIR%"
if not exist "%BIN_DIR%" mkdir "%BIN_DIR%"

if not defined EDGE_MODEL_URL set "EDGE_MODEL_URL=${GEMMA4_E4B_URL}"
if not defined EDGE_MODEL_FILE set "EDGE_MODEL_FILE=${GEMMA4_E4B_FILE}"
if not defined GPU_MODEL_URL set "GPU_MODEL_URL=${gpuUrl}"
if not defined GPU_MODEL_FILE set "GPU_MODEL_FILE=${gpuFile}"

echo ============================================================
echo   PlatyPi Dual-Model Standby Vault Installer
echo   Vault Path : %MODELS_DIR%
echo   Slot 1     : %EDGE_MODEL_FILE% ^(Gemma 4 E4B - Pi 5 / Kali / Laptop^)
echo   Slot 2     : %GPU_MODEL_FILE% ^(Workstation Vulkan GPU^)
echo   RAM Impact : 0 MB while dormant — only the right model wakes
echo ============================================================
echo.

where curl.exe >nul 2>&1
if errorlevel 1 (
  echo [!] curl.exe not found. Windows 10/11 includes curl.exe in System32.
  pause
  exit /b 1
)

echo [1/2] Installing Edge / Pi 5 Standby Model ^(%EDGE_MODEL_FILE%^)...
curl.exe -L -C - --fail -o "%MODELS_DIR%\\%EDGE_MODEL_FILE%" "%EDGE_MODEL_URL%"
if errorlevel 1 (
  echo [!] Download interrupted for %EDGE_MODEL_FILE%. Re-run this script anytime to resume.
  pause
  exit /b 1
)

echo.
echo [2/2] Installing Workstation GPU Standby Model ^(%GPU_MODEL_FILE%^)...
curl.exe -L -C - --fail -o "%MODELS_DIR%\\%GPU_MODEL_FILE%" "%GPU_MODEL_URL%"
if errorlevel 1 (
  echo [!] Download interrupted for %GPU_MODEL_FILE%. Re-run this script anytime to resume.
  pause
  exit /b 1
)

echo.
echo [OK] BOTH standby models are now installed in %MODELS_DIR%!
echo      They will lay in wait at 0 MB RAM until woken automatically:
echo        - On Windows PC      : launch_win.bat  ^(or python platypi_router.py^)
echo        - On 8GB Pi 5 / Kali : ./launch_pi5.sh ^(or python3 platypi_router.py^)
if not exist "%BIN_DIR%\\llama-server.exe" (
  echo.
  echo [Next] Drop llama-server.exe ^(win-vulkan-x64 release^) into:
  echo        %BIN_DIR%\\llama-server.exe
  echo        Download: ${LLAMA_CPP_RELEASES_URL}
)
echo.
pause
`;
}

export function buildInstallModelsPi5Sh(gpuTier: GpuModelTierId = '27b'): string {
  const is27b = gpuTier !== '14b';
  const gpuUrl = is27b ? QWEN35_27B_URL : QWEN3_14B_URL;
  const gpuFile = is27b ? QWEN35_27B_FILE : QWEN3_14B_FILE;
  const gpuLabel = is27b ? 'Qwen 3.5 27B Q4_K_M (~16.5 GB)' : 'Qwen 3 14B Q4_K_M (~9.0 GB)';

  return `#!/usr/bin/env bash
# ==============================================================================
# PlatyPi — Dual-Model Standby Vault Installer (Raspberry Pi 5 / Kali / Linux)
# ==============================================================================
# Pre-installs BOTH GGUF models onto your portable USB drive so they lay in wait
# at 0 MB RAM until the matching computer wakes the right one:
#   Slot 1 (edge-4b) : Gemma 4 E4B Q4_K_M (~5.0 GB)  -> wakes on Pi 5 / Kali (-t 4 -c 4096)
#   Slot 2 (gpu-14b) : ${gpuLabel} -> lays dormant on Pi 5, wakes on Vulkan GPU PC
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
MODELS_DIR="\${SCRIPT_DIR}/models"
mkdir -p "\${MODELS_DIR}"

EDGE_MODEL_URL="\${EDGE_MODEL_URL:-${GEMMA4_E4B_URL}}"
EDGE_MODEL_FILE="\${EDGE_MODEL_FILE:-${GEMMA4_E4B_FILE}}"
GPU_MODEL_URL="\${GPU_MODEL_URL:-${gpuUrl}}"
GPU_MODEL_FILE="\${GPU_MODEL_FILE:-${gpuFile}}"

echo "============================================================"
echo "  PlatyPi Dual-Model Standby Vault Installer (Linux / Pi 5)"
echo "  Vault Path : \${MODELS_DIR}"
echo "  Slot 1     : \${EDGE_MODEL_FILE} (Gemma 4 E4B · Edge / Pi 5)"
echo "  Slot 2     : \${GPU_MODEL_FILE} (${gpuLabel})"
echo "============================================================"

echo "[1/2] Downloading Edge / Pi 5 Standby Model (\${EDGE_MODEL_FILE})..."
curl -L -C - --fail -o "\${MODELS_DIR}/\${EDGE_MODEL_FILE}" "\${EDGE_MODEL_URL}"

echo "[2/2] Downloading Workstation GPU Standby Model (\${GPU_MODEL_FILE})..."
curl -L -C - --fail -o "\${MODELS_DIR}/\${GPU_MODEL_FILE}" "\${GPU_MODEL_URL}"

chmod +x "\${SCRIPT_DIR}/launch_pi5.sh" 2>/dev/null || true

echo ""
echo "[OK] Both models are staged in \${MODELS_DIR} and laying in wait (0 MB RAM)."
echo "     Start the smart auto-wake router: python3 \${SCRIPT_DIR}/platypi_router.py"
echo "     Or wake Gemma 4 E4B directly    : \${SCRIPT_DIR}/launch_pi5.sh"
`;
}

export const INSTALL_MODELS_WIN_BAT = buildInstallModelsWinBat('27b');
export const INSTALL_MODELS_PI5_SH = buildInstallModelsPi5Sh('27b');

export function buildModelsVaultManifestJson(): string {
  return JSON.stringify(
    {
      vaultPath: 'platypi_system/models',
      note: 'Raw .gguf weights (~5 GB to ~21.5 GB) are too large for the ~29 MB browser ZIP download. Run Download-AI-Models.bat (Windows), Download-AI-Models-macOS.command (Mac), or bash Download-AI-Models.sh (Pi 5 / Kali / Parrot / Linux) from your PlatyPi drive root to download them directly into this folder with resume support.',
      models: [
        {
          slot: 'edge-4b',
          role: 'Edge LLM (Raspberry Pi 5 8GB / Kali / Laptop CPU)',
          name: 'Gemma 4 E4B Instruct (Q4_K_M)',
          filename: GEMMA4_E4B_FILE,
          approxSizeGb: 5.0,
          downloadUrl: GEMMA4_E4B_URL,
        },
        {
          slot: 'big-brain-27b',
          role: 'Big Brain AI (24GB+ VRAM / 32GB+ RAM Workstation)',
          name: 'Qwen 3.5 27B Instruct (Q4_K_M)',
          filename: QWEN35_27B_FILE,
          approxSizeGb: 16.5,
          downloadUrl: QWEN35_27B_URL,
        },
        {
          slot: 'big-brain-14b',
          role: 'Big Brain Compact AI (12-16GB VRAM Laptop GPU)',
          name: 'Qwen 3 14B Instruct (Q4_K_M)',
          filename: QWEN3_14B_FILE,
          approxSizeGb: 9.0,
          downloadUrl: QWEN3_14B_URL,
        },
      ],
    },
    null,
    2
  );
}

export function buildModelsVaultReadmeTxt(): string {
  return `PLATYPI LOCAL AI MODELS VAULT (EDGE LLM & BIG BRAIN)
=============================================================================
Folder: /PlatyPi/platypi_system/models/

WHY ARE THE .GGUF FILES NOT PRE-PACKED INSIDE PLATYPI-USB.ZIP?
-----------------------------------------------------------------------------
The local AI neural-network weights total ~5.0 GB (Edge LLM) to ~21.5 GB
(Edge LLM + Big Brain 27B), which is far too large to embed inside the ~29 MB
PlatyPi-USB.zip browser download. Instead, PlatyPi includes 1-click resumeable
downloaders right on your portable drive that save the exact .gguf files straight
into THIS folder (platypi_system/models/).

HOW TO LOAD THE AI MODELS ONTO YOUR PLATYPI DRIVE (1-CLICK):
-----------------------------------------------------------------------------
From your /PlatyPi/ drive folder:
  - Windows PC      : Double-click Download-AI-Models.bat
  - Apple Mac       : Right-click Download-AI-Models-macOS.command -> Open
  - Pi 5/Kali/Linux : Run  bash Download-AI-Models.sh

You can choose:
  [1] Edge 4B LLM + Big Brain 27B (~21.5 GB) — Pi 5 + 24GB+ GPU/32GB RAM PC
  [2] Edge 4B LLM + Big Brain 14B (~14.0 GB) — Pi 5 + 12-16GB VRAM Laptop
  [3] Edge 4B LLM Only (~5.0 GB)             — Fastest setup for Pi 5 (8GB)

OR MANUAL DOWNLOAD (Drop .gguf files directly into this models/ folder):
-----------------------------------------------------------------------------
1. Edge LLM (Pi 5 8GB / Kali / Parrot / Laptop — ~5.0 GB):
   File : ${GEMMA4_E4B_FILE}
   URL  : ${GEMMA4_E4B_URL}

2. Big Brain 27B (Workstation 24GB+ VRAM / 32GB+ RAM — ~16.5 GB):
   File : ${QWEN35_27B_FILE}
   URL  : ${QWEN35_27B_URL}

3. Big Brain 14B (Laptop 12-16GB VRAM — ~9.0 GB, lighter alternative to 27B):
   File : ${QWEN3_14B_FILE}
   URL  : ${QWEN3_14B_URL}

PORTABLE USB + PERMANENT MACHINE INSTALL:
-----------------------------------------------------------------------------
- Run directly from your Pi 5 / portable drive: PlatyPi automatically detects every
  .gguf file in this folder and wakes the right model (Edge 4B on Pi 5, Big
  Brain on your workstation) while keeping dormant models at 0 MB RAM.
- Install PlatyPi permanently onto a machine (via Launch-PlatyPi.bat or
  Launch-PlatyPi.sh): Any .gguf models staged in this folder are carried over
  automatically with platypi_system/.
`;
}

export const DOWNLOAD_AI_MODELS_WIN_BAT = `@echo off
setlocal EnableExtensions EnableDelayedExpansion
title PlatyPi Portable Drive - Download Local LLM & Big Brain AI Models
cd /d "%~dp0"

set "MODELS_DIR=%~dp0platypi_system\\models"
if not exist "%MODELS_DIR%" mkdir "%MODELS_DIR%"

echo ====================================================================
echo   PLATYPI LOCAL AI MODELS DOWNLOADER (EDGE LLM + BIG BRAIN VAULT)
echo   Target Vault : %MODELS_DIR%
echo   Resumeable   : Yes (curl -C - resumes interrupted downloads)
echo ====================================================================
echo.
echo   [1] Edge 4B (Gemma 4 ~5.0 GB) + Big Brain 27B (Qwen 3.5 ~16.5 GB)
echo       Total ~21.5 GB  (Best for Pi 5 + 24GB+ GPU / 32GB RAM PC)
echo   [2] Edge 4B (Gemma 4 ~5.0 GB) + Big Brain 14B (Qwen 3 ~9.0 GB)
echo       Total ~14.0 GB  (Best for Pi 5 + 12-16GB VRAM Laptop)
echo   [3] Edge 4B Only (Gemma 4 ~5.0 GB)
echo       Total ~5.0 GB   (Fastest setup for Raspberry Pi 5 / Kali)
echo.
set /p "CHOICE=Pick a model pack [1, 2, or 3] (default 1): "
if "%CHOICE%"=="" set "CHOICE=1"

where curl.exe >nul 2>&1
if errorlevel 1 (
  echo [!] curl.exe not found. Windows 10/11 includes curl.exe in System32.
  pause
  exit /b 1
)

echo.
echo [Step 1] Downloading Edge 4B LLM (${GEMMA4_E4B_FILE})...
curl.exe -L -C - --fail -o "%MODELS_DIR%\\${GEMMA4_E4B_FILE}" "${GEMMA4_E4B_URL}"
if errorlevel 1 (
  echo [!] Download interrupted. Re-run Download-AI-Models.bat anytime to resume.
  pause
  exit /b 1
)

if "%CHOICE%"=="1" (
  echo.
  echo [Step 2] Downloading Big Brain 27B (${QWEN35_27B_FILE})...
  curl.exe -L -C - --fail -o "%MODELS_DIR%\\${QWEN35_27B_FILE}" "${QWEN35_27B_URL}"
  if errorlevel 1 (
    echo [!] Download interrupted. Re-run Download-AI-Models.bat anytime to resume.
    pause
    exit /b 1
  )
) else if "%CHOICE%"=="2" (
  echo.
  echo [Step 2] Downloading Big Brain 14B (${QWEN3_14B_FILE})...
  curl.exe -L -C - --fail -o "%MODELS_DIR%\\${QWEN3_14B_FILE}" "${QWEN3_14B_URL}"
  if errorlevel 1 (
    echo [!] Download interrupted. Re-run Download-AI-Models.bat anytime to resume.
    pause
    exit /b 1
  )
)

echo.
echo [OK] AI models saved directly into: %MODELS_DIR%
echo      - Run portably off USB      : Double-click PlatyPi.exe
echo      - Install permanently on PC : Double-click Launch-PlatyPi.bat
echo      - Start GPU LLM server      : platypi_system\\launch_win.bat
echo.
pause
`;

export const DOWNLOAD_AI_MODELS_SH = `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPi Portable & Pi 5 Drive — Download Local LLM (Edge 4B) & Big Brain (27B/14B) Models
# Works on Raspberry Pi 5, Kali Linux, Parrot OS, Linux, and macOS (.command)
# ==============================================================================

USB_DIR="$(cd "$(dirname "$0")" && pwd)"
MODELS_DIR="\${USB_DIR}/platypi_system/models"
mkdir -p "\${MODELS_DIR}"

echo "===================================================================="
echo "  PLATYPI LOCAL AI MODELS DOWNLOADER (EDGE LLM + BIG BRAIN VAULT)"
echo "  Target Vault : \${MODELS_DIR}"
echo "  Resumeable   : Yes (curl -C - resumes interrupted downloads)"
echo "===================================================================="
echo ""
echo "  [1] Edge 4B (Gemma 4 ~5.0 GB) + Big Brain 27B (Qwen 3.5 ~16.5 GB)"
echo "      Total ~21.5 GB  (Best for Pi 5 + 24GB+ GPU / 32GB RAM Workstation)"
echo "  [2] Edge 4B (Gemma 4 ~5.0 GB) + Big Brain 14B (Qwen 3 ~9.0 GB)"
echo "      Total ~14.0 GB  (Best for Pi 5 + 12-16GB VRAM Laptop)"
echo "  [3] Edge 4B Only (Gemma 4 ~5.0 GB)"
echo "      Total ~5.0 GB   (Fastest setup for Raspberry Pi 5 / Kali)"
echo ""

CHOICE="\${PLATYPI_MODEL_PACK:-}"
if [ -z "\${CHOICE}" ]; then
  read -r -p "Pick a model pack [1, 2, or 3] (default 1): " CHOICE || CHOICE="1"
fi
CHOICE="\${CHOICE:-1}"

echo ""
echo "[Step 1] Downloading Edge 4B LLM (${GEMMA4_E4B_FILE})..."
curl -L -C - --fail -o "\${MODELS_DIR}/${GEMMA4_E4B_FILE}" "${GEMMA4_E4B_URL}"

case "\${CHOICE}" in
  1)
    echo ""
    echo "[Step 2] Downloading Big Brain 27B (${QWEN35_27B_FILE})..."
    curl -L -C - --fail -o "\${MODELS_DIR}/${QWEN35_27B_FILE}" "${QWEN35_27B_URL}"
    ;;
  2)
    echo ""
    echo "[Step 2] Downloading Big Brain 14B (${QWEN3_14B_FILE})..."
    curl -L -C - --fail -o "\${MODELS_DIR}/${QWEN3_14B_FILE}" "${QWEN3_14B_URL}"
    ;;
  *)
    echo "[Info] Skipping Big Brain download (Edge 4B only selected)."
    ;;
esac

echo ""
echo "[OK] Local AI models saved directly into: \${MODELS_DIR}"
echo "     - Run portably off USB over existing OS : bash PlatyPi-PiOS.run / PlatyPi-Kali.run / PlatyPi-macOS.command"
echo "     - Install permanently on this machine   : bash Launch-PlatyPi.sh"
echo "     - Start local AI auto-wake router       : python3 platypi_system/platypi_router.py"
`;

// ============================================================================
// Per-Gotchi Ollama Specialist Routing & Forgiving Plain-Text Response Parser
// ============================================================================

export const PLATYPI_OLLAMA_OVERRIDES_STORAGE_KEY = 'platypi_ollama_specialists_v1';

export interface OllamaSpecialistModelOption {
  tag: string;
  label: string;
  specialty: string;
  approxSize: string;
  recommendedFor: GotchiActorId[];
  matchTokens: string[];
  notes: string;
}

export const OLLAMA_SPECIALIST_CATALOG: OllamaSpecialistModelOption[] = [
  {
    tag: 'xploiter/bugbounty-ai',
    label: 'xploiter/bugbounty-ai',
    specialty: 'Bug Bounty Scope, OWASP Triage & Disclosure',
    approxSize: '~4.7 GB',
    recommendedFor: ['tassiegotchi'],
    matchTokens: ['xploiter/bugbounty-ai', 'bugbounty-ai', 'bugbounty'],
    notes: 'Tuned for bug bounty triage, CVSS scoring, duplicate avoidance, and clean vendor reports.',
  },
  {
    tag: 'xploiter/pentester',
    label: 'xploiter/pentester',
    specialty: 'Authorized Pentest, OSINT & API Auditing',
    approxSize: '~4.7 GB',
    recommendedFor: ['dingogotchi', 'echidnagotchi', 'cassogotchi'],
    matchTokens: ['xploiter/pentester', 'pentester'],
    notes: 'Focused on OWASP Web/API security checks, passive recon workflows, and remediation advice.',
  },
  {
    tag: 'hf.co/DeepHat/DeepHat-V1-7B-GGUF',
    label: 'DeepHat 7B (CyberOps)',
    specialty: 'DeepHat V1 7B · Hardening, Red/Blue & SOC Rules',
    approxSize: '~4.5 GB',
    recommendedFor: ['gatorgotchi', 'echidnagotchi'],
    matchTokens: ['deephat', 'deephat-v1-7b'],
    notes: '7B cybersecurity specialist for defensive hardening, Sigma/firewall engineering, and security ops.',
  },
  {
    tag: 'whiterabbitneo',
    label: 'WhiteRabbitNeo (7B/8B)',
    specialty: 'WhiteRabbitNeo · Purple Team & AppSec Copilot',
    approxSize: '~4.9 GB',
    recommendedFor: ['platygotchi', 'tassiegotchi'],
    matchTokens: ['whiterabbitneo', 'white-rabbit-neo'],
    notes: 'Versatile security co-pilot for Wireshark/Nmap workflows, AppSec audits, and MITRE mapping.',
  },
  {
    tag: 'hf.co/segolilylabs/Lily-Cybersecurity-7B-v0.2-GGUF',
    label: 'Lily-Cybersecurity 7B v0.2',
    specialty: 'Lily-Cybersecurity 7B · DFIR, Firmware & NetSec',
    approxSize: '~4.4 GB',
    recommendedFor: ['wombatgotchi', 'platygotchi'],
    matchTokens: ['lily-cybersecurity', 'segolilylabs/lily'],
    notes: 'Compact 7B security analyst tuned for DFIR logs, UART/firmware context, and network defense.',
  },
  {
    tag: 'gemma4:e4b',
    label: 'Gemma 4 E4B (Pi 5 Edge)',
    specialty: 'Fast Edge Generalist (8GB Pi 5 / BLE / Audio)',
    approxSize: '~5.0 GB',
    recommendedFor: ['koalagotchi'],
    matchTokens: ['gemma4', 'gemma3', 'gemma'],
    notes: 'Low-memory edge model ideal for 8GB Raspberry Pi 5 BLE/GATT and quick terminal diagnostics.',
  },
  {
    tag: 'qwen2.5-coder:7b',
    label: 'Qwen 2.5 Coder 7B',
    specialty: 'Defensive Scripts, Bash, PowerShell & JSON',
    approxSize: '~4.7 GB',
    recommendedFor: ['gatorgotchi', 'platygotchi'],
    matchTokens: ['qwen2.5-coder', 'qwen3', 'qwen'],
    notes: 'High-accuracy code generation for safe PowerShell, Bash, tshark, and JSON schema tasks.',
  },
];

export const DEFAULT_GOTCHI_OLLAMA_MODELS: Record<GotchiActorId, string> = {
  tassiegotchi: 'xploiter/bugbounty-ai',
  dingogotchi: 'xploiter/pentester',
  echidnagotchi: 'xploiter/pentester',
  gatorgotchi: 'hf.co/DeepHat/DeepHat-V1-7B-GGUF',
  wombatgotchi: 'hf.co/segolilylabs/Lily-Cybersecurity-7B-v0.2-GGUF',
  platygotchi: 'whiterabbitneo',
  koalagotchi: 'gemma4:e4b',
  cassogotchi: 'xploiter/pentester',
};

const VALID_OLLAMA_TAG_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,119}$/;

export function sanitizeOllamaModelTag(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('..')) return null;
  return VALID_OLLAMA_TAG_RE.test(trimmed) ? trimmed : null;
}

export function normalizeGotchiOllamaOverrides(
  raw: unknown
): Partial<Record<GotchiActorId, string>> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Partial<Record<GotchiActorId, string>> = {};
  const actorIds = Object.keys(DEFAULT_GOTCHI_OLLAMA_MODELS) as GotchiActorId[];
  for (const id of actorIds) {
    const cleanTag = sanitizeOllamaModelTag((raw as Record<string, unknown>)[id]);
    if (cleanTag) {
      out[id] = cleanTag;
    }
  }
  return out;
}

export function parseOllamaOverridesJson(rawJson: string | null): Partial<Record<GotchiActorId, string>> {
  if (!rawJson) return {};
  try {
    return normalizeGotchiOllamaOverrides(JSON.parse(rawJson));
  } catch {
    return {};
  }
}

export interface GotchiOllamaResolution {
  companionId: GotchiActorId;
  desiredModel: string;
  selectedModel: string | null;
  matchedSpecialist: boolean;
  usedFallback: boolean;
  hasExplicitOverride: boolean;
  pullCommand: string;
  reason: string;
}

function stripLatestSuffix(tag: string): string {
  return tag.toLowerCase().replace(/:latest$/, '');
}

function findMatchingInstalledOllamaTag(desiredTag: string, installedModels: string[]): string | null {
  if (installedModels.length === 0) return null;
  const desiredLower = desiredTag.toLowerCase();
  const desiredBase = stripLatestSuffix(desiredTag);

  // 1. Exact or :latest match
  for (const installed of installedModels) {
    const instLower = installed.toLowerCase();
    if (instLower === desiredLower || stripLatestSuffix(installed) === desiredBase) {
      return installed;
    }
  }

  // 2. Catalog alias match (e.g. deephat:latest matches hf.co/DeepHat/DeepHat-V1-7B-GGUF)
  const catalogSpec = OLLAMA_SPECIALIST_CATALOG.find(
    (item) => stripLatestSuffix(item.tag) === desiredBase
  );
  const tokens = catalogSpec?.matchTokens ?? [desiredBase.split('/').pop() || desiredBase];
  for (const installed of installedModels) {
    const instLower = installed.toLowerCase();
    if (tokens.some((tok) => tok && instLower.includes(tok.toLowerCase()))) {
      return installed;
    }
  }

  return null;
}

export function resolveGotchiOllamaModel(
  companionId: GotchiActorId,
  installedModels: string[],
  overrides?: Partial<Record<GotchiActorId, string>>
): GotchiOllamaResolution {
  const actor = GOTCHI_AI_ACTORS[companionId] ?? GOTCHI_AI_ACTORS.platygotchi;
  const overrideTag = sanitizeOllamaModelTag(overrides?.[companionId]);
  const desiredModel = overrideTag ?? DEFAULT_GOTCHI_OLLAMA_MODELS[actor.id];
  const pullCommand = `ollama pull ${desiredModel}`;

  if (installedModels.length === 0) {
    return {
      companionId: actor.id,
      desiredModel,
      selectedModel: null,
      matchedSpecialist: false,
      usedFallback: false,
      hasExplicitOverride: Boolean(overrideTag),
      pullCommand,
      reason: `Ollama offline or no models pulled yet — run "${pullCommand}" to equip ${actor.name}.`,
    };
  }

  const exactOrAlias = findMatchingInstalledOllamaTag(desiredModel, installedModels);
  if (exactOrAlias) {
    return {
      companionId: actor.id,
      desiredModel,
      selectedModel: exactOrAlias,
      matchedSpecialist: true,
      usedFallback: false,
      hasExplicitOverride: Boolean(overrideTag),
      pullCommand,
      reason: `${actor.name} matched installed Ollama specialist "${exactOrAlias}".`,
    };
  }

  // Fall back cleanly to general cybersecurity / coding / base model on Ollama
  const fallback =
    installedModels.find((m) =>
      /(?:bugbounty|pentester|deephat|whiterabbit|lily|gemma|qwen|llama|mistral|phi)/i.test(m)
    ) || installedModels[0];

  return {
    companionId: actor.id,
    desiredModel,
    selectedModel: fallback,
    matchedSpecialist: false,
    usedFallback: true,
    hasExplicitOverride: Boolean(overrideTag),
    pullCommand,
    reason: `${actor.name} prefers "${desiredModel}" (not pulled yet) — using installed Ollama fallback "${fallback}".`,
  };
}

export interface OllamaPullPlanEntry {
  modelTag: string;
  label: string;
  pullCommand: string;
  gotchiIds: GotchiActorId[];
  gotchiNames: string[];
}

export function buildGotchiOllamaPullPlan(
  overrides?: Partial<Record<GotchiActorId, string>>
): { entries: OllamaPullPlanEntry[]; combinedScript: string } {
  const grouped = new Map<string, GotchiActorId[]>();
  const actorIds: GotchiActorId[] = [
    'cassogotchi',
    'tassiegotchi',
    'dingogotchi',
    'echidnagotchi',
    'gatorgotchi',
    'wombatgotchi',
    'platygotchi',
    'koalagotchi',
  ];

  for (const id of actorIds) {
    const tag = sanitizeOllamaModelTag(overrides?.[id]) ?? DEFAULT_GOTCHI_OLLAMA_MODELS[id];
    const list = grouped.get(tag) ?? [];
    list.push(id);
    grouped.set(tag, list);
  }

  const entries: OllamaPullPlanEntry[] = Array.from(grouped.entries()).map(([modelTag, gotchiIds]) => {
    const spec = OLLAMA_SPECIALIST_CATALOG.find(
      (item) => stripLatestSuffix(item.tag) === stripLatestSuffix(modelTag)
    );
    return {
      modelTag,
      label: spec?.label ?? modelTag,
      pullCommand: `ollama pull ${modelTag}`,
      gotchiIds,
      gotchiNames: gotchiIds.map((gid) => GOTCHI_AI_ACTORS[gid].name),
    };
  });

  const combinedScript = [
    '# PlatyPi Per-Gotchi Ollama Specialist Pull Script',
    ...entries.map(
      (entry) => `${entry.pullCommand}   # ${entry.gotchiNames.join(', ')}`
    ),
  ].join('\n');

  return { entries, combinedScript };
}

export interface ParsedLocalAssistantResult {
  title: string;
  shell: string;
  explanation: string;
  code: string;
  safetyChecklist: string[];
  parseMode: 'json' | 'fenced-plaintext' | 'structured-plaintext' | 'raw-plaintext';
}

function inferShellFromFenceLang(fenceLang: string, fallbackShell: string): string {
  const norm = fenceLang.trim().toLowerCase();
  if (!norm) return fallbackShell;
  if (norm === 'bash' || norm === 'sh' || norm === 'zsh' || norm === 'shell') return 'Bash';
  if (norm === 'powershell' || norm === 'ps1' || norm === 'pwsh') return 'PowerShell';
  if (norm === 'json') return 'JSON';
  if (norm === 'gs' || norm === 'javascript' || norm === 'js') return 'GS';
  if (norm === 'wireshark' || norm === 'tshark') return 'Wireshark';
  if (norm === 'ducky' || norm === 'duckyscript') return 'DuckyScript';
  return fallbackShell;
}

function extractFirstJsonObject(text: string): Record<string, unknown> | null {
  const fenceMatches = Array.from(text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi));
  for (const m of fenceMatches) {
    try {
      const candidate = JSON.parse(m[1].trim());
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        return candidate as Record<string, unknown>;
      }
    } catch {
      // Try next candidate
    }
  }

  // Try raw or first balanced { ... } block in prose-wrapped JSON
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const slice = text.slice(firstBrace, lastBrace + 1);
    try {
      const parsed = JSON.parse(slice);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Ignore malformed JSON and fall back to forgiving plain-text parser
    }
  }

  return null;
}

/**
 * Forgiving parser for local GGUF / Ollama models (e.g. xploiter/bugbounty-ai,
 * xploiter/pentester, DeepHat, WhiteRabbitNeo, Lily-Cybersecurity) that often
 * emit plain text, <think> traces, markdown sections, or fenced code blocks
 * instead of strict JSON.
 */
export function parseLocalLlmAssistantResponse(
  rawContent: string,
  opts: {
    targetLanguage?: string;
    engineLabel?: string;
    defaultTitle?: string;
    defaultChecklist?: string[];
  } = {}
): ParsedLocalAssistantResult {
  const fallbackShell =
    !opts.targetLanguage || opts.targetLanguage === 'Auto' ? 'PowerShell' : opts.targetLanguage;
  const fallbackTitle = opts.defaultTitle || 'Local AI Defensive Output';
  const defaultChecklist = opts.defaultChecklist ?? [
    'Processed 100% locally with zero cloud traffic.',
    'Verify commands and scope boundaries in the PlatyPi Dry-Run Sandbox before running.',
  ];

  // Strip reasoning traces like <think>...</think> emitted by DeepHat/Qwen reasoning checkpoints
  let cleaned = String(rawContent || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();

  if (!cleaned) {
    return {
      title: fallbackTitle,
      shell: fallbackShell,
      explanation: 'Local model returned an empty completion.',
      code: '# Local model returned an empty response.',
      safetyChecklist: defaultChecklist,
      parseMode: 'raw-plaintext',
    };
  }

  // 1. Try JSON or prose-wrapped JSON
  const jsonObj = extractFirstJsonObject(cleaned);
  if (
    jsonObj &&
    ('code' in jsonObj ||
      'explanation' in jsonObj ||
      'answer' in jsonObj ||
      'response' in jsonObj ||
      'summary' in jsonObj ||
      'guidance' in jsonObj ||
      'title' in jsonObj)
  ) {
    const rawJsonExplanation = [
      jsonObj.explanation,
      jsonObj.answer,
      jsonObj.response,
      jsonObj.summary,
      jsonObj.guidance,
      jsonObj.description,
    ]
      .map((v) => (typeof v === 'string' ? v.trim() : ''))
      .find((v) => v.length > 0 && !/^(?:[a-z]+gotchi\s+)?defensive\s+answer$/i.test(v));

    const checklistArr =
      Array.isArray(jsonObj.safetyChecklist) && jsonObj.safetyChecklist.length > 0
        ? jsonObj.safetyChecklist.map(String)
        : defaultChecklist;

    const codeStr =
      typeof jsonObj.code === 'string'
        ? jsonObj.code
        : jsonObj.code !== undefined
        ? JSON.stringify(jsonObj.code, null, 2)
        : '';

    const synthesizedExplanation =
      rawJsonExplanation ||
      (checklistArr.length > 0
        ? checklistArr.join(' ')
        : `Generated locally via ${opts.engineLabel || 'local AI'} (zero cloud traffic).`);

    const rawTitle = String(jsonObj.title || fallbackTitle).trim();
    const safeTitle =
      rawTitle && !/^(?:[a-z]+gotchi\s+)?defensive\s+answer$/i.test(rawTitle)
        ? rawTitle
        : fallbackTitle;

    return {
      title: safeTitle,
      shell: String(jsonObj.shell || fallbackShell).trim(),
      explanation: synthesizedExplanation,
      code: codeStr,
      safetyChecklist: checklistArr,
      parseMode: 'json',
    };
  }

  // 2. Forgiving Markdown / Fenced Code Block Extractor
  const codeBlocks: Array<{ lang: string; body: string; fullMatch: string }> = [];
  for (const match of cleaned.matchAll(/```([a-zA-Z0-9_-]*)\s*\n([\s\S]*?)```/g)) {
    const body = match[2].trim();
    if (body) {
      codeBlocks.push({
        lang: match[1] || '',
        body,
        fullMatch: match[0],
      });
    }
  }

  // Extract optional structured headings (Title:, Shell:, Explanation:, Safety Checklist:)
  const titleMatch = cleaned.match(/^(?:\*\*|#{1,3}\s*)?Title(?:\*\*)?:\s*(.+)$/im);
  const shellMatch = cleaned.match(/^(?:\*\*|#{1,3}\s*)?Shell(?:\*\*)?:\s*(.+)$/im);
  const explanationMatch = cleaned.match(
    /^(?:\*\*|#{1,3}\s*)?(?:Explanation|Answer|Response|Summary|Analysis)(?:\*\*)?:\s*([\s\S]*?)(?=\n(?:\*\*|#{1,3}\s*)?(?:Code|Script|Commands?|Safety Checklist|Checklist|Verification)(?:\*\*)?:|\n```|(?![\s\S]))/im
  );
  const checklistSectionMatch = cleaned.match(
    /^(?:\*\*|#{1,3}\s*)?(?:Safety Checklist|Checklist|Verification)(?:\*\*)?:\s*([\s\S]*?)(?=\n(?:\*\*|#{1,3}\s*)?(?:Code|Script|Commands?)(?:\*\*)?:|\n```|(?![\s\S]))/im
  );

  const extractedChecklist = checklistSectionMatch
    ? checklistSectionMatch[1]
        .split('\n')
        .map((line) => line.replace(/^\s*[-*•\d.)]+\s*/, '').trim())
        .filter(Boolean)
        .slice(0, 6)
    : [];

  if (codeBlocks.length > 0) {
    const primaryBlock = codeBlocks[0];
    let prose = cleaned;
    for (const block of codeBlocks) {
      prose = prose.replace(block.fullMatch, '');
    }
    if (titleMatch) prose = prose.replace(titleMatch[0], '');
    if (shellMatch) prose = prose.replace(shellMatch[0], '');
    if (checklistSectionMatch) prose = prose.replace(checklistSectionMatch[0], '');
    prose = prose
      .replace(/^(?:\*\*|#{1,3}\s*)?(?:Explanation|Answer|Response|Summary|Code|Script|Commands?)(?:\*\*)?:\s*/gim, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const firstHeading = cleaned.match(/^#{1,3}\s+(.+)$/m)?.[1]?.trim();
    return {
      title: (titleMatch?.[1] || firstHeading || fallbackTitle).trim(),
      shell: shellMatch?.[1]?.trim() || inferShellFromFenceLang(primaryBlock.lang, fallbackShell),
      explanation:
        (explanationMatch?.[1] || prose).trim() ||
        `Parsed from ${opts.engineLabel || 'local AI'} plain-text response (zero cloud traffic).`,
      code: codeBlocks.map((b) => b.body).join('\n\n'),
      safetyChecklist: extractedChecklist.length > 0 ? extractedChecklist : defaultChecklist,
      parseMode: 'fenced-plaintext',
    };
  }

  // 3. Structured Plain-Text without markdown fences (Title: / Explanation: / Code:)
  const codeSectionMatch = cleaned.match(
    /^(?:\*\*|#{1,3}\s*)?(?:Code|Script|Commands?)(?:\*\*)?:\s*\n?([\s\S]*?)(?=\n(?:\*\*|#{1,3}\s*)?(?:Safety Checklist|Checklist|Verification)(?:\*\*)?:|(?![\s\S]))/im
  );
  if (titleMatch || explanationMatch || codeSectionMatch) {
    const explanationText = (
      explanationMatch?.[1] ||
      cleaned
        .replace(titleMatch?.[0] || '', '')
        .replace(shellMatch?.[0] || '', '')
        .replace(codeSectionMatch?.[0] || '', '')
        .replace(checklistSectionMatch?.[0] || '', '')
    ).trim();

    return {
      title: (titleMatch?.[1] || fallbackTitle).trim(),
      shell: shellMatch?.[1]?.trim() || fallbackShell,
      explanation:
        explanationText ||
        cleaned ||
        `Parsed from ${opts.engineLabel || 'local AI'} plain-text response (zero cloud traffic).`,
      code: (codeSectionMatch?.[1] || '').trim(),
      safetyChecklist: extractedChecklist.length > 0 ? extractedChecklist : defaultChecklist,
      parseMode: 'structured-plaintext',
    };
  }

  // 4. Raw Unstructured Plain-Text fallback (preserve full written explanation)
  const lines = cleaned.split('\n');
  const commandLines = lines.filter((line) =>
    /^(?:\s*(?:#|\$|Get-|Set-|nmap\b|tshark\b|nmcli\b|iw\b|ss\b|ip\b|curl\b|sudo\b|ollama\b|ufw\b|netsh\b|python3?\b))/i.test(
      line
    )
  );
  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0] || cleaned;
  const derivedTitle =
    firstSentence.length <= 72 && !firstSentence.includes('\n')
      ? firstSentence.replace(/^[#*\s-]+/, '').trim()
      : fallbackTitle;

  return {
    title: derivedTitle || fallbackTitle,
    shell: commandLines.length > 0 ? fallbackShell : 'Guide',
    explanation: cleaned,
    code: commandLines.length > 0 ? commandLines.join('\n') : '',
    safetyChecklist: extractedChecklist.length > 0 ? extractedChecklist : defaultChecklist,
    parseMode: 'raw-plaintext',
  };
}



