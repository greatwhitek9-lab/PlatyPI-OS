export const OFFLINE_SHIMMED_ENDPOINTS = [
  '/api/health',
  '/api/ai-wallet',
  '/api/live/wireshark/status',
  '/api/live/wireshark/interfaces',
  '/api/live/sdr-probe',
  '/api/wardrive/status',
  '/api/router/status',
  '/api/router/models',
  '/api/osint/env',
  '/api/osint/lookup',
  '/api/wifi-adapters/missing-drivers',
  '/api/live/wifi-scan',
  '/api/live/ble-scan',
  '/api/live/fusion-scan',
  '/api/live/airspace',
  '/api/live/global-airspace',
  '/api/live/host-location',
  '/api/live/satellites',
  '/api/release/manifest',
  '/api/release/verify',
  '/api/release/updates',
  '/api/pi5-runtime/telemetry',
  '/api/pi5-os/ssh-probe',
  '/api/pi5-os/health',
  '/api/pi5-os/repos-status',
  '/api/drivers/probe',
  '/api/drivers/lookup',
  '/api/hardware/profiles',
  '/api/hardware/scan',
  '/api/hardware/auto-setup',
  '/api/flash-drive/drives',
  '/api/system/health',
  '/api/models/vault',
  '/api/tools/catalog',
  '/api/windows-app-kit',
  '/api/host-link/info',
  '/api/watch/state',
  '/api/watch/qa',
  '/api/gotchi/execute-tool',
] as const;

export interface ApkParityMetadata {
  versionName: string;
  versionCode: number;
  sourceFingerprint: string;
  apkMode: 'offline-local' | 'termux-local' | 'hosted';
  assetCount: number;
  imageAssetCount: number;
  shimmedEndpointCount: number;
  shimmedEndpoints: string[];
  offlineReady: boolean;
}

export type OfflineOsGuideTarget =
  | 'android-apk'
  | 'pi-os'
  | 'windows-pc'
  | 'linux-kali'
  | 'galaxy-watch';

export interface OfflineOsSetupGuide {
  target: OfflineOsGuideTarget;
  title: string;
  summary: string;
  steps: string[];
}

export function buildApkParityMetadata(input: {
  versionName: string;
  versionCode: number;
  sourceFingerprint: string;
  apkMode: 'offline-local' | 'termux-local' | 'hosted';
  assetPaths: string[];
  shimmedEndpoints?: readonly string[];
}): ApkParityMetadata {
  const uniquePaths = Array.from(new Set(input.assetPaths.map((p) => p.replace(/^\/+/, ''))));
  const imageAssetCount = uniquePaths.filter((p) =>
    /\.(png|jpg|jpeg|webp|svg|ico)$/i.test(p)
  ).length;
  const endpoints = Array.from(input.shimmedEndpoints ?? OFFLINE_SHIMMED_ENDPOINTS);

  return {
    versionName: input.versionName || '1.1.0-offline-apk',
    versionCode:
      Number.isInteger(input.versionCode) && input.versionCode > 0 ? input.versionCode : 1,
    sourceFingerprint: input.sourceFingerprint || 'apk-embedded',
    apkMode: input.apkMode,
    assetCount: uniquePaths.length,
    imageAssetCount,
    shimmedEndpointCount: endpoints.length,
    shimmedEndpoints: endpoints,
    offlineReady: input.apkMode === 'offline-local' && uniquePaths.length > 0,
  };
}

export function buildOfflineOsSetupGuide(target: OfflineOsGuideTarget): OfflineOsSetupGuide {
  switch (target) {
    case 'galaxy-watch':
      return {
        target,
        title: 'Samsung Galaxy Watch (Wear OS Host :3000)',
        summary:
          'Install PlatyPi-GalaxyWatch.apk on Wear OS 3/4/5+ to run an embedded HTTP host on port 3000 with full Gotchi Pet/Snack/Train controls and AI Q&A.',
        steps: [
          'Enable Developer Options and Wireless Debugging on your Samsung Galaxy Watch.',
          'Run adb connect <WATCH_IP>:5555 && adb install -r PlatyPi-GalaxyWatch.apk over Wi-Fi.',
          'Open PlatyPi Watch; it automatically starts listening on port 3000 across Wi-Fi.',
          'Scan the pairing QR or enter http://<WATCH_IP>:3000 on your phone PlatyPi app for full capabilities.',
        ],
      };
    case 'pi-os':
      return {
        target,
        title: 'Raspberry Pi 5 (PlatyPi OS) Setup',
        summary:
          'Expose PlatyPi OS over Wi-Fi Hotspot (10.42.0.1), USB-C Ethernet Gadget (10.55.0.1), or LAN mDNS (platypi.local).',
        steps: [
          'Boot the flashed microSD or NVMe on Pi 5 and wait for the PlatyPi-5G hotspot or LAN DHCP address.',
          'Verify OpenSSH and the local web bridge are running: sudo systemctl status ssh platypi.',
          'From your phone or laptop on the same network, scan platypi.local or connect via ssh platypi@10.42.0.1.',
          'Attach Wi-Fi/BLE/SDR USB adapters to the Pi 5 blue USB 3.0 ports, then inspect lsusb and dmesg.',
        ],
      };
    case 'windows-pc':
      return {
        target,
        title: 'Windows PC (PlatyPi OS On the Go)',
        summary:
          'Link your Android phone to your Windows PC running PlatyPi.exe over Mobile Hotspot (192.168.137.1), Home/Office Wi-Fi, or Tailscale private VPN anywhere over 4G/5G.',
        steps: [
          'In PlatyPi on Windows (Device & OS → Windows App), turn ON "LAN Access" so PlatyPi binds port 3000 and allows phone connections.',
          'Allow TCP port 3000 on Private Wi-Fi in Windows Defender Firewall (copy the one-line PowerShell rule from the Link menu).',
          'For on-the-go access away from home Wi-Fi, install Tailscale on both Windows and Android and use your PC 100.x.x.x address — no router port forwarding needed.',
          'Optional: enable Windows OpenSSH Server to run encrypted SSH tunnels and PowerShell commands from Termux on Android.',
        ],
      };
    case 'linux-kali':
      return {
        target,
        title: 'Linux / Kali / Termux Host Setup',
        summary:
          'Run the local Node/Express bridge when you need live TCP SSH probes, USB bus scanning, or driver diagnostics.',
        steps: [
          'Launch PlatyPi on your host using PlatyPi-Kali.run, PlatyPi-Parrot.run, or PlatyPi-Termux.sh.',
          'Forward the web cockpit securely over SSH: ssh -N -L 3000:127.0.0.1:3000 platypi@10.42.0.1.',
          'Keep external adapter drivers scoped to your host OS (Kali/Debian, Arch/BlackArch, Windows, or macOS).',
        ],
      };
    case 'android-apk':
    default:
      return {
        target: 'android-apk',
        title: 'Android Offline APK Setup',
        summary:
          'The standalone APK runs 100% locally without a server. Direct TCP port 22 SSH probing requires a local bridge or Termux.',
        steps: [
          'Join the Pi 5 Wi-Fi hotspot (PlatyPi-5G) or connect via a USB-C Ethernet gadget cable.',
          'Copy the SSH command into Termux (or ConnectBot) to open an encrypted tunnel to localhost:3000.',
          'For local USB hardware flashing on Android, use the built-in USB-C OTG flasher when prompted.',
        ],
      };
  }
}

export function buildOfflinePi5ProbePayload(params: {
  host: string;
  sshUser: string;
  sshPort: number;
  httpPort: number;
  transport: string;
  sshCommand: string;
  webUrl: string;
}) {
  return {
    online: false,
    sshAvailable: false,
    httpReady: false,
    offline: true,
    host: params.host,
    sshPort: params.sshPort,
    httpPort: params.httpPort,
    sshUser: params.sshUser,
    transport: params.transport,
    sshCommand: params.sshCommand,
    webUrl: params.webUrl,
    latencyMs: null,
    checkedAt: new Date().toISOString(),
    statusNote:
      'Device not detected from offline Android APK: direct TCP SSH probing requires the local PlatyPi bridge or Termux tunnel on the same Wi-Fi/USB-C network.',
  };
}
