/**
 * PlatyPi OS — OS Image Boot Splash, Plymouth Theme & Desktop Lock Generators
 *
 * Pure browser-safe and Node-safe string generators consumed by:
 *  - Raspberry Pi 5 Direct-Flash `.img.gz` builder
 *  - Kali / Parrot Linux Writable USB `.img.gz` / `.zip` builder
 *  - Windows 10/11 Writable USB `.img.gz` / `.zip` builder
 */

import {
  buildOsDesktopBootConfigPayload,
  normalizeDesktopSecurityConfig,
  type DesktopSecurityConfig,
} from './desktopBootSecurity.ts';

export const PLATYPI_PLYMOUTH_THEME_NAME = 'platypi-gotchi';
export const PLATYPI_BOOTSPLASH_ASSET_RELATIVE_PATH =
  'src/assets/images/gotchi_cyberpunk_bootsplash_1798324808144.jpg';
export const PLATYPI_BOOT_EMBLEM_ASSET_RELATIVE_PATH = 'public/pwa-512x512.png';
export const PLATYPI_BOOT_EMBLEM_FALLBACK_ASSET_RELATIVE_PATH = 'public/apple-touch-icon.png';
export const PLATYPI_BOOT_EMBLEM_FILENAME = 'platypi-boot-emblem.png';

export function generatePlymouthThemeManifest(): string {
  return `[Plymouth Theme]
Name=PlatyPi OS Gotchi Boot Splash
Description=Two-stage PlatyPi OS startup emblem followed by animated cyber companion boot splash
ModuleName=script

[script]
ImageDir=/usr/share/plymouth/themes/${PLATYPI_PLYMOUTH_THEME_NAME}
ScriptFile=/usr/share/plymouth/themes/${PLATYPI_PLYMOUTH_THEME_NAME}/${PLATYPI_PLYMOUTH_THEME_NAME}.script
`;
}

export function generatePlymouthThemeScript(
  rawCfg?: Partial<DesktopSecurityConfig> | null
): string {
  const cfg = normalizeDesktopSecurityConfig(rawCfg);
  const accentR = cfg.bootSplashTheme === 'holo-bill' ? '0.90' : '0.08';
  const accentG = cfg.bootSplashTheme === 'holo-bill' ? '0.36' : '0.72';
  const accentB = cfg.bootSplashTheme === 'holo-bill' ? '0.18' : '0.65';

  return `# PlatyPi OS Standalone Plymouth Boot Splash Script (${cfg.bootSplashTheme})
# Stage 1: Display attached PlatyPi startup emblem (${PLATYPI_BOOT_EMBLEM_FILENAME})
# Stage 2: Cross-fade into existing animated cyber companion bootsplash sequence
Window.SetBackgroundTopColor(0.024, 0.035, 0.051);
Window.SetBackgroundBottomColor(0.024, 0.035, 0.051);

screen_w = Window.GetWidth();
screen_h = Window.GetHeight();

emblem_image = Image("${PLATYPI_BOOT_EMBLEM_FILENAME}");
bg_image = Image("gotchi-bootsplash.png");
if (!bg_image) {
  bg_image = Image("gotchi-bootsplash.jpg");
}

bg_sprite = null;
if (bg_image) {
  scaled_bg = bg_image.Scale(screen_w, screen_h);
  bg_sprite = Sprite(scaled_bg);
  bg_sprite.SetPosition(0, 0, -100);
  bg_sprite.SetOpacity(0.0);
}

emblem_sprite = null;
if (emblem_image) {
  min_dim = screen_w;
  if (screen_h < min_dim) min_dim = screen_h;
  target_emblem = Math.Int(min_dim * 0.56);
  if (target_emblem < 220) target_emblem = 220;
  if (target_emblem > 540) target_emblem = 540;
  scaled_emblem = emblem_image.Scale(target_emblem, target_emblem);
  emblem_sprite = Sprite(scaled_emblem);
  emblem_sprite.SetPosition(
    Math.Int((screen_w - target_emblem) / 2),
    Math.Int((screen_h - target_emblem) / 2) - 24,
    20
  );
  emblem_sprite.SetOpacity(1.0);
}

bar_w = Math.Int(screen_w * 0.42);
if (bar_w < 260) bar_w = 260;
bar_h = 8;
bar_x = Math.Int((screen_w - bar_w) / 2);
bar_y = Math.Int(screen_h * 0.86);

progress_val = 0.08;
tick = 0;

status_text = Image.Text("PLATYPI OS 1.1 // STANDALONE PI 5 BOOTING...", 0.37, 0.92, 0.83, 1, "JetBrains Mono 11");
status_sprite = Sprite(status_text);
status_sprite.SetPosition(Math.Int((screen_w - status_text.GetWidth()) / 2), bar_y - 26, 30);

progress_sprite = null;
fun draw_bar(pct) {
  fill_w = Math.Int(bar_w * pct);
  if (fill_w < 6) fill_w = 6;
  bar_img = Image.Text("________________________________________________", ${accentR}, ${accentG}, ${accentB}, 1, "JetBrains Mono 12");
  if (!progress_sprite) {
    progress_sprite = Sprite();
  }
  progress_sprite.SetImage(bar_img);
  progress_sprite.SetPosition(bar_x, bar_y, 32);
}

fun apply_stage_opacity(pct) {
  if (emblem_sprite && bg_sprite) {
    if (pct < 0.28) {
      emblem_sprite.SetOpacity(1.0);
      bg_sprite.SetOpacity(0.0);
    } else if (pct < 0.48) {
      t = (pct - 0.28) / 0.20;
      emblem_sprite.SetOpacity(1.0 - t);
      bg_sprite.SetOpacity(t);
    } else {
      emblem_sprite.SetOpacity(0.0);
      bg_sprite.SetOpacity(1.0);
    }
  } else if (bg_sprite) {
    bg_sprite.SetOpacity(1.0);
  }
}

fun progress_callback(duration, progress) {
  progress_val = progress;
  apply_stage_opacity(progress_val);
  draw_bar(progress_val);
}

fun refresh_callback() {
  tick++;
  if (tick % 10 == 0 && progress_val < 0.96) {
    progress_val = progress_val + 0.02;
    apply_stage_opacity(progress_val);
    draw_bar(progress_val);
  }
}

apply_stage_opacity(0.0);
Plymouth.SetBootProgressFunction(progress_callback);
Plymouth.SetRefreshFunction(refresh_callback);
`;
}

export function generateOsDesktopBootJson(
  rawCfg?: Partial<DesktopSecurityConfig> | null
): string {
  return JSON.stringify(buildOsDesktopBootConfigPayload(rawCfg), null, 2);
}

export function generateLinuxDesktopBootSetupSh(
  rawCfg?: Partial<DesktopSecurityConfig> | null
): string {
  const cfg = normalizeDesktopSecurityConfig(rawCfg);
  const plymouthDir = `/usr/share/plymouth/themes/${PLATYPI_PLYMOUTH_THEME_NAME}`;

  return `#!/usr/bin/env bash
set -euo pipefail

# PlatyPi OS — Two-Stage Startup Emblem + Gotchi Plymouth Boot Splash & Desktop Lock Configurator
BOOT_DIR="/boot/firmware"
[ -d "$BOOT_DIR/platypi_os" ] || BOOT_DIR="/boot"
[ -d "$BOOT_DIR/platypi_os" ] || BOOT_DIR="$(cd "$(dirname "$0")" && pwd)"

BOOT_ENABLED="${cfg.bootSplashEnabled ? '1' : '0'}"
PASS_LOCK_ENABLED="${cfg.passwordProtectEnabled ? '1' : '0'}"
PERSISTENT_MEM="${cfg.persistentMemoryEnabled ? '1' : '0'}"

mkdir -p /opt/platypi/platypi_os "${plymouthDir}"
[ -f "$BOOT_DIR/platypi_os/desktop-boot.json" ] && cp -f "$BOOT_DIR/platypi_os/desktop-boot.json" /opt/platypi/platypi_os/desktop-boot.json

if [ -f "$BOOT_DIR/platypi_os/${PLATYPI_BOOT_EMBLEM_FILENAME}" ]; then
  cp -f "$BOOT_DIR/platypi_os/${PLATYPI_BOOT_EMBLEM_FILENAME}" /opt/platypi/platypi_os/${PLATYPI_BOOT_EMBLEM_FILENAME}
  cp -f "$BOOT_DIR/platypi_os/${PLATYPI_BOOT_EMBLEM_FILENAME}" "${plymouthDir}/${PLATYPI_BOOT_EMBLEM_FILENAME}"
  cp -f "$BOOT_DIR/platypi_os/${PLATYPI_BOOT_EMBLEM_FILENAME}" "$BOOT_DIR/splash.png" 2>/dev/null || true
elif [ -f "$BOOT_DIR/config.txt" ] && [ -f "/opt/platypi/public/pwa-512x512.png" ]; then
  cp -f "/opt/platypi/public/pwa-512x512.png" "${plymouthDir}/${PLATYPI_BOOT_EMBLEM_FILENAME}"
  cp -f "/opt/platypi/public/pwa-512x512.png" "$BOOT_DIR/splash.png" 2>/dev/null || true
elif [ -f "$BOOT_DIR/config.txt" ] && [ -f "/opt/platypi/public/apple-touch-icon.png" ]; then
  cp -f "/opt/platypi/public/apple-touch-icon.png" "${plymouthDir}/${PLATYPI_BOOT_EMBLEM_FILENAME}"
  cp -f "/opt/platypi/public/apple-touch-icon.png" "$BOOT_DIR/splash.png" 2>/dev/null || true
fi

if [ -f "$BOOT_DIR/platypi_os/gotchi-bootsplash.jpg" ]; then
  cp -f "$BOOT_DIR/platypi_os/gotchi-bootsplash.jpg" /opt/platypi/platypi_os/gotchi-bootsplash.jpg
  cp -f "$BOOT_DIR/platypi_os/gotchi-bootsplash.jpg" "${plymouthDir}/gotchi-bootsplash.jpg"
  if command -v convert >/dev/null 2>&1; then
    convert "${plymouthDir}/gotchi-bootsplash.jpg" "${plymouthDir}/gotchi-bootsplash.png" || true
  elif command -v python3 >/dev/null 2>&1; then
    python3 -c '
from PIL import Image
im = Image.open("${plymouthDir}/gotchi-bootsplash.jpg")
im.save("${plymouthDir}/gotchi-bootsplash.png")
' 2>/dev/null || cp -f "${plymouthDir}/gotchi-bootsplash.jpg" "${plymouthDir}/gotchi-bootsplash.png"
  else
    cp -f "${plymouthDir}/gotchi-bootsplash.jpg" "${plymouthDir}/gotchi-bootsplash.png"
  fi
fi

[ -f "$BOOT_DIR/platypi_os/${PLATYPI_PLYMOUTH_THEME_NAME}.plymouth" ] && cp -f "$BOOT_DIR/platypi_os/${PLATYPI_PLYMOUTH_THEME_NAME}.plymouth" "${plymouthDir}/${PLATYPI_PLYMOUTH_THEME_NAME}.plymouth"
[ -f "$BOOT_DIR/platypi_os/${PLATYPI_PLYMOUTH_THEME_NAME}.script" ] && cp -f "$BOOT_DIR/platypi_os/${PLATYPI_PLYMOUTH_THEME_NAME}.script" "${plymouthDir}/${PLATYPI_PLYMOUTH_THEME_NAME}.script"

# Suppress firmware rainbow splash & console cursor for clean appliance boot
if [ -f "$BOOT_DIR/config.txt" ] && ! grep -q '^disable_splash=1' "$BOOT_DIR/config.txt"; then
  printf '\\ndisable_splash=1\\n' >> "$BOOT_DIR/config.txt" || true
fi

if [ "$BOOT_ENABLED" = "1" ] && command -v plymouth-set-default-theme >/dev/null 2>&1; then
  plymouth-set-default-theme "${PLATYPI_PLYMOUTH_THEME_NAME}" -R || true
fi

if [ -d /etc/lightdm/lightdm.conf.d ]; then
  if [ "$PASS_LOCK_ENABLED" = "1" ]; then
    cat > /etc/lightdm/lightdm.conf.d/60-platypi-lock.conf <<'EOF'
[Seat:*]
autologin-user=
user-session=default
EOF
  else
    rm -f /etc/lightdm/lightdm.conf.d/60-platypi-lock.conf
  fi
fi

echo "[PlatyPi Boot] Emblem + Gotchi splash=$BOOT_ENABLED lock=$PASS_LOCK_ENABLED persistent=$PERSISTENT_MEM"
`;
}
