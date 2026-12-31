/**
 * Samsung Galaxy Watch (Wear OS Host :3000) Engine
 *
 * Pure TypeScript state normalization, LAN pairing URL generation, wrist care action
 * mechanics, Wear OS ADB sideload/forward helpers, Android Studio / Gradle Watch Kit
 * file generation, and unified Gotchi Evolution Sync state mirroring.
 */

import {
  COMPANION_PROFILES,
  type CompanionId,
  type EvolutionStageNumber,
} from '../data/seedData.ts';
import {
  ACTION_COOLDOWN_MS,
  checkCareEligibility,
  type CompanionVitals,
  INITIAL_UNLOCKED_STAGES,
  INITIAL_VITALS,
} from './tamagotchiEngine.ts';
import {
  ALL_EVOLUTION_COMPANION_IDS,
  createInitialGotchiEvolutionEnvelope,
  type GotchiEvolutionSyncEnvelope,
  type GotchiSyncDeviceSource,
  mergeGotchiEvolutionEnvelopes,
  normalizeEvolutionCompanionId,
  normalizeEvolutionSyncSource,
} from './gotchiEvolutionSyncEngine.ts';

export const DEFAULT_WATCH_APK_FILENAME = 'PlatyPi-GalaxyWatch.apk';
export const DEFAULT_WATCH_HTTP_PORT = 3000;
export const DEFAULT_WATCH_PACKAGE_ID = 'app.platypi.watch';

export const GALAXY_WATCH_SUPPORTED_ABIS = ['armeabi-v7a', 'arm64-v8a', 'x86_64'] as const;
export const GALAXY_WATCH_GRADLE_ABI_FILTERS = ['armeabi-v7a', 'arm64-v8a'] as const;
export const GALAXY_WATCH_MIN_SDK = 30;
export const GALAXY_WATCH_COMPILE_SDK = 35;
export const GALAXY_WATCH_TARGET_SDK = 35;
export const GALAXY_WATCH_GENERATION_RANGE =
  'Galaxy Watch 4 – Watch 8 / Ultra (Wear OS 3.0 – 6+)';

export interface GalaxyWatchGenerationSpec {
  generation: string;
  year: number;
  soc: string;
  osRange: string;
  apiRange: string;
  userspaceAbi: string;
}

export const GALAXY_WATCH_COMPATIBILITY_MATRIX: ReadonlyArray<GalaxyWatchGenerationSpec> = [
  {
    generation: 'Watch 4 / 4 Classic',
    year: 2021,
    soc: 'Exynos W920',
    osRange: 'Wear OS 3.0 → 6',
    apiRange: 'API 30–35',
    userspaceAbi: 'armeabi-v7a',
  },
  {
    generation: 'Watch 5 / 5 Pro',
    year: 2022,
    soc: 'Exynos W920',
    osRange: 'Wear OS 3.5 → 6',
    apiRange: 'API 33–35',
    userspaceAbi: 'armeabi-v7a',
  },
  {
    generation: 'Watch 6 / 6 Classic',
    year: 2023,
    soc: 'Exynos W930',
    osRange: 'Wear OS 4 → 6',
    apiRange: 'API 33–35',
    userspaceAbi: 'armeabi-v7a',
  },
  {
    generation: 'Watch 7 / Ultra',
    year: 2024,
    soc: 'Exynos W1000',
    osRange: 'Wear OS 5 → 6',
    apiRange: 'API 34–35',
    userspaceAbi: 'armeabi-v7a / v8a',
  },
  {
    generation: 'Watch 8 / 8 Classic+',
    year: 2025,
    soc: 'Exynos W1000+',
    osRange: 'Wear OS 6+',
    apiRange: 'API 35+',
    userspaceAbi: 'armeabi-v7a / v8a',
  },
];

export function getWatchArchitectureSummary(): {
  abiMode: 'universal-dex';
  label: string;
  supportedAbis: ReadonlyArray<string>;
  sdkRange: string;
  generationRange: string;
  pageSizeAligned: boolean;
} {
  return {
    abiMode: 'universal-dex',
    label: 'Universal DEX (armeabi-v7a + arm64-v8a)',
    supportedAbis: GALAXY_WATCH_SUPPORTED_ABIS,
    sdkRange: `API ${GALAXY_WATCH_MIN_SDK}–${GALAXY_WATCH_TARGET_SDK}+`,
    generationRange: GALAXY_WATCH_GENERATION_RANGE,
    pageSizeAligned: true,
  };
}

export type WatchActionType = 'pet' | 'snack' | 'train';

export interface WatchQaEntry {
  question: string;
  answer: string;
  timestamp?: string;
}

export interface WatchHostState {
  companionId: CompanionId;
  port: number;
  hostEnabled: boolean;
  lastActionLabel: string;
  qaHistory: WatchQaEntry[];
  unlockedStages: Record<CompanionId, EvolutionStageNumber>;
  companionXp: Record<CompanionId, number>;
  vitals: Record<CompanionId, CompanionVitals>;
  syncRevision: number;
  syncSource: GotchiSyncDeviceSource;
  lastDeviceLabel: string;
  updatedAt: string;
}

export interface WatchPairingEndpoint {
  ip: string;
  directUrl: string;
  phonePairUrl: string;
  watchUiUrl: string;
}

export interface WatchActionOutcome {
  allowed: boolean;
  remainingMs: number;
  nextVitals: CompanionVitals;
  nextCooldowns: Record<string, number>;
  xpDelta: number;
  bondDelta: number;
  energyDelta: number;
  happinessDelta: number;
  message: string;
}

export function isValidWatchLanHost(host: unknown): boolean {
  if (typeof host !== 'string') return false;
  const trimmed = host.trim();
  if (!trimmed || trimmed.length > 128) return false;
  if (/\s|[/?#\\@:]/.test(trimmed)) return false;
  if (/^(https?|wss?):/i.test(trimmed)) return false;
  return /^[a-z0-9][a-z0-9.-]*[a-z0-9]$/i.test(trimmed);
}

export function buildWatchPairingUrls(
  rawIps: ReadonlyArray<string>,
  rawPort: number = DEFAULT_WATCH_HTTP_PORT
): WatchPairingEndpoint[] {
  const port =
    Number.isFinite(rawPort) && rawPort >= 1024 && rawPort <= 65535
      ? Math.round(rawPort)
      : DEFAULT_WATCH_HTTP_PORT;
  const seen = new Set<string>();
  const endpoints: WatchPairingEndpoint[] = [];

  for (const candidate of rawIps) {
    const clean = typeof candidate === 'string' ? candidate.trim() : '';
    if (!isValidWatchLanHost(clean)) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    endpoints.push({
      ip: clean,
      directUrl: `http://${clean}:${port}/`,
      phonePairUrl: `http://${clean}:${port}/?pair=1&host=${encodeURIComponent(clean)}&port=${port}&kind=galaxy-watch`,
      watchUiUrl: `http://${clean}:${port}/?watch=1&touch=1`,
    });
  }

  return endpoints;
}

export function applyWatchCompanionAction(
  action: WatchActionType,
  companionId: CompanionId,
  vitals: CompanionVitals,
  cooldowns: Record<string, number>,
  nowMs: number = Date.now()
): WatchActionOutcome {
  const cleanCompanion = normalizeEvolutionCompanionId(companionId);
  const key = `${cleanCompanion}:watch:${action}`;

  if (action === 'pet') {
    const exp = cooldowns[key] ?? 0;
    const remainingMs = Math.max(0, exp - nowMs);
    if (remainingMs > 0) {
      return {
        allowed: false,
        remainingMs,
        nextVitals: vitals,
        nextCooldowns: cooldowns,
        xpDelta: 0,
        bondDelta: 0,
        energyDelta: 0,
        happinessDelta: 0,
        message: `Pet cooldown (${Math.ceil(remainingMs / 1000)}s remaining).`,
      };
    }
    const bondDelta = Math.min(4, 100 - vitals.bond);
    const happinessDelta = Math.min(5, 100 - vitals.happiness);
    const nextVitals: CompanionVitals = {
      energy: vitals.energy,
      happiness: Math.min(100, vitals.happiness + 5),
      bond: Math.min(100, vitals.bond + 4),
    };
    return {
      allowed: true,
      remainingMs: 0,
      nextVitals,
      nextCooldowns: { ...cooldowns, [key]: nowMs + 15_000 },
      xpDelta: 6,
      bondDelta: Math.max(1, bondDelta),
      energyDelta: 0,
      happinessDelta,
      message: 'Watch pat boosted Bond & Happiness (+6 XP).',
    };
  }

  const mappedAction = action === 'snack' ? 'feed' : 'play';
  const eligibility = checkCareEligibility({
    companionId: cleanCompanion,
    vitals,
    action: mappedAction,
    cooldowns,
    nowMs,
  });

  if (!eligibility.allowed) {
    return {
      allowed: false,
      remainingMs: eligibility.remainingMs,
      nextVitals: vitals,
      nextCooldowns: cooldowns,
      xpDelta: 0,
      bondDelta: 0,
      energyDelta: 0,
      happinessDelta: 0,
      message: eligibility.reason ?? 'Watch action cooling down.',
    };
  }

  if (action === 'snack') {
    const energyDelta = Math.min(100 - vitals.energy, 18);
    const happinessDelta = Math.min(100 - vitals.happiness, 8);
    const bondDelta = Math.min(100 - vitals.bond, 3);
    const nextVitals: CompanionVitals = {
      energy: Math.min(100, vitals.energy + 18),
      happiness: Math.min(100, vitals.happiness + 8),
      bond: Math.min(100, vitals.bond + 3),
    };
    return {
      allowed: true,
      remainingMs: 0,
      nextVitals,
      nextCooldowns: {
        ...cooldowns,
        [`${cleanCompanion}:care:feed`]: nowMs + ACTION_COOLDOWN_MS.feed,
      },
      xpDelta: 12,
      bondDelta,
      energyDelta,
      happinessDelta,
      message: `Fed ${COMPANION_PROFILES.find((p) => p.id === cleanCompanion)?.favoriteSnack || 'Cyber Snack'} (+12 XP).`,
    };
  }

  // action === 'train'
  const energyDelta = -Math.min(vitals.energy, 12);
  const happinessDelta = Math.min(100 - vitals.happiness, 14);
  const bondDelta = Math.min(100 - vitals.bond, 6);
  const nextVitals: CompanionVitals = {
    energy: Math.max(0, vitals.energy - 12),
    happiness: Math.min(100, vitals.happiness + 14),
    bond: Math.min(100, vitals.bond + 6),
  };
  return {
    allowed: true,
    remainingMs: 0,
    nextVitals,
    nextCooldowns: {
      ...cooldowns,
      [`${cleanCompanion}:care:play`]: nowMs + ACTION_COOLDOWN_MS.play,
    },
    xpDelta: 18,
    bondDelta,
    energyDelta,
    happinessDelta,
    message: 'Wrist tactical drill complete (+18 XP · +6 Bond).',
  };
}

export function createInitialWatchHostState(): WatchHostState {
  const env = createInitialGotchiEvolutionEnvelope({
    source: 'galaxy-watch',
    deviceLabel: 'Galaxy Watch Host :3000',
  });
  return {
    companionId: env.activeCompanion,
    port: DEFAULT_WATCH_HTTP_PORT,
    hostEnabled: true,
    lastActionLabel: 'Galaxy Watch :3000 Standby',
    qaHistory: [],
    unlockedStages: env.unlockedStages,
    companionXp: env.companionXp,
    vitals: env.vitals,
    syncRevision: 1,
    syncSource: 'galaxy-watch',
    lastDeviceLabel: 'Galaxy Watch Host :3000',
    updatedAt: env.updatedAt,
  };
}

export function normalizeWatchHostState(raw: unknown): WatchHostState {
  const base = createInitialWatchHostState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  const rawPort = Number(obj.port);
  const port =
    Number.isFinite(rawPort) && rawPort >= 1024 && rawPort <= 65535
      ? Math.round(rawPort)
      : DEFAULT_WATCH_HTTP_PORT;

  const qaHistory: WatchQaEntry[] = Array.isArray(obj.qaHistory)
    ? obj.qaHistory
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          question: String(item.question ?? '').trim().slice(0, 400),
          answer: String(item.answer ?? '').trim().slice(0, 1200),
          timestamp: typeof item.timestamp === 'string' ? item.timestamp : undefined,
        }))
        .filter((entry) => entry.question.length > 0 && entry.answer.length > 0)
        .slice(-12)
    : [];

  const env = createInitialGotchiEvolutionEnvelope({
    activeCompanion: normalizeEvolutionCompanionId(obj.companionId ?? obj.activeCompanion),
    unlockedStages:
      obj.unlockedStages && typeof obj.unlockedStages === 'object'
        ? (obj.unlockedStages as Partial<Record<CompanionId, EvolutionStageNumber>>)
        : undefined,
    companionXp:
      obj.companionXp && typeof obj.companionXp === 'object'
        ? (obj.companionXp as Partial<Record<CompanionId, number>>)
        : undefined,
    vitals:
      obj.vitals && typeof obj.vitals === 'object'
        ? (obj.vitals as Partial<Record<CompanionId, CompanionVitals>>)
        : undefined,
    source: normalizeEvolutionSyncSource(obj.syncSource ?? obj.lastSource),
    deviceLabel:
      typeof obj.lastDeviceLabel === 'string' && obj.lastDeviceLabel.trim()
        ? obj.lastDeviceLabel.trim().slice(0, 48)
        : base.lastDeviceLabel,
    revision:
      typeof obj.syncRevision === 'number' && Number.isFinite(obj.syncRevision)
        ? Math.max(1, Math.round(obj.syncRevision))
        : 1,
    updatedAt:
      typeof obj.updatedAt === 'string' && !Number.isNaN(Date.parse(obj.updatedAt))
        ? obj.updatedAt
        : base.updatedAt,
  });

  return {
    companionId: env.activeCompanion,
    port,
    hostEnabled: typeof obj.hostEnabled === 'boolean' ? obj.hostEnabled : true,
    lastActionLabel:
      typeof obj.lastActionLabel === 'string' && obj.lastActionLabel.trim()
        ? obj.lastActionLabel.trim().slice(0, 120)
        : base.lastActionLabel,
    qaHistory,
    unlockedStages: env.unlockedStages,
    companionXp: env.companionXp,
    vitals: env.vitals,
    syncRevision: env.revision,
    syncSource: env.lastSource,
    lastDeviceLabel: env.lastDeviceLabel,
    updatedAt: env.updatedAt,
  };
}

export function mergeWatchHostStateWithEvolutionEnvelope(
  watchState: WatchHostState,
  envelope: GotchiEvolutionSyncEnvelope
): { nextWatchState: WatchHostState; nextEnvelope: GotchiEvolutionSyncEnvelope; changed: boolean } {
  const localEnv = createInitialGotchiEvolutionEnvelope({
    activeCompanion: watchState.companionId,
    unlockedStages: watchState.unlockedStages,
    companionXp: watchState.companionXp,
    vitals: watchState.vitals,
    revision: watchState.syncRevision,
    source: watchState.syncSource,
    deviceLabel: watchState.lastDeviceLabel,
    updatedAt: watchState.updatedAt,
  });
  const { merged, changed } = mergeGotchiEvolutionEnvelopes(localEnv, envelope);
  const nextWatchState: WatchHostState = {
    ...watchState,
    companionId: merged.activeCompanion,
    unlockedStages: merged.unlockedStages,
    companionXp: merged.companionXp,
    vitals: merged.vitals,
    syncRevision: merged.revision,
    syncSource: merged.lastSource,
    lastDeviceLabel: merged.lastDeviceLabel,
    updatedAt: merged.updatedAt,
  };
  return { nextWatchState, nextEnvelope: merged, changed };
}

export function buildWatchAdbSideloadCommands(
  watchIp: string,
  port: number = DEFAULT_WATCH_HTTP_PORT
): { connectCmd: string; installCmd: string; forwardCmd: string } {
  const cleanHost = isValidWatchLanHost(watchIp) ? watchIp.trim() : '192.168.1.50';
  const safePort =
    Number.isFinite(port) && port >= 1024 && port <= 65535
      ? Math.round(port)
      : DEFAULT_WATCH_HTTP_PORT;
  return {
    connectCmd: `adb connect ${cleanHost}:5555`,
    installCmd: `adb install -r ${DEFAULT_WATCH_APK_FILENAME}`,
    forwardCmd: `adb forward tcp:${safePort} tcp:${safePort}`,
  };
}

export function buildWatchQaQuickPrompts(companionId: CompanionId): string[] {
  const profile =
    COMPANION_PROFILES.find((p) => p.id === companionId) ?? COMPANION_PROFILES[0];
  return [
    `What is ${profile.name}'s current Watch status & evolution focus?`,
    `How do I pair my Android Phone & OS Image evolutions to this Galaxy Watch on port 3000?`,
    `Give me a quick 3-step defensive RF/Wi-Fi check for ${profile.name}.`,
    `Show safe ADB sideload & wireless debugging steps for Wear OS.`,
  ];
}

export function buildWatchSystemInstruction(
  companionId: CompanionId,
  basePersona: string
): string {
  const profile =
    COMPANION_PROFILES.find((p) => p.id === companionId) ?? COMPANION_PROFILES[0];
  return [
    basePersona.trim(),
    `You are currently running inside the Samsung Galaxy Watch (Wear OS) PlatyPi Host on port ${DEFAULT_WATCH_HTTP_PORT}.`,
    `Active Gotchi: ${profile.name}. Keep answers concise and clear for wrist & paired phone screens, and support live evolution syncing between Galaxy Watch, Android Phone APK, and OS Images.`,
  ].join('\n\n');
}

export function buildWatchGradleKitEntries(options?: {
  packageId?: string;
  appName?: string;
  versionName?: string;
  versionCode?: number;
  port?: number;
}): Array<{ path: string; content: string }> {
  const packageId = options?.packageId?.trim() || DEFAULT_WATCH_PACKAGE_ID;
  const appName = options?.appName?.trim() || 'PlatyPi Watch';
  const versionName = options?.versionName?.trim() || '1.1.0';
  const versionCode =
    typeof options?.versionCode === 'number' && Number.isFinite(options.versionCode)
      ? Math.max(1, Math.round(options.versionCode))
      : 10100;
  const port =
    typeof options?.port === 'number' && options.port >= 1024 && options.port <= 65535
      ? Math.round(options.port)
      : DEFAULT_WATCH_HTTP_PORT;
  const pkgPath = packageId.replace(/\./g, '/');

  const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <uses-feature android:name="android.hardware.type.watch" android:required="true" />
  <uses-permission android:name="android.permission.INTERNET" />
  <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
  <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />
  <uses-permission android:name="android.permission.WAKE_LOCK" />
  <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />

  <application
    android:allowBackup="true"
    android:label="${appName}"
    android:usesCleartextTraffic="true"
    android:theme="@android:style/Theme.DeviceDefault">
    <meta-data
      android:name="com.google.android.wearable.standalone"
      android:value="true" />
    <activity
      android:name="${packageId}.MainActivity"
      android:exported="true"
      android:launchMode="singleTask">
      <intent-filter>
        <action android:name="android.intent.action.MAIN" />
        <category android:name="android.intent.category.LAUNCHER" />
      </intent-filter>
    </activity>
  </application>
</manifest>
`;

  const buildGradle = `plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.android")
}

android {
  namespace = "${packageId}"
  compileSdk = ${GALAXY_WATCH_COMPILE_SDK}

  defaultConfig {
    applicationId = "${packageId}"
    minSdk = ${GALAXY_WATCH_MIN_SDK}
    targetSdk = ${GALAXY_WATCH_TARGET_SDK}
    versionCode = ${versionCode}
    versionName = "${versionName}"

    ndk {
      // Covers Samsung Galaxy Watch 4–8 / Ultra (32-bit armeabi-v7a user-space) and 64-bit arm64-v8a targets.
      abiFilters += listOf(${GALAXY_WATCH_GRADLE_ABI_FILTERS.map((abi) => `"${abi}"`).join(', ')})
    }
  }

  packaging {
    jniLibs {
      // Ensures 16 KB page-size alignment compatibility on Android 15 / Wear OS 6+.
      useLegacyPackaging = false
    }
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }
  kotlinOptions {
    jvmTarget = "17"
  }
}
`;

  const watchHttpServerKt = `package ${packageId}

import android.content.Context
import java.io.File
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket

class WatchHttpServer(
  private val context: Context,
  private val port: Int = ${port}
) {
  @Volatile private var running = false
  private var serverSocket: ServerSocket? = null
  private val stateFile = File(context.filesDir, "platypi_watch_state.json")
  private val evolutionFile = File(context.filesDir, "platypi_gotchi_evolution_sync.json")

  fun start() {
    if (running) return
    running = true
    Thread {
      try {
        serverSocket = ServerSocket(port)
        while (running) {
          val client = serverSocket?.accept() ?: break
          Thread { handleClient(client) }.start()
        }
      } catch (_: Exception) {
        running = false
      }
    }.start()
  }

  fun stop() {
    running = false
    try { serverSocket?.close() } catch (_: Exception) {}
  }

  fun readWatchStateJson(): String {
    return if (stateFile.exists()) stateFile.readText(Charsets.UTF_8)
    else """{"ok":true,"companionId":"platygotchi","port":$port,"hostEnabled":true}"""
  }

  fun writeWatchStateJson(json: String) {
    stateFile.writeText(json, Charsets.UTF_8)
  }

  fun readEvolutionSyncJson(): String {
    return if (evolutionFile.exists()) evolutionFile.readText(Charsets.UTF_8)
    else readWatchStateJson()
  }

  fun writeEvolutionSyncJson(json: String) {
    evolutionFile.writeText(json, Charsets.UTF_8)
  }

  private fun handleClient(socket: Socket) {
    socket.use { s ->
      val reader = s.getInputStream().bufferedReader(Charsets.UTF_8)
      val requestLine = reader.readLine() ?: return
      val parts = requestLine.split(" ")
      val method = parts.getOrNull(0) ?: "GET"
      val rawPath = (parts.getOrNull(1) ?: "/").substringBefore("?")

      var contentLength = 0
      while (true) {
        val line = reader.readLine() ?: break
        if (line.isEmpty()) break
        if (line.lowercase().startsWith("content-length:")) {
          contentLength = line.substringAfter(":").trim().toIntOrNull() ?: 0
        }
      }

      val body = if (method == "POST" && contentLength > 0) {
        val buf = CharArray(contentLength.coerceAtMost(262144))
        val read = reader.read(buf)
        if (read > 0) String(buf, 0, read) else ""
      } else ""

      val out = s.getOutputStream()
      if (method == "OPTIONS") {
        out.write("HTTP/1.1 204 No Content\\r\\nAccess-Control-Allow-Origin: *\\r\\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\\r\\nAccess-Control-Allow-Headers: Content-Type\\r\\nConnection: close\\r\\n\\r\\n".toByteArray())
        return
      }

      val jsonResponse = when {
        rawPath == "/api/health" -> """{"ok":true,"host":"galaxy-watch","port":$port,"mode":"watch-host"}"""
        rawPath == "/api/watch/state" && method == "POST" -> {
          writeWatchStateJson(body)
          """{"ok":true,"saved":true,"state":$body}"""
        }
        rawPath == "/api/watch/state" -> """{"ok":true,"source":"watch-apk-native","state":\${readWatchStateJson()}}"""
        rawPath == "/api/gotchi/evolution-sync" && method == "POST" -> {
          writeEvolutionSyncJson(body)
          """{"ok":true,"source":"watch-apk-native","envelope":\${readEvolutionSyncJson()}}"""
        }
        rawPath == "/api/gotchi/evolution-sync" -> """{"ok":true,"source":"watch-apk-native","envelope":\${readEvolutionSyncJson()}}"""
        else -> null
      }

      if (jsonResponse != null) {
        val headers = "HTTP/1.1 200 OK\\r\\nContent-Type: application/json; charset=utf-8\\r\\nAccess-Control-Allow-Origin: *\\r\\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\\r\\nAccess-Control-Allow-Headers: Content-Type\\r\\nConnection: close\\r\\n\\r\\n"
        out.write(headers.toByteArray(Charsets.UTF_8))
        out.write(jsonResponse.toByteArray(Charsets.UTF_8))
        return
      }

      val assetRel = if (rawPath == "/" || rawPath.isEmpty()) "www/index.html" else "www/" + rawPath.trimStart('/')
      try {
        val bytes = context.assets.open(assetRel).readBytes()
        val ct = when {
          assetRel.endsWith(".html") -> "text/html; charset=utf-8"
          assetRel.endsWith(".js") -> "application/javascript; charset=utf-8"
          assetRel.endsWith(".css") -> "text/css; charset=utf-8"
          else -> "application/octet-stream"
        }
        out.write("HTTP/1.1 200 OK\\r\\nAccess-Control-Allow-Origin: *\\r\\nContent-Type: $ct\\r\\nConnection: close\\r\\n\\r\\n".toByteArray())
        out.write(bytes)
      } catch (_: Exception) {
        out.write("HTTP/1.1 404 Not Found\\r\\nConnection: close\\r\\n\\r\\n".toByteArray())
      }
    }
  }
}
`;

  const mainActivityKt = `package ${packageId}

import android.app.Activity
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView

class MainActivity : Activity() {
  private lateinit var watchServer: WatchHttpServer

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    watchServer = WatchHttpServer(applicationContext, ${port})
    watchServer.start()
    val wv = WebView(this)
    wv.settings.javaScriptEnabled = true
    wv.settings.domStorageEnabled = true
    wv.addJavascriptInterface(object {
      @JavascriptInterface fun getWatchStateJson(): String = watchServer.readWatchStateJson()
      @JavascriptInterface fun saveWatchStateJson(json: String) = watchServer.writeWatchStateJson(json)
      @JavascriptInterface fun getEvolutionSyncJson(): String = watchServer.readEvolutionSyncJson()
      @JavascriptInterface fun saveEvolutionSyncJson(json: String) = watchServer.writeEvolutionSyncJson(json)
    }, "PlatyPiWatch")
    wv.loadUrl("file:///android_asset/www/index.html?watch=1&touch=1")
    setContentView(wv)
  }

  override fun onDestroy() {
    watchServer.stop()
    super.onDestroy()
  }
}
`;

  return [
    { path: 'settings.gradle.kts', content: `rootProject.name = "PlatyPiWatch"\ninclude(":app")\n` },
    { path: 'app/build.gradle.kts', content: buildGradle },
    { path: 'app/src/main/AndroidManifest.xml', content: manifestXml },
    { path: `app/src/main/java/${pkgPath}/WatchHttpServer.kt`, content: watchHttpServerKt },
    { path: `app/src/main/java/${pkgPath}/MainActivity.kt`, content: mainActivityKt },
  ];
}

export function getWatchAllCompanionDefaults(): Record<CompanionId, number> {
  const out = {} as Record<CompanionId, number>;
  for (const cid of ALL_EVOLUTION_COMPANION_IDS) {
    out[cid] = INITIAL_UNLOCKED_STAGES[cid] ?? 1;
  }
  return out;
}
