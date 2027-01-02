import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLiveAiBigBrainRate,
  containsSensitiveRawPaymentNumber,
  evaluateBigBrainBillSettlement,
  evaluateCashOutRequest,
  HARDWARE_STORE_CATALOG,
  quoteHardwareOrder,
  upcToUsdCentsAtRate,
  URBAN_POACHER_LEGAL_PILLARS,
  usdCentsToUpcAtRate,
} from './urbanPoacherStoreLogic';

test('live AI Big Brain token parity oracle maintains dynamic 1:1 USD equivalence', () => {
  const defaultRate = buildLiveAiBigBrainRate();
  assert.equal(defaultRate.usdPerToken, 0.01);
  assert.equal(defaultRate.tokensPerUsd, 100);
  assert.equal(usdCentsToUpcAtRate(2000, defaultRate), 2000);
  assert.equal(upcToUsdCentsAtRate(500, defaultRate), 500);

  const updatedRate = buildLiveAiBigBrainRate(0.025);
  assert.equal(updatedRate.usdPerToken, 0.025);
  assert.equal(updatedRate.tokensPerUsd, 40);
  assert.equal(usdCentsToUpcAtRate(1000, updatedRate), 400);
  assert.equal(upcToUsdCentsAtRate(400, updatedRate), 1000);
});

test('hardware catalog has 5 separate listings with exact OS advertising, pricing & Heltec T114 v2 Naughty Platypus', () => {
  assert.equal(HARDWARE_STORE_CATALOG.length, 5);

  const byId = new Map(HARDWARE_STORE_CATALOG.map((item) => [item.id, item]));
  for (const ztId of [
    'preflashed-windows-zerotrace',
    'preflashed-kali-zerotrace',
    'preflashed-parrot-zerotrace',
  ] as const) {
    const item = byId.get(ztId);
    assert.ok(item, `Missing ${ztId}`);
    assert.equal(item.basePriceCents, 2000);
    assert.ok(item.badgeText.includes('ZERO=TRACE'));
  }

  const pi5 = byId.get('preflashed-pi5-full-os');
  assert.ok(pi5);
  assert.equal(pi5.basePriceCents, 2000);
  assert.ok(pi5.badgeText.includes('FULL OPERATING SYSTEM'));

  const heltec = byId.get('heltec-t114-v2-naughty-platypus');
  assert.ok(heltec);
  assert.ok(heltec.title.includes('Heltec'));
  assert.ok(heltec.title.includes('T114 v2'));
  assert.ok(heltec.title.includes('Naughty Platypus'));
  assert.equal(URBAN_POACHER_LEGAL_PILLARS.length, 6);
});

test('hardware order quote calculates $20 + S&H and equivalent UPC cleanly', () => {
  const rate = buildLiveAiBigBrainRate(0.01);
  const res = quoteHardwareOrder({
    productId: 'preflashed-kali-zerotrace',
    variantId: 'usb-32-64gb',
    quantity: 1,
    rate,
  });
  assert.equal(res.ok, true);
  assert.equal(res.quote?.subtotalCents, 2000);
  assert.equal(res.quote?.shippingHandlingCents, 695);
  assert.equal(res.quote?.totalUsdCents, 2695);
  assert.equal(res.quote?.totalUsdFormatted, '$26.95');
  assert.equal(res.quote?.equivalentUpc, 2695);
});

test('holder cash-out enforces redeemable balance, FinCEN $500 cap, and PCI-DSS raw card filtering', () => {
  const rate = buildLiveAiBigBrainRate(0.01);
  assert.equal(containsSensitiveRawPaymentNumber('4111 1111 1111 1111'), true);
  assert.equal(containsSensitiveRawPaymentNumber('@urbanpoacher-holder'), false);

  const pciBlocked = evaluateCashOutRequest({
    tokensRequested: 500,
    redeemableBalanceTokens: 1000,
    payoutMethod: 'paypal-venmo-payout',
    payoutDestination: '4111 1111 1111 1111',
    legalAttestationAccepted: true,
    rate,
  });
  assert.equal(pciBlocked.ok, false);
  assert.ok(pciBlocked.error?.includes('PCI-DSS'));

  const capBlocked = evaluateCashOutRequest({
    tokensRequested: 60_000,
    redeemableBalanceTokens: 70_000,
    payoutMethod: 'ach-direct-deposit',
    payoutDestination: 'ach_tok_1234',
    legalAttestationAccepted: true,
    rate,
  });
  assert.equal(capBlocked.ok, false);
  assert.ok(capBlocked.error?.includes('$500.00'));

  const okCashout = evaluateCashOutRequest({
    tokensRequested: 1500,
    redeemableBalanceTokens: 2000,
    payoutMethod: 'paypal-venmo-payout',
    payoutDestination: 'holder@example.com',
    legalAttestationAccepted: true,
    ytdRedeemedUsdCents: 59_000,
    rate,
  });
  assert.equal(okCashout.ok, true);
  assert.equal(okCashout.usdCents, 1500);
  assert.equal(okCashout.irs1099Required, true);
  assert.equal(okCashout.remainingRedeemableTokens, 500);
});

test('Big Brain token bills seamlessly charge UPC 1:1 when covered and strictly pause with zero overdraft when insufficient', () => {
  const rate = buildLiveAiBigBrainRate(0.01);

  const paid = evaluateBigBrainBillSettlement({
    serviceName: 'Deep Research Brief',
    requiredUpc: 120,
    freeMonthlyRemaining: 100,
    purchasedUpcRemaining: 50,
    autoPayEnabled: true,
    rate,
  });
  assert.equal(paid.status, 'paid');
  assert.equal(paid.paidFromFreeMonthly, 100);
  assert.equal(paid.paidFromPurchasedUpc, 20);
  assert.equal(paid.remainingFreeMonthly, 0);
  assert.equal(paid.remainingPurchasedUpc, 30);

  // Strict Zero-Overdraft: balance stays completely untouched when required > available
  const paused = evaluateBigBrainBillSettlement({
    serviceName: 'Enterprise Fleet Audit',
    requiredUpc: 1200,
    freeMonthlyRemaining: 100,
    purchasedUpcRemaining: 30,
    autoPayEnabled: true,
    rate,
  });
  assert.equal(paused.status, 'paused-insufficient-balance');
  assert.equal(paused.paidFromFreeMonthly, 0);
  assert.equal(paused.paidFromPurchasedUpc, 0);
  assert.equal(paused.remainingFreeMonthly, 100);
  assert.equal(paused.remainingPurchasedUpc, 30);
  assert.ok(paused.pauseEstimate);
  assert.equal(paused.pauseEstimate.shortfallUpc, 1070);
  assert.ok(paused.pauseEstimate.recommendedTopUpUpc >= 1070);
});
