import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  appendLedgerEntry,
  formatLedgerAsCsv,
  hmacSha256Hex,
  LEDGER_GENESIS_HASH,
  POACHER_COIN_AGENTS,
  POACHER_COINS_PER_USD,
  quotePoacherCoinsToUsd,
  quoteUsdToPoacherCoins,
  resolveEffectiveEscrowStatus,
  sha256Hex,
  summarizeLedgerTotals,
  verifyLedgerChain,
  verifySingleReceipt,
} from './poacherCoinLedgerLogic';

const TEST_SIGNING_KEY = 'unit-test-urban-poacher-signing-key-32bytes';

test('pure TypeScript sha256Hex and hmacSha256Hex match Node native crypto byte-for-byte', () => {
  const vectors = [
    '',
    'abc',
    'Urban Poacher Coin 3rd-Party Escrow Ledger',
    'a'.repeat(130), // spans multiple 64-byte blocks
    'Platypi 🦘 $25.00 USD -> 2500 UPC',
  ];

  for (const input of vectors) {
    const expectedHash = crypto.createHash('sha256').update(input, 'utf8').digest('hex');
    assert.equal(sha256Hex(input), expectedHash, `SHA-256 mismatch for length ${input.length}`);

    const expectedHmac = crypto
      .createHmac('sha256', TEST_SIGNING_KEY)
      .update(input, 'utf8')
      .digest('hex');
    assert.equal(
      hmacSha256Hex(TEST_SIGNING_KEY, input),
      expectedHmac,
      `HMAC-SHA256 mismatch for length ${input.length}`
    );
  }

  // Test long HMAC key (> 64 bytes) hashing path
  const longKey = 'K'.repeat(90);
  assert.equal(
    hmacSha256Hex(longKey, 'receipt-payload'),
    crypto.createHmac('sha256', longKey).update('receipt-payload', 'utf8').digest('hex')
  );
});

test('quoteUsdToPoacherCoins and quotePoacherCoinsToUsd use exact integer-cent math and enforce bounds', () => {
  const q10 = quoteUsdToPoacherCoins(10);
  assert.equal(q10.valid, true);
  assert.equal(q10.usdCents, 1000);
  assert.equal(q10.usdFormatted, '$10.00 USD');
  assert.equal(q10.poacherCoins, 10 * POACHER_COINS_PER_USD);

  const qDecimal = quoteUsdToPoacherCoins('12.50');
  assert.equal(qDecimal.valid, true);
  assert.equal(qDecimal.usdCents, 1250);
  assert.equal(qDecimal.poacherCoins, 1250);

  // Reject out-of-range or NaN inputs
  assert.equal(quoteUsdToPoacherCoins(0.5).valid, false);
  assert.equal(quoteUsdToPoacherCoins(501).valid, false);
  assert.equal(quoteUsdToPoacherCoins(-25).valid, false);
  assert.equal(quoteUsdToPoacherCoins('not-a-number').valid, false);

  const reverse = quotePoacherCoinsToUsd(2500);
  assert.equal(reverse.usdCents, 2500);
  assert.equal(reverse.usdFormatted, '$25.00 USD');
});

test('appendLedgerEntry builds a cryptographically linked hash chain verified by 3rd-party verifier', () => {
  assert.equal(POACHER_COIN_AGENTS.length, 3);

  const step1 = appendLedgerEntry(
    [],
    {
      txType: 'usd-to-coins',
      agentId: 'upc-usd-exchange-agent',
      fromParty: 'Alex (USD Buyer)',
      toParty: 'Urban Poacher Treasury',
      usdCents: 2000,
      poacherCoins: 2000,
      coinDirection: 'escrow-hold',
      goodsCategory: 'poacher-coins',
      goodsDescription: '2,000 Urban Poacher Coins ($20.00 USD Escrow Order)',
      escrowStatus: 'pending-settlement',
      externalPaymentRef: 'WIRE-2026-8841',
      timestamp: '2026-12-13T10:00:00.000Z',
    },
    TEST_SIGNING_KEY
  );

  assert.equal(step1.entry.seq, 1);
  assert.equal(step1.entry.prevHash, LEDGER_GENESIS_HASH);
  assert.match(step1.entry.thirdPartyProofCode, /^UPC-PROOF-[0-9A-F]{16}$/);

  // Owner settles pending USD order via append-only linked entry (never mutating seq 1!)
  const step2 = appendLedgerEntry(
    step1.nextChain,
    {
      txType: 'escrow-status-update',
      agentId: 'upc-escrow-auditor-agent',
      fromParty: 'Urban Poacher Treasury',
      toParty: 'Alex (USD Buyer)',
      usdCents: 2000,
      poacherCoins: 2000,
      coinDirection: 'credit',
      goodsCategory: 'poacher-coins',
      goodsDescription: 'Verified USD settlement received; released 2,000 Poacher Coins.',
      escrowStatus: 'verified-settled',
      relatedReceiptId: step1.entry.receiptId,
      externalPaymentRef: 'WIRE-2026-8841',
      timestamp: '2026-12-13T10:05:00.000Z',
    },
    TEST_SIGNING_KEY
  );

  // Operator spends coins on AI and sends coins for hardware goods
  const step3 = appendLedgerEntry(
    step2.nextChain,
    {
      txType: 'coins-for-ai',
      agentId: 'upc-ai-compute-agent',
      fromParty: 'Operator Wallet',
      toParty: 'Big Brain Cloud Agent',
      usdCents: 35,
      poacherCoins: 35,
      coinDirection: 'debit',
      goodsCategory: 'ai-compute',
      goodsDescription: 'Heavy Big Brain Deep Research analysis session',
      escrowStatus: 'verified-settled',
      timestamp: '2026-12-13T10:10:00.000Z',
    },
    TEST_SIGNING_KEY
  );

  const step4 = appendLedgerEntry(
    step3.nextChain,
    {
      txType: 'goods-settlement',
      agentId: 'upc-escrow-auditor-agent',
      fromParty: 'Operator Wallet',
      toParty: 'Urban Poacher Hardware Desk',
      usdCents: 1500,
      poacherCoins: 1500,
      coinDirection: 'escrow-hold',
      goodsCategory: 'hardware-good',
      goodsDescription: 'PlatyPi Beast 128GB Pre-Flashed USB Kit',
      escrowStatus: 'pending-settlement',
      timestamp: '2026-12-13T10:15:00.000Z',
    },
    TEST_SIGNING_KEY
  );

  const chain = step4.nextChain;
  const chainCheck = verifyLedgerChain(chain, TEST_SIGNING_KEY);
  assert.equal(chainCheck.valid, true);
  assert.equal(chainCheck.totalEntries, 4);
  assert.equal(chainCheck.checkedSignatures, true);

  // Effective escrow status on seq 1 should now be verified-settled via linked seq 2!
  const resolved = resolveEffectiveEscrowStatus(chain, step1.entry.receiptId);
  assert.equal(resolved.status, 'verified-settled');
  assert.equal(resolved.linkedUpdates.length, 1);

  // 3rd-party receipt verification with proof code
  const singleOk = verifySingleReceipt(
    chain,
    step1.entry.receiptId,
    step1.entry.thirdPartyProofCode,
    TEST_SIGNING_KEY
  );
  assert.equal(singleOk.verified, true);
  assert.equal(singleOk.effectiveEscrowStatus, 'verified-settled');

  // Forged proof code must fail verification
  const singleForged = verifySingleReceipt(
    chain,
    step1.entry.receiptId,
    'UPC-PROOF-0000000000000000',
    TEST_SIGNING_KEY
  );
  assert.equal(singleForged.verified, false);
  assert.equal(singleForged.signatureValid, false);

  // Totals summary must NOT double-count USD from the linked status update
  const totals = summarizeLedgerTotals(chain);
  assert.equal(totals.usdSettledCents, 2035); // $20.00 settled order + $0.35 AI job
  assert.equal(totals.usdPendingCents, 1500); // $15.00 pending hardware kit
  assert.equal(totals.coinsSpentOnAi, 35);
  assert.equal(totals.coinsSentTransfers, 1500);
  assert.equal(totals.goodsTrackedCount, 1);
  assert.equal(totals.pendingEscrowCount, 1);
});

test('verifyLedgerChain immediately detects tampering with USD amount, goods, or proof code', () => {
  const s1 = appendLedgerEntry(
    [],
    {
      txType: 'usd-to-coins',
      agentId: 'upc-usd-exchange-agent',
      fromParty: 'Buyer',
      toParty: 'Treasury',
      usdCents: 1000,
      poacherCoins: 1000,
      coinDirection: 'escrow-hold',
      goodsCategory: 'poacher-coins',
      goodsDescription: '1000 UPC Order',
      escrowStatus: 'pending-settlement',
    },
    TEST_SIGNING_KEY
  );
  const s2 = appendLedgerEntry(
    s1.nextChain,
    {
      txType: 'coins-for-ai',
      agentId: 'upc-ai-compute-agent',
      fromParty: 'Operator',
      toParty: 'Big Brain',
      usdCents: 15,
      poacherCoins: 15,
      coinDirection: 'debit',
      goodsCategory: 'ai-compute',
      goodsDescription: 'Standard Cloud AI Query',
      escrowStatus: 'verified-settled',
    },
    TEST_SIGNING_KEY
  );

  // Tamper with usdCents on entry 1
  const tamperedMoney = s2.nextChain.map((e, idx) => (idx === 0 ? { ...e, usdCents: 99999 } : e));
  const checkMoney = verifyLedgerChain(tamperedMoney, TEST_SIGNING_KEY);
  assert.equal(checkMoney.valid, false);
  assert.equal(checkMoney.brokenAtSeq, 1);

  // Tamper with goodsDescription on entry 2
  const tamperedGoods = s2.nextChain.map((e, idx) =>
    idx === 1 ? { ...e, goodsDescription: 'Altered Goods Description' } : e
  );
  const checkGoods = verifyLedgerChain(tamperedGoods, TEST_SIGNING_KEY);
  assert.equal(checkGoods.valid, false);
  assert.equal(checkGoods.brokenAtSeq, 2);

  // Wrong signing key detects signature failure
  const wrongKey = verifyLedgerChain(s2.nextChain, 'different-signing-key');
  assert.equal(wrongKey.valid, false);
  assert.equal(wrongKey.brokenAtSeq, 1);
});

test('formatLedgerAsCsv neutralizes spreadsheet formula injection payloads', () => {
  const s1 = appendLedgerEntry(
    [],
    {
      txType: 'goods-settlement',
      agentId: 'upc-escrow-auditor-agent',
      fromParty: '=HYPERLINK("http://evil.example","click")',
      toParty: '+SUM(A1:A5)',
      usdCents: 500,
      poacherCoins: 500,
      coinDirection: 'debit',
      goodsCategory: 'digital-good',
      goodsDescription: '@CMD("calc"), "quoted" item',
      escrowStatus: 'verified-settled',
    },
    TEST_SIGNING_KEY
  );

  const csv = formatLedgerAsCsv(s1.nextChain);
  assert.ok(csv.includes(`"'=HYPERLINK(""http://evil.example"",""click"")"`));
  assert.ok(csv.includes(`'+SUM(A1:A5)`));
  assert.ok(csv.includes(`"'@CMD(""calc""), ""quoted"" item"`));
});
