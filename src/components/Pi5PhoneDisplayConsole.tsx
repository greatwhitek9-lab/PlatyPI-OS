import React, { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Cable,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  HardDrive,
  Loader2,
  Maximize2,
  Minimize2,
  MonitorSmartphone,
  Radar,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Sun,
  Terminal,
  Usb,
  Wifi,
  X,
} from 'lucide-react';
import {
  buildPi5ConnectionStatusSummary,
  type PhoneLinkMode,
  type Pi5OnlinePresence,
  type Pi5SshLinkConfig,
} from '../utils/pi5SshLinkEngine';
import {
  buildHeadlessPi5Commands,
  buildTermuxHeadlessSetupScript,
  HEADLESS_LAB_SHORTCUTS,
  HEADLESS_PI5_CHECKLIST,
  HEADLESS_TRANSPORT_PRESETS,
  PHONE_DISPLAY_PROFILES,
  resolveLivePi5ScreenAvailability,
  type AdaptivePi5PollPlan,
  type HeadlessLabShortcut,
  type PhoneDisplayProfileId,
} from '../utils/pi5PhoneDisplayEngine';

export interface Pi5PhoneDisplayConsoleProps {
  open: boolean;
  mode: PhoneLinkMode;
  config: Pi5SshLinkConfig;
  presence: Pi5OnlinePresence | null;
  isProbing: boolean;
  effectiveScale: number;
  touchModeActive: boolean;
  wakeLockActive: boolean;
  wakeLockSupported: boolean;
  wakeLockNote: string | null;
  adaptivePollPlan: AdaptivePi5PollPlan;
  onClose: () => void;
  onUpdateConfig: (next: Partial<Pi5SshLinkConfig>) => void;
  onScanNow: () => void;
  onSelectLabTab: (tab: HeadlessLabShortcut['id']) => void;
  onApplyTouchSize: (size: '5in' | '7in' | 'auto') => void;
  onEnableTouchMode: () => void;
  onOpenScreenFitModal: () => void;
  onOpenSshLinkModal: () => void;
  onToggleWakeLock: () => void;
  onLaunchLiveTakeover?: (url: string, hostLabel: string) => void;
}

const LAB_ICON_MAP: Record<HeadlessLabShortcut['id'], React.FC<{ className?: string }>> = {
  terminal: Terminal,
  radar: Radar,
  hardware: Usb,
  drivers: Cpu,
  defense: Shield,
  'flash-drive': HardDrive,
};

/**
 * Clean inline SVG schematic for zero-HDMI first boot and USB-C / Hotspot / LAN wiring.
 */
const HeadlessWiringDiagram: React.FC<{ activeHost: string }> = ({ activeHost }) => {
  const isUsbC = activeHost === '10.55.0.1';
  const isHotspot = activeHost === '10.42.0.1';
  const isLan = !isUsbC && !isHotspot;

  return (
    <div
      data-testid="pi5-wiring-diagram"
      className="rounded-lg bg-[#070A0F] border border-[#1E293B] p-2.5 overflow-hidden"
    >
      <svg
        viewBox="0 0 460 116"
        role="img"
        aria-label="Visual wiring diagram showing power to Raspberry Pi 5 and phone link over USB-C Direct, Wi-Fi Hotspot, or LAN"
        className="w-full h-auto block"
      >
        {/* Power Supply */}
        <rect x="8" y="34" width="84" height="48" rx="8" fill="#11161D" stroke="#334155" strokeWidth="1.5" />
        <text x="50" y="54" textAnchor="middle" fill="#F8FAFC" fontSize="10" fontWeight="700" fontFamily="monospace">
          USB-C PD
        </text>
        <text x="50" y="69" textAnchor="middle" fill="#F59E0B" fontSize="9" fontFamily="monospace">
          5V / 5A
        </text>

        {/* Power Arrow */}
        <line x1="92" y1="58" x2="128" y2="58" stroke="#F59E0B" strokeWidth="2" strokeDasharray="4 3" />
        <polygon points="128,54 136,58 128,62" fill="#F59E0B" />

        {/* Raspberry Pi 5 (No HDMI) */}
        <rect x="136" y="18" width="128" height="80" rx="10" fill="#0D191B" stroke="#14B8A6" strokeWidth="1.8" />
        <text x="200" y="42" textAnchor="middle" fill="#5EEAD4" fontSize="11" fontWeight="700" fontFamily="monospace">
          Raspberry Pi 5
        </text>
        <text x="200" y="57" textAnchor="middle" fill="#CBD5E1" fontSize="9" fontFamily="monospace">
          PlatyPi OS · SSH :22
        </text>
        <text x="200" y="72" textAnchor="middle" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
          No HDMI Needed
        </text>
        <rect x="164" y="80" width="72" height="12" rx="4" fill="#11161D" stroke="#24303D" />
        <text x="200" y="89" textAnchor="middle" fill="#38BDF8" fontSize="7.5" fontFamily="monospace">
          microSD / NVMe
        </text>

        {/* 3 Link Paths */}
        <line
          x1="264"
          y1="34"
          x2="348"
          y2="34"
          stroke={isUsbC ? '#14B8A6' : '#334155'}
          strokeWidth={isUsbC ? 2.8 : 1.3}
        />
        <text x="306" y="28" textAnchor="middle" fill={isUsbC ? '#5EEAD4' : '#64748B'} fontSize="8" fontWeight={isUsbC ? '700' : '400'} fontFamily="monospace">
          USB-C 10.55.0.1
        </text>

        <line
          x1="264"
          y1="58"
          x2="348"
          y2="58"
          stroke={isHotspot ? '#14B8A6' : '#334155'}
          strokeWidth={isHotspot ? 2.8 : 1.3}
          strokeDasharray="4 3"
        />
        <text x="306" y="52" textAnchor="middle" fill={isHotspot ? '#5EEAD4' : '#64748B'} fontSize="8" fontWeight={isHotspot ? '700' : '400'} fontFamily="monospace">
          Wi-Fi 10.42.0.1
        </text>

        <line
          x1="264"
          y1="82"
          x2="348"
          y2="82"
          stroke={isLan ? '#14B8A6' : '#334155'}
          strokeWidth={isLan ? 2.8 : 1.3}
          strokeDasharray="2 3"
        />
        <text x="306" y="96" textAnchor="middle" fill={isLan ? '#5EEAD4' : '#64748B'} fontSize="8" fontWeight={isLan ? '700' : '400'} fontFamily="monospace">
          LAN platypi.local
        </text>

        {/* Android Phone Touchscreen */}
        <rect x="348" y="20" width="102" height="76" rx="12" fill="#11161D" stroke="#5EEAD4" strokeWidth="1.6" />
        <rect x="357" y="30" width="84" height="52" rx="4" fill="#0B2A27" stroke="#14B8A6" strokeWidth="0.9" />
        <text x="399" y="52" textAnchor="middle" fill="#5EEAD4" fontSize="9.5" fontWeight="700" fontFamily="monospace">
          Android Phone
        </text>
        <text x="399" y="66" textAnchor="middle" fill="#CBD5E1" fontSize="8" fontFamily="monospace">
          Touch Display
        </text>
        <circle cx="399" cy="89" r="2.2" fill="#64748B" />
      </svg>
    </div>
  );
};

export const Pi5PhoneDisplayConsole: React.FC<Pi5PhoneDisplayConsoleProps> = ({
  open,
  mode,
  config,
  presence,
  isProbing,
  effectiveScale,
  touchModeActive,
  wakeLockActive,
  wakeLockSupported,
  wakeLockNote,
  adaptivePollPlan,
  onClose,
  onUpdateConfig,
  onScanNow,
  onSelectLabTab,
  onApplyTouchSize,
  onEnableTouchMode,
  onOpenScreenFitModal,
  onOpenSshLinkModal,
  onToggleWakeLock,
  onLaunchLiveTakeover,
}) => {
  const [selectedProfile, setSelectedProfile] =
    useState<PhoneDisplayProfileId>('landscape-kiosk');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showChecklist, setShowChecklist] = useState(false);
  const [showTermuxScript, setShowTermuxScript] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenNote, setFullscreenNote] = useState<string | null>(null);

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  if (!open) return null;

  const activeHost = presence?.host || config.host;
  const activeSshUser = presence?.sshUser || config.sshUser;
  const activeSshPort = presence?.sshPort || config.sshPort;
  const activeHttpPort = presence?.httpPort || config.httpPort;

  const statusSummary = buildPi5ConnectionStatusSummary({
    mode,
    presence,
    isProbing,
    sshPort: activeSshPort,
  });

  const screenAvailability = resolveLivePi5ScreenAvailability({
    mode,
    presence,
    host: config.host,
    httpPort: config.httpPort,
  });

  const selectedTransport =
    HEADLESS_TRANSPORT_PRESETS.find((t) => t.host === config.host) ||
    HEADLESS_TRANSPORT_PRESETS[0];

  const activeProfile =
    PHONE_DISPLAY_PROFILES.find((p) => p.id === selectedProfile) ||
    PHONE_DISPLAY_PROFILES[0];

  const commands = buildHeadlessPi5Commands({
    host: activeHost,
    sshUser: activeSshUser,
    sshPort: activeSshPort,
    httpPort: activeHttpPort,
  });

  const termuxScript = buildTermuxHeadlessSetupScript({
    host: activeHost,
    sshUser: activeSshUser,
    sshPort: activeSshPort,
    httpPort: activeHttpPort,
  });

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const handleToggleFullscreen = async () => {
    setFullscreenNote(null);
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
        return;
      }
      if (!document.documentElement.requestFullscreen) {
        setFullscreenNote(
          'Fullscreen API is not available in this WebView. Hide browser bars or add PlatyPi to your home screen for edge-to-edge display.'
        );
        return;
      }
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } catch {
      setFullscreenNote(
        'Your browser or Android WebView blocked fullscreen. Rotate the phone or launch from the installed app icon for a full display.'
      );
    }
  };

  const handleSelectProfile = (profileId: PhoneDisplayProfileId) => {
    setSelectedProfile(profileId);
    const profile = PHONE_DISPLAY_PROFILES.find((p) => p.id === profileId);
    if (profile) {
      onApplyTouchSize(profile.recommendedTouchSize);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pi5-phone-screen-title"
      data-testid="pi5-phone-display-console"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-3"
    >
      <div className="w-full max-w-2xl md:max-w-5xl bg-[#0F141B] border border-[#24303D] rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[94dvh] flex flex-col overflow-hidden">
        {/* Compact Monitor Header */}
        <div className="px-4 py-2.5 sm:px-5 sm:py-3 bg-[#11161D] border-b border-[#24303D] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <div className="flex items-center gap-2">
              <MonitorSmartphone className="w-4 h-4 text-[#5EEAD4] shrink-0" aria-hidden="true" />
              <h2
                id="pi5-phone-screen-title"
                className="text-sm sm:text-base font-display font-bold text-[#F8FAFC] whitespace-nowrap"
              >
                Pi 5 Phone Screen
              </h2>
            </div>
            <span
              data-testid="pi5-adaptive-poll-badge"
              title={adaptivePollPlan.reason}
              className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-300 bg-[#0B0F14] border border-[#24303D] rounded px-2 py-0.5 whitespace-nowrap"
            >
              <BatteryCharging className="w-3 h-3 text-[#5EEAD4] shrink-0" aria-hidden="true" />
              <span>{adaptivePollPlan.label}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pi 5 phone screen console"
            className="min-w-[40px] min-h-[40px] rounded-xl border border-[#24303D] bg-[#0B0F14] text-slate-300 hover:text-white inline-flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Adaptive Body: Single column portrait, compact 2-column landscape monitor */}
        <div className="p-3.5 sm:p-4 overflow-y-auto overscroll-contain grid grid-cols-1 md:grid-cols-12 gap-3.5">
          {/* LEFT COLUMN: Status, Display Controls, Profile, Visual Wiring */}
          <div className="md:col-span-6 space-y-3">
            {/* Honest Live Pi 5 Status Card */}
            <div
              data-testid="pi5-phone-status-card"
              className={`p-3 rounded-xl border space-y-2 ${
                screenAvailability.canOpenLiveScreen
                  ? 'bg-[#081F1D] border-[#14B8A6]/60'
                  : statusSummary.state === 'offline-apk'
                    ? 'bg-[#1D160B] border-amber-500/40'
                    : 'bg-[#0B0F14] border-[#24303D]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    Pi 5 Connection Status
                  </div>
                  <div
                    data-testid="pi5-phone-status-headline"
                    className={`text-sm font-bold ${
                      screenAvailability.canOpenLiveScreen
                        ? 'text-[#5EEAD4]'
                        : statusSummary.state === 'offline-apk' || screenAvailability.isSimulatedPreview
                          ? 'text-amber-300'
                          : 'text-[#F8FAFC]'
                    }`}
                  >
                    {screenAvailability.statusLabel}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="pi5-phone-scan-btn"
                  disabled={isProbing}
                  onClick={onScanNow}
                  className="min-h-[38px] px-2.5 rounded-lg border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
                >
                  {isProbing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#14B8A6]" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                  )}
                  <span>Scan Pi 5</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                {screenAvailability.reason}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {screenAvailability.canOpenLiveScreen ? (
                  <>
                    {onLaunchLiveTakeover ? (
                      <button
                        type="button"
                        data-testid="pi5-launch-takeover-btn"
                        onClick={() => {
                          onLaunchLiveTakeover(
                            screenAvailability.liveScreenUrl,
                            `${activeHost}:${activeHttpPort}`
                          );
                          onClose();
                        }}
                        className="min-h-[42px] px-3.5 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Launch Full-Screen Pi 5</span>
                      </button>
                    ) : null}
                    <a
                      href={screenAvailability.liveScreenUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="pi5-open-live-screen-link"
                      className="min-h-[42px] px-3 rounded-xl border border-[#14B8A6]/60 bg-[#0B2A27] text-[#5EEAD4] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Open Tab</span>
                    </a>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenSshLinkModal}
                    className="min-h-[40px] px-3 rounded-xl border border-[#14B8A6]/50 bg-[#0B2A27] text-[#5EEAD4] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>SSH / Server URL</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="pi5-use-phone-standalone-btn"
                  onClick={onClose}
                  className="min-h-[40px] px-3 rounded-xl border border-[#334155] bg-[#11161D] text-slate-200 text-xs font-semibold"
                >
                  Phone Cockpit
                </button>
              </div>
            </div>

            {/* Touch Display Ergonomics Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <button
                type="button"
                data-testid="pi5-wakelock-toggle"
                onClick={onToggleWakeLock}
                className={`min-h-[48px] px-2.5 py-1.5 rounded-xl border text-left transition-colors ${
                  wakeLockActive
                    ? 'bg-[#0B2A27] border-[#14B8A6] text-[#5EEAD4]'
                    : 'bg-[#0B0F14] border-[#24303D] text-slate-200 hover:border-[#334155]'
                }`}
              >
                <div className="flex items-center gap-1 text-[11px] font-bold">
                  <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{wakeLockActive ? 'Awake ON' : 'Keep Awake'}</span>
                </div>
                <div className="text-[10px] font-mono text-slate-400 truncate">
                  {wakeLockSupported ? (wakeLockActive ? 'Screen on' : 'Prevent sleep') : 'No API'}
                </div>
              </button>

              <button
                type="button"
                data-testid="pi5-fullscreen-toggle"
                onClick={() => void handleToggleFullscreen()}
                className={`min-h-[48px] px-2.5 py-1.5 rounded-xl border text-left transition-colors ${
                  isFullscreen
                    ? 'bg-[#0B2A27] border-[#14B8A6] text-[#5EEAD4]'
                    : 'bg-[#0B0F14] border-[#24303D] text-slate-200 hover:border-[#334155]'
                }`}
              >
                <div className="flex items-center gap-1 text-[11px] font-bold">
                  {isFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
                </div>
                <div className="text-[10px] font-mono text-slate-400 truncate">
                  Edge-to-edge
                </div>
              </button>

              <button
                type="button"
                data-testid="pi5-open-scale-btn"
                onClick={() => {
                  onClose();
                  onOpenScreenFitModal();
                }}
                className="min-h-[48px] px-2.5 py-1.5 rounded-xl border border-[#24303D] bg-[#0B0F14] hover:border-[#334155] text-slate-200 text-left"
              >
                <div className="flex items-center gap-1 text-[11px] font-bold">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
                  <span>Fit {Math.round(effectiveScale * 100)}%</span>
                </div>
                <div className="text-[10px] font-mono text-slate-400 truncate">
                  Resize UI
                </div>
              </button>

              <button
                type="button"
                data-testid="pi5-enable-touch-dock-btn"
                onClick={onEnableTouchMode}
                className={`min-h-[48px] px-2.5 py-1.5 rounded-xl border text-left transition-colors ${
                  touchModeActive
                    ? 'bg-[#0B2A27] border-[#14B8A6] text-[#5EEAD4]'
                    : 'bg-[#0B0F14] border-[#24303D] text-slate-200 hover:border-[#334155]'
                }`}
              >
                <div className="flex items-center gap-1 text-[11px] font-bold">
                  <MonitorSmartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{touchModeActive ? 'Dock ON' : 'Touch Dock'}</span>
                </div>
                <div className="text-[10px] font-mono text-slate-400 truncate">
                  Thumb bar
                </div>
              </button>
            </div>
            {(wakeLockNote || fullscreenNote) && (
              <p className="text-[11px] text-amber-300 bg-[#1D160B] border border-amber-500/30 rounded-lg px-2.5 py-1.5">
                {wakeLockNote || fullscreenNote}
              </p>
            )}

            {/* Visual First-Boot & USB-C / Hotspot / LAN Wiring Guide */}
            <div className="p-3 rounded-xl bg-[#090D12] border border-[#1E293B] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Visual First-Boot &amp; Connection Guide
                </span>
                <span className="text-[10px] font-mono text-[#5EEAD4]">
                  {config.host}
                </span>
              </div>

              <HeadlessWiringDiagram activeHost={config.host} />

              <div className="grid grid-cols-3 gap-1.5">
                {HEADLESS_TRANSPORT_PRESETS.map((preset) => {
                  const active = config.host === preset.host;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`pi5-transport-${preset.id}`}
                      onClick={() => onUpdateConfig({ host: preset.host })}
                      className={`min-h-[44px] px-2 py-1 rounded-lg border text-left transition-colors ${
                        active
                          ? 'bg-[#0B2A27] border-[#14B8A6] text-[#5EEAD4]'
                          : 'bg-[#11161D] border-[#24303D] text-slate-200 hover:border-[#334155]'
                      }`}
                    >
                      <div className="flex items-center gap-1 text-[10px] font-bold">
                        {preset.id === 'pi5-usbgadget' ? (
                          <Cable className="w-3 h-3 shrink-0" aria-hidden="true" />
                        ) : (
                          <Wifi className="w-3 h-3 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">{preset.shortLabel}</span>
                      </div>
                      <div className="text-[9px] font-mono opacity-80 truncate">{preset.host}</div>
                    </button>
                  );
                })}
              </div>
              <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-slate-400 leading-snug">
                {selectedTransport.steps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>
          </div>

          {/* RIGHT COLUMN: Layout Profile, Quick Jump, Termux Setup Script, Commands */}
          <div className="md:col-span-6 space-y-3">
            {/* Monitor Layout Profile */}
            <div className="p-2.5 rounded-xl bg-[#090D12] border border-[#1E293B] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Phone Monitor Layout
                </span>
                <span className="text-[10px] font-mono text-[#5EEAD4]">
                  {activeProfile.recommendedScaleNote}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {PHONE_DISPLAY_PROFILES.map((profile) => {
                  const active = profile.id === selectedProfile;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      data-testid={`pi5-profile-${profile.id}`}
                      onClick={() => handleSelectProfile(profile.id)}
                      className={`min-h-[38px] px-2 py-1 rounded-lg border text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#14B8A6] border-[#14B8A6] text-[#051412]'
                          : 'bg-[#11161D] border-[#24303D] text-slate-200 hover:border-[#334155]'
                      }`}
                    >
                      {profile.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* One-Tap Quick Touch Jump Grid */}
            <div className="grid grid-cols-3 gap-1.5">
              {HEADLESS_LAB_SHORTCUTS.map((item) => {
                const Icon = LAB_ICON_MAP[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`pi5-jump-${item.id}`}
                    onClick={() => {
                      onSelectLabTab(item.id);
                      onClose();
                    }}
                    className="min-h-[48px] px-2 py-1.5 rounded-xl border border-[#24303D] bg-[#11161D] hover:border-[#14B8A6] text-left transition-colors flex items-center gap-2"
                  >
                    <Icon className="w-4 h-4 text-[#5EEAD4] shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#F8FAFC] truncate">{item.label}</div>
                      <div className="text-[9px] text-slate-400 truncate hidden sm:block">{item.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* One-Tap Copyable Termux Setup Script */}
            <div className="p-3 rounded-xl bg-[#08151A] border border-[#14B8A6]/45 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#5EEAD4]">
                    One-Tap Termux Setup Script
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Installs SSH, creates <code className="font-mono text-[#F8FAFC]">ssh platypi5</code> &amp; <code className="font-mono text-[#F8FAFC]">~/platypi-screen</code> tunnel.
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    data-testid="pi5-toggle-termux-script"
                    onClick={() => setShowTermuxScript((v) => !v)}
                    className="min-h-[36px] px-2.5 rounded-lg border border-[#334155] bg-[#11161D] text-[11px] font-mono text-slate-200"
                  >
                    {showTermuxScript ? 'Hide' : 'Preview'}
                  </button>
                  <button
                    type="button"
                    data-testid="pi5-copy-termux-script-btn"
                    onClick={() => void handleCopyText('termux-script', termuxScript)}
                    className="min-h-[36px] px-3 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    {copiedId === 'termux-script' ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedId === 'termux-script' ? 'Copied' : 'Copy Script'}</span>
                  </button>
                </div>
              </div>
              {showTermuxScript && (
                <pre
                  data-testid="pi5-termux-script-preview"
                  className="text-[10px] font-mono text-slate-200 bg-[#05080D] border border-[#24303D] rounded-lg p-2.5 overflow-x-auto max-h-40 leading-relaxed"
                >
                  {termuxScript}
                </pre>
              )}
            </div>

            {/* Compact Headless Commands */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Quick Termux / SSH Commands
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  {activeSshUser}@{activeHost}:{activeSshPort}
                </span>
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                {commands.map((cmd) => (
                  <div
                    key={cmd.id}
                    className="px-2.5 py-2 rounded-lg bg-[#090D12] border border-[#1E293B] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#F8FAFC] truncate">
                        {cmd.title}
                      </span>
                      <button
                        type="button"
                        data-testid={`pi5-copy-cmd-${cmd.id}`}
                        onClick={() => void handleCopyText(cmd.id, cmd.command)}
                        className="min-h-[30px] px-2 rounded border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-[10px] font-mono text-[#5EEAD4] inline-flex items-center gap-1 shrink-0"
                      >
                        {copiedId === cmd.id ? (
                          <Check className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{copiedId === cmd.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <div className="font-mono text-[10px] text-slate-300 bg-[#0B0F14] border border-[#24303D] rounded px-2 py-1 overflow-x-auto whitespace-nowrap">
                      {cmd.command}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* First-Time No-Screen Checklist */}
            <div className="rounded-xl bg-[#090D12] border border-[#1E293B] overflow-hidden">
              <button
                type="button"
                data-testid="pi5-headless-checklist-toggle"
                aria-expanded={showChecklist}
                onClick={() => setShowChecklist((v) => !v)}
                className="w-full min-h-[40px] px-3 py-2 flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-200 hover:bg-[#11161D]"
              >
                <span>No-Screen Pi 5 Setup Checklist</span>
                <span className="font-mono text-[10px] text-[#5EEAD4]">
                  {showChecklist ? 'Hide' : 'Show'}
                </span>
              </button>
              {showChecklist && (
                <ol className="list-decimal list-inside px-3 pb-3 pt-1.5 border-t border-[#1E293B] space-y-1 text-[11px] text-slate-300 leading-relaxed">
                  {HEADLESS_PI5_CHECKLIST.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
