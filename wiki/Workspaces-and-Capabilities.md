# Workspaces and Capabilities

> **FOR AUTHORIZED USE ONLY.** The tools described here are for learning and defensive work within an explicitly authorized scope. A feature being present does not grant permission to use it against a particular target.

PlatyPiOS organizes its interface into six workspaces. Feature availability depends on the running platform, granted permissions, connected hardware, and optional services. For installation, see [Getting Started](https://github.com/greatwhitek9-lab/PlatyPI-OS/wiki/Getting-Started).

## Cockpit

The Cockpit is the home base for the operator's workspace and companions.

- **Overview:** first-run **Quick-Start Card** (`Auto`/`5"`/`7"` Pi Touch Display 2 presets, drivers check, free monthly AI quota, guide link), companion stage, skills and progression, bonding, and squad features.
- **Hardware Gear:** personal inventory of supported radio, sensor, and other equipment. This is an inventory and navigation aid, not a compatibility guarantee.
- **Scripts:** script drafting and conversion helpers, including safety-oriented review features.
- **Personalization:** cyberpunk color themes, layouts, accessibility, and display preferences.

Companion profiles provide thematic guidance and training structure. They do not operate autonomously as a substitute for an informed operator.

## Recon & RF

This workspace brings together signal visualization, capture review, and radio-oriented tools. Use it only with receivers and data that you are permitted to use.

- **Radar Skymap:** visualizes supported live or externally supplied data. Location or a compatible data source may be needed. No display of a signal should be taken as proof of identity, authorization, or safety.
- **Captures:** review supported packet captures and related exports. Analysis can reveal sensitive information; store and share capture files accordingly.
- **Audio & BLE:** device-dependent Bluetooth Low Energy and audio inspection tools. Use only with your own equipment or a specifically authorized test setup.
- **API Keys:** settings for optional third-party integrations. Treat keys as secrets and remove them when no longer needed.

Some live views require compatible hardware, drivers, browser APIs, host services, or network access. The presence of an interface alone does not mean that a scan is running or that any external data is accurate.

## Tools & CLI

- **GitHub Tools:** browse a curated catalog of security-related projects and references.
- **Kali CLI:** a workspace-oriented terminal and script workflow with defensive guardrails. Treat generated commands and scripts as untrusted until reviewed. Do not run code you do not understand.
- **Drivers:** inspect supported hardware and review platform-specific driver information.
- **Bug Bounty:** record program scope, triage notes, and disclosure material. A program's written policy defines what is authorized; the app's scope notes do not replace it.

Before using any command or script feature, confirm its target, effects, and permissions. Avoid elevated privileges unless a documented, authorized task requires them.

## Defense & Net

- **Defense Lab:** defensive checklists, passive public-record context, and research-oriented summaries.
- **OpenWrt AP:** network configuration review and lab-oriented diagnostics for equipment you administer.
- **Tor:** privacy-oriented browser or service diagnostics. Tor does not make unlawful or out-of-scope activity permissible.

Passive records and automated summaries can be incomplete or stale. Verify important findings through authoritative sources and your own administrative records.

## Akademia

- **Training Hub:** guided lessons and skill drills.
- **Versus Arena:** opt-in practice scenarios and cyber-range activities.
- **Tutorials:** visual guides and walkthroughs for learning the interface and setting up lab environments.

Use the provided training environment rather than real third-party infrastructure. For multi-user sessions, make sure every participant understands the scope and consents to the exercise.

## Device & OS

- **Pi 5 OS & APK:** platform and image-building options exposed by the current release.
- **Control Center:** release verification, update and health information, and diagnostics.
- **User Guide:** interactive handbook and downloadable manual.

Flash or build only to media you intend to erase. Verify release files and follow the instructions packaged for your platform.

## Typical defensive workflows

### Review a capture you are allowed to handle

1. Confirm who owns the capture and what analysis is permitted.
2. Open **Recon & RF → Captures** and import the file or choose an available local capture.
3. Review only the information relevant to the task.
4. Export a report only if needed, store it securely, and remove working copies under your data-handling policy.

### Document a defensive review

1. Confirm the system owner and written scope.
2. Use **Defense & Net → Defense Lab** to work through relevant checklists or passive context.
3. Record evidence, limitations, and remediation recommendations without collecting unnecessary personal data.
4. Keep notes and exports in an approved location.

### Learn in a contained lab

1. Open **Akademia → Tutorials** or **Training Hub**.
2. Use a supplied scenario or isolated environment you control.
3. Stop the activity if its behavior or scope differs from what participants agreed to.
4. Summarize lessons learned without reusing them against unapproved targets.

## Hardware expectations

Live operation depends on model, firmware, drivers, browser support, operating system, and power. Consult the current repository [README](https://github.com/greatwhitek9-lab/PlatyPI-OS/blob/main/README.md), in-app driver view, and release notes before buying or connecting equipment. Start with receive-only observation, use the minimum access necessary, and disconnect equipment when the task is over.

## Urban Poacher Token System, AI Big Brain Billing & Storefront

Open **Urban Poacher AI Tokens** from the footer or header wallet pill to manage AI compute credits, billing, pre-flashed hardware, cash-out, and compliance:

- **Live Parity & 1:1 Free Monthly Quota:** `1 Urban Poacher Token (UPC) = 1 AI Big Brain Token = $0.0100 USD` default (synced via `GET /api/ai-wallet/rate`). Your **Free Monthly Tokens** (default `500`) strictly equal monthly free AI Big Brain compute usage allowed, reset monthly, and hold **$0.00 cash surrender value**.
- **Spend Order & Typical AI Costs:** Free Monthly Allowance draws first, then permanent purchased/received UPC. **Local AI (`llama.cpp` / Ollama): `0 UPC`** · **Standard Cloud: `15 UPC` (~`$0.15`)** · **Heavy `--big`: `35 UPC` (~`$0.35`)**.
- **Zero-Overdraft Auto-Pay (`HTTP 402`):** Balances never go negative. If a Big Brain task exceeds available tokens, it pauses safely with the estimated shortfall and a 1-click **Add Tokens to Finish** checkout flow.
- **Buy Tokens & Bundles:** 0% platform fee via Credit/Debit Card, Apple Pay/Google Pay, Bank ACH, or PayPal/Venmo, plus discounted bundle packs (`500 / $5.00`, `1,500 / $12.00`, `5,000 / $30.00`).
- **Pre-Flashed Hardware Storefront (`$20+` + S&H, 30-day DOA warranty):** Separate listings for **Windows**, **Kali**, and **Parrot** Zero=Trace drives (`$20`), **Raspberry Pi 5 Full OS** microSD/NVMe (`$20`), and **Heltec Mesh Node T114 v2 — Naughty Platypus** (`$59`).
- **0% Fee USD Cash-Out & Legal:** Purchased/received UPC redeem anytime (`$1.00` min, `$500.00` single-tx cap, IRS `1099` notice at `$600+/yr`, PCI-DSS v4.0 tokenized aliases only). UPC is a closed-loop non-security utility credit (SEC/Howey, FinCEN BSA/AML/OFAC, UCC, FTC Act § 5, PCI-DSS v4.0 / GLBA, and CFAA / FCC Part 15 / ETSI ISM).
