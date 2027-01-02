import React, { useState } from 'react';
import { CheckCircle2, Database, Lock, Sparkles, Unlock } from 'lucide-react';
import {
  type BootSplashTheme,
  type DesktopSecurityConfig,
  hashDesktopPassphrase,
  validateNewPassphrase,
} from '../utils/desktopBootSecurity';

export interface OsImageBootOptionsCardProps {
  bootConfig: DesktopSecurityConfig;
  onChange: (next: DesktopSecurityConfig) => void;
  platformLabel: string;
}

export const OsImageBootOptionsCard: React.FC<OsImageBootOptionsCardProps> = ({
  bootConfig,
  onChange,
  platformLabel,
}) => {
  const [draftPassphrase, setDraftPassphrase] = useState('');
  const [draftHint, setDraftHint] = useState(bootConfig.passwordHint || '');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [hashing, setHashing] = useState(false);

  const handleArmPassphrase = async () => {
    setFeedback(null);
    const check = validateNewPassphrase(draftPassphrase);
    if (!check.valid) {
      setFeedback({ ok: false, text: check.error || 'Enter a valid passphrase.' });
      return;
    }
    setHashing(true);
    try {
      const { hashHex, saltHex, iterations } = await hashDesktopPassphrase(draftPassphrase);
      onChange({
        ...bootConfig,
        passwordProtectEnabled: true,
        passwordHashHex: hashHex,
        passwordSaltHex: saltHex,
        passwordIterations: iterations,
        passwordHint: draftHint.trim(),
      });
      setDraftPassphrase('');
      setFeedback({
        ok: true,
        text: `Passphrase lock armed for ${platformLabel} image (salted PBKDF2 hash stored; zero plaintext).`,
      });
    } finally {
      setHashing(false);
    }
  };

  const handleDisarmPassphrase = () => {
    onChange({
      ...bootConfig,
      passwordProtectEnabled: false,
      passwordHashHex: null,
      passwordSaltHex: null,
      passwordHint: '',
    });
    setDraftPassphrase('');
    setDraftHint('');
    setFeedback({ ok: true, text: `Removed desktop password lock from ${platformLabel} image.` });
  };

  return (
    <div
      data-testid="os-image-boot-options-card"
      className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 sm:p-6 space-y-4 text-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#5EEAD4]">
            Gotchi Boot Splash &amp; Desktop Lock ({platformLabel})
          </div>
          <h3 className="text-base font-semibold text-[#F8FAFC] mt-0.5">
            Boot Screen, Passphrase &amp; Persistent Memory
          </h3>
          <p className="text-slate-400 mt-1">
            {platformLabel.toLowerCase().includes('pi 5') ? (
              <>
                Bakes <span className="font-mono text-slate-300">platypi_os/platypi-boot-emblem.png</span>,{' '}
                <span className="font-mono text-slate-300">gotchi-bootsplash.jpg</span>, and{' '}
                <span className="font-mono text-slate-300">desktop-boot.json</span> directly into your{' '}
                {platformLabel} build.
              </>
            ) : (
              <>
                Bakes <span className="font-mono text-slate-300">platypi_os/gotchi-bootsplash.jpg</span> and{' '}
                <span className="font-mono text-slate-300">desktop-boot.json</span> directly into your{' '}
                {platformLabel} build.
              </>
            )}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#090D12] border border-[#1E293B] cursor-pointer">
          <input
            type="checkbox"
            checked={bootConfig.bootSplashEnabled}
            onChange={(e) => onChange({ ...bootConfig, bootSplashEnabled: e.target.checked })}
            className="mt-0.5 accent-[#14B8A6]"
          />
          <div>
            <div className="font-semibold text-slate-100 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
              <span>Animated Gotchi Boot Splash</span>
            </div>
            <div className="text-slate-400 mt-0.5">
              Shows cyberpunk Platygotchi boot loader &amp; Plymouth splash theme on startup.
            </div>
          </div>
        </label>

        <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#090D12] border border-[#1E293B] cursor-pointer">
          <input
            type="checkbox"
            checked={bootConfig.persistentMemoryEnabled}
            onChange={(e) => onChange({ ...bootConfig, persistentMemoryEnabled: e.target.checked })}
            className="mt-0.5 accent-[#14B8A6]"
          />
          <div>
            <div className="font-semibold text-slate-100 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
              <span>Optional Persistent Memory</span>
            </div>
            <div className="text-slate-400 mt-0.5">
              Uncheck to boot PlatyPi OS into Ephemeral RAM mode (no persistent saves).
            </div>
          </div>
        </label>
      </div>

      {bootConfig.bootSplashEnabled && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-slate-300 font-medium">Boot Splash Theme:</span>
          {(
            [
              ['cyber-rain', 'Cyber Rain'],
              ['holo-bill', 'Holo Bill'],
              ['arcade-grid', 'Arcade Grid'],
            ] as Array<[BootSplashTheme, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onChange({ ...bootConfig, bootSplashTheme: id })}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 ${
                bootConfig.bootSplashTheme === id
                  ? 'bg-[#14B8A6] text-[#042F2E]'
                  : 'bg-[#090D12] border border-[#24303D] text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Optional Passphrase Lock */}
      <div className="pt-3 border-t border-[#1E293B] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-slate-100 flex items-center gap-1.5">
            {bootConfig.passwordProtectEnabled ? (
              <Lock className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <Unlock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            )}
            <span>
              Optional Desktop Passphrase Lock:{' '}
              {bootConfig.passwordProtectEnabled ? 'ARMED' : 'OFF (Direct Boot)'}
            </span>
          </div>
          {bootConfig.passwordProtectEnabled && (
            <button
              type="button"
              onClick={handleDisarmPassphrase}
              className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-200 hover:bg-rose-950/40 whitespace-nowrap"
            >
              Remove Image Lock
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          <input
            type="password"
            value={draftPassphrase}
            onChange={(e) => setDraftPassphrase(e.target.value)}
            placeholder="Optional desktop passphrase (min 6 chars)..."
            className="sm:col-span-5 bg-[#090D12] border border-[#24303D] rounded-lg px-3 py-2 text-slate-100 placeholder:text-slate-500"
          />
          <input
            type="text"
            value={draftHint}
            onChange={(e) => setDraftHint(e.target.value)}
            placeholder="Hint (optional)"
            className="sm:col-span-4 bg-[#090D12] border border-[#24303D] rounded-lg px-3 py-2 text-slate-100 placeholder:text-slate-500"
          />
          <button
            type="button"
            disabled={hashing || draftPassphrase.length === 0}
            onClick={() => void handleArmPassphrase()}
            className="sm:col-span-3 px-3 py-2 rounded-lg bg-[#17202B] hover:bg-[#1E293B] border border-[#24303D] font-semibold text-[#5EEAD4] disabled:opacity-45 whitespace-nowrap"
          >
            {hashing ? 'Hashing...' : bootConfig.passwordProtectEnabled ? 'Update Lock' : 'Arm Lock'}
          </button>
        </div>

        {feedback && (
          <div
            className={`flex items-center gap-2 text-[11px] ${
              feedback.ok ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {feedback.ok && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>
    </div>
  );
};
