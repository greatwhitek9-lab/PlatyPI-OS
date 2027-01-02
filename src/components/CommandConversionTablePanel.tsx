import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  ClipboardPaste,
  Code2,
  Copy,
  Download,
  Loader2,
  Play,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  CONVERTER_PRESETS,
  ConversionCategory,
  ConversionLanguageId,
  convertAnyCommandToTable,
} from '../utils/commandConverterLogic';
import { downloadTextFile } from '../utils/browserDownload';
import type { StudioTargetLanguage } from '../utils/scriptStudioLogic';
import type { PublicAiWalletSnapshot } from '../utils/aiCoinWalletLogic';
import type { GotchiActorId, HybridRoutingMode } from '../utils/hybridRouterLogic';
import type { CompanionId } from '../data/seedData';
import { safeReadJsonResponse } from '../utils/geminiErrorLogic';

interface CommandConversionTablePanelProps {
  routingMode: HybridRoutingMode;
  sensitiveData: boolean;
  activeCompanion: CompanionId;
  ollamaModelOverrides?: Partial<Record<GotchiActorId, string>>;
  onWalletUpdated: (next: PublicAiWalletSnapshot) => void;
  onOpenTokenStore: (
    tab?: import('./UrbanPoacherTokenModal').UrbanPoacherModalTab,
    pauseNotice?: import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate | null
  ) => void;
  onLoadInSandbox: (code: string, targetLang: StudioTargetLanguage, summary: string) => void;
  onEarnGuardedXp: (
    companionId: CompanionId,
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => number;
}

type CategoryFilter = 'all' | ConversionCategory;

export const CommandConversionTablePanel: React.FC<CommandConversionTablePanelProps> = ({
  routingMode,
  sensitiveData,
  activeCompanion,
  ollamaModelOverrides,
  onWalletUpdated,
  onOpenTokenStore,
  onLoadInSandbox,
  onEarnGuardedXp,
}) => {
  const [pasteInput, setPasteInput] = useState<string>(CONVERTER_PRESETS[0].sample);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiOverrides, setAiOverrides] = useState<{
    sourceInput: string;
    detectedSource: string;
    summary: string;
    conversions: Partial<Record<ConversionLanguageId, string>>;
  } | null>(null);

  const deterministicResult = useMemo(
    () => convertAnyCommandToTable(pasteInput),
    [pasteInput]
  );

  const activeAiForCurrentInput =
    aiOverrides && aiOverrides.sourceInput === pasteInput.trim() ? aiOverrides : null;

  const displayRows = useMemo(() => {
    const merged = deterministicResult.rows.map((row) => {
      const aiCode = activeAiForCurrentInput?.conversions?.[row.spec.id];
      if (typeof aiCode === 'string' && aiCode.trim()) {
        return {
          ...row,
          code: aiCode.trim(),
          notes: `AI Smart Convert · ${row.spec.runtimeLabel}`,
        };
      }
      return row;
    });

    if (categoryFilter === 'all') return merged;
    return merged.filter((row) => row.spec.category === categoryFilter);
  }, [deterministicResult.rows, activeAiForCurrentInput, categoryFilter]);

  const handleInputChange = (nextVal: string) => {
    setPasteInput(nextVal);
    setErrorMessage('');
    setStatusMessage('');
  };

  const handlePasteFromClipboard = async () => {
    setErrorMessage('');
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setStatusMessage('Clipboard appears empty. Paste directly into the text box below.');
        return;
      }
      setPasteInput(text);
      setStatusMessage('Pasted clipboard contents and updated all 10 language rows.');
    } catch {
      setStatusMessage('Browser clipboard read blocked — click inside the text box and press Ctrl+V / Cmd+V.');
    }
  };

  const handleClearInput = () => {
    setPasteInput('');
    setAiOverrides(null);
    setErrorMessage('');
    setStatusMessage('');
  };

  const handleCopyRow = async (id: ConversionLanguageId, label: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setStatusMessage(`Copied ${label} output to clipboard.`);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      setStatusMessage(`Clipboard blocked — select the ${label} code box and press Ctrl+C.`);
    }
  };

  const handleDownloadRow = (id: ConversionLanguageId, ext: string, name: string, code: string) => {
    const filename = `platypi_converted_${id}${ext}`;
    downloadTextFile(code, filename, 'text/plain;charset=utf-8');
    setStatusMessage(`Downloaded ${filename} (${name}).`);
  };

  const handleAiSmartConvert = async () => {
    const cleaned = pasteInput.trim();
    if (!cleaned) {
      setErrorMessage('Paste a command, terminal error log, or code snippet before running AI Smart Convert.');
      return;
    }
    if (deterministicResult.blocked) {
      setErrorMessage(deterministicResult.blockedReason || 'Blocked by defensive safety filter.');
      return;
    }

    setAiLoading(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const resp = await fetch('/api/convert-command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: cleaned,
          routingMode,
          sensitiveData,
          companion: activeCompanion,
          ollamaModelOverrides,
        }),
      });
      const { data } = await safeReadJsonResponse<Record<string, any>>(resp);
      if (data?.wallet) {
        onWalletUpdated(data.wallet as PublicAiWalletSnapshot);
      }
      if (!resp.ok || !data) {
        if (data?.code === 'MONTHLY_COIN_LIMIT_REACHED') {
          const est = data?.pauseEstimate as
            | import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate
            | undefined;
          setErrorMessage(
            est?.message || data.error || 'Task paused safely: insufficient Urban Poacher Tokens.'
          );
          onOpenTokenStore('store', est ?? null);
          return;
        }
        setErrorMessage(
          data?.error ||
            `AI Smart Convert returned HTTP ${resp.status}. Offline rule-based conversion remains active.`
        );
        return;
      }

      setAiOverrides({
        sourceInput: cleaned,
        detectedSource: typeof data.detectedSource === 'string' ? data.detectedSource : 'AI Smart Translated',
        summary: typeof data.summary === 'string' ? data.summary : 'Translated across all 10 top languages.',
        conversions: (data.conversions ?? {}) as Partial<Record<ConversionLanguageId, string>>,
      });
      setStatusMessage(data.summary || 'AI Smart Convert updated all 10 languages in the conversion table.');
      onEarnGuardedXp(
        activeCompanion,
        `converter:smart:${activeCompanion}`,
        12,
        'cooldown',
        'Completed 10-language AI Smart Conversion (+12 XP).',
        30_000
      );
    } catch {
      setErrorMessage('Could not reach the server-side translator. Offline rule-based table rows remain active.');
    } finally {
      setAiLoading(false);
    }
  };

  const detectedHeaderLabel = activeAiForCurrentInput
    ? `AI Translated (${activeAiForCurrentInput.detectedSource})`
    : deterministicResult.detectedLabel;

  return (
    <section
      aria-label="Universal Command and Language Conversion Table"
      data-testid="command-conversion-table-section"
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#222D3A] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#14B8A6]">
            <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Universal Paste-to-Any-Language Command Matrix</span>
          </div>
          <h2 className="text-xl font-display font-bold text-[#F8FAFC]">
            Universal Command &amp; Coding Language Conversion Table
          </h2>
          <p className="text-xs sm:text-sm text-[#9FB0C3] max-w-3xl">
            Copy and paste any command, terminal error log, Wireshark display filter, or code snippet below to convert it instantly across the top terminal shells (Bash/Termux, PowerShell, CMD, Zsh) and programming languages (Python, Node.js, Google Apps Script, Go, Rust, C#).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            data-testid="converter-detected-source"
            className="px-3 py-1.5 rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-xs font-mono text-[#5EEAD4]"
          >
            Source: {detectedHeaderLabel}
          </span>
        </div>
      </div>

      {/* Copy & Paste Input Box + Controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="universal-converter-input"
            className="text-xs font-semibold text-[#F8FAFC]"
          >
            Copy &amp; Paste Any Command, Error Paste, Filter, or Code Snippet
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePasteFromClipboard()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] transition-colors"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              Paste Clipboard
            </button>
            <button
              type="button"
              onClick={handleClearInput}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#CBD5E1] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear
            </button>
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void handleAiSmartConvert()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] disabled:opacity-60 text-white transition-colors"
            >
              {aiLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {aiLoading ? 'Translating 10 Languages...' : 'AI Smart Convert (10 Languages)'}
            </button>
          </div>
        </div>

        <textarea
          id="universal-converter-input"
          rows={4}
          value={pasteInput}
          onChange={(e) => handleInputChange(e.target.value)}
          spellCheck={false}
          placeholder="Paste anything here — e.g. netsh wlan show interfaces, ss -tulnp, et-NetFirewallProfile..., a Wireshark display filter, Python subprocess, Node.js, Go, or Rust code..."
          className="w-full p-3.5 rounded-lg bg-[#090C10] border border-[#2C3A4B] text-[#F8FAFC] placeholder:text-[#64748B] font-mono text-xs leading-relaxed focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
        />

        {/* Quick Sample Presets + Category Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#8A9DB2] mr-1">Try sample:</span>
            {CONVERTER_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  handleInputChange(preset.sample);
                  setStatusMessage(`Loaded sample "${preset.label}" and converted across 10 languages.`);
                }}
                className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-[#2C3A4B] bg-[#0B0F14] hover:border-[#14B8A6] text-[#CBD5E1] hover:text-white transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Filter conversion table by language category"
            className="inline-flex items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg self-start md:self-auto"
          >
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              aria-pressed={categoryFilter === 'all'}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                categoryFilter === 'all'
                  ? 'bg-[#14B8A6] text-[#041412]'
                  : 'text-[#9FB0C3] hover:text-white'
              }`}
            >
              All ({deterministicResult.rows.length || 10})
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter('terminal')}
              aria-pressed={categoryFilter === 'terminal'}
              className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                categoryFilter === 'terminal'
                  ? 'bg-[#14B8A6] text-[#041412]'
                  : 'text-[#9FB0C3] hover:text-white'
              }`}
            >
              <Terminal className="w-3 h-3" aria-hidden="true" />
              Terminals (4)
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter('coding')}
              aria-pressed={categoryFilter === 'coding'}
              className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                categoryFilter === 'coding'
                  ? 'bg-[#14B8A6] text-[#041412]'
                  : 'text-[#9FB0C3] hover:text-white'
              }`}
            >
              <Code2 className="w-3 h-3" aria-hidden="true" />
              Coding (6)
            </button>
          </div>
        </div>
      </div>

      {/* Notices & Guardrails */}
      {deterministicResult.repairNotices.length > 0 && (
        <div
          role="status"
          data-testid="converter-repair-notice"
          className="p-3 rounded-lg bg-[#14B8A6]/10 border border-[#14B8A6]/35 text-xs text-[#CCFBF1] space-y-1"
        >
          <p className="font-semibold">Auto-Repaired Pasted Input:</p>
          <ul className="list-disc pl-4 space-y-0.5">
            {deterministicResult.repairNotices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
        </div>
      )}

      {(deterministicResult.blocked || errorMessage) && (
        <div
          role="alert"
          data-testid="converter-error-alert"
          className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#EF4444]/12 border border-[#EF4444]/40 text-xs text-[#FCA5A5]"
        >
          <ShieldAlert className="w-4 h-4 text-[#F87171] shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            {deterministicResult.blocked
              ? deterministicResult.blockedReason
              : errorMessage}
          </span>
        </div>
      )}

      {statusMessage && !errorMessage && !deterministicResult.blocked && (
        <div
          role="status"
          className="p-3 rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-xs text-[#5EEAD4]"
        >
          {statusMessage}
        </div>
      )}

      {/* Conversion Table Output */}
      {!pasteInput.trim() ? (
        <div
          data-testid="converter-empty-state"
          className="rounded-lg border border-dashed border-[#2C3A4B] bg-[#0B0F14] p-6 text-center space-y-2"
        >
          <p className="text-sm font-semibold text-[#F8FAFC]">
            Paste a command or code snippet above to populate the 10-language conversion table
          </p>
          <p className="text-xs text-[#8A9DB2]">
            Supports Bash / Termux, PowerShell, Windows CMD, Zsh, Python 3, Node.js, Google Apps Script (.gs), Go, Rust, and C#.
          </p>
        </div>
      ) : deterministicResult.blocked ? null : (
        <div className="overflow-x-auto rounded-lg border border-[#222D3A] bg-[#090C10]">
          <table
            data-testid="command-conversion-table"
            className="w-full text-left border-collapse"
          >
            <thead>
              <tr className="border-b border-[#222D3A] bg-[#0D131A] text-[11px] font-mono uppercase tracking-wider text-[#9FB0C3]">
                <th scope="col" className="py-3 px-4 w-48">
                  Language / Shell
                </th>
                <th scope="col" className="py-3 px-4">
                  Converted Command / Code
                </th>
                <th scope="col" className="py-3 px-4 w-60 hidden xl:table-cell">
                  Target Runtime Notes
                </th>
                <th scope="col" className="py-3 px-4 w-44 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1B2430] text-xs">
              {displayRows.map((row) => {
                const isCopied = copiedId === row.spec.id;
                const sandboxTarget: StudioTargetLanguage =
                  row.spec.sandboxTarget ?? 'Bash';
                return (
                  <tr
                    key={row.spec.id}
                    data-testid={`conversion-row-${row.spec.id}`}
                    className="align-top hover:bg-[#0E141C] transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#F8FAFC]">
                          {row.spec.name}
                        </span>
                        <span className="font-mono text-[11px] text-[#14B8A6]">
                          {row.spec.extension}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#8A9DB2] mt-0.5">
                        {row.spec.runtimeLabel}
                      </div>
                      <div className="text-[11px] text-[#9FB0C3] mt-1 xl:hidden">
                        {row.notes}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <pre className="p-2.5 rounded-md bg-[#06080B] border border-[#1E2936] text-[#E2E8F0] font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                        <code>{row.code}</code>
                      </pre>
                    </td>

                    <td className="py-3.5 px-4 text-[#9FB0C3] leading-relaxed hidden xl:table-cell">
                      {row.notes}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          aria-label={`Copy ${row.spec.name}`}
                          onClick={() =>
                            void handleCopyRow(row.spec.id, row.spec.name, row.code)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#2C3A4B] bg-[#11161D] hover:border-[#14B8A6] text-[#EDF2F7] text-[11px] font-medium transition-colors"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" aria-hidden="true" />
                              Copy
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          aria-label={`Download ${row.spec.name}`}
                          onClick={() =>
                            handleDownloadRow(
                              row.spec.id,
                              row.spec.extension,
                              row.spec.name,
                              row.code
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#2C3A4B] bg-[#11161D] hover:border-[#14B8A6] text-[#CBD5E1] text-[11px] font-medium transition-colors"
                        >
                          <Download className="w-3 h-3 text-[#14B8A6]" aria-hidden="true" />
                          Save
                        </button>

                        {row.spec.sandboxTarget && (
                          <button
                            type="button"
                            aria-label={`Load ${row.spec.name} in Sandbox`}
                            onClick={() =>
                              onLoadInSandbox(
                                row.code,
                                sandboxTarget,
                                `Loaded converted ${row.spec.name} output from Universal Conversion Table.`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#14B8A6]/15 border border-[#14B8A6]/45 hover:bg-[#14B8A6]/25 text-[#5EEAD4] text-[11px] font-semibold transition-colors"
                          >
                            <Play className="w-3 h-3" aria-hidden="true" />
                            Sandbox
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
