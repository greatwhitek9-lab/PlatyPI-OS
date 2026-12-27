import React, { useState } from 'react';
import { ArrowUpRight, Check, Copy, Terminal, Wrench } from 'lucide-react';
import type { CompanionProfile } from '../data/seedData';
import { getCompanionToolsetProfile } from '../utils/portableDashboardEngine';

export interface CompanionToolsetPanelProps {
  profile: CompanionProfile;
  matchingCapturesCount: number;
  openAlertsCount: number;
  onLaunchTool: (tabId: string, cliCommand?: string) => void;
}

export const CompanionToolsetPanel: React.FC<CompanionToolsetPanelProps> = ({
  profile,
  matchingCapturesCount,
  openAlertsCount,
  onLaunchTool,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const toolset = getCompanionToolsetProfile(profile.id, profile.defaultTab);

  const handleCopyCli = async (toolId: string, command: string) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopiedId(toolId);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === toolId ? null : curr));
      }, 1600);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <section
      aria-label={`${profile.name} Quick-Access Toolset`}
      data-testid="companion-toolset-quick-access"
      className="bg-[#11161D] border border-[#24303D] rounded-xl overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-[#222D3A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-[#14B8A6] shrink-0" aria-hidden="true" />
            <h2 className="text-base font-display font-semibold text-[#F8FAFC] truncate">
              {profile.name} Quick-Access Toolset
            </h2>
          </div>
          <p className="text-xs text-[#9FB0C3] tabular-nums">
            <span>{toolset.domainTitle}</span>
            <span className="mx-1.5 opacity-50" aria-hidden="true">·</span>
            <span>{matchingCapturesCount} matching captures</span>
            <span className="mx-1.5 opacity-50" aria-hidden="true">·</span>
            <span>{openAlertsCount} open advisories</span>
          </p>
        </div>

        <button
          type="button"
          data-testid="toolset-open-primary-lab"
          onClick={() => onLaunchTool(profile.defaultTab)}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg bg-[#17202B] hover:bg-[#223041] border border-[#2C3A4C] text-xs font-semibold text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Open Primary Lab</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-[#222D3A]">
        {toolset.tools.map((tool) => (
          <div
            key={tool.id}
            data-testid={`toolset-item-${tool.id}`}
            className="bg-[#0D1218] p-4 flex flex-col justify-between gap-3"
          >
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#8A9DB2]">
                <span className="text-[#5EEAD4]">{tool.categoryLabel}</span>
                <span>{tool.tabId}</span>
              </div>
              <h3 className="text-sm font-semibold text-[#F8FAFC] leading-snug">
                {tool.title}
              </h3>
              <p className="text-xs text-[#9FB0C3] leading-relaxed">
                {tool.summary}
              </p>
              {tool.cliCommand && (
                <div className="flex items-center gap-1.5 pt-1 text-[11px] font-mono text-[#94A3B8] truncate">
                  <Terminal className="w-3 h-3 text-[#14B8A6] shrink-0" aria-hidden="true" />
                  <code className="truncate">{tool.cliCommand}</code>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                data-testid={`launch-tool-${tool.id}`}
                onClick={() => onLaunchTool(tool.tabId, tool.cliCommand)}
                className="flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-[#161E28] hover:bg-[#1F2B3A] border border-[#2B3848] text-xs font-semibold text-[#F8FAFC] inline-flex items-center justify-between gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <span className="truncate">{tool.actionLabel}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
              </button>

              {tool.cliCommand && (
                <button
                  type="button"
                  aria-label={`Copy CLI command for ${tool.title}`}
                  onClick={() => void handleCopyCli(tool.id, tool.cliCommand!)}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-[#11161D] hover:bg-[#18212C] border border-[#24303D] text-xs font-medium text-[#CBD5E1] inline-flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap cursor-pointer"
                >
                  {copiedId === tool.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#94A3B8]" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
