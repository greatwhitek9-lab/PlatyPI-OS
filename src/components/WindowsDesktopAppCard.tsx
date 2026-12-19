import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Globe,
  Laptop,
  Loader2,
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
  clampWindowsPort,
  loadStoredWindowsAppConfig,
  saveStoredWindowsAppConfig,
  WINDOWS_APP_CAPABILITIES,
  type WindowsAppConfig,
} from '../utils/windowsDesktopEngine';
import { downloadFromEndpoint, formatDownloadSize } from '../utils/browserDownload';

export interface WindowsDesktopAppCardProps {
  defaultOnlineServerOrigin?: string;
  isDeviceOnline?: boolean;
}

interface HostLinkInfoResponse {
  ok: boolean;
  platform: string;
  hostname: string;
  port: number;
  hostHeader: string;
  pairingUrls: string[];
  checkedAt: string;
  offline?: boolean;
}

export const WindowsDesktopAppCard: React.FC<WindowsDesktopAppCardProps> = ({
  defaultOnlineServerOrigin = '',
  isDeviceOnline = true,
}) => {
  const [config, setConfig] = useState<WindowsAppConfig>(() => {
    const stored = loadStoredWindowsAppConfig();
    if (!stored.onlineServerOrigin && defaultOnlineServerOrigin) {
      return { ...stored, onlineServerOrigin: defaultOnlineServerOrigin };
    }
    return stored;
  });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [detectingUrls, setDetectingUrls] = useState(false);
  const [hostLinkInfo, setHostLinkInfo] = useState<HostLinkInfoResponse | null>(null);
  const [detectError, setDetectError] = useState<string | null>(null);
  const [downloadingTarget, setDownloadingTarget] = useState<'exe' | 'zip' | null>(null);
  const [downloadPercent, setDownloadPercent] = useState<number>(0);
  const [downloadStatus, setDownloadStatus] = useState<{
    kind: 'info' | 'success' | 'error';
    message: string;
  } | null>(null);

  const updateConfig = (patch: Partial<WindowsAppConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveStoredWindowsAppConfig(next);
      return next;
    });
  };

  const kitDownloadUrl = useMemo(() => buildWindowsKitDownloadPath(config), [config]);
  const oneLiner = useMemo(
    () => buildWindowsPowerShellOneLiner(config.onlineServerOrigin),
    [config.onlineServerOrigin]
  );
  const firewallCmd = useMemo(
    () => buildWindowsPhonePairingFirewallCommand(config.preferredPort),
    [config.preferredPort]
  );
  const showIpsCmd = useMemo(
    () => buildWindowsShowIpUrlsCommand(config.preferredPort),
    [config.preferredPort]
  );
  const enableSshCmd = useMemo(() => buildWindowsEnableOpenSshCommand(), []);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleDetectHostUrls = async () => {
    setDetectingUrls(true);
    setDetectError(null);
    try {
      const resp = await fetch('/api/host-link/info');
      if (!resp.ok) {
        throw new Error(`Host link probe returned HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as HostLinkInfoResponse;
      setHostLinkInfo(data);
    } catch {
      setDetectError('Could not read local host interfaces. Run the PowerShell command below on Windows.');
    } finally {
      setDetectingUrls(false);
    }
  };

  const handleVerifiedDownload = async (target: 'exe' | 'zip') => {
    if (downloadingTarget !== null) return;
    const endpoint = target === 'exe' ? '/api/installer/windows' : kitDownloadUrl;
    const filename = target === 'exe' ? 'PlatyPi.exe' : 'PlatyPi-Windows-Native-Kit.zip';

    setDownloadingTarget(target);
    setDownloadPercent(0);
    setDownloadStatus({
      kind: 'info',
      message: `Preparing verified chunked download for ${filename}...`,
    });

    const result = await downloadFromEndpoint(endpoint, filename, {
      onProgress: ({ loadedBytes, totalBytes, percent }) => {
        setDownloadPercent(percent);
        setDownloadStatus({
          kind: 'info',
          message: `Downloading ${filename}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`,
        });
      },
    });

    setDownloadingTarget(null);
    if (result.ok) {
      const sizeLabel = formatDownloadSize(result.bytes);
      setDownloadPercent(100);
      setDownloadStatus({
        kind: 'success',
        message: result.needsManualSave
          ? `Verified ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Tap Save in the Downloads dock below to write it to your device.`
          : `Verified ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. If the preview blocked auto-save, tap Save in the Downloads dock below.`,
      });
    } else {
      setDownloadPercent(0);
      setDownloadStatus({
        kind: 'error',
        message: result.error,
      });
    }
  };

  return (
    <section
      data-testid="windows-desktop-app-card"
      className="rounded-2xl border border-[#24303D] bg-[#0F141B] p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-slate-400">
            <Laptop className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
            <span>Windows 11 / 10 x64 · Native Desktop App</span>
            <span
              className={`px-2 py-0.5 rounded border text-[10px] ${
                isDeviceOnline
                  ? 'border-[#14B8A6]/40 bg-[#0B2A27] text-[#5EEAD4]'
                  : 'border-amber-500/40 bg-amber-950/30 text-amber-300'
              }`}
            >
              {isDeviceOnline ? 'Online Capable' : 'Offline Hybrid Ready'}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-display font-bold text-[#F8FAFC]">
            Full Native Windows Application (Online + Local Hybrid)
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            Single native <code className="text-slate-200">PlatyPi.exe</code> binary that opens a chromeless
            Edge/Chrome desktop window, connects online when internet is available, creates Desktop/Start Menu
            shortcuts, and ships with an optional Electron system-tray NSIS installer kit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="windows-download-exe-btn"
            disabled={downloadingTarget !== null}
            onClick={() => void handleVerifiedDownload('exe')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {downloadingTarget === 'exe' ? (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {downloadingTarget === 'exe'
                ? `Downloading (${downloadPercent}%)`
                : 'Download PlatyPi.exe'}
            </span>
          </button>
          <button
            type="button"
            data-testid="windows-download-zip-btn"
            disabled={downloadingTarget !== null}
            onClick={() => void handleVerifiedDownload('zip')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#14B8A6]/50 bg-[#0B2A27] hover:bg-[#0E3632] text-[#5EEAD4] text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {downloadingTarget === 'zip' ? (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {downloadingTarget === 'zip'
                ? `Downloading (${downloadPercent}%)`
                : 'Download Full Kit (.zip)'}
            </span>
          </button>
        </div>
      </div>

      {downloadStatus && (
        <div
          data-testid="windows-download-status"
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center justify-between gap-3 ${
            downloadStatus.kind === 'error'
              ? 'border-red-500/40 bg-red-950/30 text-red-200'
              : downloadStatus.kind === 'success'
              ? 'border-[#14B8A6]/50 bg-[#0B2A27] text-[#5EEAD4]'
              : 'border-[#24303D] bg-[#0B0F14] text-slate-200'
          }`}
        >
          <span>{downloadStatus.message}</span>
          {downloadingTarget !== null && (
            <span className="font-mono text-[11px] shrink-0">{downloadPercent}%</span>
          )}
        </div>
      )}

      {/* Capability Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {WINDOWS_APP_CAPABILITIES.map((cap) => (
          <div
            key={cap.id}
            className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-3.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-100">{cap.title}</h3>
              <span className="text-[10px] font-mono uppercase text-[#5EEAD4] shrink-0">
                {cap.mode}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">{cap.detail}</p>
          </div>
        ))}
      </div>

      {/* Config Customizer */}
      <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
            <Laptop className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
            <span>Customize Your Windows App Kit</span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Saved inside platypi-windows-config.json
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr_130px] gap-3 items-end">
          <div className="space-y-1.5">
            <label className="text-[11px] font-mono text-slate-400">Launch Window Mode</label>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => updateConfig({ appMode: 'native-window' })}
                className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  config.appMode === 'native-window'
                    ? 'bg-[#14B8A6] border-[#14B8A6] text-[#042F2E]'
                    : 'bg-[#0F141B] border-[#24303D] text-slate-300 hover:border-[#334155]'
                }`}
              >
                App Window
              </button>
              <button
                type="button"
                onClick={() => updateConfig({ appMode: 'browser-tab' })}
                className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  config.appMode === 'browser-tab'
                    ? 'bg-[#14B8A6] border-[#14B8A6] text-[#042F2E]'
                    : 'bg-[#0F141B] border-[#24303D] text-slate-300 hover:border-[#334155]'
                }`}
              >
                Browser Tab
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="win-online-server-url"
              className="text-[11px] font-mono text-slate-400 inline-flex items-center gap-1"
            >
              <Globe className="w-3 h-3 text-[#5EEAD4]" aria-hidden="true" />
              <span>Online Server URL (for live updates &amp; cloud APIs)</span>
            </label>
            <input
              id="win-online-server-url"
              type="url"
              value={config.onlineServerOrigin}
              onChange={(e) => updateConfig({ onlineServerOrigin: e.target.value })}
              placeholder="https://your-platypi-server.example.com"
              className="w-full rounded-lg border border-[#24303D] bg-[#0F141B] px-3 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#14B8A6]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="win-local-port" className="text-[11px] font-mono text-slate-400">
              Local Port
            </label>
            <input
              id="win-local-port"
              type="number"
              min={1024}
              max={65535}
              value={config.preferredPort}
              onChange={(e) =>
                updateConfig({ preferredPort: clampWindowsPort(e.target.value, 3000) })
              }
              className="w-full rounded-lg border border-[#24303D] bg-[#0F141B] px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#14B8A6]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <label className="flex items-center gap-2 rounded-lg border border-[#24303D] bg-[#0F141B] px-3 py-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={config.createDesktopShortcut}
              onChange={(e) => updateConfig({ createDesktopShortcut: e.target.checked })}
              className="accent-[#14B8A6]"
            />
            <span>Desktop Shortcut</span>
          </label>
          <label className="flex items-center gap-2 rounded-lg border border-[#24303D] bg-[#0F141B] px-3 py-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={config.createStartMenuShortcut}
              onChange={(e) => updateConfig({ createStartMenuShortcut: e.target.checked })}
              className="accent-[#14B8A6]"
            />
            <span>Start Menu Entry</span>
          </label>
          <label className="flex items-center gap-2 rounded-lg border border-[#24303D] bg-[#0F141B] px-3 py-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={config.bindLan}
              onChange={(e) => updateConfig({ bindLan: e.target.checked })}
              className="accent-[#14B8A6]"
            />
            <Wifi className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
            <span>LAN Access</span>
          </label>
          <label className="flex items-center gap-2 rounded-lg border border-[#24303D] bg-[#0F141B] px-3 py-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={config.launchFullscreen}
              onChange={(e) => updateConfig({ launchFullscreen: e.target.checked })}
              className="accent-[#14B8A6]"
            />
            <span>Start Fullscreen</span>
          </label>
        </div>
      </div>

      {/* One-line PowerShell Launcher */}
      <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-slate-400">
            <Terminal className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
            <span>One-Line Windows PowerShell Launcher</span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy('oneliner', oneLiner)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#24303D] bg-[#0F141B] hover:border-[#14B8A6]/60 text-[11px] font-mono text-[#5EEAD4]"
          >
            {copiedKey === 'oneliner' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copiedKey === 'oneliner' ? 'Copied' : 'Copy Command'}</span>
          </button>
        </div>
        <div className="rounded-lg border border-[#24303D] bg-[#070A0F] px-3 py-2 font-mono text-[11px] text-slate-200 overflow-x-auto whitespace-nowrap">
          {oneLiner}
        </div>
        <p className="text-[11px] text-slate-400 inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
          <span>
            Honest check: PlatyPi.exe reports real Windows OpenSSH, Npcap, Wireshark/tshark, COM serial
            ports, and live online server reachability on launch.
          </span>
        </p>
      </div>

      {/* Link Android Phone to Windows PC */}
      <div
        data-testid="windows-android-pair-section"
        className="rounded-xl border border-[#14B8A6]/40 bg-[#08151A] p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#5EEAD4]">
              <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Link Android Phone to This Windows PC (On the Go)</span>
            </div>
            <p className="text-[11px] text-slate-300">
              Turn on <strong className="text-white">LAN Access</strong> above, allow TCP{' '}
              {config.preferredPort} on Private Wi-Fi, then open your PC URL from the Android app Link menu
              (Hotspot, Wi-Fi, or Tailscale VPN).
            </p>
          </div>
          <button
            type="button"
            data-testid="windows-detect-pair-urls-btn"
            onClick={() => void handleDetectHostUrls()}
            disabled={detectingUrls}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#14B8A6]/50 bg-[#0B2A27] hover:bg-[#0E3632] text-[#5EEAD4] text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {detectingUrls ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Detect Host URLs</span>
          </button>
        </div>

        {(hostLinkInfo || detectError) && (
          <div className="rounded-lg border border-[#24303D] bg-[#0B0F14] px-3 py-2.5 text-[11px] space-y-1.5">
            {detectError ? (
              <p className="text-amber-300">{detectError}</p>
            ) : hostLinkInfo?.pairingUrls && hostLinkInfo.pairingUrls.length > 0 ? (
              <div className="space-y-1.5">
                <span className="font-mono text-[#5EEAD4]">
                  Detected private / VPN URLs ({hostLinkInfo.hostname} · {hostLinkInfo.platform}):
                </span>
                <div className="flex flex-wrap gap-2">
                  {hostLinkInfo.pairingUrls.map((url) => (
                    <button
                      key={url}
                      type="button"
                      onClick={() => void handleCopy(`url-${url}`, url)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#14B8A6]/40 bg-[#0B2A27] font-mono text-[11px] text-[#5EEAD4] hover:text-white"
                    >
                      <span>{url}</span>
                      {copiedKey === `url-${url}` ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-slate-300">
                No private LAN, Hotspot, or Tailscale IPv4 addresses detected on this host (
                <code className="text-slate-100">{hostLinkInfo?.hostname || 'localhost'}</code>). Run
                step 2 below directly in PowerShell on your Windows PC to list your real phone links.
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
          {[
            { key: 'fw', label: '1. Allow Firewall Port', cmd: firewallCmd },
            { key: 'ips', label: '2. Show PC Link URLs', cmd: showIpsCmd },
            { key: 'ssh', label: '3. Enable OpenSSH (Optional)', cmd: enableSshCmd },
          ].map((item) => (
            <div
              key={item.key}
              className="rounded-lg border border-[#24303D] bg-[#0B0F14] p-2.5 space-y-1.5 min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-slate-200 truncate">{item.label}</span>
                <button
                  type="button"
                  onClick={() => void handleCopy(item.key, item.cmd)}
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-[#5EEAD4] hover:text-white shrink-0"
                >
                  {copiedKey === item.key ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === item.key ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div className="font-mono text-[10px] text-slate-400 overflow-x-auto whitespace-nowrap">
                {item.cmd}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
