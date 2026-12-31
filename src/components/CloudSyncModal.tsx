import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Copy,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  RefreshCw,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import { DEFAULT_ANDROID_SHARED_URL } from '../utils/androidPackagingLogic';
import {
  buildHybridApiUrl,
  normalizeOnlineServerOrigin,
} from '../utils/hybridConnectivityEngine';
import {
  computeSnapshotDigest,
  maskCloudSyncCode,
  normalizeCloudSyncCode,
  sanitizeSyncDeviceLabel,
  summarizeCloudSnapshot,
  validateCloudSyncCode,
  type CloudOnlineStatusSnapshot,
  type CloudSnapshotSummary,
  type CloudSyncProfile,
} from '../utils/cloudSyncEngine';
import { parseWorkspaceBackup, type WorkspaceBackupState } from '../utils/workbenchLogic';

export interface CloudSyncModalProps {
  open: boolean;
  onClose: () => void;
  isDeviceOnline: boolean;
  onlineModeLabel: string;
  apiBaseUrl: string | null;
  onlineServerOrigin: string;
  onSaveOnlineServerOrigin: (origin: string) => void;
  cloudProfile: CloudSyncProfile;
  onUpdateCloudProfile: (next: CloudSyncProfile) => void;
  getWorkspaceSnapshotJson: () => string;
  onApplyCloudSnapshot: (snapshot: WorkspaceBackupState, sourceLabel: string) => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  open,
  onClose,
  isDeviceOnline,
  onlineModeLabel,
  apiBaseUrl,
  onlineServerOrigin,
  onSaveOnlineServerOrigin,
  cloudProfile,
  onUpdateCloudProfile,
  getWorkspaceSnapshotJson,
  onApplyCloudSnapshot,
}) => {
  const [serverDraft, setServerDraft] = useState(
    () => onlineServerOrigin || DEFAULT_ANDROID_SHARED_URL
  );
  const [syncCodeDraft, setSyncCodeDraft] = useState(() => cloudProfile.syncCode);
  const [deviceLabelDraft, setDeviceLabelDraft] = useState(() => cloudProfile.deviceLabel);
  const [revealCode, setRevealCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [onlineStatus, setOnlineStatus] = useState<CloudOnlineStatusSnapshot | null>(null);
  const [probingOnline, setProbingOnline] = useState(false);
  const [busyAction, setBusyAction] = useState<'generate' | 'push' | 'pull' | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );
  const [remoteSummary, setRemoteSummary] = useState<{
    deviceLabel: string;
    updatedAt: string;
    summary: CloudSnapshotSummary;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setServerDraft(onlineServerOrigin || DEFAULT_ANDROID_SHARED_URL);
    setSyncCodeDraft(cloudProfile.syncCode);
    setDeviceLabelDraft(cloudProfile.deviceLabel);
  }, [open, onlineServerOrigin, cloudProfile.syncCode, cloudProfile.deviceLabel]);

  const localSummary = React.useMemo(() => {
    const parsed = parseWorkspaceBackup(getWorkspaceSnapshotJson());
    return parsed.ok ? summarizeCloudSnapshot(parsed.data) : null;
  }, [getWorkspaceSnapshotJson, open]);

  const probeOnlineCapabilities = useCallback(async () => {
    setProbingOnline(true);
    try {
      const targetUrl = buildHybridApiUrl('/api/online/status', apiBaseUrl);
      const res = await fetch(targetUrl, {
        cache: 'no-store',
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as CloudOnlineStatusSnapshot;
      setOnlineStatus(data);
    } catch {
      setOnlineStatus(null);
    } finally {
      setProbingOnline(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    if (open) {
      void probeOnlineCapabilities();
    }
  }, [open, probeOnlineCapabilities]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const commitProfileFields = (patch?: Partial<CloudSyncProfile>): CloudSyncProfile => {
    const next: CloudSyncProfile = {
      ...cloudProfile,
      syncCode: normalizeCloudSyncCode(syncCodeDraft),
      deviceLabel: sanitizeSyncDeviceLabel(deviceLabelDraft, cloudProfile.deviceLabel),
      ...patch,
    };
    onUpdateCloudProfile(next);
    return next;
  };

  const handleSaveServerUrl = () => {
    const cleaned = normalizeOnlineServerOrigin(serverDraft);
    if (!cleaned) {
      setFeedback({
        kind: 'error',
        text: 'Enter a valid http:// or https:// server URL (e.g. https://ais-pre-mpn22dwctjsgyshrbvzore-266334406108.us-west1.run.app).',
      });
      return;
    }
    onSaveOnlineServerOrigin(cleaned);
    setServerDraft(cleaned);
    setFeedback({ kind: 'success', text: `Saved Online Server URL (${cleaned}).` });
    void probeOnlineCapabilities();
  };

  const handleGenerateCode = async () => {
    setBusyAction('generate');
    setFeedback(null);
    try {
      const res = await fetch(buildHybridApiUrl('/api/cloud-sync/generate', apiBaseUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = (await res.json()) as { ok?: boolean; syncCode?: string; error?: string };
      if (!res.ok || !data.ok || !data.syncCode) {
        throw new Error(data.error || 'Could not generate a cloud sync code right now.');
      }
      setSyncCodeDraft(data.syncCode);
      setRevealCode(true);
      commitProfileFields({ syncCode: data.syncCode });
      setFeedback({
        kind: 'success',
        text: 'Generated your private Operator Sync Code. Save or copy it to link Android, Windows, and Pi 5.',
      });
    } catch (err: unknown) {
      setFeedback({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to reach online cloud server to generate a Sync Code.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePushToCloud = async () => {
    const check = validateCloudSyncCode(syncCodeDraft);
    if (!check.valid) {
      setFeedback({ kind: 'error', text: check.error || 'Enter a valid Operator Sync Code first.' });
      return;
    }
    setBusyAction('push');
    setFeedback(null);
    try {
      const snapshotJson = getWorkspaceSnapshotJson();
      const deviceLabel = sanitizeSyncDeviceLabel(deviceLabelDraft, 'PlatyPi Operator');
      const res = await fetch(buildHybridApiUrl('/api/cloud-sync/push', apiBaseUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          syncCode: check.normalized,
          deviceLabel,
          snapshotJson,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        updatedAt?: string;
        deviceLabel?: string;
        summary?: CloudSnapshotSummary;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.updatedAt) {
        throw new Error(data.error || `Cloud push failed (HTTP ${res.status}).`);
      }
      commitProfileFields({
        syncCode: check.normalized,
        deviceLabel,
        lastSyncedAt: data.updatedAt,
        lastSnapshotDigest: computeSnapshotDigest(snapshotJson),
      });
      if (data.summary) {
        setRemoteSummary({
          deviceLabel: data.deviceLabel || deviceLabel,
          updatedAt: data.updatedAt,
          summary: data.summary,
        });
      }
      setFeedback({
        kind: 'success',
        text: `Synced workspace online from ${deviceLabel} at ${new Date(data.updatedAt).toLocaleTimeString()}.`,
      });
    } catch (err: unknown) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to push workspace to online cloud.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePullFromCloud = async () => {
    const check = validateCloudSyncCode(syncCodeDraft);
    if (!check.valid) {
      setFeedback({ kind: 'error', text: check.error || 'Enter a valid Operator Sync Code first.' });
      return;
    }
    setBusyAction('pull');
    setFeedback(null);
    try {
      const res = await fetch(buildHybridApiUrl('/api/cloud-sync/pull', apiBaseUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ syncCode: check.normalized }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        updatedAt?: string;
        deviceLabel?: string;
        summary?: CloudSnapshotSummary;
        snapshot?: WorkspaceBackupState;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.snapshot) {
        throw new Error(data.error || `Cloud pull failed (HTTP ${res.status}).`);
      }
      const restoredJson = JSON.stringify(data.snapshot);
      onApplyCloudSnapshot(data.snapshot, data.deviceLabel || 'Cloud Device');
      commitProfileFields({
        syncCode: check.normalized,
        lastSyncedAt: data.updatedAt || new Date().toISOString(),
        lastSnapshotDigest: computeSnapshotDigest(restoredJson),
      });
      if (data.summary && data.updatedAt) {
        setRemoteSummary({
          deviceLabel: data.deviceLabel || 'Cloud Device',
          updatedAt: data.updatedAt,
          summary: data.summary,
        });
      }
      setFeedback({
        kind: 'success',
        text: `Restored cloud progress saved by ${data.deviceLabel || 'remote device'}.`,
      });
    } catch (err: unknown) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to pull workspace from online cloud.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyCode = async () => {
    const clean = normalizeCloudSyncCode(syncCodeDraft);
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-sync-modal-title"
      data-testid="cloud-sync-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col bg-[#0F141B] border border-[#24303D] rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 bg-[#11161D] border-b border-[#24303D] flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#5EEAD4]">
              {isDeviceOnline ? (
                <Cloud className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <CloudOff className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              )}
              <span>{onlineModeLabel}</span>
            </div>
            <h2 id="cloud-sync-modal-title" className="text-lg font-display font-bold text-[#F8FAFC]">
              Online Capabilities &amp; Cross-Device Cloud Sync
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Sync companion XP, Cyber IQ, CTFs, and captures online across Web, Windows (`PlatyPi.exe`),
              Android APK, and Raspberry Pi 5.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close online cloud sync dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1A232E] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto overscroll-contain">
          {/* Live Online Services Status */}
          <div className="p-4 rounded-xl bg-[#0B0F14] border border-[#1E293B] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Globe className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <span>Live Online Services</span>
              </div>
              <button
                type="button"
                onClick={() => void probeOnlineCapabilities()}
                disabled={probingOnline}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#24303D] bg-[#11161D] hover:bg-[#18212C] text-[11px] font-medium text-slate-300"
              >
                <RefreshCw
                  className={`w-3 h-3 ${probingOnline ? 'animate-spin text-[#5EEAD4]' : ''}`}
                  aria-hidden="true"
                />
                <span>Check Live Status</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2.5 rounded-lg bg-[#11161D] border border-[#1E293B]">
                <div className="text-slate-400">Cloud AI / OSINT</div>
                <div className={`font-semibold mt-0.5 ${onlineStatus?.ok ? 'text-[#5EEAD4]' : 'text-amber-300'}`}>
                  {onlineStatus?.ok
                    ? onlineStatus.geminiConfigured
                      ? 'Online + Gemini'
                      : 'OSINT Live'
                    : isDeviceOnline
                      ? 'Checking…'
                      : 'Offline Local'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#11161D] border border-[#1E293B]">
                <div className="text-slate-400">Live Sky &amp; Sats</div>
                <div className={`font-semibold mt-0.5 ${onlineStatus?.liveFeedsReady ? 'text-[#5EEAD4]' : 'text-slate-300'}`}>
                  {onlineStatus?.liveFeedsReady ? 'ADS-B + TLE Ready' : 'Standby'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#11161D] border border-[#1E293B]">
                <div className="text-slate-400">6v6 Cyber Range</div>
                <div className="font-semibold text-slate-100 mt-0.5">
                  {onlineStatus ? `${onlineStatus.activeMultiplayerRooms} Active Rooms` : 'WebSocket Ready'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#11161D] border border-[#1E293B]">
                <div className="text-slate-400">Cloud Sync Vault</div>
                <div className={`font-semibold mt-0.5 ${onlineStatus?.cloudSyncReady ? 'text-[#5EEAD4]' : 'text-slate-300'}`}>
                  {onlineStatus?.cloudSyncReady ? 'Ready' : 'Local Only'}
                </div>
              </div>
            </div>

            <div className="pt-1 space-y-1.5">
              <label htmlFor="cloud-server-url-input" className="block text-[11px] font-mono text-slate-400">
                Active Cloud Backend URL (used by Android APK &amp; Windows Desktop)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="cloud-server-url-input"
                  type="url"
                  value={serverDraft}
                  onChange={(e) => setServerDraft(e.target.value)}
                  placeholder={DEFAULT_ANDROID_SHARED_URL}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#11161D] border border-[#24303D] text-xs font-mono text-slate-100 focus:outline-none focus:border-[#14B8A6]"
                />
                <button
                  type="button"
                  onClick={handleSaveServerUrl}
                  className="px-3 py-2 rounded-lg bg-[#17202B] hover:bg-[#222F3F] border border-[#2C3A4C] text-xs font-semibold text-[#E2E8F0] whitespace-nowrap"
                >
                  Save Server URL
                </button>
              </div>
            </div>
          </div>

          {/* Pi 5 & Windows Online Explanation */}
          <div className="p-3.5 rounded-xl bg-[#0D1A22] border border-[#1E3A4C] text-xs text-slate-300 leading-relaxed flex gap-2.5">
            <Wifi className="w-4 h-4 text-[#5EEAD4] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-semibold text-[#F8FAFC]">Phone Data / Wi-Fi, Pi 5 &amp; Windows Online Bridge:</span>{' '}
              On Android, the updated standalone <span className="font-mono text-[#5EEAD4]">PlatyPi.apk</span> automatically uses your phone&apos;s Wi-Fi or mobile data for live DNS/RDAP OSINT, ADS-B airspace, ISS tracking, and GitHub search with no PC or Pi 5 required. To use Gemini AI, multiplayer rooms, or Cloud Sync, save your hosted server URL above or install <span className="font-mono text-[#38BDF8]">PlatyPi-Online.apk</span>.
            </div>
          </div>

          {/* Operator Sync Code */}
          <div className="p-4 rounded-xl bg-[#0B0F14] border border-[#1E293B] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <KeyRound className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <span>Cross-Device Operator Sync Code</span>
              </div>
              <button
                type="button"
                data-testid="cloud-sync-generate-btn"
                onClick={() => void handleGenerateCode()}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14B8A6]/15 hover:bg-[#14B8A6]/25 border border-[#14B8A6]/40 text-xs font-semibold text-[#5EEAD4] disabled:opacity-60"
              >
                {busyAction === 'generate' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Generate New Sync Code</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label htmlFor="cloud-sync-code-input" className="block text-[11px] font-mono text-slate-400">
                  Sync Code {cloudProfile.syncCode ? `(${maskCloudSyncCode(cloudProfile.syncCode)})` : ''}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="cloud-sync-code-input"
                    data-testid="cloud-sync-code-input"
                    type={revealCode ? 'text' : 'password'}
                    value={syncCodeDraft}
                    onChange={(e) => setSyncCodeDraft(e.target.value)}
                    onBlur={() => commitProfileFields()}
                    placeholder="PLATYPI-XXXX-XXXX-XXXX-XXXX"
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#11161D] border border-[#24303D] text-xs font-mono text-slate-100 focus:outline-none focus:border-[#14B8A6]"
                  />
                  <button
                    type="button"
                    onClick={() => setRevealCode((v) => !v)}
                    aria-label={revealCode ? 'Hide sync code' : 'Show sync code'}
                    className="p-2 rounded-lg border border-[#24303D] bg-[#11161D] text-slate-300 hover:text-white"
                  >
                    {revealCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    aria-label="Copy sync code"
                    className="p-2 rounded-lg border border-[#24303D] bg-[#11161D] text-slate-300 hover:text-white"
                  >
                    {copiedCode ? <Check className="w-4 h-4 text-[#5EEAD4]" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="cloud-device-label-input" className="block text-[11px] font-mono text-slate-400">
                  This Device Name
                </label>
                <input
                  id="cloud-device-label-input"
                  type="text"
                  value={deviceLabelDraft}
                  onChange={(e) => setDeviceLabelDraft(e.target.value)}
                  onBlur={() => commitProfileFields()}
                  placeholder="Windows PC / Android"
                  className="w-full px-3 py-2 rounded-lg bg-[#11161D] border border-[#24303D] text-xs text-slate-100 focus:outline-none focus:border-[#14B8A6]"
                />
              </div>
            </div>

            {localSummary && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1">
                <div className="p-2 rounded-lg bg-[#11161D] border border-[#1E293B]">
                  <span className="text-slate-400 block">Local Squad XP</span>
                  <span className="font-mono font-bold text-[#F8FAFC]">{localSummary.totalCompanionXp} XP</span>
                </div>
                <div className="p-2 rounded-lg bg-[#11161D] border border-[#1E293B]">
                  <span className="text-slate-400 block">CTF Evolution Pts</span>
                  <span className="font-mono font-bold text-[#F8FAFC]">{localSummary.ctfPoints} EP</span>
                </div>
                <div className="p-2 rounded-lg bg-[#11161D] border border-[#1E293B]">
                  <span className="text-slate-400 block">Saved Captures</span>
                  <span className="font-mono font-bold text-[#F8FAFC]">{localSummary.captureCount}</span>
                </div>
                <div className="p-2 rounded-lg bg-[#11161D] border border-[#1E293B]">
                  <span className="text-slate-400 block">Defense Checklist</span>
                  <span className="font-mono font-bold text-[#F8FAFC]">
                    {localSummary.checklistDoneCount}/{localSummary.checklistTotalCount}
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={cloudProfile.autoSync}
                  onChange={(e) => commitProfileFields({ autoSync: e.target.checked })}
                  className="rounded border-[#334155] bg-[#11161D] text-[#14B8A6] focus:ring-[#14B8A6]"
                />
                <span>Auto-sync changes online in the background</span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="cloud-sync-pull-btn"
                  onClick={() => void handlePullFromCloud()}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2C3A4C] bg-[#17202B] hover:bg-[#222F3F] text-xs font-semibold text-slate-100 disabled:opacity-60"
                >
                  {busyAction === 'pull' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CloudDownload className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                  )}
                  <span>Pull &amp; Restore</span>
                </button>
                <button
                  type="button"
                  data-testid="cloud-sync-push-btn"
                  onClick={() => void handlePushToCloud()}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-xs font-bold text-[#042F2E] disabled:opacity-60"
                >
                  {busyAction === 'push' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Push to Cloud</span>
                </button>
              </div>
            </div>

            {remoteSummary && (
              <div className="text-[11px] font-mono text-slate-400 border-t border-[#1E293B] pt-2">
                Cloud snapshot: {remoteSummary.summary.totalCompanionXp} XP · {remoteSummary.summary.ctfPoints} EP ·{' '}
                {remoteSummary.summary.captureCount} captures · saved by {remoteSummary.deviceLabel} (
                {new Date(remoteSummary.updatedAt).toLocaleString()})
              </div>
            )}
          </div>

          {feedback && (
            <div
              data-testid="cloud-sync-feedback"
              className={`p-3 rounded-lg border text-xs leading-relaxed ${
                feedback.kind === 'error'
                  ? 'border-red-500/40 bg-red-950/30 text-red-200'
                  : feedback.kind === 'success'
                    ? 'border-[#14B8A6]/40 bg-[#0B2A27] text-[#5EEAD4]'
                    : 'border-slate-700 bg-[#11161D] text-slate-200'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
