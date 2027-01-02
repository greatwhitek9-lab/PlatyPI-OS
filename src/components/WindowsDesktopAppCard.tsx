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
  ShieldAlert,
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
import { renderQrSvg } from '../utils/qrMatrix';

export interface WindowsDesktopAppCardProps {
  defaultOnlineServerOrigin?: string;
  isDeviceOnline?: boolean;
}

interface HostLinkPairingEntry {
  interfaceName?: string;
  address?: string;
  kind?: string;
  label?: string;
  url: string;
  pairUrl?: string;
}

interface HostLinkInfoResponse {
  ok: boolean;
  platform: string;
  detectedOs?: string;
  defaultTargetKind?: string;
  hostname: string;
  port: number;
  hostHeader: string;
  displayMode?: string;
  hostDisplayActive?: boolean;
  companionCount?: number;
  pairingUrls: Array<HostLinkPairingEntry | string>;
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
  const [selectedPairIdx, setSelectedPairIdx] = useState<number>(0);
  const [detectError, setDetectError] = useState<string | null>(null);
  const [downloadingTarget, setDownloadingTarget] = useState<'safe-zip' | 'electron-zip' | 'exe' | 'zip' | null>(null);
  const [downloadPercent, setDownloadPercent] = useState<number>(0);
  const [downloadStatus, setDownloadStatus] = useState<{
    kind: 'info' | 'success' | 'error';
    message: string;
    downloadUrl?: string;
    downloadFilename?: string;
  } | null>(null);

  const updateConfig = (patch: Partial<WindowsAppConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveStoredWindowsAppConfig(next);
      return next;
    });
  };

  const safeKitDownloadUrl = useMemo(
    () => buildWindowsKitDownloadPath(config, { includeExe: false }),
    [config]
  );
  const kitDownloadUrl = useMemo(() => buildWindowsKitDownloadPath(config), [config]);
  const effectiveOneLinerOrigin = useMemo(() => {
    if (config.onlineServerOrigin) return config.onlineServerOrigin;
    if (defaultOnlineServerOrigin) return defaultOnlineServerOrigin;
    if (typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)) {
      return window.location.origin;
    }
    return '';
  }, [config.onlineServerOrigin, defaultOnlineServerOrigin]);
  const oneLiner = useMemo(
    () => buildWindowsPowerShellOneLiner(effectiveOneLinerOrigin),
    [effectiveOneLinerOrigin]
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
      setSelectedPairIdx(0);
    } catch {
      setDetectError('Could not read local host interfaces. Run the PowerShell command below on Windows.');
    } finally {
      setDetectingUrls(false);
    }
  };

  const normalizedPairingEntries = useMemo(() => {
    if (!hostLinkInfo?.pairingUrls) return [] as Array<{ label: string; url: string; pairUrl: string }>;
    return hostLinkInfo.pairingUrls
      .map((entry) => {
        if (typeof entry === 'string') {
          return { label: 'Host URL', url: entry, pairUrl: entry };
        }
        const url = String(entry?.url || '').trim();
        const pairUrl = String(entry?.pairUrl || url).trim();
        const iface = entry?.interfaceName ? ` (${entry.interfaceName})` : '';
        return {
          label: `${entry?.label || 'LAN Host'}${iface}`,
          url,
          pairUrl,
        };
      })
      .filter((e) => Boolean(e.url));
  }, [hostLinkInfo]);

  const activePairEntry = normalizedPairingEntries[selectedPairIdx] || normalizedPairingEntries[0] || null;
  const activePairQrDataUrl = useMemo(() => {
    if (!activePairEntry) return '';
    try {
      const svg = renderQrSvg(activePairEntry.pairUrl || activePairEntry.url);
      return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    } catch {
      return '';
    }
  }, [activePairEntry]);

  const handleVerifiedDownload = async (target: 'safe-zip' | 'electron-zip' | 'exe' | 'zip') => {
    if (downloadingTarget !== null) return;
    const electronQuery = new URLSearchParams({
      preferredPort: String(config.preferredPort),
      port: String(config.preferredPort),
      bindLan: config.bindLan ? '1' : '0',
      fullscreen: config.launchFullscreen ? '1' : '0',
    });
    if (config.onlineServerOrigin) {
      electronQuery.set('onlineUrl', config.onlineServerOrigin);
    }
    const endpoint =
      target === 'safe-zip'
        ? safeKitDownloadUrl
        : target === 'electron-zip'
          ? `/api/electron-installer-kit?${electronQuery.toString()}`
          : target === 'exe'
            ? '/api/installer/windows'
            : kitDownloadUrl;
    const filename =
      target === 'safe-zip'
        ? 'PlatyPi-Windows-Safe-Kit.zip'
        : target === 'electron-zip'
          ? 'PlatyPi-Electron-Installer-Kit.zip'
          : target === 'exe'
            ? 'PlatyPi.exe'
            : 'PlatyPi-Windows-Native-Kit.zip';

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
          ? `Verified ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Tap Save to write it to your device.`
          : `Verified ${result.filename}${sizeLabel ? ` (${sizeLabel})` : ''}.`,
        downloadUrl: result.objectUrl,
        downloadFilename: result.filename,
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
            Extract the Defender-safe <code className="text-slate-200">.zip</code> kit and double-click{' '}
            <code className="text-slate-200">Start-PlatyPi.bat</code> to launch a chromeless Edge/Chrome
            desktop window with online + offline hybrid mode, shortcuts, and an optional Electron installer kit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="windows-download-safe-zip-btn"
            disabled={downloadingTarget !== null}
            onClick={() => void handleVerifiedDownload('safe-zip')}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] text-sm font-bold whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shadow-lg shadow-[#14B8A6]/15"
          >
            {downloadingTarget === 'safe-zip' ? (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {downloadingTarget === 'safe-zip'
                ? `Downloading (${downloadPercent}%)`
                : 'Download Safe Kit (.zip · Recommended)'}
            </span>
          </button>
          <button
            type="button"
            data-testid="windows-download-electron-kit-btn"
            disabled={downloadingTarget !== null}
            onClick={() => void handleVerifiedDownload('electron-zip')}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-[#2C3C50] bg-[#111722] hover:border-[#14B8A6]/60 text-slate-100 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {downloadingTarget === 'electron-zip' ? (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Package className="w-4 h-4 shrink-0 text-[#5EEAD4]" aria-hidden="true" />
            )}
            <span>
              {downloadingTarget === 'electron-zip'
                ? `Downloading (${downloadPercent}%)`
                : 'Electron Installer Kit (.zip)'}
            </span>
          </button>
        </div>
      </div>

      {/* Simple 3-Step Windows Install Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-xl border border-[#14B8A6]/35 bg-[#081A18] p-3.5 space-y-1">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#5EEAD4]">
            Step 1 · Download
          </span>
          <h3 className="text-xs font-bold text-[#F8FAFC]">Get PlatyPi-Windows-Safe-Kit.zip</h3>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            Zero unsigned <code className="font-mono">.exe</code> inside — only plain scripts you can inspect and the pre-built web app.
          </p>
        </div>
        <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-3.5 space-y-1">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#5EEAD4]">
            Step 2 · Unzip
          </span>
          <h3 className="text-xs font-bold text-[#F8FAFC]">Right-Click → Extract All…</h3>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Extract to any folder (such as <code className="font-mono text-slate-200">Desktop\PlatyPi</code>). No Admin rights required.
          </p>
        </div>
        <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-3.5 space-y-1">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#5EEAD4]">
            Step 3 · Launch
          </span>
          <h3 className="text-xs font-bold text-[#F8FAFC]">Double-Click Start-PlatyPi.bat</h3>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Auto-detects (or fetches) Node.js 22 LTS, starts PlatyPi locally, and opens a clean Edge/Chrome app window.
          </p>
        </div>
      </div>

      {/* Collapsed Legacy Unsigned .exe Options + Defender Notice */}
      <details
        data-testid="windows-defender-notice"
        className="rounded-xl border border-amber-500/30 bg-amber-950/15 px-4 py-3 text-xs text-amber-100 group"
      >
        <summary className="cursor-pointer list-none flex items-center justify-between gap-3 font-semibold text-amber-200">
          <span className="inline-flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>Why is PlatyPi.exe blocked by Windows Defender? (Optional Legacy Downloads)</span>
          </span>
          <span className="text-[11px] font-mono text-amber-300/80 shrink-0">Show / Hide</span>
        </summary>
        <div className="mt-3 pt-3 border-t border-amber-500/20 space-y-3 leading-relaxed">
          <p className="text-amber-100/85">
            <code className="font-mono">PlatyPi.exe</code> is an unsigned self-extracting launcher that unpacks PowerShell to{' '}
            <code className="font-mono">%TEMP%</code> with an appended ZIP payload, so Microsoft Defender SmartScreen and Edge/Chrome commonly block it as a heuristic false positive.{' '}
            <strong>Do not disable antivirus</strong> — use the <strong className="text-white">Safe Kit (.zip)</strong> above instead.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="windows-download-zip-btn"
              disabled={downloadingTarget !== null}
              onClick={() => void handleVerifiedDownload('zip')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#2C3C50] bg-[#111722] hover:border-[#14B8A6]/50 text-slate-200 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {downloadingTarget === 'zip' ? (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {downloadingTarget === 'zip'
                  ? `Downloading (${downloadPercent}%)`
                  : 'Full Kit (incl. .exe)'}
              </span>
            </button>
            <button
              type="button"
              data-testid="windows-download-exe-btn"
              disabled={downloadingTarget !== null}
              onClick={() => void handleVerifiedDownload('exe')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-amber-500/35 bg-amber-950/20 hover:bg-amber-950/35 text-amber-200 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {downloadingTarget === 'exe' ? (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {downloadingTarget === 'exe'
                  ? `Downloading (${downloadPercent}%)`
                  : 'Legacy PlatyPi.exe'}
              </span>
            </button>
          </div>
        </div>
      </details>

      {downloadStatus && (
        <div
          data-testid="windows-download-status"
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3 ${
            downloadStatus.kind === 'error'
              ? 'border-red-500/40 bg-red-950/30 text-red-200'
              : downloadStatus.kind === 'success'
              ? 'border-[#14B8A6]/50 bg-[#0B2A27] text-[#5EEAD4]'
              : 'border-[#24303D] bg-[#0B0F14] text-slate-200'
          }`}
        >
          <span>{downloadStatus.message}</span>
          <div className="flex items-center gap-2 shrink-0">
            {downloadStatus.kind === 'success' &&
              downloadStatus.downloadUrl &&
              downloadStatus.downloadFilename && (
                <a
                  href={downloadStatus.downloadUrl}
                  download={downloadStatus.downloadFilename}
                  data-testid="windows-card-inline-save-link"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] font-bold text-xs whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Save {downloadStatus.downloadFilename}</span>
                </a>
              )}
            {downloadingTarget !== null && (
              <span className="font-mono text-[11px] shrink-0">{downloadPercent}%</span>
            )}
          </div>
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

      {/* One-line PowerShell Safe Installer */}
      <div className="rounded-xl border border-[#24303D] bg-[#0B0F14] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-slate-400">
            <Terminal className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
            <span>Fastest Option: One-Command Safe Installer (No Manual Unzip)</span>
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
            Downloads &amp; unpacks the <strong>.exe-free Safe Kit</strong>, installs shortcuts to Desktop &amp; Start Menu, and checks real OpenSSH, Npcap, Wireshark/tshark &amp; COM ports on launch.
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
          <div className="rounded-lg border border-[#24303D] bg-[#0B0F14] px-3 py-2.5 text-[11px] space-y-2.5">
            {detectError ? (
              <p className="text-amber-300">{detectError}</p>
            ) : normalizedPairingEntries.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-[1fr_144px] gap-3 items-start">
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[#5EEAD4]">
                      Detected Host Links ({hostLinkInfo?.hostname} · {hostLinkInfo?.platform})
                    </span>
                    <span className="px-2 py-0.5 rounded border border-[#14B8A6]/40 bg-[#0B2A27] text-[10px] font-mono text-[#5EEAD4]">
                      Dual-Display Active · Local Screen Stays Live
                    </span>
                    {typeof hostLinkInfo?.companionCount === 'number' && hostLinkInfo.companionCount > 0 && (
                      <span className="px-2 py-0.5 rounded border border-[#38BDF8]/40 bg-[#091826] text-[10px] font-mono text-[#38BDF8]">
                        {hostLinkInfo.companionCount} Companion{hostLinkInfo.companionCount === 1 ? '' : 's'} Linked
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {normalizedPairingEntries.map((entry, idx) => (
                      <div key={entry.url} className="inline-flex items-center gap-1 rounded border border-[#14B8A6]/40 bg-[#0B2A27] px-2 py-1">
                        <button
                          type="button"
                          onClick={() => setSelectedPairIdx(idx)}
                          className={`font-mono text-[11px] text-left ${
                            idx === selectedPairIdx ? 'text-white font-semibold' : 'text-[#5EEAD4] hover:text-white'
                          }`}
                          title={entry.label}
                        >
                          <span className="text-[10px] text-slate-300 mr-1.5">{entry.label}:</span>
                          <span>{entry.url}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Copy ${entry.url}`}
                          onClick={() => void handleCopy(`url-${entry.url}`, entry.pairUrl)}
                          className="p-1 text-[#5EEAD4] hover:text-white shrink-0"
                        >
                          {copiedKey === `url-${entry.url}` ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
                {activePairQrDataUrl && (
                  <div className="rounded-lg border border-[#24303D] bg-white p-2 flex flex-col items-center gap-1 shrink-0 w-36">
                    <img
                      src={activePairQrDataUrl}
                      alt="QR code to auto-pair PlatyPi Android companion"
                      className="w-28 h-28 block"
                    />
                    <span className="text-[10px] font-mono text-slate-800 font-semibold text-center leading-tight">
                      Scan for Dual Display
                    </span>
                  </div>
                )}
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
