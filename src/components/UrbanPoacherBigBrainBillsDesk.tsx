import React, { useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Coins,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { PublicAiWalletSnapshot } from '../utils/aiCoinWalletLogic';
import type { PoacherLedgerEntry } from '../utils/poacherCoinLedgerLogic';
import {
  BIG_BRAIN_BILL_PRESETS,
  formatUsdFromCents,
  upcToUsdCentsAtRate,
  usdCentsToUpcAtRate,
  type BigBrainBillRecord,
  type BigBrainPauseEstimate,
  type LiveAiBigBrainRate,
} from '../utils/urbanPoacherStoreLogic';
import { safeReadJsonResponse } from '../utils/geminiErrorLogic';

interface UrbanPoacherBigBrainBillsDeskProps {
  wallet: PublicAiWalletSnapshot | null;
  liveRate: LiveAiBigBrainRate;
  autoPayEnabled: boolean;
  bills: BigBrainBillRecord[];
  activePauseNotice: BigBrainPauseEstimate | null;
  onBillsStateUpdated: (payload: {
    autoPayEnabled?: boolean;
    bills?: BigBrainBillRecord[];
    wallet?: PublicAiWalletSnapshot;
    receipt?: PoacherLedgerEntry;
    pauseEstimate?: BigBrainPauseEstimate | null;
    message?: string;
  }) => void;
  onRequestAddTokens: (estimate: BigBrainPauseEstimate) => void;
  onFeedback: (feedback: { kind: 'ok' | 'err'; text: string }) => void;
}

export const UrbanPoacherBigBrainBillsDesk: React.FC<UrbanPoacherBigBrainBillsDeskProps> = ({
  wallet,
  liveRate,
  autoPayEnabled,
  bills,
  activePauseNotice,
  onBillsStateUpdated,
  onRequestAddTokens,
  onFeedback,
}) => {
  const [toggleBusy, setToggleBusy] = useState(false);
  const [billBusyId, setBillBusyId] = useState<string | null>(null);
  const [inputMode, setInputMode] = useState<'tokens' | 'usd'>('tokens');
  const [customServiceName, setCustomServiceName] = useState('AI Big Brain Compute Invoice');
  const [customTokens, setCustomTokens] = useState('150');
  const [customUsd, setCustomUsd] = useState('1.50');
  const [customSubmitting, setCustomSubmitting] = useState(false);

  const freeRemaining = wallet?.freeCoinsRemaining ?? 0;
  const purchasedTokens = wallet?.purchasedTokens ?? 0;
  const totalAvailable = freeRemaining + purchasedTokens;

  const customPreviewUpc =
    inputMode === 'tokens'
      ? Math.max(1, Math.floor(Number(customTokens) || 0))
      : Math.max(1, usdCentsToUpcAtRate(Math.round((Number(customUsd) || 0) * 100), liveRate));
  const customPreviewUsd = formatUsdFromCents(upcToUsdCentsAtRate(customPreviewUpc, liveRate));

  const handleToggleAutoPay = async () => {
    setToggleBusy(true);
    try {
      const resp = await fetch('/api/ai-wallet/big-brain-bills/auto-pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !autoPayEnabled }),
      });
      const { data } = await safeReadJsonResponse<{
        ok?: boolean;
        autoPayEnabled?: boolean;
        wallet?: PublicAiWalletSnapshot;
        message?: string;
        error?: string;
      }>(resp);
      if (!resp.ok || !data?.ok) {
        onFeedback({ kind: 'err', text: data?.error || 'Could not update Auto-Pay setting.' });
        return;
      }
      onBillsStateUpdated({
        autoPayEnabled: data.autoPayEnabled,
        wallet: data.wallet,
        message: data.message,
      });
    } catch (err) {
      onFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error updating Auto-Pay.',
      });
    } finally {
      setToggleBusy(false);
    }
  };

  const submitBigBrainBill = async (params: {
    key: string;
    serviceName: string;
    description: string;
    inputMode: 'tokens' | 'usd';
    tokens?: number;
    usdAmount?: number;
  }) => {
    setBillBusyId(params.key);
    try {
      const resp = await fetch('/api/ai-wallet/big-brain-bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceName: params.serviceName,
          description: params.description,
          inputMode: params.inputMode,
          tokens: params.tokens,
          usdAmount: params.usdAmount,
        }),
      });
      const { data } = await safeReadJsonResponse<{
        ok?: boolean;
        paused?: boolean;
        error?: string;
        pauseEstimate?: BigBrainPauseEstimate;
        bill?: BigBrainBillRecord;
        bills?: BigBrainBillRecord[];
        receipt?: PoacherLedgerEntry;
        wallet?: PublicAiWalletSnapshot;
        message?: string;
      }>(resp);

      if (resp.status === 402 || data?.paused) {
        onBillsStateUpdated({
          bills: data?.bills,
          wallet: data?.wallet,
          pauseEstimate: data?.pauseEstimate ?? null,
        });
        onFeedback({
          kind: 'err',
          text:
            data?.pauseEstimate?.message ||
            data?.error ||
            'Task paused safely with zero overdraft.',
        });
        return;
      }

      if (!resp.ok || !data?.ok) {
        onFeedback({ kind: 'err', text: data?.error || 'Could not settle Big Brain bill.' });
        return;
      }

      onBillsStateUpdated({
        bills: data.bills,
        wallet: data.wallet,
        receipt: data.receipt,
        pauseEstimate: null,
        message: data.message,
      });
    } catch (err) {
      onFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error submitting Big Brain bill.',
      });
    } finally {
      setBillBusyId(null);
    }
  };

  const handleResumeBill = async (billId: string) => {
    setBillBusyId(`resume-${billId}`);
    try {
      const resp = await fetch(`/api/ai-wallet/big-brain-bills/${encodeURIComponent(billId)}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const { data } = await safeReadJsonResponse<{
        ok?: boolean;
        paused?: boolean;
        error?: string;
        pauseEstimate?: BigBrainPauseEstimate;
        bills?: BigBrainBillRecord[];
        receipt?: PoacherLedgerEntry;
        wallet?: PublicAiWalletSnapshot;
        message?: string;
      }>(resp);

      if (resp.status === 402 || data?.paused) {
        onBillsStateUpdated({
          bills: data?.bills,
          wallet: data?.wallet,
          pauseEstimate: data?.pauseEstimate ?? null,
        });
        onFeedback({
          kind: 'err',
          text: data?.pauseEstimate?.message || data?.error || 'Still short on balance — paused safely.',
        });
        return;
      }

      if (!resp.ok || !data?.ok) {
        onFeedback({ kind: 'err', text: data?.error || 'Could not pay queued bill.' });
        return;
      }

      onBillsStateUpdated({
        bills: data.bills,
        wallet: data.wallet,
        receipt: data.receipt,
        pauseEstimate: null,
        message: data.message,
      });
    } catch (err) {
      onFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error resuming bill.',
      });
    } finally {
      setBillBusyId(null);
    }
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomSubmitting(true);
    await submitBigBrainBill({
      key: 'custom',
      serviceName: customServiceName.trim() || 'AI Big Brain Token Bill',
      description: `Custom AI Big Brain charge (${customPreviewUpc.toLocaleString()} UPC / ${customPreviewUsd})`,
      inputMode,
      tokens: inputMode === 'tokens' ? Number(customTokens) : undefined,
      usdAmount: inputMode === 'usd' ? Number(customUsd) : undefined,
    });
    setCustomSubmitting(false);
  };

  return (
    <div className="space-y-5" data-testid="big-brain-bills-tab">
      {/* Seamless Auto-Pay + Strict Zero-Overdraft Header */}
      <div className="rounded-xl border border-emerald-500/35 bg-gradient-to-r from-emerald-950/35 via-slate-950 to-sky-950/30 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Brain className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-extrabold text-white">
              Seamless AI Big Brain Billing · Strict Zero-Overdraft Protection
            </h3>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[10px] font-mono font-bold text-emerald-300">
              1:1 UPC = AI Big Brain Token
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Every AI Big Brain bill automatically draws from your synced{' '}
            <strong className="text-emerald-300">Free Monthly Big Brain Tokens</strong> first, then
            your <strong className="text-amber-300">Urban Poacher Tokens</strong>. Your balance{' '}
            <strong className="text-white">never goes negative</strong> — if a task exceeds your
            balance, it pauses cleanly and tells you the exact approximate tokens needed to finish.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
              Spendable Balance
            </div>
            <div className="font-mono text-sm font-black text-amber-300">
              {totalAvailable.toLocaleString()} UPC
            </div>
            <div className="text-[10px] text-slate-400">
              {freeRemaining.toLocaleString()} free + {purchasedTokens.toLocaleString()} paid
            </div>
          </div>
          <button
            type="button"
            disabled={toggleBusy}
            data-testid="big-brain-autopay-toggle"
            onClick={handleToggleAutoPay}
            className={`px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors flex items-center gap-1.5 ${
              autoPayEnabled
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            {autoPayEnabled ? 'Auto-Pay: ON' : 'Auto-Pay: Manual'}
          </button>
        </div>
      </div>

      {/* Strict Zero-Overdraft Paused Banner */}
      {activePauseNotice && (
        <div
          data-testid="big-brain-paused-banner"
          role="alert"
          className="rounded-xl border border-amber-400/70 bg-gradient-to-r from-amber-950/65 via-rose-950/45 to-slate-950 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <PauseCircle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                  Task Paused Safely · Zero Overdraft Enforced
                </div>
                <p className="text-xs text-slate-100 leading-relaxed">
                  {activePauseNotice.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="paused-add-tokens-btn"
              onClick={() => onRequestAddTokens(activePauseNotice)}
              className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors shrink-0 flex items-center gap-1.5"
            >
              <Coins className="w-4 h-4" />
              Add ~{activePauseNotice.recommendedTopUpUpc.toLocaleString()} Tokens (
              {activePauseNotice.recommendedTopUpUsdFormatted}) to Finish
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
            <div className="rounded-lg bg-slate-950/80 border border-slate-800 px-2.5 py-1.5">
              <span className="text-slate-400 block text-[10px]">Required for Task</span>
              <strong className="text-white">{activePauseNotice.requiredUpc.toLocaleString()} UPC</strong>
            </div>
            <div className="rounded-lg bg-slate-950/80 border border-slate-800 px-2.5 py-1.5">
              <span className="text-slate-400 block text-[10px]">Available Balance</span>
              <strong className="text-emerald-300">
                {activePauseNotice.availableUpc.toLocaleString()} UPC
              </strong>
            </div>
            <div className="rounded-lg bg-slate-950/80 border border-slate-800 px-2.5 py-1.5">
              <span className="text-slate-400 block text-[10px]">Exact Shortfall</span>
              <strong className="text-rose-300">
                {activePauseNotice.shortfallUpc.toLocaleString()} UPC
              </strong>
            </div>
            <div className="rounded-lg bg-slate-950/80 border border-amber-500/35 px-2.5 py-1.5">
              <span className="text-amber-300 block text-[10px]">Approx. Needed to Finish</span>
              <strong className="text-amber-200">
                ~{activePauseNotice.recommendedTopUpUpc.toLocaleString()} UPC (
                {activePauseNotice.recommendedTopUpUsdFormatted})
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* 3 One-Click Preset AI Big Brain Bills */}
      <div className="space-y-2">
        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
          Live AI Big Brain Workload Bills (Auto-Settle or Zero-Overdraft Pause)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {BIG_BRAIN_BILL_PRESETS.map((preset) => {
            const usdFormatted = formatUsdFromCents(upcToUsdCentsAtRate(preset.tokens, liveRate));
            const willPause = totalAvailable < preset.tokens;
            return (
              <div
                key={preset.id}
                className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black text-amber-300">
                      {preset.tokens.toLocaleString()} UPC
                    </span>
                    <span className="font-mono text-[11px] text-emerald-300">{usdFormatted}</span>
                  </div>
                  <div className="text-sm font-bold text-white">{preset.serviceName}</div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{preset.description}</p>
                </div>
                <button
                  type="button"
                  data-testid={`big-brain-preset-${preset.id}`}
                  disabled={billBusyId !== null}
                  onClick={() =>
                    void submitBigBrainBill({
                      key: preset.id,
                      serviceName: preset.serviceName,
                      description: preset.description,
                      inputMode: 'tokens',
                      tokens: preset.tokens,
                    })
                  }
                  className={`w-full py-2 rounded-lg text-xs font-extrabold transition-colors disabled:opacity-50 ${
                    willPause
                      ? 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 text-amber-200'
                      : 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/45 text-emerald-200'
                  }`}
                >
                  {billBusyId === preset.id
                    ? 'Processing Bill...'
                    : willPause
                    ? `Run & Test Zero-Overdraft Pause (${preset.tokens} UPC)`
                    : `Auto-Pay ${preset.tokens} UPC (${usdFormatted})`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Custom Big Brain Bill Submission */}
      <form
        onSubmit={handleCustomSubmit}
        className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
            Charge / Settle Custom AI Big Brain Token Bill
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setInputMode('tokens')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold border ${
                inputMode === 'tokens'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              Bill in Tokens
            </button>
            <button
              type="button"
              onClick={() => setInputMode('usd')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold border ${
                inputMode === 'usd'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              Bill in USD ($)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Big Brain Task / Invoice Name
            </label>
            <input
              type="text"
              value={customServiceName}
              onChange={(e) => setCustomServiceName(e.target.value)}
              maxLength={100}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {inputMode === 'tokens' ? 'AI Big Brain Tokens (1:1 UPC)' : 'Bill Amount ($ USD)'}
            </label>
            {inputMode === 'tokens' ? (
              <input
                type="number"
                min={1}
                max={100000}
                value={customTokens}
                onChange={(e) => setCustomTokens(e.target.value)}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono font-bold text-amber-300 focus:outline-none focus:border-emerald-400"
              />
            ) : (
              <input
                type="number"
                min={0.01}
                max={500}
                step="0.01"
                value={customUsd}
                onChange={(e) => setCustomUsd(e.target.value)}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono font-bold text-emerald-300 focus:outline-none focus:border-emerald-400"
              />
            )}
          </div>

          <div className="flex flex-col justify-end">
            <button
              type="submit"
              disabled={customSubmitting || billBusyId !== null}
              className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold transition-colors"
            >
              {customSubmitting
                ? 'Settling...'
                : `Settle ${customPreviewUpc.toLocaleString()} UPC (${customPreviewUsd})`}
            </button>
          </div>
        </div>
      </form>

      {/* Big Brain Bills History */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
            AI Big Brain Billing History ({bills.length})
          </h4>
          <span className="text-[11px] text-slate-400 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Zero Overdraft Audited
          </span>
        </div>

        {bills.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
            No AI Big Brain bills yet. Trigger a preset workload above or run any AI feature to see
            seamless automatic UPC billing in action.
          </div>
        ) : (
          <div className="space-y-2">
            {bills.slice(0, 12).map((bill) => (
              <div
                key={bill.id}
                className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-white">{bill.id}</span>
                    <span className="text-xs font-bold text-slate-200">{bill.serviceName}</span>
                    {bill.status === 'paid' ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold text-emerald-300 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Paid Automatically
                      </span>
                    ) : bill.status === 'paused-insufficient-balance' ? (
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/45 text-[10px] font-bold text-amber-300 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        Paused — Zero Overdraft
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/40 text-[10px] font-bold text-sky-300">
                        Pending Manual Pay
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {bill.requiredUpc.toLocaleString()} UPC ({bill.usdFormatted})
                    {bill.status === 'paid'
                      ? ` · Paid: ${bill.paidFromFreeMonthly} free + ${bill.paidFromPurchasedUpc} UPC${
                          bill.receiptId ? ` · ${bill.receiptId}` : ''
                        }`
                      : bill.pauseEstimate
                      ? ` · Shortfall: ${bill.pauseEstimate.shortfallUpc.toLocaleString()} UPC (add ~${bill.pauseEstimate.recommendedTopUpUpc.toLocaleString()} UPC)`
                      : ''}
                  </div>
                </div>

                {bill.status !== 'paid' && (
                  <div className="flex items-center gap-2 shrink-0">
                    {bill.pauseEstimate && (
                      <button
                        type="button"
                        onClick={() => onRequestAddTokens(bill.pauseEstimate!)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold"
                      >
                        Add ~{bill.pauseEstimate.recommendedTopUpUpc} UPC
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={billBusyId !== null}
                      onClick={() => void handleResumeBill(bill.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/45 text-emerald-200 text-[11px] font-extrabold flex items-center gap-1"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      {billBusyId === `resume-${bill.id}` ? 'Resuming...' : 'Resume & Pay'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
