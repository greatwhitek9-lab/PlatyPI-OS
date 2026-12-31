import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cookie,
  Dumbbell,
  Hand,
  Loader2,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
  Sparkles,
  Watch,
  Wifi,
  X,
} from 'lucide-react';
import {
  COMPANION_PROFILES,
  type CompanionId,
  type EvolutionStageNumber,
} from '../data/seedData';
import type { CareActionType, CompanionVitals } from '../utils/tamagotchiEngine';
import { getEvolutionStage } from '../utils/workbenchLogic';
import {
  applyWatchCompanionAction,
  buildWatchAdbSideloadCommands,
  buildWatchPairingUrls,
  buildWatchQaQuickPrompts,
  DEFAULT_WATCH_HTTP_PORT,
  type WatchActionType,
  type WatchQaEntry,
} from '../utils/watchHostEngine';
import {
  formatGotchiSyncSourceLabel,
  type GotchiSyncDeviceSource,
  summarizeUnlockedEvolutionCount,
} from '../utils/gotchiEvolutionSyncEngine';
import { renderQrSvg } from '../utils/qrMatrix';

export interface GalaxyWatchModeViewProps {
  variant: 'standalone' | 'panel';
  activeCompanion: CompanionId;
  companionXp: Record<CompanionId, number>;
  unlockedStages: Record<CompanionId, EvolutionStageNumber>;
  vitals: Record<CompanionId, CompanionVitals>;
  cooldowns: Record<string, number>;
  onSelectCompanion: (companionId: CompanionId) => void;
  onCareAction?: (
    companionId: CompanionId,
    action: CareActionType
  ) => { allowed: boolean; message: string };
  onAwardWatchXp?: (companionId: CompanionId, amount: number, reason: string) => void;
  onOpenWatchMode?: () => void;
  onExitWatchMode?: () => void;
  syncStatus?: {
    syncing: boolean;
    lastSyncedAt: string | null;
    lastSource: GotchiSyncDeviceSource;
    lastDeviceLabel: string;
    lastMessage: string;
  };
  onTriggerEvolutionSync?: () => void;
}

export const GalaxyWatchModeView: React.FC<GalaxyWatchModeViewProps> = ({
  variant,
  activeCompanion,
  companionXp,
  unlockedStages,
  vitals,
  cooldowns,
  onSelectCompanion,
  onCareAction,
  onAwardWatchXp,
  onOpenWatchMode,
  onExitWatchMode,
  syncStatus,
  onTriggerEvolutionSync,
}) => {
  const [localCooldowns, setLocalCooldowns] = useState<Record<string, number>>({});
  const [watchActionMsg, setWatchActionMsg] = useState<string>('');
  const [hostIps, setHostIps] = useState<string[]>(['192.168.1.50']);
  const [hostPort, setHostPort] = useState<number>(DEFAULT_WATCH_HTTP_PORT);
  const [selectedIp, setSelectedIp] = useState<string>('192.168.1.50');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);

  const [qaInput, setQaInput] = useState('');
  const [qaBusy, setQaBusy] = useState(false);
  const [qaError, setQaError] = useState('');
  const [qaHistory, setQaHistory] = useState<WatchQaEntry[]>([]);
  const [previousInteractionId, setPreviousInteractionId] = useState<string | null>(null);

  const profile =
    COMPANION_PROFILES.find((p) => p.id === activeCompanion) ?? COMPANION_PROFILES[0];
  const currentXp = companionXp[activeCompanion] ?? 0;
  const currentUnlocked = unlockedStages[activeCompanion] ?? 1;
  const activeVitals = vitals[activeCompanion] ?? { energy: 80, happiness: 75, bond: 35 };
  const evolution = useMemo(
    () => getEvolutionStage(profile, currentXp, currentUnlocked),
    [profile, currentXp, currentUnlocked]
  );
  const squadSummary = useMemo(
    () => summarizeUnlockedEvolutionCount(unlockedStages),
    [unlockedStages]
  );

  const mergedCooldowns = useMemo(
    () => ({ ...cooldowns, ...localCooldowns }),
    [cooldowns, localCooldowns]
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/host-link/info')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const p = Number(data.port);
        if (Number.isFinite(p) && p >= 1024 && p <= 65535) {
          setHostPort(Math.round(p));
        }
        const ips = Array.isArray(data.ips)
          ? data.ips.filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0)
          : [];
        if (ips.length > 0) {
          setHostIps(ips);
          setSelectedIp(ips[0]);
        }
      })
      .catch(() => {
        // Offline standalone fallback uses default watch LAN placeholder
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const pairingEndpoints = useMemo(
    () => buildWatchPairingUrls(hostIps, hostPort),
    [hostIps, hostPort]
  );
  const primaryEndpoint = pairingEndpoints[0] ?? {
    ip: selectedIp,
    directUrl: `http://${selectedIp}:${hostPort}/`,
    phonePairUrl: `http://${selectedIp}:${hostPort}/?pair=1&host=${encodeURIComponent(selectedIp)}&port=${hostPort}&kind=galaxy-watch`,
    watchUiUrl: `http://${selectedIp}:${hostPort}/?watch=1&touch=1`,
  };
  const adbCommands = useMemo(
    () => buildWatchAdbSideloadCommands(selectedIp, hostPort),
    [selectedIp, hostPort]
  );
  const qrDataUrl = useMemo(() => {
    if (!showQr) return '';
    try {
      return `data:image/svg+xml;utf8,${encodeURIComponent(renderQrSvg(primaryEndpoint.phonePairUrl))}`;
    } catch {
      return '';
    }
  }, [showQr, primaryEndpoint.phonePairUrl]);
  const quickPrompts = useMemo(
    () => buildWatchQaQuickPrompts(activeCompanion),
    [activeCompanion]
  );

  const cycleCompanion = (dir: -1 | 1) => {
    const idx = COMPANION_PROFILES.findIndex((p) => p.id === activeCompanion);
    const nextIdx = (idx + dir + COMPANION_PROFILES.length) % COMPANION_PROFILES.length;
    const nextId = COMPANION_PROFILES[nextIdx].id;
    onSelectCompanion(nextId);
    setWatchActionMsg(`Switched watch Gotchi to ${COMPANION_PROFILES[nextIdx].name}.`);
    void fetch('/api/watch/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companionId: nextId,
        lastActionLabel: `Selected ${COMPANION_PROFILES[nextIdx].name}`,
        unlockedStages,
        companionXp,
        vitals,
        syncSource: 'galaxy-watch',
        lastDeviceLabel: 'Galaxy Watch App',
      }),
    }).catch(() => {});
  };

  const handleWristAction = (action: WatchActionType) => {
    if (action === 'snack' || action === 'train') {
      if (onCareAction) {
        const res = onCareAction(activeCompanion, action === 'snack' ? 'feed' : 'play');
        setWatchActionMsg(res.message);
        if (res.allowed) {
          void fetch('/api/watch/state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              companionId: activeCompanion,
              lastActionLabel: action === 'snack' ? 'Fed Snack on Watch' : 'Trained on Watch',
              unlockedStages,
              companionXp,
              vitals,
              syncSource: 'galaxy-watch',
              lastDeviceLabel: 'Galaxy Watch App',
            }),
          }).catch(() => {});
        }
        return;
      }
    }

    const outcome = applyWatchCompanionAction(
      action,
      activeCompanion,
      activeVitals,
      mergedCooldowns
    );
    setWatchActionMsg(outcome.message);
    if (!outcome.allowed) return;
    setLocalCooldowns(outcome.nextCooldowns);
    if (outcome.xpDelta > 0) {
      onAwardWatchXp?.(
        activeCompanion,
        outcome.xpDelta,
        `${profile.name} wrist ${action} (+${outcome.xpDelta} XP)`
      );
    }
    void fetch('/api/watch/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companionId: activeCompanion,
        lastActionLabel: `Wrist ${action} (${profile.name})`,
        unlockedStages,
        companionXp: {
          ...companionXp,
          [activeCompanion]: (companionXp[activeCompanion] ?? 0) + outcome.xpDelta,
        },
        vitals: {
          ...vitals,
          [activeCompanion]: outcome.nextVitals,
        },
        syncSource: 'galaxy-watch',
        lastDeviceLabel: 'Galaxy Watch App',
      }),
    }).catch(() => {});
  };

  const handleCopy = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
  };

  const handleAskWatchAgent = async (rawQuestion?: string) => {
    const question = (rawQuestion ?? qaInput).trim();
    if (!question || qaBusy) return;
    setQaBusy(true);
    setQaError('');
    try {
      const res = await fetch('/api/watch/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          companionId: activeCompanion,
          previousInteractionId: previousInteractionId || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        answer?: string;
        interactionId?: string;
        error?: string;
      };
      if (!res.ok || !data.answer) {
        setQaError(data.error || 'Watch Agent Q&A unavailable offline.');
      } else {
        setQaHistory((prev) => [
          { question, answer: data.answer!, timestamp: new Date().toLocaleTimeString() },
          ...prev,
        ].slice(0, 6));
        if (data.interactionId) setPreviousInteractionId(data.interactionId);
        setQaInput('');
      }
    } catch {
      setQaError('Could not reach /api/watch/qa. Connect over Wi-Fi to your PlatyPi host.');
    } finally {
      setQaBusy(false);
    }
  };

  const watchDial = (
    <div
      data-testid="galaxy-watch-dial"
      className="relative mx-auto flex h-[320px] w-[320px] shrink-0 flex-col items-center justify-between overflow-hidden rounded-full border-4 border-teal-500/50 bg-[#070B10] p-5 text-center shadow-[0_0_40px_-10px_rgba(20,184,166,0.35)]"
    >
      <div className="flex w-full items-center justify-center gap-2 pt-0.5 text-[10px] font-mono uppercase tracking-wider text-teal-300">
        <Watch className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Wear OS · :{hostPort}</span>
        <span className="text-zinc-500">·</span>
        <span className="text-emerald-300">S{evolution.current.stage}/6</span>
      </div>

      <div className="flex w-full items-center justify-between gap-2 px-1">
        <button
          type="button"
          data-touch-exempt="true"
          data-testid="watch-prev-gotchi-btn"
          aria-label="Previous Gotchi on Watch"
          onClick={() => cycleCompanion(-1)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#11161D] text-zinc-200 transition-colors hover:border-teal-400 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="relative h-28 w-28 overflow-hidden rounded-full border-2 border-teal-400/60 bg-[#0E141C]">
          <img
            src={evolution.activeImage}
            alt={`${profile.name} Stage ${evolution.current.stage}`}
            className="h-full w-full object-cover"
          />
        </div>

        <button
          type="button"
          data-touch-exempt="true"
          data-testid="watch-next-gotchi-btn"
          aria-label="Next Gotchi on Watch"
          onClick={() => cycleCompanion(1)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#11161D] text-zinc-200 transition-colors hover:border-teal-400 hover:text-white"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-0.5 px-4">
        <p className="text-sm font-semibold text-white">{profile.name}</p>
        <p className="max-w-[228px] truncate text-[11px] font-mono text-teal-300">
          {evolution.current.title}
        </p>
        <p className="text-[10px] font-mono text-emerald-300 tabular-nums">
          {currentXp} XP · Stage {evolution.current.stage}/6
        </p>
        <div className="flex items-center justify-center gap-2 text-[10px] font-mono text-zinc-400">
          <span>E {activeVitals.energy}%</span>
          <span>H {activeVitals.happiness}%</span>
          <span>B {activeVitals.bond}%</span>
        </div>
      </div>

      <div className="flex items-center justify-center gap-1.5 pb-2">
        <button
          type="button"
          data-touch-exempt="true"
          data-testid="watch-action-pet-btn"
          onClick={() => handleWristAction('pet')}
          className="inline-flex h-8.5 items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/25"
        >
          <Hand className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Pet</span>
        </button>
        <button
          type="button"
          data-touch-exempt="true"
          data-testid="watch-action-snack-btn"
          onClick={() => handleWristAction('snack')}
          className="inline-flex h-8.5 items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25"
        >
          <Cookie className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Snack</span>
        </button>
        <button
          type="button"
          data-touch-exempt="true"
          data-testid="watch-action-train-btn"
          onClick={() => handleWristAction('train')}
          className="inline-flex h-8.5 items-center gap-1 rounded-full border border-teal-400/40 bg-teal-500/15 px-2.5 text-[11px] font-semibold text-teal-200 transition-colors hover:bg-teal-500/25"
        >
          <Dumbbell className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Train</span>
        </button>
      </div>
    </div>
  );

  if (variant === 'standalone') {
    return (
      <main
        data-testid="galaxy-watch-standalone-view"
        className="min-h-screen bg-[#020617] text-slate-100 flex flex-col items-center justify-center p-4 gap-4"
      >
        {onExitWatchMode && (
          <button
            type="button"
            data-touch-exempt="true"
            onClick={onExitWatchMode}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0B0F14] px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-teal-400"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exit Watch Mode</span>
          </button>
        )}
        {watchDial}
        <div className="flex flex-wrap items-center justify-center gap-2 text-center">
          <button
            type="button"
            data-touch-exempt="true"
            data-testid="watch-sync-now-btn"
            onClick={onTriggerEvolutionSync}
            disabled={syncStatus?.syncing}
            className="inline-flex items-center gap-1.5 rounded-full border border-teal-500/40 bg-teal-500/15 px-3.5 py-1.5 text-xs font-semibold text-teal-200 hover:bg-teal-500/25 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncStatus?.syncing ? 'animate-spin' : ''}`} />
            <span>Sync Evolutions ({squadSummary.totalStagePoints} pts)</span>
          </button>
        </div>
        {(watchActionMsg || syncStatus?.lastMessage) && (
          <p className="max-w-xs text-center font-mono text-xs text-teal-300">
            {watchActionMsg || syncStatus?.lastMessage}
          </p>
        )}
      </main>
    );
  }

  return (
    <section
      data-testid="galaxy-watch-mode-panel"
      className="rounded-xl border border-white/10 bg-[#0B0F14]/90 p-5 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-teal-300">
            <Watch className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Live Galaxy Watch Face &amp; Cross-Device Evolution Sync</span>
          </div>
          <p className="text-xs text-zinc-400">
            Gotchi evolutions (Stages 1–6) and XP merge monotonically across the Android Phone App, Galaxy Watch APK, and Windows/Linux/Pi 5 OS images so progress never reverts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="watch-panel-sync-evolutions-btn"
            onClick={onTriggerEvolutionSync}
            disabled={syncStatus?.syncing}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#14B8A6] px-3.5 py-2 text-xs font-semibold text-[#042F2E] transition-colors hover:bg-[#0D9488] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncStatus?.syncing ? 'animate-spin' : ''}`} />
            <span>{syncStatus?.syncing ? 'Syncing…' : 'Sync Evolutions Now'}</span>
          </button>
          {onOpenWatchMode && (
            <button
              type="button"
              onClick={onOpenWatchMode}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/15 bg-[#11161D] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-teal-400"
            >
              <Watch className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Fullscreen Watch</span>
            </button>
          )}
        </div>
      </div>

      {/* Sync status readout */}
      <div
        data-testid="watch-evolution-sync-status"
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-500/25 bg-[#081016] px-3.5 py-2.5 text-xs"
      >
        <div className="flex flex-wrap items-center gap-2 text-zinc-200">
          <Sparkles className="h-4 w-4 text-teal-400 shrink-0" aria-hidden="true" />
          <span className="font-semibold">
            {squadSummary.evolvedCount}/9 Gotchis Evolved · Highest Stage S{squadSummary.maxStage}
          </span>
          <span className="text-zinc-500">·</span>
          <span className="font-mono text-teal-300">
            Last Source: {formatGotchiSyncSourceLabel(syncStatus?.lastSource ?? 'web-host')}
          </span>
        </div>
        <span className="font-mono text-[11px] text-zinc-400">
          {syncStatus?.lastSyncedAt
            ? `Synced ${new Date(syncStatus.lastSyncedAt).toLocaleTimeString()}`
            : 'Ready to sync on port 3000 & snapshots'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5 flex flex-col items-center gap-3">
          {watchDial}
          {watchActionMsg && (
            <p className="text-center font-mono text-xs text-teal-300">{watchActionMsg}</p>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          {/* Pairing & ADB sideload */}
          <div className="rounded-lg border border-white/10 bg-[#080B10] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-white">
                <Wifi className="h-4 w-4 text-teal-400" aria-hidden="true" />
                <span>Phone ↔ Watch ↔ OS Image Pairing (: {hostPort})</span>
              </div>
              <button
                type="button"
                data-touch-exempt="true"
                onClick={() => setShowQr((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-teal-500/35 bg-teal-500/10 px-2.5 py-1 text-[11px] font-medium text-teal-200 hover:bg-teal-500/20"
              >
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showQr ? 'Hide Pair QR' : 'Show Pair QR'}</span>
              </button>
            </div>

            {showQr && qrDataUrl && (
              <div className="flex flex-col sm:flex-row items-center gap-4 rounded-lg border border-white/10 bg-[#0E131A] p-3">
                <img
                  src={qrDataUrl}
                  alt="Galaxy Watch pairing QR code"
                  className="h-28 w-28 rounded bg-white p-1.5 shrink-0"
                />
                <div className="space-y-1 text-xs text-zinc-300 min-w-0">
                  <p className="font-semibold text-white flex items-center gap-1.5">
                    <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
                    Scan with Android Phone App
                  </p>
                  <p className="break-all font-mono text-[11px] text-teal-300">
                    {primaryEndpoint.phonePairUrl}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Automatically links phone, watch, and live evolution WebSocket sync.
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-2 text-[11px] font-mono">
              {[
                { id: 'connect', label: 'Wireless ADB Connect', cmd: adbCommands.connectCmd },
                { id: 'install', label: 'Install Watch APK', cmd: adbCommands.installCmd },
                { id: 'forward', label: 'USB Port Forward (:3000)', cmd: adbCommands.forwardCmd },
              ].map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between gap-2 rounded border border-white/10 bg-[#11161D] px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <span className="block text-[10px] text-zinc-400">{row.label}</span>
                    <code className="block truncate text-teal-300">{row.cmd}</code>
                  </div>
                  <button
                    type="button"
                    data-touch-exempt="true"
                    onClick={() => handleCopy(row.id, row.cmd)}
                    className="shrink-0 rounded border border-white/10 bg-[#0B0F14] p-1.5 text-zinc-300 hover:text-white"
                    aria-label={`Copy ${row.label}`}
                  >
                    {copiedId === row.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Watch AI Agent Q&A */}
          <div className="rounded-lg border border-white/10 bg-[#080B10] p-4 space-y-3">
            <p className="text-xs font-semibold text-white">Watch Gotchi AI Q&amp;A</p>
            <div className="flex flex-wrap gap-1.5">
              {quickPrompts.slice(0, 2).map((qp) => (
                <button
                  key={qp}
                  type="button"
                  data-touch-exempt="true"
                  onClick={() => void handleAskWatchAgent(qp)}
                  className="rounded-md border border-white/10 bg-[#11161D] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-teal-400 hover:text-white"
                >
                  {qp}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskWatchAgent();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={qaInput}
                onChange={(e) => setQaInput(e.target.value)}
                placeholder={`Ask ${profile.name} about watch sync or pairing...`}
                className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#11161D] px-3 py-2 text-xs text-white focus:border-teal-400 focus:outline-none"
              />
              <button
                type="submit"
                data-touch-exempt="true"
                disabled={qaBusy || !qaInput.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3 py-2 text-xs font-semibold text-[#042F2E] hover:bg-[#0D9488] disabled:opacity-50"
              >
                {qaBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Ask</span>
              </button>
            </form>
            {qaError && <p className="text-xs text-amber-300">{qaError}</p>}
            {qaHistory.length > 0 && (
              <div className="max-h-36 space-y-2 overflow-y-auto pr-1 text-xs">
                {qaHistory.map((item, idx) => (
                  <div
                    key={`${idx}-${item.question.slice(0, 12)}`}
                    className="rounded border border-white/10 bg-[#11161D] p-2.5 space-y-1"
                  >
                    <p className="font-medium text-teal-300">{item.question}</p>
                    <p className="text-zinc-200 leading-relaxed">{item.answer}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
