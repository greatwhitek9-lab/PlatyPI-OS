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
| **Echidnagotchi** | **Specialist** | Ethical Hacking, Web AppSec & Authorized Pentesting | Quill-Probe Auditor → Quill-Storm Bastion Behemoth → Aether Zero-Day Sovereign | Burp Suite & OWASP ZAP, John the Ripper & Hashcat *(Authorized Audits)*, Nmap, `jwt_tool` & `ffuf` | Violet Termite Truffles |
| **Wombatgotchi** | **Specialist** | Hardware, Firmware Reversing & DFIR Forensics | Burrow Bench Tech → Iron-Burrow Obsidian Titan → Bedrock Monolith Sovereign | Binwalk & Firmware Strings, Ghidra & Radare2, Volatility 3 & Autopsy, YARA / Syft / Grype | Ironbark Root Biscuits |
| **Tassiegotchi** | **Specialist** | Bug Bounty Hunter & Responsible Disclosure Collector | Scope Tracker → Tasmanian Storm Titan → Hall-of-Fame Legend | Wildcard Safe-Harbor Scope Validator, FIRST CVSS v3.1 Scoring, CWE Triage & Disclosure Markdown | Cradle Mountain Berry Jerky |
| **CassoGotchi** | **Specialist** | Network Engineering & Infrastructure Pentest Specialist | Rainforest Route Scout → Daintree Citadel Titan → Core Backbone Sovereign | Subnet & 802.1Q VLAN ACL Audits, BGP/ASN Perimeter Recon, **OpenWrt / Pi 5 Rogue AP** (`hostapd` / `dnsmasq`) | Daintree Silicon Berries |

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

## Workspace Labs (17 Specialized Tabs)

1. **Cockpit** — Interactive 3D Gotchi stage (all 8 companions), Bond & Cyber IQ Studio, Squad Ops, Monthly CTF Arena, direct companion AI chat, Actionable Field Operations, Modular Gear & Cyber-Style, and Theme/Layout Engine.
2. **Tools** — Full **PlatyPi All-Tools & Accessibility Directory** (`Ctrl+K`) linking all utilities and keyboard shortcuts.
3. **Radar** — Interactive 3D Three.js airspace & RF skymap fusing live 1090 MHz ADS-B flights, orbital satellites, continuous Wi-Fi/BLE/GPS sensor fusion, **Heltec Mesh Node T114 v2** Meshtastic LoRa telemetry, and **Passive Wardrive Mode** featuring **Biscuit & Biscuit Pro** (`303A:1001/0002/80C2`, `CP210x`, `CH9102`) Web Serial + Host Serial bridge (`/api/live/biscuit/*`, `/dev/platypi-biscuit`) and MicroSD WiGLE `.csv`/`.log` ingestion.
4. **Captures** — Receive-only RF & packet inspection workbench: **nRF24L01+ & Sub-GHz CC1101** live spectrum waterfall, **Wi-Fi Deauth Frame Detector**, **External USB Wi-Fi Adapter & Wireshark/Npcap `.pcap` Inspector**, and **HackRF / RTL-SDR Wideband Probe**.
5. **Audio & BLE** — **Great Scott Gadgets Ubertooth One (`1D50:6002`)** BLE channel follower/promiscuous sniffer, BT Classic LAP survey & 2.4 GHz spectrum sweep (WebUSB + `/api/live/ubertooth/*`), Bluetooth SIG GATT UUID/hex decoder, HCI diagnostics, and WebAudio stereo calibration.
6. **Defense** — **OSINT Command Center** (DNS, SPF/DKIM/DMARC, RDAP/WHOIS/ASN, CT logs), **Deep Research Agent**, personal unknown-tracker safety checks, and Wi-Fi/Bluetooth/Endpoint/Privacy hardening checklists.
7. **Bug Bounty** — **Tassiegotchi** safe-harbor wildcard scope validator, prompt-driven autonomous & guided hunt workflows, FIRST CVSS v3.1 scorer, and Markdown Disclosures Vault.
8. **PvP Arena** — **6v6 Private Lab LAN Cyber Battle Arena** across isolated RFC1918 subnets.
9. **Kali CLI** — Real sandboxed **Bash / Python 3 / Node.js** shell and IDE, **SecLists & Wordlists Vault** (`rockyou.txt`, `common.txt`, `fasttrack.txt`, `directory-list-2.3-small.txt`, `subdomains-top1million-5000.txt`, `jwt-secrets.txt`, `wifipass.txt` + **Custom Wordlist Forge** staging directly into `~/wordlists/`), and **33 Cross-OS Kali / Parrot / Windows Tools** with Gotchi Assist & Fully Gotchi launches.
10. **OpenWrt AP** — **CassoGotchi** Raspberry Pi 5 / OpenWrt Pineapple-style Rogue AP (`hostapd`, `dnsmasq`, Karma probe auditing) configuration & defensive audit workbench.
11. **Tor** — Onion routing / TransProxy diagnostics and circuit verification lab.
12. **Drivers** — Host-aware hardware VID/PID & OS driver catalog (Alfa/Panda/TP-Link Wi-Fi, **Ubertooth One**, **Biscuit & Biscuit Pro**, **Heltec T114 v2**, HackRF One, RTL-SDR, Proxmark3).
13. **Scripts** — Hybrid Local (`llama.cpp` via `platypi_router.py`) + Cloud Gemini assistant, Command Conversion Table (PowerShell ↔ Bash/Termux ↔ Wireshark), Dry-Run Sandbox, and AI Token Wallet.
14. **API Keys** — Manage WiGLE, Wardrift, and optional Gemini/research keys with masked previews and `.env` export.
15. **Pi 5 OS *(Flagship)*** — Dedicated **Raspberry Pi 5 Standalone OS Builder** (`PlatyPi-Pi5-Imager.sh` & `PlatyPi-Pi4-Pi5-SD-Kit.zip` with pinned **Kali** & **Parrot** repos, `PlatyPi-5G` AP `10.42.0.1:3000`, USB-C gadget `10.55.0.1:3000`, **Touch Display 2** kiosk scaling, and SHA-256 verification).
16. **Control** — RSA-SHA256 Signed Release Integrity (`releases/release-manifest.json`), Atomic Update snapshots, Granular Permissions, Safe Mode, and Support Diagnostics.
17. **Guide** — Step-by-step setup guides for **Raspberry Pi 5 OS**, **Android Companion (`PlatyPi.apk` standalone + Pi 5 SSH Link)**, Windows, macOS, Kali, and Parrot.

---

## Flagship Raspberry Pi 5 OS & Multi-OS Release Artifacts

> **Hardened Binary Transfer Engine:** All `.zip`, `.sh`, `.run`, `.exe`, and `.apk` packages in `./releases/` are tracked in `releases/release-manifest.json` with RSA-SHA256 signatures and stream cleanly in verified chunks without truncated downloads.

| PlatyPi OS Platform | Host Support | Portable Launcher | Permanent Local Install / Output Path |
| :--- | :--- | :--- | :--- |
| **Flagship Raspberry Pi 5 OS** | Raspberry Pi 5 / Pi 4 (64-bit arm64) | `releases/PlatyPi-PiOS.run` | `releases/PlatyPi-Pi4-Pi5-SD-Kit.zip` & `PlatyPi-Pi5-Imager.sh` |
| **Android Companion** | Android 10–16 Phones & Tablets | `releases/PlatyPi.apk` (~17.1 MB offline APK) | `releases/PlatyPi-Android-APK-Kit.zip` (+ `bash PlatyPi-Termux.sh`) |
| **PlatyPi OS for Windows** | Windows 11 / Windows 10 (x64) | `releases/PlatyPi.exe` | `Launch-PlatyPi.bat` (`%LOCALAPPDATA%\PlatyPi`) |
| **PlatyPi OS for Mac** | macOS (Apple Silicon M1–M4 & Intel) | `releases/PlatyPi-macOS.command` | `Launch-PlatyPi.sh` (`~/Library/Application Support/PlatyPi`) |
| **PlatyPi OS for Kali Linux** | Kali Linux (x64 & arm64) | `releases/PlatyPi-Kali.run` | `Launch-PlatyPi.sh` (`~/.local/share/PlatyPi`) |
| **PlatyPi OS for Parrot OS** | Parrot OS Security / Home | `releases/PlatyPi-Parrot.run` | `Launch-PlatyPi.sh` (`~/.local/share/PlatyPi`) |
| **All-in-One USB Kit** | Cross-platform offline portable drive | `releases/PlatyPi-USB.zip` | Extract to USB root (`platypi_system/` + `portable-server.mjs`) |

---

## Hardware Sensor Matrix (Zero Emulation Policy)

All live RF, serial, USB, and wardriving modules strictly report real connected hardware and never fabricate synthetic scans:

- **Ubertooth One (`1D50:6002`):** WebUSB + host `ubertooth-util` / `ubertooth-btle` / `ubertooth-rx` / `ubertooth-specan` integration (`/api/live/ubertooth/*`).
- **Biscuit & Biscuit Pro Wardrivers (ESP32 / ESP32-S3):** USB VID/PID filters (`303A:1001/0002/80C2`, `10C4:EA60`, `1A86:55D4/7523`), Web Serial 115200 baud, Linux/Pi 5 `/dev/platypi-biscuit` & Windows `COM*` host bridge (`/api/live/biscuit/*`), NMEA GNSS + WiGLE CSV v1.4 parser.
- **Heltec Mesh Node T114 v2 (`nRF52840 + SX1262 + L76K GNSS`):** USB-C Serial, BLE NUS telemetry, Meshtastic packet relay, and WebUF2 firmware flasher.
- **External USB Wi-Fi / SDR:** Alfa (`AWUS036ACH` / `AWUS036ACM` / `AWUS036NHA`), Panda `PAU0F`, TP-Link `TL-WN722N`, HackRF One, RTL-SDR Blog V4, and `tshark`/Npcap capture pipelines.

---

## Local Development, Release Build & Verification

```bash
npm install                         # Install project dependencies
npm run dev                         # Express + Vite server on http://localhost:3000
npm run lint                        # TypeScript strict check (tsc --noEmit)
npx tsx --test src/utils/*.test.ts  # Runs full 336+ unit test suite across all engines
npm run build                       # Builds ./dist/ AND regenerates signed ./releases/* & PlatyPi.apk
```

Optional: copy `.env.example` to `.env` and set `GEMINI_API_KEY` (server-side proxy only) for cloud Gemini features. All offline tools, RF capture parsers, Kali CLI sandbox, SecLists Wordlists Vault, Biscuit/Ubertooth drivers, and defense checklists work locally without an API key.

---

## Safety Boundary

PlatyPi OS is strictly **defensive, receive-only, and educational**. RF analyzers operate in passive inspection mode with zero jamming or replay transmission. Exports output educational analysis formats (`tshark` display filters, WiGLE v1.4 CSV, Wardrift JSON, Markdown disclosures, and read-only audit checklists), and Kali/Script execution runs inside jailed workspace bounds.
