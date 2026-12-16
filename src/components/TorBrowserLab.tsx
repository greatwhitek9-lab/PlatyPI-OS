import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Home,
  Link2,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  TOR_SECURITY_LEVELS,
  TOR_SETUP_COMMANDS,
  TOR_VERIFIED_BOOKMARKS,
  type TorBrowseMode,
  type TorSecurityLevel,
} from '../utils/torBrowserEngine';
import type { TorBrowseResponse, TorDaemonStatus } from '../utils/torProxyServer';

interface UserBookmark {
  id: string;
  title: string;
  url: string;
  mode: TorBrowseMode;
}

interface HistoryEntry {
  url: string;
  title: string;
  mode: TorBrowseMode;
  visitedAt: string;
}

const BOOKMARKS_STORAGE_KEY = 'platypi_tor_bookmarks_v1';

function loadSavedBookmarks(): UserBookmark[] {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (b) =>
          b &&
          typeof b.id === 'string' &&
          typeof b.title === 'string' &&
          typeof b.url === 'string' &&
          (b.mode === 'www' || b.mode === 'onion')
      )
      .slice(0, 30);
  } catch {
    return [];
  }
}

export const TorBrowserLab: React.FC = () => {
  const [mode, setMode] = useState<TorBrowseMode>('www');
  const [securityLevel, setSecurityLevel] = useState<TorSecurityLevel>('safer');
  const [addressInput, setAddressInput] = useState<string>('');
  const [activeView, setActiveView] = useState<'reader' | 'links' | 'audit'>('reader');

  const [daemonStatus, setDaemonStatus] = useState<TorDaemonStatus | null>(null);
  const [probingDaemon, setProbingDaemon] = useState<boolean>(true);

  const [loadingPage, setLoadingPage] = useState<boolean>(false);
  const [currentResponse, setCurrentResponse] = useState<TorBrowseResponse | null>(null);

  // Ephemeral Tor session history (cleared on "New Identity")
  const [historyStack, setHistoryStack] = useState<HistoryEntry[]>([]);
  const [historyCursor, setHistoryCursor] = useState<number>(-1);
  const [identityNonce, setIdentityNonce] = useState<number>(1);
  const [identityNotice, setIdentityNotice] = useState<string>('');

  const [userBookmarks, setUserBookmarks] = useState<UserBookmark[]>(() => loadSavedBookmarks());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const probeDaemon = useCallback(async () => {
    setProbingDaemon(true);
    try {
      const res = await fetch('/api/tor/status');
      const data = await res.json();
      if (res.ok && data?.ok && data.status) {
        setDaemonStatus(data.status as TorDaemonStatus);
      }
    } catch {
      // Keep previous status if unreachable
    } finally {
      setProbingDaemon(false);
    }
  }, []);

  useEffect(() => {
    void probeDaemon();
  }, [probeDaemon]);

  useEffect(() => {
    try {
      window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(userBookmarks));
    } catch {
      // Ignore storage quota errors
    }
  }, [userBookmarks]);

  const navigateTo = useCallback(
    async (
      targetUrl: string,
      overrideMode?: TorBrowseMode,
      options?: { pushHistory?: boolean }
    ) => {
      const trimmed = targetUrl.trim();
      if (!trimmed) return;

      const requestedMode: TorBrowseMode =
        overrideMode ?? (trimmed.toLowerCase().includes('.onion') ? 'onion' : mode);
      setMode(requestedMode);
      setAddressInput(trimmed);
      setLoadingPage(true);
      setIdentityNotice('');

      try {
        const res = await fetch('/api/tor/browse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: trimmed,
            mode: requestedMode,
            securityLevel,
          }),
        });
        const data = (await res.json()) as TorBrowseResponse;
        setCurrentResponse(data);
        if (data.finalUrl) {
          setAddressInput(data.finalUrl);
        }
        if (data.mode) {
          setMode(data.mode);
        }

        if (options?.pushHistory !== false) {
          const entry: HistoryEntry = {
            url: data.finalUrl || trimmed,
            title: data.page?.title || trimmed,
            mode: data.mode || requestedMode,
            visitedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          };
          setHistoryStack((prev) => {
            const sliced = prev.slice(0, historyCursor + 1);
            const next = [...sliced.slice(-29), entry];
            setHistoryCursor(next.length - 1);
            return next;
          });
        }
      } catch (err: unknown) {
        setCurrentResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Network request failed.',
          mode: requestedMode,
          securityLevel,
          requestedUrl: trimmed,
          finalUrl: trimmed,
          statusCode: 500,
          contentType: 'text/plain',
          transport: 'blocked',
          socksEndpoint: null,
          onionLocationHeader: null,
          hstsEnabled: false,
          cspPresent: false,
          strippedTrackers: 0,
          durationMs: 0,
        });
      } finally {
        setLoadingPage(false);
      }
    },
    [historyCursor, mode, securityLevel]
  );

  const handleAddressSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void navigateTo(addressInput, mode);
  };

  const handleGoBack = () => {
    if (historyCursor <= 0) return;
    const prevIdx = historyCursor - 1;
    const target = historyStack[prevIdx];
    if (!target) return;
    setHistoryCursor(prevIdx);
    void navigateTo(target.url, target.mode, { pushHistory: false });
  };

  const handleGoForward = () => {
    if (historyCursor < 0 || historyCursor >= historyStack.length - 1) return;
    const nextIdx = historyCursor + 1;
    const target = historyStack[nextIdx];
    if (!target) return;
    setHistoryCursor(nextIdx);
    void navigateTo(target.url, target.mode, { pushHistory: false });
  };

  const handleGoHome = () => {
    setCurrentResponse(null);
    setAddressInput('');
    setActiveView('reader');
  };

  const handleNewIdentity = () => {
    setCurrentResponse(null);
    setAddressInput('');
    setHistoryStack([]);
    setHistoryCursor(-1);
    setActiveView('reader');
    setIdentityNonce((n) => n + 1);
    setIdentityNotice('New ephemeral Tor browser session started. In-memory navigation history cleared.');
    void probeDaemon();
  };

  const handleBookmarkCurrent = () => {
    if (!currentResponse?.finalUrl) return;
    const url = currentResponse.finalUrl;
    if (userBookmarks.some((b) => b.url === url)) return;
    setUserBookmarks((prev) => [
      {
        id: `bm-${Date.now()}`,
        title: (currentResponse.page?.title || url).slice(0, 64),
        url,
        mode: currentResponse.mode,
      },
      ...prev.slice(0, 29),
    ]);
  };

  const handleRemoveBookmark = (id: string) => {
    setUserBookmarks((prev) => prev.filter((b) => b.id !== id));
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const matchingWwwMirror = useMemo(() => {
    if (!currentResponse?.requestedUrl) return null;
    const lower = currentResponse.requestedUrl.toLowerCase();
    return TOR_VERIFIED_BOOKMARKS.find(
      (b) => lower.includes(new URL(b.onionUrl).hostname.toLowerCase()) && b.wwwUrl !== b.onionUrl
    ) ?? null;
  }, [currentResponse]);

  const activeSecSpec = useMemo(
    () => TOR_SECURITY_LEVELS.find((s) => s.id === securityLevel) ?? TOR_SECURITY_LEVELS[1],
    [securityLevel]
  );

  const isCurrentBookmarked = Boolean(
    currentResponse?.finalUrl && userBookmarks.some((b) => b.url === currentResponse.finalUrl)
  );

  return (
    <div className="space-y-6" data-testid="tor-browser-lab">
      {/* Browser Top Chrome & Mode Control Bar */}
      <section className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F8FAFC] text-balance">
              PlatyPi Tor Browser
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8]">
              Switch seamlessly between clearnet <span className="font-mono text-sky-300">www.</span> browsing and{' '}
              <span className="font-mono text-violet-300">.onion</span> hidden services with zero-script sanitized reading,
              tracker stripping, and live local Tor SOCKS5 routing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Explicit WWW vs .onion Mode Switcher */}
            <div
              className="inline-flex items-center rounded-lg border border-[#243140] bg-[#070B10] p-1"
              role="group"
              aria-label="Choose WWW or Onion network mode"
            >
              <button
                type="button"
                data-testid="tor-mode-www"
                onClick={() => setMode('www')}
                aria-pressed={mode === 'www'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === 'www'
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/50'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                WWW Clearnet
              </button>
              <button
                type="button"
                data-testid="tor-mode-onion"
                onClick={() => setMode('onion')}
                aria-pressed={mode === 'onion'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === 'onion'
                    ? 'bg-violet-500/20 text-violet-200 border border-violet-400/50'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                .onion Network
              </button>
            </div>

            <button
              type="button"
              data-testid="tor-new-identity-btn"
              onClick={handleNewIdentity}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#2B3748] bg-[#131B26] text-slate-200 hover:bg-[#1B2635] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              New Identity
            </button>
          </div>
        </div>

        {/* Navigation Toolbar + Address Bar */}
        <form onSubmit={handleAddressSubmit} className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleGoBack}
              disabled={historyCursor <= 0 || loadingPage}
              aria-label="Back"
              className="p-2 rounded-lg border border-[#222D3B] bg-[#111720] text-slate-300 hover:text-white disabled:opacity-40"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleGoForward}
              disabled={historyCursor < 0 || historyCursor >= historyStack.length - 1 || loadingPage}
              aria-label="Forward"
              className="p-2 rounded-lg border border-[#222D3B] bg-[#111720] text-slate-300 hover:text-white disabled:opacity-40"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (currentResponse?.finalUrl) {
                  void navigateTo(currentResponse.finalUrl, currentResponse.mode, { pushHistory: false });
                } else {
                  void probeDaemon();
                }
              }}
              disabled={loadingPage}
              aria-label="Reload page"
              className="p-2 rounded-lg border border-[#222D3B] bg-[#111720] text-slate-300 hover:text-white disabled:opacity-40"
            >
              <RefreshCw className={`w-4 h-4 ${loadingPage ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleGoHome}
              aria-label="Tor Home"
              className="p-2 rounded-lg border border-[#222D3B] bg-[#111720] text-slate-300 hover:text-white"
            >
              <Home className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 flex items-center gap-2 rounded-lg border border-[#273344] bg-[#070B10] px-3 py-2 focus-within:border-sky-400">
            {mode === 'onion' ? (
              <ShieldCheck className="w-4 h-4 text-violet-400 shrink-0" aria-hidden="true" />
            ) : (
              <Lock className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            )}
            <span className="font-mono text-[11px] font-semibold text-slate-400 shrink-0">
              {mode === 'onion' ? 'ONION' : 'WWW'}
            </span>
            <input
              type="text"
              data-testid="tor-address-input"
              value={addressInput}
              onChange={(e) => setAddressInput(e.target.value)}
              placeholder={
                mode === 'onion'
                  ? 'Enter v3 .onion address or search DuckDuckGo Onion...'
                  : 'Enter https://www.example.com or search privately...'
              }
              aria-label="Tor browser address or search bar"
              className="flex-1 min-w-0 bg-transparent font-mono text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none"
            />
            {currentResponse?.onionLocationHeader && (
              <button
                type="button"
                onClick={() => void navigateTo(currentResponse.onionLocationHeader!, 'onion')}
                className="px-2.5 py-1 text-[11px] font-semibold rounded bg-violet-500/20 border border-violet-400/50 text-violet-200 hover:bg-violet-500/30 whitespace-nowrap shrink-0"
              >
                .onion available
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              data-testid="tor-go-btn"
              disabled={loadingPage}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-violet-500 text-white hover:bg-violet-400 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              {loadingPage ? 'Loading...' : mode === 'onion' ? 'Open .onion' : 'Browse WWW'}
            </button>

            {currentResponse?.finalUrl && (
              <button
                type="button"
                onClick={handleBookmarkCurrent}
                disabled={isCurrentBookmarked}
                title={isCurrentBookmarked ? 'Saved in Bookmarks' : 'Bookmark this page'}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-[#243140] bg-[#111720] text-slate-300 hover:text-white disabled:opacity-50 whitespace-nowrap"
              >
                <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                {isCurrentBookmarked ? 'Saved' : 'Save'}
              </button>
            )}
          </div>
        </form>

        {/* Security Shield Level Bar & Quiet Status Line */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-[#18202B] text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400 font-medium">Security Shield:</span>
            <div className="inline-flex items-center gap-1" role="group" aria-label="Tor security shield level">
              {TOR_SECURITY_LEVELS.map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  data-testid={`tor-security-${lvl.id}`}
                  onClick={() => setSecurityLevel(lvl.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                    securityLevel === lvl.id
                      ? 'border-emerald-400/60 bg-emerald-950/50 text-emerald-200'
                      : 'border-[#232F3E] bg-[#0F151D] text-slate-400 hover:text-white'
                  }`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>
            <span className="text-slate-500 hidden xl:inline">· {activeSecSpec.summary}</span>
          </div>

          <div className="font-mono text-[11px] text-slate-400 tabular-nums">
            Default Search: DuckDuckGo ({mode === 'onion' ? '.onion' : 'WWW'}) · Session #{identityNonce} ·{' '}
            {probingDaemon
              ? 'Checking Tor SOCKS5...'
              : daemonStatus?.torSocksAvailable
              ? `Tor SOCKS5 Ready (127.0.0.1:${daemonStatus.socksPort})`
              : 'Host Tor Daemon Offline (WWW HTTPS Active)'}
          </div>
        </div>

        {identityNotice && (
          <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/35 px-3 py-2 text-xs text-emerald-200">
            {identityNotice}
          </div>
        )}
      </section>

      {/* Main Split Workspace: Viewport (8 cols) + Inspector/Bookmarks/Setup (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Main Browser Viewport */}
        <section className="xl:col-span-8 rounded-xl border border-[#1E2631] bg-[#0B1017] overflow-hidden">
          {!currentResponse ? (
            /* Start Page: DuckDuckGo Standard Browser Home + Verified WWW & Onion Directory */
            <div className="p-5 sm:p-6 space-y-6">
              {/* DuckDuckGo Default Search Hero */}
              <div className="rounded-xl border border-[#1E2A38] bg-[#0F151D] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
                      DuckDuckGo Private Search · {mode === 'onion' ? 'Tor .onion Mode' : 'WWW Clearnet Mode'}
                    </h2>
                    <p className="text-xs text-[#94A3B8] mt-0.5">
                      Standard PlatyPiOS browser home. Searches route through DuckDuckGo without tracking cookies or third-party scripts.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="open-ddg-home-btn"
                    onClick={() =>
                      void navigateTo(
                        mode === 'onion'
                          ? 'https://duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion/'
                          : 'https://html.duckduckgo.com/html/',
                        mode
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    Open DuckDuckGo {mode === 'onion' ? '.onion' : 'WWW'}
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void navigateTo(addressInput || 'PlatyPiOS Linux security', mode);
                  }}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                >
                  <input
                    type="text"
                    data-testid="ddg-home-search-input"
                    value={addressInput}
                    onChange={(e) => setAddressInput(e.target.value)}
                    placeholder={
                      mode === 'onion'
                        ? 'Search privately via DuckDuckGo .onion or paste a v3 .onion URL...'
                        : 'Search privately with DuckDuckGo WWW or paste any https://www. URL...'
                    }
                    aria-label="DuckDuckGo standard search input"
                    className="flex-1 rounded-lg border border-[#283546] bg-[#070B10] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    data-testid="ddg-home-search-btn"
                    disabled={loadingPage}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                    Search DuckDuckGo
                  </button>
                </form>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                  Verified WWW &amp; Tor v3 .onion Directory
                </h3>
                <p className="text-xs sm:text-sm text-[#94A3B8]">
                  Choose whether to open any destination over standard <span className="font-mono text-sky-300">www.</span> HTTPS or
                  via its official 56-character <span className="font-mono text-violet-300">.onion</span> hidden service.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {TOR_VERIFIED_BOOKMARKS.map((site) => (
                  <article
                    key={site.id}
                    className="rounded-xl border border-[#1D2733] bg-[#0F151D] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">{site.title}</h3>
                        <span className="text-[11px] font-mono text-slate-400">{site.category}</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{site.description}</p>
                      <div className="text-[11px] font-mono text-slate-500 truncate" title={site.wwwUrl}>
                        WWW: {site.wwwUrl}
                      </div>
                      {site.onionUrl !== site.wwwUrl && (
                        <div className="text-[11px] font-mono text-violet-300/80 truncate" title={site.onionUrl}>
                          Onion: {site.onionUrl}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        data-testid={`open-www-${site.id}`}
                        onClick={() => void navigateTo(site.wwwUrl, 'www')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-sky-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 transition-colors"
                      >
                        <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                        Open WWW
                      </button>
                      {site.onionUrl !== site.wwwUrl && (
                        <button
                          type="button"
                          data-testid={`open-onion-${site.id}`}
                          onClick={() => void navigateTo(site.onionUrl, 'onion')}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25 transition-colors"
                        >
                          <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                          Open .onion
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ) : currentResponse.torOffline ? (
            /* Honest Local Tor Daemon Offline Guidance (Zero DNS Leak) */
            <div className="p-6 space-y-5" data-testid="tor-offline-notice">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1.5">
                  <h2 className="font-display text-lg font-bold text-white">
                    Local Tor Daemon Required for .onion Routing
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {currentResponse.error}
                  </p>
                  <p className="font-mono text-xs text-violet-300 break-all">
                    Target: {currentResponse.requestedUrl}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void probeDaemon()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-violet-500 text-white hover:bg-violet-400"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Re-Check Tor Daemon (9050 / 9150)
                </button>
                {matchingWwwMirror && (
                  <button
                    type="button"
                    data-testid="fallback-www-mirror-btn"
                    onClick={() => void navigateTo(matchingWwwMirror.wwwUrl, 'www')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-sky-400/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Open {matchingWwwMirror.title} Official WWW Mirror
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleGoHome}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#263344] bg-[#111822] text-slate-300 hover:text-white"
                >
                  Back to Directory
                </button>
              </div>

              <div className="border-t border-[#1C2532] pt-4 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Start Tor on Your Computer to Enable Live .onion Browsing
                </h3>
                <div className="space-y-2">
                  {TOR_SETUP_COMMANDS.map((cmd) => (
                    <div
                      key={cmd.os}
                      className="rounded-lg border border-[#1E2836] bg-[#070B10] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs font-semibold text-slate-200">{cmd.os}</div>
                        <div className="font-mono text-[11px] text-emerald-300 break-all">{cmd.install}</div>
                        <div className="font-mono text-[11px] text-sky-300 break-all">{cmd.start}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy(cmd.os, `${cmd.install}\n${cmd.start}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#283546] bg-[#131B26] text-slate-300 hover:text-white shrink-0"
                      >
                        {copiedKey === cmd.os ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedKey === cmd.os ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : !currentResponse.ok ? (
            /* Error View */
            <div className="p-6 space-y-4" data-testid="tor-error-notice">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-white">Navigation Blocked or Unreachable</h2>
                  <p className="text-sm text-rose-200">{currentResponse.error || 'Could not load requested URL.'}</p>
                  <p className="font-mono text-xs text-slate-400 break-all">
                    HTTP {currentResponse.statusCode} · {currentResponse.requestedUrl}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleGoHome}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#263344] bg-[#111822] text-slate-200 hover:text-white"
              >
                Return to Directory
              </button>
            </div>
          ) : (
            /* Sanitized Live Page Reader + Links + Headers Inspector */
            <div className="divide-y divide-[#1A222E]" data-testid="tor-page-viewport">
              <div className="px-5 py-3 bg-[#0F151E] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5" role="tablist" aria-label="Browser view mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeView === 'reader'}
                    onClick={() => setActiveView('reader')}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                      activeView === 'reader'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Sanitized Reader
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeView === 'links'}
                    onClick={() => setActiveView('links')}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                      activeView === 'links'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Links ({currentResponse.page?.links.length ?? 0})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeView === 'audit'}
                    onClick={() => setActiveView('audit')}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                      activeView === 'audit'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Privacy &amp; Headers
                  </button>
                </div>

                <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                  HTTP {currentResponse.statusCode} · {currentResponse.durationMs}ms ·{' '}
                  {currentResponse.transport === 'tor-socks5'
                    ? `Tor SOCKS5 (${currentResponse.socksEndpoint})`
                    : 'Direct Clearnet HTTPS'}
                </div>
              </div>

              {activeView === 'reader' && currentResponse.page && (
                <div className="p-5 sm:p-6 space-y-5 max-h-[640px] overflow-y-auto">
                  <header className="space-y-1.5 border-b border-[#1A222E] pb-4">
                    <div className="font-mono text-[11px] text-slate-400 break-all">
                      {currentResponse.finalUrl}
                    </div>
                    <h2 className="font-display text-xl font-bold text-white">
                      {currentResponse.page.title}
                    </h2>
                    {currentResponse.page.metaDescription && (
                      <p className="text-sm text-slate-300 leading-relaxed">
                        {currentResponse.page.metaDescription}
                      </p>
                    )}
                  </header>

                  {currentResponse.page.headings.length > 0 && (
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-semibold text-slate-400">Page Outline</h3>
                      <ul className="space-y-1 text-sm text-sky-200">
                        {currentResponse.page.headings.slice(0, 8).map((h, idx) => (
                          <li key={`${idx}-${h}`} className="font-medium">
                            · {h}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="space-y-3 text-sm text-slate-200 leading-relaxed">
                    {currentResponse.page.paragraphs.length > 0 ? (
                      currentResponse.page.paragraphs.map((p, idx) => (
                        <p key={idx} className="max-w-3xl">
                          {p}
                        </p>
                      ))
                    ) : (
                      <p className="text-slate-300 whitespace-pre-wrap">
                        {currentResponse.page.plainTextExcerpt || 'No readable text content extracted.'}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {activeView === 'links' && currentResponse.page && (
                <div className="p-5 max-h-[640px] overflow-y-auto space-y-2">
                  {currentResponse.page.links.length === 0 ? (
                    <p className="text-sm text-slate-400">No navigable HTTP/HTTPS links found on this page.</p>
                  ) : (
                    currentResponse.page.links.map((link) => (
                      <button
                        key={link.href}
                        type="button"
                        onClick={() => void navigateTo(link.href, link.isOnion ? 'onion' : 'www')}
                        className="w-full text-left rounded-lg border border-[#1C2532] bg-[#0F151D] hover:border-sky-400/50 px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-sm font-medium text-white truncate">{link.text}</div>
                          <div className="font-mono text-[11px] text-slate-400 truncate">{link.href}</div>
                        </div>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-sky-300 shrink-0">
                          <Link2 className="w-3.5 h-3.5" />
                          {link.isOnion ? '.onion' : 'WWW'}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {activeView === 'audit' && (
                <div className="p-5 space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
                    <div className="rounded-lg border border-[#1E2836] bg-[#0F151D] p-3 space-y-1">
                      <div className="text-slate-400">Transport Layer</div>
                      <div className="text-sm font-semibold text-white">
                        {currentResponse.transport === 'tor-socks5' ? 'Tor SOCKS5 Proxy' : 'Direct Clearnet HTTPS'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#1E2836] bg-[#0F151D] p-3 space-y-1">
                      <div className="text-slate-400">Client Scripts &amp; Trackers</div>
                      <div className="text-sm font-semibold text-emerald-300">
                        JS Stripped · {currentResponse.strippedTrackers} URL trackers removed
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#1E2836] bg-[#0F151D] p-3 space-y-1">
                      <div className="text-slate-400">HSTS / CSP Headers</div>
                      <div className="text-sm font-semibold text-slate-200">
                        HSTS: {currentResponse.hstsEnabled ? 'Present' : 'Missing'} · CSP:{' '}
                        {currentResponse.cspPresent ? 'Present' : 'Missing'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#1E2836] bg-[#0F151D] p-3 space-y-1">
                      <div className="text-slate-400">Onion-Location Header</div>
                      <div className="text-sm font-semibold text-violet-300 truncate">
                        {currentResponse.onionLocationHeader || 'Not advertised'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right Sidebar: Tor Daemon Status, Saved Bookmarks, Ephemeral History */}
        <aside className="xl:col-span-4 space-y-5">
          {/* Local Tor SOCKS5 Bridge Status */}
          <section className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">Tor Circuit &amp; Transport Status</h2>
              <button
                type="button"
                onClick={() => void probeDaemon()}
                disabled={probingDaemon}
                className="inline-flex items-center gap-1 text-xs text-sky-300 hover:text-white"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${probingDaemon ? 'animate-spin' : ''}`} />
                Probe
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {daemonStatus?.modeSummary || 'Probing localhost SOCKS5 ports 9050 and 9150...'}
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono pt-1">
              <div className="rounded-lg border border-[#1C2532] bg-[#0F151D] p-2.5">
                <div className="text-slate-400 text-[11px]">SOCKS5 Port</div>
                <div className="text-white font-semibold mt-0.5 tabular-nums">
                  {daemonStatus?.socksPort ? `127.0.0.1:${daemonStatus.socksPort}` : 'Offline'}
                </div>
              </div>
              <div className="rounded-lg border border-[#1C2532] bg-[#0F151D] p-2.5">
                <div className="text-slate-400 text-[11px]">Active Mode</div>
                <div className="text-white font-semibold mt-0.5">
                  {mode === 'onion' ? '.onion Strict' : 'WWW HTTPS'}
                </div>
              </div>
            </div>
          </section>

          {/* User Saved Bookmarks */}
          <section className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Saved Bookmarks</h2>
              <span className="font-mono text-xs text-slate-400 tabular-nums">{userBookmarks.length}</span>
            </div>
            {userBookmarks.length === 0 ? (
              <p className="text-xs text-slate-400">
                Browse any WWW or .onion page and click Save to pin it here.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {userBookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#1C2532] bg-[#0F151D] px-2.5 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => void navigateTo(bm.url, bm.mode)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="text-xs font-semibold text-slate-100 truncate hover:text-sky-300">
                        {bm.title}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400 truncate">{bm.url}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveBookmark(bm.id)}
                      aria-label={`Remove bookmark ${bm.title}`}
                      className="p-1 text-slate-400 hover:text-rose-300 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Ephemeral Session History */}
          <section className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Ephemeral History</h2>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {historyStack.length} visited
              </span>
            </div>
            {historyStack.length === 0 ? (
              <p className="text-xs text-slate-400">
                Cleared automatically whenever you click New Identity.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {[...historyStack].reverse().map((item, idx) => (
                  <button
                    key={`${item.url}-${idx}`}
                    type="button"
                    onClick={() => void navigateTo(item.url, item.mode, { pushHistory: false })}
                    className="w-full text-left rounded-lg border border-[#1C2532] bg-[#0F151D] hover:border-sky-400/40 px-2.5 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-200 truncate">{item.title}</div>
                      <div className="font-mono text-[10px] text-slate-400">
                        {item.mode === 'onion' ? '.onion' : 'WWW'} · {item.visitedAt}
                      </div>
                    </div>
                    <ExternalLink className="w-3 h-3 text-slate-500 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
};
