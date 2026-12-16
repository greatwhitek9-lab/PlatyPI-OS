import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInstallModelsPi5Sh,
  buildInstallModelsWinBat,
  computeTokensPerSecond,
  decideHybridRoute,
  detectHeavySynthesisNeed,
  detectSensitiveTargetData,
  GOTCHI_AI_ACTORS,
  HARDWARE_PROFILES,
  INSTALL_MODELS_PI5_SH,
  INSTALL_MODELS_WIN_BAT,
  LAUNCH_PI5_SH,
  LAUNCH_WIN_BAT,
  LITELLM_CONFIG_YAML,
  LOCAL_MODEL_TEST_PROFILES,
  LOCAL_MODEL_TEST_PROMPTS,
  PORTABLE_WIN_X64_TOOLS,
  routeCompanionActor,
  sanitizePromptForCloud,
  selectStandbyModelForHost,
  STANDBY_MODEL_SLOTS,
  validateLoopbackEndpoint,
  WIN_X64_PORTABLE_BINS_TXT,
} from './hybridRouterLogic';

test('detectSensitiveTargetData flags private RFC1918 IPs, MACs, internal hosts, and tokens', () => {
  const ipScan = detectSensitiveTargetData('Inspect firewall rules for 192.168.1.42');
  assert.equal(ipScan.isSensitive, true);
  assert.ok(ipScan.reasons.some((r) => r.includes('RFC1918')));

  const macScan = detectSensitiveTargetData('Check beacon from AA:BB:CC:DD:EE:FF on channel 6');
  assert.equal(macScan.isSensitive, true);
  assert.ok(macScan.reasons.some((r) => r.includes('MAC')));

  const hostScan = detectSensitiveTargetData('Audit host dc01.corp.internal');
  assert.equal(hostScan.isSensitive, true);

  const cleanScan = detectSensitiveTargetData('Explain WPA3 Protected Management Frames');
  assert.equal(cleanScan.isSensitive, false);
});

test('decideHybridRoute strictly forces sensitive target data to local llama.cpp and never leaks to cloud', () => {
  const localOnline = decideHybridRoute({
    prompt: 'Analyze capture for 10.0.0.25 and MAC 44:55:66:77:88:99',
    routingMode: 'cloud-heavy',
    localLlamaOnline: true,
    cloudConfigured: true,
    isOnline: true,
  });
  assert.equal(localOnline.destination, 'local-llama');
  assert.equal(localOnline.sensitiveDetected, true);
  assert.equal(localOnline.blockedCloudForPrivacy, true);

  // Even when local llama.cpp is offline, sensitive data must NOT leak to cloud
  const localOffline = decideHybridRoute({
    prompt: 'Inspect subnet 192.168.10.5',
    routingMode: 'auto',
    localLlamaOnline: false,
    cloudConfigured: true,
    isOnline: true,
  });
  assert.equal(localOffline.destination, 'offline-fallback');
  assert.equal(localOffline.blockedCloudForPrivacy, true);
});

test('--big escalation strips flag and sanitizes private IPs/MACs before routing to frontier cloud', () => {
  const san = sanitizePromptForCloud('--big Parse Nmap XML for 192.168.1.50 MAC AA:BB:CC:DD:EE:FF on srv01.corp.internal');
  assert.equal(san.redactionCount, 3);
  assert.equal(san.sanitized.includes('192.168.1.50'), false);
  assert.equal(san.sanitized.includes('AA:BB:CC:DD:EE:FF'), false);
  assert.equal(san.sanitized.includes('srv01.corp.internal'), false);
  assert.ok(san.sanitized.includes('[REDACTED_IP]'));
  assert.ok(san.sanitized.includes('[REDACTED_MAC]'));
  assert.ok(san.sanitized.includes('[REDACTED_HOST]'));

  const escalated = decideHybridRoute({
    prompt: '--big Build defensive audit summary for 10.0.0.8',
    routingMode: 'auto',
    localLlamaOnline: true,
    cloudConfigured: true,
    isOnline: true,
  });
  assert.equal(escalated.destination, 'frontier-cloud');
  assert.equal(escalated.bigFlagUsed, true);
  assert.equal(escalated.redactionCount, 1);
  assert.equal(escalated.sanitizedPrompt.includes('10.0.0.8'), false);
});

test('decideHybridRoute prioritizes $0 local AI in auto mode, falls back to flash-lite cloud when local is offline, and fails over offline', () => {
  const heavyLocalFirst = decideHybridRoute({
    prompt: 'Synthesize a multi-step JSON payload and Wireshark filter for defensive Wi-Fi hygiene auditing',
    routingMode: 'auto',
    localLlamaOnline: true,
    cloudConfigured: true,
    isOnline: true,
  });
  assert.equal(heavyLocalFirst.destination, 'local-llama');
  assert.equal(heavyLocalFirst.heavyDetected, true);

  const cloudWhenLocalOffline = decideHybridRoute({
    prompt: 'Synthesize a multi-step JSON payload and Wireshark filter for defensive Wi-Fi hygiene auditing',
    routingMode: 'auto',
    localLlamaOnline: false,
    cloudConfigured: true,
    isOnline: true,
  });
  assert.equal(cloudWhenLocalOffline.destination, 'frontier-cloud');

  const heavyOfflineFailover = decideHybridRoute({
    prompt: 'Synthesize a multi-step defensive playbook for incident response',
    routingMode: 'cloud-heavy',
    localLlamaOnline: true,
    cloudConfigured: true,
    isOnline: false,
  });
  assert.equal(heavyOfflineFailover.destination, 'local-llama');
  assert.ok(heavyOfflineFailover.reason.toLowerCase().includes('failed over'));

  const fastLocal = decideHybridRoute({
    prompt: 'What does port 443 stand for?',
    routingMode: 'auto',
    localLlamaOnline: true,
    cloudConfigured: true,
    isOnline: true,
  });
  assert.equal(fastLocal.destination, 'local-llama');
  assert.equal(detectHeavySynthesisNeed('What does port 443 stand for?').isHeavy, false);
});

test('hardware launcher scripts and portable /bin/win-x64 manifest enforce optimal Pi 5 & Windows Vulkan flags', () => {
  assert.equal(HARDWARE_PROFILES.length, 2);
  assert.ok(PORTABLE_WIN_X64_TOOLS.some((t) => t.binary === 'llama-server.exe'));

  // Pi 5 8GB launcher: -t 4, -c 4096, loopback 127.0.0.1:8080, --mlock NOT passed as CLI flag
  assert.ok(LAUNCH_PI5_SH.includes('-t 4'));
  assert.ok(LAUNCH_PI5_SH.includes('-c 4096'));
  assert.ok(LAUNCH_PI5_SH.includes('--host 127.0.0.1'));
  assert.equal(/^\s*--mlock\b/m.test(LAUNCH_PI5_SH), false);

  // Windows Vulkan launcher: -ngl 99, -c 16384, bin\win-x64\llama-server.exe
  assert.ok(LAUNCH_WIN_BAT.includes('-ngl 99'));
  assert.ok(LAUNCH_WIN_BAT.includes('-c 16384'));
  assert.ok(LAUNCH_WIN_BAT.includes('llama-server.exe'));
  assert.ok(WIN_X64_PORTABLE_BINS_TXT.includes('bin\\win-x64'));
});

test('dual-model standby vault selects edge-4b (Gemma 4 E4B) on Pi 5 ARM64 and gpu-14b (Qwen 3.5 27B/14B) on Windows', () => {
  assert.equal(STANDBY_MODEL_SLOTS.length, 2);
  assert.equal(STANDBY_MODEL_SLOTS[0].ramWhenDormantMb, 0);
  assert.equal(STANDBY_MODEL_SLOTS[1].ramWhenDormantMb, 0);

  const pi5Sel = selectStandbyModelForHost('linux', 'arm64');
  assert.equal(pi5Sel.recommendedSlot, 'edge-4b');
  assert.equal(pi5Sel.dormantSlot, 'gpu-14b');

  const winSel = selectStandbyModelForHost('win32', 'x64');
  assert.equal(winSel.recommendedSlot, 'gpu-14b');
  assert.equal(winSel.dormantSlot, 'edge-4b');

  // Default installers target Gemma 4 E4B + Qwen 3.5 27B
  assert.ok(INSTALL_MODELS_WIN_BAT.includes('gemma-4-E4B-it-Q4_K_M.gguf'));
  assert.ok(INSTALL_MODELS_WIN_BAT.includes('Qwen3.5-27B-Q4_K_M.gguf'));
  assert.ok(INSTALL_MODELS_PI5_SH.includes('gemma-4-E4B-it-Q4_K_M.gguf'));
  assert.ok(INSTALL_MODELS_PI5_SH.includes('Qwen3.5-27B-Q4_K_M.gguf'));

  // 14B portable GPU tier builder swaps GPU model cleanly
  const win14b = buildInstallModelsWinBat('14b');
  const pi14b = buildInstallModelsPi5Sh('14b');
  assert.ok(win14b.includes('Qwen3-14B-Q4_K_M.gguf'));
  assert.ok(pi14b.includes('Qwen3-14B-Q4_K_M.gguf'));

  // Local test bench profiles & tokens/sec calculation
  assert.equal(LOCAL_MODEL_TEST_PROFILES.length, 3);
  assert.ok(LOCAL_MODEL_TEST_PROMPTS.length >= 4);
  assert.equal(computeTokensPerSecond(120, 4000), 30.0);
  assert.equal(computeTokensPerSecond(0, 4000), null);
});

test('routeCompanionActor casts all 6 specialized Gotchi AI actors accurately', () => {
  assert.equal(Object.keys(GOTCHI_AI_ACTORS).length, 6);

  const bleCast = routeCompanionActor('Decode Bluetooth GATT UUID 0x2A19 battery level', 'platygotchi', true);
  assert.equal(bleCast.actorId, 'koalagotchi');
  assert.equal(bleCast.autoSwitched, true);

  const defCast = routeCompanionActor('Generate a JSON payload to audit Windows Firewall hardening', 'platygotchi', true);
  assert.equal(defCast.actorId, 'gatorgotchi');
  assert.equal(defCast.autoSwitched, true);

  const rfCast = routeCompanionActor('Build a Wireshark display filter for Wi-Fi beacons and DNS', 'gatorgotchi', true);
  assert.equal(rfCast.actorId, 'platygotchi');
  assert.equal(rfCast.autoSwitched, true);

  const osintCast = routeCompanionActor('Audit DMARC, RDAP, and ASN OSINT recon exposure', 'platygotchi', true);
  assert.equal(osintCast.actorId, 'dingogotchi');
  assert.equal(osintCast.autoSwitched, true);

  const appSecCast = routeCompanionActor('Check OWASP HTTP headers, CSP, and HSTS for API security', 'platygotchi', true);
  assert.equal(appSecCast.actorId, 'echidnagotchi');
  assert.equal(appSecCast.autoSwitched, true);

  const dfirCast = routeCompanionActor('Inspect UART firmware magic bytes and DFIR timeline forensics', 'platygotchi', true);
  assert.equal(dfirCast.actorId, 'wombatgotchi');
  assert.equal(dfirCast.autoSwitched, true);

  const pinned = routeCompanionActor('Decode Bluetooth GATT UUID 0x2A19', 'gatorgotchi', false);
  assert.equal(pinned.actorId, 'gatorgotchi');
  assert.equal(pinned.autoSwitched, false);
});

test('validateLoopbackEndpoint strictly restricts local endpoints to loopback http addresses', () => {
  assert.equal(validateLoopbackEndpoint('http://127.0.0.1:8080', 'http://127.0.0.1:8080'), 'http://127.0.0.1:8080');
  assert.equal(validateLoopbackEndpoint('http://localhost:4000/', 'http://127.0.0.1:4000'), 'http://localhost:4000');
  assert.equal(validateLoopbackEndpoint('http://169.254.169.254/latest/meta-data', 'http://127.0.0.1:8080'), 'http://127.0.0.1:8080');
  assert.equal(validateLoopbackEndpoint('https://evil.example.com:8080', 'http://127.0.0.1:8080'), 'http://127.0.0.1:8080');
  assert.ok(LITELLM_CONFIG_YAML.includes('127.0.0.1:8080'));
  assert.ok(LITELLM_CONFIG_YAML.includes('os.environ/GEMINI_API_KEY'));
});
