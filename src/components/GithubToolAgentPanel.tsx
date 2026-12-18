/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  GitBranch,
  Loader2,
  Search,
  Sparkles,
  Star,
  Terminal,
  Wrench,
} from 'lucide-react';
import { COMPANION_PROFILES, type CompanionId } from '../data/seedData';
import {
  CURATED_GITHUB_TOOL_REPOS,
  GITHUB_TOOL_CATEGORIES,
  PLATYPI_GITHUB_MASTERY_CHANGED_EVENT,
  advanceAgentToolMastery,
  buildAgentRepoImplementationScript,
  loadGithubToolMastery,
  recommendGithubToolsForJob,
  saveGithubToolMastery,
  type GithubSecurityToolRepo,
  type GithubToolCategory,
  type GithubToolsWorkspaceState,
} from '../utils/githubToolsEngine';
import {
  derivePhysicalAdaptersFromInventory,
  loadHardwareInventory,
  PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT,
  type SavedHardwareInventoryState,
} from '../utils/hardwareInventoryEngine';

export interface GithubToolAgentPanelProps {
  activeCompanion: CompanionId;
  onSelectCompanion: (id: CompanionId) => void;
  onLaunchCliCommand?: (command: string, label?: string) => void;
  onNavigateTab?: (tabId: string) => void;
  onRewardAgentMastery?: (payload: {
    toolName: string;
    companionId: CompanionId;
    xpEarned: number;
    bondDelta: number;
    summary: string;
  }) => void;
}

const JOB_QUICK_PRESETS = [
  { label: 'BLE Sniffing & Beacons', query: 'ble sniffing bluetooth' },
  { label: 'Wi-Fi PMKID & Wardriving', query: 'wifi handshake pmkid' },
  { label: 'Passive Subdomain OSINT', query: 'subdomain osint recon' },
  { label: 'AppSec & Secrets Scan', query: 'vulnerability scanner nuclei secrets' },
  { label: 'Firmware & DFIR Triage', query: 'firmware binwalk yara forensics' },
  { label: 'Pi 5 Hardening & IDS', query: 'hardening suricata lynis' },
];

export const GithubToolAgentPanel: React.FC<GithubToolAgentPanelProps> = ({
  activeCompanion,
  onSelectCompanion,
  onLaunchCliCommand,
  onNavigateTab,
  onRewardAgentMastery,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | GithubToolCategory>('all');
  const [searchResults, setSearchResults] = useState<GithubSecurityToolRepo[]>(CURATED_GITHUB_TOOL_REPOS);
  const [searching, setSearching] = useState(false);
  const [searchModeLabel, setSearchModeLabel] = useState<string>('Verified GitHub Catalog');
  const [selectedRepoId, setSelectedRepoId] = useState<string>(CURATED_GITHUB_TOOL_REPOS[0].id);

  const [repoReadmeMap, setRepoReadmeMap] = useState<
    Record<string, { excerpt: string; stars: number; source: string }>
  >({});
  const [loadingReadme, setLoadingReadme] = useState(false);

  const [masteryState, setMasteryState] = useState<GithubToolsWorkspaceState>(() =>
    loadGithubToolMastery()
  );
  const [hardwareInventory, setHardwareInventory] = useState<SavedHardwareInventoryState>(() =>
    loadHardwareInventory()
  );
  const [customRunCmd, setCustomRunCmd] = useState('');
  const [statusBanner, setStatusBanner] = useState('');
  const [scriptCopied, setScriptCopied] = useState(false);

  useEffect(() => {
    const syncHardware = () => setHardwareInventory(loadHardwareInventory());
    const syncMastery = () => {
      const next = loadGithubToolMastery();
      setMasteryState((prev) =>
        JSON.stringify(prev) === JSON.stringify(next) ? prev : next
      );
    };
    window.addEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, syncHardware);
    window.addEventListener(PLATYPI_GITHUB_MASTERY_CHANGED_EVENT, syncMastery);
    window.addEventListener('storage', syncHardware);
    return () => {
      window.removeEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, syncHardware);
      window.removeEventListener(PLATYPI_GITHUB_MASTERY_CHANGED_EVENT, syncMastery);
      window.removeEventListener('storage', syncHardware);
    };
  }, []);

  const runSearch = useCallback(
    async (nextQuery: string, nextCategory: 'all' | GithubToolCategory) => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/github/search-tools?q=${encodeURIComponent(nextQuery)}&category=${encodeURIComponent(
            nextCategory
          )}`
        );
        if (res.ok) {
          const data = (await res.json()) as {
            results?: GithubSecurityToolRepo[];
            mode?: string;
            note?: string;
          };
          if (Array.isArray(data.results) && data.results.length > 0) {
            setSearchResults(data.results);
            setSelectedRepoId((prev) =>
              data.results!.some((r) => r.id === prev) ? prev : data.results![0].id
            );
            setSearchModeLabel(
              data.mode === 'live'
                ? 'Live GitHub.com API + Curated Vault'
                : data.note || 'Curated Verified GitHub Catalog'
            );
            return;
          }
        }
        setSearchResults(CURATED_GITHUB_TOOL_REPOS);
        setSearchModeLabel('Curated Verified GitHub Catalog');
      } catch {
        setSearchResults(CURATED_GITHUB_TOOL_REPOS);
        setSearchModeLabel('Offline Curated GitHub Catalog');
      } finally {
        setSearching(false);
      }
    },
    []
  );

  const selectedRepo = useMemo(
    () =>
      searchResults.find((r) => r.id === selectedRepoId) ??
      CURATED_GITHUB_TOOL_REPOS.find((r) => r.id === selectedRepoId) ??
      searchResults[0] ??
      CURATED_GITHUB_TOOL_REPOS[0],
    [searchResults, selectedRepoId]
  );

  useEffect(() => {
    setCustomRunCmd(
      masteryState.masteryByRepoId[selectedRepo.id]?.implementedCommand || selectedRepo.runTemplate
    );
  }, [selectedRepo.id, selectedRepo.runTemplate, masteryState.masteryByRepoId]);

  const handleInspectRepoDetails = async (repo: GithubSecurityToolRepo) => {
    if (!repo.owner || !repo.name) return;
    setLoadingReadme(true);
    try {
      const res = await fetch(
        `/api/github/repo-details?owner=${encodeURIComponent(repo.owner)}&repo=${encodeURIComponent(
          repo.name
        )}`
      );
      if (res.ok) {
        const data = (await res.json()) as {
          readmeExcerpt?: string;
          stars?: number;
          source?: string;
        };
        setRepoReadmeMap((prev) => ({
          ...prev,
          [repo.id]: {
            excerpt: data.readmeExcerpt || repo.readmeHighlights.join('\n• '),
            stars: typeof data.stars === 'number' ? data.stars : repo.stars,
            source: data.source || 'curated',
          },
        }));
      }
    } catch {
      // keep existing highlights
    } finally {
      setLoadingReadme(false);
    }
  };

  const physicalSummary = useMemo(
    () => derivePhysicalAdaptersFromInventory(hardwareInventory),
    [hardwareInventory]
  );

  const jobRecommendations = useMemo(
    () =>
      recommendGithubToolsForJob({
        jobQuery: query || physicalSummary.activeCategories.join(' '),
        inventoryState: hardwareInventory,
        companionId: activeCompanion,
        masteryByRepoId: masteryState.masteryByRepoId,
        extraRepos: searchResults.filter((r) => r.source === 'github-live'),
        limit: 4,
      }),
    [query, hardwareInventory, activeCompanion, masteryState.masteryByRepoId, searchResults, physicalSummary]
  );

  const masteryCounts = useMemo(() => {
    const records = Object.values(masteryState.masteryByRepoId);
    return {
      discovered: records.length,
      mastered: records.filter((r) => r.stage === 'mastered' || r.stage === 'implemented').length,
      implemented: records.filter((r) => r.stage === 'implemented').length,
    };
  }, [masteryState.masteryByRepoId]);

  const handleAgentAction = (action: 'discover' | 'master' | 'implement') => {
    const res = advanceAgentToolMastery(
      masteryState,
      selectedRepo,
      activeCompanion,
      action,
      customRunCmd
    );
    setMasteryState(res.nextState);
    saveGithubToolMastery(res.nextState);
    const gotchiProfile =
      COMPANION_PROFILES.find((p) => p.id === activeCompanion) ?? COMPANION_PROFILES[0];
    const gotchiName = gotchiProfile.name;
    const msg =
      action === 'discover'
        ? `${gotchiName} studied ${selectedRepo.fullName} (+${res.xpEarned} XP).`
        : action === 'master'
        ? `${gotchiName} mastered ${selectedRepo.fullName} (+${res.xpEarned} XP · +${res.bondDelta} Bond)!`
        : `${gotchiName} implemented ${selectedRepo.fullName} playbook (+${res.xpEarned} XP · ready for CLI)!`;
    setStatusBanner(msg);
    window.setTimeout(() => setStatusBanner(''), 3500);

    if (res.xpEarned > 0 && onRewardAgentMastery) {
      onRewardAgentMastery({
        toolName: selectedRepo.fullName,
        companionId: activeCompanion,
        xpEarned: res.xpEarned,
        bondDelta: res.bondDelta,
        summary: msg,
      });
    }
  };

  const selectedMastery = masteryState.masteryByRepoId[selectedRepo.id];
  const readmeInfo = repoReadmeMap[selectedRepo.id];
  const agentList = COMPANION_PROFILES.filter((p) => p.id !== 'netgotchi');

  return (
    <div className="space-y-6" data-testid="github-tool-agent-panel">
      {/* Top Banner & Mastery Metrics */}
      <section className="rounded-xl border border-[#24303D] bg-[#0B1017] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F8FAFC]">
              GitHub.com Tool Discovery, Agent Mastery &amp; Job Implementation
            </h2>
            <p className="text-xs sm:text-sm text-[#9FB0C3] max-w-3xl">
              Branch beyond static tool suites. Let your Gotchi agents search popular GitHub.com
              security repositories, study their READMEs, master better tools for your checked-in
              hardware, and implement custom playbooks directly into Kali CLI.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0 font-mono text-xs tabular-nums">
            <div className="rounded-lg border border-[#222D3A] bg-[#11161D] px-3 py-2 text-center">
              <div className="text-[10px] text-[#8A9DB2]">Studied</div>
              <div data-testid="gh-count-discovered" className="text-sm font-bold text-cyan-300">
                {masteryCounts.discovered}
              </div>
            </div>
            <div className="rounded-lg border border-[#222D3A] bg-[#11161D] px-3 py-2 text-center">
              <div className="text-[10px] text-[#8A9DB2]">Mastered</div>
              <div data-testid="gh-count-mastered" className="text-sm font-bold text-emerald-300">
                {masteryCounts.mastered}
              </div>
            </div>
            <div className="rounded-lg border border-[#222D3A] bg-[#11161D] px-3 py-2 text-center">
              <div className="text-[10px] text-[#8A9DB2]">Implemented</div>
              <div data-testid="gh-count-implemented" className="text-sm font-bold text-amber-300">
                {masteryCounts.implemented}
              </div>
            </div>
          </div>
        </div>

        {/* Search Bar + Category Filter */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query, category);
          }}
          className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[#18222F]"
        >
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#8A9DB2] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              data-testid="github-tool-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search GitHub tools or describe the job (e.g. ble sniffing, subdomain osint, firmware)..."
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#2C3A4B] bg-[#070B10] text-xs text-white placeholder-[#64748B] focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            data-testid="github-tool-search-btn"
            disabled={searching}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#14B8A6] text-[#041412] text-xs font-semibold hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
          >
            {searching ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            Search GitHub Repos
          </button>
        </form>

        {/* Job Quick Presets & Category Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#8A9DB2] mr-1">Job Presets:</span>
            {JOB_QUICK_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setQuery(preset.query);
                  void runSearch(preset.query, category);
                }}
                className="px-2.5 py-1 rounded border border-[#222D3A] bg-[#11161D] text-slate-300 hover:border-cyan-400/60 hover:text-white transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
          <span className="font-mono text-[#5EEAD4]">{searchModeLabel}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {GITHUB_TOOL_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategory(cat.id);
                void runSearch(query, cat.id);
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                category === cat.id
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                  : 'bg-[#11161D] text-[#9FB0C3] border border-[#222D3A] hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {statusBanner && (
          <div
            data-testid="github-mastery-status"
            className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-200 font-medium"
          >
            {statusBanner}
          </div>
        )}
      </section>

      {/* Hardware-Aware Best Tool For The Job Recommendations */}
      <section className="rounded-xl border border-cyan-500/30 bg-[#0B1017] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-white">
              Recommended GitHub Tools for Your Current Job &amp; Hardware
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab?.('hardware')}
            className="text-xs font-medium text-cyan-300 hover:text-white underline underline-offset-2"
          >
            {physicalSummary.activeAdapterNames.length > 0
              ? `Synced Gear: ${physicalSummary.activeAdapterNames.length} checked`
              : 'Check Off Hardware Gear'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {jobRecommendations.map((rec) => {
            const isSelected = rec.repo.id === selectedRepo.id;
            return (
              <button
                key={rec.repo.id}
                type="button"
                onClick={() => setSelectedRepoId(rec.repo.id)}
                className={`text-left rounded-lg border p-3 space-y-2 transition-colors flex flex-col justify-between ${
                  isSelected
                    ? 'border-cyan-400 bg-cyan-950/25'
                    : 'border-[#222D3A] bg-[#11161D] hover:border-[#3A4A5E]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-white truncate">
                      {rec.repo.fullName}
                    </span>
                    <span className="font-mono text-[10px] text-amber-300 shrink-0 tabular-nums">
                      ★ {rec.repo.stars.toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9FB0C3] line-clamp-2">{rec.repo.whyBetterForJob}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono pt-1">
                  <span className="text-[#5EEAD4]">
                    {rec.hardwareMatched.length > 0
                      ? `Gear: ${rec.hardwareMatched[0]}`
                      : rec.matchReasons[0] || rec.repo.language}
                  </span>
                  <span className="text-slate-400 uppercase">{rec.masteryStage}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Split: Search Results List (Left) & Agent Mastery + Implementation Workbench (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Repo List */}
        <div className="lg:col-span-5 space-y-2 max-h-[680px] overflow-y-auto pr-1">
          {searchResults.map((repo) => {
            const m = masteryState.masteryByRepoId[repo.id];
            const active = repo.id === selectedRepo.id;
            return (
              <button
                key={repo.id}
                type="button"
                data-testid={`gh-repo-card-${repo.name}`}
                onClick={() => setSelectedRepoId(repo.id)}
                className={`w-full text-left rounded-xl border p-3.5 space-y-1.5 transition-colors ${
                  active
                    ? 'border-[#14B8A6] bg-[#101C22]'
                    : 'border-[#222D3A] bg-[#0B1017] hover:border-[#344559]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-white truncate">
                    {repo.fullName}
                  </span>
                  <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                    <span className="text-amber-300 tabular-nums">
                      ★ {repo.stars.toLocaleString()}
                    </span>
                    {m?.stage && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] uppercase ${
                          m.stage === 'implemented'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : m.stage === 'mastered'
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {m.stage}
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-xs text-[#9FB0C3] line-clamp-2">{repo.description}</p>
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-[#8A9DB2]">
                  <span>{repo.language}</span>
                  <span>·</span>
                  <span>{repo.license}</span>
                  {repo.source === 'github-live' && (
                    <>
                      <span>·</span>
                      <span className="text-emerald-300">Live GitHub Match</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Repo Workbench: Inspect, Master & Implement */}
        <div
          data-testid="gh-repo-workbench"
          className="lg:col-span-7 rounded-xl border border-[#24303D] bg-[#0B1017] p-5 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#1D2836] pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-mono text-base sm:text-lg font-bold text-white">
                  {selectedRepo.fullName}
                </h3>
                <span className="font-mono text-xs text-amber-300 inline-flex items-center gap-1 tabular-nums">
                  <Star className="w-3.5 h-3.5" aria-hidden="true" />
                  {(readmeInfo?.stars ?? selectedRepo.stars).toLocaleString()}
                </span>
              </div>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">{selectedRepo.description}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="gh-fetch-readme-btn"
                onClick={() => void handleInspectRepoDetails(selectedRepo)}
                disabled={loadingReadme}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2B3748] bg-[#131B26] text-xs font-semibold text-slate-200 hover:bg-[#1B2635] whitespace-nowrap"
              >
                {loadingReadme ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <BookOpen className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                )}
                Inspect GitHub README
              </button>
              <a
                href={selectedRepo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#2B3748] bg-[#131B26] text-xs font-semibold text-cyan-300 hover:text-white whitespace-nowrap"
              >
                GitHub.com
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Why Better for the Job */}
          <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/15 p-3.5 space-y-1">
            <div className="text-xs font-semibold text-cyan-300">
              Why This Tool Is Better for the Job
            </div>
            <p className="text-xs text-[#E2E8F0] leading-relaxed">
              {selectedRepo.whyBetterForJob}
            </p>
          </div>

          {/* Highlights / Live README Excerpt */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#F8FAFC]">
              <span>Repository Highlights &amp; README Insights</span>
              {readmeInfo?.source && (
                <span className="font-mono text-[10px] text-[#5EEAD4]">
                  Source: {readmeInfo.source}
                </span>
              )}
            </div>
            {readmeInfo?.excerpt ? (
              <pre
                data-testid="gh-readme-excerpt"
                className="rounded-lg border border-[#1E2936] bg-[#05080C] p-3 text-[11px] font-mono text-[#CBD5E1] whitespace-pre-wrap max-h-48 overflow-y-auto"
              >
                {readmeInfo.excerpt}
              </pre>
            ) : (
              <ul className="space-y-1 text-xs text-[#9FB0C3] list-disc list-inside">
                {selectedRepo.readmeHighlights.map((hl, idx) => (
                  <li key={idx}>{hl}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Lead Gotchi Agent Assignment & Mastery Progression */}
          <div className="rounded-lg border border-[#222D3A] bg-[#11161D] p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Bot className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <span>Assign Lead Gotchi Agent &amp; Advance Mastery</span>
              </div>
              <span className="font-mono text-xs text-[#5EEAD4] tabular-nums">
                Proficiency: {selectedMastery?.masteryScore ?? 0}% (
                {selectedMastery?.stage ?? 'undiscovered'})
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {agentList.map((prof) => {
                const isActive = activeCompanion === prof.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => onSelectCompanion(prof.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                      isActive
                        ? 'border-[#14B8A6] bg-[#14B8A6]/20 text-white'
                        : 'border-[#24303D] bg-[#0B1017] text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    {prof.name}
                  </button>
                );
              })}
            </div>

            {/* 3-Step Agent Progression */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="gh-btn-discover"
                onClick={() => handleAgentAction('discover')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2C3A4B] bg-[#0B1017] hover:border-cyan-400 text-xs font-semibold text-slate-200"
              >
                <BookOpen className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                1. Study Repo (+15 XP)
              </button>
              <button
                type="button"
                data-testid="gh-btn-master"
                onClick={() => handleAgentAction('master')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-cyan-500/40 bg-cyan-950/30 hover:bg-cyan-950/50 text-xs font-semibold text-cyan-200"
              >
                <Award className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                2. Master Tool (+35 XP)
              </button>
              <button
                type="button"
                data-testid="gh-btn-implement"
                onClick={() => handleAgentAction('implement')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14B8A6] hover:brightness-110 text-xs font-semibold text-[#041412]"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                3. Implement for Job (+50 XP)
              </button>
            </div>
          </div>

          {/* Install & Implementation Playbook */}
          <div className="space-y-3 pt-1">
            <div className="space-y-1">
              <label className="block text-[11px] font-mono text-[#8A9DB2]">
                Install / Clone Command (Kali · Parrot · Pi 5)
              </label>
              <pre className="rounded-lg border border-[#1E2936] bg-[#05080C] px-3 py-2 text-xs font-mono text-[#5EEAD4] overflow-x-auto">
                {selectedRepo.installCommand}
              </pre>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="gh-custom-run-cmd"
                className="block text-[11px] font-mono text-[#8A9DB2]"
              >
                Implemented Agent Execution Command
              </label>
              <input
                id="gh-custom-run-cmd"
                type="text"
                value={customRunCmd}
                onChange={(e) => setCustomRunCmd(e.target.value)}
                className="w-full rounded-lg border border-[#2C3A4B] bg-[#070B10] px-3 py-2 text-xs font-mono text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {onLaunchCliCommand && (
                <button
                  type="button"
                  data-testid="gh-launch-cli-btn"
                  onClick={() => {
                    handleAgentAction('implement');
                    onLaunchCliCommand(customRunCmd || selectedRepo.runTemplate, selectedRepo.fullName);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold"
                >
                  <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                  Implement &amp; Run in Kali CLI
                </button>
              )}

              <button
                type="button"
                onClick={async () => {
                  const script = buildAgentRepoImplementationScript(selectedRepo, activeCompanion);
                  try {
                    await navigator.clipboard.writeText(script);
                    setScriptCopied(true);
                    window.setTimeout(() => setScriptCopied(false), 1800);
                  } catch {
                    // ignore clipboard restrictions
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2B3748] bg-[#131B26] hover:bg-[#1B2635] text-xs font-semibold text-slate-200"
              >
                {scriptCopied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Code2 className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                )}
                {scriptCopied ? 'Playbook Script Copied' : 'Copy Bash Playbook'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
