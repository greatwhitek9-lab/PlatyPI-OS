# Getting Started

> **FOR AUTHORIZED USE ONLY.** Only inspect devices and environments you own or have explicit permission to assess. Keep work within the scope and time limits of that permission.

This page gets you from download to your first safe tour of the PlatyPiOS workspace. For the broader purpose and page directory, start at [Wiki Home](https://github.com/greatwhitek9-lab/PlatyPI-OS/wiki).

## Choose how to run it

PlatyPiOS has a web-based workspace and several packaged deployment paths. The current release page is the source of truth for which artifacts are available:

| Platform | Getting started |
| --- | --- |
| Raspberry Pi 4/5 | From [Releases](https://github.com/greatwhitek9-lab/PlatyPI-OS/releases), use the image or kit intended for your device and follow its bundled instructions. Image-writing erases the selected media. Back it up and double-check the target before writing. |
| Android | Install the APK from the official release. Android may ask you to permit installation from the app or browser used to open it. Revoke that temporary permission afterward if it is no longer needed. |
| Windows, macOS, Kali, or Parrot | Use only the launcher or portable kit published for your platform and follow its included instructions. Read prompts carefully; do not approve a disk write or system-level change unless you understand and intend it. |
| Local development | Use the project steps below. This is intended for developers who have reviewed the repository and its dependencies. |

Packages and platform support can change between releases. Do not assume a launcher, image, or device-specific feature is present just because it is described in an older manual.

## Run from the source repository

Install a supported Node.js environment, then from the repository root:

```bash
npm install
npm run dev
```

Open the local address printed by the development server (the configured default is `http://localhost:3000`). Stop the server with `Ctrl+C` when finished.

The optional cloud AI integration uses server-side `GEMINI_API_KEY` configuration. Review `.env.example` and the project's privacy information before enabling it. Keep API keys in a local environment file or managed secret store—never commit them, paste them into public issues, or expose them in browser code.

Useful repository commands:

```bash
npm run lint
npm run build
```

The build command creates distributable outputs and may regenerate release artifacts. See the repository [README](https://github.com/greatwhitek9-lab/PlatyPI-OS/blob/main/README.md) before publishing or distributing a build.

## First launch checklist

1. **Read the authorization notice.** Decide what system or training environment you are permitted to use.
2. **Complete first boot.** Choose a starter companion and callsign, and review safe-mode and permission choices.
3. **Start with the minimum permissions.** Network access, radio/device access, location, filesystem writes, script execution, and external tool launches are distinct capabilities. Leave anything unnecessary disabled.
4. **Follow the Cockpit Quick-Start Card.** On first load, use the dismissible Quick-Start checklist at the top of **Cockpit → Overview** to pick your **Pi Touch Display 2** preset (`Auto`, `5"`, or `7"`), jump to **Pi 5 OS Studio**, verify **Drivers**, review your **Free Monthly AI Quota**, and open the **User Guide**.
5. **Open Akademia.** Try a tutorial or a self-contained training activity to learn the interface.
6. **Create a backup.** Export a workspace snapshot before importing data, switching devices, or testing a new image.
7. **Add hardware only for a defined, authorized task.** Check the hardware inventory and driver view, then grant device access only when needed.

## Raspberry Pi Touch Display 2 (5" & 7" DSI)

Both the **5-inch (294 PPI)** and **7-inch (210 PPI)** `720×1280` DSI Touch Display 2 panels are configured automatically on the standalone Raspberry Pi 4/5 image via `/boot/firmware/platypi_os/touch2.conf`:

- `PANEL_SIZE=auto|5|7` — Auto-detects panel size (`1.35×` HiDPI scale on `5"`, native `1.0×` on `7"`).
- `ROTATION=270` — Rotates portrait `720×1280` to landscape (`0`, `90`, `180`, or `270`).
- `ENABLE_OSK=1` — Enables `squeekboard` alongside PlatyPi’s built-in Touch OSK.
- **Browser preset:** Switch live inside the **Cockpit Quick-Start Card** (`Auto` / `5"` / `7"`) or pass `?touch=pi2-5` / `?touch=pi2-7` in the kiosk URL.

## Navigation

The main navigation groups the app into six workspaces: **Cockpit**, **Recon & RF**, **Tools & CLI**, **Defense & Net**, **Akademia**, and **Device & OS**. On a smaller screen, some labels may be shortened or controls may move into menus. Use the in-app search/tools menu if a named view is not immediately visible.

The **Device & OS → User Guide** view includes interactive guidance and a downloadable PDF manual. The manual can be a better match for the exact release you have installed.

## A low-risk first session

- Review an included tutorial or training scenario.
- Check a hardening checklist for a device you administer.
- Import a packet capture you are authorized to analyze and inspect it offline.
- Review a public-record lookup for a domain you own or are explicitly authorized to assess.
- Explore the hardware inventory without enabling a radio scan.

Avoid testing on public networks, nearby devices, third-party accounts, or radio services without explicit authorization. See [Safety and Responsible Use](https://github.com/greatwhitek9-lab/PlatyPI-OS/wiki/Safety-and-Responsible-Use).
