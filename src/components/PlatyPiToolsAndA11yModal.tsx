import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  ArrowUpRight,
  Check,
  Copy,
  Keyboard,
  RefreshCw,
  Search,
  ShieldCheck,
  Terminal,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import {
  buildOfflineToolsCatalogFallback,
  countEnabledPermissions,
  countToolsByWindowsSupport,
  evaluateToolPermissionReadiness,
  filterPlatyPiTools,
  getToolWindowsSupport,
  isFullToolAccessEnabled,
  normalizePlatyPiToolsCatalogResponse,
  PLATYPI_KEYBOARD_SHORTCUTS,
  PLATYPI_TOOL_CATALOG,
  PLATYPI_TOOL_CATEGORIES,
  type PlatyPiToolCategory,
  type PlatyPiToolsCatalogResponse,
  type PlatyPiToolSpec,
  type PlatyPiWindowsFilter,
  type PlatyPiWorkspaceTabId,
} from '../utils/platypiToolsAndA11y';
import {
  DEFAULT_A11Y_PREFERENCES,
  DEFAULT_PERMISSION_POLICY,
  type AccessibilityPreferences,
  type AccessibilityTextScale,
  type PermissionPolicy,
} from '../utils/securityPermissionsLogic';

export type ToolsAndA11yModalTab = 'tools' | 'accessibility';

export interface PlatyPiToolsAndA11yModalProps {
  open: boolean;
  initialTab: ToolsAndA11yModalTab;
  onClose: () => void;
  activeWorkspaceTab: PlatyPiWorkspaceTabId;
  onLaunchTool: (tool: PlatyPiToolSpec, openInTerminal?: boolean) => void;
  permissionPolicy: PermissionPolicy;
  safeMode: boolean;
  onEnableFullToolAccess: () => void;
  onUpdatePermissions: (next: PermissionPolicy) => void;
  a11yPrefs: AccessibilityPreferences;
  onUpdateA11yPrefs: (
    next:
      | AccessibilityPreferences
      | ((prev: AccessibilityPreferences) => AccessibilityPreferences)
  ) => void;
  onAnnounce?: (message: string) => void;
  onOpenScreenFitModal?: () => void;
}

const TEXT_SCALE_OPTIONS: Array<{ id: AccessibilityTextScale; label: string }> = [
  { id: 'normal', label: 'Normal · 100%' },
  { id: 'large', label: 'Large · 112.5%' },
  { id: 'xlarge', label: 'Extra Large · 125%' },
];

export const PlatyPiToolsAndA11yModal: React.FC<PlatyPiToolsAndA11yModalProps> = ({
  open,
  initialTab,
  onClose,
  activeWorkspaceTab,
  onLaunchTool,
  permissionPolicy,
  safeMode,
  onEnableFullToolAccess,
  onUpdatePermissions,
  a11yPrefs,
  onUpdateA11yPrefs,
  onAnnounce,
  onOpenScreenFitModal,
}) => {
  const [modalTab, setModalTab] = useState<ToolsAndA11yModalTab>(initialTab);
  const [query, setQuery] = useState<string>('');
  const [category, setCategory] = useState<'All' | PlatyPiToolCategory>('All');
  const [windowsFilter, setWindowsFilter] = useState<PlatyPiWindowsFilter>('all');
  const [highlightedIdx, setHighlightedIdx] = useState<number>(0);
  const [probeData, setProbeData] = useState<PlatyPiToolsCatalogResponse | null>(null);
  const [probing, setProbing] = useState<boolean>(false);
  const [probeError, setProbeError] = useState<string>('');
  const [copiedAptId, setCopiedAptId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const a11yFirstControlRef = useRef<HTMLButtonElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      setModalTab(initialTab);
      setHighlightedIdx(0);
    }
  }, [open, initialTab]);

  // Capture and restore focus cleanly on open/close
  useEffect(() => {
    if (!open) return;
    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      if (initialTab === 'tools') {
        searchInputRef.current?.focus();
      } else {
        a11yFirstControlRef.current?.focus();
      }
    }, 30);

    return () => {
      window.clearTimeout(focusTimer);
      previouslyFocusedRef.current?.focus?.();
    };
  }, [open, initialTab]);

  const fetchToolCatalogProbe = useCallback(async () => {
    setProbing(true);
    setProbeError('');
    try {
      const res = await fetch('/api/tools/catalog', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = (await res.json()) as unknown;
      const normalized = normalizePlatyPiToolsCatalogResponse(raw);
      if (normalized) {
        setProbeData(normalized);
        return;
      }
      setProbeData(buildOfflineToolsCatalogFallback('offline', 'browser'));
      setProbeError(
        'Offline / static mode active — built-in web tools remain ready and Pi 5 binaries install cleanly on host.'
      );
    } catch {
      setProbeData((prev) => prev ?? buildOfflineToolsCatalogFallback('offline', 'browser'));
      setProbeError(
        'Live host binary probe unavailable — all browser and offline tools remain accessible.'
      );
    } finally {
      setProbing(false);
    }
  }, []);

  useEffect(() => {
    if (open && !probeData && !probing) {
      void fetchToolCatalogProbe();
    }
  }, [open, probeData, probing, fetchToolCatalogProbe]);

  const winCounts = useMemo(() => countToolsByWindowsSupport(PLATYPI_TOOL_CATALOG), []);

  const filteredTools = useMemo(
    () => filterPlatyPiTools(PLATYPI_TOOL_CATALOG, query, category, 'all', windowsFilter),
    [query, category, windowsFilter]
  );

  useEffect(() => {
    setHighlightedIdx(0);
  }, [query, category, windowsFilter]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (modalTab === 'tools' && filteredTools.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setHighlightedIdx((prev) => (prev + 1) % filteredTools.length);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setHighlightedIdx((prev) => (prev - 1 + filteredTools.length) % filteredTools.length);
        } else if (
          e.key === 'Enter' &&
          document.activeElement === searchInputRef.current
        ) {
          e.preventDefault();
          const chosen = filteredTools[highlightedIdx] ?? filteredTools[0];
          if (chosen) {
            onLaunchTool(chosen, false);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, modalTab, filteredTools, highlightedIdx, onClose, onLaunchTool]);

  if (!open) return null;

  const permCounts = countEnabledPermissions(permissionPolicy);
  const fullAccessOn = isFullToolAccessEnabled(permissionPolicy, safeMode);

  const handleCopyApt = async (tool: PlatyPiToolSpec) => {
    if (tool.pi5AptPackages.length === 0) return;
    const cmd = `sudo apt update && sudo apt install -y ${tool.pi5AptPackages.join(' ')}`;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedAptId(tool.id);
      onAnnounce?.(`Copied Raspberry Pi 5 install command for ${tool.name}.`);
      window.setTimeout(() => setCopiedAptId((curr) => (curr === tool.id ? null : curr)), 1800);
    } catch {
      setCopiedAptId(null);
    }
  };

  const handleTabListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      setModalTab((prev) => (prev === 'tools' ? 'accessibility' : 'tools'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="platypi-tools-a11y-title"
        data-testid="platypi-tools-a11y-modal"
        className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-[#0F151D] border border-[#2A3748] rounded-xl overflow-hidden text-[#EDF2F7]"
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-[#222D3A] flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-[#0B0F14]">
          <div className="flex items-start justify-between gap-3 min-w-0 flex-1">
            <div className="min-w-0">
              <h2
                id="platypi-tools-a11y-title"
                className="text-base sm:text-lg font-display font-bold tracking-tight text-[#F8FAFC]"
              >
                PlatyPiOS Tool Hub &amp; Accessibility Center
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Keyboard navigation, live OS binary checks, permissions, and WCAG display settings
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Tool Hub and Accessibility dialog"
              className="md:hidden shrink-0 p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#19222D] transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center justify-between md:justify-end gap-2 shrink-0 min-w-0">
            <div
              role="tablist"
              aria-label="Tool Hub and Accessibility sections"
              onKeyDown={handleTabListKeyDown}
              className="flex flex-wrap sm:inline-flex w-full sm:w-auto items-center gap-1 p-0.5 rounded-lg bg-[#11161D] border border-[#24303D]"
            >
              <button
                type="button"
                role="tab"
                id="modal-tab-tools"
                aria-selected={modalTab === 'tools'}
                aria-controls="modal-panel-tools"
                data-testid="modal-tab-tools"
                onClick={() => setModalTab('tools')}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold transition-colors sm:whitespace-nowrap ${
                  modalTab === 'tools'
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-white'
                }`}
              >
                <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>All Tools ({PLATYPI_TOOL_CATALOG.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                id="modal-tab-accessibility"
                aria-selected={modalTab === 'accessibility'}
                aria-controls="modal-panel-accessibility"
                data-testid="modal-tab-accessibility"
                onClick={() => setModalTab('accessibility')}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold transition-colors sm:whitespace-nowrap ${
                  modalTab === 'accessibility'
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-white'
                }`}
              >
                <Accessibility className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Accessibility &amp; Keys</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Tool Hub and Accessibility dialog"
              className="hidden md:inline-flex p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#19222D] transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {modalTab === 'tools' ? (
            <div
              id="modal-panel-tools"
              role="tabpanel"
              aria-labelledby="modal-tab-tools"
              className="space-y-4"
            >
              {/* 3-Column Live Tool & Permission Readiness Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 bg-[#11161D] border border-[#24303D] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#222D3A]">
                <div className="p-3.5 space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                    <span>Host Binaries Probed</span>
                    <button
                      type="button"
                      onClick={() => void fetchToolCatalogProbe()}
                      disabled={probing}
                      aria-label="Re-probe installed OS tools"
                      className="text-[#5EEAD4] hover:text-white transition-colors"
                      data-touch-exempt="true"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${probing ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  <p
                    className="text-base font-mono font-semibold tabular-nums text-[#F8FAFC]"
                    data-testid="probed-binaries-summary"
                  >
                    {probeData?.summary
                      ? `${probeData.summary.binariesDetected ?? 0} / ${probeData.summary.binariesChecked ?? 0} Installed`
                      : probing
                        ? 'Scanning PATH…'
                        : 'Web Ready'}
                  </p>
                  <p className="text-[11px] font-mono text-[#8A9DB2]">
                    {probeData?.summary
                      ? `${probeData.platform ?? 'host'} ${probeData.arch ?? ''} · ${probeData.summary.hostReadyCount ?? 0} host-ready`
                      : 'Checking system tool binaries'}
                  </p>
                </div>

                <div className="p-3.5 space-y-1">
                  <div className="text-[11px] text-[#94A3B8]">Tool Permissions</div>
                  <p
                    className="text-base font-mono font-semibold tabular-nums text-[#F8FAFC]"
                    data-testid="permissions-enabled-summary"
                  >
                    {permCounts.enabled} / {permCounts.total} Enabled
                  </p>
                  <p className="text-[11px] font-mono text-[#8A9DB2]">
                    {safeMode
                      ? 'Safe Mode active — elevated tools paused'
                      : fullAccessOn
                        ? 'Full tool access unlocked'
                        : 'Some elevated tools require permission'}
                  </p>
                </div>

                <div className="p-3.5 flex flex-col justify-center gap-2">
                  {!fullAccessOn ? (
                    <button
                      type="button"
                      data-testid="enable-full-tool-access-btn"
                      onClick={onEnableFullToolAccess}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#051210] transition-colors whitespace-nowrap"
                    >
                      <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Enable Full Tool Access (6/6)</span>
                    </button>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#34D399]">
                        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                        Full Access Active
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdatePermissions(DEFAULT_PERMISSION_POLICY);
                          onAnnounce?.('Restored strict default permission policy.');
                        }}
                        className="text-[11px] font-medium text-[#94A3B8] hover:text-white underline"
                      >
                        Strict Defaults
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {probeError && (
                <p role="status" className="text-xs font-mono text-[#FBBF24]">
                  {probeError}
                </p>
              )}

              {/* Search & Category Filter */}
              <div className="space-y-2.5">
                <div className="relative">
                  <label htmlFor="platypi-tool-search" className="sr-only">
                    Search all PlatyPiOS tools, workspaces, or binaries
                  </label>
                  <Search
                    className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="platypi-tool-search"
                    ref={searchInputRef}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search PlatyPi titles or Kali tools (e.g. sqlmap, nikto, ghidra, volatility, dingo, billabong)…"
                    data-testid="tool-launcher-search"
                    className="w-full pl-9 pr-4 py-2.5 rounded-lg bg-[#0B0F14] border border-[#2A3748] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus-visible:outline-2 focus-visible:outline-[#14B8A6]"
                  />
                </div>

                <div
                  role="group"
                  aria-label="Filter tools by Windows compatibility"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <span className="text-[11px] font-medium text-[#94A3B8] mr-1">Windows:</span>
                  {(
                    [
                      ['all', `All OS (${winCounts.all})`],
                      ['native', `Works on Windows (${winCounts.worksOnWindows})`],
                      ['windows-only', `Windows Only (${winCounts.windowsOnly})`],
                      ['wsl-or-pi5', `WSL2 / Pi 5 (${winCounts.wslOrPi5})`],
                      ['linux-only', `Linux Only (${winCounts.linuxOnly})`],
                    ] as const
                  ).map(([id, label]) => {
                    const active = windowsFilter === id;
                    const activeClass =
                      id === 'windows-only'
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400'
                        : id === 'native'
                          ? 'bg-sky-500/20 text-sky-200 border border-sky-400'
                          : id === 'wsl-or-pi5'
                            ? 'bg-amber-500/15 text-amber-200 border border-amber-400/70'
                            : id === 'linux-only'
                              ? 'bg-rose-500/15 text-rose-200 border border-rose-400/70'
                              : 'bg-[#0F2429] text-[#5EEAD4] border border-[#14B8A6]';
                    return (
                      <button
                        key={id}
                        type="button"
                        data-testid={`modal-windows-filter-${id}`}
                        aria-pressed={active}
                        onClick={() => setWindowsFilter(id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                          active
                            ? activeClass
                            : 'bg-[#11161D] text-[#9FB0C3] border border-[#222D3A] hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div
                  role="group"
                  aria-label="Filter tools by category"
                  className="flex flex-wrap gap-1.5"
                >
                  {(['All', ...PLATYPI_TOOL_CATEGORIES] as const).map((cat) => {
                    const active = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setCategory(cat)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#1D2B3A] text-[#F8FAFC] border border-[#38BDF8]'
                            : 'bg-[#11161D] text-[#9FB0C3] border border-[#222D3A] hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tool Rows */}
              <div
                className="border border-[#24303D] rounded-xl divide-y divide-[#1E2936] bg-[#11161D]"
                data-testid="tool-launcher-list"
              >
                {filteredTools.length === 0 ? (
                  <div className="p-6 text-center space-y-2">
                    <p className="text-sm font-medium text-[#E2E8F0]">
                      No tools match “{query}”.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setCategory('All');
                        setWindowsFilter('all');
                      }}
                      className="text-xs font-medium text-[#5EEAD4] hover:underline"
                    >
                      Clear search and filters
                    </button>
                  </div>
                ) : (
                  filteredTools.map((tool, index) => {
                    const permState = evaluateToolPermissionReadiness(
                      tool,
                      permissionPolicy,
                      safeMode
                    );
                    const hostProbe = probeData?.toolStatus?.[tool.id];
                    const winSupport = getToolWindowsSupport(tool);
                    const isHighlighted = index === highlightedIdx;
                    const isCurrentWorkspace = activeWorkspaceTab === tool.tabId;

                    const hostStatusLabel =
                      hostProbe?.hostStatus === 'host-ready'
                        ? `Host Ready (${hostProbe.installedBinaries.join(', ')})`
                        : hostProbe?.hostStatus === 'web-ready'
                          ? 'Built-In Web Tool'
                          : hostProbe?.hostStatus === 'install-on-pi5'
                            ? 'Web Ready · Install on Pi 5'
                            : 'Ready';

                    return (
                      <div
                        key={tool.id}
                        data-testid={`tool-item-${tool.id}`}
                        data-windows-support={winSupport.tier}
                        onMouseEnter={() => setHighlightedIdx(index)}
                        className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          isHighlighted ? 'bg-[#17212E]' : 'bg-transparent'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-sm font-semibold text-[#F8FAFC]">
                              {tool.name}
                            </span>
                            <span className="text-[11px] font-mono text-[#8A9DB2]">
                              · {tool.category}
                              {tool.shortcut ? ` · ${tool.shortcut}` : ''}
                              {isCurrentWorkspace ? ' · Current View' : ''}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono leading-snug">
                            <span
                              className={
                                winSupport.tier === 'windows-only'
                                  ? 'text-emerald-300'
                                  : winSupport.tier === 'native'
                                    ? 'text-sky-300'
                                    : winSupport.tier === 'wsl-or-pi5'
                                      ? 'text-amber-300'
                                      : 'text-rose-300'
                              }
                            >
                              {winSupport.label}
                            </span>
                            <span className="text-[#8A9DB2]"> · {winSupport.note}</span>
                          </p>
                          {tool.kaliEquivalent && (
                            <p className="text-[11px] font-mono text-[#5EEAD4] leading-snug">
                              Kali Suite: {tool.kaliEquivalent}
                              {tool.kaliDomain ? ` · ${tool.kaliDomain}` : ''}
                            </p>
                          )}
                          <p className="text-xs text-[#9FB0C3] leading-relaxed">
                            {tool.summary}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono">
                            <span
                              className={
                                hostProbe?.hostStatus === 'host-ready' ||
                                hostProbe?.hostStatus === 'web-ready'
                                  ? 'text-[#34D399]'
                                  : 'text-[#38BDF8]'
                              }
                            >
                              {hostStatusLabel}
                            </span>
                            <span aria-hidden="true" className="text-[#475569]">
                              ·
                            </span>
                            <span
                              className={
                                permState.ready ? 'text-[#CBD5E1]' : 'text-[#FBBF24]'
                              }
                            >
                              {permState.ready
                                ? 'Permissions Ready'
                                : permState.blockedBySafeMode
                                  ? 'Paused in Safe Mode'
                                  : `Needs: ${permState.missingPermissions.join(', ')}`}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {hostProbe?.hostStatus === 'install-on-pi5' &&
                            tool.pi5AptPackages.length > 0 && (
                              <button
                                type="button"
                                onClick={() => void handleCopyApt(tool)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#0B0F14] hover:bg-[#1A2433] border border-[#24303D] text-[#CBD5E1] transition-colors whitespace-nowrap"
                              >
                                {copiedAptId === tool.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-[#34D399]" aria-hidden="true" />
                                    <span>Copied apt</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3 text-[#94A3B8]" aria-hidden="true" />
                                    <span>Pi 5 Install Cmd</span>
                                  </>
                                )}
                              </button>
                            )}

                          {tool.cliStarterCommand && tool.tabId !== 'terminal' && (
                            <button
                              type="button"
                              onClick={() => onLaunchTool(tool, true)}
                              aria-label={`Open ${tool.name} in Kali CLI`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#151E29] hover:bg-[#1F2C3D] border border-[#2A3748] text-[#5EEAD4] transition-colors whitespace-nowrap"
                            >
                              <Terminal className="w-3 h-3" aria-hidden="true" />
                              <span>Kali CLI</span>
                            </button>
                          )}

                          <button
                            type="button"
                            data-testid={`open-tool-${tool.id}`}
                            onClick={() => onLaunchTool(tool, false)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors whitespace-nowrap"
                          >
                            <span>
                              {tool.tabId === 'terminal' && tool.cliStarterCommand
                                ? 'Run in Kali CLI'
                                : 'Open Tool'}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div
              id="modal-panel-accessibility"
              role="tabpanel"
              aria-labelledby="modal-tab-accessibility"
              className="space-y-5"
            >
              {/* Text Scale Control */}
              <div className="p-4 rounded-xl bg-[#11161D] border border-[#24303D] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#F8FAFC]">
                      Interface Text Size
                    </h3>
                    <p className="text-xs text-[#94A3B8]">
                      Scales typography across every PlatyPiOS dashboard, lab, and Pi Touch Display cleanly.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateA11yPrefs(DEFAULT_A11Y_PREFERENCES);
                      onAnnounce?.('Accessibility display settings reset to defaults.');
                    }}
                    className="text-xs font-medium text-[#5EEAD4] hover:underline"
                  >
                    Reset Defaults
                  </button>
                </div>

                <div
                  role="group"
                  aria-label="Interface text size"
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                >
                  {TEXT_SCALE_OPTIONS.map((opt, idx) => {
                    const selected = a11yPrefs.textScale === opt.id;
                    return (
                      <button
                        key={opt.id}
                        ref={idx === 0 ? a11yFirstControlRef : undefined}
                        type="button"
                        data-testid={`a11y-scale-${opt.id}`}
                        aria-pressed={selected}
                        onClick={() => {
                          onUpdateA11yPrefs((prev) => ({ ...prev, textScale: opt.id }));
                          onAnnounce?.(`Text size set to ${opt.label}.`);
                        }}
                        className={`px-3 py-2.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                          selected
                            ? 'bg-[#E65C2E] border-[#E65C2E] text-white'
                            : 'bg-[#0B0F14] border-[#24303D] text-[#CBD5E1] hover:border-[#3A4D63]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {onOpenScreenFitModal && (
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#0B0F14] border border-[#24303D]">
                    <div className="space-y-0.5">
                      <span className="text-xs font-semibold text-white block">
                        Android Phone Screen Auto-Resize &amp; Display Scale
                      </span>
                      <span className="text-[11px] text-[#94A3B8] block">
                        Auto-fit to phone width or customize layout zoom factor (65%–140%), camera notch insets, and compact gutters.
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="a11y-open-screen-fit-btn"
                      onClick={() => {
                        onClose();
                        onOpenScreenFitModal();
                      }}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#111821] hover:bg-[#16231F] border border-[#14B8A6]/60 text-[#5EEAD4] transition-colors shrink-0"
                    >
                      Configure Screen Fit
                    </button>
                  </div>
                )}
              </div>

              {/* Toggle Switches */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    [
                      'highContrast',
                      'High-Contrast Mode (WCAG AAA)',
                      'Boosts background, border, and foreground contrast for outdoor sunlight or low vision.',
                    ],
                    [
                      'reducedMotion',
                      'Reduced-Motion Mode',
                      'Disables non-essential animations and stabilizes Gotchi avatar canvas frames.',
                    ],
                    [
                      'largeTouch',
                      'Large Touch Targets (44px+)',
                      'Expands interactive button sizes and activates the Pi Touch Display quick dock.',
                    ],
                    [
                      'readableSpacing',
                      'Enhanced Readability Spacing',
                      'Increases letter spacing, word spacing, and line height for easier scanning.',
                    ],
                    [
                      'strongFocus',
                      'Always-Visible Strong Focus Rings',
                      'Shows a crisp 3px keyboard focus outline on every control across all workspaces.',
                    ],
                    [
                      'screenReaderAnnouncements',
                      'Screen-Reader Live Announcements',
                      'Speaks workspace changes, tool launches, and permission updates via ARIA live regions.',
                    ],
                  ] as const
                ).map(([key, title, desc]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-start justify-between gap-3 p-3.5 rounded-xl bg-[#11161D] border border-[#24303D] hover:border-[#36475A] transition-colors"
                  >
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-[#F8FAFC]">{title}</div>
                      <div className="text-[11px] text-[#94A3B8] leading-relaxed">{desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      data-testid={`a11y-toggle-${key}`}
                      checked={a11yPrefs[key]}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        onUpdateA11yPrefs((prev) => ({ ...prev, [key]: checked }));
                        onAnnounce?.(`${title} ${checked ? 'enabled' : 'disabled'}.`);
                      }}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#14B8A6]"
                    />
                  </label>
                ))}
              </div>

              {/* Keyboard Shortcuts Directory */}
              <div className="rounded-xl bg-[#11161D] border border-[#24303D] overflow-hidden">
                <div className="px-4 py-3 border-b border-[#222D3A] flex items-center gap-2">
                  <Keyboard className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#F8FAFC]">
                    Keyboard Navigation Shortcuts
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#222D3A] text-[#94A3B8] bg-[#0B0F14]">
                        <th scope="col" className="px-4 py-2.5 font-medium">
                          Shortcut
                        </th>
                        <th scope="col" className="px-4 py-2.5 font-medium">
                          Action
                        </th>
                        <th scope="col" className="px-4 py-2.5 font-medium">
                          Scope
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2936]">
                      {PLATYPI_KEYBOARD_SHORTCUTS.map((sc) => (
                        <tr key={sc.keys}>
                          <td className="px-4 py-2.5 font-mono text-[#5EEAD4] whitespace-nowrap">
                            <kbd className="px-1.5 py-0.5 rounded bg-[#0B0F14] border border-[#2A3748]">
                              {sc.keys}
                            </kbd>
                          </td>
                          <td className="px-4 py-2.5 text-[#E2E8F0]">{sc.action}</td>
                          <td className="px-4 py-2.5 font-mono text-[#8A9DB2] whitespace-nowrap">
                            {sc.scope}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
