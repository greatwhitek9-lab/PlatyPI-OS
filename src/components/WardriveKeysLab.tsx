import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Navigation,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  buildPortableWardriveEnvSnippet,
  validateWardriftCredentials,
  validateWigleCredentials,
  WardriveStatusResponse,
} from '../utils/wardriveCredentialsLogic';
import { downloadTextFile } from '../utils/browserDownload';

interface WardriveKeysLabProps {
  onOpenWardrive?: () => void;
}

const EMPTY_STATUS: WardriveStatusResponse = {
  ok: true,
  wigleConfigured: false,
  wigleApiName: '',
  wigleTokenHint: '',
  wigleSource: 'none',
  wardriftConfigured: false,
  wardriftName: '',
  wardriftUrlHost: '',
  wardriftKeyHint: '',
  wardriftSource: 'none',
};

export const WardriveKeysLab: React.FC<WardriveKeysLabProps> = ({ onOpenWardrive }) => {
  const [status, setStatus] = useState<WardriveStatusResponse>(EMPTY_STATUS);
  const [loadingStatus, setLoadingStatus] = useState(true);

  // WiGLE form fields
  const [wigleApiName, setWigleApiName] = useState('');
  const [wigleApiToken, setWigleApiToken] = useState('');
  const [showWigleToken, setShowWigleToken] = useState(false);
  const [savingWigle, setSavingWigle] = useState(false);

  // Wardrift form fields
  const [wardriftName, setWardriftName] = useState('');
  const [wardriftApiUrl, setWardriftApiUrl] = useState('');
  const [wardriftApiKey, setWardriftApiKey] = useState('');
  const [showWardriftKey, setShowWardriftKey] = useState(false);
  const [savingWardrift, setSavingWardrift] = useState(false);

  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/wardrive/status');
      if (res.ok) {
        const data = (await res.json()) as WardriveStatusResponse;
        setStatus(data);
        if (data.wigleApiName) setWigleApiName((prev) => prev || data.wigleApiName);
        if (data.wardriftName) setWardriftName((prev) => prev || data.wardriftName);
      }
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Could not reach local PlatyPi credential status route.',
      });
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const handleSaveWigle = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateWigleCredentials(wigleApiName, wigleApiToken);
    if (!check.valid) {
      setFeedback({ kind: 'error', message: check.errors.join(' ') });
      return;
    }

    setSavingWigle(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/wardrive/credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'wigle',
          apiName: check.sanitized.apiName,
          apiToken: check.sanitized.apiToken,
        }),
      });
      const data = (await res.json()) as WardriveStatusResponse & {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        setFeedback({ kind: 'error', message: data.error || 'Failed to save WiGLE credentials.' });
      } else {
        setStatus(data);
        setWigleApiToken('');
        setFeedback({
          kind: 'success',
          message:
            data.message ||
            'WiGLE API Name & Token saved in server session memory. Ready for Passive Wardrive uploads.',
        });
      }
    } catch {
      setFeedback({ kind: 'error', message: 'Network error while saving WiGLE credentials.' });
    } finally {
      setSavingWigle(false);
    }
  };

  const handleSaveWardrift = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateWardriftCredentials(wardriftName, wardriftApiUrl, wardriftApiKey);
    if (!check.valid) {
      setFeedback({ kind: 'error', message: check.errors.join(' ') });
      return;
    }

    setSavingWardrift(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/wardrive/credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'wardrift',
          name: check.sanitized.name,
          apiUrl: check.sanitized.apiUrl,
          apiKey: check.sanitized.apiKey,
        }),
      });
      const data = (await res.json()) as WardriveStatusResponse & {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        setFeedback({
          kind: 'error',
          message: data.error || 'Failed to save Wardrift credentials.',
        });
      } else {
        setStatus(data);
        setWardriftApiKey('');
        setFeedback({
          kind: 'success',
          message:
            data.message ||
            'Wardrift Name, HTTPS Endpoint & API Key saved in server session memory.',
        });
      }
    } catch {
      setFeedback({ kind: 'error', message: 'Network error while saving Wardrift credentials.' });
    } finally {
      setSavingWardrift(false);
    }
  };

  const handleClearProvider = async (provider: 'wigle' | 'wardrift') => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/wardrive/credentials?provider=${provider}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as WardriveStatusResponse & { message?: string };
      if (res.ok) {
        setStatus(data);
        if (provider === 'wigle') {
          setWigleApiName(data.wigleApiName || '');
          setWigleApiToken('');
        } else {
          setWardriftName(data.wardriftName || '');
          setWardriftApiUrl('');
          setWardriftApiKey('');
        }
        setFeedback({
          kind: 'info',
          message:
            data.message ||
            `Cleared ${provider === 'wigle' ? 'WiGLE' : 'Wardrift'} session keys from server RAM.`,
        });
      }
    } catch {
      setFeedback({ kind: 'error', message: 'Could not clear session credentials.' });
    }
  };

  const handleDownloadEnvFile = () => {
    const content = buildPortableWardriveEnvSnippet({
      wigleApiName: wigleApiName || status.wigleApiName,
      wigleApiToken,
      wardriftName: wardriftName || status.wardriftName,
      wardriftApiUrl,
      wardriftApiKey,
    });
    downloadTextFile(content, 'platypi_wardrive.env', 'text/plain;charset=utf-8');
    setFeedback({
      kind: 'info',
      message:
        'Downloaded platypi_wardrive.env. Rename/merge into E:\\platypi_system\\.env on your portable USB drive to persist across reboots.',
    });
  };

  const renderSourceLabel = (source: 'runtime' | 'env' | 'none') => {
    if (source === 'runtime') return 'Active (Server Session RAM)';
    if (source === 'env') return 'Active (Local .env File)';
    return 'Not Configured';
  };

  return (
    <section
      data-testid="wardrive-keys-page"
      aria-label="WiGLE and Wardrift API Credentials"
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#222D3A] pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-mono text-[#E65C2E]">
            Server-Side Proxy Vault · Zero Browser Secret Storage · WiGLE v2 & Wardrift HTTPS
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#F8FAFC]">
            WiGLE & Wardrift API Keys and Names
          </h1>
          <p className="text-sm text-[#9FB0C3] max-w-3xl">
            Enter your WiGLE API Name &amp; Token and your Wardrift Operator Name, Endpoint URL, and API Key here. Credentials stay strictly in your local PlatyPi server memory and are never stored in browser localStorage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void fetchStatus()}
            disabled={loadingStatus}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#CBD5E1]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh Status
          </button>

          {onOpenWardrive && (
            <button
              type="button"
              onClick={onOpenWardrive}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white"
            >
              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
              Open Radar &amp; Wardrive
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          data-testid="wardrive-keys-feedback"
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedback.kind === 'success'
              ? 'bg-[#0B1C1B] border-[#14B8A6]/45 text-[#CCFBF1]'
              : feedback.kind === 'error'
                ? 'bg-[#261113] border-[#EF4444]/45 text-[#FECACA]'
                : 'bg-[#11161D] border-[#2D3B4B] text-[#CBD5E1]'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-semibold opacity-80 hover:opacity-100 whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Two-Column Credential Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Card 1: WiGLE API Credentials */}
        <form
          onSubmit={(e) => void handleSaveWigle(e)}
          data-testid="wigle-credentials-form"
          className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[#222D3A] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                  WiGLE API Credentials
                </h2>
              </div>
              <p className="text-xs text-[#9FB0C3]">
                Used for direct WiGLE v1.4 CSV uploads to <span className="font-mono text-[#CBD5E1]">api.wigle.net</span>.
              </p>
            </div>
            <span
              data-testid="wigle-status-text"
              className={`font-mono text-[11px] font-semibold px-2.5 py-1 rounded border whitespace-nowrap ${
                status.wigleConfigured
                  ? 'bg-[#0B1C1B] border-[#14B8A6]/45 text-[#4ADE80]'
                  : 'bg-[#1D150D] border-[#F59E0B]/40 text-[#F59E0B]'
              }`}
            >
              {renderSourceLabel(status.wigleSource)}
            </span>
          </div>

          {status.wigleConfigured && (
            <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#14B8A6]/35 text-xs font-mono space-y-1">
              <p className="text-[#4ADE80] inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Active WiGLE Account Ready
              </p>
              <p className="text-[#CBD5E1]">
                API Name: <span className="text-[#F8FAFC]">{status.wigleApiName}</span>
              </p>
              <p className="text-[#8A9DB2]">
                API Token: <span className="text-[#5EEAD4]">{status.wigleTokenHint}</span>
              </p>
            </div>
          )}

          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label htmlFor="wigle-api-name" className="block font-medium text-[#CBD5E1]">
                WiGLE API Name <span className="font-mono text-[#8A9DB2]">(WIGLE_API_NAME)</span>
              </label>
              <input
                id="wigle-api-name"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="e.g. AIDa1b2c3d4e5f6g7h8"
                value={wigleApiName}
                onChange={(e) => setWigleApiName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC] font-mono placeholder:text-[#5B6E82] focus:outline-none focus:border-[#14B8A6]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="wigle-api-token" className="block font-medium text-[#CBD5E1]">
                WiGLE API Token <span className="font-mono text-[#8A9DB2]">(WIGLE_API_TOKEN)</span>
              </label>
              <div className="relative">
                <input
                  id="wigle-api-token"
                  type={showWigleToken ? 'text' : 'password'}
                  autoComplete="new-password"
                  spellCheck={false}
                  placeholder={
                    status.wigleConfigured
                      ? 'Enter a new token to replace the active one'
                      : 'Paste your WiGLE API Token from wigle.net/account'
                  }
                  value={wigleApiToken}
                  onChange={(e) => setWigleApiToken(e.target.value)}
                  className="w-full pr-10 px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC] font-mono placeholder:text-[#5B6E82] focus:outline-none focus:border-[#14B8A6]"
                />
                <button
                  type="button"
                  onClick={() => setShowWigleToken((v) => !v)}
                  aria-label={showWigleToken ? 'Hide WiGLE API Token' : 'Show WiGLE API Token'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A9DB2] hover:text-white"
                >
                  {showWigleToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-[#8A9DB2]">
                Find both values at <span className="font-mono text-[#CBD5E1]">wigle.net/account</span> under &ldquo;Show my token&rdquo; (API Name + API Token).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="submit"
              disabled={savingWigle}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#061217] disabled:opacity-60"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              {savingWigle ? 'Saving WiGLE Keys...' : 'Save WiGLE Credentials'}
            </button>

            {status.wigleSource === 'runtime' && (
              <button
                type="button"
                onClick={() => void handleClearProvider('wigle')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#161E28] hover:bg-[#261619] border border-[#334155] text-[#FCA5A5]"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear WiGLE Session Keys
              </button>
            )}
          </div>
        </form>

        {/* Card 2: Wardrift API Credentials */}
        <form
          onSubmit={(e) => void handleSaveWardrift(e)}
          data-testid="wardrift-credentials-form"
          className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[#222D3A] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
                <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                  Wardrift API Credentials
                </h2>
              </div>
              <p className="text-xs text-[#9FB0C3]">
                Used for authenticated JSON telemetry uploads to your Wardrift HTTPS endpoint.
              </p>
            </div>
            <span
              data-testid="wardrift-status-text"
              className={`font-mono text-[11px] font-semibold px-2.5 py-1 rounded border whitespace-nowrap ${
                status.wardriftConfigured
                  ? 'bg-[#0B1C1B] border-[#14B8A6]/45 text-[#4ADE80]'
                  : 'bg-[#1D150D] border-[#F59E0B]/40 text-[#F59E0B]'
              }`}
            >
              {renderSourceLabel(status.wardriftSource)}
            </span>
          </div>

          {status.wardriftConfigured && (
            <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#E65C2E]/35 text-xs font-mono space-y-1">
              <p className="text-[#4ADE80] inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Active Wardrift Feed Ready
              </p>
              {status.wardriftName && (
                <p className="text-[#CBD5E1]">
                  Operator / Feed Name: <span className="text-[#F8FAFC]">{status.wardriftName}</span>
                </p>
              )}
              <p className="text-[#CBD5E1]">
                Endpoint Host: <span className="text-[#F8FAFC]">{status.wardriftUrlHost}</span>
              </p>
              <p className="text-[#8A9DB2]">
                API Key: <span className="text-[#FDBA74]">{status.wardriftKeyHint}</span>
              </p>
            </div>
          )}

          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label htmlFor="wardrift-name" className="block font-medium text-[#CBD5E1]">
                Wardrift Operator / Feed Name{' '}
                <span className="font-mono text-[#8A9DB2]">(WARDRIFT_NAME)</span>
              </label>
              <input
                id="wardrift-name"
                type="text"
                autoComplete="off"
                placeholder="e.g. OutbackScout-01 or your Wardrift account name"
                value={wardriftName}
                onChange={(e) => setWardriftName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC] font-mono placeholder:text-[#5B6E82] focus:outline-none focus:border-[#E65C2E]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="wardrift-api-url" className="block font-medium text-[#CBD5E1]">
                Wardrift Public HTTPS Endpoint{' '}
                <span className="font-mono text-[#8A9DB2]">(WARDRIFT_API_URL)</span>
              </label>
              <input
                id="wardrift-api-url"
                type="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://api.wardrift.example.com/v1/upload"
                value={wardriftApiUrl}
                onChange={(e) => setWardriftApiUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC] font-mono placeholder:text-[#5B6E82] focus:outline-none focus:border-[#E65C2E]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="wardrift-api-key" className="block font-medium text-[#CBD5E1]">
                Wardrift API Key <span className="font-mono text-[#8A9DB2]">(WARDRIFT_API_KEY)</span>
              </label>
              <div className="relative">
                <input
                  id="wardrift-api-key"
                  type={showWardriftKey ? 'text' : 'password'}
                  autoComplete="new-password"
                  spellCheck={false}
                  placeholder={
                    status.wardriftConfigured
                      ? 'Enter a new key to replace the active one'
                      : 'Paste your Wardrift Bearer API Key'
                  }
                  value={wardriftApiKey}
                  onChange={(e) => setWardriftApiKey(e.target.value)}
                  className="w-full pr-10 px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC] font-mono placeholder:text-[#5B6E82] focus:outline-none focus:border-[#E65C2E]"
                />
                <button
                  type="button"
                  onClick={() => setShowWardriftKey((v) => !v)}
                  aria-label={showWardriftKey ? 'Hide Wardrift API Key' : 'Show Wardrift API Key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A9DB2] hover:text-white"
                >
                  {showWardriftKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-[#8A9DB2]">
                Only public HTTPS URLs are permitted; local or private network addresses are blocked for safety.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="submit"
              disabled={savingWardrift}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white disabled:opacity-60"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              {savingWardrift ? 'Saving Wardrift Keys...' : 'Save Wardrift Credentials'}
            </button>

            {status.wardriftSource === 'runtime' && (
              <button
                type="button"
                onClick={() => void handleClearProvider('wardrift')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#161E28] hover:bg-[#261619] border border-[#334155] text-[#FCA5A5]"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear Wardrift Session Keys
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Portable USB Persistence Helper */}
      <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-sm font-display font-semibold text-[#F8FAFC]">
            Want Keys to Persist Across Portable USB Reboots?
          </h2>
          <p className="text-xs text-[#9FB0C3]">
            Credentials saved above live strictly in server RAM for this session so secrets are never written to browser storage. For permanent offline USB portability, export a ready-to-use <span className="font-mono text-[#CBD5E1]">.env</span> file and save it inside <span className="font-mono text-[#CBD5E1]">E:\platypi_system\.env</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadEnvFile}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#5EEAD4] whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Download Portable .env Template
        </button>
      </div>
    </section>
  );
};
