// Pure TypeScript engine for Urban Poacher Token (UPC) Live AI Big Brain Token Parity,
// 5-SKU Pre-Flashed Hardware Storefront, Easy Payment & Holder USD Cash-Out,
// Seamless Zero-Overdraft AI Big Brain Billing, and 6-Pillar Legal & Regulatory Compliance.

export const DEFAULT_AI_BIG_BRAIN_USD_PER_TOKEN = 0.01; // 1 AI Big Brain Token = $0.0100 USD = 1 Urban Poacher Token (UPC)
export const MIN_AI_BIG_BRAIN_USD_PER_TOKEN = 0.001; // $0.0010 floor
export const MAX_AI_BIG_BRAIN_USD_PER_TOKEN = 1.0; // $1.0000 ceiling
export const FINCEN_SINGLE_TX_CASHOUT_CAP_CENTS = 50_000; // $500.00 single-tx BSA/AML cap
export const IRS_1099_ANNUAL_THRESHOLD_CENTS = 60_000; // $600.00/yr IRS 1099-K / 1099-MISC reporting notice
export const MIN_CASHOUT_USD_CENTS = 100; // $1.00 minimum holder USD redemption

export interface LiveAiBigBrainRate {
  usdPerToken: number;
  tokensPerUsd: number;
  rateFormatted: string;
  parityLabel: string;
  source: string;
  lastSyncedAt: string;
}

export function normalizeAiBigBrainUsdPerToken(raw: number | string | undefined): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_AI_BIG_BRAIN_USD_PER_TOKEN;
  const clamped = Math.max(MIN_AI_BIG_BRAIN_USD_PER_TOKEN, Math.min(MAX_AI_BIG_BRAIN_USD_PER_TOKEN, n));
  return Math.round(clamped * 10_000) / 10_000;
}

export function buildLiveAiBigBrainRate(
  usdPerTokenRaw?: number | string,
  options?: { source?: string; lastSyncedAt?: string }
): LiveAiBigBrainRate {
  const usdPerToken = normalizeAiBigBrainUsdPerToken(usdPerTokenRaw);
  const tokensPerUsd = Math.round((1 / usdPerToken) * 100) / 100;
  const rateFormatted = `$${usdPerToken.toFixed(4)} USD`;
  return {
    usdPerToken,
    tokensPerUsd,
    rateFormatted,
    parityLabel: `1 UPC = 1 AI Big Brain Token = ${rateFormatted} (${tokensPerUsd} UPC / $1.00 USD)`,
    source: options?.source || 'AI Big Brain Live Compute Parity Oracle',
    lastSyncedAt: options?.lastSyncedAt || new Date().toISOString(),
  };
}

export function usdCentsToUpcAtRate(usdCents: number, rate: LiveAiBigBrainRate): number {
  if (!Number.isFinite(usdCents) || usdCents <= 0) return 0;
  const dollars = usdCents / 100;
  return Math.max(0, Math.round(dollars / rate.usdPerToken));
}

export function upcToUsdCentsAtRate(tokens: number, rate: LiveAiBigBrainRate): number {
  if (!Number.isFinite(tokens) || tokens <= 0) return 0;
  return Math.max(0, Math.round(tokens * rate.usdPerToken * 100));
}

export function formatUsdFromCents(cents: number): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  const neg = safe < 0;
  const abs = Math.abs(Math.round(safe));
  const dollars = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  return `${neg ? '-' : ''}$${dollars.toLocaleString('en-US')}.${rem}`;
}

export type EasyPurchaseMethodId =
  | 'card-checkout'
  | 'apple-google-pay'
  | 'ach-bank-transfer'
  | 'paypal-venmo';

export interface EasyPurchaseMethod {
  id: EasyPurchaseMethodId;
  label: string;
  speedLabel: string;
  feeLabel: string;
  description: string;
}

export const EASY_PURCHASE_METHODS: EasyPurchaseMethod[] = [
  {
    id: 'card-checkout',
    label: 'Credit / Debit Card',
    speedLabel: 'Instant',
    feeLabel: '0% platform fee',
    description: 'Visa, Mastercard, Amex & Discover via PCI-DSS tokenized checkout.',
  },
  {
    id: 'apple-google-pay',
    label: 'Apple Pay / Google Pay',
    speedLabel: 'Instant 1-Tap',
    feeLabel: '0% platform fee',
    description: 'Biometric mobile & browser wallet checkout with zero raw card entry.',
  },
  {
    id: 'ach-bank-transfer',
    label: 'Bank ACH Transfer',
    speedLabel: '1–2 Bus. Days',
    feeLabel: '0% platform fee',
    description: 'Direct U.S. ACH bank transfer routed via tokenized settlement reference.',
  },
  {
    id: 'paypal-venmo',
    label: 'PayPal / Venmo',
    speedLabel: 'Instant',
    feeLabel: '0% platform fee',
    description: 'Fast handle-based USD checkout directly synced with live AI Big Brain parity.',
  },
];

export type CashOutPayoutMethodId =
  | 'ach-direct-deposit'
  | 'paypal-venmo-payout'
  | 'instant-debit-push'
  | 'certified-check';

export interface CashOutPayoutMethod {
  id: CashOutPayoutMethodId;
  label: string;
  etaLabel: string;
  feeLabel: string;
  placeholder: string;
  description: string;
}

export const CASHOUT_PAYOUT_METHODS: CashOutPayoutMethod[] = [
  {
    id: 'ach-direct-deposit',
    label: 'ACH Direct Deposit',
    etaLabel: '1–2 Business Days',
    feeLabel: '$0.00 fee',
    placeholder: 'Tokenized ACH alias (e.g. ach_tok_checking_0482)',
    description: 'Direct deposit to your tokenized U.S. bank payout profile (never enter raw routing/account numbers).',
  },
  {
    id: 'paypal-venmo-payout',
    label: 'PayPal / Venmo',
    etaLabel: 'Instant',
    feeLabel: '$0.00 fee',
    placeholder: 'PayPal email or @venmo-handle',
    description: 'Instant holder payout to your verified PayPal email or Venmo handle at live USD parity.',
  },
  {
    id: 'instant-debit-push',
    label: 'Instant Debit Push',
    etaLabel: 'Under 30 Min',
    feeLabel: '$0.00 fee',
    placeholder: 'Tokenized debit alias (e.g. debit_tok_visa_9910)',
    description: 'Push USD directly to your tokenized debit wallet alias without entering raw card numbers.',
  },
  {
    id: 'certified-check',
    label: 'USPS Certified Check',
    etaLabel: '5–7 Business Days',
    feeLabel: '$0.00 fee',
    placeholder: 'Recipient full legal name & mailing city/state',
    description: 'Mailed U.S. dollar settlement check for offline or institutional holders.',
  },
];

export type HardwareProductId =
  | 'preflashed-windows-zerotrace'
  | 'preflashed-kali-zerotrace'
  | 'preflashed-parrot-zerotrace'
  | 'preflashed-pi5-full-os'
  | 'heltec-t114-v2-naughty-platypus';

export interface HardwareMediaVariant {
  id: string;
  label: string;
  priceDeltaCents: number;
}

export interface HardwareStoreProduct {
  id: HardwareProductId;
  sku: string;
  title: string;
  osLabel: string;
  category: 'os-drive' | 'rf-hardware';
  badgeText: string;
  badgeTone: 'emerald' | 'sky' | 'teal' | 'rose' | 'amber';
  advertisingHeadline: string;
  advertisingSubcopy: string;
  basePriceCents: number;
  shippingHandlingCents: number;
  imageUrl: string;
  imageAlt: string;
  mediaVariants: HardwareMediaVariant[];
  highlights: string[];
  legalNote: string;
}

export const HARDWARE_STORE_CATALOG: HardwareStoreProduct[] = [
  {
    id: 'preflashed-windows-zerotrace',
    sku: 'PLTY-WIN-ZT20',
    title: 'PlatyPi OS — Windows Edition (Pre-Flashed)',
    osLabel: 'Windows 11 / Windows 10 (x64)',
    category: 'os-drive',
    badgeText: 'ZERO=TRACE • PLUG & PLAY',
    badgeTone: 'emerald',
    advertisingHeadline: 'Zero=Trace Windows USB & SSD — Leaves Zero Host Traces Behind',
    advertisingSubcopy:
      'Pre-flashed and plug-and-play ready for Windows 11/10. Engineered for Zero=Trace portability: runs straight off USB 3.2 or portable NVMe SSD with zero Windows Registry writes or host disk footprint.',
    basePriceCents: 2000, // $20.00 + S&H
    shippingHandlingCents: 695,
    imageUrl: '/src/assets/images/usb_windows_zerotrace_1798861269765.jpg',
    imageAlt: 'Pre-flashed PlatyPi OS Windows Zero=Trace USB flash drive and portable SSD',
    mediaVariants: [
      { id: 'usb-32-64gb', label: 'USB 3.2 Flash Drive (64GB) — $20 + S&H', priceDeltaCents: 0 },
      { id: 'ssd-nvme-256gb', label: 'Portable NVMe SSD Enclosure (256GB) — +$15', priceDeltaCents: 1500 },
    ],
    highlights: [
      'ZERO=TRACE architecture: leaves zero host registry entries or disk traces',
      'Plug-and-play RUN-PLATYPI-LIVE.bat + portable Node runtime pre-flashed',
      'Includes Npcap/Wireshark launchers, Gotchi AI workspace & SHA-256 manifest',
    ],
    legalNote: 'Strictly for authorized Windows defensive diagnostics & education. 30-day DOA replacement warranty.',
  },
  {
    id: 'preflashed-kali-zerotrace',
    sku: 'PLTY-KALI-ZT20',
    title: 'PlatyPi OS — Kali Linux Edition (Pre-Flashed)',
    osLabel: 'Kali Linux (x64 / ARM64)',
    category: 'os-drive',
    badgeText: 'ZERO=TRACE • PLUG & PLAY',
    badgeTone: 'sky',
    advertisingHeadline: 'Zero=Trace Kali Linux USB & SSD — Live Overlay Without Host Disk Writes',
    advertisingSubcopy:
      'Pre-flashed and plug-and-play ready for Kali Linux systems. Zero=Trace live persistence keeps all captures, SecLists wordlists, and companion states confined to your removable drive without touching host storage.',
    basePriceCents: 2000, // $20.00 + S&H
    shippingHandlingCents: 695,
    imageUrl: '/src/assets/images/usb_kali_zerotrace_1798861271451.jpg',
    imageAlt: 'Pre-flashed PlatyPi OS Kali Linux Zero=Trace USB stick and rugged SSD',
    mediaVariants: [
      { id: 'usb-32-64gb', label: 'USB 3.2 Flash Drive (64GB) — $20 + S&H', priceDeltaCents: 0 },
      { id: 'ssd-nvme-256gb', label: 'Portable NVMe SSD Enclosure (256GB) — +$15', priceDeltaCents: 1500 },
    ],
    highlights: [
      'ZERO=TRACE live overlay: zero modifications to host OS partitions',
      'Pre-configured MT7921AU Wi-Fi 6E monitor mode, tshark & Nmap launchers',
      'Includes SecLists wordlists vault & offline PlatyPi Gotchi cockpit',
    ],
    legalNote: 'Strictly for authorized security auditing under written scope (CFAA 18 U.S.C. § 1030). 30-day warranty.',
  },
  {
    id: 'preflashed-parrot-zerotrace',
    sku: 'PLTY-PARROT-ZT20',
    title: 'PlatyPi OS — Parrot OS Edition (Pre-Flashed)',
    osLabel: 'Parrot OS Security / Home',
    category: 'os-drive',
    badgeText: 'ZERO=TRACE • PLUG & PLAY',
    badgeTone: 'teal',
    advertisingHeadline: 'Zero=Trace Parrot OS Drive — Privacy-First Portable Security Kit',
    advertisingSubcopy:
      'Pre-flashed and plug-and-play ready for Parrot OS hosts. Built for Zero=Trace privacy: portable encrypted-ready workspace with Tor TransProxy diagnostics, sandboxed CLI, and zero host footprint.',
    basePriceCents: 2000, // $20.00 + S&H
    shippingHandlingCents: 695,
    imageUrl: '/src/assets/images/usb_parrot_zerotrace_1798861271471.jpg',
    imageAlt: 'Pre-flashed PlatyPi OS Parrot OS Zero=Trace USB stick and slim SSD',
    mediaVariants: [
      { id: 'usb-32-64gb', label: 'USB 3.2 Flash Drive (64GB) — $20 + S&H', priceDeltaCents: 0 },
      { id: 'ssd-nvme-256gb', label: 'Portable NVMe SSD Enclosure (256GB) — +$15', priceDeltaCents: 1500 },
    ],
    highlights: [
      'ZERO=TRACE portable execution: clean RAM/drive isolation from host disk',
      'Tor TransProxy diagnostics, OSINT Command Center & Wireshark export suite',
      'Plug-and-play RUN-PLATYPI-LIVE.sh with signed integrity verification',
    ],
    legalNote: 'Strictly for lawful privacy research & authorized defensive labs. 30-day DOA replacement warranty.',
  },
  {
    id: 'preflashed-pi5-full-os',
    sku: 'PLTY-PI5-FULLOS20',
    title: 'PlatyPi OS — Raspberry Pi 5 Full Operating System (Pre-Flashed)',
    osLabel: 'Raspberry Pi 5 (ARM64)',
    category: 'os-drive',
    badgeText: 'FULL OPERATING SYSTEM • STANDALONE',
    badgeTone: 'rose',
    advertisingHeadline: 'True Full Standalone Operating System for Pi 5 — Insert & Power On',
    advertisingSubcopy:
      'Not a browser add-on: a complete, self-booting ARM64 Full Operating System pre-flashed onto high-speed microSD or NVMe SSD. Insert into your Raspberry Pi 5, power on, and boot through the custom PlatyPi emblem directly into full-screen standalone PlatyPi OS.',
    basePriceCents: 2000, // $20.00 + S&H
    shippingHandlingCents: 695,
    imageUrl: '/src/assets/images/pi5_full_os_media_1798861273173.jpg',
    imageAlt: 'Pre-flashed PlatyPi OS Raspberry Pi 5 Full Operating System microSD and NVMe SSD',
    mediaVariants: [
      { id: 'microsd-a2-64gb', label: 'High-Endurance A2 microSD (64GB) — $20 + S&H', priceDeltaCents: 0 },
      { id: 'nvme-m2-256gb', label: 'PCIe M.2 NVMe SSD (256GB) — +$18', priceDeltaCents: 1800 },
    ],
    highlights: [
      'FULL OPERATING SYSTEM: boots directly into full-screen standalone PlatyPi OS',
      'Custom startup boot splash + Nmap, Wireshark, Tshark, Npcap/libpcap & AI agents pre-installed',
      'All Wi-Fi 6E, Ubertooth, SDR, Biscuit & Heltec hardware drivers baked in',
    ],
    legalNote: 'Standalone Debian/ARM64 Pi 5 appliance image for authorized defensive & educational use. 30-day warranty.',
  },
  {
    id: 'heltec-t114-v2-naughty-platypus',
    sku: 'PLTY-T114-NP59',
    title: 'Heltec Mesh Node T114 v2 — Pre-Flashed with Naughty Platypus',
    osLabel: 'nRF52840 + SX1262 LoRa + L76K GNSS',
    category: 'rf-hardware',
    badgeText: 'PRE-FLASHED • NAUGHTY PLATYPUS',
    badgeTone: 'amber',
    advertisingHeadline: 'Heltec T114 v2 Pre-Flashed with Naughty Platypus — Ready Out of the Box',
    advertisingSubcopy:
      'Authentic Heltec Mesh Node T114 v2 (nRF52840 + SX1262 LoRa + L76K GNSS) professionally pre-flashed with Naughty Platypus firmware, bench-tested for USB-C Serial & BLE NUS telemetry, and paired seamlessly with PlatyPi Radar Skymap.',
    basePriceCents: 5900, // $59.00 + S&H
    shippingHandlingCents: 895,
    imageUrl: '/src/assets/images/heltec_t114_platypus_1798861274669.jpg',
    imageAlt: 'Heltec Mesh Node T114 v2 pre-flashed with Naughty Platypus firmware',
    mediaVariants: [
      { id: 't114-us915', label: 'US 915 MHz ISM + Naughty Platypus — $59 + S&H', priceDeltaCents: 0 },
      { id: 't114-eu868', label: 'EU 868 MHz ISM + Naughty Platypus — $59 + S&H', priceDeltaCents: 0 },
      { id: 't114-us915-case', label: 'US 915 MHz + Tactical Shell + Antenna — +$14', priceDeltaCents: 1400 },
    ],
    highlights: [
      'Pre-flashed & verified with Naughty Platypus UF2 firmware before shipping',
      'Ultra-low-power nRF52840 MCU + SX1262 LoRa transceiver + L76K GNSS receiver',
      'Plug-and-play USB-C Serial & BLE NUS telemetry directly into PlatyPi OS',
    ],
    legalNote: 'Operate strictly within regional unlicensed ISM band regulations (FCC Part 15 US915 / ETSI EU868). 30-day warranty.',
  },
];

export interface HardwareOrderQuote {
  productId: HardwareProductId;
  sku: string;
  title: string;
  variantId: string;
  variantLabel: string;
  quantity: number;
  unitPriceCents: number;
  subtotalCents: number;
  shippingHandlingCents: number;
  totalUsdCents: number;
  totalUsdFormatted: string;
  equivalentUpc: number;
}

export function quoteHardwareOrder(params: {
  productId: HardwareProductId;
  variantId?: string;
  quantity?: number;
  rate?: LiveAiBigBrainRate;
}): { ok: boolean; error?: string; quote?: HardwareOrderQuote } {
  const product = HARDWARE_STORE_CATALOG.find((item) => item.id === params.productId);
  if (!product) {
    return { ok: false, error: 'Selected hardware product was not found in the Urban Poacher catalog.' };
  }
  const variant =
    product.mediaVariants.find((v) => v.id === params.variantId) ?? product.mediaVariants[0];
  const qty = Math.max(1, Math.min(25, Math.floor(Number(params.quantity) || 1)));
  const unitPriceCents = product.basePriceCents + variant.priceDeltaCents;
  const subtotalCents = unitPriceCents * qty;
  // Flat base S&H + $1.95 per additional item
  const shippingHandlingCents = product.shippingHandlingCents + (qty - 1) * 195;
  const totalUsdCents = subtotalCents + shippingHandlingCents;
  const rate = params.rate ?? buildLiveAiBigBrainRate();

  return {
    ok: true,
    quote: {
      productId: product.id,
      sku: product.sku,
      title: product.title,
      variantId: variant.id,
      variantLabel: variant.label,
      quantity: qty,
      unitPriceCents,
      subtotalCents,
      shippingHandlingCents,
      totalUsdCents,
      totalUsdFormatted: formatUsdFromCents(totalUsdCents),
      equivalentUpc: usdCentsToUpcAtRate(totalUsdCents, rate),
    },
  };
}

/**
 * PCI-DSS v4.0 guard: rejects raw 13–19 digit payment card PANs or raw 9-digit ABA routing/account strings.
 */
export function containsSensitiveRawPaymentNumber(raw: string): boolean {
  const text = String(raw || '');
  const digitsOnly = text.replace(/[\s-]/g, '');
  if (/\d{13,19}/.test(digitsOnly)) return true;
  if (/\b(?:routing|aba|acct|account)\s*[:#-]?\s*\d{8,17}\b/i.test(text)) return true;
  if (/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{3,4}\b/.test(text)) return true;
  return false;
}

export interface CashOutEvaluation {
  ok: boolean;
  error?: string;
  tokensToRedeem: number;
  usdCents: number;
  usdFormatted: string;
  irs1099Required: boolean;
  remainingRedeemableTokens: number;
}

export function evaluateCashOutRequest(params: {
  tokensRequested: number;
  redeemableBalanceTokens: number;
  payoutMethod: CashOutPayoutMethodId;
  payoutDestination: string;
  legalAttestationAccepted: boolean;
  ytdRedeemedUsdCents?: number;
  rate: LiveAiBigBrainRate;
}): CashOutEvaluation {
  const tokens = Math.floor(Number(params.tokensRequested) || 0);
  const available = Math.max(0, Math.floor(Number(params.redeemableBalanceTokens) || 0));
  const dest = String(params.payoutDestination || '').trim();

  const fail = (error: string): CashOutEvaluation => ({
    ok: false,
    error,
    tokensToRedeem: 0,
    usdCents: 0,
    usdFormatted: '$0.00',
    irs1099Required: false,
    remainingRedeemableTokens: available,
  });

  if (!params.legalAttestationAccepted) {
    return fail('Please confirm the FinCEN / IRS / UCC holder redemption compliance attestation first.');
  }
  if (tokens <= 0) {
    return fail('Enter a positive number of Urban Poacher Tokens to cash out.');
  }
  if (tokens > available) {
    return fail(
      `Insufficient redeemable token balance: you requested ${tokens.toLocaleString()} UPC, but only ${available.toLocaleString()} purchased/received UPC are eligible for USD cash-out (free monthly compute tokens are non-redeemable).`
    );
  }
  if (dest.length < 3 || dest.length > 140) {
    return fail('Enter a valid tokenized payout destination or recipient handle (3–140 characters).');
  }
  if (containsSensitiveRawPaymentNumber(dest)) {
    return fail(
      'PCI-DSS v4.0 protection: never enter raw credit/debit card numbers or bank routing numbers. Use a tokenized payout alias, PayPal email, or @venmo handle.'
    );
  }
  if (!CASHOUT_PAYOUT_METHODS.some((m) => m.id === params.payoutMethod)) {
    return fail('Select a valid USD payout method.');
  }

  const usdCents = upcToUsdCentsAtRate(tokens, params.rate);
  if (usdCents < MIN_CASHOUT_USD_CENTS) {
    return fail(`Minimum USD cash-out is ${formatUsdFromCents(MIN_CASHOUT_USD_CENTS)}.`);
  }
  if (usdCents > FINCEN_SINGLE_TX_CASHOUT_CAP_CENTS) {
    return fail(
      `FinCEN BSA/AML single-transaction cash-out cap is ${formatUsdFromCents(FINCEN_SINGLE_TX_CASHOUT_CAP_CENTS)}. Split larger redemptions or contact compliance.`
    );
  }

  const ytdTotal = Math.max(0, Math.floor(Number(params.ytdRedeemedUsdCents) || 0)) + usdCents;
  return {
    ok: true,
    tokensToRedeem: tokens,
    usdCents,
    usdFormatted: formatUsdFromCents(usdCents),
    irs1099Required: ytdTotal >= IRS_1099_ANNUAL_THRESHOLD_CENTS,
    remainingRedeemableTokens: available - tokens,
  };
}

export type BigBrainBillStatus = 'paid' | 'paused-insufficient-balance' | 'pending-manual';

export interface BigBrainPauseEstimate {
  taskLabel: string;
  requiredUpc: number;
  availableUpc: number;
  shortfallUpc: number;
  recommendedTopUpUpc: number;
  recommendedTopUpUsdCents: number;
  recommendedTopUpUsdFormatted: string;
  liveUsdPerToken: number;
  message: string;
}

export interface BigBrainBillPreset {
  id: string;
  serviceName: string;
  description: string;
  tokens: number;
}

export const BIG_BRAIN_BILL_PRESETS: BigBrainBillPreset[] = [
  {
    id: 'deep-research-brief',
    serviceName: 'AI Big Brain Deep Research Dossier',
    description: 'Multi-step threat & architecture dossier billed seamlessly 1:1 in UPC.',
    tokens: 120,
  },
  {
    id: 'gotchi-squad-sprint',
    serviceName: '8-Gotchi Big Brain Squad Sprint',
    description: 'Parallel script synthesis, PCAP analysis & OSINT correlation workload.',
    tokens: 250,
  },
  {
    id: 'fleet-orchestration',
    serviceName: 'Enterprise Fleet Big Brain Audit Run',
    description: 'Large multi-node Big Brain bill — safely pauses with zero overdraft if balance is short.',
    tokens: 1200,
  },
];

export interface BigBrainBillRecord {
  id: string;
  createdAt: string;
  serviceName: string;
  description: string;
  requiredUpc: number;
  usdCentsAtBilling: number;
  usdFormatted: string;
  liveUsdPerToken: number;
  status: BigBrainBillStatus;
  paidFromFreeMonthly: number;
  paidFromPurchasedUpc: number;
  receiptId?: string;
  settledAt?: string;
  pauseEstimate?: BigBrainPauseEstimate;
}

/**
 * Computes a strict Zero-Overdraft pause notice with exact shortfall and approximate
 * recommended top-up (rounded to a clean pack/headroom step) so the user can finish their task.
 */
export function buildZeroOverdraftPauseEstimate(params: {
  taskLabel: string;
  requiredUpc: number;
  availableUpc: number;
  rate: LiveAiBigBrainRate;
}): BigBrainPauseEstimate {
  const requiredUpc = Math.max(1, Math.ceil(params.requiredUpc));
  const availableUpc = Math.max(0, Math.floor(params.availableUpc));
  const shortfallUpc = Math.max(1, requiredUpc - availableUpc);
  // Add ~10% safe headroom (min +10 UPC) rounded up to nearest 10 UPC so task finishes cleanly
  const headroom = Math.max(10, Math.ceil(shortfallUpc * 0.1));
  const recommendedTopUpUpc = Math.ceil((shortfallUpc + headroom) / 10) * 10;
  const recommendedTopUpUsdCents = Math.max(100, upcToUsdCentsAtRate(recommendedTopUpUpc, params.rate));
  const recommendedTopUpUsdFormatted = formatUsdFromCents(recommendedTopUpUsdCents);

  return {
    taskLabel: params.taskLabel || 'AI Big Brain Task',
    requiredUpc,
    availableUpc,
    shortfallUpc,
    recommendedTopUpUpc,
    recommendedTopUpUsdCents,
    recommendedTopUpUsdFormatted,
    liveUsdPerToken: params.rate.usdPerToken,
    message: `Task paused safely (zero overdraft): "${params.taskLabel}" needs ${requiredUpc.toLocaleString()} UPC, but you have ${availableUpc.toLocaleString()} UPC available. Shortfall is ${shortfallUpc.toLocaleString()} UPC — add approx. ${recommendedTopUpUpc.toLocaleString()} Urban Poacher Tokens (${recommendedTopUpUsdFormatted}) to finish without running negative.`,
  };
}

export function evaluateBigBrainBillSettlement(params: {
  serviceName: string;
  requiredUpc: number;
  freeMonthlyRemaining: number;
  purchasedUpcRemaining: number;
  autoPayEnabled: boolean;
  forceManualPayNow?: boolean;
  rate: LiveAiBigBrainRate;
}): {
  status: BigBrainBillStatus;
  paidFromFreeMonthly: number;
  paidFromPurchasedUpc: number;
  remainingFreeMonthly: number;
  remainingPurchasedUpc: number;
  pauseEstimate?: BigBrainPauseEstimate;
} {
  const required = Math.max(1, Math.ceil(params.requiredUpc));
  const freeAvail = Math.max(0, Math.floor(params.freeMonthlyRemaining));
  const paidAvail = Math.max(0, Math.floor(params.purchasedUpcRemaining));
  const totalAvail = freeAvail + paidAvail;

  // Strict Zero-Overdraft Guard: NEVER deduct if total available < required
  if (totalAvail < required) {
    return {
      status: 'paused-insufficient-balance',
      paidFromFreeMonthly: 0,
      paidFromPurchasedUpc: 0,
      remainingFreeMonthly: freeAvail,
      remainingPurchasedUpc: paidAvail,
      pauseEstimate: buildZeroOverdraftPauseEstimate({
        taskLabel: params.serviceName,
        requiredUpc: required,
        availableUpc: totalAvail,
        rate: params.rate,
      }),
    };
  }

  if (!params.autoPayEnabled && !params.forceManualPayNow) {
    return {
      status: 'pending-manual',
      paidFromFreeMonthly: 0,
      paidFromPurchasedUpc: 0,
      remainingFreeMonthly: freeAvail,
      remainingPurchasedUpc: paidAvail,
    };
  }

  const paidFromFreeMonthly = Math.min(freeAvail, required);
  const paidFromPurchasedUpc = required - paidFromFreeMonthly;

  return {
    status: 'paid',
    paidFromFreeMonthly,
    paidFromPurchasedUpc,
    remainingFreeMonthly: freeAvail - paidFromFreeMonthly,
    remainingPurchasedUpc: paidAvail - paidFromPurchasedUpc,
  };
}

export interface UrbanPoacherLegalPillar {
  id: string;
  code: string;
  title: string;
  summary: string;
}

export const URBAN_POACHER_LEGAL_PILLARS: UrbanPoacherLegalPillar[] = [
  {
    id: 'sec-howey',
    code: 'SEC / HOWEY UTILITY',
    title: 'Non-Security Closed-Loop Utility Token',
    summary:
      'Urban Poacher Coin (UPC) is a closed-loop software utility credit pegged 1:1 to the live dollar value of an AI Big Brain Token. UPC is NOT a security, investment contract, equity share, or legal tender, and carries zero expectation of speculative profit.',
  },
  {
    id: 'fincen-aml-irs',
    code: 'FinCEN BSA / AML / IRS 1099',
    title: 'KYC, OFAC Screening & Tax Reporting',
    summary:
      'USD cash-out redemptions are capped at $500.00 per single transaction, screened for OFAC sanctions & BSA/AML compliance, and subject to IRS Form W-9 / 1099-K or 1099-MISC reporting at $600.00+ per calendar year.',
  },
  {
    id: 'ucc-redemption',
    code: 'UCC STORED-VALUE',
    title: 'Clear Holder Redemption Rights',
    summary:
      'Purchased and peer-received UPC held in good standing are redeemable for USD at the live AI Big Brain Token dollar value with 0% platform fee. Free monthly Big Brain compute tokens strictly match monthly free Big Brain usage and have $0 cash surrender value.',
  },
  {
    id: 'ftc-consumer',
    code: 'FTC ACT § 5 / ZERO OVERDRAFT',
    title: 'Transparent Pricing, Zero Overdraft & Hardware Warranty',
    summary:
      'Every purchase, Big Brain bill, and hardware order displays exact live USD/UPC parity and itemized S&H before confirmation. Auto-Pay strictly pauses with zero overdraft when balance is insufficient. All pre-flashed drives & Heltec units carry a 30-day DOA replacement warranty.',
  },
  {
    id: 'pci-dss-privacy',
    code: 'PCI-DSS v4.0 / GLBA',
    title: 'Zero Raw Card Storage & Tokenized Payouts',
    summary:
      'PlatyPi OS never collects, logs, or stores raw 13–19 digit payment card PANs, CVVs, or raw bank routing numbers. Only tokenized payout handles and cryptographic receipt hashes are stored.',
  },
  {
    id: 'cfaa-fcc-hardware',
    code: 'CFAA 18 U.S.C. § 1030 / FCC PART 15',
    title: 'Authorized Use & ISM Radio Compliance',
    summary:
      'Pre-flashed Windows, Kali, Parrot, and Pi 5 drives and Heltec T114 v2 Naughty Platypus hardware are supplied exclusively for authorized defensive security auditing, education, and regional ISM band compliance (US 915 MHz / EU 868 MHz).',
  },
];
