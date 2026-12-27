import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Menu,
  MonitorSmartphone,
  RefreshCw,
  Sun,
  X,
} from 'lucide-react';

export interface Pi5LiveScreenTakeoverProps {
  open: boolean;
  url: string;
  hostLabel: string;
  deviceLabel?: string;
  wakeLockActive: boolean;
  onToggleWakeLock: () => void;
  onOpenConsole: () => void;
  onExit: () => void;
}

/**
 * Full-screen embedded live host touchscreen takeover with a single compact
 * floating toggle button so the phone feels like a dedicated Pi 5 or Windows PC display
 * while preserving instant escape back to the standalone phone cockpit.
 */
export const Pi5LiveScreenTakeover: React.FC<Pi5LiveScreenTakeoverProps> = ({
  open,
  url,
  hostLabel,
  deviceLabel = 'Raspberry Pi 5',
  wakeLockActive,
  onToggleWakeLock,
  onOpenConsole,
  onExit,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [showLoadHint, setShowLoadHint] = useState(false);

  useEffect(() => {
    if (!open) {
      setMenuOpen(false);
      setFrameLoaded(false);
      setShowLoadHint(false);
      return;
    }
    setFrameLoaded(false);
    setShowLoadHint(false);
    const timer = window.setTimeout(() => {
      setShowLoadHint(true);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [open, url, reloadNonce]);

  if (!open) return null;

  const iframeSrc = `${url}${url.includes('?') ? '&' : '?'}_r=${reloadNonce}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Live ${deviceLabel} screen (${hostLabel})`}
      data-testid="pi5-live-screen-takeover"
      className="fixed inset-0 z-[70] bg-[#05080D] flex flex-col overflow-hidden"
    >
      {/* Embedded Live Host Dashboard */}
      <iframe
        key={iframeSrc}
        src={iframeSrc}
        title={`PlatyPi OS Live Screen — ${deviceLabel} (${hostLabel})`}
        onLoad={() => {
          setFrameLoaded(true);
          setShowLoadHint(false);
        }}
        sandbox="allow-scripts allow-forms allow-same-origin allow-downloads allow-popups"
        allow="fullscreen"
        className="w-full h-full border-0 bg-[#05080D]"
      />

      {/* Honest fallback hint if browser blocks HTTP iframe or host is slow to reply */}
      {!frameLoaded && showLoadHint && (
        <div
          data-testid="pi5-takeover-load-hint"
          className="fixed inset-x-4 bottom-6 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md z-[72] p-4 rounded-2xl bg-[#0F141B]/95 border border-[#24303D] shadow-2xl backdrop-blur-md space-y-2.5"
        >
          <div className="text-xs font-bold text-[#F8FAFC]">
            Waiting for live {deviceLabel} display at {hostLabel}
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            If your browser blocks embedded HTTP pages inside HTTPS, open the live dashboard in a full tab or use your Termux SSH tunnel.
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3.5 rounded-xl bg-[#14B8A6] text-[#042F2E] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open Full Tab</span>
            </a>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#334155] bg-[#11161D] text-slate-200 text-xs font-semibold"
            >
              Back to Phone Cockpit
            </button>
          </div>
        </div>
      )}

      {/* Compact Floating Toggle Button (top-right, safe-area aware) */}
      <div
        style={{
          top: 'calc(env(safe-area-inset-top) + 10px)',
          right: 'calc(env(safe-area-inset-right) + 10px)',
        }}
        className="fixed z-[75] flex flex-col items-end gap-2"
      >
        <button
          type="button"
          data-testid="pi5-takeover-floating-toggle"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close Pi 5 screen controls' : 'Open Pi 5 screen controls'}
          onClick={() => setMenuOpen((v) => !v)}
          className="min-h-[42px] px-3 rounded-full bg-[#0B0F14]/88 hover:bg-[#11161D] border border-[#14B8A6]/70 text-[#5EEAD4] shadow-xl backdrop-blur-md inline-flex items-center gap-1.5 text-xs font-mono font-bold transition-colors"
        >
          <span className="w-2 h-2 rounded-full bg-[#14B8A6] shrink-0" aria-hidden="true" />
          <span className="max-w-[110px] truncate">{hostLabel}</span>
          {menuOpen ? (
            <X className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
        </button>

        {menuOpen && (
          <div
            data-testid="pi5-takeover-floating-menu"
            className="w-60 p-2 rounded-2xl bg-[#0F141B]/95 border border-[#24303D] shadow-2xl backdrop-blur-md space-y-1.5"
          >
            <div className="px-2.5 py-1.5 rounded-lg bg-[#081A18] border border-[#14B8A6]/40 text-[10px] font-mono text-[#5EEAD4]">
              Dual-Display Active · Host {deviceLabel} monitor stays live
            </div>
            <button
              type="button"
              data-testid="pi5-takeover-exit-btn"
              onClick={onExit}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] text-xs font-bold inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Return to Phone Cockpit</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setReloadNonce((n) => n + 1);
                setMenuOpen(false);
              }}
              className="w-full min-h-[40px] px-3 rounded-xl border border-[#24303D] bg-[#11161D] hover:border-[#14B8A6] text-slate-200 text-xs font-semibold inline-flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
              <span>Reload Live Screen</span>
            </button>
            <button
              type="button"
              onClick={onToggleWakeLock}
              className={`w-full min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 ${
                wakeLockActive
                  ? 'border-[#14B8A6] bg-[#0B2A27] text-[#5EEAD4]'
                  : 'border-[#24303D] bg-[#11161D] text-slate-200'
              }`}
            >
              <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{wakeLockActive ? 'Keep Awake: ON' : 'Keep Screen Awake'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenConsole();
              }}
              className="w-full min-h-[40px] px-3 rounded-xl border border-[#24303D] bg-[#11161D] hover:border-[#14B8A6] text-slate-200 text-xs font-semibold inline-flex items-center gap-2"
            >
              <MonitorSmartphone className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
              <span>Display &amp; Wiring Console</span>
            </button>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[40px] px-3 rounded-xl border border-[#24303D] bg-[#0B0F14] hover:border-[#38BDF8] text-[#38BDF8] text-xs font-semibold inline-flex items-center gap-2"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Open in Browser Tab</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
