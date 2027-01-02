/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  Wrench,
  Cpu,
  CheckSquare,
  Download,
  Radio,
  Shield,
  Terminal,
  Activity,
  BookOpen,
  Wifi,
  Bluetooth,
  Globe,
  Zap,
  FileText,
  Sliders,
  X,
  Compass,
  Smartphone,
  Watch,
  Monitor,
  HardDrive,
  Sparkles,
  Settings,
  ArrowUpRight,
} from 'lucide-react';
import type { NavTabId } from '../utils/workspaceNavigation';
import {
  rankPlainEnglishSearch,
  type DevicePlatformTarget,
  type RankedSearchResult,
  type SearchCategory,
  type SearchIconKey,
} from '../utils/plainEnglishSearchEngine';

export type { SearchCategory };

const ICON_BY_KEY: Record<SearchIconKey, React.ElementType> = {
  search: Search,
  wrench: Wrench,
  cpu: Cpu,
  'check-square': CheckSquare,
  download: Download,
  radio: Radio,
  shield: Shield,
  terminal: Terminal,
  activity: Activity,
  'book-open': BookOpen,
  wifi: Wifi,
  bluetooth: Bluetooth,
  globe: Globe,
  zap: Zap,
  'file-text': FileText,
  sliders: Sliders,
  compass: Compass,
  smartphone: Smartphone,
  watch: Watch,
  monitor: Monitor,
  'hard-drive': HardDrive,
  sparkles: Sparkles,
  settings: Settings,
};

const CATEGORY_CHIPS: ReadonlyArray<{ id: SearchCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'downloads', label: 'Downloads' },
  { id: 'tabs', label: 'Tabs' },
  { id: 'tools', label: 'Tools' },
  { id: 'hardware', label: 'Hardware' },
  { id: 'tasks', label: 'Activities' },
  { id: 'protocols', label: 'Protocols' },
];

const QUICK_EXAMPLE_QUERIES = [
  'flash pi 5 sd card',
  'download android apk',
  'pay big brain token bill',
  'buy pre-flashed usb drive',
  'cash out urban poacher tokens',
  'heltec t114 naughty platypus',
];

export interface GlobalSearchCommandBarProps {
  activeTab?: NavTabId;
  onNavigate: (tab: NavTabId) => void;
  onNavigateDevicePlatform?: (platform: DevicePlatformTarget) => void;
  onOpenPacketViewer?: () => void;
  onOpenPi5Link?: () => void;
  onOpenCaptureSettings?: () => void;
  onOpenWatchMode?: () => void;
  onOpenHubSwitcher?: () => void;
  onOpenTokenStore?: (tab?: 'store' | 'hardware' | 'bills' | 'cashout' | 'ledger' | 'owner') => void;
  className?: string;
}

export const GlobalSearchCommandBar: React.FC<GlobalSearchCommandBarProps> = ({
  activeTab,
  onNavigate,
  onNavigateDevicePlatform,
  onOpenPacketViewer,
  onOpenPi5Link,
  onOpenCaptureSettings,
  onOpenWatchMode,
  onOpenHubSwitcher,
  onOpenTokenStore,
  className = '',
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<SearchCategory>('all');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const rankedResults = useMemo<RankedSearchResult[]>(() => {
    return rankPlainEnglishSearch(query, {
      category: selectedCategory,
      limit: 12,
    });
  }, [query, selectedCategory]);

  // Reset active highlight when query or filter changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [query, selectedCategory]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Global keyboard shortcuts: Ctrl+K / Cmd+K or "/" when not inside an input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
        return;
      }

      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        const isEditable =
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          Boolean(target?.isContentEditable);
        if (!isEditable) {
          e.preventDefault();
          inputRef.current?.focus();
          setIsOpen(true);
        }
        return;
      }

      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleSelectResult = (result: RankedSearchResult) => {
    const { entry } = result;
    setIsOpen(false);
    setQuery('');

    if (entry.actionId) {
      switch (entry.actionId) {
        case 'open-packet-viewer':
          onOpenPacketViewer?.();
          return;
        case 'open-pi5-link':
          onOpenPi5Link?.();
          return;
        case 'open-capture-settings':
          onOpenCaptureSettings?.();
          return;
        case 'open-watch-mode':
          onOpenWatchMode?.();
          return;
        case 'open-hub-switcher':
          onOpenHubSwitcher?.();
          return;
        case 'open-token-store':
          onOpenTokenStore?.('store');
          return;
        case 'open-hardware-store':
          onOpenTokenStore?.('hardware');
          return;
        case 'open-cashout-desk':
          onOpenTokenStore?.('cashout');
          return;
        case 'open-big-brain-bills':
          onOpenTokenStore?.('bills');
          return;
      }
    }

    if (entry.devicePlatform) {
      if (onNavigateDevicePlatform) {
        onNavigateDevicePlatform(entry.devicePlatform);
      } else {
        onNavigate('flash-drive');
      }
      return;
    }

    if (entry.targetTab) {
      onNavigate(entry.targetTab);
    }
  };

  const handleKeyDownInput = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsOpen(true);
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, rankedResults.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIsOpen(true);
      setSelectedIndex(
        (prev) => (prev - 1 + Math.max(1, rankedResults.length)) % Math.max(1, rankedResults.length)
      );
    } else if (e.key === 'Enter' && rankedResults.length > 0) {
      e.preventDefault();
      const target = rankedResults[selectedIndex] || rankedResults[0];
      if (target) handleSelectResult(target);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
    }
  };

  const hasQuery = query.trim().length > 0;
  const activeOptionId =
    isOpen && rankedResults[selectedIndex]
      ? `platypi-search-opt-${rankedResults[selectedIndex].entry.id}`
      : undefined;

  return (
    <div
      ref={containerRef}
      data-testid="page-top-search-bar"
      className={`relative w-full ${className}`}
    >
      {/* Top-of-page plain-English search input */}
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3.5 h-4 w-4 text-cyan-400/80"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls="platypi-search-listbox"
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
          aria-label="Search PlatyPi OS in plain English for tabs, tools, hardware, downloads, or activities"
          data-testid="global-plain-english-search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDownInput}
          placeholder='Search in plain English — e.g. "flash pi 5 sd card", "download android apk", "capture wifi packets", "kali terminal"...'
          className="w-full rounded-xl border border-[#233142] bg-[#0D131B]/95 py-2.5 pl-10 pr-20 text-sm text-[#F8FAFC] placeholder-[#7C8DA3] shadow-sm transition-all focus:border-cyan-400/80 focus:bg-[#0F1722] focus:outline-none focus:ring-2 focus:ring-cyan-400/25"
        />
        <div className="absolute right-2.5 flex items-center gap-1.5">
          {hasQuery ? (
            <button
              type="button"
              data-testid="global-search-clear-btn"
              onClick={() => {
                setQuery('');
                setSelectedCategory('all');
                inputRef.current?.focus();
              }}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#94A3B8] hover:bg-white/10 hover:text-white transition-colors"
              aria-label="Clear search query"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex items-center rounded-md border border-[#273548] bg-[#141D29] px-2 py-0.5 font-mono text-[10px] text-[#94A3B8]">
              Ctrl K
            </kbd>
          )}
        </div>
      </div>

      {/* Dropdown clickable search results */}
      {isOpen && (
        <div
          id="platypi-search-listbox"
          role="listbox"
          aria-label="Most likely matching tabs, tools, downloads, and activities"
          data-testid="global-search-results"
          className="absolute left-0 right-0 z-50 mt-2 overflow-hidden rounded-xl border border-[#263549] bg-[#0B1118]/98 shadow-2xl backdrop-blur-xl"
        >
          {/* Category filter row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2A3A] bg-[#101823] px-3 py-2">
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
              {CATEGORY_CHIPS.map((cat) => {
                const isSelectedCat = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-testid={`search-filter-${cat.id}`}
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      inputRef.current?.focus();
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      isSelectedCat
                        ? 'border border-cyan-500/50 bg-cyan-500/20 text-cyan-200'
                        : 'border border-transparent bg-[#172130] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
            <span className="hidden sm:inline text-[11px] font-mono text-[#7C8DA3]">
              {hasQuery
                ? `${rankedResults.length} likely match${rankedResults.length === 1 ? '' : 'es'}`
                : 'Jump to any tab, tool, or download'}
            </span>
          </div>

          {/* Quick plain-English prompt suggestions when input is empty */}
          {!hasQuery && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#1A2433] bg-[#0D141D] px-3 py-2">
              <span className="text-[11px] font-medium text-[#7C8DA3] mr-1">Try asking:</span>
              {QUICK_EXAMPLE_QUERIES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => {
                    setQuery(example);
                    inputRef.current?.focus();
                  }}
                  className="rounded-md border border-[#223044] bg-[#131C28] px-2 py-0.5 text-[11px] text-[#CBD5E1] hover:border-cyan-500/45 hover:text-cyan-200 transition-colors"
                >
                  &ldquo;{example}&rdquo;
                </button>
              ))}
            </div>
          )}

          {/* Ranked clickable result links */}
          <div className="max-h-[420px] overflow-y-auto p-1.5 space-y-1">
            {rankedResults.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-medium text-[#CBD5E1]">
                  No direct match found for &ldquo;{query}&rdquo;
                </p>
                <p className="mt-1 text-xs text-[#7C8DA3]">
                  Try plain-English terms like &ldquo;flash pi 5&rdquo;, &ldquo;android apk&rdquo;, &ldquo;windows usb&rdquo;, &ldquo;kali terminal&rdquo;, or &ldquo;wifi packets&rdquo;.
                </p>
              </div>
            ) : (
              rankedResults.map((result, idx) => {
                const { entry, confidence } = result;
                const IconComponent = ICON_BY_KEY[entry.icon] ?? Search;
                const isSelected = idx === selectedIndex;
                const isCurrentTab =
                  Boolean(activeTab) &&
                  entry.targetTab === activeTab &&
                  !entry.devicePlatform &&
                  !entry.actionId;

                return (
                  <button
                    key={entry.id}
                    id={`platypi-search-opt-${entry.id}`}
                    data-testid={`search-result-${entry.id}`}
                    role="option"
                    aria-selected={isSelected}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => handleSelectResult(result)}
                    className={`group flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-all ${
                      isSelected
                        ? 'border-cyan-500/45 bg-cyan-950/35 text-white shadow-sm'
                        : 'border-transparent hover:bg-[#141E2B] text-[#CBD5E1]'
                    }`}
                  >
                    <div
                      className={`mt-0.5 shrink-0 rounded-lg p-2 ${
                        isSelected
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : 'bg-[#17212F] text-[#94A3B8] group-hover:text-cyan-300'
                      }`}
                    >
                      <IconComponent className="h-4 w-4" aria-hidden="true" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-[#F8FAFC]">
                          {entry.title}
                        </span>
                        {hasQuery && confidence === 'Best Match' && (
                          <span className="rounded bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                            Best Match
                          </span>
                        )}
                        {isCurrentTab && (
                          <span className="rounded bg-slate-700/60 border border-slate-500/40 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                            Current Tab
                          </span>
                        )}
                      </div>

                      <p className="mt-0.5 line-clamp-1 text-xs text-[#94A3B8]">
                        {entry.description}
                      </p>

                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-mono text-cyan-300/90">
                          {entry.destinationLabel}
                        </span>
                        <span className="text-[#475569]">•</span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide ${
                            entry.category === 'downloads'
                              ? 'bg-purple-950/80 text-purple-300 border border-purple-800/50'
                              : entry.category === 'tools'
                                ? 'bg-blue-950/80 text-blue-300 border border-blue-800/50'
                                : entry.category === 'hardware'
                                  ? 'bg-amber-950/80 text-amber-300 border border-amber-800/50'
                                  : entry.category === 'tasks'
                                    ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/50'
                                    : entry.category === 'tabs'
                                      ? 'bg-slate-800/80 text-slate-200 border border-slate-700/60'
                                      : 'bg-cyan-950/80 text-cyan-300 border border-cyan-800/50'
                          }`}
                        >
                          {entry.categoryLabel}
                        </span>
                      </div>
                    </div>

                    <ArrowUpRight
                      className={`mt-1 h-4 w-4 shrink-0 transition-transform ${
                        isSelected
                          ? 'translate-x-0.5 -translate-y-0.5 text-cyan-300'
                          : 'text-[#64748B] group-hover:text-cyan-300'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })
            )}
          </div>

          {/* Compact keyboard hint footer */}
          <div className="flex items-center justify-between border-t border-[#1E2A3A] bg-[#0F1722] px-3 py-1.5 text-[11px] text-[#7C8DA3]">
            <span>↑↓ Navigate</span>
            <span>Enter or Click to Open</span>
            <span>Esc to Close</span>
          </div>
        </div>
      )}
    </div>
  );
};
