import React, { useState } from 'react';
import {
  Check,
  Copy,
  Laptop,
  Link2,
  Loader2,
  MonitorSmartphone,
  RefreshCw,
  Server,
  Smartphone,
  Terminal,
  Unlink,
  Wifi,
  X,
} from 'lucide-react';
import {
  buildPi5ConnectionStatusSummary,
  buildPi5SshCommand,
  DEFAULT_PI5_PROBE_CANDIDATES,
  DEFAULT_WINDOWS_LINK_HOST,
  DEFAULT_WINDOWS_PROBE_CANDIDATES,
  isAllowedPi5LinkHost,
  type HostLinkTargetKind,
  type PhoneLinkMode,
  type Pi5OnlinePresence,
  type Pi5SshLinkConfig,
} from '../utils/pi5SshLinkEngine';
import {
  buildWindowsPhonePairingFirewallCommand,
  buildWindowsShowIpUrlsCommand,
} from '../utils/windowsDesktopEngine';
import {
  buildOfflineOsSetupGuide,
  type OfflineOsGuideTarget,
} from '../utils/offlineParityLogic';

export interface Pi5SshLinkModalProps {
  open: boolean;
  mode: PhoneLinkMode;
  config: Pi5SshLinkConfig;
  presence: Pi5OnlinePresence | null;
  isProbing: boolean;
  onClose: () => void;
  onUpdateConfig: (next: Partial<Pi5SshLinkConfig>) => void;
  onScanNow: () => void;
  onSimulateOnlineSsh: () => void;
  onLinkToPi5: (openKaliCli?: boolean) => void;
  onStayStandalone: () => void;
  onUnlinkPi5: () => void;
  onlineServerOrigin?: string;
  onlineModeLabel?: string;
  isDeviceOnline?: boolean;
  onSaveOnlineServerOrigin?: (rawOrigin: string) => void;
  onOpenPhoneDisplayConsole?: () => void;
}

export const Pi5SshLinkModal: React.FC<Pi5SshLinkModalProps> = ({
  open,
  mode,
  config,
  presence,
  isProbing,
  onClose,
  onUpdateConfig,
  onScanNow,
  onSimulateOnlineSsh,
  onLinkToPi5,
  onStayStandalone,
  onUnlinkPi5,
  onlineServerOrigin = '',
  onlineModeLabel,
  isDeviceOnline = true,
  onSaveOnlineServerOrigin,
  onOpenPhoneDisplayConsole,
}) => {
  const [copiedSsh, setCopiedSsh] = useState(false);
  const [copiedTunnel, setCopiedTunnel] = useState(false);
  const [copiedFw, setCopiedFw] = useState(false);
  const [copiedIpCmd, setCopiedIpCmd] = useState(false);
  const [guideTarget, setGuideTarget] = useState<OfflineOsGuideTarget>('pi-os');
  const [showOsGuide, setShowOsGuide] = useState(false);
  const [serverDraft, setServerDraft] = useState(onlineServerOrigin);
  const [serverSaved, setServerSaved] = useState(false);

  if (!open) return null;

  const targetKind: HostLinkTargetKind = config.targetKind === 'windows' ? 'windows' : 'pi5';
  const isWin = targetKind === 'windows';
  const deviceLabel = isWin ? 'Windows PC' : 'Raspberry Pi 5';
  const deviceShort = isWin ? 'Windows PC' : 'Pi 5';
  const activeHost = presence?.host || config.host;
  const activeSshUser = presence?.sshUser || config.sshUser;
  const activeSshPort = presence?.sshPort || config.sshPort;
  const activeHttpPort = presence?.httpPort || config.httpPort;
  const sshCommand = buildPi5SshCommand(activeHost, activeSshUser, activeSshPort);
  const sshTunnelCommand = sshCommand.replace(
    /^ssh\s+/,
    `ssh -N -L ${activeHttpPort}:127.0.0.1:${activeHttpPort} `
  );
  const winFirewallCmd = buildWindowsPhonePairingFirewallCommand(activeHttpPort);
  const winShowIpCmd = buildWindowsShowIpUrlsCommand(activeHttpPort);
  const probeCandidates = isWin ? DEFAULT_WINDOWS_PROBE_CANDIDATES : DEFAULT_PI5_PROBE_CANDIDATES;
  const hostValid = isAllowedPi5LinkHost(config.host);
  const isPi5Ready = Boolean(
    presence?.online && (isWin ? presence?.httpReady || presence?.sshAvailable : presence?.sshAvailable)
  );
  const statusSummary = buildPi5ConnectionStatusSummary({
    mode,
    presence,
    isProbing,
    sshPort: activeSshPort,
    targetKind,
  });
  const osGuide = buildOfflineOsSetupGuide(guideTarget);

  const handleSwitchTarget = (nextTarget: HostLinkTargetKind) => {
    if (nextTarget === targetKind) return;
    if (nextTarget === 'windows') {
      onUpdateConfig({
        targetKind: 'windows',
        host: DEFAULT_WINDOWS_LINK_HOST,
        sshUser: config.sshUser === 'platypi' ? 'Administrator' : config.sshUser,
      });
      setGuideTarget('windows-pc');
    } else {
      onUpdateConfig({
        targetKind: 'pi5',
        host: '10.42.0.1',
        sshUser: config.sshUser === 'Administrator' ? 'platypi' : config.sshUser,
      });
      setGuideTarget('pi-os');
    }
  };

  const handleCopyText = async (text: string, setter: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      window.setTimeout(() => setter(false), 1800);
    } catch {
      setter(false);
    }
  };

  const handleCopySsh = async () => {
    try {
      await navigator.clipboard.writeText(sshCommand);
      setCopiedSsh(true);
      window.setTimeout(() => setCopiedSsh(false), 1800);
    } catch {
      setCopiedSsh(false);
    }
  };

  const handleCopyTunnel = async () => {
    try {
      await navigator.clipboard.writeText(sshTunnelCommand);
      setCopiedTunnel(true);
      window.setTimeout(() => setCopiedTunnel(false), 1800);
    } catch {
      setCopiedTunnel(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pi5-ssh-link-popup-title"
      data-testid="pi5-ssh-link-popup"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-xl max-h-[92dvh] flex flex-col bg-[#0F141B] border border-[#24303D] rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 bg-[#11161D] border-b border-[#24303D] flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono">
              {isWin ? (
                <Laptop className="w-4 h-4 text-[#14B8A6] shrink-0" aria-hidden="true" />
              ) : (
                <Server className="w-4 h-4 text-[#14B8A6] shrink-0" aria-hidden="true" />
              )}
              <span className="text-[#5EEAD4] font-semibold uppercase tracking-wider truncate">
                {mode === 'linked-pi5-ssh'
                  ? `Linked to PlatyPi OS (${deviceLabel})`
                  : isPi5Ready
                    ? `${deviceLabel} Online · Ready to Link`
                    : `Android Standalone · Link ${deviceShort}`}
              </span>
            </div>
            <h2
              id="pi5-ssh-link-popup-title"
              className="text-base sm:text-lg font-display font-bold text-[#F8FAFC]"
            >
              {mode === 'linked-pi5-ssh'
                ? `${deviceShort} PlatyPi Bridge Active`
                : isPi5Ready
                  ? `Link Android PlatyPi to ${deviceLabel}?`
                  : 'Link Android to Pi 5 or Windows PC'}
            </h2>
            {/* Target Host Switcher */}
            <div
              role="group"
              aria-label="Choose PlatyPi host to link"
              className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#0B0F14] border border-[#24303D] pt-0.5"
            >
              <button
                type="button"
                data-testid="host-link-target-pi5"
                onClick={() => handleSwitchTarget('pi5')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  !isWin
                    ? 'bg-[#14B8A6] text-[#042F2E]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Server className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Raspberry Pi 5</span>
              </button>
              <button
                type="button"
                data-testid="host-link-target-windows"
                onClick={() => handleSwitchTarget('windows')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  isWin
                    ? 'bg-[#14B8A6] text-[#042F2E]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Laptop className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Windows PC (On the Go)</span>
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close host link dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1A232E] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto overscroll-contain">
          {/* Live Status Readout */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-slate-400">
                <Smartphone className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                <span>Android Phone Mode</span>
              </div>
              <div className="text-xs font-semibold text-[#F8FAFC]">
                {mode === 'linked-pi5-ssh'
                  ? `Linked to ${deviceLabel}`
                  : '100% Standalone (Phone Wi-Fi Ready)'}
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {mode === 'linked-pi5-ssh'
                  ? `Phone cockpit is bridged to your ${deviceShort} over ${isWin ? 'Wi-Fi / Hotspot / Tailscale' : 'SSH & local network'}.`
                  : `Runs independently offline or on your phone Wi-Fi—no ${deviceShort} required.`}
              </p>
              {onOpenPhoneDisplayConsole && (
                <button
                  type="button"
                  data-testid="pi5-modal-open-phone-screen-btn"
                  onClick={() => {
                    onClose();
                    onOpenPhoneDisplayConsole();
                  }}
                  className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#14B8A6]/60 bg-[#0B2A27] hover:bg-[#0E3632] text-[11px] font-semibold text-[#5EEAD4] transition-colors"
                >
                  <MonitorSmartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Use Phone as {deviceShort} Screen</span>
                </button>
              )}
            </div>

            <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-slate-400">
                <Wifi className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                <span>{deviceShort} Discovery</span>
              </div>
              <div
                data-testid="pi5-ssh-popup-status"
                className={`text-xs font-semibold ${
                  isPi5Ready
                    ? 'text-[#5EEAD4]'
                    : statusSummary.state === 'offline-apk'
                      ? 'text-amber-300'
                      : 'text-slate-200'
                }`}
              >
                {statusSummary.headline}
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {statusSummary.detail}
              </p>
            </div>
          </div>

          {/* SSH Command Box */}
          <div className="p-3.5 rounded-lg bg-[#090D12] border border-[#1E293B] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                PlatyPi OS SSH Link Command
              </span>
              <button
                type="button"
                onClick={() => void handleCopySsh()}
                className="inline-flex items-center gap-1 text-[11px] font-mono text-[#5EEAD4] hover:text-white"
              >
                {copiedSsh ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSsh ? 'Copied' : 'Copy SSH'}</span>
              </button>
            </div>
            <div
              data-testid="pi5-ssh-command-preview"
              className="font-mono text-xs text-[#F8FAFC] bg-[#0B0F14] border border-[#24303D] rounded-md px-3 py-2 flex items-center justify-between gap-2"
            >
              <span className="truncate">{sshCommand}</span>
              <span className="text-[11px] text-slate-400 shrink-0">
                TCP :{activeSshPort}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                Encrypted SSH Tunnel (→ localhost:3000)
              </span>
              <button
                type="button"
                data-testid="pi5-ssh-copy-tunnel-btn"
                onClick={() => void handleCopyTunnel()}
                className="inline-flex items-center gap-1 text-[11px] font-mono text-[#38BDF8] hover:text-white shrink-0"
              >
                {copiedTunnel ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedTunnel ? 'Copied' : 'Copy Tunnel'}</span>
              </button>
            </div>
            <div
              data-testid="pi5-ssh-tunnel-preview"
              className="font-mono text-xs text-[#38BDF8] bg-[#0B0F14] border border-[#24303D] rounded-md px-3 py-2 truncate"
              title={sshTunnelCommand}
            >
              {sshTunnelCommand}
            </div>
          </div>

          {/* Windows PC Firewall & IP Helpers when linking Windows */}
          {isWin && (
            <div
              data-testid="windows-link-helper-box"
              className="p-3.5 rounded-lg bg-[#08151A] border border-[#14B8A6]/40 space-y-2"
            >
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#5EEAD4]">
                Windows PC Setup (Run in Admin PowerShell)
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300">Allow Android Link (TCP :{activeHttpPort})</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(winFirewallCmd, setCopiedFw)}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-[#5EEAD4] hover:text-white"
                  >
                    {copiedFw ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedFw ? 'Copied' : 'Copy Rule'}</span>
                  </button>
                </div>
                <div className="font-mono text-[10px] text-slate-200 bg-[#0B0F14] border border-[#24303D] rounded px-2.5 py-1.5 overflow-x-auto whitespace-nowrap">
                  {winFirewallCmd}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300">Show Your PC Pairing URLs (LAN / Hotspot / Tailscale)</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(winShowIpCmd, setCopiedIpCmd)}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-[#38BDF8] hover:text-white"
                  >
                    {copiedIpCmd ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedIpCmd ? 'Copied' : 'Copy Cmd'}</span>
                  </button>
                </div>
                <div className="font-mono text-[10px] text-[#38BDF8] bg-[#0B0F14] border border-[#24303D] rounded px-2.5 py-1.5 overflow-x-auto whitespace-nowrap">
                  {winShowIpCmd}
                </div>
              </div>
            </div>
          )}

          {/* Target Host & SSH Settings */}
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                {deviceShort} Target Address &amp; Credentials
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {probeCandidates.map((preset) => (
                  <button
                    key={preset.host}
                    type="button"
                    data-testid={`host-preset-${preset.host}`}
                    onClick={() => onUpdateConfig({ host: preset.host })}
                    className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors ${
                      config.host === preset.host
                        ? 'border-[#14B8A6] bg-[#0B2A27] text-[#5EEAD4]'
                        : 'border-[#24303D] bg-[#0B0F14] text-slate-300 hover:border-[#334155]'
                    }`}
                  >
                    {preset.host}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5">
                <label
                  htmlFor="pi5-ssh-host-input"
                  className="block text-[11px] font-mono text-slate-400 mb-1 whitespace-nowrap"
                >
                  {isWin ? 'PC Host / IP / Tailscale' : 'Pi 5 Host / IP (.local or LAN)'}
                </label>
                <input
                  id="pi5-ssh-host-input"
                  type="text"
                  value={config.host}
                  onChange={(e) => onUpdateConfig({ host: e.target.value })}
                  placeholder={isWin ? '192.168.137.1 or 100.x.y.z' : '10.42.0.1'}
                  className={`w-full px-3 py-1.5 rounded-lg bg-[#0B0F14] border text-xs font-mono text-[#F8FAFC] focus:outline-none ${
                    hostValid
                      ? 'border-[#24303D] focus:border-[#14B8A6]'
                      : 'border-rose-500/70 focus:border-rose-400'
                  }`}
                />
              </div>
              <div className="sm:col-span-3">
                <label
                  htmlFor="pi5-ssh-user-input"
                  className="block text-[11px] font-mono text-slate-400 mb-1"
                >
                  {isWin ? 'Win User' : 'SSH User'}
                </label>
                <input
                  id="pi5-ssh-user-input"
                  type="text"
                  value={config.sshUser}
                  onChange={(e) => onUpdateConfig({ sshUser: e.target.value })}
                  placeholder={isWin ? 'Administrator' : 'platypi'}
                  className="w-full px-3 py-1.5 rounded-lg bg-[#0B0F14] border border-[#24303D] focus:border-[#14B8A6] text-xs font-mono text-[#F8FAFC] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="pi5-http-port-input"
                  className="block text-[11px] font-mono text-slate-400 mb-1"
                >
                  Web Port
                </label>
                <input
                  id="pi5-http-port-input"
                  type="number"
                  min={1}
                  max={65535}
                  value={config.httpPort}
                  onChange={(e) =>
                    onUpdateConfig({ httpPort: Number(e.target.value) || 3000 })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B0F14] border border-[#24303D] focus:border-[#14B8A6] text-xs font-mono text-[#F8FAFC] focus:outline-none tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="pi5-ssh-port-input"
                  className="block text-[11px] font-mono text-slate-400 mb-1"
                >
                  SSH Port
                </label>
                <input
                  id="pi5-ssh-port-input"
                  type="number"
                  min={1}
                  max={65535}
                  value={config.sshPort}
                  onChange={(e) =>
                    onUpdateConfig({ sshPort: Number(e.target.value) || 22 })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B0F14] border border-[#24303D] focus:border-[#14B8A6] text-xs font-mono text-[#F8FAFC] focus:outline-none tabular-nums"
                />
              </div>
            </div>

            {!hostValid && (
              <p className="text-[11px] text-rose-400 font-mono">
                Enter a private LAN IP, Hotspot (10.42.0.1 / 192.168.137.1), Tailscale VPN (100.64.x.x or *.ts.net), or .local hostname.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.autoWatchPi5}
                  onChange={(e) => onUpdateConfig({ autoWatchPi5: e.target.checked })}
                  className="rounded border-[#334155] bg-[#0B0F14] accent-[#14B8A6]"
                />
                <span>Auto pop-up when {deviceShort} comes online</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="pi5-ssh-scan-now-btn"
                  disabled={isProbing || !hostValid}
                  onClick={onScanNow}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-[11px] font-semibold text-slate-200 disabled:opacity-50"
                >
                  {isProbing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#14B8A6]" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  )}
                  <span>Scan {deviceShort}</span>
                </button>
                {!isPi5Ready && mode === 'standalone-wifi' && (
                  <button
                    type="button"
                    data-testid="pi5-ssh-simulate-btn"
                    onClick={onSimulateOnlineSsh}
                    className="px-2.5 py-1.5 rounded-lg border border-[#24303D] bg-[#0B0F14] hover:border-[#38BDF8] text-[11px] font-mono text-[#38BDF8]"
                  >
                    Simulate Online
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Online Server URL (Automatic Cell / Wi-Fi Hybrid Mode) */}
          {onSaveOnlineServerOrigin && (
            <div className="p-3.5 rounded-lg bg-[#090D12] border border-[#1E293B] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-slate-300">
                  Cell / Wi-Fi Online Server URL
                </span>
                <span
                  data-testid="hybrid-connectivity-label"
                  className={`text-[11px] font-mono ${isDeviceOnline ? 'text-[#5EEAD4]' : 'text-amber-300'}`}
                >
                  {onlineModeLabel || (isDeviceOnline ? 'Online Ready' : 'Offline Mode')}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  aria-label="Online Server URL for cell or Wi-Fi mode"
                  data-testid="online-server-url-input"
                  value={serverDraft}
                  onChange={(e) => {
                    setServerDraft(e.target.value);
                    setServerSaved(false);
                  }}
                  placeholder="https://your-platypi-server or http://10.42.0.1:3000"
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-[#0B0F14] border border-[#24303D] focus:border-[#14B8A6] text-xs font-mono text-[#F8FAFC] focus:outline-none"
                />
                <button
                  type="button"
                  data-testid="save-online-server-btn"
                  onClick={() => {
                    onSaveOnlineServerOrigin(serverDraft);
                    setServerSaved(true);
                    window.setTimeout(() => setServerSaved(false), 1800);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#14B8A6]/50 bg-[#0B2A27] hover:bg-[#0E3632] text-xs font-semibold text-[#5EEAD4] whitespace-nowrap shrink-0"
                >
                  {serverSaved ? 'Saved' : 'Save URL'}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                When your phone has cell or Wi-Fi, PlatyPi automatically switches to online APIs and live downloads. When offline, it seamlessly falls back to local offline runtime and ZIP/script downloads.
              </p>
            </div>
          )}

          {/* Expandable OS Setup Guide (Pi 5 · Android APK · Linux/Kali) */}
          <div className="rounded-lg bg-[#090D12] border border-[#1E293B] overflow-hidden">
            <button
              type="button"
              data-testid="pi5-os-setup-guide-toggle"
              aria-expanded={showOsGuide}
              onClick={() => setShowOsGuide((v) => !v)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-200 hover:bg-[#11161D] transition-colors"
            >
              <span>OS Setup Guide (Pi 5 · Windows PC · Android APK · Linux/Kali)</span>
              <span className="font-mono text-[11px] text-[#5EEAD4]">
                {showOsGuide ? 'Hide' : 'Show Steps'}
              </span>
            </button>
            {showOsGuide && (
              <div className="px-3.5 pb-3.5 pt-1 border-t border-[#1E293B] space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'pi-os', label: 'Pi 5 (PlatyPi OS)' },
                      { id: 'windows-pc', label: 'Windows PC (On the Go)' },
                      { id: 'android-apk', label: 'Android APK' },
                      { id: 'linux-kali', label: 'Linux / Kali / Termux' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setGuideTarget(item.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                        guideTarget === item.id
                          ? 'border-[#14B8A6] bg-[#0B2A27] text-[#5EEAD4]'
                          : 'border-[#24303D] bg-[#0B0F14] text-slate-300 hover:border-[#334155]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{osGuide.summary}</p>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-300 leading-relaxed">
                  {osGuide.steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3 bg-[#11161D] border-t border-[#24303D] flex flex-wrap items-center justify-between gap-2 shrink-0">
          {mode === 'linked-pi5-ssh' ? (
            <>
              <button
                type="button"
                data-testid="pi5-ssh-popup-unlink-btn"
                onClick={onUnlinkPi5}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#334155] bg-[#0B0F14] hover:border-amber-400/60 text-xs font-semibold text-slate-200 whitespace-nowrap"
              >
                <Unlink className="w-3.5 h-3.5 text-amber-400" />
                <span>Unlink (Return to Phone Standalone)</span>
              </button>
              <button
                type="button"
                onClick={() => onLinkToPi5(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] text-xs font-bold whitespace-nowrap"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Open SSH in Kali CLI</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                data-testid="pi5-ssh-popup-standalone-btn"
                onClick={onStayStandalone}
                className="px-3 py-2 rounded-lg border border-[#334155] bg-[#0B0F14] hover:border-[#475569] text-xs font-semibold text-slate-200 whitespace-nowrap"
              >
                Stay Standalone
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="pi5-ssh-popup-link-cli-btn"
                  disabled={!hostValid}
                  onClick={() => onLinkToPi5(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#14B8A6]/50 bg-[#0B2A27] hover:bg-[#0E3632] text-[#5EEAD4] text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Link + SSH</span>
                </button>
                <button
                  type="button"
                  data-testid="pi5-ssh-popup-link-btn"
                  disabled={!hostValid}
                  onClick={() => onLinkToPi5(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] text-xs font-bold disabled:opacity-50 whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Link to {deviceShort}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
