/**
 * Clean 2-Step Portable Flash Drive Architecture:
 *   Root of USB (e.g. E:\):
 *     1-SETUP-PLATYPI.bat  -> Run ONCE: ensures Node.js + compiles permanent native E:\PlatyPi.exe
 *                                with custom cyber-shield icon & Windows taskbar tray control!
 *     PlatyPi.exe          -> Stays on flash drive forever for 1-click launch!
 *     platypi_system\      -> All internal files tucked cleanly out of sight:
 *                                portable-server.mjs, dist/, platypi.ico, PlatyPiLauncher.cs, .env.example
 */

export const PLATYPI_LAUNCHER_CS = `using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Threading;
using System.Windows.Forms;

static class PlatyPiApp
{
    private static Process serverProc = null;
    private static string appUrl = "http://localhost:3000";

    private static bool IsServerAlive(int port)
    {
        try
        {
            HttpWebRequest req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/api/health");
            req.Timeout = 350;
            using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
            {
                return (int)res.StatusCode == 200;
            }
        }
        catch
        {
            return false;
        }
    }

    private static string FindNodeExe(string sysDir)
    {
        string[] candidates = new string[]
        {
            Path.Combine(sysDir, "node", "node.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "nodejs", "node.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "nodejs", "node.exe")
        };
        foreach (string c in candidates)
        {
            if (File.Exists(c)) return c;
        }
        return "node.exe";
    }

    private static void OpenBrowser(string url)
    {
        try
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
        catch
        {
            // Ignore browser launch errors
        }
    }

    private static void StopServer()
    {
        try
        {
            if (serverProc != null && !serverProc.HasExited)
            {
                serverProc.Kill();
            }
        }
        catch
        {
            // Ignore exit race
        }
    }

    [STAThread]
    static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);

        string rootDir = AppDomain.CurrentDomain.BaseDirectory;
        string sysDir = Path.Combine(rootDir, "platypi_system");
        string serverJs = Path.Combine(sysDir, "portable-server.mjs");

        if (!File.Exists(serverJs))
        {
            MessageBox.Show(
                "Could not find platypi_system\\\\portable-server.mjs next to PlatyPi.exe.\\nKeep PlatyPi.exe and the platypi_system folder together on your flash drive.",
                "PlatyPi",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error
            );
            return;
        }

        // If already running, simply open the browser tab immediately
        if (IsServerAlive(3000))
        {
            OpenBrowser(appUrl);
            return;
        }

        string nodeExe = FindNodeExe(sysDir);
        ProcessStartInfo psi = new ProcessStartInfo(nodeExe, "\\"" + serverJs + "\\"");
        psi.WorkingDirectory = sysDir;
        psi.UseShellExecute = false;
        psi.CreateNoWindow = true;
        psi.EnvironmentVariables["NO_OPEN"] = "1";
        psi.EnvironmentVariables["PORT"] = "3000";

        try
        {
            serverProc = Process.Start(psi);
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                "Could not start Node.js (" + ex.Message + ").\\nDouble-click 1-SETUP-PLATYPI.bat once to install portable Node.js onto your flash drive.",
                "PlatyPi",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error
            );
            return;
        }

        // Wait until localhost:3000/api/health responds before launching browser
        bool ready = false;
        for (int i = 0; i < 50; i++)
        {
            if (IsServerAlive(3000))
            {
                ready = true;
                break;
            }
            if (serverProc != null && serverProc.HasExited)
            {
                break;
            }
            Thread.Sleep(150);
        }

        if (!ready)
        {
            MessageBox.Show(
                "PlatyPi server did not respond on http://localhost:3000.\\nCheck if another program is using port 3000, then try again.",
                "PlatyPi",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning
            );
            StopServer();
            return;
        }

        OpenBrowser(appUrl);

        NotifyIcon tray = new NotifyIcon();
        try
        {
            string icoFile = Path.Combine(sysDir, "platypi.ico");
            if (File.Exists(icoFile))
            {
                tray.Icon = new Icon(icoFile, 48, 48);
            }
            else
            {
                tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            }
        }
        catch
        {
            tray.Icon = SystemIcons.Application;
        }
        tray.Text = "PlatyPi Running - localhost:3000";
        tray.Visible = true;

        ContextMenuStrip menu = new ContextMenuStrip();
        menu.Items.Add("Open PlatyPi (localhost:3000)", null, delegate { OpenBrowser(appUrl); });
        menu.Items.Add("Stop PlatyPi & Eject Safely", null, delegate
        {
            tray.Visible = false;
            StopServer();
            Application.Exit();
        });
        tray.ContextMenuStrip = menu;
        tray.DoubleClick += delegate { OpenBrowser(appUrl); };
        tray.ShowBalloonTip(
            3000,
            "PlatyPi Online",
            "Running on http://localhost:3000. Right-click this tray icon to stop cleanly before ejecting your flash drive.",
            ToolTipIcon.Info
        );

        Application.Run();
        StopServer();
    }
}
`;

export const SETUP_PLATYPI_BAT = `@echo off
setlocal EnableExtensions
title PlatyPi USB One-Time Setup
cd /d "%~dp0"

echo ============================================================
echo   PLATYPI - ONE-TIME FLASH DRIVE SETUP
echo   Creates native PlatyPi.exe right here for 1-click launch
echo ============================================================
echo.

set "SYS_DIR=%~dp0platypi_system"
if not exist "%SYS_DIR%\\portable-server.mjs" (
  echo [!] Missing "%SYS_DIR%\\portable-server.mjs".
  echo     Extract the ENTIRE PlatyPi-USB.zip directly onto your flash drive root ^(e.g. E:\\^).
  echo.
  pause
  exit /b 1
)

if not exist "%SYS_DIR%\\dist\\index.html" (
  echo [!] Missing "%SYS_DIR%\\dist\\index.html".
  echo     Extract the ENTIRE PlatyPi-USB.zip archive first.
  echo.
  pause
  exit /b 1
)

REM Step 1: Locate Node.js (portable on USB or installed on Windows)
if exist "%SYS_DIR%\\node\\node.exe" set "PATH=%SYS_DIR%\\node;%PATH%"
if exist "%ProgramFiles%\\nodejs\\node.exe" set "PATH=%ProgramFiles%\\nodejs;%PATH%"
if exist "%ProgramFiles(x86)%\\nodejs\\node.exe" set "PATH=%ProgramFiles(x86)%\\nodejs;%PATH%"
if exist "%LOCALAPPDATA%\\Programs\\nodejs\\node.exe" set "PATH=%LOCALAPPDATA%\\Programs\\nodejs;%PATH%"
if defined NVM_SYMLINK if exist "%NVM_SYMLINK%\\node.exe" set "PATH=%NVM_SYMLINK%;%PATH%"

where node.exe >nul 2>nul
if errorlevel 1 (
  echo [1/3] Node.js was not found on this PC or flash drive.
  set /p DL_NODE="      Download official portable Node.js v22 LTS onto this USB drive now? [Y/N]: "
  if /I not "%DL_NODE%"=="Y" (
    echo [!] Setup needs Node.js ^(either installed on Windows or portable on USB^).
    pause
    exit /b 1
  )
  echo       Downloading portable Node.js v22.14.0 ^(win-x64^) from nodejs.org...
  curl.exe -fL "https://nodejs.org/dist/v22.14.0/node-v22.14.0-win-x64.zip" -o "%SYS_DIR%\\node-portable.zip"
  if errorlevel 1 (
    echo [!] Download failed. Check internet connection or install Node.js from https://nodejs.org/
    pause
    exit /b 1
  )
  if not exist "%SYS_DIR%\\node" mkdir "%SYS_DIR%\\node"
  tar.exe -xf "%SYS_DIR%\\node-portable.zip" -C "%SYS_DIR%\\node" --strip-components=1
  del /q "%SYS_DIR%\\node-portable.zip" >nul 2>nul
  set "PATH=%SYS_DIR%\\node;%PATH%"
  echo [OK] Portable Node.js saved inside platypi_system\\node\\
) else (
  echo [1/3] Node.js detected and ready.
)

REM Step 2: Create starter .env if missing
if not exist "%SYS_DIR%\\.env" (
  if exist "%SYS_DIR%\\.env.example" (
    copy /Y "%SYS_DIR%\\.env.example" "%SYS_DIR%\\.env" >nul
  )
)

REM Step 3: Compile native PlatyPi.exe right at flash drive root with custom icon + taskbar tray
set "CSC=%WINDIR%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"
if not exist "%CSC%" set "CSC=%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe"
if not exist "%CSC%" (
  echo [!] Windows .NET compiler ^(csc.exe^) not found. Launching directly via Node.js...
  node.exe "%SYS_DIR%\\portable-server.mjs"
  pause
  exit /b 0
)

echo [2/3] Compiling native PlatyPi.exe with custom icon...
set "OUT_EXE=%~dp0PlatyPi.exe"
set "ICO_FILE=%SYS_DIR%\\platypi.ico"
set "SRC_CS=%SYS_DIR%\\PlatyPiLauncher.cs"

if exist "%ICO_FILE%" (
  "%CSC%" /nologo /target:winexe /win32icon:"%ICO_FILE%" /r:System.Windows.Forms.dll /r:System.Drawing.dll /out:"%OUT_EXE%" "%SRC_CS%"
) else (
  "%CSC%" /nologo /target:winexe /r:System.Windows.Forms.dll /r:System.Drawing.dll /out:"%OUT_EXE%" "%SRC_CS%"
)

if errorlevel 1 (
  echo [!] Could not compile PlatyPi.exe. Check that this drive is writable.
  pause
  exit /b 1
)

echo.
echo ============================================================
echo   [3/3] ALL DONE! Created: %OUT_EXE%
echo.
echo   From now on, just double-click PlatyPi.exe on your
echo   flash drive for instant ONE-CLICK launch!
echo ============================================================
echo.
start "" "%OUT_EXE%"
timeout /t 4 >nul
exit /b 0
`;

// Backwards-compatible alias
export const WINDOWS_USB_LAUNCHER_BAT = SETUP_PLATYPI_BAT;

export const START_PLATYPI_LINUX_SH = `#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
SYS_DIR="$ROOT_DIR/platypi_system"
SERVER_JS="$SYS_DIR/portable-server.mjs"

DISTRO_NAME="Linux"
if [ -r /etc/os-release ]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  DISTRO_NAME="\${PRETTY_NAME:-\${NAME:-Linux}}"
fi
ARCH_RAW="$(uname -m)"

echo "============================================================"
echo "  PLATYPI OSINT & DEFENSE OS — PORTABLE USB LAUNCHER"
echo "  Host OS : $DISTRO_NAME ($ARCH_RAW)"
echo "  Drive   : $ROOT_DIR"
echo "============================================================"

if [ ! -f "$SERVER_JS" ] || [ ! -f "$SYS_DIR/dist/index.html" ]; then
  echo "[!] Missing platypi_system/portable-server.mjs or dist/index.html."
  echo "    Extract the ENTIRE PlatyPi-USB.zip archive to your USB drive root."
  exit 1
fi

NODE_BIN=""
if [ -x "$SYS_DIR/node/bin/node" ]; then
  NODE_BIN="$SYS_DIR/node/bin/node"
elif [ -x "$SYS_DIR/bin/linux-x64/node" ] && [ "$ARCH_RAW" = "x86_64" ]; then
  NODE_BIN="$SYS_DIR/bin/linux-x64/node"
elif [ -x "$SYS_DIR/bin/linux-arm64/node" ] && { [ "$ARCH_RAW" = "aarch64" ] || [ "$ARCH_RAW" = "arm64" ]; }; then
  NODE_BIN="$SYS_DIR/bin/linux-arm64/node"
elif command -v node >/dev/null 2>&1; then
  NODE_BIN="$(command -v node)"
fi

if [ -z "$NODE_BIN" ]; then
  NODE_ARCH="x64"
  if [ "$ARCH_RAW" = "aarch64" ] || [ "$ARCH_RAW" = "arm64" ]; then
    NODE_ARCH="arm64"
  fi
  echo "[!] Node.js not found on this OS or flash drive."
  printf "    Download portable Node.js v22.14.0 (linux-%s) onto USB now? [y/N]: " "$NODE_ARCH"
  read -r ANS || ANS="n"
  case "$ANS" in
    y|Y|yes|YES)
      URL="https://nodejs.org/dist/v22.14.0/node-v22.14.0-linux-\${NODE_ARCH}.tar.xz"
      mkdir -p "$SYS_DIR/node"
      echo "    Downloading $URL ..."
      curl -fL "$URL" -o "$SYS_DIR/node-portable.tar.xz"
      tar -xJf "$SYS_DIR/node-portable.tar.xz" -C "$SYS_DIR/node" --strip-components=1
      rm -f "$SYS_DIR/node-portable.tar.xz"
      NODE_BIN="$SYS_DIR/node/bin/node"
      echo "[OK] Portable Node.js saved in platypi_system/node/"
      ;;
    *)
      echo "[!] Install nodejs (e.g. sudo apt update && sudo apt install -y nodejs) and retry."
      exit 1
      ;;
  esac
fi

if [ ! -f "$SYS_DIR/.env" ] && [ -f "$SYS_DIR/.env.example" ]; then
  cp "$SYS_DIR/.env.example" "$SYS_DIR/.env"
fi

export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$PATH"
for IW_CAND in /usr/sbin/iw /sbin/iw /usr/bin/iw /bin/iw; do
  if [ -x "$IW_CAND" ]; then
    export PLATYPI_IW_PATH="$IW_CAND"
    break
  fi
done
if [ "$(id -u)" -eq 0 ]; then
  export PLATYPI_IS_ADMIN=1
fi

echo "[*] Detected local tools:"
for TOOL in tshark nmap whois dig exiftool nmcli iw hackrf_info rtl_test; do
  if command -v "$TOOL" >/dev/null 2>&1; then
    printf "    + %-12s (%s)\\n" "$TOOL" "$(command -v "$TOOL")"
  fi
done
if [ "$(id -u)" -ne 0 ]; then
  echo "[!] Running without root — run with sudo for USB Wi-Fi monitor/managed/promiscuous mode switching."
fi

echo "[*] Starting PlatyPi USB server on http://localhost:\${PORT:-3000} ..."
cd "$SYS_DIR"
exec "$NODE_BIN" "$SERVER_JS"
`;

export const START_PLATYPI_MACOS_COMMAND = `#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
SYS_DIR="$ROOT_DIR/platypi_system"
SERVER_JS="$SYS_DIR/portable-server.mjs"

MAC_VER="$(sw_vers -productVersion 2>/dev/null || echo 'macOS')"
ARCH_RAW="$(uname -m)"

echo "============================================================"
echo "  PLATYPI OSINT & DEFENSE OS — APPLE MACOS USB LAUNCHER"
echo "  Host OS : macOS $MAC_VER ($ARCH_RAW)"
echo "  Drive   : $ROOT_DIR"
echo "============================================================"

if [ ! -f "$SERVER_JS" ] || [ ! -f "$SYS_DIR/dist/index.html" ]; then
  echo "[!] Missing platypi_system/portable-server.mjs or dist/index.html."
  echo "    Extract the ENTIRE PlatyPi-USB.zip archive into /PlatyPi on your external drive."
  exit 1
fi

NODE_BIN=""
if [ -x "$SYS_DIR/node/bin/node" ]; then
  NODE_BIN="$SYS_DIR/node/bin/node"
elif [ -x "$SYS_DIR/bin/darwin-arm64/node" ] && [ "$ARCH_RAW" = "arm64" ]; then
  NODE_BIN="$SYS_DIR/bin/darwin-arm64/node"
elif [ -x "$SYS_DIR/bin/darwin-x64/node" ] && [ "$ARCH_RAW" = "x86_64" ]; then
  NODE_BIN="$SYS_DIR/bin/darwin-x64/node"
elif [ -x "/opt/homebrew/bin/node" ]; then
  NODE_BIN="/opt/homebrew/bin/node"
elif [ -x "/usr/local/bin/node" ]; then
  NODE_BIN="/usr/local/bin/node"
elif command -v node >/dev/null 2>&1; then
  NODE_BIN="$(command -v node)"
fi

if [ -z "$NODE_BIN" ]; then
  NODE_ARCH="x64"
  if [ "$ARCH_RAW" = "arm64" ]; then
    NODE_ARCH="arm64"
  fi
  echo "[!] Node.js not found on this Mac or flash drive."
  printf "    Download portable Node.js v22.14.0 (darwin-%s) onto USB now? [y/N]: " "$NODE_ARCH"
  read -r ANS || ANS="n"
  case "$ANS" in
    y|Y|yes|YES)
      URL="https://nodejs.org/dist/v22.14.0/node-v22.14.0-darwin-\${NODE_ARCH}.tar.gz"
      mkdir -p "$SYS_DIR/node"
      echo "    Downloading $URL ..."
      curl -fL "$URL" -o "$SYS_DIR/node-portable.tar.gz"
      tar -xzf "$SYS_DIR/node-portable.tar.gz" -C "$SYS_DIR/node" --strip-components=1
      rm -f "$SYS_DIR/node-portable.tar.gz"
      NODE_BIN="$SYS_DIR/node/bin/node"
      echo "[OK] Portable Node.js saved in platypi_system/node/"
      ;;
    *)
      echo "[!] Install Node via https://nodejs.org or 'brew install node' and retry."
      exit 1
      ;;
  esac
fi

if [ ! -f "$SYS_DIR/.env" ] && [ -f "$SYS_DIR/.env.example" ]; then
  cp "$SYS_DIR/.env.example" "$SYS_DIR/.env"
fi

echo "[*] Starting PlatyPi USB server on http://localhost:\${PORT:-3000} ..."
cd "$SYS_DIR"
exec "$NODE_BIN" "$SERVER_JS"
`;

export const PLATYPI_LINUX_DESKTOP = `[Desktop Entry]
Version=1.0
Type=Application
Name=PlatyPi OSINT & Defense OS
Comment=Launch PlatyPi portable AI OSINT & RF cockpit from USB
Exec=sh -c 'ROOT="$(cd "$(dirname "$1")/.." && pwd)"; exec "$ROOT/1-START-PLATYPI-LINUX.sh"' _ %k
Icon=platypi
Terminal=true
Categories=Security;Network;Utility;
`;

export const USB_QUICKSTART_TXT = `PLATYPI OS — RASPBERRY PI 5 FLAGSHIP, MULTI-OS PORTABLE KITS & ANDROID HANDBOOK
=============================================================================

FLAGSHIP + COMPANION ARCHITECTURE:
PlatyPi OS runs natively on Raspberry Pi 5 (microSD, USB 3.0 SSD, or PCIe
NVMe HAT+) with a built-in Wi-Fi Hotspot (10.42.0.1:3000) and USB-C Ethernet
Gadget (10.55.0.1:3000), plus portable / permanent host packages across:
  - Flagship Raspberry Pi 5 OS   (PlatyPi-Pi5-Imager.sh + PlatyPi-Pi4-Pi5-SD-Kit.zip)
  - Android Companion App        (PlatyPi.apk 100% local offline + Pi 5 SSH link)
  - PlatyPi OS for Kali Linux    (PlatyPi-Kali.run + Launch-PlatyPi.sh)
  - PlatyPi OS for Parrot OS     (PlatyPi-Parrot.run + Launch-PlatyPi.sh)
  - PlatyPi OS for Windows       (PlatyPi.exe + Launch-PlatyPi.bat)
  - PlatyPi OS for Mac           (PlatyPi-macOS.command + Launch-PlatyPi.sh)

PART 1 · RASPBERRY PI 5 FLAGSHIP SETUP (microSD / USB 3.0 SSD / NVMe HAT+)
-----------------------------------------------------------------------------
Recommended hardware: Raspberry Pi 5 (4 GB / 8 GB / 16 GB) + 32 GB+ card/SSD.
  1. Download PlatyPi-Pi5-Imager.sh or PlatyPi-Pi4-Pi5-SD-Kit.zip from the
     Pi 5 OS or Guide tab inside PlatyPi.
  2. Flash Raspberry Pi OS 64-bit Lite or run sudo bash PlatyPi-Pi5-Imager.sh
     for custom Kali/Parrot apt integration, 5"/7" Pi Touch Display 2 auto-DPI
     kiosk, Heltec T114 v2 udev rules, and built-in PlatyPi-5G hotspot.

PART 2 · PORTABLE MULTI-OS BUNDLE + LOCAL AI MODEL VAULT (exFAT DRIVE)
-----------------------------------------------------------------------------
Step A — Extract PlatyPi-USB.zip onto an exFAT external SSD/USB or workstation:
  /PlatyPi/
    PlatyPi.exe                       <- Portable PlatyPi OS for Windows
    PlatyPi-macOS.command             <- Portable PlatyPi OS for Mac
    PlatyPi-Kali.run                  <- Portable PlatyPi OS for Kali Linux
    PlatyPi-Parrot.run                <- Portable PlatyPi OS for Parrot OS
    PlatyPi-PiOS.run                  <- Raspberry Pi OS runtime launcher
    PlatyPi.apk                       <- Maintained Android Companion APK
    PlatyPi-Termux.sh                 <- Optional Android Termux local backend
    Launch-PlatyPi.bat                <- Permanent Windows install + launch
    Launch-PlatyPi.sh                 <- Permanent Mac/Kali/Parrot/PiOS install
    Download-AI-Models.bat            <- 1-Click Edge 4B & Big Brain downloader (Win)
    Download-AI-Models-macOS.command  <- 1-Click Edge 4B & Big Brain downloader (Mac)
    Download-AI-Models.sh             <- 1-Click Edge 4B & Big Brain downloader (Linux/Pi)
    platypi_system/
      models/                         <- AI Models Vault (.gguf files saved here!)
        README-AI-MODELS.txt          <- Direct Hugging Face links & setup guide
        models-manifest.json          <- Model metadata for Edge 4B & Big Brain 27B/14B
      portable-server.mjs             <- Local PlatyPi OS runtime
      platypi_router.py               <- Smart auto-wake Edge/Big-Brain router
      dist/                           <- Pre-built PlatyPi OS cockpit & assets

Step B — Download Your Local LLM (Edge 4B) & Big Brain (27B / 14B) AI Models:
  Because the raw .gguf neural-network weights are ~5.0 GB (Gemma 4 E4B) plus
  ~16.5 GB (Qwen 3.5 27B Big Brain) = ~21.5 GB total, pull them straight into
  platypi_system/models/ (with resume support):
    - On Windows      : Double-click Download-AI-Models.bat
    - On Mac          : Right-click Download-AI-Models-macOS.command -> Open
    - On Pi 5 / Linux : Run  bash Download-AI-Models.sh
  Pick Pack [1] Edge 4B + Big Brain 27B (~21.5 GB), Pack [2] Edge 4B + Big Brain
  14B (~14.0 GB), or Pack [3] Edge 4B Only (~5.0 GB for Pi 5).

PART 3 · LAUNCH OR INSTALL PERMANENTLY PER PLATFORM
-----------------------------------------------------------------------------
1) RASPBERRY PI 5 FLAGSHIP (microSD / USB 3 SSD / PCIe NVMe HAT+):
   - Connect to SSID "PlatyPi-5G" -> http://10.42.0.1:3000 or http://platypi.local:3000
   - Or plug a USB-C data cable -> http://10.55.0.1:3000 (USB-C Ethernet Gadget)
2) PLATYPI OS FOR ANDROID (PlatyPi.apk — Maintained Companion App):
   - Tap PlatyPi.apk -> Install -> Open (runs 100% locally offline OR links to
     your Raspberry Pi 5 over SSH / Wi-Fi Hotspot when online).
3) WINDOWS, MAC, KALI & PARROT WORKSTATIONS:
   - Windows: PlatyPi.exe (portable) or Launch-PlatyPi.bat (installs to %LOCALAPPDATA%\\PlatyPi).
   - macOS:   ./PlatyPi-macOS.command (portable) or bash Launch-PlatyPi.sh.
   - Kali / Parrot: bash PlatyPi-Kali.run / PlatyPi-Parrot.run (or bash Launch-PlatyPi.sh).
`;

/**
 * Normalizes line endings to Windows CRLF (\r\n) so cmd.exe and Notepad execute
 * batch scripts cleanly without LF parsing issues.
 */
export function toWindowsCrlf(text: string): string {
  return text.replace(/\r?\n/g, '\r\n');
}
