import { getEditionSpec, type PlatyPiEditionId } from './editionBundlesLogic';

export type UsbHostOs = 'windows' | 'linux' | 'macos';
export type LaunchTargetOs = 'windows' | 'macos' | 'linux' | 'pi' | 'android' | 'ventoy';
export type UsbWizardStepId = 'ventoy' | 'variant' | 'flash' | 'launch';

export interface UsbWizardStepMeta {
  id: UsbWizardStepId;
  number: string;
  shortTitle: string;
  title: string;
  subtitle: string;
}

export const USB_WIZARD_STEPS: readonly UsbWizardStepMeta[] = [
  {
    id: 'ventoy',
    number: '01',
    shortTitle: 'Ventoy Stick',
    title: 'Create Your Ventoy USB Stick',
    subtitle: 'Format a USB stick or external SSD/HDD once with Ventoy (GPT + exFAT) so it stays bootable and drag-and-drop friendly.',
  },
  {
    id: 'variant',
    number: '02',
    shortTitle: 'Choose Variant',
    title: 'Select Your All-Inclusive PlatyPi Variant',
    subtitle: 'Every variant is pre-organized into one self-contained folder plus clean USB root launchers and Ventoy rules.',
  },
  {
    id: 'flash',
    number: '03',
    shortTitle: 'Flash to USB',
    title: 'Flash One-Shot Package to USB Stick',
    subtitle: 'Write straight to a plugged-in USB drive, extract the single one-shot ZIP to your drive root, or build folders locally.',
  },
  {
    id: 'launch',
    number: '04',
    shortTitle: 'Launch From USB',
    title: 'Launch PlatyPi Directly From USB Stick',
    subtitle: 'Plug the stick into Windows, macOS, Kali, Parrot, Raspberry Pi, or Android and boot straight off USB in one click.',
  },
] as const;

export interface VentoyCreationStep {
  id: string;
  title: string;
  detail: string;
  command?: string;
  tip?: string;
}

export function getVentoyCreationSteps(hostOs: UsbHostOs): VentoyCreationStep[] {
  if (hostOs === 'windows') {
    return [
      {
        id: 'win-download',
        title: 'Download official Ventoy for Windows',
        detail: 'Grab the latest ventoy-*-windows.zip release from ventoy.net and unzip it on your PC.',
        tip: 'Use a 16 GB+ drive for PlatyPi Lite, 32–64 GB for PlatyPi OS, or 64–128 GB+ for PlatyPi Beast.',
      },
      {
        id: 'win-plugin',
        title: 'Plug in your USB stick or external SSD/HDD',
        detail: 'Back up anything important first — installing Ventoy formats the entire USB device cleanly.',
      },
      {
        id: 'win-config',
        title: 'Configure Partition Style & Secure Boot in Ventoy2Disk.exe',
        detail: 'Right-click Ventoy2Disk.exe → Run as Administrator. Open Option → Partition Style → GPT, enable Secure Boot Support, and select your USB drive.',
        tip: 'Leave the main data partition formatted as exFAT so large >4 GB offline AI models and ISOs fit without FAT32 limits.',
      },
      {
        id: 'win-install',
        title: 'Click Install and verify the VENTOY drive letter',
        detail: 'Click Install, confirm the two safety prompts, and wait ~15 seconds. Windows Explorer will show a clean empty drive labeled VENTOY (for example E:\\).',
      },
    ];
  }

  if (hostOs === 'linux') {
    return [
      {
        id: 'lin-download',
        title: 'Download official Ventoy for Linux',
        detail: 'Download ventoy-*-linux.tar.gz from ventoy.net and extract it in your Downloads folder.',
        command: 'tar -xzf ventoy-*-linux.tar.gz && cd ventoy-*',
      },
      {
        id: 'lin-identify',
        title: 'Identify your USB stick device node',
        detail: 'Plug in your USB stick or external HD and confirm its device path (such as /dev/sdb or /dev/sdc — never your internal NVMe/sda disk).',
        command: 'lsblk -d -o NAME,SIZE,MODEL,TRAN',
      },
      {
        id: 'lin-install',
        title: 'Install Ventoy with GPT + Secure Boot',
        detail: 'Run VentoyGUI.x86_64 or install cleanly from terminal (replace /dev/sdX with your actual USB stick).',
        command: 'sudo ./Ventoy2Disk.sh -i -g -s /dev/sdX',
        tip: '-g enables GPT (required for >2 TB external drives and modern UEFI), and -s enables Secure Boot support.',
      },
      {
        id: 'lin-mount',
        title: 'Re-plug and confirm the VENTOY exFAT partition mounts',
        detail: 'Unplug and re-insert the USB stick so it mounts at /media/$USER/VENTOY or /run/media/$USER/VENTOY.',
        command: 'lsblk -o NAME,LABEL,FSTYPE,SIZE,MOUNTPOINT',
      },
    ];
  }

  return [
    {
      id: 'mac-prep',
      title: 'Check how you will boot on macOS',
      detail: 'Ventoy creates UEFI/BIOS bootable sticks for x86 PCs/Linux hosts. On macOS you can prepare a standard exFAT USB stick in Disk Utility (for instant portable PlatyPi launch on Mac/Windows/Linux/Pi/Android), or run Ventoy inside a Linux VM / Windows PC for full UEFI multi-ISO boot.',
      tip: 'PlatyPi’s one-shot folder works identically on both a Ventoy-formatted stick and a plain exFAT stick.',
    },
    {
      id: 'mac-diskutil',
      title: 'Format USB stick as exFAT (GUID Partition Map)',
      detail: 'Open Disk Utility → View → Show All Devices → pick your USB stick → Erase → Name: VENTOY, Format: ExFAT, Scheme: GUID Partition Map.',
      command: 'diskutil list external',
    },
    {
      id: 'mac-verify',
      title: 'Confirm /Volumes/VENTOY is mounted and writable',
      detail: 'Verify your USB stick appears under /Volumes/VENTOY so Stage 3 can flash the one-shot PlatyPi layout directly onto it.',
      command: 'ls -la /Volumes/VENTOY',
    },
  ];
}

export interface UsbRootTreeNode {
  path: string;
  role: string;
  purpose: string;
  tag: 'root' | 'ventoy' | 'variant';
}

export function buildOneShotUsbTreePreview(editionId: PlatyPiEditionId): UsbRootTreeNode[] {
  const spec = getEditionSpec(editionId);
  return [
    {
      path: 'BOOT-PLATYPI.bat',
      role: 'Windows 1-Click Direct USB Launcher',
      purpose: 'Double-click straight from the USB root on Windows 10/11 to launch PlatyPi immediately.',
      tag: 'root',
    },
    {
      path: 'BOOT-PLATYPI.sh',
      role: 'Linux / Kali / Parrot / Pi / Termux Launcher',
      purpose: 'One-command direct boot straight from the USB stick on any Unix host.',
      tag: 'root',
    },
    {
      path: 'BOOT-PLATYPI-macOS.command',
      role: 'macOS Finder 1-Click Launcher',
      purpose: 'Double-click in macOS Finder (Apple Silicon or Intel) to boot straight off USB.',
      tag: 'root',
    },
    {
      path: 'ventoy/ventoy.json',
      role: 'Clean Ventoy Multi-Boot Menu Config',
      purpose: 'Placed at the exact USB root path Ventoy reads on UEFI/BIOS boot.',
      tag: 'ventoy',
    },
    {
      path: 'ISOs/',
      role: 'Optional Bare-Metal ISO Drop Folder',
      purpose: 'Drop Kali, Parrot, Windows, or PlatyPi Live ISOs here — Ventoy only lists files in ISOs/.',
      tag: 'ventoy',
    },
    {
      path: `${spec.folderName}/`,
      role: `All-Inclusive ${spec.name} System Folder (.ventoyignore protected)`,
      purpose: 'Pre-organized boot/, drivers/ (20 adapters), tor/, pentest/, platypi_system/, downloads/, models/, captures/, and SHA256SUMS.txt.',
      tag: 'variant',
    },
  ];
}

export interface LaunchFromUsbGuide {
  id: LaunchTargetOs;
  label: string;
  entryFile: string;
  quickCommand: string;
  steps: string[];
  postBootTips: string[];
}

export function getLaunchFromUsbGuide(
  editionId: PlatyPiEditionId,
  target: LaunchTargetOs
): LaunchFromUsbGuide {
  const spec = getEditionSpec(editionId);
  const folder = spec.folderName;

  switch (target) {
    case 'windows':
      return {
        id: 'windows',
        label: 'Windows 10 / 11',
        entryFile: 'BOOT-PLATYPI.bat',
        quickCommand: `E:\\BOOT-PLATYPI.bat`,
        steps: [
          'Plug your Ventoy / PlatyPi USB stick into any USB 3.0 port.',
          `Open the USB drive in File Explorer and double-click BOOT-PLATYPI.bat at the drive root (or open ${folder}\\PlatyPi.exe).`,
          'PlatyPi starts its local offline server right off the USB stick and opens http://127.0.0.1:3000 automatically.',
        ],
        postBootTips: [
          `Optional: run ${folder}\\Pull-Edition-AI.bat once to cache ${spec.aiSummary} directly onto the USB stick.`,
          `Optional: run ${folder}\\VERIFY-FLASH-DRIVE.bat anytime to verify every file against SHA256SUMS.txt.`,
        ],
      };
    case 'macos':
      return {
        id: 'macos',
        label: 'macOS (Apple & Intel)',
        entryFile: 'BOOT-PLATYPI-macOS.command',
        quickCommand: `bash /Volumes/VENTOY/BOOT-PLATYPI.sh`,
        steps: [
          'Plug in your USB stick so it mounts at /Volumes/VENTOY (or your drive name).',
          'Double-click BOOT-PLATYPI-macOS.command in Finder (or right-click → Open on first run to clear Gatekeeper).',
          'Terminal launches PlatyPi directly from the USB stick and opens the full interface in your default browser.',
        ],
        postBootTips: [
          `Run bash /Volumes/VENTOY/${folder}/Pull-Edition-AI.sh once to store local GGUF AI weights on the stick.`,
          'Everything stays portable on the USB stick unless you choose to copy it to your Mac.',
        ],
      };
    case 'linux':
      return {
        id: 'linux',
        label: 'Kali / Parrot / Linux',
        entryFile: 'BOOT-PLATYPI.sh',
        quickCommand: `bash /media/$USER/VENTOY/BOOT-PLATYPI.sh`,
        steps: [
          'Plug in your USB stick and open Terminal (replace VENTOY with your mount path if different).',
          'Run bash /media/$USER/VENTOY/BOOT-PLATYPI.sh — it auto-detects Kali, Parrot, Ubuntu, or Arch and launches straight from USB.',
          'If Tor is installed on the host, the launcher automatically brings up the local SOCKS5 proxy (127.0.0.1:9050) for PlatyPi Tor Browser.',
        ],
        postBootTips: [
          `Install drivers for external Wi-Fi/BLE/SDR/LoRa adapters via: bash /media/$USER/VENTOY/${folder}/drivers/Install-All-Drivers-Linux.sh`,
          `Verify checksums anytime via: bash /media/$USER/VENTOY/${folder}/verify-flash-drive.sh`,
        ],
      };
    case 'pi':
      return {
        id: 'pi',
        label: 'Raspberry Pi 4 / 5',
        entryFile: editionId === 'lite' ? 'BOOT-PLATYPI.sh' : `${folder}/PlatyPi-PiOS.run`,
        quickCommand:
          editionId === 'lite'
            ? `bash /media/$USER/VENTOY/BOOT-PLATYPI.sh`
            : `bash /media/$USER/VENTOY/${folder}/PlatyPi-PiOS.run`,
        steps: [
          'Plug the USB stick into a blue USB 3.0 port on your Raspberry Pi 4 or Pi 5.',
          editionId === 'lite'
            ? 'Run bash /media/$USER/VENTOY/BOOT-PLATYPI.sh to launch the lightweight portable runtime immediately.'
            : `Run bash /media/$USER/VENTOY/${folder}/PlatyPi-PiOS.run to launch immediately, or flash ${folder}/downloads/PlatyPi-Pi4-Pi5-SD-Kit.zip for a dedicated Pi microSD.`,
          'Access PlatyPi locally on the Pi screen or over LAN at http://<pi-ip>:3000.',
        ],
        postBootTips: [
          'For Pi 5 (8 GB), the Edge 4B local LLM runs comfortably off USB 3.0 storage.',
        ],
      };
    case 'android':
      return {
        id: 'android',
        label: 'Android (APK / Termux)',
        entryFile: `${folder}/PlatyPi.apk`,
        quickCommand: `bash /sdcard/Download/${folder}/PlatyPi-Termux.sh`,
        steps: [
          'Connect the USB stick to your Android phone/tablet with a USB-C OTG adapter.',
          `Open Files, navigate into ${folder}/, and tap PlatyPi.apk to install the 100% offline Android app.`,
          'For full Termux shell & local server mode, run PlatyPi-Termux.sh inside Termux.',
        ],
        postBootTips: [
          'The signed PlatyPi.apk runs 100% offline with zero remote server dependency.',
        ],
      };
    case 'ventoy':
      return {
        id: 'ventoy',
        label: 'Ventoy Bare-Metal Boot',
        entryFile: 'ISOs/ + ventoy/ventoy.json',
        quickCommand: `sudo bash /media/$USER/VENTOY/${folder}/boot/live-build-iso.sh`,
        steps: [
          'Drop any bootable .iso (Kali Live, Parrot OS, or a custom PlatyPi Live ISO built with boot/live-build-iso.sh) into the USB root ISOs/ folder.',
          'Keep the USB stick plugged in, restart your PC, and tap the Boot Menu key (F12, F2, Esc, or Del depending on motherboard).',
          'Select your Ventoy USB stick — Ventoy displays only your clean ISOs/ list because every PlatyPi system folder carries .ventoyignore.',
          `Once booted into the Live OS, run bash /media/*/VENTOY/BOOT-PLATYPI.sh to launch ${spec.name} directly off the same stick.`,
        ],
        postBootTips: [
          'Because your PlatyPi folder sits beside ISOs/ on the same exFAT partition, your snapshots, drivers, and AI models persist across reboots.',
        ],
      };
  }
}

export function buildOneShotExtractCommand(
  editionId: PlatyPiEditionId,
  hostOs: 'windows' | 'unix',
  originUrl: string,
  targetDriveExample?: string
): string {
  const spec = getEditionSpec(editionId);
  const cleanOrigin = originUrl.replace(/\/+$/, '');
  const isLocalHostOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin);

  if (hostOs === 'windows') {
    const dest = targetDriveExample || 'E:\\';
    return isLocalHostOrigin
      ? `powershell -ExecutionPolicy Bypass -Command "Invoke-WebRequest -Uri '${cleanOrigin}/api/edition-bundle/${editionId}' -OutFile '$env:TEMP\\${spec.zipFilename}'; Expand-Archive '$env:TEMP\\${spec.zipFilename}' -DestinationPath '${dest}' -Force; Start-Process '${dest}BOOT-PLATYPI.bat'"`
      : `powershell -ExecutionPolicy Bypass -Command "Expand-Archive \\"$env:USERPROFILE\\Downloads\\${spec.zipFilename}\\" -DestinationPath '${dest}' -Force"`;
  }

  const mount = targetDriveExample || '/Volumes/VENTOY';
  return isLocalHostOrigin
    ? `curl -fL '${cleanOrigin}/api/edition-bundle/${editionId}' -o /tmp/${spec.zipFilename} && unzip -oq /tmp/${spec.zipFilename} -d "${mount}" && chmod +x "${mount}/BOOT-PLATYPI.sh" "${mount}/${spec.folderName}/BOOT-PLATYPI.sh"`
    : `unzip -oq ~/Downloads/${spec.zipFilename} -d "${mount}" && chmod +x "${mount}/BOOT-PLATYPI.sh" "${mount}/${spec.folderName}/BOOT-PLATYPI.sh"`;
}
