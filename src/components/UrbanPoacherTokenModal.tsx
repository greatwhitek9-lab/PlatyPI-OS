import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Banknote,
  Bot,
  Brain,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  DollarSign,
  Download,
  ExternalLink,
  FileCheck2,
  HardDrive,
  KeyRound,
  Lock,
  Package,
  PauseCircle,
  RefreshCw,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  Ticket,
  X,
} from 'lucide-react';
import {
  HEAVY_CLOUD_AI_COIN_COST,
  STANDARD_CLOUD_AI_COIN_COST,
  type PublicAiWalletSnapshot,
  type TokenOrderRequest,
  type UrbanPoacherTokenPack,
  type VoucherRecord,
} from '../utils/aiCoinWalletLogic';
import {
  POACHER_COIN_AGENTS,
  type LedgerChainVerificationResult,
  type LedgerTotalsSummary,
  type PoacherCoinAgentProfile,
  type PoacherEscrowStatus,
  type PoacherGoodsCategory,
  type PoacherLedgerEntry,
  type SingleReceiptVerificationResult,
  quotePoacherCoinsToUsd,
  quoteUsdToPoacherCoins,
  verifyLedgerChain,
} from '../utils/poacherCoinLedgerLogic';
import {
  EASY_PURCHASE_METHODS,
  buildLiveAiBigBrainRate,
  formatUsdFromCents,
  upcToUsdCentsAtRate,
  usdCentsToUpcAtRate,
  type BigBrainBillRecord,
  type BigBrainPauseEstimate,
  type EasyPurchaseMethodId,
  type LiveAiBigBrainRate,
} from '../utils/urbanPoacherStoreLogic';
import { downloadFromEndpoint } from '../utils/browserDownload';
import {
  UrbanPoacherHardwareStoreTab,
  type StoredHardwareOrderSummary,
} from './UrbanPoacherHardwareStoreTab';
import { UrbanPoacherCashOutTab } from './UrbanPoacherCashOutTab';
import { UrbanPoacherBigBrainBillsDesk } from './UrbanPoacherBigBrainBillsDesk';

export type UrbanPoacherModalTab =
  | 'store'
  | 'hardware'
  | 'bills'
  | 'cashout'
  | 'ledger'
  | 'owner';

interface PublicLedgerEntryView extends PoacherLedgerEntry {
  effectiveEscrowStatus: PoacherEscrowStatus;
  linkedUpdateCount: number;
}

interface PublicLedgerSnapshot {
  exchangeRate: {
    coinsPerUsd: number;
    label: string;
  };
  agents: PoacherCoinAgentProfile[];
  chainIntegrity: LedgerChainVerificationResult;
  summary: LedgerTotalsSummary;
  entries: PublicLedgerEntryView[];
}

interface UrbanPoacherTokenModalProps {
  open: boolean;
  initialTab?: UrbanPoacherModalTab;
  wallet: PublicAiWalletSnapshot | null;
  pauseNotice?: BigBrainPauseEstimate | null;
  onClearPauseNotice?: () => void;
  onClose: () => void;
  onWalletUpdated: (next: PublicAiWalletSnapshot) => void;
}

function statusPillClasses(status: PoacherEscrowStatus): string {
  switch (status) {
    case 'verified-settled':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    case 'pending-settlement':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    case 'disputed':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
    case 'refunded':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/35';
  }
}

function statusLabel(status: PoacherEscrowStatus): string {
  switch (status) {
    case 'verified-settled':
      return 'Verified & Settled';
    case 'pending-settlement':
      return 'Pending Escrow';
    case 'disputed':
      return 'Disputed';
    case 'refunded':
      return 'Refunded';
  }
}

function txTypeLabel(txType: PoacherLedgerEntry['txType']): string {
  switch (txType) {
    case 'usd-to-coins':
      return 'USD → UPC';
    case 'coins-to-usd-cashout':
      return 'UPC → USD Cash-Out';
    case 'big-brain-bill-payment':
      return 'Big Brain Bill';
    case 'hardware-order':
      return 'Hardware Order';
    case 'coins-for-ai':
      return 'Coins → AI';
    case 'coin-transfer-send':
      return 'Send Coins';
    case 'coin-transfer-receive':
      return 'Receive Coins';
    case 'goods-settlement':
      return 'Goods Escrow';
    case 'voucher-mint':
      return 'Voucher Mint';
    case 'voucher-redeem':
      return 'Voucher Redeem';
    case 'escrow-status-update':
      return 'Escrow Audit';
  }
}

export const UrbanPoacherTokenModal: React.FC<UrbanPoacherTokenModalProps> = ({
  open,
  initialTab = 'store',
  wallet,
  pauseNotice = null,
  onClearPauseNotice,
  onClose,
  onWalletUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<UrbanPoacherModalTab>(initialTab);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  // Ledger & 3rd-party receipt state
  const [ledgerData, setLedgerData] = useState<PublicLedgerSnapshot | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [latestReceipt, setLatestReceipt] = useState<PoacherLedgerEntry | null>(null);
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'usd' | 'ai' | 'goods' | 'pending'>('all');

  // Live AI Big Brain Token Parity, Big Brain Bills, Hardware Orders & Cash-Out Tracker
  const [liveRate, setLiveRate] = useState<LiveAiBigBrainRate>(() => buildLiveAiBigBrainRate());
  const [rateSyncBusy, setRateSyncBusy] = useState(false);
  const [bigBrainAutoPayEnabled, setBigBrainAutoPayEnabled] = useState(true);
  const [bigBrainBills, setBigBrainBills] = useState<BigBrainBillRecord[]>([]);
  const [hardwareOrders, setHardwareOrders] = useState<StoredHardwareOrderSummary[]>([]);
  const [ytdCashOutUsdCents, setYtdCashOutUsdCents] = useState(0);
  const [activePauseNotice, setActivePauseNotice] = useState<BigBrainPauseEstimate | null>(
    pauseNotice
  );

  // USD -> Poacher Coins Exchange state
  const [usdAmountInput, setUsdAmountInput] = useState('10');
  const [usdPaymentMethod, setUsdPaymentMethod] = useState<EasyPurchaseMethodId>('card-checkout');
  const [usdBuyerName, setUsdBuyerName] = useState('');
  const [usdGoodsCategory, setUsdGoodsCategory] = useState<PoacherGoodsCategory>('poacher-coins');
  const [usdGoodsMemo, setUsdGoodsMemo] = useState('');
  const [usdPaymentRef, setUsdPaymentRef] = useState('');
  const [usdExchangeBusy, setUsdExchangeBusy] = useState(false);

  // Store pack & voucher state
  const [voucherCode, setVoucherCode] = useState('');
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [orderBusyPackId, setOrderBusyPackId] = useState<string | null>(null);
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [latestOrder, setLatestOrder] = useState<TokenOrderRequest | null>(null);

  // AI-for-Coins & Goods Transfer Desk state
  const [transferAction, setTransferAction] = useState<
    'coins-for-ai' | 'goods-settlement' | 'coin-transfer-send'
  >('coins-for-ai');
  const [transferCoinsInput, setTransferCoinsInput] = useState('35');
  const [transferToParty, setTransferToParty] = useState('Big Brain Cloud Agent (Gemini 4)');
  const [transferCategory, setTransferCategory] = useState<PoacherGoodsCategory>('ai-compute');
  const [transferGoodsDesc, setTransferGoodsDesc] = useState(
    'Upgraded Big Brain OSINT & Script Synthesis Dispatch'
  );
  const [transferRef, setTransferRef] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);

  // 3rd-Party Receipt Verifier state
  const [verifyReceiptId, setVerifyReceiptId] = useState('');
  const [verifyProofCode, setVerifyProofCode] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyResult, setVerifyResult] = useState<SingleReceiptVerificationResult | null>(null);

  // In-memory only owner Bearer session (never stored in localStorage)
  const [adminToken, setAdminToken] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminAuthBusy, setAdminAuthBusy] = useState(false);
  const [adminOrders, setAdminOrders] = useState<TokenOrderRequest[]>([]);
  const [adminVouchers, setAdminVouchers] = useState<VoucherRecord[]>([]);
  const [mintTokensInput, setMintTokensInput] = useState('500');
  const [mintNoteInput, setMintNoteInput] = useState('');
  const [mintBusy, setMintBusy] = useState(false);
  const [settleBusyId, setSettleBusyId] = useState<string | null>(null);
  const [settleNote, setSettleNote] = useState('');

  const [cfgFreeLimit, setCfgFreeLimit] = useState('500');
  const [cfgUsdPerToken, setCfgUsdPerToken] = useState('0.01');
  const [cfgCheckoutUrl, setCfgCheckoutUrl] = useState('');
  const [cfgContactEmail, setCfgContactEmail] = useState('');
  const [cfgBusy, setCfgBusy] = useState(false);

  const fetchWalletExtended = useCallback(async () => {
    try {
      const resp = await fetch('/api/ai-wallet', { cache: 'no-store' });
      const data = await resp.json();
      if (resp.ok && data.ok) {
        if (data.wallet) onWalletUpdated(data.wallet);
        if (data.liveRate) {
          setLiveRate(data.liveRate);
          setCfgUsdPerToken(String(data.liveRate.usdPerToken));
        }
        if (typeof data.bigBrainAutoPayEnabled === 'boolean') {
          setBigBrainAutoPayEnabled(data.bigBrainAutoPayEnabled);
        }
        if (Array.isArray(data.bigBrainBills)) setBigBrainBills(data.bigBrainBills);
        if (Array.isArray(data.hardwareOrders)) setHardwareOrders(data.hardwareOrders);
        if (typeof data.ytdCashOutUsdCents === 'number') {
          setYtdCashOutUsdCents(data.ytdCashOutUsdCents);
        }
      }
    } catch {
      // Keep UI responsive
    }
  }, [onWalletUpdated]);

  const handleSyncLiveRate = useCallback(async () => {
    setRateSyncBusy(true);
    try {
      const resp = await fetch('/api/ai-wallet/rate', { cache: 'no-store' });
      const data = await resp.json();
      if (resp.ok && data.ok && data.liveRate) {
        setLiveRate(data.liveRate);
        setCfgUsdPerToken(String(data.liveRate.usdPerToken));
        setFeedback({
          kind: 'ok',
          text: `Live parity synced: ${data.liveRate.parityLabel}.`,
        });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Could not reach live AI Big Brain rate oracle.' });
    } finally {
      setRateSyncBusy(false);
    }
  }, []);

  const fetchLedger = useCallback(async () => {
    setLedgerLoading(true);
    try {
      const resp = await fetch('/api/ai-wallet/ledger', { cache: 'no-store' });
      const data = await resp.json();
      if (resp.ok && data.ok) {
        setLedgerData({
          exchangeRate: data.exchangeRate,
          agents: data.agents ?? POACHER_COIN_AGENTS,
          chainIntegrity: data.chainIntegrity,
          summary: data.summary,
          entries: Array.isArray(data.entries) ? data.entries : [],
        });
        if (data.wallet) onWalletUpdated(data.wallet);
      }
    } catch {
      // Keep UI functional even if temporary network glitch
    } finally {
      setLedgerLoading(false);
    }
  }, [onWalletUpdated]);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setFeedback(null);
      void fetchLedger();
      void fetchWalletExtended();
    }
  }, [open, initialTab, fetchLedger, fetchWalletExtended]);

  useEffect(() => {
    if (pauseNotice) {
      setActivePauseNotice(pauseNotice);
      const recommendedDollars = (Math.max(100, pauseNotice.recommendedTopUpUsdCents) / 100).toFixed(2);
      setUsdAmountInput(recommendedDollars);
    }
  }, [pauseNotice]);

  useEffect(() => {
    if (open && wallet) {
      setCfgFreeLimit(String(wallet.monthlyFreeLimit));
      setCfgCheckoutUrl(wallet.checkoutUrl || '');
      setCfgContactEmail(wallet.contactEmail || '');
    }
  }, [open, wallet?.monthlyFreeLimit, wallet?.checkoutUrl, wallet?.contactEmail]);

  // Independent client-side SHA-256 chain check (true 3rd-party browser verification!)
  const clientChainCheck = useMemo(() => {
    if (!ledgerData) return null;
    const ascending = [...ledgerData.entries].reverse();
    // Only run full client chain verify if we have the entire chain from seq 1
    if (ascending.length > 0 && ascending[0].seq !== 1) return null;
    return verifyLedgerChain(ascending);
  }, [ledgerData]);

  const usdQuote = useMemo(() => {
    const base = quoteUsdToPoacherCoins(usdAmountInput);
    if (!base.valid) return base;
    return {
      ...base,
      poacherCoins: usdCentsToUpcAtRate(base.usdCents, liveRate),
    };
  }, [usdAmountInput, liveRate]);
  const transferUsdQuote = useMemo(
    () => quotePoacherCoinsToUsd(Number(transferCoinsInput) || 0),
    [transferCoinsInput]
  );

  const filteredEntries = useMemo(() => {
    const list = ledgerData?.entries ?? [];
    if (ledgerFilter === 'all') return list;
    if (ledgerFilter === 'usd') {
      return list.filter(
        (e) =>
          e.txType === 'usd-to-coins' ||
          e.txType === 'voucher-mint' ||
          e.txType === 'voucher-redeem'
      );
    }
    if (ledgerFilter === 'ai') {
      return list.filter((e) => e.txType === 'coins-for-ai');
    }
    if (ledgerFilter === 'goods') {
      return list.filter(
        (e) =>
          e.txType === 'goods-settlement' ||
          e.txType === 'coin-transfer-send' ||
          e.txType === 'coin-transfer-receive'
      );
    }
    return list.filter(
      (e) =>
        e.txType !== 'escrow-status-update' &&
        (e.effectiveEscrowStatus === 'pending-settlement' ||
          e.effectiveEscrowStatus === 'disputed')
    );
  }, [ledgerData, ledgerFilter]);

  const openEscrowEntries = useMemo(() => {
    return (ledgerData?.entries ?? []).filter(
      (e) =>
        e.txType !== 'escrow-status-update' &&
        (e.effectiveEscrowStatus === 'pending-settlement' ||
          e.effectiveEscrowStatus === 'disputed')
    );
  }, [ledgerData]);

  if (!open) return null;

  const freeUsed = wallet?.freeCoinsUsedThisMonth ?? 0;
  const freeLimit = wallet?.monthlyFreeLimit ?? 500;
  const freeRemaining = wallet?.freeCoinsRemaining ?? Math.max(0, freeLimit - freeUsed);
  const purchasedTokens = wallet?.purchasedTokens ?? 0;
  const freePercent = Math.min(100, Math.round((freeRemaining / Math.max(1, freeLimit)) * 100));

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      setFeedback({ kind: 'err', text: `Copy manually: ${text}` });
    }
  };

  const handleDownloadReceiptJson = (receipt: PoacherLedgerEntry) => {
    const payload = JSON.stringify(
      {
        schema: 'urban-poacher-3rd-party-receipt-v1',
        exportedAt: new Date().toISOString(),
        verificationHint:
          'Verify this receipt in PlatyPi -> Poacher Coin Wallet -> 3rd-Party Ledger & Receipts using receiptId + thirdPartyProofCode.',
        receipt,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${receipt.receiptId}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleUsdExchange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usdQuote.valid) {
      setFeedback({ kind: 'err', text: usdQuote.error || 'Enter a valid USD amount.' });
      return;
    }
    setUsdExchangeBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/ai-wallet/usd-exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usdAmount: Number(usdAmountInput),
          paymentMethod: usdPaymentMethod,
          instantSettle: true,
          buyerName: usdBuyerName,
          goodsCategory: usdGoodsCategory,
          goodsDescription: usdGoodsMemo,
          externalPaymentRef: usdPaymentRef,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: data.error || 'USD token purchase failed.' });
      } else {
        if (data.wallet) onWalletUpdated(data.wallet);
        if (data.ledger) setLedgerData(data.ledger);
        if (data.receipt) setLatestReceipt(data.receipt);
        if (data.liveRate) setLiveRate(data.liveRate);
        setUsdGoodsMemo('');
        setUsdPaymentRef('');
        setActivePauseNotice(null);
        onClearPauseNotice?.();
        setFeedback({ kind: 'ok', text: data.message });
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error registering USD purchase.',
      });
    } finally {
      setUsdExchangeBusy(false);
    }
  };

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
        setFeedback({ kind: 'err', text: data.error || 'Could not register pack order.' });
      } else {
        setLatestOrder(data.order ?? null);
        if (data.receipt) setLatestReceipt(data.receipt);
        if (data.ledger) setLedgerData(data.ledger);
        if (data.wallet) onWalletUpdated(data.wallet);
        setFeedback({ kind: 'ok', text: data.message });
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error submitting order.',
      });
    } finally {
      setOrderBusyPackId(null);
    }
  };

  const handleRedeemVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voucherCode.trim()) return;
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
        setFeedback({ kind: 'err', text: data.error || 'Voucher redemption failed.' });
      } else {
        setVoucherCode('');
        if (data.wallet) onWalletUpdated(data.wallet);
        if (data.ledger) setLedgerData(data.ledger);
        if (data.receipt) setLatestReceipt(data.receipt);
        setFeedback({ kind: 'ok', text: data.message });
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error redeeming voucher.',
      });
    } finally {
      setRedeemBusy(false);
    }
  };

  const handleTransferPreset = (mode: 'coins-for-ai' | 'goods-settlement' | 'coin-transfer-send') => {
    setTransferAction(mode);
    if (mode === 'coins-for-ai') {
      setTransferCoinsInput('35');
      setTransferToParty('Big Brain Cloud Agent (Gemini 4)');
      setTransferCategory('ai-compute');
      setTransferGoodsDesc('Upgraded Big Brain OSINT & Script Synthesis Dispatch');
    } else if (mode === 'goods-settlement') {
      setTransferCoinsInput('1500');
      setTransferToParty('Urban Poacher Hardware Fulfillment Desk');
      setTransferCategory('hardware-good');
      setTransferGoodsDesc('PlatyPi Beast 128GB Pre-Flashed Offline USB Kit');
    } else {
      setTransferCoinsInput('250');
      setTransferToParty('Field Operator Peer Wallet');
      setTransferCategory('poacher-coins');
      setTransferGoodsDesc('Peer Poacher Coin transfer for shared lab compute');
    }
  };

  const handleCoinTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/ai-wallet/coin-transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: transferAction,
          coins: Number(transferCoinsInput),
          toParty: transferToParty,
          goodsCategory: transferCategory,
          goodsDescription: transferGoodsDesc,
          externalPaymentRef: transferRef,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: data.error || 'Poacher Coin settlement failed.' });
      } else {
        if (data.wallet) onWalletUpdated(data.wallet);
        if (data.ledger) setLedgerData(data.ledger);
        if (data.receipt) setLatestReceipt(data.receipt);
        setTransferRef('');
        setFeedback({ kind: 'ok', text: data.message });
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error settling Poacher Coins.',
      });
    } finally {
      setTransferBusy(false);
    }
  };

  const handleVerifyReceipt = async (
    e?: React.FormEvent,
    overrideId?: string,
    overrideProof?: string
  ) => {
    if (e) e.preventDefault();
    const idToCheck = (overrideId ?? verifyReceiptId).trim();
    const proofToCheck = (overrideProof ?? verifyProofCode).trim();
    if (!idToCheck) return;
    if (overrideId !== undefined) setVerifyReceiptId(overrideId);
    if (overrideProof !== undefined) setVerifyProofCode(overrideProof);
    setVerifyBusy(true);
    try {
      const resp = await fetch('/api/ai-wallet/ledger/verify-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receiptId: idToCheck, proofCode: proofToCheck }),
      });
      const data = await resp.json();
      if (resp.ok && data.verification) {
        setVerifyResult(data.verification);
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Could not reach 3rd-party receipt verifier.' });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleAdminAuth = async (e: React.FormEvent, mode: 'claim' | 'login') => {
    e.preventDefault();
    if (!adminPasscode.trim()) return;
    setAdminAuthBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch(`/api/ai-wallet/admin/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: adminPasscode.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: data.error || 'Owner authentication failed.' });
      } else {
        setAdminToken(data.token || '');
        setAdminPasscode('');
        setAdminOrders(data.orders || []);
        setAdminVouchers(data.vouchers || []);
        if (data.wallet) onWalletUpdated(data.wallet);
        await fetchLedger();
        setFeedback({
          kind: 'ok',
          text: data.message || 'Urban Poacher Owner & Escrow Console unlocked.',
        });
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error unlocking owner console.',
      });
    } finally {
      setAdminAuthBusy(false);
    }
  };

  const handleSettleEscrowEntry = async (
    receiptId: string,
    resolution: 'verified-settled' | 'disputed' | 'refunded'
  ) => {
    if (!adminToken) return;
    setSettleBusyId(`${receiptId}:${resolution}`);
    setFeedback(null);
    try {
      const resp = await fetch('/api/ai-wallet/admin/settle-entry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          receiptId,
          resolution,
          note: settleNote,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: data.error || 'Escrow update failed.' });
      } else {
        if (data.wallet) onWalletUpdated(data.wallet);
        if (data.ledger) setLedgerData(data.ledger);
        if (data.orders) setAdminOrders(data.orders);
        if (data.vouchers) setAdminVouchers(data.vouchers);
        if (data.receipt) setLatestReceipt(data.receipt);
        setSettleNote('');
        setFeedback({ kind: 'ok', text: data.message });
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error updating escrow.',
      });
    } finally {
      setSettleBusyId(null);
    }
  };

  const handleMintVoucher = async (opts?: { packId?: string; tokens?: number; orderId?: string }) => {
    if (!adminToken) return;
    setMintBusy(true);
    setFeedback(null);
    try {
      const tokens = opts?.tokens ?? Number(mintTokensInput);
      const resp = await fetch('/api/ai-wallet/admin/mint-voucher', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          packId: opts?.packId ?? 'custom',
          tokens,
          orderId: opts?.orderId ?? '',
          note: mintNoteInput,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: data.error || 'Failed to mint voucher.' });
      } else {
        setAdminOrders(data.orders || []);
        setAdminVouchers(data.vouchers || []);
        if (data.wallet) onWalletUpdated(data.wallet);
        if (data.ledger) setLedgerData(data.ledger);
        if (data.receipt) setLatestReceipt(data.receipt);
        setMintNoteInput('');
        setFeedback({ kind: 'ok', text: data.message });
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error minting voucher.',
      });
    } finally {
      setMintBusy(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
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
          aiBigBrainUsdPerToken: Number(cfgUsdPerToken),
          checkoutUrl: cfgCheckoutUrl.trim(),
          contactEmail: cfgContactEmail.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: data.error || 'Failed to save config.' });
      } else {
        if (data.wallet) onWalletUpdated(data.wallet);
        if (data.liveRate) setLiveRate(data.liveRate);
        setFeedback({ kind: 'ok', text: data.message });
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Network error saving config.',
      });
    } finally {
      setCfgBusy(false);
    }
  };

  const agentsList = ledgerData?.agents ?? POACHER_COIN_AGENTS;
  const summary = ledgerData?.summary;
  const chainValid = ledgerData?.chainIntegrity?.valid ?? true;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Urban Poacher Coin Treasury, AI Agents & 3rd-Party Ledger"
    >
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl border border-amber-500/35 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-amber-500/12 via-slate-900 to-emerald-500/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                  Urban Poacher Token Store · Big Brain Billing &amp; Hardware
                </h2>
                <span
                  data-testid="live-parity-badge"
                  className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-mono font-bold text-emerald-300"
                >
                  {liveRate.parityLabel}
                </span>
                <button
                  type="button"
                  disabled={rateSyncBusy}
                  onClick={() => void handleSyncLiveRate()}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-semibold text-slate-200 inline-flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${rateSyncBusy ? 'animate-spin' : ''}`} />
                  Sync Rate
                </button>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Live AI Big Brain parity · 1:1 Free Monthly Big Brain Allowance · Pre-Flashed $20+ Hardware Storefront · Zero-Overdraft Auto-Pay · 0% Fee Holder USD Cash-Out.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
            aria-label="Close Urban Poacher Coin modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Balance Strip + Full-Width 6-Tab Navigation */}
        <div className="px-5 py-3 border-b border-slate-800 bg-slate-950/60 flex flex-col gap-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
            <div className="flex items-center gap-3" data-testid="free-monthly-big-brain-balance">
              <div className="flex-1">
                <div className="flex items-center justify-between text-[11px] mb-1 gap-2">
                  <span className="text-slate-300 font-semibold truncate">
                    Free Monthly Tokens = Free Big Brain Usage ({wallet?.monthKey ?? 'current'})
                  </span>
                  <span className="font-mono font-bold text-emerald-300 shrink-0">
                    {freeRemaining} / {wallet?.monthlyFreeBigBrainAllowed ?? freeLimit} Free
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      freeRemaining > 100
                        ? 'bg-emerald-400'
                        : freeRemaining > 0
                        ? 'bg-amber-400'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${freePercent}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-amber-300/80 font-bold">
                  Urban Poacher Tokens (Redeemable)
                </div>
                <div className="font-mono text-sm font-black text-amber-300">
                  {purchasedTokens.toLocaleString()} UPC{' '}
                  <span className="text-[11px] font-semibold text-amber-200/80">
                    ({formatUsdFromCents(upcToUsdCentsAtRate(purchasedTokens, liveRate))} USD)
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                  3rd-Party Chain
                </div>
                <div
                  className={`font-mono text-xs font-bold flex items-center justify-end gap-1 ${
                    chainValid ? 'text-emerald-300' : 'text-rose-400'
                  }`}
                >
                  {chainValid ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  {chainValid ? `Sealed (${summary?.totalEntries ?? 0})` : 'Integrity Alert'}
                </div>
              </div>
            </div>
          </div>

          {/* 6-Tab Full-Width Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              data-testid="token-tab-store"
              onClick={() => setActiveTab('store')}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'store'
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <DollarSign className="w-3.5 h-3.5 shrink-0" />
              <span>Buy Tokens</span>
            </button>
            <button
              type="button"
              data-testid="token-tab-hardware"
              onClick={() => setActiveTab('hardware')}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'hardware'
                  ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5 shrink-0" />
              <span>Hardware ($20+)</span>
            </button>
            <button
              type="button"
              data-testid="token-tab-bills"
              onClick={() => setActiveTab('bills')}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'bills'
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Brain className="w-3.5 h-3.5 shrink-0" />
              <span>Big Brain Bills</span>
            </button>
            <button
              type="button"
              data-testid="token-tab-cashout"
              onClick={() => setActiveTab('cashout')}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'cashout'
                  ? 'bg-teal-500/20 text-teal-200 border border-teal-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Banknote className="w-3.5 h-3.5 shrink-0" />
              <span>Cash Out &amp; Legal</span>
            </button>
            <button
              type="button"
              data-testid="token-tab-ledger"
              onClick={() => setActiveTab('ledger')}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'ledger'
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Scale className="w-3.5 h-3.5 shrink-0" />
              <span>3rd-Party Ledger</span>
            </button>
            <button
              type="button"
              data-testid="token-tab-owner"
              onClick={() => setActiveTab('owner')}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'owner'
                  ? 'bg-violet-500/20 text-violet-200 border border-violet-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span>Owner &amp; Escrow</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {feedback && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs leading-relaxed flex items-start justify-between gap-3 ${
                feedback.kind === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-slate-400 hover:text-white shrink-0"
                aria-label="Dismiss notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Latest 3rd-Party Protected Receipt Banner */}
          {latestReceipt && (
            <div className="rounded-xl border border-sky-500/40 bg-gradient-to-r from-sky-950/60 via-slate-900 to-emerald-950/40 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-sky-300" />
                  <span className="text-xs font-extrabold uppercase tracking-wider text-sky-200">
                    3rd-Party Protected Receipt Issued · #{latestReceipt.seq}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusPillClasses(
                      latestReceipt.escrowStatus
                    )}`}
                  >
                    {statusLabel(latestReceipt.escrowStatus)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        `receipt-${latestReceipt.receiptId}`,
                        `${latestReceipt.receiptId} | ${latestReceipt.thirdPartyProofCode}`
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1"
                  >
                    {copiedKey === `receipt-${latestReceipt.receiptId}` ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    Copy Proof
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadReceiptJson(latestReceipt)}
                    className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-[11px] font-bold text-sky-200 flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" />
                    Save Receipt JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => setLatestReceipt(null)}
                    className="p-1 text-slate-400 hover:text-white"
                    aria-label="Close receipt banner"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2.5 py-1.5">
                  <div className="text-[10px] text-slate-400">Receipt ID</div>
                  <div className="font-mono font-bold text-white">{latestReceipt.receiptId}</div>
                </div>
                <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2.5 py-1.5">
                  <div className="text-[10px] text-slate-400">3rd-Party Proof Code</div>
                  <div className="font-mono font-bold text-emerald-300">
                    {latestReceipt.thirdPartyProofCode}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2.5 py-1.5">
                  <div className="text-[10px] text-slate-400">Money &amp; Poacher Coins</div>
                  <div className="font-mono font-bold text-amber-300">
                    {latestReceipt.usdFormatted} · {latestReceipt.poacherCoins.toLocaleString()} UPC
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2.5 py-1.5">
                  <div className="text-[10px] text-slate-400">Processing AI Agent</div>
                  <div className="font-semibold text-sky-200 truncate">
                    {latestReceipt.agentName}
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="text-slate-100">Goods / Service:</strong>{' '}
                  {latestReceipt.goodsDescription}
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  SHA-256: {latestReceipt.entryHash.slice(0, 20)}...
                </span>
              </div>
            </div>
          )}

          {/* TAB 1: USD <-> POACHER COINS EXCHANGE & PACK STORE */}
          {activeTab === 'store' && (
            <>
              {/* Attached Coin AI Agents Strip */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {agentsList.map((agent) => (
                  <div
                    key={agent.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 flex items-start gap-2.5"
                  >
                    <div
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                        agent.accent === 'emerald'
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                          : agent.accent === 'amber'
                          ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                          : 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                      }`}
                    >
                      {agent.accent === 'emerald' ? (
                        <DollarSign className="w-4 h-4" />
                      ) : agent.accent === 'amber' ? (
                        <Bot className="w-4 h-4" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-white truncate">
                          {agent.name}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                        {agent.roleTitle}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Zero-Overdraft Top-Up Handoff Banner when redirected from a paused AI Big Brain task */}
              {activePauseNotice && (
                <div
                  data-testid="modal-zero-overdraft-banner"
                  role="alert"
                  className="rounded-xl border border-amber-400/70 bg-gradient-to-r from-amber-950/60 via-rose-950/40 to-slate-950 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <PauseCircle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                        Paused Task Top-Up Pre-Filled (Zero Overdraft)
                      </div>
                      <p className="text-xs text-slate-100 leading-relaxed">
                        <strong>{activePauseNotice.taskLabel}</strong> needs{' '}
                        {activePauseNotice.requiredUpc.toLocaleString()} UPC (shortfall{' '}
                        {activePauseNotice.shortfallUpc.toLocaleString()} UPC). We pre-filled{' '}
                        <strong className="text-amber-300">
                          {activePauseNotice.recommendedTopUpUsdFormatted} (~
                          {activePauseNotice.recommendedTopUpUpc.toLocaleString()} UPC)
                        </strong>{' '}
                        below so you can add tokens instantly and resume cleanly.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePauseNotice(null);
                      onClearPauseNotice?.();
                    }}
                    className="text-xs text-slate-400 hover:text-white shrink-0 self-start sm:self-center"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Plain-English Billing Order, Usage Rates & Redemption Clarity */}
              <div
                data-testid="token-store-billing-clarity"
                className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5 text-teal-300" />
                    How Billing, Free Monthly Quota &amp; Cash-Out Work
                  </div>
                  <button
                    type="button"
                    data-testid="token-clarity-open-legal-btn"
                    onClick={() => setActiveTab('cashout')}
                    className="text-[11px] font-semibold text-teal-300 hover:text-teal-200 underline underline-offset-2"
                  >
                    Cash-Out &amp; 6-Pillar Legal →
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] leading-snug">
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                    <div className="font-bold text-emerald-300 mb-0.5">1. Spend Order</div>
                    <p className="text-slate-300">
                      Free Monthly Allowance ({wallet?.monthlyFreeBigBrainAllowed ?? freeLimit} tokens,
                      $0 cash value) draws first, then redeemable UPC (never expires).
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                    <div className="font-bold text-sky-300 mb-0.5">2. Typical AI Costs</div>
                    <p className="text-slate-300">
                      Local AI: <strong className="text-white">0 UPC</strong> · Standard Cloud:{' '}
                      <strong className="text-white">{STANDARD_CLOUD_AI_COIN_COST} UPC</strong> (
                      {formatUsdFromCents(upcToUsdCentsAtRate(STANDARD_CLOUD_AI_COIN_COST, liveRate))}) ·
                      Heavy <span className="font-mono">--big</span>:{' '}
                      <strong className="text-white">{HEAVY_CLOUD_AI_COIN_COST} UPC</strong>.
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                    <div className="font-bold text-amber-300 mb-0.5">3. Zero Overdraft</div>
                    <p className="text-slate-300">
                      Balance never goes negative. Short tasks pause cleanly (HTTP 402) with the
                      estimated top-up and a 1-click resume button.
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                    <div className="font-bold text-teal-300 mb-0.5">4. Cash-Out &amp; Privacy</div>
                    <p className="text-slate-300">
                      0% fee redemption of purchased/received UPC ($1 min, $500/tx cap, IRS 1099 at
                      $600/yr). Tokenized aliases only — never raw cards.
                    </p>
                  </div>
                </div>
              </div>

              {/* US Dollars ($ USD) -> Urban Poacher Tokens Instant Easy Checkout */}
              <form
                onSubmit={handleUsdExchange}
                className="rounded-xl border border-emerald-500/35 bg-emerald-950/15 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-emerald-200 flex items-center gap-1.5">
                      <ArrowRightLeft className="w-4 h-4 text-emerald-400" />
                      Easy Payment: Buy Urban Poacher Tokens ({liveRate.rateFormatted} / Token)
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      1 Urban Poacher Token always tracks the live dollar value of 1 AI Big Brain
                      Token ({liveRate.parityLabel}). 0% platform fee · instant balance credit &amp;
                      redeemable for USD anytime.
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {['5', '10', '25', '50'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setUsdAmountInput(preset)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border transition-colors ${
                          usdAmountInput === preset
                            ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        ${preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4 Easy Payment Rail Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {EASY_PURCHASE_METHODS.map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setUsdPaymentMethod(method.id)}
                      className={`rounded-lg border p-2.5 text-left transition-colors ${
                        usdPaymentMethod === method.id
                          ? 'border-emerald-400/70 bg-emerald-500/15 text-white'
                          : 'border-slate-800 bg-slate-950/75 text-slate-400 hover:border-slate-600'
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

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      US Dollars ($1.00 – $500.00 USD)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      step="0.50"
                      data-testid="usd-exchange-amount-input"
                      value={usdAmountInput}
                      onChange={(e) => setUsdAmountInput(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono font-bold text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div className="rounded-lg bg-slate-950/90 border border-emerald-500/30 px-3 py-2 flex flex-col justify-center">
                    <div className="text-[10px] uppercase tracking-wider text-emerald-300/80 font-bold">
                      Live AI Big Brain Parity Quote
                    </div>
                    {usdQuote.valid ? (
                      <div className="font-mono text-sm font-black text-amber-300 mt-0.5">
                        {usdQuote.usdFormatted} → {usdQuote.poacherCoins.toLocaleString()} UPC
                      </div>
                    ) : (
                      <div className="text-xs text-rose-300 mt-0.5">{usdQuote.error}</div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Tracked Asset / Goods Type
                    </label>
                    <select
                      value={usdGoodsCategory}
                      onChange={(e) => setUsdGoodsCategory(e.target.value as PoacherGoodsCategory)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                    >
                      <option value="poacher-coins">Urban Poacher Token Balance</option>
                      <option value="ai-compute">AI Big Brain Compute Credits</option>
                      <option value="hardware-good">Pre-Flashed USB / SSD / Heltec Kit</option>
                      <option value="digital-good">Digital Software / Firmware Kit</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={usdBuyerName}
                    onChange={(e) => setUsdBuyerName(e.target.value)}
                    placeholder="Buyer Name or Email (for receipt)"
                    maxLength={80}
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
                  />
                  <input
                    type="text"
                    value={usdGoodsMemo}
                    onChange={(e) => setUsdGoodsMemo(e.target.value)}
                    placeholder="Memo / Big Brain Task Ref (optional)"
                    maxLength={180}
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
                  />
                  <input
                    type="text"
                    value={usdPaymentRef}
                    onChange={(e) => setUsdPaymentRef(e.target.value)}
                    placeholder="External Invoice / Ref (optional)"
                    maxLength={80}
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-[11px] text-slate-400">
                    PCI-DSS tokenized checkout · credited immediately to your Urban Poacher Token
                    balance with a SHA-256 3rd-party receipt.
                  </p>
                  <button
                    type="submit"
                    data-testid="usd-exchange-submit-btn"
                    disabled={usdExchangeBusy || !usdQuote.valid}
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold transition-colors flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {usdExchangeBusy
                      ? 'Crediting Tokens...'
                      : `Add ${
                          usdQuote.valid ? usdQuote.poacherCoins.toLocaleString() : ''
                        } UPC (${usdQuote.valid ? usdQuote.usdFormatted : 'USD'})`}
                  </button>
                </div>
              </form>

              {/* Redeem Voucher Box */}
              <form
                onSubmit={handleRedeemVoucher}
                className="rounded-xl border border-amber-500/30 bg-slate-950/70 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                    <Ticket className="w-4 h-4 text-amber-400" />
                    Have an Urban Poacher Coin Voucher Code?
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Format: <code className="text-amber-300">UPT-XXXX-XXXX-XXXX</code>
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    placeholder="UPT-AB12-CD34-EF56"
                    className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-mono text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={redeemBusy || !voucherCode.trim()}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold transition-colors shrink-0"
                  >
                    {redeemBusy ? 'Redeeming...' : 'Redeem & Seal Receipt'}
                  </button>
                </div>
              </form>

              {/* Token Packs Grid (USD Primary) */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-amber-400" />
                      Urban Poacher Coin Packs (Discounted Bundles · US Dollars)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Fixed bundle packs include volume discounts compared with the live USD parity
                      exchange above ({liveRate.rateFormatted} / UPC). Packs never expire.
                    </p>
                  </div>
                  {wallet?.checkoutUrl && (
                    <a
                      href={wallet.checkoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-bold hover:bg-amber-500/30 transition-colors"
                    >
                      Open External USD Checkout
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="Your email for pack receipt (optional)"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <input
                    type="text"
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    placeholder="Order memo / shipping or handle (optional)"
                    maxLength={180}
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {(wallet?.packs ?? []).map((pack) => {
                    const usdPrice = pack.priceUsd ?? pack.priceAud;
                    return (
                      <div
                        key={pack.id}
                        className="rounded-xl border border-slate-700/80 bg-slate-950/70 p-4 flex flex-col justify-between gap-3 hover:border-amber-500/50 transition-colors"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              {pack.badge}
                            </span>
                            <span className="text-sm font-black text-white font-mono">
                              ${usdPrice.toFixed(2)}{' '}
                              <span className="text-[10px] text-emerald-300">USD</span>
                            </span>
                          </div>
                          <div>
                            <div className="text-sm font-bold text-white">{pack.name}</div>
                            <div className="text-xs font-mono font-bold text-amber-300 mt-0.5">
                              +{pack.tokens.toLocaleString()} Poacher Coins
                            </div>
                          </div>
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            {pack.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={orderBusyPackId === pack.id}
                          onClick={() => handleOrderPack(pack)}
                          className="w-full py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-bold transition-colors disabled:opacity-50"
                        >
                          {orderBusyPackId === pack.id
                            ? 'Sealing Pack Order...'
                            : `Order Pack ($${usdPrice.toFixed(2)} USD)`}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {latestOrder && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Pack Order Registered: <code className="font-bold text-white">{latestOrder.id}</code> ·{' '}
                      {latestOrder.packName} ({latestOrder.tokens.toLocaleString()} UPC · $
                      {(latestOrder.priceUsd ?? latestOrder.priceAud).toFixed(2)} USD)
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('ledger')}
                      className="px-2.5 py-1 rounded bg-slate-900 border border-amber-500/40 text-[11px] font-bold text-amber-200 hover:bg-slate-800"
                    >
                      Inspect in 3rd-Party Ledger →
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 2: PRE-FLASHED HARDWARE STOREFRONT ($20+ OS DRIVES & HELTEC T114 V2) */}
          {activeTab === 'hardware' && (
            <UrbanPoacherHardwareStoreTab
              wallet={wallet}
              liveRate={liveRate}
              recentOrders={hardwareOrders}
              onOrderCompleted={(payload) => {
                if (payload.wallet) onWalletUpdated(payload.wallet);
                if (payload.receipt) setLatestReceipt(payload.receipt);
                if (payload.hardwareOrders) setHardwareOrders(payload.hardwareOrders);
                setFeedback({ kind: 'ok', text: payload.message });
                void fetchLedger();
              }}
              onJumpToBuyTokens={(recommendedUsd) => {
                if (recommendedUsd) setUsdAmountInput(recommendedUsd);
                setActiveTab('store');
              }}
              onFeedback={setFeedback}
            />
          )}

          {/* TAB 3: SEAMLESS AI BIG BRAIN BILLING & ZERO-OVERDRAFT DESK + COIN TRANSFERS */}
          {activeTab === 'bills' && (
            <>
              <UrbanPoacherBigBrainBillsDesk
                wallet={wallet}
                liveRate={liveRate}
                autoPayEnabled={bigBrainAutoPayEnabled}
                bills={bigBrainBills}
                activePauseNotice={activePauseNotice}
                onBillsStateUpdated={(payload) => {
                  if (typeof payload.autoPayEnabled === 'boolean') {
                    setBigBrainAutoPayEnabled(payload.autoPayEnabled);
                  }
                  if (payload.bills) setBigBrainBills(payload.bills);
                  if (payload.wallet) onWalletUpdated(payload.wallet);
                  if (payload.receipt) setLatestReceipt(payload.receipt);
                  if (payload.pauseEstimate !== undefined) {
                    setActivePauseNotice(payload.pauseEstimate);
                  }
                  if (payload.message) setFeedback({ kind: 'ok', text: payload.message });
                  void fetchLedger();
                }}
                onRequestAddTokens={(estimate) => {
                  setActivePauseNotice(estimate);
                  const recommendedDollars = (
                    Math.max(100, estimate.recommendedTopUpUsdCents) / 100
                  ).toFixed(2);
                  setUsdAmountInput(recommendedDollars);
                  setActiveTab('store');
                }}
                onFeedback={setFeedback}
              />

              {/* Peer Coin Send & Goods Escrow Desk */}
              <form
                onSubmit={handleCoinTransferSubmit}
                className="rounded-xl border border-amber-500/30 bg-slate-950/75 p-4 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                      <Send className="w-4 h-4 text-amber-400" />
                      Direct Peer Token Transfer &amp; 3rd-Party Goods Escrow
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Send Urban Poacher Tokens to peers/receivers (who can cash them out for USD at
                      live parity) or lock tokens in 3rd-party escrow for custom goods.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleTransferPreset('coins-for-ai')}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      transferAction === 'coins-for-ai'
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-extrabold">
                      <Bot className="w-3.5 h-3.5 text-amber-400" />
                      Send Tokens for AI
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Uses Free Allowance or Urban Poacher Tokens.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTransferPreset('goods-settlement')}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      transferAction === 'goods-settlement'
                        ? 'bg-sky-500/15 border-sky-400/50 text-sky-100'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-extrabold">
                      <Package className="w-3.5 h-3.5 text-sky-400" />
                      Escrow for Goods
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Locks Purchased UPC in 3rd-party escrow until delivery.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTransferPreset('coin-transfer-send')}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      transferAction === 'coin-transfer-send'
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-extrabold">
                      <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-400" />
                      Send to Peer / Receiver
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Direct holder transfer redeemable for live USD value.
                    </div>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Urban Poacher Tokens (UPC)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50000}
                      step={1}
                      value={transferCoinsInput}
                      onChange={(e) => setTransferCoinsInput(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-mono font-bold text-amber-300 focus:outline-none focus:border-amber-400"
                    />
                    <div className="text-[11px] text-slate-400 mt-1 font-mono">
                      USD Value: <strong className="text-emerald-300">{transferUsdQuote.usdFormatted}</strong>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Recipient Party / Desk
                    </label>
                    <input
                      type="text"
                      value={transferToParty}
                      onChange={(e) => setTransferToParty(e.target.value)}
                      maxLength={80}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Deliverable Memo
                    </label>
                    <input
                      type="text"
                      value={transferGoodsDesc}
                      onChange={(e) => setTransferGoodsDesc(e.target.value)}
                      maxLength={180}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-400">
                    Spendable:{' '}
                    <strong className="text-emerald-300">
                      {transferAction === 'coins-for-ai'
                        ? `${(freeRemaining + purchasedTokens).toLocaleString()} UPC (Free + Purchased)`
                        : `${purchasedTokens.toLocaleString()} UPC (Purchased UPC)`}
                    </strong>
                  </span>
                  <button
                    type="submit"
                    disabled={transferBusy || !transferToParty.trim() || !transferGoodsDesc.trim()}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold transition-colors flex items-center gap-1.5"
                  >
                    <FileCheck2 className="w-4 h-4" />
                    {transferBusy ? 'Settling...' : 'Seal Transfer Receipt'}
                  </button>
                </div>
              </form>
            </>
          )}

          {/* TAB 4: HOLDER USD CASH-OUT & 6-PILLAR LEGAL COMPLIANCE */}
          {activeTab === 'cashout' && (
            <UrbanPoacherCashOutTab
              wallet={wallet}
              liveRate={liveRate}
              ytdCashOutUsdCents={ytdCashOutUsdCents}
              onCashOutCompleted={(payload) => {
                if (payload.wallet) onWalletUpdated(payload.wallet);
                if (payload.receipt) setLatestReceipt(payload.receipt);
                if (typeof payload.ytdCashOutUsdCents === 'number') {
                  setYtdCashOutUsdCents(payload.ytdCashOutUsdCents);
                }
                setFeedback({ kind: 'ok', text: payload.message });
                void fetchLedger();
              }}
              onFeedback={setFeedback}
            />
          )}

          {/* TAB 3: 3RD-PARTY TAMPER-EVIDENT LEDGER & RECEIPT VERIFIER */}
          {activeTab === 'ledger' && (
            <>
              {/* Chain Integrity + Export Bar */}
              <div
                className={`rounded-xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                  chainValid
                    ? 'border-emerald-500/35 bg-emerald-950/20'
                    : 'border-rose-500/50 bg-rose-950/30'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {chainValid ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-400" />
                    )}
                    <span className="text-xs font-extrabold uppercase tracking-wider text-white">
                      {chainValid
                        ? 'SHA-256 + HMAC 3rd-Party Ledger Integrity Verified'
                        : 'Ledger Tamper Alert Detected'}
                    </span>
                    {clientChainCheck && (
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          clientChainCheck.valid
                            ? 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                            : 'bg-rose-500/20 border-rose-500/40 text-rose-200'
                        }`}
                      >
                        Browser Re-Check: {clientChainCheck.valid ? 'MATCHES' : 'MISMATCH'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-300">
                    {ledgerData?.chainIntegrity?.reason ??
                      'Every USD payment, Poacher Coin transfer, AI call, and good is hash-chained so no party can edit history.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void fetchLedger()}
                    disabled={ledgerLoading}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${ledgerLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await downloadFromEndpoint(
                        '/api/ai-wallet/ledger/export?format=json',
                        'urban-poacher-3rd-party-ledger.json'
                      );
                      setFeedback(
                        res.ok
                          ? { kind: 'ok', text: `Exported ${res.filename}.` }
                          : { kind: 'err', text: res.error }
                      );
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-xs font-bold text-sky-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Audit JSON
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await downloadFromEndpoint(
                        '/api/ai-wallet/ledger/export?format=csv',
                        'urban-poacher-3rd-party-ledger.csv'
                      );
                      setFeedback(
                        res.ok
                          ? { kind: 'ok', text: `Exported ${res.filename}.` }
                          : { kind: 'err', text: res.error }
                      );
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-xs font-bold text-emerald-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Audit CSV
                  </button>
                </div>
              </div>

              {/* 4 KPI Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                    USD Settled / Pending
                  </div>
                  <div className="text-sm font-black font-mono text-emerald-300 mt-1">
                    {summary?.usdSettledFormatted ?? '$0.00 USD'}
                  </div>
                  <div className="text-[11px] font-mono text-amber-300/90 mt-0.5">
                    Pending: {summary?.usdPendingFormatted ?? '$0.00 USD'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                    Coins Credited / Minted
                  </div>
                  <div className="text-sm font-black font-mono text-amber-300 mt-1">
                    {(summary?.coinsMintedOrCredited ?? 0).toLocaleString()} UPC
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Verified USD &amp; Vouchers
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                    AI &amp; Coin Outflows
                  </div>
                  <div className="text-sm font-black font-mono text-sky-300 mt-1">
                    {(summary?.coinsSpentOnAi ?? 0).toLocaleString()} AI UPC
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    Transfers/Goods: {(summary?.coinsSentTransfers ?? 0).toLocaleString()} UPC
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                    Goods &amp; Escrow Watch
                  </div>
                  <div className="text-sm font-black font-mono text-white mt-1">
                    {summary?.goodsTrackedCount ?? 0} Goods Tracked
                  </div>
                  <div className="text-[11px] text-amber-300 mt-0.5">
                    {summary?.pendingEscrowCount ?? 0} Open · {summary?.disputedEscrowCount ?? 0} Disputed
                  </div>
                </div>
              </div>

              {/* 3rd-Party Receipt Verification Widget */}
              <form
                onSubmit={(e) => handleVerifyReceipt(e)}
                className="rounded-xl border border-sky-500/35 bg-slate-950/75 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-sky-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-sky-400" />
                    Independent 3rd-Party Receipt Verifier
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Confirm money, coins, goods &amp; escrow status without trusting screenshots
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                  <input
                    type="text"
                    value={verifyReceiptId}
                    onChange={(e) => setVerifyReceiptId(e.target.value.toUpperCase())}
                    placeholder="Receipt ID (e.g. UPC-REC-0001-...)"
                    className="md:col-span-2 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <input
                    type="text"
                    value={verifyProofCode}
                    onChange={(e) => setVerifyProofCode(e.target.value)}
                    placeholder="3rd-Party Proof Code (UPC-PROOF-... or SHA-256)"
                    className="md:col-span-2 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="submit"
                    disabled={verifyBusy || !verifyReceiptId.trim()}
                    className="rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold px-3 py-2 transition-colors"
                  >
                    {verifyBusy ? 'Checking...' : 'Verify Receipt'}
                  </button>
                </div>

                {verifyResult && (
                  <div
                    className={`rounded-lg border p-3 text-xs space-y-1.5 ${
                      verifyResult.verified
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                        : 'border-rose-500/40 bg-rose-500/10 text-rose-100'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold">
                        {verifyResult.verified
                          ? 'VERIFIED AUTHENTIC RECEIPT'
                          : 'VERIFICATION FAILED'}
                      </span>
                      {verifyResult.effectiveEscrowStatus && (
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusPillClasses(
                            verifyResult.effectiveEscrowStatus
                          )}`}
                        >
                          Current Status: {statusLabel(verifyResult.effectiveEscrowStatus)}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] opacity-90">{verifyResult.reason}</p>
                    {verifyResult.entry && (
                      <div className="pt-1 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                        <div>
                          <span className="text-slate-400">Money / Coins:</span>{' '}
                          <strong className="font-mono">
                            {verifyResult.entry.usdFormatted} ·{' '}
                            {verifyResult.entry.poacherCoins.toLocaleString()} UPC
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Parties:</span>{' '}
                          <strong>
                            {verifyResult.entry.fromParty} → {verifyResult.entry.toParty}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Goods:</span>{' '}
                          <strong>{verifyResult.entry.goodsDescription}</strong>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </form>

              {/* Filterable Ledger Table */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    Append-Only Hash-Chained Ledger ({filteredEntries.length} shown)
                  </h3>
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ['all', 'All'],
                        ['usd', 'USD ↔ Coins'],
                        ['ai', 'AI-for-Coins'],
                        ['goods', 'Goods & Transfers'],
                        ['pending', 'Open Escrow'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setLedgerFilter(id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                          ledgerFilter === id
                            ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredEntries.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
                    No ledger receipts match this filter yet. Create a USD-to-Coins exchange, run an AI-for-Coins settlement, or lock goods in escrow to generate your first SHA-256 sealed receipt.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredEntries.map((entry) => (
                      <div
                        key={entry.receiptId}
                        className="rounded-xl border border-slate-800 bg-slate-950/75 p-3 space-y-2 hover:border-slate-700 transition-colors"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-slate-400">
                              #{entry.seq}
                            </span>
                            <span className="font-mono text-xs font-extrabold text-white">
                              {entry.receiptId}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-bold text-slate-200">
                              {txTypeLabel(entry.txType)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusPillClasses(
                                entry.effectiveEscrowStatus
                              )}`}
                            >
                              {statusLabel(entry.effectiveEscrowStatus)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleVerifyReceipt(
                                  undefined,
                                  entry.receiptId,
                                  entry.thirdPartyProofCode
                                )
                              }
                              className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-[10px] font-bold text-sky-200"
                            >
                              Verify
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(entry.receiptId, entry.thirdPartyProofCode)
                              }
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono text-slate-200 flex items-center gap-1"
                            >
                              {copiedKey === entry.receiptId ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              {entry.thirdPartyProofCode}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
                          <div>
                            <span className="text-slate-400">Money / Coins: </span>
                            <strong className="font-mono text-emerald-300">
                              {entry.usdFormatted}
                            </strong>{' '}
                            <span className="text-slate-500">·</span>{' '}
                            <strong className="font-mono text-amber-300">
                              {entry.coinDirection === 'credit'
                                ? '+'
                                : entry.coinDirection === 'debit'
                                ? '-'
                                : ''}
                              {entry.poacherCoins.toLocaleString()} UPC
                            </strong>
                          </div>
                          <div className="truncate">
                            <span className="text-slate-400">Parties: </span>
                            <span className="text-slate-200">
                              {entry.fromParty} → {entry.toParty}
                            </span>
                          </div>
                          <div className="truncate">
                            <span className="text-slate-400">Agent: </span>
                            <span className="text-sky-300 font-semibold">{entry.agentName}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 border-t border-slate-800/80 pt-1.5">
                          <span className="truncate">
                            <strong className="text-slate-200">Goods/Service:</strong>{' '}
                            {entry.goodsDescription}
                            {entry.relatedReceiptId ? ` (Ref: ${entry.relatedReceiptId})` : ''}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 shrink-0">
                            {new Date(entry.timestamp).toLocaleString()} · Hash{' '}
                            {entry.entryHash.slice(0, 12)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 4: OWNER ISSUER, ESCROW SETTLEMENT & STOREFRONT CONFIG */}
          {activeTab === 'owner' && (
            <>
              {!adminToken ? (
                <div className="rounded-xl border border-violet-500/35 bg-slate-950/75 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <Lock className="w-5 h-5 text-violet-400 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        {wallet?.adminClaimed
                          ? 'Unlock Urban Poacher Treasury & Escrow Console'
                          : 'Claim Urban Poacher Treasury & Escrow Ownership'}
                      </h3>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {wallet?.adminClaimed
                          ? 'Sign in with your owner passcode to verify USD payments, release escrowed Poacher Coins, resolve goods disputes, and mint single-use UPT vouchers.'
                          : 'First-time setup: choose a strong owner passcode (8+ characters). Passcode verification uses server-side scrypt hashing and in-memory Bearer tokens.'}
                      </p>
                    </div>
                  </div>
                  <form
                    onSubmit={(e) => handleAdminAuth(e, wallet?.adminClaimed ? 'login' : 'claim')}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="password"
                      value={adminPasscode}
                      onChange={(e) => setAdminPasscode(e.target.value)}
                      placeholder={
                        wallet?.adminClaimed
                          ? 'Enter owner passcode'
                          : 'Create owner passcode (min 8 chars)'
                      }
                      className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-400"
                    />
                    <button
                      type="submit"
                      disabled={adminAuthBusy || adminPasscode.trim().length < 4}
                      className="px-4 py-2 rounded-lg bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold transition-colors shrink-0"
                    >
                      {adminAuthBusy
                        ? 'Verifying...'
                        : wallet?.adminClaimed
                        ? 'Unlock Treasury Console'
                        : 'Claim Treasury Console'}
                    </button>
                  </form>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Owner Escrow Settlement Queue */}
                  <div className="rounded-xl border border-emerald-500/35 bg-slate-950/75 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                          <Scale className="w-4 h-4" />
                          3rd-Party Escrow Settlement Queue ({openEscrowEntries.length} Open)
                        </h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Verify received US Dollars to release Poacher Coins, confirm hardware/digital goods delivery, or issue an audited dispute/refund. Every action appends a new sealed receipt.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAdminToken('')}
                        className="text-[11px] text-slate-400 hover:text-white underline"
                      >
                        Lock Console
                      </button>
                    </div>

                    <input
                      type="text"
                      value={settleNote}
                      onChange={(e) => setSettleNote(e.target.value)}
                      placeholder="Optional owner audit note / bank ref / tracking number for next settlement action..."
                      maxLength={140}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
                    />

                    {openEscrowEntries.length === 0 ? (
                      <div className="text-xs text-slate-400 py-2">
                        All USD-to-Coins and Goods escrow orders are currently settled.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {openEscrowEntries.map((entry) => (
                          <div
                            key={entry.receiptId}
                            className="rounded-lg border border-slate-800 bg-slate-900/90 p-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5 text-xs min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-white">
                                  {entry.receiptId}
                                </span>
                                <span className="font-mono font-bold text-emerald-300">
                                  {entry.usdFormatted}
                                </span>
                                <span className="font-mono font-bold text-amber-300">
                                  {entry.poacherCoins.toLocaleString()} UPC
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusPillClasses(
                                    entry.effectiveEscrowStatus
                                  )}`}
                                >
                                  {statusLabel(entry.effectiveEscrowStatus)}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-300">
                                {entry.fromParty} → {entry.toParty} · {entry.goodsDescription}
                              </div>
                              {entry.externalPaymentRef && (
                                <div className="text-[10px] font-mono text-slate-400">
                                  Ref: {entry.externalPaymentRef}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={Boolean(settleBusyId)}
                                onClick={() =>
                                  handleSettleEscrowEntry(entry.receiptId, 'verified-settled')
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-[11px] font-extrabold"
                              >
                                {entry.txType === 'usd-to-coins'
                                  ? 'Verify USD & Release Coins'
                                  : 'Confirm Delivery'}
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(settleBusyId)}
                                onClick={() => handleSettleEscrowEntry(entry.receiptId, 'disputed')}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-[11px] font-bold"
                              >
                                Dispute
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(settleBusyId)}
                                onClick={() => handleSettleEscrowEntry(entry.receiptId, 'refunded')}
                                className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-200 text-[11px] font-bold"
                              >
                                Refund
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Mint Voucher Box */}
                  <div className="rounded-xl border border-violet-500/35 bg-slate-950/75 p-4 space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-violet-300 flex items-center gap-1.5">
                      <Ticket className="w-4 h-4" />
                      Mint Single-Use Urban Poacher Coin Voucher
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="number"
                        min={50}
                        max={50000}
                        step={50}
                        value={mintTokensInput}
                        onChange={(e) => setMintTokensInput(e.target.value)}
                        className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                        placeholder="Poacher Coins (e.g. 500)"
                      />
                      <input
                        type="text"
                        value={mintNoteInput}
                        onChange={(e) => setMintNoteInput(e.target.value)}
                        className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                        placeholder="Buyer note / USD invoice #"
                        maxLength={140}
                      />
                      <button
                        type="button"
                        disabled={mintBusy}
                        onClick={() => handleMintVoucher()}
                        className="rounded-lg bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold px-3 py-2 transition-colors"
                      >
                        {mintBusy ? 'Minting...' : 'Mint Voucher & Seal Receipt'}
                      </button>
                    </div>
                  </div>

                  {/* Pending Pack Orders */}
                  {adminOrders.length > 0 && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                        Recent Pack Orders ({adminOrders.length})
                      </h3>
                      {adminOrders.slice(0, 6).map((ord) => (
                        <div
                          key={ord.id}
                          className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-mono font-bold text-amber-300">{ord.id}</span> ·{' '}
                            <span className="text-white font-semibold">{ord.packName}</span> (
                            {ord.tokens} UPC · ${(ord.priceUsd ?? ord.priceAud).toFixed(2)} USD)
                            {ord.customerEmail && (
                              <span className="text-slate-400"> · {ord.customerEmail}</span>
                            )}
                          </div>
                          {ord.status === 'pending' ? (
                            <button
                              type="button"
                              disabled={mintBusy}
                              onClick={() =>
                                handleMintVoucher({
                                  packId: ord.packId,
                                  tokens: ord.tokens,
                                  orderId: ord.id,
                                })
                              }
                              className="px-2.5 py-1 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold hover:bg-emerald-500/30"
                            >
                              Fulfill &amp; Mint Voucher
                            </button>
                          ) : (
                            <span className="font-mono text-[11px] text-emerald-300">
                              Fulfilled ({ord.fulfilledVoucherCode})
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Issued Vouchers */}
                  {adminVouchers.length > 0 && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                        Issued Urban Poacher Vouchers ({adminVouchers.length})
                      </h3>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {adminVouchers.slice(0, 12).map((v) => (
                          <div
                            key={v.id}
                            className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <code className="font-mono font-bold text-amber-300">{v.code}</code>
                              <span className="text-slate-300">
                                {v.tokens.toLocaleString()} UPC
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-[10px] font-bold uppercase ${
                                  v.redeemedAt ? 'text-slate-500' : 'text-emerald-300'
                                }`}
                              >
                                {v.redeemedAt ? 'Redeemed' : 'Active'}
                              </span>
                              {!v.redeemedAt && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(v.code, v.code)}
                                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center gap-1"
                                >
                                  {copiedKey === v.code ? (
                                    <Check className="w-3 h-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  Copy
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Storefront, Live AI Big Brain Parity & Monthly Free Usage Config */}
                  <form
                    onSubmit={handleSaveConfig}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3"
                  >
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                      Storefront, Live Big Brain Token Parity &amp; Monthly Free Usage Settings
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">
                          Monthly Free Big Brain Usage Allowed (1:1 Free Tokens)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={25000}
                          value={cfgFreeLimit}
                          onChange={(e) => setCfgFreeLimit(e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">
                          Live AI Big Brain USD / Token
                        </label>
                        <input
                          type="number"
                          min={0.001}
                          max={1}
                          step="0.0005"
                          value={cfgUsdPerToken}
                          onChange={(e) => setCfgUsdPerToken(e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono text-emerald-300"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">
                          External HTTPS Checkout URL
                        </label>
                        <input
                          type="url"
                          value={cfgCheckoutUrl}
                          onChange={(e) => setCfgCheckoutUrl(e.target.value)}
                          placeholder="https://pay.urbanpoacher.tech/..."
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">
                          Treasury Contact Email
                        </label>
                        <input
                          type="email"
                          value={cfgContactEmail}
                          onChange={(e) => setCfgContactEmail(e.target.value)}
                          placeholder="treasury@urbanpoacher.tech"
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={cfgBusy}
                      className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white transition-colors"
                    >
                      {cfgBusy ? 'Saving...' : 'Save Treasury & Parity Settings'}
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
