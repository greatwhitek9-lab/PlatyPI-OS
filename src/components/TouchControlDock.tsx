import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Bug,
  ChevronLeft,
  ChevronRight,
  Delete,
  HardDriveDownload,
  Keyboard,
  Maximize2,
  Minimize2,
  MonitorSmartphone,
  Radar,
  Radio,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Usb,
  Wifi,
  X,
} from 'lucide-react';
import { COMPANION_PROFILES, type CompanionId } from '../data/seedData';
import {
  cycleOrderedItem,
  evaluateHorizontalSwipe,
  type ResolvedTouchProfile,
  type TouchDisplaySize,
} from '../utils/touchControlLogic';
import {
  CORE_WORKSPACES,
  cycleWorkspaceTab,
  getWorkspaceForTab,
  type WorkspaceId,
} from '../utils/workspaceNavigation';

export type TouchDockTab =
  | 'studio'
  | 'tools'
  | 'radar'
  | 'captures'
  | 'ble-audio'
  | 'defense'
  | 'akademia'
  | 'bounty'
  | 'arena'
  | 'tutorials'
  | 'terminal'
  | 'openwrt'
  | 'tor'
  | 'drivers'
  | 'hardware'
  | 'assistant'
  | 'api-keys'
  | 'flash-drive'
  | 'control-center'
  | 'guide';

interface TouchControlDockProps {
  activeTab: TouchDockTab;
  onSelectTab: (tab: TouchDockTab) => void;
  activeCompanion: CompanionId;
  onSelectCompanion: (id: CompanionId) => void;
  touchProfile: ResolvedTouchProfile;
  displaySizePref: TouchDisplaySize;
  onSelectDisplaySize: (size: TouchDisplaySize) => void;
  continuousWifiEnabled: boolean;
  onToggleContinuousWifi: () => void;
  onSaveToUsb: () => void;
  onDisableTouchMode: () => void;
  effectiveScale?: number;
  onOpenScreenFitModal?: () => void;
  onOpenPhoneDisplayConsole?: () => void;
}

const WORKSPACE_ICONS: Record<
  WorkspaceId,
  React.FC<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>
> = {
  cockpit: Sparkles,
  recon: Radar,
  tools: Terminal,
  defense: Shield,
  akademia: Bug,
  device: Usb,
};

const PRIMARY_DOCK_TABS = CORE_WORKSPACES.map((ws) => ({
  workspaceId: ws.id,
  id: ws.defaultTab as TouchDockTab,
  label: ws.label,
  mobileLabel: ws.mobileLabel,
  Icon: WORKSPACE_ICONS[ws.id],
}));

const OSK_ALPHA_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '.', '-'],
];

const OSK_NUM_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['/', ':', '_', '-', '.', '=', '?', '&', '@'],
  ['http://', '192.168.', 'tshark ', 'iw dev', 'lsusb'],
];

function dispatchTextToFocusedInput(action: { type: 'insert'; text: string } | { type: 'backspace' } | { type: 'enter' }): boolean {
  const el = document.activeElement;
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
    return false;
  }
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;

  if (action.type === 'enter') {
    if (el instanceof HTMLTextAreaElement) {
      const nextVal = `${el.value.slice(0, start)}\n${el.value.slice(end)}`;
      nativeSetter ? nativeSetter.call(el, nextVal) : (el.value = nextVal);
      el.setSelectionRange(start + 1, start + 1);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      el.form?.requestSubmit?.();
    }
    return true;
  }

  let nextVal = el.value;
  let nextCaret = start;
  if (action.type === 'backspace') {
    if (start !== end) {
      nextVal = el.value.slice(0, start) + el.value.slice(end);
      nextCaret = start;
    } else if (start > 0) {
      nextVal = el.value.slice(0, start - 1) + el.value.slice(end);
      nextCaret = start - 1;
    }
  } else {
    nextVal = el.value.slice(0, start) + action.text + el.value.slice(end);
    nextCaret = start + action.text.length;
  }

  nativeSetter ? nativeSetter.call(el, nextVal) : (el.value = nextVal);
  el.setSelectionRange(nextCaret, nextCaret);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

export const TouchControlDock: React.FC<TouchControlDockProps> = ({
  activeTab,
  onSelectTab,
  activeCompanion,
  onSelectCompanion,
  touchProfile,
  displaySizePref,
  onSelectDisplaySize,
  continuousWifiEnabled,
  onToggleContinuousWifi,
  onSaveToUsb,
  onDisableTouchMode,
  effectiveScale,
  onOpenScreenFitModal,
  onOpenPhoneDisplayConsole,
}) => {
  const [padOpen, setPadOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [oskSymbols, setOskSymbols] = useState(false);
  const [oskShift, setOskShift] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [oskHint, setOskHint] = useState('');
  const is5In = touchProfile.isCompactFiveInch;

  const swipeStartRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const handleDockTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY, t: Date.now() };
  };

  const handleDockTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch) return;
    const dir = evaluateHorizontalSwipe({
      startX: start.x,
      startY: start.y,
      endX: touch.clientX,
      endY: touch.clientY,
      durationMs: Date.now() - start.t,
    });
    if (dir === 'left') {
      onSelectTab(cycleWorkspaceTab(activeTab, 'next') as TouchDockTab);
    } else if (dir === 'right') {
      onSelectTab(cycleWorkspaceTab(activeTab, 'prev') as TouchDockTab);
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
  };

  const handleOskKey = (key: string) => {
    const out = !oskSymbols && oskShift && key.length === 1 ? key.toUpperCase() : key;
    const ok = dispatchTextToFocusedInput({ type: 'insert', text: out });
    if (!ok) {
      setOskHint('Tap any text box first, then type with the Pi Touch keyboard.');
    } else {
      setOskHint('');
      if (oskShift) setOskShift(false);
    }
  };

  return (
    <>
      {/* Built-in On-Screen Touch Keyboard for standalone 5" & 7" Pi Touch Display 2 (no USB keyboard required) */}
      {keyboardOpen && (
        <div
          data-testid="touch-virtual-keyboard"
          role="region"
          aria-label="Pi Touch Display 2 on-screen keyboard"
          className={`fixed inset-x-0 z-50 mx-auto max-w-3xl px-2 sm:px-3 ${
            is5In ? 'bottom-[64px]' : 'bottom-[72px]'
          }`}
        >
          <div
            className={`bg-[#0B0F14]/98 backdrop-blur-md border border-[#14B8A6]/60 rounded-xl shadow-2xl max-h-[calc(100dvh-76px)] overflow-y-auto ${
              is5In ? 'p-2 space-y-1.5' : 'p-2.5 space-y-2'
            }`}
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 text-[11px] font-mono text-[#5EEAD4]">
                <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{is5In ? 'Pi Touch 2 (5") Keyboard' : 'Pi Touch 2 Virtual Keyboard'}</span>
                {oskHint && <span className="text-[#FDBA74]">· {oskHint}</span>}
              </div>
              <button
                type="button"
                data-touch-exempt="true"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setKeyboardOpen(false)}
                className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#161E28] text-[#CBD5E1] border border-[#334155]"
              >
                Hide
              </button>
            </div>

            <div className={is5In ? 'space-y-1' : 'space-y-1.5'}>
              {(oskSymbols ? OSK_NUM_ROWS : OSK_ALPHA_ROWS).map((row, rowIdx) => (
                <div key={rowIdx} className="flex justify-center gap-1">
                  {row.map((key) => {
                    const display = !oskSymbols && oskShift && key.length === 1 ? key.toUpperCase() : key;
                    return (
                      <button
                        key={key}
                        type="button"
                        data-touch-exempt="true"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleOskKey(key)}
                        className={`flex-1 min-w-[28px] px-1.5 rounded-lg bg-[#161E28] active:bg-[#E65C2E] active:text-white border border-[#2C3A4A] font-mono font-semibold text-[#F8FAFC] select-none ${
                          is5In ? 'min-h-[40px] text-xs' : 'min-h-[44px] text-sm'
                        }`}
                      >
                        {display}
                      </button>
                    );
                  })}
                </div>
              ))}

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setOskSymbols((s) => !s)}
                  className="px-3 min-h-[44px] rounded-lg bg-[#111821] border border-[#334155] text-xs font-mono font-semibold text-[#5EEAD4]"
                >
                  {oskSymbols ? 'ABC' : '123 / CMD'}
                </button>
                {!oskSymbols && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setOskShift((s) => !s)}
                    className={`px-3 min-h-[44px] rounded-lg border text-xs font-semibold ${
                      oskShift
                        ? 'bg-[#14B8A6] text-[#051412] border-[#14B8A6]'
                        : 'bg-[#111821] text-[#CBD5E1] border-[#334155]'
                    }`}
                  >
                    Shift
                  </button>
                )}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleOskKey(' ')}
                  className="flex-1 min-h-[44px] rounded-lg bg-[#161E28] active:bg-[#1E2A38] border border-[#2C3A4A] text-xs font-semibold text-[#9FB0C3]"
                >
                  Space
                </button>
                <button
                  type="button"
                  aria-label="Backspace"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (!dispatchTextToFocusedInput({ type: 'backspace' })) {
                      setOskHint('Tap any text box first.');
                    }
                  }}
                  className="px-3.5 min-h-[44px] rounded-lg bg-[#161E28] active:bg-[#E65C2E] border border-[#334155] text-[#F8FAFC] inline-flex items-center justify-center"
                >
                  <Delete className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (!dispatchTextToFocusedInput({ type: 'enter' })) {
                      setOskHint('Tap any text box first.');
                    }
                  }}
                  className="px-4 min-h-[44px] rounded-lg bg-[#E65C2E] text-white text-xs font-bold"
                >
                  Enter
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Touch Quick-Control Drawer (5" & 7" Pi Touch 2 + Android One-Tap Deck) */}
      {padOpen && (
        <div
          data-testid="touch-quick-pad"
          role="dialog"
          aria-label="Touchscreen quick controls"
          className={`fixed inset-x-0 z-50 mx-auto max-w-2xl px-2 sm:px-3 ${
            is5In ? 'bottom-[64px]' : 'bottom-[72px]'
          }`}
        >
          <div
            className={`bg-[#0D131A]/98 backdrop-blur-md border border-[#2D3C4E] rounded-2xl shadow-2xl max-h-[calc(100dvh-76px)] overflow-y-auto ${
              is5In ? 'p-3 space-y-2.5' : 'p-4 space-y-4'
            }`}
          >
            <div className={`flex items-center justify-between gap-2 border-b border-[#222D3A] ${is5In ? 'pb-2' : 'pb-2.5'}`}>
              <div>
                <p className="text-[11px] font-mono text-[#14B8A6] uppercase tracking-wider">
                  {touchProfile.label} · Quick Control Deck
                </p>
                <h3 className="text-sm font-display font-bold text-[#F8FAFC]">
                  One-Tap Gotchi Switcher &amp; Hardware Controls
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close touch control deck"
                onClick={() => setPadOpen(false)}
                className="min-w-[44px] min-h-[44px] rounded-lg bg-[#161E28] border border-[#334155] text-[#CBD5E1] inline-flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Pi Touch Display 2 Screen Size Preset (5" High-DPI vs 7" DSI vs Auto) */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#090D12] border border-[#222D3A] rounded-xl px-2.5 py-2">
              <span className="text-[11px] font-mono text-[#9FB0C3]">DISPLAY PRESET:</span>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: '5in', label: '5" Pi Touch 2' },
                    { id: '7in', label: '7" Pi Touch 2' },
                    { id: 'auto', label: 'Auto' },
                  ] as const
                ).map((preset) => {
                  const activePreset = displaySizePref === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`touch-size-${preset.id}`}
                      data-touch-exempt="true"
                      onClick={() => onSelectDisplaySize(preset.id)}
                      className={`px-2.5 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold border transition-colors ${
                        activePreset
                          ? 'bg-[#14B8A6] border-[#14B8A6] text-[#051412]'
                          : 'bg-[#111821] border-[#2C3A4A] text-[#CBD5E1] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Android Phone & Screen Auto-Resize / Custom Scale */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#090D12] border border-[#222D3A] rounded-xl px-2.5 py-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-[#9FB0C3]">PHONE / SCREEN FIT:</span>
                {typeof effectiveScale === 'number' && (
                  <span className="text-xs font-mono font-bold text-[#5EEAD4] bg-[#0E201E] px-2 py-0.5 rounded border border-[#14B8A6]/40">
                    {Math.round(effectiveScale * 100)}%
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {onOpenPhoneDisplayConsole && (
                  <button
                    type="button"
                    data-testid="touch-open-pi5-phone-screen"
                    onClick={() => {
                      setPadOpen(false);
                      onOpenPhoneDisplayConsole();
                    }}
                    className="px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold bg-[#0B2A27] border border-[#14B8A6] text-[#5EEAD4] hover:bg-[#14B8A6]/20 transition-colors inline-flex items-center gap-1.5"
                  >
                    <MonitorSmartphone className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Pi 5 Screen</span>
                  </button>
                )}
                {onOpenScreenFitModal && (
                  <button
                    type="button"
                    data-testid="touch-open-screen-fit-modal"
                    onClick={() => {
                      setPadOpen(false);
                      onOpenScreenFitModal();
                    }}
                    className="px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold bg-[#16231F] border border-[#14B8A6]/60 text-[#5EEAD4] hover:bg-[#14B8A6]/20 transition-colors inline-flex items-center gap-1.5"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Scale &amp; Fit</span>
                  </button>
                )}
              </div>
            </div>

            {/* 7-Gotchi Large Touch Tiles */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-mono text-[#8A9DB2]">ACTIVE GOTCHI (TAP TO SWITCH)</p>
              <div className={`grid gap-1.5 sm:gap-2 ${is5In ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
                {COMPANION_PROFILES.map((c) => {
                  const selected = c.id === activeCompanion;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onSelectCompanion(c.id);
                        onSelectTab('studio');
                        setPadOpen(false);
                      }}
                      className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors ${
                        selected
                          ? 'bg-[#E65C2E] border-[#E65C2E] text-white'
                          : 'bg-[#111821] border-[#24303D] text-[#E2E8F0] hover:bg-[#192330]'
                      }`}
                    >
                      <div className="text-xs font-bold leading-tight">{c.name}</div>
                      <div className={`text-[10px] font-mono truncate ${selected ? 'text-white/85' : 'text-[#5EEAD4]'}`}>
                        {c.role}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Secondary Tabs + Hardware Controls */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                data-testid="touch-open-bug-bounty"
                onClick={() => {
                  onSelectTab('bounty');
                  setPadOpen(false);
                }}
                className="min-h-[48px] px-3 rounded-xl bg-[#291322] border border-[#F43F5E]/70 text-[#FDA4AF] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Bug className="w-4 h-4 text-[#F43F5E]" aria-hidden="true" />
                <span>Bug Bounty Hub</span>
              </button>
              <button
                type="button"
                data-testid="touch-open-pi5-flasher"
                onClick={() => {
                  onSelectTab('flash-drive');
                  setPadOpen(false);
                }}
                className="min-h-[48px] px-3 rounded-xl bg-[#26140D] border border-[#E65C2E] text-[#FDBA74] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Usb className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
                <span>Pi 5 OS &amp; Imager</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectTab('control-center');
                  setPadOpen(false);
                }}
                className="min-h-[48px] px-3 rounded-xl bg-[#0B2A27] border border-[#14B8A6] text-[#5EEAD4] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Shield className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <span>Control Center</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectTab('assistant');
                  setPadOpen(false);
                }}
                className="min-h-[48px] px-3 rounded-xl bg-[#111821] border border-[#24303D] text-[#F8FAFC] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Terminal className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <span>Script Studio</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectTab('api-keys');
                  setPadOpen(false);
                }}
                className="min-h-[48px] px-3 rounded-xl bg-[#111821] border border-[#24303D] text-[#F8FAFC] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <SlidersHorizontal className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <span>API Keys</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleContinuousWifi();
                  setPadOpen(false);
                }}
                className={`min-h-[48px] px-3 rounded-xl border font-semibold inline-flex items-center justify-center gap-1.5 ${
                  continuousWifiEnabled
                    ? 'bg-[#0B2A27] border-[#14B8A6] text-[#5EEAD4]'
                    : 'bg-[#111821] border-[#24303D] text-[#CBD5E1]'
                }`}
              >
                <Wifi className="w-4 h-4" aria-hidden="true" />
                <span>{continuousWifiEnabled ? 'Wi-Fi Scan ON' : 'Wi-Fi Scan'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveToUsb();
                  setPadOpen(false);
                }}
                className="min-h-[48px] px-3 rounded-xl bg-[#111821] border border-[#24303D] text-[#FDBA74] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <HardDriveDownload className="w-4 h-4" aria-hidden="true" />
                <span>Save USB</span>
              </button>
            </div>

            {/* Pi Touch 2 Display Utility Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#222D3A]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="touch-open-keyboard"
                  onClick={() => {
                    setPadOpen(false);
                    setKeyboardOpen((v) => !v);
                  }}
                  className="min-h-[44px] px-3.5 rounded-lg bg-[#0B1C1B] border border-[#14B8A6]/60 text-[#5EEAD4] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Keyboard className="w-4 h-4" aria-hidden="true" />
                  <span>{keyboardOpen ? 'Hide Keyboard' : 'On-Screen Keyboard'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleFullscreen()}
                  className="min-h-[44px] px-3.5 rounded-lg bg-[#161E28] border border-[#334155] text-[#EDF2F7] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                  )}
                  <span>{isFullscreen ? 'Exit Kiosk' : 'Fullscreen'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    setPadOpen(false);
                  }}
                  className="min-h-[44px] px-3 rounded-lg bg-[#161E28] border border-[#334155] text-[#EDF2F7] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <ArrowUp className="w-4 h-4" aria-hidden="true" />
                  <span>Top</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPadOpen(false);
                  setKeyboardOpen(false);
                  onDisableTouchMode();
                }}
                className="min-h-[44px] px-3 rounded-lg border border-[#334155] text-[#9FB0C3] hover:text-white text-xs font-medium"
              >
                Hide Touch Dock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Bottom Ergonomic Touch Dock (48px+ thumb targets, swipe-enabled for Pi Touch 2 & Android APK) */}
      <nav
        data-testid="touch-control-dock"
        aria-label="Touchscreen quick navigation dock"
        onTouchStart={handleDockTouchStart}
        onTouchEnd={handleDockTouchEnd}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        className="fixed inset-x-0 bottom-0 z-40 bg-[#090D12]/96 backdrop-blur-md border-t border-[#24303D]"
      >
        <div className="max-w-7xl mx-auto px-1.5 sm:px-3 py-1.5 flex items-center justify-between gap-1">
          {/* Prev Tab Touch Stepper (helpful on 7" Pi Touch 2 landscape) */}
          <button
            type="button"
            aria-label="Previous workspace"
            onClick={() => onSelectTab(cycleWorkspaceTab(activeTab, 'prev') as TouchDockTab)}
            className="hidden sm:inline-flex items-center justify-center min-w-[44px] min-h-[50px] rounded-xl bg-[#11161D] border border-[#24303D] text-[#9FB0C3] active:bg-[#1E2A38]"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          {/* 6 Primary Thumb-Sized Core Workspace Tiles */}
          <div className="flex-1 grid grid-cols-6 gap-1">
            {PRIMARY_DOCK_TABS.map(({ workspaceId, id, label, mobileLabel, Icon }) => {
              const isActive = getWorkspaceForTab(activeTab).id === workspaceId;
              return (
                <button
                  key={workspaceId}
                  type="button"
                  data-testid={`touch-dock-${id}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    onSelectTab(id);
                    setPadOpen(false);
                  }}
                  style={
                    isActive
                      ? { backgroundColor: 'var(--cp-accent)', color: 'var(--cp-accent-fg)' }
                      : undefined
                  }
                  className={`min-h-[50px] px-0.5 sm:px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 ${
                    isActive
                      ? 'font-bold'
                      : 'bg-[#11161D]/85 text-[#9FB0C3] border border-[#222D3A]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden text-[10px] leading-none whitespace-nowrap">
                    {mobileLabel}
                  </span>
                  <span className="hidden sm:inline text-[11px] leading-none whitespace-nowrap">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Touch Deck + Virtual Keyboard Trigger */}
          <button
            type="button"
            data-testid="touch-dock-pad"
            aria-expanded={padOpen}
            aria-label="Open touch quick controls and on-screen keyboard"
            onClick={() => {
              setKeyboardOpen(false);
              setPadOpen((v) => !v);
            }}
            className={`min-w-[52px] sm:min-w-[82px] min-h-[50px] px-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors ${
              padOpen || keyboardOpen
                ? 'bg-[#14B8A6] border-[#14B8A6] text-[#051412] font-bold'
                : 'bg-[#0B1C1B] border-[#14B8A6]/60 text-[#5EEAD4] font-semibold'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="text-[10px] sm:text-[11px] leading-none">Touch</span>
          </button>

          {/* Next Tab Touch Stepper */}
          <button
            type="button"
            aria-label="Next workspace"
            onClick={() => onSelectTab(cycleWorkspaceTab(activeTab, 'next') as TouchDockTab)}
            className="hidden sm:inline-flex items-center justify-center min-w-[44px] min-h-[50px] rounded-xl bg-[#11161D] border border-[#24303D] text-[#9FB0C3] active:bg-[#1E2A38]"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </nav>
    </>
  );
};
