import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAiCoinCharge,
  calculateBigAiCoinCost,
  DEFAULT_MONTHLY_FREE_BIG_BRAIN_USAGE,
  DEFAULT_MONTHLY_FREE_COINS,
  evaluateAiQuota,
  getCurrentMonthKey,
  HEAVY_CLOUD_AI_COIN_COST,
  redeemVoucherFromList,
  rolloverWalletMonth,
  sanitizeCheckoutUrl,
  sanitizeEmailAddress,
  STANDARD_CLOUD_AI_COIN_COST,
  syncFreeMonthlyTokensWithBigBrainAllowance,
  URBAN_POACHER_TOKEN_PACKS,
  type VoucherRecord,
} from './aiCoinWalletLogic';

test('local llama.cpp and defensive redirects cost 0 coins while Frontier Cloud costs 15 or 35 coins', () => {
  assert.equal(
    calculateBigAiCoinCost({ destination: 'local-llama', routingMode: 'auto' }),
    0
  );
  assert.equal(
    calculateBigAiCoinCost({ destination: 'offline-fallback', routingMode: 'auto' }),
    0
  );
  assert.equal(
    calculateBigAiCoinCost({ destination: 'frontier-cloud', routingMode: 'auto', redirected: true }),
    0
  );
  assert.equal(
    calculateBigAiCoinCost({ destination: 'frontier-cloud', routingMode: 'auto', bigFlagUsed: false }),
    STANDARD_CLOUD_AI_COIN_COST
  );
  assert.equal(
    calculateBigAiCoinCost({ destination: 'frontier-cloud', routingMode: 'auto', bigFlagUsed: true }),
    HEAVY_CLOUD_AI_COIN_COST
  );
  assert.equal(
    calculateBigAiCoinCost({ destination: 'frontier-cloud', routingMode: 'cloud-heavy' }),
    HEAVY_CLOUD_AI_COIN_COST
  );
});

test('evaluateAiQuota and applyAiCoinCharge spend free monthly allowance before Urban Poacher paid tokens', () => {
  const initial = {
    monthKey: '2026-12',
    monthlyFreeLimit: DEFAULT_MONTHLY_FREE_COINS,
    freeCoinsUsedThisMonth: 490,
    purchasedTokens: 100,
  };

  // Only 10 free coins left, heavy call costs 35 -> uses 10 free + 25 paid tokens
  const split = applyAiCoinCharge(initial, 35);
  assert.equal(split.evaluation.allowed, true);
  assert.equal(split.evaluation.sourceBucket, 'split-free-and-paid');
  assert.equal(split.evaluation.wouldUseFreeCoins, 10);
  assert.equal(split.evaluation.wouldUsePurchasedTokens, 25);
  assert.equal(split.nextWallet.freeCoinsUsedThisMonth, 500);
  assert.equal(split.nextWallet.purchasedTokens, 75);

  // Free monthly exhausted + 0 purchased tokens -> blocked with helpful vendor message
  const emptyWallet = {
    monthKey: '2026-12',
    monthlyFreeLimit: 500,
    freeCoinsUsedThisMonth: 500,
    purchasedTokens: 0,
  };
  const denied = evaluateAiQuota(emptyWallet, 15);
  assert.equal(denied.allowed, false);
  assert.equal(denied.sourceBucket, 'insufficient');
  assert.ok(denied.reason.includes('Urban Poacher Tech'));

  // Local query remains allowed even with 0 coins!
  const localFree = evaluateAiQuota(emptyWallet, 0);
  assert.equal(localFree.allowed, true);
  assert.equal(localFree.sourceBucket, 'local-free');
});

test('rolloverWalletMonth resets free monthly spend cleanly while keeping purchased Urban Poacher tokens', () => {
  const rolled = rolloverWalletMonth(
    {
      monthKey: '2026-11',
      monthlyFreeLimit: 500,
      freeCoinsUsedThisMonth: 500,
      purchasedTokens: 1200,
    },
    getCurrentMonthKey(new Date('2026-12-05T10:00:00Z'))
  );
  assert.equal(rolled.monthKey, '2026-12');
  assert.equal(rolled.freeCoinsUsedThisMonth, 0);
  assert.equal(rolled.purchasedTokens, 1200);
});

test('redeemVoucherFromList credits valid single-use Urban Poacher codes and blocks reuse', () => {
  const sampleVouchers: VoucherRecord[] = [
    {
      id: 'v1',
      code: 'UPT-AB12-CD34-EF56',
      tokens: 1500,
      packId: URBAN_POACHER_TOKEN_PACKS[1].id,
      issuedBy: 'Urban Poacher Tech',
      createdAt: '2026-12-05T00:00:00Z',
      redeemedAt: null,
    },
  ];

  const badFormat = redeemVoucherFromList(sampleVouchers, 'FREE-COINS');
  assert.equal(badFormat.ok, false);

  const first = redeemVoucherFromList(sampleVouchers, ' upt-ab12-cd34-ef56 ', '2026-12-05T01:00:00Z');
  assert.equal(first.ok, true);
  assert.equal(first.tokensAdded, 1500);
  assert.equal(first.nextVouchers[0].redeemedAt, '2026-12-05T01:00:00Z');

  const reuse = redeemVoucherFromList(first.nextVouchers, 'UPT-AB12-CD34-EF56');
  assert.equal(reuse.ok, false);
  assert.ok(reuse.error?.includes('already redeemed'));
});

test('sanitizeCheckoutUrl enforces public HTTPS links and blocks SSRF/XSS schemes', () => {
  assert.equal(sanitizeCheckoutUrl('').valid, true);
  assert.equal(sanitizeCheckoutUrl('https://pay.urbanpoacher.tech/ai-tokens').valid, true);
  assert.equal(sanitizeCheckoutUrl('http://pay.urbanpoacher.tech/ai-tokens').valid, false);
  assert.equal(sanitizeCheckoutUrl('javascript:alert(1)').valid, false);
  assert.equal(sanitizeCheckoutUrl('https://127.0.0.1/pay').valid, false);
  assert.equal(sanitizeCheckoutUrl('https://192.168.1.10/pay').valid, false);
  assert.equal(sanitizeEmailAddress('owner@urbanpoacher.tech'), 'owner@urbanpoacher.tech');
  assert.equal(sanitizeEmailAddress('not an email'), '');
});

test('free monthly tokens strictly equal monthly free AI Big Brain usage allowed', () => {
  assert.equal(DEFAULT_MONTHLY_FREE_COINS, DEFAULT_MONTHLY_FREE_BIG_BRAIN_USAGE);
  const synced = syncFreeMonthlyTokensWithBigBrainAllowance(750);
  assert.equal(synced.monthlyFreeLimit, 750);
  assert.equal(synced.monthlyFreeBigBrainAllowed, 750);
  assert.ok(synced.syncLabel.includes('750'));
  const fallback = syncFreeMonthlyTokensWithBigBrainAllowance('invalid');
  assert.equal(fallback.monthlyFreeLimit, DEFAULT_MONTHLY_FREE_BIG_BRAIN_USAGE);
  assert.equal(fallback.monthlyFreeBigBrainAllowed, DEFAULT_MONTHLY_FREE_BIG_BRAIN_USAGE);
});
