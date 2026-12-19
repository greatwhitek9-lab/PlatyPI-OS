import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Globe,
  Laptop,
  Monitor,
  Package,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Terminal,
  Wifi,
} from 'lucide-react';
import {
  buildWindowsEnableOpenSshCommand,
  buildWindowsKitDownloadPath,
  buildWindowsPhonePairingFirewallCommand,
  buildWindowsPowerShellOneLiner,
  buildWindowsShowIpUrlsCommand,
  loadStoredWindowsAppConfig,
  saveStoredWindowsAppConfig,
  WINDOWS_APP_CAPABILITIES,
  type WindowsAppConfig,
} from '../utils/windowsDesktopEngine';
import { downloadFromEndpoint } from '../utils/browserDownload';

interface HostPairingUrlEntry {
  interfaceName: string;
  address: string;
  kind: 'hotspot' | 'tailscale' | 'lan';
  label: string;
  url: string;
}

export interface WindowsDesktopAppCardProps {
  defaultOnlineServerOrigin?: string;
  isDeviceOnline?: boolean;
  exeSizeLabel?: string;
}

export const WindowsDesktopAppCard: React.FC<WindowsDesktopAppCardProps> = ({
  defaultOnlineServerOrigin = '',
  isDeviceOnline = true,
  exeSizeLabel,
}) => {
  const [config, setConfig] = useState<WindowsAppConfig>(() => {
    const stored = loadStoredWindowsAppConfig();
    if (!stored.onlineServerOrigin && defaultOnlineServerOrigin) {
      return { ...stored, onlineServerOrigin: defaultOnlineServerOrigin };
    }
    return stored;
  });
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [downloadingExe, setDownloadingExe] = useState(false);
  const [downloadingKit, setDownloadingKit] = useState(false);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [pairingUrls, setPairingUrls] = useState<HostPairingUrlEntry[]>([]);
  const [pairingPlatform, setPairingPlatform] = useState<string | null>(null);
  const [checkingPairing, setCheckingPairing] = useState(false);

  const updateConfig = (patch: Partial<WindowsAppConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveStoredWindowsAppConfig(next);
      return next;
    });
  };

  const kitPath = useMemo(() => buildWindowsKitDownloadPath(config), [config]);
  const psOneLiner = useMemo(
    () => buildWindowsPowerShellOneLiner(config.onlineServerOrigin),
    [config.onlineServerOrigin]
  );
  const firewallCmd = useMemo(
    () => buildWindowsPhonePairingFirewallCommand(config.preferredPort),
    [config.preferredPort]
  );
  const showIpCmd = useMemo(
    () => buildWindowsShowIpUrlsCommand(config.preferredPort),
    [config.preferredPort]
  );
  const enableSshCmd = useMemo(() => buildWindowsEnableOpenSshCommand(), []);

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmd(id);
      window.setTimeout(() => setCopiedCmd((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      setCopiedCmd(null);
    }
  };

  const handleDetectPairingUrls = async () => {
    setCheckingPairing(true);
    try {
      const resp = await fetch('/api/host-link/info');
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        platform?: string;
        pairingUrls?: HostPairingUrlEntry[];
      };
      setPairingPlatform(typeof data.platform === 'string' ? data.platform : null);
      setPairingUrls(Array.isArray(data.pairingUrls) ? data.pairingUrls : []);
    } catch {
      setPairingUrls([]);
    } finally {
      setCheckingPairing(false);
    }
  };

  const handleDownloadExe = async () => {
    setDownloadNote(null);
    setDownloadingExe(true);
    try {
      await downloadFromEndpoint('/api/installer/windows', 'PlatyPi.exe');
      setDownloadNote('Downloaded PlatyPi.exe — double-click to launch in a dedicated native Windows app window.');
    } catch (err) {
      setDownloadNote(
        err instanceof Error ? err.message : 'Could not download PlatyPi.exe right now.'
      );
    } finally {
      setDownloadingExe(false);
    }
  };

  const handleDownloadKit = async () => {
    setDownloadNote(null);
    setDownloadingKit(true);
    try {
      await downloadFromEndpoint(kitPath, 'PlatyPi-Windows-Native-Kit.zip');
      setDownloadNote(
        'Downloaded PlatyPi-Windows-Native-Kit.zip with PlatyPi.exe, Install/Uninstall scripts, your config, and Electron system-tray wrapper.'
      );
    } catch (err) {
      setDownloadNote(
        err instanceof Error
          ? err.message
          : 'Could not download Windows Native Kit right now.'
      );
    } finally {
      setDownloadingKit(false);
    }
  };

  return (
    <section
      data-testid="windows-desktop-app-card"
      aria-labelledby="windows-desktop-app-title"
      className="rounded-2xl bg-[#0F141B] border border-[#24303D] overflow-hidden shadow-xl"
    >
      {/* Header */}
      <div className="px-5 py-4 bg-[#11161D] border-b border-[#24303D] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#5EEAD4]">
            <Laptop className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Windows 11 / 10 x64 · Native Desktop App</span>
            <span
              className={`px-2 py-0.5 rounded border text-[10px] ${
                isDeviceOnline
                  ? 'border-[#14B8A6]/50 bg-[#0B2A27] text-[#5EEAD4]'
                  : 'border-amber-500/40 bg-[#1D160B] text-amber-300'
              }`}
            >
              {isDeviceOnline ? 'Online Capable' : 'Offline Mode'}
            </span>
          </div>
          <h2
            id="windows-desktop-app-title"
            className="text-base sm:text-lg font-display font-bold text-[#F8FAFC]"
          >
            Full Native Windows Application (Online + Local Hybrid)
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl">
            Single native <code className="font-mono text-slate-200">PlatyPi.exe</code> binary that opens a chromeless Edge/Chrome desktop window, connects online when internet is available, creates Desktop/Start Menu shortcuts, and ships with an optional Electron system-tray NSIS installer kit.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="windows-download-exe-btn"
            disabled={downloadingExe}
            onClick={() => void handleDownloadExe()}
            className="min-h-[42px] px-4 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
          >
            {downloadingExe ? (
              <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              Download PlatyPi.exe{exeSizeLabel ? ` (${exeSizeLabel})` : ''}
            </span>
          </button>
          <button
            type="button"
            data-testid="windows-download-kit-btn"
            disabled={downloadingKit}
            onClick={() => void handleDownloadKit()}
            className="min-h-[42px] px-4 rounded-xl border border-[#14B8A6]/60 bg-[#0B2A27] hover:bg-[#0E3632] text-[#5EEAD4] text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
          >
            {downloadingKit ? (
              <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Package className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Download Full Kit (.zip)</span>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-5 space-y-5">
        {downloadNote && (
          <div
            data-testid="windows-download-note"
            className="rounded-xl bg-[#0B2A27]/60 border border-[#14B8A6]/40 px-3.5 py-2.5 text-xs text-[#5EEAD4]"
          >
            {downloadNote}
          </div>
        )}

        {/* Capability Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {WINDOWS_APP_CAPABILITIES.map((cap) => (
            <div
              key={cap.id}
              className="p-3 rounded-xl bg-[#0B0F14] border border-[#1E293B] space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F8FAFC]">{cap.title}</span>
                <span className="text-[10px] font-mono uppercase text-[#5EEAD4] shrink-0">
                  {cap.mode}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">{cap.detail}</p>
            </div>
          ))}
        </div>

        {/* Interactive Installer & Online Configuration */}
        <div className="rounded-xl bg-[#090D12] border border-[#1E293B] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Monitor className="w-4 h-4 text-[#5EEAD4]" aria-hidden="true" />
              <span>Customize Your Windows App Kit</span>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Saved inside platypi-windows-config.json
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Window Mode */}
            <div className="md:col-span-4 space-y-1">
              <label className="block text-[11px] font-mono text-slate-400">
                Launch Window Mode
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'native-window', label: 'App Window' },
                    { id: 'browser-tab', label: 'Browser Tab' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`windows-mode-${item.id}`}
                    onClick={() => updateConfig({ appMode: item.id })}
                    className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                      config.appMode === item.id
                        ? 'bg-[#14B8A6] border-[#14B8A6] text-[#042F2E]'
                        : 'bg-[#11161D] border-[#24303D] text-slate-300 hover:border-[#334155]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Online Server URL */}
            <div className="md:col-span-6 space-y-1">
              <label
                htmlFor="windows-online-url-input"
                className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400"
              >
                <Globe className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                <span>Online Server URL (for live updates &amp; cloud APIs)</span>
              </label>
              <input
                id="windows-online-url-input"
                data-testid="windows-online-url-input"
                type="url"
                value={config.onlineServerOrigin}
                onChange={(e) => updateConfig({ onlineServerOrigin: e.target.value })}
                placeholder="https://your-platypi-server.example.com"
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#0B0F14] border border-[#24303D] focus:border-[#14B8A6] text-xs font-mono text-[#F8FAFC] focus:outline-none"
              />
            </div>

            {/* Local Port */}
            <div className="md:col-span-2 space-y-1">
              <label
                htmlFor="windows-port-input"
                className="block text-[11px] font-mono text-slate-400"
              >
                Local Port
              </label>
              <input
                id="windows-port-input"
                type="number"
                min={1024}
                max={65535}
                value={config.preferredPort}
                onChange={(e) =>
                  updateConfig({ preferredPort: Number(e.target.value) || 3000 })
                }
                className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#0B0F14] border border-[#24303D] focus:border-[#14B8A6] text-xs font-mono text-[#F8FAFC] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={config.createDesktopShortcut}
                onChange={(e) =>
                  updateConfig({ createDesktopShortcut: e.target.checked })
                }
                className="accent-[#14B8A6]"
              />
              <span>Desktop Shortcut</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={config.createStartMenuShortcut}
                onChange={(e) =>
                  updateConfig({ createStartMenuShortcut: e.target.checked })
                }
                className="accent-[#14B8A6]"
              />
              <span>Start Menu Entry</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] cursor-pointer text-slate-200">
              <input
                type="checkbox"
                data-testid="windows-bind-lan-checkbox"
                checked={config.bindLan}
                onChange={(e) => updateConfig({ bindLan: e.target.checked })}
                className="accent-[#14B8A6]"
              />
              <span className="inline-flex items-center gap-1">
                <Wifi className="w-3 h-3 text-[#5EEAD4]" aria-hidden="true" />
                <span>LAN Access</span>
              </span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={config.launchFullscreen}
                onChange={(e) =>
                  updateConfig({ launchFullscreen: e.target.checked })
                }
                className="accent-[#14B8A6]"
              />
              <span>Start Fullscreen</span>
            </label>
          </div>
        </div>

        {/* One-Line PowerShell Launch / Install Command */}
        <div className="rounded-xl bg-[#090D12] border border-[#1E293B] p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-slate-300">
              <Terminal className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
              <span>One-Line Windows PowerShell Launcher</span>
            </span>
            <button
              type="button"
              data-testid="windows-copy-ps-btn"
              onClick={() => void handleCopyText('ps-launch', psOneLiner)}
              className="min-h-[32px] px-2.5 rounded-lg border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-[11px] font-mono text-[#5EEAD4] inline-flex items-center gap-1"
            >
              {copiedCmd === 'ps-launch' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCmd === 'ps-launch' ? 'Copied' : 'Copy Command'}</span>
            </button>
          </div>
          <div
            data-testid="windows-ps-preview"
            className="font-mono text-[11px] text-slate-200 bg-[#0B0F14] border border-[#24303D] rounded-lg px-3 py-2 overflow-x-auto whitespace-nowrap"
          >
            {psOneLiner}
          </div>
          <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
            <span>
              Honest check: PlatyPi.exe reports real Windows OpenSSH, Npcap, Wireshark/tshark, COM serial ports, and live online server reachability on launch.
            </span>
          </p>
        </div>

        {/* Pair Android Phone On the Go */}
        <div
          data-testid="windows-android-pair-section"
          className="rounded-xl bg-[#08151A] border border-[#14B8A6]/40 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#5EEAD4]">
                <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Link Android Phone to This Windows PC (On the Go)</span>
              </div>
              <p className="text-[11px] text-slate-300">
                Turn on <strong>LAN Access</strong> above, allow TCP {config.preferredPort} on Private Wi-Fi, then open your PC URL from the Android app Link menu (Hotspot, Wi-Fi, or Tailscale VPN).
              </p>
            </div>
            <button
              type="button"
              data-testid="windows-detect-pair-urls-btn"
              disabled={checkingPairing}
              onClick={() => void handleDetectPairingUrls()}
              className="min-h-[36px] px-3 rounded-lg border border-[#14B8A6]/60 bg-[#0B2A27] hover:bg-[#0E3632] text-[11px] font-semibold text-[#5EEAD4] inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingPairing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Detect Host URLs</span>
            </button>
          </div>

          {pairingUrls.length > 0 ? (
            <div className="space-y-1.5">
              {pairingUrls.map((entry) => (
                <div
                  key={entry.url}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0B0F14] border border-[#24303D] px-3 py-2 text-[11px] font-mono"
                >
                  <div className="min-w-0 truncate">
                    <span className="text-[#5EEAD4] mr-2">{entry.label}</span>
                    <span className="text-slate-200">{entry.url}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(entry.url, entry.url)}
                    className="inline-flex items-center gap-1 text-[#38BDF8] hover:text-white shrink-0"
                  >
                    {copiedCmd === entry.url ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedCmd === entry.url ? 'Copied' : 'Copy URL'}</span>
                  </button>
                </div>
              ))}
              {pairingPlatform && pairingPlatform !== 'win32' && (
                <p className="text-[10px] font-mono text-slate-400">
                  Showing real interfaces of current host ({pairingPlatform}). On Windows, run PlatyPi.exe with LAN Access to print your PC’s exact IPv4 URLs.
                </p>
              )}
            </div>
          ) : null}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {[
              { id: 'win-fw', label: '1. Allow Firewall Port', cmd: firewallCmd },
              { id: 'win-ip', label: '2. Show PC Link URLs', cmd: showIpCmd },
              { id: 'win-ssh', label: '3. Enable OpenSSH (Optional)', cmd: enableSshCmd },
            ].map((item) => (
              <div
                key={item.id}
                className="rounded-lg bg-[#0B0F14] border border-[#1E293B] p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono text-slate-300 truncate">{item.label}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(item.id, item.cmd)}
                    className="text-[10px] font-mono text-[#5EEAD4] hover:text-white inline-flex items-center gap-1 shrink-0"
                  >
                    {copiedCmd === item.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedCmd === item.id ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="font-mono text-[10px] text-slate-400 truncate" title={item.cmd}>
                  {item.cmd}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
