import test from 'node:test';
import assert from 'node:assert/strict';
import { PI5_PRESETS } from './pi5ImageBuilderLogic.ts';
import {
  buildStandalonePi5ReadinessChecklist,
  DEFAULT_PI5_SSH_REMOTE_CONFIG,
  generateClientSshConfig,
  generateMultiDeviceConnectProfiles,
  generatePi5AvahiSshServiceXml,
  generatePi5AvahiWebServiceXml,
  generatePi5CtlScript,
  generatePi5FirewallAndPort80Sh,
  generatePi5Fstab,
  generatePi5HardenedSystemdService,
  generatePi5KioskSh,
  generatePi5ResizeRootfsSh,
  generatePi5SshdHardeningConf,
  generatePi5SshMotdScript,
  isValidSshPublicKey,
  normalizePi5SshRemoteConfig,
  sanitizeSshPublicKey,
} from './pi5StandaloneOsAssets.ts';

test('sanitizeSshPublicKey accepts valid OpenSSH keys and rejects shell/config injection', () => {
  const validEd25519 =
    'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl operator@laptop';
  assert.equal(sanitizeSshPublicKey(validEd25519), validEd25519);
  assert.equal(isValidSshPublicKey(validEd25519), true);
  assert.equal(isValidSshPublicKey(''), true);

  // Reject command options / newlines / malformed strings
  assert.equal(sanitizeSshPublicKey('command="id" ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl'), '');
  assert.equal(isValidSshPublicKey('not-a-valid-ssh-key'), false);
});

test('hardened sshd config, Avahi XML, fstab, auto-resize, firewall, and systemd unit generate valid Pi 5 OS configs', () => {
  const cfg = normalizePi5SshRemoteConfig({
    sshUser: 'fieldop',
    sshPort: 2222,
    sshPublicKey:
      'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl field@mac',
    allowPasswordAuth: false,
  });

  const sshd = generatePi5SshdHardeningConf(cfg);
  assert.match(sshd, /^Port 2222$/m);
  assert.match(sshd, /^PermitRootLogin no$/m);
  assert.match(sshd, /^PasswordAuthentication no$/m);
  assert.match(sshd, /^AllowUsers fieldop$/m);
  assert.match(sshd, /^AllowTcpForwarding yes$/m);

  const avahiSsh = generatePi5AvahiSshServiceXml('platypi', 2222);
  assert.match(avahiSsh, /<type>_ssh\._tcp<\/type>/);
  assert.match(avahiSsh, /<port>2222<\/port>/);

  const avahiWeb = generatePi5AvahiWebServiceXml('platypi', 3000, 2222);
  assert.match(avahiWeb, /<type>_platypi\._tcp<\/type>/);
  assert.match(avahiWeb, /health=\/api\/pi5-os\/health/);

  const fstab = generatePi5Fstab('1234abcd-01', '1234abcd-02');
  assert.match(fstab, /PARTUUID=1234abcd-01\s+\/boot\/firmware\s+vfat/);
  assert.match(fstab, /PARTUUID=1234abcd-02\s+\/\s+ext4/);

  const resize = generatePi5ResizeRootfsSh();
  assert.match(resize, /resize2fs/);

  const fw = generatePi5FirewallAndPort80Sh(cfg, 3000);
  assert.match(fw, /ufw allow "\$\{SSH_PORT\}\/tcp"/);
  assert.match(fw, /--dport 80 -j REDIRECT --to-port/);

  const unit = generatePi5HardenedSystemdService(cfg, 3000);
  assert.match(unit, /Environment=HOST=0\.0\.0\.0/);
  assert.match(unit, /ExecStart=\/usr\/local\/bin\/platypi-launch\.sh/);

  const kiosk = generatePi5KioskSh('touch2-5', 3000);
  assert.match(kiosk, /\?touch=pi2-5/);
});

test('client SSH config, platypi-ctl CLI, MOTD, and multi-device connect profiles cover Android, Windows, macOS, and Linux', () => {
  const buildCfg = { ...PI5_PRESETS['pi5-field'].defaultConfig };
  const sshCfg = { ...DEFAULT_PI5_SSH_REMOTE_CONFIG };

  const clientSsh = generateClientSshConfig(buildCfg, sshCfg);
  assert.match(clientSsh, /Host platypi\b/);
  assert.match(clientSsh, /Host platypi-wifi\b/);
  assert.match(clientSsh, /Host platypi-usbc\b/);
  assert.match(clientSsh, /LocalForward 3000 127\.0\.0\.1:3000/);

  const ctl = generatePi5CtlScript(buildCfg, sshCfg);
  assert.match(ctl, /wifi-join/);
  assert.match(ctl, /ssh-key-add/);

  const motd = generatePi5SshMotdScript(buildCfg);
  assert.match(motd, /platypi-ctl status/);

  const profiles = generateMultiDeviceConnectProfiles(buildCfg, sshCfg);
  assert.equal(profiles.length, 4);
  assert.deepEqual(
    profiles.map((p) => p.id),
    ['android', 'windows', 'macos', 'linux']
  );
  for (const p of profiles) {
    assert.ok(p.directSshCommand.includes('ssh '));
    assert.ok(p.sshTunnelCommand.includes('-L 3000:127.0.0.1:3000'));
    assert.ok(p.steps.length >= 3);
  }

  const checklist = buildStandalonePi5ReadinessChecklist(buildCfg, sshCfg);
  assert.equal(checklist.length, 12);
  assert.ok(checklist.every((item) => item.ready));
});
