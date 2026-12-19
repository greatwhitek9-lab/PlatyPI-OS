import React, { useState } from 'react';
import {
  Check,
  Copy,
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
  isAllowedPi5LinkHost,
  type PhoneLinkMode,
  type Pi5OnlinePresence,
  type Pi5SshLinkConfig,
} from '../utils/pi5SshLinkEngine';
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
  const [guideTarget, setGuideTarget] = useState<OfflineOsGuideTarget>('pi-os');
  const [showOsGuide, setShowOsGuide] = useState(false);
  const [serverDraft, setServerDraft] = useState(onlineServerOrigin);
  const [serverSaved, setServerSaved] = useState(false);

  if (!open) return null;

  const activeHost = presence?.host || config.host;
  const activeSshUser = presence?.sshUser || config.sshUser;
  const activeSshPort = presence?.sshPort || config.sshPort;
  const sshCommand = buildPi5SshCommand(activeHost, activeSshUser, activeSshPort);
  const sshTunnelCommand = sshCommand.replace(
    /^ssh\s+/,
    'ssh -N -L 3000:127.0.0.1:3000 '
  );
  const hostValid = isAllowedPi5LinkHost(config.host);
  const isPi5Ready = Boolean(presence?.online && presence?.sshAvailable);
  const statusSummary = buildPi5ConnectionStatusSummary({
    mode,
    presence,
    isProbing,
    sshPort: activeSshPort,
  });
  const osGuide = buildOfflineOsSetupGuide(guideTarget);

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
      <div className="w-full max-w-xl bg-[#0F141B] border border-[#24303D] rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 bg-[#11161D] border-b border-[#24303D] flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono">
              <Server className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
              <span className="text-[#5EEAD4] font-semibold uppercase tracking-wider">
                {mode === 'linked-pi5-ssh'
                  ? 'Linked to PlatyPi OS (Raspberry Pi 5)'
                  : isPi5Ready
                    ? 'Raspberry Pi 5 Online · SSH Link Available'
                    : 'Android Standalone (Phone Wi-Fi) · Pi 5 SSH Link'}
              </span>
            </div>
            <h2
              id="pi5-ssh-link-popup-title"
              className="text-base sm:text-lg font-display font-bold text-[#F8FAFC]"
            >
              {mode === 'linked-pi5-ssh'
                ? 'PlatyPi OS SSH Bridge Active'
                : isPi5Ready
                  ? 'Link Android PlatyPi to Raspberry Pi 5 OS?'
                  : 'Standalone Phone Mode & Optional Pi 5 SSH Link'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pi 5 SSH link dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1A232E] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Live Status Readout */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-slate-400">
                <Smartphone className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                <span>Android Phone Mode</span>
              </div>
              <div className="text-xs font-semibold text-[#F8FAFC]">
                {mode === 'linked-pi5-ssh'
                  ? 'Linked to Pi 5 PlatyPi OS'
                  : '100% Standalone (Phone Wi-Fi Ready)'}
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {mode === 'linked-pi5-ssh'
                  ? 'Phone cockpit is bridged to your Pi 5 over SSH & local network.'
                  : 'Runs independently offline or on your phone Wi-Fi—no Pi 5 required.'}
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
                  <span>Use Phone as Pi 5 Screen</span>
                </button>
              )}
            </div>

            <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-slate-400">
                <Wifi className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                <span>Pi 5 SSH Discovery</span>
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

          {/* Target Pi 5 Host & SSH Settings */}
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                Pi 5 Target Address &amp; SSH Credentials
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {DEFAULT_PI5_PROBE_CANDIDATES.map((preset) => (
                  <button
                    key={preset.host}
                    type="button"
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
              <div className="sm:col-span-6">
                <label
                  htmlFor="pi5-ssh-host-input"
                  className="block text-[11px] font-mono text-slate-400 mb-1 whitespace-nowrap"
                >
                  Pi 5 Host / IP (.local or LAN)
                </label>
                <input
                  id="pi5-ssh-host-input"
                  type="text"
                  value={config.host}
                  onChange={(e) => onUpdateConfig({ host: e.target.value })}
                  placeholder="10.42.0.1"
                  className={`w-full px-3 py-1.5 rounded-lg bg-[#0B0F14] border text-xs font-mono text-[#F8FAFC] focus:outline-none ${
                    hostValid
                      ? 'border-[#24303D] focus:border-[#14B8A6]'
                      : 'border-rose-500/70 focus:border-rose-400'
                  }`}
                />
              </div>
              <div className="sm:col-span-4">
                <label
                  htmlFor="pi5-ssh-user-input"
                  className="block text-[11px] font-mono text-slate-400 mb-1"
                >
                  SSH User
                </label>
                <input
                  id="pi5-ssh-user-input"
                  type="text"
                  value={config.sshUser}
                  onChange={(e) => onUpdateConfig({ sshUser: e.target.value })}
                  placeholder="platypi"
                  className="w-full px-3 py-1.5 rounded-lg bg-[#0B0F14] border border-[#24303D] focus:border-[#14B8A6] text-xs font-mono text-[#F8FAFC] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="pi5-ssh-port-input"
                  className="block text-[11px] font-mono text-slate-400 mb-1"
                >
                  Port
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
                Enter a local Pi 5 address (10.42.0.1, 10.55.0.1, 192.168.x.x, or platypi.local).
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
                <span>Auto pop-up when Pi 5 comes online with SSH available</span>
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
                  <span>Scan Pi 5</span>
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
              <span>OS Setup Guide (Pi 5 · Android APK · Linux/Kali)</span>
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
        <div className="px-5 py-3.5 bg-[#11161D] border-t border-[#24303D] flex flex-wrap items-center justify-between gap-2.5">
          {mode === 'linked-pi5-ssh' ? (
            <>
              <button
                type="button"
                data-testid="pi5-ssh-popup-unlink-btn"
                onClick={onUnlinkPi5}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#334155] bg-[#0B0F14] hover:border-amber-400/60 text-xs font-semibold text-slate-200"
              >
                <Unlink className="w-3.5 h-3.5 text-amber-400" />
                <span>Unlink (Return to Phone Standalone)</span>
              </button>
              <button
                type="button"
                onClick={() => onLinkToPi5(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] text-xs font-bold"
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
                className="px-3.5 py-2 rounded-lg border border-[#334155] bg-[#0B0F14] hover:border-[#475569] text-xs font-semibold text-slate-200"
              >
                Stay Standalone (Phone Wi-Fi)
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="pi5-ssh-popup-link-cli-btn"
                  disabled={!hostValid}
                  onClick={() => onLinkToPi5(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#14B8A6]/50 bg-[#0B2A27] hover:bg-[#0E3632] text-[#5EEAD4] text-xs font-semibold disabled:opacity-50"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Link + Open SSH</span>
                </button>
                <button
                  type="button"
                  data-testid="pi5-ssh-popup-link-btn"
                  disabled={!hostValid}
                  onClick={() => onLinkToPi5(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] text-xs font-bold disabled:opacity-50"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Link to PlatyPi OS</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
