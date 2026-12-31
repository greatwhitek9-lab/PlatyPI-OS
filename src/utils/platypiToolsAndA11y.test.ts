import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOfflineToolsCatalogFallback,
  collectUniqueProbeBinaries,
  countEnabledPermissions,
  countToolsByWindowsSupport,
  createFullToolAccessPolicy,
  evaluateToolPermissionReadiness,
  filterPlatyPiTools,
  formatToolOsRepoLabel,
  getToolWindowsSupport,
  isFullToolAccessEnabled,
  normalizePlatyPiToolsCatalogResponse,
  PLATYPI_KEYBOARD_SHORTCUTS,
  PLATYPI_TOOL_CATALOG,
  WINDOWS_TOOL_SUPPORT_BY_ID,
  type PlatyPiWorkspaceTabId,
} from './platypiToolsAndA11y';
import { CROSS_OS_SECURITY_TOOLS } from './kaliTerminalEngine';
import {
  DEFAULT_A11Y_PREFERENCES,
  DEFAULT_PERMISSION_POLICY,
  normalizeAccessibilityPreferences,
} from './securityPermissionsLogic';

describe('PlatyPiOS All-Tools Catalog & Complete Kali Linux Coverage', () => {
  it('covers every single PlatyPiOS workspace tab with unique tool IDs', () => {
    const allTabs: PlatyPiWorkspaceTabId[] = [
      'studio',
      'radar',
      'captures',
      'ble-audio',
      'defense',
      'arena',
      'tutorials',
      'terminal',
      'tor',
      'drivers',
      'assistant',
      'api-keys',
      'flash-drive',
      'control-center',
      'guide',
    ];

    const ids = new Set<string>();
    const coveredTabs = new Set<PlatyPiWorkspaceTabId>();
    for (const tool of PLATYPI_TOOL_CATALOG) {
      assert.equal(ids.has(tool.id), false, `Duplicate tool id: ${tool.id}`);
      ids.add(tool.id);
      coveredTabs.add(tool.tabId);
    }

    for (const tab of allTabs) {
      assert.equal(coveredTabs.has(tab), true, `Missing tool coverage for workspace tab: ${tab}`);
    }
    assert.ok(PLATYPI_TOOL_CATALOG.length >= 40, 'Catalog should include full PlatyPiOS + Kali Linux suite');
    assert.ok(PLATYPI_KEYBOARD_SHORTCUTS.length >= 6, 'Keyboard shortcut directory should be populated');
  });

  it('wraps every major Kali Linux suite in PlatyPi-themed titles and keeps them searchable by both names', () => {
    const requiredKaliLookups: Array<[string, string]> = [
      ['sqlmap', 'Billabong Query-Probe'],
      ['nikto', 'Echidna Quill-Scanner'],
      ['gobuster', 'Platypus Burrow-Fuzzer'],
      ['theharvester', 'Dingo Scent-Trail'],
      ['hydra', 'Dingo Lock-Breaker'],
      ['seclists', 'Outback Lexicon-Forge'],
      ['metasploit', 'Platypus Venom-Console'],
      ['bloodhound', 'Wombat Domain-Mapper'],
      ['kismet', 'Platypus Air-Prowler'],
      ['bettercap', 'Koala Stealth-Mask'],
      ['ghidra', 'Wombat Relic-Decompiler'],
      ['binwalk', 'Wombat Firmware-Cracker'],
      ['apktool', 'Platypus APK-Dissector'],
      ['flashrom', 'Wombat Silicon-Probe'],
      ['volatility', 'Dingo Relic-Forensics'],
      ['exiftool', 'Echidna Artifact-Sifter'],
      ['suricata', 'Gator Sentinel-IDS'],
      ['cherrytree', 'Outback Field-Dossier'],
    ];

    for (const [kaliQuery, expectedPlatyTitle] of requiredKaliLookups) {
      const byKali = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, kaliQuery, 'All');
      assert.ok(
        byKali.some((t) => t.name === expectedPlatyTitle && Boolean(t.kaliEquivalent)),
        `Expected Kali lookup "${kaliQuery}" to match PlatyPi tool "${expectedPlatyTitle}"`
      );
      const byPlaty = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, expectedPlatyTitle, 'All');
      assert.ok(
        byPlaty.some((t) => t.name === expectedPlatyTitle),
        `Expected PlatyPi title lookup "${expectedPlatyTitle}" to match`
      );
    }

    const crossIds = new Set<string>();
    for (const t of CROSS_OS_SECURITY_TOOLS) {
      assert.equal(crossIds.has(t.id), false, `Duplicate CROSS_OS_SECURITY_TOOLS id: ${t.id}`);
      crossIds.add(t.id);
      assert.ok(t.kaliEquivalent.length > 0, `Missing kaliEquivalent on ${t.id}`);
    }
    assert.ok(CROSS_OS_SECURITY_TOOLS.length >= 28, 'Kali CLI bridge should expose full PlatyPi-themed Kali arsenal');
  });

  it('collects only safe allowlisted binary names for OS probing', () => {
    const binaries = collectUniqueProbeBinaries();
    assert.ok(binaries.includes('tshark'));
    assert.ok(binaries.includes('hashcat'));
    assert.ok(binaries.includes('tor'));
    assert.ok(binaries.includes('sqlmap'));
    assert.ok(binaries.includes('ghidra'));
    assert.ok(binaries.includes('exiftool'));
    for (const bin of binaries) {
      assert.match(bin, /^[a-zA-Z0-9._-]+$/);
    }
  });
});

describe('Full Tool Access & Permission Readiness', () => {
  it('unlocks all 6 capabilities and makes every tool ready when full access is enabled', () => {
    const defaultCounts = countEnabledPermissions(DEFAULT_PERMISSION_POLICY);
    assert.equal(defaultCounts.total, 6);
    assert.equal(defaultCounts.enabled, 3);
    assert.equal(isFullToolAccessEnabled(DEFAULT_PERMISSION_POLICY, false), false);

    const fullPolicy = createFullToolAccessPolicy(true);
    const fullCounts = countEnabledPermissions(fullPolicy);
    assert.equal(fullCounts.enabled, 6);
    assert.equal(isFullToolAccessEnabled(fullPolicy, false), true);
    assert.equal(isFullToolAccessEnabled(fullPolicy, true), false);

    for (const tool of PLATYPI_TOOL_CATALOG) {
      const readiness = evaluateToolPermissionReadiness(tool, fullPolicy, false);
      assert.equal(readiness.ready, true, `Expected ${tool.id} to be ready under full access`);
      assert.equal(readiness.missingPermissions.length, 0);
    }
  });

  it('flags elevated tools when Safe Mode is active or permissions are disabled', () => {
    const kaliTool = PLATYPI_TOOL_CATALOG.find((t) => t.id === 'kali-cli-terminal');
    assert.ok(kaliTool);

    const underDefault = evaluateToolPermissionReadiness(kaliTool, DEFAULT_PERMISSION_POLICY, false);
    assert.equal(underDefault.ready, false);
    assert.ok(underDefault.missingPermissions.includes('scriptExecution'));
    assert.ok(underDefault.missingPermissions.includes('externalToolLaunches'));

    const underSafeMode = evaluateToolPermissionReadiness(
      kaliTool,
      createFullToolAccessPolicy(true),
      true
    );
    assert.equal(underSafeMode.ready, false);
    assert.equal(underSafeMode.blockedBySafeMode, true);
  });
});

describe('Tool Launcher Filtering & Accessibility Normalization', () => {
  it('filters tools cleanly by binary name, keyword, and category', () => {
    const hashcatHits = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, 'hashcat', 'All');
    assert.ok(hashcatHits.some((t) => t.id === 'hashcat-john-exporter'));

    const rfOnly = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'RF & Wireless');
    assert.ok(rfOnly.length >= 4);
    assert.ok(rfOnly.every((t) => t.category === 'RF & Wireless'));

    const forensicsOnly = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'Forensics & Reverse');
    assert.ok(forensicsOnly.length >= 5);
    assert.ok(forensicsOnly.every((t) => t.category === 'Forensics & Reverse'));

    const torInDefense = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, 'onion', 'Defense & Privacy');
    assert.ok(torInDefense.some((t) => t.id === 'tor-privacy-router'));
    assert.ok(torInDefense.some((t) => t.id === 'parrot-anon-drop-vault'));
  });

  it('filters Parrot OS and Kali Linux wrapped suites cleanly via osRepoFilter', () => {
    const parrotTools = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'All', 'parrot');
    assert.ok(parrotTools.some((t) => t.name === 'Koala Sand-Vault'));
    assert.ok(parrotTools.some((t) => t.name === 'Gator Drop-Vault'));
    assert.ok(parrotTools.some((t) => t.name === 'Dingo Air-Matrix'));
    assert.ok(parrotTools.some((t) => t.name === 'Gator Onion-Shield'));

    const firejailHits = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, 'firejail', 'All', 'parrot');
    assert.equal(firejailHits.length, 1);
    assert.equal(firejailHits[0].id, 'parrot-sandbox-koala-vault');

    const kaliTools = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'All', 'kali');
    assert.ok(kaliTools.some((t) => t.id === 'kali-exploit-venom-console'));
    assert.equal(kaliTools.some((t) => t.id === 'parrot-sandbox-koala-vault'), false);
  });

  it('classifies every catalog tool honestly for Windows compatibility and filters accurately', () => {
    for (const tool of PLATYPI_TOOL_CATALOG) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(WINDOWS_TOOL_SUPPORT_BY_ID, tool.id),
        `Missing explicit Windows compatibility mapping for tool: ${tool.id}`
      );
      const support = getToolWindowsSupport(tool);
      assert.ok(['native', 'windows-only', 'wsl-or-pi5', 'linux-only'].includes(support.tier));
      assert.ok(support.note.length >= 12, `Expected concise Windows note for ${tool.id}`);
    }

    const counts = countToolsByWindowsSupport(PLATYPI_TOOL_CATALOG);
    assert.equal(counts.all, PLATYPI_TOOL_CATALOG.length);
    assert.equal(counts.worksOnWindows, counts.native + counts.windowsOnly);
    assert.equal(
      counts.native + counts.windowsOnly + counts.wslOrPi5 + counts.linuxOnly,
      PLATYPI_TOOL_CATALOG.length
    );
    assert.ok(counts.native >= 20);
    assert.ok(counts.windowsOnly >= 10, 'Catalog should include dedicated Windows-only tools and hardware drivers');
    assert.ok(counts.wslOrPi5 >= 10);
    assert.ok(counts.linuxOnly >= 5);

    // "Works on Windows" ('native') includes both cross-platform native AND Windows-only tools/drivers
    const worksOnWin = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'All', 'all', 'native');
    assert.equal(worksOnWin.length, counts.worksOnWindows);
    assert.ok(worksOnWin.some((t) => t.id === 'wireshark-tshark-bridge'));
    assert.ok(worksOnWin.some((t) => t.id === 'network-scanner-audit'));
    assert.ok(worksOnWin.some((t) => t.id === 'kali-web-gator-proxy'));
    assert.ok(worksOnWin.some((t) => t.id === 'win-sysinternals-suite'));
    assert.ok(worksOnWin.some((t) => t.id === 'win-driver-npcap-capture'));
    assert.ok(worksOnWin.some((t) => t.id === 'win-driver-zadig-winusb'));
    assert.ok(worksOnWin.some((t) => t.id === 'wifit3-native-windows'));
    assert.ok(
      filterPlatyPiTools(PLATYPI_TOOL_CATALOG, 'wifite3', 'All', 'all', 'native').some(
        (t) => t.id === 'wifit3-native-windows'
      )
    );
    const wifit3Cli = CROSS_OS_SECURITY_TOOLS.find((t) => t.id === 'wifit3');
    assert.ok(wifit3Cli, 'CROSS_OS_SECURITY_TOOLS should include wifit3');
    assert.ok(wifit3Cli.osAvailability.includes('windows'));
    assert.equal(wifit3Cli.windowsBin, 'wifit3-windows-x64.exe');
    assert.equal(wifit3Cli.windowsCommandExample, 'wifit3-windows-x64.exe --help');
    // Must NOT falsely include Linux-only tools
    assert.equal(worksOnWin.some((t) => t.id === 'parrot-sandbox-koala-vault'), false);
    assert.equal(worksOnWin.some((t) => t.id === 'parrot-airgeddon-prowler'), false);
    assert.equal(worksOnWin.some((t) => t.id === 'kali-wifi-air-prowler'), false);
    assert.equal(worksOnWin.some((t) => t.id === 'hardware-driver-manager'), false);
    assert.equal(worksOnWin.some((t) => t.id === 'pi5-standalone-executable-kit'), false);

    // "Windows Only" filter returns strictly windows-only tools and hardware drivers
    const winOnly = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'All', 'all', 'windows-only');
    assert.equal(winOnly.length, counts.windowsOnly);
    assert.ok(winOnly.every((t) => getToolWindowsSupport(t).tier === 'windows-only'));
    assert.ok(winOnly.some((t) => t.id === 'win-sysinternals-suite'));
    assert.ok(winOnly.some((t) => t.id === 'win-defender-powershell-hardening'));
    assert.ok(winOnly.some((t) => t.id === 'win-usbipd-wsl-bridge'));
    assert.ok(winOnly.some((t) => t.id === 'win-driver-usb-serial-pack'));
    assert.ok(winOnly.some((t) => t.id === 'win-driver-wifi-ndis-pack'));

    // osRepoFilter === 'windows' matches Windows OS repo cleanly and excludes kali-or-parrot
    const winRepo = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'All', 'windows');
    assert.equal(winRepo.length, counts.windowsOnly);
    const kpRepo = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'All', 'kali-or-parrot');
    assert.equal(kpRepo.some((t) => t.id === 'win-sysinternals-suite'), false);
    assert.equal(kpRepo.some((t) => t.id === 'stryker-core-engine'), false);

    // osRepoFilter === 'stryker-oss' returns all 18 StrykerOSS Android tools (zalexdev/strykerapp) and companion repos
    const strykerRepo = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'All', 'stryker-oss');
    assert.equal(strykerRepo.length, 18);
    assert.ok(strykerRepo.some((t) => t.id === 'stryker-core-engine'));
    assert.ok(strykerRepo.some((t) => t.id === 'stryker-whisperpair-audit'));
    assert.ok(strykerRepo.some((t) => t.id === 'stryker-monitorer'));
    assert.ok(strykerRepo.some((t) => t.id === 'stryker-simpleusb'));
    assert.ok(strykerRepo.some((t) => t.id === 'stryker-megacut'));
    assert.equal(formatToolOsRepoLabel('stryker-oss'), 'StrykerOSS (Android)');

    // osRepoFilter === 'android' returns dedicated Android OS companion & mobile tools
    const androidRepo = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'All', 'android');
    assert.equal(androidRepo.length, 10);
    assert.ok(androidRepo.some((t) => t.id === 'android-termux-shell'));
    assert.ok(androidRepo.some((t) => t.id === 'android-termux-usb'));
    assert.ok(androidRepo.some((t) => t.id === 'android-adb-wireless'));
    assert.ok(androidRepo.some((t) => t.id === 'android-pcapdroid'));
    assert.equal(kpRepo.some((t) => t.id === 'android-termux-shell'), false);
    assert.equal(formatToolOsRepoLabel('android'), 'Android OS');

    const wslOrPi5 = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'All', 'all', 'wsl-or-pi5');
    assert.equal(wslOrPi5.length, counts.wslOrPi5);
    assert.ok(wslOrPi5.some((t) => t.id === 'kali-pass-dingo-lockbreaker'));
    assert.ok(wslOrPi5.some((t) => t.id === 'tor-privacy-router'));

    const linuxOnly = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'All', 'all', 'linux-only');
    assert.equal(linuxOnly.length, counts.linuxOnly);
    assert.ok(linuxOnly.some((t) => t.id === 'parrot-sandbox-koala-vault'));
    assert.ok(linuxOnly.some((t) => t.id === 'parrot-airgeddon-prowler'));

    // Combined filters: Parrot + Works on Windows
    const parrotWin = filterPlatyPiTools(PLATYPI_TOOL_CATALOG, '', 'All', 'parrot', 'native');
    assert.ok(
      parrotWin.every((t) => {
        const tier = getToolWindowsSupport(t).tier;
        return tier === 'native' || tier === 'windows-only';
      })
    );
    assert.equal(parrotWin.some((t) => t.id === 'parrot-sandbox-koala-vault'), false);
  });

  it('normalizes legacy and partial accessibility preferences safely', () => {
    const fromLegacy = normalizeAccessibilityPreferences({
      highContrast: true,
      largeTouch: true,
    });
    assert.equal(fromLegacy.highContrast, true);
    assert.equal(fromLegacy.largeTouch, true);
    assert.equal(fromLegacy.textScale, 'normal');
    assert.equal(fromLegacy.screenReaderAnnouncements, true);
    assert.equal(fromLegacy.strongFocus, false);

    const invalidScale = normalizeAccessibilityPreferences({
      // @ts-expect-error testing runtime guard for corrupted localStorage values
      textScale: 'giant',
      readableSpacing: true,
      strongFocus: true,
    });
    assert.equal(invalidScale.textScale, DEFAULT_A11Y_PREFERENCES.textScale);
    assert.equal(invalidScale.readableSpacing, true);
    assert.equal(invalidScale.strongFocus, true);
  });

  it('rejects offline error payloads lacking summary and normalizes partial or offline tool catalog payloads cleanly', () => {
    assert.equal(
      normalizePlatyPiToolsCatalogResponse({
        ok: false,
        offline: true,
        error: 'Offline APK mode',
      }),
      null
    );
    assert.equal(normalizePlatyPiToolsCatalogResponse({ summary: null }), null);
    assert.equal(normalizePlatyPiToolsCatalogResponse(null), null);

    const normalizedPartial = normalizePlatyPiToolsCatalogResponse({
      platform: 'linux',
      arch: 'arm64',
      summary: { binariesDetected: 4, binariesChecked: 20 },
    });
    assert.ok(normalizedPartial);
    assert.equal(normalizedPartial.summary.binariesDetected, 4);
    assert.equal(normalizedPartial.summary.binariesChecked, 20);
    assert.deepEqual(normalizedPartial.toolStatus, {});

    const fallback = buildOfflineToolsCatalogFallback('android', 'arm64');
    assert.equal(fallback.platform, 'android');
    assert.equal(fallback.summary.totalTools, PLATYPI_TOOL_CATALOG.length);
    assert.equal(fallback.summary.binariesDetected, 0);
    assert.ok(fallback.summary.binariesChecked > 0);
    assert.equal(fallback.toolStatus[PLATYPI_TOOL_CATALOG[0].id]?.toolId, PLATYPI_TOOL_CATALOG[0].id);
  });
});
