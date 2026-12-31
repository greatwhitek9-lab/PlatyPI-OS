import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAllVariantBootPackEntries,
  summarizeVariantFolderEntries,
} from './variantBootPackBuilder.ts';
import { PLATYPI_EDITION_ORDER } from './editionBundlesLogic.ts';

test('Every variant boot pack includes root USB/HD launchers, GRUB/ISO bootloader, Tor, pentest, and all 20 external adapter drivers', () => {
  for (const editionId of PLATYPI_EDITION_ORDER) {
    const entries = buildAllVariantBootPackEntries(editionId, '1.1.0');
    const paths = new Set(entries.map((e) => e.path));

    assert.ok(paths.has('BOOT-PLATYPI.sh'), `${editionId} missing BOOT-PLATYPI.sh`);
    assert.ok(paths.has('BOOT-PLATYPI.bat'), `${editionId} missing BOOT-PLATYPI.bat`);
    assert.ok(paths.has('autorun.inf'), `${editionId} missing autorun.inf`);
    assert.ok(paths.has('boot/MAKE-BOOTABLE-USB-OR-HD.sh'));
    assert.ok(paths.has('boot/MAKE-BOOTABLE-USB-OR-HD.ps1'));
    assert.ok(paths.has('boot/grub/grub.cfg'));
    assert.ok(paths.has('boot/live-build-iso.sh'));
    assert.ok(paths.has('tor/torrc.platypi'));
    assert.ok(paths.has('tor/Start-PlatyPi-Tor.sh'));
    assert.ok(paths.has('drivers/DRIVER-CATALOG.json'));
    assert.ok(paths.has('drivers/Install-All-Drivers-Linux.sh'));
    assert.ok(paths.has('drivers/Install-All-Drivers-Windows.ps1'));
    assert.ok(paths.has('drivers/linux/rtl8812au-8821au.sh'));
    assert.ok(paths.has('drivers/windows/rtlsdr-v3-v4.ps1'));
    assert.ok(paths.has('pentest/Bootstrap-Pentest-Tools.sh'));
    assert.ok(paths.has('pentest/Bootstrap-Pentest-Tools.ps1'));

    const summary = summarizeVariantFolderEntries(
      entries.map((e) => ({
        path: e.path,
        sizeBytes: typeof e.content === 'string' ? Buffer.byteLength(e.content, 'utf8') : e.content.length,
      }))
    );
    assert.ok(summary.some((s) => s.section === 'boot'));
    assert.ok(summary.some((s) => s.section === 'drivers' && s.fileCount >= 30));
    assert.ok(summary.some((s) => s.section === 'tor'));
    assert.ok(summary.some((s) => s.section === 'pentest'));

    const bootSh = String(entries.find((e) => e.path === 'BOOT-PLATYPI.sh')?.content ?? '');
    assert.match(bootSh, /dist\/index\.html/);
    assert.match(bootSh, /trap cleanup EXIT INT TERM/);
    assert.doesNotMatch(bootSh, /sleep 1\.5/);

    const bootBat = String(entries.find((e) => e.path === 'BOOT-PLATYPI.bat')?.content ?? '');
    assert.match(bootBat, /dist\\index\.html/);
    assert.doesNotMatch(bootBat, /start "" "http:\/\/127\.0\.0\.1:3000"/);

    const liveIsoSh = String(entries.find((e) => e.path === 'boot/live-build-iso.sh')?.content ?? '');
    assert.match(liveIsoSh, /multi-user\.target\.wants\/platypi-os\.service/);
    assert.match(liveIsoSh, /etc\/xdg\/autostart\/platypi-os\.desktop/);
  }
});
