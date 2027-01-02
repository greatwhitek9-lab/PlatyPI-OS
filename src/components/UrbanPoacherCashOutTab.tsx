import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Landmark,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { PublicAiWalletSnapshot } from '../utils/aiCoinWalletLogic';
import type { PoacherLedgerEntry } from '../utils/poacherCoinLedgerLogic';
import {
  CASHOUT_PAYOUT_METHODS,
  FINCEN_SINGLE_TX_CASHOUT_CAP_CENTS,
  IRS_1099_ANNUAL_THRESHOLD_CENTS,
  MIN_CASHOUT_USD_CENTS,
  URBAN_POACHER_LEGAL_PILLARS,
  containsSensitiveRawPaymentNumber,
  formatUsdFromCents,
  upcToUsdCentsAtRate,
  type CashOutPayoutMethodId,
  type LiveAiBigBrainRate,
} from '../utils/urbanPoacherStoreLogic';
import { safeReadJsonResponse } from '../utils/geminiErrorLogic';

interface UrbanPoacherCashOutTabProps {
  wallet: PublicAiWalletSnapshot | null;
  liveRate: LiveAiBigBrainRate;
  ytdCashOutUsdCents: number;
  onCashOutCompleted: (payload: {
    wallet?: PublicAiWalletSnapshot;
    receipt?: PoacherLedgerEntry;
    ytdCashOutUsdCents?: number;
    message: string;
  }) => void;
  onFeedback: (feedback: { kind: 'ok' | 'err'; text: string }) => void;
}

export const UrbanPoacherCashOutTab: React.FC<UrbanPoacherCashOutTabProps> = ({
  wallet,
  liveRate,
  ytdCashOutUsdCents,
  onCashOutCompleted,
  onFeedback,
}) => {
  const [payoutMethod, setPayoutMethod] = useState<CashOutPayoutMethodId>('paypal-venmo-payout');
  const [tokensInput, setTokensInput] = useState<string>('100');
  const [holderName, setHolderName] = useState<string>('');
  const [payoutDestination, setPayoutDestination] = useState<string>('');
  const [legalAttestationAccepted, setLegalAttestationAccepted] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [latestCashOut, setLatestCashOut] = useState<{
    payoutReference: string;
    usdFormatted: string;
    receiptId?: string;
    irs1099Required: boolean;
  } | null>(null);

  const redeemableTokens = wallet?.purchasedTokens ?? 0;
  const freeMonthlyTokens = wallet?.freeCoinsRemaining ?? 0;
  const requestedTokens = Math.max(0, Math.floor(Number(tokensInput) || 0));
  const payoutUsdCents = useMemo(
    () => upcToUsdCentsAtRate(requestedTokens, liveRate),
    [requestedTokens, liveRate]
  );
  const rawPaymentBlocked = useMemo(
    () => containsSensitiveRawPaymentNumber(payoutDestination),
    [payoutDestination]
  );
  const selectedMethodObj =
    CASHOUT_PAYOUT_METHODS.find((m) => m.id === payoutMethod) ?? CASHOUT_PAYOUT_METHODS[0];

  const projectedYtdCents = ytdCashOutUsdCents + payoutUsdCents;
  const willCrossIrs1099 = projectedYtdCents >= IRS_1099_ANNUAL_THRESHOLD_CENTS;
  const exceedsSingleCap = payoutUsdCents > FINCEN_SINGLE_TX_CASHOUT_CAP_CENTS;
  const belowMin = requestedTokens > 0 && payoutUsdCents < MIN_CASHOUT_USD_CENTS;

  const handleSubmitCashOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rawPaymentBlocked) return;
    setSubmitting(true);
    try {
      const resp = await fetch('/api/ai-wallet/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tokens: requestedTokens,
          payoutMethod,
          holderName: holderName.trim(),
          payoutDestination: payoutDestination.trim(),
          legalAttestationAccepted,
        }),
      });
      const { data } = await safeReadJsonResponse<{
        ok?: boolean;
        error?: string;
        payoutReference?: string;
        usdFormatted?: string;
        irs1099Required?: boolean;
        ytdCashOutUsdCents?: number;
        wallet?: PublicAiWalletSnapshot;
        receipt?: PoacherLedgerEntry;
        message?: string;
      }>(resp);

      if (!resp.ok || !data?.ok) {
        onFeedback({
          kind: 'err',
          text: data?.error || 'Cash-out request could not be completed.',
        });
        return;
      }

      setLatestCashOut({
        payoutReference: data.payoutReference || 'CSH-OK',
        usdFormatted: data.usdFormatted || formatUsdFromCents(payoutUsdCents),
        receiptId: data.receipt?.receiptId,
        irs1099Required: Boolean(data.irs1099Required),
      });
      setPayoutDestination('');
      onCashOutCompleted({
        wallet: data.wallet,
        receipt: data.receipt,
        ytdCashOutUsdCents: data.ytdCashOutUsdCents,
        message: data.message || 'Urban Poacher Tokens redeemed for USD.',
      });
    } catch (err) {
      onFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error processing USD cash-out.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="cashout-legal-tab">
      {/* Live Parity & Redeemable vs Non-Redeemable Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3.5">
          <div className="text-[10px] uppercase tracking-wider font-bold text-emerald-300">
            Redeemable Holder Balance (Purchased / Received)
          </div>
          <div className="font-mono text-lg font-black text-white mt-1">
            {redeemableTokens.toLocaleString()} UPC
          </div>
          <div className="font-mono text-xs font-bold text-emerald-300 mt-0.5">
            Cash-Out Value: {formatUsdFromCents(upcToUsdCentsAtRate(redeemableTokens, liveRate))}{' '}
            USD (0% fee)
          </div>
        </div>

        <div className="rounded-xl border border-slate-700/80 bg-slate-950/75 p-3.5">
          <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
            Free Monthly Big Brain Compute Tokens
          </div>
          <div className="font-mono text-lg font-black text-amber-300 mt-1">
            {freeMonthlyTokens.toLocaleString()} Free UPC
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Synced 1:1 with monthly free AI Big Brain usage ·{' '}
            <strong className="text-slate-200">$0.00 cash surrender value</strong>
          </div>
        </div>

        <div className="rounded-xl border border-sky-500/35 bg-sky-950/20 p-3.5">
          <div className="text-[10px] uppercase tracking-wider font-bold text-sky-300">
            FinCEN &amp; IRS 1099 Compliance Tracker
          </div>
          <div className="font-mono text-sm font-black text-white mt-1">
            YTD Redeemed: {formatUsdFromCents(ytdCashOutUsdCents)}
          </div>
          <div className="text-[11px] text-slate-300 mt-0.5">
            Single-tx cap: {formatUsdFromCents(FINCEN_SINGLE_TX_CASHOUT_CAP_CENTS)} · IRS 1099
            threshold: {formatUsdFromCents(IRS_1099_ANNUAL_THRESHOLD_CENTS)}/yr
          </div>
        </div>
      </div>

      {/* Holder / Receiver Easy USD Cash-Out Form */}
      <form
        onSubmit={handleSubmitCashOut}
        className="rounded-xl border border-amber-500/35 bg-slate-950/80 p-4 space-y-4"
        data-testid="cashout-form"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-white flex items-center gap-1.5">
              <Banknote className="w-4 h-4 text-emerald-400" />
              Holder &amp; Receiver USD Cash-Out Desk
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Redeem purchased or peer-received Urban Poacher Tokens directly for their live AI Big
              Brain Token dollar value ({liveRate.parityLabel}).
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {[100, 500, 1000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTokensInput(String(preset))}
                className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700 hover:border-emerald-400 text-[11px] font-mono font-bold text-slate-200"
              >
                {preset} UPC
              </button>
            ))}
            {redeemableTokens > 0 && (
              <button
                type="button"
                onClick={() => setTokensInput(String(redeemableTokens))}
                className="px-2 py-1 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-[11px] font-mono font-bold text-emerald-200"
              >
                Max ({redeemableTokens})
              </button>
            )}
          </div>
        </div>

        {/* 4 Payout Rail Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {CASHOUT_PAYOUT_METHODS.map((method) => (
            <button
              key={method.id}
              type="button"
              data-testid={`cashout-method-${method.id}`}
              onClick={() => setPayoutMethod(method.id)}
              className={`rounded-xl border p-3 text-left transition-colors ${
                payoutMethod === method.id
                  ? 'border-emerald-400/75 bg-emerald-500/15 text-white'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-xs font-extrabold">
                <span className="flex items-center gap-1">
                  <Landmark className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  {method.label}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono mt-1">
                <span className="text-emerald-300">{method.etaLabel}</span>
                <span className="text-amber-300">{method.feeLabel}</span>
              </div>
              <p className="text-[10px] text-slate-400 mt-1 leading-snug">{method.description}</p>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Urban Poacher Tokens to Cash Out
            </label>
            <input
              type="number"
              min={1}
              max={500000}
              data-testid="cashout-tokens-input"
              value={tokensInput}
              onChange={(e) => setTokensInput(e.target.value)}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-mono font-bold text-amber-300 focus:outline-none focus:border-emerald-400"
            />
            <div className="text-[11px] font-mono mt-1 text-emerald-300 font-bold">
              Payout Quote: {formatUsdFromCents(payoutUsdCents)} USD
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Holder / Receiver Legal Name
            </label>
            <input
              type="text"
              data-testid="cashout-holder-name"
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
              placeholder="e.g. Jordan Vance"
              maxLength={80}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Tokenized Payout Destination ({selectedMethodObj.label})
            </label>
            <input
              type="text"
              data-testid="cashout-destination-input"
              value={payoutDestination}
              onChange={(e) => setPayoutDestination(e.target.value)}
              placeholder={selectedMethodObj.placeholder}
              maxLength={140}
              className={`w-full rounded-lg bg-slate-900 border px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none ${
                rawPaymentBlocked
                  ? 'border-rose-500 focus:border-rose-400'
                  : 'border-slate-700 focus:border-emerald-400'
              }`}
            />
          </div>
        </div>

        {/* Live PCI-DSS v4.0 Raw Card / Routing Guard Alert */}
        {rawPaymentBlocked && (
          <div
            data-testid="cashout-pci-guard-alert"
            role="alert"
            className="rounded-xl border border-rose-500/60 bg-rose-950/45 px-3.5 py-2.5 text-xs text-rose-100 flex items-start gap-2.5"
          >
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-rose-200">PCI-DSS v4.0 Protection Triggered:</strong> Never
              enter raw 13–19 digit payment card PANs or raw bank routing/account numbers. Use a
              tokenized payout alias (e.g. <code>ach_tok_checking_0482</code>), PayPal email, or{' '}
              <code>@venmo-handle</code>.
            </div>
          </div>
        )}

        {(exceedsSingleCap || belowMin || willCrossIrs1099) && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/25 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              {exceedsSingleCap && (
                <div>
                  Single-transaction FinCEN BSA/AML cap is{' '}
                  {formatUsdFromCents(FINCEN_SINGLE_TX_CASHOUT_CAP_CENTS)}. Reduce token amount per
                  payout.
                </div>
              )}
              {belowMin && (
                <div>
                  Minimum USD redemption is {formatUsdFromCents(MIN_CASHOUT_USD_CENTS)}.
                </div>
              )}
              {willCrossIrs1099 && (
                <div>
                  IRS 1099 Notice: cumulative annual redemptions of $600.00+ require Form W-9 /
                  1099-K or 1099-MISC tax reporting.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Legal Attestation Checkbox */}
        <label className="flex items-start gap-2.5 rounded-lg border border-slate-800 bg-slate-900/75 p-3 text-[11px] text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            data-testid="cashout-legal-checkbox"
            checked={legalAttestationAccepted}
            onChange={(e) => setLegalAttestationAccepted(e.target.checked)}
            className="mt-0.5 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-emerald-400"
          />
          <span>
            I confirm that these Urban Poacher Tokens are purchased/received utility credits (not
            securities or speculative investments), I am not on an OFAC sanctions list, I will
            comply with IRS 1099 reporting if annual redemptions reach $600+, and I have not
            entered any raw payment card PAN or bank routing numbers.
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            0% platform redemption fee · Sealed onto the SHA-256 3rd-party audit ledger.
          </span>
          <button
            type="submit"
            data-testid="cashout-submit-btn"
            disabled={
              submitting ||
              rawPaymentBlocked ||
              exceedsSingleCap ||
              belowMin ||
              !legalAttestationAccepted ||
              requestedTokens <= 0 ||
              requestedTokens > redeemableTokens ||
              payoutDestination.trim().length < 3
            }
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold transition-colors"
          >
            {submitting
              ? 'Settling USD Payout...'
              : `Cash Out ${requestedTokens.toLocaleString()} UPC for ${formatUsdFromCents(
                  payoutUsdCents
                )}`}
          </button>
        </div>

        {latestCashOut && (
          <div
            data-testid="cashout-receipt-banner"
            className="rounded-xl border border-emerald-400/50 bg-emerald-950/35 p-3 text-xs text-emerald-100 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Payout Settled: <strong>{latestCashOut.usdFormatted} USD</strong> · Ref{' '}
                <code className="font-bold text-white">{latestCashOut.payoutReference}</code>
                {latestCashOut.receiptId ? ` · Ledger ${latestCashOut.receiptId}` : ''}
              </span>
            </div>
            {latestCashOut.irs1099Required && (
              <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-200">
                IRS 1099-K/MISC Threshold Reached
              </span>
            )}
          </div>
        )}
      </form>

      {/* Full 6-Pillar Legal & Regulatory Compliance Framework */}
      <div className="rounded-xl border border-sky-500/35 bg-slate-950/85 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-sky-400" />
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-sky-200">
              Urban Poacher Token — 6-Pillar Legal &amp; Regulatory Compliance Disclosures
            </h4>
          </div>
          <span className="text-[10px] font-mono text-emerald-300 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            U.S. Federal &amp; International Compliance Architecture
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {URBAN_POACHER_LEGAL_PILLARS.map((pillar) => (
            <div
              key={pillar.id}
              data-testid={`legal-pillar-${pillar.id}`}
              className="rounded-lg border border-slate-800 bg-slate-900/80 p-3 space-y-1"
            >
              <div className="text-[10px] font-mono font-extrabold text-amber-300 uppercase">
                {pillar.code}
              </div>
              <div className="text-xs font-bold text-white">{pillar.title}</div>
              <p className="text-[11px] text-slate-400 leading-relaxed">{pillar.summary}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
