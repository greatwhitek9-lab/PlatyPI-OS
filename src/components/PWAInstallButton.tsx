import React, { useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
  onOpenAndroidPackager?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  onOpenAndroidPackager,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#14B8A6]/60 bg-[#0B1C1B] hover:bg-[#112A28] text-[#5EEAD4] transition-colors whitespace-nowrap shrink-0"
      >
        <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
        {compact ? 'Install App' : 'Install Android App'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] transition-colors whitespace-nowrap shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
          Install iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-xl bg-[#11161D] border border-[#24303D] p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-display font-bold text-[#F8FAFC]">
                  Install PlatyPi on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close iOS install instructions"
                  className="p-1 rounded text-[#9FB0C3] hover:text-[#F8FAFC]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                1. Tap the <strong className="text-[#F8FAFC]">Share</strong> button in Safari.
                <br />
                2. Scroll down and tap <strong className="text-[#F8FAFC]">Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-lg bg-[#14B8A6] py-2 text-xs font-semibold text-[#061210] hover:opacity-90"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (onOpenAndroidPackager && !compact) {
    return (
      <button
        type="button"
        onClick={onOpenAndroidPackager}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#CBD5E1] transition-colors whitespace-nowrap shrink-0"
      >
        <Smartphone className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
        Android APK Kit
      </button>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#11161D] border border-[#F59E0B]/60 px-3 py-1.5 text-xs font-medium text-[#FDE68A] shadow-lg"
    >
      <span className="h-2 w-2 rounded-full bg-[#F59E0B] animate-pulse" aria-hidden="true" />
      Offline Mode — Local workspace &amp; offline downloads active.
    </div>
  );
};
