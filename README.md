# PlatyPi OS 1.1 — Flagship Raspberry Pi 5 OS, Offline Android APK, RF Sensor Fusion & 8-Gotchi Cyber Workspace

> **Current Release Track:** `PlatyPi OS 1.1: Reliable Offline Edition` (`v1.1.0`) · **Build Pipeline:** `npm run build` (`vite build && tsx scripts/build-release-files.ts`) → `./dist/` + `./releases/` · **Architecture:** React 19 + TypeScript + Express + Zero-Dependency Portable Node (`portable-server.mjs`)

**PlatyPi OS** is a strictly defensive, receive-only, and educational cybersecurity companion workspace led by the **Flagship Raspberry Pi 5 OS** and the **100% local offline Android Companion (`PlatyPi.apk`)**, featuring **eight evolving Aussie cyber companions** (**Platygotchi**, **Koalagotchi**, **Gatorgotchi**, **Dingogotchi**, **Echidnagotchi**, **Wombatgotchi**, **Tassiegotchi**, and **CassoGotchi**), persistent companion bonding and multi-Gotchi squad ops, monthly CTFs with Evolution Points, live RF/spectrum inspection (**Ubertooth One `1D50:6002`**, **Biscuit & Biscuit Pro ESP32/ESP32-S3 Wardrivers**, **Heltec Mesh Node T114 v2**, **nRF24L01+**, **Sub-GHz CC1101**, **Wireshark/Npcap**, **HackRF/RTL-SDR**), **Kali CLI & SecLists Wordlists Vault (`rockyou.txt`)**, **OpenWrt AP Rogue-Audit Workbench**, **Bug Bounty Disclosure Vault**, **6v6 PvP Security Arena**, and Hybrid Local + Cloud AI.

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
| `releases/` | Synchronized release outputs: `PlatyPi.apk`, `PlatyPi.exe`, `PlatyPi-macOS.command`, `PlatyPi-Kali.run`, `PlatyPi-Parrot.run`, `PlatyPi-PiOS.run`, `PlatyPi-Termux.sh`, `PlatyPi-USB.zip`, `PlatyPi-Pi4-Pi5-SD-Kit.zip`, `PlatyPi-Android-APK-Kit.zip`, `platypi-rpi-imager.json`, and `release-manifest.json` |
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
6. **Device & OS (`Pi 5 OS & APK`, `Control Center`, `User Guide`)** — Flagship **Raspberry Pi 5 OS** SSD builder, **Windows & Kali/Parrot** writable USB overlays (`RUN-PLATYPI-LIVE.bat`/`.sh`), universal **Android APK (`PlatyPi.apk`)**, **Control Center** SHA-256 verification, and interactive + downloadable PDF **User Manual (`public/PlatyPi-OS-1.1-User-Manual.pdf`)**.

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

```bash
npm install                              # Install project dependencies
npm run dev                              # Express + Vite server on http://localhost:3000
npm run lint                             # TypeScript strict check (tsc --noEmit)
npx tsx scripts/build-user-manual-pdf.ts # Regenerate public/PlatyPi-OS-1.1-User-Manual.pdf
npx tsx --test src/utils/*.test.ts       # Run engine unit test suites
npm run build                            # Builds ./dist/ AND regenerates signed ./releases/* & PlatyPi.apk
```

Optional: copy `.env.example` to `.env` and set `GEMINI_API_KEY` (server-side proxy only) for cloud Gemini features (including the Plain-English Defensive Script Builder in Kali CLI, which also includes a deterministic offline fallback). All RF capture parsers, Unified Wi-Fi Monitor, `/captures` Wireshark exports, Kali CLI sandbox, SecLists Wordlists Vault, Biscuit/Ubertooth/MT7921AU drivers, and defense checklists work locally without an API key.

---

## Safety Boundary

PlatyPi OS is strictly **defensive, receive-only, and educational**. RF analyzers operate in passive inspection mode with zero deauth/jamming transmission or replay injection. The `/captures` workbench exports strictly defensive formats (**Wireshark `.pcap`**, **Wireshark display filter `.txt`**, **JSON**, **CSV**, and **Markdown** study reports); **Hashcat (`.hc22000`) and John the Ripper credential-cracking exports are disabled**. The Kali CLI sandbox and AI Script Builder block offensive pentesting or exploitation generation and execute validated read-only audit scripts inside jailed workspace bounds.
