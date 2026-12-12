import React, { useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  Store,
  Ticket,
  X,
} from 'lucide-react';
import type {
  PublicAiWalletSnapshot,
  TokenOrderRequest,
  UrbanPoacherTokenPack,
  VoucherRecord,
} from '../utils/aiCoinWalletLogic';

interface UrbanPoacherTokenModalProps {
  open: boolean;
  initialTab?: 'store' | 'owner';
  wallet: PublicAiWalletSnapshot | null;
  onClose: () => void;
  onWalletUpdated: (next: PublicAiWalletSnapshot) => void;
}

export const UrbanPoacherTokenModal: React.FC<UrbanPoacherTokenModalProps> = ({
  open,
  initialTab = 'store',
  wallet,
  onClose,
  onWalletUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'store' | 'owner'>(initialTab);
  const [voucherCode, setVoucherCode] = useState('');
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [orderBusyPackId, setOrderBusyPackId] = useState<string | null>(null);
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [latestOrder, setLatestOrder] = useState<TokenOrderRequest | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // In-memory only admin Bearer session (never persisted in localStorage)
  const [adminToken, setAdminToken] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminAuthBusy, setAdminAuthBusy] = useState(false);
  const [adminOrders, setAdminOrders] = useState<TokenOrderRequest[]>([]);
  const [adminVouchers, setAdminVouchers] = useState<VoucherRecord[]>([]);
  const [mintTokensInput, setMintTokensInput] = useState('500');
  const [mintNoteInput, setMintNoteInput] = useState('');
  const [mintBusy, setMintBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');

  const [cfgFreeLimit, setCfgFreeLimit] = useState('500');
  const [cfgCheckoutUrl, setCfgCheckoutUrl] = useState('');
  const [cfgContactEmail, setCfgContactEmail] = useState('');
  const [cfgBusy, setCfgBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setFeedback(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (open && wallet) {
      setCfgFreeLimit(String(wallet.monthlyFreeLimit));
      setCfgCheckoutUrl(wallet.checkoutUrl || '');
      setCfgContactEmail(wallet.contactEmail || '');
    }
  }, [open, wallet?.monthlyFreeLimit, wallet?.checkoutUrl, wallet?.contactEmail]);

  if (!open) return null;

  const freeUsed = wallet?.freeCoinsUsedThisMonth ?? 0;
  const freeLimit = wallet?.monthlyFreeLimit ?? 500;
  const freeRemaining = wallet?.freeCoinsRemaining ?? Math.max(0, freeLimit - freeUsed);
  const purchasedTokens = wallet?.purchasedTokens ?? 0;
  const freePercent = Math.min(100, Math.round((freeRemaining / Math.max(1, freeLimit)) * 100));

  const handleOrderPack = async (pack: UrbanPoacherTokenPack) => {
    setOrderBusyPackId(pack.id);
    setFeedback(null);
    try {
      const resp = await fetch('/api/ai-wallet/order-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packId: pack.id,
          customerEmail,
          customerNote,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: data?.error || 'Could not register token pack order.' });
        return;
      }
      if (data.wallet) onWalletUpdated(data.wallet);
      if (data.order) setLatestOrder(data.order);
      setFeedback({ kind: 'ok', text: data.message });
    } catch {
      setFeedback({ kind: 'err', text: 'Could not reach Urban Poacher Tech order endpoint.' });
    } finally {
      setOrderBusyPackId(null);
    }
  };

  const handleRedeemVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voucherCode.trim() || redeemBusy) return;
    setRedeemBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/ai-wallet/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: voucherCode.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: data?.error || 'Voucher redemption failed.' });
        return;
      }
      if (data.wallet) onWalletUpdated(data.wallet);
      setVoucherCode('');
      setFeedback({ kind: 'ok', text: data.message });
    } catch {
      setFeedback({ kind: 'err', text: 'Could not reach token redemption server.' });
    } finally {
      setRedeemBusy(false);
    }
  };

  const loadAdminLedger = async (token: string) => {
    try {
      const resp = await fetch('/api/ai-wallet/admin/ledger', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) return;
      const data = await resp.json();
      if (Array.isArray(data.orders)) setAdminOrders(data.orders);
      if (Array.isArray(data.vouchers)) setAdminVouchers(data.vouchers);
      if (data.wallet) onWalletUpdated(data.wallet);
    } catch {
      // Ignore background refresh error
    }
  };

  const handleClaimOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPasscode.trim() || adminAuthBusy) return;
    setAdminAuthBusy(true);
    setFeedback(null);
    const endpoint = wallet?.adminClaimed
      ? '/api/ai-wallet/admin/login'
      : '/api/ai-wallet/admin/claim';
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: adminPasscode.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: data?.error || 'Owner authentication failed.' });
        return;
      }
      const nextToken = String(data.token || '');
      setAdminToken(nextToken);
      setAdminPasscode('');
      if (Array.isArray(data.orders)) setAdminOrders(data.orders);
      if (Array.isArray(data.vouchers)) setAdminVouchers(data.vouchers);
      if (data.wallet) onWalletUpdated(data.wallet);
      setFeedback({
        kind: 'ok',
        text: data.message || 'Signed in as Urban Poacher Tech Owner.',
      });
      if (nextToken) await loadAdminLedger(nextToken);
    } catch {
      setFeedback({ kind: 'err', text: 'Could not contact owner auth endpoint.' });
    } finally {
      setAdminAuthBusy(false);
    }
  };

  const handleMintVoucher = async (opts: { packId?: string; tokens?: number; orderId?: string }) => {
    if (!adminToken || mintBusy) return;
    setMintBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/ai-wallet/admin/mint-voucher', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          packId: opts.packId ?? 'custom',
          tokens: opts.tokens ?? Number(mintTokensInput),
          orderId: opts.orderId,
          note: mintNoteInput,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: data?.error || 'Failed to mint voucher.' });
        return;
      }
      if (Array.isArray(data.orders)) setAdminOrders(data.orders);
      if (Array.isArray(data.vouchers)) setAdminVouchers(data.vouchers);
      if (data.wallet) onWalletUpdated(data.wallet);
      setMintNoteInput('');
      setFeedback({ kind: 'ok', text: data.message });
    } catch {
      setFeedback({ kind: 'err', text: 'Error minting voucher.' });
    } finally {
      setMintBusy(false);
    }
  };

  const handleSaveAdminConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || cfgBusy) return;
    setCfgBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/ai-wallet/admin/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          monthlyFreeLimit: Number(cfgFreeLimit),
          checkoutUrl: cfgCheckoutUrl.trim(),
          contactEmail: cfgContactEmail.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: data?.error || 'Could not update settings.' });
        return;
      }
      if (data.wallet) onWalletUpdated(data.wallet);
      setFeedback({ kind: 'ok', text: data.message });
    } catch {
      setFeedback({ kind: 'err', text: 'Error saving settings.' });
    } finally {
      setCfgBusy(false);
    }
  };

  const copyVoucherCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(''), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="urban-poacher-store-title"
      data-testid="urban-poacher-token-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-3xl bg-[#0F141B] border border-[#283546] rounded-xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#222D3A] bg-[#0B0F14]">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[#5EEAD4]">
              <Store className="w-3.5 h-3.5" aria-hidden="true" />
              <span>URBAN POACHER TECH · BIG MODEL AI CREDITS</span>
            </div>
            <h2
              id="urban-poacher-store-title"
              className="text-lg font-display font-bold text-[#F8FAFC]"
            >
              Monthly Free AI Allowance &amp; Urban Poacher Token Store
            </h2>
          </div>

          <button
            type="button"
            aria-label="Close Urban Poacher Token Store"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9FB0C3] hover:text-white hover:bg-[#1C2532] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Live Balance Banner */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2 rounded-lg bg-[#0B0F14] border border-[#222D3A] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#F8FAFC]">
                  Free Monthly Big AI Coins ({wallet?.monthKey || 'Current Month'})
                </span>
                <span className="font-mono tabular-nums text-[#5EEAD4]">
                  {freeRemaining} / {freeLimit} Coins Left
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#1B2430] overflow-hidden">
                <div
                  className="h-full bg-[#14B8A6] transition-all duration-300"
                  style={{ width: `${freePercent}%` }}
                />
              </div>
              <p className="text-[11px] text-[#9FB0C3]">
                Big Model cloud calls are <strong className="text-[#F8FAFC]">$0 / Free</strong> up to{' '}
                {freeLimit} coins each month ({wallet?.standardCloudCost ?? 15} coins standard ·{' '}
                {wallet?.heavyCloudCost ?? 35} coins <code className="font-mono">--big</code>). Local
                llama.cpp (:8080) &amp; Offline Studio always cost <strong className="text-[#5EEAD4]">0 Coins</strong>.
              </p>
            </div>

            <div className="rounded-lg bg-[#0B0F14] border border-[#222D3A] p-4 flex flex-col justify-between">
              <div className="text-xs text-[#9FB0C3] flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-[#FDBA74]" aria-hidden="true" />
                <span>Urban Poacher Tokens</span>
              </div>
              <div className="text-2xl font-display font-bold text-[#F8FAFC] tabular-nums my-1">
                {purchasedTokens.toLocaleString()}
              </div>
              <div className="text-[11px] font-mono text-[#8A9DB2]">
                Never expires · Used after free cap
              </div>
            </div>
          </div>

          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Urban Poacher Store sections"
            className="flex items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg w-fit"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'store'}
              onClick={() => setActiveTab('store')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'store'
                  ? 'bg-[#1D2836] text-white'
                  : 'text-[#9FB0C3] hover:text-white'
              }`}
            >
              Buy &amp; Redeem AI Tokens
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'owner'}
              onClick={() => setActiveTab('owner')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'owner'
                  ? 'bg-[#1D2836] text-white'
                  : 'text-[#9FB0C3] hover:text-white'
              }`}
            >
              Urban Poacher Owner Issuer
            </button>
          </div>

          {feedback && (
            <div
              role={feedback.kind === 'err' ? 'alert' : 'status'}
              className={`rounded-lg border px-4 py-3 text-xs ${
                feedback.kind === 'err'
                  ? 'bg-[#1C120D] border-[#E65C2E]/45 text-[#FDBA74]'
                  : 'bg-[#0B1C1B] border-[#14B8A6]/45 text-[#CCFBF1]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {activeTab === 'store' ? (
            <div className="space-y-5">
              {/* Token Pack Cards */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                    Buy Additional AI Tokens via Urban Poacher Tech
                  </h3>
                  {wallet?.checkoutUrl && (
                    <a
                      href={wallet.checkoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5EEAD4] hover:underline"
                    >
                      Open Urban Poacher Checkout
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="Your email for receipt / UPT code (optional)"
                    aria-label="Your email for Urban Poacher token order"
                    className="px-3 py-2 text-xs rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] placeholder:text-[#64748B]"
                  />
                  <input
                    type="text"
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    placeholder="Handle / device note for Urban Poacher Tech (optional)"
                    aria-label="Order note for Urban Poacher Tech"
                    className="px-3 py-2 text-xs rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] placeholder:text-[#64748B]"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {(wallet?.packs ?? []).map((pack) => (
                    <div
                      key={pack.id}
                      data-testid={`token-pack-${pack.id}`}
                      className="rounded-xl bg-[#0B0F14] border border-[#24303D] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-mono text-[#5EEAD4]">{pack.badge}</div>
                        <div className="text-sm font-display font-bold text-[#F8FAFC]">
                          {pack.name}
                        </div>
                        <div className="flex flex-col gap-0.5 pt-1">
                          <span className="text-lg font-mono font-bold text-[#FDBA74] tabular-nums whitespace-nowrap">
                            {pack.tokens.toLocaleString()} Tokens
                          </span>
                          <span className="text-xs font-mono text-[#CBD5E1] tabular-nums whitespace-nowrap">
                            ${pack.priceAud.toFixed(2)} AUD
                          </span>
                        </div>
                        <p className="text-[11px] text-[#9FB0C3] leading-relaxed">
                          {pack.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(orderBusyPackId)}
                        onClick={() => void handleOrderPack(pack)}
                        style={{
                          backgroundColor: 'var(--cp-accent)',
                          color: 'var(--cp-accent-fg)',
                        }}
                        className="w-full py-2 px-3 rounded-lg text-xs font-semibold hover:brightness-110 disabled:opacity-60 transition-all"
                      >
                        {orderBusyPackId === pack.id
                          ? 'Registering Order...'
                          : `Order ${pack.tokens.toLocaleString()} Tokens`}
                      </button>
                    </div>
                  ))}
                </div>

                {latestOrder && (
                  <div
                    data-testid="latest-order-receipt"
                    className="rounded-lg bg-[#111923] border border-[#2D3D50] p-4 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#F8FAFC]">
                        Order Registered: <code className="font-mono text-[#5EEAD4]">{latestOrder.id}</code>
                      </span>
                      <span className="font-mono text-[#FDBA74]">
                        {latestOrder.tokens} Tokens · ${latestOrder.priceAud.toFixed(2)} AUD
                      </span>
                    </div>
                    <p className="text-[#CBD5E1]">
                      Purchase or settle directly through <strong>Urban Poacher Tech</strong>
                      {wallet?.contactEmail ? ` (${wallet.contactEmail})` : ''}. Once fulfilled, paste your{' '}
                      <code className="font-mono text-[#5EEAD4]">UPT-...</code> voucher code below to credit your account immediately.
                    </p>
                    {wallet?.checkoutUrl && (
                      <div className="pt-1">
                        <a
                          href={wallet.checkoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#14B8A6] text-[#041412] font-semibold text-xs"
                        >
                          Proceed to Urban Poacher Tech Checkout
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Redeem Code Form */}
              <form
                onSubmit={handleRedeemVoucher}
                className="rounded-xl bg-[#0B0F14] border border-[#24303D] p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
                  <Ticket className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                  <span>Redeem Urban Poacher Tech Token Voucher</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    placeholder="UPT-XXXX-XXXX-XXXX"
                    aria-label="Urban Poacher voucher code"
                    className="flex-1 px-3.5 py-2 text-xs font-mono uppercase rounded-lg border border-[#2C3A4B] bg-[#090C10] text-[#F8FAFC] placeholder:text-[#64748B]"
                  />
                  <button
                    type="submit"
                    disabled={redeemBusy || !voucherCode.trim()}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-50 text-[#041412] whitespace-nowrap"
                  >
                    {redeemBusy ? 'Redeeming...' : 'Redeem AI Tokens'}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="space-y-5" data-testid="urban-poacher-owner-console">
              {!adminToken ? (
                <form
                  onSubmit={handleClaimOrLogin}
                  className="rounded-xl bg-[#0B0F14] border border-[#24303D] p-5 space-y-3"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                    <Lock className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
                    <span>
                      {wallet?.adminClaimed
                        ? 'Urban Poacher Tech Owner Sign-In'
                        : 'First-Run Owner Setup (Claim Issuer Console)'}
                    </span>
                  </div>
                  <p className="text-xs text-[#9FB0C3]">
                    {wallet?.adminClaimed
                      ? 'Enter your Urban Poacher Tech owner passcode to mint token voucher codes and manage monthly free coin caps.'
                      : 'Set an owner passcode (minimum 8 characters) to claim the Urban Poacher Tech voucher issuer console. You can also set URBAN_POACHER_ADMIN_PASSCODE in server Secrets.'}
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="password"
                      value={adminPasscode}
                      onChange={(e) => setAdminPasscode(e.target.value)}
                      placeholder={
                        wallet?.adminClaimed ? 'Owner passcode' : 'Choose owner passcode (min 8 chars)'
                      }
                      aria-label="Urban Poacher owner passcode"
                      className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-[#2C3A4B] bg-[#090C10] text-[#F8FAFC] placeholder:text-[#64748B]"
                    />
                    <button
                      type="submit"
                      disabled={adminAuthBusy || adminPasscode.trim().length < 8}
                      style={{
                        backgroundColor: 'var(--cp-accent)',
                        color: 'var(--cp-accent-fg)',
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg disabled:opacity-50"
                    >
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      {adminAuthBusy
                        ? 'Verifying...'
                        : wallet?.adminClaimed
                        ? 'Unlock Issuer'
                        : 'Claim Owner Console'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-5">
                  {/* Mint Custom Voucher */}
                  <div className="rounded-xl bg-[#0B0F14] border border-[#24303D] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5EEAD4]">
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        Mint Single-Use Urban Poacher AI Token Voucher
                      </span>
                      <button
                        type="button"
                        onClick={() => setAdminToken('')}
                        className="text-[11px] text-[#9FB0C3] hover:text-white"
                      >
                        Lock Console
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="number"
                        min={50}
                        max={50000}
                        step={50}
                        value={mintTokensInput}
                        onChange={(e) => setMintTokensInput(e.target.value)}
                        aria-label="Voucher token amount"
                        className="px-3 py-2 text-xs font-mono rounded-lg border border-[#2C3A4B] bg-[#090C10] text-[#F8FAFC]"
                      />
                      <input
                        type="text"
                        value={mintNoteInput}
                        onChange={(e) => setMintNoteInput(e.target.value)}
                        placeholder="Customer / invoice note (optional)"
                        aria-label="Voucher note"
                        className="px-3 py-2 text-xs rounded-lg border border-[#2C3A4B] bg-[#090C10] text-[#F8FAFC]"
                      />
                      <button
                        type="button"
                        disabled={mintBusy}
                        onClick={() => void handleMintVoucher({ tokens: Number(mintTokensInput) })}
                        style={{
                          backgroundColor: 'var(--cp-accent)',
                          color: 'var(--cp-accent-fg)',
                        }}
                        className="px-4 py-2 text-xs font-semibold rounded-lg disabled:opacity-50"
                      >
                        {mintBusy ? 'Minting...' : 'Generate UPT Voucher'}
                      </button>
                    </div>

                    {adminVouchers.length > 0 && (
                      <div className="pt-2 border-t border-[#1E293B] space-y-1.5">
                        <div className="text-[11px] font-mono text-[#8A9DB2]">Issued Vouchers</div>
                        <div className="space-y-1.5 max-h-36 overflow-y-auto">
                          {adminVouchers.map((v) => (
                            <div
                              key={v.id}
                              className="flex items-center justify-between gap-2 text-xs font-mono bg-[#11161D] border border-[#222D3A] rounded px-3 py-1.5"
                            >
                              <span className="text-[#5EEAD4]">{v.code}</span>
                              <span className="text-[#F8FAFC]">{v.tokens} Tokens</span>
                              <span className={v.redeemedAt ? 'text-[#8A9DB2]' : 'text-[#4ADE80]'}>
                                {v.redeemedAt ? 'REDEEMED' : 'ACTIVE'}
                              </span>
                              <button
                                type="button"
                                onClick={() => void copyVoucherCode(v.code)}
                                className="inline-flex items-center gap-1 text-[11px] text-[#CBD5E1] hover:text-white"
                              >
                                {copiedCode === v.code ? (
                                  <Check className="w-3 h-3 text-[#4ADE80]" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                {copiedCode === v.code ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Pending Customer Pack Orders */}
                  {adminOrders.length > 0 && (
                    <div className="rounded-xl bg-[#0B0F14] border border-[#24303D] p-4 space-y-2.5">
                      <div className="text-xs font-semibold text-[#F8FAFC]">
                        Customer Token Pack Orders
                      </div>
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {adminOrders.map((ord) => (
                          <div
                            key={ord.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#11161D] border border-[#222D3A] rounded px-3 py-2"
                          >
                            <div>
                              <span className="font-mono text-[#5EEAD4]">{ord.id}</span> ·{' '}
                              <span className="font-semibold text-[#F8FAFC]">{ord.packName}</span> (
                              {ord.tokens} Tokens · ${ord.priceAud.toFixed(2)} AUD)
                              {ord.customerEmail && (
                                <span className="text-[#9FB0C3]"> · {ord.customerEmail}</span>
                              )}
                            </div>
                            {ord.status === 'fulfilled' && ord.fulfilledVoucherCode ? (
                              <span className="font-mono text-[11px] text-[#4ADE80]">
                                Fulfilled: {ord.fulfilledVoucherCode}
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={mintBusy}
                                onClick={() =>
                                  void handleMintVoucher({
                                    packId: ord.packId,
                                    orderId: ord.id,
                                  })
                                }
                                className="px-2.5 py-1 rounded bg-[#14B8A6] text-[#041412] font-semibold text-[11px]"
                              >
                                Mint &amp; Fulfill Order
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Free Monthly Cap & Storefront Settings */}
                  <form
                    onSubmit={handleSaveAdminConfig}
                    className="rounded-xl bg-[#0B0F14] border border-[#24303D] p-4 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
                      <ShieldCheck className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                      <span>Monthly Free Cap &amp; Urban Poacher Checkout Configuration</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-[#8A9DB2] mb-1">
                          Free Monthly Coins
                        </label>
                        <input
                          type="number"
                          min={50}
                          max={25000}
                          value={cfgFreeLimit}
                          onChange={(e) => setCfgFreeLimit(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-[#2C3A4B] bg-[#090C10] text-[#F8FAFC]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#8A9DB2] mb-1">
                          Support / Sales Email
                        </label>
                        <input
                          type="email"
                          value={cfgContactEmail}
                          onChange={(e) => setCfgContactEmail(e.target.value)}
                          placeholder="sales@urbanpoacher.tech"
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#2C3A4B] bg-[#090C10] text-[#F8FAFC]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#8A9DB2] mb-1">
                          HTTPS Storefront URL
                        </label>
                        <input
                          type="url"
                          value={cfgCheckoutUrl}
                          onChange={(e) => setCfgCheckoutUrl(e.target.value)}
                          placeholder="https://pay.urbanpoacher.tech/..."
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#2C3A4B] bg-[#090C10] text-[#F8FAFC]"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={cfgBusy}
                        className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#18222F] hover:bg-[#223042] border border-[#334155] text-white"
                      >
                        {cfgBusy ? 'Saving...' : 'Save Settings'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
