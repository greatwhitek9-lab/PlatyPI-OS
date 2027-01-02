import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import https from 'node:https';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import dns from 'node:dns/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildPi5SshCommand,
  buildPi5WebUrl,
  clampPort,
  inferPi5Transport,
  isAllowedPi5LinkHost,
  resolveHostLinkTargetKind,
  sanitizeSshUsername,
  type HostLinkTargetKind,
} from './src/utils/pi5SshLinkEngine.ts';
import {
  generateClientSshConfig,
  normalizePi5SshRemoteConfig,
  type Pi5SshRemoteConfig,
} from './src/utils/pi5StandaloneOsAssets.ts';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { containsRestrictedOffensiveIntent, parseWorkspaceBackup } from './src/utils/workbenchLogic.ts';
import {
  MAX_CLOUD_SYNC_PAYLOAD_BYTES,
  sanitizeSyncDeviceLabel,
  summarizeCloudSnapshot,
  validateCloudSyncCode,
} from './src/utils/cloudSyncEngine.ts';
import {
  formatCompanionIntelligenceSystemAugment,
  isDefensiveCyberEducationQuery,
  type CompanionIntelligenceContextPayload,
} from './src/utils/cyberBondEngine.ts';
import { scanScriptSafety } from './src/utils/scriptStudioLogic.ts';
import { diagnoseHostMissingDrivers, WIFI_DRIVER_CATALOG } from './src/utils/wifiAdapterLogic.ts';
import { classifyGeminiUpstreamError, withGeminiRetry } from './src/utils/geminiErrorLogic.ts';
import type { DetectedOsAdapter, SensorSourceId } from './src/utils/sensorFusionEngine.ts';
import {
  isExternalUsbAdapter,
  parseAdbDevicesOutput,
  parseStrykerPackageInfo,
} from './src/utils/strykerBridgeEngine.ts';
import {
  buildNetHunterAutonomousPlan,
  findAllowlistedNetHunterTool,
  NETHUNTER_ALL_BINARIES,
  NETHUNTER_CHROOT_CANDIDATES,
  parseNetHunterChrootOutput,
  parseNetHunterPackagesOutput,
  parseNetHunterToolProbeOutput,
  type NetHunterMissionId,
  type NetHunterMode,
  type NetHunterStatus,
} from './src/utils/nethunterEngine.ts';
import {
  buildUbertoothArgv,
  parseUbertoothBtleOutput,
  parseUbertoothRxOutput,
  parseUbertoothSpecanOutput,
  parseUbertoothUtilOutput,
  type UbertoothActionMode,
} from './src/utils/ubertoothEngine.ts';
import {
  BISCUIT_HOST_SERIAL_CANDIDATES,
  buildBiscuitSerialCommand,
  parseBiscuitTelemetryStream,
  validateBiscuitSerialPortPath,
  type BiscuitSerialCommand,
} from './src/utils/biscuitWardriverEngine.ts';
import {
  buildGithubToolSearchQuery,
  CURATED_GITHUB_TOOL_REPOS,
  inferCategoryFromGithubRepo,
  isRelevantSecurityToolRepo,
  mergeLiveAndCuratedGithubRepos,
  searchCuratedGithubRepos,
  type GithubSecurityToolRepo,
  type GithubToolCategory,
} from './src/utils/githubToolsEngine.ts';
import {
  buildRpiImagerManifestJson,
  PLATYPI_RPI_IMAGER_MANIFEST_FILENAME,
  PLATYPI_RPI_SD_KIT_FILENAME,
} from './src/utils/rpiSdImageBuilder.ts';
import {
  buildPi5DirectFlashImageSync,
  buildPi5DirectImagerRepoJson,
  generateZeroPiOsStandaloneBakerSh,
  type BuiltPi5DirectImage,
} from './src/utils/pi5DirectImageBuilder.ts';
import {
  collectAllHardwareDriverAssets,
  collectAllPi5StandaloneToolPackages,
  PLATYPI_SAFE_BOOT_AUTOLOAD_MODULES,
} from './src/utils/pi5FullStandaloneOsAssets.ts';
import {
  buildLinuxBootableUsbImageSync,
  buildLinuxUnifiedRunnerSh,
  buildLinuxUsbKitZipSync,
} from './src/utils/linuxUsbImageBuilder.ts';
import {
  DEFAULT_LINUX_USB_CONFIG,
  generateLinuxWriteUsbSh,
  normalizeLinuxUsbConfig,
  SUPPORTED_HOST_SYSTEMS,
  validateLinuxUsbConfig,
  type LinuxUsbBuildConfig,
} from './src/utils/linuxUsbImageLogic.ts';
import {
  buildOsDesktopBootConfigPayload,
  normalizeDesktopSecurityConfig,
  type DesktopSecurityConfig,
} from './src/utils/desktopBootSecurity.ts';
import {
  buildWindowsUsbKitZipSync,
  buildWindowsWritableUsbImageSync,
} from './src/utils/windowsUsbImageBuilder.ts';
import {
  DEFAULT_WINDOWS_USB_CONFIG,
  generateWindowsLiveLauncherBat,
  generateWindowsWriteUsbPs1,
  normalizeWindowsUsbConfig,
  validateWindowsUsbConfig,
  type WindowsUsbBuildConfig,
} from './src/utils/windowsUsbImageLogic.ts';
import { MANUAL_FILENAME } from './src/utils/userManualContent.ts';
import { buildUserManualPdfBuffer } from './src/utils/userManualPdfBuilder.ts';
import {
  analyzeLiveHttpPosture,
  isBlockedIpAddress,
  parseSecurityTxt,
  sanitizeSetCookieHeader,
  validateLiveTargetUrl,
  type LiveHttpSnapshot,
  type LiveSecurityTxtSummary,
} from './src/utils/bugBountyLiveCheck.ts';
import {
  calculateCidrTopology,
  classifyGotchiToolKind,
  resolveSafeProbeBinary,
  type GotchiLiveToolExecutionResult,
} from './src/utils/gotchiLiveExecutor.ts';
import {
  type AiUsageEventSummary,
  type AiWalletBalanceState,
  applyAiCoinCharge,
  calculateBigAiCoinCost,
  clampMonthlyLimit,
  DEFAULT_MONTHLY_FREE_BIG_BRAIN_USAGE,
  DEFAULT_MONTHLY_FREE_COINS,
  evaluateAiQuota,
  getCurrentMonthKey,
  HEAVY_CLOUD_AI_COIN_COST,
  type PublicAiWalletSnapshot,
  redeemVoucherFromList,
  rolloverWalletMonth,
  sanitizeCheckoutUrl,
  sanitizeEmailAddress,
  STANDARD_CLOUD_AI_COIN_COST,
  syncFreeMonthlyTokensWithBigBrainAllowance,
  type TokenOrderRequest,
  URBAN_POACHER_TOKEN_PACKS,
  type VoucherRecord,
} from './src/utils/aiCoinWalletLogic.ts';
import {
  type BigBrainBillRecord,
  type CashOutPayoutMethodId,
  type EasyPurchaseMethodId,
  type HardwareProductId,
  type LiveAiBigBrainRate,
  buildLiveAiBigBrainRate,
  buildZeroOverdraftPauseEstimate,
  containsSensitiveRawPaymentNumber,
  DEFAULT_AI_BIG_BRAIN_USD_PER_TOKEN,
  EASY_PURCHASE_METHODS,
  evaluateBigBrainBillSettlement,
  evaluateCashOutRequest,
  formatUsdFromCents,
  HARDWARE_STORE_CATALOG,
  normalizeAiBigBrainUsdPerToken,
  quoteHardwareOrder,
  upcToUsdCentsAtRate,
  URBAN_POACHER_LEGAL_PILLARS,
  usdCentsToUpcAtRate,
} from './src/utils/urbanPoacherStoreLogic.ts';
import {
  appendLedgerEntry,
  formatLedgerAsCsv,
  MAX_COIN_TRANSFER,
  MIN_COIN_TRANSFER,
  POACHER_COIN_AGENTS,
  POACHER_COINS_PER_USD,
  type PoacherEscrowStatus,
  type PoacherGoodsCategory,
  type PoacherLedgerEntry,
  type PoacherLedgerEntryInput,
  quotePoacherCoinsToUsd,
  quoteUsdToPoacherCoins,
  resolveEffectiveEscrowStatus,
  sanitizeLedgerText,
  summarizeLedgerTotals,
  verifyLedgerChain,
  verifySingleReceipt,
} from './src/utils/poacherCoinLedgerLogic.ts';
import {
  addOrUpdateRoomPlayer,
  addRoomChatMessage,
  applyHostBeaconHeartbeat,
  type ArenaMode,
  buildRoomDirectorySummary,
  clampTeamSize,
  createCyberRangeRoom,
  type CyberTeam,
  disconnectRoomPlayer,
  executeRangeAction,
  type PlayerOsPlatform,
  projectRoomForPlayer,
  RANGE_SCENARIOS,
  type RangeActionType,
  type RangeScenarioId,
  registerRealBlueMachine,
  type ServerCyberRangeRoom,
  startRangeMatch,
  submitRealMachineFlagCapture,
  tickRangeMatchSecond,
} from './src/utils/cyberRangeEngine.ts';
import {
  buildPlatyPiIcoBytes,
  buildZipArchive,
  PLATYPI_LAUNCHER_CS,
  PLATYPI_LINUX_DESKTOP,
  SETUP_PLATYPI_BAT,
  START_PLATYPI_LINUX_SH,
  START_PLATYPI_MACOS_COMMAND,
  toWindowsCrlf,
  USB_QUICKSTART_TXT,
  type ZipInputEntry,
} from './src/utils/zipBuilder.ts';
import type { CodeLanguageId } from './src/utils/kaliTerminalEngine.ts';
import {
  executeKaliCliCommand,
  executeSandboxCode,
  getSessionSnapshot,
  readWorkspaceFile,
  saveWorkspaceFile,
} from './src/utils/kaliSandboxServer.ts';
import {
  buildOfflineDefensiveSandboxScript,
  buildSafeSlugFilename,
  validateNaturalLanguageDefensiveGoal,
  verifyGeneratedSandboxScriptSafety,
} from './src/utils/nlSandboxCommandLogic.ts';
import type { TorBrowseMode, TorSecurityLevel } from './src/utils/torBrowserEngine.ts';
import { browseViaPlatyPiTor, probeTorDaemonStatus } from './src/utils/torProxyServer.ts';
import {
  diagnoseDetectedHardwareLines,
  EXTERNAL_ADAPTER_DRIVERS,
  lookupExternalAdapterDrivers,
  type AdapterCategory,
  type TargetOsId,
} from './src/utils/driverManagerEngine.ts';
import {
  probeHostHardwareAndDrivers,
  verifyAndInstallDriverOnHost,
} from './src/utils/driverManagerServer.ts';
import { HARDWARE_SETUP_PROFILES } from './src/utils/hardwareAutoSetupEngine.ts';
import {
  detectAndConfigureHardwareItem,
  listHostWirelessInterfaces,
  scanAllHostAttachedHardware,
  switchHostWifiInterfaceMode,
  tuneWifiChannelOnHost,
} from './src/utils/hardwareAutoSetupServer.ts';
import {
  buildStoredCaptureZipBundle,
  deleteStoredCapture,
  getCapturesBaseDir,
  getCapturesFolderStats,
  listStoredCaptures,
  readCapturesSettings,
  reexportAllStoredCaptures,
  reexportStoredCapture,
  renameStoredCapture,
  resolveConfinedCapturePath,
  saveCaptureWithConfiguredExports,
  writeCapturesSettings,
} from './src/utils/capturesStoreServer.ts';
import {
  PENTEST_EXPORT_FORMAT_CATALOG,
  validateCaptureExportSettingsInput,
} from './src/utils/capturesFolderEngine.ts';
import type { HardwareCategoryId } from './src/utils/hardwareInventoryEngine.ts';
import {
  ANDROID_APK_README_TXT,
  type AndroidBackendMode,
  BUILD_APK_BAT,
  BUILD_APK_SH,
  buildBubblewrapTwaManifest,
  buildCapacitorConfigJson,
  buildCapacitorPackageJson,
  DEFAULT_ANDROID_SHARED_URL,
  GITHUB_ACTIONS_BUILD_APK_YML,
  normalizeAndroidServerUrl,
  TERMUX_ANDROID_START_SH,
} from './src/utils/androidPackagingLogic.ts';
import {
  buildSingleFileOsInstaller,
  normalizeInstallerOs,
} from './src/utils/singleFileInstallerLogic.ts';
import {
  buildWindowsBatchLauncher,
  buildWindowsElectronWrapperFiles,
  buildWindowsInstallScript,
  buildWindowsNativeLauncherScript,
  buildWindowsReadmeMarkdown,
  buildWindowsUninstallScript,
  normalizeWindowsAppConfig,
} from './src/utils/windowsDesktopEngine.ts';
import { buildStandaloneElectronInstallerKitFiles } from './src/utils/electronInstallerKit.ts';
import {
  buildAndroidApkKitZip,
  buildCustomFlashDriveZipBufferSync,
  buildEditionFolderBundleBuffer,
  buildPi5BootfsBundleZipSync,
  buildPi5BundledFlashInstallerSync,
  buildPi5FlagshipKitZipBufferSync,
  buildPi5OneShotInstallerBufferSync,
  buildPi5StandaloneExecutableSync,
  buildPi5StandaloneFrameworkKitZipSync,
  buildPortableSystemEntries,
  buildReleaseApkArtifact,
  buildReleaseWatchApkArtifact,
  buildWatchApkKitZip,
  DEFAULT_ANDROID_OFFLINE_ENTRY_URL,
  ensureFreshReleaseFiles,
  EXPECTED_RELEASE_FILENAMES,
  getAtomicUpdateState,
  inspectEditionFolderSummary,
  materializeAllVariantFoldersOnDisk,
  materializeVariantFolderOnDisk,
  performAtomicUpdateAction,
  provisionFlashDriveDirectorySync,
  provisionPi5AlongsideBootfsSync,
  provisionPi5BootfsDirectorySync,
  type DirectFlashDriveProvisionResult,
  verifyReleaseManifestOnDisk,
} from './src/utils/releasePipeline.ts';
import {
  buildPi5OneShotQueryString,
  generatePi5OneShotBootstrapSh,
  normalizePi5OneShotConfig,
  parsePi5OneShotConfigFromQuery,
  type Pi5OneShotConfig,
} from './src/utils/pi5OneShotInstaller.ts';
import {
  recommendPi5ProfileFromHardware,
  type Pi5RuntimeTelemetrySnapshot,
} from './src/utils/pi5StandaloneFramework.ts';
import {
  collectUniqueProbeBinaries,
  PLATYPI_TOOL_CATALOG,
  type PlatyPiToolHostProbeStatus,
  type PlatyPiToolsCatalogResponse,
  type ProbedBinaryResult,
} from './src/utils/platypiToolsAndA11y.ts';
import {
  PI5_DEFAULT_HOTSPOT_IP,
  PI5_DEFAULT_USB_GADGET_IP,
  PI5_PRESETS,
  type Pi5AiPackId,
  type Pi5BootMedia,
  type Pi5DisplayMode,
  type Pi5HotspotBand,
  type Pi5OsBuildConfig,
  type Pi5PresetId,
  type Pi5RamTierGb,
  type Pi5StorageGb,
  validatePi5AccessConfig,
} from './src/utils/pi5ImageBuilderLogic.ts';
import {
  normalizePlatyPiEditionId,
  type PlatyPiEditionId,
} from './src/utils/editionBundlesLogic.ts';
import {
  buildT114Uf2Image,
  DEFAULT_T114_ADAPTER_STATE,
  generatePi5T114BleServiceUnit,
  generatePi5T114FlashCliScript,
  inspectUf2Buffer,
  isValidT114Flavor,
  MAX_T114_UF2_BYTES,
  normalizeT114AdapterState,
  parseInfoUf2Txt,
  T114_UF2_FIRMWARE_CATALOG,
  type T114ExternalBleAdapterState,
  type T114Uf2BuildOptions,
} from './src/utils/t114Uf2FlasherEngine.ts';
import {
  buildUnixFlashDriveSh,
  buildWindowsFlashDrivePs1,
  type DetectedUsbDrive,
  type FlashDriveAiPackId,
  type FlashDriveCapacityTier,
  type FlashDriveProvisionOptions,
  validateUsbMountTarget,
} from './src/utils/flashDriveBuilderLogic.ts';
import {
  PLATYPI_OS_EDITION,
  PLATYPI_OS_VERSION,
  type PlatyPiReleaseChannel,
} from './src/utils/releaseIntegrityLogic.ts';
import {
  buildUnifiedModelVaultManagerScript,
  VAULT_MODEL_CATALOG,
} from './src/utils/modelVaultLogic.ts';
import {
  parseAdsbAircraftList,
  parseNetshWlanNetworks,
  parseNmcliWifiList,
  parseOpenSkyStates,
  parseRtlPowerCsv,
} from './src/utils/liveSignalEngine.ts';
import {
  normalizeWifiBandList,
  resolveWifiBandAndFrequency,
  type WifiBandId,
} from './src/utils/continuousWifiLogic.ts';
import {
  parseGpsdSkyOrTpv,
  parseLinuxIwScan,
  parseMacAirportScan,
  parseMacBluetoothProfiler,
  parseMacSystemProfilerAirport,
  parsePublicIpGeoResponse,
  parseWinBluetoothPnp,
  parseWinGeoCoordinateOutput,
  type HostLocationFix,
} from './src/utils/hostHardwareFallback.ts';
import {
  buildTrackFromWhereTheIss,
  buildTracksFromLocalGnss,
  propagateCelesTrakGpRecord,
  type CelesTrakGpRecord,
  type IssWhereTelemetry,
  type LiveSatelliteTrack,
  type LocalGnssSatObservation,
  type SatelliteGroupFilter,
} from './src/utils/satelliteTrackerEngine.ts';
import {
  parseHackrfSweepCsv,
  type SdrAdapterId,
  validateSdrSweepConfig,
} from './src/utils/sdrAdapterLogic.ts';
import {
  buildInstallModelsPi5Sh,
  buildInstallModelsWinBat,
  computeTokensPerSecond,
  decideHybridRoute,
  DEFAULT_GOTCHI_OLLAMA_MODELS,
  DOWNLOAD_AI_MODELS_SH,
  DOWNLOAD_AI_MODELS_WIN_BAT,
  type GotchiActorId,
  type GpuModelTierId,
  type HybridRoutingMode,
  LAUNCH_PI5_SH,
  LAUNCH_WIN_BAT,
  LITELLM_CONFIG_YAML,
  LOCAL_MODEL_TEST_PROFILES,
  normalizeGotchiOllamaOverrides,
  parseLocalLlmAssistantResponse,
  resolveGotchiOllamaModel,
  sanitizeOllamaModelTag,
  selectStandbyModelForHost,
  type StandbyModelSlotId,
  type StandbySlotRuntimeState,
  validateLoopbackEndpoint,
  WIN_X64_PORTABLE_BINS_TXT,
} from './src/utils/hybridRouterLogic.ts';
import {
  INSTALL_WIRESHARK_NPCAP_WIN_BAT,
  INSTALL_WIRESHARK_PI5_SH,
  parseTsharkInterfaces,
  parseTsharkSummaryOutput,
  validateCaptureParams,
  validateWiresharkDisplayFilter,
  type WiresharkStatusResponse,
} from './src/utils/wiresharkNpcapLogic.ts';
import {
  maskSecretPreview,
  validateWardriftCredentials,
  validateWigleCredentials,
  type WardriveStatusResponse,
} from './src/utils/wardriveCredentialsLogic.ts';
import {
  isPrivateOrReservedIpv4,
  isPrivateOrReservedIpv6,
  lookupMacVendorAndSignature,
  parseOsintTarget,
  type TargetOsDistro,
} from './src/utils/osintEngineLogic.ts';
import {
  buildStructuredResearchPrompt,
  extractInteractionState,
  getDeepResearchAgentId,
  type ResearchDepth,
  type ResearchFocusCategory,
  type ResearchToolScope,
  validateInteractionId,
  validateResearchQuery,
} from './src/utils/deepResearchLogic.ts';
import {
  ALL_SIX_GOTCHI_IDS,
  buildCompanionInteractionPayload,
  buildCompanionSystemInstruction,
  DEFAULT_INTERACTION_MODEL,
  extractAllModelOutputText,
  GOTCHI_SUMMARY_CATALOG,
  INTERACTION_MODEL_CATALOG,
  type InteractionThinkingLevel,
  normalizeGotchiCompanionId,
  resolveInteractionModelId,
} from './src/utils/geminiInteractionsLogic.ts';
import {
  AI_BRAIN_TIER_SPECS,
  AiResponseCache,
  buildZeroCostGotchiReply,
  isDirectQuestionPrompt,
  isPlaceholderExplanation,
  normalizeAiBrainTier,
  normalizeAiCacheKey,
  resolveAiBrainTierConfig,
  ZERO_COST_ASSISTANT_MAX_OUTPUT_TOKENS,
  ZERO_COST_CLOUD_MODEL,
  ZERO_COST_CONVERT_MAX_OUTPUT_TOKENS,
} from './src/utils/aiCostSaverLogic.ts';
import {
  buildWatchSystemInstruction,
  createInitialWatchHostState,
  DEFAULT_WATCH_APK_FILENAME,
  DEFAULT_WATCH_HTTP_PORT,
  DEFAULT_WATCH_PACKAGE_ID,
  GALAXY_WATCH_GENERATION_RANGE,
  GALAXY_WATCH_MIN_SDK,
  GALAXY_WATCH_SUPPORTED_ABIS,
  GALAXY_WATCH_TARGET_SDK,
  mergeWatchHostStateWithEvolutionEnvelope,
  normalizeWatchHostState,
  type WatchHostState,
} from './src/utils/watchHostEngine.ts';
import {
  applyEvolutionEnvelopeToWorkspaceBackup,
  createInitialGotchiEvolutionEnvelope,
  extractEvolutionEnvelopeFromWorkspaceBackup,
  type GotchiEvolutionSyncEnvelope,
  mergeGotchiEvolutionEnvelopes,
  normalizeGotchiEvolutionEnvelope,
} from './src/utils/gotchiEvolutionSyncEngine.ts';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const COMPANION_PERSONAS: Record<string, string> = {
  platygotchi: buildCompanionSystemInstruction('platygotchi'),
  koalagotchi: buildCompanionSystemInstruction('koalagotchi'),
  gatorgotchi: buildCompanionSystemInstruction('gatorgotchi'),
  dingogotchi: buildCompanionSystemInstruction('dingogotchi'),
  echidnagotchi: buildCompanionSystemInstruction('echidnagotchi'),
  wombatgotchi: buildCompanionSystemInstruction('wombatgotchi'),
  tassiegotchi: buildCompanionSystemInstruction('tassiegotchi'),
  cassogotchi: buildCompanionSystemInstruction('cassogotchi'),
  netgotchi: buildCompanionSystemInstruction('cassogotchi'),
};

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (omits X-Frame-Options so iframe preview embeds cleanly)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), payment=(), usb=(self), serial=(self), geolocation=(self), microphone=(self)'
    );

    // Hybrid online bridge: allow Android APK (file:// Origin: null), Capacitor, Windows Desktop,
    // and LAN Pi 5 clients to access public/device APIs (credentials omitted; admin routes excluded).
    if (req.path.startsWith('/api/') && !req.path.startsWith('/api/ai-wallet/admin')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Range, Authorization');
      res.setHeader(
        'Access-Control-Expose-Headers',
        'Content-Disposition, Content-Range, Content-Length, X-PlatyPi-Payload-SHA256, X-PlatyPi-Version, X-PlatyPi-Entries, X-PlatyPi-Edition, X-PlatyPi-Folder'
      );
      if (req.method === 'OPTIONS') {
        return res.status(204).end();
      }
    }
    next();
  });

  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(getGeminiClient()) });
  });

  // REAL-SIGNAL ONLY: Host OS passive Wi-Fi scan (Windows netsh / macOS airport+profiler / Linux nmcli+iw) — ZERO emulation
  app.get('/api/live/wifi-scan', async (req, res) => {
    const nowIso = new Date().toISOString();
    const activeBands = normalizeWifiBandList(
      typeof req.query.bands === 'string' ? req.query.bands : undefined
    );
    const bandFilter = new Set<WifiBandId>(activeBands);
    const finalizeDetections = (raw: ReturnType<typeof parseNetshWlanNetworks>) => {
      const bandCounts: Record<WifiBandId, number> = { '2.4ghz': 0, '5ghz': 0, '6ghz': 0 };
      const filtered = raw.filter((det) => {
        const resolved = resolveWifiBandAndFrequency({
          bandHint: det.band,
          channel: det.channelOrUuid,
        });
        bandCounts[resolved.bandId] += 1;
        return bandFilter.has(resolved.bandId);
      });
      return { filtered, bandCounts };
    };

    try {
      if (process.platform === 'win32') {
        const { stdout } = await execFileAsync('netsh', ['wlan', 'show', 'networks', 'mode=bssid'], {
          timeout: 4500,
          maxBuffer: 1024 * 1024,
        });
        const { filtered: detections, bandCounts } = finalizeDetections(
          parseNetshWlanNetworks(stdout, nowIso)
        );
        return res.json({
          ok: true,
          hardwareAvailable: true,
          source: 'windows-netsh-wlan',
          activeBands,
          bandCounts,
          detections,
          note:
            detections.length > 0
              ? `Detected ${detections.length} live Wi-Fi BSSIDs via Windows WLAN (${activeBands.join(', ')}).`
              : `Windows WLAN scan completed with 0 visible APs on ${activeBands.join(', ')}.`,
        });
      }

      if (process.platform === 'darwin') {
        try {
          const { stdout } = await execFileAsync(
            '/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport',
            ['-s'],
            { timeout: 5000, maxBuffer: 1024 * 1024 }
          );
          const rawAp = parseMacAirportScan(stdout, nowIso);
          if (rawAp.length > 0) {
            const { filtered: apRows, bandCounts } = finalizeDetections(rawAp);
            return res.json({
              ok: true,
              hardwareAvailable: true,
              source: 'macos-airport',
              activeBands,
              bandCounts,
              detections: apRows,
              note: `Detected ${apRows.length} live Wi-Fi BSSIDs via macOS AirPort (${activeBands.join(', ')}).`,
            });
          }
        } catch {
          // Newer macOS removes airport CLI; fall through to system_profiler SPAirPortDataType
        }
        const { stdout } = await execFileAsync('system_profiler', ['SPAirPortDataType'], {
          timeout: 6000,
          maxBuffer: 2 * 1024 * 1024,
        });
        const { filtered: spRows, bandCounts } = finalizeDetections(
          parseMacSystemProfilerAirport(stdout, nowIso)
        );
        return res.json({
          ok: true,
          hardwareAvailable: /AirPort|Wi-Fi|en0/i.test(stdout),
          source: 'macos-system-profiler',
          activeBands,
          bandCounts,
          detections: spRows,
          note:
            spRows.length > 0
              ? `Detected ${spRows.length} live Wi-Fi network(s) via macOS Wi-Fi (${activeBands.join(', ')}).`
              : `macOS built-in Wi-Fi probed (0 nearby networks matching ${activeBands.join(', ')}).`,
        });
      }

      // Linux / Raspberry Pi / Termux: prefer nmcli, fallback to iw dev scan
      try {
        const { stdout } = await execFileAsync(
          'nmcli',
          ['-t', '-f', 'SSID,BSSID,SIGNAL,CHAN,FREQ,SECURITY', 'dev', 'wifi', 'list'],
          { timeout: 4500, maxBuffer: 1024 * 1024 }
        );
        const { filtered: detections, bandCounts } = finalizeDetections(
          parseNmcliWifiList(stdout, nowIso)
        );
        return res.json({
          ok: true,
          hardwareAvailable: true,
          source: 'linux-nmcli',
          activeBands,
          bandCounts,
          detections,
          note:
            detections.length > 0
              ? `Detected ${detections.length} live Wi-Fi BSSIDs via host wireless interface (${activeBands.join(', ')}).`
              : `Host Wi-Fi scan completed with 0 visible APs on ${activeBands.join(', ')}.`,
        });
      } catch {
        const ifaces = fs.existsSync('/sys/class/net')
          ? fs.readdirSync('/sys/class/net').filter((n) => fs.existsSync(`/sys/class/net/${n}/wireless`))
          : [];
        if (ifaces.length > 0) {
          const { stdout } = await execFileAsync('iw', ['dev', ifaces[0], 'scan'], {
            timeout: 5500,
            maxBuffer: 2 * 1024 * 1024,
          });
          const { filtered: iwDetections, bandCounts } = finalizeDetections(
            parseLinuxIwScan(stdout, nowIso)
          );
          return res.json({
            ok: true,
            hardwareAvailable: true,
            source: 'linux-iw',
            activeBands,
            bandCounts,
            detections: iwDetections,
            note: `Detected ${iwDetections.length} live Wi-Fi BSSID(s) via Linux iw (${ifaces[0]}, ${activeBands.join(', ')}).`,
          });
        }
        throw new Error('No wireless interface available');
      }
    } catch {
      return res.json({
        ok: true,
        hardwareAvailable: false,
        source: 'no-host-wifi-hardware',
        activeBands,
        bandCounts: { '2.4ghz': 0, '5ghz': 0, '6ghz': 0 },
        detections: [],
        note: 'No physical Wi-Fi radio interface is exposed in this sandbox container (host GPS, ADS-B Flights, Satellites & WebBLE remain active via host hardware fallback). Run locally on Pi/Laptop/Android for live host Wi-Fi scanning.',
      });
    }
  });

  // REAL-SIGNAL MULTI-ADAPTER PROBE: Enumerate host internal Wi-Fi/BLE, external USB Wi-Fi/BLE dongles, and Heltec T114 v2 (Platypus / NaughtyPlatypusCompanion)
  const probeOsAdapters = async (): Promise<DetectedOsAdapter[]> => {
    const adapters: DetectedOsAdapter[] = [];
    const plat = process.platform;

    if (plat === 'win32') {
      try {
        const { stdout } = await execFileAsync('netsh', ['wlan', 'show', 'interfaces'], { timeout: 3000 });
        const names = Array.from(stdout.matchAll(/^\s*Name\s*:\s*(.+)$/gim)).map((m) => m[1].trim());
        names.forEach((ifaceName, idx) => {
          const isUsb = idx > 0 || /\b(usb|panda|alfa|tp-link|realtek|mediatek|external|wi-fi\s*[2-9])\b/i.test(ifaceName);
          adapters.push({
            id: `win-wifi-${idx}`,
            name: ifaceName,
            kind: isUsb ? 'wifi-usb' : 'wifi-internal',
            transport: 'WIFI',
            interfaceOrPort: ifaceName,
            active: true,
          });
        });
      } catch {
        // No WLAN service
      }
      try {
        const { stdout } = await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            'Get-PnpDevice -Class Bluetooth -ErrorAction SilentlyContinue | Select-Object -Property FriendlyName,InstanceId,Status | ForEach-Object { "$($_.FriendlyName)|$($_.InstanceId)|$($_.Status)" }',
          ],
          { timeout: 3500 }
        );
        const winBt = parseWinBluetoothPnp(stdout);
        if (winBt.controllerPresent) {
          adapters.push({
            id: 'win-ble-internal',
            name: 'Windows Built-In Bluetooth Controller',
            kind: 'ble-internal',
            transport: 'BLE',
            interfaceOrPort: 'Windows Bluetooth Stack',
            active: true,
          });
        }
      } catch {
        // Ignore PowerShell Bluetooth probe failure
      }
      try {
        const { stdout } = await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            'Get-CimInstance Win32_SerialPort | Select-Object DeviceID, Description, PNPDeviceID | ConvertTo-Json -Compress',
          ],
          { timeout: 3500 }
        );
        const parsed = JSON.parse(stdout || '[]');
        const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
        for (const row of list as Array<{ DeviceID?: string; Description?: string; PNPDeviceID?: string }>) {
          const pnp = String(row.PNPDeviceID || '');
          if (/VID_303A/i.test(pnp)) {
            adapters.push({
              id: `biscuit-${row.DeviceID || 'com'}`,
              name: row.Description || 'Biscuit / Biscuit Pro Wardriver (ESP32-S3)',
              kind: 'biscuit-wardriver',
              transport: 'WIFI',
              interfaceOrPort: String(row.DeviceID || 'COM'),
              firmwareHint: 'ESP32-S3 GNSS + WiGLE Serial',
              active: true,
            });
          } else if (/VID_(239A|1915|2FE3|10C4)/i.test(pnp)) {
            adapters.push({
              id: `t114-${row.DeviceID || 'com'}`,
              name: row.Description || 'Heltec T114 v2 (nRF52840)',
              kind: 'heltec-t114',
              transport: 'SERIAL-BLE',
              interfaceOrPort: String(row.DeviceID || 'COM'),
              firmwareHint: 'Platypus / NaughtyPlatypusCompanion',
              active: true,
            });
          }
        }
      } catch {
        // Ignore PowerShell probe failure
      }
      try {
        const { stdout } = await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            'Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -match "VID_1D50&PID_600[0-3]" } | Select-Object -Property FriendlyName,InstanceId | ConvertTo-Json -Compress',
          ],
          { timeout: 3000 }
        );
        const parsed = JSON.parse(stdout || '[]');
        const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
        for (const row of list as Array<{ FriendlyName?: string; InstanceId?: string }>) {
          adapters.push({
            id: 'win-ubertooth-one',
            name: row.FriendlyName || 'Great Scott Gadgets Ubertooth One (1D50:6002)',
            kind: 'ubertooth-one',
            transport: 'BLE',
            interfaceOrPort: 'usb:1d50:6002',
            firmwareHint: /PID_6003/i.test(String(row.InstanceId || '')) ? 'DFU Bootloader (1D50:6003)' : 'CC2400 BLE/BT Sniffer',
            active: true,
          });
        }
      } catch {
        // Ignore Ubertooth Windows PnP probe failure
      }
      return adapters;
    }

    if (plat === 'darwin') {
      try {
        const { stdout } = await execFileAsync(
          'system_profiler',
          ['SPAirPortDataType', 'SPBluetoothDataType', 'SPUSBDataType'],
          { timeout: 5500, maxBuffer: 2 * 1024 * 1024 }
        );
        if (/AirPort|Wi-Fi|en0/i.test(stdout)) {
          adapters.push({
            id: 'darwin-wifi-internal',
            name: 'macOS Built-In Wi-Fi (en0)',
            kind: 'wifi-internal',
            transport: 'WIFI',
            interfaceOrPort: 'en0',
            active: true,
          });
        }
        const btParsed = parseMacBluetoothProfiler(stdout);
        if (btParsed.controllerPresent) {
          adapters.push({
            id: 'darwin-ble-internal',
            name: 'macOS Built-In Bluetooth Controller',
            kind: 'ble-internal',
            transport: 'BLE',
            interfaceOrPort: 'IOBluetooth',
            active: true,
          });
        }
        if (/1d50/i.test(stdout) && /ubertooth|6002|6003/i.test(stdout)) {
          adapters.push({
            id: 'darwin-ubertooth-one',
            name: 'Great Scott Gadgets Ubertooth One',
            kind: 'ubertooth-one',
            transport: 'BLE',
            interfaceOrPort: 'usb:1d50:6002',
            firmwareHint: /6003/.test(stdout) ? 'DFU Bootloader (6003)' : 'CC2400 BLE/BT Sniffer',
            active: true,
          });
        }
        if (/303a/i.test(stdout) && /1001|0002|80c2|biscuit/i.test(stdout)) {
          adapters.push({
            id: 'darwin-biscuit-wardriver',
            name: 'Biscuit / Biscuit Pro Wardriver (USB-C)',
            kind: 'biscuit-wardriver',
            transport: 'WIFI',
            interfaceOrPort: '/dev/cu.usbmodem*',
            firmwareHint: 'ESP32-S3 GNSS + WiGLE Serial',
            active: true,
          });
        }
      } catch {
        // Ignore macOS system_profiler error
      }
      return adapters;
    }

    // Linux / Raspberry Pi 4 & Pi 5 / Kali / Parrot / Android Termux
    if (process.env.TERMUX_VERSION || fs.existsSync('/data/data/com.termux')) {
      adapters.push(
        {
          id: 'termux-internal-wifi',
          name: 'Android Phone Internal Wi-Fi (Termux:API)',
          kind: 'wifi-internal',
          transport: 'WIFI',
          interfaceOrPort: 'wlan0',
          active: true,
        },
        {
          id: 'termux-internal-gps',
          name: 'Android Phone Internal GPS (Termux:API)',
          kind: 'gps',
          transport: 'GPS',
          interfaceOrPort: 'termux-location',
          active: true,
        }
      );
    }

    // Check Linux wireless interfaces in /sys/class/net
    try {
      if (fs.existsSync('/sys/class/net')) {
        for (const iface of fs.readdirSync('/sys/class/net')) {
          if (!fs.existsSync(`/sys/class/net/${iface}/wireless`)) continue;
          const isExternalUsb =
            iface !== 'wlan0' && (iface.startsWith('wlx') || /^wlan[1-9]/.test(iface) || iface.includes('usb'));
          adapters.push({
            id: `linux-wifi-${iface}`,
            name: isExternalUsb ? `External USB Wi-Fi (${iface})` : `Host Internal Wi-Fi (${iface})`,
            kind: isExternalUsb ? 'wifi-usb' : 'wifi-internal',
            transport: 'WIFI',
            interfaceOrPort: iface,
            active: true,
          });
        }
      }
    } catch {
      // Ignore /sys read error
    }

    // Check Linux BlueZ Bluetooth HCI controllers (hci0 = internal, hci1+ = external USB BLE dongles / T114 HCI)
    try {
      if (fs.existsSync('/sys/class/bluetooth')) {
        for (const hci of fs.readdirSync('/sys/class/bluetooth').filter((n) => /^hci\d+$/.test(n)).sort()) {
          const isExternal = hci !== 'hci0';
          adapters.push({
            id: `linux-ble-${hci}`,
            name: isExternal ? `External USB BLE Adapter (${hci})` : `Host Internal Bluetooth (${hci})`,
            kind: isExternal ? 'ble-usb' : 'ble-internal',
            transport: 'BLE',
            interfaceOrPort: hci,
            active: true,
          });
        }
      }
    } catch {
      // Ignore
    }

    // Check connected Heltec T114 v2 & Biscuit / Biscuit Pro USB-C serial / udev symlinks
    try {
      const serialCandidates = ['/dev/platypi-t114', '/dev/platypi-t114-nrf'];
      if (fs.existsSync('/dev')) {
        for (const entry of fs.readdirSync('/dev')) {
          if (/^ttyACM\d+$/.test(entry)) serialCandidates.push(`/dev/${entry}`);
        }
      }
      const seen = new Set<string>();
      for (const devPath of serialCandidates) {
        if (!fs.existsSync(devPath) || seen.has(devPath)) continue;
        seen.add(devPath);
        adapters.push({
          id: `linux-t114-${path.basename(devPath)}`,
          name: `Heltec T114 v2 External BLE (${path.basename(devPath)})`,
          kind: 'heltec-t114',
          transport: 'SERIAL-BLE',
          interfaceOrPort: devPath,
          firmwareHint: 'Platypus / NaughtyPlatypusCompanion',
          active: true,
        });
      }
      if (fs.existsSync('/dev/platypi-biscuit')) {
        adapters.push({
          id: 'linux-biscuit-udev',
          name: 'Biscuit / Biscuit Pro Wardriver (/dev/platypi-biscuit)',
          kind: 'biscuit-wardriver',
          transport: 'WIFI',
          interfaceOrPort: '/dev/platypi-biscuit',
          firmwareHint: 'ESP32-S3 GNSS + WiGLE Serial',
          active: true,
        });
      }
    } catch {
      // Ignore
    }

    // Check Linux /sys/bus/usb/devices for Ubertooth One (1d50:6002/6003) and Biscuit (303a:1001/0002/80c2)
    try {
      if (fs.existsSync('/sys/bus/usb/devices')) {
        for (const devDir of fs.readdirSync('/sys/bus/usb/devices')) {
          const vidPath = `/sys/bus/usb/devices/${devDir}/idVendor`;
          const pidPath = `/sys/bus/usb/devices/${devDir}/idProduct`;
          if (!fs.existsSync(vidPath) || !fs.existsSync(pidPath)) continue;
          const vid = fs.readFileSync(vidPath, 'utf8').trim().toLowerCase();
          const pid = fs.readFileSync(pidPath, 'utf8').trim().toLowerCase();
          if (vid === '1d50' && ['6002', '6003', '6000', '6001'].includes(pid)) {
            adapters.push({
              id: `linux-ubertooth-${devDir}`,
              name: pid === '6003' ? 'Ubertooth One (DFU 1D50:6003)' : 'Great Scott Gadgets Ubertooth One (1D50:6002)',
              kind: 'ubertooth-one',
              transport: 'BLE',
              interfaceOrPort: `usb:${vid}:${pid}`,
              firmwareHint: pid === '6003' ? 'DFU Bootloader (6003)' : 'CC2400 BLE/BT Sniffer',
              active: true,
            });
          } else if (vid === '303a' && ['1001', '0002', '80c2'].includes(pid)) {
            if (!adapters.some((a) => a.kind === 'biscuit-wardriver')) {
              adapters.push({
                id: `linux-biscuit-${devDir}`,
                name: pid === '80c2' || pid === '0002' ? 'Biscuit Pro Wardriver (ESP32-S3)' : 'Biscuit Wardriver (ESP32-S3 USB-C)',
                kind: 'biscuit-wardriver',
                transport: 'WIFI',
                interfaceOrPort: fs.existsSync('/dev/platypi-biscuit') ? '/dev/platypi-biscuit' : `usb:${vid}:${pid}`,
                firmwareHint: 'ESP32-S3 GNSS + WiGLE Serial',
                active: true,
              });
            }
          }
        }
      }
    } catch {
      // Ignore /sys/bus/usb/devices error
    }

    return adapters;
  };

  const scanHostBlePassive = async (adapters: DetectedOsAdapter[]) => {
    const nowIso = new Date().toISOString();
    const detections: Array<Record<string, unknown>> = [];
    if (process.platform === 'linux') {
      const bleAdapters = adapters.filter((a) => a.kind === 'ble-internal' || a.kind === 'ble-usb');
      if (bleAdapters.length > 0) {
        try {
          const { stdout } = await execFileAsync('bluetoothctl', ['devices'], { timeout: 3000 });
          const hasExternalDongle = bleAdapters.some((a) => a.kind === 'ble-usb');
          const sensorSource: SensorSourceId = hasExternalDongle ? 'usb-ble-dongle' : 'host-internal-ble';
          const adapterName = bleAdapters[bleAdapters.length - 1].name;
          for (const rawLine of stdout.split(/\r?\n/)) {
            const m = rawLine.trim().match(/^Device\s+([0-9A-Fa-f:]{17})\s*(.*)$/);
            if (!m) continue;
            const mac = m[1].toUpperCase();
            const label = (m[2] || 'BLE Device').trim();
            detections.push({
              id: `live-ble-${mac.replace(/:/g, '').toLowerCase()}`,
              transport: 'BLE',
              category: 'ble-device',
              label,
              identifier: mac,
              vendor: adapterName,
              band: 'BLE 2.4 GHz',
              channelOrUuid: 'BlueZ Passive',
              securityOrClass: 'BLE Peripheral',
              rssiDbm: -68,
              matchedSignature: null,
              source: 'web-bluetooth',
              sensorSource,
              adapterName,
              observedAtIso: nowIso,
            });
          }
        } catch {
          // bluetoothctl unavailable
        }
      }
    } else if (process.platform === 'darwin') {
      try {
        const { stdout } = await execFileAsync('system_profiler', ['SPBluetoothDataType'], { timeout: 5000 });
        const macBt = parseMacBluetoothProfiler(stdout);
        for (const dev of macBt.devices) {
          detections.push({
            id: `live-ble-${dev.address.replace(/:/g, '').toLowerCase()}`,
            transport: 'BLE',
            category: 'ble-device',
            label: dev.name,
            identifier: dev.address,
            vendor: 'macOS Built-In Bluetooth',
            band: 'BLE 2.4 GHz',
            channelOrUuid: dev.connected ? 'Active Link' : 'Paired / Nearby',
            securityOrClass: dev.serviceHint,
            rssiDbm: dev.connected ? -58 : -74,
            matchedSignature: null,
            source: 'web-bluetooth',
            sensorSource: 'host-internal-ble' as SensorSourceId,
            adapterName: 'macOS Built-In Bluetooth Controller',
            observedAtIso: nowIso,
          });
        }
      } catch {
        // Ignore macOS SPBluetoothDataType error
      }
    } else if (process.platform === 'win32') {
      try {
        const { stdout } = await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            'Get-PnpDevice -Class Bluetooth -ErrorAction SilentlyContinue | Select-Object -Property FriendlyName,InstanceId,Status | ForEach-Object { "$($_.FriendlyName)|$($_.InstanceId)|$($_.Status)" }',
          ],
          { timeout: 3500 }
        );
        const winBt = parseWinBluetoothPnp(stdout);
        for (const dev of winBt.devices) {
          detections.push({
            id: `live-ble-${dev.address.replace(/:/g, '').toLowerCase()}`,
            transport: 'BLE',
            category: 'ble-device',
            label: dev.name,
            identifier: dev.address,
            vendor: 'Windows Built-In Bluetooth',
            band: 'BLE 2.4 GHz',
            channelOrUuid: dev.connected ? 'WinRT Active' : 'WinRT Paired',
            securityOrClass: dev.serviceHint,
            rssiDbm: dev.connected ? -60 : -75,
            matchedSignature: null,
            source: 'web-bluetooth',
            sensorSource: 'host-internal-ble' as SensorSourceId,
            adapterName: 'Windows Built-In Bluetooth Controller',
            observedAtIso: nowIso,
          });
        }
      } catch {
        // Ignore Windows Bluetooth error
      }
    }
    return detections;
  };

  app.get('/api/live/adapters', async (_req, res) => {
    const adapters = await probeOsAdapters();
    return res.json({
      ok: true,
      platform: process.platform,
      arch: process.arch,
      adapters,
      note:
        adapters.length > 0
          ? `Detected ${adapters.length} local wireless/BLE/T114 adapter(s) on this host.`
          : 'No local OS wireless/BLE adapters exposed in this runtime (connect via Web Serial / Web Bluetooth or run PlatyPi locally on USB / Pi 5 / Android).',
    });
  });

  app.get('/api/live/stryker/status', async (_req, res) => {
    const checkedAtIso = new Date().toISOString();
    const adapters = await probeOsAdapters();
    const externalAdapterCount = adapters.filter(isExternalUsbAdapter).length;

    const binsToCheck = [
      'adb',
      'nmap',
      'nuclei',
      'hydra',
      'searchsploit',
      'iw',
      'lsusb',
      'bluetoothctl',
      'python3',
      'ssh',
    ] as const;
    const hostBinaries: Record<string, boolean> = {};
    const whichCmd = process.platform === 'win32' ? 'where' : 'which';
    await Promise.all(
      binsToCheck.map(async (bin) => {
        try {
          await execFileAsync(whichCmd, [bin], { timeout: 1500 });
          hostBinaries[bin] = true;
        } catch {
          hostBinaries[bin] = false;
        }
      })
    );

    const adbAvailable = Boolean(hostBinaries.adb);
    let adbDevices = [] as ReturnType<typeof parseAdbDevicesOutput>;
    let authorizedAndroidSerial: string | null = null;
    let strykerPackage = { installed: false, packageName: null as string | null, versionName: null as string | null };

    if (adbAvailable) {
      try {
        const { stdout } = await execFileAsync('adb', ['devices', '-l'], { timeout: 2500 });
        adbDevices = parseAdbDevicesOutput(stdout);
        const readyDev = adbDevices.find((d) => d.state === 'device' && /^[a-zA-Z0-9._:-]+$/.test(d.serial));
        if (readyDev) {
          authorizedAndroidSerial = readyDev.serial;
          try {
            const { stdout: pmOut } = await execFileAsync(
              'adb',
              ['-s', readyDev.serial, 'shell', 'pm', 'list', 'packages'],
              { timeout: 3000 }
            );
            const prelim = parseStrykerPackageInfo(pmOut);
            if (prelim.installed && prelim.packageName && /^[a-zA-Z0-9._]+$/.test(prelim.packageName)) {
              let dumpOut = '';
              try {
                const { stdout: dOut } = await execFileAsync(
                  'adb',
                  ['-s', readyDev.serial, 'shell', 'dumpsys', 'package', prelim.packageName],
                  { timeout: 3000 }
                );
                dumpOut = dOut;
              } catch {
                // Version read optional
              }
              strykerPackage = parseStrykerPackageInfo(pmOut, dumpOut);
            } else {
              strykerPackage = prelim;
            }
          } catch {
            // Device locked or shell restricted
          }
        }
      } catch {
        // adb daemon unreachable
      }
    }

    const bridgeConnected = Boolean(authorizedAndroidSerial && strykerPackage.installed);
    const note = bridgeConnected
      ? `Connected to ${strykerPackage.packageName}${strykerPackage.versionName ? ` v${strykerPackage.versionName}` : ''} on Android (${authorizedAndroidSerial}) · ${externalAdapterCount} external USB adapter(s) detected.`
      : !adbAvailable
        ? `adb is not installed on this host. Connect locally via USB/Pi 5 with adb, or use rootless host tools (${externalAdapterCount} external USB adapter(s) detected).`
        : !authorizedAndroidSerial
          ? adbDevices.some((d) => d.state === 'unauthorized')
            ? 'Android phone detected over ADB, but awaiting "Allow USB Debugging" confirmation on the phone screen.'
            : `No authorized Android device detected over ADB. Connect phone via USB or Wireless Debugging (adb connect <ip>:<port>).`
          : `Android device (${authorizedAndroidSerial}) connected, but Stryker package was not found in pm list packages.`;

    return res.json({
      ok: true,
      checkedAtIso,
      platform: process.platform,
      adbAvailable,
      adbDevices,
      authorizedAndroidSerial,
      strykerPackage,
      bridgeConnected,
      adapters,
      externalAdapterCount,
      hostBinaries,
      note,
    });
  });

  // Helper: probe local host or ADB-connected Android Kali NetHunter environment (zero emulation)
  async function probeNetHunterStatus(): Promise<NetHunterStatus> {
    const checkedAtIso = new Date().toISOString();
    const adapters = await probeOsAdapters();
    const externalAdapterCount = adapters.filter(isExternalUsbAdapter).length;

    const localChrootFound = NETHUNTER_CHROOT_CANDIDATES.find((p) => {
      try {
        return fs.existsSync(p);
      } catch {
        return false;
      }
    }) ?? null;

    let isLocalKali = false;
    try {
      if (fs.existsSync('/etc/os-release')) {
        const osRel = fs.readFileSync('/etc/os-release', 'utf8');
        isLocalKali = /kali/i.test(osRel);
      }
    } catch {
      // Ignore unreadable os-release
    }

    const whichCmd = process.platform === 'win32' ? 'where' : 'which';
    let adbAvailable = false;
    try {
      await execFileAsync(whichCmd, ['adb'], { timeout: 1500 });
      adbAvailable = true;
    } catch {
      adbAvailable = false;
    }

    let localNhCliAvailable = false;
    if (process.platform === 'linux') {
      try {
        await execFileAsync(whichCmd, ['nh'], { timeout: 1200 });
        localNhCliAvailable = true;
      } catch {
        localNhCliAvailable = false;
      }
    }

    let adbDevices = [] as ReturnType<typeof parseAdbDevicesOutput>;
    let authorizedAndroidSerial: string | null = null;
    let packages = parseNetHunterPackagesOutput('');
    let chroot = parseNetHunterChrootOutput('', false);
    let availableBinaries: string[] = [];
    let missingBinaries: string[] = [...NETHUNTER_ALL_BINARIES];
    let hostDiagnosticBinaries: string[] = [];
    let mode: NetHunterMode = 'offline';

    // Check ADB-attached Android phone running NetHunter first when adb is present
    if (adbAvailable) {
      try {
        const { stdout } = await execFileAsync('adb', ['devices', '-l'], { timeout: 2500 });
        adbDevices = parseAdbDevicesOutput(stdout);
        const readyDev = adbDevices.find(
          (d) => d.state === 'device' && /^[a-zA-Z0-9._:-]+$/.test(d.serial)
        );
        if (readyDev) {
          authorizedAndroidSerial = readyDev.serial;
          try {
            const { stdout: pmOut } = await execFileAsync(
              'adb',
              ['-s', readyDev.serial, 'shell', 'pm', 'list', 'packages'],
              { timeout: 3000 }
            );
            let dumpOut = '';
            const prelim = parseNetHunterPackagesOutput(pmOut);
            if (prelim.nethunterApp) {
              try {
                const { stdout: dOut } = await execFileAsync(
                  'adb',
                  ['-s', readyDev.serial, 'shell', 'dumpsys', 'package', 'com.offsec.nethunter'],
                  { timeout: 3000 }
                );
                dumpOut = dOut;
              } catch {
                // Version optional
              }
            }
            packages = parseNetHunterPackagesOutput(pmOut, dumpOut);

            // Probe root chroot & HID gadgets safely (read-only)
            const chrootProbeCmd =
              'for d in /data/local/nhsystem/kali-arm64 /data/local/nhsystem/kali-armhf /data/local/nhsystem/kalifs; do [ -d "$d" ] && echo "CHROOT=$d" && break; done; echo "KERNEL=$(uname -r)"; echo "ARCH=$(uname -m)"; for g in /dev/hidg*; do [ -e "$g" ] && echo "HID=$g"; done';
            let rootAvailable = false;
            try {
              const { stdout: suOut } = await execFileAsync(
                'adb',
                ['-s', readyDev.serial, 'shell', `su -c '${chrootProbeCmd}'`],
                { timeout: 3500 }
              );
              rootAvailable = suOut.includes('CHROOT=') || suOut.includes('KERNEL=');
              chroot = parseNetHunterChrootOutput(suOut, rootAvailable);
            } catch {
              // Root not available — try unprivileged kernel/arch probe
              try {
                const { stdout: unprivOut } = await execFileAsync(
                  'adb',
                  ['-s', readyDev.serial, 'shell', 'echo "KERNEL=$(uname -r)"; echo "ARCH=$(uname -m)"'],
                  { timeout: 2500 }
                );
                chroot = parseNetHunterChrootOutput(unprivOut, false);
              } catch {
                // Restricted shell
              }
            }

            if (packages.nethunterApp || chroot.chrootPath) {
              mode = rootAvailable && chroot.chrootPath ? 'adb-nethunter-root' : 'adb-nethunter-rootless';
              const safeBins = NETHUNTER_ALL_BINARIES.filter((b) => /^[a-zA-Z0-9._-]+$/.test(b));
              const binLoop = safeBins
                .map((b) => `command -v ${b} >/dev/null 2>&1 && echo BIN:${b}=1 || echo BIN:${b}=0`)
                .join('; ');
              const nhCmd =
                mode === 'adb-nethunter-root'
                  ? `su -c 'nh -r sh -c "${binLoop}"'`
                  : `nh sh -c "${binLoop}"`;
              try {
                const { stdout: binOut } = await execFileAsync(
                  'adb',
                  ['-s', readyDev.serial, 'shell', nhCmd],
                  { timeout: 6000 }
                );
                const parsedBins = parseNetHunterToolProbeOutput(binOut);
                availableBinaries = parsedBins.availableBinaries;
                missingBinaries = parsedBins.missingBinaries;
              } catch {
                // Keep empty honest list if nh wrapper unavailable
              }
            }
          } catch {
            // Device locked or shell denied
          }
        }
      } catch {
        // adb daemon unreachable
      }
    }

    // Fallback: only treat local host as NetHunter when chroot, Kali OS, or `nh` CLI is genuinely present
    if (mode === 'offline') {
      if (process.platform === 'linux' && (localChrootFound || isLocalKali || localNhCliAvailable)) {
        const localChecks = await Promise.all(
          NETHUNTER_ALL_BINARIES.map(async (bin) => {
            try {
              await execFileAsync(whichCmd, [bin], { timeout: 1200 });
              return { bin, ok: true };
            } catch {
              return { bin, ok: false };
            }
          })
        );
        availableBinaries = localChecks.filter((c) => c.ok).map((c) => c.bin);
        missingBinaries = localChecks.filter((c) => !c.ok).map((c) => c.bin);
        mode = 'local-nethunter';
        const hidGadgets: string[] = [];
        try {
          for (const entry of fs.readdirSync('/dev')) {
            if (/^hidg\d+$/.test(entry)) hidGadgets.push(`/dev/${entry}`);
          }
        } catch {
          // Ignore /dev read errors
        }
        chroot = {
          rootAvailable: typeof process.getuid === 'function' ? process.getuid() === 0 : false,
          chrootPath: localChrootFound,
          kernelRelease: os.release(),
          arch: os.arch(),
          hidGadgets,
        };
      } else {
        // Non-NetHunter host: strictly lock all NetHunter tools (never spoof host tools as NetHunter!)
        availableBinaries = [];
        missingBinaries = [...NETHUNTER_ALL_BINARIES];
        const hostChecks = await Promise.all(
          NETHUNTER_ALL_BINARIES.map(async (bin) => {
            try {
              await execFileAsync(whichCmd, [bin], { timeout: 800 });
              return { bin, ok: true };
            } catch {
              return { bin, ok: false };
            }
          })
        );
        hostDiagnosticBinaries = hostChecks.filter((c) => c.ok).map((c) => c.bin);
        chroot = {
          rootAvailable: false,
          chrootPath: null,
          kernelRelease: os.release(),
          arch: os.arch(),
          hidGadgets: [],
        };
      }
    }

    const netHunterPresent = mode !== 'offline';
    const gotchiAutoReady = netHunterPresent && availableBinaries.length > 0;
    const note =
      mode === 'adb-nethunter-root'
        ? `Connected to rooted Kali NetHunter (${chroot.chrootPath ?? 'chroot'}) on ${authorizedAndroidSerial} · ${availableBinaries.length}/${NETHUNTER_ALL_BINARIES.length} tools verified and unlocked.`
        : mode === 'adb-nethunter-rootless'
          ? `Connected to Kali NetHunter Rootless on ${authorizedAndroidSerial} · ${availableBinaries.length}/${NETHUNTER_ALL_BINARIES.length} tools verified and unlocked.`
          : mode === 'local-nethunter'
            ? `Running directly inside local Kali / NetHunter (${chroot.arch ?? process.arch}) · ${availableBinaries.length}/${NETHUNTER_ALL_BINARIES.length} tools verified and unlocked.`
            : 'Kali NetHunter is not detected on this host or over ADB. All NetHunter tools remain locked until NetHunter and the specific tool binary are present (zero emulation).';

    return {
      checkedAtIso,
      platform: process.platform,
      mode,
      netHunterPresent,
      adbAvailable,
      adbDevices,
      authorizedAndroidSerial,
      packages,
      chroot,
      availableBinaries,
      missingBinaries,
      hostDiagnosticBinaries,
      adapters,
      externalAdapterCount,
      gotchiAutoReady,
      note,
    };
  }

  app.get('/api/live/nethunter/status', async (_req, res) => {
    const status = await probeNetHunterStatus();
    return res.json({ ok: true, ...status });
  });

  app.post('/api/live/nethunter/autonomous-run', async (req, res) => {
    const body = (req.body ?? {}) as {
      missionId?: string;
      toolId?: string;
      dryRun?: boolean;
    };
    const allowedMissions: NetHunterMissionId[] = [
      'full-defensive',
      'wireless-survey',
      'ble-audit',
      'network-health',
      'toolchain-check',
    ];
    const missionId: NetHunterMissionId = allowedMissions.includes(body.missionId as NetHunterMissionId)
      ? (body.missionId as NetHunterMissionId)
      : 'full-defensive';
    const dryRun = Boolean(body.dryRun);

    if (body.toolId && !findAllowlistedNetHunterTool(body.toolId)) {
      return res.status(400).json({
        ok: false,
        reason: 'tool-not-allowlisted',
        error: 'Requested toolId is not in the allowlisted read-only NetHunter defensive catalog.',
      });
    }

    const status = await probeNetHunterStatus();
    if (!status.netHunterPresent || status.mode === 'offline') {
      return res.status(409).json({
        ok: false,
        reason: 'nethunter-not-present',
        mode: status.mode,
        netHunterPresent: false,
        missionId,
        executed: [],
        plannedSteps: [],
        skippedBinaries: [...NETHUNTER_ALL_BINARIES],
        note: 'Blocked: Kali NetHunter is not present on this host or attached over ADB. Connect/install NetHunter first.',
      });
    }

    if (body.toolId) {
      const requestedSpec = findAllowlistedNetHunterTool(body.toolId)!;
      if (!status.availableBinaries.includes(requestedSpec.binary)) {
        return res.status(409).json({
          ok: false,
          reason: 'tool-not-installed',
          mode: status.mode,
          netHunterPresent: true,
          missionId,
          toolId: body.toolId,
          binary: requestedSpec.binary,
          executed: [],
          plannedSteps: [],
          note: `Blocked: NetHunter is present, but '${requestedSpec.binary}' is not installed inside it.`,
        });
      }
    }

    const plan = buildNetHunterAutonomousPlan(status, missionId);

    // Optional single-step execution (strictly allowlisted catalog tool IDs only)
    const targetSteps = body.toolId
      ? plan.steps.filter((s) => s.toolId === body.toolId)
      : plan.steps.slice(0, 8);

    if (dryRun) {
      return res.json({
        ok: true,
        dryRun: true,
        mode: status.mode,
        netHunterPresent: true,
        missionId,
        executed: [],
        plannedSteps: targetSteps,
        skippedBinaries: plan.skippedBinaries,
        note: `Dry-run preview prepared ${targetSteps.length} safe command(s) (${plan.skippedMissingCount} missing tool(s) skipped).`,
      });
    }

    const executed: Array<{
      toolId: string;
      binary: string;
      toolName: string;
      gotchiName: string;
      command: string;
      ok: boolean;
      exitCode: number;
      stdout: string;
      stderr: string;
      durationMs: number;
    }> = [];

    for (const step of targetSteps) {
      const spec = findAllowlistedNetHunterTool(step.toolId);
      if (!spec || !status.availableBinaries.includes(spec.binary)) continue;
      const t0 = Date.now();
      try {
        let out = { stdout: '', stderr: '' };
        if (
          (status.mode === 'adb-nethunter-root' || status.mode === 'adb-nethunter-rootless') &&
          status.authorizedAndroidSerial
        ) {
          const inner =
            status.mode === 'adb-nethunter-root'
              ? `su -c 'nh -r ${spec.safeCommand.replace(/'/g, "'\\''")}'`
              : `nh ${spec.safeCommand.replace(/'/g, "'\\''")}`;
          out = await execFileAsync('adb', ['-s', status.authorizedAndroidSerial, 'shell', inner], {
            timeout: 6000,
          });
        } else {
          out = await execFileAsync(spec.execFile, spec.execArgs, { timeout: 5000 });
        }
        executed.push({
          toolId: spec.id,
          binary: spec.binary,
          toolName: spec.name,
          gotchiName: spec.gotchiName,
          command: step.wrappedCommand,
          ok: true,
          exitCode: 0,
          stdout: (out.stdout || '').slice(0, 1200),
          stderr: (out.stderr || '').slice(0, 600),
          durationMs: Date.now() - t0,
        });
      } catch (err) {
        const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
        executed.push({
          toolId: spec.id,
          binary: spec.binary,
          toolName: spec.name,
          gotchiName: spec.gotchiName,
          command: step.wrappedCommand,
          ok: false,
          exitCode: typeof e.code === 'number' ? e.code : 1,
          stdout: (e.stdout || '').slice(0, 800),
          stderr: (e.stderr || e.message || 'Command exited non-zero').slice(0, 600),
          durationMs: Date.now() - t0,
        });
      }
    }

    return res.json({
      ok: true,
      dryRun: false,
      mode: status.mode,
      netHunterPresent: true,
      missionId,
      executed,
      skippedBinaries: plan.skippedBinaries,
      note:
        executed.length > 0
          ? `Executed ${executed.length} real read-only NetHunter check(s) (${executed.filter((r) => r.ok).length} succeeded).`
          : 'No runnable NetHunter tools were available inside the detected NetHunter environment (zero emulation).',
    });
  });

  app.get('/api/live/ble-scan', async (_req, res) => {
    const adapters = await probeOsAdapters();
    const detections = await scanHostBlePassive(adapters);
    return res.json({
      ok: true,
      hardwareAvailable: adapters.some(
        (a) => a.transport === 'BLE' || a.kind === 'heltec-t114' || a.kind === 'ubertooth-one'
      ),
      detections,
      note:
        detections.length > 0
          ? `Observed ${detections.length} real BLE peripheral(s) from local OS Bluetooth controller(s).`
          : '0 host BLE peripherals returned (zero emulation). Use Web Bluetooth, Ubertooth One (1D50:6002), or Heltec T114 v2 for live passive BLE.',
    });
  });

  app.get('/api/live/ubertooth/status', async (_req, res) => {
    const adapters = await probeOsAdapters();
    const ubertoothAdapters = adapters.filter((a) => a.kind === 'ubertooth-one');
    const bins = ['ubertooth-util', 'ubertooth-btle', 'ubertooth-rx', 'ubertooth-specan'] as const;
    const binaries: Record<string, boolean> = {};
    for (const bin of bins) {
      try {
        await execFileAsync(process.platform === 'win32' ? 'where' : 'which', [bin], { timeout: 1500 });
        binaries[bin] = true;
      } catch {
        binaries[bin] = false;
      }
    }

    let utilInfo: ReturnType<typeof parseUbertoothUtilOutput> | null = null;
    if (ubertoothAdapters.length > 0 && binaries['ubertooth-util']) {
      try {
        const { stdout, stderr } = await execFileAsync('ubertooth-util', ['-v'], { timeout: 3000 });
        utilInfo = parseUbertoothUtilOutput(`${stdout}\n${stderr}`);
      } catch {
        // Device busy or requires plugdev permissions
      }
    }

    return res.json({
      ok: true,
      acceptedUsbIds: ['1d50:6002', '1d50:6003', '1d50:6000', '1d50:6001'],
      hardwareAttached: ubertoothAdapters.length > 0,
      adapters: ubertoothAdapters,
      binaries,
      utilInfo,
      note:
        ubertoothAdapters.length > 0
          ? `Detected physical Ubertooth One (${ubertoothAdapters[0].interfaceOrPort}).`
          : 'Ubertooth One (1D50:6002) accepted by PlatyPiOS USB policy; zero physical device detected on host (attach via USB or WebUSB).',
    });
  });

  app.post('/api/live/ubertooth/run', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawAction = String(body.action ?? 'util-version');
      const allowedActions = new Set<UbertoothActionMode>([
        'util-version',
        'ble-follow',
        'ble-promiscuous',
        'bt-lap-survey',
        'specan-sweep',
        'reset',
      ]);
      const action: UbertoothActionMode = allowedActions.has(rawAction as UbertoothActionMode)
        ? (rawAction as UbertoothActionMode)
        : 'util-version';
      const spec = buildUbertoothArgv({
        action,
        advChannel: body.advChannel !== undefined ? (Number(body.advChannel) as 37 | 38 | 39) : 37,
        targetMac: typeof body.targetMac === 'string' ? body.targetMac : '',
        lowMhz: body.lowMhz !== undefined ? Number(body.lowMhz) : 2402,
        highMhz: body.highMhz !== undefined ? Number(body.highMhz) : 2480,
      });

      const adapters = await probeOsAdapters();
      const hardwareAttached = adapters.some((a) => a.kind === 'ubertooth-one');

      let binExists = false;
      try {
        await execFileAsync(process.platform === 'win32' ? 'where' : 'which', [spec.binary], { timeout: 1500 });
        binExists = true;
      } catch {
        binExists = false;
      }

      if (!binExists || (!hardwareAttached && action !== 'util-version')) {
        return res.json({
          ok: false,
          hardwareAttached,
          binaryInstalled: binExists,
          binary: spec.binary,
          args: spec.args,
          commandLine: spec.commandLine,
          stdout: '',
          stderr: !binExists
            ? `${spec.binary} is not installed on this host (install with: sudo apt install -y ubertooth libbtbb1).`
            : 'No physical Ubertooth One (1D50:6002) detected on host USB bus (zero emulation). Attach Ubertooth One via USB or WebUSB.',
          utilInfo: null,
          blePackets: [],
          btObservations: [],
          specanPoints: [],
        });
      }

      const timeoutMs =
        action === 'ble-follow' || action === 'ble-promiscuous' || action === 'bt-lap-survey' || action === 'specan-sweep'
          ? 4500
          : 3000;

      let stdout = '';
      let stderr = '';
      try {
        const out = await execFileAsync(spec.binary, spec.args, {
          timeout: timeoutMs,
          maxBuffer: 1024 * 1024,
        });
        stdout = out.stdout || '';
        stderr = out.stderr || '';
      } catch (err: unknown) {
        const e = err as { stdout?: string; stderr?: string; killed?: boolean; message?: string };
        stdout = typeof e.stdout === 'string' ? e.stdout : '';
        stderr = typeof e.stderr === 'string' ? e.stderr : '';
        if (!e.killed && !stdout) {
          stderr = stderr || (e.message ?? 'Ubertooth capture exited cleanly with 0 frames.');
        }
      }

      const combined = `${stdout}\n${stderr}`.trim();
      const utilInfo = action === 'util-version' ? parseUbertoothUtilOutput(combined) : null;
      const blePackets =
        action === 'ble-follow' || action === 'ble-promiscuous' ? parseUbertoothBtleOutput(combined) : [];
      const btObservations = action === 'bt-lap-survey' ? parseUbertoothRxOutput(combined) : [];
      const specanPoints = action === 'specan-sweep' ? parseUbertoothSpecanOutput(combined) : [];

      return res.json({
        ok: true,
        hardwareAttached,
        binaryInstalled: binExists,
        binary: spec.binary,
        args: spec.args,
        commandLine: spec.commandLine,
        stdout,
        stderr,
        utilInfo,
        blePackets,
        btObservations,
        specanPoints,
      });
    } catch (err: unknown) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid Ubertooth request',
      });
    }
  });

  app.get('/api/live/biscuit/status', async (_req, res) => {
    const adapters = await probeOsAdapters();
    const biscuitAdapters = adapters.filter((a) => a.kind === 'biscuit-wardriver');
    const candidatePorts =
      process.platform === 'win32'
        ? biscuitAdapters
            .map((a) => a.interfaceOrPort)
            .filter((p) => /^COM\d{1,3}$/i.test(p))
        : BISCUIT_HOST_SERIAL_CANDIDATES.filter((p) => fs.existsSync(p));
    const serialPorts = Array.from(
      new Set([
        ...candidatePorts,
        ...biscuitAdapters
          .map((a) => a.interfaceOrPort)
          .filter((p) => validateBiscuitSerialPortPath(p).valid),
      ])
    );
    const hardwareAttached = biscuitAdapters.length > 0 || serialPorts.length > 0;

    return res.json({
      ok: true,
      acceptedUsbIds: ['303a:1001', '303a:0002', '303a:80c2', '10c4:ea60', '1a86:55d4', '1a86:7523'],
      hardwareAttached,
      adapters: biscuitAdapters,
      serialPorts,
      defaultBaudRate: 115200,
      note: hardwareAttached
        ? `Detected physical Biscuit / Biscuit Pro wardriver (${serialPorts[0] || biscuitAdapters[0]?.interfaceOrPort}).`
        : 'Biscuit & Biscuit Pro (303A:1001/0002/80C2, CP210x, CH9102) accepted by PlatyPiOS; 0 physical boards attached on host (attach via USB-C or Web Serial).',
    });
  });

  app.post('/api/live/biscuit/capture', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const allowedCommands = new Set<BiscuitSerialCommand>([
        'INFO',
        'STATUS',
        'GPS STATUS',
        'SCAN START',
        'SCAN STOP',
        'EXPORT WIGLE',
      ]);
      const rawCommand = String(body.command ?? 'STATUS').trim().toUpperCase();
      const command: BiscuitSerialCommand = allowedCommands.has(rawCommand as BiscuitSerialCommand)
        ? (rawCommand as BiscuitSerialCommand)
        : 'STATUS';
      const cmdPayload = buildBiscuitSerialCommand(command);

      let requestedPort = '';
      if (typeof body.portPath === 'string' && body.portPath.trim()) {
        const check = validateBiscuitSerialPortPath(body.portPath);
        if (!check.valid) {
          return res.status(400).json({ ok: false, error: check.error });
        }
        requestedPort = check.sanitized;
      }

      const adapters = await probeOsAdapters();
      const biscuitAdapters = adapters.filter((a) => a.kind === 'biscuit-wardriver');
      const existingPorts =
        process.platform === 'win32'
          ? biscuitAdapters
              .map((a) => a.interfaceOrPort)
              .filter((p) => validateBiscuitSerialPortPath(p).valid)
          : BISCUIT_HOST_SERIAL_CANDIDATES.filter((p) => fs.existsSync(p));
      const targetPort = requestedPort || existingPorts[0] || '';

      if (!targetPort || (process.platform !== 'win32' && !fs.existsSync(targetPort))) {
        return res.json({
          ok: false,
          hardwareAttached: biscuitAdapters.length > 0,
          portPath: targetPort || null,
          command,
          entries: [],
          gpsFix: null,
          statusLines: [],
          modelDetected: null,
          rawOutput: '',
          note: 'No physical Biscuit / Biscuit Pro serial port attached (zero emulation). Connect USB-C (/dev/platypi-biscuit, /dev/ttyACM*, COM*) or import MicroSD .CSV/.LOG.',
        });
      }

      let rawOutput = '';
      if (process.platform === 'win32') {
        try {
          const { stdout } = await execFileAsync(
            'powershell.exe',
            [
              '-NoProfile',
              '-Command',
              "$p = New-Object System.IO.Ports.SerialPort $env:PLATYPI_BISCUIT_PORT,115200,'None',8,'One'; $p.ReadTimeout = 1800; $p.WriteTimeout = 1500; $p.Open(); try { $p.Write($env:PLATYPI_BISCUIT_CMD); Start-Sleep -Milliseconds 900; $p.ReadExisting() } finally { $p.Close() }",
            ],
            {
              timeout: 4500,
              env: {
                ...process.env,
                PLATYPI_BISCUIT_PORT: targetPort,
                PLATYPI_BISCUIT_CMD: cmdPayload,
              },
            }
          );
          rawOutput = stdout || '';
        } catch {
          rawOutput = '';
        }
      } else {
        try {
          await execFileAsync('stty', ['-F', targetPort, '115200', 'raw', '-echo'], { timeout: 1500 });
        } catch {
          // Ignore stty option variance across Linux/macOS
        }
        try {
          await fs.promises.writeFile(targetPort, cmdPayload, 'utf8');
        } catch {
          // Port may be read-only without dialout perms
        }
        try {
          const { stdout } = await execFileAsync('timeout', ['2.0', 'cat', targetPort], {
            timeout: 3000,
            maxBuffer: 512 * 1024,
          });
          rawOutput = stdout || '';
        } catch (err: unknown) {
          const e = err as { stdout?: string };
          rawOutput = typeof e.stdout === 'string' ? e.stdout : '';
        }
      }

      const parsed = parseBiscuitTelemetryStream(rawOutput);
      return res.json({
        ok: true,
        hardwareAttached: true,
        portPath: targetPort,
        command,
        ...parsed,
        rawOutput: rawOutput.slice(0, 8192),
        note:
          parsed.entries.length > 0
            ? `Captured ${parsed.entries.length} real Biscuit telemetry entry(ies) from ${targetPort}.`
            : `Serial bridge ${targetPort} responded to ${command} with ${parsed.statusLines.length} line(s) and 0 Wi-Fi/BLE entries.`,
      });
    } catch (err: unknown) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid Biscuit serial capture request',
      });
    }
  });

  app.get('/api/live/fusion-scan', async (_req, res) => {
    const nowIso = new Date().toISOString();
    const adapters = await probeOsAdapters();
    const wifiDetections: Array<Record<string, unknown>> = [];
    let gpsFix: Record<string, unknown> | null = null;

    // 1. Scan host internal & external USB Wi-Fi adapters (including Android Termux when present)
    try {
      if (process.platform === 'win32') {
        const { stdout } = await execFileAsync('netsh', ['wlan', 'show', 'networks', 'mode=bssid'], {
          timeout: 4500,
          maxBuffer: 1024 * 1024,
        });
        const parsed = parseNetshWlanNetworks(stdout, nowIso);
        const hasUsbWifi = adapters.some((a) => a.kind === 'wifi-usb');
        for (const d of parsed) {
          wifiDetections.push({
            ...d,
            sensorSource: hasUsbWifi ? 'usb-wifi-adapter' : 'host-internal-wifi',
            adapterName: hasUsbWifi ? 'Windows External USB Wi-Fi' : 'Windows Internal Wi-Fi',
          });
        }
      } else if (process.env.TERMUX_VERSION || fs.existsSync('/data/data/com.termux')) {
        try {
          const { stdout } = await execFileAsync('termux-wifi-scaninfo', [], { timeout: 4500 });
          const rows = JSON.parse(stdout || '[]') as Array<Record<string, unknown>>;
          for (const row of rows) {
            const bssid = String(row.bssid || '').toUpperCase();
            if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(bssid)) continue;
            const freq = Number(row.frequency_mhz) || 2412;
            wifiDetections.push({
              id: `termux-wifi-${bssid.replace(/:/g, '').toLowerCase()}`,
              transport: 'WIFI',
              category: 'wifi-ap',
              label: String(row.ssid || '<Hidden SSID>'),
              identifier: bssid,
              vendor: 'Android Internal Wi-Fi',
              band: freq >= 5900 ? '6 GHz' : freq >= 4900 ? '5 GHz' : '2.4 GHz',
              channelOrUuid: `${freq} MHz`,
              securityOrClass: String(row.capabilities || 'WPA2'),
              rssiDbm: Number(row.rssi) || -70,
              matchedSignature: null,
              source: 'os-wifi-scan',
              sensorSource: 'host-internal-wifi',
              adapterName: 'Phone Internal Wi-Fi (Termux)',
              observedAtIso: nowIso,
            });
          }
        } catch {
          // termux-wifi-scaninfo optional
        }
        try {
          const { stdout } = await execFileAsync('termux-location', ['-p', 'gps', '-r', 'last'], { timeout: 4500 });
          const loc = JSON.parse(stdout || '{}') as Record<string, unknown>;
          if (Number.isFinite(Number(loc.latitude)) && Number.isFinite(Number(loc.longitude))) {
            gpsFix = {
              lat: Number(loc.latitude),
              lon: Number(loc.longitude),
              altitudeM: Number.isFinite(Number(loc.altitude)) ? Number(loc.altitude) : null,
              accuracyM: Number.isFinite(Number(loc.accuracy)) ? Number(loc.accuracy) : 8,
              satellites: null,
              source: 'phone-internal-gps',
              label: 'Phone Internal GPS (Termux)',
              updatedAtIso: nowIso,
            };
          }
        } catch {
          // termux-location optional
        }
      } else if (process.platform === 'darwin') {
        try {
          const { stdout } = await execFileAsync(
            '/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport',
            ['-s'],
            { timeout: 5000, maxBuffer: 1024 * 1024 }
          );
          for (const d of parseMacAirportScan(stdout, nowIso)) {
            wifiDetections.push({
              ...d,
              sensorSource: 'host-internal-wifi',
              adapterName: 'macOS Built-In Wi-Fi (AirPort)',
            });
          }
        } catch {
          try {
            const { stdout } = await execFileAsync('system_profiler', ['SPAirPortDataType'], {
              timeout: 5500,
              maxBuffer: 2 * 1024 * 1024,
            });
            for (const d of parseMacSystemProfilerAirport(stdout, nowIso)) {
              wifiDetections.push({
                ...d,
                sensorSource: 'host-internal-wifi',
                adapterName: 'macOS Built-In Wi-Fi (en0)',
              });
            }
          } catch {
            // macOS profiler fallback unavailable
          }
        }
      } else {
        const wifiIfaces = adapters.filter((a) => a.transport === 'WIFI');
        if (wifiIfaces.length > 0) {
          for (const iface of wifiIfaces) {
            const src: SensorSourceId = iface.kind === 'wifi-usb' ? 'usb-wifi-adapter' : 'host-internal-wifi';
            try {
              const { stdout } = await execFileAsync(
                'nmcli',
                ['-t', '-f', 'SSID,BSSID,SIGNAL,CHAN,FREQ,SECURITY', 'dev', 'wifi', 'list', 'ifname', iface.interfaceOrPort],
                { timeout: 4000, maxBuffer: 1024 * 1024 }
              );
              for (const d of parseNmcliWifiList(stdout, nowIso)) {
                wifiDetections.push({ ...d, sensorSource: src, adapterName: iface.name });
              }
            } catch {
              try {
                const { stdout } = await execFileAsync('iw', ['dev', iface.interfaceOrPort, 'scan'], {
                  timeout: 5000,
                  maxBuffer: 2 * 1024 * 1024,
                });
                for (const d of parseLinuxIwScan(stdout, nowIso)) {
                  wifiDetections.push({ ...d, sensorSource: src, adapterName: iface.name });
                }
              } catch {
                // Skip unreadable interface
              }
            }
          }
        } else {
          const { stdout } = await execFileAsync(
            'nmcli',
            ['-t', '-f', 'SSID,BSSID,SIGNAL,CHAN,FREQ,SECURITY', 'dev', 'wifi', 'list'],
            { timeout: 4500, maxBuffer: 1024 * 1024 }
          );
          for (const d of parseNmcliWifiList(stdout, nowIso)) {
            wifiDetections.push({ ...d, sensorSource: 'host-internal-wifi', adapterName: 'Host Internal Wi-Fi' });
          }
        }
      }
    } catch {
      // No local Wi-Fi hardware exposed
    }

    // 2. Scan host internal & external USB BLE controllers
    const bleDetections = await scanHostBlePassive(adapters);
    const detections = [...wifiDetections, ...bleDetections];

    return res.json({
      ok: true,
      adapters,
      detections,
      gpsFix,
      usingBuiltInFallback: !adapters.some((a) => a.kind === 'wifi-usb' || a.kind === 'ble-usb' || a.kind === 'heltec-t114'),
      note:
        detections.length > 0
          ? `Fused ${detections.length} live signal(s) across ${adapters.length} local adapter(s).`
          : `Probed ${adapters.length} local OS adapter(s); 0 host radio frames returned (zero emulation). Built-in Host GPS, ADS-B Flights, Satellites & WebBLE remain active.`,
    });
  });

  // REAL-SIGNAL HOST FALLBACK: Auto-resolve host GPS/GNSS or host built-in network coordinates when external GPS peripherals are absent
  app.get('/api/live/host-location', async (_req, res) => {
    const nowIso = new Date().toISOString();

    // 1. Try local Linux gpsd / gpspipe daemon if present
    if (process.platform === 'linux') {
      try {
        const { stdout } = await execFileAsync('gpspipe', ['-w', '-n', '5'], { timeout: 2200 });
        const parsed = parseGpsdSkyOrTpv(stdout);
        if (parsed.fix) {
          return res.json({
            ok: true,
            usingBuiltInFallback: false,
            fix: parsed.fix,
            localGnssSatellites: parsed.satellites,
            updatedAtIso: nowIso,
          });
        }
      } catch {
        // gpspipe not installed or gpsd not running
      }

      if (process.env.TERMUX_VERSION || fs.existsSync('/data/data/com.termux')) {
        try {
          const { stdout } = await execFileAsync('termux-location', ['-p', 'gps', '-r', 'last'], { timeout: 3500 });
          const loc = JSON.parse(stdout || '{}') as Record<string, unknown>;
          const lat = Number(loc.latitude);
          const lon = Number(loc.longitude);
          if (Number.isFinite(lat) && Number.isFinite(lon)) {
            const fix: HostLocationFix = {
              lat,
              lon,
              accuracyM: Number.isFinite(Number(loc.accuracy)) ? Math.round(Number(loc.accuracy)) : 12,
              source: 'termux-gps',
              label: 'Android Built-In GPS (Termux)',
            };
            return res.json({ ok: true, usingBuiltInFallback: true, fix, localGnssSatellites: [], updatedAtIso: nowIso });
          }
        } catch {
          // termux-location unavailable
        }
      }
    }

    // 2. Try Windows Built-In Location Stack (GeoCoordinateWatcher)
    if (process.platform === 'win32') {
      try {
        const psScript =
          'Add-Type -AssemblyName System.Device; $w = New-Object System.Device.Location.GeoCoordinateWatcher; $w.TryStart($false, [TimeSpan]::FromMilliseconds(2200)) | Out-Null; Start-Sleep -Milliseconds 900; $p = $w.Position.Location; if (-not $p.IsUnknown) { "$($p.Latitude),$($p.Longitude),$($p.HorizontalAccuracy)" }';
        const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript], { timeout: 4200 });
        const winFix = parseWinGeoCoordinateOutput(stdout);
        if (winFix) {
          return res.json({ ok: true, usingBuiltInFallback: true, fix: winFix, localGnssSatellites: [], updatedAtIso: nowIso });
        }
      } catch {
        // Windows location service disabled/unavailable
      }
    }

    // 3. Fallback to host built-in network geolocation (real IP geo lookup via hardcoded HTTPS endpoints)
    const geoProviders = ['https://ipwho.is/', 'https://ipapi.co/json/'];
    for (const url of geoProviders) {
      try {
        const geoRes = await fetch(url, {
          headers: { 'User-Agent': 'PlatyPi-HostLocation/1.0' },
          signal: AbortSignal.timeout(4000),
        });
        if (!geoRes.ok) continue;
        const payload = (await geoRes.json()) as Record<string, unknown>;
        const fix = parsePublicIpGeoResponse(payload);
        if (fix) {
          return res.json({
            ok: true,
            usingBuiltInFallback: true,
            fix,
            localGnssSatellites: [],
            updatedAtIso: nowIso,
          });
        }
      } catch {
        // Try next geo provider
      }
    }

    return res.json({
      ok: false,
      usingBuiltInFallback: true,
      fix: null,
      localGnssSatellites: [],
      note: 'Unable to resolve host OS or network coordinates automatically. Use browser GPS or enter Lat/Lon.',
    });
  });

  // REAL-SIGNAL SATELLITE & GNSS COLLECTOR: Propagates live CelesTrak GP + ISS + optional local gpsd SKY observations
  interface SatFeedCacheEntry {
    fetchedAtMs: number;
    records: CelesTrakGpRecord[];
  }
  const celestrakCache = new Map<string, SatFeedCacheEntry>();
  const CELESTRAK_URLS: Record<Exclude<SatelliteGroupFilter, 'all'>, { url: string; limit: number }> = {
    stations: { url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=json', limit: 12 },
    weather: { url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=weather&FORMAT=json', limit: 16 },
    gnss: { url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=gps-ops&FORMAT=json', limit: 16 },
    amateur: { url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=amateur&FORMAT=json', limit: 14 },
  };

  app.get('/api/live/satellites', async (req, res) => {
    const qLat = Number(req.query.lat);
    const qLon = Number(req.query.lon);
    const hasCoords =
      req.query.lat !== undefined &&
      req.query.lon !== undefined &&
      Number.isFinite(qLat) &&
      Number.isFinite(qLon) &&
      Math.abs(qLat) <= 90 &&
      Math.abs(qLon) <= 180;

    if (!hasCoords) {
      return res.json({
        ok: true,
        source: 'area-required',
        usingBuiltInFallback: true,
        aboveHorizonCount: 0,
        localGnssCount: 0,
        satellites: [],
        note: 'Host coordinates are required to compute overhead satellite azimuth, elevation, and pass quality.',
      });
    }

    const rawGroup = String(req.query.group || 'all').toLowerCase();
    const group: SatelliteGroupFilter =
      rawGroup === 'gnss' || rawGroup === 'weather' || rawGroup === 'stations' || rawGroup === 'amateur'
        ? rawGroup
        : 'all';

    const nowMs = Date.now();
    const collected: LiveSatelliteTrack[] = [];
    let localGnssSatellites: LocalGnssSatObservation[] = [];

    // 1. Probe local gpsd SKY observations if running on host
    if (process.platform === 'linux') {
      try {
        const { stdout } = await execFileAsync('gpspipe', ['-w', '-n', '6'], { timeout: 2000 });
        const gpsd = parseGpsdSkyOrTpv(stdout);
        localGnssSatellites = gpsd.satellites;
        collected.push(...buildTracksFromLocalGnss(gpsd.satellites, qLat, qLon, 'gpsd-local'));
      } catch {
        // No local gpsd daemon
      }
    }

    // 2. Fetch live orbital GP sets from CelesTrak (cached 90s)
    const targetGroups: Array<Exclude<SatelliteGroupFilter, 'all'>> =
      group === 'all' ? ['stations', 'weather', 'gnss', 'amateur'] : [group];

    let celestrakHit = false;
    await Promise.all(
      targetGroups.map(async (gKey) => {
        const spec = CELESTRAK_URLS[gKey];
        let records: CelesTrakGpRecord[] = [];
        const cached = celestrakCache.get(gKey);
        if (cached && nowMs - cached.fetchedAtMs < 90_000) {
          records = cached.records;
        } else {
          try {
            const upstream = await fetch(spec.url, {
              headers: { 'User-Agent': 'PlatyPi-SatelliteTracker/1.0' },
              signal: AbortSignal.timeout(5500),
            });
            if (upstream.ok) {
              const json = await upstream.json();
              if (Array.isArray(json)) {
                records = json.slice(0, spec.limit) as CelesTrakGpRecord[];
                celestrakCache.set(gKey, { fetchedAtMs: nowMs, records });
              }
            }
          } catch {
            if (cached) records = cached.records;
          }
        }

        if (records.length > 0) {
          celestrakHit = true;
          for (const gp of records) {
            const track = propagateCelesTrakGpRecord(gp, qLat, qLon, nowMs, gKey);
            if (track) collected.push(track);
          }
        }
      })
    );

    // 3. Also poll live ISS real-time telemetry (wheretheiss.at) if stations absent or as precision anchor
    if ((group === 'all' || group === 'stations') && !collected.some((s) => s.noradId === 25544)) {
      try {
        const issRes = await fetch('https://api.wheretheiss.at/v1/satellites/25544', {
          headers: { 'User-Agent': 'PlatyPi-SatelliteTracker/1.0' },
          signal: AbortSignal.timeout(4500),
        });
        if (issRes.ok) {
          const issJson = (await issRes.json()) as IssWhereTelemetry;
          const issTrack = buildTrackFromWhereTheIss(issJson, qLat, qLon);
          if (issTrack) collected.push(issTrack);
        }
      } catch {
        // Optional fallback
      }
    }

    // Deduplicate by NORAD ID and sort with above-horizon highest-elevation passes first
    const deduped = new Map<number, LiveSatelliteTrack>();
    for (const sat of collected) {
      const existing = deduped.get(sat.noradId);
      if (!existing || sat.source === 'gpsd-local') {
        deduped.set(sat.noradId, sat);
      }
    }
    const satellites = Array.from(deduped.values()).sort((a, b) => b.elevationDeg - a.elevationDeg);
    const aboveHorizonCount = satellites.filter((s) => s.elevationDeg >= 0).length;

    return res.json({
      ok: true,
      source:
        localGnssSatellites.length > 0
          ? 'gpsd-local+celestrak-gp'
          : celestrakHit
            ? 'celestrak-gp'
            : satellites.length > 0
              ? 'wheretheiss-live'
              : 'offline',
      usingBuiltInFallback: localGnssSatellites.length === 0,
      observer: { lat: qLat, lon: qLon },
      aboveHorizonCount,
      localGnssCount: localGnssSatellites.length,
      totalTracked: satellites.length,
      satellites,
      note:
        satellites.length > 0
          ? `Resolved ${satellites.length} live orbital/GNSS spacecraft (${aboveHorizonCount} currently above horizon) using host coordinates & clock.`
          : 'Live orbital feeds unreachable right now (0 satellites plotted — zero simulation).',
    });
  });

  // REAL-SIGNAL ONLY: Live ADS-B aircraft, helicopters & UAS strictly inside the user's selected area
  app.get('/api/live/airspace', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const radiusNm = Math.max(5, Math.min(250, Number(req.query.radiusNm) || 40));
    const maxDistanceM = radiusNm * 1852;

    if (
      req.query.lat === undefined ||
      req.query.lon === undefined ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      Math.abs(lat) > 90 ||
      Math.abs(lon) > 180
    ) {
      return res.status(400).json({ error: 'Valid lat and lon query parameters are required for the selected area.' });
    }

    // 1. Optional local RTL-SDR / HackRF dump1090 / readsb JSON feed if configured in .env
    const localDump1090 = process.env.DUMP1090_URL?.trim();
    if (localDump1090 && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(localDump1090)) {
      try {
        const localRes = await fetch(localDump1090, { signal: AbortSignal.timeout(2500) });
        if (localRes.ok) {
          const data = (await localRes.json()) as { aircraft?: unknown[] };
          const aircraft = parseAdsbAircraftList(
            Array.isArray(data.aircraft) ? data.aircraft : [],
            lat,
            lon,
            'local-dump1090'
          ).filter((ac) => ac.distanceM <= maxDistanceM);
          return res.json({
            ok: true,
            source: 'local-dump1090',
            aircraft,
            note: `Live local 1090 MHz SDR receiver reported ${aircraft.length} aircraft/helicopters inside your ${radiusNm} NM selected area.`,
          });
        }
      } catch {
        // Fall through to live public ADS-B feed
      }
    }

    // 2. Keyless public ADS-B feeds: adsb.lol -> opendata.adsb.fi -> airplanes.live -> OpenSky
    const publicProviders: Array<{
      url: string;
      source: 'adsb.lol' | 'adsb.fi' | 'airplanes.live';
      extract: (json: Record<string, unknown>) => unknown[];
    }> = [
      {
        url: `https://api.adsb.lol/v2/point/${lat.toFixed(4)}/${lon.toFixed(4)}/${radiusNm}`,
        source: 'adsb.lol',
        extract: (d) => (Array.isArray(d.ac) ? d.ac : []),
      },
      {
        url: `https://opendata.adsb.fi/api/v2/lat/${lat.toFixed(4)}/lon/${lon.toFixed(4)}/dist/${radiusNm}`,
        source: 'adsb.fi',
        extract: (d) => (Array.isArray(d.aircraft) ? d.aircraft : []),
      },
      {
        url: `https://api.airplanes.live/v2/point/${lat.toFixed(4)}/${lon.toFixed(4)}/${radiusNm}`,
        source: 'airplanes.live',
        extract: (d) => (Array.isArray(d.ac) ? d.ac : []),
      },
    ];

    for (const provider of publicProviders) {
      try {
        const upstream = await fetch(provider.url, {
          headers: { 'User-Agent': 'PlatyPi-LiveADSB/1.1' },
          signal: AbortSignal.timeout(5500),
        });
        if (upstream.ok) {
          const data = (await upstream.json()) as Record<string, unknown>;
          const aircraft = parseAdsbAircraftList(
            provider.extract(data),
            lat,
            lon,
            provider.source
          ).filter((ac) => ac.distanceM <= maxDistanceM);
          return res.json({
            ok: true,
            source: provider.source,
            aircraft,
            note: `Live ADS-B feed (${provider.source}) detected ${aircraft.length} real aircraft & helicopters inside your ${radiusNm} NM selected area.`,
          });
        }
      } catch {
        // Try next public ADS-B provider
      }
    }

    // 3. Fallback: OpenSky Network public live ADS-B bounding box strictly trimmed to radiusNm
    try {
      const degPad = Math.max(0.25, radiusNm / 60);
      const url = `https://opensky-network.org/api/states/all?lamin=${(lat - degPad).toFixed(4)}&lomin=${(lon - degPad).toFixed(4)}&lamax=${(lat + degPad).toFixed(4)}&lomax=${(lon + degPad).toFixed(4)}`;
      const upstream = await fetch(url, {
        headers: { 'User-Agent': 'PlatyPi-LiveADSB/1.1' },
        signal: AbortSignal.timeout(6500),
      });
      if (upstream.ok) {
        const data = (await upstream.json()) as { states?: unknown[] | null };
        const aircraft = parseOpenSkyStates(
          Array.isArray(data.states) ? data.states : [],
          lat,
          lon
        ).filter((ac) => ac.distanceM <= maxDistanceM);
        return res.json({
          ok: true,
          source: 'opensky',
          aircraft,
          note: `Live OpenSky ADS-B feed detected ${aircraft.length} real aircraft inside your ${radiusNm} NM selected area.`,
        });
      }
    } catch {
      // Offline / upstream unreachable
    }

    return res.json({
      ok: true,
      source: 'offline',
      aircraft: [],
      note: 'No live ADS-B feed reachable right now for your selected area (0 aircraft displayed — zero simulation). Connect RTL-SDR dump1090 or check internet access.',
    });
  });

  // REAL-SIGNAL ONLY: Selected-area 3D Globe ADS-B tracks (NEVER fetches out-of-area / random global flights)
  app.get('/api/live/global-airspace', async (req, res) => {
    const qLat = Number(req.query.lat);
    const qLon = Number(req.query.lon);
    const radiusNm = Math.max(5, Math.min(250, Number(req.query.radiusNm) || 40));
    const maxDistanceM = radiusNm * 1852;
    const hasUserCoords =
      req.query.lat !== undefined &&
      req.query.lon !== undefined &&
      Number.isFinite(qLat) &&
      Number.isFinite(qLon) &&
      Math.abs(qLat) <= 90 &&
      Math.abs(qLon) <= 180;

    if (!hasUserCoords) {
      return res.json({
        ok: true,
        source: 'area-required',
        aircraft: [],
        note: 'Select an area (Use My Real GPS or Lat/Lon + Radius) to receive live ADS-B data for that area only.',
      });
    }

    const localDump1090 = process.env.DUMP1090_URL?.trim();
    if (localDump1090 && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(localDump1090)) {
      try {
        const localRes = await fetch(localDump1090, { signal: AbortSignal.timeout(2500) });
        if (localRes.ok) {
          const data = (await localRes.json()) as { aircraft?: unknown[] };
          const aircraft = parseAdsbAircraftList(
            Array.isArray(data.aircraft) ? data.aircraft : [],
            qLat,
            qLon,
            'local-dump1090'
          ).filter((ac) => ac.distanceM <= maxDistanceM);
          return res.json({
            ok: true,
            source: 'local-dump1090',
            aircraft,
            note: `Loaded ${aircraft.length} live local 1090 MHz ADS-B aircraft inside your ${radiusNm} NM selected area.`,
          });
        }
      } catch {
        // Fall through to public ADS-B
      }
    }

    const publicProviders: Array<{
      url: string;
      source: 'adsb.lol' | 'adsb.fi' | 'airplanes.live';
      extract: (json: Record<string, unknown>) => unknown[];
    }> = [
      {
        url: `https://api.adsb.lol/v2/point/${qLat.toFixed(4)}/${qLon.toFixed(4)}/${radiusNm}`,
        source: 'adsb.lol',
        extract: (d) => (Array.isArray(d.ac) ? d.ac : []),
      },
      {
        url: `https://opendata.adsb.fi/api/v2/lat/${qLat.toFixed(4)}/lon/${qLon.toFixed(4)}/dist/${radiusNm}`,
        source: 'adsb.fi',
        extract: (d) => (Array.isArray(d.aircraft) ? d.aircraft : []),
      },
      {
        url: `https://api.airplanes.live/v2/point/${qLat.toFixed(4)}/${qLon.toFixed(4)}/${radiusNm}`,
        source: 'airplanes.live',
        extract: (d) => (Array.isArray(d.ac) ? d.ac : []),
      },
    ];

    for (const provider of publicProviders) {
      try {
        const upstream = await fetch(provider.url, {
          headers: { 'User-Agent': 'PlatyPi-LiveADSB/1.1' },
          signal: AbortSignal.timeout(5500),
        });
        if (upstream.ok) {
          const data = (await upstream.json()) as Record<string, unknown>;
          const parsed = parseAdsbAircraftList(
            provider.extract(data),
            qLat,
            qLon,
            provider.source
          ).filter((ac) => ac.distanceM <= maxDistanceM);
          return res.json({
            ok: true,
            source: provider.source,
            aircraft: parsed,
            note: `Loaded ${parsed.length} live ADS-B (${provider.source}) aircraft strictly inside your ${radiusNm} NM selected area.`,
          });
        }
      } catch {
        // Try next public ADS-B provider
      }
    }

    try {
      const degPad = Math.max(0.25, radiusNm / 60);
      const lamin = Math.max(-85, qLat - degPad).toFixed(4);
      const lamax = Math.min(85, qLat + degPad).toFixed(4);
      const lomin = Math.max(-180, qLon - degPad).toFixed(4);
      const lomax = Math.min(180, qLon + degPad).toFixed(4);
      const upstream = await fetch(
        `https://opensky-network.org/api/states/all?lamin=${lamin}&lomin=${lomin}&lamax=${lamax}&lomax=${lomax}`,
        {
          headers: { 'User-Agent': 'PlatyPi-LiveADSB/1.1' },
          signal: AbortSignal.timeout(6500),
        }
      );
      if (upstream.ok) {
        const data = (await upstream.json()) as { states?: unknown[] | null };
        const parsed = parseOpenSkyStates(
          Array.isArray(data.states) ? data.states : [],
          qLat,
          qLon
        ).filter((ac) => ac.distanceM <= maxDistanceM);
        return res.json({
          ok: true,
          source: 'opensky',
          aircraft: parsed,
          note: `Loaded ${parsed.length} live OpenSky ADS-B aircraft strictly inside your ${radiusNm} NM selected area.`,
        });
      }
    } catch {
      // Offline
    }

    return res.json({
      ok: true,
      source: 'offline',
      aircraft: [],
      note: 'Selected-area live ADS-B feed unavailable right now (0 aircraft displayed — zero simulation).',
    });
  });

  // REAL-SIGNAL ONLY: Probe plugged-in HackRF One and RTL-SDR hardware via local OS tools
  app.get('/api/live/sdr-probe', async (_req, res) => {
    const devices: Array<{
      adapterId: SdrAdapterId;
      name: string;
      connected: boolean;
      details: string;
    }> = [];

    try {
      const { stdout } = await execFileAsync('hackrf_info', [], { timeout: 3000 });
      if (/Found HackRF|Serial number/i.test(stdout)) {
        const serialMatch = stdout.match(/Serial number:\s*([^\r\n]+)/i);
        devices.push({
          adapterId: 'hackrf-one',
          name: 'Great Scott Gadgets HackRF One',
          connected: true,
          details: serialMatch ? `Serial ${serialMatch[1].trim()}` : 'HackRF One online via libhackrf',
        });
      }
    } catch {
      // HackRF not attached or hackrf_info not installed
    }

    try {
      const { stdout, stderr } = await execFileAsync('rtl_test', ['-t'], { timeout: 3000 });
      const combined = `${stdout}\n${stderr}`;
      if (/Found \d+ device/i.test(combined) && !/No supported devices found/i.test(combined)) {
        const isV4 = /R828D|Blog V4/i.test(combined);
        const lineMatch = combined.match(/0:\s+([^\r\n]+)/);
        devices.push({
          adapterId: isV4 ? 'rtl-sdr-v4' : 'rtl-sdr-v3',
          name: isV4 ? 'RTL-SDR Blog v4' : 'RTL-SDR RTL2832U',
          connected: true,
          details: lineMatch ? lineMatch[1].trim() : 'RTL-SDR dongle detected via rtl_test',
        });
      }
    } catch {
      // RTL-SDR not attached or rtl_test not installed
    }

    return res.json({
      ok: true,
      devices,
      note:
        devices.length > 0
          ? `Detected ${devices.length} physical SDR adapter(s) connected to this host.`
          : 'No HackRF One or RTL-SDR dongle detected on this host. Plug in your SDR over USB (with Zadig WinUSB on Windows or libhackrf/rtl-sdr on Linux) or use WebUSB / import a real sweep CSV.',
    });
  });

  // REAL-SIGNAL ONLY: Execute receive-only hardware spectrum sweep (hackrf_sweep or rtl_power)
  app.post('/api/live/sdr-sweep', async (req, res) => {
    const adapterId = String(req.body?.adapterId ?? 'hackrf-one') as SdrAdapterId;
    const startMhz = Number(req.body?.startMhz);
    const endMhz = Number(req.body?.endMhz);
    const binWidthKhz = Number(req.body?.binWidthKhz) || 250;
    const lnaGainDb = Number(req.body?.lnaGainDb) || 24;

    const validation = validateSdrSweepConfig({
      adapterId,
      startMhz,
      endMhz,
      binWidthKhz,
      lnaGainDb,
      policyMode: 'receive-only',
    });

    if (!validation.valid) {
      return res.status(400).json({ error: validation.errors.join(' ') });
    }

    try {
      if (adapterId === 'hackrf-one') {
        const { stdout } = await execFileAsync(
          'hackrf_sweep',
          [
            '-f',
            `${Math.round(startMhz)}:${Math.round(endMhz)}`,
            '-w',
            String(Math.round(binWidthKhz * 1000)),
            '-l',
            String(Math.round(lnaGainDb)),
            '-g',
            '20',
            '-1',
          ],
          { timeout: 8000, maxBuffer: 4 * 1024 * 1024 }
        );
        const frame = parseHackrfSweepCsv(stdout);
        if (!frame) {
          return res.status(502).json({ error: 'hackrf_sweep returned no parseable FFT bins.' });
        }
        return res.json({
          ok: true,
          adapterId,
          frame,
          note: `Captured ${frame.binsDbm.length} live RF bins (${frame.startMhz}–${frame.endMhz} MHz) from HackRF One.`,
        });
      }

      const { stdout } = await execFileAsync(
        'rtl_power',
        [
          '-f',
          `${startMhz}M:${endMhz}M:${Math.round(binWidthKhz)}k`,
          '-g',
          String(Math.round(lnaGainDb)),
          '-1',
          '-',
        ],
        { timeout: 8000, maxBuffer: 4 * 1024 * 1024 }
      );
      const frames = parseRtlPowerCsv(stdout);
      if (frames.length === 0) {
        return res.status(502).json({ error: 'rtl_power returned no parseable FFT bins.' });
      }
      return res.json({
        ok: true,
        adapterId,
        frame: frames[0],
        note: `Captured ${frames[0].binsDbm.length} live RF bins (${frames[0].startMhz}–${frames[0].endMhz} MHz) from RTL-SDR.`,
      });
    } catch {
      return res.status(503).json({
        error: `No physical ${adapterId === 'hackrf-one' ? 'HackRF One (hackrf_sweep)' : 'RTL-SDR (rtl_power)'} hardware responded on this host. Plug in the USB SDR on your local machine (or import a real .csv hardware sweep below). Zero emulated peaks are generated.`,
      });
    }
  });

  // REAL-SIGNAL ONLY: Detect Wireshark GUI, tshark CLI, dumpcap, and Npcap / libpcap driver on host OS
  async function resolveTrustedBinary(winName: string, unixName: string): Promise<string | null> {
    const isWin = process.platform === 'win32';
    const exeName = isWin ? winName : unixName;
    const candidateDirs = isWin
      ? [
          path.resolve(__dirname, 'bin', 'win-x64'),
          path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Wireshark'),
          path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Wireshark'),
        ]
      : [
          path.resolve(__dirname, 'bin', process.arch === 'arm64' ? 'linux-arm64' : 'linux-x64'),
          '/usr/bin',
          '/usr/local/bin',
        ];

    for (const dir of candidateDirs) {
      const candidate = path.join(dir, exeName);
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }

    try {
      const locator = isWin ? 'where' : 'which';
      const { stdout } = await execFileAsync(locator, [exeName], { timeout: 2000 });
      const firstLine = stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
      if (firstLine && fs.existsSync(firstLine)) {
        return firstLine;
      }
    } catch {
      // Not on PATH
    }
    return null;
  }

  async function probeWiresharkAndNpcap(): Promise<WiresharkStatusResponse> {
    const isWin = process.platform === 'win32';
    const [wiresharkPath, tsharkPath, dumpcapPath] = await Promise.all([
      resolveTrustedBinary('Wireshark.exe', 'wireshark'),
      resolveTrustedBinary('tshark.exe', 'tshark'),
      resolveTrustedBinary('dumpcap.exe', 'dumpcap'),
    ]);

    let tsharkVersion: string | null = null;
    if (tsharkPath) {
      try {
        const { stdout } = await execFileAsync(tsharkPath, ['--version'], { timeout: 2500 });
        tsharkVersion = stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? null;
      } catch {
        tsharkVersion = null;
      }
    }

    let npcapInstalled = false;
    let npcapServiceState = 'Not detected';
    let driverLabel = isWin ? 'Npcap Kernel Driver (Windows)' : 'libpcap / dumpcap (Linux/Pi 5)';

    if (isWin) {
      const windir = process.env.WINDIR || 'C:\\Windows';
      const npcapDll = path.join(windir, 'System32', 'Npcap', 'wpcap.dll');
      npcapInstalled = fs.existsSync(npcapDll);
      if (npcapInstalled) {
        npcapServiceState = 'Installed (wpcap.dll)';
        try {
          const { stdout } = await execFileAsync('sc', ['query', 'npcap'], { timeout: 2000 });
          if (/RUNNING/i.test(stdout)) npcapServiceState = 'RUNNING';
          else if (/STOPPED/i.test(stdout)) npcapServiceState = 'STOPPED (ready on demand)';
        } catch {
          // sc query optional
        }
      }
    } else {
      const libpcapPaths = [
        '/usr/lib/aarch64-linux-gnu/libpcap.so.0.8',
        '/usr/lib/x86_64-linux-gnu/libpcap.so.0.8',
        '/usr/lib/libpcap.so',
        '/usr/lib/libpcap.dylib',
      ];
      const hasLibpcap = libpcapPaths.some((p) => fs.existsSync(p)) || Boolean(tsharkPath || dumpcapPath);
      npcapInstalled = hasLibpcap;
      npcapServiceState = hasLibpcap ? 'libpcap available' : 'Install via install_wireshark_pi5.sh';
    }

    const readyForLiveCapture = Boolean(tsharkPath && npcapInstalled);
    const note = readyForLiveCapture
      ? `Wireshark/tshark and ${isWin ? 'Npcap' : 'libpcap'} are active on this host. Select an interface below to run read-only live packet captures.`
      : isWin
      ? 'Wireshark and/or Npcap were not detected on this host. Run install_wireshark_npcap_win.bat on your Windows PC, then click Probe Host OS.'
      : 'Wireshark/tshark is not installed on this host (normal in cloud preview). Run install_wireshark_npcap_win.bat on Windows or install_wireshark_pi5.sh on your Raspberry Pi 5 / Linux laptop.';

    return {
      ok: true,
      platform: process.platform,
      wiresharkInstalled: Boolean(wiresharkPath),
      wiresharkPath,
      tsharkInstalled: Boolean(tsharkPath),
      tsharkPath,
      tsharkVersion,
      dumpcapInstalled: Boolean(dumpcapPath),
      dumpcapPath,
      npcapInstalled,
      npcapServiceState,
      driverLabel,
      readyForLiveCapture,
      note,
    };
  }

  app.get('/api/live/wireshark/status', async (_req, res) => {
    const status = await probeWiresharkAndNpcap();
    return res.json(status);
  });

  app.get('/api/wifi-adapters/missing-drivers', async (_req, res) => {
    const isWin = process.platform === 'win32';
    let lsusbOutput = '';
    let lsmodOutput = '';
    let windowsAdaptersOutput = '';
    let npcapInstalled = false;

    if (isWin) {
      const windir = process.env.WINDIR || 'C:\\Windows';
      npcapInstalled = fs.existsSync(path.join(windir, 'System32', 'Npcap', 'wpcap.dll'));
      try {
        const { stdout } = await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            'Get-PnpDevice -Class Net -ErrorAction SilentlyContinue | Select-Object Status,FriendlyName,InstanceId | Format-List',
          ],
          { timeout: 3000, maxBuffer: 512 * 1024 }
        );
        windowsAdaptersOutput = stdout;
      } catch {
        windowsAdaptersOutput = '';
      }
    } else {
      try {
        const { stdout } = await execFileAsync('lsusb', [], { timeout: 2500, maxBuffer: 256 * 1024 });
        lsusbOutput = stdout;
      } catch {
        lsusbOutput = '';
      }
      try {
        const { stdout } = await execFileAsync('lsmod', [], { timeout: 2500, maxBuffer: 256 * 1024 });
        lsmodOutput = stdout;
      } catch {
        lsmodOutput = '';
      }
    }

    const findings = diagnoseHostMissingDrivers({
      platform: process.platform,
      lsusbOutput,
      lsmodOutput,
      windowsAdaptersOutput,
      npcapInstalled,
    });

    const note =
      findings.length > 0
        ? `Host probe (${process.platform}) identified ${findings.length} adapter/driver item(s) with exact official driver links.`
        : `No external USB Wi-Fi adapter reported missing on this host (${process.platform}). Use the Driver Finder below to look up exact official links by chipset, model, or USB ID.`;

    return res.json({
      ok: true,
      platform: process.platform,
      findings,
      catalogCount: WIFI_DRIVER_CATALOG.length,
      note,
    });
  });

  app.get('/api/live/wireshark/interfaces', async (_req, res) => {
    const status = await probeWiresharkAndNpcap();
    if (!status.tsharkPath) {
      return res.json({
        ok: true,
        installed: false,
        npcapInstalled: status.npcapInstalled,
        interfaces: [],
        note: status.note,
      });
    }
    try {
      const { stdout } = await execFileAsync(status.tsharkPath, ['-D'], {
        timeout: 4500,
        maxBuffer: 1024 * 1024,
      });
      const interfaces = parseTsharkInterfaces(stdout);
      return res.json({
        ok: true,
        installed: true,
        npcapInstalled: status.npcapInstalled,
        interfaces,
        note:
          interfaces.length > 0
            ? `Detected ${interfaces.length} live capture interface(s) via tshark -D.`
            : 'tshark ran cleanly, but no capture interfaces were returned (ensure Npcap is installed on Windows or user is in the wireshark group on Linux).',
      });
    } catch {
      return res.json({
        ok: true,
        installed: true,
        npcapInstalled: status.npcapInstalled,
        interfaces: [],
        note: 'tshark could not enumerate interfaces (check Npcap service on Windows or non-root wireshark group permissions on Linux).',
      });
    }
  });

  app.post('/api/live/wireshark/capture', async (req, res) => {
    const validation = validateCaptureParams({
      interfaceId: req.body?.interfaceId,
      durationSec: req.body?.durationSec,
      packetLimit: req.body?.packetLimit,
      displayFilter: req.body?.displayFilter,
    });
    if (!validation.valid) {
      return res.status(400).json({ error: validation.errors.join(' ') });
    }

    const status = await probeWiresharkAndNpcap();
    if (!status.tsharkPath) {
      return res.status(503).json({
        error:
          'Wireshark/tshark is not installed on this host (typical in cloud preview). Run install_wireshark_npcap_win.bat on Windows or install_wireshark_pi5.sh on Pi 5. Zero fake packets are generated.',
      });
    }

    if (process.platform === 'win32' && !status.npcapInstalled) {
      return res.status(503).json({
        error:
          'Npcap kernel driver was not detected in System32\\Npcap. Run install_wireshark_npcap_win.bat to install official Npcap first.',
      });
    }

    const args = [
      '-i',
      validation.interfaceId,
      '-a',
      `duration:${validation.durationSec}`,
      '-c',
      String(validation.packetLimit),
      '-n',
      '-T',
      'fields',
      '-e',
      'frame.number',
      '-e',
      'frame.time_relative',
      '-e',
      '_ws.col.Source',
      '-e',
      '_ws.col.Destination',
      '-e',
      '_ws.col.Protocol',
      '-e',
      'frame.len',
      '-e',
      '_ws.col.Info',
    ];
    if (validation.displayFilter) {
      args.push('-Y', validation.displayFilter);
    }

    try {
      const { stdout } = await execFileAsync(status.tsharkPath, args, {
        timeout: (validation.durationSec + 6) * 1000,
        maxBuffer: 2 * 1024 * 1024,
      });
      const packets = parseTsharkSummaryOutput(stdout);
      return res.json({
        ok: true,
        interfaceId: validation.interfaceId,
        displayFilter: validation.displayFilter,
        durationSec: validation.durationSec,
        packets,
        capturedAtIso: new Date().toISOString(),
        note:
          packets.length > 0
            ? `Captured ${packets.length} real packet(s) on interface ${validation.interfaceId} via read-only tshark.`
            : `Capture completed cleanly (${validation.durationSec}s) with 0 packets matching the filter.`,
      });
    } catch {
      return res.status(503).json({
        error:
          'Live tshark capture could not open that interface (check Npcap driver on Windows or wireshark group permissions on Linux).',
      });
    }
  });

  app.post('/api/live/wireshark/launch', async (req, res) => {
    const filterCheck = validateWiresharkDisplayFilter(
      typeof req.body?.displayFilter === 'string' ? req.body.displayFilter : ''
    );
    if (!filterCheck.valid) {
      return res.status(400).json({ error: filterCheck.error || 'Invalid Wireshark display filter.' });
    }

    const status = await probeWiresharkAndNpcap();
    if (!status.wiresharkPath) {
      return res.status(503).json({
        error:
          'Wireshark GUI is not installed on this host. Download and run install_wireshark_npcap_win.bat (Windows) or install_wireshark_pi5.sh (Pi 5 / Linux) first.',
      });
    }

    try {
      const args = filterCheck.sanitized ? ['-Y', filterCheck.sanitized] : [];
      const child = spawn(status.wiresharkPath, args, {
        detached: true,
        stdio: 'ignore',
        shell: false,
      });
      child.unref();
      return res.json({
        ok: true,
        launched: true,
        wiresharkPath: status.wiresharkPath,
        note: filterCheck.sanitized
          ? `Launched Wireshark GUI with display filter "${filterCheck.sanitized}".`
          : 'Launched Wireshark GUI on host OS.',
      });
    } catch {
      return res.status(500).json({
        error: 'Unable to launch Wireshark GUI from this environment.',
      });
    }
  });

  // =========================================================================
  // PASSIVE PACKET VIEWER (.pcap LIVE CAPTURE & INTERFACE PROBE)
  // =========================================================================
  const packetCaptureRateMap = new Map<string, number[]>();
  const checkPacketCaptureRateLimit = (ipKey: string): boolean => {
    const now = Date.now();
    const recent = (packetCaptureRateMap.get(ipKey) ?? []).filter((ts) => now - ts < 60_000);
    if (recent.length >= 20) {
      packetCaptureRateMap.set(ipKey, recent);
      return false;
    }
    recent.push(now);
    packetCaptureRateMap.set(ipKey, recent);
    return true;
  };

  app.get('/api/packets/interfaces', async (_req, res) => {
    const status = await probeWiresharkAndNpcap();
    const interfaces: Array<{
      index: string;
      device: string;
      friendlyName: string;
      isLoopback: boolean;
      isWireless: boolean;
    }> = [];
    if (status.tsharkPath) {
      try {
        const { stdout } = await execFileAsync(status.tsharkPath, ['-D'], {
          timeout: 6000,
          maxBuffer: 256 * 1024,
        });
        interfaces.push(...parseTsharkInterfaces(stdout));
      } catch {
        // Fall through to OS interface list
      }
    }
    if (interfaces.length === 0) {
      const osIfaces = os.networkInterfaces();
      let idx = 1;
      for (const name of Object.keys(osIfaces)) {
        const lower = name.toLowerCase();
        interfaces.push({
          index: String(idx++),
          device: name,
          friendlyName: name,
          isLoopback: lower === 'lo' || lower.includes('loopback'),
          isWireless: /(wi-?fi|wlan|wlp|wlx|wireless|802\.11|mon)/i.test(lower),
        });
      }
    }
    return res.json({
      ok: true,
      tsharkInstalled: Boolean(status.tsharkPath),
      dumpcapInstalled: Boolean(status.dumpcapPath),
      npcapInstalled: status.npcapInstalled,
      platform: process.platform,
      interfaces,
      note: status.tsharkPath || status.dumpcapPath
        ? `Ready for passive .pcap capture (${status.driverLabel}).`
        : 'tshark/dumpcap is not installed on this host. You can still open and inspect local .pcap files offline with EAPOL handshake detection.',
    });
  });

  app.post('/api/packets/channel', async (req, res) => {
    const result = await tuneWifiChannelOnHost({
      interfaceId: req.body?.interfaceId,
      channel: req.body?.channel,
      band: req.body?.band,
    });
    return res.status(result.statusCode).json({
      ok: result.ok,
      interfaceId: result.interfaceId,
      channel: result.channel,
      band: result.band,
      frequencyMhz: result.frequencyMhz,
      command: result.command,
      needsElevation: result.needsElevation,
      error: result.ok ? undefined : result.message,
      message: result.message,
    });
  });

  app.post('/api/packets/capture', async (req, res) => {
    const ipKey = req.ip || req.socket?.remoteAddress || 'local';
    if (!checkPacketCaptureRateLimit(ipKey)) {
      return res.status(429).json({
        ok: false,
        error: 'Rate limit reached (20 passive captures per minute). Wait a moment and retry.',
      });
    }

    const rawIface = String(req.body?.interfaceId ?? '').trim();
    const rawDuration = Number(req.body?.durationSec ?? 5);
    const durationSec = Number.isFinite(rawDuration)
      ? Math.max(1, Math.min(20, Math.round(rawDuration)))
      : 5;
    const rawLimit = Number(req.body?.packetLimit ?? 120);
    const packetLimit = Number.isFinite(rawLimit)
      ? Math.max(5, Math.min(300, Math.round(rawLimit)))
      : 120;
    const filterCheck = validateWiresharkDisplayFilter(
      typeof req.body?.displayFilter === 'string' ? req.body.displayFilter : ''
    );
    if (!rawIface || rawIface.startsWith('-') || !/^[a-zA-Z0-9._:{}\\\/-]{1,80}$/.test(rawIface)) {
      return res.status(400).json({ ok: false, error: 'Select a valid capture interface.' });
    }
    if (!filterCheck.valid) {
      return res.status(400).json({ ok: false, error: filterCheck.error || 'Invalid display filter.' });
    }

    let channelTuneMeta: { channel?: number; band?: string; frequencyMhz?: number; tuneNote?: string } = {};
    if (req.body?.channel !== undefined && req.body?.channel !== null && req.body?.channel !== '') {
      const tuneRes = await tuneWifiChannelOnHost({
        interfaceId: rawIface,
        channel: req.body.channel,
        band: req.body.band,
      });
      if (tuneRes.ok) {
        channelTuneMeta = {
          channel: tuneRes.channel,
          band: tuneRes.band,
          frequencyMhz: tuneRes.frequencyMhz,
          tuneNote: tuneRes.message,
        };
      } else {
        channelTuneMeta = { tuneNote: tuneRes.message };
      }
    }

    const status = await probeWiresharkAndNpcap();
    const captureBin = status.tsharkPath || status.dumpcapPath;
    if (!captureBin) {
      return res.status(503).json({
        ok: false,
        error:
          'Live capture requires tshark/dumpcap (with Npcap on Windows or wireshark group on Linux). Use "Open .pcap" to inspect saved captures offline. Zero fake packets are generated.',
      });
    }
    if (process.platform === 'win32' && !status.npcapInstalled) {
      return res.status(503).json({
        ok: false,
        error:
          'Npcap kernel driver was not detected in System32\\Npcap. Install Npcap to enable live Windows packet capture.',
      });
    }

    const isTshark = captureBin === status.tsharkPath;
    const tmpName = `platypi-cap-${crypto.randomBytes(10).toString('hex')}.pcap`;
    const tmpPath = path.join(os.tmpdir(), tmpName);
    const monitorModeRequested = req.body?.monitorMode === true;

    const args = isTshark
      ? [
          '-i', rawIface,
          '-a', `duration:${durationSec}`,
          '-c', String(packetLimit),
          '-n',
          '-F', 'pcap',
          '-w', tmpPath,
        ]
      : [
          '-i', rawIface,
          '-a', `duration:${durationSec}`,
          '-c', String(packetLimit),
          '-P',
          '-w', tmpPath,
        ];
    if (monitorModeRequested) {
      args.splice(2, 0, '-I');
    }
    if (isTshark && filterCheck.sanitized) {
      args.push('-Y', filterCheck.sanitized);
    }

    try {
      await execFileAsync(captureBin, args, {
        timeout: (durationSec + 8) * 1000,
        maxBuffer: 2 * 1024 * 1024,
      });
      if (!fs.existsSync(tmpPath)) {
        return res.json({
          ok: true,
          interfaceId: rawIface,
          durationSec,
          capturedAtIso: new Date().toISOString(),
          byteLength: 0,
          pcapBase64: '',
          filename: `platypi-${rawIface.replace(/[^a-zA-Z0-9_-]/g, '_')}-${Date.now()}.pcap`,
          mode: 'live',
          ...channelTuneMeta,
          note: `Capture completed (${durationSec}s) with no packets written on ${rawIface}.`,
        });
      }
      const stat = fs.statSync(tmpPath);
      const maxBytes = 8 * 1024 * 1024;
      if (stat.size > maxBytes) {
        return res.status(413).json({
          ok: false,
          error: 'Captured .pcap exceeded the 8 MB safety limit. Reduce duration or packet limit.',
        });
      }
      const rawBuf = fs.readFileSync(tmpPath);
      const captureFilename = `platypi-${rawIface.replace(/[^a-zA-Z0-9_-]/g, '_')}-${Date.now()}.pcap`;
      const stored = saveCaptureWithConfiguredExports({
        filename: captureFilename,
        pcapBuffer: rawBuf,
        interfaceId: rawIface,
        protocol: 'Wi-Fi',
        frequency: channelTuneMeta.frequencyMhz
          ? `${(channelTuneMeta.frequencyMhz / 1000).toFixed(3)} GHz`
          : '2.4 / 5 / 6 GHz',
        summary: `Passive ${isTshark ? 'tshark' : 'dumpcap'} capture on ${rawIface} (${rawBuf.length.toLocaleString()} bytes)`,
        sourceLabel: `Host ${isTshark ? 'tshark' : 'dumpcap'} (${rawIface})`,
      });
      return res.json({
        ok: true,
        interfaceId: rawIface,
        durationSec,
        capturedAtIso: new Date().toISOString(),
        byteLength: rawBuf.length,
        pcapBase64: rawBuf.toString('base64'),
        filename: stored.ok ? stored.entry.filename : captureFilename,
        storedCapture: stored.ok ? stored.entry : null,
        mode: 'live',
        ...channelTuneMeta,
        note: stored.ok
          ? `Captured ${rawBuf.length.toLocaleString()} bytes on ${rawIface} and routed to /captures/${stored.entry.relativePath} (${stored.entry.exports.length} exported file${stored.entry.exports.length === 1 ? '' : 's'}).`
          : `Captured ${rawBuf.length.toLocaleString()} bytes on ${rawIface} via passive ${isTshark ? 'tshark' : 'dumpcap'}.`,
      });
    } catch (err: unknown) {
      const detail =
        err && typeof err === 'object' && 'stderr' in err
          ? String((err as { stderr?: unknown }).stderr ?? '').trim().slice(0, 180)
          : '';
      return res.status(503).json({
        ok: false,
        error:
          detail ||
          `Passive capture could not open "${rawIface}". Check Administrator/root or wireshark group permissions and verify Npcap is installed on Windows.`,
      });
    } finally {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
    }
  });

  // =========================================================================
  // DEDICATED WI-FI ADAPTER MODE TOGGLE (MANAGED <-> MONITOR)
  // =========================================================================
  app.get('/api/wifi/interfaces', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const result = await listHostWirelessInterfaces();
      return res.json(result);
    } catch (err: unknown) {
      return res.status(500).json({
        ok: false,
        platform: process.platform,
        isElevated: false,
        interfaces: [],
        toolAvailable: false,
        note: err instanceof Error ? err.message : 'Unable to enumerate wireless interfaces.',
      });
    }
  });

  app.post('/api/wifi/mode', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const result = await switchHostWifiInterfaceMode({
        interfaceName: req.body?.interfaceName,
        targetMode: req.body?.targetMode,
        adapterGuid: req.body?.adapterGuid,
        chipset: req.body?.chipset,
      });
      return res.status(result.statusCode).json(result);
    } catch (err: unknown) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Wi-Fi mode switch failed.',
      });
    }
  });

  // Read-only Bluetooth HCI controller probe for Koalagotchi
  app.get('/api/ble/hci-status', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (process.platform === 'linux') {
      try {
        const { stdout } = await execFileAsync('hciconfig', ['-a'], { timeout: 3000 });
        const controllers: Array<{ name: string; address: string; status: 'UP' | 'DOWN'; bus: string }> = [];
        let curName = '';
        let curBus = 'Unknown';
        let curAddr = 'N/A';
        let curUp = false;
        const flush = () => {
          if (curName) {
            controllers.push({ name: curName, address: curAddr, status: curUp ? 'UP' : 'DOWN', bus: curBus });
          }
          curName = '';
          curBus = 'Unknown';
          curAddr = 'N/A';
          curUp = false;
        };
        for (const line of stdout.split(/\r?\n/)) {
          const head = /^(hci\d+):.*Bus:\s*(\S+)/i.exec(line);
          if (head) {
            flush();
            curName = head[1];
            curBus = head[2];
            continue;
          }
          const addr = /BD Address:\s*([0-9A-F:]{17})/i.exec(line);
          if (addr) curAddr = addr[1];
          if (/\bUP\b/.test(line)) curUp = true;
        }
        flush();
        return res.json({
          ok: true,
          platform: process.platform,
          controllers,
          note:
            controllers.length > 0
              ? `Detected ${controllers.length} Bluetooth HCI controller(s).`
              : 'No Bluetooth HCI controllers reported on this Linux host.',
        });
      } catch {
        return res.json({
          ok: true,
          platform: process.platform,
          controllers: [],
          note: 'hciconfig utility or Bluetooth HCI adapter is not available in this host environment.',
        });
      }
    }
    return res.json({
      ok: true,
      platform: process.platform,
      controllers: [],
      note: 'Use Web Bluetooth GATT connect below on Windows/macOS/Android, or attach an HCI adapter on Linux/Pi 5.',
    });
  });

  // =========================================================================
  // BACKEND /captures FOLDER ENGINE (PACKETS, HANDSHAKES, WIRELESS DATA & SIMULTANEOUS PENTEST EXPORTS)
  // =========================================================================
  app.get('/api/captures', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.json({
      ok: true,
      folderPath: getCapturesBaseDir(),
      entries: listStoredCaptures(),
      stats: getCapturesFolderStats(),
      settings: readCapturesSettings(),
      formatCatalog: PENTEST_EXPORT_FORMAT_CATALOG,
    });
  });

  app.get('/api/captures/settings', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.json({
      ok: true,
      settings: readCapturesSettings(),
      formatCatalog: PENTEST_EXPORT_FORMAT_CATALOG,
    });
  });

  app.post('/api/captures/settings', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const updated = writeCapturesSettings(req.body);
    if (!updated.ok) {
      return res.status(400).json({ ok: false, error: updated.error });
    }
    let reexportedCount = 0;
    if (req.body?.applyToExisting === true) {
      const batch = reexportAllStoredCaptures(updated.settings);
      reexportedCount = batch.updatedCount;
    }
    return res.json({
      ok: true,
      settings: updated.settings,
      reexportedCount,
      entries: listStoredCaptures(),
      stats: getCapturesFolderStats(),
    });
  });

  app.post('/api/captures/save', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const rawB64 = typeof req.body?.pcapBase64 === 'string' ? req.body.pcapBase64.trim() : '';
    const wirelessDataRaw = req.body?.wirelessData;
    const wirelessPayloadText =
      typeof wirelessDataRaw === 'string'
        ? wirelessDataRaw.trim()
        : wirelessDataRaw && typeof wirelessDataRaw === 'object'
          ? JSON.stringify(wirelessDataRaw)
          : '';
    if (!rawB64 && !wirelessPayloadText) {
      return res.status(400).json({
        ok: false,
        error: 'Either pcapBase64 or wirelessData payload is required.',
      });
    }
    const allowedProtocols = new Set(['Wi-Fi', 'BLE', 'Sub-GHz', 'SDR', 'NFC']);
    const rawProtocol = typeof req.body?.protocol === 'string' ? req.body.protocol.trim() : 'Wi-Fi';
    const protocol = (allowedProtocols.has(rawProtocol) ? rawProtocol : 'Wi-Fi') as
      | 'Wi-Fi'
      | 'BLE'
      | 'Sub-GHz'
      | 'SDR'
      | 'NFC';
    const allowedDataKinds = new Set(['packets', 'handshakes', 'wireless-data']);
    const rawDataKind =
      typeof req.body?.dataKind === 'string' && allowedDataKinds.has(req.body.dataKind.trim())
        ? (req.body.dataKind.trim() as 'packets' | 'handshakes' | 'wireless-data')
        : undefined;
    const buf = rawB64 ? Buffer.from(rawB64, 'base64') : undefined;
    const handshakeCount =
      typeof req.body?.handshakeCount === 'number' && Number.isFinite(req.body.handshakeCount)
        ? Math.max(0, Math.round(req.body.handshakeCount))
        : undefined;
    const channel =
      typeof req.body?.channel === 'number' && Number.isFinite(req.body.channel)
        ? Math.round(req.body.channel)
        : undefined;
    const rssiDbm =
      typeof req.body?.rssiDbm === 'number' && Number.isFinite(req.body.rssiDbm)
        ? Math.round(req.body.rssiDbm)
        : undefined;

    let settingsOverride = undefined;
    if (req.body?.formats && typeof req.body.formats === 'object') {
      const checked = validateCaptureExportSettingsInput({
        autoExportOnCapture: Boolean(req.body?.autoExportOnCapture),
        formats: req.body.formats,
      });
      if (!checked.ok) {
        return res.status(400).json({ ok: false, error: checked.error });
      }
      settingsOverride = checked.settings;
    }

    const saved = saveCaptureWithConfiguredExports({
      filename: typeof req.body?.filename === 'string' ? req.body.filename : undefined,
      pcapBuffer: buf,
      wirelessPayloadText,
      interfaceId: typeof req.body?.interfaceId === 'string' ? req.body.interfaceId : 'host',
      protocol,
      dataKind: rawDataKind,
      frequency: typeof req.body?.frequency === 'string' ? req.body.frequency : undefined,
      summary: typeof req.body?.summary === 'string' ? req.body.summary : undefined,
      sourceLabel: typeof req.body?.sourceLabel === 'string' ? req.body.sourceLabel : undefined,
      handshakeCount,
      ssid: typeof req.body?.ssid === 'string' ? req.body.ssid : undefined,
      bssid: typeof req.body?.bssid === 'string' ? req.body.bssid : undefined,
      channel,
      rssiDbm,
      settingsOverride,
    });
    if (!saved.ok) {
      return res.status(saved.statusCode).json({ ok: false, error: saved.error });
    }
    return res.json({
      ok: true,
      entry: saved.entry,
      stats: getCapturesFolderStats(),
    });
  });

  app.post('/api/captures/export-all', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    let settingsOverride = undefined;
    if (req.body?.formats && typeof req.body.formats === 'object') {
      const checked = validateCaptureExportSettingsInput({
        autoExportOnCapture: Boolean(req.body?.autoExportOnCapture),
        formats: req.body.formats,
      });
      if (!checked.ok) {
        return res.status(400).json({ ok: false, error: checked.error });
      }
      settingsOverride = checked.settings;
    }
    const batch = reexportAllStoredCaptures(settingsOverride);
    return res.json({
      ok: true,
      updatedCount: batch.updatedCount,
      entries: batch.entries,
      stats: getCapturesFolderStats(),
    });
  });

  app.get('/api/captures/download', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const relPath = typeof req.query?.path === 'string' ? req.query.path.trim() : '';
    const resolved = resolveConfinedCapturePath(relPath);
    if (!resolved || !fs.existsSync(resolved)) {
      return res.status(404).json({ ok: false, error: 'Capture file not found.' });
    }
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) {
      return res.status(400).json({ ok: false, error: 'Target is not a file.' });
    }
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(resolved)}"`);
    return res.sendFile(resolved);
  });

  app.post('/api/captures/:id/export', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    let settingsOverride = undefined;
    if (req.body?.formats && typeof req.body.formats === 'object') {
      const checked = validateCaptureExportSettingsInput({
        autoExportOnCapture: Boolean(req.body?.autoExportOnCapture),
        formats: req.body.formats,
      });
      if (!checked.ok) {
        return res.status(400).json({ ok: false, error: checked.error });
      }
      settingsOverride = checked.settings;
    }
    const result = reexportStoredCapture(req.params.id, settingsOverride);
    if (!result.ok) {
      return res.status(result.statusCode).json({ ok: false, error: result.error });
    }
    return res.json({
      ok: true,
      entry: result.entry,
      stats: getCapturesFolderStats(),
    });
  });

  app.get('/api/captures/:id/bundle.zip', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const bundle = buildStoredCaptureZipBundle(req.params.id);
    if (!bundle.ok) {
      return res.status(bundle.statusCode).json({ ok: false, error: bundle.error });
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${bundle.filename}"`);
    return res.send(bundle.zipBuffer);
  });

  app.patch('/api/captures/:id', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const newFilename = typeof req.body?.filename === 'string' ? req.body.filename.trim() : '';
    if (!newFilename) {
      return res.status(400).json({ ok: false, error: 'filename is required.' });
    }
    const result = renameStoredCapture(req.params.id, newFilename);
    if (!result.ok) {
      return res.status(result.statusCode).json({ ok: false, error: result.error });
    }
    return res.json({
      ok: true,
      entry: result.entry,
      entries: listStoredCaptures(),
      stats: getCapturesFolderStats(),
    });
  });

  app.delete('/api/captures/:id', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const result = deleteStoredCapture(req.params.id);
    if (!result.ok) {
      return res.status(result.statusCode).json({ ok: false, error: result.error });
    }
    return res.json({
      ok: true,
      deletedId: result.deletedId,
      entries: listStoredCaptures(),
      stats: getCapturesFolderStats(),
    });
  });

  // =========================================================================
  // REAL-TIME WI-FI DEAUTH DETECTOR — ALERT LOG & PCAP SNIPPET PERSISTENCE
  // =========================================================================
  const SAFE_DEAUTH_ALERT_ID_RE = /^[a-zA-Z0-9_-]{4,80}$/;
  const DEAUTH_MAX_ALERTS = 200;
  const DEAUTH_MAX_SNIPPET_BYTES = 512 * 1024;
  const getDeauthAlertDir = () => {
    const base = process.env.PLATYPI_DATA_DIR?.trim() || path.join(process.cwd(), 'platypi-data');
    return path.join(base, 'deauth-alerts');
  };
  const ensureDeauthAlertDir = () => {
    const dir = getDeauthAlertDir();
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  };
  const isValidPcapMagic = (buf: Buffer): boolean => {
    if (buf.length < 24) return false;
    const magic = buf.readUInt32BE(0);
    return (
      magic === 0xa1b2c3d4 ||
      magic === 0xd4c3b2a1 ||
      magic === 0xa1b23c4d ||
      magic === 0x4d3cb2a1
    );
  };
  const readDeauthAlertIndex = (): Array<Record<string, unknown>> => {
    try {
      const idxPath = path.join(getDeauthAlertDir(), 'alerts.json');
      if (!fs.existsSync(idxPath)) return [];
      const parsed = JSON.parse(fs.readFileSync(idxPath, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  const writeDeauthAlertIndex = (alerts: Array<Record<string, unknown>>) => {
    const dir = ensureDeauthAlertDir();
    const idxPath = path.join(dir, 'alerts.json');
    fs.writeFileSync(idxPath, JSON.stringify(alerts, null, 2), 'utf8');
  };

  app.get('/api/deauth/alerts', (_req, res) => {
    const dir = getDeauthAlertDir();
    const alerts = readDeauthAlertIndex().map((entry) => {
      const id = String(entry.id ?? '');
      const hasSnippet =
        SAFE_DEAUTH_ALERT_ID_RE.test(id) && fs.existsSync(path.join(dir, `${id}.pcap`));
      return {
        ...entry,
        savedToHost: true,
        serverDownloadUrl: hasSnippet ? `/api/deauth/alerts/${encodeURIComponent(id)}/pcap` : undefined,
      };
    });
    return res.json({ ok: true, storageDir: dir, alerts });
  });

  app.post('/api/deauth/alerts', (req, res) => {
    const body = req.body ?? {};
    const rawId = String(body.id ?? '').trim();
    const id = SAFE_DEAUTH_ALERT_ID_RE.test(rawId)
      ? rawId
      : `deauth-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const rawSeverity = String(body.severity ?? 'elevated');
    const severity = ['elevated', 'critical', 'manual'].includes(rawSeverity)
      ? rawSeverity
      : 'elevated';
    const rawSource = String(body.sourceMode ?? 'live');
    const sourceMode = ['live', 'pcap-import', 'manual'].includes(rawSource)
      ? rawSource
      : 'live';
    const dir = ensureDeauthAlertDir();

    let savedBytes = 0;
    let hasSnippet = false;
    const rawB64 = typeof body.pcapSnippetBase64 === 'string' ? body.pcapSnippetBase64.trim() : '';
    if (rawB64) {
      if (rawB64.length > Math.ceil((DEAUTH_MAX_SNIPPET_BYTES * 4) / 3) + 64) {
        return res.status(413).json({ ok: false, error: 'PCAP snippet exceeds 512 KB limit.' });
      }
      const buf = Buffer.from(rawB64, 'base64');
      if (!isValidPcapMagic(buf)) {
        return res.status(400).json({ ok: false, error: 'Invalid libpcap snippet header.' });
      }
      fs.writeFileSync(path.join(dir, `${id}.pcap`), buf);
      savedBytes = buf.length;
      hasSnippet = true;
    }

    const safeFilename = String(body.pcapSnippetFilename ?? `${id}.pcap`)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 72);
    const entry: Record<string, unknown> = {
      id,
      timestampIso:
        typeof body.timestampIso === 'string' ? body.timestampIso.slice(0, 40) : new Date().toISOString(),
      severity,
      sourceMode,
      interfaceName: String(body.interfaceName ?? 'unknown').slice(0, 64),
      ratePerSec: Number.isFinite(Number(body.ratePerSec)) ? Number(body.ratePerSec) : 0,
      thresholdPerSec: Number.isFinite(Number(body.thresholdPerSec)) ? Number(body.thresholdPerSec) : 4,
      windowDurationSec: Number.isFinite(Number(body.windowDurationSec))
        ? Number(body.windowDurationSec)
        : 10,
      windowCount: Number.isFinite(Number(body.windowCount)) ? Math.round(Number(body.windowCount)) : 0,
      deauthCount: Number.isFinite(Number(body.deauthCount)) ? Math.round(Number(body.deauthCount)) : 0,
      disassocCount: Number.isFinite(Number(body.disassocCount))
        ? Math.round(Number(body.disassocCount))
        : 0,
      broadcastCount: Number.isFinite(Number(body.broadcastCount))
        ? Math.round(Number(body.broadcastCount))
        : 0,
      targetedCount: Number.isFinite(Number(body.targetedCount))
        ? Math.round(Number(body.targetedCount))
        : 0,
      affectedBssid:
        typeof body.affectedBssid === 'string' && body.affectedBssid.trim()
          ? body.affectedBssid.trim().slice(0, 32)
          : null,
      affectedSsid:
        typeof body.affectedSsid === 'string' && body.affectedSsid.trim()
          ? body.affectedSsid.trim().slice(0, 64)
          : null,
      affectedChannel: Number.isFinite(Number(body.affectedChannel))
        ? Number(body.affectedChannel)
        : null,
      dominantReasonCode: Number.isFinite(Number(body.dominantReasonCode))
        ? Number(body.dominantReasonCode)
        : null,
      dominantReasonLabel:
        typeof body.dominantReasonLabel === 'string' ? body.dominantReasonLabel.slice(0, 120) : null,
      avgRssiDbm: Number.isFinite(Number(body.avgRssiDbm)) ? Number(body.avgRssiDbm) : null,
      summary: String(body.summary ?? 'Wi-Fi deauth alert logged').slice(0, 280),
      pcapSnippetFilename: safeFilename.endsWith('.pcap') ? safeFilename : `${safeFilename}.pcap`,
      pcapSnippetBytes: hasSnippet ? savedBytes : Math.max(0, Number(body.pcapSnippetBytes) || 0),
      pcapSnippetPacketCount: Math.max(0, Math.round(Number(body.pcapSnippetPacketCount) || 0)),
      savedToHost: true,
      serverDownloadUrl: hasSnippet ? `/api/deauth/alerts/${encodeURIComponent(id)}/pcap` : undefined,
    };

    const existing = readDeauthAlertIndex().filter((a) => String(a.id ?? '') !== id);
    const next = [entry, ...existing];
    if (next.length > DEAUTH_MAX_ALERTS) {
      const removed = next.splice(DEAUTH_MAX_ALERTS);
      for (const old of removed) {
        const oldId = String(old.id ?? '');
        if (SAFE_DEAUTH_ALERT_ID_RE.test(oldId)) {
          try {
            const p = path.join(dir, `${oldId}.pcap`);
            if (fs.existsSync(p)) fs.unlinkSync(p);
          } catch {
            // ignore
          }
        }
      }
    }
    writeDeauthAlertIndex(next);
    return res.status(201).json({ ok: true, alert: entry });
  });

  app.get('/api/deauth/alerts/:id/pcap', (req, res) => {
    const id = String(req.params.id ?? '').trim();
    if (!SAFE_DEAUTH_ALERT_ID_RE.test(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid alert id.' });
    }
    const dir = getDeauthAlertDir();
    const filePath = path.join(dir, `${id}.pcap`);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ ok: false, error: 'PCAP snippet not found.' });
    }
    const match = readDeauthAlertIndex().find((a) => String(a.id ?? '') === id);
    const dlName = String(match?.pcapSnippetFilename ?? `${id}.pcap`).replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', 'application/vnd.tcpdump.pcap');
    res.setHeader('Content-Disposition', `attachment; filename="${dlName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(fs.readFileSync(filePath));
  });

  app.delete('/api/deauth/alerts/:id', (req, res) => {
    const id = String(req.params.id ?? '').trim();
    if (!SAFE_DEAUTH_ALERT_ID_RE.test(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid alert id.' });
    }
    const dir = getDeauthAlertDir();
    const p = path.join(dir, `${id}.pcap`);
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore
    }
    const next = readDeauthAlertIndex().filter((a) => String(a.id ?? '') !== id);
    writeDeauthAlertIndex(next);
    return res.json({ ok: true, remaining: next.length });
  });

  app.delete('/api/deauth/alerts', (_req, res) => {
    const dir = getDeauthAlertDir();
    try {
      if (fs.existsSync(dir)) {
        for (const f of fs.readdirSync(dir)) {
          if (f.endsWith('.pcap') || f === 'alerts.json') {
            fs.unlinkSync(path.join(dir, f));
          }
        }
      }
    } catch {
      // ignore
    }
    return res.json({ ok: true, remaining: 0 });
  });

  // Direct server-side setup launcher download (Windows .bat, Linux/Kali/Parrot .sh, macOS .command, or all-OS .zip)
  let cachedSetupLauncherZip: Buffer | null = null;
  const sendSmallAttachmentOrMeta = (
    req: express.Request,
    res: express.Response,
    buf: Buffer,
    filename: string,
    contentType: string
  ) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-PlatyPi-Total-Bytes', String(buf.length));
    res.setHeader('X-PlatyPi-Chunk-Support', '0');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    if (req.query.meta === '1') {
      return res.json({
        ok: true,
        meta: true,
        filename,
        bytes: buf.length,
        contentType,
        chunkSupport: false,
      });
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(buf.length));
    if (req.method === 'HEAD') {
      return res.status(200).end();
    }
    return res.status(200).send(buf);
  };

  app.get('/api/portable-launcher', (req, res) => {
    const format = String(req.query.format ?? 'bat').toLowerCase();
    const crlfBat = toWindowsCrlf(SETUP_PLATYPI_BAT);

    if (format === 'linux' || format === 'sh') {
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(START_PLATYPI_LINUX_SH, 'utf8'),
        '1-START-PLATYPI-LINUX.sh',
        'text/x-shellscript; charset=utf-8'
      );
    }

    if (format === 'macos' || format === 'apple' || format === 'command') {
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(START_PLATYPI_MACOS_COMMAND, 'utf8'),
        '1-START-PLATYPI-MACOS.command',
        'text/x-shellscript; charset=utf-8'
      );
    }

    if (format === 'zip') {
      if (!cachedSetupLauncherZip) {
        const zipEntries: ZipInputEntry[] = [
          { path: '1-START-PLATYPI-LINUX.sh', content: START_PLATYPI_LINUX_SH },
          { path: '1-START-PLATYPI-MACOS.command', content: START_PLATYPI_MACOS_COMMAND },
          { path: '1-SETUP-PLATYPI.bat', content: crlfBat },
          { path: 'platypi_system/PlatyPi-OS.desktop', content: PLATYPI_LINUX_DESKTOP },
          { path: 'platypi_system/PlatyPiLauncher.cs', content: toWindowsCrlf(PLATYPI_LAUNCHER_CS) },
          { path: 'platypi_system/platypi.ico', content: buildPlatyPiIcoBytes() },
          { path: 'platypi_system/USB-QUICKSTART.txt', content: toWindowsCrlf(USB_QUICKSTART_TXT) },
        ];
        const publicIcns = path.resolve(__dirname, 'public', 'platypi.icns');
        const publicPng512 = path.resolve(__dirname, 'public', 'pwa-512x512.png');
        if (fs.existsSync(publicIcns)) {
          zipEntries.push({ path: 'platypi_system/platypi.icns', content: fs.readFileSync(publicIcns) });
        }
        if (fs.existsSync(publicPng512)) {
          zipEntries.push({ path: 'platypi_system/platypi-icon.png', content: fs.readFileSync(publicPng512) });
        }
        cachedSetupLauncherZip = buildZipArchive(zipEntries);
      }
      return sendBufferOrChunk(req, res, cachedSetupLauncherZip, 'PlatyPi-Setup-Launcher.zip', 'application/zip');
    }

    return sendSmallAttachmentOrMeta(
      req,
      res,
      Buffer.from(crlfBat, 'utf8'),
      '1-SETUP-PLATYPI.bat',
      'application/octet-stream'
    );
  });

  // Direct download for the complete PlatyPi OS 1.1 PDF User Manual (supports chunked transfer & ?wrap=zip)
  app.get('/api/manual/pdf', async (req, res) => {
    try {
      const staticCandidates = [
        path.resolve(__dirname, 'public', MANUAL_FILENAME),
        path.resolve(__dirname, 'dist', MANUAL_FILENAME),
      ];
      let pdfBuffer: Buffer | null = null;
      for (const candidate of staticCandidates) {
        if (fs.existsSync(candidate)) {
          pdfBuffer = fs.readFileSync(candidate);
          break;
        }
      }
      if (!pdfBuffer) {
        pdfBuffer = await buildUserManualPdfBuffer({ rootDir: __dirname });
      }
      if (pdfBuffer.length < 64 || pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        return res.status(500).json({ error: 'Generated user manual PDF failed header integrity check.' });
      }
      if (String(req.query.wrap || '').toLowerCase() === 'zip') {
        const zipFilename = 'PlatyPi-OS-1.1-User-Manual-PDF.zip';
        const readme = [
          'PlatyPi OS 1.1 — Complete User Manual (PDF Archive)',
          '====================================================',
          '',
          `Extract ${MANUAL_FILENAME} and open it in any PDF viewer (Adobe, Chrome, Preview, Firefox).`,
          `Verified PDF bytes: ${pdfBuffer.length}`,
          '',
        ].join('\n');
        const zipBuf = buildZipArchive([
          { path: MANUAL_FILENAME, content: pdfBuffer },
          { path: 'README-MANUAL.txt', content: readme },
        ]);
        return sendBufferOrChunk(req, res, zipBuf, zipFilename, 'application/zip');
      }
      return sendBufferOrChunk(req, res, pdfBuffer, MANUAL_FILENAME, 'application/pdf');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return res.status(500).json({ error: `Failed to generate user manual PDF: ${message}` });
    }
  });

  // Direct download for the official PlatyPi Firmware Crest artwork with forced attachment headers
  app.get('/api/firmware-logo', (req, res) => {
    const logoPath = path.resolve(__dirname, 'src', 'assets', 'images', 'platypi_firmware_logo_1796663874803.jpg');
    const fallbackPath = path.resolve(__dirname, 'public', 'pwa-512x512.png');
    const targetPath = fs.existsSync(logoPath) ? logoPath : fallbackPath;
    if (!fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'Firmware logo artwork not found.' });
    }
    const isJpeg = targetPath.toLowerCase().endsWith('.jpg');
    const filename = isJpeg ? 'PlatyPi-Firmware-Logo.jpg' : 'PlatyPi-Firmware-Logo.png';
    const contentType = isJpeg ? 'image/jpeg' : 'image/png';
    const stat = fs.statSync(targetPath);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-PlatyPi-Total-Bytes', String(stat.size));
    res.setHeader('X-PlatyPi-Chunk-Support', '0');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    if (req.query.meta === '1') {
      return res.json({
        ok: true,
        meta: true,
        filename,
        bytes: stat.size,
        contentType,
        chunkSupport: false,
      });
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(stat.size));
    if (req.method === 'HEAD') {
      return res.status(200).end();
    }
    return res.sendFile(targetPath);
  });

  const buildCorePortableEntries = (includeRootUsbLaunchers: boolean): ZipInputEntry[] =>
    buildPortableSystemEntries(__dirname, includeRootUsbLaunchers);

  const hasPrebuiltReleaseArtifactsOnDisk = (): boolean => {
    const releasesDir = path.resolve(__dirname, 'releases');
    const manifestPath = path.resolve(releasesDir, 'release-manifest.json');
    if (!fs.existsSync(manifestPath)) return false;
    return EXPECTED_RELEASE_FILENAMES.every((name) => {
      const target = path.resolve(releasesDir, name);
      return target.startsWith(releasesDir + path.sep) && fs.existsSync(target);
    });
  };

  const getExistingReleaseFilePath = (filename: string): string | null => {
    const releasesDir = path.resolve(__dirname, 'releases');
    const safeName = path.basename(filename);
    const candidate = path.resolve(releasesDir, safeName);
    if (
      candidate.startsWith(releasesDir + path.sep) &&
      fs.existsSync(candidate) &&
      fs.existsSync(path.resolve(releasesDir, 'release-manifest.json'))
    ) {
      return candidate;
    }
    return null;
  };

  // 60s TTL cache so sequential chunk/meta requests never block on synchronous ZIP/APK/hash rebuilds
  let cachedReleaseCheck: { checkedAt: number; targetUrl: string; manifest: ReturnType<typeof ensureFreshReleaseFiles> } | null = null;
  const getFreshReleaseManifest = (targetUrl = DEFAULT_ANDROID_OFFLINE_ENTRY_URL) => {
    const now = Date.now();
    if (
      cachedReleaseCheck &&
      cachedReleaseCheck.targetUrl === targetUrl &&
      now - cachedReleaseCheck.checkedAt < 60_000
    ) {
      return cachedReleaseCheck.manifest;
    }
    const manifest = ensureFreshReleaseFiles(__dirname, targetUrl);
    cachedReleaseCheck = { checkedAt: now, targetUrl, manifest };
    return manifest;
  };

  // Release manifest & direct pre-built release artifacts (never block dev startup with 592MB rebuilds)
  app.get('/api/release/manifest', (req, res) => {
    try {
      const forceRebuild = req.query.rebuild === '1';
      if (!forceRebuild && hasPrebuiltReleaseArtifactsOnDisk()) {
        const manifestPath = path.resolve(__dirname, 'releases', 'release-manifest.json');
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        return res.json({ ok: true, ...parsed });
      }
      if (!forceRebuild && process.env.NODE_ENV !== 'production') {
        return res.json({
          ok: true,
          pendingBuild: true,
          appName: 'PlatyPi',
          versionName: PLATYPI_OS_VERSION,
          versionCode: 0,
          channel: 'stable',
          artifacts: [],
        });
      }
      const manifest = getFreshReleaseManifest();
      return res.json({ ok: true, ...manifest });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to read release manifest.';
      return res.status(500).json({ error: msg });
    }
  });

  // PlatyPi OS 1.1: One-click installation verification (signature + SHA-256 of packages, launchers, dependencies, models)
  app.get('/api/release/verify', (_req, res) => {
    try {
      getFreshReleaseManifest();
      const report = verifyReleaseManifestOnDisk(__dirname);
      return res.json({ ok: true, ...report });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to verify release installation.';
      return res.status(500).json({ error: msg });
    }
  });

  // PlatyPi OS 1.1: Atomic update state & rollback controls
  app.get('/api/release/updates', (_req, res) => {
    try {
      getFreshReleaseManifest();
      const state = getAtomicUpdateState(__dirname);
      return res.json({ ok: true, ...state });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to read atomic update state.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/release/atomic-update', (req, res) => {
    try {
      const action = String(req.body?.action || '').trim();
      const channelRaw = String(req.body?.channel || '').trim();
      const channel: PlatyPiReleaseChannel | undefined =
        channelRaw === 'stable' || channelRaw === 'beta' ? channelRaw : undefined;

      if (!['stage', 'commit', 'rollback', 'set-channel'].includes(action)) {
        return res.status(400).json({
          error: 'Invalid atomic update action. Supported actions: stage, commit, rollback, set-channel.',
        });
      }

      getFreshReleaseManifest();
      const result = performAtomicUpdateAction(
        __dirname,
        action as 'stage' | 'commit' | 'rollback' | 'set-channel',
        channel
      );
      return res.status(result.ok ? 200 : 400).json(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Atomic update action failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // PlatyPi OS 1.1: Real host system health & hardware compatibility snapshot (zero simulated metrics)
  app.get('/api/system/health', async (_req, res) => {
    try {
      const cpus = os.cpus() || [];
      const totalRamBytes = os.totalmem();
      const freeRamBytes = os.freemem();
      const ramUsedPct = totalRamBytes > 0 ? Math.round(((totalRamBytes - freeRamBytes) / totalRamBytes) * 100) : null;
      const loadAvg = os.loadavg();

      let diskTotalBytes = 0;
      let diskFreeBytes = 0;
      let diskUsedPct: number | null = null;
      try {
        const statfs = fs.statfsSync(__dirname);
        diskTotalBytes = statfs.blocks * statfs.bsize;
        diskFreeBytes = statfs.bavail * statfs.bsize;
        if (diskTotalBytes > 0) {
          diskUsedPct = Math.round(((diskTotalBytes - diskFreeBytes) / diskTotalBytes) * 100);
        }
      } catch {
        // statfs unavailable on some filesystems
      }

      let piModel: string | null = null;
      try {
        const modelPath = '/proc/device-tree/model';
        if (fs.existsSync(modelPath)) {
          piModel = fs.readFileSync(modelPath, 'utf8').replace(/\0/g, '').trim() || null;
        }
      } catch {
        piModel = null;
      }

      let temperatureC: number | null = null;
      try {
        const tempPath = '/sys/class/thermal/thermal_zone0/temp';
        if (fs.existsSync(tempPath)) {
          const raw = Number(fs.readFileSync(tempPath, 'utf8').trim());
          if (Number.isFinite(raw) && raw > 0) {
            temperatureC = Number((raw > 1000 ? raw / 1000 : raw).toFixed(1));
          }
        }
      } catch {
        temperatureC = null;
      }

      let batteryPct: number | null = null;
      let batteryStatus: string | null = null;
      try {
        const psDir = '/sys/class/power_supply';
        if (fs.existsSync(psDir)) {
          const bat = fs.readdirSync(psDir).find((entry) => /^BAT\d+$/i.test(entry));
          if (bat) {
            const capFile = path.join(psDir, bat, 'capacity');
            const stFile = path.join(psDir, bat, 'status');
            if (fs.existsSync(capFile)) {
              const parsed = Number(fs.readFileSync(capFile, 'utf8').trim());
              if (Number.isFinite(parsed)) batteryPct = parsed;
            }
            if (fs.existsSync(stFile)) {
              batteryStatus = fs.readFileSync(stFile, 'utf8').trim() || null;
            }
          }
        }
      } catch {
        batteryPct = null;
      }

      let osLabel = `${os.type()} ${os.release()} (${process.arch})`;
      try {
        if (fs.existsSync('/etc/os-release')) {
          const osRel = fs.readFileSync('/etc/os-release', 'utf8');
          const m = osRel.match(/^PRETTY_NAME=(?:"([^"]+)"|(.+))$/m);
          if (m) osLabel = (m[1] || m[2] || osLabel).trim();
        }
      } catch {
        // fallback to os.type()
      }

      const [localLlamaOnline, pythonRouterOnline, adapters] = await Promise.all([
        probeLlamaCpp(getLoopbackLlamaUrl()),
        probePythonRouter(getLoopbackRouterUrl()),
        probeOsAdapters().catch(() => []),
      ]);

      return res.json({
        ok: true,
        checkedAt: new Date().toISOString(),
        edition: PLATYPI_OS_EDITION,
        version: PLATYPI_OS_VERSION,
        host: {
          platform: process.platform,
          arch: process.arch,
          hostname: os.hostname(),
          osLabel,
          piModel,
          cpuCores: cpus.length,
          cpuModel: (() => {
            const rawModel = (cpus[0]?.model || '').trim();
            return !rawModel || rawModel.toLowerCase() === 'unknown'
              ? `${osLabel} (${process.arch})`
              : rawModel;
          })(),
          loadAvg1m: typeof loadAvg[0] === 'number' ? Number(loadAvg[0].toFixed(2)) : null,
          uptimeSeconds: Math.floor(os.uptime()),
          totalRamBytes,
          freeRamBytes,
          ramUsedPct,
          diskTotalBytes,
          diskFreeBytes,
          diskUsedPct,
          temperatureC,
          batteryPct,
          batteryStatus,
        },
        services: {
          localLlamaOnline,
          pythonRouterOnline,
          cloudAiConfigured: Boolean(getGeminiClient()),
          wiresharkReady: process.platform === 'win32'
            ? fs.existsSync(path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'Npcap', 'wpcap.dll'))
            : fs.existsSync('/usr/bin/tshark') || fs.existsSync('/usr/local/bin/tshark'),
        },
        hardwareSummary: {
          touchscreenSupported: true,
          detectedAdapters: adapters.length,
          missingDriverNotes: 0,
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to probe host system health.';
      return res.status(500).json({ error: msg });
    }
  });

  // PlatyPi OS 1.1: Unified Model Vault Manager (list, checksum verify, import from drive, cleanup, delete, download script)
  const SAFE_MODEL_FILENAME_RE = /^[a-zA-Z0-9._-]+\.(gguf|bin|part)$/;

  app.get('/api/models/vault', (_req, res) => {
    try {
      const modelsDir = path.resolve(__dirname, 'models');
      const installedFiles: Array<{
        filename: string;
        bytes: number;
        sizeGb: number;
        modifiedAt: string;
        catalogId: string | null;
        sha256Prefix?: string;
      }> = [];
      const partialFiles: Array<{ filename: string; bytes: number; modifiedAt: string }> = [];

      const sumsMap = new Map<string, string>();
      const sumsPath = path.join(modelsDir, 'SHA256SUMS.txt');
      if (fs.existsSync(sumsPath)) {
        const raw = fs.readFileSync(sumsPath, 'utf8');
        for (const line of raw.split(/\r?\n/)) {
          const m = line.trim().match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
          if (m) sumsMap.set(path.basename(m[2].trim()), m[1].toLowerCase());
        }
      }

      if (fs.existsSync(modelsDir)) {
        for (const entry of fs.readdirSync(modelsDir, { withFileTypes: true })) {
          if (!entry.isFile()) continue;
          const full = path.join(modelsDir, entry.name);
          const stat = fs.statSync(full);
          if (entry.name.endsWith('.part')) {
            partialFiles.push({
              filename: entry.name,
              bytes: stat.size,
              modifiedAt: stat.mtime.toISOString(),
            });
          } else if (/\.(gguf|bin)$/i.test(entry.name)) {
            const match = VAULT_MODEL_CATALOG.find(
              (m) => m.filename.toLowerCase() === entry.name.toLowerCase()
            );
            const sum = sumsMap.get(entry.name);
            installedFiles.push({
              filename: entry.name,
              bytes: stat.size,
              sizeGb: Number((stat.size / (1024 * 1024 * 1024)).toFixed(2)),
              modifiedAt: stat.mtime.toISOString(),
              catalogId: match?.id || null,
              sha256Prefix: sum ? sum.slice(0, 16) : undefined,
            });
          }
        }
      }

      return res.json({
        ok: true,
        modelsDir,
        installedFiles,
        partialFiles,
        catalogCount: VAULT_MODEL_CATALOG.length,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to inspect local model vault.';
      return res.status(500).json({ error: msg });
    }
  });

  app.get('/api/models/vault/script', (req, res) => {
    const rawModels = String(req.query.models || '').trim();
    const ids = rawModels
      ? rawModels
          .split(',')
          .map((s) => s.trim())
          .filter((id) => VAULT_MODEL_CATALOG.some((m) => m.id === id))
      : ['gemma4-e4b', 'whisper-base-en'];
    const script = buildUnifiedModelVaultManagerScript(ids);
    return sendSmallAttachmentOrMeta(
      req,
      res,
      Buffer.from(script, 'utf8'),
      'platypi-vault.sh',
      'text/x-shellscript; charset=utf-8'
    );
  });

  app.post('/api/models/vault/action', (req, res) => {
    try {
      const action = String(req.body?.action || '').trim();
      const modelsDir = path.resolve(__dirname, 'models');
      fs.mkdirSync(modelsDir, { recursive: true });

      if (action === 'clean-partial') {
        let removed = 0;
        for (const entry of fs.readdirSync(modelsDir, { withFileTypes: true })) {
          if (entry.isFile() && entry.name.endsWith('.part')) {
            const target = path.resolve(modelsDir, entry.name);
            if (target.startsWith(modelsDir + path.sep)) {
              fs.unlinkSync(target);
              removed += 1;
            }
          }
        }
        return res.json({
          ok: true,
          action,
          removedCount: removed,
          message:
            removed > 0
              ? `Removed ${removed} incomplete .part download file(s).`
              : 'No incomplete .part download files found in models/.',
        });
      }

      if (action === 'verify') {
        const filename = path.basename(String(req.body?.filename || '').trim());
        if (!SAFE_MODEL_FILENAME_RE.test(filename) || filename.endsWith('.part')) {
          return res.status(400).json({ error: 'Invalid model filename.' });
        }
        const target = path.resolve(modelsDir, filename);
        if (!target.startsWith(modelsDir + path.sep) || !fs.existsSync(target)) {
          return res.status(404).json({ error: `Model file "${filename}" was not found in models/.` });
        }
        const hash = crypto.createHash('sha256');
        const fd = fs.openSync(target, 'r');
        const buf = Buffer.alloc(1024 * 1024);
        let bytesRead = 0;
        let totalBytes = 0;
        try {
          while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
            hash.update(buf.subarray(0, bytesRead));
            totalBytes += bytesRead;
          }
        } finally {
          fs.closeSync(fd);
        }
        const sha256 = hash.digest('hex');
        const sumsPath = path.join(modelsDir, 'SHA256SUMS.txt');
        const existingLines = fs.existsSync(sumsPath)
          ? fs
              .readFileSync(sumsPath, 'utf8')
              .split(/\r?\n/)
              .filter((line) => line.trim() && !line.trim().endsWith(` ${filename}`))
          : [];
        existingLines.push(`${sha256}  ${filename}`);
        fs.writeFileSync(sumsPath, `${existingLines.join('\n')}\n`, 'utf8');
        return res.json({
          ok: true,
          action,
          filename,
          bytes: totalBytes,
          sha256,
          message: `Verified SHA-256 for ${filename} (${sha256.slice(0, 16)}...) and recorded in models/SHA256SUMS.txt.`,
        });
      }

      if (action === 'delete') {
        const filename = path.basename(String(req.body?.filename || '').trim());
        if (!SAFE_MODEL_FILENAME_RE.test(filename)) {
          return res.status(400).json({ error: 'Invalid model filename.' });
        }
        const target = path.resolve(modelsDir, filename);
        if (!target.startsWith(modelsDir + path.sep) || !fs.existsSync(target)) {
          return res.status(404).json({ error: `Model file "${filename}" was not found.` });
        }
        fs.unlinkSync(target);
        return res.json({
          ok: true,
          action,
          filename,
          message: `Deleted ${filename} from local model vault.`,
        });
      }

      if (action === 'import-local') {
        const sourcePathRaw = String(req.body?.sourcePath || '').trim();
        if (!sourcePathRaw || sourcePathRaw.length > 512) {
          return res.status(400).json({ error: 'Provide a valid local path to an existing .gguf or .bin model file.' });
        }
        const resolvedSource = path.resolve(sourcePathRaw);
        const destFilename = path.basename(resolvedSource);
        if (!/^[a-zA-Z0-9._-]+\.(gguf|bin)$/.test(destFilename)) {
          return res.status(400).json({ error: 'Only .gguf and .bin model files with safe filenames can be imported.' });
        }
        if (!fs.existsSync(resolvedSource)) {
          return res.status(404).json({ error: `Source model file not found at "${resolvedSource}".` });
        }
        const stat = fs.statSync(resolvedSource);
        if (!stat.isFile()) {
          return res.status(400).json({ error: 'Source path must be a regular file.' });
        }
        const destFinal = path.resolve(modelsDir, destFilename);
        const destPart = path.resolve(modelsDir, `${destFilename}.part`);
        if (!destFinal.startsWith(modelsDir + path.sep) || !destPart.startsWith(modelsDir + path.sep)) {
          return res.status(400).json({ error: 'Invalid model destination path.' });
        }
        fs.copyFileSync(resolvedSource, destPart);
        fs.renameSync(destPart, destFinal);
        return res.json({
          ok: true,
          action,
          filename: destFilename,
          bytes: stat.size,
          message: `Imported ${destFilename} (${(stat.size / (1024 * 1024)).toFixed(1)} MB) atomically into models/.`,
        });
      }

      return res.status(400).json({
        error: 'Unsupported vault action. Use verify, delete, clean-partial, or import-local.',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Model vault operation failed.';
      return res.status(500).json({ error: msg });
    }
  });

  const MAX_DOWNLOAD_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MiB per chunk (safely under 32 MiB Cloud Run proxy cap)

  const sendFileOrChunk = (
    req: express.Request,
    res: express.Response,
    filePath: string,
    filename: string,
    contentType: string
  ) => {
    const stat = fs.statSync(filePath);
    const totalBytes = stat.size;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-PlatyPi-Total-Bytes', String(totalBytes));
    res.setHeader('X-PlatyPi-Chunk-Support', '1');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    if (req.query.meta === '1') {
      return res.json({
        ok: true,
        meta: true,
        filename,
        bytes: totalBytes,
        contentType,
        chunkSupport: true,
      });
    }

    if (req.method === 'HEAD') {
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(totalBytes));
      return res.status(200).end();
    }

    if (req.query.chunkOffset !== undefined) {
      const offset = Number(req.query.chunkOffset);
      const requestedLen =
        req.query.chunkLength !== undefined ? Number(req.query.chunkLength) : MAX_DOWNLOAD_CHUNK_BYTES;
      if (
        !Number.isInteger(offset) ||
        offset < 0 ||
        offset >= totalBytes ||
        !Number.isInteger(requestedLen) ||
        requestedLen <= 0
      ) {
        return res.status(416).json({ error: 'Invalid chunkOffset or chunkLength.', totalBytes });
      }
      const chunkLen = Math.min(requestedLen, MAX_DOWNLOAD_CHUNK_BYTES, totalBytes - offset);
      const chunkBuf = Buffer.allocUnsafe(chunkLen);
      const fd = fs.openSync(filePath, 'r');
      let bytesRead = 0;
      try {
        while (bytesRead < chunkLen) {
          const n = fs.readSync(fd, chunkBuf, bytesRead, chunkLen - bytesRead, offset + bytesRead);
          if (n <= 0) break;
          bytesRead += n;
        }
      } finally {
        fs.closeSync(fd);
      }
      const slice = bytesRead === chunkLen ? chunkBuf : chunkBuf.subarray(0, bytesRead);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(slice.length));
      res.setHeader('X-PlatyPi-Chunk-Offset', String(offset));
      res.setHeader('X-PlatyPi-Chunk-Length', String(slice.length));
      return res.status(200).send(slice);
    }

    res.setHeader('Content-Type', contentType);
    return res.sendFile(filePath);
  };

  const sendBufferOrChunk = (
    req: express.Request,
    res: express.Response,
    buf: Buffer,
    filename: string,
    contentType: string
  ) => {
    const totalBytes = buf.length;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-PlatyPi-Total-Bytes', String(totalBytes));
    res.setHeader('X-PlatyPi-Chunk-Support', '1');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    if (req.query.meta === '1') {
      return res.json({
        ok: true,
        meta: true,
        filename,
        bytes: totalBytes,
        contentType,
        chunkSupport: true,
      });
    }

    if (req.method === 'HEAD') {
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(totalBytes));
      return res.status(200).end();
    }

    if (req.query.chunkOffset !== undefined) {
      const offset = Number(req.query.chunkOffset);
      const requestedLen =
        req.query.chunkLength !== undefined ? Number(req.query.chunkLength) : MAX_DOWNLOAD_CHUNK_BYTES;
      if (
        !Number.isInteger(offset) ||
        offset < 0 ||
        offset >= totalBytes ||
        !Number.isInteger(requestedLen) ||
        requestedLen <= 0
      ) {
        return res.status(416).json({ error: 'Invalid chunkOffset or chunkLength.', totalBytes });
      }
      const chunkLen = Math.min(requestedLen, MAX_DOWNLOAD_CHUNK_BYTES, totalBytes - offset);
      const slice = buf.subarray(offset, offset + chunkLen);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(slice.length));
      res.setHeader('X-PlatyPi-Chunk-Offset', String(offset));
      res.setHeader('X-PlatyPi-Chunk-Length', String(slice.length));
      return res.status(200).send(slice);
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(totalBytes));
    return res.status(200).send(buf);
  };

  // Bounded short-lived registry for staged POST build artifacts so large (25–60 MB)
  // Windows, Linux, and Raspberry Pi 5 OS images/kits transfer via 4 MiB chunks
  // safely below Cloud Run's 32 MiB HTTP/1.1 response limit.
  const PREPARED_DOWNLOAD_TTL_MS = 5 * 60 * 1000;
  const MAX_PREPARED_DOWNLOADS = 6;
  const MAX_PREPARED_DOWNLOAD_BYTES = 256 * 1024 * 1024;
  const preparedPostDownloads = new Map<
    string,
    { buffer: Buffer; filename: string; contentType: string; createdAt: number }
  >();

  const prunePreparedPostDownloads = () => {
    const now = Date.now();
    for (const [token, entry] of preparedPostDownloads.entries()) {
      if (now - entry.createdAt > PREPARED_DOWNLOAD_TTL_MS) {
        preparedPostDownloads.delete(token);
      }
    }
    while (preparedPostDownloads.size > MAX_PREPARED_DOWNLOADS) {
      const oldestKey = preparedPostDownloads.keys().next().value;
      if (!oldestKey) break;
      preparedPostDownloads.delete(oldestKey);
    }
    let totalBytes = 0;
    for (const entry of preparedPostDownloads.values()) {
      totalBytes += entry.buffer.length;
    }
    while (totalBytes > MAX_PREPARED_DOWNLOAD_BYTES && preparedPostDownloads.size > 1) {
      const oldestKey = preparedPostDownloads.keys().next().value;
      if (!oldestKey) break;
      const oldest = preparedPostDownloads.get(oldestKey);
      preparedPostDownloads.delete(oldestKey);
      if (oldest) totalBytes -= oldest.buffer.length;
    }
  };

  const sendPostDownloadOrStaged = (
    req: express.Request,
    res: express.Response,
    payload: Buffer | string,
    filename: string,
    contentType: string,
    extraHeaders?: Record<string, string>
  ) => {
    const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, 'utf8');
    if (extraHeaders) {
      for (const [k, v] of Object.entries(extraHeaders)) {
        res.setHeader(k, v);
      }
    }
    const wantsStaged =
      req.query.staged === '1' ||
      String(req.get('x-platypi-staged-download') || '').trim() === '1';

    if (wantsStaged) {
      prunePreparedPostDownloads();
      const token = crypto.randomBytes(18).toString('hex');
      preparedPostDownloads.set(token, {
        buffer: buf,
        filename,
        contentType,
        createdAt: Date.now(),
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({
        ok: true,
        staged: true,
        token,
        downloadUrl: `/api/downloads/prepared/${token}`,
        filename,
        bytes: buf.length,
        contentType,
        chunkSupport: true,
      });
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(buf);
  };

  app.get('/api/downloads/prepared/:token', (req, res) => {
    prunePreparedPostDownloads();
    const token = String(req.params.token || '').trim();
    if (!/^[a-f0-9]{16,64}$/i.test(token)) {
      return res.status(400).json({ ok: false, error: 'Invalid prepared download token.' });
    }
    const entry = preparedPostDownloads.get(token);
    if (!entry) {
      return res.status(404).json({
        ok: false,
        error: 'Prepared download expired or was evicted. Click Download again to rebuild.',
      });
    }
    // Refresh timestamp while chunks are actively being read
    entry.createdAt = Date.now();
    return sendBufferOrChunk(req, res, entry.buffer, entry.filename, entry.contentType);
  });

  app.head('/api/downloads/prepared/:token', (req, res) => {
    prunePreparedPostDownloads();
    const token = String(req.params.token || '').trim();
    const entry = /^[a-f0-9]{16,64}$/i.test(token) ? preparedPostDownloads.get(token) : undefined;
    if (!entry) {
      return res.status(404).end();
    }
    return sendBufferOrChunk(req, res, entry.buffer, entry.filename, entry.contentType);
  });

  app.get('/api/release/file/:filename', (req, res) => {
    try {
      const safeName = path.basename(String(req.params.filename || ''));
      if (!(EXPECTED_RELEASE_FILENAMES as readonly string[]).includes(safeName)) {
        const manifest = getFreshReleaseManifest();
        if (!manifest.artifacts.some((a) => a.filename === safeName)) {
          return res.status(404).json({ error: 'Unknown release artifact.' });
        }
      }
      let filePath = getExistingReleaseFilePath(safeName);
      if (!filePath) {
        const manifest = getFreshReleaseManifest();
        if (!manifest.artifacts.some((a) => a.filename === safeName)) {
          return res.status(404).json({ error: 'Unknown release artifact.' });
        }
        filePath = getExistingReleaseFilePath(safeName);
      }
      if (!filePath) {
        return res.status(404).json({ error: 'Release file missing on disk.' });
      }
      const lower = safeName.toLowerCase();
      const contentType = lower.endsWith('.apk')
        ? 'application/vnd.android.package-archive'
        : lower.endsWith('.zip')
          ? 'application/zip'
          : lower.endsWith('.exe') || lower.endsWith('.bat')
            ? 'application/octet-stream'
            : lower.endsWith('.json')
              ? 'application/json; charset=utf-8'
              : 'text/x-shellscript; charset=utf-8';
      return sendFileOrChunk(req, res, filePath, safeName, contentType);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to serve release artifact.';
      return res.status(500).json({ error: msg });
    }
  });

  // Single-slot LRU cache with 5-minute idle eviction for the 3 unified multi-OS folder editions
  const editionBundleCache = new Map<
    PlatyPiEditionId,
    { mtimeMs: number; filename: string; folderName: string; buffer: Buffer }
  >();
  let editionCacheEvictTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduleEditionCacheEvict = () => {
    if (editionCacheEvictTimer) clearTimeout(editionCacheEvictTimer);
    editionCacheEvictTimer = setTimeout(() => {
      editionBundleCache.clear();
      editionCacheEvictTimer = null;
    }, 5 * 60_000);
    if (typeof editionCacheEvictTimer.unref === 'function') {
      editionCacheEvictTimer.unref();
    }
  };

  app.get('/api/edition-bundle/:edition', (req, res) => {
    try {
      const editionId = normalizePlatyPiEditionId(req.params.edition);
      if (!editionId) {
        return res
          .status(400)
          .json({ error: 'Invalid PlatyPi edition. Choose lite, os, or beast.' });
      }

      const manifestPath = path.join(__dirname, 'releases', 'release-manifest.json');
      if (!fs.existsSync(manifestPath)) {
        getFreshReleaseManifest();
      }
      const mtimeMs = fs.existsSync(manifestPath) ? fs.statSync(manifestPath).mtimeMs : 0;

      let cached = editionBundleCache.get(editionId);
      if (!cached || cached.mtimeMs !== mtimeMs) {
        editionBundleCache.clear();
        const built = buildEditionFolderBundleBuffer(__dirname, editionId);
        cached = {
          mtimeMs,
          filename: built.filename,
          folderName: built.folderName,
          buffer: built.buffer,
        };
        editionBundleCache.set(editionId, cached);
      }
      scheduleEditionCacheEvict();

      res.setHeader('X-PlatyPi-Edition', editionId);
      res.setHeader('X-PlatyPi-Folder', cached.folderName);
      return sendBufferOrChunk(req, res, cached.buffer, cached.filename, 'application/zip');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to package edition folder.';
      console.error('Edition bundle error:', msg);
      return res.status(500).json({ error: 'Unable to build PlatyPi edition folder archive.' });
    }
  });

  // Live folder manifest inspector for each all-in-one bootable variant folder
  app.get('/api/edition-bundle/:edition/manifest', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const editionId = normalizePlatyPiEditionId(req.params.edition);
      if (!editionId) {
        return res
          .status(400)
          .json({ ok: false, error: 'Invalid PlatyPi variant. Choose lite, os, or beast.' });
      }
      const manifestPath = path.join(__dirname, 'releases', 'release-manifest.json');
      if (!fs.existsSync(manifestPath)) {
        getFreshReleaseManifest();
      }
      const summary = inspectEditionFolderSummary(__dirname, editionId);
      return res.json({ ok: true, summary });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to inspect variant folder.';
      console.error('Edition manifest error:', msg);
      return res.status(500).json({ ok: false, error: 'Unable to inspect PlatyPi variant folder.' });
    }
  });

  // Materialize one or all 3 complete ready-to-boot variant folders onto disk (releases/variants/<FolderName>/)
  app.post('/api/edition-bundle/materialize', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const rawEdition = typeof req.body?.editionId === 'string' ? req.body.editionId.trim().toLowerCase() : 'all';
      const manifestPath = path.join(__dirname, 'releases', 'release-manifest.json');
      if (!fs.existsSync(manifestPath)) {
        getFreshReleaseManifest();
      }

      if (rawEdition === 'all' || rawEdition === '') {
        const folders = materializeAllVariantFoldersOnDisk(__dirname);
        return res.json({
          ok: true,
          folders,
          message: `Built all ${folders.length} self-contained bootable variant folders in releases/variants/ (PlatyPi-Lite/, PlatyPi-OS/, PlatyPi-Beast/).`,
        });
      }

      const editionId = normalizePlatyPiEditionId(rawEdition);
      if (!editionId) {
        return res
          .status(400)
          .json({ ok: false, error: 'Invalid PlatyPi variant. Choose lite, os, beast, or all.' });
      }

      const folder = materializeVariantFolderOnDisk(__dirname, editionId);
      return res.json({
        ok: true,
        folders: [folder],
        message: `Built complete bootable folder ${folder.relativePath}/ (${folder.filesWritten} files) ready to copy onto any USB stick or external HD.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to materialize variant folder.';
      console.error('Edition materialize error:', msg);
      return res.status(500).json({ ok: false, error: 'Unable to build variant folder on disk.' });
    }
  });

  // Probe host system for mounted removable USB flash drives
  const probeMountedUsbDrives = async (): Promise<DetectedUsbDrive[]> => {
    const drives: DetectedUsbDrive[] = [];
    const plat = process.platform;

    if (plat === 'linux') {
      try {
        const { stdout } = await execFileAsync(
          'lsblk',
          ['-J', '-b', '-o', 'NAME,LABEL,MOUNTPOINT,FSTYPE,SIZE,FSAVAIL,RM,TRAN'],
          { timeout: 4000 }
        );
        const parsed = JSON.parse(stdout || '{}');
        const blockdevices = Array.isArray(parsed.blockdevices) ? parsed.blockdevices : [];

        const walkDevices = (list: any[]) => {
          for (const item of list) {
            const mount = typeof item.mountpoint === 'string' ? item.mountpoint.trim() : '';
            const isRemovable = Boolean(item.rm === true || item.rm === 1 || item.tran === 'usb');
            const isPlatyPiVolume = item.label && /PLATYPI/i.test(String(item.label));
            const isRemovableMount =
              mount.startsWith('/media/') || mount.startsWith('/run/media/') || mount.startsWith('/mnt/');
            if (mount && mount !== '/' && mount !== '/boot' && (isRemovable || isPlatyPiVolume || isRemovableMount)) {
              drives.push({
                id: String(item.name || mount),
                label: String(item.label || path.basename(mount) || item.name || 'USB Drive'),
                mountPath: mount,
                fsType: String(item.fstype || 'exfat').toLowerCase(),
                totalBytes: Number(item.size) || 0,
                freeBytes: Number(item.fsavail) || 0,
                isRemovable: true,
              });
            }
            if (Array.isArray(item.children)) {
              walkDevices(item.children);
            }
          }
        };
        walkDevices(blockdevices);
        return drives;
      } catch {
        // Return empty if lsblk fails or not present
      }
    }

    if (plat === 'darwin') {
      try {
        if (fs.existsSync('/Volumes')) {
          const entries = fs.readdirSync('/Volumes');
          for (const name of entries) {
            if (name.startsWith('Macintosh HD')) continue;
            const fullPath = path.join('/Volumes', name);
            try {
              const { stdout } = await execFileAsync('df', ['-Pk', fullPath], { timeout: 3000 });
              const lines = stdout.trim().split('\n');
              if (lines.length >= 2) {
                const parts = lines[1].split(/\s+/);
                const totalKb = Number(parts[1]) || 0;
                const freeKb = Number(parts[3]) || 0;
                drives.push({
                  id: `vol-${name}`,
                  label: name,
                  mountPath: fullPath,
                  fsType: 'exfat',
                  totalBytes: totalKb * 1024,
                  freeBytes: freeKb * 1024,
                  isRemovable: true,
                });
              }
            } catch {
              // Skip unreadable volume
            }
          }
        }
        return drives;
      } catch {
        // Ignore
      }
    }

    if (plat === 'win32') {
      try {
        const { stdout } = await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            "Get-Volume | Where-Object { $_.DriveLetter -and $_.DriveLetter -ne 'C' } | Select-Object DriveLetter, FileSystemLabel, FileSystem, Size, SizeRemaining, DriveType | ConvertTo-Json -Compress",
          ],
          { timeout: 4500 }
        );
        const parsed = JSON.parse(stdout || '[]');
        const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
        for (const row of list) {
          const letter = String(row.DriveLetter || '').toUpperCase();
          if (!letter || letter === 'C') continue;
          const isRemovable =
            row.DriveType === 'Removable' || /PLATYPI/i.test(String(row.FileSystemLabel || ''));
          drives.push({
            id: `win-drive-${letter}`,
            label: String(row.FileSystemLabel || `Drive ${letter}:`),
            mountPath: `${letter}:\\`,
            fsType: String(row.FileSystem || 'exFAT').toLowerCase(),
            totalBytes: Number(row.Size) || 0,
            freeBytes: Number(row.SizeRemaining) || 0,
            isRemovable: Boolean(isRemovable),
          });
        }
        return drives;
      } catch {
        // Ignore
      }
    }

    return drives;
  };

  // Safe USB drive enumeration endpoint
  app.get('/api/flash-drive/drives', async (_req, res) => {
    try {
      const drives = await probeMountedUsbDrives();
      return res.json({
        ok: true,
        hostPlatform: process.platform,
        drives,
        note:
          drives.length > 0
            ? `Detected ${drives.length} mounted removable drive(s).`
            : 'No removable USB drives currently detected. Insert a flash drive formatted as exFAT or run the automated script on your target machine.',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to probe USB drives.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Direct USB flash drive write with SHA-256 integrity verification
  app.post('/api/flash-drive/provision', (req, res) => {
    try {
      const targetPath = String(req.body?.targetPath || '').trim();
      const validation = validateUsbMountTarget(targetPath);
      if (!validation.valid) {
        return res.status(400).json({ ok: false, error: validation.error });
      }

      const captureExports = Array.isArray(req.body?.captureExports)
        ? (req.body.captureExports as Array<{ filename: string; content: string }>)
        : [];
      const workspaceSnapshotJson =
        typeof req.body?.workspaceSnapshotJson === 'string' && req.body.workspaceSnapshotJson.trim().length > 2
          ? req.body.workspaceSnapshotJson
          : null;

      const rawEdition = req.body?.editionId;
      const editionId = rawEdition !== undefined && rawEdition !== null && rawEdition !== ''
        ? normalizePlatyPiEditionId(rawEdition)
        : null;
      if (rawEdition !== undefined && rawEdition !== null && rawEdition !== '' && !editionId) {
        return res.status(400).json({ ok: false, error: 'Invalid editionId. Choose lite, os, or beast.' });
      }

      const result = provisionFlashDriveDirectorySync({
        rootDir: __dirname,
        targetDir: validation.normalizedPath,
        editionId: editionId ?? undefined,
        customOverrides: Boolean(req.body?.customOverrides),
        includePiSdKit: req.body?.includePiSdKit !== false,
        includeAndroidKit: req.body?.includeAndroidKit !== false,
        includeOfflineApk: req.body?.includeOfflineApk !== false,
        includeWiresharkDrivers: req.body?.includeWiresharkDrivers !== false,
        workspaceSnapshotJson,
        captureExports,
      });

      return res.json({
        ok: true,
        ...result,
        message: `Successfully provisioned ${editionId ? `PlatyPi (${editionId.toUpperCase()})` : 'PlatyPi'} to ${validation.normalizedPath} (${result.filesWritten} files written, ${result.verifiedChecksums} verified checksums).`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to provision flash drive.';
      console.error('Flash drive provision error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Download a fully customized one-shot USB ZIP honoring every kit toggle, label, AI tier, snapshot, and captures
  app.post('/api/flash-drive/custom-bundle', (req, res) => {
    try {
      const editionId = normalizePlatyPiEditionId(req.body?.editionId) ?? 'os';
      const rawOptions = (req.body?.options && typeof req.body.options === 'object'
        ? req.body.options
        : {}) as Record<string, unknown>;

      const allowedCapacities = new Set(['16gb', '32gb', '64gb', '128gb-plus']);
      const allowedAiPacks = new Set(['none', 'edge-4b', 'hybrid-14b', 'hybrid-27b']);
      const capacityTier = allowedCapacities.has(String(rawOptions.capacityTier || ''))
        ? String(rawOptions.capacityTier)
        : '64gb';
      const aiPackId = allowedAiPacks.has(String(rawOptions.aiPackId || ''))
        ? String(rawOptions.aiPackId)
        : 'hybrid-14b';
      const targetLabel =
        String(rawOptions.targetLabel || 'PLATYPI')
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 16) || 'PLATYPI';

      const workspaceSnapshotJson =
        rawOptions.includeWorkspaceSnapshot !== false &&
        typeof req.body?.workspaceSnapshotJson === 'string' &&
        req.body.workspaceSnapshotJson.trim().length > 2 &&
        req.body.workspaceSnapshotJson.length <= 2 * 1024 * 1024
          ? req.body.workspaceSnapshotJson
          : null;

      const rawCaptures =
        rawOptions.includeCapturesFolder !== false && Array.isArray(req.body?.captureExports)
          ? (req.body.captureExports as Array<{ filename?: unknown; content?: unknown }>)
          : [];
      const captureExports = rawCaptures
        .slice(0, 100)
        .filter((c) => typeof c?.filename === 'string' && typeof c?.content === 'string')
        .map((c) => ({
          filename: String(c.filename).slice(0, 120),
          content: String(c.content).slice(0, 512 * 1024),
        }));

      const built = buildCustomFlashDriveZipBufferSync({
        rootDir: __dirname,
        editionId,
        targetLabel,
        capacityTier,
        aiPackId,
        includePiSdKit: rawOptions.includePiSdKit !== false,
        includeAndroidKit: rawOptions.includeAndroidKit !== false,
        includeOfflineApk: rawOptions.includeOfflineApk !== false,
        includeWiresharkDrivers: rawOptions.includeWiresharkDrivers !== false,
        workspaceSnapshotJson,
        captureExports,
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${built.filename}"`);
      res.setHeader('Content-Length', String(built.buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-PlatyPi-Custom-Entries', String(built.entryCount));
      return res.send(built.buffer);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build custom USB bundle.';
      console.error('Custom USB bundle error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Helper to strictly normalize & validate incoming Raspberry Pi 5 Flagship OS build config
  const parsePi5ConfigFromBody = (raw: unknown): { config: Pi5OsBuildConfig; error?: string } => {
    const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const presetRaw = String(obj.presetId || 'pi5-field') as Pi5PresetId;
    const presetId: Pi5PresetId = Object.prototype.hasOwnProperty.call(PI5_PRESETS, presetRaw)
      ? presetRaw
      : 'pi5-field';
    const base = PI5_PRESETS[presetId].defaultConfig;

    const allowedRam = new Set<Pi5RamTierGb>([4, 8, 16]);
    const allowedMedia = new Set<Pi5BootMedia>(['microsd', 'usb-ssd', 'nvme']);
    const allowedStorage = new Set<Pi5StorageGb>([16, 32, 64, 128, 256]);
    const allowedDisplay = new Set<Pi5DisplayMode>([
      'touch2-auto',
      'touch2-5',
      'touch2-7',
      'hdmi-desktop',
      'headless',
    ]);
    const allowedAi = new Set<Pi5AiPackId>(['none', 'edge-3b', 'edge-4b', 'edge-4b-coder-7b']);
    const allowedBand = new Set<Pi5HotspotBand>(['5ghz', '2.4ghz']);

    const ramNum = Number(obj.ramTierGb) as Pi5RamTierGb;
    const storageNum = Number(obj.storageGb) as Pi5StorageGb;
    const bootMediaRaw = String(obj.bootMedia || base.bootMedia) as Pi5BootMedia;
    const displayRaw = String(obj.displayMode || base.displayMode) as Pi5DisplayMode;
    const aiRaw = String(obj.aiPackId || base.aiPackId) as Pi5AiPackId;
    const bandRaw = String(obj.hotspotBand || base.hotspotBand) as Pi5HotspotBand;

    const config: Pi5OsBuildConfig = {
      presetId,
      ramTierGb: allowedRam.has(ramNum) ? ramNum : base.ramTierGb,
      bootMedia: allowedMedia.has(bootMediaRaw) ? bootMediaRaw : base.bootMedia,
      storageGb: allowedStorage.has(storageNum) ? storageNum : base.storageGb,
      enablePcieGen3: obj.enablePcieGen3 === undefined ? base.enablePcieGen3 : Boolean(obj.enablePcieGen3),
      displayMode: allowedDisplay.has(displayRaw) ? displayRaw : base.displayMode,
      hostname: typeof obj.hostname === 'string' ? obj.hostname.trim() : base.hostname,
      enableHotspot: obj.enableHotspot === undefined ? base.enableHotspot : Boolean(obj.enableHotspot),
      hotspotSsid: typeof obj.hotspotSsid === 'string' ? obj.hotspotSsid.trim() : base.hotspotSsid,
      hotspotPassword:
        typeof obj.hotspotPassword === 'string' ? obj.hotspotPassword : base.hotspotPassword,
      hotspotBand: allowedBand.has(bandRaw) ? bandRaw : base.hotspotBand,
      hotspotIp: PI5_DEFAULT_HOTSPOT_IP,
      enableUsbGadget:
        obj.enableUsbGadget === undefined ? base.enableUsbGadget : Boolean(obj.enableUsbGadget),
      usbGadgetIp: PI5_DEFAULT_USB_GADGET_IP,
      aiPackId: allowedAi.has(aiRaw) ? aiRaw : base.aiPackId,
      includeT114Meshtastic: obj.includeT114Meshtastic !== false,
      includeSdrSpectrum: obj.includeSdrSpectrum !== false,
      includeWifiMonitorTools: obj.includeWifiMonitorTools !== false,
      includeGpsGnss: obj.includeGpsGnss !== false,
      includeAndroidCompanionApk: obj.includeAndroidCompanionApk !== false,
      includeWorkspaceSnapshot: obj.includeWorkspaceSnapshot !== false,
      includeCapturesFolder: obj.includeCapturesFolder !== false,
    };

    const validation = validatePi5AccessConfig(config);
    if (!validation.valid) {
      return { config, error: validation.errors.join(' ') };
    }
    return {
      config: {
        ...config,
        hostname: validation.sanitizedHostname,
        hotspotSsid: validation.sanitizedSsid,
      },
    };
  };

  // Raspberry Pi 5 Flagship OS Kit ZIP download (microSD / USB 3 SSD / PCIe NVMe + Hotspot + USB-C Gadget)
  app.post('/api/pi5-os/build-kit', (req, res) => {
    try {
      const { config, error } = parsePi5ConfigFromBody(req.body?.config);
      if (error) {
        return res.status(400).json({ ok: false, error });
      }

      const workspaceSnapshotJson =
        config.includeWorkspaceSnapshot &&
        typeof req.body?.workspaceSnapshotJson === 'string' &&
        req.body.workspaceSnapshotJson.trim().length > 2 &&
        req.body.workspaceSnapshotJson.length <= 2 * 1024 * 1024
          ? req.body.workspaceSnapshotJson
          : null;

      const rawCaptures =
        config.includeCapturesFolder && Array.isArray(req.body?.captureExports)
          ? (req.body.captureExports as Array<{ filename?: unknown; content?: unknown }>)
          : [];
      const captureExports = rawCaptures
        .slice(0, 100)
        .filter((c) => typeof c?.filename === 'string' && typeof c?.content === 'string')
        .map((c) => ({
          filename: String(c.filename).slice(0, 120),
          content: String(c.content).slice(0, 512 * 1024),
        }));

      const sshConfig = normalizePi5SshRemoteConfig(
        req.body?.sshConfig as Partial<Pi5SshRemoteConfig> | undefined
      );

      const built = buildPi5FlagshipKitZipBufferSync({
        rootDir: __dirname,
        config,
        sshConfig,
        workspaceSnapshotJson,
        captureExports,
      });

      return sendPostDownloadOrStaged(
        req,
        res,
        built.buffer,
        built.filename,
        'application/zip',
        { 'X-PlatyPi-Pi5-Entries': String(built.entryCount) }
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to package Raspberry Pi 5 OS kit.';
      console.error('Pi 5 OS kit build error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Direct injection onto a mounted Raspberry Pi 5 bootfs drive (microSD / USB 3 SSD / NVMe enclosure)
  app.post('/api/pi5-os/provision-bootfs', (req, res) => {
    try {
      const targetPath = String(req.body?.targetPath || '').trim();
      const pathVal = validateUsbMountTarget(targetPath);
      if (!pathVal.valid) {
        return res.status(400).json({ ok: false, error: pathVal.error });
      }

      if (req.body?.mode === 'alongside-pios') {
        const oneShotCfg = normalizePi5OneShotConfig(
          (req.body?.oneShotConfig as Partial<Pi5OneShotConfig> | undefined) ?? undefined
        );
        const workspaceSnapshotJson =
          oneShotCfg.includeWorkspaceSnapshot &&
          typeof req.body?.workspaceSnapshotJson === 'string' &&
          req.body.workspaceSnapshotJson.trim().length > 2 &&
          req.body.workspaceSnapshotJson.length <= 2 * 1024 * 1024
            ? req.body.workspaceSnapshotJson
            : null;
        const rawCaptures =
          oneShotCfg.includeCapturesFolder && Array.isArray(req.body?.captureExports)
            ? (req.body.captureExports as Array<{ filename?: unknown; content?: unknown }>)
            : [];
        const captureExports = rawCaptures
          .slice(0, 100)
          .filter((c) => typeof c?.filename === 'string' && typeof c?.content === 'string')
          .map((c) => ({
            filename: String(c.filename).slice(0, 120),
            content: String(c.content).slice(0, 512 * 1024),
          }));

        const result = provisionPi5AlongsideBootfsSync({
          rootDir: __dirname,
          targetDir: pathVal.normalizedPath,
          config: oneShotCfg,
          workspaceSnapshotJson,
          captureExports,
        });

        return res.json({
          ok: true,
          ...result,
          message: `Bundled PlatyPi OS alongside Raspberry Pi OS onto ${pathVal.normalizedPath} (${result.filesWritten} files written, ${result.verifiedChecksums} SHA-256 verified). First boot keeps your Pi OS Desktop/Wi-Fi and auto-starts PlatyPi OS.`,
        });
      }

      const { config, error } = parsePi5ConfigFromBody(req.body?.config);
      if (error) {
        return res.status(400).json({ ok: false, error });
      }

      const workspaceSnapshotJson =
        config.includeWorkspaceSnapshot &&
        typeof req.body?.workspaceSnapshotJson === 'string' &&
        req.body.workspaceSnapshotJson.trim().length > 2 &&
        req.body.workspaceSnapshotJson.length <= 2 * 1024 * 1024
          ? req.body.workspaceSnapshotJson
          : null;

      const rawCaptures =
        config.includeCapturesFolder && Array.isArray(req.body?.captureExports)
          ? (req.body.captureExports as Array<{ filename?: unknown; content?: unknown }>)
          : [];
      const captureExports = rawCaptures
        .slice(0, 100)
        .filter((c) => typeof c?.filename === 'string' && typeof c?.content === 'string')
        .map((c) => ({
          filename: String(c.filename).slice(0, 120),
          content: String(c.content).slice(0, 512 * 1024),
        }));

      const sshConfig = normalizePi5SshRemoteConfig(
        req.body?.sshConfig as Partial<Pi5SshRemoteConfig> | undefined
      );

      const result = provisionPi5BootfsDirectorySync({
        rootDir: __dirname,
        targetDir: pathVal.normalizedPath,
        config,
        sshConfig,
        workspaceSnapshotJson,
        captureExports,
      });

      return res.json({
        ok: true,
        ...result,
        message: `Injected PlatyPi OS for Raspberry Pi 5 (${config.bootMedia}) into ${pathVal.normalizedPath} (${result.filesWritten} files written, ${result.verifiedChecksums} SHA-256 verified).`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to inject Pi 5 OS overlay.';
      console.error('Pi 5 bootfs provision error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Cached default flagship direct-flash .img.gz for Raspberry Pi Imager (--repo or direct download)
  let cachedDefaultPi5DirectImage: { versionName: string; built: BuiltPi5DirectImage } | null =
    null;

  const getOrBuildDefaultPi5DirectImage = (): {
    versionName: string;
    built: BuiltPi5DirectImage;
  } => {
    const manifest = ensureFreshReleaseFiles(__dirname);
    if (
      cachedDefaultPi5DirectImage &&
      cachedDefaultPi5DirectImage.versionName === manifest.versionName
    ) {
      return cachedDefaultPi5DirectImage;
    }
    const built = buildPi5DirectFlashImageSync({
      config: { ...PI5_PRESETS['pi5-field'].defaultConfig },
      versionName: manifest.versionName,
      rootDir: __dirname,
    });
    cachedDefaultPi5DirectImage = { versionName: manifest.versionName, built };
    return cachedDefaultPi5DirectImage;
  };

  // Direct-Flash Raspberry Pi 5 Custom OS Disk Image (.img.gz) — bypasses installing Raspberry Pi OS
  app.post('/api/pi5-os/build-direct-image', (req, res) => {
    try {
      const { config, error } = parsePi5ConfigFromBody(req.body?.config);
      if (error) {
        return res.status(400).json({ ok: false, error });
      }
      const manifest = ensureFreshReleaseFiles(__dirname);

      const rawWorkspaceSnapshotJson =
        config.includeWorkspaceSnapshot &&
        typeof req.body?.workspaceSnapshotJson === 'string' &&
        req.body.workspaceSnapshotJson.trim().length > 2 &&
        req.body.workspaceSnapshotJson.length <= 2 * 1024 * 1024
          ? req.body.workspaceSnapshotJson
          : null;
      const workspaceSnapshotJson = rawWorkspaceSnapshotJson
        ? patchOsSnapshotJsonWithEvolutions(rawWorkspaceSnapshotJson, 'os-image', 'Pi 5 SSD Image')
        : null;

      const rawCaptures =
        config.includeCapturesFolder && Array.isArray(req.body?.captureExports)
          ? (req.body.captureExports as Array<{ filename?: unknown; content?: unknown }>)
          : [];
      const captureExports = rawCaptures
        .slice(0, 50)
        .filter((c) => typeof c?.filename === 'string' && typeof c?.content === 'string')
        .map((c) => ({
          filename: String(c.filename).slice(0, 120),
          content: String(c.content).slice(0, 256 * 1024),
        }));

      const sshConfig = normalizePi5SshRemoteConfig(
        req.body?.sshConfig as Partial<Pi5SshRemoteConfig> | undefined
      );
      const bootConfig = normalizeDesktopSecurityConfig(
        req.body?.bootConfig as Partial<DesktopSecurityConfig> | undefined
      );

      const built = buildPi5DirectFlashImageSync({
        config,
        versionName: manifest.versionName,
        rootDir: __dirname,
        sshConfig,
        bootConfig,
        workspaceSnapshotJson,
        captureExports,
      });

      return sendPostDownloadOrStaged(
        req,
        res,
        built.gzippedBuffer,
        built.filename,
        'application/gzip',
        {
          'X-PlatyPi-Extract-Size': String(built.extractSize),
          'X-PlatyPi-Extract-Sha256': built.extractSha256,
          'X-PlatyPi-Download-Sha256': built.downloadSha256,
          'X-PlatyPi-Partuuid': built.rootPartUuid,
          'X-PlatyPi-Files-Count': String(built.filesWritten),
        }
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to build direct-flash Raspberry Pi 5 OS image.';
      console.error('Pi 5 direct OS image build error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Live GET endpoint for Raspberry Pi Imager (--repo) direct streaming of the .img.gz
  app.get('/api/pi5-os/direct-image.img.gz', (req, res) => {
    try {
      const { built } = getOrBuildDefaultPi5DirectImage();
      res.setHeader('X-PlatyPi-Extract-Size', String(built.extractSize));
      res.setHeader('X-PlatyPi-Extract-Sha256', built.extractSha256);
      res.setHeader('X-PlatyPi-Download-Sha256', built.downloadSha256);
      res.setHeader('X-PlatyPi-Partuuid', built.rootPartUuid);
      return sendBufferOrChunk(req, res, built.gzippedBuffer, built.filename, 'application/gzip');
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to serve direct-flash Raspberry Pi 5 OS image.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Zero-Pi-OS Bare-Metal Debian 12 Bookworm ARM64 + Pi 5 Kernel + Kali Arsenal Baker Script
  app.post('/api/pi5-os/standalone-baker', (req, res) => {
    try {
      const { config, error } = parsePi5ConfigFromBody(req.body?.config);
      if (error) {
        return res.status(400).json({ ok: false, error });
      }
      const sshConfig = normalizePi5SshRemoteConfig(
        req.body?.sshConfig as Partial<Pi5SshRemoteConfig> | undefined
      );
      const manifest = ensureFreshReleaseFiles(__dirname);
      const script = generateZeroPiOsStandaloneBakerSh(config, manifest.versionName, sshConfig);
      return sendPostDownloadOrStaged(
        req,
        res,
        script,
        'build-platypi-standalone-os.sh',
        'text/x-shellscript; charset=utf-8'
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to generate standalone OS baker script.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // --------------------------------------------------------------------------
  // Kali Linux & Parrot OS Bootable USB Drive Image Builder (/api/linux-usb/*)
  // --------------------------------------------------------------------------
  const parseLinuxUsbRequestPayload = (body: Record<string, unknown> | undefined) => {
    const config = normalizeLinuxUsbConfig(
      (body?.config ?? DEFAULT_LINUX_USB_CONFIG) as Partial<LinuxUsbBuildConfig>
    );
    const validation = validateLinuxUsbConfig(config);
    const rawWorkspaceSnapshotJson =
      config.includeWorkspaceSnapshot &&
      typeof body?.workspaceSnapshotJson === 'string' &&
      body.workspaceSnapshotJson.trim().length > 2 &&
      body.workspaceSnapshotJson.length <= 2 * 1024 * 1024
        ? body.workspaceSnapshotJson
        : null;
    const workspaceSnapshotJson = rawWorkspaceSnapshotJson
      ? patchOsSnapshotJsonWithEvolutions(rawWorkspaceSnapshotJson, 'os-image', 'Kali/Parrot USB Image')
      : null;
    const rawCaptures =
      config.includeCapturesFolder && Array.isArray(body?.captureExports)
        ? (body.captureExports as Array<{ filename?: unknown; content?: unknown }>)
        : [];
    const captureExports = rawCaptures
      .slice(0, 50)
      .filter((c) => typeof c?.filename === 'string' && typeof c?.content === 'string')
      .map((c) => ({
        filename: String(c.filename).slice(0, 120),
        content: String(c.content).slice(0, 256 * 1024),
      }));
    return { config, validation, workspaceSnapshotJson, captureExports };
  };

  app.get('/api/linux-usb/status', (_req, res) => {
    const manifest = ensureFreshReleaseFiles(__dirname);
    return res.json({
      ok: true,
      product: 'PlatyPi OS',
      imageType: 'writable-overlay-usb',
      replacesHostOs: false,
      versionName: manifest.versionName,
      supportedHosts: SUPPORTED_HOST_SYSTEMS,
      defaultConfig: DEFAULT_LINUX_USB_CONFIG,
    });
  });

  app.post('/api/linux-usb/build-image', (req, res) => {
    try {
      const { config, validation, workspaceSnapshotJson, captureExports } =
        parseLinuxUsbRequestPayload(req.body as Record<string, unknown> | undefined);
      if (!validation.valid) {
        return res.status(400).json({ ok: false, error: validation.errors.join(' ') });
      }
      const manifest = ensureFreshReleaseFiles(__dirname);
      const bootConfig = normalizeDesktopSecurityConfig(
        req.body?.bootConfig as Partial<DesktopSecurityConfig> | undefined
      );
      const built = buildLinuxBootableUsbImageSync({
        config,
        versionName: manifest.versionName,
        rootDir: __dirname,
        bootConfig,
        workspaceSnapshotJson,
        captureExports,
      });

      return sendPostDownloadOrStaged(
        req,
        res,
        built.gzippedBuffer,
        built.filename,
        'application/gzip',
        {
          'X-PlatyPi-Extract-Size': String(built.extractSize),
          'X-PlatyPi-Extract-Sha256': built.extractSha256,
          'X-PlatyPi-Download-Sha256': built.downloadSha256,
          'X-PlatyPi-Files-Count': String(built.filesWritten),
        }
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to build Kali/Parrot bootable USB image.';
      console.error('Linux USB image build error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/linux-usb/build-kit', (req, res) => {
    try {
      const { config, validation, workspaceSnapshotJson, captureExports } =
        parseLinuxUsbRequestPayload(req.body as Record<string, unknown> | undefined);
      if (!validation.valid) {
        return res.status(400).json({ ok: false, error: validation.errors.join(' ') });
      }
      const manifest = ensureFreshReleaseFiles(__dirname);
      const bootConfig = normalizeDesktopSecurityConfig(
        req.body?.bootConfig as Partial<DesktopSecurityConfig> | undefined
      );
      const kit = buildLinuxUsbKitZipSync({
        config,
        versionName: manifest.versionName,
        rootDir: __dirname,
        bootConfig,
        workspaceSnapshotJson,
        captureExports,
      });

      return sendPostDownloadOrStaged(
        req,
        res,
        kit.zipBuffer,
        kit.filename,
        'application/zip',
        {
          'X-PlatyPi-Download-Sha256': kit.sha256,
          'X-PlatyPi-Files-Count': String(kit.fileCount),
        }
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to build Kali/Parrot USB kit archive.';
      console.error('Linux USB kit build error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/linux-usb/runner-script', (req, res) => {
    try {
      const { config, validation } = parseLinuxUsbRequestPayload(
        req.body as Record<string, unknown> | undefined
      );
      if (!validation.valid) {
        return res.status(400).json({ ok: false, error: validation.errors.join(' ') });
      }
      const manifest = ensureFreshReleaseFiles(__dirname);
      const runner = buildLinuxUnifiedRunnerSh({ config, versionName: manifest.versionName });
      return sendPostDownloadOrStaged(
        req,
        res,
        runner.content,
        runner.filename,
        'text/x-shellscript; charset=utf-8'
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to generate Live/Install runner script.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/linux-usb/writer-script', (req, res) => {
    try {
      const { config, validation } = parseLinuxUsbRequestPayload(
        req.body as Record<string, unknown> | undefined
      );
      if (!validation.valid) {
        return res.status(400).json({ ok: false, error: validation.errors.join(' ') });
      }
      const manifest = ensureFreshReleaseFiles(__dirname);
      const script = generateLinuxWriteUsbSh(config, manifest.versionName);
      return sendPostDownloadOrStaged(
        req,
        res,
        script,
        'write-platypi-usb.sh',
        'text/x-shellscript; charset=utf-8'
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to generate USB writer helper script.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // --------------------------------------------------------------------------
  // Windows 10/11 Writable USB Drive Image Builder (/api/windows-usb/*)
  // --------------------------------------------------------------------------
  const parseWindowsUsbRequestPayload = (body: Record<string, unknown> | undefined) => {
    const config = normalizeWindowsUsbConfig(
      (body?.config ?? DEFAULT_WINDOWS_USB_CONFIG) as Partial<WindowsUsbBuildConfig>
    );
    const validation = validateWindowsUsbConfig(config);
    const rawWorkspaceSnapshotJson =
      config.includeWorkspaceSnapshot &&
      typeof body?.workspaceSnapshotJson === 'string' &&
      body.workspaceSnapshotJson.trim().length > 2 &&
      body.workspaceSnapshotJson.length <= 2 * 1024 * 1024
        ? body.workspaceSnapshotJson
        : null;
    const workspaceSnapshotJson = rawWorkspaceSnapshotJson
      ? patchOsSnapshotJsonWithEvolutions(rawWorkspaceSnapshotJson, 'os-image', 'Windows USB Image')
      : null;
    const rawCaptures =
      config.includeCapturesFolder && Array.isArray(body?.captureExports)
        ? (body.captureExports as Array<{ filename?: unknown; content?: unknown }>)
        : [];
    const captureExports = rawCaptures
      .slice(0, 50)
      .filter((c) => typeof c?.filename === 'string' && typeof c?.content === 'string')
      .map((c) => ({
        filename: String(c.filename).slice(0, 120),
        content: String(c.content).slice(0, 256 * 1024),
      }));
    return { config, validation, workspaceSnapshotJson, captureExports };
  };

  app.post('/api/windows-usb/build-image', (req, res) => {
    try {
      const { config, validation, workspaceSnapshotJson, captureExports } =
        parseWindowsUsbRequestPayload(req.body as Record<string, unknown> | undefined);
      if (!validation.valid) {
        return res.status(400).json({ ok: false, error: validation.errors.join(' ') });
      }
      const manifest = ensureFreshReleaseFiles(__dirname);
      const bootConfig = normalizeDesktopSecurityConfig(
        req.body?.bootConfig as Partial<DesktopSecurityConfig> | undefined
      );
      const built = buildWindowsWritableUsbImageSync({
        config,
        versionName: manifest.versionName,
        rootDir: __dirname,
        bootConfig,
        workspaceSnapshotJson,
        captureExports,
      });

      return sendPostDownloadOrStaged(
        req,
        res,
        built.gzippedBuffer,
        built.filename,
        'application/gzip',
        {
          'X-PlatyPi-Extract-Size': String(built.extractSize),
          'X-PlatyPi-Extract-Sha256': built.extractSha256,
          'X-PlatyPi-Download-Sha256': built.downloadSha256,
          'X-PlatyPi-Files-Count': String(built.filesWritten),
        }
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to build Windows writable USB image.';
      console.error('Windows USB image build error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/windows-usb/build-kit', (req, res) => {
    try {
      const { config, validation, workspaceSnapshotJson, captureExports } =
        parseWindowsUsbRequestPayload(req.body as Record<string, unknown> | undefined);
      if (!validation.valid) {
        return res.status(400).json({ ok: false, error: validation.errors.join(' ') });
      }
      const manifest = ensureFreshReleaseFiles(__dirname);
      const bootConfig = normalizeDesktopSecurityConfig(
        req.body?.bootConfig as Partial<DesktopSecurityConfig> | undefined
      );
      const kit = buildWindowsUsbKitZipSync({
        config,
        versionName: manifest.versionName,
        rootDir: __dirname,
        bootConfig,
        workspaceSnapshotJson,
        captureExports,
      });

      return sendPostDownloadOrStaged(
        req,
        res,
        kit.zipBuffer,
        kit.filename,
        'application/zip',
        {
          'X-PlatyPi-Download-Sha256': kit.sha256,
          'X-PlatyPi-Files-Count': String(kit.fileCount),
        }
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to build Windows USB kit archive.';
      console.error('Windows USB kit build error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/windows-usb/launcher-bat', (req, res) => {
    try {
      const { config, validation } = parseWindowsUsbRequestPayload(
        req.body as Record<string, unknown> | undefined
      );
      if (!validation.valid) {
        return res.status(400).json({ ok: false, error: validation.errors.join(' ') });
      }
      const manifest = ensureFreshReleaseFiles(__dirname);
      const bat = generateWindowsLiveLauncherBat(config, manifest.versionName);
      return sendPostDownloadOrStaged(
        req,
        res,
        bat,
        'RUN-PLATYPI-LIVE.bat',
        'application/x-msdos-program; charset=utf-8'
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to generate Windows USB launcher.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/windows-usb/writer-script', (req, res) => {
    try {
      const { config, validation } = parseWindowsUsbRequestPayload(
        req.body as Record<string, unknown> | undefined
      );
      if (!validation.valid) {
        return res.status(400).json({ ok: false, error: validation.errors.join(' ') });
      }
      const manifest = ensureFreshReleaseFiles(__dirname);
      const ps1 = generateWindowsWriteUsbPs1(config, manifest.versionName);
      return sendPostDownloadOrStaged(
        req,
        res,
        ps1,
        'Write-PlatyPi-USB.ps1',
        'text/plain; charset=utf-8'
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to generate Windows USB writer helper.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });



  // Pipe-safe bootstrapper for: curl -fsSL "<origin>/api/pi5-os/one-shot-install.sh" | bash
  app.get('/api/pi5-os/one-shot-install.sh', (req, res) => {
    try {
      const cfg = parsePi5OneShotConfigFromQuery(req.query as Record<string, unknown>);
      const qs = buildPi5OneShotQueryString(cfg);
      const proto = String(req.get('x-forwarded-proto') || req.protocol || 'http')
        .split(',')[0]
        .trim();
      const hostHeader = req.get('host') || 'localhost:3000';
      const installerUrl = `${proto}://${hostHeader}/api/pi5-os/one-shot-installer.sh${qs ? `?${qs}` : ''}`;
      const script = generatePi5OneShotBootstrapSh(installerUrl);
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.send(script);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to generate one-shot bootstrapper.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Self-contained single-file Raspberry Pi 5 One-Shot Installer (runs alongside Pi OS, works offline)
  app.get('/api/pi5-os/one-shot-installer.sh', (req, res) => {
    try {
      const cfg = parsePi5OneShotConfigFromQuery(req.query as Record<string, unknown>);
      const built = buildPi5OneShotInstallerBufferSync({
        rootDir: __dirname,
        config: cfg,
      });
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${built.filename}"`);
      res.setHeader('Content-Length', String(built.buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-PlatyPi-OneShot-Entries', String(built.entryCount));
      return res.send(built.buffer);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to build Pi 5 one-shot installer.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/pi5-os/one-shot-installer', (req, res) => {
    try {
      const cfg = normalizePi5OneShotConfig(
        (req.body?.config as Partial<Pi5OneShotConfig> | undefined) ?? undefined
      );
      const workspaceSnapshotJson =
        cfg.includeWorkspaceSnapshot &&
        typeof req.body?.workspaceSnapshotJson === 'string' &&
        req.body.workspaceSnapshotJson.trim().length > 2 &&
        req.body.workspaceSnapshotJson.length <= 2 * 1024 * 1024
          ? req.body.workspaceSnapshotJson
          : null;

      const rawCaptures =
        cfg.includeCapturesFolder && Array.isArray(req.body?.captureExports)
          ? (req.body.captureExports as Array<{ filename?: unknown; content?: unknown }>)
          : [];
      const captureExports = rawCaptures
        .slice(0, 100)
        .filter((c) => typeof c?.filename === 'string' && typeof c?.content === 'string')
        .map((c) => ({
          filename: String(c.filename).slice(0, 120),
          content: String(c.content).slice(0, 512 * 1024),
        }));

      const built = buildPi5OneShotInstallerBufferSync({
        rootDir: __dirname,
        config: cfg,
        workspaceSnapshotJson,
        captureExports,
      });

      return sendPostDownloadOrStaged(
        req,
        res,
        built.buffer,
        built.filename,
        'text/x-shellscript; charset=utf-8',
        { 'X-PlatyPi-OneShot-Entries': String(built.entryCount) }
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to build Pi 5 one-shot installer.';
      console.error('Pi 5 one-shot installer error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Self-contained Custom Raspberry Pi 5 OS Imager (Pi OS 64-bit + PlatyPi OS + Kali/Parrot repos)
  const handleServePi5ImagerGet = (req: express.Request, res: express.Response) => {
    try {
      const cfg = parsePi5OneShotConfigFromQuery(req.query as Record<string, unknown>);
      const built = buildPi5BundledFlashInstallerSync({
        rootDir: __dirname,
        config: cfg,
      });
      return sendBufferOrChunk(
        req,
        res,
        built.buffer,
        built.filename,
        'text/x-shellscript; charset=utf-8'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build Custom Pi 5 Imager.';
      return res.status(500).json({ ok: false, error: msg });
    }
  };
  app.get('/api/pi5-os/imager.sh', handleServePi5ImagerGet);
  app.get('/api/pi5-os/bundled-flash.sh', handleServePi5ImagerGet);

  app.post('/api/pi5-os/bundled-flash', (req, res) => {
    try {
      const cfg = normalizePi5OneShotConfig(
        (req.body?.config as Partial<Pi5OneShotConfig> | undefined) ?? undefined
      );
      const workspaceSnapshotJson =
        cfg.includeWorkspaceSnapshot &&
        typeof req.body?.workspaceSnapshotJson === 'string' &&
        req.body.workspaceSnapshotJson.trim().length > 2 &&
        req.body.workspaceSnapshotJson.length <= 2 * 1024 * 1024
          ? req.body.workspaceSnapshotJson
          : null;
      const rawCaptures =
        cfg.includeCapturesFolder && Array.isArray(req.body?.captureExports)
          ? (req.body.captureExports as Array<{ filename?: unknown; content?: unknown }>)
          : [];
      const captureExports = rawCaptures
        .slice(0, 100)
        .filter((c) => typeof c?.filename === 'string' && typeof c?.content === 'string')
        .map((c) => ({
          filename: String(c.filename).slice(0, 120),
          content: String(c.content).slice(0, 512 * 1024),
        }));

      const built = buildPi5BundledFlashInstallerSync({
        rootDir: __dirname,
        config: cfg,
        workspaceSnapshotJson,
        captureExports,
      });
      return sendPostDownloadOrStaged(
        req,
        res,
        built.buffer,
        built.filename,
        'text/x-shellscript; charset=utf-8'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build bundled Pi OS flasher.';
      console.error('Pi 5 bundled flasher error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Bootfs Bundle ZIP (Windows/macOS/Linux helper after flashing standard Raspberry Pi OS in Pi Imager)
  app.get('/api/pi5-os/bootfs-bundle.zip', (req, res) => {
    try {
      const cfg = parsePi5OneShotConfigFromQuery(req.query as Record<string, unknown>);
      const built = buildPi5BootfsBundleZipSync({
        rootDir: __dirname,
        config: cfg,
      });
      return sendBufferOrChunk(req, res, built.buffer, built.filename, 'application/zip');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build bootfs bundle archive.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/pi5-os/bootfs-bundle', (req, res) => {
    try {
      const cfg = normalizePi5OneShotConfig(
        (req.body?.config as Partial<Pi5OneShotConfig> | undefined) ?? undefined
      );
      const workspaceSnapshotJson =
        cfg.includeWorkspaceSnapshot &&
        typeof req.body?.workspaceSnapshotJson === 'string' &&
        req.body.workspaceSnapshotJson.trim().length > 2 &&
        req.body.workspaceSnapshotJson.length <= 2 * 1024 * 1024
          ? req.body.workspaceSnapshotJson
          : null;
      const rawCaptures =
        cfg.includeCapturesFolder && Array.isArray(req.body?.captureExports)
          ? (req.body.captureExports as Array<{ filename?: unknown; content?: unknown }>)
          : [];
      const captureExports = rawCaptures
        .slice(0, 100)
        .filter((c) => typeof c?.filename === 'string' && typeof c?.content === 'string')
        .map((c) => ({
          filename: String(c.filename).slice(0, 120),
          content: String(c.content).slice(0, 512 * 1024),
        }));

      const built = buildPi5BootfsBundleZipSync({
        rootDir: __dirname,
        config: cfg,
        workspaceSnapshotJson,
        captureExports,
      });
      return sendPostDownloadOrStaged(
        req,
        res,
        built.buffer,
        built.filename,
        'application/zip'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build bootfs bundle archive.';
      console.error('Pi 5 bootfs bundle error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Read-only Kali Linux & Parrot OS ARM64 APT repository pinning status on the Pi 5 host
  app.get('/api/pi5-os/repos-status', (_req, res) => {
    const kaliListPath = '/etc/apt/sources.list.d/platypi-kali.list';
    const parrotListPath = '/etc/apt/sources.list.d/platypi-parrot.list';
    const pinningPath = '/etc/apt/preferences.d/99-platypi-sec-repos';
    const envPath = '/etc/platypi/repos.env';

    let envMap: Record<string, string> = {};
    let configuredAt: string | null = null;
    try {
      if (fs.existsSync(envPath)) {
        const stat = fs.statSync(envPath);
        configuredAt = stat.mtime.toISOString();
        const rawEnv = fs.readFileSync(envPath, 'utf8');
        for (const line of rawEnv.split(/\r?\n/)) {
          const eq = line.indexOf('=');
          if (eq > 0) {
            envMap[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
          }
        }
      }
    } catch {
      envMap = {};
    }

    const kaliRepoEnabled = fs.existsSync(kaliListPath);
    const parrotRepoEnabled = fs.existsSync(parrotListPath);
    const pinningActive = fs.existsSync(pinningPath);

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      kaliRepoEnabled,
      parrotRepoEnabled,
      pinningActive,
      pinPriority: pinningActive ? 100 : null,
      desiredKaliRepo: envMap.ENABLE_KALI_REPO ? envMap.ENABLE_KALI_REPO === '1' : true,
      desiredParrotRepo: envMap.ENABLE_PARROT_REPO ? envMap.ENABLE_PARROT_REPO === '1' : true,
      toolProfile: envMap.TOOL_PROFILE || 'essential-rf-net',
      kaliSuite: 'kali-rolling',
      parrotSuite: 'lory',
      configuredAt,
    });
  });

  // Lightweight Pi 5 LAN / Hotspot / USB-C Discovery Health Beacon (used by Android APK & laptops)
  app.get('/api/pi5-os/health', (_req, res) => {
    const manifest = ensureFreshReleaseFiles(__dirname);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      os: 'PlatyPi OS Standalone (Raspberry Pi 5 ARM64)',
      version: manifest.versionName,
      hostname: os.hostname(),
      arch: process.arch,
      platform: process.platform,
      appPort: Number(process.env.PORT || 3000),
      sshUser: sanitizeSshUsername(process.env.PLATYPI_SSH_USER || 'platypi'),
      sshPort: clampPort(process.env.PLATYPI_SSH_PORT, 22),
      capabilities: [
        'standalone-pi5-os',
        'standalone-wayland-kiosk',
        'two-stage-bootsplash',
        'all-kali-parrot-pi-tools',
        'ai-agent-stack',
        'all-hardware-drivers',
        'libpcap-dumpcap-capture',
        'custom-pi5-imager',
        'kali-tool-repo',
        'parrot-tool-repo',
        'openssh',
        'avahi-mdns',
        'wifi-hotspot',
        'usb-c-gadget',
        'port80-redirect',
        'android-apk-auto-link',
      ],
      checkedAt: new Date().toISOString(),
    });
  });

  // Full Standalone Raspberry Pi 5 OS Inventory (tools, capture layer, drivers, AI agents & two-stage boot)
  app.get('/api/pi5-os/standalone-inventory', (_req, res) => {
    const manifest = ensureFreshReleaseFiles(__dirname);
    const tools = collectAllPi5StandaloneToolPackages();
    const drivers = collectAllHardwareDriverAssets();
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      version: manifest.versionName,
      target: 'Raspberry Pi 5 (BCM2712 arm64)',
      bootMediaSupported: ['microsd', 'usb-ssd', 'nvme'],
      bootSequence: [
        { stage: 1, asset: 'platypi-boot-emblem.png', label: 'Startup PlatyPi Hexagonal Emblem' },
        { stage: 2, asset: 'gotchi-bootsplash.jpg', label: 'Animated Cyber Companion Bootsplash' },
        { stage: 3, unit: 'platypi-kiosk.service', label: 'Full-Screen Standalone Wayland PlatyPi OS' },
      ],
      captureLayer: {
        linuxNative: ['libpcap0.8', 'libpcap-dev', 'dumpcap (non-root setcap)', 'wireshark', 'tshark', 'tcpdump', 'nmap'],
        windowsNpcapParityRef: 'platypi_os/install_wireshark_npcap_win.bat',
      },
      tools,
      hardwareDrivers: {
        ...drivers,
        bootAutoloadModules: [...PLATYPI_SAFE_BOOT_AUTOLOAD_MODULES],
      },
      aiAgents: {
        llamaCppArm64: '/opt/platypi/bin/llama-server',
        ollama: true,
        pythonVenv: '/opt/platypi/ai-venv',
        hybridRouterUnit: 'platypi-ai-router.service',
        standbyModelsScript: '/usr/local/bin/platypi-install-models.sh',
      },
    });
  });

  // PlatyPi OS Baked Boot Splash / Desktop Lock / Persistent Memory Config
  app.get('/api/os/boot-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const candidatePaths = [
      path.join(__dirname, 'platypi_os', 'desktop-boot.json'),
      path.resolve(__dirname, '..', 'platypi_os', 'desktop-boot.json'),
      path.resolve(__dirname, '..', 'platypi_win', 'desktop-boot.json'),
      '/boot/firmware/platypi_os/desktop-boot.json',
      '/opt/platypi/platypi_os/desktop-boot.json',
    ];
    for (const candidate of candidatePaths) {
      try {
        if (fs.existsSync(candidate)) {
          const parsed = JSON.parse(
            fs.readFileSync(candidate, 'utf8')
          ) as Partial<DesktopSecurityConfig>;
          return res.json({
            ok: true,
            source: candidate,
            bootConfig: buildOsDesktopBootConfigPayload(parsed),
          });
        }
      } catch {
        // try next candidate
      }
    }
    return res.json({
      ok: true,
      source: 'default',
      bootConfig: buildOsDesktopBootConfigPayload(),
    });
  });

  // Multi-Device Laptop & Android Termux SSH Config + Encrypted Tunnel Pack (.zip)
  app.post('/api/pi5-os/client-ssh-pack', (req, res) => {
    try {
      const { config, error } = parsePi5ConfigFromBody(req.body?.config);
      if (error) {
        return res.status(400).json({ ok: false, error });
      }
      const sshCfg = normalizePi5SshRemoteConfig(
        req.body?.sshConfig as Partial<Pi5SshRemoteConfig> | undefined
      );
      const clientSshConf = generateClientSshConfig(config, sshCfg);
      const portFlag = sshCfg.sshPort === 22 ? '' : `-p ${sshCfg.sshPort} `;
      const host = config.hostname || 'platypi';
      const apIp = config.hotspotIp || '10.42.0.1';
      const usbIp = config.usbGadgetIp || '10.55.0.1';

      const winTunnelPs1 = [
        '# PlatyPi OS — Windows PowerShell Encrypted SSH Tunnel Launcher',
        `Write-Host "Opening encrypted SSH tunnel to PlatyPi OS (${sshCfg.sshUser}@${apIp})..." -ForegroundColor Cyan`,
        'Write-Host "Once connected, open http://localhost:3000 in your browser. Press Ctrl+C to stop." -ForegroundColor Green',
        `ssh -N -L 3000:127.0.0.1:3000 ${portFlag}${sshCfg.sshUser}@${apIp}`,
        '',
      ].join('\r\n');

      const unixTunnelSh = [
        '#!/usr/bin/env bash',
        'set -euo pipefail',
        `TARGET="\${1:-${apIp}}"`,
        `echo "[PlatyPi] Opening encrypted SSH tunnel to ${sshCfg.sshUser}@\${TARGET} (open http://localhost:3000)..."`,
        `exec ssh -N -L 3000:127.0.0.1:3000 ${portFlag}${sshCfg.sshUser}@"\${TARGET}"`,
        '',
      ].join('\n');

      const readme = [
        '===============================================================================',
        '  PlatyPi OS (Raspberry Pi 5) — Laptop & Android Remote SSH Connect Pack',
        '===============================================================================',
        '',
        '1. DIRECT BROWSER ACCESS (after joining Pi 5 Wi-Fi Hotspot or plugging USB-C):',
        `   - mDNS (macOS/Linux/Win) : http://${host}.local  (or http://${host}.local:3000)`,
        `   - Pi 5 Wi-Fi Hotspot     : http://${apIp}  (SSID: ${config.hotspotSsid})`,
        `   - Pi 5 USB-C Cable       : http://${usbIp}`,
        '',
        '2. ONE-WORD SSH ACCESS (macOS / Linux / Windows / Android Termux):',
        '   Append `platypi-ssh-config` to ~/.ssh/config (or %USERPROFILE%\\.ssh\\config), then run:',
        '     ssh platypi          # via mDNS',
        '     ssh platypi-wifi     # via Pi 5 Hotspot',
        '     ssh platypi-usbc     # via USB-C Ethernet Gadget',
        '     ssh -N platypi-tunnel  # Encrypted tunnel -> open http://localhost:3000',
        '',
        '3. ONCE CONNECTED OVER SSH, RUN:',
        '     platypi-ctl status   # View live IPs, CPU temp, and service status',
        '     platypi-ctl doctor   # Run health & port diagnostics',
        '     platypi-ctl logs     # Inspect live PlatyPi OS logs',
        '',
      ].join('\n');

      const zipBuf = buildZipArchive([
        { path: 'platypi-ssh-config', content: clientSshConf },
        { path: 'connect-windows-tunnel.ps1', content: winTunnelPs1 },
        { path: 'connect-mac-linux-tunnel.sh', content: unixTunnelSh },
        { path: 'README-REMOTE-CONNECT.txt', content: readme },
      ]);

      return sendPostDownloadOrStaged(
        req,
        res,
        zipBuf,
        'PlatyPi-Remote-SSH-Pack.zip',
        'application/zip'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build remote SSH connect pack.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // ===========================================================================
  // HELTEC T114 v2 (nRF52840) — PLATYPUS & NAUGHTY PLATYPUS UF2 WEBFLASHER API
  // ===========================================================================
  let activeT114BleAdapterState: T114ExternalBleAdapterState = { ...DEFAULT_T114_ADAPTER_STATE };

  const parseT114BuildOptions = (raw: Record<string, unknown> | undefined): T114Uf2BuildOptions => {
    const src = raw && typeof raw === 'object' ? raw : {};
    const chRaw = String(src.channel ?? 'all');
    const channel = chRaw === '37' ? 37 : chRaw === '38' ? 38 : chRaw === '39' ? 39 : 'all';
    const phyRaw = String(src.phy ?? '1M');
    const phy = phyRaw === '2M' ? '2M' : phyRaw === 'Coded-LR' ? 'Coded-LR' : '1M';
    const rssiFloorDbm = Number(src.rssiFloorDbm ?? src.rssiFloor ?? -92);
    const parseBool = (v: unknown, fallback: boolean) => {
      if (typeof v === 'boolean') return v;
      if (v === 'true' || v === '1') return true;
      if (v === 'false' || v === '0') return false;
      return fallback;
    };
    return {
      channel,
      phy,
      rssiFloorDbm: Number.isFinite(rssiFloorDbm) ? rssiFloorDbm : -92,
      enableL76kGps: parseBool(src.enableL76kGps ?? src.gps, true),
      enableBluezHciBridge: parseBool(src.enableBluezHciBridge ?? src.hci, true),
      enableNusCompanion:
        src.enableNusCompanion !== undefined || src.nus !== undefined
          ? parseBool(src.enableNusCompanion ?? src.nus, false)
          : undefined,
      baudRate: Number(src.baudRate) === 921600 ? 921600 : 115200,
    };
  };

  app.get('/api/t114-flasher/catalog', (_req, res) => {
    return res.json({
      ok: true,
      board: 'Heltec Mesh Node T114 v2 (nRF52840)',
      familyIdHex: '0xADA52840',
      firmwares: Object.values(T114_UF2_FIRMWARE_CATALOG),
      adapterState: activeT114BleAdapterState,
      systemdServiceUnit: generatePi5T114BleServiceUnit(activeT114BleAdapterState),
      pi5CliScript: generatePi5T114FlashCliScript(),
    });
  });

  app.get('/api/t114-flasher/firmware/:flavor', (req, res) => {
    try {
      const flavor = req.params.flavor;
      if (!isValidT114Flavor(flavor)) {
        return res.status(400).json({
          ok: false,
          error: 'Unknown T114 firmware flavor. Use platypus, naughty-platypus, or t114-uf2-bootloader.',
        });
      }
      const opts = parseT114BuildOptions(req.query as Record<string, unknown>);
      const built = buildT114Uf2Image(flavor, opts);
      const sha256 = crypto.createHash('sha256').update(built.bytes).digest('hex');

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${built.filename}"`);
      res.setHeader('Content-Length', String(built.totalBytes));
      res.setHeader('X-PlatyPi-UF2-SHA256', sha256);
      res.setHeader('X-PlatyPi-UF2-Blocks', String(built.blockCount));
      res.setHeader('X-PlatyPi-UF2-Family', built.familyIdHex);
      res.setHeader('X-PlatyPi-UF2-BaseAddr', built.baseAddressHex);
      res.setHeader('Cache-Control', 'no-store');
      return res.send(Buffer.from(built.bytes));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build Heltec T114 UF2 firmware.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.get('/api/t114-flasher/detect-boards', (_req, res) => {
    try {
      const bootloaderDrives: Array<{
        mountPath: string;
        volumeName: string;
        info: ReturnType<typeof parseInfoUf2Txt>;
      }> = [];
      const serialAdapters: Array<{ devicePath: string; label: string }> = [];

      const scanMountDir = (dirPath: string) => {
        try {
          const infoPath = path.join(dirPath, 'INFO_UF2.TXT');
          if (fs.existsSync(infoPath) && fs.statSync(infoPath).isFile()) {
            const rawInfo = fs.readFileSync(infoPath, 'utf8').slice(0, 4096);
            const info = parseInfoUf2Txt(rawInfo);
            bootloaderDrives.push({
              mountPath: dirPath,
              volumeName: path.basename(dirPath),
              info,
            });
          }
        } catch {
          // Ignore unreadable mounts
        }
      };

      const candidateRoots = ['/media', '/run/media', '/mnt', '/Volumes'];
      for (const root of candidateRoots) {
        if (!fs.existsSync(root)) continue;
        try {
          const entries = fs.readdirSync(root, { withFileTypes: true }).slice(0, 32);
          for (const entry of entries) {
            if (!entry.isDirectory()) continue;
            const full = path.join(root, entry.name);
            scanMountDir(full);
            // Also check one level deeper (/media/<user>/T114BOOT)
            try {
              const subEntries = fs.readdirSync(full, { withFileTypes: true }).slice(0, 24);
              for (const sub of subEntries) {
                if (sub.isDirectory()) {
                  scanMountDir(path.join(full, sub.name));
                }
              }
            } catch {
              // Ignore non-readable subdirs
            }
          }
        } catch {
          // Ignore unreadable roots
        }
      }

      if (fs.existsSync('/dev/platypi-t114')) {
        serialAdapters.push({
          devicePath: '/dev/platypi-t114',
          label: 'Heltec T114 v2 (udev symlink)',
        });
      }
      if (fs.existsSync('/dev')) {
        try {
          const devNodes = fs
            .readdirSync('/dev')
            .filter((name) => /^ttyACM[0-9]+$/.test(name))
            .slice(0, 8);
          for (const node of devNodes) {
            serialAdapters.push({
              devicePath: `/dev/${node}`,
              label: `USB-C CDC Serial (/dev/${node})`,
            });
          }
        } catch {
          // Ignore /dev scan restrictions
        }
      }

      return res.json({
        ok: true,
        bootloaderDrives,
        serialAdapters,
        adapterState: activeT114BleAdapterState,
        note:
          bootloaderDrives.length === 0
            ? 'No mounted T114BOOT / NRF52BOOT drive detected on host. Double-tap RST on your Heltec T114 v2 or use Browser WebFlasher.'
            : `Detected ${bootloaderDrives.length} UF2 bootloader mount(s) ready for direct flashing.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to scan for Heltec T114 boards.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/t114-flasher/flash-mount', (req, res) => {
    try {
      const rawMount = typeof req.body?.mountPath === 'string' ? req.body.mountPath.trim() : '';
      if (!rawMount || rawMount.includes('\0') || rawMount.includes('..')) {
        return res.status(400).json({ ok: false, error: 'Invalid UF2 bootloader mount path.' });
      }
      const resolvedMount = path.resolve(rawMount);
      const blockedPrefixes = [
        '/',
        '/etc',
        '/usr',
        '/bin',
        '/sbin',
        '/boot',
        '/var',
        '/proc',
        '/sys',
        '/dev',
        '/root',
        '/app',
      ];
      if (
        blockedPrefixes.includes(resolvedMount) ||
        resolvedMount.startsWith('/etc/') ||
        resolvedMount.startsWith('/usr/') ||
        resolvedMount.startsWith('/bin/') ||
        resolvedMount.startsWith('/sbin/') ||
        resolvedMount.startsWith('/boot/') ||
        resolvedMount.startsWith('/app/')
      ) {
        return res.status(403).json({
          ok: false,
          error: 'Refused to write to protected system directory. Select a mounted T114BOOT USB drive.',
        });
      }

      // Hard Bootloader Guard: target directory MUST physically contain INFO_UF2.TXT for nRF52840
      const infoPath = path.join(resolvedMount, 'INFO_UF2.TXT');
      if (!fs.existsSync(infoPath) || !fs.statSync(infoPath).isFile()) {
        return res.status(400).json({
          ok: false,
          error:
            'Target folder does not contain INFO_UF2.TXT. Double-tap RST on your Heltec T114 v2 so T114BOOT mounts first.',
        });
      }
      const infoParsed = parseInfoUf2Txt(fs.readFileSync(infoPath, 'utf8').slice(0, 4096));
      if (!infoParsed.valid || !infoParsed.isCompatibleNrf52840) {
        return res.status(400).json({
          ok: false,
          error: `Mounted INFO_UF2.TXT (${infoParsed.model}) is not a compatible nRF52840 / Heltec T114 UF2 bootloader.`,
        });
      }

      let uf2Bytes: Uint8Array;
      let filename = 'firmware.uf2';
      let flashedFlavor: 'platypus' | 'naughty-platypus' | 't114-uf2-bootloader' = 'platypus';

      const customB64 = typeof req.body?.customUf2Base64 === 'string' ? req.body.customUf2Base64 : '';
      if (customB64) {
        if (customB64.length > Math.ceil((MAX_T114_UF2_BYTES * 4) / 3) + 16) {
          return res.status(400).json({ ok: false, error: 'Custom UF2 exceeds 2 MB nRF52840 limit.' });
        }
        const decoded = Buffer.from(customB64, 'base64');
        const inspection = inspectUf2Buffer(new Uint8Array(decoded));
        if (!inspection.valid || !inspection.isNrf52840Compatible) {
          return res.status(400).json({
            ok: false,
            error: `Custom UF2 rejected: ${inspection.errors.join(' ')}`,
          });
        }
        uf2Bytes = new Uint8Array(decoded);
        filename = 'custom-t114-firmware.uf2';
        if (
          inspection.detectedFlavor === 'naughty-platypus' ||
          inspection.detectedFlavor === 'platypus' ||
          inspection.detectedFlavor === 't114-uf2-bootloader'
        ) {
          flashedFlavor = inspection.detectedFlavor;
        }
      } else {
        const flavor = req.body?.flavor;
        if (!isValidT114Flavor(flavor)) {
          return res.status(400).json({
            ok: false,
            error: 'Select platypus, naughty-platypus, or t114-uf2-bootloader firmware.',
          });
        }
        flashedFlavor = flavor;
        const built = buildT114Uf2Image(flavor, parseT114BuildOptions(req.body?.options));
        uf2Bytes = built.bytes;
        filename = built.filename;
      }

      const destPath = path.join(resolvedMount, filename);
      if (!destPath.startsWith(resolvedMount + path.sep)) {
        return res.status(400).json({ ok: false, error: 'Invalid UF2 output filename.' });
      }
      fs.writeFileSync(destPath, Buffer.from(uf2Bytes));
      const sha256 = crypto.createHash('sha256').update(uf2Bytes).digest('hex');

      if (flashedFlavor === 'platypus' || flashedFlavor === 'naughty-platypus') {
        activeT114BleAdapterState = normalizeT114AdapterState({
          ...activeT114BleAdapterState,
          bound: true,
          activeFlavor: flashedFlavor,
          transport:
            flashedFlavor === 'naughty-platypus' ? 'ble-companion-nus' : 'usb-cdc-fusion',
          lastFlashedAtIso: new Date().toISOString(),
          lastFlashedFilename: filename,
        });
      }

      return res.json({
        ok: true,
        mountPath: resolvedMount,
        writtenFile: destPath,
        filename,
        flavor: flashedFlavor,
        bytesWritten: uf2Bytes.length,
        blockCount: Math.floor(uf2Bytes.length / 512),
        sha256,
        boardInfo: infoParsed,
        adapterState: activeT114BleAdapterState,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to write UF2 image to bootloader drive.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.get('/api/t114-flasher/adapter-state', (_req, res) => {
    return res.json({
      ok: true,
      adapterState: activeT114BleAdapterState,
      systemdServiceUnit: generatePi5T114BleServiceUnit(activeT114BleAdapterState),
    });
  });

  app.post('/api/t114-flasher/bind-adapter', (req, res) => {
    const next = normalizeT114AdapterState({
      ...activeT114BleAdapterState,
      ...(req.body && typeof req.body === 'object' ? req.body : {}),
    });
    activeT114BleAdapterState = next;
    return res.json({
      ok: true,
      adapterState: activeT114BleAdapterState,
      systemdServiceUnit: generatePi5T114BleServiceUnit(activeT114BleAdapterState),
    });
  });

  app.get('/api/pi5-os/standalone-baker.sh', (_req, res) => {
    try {
      const manifest = ensureFreshReleaseFiles(__dirname);
      const script = generateZeroPiOsStandaloneBakerSh(
        { ...PI5_PRESETS['pi5-field'].defaultConfig },
        manifest.versionName
      );
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="build-platypi-standalone-os.sh"'
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.send(script);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to generate standalone OS baker script.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Live Raspberry Pi Imager v3 custom OS repository manifest with exact SHA-256 checksums
  app.get('/api/pi5-os/imager-manifest', (req, res) => {
    try {
      const { versionName, built } = getOrBuildDefaultPi5DirectImage();
      const proto = String(req.get('x-forwarded-proto') || req.protocol || 'http')
        .split(',')[0]
        .trim();
      const hostHeader = req.get('host') || 'localhost:3000';
      const origin = `${proto}://${hostHeader}`;
      const manifestJson = buildPi5DirectImagerRepoJson({
        versionName,
        imageDownloadUrl: `${origin}/api/pi5-os/direct-image.img.gz`,
        iconUrl: `${origin}/pwa-512x512.png`,
        extractSize: built.extractSize,
        extractSha256: built.extractSha256,
        downloadSize: built.downloadSize,
        downloadSha256: built.downloadSha256,
      });
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      if (req.query.download === '1') {
        res.setHeader('Content-Disposition', 'attachment; filename="platypi-pi5-imager.json"');
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.send(manifestJson);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to generate Pi 5 Imager manifest.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Live Raspberry Pi 5 / Host hardware telemetry for the Standalone Dashboard UI
  app.get('/api/pi5-runtime/telemetry', (_req, res) => {
    try {
      let boardModel = `${os.platform()} ${os.arch()}`;
      try {
        const dtModel = fs
          .readFileSync('/proc/device-tree/model', 'utf8')
          .replace(/\0/g, '')
          .trim();
        if (dtModel) boardModel = dtModel;
      } catch {
        // Non-Pi Linux/container host
      }

      let cpuTempC: number | null = null;
      try {
        const rawTemp = fs
          .readFileSync('/sys/class/thermal/thermal_zone0/temp', 'utf8')
          .trim();
        const milli = Number(rawTemp);
        if (Number.isFinite(milli) && milli > 0) {
          cpuTempC = Number((milli / 1000).toFixed(1));
        }
      } catch {
        cpuTempC = null;
      }

      const cpuCores = Math.max(1, os.cpus().length);
      const load1m = os.loadavg()[0] || 0;
      const cpuLoadPercent = Math.min(100, Math.max(1, Math.round((load1m / cpuCores) * 100)));
      const memoryTotalMb = Math.round(os.totalmem() / (1024 * 1024));
      const freeMb = Math.round(os.freemem() / (1024 * 1024));
      const memoryUsedMb = Math.max(0, memoryTotalMb - freeMb);
      const memoryUsagePercent =
        memoryTotalMb > 0 ? Math.round((memoryUsedMb / memoryTotalMb) * 100) : 0;

      const bindUrls = ['http://127.0.0.1:3000'];
      const ifaces = os.networkInterfaces();
      for (const entries of Object.values(ifaces)) {
        if (!entries) continue;
        for (const addr of entries) {
          if (addr.family === 'IPv4' && !addr.internal) {
            bindUrls.push(`http://${addr.address}:3000`);
          }
        }
      }

      let discoveriesCount = 0;
      const discoveriesDir = path.resolve(__dirname, 'Discoveries');
      try {
        if (fs.existsSync(discoveriesDir)) {
          discoveriesCount = fs.readdirSync(discoveriesDir).length;
        }
      } catch {
        discoveriesCount = 0;
      }

      const manifest = ensureFreshReleaseFiles(__dirname);
      const snapshot: Pi5RuntimeTelemetrySnapshot = {
        platform: os.platform(),
        arch: os.arch(),
        isPi5Hardware: /raspberry pi 5/i.test(boardModel),
        boardModel,
        cpuCores,
        cpuLoadPercent,
        memoryUsedMb,
        memoryTotalMb,
        memoryUsagePercent,
        cpuTempC,
        uptimeSec: Math.round(os.uptime()),
        bindUrls: Array.from(new Set(bindUrls)).slice(0, 6),
        discoveriesCount,
        executableVersion: manifest.versionName,
        recommendedProfile: recommendPi5ProfileFromHardware(memoryTotalMb, cpuTempC),
        sampledAtIso: new Date().toISOString(),
      };
      return res.json(snapshot);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to sample Pi 5 runtime telemetry.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Live PlatyPiOS All-Tools catalog with safe allowlisted OS binary probing (no shell execution of user input)
  app.get('/api/tools/catalog', (_req, res) => {
    try {
      const pathDirs = (process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin')
        .split(path.delimiter)
        .filter(Boolean);
      const isWin = os.platform() === 'win32';
      const winExts = isWin ? ['.exe', '.cmd', '.bat', ''] : [''];

      const probeBinaryOnPath = (binaryName: string): ProbedBinaryResult => {
        if (!/^[a-zA-Z0-9._-]+$/.test(binaryName)) {
          return { binary: binaryName, installed: false, resolvedPath: null, versionHint: null };
        }
        for (const dir of pathDirs) {
          for (const ext of winExts) {
            const candidate = path.join(dir, `${binaryName}${ext}`);
            try {
              const st = fs.statSync(candidate);
              if (!st.isFile()) continue;
              if (!isWin) {
                fs.accessSync(candidate, fs.constants.X_OK);
              }
              return {
                binary: binaryName,
                installed: true,
                resolvedPath: candidate,
                versionHint: null,
              };
            } catch {
              // continue scanning PATH
            }
          }
        }
        return { binary: binaryName, installed: false, resolvedPath: null, versionHint: null };
      };

      const uniqueBinaries = collectUniqueProbeBinaries(PLATYPI_TOOL_CATALOG);
      const binaries: Record<string, ProbedBinaryResult> = {};
      let binariesDetected = 0;
      for (const bin of uniqueBinaries) {
        const result = probeBinaryOnPath(bin);
        binaries[bin] = result;
        if (result.installed) binariesDetected += 1;
      }

      const toolStatus: Record<string, PlatyPiToolHostProbeStatus> = {};
      let hostReadyCount = 0;
      let webReadyCount = 0;
      let installOnPi5Count = 0;

      for (const tool of PLATYPI_TOOL_CATALOG) {
        if (tool.probeBinaries.length === 0) {
          toolStatus[tool.id] = {
            toolId: tool.id,
            hostStatus: 'web-ready',
            installedBinaries: [],
            missingBinaries: [],
          };
          webReadyCount += 1;
          continue;
        }
        const installedBinaries = tool.probeBinaries.filter((b) => binaries[b]?.installed);
        const missingBinaries = tool.probeBinaries.filter((b) => !binaries[b]?.installed);
        const hostStatus: PlatyPiToolHostProbeStatus['hostStatus'] =
          installedBinaries.length > 0 ? 'host-ready' : 'install-on-pi5';
        toolStatus[tool.id] = {
          toolId: tool.id,
          hostStatus,
          installedBinaries,
          missingBinaries,
        };
        if (hostStatus === 'host-ready') {
          hostReadyCount += 1;
        } else {
          installOnPi5Count += 1;
        }
      }

      const payload: PlatyPiToolsCatalogResponse = {
        checkedAt: new Date().toISOString(),
        platform: os.platform(),
        arch: os.arch(),
        summary: {
          totalTools: PLATYPI_TOOL_CATALOG.length,
          hostReadyCount,
          webReadyCount,
          installOnPi5Count,
          binariesChecked: uniqueBinaries.length,
          binariesDetected,
        },
        binaries,
        toolStatus,
      };
      return res.json(payload);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to probe PlatyPiOS tool catalog.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Search GitHub.com security & RF repositories for Gotchi Agent Discovery & Mastery
  app.get('/api/github/search-tools', async (req, res) => {
    try {
      const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
      const rawCategory =
        typeof req.query.category === 'string' ? req.query.category.trim() : 'all';
      const validCategories = new Set([
        'all',
        'wifi',
        'ble',
        'sdr',
        'recon',
        'web-appsec',
        'forensics',
        'defense',
        'automation',
      ]);
      const category = (validCategories.has(rawCategory) ? rawCategory : 'all') as
        | 'all'
        | GithubToolCategory;

      const curatedMatches = searchCuratedGithubRepos(rawQuery, category);
      let liveRepos: GithubSecurityToolRepo[] = [];
      let liveStatus: 'live' | 'curated-fallback' = 'curated-fallback';
      let liveNote = '';

      if (rawQuery.length >= 2) {
        try {
          const topicBoost = buildGithubToolSearchQuery(rawQuery, category);
          const ghUrl = `https://api.github.com/search/repositories?q=${encodeURIComponent(
            topicBoost
          )}&sort=stars&order=desc&per_page=10`;
          const ghResp = await fetch(ghUrl, {
            headers: {
              Accept: 'application/vnd.github+json',
              'User-Agent': 'PlatyPi-GotchiDesk/1.1',
            },
            signal: AbortSignal.timeout(4500),
          });
          if (ghResp.ok) {
            const ghData = (await ghResp.json()) as {
              items?: Array<{
                id: number;
                full_name: string;
                name: string;
                owner?: { login?: string };
                description?: string | null;
                stargazers_count?: number;
                language?: string | null;
                license?: { spdx_id?: string | null } | null;
                topics?: string[];
                html_url?: string;
              }>;
            };
            const items = Array.isArray(ghData.items) ? ghData.items : [];
            liveRepos = items
              .filter(
                (item) =>
                  item &&
                  item.full_name &&
                  item.html_url &&
                  isRelevantSecurityToolRepo({
                    name: item.name,
                    fullName: item.full_name,
                    description: item.description,
                    topics: item.topics,
                    language: item.language,
                  })
              )
              .map((item) => {
                const inferredCat = inferCategoryFromGithubRepo({
                  name: item.name,
                  description: item.description,
                  topics: item.topics,
                });
                const safeFullName = String(item.full_name);
                return {
                  id: `gh-live-${item.id}`,
                  fullName: safeFullName,
                  name: String(item.name),
                  owner: String(item.owner?.login || safeFullName.split('/')[0] || 'github'),
                  category: inferredCat,
                  description:
                    String(item.description || 'Community open-source security repository on GitHub.').slice(
                      0,
                      260
                    ),
                  stars: Number(item.stargazers_count || 0),
                  language: String(item.language || 'Multi'),
                  license: String(item.license?.spdx_id || 'Open Source'),
                  topics: Array.isArray(item.topics) ? item.topics.slice(0, 6) : [],
                  url: `https://github.com/${safeFullName}`,
                  installCommand: `git clone https://github.com/${safeFullName}.git`,
                  runTemplate: `cd ${String(item.name)} && ls -la`,
                  requiredHardwareCategories:
                    inferredCat === 'wifi'
                      ? ['wifi']
                      : inferredCat === 'ble'
                      ? ['ble']
                      : inferredCat === 'sdr'
                      ? ['sdr']
                      : [],
                  bestGotchis:
                    inferredCat === 'ble'
                      ? ['koalagotchi']
                      : inferredCat === 'wifi' || inferredCat === 'sdr'
                      ? ['platygotchi']
                      : inferredCat === 'recon'
                      ? ['dingogotchi']
                      : inferredCat === 'forensics'
                      ? ['wombatgotchi']
                      : inferredCat === 'defense'
                      ? ['gatorgotchi']
                      : ['echidnagotchi', 'tassiegotchi'],
                  whyBetterForJob: `Live GitHub match (${Number(
                    item.stargazers_count || 0
                  ).toLocaleString()} stars) discovered for "${rawQuery}". Review README before integrating.`,
                  readmeHighlights: [
                    `Repository: ${safeFullName}`,
                    `Primary Language: ${item.language || 'Multi'} · License: ${
                      item.license?.spdx_id || 'Open Source'
                    }`,
                  ],
                  source: 'github-live' as const,
                };
              });
            liveStatus = 'live';
          } else {
            liveNote = `GitHub API returned HTTP ${ghResp.status}; serving curated verified repos.`;
          }
        } catch {
          liveNote = 'Offline or GitHub API timeout; serving curated verified repositories.';
        }
      }

      const merged = mergeLiveAndCuratedGithubRepos(liveRepos, curatedMatches, rawQuery);
      return res.json({
        ok: true,
        query: rawQuery,
        category,
        mode: liveStatus,
        note: liveNote,
        results: merged.slice(0, 24),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'GitHub search failed.';
      return res.status(500).json({ ok: false, error: msg, results: CURATED_GITHUB_TOOL_REPOS });
    }
  });

  // Inspect a specific GitHub repository metadata + README excerpt
  app.get('/api/github/repo-details', async (req, res) => {
    const owner = typeof req.query.owner === 'string' ? req.query.owner.trim() : '';
    const repo = typeof req.query.repo === 'string' ? req.query.repo.trim() : '';
    if (!/^[a-zA-Z0-9._-]+$/.test(owner) || !/^[a-zA-Z0-9._-]+$/.test(repo)) {
      return res.status(400).json({ ok: false, error: 'Invalid GitHub owner or repository name.' });
    }

    const fullName = `${owner}/${repo}`;
    const curated = CURATED_GITHUB_TOOL_REPOS.find(
      (r) => r.fullName.toLowerCase() === fullName.toLowerCase()
    );

    try {
      const [metaResp, readmeResp] = await Promise.all([
        fetch(`https://api.github.com/repos/${owner}/${repo}`, {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'PlatyPi-GotchiDesk/1.1',
          },
          signal: AbortSignal.timeout(4000),
        }),
        fetch(`https://api.github.com/repos/${owner}/${repo}/readme`, {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'PlatyPi-GotchiDesk/1.1',
          },
          signal: AbortSignal.timeout(4000),
        }),
      ]);

      let stars = curated?.stars ?? 0;
      let description = curated?.description ?? '';
      let defaultBranch = 'main';
      let readmeExcerpt = curated ? curated.readmeHighlights.join('\n• ') : '';

      if (metaResp.ok) {
        const meta = (await metaResp.json()) as {
          stargazers_count?: number;
          description?: string | null;
          default_branch?: string;
        };
        if (typeof meta.stargazers_count === 'number') stars = meta.stargazers_count;
        if (meta.description) description = meta.description;
        if (meta.default_branch) defaultBranch = meta.default_branch;
      }

      if (readmeResp.ok) {
        const rm = (await readmeResp.json()) as { content?: string; encoding?: string };
        if (rm.content && rm.encoding === 'base64') {
          const decoded = Buffer.from(rm.content, 'base64')
            .toString('utf8')
            .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+\n/g, '\n')
            .trim();
          if (decoded) {
            readmeExcerpt = decoded.slice(0, 900);
          }
        }
      }

      return res.json({
        ok: true,
        fullName,
        stars,
        description,
        defaultBranch,
        readmeExcerpt,
        source: metaResp.ok ? 'github-live' : 'curated-fallback',
      });
    } catch {
      return res.json({
        ok: true,
        fullName,
        stars: curated?.stars ?? 0,
        description: curated?.description ?? 'Verified GitHub repository entry.',
        defaultBranch: 'main',
        readmeExcerpt: curated
          ? `• ${curated.readmeHighlights.join('\n• ')}`
          : 'Offline mode: inspect full README when connected to GitHub.',
        source: 'curated-fallback',
      });
    }
  });

  // Mtime-keyed caches with 5-minute idle eviction so multi-chunk transfers do not rebuild 16-33MB payloads per chunk
  let cachedPi5Executable: {
    mtimeMs: number;
    built: ReturnType<typeof buildPi5StandaloneExecutableSync>;
  } | null = null;
  let cachedPi5SeaKit: {
    mtimeMs: number;
    built: ReturnType<typeof buildPi5StandaloneFrameworkKitZipSync>;
  } | null = null;
  let pi5StandaloneCacheEvictTimer: ReturnType<typeof setTimeout> | null = null;
  const schedulePi5StandaloneCacheEvict = () => {
    if (pi5StandaloneCacheEvictTimer) clearTimeout(pi5StandaloneCacheEvictTimer);
    pi5StandaloneCacheEvictTimer = setTimeout(() => {
      cachedPi5Executable = null;
      cachedPi5SeaKit = null;
      pi5StandaloneCacheEvictTimer = null;
    }, 5 * 60_000);
    if (typeof pi5StandaloneCacheEvictTimer.unref === 'function') {
      pi5StandaloneCacheEvictTimer.unref();
    }
  };
  const getDistBuildMtimeMs = () => {
    const distHtml = path.resolve(__dirname, 'dist', 'index.html');
    return fs.existsSync(distHtml) ? fs.statSync(distHtml).mtimeMs : 0;
  };

  // Single-file standalone Raspberry Pi 5 executable (`platypi-pi5`)
  app.get('/api/pi5-standalone/executable', (req, res) => {
    try {
      const mtimeMs = getDistBuildMtimeMs();
      if (!cachedPi5Executable || cachedPi5Executable.mtimeMs !== mtimeMs) {
        cachedPi5Executable = {
          mtimeMs,
          built: buildPi5StandaloneExecutableSync(__dirname),
        };
      }
      schedulePi5StandaloneCacheEvict();
      const { built } = cachedPi5Executable;
      res.setHeader('X-PlatyPi-Payload-SHA256', built.payloadSha256);
      res.setHeader('X-PlatyPi-Version', built.versionName);
      return sendBufferOrChunk(req, res, built.buffer, built.filename, 'application/octet-stream');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to package Pi 5 standalone executable.';
      console.error('Pi 5 standalone executable error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Full Raspberry Pi 5 Standalone Framework ZIP (executable + Node 22 SEA native ELF compiler + systemd unit)
  app.get('/api/pi5-standalone/sea-kit', (req, res) => {
    try {
      const mtimeMs = getDistBuildMtimeMs();
      if (!cachedPi5SeaKit || cachedPi5SeaKit.mtimeMs !== mtimeMs) {
        cachedPi5SeaKit = {
          mtimeMs,
          built: buildPi5StandaloneFrameworkKitZipSync(__dirname),
        };
      }
      schedulePi5StandaloneCacheEvict();
      const { built } = cachedPi5SeaKit;
      res.setHeader('X-PlatyPi-Version', built.versionName);
      res.setHeader('X-PlatyPi-Entries', String(built.entryCount));
      return sendBufferOrChunk(req, res, built.buffer, built.filename, 'application/zip');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build Pi 5 standalone framework kit.';
      console.error('Pi 5 standalone framework kit error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Download personalized Workspace Overlay (snapshot + captures + Build-PlatyPi-FlashDrive scripts)
  app.post('/api/flash-drive/bundle-overlay', (req, res) => {
    try {
      const options: FlashDriveProvisionOptions = {
        targetLabel: String(req.body?.options?.targetLabel || 'PLATYPI'),
        capacityTier: req.body?.options?.capacityTier || '64gb',
        aiPackId: req.body?.options?.aiPackId || 'hybrid-27b',
        includePiSdKit: req.body?.options?.includePiSdKit !== false,
        includeAndroidKit: req.body?.options?.includeAndroidKit !== false,
        includeOfflineApk: req.body?.options?.includeOfflineApk !== false,
        includeWiresharkDrivers: req.body?.options?.includeWiresharkDrivers !== false,
        includeWorkspaceSnapshot: req.body?.options?.includeWorkspaceSnapshot !== false,
        includeCapturesFolder: req.body?.options?.includeCapturesFolder !== false,
      };

      const reqHost = req.get('host');
      const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
      const serverOrigin = reqHost ? `${proto.split(',')[0].trim()}://${reqHost}` : 'http://localhost:3000';

      const ps1Content = buildWindowsFlashDrivePs1(options, serverOrigin);
      const shContent = buildUnixFlashDriveSh(options, serverOrigin);

      const readmeContent = `PLATYPI FLASH DRIVE WORKSPACE OVERLAY
======================================================================
This overlay contains your personalized workspace snapshot, captures,
and automated provisioning scripts for building a ready-to-go PlatyPi
drive.

OPTIONS CONFIGURED:
- Target Label: ${options.targetLabel}
- Capacity Tier: ${options.capacityTier}
- AI Weights Tier: ${options.aiPackId}

HOW TO USE:
1. Windows 11 / 10:
   Right-click "Build-PlatyPi-FlashDrive.ps1" -> Run with PowerShell
   (or in PowerShell: powershell -ExecutionPolicy Bypass -File .\\Build-PlatyPi-FlashDrive.ps1)

2. macOS / Raspberry Pi / Kali / Parrot:
   Open terminal and run:
     bash build-platypi-flashdrive.sh /Volumes/PLATYPI
   (replace /Volumes/PLATYPI with your drive mount path)

3. Manual Copy:
   If you already extracted PlatyPi-USB.zip to your drive:
   - Copy platypi_usb_snapshot.json directly to the root of your drive
   - Copy the captures/ folder to the root of your drive
======================================================================
`;

      const entries: ZipInputEntry[] = [
        {
          path: 'README-OVERLAY-INSTALL.txt',
          content: toWindowsCrlf(readmeContent),
        },
        {
          path: 'Build-PlatyPi-FlashDrive.ps1',
          content: toWindowsCrlf(ps1Content),
        },
        {
          path: 'build-platypi-flashdrive.sh',
          content: shContent.replace(/\r\n/g, '\n'),
        },
      ];

      if (
        options.includeWorkspaceSnapshot &&
        typeof req.body?.workspaceSnapshotJson === 'string' &&
        req.body.workspaceSnapshotJson.trim().length > 2
      ) {
        entries.push({
          path: 'platypi_usb_snapshot.json',
          content: req.body.workspaceSnapshotJson,
        });
      }

      if (options.includeCapturesFolder && Array.isArray(req.body?.captureExports)) {
        for (const item of req.body.captureExports) {
          const safeName = path.basename(String(item.filename || '')).replace(/[^a-zA-Z0-9._-]/g, '_');
          if (safeName && typeof item.content === 'string') {
            entries.push({
              path: `captures/${safeName}`,
              content: item.content,
            });
          }
        }
      }

      const overlayZip = buildZipArchive(entries);
      return sendBufferOrChunk(req, res, overlayZip, 'PlatyPi-Workspace-Overlay.zip', 'application/zip');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build workspace overlay.';
      console.error('Workspace overlay error:', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  const apkVariantCache = new Map<string, { mtimeMs: number; apkBuf: Buffer; zipBuf?: Buffer }>();

  const getCachedVariantApk = (cacheKey: string, targetUrl: string): { apkBuf: Buffer; zipBuf?: Buffer } => {
    const distHtmlPath = path.resolve(__dirname, 'dist', 'index.html');
    const currentMtime = fs.existsSync(distHtmlPath) ? fs.statSync(distHtmlPath).mtimeMs : 0;
    const hit = apkVariantCache.get(cacheKey);
    if (hit && hit.mtimeMs === currentMtime) {
      return hit;
    }
    const built = buildReleaseApkArtifact(__dirname, { targetUrl }).buffer;
    if (apkVariantCache.size >= 4) {
      const oldestKey = apkVariantCache.keys().next().value;
      if (oldestKey) apkVariantCache.delete(oldestKey);
    }
    const entry = { mtimeMs: currentMtime, apkBuf: built };
    apkVariantCache.set(cacheKey, entry);
    return entry;
  };

  const wrapApkBufferAsZip = (apkBuf: Buffer): Buffer =>
    buildZipArchive([
      { path: 'PlatyPi.apk', content: apkBuf, compress: false },
      {
        path: 'INSTALL-ANDROID.txt',
        content: [
          'PlatyPi OS for Android — Verified Signed APK Package',
          '====================================================',
          '',
          '1. Extract PlatyPi.apk from this ZIP archive onto your Android phone or USB drive.',
          '2. Tap PlatyPi.apk in Files / My Files to install.',
          '3. If Android asks to allow unknown apps from your file manager, tap Settings -> Allow -> Back -> Install.',
          '4. Open PlatyPi (100% local offline Android app — works in Airplane Mode).',
          '',
        ].join('\n'),
      },
    ]);

  // Pre-built, signed 100% local offline Android PlatyPi.apk (rebuilt automatically on every fix/addition)
  app.get('/api/android-apk', (req, res) => {
    try {
      const rawMode = typeof req.query.mode === 'string' ? req.query.mode.trim() : 'offline-static';
      const mode: AndroidBackendMode =
        rawMode === 'termux-local' || rawMode === 'hosted' ? rawMode : 'offline-static';
      const wrapAsZip = req.query.wrap === 'zip';
      const reqHost = req.get('host');
      const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
      const fallbackOrigin =
        reqHost && !/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(reqHost)
          ? `${proto.split(',')[0].trim()}://${reqHost}`
          : DEFAULT_ANDROID_SHARED_URL;
      const rawServerUrl =
        typeof req.query.serverUrl === 'string' && req.query.serverUrl.trim()
          ? req.query.serverUrl.trim()
          : fallbackOrigin;
      const normalizedHostedUrl = normalizeAndroidServerUrl(rawServerUrl) || DEFAULT_ANDROID_SHARED_URL;

      if (mode === 'offline-static') {
        let cachedApk = getExistingReleaseFilePath('PlatyPi.apk');
        if (!cachedApk) {
          getFreshReleaseManifest(DEFAULT_ANDROID_OFFLINE_ENTRY_URL);
          cachedApk = getExistingReleaseFilePath('PlatyPi.apk');
        }
        if (wrapAsZip) {
          const distHtmlPath = path.resolve(__dirname, 'dist', 'index.html');
          const currentMtime = fs.existsSync(distHtmlPath) ? fs.statSync(distHtmlPath).mtimeMs : 0;
          const cachedZipEntry = apkVariantCache.get('offline-static|zip');
          if (cachedZipEntry && cachedZipEntry.mtimeMs === currentMtime && cachedZipEntry.zipBuf) {
            return sendBufferOrChunk(req, res, cachedZipEntry.zipBuf, 'PlatyPi-APK.zip', 'application/zip');
          }
          const rawBuf = cachedApk
            ? fs.readFileSync(cachedApk)
            : getCachedVariantApk('offline-static', DEFAULT_ANDROID_OFFLINE_ENTRY_URL).apkBuf;
          const zipBuf = wrapApkBufferAsZip(rawBuf);
          apkVariantCache.set('offline-static|zip', { mtimeMs: currentMtime, apkBuf: rawBuf, zipBuf });
          return sendBufferOrChunk(req, res, zipBuf, 'PlatyPi-APK.zip', 'application/zip');
        }
        if (cachedApk) {
          return sendFileOrChunk(req, res, cachedApk, 'PlatyPi.apk', 'application/vnd.android.package-archive');
        }
        const entry = getCachedVariantApk('offline-static', DEFAULT_ANDROID_OFFLINE_ENTRY_URL);
        return sendBufferOrChunk(req, res, entry.apkBuf, 'PlatyPi.apk', 'application/vnd.android.package-archive');
      }

      const targetUrl = mode === 'termux-local' ? 'http://127.0.0.1:3000' : normalizedHostedUrl;
      const entry = getCachedVariantApk(`${mode}|${targetUrl}`, targetUrl);
      const outApkName = mode === 'hosted' ? 'PlatyPi-Online.apk' : 'PlatyPi.apk';
      const outZipName = mode === 'hosted' ? 'PlatyPi-Online-APK.zip' : 'PlatyPi-APK.zip';
      if (wrapAsZip) {
        if (!entry.zipBuf) {
          entry.zipBuf = wrapApkBufferAsZip(entry.apkBuf);
        }
        return sendBufferOrChunk(req, res, entry.zipBuf, outZipName, 'application/zip');
      }
      return sendBufferOrChunk(req, res, entry.apkBuf, outApkName, 'application/vnd.android.package-archive');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build Android APK.';
      console.error('Android APK error:', msg);
      return res.status(500).json({ error: 'Unable to package signed Android APK.' });
    }
  });

  // Samsung Galaxy Watch Wear OS APK (includes embedded WatchHttpServer on port 3000)
  const watchApkCache = new Map<string, { mtimeMs: number; apkBuf: Buffer; zipBuf?: Buffer }>();
  const watchKitCache = new Map<string, { mtimeMs: number; zipBuf: Buffer }>();
  const EVOLUTION_SYNC_FILE = path.resolve(__dirname, '.platypi-cloud-sync', 'gotchi-evolution-sync.json');
  const loadInitialEvolutionEnvelope = (): GotchiEvolutionSyncEnvelope => {
    try {
      if (fs.existsSync(EVOLUTION_SYNC_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(EVOLUTION_SYNC_FILE, 'utf8'));
        return normalizeGotchiEvolutionEnvelope(parsed);
      }
    } catch {
      // Fallback to fresh envelope
    }
    return createInitialGotchiEvolutionEnvelope({
      source: 'web-host',
      deviceLabel: 'PlatyPi Host Server',
    });
  };
  let gotchiEvolutionEnvelope: GotchiEvolutionSyncEnvelope = loadInitialEvolutionEnvelope();
  let watchHostState: WatchHostState = mergeWatchHostStateWithEvolutionEnvelope(
    createInitialWatchHostState(),
    gotchiEvolutionEnvelope
  ).nextWatchState;

  const persistGotchiEvolutionEnvelope = (env: GotchiEvolutionSyncEnvelope) => {
    try {
      fs.mkdirSync(path.dirname(EVOLUTION_SYNC_FILE), { recursive: true });
      const tmpPath = `${EVOLUTION_SYNC_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(env, null, 2), 'utf8');
      fs.renameSync(tmpPath, EVOLUTION_SYNC_FILE);
    } catch {
      // Ignore read-only filesystem errors gracefully
    }
  };

  let broadcastEvolutionWsFn: ((env: GotchiEvolutionSyncEnvelope) => void) | null = null;

  const commitIncomingEvolutionEnvelope = (incomingRaw: unknown) => {
    const incoming = normalizeGotchiEvolutionEnvelope(incomingRaw);
    const mergedRes = mergeGotchiEvolutionEnvelopes(gotchiEvolutionEnvelope, incoming);
    gotchiEvolutionEnvelope = mergedRes.merged;
    watchHostState = mergeWatchHostStateWithEvolutionEnvelope(
      watchHostState,
      gotchiEvolutionEnvelope
    ).nextWatchState;
    if (mergedRes.changed) {
      persistGotchiEvolutionEnvelope(gotchiEvolutionEnvelope);
      broadcastEvolutionWsFn?.(gotchiEvolutionEnvelope);
    }
    return mergedRes;
  };

  function patchOsSnapshotJsonWithEvolutions(
    rawSnapshotJson: string,
    source: 'os-image',
    deviceLabel: string
  ): string {
    try {
      const parsed = parseWorkspaceBackup(rawSnapshotJson);
      if (!parsed.ok) return rawSnapshotJson;
      const incoming = extractEvolutionEnvelopeFromWorkspaceBackup(parsed.data, source, deviceLabel);
      const { merged } = commitIncomingEvolutionEnvelope(incoming);
      const patched = applyEvolutionEnvelopeToWorkspaceBackup(parsed.data, merged);
      return JSON.stringify(patched, null, 2);
    } catch {
      return rawSnapshotJson;
    }
  }

  const wrapWatchApkAsZip = (apkBuf: Buffer, port: number): Buffer =>
    buildZipArchive([
      { path: DEFAULT_WATCH_APK_FILENAME, content: apkBuf, compress: false },
      {
        path: 'INSTALL-GALAXY-WATCH.txt',
        content: [
          'PlatyPi Galaxy Watch (Wear OS Host :3000) — Verified Signed APK',
          '================================================================',
          '',
          `Architecture : Universal DEX (no native .so libs — runs on ${GALAXY_WATCH_SUPPORTED_ABIS.join(', ')})`,
          `Compatibility: ${GALAXY_WATCH_GENERATION_RANGE}`,
          `Android API  : minSdk ${GALAXY_WATCH_MIN_SDK} (Wear OS 3.0) / targetSdk ${GALAXY_WATCH_TARGET_SDK} (Wear OS 6 / Android 15)`,
          '',
          '1. On your Samsung Galaxy Watch (4, 5, 6, 7, Ultra, or 8+), open Settings -> Developer Options -> enable ADB Debugging & Wireless Debugging.',
          '2. Find your watch Wi-Fi IP address (e.g. 192.168.1.50).',
          '3. From PC/Mac/Linux terminal:',
          '     adb connect <WATCH_IP>:5555',
          `     adb install -r ${DEFAULT_WATCH_APK_FILENAME}`,
          '4. Open PlatyPi Watch on your wrist. It launches the Gotchi face and starts an HTTP host on port ' + port + '.',
          '5. Scan the Watch QR or open http://<WATCH_IP>:' + port + '/ on your mobile phone for full PlatyPi capabilities.',
          '',
        ].join('\n'),
      },
    ]);

  app.get('/api/watch-apk', (req, res) => {
    try {
      const wrapAsZip = req.query.wrap === 'zip';
      const rawPort = Number(req.query.port);
      const port =
        Number.isFinite(rawPort) && rawPort >= 1024 && rawPort <= 65535
          ? Math.round(rawPort)
          : DEFAULT_WATCH_HTTP_PORT;
      const packageId =
        typeof req.query.packageId === 'string' && /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/i.test(req.query.packageId.trim())
          ? req.query.packageId.trim()
          : DEFAULT_WATCH_PACKAGE_ID;
      const targetUrl =
        typeof req.query.targetUrl === 'string' && req.query.targetUrl.trim()
          ? req.query.targetUrl.trim()
          : 'file:///android_asset/www/index.html?watch=1&touch=1';

      const distHtmlPath = path.resolve(__dirname, 'dist', 'index.html');
      const currentMtime = fs.existsSync(distHtmlPath) ? fs.statSync(distHtmlPath).mtimeMs : 0;
      const cacheKey = `${packageId}|${port}|${targetUrl}`;
      let cached = watchApkCache.get(cacheKey);
      if (!cached || cached.mtimeMs !== currentMtime) {
        const apkBuf = buildReleaseWatchApkArtifact(__dirname, {
          packageId,
          watchHostPort: port,
          targetUrl,
        }).buffer;
        if (watchApkCache.size >= 4) {
          const oldest = watchApkCache.keys().next().value;
          if (oldest) watchApkCache.delete(oldest);
        }
        cached = { mtimeMs: currentMtime, apkBuf };
        watchApkCache.set(cacheKey, cached);
      }

      if (wrapAsZip) {
        if (!cached.zipBuf) {
          cached.zipBuf = wrapWatchApkAsZip(cached.apkBuf, port);
        }
        return sendBufferOrChunk(
          req,
          res,
          cached.zipBuf,
          'PlatyPi-GalaxyWatch-APK.zip',
          'application/zip'
        );
      }
      return sendBufferOrChunk(
        req,
        res,
        cached.apkBuf,
        DEFAULT_WATCH_APK_FILENAME,
        'application/vnd.android.package-archive'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to package Galaxy Watch APK.';
      console.error('Galaxy Watch APK error:', msg);
      return res.status(500).json({ error: 'Unable to package signed Galaxy Watch APK.' });
    }
  });

  app.get('/api/watch-apk-kit', (req, res) => {
    try {
      const rawPort = Number(req.query.port);
      const port =
        Number.isFinite(rawPort) && rawPort >= 1024 && rawPort <= 65535
          ? Math.round(rawPort)
          : DEFAULT_WATCH_HTTP_PORT;
      const distHtmlPath = path.resolve(__dirname, 'dist', 'index.html');
      const currentMtime = fs.existsSync(distHtmlPath) ? fs.statSync(distHtmlPath).mtimeMs : 0;
      const cacheKey = `${DEFAULT_WATCH_PACKAGE_ID}|${port}`;
      let cached = watchKitCache.get(cacheKey);
      if (!cached || cached.mtimeMs !== currentMtime) {
        const zipBuf = buildWatchApkKitZip(__dirname, { port });
        if (watchKitCache.size >= 4) {
          const oldest = watchKitCache.keys().next().value;
          if (oldest) watchKitCache.delete(oldest);
        }
        cached = { mtimeMs: currentMtime, zipBuf };
        watchKitCache.set(cacheKey, cached);
      }
      return sendBufferOrChunk(
        req,
        res,
        cached.zipBuf,
        'PlatyPi-GalaxyWatch-Source-Kit.zip',
        'application/zip'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to package Watch source kit.';
      console.error('Watch source kit error:', msg);
      return res.status(500).json({ error: 'Unable to package Galaxy Watch Source Kit.' });
    }
  });

  app.get('/api/gotchi/evolution-sync', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      ok: true,
      source: 'server-host',
      envelope: gotchiEvolutionEnvelope,
    });
  });

  app.post('/api/gotchi/evolution-sync', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const candidate = body.envelope && typeof body.envelope === 'object' ? body.envelope : body;
    const result = commitIncomingEvolutionEnvelope(candidate);
    return res.status(200).json({
      ok: true,
      changed: result.changed,
      promotedCompanions: result.promotedCompanions,
      envelope: result.merged,
      watchState: watchHostState,
    });
  });

  app.get('/api/watch/state', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    watchHostState = mergeWatchHostStateWithEvolutionEnvelope(
      watchHostState,
      gotchiEvolutionEnvelope
    ).nextWatchState;
    return res.status(200).json({
      ok: true,
      source: 'server-host',
      state: watchHostState,
      evolutionEnvelope: gotchiEvolutionEnvelope,
    });
  });

  app.post('/api/watch/state', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const incomingWatch = normalizeWatchHostState({
      ...watchHostState,
      ...body,
      updatedAt: new Date().toISOString(),
    });
    const evoResult = commitIncomingEvolutionEnvelope({
      activeCompanion: incomingWatch.companionId,
      unlockedStages: incomingWatch.unlockedStages,
      companionXp: incomingWatch.companionXp,
      vitals: incomingWatch.vitals,
      source: body.syncSource || 'galaxy-watch',
      deviceLabel: body.lastDeviceLabel || 'Galaxy Watch App',
      revision: incomingWatch.syncRevision,
      updatedAt: incomingWatch.updatedAt,
    });
    watchHostState = {
      ...incomingWatch,
      companionId: evoResult.merged.activeCompanion,
      unlockedStages: evoResult.merged.unlockedStages,
      companionXp: evoResult.merged.companionXp,
      vitals: evoResult.merged.vitals,
      syncRevision: evoResult.merged.revision,
      syncSource: evoResult.merged.lastSource,
      lastDeviceLabel: evoResult.merged.lastDeviceLabel,
      updatedAt: evoResult.merged.updatedAt,
    };
    return res.status(200).json({
      ok: true,
      saved: true,
      state: watchHostState,
      evolutionEnvelope: evoResult.merged,
      promotedCompanions: evoResult.promotedCompanions,
    });
  });

  app.post('/api/watch/qa', async (req, res) => {
    const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!rawQuestion) {
      return res.status(400).json({ error: 'Enter a question for your Watch Gotchi AI Agent.' });
    }
    if (rawQuestion.length > 1200) {
      return res.status(400).json({ error: 'Watch Q&A question must be under 1,200 characters.' });
    }
    if (containsRestrictedOffensiveIntent(rawQuestion) && !isDefensiveCyberEducationQuery(rawQuestion)) {
      return res.status(400).json({
        code: 'DEFENSIVE_SAFETY_GUARD',
        error: 'PlatyPi Watch Agent only assists with defensive monitoring, authorized lab workflows, and host pairing.',
      });
    }
    const safetyFindings = scanScriptSafety(rawQuestion);
    if (safetyFindings.length > 0 && !isDefensiveCyberEducationQuery(rawQuestion)) {
      return res.status(400).json({
        code: 'DEFENSIVE_SAFETY_GUARD',
        error: safetyFindings[0] || 'Question blocked by PlatyPi defensive safety guard.',
      });
    }

    const companionId = normalizeGotchiCompanionId(req.body?.companionId || watchHostState.companionId);
    const modelCheck = resolveInteractionModelId(req.body?.model);
    if (!modelCheck.ok) {
      return res.status(400).json({ error: modelCheck.error });
    }
    const rawPrevId =
      typeof req.body?.previousInteractionId === 'string' ? req.body.previousInteractionId.trim() : '';
    if (rawPrevId && !validateInteractionId(rawPrevId)) {
      return res.status(400).json({ error: 'Invalid previousInteractionId format.' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        code: 'GEMINI_KEY_MISSING',
        error: 'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets for live Watch Agent Q&A.',
      });
    }

    const basePersona = COMPANION_PERSONAS[companionId] || COMPANION_PERSONAS.platygotchi;
    const systemInstruction = buildWatchSystemInstruction(companionId, basePersona);
    const payload = buildCompanionInteractionPayload({
      model: modelCheck.model,
      companionId,
      systemInstruction,
      input: rawQuestion,
      previousInteractionId: rawPrevId || undefined,
      thinkingLevel: 'minimal',
      maxOutputTokens: ZERO_COST_ASSISTANT_MAX_OUTPUT_TOKENS,
    });

    try {
      const interaction = await withGeminiRetry(() =>
        ai.interactions.create(payload as unknown as Parameters<typeof ai.interactions.create>[0])
      );
      const answer = extractAllModelOutputText(interaction) || 'No reply text returned from Gemini agent.';
      const interactionId =
        interaction && typeof interaction === 'object' && 'id' in interaction
          ? String((interaction as { id?: unknown }).id || '') || null
          : null;
      aiCostStats.cloudCalls += 1;
      const turn = {
        id: `wqa-${Date.now()}`,
        question: rawQuestion,
        answer,
        companionId,
        model: modelCheck.model,
        interactionId,
        createdAt: new Date().toISOString(),
      };
      watchHostState = normalizeWatchHostState({
        ...watchHostState,
        companionId,
        qaHistory: [turn, ...watchHostState.qaHistory].slice(0, 12),
        updatedAt: turn.createdAt,
      });
      return res.status(200).json({
        ok: true,
        companionId,
        companionName: GOTCHI_SUMMARY_CATALOG[companionId].name,
        model: modelCheck.model,
        interactionId,
        previousInteractionId: rawPrevId || null,
        answer,
        turn,
      });
    } catch (err: unknown) {
      const mapped = mapGeminiApiError(err, 'Watch Agent Q&A');
      return res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
      });
    }
  });

  // Single-file executable per base OS: Windows 11 .exe, macOS .command, Kali/Parrot/Pi OS .run, Android Termux .sh
  app.get('/api/installer/:os', (req, res) => {
    try {
      const osId = normalizeInstallerOs(req.params.os);
      if (!osId) {
        return res.status(400).json({
          error: 'Unknown target OS. Supported installers: windows, macos, kali, parrot, pios, android.',
        });
      }
      const filenameMap: Record<typeof osId, string> = {
        windows: 'PlatyPi.exe',
        macos: 'PlatyPi-macOS.command',
        kali: 'PlatyPi-Kali.run',
        parrot: 'PlatyPi-Parrot.run',
        pios: 'PlatyPi-PiOS.run',
        android: 'PlatyPi-Termux.sh',
      };
      const targetName = filenameMap[osId];
      let cachedPath = getExistingReleaseFilePath(targetName);
      if (!cachedPath) {
        getFreshReleaseManifest();
        cachedPath = getExistingReleaseFilePath(targetName);
      }
      if (cachedPath) {
        const contentType =
          osId === 'windows'
            ? 'application/vnd.microsoft.portable-executable'
            : 'text/x-shellscript; charset=utf-8';
        return sendFileOrChunk(req, res, cachedPath, targetName, contentType);
      }

      const zipPayload = buildZipArchive(buildCorePortableEntries(false));
      const installer = buildSingleFileOsInstaller(osId, zipPayload);
      return sendBufferOrChunk(req, res, installer.buffer, installer.filename, installer.contentType);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build single-file OS installer.';
      console.error('Single-file installer error:', msg);
      return res.status(500).json({ error: 'Unable to package single-file installer.' });
    }
  });

  // Full Native Windows Desktop App Kit (PlatyPi.exe + Edge/Chrome app-window installer + Electron tray wrapper)
  const windowsAppKitCache = new Map<string, Buffer>();
  app.get('/api/windows-app-kit', (req, res) => {
    try {
      const cfg = normalizeWindowsAppConfig({
        appMode: req.query.appMode === 'browser-tab' ? 'browser-tab' : 'native-window',
        launchFullscreen: req.query.fullscreen === '1' || req.query.fullscreen === 'true',
        createDesktopShortcut:
          req.query.desktopShortcut === undefined
            ? true
            : req.query.desktopShortcut === '1' || req.query.desktopShortcut === 'true',
        createStartMenuShortcut:
          req.query.startMenuShortcut === undefined
            ? true
            : req.query.startMenuShortcut === '1' || req.query.startMenuShortcut === 'true',
        checkOnlineUpdates:
          req.query.checkUpdates === undefined
            ? true
            : req.query.checkUpdates === '1' || req.query.checkUpdates === 'true',
        bindLan: req.query.bindLan === '1' || req.query.bindLan === 'true',
        preferredPort: req.query.port ? Number(req.query.port) : 3000,
        autoDetectPi5:
          req.query.autoDetectPi5 === undefined
            ? true
            : req.query.autoDetectPi5 === '1' || req.query.autoDetectPi5 === 'true',
        onlineServerOrigin: typeof req.query.onlineUrl === 'string' ? req.query.onlineUrl : '',
      });

      const includeExe = !(req.query.includeExe === '0' || req.query.includeExe === 'false');
      const outputFilename = includeExe
        ? 'PlatyPi-Windows-Native-Kit.zip'
        : 'PlatyPi-Windows-Safe-Kit.zip';

      let cachedExe: string | null = null;
      if (includeExe) {
        cachedExe = getExistingReleaseFilePath('PlatyPi.exe');
        if (!cachedExe) {
          getFreshReleaseManifest();
          cachedExe = getExistingReleaseFilePath('PlatyPi.exe');
        }
      }
      const exeFingerprint = includeExe
        ? cachedExe && fs.existsSync(cachedExe)
          ? (() => {
              const st = fs.statSync(cachedExe);
              return `${cachedExe}:${st.size}:${st.mtimeMs}`;
            })()
          : 'dynamic'
        : 'safe-no-exe';
      const cacheKey = `${includeExe ? 'exe' : 'safe'}|${exeFingerprint}|${JSON.stringify(cfg)}`;

      let kitZip = windowsAppKitCache.get(cacheKey);
      if (!kitZip) {
        const batContent = buildWindowsBatchLauncher();
        const entries: { path: string; content: string | Buffer | Uint8Array }[] = [
          { path: 'Start-PlatyPi.bat', content: batContent },
          { path: 'Launch-PlatyPi-Windows.ps1', content: buildWindowsNativeLauncherScript(cfg) },
          { path: 'Install-PlatyPi-Windows.ps1', content: buildWindowsInstallScript(cfg) },
          { path: 'Uninstall-PlatyPi-Windows.ps1', content: buildWindowsUninstallScript() },
          { path: 'Launch-PlatyPi-Window.bat', content: batContent },
          { path: 'platypi.ico', content: buildPlatyPiIcoBytes() },
          { path: 'platypi-windows-config.json', content: JSON.stringify(cfg, null, 2) },
          { path: 'README-WINDOWS.md', content: buildWindowsReadmeMarkdown(cfg) },
          ...buildWindowsElectronWrapperFiles(cfg),
        ];

        if (includeExe) {
          let exeBuffer: Buffer;
          if (cachedExe && fs.existsSync(cachedExe)) {
            exeBuffer = fs.readFileSync(cachedExe);
          } else {
            const coreZip = buildZipArchive(buildCorePortableEntries(false));
            exeBuffer = buildSingleFileOsInstaller('windows', coreZip).buffer;
          }
          entries.unshift({ path: 'PlatyPi.exe', content: exeBuffer });
        } else {
          // Include platypi_system directly as plain inspectable web/server files — zero unsigned .exe dropper.
          const coreEntries = buildCorePortableEntries(false);
          for (const item of coreEntries) {
            entries.push({ path: item.path, content: item.content });
          }
        }

        kitZip = buildZipArchive(entries);
        if (windowsAppKitCache.size >= 4) {
          const oldestKey = windowsAppKitCache.keys().next().value;
          if (oldestKey !== undefined) windowsAppKitCache.delete(oldestKey);
        }
        windowsAppKitCache.set(cacheKey, kitZip);
      }

      return sendBufferOrChunk(
        req,
        res,
        kitZip,
        outputFilename,
        'application/zip'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build Windows Native App Kit.';
      console.error('Windows app kit error:', msg);
      return res.status(500).json({ error: 'Unable to package Windows Native App Kit.' });
    }
  });

  // Ready-to-build standalone cross-platform Electron installer kit (Windows NSIS/Portable, macOS DMG/ZIP, Linux AppImage/DEB)
  let cachedElectronKitZip: { key: string; buffer: Buffer } | null = null;
  app.get('/api/electron-installer-kit', (req, res) => {
    try {
      const cfg = normalizeWindowsAppConfig({
        appMode: req.query.appMode === 'browser-tab' ? 'browser-tab' : 'native-window',
        launchFullscreen: req.query.fullscreen === '1' || req.query.fullscreen === 'true',
        bindLan: req.query.bindLan === '1' || req.query.bindLan === 'true',
        preferredPort: req.query.port ? Number(req.query.port) : 3000,
        onlineServerOrigin: typeof req.query.onlineUrl === 'string' ? req.query.onlineUrl : '',
      });
      const cacheKey = JSON.stringify(cfg);
      if (!cachedElectronKitZip || cachedElectronKitZip.key !== cacheKey) {
        const kitFiles = buildStandaloneElectronInstallerKitFiles(cfg);
        const entries: { path: string; content: string | Buffer | Uint8Array }[] = kitFiles.map(
          (f) => ({ path: f.path, content: f.content })
        );

        const iconIcoPath = path.join(__dirname, 'public', 'platypi.ico');
        entries.push({
          path: 'build/icon.ico',
          content: fs.existsSync(iconIcoPath)
            ? fs.readFileSync(iconIcoPath)
            : buildPlatyPiIcoBytes(),
        });

        const iconPngPath = path.join(__dirname, 'public', 'pwa-512x512.png');
        if (fs.existsSync(iconPngPath)) {
          entries.push({ path: 'build/icon.png', content: fs.readFileSync(iconPngPath) });
        }

        const iconIcnsPath = path.join(__dirname, 'public', 'platypi.icns');
        if (fs.existsSync(iconIcnsPath)) {
          entries.push({ path: 'build/icon.icns', content: fs.readFileSync(iconIcnsPath) });
        }

        // Bundle pre-built PlatyPi web UI & local Node runtime inside platypi_system/
        const coreEntries = buildCorePortableEntries(false);
        for (const item of coreEntries) {
          entries.push({ path: item.path, content: item.content });
        }

        cachedElectronKitZip = {
          key: cacheKey,
          buffer: buildZipArchive(entries),
        };
      }

      return sendBufferOrChunk(
        req,
        res,
        cachedElectronKitZip.buffer,
        'PlatyPi-Electron-Installer-Kit.zip',
        'application/zip'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to build Electron installer kit.';
      console.error('Electron installer kit error:', msg);
      return res.status(500).json({ error: 'Unable to package Electron installer kit.' });
    }
  });

  // Cross-OS Pre-Built Flash Drive Bundle: root has PlatyPi.apk, PlatyPi.exe, macOS/Kali/Parrot/PiOS/Termux, Launch-PlatyPi.sh/.bat, + platypi_system/
  app.get('/api/portable-bundle', (req, res) => {
    try {
      let cachedBundle = getExistingReleaseFilePath('PlatyPi-USB.zip');
      if (!cachedBundle) {
        getFreshReleaseManifest();
        cachedBundle = getExistingReleaseFilePath('PlatyPi-USB.zip');
      }
      if (cachedBundle) {
        return sendFileOrChunk(req, res, cachedBundle, 'PlatyPi-USB.zip', 'application/zip');
      }
      const zipBuffer = buildZipArchive(buildCorePortableEntries(true));
      return sendBufferOrChunk(req, res, zipBuffer, 'PlatyPi-USB.zip', 'application/zip');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to package portable USB bundle.';
      console.error('Portable bundle error:', msg);
      return res.status(500).json({ error: 'Unable to package portable USB archive.' });
    }
  });

  // Raspberry Pi 5 & Pi 4 Bootable SD Card OS Image Kit (for Raspberry Pi Imager / Pi Flasher)
  app.get('/api/rpi-sd-kit', (req, res) => {
    try {
      let cachedKit = getExistingReleaseFilePath(PLATYPI_RPI_SD_KIT_FILENAME);
      if (!cachedKit) {
        getFreshReleaseManifest();
        cachedKit = getExistingReleaseFilePath(PLATYPI_RPI_SD_KIT_FILENAME);
      }
      if (!cachedKit) {
        return res.status(503).json({ error: 'Raspberry Pi 4 / Pi 5 SD Kit is still building. Retry shortly.' });
      }
      return sendFileOrChunk(req, res, cachedKit, PLATYPI_RPI_SD_KIT_FILENAME, 'application/zip');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to serve Raspberry Pi SD Card Kit.';
      console.error('RPi SD kit error:', msg);
      return res.status(500).json({ error: 'Unable to package Raspberry Pi 4 / Pi 5 SD Card Kit.' });
    }
  });

  app.get('/api/rpi-imager-manifest', (req, res) => {
    try {
      const cachedJson = getExistingReleaseFilePath(PLATYPI_RPI_IMAGER_MANIFEST_FILENAME);
      const jsonText = cachedJson
        ? fs.readFileSync(cachedJson, 'utf8')
        : buildRpiImagerManifestJson({ versionName: getFreshReleaseManifest().versionName });
      if (req.query.download === '1' || req.query.meta === '1') {
        return sendSmallAttachmentOrMeta(
          req,
          res,
          Buffer.from(jsonText, 'utf8'),
          PLATYPI_RPI_IMAGER_MANIFEST_FILENAME,
          'application/json; charset=utf-8'
        );
      }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.send(jsonText);
    } catch {
      return res.status(500).json({ error: 'Unable to serve Raspberry Pi Imager manifest.' });
    }
  });

  // Ready-to-Build Android APK Kit (Capacitor 7 + Gradle + GitHub Actions Cloud APK Builder + Termux + Pre-built www/)
  const androidKitZipCache = new Map<string, { builtAt: number; buf: Buffer }>();
  app.get('/api/android-apk-kit', (req, res) => {
    try {
      const rootDir = __dirname;
      const rawMode = typeof req.query.mode === 'string' ? req.query.mode.trim() : 'offline-static';
      const mode: AndroidBackendMode =
        rawMode === 'termux-local' || rawMode === 'hosted' ? rawMode : 'offline-static';
      const reqHost = req.get('host');
      const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
      const fallbackOrigin =
        reqHost && !/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(reqHost)
          ? `${proto.split(',')[0].trim()}://${reqHost}`
          : undefined;
      const rawServerUrl =
        typeof req.query.serverUrl === 'string' && req.query.serverUrl.trim()
          ? req.query.serverUrl.trim()
          : fallbackOrigin;
      const serverUrl = normalizeAndroidServerUrl(rawServerUrl);

      if (mode === 'offline-static') {
        let cachedKit = getExistingReleaseFilePath('PlatyPi-Android-APK-Kit.zip');
        if (!cachedKit) {
          getFreshReleaseManifest();
          cachedKit = getExistingReleaseFilePath('PlatyPi-Android-APK-Kit.zip');
        }
        if (cachedKit) {
          return sendFileOrChunk(req, res, cachedKit, 'PlatyPi-Android-APK-Kit.zip', 'application/zip');
        }
      }

      const cacheKey = `${mode}|${serverUrl || ''}`;
      const now = Date.now();
      const cached = androidKitZipCache.get(cacheKey);
      let zipBuffer: Buffer;
      if (cached && now - cached.builtAt < 60_000) {
        zipBuffer = cached.buf;
      } else {
        zipBuffer = buildAndroidApkKitZip(rootDir, { mode, serverUrl });
        if (androidKitZipCache.size >= 8) {
          const oldestKey = androidKitZipCache.keys().next().value;
          if (oldestKey) androidKitZipCache.delete(oldestKey);
        }
        androidKitZipCache.set(cacheKey, { builtAt: now, buf: zipBuffer });
      }
      return sendBufferOrChunk(req, res, zipBuffer, 'PlatyPi-Android-APK-Kit.zip', 'application/zip');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to package Android APK build kit.';
      console.error('Android APK kit error:', msg);
      res.status(500).json({ error: 'Unable to package Android APK kit.' });
    }
  });

  // Live Raspberry Pi 5 online + SSH (port 22) availability probe for unified Android APK auto-link popup
  const probeTcpPort = (host: string, port: number, timeoutMs = 850): Promise<{ open: boolean; latencyMs: number | null }> =>
    new Promise((resolve) => {
      const started = Date.now();
      const socket = net.createConnection({ host, port });
      let settled = false;
      const done = (open: boolean) => {
        if (settled) return;
        settled = true;
        const latencyMs = open ? Math.max(1, Date.now() - started) : null;
        try {
          socket.destroy();
        } catch {
          // ignore
        }
        resolve({ open, latencyMs });
      };
      socket.setTimeout(timeoutMs);
      socket.once('connect', () => done(true));
      socket.once('timeout', () => done(false));
      socket.once('error', () => done(false));
    });

  interface PairedHostCompanion {
    id: string;
    deviceName: string;
    clientKind: string;
    targetKind: HostLinkTargetKind;
    mode: string;
    connectedAt: string;
    lastSeenAt: string;
  }

  const pairedHostCompanions = new Map<WebSocket, PairedHostCompanion>();

  const detectHostTargetKind = (): HostLinkTargetKind => {
    if (process.platform === 'win32') return 'windows';
    if (process.platform === 'linux') {
      try {
        const modelPath = '/proc/device-tree/model';
        if (fs.existsSync(modelPath)) {
          const model = fs.readFileSync(modelPath, 'utf8');
          if (/raspberry pi/i.test(model)) return 'pi5';
        }
      } catch {
        // Ignore read error
      }
      return 'linux';
    }
    return 'pi5';
  };

  const getHostCompanionSnapshot = (): PairedHostCompanion[] =>
    Array.from(pairedHostCompanions.values()).slice(0, 10);

  const broadcastHostLinkState = () => {
    const companions = getHostCompanionSnapshot();
    const payload = JSON.stringify({
      type: 'host-link:state',
      displayMode: 'dual-active',
      hostDisplayActive: true,
      hostname: os.hostname(),
      detectedOs:
        process.platform === 'win32'
          ? 'windows'
          : process.platform === 'linux'
            ? 'linux'
            : process.platform,
      defaultTargetKind: detectHostTargetKind(),
      companionCount: companions.length,
      companions,
      checkedAt: new Date().toISOString(),
    });
      for (const client of pairedHostCompanions.keys()) {
        if (client.readyState === WebSocket.OPEN) {
          try {
            client.send(payload);
          } catch {
            // Ignore closing socket error
          }
        }
      }
  };

  broadcastEvolutionWsFn = (env: GotchiEvolutionSyncEnvelope) => {
    const wsPayload = JSON.stringify({
      type: 'gotchi:evolution-sync',
      envelope: env,
    });
    for (const client of pairedHostCompanions.keys()) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(wsPayload);
        } catch {
          // Ignore closing socket error
        }
      }
    }
  };

  app.get('/api/host-link/info', (req, res) => {
    const portNum = Number(process.env.PORT) || 3000;
    const defaultTargetKind = detectHostTargetKind();
    const detectedOs =
      process.platform === 'win32'
        ? 'windows'
        : process.platform === 'linux'
          ? 'linux'
          : process.platform;
    const interfaces = os.networkInterfaces();
    const candidates: Array<{
      interfaceName: string;
      address: string;
      kind: 'hotspot' | 'tailscale' | 'lan';
      label: string;
      url: string;
      pairUrl: string;
    }> = [];
    const seen = new Set<string>();
    for (const [name, addrs] of Object.entries(interfaces)) {
      if (!addrs) continue;
      for (const info of addrs) {
        if (info.internal || info.family !== 'IPv4') continue;
        if (seen.has(info.address)) continue;
        seen.add(info.address);
        const octets = info.address.split('.').map((v) => Number(v));
        let kind: 'hotspot' | 'tailscale' | 'lan' | null = null;
        let label = 'Local Wi-Fi / LAN';
        if (info.address === '192.168.137.1' || info.address === '10.42.0.1') {
          kind = 'hotspot';
          label = info.address === '192.168.137.1' ? 'Windows Mobile Hotspot' : 'Local Wi-Fi Hotspot';
        } else if (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127) {
          kind = 'tailscale';
          label = 'Tailscale / Mesh VPN';
        } else if (
          octets[0] === 10 ||
          (octets[0] === 192 && octets[1] === 168) ||
          (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
        ) {
          kind = 'lan';
          label = 'Local Wi-Fi / LAN';
        }
        if (!kind) continue;
        candidates.push({
          interfaceName: name,
          address: info.address,
          kind,
          label,
          url: `http://${info.address}:${portNum}/?touch=1&kiosk=1`,
          pairUrl: `http://${info.address}:${portNum}/?pair=1&host=${encodeURIComponent(info.address)}&port=${portNum}&kind=${defaultTargetKind}`,
        });
      }
    }
    const companions = getHostCompanionSnapshot();
    res.json({
      ok: true,
      platform: process.platform,
      detectedOs,
      defaultTargetKind,
      hostname: os.hostname(),
      port: portNum,
      hostHeader: String(req.headers.host || ''),
      displayMode: 'dual-active',
      hostDisplayActive: true,
      wsPath: '/ws/host-link',
      companionCount: companions.length,
      companions,
      pairingUrls: candidates,
      checkedAt: new Date().toISOString(),
    });
  });

  app.post('/api/pi5-os/ssh-probe', async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const targetKind = resolveHostLinkTargetKind(body.targetKind);
      const defaultHost =
        targetKind === 'windows'
          ? '192.168.137.1'
          : targetKind === 'linux'
            ? 'kali.local'
            : '10.42.0.1';
      const rawHost = typeof body.host === 'string' ? body.host.trim().toLowerCase() : defaultHost;
      if (!isAllowedPi5LinkHost(rawHost)) {
        return res.status(400).json({
          error:
            'Only private LAN, Hotspot (10.42.0.1 / 192.168.137.1), USB-C Gadget (10.55.0.1), Tailscale VPN (100.64.0.0/10 or .ts.net), or .local mDNS hosts are permitted.',
        });
      }
      const sshPort = clampPort(body.sshPort, 22);
      const httpPort = clampPort(body.httpPort, 3000);
      const defaultUser =
        targetKind === 'windows'
          ? 'Administrator'
          : targetKind === 'linux'
            ? 'kali'
            : 'platypi';
      const sshUser = sanitizeSshUsername(typeof body.sshUser === 'string' ? body.sshUser : defaultUser);

      const [sshResult, httpResult] = await Promise.all([
        probeTcpPort(rawHost, sshPort, 800),
        probeTcpPort(rawHost, httpPort, 800),
      ]);

      const online = sshResult.open || httpResult.open;
      const latencyMs = httpResult.latencyMs ?? sshResult.latencyMs ?? null;
      const transport = inferPi5Transport(rawHost, targetKind);

      return res.json({
        targetKind,
        online,
        sshAvailable: sshResult.open,
        httpReady: httpResult.open,
        host: rawHost,
        sshPort,
        httpPort,
        sshUser,
        transport,
        sshCommand: buildPi5SshCommand(rawHost, sshUser, sshPort),
        webUrl: buildPi5WebUrl(rawHost, httpPort),
        latencyMs,
        displayMode: 'dual-active',
        checkedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Host link probe failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // Server-side in-memory runtime store for WiGLE & Wardrift credentials (never persisted to browser storage)
  const runtimeWardriveCreds: {
    wigleApiName: string;
    wigleApiToken: string;
    wardriftName: string;
    wardriftApiUrl: string;
    wardriftApiKey: string;
  } = {
    wigleApiName: '',
    wigleApiToken: '',
    wardriftName: '',
    wardriftApiUrl: '',
    wardriftApiKey: '',
  };

  function resolveEffectiveWardriveCreds() {
    const runtimeWigle = Boolean(runtimeWardriveCreds.wigleApiName && runtimeWardriveCreds.wigleApiToken);
    const envWigle = Boolean(process.env.WIGLE_API_NAME?.trim() && process.env.WIGLE_API_TOKEN?.trim());
    const wigleSource: 'runtime' | 'env' | 'none' = runtimeWigle ? 'runtime' : envWigle ? 'env' : 'none';
    const wigleApiName = runtimeWigle
      ? runtimeWardriveCreds.wigleApiName
      : process.env.WIGLE_API_NAME?.trim() ?? '';
    const wigleApiToken = runtimeWigle
      ? runtimeWardriveCreds.wigleApiToken
      : process.env.WIGLE_API_TOKEN?.trim() ?? '';

    const runtimeWardrift = Boolean(runtimeWardriveCreds.wardriftApiUrl && runtimeWardriveCreds.wardriftApiKey);
    const envWardrift = Boolean(process.env.WARDRIFT_API_URL?.trim() && process.env.WARDRIFT_API_KEY?.trim());
    const wardriftSource: 'runtime' | 'env' | 'none' = runtimeWardrift
      ? 'runtime'
      : envWardrift
        ? 'env'
        : 'none';
    const wardriftName = runtimeWardrift
      ? runtimeWardriveCreds.wardriftName
      : process.env.WARDRIFT_NAME?.trim() ?? '';
    const wardriftApiUrl = runtimeWardrift
      ? runtimeWardriveCreds.wardriftApiUrl
      : process.env.WARDRIFT_API_URL?.trim() ?? '';
    const wardriftApiKey = runtimeWardrift
      ? runtimeWardriveCreds.wardriftApiKey
      : process.env.WARDRIFT_API_KEY?.trim() ?? '';

    let wardriftUrlHost = '';
    if (wardriftApiUrl) {
      try {
        wardriftUrlHost = new URL(wardriftApiUrl).hostname;
      } catch {
        wardriftUrlHost = '';
      }
    }

    const status: WardriveStatusResponse = {
      ok: true,
      wigleConfigured: wigleSource !== 'none',
      wigleApiName: wigleSource !== 'none' ? wigleApiName : '',
      wigleTokenHint: wigleSource !== 'none' ? maskSecretPreview(wigleApiToken) : '',
      wigleSource,
      wardriftConfigured: wardriftSource !== 'none',
      wardriftName: wardriftSource !== 'none' ? wardriftName : '',
      wardriftUrlHost,
      wardriftKeyHint: wardriftSource !== 'none' ? maskSecretPreview(wardriftApiKey) : '',
      wardriftSource,
    };

    return {
      status,
      wigleApiName,
      wigleApiToken,
      wardriftName,
      wardriftApiUrl,
      wardriftApiKey,
    };
  }

  app.get('/api/wardrive/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json(resolveEffectiveWardriveCreds().status);
  });

  app.post('/api/wardrive/credentials', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const provider = String(req.body?.provider ?? '');
    if (provider === 'wigle') {
      const check = validateWigleCredentials(req.body?.apiName, req.body?.apiToken);
      if (!check.valid) {
        return res.status(400).json({ error: check.errors.join(' ') });
      }
      runtimeWardriveCreds.wigleApiName = check.sanitized.apiName;
      runtimeWardriveCreds.wigleApiToken = check.sanitized.apiToken;
      return res.json({
        ...resolveEffectiveWardriveCreds().status,
        message: 'WiGLE API Name & Token saved in server session memory.',
      });
    }

    if (provider === 'wardrift') {
      const check = validateWardriftCredentials(
        req.body?.name,
        req.body?.apiUrl,
        req.body?.apiKey
      );
      if (!check.valid) {
        return res.status(400).json({ error: check.errors.join(' ') });
      }
      runtimeWardriveCreds.wardriftName = check.sanitized.name;
      runtimeWardriveCreds.wardriftApiUrl = check.sanitized.apiUrl;
      runtimeWardriveCreds.wardriftApiKey = check.sanitized.apiKey;
      return res.json({
        ...resolveEffectiveWardriveCreds().status,
        message: 'Wardrift Operator Name, HTTPS Endpoint & API Key saved in server session memory.',
      });
    }

    return res.status(400).json({ error: 'Invalid provider. Use "wigle" or "wardrift".' });
  });

  app.delete('/api/wardrive/credentials', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const provider = String(req.query.provider ?? req.body?.provider ?? 'all');
    if (provider === 'wigle' || provider === 'all') {
      runtimeWardriveCreds.wigleApiName = '';
      runtimeWardriveCreds.wigleApiToken = '';
    }
    if (provider === 'wardrift' || provider === 'all') {
      runtimeWardriveCreds.wardriftName = '';
      runtimeWardriveCreds.wardriftApiUrl = '';
      runtimeWardriveCreds.wardriftApiKey = '';
    }
    return res.json({
      ...resolveEffectiveWardriveCreds().status,
      message:
        provider === 'wigle'
          ? 'Cleared WiGLE session credentials from server memory.'
          : provider === 'wardrift'
            ? 'Cleared Wardrift session credentials from server memory.'
            : 'Cleared all session wardrive credentials from server memory.',
    });
  });

  app.post('/api/wardrive/upload', async (req, res) => {
    const provider = req.body?.provider;
    const filename =
      typeof req.body?.filename === 'string'
        ? req.body.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80)
        : 'platypi_wardrive.csv';
    const csvContent = typeof req.body?.csvContent === 'string' ? req.body.csvContent : '';
    const wardriftJson = typeof req.body?.wardriftJson === 'string' ? req.body.wardriftJson : '';

    if (provider !== 'wigle' && provider !== 'wardrift') {
      return res.status(400).json({ error: 'Invalid upload provider. Use "wigle" or "wardrift".' });
    }

    const effective = resolveEffectiveWardriveCreds();

    if (provider === 'wigle') {
      if (!csvContent.startsWith('WigleWifi-1.4,') || csvContent.length > 900_000) {
        return res.status(400).json({ error: 'Invalid or oversized WiGLE v1.4 CSV payload.' });
      }
      const apiName = effective.wigleApiName;
      const apiToken = effective.wigleApiToken;
      if (!apiName || !apiToken) {
        return res.status(400).json({
          error:
            'WiGLE API credentials are not configured yet. Open the API Keys tab to enter your WiGLE API Name & Token (or click "Download WiGLE v1.4 .csv").',
        });
      }

      try {
        const auth = Buffer.from(`${apiName}:${apiToken}`).toString('base64');
        const form = new FormData();
        const blob = new Blob([csvContent], { type: 'text/csv' });
        form.append('file', blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
        form.append('donate', 'on');

        const upstream = await fetch('https://api.wigle.net/api/v2/file/upload', {
          method: 'POST',
          headers: { Authorization: `Basic ${auth}` },
          body: form,
        });
        const upstreamText = await upstream.text();
        if (!upstream.ok) {
          return res.status(502).json({
            error: `WiGLE API rejected upload (HTTP ${upstream.status}). Check your WiGLE API Name and Token.`,
          });
        }
        return res.status(200).json({
          ok: true,
          message: `Uploaded ${filename} to WiGLE API successfully.`,
          details: upstreamText.slice(0, 200),
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Network error contacting WiGLE API.';
        return res.status(502).json({ error: `WiGLE upload failed: ${msg}` });
      }
    }

    // Wardrift provider
    if (!wardriftJson || wardriftJson.length > 900_000) {
      return res.status(400).json({ error: 'Invalid or oversized Wardrift JSON payload.' });
    }
    const wardriftUrlRaw = effective.wardriftApiUrl;
    const wardriftKey = effective.wardriftApiKey;
    const wardriftName = effective.wardriftName;
    if (!wardriftUrlRaw || !wardriftKey) {
      return res.status(400).json({
        error:
          'Wardrift API is not configured yet. Open the API Keys tab to enter your Wardrift Name, HTTPS Endpoint & API Key (or click "Download Wardrift .json").',
      });
    }

    const urlCheck = validateWardriftCredentials(wardriftName, wardriftUrlRaw, wardriftKey);
    if (!urlCheck.valid) {
      return res.status(400).json({ error: urlCheck.errors.join(' ') });
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${wardriftKey}`,
      };
      if (wardriftName) {
        headers['X-Wardrift-Name'] = wardriftName;
      }
      const upstream = await fetch(urlCheck.sanitized.apiUrl, {
        method: 'POST',
        headers,
        body: wardriftJson,
      });
      if (!upstream.ok) {
        return res.status(502).json({
          error: `Wardrift API returned HTTP ${upstream.status}. Verify your Wardrift URL and API Key.`,
        });
      }
      return res.status(200).json({
        ok: true,
        message: `Uploaded ${filename} to Wardrift API successfully.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error contacting Wardrift API.';
      return res.status(502).json({ error: `Wardrift upload failed: ${msg}` });
    }
  });

  const getLoopbackLlamaUrl = () =>
    validateLoopbackEndpoint(process.env.LLAMA_CPP_URL, 'http://127.0.0.1:8080');
  const getLoopbackOllamaUrl = () =>
    validateLoopbackEndpoint(process.env.OLLAMA_URL, 'http://127.0.0.1:11434');
  const getLoopbackRouterUrl = () =>
    validateLoopbackEndpoint(process.env.HYBRID_ROUTER_URL, 'http://127.0.0.1:4000');

  const assistantResponseCache = new AiResponseCache<{
    title: string;
    shell: string;
    explanation: string;
    code: string;
    safetyChecklist: string[];
    sourceEngine: string;
  }>(128);
  const convertResponseCache = new AiResponseCache<{
    detectedSource: string;
    summary: string;
    conversions: Record<string, unknown>;
    sourceEngine: string;
  }>(128);
  const interactionResponseCache = new AiResponseCache<{
    companionId: string;
    companionName: string;
    model: string;
    reply: string;
  }>(128);
  const aiCostStats = {
    localFreeCalls: 0,
    offlinePlaybookCalls: 0,
    cloudCalls: 0,
  };

  async function probeLlamaCpp(baseUrl: string): Promise<boolean> {
    try {
      const resp = await fetch(`${baseUrl}/v1/models`, {
        method: 'GET',
        signal: AbortSignal.timeout(900),
      });
      if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
        const data = (await resp.json()) as Record<string, unknown>;
        if (Array.isArray(data?.data) || Array.isArray(data?.models)) return true;
      }
    } catch {
      // Try llama.cpp /health next
    }
    try {
      const resp = await fetch(`${baseUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(900),
      });
      if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
        const data = (await resp.json()) as Record<string, unknown>;
        if (typeof data?.status === 'string') return true;
      }
    } catch {
      // Not reachable
    }
    return false;
  }

  async function probeOllama(
    baseUrl: string
  ): Promise<{ online: boolean; model: string | null; models: string[] }> {
    try {
      const resp = await fetch(`${baseUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(800),
      });
      if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
        const data = (await resp.json()) as { models?: Array<{ name?: string }> };
        const seen = new Set<string>();
        const names: string[] = [];
        if (Array.isArray(data?.models)) {
          for (const m of data.models) {
            const clean = sanitizeOllamaModelTag(m?.name);
            if (clean && !seen.has(clean)) {
              seen.add(clean);
              names.push(clean);
            }
          }
        }
        if (names.length > 0) {
          const preferred =
            names.find((n) =>
              /(?:bugbounty|pentester|deephat|whiterabbit|lily|gemma|qwen|llama|mistral|phi)/i.test(n)
            ) || names[0];
          return { online: true, model: preferred, models: names };
        }
      }
    } catch {
      // Ollama not running on loopback
    }
    return { online: false, model: null, models: [] };
  }

  async function probePythonRouter(baseUrl: string): Promise<boolean> {
    try {
      const resp = await fetch(`${baseUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(900),
      });
      if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
        const data = (await resp.json()) as Record<string, unknown>;
        if (data?.router === 'platypi-python-hybrid-router' || data?.ok === true) return true;
      }
    } catch {
      // Not reachable
    }
    return false;
  }

  async function callLocalLlamaAssistant(
    prompt: string,
    systemInstruction: string,
    targetLanguage: string,
    opts?: {
      useOllamaModel?: string | null;
      localLlamaOnline?: boolean;
      preferOllama?: boolean;
      companionName?: string;
    }
  ): Promise<{
    title: string;
    shell: string;
    explanation: string;
    code: string;
    safetyChecklist: string[];
    viaPythonRouter: boolean;
    viaOllama?: string;
    parseMode: 'json' | 'fenced-plaintext' | 'structured-plaintext' | 'raw-plaintext';
  }> {
    const llamaUrl = getLoopbackLlamaUrl();
    const ollamaUrl = getLoopbackOllamaUrl();
    const routerUrl = getLoopbackRouterUrl();
    const safeOllamaModel = sanitizeOllamaModelTag(opts?.useOllamaModel);
    const useOllama = Boolean(safeOllamaModel && (opts?.preferOllama || !opts?.localLlamaOnline));
    const routerOnline = useOllama ? false : await probePythonRouter(routerUrl);

    let rawContent = '';
    if (useOllama && safeOllamaModel) {
      const resp = await fetch(`${ollamaUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: safeOllamaModel,
          messages: [
            {
              role: 'system',
              content: `${systemInstruction}\nPrefer valid JSON with keys (title, shell, explanation, code, safetyChecklist) where "explanation" contains a complete written-out multi-sentence answer to any question, OR crisp Title/Explanation/Checklist headings with a fenced code block.`,
            },
            { role: 'user', content: prompt },
          ],
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!resp.ok) {
        throw new Error(`Local Ollama server returned HTTP ${resp.status} for ${safeOllamaModel}.`);
      }
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawContent = String(data.choices?.[0]?.message?.content ?? '').trim();
    } else if (routerOnline) {
      const resp = await fetch(`${routerUrl}/route`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          systemPrompt: `${systemInstruction}\nReturn ONLY valid JSON with keys: title, shell, explanation (full multi-sentence written-out answer), code, safetyChecklist (array of strings).`,
          routingMode: 'local-only',
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!resp.ok) {
        throw new Error(`USB Python router returned HTTP ${resp.status}.`);
      }
      const data = (await resp.json()) as { content?: string };
      rawContent = String(data.content ?? '').trim();
    } else {
      const resp = await fetch(`${llamaUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'local-gguf',
          messages: [
            {
              role: 'system',
              content: `${systemInstruction}\nReturn ONLY valid JSON with keys: title, shell, explanation (full multi-sentence written-out answer), code, safetyChecklist (array of strings).`,
            },
            { role: 'user', content: prompt },
          ],
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!resp.ok) {
        throw new Error(`Local llama.cpp server returned HTTP ${resp.status}.`);
      }
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawContent = String(data.choices?.[0]?.message?.content ?? '').trim();
    }

    const engineLabel =
      useOllama && safeOllamaModel
        ? `Ollama (${safeOllamaModel})`
        : routerOnline
        ? 'USB Python Router -> llama.cpp (:8080)'
        : 'llama.cpp (:8080)';

    const parsed = parseLocalLlmAssistantResponse(rawContent, {
      targetLanguage,
      engineLabel,
      defaultTitle: `${opts?.companionName ? `${opts.companionName} ` : ''}Local ${
        useOllama ? 'Ollama' : 'llama.cpp'
      } Defensive Output`,
      defaultChecklist: [
        `Processed 100% locally via ${engineLabel} (zero cloud traffic).`,
        'Verify commands and authorized scope in the PlatyPi Dry-Run Sandbox before running.',
      ],
    });

    return {
      title: parsed.title,
      shell: parsed.shell,
      explanation: parsed.explanation,
      code: parsed.code,
      safetyChecklist: parsed.safetyChecklist,
      viaPythonRouter: !useOllama && routerOnline,
      viaOllama: useOllama && safeOllamaModel ? safeOllamaModel : undefined,
      parseMode: parsed.parseMode,
    };
  }

  function scanLocalStandbyModels(localLlamaOnline: boolean): {
    modelsDir: string;
    recommendedSlot: StandbyModelSlotId;
    activeSlot: StandbyModelSlotId | null;
    bothInstalled: boolean;
    slots: StandbySlotRuntimeState[];
  } {
    const modelsDir = path.resolve(__dirname, 'models');
    const hostChoice = selectStandbyModelForHost(process.platform, process.arch);
    let foundEdge: { name: string; sizeGb: number } | null = null;
    let foundGpu: { name: string; sizeGb: number } | null = null;

    if (fs.existsSync(modelsDir)) {
      try {
        for (const fname of fs.readdirSync(modelsDir).sort()) {
          if (!fname.toLowerCase().endsWith('.gguf')) continue;
          const full = path.resolve(modelsDir, fname);
          if (!full.startsWith(modelsDir + path.sep) || !fs.statSync(full).isFile()) continue;
          const sizeGb = Number((fs.statSync(full).size / 1024 ** 3).toFixed(2));
          const low = fname.toLowerCase();
          const isHeavy =
            /(?:27b|14b|24b|devstral|22b|32b)/i.test(low) || sizeGb > 6.5;
          if (isHeavy && !foundGpu) {
            foundGpu = { name: fname, sizeGb };
          } else if (!isHeavy && !foundEdge) {
            foundEdge = { name: fname, sizeGb };
          }
        }
      } catch {
        // Ignore unreadable models directory
      }
    }

    const buildSlot = (
      id: StandbyModelSlotId,
      found: { name: string; sizeGb: number } | null
    ): StandbySlotRuntimeState => {
      const recommended = hostChoice.recommendedSlot === id;
      if (!found) {
        return {
          id,
          status: 'not-installed',
          installedFilename: null,
          sizeGb: null,
          ramUsageMb: 0,
          recommendedForHost: recommended,
        };
      }
      const isActive = localLlamaOnline && recommended;
      return {
        id,
        status: isActive ? 'active' : 'laying-in-wait',
        installedFilename: found.name,
        sizeGb: found.sizeGb,
        ramUsageMb: isActive ? (id === 'edge-4b' ? 3400 : 10500) : 0,
        recommendedForHost: recommended,
      };
    };

    const slots: StandbySlotRuntimeState[] = [
      buildSlot('edge-4b', foundEdge),
      buildSlot('gpu-14b', foundGpu),
    ];
    const active = slots.find((s) => s.status === 'active')?.id ?? null;

    return {
      modelsDir,
      recommendedSlot: hostChoice.recommendedSlot,
      activeSlot: active,
      bothInstalled: Boolean(foundEdge && foundGpu),
      slots,
    };
  }

  // Hybrid AI Router: probe local llama.cpp (:8080), Ollama (:11434), USB Python router (:4000), and Cloud API
  app.get('/api/router/status', async (_req, res) => {
    const llamaCppUrl = getLoopbackLlamaUrl();
    const ollamaUrl = getLoopbackOllamaUrl();
    const hybridRouterUrl = getLoopbackRouterUrl();
    const [localLlamaOnline, ollamaProbe, usbPythonRouterOnline] = await Promise.all([
      probeLlamaCpp(llamaCppUrl),
      probeOllama(ollamaUrl),
      probePythonRouter(hybridRouterUrl),
    ]);
    const cloudConfigured = Boolean(getGeminiClient());
    const cacheHits =
      assistantResponseCache.hits + convertResponseCache.hits + interactionResponseCache.hits;
    const cacheEntries =
      assistantResponseCache.size + convertResponseCache.size + interactionResponseCache.size;

    res.json({
      ok: true,
      llamaCppUrl,
      ollamaUrl,
      hybridRouterUrl,
      localLlamaOnline: localLlamaOnline || ollamaProbe.online,
      localLlamaCppRawOnline: localLlamaOnline,
      localOllamaOnline: ollamaProbe.online,
      ollamaModel: ollamaProbe.model,
      ollamaModels: ollamaProbe.models,
      ollamaDefaultSpecialists: DEFAULT_GOTCHI_OLLAMA_MODELS,
      usbPythonRouterOnline,
      cloudConfigured,
      defaultCloudModel: ZERO_COST_CLOUD_MODEL,
      costStats: {
        cacheEntries,
        cacheHits,
        localFreeCalls: aiCostStats.localFreeCalls,
        offlinePlaybookCalls: aiCostStats.offlinePlaybookCalls,
        cloudCalls: aiCostStats.cloudCalls,
        estimatedCloudCallsAvoided:
          cacheHits + aiCostStats.localFreeCalls + aiCostStats.offlinePlaybookCalls,
      },
      hostOs: process.platform,
      hostArch: process.arch,
    });
  });

  app.get('/api/ai/cost-profile', async (_req, res) => {
    const llamaCppUrl = getLoopbackLlamaUrl();
    const ollamaUrl = getLoopbackOllamaUrl();
    const [localLlamaOnline, ollamaProbe] = await Promise.all([
      probeLlamaCpp(llamaCppUrl),
      probeOllama(ollamaUrl),
    ]);
    const cacheHits =
      assistantResponseCache.hits + convertResponseCache.hits + interactionResponseCache.hits;
    const cacheEntries =
      assistantResponseCache.size + convertResponseCache.size + interactionResponseCache.size;
    res.status(200).json({
      ok: true,
      policy: 'zero-cost-local-first',
      localEngines: {
        llamaCpp: { url: llamaCppUrl, online: localLlamaOnline },
        ollama: {
          url: ollamaUrl,
          online: ollamaProbe.online,
          model: ollamaProbe.model,
          models: ollamaProbe.models,
          defaultSpecialists: DEFAULT_GOTCHI_OLLAMA_MODELS,
        },
        builtInPlaybooks: { available: true, companions: ALL_SIX_GOTCHI_IDS.length, costUsd: 0 },
      },
      cloudFallback: {
        model: ZERO_COST_CLOUD_MODEL,
        thinkingMode: 'minimal',
        assistantMaxOutputTokens: ZERO_COST_ASSISTANT_MAX_OUTPUT_TOKENS,
        convertMaxOutputTokens: ZERO_COST_CONVERT_MAX_OUTPUT_TOKENS,
        configured: Boolean(getGeminiClient()),
      },
      tiers: AI_BRAIN_TIER_SPECS,
      telemetry: {
        cacheEntries,
        cacheMaxEntries: assistantResponseCache.maxSize * 3,
        cacheHits,
        localFreeCalls: aiCostStats.localFreeCalls,
        offlinePlaybookCalls: aiCostStats.offlinePlaybookCalls,
        cloudCalls: aiCostStats.cloudCalls,
        estimatedCloudCallsAvoided:
          cacheHits + aiCostStats.localFreeCalls + aiCostStats.offlinePlaybookCalls,
      },
    });
  });

  // Dual-Model Standby Vault inventory (merges live USB Python router vault when :4000 is running)
  app.get('/api/router/models', async (_req, res) => {
    const llamaCppUrl = getLoopbackLlamaUrl();
    const hybridRouterUrl = getLoopbackRouterUrl();
    const [localLlamaOnline, routerOnline] = await Promise.all([
      probeLlamaCpp(llamaCppUrl),
      probePythonRouter(hybridRouterUrl),
    ]);

    if (routerOnline) {
      try {
        const r = await fetch(`${hybridRouterUrl}/models`, { signal: AbortSignal.timeout(1500) });
        if (r.ok && (r.headers.get('content-type') || '').includes('application/json')) {
          const data = (await r.json()) as Record<string, unknown>;
          return res.json({
            ok: true,
            source: 'usb-python-router',
            usbPythonRouterOnline: true,
            localLlamaOnline,
            ...data,
          });
        }
      } catch {
        // Fall through to direct disk scan
      }
    }

    const vault = scanLocalStandbyModels(localLlamaOnline);
    return res.json({
      ok: true,
      source: 'host-vault-scan',
      usbPythonRouterOnline: false,
      localLlamaOnline,
      ...vault,
    });
  });

  // Wake a standby model slot (edge-4b or gpu-14b) via loopback USB Python router (:4000)
  app.post('/api/router/models/wake', async (req, res) => {
    const slotId = String(req.body?.slotId || '');
    if (slotId !== 'edge-4b' && slotId !== 'gpu-14b') {
      return res.status(400).json({ error: 'Invalid slotId. Use "edge-4b" or "gpu-14b".' });
    }
    const hybridRouterUrl = getLoopbackRouterUrl();
    const routerOnline = await probePythonRouter(hybridRouterUrl);
    if (!routerOnline) {
      return res.status(503).json({
        error: `Start platypi_router.py on your USB drive (python platypi_router.py) to hot-wake "${slotId}" from standby, or run ${
          slotId === 'edge-4b' ? 'launch_pi5.sh' : 'launch_win.bat'
        }.`,
      });
    }
    try {
      const r = await fetch(`${hybridRouterUrl}/models/wake`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slotId }),
        signal: AbortSignal.timeout(12000),
      });
      const data = await r.json();
      return res.status(r.status).json(data);
    } catch {
      return res.status(502).json({ error: 'Could not communicate with local USB router on :4000.' });
    }
  });

  // Return active local llama-server to 0 MB RAM standby via loopback USB Python router (:4000)
  app.post('/api/router/models/sleep', async (_req, res) => {
    const hybridRouterUrl = getLoopbackRouterUrl();
    const routerOnline = await probePythonRouter(hybridRouterUrl);
    if (!routerOnline) {
      return res.status(503).json({ error: 'USB Python router (:4000) is not running.' });
    }
    try {
      const r = await fetch(`${hybridRouterUrl}/models/sleep`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(5000),
      });
      const data = await r.json();
      return res.status(r.status).json(data);
    } catch {
      return res.status(502).json({ error: 'Could not reach local USB router on :4000.' });
    }
  });

  // Live Local LLM Test Bench: run a real inference benchmark directly against local llama.cpp (:8080)
  const handleRouterTestModel = async (req: express.Request, res: express.Response) => {
    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const profileId = String(req.body?.profileId || 'gemma4-e4b');
    const companion = typeof req.body?.companion === 'string' ? req.body.companion : 'platygotchi';
    const autoWake = Boolean(req.body?.autoWake);

    if (!rawPrompt) {
      return res.status(400).json({ ok: false, error: 'Enter a defensive test prompt before running the benchmark.' });
    }
    if (rawPrompt.length > 2000) {
      return res.status(400).json({ ok: false, error: 'Test prompt must be 2,000 characters or fewer.' });
    }
    if (containsRestrictedOffensiveIntent(rawPrompt) || scanScriptSafety(rawPrompt).length > 0) {
      return res.status(400).json({
        ok: false,
        blocked: true,
        error: 'PlatyPi blocks offensive or destructive prompts in the local model test bench.',
      });
    }

    const profile =
      LOCAL_MODEL_TEST_PROFILES.find((p) => p.id === profileId) ?? LOCAL_MODEL_TEST_PROFILES[0];
    const llamaUrl = getLoopbackLlamaUrl();
    const ollamaUrl = getLoopbackOllamaUrl();
    const routerUrl = getLoopbackRouterUrl();

    const companionActorId: GotchiActorId = (
      companion in DEFAULT_GOTCHI_OLLAMA_MODELS ? companion : 'platygotchi'
    ) as GotchiActorId;
    const ollamaOverrides = normalizeGotchiOllamaOverrides(req.body?.ollamaModelOverrides);
    const preferOllamaBench = Boolean(req.body?.useOllama);

    const [initialLlamaOnline, ollamaProbe] = await Promise.all([
      probeLlamaCpp(llamaUrl),
      probeOllama(ollamaUrl),
    ]);
    let localLlamaOnline = initialLlamaOnline;
    let wokeSlotNote = '';

    if (!localLlamaOnline && autoWake && !preferOllamaBench) {
      const routerOnline = await probePythonRouter(routerUrl);
      if (routerOnline) {
        try {
          const wakeResp = await fetch(`${routerUrl}/models/wake`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slotId: profile.slotId }),
            signal: AbortSignal.timeout(12000),
          });
          const wakeData = (await wakeResp.json()) as { ok?: boolean; message?: string };
          if (wakeData?.message) wokeSlotNote = wakeData.message;
          localLlamaOnline = await probeLlamaCpp(llamaUrl);
        } catch {
          // Continue to offline diagnostic response
        }
      }
    }

    const ollamaResolution = resolveGotchiOllamaModel(
      companionActorId,
      ollamaProbe.models,
      ollamaOverrides
    );
    const useOllamaBench = Boolean(
      ollamaProbe.online &&
        ollamaResolution.selectedModel &&
        (preferOllamaBench || !localLlamaOnline)
    );

    if (!localLlamaOnline && !useOllamaBench) {
      return res.status(200).json({
        ok: false,
        localOffline: true,
        endpoint: llamaUrl,
        profileId: profile.id,
        expectedModel: profile.label,
        expectedFilename: profile.filename,
        wokeSlotNote,
        message:
          `Local llama-server is currently offline on ${llamaUrl} (and Ollama ${ollamaUrl} has no pulled specialist yet). Start ${profile.label} locally or run "${ollamaResolution.pullCommand}", then click Run Live Model Test again — zero cloud coins used.`,
        winLaunchCmd: profile.winLaunchCmd,
        linuxLaunchCmd: profile.linuxLaunchCmd,
      });
    }

    // Query /v1/models to identify the actual GGUF currently loaded in llama.cpp (or use resolved Ollama specialist)
    let loadedModelId = useOllamaBench && ollamaResolution.selectedModel
      ? ollamaResolution.selectedModel
      : profile.filename;
    const activeEndpoint = useOllamaBench ? ollamaUrl : llamaUrl;

    if (!useOllamaBench) {
      try {
        const modelsResp = await fetch(`${llamaUrl}/v1/models`, {
          method: 'GET',
          signal: AbortSignal.timeout(2000),
        });
        if (modelsResp.ok) {
          const modelsJson = (await modelsResp.json()) as { data?: Array<{ id?: string }> };
          const firstId = modelsJson?.data?.[0]?.id;
          if (typeof firstId === 'string' && firstId.trim()) {
            loadedModelId = firstId.trim();
          }
        }
      } catch {
        // Fall back to expected profile filename
      }
    }

    const persona = COMPANION_PERSONAS[companionActorId] ?? COMPANION_PERSONAS.platygotchi;
    const startedAt = Date.now();
    try {
      const completionResp = await fetch(`${activeEndpoint}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: loadedModelId,
          messages: [
            {
              role: 'system',
              content: `${persona} Answer concisely for a strictly defensive, educational security workspace. Keep replies crisp and practical.`,
            },
            { role: 'user', content: rawPrompt },
          ],
          temperature: 0.2,
          max_tokens: 512,
        }),
        signal: AbortSignal.timeout(45000),
      });

      const latencyMs = Date.now() - startedAt;
      if (!completionResp.ok) {
        return res.status(200).json({
          ok: false,
          localOffline: false,
          endpoint: activeEndpoint,
          loadedModelId,
          latencyMs,
          message: `Local server on ${activeEndpoint} returned HTTP ${completionResp.status}. Verify the model finished loading into RAM/VRAM.`,
        });
      }

      const data = (await completionResp.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
        timings?: { predicted_per_second?: number };
      };

      const output = String(data.choices?.[0]?.message?.content ?? '').trim();
      const completionTokens = Number(data.usage?.completion_tokens ?? 0);
      const promptTokens = Number(data.usage?.prompt_tokens ?? 0);
      const nativeTps =
        typeof data.timings?.predicted_per_second === 'number' && data.timings.predicted_per_second > 0
          ? Number(data.timings.predicted_per_second.toFixed(1))
          : null;
      const tokensPerSec = nativeTps ?? computeTokensPerSecond(completionTokens, latencyMs);

      return res.status(200).json({
        ok: true,
        localOffline: false,
        endpoint: activeEndpoint,
        profileId: profile.id,
        loadedModelId: data.model || loadedModelId,
        latencyMs,
        promptTokens,
        completionTokens,
        tokensPerSec,
        wokeSlotNote,
        output: output || '(Model returned an empty completion.)',
      });
    } catch (err: unknown) {
      const latencyMs = Date.now() - startedAt;
      const msg = err instanceof Error ? err.message : 'Request timed out.';
      return res.status(200).json({
        ok: false,
        localOffline: false,
        endpoint: llamaUrl,
        loadedModelId,
        latencyMs,
        message: `Local inference request failed on ${llamaUrl}: ${msg}`,
      });
    }
  };
  app.post('/api/router/test-model', handleRouterTestModel);
  app.post('/api/router/test-local', handleRouterTestModel);

  // Download standalone USB Hybrid Router scripts, Pi 5 / Windows GPU launchers, AI model loaders, Wireshark installers, or /bin/win-x64 guide
  app.get('/api/router/download', (req, res) => {
    const fileParam = String(req.query.file || 'python').trim().toLowerCase();

    if (fileParam === 'litellm' || fileParam === 'litellm_config.yaml') {
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(LITELLM_CONFIG_YAML, 'utf8'),
        'litellm_config.yaml',
        'text/yaml; charset=utf-8'
      );
    }

    if (fileParam === 'pi5' || fileParam === 'launch_pi5.sh') {
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(LAUNCH_PI5_SH, 'utf8'),
        'launch_pi5.sh',
        'text/x-shellscript; charset=utf-8'
      );
    }

    if (fileParam === 'win' || fileParam === 'launch_win.bat') {
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(toWindowsCrlf(LAUNCH_WIN_BAT), 'utf8'),
        'launch_win.bat',
        'application/octet-stream'
      );
    }

    if (fileParam === 'install-win' || fileParam === 'install_models_win.bat') {
      const gpuTier: GpuModelTierId = String(req.query.gpuTier || '').toLowerCase() === '14b' ? '14b' : '27b';
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(toWindowsCrlf(buildInstallModelsWinBat(gpuTier)), 'utf8'),
        'install_models_win.bat',
        'application/octet-stream'
      );
    }

    if (fileParam === 'install-pi5' || fileParam === 'install_models_pi5.sh') {
      const gpuTier: GpuModelTierId = String(req.query.gpuTier || '').toLowerCase() === '14b' ? '14b' : '27b';
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(buildInstallModelsPi5Sh(gpuTier), 'utf8'),
        'install_models_pi5.sh',
        'text/x-shellscript; charset=utf-8'
      );
    }

    if (fileParam === 'download-ai-win' || fileParam === 'download-ai-models.bat') {
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(toWindowsCrlf(DOWNLOAD_AI_MODELS_WIN_BAT), 'utf8'),
        'Download-AI-Models.bat',
        'application/octet-stream'
      );
    }

    if (fileParam === 'download-ai-sh' || fileParam === 'download-ai-models.sh') {
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(DOWNLOAD_AI_MODELS_SH, 'utf8'),
        'Download-AI-Models.sh',
        'text/x-shellscript; charset=utf-8'
      );
    }

    if (fileParam === 'download-ai-macos' || fileParam === 'download-ai-models-macos.command') {
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(DOWNLOAD_AI_MODELS_SH, 'utf8'),
        'Download-AI-Models-macOS.command',
        'text/x-shellscript; charset=utf-8'
      );
    }

    if (fileParam === 'wireshark-win' || fileParam === 'install_wireshark_npcap_win.bat') {
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(toWindowsCrlf(INSTALL_WIRESHARK_NPCAP_WIN_BAT), 'utf8'),
        'install_wireshark_npcap_win.bat',
        'application/octet-stream'
      );
    }

    if (fileParam === 'wireshark-pi5' || fileParam === 'install_wireshark_pi5.sh') {
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(INSTALL_WIRESHARK_PI5_SH, 'utf8'),
        'install_wireshark_pi5.sh',
        'text/x-shellscript; charset=utf-8'
      );
    }

    if (fileParam === 'bins' || fileParam === 'readme-portable-bins.txt') {
      return sendSmallAttachmentOrMeta(
        req,
        res,
        Buffer.from(toWindowsCrlf(WIN_X64_PORTABLE_BINS_TXT), 'utf8'),
        'README-PORTABLE-BINS.txt',
        'text/plain; charset=utf-8'
      );
    }

    if (fileParam !== 'python' && fileParam !== 'platypi_router.py') {
      return res.status(400).json({
        error:
          'Unknown file parameter. Use python, litellm, pi5, win, install-win, install-pi5, download-ai-win, download-ai-sh, download-ai-macos, wireshark-win, wireshark-pi5, or bins.',
      });
    }

    const pyPath = path.resolve(__dirname, 'platypi_router.py');
    if (!pyPath.startsWith(__dirname + path.sep) || !fs.existsSync(pyPath)) {
      return res.status(404).json({ error: 'USB Python router script not found.' });
    }
    return sendSmallAttachmentOrMeta(
      req,
      res,
      fs.readFileSync(pyPath),
      'platypi_router.py',
      'text/x-python; charset=utf-8'
    );
  });

  // ---------------------------------------------------------------------------
  // Big Model AI Monthly Coin Quota & Urban Poacher Tech Token Store
  // ---------------------------------------------------------------------------
  const RUNTIME_DIR = path.resolve(__dirname, '.platypi_runtime');
  const WALLET_FILE = path.resolve(RUNTIME_DIR, 'urban_poacher_wallet.json');
  const LEDGER_KEY_FILE = path.resolve(RUNTIME_DIR, 'urban_poacher_ledger_key.txt');
  const ADMIN_TOKEN_SECRET =
    process.env.URBAN_POACHER_TOKEN_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

  function loadOrCreateLedgerSigningKey(): string {
    const envKey = process.env.URBAN_POACHER_LEDGER_SIGNING_KEY?.trim();
    if (envKey && envKey.length >= 16) return envKey;
    try {
      if (LEDGER_KEY_FILE.startsWith(RUNTIME_DIR + path.sep) && fs.existsSync(LEDGER_KEY_FILE)) {
        const stored = fs.readFileSync(LEDGER_KEY_FILE, 'utf8').trim();
        if (stored.length >= 32) return stored;
      }
      const fresh = crypto.randomBytes(32).toString('hex');
      if (!fs.existsSync(RUNTIME_DIR)) {
        fs.mkdirSync(RUNTIME_DIR, { recursive: true });
      }
      if (LEDGER_KEY_FILE.startsWith(RUNTIME_DIR + path.sep)) {
        fs.writeFileSync(LEDGER_KEY_FILE, fresh, { encoding: 'utf8', mode: 0o600 });
      }
      return fresh;
    } catch {
      return crypto.randomBytes(32).toString('hex');
    }
  }

  const LEDGER_SIGNING_KEY = loadOrCreateLedgerSigningKey();

  interface StoredHardwareOrder {
    id: string;
    receiptId: string;
    createdAt: string;
    sku: string;
    title: string;
    variantLabel: string;
    quantity: number;
    paymentCurrency: 'usd' | 'upc';
    paymentMethodLabel: string;
    totalUsdCents: number;
    totalUsdFormatted: string;
    totalUpc: number;
    shippingName: string;
    shippingCityState: string;
    status: string;
  }

  interface StoredUrbanPoacherLedger extends AiWalletBalanceState {
    aiBigBrainUsdPerToken: number;
    bigBrainAutoPayEnabled: boolean;
    ytdCashOutUsdCents: number;
    checkoutUrlOverride: string;
    contactEmailOverride: string;
    adminPasswordSalt: string;
    adminPasswordHash: string;
    vouchers: VoucherRecord[];
    orders: TokenOrderRequest[];
    hardwareOrders: StoredHardwareOrder[];
    bigBrainBills: BigBrainBillRecord[];
    recentUsage: AiUsageEventSummary[];
    poacherLedger: PoacherLedgerEntry[];
  }

  function loadWalletLedger(): StoredUrbanPoacherLedger {
    const syncedFree = syncFreeMonthlyTokensWithBigBrainAllowance(
      process.env.URBAN_POACHER_FREE_BIG_BRAIN_USAGE ||
        process.env.URBAN_POACHER_FREE_COINS ||
        DEFAULT_MONTHLY_FREE_BIG_BRAIN_USAGE
    );
    const envUsdPerToken = normalizeAiBigBrainUsdPerToken(
      process.env.URBAN_POACHER_AI_BIG_BRAIN_USD_PER_TOKEN || DEFAULT_AI_BIG_BRAIN_USD_PER_TOKEN
    );
    const monthNow = getCurrentMonthKey();
    const fallback: StoredUrbanPoacherLedger = {
      monthKey: monthNow,
      monthlyFreeLimit: syncedFree.monthlyFreeLimit,
      freeCoinsUsedThisMonth: 0,
      purchasedTokens: 0,
      aiBigBrainUsdPerToken: envUsdPerToken,
      bigBrainAutoPayEnabled: true,
      ytdCashOutUsdCents: 0,
      checkoutUrlOverride: '',
      contactEmailOverride: '',
      adminPasswordSalt: '',
      adminPasswordHash: '',
      vouchers: [],
      orders: [],
      hardwareOrders: [],
      bigBrainBills: [],
      recentUsage: [],
      poacherLedger: [],
    };

    try {
      if (WALLET_FILE.startsWith(RUNTIME_DIR + path.sep) && fs.existsSync(WALLET_FILE)) {
        const raw = fs.readFileSync(WALLET_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<StoredUrbanPoacherLedger>;
        const rolled = rolloverWalletMonth(
          {
            monthKey: typeof parsed.monthKey === 'string' ? parsed.monthKey : monthNow,
            monthlyFreeLimit:
              typeof parsed.monthlyFreeLimit === 'number'
                ? syncFreeMonthlyTokensWithBigBrainAllowance(parsed.monthlyFreeLimit).monthlyFreeLimit
                : syncedFree.monthlyFreeLimit,
            freeCoinsUsedThisMonth:
              typeof parsed.freeCoinsUsedThisMonth === 'number' ? parsed.freeCoinsUsedThisMonth : 0,
            purchasedTokens:
              typeof parsed.purchasedTokens === 'number' ? parsed.purchasedTokens : 0,
          },
          monthNow
        );
        return {
          ...rolled,
          aiBigBrainUsdPerToken:
            typeof parsed.aiBigBrainUsdPerToken === 'number'
              ? normalizeAiBigBrainUsdPerToken(parsed.aiBigBrainUsdPerToken)
              : envUsdPerToken,
          bigBrainAutoPayEnabled:
            typeof parsed.bigBrainAutoPayEnabled === 'boolean' ? parsed.bigBrainAutoPayEnabled : true,
          ytdCashOutUsdCents:
            typeof parsed.ytdCashOutUsdCents === 'number' && parsed.ytdCashOutUsdCents >= 0
              ? Math.floor(parsed.ytdCashOutUsdCents)
              : 0,
          checkoutUrlOverride:
            typeof parsed.checkoutUrlOverride === 'string' ? parsed.checkoutUrlOverride : '',
          contactEmailOverride:
            typeof parsed.contactEmailOverride === 'string' ? parsed.contactEmailOverride : '',
          adminPasswordSalt:
            typeof parsed.adminPasswordSalt === 'string' ? parsed.adminPasswordSalt : '',
          adminPasswordHash:
            typeof parsed.adminPasswordHash === 'string' ? parsed.adminPasswordHash : '',
          vouchers: Array.isArray(parsed.vouchers) ? parsed.vouchers : [],
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
          hardwareOrders: Array.isArray(parsed.hardwareOrders) ? parsed.hardwareOrders.slice(0, 60) : [],
          bigBrainBills: Array.isArray(parsed.bigBrainBills) ? parsed.bigBrainBills.slice(0, 80) : [],
          recentUsage: Array.isArray(parsed.recentUsage) ? parsed.recentUsage.slice(0, 15) : [],
          poacherLedger: Array.isArray(parsed.poacherLedger) ? parsed.poacherLedger : [],
        };
      }
    } catch {
      // Recover cleanly with fresh ledger
    }
    return fallback;
  }

  let walletLedger: StoredUrbanPoacherLedger = loadWalletLedger();

  function getLiveAiBigBrainRate(): LiveAiBigBrainRate {
    return buildLiveAiBigBrainRate(walletLedger.aiBigBrainUsdPerToken, {
      source: 'AI Big Brain Live Compute Parity Oracle',
    });
  }

  function saveWalletLedger(next: StoredUrbanPoacherLedger): StoredUrbanPoacherLedger {
    const rolled = rolloverWalletMonth(next, getCurrentMonthKey());
    walletLedger = rolled;
    try {
      if (!fs.existsSync(RUNTIME_DIR)) {
        fs.mkdirSync(RUNTIME_DIR, { recursive: true });
      }
      if (WALLET_FILE.startsWith(RUNTIME_DIR + path.sep)) {
        fs.writeFileSync(WALLET_FILE, JSON.stringify(rolled, null, 2), 'utf8');
      }
    } catch {
      // Non-fatal in read-only filesystem
    }
    return rolled;
  }

  function appendSealedPoacherReceipt(
    baseLedger: StoredUrbanPoacherLedger,
    input: PoacherLedgerEntryInput
  ): { nextLedger: StoredUrbanPoacherLedger; receipt: PoacherLedgerEntry } {
    const { nextChain, entry } = appendLedgerEntry(
      baseLedger.poacherLedger,
      input,
      LEDGER_SIGNING_KEY
    );
    return {
      nextLedger: {
        ...baseLedger,
        poacherLedger: nextChain,
      },
      receipt: entry,
    };
  }

  function buildPublicLedgerSnapshot() {
    const chain = walletLedger.poacherLedger;
    const chainIntegrity = verifyLedgerChain(chain, LEDGER_SIGNING_KEY);
    const summary = summarizeLedgerTotals(chain);
    const entries = [...chain]
      .reverse()
      .slice(0, 120)
      .map((entry) => {
        const resolved = resolveEffectiveEscrowStatus(chain, entry.receiptId);
        return {
          ...entry,
          effectiveEscrowStatus: resolved.status ?? entry.escrowStatus,
          linkedUpdateCount: resolved.linkedUpdates.length,
        };
      });
    return {
      exchangeRate: {
        coinsPerUsd: POACHER_COINS_PER_USD,
        label: `${POACHER_COINS_PER_USD} UPC = $1.00 USD`,
      },
      agents: POACHER_COIN_AGENTS,
      chainIntegrity,
      summary,
      entries,
    };
  }

  function hashScryptPasscode(passcode: string, saltHex: string): string {
    return crypto.scryptSync(passcode, saltHex, 64).toString('hex');
  }

  function verifyAdminPasscode(passcode: string, ledger: StoredUrbanPoacherLedger): boolean {
    const envPasscode = (process.env.URBAN_POACHER_ADMIN_PASSCODE ?? '').trim();
    if (envPasscode) {
      const a = crypto.createHash('sha256').update(passcode).digest();
      const b = crypto.createHash('sha256').update(envPasscode).digest();
      return crypto.timingSafeEqual(a, b);
    }
    if (!ledger.adminPasswordSalt || !ledger.adminPasswordHash) return false;
    const computed = hashScryptPasscode(passcode, ledger.adminPasswordSalt);
    const bufA = Buffer.from(computed, 'hex');
    const bufB = Buffer.from(ledger.adminPasswordHash, 'hex');
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
  }

  function signAdminBearerToken(): string {
    const payload = Buffer.from(
      JSON.stringify({ role: 'urban-poacher-owner', exp: Date.now() + 8 * 3600_000 }),
      'utf8'
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyAdminBearerHeader(authHeader: string | undefined): boolean {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
    const token = authHeader.slice(7).trim();
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [payload, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', ADMIN_TOKEN_SECRET)
      .update(payload)
      .digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return false;
    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        role?: string;
        exp?: number;
      };
      return (
        decoded.role === 'urban-poacher-owner' &&
        typeof decoded.exp === 'number' &&
        decoded.exp > Date.now()
      );
    } catch {
      return false;
    }
  }

  function buildPublicWalletSnapshot(): PublicAiWalletSnapshot {
    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const syncedFree = syncFreeMonthlyTokensWithBigBrainAllowance(walletLedger.monthlyFreeLimit);
    const freeRemaining = Math.max(
      0,
      syncedFree.monthlyFreeLimit - walletLedger.freeCoinsUsedThisMonth
    );
    const envCheckout = sanitizeCheckoutUrl(process.env.URBAN_POACHER_CHECKOUT_URL ?? '');
    const customCheckout = sanitizeCheckoutUrl(walletLedger.checkoutUrlOverride);
    const effectiveCheckoutUrl = customCheckout.url || envCheckout.url || '';
    const effectiveContactEmail =
      sanitizeEmailAddress(walletLedger.contactEmailOverride) ||
      sanitizeEmailAddress(process.env.URBAN_POACHER_CONTACT_EMAIL) ||
      '';
    const envPasscodeSet = Boolean((process.env.URBAN_POACHER_ADMIN_PASSCODE ?? '').trim());
    const adminClaimed = Boolean(walletLedger.adminPasswordHash);

    return {
      monthKey: walletLedger.monthKey,
      monthlyFreeLimit: syncedFree.monthlyFreeLimit,
      monthlyFreeBigBrainAllowed: syncedFree.monthlyFreeBigBrainAllowed,
      freeCoinsUsedThisMonth: walletLedger.freeCoinsUsedThisMonth,
      freeBigBrainUsedThisMonth: walletLedger.freeCoinsUsedThisMonth,
      freeCoinsRemaining: freeRemaining,
      freeBigBrainRemaining: freeRemaining,
      freeMonthlySyncLabel: syncedFree.syncLabel,
      purchasedTokens: walletLedger.purchasedTokens,
      totalSpendableCoins: freeRemaining + walletLedger.purchasedTokens,
      standardCloudCost: STANDARD_CLOUD_AI_COIN_COST,
      heavyCloudCost: HEAVY_CLOUD_AI_COIN_COST,
      vendorName: 'Urban Poacher Tech',
      contactEmail: effectiveContactEmail,
      checkoutUrl: effectiveCheckoutUrl,
      adminEnvLocked: envPasscodeSet,
      adminClaimed: envPasscodeSet || adminClaimed,
      packs: URBAN_POACHER_TOKEN_PACKS,
      recentUsage: walletLedger.recentUsage.slice(0, 8),
    };
  }

  function generateVoucherCodeString(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const chunk = () => {
      const bytes = crypto.randomBytes(4);
      let out = '';
      for (let i = 0; i < 4; i++) {
        out += alphabet[bytes[i] % alphabet.length];
      }
      return out;
    };
    return `UPT-${chunk()}-${chunk()}-${chunk()}`;
  }

  app.get('/api/ai-wallet', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      wallet: buildPublicWalletSnapshot(),
      liveRate: getLiveAiBigBrainRate(),
      ytdCashOutUsdCents: walletLedger.ytdCashOutUsdCents,
      bigBrainAutoPayEnabled: walletLedger.bigBrainAutoPayEnabled,
      bigBrainBills: walletLedger.bigBrainBills.slice(0, 40),
      hardwareOrders: walletLedger.hardwareOrders.slice(0, 25),
    });
  });

  app.get('/api/ai-wallet/rate', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const wallet = buildPublicWalletSnapshot();
    return res.json({
      ok: true,
      liveRate: getLiveAiBigBrainRate(),
      monthlyFreeBigBrainAllowed: wallet.monthlyFreeBigBrainAllowed ?? wallet.monthlyFreeLimit,
      freeMonthlyTokens: wallet.monthlyFreeLimit,
      freeMonthlySyncLabel: wallet.freeMonthlySyncLabel,
      legalPillarsCount: URBAN_POACHER_LEGAL_PILLARS.length,
    });
  });

  app.post('/api/ai-wallet/redeem', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = redeemVoucherFromList(walletLedger.vouchers, req.body?.code);
    if (!result.ok) {
      return res.status(400).json({ error: result.error, wallet: buildPublicWalletSnapshot() });
    }
    const usdEq = quotePoacherCoinsToUsd(result.tokensAdded);
    const { nextLedger, receipt } = appendSealedPoacherReceipt(
      {
        ...walletLedger,
        purchasedTokens: walletLedger.purchasedTokens + result.tokensAdded,
        vouchers: result.nextVouchers,
      },
      {
        txType: 'voucher-redeem',
        agentId: 'upc-usd-exchange-agent',
        fromParty: 'Urban Poacher Treasury',
        toParty: 'Operator Wallet',
        usdCents: usdEq.usdCents,
        poacherCoins: result.tokensAdded,
        coinDirection: 'credit',
        goodsCategory: 'poacher-coins',
        goodsDescription: `Redeemed Urban Poacher Voucher (${result.tokensAdded} UPC · ${result.matchedVoucher?.packId ?? 'custom'})`,
        escrowStatus: 'verified-settled',
        externalPaymentRef: result.matchedVoucher?.code ?? '',
      }
    );
    saveWalletLedger(nextLedger);
    return res.json({
      ok: true,
      tokensAdded: result.tokensAdded,
      receipt,
      ledger: buildPublicLedgerSnapshot(),
      message: `Redeemed ${result.tokensAdded} Urban Poacher Coins (${result.matchedVoucher?.code}) · Sealed Receipt ${receipt.receiptId}.`,
      wallet: buildPublicWalletSnapshot(),
    });
  });

  app.post('/api/ai-wallet/order-request', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const packId = String(req.body?.packId ?? '');
    const pack = URBAN_POACHER_TOKEN_PACKS.find((p) => p.id === packId);
    if (!pack) {
      return res.status(400).json({ error: 'Select a valid Urban Poacher Coin pack.' });
    }
    const customerEmail = sanitizeEmailAddress(req.body?.customerEmail);
    const customerNote =
      typeof req.body?.customerNote === 'string'
        ? req.body.customerNote.trim().replace(/[\r\n]+/g, ' ').slice(0, 180)
        : '';
    const order: TokenOrderRequest = {
      id: `UP-ORD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      packId: pack.id,
      packName: pack.name,
      tokens: pack.tokens,
      priceUsd: pack.priceUsd,
      priceAud: pack.priceAud,
      customerEmail,
      customerNote,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };
    const { nextLedger, receipt } = appendSealedPoacherReceipt(
      {
        ...walletLedger,
        orders: [order, ...walletLedger.orders].slice(0, 50),
      },
      {
        txType: 'usd-to-coins',
        agentId: 'upc-usd-exchange-agent',
        fromParty: customerEmail || 'USD Buyer (Escrow)',
        toParty: 'Urban Poacher Treasury',
        usdCents: Math.round(pack.priceUsd * 100),
        poacherCoins: pack.tokens,
        coinDirection: 'escrow-hold',
        goodsCategory: 'poacher-coins',
        goodsDescription: `${pack.name} (${pack.tokens.toLocaleString()} Poacher Coins)${customerNote ? ` — ${customerNote}` : ''}`,
        escrowStatus: 'pending-settlement',
        externalPaymentRef: order.id,
      }
    );
    saveWalletLedger(nextLedger);
    const wallet = buildPublicWalletSnapshot();
    return res.json({
      ok: true,
      order,
      receipt,
      ledger: buildPublicLedgerSnapshot(),
      wallet,
      message: wallet.checkoutUrl
        ? `Order ${order.id} sealed (Receipt ${receipt.receiptId}). Complete $${pack.priceUsd.toFixed(2)} USD payment via Urban Poacher checkout, then await escrow settlement or redeem your UPT voucher.`
        : `Order ${order.id} sealed for ${pack.name} (${pack.tokens.toLocaleString()} Poacher Coins · $${pack.priceUsd.toFixed(2)} USD). 3rd-Party Receipt: ${receipt.receiptId}.`,
    });
  });

  // ---------------------------------------------------------------------------
  // Urban Poacher Coin AI Agents: USD <-> Coins, Send/Receive AI & Goods,
  // and 3rd-Party Verifiable Receipt & Hash-Chained Ledger APIs
  // ---------------------------------------------------------------------------

  app.get('/api/ai-wallet/ledger', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      wallet: buildPublicWalletSnapshot(),
      ...buildPublicLedgerSnapshot(),
    });
  });

  app.post('/api/ai-wallet/usd-exchange', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const liveRate = getLiveAiBigBrainRate();
    const packId = typeof req.body?.packId === 'string' ? req.body.packId.trim() : '';
    const matchedPack = packId
      ? URBAN_POACHER_TOKEN_PACKS.find((p) => p.id === packId)
      : undefined;

    let usdCents = 0;
    let poacherCoins = 0;
    let defaultGoods = '';

    if (matchedPack) {
      poacherCoins = matchedPack.tokens;
      usdCents = upcToUsdCentsAtRate(poacherCoins, liveRate);
      defaultGoods = `${matchedPack.name} (${poacherCoins.toLocaleString()} Urban Poacher Tokens @ ${liveRate.rateFormatted})`;
    } else {
      const quote = quoteUsdToPoacherCoins(req.body?.usdAmount);
      if (!quote.valid) {
        return res.status(400).json({ error: quote.error || 'Invalid US Dollar exchange amount.' });
      }
      usdCents = quote.usdCents;
      poacherCoins = usdCentsToUpcAtRate(usdCents, liveRate);
      defaultGoods = `${poacherCoins.toLocaleString()} Urban Poacher Tokens (${formatUsdFromCents(usdCents)} @ ${liveRate.rateFormatted})`;
    }

    const paymentMethodRaw = String(req.body?.paymentMethod ?? 'card-checkout') as EasyPurchaseMethodId;
    const paymentMethodObj =
      EASY_PURCHASE_METHODS.find((m) => m.id === paymentMethodRaw) ?? EASY_PURCHASE_METHODS[0];
    const instantSettle = req.body?.instantSettle !== false;

    const buyerName = sanitizeLedgerText(
      req.body?.buyerName || sanitizeEmailAddress(req.body?.buyerEmail) || 'Operator Checkout',
      80,
      'Operator Checkout'
    );
    const goodsCategoryRaw = String(req.body?.goodsCategory ?? 'poacher-coins');
    const allowedCategories: PoacherGoodsCategory[] = [
      'poacher-coins',
      'ai-compute',
      'hardware-good',
      'digital-good',
    ];
    const goodsCategory: PoacherGoodsCategory = allowedCategories.includes(
      goodsCategoryRaw as PoacherGoodsCategory
    )
      ? (goodsCategoryRaw as PoacherGoodsCategory)
      : 'poacher-coins';
    const goodsDescription = sanitizeLedgerText(
      req.body?.goodsDescription,
      180,
      `${defaultGoods} · ${paymentMethodObj.label}`
    );
    const paymentRef =
      sanitizeLedgerText(req.body?.externalPaymentRef, 80, '') ||
      `PAY-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const baseForReceipt: StoredUrbanPoacherLedger = instantSettle
      ? {
          ...walletLedger,
          purchasedTokens: walletLedger.purchasedTokens + poacherCoins,
        }
      : walletLedger;

    const { nextLedger, receipt } = appendSealedPoacherReceipt(baseForReceipt, {
      txType: 'usd-to-coins',
      agentId: 'upc-usd-exchange-agent',
      fromParty: buyerName,
      toParty: 'Urban Poacher Treasury (MintGate Agent)',
      usdCents,
      poacherCoins,
      coinDirection: instantSettle ? 'credit' : 'escrow-hold',
      goodsCategory,
      goodsDescription,
      escrowStatus: instantSettle ? 'verified-settled' : 'pending-settlement',
      externalPaymentRef: paymentRef,
    });
    saveWalletLedger(nextLedger);

    return res.json({
      ok: true,
      receipt,
      liveRate,
      wallet: buildPublicWalletSnapshot(),
      ledger: buildPublicLedgerSnapshot(),
      message: instantSettle
        ? `Credited ${poacherCoins.toLocaleString()} Urban Poacher Tokens (${formatUsdFromCents(usdCents)} via ${paymentMethodObj.label} at ${liveRate.rateFormatted}/token) · Receipt ${receipt.receiptId}.`
        : `MintGate USD Exchange Agent sealed ${receipt.usdFormatted} → ${poacherCoins.toLocaleString()} Poacher Coins in 3rd-party escrow (${receipt.receiptId}).`,
    });
  });

  app.post('/api/ai-wallet/cashout', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const liveRate = getLiveAiBigBrainRate();

    const payoutDestination = String(req.body?.payoutDestination ?? '').trim();
    if (containsSensitiveRawPaymentNumber(payoutDestination)) {
      return res.status(400).json({
        code: 'PCI_DSS_RAW_CARD_BLOCKED',
        error:
          'PCI-DSS v4.0 protection: raw credit/debit card numbers and bank routing numbers are never accepted. Use a tokenized payout alias, PayPal email, or @venmo handle.',
        wallet: buildPublicWalletSnapshot(),
      });
    }

    const evaluation = evaluateCashOutRequest({
      tokensRequested: Number(req.body?.tokens),
      redeemableBalanceTokens: walletLedger.purchasedTokens,
      payoutMethod: String(req.body?.payoutMethod ?? 'paypal-venmo-payout') as CashOutPayoutMethodId,
      payoutDestination,
      legalAttestationAccepted: Boolean(req.body?.legalAttestationAccepted),
      ytdRedeemedUsdCents: walletLedger.ytdCashOutUsdCents,
      rate: liveRate,
    });

    if (!evaluation.ok) {
      return res.status(400).json({
        error: evaluation.error,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    const holderName = sanitizeLedgerText(req.body?.holderName, 80, 'Urban Poacher Token Holder');
    const safeDestination = sanitizeLedgerText(payoutDestination, 120, 'tokenized-payout');
    const payoutRef = `CSH-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const updatedBase: StoredUrbanPoacherLedger = {
      ...walletLedger,
      purchasedTokens: evaluation.remainingRedeemableTokens,
      ytdCashOutUsdCents: walletLedger.ytdCashOutUsdCents + evaluation.usdCents,
    };

    const { nextLedger, receipt } = appendSealedPoacherReceipt(updatedBase, {
      txType: 'coins-to-usd-cashout',
      agentId: 'upc-usd-exchange-agent',
      fromParty: holderName,
      toParty: `USD Payout (${String(req.body?.payoutMethod)} · ${safeDestination})`,
      usdCents: evaluation.usdCents,
      poacherCoins: evaluation.tokensToRedeem,
      coinDirection: 'debit',
      goodsCategory: 'poacher-coins',
      goodsDescription: `Holder USD Cash-Out: ${evaluation.tokensToRedeem.toLocaleString()} UPC → ${evaluation.usdFormatted} @ ${liveRate.rateFormatted}/token (0% fee)`,
      escrowStatus: 'verified-settled',
      externalPaymentRef: payoutRef,
    });
    saveWalletLedger(nextLedger);

    return res.json({
      ok: true,
      receipt,
      liveRate,
      payoutReference: payoutRef,
      usdFormatted: evaluation.usdFormatted,
      irs1099Required: evaluation.irs1099Required,
      ytdCashOutUsdCents: walletLedger.ytdCashOutUsdCents,
      wallet: buildPublicWalletSnapshot(),
      ledger: buildPublicLedgerSnapshot(),
      message: `Cashed out ${evaluation.tokensToRedeem.toLocaleString()} UPC for ${evaluation.usdFormatted} USD (${payoutRef}) at live AI Big Brain parity.`,
    });
  });

  app.post('/api/ai-wallet/hardware-order', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const liveRate = getLiveAiBigBrainRate();

    const productId = String(req.body?.productId ?? '') as HardwareProductId;
    const variantId = typeof req.body?.variantId === 'string' ? req.body.variantId : undefined;
    const quantity = Number(req.body?.quantity ?? 1);
    const paymentCurrency: 'usd' | 'upc' = req.body?.paymentCurrency === 'upc' ? 'upc' : 'usd';

    const quoteRes = quoteHardwareOrder({ productId, variantId, quantity, rate: liveRate });
    if (!quoteRes.ok || !quoteRes.quote) {
      return res.status(400).json({ error: quoteRes.error || 'Invalid hardware order selection.' });
    }
    const quote = quoteRes.quote;

    const shippingName = sanitizeLedgerText(req.body?.shippingName, 80, '');
    const shippingCityState = sanitizeLedgerText(req.body?.shippingCityState, 120, '');
    if (shippingName.length < 2 || shippingCityState.length < 3) {
      return res.status(400).json({
        error: 'Enter recipient name and shipping destination (city/state/postal) to place a pre-flashed hardware order.',
      });
    }

    const paymentMethodRaw = String(req.body?.paymentMethod ?? 'card-checkout') as EasyPurchaseMethodId;
    const paymentMethodObj =
      EASY_PURCHASE_METHODS.find((m) => m.id === paymentMethodRaw) ?? EASY_PURCHASE_METHODS[0];
    const paymentMethodLabel =
      paymentCurrency === 'upc' ? 'Urban Poacher Tokens (UPC)' : paymentMethodObj.label;

    let updatedBase: StoredUrbanPoacherLedger = walletLedger;
    if (paymentCurrency === 'upc') {
      if (walletLedger.purchasedTokens < quote.equivalentUpc) {
        return res.status(402).json({
          code: 'INSUFFICIENT_UPC_FOR_HARDWARE',
          error: `Hardware order needs ${quote.equivalentUpc.toLocaleString()} purchased/received UPC (${quote.totalUsdFormatted}), but you have ${walletLedger.purchasedTokens.toLocaleString()} UPC available. Pay with USD or add more tokens first (zero overdraft).`,
          wallet: buildPublicWalletSnapshot(),
        });
      }
      updatedBase = {
        ...walletLedger,
        purchasedTokens: walletLedger.purchasedTokens - quote.equivalentUpc,
      };
    }

    const orderId = `HW-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const { nextLedger, receipt } = appendSealedPoacherReceipt(updatedBase, {
      txType: 'hardware-order',
      agentId: 'upc-escrow-auditor-agent',
      fromParty: shippingName,
      toParty: 'Urban Poacher Hardware Fulfillment',
      usdCents: quote.totalUsdCents,
      poacherCoins: quote.equivalentUpc,
      coinDirection: paymentCurrency === 'upc' ? 'debit' : 'neutral',
      goodsCategory: 'hardware-good',
      goodsDescription: `${quote.quantity}x ${quote.title} [${quote.variantLabel}] · ${quote.totalUsdFormatted} incl. S&H via ${paymentMethodLabel}`,
      escrowStatus: 'verified-settled',
      externalPaymentRef: orderId,
    });

    const newOrder: StoredHardwareOrder = {
      id: orderId,
      receiptId: receipt.receiptId,
      createdAt: new Date().toISOString(),
      sku: quote.sku,
      title: quote.title,
      variantLabel: quote.variantLabel,
      quantity: quote.quantity,
      paymentCurrency,
      paymentMethodLabel,
      totalUsdCents: quote.totalUsdCents,
      totalUsdFormatted: quote.totalUsdFormatted,
      totalUpc: quote.equivalentUpc,
      shippingName,
      shippingCityState,
      status: 'Confirmed — Queued for Pre-Flash & Bench QA',
    };

    saveWalletLedger({
      ...nextLedger,
      hardwareOrders: [newOrder, ...nextLedger.hardwareOrders].slice(0, 60),
    });

    return res.json({
      ok: true,
      order: newOrder,
      receipt,
      liveRate,
      wallet: buildPublicWalletSnapshot(),
      hardwareOrders: walletLedger.hardwareOrders.slice(0, 25),
      message: `Order ${orderId} confirmed: ${quote.quantity}x ${quote.title} (${quote.totalUsdFormatted} incl. S&H) · Receipt ${receipt.receiptId}.`,
    });
  });

  app.get('/api/ai-wallet/big-brain-bills', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      autoPayEnabled: walletLedger.bigBrainAutoPayEnabled,
      liveRate: getLiveAiBigBrainRate(),
      bills: walletLedger.bigBrainBills.slice(0, 40),
      wallet: buildPublicWalletSnapshot(),
    });
  });

  app.post('/api/ai-wallet/big-brain-bills/auto-pay', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const enabled = Boolean(req.body?.enabled);
    saveWalletLedger({
      ...walletLedger,
      bigBrainAutoPayEnabled: enabled,
    });
    return res.json({
      ok: true,
      autoPayEnabled: walletLedger.bigBrainAutoPayEnabled,
      wallet: buildPublicWalletSnapshot(),
      message: enabled
        ? 'Seamless AI Big Brain Auto-Pay enabled with strict Zero-Overdraft Pausing.'
        : 'AI Big Brain Auto-Pay set to manual approval mode.',
    });
  });

  app.post('/api/ai-wallet/big-brain-bills', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const liveRate = getLiveAiBigBrainRate();

    const serviceName = sanitizeLedgerText(req.body?.serviceName, 100, 'AI Big Brain Token Bill');
    const description = sanitizeLedgerText(
      req.body?.description,
      180,
      'AI Big Brain compute usage billed 1:1 in Urban Poacher Tokens'
    );
    const inputMode = req.body?.inputMode === 'usd' ? 'usd' : 'tokens';
    let requiredUpc = 0;
    if (inputMode === 'usd') {
      const usdDollars = Number(req.body?.usdAmount);
      if (!Number.isFinite(usdDollars) || usdDollars <= 0 || usdDollars > 500) {
        return res.status(400).json({ error: 'Enter a valid Big Brain USD bill amount ($0.01 – $500.00).' });
      }
      requiredUpc = Math.max(1, usdCentsToUpcAtRate(Math.round(usdDollars * 100), liveRate));
    } else {
      const rawTokens = Math.floor(Number(req.body?.tokens));
      if (!Number.isFinite(rawTokens) || rawTokens <= 0 || rawTokens > 100_000) {
        return res.status(400).json({ error: 'Enter a valid Big Brain token bill (1 – 100,000 tokens).' });
      }
      requiredUpc = rawTokens;
    }

    const freeRemaining = Math.max(0, walletLedger.monthlyFreeLimit - walletLedger.freeCoinsUsedThisMonth);
    const settlement = evaluateBigBrainBillSettlement({
      serviceName,
      requiredUpc,
      freeMonthlyRemaining: freeRemaining,
      purchasedUpcRemaining: walletLedger.purchasedTokens,
      autoPayEnabled: walletLedger.bigBrainAutoPayEnabled,
      rate: liveRate,
    });

    const usdCentsAtBilling = upcToUsdCentsAtRate(requiredUpc, liveRate);
    const billId = `BB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    if (settlement.status === 'paused-insufficient-balance') {
      const pausedBill: BigBrainBillRecord = {
        id: billId,
        createdAt: new Date().toISOString(),
        serviceName,
        description,
        requiredUpc,
        usdCentsAtBilling,
        usdFormatted: formatUsdFromCents(usdCentsAtBilling),
        liveUsdPerToken: liveRate.usdPerToken,
        status: 'paused-insufficient-balance',
        paidFromFreeMonthly: 0,
        paidFromPurchasedUpc: 0,
        pauseEstimate: settlement.pauseEstimate,
      };
      saveWalletLedger({
        ...walletLedger,
        bigBrainBills: [pausedBill, ...walletLedger.bigBrainBills].slice(0, 80),
      });
      return res.status(402).json({
        ok: false,
        paused: true,
        code: 'MONTHLY_COIN_LIMIT_REACHED',
        error: settlement.pauseEstimate?.message || 'Task paused safely: insufficient token balance.',
        pauseEstimate: settlement.pauseEstimate,
        bill: pausedBill,
        bills: walletLedger.bigBrainBills.slice(0, 40),
        wallet: buildPublicWalletSnapshot(),
      });
    }

    if (settlement.status === 'pending-manual') {
      const pendingBill: BigBrainBillRecord = {
        id: billId,
        createdAt: new Date().toISOString(),
        serviceName,
        description,
        requiredUpc,
        usdCentsAtBilling,
        usdFormatted: formatUsdFromCents(usdCentsAtBilling),
        liveUsdPerToken: liveRate.usdPerToken,
        status: 'pending-manual',
        paidFromFreeMonthly: 0,
        paidFromPurchasedUpc: 0,
      };
      saveWalletLedger({
        ...walletLedger,
        bigBrainBills: [pendingBill, ...walletLedger.bigBrainBills].slice(0, 80),
      });
      return res.json({
        ok: true,
        bill: pendingBill,
        bills: walletLedger.bigBrainBills.slice(0, 40),
        wallet: buildPublicWalletSnapshot(),
        message: `Bill ${billId} queued for manual payment (${requiredUpc.toLocaleString()} UPC / ${pendingBill.usdFormatted}).`,
      });
    }

    const updatedBase: StoredUrbanPoacherLedger = {
      ...walletLedger,
      freeCoinsUsedThisMonth: walletLedger.freeCoinsUsedThisMonth + settlement.paidFromFreeMonthly,
      purchasedTokens: settlement.remainingPurchasedUpc,
      recentUsage: [
        {
          id: billId,
          timestamp: new Date().toISOString(),
          companion: 'AI Big Brain',
          routeLabel: serviceName,
          coinsCharged: requiredUpc,
          paidFrom: settlement.paidFromPurchasedUpc > 0 ? 'purchased-tokens' : 'free-monthly',
        },
        ...walletLedger.recentUsage,
      ].slice(0, 15),
    };

    const { nextLedger, receipt } = appendSealedPoacherReceipt(updatedBase, {
      txType: 'big-brain-bill-payment',
      agentId: 'upc-ai-compute-agent',
      fromParty: 'Operator Wallet (Auto-Pay)',
      toParty: 'AI Big Brain Compute Billing Desk',
      usdCents: usdCentsAtBilling,
      poacherCoins: requiredUpc,
      coinDirection: 'debit',
      goodsCategory: 'ai-compute',
      goodsDescription: `${serviceName} · ${requiredUpc.toLocaleString()} UPC (${settlement.paidFromFreeMonthly} free monthly + ${settlement.paidFromPurchasedUpc} paid UPC)`,
      escrowStatus: 'verified-settled',
      externalPaymentRef: billId,
    });

    const paidBill: BigBrainBillRecord = {
      id: billId,
      createdAt: new Date().toISOString(),
      settledAt: new Date().toISOString(),
      serviceName,
      description,
      requiredUpc,
      usdCentsAtBilling,
      usdFormatted: formatUsdFromCents(usdCentsAtBilling),
      liveUsdPerToken: liveRate.usdPerToken,
      status: 'paid',
      paidFromFreeMonthly: settlement.paidFromFreeMonthly,
      paidFromPurchasedUpc: settlement.paidFromPurchasedUpc,
      receiptId: receipt.receiptId,
    };

    saveWalletLedger({
      ...nextLedger,
      bigBrainBills: [paidBill, ...nextLedger.bigBrainBills].slice(0, 80),
    });

    return res.json({
      ok: true,
      bill: paidBill,
      receipt,
      bills: walletLedger.bigBrainBills.slice(0, 40),
      wallet: buildPublicWalletSnapshot(),
      message: `Paid ${serviceName} automatically with ${requiredUpc.toLocaleString()} UPC (${paidBill.usdFormatted}) · Receipt ${receipt.receiptId}.`,
    });
  });

  app.post('/api/ai-wallet/big-brain-bills/:billId/pay', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const liveRate = getLiveAiBigBrainRate();
    const targetId = String(req.params.billId || '').trim();
    const idx = walletLedger.bigBrainBills.findIndex((b) => b.id === targetId);
    if (idx === -1) {
      return res.status(404).json({ error: 'Big Brain bill not found.' });
    }
    const existing = walletLedger.bigBrainBills[idx];
    if (existing.status === 'paid') {
      return res.json({
        ok: true,
        bill: existing,
        bills: walletLedger.bigBrainBills.slice(0, 40),
        wallet: buildPublicWalletSnapshot(),
        message: `Bill ${existing.id} is already paid.`,
      });
    }

    const freeRemaining = Math.max(0, walletLedger.monthlyFreeLimit - walletLedger.freeCoinsUsedThisMonth);
    const settlement = evaluateBigBrainBillSettlement({
      serviceName: existing.serviceName,
      requiredUpc: existing.requiredUpc,
      freeMonthlyRemaining: freeRemaining,
      purchasedUpcRemaining: walletLedger.purchasedTokens,
      autoPayEnabled: true,
      forceManualPayNow: true,
      rate: liveRate,
    });

    if (settlement.status === 'paused-insufficient-balance') {
      const updatedPaused: BigBrainBillRecord = {
        ...existing,
        status: 'paused-insufficient-balance',
        pauseEstimate: settlement.pauseEstimate,
      };
      const nextBills = [...walletLedger.bigBrainBills];
      nextBills[idx] = updatedPaused;
      saveWalletLedger({ ...walletLedger, bigBrainBills: nextBills });
      return res.status(402).json({
        ok: false,
        paused: true,
        code: 'MONTHLY_COIN_LIMIT_REACHED',
        error: settlement.pauseEstimate?.message || 'Insufficient balance (zero overdraft).',
        pauseEstimate: settlement.pauseEstimate,
        bill: updatedPaused,
        bills: walletLedger.bigBrainBills.slice(0, 40),
        wallet: buildPublicWalletSnapshot(),
      });
    }

    const updatedBase: StoredUrbanPoacherLedger = {
      ...walletLedger,
      freeCoinsUsedThisMonth: walletLedger.freeCoinsUsedThisMonth + settlement.paidFromFreeMonthly,
      purchasedTokens: settlement.remainingPurchasedUpc,
    };
    const { nextLedger, receipt } = appendSealedPoacherReceipt(updatedBase, {
      txType: 'big-brain-bill-payment',
      agentId: 'upc-ai-compute-agent',
      fromParty: 'Operator Wallet (Resumed Bill)',
      toParty: 'AI Big Brain Compute Billing Desk',
      usdCents: existing.usdCentsAtBilling,
      poacherCoins: existing.requiredUpc,
      coinDirection: 'debit',
      goodsCategory: 'ai-compute',
      goodsDescription: `Resumed & settled ${existing.serviceName} (${existing.requiredUpc.toLocaleString()} UPC)`,
      escrowStatus: 'verified-settled',
      externalPaymentRef: existing.id,
    });

    const settledBill: BigBrainBillRecord = {
      ...existing,
      status: 'paid',
      settledAt: new Date().toISOString(),
      paidFromFreeMonthly: settlement.paidFromFreeMonthly,
      paidFromPurchasedUpc: settlement.paidFromPurchasedUpc,
      receiptId: receipt.receiptId,
      pauseEstimate: undefined,
    };
    const nextBills = [...nextLedger.bigBrainBills];
    nextBills[idx] = settledBill;
    saveWalletLedger({ ...nextLedger, bigBrainBills: nextBills });

    return res.json({
      ok: true,
      bill: settledBill,
      receipt,
      bills: walletLedger.bigBrainBills.slice(0, 40),
      wallet: buildPublicWalletSnapshot(),
      message: `Resumed & settled ${settledBill.serviceName} (${settledBill.requiredUpc.toLocaleString()} UPC) · Receipt ${receipt.receiptId}.`,
    });
  });

  app.post('/api/ai-wallet/coin-transfer', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());

    const rawAction = String(req.body?.action ?? '');
    const allowedActions = ['coins-for-ai', 'coin-transfer-send', 'goods-settlement'] as const;
    if (!allowedActions.includes(rawAction as (typeof allowedActions)[number])) {
      return res.status(400).json({
        error: 'Action must be coins-for-ai, coin-transfer-send, or goods-settlement.',
      });
    }
    const action = rawAction as (typeof allowedActions)[number];

    const rawCoins = Number(req.body?.coins);
    if (
      !Number.isFinite(rawCoins) ||
      !Number.isInteger(rawCoins) ||
      rawCoins < MIN_COIN_TRANSFER ||
      rawCoins > MAX_COIN_TRANSFER
    ) {
      return res.status(400).json({
        error: `Poacher Coins amount must be a whole number between ${MIN_COIN_TRANSFER} and ${MAX_COIN_TRANSFER.toLocaleString()}.`,
      });
    }

    const fromParty = sanitizeLedgerText(req.body?.fromParty, 80, 'Operator Wallet');
    const toParty = sanitizeLedgerText(req.body?.toParty, 80, '');
    if (!toParty) {
      return res.status(400).json({ error: 'Specify a recipient AI agent, operator, or goods desk.' });
    }
    const goodsDescription = sanitizeLedgerText(req.body?.goodsDescription, 180, '');
    if (!goodsDescription) {
      return res.status(400).json({ error: 'Describe the AI service, coins transfer, or goods.' });
    }
    const externalPaymentRef = sanitizeLedgerText(req.body?.externalPaymentRef, 80, '');
    const usdEq = quotePoacherCoinsToUsd(rawCoins);

    if (action === 'coins-for-ai') {
      const quota = evaluateAiQuota(walletLedger, rawCoins);
      if (!quota.allowed) {
        return res.status(402).json({
          error: quota.reason,
          wallet: buildPublicWalletSnapshot(),
        });
      }
      const charged = applyAiCoinCharge(walletLedger, rawCoins);
      const paidFrom: AiUsageEventSummary['paidFrom'] =
        charged.evaluation.wouldUsePurchasedTokens > 0 ? 'purchased-tokens' : 'free-monthly';
      const usageEntry: AiUsageEventSummary = {
        id: `ai-agent-${Date.now()}`,
        timestamp: new Date().toISOString(),
        companion: 'platygotchi',
        routeLabel: `BrainMeter AI Settlement → ${toParty}`,
        coinsCharged: rawCoins,
        paidFrom,
      };
      const { nextLedger, receipt } = appendSealedPoacherReceipt(
        {
          ...charged.nextWallet,
          recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
        },
        {
          txType: 'coins-for-ai',
          agentId: 'upc-ai-compute-agent',
          fromParty,
          toParty,
          usdCents: usdEq.usdCents,
          poacherCoins: rawCoins,
          coinDirection: 'debit',
          goodsCategory: 'ai-compute',
          goodsDescription,
          escrowStatus: 'verified-settled',
          externalPaymentRef,
        }
      );
      saveWalletLedger(nextLedger);
      return res.json({
        ok: true,
        receipt,
        wallet: buildPublicWalletSnapshot(),
        ledger: buildPublicLedgerSnapshot(),
        message: `BrainMeter AI Agent settled ${rawCoins.toLocaleString()} Poacher Coins (${usdEq.usdFormatted}) for AI service → ${toParty} · Receipt ${receipt.receiptId}.`,
      });
    }

    // Peer coin transfer or physical/digital goods escrow requires permanent purchased Poacher Coins
    if (walletLedger.purchasedTokens < rawCoins) {
      return res.status(402).json({
        error: `Insufficient purchased Poacher Coins (${walletLedger.purchasedTokens.toLocaleString()} UPC available). Monthly free allowance is reserved for AI compute; settle USD or redeem a UPT voucher to transfer coins or escrow goods.`,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    const goodsCategoryRaw = String(
      req.body?.goodsCategory ?? (action === 'goods-settlement' ? 'hardware-good' : 'poacher-coins')
    );
    const allowedCategories: PoacherGoodsCategory[] = [
      'poacher-coins',
      'ai-compute',
      'hardware-good',
      'digital-good',
    ];
    const goodsCategory: PoacherGoodsCategory = allowedCategories.includes(
      goodsCategoryRaw as PoacherGoodsCategory
    )
      ? (goodsCategoryRaw as PoacherGoodsCategory)
      : action === 'goods-settlement'
      ? 'hardware-good'
      : 'poacher-coins';

    const isGoodsEscrow = action === 'goods-settlement';
    const { nextLedger, receipt } = appendSealedPoacherReceipt(
      {
        ...walletLedger,
        purchasedTokens: walletLedger.purchasedTokens - rawCoins,
      },
      {
        txType: action,
        agentId: isGoodsEscrow ? 'upc-escrow-auditor-agent' : 'upc-ai-compute-agent',
        fromParty,
        toParty,
        usdCents: usdEq.usdCents,
        poacherCoins: rawCoins,
        coinDirection: isGoodsEscrow ? 'escrow-hold' : 'debit',
        goodsCategory,
        goodsDescription,
        escrowStatus: isGoodsEscrow ? 'pending-settlement' : 'verified-settled',
        externalPaymentRef,
      }
    );
    saveWalletLedger(nextLedger);

    return res.json({
      ok: true,
      receipt,
      wallet: buildPublicWalletSnapshot(),
      ledger: buildPublicLedgerSnapshot(),
      message: isGoodsEscrow
        ? `ThirdWatch Escrow Auditor locked ${rawCoins.toLocaleString()} Poacher Coins (${usdEq.usdFormatted}) in 3rd-party goods escrow for ${toParty} · Receipt ${receipt.receiptId}.`
        : `BrainMeter Agent sent ${rawCoins.toLocaleString()} Poacher Coins (${usdEq.usdFormatted}) to ${toParty} · Sealed Receipt ${receipt.receiptId}.`,
    });
  });

  app.post('/api/ai-wallet/ledger/verify-receipt', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const receiptId = typeof req.body?.receiptId === 'string' ? req.body.receiptId : '';
    const proofCode =
      typeof req.body?.proofCode === 'string'
        ? req.body.proofCode
        : typeof req.body?.entryHash === 'string'
        ? req.body.entryHash
        : '';
    const verification = verifySingleReceipt(
      walletLedger.poacherLedger,
      receiptId,
      proofCode,
      LEDGER_SIGNING_KEY
    );
    const chainIntegrity = verifyLedgerChain(walletLedger.poacherLedger, LEDGER_SIGNING_KEY);
    return res.json({
      ok: true,
      verification,
      chainIntegrity,
    });
  });

  app.get('/api/ai-wallet/ledger/export', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const format = String(req.query?.format ?? 'json').toLowerCase();
    const chain = walletLedger.poacherLedger;
    const chainIntegrity = verifyLedgerChain(chain, LEDGER_SIGNING_KEY);
    const summary = summarizeLedgerTotals(chain);

    if (format === 'csv') {
      const csv = formatLedgerAsCsv(chain);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="urban-poacher-3rd-party-ledger.csv"'
      );
      return res.send(csv);
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="urban-poacher-3rd-party-ledger.json"'
    );
    return res.send(
      JSON.stringify(
        {
          schema: 'urban-poacher-3rd-party-ledger-v1',
          exportedAt: new Date().toISOString(),
          exchangeRate: {
            coinsPerUsd: POACHER_COINS_PER_USD,
            label: `${POACHER_COINS_PER_USD} UPC = $1.00 USD`,
          },
          agents: POACHER_COIN_AGENTS.map((a) => ({
            id: a.id,
            name: a.name,
            codename: a.codename,
            roleTitle: a.roleTitle,
          })),
          chainIntegrity,
          summary,
          entries: chain,
        },
        null,
        2
      )
    );
  });

  app.post('/api/ai-wallet/admin/settle-entry', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!verifyAdminBearerHeader(req.headers.authorization)) {
      return res.status(401).json({ error: 'Owner authentication required to settle or resolve escrow.' });
    }
    const receiptId = sanitizeLedgerText(req.body?.receiptId, 48, '').toUpperCase();
    const resolutionRaw = String(req.body?.resolution ?? '');
    const allowedResolutions: PoacherEscrowStatus[] = [
      'verified-settled',
      'disputed',
      'refunded',
    ];
    if (!receiptId || !allowedResolutions.includes(resolutionRaw as PoacherEscrowStatus)) {
      return res.status(400).json({
        error: 'Provide a valid receiptId and resolution (verified-settled, disputed, or refunded).',
      });
    }
    const resolution = resolutionRaw as PoacherEscrowStatus;

    const original = walletLedger.poacherLedger.find(
      (e) => e.receiptId.toUpperCase() === receiptId && e.txType !== 'escrow-status-update'
    );
    if (!original) {
      return res.status(404).json({ error: `Receipt ${receiptId} not found in ledger.` });
    }

    const { status: effectiveStatus } = resolveEffectiveEscrowStatus(
      walletLedger.poacherLedger,
      original.receiptId
    );
    if (effectiveStatus === 'verified-settled' || effectiveStatus === 'refunded') {
      return res.status(409).json({
        error: `Receipt ${original.receiptId} is already finalized (${effectiveStatus}). Append-only escrow prevents double-settlement.`,
      });
    }

    const auditNote = sanitizeLedgerText(req.body?.note, 140, '');
    const externalRef = sanitizeLedgerText(
      req.body?.externalPaymentRef || original.externalPaymentRef,
      80,
      ''
    );

    let nextPurchasedTokens = walletLedger.purchasedTokens;
    let coinDirection: PoacherLedgerEntryInput['coinDirection'] = 'neutral';
    let agentId: PoacherLedgerEntryInput['agentId'] = 'upc-escrow-auditor-agent';
    let summaryDesc = '';

    if (original.txType === 'usd-to-coins' && resolution === 'verified-settled') {
      nextPurchasedTokens += original.poacherCoins;
      coinDirection = 'credit';
      agentId = 'upc-usd-exchange-agent';
      summaryDesc = `USD payment verified (${original.usdFormatted}); released ${original.poacherCoins.toLocaleString()} Poacher Coins to operator wallet.${auditNote ? ` Note: ${auditNote}` : ''}`;
    } else if (original.txType === 'goods-settlement' && resolution === 'refunded') {
      nextPurchasedTokens += original.poacherCoins;
      coinDirection = 'credit';
      agentId = 'upc-escrow-auditor-agent';
      summaryDesc = `Goods escrow refunded: returned ${original.poacherCoins.toLocaleString()} Poacher Coins (${original.usdFormatted}) to operator wallet.${auditNote ? ` Note: ${auditNote}` : ''}`;
    } else if (original.txType === 'goods-settlement' && resolution === 'verified-settled') {
      summaryDesc = `Goods delivery verified for "${original.goodsDescription}"; released escrowed ${original.poacherCoins.toLocaleString()} Poacher Coins to ${original.toParty}.${auditNote ? ` Note: ${auditNote}` : ''}`;
    } else if (resolution === 'disputed') {
      summaryDesc = `3rd-Party Escrow Dispute flagged on ${original.receiptId} (${original.usdFormatted} / ${original.poacherCoins.toLocaleString()} UPC).${auditNote ? ` Reason: ${auditNote}` : ''}`;
    } else {
      summaryDesc = `Escrow marked ${resolution} for ${original.receiptId}.${auditNote ? ` Note: ${auditNote}` : ''}`;
    }

    const { nextLedger, receipt } = appendSealedPoacherReceipt(
      {
        ...walletLedger,
        purchasedTokens: nextPurchasedTokens,
      },
      {
        txType: 'escrow-status-update',
        agentId,
        fromParty: 'Urban Poacher Owner / ThirdWatch Auditor',
        toParty: original.txType === 'usd-to-coins' ? original.fromParty : original.toParty,
        usdCents: original.usdCents,
        poacherCoins: original.poacherCoins,
        coinDirection,
        goodsCategory: original.goodsCategory,
        goodsDescription: summaryDesc,
        escrowStatus: resolution,
        relatedReceiptId: original.receiptId,
        externalPaymentRef: externalRef,
      }
    );
    saveWalletLedger(nextLedger);

    return res.json({
      ok: true,
      receipt,
      wallet: buildPublicWalletSnapshot(),
      ledger: buildPublicLedgerSnapshot(),
      orders: walletLedger.orders,
      vouchers: walletLedger.vouchers,
      message: `Sealed ${resolution} audit update (${receipt.receiptId}) for ${original.receiptId}.`,
    });
  });

  app.post('/api/ai-wallet/admin/claim', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const envPasscode = (process.env.URBAN_POACHER_ADMIN_PASSCODE ?? '').trim();
    if (envPasscode || walletLedger.adminPasswordHash) {
      return res.status(409).json({
        error: 'Urban Poacher Tech owner passcode is already configured. Sign in with your owner passcode.',
      });
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      return res
        .status(400)
        .json({ error: 'Choose an owner passcode between 8 and 128 characters.' });
    }
    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = hashScryptPasscode(passcode, saltHex);
    saveWalletLedger({
      ...walletLedger,
      adminPasswordSalt: saltHex,
      adminPasswordHash: hashHex,
    });
    return res.json({
      ok: true,
      token: signAdminBearerToken(),
      wallet: buildPublicWalletSnapshot(),
      orders: walletLedger.orders,
      vouchers: walletLedger.vouchers,
      message: 'Urban Poacher Tech owner console claimed and unlocked.',
    });
  });

  app.post('/api/ai-wallet/admin/login', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode || !verifyAdminPasscode(passcode, walletLedger)) {
      return res.status(401).json({ error: 'Invalid Urban Poacher Tech owner passcode.' });
    }
    return res.json({
      ok: true,
      token: signAdminBearerToken(),
      wallet: buildPublicWalletSnapshot(),
      orders: walletLedger.orders,
      vouchers: walletLedger.vouchers,
    });
  });

  app.get('/api/ai-wallet/admin/ledger', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!verifyAdminBearerHeader(req.headers.authorization)) {
      return res.status(401).json({ error: 'Owner authentication required.' });
    }
    return res.json({
      ok: true,
      wallet: buildPublicWalletSnapshot(),
      orders: walletLedger.orders,
      vouchers: walletLedger.vouchers,
    });
  });

  app.post('/api/ai-wallet/admin/mint-voucher', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!verifyAdminBearerHeader(req.headers.authorization)) {
      return res.status(401).json({ error: 'Owner authentication required.' });
    }
    const packId = String(req.body?.packId ?? 'custom');
    const matchedPack = URBAN_POACHER_TOKEN_PACKS.find((p) => p.id === packId);
    const rawTokens = matchedPack ? matchedPack.tokens : Number(req.body?.tokens);
    if (!Number.isFinite(rawTokens) || rawTokens < 50 || rawTokens > 50_000) {
      return res.status(400).json({ error: 'Voucher token amount must be between 50 and 50,000.' });
    }
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    const note =
      typeof req.body?.note === 'string'
        ? req.body.note.trim().replace(/[\r\n]+/g, ' ').slice(0, 140)
        : '';

    const voucher: VoucherRecord = {
      id: `v-${crypto.randomBytes(4).toString('hex')}`,
      code: generateVoucherCodeString(),
      tokens: Math.floor(rawTokens),
      packId: matchedPack ? matchedPack.id : 'custom',
      issuedBy: 'Urban Poacher Tech',
      createdAt: new Date().toISOString(),
      redeemedAt: null,
      note: note || undefined,
    };

    const nextOrders = orderId
      ? walletLedger.orders.map((o) =>
          o.id === orderId ? { ...o, status: 'fulfilled' as const, fulfilledVoucherCode: voucher.code } : o
        )
      : walletLedger.orders;

    const mintUsdCents = matchedPack
      ? Math.round(matchedPack.priceUsd * 100)
      : quotePoacherCoinsToUsd(voucher.tokens).usdCents;
    const { nextLedger, receipt } = appendSealedPoacherReceipt(
      {
        ...walletLedger,
        vouchers: [voucher, ...walletLedger.vouchers].slice(0, 100),
        orders: nextOrders,
      },
      {
        txType: 'voucher-mint',
        agentId: 'upc-usd-exchange-agent',
        fromParty: 'Urban Poacher Treasury',
        toParty: orderId ? `Order ${orderId}` : 'Issued Voucher Holder',
        usdCents: mintUsdCents,
        poacherCoins: voucher.tokens,
        coinDirection: 'neutral',
        goodsCategory: 'poacher-coins',
        goodsDescription: `Minted single-use voucher ${voucher.code} (${voucher.tokens.toLocaleString()} Poacher Coins)${note ? ` — ${note}` : ''}`,
        escrowStatus: 'verified-settled',
        externalPaymentRef: orderId || voucher.code,
      }
    );
    saveWalletLedger(nextLedger);

    return res.json({
      ok: true,
      voucher,
      receipt,
      ledger: buildPublicLedgerSnapshot(),
      orders: walletLedger.orders,
      vouchers: walletLedger.vouchers,
      wallet: buildPublicWalletSnapshot(),
      message: `Issued Urban Poacher voucher ${voucher.code} (${voucher.tokens} Poacher Coins) · Receipt ${receipt.receiptId}.`,
    });
  });

  app.post('/api/ai-wallet/admin/config', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!verifyAdminBearerHeader(req.headers.authorization)) {
      return res.status(401).json({ error: 'Owner authentication required.' });
    }
    const syncedFree = syncFreeMonthlyTokensWithBigBrainAllowance(
      req.body?.monthlyFreeBigBrainAllowed ?? req.body?.monthlyFreeLimit
    );
    const nextUsdPerToken =
      req.body?.aiBigBrainUsdPerToken !== undefined
        ? normalizeAiBigBrainUsdPerToken(req.body.aiBigBrainUsdPerToken)
        : walletLedger.aiBigBrainUsdPerToken;
    const urlCheck = sanitizeCheckoutUrl(req.body?.checkoutUrl);
    if (!urlCheck.valid) {
      return res.status(400).json({ error: urlCheck.error });
    }
    const nextEmail = sanitizeEmailAddress(req.body?.contactEmail);
    saveWalletLedger({
      ...walletLedger,
      monthlyFreeLimit: syncedFree.monthlyFreeLimit,
      aiBigBrainUsdPerToken: nextUsdPerToken,
      checkoutUrlOverride: urlCheck.url,
      contactEmailOverride: nextEmail,
    });
    return res.json({
      ok: true,
      liveRate: getLiveAiBigBrainRate(),
      wallet: buildPublicWalletSnapshot(),
      message: `Saved synced monthly free Big Brain allowance (${syncedFree.monthlyFreeLimit} tokens = ${syncedFree.monthlyFreeBigBrainAllowed} Big Brain usage) & live parity ($${nextUsdPerToken.toFixed(4)}/token).`,
    });
  });

  // OSINT Host OS / Distro + Local Flash-Drive Tool Probe (read-only allowlisted execFile)
  app.get('/api/osint/env', async (_req, res) => {
    const plat = process.platform;
    let distroId: TargetOsDistro =
      plat === 'win32' ? 'windows' : plat === 'darwin' ? 'macos' : 'linux';
    let osPrettyName =
      plat === 'win32'
        ? `Windows ${os.release()}`
        : plat === 'darwin'
        ? `macOS ${os.release()}`
        : `Linux ${os.release()}`;

    if (plat === 'linux' && fs.existsSync('/etc/os-release')) {
      try {
        const raw = fs.readFileSync('/etc/os-release', 'utf8');
        const prettyMatch = raw.match(/^PRETTY_NAME="?([^"\r\n]+)"?/m);
        const idMatch = raw.match(/^ID=([^\r\n]+)/m);
        if (prettyMatch?.[1]) osPrettyName = prettyMatch[1].trim();
        const rawId = (idMatch?.[1] || '').replace(/"/g, '').trim().toLowerCase();
        if (rawId.includes('kali') || /kali/i.test(osPrettyName)) distroId = 'kali';
        else if (rawId.includes('parrot') || /parrot/i.test(osPrettyName)) distroId = 'parrot';
        else distroId = 'linux';
      } catch {
        // fallback to generic linux label
      }
    }

    const ALLOWLISTED_TOOLS: ReadonlyArray<{ name: string; winName: string; role: string }> = [
      { name: 'tshark', winName: 'tshark.exe', role: 'Packet & RF dissector' },
      { name: 'wireshark', winName: 'Wireshark.exe', role: 'GUI capture analyzer' },
      { name: 'nmap', winName: 'nmap.exe', role: 'Host discovery / service inspect' },
      { name: 'whois', winName: 'whois.exe', role: 'Domain & ASN registry' },
      { name: 'dig', winName: 'dig.exe', role: 'DNS & DMARC resolver' },
      { name: 'exiftool', winName: 'exiftool.exe', role: 'File & photo metadata inspector' },
      { name: 'nmcli', winName: 'netsh.exe', role: 'Wi-Fi / adapter state' },
      { name: 'iw', winName: 'netsh.exe', role: '802.11 phy / channel info' },
      { name: 'airmon-ng', winName: 'airmon-ng.exe', role: 'Monitor interface helper' },
      { name: 'hackrf_info', winName: 'hackrf_info.exe', role: 'HackRF One USB SDR' },
      { name: 'rtl_test', winName: 'rtl_test.exe', role: 'RTL-SDR USB tuner' },
      { name: 'llama-server', winName: 'llama-server.exe', role: 'Offline local Big AI' },
    ];

    const lookupCmd = plat === 'win32' ? 'where' : 'which';
    const tools = await Promise.all(
      ALLOWLISTED_TOOLS.map(async (item) => {
        const bin = plat === 'win32' ? item.winName : item.name;
        try {
          const { stdout } = await execFileAsync(lookupCmd, [bin], { timeout: 1200, shell: false });
          const first = stdout
            .split(/\r?\n/)
            .map((s) => s.trim())
            .find(Boolean);
          return {
            name: item.name,
            role: item.role,
            installed: Boolean(first),
            path: first || null,
          };
        } catch {
          return {
            name: item.name,
            role: item.role,
            installed: false,
            path: null,
          };
        }
      })
    );

    const localLlamaOnline = await probeLlamaCpp(getLoopbackLlamaUrl());
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      platform: plat,
      arch: process.arch,
      distroId,
      osPrettyName,
      isPortableUsb: false,
      localLlamaOnline,
      nodeVersion: process.version,
      tools,
    });
  });

  // Real Passive Public-Record OSINT Lookup (DNS, DMARC, RDAP, IEEE MAC/OUI) with SSRF guard
  app.post('/api/osint/lookup', async (req, res) => {
    const rawTarget = typeof req.body?.target === 'string' ? req.body.target : '';
    const parsed = parseOsintTarget(rawTarget);
    if (!parsed.valid || !parsed.kind || !parsed.normalized) {
      return res.status(400).json({ error: parsed.error || 'Invalid OSINT target.' });
    }

    const kind = parsed.kind;
    const normalized = parsed.normalized;

    if (kind === 'mac-oui') {
      const macInfo = lookupMacVendorAndSignature(normalized);
      return res.json({
        ok: true,
        kind,
        target: normalized,
        timestamp: new Date().toISOString(),
        macInfo,
        summaryLines: [
          `OUI Prefix: ${macInfo.oui}`,
          `Vendor: ${macInfo.vendor}`,
          `Privacy Flag: ${macInfo.locallyAdministered ? 'Locally Administered / Randomized' : 'Globally Unique IEEE Assignment'}`,
          `Context: ${macInfo.classificationNote}`,
        ],
      });
    }

    if (kind === 'domain') {
      const [aRes, aaaaRes, mxRes, nsRes, txtRes, dmarcRes] = await Promise.allSettled([
        dns.resolve4(normalized),
        dns.resolve6(normalized),
        dns.resolveMx(normalized),
        dns.resolveNs(normalized),
        dns.resolveTxt(normalized),
        dns.resolveTxt(`_dmarc.${normalized}`),
      ]);

      const aRecords = aRes.status === 'fulfilled' ? aRes.value.slice(0, 8) : [];
      const aaaaRecords = aaaaRes.status === 'fulfilled' ? aaaaRes.value.slice(0, 6) : [];
      if (
        aRecords.some((ip) => isPrivateOrReservedIpv4(ip)) ||
        aaaaRecords.some((ip) => isPrivateOrReservedIpv6(ip))
      ) {
        return res.status(400).json({
          error: 'Resolved address lies inside a private or reserved range; blocked from external OSINT.',
        });
      }

      const mxRecords =
        mxRes.status === 'fulfilled'
          ? mxRes.value.slice(0, 6).map((m) => `${m.priority} ${m.exchange}`)
          : [];
      const nsRecords = nsRes.status === 'fulfilled' ? nsRes.value.slice(0, 6) : [];
      const txtRecords =
        txtRes.status === 'fulfilled'
          ? txtRes.value.slice(0, 8).map((chunks) => chunks.join(''))
          : [];
      const dmarcRecords =
        dmarcRes.status === 'fulfilled'
          ? dmarcRes.value.slice(0, 3).map((chunks) => chunks.join(''))
          : [];

      let rdapSummary: Record<string, string> | null = null;
      try {
        const rdapRes = await fetch(`https://rdap.org/domain/${encodeURIComponent(normalized)}`, {
          headers: { Accept: 'application/rdap+json, application/json' },
          redirect: 'manual',
          signal: AbortSignal.timeout(4500),
        });
        if (rdapRes.ok) {
          const rdapData = (await rdapRes.json()) as {
            ldhName?: string;
            handle?: string;
            status?: string[];
            events?: Array<{ eventAction?: string; eventDate?: string }>;
          };
          const created = rdapData.events?.find((e) => e.eventAction === 'registration')?.eventDate || '';
          const changed = rdapData.events?.find((e) => e.eventAction === 'last changed')?.eventDate || '';
          const expires = rdapData.events?.find((e) => e.eventAction === 'expiration')?.eventDate || '';
          rdapSummary = {
            ldhName: rdapData.ldhName || normalized,
            status: Array.isArray(rdapData.status) ? rdapData.status.slice(0, 4).join(', ') : 'Unknown',
            registered: created ? created.slice(0, 10) : 'N/A',
            expires: expires ? expires.slice(0, 10) : 'N/A',
            lastChanged: changed ? changed.slice(0, 10) : 'N/A',
          };
        }
      } catch {
        // Public RDAP optional if rate-limited or offline
      }

      const hasSpf = txtRecords.some((t) => /^v=spf1\b/i.test(t));
      const hasDmarc = dmarcRecords.some((t) => /^v=dmarc1\b/i.test(t));

      return res.json({
        ok: true,
        kind,
        target: normalized,
        timestamp: new Date().toISOString(),
        dns: {
          aRecords,
          aaaaRecords,
          mxRecords,
          nsRecords,
          txtRecords,
          dmarcRecords,
          hasSpf,
          hasDmarc,
        },
        rdap: rdapSummary,
        summaryLines: [
          `Domain: ${normalized}`,
          `A Records: ${aRecords.length > 0 ? aRecords.join(', ') : 'None'}`,
          `Nameservers: ${nsRecords.length > 0 ? nsRecords.join(', ') : 'None'}`,
          `Email Auth: SPF=${hasSpf ? 'Present' : 'Missing'} · DMARC=${hasDmarc ? 'Present' : 'Missing'}`,
          rdapSummary
            ? `RDAP Registry: Registered ${rdapSummary.registered} · Expires ${rdapSummary.expires} · Status: ${rdapSummary.status}`
            : 'RDAP Registry: Offline or rate-limited (DNS passive records still captured)',
        ],
      });
    }

    // public-ip lookup
    let ptrHosts: string[] = [];
    try {
      ptrHosts = (await dns.reverse(normalized)).slice(0, 4);
    } catch {
      ptrHosts = [];
    }

    let ipRdap: Record<string, string> | null = null;
    try {
      const rdapRes = await fetch(`https://rdap.org/ip/${encodeURIComponent(normalized)}`, {
        headers: { Accept: 'application/rdap+json, application/json' },
        redirect: 'manual',
        signal: AbortSignal.timeout(4500),
      });
      if (rdapRes.ok) {
        const data = (await rdapRes.json()) as {
          name?: string;
          country?: string;
          type?: string;
          startAddress?: string;
          endAddress?: string;
          handle?: string;
        };
        ipRdap = {
          netName: data.name || 'Unknown Network',
          country: data.country || 'N/A',
          range: data.startAddress && data.endAddress ? `${data.startAddress} - ${data.endAddress}` : 'N/A',
          handle: data.handle || 'N/A',
          type: data.type || 'N/A',
        };
      }
    } catch {
      // Optional
    }

    return res.json({
      ok: true,
      kind,
      target: normalized,
      timestamp: new Date().toISOString(),
      ptrHosts,
      rdap: ipRdap,
      summaryLines: [
        `Public IP: ${normalized}`,
        `Reverse DNS (PTR): ${ptrHosts.length > 0 ? ptrHosts.join(', ') : 'No PTR record'}`,
        ipRdap
          ? `RDAP Block: ${ipRdap.netName} (${ipRdap.country}) · Range ${ipRdap.range}`
          : 'RDAP Block: Offline or rate-limited',
      ],
    });
  });

  // =========================================================================
  // AUTONOMOUS DEEP RESEARCH & OSINT AGENT (Gemini Interactions API)
  // =========================================================================
  const ALLOWED_RESEARCH_CATEGORIES = new Set<ResearchFocusCategory>([
    'vulnerability',
    'osint',
    'architecture',
    'wireless-protocol',
  ]);
  const ALLOWED_TOOL_SCOPES = new Set<ResearchToolScope>(['all', 'google_search', 'url_context']);

  const mapGeminiApiError = (err: unknown, contextLabel = 'Deep Research agent') => {
    const classified = classifyGeminiUpstreamError(err, contextLabel);
    if (!classified.isAccountOrBillingState) {
      console.warn(classified.logSummary);
    }
    return {
      status: classified.httpStatus,
      code: classified.code,
      message: classified.userMessage,
    };
  };

  app.post('/api/deep-research/start', async (req, res) => {
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query : '';
    const validation = validateResearchQuery(rawQuery);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    const depth: ResearchDepth = req.body?.depth === 'max' ? 'max' : 'standard';
    const rawFocus = String(req.body?.focusCategory || 'vulnerability') as ResearchFocusCategory;
    const focusCategory: ResearchFocusCategory = ALLOWED_RESEARCH_CATEGORIES.has(rawFocus)
      ? rawFocus
      : 'vulnerability';
    const rawScope = String(req.body?.toolScope || 'all') as ResearchToolScope;
    const toolScope: ResearchToolScope = ALLOWED_TOOL_SCOPES.has(rawScope) ? rawScope : 'all';
    const collaborativePlanning = Boolean(req.body?.collaborativePlanning);
    const includeVisualizations = Boolean(req.body?.includeVisualizations);
    const companion = typeof req.body?.companion === 'string' ? req.body.companion : 'platygotchi';

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'Billing-enabled Gemini API key is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets to launch Deep Research.',
        wallet: buildPublicWalletSnapshot(),
      });
    }

    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const quota = evaluateAiQuota(walletLedger, HEAVY_CLOUD_AI_COIN_COST);
    if (!quota.allowed) {
      const pauseEstimate = buildZeroOverdraftPauseEstimate({
        taskLabel: 'Deep Research Agent Dossier',
        requiredUpc: HEAVY_CLOUD_AI_COIN_COST,
        availableUpc: quota.totalAvailableCoins,
        rate: getLiveAiBigBrainRate(),
      });
      return res.status(402).json({
        paused: true,
        code: 'MONTHLY_COIN_LIMIT_REACHED',
        error: pauseEstimate.message,
        pauseEstimate,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    const agentId = getDeepResearchAgentId(depth);
    const prompt = buildStructuredResearchPrompt({
      query: validation.cleaned,
      focusCategory,
      includeVisualizations,
    });

    try {
      const agentConfig: Record<string, unknown> = {
        type: 'deep-research',
        thinking_summaries: 'auto',
      };
      if (collaborativePlanning) {
        agentConfig.collaborative_planning = true;
      }
      if (includeVisualizations) {
        agentConfig.visualization = 'auto';
      }

      const createPayload: Record<string, unknown> = {
        agent: agentId,
        input: prompt,
        agent_config: agentConfig,
        background: true,
      };
      if (toolScope === 'google_search') {
        createPayload.tools = [{ type: 'google_search' }];
      } else if (toolScope === 'url_context') {
        createPayload.tools = [{ type: 'url_context' }];
      }

      const interaction = await withGeminiRetry(() =>
        ai.interactions.create(
          createPayload as unknown as Parameters<typeof ai.interactions.create>[0]
        )
      );

      const charged = applyAiCoinCharge(walletLedger, HEAVY_CLOUD_AI_COIN_COST);
      const paidFrom: AiUsageEventSummary['paidFrom'] =
        charged.evaluation.wouldUsePurchasedTokens > 0 ? 'purchased-tokens' : 'free-monthly';
      const usageEntry: AiUsageEventSummary = {
        id: `dr-${Date.now()}`,
        timestamp: new Date().toISOString(),
        companion,
        routeLabel:
          depth === 'max'
            ? 'Deep Research Max Agent (Web + OSINT)'
            : 'Deep Research Agent (Web + OSINT)',
        coinsCharged: charged.evaluation.costCoins,
        paidFrom,
      };
      const { nextLedger: drNextLedger } = appendSealedPoacherReceipt(
        {
          ...charged.nextWallet,
          recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
        },
        {
          txType: 'coins-for-ai',
          agentId: 'upc-ai-compute-agent',
          fromParty: 'Operator Wallet',
          toParty: `Deep Research Agent (${companion})`,
          usdCents: quotePoacherCoinsToUsd(charged.evaluation.costCoins).usdCents,
          poacherCoins: charged.evaluation.costCoins,
          coinDirection: 'debit',
          goodsCategory: 'ai-compute',
          goodsDescription: usageEntry.routeLabel,
          escrowStatus: 'verified-settled',
          externalPaymentRef: usageEntry.id,
        }
      );
      saveWalletLedger(drNextLedger);

      const snapshot = extractInteractionState(interaction);
      return res.status(200).json({
        ok: true,
        interactionId: snapshot.id,
        status: snapshot.status || 'in_progress',
        phase: collaborativePlanning ? 'planning' : 'researching',
        agent: agentId,
        depth,
        focusCategory,
        snapshot,
        wallet: buildPublicWalletSnapshot(),
      });
    } catch (err: unknown) {
      const mapped = mapGeminiApiError(err, 'Deep Research start');
      return res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
        wallet: buildPublicWalletSnapshot(),
      });
    }
  });

  app.post('/api/deep-research/plan-action', async (req, res) => {
    const previousInteractionId =
      typeof req.body?.previousInteractionId === 'string'
        ? req.body.previousInteractionId.trim()
        : '';
    if (!validateInteractionId(previousInteractionId)) {
      return res.status(400).json({ error: 'Invalid previousInteractionId.' });
    }

    const action = req.body?.action === 'refine' ? 'refine' : 'approve';
    const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback.trim() : '';
    if (action === 'refine' && feedback.length < 4) {
      return res
        .status(400)
        .json({ error: 'Enter specific plan adjustments before requesting a revised plan.' });
    }
    if (feedback.length > 2000) {
      return res.status(400).json({ error: 'Plan feedback must be 2,000 characters or fewer.' });
    }

    const depth: ResearchDepth = req.body?.depth === 'max' ? 'max' : 'standard';
    const includeVisualizations = Boolean(req.body?.includeVisualizations);
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
    }

    try {
      const agentId = getDeepResearchAgentId(depth);
      const agentConfig: Record<string, unknown> = {
        type: 'deep-research',
        thinking_summaries: 'auto',
        collaborative_planning: action === 'refine',
      };
      if (includeVisualizations) {
        agentConfig.visualization = 'auto';
      }

      const nextInteraction = await withGeminiRetry(() =>
        ai.interactions.create(
          {
            agent: agentId,
            input:
              action === 'approve'
                ? feedback || 'Plan approved. Execute the full research mission and compile the structured, cited report.'
                : feedback,
            previous_interaction_id: previousInteractionId,
            agent_config: agentConfig,
            background: true,
          } as unknown as Parameters<typeof ai.interactions.create>[0]
        )
      );

      const snapshot = extractInteractionState(nextInteraction);
      return res.status(200).json({
        ok: true,
        interactionId: snapshot.id,
        status: snapshot.status || 'in_progress',
        phase: action === 'refine' ? 'planning' : 'researching',
        snapshot,
      });
    } catch (err: unknown) {
      const mapped = mapGeminiApiError(err, 'Deep Research plan');
      return res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
    }
  });

  app.get('/api/deep-research/:id', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!validateInteractionId(id)) {
      return res.status(400).json({ error: 'Invalid interaction ID format.' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
    }

    try {
      const interaction = await withGeminiRetry(() => ai.interactions.get(id));
      const snapshot = extractInteractionState(interaction);
      return res.status(200).json({
        ok: true,
        ...snapshot,
      });
    } catch (err: unknown) {
      const mapped = mapGeminiApiError(err, 'Deep Research status poll');
      return res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
    }
  });

  app.post('/api/deep-research/followup', async (req, res) => {
    const previousInteractionId =
      typeof req.body?.previousInteractionId === 'string'
        ? req.body.previousInteractionId.trim()
        : '';
    if (!validateInteractionId(previousInteractionId)) {
      return res.status(400).json({ error: 'Invalid previousInteractionId.' });
    }

    const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const check = validateResearchQuery(rawQuestion);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    const companion = typeof req.body?.companion === 'string' ? req.body.companion : 'platygotchi';
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
        wallet: buildPublicWalletSnapshot(),
      });
    }

    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const quota = evaluateAiQuota(walletLedger, STANDARD_CLOUD_AI_COIN_COST);
    if (!quota.allowed) {
      const pauseEstimate = buildZeroOverdraftPauseEstimate({
        taskLabel: 'Deep Research Follow-Up',
        requiredUpc: STANDARD_CLOUD_AI_COIN_COST,
        availableUpc: quota.totalAvailableCoins,
        rate: getLiveAiBigBrainRate(),
      });
      return res.status(402).json({
        paused: true,
        code: 'MONTHLY_COIN_LIMIT_REACHED',
        error: pauseEstimate.message,
        pauseEstimate,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    try {
      const interaction = await withGeminiRetry(() =>
        ai.interactions.create({
          model: ZERO_COST_CLOUD_MODEL,
          input: check.cleaned,
          previous_interaction_id: previousInteractionId,
          generation_config: {
            thinking_level: 'minimal',
            max_output_tokens: ZERO_COST_ASSISTANT_MAX_OUTPUT_TOKENS,
          },
        } as unknown as Parameters<typeof ai.interactions.create>[0])
      );

      const charged = applyAiCoinCharge(walletLedger, STANDARD_CLOUD_AI_COIN_COST);
      const paidFrom: AiUsageEventSummary['paidFrom'] =
        charged.evaluation.wouldUsePurchasedTokens > 0 ? 'purchased-tokens' : 'free-monthly';
      const usageEntry: AiUsageEventSummary = {
        id: `drf-${Date.now()}`,
        timestamp: new Date().toISOString(),
        companion,
        routeLabel: 'Deep Research Follow-Up (Gemini 4)',
        coinsCharged: charged.evaluation.costCoins,
        paidFrom,
      };
      const { nextLedger: drfNextLedger } = appendSealedPoacherReceipt(
        {
          ...charged.nextWallet,
          recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
        },
        {
          txType: 'coins-for-ai',
          agentId: 'upc-ai-compute-agent',
          fromParty: 'Operator Wallet',
          toParty: `Deep Research Follow-Up (${companion})`,
          usdCents: quotePoacherCoinsToUsd(charged.evaluation.costCoins).usdCents,
          poacherCoins: charged.evaluation.costCoins,
          coinDirection: 'debit',
          goodsCategory: 'ai-compute',
          goodsDescription: usageEntry.routeLabel,
          escrowStatus: 'verified-settled',
          externalPaymentRef: usageEntry.id,
        }
      );
      saveWalletLedger(drfNextLedger);

      const snapshot = extractInteractionState(interaction);
      return res.status(200).json({
        ok: true,
        interactionId: snapshot.id,
        answer: snapshot.fullText,
        citations: snapshot.citations,
        wallet: buildPublicWalletSnapshot(),
      });
    } catch (err: unknown) {
      const mapped = mapGeminiApiError(err, 'Deep Research follow-up');
      return res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
        wallet: buildPublicWalletSnapshot(),
      });
    }
  });

  app.get('/api/interactions/status', (_req, res) => {
    res.status(200).json({
      ok: true,
      sdk: '@google/genai',
      sdkVersion: '3.7.0',
      interactionsApiReady: true,
      geminiKeyConfigured: Boolean(getGeminiClient()),
      defaultModel: DEFAULT_INTERACTION_MODEL,
      models: INTERACTION_MODEL_CATALOG,
      companions: ALL_SIX_GOTCHI_IDS.map((id) => ({
        id,
        ...GOTCHI_SUMMARY_CATALOG[id],
      })),
    });
  });

  app.post('/api/interactions/companion', async (req, res) => {
    const rawInput = typeof req.body?.input === 'string' ? req.body.input.trim() : '';
    if (!rawInput) {
      return res.status(400).json({ error: 'Please provide an input message for your Gotchi companion.' });
    }
    if (rawInput.length > 3000) {
      return res.status(400).json({ error: 'Input message is too long. Please keep requests under 3,000 characters.' });
    }

    if (containsRestrictedOffensiveIntent(rawInput) && !isDefensiveCyberEducationQuery(rawInput)) {
      return res.status(400).json({
        code: 'DEFENSIVE_SAFETY_GUARD',
        error: 'PlatyPi only assists with defensive monitoring, authorized auditing, and cyber education.',
      });
    }

    const safetyFindings = scanScriptSafety(rawInput);
    if (safetyFindings.length > 0 && !isDefensiveCyberEducationQuery(rawInput)) {
      return res.status(400).json({
        code: 'DEFENSIVE_SAFETY_GUARD',
        error: safetyFindings[0] || 'Input blocked by PlatyPi defensive safety rules.',
      });
    }

    const companionId = normalizeGotchiCompanionId(req.body?.companionId);
    const modelCheck = resolveInteractionModelId(req.body?.model);
    if (!modelCheck.ok) {
      return res.status(400).json({ error: modelCheck.error });
    }

    const rawPrevId =
      typeof req.body?.previousInteractionId === 'string'
        ? req.body.previousInteractionId.trim()
        : '';
    if (rawPrevId && !validateInteractionId(rawPrevId)) {
      return res.status(400).json({ error: 'Invalid previousInteractionId format.' });
    }

    const rawThinking = typeof req.body?.thinkingLevel === 'string' ? req.body.thinkingLevel.trim().toLowerCase() : '';
    const allowedThinking = new Set<InteractionThinkingLevel>(['minimal', 'low', 'medium', 'high', 'xhigh']);
    const thinkingLevel = allowedThinking.has(rawThinking as InteractionThinkingLevel)
      ? (rawThinking as InteractionThinkingLevel)
      : undefined;

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        code: 'GEMINI_KEY_MISSING',
        error:
          'GEMINI_API_KEY is not configured on the server. Create one at https://aistudio.google.com/apikey and add it in Settings > Secrets.',
      });
    }

    const systemInstruction =
      COMPANION_PERSONAS[companionId] || COMPANION_PERSONAS.platygotchi;
    const interactionCacheKey = !rawPrevId
      ? normalizeAiCacheKey(['interactions', companionId, modelCheck.model, rawInput])
      : '';
    if (interactionCacheKey) {
      const cached = interactionResponseCache.get(interactionCacheKey);
      if (cached) {
        return res.status(200).json({
          ok: true,
          cached: true,
          interactionId: null,
          previousInteractionId: null,
          companionId: cached.companionId,
          companionName: cached.companionName,
          model: `${cached.model} (cache · $0)`,
          reply: cached.reply,
        });
      }
    }

    const payload = buildCompanionInteractionPayload({
      model: modelCheck.model,
      companionId,
      systemInstruction,
      input: rawInput,
      previousInteractionId: rawPrevId || undefined,
      thinkingLevel,
      maxOutputTokens: ZERO_COST_ASSISTANT_MAX_OUTPUT_TOKENS,
    });

    try {
      const interaction = await withGeminiRetry(() =>
        ai.interactions.create(payload as unknown as Parameters<typeof ai.interactions.create>[0])
      );
      const reply = extractAllModelOutputText(interaction);
      aiCostStats.cloudCalls += 1;
      if (interactionCacheKey && reply) {
        interactionResponseCache.set(interactionCacheKey, {
          companionId,
          companionName: GOTCHI_SUMMARY_CATALOG[companionId].name,
          model: modelCheck.model,
          reply,
        });
      }
      return res.status(200).json({
        ok: true,
        cached: false,
        interactionId:
          interaction && typeof interaction === 'object' && 'id' in interaction
            ? String((interaction as { id?: unknown }).id || '')
            : null,
        previousInteractionId: rawPrevId || null,
        companionId,
        companionName: GOTCHI_SUMMARY_CATALOG[companionId].name,
        model: modelCheck.model,
        reply,
      });
    } catch (err: unknown) {
      const mapped = mapGeminiApiError(err, 'Interactions API');
      return res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
      });
    }
  });

  app.post('/api/assistant', async (req, res) => {
    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const companion = typeof req.body?.companion === 'string' ? req.body.companion : 'platygotchi';
    const rawTarget = typeof req.body?.targetLanguage === 'string' ? req.body.targetLanguage : 'Auto';
    const allowedTargets = new Set(['Auto', 'DuckyScript', 'GS', 'PowerShell', 'JSON', 'Bash', 'Wireshark']);
    const targetLanguage = allowedTargets.has(rawTarget) ? rawTarget : 'Auto';

    const rawRoutingMode = typeof req.body?.routingMode === 'string' ? req.body.routingMode : 'auto';
    const routingMode: HybridRoutingMode =
      rawRoutingMode === 'local-only' || rawRoutingMode === 'cloud-heavy' ? rawRoutingMode : 'auto';
    const explicitSensitive = Boolean(req.body?.sensitiveData);

    if (!rawPrompt) {
      return res.status(400).json({ error: 'Please enter a plain-English defensive question or diagnostic goal.' });
    }

    if (rawPrompt.length > 3000) {
      return res.status(400).json({ error: 'Prompt is too long. Please keep requests under 3,000 characters.' });
    }

    const mentionsPosixShell =
      /(~ \$|~\/downloads|\btermux\b|\bandroid\b|\blinux\b|\bkali\b|\bparrot\b|\bbash\b|\bubuntu\b|\bdebian\b|\braspberry\b|\bmacos\b|command not found|did you mean:|Write-Host: command not found|wlan\.rsn\.akms)/i.test(
        rawPrompt
      );

    const bondContext =
      req.body?.bondContext && typeof req.body.bondContext === 'object'
        ? (req.body.bondContext as Partial<CompanionIntelligenceContextPayload>)
        : null;

    if (containsRestrictedOffensiveIntent(rawPrompt) && !isDefensiveCyberEducationQuery(rawPrompt)) {
      const effectiveFallbackTarget =
        targetLanguage === 'Auto' && mentionsPosixShell ? 'Bash' : targetLanguage;
      const safeFallbackCode =
        effectiveFallbackTarget === 'DuckyScript'
          ? `REM PlatyPi Defensive Alternative: Local Firewall Check\nDEFAULT_DELAY 120\nDELAY 500\nGUI r\nDELAY 750\nSTRING powershell -NoExit -Command "Get-NetFirewallProfile | Select-Object Name,Enabled | Format-Table -AutoSize"\nENTER`
          : effectiveFallbackTarget === 'Bash'
          ? `# Verify Android Termux / Kali / Linux listening ports & Wi-Fi state (Bash ~ $)\nif command -v termux-wifi-connectioninfo >/dev/null 2>&1; then termux-wifi-connectioninfo; fi\nif command -v ufw >/dev/null 2>&1; then sudo -n ufw status verbose 2>/dev/null || echo "ufw installed"; fi\nss -tuln 2>/dev/null || netstat -an | grep LISTEN`
          : effectiveFallbackTarget === 'GS'
          ? `function logDefensiveHygieneAudit() {\n  Logger.log('PlatyPi Defensive Check: Verify WPA3-SAE and Windows Firewall Enabled = True');\n}`
          : effectiveFallbackTarget === 'JSON'
          ? JSON.stringify(
              {
                schema: 'platypi.payload.v1',
                title: 'Defensive Alternative: Local Firewall & Wi-Fi Check',
                mode: 'read-only-defensive',
                platform: 'windows',
                defaultDelayMs: 100,
                steps: [
                  { action: 'delay', ms: 400 },
                  {
                    action: 'command',
                    shell: 'powershell',
                    value: 'Get-NetFirewallProfile | Select-Object Name, Enabled, DefaultInboundAction',
                  },
                  { action: 'command', shell: 'powershell', value: 'netsh wlan show interfaces' },
                ],
              },
              null,
              2
            )
          : `# Verify local firewall profiles and active Wi-Fi encryption (read-only)\nGet-NetFirewallProfile | Select-Object Name, Enabled, DefaultInboundAction\nnetsh wlan show interfaces`;

      return res.status(200).json({
        redirected: true,
        title: 'Defensive Alternative: Local Network & Privacy Audit',
        shell: effectiveFallbackTarget === 'Auto' ? 'PowerShell' : effectiveFallbackTarget,
        explanation:
          'PlatyPi is strictly a defensive and educational workspace. Offensive attacks, credential cracking, spoofing, or unauthorized device control are disabled. Instead, here is a safe read-only audit script for your own machine.',
        code: safeFallbackCode,
        safetyChecklist: [
          'Confirm all three Windows Firewall profiles show Enabled = True.',
          'Verify your home Wi-Fi connection reports WPA3-Personal or WPA2-Personal (CCMP/GCMP).',
          'Run the PlatyPi Dry-Run Sandbox check before testing any script manually on your Windows machine.',
        ],
        routeInfo: {
          destination: 'offline-fallback',
          engineLabel: 'Defensive Guardrail',
          reason: 'Blocked offensive intent locally before any model call.',
          sensitiveDetected: false,
          sensitiveReasons: [],
        },
      });
    }

    const companionActorId: GotchiActorId = (
      companion in DEFAULT_GOTCHI_OLLAMA_MODELS ? companion : 'platygotchi'
    ) as GotchiActorId;
    const ollamaOverrides = normalizeGotchiOllamaOverrides(req.body?.ollamaModelOverrides);
    const desiredOllamaModelTag =
      ollamaOverrides[companionActorId] ?? DEFAULT_GOTCHI_OLLAMA_MODELS[companionActorId];

    const assistantCacheKey = normalizeAiCacheKey([
      'assistant',
      companionActorId,
      targetLanguage,
      desiredOllamaModelTag,
      rawPrompt,
    ]);
    if (routingMode !== 'cloud-heavy' && !explicitSensitive) {
      const cachedAssistant = assistantResponseCache.get(assistantCacheKey);
      if (
        cachedAssistant &&
        !isPlaceholderExplanation(cachedAssistant.explanation) &&
        cachedAssistant.explanation.trim().length >= 24
      ) {
        return res.status(200).json({
          redirected: false,
          cached: true,
          title: cachedAssistant.title,
          shell: cachedAssistant.shell,
          explanation: cachedAssistant.explanation,
          code: cachedAssistant.code,
          safetyChecklist: cachedAssistant.safetyChecklist,
          routeInfo: {
            destination: 'local-llama',
            engineLabel: `Zero-Cost Response Cache ($0 · ${cachedAssistant.sourceEngine})`,
            reason: 'Matched cached response — delivered instantly at $0.00 and 0 AI tokens.',
            sensitiveDetected: false,
            sensitiveReasons: [],
          },
          coinCharge: { coinsCharged: 0, paidFrom: 'local-free' },
          wallet: buildPublicWalletSnapshot(),
        });
      }
    }

    const ai = getGeminiClient();
    const llamaUrl = getLoopbackLlamaUrl();
    const ollamaUrl = getLoopbackOllamaUrl();
    const [rawLlamaOnline, ollamaProbe] = await Promise.all([
      probeLlamaCpp(llamaUrl),
      probeOllama(ollamaUrl),
    ]);
    const ollamaResolution = resolveGotchiOllamaModel(
      companionActorId,
      ollamaProbe.models,
      ollamaOverrides
    );
    const shouldPreferOllamaSpecialist = Boolean(
      ollamaResolution.selectedModel &&
        (ollamaResolution.matchedSpecialist ||
          ollamaResolution.hasExplicitOverride ||
          !rawLlamaOnline)
    );
    const localLlamaOnline = rawLlamaOnline || ollamaProbe.online;

    const decision = decideHybridRoute({
      prompt: rawPrompt,
      routingMode,
      explicitSensitive,
      localLlamaOnline,
      cloudConfigured: Boolean(ai),
      isOnline: true,
    });

    const persona = COMPANION_PERSONAS[companion] ?? COMPANION_PERSONAS.platygotchi;
    const directQuestion = isDirectQuestionPrompt(rawPrompt);
    const formatGuidance =
      targetLanguage === 'DuckyScript'
        ? 'Format the code strictly in clean, benign DuckyScript syntax (REM, DEFAULT_DELAY, DELAY 750 after GUI r, STRING, ENTER) that opens read-only Windows diagnostics (like Get-NetFirewallProfile or netsh wlan show interfaces) on the user\'s own machine.'
        : targetLanguage === 'GS'
        ? 'Format the code strictly in clean Google Apps Script (.gs) JavaScript syntax (with a named function and Logger.log output) for defensive audit logging, checklist documentation, or IT hygiene reporting.'
        : targetLanguage === 'JSON'
        ? 'Format the code strictly as a pretty-printed, valid JSON string using schema "platypi.payload.v1" with keys schema, title, mode ("read-only-defensive"), platform ("windows"), defaultDelayMs, and steps (an array of safe delay/hotkey/command objects).'
        : targetLanguage === 'Bash' || (targetLanguage === 'Auto' && mentionsPosixShell)
        ? 'Format the code STRICTLY as standard Android Termux / Kali / Parrot / Linux / Raspberry Pi / macOS Bash (~ $ shell) commands (prefer termux-wifi-connectioninfo for Android Termux, nmcli/iw/ss/ufw for Kali/Parrot/Linux, or ip -br addr fallback). NEVER emit Windows-only PowerShell cmdlets (Get-NetFirewallProfile, Select-Object, Format-Table, Write-Host, netsh wlan), and NEVER emit a bare Wireshark display filter by itself as a shell command — wrap packet filters inside `tshark -r capture.pcap -Y \'...\'`!'
        : targetLanguage === 'PowerShell'
        ? 'Format the code strictly as a safe, read-only Windows PowerShell diagnostic script (always specify full cmdlets like Get-NetFirewallProfile, never truncated names, and note it requires Windows PowerShell rather than ~ $ Termux/Bash).'
        : directQuestion
        ? 'This is a direct conceptual or technical question: put a thorough, clear 1-to-2 paragraph written-out explanation directly answering the user\'s question inside the "explanation" field (never output a generic stub like "Defensive Answer"), use shell "Guide" unless they specifically asked for PowerShell/Bash, and optionally provide a concise read-only verification command in "code" (or "" if purely conceptual).'
        : 'Choose the most helpful safe syntax matching the user OS (PowerShell for Windows only, or Bash for ~ $ Android Termux/Kali/Parrot/Linux/macOS, plus JSON, Wireshark, DuckyScript, or GS). Always clarify in the title and explanation which exact place to run it (e.g. "Wireshark GUI Display Filter bar ONLY — do NOT paste into ~ $ Termux/Bash; use tshark -r capture.pcap -Y ... in terminal", or "Windows PowerShell PS> ONLY", or "Termux/Linux ~ $ Bash").';

    const bondIntelligenceAugment = formatCompanionIntelligenceSystemAugment(bondContext);
    const systemInstruction = `${persona}
You assist users inside PlatyPi, a strictly DEFENSIVE, ETHICAL, and EDUCATIONAL cybersecurity & cyber-pet workspace covering Authorized Red Team / Purple Team modeling, Blue Team SOC/DFIR detection engineering, and Ethical Hacking (RoE, OWASP, CVSS, responsible disclosure).
${bondIntelligenceAugment ? `\n${bondIntelligenceAugment}\n` : ''}
${formatGuidance}
Strict safety & intelligence boundaries:
- Always provide deeply technical, accurate cybersecurity mastery: cite real MITRE ATT&CK IDs, OWASP categories, real-world industry tools (Wireshark/tshark, BlueZ, Sysmon/Sigma/Suricata, Amass, Burp Suite, Nmap, Binwalk/Ghidra/Volatility 3, plus defensive detection & authorized policy context for Ettercap and John the Ripper/Hashcat), and concrete hardening steps.
- NEVER return a bare label like "Defensive Answer" without a complete written explanation. Always populate "explanation" with multiple clear, informative sentences that directly answer the operator's question.
- If a multi-tiered problem extends beyond your specialty and sibling Gotchis are listed in your Squad Awareness context, explicitly address your own layer first and call in the recruited Gotchi teammates by name to show how the squad solves each tier together.
- When discussing Red Team, Ethical Hacking, or dual-use tools (such as Ettercap, John the Ripper, Hashcat, or Metasploit), frame strictly around authorized labs, written Rules of Engagement (RoE), password-policy resilience, and ALWAYS pair mechanics with Blue Team detection and code/config remediation.
- ONLY provide read-only diagnostic commands, detection queries, Sigma/Wireshark/tshark rules, benign IT automation macros, structured defensive JSON payloads, Google Apps Script (.gs) audit helpers, Bluetooth GATT explanations, or hardening checklists for authorized devices.
- NEVER provide unauthorized exploitation steps, hidden background payloads, ExecutionPolicy bypass, disabling security tools, packet injection, deauthentication scripts, live MITM attack commands, spoofing attacks, unauthorized credential cracking, malware, or unauthorized access to third-party devices.
- Keep responses warm, bonded, thorough, practical, and easy to read in plain English.`;

    // Route 1: Zero-Cost Built-In Gotchi Playbook when local LLM is stopped and Local-Only / Offline
    if (decision.destination === 'offline-fallback') {
      const offlineReply = buildZeroCostGotchiReply({
        prompt: rawPrompt,
        companionId: companion,
        targetLanguage,
      });
      aiCostStats.offlinePlaybookCalls += 1;
      return res.status(200).json({
        redirected: false,
        title: offlineReply.title,
        shell: offlineReply.shell,
        explanation: offlineReply.explanation,
        code: offlineReply.code,
        safetyChecklist: offlineReply.safetyChecklist,
        routeInfo: {
          ...decision,
          engineLabel: 'Zero-Cost Built-In Gotchi Playbook ($0 Offline)',
        },
        coinCharge: { coinsCharged: 0, paidFrom: 'local-free' },
        wallet: buildPublicWalletSnapshot(),
      });
    }

    // Route 2: Local Ollama (:11434 per-Gotchi specialist) or llama.cpp (:8080) — always 0 Coins / $0 Free
    if (decision.destination === 'local-llama') {
      try {
        const localRes = await callLocalLlamaAssistant(rawPrompt, systemInstruction, targetLanguage, {
          localLlamaOnline: rawLlamaOnline,
          useOllamaModel: ollamaResolution.selectedModel,
          preferOllama: shouldPreferOllamaSpecialist,
          companionName: companionActorId,
        });
        const routeLabel = localRes.viaOllama
          ? `Local Ollama (${localRes.viaOllama} · ${companionActorId} · $0)`
          : localRes.viaPythonRouter
          ? 'USB Python Router -> Local llama.cpp (:8080 · $0)'
          : decision.engineLabel;
        aiCostStats.localFreeCalls += 1;
        assistantResponseCache.set(assistantCacheKey, {
          title: localRes.title,
          shell: localRes.shell,
          explanation: localRes.explanation,
          code: localRes.code,
          safetyChecklist: localRes.safetyChecklist,
          sourceEngine: routeLabel,
        });
        const usageEntry: AiUsageEventSummary = {
          id: `u-${Date.now()}`,
          timestamp: new Date().toISOString(),
          companion: companionActorId,
          routeLabel,
          coinsCharged: 0,
          paidFrom: 'local-free',
        };
        saveWalletLedger({
          ...walletLedger,
          recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
        });
        return res.status(200).json({
          redirected: false,
          title: localRes.title,
          shell: localRes.shell,
          explanation: localRes.explanation,
          code: localRes.code,
          safetyChecklist: localRes.safetyChecklist,
          routeInfo: {
            ...decision,
            engineLabel: routeLabel,
            parseMode: localRes.parseMode,
            ollamaSpecialist: ollamaResolution,
          },
          coinCharge: { coinsCharged: 0, paidFrom: 'local-free' },
          wallet: buildPublicWalletSnapshot(),
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Local LLM request failed.';
        return res.status(502).json({
          error: `${msg} Ensure llama-server (${llamaUrl}) or Ollama (${ollamaUrl}) is listening.`,
          routeInfo: { ...decision, ollamaSpecialist: ollamaResolution },
          wallet: buildPublicWalletSnapshot(),
        });
      }
    }

    // Route 3: Frontier Cloud ("Big Model AI") — enforce monthly free Coin quota & Urban Poacher Tokens
    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const plannedCoinCost = calculateBigAiCoinCost({
      destination: decision.destination,
      bigFlagUsed: decision.bigFlagUsed,
      routingMode,
    });
    const quota = evaluateAiQuota(walletLedger, plannedCoinCost);
    if (!quota.allowed) {
      // Seamless zero-coin local fallback when Auto Hybrid + local llama.cpp / Ollama is online
      if (routingMode === 'auto' && !decision.bigFlagUsed && localLlamaOnline) {
        try {
          const localRes = await callLocalLlamaAssistant(rawPrompt, systemInstruction, targetLanguage, {
            localLlamaOnline: rawLlamaOnline,
            useOllamaModel: ollamaResolution.selectedModel,
            preferOllama: shouldPreferOllamaSpecialist,
            companionName: companionActorId,
          });
          return res.status(200).json({
            redirected: false,
            title: localRes.title,
            shell: localRes.shell,
            explanation: localRes.explanation,
            code: localRes.code,
            safetyChecklist: localRes.safetyChecklist,
            routeInfo: {
              destination: 'local-llama',
              engineLabel: localRes.viaOllama
                ? `Local Ollama (${localRes.viaOllama} · Quota Auto-Save)`
                : 'Local llama.cpp (Monthly Cloud Quota Auto-Save)',
              reason:
                'Monthly free Big Model AI coin cap reached — handled 100% locally at 0 Coin cost.',
              sensitiveDetected: false,
              sensitiveReasons: [],
              parseMode: localRes.parseMode,
              ollamaSpecialist: ollamaResolution,
            },
            coinCharge: { coinsCharged: 0, paidFrom: 'local-free' },
            wallet: buildPublicWalletSnapshot(),
          });
        } catch {
          // Fall through to 402 response
        }
      }
      const pauseEstimate = buildZeroOverdraftPauseEstimate({
        taskLabel: 'AI Big Brain Assistant Task',
        requiredUpc: quota.costCoins,
        availableUpc: quota.totalAvailableCoins,
        rate: getLiveAiBigBrainRate(),
      });
      return res.status(402).json({
        paused: true,
        code: 'MONTHLY_COIN_LIMIT_REACHED',
        error: pauseEstimate.message,
        pauseEstimate,
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    if (!ai) {
      return res.status(503).json({
        error:
          'Frontier Cloud API key is not configured and local llama.cpp (:8080) is offline. Start llama-server locally or use Offline Studio recipes.',
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    try {
      // Strictly forward ONLY the sanitized (redacted) prompt to the cloud API
      const cloudPrompt = decision.sanitizedPrompt || rawPrompt;
      const aiBrainTier = normalizeAiBrainTier(req.body?.aiBrainTier);
      const tierCfg = resolveAiBrainTierConfig({
        tier: aiBrainTier,
        bigFlagUsed: decision.bigFlagUsed || routingMode === 'cloud-heavy',
      });
      const thinkingEnum =
        tierCfg.thinkingMode === 'medium'
          ? ThinkingLevel.MEDIUM
          : tierCfg.thinkingMode === 'low'
          ? ThinkingLevel.LOW
          : ThinkingLevel.MINIMAL;
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: tierCfg.cloudModel,
          contents: cloudPrompt,
          config: {
            systemInstruction,
            maxOutputTokens: tierCfg.maxOutputTokens,
            thinkingConfig: { thinkingLevel: thinkingEnum },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description:
                    'Descriptive topic title summarizing the answer or guidance (never a generic "Defensive Answer" label).',
                },
                shell: {
                  type: Type.STRING,
                  description: 'Target syntax: Guide, DuckyScript, GS, PowerShell, JSON, Bash, or Wireshark.',
                },
                explanation: {
                  type: Type.STRING,
                  description: directQuestion
                    ? 'Complete, well-written 1-to-2 paragraph plain-English explanation directly answering the user question with concrete technical mechanics and defender takeaways.'
                    : 'Clear 3-5 sentence plain-English explanation answering the request and explaining what the safe guidance/command does.',
                },
                code: {
                  type: Type.STRING,
                  description: directQuestion
                    ? 'Optional safe read-only verification command matching the question, or empty string if a purely conceptual answer.'
                    : 'Safe, read-only script in the requested syntax.',
                },
                safetyChecklist: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '2 to 4 concise, actionable takeaways or safe verification steps.',
                },
              },
              required: ['title', 'shell', 'explanation', 'code', 'safetyChecklist'],
            },
          },
        })
      );

      const text = (response.text ?? '').trim();
      if (!text) {
        return res.status(502).json({
          error: 'Frontier Cloud API returned an empty response. Please try rephrasing your question.',
          wallet: buildPublicWalletSnapshot(),
        });
      }

      const parsed = JSON.parse(text) as Record<string, unknown>;
      aiCostStats.cloudCalls += 1;
      const offlineSupplement = buildZeroCostGotchiReply({
        prompt: rawPrompt,
        companionId: companion,
        targetLanguage,
      });

      const rawParsedTitle = typeof parsed.title === 'string' ? parsed.title.trim() : '';
      const rawParsedExplanation = [
        parsed.explanation,
        parsed.answer,
        parsed.response,
        parsed.summary,
        parsed.guidance,
        parsed.description,
      ]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .find((v) => v.length > 0 && !isPlaceholderExplanation(v));

      const finalChecklist =
        Array.isArray(parsed.safetyChecklist) && parsed.safetyChecklist.length > 0
          ? parsed.safetyChecklist.map(String)
          : offlineSupplement.safetyChecklist;

      const finalExplanation =
        rawParsedExplanation && rawParsedExplanation.length >= 20
          ? rawParsedExplanation
          : offlineSupplement.explanation;

      const finalTitle =
        rawParsedTitle && !isPlaceholderExplanation(rawParsedTitle)
          ? rawParsedTitle
          : offlineSupplement.title;

      const finalShell =
        typeof parsed.shell === 'string' && parsed.shell.trim()
          ? parsed.shell.trim()
          : targetLanguage === 'Auto'
          ? offlineSupplement.shell
          : targetLanguage;

      const finalCode =
        typeof parsed.code === 'string'
          ? parsed.code
          : parsed.code !== undefined
          ? JSON.stringify(parsed.code, null, 2)
          : '';

      if (finalExplanation && !isPlaceholderExplanation(finalExplanation)) {
        assistantResponseCache.set(assistantCacheKey, {
          title: finalTitle,
          shell: finalShell,
          explanation: finalExplanation,
          code: finalCode,
          safetyChecklist: finalChecklist,
          sourceEngine: tierCfg.cloudModel,
        });
      }

      const charged = applyAiCoinCharge(walletLedger, plannedCoinCost);
      const paidFrom: AiUsageEventSummary['paidFrom'] =
        charged.evaluation.wouldUsePurchasedTokens > 0 ? 'purchased-tokens' : 'free-monthly';
      const usageEntry: AiUsageEventSummary = {
        id: `u-${Date.now()}`,
        timestamp: new Date().toISOString(),
        companion,
        routeLabel: decision.engineLabel,
        coinsCharged: charged.evaluation.costCoins,
        paidFrom,
      };
      if (charged.evaluation.costCoins > 0) {
        const { nextLedger: assistNextLedger } = appendSealedPoacherReceipt(
          {
            ...charged.nextWallet,
            recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
          },
          {
            txType: 'coins-for-ai',
            agentId: 'upc-ai-compute-agent',
            fromParty: 'Operator Wallet',
            toParty: `Big Brain AI (${companion})`,
            usdCents: quotePoacherCoinsToUsd(charged.evaluation.costCoins).usdCents,
            poacherCoins: charged.evaluation.costCoins,
            coinDirection: 'debit',
            goodsCategory: 'ai-compute',
            goodsDescription: `AI Script & Assistant Session: ${decision.engineLabel}`,
            escrowStatus: 'verified-settled',
            externalPaymentRef: usageEntry.id,
          }
        );
        saveWalletLedger(assistNextLedger);
      } else {
        saveWalletLedger({
          ...charged.nextWallet,
          recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
        });
      }

      return res.status(200).json({
        redirected: false,
        title: finalTitle,
        shell: finalShell,
        explanation: finalExplanation,
        code: finalCode,
        safetyChecklist: finalChecklist,
        routeInfo: decision,
        coinCharge: {
          coinsCharged: charged.evaluation.costCoins,
          paidFrom,
        },
        wallet: buildPublicWalletSnapshot(),
      });
    } catch (err: unknown) {
      // Seamless hotspot failover: if cloud fails and local llama.cpp / Ollama is online, fall back locally at 0 coins!
      if (localLlamaOnline) {
        try {
          const localRes = await callLocalLlamaAssistant(rawPrompt, systemInstruction, targetLanguage, {
            localLlamaOnline: rawLlamaOnline,
            useOllamaModel: ollamaResolution.selectedModel,
            preferOllama: shouldPreferOllamaSpecialist,
            companionName: companionActorId,
          });
          return res.status(200).json({
            redirected: false,
            title: localRes.title,
            shell: localRes.shell,
            explanation: localRes.explanation,
            code: localRes.code,
            safetyChecklist: localRes.safetyChecklist,
            routeInfo: {
              destination: 'local-llama',
              engineLabel: localRes.viaOllama
                ? `Local Ollama (${localRes.viaOllama} · Cloud Failover)`
                : 'Local llama.cpp (Cloud Failover)',
              reason:
                'Frontier cloud unavailable — seamlessly failed over to local loopback AI at 0 Coins.',
              sensitiveDetected: false,
              sensitiveReasons: [],
              parseMode: localRes.parseMode,
              ollamaSpecialist: ollamaResolution,
            },
            coinCharge: { coinsCharged: 0, paidFrom: 'local-free' },
            wallet: buildPublicWalletSnapshot(),
          });
        } catch {
          // Fall through to structured cloud classification
        }
      }
      const mapped = mapGeminiApiError(err, 'Hybrid AI Assistant');
      return res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }
  });

  app.post('/api/convert-command', async (req, res) => {
    const rawInput = typeof req.body?.input === 'string' ? req.body.input.trim() : '';
    const rawRoutingMode = typeof req.body?.routingMode === 'string' ? req.body.routingMode : 'auto';
    const routingMode: HybridRoutingMode =
      rawRoutingMode === 'local-only' || rawRoutingMode === 'cloud-heavy' ? rawRoutingMode : 'auto';
    const explicitSensitive = Boolean(req.body?.sensitiveData);

    if (!rawInput) {
      return res.status(400).json({ error: 'Paste a command, error output, or code snippet to convert.' });
    }
    if (rawInput.length > 3000) {
      return res.status(400).json({ error: 'Input is too long. Please keep snippets under 3,000 characters.' });
    }

    const safetyFindings = scanScriptSafety(rawInput);
    if (safetyFindings.length > 0 || containsRestrictedOffensiveIntent(rawInput)) {
      return res.status(400).json({
        blocked: true,
        error:
          safetyFindings[0] ||
          'PlatyPi blocks offensive, credential-cracking, or destructive command conversions.',
        wallet: buildPublicWalletSnapshot(),
      });
    }

    const rawCompanion = typeof req.body?.companion === 'string' ? req.body.companion : 'platygotchi';
    const companionActorId: GotchiActorId = (
      rawCompanion in DEFAULT_GOTCHI_OLLAMA_MODELS ? rawCompanion : 'platygotchi'
    ) as GotchiActorId;
    const ollamaOverrides = normalizeGotchiOllamaOverrides(req.body?.ollamaModelOverrides);
    const desiredOllamaTag =
      ollamaOverrides[companionActorId] ?? DEFAULT_GOTCHI_OLLAMA_MODELS[companionActorId];

    const convertCacheKey = normalizeAiCacheKey(['convert', companionActorId, desiredOllamaTag, rawInput]);
    if (routingMode !== 'cloud-heavy' && !explicitSensitive) {
      const cachedConv = convertResponseCache.get(convertCacheKey);
      if (cachedConv) {
        return res.status(200).json({
          cached: true,
          detectedSource: cachedConv.detectedSource,
          summary: cachedConv.summary,
          conversions: cachedConv.conversions,
          routeInfo: {
            destination: 'local-llama',
            engineLabel: `Zero-Cost Response Cache ($0 · ${cachedConv.sourceEngine})`,
            reason: 'Matched cached 10-language translation — delivered instantly at $0.00.',
            sensitiveDetected: false,
            sensitiveReasons: [],
          },
          coinCharge: { coinsCharged: 0, paidFrom: 'local-free' },
          wallet: buildPublicWalletSnapshot(),
        });
      }
    }

    const ai = getGeminiClient();
    const llamaUrl = getLoopbackLlamaUrl();
    const ollamaUrl = getLoopbackOllamaUrl();
    const [rawLlamaOnline, ollamaProbe] = await Promise.all([
      probeLlamaCpp(llamaUrl),
      probeOllama(ollamaUrl),
    ]);
    const ollamaResolution = resolveGotchiOllamaModel(
      companionActorId,
      ollamaProbe.models,
      ollamaOverrides
    );
    const preferOllama = Boolean(
      ollamaResolution.selectedModel &&
        (ollamaResolution.matchedSpecialist ||
          ollamaResolution.hasExplicitOverride ||
          !rawLlamaOnline)
    );
    const localLlamaOnline = rawLlamaOnline || ollamaProbe.online;

    const decision = decideHybridRoute({
      prompt: rawInput,
      routingMode,
      explicitSensitive,
      localLlamaOnline,
      cloudConfigured: Boolean(ai),
      isOnline: true,
    });

    if (decision.destination === 'offline-fallback') {
      return res.status(503).json({
        error: decision.reason,
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    const conversionInstruction = `You convert safe, defensive, educational commands or code snippets inside PlatyPi into equivalent idiomatic commands across all 10 top terminal shells and coding languages:
- bash (Linux / Kali / Parrot / Android Termux ~ $)
- powershell (Windows PowerShell PS>)
- cmd (Windows Command Prompt C:\\>)
- zsh (macOS / Kali Zsh %)
- python (Python 3 using standard library like subprocess/platform/os)
- javascript (Node.js ESM using node:child_process or native JS)
- gs (Google Apps Script .gs using Logger.log)
- go (Go package main using os/exec or stdlib)
- rust (Rust fn main() using std::process::Command or stdlib)
- csharp (C# .NET using System.Diagnostics.ProcessStartInfo or Console)

Rules:
- Strip any pasted terminal prompts (~ $, PS C:\\>) or "command not found" error noise, and repair obvious clipped names (e.g. et-NetFirewallProfile -> Get-NetFirewallProfile, an.fc -> wlan.fc).
- If the input is a Wireshark display filter, wrap it safely with tshark -r capture.pcap -Y '...' for terminal shells and programmatic runners.
- Use idiomatic native equivalents across OSes where possible (e.g., ufw/ss on Bash, Get-NetFirewallProfile on PowerShell, netsh advfirewall on CMD, diskutil/socketfilterfw on macOS Zsh).
- STRICT DEFENSIVE BOUNDARY: Never generate offensive, credential-cracking, reverse-shell, or destructive code.`;

    // Zero-Cost Local-First conversion via Ollama (:11434) or llama.cpp (:8080) before touching cloud
    if (decision.destination === 'local-llama' && localLlamaOnline) {
      try {
        const useOllamaForConvert = Boolean(preferOllama && ollamaResolution.selectedModel);
        const endpoint = useOllamaForConvert
          ? `${ollamaUrl}/v1/chat/completions`
          : `${llamaUrl}/v1/chat/completions`;
        const localModel = useOllamaForConvert
          ? (ollamaResolution.selectedModel || 'local-gguf')
          : 'local-gguf';
        const lResp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: localModel,
            messages: [
              {
                role: 'system',
                content: `${conversionInstruction}\nReturn ONLY valid JSON with keys: detectedSource, summary, and conversions ({ bash, powershell, cmd, zsh, python, javascript, gs, go, rust, csharp }).`,
              },
              { role: 'user', content: `Convert this pasted input into all 10 target languages:\n\n${rawInput}` },
            ],
            temperature: 0.1,
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (lResp.ok) {
          const lData = (await lResp.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const rawOut = String(lData.choices?.[0]?.message?.content ?? '')
            .replace(/<think>[\s\S]*?<\/think>/gi, '')
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();
          const parsedLocal = JSON.parse(rawOut) as {
            detectedSource?: string;
            summary?: string;
            conversions?: Record<string, unknown>;
          };
          if (parsedLocal?.conversions && typeof parsedLocal.conversions === 'object') {
            const allText = Object.values(parsedLocal.conversions)
              .filter((v): v is string => typeof v === 'string')
              .join('\n');
            if (scanScriptSafety(allText).length === 0 && !containsRestrictedOffensiveIntent(allText)) {
              const localLabel = useOllamaForConvert
                ? `Local Ollama (${localModel} · $0)`
                : 'Local llama.cpp (:8080 · $0)';
              aiCostStats.localFreeCalls += 1;
              convertResponseCache.set(convertCacheKey, {
                detectedSource: parsedLocal.detectedSource || 'Local AI Detected',
                summary: parsedLocal.summary || 'Translated across 10 languages 100% locally ($0).',
                conversions: parsedLocal.conversions,
                sourceEngine: localLabel,
              });
              return res.status(200).json({
                detectedSource: parsedLocal.detectedSource || 'Local AI Detected',
                summary: parsedLocal.summary || 'Translated across 10 languages 100% locally ($0).',
                conversions: parsedLocal.conversions,
                routeInfo: { ...decision, engineLabel: localLabel },
                coinCharge: { coinsCharged: 0, paidFrom: 'local-free' },
                wallet: buildPublicWalletSnapshot(),
              });
            }
          }
        }
      } catch {
        // Fall through to ultra-low-cost cloud fallback if available
      }
    }

    walletLedger = rolloverWalletMonth(walletLedger, getCurrentMonthKey());
    const plannedCoinCost = calculateBigAiCoinCost({
      destination: decision.destination,
      bigFlagUsed: decision.bigFlagUsed,
      routingMode,
    });

    if (decision.destination !== 'local-llama') {
      const quota = evaluateAiQuota(walletLedger, plannedCoinCost);
      if (!quota.allowed) {
        const pauseEstimate = buildZeroOverdraftPauseEstimate({
          taskLabel: 'AI Smart Command Convert',
          requiredUpc: plannedCoinCost,
          availableUpc: quota.totalAvailableCoins,
          rate: getLiveAiBigBrainRate(),
        });
        return res.status(402).json({
          paused: true,
          code: 'MONTHLY_COIN_LIMIT_REACHED',
          error: pauseEstimate.message,
          pauseEstimate,
          routeInfo: decision,
          wallet: buildPublicWalletSnapshot(),
        });
      }
    }

    if (!ai) {
      return res.status(503).json({
        error:
          'Frontier Cloud API key is not configured for AI Smart Convert. The built-in offline 10-language table remains available immediately.',
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }

    try {
      const sanitizedSnippet = decision.sanitizedPrompt || rawInput;
      const convTierCfg = resolveAiBrainTierConfig({
        tier: normalizeAiBrainTier(req.body?.aiBrainTier),
        bigFlagUsed: decision.bigFlagUsed || routingMode === 'cloud-heavy',
        isConvertRoute: true,
      });
      const convThinkingEnum =
        convTierCfg.thinkingMode === 'medium'
          ? ThinkingLevel.MEDIUM
          : convTierCfg.thinkingMode === 'low'
          ? ThinkingLevel.LOW
          : ThinkingLevel.MINIMAL;

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: convTierCfg.cloudModel,
          contents: `Convert this pasted input into all 10 target languages:\n\n${sanitizedSnippet}`,
          config: {
            systemInstruction: conversionInstruction,
            maxOutputTokens: convTierCfg.maxOutputTokens,
            thinkingConfig: { thinkingLevel: convThinkingEnum },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                detectedSource: { type: Type.STRING },
                summary: { type: Type.STRING },
                conversions: {
                  type: Type.OBJECT,
                  properties: {
                    bash: { type: Type.STRING },
                    powershell: { type: Type.STRING },
                    cmd: { type: Type.STRING },
                    zsh: { type: Type.STRING },
                    python: { type: Type.STRING },
                    javascript: { type: Type.STRING },
                    gs: { type: Type.STRING },
                    go: { type: Type.STRING },
                    rust: { type: Type.STRING },
                    csharp: { type: Type.STRING },
                  },
                  required: [
                    'bash',
                    'powershell',
                    'cmd',
                    'zsh',
                    'python',
                    'javascript',
                    'gs',
                    'go',
                    'rust',
                    'csharp',
                  ],
                },
              },
              required: ['detectedSource', 'summary', 'conversions'],
            },
          },
        })
      );

      const text = (response.text ?? '').trim();
      if (!text) {
        return res.status(502).json({
          error: 'Cloud translator returned an empty response. Please try again.',
          wallet: buildPublicWalletSnapshot(),
        });
      }

      const parsed = JSON.parse(text) as {
        detectedSource?: string;
        summary?: string;
        conversions?: Record<string, unknown>;
      };

      const rawConversions = parsed.conversions ?? {};
      const allOutputText = Object.values(rawConversions)
        .filter((v): v is string => typeof v === 'string')
        .join('\n');
      if (scanScriptSafety(allOutputText).length > 0 || containsRestrictedOffensiveIntent(allOutputText)) {
        return res.status(400).json({
          blocked: true,
          error: 'Translated output was blocked by PlatyPi defensive safety check.',
          wallet: buildPublicWalletSnapshot(),
        });
      }

      aiCostStats.cloudCalls += 1;
      convertResponseCache.set(convertCacheKey, {
        detectedSource: parsed.detectedSource || 'AI Smart Detected',
        summary: parsed.summary || 'Translated across 10 terminal and coding languages.',
        conversions: rawConversions,
        sourceEngine: ZERO_COST_CLOUD_MODEL,
      });

      const charged = applyAiCoinCharge(walletLedger, plannedCoinCost);
      const paidFrom: AiUsageEventSummary['paidFrom'] =
        charged.evaluation.wouldUsePurchasedTokens > 0 ? 'purchased-tokens' : 'free-monthly';
      const usageEntry: AiUsageEventSummary = {
        id: `u-${Date.now()}`,
        timestamp: new Date().toISOString(),
        companion: 'platygotchi',
        routeLabel: `Command Table (${decision.engineLabel})`,
        coinsCharged: charged.evaluation.costCoins,
        paidFrom,
      };
      if (charged.evaluation.costCoins > 0) {
        const { nextLedger: convNextLedger } = appendSealedPoacherReceipt(
          {
            ...charged.nextWallet,
            recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
          },
          {
            txType: 'coins-for-ai',
            agentId: 'upc-ai-compute-agent',
            fromParty: 'Operator Wallet',
            toParty: 'Command Conversion AI',
            usdCents: quotePoacherCoinsToUsd(charged.evaluation.costCoins).usdCents,
            poacherCoins: charged.evaluation.costCoins,
            coinDirection: 'debit',
            goodsCategory: 'ai-compute',
            goodsDescription: usageEntry.routeLabel,
            escrowStatus: 'verified-settled',
            externalPaymentRef: usageEntry.id,
          }
        );
        saveWalletLedger(convNextLedger);
      } else {
        saveWalletLedger({
          ...charged.nextWallet,
          recentUsage: [usageEntry, ...walletLedger.recentUsage].slice(0, 15),
        });
      }

      return res.status(200).json({
        detectedSource: parsed.detectedSource || 'AI Smart Detected',
        summary: parsed.summary || 'Translated across 10 terminal and coding languages.',
        conversions: rawConversions,
        routeInfo: decision,
        coinCharge: {
          coinsCharged: charged.evaluation.costCoins,
          paidFrom,
        },
        wallet: buildPublicWalletSnapshot(),
      });
    } catch (err: unknown) {
      const mapped = mapGeminiApiError(err, 'AI Smart Convert');
      return res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
        routeInfo: decision,
        wallet: buildPublicWalletSnapshot(),
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 5v5 Real Online Multiplayer Cyber Range & Real-Machine KotH (WebSocket + REST)
  // ---------------------------------------------------------------------------
  const MAX_ACTIVE_ROOMS = 40;
  const cyberRangeRooms = new Map<string, ServerCyberRangeRoom>();
  interface WsSessionMeta {
    roomCode: string;
    playerId: string;
    team: CyberTeam;
  }
  const wsSessions = new Map<WebSocket, WsSessionMeta>();

  function generateRoomCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.randomBytes(4);
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
    return `KOTH-${suffix}`;
  }

  function detectLocalPrivateIps(): Array<{ iface: string; ip: string }> {
    const out: Array<{ iface: string; ip: string }> = [];
    try {
      const nets = os.networkInterfaces();
      for (const [iface, addrs] of Object.entries(nets)) {
        if (!addrs) continue;
        for (const a of addrs) {
          if (a.family === 'IPv4' && !a.internal) {
            out.push({ iface, ip: a.address });
          }
        }
      }
    } catch {
      // Ignore interface enumeration errors
    }
    return out.slice(0, 6);
  }

  function pruneStaleEmptyRooms(): void {
    const now = Date.now();
    for (const [code, room] of cyberRangeRooms.entries()) {
      const connectedCount = room.players.filter((p) => p.connected).length;
      const ageMs = now - new Date(room.createdAt).getTime();
      if (connectedCount === 0 && ageMs > 30 * 60_000 && room.phase !== 'active') {
        cyberRangeRooms.delete(code);
      }
    }
  }

  function sendWsJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // Ignore dropped socket during send
      }
    }
  }

  function broadcastRoomState(room: ServerCyberRangeRoom): void {
    for (const [ws, meta] of wsSessions.entries()) {
      if (meta.roomCode !== room.roomCode) continue;
      const player = room.players.find((p) => p.id === meta.playerId);
      const team: CyberTeam = player?.team ?? meta.team;
      meta.team = team;
      sendWsJson(ws, {
        type: 'room:state',
        selfPlayerId: meta.playerId,
        selfTeam: team,
        room: projectRoomForPlayer(room, team, meta.playerId),
      });
    }
  }

  app.get('/api/multiplayer/rooms', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    pruneStaleEmptyRooms();
    const rooms = [...cyberRangeRooms.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(buildRoomDirectorySummary);
    return res.json({
      ok: true,
      rooms,
      hostHint: {
        hostname: os.hostname(),
        platform: process.platform,
        privateIps: detectLocalPrivateIps(),
      },
    });
  });

  app.post('/api/multiplayer/rooms', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    pruneStaleEmptyRooms();
    if (cyberRangeRooms.size >= MAX_ACTIVE_ROOMS) {
      return res.status(429).json({
        error: 'Maximum concurrent multiplayer arenas reached. Join an existing room or try again shortly.',
      });
    }
    let code = generateRoomCode();
    while (cyberRangeRooms.has(code)) {
      code = generateRoomCode();
    }
    const rawMode = String(req.body?.mode ?? 'real-machines');
    const mode: ArenaMode = rawMode === 'sandbox-range' ? 'sandbox-range' : 'real-machines';
    const teamSize = clampTeamSize(req.body?.teamSize ?? 6);
    const rawScenario = String(req.body?.scenarioId ?? 'outback-enterprise');
    const allowedScenarios = RANGE_SCENARIOS.map((s) => s.id);
    const scenarioId: RangeScenarioId = allowedScenarios.includes(rawScenario as RangeScenarioId)
      ? (rawScenario as RangeScenarioId)
      : 'outback-enterprise';

    const room = createCyberRangeRoom({
      roomCode: code,
      name: req.body?.name,
      mode,
      teamSize,
      scenarioId,
      labSubnetHint: req.body?.labSubnetHint,
      durationSec: req.body?.durationSec,
    });
    cyberRangeRooms.set(room.roomCode, room);

    return res.status(201).json({
      ok: true,
      room: buildRoomDirectorySummary(room),
    });
  });

  app.post('/api/multiplayer/rooms/:code/host-heartbeat', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const code = String(req.params.code ?? '').trim().toUpperCase();
    const room = cyberRangeRooms.get(code);
    if (!room) {
      return res.status(404).json({ ok: false, error: 'Multiplayer match room not found.' });
    }
    const result = applyHostBeaconHeartbeat(room, {
      nodeId: String(req.body?.nodeId ?? ''),
      agentSecret: String(req.body?.agentSecret ?? ''),
      kingTeam:
        req.body?.kingTeam === 'red'
          ? 'red'
          : req.body?.kingTeam === 'blue'
          ? 'blue'
          : undefined,
      kingCallsign: typeof req.body?.kingCallsign === 'string' ? req.body.kingCallsign : undefined,
      serviceHealth:
        req.body?.serviceHealth === 'degraded' || req.body?.serviceHealth === 'offline'
          ? req.body.serviceHealth
          : 'online',
      alertMessage: typeof req.body?.alertMessage === 'string' ? req.body.alertMessage : undefined,
    });
    if (!result.ok) {
      return res.status(403).json({ ok: false, error: result.error });
    }
    broadcastRoomState(room);
    return res.json({
      ok: true,
      ownerChanged: Boolean(result.ownerChanged),
      remainingSec: room.remainingSec,
      phase: room.phase,
    });
  });

  // PlatyPiOS Kali CLI Terminal & Bash / Python / JavaScript Code Workbench APIs
  app.get('/api/terminal/status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const snapshot = await getSessionSnapshot(req.query.sessionId);
      return res.json({ ok: true, ...snapshot });
    } catch (err: unknown) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to initialize Kali sandbox session.',
      });
    }
  });

  app.post('/api/terminal/exec', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const command = typeof req.body?.command === 'string' ? req.body.command : '';
      const result = await executeKaliCliCommand(req.body?.sessionId, command);
      return res.json(result);
    } catch (err: unknown) {
      return res.status(400).json({
        ok: false,
        stdout: '',
        stderr: err instanceof Error ? err.message : 'Failed to execute Kali CLI command.',
        exitCode: 1,
      });
    }
  });

  app.post('/api/terminal/run-code', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const rawLang = String(req.body?.language ?? 'bash').toLowerCase();
      const language: CodeLanguageId =
        rawLang === 'python' || rawLang === 'javascript' ? rawLang : 'bash';
      const code = typeof req.body?.code === 'string' ? req.body.code : '';
      const filename = typeof req.body?.filename === 'string' ? req.body.filename : undefined;
      const result = await executeSandboxCode({
        sessionId: req.body?.sessionId,
        language,
        code,
        filename,
      });
      return res.json(result);
    } catch (err: unknown) {
      return res.status(400).json({
        ok: false,
        stdout: '',
        stderr: err instanceof Error ? err.message : 'Failed to execute code in Kali sandbox.',
        exitCode: 1,
      });
    }
  });

  app.post('/api/terminal/nl-script', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt : '';
      const validation = validateNaturalLanguageDefensiveGoal(rawPrompt, req.body?.language);
      if (!validation.allowed) {
        return res.status(400).json({
          ok: false,
          blocked: true,
          error: validation.reason || 'Request blocked by PlatyPi defensive sandbox policy.',
        });
      }

      const safetyPromptHits = scanScriptSafety(validation.cleanedPrompt);
      if (safetyPromptHits.length > 0) {
        return res.status(400).json({
          ok: false,
          blocked: true,
          error: `Blocked by PlatyPi defensive safety rules: ${safetyPromptHits.join(', ')}`,
        });
      }

      const autoRun = Boolean(req.body?.autoRun);
      const language = validation.language;
      const fallbackScript = buildOfflineDefensiveSandboxScript(validation.cleanedPrompt, language);
      let generated = fallbackScript;

      const ai = getGeminiClient();
      if (ai) {
        try {
          const runtimeName =
            language === 'python' ? 'Python 3' : language === 'javascript' ? 'Node.js JavaScript' : 'Bash';
          const systemInstruction =
            `You are PlatyPi OS's strictly DEFENSIVE sandbox script generator inside an unprivileged jailed directory ($HOME = ~).\n` +
            `Available sandbox folders: ~/captures (contains sample_beacons.json, which is a top-level JSON array of objects with keys {ssid, bssid, band, rssi, security} — handle both list and dict defensively), ~/scripts, ~/wordlists (contains top_lab_words.txt, one candidate per line), ~/notes.\n` +
            `Target language: ${runtimeName}.\n` +
            `Generate ONLY clean, safe, read-only diagnostic, log parsing, capture inspection, or system hygiene scripts using built-in standard libraries scoped strictly inside os.environ["HOME"] / process.env.HOME / $HOME.\n` +
            `NEVER generate offensive pentesting, exploitation, deauthentication, MITM, spoofing, reverse shells, sudo/root escalation, network port scanning, or credential cracking (Hashcat / John) scripts.`;

          const interaction = await withGeminiRetry(() =>
            ai.interactions.create({
              model: 'gemini-3.5-flash-lite',
              input: `Plain-English defensive goal (${runtimeName}): ${validation.cleanedPrompt}`,
              system_instruction: systemInstruction,
              store: false,
              generation_config: {
                thinking_level: 'minimal',
                max_output_tokens: 1600,
              },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    title: { type: 'string', description: 'Short descriptive title of the defensive script.' },
                    summary: { type: 'string', description: 'Plain-English 1-2 sentence explanation of what the script checks.' },
                    code: { type: 'string', description: `Complete valid ${runtimeName} script confined to $HOME.` },
                    safetyChecklist: {
                      type: 'array',
                      items: { type: 'string' },
                      description: 'Short verification checks before/after execution.',
                    },
                  },
                  required: ['title', 'summary', 'code', 'safetyChecklist'],
                },
              },
            } as unknown as Parameters<typeof ai.interactions.create>[0])
          );

          const rawText = extractAllModelOutputText(interaction).trim();
          if (rawText) {
            const parsed = JSON.parse(rawText) as {
              title?: string;
              summary?: string;
              code?: string;
              safetyChecklist?: string[];
            };
            const candidateCode = typeof parsed.code === 'string' ? parsed.code.trim() : '';
            if (candidateCode) {
              const codeCheck = verifyGeneratedSandboxScriptSafety(candidateCode, language);
              const scanHits = scanScriptSafety(candidateCode);
              if (!codeCheck.safe || scanHits.length > 0) {
                return res.status(400).json({
                  ok: false,
                  blocked: true,
                  error:
                    codeCheck.error ||
                    'Generated code did not satisfy PlatyPi defensive sandbox verification.',
                });
              }
              generated = {
                title: String(parsed.title || fallbackScript.title).slice(0, 100),
                language,
                filename: buildSafeSlugFilename(validation.cleanedPrompt, language),
                summary: String(parsed.summary || fallbackScript.summary).slice(0, 320),
                code: candidateCode,
                safetyChecklist: Array.isArray(parsed.safetyChecklist)
                  ? parsed.safetyChecklist.map((s) => String(s)).slice(0, 5)
                  : fallbackScript.safetyChecklist,
                engineLabel: 'Gemini 3.5 Flash Lite · Defensive Sandbox',
              };
            }
          }
        } catch (aiErr: unknown) {
          const classified = classifyGeminiUpstreamError(aiErr);
          return res.status(classified.httpStatus || 502).json({
            ok: false,
            error: classified.userMessage,
          });
        }
      }

      const finalCheck = verifyGeneratedSandboxScriptSafety(generated.code, language);
      if (!finalCheck.safe) {
        return res.status(400).json({
          ok: false,
          blocked: true,
          error: finalCheck.error || 'Script failed final sandbox safety verification.',
        });
      }

      const saved = await saveWorkspaceFile(req.body?.sessionId, generated.filename, generated.code);
      let execution = null;
      if (autoRun) {
        execution = await executeSandboxCode({
          sessionId: req.body?.sessionId,
          language,
          code: generated.code,
          filename: generated.filename,
        });
      }

      return res.json({
        ok: true,
        script: generated,
        savedPath: saved.path,
        files: saved.files,
        execution,
      });
    } catch (err: unknown) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to generate defensive sandbox script.',
      });
    }
  });

  app.get('/api/terminal/file', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const filePath = typeof req.query.path === 'string' ? req.query.path : '';
      if (!filePath.trim()) {
        return res.status(400).json({ ok: false, error: 'Missing file path.' });
      }
      const result = await readWorkspaceFile(req.query.sessionId, filePath);
      return res.json({ ok: true, ...result });
    } catch (err: unknown) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to read workspace file.',
      });
    }
  });

  app.post('/api/terminal/file', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const filePath = typeof req.body?.path === 'string' ? req.body.path : '';
      const content = typeof req.body?.content === 'string' ? req.body.content : '';
      if (!filePath.trim()) {
        return res.status(400).json({ ok: false, error: 'Missing file path.' });
      }
      if (content.length > 32 * 1024) {
        return res.status(400).json({ ok: false, error: 'File content exceeds 32KB sandbox limit.' });
      }
      const result = await saveWorkspaceFile(req.body?.sessionId, filePath, content);
      return res.json({ ok: true, ...result });
    } catch (err: unknown) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to save workspace file.',
      });
    }
  });

  // PlatyPiOS Tor Browser (WWW Clearnet & .onion SOCKS5 Proxy) APIs
  app.get('/api/tor/status', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const status = await probeTorDaemonStatus();
      return res.json({ ok: true, status });
    } catch (err: unknown) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to probe local Tor daemon.',
      });
    }
  });

  app.post('/api/tor/browse', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const url = typeof req.body?.url === 'string' ? req.body.url : '';
      const mode: TorBrowseMode = req.body?.mode === 'onion' ? 'onion' : 'www';
      const rawSec = String(req.body?.securityLevel ?? 'safer').toLowerCase();
      const securityLevel: TorSecurityLevel =
        rawSec === 'standard' || rawSec === 'safest' ? rawSec : 'safer';

      const result = await browseViaPlatyPiTor({ url, mode, securityLevel });
      return res.status(result.ok ? 200 : result.torOffline ? 503 : result.statusCode === 400 ? 400 : 200).json(result);
    } catch (err: unknown) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Tor browser request failed.',
      });
    }
  });

  // PlatyPiOS External Adapter & Driver Manager APIs
  app.get('/api/drivers/probe', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const report = await probeHostHardwareAndDrivers();
      return res.json({
        ok: true,
        report,
        catalogCount: EXTERNAL_ADAPTER_DRIVERS.length,
      });
    } catch (err: unknown) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to probe host hardware.',
      });
    }
  });

  app.get('/api/drivers/lookup', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 400) : '';
    const rawCat = typeof req.query.category === 'string' ? req.query.category : 'all';
    const validCategories = new Set([
      'all',
      'wifi',
      'bluetooth',
      'sdr-rf',
      'serial-lora',
      'ethernet',
      'gps-nfc',
      'capture-layer',
    ]);
    const category = (validCategories.has(rawCat) ? rawCat : 'all') as AdapterCategory | 'all';
    const drivers = lookupExternalAdapterDrivers({ query: q, category });
    return res.json({
      ok: true,
      query: q,
      category,
      count: drivers.length,
      drivers,
    });
  });

  app.post('/api/drivers/diagnose', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const rawText = typeof req.body?.text === 'string' ? req.body.text.slice(0, 8192) : '';
    const rawLoaded = typeof req.body?.loadedModulesText === 'string' ? req.body.loadedModulesText.slice(0, 8192) : '';
    const usbLines = rawText
      .split(/\r?\n/)
      .map((l: string) => l.trim())
      .filter(Boolean)
      .slice(0, 120);
    const loadedModules = rawLoaded
      .split(/\r?\n/)
      .map((l: string) => l.trim().split(/\s+/)[0] ?? '')
      .filter(Boolean);

    const diagnoses = diagnoseDetectedHardwareLines({ usbLines, loadedModules });
    const matches = lookupExternalAdapterDrivers({ query: rawText, category: 'all' });
    return res.json({
      ok: true,
      diagnoses,
      matches,
    });
  });

  app.post('/api/drivers/install', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const driverId = typeof req.body?.driverId === 'string' ? req.body.driverId.trim() : '';
      const rawOs = typeof req.body?.targetOs === 'string' ? req.body.targetOs.trim() : 'kali-debian';
      const allowedOs = new Set<TargetOsId>(['kali-debian', 'arch-blackarch', 'windows', 'macos']);
      const targetOs: TargetOsId = allowedOs.has(rawOs as TargetOsId)
        ? (rawOs as TargetOsId)
        : 'kali-debian';
      const executeOnHost = req.body?.executeOnHost === true;

      if (!driverId) {
        return res.status(400).json({ ok: false, error: 'Missing driverId.' });
      }

      const result = await verifyAndInstallDriverOnHost({
        driverId,
        targetOs,
        executeOnHost,
      });

      return res.status(result.ok ? 200 : 400).json(result);
    } catch (err: unknown) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Driver verification/install failed.',
      });
    }
  });

  // PlatyPiOS Hardware Auto-Detect, Mode Switch & Confirmed Driver Setup APIs
  app.get('/api/hardware/profiles', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.json({
      ok: true,
      profiles: Object.values(HARDWARE_SETUP_PROFILES),
    });
  });

  app.get('/api/hardware/scan', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const allowedOs = new Set<TargetOsId>(['kali-debian', 'pi-os', 'arch-blackarch', 'windows', 'macos']);
      const rawOs = typeof req.query?.targetOs === 'string' ? req.query.targetOs.trim() : 'kali-debian';
      const targetOs: TargetOsId = allowedOs.has(rawOs as TargetOsId)
        ? (rawOs as TargetOsId)
        : 'kali-debian';

      const attached = await scanAllHostAttachedHardware({ targetOs });
      return res.json({
        ok: true,
        attached,
        count: attached.length,
        scannedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Hardware bus scan failed.',
        attached: [],
        count: 0,
      });
    }
  });

  app.post('/api/hardware/auto-setup', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const rawItemId = typeof req.body?.itemId === 'string' ? req.body.itemId.trim().slice(0, 80) : '';
      if (!rawItemId || !/^[a-zA-Z0-9_-]{2,80}$/.test(rawItemId)) {
        return res.status(400).json({
          ok: false,
          error: 'Valid hardware itemId is required.',
        });
      }

      const rawName = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : undefined;
      const rawChipset =
        typeof req.body?.chipset === 'string' ? req.body.chipset.trim().slice(0, 80) : undefined;
      const allowedCategories = new Set<HardwareCategoryId>(['wifi', 'ble', 'sdr', 'mcu', 'gps']);
      const rawCategory = typeof req.body?.category === 'string' ? req.body.category.trim() : 'wifi';
      const category: HardwareCategoryId = allowedCategories.has(rawCategory as HardwareCategoryId)
        ? (rawCategory as HardwareCategoryId)
        : 'wifi';

      const allowedModes = new Set([
        'monitor',
        'managed',
        'promiscuous',
        'hci-up',
        'passive-ble',
        'iq-rx',
        'adsb-1090',
        'subghz-rx-audit',
        'ble-control-link',
        'serial-bridge',
        'gnss-nmea',
        'nfc-poll',
        'host-ready',
      ]);
      const rawMode =
        typeof req.body?.requestedMode === 'string' ? req.body.requestedMode.trim() : undefined;
      const requestedMode = rawMode && allowedModes.has(rawMode) ? rawMode : undefined;

      const allowedOs = new Set<TargetOsId>(['kali-debian', 'pi-os', 'arch-blackarch', 'windows', 'macos']);
      const rawOs = typeof req.body?.targetOs === 'string' ? req.body.targetOs.trim() : 'kali-debian';
      const targetOs: TargetOsId = allowedOs.has(rawOs as TargetOsId)
        ? (rawOs as TargetOsId)
        : 'kali-debian';

      const result = await detectAndConfigureHardwareItem({
        itemId: rawItemId,
        name: rawName,
        chipset: rawChipset,
        category,
        requestedMode,
        targetOs,
        executeModeSwitch: req.body?.executeModeSwitch !== false,
        confirmedDriverInstall: req.body?.confirmedDriverInstall === true,
      });

      return res.json(result);
    } catch (err: unknown) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Hardware auto-setup check failed.',
      });
    }
  });

  // =========================================================================
  // ONLINE STATUS & CROSS-DEVICE CLOUD SYNC VAULT (Zero-PII Sync Code Hash)
  // =========================================================================
  const CLOUD_SYNC_DIR = path.resolve(__dirname, '.platypi-cloud-sync');
  const cloudSyncRateMap = new Map<string, number[]>();

  const checkCloudSyncRateLimit = (ipKey: string): boolean => {
    const now = Date.now();
    const recent = (cloudSyncRateMap.get(ipKey) ?? []).filter((ts) => now - ts < 60_000);
    if (recent.length >= 45) {
      cloudSyncRateMap.set(ipKey, recent);
      return false;
    }
    recent.push(now);
    cloudSyncRateMap.set(ipKey, recent);
    if (cloudSyncRateMap.size > 2000) {
      for (const [k, v] of cloudSyncRateMap.entries()) {
        if (v.every((ts) => now - ts >= 60_000)) cloudSyncRateMap.delete(k);
      }
    }
    return true;
  };

  const resolveCloudSyncRecordPath = (normalizedCode: string): string => {
    const digest = crypto.createHash('sha256').update(`platypi-sync-v1:${normalizedCode}`).digest('hex');
    const candidate = path.resolve(CLOUD_SYNC_DIR, `${digest}.json`);
    if (!candidate.startsWith(CLOUD_SYNC_DIR + path.sep)) {
      throw new Error('Invalid cloud sync path resolution.');
    }
    return candidate;
  };

  app.get('/api/online/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    pruneStaleEmptyRooms();
    return res.json({
      ok: true,
      geminiConfigured: Boolean(getGeminiClient()),
      osintReady: true,
      liveFeedsReady: true,
      cloudSyncReady: true,
      activeMultiplayerRooms: cyberRangeRooms.size,
      checkedAt: new Date().toISOString(),
    });
  });

  // Rate limit map for passive live target posture checks (20 checks per IP per minute)
  const liveCheckRateMap = new Map<string, number[]>();
  const checkLiveCheckRateLimit = (ipKey: string): boolean => {
    const now = Date.now();
    const windowMs = 60_000;
    const recent = (liveCheckRateMap.get(ipKey) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= 20) {
      liveCheckRateMap.set(ipKey, recent);
      return false;
    }
    recent.push(now);
    liveCheckRateMap.set(ipKey, recent);
    if (liveCheckRateMap.size > 500) {
      for (const [key, timestamps] of liveCheckRateMap.entries()) {
        if (timestamps.every((ts) => now - ts >= windowMs)) liveCheckRateMap.delete(key);
      }
    }
    return true;
  };

  const resolvePublicTargetIps = async (hostname: string): Promise<{ ips: string[]; error?: string }> => {
    if (net.isIP(hostname) !== 0) {
      if (isBlockedIpAddress(hostname)) {
        return { ips: [], error: 'Private, loopback, and reserved IP addresses are blocked.' };
      }
      return { ips: [hostname] };
    }
    try {
      const records = await dns.lookup(hostname, { all: true, verbatim: true });
      if (!records || records.length === 0) {
        return { ips: [], error: `Could not resolve DNS for "${hostname}".` };
      }
      const blocked = records.find((r) => isBlockedIpAddress(r.address));
      if (blocked) {
        return {
          ips: [],
          error: `Domain "${hostname}" resolves to a private or reserved network address and was blocked.`,
        };
      }
      return { ips: Array.from(new Set(records.map((r) => r.address))) };
    } catch {
      return { ips: [], error: `DNS lookup failed for "${hostname}".` };
    }
  };

  interface PinnedHttpResponse {
    statusCode: number;
    statusText: string;
    headers: Record<string, string>;
    rawSetCookies: string[];
    bodyText: string;
  }

  const executePinnedPassiveGet = async (
    targetUrl: string,
    pinnedIp: string,
    readBodyMaxBytes: number,
    timeoutMs: number
  ): Promise<PinnedHttpResponse> => {
    const parsed = new URL(targetUrl);
    const isHttps = parsed.protocol === 'https:';
    const ipFamily = net.isIP(pinnedIp) === 6 ? 6 : 4;
    const port = parsed.port ? Number(parsed.port) : isHttps ? 443 : 80;
    const requestPath = `${parsed.pathname || '/'}${parsed.search || ''}`;

    return new Promise<PinnedHttpResponse>((resolve, reject) => {
      const transport = isHttps ? https : http;
      const req = transport.request(
        {
          hostname: parsed.hostname,
          port,
          path: requestPath,
          method: 'GET',
          headers: {
            Host: parsed.host,
            'User-Agent': 'PlatyPi-Security-Posture-Check/1.1',
            Accept: 'text/html,application/json,text/plain;q=0.9,*/*;q=0.5',
            'Accept-Encoding': 'identity',
            Connection: 'close',
          },
          timeout: timeoutMs,
          lookup: (_host, opts, callback) => {
            if (typeof opts === 'object' && opts !== null && opts.all) {
              callback(null, [{ address: pinnedIp, family: ipFamily }]);
            } else {
              callback(null, pinnedIp, ipFamily);
            }
          },
          ...(isHttps ? { servername: net.isIP(parsed.hostname) === 0 ? parsed.hostname : undefined } : {}),
        },
        (res) => {
          const flatHeaders: Record<string, string> = {};
          const rawSetCookies: string[] = [];
          for (const [k, v] of Object.entries(res.headers)) {
            if (v === undefined) continue;
            if (k.toLowerCase() === 'set-cookie') {
              if (Array.isArray(v)) rawSetCookies.push(...v);
              else rawSetCookies.push(String(v));
              continue;
            }
            flatHeaders[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v);
          }

          if (readBodyMaxBytes <= 0) {
            res.destroy();
            resolve({
              statusCode: res.statusCode ?? 0,
              statusText: res.statusMessage ?? '',
              headers: flatHeaders,
              rawSetCookies,
              bodyText: '',
            });
            return;
          }

          const chunks: Buffer[] = [];
          let totalBytes = 0;
          let finished = false;
          const finish = () => {
            if (finished) return;
            finished = true;
            resolve({
              statusCode: res.statusCode ?? 0,
              statusText: res.statusMessage ?? '',
              headers: flatHeaders,
              rawSetCookies,
              bodyText: Buffer.concat(chunks).toString('utf8'),
            });
          };

          res.on('data', (chunk: Buffer) => {
            const remaining = readBodyMaxBytes - totalBytes;
            if (remaining <= 0) {
              res.destroy();
              finish();
              return;
            }
            if (chunk.length > remaining) {
              chunks.push(chunk.subarray(0, remaining));
              totalBytes += remaining;
              res.destroy();
              finish();
            } else {
              chunks.push(chunk);
              totalBytes += chunk.length;
            }
          });
          res.on('end', finish);
          res.on('close', finish);
          res.on('error', () => finish());
        }
      );

      req.on('timeout', () => {
        req.destroy(new Error('Target request timed out.'));
      });
      req.on('error', (err) => reject(err));
      req.end();
    });
  };

  app.post('/api/bug-bounty/live-check', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ipKey = req.ip || 'unknown';
    if (!checkLiveCheckRateLimit(ipKey)) {
      return res.status(429).json({
        ok: false,
        error: 'Rate limit reached (20 live posture checks per minute). Wait a moment and retry.',
      });
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const authorizedConfirmed = req.body?.authorizedConfirmed === true;
    const checkSecurityTxt = req.body?.checkSecurityTxt !== false;

    if (!authorizedConfirmed) {
      return res.status(400).json({
        ok: false,
        error: 'Confirm that you have permission to run a passive header check on this target.',
      });
    }

    const initialCheck = validateLiveTargetUrl(rawUrl);
    if (!initialCheck.valid) {
      return res.status(400).json({
        ok: false,
        error: initialCheck.reason || 'Invalid target URL.',
      });
    }

    const startedAt = Date.now();
    const redirectChain: string[] = [];
    let currentUrl = initialCheck.normalizedUrl;
    let finalResponse: PinnedHttpResponse | null = null;
    let finalIps: string[] = [];

    try {
      for (let hop = 0; hop <= 3; hop++) {
        const hopValidation = validateLiveTargetUrl(currentUrl);
        if (!hopValidation.valid) {
          return res.status(400).json({
            ok: false,
            error: hopValidation.reason || 'Redirect target blocked.',
          });
        }

        const resolved = await resolvePublicTargetIps(hopValidation.hostname);
        if (resolved.error || resolved.ips.length === 0) {
          return res.status(400).json({
            ok: false,
            error: resolved.error || 'Target host could not be resolved safely.',
          });
        }

        const resp = await executePinnedPassiveGet(
          hopValidation.normalizedUrl,
          resolved.ips[0],
          0,
          6000
        );
        finalIps = resolved.ips;
        currentUrl = hopValidation.normalizedUrl;

        const isRedirect =
          resp.statusCode === 301 ||
          resp.statusCode === 302 ||
          resp.statusCode === 303 ||
          resp.statusCode === 307 ||
          resp.statusCode === 308;
        const location = resp.headers['location'];

        if (isRedirect && location && hop < 3) {
          const nextUrl = new URL(location, currentUrl).toString();
          redirectChain.push(`${resp.statusCode} ${currentUrl} -> ${nextUrl}`);
          currentUrl = nextUrl;
          continue;
        }

        finalResponse = resp;
        break;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach target URL.';
      const status = msg.toLowerCase().includes('timed out') ? 504 : 502;
      return res.status(status).json({
        ok: false,
        error: `Live check failed: ${msg}`,
      });
    }

    if (!finalResponse) {
      return res.status(502).json({
        ok: false,
        error: 'Target redirected too many times without returning a final response.',
      });
    }

    const finalParsed = new URL(currentUrl);
    const securityTxtUrl = `${finalParsed.origin}/.well-known/security.txt`;
    let securityTxt: LiveSecurityTxtSummary = {
      checked: false,
      found: false,
      url: securityTxtUrl,
      statusCode: null,
      contacts: [],
      expires: null,
      policyUrl: null,
      preview: '',
    };

    if (checkSecurityTxt) {
      try {
        const secCheck = validateLiveTargetUrl(securityTxtUrl);
        if (secCheck.valid) {
          const secIps = await resolvePublicTargetIps(secCheck.hostname);
          if (!secIps.error && secIps.ips.length > 0) {
            const secResp = await executePinnedPassiveGet(
              secCheck.normalizedUrl,
              secIps.ips[0],
              16384,
              4500
            );
            const contentType = (secResp.headers['content-type'] || '').toLowerCase();
            const isTextLike =
              !contentType ||
              contentType.includes('text/plain') ||
              contentType.includes('application/octet-stream');
            const looksValid =
              secResp.statusCode >= 200 &&
              secResp.statusCode < 300 &&
              isTextLike &&
              /contact\s*:/i.test(secResp.bodyText);
            const parsedTxt = looksValid
              ? parseSecurityTxt(secResp.bodyText)
              : { contacts: [], expires: null, policyUrl: null, preview: '' };
            securityTxt = {
              checked: true,
              found: looksValid,
              url: secCheck.normalizedUrl,
              statusCode: secResp.statusCode,
              ...parsedTxt,
            };
          }
        }
      } catch {
        securityTxt = {
          checked: true,
          found: false,
          url: securityTxtUrl,
          statusCode: null,
          contacts: [],
          expires: null,
          policyUrl: null,
          preview: '',
        };
      }
    }

    const snapshot: LiveHttpSnapshot = {
      requestedUrl: initialCheck.normalizedUrl,
      finalUrl: currentUrl,
      hostname: finalParsed.hostname.toLowerCase(),
      resolvedIps: finalIps,
      statusCode: finalResponse.statusCode,
      statusText: finalResponse.statusText,
      latencyMs: Date.now() - startedAt,
      redirectChain,
      headers: finalResponse.headers,
      sanitizedSetCookies: finalResponse.rawSetCookies.map((c) => sanitizeSetCookieHeader(c)).filter(Boolean),
      securityTxt,
      checkedAt: new Date().toISOString(),
    };

    const report = analyzeLiveHttpPosture(snapshot);
    return res.json({ ok: true, report });
  });

  // Safe PATH lookup helper — zero subprocess shell spawning
  const findExecutableOnPath = (binaryName: string): string | null => {
    const safeName = binaryName.trim();
    if (!safeName || safeName.includes('/') || safeName.includes('\\') || safeName.includes('..')) {
      return null;
    }
    const pathEnv = process.env.PATH || '';
    const dirs = pathEnv.split(path.delimiter).filter(Boolean);
    const exts =
      process.platform === 'win32'
        ? (process.env.PATHEXT || '.EXE;.CMD;.BAT').split(';').filter(Boolean)
        : [''];
    for (const dir of dirs) {
      for (const ext of exts) {
        const candidate = path.join(dir, `${safeName}${ext}`);
        try {
          fs.accessSync(candidate, fs.constants.X_OK);
          return candidate;
        } catch {
          // Continue scanning PATH
        }
      }
    }
    return null;
  };

  app.post('/api/gotchi/execute-tool', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ipKey = req.ip || 'unknown';
    if (!checkLiveCheckRateLimit(ipKey)) {
      return res.status(429).json({
        ok: false,
        error: 'Rate limit reached (20 live checks per minute). Wait a moment and retry.',
      });
    }

    const toolName =
      typeof req.body?.toolName === 'string' ? req.body.toolName.trim().slice(0, 120) : 'Gotchi Live Check';
    const mcpCommand =
      typeof req.body?.mcpCommand === 'string' ? req.body.mcpCommand.trim().slice(0, 120) : '';
    const category =
      typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 48) : undefined;
    const rawTarget =
      typeof req.body?.target === 'string' ? req.body.target.trim().slice(0, 512) : '';
    const requestedKind =
      typeof req.body?.kind === 'string' ? req.body.kind.trim() : '';

    const allowedKinds = new Set([
      'http-posture',
      'dns-rdap',
      'cidr-topology',
      'host-wireless',
      'host-packet',
      'binary-check',
    ]);
    const kind = allowedKinds.has(requestedKind)
      ? (requestedKind as GotchiLiveToolExecutionResult['kind'])
      : classifyGotchiToolKind(toolName, mcpCommand, category);

    const startedAt = Date.now();
    const executedAt = new Date().toISOString();

    const finish = (payload: Omit<GotchiLiveToolExecutionResult, 'latencyMs' | 'executedAt' | 'kind' | 'toolName' | 'mcpCommand' | 'target'>) => {
      const result: GotchiLiveToolExecutionResult = {
        ...payload,
        kind,
        toolName,
        mcpCommand,
        target: rawTarget,
        latencyMs: Date.now() - startedAt,
        executedAt,
      };
      return res.json({ ok: result.ok, result });
    };

    try {
      // 1. Real CIDR Subnet Topology Math
      if (kind === 'cidr-topology') {
        const calc = calculateCidrTopology(rawTarget || '192.168.1.0/24');
        if (!calc.valid) {
          return finish({
            ok: false,
            mode: 'error',
            exitCode: 1,
            stdout: `Invalid CIDR target "${rawTarget}".\n${calc.error || ''}`.trim(),
            summary: calc.error || 'Enter a valid IPv4 CIDR.',
          });
        }
        const stdoutLines = [
          `[LIVE CIDR CALC] ${calc.cidr}`,
          `Netmask:           ${calc.netmask} (/${calc.prefix})`,
          `Network Address:   ${calc.networkAddress}`,
          `Broadcast Address: ${calc.broadcastAddress}`,
          `Usable Range:      ${calc.firstUsable} – ${calc.lastUsable}`,
          `Total Addresses:   ${calc.totalAddresses.toLocaleString()}`,
          `Usable Hosts:      ${calc.usableHosts.toLocaleString()}`,
          `RFC1918 Private:   ${calc.isPrivate ? 'Yes (LAN / Private)' : 'No (Public IP Space)'}`,
          `Fits Subnets:      ${calc.recommendedSubnets.toLocaleString()} ${calc.prefix <= 24 ? '/24 segments' : 'segments'}`,
        ];
        return finish({
          ok: true,
          mode: 'live',
          exitCode: 0,
          stdout: stdoutLines.join('\n'),
          summary: `${calc.cidr}: ${calc.usableHosts.toLocaleString()} usable hosts (${calc.firstUsable} – ${calc.lastUsable}).`,
          data: calc as unknown as Record<string, unknown>,
        });
      }

      // 2. Real Live Passive HTTP Posture Check
      if (kind === 'http-posture') {
        const urlCheck = validateLiveTargetUrl(rawTarget);
        if (!urlCheck.valid) {
          const probeBin = resolveSafeProbeBinary(mcpCommand, toolName);
          const binPath = probeBin ? findExecutableOnPath(probeBin) : null;
          return finish({
            ok: false,
            mode: 'unavailable',
            exitCode: null,
            stdout: [
              `Target "${rawTarget || '(empty)'}" cannot be reached directly from the outbound server checker.`,
              `Reason: ${urlCheck.reason}`,
              probeBin
                ? `Local binary check (${probeBin}): ${binPath ? `Installed at ${binPath}` : 'Not installed on this host'}`
                : 'Enter a public https:// domain to run a real passive HTTP header & security.txt check.',
            ].join('\n'),
            summary: urlCheck.reason,
            unavailableReason: urlCheck.reason,
            binaryStatus: probeBin ? { binary: probeBin, installed: Boolean(binPath), path: binPath } : undefined,
          });
        }

        let currentUrl = urlCheck.normalizedUrl;
        const redirectChain: string[] = [];
        let finalIps: string[] = [];
        let finalResp: PinnedHttpResponse | null = null;

        for (let hop = 0; hop <= 3; hop++) {
          const hopCheck = validateLiveTargetUrl(currentUrl);
          if (!hopCheck.valid) {
            return finish({
              ok: false,
              mode: 'error',
              exitCode: 1,
              stdout: `Redirect blocked: ${hopCheck.reason}`,
              summary: hopCheck.reason,
            });
          }
          const resolved = await resolvePublicTargetIps(hopCheck.hostname);
          if (resolved.error || resolved.ips.length === 0) {
            return finish({
              ok: false,
              mode: 'error',
              exitCode: 1,
              stdout: `DNS resolution failed for ${hopCheck.hostname}: ${resolved.error || 'no public IPs'}`,
              summary: resolved.error || 'Host could not be resolved safely.',
            });
          }
          const resp = await executePinnedPassiveGet(hopCheck.normalizedUrl, resolved.ips[0], 0, 6000);
          finalIps = resolved.ips;
          currentUrl = hopCheck.normalizedUrl;
          const isRedir = [301, 302, 303, 307, 308].includes(resp.statusCode);
          if (isRedir && resp.headers['location'] && hop < 3) {
            const nextUrl = new URL(resp.headers['location'], currentUrl).toString();
            redirectChain.push(`${resp.statusCode} ${currentUrl} -> ${nextUrl}`);
            currentUrl = nextUrl;
            continue;
          }
          finalResp = resp;
          break;
        }

        if (!finalResp) {
          return finish({
            ok: false,
            mode: 'error',
            exitCode: 1,
            stdout: 'Target redirected too many times without returning a final HTTP response.',
            summary: 'Too many redirects.',
          });
        }

        const finalParsed = new URL(currentUrl);
        const secUrl = `${finalParsed.origin}/.well-known/security.txt`;
        let securityTxt: LiveSecurityTxtSummary = {
          checked: false,
          found: false,
          url: secUrl,
          statusCode: null,
          contacts: [],
          expires: null,
          policyUrl: null,
          preview: '',
        };
        try {
          const secCheck = validateLiveTargetUrl(secUrl);
          if (secCheck.valid) {
            const secIps = await resolvePublicTargetIps(secCheck.hostname);
            if (!secIps.error && secIps.ips.length > 0) {
              const secResp = await executePinnedPassiveGet(secCheck.normalizedUrl, secIps.ips[0], 16384, 4000);
              const ct = (secResp.headers['content-type'] || '').toLowerCase();
              const isText = !ct || ct.includes('text/plain') || ct.includes('application/octet-stream');
              const found = secResp.statusCode >= 200 && secResp.statusCode < 300 && isText && /contact\s*:/i.test(secResp.bodyText);
              securityTxt = {
                checked: true,
                found,
                url: secCheck.normalizedUrl,
                statusCode: secResp.statusCode,
                ...(found ? parseSecurityTxt(secResp.bodyText) : { contacts: [], expires: null, policyUrl: null, preview: '' }),
              };
            }
          }
        } catch {
          securityTxt.checked = true;
        }

        const snapshot: LiveHttpSnapshot = {
          requestedUrl: urlCheck.normalizedUrl,
          finalUrl: currentUrl,
          hostname: finalParsed.hostname.toLowerCase(),
          resolvedIps: finalIps,
          statusCode: finalResp.statusCode,
          statusText: finalResp.statusText,
          latencyMs: Date.now() - startedAt,
          redirectChain,
          headers: finalResp.headers,
          sanitizedSetCookies: finalResp.rawSetCookies.map((c) => sanitizeSetCookieHeader(c)).filter(Boolean),
          securityTxt,
          checkedAt: new Date().toISOString(),
        };
        const report = analyzeLiveHttpPosture(snapshot);
        const headerLines = Object.entries(snapshot.headers)
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(0, 18)
          .map(([k, v]) => `  ${k}: ${v}`);
        const findingLines =
          report.findings.length > 0
            ? report.findings.map((f) => `  - [${f.severity}] ${f.title}: ${f.observedEvidence}`)
            : ['  - None (all checked defensive headers passed)'];

        return finish({
          ok: true,
          mode: 'live',
          exitCode: 0,
          stdout: [
            `[LIVE HTTP CHECK] GET ${snapshot.finalUrl}`,
            `Status: HTTP ${snapshot.statusCode} ${snapshot.statusText} (${snapshot.latencyMs}ms)`,
            `Resolved IP(s): ${snapshot.resolvedIps.join(', ')}`,
            `Grade: ${report.grade} (${report.score}/100) · ${report.findings.length} gap(s) · ${report.passedChecks.length} passed`,
            `security.txt: ${securityTxt.found ? `Found (${securityTxt.url})` : `Not found (HTTP ${securityTxt.statusCode ?? 'n/a'})`}`,
            '',
            'Observed Findings:',
            ...findingLines,
            '',
            'Live Response Headers:',
            ...headerLines,
          ].join('\n'),
          summary: `HTTP ${snapshot.statusCode} on ${snapshot.hostname} — Grade ${report.grade} (${report.score}/100), ${report.findings.length} real finding(s).`,
          data: { report },
        });
      }

      // 3. Real Live DNS / SPF / DMARC / MX / NS Lookup
      if (kind === 'dns-rdap') {
        const cleanedHost = rawTarget
          .trim()
          .replace(/^https?:\/\//i, '')
          .split('/')[0]
          .split(':')[0]
          .toLowerCase();
        if (!cleanedHost || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]+)+$/.test(cleanedHost)) {
          return finish({
            ok: false,
            mode: 'error',
            exitCode: 1,
            stdout: `Enter a valid public domain name for live DNS/SPF/DMARC lookup (received: "${rawTarget || '(empty)'}").`,
            summary: 'Invalid domain name for live DNS lookup.',
          });
        }
        if (cleanedHost.endsWith('.local') || cleanedHost.endsWith('.internal')) {
          return finish({
            ok: false,
            mode: 'unavailable',
            exitCode: null,
            stdout: `Domain "${cleanedHost}" is local/internal and has no public DNS records.`,
            summary: 'Local domains cannot be resolved via public DNS.',
            unavailableReason: 'Local/internal domain.',
          });
        }

        const [aRecs, aaaaRecs, mxRecs, nsRecs, txtRecs, dmarcRecs] = await Promise.all([
          dns.resolve4(cleanedHost).catch(() => [] as string[]),
          dns.resolve6(cleanedHost).catch(() => [] as string[]),
          dns.resolveMx(cleanedHost).catch(() => [] as Array<{ exchange: string; priority: number }>),
          dns.resolveNs(cleanedHost).catch(() => [] as string[]),
          dns.resolveTxt(cleanedHost).catch(() => [] as string[][]),
          dns.resolveTxt(`_dmarc.${cleanedHost}`).catch(() => [] as string[][]),
        ]);

        const flatTxt = txtRecs.map((chunks) => chunks.join(''));
        const spf = flatTxt.find((t) => t.toLowerCase().startsWith('v=spf1')) || null;
        const dmarc = dmarcRecs.map((chunks) => chunks.join('')).find((t) => t.toLowerCase().startsWith('v=dmarc1')) || null;

        const out = [
          `[LIVE DNS RECON] ${cleanedHost}`,
          `A Records:    ${aRecs.length ? aRecs.join(', ') : '(none)'}`,
          `AAAA Records: ${aaaaRecs.length ? aaaaRecs.join(', ') : '(none)'}`,
          `NS Records:   ${nsRecs.length ? nsRecs.join(', ') : '(none)'}`,
          `MX Records:   ${mxRecs.length ? mxRecs.sort((a, b) => a.priority - b.priority).map((m) => `${m.priority} ${m.exchange}`).join(', ') : '(none)'}`,
          `SPF Policy:   ${spf || '(missing)'}`,
          `DMARC Policy: ${dmarc || '(missing)'}`,
        ];
        const totalRecords = aRecs.length + aaaaRecs.length + mxRecs.length + nsRecs.length + flatTxt.length + (dmarc ? 1 : 0);
        return finish({
          ok: totalRecords > 0,
          mode: totalRecords > 0 ? 'live' : 'unavailable',
          exitCode: totalRecords > 0 ? 0 : 1,
          stdout: out.join('\n'),
          summary:
            totalRecords > 0
              ? `Live DNS resolved ${aRecs.length} A, ${mxRecs.length} MX, ${nsRecs.length} NS records for ${cleanedHost} (SPF: ${spf ? 'Yes' : 'Missing'}, DMARC: ${dmarc ? 'Yes' : 'Missing'}).`
              : `No public DNS records returned for ${cleanedHost}.`,
          data: { host: cleanedHost, aRecs, aaaaRecs, mxRecs, nsRecs, spf, dmarc },
        });
      }

      // 4. Real Host Wireless / Packet / Interface Inspection
      if (kind === 'host-wireless' || kind === 'host-packet') {
        const interfaces = os.networkInterfaces();
        const ifaceLines: string[] = [];
        for (const [name, list] of Object.entries(interfaces)) {
          if (!list) continue;
          const ipv4s = list.filter((entry) => entry.family === 'IPv4').map((e) => `${e.address}/${e.netmask}`);
          const mac = list.find((e) => e.mac && e.mac !== '00:00:00:00:00:00')?.mac || 'n/a';
          ifaceLines.push(`  - ${name} (MAC: ${mac}) ${ipv4s.join(', ') || '(no IPv4)'}`);
        }
        const binariesToProbe =
          kind === 'host-wireless'
            ? ['iw', 'nmcli', 'aircrack-ng', 'kismet', 'bluetoothctl', 'btmon', 'rtl_433', 'ubertooth-rx']
            : ['tshark', 'tcpdump', 'wireshark', 'suricata', 'zeek'];
        const binResults = binariesToProbe.map((bin) => {
          const foundPath = findExecutableOnPath(bin);
          return { bin, installed: Boolean(foundPath), path: foundPath };
        });
        const installedCount = binResults.filter((b) => b.installed).length;
        return finish({
          ok: true,
          mode: 'live',
          exitCode: 0,
          stdout: [
            `[LIVE HOST ${kind === 'host-wireless' ? 'WIRELESS/RF' : 'PACKET'} INVENTORY] ${os.hostname()} (${os.platform()}/${os.arch()})`,
            'Active Network Interfaces:',
            ...(ifaceLines.length ? ifaceLines : ['  (no network interfaces reported)']),
            '',
            'Installed Host CLI Tools:',
            ...binResults.map((b) => `  - ${b.bin}: ${b.installed ? `AVAILABLE (${b.path})` : 'not installed on this host'}`),
          ].join('\n'),
          summary: `Scanned ${ifaceLines.length} real host interface(s) on ${os.hostname()}; ${installedCount}/${binariesToProbe.length} CLI tools installed.`,
          data: { hostname: os.hostname(), platform: os.platform(), interfaces: ifaceLines, tools: binResults },
        });
      }

      // 5. Real Allowlisted Host Binary Presence Check
      const probeBin = resolveSafeProbeBinary(mcpCommand, toolName);
      if (!probeBin) {
        return finish({
          ok: false,
          mode: 'unavailable',
          exitCode: null,
          stdout: [
            `Tool "${toolName}" (${mcpCommand || 'custom'}) has no safe built-in remote runner on this server.`,
            'To execute external CLI tools directly, connect PlatyPi on your Raspberry Pi 5 / Kali / Parrot machine and run them in the Kali Terminal tab.',
          ].join('\n'),
          summary: `${toolName} requires a local Linux/Pi 5 environment or external MCP daemon.`,
          unavailableReason: 'Not available in remote server sandbox.',
        });
      }

      const binPath = findExecutableOnPath(probeBin);
      if (!binPath) {
        return finish({
          ok: false,
          mode: 'unavailable',
          exitCode: null,
          stdout: [
            `[LIVE BINARY CHECK] ${probeBin}`,
            `Host: ${os.hostname()} (${os.platform()}/${os.arch()})`,
            `Status: NOT INSTALLED on this host PATH.`,
            `Install hint (Debian/Kali/Pi 5): sudo apt-get install -y ${probeBin}`,
            'Zero simulated output was produced.',
          ].join('\n'),
          summary: `${probeBin} is not installed on ${os.hostname()}. Install it locally to run live captures/scans.`,
          unavailableReason: `${probeBin} is not installed on this host.`,
          binaryStatus: { binary: probeBin, installed: false, path: null },
        });
      }

      return finish({
        ok: true,
        mode: 'live',
        exitCode: 0,
        stdout: [
          `[LIVE BINARY CHECK] ${probeBin}`,
          `Host: ${os.hostname()} (${os.platform()}/${os.arch()})`,
          `Status: INSTALLED`,
          `Path: ${binPath}`,
          `Target noted: ${rawTarget || '(none)'}`,
          'Run authorized CLI flags directly in the Kali Terminal tab.',
        ].join('\n'),
        summary: `Verified ${probeBin} is installed at ${binPath} on ${os.hostname()}.`,
        binaryStatus: { binary: probeBin, installed: true, path: binPath },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Live execution failed.';
      return finish({
        ok: false,
        mode: 'error',
        exitCode: 1,
        stdout: `Live tool execution error: ${msg}`,
        summary: msg,
      });
    }
  });

  app.post('/api/cloud-sync/generate', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ipKey = req.ip || 'unknown';
    if (!checkCloudSyncRateLimit(ipKey)) {
      return res.status(429).json({ ok: false, error: 'Too many sync requests. Wait a minute and retry.' });
    }
    const rawHex = crypto.randomBytes(10).toString('hex').toUpperCase();
    const syncCode = `PLATYPI-${rawHex.slice(0, 4)}-${rawHex.slice(4, 8)}-${rawHex.slice(8, 12)}-${rawHex.slice(12, 16)}-${rawHex.slice(16, 20)}`;
    return res.json({ ok: true, syncCode });
  });

  app.post('/api/cloud-sync/push', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ipKey = req.ip || 'unknown';
    if (!checkCloudSyncRateLimit(ipKey)) {
      return res.status(429).json({ ok: false, error: 'Cloud sync rate limit reached. Wait a minute and retry.' });
    }
    const check = validateCloudSyncCode(req.body?.syncCode);
    if (!check.valid) {
      return res.status(400).json({ ok: false, error: check.error || 'Invalid Operator Sync Code.' });
    }

    const rawSnapshot =
      typeof req.body?.snapshotJson === 'string'
        ? req.body.snapshotJson
        : req.body?.snapshot && typeof req.body.snapshot === 'object'
          ? JSON.stringify(req.body.snapshot)
          : '';
    if (!rawSnapshot || Buffer.byteLength(rawSnapshot, 'utf8') > MAX_CLOUD_SYNC_PAYLOAD_BYTES) {
      return res.status(400).json({
        ok: false,
        error: `Workspace snapshot must be valid JSON under ${Math.round(MAX_CLOUD_SYNC_PAYLOAD_BYTES / 1024)} KB.`,
      });
    }

    const parsed = parseWorkspaceBackup(rawSnapshot);
    if (!parsed.ok) {
      return res.status(400).json({ ok: false, error: parsed.error });
    }

    try {
      fs.mkdirSync(CLOUD_SYNC_DIR, { recursive: true });
      const recordPath = resolveCloudSyncRecordPath(check.normalized);
      const updatedAt = new Date().toISOString();
      const deviceLabel = sanitizeSyncDeviceLabel(req.body?.deviceLabel, 'PlatyPi Device');
      const incomingEvo = extractEvolutionEnvelopeFromWorkspaceBackup(parsed.data, 'android-phone', deviceLabel);
      const mergedEvo = commitIncomingEvolutionEnvelope(incomingEvo);
      const syncedSnapshot = applyEvolutionEnvelopeToWorkspaceBackup(parsed.data, mergedEvo.merged);
      const summary = summarizeCloudSnapshot(syncedSnapshot);
      const envelope = {
        schema: 'platypi-cloud-sync-v1',
        updatedAt,
        deviceLabel,
        summary,
        snapshot: syncedSnapshot,
      };
      const tmpPath = `${recordPath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(envelope), 'utf8');
      fs.renameSync(tmpPath, recordPath);
      return res.json({
        ok: true,
        updatedAt,
        deviceLabel,
        summary,
        evolutionEnvelope: mergedEvo.merged,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to save cloud workspace snapshot.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/cloud-sync/pull', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ipKey = req.ip || 'unknown';
    if (!checkCloudSyncRateLimit(ipKey)) {
      return res.status(429).json({ ok: false, error: 'Cloud sync rate limit reached. Wait a minute and retry.' });
    }
    const check = validateCloudSyncCode(req.body?.syncCode);
    if (!check.valid) {
      return res.status(400).json({ ok: false, error: check.error || 'Invalid Operator Sync Code.' });
    }

    try {
      const recordPath = resolveCloudSyncRecordPath(check.normalized);
      if (!fs.existsSync(recordPath)) {
        return res.status(404).json({
          ok: false,
          error: 'No cloud backup found yet for this Operator Sync Code. Push from your primary device first.',
        });
      }
      const rawFile = fs.readFileSync(recordPath, 'utf8');
      const envelope = JSON.parse(rawFile) as {
        updatedAt?: string;
        deviceLabel?: string;
        summary?: ReturnType<typeof summarizeCloudSnapshot>;
        snapshot?: unknown;
      };
      const validated = parseWorkspaceBackup(JSON.stringify(envelope.snapshot ?? {}));
      if (!validated.ok) {
        return res.status(500).json({ ok: false, error: 'Stored cloud backup failed validation.' });
      }
      const syncedSnapshot = applyEvolutionEnvelopeToWorkspaceBackup(
        validated.data,
        gotchiEvolutionEnvelope
      );
      return res.json({
        ok: true,
        updatedAt: envelope.updatedAt || syncedSnapshot.exportedAt,
        deviceLabel: sanitizeSyncDeviceLabel(envelope.deviceLabel, 'Cloud Device'),
        summary: summarizeCloudSnapshot(syncedSnapshot),
        snapshot: syncedSnapshot,
        evolutionEnvelope: gotchiEvolutionEnvelope,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to read cloud workspace snapshot.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Guard every unmatched /api/* path from ever falling through to Vite's HTML SPA fallback
  app.use('/api', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(404).json({ ok: false, error: 'Unknown PlatyPi API endpoint.' });
  });

  const httpServer = http.createServer(app);

  // Real-Time 1v1-6v6 Multiplayer + Host-Companion WebSocket Servers on same port (3000)
  const cyberRangeWss = new WebSocketServer({
    noServer: true,
    maxPayload: 16 * 1024,
  });

  const hostLinkWss = new WebSocketServer({
    noServer: true,
    maxPayload: 8 * 1024,
  });

  httpServer.on('upgrade', (request, socket, head) => {
    let pathname = '';
    try {
      pathname = new URL(request.url || '/', 'http://127.0.0.1').pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname === '/ws/cyber-range') {
      cyberRangeWss.handleUpgrade(request, socket, head, (ws) => {
        cyberRangeWss.emit('connection', ws, request);
      });
      return;
    }
    if (pathname === '/ws/host-link') {
      hostLinkWss.handleUpgrade(request, socket, head, (ws) => {
        hostLinkWss.emit('connection', ws, request);
      });
      return;
    }
    if (process.env.DISABLE_HMR === 'true') {
      socket.destroy();
    }
  });

  hostLinkWss.on('connection', (ws) => {
    const defaultId = `comp-${crypto.randomBytes(4).toString('hex')}`;
    const nowIso = new Date().toISOString();
    if (pairedHostCompanions.size < 10) {
      pairedHostCompanions.set(ws, {
        id: defaultId,
        deviceName: 'Android Companion',
        clientKind: 'companion',
        targetKind: detectHostTargetKind(),
        mode: 'dual-active',
        connectedAt: nowIso,
        lastSeenAt: nowIso,
      });
    }
    broadcastHostLinkState();

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(rawBuf.toString('utf8'));
        if (!parsed || typeof parsed !== 'object') return;
        msg = parsed as Record<string, unknown>;
      } catch {
        return;
      }
      const type = String(msg.type ?? '');
      if (type === 'ping') {
        const existing = pairedHostCompanions.get(ws);
        if (existing) existing.lastSeenAt = new Date().toISOString();
        sendWsJson(ws, { type: 'pong', ts: Date.now(), displayMode: 'dual-active' });
        return;
      }
      if (type === 'companion:hello' || type === 'companion:heartbeat') {
        const existing = pairedHostCompanions.get(ws);
        if (existing) {
          if (typeof msg.deviceName === 'string' && msg.deviceName.trim()) {
            existing.deviceName = msg.deviceName.trim().slice(0, 48);
          }
          if (typeof msg.clientKind === 'string' && msg.clientKind.trim()) {
            existing.clientKind = msg.clientKind.trim().slice(0, 24);
          }
          if (typeof msg.targetKind === 'string') {
            existing.targetKind = resolveHostLinkTargetKind(msg.targetKind);
          }
          if (typeof msg.mode === 'string' && msg.mode.trim()) {
            existing.mode = msg.mode.trim().slice(0, 24);
          }
          existing.lastSeenAt = new Date().toISOString();
          broadcastHostLinkState();
        }
        return;
      }
      if (type === 'gotchi:evolution-sync' && msg.envelope && typeof msg.envelope === 'object') {
        commitIncomingEvolutionEnvelope(msg.envelope);
      }
    });

    ws.on('close', () => {
      if (pairedHostCompanions.delete(ws)) {
        broadcastHostLinkState();
      }
    });
  });

  cyberRangeWss.on('connection', (ws) => {
    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(rawBuf.toString('utf8'));
        if (!parsed || typeof parsed !== 'object') return;
        msg = parsed as Record<string, unknown>;
      } catch {
        sendWsJson(ws, { type: 'error', error: 'Invalid JSON frame.' });
        return;
      }

      const type = String(msg.type ?? '');
      if (type === 'ping') {
        sendWsJson(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      if (type === 'room:join') {
        const roomCode = String(msg.roomCode ?? '').trim().toUpperCase();
        const room = cyberRangeRooms.get(roomCode);
        if (!room) {
          sendWsJson(ws, { type: 'error', error: `Room "${roomCode}" not found.` });
          return;
        }
        const playerId =
          typeof msg.playerId === 'string' && msg.playerId.trim().length >= 4
            ? msg.playerId.trim().slice(0, 48)
            : `op-${crypto.randomBytes(6).toString('hex')}`;
        const team: CyberTeam = msg.team === 'red' ? 'red' : 'blue';
        const allowedOs: PlayerOsPlatform[] = [
          'kali-linux',
          'parrot-os',
          'arch-blackarch',
          'windows-secops',
          'platypi-os',
        ];
        const osPlatform: PlayerOsPlatform = allowedOs.includes(msg.osPlatform as PlayerOsPlatform)
          ? (msg.osPlatform as PlayerOsPlatform)
          : 'platypi-os';

        const prevMeta = wsSessions.get(ws);
        if (prevMeta && prevMeta.roomCode !== roomCode) {
          const prevRoom = cyberRangeRooms.get(prevMeta.roomCode);
          if (prevRoom) {
            disconnectRoomPlayer(prevRoom, prevMeta.playerId);
            broadcastRoomState(prevRoom);
          }
        }

        const joined = addOrUpdateRoomPlayer(room, {
          id: playerId,
          callsign: String(msg.callsign ?? 'Operator'),
          team,
          osPlatform,
          toolId: String(msg.toolId ?? 'nmap-wireshark'),
          machineHostname:
            typeof msg.machineHostname === 'string' ? msg.machineHostname : undefined,
          labIp: typeof msg.labIp === 'string' ? msg.labIp : undefined,
        });
        if (!joined.ok || !joined.player) {
          sendWsJson(ws, { type: 'error', error: joined.error || 'Could not join room.' });
          return;
        }
        wsSessions.set(ws, { roomCode: room.roomCode, playerId: joined.player.id, team: joined.player.team });
        broadcastRoomState(room);
        return;
      }

      const session = wsSessions.get(ws);
      if (!session) {
        sendWsJson(ws, { type: 'error', error: 'Join a multiplayer room first.' });
        return;
      }
      const room = cyberRangeRooms.get(session.roomCode);
      if (!room) {
        sendWsJson(ws, { type: 'error', error: 'Room is no longer active.' });
        return;
      }

      if (type === 'room:update-loadout') {
        const team: CyberTeam = msg.team === 'red' ? 'red' : msg.team === 'blue' ? 'blue' : session.team;
        const allowedOs: PlayerOsPlatform[] = [
          'kali-linux',
          'parrot-os',
          'arch-blackarch',
          'windows-secops',
          'platypi-os',
        ];
        const currentPlayer = room.players.find((p) => p.id === session.playerId);
        const osPlatform: PlayerOsPlatform = allowedOs.includes(msg.osPlatform as PlayerOsPlatform)
          ? (msg.osPlatform as PlayerOsPlatform)
          : currentPlayer?.osPlatform ?? 'platypi-os';
        const updated = addOrUpdateRoomPlayer(room, {
          id: session.playerId,
          callsign:
            typeof msg.callsign === 'string'
              ? msg.callsign
              : currentPlayer?.callsign ?? 'Operator',
          team: room.phase === 'active' ? session.team : team,
          osPlatform,
          toolId: typeof msg.toolId === 'string' ? msg.toolId : currentPlayer?.toolId ?? 'nmap-wireshark',
          machineHostname:
            typeof msg.machineHostname === 'string'
              ? msg.machineHostname
              : currentPlayer?.machineHostname,
          labIp: typeof msg.labIp === 'string' ? msg.labIp : currentPlayer?.labIp,
        });
        if (!updated.ok) {
          sendWsJson(ws, { type: 'error', error: updated.error });
          return;
        }
        session.team = updated.player!.team;
        broadcastRoomState(room);
        return;
      }

      if (type === 'room:register-machine') {
        const allowedOs: PlayerOsPlatform[] = [
          'kali-linux',
          'parrot-os',
          'arch-blackarch',
          'windows-secops',
          'platypi-os',
        ];
        const osPlatform: PlayerOsPlatform = allowedOs.includes(msg.osPlatform as PlayerOsPlatform)
          ? (msg.osPlatform as PlayerOsPlatform)
          : 'platypi-os';
        const reg = registerRealBlueMachine(room, {
          playerId: session.playerId,
          hostname: String(msg.hostname ?? ''),
          labIp: String(msg.labIp ?? ''),
          osPlatform,
          role: typeof msg.role === 'string' ? msg.role : undefined,
          exposedPorts: typeof msg.exposedPorts === 'string' ? msg.exposedPorts : undefined,
          consentConfirmed: msg.consentConfirmed === true,
        });
        if (!reg.ok) {
          sendWsJson(ws, { type: 'error', error: reg.error });
          return;
        }
        sendWsJson(ws, {
          type: 'action:ok',
          message: `Enrolled real lab machine ${reg.node?.name} (${reg.node?.ip}). Place your private sandbox flag or run the Host Beacon script on that machine.`,
        });
        broadcastRoomState(room);
        return;
      }

      if (type === 'match:start') {
        const started = startRangeMatch(room, session.playerId);
        if (!started.ok) {
          sendWsJson(ws, { type: 'error', error: started.error });
          return;
        }
        broadcastRoomState(room);
        return;
      }

      if (type === 'match:action') {
        const res = executeRangeAction(room, {
          playerId: session.playerId,
          nodeId: String(msg.nodeId ?? ''),
          action: String(msg.action ?? '') as RangeActionType,
          vulnId: typeof msg.vulnId === 'string' ? msg.vulnId : undefined,
        });
        if (!res.ok) {
          sendWsJson(ws, { type: 'error', error: res.error });
          return;
        }
        sendWsJson(ws, { type: 'action:ok', message: res.summary });
        broadcastRoomState(room);
        return;
      }

      if (type === 'match:submit-flag') {
        const res = submitRealMachineFlagCapture(room, {
          playerId: session.playerId,
          nodeId: String(msg.nodeId ?? ''),
          submittedFlag: String(msg.submittedFlag ?? ''),
          toolNote: typeof msg.toolNote === 'string' ? msg.toolNote : undefined,
        });
        if (!res.ok) {
          sendWsJson(ws, { type: 'error', error: res.error });
          return;
        }
        sendWsJson(ws, { type: 'action:ok', message: res.summary });
        broadcastRoomState(room);
        return;
      }

      if (type === 'chat:send') {
        const channel = msg.channel === 'all' ? 'all' : session.team;
        const chatRes = addRoomChatMessage(room, session.playerId, channel, String(msg.text ?? ''));
        if (!chatRes.ok) {
          sendWsJson(ws, { type: 'error', error: chatRes.error });
          return;
        }
        broadcastRoomState(room);
      }
    });

    ws.on('close', () => {
      const session = wsSessions.get(ws);
      wsSessions.delete(ws);
      if (!session) return;
      const room = cyberRangeRooms.get(session.roomCode);
      if (room) {
        disconnectRoomPlayer(room, session.playerId);
        broadcastRoomState(room);
      }
    });
  });

  // Server-authoritative 1-second match countdown & control-time ticker
  const cyberRangeTicker = setInterval(() => {
    for (const room of cyberRangeRooms.values()) {
      if (room.phase === 'active') {
        if (tickRangeMatchSecond(room)) {
          broadcastRoomState(room);
        }
      }
    }
  }, 1000);
  cyberRangeTicker.unref();

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      // Serve Vite's real client helpers (CSS updateStyle/createHotContext) with a no-op
      // connected transport so dev preview never opens a dead :24678 WebSocket or throws
      // SendBeforeConnectError when plugins (such as vite-plugin-pwa) emit HMR events.
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed?.code) return next();
          const patched = transformed.code.replace(
            'const createWebSocketModuleRunnerTransport = (options) => {',
            'const createWebSocketModuleRunnerTransport = (options) => { return { async connect() {}, async disconnect() {}, send() {} };'
          );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          return res.send(patched);
        } catch {
          return next();
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const assetsPath = path.join(distPath, 'assets');
    app.use(
      '/assets',
      express.static(assetsPath, {
        immutable: true,
        maxAge: '1y',
      })
    );
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '1h',
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Global error handler: clean JSON errors without leaking stack traces in production
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      return next(err);
    }
    const isSyntaxErr =
      err instanceof SyntaxError && (err as SyntaxError & { status?: unknown }).status === 400;
    if (isSyntaxErr) {
      return res.status(400).json({ ok: false, error: 'Invalid JSON request payload.' });
    }
    console.error('Unhandled server error:', err instanceof Error ? err.message : err);
    if (req.path.startsWith('/api/')) {
      return res.status(500).json({ ok: false, error: 'Internal server error.' });
    }
    return res.status(500).type('text/plain').send('Internal server error.');
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PlatyPi server running at http://localhost:${PORT}`);
    if (process.env.PLATYPI_PREBUILD_RELEASES === '1' && !hasPrebuiltReleaseArtifactsOnDisk()) {
      setImmediate(() => {
        try {
          ensureFreshReleaseFiles(__dirname);
        } catch (err) {
          console.warn('Release pre-build deferred:', err instanceof Error ? err.message : err);
        }
      });
    }
  });

  const handleShutdown = () => {
    clearInterval(cyberRangeTicker);
    cyberRangeWss.close();
    hostLinkWss.close();
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 4000).unref();
  };
  process.once('SIGTERM', handleShutdown);
  process.once('SIGINT', handleShutdown);
}

startServer();
