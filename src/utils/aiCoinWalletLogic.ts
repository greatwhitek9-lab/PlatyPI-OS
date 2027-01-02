import type { HybridRouteDestination, HybridRoutingMode } from './hybridRouterLogic.ts';

export const DEFAULT_MONTHLY_FREE_BIG_BRAIN_USAGE = 500;
export const DEFAULT_MONTHLY_FREE_COINS = DEFAULT_MONTHLY_FREE_BIG_BRAIN_USAGE;
export const STANDARD_CLOUD_AI_COIN_COST = 15;
export const HEAVY_CLOUD_AI_COIN_COST = 35;

export interface UrbanPoacherTokenPack {
  id: 'dingo-500' | 'syndicate-1500' | 'kaiju-5000';
  name: string;
  tokens: number;
  priceUsd: number;
  priceAud: number;
  badge: string;
  description: string;
}

export const URBAN_POACHER_TOKEN_PACKS: UrbanPoacherTokenPack[] = [
  {
    id: 'dingo-500',
    name: 'Outback Scout Pack',
    tokens: 500,
    priceUsd: 5.0,
    priceAud: 4.99,
    badge: 'Starter Top-Up',
    description: 'Adds 500 permanent Poacher Coins (~33 standard Big AI calls or 14 --big escalations). Never expires.',
  },
  {
    id: 'syndicate-1500',
    name: 'Netrunner Syndicate Pack',
    tokens: 1500,
    priceUsd: 12.0,
    priceAud: 11.99,
    badge: 'Most Popular',
    description: 'Adds 1,500 permanent Poacher Coins for extended Big Brain agents, Wireshark, and DuckyScript synthesis.',
  },
  {
    id: 'kaiju-5000',
    name: 'Urban Poacher Kaiju Fleet',
    tokens: 5000,
    priceUsd: 30.0,
    priceAud: 29.99,
    badge: 'Best Value',
    description: 'Adds 5,000 permanent Poacher Coins for heavy multi-model labs, Deep Research, and fleet deployments.',
  },
];

export interface AiWalletBalanceState {
  monthKey: string;
  monthlyFreeLimit: number;
  freeCoinsUsedThisMonth: number;
  purchasedTokens: number;
}

export interface AiUsageEventSummary {
  id: string;
  timestamp: string;
  companion: string;
  routeLabel: string;
  coinsCharged: number;
  paidFrom: 'free-monthly' | 'purchased-tokens' | 'local-free';
}

export interface PublicAiWalletSnapshot {
  monthKey: string;
  monthlyFreeLimit: number;
  monthlyFreeBigBrainAllowed?: number;
  freeCoinsUsedThisMonth: number;
  freeBigBrainUsedThisMonth?: number;
  freeCoinsRemaining: number;
  freeBigBrainRemaining?: number;
  freeMonthlySyncLabel?: string;
  purchasedTokens: number;
  totalSpendableCoins: number;
  standardCloudCost: number;
  heavyCloudCost: number;
  vendorName: string;
  contactEmail: string;
  checkoutUrl: string;
  adminEnvLocked: boolean;
  adminClaimed: boolean;
  packs: UrbanPoacherTokenPack[];
  recentUsage: AiUsageEventSummary[];
}

export interface CoinQuotaEvaluation {
  allowed: boolean;
  costCoins: number;
  freeCoinsAvailable: number;
  totalAvailableCoins: number;
  wouldUseFreeCoins: number;
  wouldUsePurchasedTokens: number;
  sourceBucket: 'local-free' | 'free-monthly' | 'purchased-tokens' | 'split-free-and-paid' | 'insufficient';
  reason: string;
}

export interface VoucherRecord {
  id: string;
  code: string;
  tokens: number;
  packId: string;
  issuedBy: string;
  createdAt: string;
  redeemedAt: string | null;
  note?: string;
}

export interface TokenOrderRequest {
  id: string;
  packId: UrbanPoacherTokenPack['id'];
  packName: string;
  tokens: number;
  priceUsd?: number;
  priceAud: number;
  customerEmail: string;
  customerNote: string;
  createdAt: string;
  status: 'pending' | 'fulfilled';
  fulfilledVoucherCode?: string;
}

export function getCurrentMonthKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function rolloverWalletMonth<T extends AiWalletBalanceState>(
  state: T,
  currentMonthKey: string = getCurrentMonthKey()
): T {
  const limit = clampMonthlyLimit(state.monthlyFreeLimit);
  if (state.monthKey === currentMonthKey) {
    return {
      ...state,
      monthlyFreeLimit: limit,
      freeCoinsUsedThisMonth: Math.max(0, Math.min(limit * 2, Math.floor(state.freeCoinsUsedThisMonth))),
      purchasedTokens: Math.max(0, Math.floor(state.purchasedTokens)),
    };
  }
  return {
    ...state,
    monthKey: currentMonthKey,
    monthlyFreeLimit: limit,
    freeCoinsUsedThisMonth: 0,
    purchasedTokens: Math.max(0, Math.floor(state.purchasedTokens)),
  };
}

export function clampMonthlyLimit(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_MONTHLY_FREE_BIG_BRAIN_USAGE;
  return Math.max(50, Math.min(25_000, Math.round(num)));
}

/**
 * Guarantees that the free monthly Urban Poacher token allowance strictly equals
 * the monthly free AI Big Brain usage allowed (1:1 parity).
 */
export function syncFreeMonthlyTokensWithBigBrainAllowance(
  monthlyFreeBigBrainUsageAllowed: unknown
): {
  monthlyFreeLimit: number;
  monthlyFreeBigBrainAllowed: number;
  syncLabel: string;
} {
  const synced = clampMonthlyLimit(monthlyFreeBigBrainUsageAllowed);
  return {
    monthlyFreeLimit: synced,
    monthlyFreeBigBrainAllowed: synced,
    syncLabel: `${synced.toLocaleString()} Free Monthly Tokens = ${synced.toLocaleString()} Free Monthly AI Big Brain Usage Allowed (1:1)`,
  };
}

export function calculateBigAiCoinCost(params: {
  destination: HybridRouteDestination;
  bigFlagUsed?: boolean;
  routingMode?: HybridRoutingMode;
  redirected?: boolean;
}): number {
  if (params.redirected) return 0;
  if (params.destination !== 'frontier-cloud') return 0;
  if (params.bigFlagUsed || params.routingMode === 'cloud-heavy') {
    return HEAVY_CLOUD_AI_COIN_COST;
  }
  return STANDARD_CLOUD_AI_COIN_COST;
}

export function evaluateAiQuota(
  wallet: AiWalletBalanceState,
  costCoins: number
): CoinQuotaEvaluation {
  const cleanCost = Math.max(0, Math.floor(costCoins));
  const freeAvail = Math.max(0, wallet.monthlyFreeLimit - wallet.freeCoinsUsedThisMonth);
  const paidAvail = Math.max(0, wallet.purchasedTokens);
  const totalAvail = freeAvail + paidAvail;

  if (cleanCost === 0) {
    return {
      allowed: true,
      costCoins: 0,
      freeCoinsAvailable: freeAvail,
      totalAvailableCoins: totalAvail,
      wouldUseFreeCoins: 0,
      wouldUsePurchasedTokens: 0,
      sourceBucket: 'local-free',
      reason: 'Local llama.cpp (:8080) & Offline Studio always cost 0 Coins.',
    };
  }

  if (freeAvail >= cleanCost) {
    return {
      allowed: true,
      costCoins: cleanCost,
      freeCoinsAvailable: freeAvail,
      totalAvailableCoins: totalAvail,
      wouldUseFreeCoins: cleanCost,
      wouldUsePurchasedTokens: 0,
      sourceBucket: 'free-monthly',
      reason: `Covered by Monthly Free AI Allowance (${freeAvail} free coins available this month).`,
    };
  }

  const paidNeeded = cleanCost - freeAvail;
  if (paidAvail >= paidNeeded) {
    return {
      allowed: true,
      costCoins: cleanCost,
      freeCoinsAvailable: freeAvail,
      totalAvailableCoins: totalAvail,
      wouldUseFreeCoins: freeAvail,
      wouldUsePurchasedTokens: paidNeeded,
      sourceBucket: freeAvail > 0 ? 'split-free-and-paid' : 'purchased-tokens',
      reason:
        freeAvail > 0
          ? `Uses remaining ${freeAvail} free monthly coins plus ${paidNeeded} Urban Poacher AI Tokens.`
          : `Uses ${paidNeeded} Urban Poacher AI Tokens (monthly free allowance exhausted).`,
    };
  }

  return {
    allowed: false,
    costCoins: cleanCost,
    freeCoinsAvailable: freeAvail,
    totalAvailableCoins: totalAvail,
    wouldUseFreeCoins: 0,
    wouldUsePurchasedTokens: 0,
    sourceBucket: 'insufficient',
    reason: `Monthly free Big Model AI coin limit reached (${freeAvail} free / ${paidAvail} paid remaining; call needs ${cleanCost} coins). Buy additional AI Tokens through Urban Poacher Tech or run local llama.cpp (:8080) for free.`,
  };
}

export function applyAiCoinCharge<T extends AiWalletBalanceState>(
  wallet: T,
  costCoins: number
): { nextWallet: T; evaluation: CoinQuotaEvaluation } {
  const evaluation = evaluateAiQuota(wallet, costCoins);
  if (!evaluation.allowed || costCoins <= 0) {
    return { nextWallet: wallet, evaluation };
  }

  return {
    evaluation,
    nextWallet: {
      ...wallet,
      freeCoinsUsedThisMonth: wallet.freeCoinsUsedThisMonth + evaluation.wouldUseFreeCoins,
      purchasedTokens: Math.max(0, wallet.purchasedTokens - evaluation.wouldUsePurchasedTokens),
    },
  };
}

export function normalizeVoucherCode(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function isValidVoucherCodeFormat(code: string): boolean {
  return /^UPT-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code);
}

export function redeemVoucherFromList(
  vouchers: VoucherRecord[],
  rawCode: unknown,
  nowIso: string = new Date().toISOString()
): {
  ok: boolean;
  error?: string;
  tokensAdded: number;
  matchedVoucher?: VoucherRecord;
  nextVouchers: VoucherRecord[];
} {
  const code = normalizeVoucherCode(rawCode);
  if (!isValidVoucherCodeFormat(code)) {
    return {
      ok: false,
      error: 'Enter a valid Urban Poacher voucher code (format: UPT-XXXX-XXXX-XXXX).',
      tokensAdded: 0,
      nextVouchers: vouchers,
    };
  }

  const idx = vouchers.findIndex((v) => v.code.toUpperCase() === code);
  if (idx === -1) {
    return {
      ok: false,
      error: 'Voucher code was not recognized. Check spelling or request a new code from Urban Poacher Tech.',
      tokensAdded: 0,
      nextVouchers: vouchers,
    };
  }

  const target = vouchers[idx];
  if (target.redeemedAt) {
    return {
      ok: false,
      error: `Voucher ${code} was already redeemed on ${target.redeemedAt.slice(0, 10)}.`,
      tokensAdded: 0,
      nextVouchers: vouchers,
    };
  }

  if (!Number.isFinite(target.tokens) || target.tokens <= 0) {
    return {
      ok: false,
      error: 'Voucher token amount is invalid.',
      tokensAdded: 0,
      nextVouchers: vouchers,
    };
  }

  const updated: VoucherRecord = { ...target, redeemedAt: nowIso };
  const nextVouchers = [...vouchers];
  nextVouchers[idx] = updated;

  return {
    ok: true,
    tokensAdded: Math.floor(target.tokens),
    matchedVoucher: updated,
    nextVouchers,
  };
}

function isBlockedPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::'
  ) {
    return true;
  }
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return !host.includes('.');
}

export function sanitizeCheckoutUrl(raw: unknown): { valid: boolean; url: string; error?: string } {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { valid: true, url: '' };
  if (trimmed.length > 500) {
    return { valid: false, url: '', error: 'Checkout URL must be 500 characters or fewer.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, url: '', error: 'Checkout URL must start with https://.' };
    }
    if (isBlockedPrivateHost(parsed.hostname)) {
      return { valid: false, url: '', error: 'Checkout URL must point to a public storefront domain.' };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, url: '', error: 'Invalid Urban Poacher checkout URL.' };
  }
}

export function sanitizeEmailAddress(raw: unknown): string {
  const trimmed = String(raw ?? '').trim().slice(0, 120);
  if (!trimmed) return '';
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(trimmed) ? trimmed : '';
}
