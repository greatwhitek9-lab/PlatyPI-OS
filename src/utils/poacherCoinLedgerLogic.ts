// Pure TypeScript Urban Poacher Coin AI Agents, USD <-> Coin Exchange,
// AI-for-Coins / Goods Settlement, and Tamper-Evident 3rd-Party Verifiable Ledger.
// Zero Node-only imports so both Express (server.ts) and React (browser 3rd-party verifier)
// execute identical deterministic SHA-256 / HMAC-SHA256 verification.

export const POACHER_COINS_PER_USD = 100; // 100 Poacher Coins (UPC) = $1.00 USD
export const MIN_USD_EXCHANGE_CENTS = 100; // $1.00 USD minimum
export const MAX_USD_EXCHANGE_CENTS = 50_000; // $500.00 USD per single escrow order
export const MIN_COIN_TRANSFER = 1;
export const MAX_COIN_TRANSFER = 50_000;
export const LEDGER_GENESIS_HASH = 'GENESIS-URBAN-POACHER-LEDGER-V1';

export type PoacherCoinAgentId =
  | 'upc-usd-exchange-agent'
  | 'upc-ai-compute-agent'
  | 'upc-escrow-auditor-agent';

export type PoacherLedgerTxType =
  | 'usd-to-coins'
  | 'coins-to-usd-cashout'
  | 'coins-for-ai'
  | 'big-brain-bill-payment'
  | 'hardware-order'
  | 'coin-transfer-send'
  | 'coin-transfer-receive'
  | 'goods-settlement'
  | 'voucher-mint'
  | 'voucher-redeem'
  | 'escrow-status-update';

export type PoacherGoodsCategory =
  | 'poacher-coins'
  | 'ai-compute'
  | 'hardware-good'
  | 'digital-good'
  | 'escrow-audit';

export type PoacherEscrowStatus =
  | 'pending-settlement'
  | 'verified-settled'
  | 'disputed'
  | 'refunded';

export type PoacherCoinDirection = 'credit' | 'debit' | 'escrow-hold' | 'neutral';

export interface PoacherCoinAgentProfile {
  id: PoacherCoinAgentId;
  name: string;
  codename: string;
  roleTitle: string;
  accent: 'emerald' | 'amber' | 'sky';
  responsibilities: string[];
  handlesTxTypes: PoacherLedgerTxType[];
  guarantees: string;
}

export const POACHER_COIN_AGENTS: PoacherCoinAgentProfile[] = [
  {
    id: 'upc-usd-exchange-agent',
    name: 'MintGate USD Exchange Agent',
    codename: 'MINTGATE-USD',
    roleTitle: 'US Dollars ($ USD) ↔ Poacher Coins Treasury',
    accent: 'emerald',
    responsibilities: [
      'Quotes exact USD-to-Poacher-Coin conversions at 100 UPC per $1.00 USD (plus bundle tiers).',
      'Registers escrow-locked USD orders with verifiable receipts before releasing coins.',
      'Releases Poacher Coins once USD settlement or UPT voucher proof is verified.',
    ],
    handlesTxTypes: ['usd-to-coins', 'coins-to-usd-cashout', 'voucher-mint', 'voucher-redeem'],
    guarantees: 'Never credits unverified USD orders; live 1:1 AI Big Brain Token parity for both buy and holder USD cash-out.',
  },
  {
    id: 'upc-ai-compute-agent',
    name: 'BrainMeter AI-for-Coins Agent',
    codename: 'BRAINMETER-AI',
    roleTitle: 'Send & Receive AI Compute for Poacher Coins',
    accent: 'amber',
    responsibilities: [
      'Meters every Big Brain AI request, Deep Research job, and custom agent dispatch in Poacher Coins.',
      'Settles AI Big Brain token bills seamlessly 1:1 and pauses safely with strict zero-overdraft protection.',
      'Enforces real-time balance protection so no AI call or transfer can ever run negative.',
    ],
    handlesTxTypes: ['coins-for-ai', 'big-brain-bill-payment', 'coin-transfer-send', 'coin-transfer-receive'],
    guarantees: 'Zero overdrafts and zero hidden fees; stock local PlatyPiOS AI stays 0 coins while paid jobs issue itemized receipts.',
  },
  {
    id: 'upc-escrow-auditor-agent',
    name: 'ThirdWatch Escrow & Goods Auditor',
    codename: 'THIRDWATCH-AUDIT',
    roleTitle: '3rd-Party Protection for Money, Coins & Goods',
    accent: 'sky',
    responsibilities: [
      'Seals every USD, Poacher Coin, AI session, and pre-flashed hardware order into an append-only SHA-256 chain.',
      'Signs each receipt with a 3rd-party proof code (HMAC-SHA256) so independent auditors can verify authenticity.',
      'Tracks escrow status transitions (Pending → Settled, Disputed, or Refunded) without altering history.',
    ],
    handlesTxTypes: ['hardware-order', 'goods-settlement', 'escrow-status-update'],
    guarantees: 'Tamper-evident chain: altering a single cent, coin, or goods description breaks verification immediately.',
  },
];

export interface PoacherLedgerEntryInput {
  txType: PoacherLedgerTxType;
  agentId: PoacherCoinAgentId;
  fromParty: string;
  toParty: string;
  usdCents: number;
  poacherCoins: number;
  coinDirection: PoacherCoinDirection;
  goodsCategory: PoacherGoodsCategory;
  goodsDescription: string;
  escrowStatus: PoacherEscrowStatus;
  relatedReceiptId?: string;
  externalPaymentRef?: string;
  timestamp?: string;
  receiptIdOverride?: string;
}

export interface PoacherLedgerEntry {
  seq: number;
  receiptId: string;
  timestamp: string;
  txType: PoacherLedgerTxType;
  agentId: PoacherCoinAgentId;
  agentName: string;
  fromParty: string;
  toParty: string;
  usdCents: number;
  usdFormatted: string;
  poacherCoins: number;
  coinDirection: PoacherCoinDirection;
  goodsCategory: PoacherGoodsCategory;
  goodsDescription: string;
  escrowStatus: PoacherEscrowStatus;
  relatedReceiptId: string;
  externalPaymentRef: string;
  prevHash: string;
  entryHash: string;
  thirdPartyProofCode: string;
}

export interface UsdToCoinsQuote {
  valid: boolean;
  usdCents: number;
  usdFormatted: string;
  poacherCoins: number;
  rateLabel: string;
  error?: string;
}

export interface LedgerChainVerificationResult {
  valid: boolean;
  totalEntries: number;
  checkedSignatures: boolean;
  brokenAtSeq: number | null;
  brokenReceiptId: string | null;
  reason: string;
  tipHash: string;
}

export interface SingleReceiptVerificationResult {
  verified: boolean;
  chainValid: boolean;
  signatureValid: boolean;
  entryFound: boolean;
  effectiveEscrowStatus: PoacherEscrowStatus | null;
  linkedUpdates: PoacherLedgerEntry[];
  entry: PoacherLedgerEntry | null;
  reason: string;
}

export interface LedgerTotalsSummary {
  totalEntries: number;
  usdSettledCents: number;
  usdSettledFormatted: string;
  usdPendingCents: number;
  usdPendingFormatted: string;
  coinsMintedOrCredited: number;
  coinsSpentOnAi: number;
  coinsSentTransfers: number;
  goodsTrackedCount: number;
  pendingEscrowCount: number;
  disputedEscrowCount: number;
  refundedEscrowCount: number;
}

// ---------------------------------------------------------------------------
// Pure TypeScript FIPS 180-4 SHA-256 & RFC 2104 HMAC-SHA256 (Node + Browser)
// ---------------------------------------------------------------------------

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8ToBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function sha256Bytes(message: Uint8Array): Uint8Array {
  const len = message.length;
  const bitLenHi = Math.floor((len * 8) / 0x100000000);
  const bitLenLo = (len * 8) >>> 0;

  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(message, 0);
  padded[len] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, bitLenHi, false);
  view.setUint32(paddedLen - 4, bitLenLo, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const digest = new Uint8Array(32);
  const outView = new DataView(digest.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return digest;
}

export function sha256Hex(input: string): string {
  return bytesToHex(sha256Bytes(utf8ToBytes(input)));
}

export function hmacSha256Hex(key: string, message: string): string {
  const blockSize = 64;
  let keyBytes = utf8ToBytes(key);
  if (keyBytes.length > blockSize) {
    keyBytes = sha256Bytes(keyBytes);
  }
  const paddedKey = new Uint8Array(blockSize);
  paddedKey.set(keyBytes, 0);

  const oKeyPad = new Uint8Array(blockSize);
  const iKeyPad = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i++) {
    oKeyPad[i] = paddedKey[i] ^ 0x5c;
    iKeyPad[i] = paddedKey[i] ^ 0x36;
  }

  const msgBytes = utf8ToBytes(message);
  const innerInput = new Uint8Array(blockSize + msgBytes.length);
  innerInput.set(iKeyPad, 0);
  innerInput.set(msgBytes, blockSize);
  const innerHash = sha256Bytes(innerInput);

  const outerInput = new Uint8Array(blockSize + innerHash.length);
  outerInput.set(oKeyPad, 0);
  outerInput.set(innerHash, blockSize);
  return bytesToHex(sha256Bytes(outerInput));
}

function constantTimeStringEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// ---------------------------------------------------------------------------
// Sanitizers & USD <-> Poacher Coin Quoting
// ---------------------------------------------------------------------------

export function sanitizeLedgerText(raw: unknown, maxLen = 180, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

export function formatUsdCents(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.max(0, Math.round(cents)) : 0;
  return `$${(safe / 100).toFixed(2)} USD`;
}

export function quoteUsdToPoacherCoins(usdAmount: unknown): UsdToCoinsQuote {
  const numeric = typeof usdAmount === 'string' ? Number(usdAmount.trim()) : Number(usdAmount);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return {
      valid: false,
      usdCents: 0,
      usdFormatted: '$0.00 USD',
      poacherCoins: 0,
      rateLabel: `${POACHER_COINS_PER_USD} UPC = $1.00 USD`,
      error: 'Enter a valid US Dollar amount between $1.00 and $500.00 USD.',
    };
  }
  const usdCents = Math.round(numeric * 100);
  if (usdCents < MIN_USD_EXCHANGE_CENTS || usdCents > MAX_USD_EXCHANGE_CENTS) {
    return {
      valid: false,
      usdCents,
      usdFormatted: formatUsdCents(usdCents),
      poacherCoins: 0,
      rateLabel: `${POACHER_COINS_PER_USD} UPC = $1.00 USD`,
      error: 'Single USD-for-Poacher-Coin orders must be between $1.00 and $500.00 USD.',
    };
  }
  // 100 UPC per $1.00 USD -> exactly 1 UPC per 1 cent USD
  const poacherCoins = Math.floor((usdCents * POACHER_COINS_PER_USD) / 100);
  return {
    valid: true,
    usdCents,
    usdFormatted: formatUsdCents(usdCents),
    poacherCoins,
    rateLabel: `${POACHER_COINS_PER_USD} UPC = $1.00 USD`,
  };
}

export function quotePoacherCoinsToUsd(coins: unknown): {
  coins: number;
  usdCents: number;
  usdFormatted: string;
} {
  const safeCoins = Number.isFinite(Number(coins)) ? Math.max(0, Math.floor(Number(coins))) : 0;
  const usdCents = Math.round((safeCoins * 100) / POACHER_COINS_PER_USD);
  return {
    coins: safeCoins,
    usdCents,
    usdFormatted: formatUsdCents(usdCents),
  };
}

export function getPoacherAgentById(id: PoacherCoinAgentId): PoacherCoinAgentProfile {
  return POACHER_COIN_AGENTS.find((a) => a.id === id) ?? POACHER_COIN_AGENTS[2];
}

// ---------------------------------------------------------------------------
// Tamper-Evident Hash-Chained Ledger & 3rd-Party Receipt Verification
// ---------------------------------------------------------------------------

export function canonicalLedgerPayload(
  entry: Omit<PoacherLedgerEntry, 'entryHash' | 'thirdPartyProofCode'>
): string {
  return JSON.stringify([
    'UPC-LEDGER-V1',
    entry.seq,
    entry.receiptId,
    entry.timestamp,
    entry.txType,
    entry.agentId,
    entry.agentName,
    entry.fromParty,
    entry.toParty,
    entry.usdCents,
    entry.poacherCoins,
    entry.coinDirection,
    entry.goodsCategory,
    entry.goodsDescription,
    entry.escrowStatus,
    entry.relatedReceiptId,
    entry.externalPaymentRef,
    entry.prevHash,
  ]);
}

export function computeLedgerEntryHash(
  entry: Omit<PoacherLedgerEntry, 'entryHash' | 'thirdPartyProofCode'>
): string {
  return sha256Hex(canonicalLedgerPayload(entry));
}

export function computeThirdPartyReceiptProof(
  entryHash: string,
  receiptId: string,
  prevHash: string,
  signingKey: string
): string {
  const digest = hmacSha256Hex(signingKey, `UPC-3P-RECEIPT|${receiptId}|${entryHash}|${prevHash}`);
  return `UPC-PROOF-${digest.slice(0, 16).toUpperCase()}`;
}

export function appendLedgerEntry(
  chain: PoacherLedgerEntry[],
  input: PoacherLedgerEntryInput,
  signingKey: string
): { nextChain: PoacherLedgerEntry[]; entry: PoacherLedgerEntry } {
  const seq = chain.length + 1;
  const prevHash = chain.length > 0 ? chain[chain.length - 1].entryHash : LEDGER_GENESIS_HASH;
  const timestamp = input.timestamp || new Date().toISOString();
  const agent = getPoacherAgentById(input.agentId);

  const safeUsdCents = Number.isFinite(input.usdCents) ? Math.max(0, Math.round(input.usdCents)) : 0;
  const safeCoins = Number.isFinite(input.poacherCoins)
    ? Math.max(0, Math.floor(input.poacherCoins))
    : 0;

  const fromParty = sanitizeLedgerText(input.fromParty, 80, 'Operator Wallet');
  const toParty = sanitizeLedgerText(input.toParty, 80, 'Urban Poacher Treasury');
  const goodsDescription = sanitizeLedgerText(
    input.goodsDescription,
    180,
    'Urban Poacher Coin Settlement'
  );
  const relatedReceiptId = sanitizeLedgerText(input.relatedReceiptId ?? '', 48, '');
  const externalPaymentRef = sanitizeLedgerText(input.externalPaymentRef ?? '', 80, '');

  const deterministicTag = sha256Hex(
    `${seq}|${timestamp}|${input.txType}|${safeUsdCents}|${safeCoins}|${prevHash}`
  )
    .slice(0, 6)
    .toUpperCase();
  const receiptId =
    sanitizeLedgerText(input.receiptIdOverride ?? '', 48, '') ||
    `UPC-REC-${String(seq).padStart(4, '0')}-${deterministicTag}`;

  const unsignedEntry: Omit<PoacherLedgerEntry, 'entryHash' | 'thirdPartyProofCode'> = {
    seq,
    receiptId,
    timestamp,
    txType: input.txType,
    agentId: agent.id,
    agentName: agent.name,
    fromParty,
    toParty,
    usdCents: safeUsdCents,
    usdFormatted: formatUsdCents(safeUsdCents),
    poacherCoins: safeCoins,
    coinDirection: input.coinDirection,
    goodsCategory: input.goodsCategory,
    goodsDescription,
    escrowStatus: input.escrowStatus,
    relatedReceiptId,
    externalPaymentRef,
    prevHash,
  };

  const entryHash = computeLedgerEntryHash(unsignedEntry);
  const thirdPartyProofCode = computeThirdPartyReceiptProof(
    entryHash,
    receiptId,
    prevHash,
    signingKey
  );

  const entry: PoacherLedgerEntry = {
    ...unsignedEntry,
    entryHash,
    thirdPartyProofCode,
  };

  return {
    nextChain: [...chain, entry],
    entry,
  };
}

export function verifyLedgerChain(
  chain: PoacherLedgerEntry[],
  signingKey?: string
): LedgerChainVerificationResult {
  if (!Array.isArray(chain) || chain.length === 0) {
    return {
      valid: true,
      totalEntries: 0,
      checkedSignatures: Boolean(signingKey),
      brokenAtSeq: null,
      brokenReceiptId: null,
      reason: 'Ledger initialized at genesis with 0 entries.',
      tipHash: LEDGER_GENESIS_HASH,
    };
  }

  let expectedPrevHash = LEDGER_GENESIS_HASH;
  for (let i = 0; i < chain.length; i++) {
    const entry = chain[i];
    const expectedSeq = i + 1;
    if (entry.seq !== expectedSeq) {
      return {
        valid: false,
        totalEntries: chain.length,
        checkedSignatures: Boolean(signingKey),
        brokenAtSeq: expectedSeq,
        brokenReceiptId: entry.receiptId,
        reason: `Sequence mismatch at entry #${expectedSeq} (found seq ${entry.seq}).`,
        tipHash: chain[chain.length - 1]?.entryHash ?? LEDGER_GENESIS_HASH,
      };
    }

    if (entry.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        totalEntries: chain.length,
        checkedSignatures: Boolean(signingKey),
        brokenAtSeq: entry.seq,
        brokenReceiptId: entry.receiptId,
        reason: `Broken hash link at receipt ${entry.receiptId}: prevHash does not match prior entry.`,
        tipHash: chain[chain.length - 1]?.entryHash ?? LEDGER_GENESIS_HASH,
      };
    }

    const recomputedHash = computeLedgerEntryHash({
      seq: entry.seq,
      receiptId: entry.receiptId,
      timestamp: entry.timestamp,
      txType: entry.txType,
      agentId: entry.agentId,
      agentName: entry.agentName,
      fromParty: entry.fromParty,
      toParty: entry.toParty,
      usdCents: entry.usdCents,
      usdFormatted: entry.usdFormatted,
      poacherCoins: entry.poacherCoins,
      coinDirection: entry.coinDirection,
      goodsCategory: entry.goodsCategory,
      goodsDescription: entry.goodsDescription,
      escrowStatus: entry.escrowStatus,
      relatedReceiptId: entry.relatedReceiptId,
      externalPaymentRef: entry.externalPaymentRef,
      prevHash: entry.prevHash,
    });

    if (!constantTimeStringEqual(recomputedHash, entry.entryHash)) {
      return {
        valid: false,
        totalEntries: chain.length,
        checkedSignatures: Boolean(signingKey),
        brokenAtSeq: entry.seq,
        brokenReceiptId: entry.receiptId,
        reason: `Tampering detected on receipt ${entry.receiptId}: payload digest does not match sealed entryHash.`,
        tipHash: chain[chain.length - 1]?.entryHash ?? LEDGER_GENESIS_HASH,
      };
    }

    if (signingKey) {
      const expectedProof = computeThirdPartyReceiptProof(
        entry.entryHash,
        entry.receiptId,
        entry.prevHash,
        signingKey
      );
      if (!constantTimeStringEqual(expectedProof, entry.thirdPartyProofCode)) {
        return {
          valid: false,
          totalEntries: chain.length,
          checkedSignatures: true,
          brokenAtSeq: entry.seq,
          brokenReceiptId: entry.receiptId,
          reason: `3rd-party proof signature failed on receipt ${entry.receiptId}.`,
          tipHash: chain[chain.length - 1]?.entryHash ?? LEDGER_GENESIS_HASH,
        };
      }
    }

    expectedPrevHash = entry.entryHash;
  }

  return {
    valid: true,
    totalEntries: chain.length,
    checkedSignatures: Boolean(signingKey),
    brokenAtSeq: null,
    brokenReceiptId: null,
    reason: signingKey
      ? `All ${chain.length} receipts passed SHA-256 chain linkage and HMAC-SHA256 3rd-party proof verification.`
      : `All ${chain.length} receipts passed independent SHA-256 hash-chain verification.`,
    tipHash: chain[chain.length - 1].entryHash,
  };
}

export function resolveEffectiveEscrowStatus(
  chain: PoacherLedgerEntry[],
  receiptId: string
): { status: PoacherEscrowStatus | null; linkedUpdates: PoacherLedgerEntry[] } {
  const normalizedId = receiptId.trim().toUpperCase();
  const base = chain.find((e) => e.receiptId.toUpperCase() === normalizedId);
  if (!base) {
    return { status: null, linkedUpdates: [] };
  }
  const linkedUpdates = chain.filter(
    (e) => e.relatedReceiptId.toUpperCase() === normalizedId && e.seq > base.seq
  );
  const latest = linkedUpdates.length > 0 ? linkedUpdates[linkedUpdates.length - 1] : base;
  return { status: latest.escrowStatus, linkedUpdates };
}

export function verifySingleReceipt(
  chain: PoacherLedgerEntry[],
  receiptIdInput: string,
  proofOrHashInput: string,
  signingKey?: string
): SingleReceiptVerificationResult {
  const receiptId = sanitizeLedgerText(receiptIdInput, 48, '').toUpperCase();
  const proofOrHash = sanitizeLedgerText(proofOrHashInput, 128, '');
  const chainCheck = verifyLedgerChain(chain, signingKey);

  if (!receiptId) {
    return {
      verified: false,
      chainValid: chainCheck.valid,
      signatureValid: false,
      entryFound: false,
      effectiveEscrowStatus: null,
      linkedUpdates: [],
      entry: null,
      reason: 'Enter a Receipt ID (e.g. UPC-REC-0001-XXXXXX) to verify.',
    };
  }

  const entry = chain.find((e) => e.receiptId.toUpperCase() === receiptId) ?? null;
  if (!entry) {
    return {
      verified: false,
      chainValid: chainCheck.valid,
      signatureValid: false,
      entryFound: false,
      effectiveEscrowStatus: null,
      linkedUpdates: [],
      entry: null,
      reason: `Receipt ${receiptId} was not found in the Urban Poacher 3rd-party ledger.`,
    };
  }

  const { status: effectiveEscrowStatus, linkedUpdates } = resolveEffectiveEscrowStatus(
    chain,
    entry.receiptId
  );

  let proofMatches = true;
  if (proofOrHash) {
    const normalizedProof = proofOrHash.toUpperCase();
    const normalizedHash = proofOrHash.toLowerCase();
    proofMatches =
      constantTimeStringEqual(normalizedProof, entry.thirdPartyProofCode.toUpperCase()) ||
      constantTimeStringEqual(normalizedHash, entry.entryHash.toLowerCase());
  }

  let signatureValid = proofMatches;
  if (signingKey) {
    const expectedProof = computeThirdPartyReceiptProof(
      entry.entryHash,
      entry.receiptId,
      entry.prevHash,
      signingKey
    );
    signatureValid =
      proofMatches && constantTimeStringEqual(expectedProof, entry.thirdPartyProofCode);
  }

  const verified = chainCheck.valid && signatureValid;
  let reason = 'Receipt verified against the tamper-evident Urban Poacher 3rd-party ledger.';
  if (!chainCheck.valid) {
    reason = `Ledger integrity alert: ${chainCheck.reason}`;
  } else if (!proofMatches) {
    reason = 'Proof code or entry hash does not match the sealed receipt record.';
  } else if (!signatureValid) {
    reason = 'Cryptographic 3rd-party receipt signature mismatch.';
  }

  return {
    verified,
    chainValid: chainCheck.valid,
    signatureValid,
    entryFound: true,
    effectiveEscrowStatus,
    linkedUpdates,
    entry,
    reason,
  };
}

export function summarizeLedgerTotals(chain: PoacherLedgerEntry[]): LedgerTotalsSummary {
  let usdSettledCents = 0;
  let usdPendingCents = 0;
  let coinsMintedOrCredited = 0;
  let coinsSpentOnAi = 0;
  let coinsSentTransfers = 0;
  let goodsTrackedCount = 0;
  let pendingEscrowCount = 0;
  let disputedEscrowCount = 0;
  let refundedEscrowCount = 0;

  // Resolve effective status on original (non-status-update) records to avoid double-counting USD
  for (const entry of chain) {
    if (entry.txType === 'escrow-status-update') {
      continue;
    }

    const { status: effective } = resolveEffectiveEscrowStatus(chain, entry.receiptId);
    const activeStatus = effective ?? entry.escrowStatus;

    if (entry.usdCents > 0) {
      if (activeStatus === 'verified-settled') {
        usdSettledCents += entry.usdCents;
      } else if (activeStatus === 'pending-settlement') {
        usdPendingCents += entry.usdCents;
      }
    }

    if (entry.txType === 'coins-for-ai') {
      coinsSpentOnAi += entry.poacherCoins;
    } else if (entry.txType === 'coin-transfer-send' || entry.txType === 'goods-settlement') {
      if (entry.coinDirection === 'debit' || entry.coinDirection === 'escrow-hold') {
        coinsSentTransfers += entry.poacherCoins;
      }
    } else if (
      entry.txType === 'voucher-redeem' ||
      entry.txType === 'coin-transfer-receive' ||
      (entry.txType === 'usd-to-coins' && activeStatus === 'verified-settled')
    ) {
      coinsMintedOrCredited += entry.poacherCoins;
    }

    if (entry.goodsCategory === 'hardware-good' || entry.goodsCategory === 'digital-good') {
      goodsTrackedCount += 1;
    }

    if (activeStatus === 'pending-settlement') pendingEscrowCount += 1;
    if (activeStatus === 'disputed') disputedEscrowCount += 1;
    if (activeStatus === 'refunded') refundedEscrowCount += 1;
  }

  return {
    totalEntries: chain.length,
    usdSettledCents,
    usdSettledFormatted: formatUsdCents(usdSettledCents),
    usdPendingCents,
    usdPendingFormatted: formatUsdCents(usdPendingCents),
    coinsMintedOrCredited,
    coinsSpentOnAi,
    coinsSentTransfers,
    goodsTrackedCount,
    pendingEscrowCount,
    disputedEscrowCount,
    refundedEscrowCount,
  };
}

// ---------------------------------------------------------------------------
// Formula-Injection-Safe CSV Audit Export
// ---------------------------------------------------------------------------

function escapeCsvCell(value: string | number): string {
  let str = String(value ?? '');
  // Neutralize spreadsheet formula prefixes (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatLedgerAsCsv(chain: PoacherLedgerEntry[]): string {
  const headers = [
    'Seq',
    'ReceiptId',
    'TimestampUTC',
    'TxType',
    'AgentId',
    'AgentName',
    'FromParty',
    'ToParty',
    'UsdAmount',
    'UsdCents',
    'PoacherCoins',
    'CoinDirection',
    'GoodsCategory',
    'GoodsDescription',
    'EscrowStatus',
    'RelatedReceiptId',
    'ExternalPaymentRef',
    'PrevHash',
    'EntryHash',
    'ThirdPartyProofCode',
  ];

  const rows = chain.map((e) =>
    [
      e.seq,
      e.receiptId,
      e.timestamp,
      e.txType,
      e.agentId,
      e.agentName,
      e.fromParty,
      e.toParty,
      e.usdFormatted,
      e.usdCents,
      e.poacherCoins,
      e.coinDirection,
      e.goodsCategory,
      e.goodsDescription,
      e.escrowStatus,
      e.relatedReceiptId,
      e.externalPaymentRef,
      e.prevHash,
      e.entryHash,
      e.thirdPartyProofCode,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}
