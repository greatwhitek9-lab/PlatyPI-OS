import React, { useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  Activity,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  Gauge,
  HardDrive,
  Monitor,
  Package,
  RefreshCw,
} from 'lucide-react';
import {
  COMPANION_PROFILES,
  type CompanionId,
  type EvolutionStageNumber,
} from '../data/seedData';
import {
  buildGotchiImageFilter,
  type GotchiAppearance,
} from '../utils/cyberpunkThemes';
import { computePi5AvatarBudget } from '../utils/dynamicGotchiAvatarLogic';
import type { LivingActionState } from '../utils/livingGotchiMotion';
import {
  formatPi5LaunchCommand,
  PI5_RUNTIME_PROFILE_ORDER,
  PI5_RUNTIME_PROFILES,
  type Pi5RuntimeProfileId,
  type Pi5RuntimeTelemetrySnapshot,
} from '../utils/pi5StandaloneFramework';
import { deriveCompanionMood, type CompanionVitals } from '../utils/tamagotchiEngine';
import { getEvolutionStage } from '../utils/workbenchLogic';
import { downloadFromEndpoint, formatDownloadSize } from '../utils/browserDownload';
import {
  ALL_ROSTER_COMPANION_IDS,
  getCompanionToolsetProfile,
  stepRosterCompanion,
} from '../utils/portableDashboardEngine';
import { DynamicGotchiAvatar } from './DynamicGotchiAvatar';

export interface Pi5DashboardHeaderProps {
  activeCompanion: CompanionId;
  onSelectCompanion: (id: CompanionId) => void;
  companionXp: Record<CompanionId, number>;
  unlockedStages: Record<CompanionId, EvolutionStageNumber>;
  vitals: Record<CompanionId, CompanionVitals>;
  appearances: Record<CompanionId, GotchiAppearance>;
  activeMotionState: LivingActionState;
  capturesCount: number;
  pi5ProfileId: Pi5RuntimeProfileId;
  onSelectPi5Profile: (profileId: Pi5RuntimeProfileId) => void;
  onTelemetryUpdate?: (snapshot: Pi5RuntimeTelemetrySnapshot | null) => void;
  onOpenPi5Studio?: () => void;
  reducedMotion?: boolean;
  onOpenToolsHub?: (tab?: 'tools' | 'accessibility') => void;
}

function formatUptimeShort(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 60) return `${Math.max(0, Math.round(seconds))}s`;
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    return `${days}d ${hrs % 24}h`;
  }
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

export const Pi5DashboardHeader: React.FC<Pi5DashboardHeaderProps> = ({
  activeCompanion,
  onSelectCompanion,
  companionXp,
  unlockedStages,
  vitals,
  appearances,
  activeMotionState,
  capturesCount,
  pi5ProfileId,
  onSelectPi5Profile,
  onTelemetryUpdate,
  onOpenPi5Studio,
  reducedMotion = false,
  onOpenToolsHub,
}) => {
  const [telemetry, setTelemetry] = useState<Pi5RuntimeTelemetrySnapshot | null>(null);
  const [telemetryStatus, setTelemetryStatus] = useState<'loading' | 'live' | 'offline'>('loading');
  const [kioskMode, setKioskMode] = useState<boolean>(true);
  const [copiedCmd, setCopiedCmd] = useState<boolean>(false);
  const [downloadNotice, setDownloadNotice] = useState<string>('');
  const [downloadingTarget, setDownloadingTarget] = useState<'exe' | 'kit' | null>(null);
  const carouselTrackRef = useRef<HTMLDivElement | null>(null);

  const profileSpec = PI5_RUNTIME_PROFILES[pi5ProfileId];

  useEffect(() => {
    let active = true;
    let timerId: number | null = null;

    const fetchTelemetry = async () => {
      try {
        const res = await fetch('/api/pi5-runtime/telemetry', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as Pi5RuntimeTelemetrySnapshot & { ok?: boolean };
        if (data?.ok === false || !Array.isArray(data?.bindUrls)) {
          throw new Error('Telemetry offline');
        }
        if (!active) return;
        setTelemetry(data);
        setTelemetryStatus('live');
        onTelemetryUpdate?.(data);
      } catch {
        if (!active) return;
        setTelemetryStatus('offline');
        onTelemetryUpdate?.(null);
      }
    };

    void fetchTelemetry();
    timerId = window.setInterval(() => {
      void fetchTelemetry();
    }, profileSpec.telemetryPollMs);

    return () => {
      active = false;
      if (timerId !== null) window.clearInterval(timerId);
    };
  }, [profileSpec.telemetryPollMs, onTelemetryUpdate]);

  const budget = computePi5AvatarBudget(
    pi5ProfileId,
    telemetry?.cpuTempC ?? null,
    reducedMotion
  );

  const launchCommand = formatPi5LaunchCommand({
    profile: pi5ProfileId,
    port: 3000,
    kiosk: kioskMode,
  });

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(launchCommand);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      setCopiedCmd(false);
    }
  };

  const handleRefreshTelemetry = async () => {
    try {
      const res = await fetch('/api/pi5-runtime/telemetry', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as Pi5RuntimeTelemetrySnapshot & { ok?: boolean };
      if (data?.ok === false || !Array.isArray(data?.bindUrls)) {
        throw new Error('Telemetry offline');
      }
      setTelemetry(data);
      setTelemetryStatus('live');
      onTelemetryUpdate?.(data);
    } catch {
      setTelemetryStatus('offline');
    }
  };

  const activeProfile =
    COMPANION_PROFILES.find((c) => c.id === activeCompanion) ?? COMPANION_PROFILES[0];
  const activeStage = getEvolutionStage(
    activeProfile,
    companionXp[activeCompanion] ?? 0,
    unlockedStages[activeCompanion] ?? 1
  );
  const activeMood = deriveCompanionMood(vitals[activeCompanion]);

  return (
    <div className="space-y-4" data-testid="pi5-standalone-dashboard">
      {/* Top Standalone Application Header & Direct Pi 5 Executable Actions */}
      <div className="cockpit-hero-bar flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-[var(--cp-border)] pb-5">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs font-mono text-[var(--cp-accent)] tracking-wide">
            Raspberry Pi 5 Standalone · {telemetry?.executableVersion ?? 'ARM64'} · Stage {activeStage.current.stage} of 6 · {activeMood.charAt(0).toUpperCase() + activeMood.slice(1)}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F8FAFC] text-balance">
            {activeProfile.name} — {activeStage.current.title}
          </h1>
          <p className="cockpit-tagline text-sm text-[var(--cp-muted)] max-w-2xl leading-relaxed">
            {activeProfile.tagline}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="download-pi5-executable-btn"
            disabled={downloadingTarget !== null}
            onClick={async () => {
              setDownloadingTarget('exe');
              setDownloadNotice('Downloading platypi-pi5 standalone executable via verified chunked transfer...');
              const res = await downloadFromEndpoint('/api/pi5-standalone/executable', 'platypi-pi5', {
                onProgress: ({ percent }) => {
                  setDownloadNotice(`Downloading platypi-pi5 (${percent}%)...`);
                },
              });
              setDownloadingTarget(null);
              if (res.ok) {
                const size = formatDownloadSize(res.bytes);
                setDownloadNotice(
                  `Verified platypi-pi5${size ? ` (${size})` : ''}. Run chmod +x platypi-pi5 && ./platypi-pi5 on Raspberry Pi 5.`
                );
              } else {
                setDownloadNotice(res.error);
              }
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{downloadingTarget === 'exe' ? 'Downloading...' : 'Download platypi-pi5'}</span>
          </button>

          <button
            type="button"
            data-testid="download-pi5-kit-btn"
            disabled={downloadingTarget !== null}
            onClick={async () => {
              setDownloadingTarget('kit');
              setDownloadNotice('Downloading Pi 5 Standalone Framework Kit (.zip) via verified chunked transfer...');
              const res = await downloadFromEndpoint(
                '/api/pi5-standalone/sea-kit',
                'PlatyPi-Pi5-Standalone-Framework.zip',
                {
                  onProgress: ({ percent }) => {
                    setDownloadNotice(`Downloading PlatyPi-Pi5-Standalone-Framework.zip (${percent}%)...`);
                  },
                }
              );
              setDownloadingTarget(null);
              if (res.ok) {
                const size = formatDownloadSize(res.bytes);
                setDownloadNotice(
                  `Verified ${res.filename}${size ? ` (${size})` : ''} — includes Node 22 ARM64 SEA builder and systemd service.`
                );
              } else {
                setDownloadNotice(res.error);
              }
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#17202B] hover:bg-[#202C3B] border border-[#2C3A4C] text-[#E2E8F0] transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
          >
            <Package className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" aria-hidden="true" />
            <span>{downloadingTarget === 'kit' ? 'Downloading...' : 'Standalone Kit (.zip)'}</span>
          </button>

          {onOpenPi5Studio && (
            <button
              type="button"
              onClick={onOpenPi5Studio}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#0E141B] hover:bg-[#17202B] border border-[#24303D] text-[#CBD5E1] transition-colors whitespace-nowrap"
            >
              <HardDrive className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" aria-hidden="true" />
              <span>Pi 5 OS Studio</span>
            </button>
          )}

          {onOpenToolsHub && (
            <button
              type="button"
              data-testid="open-tools-a11y-hub-btn"
              onClick={() => onOpenToolsHub('tools')}
              title="Open All PlatyPiOS Tools & Accessibility Center (Ctrl+K / Alt+A)"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0E141B] hover:bg-[#17202B] border border-[#2B3D4F] text-[#5EEAD4] transition-colors whitespace-nowrap"
            >
              <Accessibility className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>All Tools &amp; A11y</span>
            </button>
          )}
        </div>
      </div>

      {downloadNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#0E141B] border border-[#24303D] text-xs text-[#CBD5E1]"
        >
          <span className="font-mono text-[#5EEAD4]">{downloadNotice}</span>
          <button
            type="button"
            onClick={() => setDownloadNotice('')}
            className="text-[#94A3B8] hover:text-white shrink-0 font-medium"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Pi 5 Hardware Telemetry KPI Strip + Runtime Profile Bar */}
      <div className="bg-[#11161D] border border-[#24303D] rounded-xl overflow-hidden">
        <div
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#222D3A]"
          data-testid="pi5-telemetry-kpi-grid"
        >
          {/* KPI 1: Target Runtime */}
          <div className="p-4 space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                Target Runtime
              </span>
              <span className="font-mono uppercase text-[10px] text-[#64748B]">
                {telemetryStatus === 'live' ? 'Live Host' : telemetryStatus === 'loading' ? 'Syncing' : 'Offline'}
              </span>
            </div>
            <p className="text-sm font-semibold text-[#F8FAFC] truncate" title={telemetry?.boardModel}>
              {telemetry ? telemetry.boardModel : 'Sampling Pi 5 / Host...'}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-[#8A9DB2] truncate">
              {telemetry
                ? `${telemetry.arch} · ${telemetry.cpuCores} cores · up ${formatUptimeShort(telemetry.uptimeSec)}`
                : 'ARM64 standalone runtime'}
            </p>
          </div>

          {/* KPI 2: CPU & Thermal */}
          <div className="p-4 space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
                CPU &amp; Memory
              </span>
              <button
                type="button"
                onClick={() => void handleRefreshTelemetry()}
                title="Refresh host telemetry"
                className="text-[#8A9DB2] hover:text-white transition-colors"
                data-touch-exempt="true"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
            <p className="text-base font-mono font-semibold tabular-nums text-[#F8FAFC]">
              {telemetry
                ? `${telemetry.cpuLoadPercent}% CPU · ${
                    telemetry.cpuTempC !== null ? `${telemetry.cpuTempC}°C` : 'Temp N/A'
                  }`
                : '—'}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-[#8A9DB2] truncate">
              {telemetry
                ? `${telemetry.memoryUsedMb} / ${telemetry.memoryTotalMb} MB RAM (${telemetry.memoryUsagePercent}%)`
                : 'Reading /proc & /sys sensors'}
            </p>
          </div>

          {/* KPI 3: Pi 5 Avatar Render Budget */}
          <div className="p-4 space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                Avatar Render Budget
              </span>
              <span className="font-mono text-[10px] text-[#5EEAD4] tabular-nums">
                {profileSpec.nodeHeapMb} MB cap
              </span>
            </div>
            <p className="text-base font-mono font-semibold tabular-nums text-[#F8FAFC]">
              {budget.targetFps} FPS · {profileSpec.id === 'balanced' ? 'Balanced' : profileSpec.id === 'performance' ? 'Smooth' : 'Eco'}
            </p>
            <p className="text-[11px] font-mono text-[#8A9DB2] truncate">
              {budget.thermalThrottled
                ? 'Thermal guard active — throttling canvas FPS'
                : `Poll ${Math.round(profileSpec.telemetryPollMs / 1000)}s · compositor-only rings`}
            </p>
          </div>

          {/* KPI 4: Field Discoveries & Gotchi Roster */}
          <div className="p-4 space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5">
                <Monitor className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                Standalone Node Status
              </span>
              <span className="font-mono text-[10px] text-[#8A9DB2] tabular-nums">
                {COMPANION_PROFILES.length}/{COMPANION_PROFILES.length} Gotchis
              </span>
            </div>
            <p className="text-base font-mono font-semibold tabular-nums text-[#F8FAFC]">
              {capturesCount} Captures · {telemetry?.discoveriesCount ?? 0} Discoveries
            </p>
            <p className="text-[11px] font-mono text-[#8A9DB2] truncate">
              {telemetry?.bindUrls?.[0] ?? 'http://127.0.0.1:3000'}
            </p>
          </div>
        </div>

        {/* Pi 5 Frame Pacing Profile Selector & Copyable Standalone CLI */}
        <div className="px-4 py-3 bg-[#0B0F14] border-t border-[#222D3A] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-[#94A3B8] mr-1">
              Pi 5 Frame Profile
            </span>
            <div
              role="group"
              aria-label="Pi 5 Runtime Performance Profile"
              className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#11161D] border border-[#24303D] w-full sm:w-auto"
            >
              {PI5_RUNTIME_PROFILE_ORDER.map((pid) => {
                const spec = PI5_RUNTIME_PROFILES[pid];
                const isSelected = pid === pi5ProfileId;
                return (
                  <button
                    key={pid}
                    type="button"
                    data-testid={`pi5-profile-${pid}`}
                    aria-pressed={isSelected}
                    title={spec.summary}
                    onClick={() => onSelectPi5Profile(pid)}
                    className={`px-1.5 sm:px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-mono font-medium transition-colors whitespace-nowrap text-center ${
                      isSelected
                        ? 'bg-[#E65C2E] text-white'
                        : 'text-[#9FB0C3] hover:text-white hover:bg-[#19222D]'
                    }`}
                  >
                    {spec.shortLabel}
                  </button>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#9FB0C3] ml-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={kioskMode}
                onChange={(e) => setKioskMode(e.target.checked)}
                className="rounded border-[#334155] bg-[#11161D] accent-[#14B8A6]"
              />
              <span>Touch Kiosk</span>
            </label>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <code
              data-testid="pi5-launch-command"
              className="flex-1 lg:flex-initial px-2.5 py-1.5 rounded-md bg-[#11161D] border border-[#222D3A] text-[11px] font-mono text-[#5EEAD4] truncate"
            >
              {launchCommand}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyCommand()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#17202B] hover:bg-[#223041] border border-[#2A3748] text-[11px] font-medium text-[#E2E8F0] transition-colors shrink-0 whitespace-nowrap"
            >
              {copiedCmd ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#22C55E]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#94A3B8]" aria-hidden="true" />
                  <span>Copy CLI</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* All 8 Gotchis Animated Companion Carousel */}
      {(() => {
        const orderedRoster = ALL_ROSTER_COMPANION_IDS.map((id) =>
          COMPANION_PROFILES.find((p) => p.id === id)
        ).filter((p): p is NonNullable<typeof p> => Boolean(p));

        const visibleIds = orderedRoster.map((c) => c.id);
        const activeIndex = Math.max(0, visibleIds.indexOf(activeCompanion));

        const selectAndScrollCompanion = (id: CompanionId) => {
          onSelectCompanion(id);
          const track = carouselTrackRef.current;
          if (!track) return;
          window.requestAnimationFrame(() => {
            const card = track.querySelector<HTMLElement>(
              `[data-testid="select-gotchi-${id}"]`
            );
            card?.scrollIntoView({
              behavior: reducedMotion ? 'auto' : 'smooth',
              inline: 'nearest',
              block: 'nearest',
            });
          });
        };

        return (
          <div className="space-y-3" data-testid="portable-companion-carousel">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-display font-semibold text-[#F8FAFC]">
                  Companion Carousel · All {orderedRoster.length} Gotchis
                </h2>
                <p className="text-xs text-[#8A9DB2]">
                  Platygotchi, Koalagotchi &amp; Gatorgotchi plus all 5 specialists — swipe or step through every animated avatar
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className="text-xs font-mono tabular-nums text-[#9FB0C3] px-2"
                  data-testid="carousel-position-readout"
                >
                  {activeIndex + 1} / {orderedRoster.length}
                </span>
                <button
                  type="button"
                  data-testid="carousel-prev-companion"
                  aria-label="Previous companion"
                  onClick={() =>
                    selectAndScrollCompanion(
                      stepRosterCompanion(activeCompanion, 'prev', visibleIds)
                    )
                  }
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#11161D] hover:bg-[#17202B] border border-[#24303D] text-[#CBD5E1] hover:text-white transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid="carousel-next-companion"
                  aria-label="Next companion"
                  onClick={() =>
                    selectAndScrollCompanion(
                      stepRosterCompanion(activeCompanion, 'next', visibleIds)
                    )
                  }
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#11161D] hover:bg-[#17202B] border border-[#24303D] text-[#CBD5E1] hover:text-white transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div
              ref={carouselTrackRef}
              role="tablist"
              aria-label="Select active companion from 8-Gotchi carousel"
              data-testid="gotchi-selector-tablist"
              onKeyDown={(e) => {
                const currentIdx = visibleIds.indexOf(activeCompanion);
                if (currentIdx === -1) return;
                let nextIdx: number | null = null;
                if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % visibleIds.length;
                else if (e.key === 'ArrowLeft')
                  nextIdx = (currentIdx - 1 + visibleIds.length) % visibleIds.length;
                else if (e.key === 'Home') nextIdx = 0;
                else if (e.key === 'End') nextIdx = visibleIds.length - 1;
                if (nextIdx !== null) {
                  e.preventDefault();
                  const nextId = visibleIds[nextIdx];
                  selectAndScrollCompanion(nextId);
                  const nextBtn = e.currentTarget.querySelector<HTMLButtonElement>(
                    `[data-testid="select-gotchi-${nextId}"]`
                  );
                  nextBtn?.focus();
                }
              }}
              className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-2"
            >
              {orderedRoster.map((item) => {
                const selected = item.id === activeCompanion;
                const itemXp = companionXp[item.id] ?? 0;
                const itemUnlocked = unlockedStages[item.id] ?? 1;
                const itemEvolution = getEvolutionStage(item, itemXp, itemUnlocked);
                const itemVitals = vitals[item.id];
                const itemMood = deriveCompanionMood(itemVitals);
                const itemAppearance = appearances[item.id];
                const itemAction: LivingActionState = selected ? activeMotionState : 'idle';
                const toolProfile = getCompanionToolsetProfile(item.id, item.defaultTab);

                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    data-testid={`select-gotchi-${item.id}`}
                    aria-selected={selected}
                    title={`${item.name} — ${item.role} (Stage ${itemEvolution.current.stage})`}
                    onClick={() => selectAndScrollCompanion(item.id)}
                    className={`w-[84%] sm:w-[48%] lg:w-[calc((100%-1.5rem)/3)] shrink-0 snap-start text-left p-3.5 rounded-xl border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14B8A6] space-y-2.5 ${
                      selected
                        ? 'bg-[#161F2A] border-[#E65C2E]'
                        : 'bg-[#11161D] border-[#24303D] hover:bg-[#151D27] hover:border-[#35465A]'
                    }`}
                  >
                    <DynamicGotchiAvatar
                      companionId={item.id}
                      name={item.name}
                      imageSrc={itemEvolution.activeImage}
                      imageFilter={itemAppearance ? buildGotchiImageFilter(itemAppearance) : undefined}
                      mood={itemMood}
                      action={itemAction}
                      energy={itemVitals.energy}
                      happiness={itemVitals.happiness}
                      bond={itemVitals.bond}
                      stage={itemEvolution.current.stage}
                      xp={itemXp}
                      currentStageMinXp={itemEvolution.current.minXp}
                      nextStageMinXp={itemEvolution.next?.minXp ?? null}
                      cpuTempC={telemetry?.cpuTempC ?? null}
                      profileId={pi5ProfileId}
                      selected={selected}
                      size="md"
                    />

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1E2936] text-[11px] font-mono tabular-nums">
                      <span className="text-[#9FB0C3] truncate">
                        {toolProfile.domainTitle}
                      </span>
                      <span
                        className={`shrink-0 ${
                          selected ? 'text-[#FDBA74] font-semibold' : 'text-[#5EEAD4]'
                        }`}
                      >
                        {selected ? 'Active' : `${itemXp} XP`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 8-Gotchi Quick-Jump Strip */}
            <div
              className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5"
              data-testid="carousel-quick-jump-bar"
            >
              {orderedRoster.map((item, idx) => {
                const selected = item.id === activeCompanion;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`carousel-jump-${item.id}`}
                    onClick={() => selectAndScrollCompanion(item.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap truncate text-xs font-mono ${
                      selected
                        ? 'bg-[#161F2A] border-[#E65C2E] text-[#F8FAFC] font-semibold'
                        : 'bg-[#0E131A] border-[#222D3A] text-[#9FB0C3] hover:text-white hover:border-[#35465A]'
                    }`}
                  >
                    <span className="text-[10px] text-[#64748B] mr-1 tabular-nums">
                      {idx + 1}.
                    </span>
                    {item.name}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
