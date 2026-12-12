import { buildPlatyPiIcoBytes } from './zipBuilder.ts';

export const PLATYPI_EXE_MAGIC = 'PLATYPI_END!';

const KERNEL32_IMPORTS = [
  'GetModuleFileNameW',
  'SetEnvironmentVariableW',
  'GetTempPathW',
  'CreateFileW',
  'WriteFile',
  'CloseHandle',
  'CreateProcessW',
  'WaitForSingleObject',
  'ExitProcess',
] as const;

type Kernel32ImportName = (typeof KERNEL32_IMPORTS)[number];

/**
 * Plain UTF-8 PowerShell bootstrap written to %TEMP%\platypi_boot.ps1 by PlatyPi.exe
 * and executed via `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "<temp>\platypi_boot.ps1"`.
 *
 * Why -File instead of -EncodedCommand:
 * 1. Keeps the CreateProcessW command line ~105 characters (never hitting Windows PowerShell 5.1's 8,191-char limit).
 * 2. Keeps the script 100% transparent plain text so Windows Defender / AMSI does not silently block an obfuscated base64 blob.
 * 3. Supports full console output, TLS 1.2 Node.js downloads, and server startup diagnostics.
 */
export const WINDOWS_EXE_POWERSHELL_SCRIPT = [
  '$ErrorActionPreference = "Stop"',
  '$ProgressPreference = "SilentlyContinue"',
  'try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch {}',
  'try {',
  '  Write-Host ""',
  '  Write-Host "  ============================================================" -ForegroundColor Cyan',
  '  Write-Host "    PlatyPi - Launching Portable Defensive Workspace..." -ForegroundColor Cyan',
  '  Write-Host "  ============================================================" -ForegroundColor Cyan',
  '  $self = $env:PLATYPI_SELF',
  '  if (-not $self -or -not (Test-Path -LiteralPath $self)) { throw "Unable to locate PlatyPi.exe path." }',
  '  $base = Split-Path -Parent $self',
  '  $sys = Join-Path $base "platypi_system"',
  '  if (-not (Test-Path -LiteralPath (Join-Path $sys "portable-server.mjs")) -or -not (Test-Path -LiteralPath (Join-Path $sys "dist\\index.html"))) {',
  '    $fs = [IO.File]::OpenRead($self)',
  '    try {',
  '      if ($fs.Length -lt 32) { throw "Missing embedded PlatyPi bundle." }',
  '      $tail = New-Object byte[] 16',
  '      [void]$fs.Seek(-16, [IO.SeekOrigin]::End)',
  '      [void]$fs.Read($tail, 0, 16)',
  '      $magic = [Text.Encoding]::ASCII.GetString($tail, 4, 12)',
  '      if ($magic -ne "PLATYPI_END!") { throw "PlatyPi.exe has no platypi_system folder nearby and no embedded bundle." }',
  '      $zipLen = [BitConverter]::ToUInt32($tail, 0)',
  '      $zipStart = $fs.Length - 16 - [int64]$zipLen',
  '      if ($zipStart -le 0) { throw "Corrupt PlatyPi overlay offset." }',
  '      try {',
  '        $probe = Join-Path $base ".platypi_write_test"',
  '        [IO.File]::WriteAllText($probe, "ok")',
  '        Remove-Item -LiteralPath $probe -Force',
  '      } catch {',
  '        $base = Join-Path $env:LOCALAPPDATA "PlatyPi"',
  '        New-Item -ItemType Directory -Path $base -Force | Out-Null',
  '      }',
  '      $sys = Join-Path $base "platypi_system"',
  '      $tmpZip = Join-Path $env:TEMP ("platypi_" + [Guid]::NewGuid().ToString("N") + ".zip")',
  '      [void]$fs.Seek($zipStart, [IO.SeekOrigin]::Begin)',
  '      $out = [IO.File]::Create($tmpZip)',
  '      try {',
  '        $buf = New-Object byte[] 65536',
  '        [int64]$rem = $zipLen',
  '        while ($rem -gt 0) {',
  '          $n = $fs.Read($buf, 0, [int][Math]::Min(65536, $rem))',
  '          if ($n -le 0) { break }',
  '          $out.Write($buf, 0, $n)',
  '          $rem -= $n',
  '        }',
  '      } finally { $out.Dispose() }',
  '    } finally { $fs.Dispose() }',
  '    Write-Host "  [1/3] Unpacking PlatyPi onto $base..." -ForegroundColor Gray',
  '    Expand-Archive -LiteralPath $tmpZip -DestinationPath $base -Force',
  '    Remove-Item -LiteralPath $tmpZip -Force -ErrorAction SilentlyContinue',
  '    if (-not (Test-Path -LiteralPath (Join-Path $sys "portable-server.mjs")) -or -not (Test-Path -LiteralPath (Join-Path $sys "dist\\index.html"))) {',
  '      throw "Unpack completed but platypi_system\\dist\\index.html was not found."',
  '    }',
  '  }',
  '  $nodeExe = $null',
  '  $bundled = Join-Path $sys "node\\node.exe"',
  '  if (Test-Path -LiteralPath $bundled) { $nodeExe = $bundled }',
  '  else {',
  '    foreach ($cand in @("node.exe", "$env:ProgramFiles\\nodejs\\node.exe", "$env:LOCALAPPDATA\\Programs\\nodejs\\node.exe")) {',
  '      $cmd = Get-Command $cand -ErrorAction SilentlyContinue',
  '      if ($cmd) {',
  '        try {',
  '          $maj = [int]((& $cmd.Source -p "process.versions.node.split(\x27.\x27)[0]") 2>$null)',
  '          if ($maj -ge 18) { $nodeExe = $cmd.Source; break }',
  '        } catch {}',
  '      }',
  '    }',
  '  }',
  '  if (-not $nodeExe) {',
  '    Write-Host "  [2/3] Downloading portable Node.js v22 LTS into $sys\\node..." -ForegroundColor Gray',
  '    $nZip = Join-Path $env:TEMP ("platypi_node_" + [Guid]::NewGuid().ToString("N") + ".zip")',
  '    Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/v22.14.0/node-v22.14.0-win-x64.zip" -OutFile $nZip',
  '    $nTmp = Join-Path $sys "_node_tmp"',
  '    Expand-Archive -LiteralPath $nZip -DestinationPath $nTmp -Force',
  '    $nDir = Get-ChildItem -LiteralPath $nTmp -Directory | Select-Object -First 1',
  '    if (Test-Path -LiteralPath (Join-Path $sys "node")) { Remove-Item -LiteralPath (Join-Path $sys "node") -Recurse -Force }',
  '    Move-Item -LiteralPath $nDir.FullName -Destination (Join-Path $sys "node") -Force',
  '    Remove-Item -LiteralPath $nTmp, $nZip -Recurse -Force -ErrorAction SilentlyContinue',
  '    $nodeExe = $bundled',
  '  }',
  '  $port = 0',
  '  $alreadyUp = $false',
  '  for ($p = 3000; $p -le 3015; $p++) {',
  '    try {',
  '      $h = Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 -Uri ("http://127.0.0.1:" + $p + "/api/health")',
  '      if ($h.StatusCode -eq 200 -and $h.Content -match \x27"app"\\s*:\\s*"PlatyPi"\x27 -and $h.Content -match \x27"distReady"\\s*:\\s*true\x27) {',
  '        $port = $p; $alreadyUp = $true; break',
  '      }',
  '    } catch {}',
  '  }',
  '  if (-not $alreadyUp) {',
  '    for ($p = 3000; $p -le 3015; $p++) {',
  '      try {',
  '        $l = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $p)',
  '        $l.Start(); $l.Stop(); $port = $p; break',
  '      } catch {}',
  '    }',
  '    if ($port -eq 0) { throw "Ports 3000-3015 are all in use. Close an existing local server and retry." }',
  '    Write-Host ("  [3/3] Starting PlatyPi server on http://localhost:" + $port + "...") -ForegroundColor Green',
  '    $env:PORT = "$port"; $env:NO_OPEN = "1"',
  '    $errLog = Join-Path $sys "platypi-server.err.log"',
  '    $outLog = Join-Path $sys "platypi-server.out.log"',
  '    Start-Process -FilePath $nodeExe -ArgumentList "`"$sys\\portable-server.mjs`"" -WorkingDirectory $sys -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errLog',
  '    for ($i = 0; $i -lt 50; $i++) {',
  '      Start-Sleep -Milliseconds 200',
  '      try {',
  '        $h = Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 -Uri ("http://127.0.0.1:" + $port + "/api/health")',
  '        if ($h.StatusCode -eq 200 -and $h.Content -match \x27"app"\\s*:\\s*"PlatyPi"\x27) { $alreadyUp = $true; break }',
  '      } catch {}',
  '    }',
  '    if (-not $alreadyUp) {',
  '      $details = if (Test-Path -LiteralPath $errLog) { Get-Content -LiteralPath $errLog -Raw } else { "No stderr output." }',
  '      throw ("PlatyPi server did not respond on http://127.0.0.1:" + $port + ". Log: " + $details)',
  '    }',
  '  }',
  '  $appUrl = "http://localhost:" + $port',
  '  Start-Process $appUrl',
  '  Write-Host ("  PlatyPi is ONLINE at " + $appUrl + " (folder: " + $sys + ")") -ForegroundColor Cyan',
  '  Start-Sleep -Seconds 2',
  '} catch {',
  '  Write-Host ("  [PlatyPi Error] " + $_.Exception.Message) -ForegroundColor Red',
  '  Read-Host "  Press Enter to close"',
  '}',
  '',
].join('\r\n');

const BOOT_SCRIPT_FILENAME = 'platypi_boot.ps1';
const PS_CMD_PREFIX = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "';

function alignUp(value: number, alignment: number): number {
  const rem = value % alignment;
  return rem === 0 ? value : value + (alignment - rem);
}

function encodeUtf16LeZ(text: string): Buffer {
  return Buffer.from(`${text}\0`, 'utf16le');
}

function buildSectionHeader(
  name: string,
  virtualSize: number,
  virtualAddress: number,
  sizeOfRawData: number,
  pointerToRawData: number,
  characteristics: number
): Buffer {
  const buf = Buffer.alloc(40);
  buf.write(name.slice(0, 8), 0, 'ascii');
  buf.writeUInt32LE(virtualSize, 8);
  buf.writeUInt32LE(virtualAddress, 12);
  buf.writeUInt32LE(sizeOfRawData, 16);
  buf.writeUInt32LE(pointerToRawData, 20);
  buf.writeUInt32LE(characteristics >>> 0, 36);
  return buf;
}

function buildImportSection(idataRva: number): {
  bytes: Buffer;
  iatRva: number;
  iatSize: number;
  iatOffsets: Record<Kernel32ImportName, number>;
} {
  // Layout inside .idata:
  // [0..39]   2 IMAGE_IMPORT_DESCRIPTORs (KERNEL32.dll + null terminator)
  // [40..47]  padding to 8
  // [48..]    ILT ((N+1) * 8 bytes)
  //           IAT ((N+1) * 8 bytes)
  //           DLL name "KERNEL32.dll\0" (aligned to 2) + N Hint/Name entries
  const iltOffset = 48;
  const tableBytes = (KERNEL32_IMPORTS.length + 1) * 8;
  const iatOffset = iltOffset + tableBytes;
  const dllNameOffset = iatOffset + tableBytes;
  const dllNameBuf = Buffer.from('KERNEL32.dll\0', 'ascii');
  let cursor = alignUp(dllNameOffset + dllNameBuf.length, 2);

  const hintNameOffsets: number[] = [];
  const hintNameBuffers: Buffer[] = [];
  for (const fnName of KERNEL32_IMPORTS) {
    const raw = Buffer.alloc(alignUp(2 + fnName.length + 1, 2));
    raw.writeUInt16LE(0, 0);
    raw.write(fnName, 2, 'ascii');
    hintNameOffsets.push(cursor);
    hintNameBuffers.push(raw);
    cursor += raw.length;
  }

  const out = Buffer.alloc(cursor);
  // IDT entry 0
  out.writeUInt32LE(idataRva + iltOffset, 0); // OriginalFirstThunk
  out.writeUInt32LE(0, 4); // TimeDateStamp
  out.writeUInt32LE(0, 8); // ForwarderChain
  out.writeUInt32LE(idataRva + dllNameOffset, 12); // Name
  out.writeUInt32LE(idataRva + iatOffset, 16); // FirstThunk

  dllNameBuf.copy(out, dllNameOffset);

  const iatOffsets = {} as Record<Kernel32ImportName, number>;
  KERNEL32_IMPORTS.forEach((fnName, idx) => {
    const hintRva = BigInt(idataRva + hintNameOffsets[idx]);
    out.writeBigUInt64LE(hintRva, iltOffset + idx * 8);
    out.writeBigUInt64LE(hintRva, iatOffset + idx * 8);
    hintNameBuffers[idx].copy(out, hintNameOffsets[idx]);
    iatOffsets[fnName] = iatOffset + idx * 8;
  });

  return {
    bytes: out,
    iatRva: idataRva + iatOffset,
    iatSize: tableBytes,
    iatOffsets,
  };
}

function buildResourceSection(rsrcRva: number, icoBytes: Buffer): Buffer {
  if (icoBytes.length < 22) {
    return Buffer.alloc(0);
  }
  const iconCount = icoBytes.readUInt16LE(4);
  if (iconCount <= 0 || icoBytes.length < 6 + iconCount * 16) {
    return Buffer.alloc(0);
  }

  const iconSlices: Buffer[] = [];
  const grpHeader = Buffer.alloc(6 + iconCount * 14);
  icoBytes.copy(grpHeader, 0, 0, 6);
  for (let i = 0; i < iconCount; i++) {
    const srcOff = 6 + i * 16;
    const dstOff = 6 + i * 14;
    const size = icoBytes.readUInt32LE(srcOff + 8);
    const imgOff = icoBytes.readUInt32LE(srcOff + 12);
    if (imgOff + size > icoBytes.length) {
      return Buffer.alloc(0);
    }
    icoBytes.copy(grpHeader, dstOff, srcOff, srcOff + 12);
    grpHeader.writeUInt16LE(i + 1, dstOff + 12); // nID (1-based)
    iconSlices.push(icoBytes.subarray(imgOff, imgOff + size));
  }

  const parts: Buffer[] = [];
  const allocDir = (numEntries: number) => {
    const b = Buffer.alloc(16 + numEntries * 8);
    b.writeUInt16LE(numEntries, 14); // NumberOfIdEntries
    parts.push(b);
    return b;
  };
  const rootDir = allocDir(2);

  let cursor = rootDir.length;
  const type3DirOffset = cursor;
  const type3Dir = allocDir(iconCount);
  cursor += type3Dir.length;

  const type14DirOffset = cursor;
  const type14Dir = allocDir(1);
  cursor += type14Dir.length;

  const iconLangDirOffsets: number[] = [];
  const iconLangDirs: Buffer[] = [];
  for (let i = 0; i < iconCount; i++) {
    iconLangDirOffsets.push(cursor);
    const d = allocDir(1);
    iconLangDirs.push(d);
    cursor += d.length;
  }

  const grpLangDirOffset = cursor;
  const grpLangDir = allocDir(1);
  cursor += grpLangDir.length;

  const iconDataEntryOffsets: number[] = [];
  const iconDataEntries: Buffer[] = [];
  for (let i = 0; i < iconCount; i++) {
    iconDataEntryOffsets.push(cursor);
    const e = Buffer.alloc(16);
    iconDataEntries.push(e);
    parts.push(e);
    cursor += 16;
  }
  const grpDataEntryOffset = cursor;
  const grpDataEntry = Buffer.alloc(16);
  parts.push(grpDataEntry);
  cursor += 16;

  const iconPayloadOffsets: number[] = [];
  for (let i = 0; i < iconCount; i++) {
    const pad = alignUp(cursor, 4) - cursor;
    if (pad > 0) {
      parts.push(Buffer.alloc(pad));
      cursor += pad;
    }
    iconPayloadOffsets.push(cursor);
    parts.push(iconSlices[i]);
    cursor += iconSlices[i].length;
  }
  const grpPad = alignUp(cursor, 4) - cursor;
  if (grpPad > 0) {
    parts.push(Buffer.alloc(grpPad));
    cursor += grpPad;
  }
  const grpPayloadOffset = cursor;
  parts.push(grpHeader);
  cursor += grpHeader.length;

  rootDir.writeUInt32LE(3, 16);
  rootDir.writeUInt32LE((0x80000000 | type3DirOffset) >>> 0, 20);
  rootDir.writeUInt32LE(14, 24);
  rootDir.writeUInt32LE((0x80000000 | type14DirOffset) >>> 0, 28);

  for (let i = 0; i < iconCount; i++) {
    type3Dir.writeUInt32LE(i + 1, 16 + i * 8);
    type3Dir.writeUInt32LE((0x80000000 | iconLangDirOffsets[i]) >>> 0, 20 + i * 8);

    iconLangDirs[i].writeUInt32LE(1033, 16);
    iconLangDirs[i].writeUInt32LE(iconDataEntryOffsets[i], 20);

    iconDataEntries[i].writeUInt32LE(rsrcRva + iconPayloadOffsets[i], 0);
    iconDataEntries[i].writeUInt32LE(iconSlices[i].length, 4);
  }

  type14Dir.writeUInt32LE(1, 16);
  type14Dir.writeUInt32LE((0x80000000 | grpLangDirOffset) >>> 0, 20);
  grpLangDir.writeUInt32LE(1033, 16);
  grpLangDir.writeUInt32LE(grpDataEntryOffset, 20);
  grpDataEntry.writeUInt32LE(rsrcRva + grpPayloadOffset, 0);
  grpDataEntry.writeUInt32LE(grpHeader.length, 4);

  return Buffer.concat(parts);
}

/**
 * Generates a real, self-contained Windows 11/10 x64 PE32+ executable (`PlatyPi.exe`).
 * Writes the plain-text PowerShell launcher to `%TEMP%\platypi_boot.ps1` and launches it via
 * a short ~105-char `CreateProcessW` command line (avoiding PowerShell's 8,191-char limit
 * and `-EncodedCommand` heuristics).
 */
export function buildNativeWindowsExe(embeddedZip?: Uint8Array): Buffer {
  // .rdata: UTF-16LE env var name + boot script filename + plain UTF-8 PowerShell script
  const envNameBuf = encodeUtf16LeZ('PLATYPI_SELF');
  const bootSuffixBuf = encodeUtf16LeZ(BOOT_SCRIPT_FILENAME);
  const scriptUtf8Buf = Buffer.from(WINDOWS_EXE_POWERSHELL_SCRIPT, 'utf8');

  const envNameOffset = 0;
  const bootSuffixOffset = alignUp(envNameOffset + envNameBuf.length, 4);
  const scriptUtf8Offset = alignUp(bootSuffixOffset + bootSuffixBuf.length, 4);
  const rdataSectionRaw = Buffer.alloc(scriptUtf8Offset + scriptUtf8Buf.length);
  envNameBuf.copy(rdataSectionRaw, envNameOffset);
  bootSuffixBuf.copy(rdataSectionRaw, bootSuffixOffset);
  scriptUtf8Buf.copy(rdataSectionRaw, scriptUtf8Offset);

  // .data layout:
  // [0..103]     STARTUPINFOW (cb = 104)
  // [104..127]   PROCESS_INFORMATION
  // [128..135]   bytesWritten (DWORD)
  // [136..1159]  modulePath (512 WCHARs)
  // [1160..2183] tempPath (512 WCHARs)
  // [2184..3463] cmdLine (640 WCHARs, pre-filled with PS_CMD_PREFIX)
  const startupInfoOffset = 0;
  const procInfoOffset = 104;
  const bytesWrittenOffset = 128;
  const modulePathOffset = 136;
  const tempPathOffset = 1160;
  const cmdLineOffset = 2184;
  const cmdPrefixBuf = Buffer.from(PS_CMD_PREFIX, 'utf16le');
  const dataSectionRaw = Buffer.alloc(cmdLineOffset + 1280);
  dataSectionRaw.writeUInt32LE(104, startupInfoOffset);
  cmdPrefixBuf.copy(dataSectionRaw, cmdLineOffset);

  const textRva = 0x1000;
  const rdataRva = 0x2000;
  const dataRva = alignUp(rdataRva + Math.max(1, rdataSectionRaw.length), 0x1000);
  const idataRva = alignUp(dataRva + dataSectionRaw.length, 0x1000);
  const idataBuilt = buildImportSection(idataRva);
  const rsrcRva = alignUp(idataRva + idataBuilt.bytes.length, 0x1000);
  const icoBytes = Buffer.from(buildPlatyPiIcoBytes());
  const rsrcSectionRaw = buildResourceSection(rsrcRva, icoBytes);

  // Assemble 100% RIP-relative x86-64 .text machine code
  const codeBytes: number[] = [];
  const emit = (...bytes: number[]) => codeBytes.push(...bytes);
  const emitUInt32 = (val: number) => {
    const tmp = Buffer.alloc(4);
    tmp.writeUInt32LE(val >>> 0, 0);
    codeBytes.push(tmp[0], tmp[1], tmp[2], tmp[3]);
  };
  const emitDisp32ToRva = (targetRva: number) => {
    const nextIpRva = textRva + codeBytes.length + 4;
    const disp = (targetRva - nextIpRva) | 0;
    const tmp = Buffer.alloc(4);
    tmp.writeInt32LE(disp, 0);
    codeBytes.push(tmp[0], tmp[1], tmp[2], tmp[3]);
  };
  const iatTargetRva = (fn: Kernel32ImportName) => idataRva + idataBuilt.iatOffsets[fn];
  const exitJumpPatches: number[] = [];
  const emitJzToExit = () => {
    emit(0x0f, 0x84);
    exitJumpPatches.push(codeBytes.length);
    emit(0, 0, 0, 0);
  };

  // Prologue: align stack (RSP = 16n) and clear direction flag for rep movsw
  emit(0x48, 0x83, 0xec, 0x58); // sub rsp, 0x58
  emit(0xfc); // cld

  // 1. GetModuleFileNameW(NULL, modulePath, 512)
  emit(0x31, 0xc9); // xor ecx, ecx
  emit(0x48, 0x8d, 0x15);
  emitDisp32ToRva(dataRva + modulePathOffset); // lea rdx, [rip + modulePath]
  emit(0x41, 0xb8, 0x00, 0x02, 0x00, 0x00); // mov r8d, 512
  emit(0xff, 0x15);
  emitDisp32ToRva(iatTargetRva('GetModuleFileNameW'));

  // 2. SetEnvironmentVariableW(L"PLATYPI_SELF", modulePath)
  emit(0x48, 0x8d, 0x0d);
  emitDisp32ToRva(rdataRva + envNameOffset);
  emit(0x48, 0x8d, 0x15);
  emitDisp32ToRva(dataRva + modulePathOffset);
  emit(0xff, 0x15);
  emitDisp32ToRva(iatTargetRva('SetEnvironmentVariableW'));

  // 3. GetTempPathW(260, tempPath)
  emit(0xb9, 0x04, 0x01, 0x00, 0x00); // mov ecx, 260
  emit(0x48, 0x8d, 0x15);
  emitDisp32ToRva(dataRva + tempPathOffset);
  emit(0xff, 0x15);
  emitDisp32ToRva(iatTargetRva('GetTempPathW'));
  emit(0x85, 0xc0); // test eax, eax
  emitJzToExit();
  emit(0x89, 0xc3); // mov ebx, eax (tempDirLen in WCHARs, zero-extended to rbx)

  // 4. Append L"platypi_boot.ps1\0" onto tempPath + rbx*2
  emit(0x48, 0x8d, 0x3d);
  emitDisp32ToRva(dataRva + tempPathOffset); // lea rdi, [rip + tempPath]
  emit(0x48, 0x8d, 0x3c, 0x5f); // lea rdi, [rdi + rbx*2]
  emit(0x48, 0x8d, 0x35);
  emitDisp32ToRva(rdataRva + bootSuffixOffset); // lea rsi, [rip + bootSuffix]
  emit(0xb9);
  emitUInt32(BOOT_SCRIPT_FILENAME.length + 1); // mov ecx, 17 (incl. null)
  emit(0xf3, 0x66, 0xa5); // rep movsw

  // 5. CreateFileW(tempPath, GENERIC_WRITE, FILE_SHARE_READ, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL)
  emit(0x48, 0xc7, 0x44, 0x24, 0x20, 0x02, 0x00, 0x00, 0x00); // mov qword [rsp+0x20], 2 (CREATE_ALWAYS)
  emit(0x48, 0xc7, 0x44, 0x24, 0x28, 0x80, 0x00, 0x00, 0x00); // mov qword [rsp+0x28], 0x80 (FILE_ATTRIBUTE_NORMAL)
  emit(0x31, 0xc0); // xor eax, eax
  emit(0x48, 0x89, 0x44, 0x24, 0x30); // mov [rsp+0x30], rax (hTemplateFile = NULL)
  emit(0x48, 0x8d, 0x0d);
  emitDisp32ToRva(dataRva + tempPathOffset); // lea rcx, [rip + tempPath]
  emit(0xba, 0x00, 0x00, 0x00, 0x40); // mov edx, 0x40000000 (GENERIC_WRITE)
  emit(0x41, 0xb8, 0x01, 0x00, 0x00, 0x00); // mov r8d, 1 (FILE_SHARE_READ)
  emit(0x45, 0x31, 0xc9); // xor r9d, r9d
  emit(0xff, 0x15);
  emitDisp32ToRva(iatTargetRva('CreateFileW'));
  emit(0x48, 0x83, 0xf8, 0xff); // cmp rax, -1 (INVALID_HANDLE_VALUE)
  emitJzToExit();
  emit(0x49, 0x89, 0xc4); // mov r12, rax

  // 6. WriteFile(r12, scriptUtf8, scriptUtf8.length, &bytesWritten, NULL)
  emit(0x31, 0xc0); // xor eax, eax
  emit(0x48, 0x89, 0x44, 0x24, 0x20); // mov [rsp+0x20], rax (lpOverlapped = NULL)
  emit(0x4c, 0x89, 0xe1); // mov rcx, r12
  emit(0x48, 0x8d, 0x15);
  emitDisp32ToRva(rdataRva + scriptUtf8Offset); // lea rdx, [rip + scriptUtf8]
  emit(0x41, 0xb8);
  emitUInt32(scriptUtf8Buf.length); // mov r8d, scriptLen
  emit(0x4c, 0x8d, 0x0d);
  emitDisp32ToRva(dataRva + bytesWrittenOffset); // lea r9, [rip + bytesWritten]
  emit(0xff, 0x15);
  emitDisp32ToRva(iatTargetRva('WriteFile'));

  // 7. CloseHandle(r12)
  emit(0x4c, 0x89, 0xe1); // mov rcx, r12
  emit(0xff, 0x15);
  emitDisp32ToRva(iatTargetRva('CloseHandle'));

  // 8. Build cmdLine: PS_CMD_PREFIX + tempPath + L"\"\0"
  emit(0x48, 0x8d, 0x3d);
  emitDisp32ToRva(dataRva + cmdLineOffset + cmdPrefixBuf.length); // lea rdi, [rip + cmdLine + prefixLen]
  emit(0x48, 0x8d, 0x35);
  emitDisp32ToRva(dataRva + tempPathOffset); // lea rsi, [rip + tempPath]
  emit(0x8d, 0x4b, BOOT_SCRIPT_FILENAME.length & 0xff); // lea ecx, [rbx + 16]
  emit(0xf3, 0x66, 0xa5); // rep movsw
  emit(0xc7, 0x07, 0x22, 0x00, 0x00, 0x00); // mov dword ptr [rdi], 0x00000022 (UTF-16LE '"' + '\0')

  // 9. CreateProcessW(NULL, cmdLine, NULL, NULL, FALSE, 0, NULL, NULL, &startupInfo, &procInfo)
  emit(0x31, 0xc0); // xor eax, eax
  emit(0x48, 0x89, 0x44, 0x24, 0x20); // bInheritHandles = FALSE
  emit(0x48, 0x89, 0x44, 0x24, 0x28); // dwCreationFlags = 0
  emit(0x48, 0x89, 0x44, 0x24, 0x30); // lpEnvironment = NULL
  emit(0x48, 0x89, 0x44, 0x24, 0x38); // lpCurrentDirectory = NULL
  emit(0x48, 0x8d, 0x0d);
  emitDisp32ToRva(dataRva + startupInfoOffset);
  emit(0x48, 0x89, 0x4c, 0x24, 0x40); // lpStartupInfo
  emit(0x48, 0x8d, 0x0d);
  emitDisp32ToRva(dataRva + procInfoOffset);
  emit(0x48, 0x89, 0x4c, 0x24, 0x48); // lpProcessInformation
  emit(0x31, 0xc9); // lpApplicationName = NULL
  emit(0x48, 0x8d, 0x15);
  emitDisp32ToRva(dataRva + cmdLineOffset); // lpCommandLine
  emit(0x45, 0x31, 0xc0); // lpProcessAttributes = NULL
  emit(0x45, 0x31, 0xc9); // lpThreadAttributes = NULL
  emit(0xff, 0x15);
  emitDisp32ToRva(iatTargetRva('CreateProcessW'));
  emit(0x85, 0xc0); // test eax, eax
  emitJzToExit();

  // 10. WaitForSingleObject(procInfo.hProcess, INFINITE) + CloseHandle(procInfo.hProcess)
  emit(0x48, 0x8b, 0x0d);
  emitDisp32ToRva(dataRva + procInfoOffset);
  emit(0xba, 0xff, 0xff, 0xff, 0xff); // mov edx, INFINITE
  emit(0xff, 0x15);
  emitDisp32ToRva(iatTargetRva('WaitForSingleObject'));
  emit(0x48, 0x8b, 0x0d);
  emitDisp32ToRva(dataRva + procInfoOffset);
  emit(0xff, 0x15);
  emitDisp32ToRva(iatTargetRva('CloseHandle'));

  // done_exit: ExitProcess(0)
  const doneExitOffset = codeBytes.length;
  for (const patchPos of exitJumpPatches) {
    const rel = (doneExitOffset - (patchPos + 4)) | 0;
    const tmp = Buffer.alloc(4);
    tmp.writeInt32LE(rel, 0);
    codeBytes[patchPos] = tmp[0];
    codeBytes[patchPos + 1] = tmp[1];
    codeBytes[patchPos + 2] = tmp[2];
    codeBytes[patchPos + 3] = tmp[3];
  }
  emit(0x31, 0xc9); // xor ecx, ecx
  emit(0xff, 0x15);
  emitDisp32ToRva(iatTargetRva('ExitProcess'));
  emit(0xc3); // ret (unreachable guard)

  const textSectionRaw = Buffer.from(codeBytes);

  const fileAlign = 0x200;
  const secAlign = 0x1000;
  const sizeOfHeaders = 0x400;

  const textRawSize = alignUp(textSectionRaw.length, fileAlign);
  const rdataRawSize = alignUp(rdataSectionRaw.length, fileAlign);
  const dataRawSize = alignUp(dataSectionRaw.length, fileAlign);
  const idataRawSize = alignUp(idataBuilt.bytes.length, fileAlign);
  const rsrcRawSize = alignUp(rsrcSectionRaw.length, fileAlign);

  const textRawPtr = sizeOfHeaders;
  const rdataRawPtr = textRawPtr + textRawSize;
  const dataRawPtr = rdataRawPtr + rdataRawSize;
  const idataRawPtr = dataRawPtr + dataRawSize;
  const rsrcRawPtr = idataRawPtr + idataRawSize;
  const peTotalSize = rsrcRawPtr + rsrcRawSize;

  const sizeOfImage =
    rsrcSectionRaw.length > 0
      ? alignUp(rsrcRva + rsrcSectionRaw.length, secAlign)
      : alignUp(idataRva + idataBuilt.bytes.length, secAlign);

  const headers = Buffer.alloc(sizeOfHeaders);
  // DOS MZ header
  headers.writeUInt16LE(0x5a4d, 0x00); // e_magic = "MZ"
  headers.writeUInt16LE(0x0090, 0x02);
  headers.writeUInt16LE(0x0003, 0x04);
  headers.writeUInt16LE(0x0004, 0x08);
  headers.writeUInt16LE(0xffff, 0x0c);
  headers.writeUInt16LE(0x00b8, 0x10);
  headers.writeUInt16LE(0x0040, 0x18);
  headers.writeUInt32LE(0x0080, 0x3c); // e_lfanew = 0x80

  // PE Signature + COFF Header
  const peOff = 0x80;
  headers.write('PE\0\0', peOff, 'ascii');
  headers.writeUInt16LE(0x8664, peOff + 4); // Machine = AMD64
  headers.writeUInt16LE(rsrcSectionRaw.length > 0 ? 5 : 4, peOff + 6); // NumberOfSections
  headers.writeUInt32LE(0x67500000, peOff + 8); // TimeDateStamp
  headers.writeUInt16LE(0x00f0, peOff + 20); // SizeOfOptionalHeader = 240
  headers.writeUInt16LE(0x0022, peOff + 22); // EXECUTABLE_IMAGE | LARGE_ADDRESS_AWARE

  // PE32+ Optional Header
  const opt = peOff + 24;
  headers.writeUInt16LE(0x020b, opt + 0); // Magic = PE32+
  headers.writeUInt8(14, opt + 2); // MajorLinkerVersion
  headers.writeUInt32LE(textRawSize, opt + 4); // SizeOfCode
  headers.writeUInt32LE(rdataRawSize + dataRawSize + idataRawSize + rsrcRawSize, opt + 8); // SizeOfInitializedData
  headers.writeUInt32LE(textRva, opt + 16); // AddressOfEntryPoint
  headers.writeUInt32LE(textRva, opt + 20); // BaseOfCode
  headers.writeBigUInt64LE(0x0000000140000000n, opt + 24); // ImageBase
  headers.writeUInt32LE(secAlign, opt + 32); // SectionAlignment
  headers.writeUInt32LE(fileAlign, opt + 36); // FileAlignment
  headers.writeUInt16LE(6, opt + 40); // MajorOperatingSystemVersion
  headers.writeUInt16LE(1, opt + 44); // MajorImageVersion
  headers.writeUInt16LE(6, opt + 48); // MajorSubsystemVersion
  headers.writeUInt32LE(sizeOfImage, opt + 56); // SizeOfImage
  headers.writeUInt32LE(sizeOfHeaders, opt + 60); // SizeOfHeaders
  headers.writeUInt16LE(3, opt + 68); // Subsystem = Windows CUI
  headers.writeUInt16LE(0x8160, opt + 70); // HIGH_ENTROPY_VA | DYNAMIC_BASE | NX_COMPAT | TERMINAL_SERVER_AWARE
  headers.writeBigUInt64LE(0x100000n, opt + 72); // SizeOfStackReserve
  headers.writeBigUInt64LE(0x1000n, opt + 80); // SizeOfStackCommit
  headers.writeBigUInt64LE(0x100000n, opt + 88); // SizeOfHeapReserve
  headers.writeBigUInt64LE(0x1000n, opt + 96); // SizeOfHeapCommit
  headers.writeUInt32LE(16, opt + 108); // NumberOfRvaAndSizes

  // DataDirectory[1] = Import Table
  headers.writeUInt32LE(idataRva, opt + 112 + 1 * 8);
  headers.writeUInt32LE(idataBuilt.bytes.length, opt + 112 + 1 * 8 + 4);
  // DataDirectory[2] = Resource Table
  if (rsrcSectionRaw.length > 0) {
    headers.writeUInt32LE(rsrcRva, opt + 112 + 2 * 8);
    headers.writeUInt32LE(rsrcSectionRaw.length, opt + 112 + 2 * 8 + 4);
  }
  // DataDirectory[12] = IAT
  headers.writeUInt32LE(idataBuilt.iatRva, opt + 112 + 12 * 8);
  headers.writeUInt32LE(idataBuilt.iatSize, opt + 112 + 12 * 8 + 4);

  // Section Headers
  const secOff = opt + 0x00f0;
  buildSectionHeader('.text', textSectionRaw.length, textRva, textRawSize, textRawPtr, 0x60000020).copy(
    headers,
    secOff + 0 * 40
  );
  buildSectionHeader('.rdata', rdataSectionRaw.length, rdataRva, rdataRawSize, rdataRawPtr, 0x40000040).copy(
    headers,
    secOff + 1 * 40
  );
  buildSectionHeader('.data', dataSectionRaw.length, dataRva, dataRawSize, dataRawPtr, 0xc0000040).copy(
    headers,
    secOff + 2 * 40
  );
  buildSectionHeader('.idata', idataBuilt.bytes.length, idataRva, idataRawSize, idataRawPtr, 0xc0000040).copy(
    headers,
    secOff + 3 * 40
  );
  if (rsrcSectionRaw.length > 0) {
    buildSectionHeader('.rsrc', rsrcSectionRaw.length, rsrcRva, rsrcRawSize, rsrcRawPtr, 0x40000040).copy(
      headers,
      secOff + 4 * 40
    );
  }

  const peImage = Buffer.alloc(peTotalSize);
  headers.copy(peImage, 0);
  textSectionRaw.copy(peImage, textRawPtr);
  rdataSectionRaw.copy(peImage, rdataRawPtr);
  dataSectionRaw.copy(peImage, dataRawPtr);
  idataBuilt.bytes.copy(peImage, idataRawPtr);
  if (rsrcSectionRaw.length > 0) {
    rsrcSectionRaw.copy(peImage, rsrcRawPtr);
  }

  if (!embeddedZip || embeddedZip.length === 0) {
    return peImage;
  }

  const zipBuf = Buffer.from(embeddedZip);
  const trailer = Buffer.alloc(16);
  trailer.writeUInt32LE(zipBuf.length, 0);
  trailer.write(PLATYPI_EXE_MAGIC, 4, 'ascii');
  return Buffer.concat([peImage, zipBuf, trailer]);
}
