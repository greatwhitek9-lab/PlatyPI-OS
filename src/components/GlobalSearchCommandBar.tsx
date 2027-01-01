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
} from 'lucide-react';
import type { NavTabId } from '../utils/workspaceNavigation';

export type SearchCategory = 'all' | 'tools' | 'hardware' | 'tasks' | 'downloads' | 'protocols';

export interface SearchItem {
  id: string;
  title: string;
  category: SearchCategory;
  categoryLabel: string;
  description: string;
  icon: React.ElementType;
  targetTab?: NavTabId;
  action?: () => void;
  keywords: string[];
}

interface GlobalSearchCommandBarProps {
  onNavigate: (tab: NavTabId) => void;
  onOpenPacketViewer?: () => void;
  onOpenPi5Link?: () => void;
  onOpenCaptureSettings?: () => void;
  className?: string;
}

export const GlobalSearchCommandBar: React.FC<GlobalSearchCommandBarProps> = ({
  onNavigate,
  onOpenPacketViewer,
  onOpenPi5Link,
  onOpenCaptureSettings,
  className = '',
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<SearchCategory>('all');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const catalog: SearchItem[] = useMemo(
    () => [
      // Tools
      {
        id: 'tool-github',
        title: 'GitHub Tools Arsenal',
        category: 'tools',
        categoryLabel: 'Tools',
        description: 'Browse, clone and execute community security tools and scripts.',
        icon: Wrench,
        targetTab: 'tools',
        keywords: ['github', 'arsenal', 'tools', 'scripts', 'git', 'security'],
      },
      {
        id: 'tool-cli',
        title: 'Kali Terminal CLI',
        category: 'tools',
        categoryLabel: 'Tools',
        description: 'Interactive Kali Linux shell for advanced penetration testing commands.',
        icon: Terminal,
        targetTab: 'terminal',
        keywords: ['cli', 'terminal', 'kali', 'shell', 'command', 'bash'],
      },
      {
        id: 'tool-drivers',
        title: 'Hardware Drivers Manager',
        category: 'tools',
        categoryLabel: 'Tools',
        description: 'Manage USB Wi-Fi adapters, SDRs, and BLE dongle drivers.',
        icon: Sliders,
        targetTab: 'drivers',
        keywords: ['drivers', 'usb', 'dongle', 'adapter', 'kernel', 'hardware'],
      },
      {
        id: 'tool-bounty',
        title: 'Bug Bounty Live Check',
        category: 'tools',
        categoryLabel: 'Tools',
        description: 'Run automated target reconnaissance and vulnerability checks.',
        icon: Shield,
        targetTab: 'bounty',
        keywords: ['bounty', 'bug', 'recon', 'vuln', 'scanner', 'target'],
      },
      {
        id: 'tool-tor',
        title: 'Tor Browser & Onion Lab',
        category: 'tools',
        categoryLabel: 'Tools',
        description: 'Anonymous onion routing and dark web intelligence portal.',
        icon: Globe,
        targetTab: 'tor',
        keywords: ['tor', 'onion', 'darkweb', 'anonymous', 'proxy', 'routing'],
      },
      {
        id: 'tool-openwrt',
        title: 'OpenWrt Travel Router AP',
        category: 'tools',
        categoryLabel: 'Tools',
        description: 'Configurable rogue AP, captive portal, and packet forwarding router.',
        icon: Wifi,
        targetTab: 'openwrt',
        keywords: ['openwrt', 'router', 'ap', 'wifi', 'captive', 'portal', 'deauth'],
      },
      {
        id: 'tool-wifi-monitor',
        title: 'Unified Wi-Fi Packet Monitor',
        category: 'tools',
        categoryLabel: 'Tools',
        description: 'Live 802.11 packet capture, channel hopping, and handshakes analyzer.',
        icon: Activity,
        action: () => onOpenPacketViewer?.(),
        keywords: ['wifi', 'packets', 'monitor', 'handshake', 'deauth', 'sniffer', 'pcap'],
      },
      {
        id: 'tool-ble-audio',
        title: 'BLE Audio & Sniffer Lab',
        category: 'tools',
        categoryLabel: 'Tools',
        description: 'Bluetooth Low Energy packet capture, advertising logs & GATT reads.',
        icon: Bluetooth,
        targetTab: 'ble-audio',
        keywords: ['ble', 'bluetooth', 'audio', 'gatt', 'packets', 'sniffer'],
      },
      {
        id: 'tool-radar',
        title: 'Radar Skymap Lab',
        category: 'tools',
        categoryLabel: 'Tools',
        description: '3D tactical RF radar visualization of nearby wireless nodes and targets.',
        icon: Compass,
        targetTab: 'radar',
        keywords: ['radar', 'skymap', 'rf', 'nodes', 'signals', 'tactical'],
      },
      {
        id: 'tool-assistant',
        title: 'AI Script Assistant',
        category: 'tools',
        categoryLabel: 'Tools',
        description: 'Automated exploit script generator and payload optimizer.',
        icon: Zap,
        targetTab: 'assistant',
        keywords: ['script', 'assistant', 'ai', 'payload', 'exploit', 'generator'],
      },

      // Hardware
      {
        id: 'hw-pi5',
        title: 'Raspberry Pi 5 Board & OS',
        category: 'hardware',
        categoryLabel: 'Hardware',
        description: 'Dedicated Pi 5 GPIO, NVMe SSD, and hardware control center.',
        icon: Cpu,
        targetTab: 'flash-drive',
        keywords: ['pi5', 'raspberrypi', 'hardware', 'gpio', 'nvme', 'ssd', 'board'],
      },
      {
        id: 'hw-gear',
        title: 'Hardware Gear & Inventory',
        category: 'hardware',
        categoryLabel: 'Hardware',
        description: 'Equipped cyber companion gear, antennas, SDRs, and tactical modules.',
        icon: Cpu,
        targetTab: 'hardware',
        keywords: ['gear', 'inventory', 'antennas', 'sdr', 'modules', 'equipment'],
      },
      {
        id: 'hw-heltec',
        title: 'Heltec T114 Mesh Radio',
        category: 'hardware',
        categoryLabel: 'Hardware',
        description: 'Meshtastic LoRa node integration and sub-GHz mesh comms.',
        icon: Radio,
        targetTab: 'hardware',
        keywords: ['heltec', 't114', 'meshtastic', 'lora', 'mesh', 'radio'],
      },
      {
        id: 'hw-nrf',
        title: 'nRF Sub-GHz Inspector',
        category: 'hardware',
        categoryLabel: 'Hardware',
        description: 'Inspect 433MHz, 868MHz, and 915MHz signals and replays.',
        icon: Radio,
        targetTab: 'hardware',
        keywords: ['nrf', 'subghz', '433', '868', '915', 'inspector', 'signals'],
      },
      {
        id: 'hw-ubertooth',
        title: 'Ubertooth One 2.4GHz Sniffer',
        category: 'hardware',
        categoryLabel: 'Hardware',
        description: 'Open source 2.4GHz wireless development and BLE packet sniffer.',
        icon: Bluetooth,
        targetTab: 'hardware',
        keywords: ['ubertooth', '2.4ghz', 'sniffer', 'bluetooth', 'hardware'],
      },

      // Tasks
      {
        id: 'task-akademia',
        title: 'Training Akademia Drills',
        category: 'tasks',
        categoryLabel: 'Tasks',
        description: 'Interactive cybersecurity lessons, quizzes, and skill mastery tracks.',
        icon: BookOpen,
        targetTab: 'akademia',
        keywords: ['training', 'akademia', 'drills', 'lessons', 'courses', 'skills'],
      },
      {
        id: 'task-arena',
        title: 'Versus CTF Arena',
        category: 'tasks',
        categoryLabel: 'Tasks',
        description: 'Monthly capture-the-flag competitions and tactical hacking challenges.',
        icon: CheckSquare,
        targetTab: 'arena',
        keywords: ['arena', 'ctf', 'competition', 'challenges', 'versus', 'hacking'],
      },
      {
        id: 'task-defense',
        title: 'Defense Lab & Gatorgotchi',
        category: 'tasks',
        categoryLabel: 'Tasks',
        description: 'Live intrusion detection, firewall checklists, and defensive posture.',
        icon: Shield,
        targetTab: 'defense',
        keywords: ['defense', 'gatorgotchi', 'firewall', 'intrusion', 'security'],
      },
      {
        id: 'task-tutorials',
        title: 'Step-by-Step Tutorials',
        category: 'tasks',
        categoryLabel: 'Tasks',
        description: 'Comprehensive guides on setting up PlatyPi OS, sniffers, and antennas.',
        icon: BookOpen,
        targetTab: 'tutorials',
        keywords: ['tutorials', 'guides', 'walkthrough', 'setup', 'learning'],
      },

      // Downloads
      {
        id: 'dl-os-apk',
        title: 'Pi 5 OS Image & Android APK',
        category: 'downloads',
        categoryLabel: 'Downloads',
        description: 'Download flashable Raspberry Pi OS image and Android APK installer.',
        icon: Download,
        targetTab: 'flash-drive',
        keywords: ['download', 'os', 'apk', 'image', 'flash', 'sd', 'installer'],
      },
      {
        id: 'dl-captures',
        title: 'Captures & Pcap Export',
        category: 'downloads',
        categoryLabel: 'Downloads',
        description: 'Export captured handshakes, packets, and logs into multi-pentest formats.',
        icon: Download,
        targetTab: 'captures',
        keywords: ['download', 'captures', 'pcap', 'export', 'logs', 'wireshark'],
      },
      {
        id: 'dl-keys',
        title: 'API Keys & Vault Settings',
        category: 'downloads',
        categoryLabel: 'Downloads',
        description: 'Configure API keys, AI model vault credentials, and secure sync.',
        icon: FileText,
        targetTab: 'api-keys',
        keywords: ['api', 'keys', 'vault', 'credentials', 'settings', 'sync'],
      },

      // Protocols & Categories
      {
        id: 'proto-wifi',
        title: 'Wi-Fi 802.11 / Deauth / WPA2',
        category: 'protocols',
        categoryLabel: 'Protocols',
        description: 'Wireless frames, beacon frames, deauthentication packets, and handshakes.',
        icon: Wifi,
        action: () => onOpenPacketViewer?.(),
        keywords: ['wifi', '802.11', 'deauth', 'wpa2', 'wpa3', 'handshake', 'beacon'],
      },
      {
        id: 'proto-ble',
        title: 'Bluetooth Low Energy (BLE)',
        category: 'protocols',
        categoryLabel: 'Protocols',
        description: 'BLE advertisements, GATT characteristics, scan responses, and services.',
        icon: Bluetooth,
        targetTab: 'ble-audio',
        keywords: ['ble', 'bluetooth', 'gatt', 'advertising', 'beacon', 'lowenergy'],
      },
      {
        id: 'proto-subghz',
        title: 'Sub-GHz RF & LoRa',
        category: 'protocols',
        categoryLabel: 'Protocols',
        description: '433MHz, 868MHz, 915MHzISM band transmissions and Meshtastic packets.',
        icon: Radio,
        targetTab: 'hardware',
        keywords: ['subghz', 'lora', '433mhz', '868mhz', '915mhz', 'ism', 'rf'],
      },
      {
        id: 'proto-tcp',
        title: 'TCP/IP, DNS & Tor Routing',
        category: 'protocols',
        categoryLabel: 'Protocols',
        description: 'Network transport layers, onion circuits, and packet filtering.',
        icon: Globe,
        targetTab: 'tor',
        keywords: ['tcp', 'ip', 'dns', 'tor', 'routing', 'network', 'packets'],
      },
    ],
    [onOpenPacketViewer]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((item) => {
      const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!q) return true;

      const titleMatch = item.title.toLowerCase().includes(q);
      const descMatch = item.description.toLowerCase().includes(q);
      const keywordMatch = item.keywords.some((kw) => kw.includes(q) || q.includes(kw));
      return titleMatch || descMatch || keywordMatch;
    });
  }, [query, selectedCategory, catalog]);

  // Handle outside click to close dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard shortcut Ctrl+K or /
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      } else if (e.key === 'Escape') {
        setIsOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSelect = (item: SearchItem) => {
    setIsOpen(false);
    setQuery('');
    if (item.action) {
      item.action();
    } else if (item.targetTab) {
      onNavigate(item.targetTab);
    }
  };

  const handleKeyDownInput = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % Math.max(1, filteredItems.length));
    } else if (e.key === 'Enter' && filteredItems.length > 0) {
      e.preventDefault();
      const item = filteredItems[selectedIndex] || filteredItems[0];
      if (item) handleSelect(item);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Search Input Bar */}
      <div className="relative flex items-center">
        <Search
          className="absolute left-3 w-4 h-4 text-[var(--cp-muted)] pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setSelectedIndex(0);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDownInput}
          placeholder="Search tools, hardware, tasks, downloads, protocols... (Ctrl+K)"
          aria-label="Global search for tools, hardware, tasks, downloads and protocols"
          className="w-full sm:w-64 md:w-80 lg:w-96 pl-9 pr-8 py-1.5 bg-[#11161D] border border-[var(--cp-border)] rounded-lg text-xs text-[#F8FAFC] placeholder-[var(--cp-muted)] focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all shadow-inner"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            className="absolute right-2.5 text-[var(--cp-muted)] hover:text-white"
            title="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span className="absolute right-2.5 hidden sm:inline-block px-1.5 py-0.5 rounded bg-[var(--cp-surface)] border border-[var(--cp-border)] font-mono text-[9px] text-[var(--cp-muted)]">
            ⌘K
          </span>
        )}
      </div>

      {/* Dropdown Results */}
      {isOpen && (
        <div
          role="listbox"
          aria-label="Search outcomes"
          className="absolute left-0 right-0 sm:left-auto sm:right-0 sm:w-[440px] mt-2 bg-[#0E131A] border border-[var(--cp-border)] rounded-xl shadow-2xl z-50 overflow-hidden backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-150"
        >
          {/* Protocol & Category Filter Chips */}
          <div className="flex items-center gap-1.5 p-2 bg-[#141B24] border-b border-[var(--cp-border)] overflow-x-auto scrollbar-none">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'tools', label: 'Tools' },
                { id: 'hardware', label: 'Hardware' },
                { id: 'tasks', label: 'Tasks' },
                { id: 'downloads', label: 'Downloads' },
                { id: 'protocols', label: 'Protocols' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setSelectedIndex(0);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-cyan-500/20 border border-cyan-500/50 text-cyan-300'
                    : 'bg-[#1A222D] text-[var(--cp-muted)] hover:text-white border border-transparent'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Results List */}
          <div className="max-h-80 overflow-y-auto p-1.5 space-y-1">
            {filteredItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--cp-muted)]">
                No matching tools, hardware, or protocols found for &ldquo;{query}&rdquo;
              </div>
            ) : (
              filteredItems.map((item, idx) => {
                const IconComponent = item.icon;
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={item.id}
                    role="option"
                    aria-selected={isSelected}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => handleSelect(item)}
                    className={`w-full text-left flex items-start gap-3 p-2.5 rounded-lg transition-all ${
                      isSelected
                        ? 'bg-cyan-950/40 border border-cyan-500/40 text-white shadow-sm'
                        : 'hover:bg-[#161F2B] border border-transparent text-[#CBD5E1]'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : 'bg-[#1A222D] text-[var(--cp-muted)]'
                      }`}
                    >
                      <IconComponent className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F8FAFC] truncate">
                          {item.title}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono tracking-wide uppercase shrink-0 ${
                            item.category === 'tools'
                              ? 'bg-blue-950 text-blue-300 border border-blue-800/50'
                              : item.category === 'hardware'
                                ? 'bg-amber-950 text-amber-300 border border-amber-800/50'
                                : item.category === 'tasks'
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/50'
                                  : item.category === 'downloads'
                                    ? 'bg-purple-950 text-purple-300 border border-purple-800/50'
                                    : 'bg-cyan-950 text-cyan-300 border border-cyan-800/50'
                          }`}
                        >
                          {item.categoryLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--cp-muted)] mt-0.5 line-clamp-1">
                        {item.description}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer shortcut guide */}
          <div className="flex items-center justify-between px-3 py-2 bg-[#121821] border-t border-[var(--cp-border)] text-[10px] text-[var(--cp-muted)]">
            <span>Use ↑↓ to navigate</span>
            <span>Press Enter to select</span>
            <span>Esc to close</span>
          </div>
        </div>
      )}
    </div>
  );
};
