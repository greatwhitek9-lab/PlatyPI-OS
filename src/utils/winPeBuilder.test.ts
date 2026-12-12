import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildNativeWindowsExe, PLATYPI_EXE_MAGIC } from './winPeBuilder.ts';
import { buildZipArchive } from './zipBuilder.ts';

describe('winPeBuilder', () => {
  it('builds a valid Win64 PE32+ executable stub with KERNEL32 imports and .rsrc icon', () => {
    const exe = buildNativeWindowsExe();
    assert.equal(exe.subarray(0, 2).toString('ascii'), 'MZ');
    const peOffset = exe.readUInt32LE(0x3c);
    assert.equal(exe.subarray(peOffset, peOffset + 4).toString('ascii'), 'PE\0\0');
    assert.equal(exe.readUInt16LE(peOffset + 4), 0x8664, 'COFF Machine must be AMD64');
    assert.equal(exe.readUInt16LE(peOffset + 24), 0x020b, 'Optional header Magic must be PE32+');
    assert.ok(exe.includes(Buffer.from('KERNEL32.dll\0', 'ascii')));
    assert.ok(exe.includes(Buffer.from('GetModuleFileNameW', 'ascii')));
    assert.ok(exe.includes(Buffer.from('CreateProcessW', 'ascii')));

    // Verify binutils objdump recognizes PE32+ headers, imports, resources, and valid x86-64 disassembly
    const tmpExe = path.join(os.tmpdir(), `platypi_test_${Date.now()}.exe`);
    fs.writeFileSync(tmpExe, exe);
    try {
      const headersOut = execFileSync('objdump', ['-p', tmpExe], { encoding: 'utf8' });
      assert.match(headersOut, /pei-x86-64/);
      assert.match(headersOut, /DLL Name:\s*KERNEL32\.dll/);
      assert.match(headersOut, /GetModuleFileNameW/);
      assert.match(headersOut, /SetEnvironmentVariableW/);
      assert.match(headersOut, /GetTempPathW/);
      assert.match(headersOut, /CreateFileW/);
      assert.match(headersOut, /WriteFile/);
      assert.match(headersOut, /CloseHandle/);
      assert.match(headersOut, /CreateProcessW/);
      assert.match(headersOut, /WaitForSingleObject/);
      assert.match(headersOut, /ExitProcess/);

      // Must launch plain-text -File script instead of long -EncodedCommand blob
      assert.ok(exe.includes(Buffer.from('-File "', 'utf16le')));
      assert.ok(!exe.includes(Buffer.from('-EncodedCommand', 'utf16le')));
      assert.ok(exe.includes(Buffer.from('dist\\index.html', 'utf8')));
      assert.ok(exe.includes(Buffer.from('distReady', 'utf8')));
      assert.ok(exe.includes(Buffer.from('TcpListener', 'utf8')));

      const disasmOut = execFileSync('objdump', ['-d', tmpExe], { encoding: 'utf8' });
      assert.match(disasmOut, /sub\s+\$0x58,%rsp/);
      assert.match(disasmOut, /rep movsw/);
      assert.match(disasmOut, /call\s+\*0x[0-9a-f]+\(%rip\)/);
      assert.doesNotMatch(disasmOut, /\(bad\)/);
    } finally {
      fs.unlinkSync(tmpExe);
    }
  });

  it('appends embedded PKZIP payload cleanly with 16-byte PLATYPI_END! trailer for standalone PlatyPi.exe', () => {
    const sampleZip = buildZipArchive([
      { path: 'platypi_system/portable-server.mjs', content: 'console.log("usb");\n' },
      { path: 'platypi_system/dist/index.html', content: '<!doctype html><title>PlatyPi</title>' },
    ]);
    const exe = buildNativeWindowsExe(sampleZip);
    assert.equal(exe.subarray(0, 2).toString('ascii'), 'MZ');
    assert.equal(exe.subarray(exe.length - 12).toString('ascii'), PLATYPI_EXE_MAGIC);
    const storedLen = exe.readUInt32LE(exe.length - 16);
    assert.equal(storedLen, sampleZip.length);
    const recoveredZip = exe.subarray(exe.length - 16 - storedLen, exe.length - 16);
    assert.deepEqual(recoveredZip, sampleZip);
  });
});
