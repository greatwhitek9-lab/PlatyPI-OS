import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  CreditCard,
  HardDrive,
  Package,
  Radio,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type { PublicAiWalletSnapshot } from '../utils/aiCoinWalletLogic';
import type { PoacherLedgerEntry } from '../utils/poacherCoinLedgerLogic';
import {
  EASY_PURCHASE_METHODS,
  HARDWARE_STORE_CATALOG,
  formatUsdFromCents,
  quoteHardwareOrder,
  type EasyPurchaseMethodId,
  type HardwareProductId,
  type LiveAiBigBrainRate,
} from '../utils/urbanPoacherStoreLogic';
import { safeReadJsonResponse } from '../utils/geminiErrorLogic';

export interface StoredHardwareOrderSummary {
  id: string;
  receiptId: string;
  createdAt: string;
  sku: string;
  title: string;
  variantLabel: string;
  quantity: number;
  paymentCurrency: 'usd' | 'upc';
  paymentMethodLabel: string;
  totalUsdCents: number;
  totalUsdFormatted: string;
  totalUpc: number;
  shippingName: string;
  shippingCityState: string;
  status: string;
}

interface UrbanPoacherHardwareStoreTabProps {
  wallet: PublicAiWalletSnapshot | null;
  liveRate: LiveAiBigBrainRate;
  recentOrders: StoredHardwareOrderSummary[];
  onOrderCompleted: (payload: {
    order: StoredHardwareOrderSummary;
    receipt?: PoacherLedgerEntry;
    wallet?: PublicAiWalletSnapshot;
    hardwareOrders?: StoredHardwareOrderSummary[];
    message: string;
  }) => void;
  onJumpToBuyTokens: (recommendedUsd?: string) => void;
  onFeedback: (feedback: { kind: 'ok' | 'err'; text: string }) => void;
}

function badgeToneClasses(tone: 'emerald' | 'sky' | 'teal' | 'rose' | 'amber'): string {
  switch (tone) {
    case 'emerald':
      return 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45';
    case 'sky':
      return 'bg-sky-500/20 text-sky-200 border-sky-400/45';
    case 'teal':
      return 'bg-teal-500/20 text-teal-200 border-teal-400/45';
    case 'rose':
      return 'bg-rose-500/20 text-rose-200 border-rose-400/45';
    case 'amber':
      return 'bg-amber-500/20 text-amber-200 border-amber-400/45';
  }
}

export const UrbanPoacherHardwareStoreTab: React.FC<UrbanPoacherHardwareStoreTabProps> = ({
  wallet,
  liveRate,
  recentOrders,
  onOrderCompleted,
  onJumpToBuyTokens,
  onFeedback,
}) => {
  const [selectedProductId, setSelectedProductId] = useState<HardwareProductId>(
    'preflashed-windows-zerotrace'
  );
  const [variantByProduct, setVariantByProduct] = useState<Record<string, string>>({
    'preflashed-windows-zerotrace': 'usb-32-64gb',
    'preflashed-kali-zerotrace': 'usb-32-64gb',
    'preflashed-parrot-zerotrace': 'usb-32-64gb',
    'preflashed-pi5-full-os': 'microsd-a2-64gb',
    'heltec-t114-v2-naughty-platypus': 't114-us915',
  });
  const [quantity, setQuantity] = useState<number>(1);
  const [paymentCurrency, setPaymentCurrency] = useState<'usd' | 'upc'>('usd');
  const [paymentMethod, setPaymentMethod] = useState<EasyPurchaseMethodId>('card-checkout');
  const [shippingName, setShippingName] = useState('');
  const [shippingCityState, setShippingCityState] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [latestOrder, setLatestOrder] = useState<StoredHardwareOrderSummary | null>(null);

  const selectedProduct = useMemo(
    () =>
      HARDWARE_STORE_CATALOG.find((item) => item.id === selectedProductId) ??
      HARDWARE_STORE_CATALOG[0],
    [selectedProductId]
  );

  const selectedVariantId =
    variantByProduct[selectedProduct.id] ?? selectedProduct.mediaVariants[0]?.id;

  const activeQuote = useMemo(() => {
    const res = quoteHardwareOrder({
      productId: selectedProduct.id,
      variantId: selectedVariantId,
      quantity,
      rate: liveRate,
    });
    return res.quote ?? null;
  }, [selectedProduct.id, selectedVariantId, quantity, liveRate]);

  const purchasedUpc = wallet?.purchasedTokens ?? 0;
  const insufficientUpc =
    paymentCurrency === 'upc' && activeQuote ? purchasedUpc < activeQuote.equivalentUpc : false;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuote) return;
    setSubmitting(true);
    try {
      const resp = await fetch('/api/ai-wallet/hardware-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: selectedProduct.id,
          variantId: selectedVariantId,
          quantity,
          paymentCurrency,
          paymentMethod,
          shippingName: shippingName.trim(),
          shippingCityState: shippingCityState.trim(),
        }),
      });
      const { data } = await safeReadJsonResponse<{
        ok?: boolean;
        error?: string;
        order?: StoredHardwareOrderSummary;
        receipt?: PoacherLedgerEntry;
        wallet?: PublicAiWalletSnapshot;
        hardwareOrders?: StoredHardwareOrderSummary[];
        message?: string;
      }>(resp);

      if (!resp.ok || !data?.ok || !data.order) {
        onFeedback({
          kind: 'err',
          text: data?.error || 'Could not complete hardware storefront order.',
        });
        return;
      }

      setLatestOrder(data.order);
      onOrderCompleted({
        order: data.order,
        receipt: data.receipt,
        wallet: data.wallet,
        hardwareOrders: data.hardwareOrders,
        message: data.message || `Order ${data.order.id} confirmed.`,
      });
    } catch (err) {
      onFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error submitting hardware order.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="hardware-storefront-tab">
      {/* Storefront Intro Banner */}
      <div className="rounded-xl border border-amber-500/35 bg-gradient-to-r from-amber-950/35 via-slate-950 to-emerald-950/30 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <HardDrive className="w-4 h-4 text-amber-300" />
            <h3 className="text-sm font-extrabold text-white tracking-tight">
              Pre-Flashed Plug &amp; Play Hardware Storefront
            </h3>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-mono font-bold text-emerald-300">
              OS Drives $20 + S&amp;H · Heltec T114 v2 $59 + S&amp;H
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Separate plug-and-play listings for <strong className="text-emerald-300">ZERO=TRACE</strong>{' '}
            Windows, Kali Linux, and Parrot OS USB/SSD drives, the{' '}
            <strong className="text-rose-300">FULL OPERATING SYSTEM</strong> Raspberry Pi 5 standalone
            media, and the <strong className="text-amber-300">Heltec T114 v2</strong> pre-flashed with{' '}
            <strong className="text-white">Naughty Platypus</strong>. Pay easily in USD or live-pegged
            Urban Poacher Tokens.
          </p>
        </div>
        <div className="shrink-0 rounded-lg bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-right">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
            Live Parity Checkout
          </div>
          <div className="font-mono text-xs font-extrabold text-amber-300">
            1 UPC = {liveRate.rateFormatted}
          </div>
          <div className="text-[10px] text-slate-400">30-Day DOA Replacement Warranty</div>
        </div>
      </div>

      {/* 5 Separate Hardware Listing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {HARDWARE_STORE_CATALOG.map((product) => {
          const isSelected = product.id === selectedProduct.id;
          const activeVarId = variantByProduct[product.id] ?? product.mediaVariants[0]?.id;
          const itemQuote = quoteHardwareOrder({
            productId: product.id,
            variantId: activeVarId,
            quantity: 1,
            rate: liveRate,
          }).quote;

          return (
            <div
              key={product.id}
              data-testid={`hardware-card-${product.id}`}
              className={`rounded-xl border overflow-hidden flex flex-col justify-between transition-all ${
                isSelected
                  ? 'border-amber-400/75 bg-slate-900/95 ring-1 ring-amber-400/35 shadow-lg shadow-amber-950/30'
                  : 'border-slate-800 bg-slate-950/80 hover:border-slate-600'
              }`}
            >
              <div>
                {/* Studio Product Image */}
                <div className="relative aspect-[16/10] w-full bg-slate-950 overflow-hidden border-b border-slate-800">
                  <img
                    src={product.imageUrl}
                    alt={product.imageAlt}
                    loading="eager"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2.5 left-2.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono font-extrabold backdrop-blur-md ${badgeToneClasses(
                        product.badgeTone
                      )}`}
                    >
                      {product.category === 'rf-hardware' ? (
                        <Radio className="w-3 h-3" />
                      ) : (
                        <ShieldCheck className="w-3 h-3" />
                      )}
                      {product.badgeText}
                    </span>
                  </div>
                  <div className="absolute bottom-2 right-2 rounded-md bg-slate-950/90 border border-slate-700/80 px-2 py-0.5 font-mono text-[11px] font-black text-white">
                    {formatUsdFromCents(product.basePriceCents)}{' '}
                    <span className="text-[10px] font-semibold text-amber-300">+ S&amp;H</span>
                  </div>
                </div>

                <div className="p-3.5 space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                      <span>{product.sku}</span>
                      <span>{product.osLabel}</span>
                    </div>
                    <h4 className="text-sm font-extrabold text-white mt-0.5 leading-snug">
                      {product.title}
                    </h4>
                    <p className="text-[11px] font-semibold text-emerald-300/95 mt-1">
                      {product.advertisingHeadline}
                    </p>
                    <p className="text-[11px] text-slate-400 leading-relaxed mt-1">
                      {product.advertisingSubcopy}
                    </p>
                  </div>

                  {/* Variant Picker */}
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                      Select Pre-Flashed Media / Edition
                    </label>
                    <select
                      aria-label={`Variant for ${product.title}`}
                      value={activeVarId}
                      onChange={(e) => {
                        setVariantByProduct((prev) => ({
                          ...prev,
                          [product.id]: e.target.value,
                        }));
                        setSelectedProductId(product.id);
                      }}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-[11px] text-white focus:outline-none focus:border-amber-400"
                    >
                      {product.mediaVariants.map((variant) => (
                        <option key={variant.id} value={variant.id}>
                          {variant.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <ul className="space-y-1 text-[11px] text-slate-300">
                    {product.highlights.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-800/80 space-y-2">
                {itemQuote && (
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-400">
                      Est. Total (incl. {formatUsdFromCents(product.shippingHandlingCents)} S&amp;H)
                    </span>
                    <span className="font-bold text-amber-300">
                      {itemQuote.totalUsdFormatted} · {itemQuote.equivalentUpc.toLocaleString()} UPC
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  data-testid={`select-hardware-${product.id}`}
                  onClick={() => setSelectedProductId(product.id)}
                  className={`w-full py-2 rounded-lg text-xs font-extrabold transition-colors ${
                    isSelected
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                  }`}
                >
                  {isSelected ? 'Selected for Checkout Below' : 'Select & Configure Checkout'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Unified Hardware Checkout Form */}
      <form
        onSubmit={handlePlaceOrder}
        className="rounded-xl border border-emerald-500/35 bg-slate-950/85 p-4 space-y-4"
        data-testid="hardware-checkout-form"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-white flex items-center gap-1.5">
              <Package className="w-4 h-4 text-emerald-400" />
              Checkout: {selectedProduct.title}
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">{selectedProduct.legalNote}</p>
          </div>
          {activeQuote && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/35 px-3 py-1.5 text-right font-mono">
              <div className="text-[10px] text-emerald-300 uppercase font-bold">
                Itemized Total (incl. S&amp;H)
              </div>
              <div className="text-sm font-black text-white">
                {activeQuote.totalUsdFormatted}{' '}
                <span className="text-xs font-bold text-amber-300">
                  ({activeQuote.equivalentUpc.toLocaleString()} UPC)
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">Quantity</label>
            <input
              type="number"
              min={1}
              max={25}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Math.min(25, Number(e.target.value) || 1)))}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono font-bold text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Payment Currency
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setPaymentCurrency('usd')}
                className={`py-2 px-2 rounded-lg text-xs font-bold border flex items-center justify-center gap-1 ${
                  paymentCurrency === 'usd'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                USD ($)
              </button>
              <button
                type="button"
                onClick={() => setPaymentCurrency('upc')}
                className={`py-2 px-2 rounded-lg text-xs font-bold border flex items-center justify-center gap-1 ${
                  paymentCurrency === 'upc'
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                UPC Tokens
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Recipient Full Name
            </label>
            <input
              type="text"
              required
              data-testid="hardware-shipping-name"
              value={shippingName}
              onChange={(e) => setShippingName(e.target.value)}
              placeholder="e.g. Alex Rivera"
              maxLength={80}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Shipping City, State &amp; ZIP
            </label>
            <input
              type="text"
              required
              data-testid="hardware-shipping-city"
              value={shippingCityState}
              onChange={(e) => setShippingCityState(e.target.value)}
              placeholder="e.g. Austin, TX 78701"
              maxLength={120}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
            />
          </div>
        </div>

        {/* Easy USD Payment Method Selector */}
        {paymentCurrency === 'usd' && (
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold text-slate-300">
              Easy USD Payment Rail (0% Platform Fee · PCI-DSS Tokenized)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {EASY_PURCHASE_METHODS.map((method) => (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => setPaymentMethod(method.id)}
                  className={`rounded-lg border p-2.5 text-left transition-colors ${
                    paymentMethod === method.id
                      ? 'border-emerald-400/70 bg-emerald-500/15 text-white'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-bold">
                    <span>{method.label}</span>
                    <span className="text-[10px] font-mono text-emerald-300">
                      {method.speedLabel}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{method.feeLabel}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {insufficientUpc && activeQuote && (
          <div className="rounded-lg border border-amber-500/45 bg-amber-950/35 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100">
            <span>
              Zero-Overdraft Protection: paying in UPC needs{' '}
              <strong>{activeQuote.equivalentUpc.toLocaleString()} purchased UPC</strong>, but you
              have <strong>{purchasedUpc.toLocaleString()} UPC</strong>. Switch to USD or add tokens
              first.
            </span>
            <button
              type="button"
              onClick={() =>
                onJumpToBuyTokens(
                  String(Math.max(1, Math.ceil((activeQuote.totalUsdCents || 2000) / 100)))
                )
              }
              className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-[11px]"
            >
              Add Tokens First →
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              Bench-flashed, SHA-256 checksum verified, and sealed to the 3rd-party Urban Poacher
              receipt ledger.
            </span>
          </div>
          <button
            type="submit"
            data-testid="hardware-place-order-btn"
            disabled={
              submitting ||
              insufficientUpc ||
              shippingName.trim().length < 2 ||
              shippingCityState.trim().length < 3
            }
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold transition-colors"
          >
            {submitting
              ? 'Sealing Hardware Order...'
              : activeQuote
              ? paymentCurrency === 'upc'
                ? `Confirm Order (${activeQuote.equivalentUpc.toLocaleString()} UPC)`
                : `Place Hardware Order (${activeQuote.totalUsdFormatted})`
              : 'Place Hardware Order'}
          </button>
        </div>
      </form>

      {/* Latest Confirmed Order Receipt */}
      {latestOrder && (
        <div
          data-testid="hardware-order-receipt"
          className="rounded-xl border border-emerald-400/50 bg-emerald-950/30 p-4 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-200 uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Pre-Flashed Hardware Order Confirmed · {latestOrder.id}
            </div>
            <span className="font-mono text-[11px] text-amber-300 font-bold">
              Receipt: {latestOrder.receiptId}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-200">
            <div>
              <span className="text-slate-400">Item: </span>
              <strong>
                {latestOrder.quantity}× {latestOrder.title}
              </strong>
            </div>
            <div>
              <span className="text-slate-400">Total Paid: </span>
              <strong className="font-mono text-emerald-300">
                {latestOrder.totalUsdFormatted} ({latestOrder.totalUpc.toLocaleString()} UPC) via{' '}
                {latestOrder.paymentMethodLabel}
              </strong>
            </div>
            <div>
              <span className="text-slate-400">Ship To: </span>
              <strong>
                {latestOrder.shippingName} — {latestOrder.shippingCityState}
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Recent Hardware Orders List */}
      {recentOrders.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Recent Pre-Flashed Hardware Orders ({recentOrders.length})
          </div>
          <div className="space-y-1.5">
            {recentOrders.slice(0, 5).map((ord) => (
              <div
                key={ord.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 text-[11px]"
              >
                <span className="text-white font-semibold">
                  <code className="text-amber-300 mr-1.5">{ord.id}</code>
                  {ord.quantity}× {ord.title}
                </span>
                <span className="font-mono text-emerald-300">
                  {ord.totalUsdFormatted} · {ord.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
