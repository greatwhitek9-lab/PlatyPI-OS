/**
 * PlatyPi OS — Standalone Raspberry Pi 5 Executable Application Framework
 *
 * Pure, deterministic generators for:
 *  1. `platypi-pi5`: Ready-to-run single-file standalone executable for Raspberry Pi 5 (ARM64)
 *     embedding the compiled dashboard UI + zero-dependency Node HTTP/telemetry runtime.
 *  2. `platypi-pi5-runtime.mjs`: Lightweight, low-memory Pi 5 application server with real
 *     Linux /proc & /sys thermal, CPU, RAM, and network telemetry.
 *  3. `sea-config.json` + `build-pi5-sea-binary.sh`: Node 22 Single-Executable Application (SEA)
 *     native aarch64 ELF compiler kit.
 *  4. `platypi-standalone.service`: Cortex-A76 tuned systemd daemon unit.
 */

import {
  collectUniqueProbeBinaries,
  PLATYPI_TOOL_CATALOG,
} from './platypiToolsAndA11y.ts';

export type Pi5RuntimeProfileId = 'balanced' | 'performance' | 'eco';

export interface Pi5RuntimeProfileSpec {
  id: Pi5RuntimeProfileId;
  label: string;
  shortLabel: string;
  avatarFpsCap: number;
  nodeHeapMb: number;
  telemetryPollMs: number;
  summary: string;
  recommendedFor: string;
}

export interface Pi5RuntimeTelemetrySnapshot {
  platform: string;
  arch: string;
  isPi5Hardware: boolean;
  boardModel: string;
  cpuCores: number;
  cpuLoadPercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  memoryUsagePercent: number;
  cpuTempC: number | null;
  uptimeSec: number;
  bindUrls: string[];
  discoveriesCount: number;
  executableVersion: string;
  recommendedProfile: Pi5RuntimeProfileId;
  sampledAtIso: string;
}

export const PI5_RUNTIME_PROFILE_STORAGE_KEY = 'platypi_pi5_runtime_profile_v1';

export const PI5_RUNTIME_PROFILES: Record<Pi5RuntimeProfileId, Pi5RuntimeProfileSpec> = {
  balanced: {
    id: 'balanced',
    label: 'Pi 5 Balanced (30 FPS)',
    shortLabel: 'Balanced · 30 FPS',
    avatarFpsCap: 30,
    nodeHeapMb: 512,
    telemetryPollMs: 4000,
    summary: 'Silky dynamic Gotchi avatars with low Cortex-A76 thermal load and crisp touch response.',
    recommendedFor: 'Raspberry Pi 5 (4 / 8 / 16 GB) daily field & Touch Display 2 use',
  },
  performance: {
    id: 'performance',
    label: 'Pi 5 Performance (60 FPS)',
    shortLabel: 'Smooth · 60 FPS',
    avatarFpsCap: 60,
    nodeHeapMb: 768,
    telemetryPollMs: 2500,
    summary: 'Full 60 FPS dynamic avatar motion and rapid hardware telemetry refresh on active-cooled Pi 5.',
    recommendedFor: 'Active-cooled Pi 5 (8 / 16 GB) on PCIe NVMe HAT+',
  },
  eco: {
    id: 'eco',
    label: 'Pi 5 Thermal Eco (15 FPS)',
    shortLabel: 'Eco · 15 FPS',
    avatarFpsCap: 15,
    nodeHeapMb: 384,
    telemetryPollMs: 8000,
    summary: 'Battery-saving cadence that trims CPU/GPU draw for long passive field sessions.',
    recommendedFor: 'Battery-powered 4 GB Pi 5 pocket nodes or warm enclosures',
  },
};

export const PI5_RUNTIME_PROFILE_ORDER: Pi5RuntimeProfileId[] = [
  'balanced',
  'performance',
  'eco',
];

export function normalizePi5RuntimeProfile(raw: unknown): Pi5RuntimeProfileId {
  if (raw === 'performance' || raw === 'eco' || raw === 'balanced') {
    return raw;
  }
  return 'balanced';
}

export function recommendPi5ProfileFromHardware(
  totalMemMb: number,
  cpuTempC: number | null
): Pi5RuntimeProfileId {
  if (cpuTempC !== null && cpuTempC >= 74) return 'eco';
  if (totalMemMb > 0 && totalMemMb <= 4400) return 'eco';
  if (totalMemMb >= 14000 && (cpuTempC === null || cpuTempC < 65)) return 'performance';
  return 'balanced';
}

export function formatPi5LaunchCommand(options: {
  profile: Pi5RuntimeProfileId;
  port?: number;
  kiosk?: boolean;
}): string {
  const port = Number.isFinite(options.port) && (options.port ?? 0) > 0 ? Math.round(options.port!) : 3000;
  const parts = ['./platypi-pi5', `--profile ${options.profile}`, `--port ${port}`];
  if (options.kiosk) {
    parts.push('--kiosk');
  }
  return parts.join(' ');
}

export function generatePi5StandaloneRuntimeMjs(options: {
  versionName: string;
  defaultPort?: number;
}): string {
  const port = options.defaultPort ?? 3000;
  return `#!/usr/bin/env node
/**
 * PlatyPi Standalone Application Framework Runtime (Raspberry Pi 5 ARM64)
 * Version: ${options.versionName}
 * Zero external runtime dependencies — uses only Node.js built-in modules.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PLATYPI_PORT || process.env.PORT || ${port});
const HOST = process.env.PLATYPI_HOST || '0.0.0.0';
const PROFILE = process.env.PLATYPI_PROFILE || 'balanced';
const DIST_DIR = process.env.PLATYPI_DIST_DIR || path.resolve(__dirname, 'dist');
const DATA_DIR =
  process.env.PLATYPI_DATA_DIR ||
  path.join(os.homedir(), '.local', 'share', 'platypi');
const DISCOVERIES_DIR = path.join(DATA_DIR, 'Discoveries');

fs.mkdirSync(DISCOVERIES_DIR, { recursive: true });

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function readPiBoardModel() {
  try {
    const raw = fs.readFileSync('/proc/device-tree/model', 'utf8').replace(/\\0/g, '').trim();
    if (raw) return raw;
  } catch {}
  return os.platform() + ' ' + os.arch();
}

function readCpuTempC() {
  try {
    const raw = fs.readFileSync('/sys/class/thermal/thermal_zone0/temp', 'utf8').trim();
    const milli = Number(raw);
    if (Number.isFinite(milli) && milli > 0) {
      return Number((milli / 1000).toFixed(1));
    }
  } catch {}
  return null;
}

function listBindUrls() {
  const urls = ['http://127.0.0.1:' + PORT];
  const ifaces = os.networkInterfaces();
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const addr of entries) {
      if (addr.family === 'IPv4' && !addr.internal) {
        urls.push('http://' + addr.address + ':' + PORT);
      }
    }
  }
  return Array.from(new Set(urls));
}

function samplePi5Telemetry() {
  const cpus = os.cpus();
  const cores = Math.max(1, cpus.length);
  const load1m = os.loadavg()[0] || 0;
  const cpuLoadPercent = Math.min(100, Math.max(1, Math.round((load1m / cores) * 100)));
  const totalMb = Math.round(os.totalmem() / (1024 * 1024));
  const freeMb = Math.round(os.freemem() / (1024 * 1024));
  const usedMb = Math.max(0, totalMb - freeMb);
  const boardModel = readPiBoardModel();
  const cpuTempC = readCpuTempC();
  const isPi5Hardware = /raspberry pi 5/i.test(boardModel);
  let discoveriesCount = 0;
  try {
    discoveriesCount = fs.readdirSync(DISCOVERIES_DIR).length;
  } catch {}

  let recommendedProfile = 'balanced';
  if (cpuTempC !== null && cpuTempC >= 74) recommendedProfile = 'eco';
  else if (totalMb <= 4400) recommendedProfile = 'eco';
  else if (totalMb >= 14000) recommendedProfile = 'performance';

  return {
    platform: os.platform(),
    arch: os.arch(),
    isPi5Hardware,
    boardModel,
    cpuCores: cores,
    cpuLoadPercent,
    memoryUsedMb: usedMb,
    memoryTotalMb: totalMb,
    memoryUsagePercent: totalMb > 0 ? Math.round((usedMb / totalMb) * 100) : 0,
    cpuTempC,
    uptimeSec: Math.round(os.uptime()),
    bindUrls: listBindUrls(),
    discoveriesCount,
    executableVersion: '${options.versionName}',
    recommendedProfile,
    sampledAtIso: new Date().toISOString(),
  };
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function serveStaticFile(req, res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const raw = fs.readFileSync(filePath);
  const compressible = /text|javascript|json|svg|manifest/.test(contentType) && raw.length > 1024;
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  const isAsset = filePath.includes(path.sep + 'assets' + path.sep);
  const headers = {
    'Content-Type': contentType,
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  };

  if (compressible && acceptEnc.includes('gzip')) {
    headers['Content-Encoding'] = 'gzip';
    res.writeHead(200, headers);
    res.end(zlib.gzipSync(raw));
    return;
  }
  res.writeHead(200, headers);
  res.end(raw);
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || '/', 'http://127.0.0.1:' + PORT);
  const pathname = decodeURIComponent(urlObj.pathname);

  if (pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      app: 'PlatyPi Standalone Pi 5 Framework',
      version: '${options.versionName}',
      profile: PROFILE,
      uptimeSec: Math.round(process.uptime()),
    });
  }

  if (pathname === '/api/pi5-runtime/telemetry') {
    return sendJson(res, 200, samplePi5Telemetry());
  }

  if (pathname === '/api/tools/catalog') {
    const pathDirs = (process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin')
      .split(path.delimiter)
      .filter(Boolean);
    const allowlist = ${JSON.stringify(collectUniqueProbeBinaries(PLATYPI_TOOL_CATALOG))};
    const toolDefs = ${JSON.stringify(
      PLATYPI_TOOL_CATALOG.map((t) => ({ id: t.id, probeBinaries: t.probeBinaries }))
    )};
    const binaries = {};
    let binariesDetected = 0;
    for (const bin of allowlist) {
      let resolvedPath = null;
      for (const dir of pathDirs) {
        const candidate = path.join(dir, bin);
        try {
          const st = fs.statSync(candidate);
          if (st.isFile()) {
            fs.accessSync(candidate, fs.constants.X_OK);
            resolvedPath = candidate;
            break;
          }
        } catch {}
      }
      const installed = Boolean(resolvedPath);
      if (installed) binariesDetected += 1;
      binaries[bin] = { binary: bin, installed, resolvedPath, versionHint: null };
    }
    const toolStatus = {};
    let hostReadyCount = 0;
    let webReadyCount = 0;
    let installOnPi5Count = 0;
    for (const tool of toolDefs) {
      if (tool.probeBinaries.length === 0) {
        toolStatus[tool.id] = { toolId: tool.id, hostStatus: 'web-ready', installedBinaries: [], missingBinaries: [] };
        webReadyCount += 1;
        continue;
      }
      const installedBinaries = tool.probeBinaries.filter((b) => binaries[b] && binaries[b].installed);
      const missingBinaries = tool.probeBinaries.filter((b) => !(binaries[b] && binaries[b].installed));
      const hostStatus = installedBinaries.length > 0 ? 'host-ready' : 'install-on-pi5';
      toolStatus[tool.id] = { toolId: tool.id, hostStatus, installedBinaries, missingBinaries };
      if (hostStatus === 'host-ready') hostReadyCount += 1;
      else installOnPi5Count += 1;
    }
    return sendJson(res, 200, {
      checkedAt: new Date().toISOString(),
      platform: os.platform(),
      arch: os.arch(),
      summary: {
        totalTools: toolDefs.length,
        hostReadyCount,
        webReadyCount,
        installOnPi5Count,
        binariesChecked: allowlist.length,
        binariesDetected,
      },
      binaries,
      toolStatus,
    });
  }

  const candidate = path.resolve(DIST_DIR, pathname === '/' ? 'index.html' : pathname.replace(/^\\/+/, ''));
  if (candidate.startsWith(DIST_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return serveStaticFile(req, res, candidate);
  }

  const indexPath = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexPath)) {
    return serveStaticFile(req, res, indexPath);
  }
  return sendJson(res, 404, { ok: false, error: 'Compiled dashboard dist/index.html not found.' });
});

server.keepAliveTimeout = 61000;
server.listen(PORT, HOST, () => {
  const t = samplePi5Telemetry();
  console.log('[PlatyPi Pi 5 Standalone] Running on ' + t.boardModel + ' (' + t.arch + ', profile=' + PROFILE + ')');
  for (const url of t.bindUrls) {
    console.log('  -> Dashboard URL: ' + url);
  }
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close(() => process.exit(0));
  });
}
`;
}

export function generatePi5StandaloneSystemdUnit(options: {
  installPath?: string;
  port?: number;
  profile?: Pi5RuntimeProfileId;
}): string {
  const binPath = options.installPath || '/usr/local/bin/platypi-pi5';
  const port = options.port ?? 3000;
  const profile = options.profile ?? 'balanced';
  const spec = PI5_RUNTIME_PROFILES[profile];
  return `[Unit]
Description=PlatyPi Standalone Application Framework (Raspberry Pi 5 ARM64)
After=network-online.target systemd-udev-settle.service
Wants=network-online.target

[Service]
Type=simple
ExecStart=${binPath} --port ${port} --profile ${profile}
Restart=on-failure
RestartSec=3
Environment=NODE_ENV=production
Environment=PLATYPI_PORT=${port}
Environment=PLATYPI_PROFILE=${profile}
Environment=NODE_OPTIONS=--max-old-space-size=${spec.nodeHeapMb}
MemoryMax=${Math.round(spec.nodeHeapMb * 1.4)}M
CPUWeight=120
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=%h/.local/share/platypi %h/.cache

[Install]
WantedBy=multi-user.target
`;
}

export function generatePi5SeaConfigJson(): string {
  return JSON.stringify(
    {
      main: './platypi-pi5-runtime.mjs',
      output: './dist-sea/platypi-sea.blob',
      disableExperimentalSEAWarning: true,
      useSnapshot: false,
      useCodeCache: true,
    },
    null,
    2
  );
}

export function generatePi5SeaBuildScriptSh(versionName: string): string {
  return `#!/usr/bin/env bash
# Build native Raspberry Pi 5 (aarch64 ELF) Single-Executable Application binary via Node 22 SEA
set -euo pipefail

APP_VERSION="${versionName}"
OUT_BIN="platypi-pi5-arm64"

if ! command -v node >/dev/null 2>&1; then
  echo "[!] Node.js 22+ ARM64 is required to compile the native ELF SEA binary."
  exit 1
fi

echo "[PlatyPi Pi 5 SEA] Generating SEA blob (v\${APP_VERSION})..."
mkdir -p dist-sea
node --experimental-sea-config sea-config.json

echo "[PlatyPi Pi 5 SEA] Cloning host ARM64 Node binary -> ./\${OUT_BIN}"
cp "$(command -v node)" "./\${OUT_BIN}"
chmod +x "./\${OUT_BIN}"

echo "[PlatyPi Pi 5 SEA] Injecting compiled PlatyPi framework blob via postject..."
npx --yes postject "./\${OUT_BIN}" NODE_SEA_BLOB ./dist-sea/platypi-sea.blob \\
  --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2

chmod +x "./\${OUT_BIN}"
echo "[OK] Native Pi 5 ARM64 executable ready: ./\${OUT_BIN}"
echo "     Run with: ./\${OUT_BIN} (serves dashboard + live Gotchi avatars on port 3000)"
`;
}

export function generatePi5SingleFileExecutable(options: {
  versionName: string;
  payloadSha256: string;
  payloadBase64: string;
}): string {
  const shortHash = options.payloadSha256.slice(0, 12);
  return `#!/usr/bin/env bash
# ==============================================================================
# PlatyPi Standalone Executable Framework for Raspberry Pi 5 (ARM64 / Linux)
# Version: ${options.versionName}
# Payload SHA-256: ${options.payloadSha256}
#
# Usage:
#   chmod +x ./platypi-pi5
#   ./platypi-pi5                           # Start Pi 5 dashboard on port 3000
#   ./platypi-pi5 --profile eco --port 3000 # Battery-saving 15 FPS Gotchi mode
#   ./platypi-pi5 --kiosk                   # Launch hardware-accelerated Wayland kiosk
#   ./platypi-pi5 --install-service         # Install & start systemd background service
# ==============================================================================
set -euo pipefail

PLATYPI_VERSION="${options.versionName}"
PAYLOAD_SHA256="${options.payloadSha256}"
CACHE_ROOT="\${XDG_CACHE_HOME:-\$HOME/.cache}/platypi-pi5-${shortHash}"
PORT="\${PLATYPI_PORT:-3000}"
HOST="\${PLATYPI_HOST:-0.0.0.0}"
PROFILE="\${PLATYPI_PROFILE:-balanced}"
LAUNCH_KIOSK="0"
INSTALL_SERVICE="0"
SHOW_STATUS="0"

while [[ \$# -gt 0 ]]; do
  case "\$1" in
    --port) PORT="\$2"; shift 2 ;;
    --host) HOST="\$2"; shift 2 ;;
    --profile) PROFILE="\$2"; shift 2 ;;
    --kiosk) LAUNCH_KIOSK="1"; shift ;;
    --install-service) INSTALL_SERVICE="1"; shift ;;
    --status) SHOW_STATUS="1"; shift ;;
    --version|-v) echo "platypi-pi5 v\${PLATYPI_VERSION} (sha256:\${PAYLOAD_SHA256:0:12})"; exit 0 ;;
    --help|-h)
      echo "PlatyPi Standalone Executable for Raspberry Pi 5 (v\${PLATYPI_VERSION})"
      echo "Flags: --port <3000> --host <0.0.0.0> --profile <balanced|performance|eco> --kiosk --install-service --status"
      exit 0
      ;;
    *) echo "[!] Unknown option: \$1"; exit 1 ;;
  esac
done

case "\$PROFILE" in
  eco) HEAP_MB=384 ;;
  performance) HEAP_MB=768 ;;
  *) PROFILE="balanced"; HEAP_MB=512 ;;
esac

if [[ "\$SHOW_STATUS" == "1" ]]; then
  curl -sf "http://127.0.0.1:\${PORT}/api/pi5-runtime/telemetry" || echo '{"ok":false,"status":"stopped"}'
  exit 0
fi

if [[ "\$INSTALL_SERVICE" == "1" ]]; then
  SELF_ABS="$(cd "$(dirname "\$0")" && pwd)/$(basename "\$0")"
  sudo cp "\$SELF_ABS" /usr/local/bin/platypi-pi5
  sudo chmod +x /usr/local/bin/platypi-pi5
  sudo tee /etc/systemd/system/platypi-standalone.service >/dev/null <<EOF
[Unit]
Description=PlatyPi Standalone Application Framework (Raspberry Pi 5)
After=network-online.target

[Service]
Type=simple
ExecStart=/usr/local/bin/platypi-pi5 --port \${PORT} --profile \${PROFILE}
Restart=on-failure
RestartSec=3
Environment=NODE_OPTIONS=--max-old-space-size=\${HEAP_MB}

[Install]
WantedBy=multi-user.target
EOF
  sudo systemctl daemon-reload
  sudo systemctl enable --now platypi-standalone.service
  echo "[OK] Installed & started platypi-standalone.service on port \${PORT} (profile=\${PROFILE})"
  exit 0
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[!] Node.js 20+ ARM64 is required on Raspberry Pi 5. Install once with:"
  echo "    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs"
  exit 1
fi

extract_payload() {
  mkdir -p "\$CACHE_ROOT"
  local marker="\$CACHE_ROOT/.verified-\${PAYLOAD_SHA256}"
  if [[ -f "\$marker" && -f "\$CACHE_ROOT/platypi-pi5-runtime.mjs" ]]; then
    return 0
  fi
  echo "[PlatyPi Pi 5] Extracting verified standalone runtime (\${PAYLOAD_SHA256:0:12})..."
  local payload_line
  payload_line=$(awk '/^__PLATYPI_PAYLOAD_BEGIN__\$/ { print NR + 1; exit 0 }' "\$0")
  tail -n +"$payload_line" "\$0" | base64 -d > "\$CACHE_ROOT/payload.zip"
  if command -v sha256sum >/dev/null 2>&1; then
    local actual_sha
    actual_sha=$(sha256sum "\$CACHE_ROOT/payload.zip" | awk '{print \$1}')
    if [[ "\$actual_sha" != "\$PAYLOAD_SHA256" ]]; then
      echo "[!] Integrity mismatch on embedded payload. Re-download platypi-pi5."
      exit 1
    fi
  fi
  if command -v unzip >/dev/null 2>&1; then
    unzip -qo "\$CACHE_ROOT/payload.zip" -d "\$CACHE_ROOT"
  else
    python3 -m zipfile -e "\$CACHE_ROOT/payload.zip" "\$CACHE_ROOT"
  fi
  rm -f "\$CACHE_ROOT/payload.zip"
  touch "\$marker"
}

extract_payload

export PLATYPI_PORT="\$PORT"
export PLATYPI_HOST="\$HOST"
export PLATYPI_PROFILE="\$PROFILE"
export PLATYPI_DIST_DIR="\$CACHE_ROOT/dist"
export NODE_OPTIONS="--max-old-space-size=\${HEAP_MB}"

if [[ "\$LAUNCH_KIOSK" == "1" ]]; then
  node "\$CACHE_ROOT/platypi-pi5-runtime.mjs" &
  SERVER_PID=\$!
  trap 'kill \$SERVER_PID 2>/dev/null || true' EXIT
  for _ in \$(seq 1 30); do
    curl -sf "http://127.0.0.1:\${PORT}/api/health" >/dev/null && break
    sleep 0.3
  done
  KIOSK_URL="http://127.0.0.1:\${PORT}/?autostart=1&touch=1"
  if command -v chromium >/dev/null 2>&1; then
    chromium --kiosk --noerrdialogs --disable-infobars --enable-features=UseOzonePlatform --ozone-platform=wayland "\$KIOSK_URL"
  elif command -v chromium-browser >/dev/null 2>&1; then
    chromium-browser --kiosk --noerrdialogs --disable-infobars "\$KIOSK_URL"
  else
    echo "[PlatyPi Pi 5] Chromium not found; open \$KIOSK_URL in any browser."
    wait \$SERVER_PID
  fi
else
  exec node "\$CACHE_ROOT/platypi-pi5-runtime.mjs"
fi
exit 0
__PLATYPI_PAYLOAD_BEGIN__
${options.payloadBase64}
`;
}
