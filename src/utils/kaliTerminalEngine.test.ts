import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CODE_LANGUAGE_SPECS,
  CROSS_OS_SECURITY_TOOLS,
  formatKaliPromptLines,
  KALI_STARTER_SCRIPTS,
  tokenizeShellCommand,
  validateCliLine,
  validateSandboxCode,
} from './kaliTerminalEngine';
import {
  executeKaliCliCommand,
  executeSandboxCode,
  getSessionSnapshot,
  probeCrossOsSecurityTools,
  resolveJailedPath,
  saveWorkspaceFile,
} from './kaliSandboxServer';

test('kaliTerminalEngine provides Bash, Python, and JavaScript specs and starter scripts', () => {
  const ids = CODE_LANGUAGE_SPECS.map((s) => s.id);
  assert.deepEqual(ids, ['bash', 'python', 'javascript']);
  assert.ok(KALI_STARTER_SCRIPTS.some((s) => s.language === 'bash'));
  assert.ok(KALI_STARTER_SCRIPTS.some((s) => s.language === 'python'));
  assert.ok(KALI_STARTER_SCRIPTS.some((s) => s.language === 'javascript'));
  assert.ok(CROSS_OS_SECURITY_TOOLS.some((t) => t.osAvailability.includes('kali')));
  assert.ok(CROSS_OS_SECURITY_TOOLS.some((t) => t.osAvailability.includes('parrot')));
  assert.ok(CROSS_OS_SECURITY_TOOLS.some((t) => t.osAvailability.includes('windows')));
  assert.ok(CROSS_OS_SECURITY_TOOLS.every((t) => Boolean(t.platypiToolId)));
  assert.ok(CROSS_OS_SECURITY_TOOLS.some((t) => t.id === 'firejail' && t.name === 'Koala Sand-Vault'));
  assert.ok(CROSS_OS_SECURITY_TOOLS.some((t) => t.id === 'onionshare' && t.name === 'Gator Drop-Vault'));
  assert.ok(CROSS_OS_SECURITY_TOOLS.some((t) => t.id === 'airgeddon' && t.name === 'Dingo Air-Matrix'));

  const prompt = formatKaliPromptLines('~/scripts');
  assert.equal(prompt.topLine, '┌──(platypi㉿kali)-[~/scripts]');
  assert.equal(prompt.bottomLine, '└─$ ');

  assert.deepEqual(tokenizeShellCommand('python3 -c "print(2 + 2)"'), ['python3', '-c', 'print(2 + 2)']);
});

test('Sandbox policy rejects host escape, secret access, and destructive patterns', () => {
  assert.equal(validateSandboxCode('echo "ok"', 'bash').valid, true);
  assert.equal(validateSandboxCode('cat /etc/shadow', 'bash').valid, false);
  assert.equal(validateSandboxCode('open("/app/applet/.env").read()', 'python').valid, false);
  assert.equal(validateCliLine('curl http://169.254.169.254/latest/meta-data').valid, false);
  assert.throws(() => resolveJailedPath('/tmp/sandbox/u1', '/tmp/sandbox/u1', '../../../etc/passwd'));
});

test('Kali Sandbox executes real Bash, Python, and JavaScript and keeps CLI cwd & files isolated', async () => {
  const sid = `test-sess-${Date.now()}`;

  // Run real Bash
  const bashRes = await executeSandboxCode({
    sessionId: sid,
    language: 'bash',
    code: 'echo "hello-from-bash" && test -d "$HOME/scripts" && echo "scripts-ok"',
  });
  assert.equal(bashRes.ok, true);
  assert.match(bashRes.stdout, /hello-from-bash/);
  assert.match(bashRes.stdout, /scripts-ok/);

  // Run real Python 3
  const pyRes = await executeSandboxCode({
    sessionId: sid,
    language: 'python',
    code: 'import os, json\nassert "GEMINI_API_KEY" not in os.environ\nprint("py-sum=" + str(21 + 21))',
  });
  assert.equal(pyRes.ok, true);
  assert.match(pyRes.stdout, /py-sum=42/);

  // Run real JavaScript (Node)
  const jsRes = await executeSandboxCode({
    sessionId: sid,
    language: 'javascript',
    code: 'if (process.env.GEMINI_API_KEY) throw new Error("secret leaked"); console.log("js-ok=" + [1,2,3].reduce((a,b)=>a+b,0));',
  });
  assert.equal(jsRes.ok, true);
  assert.match(jsRes.stdout, /js-ok=6/);

  // Stateful Kali CLI navigation, file creation, and script execution
  const cdRes = await executeKaliCliCommand(sid, 'cd ~/scripts');
  assert.equal(cdRes.ok, true);
  assert.equal(cdRes.displayCwd, '~/scripts');

  await saveWorkspaceFile(sid, 'scripts/hello.py', 'print("cli-py-ran")');
  const pyCli = await executeKaliCliCommand(sid, 'python3 hello.py');
  assert.equal(pyCli.ok, true);
  assert.match(pyCli.stdout, /cli-py-ran/);

  // Cross-OS Kali / Parrot / Windows tools probe & safe CLI commands
  const probe = await probeCrossOsSecurityTools();
  assert.equal(probe.runtimes.length, 3);
  assert.ok(probe.tools.length >= 10);

  const toolsCli = await executeKaliCliCommand(sid, 'tools parrot');
  assert.equal(toolsCli.ok, true);
  assert.match(toolsCli.stdout, /Parrot AnonSurf/i);

  // Public IP scan via nmap must be blocked
  const blockedNmap = await executeKaliCliCommand(sid, 'nmap -sV 8.8.8.8');
  assert.equal(blockedNmap.ok, false);
  assert.match(blockedNmap.stderr, /blocked|RFC1918/i);

  const snapshot = await getSessionSnapshot(sid);
  assert.equal(snapshot.displayCwd, '~/scripts');
  assert.ok(snapshot.files.length > 0);

  // Traversal outside sandbox fails safely
  const escapeCli = await executeKaliCliCommand(sid, 'cat ../../../../etc/shadow');
  assert.equal(escapeCli.ok, false);
});
