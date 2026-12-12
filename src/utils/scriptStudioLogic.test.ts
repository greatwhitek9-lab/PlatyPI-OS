import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertScriptFormat,
  generateOfflineStudioScript,
  scanScriptSafety,
  simulateScriptExecution,
} from './scriptStudioLogic';

test('generateOfflineStudioScript builds safe DuckyScript and GS scripts from plain English', () => {
  const ducky = generateOfflineStudioScript('check my windows firewall profiles', 'DuckyScript');
  assert.equal(ducky.redirected, false);
  assert.equal(ducky.language, 'DuckyScript');
  assert.ok(ducky.code.includes('GUI r'));
  assert.ok(ducky.code.includes('Get-NetFirewallProfile'));

  const gs = generateOfflineStudioScript('log my wifi diagnostics', 'GS');
  assert.equal(gs.redirected, false);
  assert.equal(gs.language, 'GS');
  assert.ok(gs.code.includes('function '));
  assert.ok(gs.code.includes('Logger.log'));
});

test('generateOfflineStudioScript redirects offensive requests to defensive alternatives', () => {
  const res = generateOfflineStudioScript('run wifi deauth and steal passwords', 'DuckyScript');
  assert.equal(res.redirected, true);
  assert.ok(res.explanation.includes('blocks offensive'));
});

test('convertScriptFormat converts DuckyScript to GS and PowerShell while blocking unsafe patterns', () => {
  const safeDucky = `REM Safe diagnostic
DELAY 400
GUI r
DELAY 300
STRING netsh wlan show interfaces
ENTER`;

  const toGs = convertScriptFormat(safeDucky, 'GS');
  assert.equal(toGs.ok, true);
  assert.ok(toGs.convertedCode.includes('function runPlatyPiDiagnosticLog'));
  assert.ok(toGs.convertedCode.includes('netsh wlan show interfaces'));

  const toPs = convertScriptFormat(safeDucky, 'PowerShell');
  assert.equal(toPs.ok, true);
  assert.ok(toPs.convertedCode.includes('netsh wlan show interfaces'));

  const unsafe = convertScriptFormat('STRING powershell -ExecutionPolicy Bypass -Command "IEX (DownloadString)"', 'PowerShell');
  assert.equal(unsafe.ok, false);
  assert.ok(unsafe.blockedReason);
});

test('simulateScriptExecution parses DuckyScript timing, warns on syntax, and blocks unsafe commands', () => {
  const safeDucky = `REM Check firewall
DEFAULT_DELAY 100
DELAY 500
GUI r
DELAY 350
STRING Get-NetFirewallProfile
ENTER`;

  const sim = simulateScriptExecution(safeDucky, 'DuckyScript');
  assert.equal(sim.safeToTestLocally, true);
  assert.equal(sim.safetyFindings.length, 0);
  assert.ok(sim.estimatedDurationMs >= 900);
  assert.equal(sim.effectivenessScore, 100);

  const unsafeSim = simulateScriptExecution('Set-MpPreference -DisableRealtimeMonitoring $true', 'PowerShell');
  assert.equal(unsafeSim.safeToTestLocally, false);
  assert.equal(unsafeSim.effectivenessScore, 0);
  assert.ok(scanScriptSafety('Set-MpPreference -DisableRealtimeMonitoring $true').length > 0);
});

test('JSON payload format generates valid schema, converts bidirectionally, and validates safety in dry-run', () => {
  const generated = generateOfflineStudioScript('inspect my wifi signal and interfaces', 'JSON');
  assert.equal(generated.redirected, false);
  assert.equal(generated.language, 'JSON');
  const parsed = JSON.parse(generated.code);
  assert.equal(parsed.schema, 'platypi.payload.v1');
  assert.equal(parsed.mode, 'read-only-defensive');
  assert.ok(Array.isArray(parsed.steps) && parsed.steps.length >= 2);

  // Convert DuckyScript -> JSON -> PowerShell & DuckyScript round-trip
  const duckySrc = `REM Safe check
DELAY 300
GUI r
STRING netsh wlan show interfaces
ENTER`;
  const toJson = convertScriptFormat(duckySrc, 'JSON');
  assert.equal(toJson.ok, true);
  const parsedConverted = JSON.parse(toJson.convertedCode);
  assert.equal(parsedConverted.schema, 'platypi.payload.v1');
  assert.ok(toJson.convertedCode.includes('netsh wlan show interfaces'));

  const jsonToPs = convertScriptFormat(toJson.convertedCode, 'PowerShell');
  assert.equal(jsonToPs.ok, true);
  assert.ok(jsonToPs.convertedCode.includes('netsh wlan show interfaces'));

  const jsonToDucky = convertScriptFormat(toJson.convertedCode, 'DuckyScript');
  assert.equal(jsonToDucky.ok, true);
  assert.ok(jsonToDucky.convertedCode.includes('STRING powershell'));
  assert.ok(jsonToDucky.convertedCode.includes('netsh wlan show interfaces'));

  // Dry-run valid JSON
  const validSim = simulateScriptExecution(generated.code, 'JSON');
  assert.equal(validSim.safeToTestLocally, true);
  assert.equal(validSim.effectivenessScore, 100);
  assert.ok(validSim.executableSteps >= 2);
  assert.ok(validSim.simulatedConsoleOutput.some((line) => line.includes('[JSON Schema]')));

  // Dry-run malformed JSON
  const malformedSim = simulateScriptExecution('{ "steps": [ }', 'JSON');
  assert.equal(malformedSim.safeToTestLocally, false);
  assert.equal(malformedSim.effectivenessScore, 0);
  assert.ok(malformedSim.syntaxWarnings.some((w) => w.includes('Invalid JSON')));

  // Dry-run unsafe command hidden inside valid JSON
  const unsafeJson = JSON.stringify({
    schema: 'platypi.payload.v1',
    steps: [{ action: 'command', value: 'powershell -ExecutionPolicy Bypass -Command "IEX (DownloadString)"' }],
  });
  const unsafeJsonSim = simulateScriptExecution(unsafeJson, 'JSON');
  assert.equal(unsafeJsonSim.safeToTestLocally, false);
  assert.equal(unsafeJsonSim.effectivenessScore, 0);
  assert.ok(unsafeJsonSim.safetyFindings.length > 0);
});

import { diagnoseShellCommandMismatch } from './scriptStudioLogic';

test('generateOfflineStudioScript and convertScriptFormat support Linux/Termux Bash and diagnose PowerShell-in-Bash mismatches', () => {
  const bashGen = generateOfflineStudioScript('check firewall rules', 'Bash');
  assert.equal(bashGen.redirected, false);
  assert.equal(bashGen.language, 'Bash');
  assert.ok(bashGen.code.includes('ufw') || bashGen.code.includes('ss -tuln'));

  // User pasted clipped PowerShell command in a ~ $ Bash prompt
  const brokenPaste = `~ $ et-NetFirewallProfile | Select-Object Name,Enabled,DefaultInboundAction | Format-Table -AutoSize
Format-Table: command not found
Select-Object: command not found
et-NetFirewallProfile: command not found`;

  const diag = diagnoseShellCommandMismatch(brokenPaste);
  assert.equal(diag.clippedFirstChar, true);
  assert.equal(diag.requiresWindowsPowerShell, true);
  assert.ok(diag.repairedCommand.startsWith('Get-NetFirewallProfile'));
  assert.ok(diag.bashAlternative.includes('ufw') || diag.bashAlternative.includes('ss -tuln'));

  // Converting PowerShell firewall script to Bash produces valid Linux/Termux commands without PowerShell cmdlets
  const toBash = convertScriptFormat(
    'Get-NetFirewallProfile | Select-Object Name,Enabled,DefaultInboundAction | Format-Table -AutoSize',
    'Bash'
  );
  assert.equal(toBash.ok, true);
  assert.ok(toBash.convertedCode.includes('#!/usr/bin/env bash'));
  assert.ok(!toBash.convertedCode.includes('Get-NetFirewallProfile'));

  // Converting clipped PowerShell command repairs the missing leading G
  const repairedPs = convertScriptFormat(
    'et-NetFirewallProfile | Select-Object Name,Enabled | Format-Table -AutoSize',
    'PowerShell'
  );
  assert.equal(repairedPs.ok, true);
  assert.ok(repairedPs.convertedCode.includes('Get-NetFirewallProfile'));

  // Dry-run warns if PowerShell cmdlets are accidentally evaluated as Bash
  const mismatchSim = simulateScriptExecution(
    'Get-NetFirewallProfile | Format-Table -AutoSize',
    'Bash'
  );
  assert.ok(mismatchSim.syntaxWarnings.length > 0);
});

test('diagnoseShellCommandMismatch & convertScriptFormat handle Termux netsh/Write-Host and Wireshark display filters', () => {
  const exactTermuxPaste = `an.fc.type_subtype == 5)
wlan.rsn.akms.type: command not found
~/downloads $ cd
~ $ wlan.rsn.akms.type == 8 && (wlan.fc.type_subtype == 8 || wlan.fc.type_subtype == 5)
wlan.rsn.akms.type: command not found
~ $ # Read-Only Local Wi-Fi Adapter & Saved Profile Check
~ $ netsh wlan show interfaces
No command netsh found, did you mean:
 Command etsh in package etsh
~ $ Write-Host "--- Saved Local Wi-Fi Profiles ---"
Write-Host: command not found
~ $ netsh wlan show profiles
No command netsh found, did you mean:
 Command etsh in package etsh`;

  const diag = diagnoseShellCommandMismatch(exactTermuxPaste);
  assert.equal(diag.shellTarget, 'wireshark-display-filter');
  assert.equal(diag.isWiresharkFilter, true);
  assert.equal(diag.requiresWindowsPowerShell, true);
  assert.equal(diag.clippedWiresharkPrefix, true);
  assert.equal(diag.termuxDetected, true);
  assert.equal(
    diag.repairedCommand,
    'wlan.rsn.akms.type == 8 && (wlan.fc.type_subtype == 8 || wlan.fc.type_subtype == 5)'
  );
  assert.ok(diag.tsharkAlternative.includes("tshark -r capture.pcap -Y 'wlan.rsn.akms.type == 8"));
  assert.ok(diag.bashAlternative.includes('termux-wifi-connectioninfo'));
  assert.ok(diag.bashAlternative.includes('nmcli'));

  // Standalone Wireshark display filter warns even before pasting to Termux
  const filterOnly = diagnoseShellCommandMismatch(
    'wlan.rsn.akms.type == 8 && (wlan.fc.type_subtype == 8 || wlan.fc.type_subtype == 5)'
  );
  assert.equal(filterOnly.isWiresharkFilter, true);
  assert.equal(filterOnly.requiresWindowsPowerShell, false);
  assert.ok(filterOnly.tsharkAlternative.includes('tshark -r capture.pcap -Y'));

  // Clipped Wireshark filter standalone repairs leading wl
  const clippedWireOnly = diagnoseShellCommandMismatch('an.fc.type_subtype == 5)');
  assert.equal(clippedWireOnly.isWiresharkFilter, true);
  assert.equal(clippedWireOnly.clippedWiresharkPrefix, true);
  assert.equal(clippedWireOnly.repairedCommand, 'wlan.fc.type_subtype == 5');

  // Converting the entire noisy Termux error session to Bash emits clean Termux + tshark + Linux script without error spam
  const toBash = convertScriptFormat(exactTermuxPaste, 'Bash');
  assert.equal(toBash.ok, true);
  assert.ok(toBash.convertedCode.includes("tshark -r capture.pcap -Y 'wlan.rsn.akms.type == 8"));
  assert.ok(toBash.convertedCode.includes('termux-wifi-connectioninfo'));
  assert.ok(!toBash.convertedCode.includes('No command netsh found'));
  assert.ok(!toBash.convertedCode.includes('Write-Host'));

  // Dry-run warns if a raw Wireshark display filter is evaluated in Bash mode
  const wireBashSim = simulateScriptExecution(
    'wlan.rsn.akms.type == 8 && (wlan.fc.type_subtype == 8 || wlan.fc.type_subtype == 5)',
    'Bash'
  );
  assert.ok(wireBashSim.syntaxWarnings.some((w) => w.includes('Wireshark')));
});



