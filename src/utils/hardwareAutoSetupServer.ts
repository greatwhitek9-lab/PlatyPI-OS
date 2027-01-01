/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import {
  SAFE_MODULE_NAME_REGEX,
  SAFE_PKG_NAME_REGEX,
  type TargetOsId,
} from './driverManagerEngine.ts';
import { verifyAndInstallDriverOnHost } from './driverManagerServer.ts';
import {
  buildDriverInstallPlanForProfile,
  buildHardwareModeSetupScript,
  buildWlanHelperTargets,
  formatWindowsMonitorFailureMessage,
  getModeOption,
  HARDWARE_SETUP_PROFILES,
  isModeAvailableForProfile,
  isWlanHelperOutputFailure,
  matchProfileInBusLines,
  matchWindowsNetAdapterForProfile,
  normalizeWlanHelperGuid,
  parseHciconfigOutput,
  parseIwDevOutput,
  parseNetshWlanInterfaces,
  parseWlanHelperModeOutput,
  resolveSetupProfileForItem,
  SAFE_HCI_REGEX,
  SAFE_IFACE_REGEX,
  SAFE_WIN_IFACE_REGEX,
  type HardwareAutoSetupResult,
  type HardwareSetupStep,
} from './hardwareAutoSetupEngine.ts';
import type { HardwareCategoryId } from './hardwareInventoryEngine.ts';
import { validateChannelTuneInput, type WifiBandId } from './wifiChannelHopper.ts';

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
  PromiscuousMode?: boolean;
  PnPDeviceID?: string;
  InterfaceGuid?: string;
}

let cachedWinAdminStatus: boolean | null = null;
async function checkHostElevated(): Promise<boolean> {
  if (typeof process.getuid === 'function') return process.getuid() === 0;
  if (process.platform !== 'win32') return false;
  if (process.env.PLATYPI_IS_ADMIN === '1') return true;
  if (cachedWinAdminStatus !== null) return cachedWinAdminStatus;
  const res = await runSafeCommand('net', ['session'], 1500);
  cachedWinAdminStatus = res.ok;
  return cachedWinAdminStatus;
}

async function findLinuxBin(name: string): Promise<string | null> {
  if (process.platform !== 'linux') return null;
  if (name === 'iw' && process.env.PLATYPI_IW_PATH) {
    const envIw = process.env.PLATYPI_IW_PATH.trim();
    if (path.basename(envIw) === 'iw' && fs.existsSync(envIw)) return envIw;
  }
  const candidates = [
    `/usr/sbin/${name}`,
    `/sbin/${name}`,
    `/usr/bin/${name}`,
    `/bin/${name}`,
    `/data/data/com.termux/files/usr/bin/${name}`,
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  const whichRes = await runSafeCommand('which', [name], 1500);
  if (whichRes.ok && whichRes.stdout.trim()) {
    return whichRes.stdout.trim().split(/\r?\n/)[0].trim();
  }
  return null;
}

function readLinuxSysfsWifiInterfaces(): Array<{ name: string; phy: string; type: string }> {
  if (process.platform !== 'linux') return [];
  const results: Array<{ name: string; phy: string; type: string }> = [];
  try {
    const entries = fs.readdirSync('/sys/class/net');
    for (const name of entries) {
      if (!SAFE_IFACE_REGEX.test(name)) continue;
      const isWifi =
        fs.existsSync(`/sys/class/net/${name}/wireless`) ||
        fs.existsSync(`/sys/class/net/${name}/phy80211`);
      if (!isWifi) continue;
      let phy = 'phy0';
      try {
        const phyName = fs.readFileSync(`/sys/class/net/${name}/phy80211/name`, 'utf8').trim();
        if (phyName) phy = phyName;
      } catch {
        // Ignore missing phy name
      }
      let modeType = 'managed';
      try {
        const arpType = Number.parseInt(
          fs.readFileSync(`/sys/class/net/${name}/type`, 'utf8').trim(),
          10
        );
        if (arpType === 803 || arpType === 802 || arpType === 801) {
          modeType = 'monitor';
        } else if (isLinuxIfacePromiscuous(name)) {
          modeType = 'promiscuous';
        }
      } catch {
        // Keep managed default only for verified wireless sysfs entry
      }
      results.push({ name, phy, type: modeType });
    }
  } catch {
    // /sys/class/net unreadable
  }
  return results;
}

async function findWindowsWlanHelper(): Promise<string | null> {
  if (process.platform !== 'win32') return null;
  const envHelper = process.env.PLATYPI_WLANHELPER_PATH;
  if (
    envHelper &&
    path.basename(envHelper).toLowerCase() === 'wlanhelper.exe' &&
    fs.existsSync(envHelper)
  ) {
    return envHelper;
  }
  const windir = process.env.WINDIR ?? 'C:\\Windows';
  const candidates = [
    path.join(windir, 'System32', 'Npcap', 'wlanhelper.exe'),
    path.join(windir, 'Sysnative', 'Npcap', 'wlanhelper.exe'),
    path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Npcap', 'wlanhelper.exe'),
    path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Npcap', 'wlanhelper.exe'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  const whereRes = await runSafeCommand('where', ['wlanhelper.exe'], 1500);
  if (whereRes.ok && whereRes.stdout.trim()) {
    return whereRes.stdout.trim().split(/\r?\n/)[0].trim();
  }
  return null;
}

async function queryNetshWlanInterfaces(): Promise<Array<{ name: string; guid: string; description: string }>> {
  if (process.platform !== 'win32') return [];
  const res = await runSafeCommand('netsh', ['wlan', 'show', 'interfaces'], 3000);
  if (!res.ok) return [];
  return parseNetshWlanInterfaces(res.stdout);
}

async function resolveWindowsAdapterBareGuid(
  adapterName: string,
  adapterGuid?: string | null,
  adapterDescription?: string | null
): Promise<string | null> {
  const fromDirect = normalizeWlanHelperGuid(adapterGuid);
  if (fromDirect) return fromDirect;
  const fromName = normalizeWlanHelperGuid(adapterName);
  if (fromName) return fromName;

  const netshList = await queryNetshWlanInterfaces();
  const targetLower = adapterName.trim().toLowerCase();
  const descLower = String(adapterDescription ?? '').trim().toLowerCase();
  const exact = netshList.find((item) => item.name.trim().toLowerCase() === targetLower);
  if (exact) return exact.guid;
  if (descLower) {
    const byDesc = netshList.find((item) => item.description.trim().toLowerCase() === descLower);
    if (byDesc) return byDesc.guid;
  }
  return null;
}

async function runWindowsWlanHelper(
  helperPath: string,
  adapterName: string,
  adapterGuid: string | null | undefined,
  args: string[],
  timeoutMs = 3500
): Promise<{ ok: boolean; stdout: string; stderr: string; targetUsed: string | null }> {
  const targets = buildWlanHelperTargets(adapterName, adapterGuid);
  let bestErr: { ok: boolean; stdout: string; stderr: string; targetUsed: string | null } = {
    ok: false,
    stdout: '',
    stderr: '',
    targetUsed: targets[0] ?? null,
  };
  let sawDriverResponse = false;

  for (const target of targets) {
    const res = await runSafeCommand(helperPath, [target, ...args], timeoutMs);
    const failedText = isWlanHelperOutputFailure(res.stdout, res.stderr);
    const isModeQuery = args[0] === 'mode' && args.length === 1;
    const validMode = !isModeQuery || Boolean(parseWlanHelperModeOutput(res.stdout));
    if (res.ok && !failedText && validMode) {
      return { ...res, targetUsed: target };
    }

    const combined = `${res.stderr} ${res.stdout}`;
    const isGuidLookupError = /myguidfromstring/i.test(combined);
    const isRealDriverError = !isGuidLookupError && /error\s*code\s*=|not\s+supported|access\s+is\s+denied/i.test(combined);

    if (isRealDriverError) {
      bestErr = { ...res, ok: false, targetUsed: target };
      sawDriverResponse = true;
    } else if (!sawDriverResponse) {
      bestErr = { ...res, ok: false, targetUsed: target };
    }
  }
  return bestErr;
}

async function readVerifiedLinuxWifiMode(ifaceName: string): Promise<string | null> {
  if (process.platform !== 'linux' || !SAFE_IFACE_REGEX.test(ifaceName)) return null;
  const iwBin = await findLinuxBin('iw');
  if (iwBin) {
    const iwRes = await runSafeCommand(iwBin, ['dev'], 2500);
    if (iwRes.ok) {
      const found = parseIwDevOutput(iwRes.stdout).find((w) => w.name === ifaceName);
      if (found) {
        if (found.type === 'managed' && isLinuxIfacePromiscuous(found.name)) return 'promiscuous';
        return found.type;
      }
    }
  }
  const sysfsFound = readLinuxSysfsWifiInterfaces().find((w) => w.name === ifaceName);
  return sysfsFound ? sysfsFound.type : null;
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
        'Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -match "^USB\\\\" } | Select-Object -First 64 | ForEach-Object { "$($_.Class) | $($_.FriendlyName) | $($_.InstanceId)" }',
      ],
      4500
    ),
    runSafeCommand(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-NetAdapter -Physical | Select-Object Name, InterfaceDescription, Status, PromiscuousMode, PnPDeviceID, InterfaceGuid | ConvertTo-Json -Compress',
      ],
      4500
    ),
  ]);

  let resolvedNetStdout = netRes.ok ? netRes.stdout.trim() : '';
  if (!resolvedNetStdout) {
    const fallbackNet = await runSafeCommand(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-NetAdapter | Select-Object Name, InterfaceDescription, Status, PnPDeviceID, InterfaceGuid | ConvertTo-Json -Compress',
      ],
      4500
    );
    if (fallbackNet.ok) resolvedNetStdout = fallbackNet.stdout.trim();
  }

  if (pnpRes.ok) {
    for (const raw of pnpRes.stdout.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const vidPid = /vid_([0-9a-f]{4})&pid_([0-9a-f]{4})/i.exec(line);
      usbLines.push(vidPid ? `${line} (${vidPid[1].toLowerCase()}:${vidPid[2].toLowerCase()})` : line);
    }
  }

  if (resolvedNetStdout) {
    try {
      const parsed = JSON.parse(resolvedNetStdout);
      netAdapters = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      // Ignore malformed JSON
    }
  }

  return { usbLines, netAdapters };
}

async function readVerifiedWindowsWifiMode(
  adapterName: string,
  fallbackStatus?: string
): Promise<{ mode: string; helperPath: string | null; adapterGuid: string | null }> {
  const helperPath = await findWindowsWlanHelper();
  const { netAdapters } = await queryWindowsUsbAndNetAdapters();
  const matched = netAdapters.find((a) => a.Name === adapterName);
  const adapterGuid = await resolveWindowsAdapterBareGuid(
    adapterName,
    matched?.InterfaceGuid ?? null,
    matched?.InterfaceDescription ?? null
  );
  if (helperPath && (SAFE_WIN_IFACE_REGEX.test(adapterName) || Boolean(adapterGuid))) {
    const modeRes = await runWindowsWlanHelper(helperPath, adapterName, adapterGuid, ['mode'], 3000);
    if (modeRes.ok) {
      const parsedMode = parseWlanHelperModeOutput(modeRes.stdout);
      if (parsedMode === 'monitor') return { mode: 'monitor', helperPath, adapterGuid };
      if (parsedMode === 'promiscuous') return { mode: 'promiscuous', helperPath, adapterGuid };
      if (parsedMode === 'managed') {
        return {
          mode: matched?.PromiscuousMode === true ? 'promiscuous' : 'managed',
          helperPath,
          adapterGuid,
        };
      }
    }
  }
  const status = matched?.Status ?? fallbackStatus;
  if (matched?.PromiscuousMode === true) {
    return { mode: 'promiscuous', helperPath, adapterGuid };
  }
  return {
    mode: String(status ?? '').toLowerCase() === 'up' ? 'managed' : 'down',
    helperPath,
    adapterGuid,
  };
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
  const requestedModeInitial = getModeOption(profile, params.requestedMode);
  const targetOs: TargetOsId = params.targetOs ?? 'kali-debian';
  const platform = process.platform;
  const isLinux = platform === 'linux';
  const isElevated = await checkHostElevated();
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

    if (profile.category === 'wifi') {
      const iwBin = hasIw ? 'iw' : await findLinuxBin('iw');
      if (iwBin) {
        const iwRes = await runSafeCommand(iwBin, ['dev'], 2500);
        if (iwRes.ok) {
          wifiInterfaces = parseIwDevOutput(iwRes.stdout);
        }
      }
      if (wifiInterfaces.length === 0) {
        wifiInterfaces = readLinuxSysfsWifiInterfaces();
      }
    }

    if (hasHciconfig && profile.category === 'ble') {
      const hciBin = (await findLinuxBin('hciconfig')) || 'hciconfig';
      const hciRes = await runSafeCommand(hciBin, [], 2500);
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
    const matchedNet = matchWindowsNetAdapterForProfile(
      winNetAdapters,
      profile.usbIds,
      profile.usbMatchHints,
      detected
    );
    if (matchedNet) {
      detected = true;
      detectedVia = detectedVia === 'none' ? 'usb' : detectedVia;
      interfaceName = matchedNet.Name ?? null;
      if (interfaceName) {
        const winModeInfo = await readVerifiedWindowsWifiMode(interfaceName, matchedNet.Status);
        currentMode = winModeInfo.mode;
      } else {
        currentMode = matchedNet.Status === 'Up' ? 'managed' : 'down';
      }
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

  // On passive detection scans (executeModeSwitch=false), align targetMode with the adapter's
  // actual verified OS mode so Monitor isn't falsely shown as pending when already in Regular/Promiscuous.
  const mode =
    !executeModeSwitch && !params.requestedMode && currentMode
      ? getModeOption(profile, currentMode === 'regular' ? 'managed' : currentMode)
      : !executeModeSwitch &&
        detected &&
        currentMode &&
        (currentMode === 'managed' || currentMode === 'monitor' || currentMode === 'promiscuous') &&
        requestedModeInitial.id === profile.defaultMode
      ? getModeOption(profile, currentMode)
      : requestedModeInitial;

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
        const hasNmcli = await hasBinary('nmcli');
        if (mode.id === 'promiscuous') {
          const ipBin = (await findLinuxBin('ip')) || 'ip';
          const iwBin = (await findLinuxBin('iw')) || 'iw';
          const nmcliBin = (await findLinuxBin('nmcli')) || 'nmcli';
          if (currentMode === 'promiscuous') {
            modeApplied = true;
            steps.push({
              id: 'mode',
              label: 'Mode Setup',
              status: 'ok',
              detail: `${interfaceName} is already in promiscuous mode.`,
            });
          } else {
            await runSafeCommand(ipBin, ['link', 'set', interfaceName, 'down'], 3000);
            const managedRes = await runSafeCommand(iwBin, ['dev', interfaceName, 'set', 'type', 'managed'], 3500);
            await runSafeCommand(ipBin, ['link', 'set', interfaceName, 'up'], 3000);
            const promiscRes = await runSafeCommand(ipBin, ['link', 'set', interfaceName, 'promisc', 'on'], 3000);
            if (hasNmcli) {
              await runSafeCommand(nmcliBin, ['device', 'set', interfaceName, 'managed', 'yes'], 2500);
            }
            const verifiedMode = await readVerifiedLinuxWifiMode(interfaceName);
            if (verifiedMode) currentMode = verifiedMode;
            if (verifiedMode === 'promiscuous') {
              modeApplied = true;
              steps.push({
                id: 'mode',
                label: 'Mode Setup',
                status: 'ok',
                detail: `Verified ${interfaceName} is active in promiscuous mode (IFF_PROMISC enabled).`,
              });
            } else {
              steps.push({
                id: 'mode',
                label: 'Mode Setup',
                status: 'error',
                detail: `Could not verify promiscuous mode on ${interfaceName} (${promiscRes.stderr.trim().slice(0, 120) || managedRes.stderr.trim().slice(0, 120) || `adapter remains in ${currentMode ?? 'unknown'} mode`}).`,
              });
            }
          }
        } else {
          const ipBin = (await findLinuxBin('ip')) || 'ip';
          const iwBin = (await findLinuxBin('iw')) || 'iw';
          const nmcliBin = (await findLinuxBin('nmcli')) || 'nmcli';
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
            if (hasNmcli && desiredIwMode === 'monitor') {
              await runSafeCommand(nmcliBin, ['device', 'set', interfaceName, 'managed', 'no'], 2500);
            }
            await runSafeCommand(ipBin, ['link', 'set', interfaceName, 'down'], 3000);
            const setRes = await runSafeCommand(iwBin, ['dev', interfaceName, 'set', 'type', desiredIwMode], 3500);
            await runSafeCommand(ipBin, ['link', 'set', interfaceName, 'promisc', 'off'], 2500);
            await runSafeCommand(ipBin, ['link', 'set', interfaceName, 'up'], 3000);
            if (hasNmcli && desiredIwMode === 'managed') {
              await runSafeCommand(nmcliBin, ['device', 'set', interfaceName, 'managed', 'yes'], 2500);
            }
            const verifiedMode = await readVerifiedLinuxWifiMode(interfaceName);
            if (verifiedMode) currentMode = verifiedMode;
            if (verifiedMode === desiredIwMode) {
              modeApplied = true;
              steps.push({
                id: 'mode',
                label: 'Mode Setup',
                status: 'ok',
                detail: `Verified ${interfaceName} is active in ${desiredIwMode === 'managed' ? 'regular (managed)' : desiredIwMode} mode.`,
              });
            } else {
              steps.push({
                id: 'mode',
                label: 'Mode Setup',
                status: 'error',
                detail: `Could not verify ${desiredIwMode} mode on ${interfaceName} (${setRes.stderr.trim().slice(0, 120) || `adapter remains in ${currentMode ?? 'unknown'} mode`}).`,
              });
            }
          }
        }
      } else if (profile.category === 'ble' && interfaceName && SAFE_HCI_REGEX.test(interfaceName)) {
        const rfkillBin = (await findLinuxBin('rfkill')) || 'rfkill';
        const hciBin = (await findLinuxBin('hciconfig')) || 'hciconfig';
        await runSafeCommand(rfkillBin, ['unblock', 'bluetooth'], 2500);
        const upRes = await runSafeCommand(hciBin, [interfaceName, 'up'], 2500);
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
    } else if (platform === 'win32' && profile.category === 'wifi' && interfaceName && SAFE_WIN_IFACE_REGEX.test(interfaceName)) {
      const before = await readVerifiedWindowsWifiMode(interfaceName);
      if (mode.id === 'managed') {
        let swOut = '';
        if (before.helperPath) {
          const swRes = await runWindowsWlanHelper(before.helperPath, interfaceName, before.adapterGuid, ['mode', 'managed'], 4000);
          swOut = `${swRes.stderr} ${swRes.stdout}`.trim().slice(0, 140);
        }
        if (before.mode === 'down') {
          await runSafeCommand(
            'powershell.exe',
            [
              '-NoProfile',
              '-NonInteractive',
              '-Command',
              `Enable-NetAdapter -Name '${interfaceName.replace(/'/g, "''")}' -Confirm:$false`,
            ],
            4000
          );
        }
        const after = await readVerifiedWindowsWifiMode(interfaceName);
        currentMode = after.mode;
        modeApplied = after.mode === 'managed';
        if (!modeApplied) {
          needsElevation = !isElevated;
          steps.push({
            id: 'mode',
            label: 'Mode Setup',
            status: 'error',
            detail: `Could not switch "${interfaceName}" to Regular (Managed) mode — adapter remains in ${after.mode} mode${swOut ? ` (${swOut})` : isElevated ? ' (Windows driver refused mode switch).' : '. Relaunch RUN-PLATYPI-LIVE.bat and accept the Administrator prompt.'}`,
          });
        } else {
          steps.push({
            id: 'mode',
            label: 'Mode Setup',
            status: 'ok',
            detail: `Verified "${interfaceName}" is active in regular (managed) mode.`,
          });
        }
      } else if (mode.id === 'monitor') {
        if (!before.helperPath) {
          needsElevation = !isElevated;
          steps.push({
            id: 'mode',
            label: 'Mode Setup',
            status: 'error',
            detail: 'Npcap wlanhelper.exe not found. Install Npcap with raw 802.11 / monitor support (as Administrator) or pass the USB adapter into WSL2/Linux for monitor mode.',
          });
        } else {
          const swRes = await runWindowsWlanHelper(before.helperPath, interfaceName, before.adapterGuid, ['mode', 'monitor'], 4000);
          const after = await readVerifiedWindowsWifiMode(interfaceName);
          currentMode = after.mode;
          modeApplied = after.mode === 'monitor';
          if (modeApplied) {
            steps.push({
              id: 'mode',
              label: 'Mode Setup',
              status: 'ok',
              detail: `Verified "${interfaceName}" is active in monitor mode via Npcap.`,
            });
          } else {
            const rawDetail = `${swRes.stderr} ${swRes.stdout}`.trim();
            const privBlocked = /error\s*code\s*=\s*5\b|access|denied|admin|priv/i.test(rawDetail);
            needsElevation = !isElevated || privBlocked;
            steps.push({
              id: 'mode',
              label: 'Mode Setup',
              status: 'error',
              detail: formatWindowsMonitorFailureMessage({
                interfaceName,
                afterMode: after.mode,
                adapterGuid: before.adapterGuid,
                chipset: profile.chipset,
                detail: rawDetail,
                isElevated,
              }),
            });
          }
        }
      } else if (mode.id === 'promiscuous') {
        // Exit monitor mode first so clicking Promiscuous never leaves Monitor stuck on Windows
        if (before.helperPath && before.mode === 'monitor') {
          await runWindowsWlanHelper(before.helperPath, interfaceName, before.adapterGuid, ['mode', 'managed'], 4000);
        }
        const after = await readVerifiedWindowsWifiMode(interfaceName);
        currentMode = after.mode;
        modeApplied = after.mode === 'promiscuous';
        if (modeApplied) {
          steps.push({
            id: 'mode',
            label: 'Mode Setup',
            status: 'ok',
            detail: `Verified "${interfaceName}" has PromiscuousMode active.`,
          });
        } else {
          needsElevation = !isElevated;
          steps.push({
            id: 'mode',
            label: 'Mode Setup',
            status: 'warn',
            detail:
              before.mode === 'monitor' && after.mode === 'managed'
                ? `Exited monitor mode on "${interfaceName}" into Regular (managed). Windows NDIS enables promiscuous capture per-session inside Packet Viewer / Wireshark (Npcap).`
                : `Windows does not persist standalone IFF_PROMISC on "${interfaceName}" outside an active capture. Open Packet Viewer or Wireshark to capture in promiscuous mode via Npcap.`,
          });
        }
      }
    } else if (profile.category === 'wifi' && !interfaceName) {
      steps.push({
        id: 'mode',
        label: 'Mode Setup',
        status: 'error',
        detail:
          platform === 'win32'
            ? `Detected ${profile.chipset} on USB, but no Windows Wi-Fi interface matched it. Verify the driver in Device Manager, run PlatyPi as Administrator, and click Re-Scan.`
            : `Detected ${profile.chipset} on USB, but no wireless interface (wlan*) was bound yet. Verify kernel driver (${profile.kernelModules.join(', ') || 'mt7921u'}) is loaded and click Re-Scan.`,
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
    const modeStep = steps.find((s) => s.id === 'mode' && (s.status === 'error' || s.status === 'warn'));
    state = modeStep?.status === 'error' ? 'error' : 'detected-ready';
    message =
      modeStep?.detail ??
      `Device found — ${profile.chipset} physically detected by the OS${currentMode ? ` (${currentMode})` : ''}.`;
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
      const iwBin = (await findLinuxBin('iw')) || 'iw';
      const iwRes = await runSafeCommand(iwBin, ['dev'], 2500);
      if (iwRes.ok) {
        wifiInterfaces = parseIwDevOutput(iwRes.stdout);
      }
    }
    if (hasHciconfig) {
      const hciBin = (await findLinuxBin('hciconfig')) || 'hciconfig';
      const hciRes = await runSafeCommand(hciBin, [], 2500);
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

export interface WifiChannelTuneResult {
  ok: boolean;
  statusCode: number;
  interfaceId: string;
  channel: number;
  band: WifiBandId;
  frequencyMhz: number;
  command: string | null;
  needsElevation: boolean;
  message: string;
}

export async function tuneWifiChannelOnHost(rawInput: {
  interfaceId?: unknown;
  channel?: unknown;
  band?: unknown;
}): Promise<WifiChannelTuneResult> {
  const checked = validateChannelTuneInput(rawInput);
  if (!checked.ok) {
    return {
      ok: false,
      statusCode: 400,
      interfaceId: String(rawInput?.interfaceId ?? ''),
      channel: Number(rawInput?.channel) || 0,
      band: '2.4',
      frequencyMhz: 0,
      command: null,
      needsElevation: false,
      message: checked.error,
    };
  }

  const { interfaceId, channel, band, frequencyMhz } = checked;
  const isElevated = await checkHostElevated();

  if (process.platform === 'linux') {
    const iwBin = await findLinuxBin('iw');
    if (!iwBin) {
      return {
        ok: false,
        statusCode: 503,
        interfaceId,
        channel,
        band,
        frequencyMhz,
        command: `sudo iw dev ${interfaceId} set freq ${frequencyMhz}`,
        needsElevation: false,
        message: 'Linux wireless utility "iw" was not found on this host.',
      };
    }

    if (!isElevated) {
      return {
        ok: false,
        statusCode: 403,
        interfaceId,
        channel,
        band,
        frequencyMhz,
        command: `sudo iw dev ${interfaceId} set freq ${frequencyMhz}`,
        needsElevation: true,
        message: `Root privileges are required to tune ${interfaceId} to Ch ${channel} (${frequencyMhz} MHz). Run: sudo iw dev ${interfaceId} set freq ${frequencyMhz}`,
      };
    }

    // Prefer exact MHz frequency to eliminate 2.4 GHz vs 6 GHz channel 1-14 ambiguity
    const freqRes = await runSafeCommand(
      iwBin,
      ['dev', interfaceId, 'set', 'freq', String(frequencyMhz)],
      3500
    );
    if (freqRes.ok) {
      return {
        ok: true,
        statusCode: 200,
        interfaceId,
        channel,
        band,
        frequencyMhz,
        command: `iw dev ${interfaceId} set freq ${frequencyMhz}`,
        needsElevation: false,
        message: `Tuned ${interfaceId} to Ch ${channel} (${band} GHz · ${frequencyMhz} MHz).`,
      };
    }

    // Fallback to `set channel <ch>` on 2.4/5 GHz drivers that reject set freq
    if (band !== '6') {
      const chRes = await runSafeCommand(
        iwBin,
        ['dev', interfaceId, 'set', 'channel', String(channel)],
        3500
      );
      if (chRes.ok) {
        return {
          ok: true,
          statusCode: 200,
          interfaceId,
          channel,
          band,
          frequencyMhz,
          command: `iw dev ${interfaceId} set channel ${channel}`,
          needsElevation: false,
          message: `Tuned ${interfaceId} to Ch ${channel} (${band} GHz · ${frequencyMhz} MHz).`,
        };
      }
      const errDetail = (chRes.stderr || chRes.stdout || freqRes.stderr || '').trim().slice(0, 180);
      return {
        ok: false,
        statusCode: 409,
        interfaceId,
        channel,
        band,
        frequencyMhz,
        command: `sudo iw dev ${interfaceId} set freq ${frequencyMhz}`,
        needsElevation: false,
        message:
          errDetail ||
          `Driver on ${interfaceId} refused Ch ${channel} (${frequencyMhz} MHz). Ensure the adapter is in Monitor mode.`,
      };
    }

    const detail6 = (freqRes.stderr || freqRes.stdout || '').trim().slice(0, 180);
    return {
      ok: false,
      statusCode: 409,
      interfaceId,
      channel,
      band,
      frequencyMhz,
      command: `sudo iw dev ${interfaceId} set freq ${frequencyMhz}`,
      needsElevation: false,
      message:
        detail6 ||
        `Adapter ${interfaceId} refused 6 GHz Ch ${channel} (${frequencyMhz} MHz). Verify regulatory domain (iw reg set) and 6 GHz hardware support.`,
    };
  }

  if (process.platform === 'win32') {
    const helper = await findWindowsWlanHelper();
    if (!helper) {
      return {
        ok: false,
        statusCode: 503,
        interfaceId,
        channel,
        band,
        frequencyMhz,
        command: `wlanhelper "${interfaceId}" channel ${channel}`,
        needsElevation: !isElevated,
        message:
          'Npcap wlanhelper.exe was not found. Install Npcap with raw 802.11 support to tune channels on Windows.',
      };
    }
    if (!isElevated) {
      return {
        ok: false,
        statusCode: 403,
        interfaceId,
        channel,
        band,
        frequencyMhz,
        command: `wlanhelper "${interfaceId}" channel ${channel}`,
        needsElevation: true,
        message:
          'Administrator privileges are required to tune Wi-Fi channels on Windows. Relaunch via RUN-PLATYPI-LIVE.bat as Administrator.',
      };
    }

    const embeddedGuidMatch = /(\{?[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\}?)/.exec(interfaceId);
    let bareGuid = normalizeWlanHelperGuid(embeddedGuidMatch?.[1] ?? null);
    if (!bareGuid) {
      const { netAdapters } = await queryWindowsUsbAndNetAdapters();
      const matched = netAdapters.find(
        (a) => String(a.Name ?? '').trim().toLowerCase() === interfaceId.trim().toLowerCase()
      );
      bareGuid = await resolveWindowsAdapterBareGuid(
        interfaceId,
        matched?.InterfaceGuid ?? null,
        matched?.InterfaceDescription ?? null
      );
    }
    const displayTarget = bareGuid || interfaceId;
    const res = await runWindowsWlanHelper(helper, interfaceId, bareGuid, [
      'channel',
      String(channel),
    ]);
    if (res.ok) {
      return {
        ok: true,
        statusCode: 200,
        interfaceId,
        channel,
        band,
        frequencyMhz,
        command: `wlanhelper ${res.targetUsed ?? displayTarget} channel ${channel}`,
        needsElevation: false,
        message: `Tuned ${interfaceId} to Ch ${channel} (${band} GHz · ${frequencyMhz} MHz).`,
      };
    }
    const detailWin = (res.stderr || res.stdout || '').trim().slice(0, 180);
    return {
      ok: false,
      statusCode: 409,
      interfaceId,
      channel,
      band,
      frequencyMhz,
      command: `wlanhelper ${res.targetUsed ?? displayTarget} channel ${channel}`,
      needsElevation: false,
      message:
        detailWin ||
        `Windows driver on ${interfaceId} rejected channel ${channel}. Verify Monitor mode is active first.`,
    };
  }

  return {
    ok: false,
    statusCode: 501,
    interfaceId,
    channel,
    band,
    frequencyMhz,
    command: null,
    needsElevation: false,
    message: `Channel tuning is only supported on Linux or Windows hosts (detected ${process.platform}).`,
  };
}

export interface HostWirelessInterface {
  name: string;
  description: string;
  guid: string | null;
  currentMode: 'managed' | 'monitor' | 'promiscuous' | 'unknown';
  status: string;
  platform: NodeJS.Platform;
  phy?: string;
}

export interface WifiModeSwitchResult {
  ok: boolean;
  statusCode: number;
  interfaceName: string;
  adapterGuid: string | null;
  requestedMode: 'managed' | 'monitor';
  verifiedMode: 'managed' | 'monitor' | 'promiscuous' | 'unknown';
  command: string | null;
  needsElevation: boolean;
  isElevated: boolean;
  platform: NodeJS.Platform;
  message: string;
}

function normalizeWirelessModeToken(
  raw: string | null | undefined
): 'managed' | 'monitor' | 'promiscuous' | 'unknown' {
  const lower = String(raw ?? '').trim().toLowerCase();
  if (lower === 'monitor') return 'monitor';
  if (lower === 'managed' || lower === 'station' || lower === 'extsta' || lower === 'master') {
    return 'managed';
  }
  if (lower === 'promiscuous' || lower === 'networkmonitor') return 'promiscuous';
  return 'unknown';
}

export async function listHostWirelessInterfaces(): Promise<{
  ok: boolean;
  platform: NodeJS.Platform;
  isElevated: boolean;
  interfaces: HostWirelessInterface[];
  toolAvailable: boolean;
  note: string;
}> {
  const isElevated = await checkHostElevated();
  const interfaces: HostWirelessInterface[] = [];

  if (process.platform === 'linux') {
    const iwBin = await findLinuxBin('iw');
    if (iwBin) {
      const iwRes = await runSafeCommand(iwBin, ['dev'], 3000);
      if (iwRes.ok) {
        for (const item of parseIwDevOutput(iwRes.stdout)) {
          const prom = item.type === 'managed' && isLinuxIfacePromiscuous(item.name);
          interfaces.push({
            name: item.name,
            description: `Linux cfg80211 wireless (${item.phy})`,
            guid: null,
            currentMode: prom ? 'promiscuous' : normalizeWirelessModeToken(item.type),
            status: 'present',
            platform: process.platform,
            phy: item.phy,
          });
        }
      }
    }
    if (interfaces.length === 0) {
      for (const item of readLinuxSysfsWifiInterfaces()) {
        interfaces.push({
          name: item.name,
          description: `Linux sysfs wireless (${item.phy})`,
          guid: null,
          currentMode: normalizeWirelessModeToken(item.type),
          status: 'present',
          platform: process.platform,
          phy: item.phy,
        });
      }
    }
    return {
      ok: true,
      platform: process.platform,
      isElevated,
      interfaces,
      toolAvailable: Boolean(iwBin),
      note:
        interfaces.length > 0
          ? `Detected ${interfaces.length} Linux wireless interface${interfaces.length > 1 ? 's' : ''}.`
          : iwBin
          ? 'No wireless interfaces detected on this Linux host.'
          : 'No wireless interfaces detected and "iw" utility was not found.',
    };
  }

  if (process.platform === 'win32') {
    const helperPath = await findWindowsWlanHelper();
    const [{ netAdapters }, netshList] = await Promise.all([
      queryWindowsUsbAndNetAdapters(),
      queryNetshWlanInterfaces(),
    ]);
    const seen = new Set<string>();

    for (const adapter of netAdapters) {
      const name = String(adapter.Name ?? '').trim();
      const desc = String(adapter.InterfaceDescription ?? '').trim();
      const combined = `${name} ${desc}`.toLowerCase();
      if (!name || !/(wi-?fi|wlan|wireless|802\.11|mediatek|mt79|ralink|atheros|realtek.*88|intel.*wi-?fi|panda|alfa|rz608)/.test(combined)) {
        continue;
      }
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const bareGuid = await resolveWindowsAdapterBareGuid(
        name,
        adapter.InterfaceGuid ?? null,
        desc
      );
      const modeInfo = await readVerifiedWindowsWifiMode(name, adapter.Status);
      interfaces.push({
        name,
        description: desc || 'Windows WLAN Adapter',
        guid: bareGuid,
        currentMode: normalizeWirelessModeToken(modeInfo.mode),
        status: String(adapter.Status ?? 'Unknown'),
        platform: process.platform,
      });
    }

    for (const n of netshList) {
      const key = n.name.trim().toLowerCase();
      if (!n.name || seen.has(key)) continue;
      seen.add(key);
      const modeInfo = await readVerifiedWindowsWifiMode(n.name);
      interfaces.push({
        name: n.name,
        description: n.description || 'Windows WLAN Adapter',
        guid: n.guid,
        currentMode: normalizeWirelessModeToken(modeInfo.mode),
        status: 'Present',
        platform: process.platform,
      });
    }

    return {
      ok: true,
      platform: process.platform,
      isElevated,
      interfaces,
      toolAvailable: Boolean(helperPath),
      note: !helperPath
        ? 'Npcap wlanhelper.exe was not found. Install Npcap with raw 802.11 support to switch Wi-Fi modes on Windows.'
        : interfaces.length > 0
        ? `Detected ${interfaces.length} Windows WLAN interface${interfaces.length > 1 ? 's' : ''}.`
        : 'No Windows WLAN interfaces reported by Get-NetAdapter or netsh.',
    };
  }

  return {
    ok: true,
    platform: process.platform,
    isElevated,
    interfaces: [],
    toolAvailable: false,
    note: `Direct managed/monitor toggling is supported on Linux and Windows hosts (detected ${process.platform}).`,
  };
}

export async function switchHostWifiInterfaceMode(rawInput: {
  interfaceName?: unknown;
  targetMode?: unknown;
  adapterGuid?: unknown;
  chipset?: unknown;
}): Promise<WifiModeSwitchResult> {
  const iface = String(rawInput?.interfaceName ?? '').trim();
  const modeRaw = String(rawInput?.targetMode ?? '').trim().toLowerCase();
  const requestedMode: 'managed' | 'monitor' | null =
    modeRaw === 'monitor' ? 'monitor' : modeRaw === 'managed' ? 'managed' : null;
  const chipset = String(rawInput?.chipset ?? '').trim().slice(0, 80);
  const isElevated = await checkHostElevated();

  if (!requestedMode) {
    return {
      ok: false,
      statusCode: 400,
      interfaceName: iface,
      adapterGuid: normalizeWlanHelperGuid(String(rawInput?.adapterGuid ?? '')),
      requestedMode: 'managed',
      verifiedMode: 'unknown',
      command: null,
      needsElevation: false,
      isElevated,
      platform: process.platform,
      message: 'targetMode must be explicitly "managed" or "monitor".',
    };
  }

  if (process.platform === 'linux') {
    if (!iface || !SAFE_IFACE_REGEX.test(iface)) {
      return {
        ok: false,
        statusCode: 400,
        interfaceName: iface,
        adapterGuid: null,
        requestedMode,
        verifiedMode: 'unknown',
        command: null,
        needsElevation: false,
        isElevated,
        platform: process.platform,
        message: 'Select a valid Linux wireless interface name (e.g. wlan0, wlan1).',
      };
    }

    const iwBin = await findLinuxBin('iw');
    const ipBin = await findLinuxBin('ip');
    const cmdPreview = `sudo ip link set ${iface} down && sudo iw dev ${iface} set type ${requestedMode} && sudo ip link set ${iface} up`;

    if (!iwBin || !ipBin) {
      return {
        ok: false,
        statusCode: 503,
        interfaceName: iface,
        adapterGuid: null,
        requestedMode,
        verifiedMode: normalizeWirelessModeToken(await readVerifiedLinuxWifiMode(iface)),
        command: cmdPreview,
        needsElevation: false,
        isElevated,
        platform: process.platform,
        message: 'Missing required Linux utilities ("iw" and/or "ip") on this host.',
      };
    }

    const beforeMode = await readVerifiedLinuxWifiMode(iface);
    if (!beforeMode) {
      return {
        ok: false,
        statusCode: 404,
        interfaceName: iface,
        adapterGuid: null,
        requestedMode,
        verifiedMode: 'unknown',
        command: cmdPreview,
        needsElevation: false,
        isElevated,
        platform: process.platform,
        message: `Wireless interface "${iface}" was not found on this host.`,
      };
    }

    if (!isElevated) {
      return {
        ok: false,
        statusCode: 403,
        interfaceName: iface,
        adapterGuid: null,
        requestedMode,
        verifiedMode: normalizeWirelessModeToken(beforeMode),
        command: cmdPreview,
        needsElevation: true,
        isElevated: false,
        platform: process.platform,
        message: `Root privileges are required to switch "${iface}" to ${requestedMode} mode. Run: ${cmdPreview}`,
      };
    }

    const nmcliBin = await findLinuxBin('nmcli');
    if (nmcliBin) {
      await runSafeCommand(
        nmcliBin,
        ['device', 'set', iface, 'managed', requestedMode === 'managed' ? 'yes' : 'no'],
        3000
      );
    }

    const downRes = await runSafeCommand(ipBin, ['link', 'set', iface, 'down'], 3500);
    const setRes = await runSafeCommand(iwBin, ['dev', iface, 'set', 'type', requestedMode], 3500);
    const upRes = await runSafeCommand(ipBin, ['link', 'set', iface, 'up'], 3500);
    const afterMode = normalizeWirelessModeToken(await readVerifiedLinuxWifiMode(iface));

    if (afterMode === requestedMode) {
      return {
        ok: true,
        statusCode: 200,
        interfaceName: iface,
        adapterGuid: null,
        requestedMode,
        verifiedMode: afterMode,
        command: cmdPreview,
        needsElevation: false,
        isElevated,
        platform: process.platform,
        message: `Verified "${iface}" switched into ${requestedMode} mode.`,
      };
    }

    const detail = (setRes.stderr || downRes.stderr || upRes.stderr || setRes.stdout || '')
      .trim()
      .slice(0, 180);
    return {
      ok: false,
      statusCode: 409,
      interfaceName: iface,
      adapterGuid: null,
      requestedMode,
      verifiedMode: afterMode,
      command: cmdPreview,
      needsElevation: false,
      isElevated,
      platform: process.platform,
      message:
        detail ||
        `Driver on "${iface}" stayed in ${afterMode} mode instead of ${requestedMode} mode.`,
    };
  }

  if (process.platform === 'win32') {
    const safeName = SAFE_WIN_IFACE_REGEX.test(iface);
    const directGuid = normalizeWlanHelperGuid(String(rawInput?.adapterGuid ?? '')) ?? normalizeWlanHelperGuid(iface);
    if (!safeName && !directGuid) {
      return {
        ok: false,
        statusCode: 400,
        interfaceName: iface,
        adapterGuid: null,
        requestedMode,
        verifiedMode: 'unknown',
        command: null,
        needsElevation: false,
        isElevated,
        platform: process.platform,
        message: 'Select a valid Windows WLAN interface name or GUID.',
      };
    }

    const helperPath = await findWindowsWlanHelper();
    let bareGuid = directGuid;
    let desc = chipset;
    if (!bareGuid) {
      const { netAdapters } = await queryWindowsUsbAndNetAdapters();
      const matched = netAdapters.find(
        (a) => String(a.Name ?? '').trim().toLowerCase() === iface.toLowerCase()
      );
      if (matched) {
        desc = desc || String(matched.InterfaceDescription ?? '');
      }
      bareGuid = await resolveWindowsAdapterBareGuid(
        iface,
        matched?.InterfaceGuid ?? null,
        matched?.InterfaceDescription ?? null
      );
    }

    const cmdTarget = bareGuid || iface;
    const cmdPreview = `wlanhelper ${cmdTarget} mode ${requestedMode}`;

    if (!helperPath) {
      return {
        ok: false,
        statusCode: 503,
        interfaceName: iface,
        adapterGuid: bareGuid,
        requestedMode,
        verifiedMode: 'unknown',
        command: cmdPreview,
        needsElevation: !isElevated,
        isElevated,
        platform: process.platform,
        message:
          'Npcap wlanhelper.exe was not found. Install Npcap with raw 802.11 support to switch Wi-Fi modes on Windows.',
      };
    }

    if (!isElevated) {
      return {
        ok: false,
        statusCode: 403,
        interfaceName: iface,
        adapterGuid: bareGuid,
        requestedMode,
        verifiedMode: normalizeWirelessModeToken((await readVerifiedWindowsWifiMode(iface)).mode),
        command: cmdPreview,
        needsElevation: true,
        isElevated: false,
        platform: process.platform,
        message: `Administrator privileges are required to switch "${iface}" to ${requestedMode} mode. Relaunch RUN-PLATYPI-LIVE.bat and accept the UAC prompt.`,
      };
    }

    const switchRes = await runWindowsWlanHelper(helperPath, iface, bareGuid, [
      'mode',
      requestedMode,
    ]);
    const afterInfo = await readVerifiedWindowsWifiMode(iface);
    const verifiedMode = normalizeWirelessModeToken(afterInfo.mode);

    if (verifiedMode === requestedMode) {
      return {
        ok: true,
        statusCode: 200,
        interfaceName: iface,
        adapterGuid: bareGuid,
        requestedMode,
        verifiedMode,
        command: `wlanhelper ${switchRes.targetUsed ?? cmdTarget} mode ${requestedMode}`,
        needsElevation: false,
        isElevated,
        platform: process.platform,
        message: `Verified "${iface}"${bareGuid ? ` (${bareGuid})` : ''} switched into ${requestedMode} mode.`,
      };
    }

    const detail = (switchRes.stderr || switchRes.stdout || '').trim().slice(0, 180);
    const message =
      requestedMode === 'monitor'
        ? formatWindowsMonitorFailureMessage({
            interfaceName: iface,
            afterMode: verifiedMode,
            adapterGuid: bareGuid,
            chipset: desc || chipset,
            detail,
            isElevated,
          })
        : `Windows driver for "${iface}" stayed in ${verifiedMode} mode (${detail || 'unable to restore managed mode'}).`;

    return {
      ok: false,
      statusCode: /error\s*code\s*=\s*5\b|access\s+is\s+denied/i.test(detail) ? 403 : 409,
      interfaceName: iface,
      adapterGuid: bareGuid,
      requestedMode,
      verifiedMode,
      command: `wlanhelper ${switchRes.targetUsed ?? cmdTarget} mode ${requestedMode}`,
      needsElevation: /error\s*code\s*=\s*5\b|access\s+is\s+denied/i.test(detail),
      isElevated,
      platform: process.platform,
      message,
    };
  }

  return {
    ok: false,
    statusCode: 501,
    interfaceName: iface,
    adapterGuid: null,
    requestedMode,
    verifiedMode: 'unknown',
    command: null,
    needsElevation: false,
    isElevated,
    platform: process.platform,
    message: `Managed/monitor mode toggling is only supported on Linux or Windows hosts (detected ${process.platform}).`,
  };
}


