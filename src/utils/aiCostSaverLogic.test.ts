import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_BRAIN_TIER_SPECS,
  AiResponseCache,
  buildZeroCostGotchiReply,
  isDirectQuestionPrompt,
  isPlaceholderExplanation,
  normalizeAiBrainTier,
  normalizeAiCacheKey,
  normalizeHybridRoutingMode,
  resolveAiBrainTierConfig,
  UPGRADED_APEX_BRAIN_MODEL,
  UPGRADED_BIG_BRAIN_MODEL,
  ZERO_COST_ASSISTANT_MAX_OUTPUT_TOKENS,
  ZERO_COST_CLOUD_MODEL,
  ZERO_COST_CONVERT_MAX_OUTPUT_TOKENS,
} from './aiCostSaverLogic.ts';

test('AiResponseCache hits on identical normalized queries, respects TTL, and evicts oldest LRU entry', () => {
  const cache = new AiResponseCache<string>(8, 5000);
  const keyA = normalizeAiCacheKey(['assistant', 'Platygotchi', 'Auto', 'Check   Wireshark  filter']);
  const keySame = normalizeAiCacheKey(['assistant', 'platygotchi', 'auto', 'check wireshark filter']);
  assert.equal(keyA, keySame);

  cache.set(keyA, 'cached-reply-1', 1000);
  assert.equal(cache.get(keySame, 2000), 'cached-reply-1');
  assert.equal(cache.hits, 1);

  // Expired after TTL
  assert.equal(cache.get(keySame, 7000), null);

  // Fill beyond max capacity (8) and verify bounded size
  for (let i = 0; i < 12; i += 1) {
    cache.set(`k-${i}`, `val-${i}`, 10000 + i);
  }
  assert.equal(cache.size, 8);
  assert.equal(cache.get('k-0', 10050), null);
  assert.equal(cache.get('k-11', 10050), 'val-11');
});

test('Stock PlatyPiOS AI ($0) defaults to flash-lite minimal while Upgraded Big Brain unlocks Gemini 4 agents', () => {
  assert.equal(ZERO_COST_CLOUD_MODEL, 'gemini-3.5-flash-lite');
  assert.ok(ZERO_COST_ASSISTANT_MAX_OUTPUT_TOKENS <= 800);
  assert.ok(ZERO_COST_CONVERT_MAX_OUTPUT_TOKENS <= 1200);
  assert.equal(normalizeAiBrainTier(undefined), 'stock');
  assert.equal(normalizeAiBrainTier('upgraded'), 'upgraded');
  assert.equal(AI_BRAIN_TIER_SPECS.stock.defaultRoutingMode, 'local-only');
  assert.equal(AI_BRAIN_TIER_SPECS.upgraded.defaultRoutingMode, 'auto');

  const stockCfg = resolveAiBrainTierConfig({ tier: 'stock' });
  assert.equal(stockCfg.cloudModel, ZERO_COST_CLOUD_MODEL);
  assert.equal(stockCfg.thinkingMode, 'minimal');
  assert.equal(stockCfg.maxOutputTokens, ZERO_COST_ASSISTANT_MAX_OUTPUT_TOKENS);

  const upgradedStd = resolveAiBrainTierConfig({ tier: 'upgraded', bigFlagUsed: false });
  assert.equal(upgradedStd.cloudModel, UPGRADED_BIG_BRAIN_MODEL);
  assert.equal(upgradedStd.thinkingMode, 'low');

  const upgradedBig = resolveAiBrainTierConfig({ tier: 'upgraded', bigFlagUsed: true });
  assert.equal(upgradedBig.cloudModel, UPGRADED_APEX_BRAIN_MODEL);
  assert.equal(upgradedBig.thinkingMode, 'medium');
});

test('buildZeroCostGotchiReply answers domain questions for all 6 Gotchis with hardware, firmware, and software at $0', () => {
  const rf = buildZeroCostGotchiReply({
    prompt: 'How do I capture WPA3 beacons with Wireshark and my Alfa adapter?',
    companionId: 'platygotchi',
  });
  assert.equal(rf.companionId, 'platygotchi');
  assert.ok(rf.explanation.length > 80);

  const ble = buildZeroCostGotchiReply({
    prompt: 'How do I connect my Heltec T114 and sniff BLE GATT?',
    companionId: 'koalagotchi',
  });
  assert.equal(ble.companionId, 'koalagotchi');
  assert.ok(ble.code.includes('btmon'));

  const fw = buildZeroCostGotchiReply({
    prompt: 'How do I dump UART and extract SquashFS firmware with binwalk?',
    companionId: 'wombatgotchi',
  });
  assert.equal(fw.companionId, 'wombatgotchi');
  assert.ok(fw.code.includes('binwalk'));
  assert.ok(fw.code.includes('sha256sum'));

  const generic = buildZeroCostGotchiReply({
    prompt: 'What gear do you recommend for my lab?',
    companionId: 'dingogotchi',
  });
  assert.equal(generic.companionId, 'dingogotchi');
  assert.ok(generic.code.includes('Hardware / Tech Tools'));
  assert.ok(generic.code.includes('Firmware & Platforms'));
  assert.ok(generic.code.includes('Software & CLI Stack'));
  assert.ok(generic.explanation.includes('What gear do you recommend'));
  assert.equal(isPlaceholderExplanation(generic.explanation), false);
});

test('direct question helpers, placeholder checks, and routing normalization produce rich explanations across topics', () => {
  assert.equal(isDirectQuestionPrompt('Explain how DNS over HTTPS works?'), true);
  assert.equal(isDirectQuestionPrompt('What is ARP spoofing'), true);
  assert.equal(isDirectQuestionPrompt('tshark wlan filter'), false);

  assert.equal(isPlaceholderExplanation('Platygotchi Defensive Answer'), true);
  assert.equal(isPlaceholderExplanation('Defensive Answer'), true);
  assert.equal(isPlaceholderExplanation(''), true);
  assert.equal(
    isPlaceholderExplanation('DNS over HTTPS wraps DNS queries in TLS over TCP port 443.'),
    false
  );

  assert.equal(normalizeHybridRoutingMode('auto', 'local-only'), 'auto');
  assert.equal(normalizeHybridRoutingMode('cloud-heavy', 'local-only'), 'cloud-heavy');
  assert.equal(normalizeHybridRoutingMode('invalid', 'auto'), 'auto');

  const dohReply = buildZeroCostGotchiReply({
    prompt: 'Explain how DNS over HTTPS works and why defenders monitor it?',
    companionId: 'platygotchi',
  });
  assert.ok(dohReply.explanation.includes('RFC 8484'));
  assert.ok(dohReply.explanation.includes('443'));
  assert.ok(dohReply.explanation.length > 150);

  const arpReply = buildZeroCostGotchiReply({
    prompt: 'What is ARP spoofing and how does Dynamic ARP Inspection stop it?',
    companionId: 'gatorgotchi',
  });
  assert.ok(arpReply.explanation.includes('Dynamic ARP Inspection'));
  assert.ok(arpReply.explanation.includes('DHCP Snooping'));

  const biscuitReply = buildZeroCostGotchiReply({
    prompt: 'How does the Biscuit Pro wardriving board work with PlatyPi?',
    companionId: 'platygotchi',
  });
  assert.ok(biscuitReply.explanation.includes('Biscuit Pro'));
  assert.ok(biscuitReply.explanation.includes('WiGLE'));
});
