import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRpiGithubWorkflowYml,
  buildRpiImageGeneratorSh,
  buildRpiImagerManifestJson,
  buildRpiSdKitEntries,
  buildRpiSdOverlayPs1,
  buildRpiSdOverlaySh,
  PLATYPI_FIRSTRUN_SH,
  PLATYPI_RPI_IMAGE_FILENAME,
  PLATYPI_SYSTEMD_SERVICE,
  PLATYPI_T114_UDEV_RULES,
  PLATYPI_TOUCH2_CONFIG,
  PLATYPI_TOUCH2_SETUP_SH,
} from './rpiSdImageBuilder.ts';

test('buildRpiImagerManifestJson produces valid Raspberry Pi Imager JSON targeting Pi 5 and Pi 4 64-bit', () => {
  const jsonStr = buildRpiImagerManifestJson({
    versionName: 'v3.2.0',
    releaseDateIso: '2026-12-10T12:00:00.000Z',
  });
  const parsed = JSON.parse(jsonStr) as {
    imager: { latest_version: string };
    os_list: Array<{
      name: string;
      description: string;
      url: string;
      init_format: string;
      devices: string[];
      release_date: string;
    }>;
  };
  assert.ok(parsed.imager.latest_version);
  assert.equal(parsed.os_list.length, 1);
  assert.deepEqual(parsed.os_list[0].devices, ['pi5-64bit', 'pi4-64bit']);
  assert.equal(parsed.os_list[0].init_format, 'systemd');
  assert.equal(parsed.os_list[0].release_date, '2026-12-10');
  assert.match(parsed.os_list[0].url, new RegExp(PLATYPI_RPI_IMAGE_FILENAME));
  assert.match(parsed.os_list[0].description, /Touch Display 2/i);
});

test('Pi 5 & Pi 4 udev rules, systemd service, Pi Touch Display 2 helper, and first-boot scripts configure hardware & touch kiosk', () => {
  assert.match(PLATYPI_T114_UDEV_RULES, /idVendor\}=="239a"/);
  assert.match(PLATYPI_T114_UDEV_RULES, /idVendor\}=="1915"/);
  assert.match(PLATYPI_T114_UDEV_RULES, /idVendor\}=="2fe3"/);
  assert.match(PLATYPI_T114_UDEV_RULES, /SYMLINK\+="platypi-t114"/);

  assert.match(PLATYPI_SYSTEMD_SERVICE, /portable-server\.mjs/);
  assert.match(PLATYPI_SYSTEMD_SERVICE, /PORT=3000/);

  assert.match(PLATYPI_TOUCH2_CONFIG, /PANEL_SIZE=auto/);
  assert.match(PLATYPI_TOUCH2_CONFIG, /ROTATION=270/);
  assert.match(PLATYPI_TOUCH2_CONFIG, /DISPLAY_SCALE=/);
  assert.match(PLATYPI_TOUCH2_SETUP_SH, /wlr-randr/);
  assert.match(PLATYPI_TOUCH2_SETUP_SH, /--scale/);
  assert.match(PLATYPI_TOUCH2_SETUP_SH, /1\.35/);
  assert.match(PLATYPI_TOUCH2_SETUP_SH, /\?touch=pi2-5/);
  assert.match(PLATYPI_TOUCH2_SETUP_SH, /\?touch=pi2-7/);
  assert.match(PLATYPI_TOUCH2_SETUP_SH, /DSI-/);
  assert.match(PLATYPI_TOUCH2_SETUP_SH, /squeekboard/);

  assert.match(PLATYPI_FIRSTRUN_SH, /99-platypi-t114\.rules/);
  assert.match(PLATYPI_FIRSTRUN_SH, /display_auto_detect=1/);
  assert.match(PLATYPI_FIRSTRUN_SH, /platypi-touch2-setup\.sh/);
  assert.match(PLATYPI_FIRSTRUN_SH, /--touch-events=enabled/);
  assert.match(PLATYPI_FIRSTRUN_SH, /platypi-touch2\.env/);
  assert.match(PLATYPI_FIRSTRUN_SH, /systemctl enable platypi\.service/);
  assert.match(PLATYPI_FIRSTRUN_SH, /chromium/);
});

test('SD card builder & overlay scripts and kit entries package Pi Touch Display 2 assets cleanly', () => {
  const imgBuilder = buildRpiImageGeneratorSh('v3.2.0');
  assert.match(imgBuilder, /raspios_lite_arm64_latest/);
  assert.match(imgBuilder, /PlatyPi-OS-RPi4-RPi5-arm64\.img/);
  assert.match(imgBuilder, /platypi-touch2-setup\.sh/);
  assert.match(imgBuilder, /touch2\.conf/);
  assert.match(imgBuilder, /xz -t/);
  assert.match(imgBuilder, /sgdisk -e/);
  assert.match(imgBuilder, /kpartx -av/);
  assert.match(imgBuilder, /FSCK_RC/);
  assert.match(imgBuilder, /--memlimit-compress=75%/);
  assert.match(imgBuilder, /basename "\$OUT_XZ"/);
  assert.match(imgBuilder, /chmod -R a\+rX "\$OUT_DIR"/);

  const overlayPs1 = buildRpiSdOverlayPs1('v3.2.0');
  assert.match(overlayPs1, /config\.txt/);
  assert.match(overlayPs1, /platypi-firstrun\.sh/);
  assert.match(overlayPs1, /touch2\.conf/);

  const overlaySh = buildRpiSdOverlaySh('v3.2.0');
  assert.match(overlaySh, /bootfs/);
  assert.match(overlaySh, /cmdline\.txt/);
  assert.match(overlaySh, /platypi-touch2-setup\.sh/);

  const workflow = buildRpiGithubWorkflowYml();
  assert.match(workflow, /build-platypi-rpi-image\.sh/);
  assert.match(workflow, new RegExp(PLATYPI_RPI_IMAGE_FILENAME));
  assert.match(workflow, /if \[ -f package-lock\.json \]/);
  assert.match(workflow, /npm install --no-audit --no-fund/);
  assert.match(workflow, /compression-level: 0/);
  assert.match(workflow, /kpartx/);
  assert.match(workflow, /NODE_OPTIONS: --max-old-space-size=4096/);
  assert.match(workflow, /sudo rm -rf \/tmp\/platypi-sd-kit\/work/);
  assert.match(workflow, /sudo rm -rf \/tmp\/platypi-sd-kit\n/);
  assert.match(workflow, /sudo chmod -R a\+rX \/tmp\/platypi-sd-kit\/out/);

  const entries = buildRpiSdKitEntries('v3.2.0', [
    { path: 'platypi_system/portable-server.mjs', content: '// server' },
  ]);
  const paths = entries.map((e) => e.path);
  assert.ok(paths.includes('README-PI4-PI5-SD-IMAGE.txt'));
  assert.ok(paths.includes('platypi-rpi-imager.json'));
  assert.ok(paths.includes('build-platypi-rpi-image.sh'));
  assert.ok(paths.includes('flash-sd-overlay.ps1'));
  assert.ok(paths.includes('flash-sd-overlay.sh'));
  assert.ok(paths.includes('platypi_os/99-platypi-t114.rules'));
  assert.ok(paths.includes('platypi_os/touch2.conf'));
  assert.ok(paths.includes('platypi_os/platypi-touch2-setup.sh'));
  assert.ok(paths.includes('platypi_system/portable-server.mjs'));
});
