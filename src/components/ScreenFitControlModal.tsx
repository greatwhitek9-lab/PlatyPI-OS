import React, { useEffect } from 'react';
import {
  Maximize2,
  Minimize2,
  RotateCcw,
  Sliders,
  Smartphone,
  Sparkles,
  TabletSmartphone,
  X,
  ZoomIn,
  ZoomOut,
  ShieldCheck,
} from 'lucide-react';
import {
  SCREEN_FIT_PRESETS,
  clampScale,
  formatScalePercent,
  type ScreenFitMode,
  type ScreenFitPreferences,
} from '../utils/screenFitEngine';

interface ScreenFitControlModalProps {
  open: boolean;
  onClose: () => void;
  preferences: ScreenFitPreferences;
  onUpdatePreferences: (next: ScreenFitPreferences) => void;
  effectiveScale: number;
  viewportWidth: number;
  viewportHeight: number;
  isAndroid: boolean;
  autoComputedScale: number;
}

export const ScreenFitControlModal: React.FC<ScreenFitControlModalProps> = ({
  open,
  onClose,
  preferences,
  onUpdatePreferences,
  effectiveScale,
  viewportWidth,
  viewportHeight,
  isAndroid,
  autoComputedScale,
}) => {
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

  const currentPercent = Math.round(effectiveScale * 100);
  const autoPercent = Math.round(autoComputedScale * 100);

  const handleModeChange = (mode: ScreenFitMode) => {
    onUpdatePreferences({
      ...preferences,
      mode,
    });
  };

  const handleSelectPreset = (scale: number) => {
    onUpdatePreferences({
      ...preferences,
      mode: 'custom',
      customScale: scale,
    });
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextScale = clampScale(parseFloat(e.target.value) / 100);
    onUpdatePreferences({
      ...preferences,
      mode: 'custom',
      customScale: nextScale,
    });
  };

  const handleStepZoom = (delta: number) => {
    const base = preferences.mode === 'custom' ? preferences.customScale : effectiveScale;
    const nextScale = clampScale(base + delta);
    onUpdatePreferences({
      ...preferences,
      mode: 'custom',
      customScale: nextScale,
    });
  };

  const handleResetToAuto = () => {
    onUpdatePreferences({
      mode: 'auto',
      customScale: 0.88,
      safeAreaPadding: true,
      compactGutters: true,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="screen-fit-modal-title"
      data-testid="screen-fit-control-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[#0E131A] border border-[#24303D] rounded-2xl shadow-2xl text-[#EDF2F7] p-4 sm:p-6 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#1E293B]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E65C2E]/15 border border-[#E65C2E]/40 flex items-center justify-center text-[#E65C2E]">
              <TabletSmartphone className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="screen-fit-modal-title"
                className="text-base sm:text-lg font-bold font-display text-white tracking-tight"
              >
                Screen Auto-Resize &amp; Display Scale
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Fit PlatyPi OS perfectly to your Android phone or dial in custom zoom
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="screen-fit-close-btn"
            onClick={onClose}
            aria-label="Close screen fit dialog"
            className="w-8 h-8 rounded-lg bg-[#161E28] hover:bg-[#1E293B] border border-[#334155] text-[#94A3B8] hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Real-Time Device & Viewport Telemetry Banner */}
        <div className="p-3 rounded-xl bg-[#111722] border border-[#1E293B] flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-mono font-semibold text-[#5EEAD4]">
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isAndroid ? 'Android Phone Detected' : 'Display Viewport'}
              </span>
              <span className="text-[#94A3B8]">
                · {viewportWidth} × {viewportHeight} px
              </span>
            </div>
            <p className="text-[11px] text-[#94A3B8]">
              Active layout scale:{' '}
              <strong className="text-white font-mono">{currentPercent}%</strong>
              {preferences.mode === 'auto' && (
                <span className="text-[#5EEAD4] ml-1 font-mono font-medium">
                  (Auto-computed: {autoPercent}%)
                </span>
              )}
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
              preferences.mode === 'auto'
                ? 'bg-[#0B2A27] border-[#14B8A6] text-[#5EEAD4]'
                : 'bg-[#1E293B] border-[#334155] text-[#FDBA74]'
            }`}
          >
            {preferences.mode === 'auto'
              ? '✓ Auto-Fit Active'
              : preferences.mode === 'width-lock'
                ? '⛶ Width-Locked'
                : '⚙ Manual Scale'}
          </span>
        </div>

        {/* Fit Mode Options */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-[#CBD5E1] uppercase tracking-wider block">
            Screen Fit Strategy
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {/* Auto-Fit Option */}
            <button
              type="button"
              data-testid="screen-fit-mode-auto"
              onClick={() => handleModeChange('auto')}
              className={`p-3 rounded-xl border text-left transition-all ${
                preferences.mode === 'auto'
                  ? 'bg-[#14231E] border-[#14B8A6] shadow-md shadow-[#14B8A6]/10'
                  : 'bg-[#121924] border-[#222E3E] hover:border-[#334155]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                  Auto-Fit Screen (Smart)
                </span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#14B8A6]/20 text-[#5EEAD4]">
                  Recommended
                </span>
              </div>
              <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                Automatically calculates the optimal scale for your phone so every button, card, and tab fits without horizontal scrolling.
              </p>
            </button>

            {/* Lock to Screen Width */}
            <button
              type="button"
              data-testid="screen-fit-mode-width-lock"
              onClick={() => handleModeChange('width-lock')}
              className={`p-3 rounded-xl border text-left transition-all ${
                preferences.mode === 'width-lock'
                  ? 'bg-[#261710] border-[#E65C2E] shadow-md shadow-[#E65C2E]/10'
                  : 'bg-[#121924] border-[#222E3E] hover:border-[#334155]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Maximize2 className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
                  Lock to Screen Width
                </span>
              </div>
              <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                Clamps content to 100% of phone width, dynamically adjusting card scale so side overflow is impossible.
              </p>
            </button>

            {/* Custom Manual Scale */}
            <button
              type="button"
              data-testid="screen-fit-mode-custom"
              onClick={() => handleModeChange('custom')}
              className={`p-3 rounded-xl border text-left transition-all ${
                preferences.mode === 'custom'
                  ? 'bg-[#211E13] border-[#F59E0B] shadow-md shadow-[#F59E0B]/10'
                  : 'bg-[#121924] border-[#222E3E] hover:border-[#334155]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                  Custom Manual Scale
                </span>
              </div>
              <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                Set a specific zoom percentage using the precision slider or one-tap presets below.
              </p>
            </button>

            {/* Standard 1:1 */}
            <button
              type="button"
              data-testid="screen-fit-mode-standard"
              onClick={() => handleModeChange('standard')}
              className={`p-3 rounded-xl border text-left transition-all ${
                preferences.mode === 'standard'
                  ? 'bg-[#17202C] border-[#60A5FA] shadow-md shadow-[#60A5FA]/10'
                  : 'bg-[#121924] border-[#222E3E] hover:border-[#334155]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Minimize2 className="w-3.5 h-3.5 text-[#60A5FA]" aria-hidden="true" />
                  Standard 100% (Unscaled)
                </span>
              </div>
              <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                Native 1:1 responsive layout with standard Tailwind CSS responsive breakpoints.
              </p>
            </button>
          </div>
        </div>

        {/* Live Manual Zoom Adjustment Deck */}
        <div className="p-3.5 rounded-xl bg-[#111722] border border-[#1E293B] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#CBD5E1] flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-[var(--cp-secondary)]" aria-hidden="true" />
              Adjust Scale Factor ({currentPercent}%)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="screen-fit-zoom-out"
                onClick={() => handleStepZoom(-0.05)}
                aria-label="Decrease screen scale by 5%"
                className="w-7 h-7 rounded bg-[#1A2330] hover:bg-[#243040] border border-[#2C3B4D] text-[#CBD5E1] flex items-center justify-center transition-colors"
              >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="screen-fit-zoom-in"
                onClick={() => handleStepZoom(0.05)}
                aria-label="Increase screen scale by 5%"
                className="w-7 h-7 rounded bg-[#1A2330] hover:bg-[#243040] border border-[#2C3B4D] text-[#CBD5E1] flex items-center justify-center transition-colors"
              >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Precision Slider */}
          <div className="space-y-1">
            <input
              type="range"
              min="65"
              max="135"
              step="5"
              value={currentPercent}
              onChange={handleSliderChange}
              data-testid="screen-fit-slider"
              aria-label="Screen zoom scale percentage slider"
              className="w-full h-2 bg-[#1A2330] rounded-lg appearance-none cursor-pointer accent-[#E65C2E]"
            />
            <div className="flex justify-between text-[10px] font-mono text-[#64748B]">
              <span>65% (Compact)</span>
              <span>85% (Phone)</span>
              <span>100% (Standard)</span>
              <span>135% (Large)</span>
            </div>
          </div>

          {/* Quick Presets */}
          <div className="space-y-1.5 pt-1">
            <span className="text-[11px] font-mono text-[#94A3B8]">QUICK PHONE &amp; TABLET PRESETS:</span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {SCREEN_FIT_PRESETS.map((preset) => {
                const isSelected =
                  preferences.mode === 'custom' &&
                  Math.abs(preferences.customScale - preset.scale) < 0.02;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`screen-fit-preset-${preset.id}`}
                    onClick={() => handleSelectPreset(preset.scale)}
                    className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold border text-center transition-colors ${
                      isSelected
                        ? 'bg-[#E65C2E] border-[#E65C2E] text-white shadow-sm'
                        : 'bg-[#151D28] border-[#283646] text-[#CBD5E1] hover:bg-[#1E293B] hover:text-white'
                    }`}
                    title={preset.description}
                  >
                    {formatScalePercent(preset.scale)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Safe Area & Mobile Gutter Toggles */}
        <div className="space-y-2 pt-1 border-t border-[#1E293B]">
          <span className="text-xs font-semibold text-[#CBD5E1] uppercase tracking-wider block">
            Ergonomics &amp; Inset Settings
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#111722] border border-[#1E293B] cursor-pointer hover:bg-[#151D2A] transition-colors">
              <input
                type="checkbox"
                checked={preferences.safeAreaPadding}
                onChange={(e) =>
                  onUpdatePreferences({
                    ...preferences,
                    safeAreaPadding: e.target.checked,
                  })
                }
                data-testid="screen-fit-safe-area-toggle"
                className="mt-0.5 rounded border-[#334155] bg-[#161E28] text-[#14B8A6] focus:ring-[#14B8A6]"
              />
              <div className="space-y-0.5">
                <span className="font-semibold text-white block">
                  Camera Notch &amp; Gesture Bar Insets
                </span>
                <span className="text-[11px] text-[#94A3B8] leading-tight block">
                  Protects top status bar cutout and bottom Android gesture pill from overlapping content.
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#111722] border border-[#1E293B] cursor-pointer hover:bg-[#151D2A] transition-colors">
              <input
                type="checkbox"
                checked={preferences.compactGutters}
                onChange={(e) =>
                  onUpdatePreferences({
                    ...preferences,
                    compactGutters: e.target.checked,
                  })
                }
                data-testid="screen-fit-gutters-toggle"
                className="mt-0.5 rounded border-[#334155] bg-[#161E28] text-[#14B8A6] focus:ring-[#14B8A6]"
              />
              <div className="space-y-0.5">
                <span className="font-semibold text-white block">
                  Compact Mobile Gutters
                </span>
                <span className="text-[11px] text-[#94A3B8] leading-tight block">
                  Tightens side margins on phones to 8px to maximize readable dashboard area.
                </span>
              </div>
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#1E293B]">
          <button
            type="button"
            data-testid="screen-fit-reset-btn"
            onClick={handleResetToAuto}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#CBD5E1] inline-flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset to Auto-Fit</span>
          </button>

          <button
            type="button"
            data-testid="screen-fit-done-btn"
            onClick={onClose}
            className="px-5 py-2 rounded-lg text-xs font-bold bg-[#E65C2E] hover:bg-[#D14D20] text-white shadow-md transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
