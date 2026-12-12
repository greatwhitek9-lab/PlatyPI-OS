/**
 * PlatyPi OS — Wireshark & Npcap Integration Logic
 *
 * Provides strictly read-only defensive display filter validation,
 * live `tshark -D` interface parsing, `tshark` summary packet parsing,
 * curated defensive filter presets, and official one-click OS installer
 * scripts for Windows (Wireshark + Npcap) and Raspberry Pi 5 / Debian Linux.
 */

export interface WiresharkInterface {
  index: string;
  device: string;
  friendlyName: string;
  isLoopback: boolean;
  isWireless: boolean;
}

export interface WiresharkCapturedPacket {
  number: number;
  timeSec: string;
  source: string;
  destination: string;
  protocol: string;
  lengthBytes: number;
  info: string;
}

export interface WiresharkStatusResponse {
  ok: boolean;
  platform: string;
  wiresharkInstalled: boolean;
  wiresharkPath: string | null;
  tsharkInstalled: boolean;
  tsharkPath: string | null;
  tsharkVersion: string | null;
  dumpcapInstalled: boolean;
  dumpcapPath: string | null;
  npcapInstalled: boolean;
  npcapServiceState: string;
  driverLabel: string;
  readyForLiveCapture: boolean;
  note: string;
}

export interface WiresharkFilterPreset {
  id: string;
  label: string;
  category: 'TLS & Privacy' | 'DNS Hygiene' | 'Wi-Fi' | 'BLE' | 'LAN Diagnostics';
  filter: string;
  description: string;
}

export interface DisplayFilterValidationResult {
  valid: boolean;
  sanitized: string;
  error: string | null;
}

export interface CaptureParamsValidationResult {
  valid: boolean;
  interfaceId: string;
  durationSec: number;
  packetLimit: number;
  displayFilter: string;
  errors: string[];
}

export const WIRESHARK_FILTER_PRESETS: WiresharkFilterPreset[] = [
  {
    id: 'tls-sni',
    label: 'TLS 1.3 / SNI Audit',
    category: 'TLS & Privacy',
    filter: 'tls.handshake.type == 1',
    description: 'Inspect outbound TLS ClientHello handshakes and Server Name Indication (SNI) domains.',
  },
  {
    id: 'dns-hygiene',
    label: 'DNS Queries & Responses',
    category: 'DNS Hygiene',
    filter: 'dns && !mdns',
    description: 'Check whether local traffic leaks plaintext UDP/53 DNS instead of DoH/DoT.',
  },
  {
    id: 'wifi-beacons',
    label: 'Wi-Fi Beacons & Probes',
    category: 'Wi-Fi',
    filter: 'wlan.fc.type == 0',
    description: 'Read-only 802.11 management frames (beacons, probe responses, RSN/WPA3 capabilities).',
  },
  {
    id: 'ble-att',
    label: 'BLE ATT & GATT Traffic',
    category: 'BLE',
    filter: 'btatt || bthci_evt',
    description: 'Study Bluetooth Low Energy ATT reads/writes and HCI controller events.',
  },
  {
    id: 'http-cleartext',
    label: 'Cleartext HTTP Check',
    category: 'TLS & Privacy',
    filter: 'http.request || http.response',
    description: 'Flag unencrypted HTTP requests on your own workstation so endpoints can migrate to HTTPS.',
  },
  {
    id: 'arp-dhcp',
    label: 'ARP & DHCP Diagnostics',
    category: 'LAN Diagnostics',
    filter: 'arp || dhcp',
    description: 'Troubleshoot local IP leases, default gateway resolution, and LAN connectivity.',
  },
  {
    id: 'captive-portal',
    label: 'Captive Portal Wi-Fi',
    category: 'Wi-Fi',
    filter: 'http.response.code == 302 || dns.qry.name contains "captive" || dhcp',
    description: 'Watch read-only HTTP 302 login redirects, captive-portal DNS probes, and DHCP leases on public Wi-Fi.',
  },
];

const SAFE_DISPLAY_FILTER_RX = /^[a-zA-Z0-9._:=!<>&|() "'\/-]{0,160}$/;
const SAFE_INTERFACE_ID_RX = /^[a-zA-Z0-9._:{}\\\/-]{1,80}$/;

/**
 * Validates a Wireshark display filter string for safe non-shell passing to `tshark -Y`.
 * Blocks shell metacharacters, newlines, control chars, leading option dashes, and oversized strings.
 */
export function validateWiresharkDisplayFilter(raw: string | undefined | null): DisplayFilterValidationResult {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { valid: true, sanitized: '', error: null };
  }
  if (trimmed.length > 160) {
    return {
      valid: false,
      sanitized: '',
      error: 'Display filter must be 160 characters or fewer.',
    };
  }
  if (/[\r\n\t\0;`$<>\\]/.test(trimmed)) {
    return {
      valid: false,
      sanitized: '',
      error: 'Display filter contains disallowed control or shell characters.',
    };
  }
  if (trimmed.startsWith('-')) {
    return {
      valid: false,
      sanitized: '',
      error: 'Display filter cannot begin with a hyphen (-).',
    };
  }
  if (!SAFE_DISPLAY_FILTER_RX.test(trimmed)) {
    return {
      valid: false,
      sanitized: '',
      error: 'Display filter contains unsupported characters. Use standard Wireshark field syntax (e.g. dns && !mdns).',
    };
  }
  return { valid: true, sanitized: trimmed, error: null };
}

/**
 * Strictly validates read-only `tshark` capture parameters before spawning `execFile`.
 */
export function validateCaptureParams(input: {
  interfaceId?: unknown;
  durationSec?: unknown;
  packetLimit?: unknown;
  displayFilter?: unknown;
}): CaptureParamsValidationResult {
  const errors: string[] = [];
  const rawIface = String(input.interfaceId ?? '').trim();

  if (!rawIface) {
    errors.push('Select a capture interface first (run Probe Interfaces).');
  } else if (rawIface.startsWith('-') || !SAFE_INTERFACE_ID_RX.test(rawIface)) {
    errors.push('Invalid capture interface identifier.');
  }

  const rawDuration = Number(input.durationSec ?? 5);
  const durationSec = Number.isFinite(rawDuration)
    ? Math.max(1, Math.min(15, Math.round(rawDuration)))
    : 5;

  const rawLimit = Number(input.packetLimit ?? 25);
  const packetLimit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(50, Math.round(rawLimit)))
    : 25;

  const filterCheck = validateWiresharkDisplayFilter(
    typeof input.displayFilter === 'string' ? input.displayFilter : ''
  );
  if (!filterCheck.valid && filterCheck.error) {
    errors.push(filterCheck.error);
  }

  return {
    valid: errors.length === 0,
    interfaceId: rawIface,
    durationSec,
    packetLimit,
    displayFilter: filterCheck.sanitized,
    errors,
  };
}

/**
 * Parses live `tshark -D` output across Windows (Npcap `\Device\NPF_{...}`) and Linux/Pi 5 (`eth0`, `wlan0`, `lo`).
 */
export function parseTsharkInterfaces(stdout: string): WiresharkInterface[] {
  const interfaces: WiresharkInterface[] = [];
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    // Standard format: "1. \Device\NPF_{GUID} (Wi-Fi)" or "2. eth0" or "3. any (Pseudo-device that captures on all interfaces)"
    const match = line.match(/^(\d+)\.\s+([^\s(]+)(?:\s+\((.+)\))?$/);
    if (!match) continue;
    const index = match[1];
    const device = match[2].trim();
    const friendlyName = (match[3] ?? device).trim();
    const combined = `${device} ${friendlyName}`.toLowerCase();
    const isLoopback = /\b(?:lo|loopback|npf_loopback)\b/i.test(combined);
    const isWireless = /\b(?:wi-?fi|wlan|wlp|wireless|802\.11|monitor|airpcap)\b/i.test(combined);
    interfaces.push({
      index,
      device,
      friendlyName,
      isLoopback,
      isWireless,
    });
  }
  return interfaces;
}

/**
 * Parses `tshark` tab-delimited fields output:
 *   -T fields -e frame.number -e frame.time_relative -e _ws.col.Source -e _ws.col.Destination -e _ws.col.Protocol -e frame.len -e _ws.col.Info
 * Also gracefully parses standard one-line tshark summary rows as a fallback.
 */
export function parseTsharkSummaryOutput(stdout: string): WiresharkCapturedPacket[] {
  const packets: WiresharkCapturedPacket[] = [];
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.includes('\t')) {
      const cols = line.split('\t');
      if (cols.length >= 6) {
        const num = Number.parseInt(cols[0].trim(), 10);
        const timeSec = cols[1].trim() || '0.000000';
        const source = cols[2].trim() || 'Unknown';
        const destination = cols[3].trim() || 'Unknown';
        const protocol = cols[4].trim() || 'RAW';
        const lengthBytes = Number.parseInt(cols[5].trim(), 10) || 0;
        const info = cols.slice(6).join(' ').trim() || '(no summary)';
        if (Number.isFinite(num) && num > 0) {
          packets.push({
            number: num,
            timeSec,
            source,
            destination,
            protocol,
            lengthBytes,
            info,
          });
          continue;
        }
      }
    }

    // Fallback: default tshark summary format:
    // "  1 0.000000 192.168.1.5 -> 1.1.1.1 DNS 74 Standard query 0x1a2b A example.com"
    const fallback = line.match(
      /^(\d+)\s+([0-9.]+)\s+(\S+)\s+(?:->|→)\s+(\S+)\s+(\S+)\s+(\d+)\s*(.*)$/
    );
    if (fallback) {
      packets.push({
        number: Number.parseInt(fallback[1], 10),
        timeSec: fallback[2],
        source: fallback[3],
        destination: fallback[4],
        protocol: fallback[5],
        lengthBytes: Number.parseInt(fallback[6], 10) || 0,
        info: fallback[7].trim() || '(no summary)',
      });
    }
  }
  return packets;
}

export const INSTALL_WIRESHARK_NPCAP_WIN_BAT = `@echo off
setlocal EnableExtensions EnableDelayedExpansion
title PlatyPi OS — Wireshark & Npcap Windows Installer
cd /d "%~dp0"

REM ============================================================================
REM PlatyPi OS — Official Wireshark & Npcap Setup for Windows 10/11
REM   1. Checks whether Wireshark (GUI + tshark.exe + dumpcap.exe) is installed
REM      or staged in platypi_system\\bin\\win-x64\\.
REM   2. Installs official signed Wireshark via winget (or opens wireshark.org).
REM   3. Checks whether the signed Npcap kernel packet-capture driver is active
REM      (%WINDIR%\\System32\\Npcap\\wpcap.dll & npcap service) and opens the
REM      official Npcap download page (https://npcap.com/#download) if missing.
REM      (Npcap is a signed kernel driver distributed directly by the Nmap Project.)
REM ============================================================================

set "BIN_DIR=%~dp0bin\\win-x64"
set "WS_EXE="
set "TSHARK_EXE="
set "NPCAP_OK=0"

if exist "%ProgramFiles%\\Wireshark\\Wireshark.exe" set "WS_EXE=%ProgramFiles%\\Wireshark\\Wireshark.exe"
if exist "%ProgramFiles%\\Wireshark\\tshark.exe" set "TSHARK_EXE=%ProgramFiles%\\Wireshark\\tshark.exe"
if not defined TSHARK_EXE if exist "%BIN_DIR%\\tshark.exe" set "TSHARK_EXE=%BIN_DIR%\\tshark.exe"

if exist "%WINDIR%\\System32\\Npcap\\wpcap.dll" set "NPCAP_OK=1"

echo ============================================================
echo   PlatyPi OS — Wireshark ^& Npcap Setup ^(Windows^)
echo ============================================================
if defined WS_EXE (
  echo   [OK] Wireshark GUI : %WS_EXE%
) else (
  echo   [--] Wireshark GUI : Not detected yet
)
if defined TSHARK_EXE (
  echo   [OK] tshark CLI    : %TSHARK_EXE%
) else (
  echo   [--] tshark CLI    : Not detected yet
)
if "%NPCAP_OK%"=="1" (
  echo   [OK] Npcap Driver  : Installed ^(%WINDIR%\\System32\\Npcap\\wpcap.dll^)
) else (
  echo   [--] Npcap Driver  : Not detected yet
)
echo ============================================================
echo.

if not defined WS_EXE (
  where winget.exe >nul 2>&1
  if not errorlevel 1 (
    echo [1/2] Installing official Wireshark via Windows Package Manager ^(winget^)...
    winget install --id WiresharkFoundation.Wireshark --exact --accept-source-agreements --accept-package-agreements
  ) else (
    echo [1/2] winget not found. Opening official Wireshark download page...
    start "" "https://www.wireshark.org/download.html"
  )
) else (
  echo [1/2] Wireshark is already installed. Skipping Wireshark download.
)

echo.
if "%NPCAP_OK%"=="0" (
  echo [2/2] Npcap kernel driver is required for live Windows packet capture.
  echo       Opening official Npcap download page ^(https://npcap.com/#download^)...
  echo       Recommended installer options:
  echo         [x] Install Npcap in WinPcap API-compatible Mode
  echo         [x] Support loopback traffic ^("Npcap Loopback Adapter"^)
  echo         [ ] Leave raw 802.11 wireless mode off unless using a supported USB adapter
  start "" "https://npcap.com/#download"
) else (
  echo [2/2] Npcap driver is already installed and ready for PlatyPi.
)

echo.
echo [Done] Return to PlatyPi -> Captures -> click "Probe Host OS" to verify live interfaces.
pause
`;

export const INSTALL_WIRESHARK_PI5_SH = `#!/usr/bin/env bash
# ==============================================================================
# PlatyPi OS — Wireshark & tshark Installer for Raspberry Pi 5 / Debian Linux
# ==============================================================================
# Installs Wireshark GUI, tshark CLI, and libpcap capture support, and grants
# non-root packet capture permissions via the "wireshark" system group so
# PlatyPi can inspect interfaces safely without running the whole app as root.
# ==============================================================================
set -euo pipefail

echo "============================================================"
echo "  PlatyPi OS — Wireshark & tshark Setup (Raspberry Pi 5)"
echo "============================================================"

if ! command -v apt-get >/dev/null 2>&1; then
  echo "[!] apt-get not found. Install 'wireshark' and 'tshark' using your distro package manager."
  exit 1
fi

echo "[1/3] Updating package index and installing wireshark + tshark..."
sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y wireshark tshark libpcap0.8

echo "[2/3] Configuring non-root dumpcap permissions for user '\${USER}'..."
sudo dpkg-reconfigure -f noninteractive wireshark-common || true
sudo groupadd -f wireshark
sudo usermod -aG wireshark "\${USER}"
if command -v dumpcap >/dev/null 2>&1; then
  DUMPCAP_PATH="$(command -v dumpcap)"
  sudo chgrp wireshark "\${DUMPCAP_PATH}"
  sudo chmod 750 "\${DUMPCAP_PATH}"
  sudo setcap cap_net_raw,cap_net_admin=eip "\${DUMPCAP_PATH}" || true
fi

echo "[3/3] Verifying installed versions..."
tshark --version | head -n 1 || true
echo ""
echo "[OK] Wireshark & tshark are installed for PlatyPi!"
echo "     Log out and back in (or run 'newgrp wireshark') for non-root live capture."
`;
