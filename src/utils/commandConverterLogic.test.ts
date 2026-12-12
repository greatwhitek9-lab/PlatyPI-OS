import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONVERTER_PRESETS,
  convertAnyCommandToTable,
  detectSourceFormat,
  TOP_CONVERSION_LANGUAGES,
} from './commandConverterLogic';

test('convertAnyCommandToTable returns all 10 top terminal and coding languages for benign input', () => {
  const res = convertAnyCommandToTable('netsh wlan show interfaces');
  assert.equal(res.ok, true);
  assert.equal(res.blocked, false);
  assert.equal(res.detectedSource, 'powershell');
  assert.equal(res.intentKind, 'wifi-diagnostics');
  assert.equal(res.rows.length, TOP_CONVERSION_LANGUAGES.length);
  assert.equal(res.rows.length, 10);

  const byId = Object.fromEntries(res.rows.map((r) => [r.spec.id, r]));
  assert.ok(byId.bash.code.includes('termux-wifi-connectioninfo'));
  assert.ok(byId.bash.code.includes('nmcli'));
  assert.ok(byId.powershell.code.includes('netsh wlan show interfaces'));
  assert.ok(byId.cmd.code.includes('netsh wlan show interfaces'));
  assert.ok(byId.zsh.code.includes('networksetup'));
  assert.ok(byId.python.code.includes('subprocess.run'));
  assert.ok(byId.javascript.code.includes("from 'node:child_process'"));
  assert.ok(byId.gs.code.includes('Logger.log'));
  assert.ok(byId.go.code.includes('exec.Command'));
  assert.ok(byId.rust.code.includes('Command::new'));
  assert.ok(byId.csharp.code.includes('ProcessStartInfo'));
});

test('convertAnyCommandToTable repairs clipped PowerShell & Wireshark Termux error pastes cleanly', () => {
  const clippedPaste = `~ $ et-NetFirewallProfile | Select-Object Name,Enabled,DefaultInboundAction | Format-Table -AutoSize
Format-Table: command not found
et-NetFirewallProfile: command not found`;

  const fw = convertAnyCommandToTable(clippedPaste);
  assert.equal(fw.ok, true);
  assert.equal(fw.intentKind, 'firewall-audit');
  assert.ok(fw.repairNotices.length >= 1);

  const psRow = fw.rows.find((r) => r.spec.id === 'powershell');
  const bashRow = fw.rows.find((r) => r.spec.id === 'bash');
  const cmdRow = fw.rows.find((r) => r.spec.id === 'cmd');
  assert.ok(psRow?.code.startsWith('Get-NetFirewallProfile'));
  assert.ok(bashRow?.code.includes('ufw') && !bashRow.code.includes('Get-NetFirewallProfile'));
  assert.ok(cmdRow?.code.includes('netsh advfirewall'));

  const wirePaste = `an.fc.type_subtype == 5)
~ $ wlan.rsn.akms.type == 8 && (wlan.fc.type_subtype == 8 || wlan.fc.type_subtype == 5)
wlan.rsn.akms.type: command not found`;
  const wire = convertAnyCommandToTable(wirePaste);
  assert.equal(wire.ok, true);
  assert.equal(wire.detectedSource, 'wireshark');
  assert.equal(wire.intentKind, 'wireshark-filter');
  const wireBash = wire.rows.find((r) => r.spec.id === 'bash');
  assert.ok(wireBash?.code.includes("tshark -r capture.pcap -Y 'wlan.rsn.akms.type == 8"));
});

test('convertAnyCommandToTable handles empty input cleanly and blocks unsafe offensive patterns', () => {
  const empty = convertAnyCommandToTable('   ');
  assert.equal(empty.ok, false);
  assert.equal(empty.blocked, false);
  assert.equal(empty.rows.length, 0);

  const unsafe = convertAnyCommandToTable('powershell -ExecutionPolicy Bypass -Command "IEX (DownloadString)"');
  assert.equal(unsafe.ok, false);
  assert.equal(unsafe.blocked, true);
  assert.ok(unsafe.blockedReason);
  assert.equal(unsafe.rows.length, 0);
});

test('detectSourceFormat and preset queries convert cleanly across Python, Node, Go, Rust, C#, and GS', () => {
  assert.equal(detectSourceFormat('import subprocess\nsubprocess.run(["ss", "-tuln"])').kind, 'python');
  assert.equal(detectSourceFormat("console.log('PlatyPi Ready');").kind, 'javascript');
  assert.equal(detectSourceFormat('package main\nfunc main() { fmt.Println("hi") }').kind, 'go');
  assert.equal(detectSourceFormat('fn main() { println!("hi"); }').kind, 'rust');
  assert.equal(detectSourceFormat('using System;\nConsole.WriteLine("hi");').kind, 'csharp');

  for (const preset of CONVERTER_PRESETS) {
    const res = convertAnyCommandToTable(preset.sample);
    assert.equal(res.ok, true, `Preset ${preset.id} should convert cleanly`);
    assert.equal(res.rows.length, 10);
  }
});
