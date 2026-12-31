/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import {
  SAFE_MODULE_NAME_REGEX,
  SAFE_PKG_NAME_REGEX,
  type TargetOsId,
} from './driverManagerEngine.ts';
import { verifyAndInstallDriverOnHost } from './driverManagerServer.ts';
import {
  buildDriverInstallPlanForProfile,
  buildHardwareModeSetupScript,
  getModeOption,
  HARDWARE_SETUP_PROFILES,
  isModeAvailableForProfile,
  matchProfileInBusLines,
  parseHciconfigOutput,
  parseIwDevOutput,
  resolveSetupProfileForItem,
  SAFE_HCI_REGEX,
  SAFE_IFACE_REGEX,
  type HardwareAutoSetupResult,
  type HardwareSetupStep,
} from './hardwareAutoSetupEngine.ts';
import type { HardwareCategoryId } from './hardwareInventoryEngine.ts';

const execFileAsync = promisify(execFile);

async function runSafeCommand(
  cmd: string,
  args: string[],
  timeoutMs = 4000
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      timeout: timeoutMs,
      maxBuffer: 256 * 1024,
      shell: false,
      windowsHide: true,
    });
    return {
      ok: true,
      stdout: String(stdout ?? ''),
      stderr: String(stderr ?? ''),
    };
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; message?: string };
    return {
      ok: false,
      stdout: String(e?.stdout ?? ''),
      stderr: String(e?.stderr ?? e?.message ?? ''),
    };
  }
}

async function hasBinary(name: string): Promise<boolean> {
  if (!/^[a-z0-9._-]+$/i.test(name)) return false;
  const checker = process.platform === 'win32' ? 'where' : 'which';
  const res = await runSafeCommand(checker, [name], 1500);
  return res.ok && res.stdout.trim().length > 0;
}

function listSerialDeviceNodes(): string[] {
  if (process.platform !== 'linux') return [];
  try {
    return fs
      .readdirSync('/dev')
      .filter((name) => /^(ttyUSB|ttyACM)\d+$/.test(name))
      .map((name) => `/dev/${name}`);
  } catch {
    return [];
  }
}

function isLinuxIfacePromiscuous(ifaceName: string): boolean {
  if (process.platform !== 'linux' || !SAFE_IFACE_REGEX.test(ifaceName)) return false;
  try {
    const flagsRaw = fs.readFileSync(`/sys/class/net/${ifaceName}/flags`, 'utf8').trim();
    const flagsVal = Number.parseInt(flagsRaw, 16);
    // Linux IFF_PROMISC == 0x100
    return Number.isFinite(flagsVal) && (flagsVal & 0x100) !== 0;
  } catch {
    return false;
  }
}

function findMatchingSysfsWifiIface(profileUsbIds: string[], candidates: ReturnType<typeof parseIwDevOutput>): ReturnType<typeof parseIwDevOutput>[number] | null {
  if (candidates.length === 0) return null;
  if (process.platform === 'linux' && profileUsbIds.length > 0) {
    const normalizedIds = profileUsbIds.map((id) => id.toLowerCase());
    for (const candidate of candidates) {
      try {
        const ueventPath = `/sys/class/net/${candidate.name}/device/uevent`;
        if (!fs.existsSync(ueventPath)) continue;
        const uevent = fs.readFileSync(ueventPath, 'utf8').toLowerCase();
        // Format in USB uevent: PRODUCT=bda/8812/0
        const prodMatch = /product=([0-9a-f]+)\/([0-9a-f]+)\//i.exec(uevent);
        if (prodMatch) {
          const vid = prodMatch[1].padStart(4, '0');
          const pid = prodMatch[2].padStart(4, '0');
          if (normalizedIds.includes(`${vid}:${pid}`)) {
            return candidate;
          }
        }
      } catch {
        // Ignore unreadable sysfs entries
      }
    }
  }
  return null;
}

interface WindowsNetAdapterInfo {
  Name?: string;
  InterfaceDescription?: string;
  Status?: string;
}

async function queryWindowsUsbAndNetAdapters(): Promise<{
  usbLines: string[];
  netAdapters: WindowsNetAdapterInfo[];
}> {
  const usbLines: string[] = [];
  let netAdapters: WindowsNetAdapterInfo[] = [];

  const [pnpRes, netRes] = await Promise.all([
    runSafeCommand(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -match "^USB\\\\" } | Select-Object -First 48 | ForEach-Object { "$($_.Class) | $($_.FriendlyName) | $($_.InstanceId)" }',
      ],
      4000
    ),
    runSafeCommand(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-NetAdapter -Physical | Select-Object Name, InterfaceDescription, Status | ConvertTo-Json -Compress',
      ],
      4000
    ),
  ]);

  if (pnpRes.ok) {
    for (const raw of pnpRes.stdout.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      // Convert USB\VID_0BDA&PID_8812 to also contain 0bda:8812 so matchProfileInBusLines hits both
      const vidPid = /vid_([0-9a-f]{4})&pid_([0-9a-f]{4})/i.exec(line);
      usbLines.push(vidPid ? `${line} (${vidPid[1].toLowerCase()}:${vidPid[2].toLowerCase()})` : line);
    }
  }

  if (netRes.ok && netRes.stdout.trim()) {
    try {
      const parsed = JSON.parse(netRes.stdout.trim());
      netAdapters = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      // Ignore malformed JSON
    }
  }

  return { usbLines, netAdapters };
}

function findMatchingSysfsSerial(profileUsbIds: string[], serialNodes: string[]): string | null {
  if (process.platform !== 'linux' || profileUsbIds.length === 0) return null;
  const normalizedIds = profileUsbIds.map((id) => id.toLowerCase());
  for (const node of serialNodes) {
    const base = node.replace('/dev/', '');
    try {
      const ueventPath = `/sys/class/tty/${base}/device/uevent`;
      if (!fs.existsSync(ueventPath)) continue;
      const uevent = fs.readFileSync(ueventPath, 'utf8').toLowerCase();
      const prodMatch = /product=([0-9a-f]+)\/([0-9a-f]+)\//i.exec(uevent);
      if (prodMatch) {
        const vid = prodMatch[1].padStart(4, '0');
        const pid = prodMatch[2].padStart(4, '0');
        if (normalizedIds.includes(`${vid}:${pid}`)) {
          return node;
        }
      }
    } catch {
      // Ignore unreadable sysfs entries
    }
  }
  return null;
}

export interface AutoSetupRequestParams {
  itemId: string;
  name?: string;
  chipset?: string;
  category?: HardwareCategoryId;
  requestedMode?: string;
  targetOs?: TargetOsId;
  executeModeSwitch?: boolean;
  confirmedDriverInstall?: boolean;
}

/**
 * Real host detection, driver verification, optional user-confirmed driver installation,
 * and safe mode configuration for a checked-off PlatyPiOS hardware item.
 * Strictly reports "Device not found" whenever the OS does not physically detect the item.
 */
export async function detectAndConfigureHardwareItem(
  params: AutoSetupRequestParams
): Promise<HardwareAutoSetupResult> {
  const checkedAt = new Date().toISOString();
  const profile = resolveSetupProfileForItem({
    id: params.itemId,
    name: params.name ?? params.itemId,
    chipset: params.chipset ?? 'Generic',
    category: params.category ?? 'wifi',
  });
  const mode = getModeOption(profile, params.requestedMode);
  const targetOs: TargetOsId = params.targetOs ?? 'kali-debian';
  const platform = process.platform;
  const isLinux = platform === 'linux';
  const isElevated = typeof process.getuid === 'function' ? process.getuid() === 0 : false;
  const executeModeSwitch = params.executeModeSwitch !== false;
  const confirmedDriverInstall = params.confirmedDriverInstall === true;

  const steps: HardwareSetupStep[] = [];
  let usbLines: string[] = [];
  let pciLines: string[] = [];
  const loadedModules: Set<string> = new Set();
  let wifiInterfaces = parseIwDevOutput('');
  let hciInterfaces = parseHciconfigOutput('');
  let serialNodes: string[] = [];
  let hostSupportsDirectUsb = false;

  // 1. Hardware Bus Detection (strictly non-destructive)
  let winNetAdapters: WindowsNetAdapterInfo[] = [];

  if (isLinux) {
    const [hasLsusb, hasLspci, hasLsmod, hasIw, hasHciconfig] = await Promise.all([
      hasBinary('lsusb'),
      hasBinary('lspci'),
      hasBinary('lsmod'),
      hasBinary('iw'),
      hasBinary('hciconfig'),
    ]);

    if (hasLsusb) {
      const usbRes = await runSafeCommand('lsusb', [], 2500);
      if (usbRes.ok) {
        usbLines = usbRes.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 64);
        hostSupportsDirectUsb = usbLines.length > 0;
      }
    }

    if (hasLspci) {
      const pciRes = await runSafeCommand('lspci', ['-nn'], 2500);
      if (pciRes.ok) {
        pciLines = pciRes.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => /(network|wireless|bluetooth|usb|serial|ethernet)/i.test(l))
          .slice(0, 48);
      }
    }

    if (hasLsmod) {
      const modRes = await runSafeCommand('lsmod', [], 2000);
      if (modRes.ok) {
        for (const line of modRes.stdout.split(/\r?\n/).slice(1)) {
          const modName = (line.trim().split(/\s+/)[0] ?? '').toLowerCase();
          if (modName) loadedModules.add(modName);
        }
      }
    }

    if (hasIw && profile.category === 'wifi') {
      const iwRes = await runSafeCommand('iw', ['dev'], 2500);
      if (iwRes.ok) {
        wifiInterfaces = parseIwDevOutput(iwRes.stdout);
      }
    }

    if (hasHciconfig && profile.category === 'ble') {
      const hciRes = await runSafeCommand('hciconfig', [], 2500);
      if (hciRes.ok) {
        hciInterfaces = parseHciconfigOutput(hciRes.stdout);
      }
    }

    if (profile.category === 'mcu' || profile.category === 'gps' || profile.category === 'sdr') {
      serialNodes = listSerialDeviceNodes();
    }
  } else if (platform === 'win32') {
    const winData = await queryWindowsUsbAndNetAdapters();
    usbLines = winData.usbLines;
    winNetAdapters = winData.netAdapters;
    hostSupportsDirectUsb = usbLines.length > 0 || winNetAdapters.length > 0;
  }

  // Strictly match against OS hardware bus — NEVER guess or fake connectivity
  const busMatch = matchProfileInBusLines(profile, usbLines, pciLines);
  let detected = busMatch.detected;
  let detectedVia: HardwareAutoSetupResult['detectedVia'] = busMatch.via;
  let matchedDeviceLine: string | null = busMatch.matchedLine;
  let interfaceName: string | null = null;
  let currentMode: string | null = null;

  // Bind exact OS interface ONLY if bus confirmed the device OR sysfs VID:PID confirms it
  if (profile.category === 'wifi' && wifiInterfaces.length > 0) {
    const sysfsMatch = findMatchingSysfsWifiIface(profile.usbIds, wifiInterfaces);
    if (sysfsMatch) {
      detected = true;
      detectedVia = 'iw';
      interfaceName = sysfsMatch.name;
      currentMode =
        sysfsMatch.type === 'managed' && isLinuxIfacePromiscuous(sysfsMatch.name)
          ? 'promiscuous'
          : sysfsMatch.type;
      matchedDeviceLine =
        matchedDeviceLine ?? `${sysfsMatch.name} (${sysfsMatch.phy}, ${currentMode})`;
    } else if (detected) {
      // Bus matched the exact USB/PCI hardware; select best matching interface name for it
      const candidate =
        wifiInterfaces.find((w) => /^wlx/i.test(w.name)) ??
        wifiInterfaces.find((w) => w.name !== 'wlan0') ??
        wifiInterfaces[0];
      if (candidate) {
        interfaceName = candidate.name;
        currentMode =
          candidate.type === 'managed' && isLinuxIfacePromiscuous(candidate.name)
            ? 'promiscuous'
            : candidate.type;
      }
    }
  } else if (platform === 'win32' && profile.category === 'wifi' && winNetAdapters.length > 0) {
    const hints = profile.usbMatchHints.map((h) => h.toLowerCase());
    const matchedNet = winNetAdapters.find((n) => {
      const desc = `${n.Name ?? ''} ${n.InterfaceDescription ?? ''}`.toLowerCase();
      return hints.some((h) => h.length >= 3 && desc.includes(h));
    });
    if (matchedNet) {
      detected = true;
      detectedVia = detectedVia === 'none' ? 'usb' : detectedVia;
      interfaceName = matchedNet.Name ?? null;
      currentMode = matchedNet.Status === 'Up' ? 'managed' : 'down';
      matchedDeviceLine =
        matchedDeviceLine ??
        `${matchedNet.Name ?? 'Wi-Fi'} (${matchedNet.InterfaceDescription ?? profile.chipset})`;
    }
  } else if (profile.category === 'ble' && detected && hciInterfaces.length > 0) {
    const externalHci = hciInterfaces.find((h) => h.name !== 'hci0') ?? hciInterfaces[0];
    if (externalHci) {
      interfaceName = externalHci.name;
      currentMode = externalHci.isUp ? 'hci-up' : 'down';
    }
  } else if (
    (profile.category === 'mcu' || profile.category === 'gps' || profile.itemId === 'sdr-heltect114') &&
    serialNodes.length > 0
  ) {
    const matchedSerial = findMatchingSysfsSerial(profile.usbIds, serialNodes);
    if (matchedSerial) {
      detected = true;
      detectedVia = 'serial';
      interfaceName = matchedSerial;
      matchedDeviceLine = matchedDeviceLine ?? matchedSerial;
    } else if (detected) {
      interfaceName = serialNodes[0];
    }
  }

  if (profile.itemId === 'mcu-pi5' && isLinux) {
    try {
      const model = fs.readFileSync('/proc/device-tree/model', 'utf8').replace(/\0/g, '').trim();
      if (/raspberry pi/i.test(model)) {
        detected = true;
        detectedVia = 'pci';
        matchedDeviceLine = model;
        currentMode = 'host-ready';
      }
    } catch {
      // Not running directly on Raspberry Pi hardware
    }
  }

  steps.push({
    id: 'detect',
    label: 'Hardware Detection',
    status: detected ? 'ok' : 'error',
    detail: detected
      ? `Device found: ${profile.chipset}${matchedDeviceLine ? ` (${matchedDeviceLine})` : ''}.`
      : hostSupportsDirectUsb
      ? `Device not found: ${profile.chipset} was not physically detected on the OS USB/PCI bus.`
      : `Device not found: no matching hardware detected (${platform} exposes no direct USB bus passthrough here).`,
  });

  // 2. Driver & Kernel Module Verification
  const safeModules = profile.kernelModules.filter((m) => SAFE_MODULE_NAME_REGEX.test(m));
  const missingModules: string[] = [];
  const availableUnloadedModules: string[] = [];
  const missingPackages: string[] = [];
  let driverStatus: HardwareAutoSetupResult['driverStatus'] =
    profile.driverId || safeModules.length > 0 ? 'unknown' : 'not-required';

  if (isLinux && (safeModules.length > 0 || profile.driverId)) {
    const hasModinfo = await hasBinary('modinfo');
    for (const mod of safeModules) {
      const isLoaded = loadedModules.has(mod.toLowerCase());
      if (isLoaded) continue;
      if (hasModinfo) {
        const modinfoRes = await runSafeCommand('modinfo', ['-n', mod], 2000);
        if (modinfoRes.ok && modinfoRes.stdout.trim().length > 0) {
          availableUnloadedModules.push(mod);
        } else {
          missingModules.push(mod);
        }
      } else {
        missingModules.push(mod);
      }
    }

    const preliminaryPlan = buildDriverInstallPlanForProfile(profile, targetOs, [], []);
    if (preliminaryPlan && targetOs === 'kali-debian') {
      const hasDpkg = await hasBinary('dpkg-query');
      if (hasDpkg) {
        for (const pkg of preliminaryPlan.packages.filter((p) => SAFE_PKG_NAME_REGEX.test(p))) {
          const res = await runSafeCommand('dpkg-query', ['-W', '-f=${Status}', pkg], 2000);
          if (!res.ok || !res.stdout.includes('install ok installed')) {
            missingPackages.push(pkg);
          }
        }
      }
    }

    const hasLoadedOrAvailableModule =
      safeModules.length === 0 ||
      safeModules.some((m) => loadedModules.has(m.toLowerCase()) || availableUnloadedModules.includes(m));

    if (hasLoadedOrAvailableModule && missingPackages.length === 0) {
      driverStatus = 'installed';
    } else if (missingModules.length > 0 || missingPackages.length > 0) {
      driverStatus = 'missing';
    }
  }

  const driverInstallPlan = buildDriverInstallPlanForProfile(
    profile,
    targetOs,
    missingModules,
    missingPackages
  );

  // 3. User-Confirmed Automatic Driver Installation (NEVER runs without confirmedDriverInstall === true!)
  let driverInstalledThisRun = false;
  if (confirmedDriverInstall && driverStatus === 'missing' && profile.driverId) {
    const installResult = await verifyAndInstallDriverOnHost({
      driverId: profile.driverId,
      targetOs,
      executeOnHost: true,
    });
    if (installResult.action === 'installed' || installResult.action === 'already-installed') {
      driverStatus = 'installed';
      driverInstalledThisRun = true;
      steps.push({
        id: 'driver',
        label: 'Driver Verification & Install',
        status: 'ok',
        detail: installResult.message,
      });
    } else {
      steps.push({
        id: 'driver',
        label: 'Driver Verification & Install',
        status: 'warn',
        detail: installResult.message,
      });
    }
  } else if (driverStatus === 'missing') {
    const summaryParts: string[] = [];
    if (missingPackages.length > 0) summaryParts.push(`packages: ${missingPackages.join(', ')}`);
    if (missingModules.length > 0) summaryParts.push(`modules: ${missingModules.join(', ')}`);
    steps.push({
      id: 'driver',
      label: 'Driver Verification',
      status: 'warn',
      detail: `Missing driver components (${summaryParts.join(' · ') || 'kernel driver'}). Confirmation required before installing.`,
    });
  } else if (driverStatus === 'installed') {
    steps.push({
      id: 'driver',
      label: 'Driver Verification',
      status: 'ok',
      detail:
        availableUnloadedModules.length > 0
          ? `Driver available on host (${availableUnloadedModules.join(', ')} ready to load once device is plugged in).`
          : `Driver and kernel modules are installed on this host.`,
    });
  } else {
    steps.push({
      id: 'driver',
      label: 'Driver Verification',
      status: 'skipped',
      detail: `Driver check deferred until ${profile.chipset} is physically connected.`,
    });
  }

  // 4. Automatic Setup & Mode Switching (ONLY runs when OS physically detected the device)
  let modeApplied = false;
  let needsElevation = false;

  const modeAvailability = isModeAvailableForProfile(profile, mode.id, platform);

  if (detected && executeModeSwitch && driverStatus !== 'missing') {
    if (!modeAvailability.available) {
      steps.push({
        id: 'mode',
        label: 'Mode Setup',
        status: 'warn',
        detail: modeAvailability.reason ?? `${mode.shortLabel} mode is not available for ${profile.displayName} on ${platform}.`,
      });
    } else if (isLinux && isElevated) {
      for (const mod of availableUnloadedModules) {
        if (SAFE_MODULE_NAME_REGEX.test(mod)) {
          await runSafeCommand('modprobe', [mod], 4000);
        }
      }

      if (profile.category === 'wifi' && interfaceName && SAFE_IFACE_REGEX.test(interfaceName)) {
        if (mode.id === 'promiscuous') {
          if (currentMode === 'promiscuous') {
            modeApplied = true;
            steps.push({
              id: 'mode',
              label: 'Mode Setup',
              status: 'ok',
              detail: `${interfaceName} is already in promiscuous mode.`,
            });
          } else {
            await runSafeCommand('ip', ['link', 'set', interfaceName, 'down'], 3000);
            const managedRes = await runSafeCommand('iw', ['dev', interfaceName, 'set', 'type', 'managed'], 3500);
            await runSafeCommand('ip', ['link', 'set', interfaceName, 'up'], 3000);
            const promiscRes = await runSafeCommand('ip', ['link', 'set', interfaceName, 'promisc', 'on'], 3000);
            if (managedRes.ok && promiscRes.ok) {
              currentMode = 'promiscuous';
              modeApplied = true;
              steps.push({
                id: 'mode',
                label: 'Mode Setup',
                status: 'ok',
                detail: `Switched ${interfaceName} into promiscuous mode (IFF_PROMISC enabled).`,
              });
            } else {
              steps.push({
                id: 'mode',
                label: 'Mode Setup',
                status: 'error',
                detail: `Could not enable promiscuous mode on ${interfaceName} (${promiscRes.stderr.trim().slice(0, 120) || managedRes.stderr.trim().slice(0, 120) || 'adapter busy'}).`,
              });
            }
          }
        } else {
          const desiredIwMode = mode.id === 'managed' ? 'managed' : 'monitor';
          if (currentMode === desiredIwMode) {
            modeApplied = true;
            steps.push({
              id: 'mode',
              label: 'Mode Setup',
              status: 'ok',
              detail: `${interfaceName} is already in ${desiredIwMode === 'managed' ? 'regular (managed)' : desiredIwMode} mode.`,
            });
          } else {
            await runSafeCommand('ip', ['link', 'set', interfaceName, 'down'], 3000);
            const setRes = await runSafeCommand('iw', ['dev', interfaceName, 'set', 'type', desiredIwMode], 3500);
            await runSafeCommand('ip', ['link', 'set', interfaceName, 'promisc', 'off'], 2500);
            await runSafeCommand('ip', ['link', 'set', interfaceName, 'up'], 3000);
            if (setRes.ok) {
              currentMode = desiredIwMode;
              modeApplied = true;
              steps.push({
                id: 'mode',
                label: 'Mode Setup',
                status: 'ok',
                detail: `Switched ${interfaceName} into ${desiredIwMode === 'managed' ? 'regular (managed)' : desiredIwMode} mode.`,
              });
            } else {
              steps.push({
                id: 'mode',
                label: 'Mode Setup',
                status: 'error',
                detail: `Could not switch ${interfaceName} to ${desiredIwMode} mode (${setRes.stderr.trim().slice(0, 120) || 'adapter busy'}).`,
              });
            }
          }
        }
      } else if (profile.category === 'ble' && interfaceName && SAFE_HCI_REGEX.test(interfaceName)) {
        await runSafeCommand('rfkill', ['unblock', 'bluetooth'], 2500);
        const upRes = await runSafeCommand('hciconfig', [interfaceName, 'up'], 2500);
        if (upRes.ok) {
          currentMode = mode.id;
          modeApplied = true;
          steps.push({
            id: 'mode',
            label: 'Mode Setup',
            status: 'ok',
            detail: `Activated ${interfaceName} for ${mode.shortLabel}.`,
          });
        } else {
          steps.push({
            id: 'mode',
            label: 'Mode Setup',
            status: 'warn',
            detail: `Unable to activate ${interfaceName} automatically.`,
          });
        }
      } else {
        currentMode = mode.id;
        modeApplied = true;
        steps.push({
          id: 'mode',
          label: 'Mode Setup',
          status: 'ok',
          detail: `Device connected and prepared for ${mode.shortLabel}.`,
        });
      }
    } else if (isLinux && !isElevated) {
      needsElevation = true;
      steps.push({
        id: 'mode',
        label: 'Mode Setup',
        status: 'warn',
        detail: `Administrator (root) privileges are required to switch ${interfaceName ?? profile.chipset} into ${mode.shortLabel}.`,
      });
    } else {
      needsElevation = true;
      steps.push({
        id: 'mode',
        label: 'Mode Setup',
        status: 'pending',
        detail: `Mode script prepared for ${mode.shortLabel} on ${targetOs}.`,
      });
    }
  } else if (!detected) {
    steps.push({
      id: 'mode',
      label: 'Mode Setup',
      status: 'skipped',
      detail: `Skipped — device not found on OS bus.`,
    });
  } else if (driverStatus === 'missing') {
    steps.push({
      id: 'mode',
      label: 'Mode Setup',
      status: 'pending',
      detail: `Queued — will switch to ${mode.shortLabel} after driver installation is confirmed.`,
    });
  }

  // 5. Final Verification Step — STRICTLY truthful connectivity status
  const script = buildHardwareModeSetupScript({
    profile,
    mode,
    interfaceName,
    driverPlan: driverInstallPlan,
  });

  const needsDriverConfirmation =
    driverStatus === 'missing' && !confirmedDriverInstall && driverInstallPlan !== null;

  let state: HardwareAutoSetupResult['state'];
  let message: string;

  if (!detected) {
    state = needsDriverConfirmation ? 'needs-driver-confirm' : 'not-detected';
    message = hostSupportsDirectUsb
      ? `Device not found — ${profile.chipset} was not physically detected by the OS. Plug it in and tap Re-Scan.`
      : `Device not found — ${profile.chipset} was not detected by this host OS (${platform}). Plug it in locally on your Pi 5 / Kali rig or tap WebUSB Detect.`;
  } else if (driverInstalledThisRun && modeApplied) {
    state = 'detected-ready';
    message = `Device connected — installed missing driver, detected ${profile.chipset}, and switched to ${mode.shortLabel}.`;
  } else if (needsDriverConfirmation) {
    state = 'needs-driver-confirm';
    message = `Device found (drivers missing) — ${profile.chipset} detected by the OS, but required drivers are missing. Confirm installation to auto-install and set ${mode.shortLabel}.`;
  } else if (modeApplied) {
    state = 'detected-ready';
    message = `Device connected — ${profile.chipset} detected by the OS${interfaceName ? ` (${interfaceName})` : ''} and set to ${mode.shortLabel}.`;
  } else if (needsElevation) {
    state = 'needs-privilege';
    message = `Device found — ${profile.chipset} detected by the OS, but root/sudo is needed to switch into ${mode.shortLabel}.`;
  } else {
    state = 'detected-ready';
    message = `Device found — ${profile.chipset} physically detected by the OS.`;
  }

  steps.push({
    id: 'verify',
    label: 'Readiness Check',
    status: detected && modeApplied ? 'ok' : detected ? 'warn' : 'error',
    detail: message,
  });

  return {
    ok: true,
    itemId: profile.itemId,
    displayName: profile.displayName,
    chipset: profile.chipset,
    category: profile.category,
    state,
    detected,
    detectedVia,
    matchedDeviceLine,
    interfaceName,
    currentMode,
    targetMode: mode.id,
    targetModeLabel: mode.label,
    modeApplied,
    needsElevation,
    driverStatus,
    needsDriverConfirmation,
    driverInstallPlan,
    hostPlatform: platform,
    hostSupportsDirectUsb,
    isElevated,
    message,
    steps,
    setupScriptFilename: script.filename,
    setupScriptContent: script.content,
    modeCommandPreview: script.commandPreview,
    checkedAt,
    officialDriverUrl: driverInstallPlan?.officialUrl ?? null,
  };
}

function classifyUnlistedUsbDevice(line: string): {
  category: HardwareCategoryId;
  chipset: string;
  label: string;
  vidPid: string | null;
} | null {
  const lower = line.toLowerCase();
  // Skip root hubs, mice, keyboards, storage, audio headsets unless explicitly radio/serial hardware
  if (/(root hub|linux foundation|keyboard|mouse|hid|mass storage|flash drive|webcam|camera)/i.test(lower)) {
    return null;
  }
  const vidPidMatch = /([0-9a-f]{4}:[0-9a-f]{4})/i.exec(line);
  const vidPid = vidPidMatch ? vidPidMatch[1].toLowerCase() : null;

  const isWifi = /(wireless|wi-fi|wifi|802\.11|wlan|mediatek|atheros|realtek.*(?:88|81|76|au|bu|cu)|ralink)/i.test(lower);
  const isBle = /(bluetooth|ble|hci|csr|nordic|ubertooth)/i.test(lower);
  const isSdr = /(sdr|hackrf|rtl28|cc1111|sub-ghz|lora|meshtastic)/i.test(lower);
  const isGps = /(gnss|gps|u-blox|ublox|nfc|proxmark|rfid)/i.test(lower);
  const isSerial = /(uart|serial|cp210|ch340|ftdi|ft232)/i.test(lower);

  if (!isWifi && !isBle && !isSdr && !isGps && !isSerial) {
    return null;
  }

  const category: HardwareCategoryId = isWifi
    ? 'wifi'
    : isBle
    ? 'ble'
    : isSdr
    ? 'sdr'
    : isGps
    ? 'gps'
    : 'mcu';

  const cleanLabel = line
    .replace(/^Bus\s+\d+\s+Device\s+\d+:\s+ID\s+[0-9a-f]{4}:[0-9a-f]{4}\s*/i, '')
    .replace(/\|/g, ' · ')
    .trim()
    .slice(0, 80);

  return {
    category,
    chipset: vidPid ? `USB ${vidPid}` : 'External USB',
    label: cleanLabel || `External ${category.toUpperCase()} Adapter`,
    vidPid,
  };
}

/**
 * Scans host OS hardware buses (USB, PCI, interfaces, serial nodes) and returns
 * all physically attached catalog hardware items.
 */
export async function scanAllHostAttachedHardware(params?: {
  targetOs?: TargetOsId;
}): Promise<HardwareAutoSetupResult[]> {
  const targetOs: TargetOsId = params?.targetOs ?? 'kali-debian';
  const platform = process.platform;
  const isLinux = platform === 'linux';

  let usbLines: string[] = [];
  let pciLines: string[] = [];
  let wifiInterfaces = parseIwDevOutput('');
  let hciInterfaces = parseHciconfigOutput('');
  let serialNodes: string[] = [];

  let winNetAdapters: WindowsNetAdapterInfo[] = [];

  if (isLinux) {
    const [hasLsusb, hasLspci, hasIw, hasHciconfig] = await Promise.all([
      hasBinary('lsusb'),
      hasBinary('lspci'),
      hasBinary('iw'),
      hasBinary('hciconfig'),
    ]);

    if (hasLsusb) {
      const usbRes = await runSafeCommand('lsusb', [], 3000);
      if (usbRes.ok) {
        usbLines = usbRes.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 48);
      }
    }
    if (hasLspci) {
      const pciRes = await runSafeCommand('lspci', ['-nn'], 3000);
      if (pciRes.ok) {
        pciLines = pciRes.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 48);
      }
    }
    if (hasIw) {
      const iwRes = await runSafeCommand('iw', ['dev'], 2500);
      if (iwRes.ok) {
        wifiInterfaces = parseIwDevOutput(iwRes.stdout);
      }
    }
    if (hasHciconfig) {
      const hciRes = await runSafeCommand('hciconfig', [], 2500);
      if (hciRes.ok) {
        hciInterfaces = parseHciconfigOutput(hciRes.stdout);
      }
    }
    serialNodes = listSerialDeviceNodes();
  } else if (platform === 'win32') {
    const winData = await queryWindowsUsbAndNetAdapters();
    usbLines = winData.usbLines;
    winNetAdapters = winData.netAdapters;
  }

  const detectedResults: HardwareAutoSetupResult[] = [];
  const matchedBusLines = new Set<string>();
  const matchedWifiIfaces = new Set<string>();
  const matchedHciIfaces = new Set<string>();
  const profiles = Object.values(HARDWARE_SETUP_PROFILES);

  for (const profile of profiles) {
    const busMatch = matchProfileInBusLines(profile, usbLines, pciLines);
    let isDetected = busMatch.detected;
    if (busMatch.matchedLine) {
      matchedBusLines.add(busMatch.matchedLine);
    }

    if (!isDetected && profile.category === 'wifi' && wifiInterfaces.length > 0) {
      const sysfsMatch = findMatchingSysfsWifiIface(profile.usbIds, wifiInterfaces);
      if (sysfsMatch) {
        isDetected = true;
        matchedWifiIfaces.add(sysfsMatch.name);
      }
    }

    if (!isDetected && platform === 'win32' && profile.category === 'wifi' && winNetAdapters.length > 0) {
      const hints = profile.usbMatchHints.map((h) => h.toLowerCase());
      if (
        winNetAdapters.some((n) => {
          const desc = `${n.Name ?? ''} ${n.InterfaceDescription ?? ''}`.toLowerCase();
          return hints.some((h) => h.length >= 3 && desc.includes(h));
        })
      ) {
        isDetected = true;
      }
    }

    if (!isDetected && (profile.category === 'sdr' || profile.category === 'mcu') && serialNodes.length > 0) {
      const serialMatch = findMatchingSysfsSerial(profile.usbIds, serialNodes);
      if (serialMatch) {
        isDetected = true;
      }
    }

    if (isDetected) {
      const evaluated = await detectAndConfigureHardwareItem({
        itemId: profile.itemId,
        name: profile.displayName,
        chipset: profile.chipset,
        category: profile.category,
        requestedMode: profile.defaultMode,
        targetOs,
        executeModeSwitch: false,
        confirmedDriverInstall: false,
      });
      if (evaluated.interfaceName) {
        if (profile.category === 'wifi') matchedWifiIfaces.add(evaluated.interfaceName);
        if (profile.category === 'ble') matchedHciIfaces.add(evaluated.interfaceName);
      }
      detectedResults.push(evaluated);
    }
  }

  // Also detect any unlisted physical external Wi-Fi, BLE, or USB RF/Serial adapter so it still
  // auto-adds to the checklist and offers Monitor / Regular / Promiscuous mode controls.
  for (const line of usbLines) {
    if (matchedBusLines.has(line)) continue;
    const classified = classifyUnlistedUsbDevice(line);
    if (!classified) continue;
    const safeSuffix = (classified.vidPid ?? line)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const dynamicId = `ext-${classified.category}-${safeSuffix || 'usb'}`;
    if (detectedResults.some((r) => r.itemId === dynamicId)) continue;

    const evaluated = await detectAndConfigureHardwareItem({
      itemId: dynamicId,
      name: classified.label,
      chipset: classified.chipset,
      category: classified.category,
      executeModeSwitch: false,
      confirmedDriverInstall: false,
      targetOs,
    });
    evaluated.detected = true;
    evaluated.detectedVia = 'usb';
    evaluated.matchedDeviceLine = line;
    evaluated.isUnlistedExternal = true;
    evaluated.state = evaluated.needsElevation ? 'needs-privilege' : 'detected-ready';
    evaluated.message = `External adapter detected: ${classified.label} (${classified.chipset}).`;
    detectedResults.push(evaluated);
  }

  // Also expose any unmatched external USB wireless interface (e.g. wlx* or wlan1+) on Linux
  for (const iface of wifiInterfaces) {
    if (matchedWifiIfaces.has(iface.name)) continue;
    if (iface.name === 'wlan0') continue;
    const dynamicId = `ext-wifi-${iface.name.toLowerCase().replace(/[^a-z0-9_-]/g, '')}`;
    if (detectedResults.some((r) => r.itemId === dynamicId)) continue;
    const profile = resolveSetupProfileForItem({
      id: dynamicId,
      name: `External Wi-Fi Adapter (${iface.name})`,
      chipset: iface.phy,
      category: 'wifi',
    });
    const modeOpt = getModeOption(profile, 'monitor');
    const script = buildHardwareModeSetupScript({
      profile,
      mode: modeOpt,
      interfaceName: iface.name,
      driverPlan: null,
    });
    const currentMode =
      iface.type === 'managed' && isLinuxIfacePromiscuous(iface.name) ? 'promiscuous' : iface.type;
    detectedResults.push({
      ok: true,
      itemId: dynamicId,
      displayName: `External Wi-Fi Adapter (${iface.name})`,
      chipset: iface.phy,
      category: 'wifi',
      state: 'detected-ready',
      detected: true,
      detectedVia: 'iw',
      matchedDeviceLine: `${iface.name} (${iface.phy}, ${currentMode})`,
      interfaceName: iface.name,
      currentMode,
      targetMode: modeOpt.id,
      targetModeLabel: modeOpt.label,
      modeApplied: false,
      needsElevation: typeof process.getuid === 'function' ? process.getuid() !== 0 : false,
      driverStatus: 'installed',
      needsDriverConfirmation: false,
      driverInstallPlan: null,
      hostPlatform: platform,
      hostSupportsDirectUsb: true,
      isElevated: typeof process.getuid === 'function' ? process.getuid() === 0 : false,
      message: `Device found — ${iface.name} (${currentMode}) ready for Monitor / Regular / Promiscuous switching.`,
      steps: [
        {
          id: 'detect',
          label: 'Hardware Detection',
          status: 'ok',
          detail: `Detected wireless interface ${iface.name} (${iface.phy}) in ${currentMode} mode.`,
        },
      ],
      setupScriptFilename: script.filename,
      setupScriptContent: script.content,
      modeCommandPreview: script.commandPreview,
      checkedAt: new Date().toISOString(),
      isUnlistedExternal: true,
      officialDriverUrl: null,
    });
  }

  // Also expose any external Bluetooth USB adapter (hci1+) on Linux if unmatched
  for (const hci of hciInterfaces) {
    if (matchedHciIfaces.has(hci.name) || hci.name === 'hci0') continue;
    const dynamicId = `ext-ble-${hci.name}`;
    if (detectedResults.some((r) => r.itemId === dynamicId)) continue;
    const profile = resolveSetupProfileForItem({
      id: dynamicId,
      name: `External Bluetooth / BLE Adapter (${hci.name})`,
      chipset: 'USB HCI',
      category: 'ble',
    });
    const modeOpt = getModeOption(profile, 'hci-up');
    const script = buildHardwareModeSetupScript({
      profile,
      mode: modeOpt,
      interfaceName: hci.name,
      driverPlan: null,
    });
    detectedResults.push({
      ok: true,
      itemId: dynamicId,
      displayName: `External Bluetooth / BLE Adapter (${hci.name})`,
      chipset: 'USB HCI',
      category: 'ble',
      state: 'detected-ready',
      detected: true,
      detectedVia: 'hci',
      matchedDeviceLine: `${hci.name} (${hci.isUp ? 'UP' : 'DOWN'})`,
      interfaceName: hci.name,
      currentMode: hci.isUp ? 'hci-up' : 'down',
      targetMode: modeOpt.id,
      targetModeLabel: modeOpt.label,
      modeApplied: false,
      needsElevation: typeof process.getuid === 'function' ? process.getuid() !== 0 : false,
      driverStatus: 'installed',
      needsDriverConfirmation: false,
      driverInstallPlan: null,
      hostPlatform: platform,
      hostSupportsDirectUsb: true,
      isElevated: typeof process.getuid === 'function' ? process.getuid() === 0 : false,
      message: `Device found — ${hci.name} Bluetooth adapter detected.`,
      steps: [
        {
          id: 'detect',
          label: 'Hardware Detection',
          status: 'ok',
          detail: `Detected Bluetooth interface ${hci.name}.`,
        },
      ],
      setupScriptFilename: script.filename,
      setupScriptContent: script.content,
      modeCommandPreview: script.commandPreview,
      checkedAt: new Date().toISOString(),
      isUnlistedExternal: true,
      officialDriverUrl: null,
    });
  }

  return detectedResults;
}
