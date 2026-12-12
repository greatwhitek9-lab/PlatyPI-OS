# PlatyPi OS — Multi-OS Portable Defensive Companion, RF Fusion & Script Studio

PlatyPi OS is a strictly defensive and educational portable companion workspace featuring six evolving Aussie cyber companions (**Platygotchi**, **Koalagotchi**, **Gatorgotchi**, **Dingogotchi**, **Echidnagotchi**, and **Wombatgotchi**), real-time multi-adapter Wi-Fi/BLE/GPS sensor fusion (including **Heltec T114 v2** running **Platypus** or **NaughtyPlatypusCompanion** firmware), passive PCAP/Wireshark analysis, OSINT & workstation hardening checklists, and a defensive Script Studio.

---

## Multi-Variant Ventoy Flash Drive Architecture (Portable USB + Permanent Install)

> **Dual-Mode Design:** Your Ventoy flash drive does **not** store raw Windows, macOS, or Linux operating system ISOs. Instead, it carries **tailored PlatyPi OS variants** that let you **either**:
> 1. **Run PlatyPi OS portably straight off the flash drive** right on top of any machine's existing OS (zero changes to the host computer), **or**
> 2. **Install PlatyPi OS permanently onto your machine** (copying PlatyPi OS and any downloaded local AI models onto the local drive via `Launch-PlatyPi.bat` / `Launch-PlatyPi.sh`, or flashing the dedicated Raspberry Pi 5 / Pi 4 microSD OS Image Kit).

### Included PlatyPi OS Variants (`PlatyPi-USB.zip`)

| PlatyPi OS Variant | Runs On Existing Host OS | Portable USB Launcher | Permanent Local Install |
| :--- | :--- | :--- | :--- |
| **PlatyPi OS for Windows** | Windows 11 / Windows 10 (x64) | `PlatyPi.exe` | `Launch-PlatyPi.bat` (`%LOCALAPPDATA%\PlatyPi`) |
| **PlatyPi OS for Mac** | macOS (Apple Silicon M1–M4 & Intel) | `PlatyPi-macOS.command` | `Launch-PlatyPi.sh` (`~/Library/Application Support/PlatyPi`) |
| **PlatyPi OS for Kali Linux** | Kali Linux (x64 & arm64) | `PlatyPi-Kali.run` | `Launch-PlatyPi.sh` (`~/.local/share/PlatyPi`) |
| **PlatyPi OS for Parrot OS** | Parrot OS Security / Home | `PlatyPi-Parrot.run` | `Launch-PlatyPi.sh` (`~/.local/share/PlatyPi`) |
| **PlatyPi OS for Raspberry Pi** | Raspberry Pi OS (USB) **or** Dedicated Pi 5 / Pi 4 SD Card | `PlatyPi-PiOS.run` | `Launch-PlatyPi.sh` or `PlatyPi-Pi4-Pi5-SD-Kit.zip` |
| **PlatyPi OS for Android** | Android 7–15 Phones & Tablets | `PlatyPi.apk` (100% local offline) | Installs permanently on Android (+ optional `PlatyPi-Termux.sh`) |

### Local LLM (Edge 4B) & Big Brain (27B / 14B) AI Models on Your Ventoy Stick

Because raw `.gguf` neural-network weights total **~5.0 GB** (`gemma-4-E4B-it-Q4_K_M.gguf` Edge LLM for Pi 5/Kali) plus **~16.5 GB** (`Qwen3.5-27B-Q4_K_M.gguf` Big Brain for 24GB+ GPU/32GB RAM PCs) — **~21.5 GB total** — they cannot be embedded inside the ~29 MB `PlatyPi-USB.zip` web download. Instead, `PlatyPi-USB.zip` includes the `/PlatyPi/platypi_system/models/` vault folder (`README-AI-MODELS.txt` + `models-manifest.json`) and 1-click resumeable downloaders right in `/PlatyPi/`:

- **Windows:** Double-click `/PlatyPi/Download-AI-Models.bat`
- **macOS:** Right-click `/PlatyPi/Download-AI-Models-macOS.command` → **Open**
- **Raspberry Pi 5 / Kali / Parrot / Linux:** Run `bash /PlatyPi/Download-AI-Models.sh`

Choose Pack **[1]** Edge 4B + Big Brain 27B (~21.5 GB), Pack **[2]** Edge 4B + Big Brain 14B (~14.0 GB), or Pack **[3]** Edge 4B Only (~5.0 GB). Both models sit dormant at 0 MB RAM inside `platypi_system/models/` until `platypi_router.py` wakes the matching model — and running `Launch-PlatyPi.bat` / `Launch-PlatyPi.sh` to install PlatyPi permanently onto a machine automatically copies your downloaded models too.

### Step-by-Step: Build Your Ventoy PlatyPi Stick

1. **Format the Flash Drive with Ventoy (GPT + exFAT)**
   - **Windows:** Download `ventoy-1.x.xx-windows.zip` from `https://www.ventoy.net/en/download.html`, extract it, run `Ventoy2Disk.exe` as Administrator, pick your USB stick (64 GB+ USB 3.0+ recommended if storing both Edge 4B + Big Brain 27B AI models), choose **Option → Partition Style → GPT** and **exFAT**, then click **Install**.
   - **Linux:** Extract `ventoy-1.x.xx-linux.tar.gz`, confirm your USB disk via `lsblk -o NAME,SIZE,MODEL,TRAN`, and run `sudo ./Ventoy2Disk.sh -i -g -s /dev/sdX`.
2. **Load All PlatyPi OS Variants & Local AI Models**
   - Extract `PlatyPi-USB.zip` into `/PlatyPi/` on the Ventoy `exFAT` partition (keeping `platypi_system/.ventoyignore` so Ventoy's boot list stays clean).
   - Run `Download-AI-Models.bat` (Windows), `Download-AI-Models-macOS.command` (Mac), or `bash Download-AI-Models.sh` (Pi 5/Linux) to populate `/PlatyPi/platypi_system/models/` with your chosen Edge 4B and Big Brain `.gguf` files.
   - Optionally place `platypi_system/VENTOY-SETUP.json` at `/ventoy/ventoy.json`, then **Safely Eject** before unplugging.
3. **Run Portably Over Existing OS OR Install Permanently**
   - **Windows:** Double-click `PlatyPi.exe` to run portably off USB, or `Launch-PlatyPi.bat` to install permanently into `%LOCALAPPDATA%\PlatyPi`.
   - **macOS:** Right-click `PlatyPi-macOS.command` → **Open** to run off USB, or `bash /Volumes/Ventoy/PlatyPi/Launch-PlatyPi.sh` to install permanently under `~/Library/Application Support/PlatyPi`.
   - **Kali / Parrot / Raspberry Pi OS:** Run `bash PlatyPi-Kali.run` / `PlatyPi-Parrot.run` / `PlatyPi-PiOS.run` off USB, or `bash Launch-PlatyPi.sh` to install permanently under `~/.local/share/PlatyPi`.
   - **Android:** Plug in via USB-C OTG and tap `/PlatyPi/PlatyPi.apk` (or download directly from the Guide tab).

---

## Raspberry Pi 5 & Pi 4 Bootable SD Card OS Image (Pi Flasher + Touch Display 2)

For running PlatyPi OS directly off a microSD card on **Raspberry Pi 5** or **Raspberry Pi 4**:

1. Download **`PlatyPi-Pi4-Pi5-SD-Kit.zip`** from the Guide tab and extract it.
2. **Method A (Fastest — Windows / macOS / Linux):** Flash **Raspberry Pi OS (64-bit)** to a microSD card in **Raspberry Pi Imager** ("Pi Flasher"), re-insert the SD card so `bootfs` mounts, and run `flash-sd-overlay.ps1` (Windows PowerShell) or `bash flash-sd-overlay.sh` (Linux/macOS).
3. **Method B (Standalone `.img.xz`):** On Linux/WSL2 run `sudo bash build-platypi-rpi-image.sh` to generate `PlatyPi-OS-RPi4-RPi5-arm64.img.xz`, then pick **Choose OS → Use custom** in Raspberry Pi Imager.
4. Insert the flashed SD card into your Pi 5 or Pi 4 and power on. First boot automatically provisions:
   - `/opt/platypi` + `platypi.service` on port `3000`
   - **5-inch & 7-inch Raspberry Pi Touch Display 2** (`display_auto_detect=1`, automatic 1.35x HiDPI compact layout on the 5" panel vs 1.0x native layout on the 7" panel, full-screen Chromium Touch Kiosk, bottom Touch Control Dock, and On-Screen Keyboard — override anytime in `/boot/firmware/platypi_os/touch2.conf` via `PANEL_SIZE=5` or `7`)
   - `udev` rules (`/etc/udev/rules.d/99-platypi-t114.rules`) binding **Heltec T114 v2** (`/dev/platypi-t114`), external USB Wi-Fi/BLE dongles, HackRF One, and RTL-SDR without root.

---

## 100% Local Offline Android APK (`PlatyPi.apk`)

- **`PlatyPi.apk` is a 100% locally stored and locally executed Android app** — NOT a link to a remote web page.
- Every build compiles the full React app into a classic non-module bundle (`assets/www/offline-app.js`), embeds the compiled Tailwind CSS and all 6 Gotchi 3D images inside `assets/www/`, and boots directly from `file:///android_asset/www/index.html?touch=1` with Touch Mode auto-enabled.
- **Automatic Re-Release After Every Change:** Every code fix, feature addition, or build (`npm run build` or live server check) hashes all `src/`, `dist/`, `public/`, and release builder files, strictly increments Android's `versionCode`, preserves the persistent `.platypi-keystore` signing identity so updates install cleanly over existing installs, and regenerates **all 12 release files** (`PlatyPi.apk`, `PlatyPi-USB.zip`, `PlatyPi-Pi4-Pi5-SD-Kit.zip`, and every OS variant) in `./releases/`.

---

## Heltec T114 v2 External BLE Sensor Fusion

Connect a **Heltec Mesh Node T114 v2** flashed with **Platypus** or **NaughtyPlatypusCompanion** firmware over USB-C Serial or BLE Nordic UART Service (NUS). PlatyPi fuses data received from:
- Phone / Pi internal BLE, Wi-Fi, and GPS
- Attached USB Wi-Fi adapters and BLE dongles
- Heltec T114 v2 external BLE telemetry

---

## Local Development

```bash
npm install
npm run dev      # Express + Vite dev server on http://localhost:3000
npm run build    # Builds dist/ AND rebuilds all 12 release files in ./releases/
npm run lint     # TypeScript strict check
```

Optional: copy `.env.example` to `.env` and add `GEMINI_API_KEY` for live Gemini responses in Script Studio (all offline recipes, dry-run validation, captures, BLE/audio tools, and defense checklists work offline without an API key).

## Safety Boundary

PlatyPi OS is strictly defensive and educational. Script Studio generates read-only diagnostic DuckyScript macros, Google Apps Script (`.gs`) audit logs, and PowerShell checks validated in an in-browser Dry-Run Sandbox, and never executes offensive payloads.
