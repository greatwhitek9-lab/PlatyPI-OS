export type AndroidBackendMode = 'hosted' | 'termux-local' | 'offline-static';

export interface AndroidKitConfigOptions {
  mode: AndroidBackendMode;
  serverUrl?: string;
  appId?: string;
  appName?: string;
  versionName?: string;
  versionCode?: number;
}

export const DEFAULT_ANDROID_APP_ID = 'app.platypi.companion';
export const DEFAULT_ANDROID_APP_NAME = 'PlatyPi';
export const DEFAULT_ANDROID_SHARED_URL =
  'https://ais-pre-mpn22dwctjsgyshrbvzore-266334406108.us-west1.run.app';

export function normalizeAndroidServerUrl(raw: string | undefined): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

export function sanitizeAndroidPackageId(raw: string | undefined): string {
  const candidate = String(raw ?? '').trim().toLowerCase();
  if (/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,4}$/.test(candidate)) {
    return candidate;
  }
  return DEFAULT_ANDROID_APP_ID;
}

export function buildCapacitorPackageJson(appName = DEFAULT_ANDROID_APP_NAME): string {
  return JSON.stringify(
    {
      name: 'platypi-android-apk',
      version: '1.0.0',
      description: `${appName} — Android Capacitor + Termux APK Packaging Kit`,
      private: true,
      scripts: {
        'apk:sync': 'npx cap sync android',
        'apk:debug': 'cd android && ./gradlew assembleDebug',
        'apk:release': 'cd android && ./gradlew assembleRelease',
      },
      dependencies: {
        '@capacitor/android': '^7.2.0',
        '@capacitor/app': '^7.0.1',
        '@capacitor/core': '^7.2.0',
      },
      devDependencies: {
        '@capacitor/cli': '^7.2.0',
      },
    },
    null,
    2
  );
}

export function buildCapacitorConfigJson(options: AndroidKitConfigOptions): string {
  const appId = sanitizeAndroidPackageId(options.appId);
  const appName = (options.appName ?? DEFAULT_ANDROID_APP_NAME).trim() || DEFAULT_ANDROID_APP_NAME;
  const normalizedUrl =
    options.mode === 'hosted'
      ? normalizeAndroidServerUrl(options.serverUrl) || DEFAULT_ANDROID_SHARED_URL
      : options.mode === 'termux-local'
        ? 'http://127.0.0.1:3000'
        : '';

  const config: Record<string, unknown> = {
    appId,
    appName,
    webDir: 'www',
    android: {
      allowMixedContent: options.mode === 'termux-local',
      backgroundColor: '#090C10',
    },
    plugins: {
      SplashScreen: {
        backgroundColor: '#090C10',
      },
    },
  };

  if (normalizedUrl) {
    config.server = {
      url: normalizedUrl,
      cleartext: normalizedUrl.startsWith('http://'),
    };
  }

  return JSON.stringify(config, null, 2);
}

export function buildBubblewrapTwaManifest(options: AndroidKitConfigOptions): string {
  const appId = sanitizeAndroidPackageId(options.appId);
  const appName = (options.appName ?? DEFAULT_ANDROID_APP_NAME).trim() || DEFAULT_ANDROID_APP_NAME;
  const origin =
    normalizeAndroidServerUrl(options.serverUrl) || DEFAULT_ANDROID_SHARED_URL;
  const host = new URL(origin).host;

  return JSON.stringify(
    {
      packageId: appId,
      host,
      name: `${appName} — Defensive Companion`,
      launcherName: appName,
      display: 'standalone',
      themeColor: '#090C10',
      navigationColor: '#090C10',
      backgroundColor: '#090C10',
      enableNotifications: false,
      startUrl: '/',
      iconUrl: `${origin}/pwa-512x512.png`,
      maskableIconUrl: `${origin}/pwa-maskable-512x512.png`,
      appVersionName: options.versionName ?? '1.0.0',
      appVersionCode: options.versionCode ?? 1,
      fallbackType: 'customtabs',
    },
    null,
    2
  );
}

export const BUILD_APK_SH = `#!/usr/bin/env bash
set -euo pipefail

echo "================================================================="
echo " PlatyPi Android APK Builder (Capacitor 7 + Gradle)"
echo " Requires: Node.js 18+, Java JDK 17 or 21, and Android SDK"
echo "================================================================="

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js 18+ is required."
  exit 1
fi
if ! command -v java >/dev/null 2>&1; then
  echo "[ERROR] Java JDK 17+ is required (set JAVA_HOME)."
  exit 1
fi

npm install

if [ ! -d "android" ]; then
  npx cap add android
fi

# Bake Firmware Crest icons into every Android drawable & mipmap launcher density
if [ -f "www/pwa-512x512.png" ]; then
  mkdir -p android/app/src/main/res/drawable
  cp www/pwa-512x512.png android/app/src/main/res/drawable/platypi_icon.png
  for DPI in mdpi hdpi xxhdpi xhdpi xxxhdpi; do
    MIP_DIR="android/app/src/main/res/mipmap-\${DPI}"
    mkdir -p "$MIP_DIR"
    SRC_ICON="www/pwa-192x192.png"
    if [ "$DPI" = "xxxhdpi" ] || [ ! -f "$SRC_ICON" ]; then
      SRC_ICON="www/pwa-512x512.png"
    fi
    cp "$SRC_ICON" "$MIP_DIR/ic_launcher.png"
    cp "$SRC_ICON" "$MIP_DIR/ic_launcher_round.png"
    if [ -f "www/pwa-maskable-512x512.png" ]; then
      cp www/pwa-maskable-512x512.png "$MIP_DIR/ic_launcher_foreground.png"
    fi
  done
fi

npx cap sync android

# Configure Android USB OTG Host permissions, USB_DEVICE_ATTACHED filter, and device_filter.xml
mkdir -p android/app/src/main/res/xml
cat > android/app/src/main/res/xml/device_filter.xml << 'EOF'
<?xml version="1.0" encoding="utf-8"?>
<resources>
  <usb-device class="8" />
  <usb-device vendor-id="7504" product-id="24578" />
  <usb-device vendor-id="7504" product-id="24579" />
  <usb-device vendor-id="7504" product-id="24713" />
  <usb-device vendor-id="7504" product-id="52245" />
  <usb-device vendor-id="3034" />
  <usb-device vendor-id="3315" />
  <usb-device vendor-id="3725" />
  <usb-device vendor-id="2118" />
  <usb-device vendor-id="9047" />
  <usb-device vendor-id="5263" />
  <usb-device vendor-id="9114" />
  <usb-device vendor-id="6421" />
  <usb-device vendor-id="12346" />
  <usb-device vendor-id="4292" />
  <usb-device vendor-id="6790" />
  <usb-device vendor-id="1027" />
  <usb-device vendor-id="5446" />
</resources>
EOF
node -e '
const fs = require("fs");
const p = "android/app/src/main/AndroidManifest.xml";
if (fs.existsSync(p)) {
  let xml = fs.readFileSync(p, "utf8");
  if (!xml.includes("android.hardware.usb.host")) {
    xml = xml.replace("<application", "    <uses-feature android:name=\"android.hardware.usb.host\" android:required=\"false\" />\n    <uses-permission android:name=\"android.permission.ACCESS_NETWORK_STATE\" />\n    <uses-permission android:name=\"android.permission.ACCESS_WIFI_STATE\" />\n    <uses-permission android:name=\"android.permission.CHANGE_NETWORK_STATE\" />\n    <uses-permission android:name=\"android.permission.CHANGE_WIFI_STATE\" />\n    <uses-permission android:name=\"android.permission.ACCESS_COARSE_LOCATION\" />\n    <uses-permission android:name=\"android.permission.ACCESS_FINE_LOCATION\" />\n    <uses-permission android:name=\"android.permission.BLUETOOTH_SCAN\" />\n    <uses-permission android:name=\"android.permission.BLUETOOTH_CONNECT\" />\n    <uses-permission android:name=\"android.permission.READ_EXTERNAL_STORAGE\" android:maxSdkVersion=\"32\" />\n    <uses-permission android:name=\"android.permission.WRITE_EXTERNAL_STORAGE\" android:maxSdkVersion=\"28\" />\n\n    <application");
  }
  if (!xml.includes("USB_DEVICE_ATTACHED")) {
    xml = xml.replace("</activity>", "            <intent-filter>\n                <action android:name=\"android.hardware.usb.action.USB_DEVICE_ATTACHED\" />\n            </intent-filter>\n            <meta-data android:name=\"android.hardware.usb.action.USB_DEVICE_ATTACHED\" android:resource=\"@xml/device_filter\" />\n        </activity>");
  }
  fs.writeFileSync(p, xml, "utf8");
}
'

cd android
chmod +x ./gradlew
./gradlew assembleDebug

APK_PATH="app/build/outputs/apk/debug/app-debug.apk"
if [ -f "$APK_PATH" ]; then
  cp "$APK_PATH" ../PlatyPi-debug.apk
  echo ""
  echo "[SUCCESS] Ready-to-install APK created: ./PlatyPi-debug.apk"
  echo "Install via USB debugging: adb install -r ../PlatyPi-debug.apk"
fi
`;

export const BUILD_APK_BAT = `@echo off
setlocal EnableDelayedExpansion
title PlatyPi Android APK Builder
cd /d "%~dp0"

echo =================================================================
echo  PlatyPi Android APK Builder (Capacitor 7 + Gradle)
echo  Requires: Node.js 18+, Java JDK 17+, Android Studio / SDK
echo =================================================================

where node >nul 2>&1 || (echo [ERROR] Node.js 18+ not found. & pause & exit /b 1)
where java >nul 2>&1 || (echo [ERROR] Java JDK 17+ not found. & pause & exit /b 1)

call npm install || exit /b 1

if not exist "android\\" (
  call npx cap add android || exit /b 1
)

if exist "www\\pwa-512x512.png" (
  if not exist "android\\app\\src\\main\\res\\drawable" mkdir "android\\app\\src\\main\\res\\drawable"
  copy /Y "www\\pwa-512x512.png" "android\\app\\src\\main\\res\\drawable\\platypi_icon.png" >nul
  for %%D in (mdpi hdpi xhdpi xxhdpi xxxhdpi) do (
    if not exist "android\\app\\src\\main\\res\\mipmap-%%D" mkdir "android\\app\\src\\main\\res\\mipmap-%%D"
    copy /Y "www\\pwa-512x512.png" "android\\app\\src\\main\\res\\mipmap-%%D\\ic_launcher.png" >nul
    copy /Y "www\\pwa-512x512.png" "android\\app\\src\\main\\res\\mipmap-%%D\\ic_launcher_round.png" >nul
    if exist "www\\pwa-maskable-512x512.png" copy /Y "www\\pwa-maskable-512x512.png" "android\\app\\src\\main\\res\\mipmap-%%D\\ic_launcher_foreground.png" >nul
  )
)

call npx cap sync android || exit /b 1

if not exist "android\\app\\src\\main\\res\\xml" mkdir "android\\app\\src\\main\\res\\xml"
(
echo ^<?xml version="1.0" encoding="utf-8"?^>
echo ^<resources^>
echo   ^<usb-device class="8" /^>
echo   ^<usb-device vendor-id="7504" product-id="24578" /^>
echo   ^<usb-device vendor-id="7504" product-id="24579" /^>
echo   ^<usb-device vendor-id="7504" product-id="24713" /^>
echo   ^<usb-device vendor-id="7504" product-id="52245" /^>
echo   ^<usb-device vendor-id="3034" /^>
echo   ^<usb-device vendor-id="3315" /^>
echo   ^<usb-device vendor-id="3725" /^>
echo   ^<usb-device vendor-id="2118" /^>
echo   ^<usb-device vendor-id="9047" /^>
echo   ^<usb-device vendor-id="5263" /^>
echo   ^<usb-device vendor-id="9114" /^>
echo   ^<usb-device vendor-id="6421" /^>
echo   ^<usb-device vendor-id="12346" /^>
echo   ^<usb-device vendor-id="4292" /^>
echo   ^<usb-device vendor-id="6790" /^>
echo   ^<usb-device vendor-id="1027" /^>
echo   ^<usb-device vendor-id="5446" /^>
echo ^</resources^>
) > "android\\app\\src\\main\\res\\xml\\device_filter.xml"
node -e "const fs=require('fs'),nl=String.fromCharCode(10),p='android/app/src/main/AndroidManifest.xml';if(fs.existsSync(p)){let x=fs.readFileSync(p,'utf8');if(!x.includes('android.hardware.usb.host')){x=x.replace('<application','<uses-feature android:name=\'android.hardware.usb.host\' android:required=\'false\' />'+nl+'<uses-permission android:name=\'android.permission.ACCESS_NETWORK_STATE\' />'+nl+'<uses-permission android:name=\'android.permission.ACCESS_WIFI_STATE\' />'+nl+'<uses-permission android:name=\'android.permission.CHANGE_NETWORK_STATE\' />'+nl+'<uses-permission android:name=\'android.permission.CHANGE_WIFI_STATE\' />'+nl+'<uses-permission android:name=\'android.permission.ACCESS_COARSE_LOCATION\' />'+nl+'<uses-permission android:name=\'android.permission.ACCESS_FINE_LOCATION\' />'+nl+'<uses-permission android:name=\'android.permission.BLUETOOTH_SCAN\' />'+nl+'<uses-permission android:name=\'android.permission.BLUETOOTH_CONNECT\' />'+nl+'<uses-permission android:name=\'android.permission.READ_EXTERNAL_STORAGE\' android:maxSdkVersion=\'32\' />'+nl+'<uses-permission android:name=\'android.permission.WRITE_EXTERNAL_STORAGE\' android:maxSdkVersion=\'28\' />'+nl+'<application');}if(!x.includes('USB_DEVICE_ATTACHED')){x=x.replace('</activity>','<intent-filter><action android:name=\'android.hardware.usb.action.USB_DEVICE_ATTACHED\' /></intent-filter>'+nl+'<meta-data android:name=\'android.hardware.usb.action.USB_DEVICE_ATTACHED\' android:resource=\'@xml/device_filter\' />'+nl+'</activity>');}fs.writeFileSync(p,x,'utf8');}"

pushd android
call gradlew.bat assembleDebug || (popd & pause & exit /b 1)
popd

if exist "android\\app\\build\\outputs\\apk\\debug\\app-debug.apk" (
  copy /Y "android\\app\\build\\outputs\\apk\\debug\\app-debug.apk" "PlatyPi-debug.apk" >nul
  echo.
  echo [SUCCESS] Ready-to-install APK created: %cd%\\PlatyPi-debug.apk
  echo Sideload onto Android phone via USB: adb install -r PlatyPi-debug.apk
)
pause
`;

export const GITHUB_ACTIONS_BUILD_APK_YML = `name: Build PlatyPi Android APK

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

jobs:
  build-android-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js 22
        uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Setup Java 21
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '21'

      - name: Setup Android SDK
        uses: android-actions/setup-android@v3

      - name: Install Capacitor & bake PlatyPi Firmware Crest icons
        run: |
          npm install
          if [ ! -d "android" ]; then
            npx cap add android
          fi
          if [ -f "www/pwa-512x512.png" ]; then
            mkdir -p android/app/src/main/res/drawable
            cp www/pwa-512x512.png android/app/src/main/res/drawable/platypi_icon.png
            for DPI in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
              MIP_DIR="android/app/src/main/res/mipmap-\${DPI}"
              mkdir -p "$MIP_DIR"
              SRC_ICON="www/pwa-192x192.png"
              if [ "$DPI" = "xxxhdpi" ] || [ ! -f "$SRC_ICON" ]; then SRC_ICON="www/pwa-512x512.png"; fi
              cp "$SRC_ICON" "$MIP_DIR/ic_launcher.png"
              cp "$SRC_ICON" "$MIP_DIR/ic_launcher_round.png"
              if [ -f "www/pwa-maskable-512x512.png" ]; then
                cp www/pwa-maskable-512x512.png "$MIP_DIR/ic_launcher_foreground.png"
              fi
            done
          fi
          npx cap sync android
          mkdir -p android/app/src/main/res/xml
          printf '%s\\n' '<?xml version="1.0" encoding="utf-8"?>' '<resources>' '  <usb-device class="8" />' '  <usb-device vendor-id="7504" product-id="24578" />' '  <usb-device vendor-id="7504" product-id="24579" />' '  <usb-device vendor-id="7504" product-id="24713" />' '  <usb-device vendor-id="7504" product-id="52245" />' '  <usb-device vendor-id="3034" />' '  <usb-device vendor-id="3315" />' '  <usb-device vendor-id="3725" />' '  <usb-device vendor-id="2118" />' '  <usb-device vendor-id="9047" />' '  <usb-device vendor-id="5263" />' '  <usb-device vendor-id="9114" />' '  <usb-device vendor-id="6421" />' '  <usb-device vendor-id="12346" />' '  <usb-device vendor-id="4292" />' '  <usb-device vendor-id="6790" />' '  <usb-device vendor-id="1027" />' '  <usb-device vendor-id="5446" />' '</resources>' > android/app/src/main/res/xml/device_filter.xml
          node -e 'const fs=require("fs"),p="android/app/src/main/AndroidManifest.xml";if(fs.existsSync(p)){let x=fs.readFileSync(p,"utf8");if(!x.includes("android.hardware.usb.host")){x=x.replace("<application","    <uses-feature android:name=\\"android.hardware.usb.host\\" android:required=\\"false\\" />\\n    <uses-permission android:name=\\"android.permission.ACCESS_NETWORK_STATE\\" />\\n    <uses-permission android:name=\\"android.permission.ACCESS_WIFI_STATE\\" />\\n    <uses-permission android:name=\\"android.permission.CHANGE_NETWORK_STATE\\" />\\n    <uses-permission android:name=\\"android.permission.CHANGE_WIFI_STATE\\" />\\n    <uses-permission android:name=\\"android.permission.ACCESS_COARSE_LOCATION\\" />\\n    <uses-permission android:name=\\"android.permission.ACCESS_FINE_LOCATION\\" />\\n    <uses-permission android:name=\\"android.permission.BLUETOOTH_SCAN\\" />\\n    <uses-permission android:name=\\"android.permission.BLUETOOTH_CONNECT\\" />\\n    <uses-permission android:name=\\"android.permission.READ_EXTERNAL_STORAGE\\" android:maxSdkVersion=\\"32\\" />\\n    <uses-permission android:name=\\"android.permission.WRITE_EXTERNAL_STORAGE\\" android:maxSdkVersion=\\"28\\" />\\n\\n    <application");}if(!x.includes("USB_DEVICE_ATTACHED")){x=x.replace("</activity>","            <intent-filter>\\n                <action android:name=\\"android.hardware.usb.action.USB_DEVICE_ATTACHED\\" />\\n            </intent-filter>\\n            <meta-data android:name=\\"android.hardware.usb.action.USB_DEVICE_ATTACHED\\" android:resource=\\"@xml/device_filter\\" />\\n        </activity>");}fs.writeFileSync(p,x,"utf8");}'

      - name: Assemble signed debug APK
        working-directory: android
        run: |
          chmod +x ./gradlew
          ./gradlew assembleDebug

      - name: Upload ready-to-install PlatyPi APK
        uses: actions/upload-artifact@v4
        with:
          name: PlatyPi-Android-APK
          path: android/app/build/outputs/apk/debug/app-debug.apk
          if-no-files-found: error
`;

export const TERMUX_ANDROID_START_SH = `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPi — Android Termux Native Backend & Local AI Companion Runner
# Runs PlatyPi portable Node.js server + defensive tools directly on Android
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"
TERMUX_PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
if [ -d "$TERMUX_PREFIX/lib" ]; then
  export LD_LIBRARY_PATH="$TERMUX_PREFIX/lib\${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi

is_bin_runnable() {
  local bin_name="$1"
  command -v "$bin_name" >/dev/null 2>&1 || return 1
  case "$bin_name" in
    node) "$bin_name" -e "process.exit(0)" >/dev/null 2>&1 ;;
    *) "$bin_name" --version >/dev/null 2>&1 ;;
  esac
}

repair_termux_mirrors() {
  local prefix="$TERMUX_PREFIX"
  local mirror_url="$1"
  mkdir -p "$prefix/etc/apt/sources.list.d" "$prefix/etc/termux" 2>/dev/null || true
  rm -f "$prefix/etc/apt/sources.list" "$prefix/etc/apt/sources.list.d"/*.list 2>/dev/null || true
  printf 'deb %s stable main\n' "$mirror_url" > "$prefix/etc/apt/sources.list" 2>/dev/null || true
  if [ -d "$prefix/etc/termux/mirrors/default" ]; then
    rm -rf "$prefix/etc/termux/chosen_mirrors" 2>/dev/null || true
    ln -s "$prefix/etc/termux/mirrors/default" "$prefix/etc/termux/chosen_mirrors" 2>/dev/null || true
  fi
}

repair_node_shared_libs() {
  local allow_insecure="\${1:-0}"
  local auth_flag=""
  [ "$allow_insecure" = "1" ] && auth_flag="--allow-unauthenticated"
  DEBIAN_FRONTEND=noninteractive dpkg --configure -a >/dev/null 2>&1 || true
  if [ "$allow_insecure" = "1" ]; then
    apt-get -o Acquire::AllowInsecureRepositories=true -o Acquire::AllowDowngradeToInsecureRepositories=true update -y >/dev/null 2>&1 || true
  else
    apt-get update -y >/dev/null 2>&1 || true
  fi
  DEBIAN_FRONTEND=noninteractive apt-get upgrade -y $auth_flag -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" >/dev/null 2>&1 || true
  DEBIAN_FRONTEND=noninteractive apt-get dist-upgrade -y $auth_flag -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" >/dev/null 2>&1 || true
  for lib_pkg in libicu libc++ openssl zlib c-ares libuv libsqlite libnghttp2 libnghttp3 brotli ada simdjson simdutf zstd; do
    DEBIAN_FRONTEND=noninteractive apt-get install -y --reinstall $auth_flag -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" "$lib_pkg" >/dev/null 2>&1 || true
  done
}

install_termux_pkg() {
  local bin_name="$1"
  shift
  local pkg_candidates=("$@")
  if is_bin_runnable "$bin_name"; then
    return 0
  fi
  if ! command -v apt-get >/dev/null 2>&1; then
    return 1
  fi
  if [ "$bin_name" = "node" ] && command -v node >/dev/null 2>&1; then
    repair_node_shared_libs 0
    is_bin_runnable node && return 0
  fi
  DEBIAN_FRONTEND=noninteractive dpkg --configure -a >/dev/null 2>&1 || true
  for pkg_name in "\${pkg_candidates[@]}"; do
    apt-get update -y >/dev/null 2>&1 || true
    DEBIAN_FRONTEND=noninteractive apt-get install -y -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" "$pkg_name" >/dev/null 2>&1 || true
    if is_bin_runnable "$bin_name"; then return 0; fi
    if [ "$bin_name" = "node" ]; then
      repair_node_shared_libs 0
      DEBIAN_FRONTEND=noninteractive apt-get install -y --reinstall -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" "$pkg_name" >/dev/null 2>&1 || true
      is_bin_runnable "$bin_name" && return 0
    fi
  done
  for mirror_url in \
    "https://packages-cf.termux.dev/apt/termux-main" \
    "https://packages.termux.dev/apt/termux-main" \
    "https://grimler.se/termux/termux-main"; do
    repair_termux_mirrors "$mirror_url"
    for pkg_name in "\${pkg_candidates[@]}"; do
      apt-get update -y >/dev/null 2>&1 || true
      DEBIAN_FRONTEND=noninteractive apt-get install -y -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" "$pkg_name" >/dev/null 2>&1 || true
      if is_bin_runnable "$bin_name"; then return 0; fi
      if [ "$bin_name" = "node" ]; then
        repair_node_shared_libs 0
        DEBIAN_FRONTEND=noninteractive apt-get install -y --reinstall -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" "$pkg_name" >/dev/null 2>&1 || true
        is_bin_runnable "$bin_name" && return 0
      fi
    done
  done
  return 1
}

echo "[PlatyPi Android Termux] Checking Node.js runtime..."
install_termux_pkg node nodejs-lts nodejs || true

if ! is_bin_runnable node; then
  echo "[!] Termux Node.js could not run cleanly."
  node -e "process.exit(0)" 2>&1 | tail -n 6 || true
  apt-get update 2>&1 | tail -n 6 || true
  echo "    Run: apt-get update && apt-get dist-upgrade -y && apt-get install -y --reinstall libicu libc++ nodejs-lts"
  exit 1
fi

export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$TERMUX_PREFIX/bin:$PATH"
for IW_CAND in "$TERMUX_PREFIX/bin/iw" /usr/sbin/iw /sbin/iw /usr/bin/iw; do
  if [ -x "$IW_CAND" ]; then
    export PLATYPI_IW_PATH="$IW_CAND"
    break
  fi
done
if [ "$(id -u)" -eq 0 ]; then
  export PLATYPI_IS_ADMIN=1
  echo "[PlatyPi Android Termux] Root active — USB Wi-Fi mode switching enabled."
else
  echo "[PlatyPi Android Termux] Standard Termux mode — connect a Pi 5 or Kali/Parrot host (or use root/NetHunter) for raw 802.11 mode switching."
fi

echo "[PlatyPi Android Termux] Starting local backend on http://127.0.0.1:3000 ..."
PORT=3000 NO_OPEN=1 node portable-server.mjs &
SERVER_PID=$!

cleanup() {
  kill "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT

for _ in $(seq 1 40); do
  if node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    break
  fi
  sleep 0.25
done

if command -v termux-open-url >/dev/null 2>&1; then
  termux-open-url "http://127.0.0.1:3000" >/dev/null 2>&1 || true
else
  echo "Open Chrome on Android to: http://127.0.0.1:3000 (then tap Install App!)"
fi

wait "$SERVER_PID"
`;

export const ANDROID_APK_README_TXT = `===============================================================================
PlatyPi OS for Android — 100% Local Offline APK & Companion Kit
===============================================================================

OPTION 1 (RECOMMENDED — 100% LOCAL OFFLINE APP, NO WEB LINK NEEDED):
  - Install the pre-built, signed PlatyPi.apk directly from the Guide tab
    or from /PlatyPi/PlatyPi.apk on your Pi 5 / portable drive (or via USB-C).
  - PlatyPi.apk stores the full compiled React UI, Tailwind CSS, and all 6
    Gotchi 3D images right inside assets/www/ and boots locally from
    file:///android_asset/www/index.html?touch=1 with Touch Mode enabled.
  - Every PlatyPi fix or feature addition automatically rebuilds PlatyPi.apk
    with a strictly incremented versionCode and the same persistent signing
    key so updates install cleanly right over your existing app!

OPTION 2 (OPTIONAL FULL LOCAL NODE.JS HARDWARE BACKEND VIA TERMUX):
  - Install Termux from F-Droid and run:
      chmod +x termux/start-platypi-termux.sh && ./termux/start-platypi-termux.sh
  - Runs the zero-dependency PlatyPi server locally on http://127.0.0.1:3000
    for local Wi-Fi/BLE/Heltec T114 v2 fusion on Android.

OPTION 3 (OPTIONAL CUSTOM CAPACITOR / GRADLE BUILD):
  - Windows: Double-click build-apk.bat (creates PlatyPi-debug.apk)
  - Linux/macOS: chmod +x build-apk.sh && ./build-apk.sh (creates PlatyPi-debug.apk)
  - GitHub Actions: Push to GitHub -> Actions -> "Build PlatyPi Android APK"
    to build PlatyPi-debug.apk in the cloud.
  - Install via USB debugging: adb install -r PlatyPi-debug.apk

Included Bundle Contents:
  - www/                            Pre-compiled PlatyPi frontend + icons
  - capacitor.config.json           Capacitor 7 Android shell configuration
  - package.json                    Capacitor dependencies & Gradle scripts
  - .github/workflows/              Optional cloud Gradle builder (PlatyPi-debug.apk)
  - twa-manifest.json               Optional Bubblewrap TWA manifest
  - termux/                         On-device Termux Node backend + router.py
===============================================================================
`;
