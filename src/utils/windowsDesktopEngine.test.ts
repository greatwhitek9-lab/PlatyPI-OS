import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWindowsBatchLauncher,
  buildWindowsElectronWrapperFiles,
  buildWindowsEnableOpenSshCommand,
  buildWindowsInstallScript,
  buildWindowsKitDownloadPath,
  buildWindowsNativeLauncherScript,
  buildWindowsPhonePairingFirewallCommand,
  buildWindowsPowerShellOneLiner,
  buildWindowsReadmeMarkdown,
  buildWindowsShowIpUrlsCommand,
  buildWindowsUninstallScript,
  DEFAULT_WINDOWS_APP_CONFIG,
  normalizeWindowsAppConfig,
  WINDOWS_APP_CAPABILITIES,
} from './windowsDesktopEngine.ts';

describe('windowsDesktopEngine', () => {
  it('normalizes Windows app configuration safely and strips invalid URLs/ports', () => {
    const clean = normalizeWindowsAppConfig({
      appMode: 'native-window',
      launchFullscreen: true,
      createDesktopShortcut: false,
      createStartMenuShortcut: true,
      checkOnlineUpdates: true,
      onlineServerOrigin: 'https://platypi.example.com/app/path',
      bindLan: true,
      preferredPort: 4123,
      autoDetectPi5: true,
    });
    assert.equal(clean.appMode, 'native-window');
    assert.equal(clean.launchFullscreen, true);
    assert.equal(clean.createDesktopShortcut, false);
    assert.equal(clean.onlineServerOrigin, 'https://platypi.example.com');
    assert.equal(clean.bindLan, true);
    assert.equal(clean.preferredPort, 4123);

    const bad = normalizeWindowsAppConfig({
      appMode: 'invalid',
      onlineServerOrigin: 'javascript:alert(1)',
      preferredPort: 22,
    });
    assert.equal(bad.appMode, 'native-window');
    assert.equal(bad.onlineServerOrigin, '');
    assert.equal(bad.preferredPort, 3000);
  });

  it('builds native Edge/Chrome --app window PowerShell launcher with honest OS checks', () => {
    const ps = buildWindowsNativeLauncherScript({
      ...DEFAULT_WINDOWS_APP_CONFIG,
      onlineServerOrigin: 'https://online.platypi.test',
      bindLan: true,
    });
    assert.match(ps, /msedge\.exe/);
    assert.match(ps, /chrome\.exe/);
    assert.match(ps, /--app=\$appUrl/);
    assert.match(ps, /platypi-windows-config\.json/);
    assert.match(ps, /SerialPort\]::GetPortNames/);
    assert.match(ps, /Npcap/);
    assert.match(ps, /ssh\.exe/);
    assert.match(ps, /dist\\index\.html/);
    assert.match(ps, /distReady/);
    assert.match(ps, /TcpListener/);
    assert.match(ps, /https:\/\/online\.platypi\.test/);
    assert.match(ps, /\[Android Link\] http:\/\//);
    assert.match(ps, /100\\\.\(6\[4-9\]/);
    assert.ok(!ps.includes('\n\n') && ps.includes('\r\n'));
  });

  it('builds Windows install, uninstall, batch launcher, README, and download path', () => {
    const cfg = normalizeWindowsAppConfig({
      appMode: 'native-window',
      launchFullscreen: true,
      createDesktopShortcut: true,
      createStartMenuShortcut: true,
      bindLan: true,
      preferredPort: 3200,
      onlineServerOrigin: 'https://online.platypi.test',
    });

    const install = buildWindowsInstallScript(cfg);
    assert.match(install, /HKCU:\\Software\\Classes\\platypi/);
    assert.match(install, /PlatyPi\.lnk/);
    assert.match(install, /platypi-windows-config\.json/);
    assert.match(install, /platypi_system/);
    assert.match(install, /Launch-PlatyPi-Window\.bat/);

    const uninstall = buildWindowsUninstallScript();
    assert.match(uninstall, /Remove-Item/);
    assert.match(uninstall, /Type DELETE/);

    const bat = buildWindowsBatchLauncher();
    assert.match(bat, /Launch-PlatyPi-Windows\.ps1/);
    assert.match(bat, /PlatyPi\.exe/);
    assert.match(bat, /Install-PlatyPi-Windows\.ps1/);

    const readme = buildWindowsReadmeMarkdown(cfg);
    assert.match(readme, /electron-builder|npm run dist/);
    assert.match(readme, /PlatyPi-Windows-Safe-Kit\.zip/);
    assert.match(readme, /3200/);

    const dlPath = buildWindowsKitDownloadPath(cfg);
    assert.match(dlPath, /^\/api\/windows-app-kit\?/);
    assert.match(dlPath, /appMode=native-window/);
    assert.match(dlPath, /fullscreen=1/);
    assert.match(dlPath, /bindLan=1/);
    assert.match(dlPath, /port=3200/);
    assert.match(dlPath, /onlineUrl=https%3A%2F%2Fonline\.platypi\.test/);

    const safeDlPath = buildWindowsKitDownloadPath(cfg, { includeExe: false });
    assert.match(safeDlPath, /includeExe=0/);
  });

  it('generates ready-to-build Electron system tray wrapper files with single-instance lock', () => {
    const files = buildWindowsElectronWrapperFiles(DEFAULT_WINDOWS_APP_CONFIG);
    const paths = files.map((f) => f.path);
    assert.deepEqual(paths, [
      'electron/package.json',
      'electron/electron-builder.yml',
      'electron/main.cjs',
      'electron/preload.cjs',
    ]);
    const main = files.find((f) => f.path === 'electron/main.cjs')!.content;
    assert.match(main, /requestSingleInstanceLock/);
    assert.match(main, /new Tray/);
    assert.match(main, /checkOnlineUrl/);
    assert.match(main, /contextIsolation: true/);
  });

  it('generates clean .exe-free one-line PowerShell Safe Kit installer and capability catalog', () => {
    const cmdOffline = buildWindowsPowerShellOneLiner();
    assert.ok(!cmdOffline.includes('\n'));
    assert.match(cmdOffline, /PlatyPi-Windows-Safe-Kit\.zip/);
    assert.match(cmdOffline, /Install-PlatyPi-Windows\.ps1/);

    const cmdOnline = buildWindowsPowerShellOneLiner('https://online.platypi.test');
    assert.ok(!cmdOnline.includes('\n'));
    assert.match(cmdOnline, /https:\/\/online\.platypi\.test\/api\/windows-app-kit\?includeExe=0/);
    assert.doesNotMatch(cmdOnline, /PlatyPi\.exe/);

    assert.ok(WINDOWS_APP_CAPABILITIES.length >= 5);
  });

  it('builds sanitized PowerShell helpers for Android-to-Windows pairing on the go', () => {
    const fw = buildWindowsPhonePairingFirewallCommand(3456);
    assert.match(fw, /New-NetFirewallRule/);
    assert.match(fw, /LocalPort 3456/);
    assert.match(fw, /Profile Private/);

    const fwFallback = buildWindowsPhonePairingFirewallCommand(22);
    assert.match(fwFallback, /LocalPort 3000/);

    const showIps = buildWindowsShowIpUrlsCommand(3456);
    assert.match(showIps, /Get-NetIPAddress -AddressFamily IPv4/);
    assert.match(showIps, /:3456\/\?touch=1&kiosk=1/);

    const sshCmd = buildWindowsEnableOpenSshCommand();
    assert.match(sshCmd, /OpenSSH\.Server/);
    assert.match(sshCmd, /Start-Service sshd/);
  });
});
