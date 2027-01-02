<p align="center">
  <img src="public/pwa-512x512.png" alt="PlatyPiOS! logo" width="300">
</p>

<h1 align="center">PlatyPiOS!</h1>

> **For authorized use only.** Use PlatyPiOS only on systems, networks, devices, and radio environments you own or are explicitly authorized to assess.

### Flagship Raspberry Pi 5 OS · Offline Android APK · RF Sensor Fusion · 8 Aussie Cyber Companions

> **Current Release Track:** `PlatyPi OS 1.1: Reliable Offline Edition` (`v1.1.0`) · **Build Pipeline:** `npm run build` (`vite build && tsx scripts/build-release-files.ts`) → `./dist/` + `./releases/` · **Architecture:** React 19 + TypeScript + Express + Zero-Dependency Portable Node (`portable-server.mjs`)

**PlatyPi OS** is a strictly defensive, receive-only, and educational cybersecurity companion workspace led by the **Flagship Raspberry Pi 5 OS** and the **100% local offline Android Companion (`PlatyPi.apk`)**, featuring **eight evolving Aussie cyber companions** (**Platygotchi**, **Koalagotchi**, **Gatorgotchi**, **Dingogotchi**, **Echidnagotchi**, **Wombatgotchi**, **Tassiegotchi**, and **CassoGotchi**), persistent companion bonding and multi-Gotchi squad ops, monthly CTFs with Evolution Points, live RF/spectrum inspection (**Ubertooth One `1D50:6002`**, **Biscuit & Biscuit Pro ESP32/ESP32-S3 Wardrivers**, **Heltec Mesh Node T114 v2**, **nRF24L01+**, **Sub-GHz CC1101**, **Wireshark/Npcap**, **HackRF/RTL-SDR**), **Kali CLI & SecLists Wordlists Vault (`rockyou.txt`)**, **OpenWrt AP Rogue-Audit Workbench**, **Bug Bounty Disclosure Vault**, **6v6 PvP Security Arena**, and Hybrid Local + Cloud AI.

## Meet the Gotchis

<table>
  <tr>
    <td align="center"><strong>Dingogotchi</strong><br><img src="src/assets/images/dingogotchi_base_3d_1796746486635.jpg" alt="Dingogotchi scout" width="150"> <img src="src/assets/images/dingogotchi_kaiju_3d_1796746481594.jpg" alt="Dingogotchi Kaiju" width="150"><br><sub>Scout · Kaiju</sub></td>
    <td align="center"><strong>Echidnagotchi</strong><br><img src="src/assets/images/echidnagotchi_base_3d_1796746486933.jpg" alt="Echidnagotchi scout" width="150"> <img src="src/assets/images/echidnagotchi_kaiju_3d_1796746483280.jpg" alt="Echidnagotchi Kaiju" width="150"><br><sub>Scout · Kaiju</sub></td>
    <td align="center"><strong>Gatorgotchi</strong><br><img src="src/assets/images/gatorgotchi_base_3d_1796415897501.jpg" alt="Gatorgotchi scout" width="150"> <img src="src/assets/images/gatorgotchi_kaiju_3d_1796416765091.jpg" alt="Gatorgotchi Kaiju" width="150"><br><sub>Scout · Kaiju</sub></td>
  </tr>
  <tr>
    <td align="center"><strong>Koalagotchi</strong><br><img src="src/assets/images/koalagotchi_base_3d_1796415896165.jpg" alt="Koalagotchi scout" width="150"> <img src="src/assets/images/koalagotchi_kaiju_3d_1796416764457.jpg" alt="Koalagotchi Kaiju" width="150"><br><sub>Scout · Kaiju</sub></td>
    <td align="center"><strong>Platygotchi</strong><br><img src="src/assets/images/platygotchi_base_3d_1796415892530.jpg" alt="Platygotchi scout" width="150"> <img src="src/assets/images/platygotchi_kaiju_3d_1796416762423.jpg" alt="Platygotchi Kaiju" width="150"><br><sub>Scout · Kaiju</sub></td>
    <td align="center"><strong>Wombatgotchi</strong><br><img src="src/assets/images/wombatgotchi_base_3d_1796746488957.jpg" alt="Wombatgotchi scout" width="150"> <img src="src/assets/images/wombatgotchi_kaiju_3d_1796746484537.jpg" alt="Wombatgotchi Kaiju" width="150"><br><sub>Scout · Kaiju</sub></td>
  </tr>
</table>

---

## Repository Structure & Current Build Paths

| Repository Path | Role in Current PlatyPi OS 1.1 Build |
| :--- | :--- |
| `src/App.tsx` | Primary 17-tab workspace canopy, Netrunner Left Rail, Tactical HUD, and release-manifest header/footer telemetry |
| `src/components/` | Specialized lab panels (`KaliTerminalLab`, `PassiveWardrivePanel`, `UbertoothOnePanel`, `Pi5PineapplePanel`, `Gotchi3DStage`, `RadarSkymapLab`, `DriverManagerPanel`, etc.) |
| `src/utils/` | Pure TypeScript domain engines and `*.test.ts` suites (`biscuitWardriverEngine`, `ubertoothEngine`, `wordlistsDatabase`, `kaliSandboxServer`, `releasePipeline`, etc.) |
| `src/data/seedData.ts` | Canonical profiles, 6-stage evolution trees, and modular gear for all 8 Aussie cyber companions |
| `server.ts` | Full-stack Express server (`npm run dev` / `npm start` on port `3000`) serving Vite/dist assets plus host hardware, serial, Ubertooth, Kali sandbox, Wireshark, and AI router APIs |
| `portable-server.mjs` | Zero-dependency standalone Node server packaged inside `PlatyPi-USB.zip` and single-file OS launchers (`PlatyPi.exe`, `.run`, `.command`, `.sh`) |
| `platypi_router.py` | Local Python hybrid AI router bridging `llama.cpp` (`:8080`) / Ollama (`:11434`) with cloud Gemini fallback |
| `scripts/build-release-files.ts` | Release build entry executed by `npm run build`; compiles deterministic SHA-256 signed bundles into `releases/` |
| `scripts/build-release-usb-images.ts` | Builds the dual Kali/Parrot writable USB overlay image, the Windows writable USB image, and their SHA-256 list into `releases/` |
| `releases/` | Release outputs include `PlatyPi.apk`, `PlatyPi.exe`, platform launchers and kits, `PlatyPi-OS-Writable-USB-amd64-arm64.img.gz` (Kali/Parrot overlay), `PlatyPi-OS-Windows-Writable-USB.img.gz`, `PlatyPi-Platform-USB-Images-SHA256SUMS.txt`, `platypi-rpi-imager.json`, and `release-manifest.json` |
| `.github/workflows/build-rpi-sd-image.yml` | GitHub Actions workflow building `npm run build` and bootable ARM64 `PlatyPi-OS-RPi4-RPi5-arm64.img.xz` SD images on pushes to `main`/`master` or `v*` tags |

---

## Meet the 8 Aussie Cyber Companions

Every companion progresses across **6 Evolution Stages** (from Stage 1 starter through Stage 5 Aussie Kaiju to Stage 6 Sovereign/Apex), carries unique **Modular Gear** (*Optics & Headgear*, *Core Rig*, *Utility Module*), customizable **Cyber-Style skins, finishes, hair, and headwear**, and collaborates in **Solo, Duo, Trio, or Full-Squad** tool runs.

| Companion | Tier | Specialty Domain | Stage 1 → Stage 5 Kaiju → Stage 6 Legend | Signature Real-World Tools | Favorite Snack |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Platygotchi** | Original | RF, Wi-Fi & Deep Packet Network Analysis | Field Scout → Uluru Storm Leviathan → Omega Chrome Leviathan | Wireshark / `tshark`, Aircrack-ng & Kismet, `rtl_433` / HackRF / SDR++, Biscuit Wardrivers | Billabong Yabby Crunch |
| **Koalagotchi** | Original | Bluetooth BLE GATT, IoT Radio & Acoustic Security | Acoustic Apprentice → Drop-Bear Bass Colossus → Neon Resonant Seraph | BlueZ (`bluetoothctl` / `btmon`), **Ubertooth One (`1D50:6002`)**, Heltec T114 v2, Wireshark BLE/HCI, PipeWire | Eucalyptus Mint Leaf |
| **Gatorgotchi** | Original | Blue Team SOC, SIEM Detection & Endpoint Hardening | Privacy Watchman → Saltie Sovereign Titan → Aegis Singularity Kaiju | Sysmon & Sigma Rules, Zeek & Suricata IDS, Wazuh / OSQuery, Arpwatch & Switch DAI | Outback Bush Jerky |
| **Dingogotchi** | **Specialist** | OSINT, External Recon & Threat Intelligence | Outback Recon Pup → Red-Dust Satellite Fenrir → Solaris Panopticon Fenrir | Amass & Subfinder, Shodan / Censys & RDAP, theHarvester & Maltego, BloodHound *(Authorized AD)* | Red-Dust Biltong Strips |
| **Echidnagotchi** | **Specialist** | Ethical Hacking, Web AppSec & Defensive Auditing | Quill-Probe Auditor → Quill-Storm Bastion Behemoth → Aether Zero-Day Sovereign | Burp Suite & OWASP ZAP, `tshark` Packet Dissection, Nmap *(Authorized Lab)*, `jwt_tool` & `ffuf` | Violet Termite Truffles |
| **Wombatgotchi** | **Specialist** | Hardware, Firmware Reversing & DFIR Forensics | Burrow Bench Tech → Iron-Burrow Obsidian Titan → Bedrock Monolith Sovereign | Binwalk & Firmware Strings, Ghidra & Radare2, Volatility 3 & Autopsy, YARA / Syft / Grype | Ironbark Root Biscuits |
| **Tassiegotchi** | **Specialist** | Bug Bounty Hunter & Responsible Disclosure Collector | Scope Tracker → Tasmanian Storm Titan → Hall-of-Fame Legend | Wildcard Safe-Harbor Scope Validator, FIRST CVSS v3.1 Scoring, CWE Triage & Disclosure Markdown | Cradle Mountain Berry Jerky |
| **CassoGotchi** | **Specialist** | Network Engineering & Infrastructure Audit Specialist | Rainforest Route Scout → Daintree Citadel Titan → Core Backbone Sovereign | Subnet & 802.1Q VLAN ACL Audits, BGP/ASN Perimeter Recon, **OpenWrt / Pi 5 Lab AP** (`hostapd` / `dnsmasq`) | Daintree Silicon Berries |

---

## Recent Add-Ons & Key Platform Upgrades

- **Streamlined Boot & Top Header Navigation:**
  - Fast-enter **Cyberpunk Boot Splash** (`?autostart=1` support) leading into a unified 6-workspace top bar (`Cockpit`, `Recon & RF`, `Tools & CLI`, `Defense & Net`, `Akademia`, `Device & OS`) with a 1-click **`Wi-Fi Monitor`** launch button, **`Pi 5` Host Link**, **`Hardware`** Manager, **`Tools`** quick utilities popover, and **`Save USB`**.
- **Unified Wi-Fi Monitor (`Packets` · `Handshakes` · `Deauth Detector`) + Band & Channel Hopper:**
  - Combines live packet capture (`tshark`/Npcap + `.pcap`/`.pcapng` import), real EAPOL M1–M4 **Handshake** session tracking, and a real-time **Wi-Fi Deauth Detector** (`0x0C`/`0x0A` burst evaluation, automated alert logging to `/api/deauth/alerts`, `.pcap` snippet capture, JSON/CSV export, and 1-click `Inspect` jump) inside one synchronized dialog.
  - Built-in **Band & Channel Hopper** (`2.4 GHz`, `5 GHz`, `6 GHz PSC`, Tri-Band scan cycles, or Locked Channel) tunes attached adapters via `POST /api/packets/channel`.
- **True Wi-Fi 6E `MT7921AU` Mode Switching & Multi-OS Hardware Control:**
  - Accurate kernel state detection and mode switching (**Monitor**, **Regular/Managed**, **Promiscuous**) for **Panda PAU0F AXE3000 / Alfa AWUS036AXML (`0e8d:7961`)** and companion USB radios across Windows (`RUN-PLATYPI-LIVE.bat`), Kali/Parrot images, Raspberry Pi 5 OS, and Android APK (`PlatyPi.apk`).
- **`/captures` Folder Auto-Capture & Wireshark Export Checkboxes:**
  - Handshakes and live monitor captures automatically route into `/captures/handshakes` and `/captures/wifi`. Persistent export checkboxes support **Wireshark Binary Capture (`.pcap`)**, **Wireshark Filter (`.txt`)**, **Structured JSON (`.json`)**, **CSV Table (`.csv`)**, **Study Report (`.md`)**, and **Auto-export on capture / handshake**.
- **Plain-English AI Defensive Script Builder (`Kali CLI`):**
  - Generate and optionally execute **read-only defensive diagnostic and audit scripts** (Bash, Python 3, or Node.js) inside the jailed `platypi-kali-sandbox` (`~/`) from plain-English prompts via the **Gemini Interactions API** (`POST /api/terminal/nl-script`, with offline deterministic fallback). Strictly blocks offensive, deauth, exploitation, or cracking requests.

---

## Companion Intelligence, Bonding, Squad Ops & Monthly CTFs

- **Cyber Pet Bond & Intelligence Studio:**
  - Deepen trust across **5 Bond Tiers** with a customizable **Operator Callsign**, **4 Bonding Rituals**, and a **Persistent Memory Journal** (up to 24 saved memories per companion, synced to `localStorage` and USB snapshots and recalled directly in companion chat).
  - Switch each companion's active **Cyber Hat Lens** (*Purple Mentor*, *Red Team*, *Blue Team*, or *Ethical Hacker*), train across **12 interactive Cyber Intelligence Drills**, and unlock **Codex** mastery modules.
- **Multi-Gotchi Squad Ops & Kali Tool Orchestration:**
  - All 8 Gotchis know their tool ratings and recruit teammates dynamically for multi-domain workflows — both inside **Squad Ops** and directly inside **Kali CLI** (*Manual*, *Gotchi Assist*, and *Fully Gotchi* modes).
  - Working together builds persistent **Pairwise Squad Chemistry**, boosting squad XP, Evolution Points, and cross-companion handoffs.
- **Monthly CTFs & Evolution Points (EP):**
  - Fresh rotating **Monthly CTF Seasons** with 5 challenges across *Crypto & Encoding*, *Network & PCAP*, *Web & AppSec*, *DFIR & Logs*, and *Purple Boss*, awarding **Evolution Points (EP)** to fast-track Stage 2–6 evolutions.
- **Cyberpunk Theme, Layout & Avatar Customization Engine:**
  - **5 Workspace Themes:** *Outback Chrome*, *Night City Crimson*, *Edgerunner Acid*, *Synthwave Corpo*, and *Ghost Shell Cryo*.
  - **3 Layout Architectures:** *Top Canopy*, *Netrunner Rail* (left vertical dock), and *Tactical Wide HUD*.

---

## Workspace Labs (6 Core Workspaces · 20 Specialized Views)

1. **Cockpit (`Overview`, `Hardware Gear`, `Scripts`)** — Interactive 3D Gotchi stage (all 8 companions), Bond & Cyber IQ Studio, Squad Ops, Theme/Layout engine, owned radio gear matrix, Hybrid Local (`llama.cpp`) + Cloud Gemini script alchemist, Command Conversion Table, and AI Token Wallet.
2. **Recon & RF (`Radar Skymap`, `Captures`, `Audio & BLE`, `API Keys`)** — Real-signal 3D airspace & RF skymap (1090 MHz ADS-B, satellites, **Biscuit & Biscuit Pro** ESP32/ESP32-S3 wardriving, **Heltec Mesh Node T114 v2** LoRa mesh); **`/captures`** workbench with **Unified Wi-Fi Monitor**, **HackRF / RTL-SDR** wideband probe, **nRF24L01+ & CC1101** spectrum, and **Wireshark/JSON/CSV/MD** auto-export checkboxes; **Ubertooth One (`1D50:6002`)** BLE lab; and WiGLE/Wardrift API Keys vault.
3. **Tools & CLI (`GitHub Tools`, `Kali CLI`, `Drivers`, `Bug Bounty`)** — Curated GitHub security repository explorer; sandboxed **Bash / Python 3 / Node.js** IDE with **Plain-English AI Defensive Script Builder**, **SecLists Wordlists Vault** (`~/wordlists/`), and **33 Cross-OS Tools**; host USB/kernel **Drivers** probe (including Wi-Fi 6E `MT7921AU`); and **Tassiegotchi** safe-harbor scope & CVSS v3.1 Bug Bounty vault.
4. **Defense & Net (`Defense Lab`, `OpenWrt AP`, `Tor`)** — Passive **OSINT Command Center** (DNS, SPF/DKIM/DMARC, RDAP/WHOIS/ASN, CT logs), **Deep Research Agent**, personal unknown-tracker safety checks, hardening checklists, **CassoGotchi** OpenWrt/Pi 5 AP auditor (`hostapd` / `dnsmasq`), and Tor TransProxy diagnostics.
5. **Akademia (`Training Hub`, `Versus Arena`, `Tutorials`)** — OSINT Academy, cert drills, Monthly CTF Arena, consent-gated 2-Player Wireless Sandbox, **1v1–6v6 WebSocket & AI Bot Cyber Range**, and interactive network topology tutorials.
6. **Device & OS (`Pi 5 OS & APK`, `Latest Downloads`, `Control Center`, `User Guide`)** — Flagship **Raspberry Pi 5 OS** SSD builder, **Windows & Kali/Parrot** writable USB overlays (`RUN-PLATYPI-LIVE.bat`/`.sh`), universal **Android APK (`PlatyPi.apk`)**, newest release downloads, **Control Center** SHA-256 verification, and interactive + downloadable PDF **User Manual (`public/PlatyPi-OS-1.1-User-Manual.pdf`)**.

---

## Flagship Raspberry Pi 5 OS & Multi-OS Release Artifacts

> **Hardened Binary Transfer Engine:** All `.zip`, `.sh`, `.run`, `.exe`, and `.apk` packages in `./releases/` are tracked in `releases/release-manifest.json` with RSA-SHA256 signatures and stream cleanly in verified chunks without truncated downloads.

| PlatyPi OS Platform | Host Support | Portable Launcher | Permanent Local Install / Output Path |
| :--- | :--- | :--- | :--- |
| **Flagship Raspberry Pi 5 OS** | Raspberry Pi 5 / Pi 4 (64-bit arm64) | `releases/PlatyPi-PiOS.run` | `releases/PlatyPi-Pi4-Pi5-SD-Kit.zip` & `PlatyPi-Pi5-Imager.sh` |
| **Android Companion** | Android 10–16 Phones & Tablets | `releases/PlatyPi.apk` (~17.1 MB offline APK) | `releases/PlatyPi-Android-APK-Kit.zip` (+ `bash PlatyPi-Termux.sh`) |
| **PlatyPi OS for Windows** | Windows 11 / Windows 10 (x64) | `releases/PlatyPi.exe` & `RUN-PLATYPI-LIVE.bat` | `Launch-PlatyPi.bat` (`%LOCALAPPDATA%\PlatyPi`) |
| **PlatyPi OS for Mac** | macOS (Apple Silicon M1–M4 & Intel) | `releases/PlatyPi-macOS.command` | `Launch-PlatyPi.sh` (`~/Library/Application Support/PlatyPi`) |
| **PlatyPi OS for Kali Linux** | Kali Linux (x64 & arm64) | `releases/PlatyPi-Kali.run` | `Launch-PlatyPi.sh` (`~/.local/share/PlatyPi`) |
| **PlatyPi OS for Parrot OS** | Parrot OS Security / Home | `releases/PlatyPi-Parrot.run` | `Launch-PlatyPi.sh` (`~/.local/share/PlatyPi`) |
| **All-in-One USB Kit** | Cross-platform offline portable drive | `releases/PlatyPi-USB.zip` | Extract to USB root (`platypi_system/` + `portable-server.mjs`) |

## Download, Flash & Install

The **Device & OS → Latest Downloads** tab lists every downloadable file attached to the latest published release. You can also browse the [GitHub releases page](https://github.com/greatwhitek9-lab/PlatyPI-OS/releases) and download the file for your device:

- **Raspberry Pi 4 / 5:** `PlatyPi-OS-RPi4-RPi5-arm64.img.xz` is the bootable SD-card image. `PlatyPi-Pi4-Pi5-SD-Kit.zip` contains the image-building and provisioning tools.
- **Android:** `PlatyPi.apk` is the offline phone/tablet app. `PlatyPi-Android-APK-Kit.zip` contains the Android installation kit.
- **Other launchers:** The release includes `PlatyPi-PiOS.run` and the signed release manifest.

### Flash and boot the Raspberry Pi image

1. Download `PlatyPi-OS-RPi4-RPi5-arm64.img.xz` and `SHA256SUMS.txt` from the same release. Verify the download from the directory containing both files with `sha256sum -c SHA256SUMS.txt`.
2. Insert a microSD card (8 GB minimum; 16 GB or larger recommended). **Flashing erases the entire card**, so back up anything on it first.
3. Open Raspberry Pi Imager, choose **Use custom**, select the `.img.xz` file, select the microSD card, and start writing. You can also use balenaEtcher and select the compressed image directly.
4. Safely eject the card, insert it into the Pi 4 or Pi 5, connect a display and keyboard (or Ethernet), then power on. Complete any first-boot prompts and launch PlatyPi OS from the booted system.

To make a customized image instead, download and extract `PlatyPi-Pi4-Pi5-SD-Kit.zip`, then follow its included build instructions. The **Pi 5 OS & APK** tab also provides the in-app SSD-image builder.

#### Raspberry Pi Touch Display 2 (5" & 7" DSI)
Both **5-inch (294 PPI)** and **7-inch (210 PPI)** `720×1280` DSI panels are configured automatically from `/boot/firmware/platypi_os/touch2.conf`:
- `PANEL_SIZE=auto|5|7` — Auto-detects physical DSI panel width (`1.35×` HiDPI scale on `5"`, native `1.0×` on `7"`).
- `ROTATION=270` — Rotates portrait `720×1280` into landscape (supports `0`, `90`, `180`, `270`).
- `ENABLE_OSK=1` — Launches `squeekboard` alongside PlatyPi’s built-in Touch OSK; manual URL overrides use `?touch=pi2-5` or `?touch=pi2-7`.
- On first launch, the **Cockpit Quick-Start Card** gives one-tap presets (`Auto`, `5"`, `7"`), driver checks, live Free Monthly AI Quota, and User Guide/Wiki links.

### Install the Android APK

1. Download `PlatyPi.apk` to the Android device.
2. Open the APK from Downloads. If Android asks, allow installs from that file manager or browser, then confirm **Install**.
3. Open PlatyPi from the app launcher. Android may let you turn off the temporary “install unknown apps” permission again afterward.

Tagged Raspberry Pi image builds publish the image, checksum, APK, and installation kits as release assets. Before a tag is published, use the [Raspberry Pi image workflow](https://github.com/greatwhitek9-lab/PlatyPI-OS/actions/workflows/build-rpi-sd-image.yml) and download its latest successful run artifact.

---

## Hardware Sensor Matrix (Zero Emulation Policy)

All live RF, serial, USB, and wardriving modules strictly report real connected hardware and never fabricate synthetic scans:

- **Wi-Fi 6E / Monitor USB Adapters:** **Panda PAU0F AXE3000 & Alfa AWUS036AXML (`MT7921AU`, `0e8d:7961`)**, Alfa (`AWUS036ACH` / `AWUS036ACM` / `AWUS036NHA`), TP-Link `TL-WN722N` — WebUSB pairing + host kernel mode switching (**Monitor**, **Regular**, **Promiscuous**), `2.4 / 5 / 6 GHz PSC` channel hopping, and `tshark`/Npcap live capture.
- **Ubertooth One (`1D50:6002`):** WebUSB + host `ubertooth-util` / `ubertooth-btle` / `ubertooth-rx` / `ubertooth-specan` integration (`/api/live/ubertooth/*`).
- **Biscuit & Biscuit Pro Wardrivers (ESP32 / ESP32-S3):** USB VID/PID filters (`303A:1001/0002/80C2`, `10C4:EA60`, `1A86:55D4/7523`), Web Serial 115200 baud, Linux/Pi 5 `/dev/platypi-biscuit` & Windows `COM*` host bridge (`/api/live/biscuit/*`), NMEA GNSS + WiGLE CSV v1.4 parser.
- **Heltec Mesh Node T114 v2 (`nRF52840 + SX1262 + L76K GNSS`):** USB-C Serial, BLE NUS telemetry, Meshtastic packet relay, and WebUF2 firmware flasher.
- **Wideband SDR:** HackRF One (`1 MHz–6 GHz`) & RTL-SDR Blog V3/V4 (`500 kHz–1.766 GHz`) via WebUSB or `hackrf_sweep` / `rtl_power`.

---

## Local Development, PDF Manual, Release Build & Verification

For the in-depth operator guide, see the [PlatyPiOS Wiki](https://github.com/greatwhitek9-lab/PlatyPI-OS/wiki).

```bash
npm install                              # Install project dependencies
npm run dev                              # Express + Vite server on http://localhost:3000
npm run lint                             # TypeScript strict check (tsc --noEmit)
npx tsx scripts/build-user-manual-pdf.ts # Regenerate public/PlatyPi-OS-1.1-User-Manual.pdf
npx tsx scripts/build-release-usb-images.ts # Build Kali/Parrot + Windows USB images after npm run build
npx tsx --test src/utils/*.test.ts       # Run engine unit test suites
npm run build                            # Builds ./dist/ AND regenerates signed ./releases/* & PlatyPi.apk
```

Optional: copy `.env.example` to `.env` and set `GEMINI_API_KEY` (server-side proxy only) for cloud Gemini features (including the Plain-English Defensive Script Builder in Kali CLI, which also includes a deterministic offline fallback). All RF capture parsers, Unified Wi-Fi Monitor, `/captures` Wireshark exports, Kali CLI sandbox, SecLists Wordlists Vault, Biscuit/Ubertooth/MT7921AU drivers, and defense checklists work locally without an API key.

---

## Urban Poacher Token System, AI Big Brain Billing & Hardware Storefront

PlatyPi OS integrates the **Urban Poacher Token (UPC)** utility credit, live AI Big Brain billing engine, **Pre-Flashed Plug-and-Play Hardware Storefront**, and **Holder USD Cash-Out Desk**—accessible from the top **Plain-English Search Bar**, header wallet pill, or footer **Urban Poacher AI Tokens** button.

### 1. Live AI Big Brain Token Parity & 1:1 Free Monthly Allowance
- **Live Dollar Parity (`GET /api/ai-wallet/rate`):** `1 Urban Poacher Token (UPC) = 1 AI Big Brain Token = $0.0100 USD` (`100 UPC = $1.00 USD` default, dynamically synced with `URBAN_POACHER_AI_BIG_BRAIN_USD_PER_TOKEN` or updated in the Owner Admin Console).
- **Free Monthly Tokens = Monthly Free AI Big Brain Usage Allowed (1:1):** Every month's free token allotment (default `500` via `URBAN_POACHER_FREE_BIG_BRAIN_USAGE`) strictly equals the monthly free AI Big Brain compute usage allowed. Free monthly tokens reset monthly, are compute-only, and carry **$0.00 cash surrender value**.
- **Spend Order & Typical AI Costs:** Free Monthly Allowance draws **first**, then permanent purchased/received UPC (never expires). **Local AI (`llama.cpp` / Ollama): `0 UPC`** · **Standard Cloud AI: `15 UPC` (~`$0.15`)** · **Heavy `--big` Escalation: `35 UPC` (~`$0.35`)**.
- **Easy Payment Checkout & Bundle Packs (`POST /api/ai-wallet/usd-exchange`):** Purchase additional Urban Poacher Tokens at live parity with **0% platform fee** via **Credit/Debit Card**, **Apple Pay / Google Pay**, **Bank ACH Transfer**, or **PayPal / Venmo**—or pick discounted fixed bundle packs (**Outback Scout 500 = `$5.00`**, **Netrunner Syndicate 1,500 = `$12.00`**, **Kaiju Fleet 5,000 = `$30.00`**). Credited immediately and sealed to the SHA-256 3rd-party audit ledger.

### 2. Seamless Automatic AI Big Brain Billing & Strict Zero-Overdraft Pausing
- **Seamless Auto-Pay (`POST /api/ai-wallet/big-brain-bills`):** Any AI Big Brain token bill (Deep Research, Gotchi Squad Sprints, Script Alchemist, Command Conversion, OSINT Briefs, or custom invoices) settles automatically 1:1 from your synced Free Monthly Allowance first, then your purchased/received UPC balance.
- **Strict Zero-Overdraft Guarantee (`HTTP 402`):** PlatyPi OS **never runs negative or overdrafts** your balance. If a Big Brain task or bill exceeds your available tokens, the workload pauses cleanly (`status: paused-insufficient-balance`), displays the exact shortfall and **approximate UPC & USD needed to finish**, and offers a 1-click **Add Tokens to Finish** button that pre-fills the checkout form. Once topped up, click **Resume & Pay** (`POST /api/ai-wallet/big-brain-bills/:billId/pay`).

### 3. Pre-Flashed Plug & Play Hardware Storefront (`POST /api/ai-wallet/hardware-order`)
Payable in **USD** or **live-pegged Urban Poacher Tokens** with itemized shipping & handling (S&H) and a **30-day DOA replacement warranty**:

| SKU | Pre-Flashed Hardware Listing | Highlight / Architecture | Base Price | Media / Radio Options |
| :--- | :--- | :--- | :--- | :--- |
| `PLTY-WIN-ZT20` | **PlatyPi OS — Windows Edition (Pre-Flashed)** | **ZERO=TRACE · PLUG & PLAY** (zero host registry or disk writes) | **$20.00 + S&H** | 64GB USB 3.2 Flash Drive / 256GB NVMe SSD |
| `PLTY-KALI-ZT20` | **PlatyPi OS — Kali Linux Edition (Pre-Flashed)** | **ZERO=TRACE · PLUG & PLAY** (live overlay, zero host partition edits) | **$20.00 + S&H** | 64GB USB 3.2 Flash Drive / 256GB NVMe SSD |
| `PLTY-PARROT-ZT20` | **PlatyPi OS — Parrot OS Edition (Pre-Flashed)** | **ZERO=TRACE · PLUG & PLAY** (privacy-first isolated workspace) | **$20.00 + S&H** | 64GB USB 3.2 Flash Drive / 256GB NVMe SSD |
| `PLTY-PI5-FULLOS20` | **PlatyPi OS — Raspberry Pi 5 Full Operating System** | **FULL OPERATING SYSTEM · STANDALONE** (boots directly into PlatyPi OS) | **$20.00 + S&H** | 64GB A2 microSD / 256GB PCIe M.2 NVMe SSD |
| `PLTY-T114-NP59` | **Heltec Mesh Node T114 v2 — Naughty Platypus** | **PRE-FLASHED · NAUGHTY PLATYPUS** (`nRF52840 + SX1262 + L76K GNSS`) | **$59.00 + S&H** | US 915 MHz / EU 868 MHz / Tactical Shell Kit |

### 4. Easy Holder & Receiver USD Cash-Out (`POST /api/ai-wallet/cashout`)
- Purchased or peer-received Urban Poacher Tokens held in good standing are redeemable anytime for their **current live AI Big Brain Token dollar value** at **0% platform fee** (`$1.00` minimum, `$500.00` single-transaction cap).
- **4 Payout Rails:** **ACH Direct Deposit** (1–2 business days), **PayPal / Venmo** (instant), **Instant Debit Push** (under 30 min), and **USPS Certified Check** (5–7 business days).
- **PCI-DSS v4.0 Protection:** Client-side and server-side guards reject raw 13–19 digit payment card PANs and raw bank routing/account numbers—only tokenized payout aliases or PayPal/Venmo handles are accepted.

### 5. Legal, Regulatory & Compliance Disclosures (6-Pillar Framework)
1. **SEC / Howey Non-Security Utility Token:** Urban Poacher Token (UPC) is a closed-loop software utility credit pegged 1:1 to live AI Big Brain compute value. It is **not** a security, investment contract, equity share, or legal tender, and carries zero expectation of speculative profit.
2. **FinCEN BSA / AML / OFAC & IRS 1099 Compliance:** USD cash-out redemptions are capped at **$500.00 per single transaction**, screened for OFAC sanctions & BSA/AML compliance, and subject to **IRS Form W-9 / 1099-K or 1099-MISC** tax reporting at **$600.00+ per calendar year**.
3. **UCC Stored-Value Redemption Rights:** Purchased and peer-received UPC are redeemable for USD at live parity with 0% platform fee. Free monthly Big Brain compute tokens strictly mirror monthly free Big Brain usage allowed and have **$0.00 cash surrender value**.
4. **FTC Act § 5 Consumer Protection, Zero Overdraft & 30-Day Hardware Warranty:** Every purchase, Big Brain bill, and hardware checkout shows live parity and itemized S&H before confirmation. Auto-Pay strictly pauses with zero overdraft. All pre-flashed drives and Heltec T114 v2 units include a 30-day DOA replacement warranty.
5. **PCI-DSS v4.0 & GLBA Data Minimization:** PlatyPi OS never collects, logs, or stores raw credit/debit card numbers, CVVs, or raw bank routing numbers—only tokenized aliases and SHA-256 ledger receipt hashes.
6. **CFAA (`18 U.S.C. § 1030`) & FCC Part 15 / ETSI ISM Hardware Compliance:** Pre-flashed Windows, Kali, Parrot, and Pi 5 drives and Heltec T114 v2 Naughty Platypus units are provided strictly for authorized defensive auditing, education, and regional ISM radio compliance (US 915 MHz / EU 868 MHz).

---

## Safety Boundary

PlatyPi OS is strictly **defensive, receive-only, and educational**. RF analyzers operate in passive inspection mode with zero deauth/jamming transmission or replay injection. The `/captures` workbench exports strictly defensive formats (**Wireshark `.pcap`**, **Wireshark display filter `.txt`**, **JSON**, **CSV**, and **Markdown** study reports); **Hashcat (`.hc22000`) and John the Ripper credential-cracking exports are disabled**. The Kali CLI sandbox and AI Script Builder block offensive pentesting or exploitation generation and execute validated read-only audit scripts inside jailed workspace bounds.

