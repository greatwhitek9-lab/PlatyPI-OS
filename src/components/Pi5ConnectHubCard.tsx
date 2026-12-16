import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Laptop,
  Loader2,
  ShieldCheck,
  Smartphone,
  Terminal,
} from 'lucide-react';
import type { Pi5OsBuildConfig } from '../utils/pi5ImageBuilderLogic';
import {
  buildStandalonePi5ReadinessChecklist,
  generateClientSshConfig,
  generateMultiDeviceConnectProfiles,
  isValidSshPublicKey,
  normalizePi5SshRemoteConfig,
  type ClientPlatformId,
  type Pi5SshRemoteConfig,
} from '../utils/pi5StandaloneOsAssets';

export interface Pi5ConnectHubCardProps {
  config: Pi5OsBuildConfig;
  sshConfig: Pi5SshRemoteConfig;
  onUpdateSshConfig: (patch: Partial<Pi5SshRemoteConfig>) => void;
  isDownloadingSshPack: boolean;
  sshPackStatus: string | null;
  onDownloadClientSshPack: () => void;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

export const Pi5ConnectHubCard: React.FC<Pi5ConnectHubCardProps> = ({
  config,
  sshConfig,
  onUpdateSshConfig,
  isDownloadingSshPack,
  sshPackStatus,
  onDownloadClientSshPack,
  copiedId,
  onCopy,
}) => {
  const [activePlatform, setActivePlatform] = useState<ClientPlatformId>('windows');
  const [pubkeyDraft, setPubkeyDraft] = useState<string>(sshConfig.sshPublicKey);

  const normalizedSsh = useMemo(() => normalizePi5SshRemoteConfig(sshConfig), [sshConfig]);
  const pubkeyValid = useMemo(() => isValidSshPublicKey(pubkeyDraft), [pubkeyDraft]);
  const hasValidPubkey = normalizedSsh.sshPublicKey.length > 0;

  const profiles = useMemo(
    () => generateMultiDeviceConnectProfiles(config, normalizedSsh),
    [config, normalizedSsh]
  );
  const currentProfile = useMemo(
    () => profiles.find((p) => p.id === activePlatform) ?? profiles[0],
    [profiles, activePlatform]
  );
  const clientSshConfigText = useMemo(
    () => generateClientSshConfig(config, normalizedSsh),
    [config, normalizedSsh]
  );
  const readinessItems = useMemo(
    () => buildStandalonePi5ReadinessChecklist(config, normalizedSsh),
    [config, normalizedSsh]
  );
  const readyCount = readinessItems.filter((item) => item.ready).length;

  const handlePubkeyChange = (raw: string) => {
    setPubkeyDraft(raw);
    if (!raw.trim()) {
      onUpdateSshConfig({ sshPublicKey: '', allowPasswordAuth: true });
    } else if (isValidSshPublicKey(raw)) {
      onUpdateSshConfig({ sshPublicKey: raw.trim() });
    }
  };

  return (
    <div
      data-testid="pi5-connect-hub-card"
      className="bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 md:p-5 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
            <h4 className="text-sm font-bold text-[#F8FAFC]">
              Standalone Pi 5 SSH Server, Laptop Tunnel &amp; Multi-Device Connect Pack
            </h4>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
            Every flashed Pi 5 image boots with hardened OpenSSH, Avahi{' '}
            <code className="font-mono text-[#5EEAD4]">.local</code> discovery, UFW firewall,
            automatic Port 80 redirect, rootfs auto-resize, and the{' '}
            <code className="font-mono text-slate-200">platypi-ctl</code> SSH operator CLI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="pi5-copy-ssh-config-btn"
            onClick={() => onCopy('pi5-client-ssh-config', clientSshConfigText)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap"
          >
            {copiedId === 'pi5-client-ssh-config' ? (
              <Check className="w-3.5 h-3.5 text-[#5EEAD4]" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#5EEAD4]" />
            )}
            <span>
              {copiedId === 'pi5-client-ssh-config' ? 'Copied ~/.ssh/config' : 'Copy ~/.ssh/config'}
            </span>
          </button>
          <button
            type="button"
            data-testid="pi5-download-ssh-pack-btn"
            disabled={isDownloadingSshPack}
            onClick={onDownloadClientSshPack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14B8A6] text-[#042F2E] text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap"
          >
            {isDownloadingSshPack ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{isDownloadingSshPack ? 'Packaging...' : 'Download Laptop SSH Pack (.zip)'}</span>
          </button>
        </div>
      </div>

      {sshPackStatus && (
        <div
          data-testid="pi5-ssh-pack-status"
          className="p-2.5 rounded-lg bg-[#090D12] border border-[#1E293B] text-xs font-mono text-[#5EEAD4]"
        >
          {sshPackStatus}
        </div>
      )}

      {/* A. SSH Hardening & Pre-Baked Key Settings */}
      <div className="bg-[#090D12] border border-[#1E293B] rounded-lg p-3.5 md:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
            <KeyRound className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
            <span>Pi 5 OpenSSH &amp; Host Security Settings (Baked into Image)</span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Root SSH disabled · TCP tunnel forwarding enabled
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-3">
            <label
              htmlFor="pi5-connect-ssh-user"
              className="block text-[11px] font-mono text-slate-400 mb-1"
            >
              SSH Username
            </label>
            <input
              id="pi5-connect-ssh-user"
              data-testid="pi5-ssh-user-setting"
              type="text"
              value={sshConfig.sshUser}
              onChange={(e) => onUpdateSshConfig({ sshUser: e.target.value })}
              placeholder="platypi"
              className="w-full px-3 py-1.5 rounded-lg bg-[#0B0F14] border border-[#24303D] focus:border-[#14B8A6] text-xs font-mono text-[#F8FAFC] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="pi5-connect-ssh-port"
              className="block text-[11px] font-mono text-slate-400 mb-1"
            >
              SSH Port
            </label>
            <input
              id="pi5-connect-ssh-port"
              data-testid="pi5-ssh-port-setting"
              type="number"
              min={1}
              max={65535}
              value={sshConfig.sshPort}
              onChange={(e) => onUpdateSshConfig({ sshPort: Number(e.target.value) || 22 })}
              className="w-full px-3 py-1.5 rounded-lg bg-[#0B0F14] border border-[#24303D] focus:border-[#14B8A6] text-xs font-mono text-[#F8FAFC] tabular-nums focus:outline-none"
            />
          </div>

          <div className="md:col-span-7">
            <label
              htmlFor="pi5-connect-ssh-pubkey"
              className="block text-[11px] font-mono text-slate-400 mb-1"
            >
              Pre-Authorized SSH Public Key (optional · ssh-ed25519 / ssh-rsa)
            </label>
            <input
              id="pi5-connect-ssh-pubkey"
              data-testid="pi5-ssh-pubkey-input"
              type="text"
              value={pubkeyDraft}
              onChange={(e) => handlePubkeyChange(e.target.value)}
              placeholder="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA... operator@laptop"
              className={`w-full px-3 py-1.5 rounded-lg bg-[#0B0F14] border text-xs font-mono text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none ${
                pubkeyValid
                  ? 'border-[#24303D] focus:border-[#14B8A6]'
                  : 'border-rose-500/70 focus:border-rose-400'
              }`}
            />
          </div>
        </div>

        {!pubkeyValid && (
          <div
            role="alert"
            data-testid="pi5-ssh-pubkey-error"
            className="text-[11px] font-mono text-rose-400 flex items-center gap-1.5"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              Invalid OpenSSH public key format. Paste a single-line ssh-ed25519, ssh-rsa, or ecdsa
              public key (no options or newlines).
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-300">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              data-testid="pi5-ssh-password-auth-toggle"
              checked={normalizedSsh.allowPasswordAuth}
              disabled={!hasValidPubkey}
              onChange={(e) => onUpdateSshConfig({ allowPasswordAuth: e.target.checked })}
              className="rounded border-[#334155] bg-[#0B0F14] accent-[#14B8A6] disabled:opacity-60"
            />
            <span>
              Allow Password SSH{!hasValidPubkey ? ' (add public key to disable)' : ''}
            </span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              data-testid="pi5-firewall-toggle"
              checked={normalizedSsh.enableFirewall}
              onChange={(e) => onUpdateSshConfig({ enableFirewall: e.target.checked })}
              className="rounded border-[#334155] bg-[#0B0F14] accent-[#14B8A6]"
            />
            <span>UFW Firewall (22/80/3000/5353)</span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              data-testid="pi5-port80-toggle"
              checked={normalizedSsh.enablePort80Redirect}
              onChange={(e) => onUpdateSshConfig({ enablePort80Redirect: e.target.checked })}
              className="rounded border-[#334155] bg-[#0B0F14] accent-[#14B8A6]"
            />
            <span>Port 80 → :3000 Redirect</span>
          </label>
        </div>
      </div>

      {/* B. Multi-Device Client Tabs (Android / Windows / macOS / Linux) */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#F8FAFC]">
            Connect &amp; Run From Any Device
          </span>
          <div
            role="tablist"
            aria-label="Client device SSH connection instructions"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#090D12] border border-[#1E293B]"
          >
            {profiles.map((profile) => {
              const active = profile.id === currentProfile.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`pi5-client-tab-${profile.id}`}
                  onClick={() => setActivePlatform(profile.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#14B8A6] text-[#042F2E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {profile.id === 'android' ? (
                    <Smartphone className="w-3.5 h-3.5" />
                  ) : (
                    <Laptop className="w-3.5 h-3.5" />
                  )}
                  <span>{profile.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          data-testid="pi5-client-profile-panel"
          className="bg-[#090D12] border border-[#1E293B] rounded-lg p-3.5 md:p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-[#F8FAFC]">{currentProfile.headline}</span>
            <span className="text-[11px] font-mono text-[#5EEAD4] truncate">
              {currentProfile.browserUrls.join(' · ')}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
            {/* Direct SSH */}
            <div className="bg-[#0B0F14] border border-[#1E293B] rounded-lg p-2.5 space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-slate-400">Direct SSH Shell</span>
                <button
                  type="button"
                  data-testid="pi5-copy-direct-ssh-btn"
                  onClick={() => onCopy('pi5-direct-ssh', currentProfile.directSshCommand)}
                  className="inline-flex items-center gap-1 text-[#5EEAD4] hover:text-white shrink-0"
                >
                  {copiedId === 'pi5-direct-ssh' ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedId === 'pi5-direct-ssh' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div
                data-testid="pi5-direct-ssh-cmd"
                className="font-mono text-xs text-[#F8FAFC] truncate"
                title={currentProfile.directSshCommand}
              >
                {currentProfile.directSshCommand}
              </div>
            </div>

            {/* USB-C SSH */}
            <div className="bg-[#0B0F14] border border-[#1E293B] rounded-lg p-2.5 space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-slate-400">USB-C Gadget SSH</span>
                <button
                  type="button"
                  data-testid="pi5-copy-usbc-ssh-btn"
                  onClick={() => onCopy('pi5-usbc-ssh', currentProfile.usbcSshCommand)}
                  className="inline-flex items-center gap-1 text-[#38BDF8] hover:text-white shrink-0"
                >
                  {copiedId === 'pi5-usbc-ssh' ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedId === 'pi5-usbc-ssh' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div
                data-testid="pi5-usbc-ssh-cmd"
                className="font-mono text-xs text-[#F8FAFC] truncate"
                title={currentProfile.usbcSshCommand}
              >
                {currentProfile.usbcSshCommand}
              </div>
            </div>

            {/* Encrypted SSH Tunnel */}
            <div className="bg-[#0B0F14] border border-[#1E293B] rounded-lg p-2.5 space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-slate-400">Encrypted SSH Tunnel (:3000)</span>
                <button
                  type="button"
                  data-testid="pi5-copy-tunnel-ssh-btn"
                  onClick={() => onCopy('pi5-tunnel-ssh', currentProfile.sshTunnelCommand)}
                  className="inline-flex items-center gap-1 text-[#5EEAD4] hover:text-white shrink-0"
                >
                  {copiedId === 'pi5-tunnel-ssh' ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedId === 'pi5-tunnel-ssh' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div
                data-testid="pi5-tunnel-ssh-cmd"
                className="font-mono text-xs text-[#F8FAFC] truncate"
                title={currentProfile.sshTunnelCommand}
              >
                {currentProfile.sshTunnelCommand}
              </div>
            </div>
          </div>

          <ol className="list-decimal list-inside space-y-1 text-xs text-slate-300 leading-relaxed pt-1">
            {currentProfile.steps.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>
        </div>
      </div>

      {/* C. Standalone Pi 5 OS Readiness Checklist */}
      <div className="pt-3 border-t border-[#1E293B] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
            <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>Standalone Raspberry Pi 5 OS Readiness Checklist</span>
          </div>
          <span
            data-testid="pi5-readiness-summary"
            className="text-xs font-mono text-emerald-400 tabular-nums"
          >
            {readyCount}/{readinessItems.length} subsystems baked into image
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {readinessItems.map((item) => (
            <div
              key={item.id}
              data-testid={`pi5-readiness-${item.id}`}
              className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#090D12] border border-[#1E293B]"
            >
              {item.ready ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F8FAFC]">{item.label}</div>
                <div className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                  {item.detail}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
