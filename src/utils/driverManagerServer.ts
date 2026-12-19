import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';
import {
  buildDriverInstallScript,
  diagnoseDetectedHardwareLines,
  getDriverById,
  SAFE_MODULE_NAME_REGEX,
  SAFE_PKG_NAME_REGEX,
  type DriverInstallResult,
  type HostHardwareProbeReport,
  type TargetOsId,
} from './driverManagerEngine.ts';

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

export async function probeHostHardwareAndDrivers(): Promise<HostHardwareProbeReport> {
  const platform = process.platform;
  const isWin = platform === 'win32';
  const isElevated = typeof process.getuid === 'function' ? process.getuid() === 0 : false;

  const [
    hasLsusb,
    hasLspci,
    hasLsmod,
    hasModinfo,
    hasAptGet,
    hasPacman,
    hasDkms,
    hasPnputil,
    hasWinget,
  ] = await Promise.all([
    hasBinary('lsusb'),
    hasBinary('lspci'),
    hasBinary('lsmod'),
    hasBinary('modinfo'),
    hasBinary('apt-get'),
    hasBinary('pacman'),
    hasBinary('dkms'),
    hasBinary('pnputil'),
    hasBinary('winget'),
  ]);

  let detectedUsbLines: string[] = [];
  let detectedPciLines: string[] = [];
  let loadedModules: string[] = [];

  if (isWin) {
    const pnpRes = await runSafeCommand(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -match "^USB\\\\" } | Select-Object -First 40 -ExpandProperty FriendlyName',
      ],
      4000
    );
    if (pnpRes.ok) {
      detectedUsbLines = pnpRes.stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    }
  } else {
    if (hasLsusb) {
      const usbRes = await runSafeCommand('lsusb', [], 3000);
      if (usbRes.ok) {
        detectedUsbLines = usbRes.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 60);
      }
    }
    if (hasLspci) {
      const pciRes = await runSafeCommand('lspci', ['-nn'], 3000);
      if (pciRes.ok) {
        detectedPciLines = pciRes.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => /(network|ethernet|wireless|bluetooth|usb|serial)/i.test(l))
          .slice(0, 40);
      }
    }
    if (hasLsmod) {
      const modRes = await runSafeCommand('lsmod', [], 2500);
      if (modRes.ok) {
        loadedModules = modRes.stdout
          .split(/\r?\n/)
          .slice(1)
          .map((l) => l.trim().split(/\s+/)[0] ?? '')
          .filter(Boolean);
      }
    }
  }

  const diagnoses = diagnoseDetectedHardwareLines({
    usbLines: [...detectedUsbLines, ...detectedPciLines],
    loadedModules,
  });

  const note =
    detectedUsbLines.length > 0
      ? diagnoses.length > 0
        ? `Probed ${detectedUsbLines.length} USB device(s) on ${platform} (${os.release()}) and matched ${diagnoses.length} external adapter driver profile(s).`
        : `Probed ${detectedUsbLines.length} USB device(s) on ${platform} (${os.release()}). Use the Lookup bar or WebUSB picker to match any specialized adapter.`
      : `Host container (${platform} ${os.arch()}, kernel ${os.release()}) exposes no physical USB bus devices. Plug your external adapter into your local computer and use the WebUSB Detector or paste its lsusb / VID:PID below to look up and install its exact driver.`;

  return {
    probedAt: new Date().toISOString(),
    platform,
    arch: os.arch(),
    kernelRelease: os.release(),
    isElevated,
    availableTools: {
      lsusb: hasLsusb,
      lspci: hasLspci,
      lsmod: hasLsmod,
      modinfo: hasModinfo,
      aptGet: hasAptGet,
      pacman: hasPacman,
      dkms: hasDkms,
      pnputil: hasPnputil,
      winget: hasWinget,
    },
    detectedUsbLines,
    detectedPciLines,
    loadedModuleCount: loadedModules.length,
    diagnoses,
    note,
  };
}

export async function verifyAndInstallDriverOnHost(params: {
  driverId: string;
  targetOs: TargetOsId;
  executeOnHost?: boolean;
}): Promise<DriverInstallResult> {
  const driver = getDriverById(params.driverId);
  if (!driver) {
    return {
      ok: false,
      driverId: params.driverId,
      driverName: 'Unknown Driver',
      targetOs: params.targetOs,
      action: 'error',
      message: 'Requested driver ID was not found in the verified PlatyPiOS adapter catalog.',
      checkedModules: [],
      checkedPackages: [],
      commandOutput: '',
      scriptFilename: '',
      scriptContent: '',
      officialUrl: '',
    };
  }

  const spec = driver.osSpecs[params.targetOs];
  const script = buildDriverInstallScript(driver, params.targetOs);

  const safeModules = spec.kernelModules.filter((m) => SAFE_MODULE_NAME_REGEX.test(m));
  const safePackages = spec.packages.filter((p) => SAFE_PKG_NAME_REGEX.test(p));

  const checkedModules: DriverInstallResult['checkedModules'] = [];
  const checkedPackages: DriverInstallResult['checkedPackages'] = [];
  const outputLines: string[] = [];

  // 1. Real non-destructive inspection on Linux hosts
  if (process.platform === 'linux') {
    const lsmodRes = await runSafeCommand('lsmod', [], 2000);
    const loadedSet = new Set(
      lsmodRes.stdout
        .split(/\r?\n/)
        .slice(1)
        .map((l) => (l.trim().split(/\s+/)[0] ?? '').toLowerCase())
        .filter(Boolean)
    );

    for (const mod of safeModules) {
      const modinfoRes = await runSafeCommand('modinfo', ['-n', mod], 2000);
      const loaded = loadedSet.has(mod.toLowerCase());
      const availableInKernel = modinfoRes.ok && modinfoRes.stdout.trim().length > 0;
      checkedModules.push({ module: mod, loaded, availableInKernel });
      outputLines.push(
        `[kernel] ${mod}: ${loaded ? 'LOADED' : availableInKernel ? 'AVAILABLE (not loaded)' : 'NOT PRESENT IN HOST KERNEL'}`
      );
    }

    if (params.targetOs === 'kali-debian' || params.targetOs === 'pi-os') {
      for (const pkg of safePackages) {
        const dpkgRes = await runSafeCommand('dpkg-query', ['-W', '-f=${Status}', pkg], 2000);
        const installed = dpkgRes.ok && dpkgRes.stdout.includes('install ok installed');
        checkedPackages.push({ pkg, installed });
        outputLines.push(`[apt] ${pkg}: ${installed ? 'INSTALLED' : 'NOT INSTALLED'}`);
      }
    } else if (params.targetOs === 'arch-blackarch') {
      for (const pkg of safePackages) {
        const pacRes = await runSafeCommand('pacman', ['-Q', pkg], 2000);
        checkedPackages.push({ pkg, installed: pacRes.ok });
        outputLines.push(`[pacman] ${pkg}: ${pacRes.ok ? 'INSTALLED' : 'NOT INSTALLED'}`);
      }
    }
  } else {
    outputLines.push(`[host] Running on ${process.platform}; generated verified ${spec.osLabel} installer script.`);
  }

  const allModulesReady =
    checkedModules.length === 0 || checkedModules.some((m) => m.loaded || m.availableInKernel);
  const allPackagesReady =
    checkedPackages.length === 0 || checkedPackages.every((p) => p.installed);

  if (
    process.platform === 'linux' &&
    (params.targetOs === 'kali-debian' || params.targetOs === 'pi-os') &&
    (checkedModules.length > 0 || checkedPackages.length > 0) &&
    allModulesReady &&
    allPackagesReady
  ) {
    return {
      ok: true,
      driverId: driver.id,
      driverName: driver.name,
      targetOs: params.targetOs,
      action: 'already-installed',
      message: `${driver.name} kernel module/packages are already available on this host.`,
      checkedModules,
      checkedPackages,
      commandOutput: outputLines.join('\n'),
      scriptFilename: script.filename,
      scriptContent: script.content,
      officialUrl: spec.officialUrl,
    };
  }

  // 2. If explicitly requested AND running as root on a matching bare-metal Linux host, run safe allowlisted apt-get/modprobe
  const isRootLinux =
    process.platform === 'linux' &&
    typeof process.getuid === 'function' &&
    process.getuid() === 0;

  if (params.executeOnHost && isRootLinux && params.targetOs === 'kali-debian' && safePackages.length > 0) {
    const hasApt = await hasBinary('apt-get');
    if (hasApt) {
      outputLines.push(`[install] Running apt-get install -y ${safePackages.join(' ')}...`);
      const installRes = await runSafeCommand(
        'apt-get',
        ['install', '-y', '--no-install-recommends', ...safePackages],
        45000
      );
      if (installRes.stdout.trim()) outputLines.push(installRes.stdout.trim().slice(-1200));
      if (installRes.stderr.trim()) outputLines.push(installRes.stderr.trim().slice(-800));

      if (installRes.ok) {
        for (const mod of safeModules) {
          const probeRes = await runSafeCommand('modprobe', [mod], 4000);
          outputLines.push(`[modprobe] ${mod}: ${probeRes.ok ? 'OK' : 'skipped/needs reboot'}`);
        }
        return {
          ok: true,
          driverId: driver.id,
          driverName: driver.name,
          targetOs: params.targetOs,
          action: 'installed',
          message: `Installed ${driver.name} packages (${safePackages.join(', ')}) directly on this host.`,
          checkedModules,
          checkedPackages: safePackages.map((pkg) => ({ pkg, installed: true })),
          commandOutput: outputLines.join('\n'),
          scriptFilename: script.filename,
          scriptContent: script.content,
          officialUrl: spec.officialUrl,
        };
      }
    }
  }

  // 3. Honest fallback when unprivileged, cross-OS, or sandboxed: provide verified installer script & exact commands
  outputLines.push(
    `[ready] Host does not have direct elevated package privileges for ${spec.osLabel}. Download ${script.filename} or run the verified install commands on your target machine.`
  );

  return {
    ok: true,
    driverId: driver.id,
    driverName: driver.name,
    targetOs: params.targetOs,
    action: 'script-ready',
    message: `Verified ${spec.osLabel} driver plan ready for ${driver.name}. Download ${script.filename} or copy the commands to install on your host.`,
    checkedModules,
    checkedPackages,
    commandOutput: outputLines.join('\n'),
    scriptFilename: script.filename,
    scriptContent: script.content,
    officialUrl: spec.officialUrl,
  };
}
