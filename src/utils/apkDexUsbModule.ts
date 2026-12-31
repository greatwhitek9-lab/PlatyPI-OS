import crypto from 'node:crypto';

/**
 * Pure TypeScript Multi-Class Dalvik Executable (classes.dex, format 035) Assembler
 * + Native Android UsbManager USB Mass-Storage (BBB / SCSI) Bridge Compiler.
 *
 * Compiles cleanly with zero Android SDK / javac / d8 binary dependencies:
 *  - `MainActivity`: configures WebView + registers `UsbMassStorageBridge` via
 *    `addJavascriptInterface(bridge, "PlatyPiUsb")`.
 *  - `UsbMassStorageBridge`: discovers USB Mass-Storage OTG readers (`USB_CLASS_MASS_STORAGE = 8`),
 *    requests explicit `PendingIntent` `UsbManager` permission (Android 7–15), opens and claims
 *    the Bulk-Only Transport (`0x50`) interface, and executes chunked SCSI CBW/Data/CSW
 *    transfers directly over `UsbDeviceConnection.bulkTransfer(...)` via `@JavascriptInterface`
 *    methods marked `VISIBILITY_RUNTIME` (0x01).
 */

function encodeUleb128(n: number): Buffer {
  const out: number[] = [];
  let v = n >>> 0;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) b |= 0x80;
    out.push(b);
  } while (v !== 0);
  return Buffer.from(out);
}

function encodeSleb128(n: number): Buffer {
  const out: number[] = [];
  let v = n | 0;
  let more = true;
  while (more) {
    let b = v & 0x7f;
    v >>= 7;
    const signBit = (b & 0x40) !== 0;
    if ((v === 0 && !signBit) || (v === -1 && signBit)) {
      more = false;
    } else {
      b |= 0x80;
    }
    out.push(b);
  }
  return Buffer.from(out);
}

function adler32(data: Uint8Array): number {
  let s1 = 1;
  let s2 = 0;
  const MOD = 65521;
  for (let i = 0; i < data.length; i++) {
    s1 = (s1 + data[i]) % MOD;
    s2 = (s2 + s1) % MOD;
  }
  return ((s2 << 16) | s1) >>> 0;
}

export interface DexFieldRef {
  cls: string;
  name: string;
  type: string;
}

export interface DexMethodRef {
  cls: string;
  name: string;
  ret: string;
  params: string[];
}

export interface DexTryBlock {
  startWord: number;
  endWord: number;
  catchAllWord: number;
}

export interface DexCompiledCode {
  regs: number;
  ins: number;
  outs: number;
  insns: number[];
  tries?: DexTryBlock[];
}

export interface DexClassFieldSpec {
  name: string;
  type: string;
  accessFlags: number;
}

export interface DexClassMethodSpec {
  name: string;
  ret: string;
  params: string[];
  accessFlags: number;
  runtimeAnnotations?: string[];
  code: DexCompiledCode;
}

export interface DexClassSpec {
  descriptor: string;
  superDescriptor: string;
  interfaces?: string[];
  accessFlags: number;
  sourceFile: string;
  fields: DexClassFieldSpec[];
  directMethods: DexClassMethodSpec[];
  virtualMethods: DexClassMethodSpec[];
}

/**
 * Tiny typed Dalvik bytecode emitter with forward/backward branch labels and try/catch-all regions.
 */
class DalvikAsm {
  readonly words: number[] = [];
  private labels = new Map<string, number>();
  private fixups: Array<{
    pos: number;
    base: number;
    label: string;
    op: number;
    rA: number;
    rB: number;
    kind: '21t' | '22t' | '20t';
  }> = [];
  private tryStack: number[] = [];
  readonly tries: DexTryBlock[] = [];
  private maxOutArgs = 0;

  get offset(): number {
    return this.words.length;
  }

  label(name: string): void {
    this.labels.set(name, this.words.length);
  }

  tryStart(): void {
    this.tryStack.push(this.words.length);
  }

  tryEndJumpHandler(catchAllLabel: string): void {
    const startWord = this.tryStack.pop();
    if (startWord === undefined) throw new Error('Unmatched tryEndJumpHandler');
    const endWord = this.words.length;
    const handlerPos = this.labels.get(catchAllLabel);
    if (handlerPos === undefined) {
      throw new Error(`Catch handler label must be emitted or resolved: ${catchAllLabel}`);
    }
    this.tries.push({ startWord, endWord, catchAllWord: handlerPos });
  }

  private emit35c(op: number, methodIdx: number, args: number[]): void {
    if (args.length > 5) throw new Error('invoke 35c supports at most 5 args');
    for (const r of args) {
      if (r < 0 || r > 15) throw new Error(`Register out of 4-bit bounds in 35c: v${r}`);
    }
    const count = args.length;
    if (count > this.maxOutArgs) this.maxOutArgs = count;
    const c = args[0] ?? 0;
    const d = args[1] ?? 0;
    const e = args[2] ?? 0;
    const f = args[3] ?? 0;
    const g = args[4] ?? 0;
    this.words.push(op | (g << 8) | (count << 12));
    this.words.push(methodIdx & 0xffff);
    this.words.push(c | (d << 4) | (e << 8) | (f << 12));
  }

  private assert4(r: number): number {
    if (r < 0 || r > 15) throw new Error(`Register out of 4-bit bounds: v${r}`);
    return r;
  }

  private assert8(r: number): number {
    if (r < 0 || r > 255) throw new Error(`Register out of 8-bit bounds: v${r}`);
    return r;
  }

  move(dst: number, src: number): void {
    this.words.push(0x01 | (this.assert4(dst) << 8) | (this.assert4(src) << 12));
  }

  moveObject(dst: number, src: number): void {
    this.words.push(0x07 | (this.assert4(dst) << 8) | (this.assert4(src) << 12));
  }

  moveResult(dst: number): void {
    this.words.push(0x0a | (this.assert8(dst) << 8));
  }

  moveResultObject(dst: number): void {
    this.words.push(0x0c | (this.assert8(dst) << 8));
  }

  moveException(dst: number): void {
    this.words.push(0x0d | (this.assert8(dst) << 8));
  }

  returnVoid(): void {
    this.words.push(0x000e);
  }

  returnVal(reg: number): void {
    this.words.push(0x0f | (this.assert8(reg) << 8));
  }

  returnObject(reg: number): void {
    this.words.push(0x11 | (this.assert8(reg) << 8));
  }

  const4(dst: number, imm: number): void {
    if (imm < -8 || imm > 7) throw new Error(`const/4 immediate out of range: ${imm}`);
    this.words.push(0x12 | (this.assert4(dst) << 8) | ((imm & 0xf) << 12));
  }

  const16(dst: number, imm: number): void {
    this.words.push(0x13 | (this.assert8(dst) << 8));
    this.words.push(imm & 0xffff);
  }

  const32(dst: number, imm: number): void {
    const v = imm >>> 0;
    this.words.push(0x14 | (this.assert8(dst) << 8));
    this.words.push(v & 0xffff);
    this.words.push((v >>> 16) & 0xffff);
  }

  constString(dst: number, strIdx: number): void {
    if (strIdx > 0xffff) throw new Error(`String index ${strIdx} exceeds const-string 16-bit limit`);
    this.words.push(0x1a | (this.assert8(dst) << 8));
    this.words.push(strIdx & 0xffff);
  }

  checkCast(reg: number, typeIdx: number): void {
    this.words.push(0x1f | (this.assert8(reg) << 8));
    this.words.push(typeIdx & 0xffff);
  }

  instanceOf(dst: number, obj: number, typeIdx: number): void {
    this.words.push(0x20 | (this.assert4(dst) << 8) | (this.assert4(obj) << 12));
    this.words.push(typeIdx & 0xffff);
  }

  newInstance(dst: number, typeIdx: number): void {
    this.words.push(0x22 | (this.assert8(dst) << 8));
    this.words.push(typeIdx & 0xffff);
  }

  arrayLength(dst: number, arrReg: number): void {
    this.words.push(0x21 | (this.assert4(dst) << 8) | (this.assert4(arrReg) << 12));
  }

  newArray(dst: number, lenReg: number, arrayTypeIdx: number): void {
    this.words.push(0x23 | (this.assert4(dst) << 8) | (this.assert4(lenReg) << 12));
    this.words.push(arrayTypeIdx & 0xffff);
  }

  goto16(label: string): void {
    const base = this.words.length;
    this.words.push(0x0029);
    const pos = this.words.length;
    this.words.push(0);
    this.fixups.push({ pos, base, label, op: 0x29, rA: 0, rB: 0, kind: '20t' });
  }

  private branch22t(op: number, rA: number, rB: number, label: string): void {
    const base = this.words.length;
    this.words.push(op | (this.assert4(rA) << 8) | (this.assert4(rB) << 12));
    const pos = this.words.length;
    this.words.push(0);
    this.fixups.push({ pos, base, label, op, rA, rB, kind: '22t' });
  }

  private branch21t(op: number, rA: number, label: string): void {
    const base = this.words.length;
    this.words.push(op | (this.assert8(rA) << 8));
    const pos = this.words.length;
    this.words.push(0);
    this.fixups.push({ pos, base, label, op, rA, rB: 0, kind: '21t' });
  }

  ifEq(a: number, b: number, label: string): void {
    this.branch22t(0x32, a, b, label);
  }
  ifNe(a: number, b: number, label: string): void {
    this.branch22t(0x33, a, b, label);
  }
  ifLt(a: number, b: number, label: string): void {
    this.branch22t(0x34, a, b, label);
  }
  ifGe(a: number, b: number, label: string): void {
    this.branch22t(0x35, a, b, label);
  }
  ifGt(a: number, b: number, label: string): void {
    this.branch22t(0x36, a, b, label);
  }
  ifLe(a: number, b: number, label: string): void {
    this.branch22t(0x37, a, b, label);
  }

  ifEqz(a: number, label: string): void {
    this.branch21t(0x38, a, label);
  }
  ifNez(a: number, label: string): void {
    this.branch21t(0x39, a, label);
  }
  ifLtz(a: number, label: string): void {
    this.branch21t(0x3a, a, label);
  }
  ifGez(a: number, label: string): void {
    this.branch21t(0x3b, a, label);
  }
  ifGtz(a: number, label: string): void {
    this.branch21t(0x3c, a, label);
  }
  ifLez(a: number, label: string): void {
    this.branch21t(0x3d, a, label);
  }

  iget(dst: number, obj: number, fieldIdx: number): void {
    this.words.push(0x52 | (this.assert4(dst) << 8) | (this.assert4(obj) << 12));
    this.words.push(fieldIdx & 0xffff);
  }

  igetObject(dst: number, obj: number, fieldIdx: number): void {
    this.words.push(0x54 | (this.assert4(dst) << 8) | (this.assert4(obj) << 12));
    this.words.push(fieldIdx & 0xffff);
  }

  igetBoolean(dst: number, obj: number, fieldIdx: number): void {
    this.words.push(0x55 | (this.assert4(dst) << 8) | (this.assert4(obj) << 12));
    this.words.push(fieldIdx & 0xffff);
  }

  iput(src: number, obj: number, fieldIdx: number): void {
    this.words.push(0x59 | (this.assert4(src) << 8) | (this.assert4(obj) << 12));
    this.words.push(fieldIdx & 0xffff);
  }

  iputObject(src: number, obj: number, fieldIdx: number): void {
    this.words.push(0x5b | (this.assert4(src) << 8) | (this.assert4(obj) << 12));
    this.words.push(fieldIdx & 0xffff);
  }

  iputBoolean(src: number, obj: number, fieldIdx: number): void {
    this.words.push(0x5c | (this.assert4(src) << 8) | (this.assert4(obj) << 12));
    this.words.push(fieldIdx & 0xffff);
  }

  sget(dst: number, fieldIdx: number): void {
    this.words.push(0x60 | (this.assert8(dst) << 8));
    this.words.push(fieldIdx & 0xffff);
  }

  sgetObject(dst: number, fieldIdx: number): void {
    this.words.push(0x62 | (this.assert8(dst) << 8));
    this.words.push(fieldIdx & 0xffff);
  }

  invokeVirtual(methodIdx: number, args: number[]): void {
    this.emit35c(0x6e, methodIdx, args);
  }

  invokeSuper(methodIdx: number, args: number[]): void {
    this.emit35c(0x6f, methodIdx, args);
  }

  invokeDirect(methodIdx: number, args: number[]): void {
    this.emit35c(0x70, methodIdx, args);
  }

  invokeStatic(methodIdx: number, args: number[]): void {
    this.emit35c(0x71, methodIdx, args);
  }

  invokeInterface(methodIdx: number, args: number[]): void {
    this.emit35c(0x72, methodIdx, args);
  }

  addIntLit8(dst: number, src: number, imm8: number): void {
    if (imm8 < -128 || imm8 > 127) throw new Error(`add-int/lit8 imm out of range: ${imm8}`);
    this.words.push(0xd8 | (this.assert8(dst) << 8));
    this.words.push((this.assert8(src) & 0xff) | ((imm8 & 0xff) << 8));
  }

  addInt(dst: number, a: number, b: number): void {
    this.words.push(0x90 | (this.assert8(dst) << 8));
    this.words.push(this.assert8(a) | (this.assert8(b) << 8));
  }

  aputObject(val: number, arr: number, idx: number): void {
    // 0x4d = aput-object (0x4b is primitive int/float aput, which causes ART VerifyError on object arrays)
    this.words.push(0x4d | (this.assert8(val) << 8));
    this.words.push(this.assert8(arr) | (this.assert8(idx) << 8));
  }

  agetObject(dst: number, arr: number, idx: number): void {
    this.words.push(0x46 | (this.assert8(dst) << 8));
    this.words.push(this.assert8(arr) | (this.assert8(idx) << 8));
  }

  finalize(regs: number, ins: number, outs: number): DexCompiledCode {
    if (outs < this.maxOutArgs) {
      throw new Error(`Dalvik outs (${outs}) < max invoked args (${this.maxOutArgs})`);
    }
    for (const f of this.fixups) {
      const target = this.labels.get(f.label);
      if (target === undefined) {
        throw new Error(`Unresolved Dalvik branch label: ${f.label}`);
      }
      const delta = target - f.base;
      if (delta < -32768 || delta > 32767) {
        throw new Error(`Dalvik branch offset overflow for label ${f.label}: ${delta}`);
      }
      this.words[f.pos] = delta & 0xffff;
    }
    return {
      regs,
      ins,
      outs,
      insns: this.words,
      tries: this.tries.length > 0 ? this.tries : undefined,
    };
  }
}

function shortyFor(ret: string, params: string[]): string {
  const mapChar = (d: string) => (d.startsWith('L') || d.startsWith('[') ? 'L' : d);
  return mapChar(ret) + params.map(mapChar).join('');
}

export interface DexSymbolTables {
  strings: string[];
  types: string[];
  protos: Array<{
    shorty: string;
    ret: string;
    params: string[];
    retIdx: number;
    paramIdxs: number[];
    key: string;
  }>;
  fields: Array<DexFieldRef & { clsIdx: number; nameIdx: number; typeIdx: number }>;
  methods: Array<DexMethodRef & { clsIdx: number; nameIdx: number; protoIdx: number }>;
  S: (s: string) => number;
  T: (t: string) => number;
  P: (ret: string, params: string[]) => number;
  F: (cls: string, name: string, type: string) => number;
  M: (cls: string, name: string, params: string[], ret?: string) => number;
}

export function createDexSymbolTables(opts: {
  classes: Array<{
    descriptor: string;
    superDescriptor: string;
    interfaces?: string[];
    sourceFile: string;
    fields: DexClassFieldSpec[];
    methods: Array<{
      name: string;
      ret: string;
      params: string[];
      runtimeAnnotations?: string[];
    }>;
  }>;
  extraStrings?: string[];
  extraTypes?: string[];
  extraFields?: DexFieldRef[];
  extraMethods?: DexMethodRef[];
}): DexSymbolTables {
  const stringSet = new Set<string>(opts.extraStrings ?? []);
  const typeSet = new Set<string>(opts.extraTypes ?? []);
  const fieldMap = new Map<string, DexFieldRef>();
  const methodMap = new Map<string, DexMethodRef>();

  const addField = (f: DexFieldRef) => {
    const key = `${f.cls}->${f.name}:${f.type}`;
    if (!fieldMap.has(key)) fieldMap.set(key, f);
    stringSet.add(f.cls);
    stringSet.add(f.name);
    stringSet.add(f.type);
    typeSet.add(f.cls);
    typeSet.add(f.type);
  };

  const addMethod = (m: DexMethodRef) => {
    const key = `${m.cls}->${m.name}(${m.params.join(',')})${m.ret}`;
    if (!methodMap.has(key)) methodMap.set(key, m);
    stringSet.add(m.cls);
    stringSet.add(m.name);
    stringSet.add(m.ret);
    stringSet.add(shortyFor(m.ret, m.params));
    typeSet.add(m.cls);
    typeSet.add(m.ret);
    for (const p of m.params) {
      stringSet.add(p);
      typeSet.add(p);
    }
  };

  for (const t of opts.extraTypes ?? []) {
    stringSet.add(t);
  }
  for (const f of opts.extraFields ?? []) addField(f);
  for (const m of opts.extraMethods ?? []) addMethod(m);

  for (const cls of opts.classes) {
    stringSet.add(cls.descriptor);
    stringSet.add(cls.superDescriptor);
    if (cls.sourceFile) stringSet.add(cls.sourceFile);
    typeSet.add(cls.descriptor);
    typeSet.add(cls.superDescriptor);
    for (const iface of cls.interfaces ?? []) {
      stringSet.add(iface);
      typeSet.add(iface);
    }

    for (const f of cls.fields) {
      addField({ cls: cls.descriptor, name: f.name, type: f.type });
    }
    for (const m of cls.methods) {
      addMethod({ cls: cls.descriptor, name: m.name, ret: m.ret, params: m.params });
      for (const ann of m.runtimeAnnotations ?? []) {
        stringSet.add(ann);
        typeSet.add(ann);
      }
    }
  }

  // Ensure every type descriptor also has its string entry registered
  for (const t of typeSet) {
    stringSet.add(t);
  }

  // 1. Strictly sort string_ids in unsigned MUTF-8 byte order
  const strings = Array.from(stringSet).sort((a, b) =>
    Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'))
  );
  const S = (s: string): number => {
    const idx = strings.indexOf(s);
    if (idx === -1) throw new Error(`Missing DEX string: ${s}`);
    return idx;
  };

  // 2. Strictly sort type_ids by descriptor_idx
  const types = Array.from(typeSet).sort((a, b) => S(a) - S(b));
  const T = (t: string): number => {
    const idx = types.indexOf(t);
    if (idx === -1) throw new Error(`Missing DEX type: ${t}`);
    return idx;
  };

  // 3. Deduplicate & sort proto_ids by (return_type_idx, param type_idxs...)
  const protoMap = new Map<
    string,
    { shorty: string; ret: string; params: string[]; retIdx: number; paramIdxs: number[]; key: string }
  >();
  for (const m of methodMap.values()) {
    const key = `${m.ret}(${m.params.join(',')})`;
    if (!protoMap.has(key)) {
      protoMap.set(key, {
        shorty: shortyFor(m.ret, m.params),
        ret: m.ret,
        params: m.params,
        retIdx: T(m.ret),
        paramIdxs: m.params.map(T),
        key,
      });
    }
  }
  const protos = Array.from(protoMap.values()).sort((a, b) => {
    if (a.retIdx !== b.retIdx) return a.retIdx - b.retIdx;
    const minLen = Math.min(a.paramIdxs.length, b.paramIdxs.length);
    for (let i = 0; i < minLen; i++) {
      if (a.paramIdxs[i] !== b.paramIdxs[i]) return a.paramIdxs[i] - b.paramIdxs[i];
    }
    return a.paramIdxs.length - b.paramIdxs.length;
  });
  const P = (ret: string, params: string[]): number => {
    const idx = protos.findIndex((p) => p.key === `${ret}(${params.join(',')})`);
    if (idx === -1) throw new Error(`Missing DEX proto: (${params.join(',')})${ret}`);
    return idx;
  };

  // 4. Sort field_ids by (class_idx, name_idx, type_idx) per ART DexFileVerifier
  const fields = Array.from(fieldMap.values())
    .map((f) => ({
      ...f,
      clsIdx: T(f.cls),
      nameIdx: S(f.name),
      typeIdx: T(f.type),
    }))
    .sort((a, b) => a.clsIdx - b.clsIdx || a.nameIdx - b.nameIdx || a.typeIdx - b.typeIdx);
  const F = (cls: string, name: string, type: string): number => {
    const idx = fields.findIndex((f) => f.cls === cls && f.name === name && f.type === type);
    if (idx === -1) throw new Error(`Missing DEX field: ${cls}->${name}:${type}`);
    return idx;
  };

  // 5. Sort method_ids by (class_idx, name_idx, proto_idx) per ART DexFileVerifier
  const methods = Array.from(methodMap.values())
    .map((m) => ({
      ...m,
      clsIdx: T(m.cls),
      nameIdx: S(m.name),
      protoIdx: P(m.ret, m.params),
    }))
    .sort((a, b) => a.clsIdx - b.clsIdx || a.nameIdx - b.nameIdx || a.protoIdx - b.protoIdx);
  const M = (cls: string, name: string, params: string[], ret?: string): number => {
    const idx = methods.findIndex(
      (m) =>
        m.cls === cls &&
        m.name === name &&
        (ret === undefined || m.ret === ret) &&
        m.params.length === params.length &&
        m.params.every((p, i) => p === params[i])
    );
    if (idx === -1) throw new Error(`Missing DEX method: ${cls}->${name}(${params.join(',')})`);
    return idx;
  };

  return { strings, types, protos, fields, methods, S, T, P, F, M };
}

/**
 * Compiles one or more classes (including fields, methods, try/catch blocks, and
 * `VISIBILITY_RUNTIME` annotations such as `@android.webkit.JavascriptInterface`)
 * into a spec-compliant Dalvik DEX (v035) binary that satisfies ART `DexFileVerifier`.
 */
export function assembleMultiClassDex(opts: {
  classes: DexClassSpec[];
  extraStrings?: string[];
  extraTypes?: string[];
  extraFields?: DexFieldRef[];
  extraMethods?: DexMethodRef[];
  precomputedTables?: DexSymbolTables;
}): Buffer {
  const { strings, types, protos, fields, methods, S: sIdx, T: tIdx, F: fIdx, M: mIdx } =
    opts.precomputedTables ??
    createDexSymbolTables({
      classes: opts.classes.map((cls) => ({
        descriptor: cls.descriptor,
        superDescriptor: cls.superDescriptor,
        interfaces: cls.interfaces,
        sourceFile: cls.sourceFile,
        fields: cls.fields,
        methods: [...cls.directMethods, ...cls.virtualMethods],
      })),
      extraStrings: opts.extraStrings,
      extraTypes: opts.extraTypes,
      extraFields: opts.extraFields,
      extraMethods: opts.extraMethods,
    });

  const sortedClasses = opts.classes.slice().sort((a, b) => tIdx(a.descriptor) - tIdx(b.descriptor));

  // Fixed header + ID tables
  const headerSize = 0x70;
  const stringIdsOff = headerSize;
  const typeIdsOff = stringIdsOff + strings.length * 4;
  const protoIdsOff = typeIdsOff + types.length * 4;
  const fieldIdsOff = protoIdsOff + protos.length * 12;
  const methodIdsOff = fieldIdsOff + fields.length * 8;
  const classDefsOff = methodIdsOff + methods.length * 8;
  const dataOff = classDefsOff + sortedClasses.length * 32;

  const dataChunks: Buffer[] = [];
  let dataCursor = dataOff;
  const padData4 = () => {
    const pad = (4 - (dataCursor % 4)) % 4;
    if (pad > 0) {
      dataChunks.push(Buffer.alloc(pad, 0));
      dataCursor += pad;
    }
  };

  // Section A: TYPE_LIST (4-byte aligned): proto param lists + class interfaces lists
  const protoParamOffs = new Map<string, number>();
  const classInterfacesOffs = new Map<string, number>();
  let typeListCount = 0;
  let typeListFirstOff = 0;
  for (const p of protos) {
    if (p.paramIdxs.length === 0) {
      protoParamOffs.set(p.key, 0);
      continue;
    }
    padData4();
    if (typeListCount === 0) typeListFirstOff = dataCursor;
    protoParamOffs.set(p.key, dataCursor);
    const tlBuf = Buffer.alloc(4 + p.paramIdxs.length * 2);
    tlBuf.writeUInt32LE(p.paramIdxs.length, 0);
    for (let i = 0; i < p.paramIdxs.length; i++) {
      tlBuf.writeUInt16LE(p.paramIdxs[i], 4 + i * 2);
    }
    dataChunks.push(tlBuf);
    dataCursor += tlBuf.length;
    typeListCount++;
  }
  for (const cls of sortedClasses) {
    const ifaces = cls.interfaces ?? [];
    if (ifaces.length === 0) {
      classInterfacesOffs.set(cls.descriptor, 0);
      continue;
    }
    padData4();
    if (typeListCount === 0) typeListFirstOff = dataCursor;
    classInterfacesOffs.set(cls.descriptor, dataCursor);
    const tlBuf = Buffer.alloc(4 + ifaces.length * 2);
    tlBuf.writeUInt32LE(ifaces.length, 0);
    for (let i = 0; i < ifaces.length; i++) {
      tlBuf.writeUInt16LE(tIdx(ifaces[i]), 4 + i * 2);
    }
    dataChunks.push(tlBuf);
    dataCursor += tlBuf.length;
    typeListCount++;
  }

  // Section B: TYPE_CODE_ITEM (4-byte aligned per item)
  const buildCodeItemBuf = (code: DexCompiledCode): Buffer => {
    const tries = code.tries ?? [];
    const insnsByteLen = code.insns.length * 2;
    const needsPad2 = tries.length > 0 && (code.insns.length % 2) === 1;
    const headerLen = 16;

    let triesBuf = Buffer.alloc(0);
    if (tries.length > 0) {
      // Encode each try as catch-all handler; build handler list first to know offsets
      const handlerParts: Buffer[] = [encodeUleb128(tries.length)];
      const handlerOffs: number[] = [];
      let curHandlerOff = handlerParts[0].length;
      for (const t of tries) {
        handlerOffs.push(curHandlerOff);
        // sleb128(0) = 0 typed handlers, 1 catch-all address present -> uleb128(catchAllWord)
        const h = Buffer.concat([encodeSleb128(0), encodeUleb128(t.catchAllWord)]);
        handlerParts.push(h);
        curHandlerOff += h.length;
      }
      const handlersListBuf = Buffer.concat(handlerParts);
      const tryItemsBuf = Buffer.alloc(tries.length * 8);
      for (let i = 0; i < tries.length; i++) {
        const t = tries[i];
        const o = i * 8;
        tryItemsBuf.writeUInt32LE(t.startWord, o);
        tryItemsBuf.writeUInt16LE(t.endWord - t.startWord, o + 4);
        tryItemsBuf.writeUInt16LE(handlerOffs[i], o + 6);
      }
      triesBuf = Buffer.concat([tryItemsBuf, handlersListBuf]);
    }

    const totalLen = headerLen + insnsByteLen + (needsPad2 ? 2 : 0) + triesBuf.length;
    const buf = Buffer.alloc(totalLen);
    buf.writeUInt16LE(code.regs, 0);
    buf.writeUInt16LE(code.ins, 2);
    buf.writeUInt16LE(code.outs, 4);
    buf.writeUInt16LE(tries.length, 6);
    buf.writeUInt32LE(0, 8); // debug_info_off
    buf.writeUInt32LE(code.insns.length, 12);
    for (let i = 0; i < code.insns.length; i++) {
      buf.writeUInt16LE(code.insns[i] & 0xffff, 16 + i * 2);
    }
    if (triesBuf.length > 0) {
      triesBuf.copy(buf, headerLen + insnsByteLen + (needsPad2 ? 2 : 0));
    }
    return buf;
  };

  let codeCount = 0;
  let codeFirstOff = 0;
  const methodCodeOffs = new Map<string, number>();
  for (const cls of sortedClasses) {
    for (const m of [...cls.directMethods, ...cls.virtualMethods]) {
      padData4();
      if (codeCount === 0) codeFirstOff = dataCursor;
      const mKey = `${cls.descriptor}->${m.name}(${m.params.join(',')})${m.ret}`;
      methodCodeOffs.set(mKey, dataCursor);
      const codeBuf = buildCodeItemBuf(m.code);
      dataChunks.push(codeBuf);
      dataCursor += codeBuf.length;
      codeCount++;
    }
  }

  // Section C: TYPE_ANNOTATION_ITEM (unique VISIBILITY_RUNTIME annotations)
  const uniqueAnnotationTypes = new Set<string>();
  for (const cls of sortedClasses) {
    for (const m of [...cls.directMethods, ...cls.virtualMethods]) {
      for (const ann of m.runtimeAnnotations ?? []) {
        uniqueAnnotationTypes.add(ann);
      }
    }
  }
  const annotationItemOffs = new Map<string, number>();
  let annotationItemCount = 0;
  let annotationItemFirstOff = 0;
  for (const annDesc of Array.from(uniqueAnnotationTypes).sort()) {
    if (annotationItemCount === 0) annotationItemFirstOff = dataCursor;
    annotationItemOffs.set(annDesc, dataCursor);
    // VISIBILITY_RUNTIME = 0x01, type_idx = uleb128, size = uleb128(0)
    const annBuf = Buffer.concat([Buffer.from([0x01]), encodeUleb128(tIdx(annDesc)), Buffer.from([0x00])]);
    dataChunks.push(annBuf);
    dataCursor += annBuf.length;
    annotationItemCount++;
  }

  // Section D: TYPE_ANNOTATION_SET_ITEM (4-byte aligned)
  const annotationSetOffs = new Map<string, number>();
  let annotationSetCount = 0;
  let annotationSetFirstOff = 0;
  for (const cls of sortedClasses) {
    for (const m of [...cls.directMethods, ...cls.virtualMethods]) {
      const anns = (m.runtimeAnnotations ?? []).slice().sort((a, b) => tIdx(a) - tIdx(b));
      if (anns.length === 0) continue;
      const setKey = anns.join('|');
      if (annotationSetOffs.has(setKey)) continue;
      padData4();
      if (annotationSetCount === 0) annotationSetFirstOff = dataCursor;
      annotationSetOffs.set(setKey, dataCursor);
      const setBuf = Buffer.alloc(4 + anns.length * 4);
      setBuf.writeUInt32LE(anns.length, 0);
      for (let i = 0; i < anns.length; i++) {
        setBuf.writeUInt32LE(annotationItemOffs.get(anns[i])!, 4 + i * 4);
      }
      dataChunks.push(setBuf);
      dataCursor += setBuf.length;
      annotationSetCount++;
    }
  }

  // Section E: TYPE_ANNOTATIONS_DIRECTORY_ITEM (4-byte aligned)
  const classAnnotationDirOffs = new Map<string, number>();
  let annotationDirCount = 0;
  let annotationDirFirstOff = 0;
  for (const cls of sortedClasses) {
    const annotatedMethods: Array<{ methodIdx: number; setOff: number }> = [];
    for (const m of [...cls.directMethods, ...cls.virtualMethods]) {
      const anns = (m.runtimeAnnotations ?? []).slice().sort((a, b) => tIdx(a) - tIdx(b));
      if (anns.length === 0) continue;
      annotatedMethods.push({
        methodIdx: mIdx(cls.descriptor, m.name, m.params, m.ret),
        setOff: annotationSetOffs.get(anns.join('|'))!,
      });
    }
    if (annotatedMethods.length === 0) {
      classAnnotationDirOffs.set(cls.descriptor, 0);
      continue;
    }
    annotatedMethods.sort((a, b) => a.methodIdx - b.methodIdx);
    padData4();
    if (annotationDirCount === 0) annotationDirFirstOff = dataCursor;
    classAnnotationDirOffs.set(cls.descriptor, dataCursor);
    const dirBuf = Buffer.alloc(16 + annotatedMethods.length * 8);
    dirBuf.writeUInt32LE(0, 0); // class_annotations_off
    dirBuf.writeUInt32LE(0, 4); // fields_size
    dirBuf.writeUInt32LE(annotatedMethods.length, 8); // methods_size
    dirBuf.writeUInt32LE(0, 12); // parameters_size
    for (let i = 0; i < annotatedMethods.length; i++) {
      dirBuf.writeUInt32LE(annotatedMethods[i].methodIdx, 16 + i * 8);
      dirBuf.writeUInt32LE(annotatedMethods[i].setOff, 16 + i * 8 + 4);
    }
    dataChunks.push(dirBuf);
    dataCursor += dirBuf.length;
    annotationDirCount++;
  }

  // Section F: TYPE_CLASS_DATA_ITEM (delta-encoded sorted lists)
  const classDataOffs = new Map<string, number>();
  let classDataCount = 0;
  let classDataFirstOff = 0;
  for (const cls of sortedClasses) {
    if (classDataCount === 0) classDataFirstOff = dataCursor;
    classDataOffs.set(cls.descriptor, dataCursor);

    const instFields = cls.fields
      .map((f) => ({ idx: fIdx(cls.descriptor, f.name, f.type), accessFlags: f.accessFlags }))
      .sort((a, b) => a.idx - b.idx);
    const dirMethods = cls.directMethods
      .map((m) => ({
        idx: mIdx(cls.descriptor, m.name, m.params, m.ret),
        accessFlags: m.accessFlags,
        codeOff: methodCodeOffs.get(`${cls.descriptor}->${m.name}(${m.params.join(',')})${m.ret}`)!,
      }))
      .sort((a, b) => a.idx - b.idx);
    const virtMethods = cls.virtualMethods
      .map((m) => ({
        idx: mIdx(cls.descriptor, m.name, m.params, m.ret),
        accessFlags: m.accessFlags,
        codeOff: methodCodeOffs.get(`${cls.descriptor}->${m.name}(${m.params.join(',')})${m.ret}`)!,
      }))
      .sort((a, b) => a.idx - b.idx);

    const parts: Buffer[] = [
      encodeUleb128(0), // static_fields_size
      encodeUleb128(instFields.length),
      encodeUleb128(dirMethods.length),
      encodeUleb128(virtMethods.length),
    ];

    let prevField = 0;
    for (const f of instFields) {
      parts.push(encodeUleb128(f.idx - prevField), encodeUleb128(f.accessFlags));
      prevField = f.idx;
    }

    let prevDir = 0;
    for (const m of dirMethods) {
      parts.push(encodeUleb128(m.idx - prevDir), encodeUleb128(m.accessFlags), encodeUleb128(m.codeOff));
      prevDir = m.idx;
    }

    let prevVirt = 0;
    for (const m of virtMethods) {
      parts.push(encodeUleb128(m.idx - prevVirt), encodeUleb128(m.accessFlags), encodeUleb128(m.codeOff));
      prevVirt = m.idx;
    }

    const cDataBuf = Buffer.concat(parts);
    dataChunks.push(cDataBuf);
    dataCursor += cDataBuf.length;
    classDataCount++;
  }

  // Section G: TYPE_STRING_DATA_ITEM
  const stringDataOffs: number[] = [];
  const stringDataFirstOff = dataCursor;
  for (const s of strings) {
    stringDataOffs.push(dataCursor);
    const mutf8 = Buffer.from(s, 'utf8');
    const entry = Buffer.concat([encodeUleb128(s.length), mutf8, Buffer.from([0x00])]);
    dataChunks.push(entry);
    dataCursor += entry.length;
  }

  // Section H: TYPE_MAP_LIST (4-byte aligned, strictly ascending file offsets)
  padData4();
  const mapOff = dataCursor;
  const mapItems: Array<{ type: number; count: number; off: number }> = [
    { type: 0x0000, count: 1, off: 0 }, // TYPE_HEADER_ITEM
    { type: 0x0001, count: strings.length, off: stringIdsOff }, // TYPE_STRING_ID_ITEM
    { type: 0x0002, count: types.length, off: typeIdsOff }, // TYPE_TYPE_ID_ITEM
    { type: 0x0003, count: protos.length, off: protoIdsOff }, // TYPE_PROTO_ID_ITEM
    ...(fields.length > 0 ? [{ type: 0x0004, count: fields.length, off: fieldIdsOff }] : []), // TYPE_FIELD_ID_ITEM
    { type: 0x0005, count: methods.length, off: methodIdsOff }, // TYPE_METHOD_ID_ITEM
    { type: 0x0006, count: sortedClasses.length, off: classDefsOff }, // TYPE_CLASS_DEF_ITEM
    ...(typeListCount > 0 ? [{ type: 0x1001, count: typeListCount, off: typeListFirstOff }] : []),
    ...(codeCount > 0 ? [{ type: 0x2001, count: codeCount, off: codeFirstOff }] : []),
    ...(annotationItemCount > 0 ? [{ type: 0x2004, count: annotationItemCount, off: annotationItemFirstOff }] : []),
    ...(annotationSetCount > 0 ? [{ type: 0x1003, count: annotationSetCount, off: annotationSetFirstOff }] : []),
    ...(annotationDirCount > 0 ? [{ type: 0x2006, count: annotationDirCount, off: annotationDirFirstOff }] : []),
    ...(classDataCount > 0 ? [{ type: 0x2000, count: classDataCount, off: classDataFirstOff }] : []),
    { type: 0x2002, count: strings.length, off: stringDataFirstOff },
    { type: 0x1000, count: 1, off: mapOff },
  ];

  const mapBuf = Buffer.alloc(4 + mapItems.length * 12);
  mapBuf.writeUInt32LE(mapItems.length, 0);
  for (let i = 0; i < mapItems.length; i++) {
    const off = 4 + i * 12;
    mapBuf.writeUInt16LE(mapItems[i].type, off);
    mapBuf.writeUInt16LE(0, off + 2);
    mapBuf.writeUInt32LE(mapItems[i].count, off + 4);
    mapBuf.writeUInt32LE(mapItems[i].off, off + 8);
  }
  dataChunks.push(mapBuf);
  dataCursor += mapBuf.length;

  const fileSize = dataCursor;
  const dataSize = fileSize - dataOff;
  const out = Buffer.alloc(fileSize);

  // Header
  Buffer.from('dex\n035\0', 'ascii').copy(out, 0);
  out.writeUInt32LE(fileSize, 32);
  out.writeUInt32LE(headerSize, 36);
  out.writeUInt32LE(0x12345678, 40);
  out.writeUInt32LE(0, 44);
  out.writeUInt32LE(0, 48);
  out.writeUInt32LE(mapOff, 52);
  out.writeUInt32LE(strings.length, 56);
  out.writeUInt32LE(stringIdsOff, 60);
  out.writeUInt32LE(types.length, 64);
  out.writeUInt32LE(typeIdsOff, 68);
  out.writeUInt32LE(protos.length, 72);
  out.writeUInt32LE(protoIdsOff, 76);
  out.writeUInt32LE(fields.length, 80);
  out.writeUInt32LE(fields.length > 0 ? fieldIdsOff : 0, 84);
  out.writeUInt32LE(methods.length, 88);
  out.writeUInt32LE(methodIdsOff, 92);
  out.writeUInt32LE(sortedClasses.length, 96);
  out.writeUInt32LE(classDefsOff, 100);
  out.writeUInt32LE(dataSize, 104);
  out.writeUInt32LE(dataOff, 108);

  for (let i = 0; i < stringDataOffs.length; i++) {
    out.writeUInt32LE(stringDataOffs[i], stringIdsOff + i * 4);
  }
  for (let i = 0; i < types.length; i++) {
    out.writeUInt32LE(sIdx(types[i]), typeIdsOff + i * 4);
  }
  for (let i = 0; i < protos.length; i++) {
    const p = protos[i];
    const off = protoIdsOff + i * 12;
    out.writeUInt32LE(sIdx(p.shorty), off);
    out.writeUInt32LE(p.retIdx, off + 4);
    out.writeUInt32LE(protoParamOffs.get(p.key) ?? 0, off + 8);
  }
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    const off = fieldIdsOff + i * 8;
    out.writeUInt16LE(f.clsIdx, off);
    out.writeUInt16LE(f.typeIdx, off + 2);
    out.writeUInt32LE(f.nameIdx, off + 4);
  }
  for (let i = 0; i < methods.length; i++) {
    const m = methods[i];
    const off = methodIdsOff + i * 8;
    out.writeUInt16LE(m.clsIdx, off);
    out.writeUInt16LE(m.protoIdx, off + 2);
    out.writeUInt32LE(m.nameIdx, off + 4);
  }
  for (let i = 0; i < sortedClasses.length; i++) {
    const cls = sortedClasses[i];
    const off = classDefsOff + i * 32;
    out.writeUInt32LE(tIdx(cls.descriptor), off);
    out.writeUInt32LE(cls.accessFlags, off + 4);
    out.writeUInt32LE(tIdx(cls.superDescriptor), off + 8);
    out.writeUInt32LE(classInterfacesOffs.get(cls.descriptor) ?? 0, off + 12); // interfaces_off
    out.writeUInt32LE(cls.sourceFile ? sIdx(cls.sourceFile) : 0xffffffff, off + 16);
    out.writeUInt32LE(classAnnotationDirOffs.get(cls.descriptor) ?? 0, off + 20);
    out.writeUInt32LE(classDataOffs.get(cls.descriptor) ?? 0, off + 24);
    out.writeUInt32LE(0, off + 28); // static_values_off
  }

  Buffer.concat(dataChunks).copy(out, dataOff);

  const sha1 = crypto.createHash('sha1').update(out.subarray(32)).digest();
  sha1.copy(out, 12);
  out.writeUInt32LE(adler32(out.subarray(12)), 8);

  return out;
}

/**
 * Builds the complete two-class Dalvik DEX containing:
 *  - `MainActivity` (WebView shell + `addJavascriptInterface(new UsbMassStorageBridge(this), "PlatyPiUsb")`)
 *  - `UsbMassStorageBridge` (native Android `UsbManager` mass-storage discovery, permission, & Bulk-Only SCSI transfer bridge)
 */
export function buildPlatyPiUsbDex(targetUrl: string, packageId = 'app.platypi.companion'): Buffer {
  const pkgPath = packageId.replace(/\./g, '/');
  const activityDesc = `L${pkgPath}/MainActivity;`;
  const bridgeDesc = `L${pkgPath}/UsbMassStorageBridge;`;
  const crashHandlerDesc = `L${pkgPath}/PlatyPiCrashHandler;`;
  const chromeClientDesc = `L${pkgPath}/PlatyPiWebChromeClient;`;
  const webViewClientDesc = `L${pkgPath}/PlatyPiWebViewClient;`;
  const permissionAction = `${packageId}.USB_PERMISSION`;
  const safeModeUrl = targetUrl.includes('?') ? `${targetUrl}&safeMode=1` : `${targetUrl}?safeMode=1`;

  // Pre-collect EVERY string, type, field, and method referenced by instructions so indices resolve in a single pass
  const extraStrings = [
    targetUrl,
    safeModeUrl,
    'PlatyPi',
    'PlatyPiWeb',
    'PlatyPiUsb',
    'usb',
    permissionAction,
    'UsbManagerMassStorage',
    'USB_CLASS_MASS_STORAGE_BBB_SCSI',
    'module',
    'interfaceName',
    'protocol',
    'usbServiceAvailable',
    'sdkInt',
    'connected',
    'deviceId',
    'ok',
    'devices',
    'deviceName',
    'vendorId',
    'productId',
    'productName',
    'manufacturerName',
    'hasPermission',
    'massStorage',
    'interfaceId',
    'interfaceClass',
    'interfaceSubclass',
    'interfaceProtocol',
    'inEndpoint',
    'outEndpoint',
    'maxPacketSize',
    'granted',
    'requested',
    'error',
    'USB operation failed',
    '{"ok":false,"error":"USB error"}',
    'UsbManager unavailable',
    'USB device not found',
    'USB permission not granted yet',
    'No USB Mass Storage (Bulk-Only Transport) interface found on device',
    'UsbManager.openDevice returned null',
    'UsbDeviceConnection.claimInterface failed',
    'No open USB Mass Storage device',
    'CBW bulkTransfer failed',
    'cbwSent',
    'dataTransferred',
    'cswRead',
    'dataBase64',
    'cswBase64',
    'FATAL uncaught Java exception',
    'platypi_last_crash.txt',
    'platypi_booting.flag',
    'Unknown crash',
    'UTF-8',
    'MainActivity.onCreate start',
    'Previous boot interrupted - enabling Software Safe Mode',
    'WebView configured with LAYER_TYPE_SOFTWARE',
    'WebView created and attached',
    'WebView initialization failed',
    'UsbMassStorageBridge attached',
    'UsbMassStorageBridge failed',
    'WebView loadUrl invoked',
    'WebView loadUrl failed',
    'Recovering WebView in LAYER_TYPE_SOFTWARE mode',
    'WebView onPageFinished',
    'WebView renderer process gone',
    'PlatyPi WebView renderer stopped. Tap Back or reopen to retry.',
    'Android',
    'Download',
    'Download/',
    '_display_name',
    'mime_type',
    'relative_path',
    'storage',
    'mediastore',
    'public-file',
    'app-private',
    'platypi-download.bin',
    'application/octet-stream',
    'path',
    'bytes',
    'filename',
    'No active save file',
    'Failed to write file chunks to phone storage',
    'Unable to create file in phone Downloads directory',
    'Choose Image or File',
    'android.intent.action.GET_CONTENT',
    'android.intent.category.OPENABLE',
    '*/*',
    '',
  ];

  const extraTypes = [
    crashHandlerDesc,
    chromeClientDesc,
    webViewClientDesc,
    'Ljava/lang/Thread;',
    'Ljava/lang/Thread$UncaughtExceptionHandler;',
    'Landroid/util/Log;',
    'Ljava/lang/CharSequence;',
    'Landroid/view/ViewParent;',
    'Landroid/view/ViewGroup;',
    'Landroid/graphics/Paint;',
    'Landroid/webkit/ConsoleMessage;',
    'Landroid/webkit/WebResourceRequest;',
    'Landroid/webkit/WebResourceError;',
    'Landroid/webkit/JavascriptInterface;',
    'Landroid/webkit/RenderProcessGoneDetail;',
    'Landroid/webkit/ValueCallback;',
    'Landroid/webkit/WebChromeClient$FileChooserParams;',
    'Landroid/content/Intent;',
    'Landroid/content/ContentResolver;',
    'Landroid/content/ContentValues;',
    'Landroid/provider/MediaStore$Downloads;',
    'Landroid/net/Uri;',
    '[Landroid/net/Uri;',
    '[Ljava/lang/String;',
    'Landroid/os/Environment;',
    'Ljava/io/File;',
    'Ljava/io/OutputStream;',
    'Ljava/io/FileOutputStream;',
    'Landroid/media/MediaScannerConnection;',
    'Landroid/media/MediaScannerConnection$OnScanCompletedListener;',
    '[B',
  ];

  const extraFields: DexFieldRef[] = [
    { cls: 'Landroid/os/Build$VERSION;', name: 'SDK_INT', type: 'I' },
    { cls: 'Landroid/provider/MediaStore$Downloads;', name: 'EXTERNAL_CONTENT_URI', type: 'Landroid/net/Uri;' },
    { cls: activityDesc, name: 'filePathCallback', type: 'Landroid/webkit/ValueCallback;' },
    { cls: activityDesc, name: 'webView', type: 'Landroid/webkit/WebView;' },
    { cls: activityDesc, name: 'safeModeBoot', type: 'Z' },
    { cls: crashHandlerDesc, name: 'ctx', type: 'Landroid/content/Context;' },
    { cls: crashHandlerDesc, name: 'prev', type: 'Ljava/lang/Thread$UncaughtExceptionHandler;' },
    { cls: chromeClientDesc, name: 'activity', type: activityDesc },
    { cls: webViewClientDesc, name: 'activity', type: activityDesc },
    { cls: webViewClientDesc, name: 'fallbackUrl', type: 'Ljava/lang/String;' },
    { cls: webViewClientDesc, name: 'renderRetryCount', type: 'I' },
    { cls: bridgeDesc, name: 'ctx', type: 'Landroid/content/Context;' },
    { cls: bridgeDesc, name: 'usbManager', type: 'Landroid/hardware/usb/UsbManager;' },
    { cls: bridgeDesc, name: 'conn', type: 'Landroid/hardware/usb/UsbDeviceConnection;' },
    { cls: bridgeDesc, name: 'iface', type: 'Landroid/hardware/usb/UsbInterface;' },
    { cls: bridgeDesc, name: 'inEp', type: 'Landroid/hardware/usb/UsbEndpoint;' },
    { cls: bridgeDesc, name: 'outEp', type: 'Landroid/hardware/usb/UsbEndpoint;' },
    { cls: bridgeDesc, name: 'activeDeviceId', type: 'I' },
    { cls: bridgeDesc, name: 'activeSaveOs', type: 'Ljava/io/OutputStream;' },
    { cls: bridgeDesc, name: 'activeSaveFile', type: 'Ljava/io/File;' },
    { cls: bridgeDesc, name: 'activeSavePath', type: 'Ljava/lang/String;' },
    { cls: bridgeDesc, name: 'activeSaveBytes', type: 'I' },
  ];

  const extraMethods: DexMethodRef[] = [
    { cls: 'Ljava/lang/Object;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Ljava/lang/Throwable;', name: 'getMessage', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Ljava/lang/String;', name: 'length', ret: 'I', params: [] },
    { cls: 'Landroid/app/Activity;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Landroid/app/Activity;', name: 'onCreate', ret: 'V', params: ['Landroid/os/Bundle;'] },
    { cls: 'Landroid/app/Activity;', name: 'setContentView', ret: 'V', params: ['Landroid/view/View;'] },
    { cls: 'Landroid/content/Context;', name: 'getSystemService', ret: 'Ljava/lang/Object;', params: ['Ljava/lang/String;'] },
    { cls: 'Landroid/content/Context;', name: 'getPackageName', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Landroid/content/Intent;', name: '<init>', ret: 'V', params: ['Ljava/lang/String;'] },
    { cls: 'Landroid/content/Intent;', name: 'setPackage', ret: 'Landroid/content/Intent;', params: ['Ljava/lang/String;'] },
    {
      cls: 'Landroid/app/PendingIntent;',
      name: 'getBroadcast',
      ret: 'Landroid/app/PendingIntent;',
      params: ['Landroid/content/Context;', 'I', 'Landroid/content/Intent;', 'I'],
    },
    { cls: 'Landroid/hardware/usb/UsbManager;', name: 'getDeviceList', ret: 'Ljava/util/HashMap;', params: [] },
    { cls: 'Landroid/hardware/usb/UsbManager;', name: 'hasPermission', ret: 'Z', params: ['Landroid/hardware/usb/UsbDevice;'] },
    {
      cls: 'Landroid/hardware/usb/UsbManager;',
      name: 'requestPermission',
      ret: 'V',
      params: ['Landroid/hardware/usb/UsbDevice;', 'Landroid/app/PendingIntent;'],
    },
    {
      cls: 'Landroid/hardware/usb/UsbManager;',
      name: 'openDevice',
      ret: 'Landroid/hardware/usb/UsbDeviceConnection;',
      params: ['Landroid/hardware/usb/UsbDevice;'],
    },
    { cls: 'Landroid/hardware/usb/UsbDevice;', name: 'getDeviceId', ret: 'I', params: [] },
    { cls: 'Landroid/hardware/usb/UsbDevice;', name: 'getVendorId', ret: 'I', params: [] },
    { cls: 'Landroid/hardware/usb/UsbDevice;', name: 'getProductId', ret: 'I', params: [] },
    { cls: 'Landroid/hardware/usb/UsbDevice;', name: 'getDeviceName', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Landroid/hardware/usb/UsbDevice;', name: 'getProductName', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Landroid/hardware/usb/UsbDevice;', name: 'getManufacturerName', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Landroid/hardware/usb/UsbDevice;', name: 'getInterfaceCount', ret: 'I', params: [] },
    { cls: 'Landroid/hardware/usb/UsbDevice;', name: 'getInterface', ret: 'Landroid/hardware/usb/UsbInterface;', params: ['I'] },
    { cls: 'Landroid/hardware/usb/UsbInterface;', name: 'getId', ret: 'I', params: [] },
    { cls: 'Landroid/hardware/usb/UsbInterface;', name: 'getInterfaceClass', ret: 'I', params: [] },
    { cls: 'Landroid/hardware/usb/UsbInterface;', name: 'getInterfaceSubclass', ret: 'I', params: [] },
    { cls: 'Landroid/hardware/usb/UsbInterface;', name: 'getInterfaceProtocol', ret: 'I', params: [] },
    { cls: 'Landroid/hardware/usb/UsbInterface;', name: 'getEndpointCount', ret: 'I', params: [] },
    { cls: 'Landroid/hardware/usb/UsbInterface;', name: 'getEndpoint', ret: 'Landroid/hardware/usb/UsbEndpoint;', params: ['I'] },
    { cls: 'Landroid/hardware/usb/UsbEndpoint;', name: 'getAddress', ret: 'I', params: [] },
    { cls: 'Landroid/hardware/usb/UsbEndpoint;', name: 'getDirection', ret: 'I', params: [] },
    { cls: 'Landroid/hardware/usb/UsbEndpoint;', name: 'getType', ret: 'I', params: [] },
    { cls: 'Landroid/hardware/usb/UsbEndpoint;', name: 'getMaxPacketSize', ret: 'I', params: [] },
    {
      cls: 'Landroid/hardware/usb/UsbDeviceConnection;',
      name: 'claimInterface',
      ret: 'Z',
      params: ['Landroid/hardware/usb/UsbInterface;', 'Z'],
    },
    {
      cls: 'Landroid/hardware/usb/UsbDeviceConnection;',
      name: 'releaseInterface',
      ret: 'Z',
      params: ['Landroid/hardware/usb/UsbInterface;'],
    },
    {
      cls: 'Landroid/hardware/usb/UsbDeviceConnection;',
      name: 'bulkTransfer',
      ret: 'I',
      params: ['Landroid/hardware/usb/UsbEndpoint;', '[B', 'I', 'I'],
    },
    { cls: 'Landroid/hardware/usb/UsbDeviceConnection;', name: 'close', ret: 'V', params: [] },
    { cls: 'Landroid/util/Base64;', name: 'decode', ret: '[B', params: ['Ljava/lang/String;', 'I'] },
    { cls: 'Landroid/util/Base64;', name: 'encodeToString', ret: 'Ljava/lang/String;', params: ['[B', 'I', 'I', 'I'] },
    { cls: 'Ljava/util/HashMap;', name: 'values', ret: 'Ljava/util/Collection;', params: [] },
    { cls: 'Ljava/util/Collection;', name: 'iterator', ret: 'Ljava/util/Iterator;', params: [] },
    { cls: 'Ljava/util/Iterator;', name: 'hasNext', ret: 'Z', params: [] },
    { cls: 'Ljava/util/Iterator;', name: 'next', ret: 'Ljava/lang/Object;', params: [] },
    { cls: 'Lorg/json/JSONObject;', name: '<init>', ret: 'V', params: [] },
    {
      cls: 'Lorg/json/JSONObject;',
      name: 'put',
      ret: 'Lorg/json/JSONObject;',
      params: ['Ljava/lang/String;', 'Ljava/lang/Object;'],
    },
    {
      cls: 'Lorg/json/JSONObject;',
      name: 'put',
      ret: 'Lorg/json/JSONObject;',
      params: ['Ljava/lang/String;', 'I'],
    },
    {
      cls: 'Lorg/json/JSONObject;',
      name: 'put',
      ret: 'Lorg/json/JSONObject;',
      params: ['Ljava/lang/String;', 'Z'],
    },
    { cls: 'Lorg/json/JSONObject;', name: 'toString', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Lorg/json/JSONArray;', name: '<init>', ret: 'V', params: [] },
    {
      cls: 'Lorg/json/JSONArray;',
      name: 'put',
      ret: 'Lorg/json/JSONArray;',
      params: ['Ljava/lang/Object;'],
    },
    { cls: 'Lorg/json/JSONArray;', name: 'toString', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Landroid/view/View;', name: 'setBackgroundColor', ret: 'V', params: ['I'] },
    { cls: 'Landroid/view/View;', name: 'setPadding', ret: 'V', params: ['I', 'I', 'I', 'I'] },
    { cls: 'Landroid/view/View;', name: 'requestFocus', ret: 'Z', params: [] },
    { cls: 'Landroid/widget/TextView;', name: '<init>', ret: 'V', params: ['Landroid/content/Context;'] },
    { cls: 'Landroid/widget/TextView;', name: 'setText', ret: 'V', params: ['Ljava/lang/CharSequence;'] },
    { cls: 'Landroid/widget/TextView;', name: 'setTextColor', ret: 'V', params: ['I'] },
    { cls: 'Landroid/webkit/WebChromeClient;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setAllowContentAccess', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setAllowFileAccess', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setAllowFileAccessFromFileURLs', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setAllowUniversalAccessFromFileURLs', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setDatabaseEnabled', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setDomStorageEnabled', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setJavaScriptEnabled', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setLoadWithOverviewMode', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setLoadsImagesAutomatically', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setMixedContentMode', ret: 'V', params: ['I'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setUseWideViewPort', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebView;', name: '<init>', ret: 'V', params: ['Landroid/content/Context;'] },
    {
      cls: 'Landroid/webkit/WebView;',
      name: 'addJavascriptInterface',
      ret: 'V',
      params: ['Ljava/lang/Object;', 'Ljava/lang/String;'],
    },
    { cls: 'Landroid/webkit/WebView;', name: 'destroy', ret: 'V', params: [] },
    { cls: 'Landroid/webkit/WebView;', name: 'getSettings', ret: 'Landroid/webkit/WebSettings;', params: [] },
    { cls: 'Landroid/webkit/WebView;', name: 'loadUrl', ret: 'V', params: ['Ljava/lang/String;'] },
    { cls: 'Landroid/webkit/WebView;', name: 'setWebChromeClient', ret: 'V', params: ['Landroid/webkit/WebChromeClient;'] },
    { cls: 'Landroid/webkit/WebView;', name: 'setWebViewClient', ret: 'V', params: ['Landroid/webkit/WebViewClient;'] },
    { cls: 'Landroid/webkit/WebViewClient;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Ljava/lang/Throwable;', name: 'toString', ret: 'Ljava/lang/String;', params: [] },
    // Bridge self-methods also called internally
    { cls: bridgeDesc, name: '<init>', ret: 'V', params: ['Landroid/content/Context;'] },
    { cls: bridgeDesc, name: 'errJson', ret: 'Ljava/lang/String;', params: ['Ljava/lang/String;'] },
    { cls: bridgeDesc, name: 'findUsbDevice', ret: 'Landroid/hardware/usb/UsbDevice;', params: ['I'] },
    {
      cls: bridgeDesc,
      name: 'findMassStorageInterface',
      ret: 'Landroid/hardware/usb/UsbInterface;',
      params: ['Landroid/hardware/usb/UsbDevice;'],
    },
    { cls: bridgeDesc, name: 'closeDevice', ret: 'Ljava/lang/String;', params: [] },
    { cls: bridgeDesc, name: 'getModuleInfo', ret: 'Ljava/lang/String;', params: [] },
    { cls: bridgeDesc, name: 'listMassStorageDevices', ret: 'Ljava/lang/String;', params: [] },
    { cls: bridgeDesc, name: 'openDevice', ret: 'Ljava/lang/String;', params: ['I'] },
    { cls: bridgeDesc, name: 'requestDevicePermission', ret: 'Ljava/lang/String;', params: ['I'] },
    {
      cls: bridgeDesc,
      name: 'scsiBbbExchange',
      ret: 'Ljava/lang/String;',
      params: ['Ljava/lang/String;', 'Ljava/lang/String;', 'I', 'I'],
    },
    { cls: activityDesc, name: '<init>', ret: 'V', params: [] },
    { cls: activityDesc, name: 'onCreate', ret: 'V', params: ['Landroid/os/Bundle;'] },
    {
      cls: 'Landroid/app/Activity;',
      name: 'onActivityResult',
      ret: 'V',
      params: ['I', 'I', 'Landroid/content/Intent;'],
    },
    {
      cls: 'Landroid/app/Activity;',
      name: 'startActivityForResult',
      ret: 'V',
      params: ['Landroid/content/Intent;', 'I'],
    },
    {
      cls: 'Landroid/content/Intent;',
      name: 'addCategory',
      ret: 'Landroid/content/Intent;',
      params: ['Ljava/lang/String;'],
    },
    {
      cls: 'Landroid/content/Intent;',
      name: 'setType',
      ret: 'Landroid/content/Intent;',
      params: ['Ljava/lang/String;'],
    },
    {
      cls: 'Landroid/content/Intent;',
      name: 'createChooser',
      ret: 'Landroid/content/Intent;',
      params: ['Landroid/content/Intent;', 'Ljava/lang/CharSequence;'],
    },
    {
      cls: 'Landroid/content/Intent;',
      name: 'getData',
      ret: 'Landroid/net/Uri;',
      params: [],
    },
    {
      cls: 'Landroid/webkit/ValueCallback;',
      name: 'onReceiveValue',
      ret: 'V',
      params: ['Ljava/lang/Object;'],
    },
    {
      cls: 'Landroid/os/Environment;',
      name: 'getExternalStoragePublicDirectory',
      ret: 'Ljava/io/File;',
      params: ['Ljava/lang/String;'],
    },
    {
      cls: 'Landroid/content/Context;',
      name: 'getExternalFilesDir',
      ret: 'Ljava/io/File;',
      params: ['Ljava/lang/String;'],
    },
    {
      cls: 'Landroid/content/Context;',
      name: 'getContentResolver',
      ret: 'Landroid/content/ContentResolver;',
      params: [],
    },
    {
      cls: 'Landroid/content/ContentValues;',
      name: '<init>',
      ret: 'V',
      params: [],
    },
    {
      cls: 'Landroid/content/ContentValues;',
      name: 'put',
      ret: 'V',
      params: ['Ljava/lang/String;', 'Ljava/lang/String;'],
    },
    {
      cls: 'Landroid/content/ContentResolver;',
      name: 'insert',
      ret: 'Landroid/net/Uri;',
      params: ['Landroid/net/Uri;', 'Landroid/content/ContentValues;'],
    },
    {
      cls: 'Landroid/content/ContentResolver;',
      name: 'openOutputStream',
      ret: 'Ljava/io/OutputStream;',
      params: ['Landroid/net/Uri;'],
    },
    {
      cls: 'Ljava/lang/String;',
      name: 'concat',
      ret: 'Ljava/lang/String;',
      params: ['Ljava/lang/String;'],
    },
    { cls: 'Ljava/io/File;', name: 'mkdirs', ret: 'Z', params: [] },
    {
      cls: 'Ljava/io/File;',
      name: '<init>',
      ret: 'V',
      params: ['Ljava/lang/String;'],
    },
    {
      cls: 'Ljava/io/File;',
      name: 'getName',
      ret: 'Ljava/lang/String;',
      params: [],
    },
    {
      cls: 'Ljava/io/File;',
      name: '<init>',
      ret: 'V',
      params: ['Ljava/io/File;', 'Ljava/lang/String;'],
    },
    {
      cls: 'Ljava/io/File;',
      name: 'getAbsolutePath',
      ret: 'Ljava/lang/String;',
      params: [],
    },
    {
      cls: 'Ljava/io/OutputStream;',
      name: 'write',
      ret: 'V',
      params: ['[B'],
    },
    { cls: 'Ljava/io/OutputStream;', name: 'flush', ret: 'V', params: [] },
    { cls: 'Ljava/io/OutputStream;', name: 'close', ret: 'V', params: [] },
    {
      cls: 'Ljava/io/FileOutputStream;',
      name: '<init>',
      ret: 'V',
      params: ['Ljava/io/File;'],
    },
    {
      cls: 'Ljava/io/FileOutputStream;',
      name: 'write',
      ret: 'V',
      params: ['[B'],
    },
    { cls: 'Ljava/io/FileOutputStream;', name: 'flush', ret: 'V', params: [] },
    { cls: 'Ljava/io/FileOutputStream;', name: 'close', ret: 'V', params: [] },
    {
      cls: 'Landroid/media/MediaScannerConnection;',
      name: 'scanFile',
      ret: 'V',
      params: [
        'Landroid/content/Context;',
        '[Ljava/lang/String;',
        '[Ljava/lang/String;',
        'Landroid/media/MediaScannerConnection$OnScanCompletedListener;',
      ],
    },
    {
      cls: chromeClientDesc,
      name: '<init>',
      ret: 'V',
      params: [activityDesc],
    },
    {
      cls: chromeClientDesc,
      name: 'onShowFileChooser',
      ret: 'Z',
      params: [
        'Landroid/webkit/WebView;',
        'Landroid/webkit/ValueCallback;',
        'Landroid/webkit/WebChromeClient$FileChooserParams;',
      ],
    },
    {
      cls: webViewClientDesc,
      name: '<init>',
      ret: 'V',
      params: [activityDesc, 'Ljava/lang/String;'],
    },
    {
      cls: webViewClientDesc,
      name: 'onRenderProcessGone',
      ret: 'Z',
      params: ['Landroid/webkit/WebView;', 'Landroid/webkit/RenderProcessGoneDetail;'],
    },
    {
      cls: activityDesc,
      name: 'showFileChooser',
      ret: 'Z',
      params: ['Landroid/webkit/ValueCallback;'],
    },
    {
      cls: activityDesc,
      name: 'onActivityResult',
      ret: 'V',
      params: ['I', 'I', 'Landroid/content/Intent;'],
    },
    {
      cls: bridgeDesc,
      name: 'saveToDownloads',
      ret: 'Ljava/lang/String;',
      params: ['Ljava/lang/String;', 'Ljava/lang/String;', 'Ljava/lang/String;'],
    },
    {
      cls: bridgeDesc,
      name: 'beginFileSave',
      ret: 'Ljava/lang/String;',
      params: ['Ljava/lang/String;', 'Ljava/lang/String;'],
    },
    {
      cls: bridgeDesc,
      name: 'appendFileChunk',
      ret: 'Ljava/lang/String;',
      params: ['Ljava/lang/String;'],
    },
    {
      cls: bridgeDesc,
      name: 'finishFileSave',
      ret: 'Ljava/lang/String;',
      params: [],
    },
    { cls: 'Landroid/util/Log;', name: 'i', ret: 'I', params: ['Ljava/lang/String;', 'Ljava/lang/String;'] },
    { cls: 'Landroid/util/Log;', name: 'w', ret: 'I', params: ['Ljava/lang/String;', 'Ljava/lang/String;'] },
    { cls: 'Landroid/util/Log;', name: 'e', ret: 'I', params: ['Ljava/lang/String;', 'Ljava/lang/String;'] },
    {
      cls: 'Landroid/util/Log;',
      name: 'e',
      ret: 'I',
      params: ['Ljava/lang/String;', 'Ljava/lang/String;', 'Ljava/lang/Throwable;'],
    },
    { cls: 'Landroid/util/Log;', name: 'getStackTraceString', ret: 'Ljava/lang/String;', params: ['Ljava/lang/Throwable;'] },
    {
      cls: 'Ljava/lang/Thread;',
      name: 'getDefaultUncaughtExceptionHandler',
      ret: 'Ljava/lang/Thread$UncaughtExceptionHandler;',
      params: [],
    },
    {
      cls: 'Ljava/lang/Thread;',
      name: 'setDefaultUncaughtExceptionHandler',
      ret: 'V',
      params: ['Ljava/lang/Thread$UncaughtExceptionHandler;'],
    },
    {
      cls: 'Ljava/lang/Thread$UncaughtExceptionHandler;',
      name: 'uncaughtException',
      ret: 'V',
      params: ['Ljava/lang/Thread;', 'Ljava/lang/Throwable;'],
    },
    { cls: 'Landroid/content/Context;', name: 'getFilesDir', ret: 'Ljava/io/File;', params: [] },
    { cls: 'Ljava/io/File;', name: 'exists', ret: 'Z', params: [] },
    { cls: 'Ljava/io/File;', name: 'createNewFile', ret: 'Z', params: [] },
    { cls: 'Ljava/io/File;', name: 'delete', ret: 'Z', params: [] },
    { cls: 'Ljava/lang/String;', name: 'getBytes', ret: '[B', params: ['Ljava/lang/String;'] },
    { cls: 'Ljava/lang/CharSequence;', name: 'toString', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Landroid/app/Activity;', name: 'onBackPressed', ret: 'V', params: [] },
    { cls: 'Landroid/app/Activity;', name: 'onDestroy', ret: 'V', params: [] },
    { cls: 'Landroid/view/View;', name: 'setLayerType', ret: 'V', params: ['I', 'Landroid/graphics/Paint;'] },
    { cls: 'Landroid/view/View;', name: 'getParent', ret: 'Landroid/view/ViewParent;', params: [] },
    { cls: 'Landroid/view/ViewGroup;', name: 'removeView', ret: 'V', params: ['Landroid/view/View;'] },
    { cls: 'Landroid/webkit/WebView;', name: 'canGoBack', ret: 'Z', params: [] },
    { cls: 'Landroid/webkit/WebView;', name: 'goBack', ret: 'V', params: [] },
    { cls: 'Landroid/webkit/WebView;', name: 'stopLoading', ret: 'V', params: [] },
    {
      cls: 'Landroid/webkit/WebChromeClient;',
      name: 'onConsoleMessage',
      ret: 'Z',
      params: ['Landroid/webkit/ConsoleMessage;'],
    },
    { cls: 'Landroid/webkit/ConsoleMessage;', name: 'message', ret: 'Ljava/lang/String;', params: [] },
    {
      cls: 'Landroid/webkit/WebViewClient;',
      name: 'onPageFinished',
      ret: 'V',
      params: ['Landroid/webkit/WebView;', 'Ljava/lang/String;'],
    },
    {
      cls: 'Landroid/webkit/WebViewClient;',
      name: 'onReceivedError',
      ret: 'V',
      params: ['Landroid/webkit/WebView;', 'Landroid/webkit/WebResourceRequest;', 'Landroid/webkit/WebResourceError;'],
    },
    { cls: 'Landroid/webkit/WebResourceError;', name: 'getDescription', ret: 'Ljava/lang/CharSequence;', params: [] },
    {
      cls: crashHandlerDesc,
      name: '<init>',
      ret: 'V',
      params: ['Landroid/content/Context;', 'Ljava/lang/Thread$UncaughtExceptionHandler;'],
    },
    {
      cls: crashHandlerDesc,
      name: 'uncaughtException',
      ret: 'V',
      params: ['Ljava/lang/Thread;', 'Ljava/lang/Throwable;'],
    },
    { cls: activityDesc, name: 'initWebView', ret: 'Z', params: ['Ljava/lang/String;', 'Z'] },
    { cls: activityDesc, name: 'recoverWebViewSoftware', ret: 'Z', params: [] },
    { cls: activityDesc, name: 'onBackPressed', ret: 'V', params: [] },
    { cls: activityDesc, name: 'onDestroy', ret: 'V', params: [] },
    {
      cls: chromeClientDesc,
      name: 'onConsoleMessage',
      ret: 'Z',
      params: ['Landroid/webkit/ConsoleMessage;'],
    },
    {
      cls: webViewClientDesc,
      name: '<init>',
      ret: 'V',
      params: [activityDesc, 'Ljava/lang/String;', 'I'],
    },
    {
      cls: webViewClientDesc,
      name: 'onPageFinished',
      ret: 'V',
      params: ['Landroid/webkit/WebView;', 'Ljava/lang/String;'],
    },
    {
      cls: webViewClientDesc,
      name: 'onReceivedError',
      ret: 'V',
      params: ['Landroid/webkit/WebView;', 'Landroid/webkit/WebResourceRequest;', 'Landroid/webkit/WebResourceError;'],
    },
  ];

  // Build ONE authoritative symbol table shared identically between instruction emission and DEX assembly
  const bridgeFieldSpecs: DexClassFieldSpec[] = [
    { name: 'activeDeviceId', type: 'I', accessFlags: 0x0002 },
    { name: 'activeSaveBytes', type: 'I', accessFlags: 0x0002 },
    { name: 'activeSaveFile', type: 'Ljava/io/File;', accessFlags: 0x0002 },
    { name: 'activeSaveOs', type: 'Ljava/io/OutputStream;', accessFlags: 0x0002 },
    { name: 'activeSavePath', type: 'Ljava/lang/String;', accessFlags: 0x0002 },
    { name: 'conn', type: 'Landroid/hardware/usb/UsbDeviceConnection;', accessFlags: 0x0002 },
    { name: 'ctx', type: 'Landroid/content/Context;', accessFlags: 0x0002 },
    { name: 'iface', type: 'Landroid/hardware/usb/UsbInterface;', accessFlags: 0x0002 },
    { name: 'inEp', type: 'Landroid/hardware/usb/UsbEndpoint;', accessFlags: 0x0002 },
    { name: 'outEp', type: 'Landroid/hardware/usb/UsbEndpoint;', accessFlags: 0x0002 },
    { name: 'usbManager', type: 'Landroid/hardware/usb/UsbManager;', accessFlags: 0x0002 },
  ];

  const tables = createDexSymbolTables({
    classes: [
      {
        descriptor: activityDesc,
        superDescriptor: 'Landroid/app/Activity;',
        sourceFile: 'MainActivity.java',
        fields: [
          { name: 'filePathCallback', type: 'Landroid/webkit/ValueCallback;', accessFlags: 0x0002 },
          { name: 'safeModeBoot', type: 'Z', accessFlags: 0x0002 },
          { name: 'webView', type: 'Landroid/webkit/WebView;', accessFlags: 0x0002 },
        ],
        methods: [
          { name: '<init>', ret: 'V', params: [] },
          { name: 'initWebView', ret: 'Z', params: ['Ljava/lang/String;', 'Z'] },
          { name: 'onCreate', ret: 'V', params: ['Landroid/os/Bundle;'] },
          { name: 'showFileChooser', ret: 'Z', params: ['Landroid/webkit/ValueCallback;'] },
          { name: 'onActivityResult', ret: 'V', params: ['I', 'I', 'Landroid/content/Intent;'] },
          { name: 'recoverWebViewSoftware', ret: 'Z', params: [] },
          { name: 'onBackPressed', ret: 'V', params: [] },
          { name: 'onDestroy', ret: 'V', params: [] },
        ],
      },
      {
        descriptor: crashHandlerDesc,
        superDescriptor: 'Ljava/lang/Object;',
        interfaces: ['Ljava/lang/Thread$UncaughtExceptionHandler;'],
        sourceFile: 'PlatyPiCrashHandler.java',
        fields: [
          { name: 'ctx', type: 'Landroid/content/Context;', accessFlags: 0x0002 },
          { name: 'prev', type: 'Ljava/lang/Thread$UncaughtExceptionHandler;', accessFlags: 0x0002 },
        ],
        methods: [
          {
            name: '<init>',
            ret: 'V',
            params: ['Landroid/content/Context;', 'Ljava/lang/Thread$UncaughtExceptionHandler;'],
          },
          { name: 'uncaughtException', ret: 'V', params: ['Ljava/lang/Thread;', 'Ljava/lang/Throwable;'] },
        ],
      },
      {
        descriptor: chromeClientDesc,
        superDescriptor: 'Landroid/webkit/WebChromeClient;',
        sourceFile: 'PlatyPiWebChromeClient.java',
        fields: [
          { name: 'activity', type: activityDesc, accessFlags: 0x0002 },
        ],
        methods: [
          { name: '<init>', ret: 'V', params: [activityDesc] },
          {
            name: 'onConsoleMessage',
            ret: 'Z',
            params: ['Landroid/webkit/ConsoleMessage;'],
          },
          {
            name: 'onShowFileChooser',
            ret: 'Z',
            params: [
              'Landroid/webkit/WebView;',
              'Landroid/webkit/ValueCallback;',
              'Landroid/webkit/WebChromeClient$FileChooserParams;',
            ],
          },
        ],
      },
      {
        descriptor: webViewClientDesc,
        superDescriptor: 'Landroid/webkit/WebViewClient;',
        sourceFile: 'PlatyPiWebViewClient.java',
        fields: [
          { name: 'activity', type: activityDesc, accessFlags: 0x0002 },
          { name: 'fallbackUrl', type: 'Ljava/lang/String;', accessFlags: 0x0002 },
          { name: 'renderRetryCount', type: 'I', accessFlags: 0x0002 },
        ],
        methods: [
          { name: '<init>', ret: 'V', params: [activityDesc, 'Ljava/lang/String;', 'I'] },
          {
            name: 'onPageFinished',
            ret: 'V',
            params: ['Landroid/webkit/WebView;', 'Ljava/lang/String;'],
          },
          {
            name: 'onReceivedError',
            ret: 'V',
            params: ['Landroid/webkit/WebView;', 'Landroid/webkit/WebResourceRequest;', 'Landroid/webkit/WebResourceError;'],
          },
          {
            name: 'onRenderProcessGone',
            ret: 'Z',
            params: ['Landroid/webkit/WebView;', 'Landroid/webkit/RenderProcessGoneDetail;'],
          },
        ],
      },
      {
        descriptor: bridgeDesc,
        superDescriptor: 'Ljava/lang/Object;',
        sourceFile: 'UsbMassStorageBridge.java',
        fields: bridgeFieldSpecs,
        methods: [
          { name: '<init>', ret: 'V', params: ['Landroid/content/Context;'] },
          { name: 'errJson', ret: 'Ljava/lang/String;', params: ['Ljava/lang/String;'] },
          {
            name: 'findMassStorageInterface',
            ret: 'Landroid/hardware/usb/UsbInterface;',
            params: ['Landroid/hardware/usb/UsbDevice;'],
          },
          { name: 'findUsbDevice', ret: 'Landroid/hardware/usb/UsbDevice;', params: ['I'] },
          {
            name: 'closeDevice',
            ret: 'Ljava/lang/String;',
            params: [],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
          {
            name: 'getModuleInfo',
            ret: 'Ljava/lang/String;',
            params: [],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
          {
            name: 'listMassStorageDevices',
            ret: 'Ljava/lang/String;',
            params: [],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
          {
            name: 'openDevice',
            ret: 'Ljava/lang/String;',
            params: ['I'],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
          {
            name: 'requestDevicePermission',
            ret: 'Ljava/lang/String;',
            params: ['I'],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
          {
            name: 'scsiBbbExchange',
            ret: 'Ljava/lang/String;',
            params: ['Ljava/lang/String;', 'Ljava/lang/String;', 'I', 'I'],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
          {
            name: 'saveToDownloads',
            ret: 'Ljava/lang/String;',
            params: ['Ljava/lang/String;', 'Ljava/lang/String;', 'Ljava/lang/String;'],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
          {
            name: 'beginFileSave',
            ret: 'Ljava/lang/String;',
            params: ['Ljava/lang/String;', 'Ljava/lang/String;'],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
          {
            name: 'appendFileChunk',
            ret: 'Ljava/lang/String;',
            params: ['Ljava/lang/String;'],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
          {
            name: 'finishFileSave',
            ret: 'Ljava/lang/String;',
            params: [],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
        ],
      },
    ],
    extraStrings,
    extraTypes,
    extraFields,
    extraMethods,
  });

  const { S, T, F, M } = tables;

  // ---------------------------------------------------------------------------
  // Compile PlatyPiCrashHandler
  // ---------------------------------------------------------------------------
  const crashInit = new DalvikAsm();
  // regs=4: v0 local, v1(this), v2(ctx), v3(prev)
  crashInit.invokeDirect(M('Ljava/lang/Object;', '<init>', []), [1]);
  crashInit.iputObject(2, 1, F(crashHandlerDesc, 'ctx', 'Landroid/content/Context;'));
  crashInit.iputObject(3, 1, F(crashHandlerDesc, 'prev', 'Ljava/lang/Thread$UncaughtExceptionHandler;'));
  crashInit.returnVoid();

  const crashUncaught = new DalvikAsm();
  // regs=8: v0..v4 locals, v5(this), v6(thread), v7(throwable)
  crashUncaught.tryStart();
  crashUncaught.constString(0, S('PlatyPi'));
  crashUncaught.constString(1, S('FATAL uncaught Java exception'));
  crashUncaught.invokeStatic(
    M('Landroid/util/Log;', 'e', ['Ljava/lang/String;', 'Ljava/lang/String;', 'Ljava/lang/Throwable;']),
    [0, 1, 7]
  );
  crashUncaught.moveResult(2);
  crashUncaught.igetObject(0, 5, F(crashHandlerDesc, 'ctx', 'Landroid/content/Context;'));
  crashUncaught.ifEqz(0, 'delegate_prev');
  crashUncaught.invokeVirtual(M('Landroid/content/Context;', 'getFilesDir', []), [0]);
  crashUncaught.moveResultObject(0);
  crashUncaught.ifEqz(0, 'delegate_prev');
  crashUncaught.newInstance(1, T('Ljava/io/File;'));
  crashUncaught.constString(2, S('platypi_last_crash.txt'));
  crashUncaught.invokeDirect(M('Ljava/io/File;', '<init>', ['Ljava/io/File;', 'Ljava/lang/String;']), [1, 0, 2]);
  crashUncaught.invokeStatic(
    M('Landroid/util/Log;', 'getStackTraceString', ['Ljava/lang/Throwable;']),
    [7]
  );
  crashUncaught.moveResultObject(2);
  crashUncaught.ifNez(2, 'has_trace');
  crashUncaught.constString(2, S('Unknown crash'));
  crashUncaught.label('has_trace');
  crashUncaught.constString(3, S('UTF-8'));
  crashUncaught.invokeVirtual(M('Ljava/lang/String;', 'getBytes', ['Ljava/lang/String;']), [2, 3]);
  crashUncaught.moveResultObject(2);
  crashUncaught.newInstance(3, T('Ljava/io/FileOutputStream;'));
  crashUncaught.invokeDirect(M('Ljava/io/FileOutputStream;', '<init>', ['Ljava/io/File;']), [3, 1]);
  crashUncaught.invokeVirtual(M('Ljava/io/FileOutputStream;', 'write', ['[B']), [3, 2]);
  crashUncaught.invokeVirtual(M('Ljava/io/FileOutputStream;', 'close', []), [3]);
  crashUncaught.goto16('delegate_prev');

  crashUncaught.label('crash_log_catch');
  crashUncaught.tryEndJumpHandler('crash_log_catch');
  crashUncaught.moveException(0);

  crashUncaught.label('delegate_prev');
  crashUncaught.tryStart();
  crashUncaught.igetObject(0, 5, F(crashHandlerDesc, 'prev', 'Ljava/lang/Thread$UncaughtExceptionHandler;'));
  crashUncaught.ifEqz(0, 'done_uncaught');
  crashUncaught.invokeInterface(
    M('Ljava/lang/Thread$UncaughtExceptionHandler;', 'uncaughtException', ['Ljava/lang/Thread;', 'Ljava/lang/Throwable;']),
    [0, 6, 7]
  );
  crashUncaught.label('done_uncaught');
  crashUncaught.returnVoid();

  crashUncaught.label('delegate_catch');
  crashUncaught.tryEndJumpHandler('delegate_catch');
  crashUncaught.moveException(0);
  crashUncaught.returnVoid();

  // ---------------------------------------------------------------------------
  // Compile MainActivity
  // ---------------------------------------------------------------------------
  const mainInit = new DalvikAsm();
  mainInit.invokeDirect(M('Landroid/app/Activity;', '<init>', []), [0]);
  mainInit.returnVoid();

  // MainActivity.initWebView(String url, boolean softwareLayer) -> boolean
  const mainInitWebView = new DalvikAsm();
  // regs=8: v0..v4 locals, v5(this), v6(url), v7(softwareLayer)
  // Block 1: Initialize WebView (optional LAYER_TYPE_SOFTWARE safe mode) + settings + clients
  mainInitWebView.tryStart();
  mainInitWebView.newInstance(0, T('Landroid/webkit/WebView;'));
  mainInitWebView.invokeDirect(M('Landroid/webkit/WebView;', '<init>', ['Landroid/content/Context;']), [0, 5]);
  mainInitWebView.iputObject(0, 5, F(activityDesc, 'webView', 'Landroid/webkit/WebView;'));
  mainInitWebView.const32(1, 0xff090c10);
  mainInitWebView.invokeVirtual(M('Landroid/view/View;', 'setBackgroundColor', ['I']), [0, 1]);
  mainInitWebView.ifEqz(7, 'skip_sw_layer');
  mainInitWebView.const4(1, 1); // View.LAYER_TYPE_SOFTWARE = 1
  mainInitWebView.const4(2, 0); // null Paint
  mainInitWebView.invokeVirtual(M('Landroid/view/View;', 'setLayerType', ['I', 'Landroid/graphics/Paint;']), [0, 1, 2]);
  mainInitWebView.constString(1, S('PlatyPi'));
  mainInitWebView.constString(2, S('WebView configured with LAYER_TYPE_SOFTWARE'));
  mainInitWebView.invokeStatic(M('Landroid/util/Log;', 'w', ['Ljava/lang/String;', 'Ljava/lang/String;']), [1, 2]);
  mainInitWebView.moveResult(1);
  mainInitWebView.label('skip_sw_layer');

  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebView;', 'getSettings', []), [0]);
  mainInitWebView.moveResultObject(1);
  mainInitWebView.const4(2, 1);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setJavaScriptEnabled', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setDomStorageEnabled', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setDatabaseEnabled', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setAllowFileAccess', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setAllowContentAccess', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setAllowFileAccessFromFileURLs', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setAllowUniversalAccessFromFileURLs', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setUseWideViewPort', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setLoadWithOverviewMode', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setLoadsImagesAutomatically', ['Z']), [1, 2]);
  mainInitWebView.const4(2, 0);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setMixedContentMode', ['I']), [1, 2]);
  mainInitWebView.sget(1, F('Landroid/os/Build$VERSION;', 'SDK_INT', 'I'));
  mainInitWebView.const16(2, 26);
  mainInitWebView.ifLt(1, 2, 'legacy_wvc');
  mainInitWebView.newInstance(1, T(webViewClientDesc));
  mainInitWebView.invokeDirect(M(webViewClientDesc, '<init>', [activityDesc, 'Ljava/lang/String;', 'I']), [1, 5, 6, 7]);
  mainInitWebView.goto16('set_wvc');
  mainInitWebView.label('legacy_wvc');
  mainInitWebView.newInstance(1, T('Landroid/webkit/WebViewClient;'));
  mainInitWebView.invokeDirect(M('Landroid/webkit/WebViewClient;', '<init>', []), [1]);
  mainInitWebView.label('set_wvc');
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebView;', 'setWebViewClient', ['Landroid/webkit/WebViewClient;']), [0, 1]);
  mainInitWebView.newInstance(1, T(chromeClientDesc));
  mainInitWebView.invokeDirect(M(chromeClientDesc, '<init>', [activityDesc]), [1, 5]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebView;', 'setWebChromeClient', ['Landroid/webkit/WebChromeClient;']), [0, 1]);
  mainInitWebView.invokeVirtual(M('Landroid/app/Activity;', 'setContentView', ['Landroid/view/View;']), [5, 0]);
  mainInitWebView.invokeVirtual(M('Landroid/view/View;', 'requestFocus', []), [0]);
  mainInitWebView.moveResult(1);
  mainInitWebView.constString(1, S('PlatyPi'));
  mainInitWebView.constString(2, S('WebView created and attached'));
  mainInitWebView.invokeStatic(M('Landroid/util/Log;', 'i', ['Ljava/lang/String;', 'Ljava/lang/String;']), [1, 2]);
  mainInitWebView.moveResult(1);
  mainInitWebView.goto16('try_usb_bridge');

  mainInitWebView.label('webview_catch');
  mainInitWebView.tryEndJumpHandler('webview_catch');
  mainInitWebView.moveException(0);
  mainInitWebView.constString(2, S('PlatyPi'));
  mainInitWebView.constString(3, S('WebView initialization failed'));
  mainInitWebView.invokeStatic(
    M('Landroid/util/Log;', 'e', ['Ljava/lang/String;', 'Ljava/lang/String;', 'Ljava/lang/Throwable;']),
    [2, 3, 0]
  );
  mainInitWebView.moveResult(2);
  mainInitWebView.newInstance(1, T('Landroid/widget/TextView;'));
  mainInitWebView.invokeDirect(M('Landroid/widget/TextView;', '<init>', ['Landroid/content/Context;']), [1, 5]);
  mainInitWebView.const32(2, 0xff090c10);
  mainInitWebView.invokeVirtual(M('Landroid/view/View;', 'setBackgroundColor', ['I']), [1, 2]);
  mainInitWebView.const32(2, 0xffffffff);
  mainInitWebView.invokeVirtual(M('Landroid/widget/TextView;', 'setTextColor', ['I']), [1, 2]);
  mainInitWebView.const16(2, 48);
  mainInitWebView.const16(3, 96);
  mainInitWebView.invokeVirtual(M('Landroid/view/View;', 'setPadding', ['I', 'I', 'I', 'I']), [1, 2, 3, 2, 2]);
  mainInitWebView.invokeVirtual(M('Ljava/lang/Throwable;', 'toString', []), [0]);
  mainInitWebView.moveResultObject(0);
  mainInitWebView.ifNez(0, 'has_err_text');
  mainInitWebView.constString(0, S('WebView initialization failed'));
  mainInitWebView.label('has_err_text');
  mainInitWebView.invokeVirtual(M('Landroid/widget/TextView;', 'setText', ['Ljava/lang/CharSequence;']), [1, 0]);
  mainInitWebView.invokeVirtual(M('Landroid/app/Activity;', 'setContentView', ['Landroid/view/View;']), [5, 1]);
  mainInitWebView.const4(0, 0);
  mainInitWebView.returnVal(0);

  // Block 2 (non-overlapping): Attach native UsbMassStorageBridge; if blocked, still load WebView UI
  mainInitWebView.label('try_usb_bridge');
  mainInitWebView.tryStart();
  mainInitWebView.newInstance(1, T(bridgeDesc));
  mainInitWebView.invokeDirect(M(bridgeDesc, '<init>', ['Landroid/content/Context;']), [1, 5]);
  mainInitWebView.constString(2, S('PlatyPiUsb'));
  mainInitWebView.invokeVirtual(
    M('Landroid/webkit/WebView;', 'addJavascriptInterface', ['Ljava/lang/Object;', 'Ljava/lang/String;']),
    [0, 1, 2]
  );
  mainInitWebView.constString(2, S('Android'));
  mainInitWebView.invokeVirtual(
    M('Landroid/webkit/WebView;', 'addJavascriptInterface', ['Ljava/lang/Object;', 'Ljava/lang/String;']),
    [0, 1, 2]
  );
  mainInitWebView.constString(1, S('PlatyPi'));
  mainInitWebView.constString(2, S('UsbMassStorageBridge attached'));
  mainInitWebView.invokeStatic(M('Landroid/util/Log;', 'i', ['Ljava/lang/String;', 'Ljava/lang/String;']), [1, 2]);
  mainInitWebView.moveResult(1);
  mainInitWebView.goto16('do_load_url');
  mainInitWebView.label('usb_catch');
  mainInitWebView.tryEndJumpHandler('usb_catch');
  mainInitWebView.moveException(1);
  mainInitWebView.constString(2, S('PlatyPi'));
  mainInitWebView.constString(3, S('UsbMassStorageBridge failed'));
  mainInitWebView.invokeStatic(
    M('Landroid/util/Log;', 'e', ['Ljava/lang/String;', 'Ljava/lang/String;', 'Ljava/lang/Throwable;']),
    [2, 3, 1]
  );
  mainInitWebView.moveResult(1);

  // Block 3 (non-overlapping): Safely load target URL inside try/catch so launch never crashes
  mainInitWebView.label('do_load_url');
  mainInitWebView.tryStart();
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebView;', 'loadUrl', ['Ljava/lang/String;']), [0, 6]);
  mainInitWebView.constString(1, S('PlatyPi'));
  mainInitWebView.constString(2, S('WebView loadUrl invoked'));
  mainInitWebView.invokeStatic(M('Landroid/util/Log;', 'i', ['Ljava/lang/String;', 'Ljava/lang/String;']), [1, 2]);
  mainInitWebView.moveResult(1);
  mainInitWebView.const4(0, 1);
  mainInitWebView.returnVal(0);
  mainInitWebView.label('load_catch');
  mainInitWebView.tryEndJumpHandler('load_catch');
  mainInitWebView.moveException(1);
  mainInitWebView.constString(2, S('PlatyPi'));
  mainInitWebView.constString(3, S('WebView loadUrl failed'));
  mainInitWebView.invokeStatic(
    M('Landroid/util/Log;', 'e', ['Ljava/lang/String;', 'Ljava/lang/String;', 'Ljava/lang/Throwable;']),
    [2, 3, 1]
  );
  mainInitWebView.moveResult(1);
  mainInitWebView.const4(0, 1);
  mainInitWebView.returnVal(0);

  // MainActivity.onCreate(Bundle savedInstanceState)
  const mainOnCreate = new DalvikAsm();
  // regs=7: v0..v4 locals, v5(this), v6(bundle)
  mainOnCreate.invokeSuper(M('Landroid/app/Activity;', 'onCreate', ['Landroid/os/Bundle;']), [5, 6]);

  // Try 1: Install PlatyPiCrashHandler + log startup
  mainOnCreate.tryStart();
  mainOnCreate.constString(0, S('PlatyPi'));
  mainOnCreate.constString(1, S('MainActivity.onCreate start'));
  mainOnCreate.invokeStatic(M('Landroid/util/Log;', 'i', ['Ljava/lang/String;', 'Ljava/lang/String;']), [0, 1]);
  mainOnCreate.moveResult(0);
  mainOnCreate.invokeStatic(
    M('Ljava/lang/Thread;', 'getDefaultUncaughtExceptionHandler', []),
    []
  );
  mainOnCreate.moveResultObject(0);
  mainOnCreate.newInstance(1, T(crashHandlerDesc));
  mainOnCreate.invokeDirect(
    M(crashHandlerDesc, '<init>', ['Landroid/content/Context;', 'Ljava/lang/Thread$UncaughtExceptionHandler;']),
    [1, 5, 0]
  );
  mainOnCreate.invokeStatic(
    M('Ljava/lang/Thread;', 'setDefaultUncaughtExceptionHandler', ['Ljava/lang/Thread$UncaughtExceptionHandler;']),
    [1]
  );
  mainOnCreate.goto16('check_boot_flag');
  mainOnCreate.label('handler_catch');
  mainOnCreate.tryEndJumpHandler('handler_catch');
  mainOnCreate.moveException(0);

  // Try 2: Check / create platypi_booting.flag to auto-enable Safe Mode after a native boot crash
  mainOnCreate.label('check_boot_flag');
  mainOnCreate.const4(0, 0);
  mainOnCreate.iputBoolean(0, 5, F(activityDesc, 'safeModeBoot', 'Z'));
  mainOnCreate.tryStart();
  mainOnCreate.invokeVirtual(M('Landroid/content/Context;', 'getFilesDir', []), [5]);
  mainOnCreate.moveResultObject(0);
  mainOnCreate.ifEqz(0, 'launch_wv');
  mainOnCreate.newInstance(1, T('Ljava/io/File;'));
  mainOnCreate.constString(2, S('platypi_booting.flag'));
  mainOnCreate.invokeDirect(M('Ljava/io/File;', '<init>', ['Ljava/io/File;', 'Ljava/lang/String;']), [1, 0, 2]);
  mainOnCreate.invokeVirtual(M('Ljava/io/File;', 'exists', []), [1]);
  mainOnCreate.moveResult(2);
  mainOnCreate.ifEqz(2, 'create_boot_flag');
  mainOnCreate.const4(2, 1);
  mainOnCreate.iputBoolean(2, 5, F(activityDesc, 'safeModeBoot', 'Z'));
  mainOnCreate.constString(0, S('PlatyPi'));
  mainOnCreate.constString(1, S('Previous boot interrupted - enabling Software Safe Mode'));
  mainOnCreate.invokeStatic(M('Landroid/util/Log;', 'w', ['Ljava/lang/String;', 'Ljava/lang/String;']), [0, 1]);
  mainOnCreate.moveResult(0);
  mainOnCreate.goto16('launch_wv');
  mainOnCreate.label('create_boot_flag');
  mainOnCreate.invokeVirtual(M('Ljava/io/File;', 'createNewFile', []), [1]);
  mainOnCreate.moveResult(2);
  mainOnCreate.goto16('launch_wv');
  mainOnCreate.label('boot_flag_catch');
  mainOnCreate.tryEndJumpHandler('boot_flag_catch');
  mainOnCreate.moveException(0);

  mainOnCreate.label('launch_wv');
  mainOnCreate.igetBoolean(0, 5, F(activityDesc, 'safeModeBoot', 'Z'));
  mainOnCreate.ifEqz(0, 'use_normal_url');
  mainOnCreate.constString(1, S(safeModeUrl));
  mainOnCreate.goto16('do_init_wv');
  mainOnCreate.label('use_normal_url');
  mainOnCreate.constString(1, S(targetUrl));
  mainOnCreate.label('do_init_wv');
  mainOnCreate.invokeVirtual(M(activityDesc, 'initWebView', ['Ljava/lang/String;', 'Z']), [5, 1, 0]);
  mainOnCreate.moveResult(0);
  mainOnCreate.returnVoid();

  // MainActivity.recoverWebViewSoftware() -> boolean
  const mainRecoverSoftware = new DalvikAsm();
  // regs=5: v0..v3 locals, v4(this)
  mainRecoverSoftware.tryStart();
  mainRecoverSoftware.constString(0, S('PlatyPi'));
  mainRecoverSoftware.constString(1, S('Recovering WebView in LAYER_TYPE_SOFTWARE mode'));
  mainRecoverSoftware.invokeStatic(M('Landroid/util/Log;', 'w', ['Ljava/lang/String;', 'Ljava/lang/String;']), [0, 1]);
  mainRecoverSoftware.moveResult(0);
  mainRecoverSoftware.constString(0, S(safeModeUrl));
  mainRecoverSoftware.const4(1, 1);
  mainRecoverSoftware.invokeVirtual(M(activityDesc, 'initWebView', ['Ljava/lang/String;', 'Z']), [4, 0, 1]);
  mainRecoverSoftware.moveResult(0);
  mainRecoverSoftware.returnVal(0);
  mainRecoverSoftware.label('recover_catch');
  mainRecoverSoftware.tryEndJumpHandler('recover_catch');
  mainRecoverSoftware.moveException(0);
  mainRecoverSoftware.const4(0, 0);
  mainRecoverSoftware.returnVal(0);

  // MainActivity.onBackPressed() -> void
  const mainOnBackPressed = new DalvikAsm();
  // regs=3: v0..v1 locals, v2(this)
  mainOnBackPressed.tryStart();
  mainOnBackPressed.igetObject(0, 2, F(activityDesc, 'webView', 'Landroid/webkit/WebView;'));
  mainOnBackPressed.ifEqz(0, 'super_back');
  mainOnBackPressed.invokeVirtual(M('Landroid/webkit/WebView;', 'canGoBack', []), [0]);
  mainOnBackPressed.moveResult(1);
  mainOnBackPressed.ifEqz(1, 'super_back');
  mainOnBackPressed.invokeVirtual(M('Landroid/webkit/WebView;', 'goBack', []), [0]);
  mainOnBackPressed.returnVoid();
  mainOnBackPressed.label('back_catch');
  mainOnBackPressed.tryEndJumpHandler('back_catch');
  mainOnBackPressed.moveException(0);
  mainOnBackPressed.label('super_back');
  mainOnBackPressed.invokeSuper(M('Landroid/app/Activity;', 'onBackPressed', []), [2]);
  mainOnBackPressed.returnVoid();

  // MainActivity.onDestroy() -> void
  const mainOnDestroy = new DalvikAsm();
  // regs=4: v0..v2 locals, v3(this)
  mainOnDestroy.invokeSuper(M('Landroid/app/Activity;', 'onDestroy', []), [3]);
  mainOnDestroy.tryStart();
  mainOnDestroy.invokeVirtual(M('Landroid/content/Context;', 'getFilesDir', []), [3]);
  mainOnDestroy.moveResultObject(0);
  mainOnDestroy.ifEqz(0, 'destroy_wv');
  mainOnDestroy.newInstance(1, T('Ljava/io/File;'));
  mainOnDestroy.constString(2, S('platypi_booting.flag'));
  mainOnDestroy.invokeDirect(M('Ljava/io/File;', '<init>', ['Ljava/io/File;', 'Ljava/lang/String;']), [1, 0, 2]);
  mainOnDestroy.invokeVirtual(M('Ljava/io/File;', 'delete', []), [1]);
  mainOnDestroy.moveResult(0);
  mainOnDestroy.goto16('destroy_wv');
  mainOnDestroy.label('destroy_flag_catch');
  mainOnDestroy.tryEndJumpHandler('destroy_flag_catch');
  mainOnDestroy.moveException(0);
  mainOnDestroy.label('destroy_wv');
  mainOnDestroy.tryStart();
  mainOnDestroy.igetObject(0, 3, F(activityDesc, 'webView', 'Landroid/webkit/WebView;'));
  mainOnDestroy.ifEqz(0, 'done_destroy');
  mainOnDestroy.const4(1, 0);
  mainOnDestroy.iputObject(1, 3, F(activityDesc, 'webView', 'Landroid/webkit/WebView;'));
  mainOnDestroy.invokeVirtual(M('Landroid/webkit/WebView;', 'stopLoading', []), [0]);
  mainOnDestroy.invokeVirtual(M('Landroid/webkit/WebView;', 'destroy', []), [0]);
  mainOnDestroy.label('done_destroy');
  mainOnDestroy.returnVoid();
  mainOnDestroy.label('destroy_wv_catch');
  mainOnDestroy.tryEndJumpHandler('destroy_wv_catch');
  mainOnDestroy.moveException(0);
  mainOnDestroy.returnVoid();

  // MainActivity.showFileChooser(ValueCallback filePathCallback) -> boolean
  const mainShowChooser = new DalvikAsm();
  // regs=6: v0..v3 locals, v4(this), v5(filePathCallback)
  mainShowChooser.tryStart();
  mainShowChooser.igetObject(0, 4, F(activityDesc, 'filePathCallback', 'Landroid/webkit/ValueCallback;'));
  mainShowChooser.ifEqz(0, 'store_cb');
  mainShowChooser.const4(1, 0);
  mainShowChooser.invokeInterface(M('Landroid/webkit/ValueCallback;', 'onReceiveValue', ['Ljava/lang/Object;']), [0, 1]);
  mainShowChooser.label('store_cb');
  mainShowChooser.iputObject(5, 4, F(activityDesc, 'filePathCallback', 'Landroid/webkit/ValueCallback;'));
  mainShowChooser.newInstance(0, T('Landroid/content/Intent;'));
  mainShowChooser.constString(1, S('android.intent.action.GET_CONTENT'));
  mainShowChooser.invokeDirect(M('Landroid/content/Intent;', '<init>', ['Ljava/lang/String;']), [0, 1]);
  mainShowChooser.constString(1, S('android.intent.category.OPENABLE'));
  mainShowChooser.invokeVirtual(M('Landroid/content/Intent;', 'addCategory', ['Ljava/lang/String;']), [0, 1]);
  mainShowChooser.constString(1, S('*/*'));
  mainShowChooser.invokeVirtual(M('Landroid/content/Intent;', 'setType', ['Ljava/lang/String;']), [0, 1]);
  mainShowChooser.constString(1, S('Choose Image or File'));
  mainShowChooser.invokeStatic(
    M('Landroid/content/Intent;', 'createChooser', ['Landroid/content/Intent;', 'Ljava/lang/CharSequence;']),
    [0, 1]
  );
  mainShowChooser.moveResultObject(1);
  mainShowChooser.const16(2, 0x1001);
  mainShowChooser.invokeVirtual(
    M('Landroid/app/Activity;', 'startActivityForResult', ['Landroid/content/Intent;', 'I']),
    [4, 1, 2]
  );
  mainShowChooser.const4(0, 1);
  mainShowChooser.returnVal(0);

  mainShowChooser.label('chooser_catch');
  mainShowChooser.tryEndJumpHandler('chooser_catch');
  mainShowChooser.moveException(0);
  mainShowChooser.const4(1, 0);
  mainShowChooser.iputObject(1, 4, F(activityDesc, 'filePathCallback', 'Landroid/webkit/ValueCallback;'));
  mainShowChooser.const4(0, 0);
  mainShowChooser.returnVal(0);

  // MainActivity.onActivityResult(int requestCode, int resultCode, Intent data) -> void
  const mainOnActivityResult = new DalvikAsm();
  // regs=8: v0..v3 locals, v4(this), v5(requestCode), v6(resultCode), v7(data)
  mainOnActivityResult.invokeSuper(
    M('Landroid/app/Activity;', 'onActivityResult', ['I', 'I', 'Landroid/content/Intent;']),
    [4, 5, 6, 7]
  );
  mainOnActivityResult.const16(0, 0x1001);
  mainOnActivityResult.ifNe(5, 0, 'done_act_res');
  mainOnActivityResult.igetObject(0, 4, F(activityDesc, 'filePathCallback', 'Landroid/webkit/ValueCallback;'));
  mainOnActivityResult.ifEqz(0, 'done_act_res');
  mainOnActivityResult.const4(1, 0);
  mainOnActivityResult.iputObject(1, 4, F(activityDesc, 'filePathCallback', 'Landroid/webkit/ValueCallback;'));
  mainOnActivityResult.const4(1, -1); // RESULT_OK = -1
  mainOnActivityResult.ifNe(6, 1, 'res_null');
  mainOnActivityResult.ifEqz(7, 'res_null');
  mainOnActivityResult.invokeVirtual(M('Landroid/content/Intent;', 'getData', []), [7]);
  mainOnActivityResult.moveResultObject(1);
  mainOnActivityResult.ifEqz(1, 'res_null');
  mainOnActivityResult.const4(2, 1);
  mainOnActivityResult.newArray(2, 2, T('[Landroid/net/Uri;'));
  mainOnActivityResult.const4(3, 0);
  mainOnActivityResult.aputObject(1, 2, 3);
  mainOnActivityResult.invokeInterface(
    M('Landroid/webkit/ValueCallback;', 'onReceiveValue', ['Ljava/lang/Object;']),
    [0, 2]
  );
  mainOnActivityResult.returnVoid();

  mainOnActivityResult.label('res_null');
  mainOnActivityResult.const4(1, 0);
  mainOnActivityResult.invokeInterface(
    M('Landroid/webkit/ValueCallback;', 'onReceiveValue', ['Ljava/lang/Object;']),
    [0, 1]
  );
  mainOnActivityResult.label('done_act_res');
  mainOnActivityResult.returnVoid();

  // ---------------------------------------------------------------------------
  // Compile PlatyPiWebChromeClient
  // ---------------------------------------------------------------------------
  // PlatyPiWebChromeClient.<init>(MainActivity activity)
  const chromeInit = new DalvikAsm();
  // regs=3: v0 local, v1(this), v2(activity)
  chromeInit.invokeDirect(M('Landroid/webkit/WebChromeClient;', '<init>', []), [1]);
  chromeInit.iputObject(2, 1, F(chromeClientDesc, 'activity', activityDesc));
  chromeInit.returnVoid();

  // PlatyPiWebChromeClient.onConsoleMessage(ConsoleMessage consoleMessage) -> boolean
  const chromeConsoleMsg = new DalvikAsm();
  // regs=5: v0..v2 locals, v3(this), v4(consoleMessage)
  chromeConsoleMsg.tryStart();
  chromeConsoleMsg.ifEqz(4, 'cm_super');
  chromeConsoleMsg.invokeVirtual(M('Landroid/webkit/ConsoleMessage;', 'message', []), [4]);
  chromeConsoleMsg.moveResultObject(1);
  chromeConsoleMsg.ifEqz(1, 'cm_super');
  chromeConsoleMsg.constString(0, S('PlatyPiWeb'));
  chromeConsoleMsg.invokeStatic(M('Landroid/util/Log;', 'i', ['Ljava/lang/String;', 'Ljava/lang/String;']), [0, 1]);
  chromeConsoleMsg.moveResult(0);
  chromeConsoleMsg.label('cm_super');
  chromeConsoleMsg.invokeSuper(
    M('Landroid/webkit/WebChromeClient;', 'onConsoleMessage', ['Landroid/webkit/ConsoleMessage;']),
    [3, 4]
  );
  chromeConsoleMsg.moveResult(0);
  chromeConsoleMsg.returnVal(0);
  chromeConsoleMsg.label('cm_catch');
  chromeConsoleMsg.tryEndJumpHandler('cm_catch');
  chromeConsoleMsg.moveException(0);
  chromeConsoleMsg.const4(0, 0);
  chromeConsoleMsg.returnVal(0);

  // PlatyPiWebChromeClient.onShowFileChooser(WebView webView, ValueCallback filePathCallback, FileChooserParams fileChooserParams) -> boolean
  const chromeShowChooser = new DalvikAsm();
  // regs=7: v0..v2 locals, v3(this), v4(webView), v5(filePathCallback), v6(fileChooserParams)
  chromeShowChooser.igetObject(0, 3, F(chromeClientDesc, 'activity', activityDesc));
  chromeShowChooser.ifEqz(0, 'chooser_no_act');
  chromeShowChooser.invokeVirtual(
    M(activityDesc, 'showFileChooser', ['Landroid/webkit/ValueCallback;']),
    [0, 5]
  );
  chromeShowChooser.moveResult(0);
  chromeShowChooser.returnVal(0);
  chromeShowChooser.label('chooser_no_act');
  chromeShowChooser.const4(0, 0);
  chromeShowChooser.returnVal(0);

  // ---------------------------------------------------------------------------
  // Compile PlatyPiWebViewClient (API 26+ onPageFinished, onReceivedError, onRenderProcessGone safe recovery)
  // ---------------------------------------------------------------------------
  // PlatyPiWebViewClient.<init>(MainActivity activity, String fallbackUrl, int retryCount)
  const wvcInit = new DalvikAsm();
  // regs=5: v0 local, v1(this), v2(activity), v3(fallbackUrl), v4(retryCount)
  wvcInit.invokeDirect(M('Landroid/webkit/WebViewClient;', '<init>', []), [1]);
  wvcInit.iputObject(2, 1, F(webViewClientDesc, 'activity', activityDesc));
  wvcInit.iputObject(3, 1, F(webViewClientDesc, 'fallbackUrl', 'Ljava/lang/String;'));
  wvcInit.iput(4, 1, F(webViewClientDesc, 'renderRetryCount', 'I'));
  wvcInit.returnVoid();

  // PlatyPiWebViewClient.onPageFinished(WebView view, String url) -> void
  const wvcPageFinished = new DalvikAsm();
  // regs=6: v0..v2 locals, v3(this), v4(view), v5(url)
  wvcPageFinished.invokeSuper(
    M('Landroid/webkit/WebViewClient;', 'onPageFinished', ['Landroid/webkit/WebView;', 'Ljava/lang/String;']),
    [3, 4, 5]
  );
  wvcPageFinished.tryStart();
  wvcPageFinished.constString(0, S('PlatyPi'));
  wvcPageFinished.constString(1, S('WebView onPageFinished'));
  wvcPageFinished.invokeStatic(M('Landroid/util/Log;', 'i', ['Ljava/lang/String;', 'Ljava/lang/String;']), [0, 1]);
  wvcPageFinished.moveResult(0);
  wvcPageFinished.igetObject(0, 3, F(webViewClientDesc, 'activity', activityDesc));
  wvcPageFinished.ifEqz(0, 'pf_done');
  wvcPageFinished.invokeVirtual(M('Landroid/content/Context;', 'getFilesDir', []), [0]);
  wvcPageFinished.moveResultObject(0);
  wvcPageFinished.ifEqz(0, 'pf_done');
  wvcPageFinished.newInstance(1, T('Ljava/io/File;'));
  wvcPageFinished.constString(2, S('platypi_booting.flag'));
  wvcPageFinished.invokeDirect(M('Ljava/io/File;', '<init>', ['Ljava/io/File;', 'Ljava/lang/String;']), [1, 0, 2]);
  wvcPageFinished.invokeVirtual(M('Ljava/io/File;', 'delete', []), [1]);
  wvcPageFinished.moveResult(0);
  wvcPageFinished.label('pf_done');
  wvcPageFinished.returnVoid();
  wvcPageFinished.label('pf_catch');
  wvcPageFinished.tryEndJumpHandler('pf_catch');
  wvcPageFinished.moveException(0);
  wvcPageFinished.returnVoid();

  // PlatyPiWebViewClient.onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) -> void
  const wvcReceivedError = new DalvikAsm();
  // regs=7: v0..v2 locals, v3(this), v4(view), v5(request), v6(error)
  wvcReceivedError.invokeSuper(
    M(
      'Landroid/webkit/WebViewClient;',
      'onReceivedError',
      ['Landroid/webkit/WebView;', 'Landroid/webkit/WebResourceRequest;', 'Landroid/webkit/WebResourceError;']
    ),
    [3, 4, 5, 6]
  );
  wvcReceivedError.tryStart();
  wvcReceivedError.ifEqz(6, 're_done');
  wvcReceivedError.invokeVirtual(M('Landroid/webkit/WebResourceError;', 'getDescription', []), [6]);
  wvcReceivedError.moveResultObject(0);
  wvcReceivedError.ifEqz(0, 're_done');
  wvcReceivedError.invokeInterface(M('Ljava/lang/CharSequence;', 'toString', []), [0]);
  wvcReceivedError.moveResultObject(1);
  wvcReceivedError.ifEqz(1, 're_done');
  wvcReceivedError.constString(0, S('PlatyPiWeb'));
  wvcReceivedError.invokeStatic(M('Landroid/util/Log;', 'e', ['Ljava/lang/String;', 'Ljava/lang/String;']), [0, 1]);
  wvcReceivedError.moveResult(0);
  wvcReceivedError.label('re_done');
  wvcReceivedError.returnVoid();
  wvcReceivedError.label('re_catch');
  wvcReceivedError.tryEndJumpHandler('re_catch');
  wvcReceivedError.moveException(0);
  wvcReceivedError.returnVoid();

  // PlatyPiWebViewClient.onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) -> boolean
  const wvcRenderGone = new DalvikAsm();
  // regs=8: v0..v4 locals, v5(this), v6(view), v7(detail)
  wvcRenderGone.tryStart();
  wvcRenderGone.constString(0, S('PlatyPi'));
  wvcRenderGone.constString(1, S('WebView renderer process gone'));
  wvcRenderGone.invokeStatic(M('Landroid/util/Log;', 'e', ['Ljava/lang/String;', 'Ljava/lang/String;']), [0, 1]);
  wvcRenderGone.moveResult(0);

  wvcRenderGone.ifEqz(6, 'after_destroy');
  wvcRenderGone.invokeVirtual(M('Landroid/view/View;', 'getParent', []), [6]);
  wvcRenderGone.moveResultObject(0);
  wvcRenderGone.ifEqz(0, 'do_destroy');
  wvcRenderGone.instanceOf(1, 0, T('Landroid/view/ViewGroup;'));
  wvcRenderGone.ifEqz(1, 'do_destroy');
  wvcRenderGone.checkCast(0, T('Landroid/view/ViewGroup;'));
  wvcRenderGone.invokeVirtual(M('Landroid/view/ViewGroup;', 'removeView', ['Landroid/view/View;']), [0, 6]);
  wvcRenderGone.label('do_destroy');
  wvcRenderGone.invokeVirtual(M('Landroid/webkit/WebView;', 'destroy', []), [6]);

  wvcRenderGone.label('after_destroy');
  wvcRenderGone.igetObject(0, 5, F(webViewClientDesc, 'activity', activityDesc));
  wvcRenderGone.ifEqz(0, 'ret_true');
  wvcRenderGone.iget(1, 5, F(webViewClientDesc, 'renderRetryCount', 'I'));
  wvcRenderGone.ifNez(1, 'show_dead_ui');
  wvcRenderGone.const4(1, 1);
  wvcRenderGone.iput(1, 5, F(webViewClientDesc, 'renderRetryCount', 'I'));
  wvcRenderGone.invokeVirtual(M(activityDesc, 'recoverWebViewSoftware', []), [0]);
  wvcRenderGone.moveResult(1);
  wvcRenderGone.ifEqz(1, 'show_dead_ui');
  wvcRenderGone.const4(0, 1);
  wvcRenderGone.returnVal(0);

  wvcRenderGone.label('show_dead_ui');
  wvcRenderGone.newInstance(1, T('Landroid/widget/TextView;'));
  wvcRenderGone.invokeDirect(M('Landroid/widget/TextView;', '<init>', ['Landroid/content/Context;']), [1, 0]);
  wvcRenderGone.const32(2, 0xff090c10);
  wvcRenderGone.invokeVirtual(M('Landroid/view/View;', 'setBackgroundColor', ['I']), [1, 2]);
  wvcRenderGone.const32(2, 0xffffffff);
  wvcRenderGone.invokeVirtual(M('Landroid/widget/TextView;', 'setTextColor', ['I']), [1, 2]);
  wvcRenderGone.const16(2, 48);
  wvcRenderGone.const16(3, 96);
  wvcRenderGone.invokeVirtual(M('Landroid/view/View;', 'setPadding', ['I', 'I', 'I', 'I']), [1, 2, 3, 2, 2]);
  wvcRenderGone.constString(2, S('PlatyPi WebView renderer stopped. Tap Back or reopen to retry.'));
  wvcRenderGone.invokeVirtual(M('Landroid/widget/TextView;', 'setText', ['Ljava/lang/CharSequence;']), [1, 2]);
  wvcRenderGone.invokeVirtual(M('Landroid/app/Activity;', 'setContentView', ['Landroid/view/View;']), [0, 1]);

  wvcRenderGone.label('ret_true');
  wvcRenderGone.const4(0, 1);
  wvcRenderGone.returnVal(0);

  wvcRenderGone.label('render_gone_catch');
  wvcRenderGone.tryEndJumpHandler('render_gone_catch');
  wvcRenderGone.moveException(0);
  wvcRenderGone.const4(0, 1);
  wvcRenderGone.returnVal(0);

  // ---------------------------------------------------------------------------
  // Compile UsbMassStorageBridge
  // ---------------------------------------------------------------------------
  // 1. <init>(Context ctx) — regs=4: v0, v1 locals; v2(this), v3(ctx)
  const bridgeInit = new DalvikAsm();
  bridgeInit.invokeDirect(M('Ljava/lang/Object;', '<init>', []), [2]);
  bridgeInit.iputObject(3, 2, F(bridgeDesc, 'ctx', 'Landroid/content/Context;'));
  bridgeInit.const4(0, -1);
  bridgeInit.iput(0, 2, F(bridgeDesc, 'activeDeviceId', 'I'));
  bridgeInit.tryStart();
  bridgeInit.constString(0, S('usb'));
  bridgeInit.invokeVirtual(
    M('Landroid/content/Context;', 'getSystemService', ['Ljava/lang/String;']),
    [3, 0]
  );
  bridgeInit.moveResultObject(0);
  bridgeInit.checkCast(0, T('Landroid/hardware/usb/UsbManager;'));
  bridgeInit.iputObject(0, 2, F(bridgeDesc, 'usbManager', 'Landroid/hardware/usb/UsbManager;'));
  bridgeInit.returnVoid();
  bridgeInit.label('init_catch');
  bridgeInit.tryEndJumpHandler('init_catch');
  bridgeInit.moveException(0);
  bridgeInit.const4(0, 0);
  bridgeInit.iputObject(0, 2, F(bridgeDesc, 'usbManager', 'Landroid/hardware/usb/UsbManager;'));
  bridgeInit.returnVoid();

  // 2. private errJson(String msg): String — regs=5: v0..v2 locals, v3(this), v4(msg)
  const errJsonAsm = new DalvikAsm();
  errJsonAsm.tryStart();
  errJsonAsm.newInstance(0, T('Lorg/json/JSONObject;'));
  errJsonAsm.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [0]);
  errJsonAsm.constString(1, S('ok'));
  errJsonAsm.const4(2, 0);
  errJsonAsm.invokeVirtual(
    M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']),
    [0, 1, 2]
  );
  errJsonAsm.ifNez(4, 'has_msg');
  errJsonAsm.constString(4, S('USB operation failed'));
  errJsonAsm.label('has_msg');
  errJsonAsm.constString(1, S('error'));
  errJsonAsm.invokeVirtual(
    M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']),
    [0, 1, 4]
  );
  errJsonAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'toString', []), [0]);
  errJsonAsm.moveResultObject(0);
  errJsonAsm.returnObject(0);
  errJsonAsm.label('catch_all');
  errJsonAsm.tryEndJumpHandler('catch_all');
  errJsonAsm.moveException(0);
  errJsonAsm.constString(0, S('{"ok":false,"error":"USB error"}'));
  errJsonAsm.returnObject(0);

  // 3. private findUsbDevice(int targetId): UsbDevice — regs=6: v0..v3 locals, v4(this), v5(targetId)
  const findDevAsm = new DalvikAsm();
  findDevAsm.igetObject(0, 4, F(bridgeDesc, 'usbManager', 'Landroid/hardware/usb/UsbManager;'));
  findDevAsm.ifEqz(0, 'ret_null');
  findDevAsm.invokeVirtual(M('Landroid/hardware/usb/UsbManager;', 'getDeviceList', []), [0]);
  findDevAsm.moveResultObject(0);
  findDevAsm.ifEqz(0, 'ret_null');
  findDevAsm.invokeVirtual(M('Ljava/util/HashMap;', 'values', []), [0]);
  findDevAsm.moveResultObject(0);
  findDevAsm.invokeInterface(M('Ljava/util/Collection;', 'iterator', []), [0]);
  findDevAsm.moveResultObject(0); // v0 = iterator
  findDevAsm.label('loop');
  findDevAsm.invokeInterface(M('Ljava/util/Iterator;', 'hasNext', []), [0]);
  findDevAsm.moveResult(1);
  findDevAsm.ifEqz(1, 'ret_null');
  findDevAsm.invokeInterface(M('Ljava/util/Iterator;', 'next', []), [0]);
  findDevAsm.moveResultObject(1);
  findDevAsm.checkCast(1, T('Landroid/hardware/usb/UsbDevice;'));
  findDevAsm.invokeVirtual(M('Landroid/hardware/usb/UsbDevice;', 'getDeviceId', []), [1]);
  findDevAsm.moveResult(2);
  findDevAsm.ifNe(2, 5, 'loop');
  findDevAsm.returnObject(1);
  findDevAsm.label('ret_null');
  findDevAsm.const4(0, 0);
  findDevAsm.returnObject(0);

  // 4. private findMassStorageInterface(UsbDevice dev): UsbInterface
  // Prefers interfaceClass == 8 && interfaceProtocol == 0x50 (80 BBB), falling back to any class == 8
  // regs=9: v0..v6 locals, v7(this), v8(dev)
  const findIfaceAsm = new DalvikAsm();
  findIfaceAsm.const4(0, 0); // v0 = fallback (null)
  findIfaceAsm.invokeVirtual(M('Landroid/hardware/usb/UsbDevice;', 'getInterfaceCount', []), [8]);
  findIfaceAsm.moveResult(1); // v1 = count
  findIfaceAsm.const4(2, 0); // v2 = i = 0
  findIfaceAsm.label('loop');
  findIfaceAsm.ifGe(2, 1, 'done');
  findIfaceAsm.invokeVirtual(M('Landroid/hardware/usb/UsbDevice;', 'getInterface', ['I']), [8, 2]);
  findIfaceAsm.moveResultObject(3); // v3 = iface
  findIfaceAsm.invokeVirtual(M('Landroid/hardware/usb/UsbInterface;', 'getInterfaceClass', []), [3]);
  findIfaceAsm.moveResult(4);
  findIfaceAsm.const16(5, 8); // USB_CLASS_MASS_STORAGE = 8
  findIfaceAsm.ifNe(4, 5, 'next');
  findIfaceAsm.ifNez(0, 'check_proto');
  findIfaceAsm.moveObject(0, 3); // first class 8 candidate
  findIfaceAsm.label('check_proto');
  findIfaceAsm.invokeVirtual(M('Landroid/hardware/usb/UsbInterface;', 'getInterfaceProtocol', []), [3]);
  findIfaceAsm.moveResult(4);
  findIfaceAsm.const16(5, 80); // 0x50 Bulk-Only Transport
  findIfaceAsm.ifNe(4, 5, 'next');
  findIfaceAsm.returnObject(3);
  findIfaceAsm.label('next');
  findIfaceAsm.addIntLit8(2, 2, 1);
  findIfaceAsm.goto16('loop');
  findIfaceAsm.label('done');
  findIfaceAsm.returnObject(0);

  // 5. @JavascriptInterface getModuleInfo(): String — regs=5: v0..v3 locals, v4(this)
  const modInfoAsm = new DalvikAsm();
  modInfoAsm.tryStart();
  modInfoAsm.newInstance(0, T('Lorg/json/JSONObject;'));
  modInfoAsm.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [0]);
  modInfoAsm.constString(1, S('module'));
  modInfoAsm.constString(2, S('UsbManagerMassStorage'));
  modInfoAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [0, 1, 2]);
  modInfoAsm.constString(1, S('interfaceName'));
  modInfoAsm.constString(2, S('PlatyPiUsb'));
  modInfoAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [0, 1, 2]);
  modInfoAsm.constString(1, S('protocol'));
  modInfoAsm.constString(2, S('USB_CLASS_MASS_STORAGE_BBB_SCSI'));
  modInfoAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [0, 1, 2]);
  // usbServiceAvailable = (usbManager != null)
  modInfoAsm.constString(1, S('usbServiceAvailable'));
  modInfoAsm.igetObject(2, 4, F(bridgeDesc, 'usbManager', 'Landroid/hardware/usb/UsbManager;'));
  modInfoAsm.const4(3, 0);
  modInfoAsm.ifEqz(2, 'no_usb_mgr');
  modInfoAsm.const4(3, 1);
  modInfoAsm.label('no_usb_mgr');
  modInfoAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [0, 1, 3]);
  // sdkInt
  modInfoAsm.constString(1, S('sdkInt'));
  modInfoAsm.sget(2, F('Landroid/os/Build$VERSION;', 'SDK_INT', 'I'));
  modInfoAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [0, 1, 2]);
  // connected = (conn != null)
  modInfoAsm.constString(1, S('connected'));
  modInfoAsm.igetObject(2, 4, F(bridgeDesc, 'conn', 'Landroid/hardware/usb/UsbDeviceConnection;'));
  modInfoAsm.const4(3, 0);
  modInfoAsm.ifEqz(2, 'not_conn');
  modInfoAsm.const4(3, 1);
  modInfoAsm.label('not_conn');
  modInfoAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [0, 1, 3]);
  // deviceId
  modInfoAsm.constString(1, S('deviceId'));
  modInfoAsm.iget(2, 4, F(bridgeDesc, 'activeDeviceId', 'I'));
  modInfoAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [0, 1, 2]);
  modInfoAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'toString', []), [0]);
  modInfoAsm.moveResultObject(0);
  modInfoAsm.returnObject(0);
  modInfoAsm.label('catch_all');
  modInfoAsm.tryEndJumpHandler('catch_all');
  modInfoAsm.moveException(0);
  modInfoAsm.invokeVirtual(M('Ljava/lang/Throwable;', 'getMessage', []), [0]);
  modInfoAsm.moveResultObject(0);
  modInfoAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [4, 0]);
  modInfoAsm.moveResultObject(0);
  modInfoAsm.returnObject(0);

  // 6. @JavascriptInterface closeDevice(): String — regs=4: v0..v2 locals, v3(this)
  const closeDevAsm = new DalvikAsm();
  closeDevAsm.tryStart();
  closeDevAsm.igetObject(0, 3, F(bridgeDesc, 'conn', 'Landroid/hardware/usb/UsbDeviceConnection;'));
  closeDevAsm.ifEqz(0, 'clear_fields');
  closeDevAsm.igetObject(1, 3, F(bridgeDesc, 'iface', 'Landroid/hardware/usb/UsbInterface;'));
  closeDevAsm.ifEqz(1, 'do_close');
  closeDevAsm.invokeVirtual(
    M('Landroid/hardware/usb/UsbDeviceConnection;', 'releaseInterface', ['Landroid/hardware/usb/UsbInterface;']),
    [0, 1]
  );
  closeDevAsm.label('do_close');
  closeDevAsm.invokeVirtual(M('Landroid/hardware/usb/UsbDeviceConnection;', 'close', []), [0]);
  closeDevAsm.label('clear_fields');
  closeDevAsm.const4(0, 0);
  closeDevAsm.iputObject(0, 3, F(bridgeDesc, 'conn', 'Landroid/hardware/usb/UsbDeviceConnection;'));
  closeDevAsm.iputObject(0, 3, F(bridgeDesc, 'iface', 'Landroid/hardware/usb/UsbInterface;'));
  closeDevAsm.iputObject(0, 3, F(bridgeDesc, 'inEp', 'Landroid/hardware/usb/UsbEndpoint;'));
  closeDevAsm.iputObject(0, 3, F(bridgeDesc, 'outEp', 'Landroid/hardware/usb/UsbEndpoint;'));
  closeDevAsm.const4(0, -1);
  closeDevAsm.iput(0, 3, F(bridgeDesc, 'activeDeviceId', 'I'));
  closeDevAsm.newInstance(0, T('Lorg/json/JSONObject;'));
  closeDevAsm.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [0]);
  closeDevAsm.constString(1, S('ok'));
  closeDevAsm.const4(2, 1);
  closeDevAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [0, 1, 2]);
  closeDevAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'toString', []), [0]);
  closeDevAsm.moveResultObject(0);
  closeDevAsm.returnObject(0);
  closeDevAsm.label('catch_all');
  closeDevAsm.tryEndJumpHandler('catch_all');
  closeDevAsm.moveException(0);
  closeDevAsm.invokeVirtual(M('Ljava/lang/Throwable;', 'getMessage', []), [0]);
  closeDevAsm.moveResultObject(0);
  closeDevAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [3, 0]);
  closeDevAsm.moveResultObject(0);
  closeDevAsm.returnObject(0);

  const listDevClean = new DalvikAsm();
  // regs=13: v0..v11 locals, v12(this)
  // v0: JSONArray, v1: Iterator, v2: UsbDevice, v3: JSONObject, v4: msIface,
  // v5: epInAddr, v6: epOutAddr, v7: maxPkt, v8: epCount, v9: epIdx, v10..v11: scratch
  listDevClean.tryStart();
  listDevClean.igetObject(0, 12, F(bridgeDesc, 'usbManager', 'Landroid/hardware/usb/UsbManager;'));
  listDevClean.ifNez(0, 'has_mgr');
  listDevClean.constString(0, S('UsbManager unavailable'));
  listDevClean.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [12, 0]);
  listDevClean.moveResultObject(0);
  listDevClean.returnObject(0);

  listDevClean.label('has_mgr');
  listDevClean.newInstance(0, T('Lorg/json/JSONArray;'));
  listDevClean.invokeDirect(M('Lorg/json/JSONArray;', '<init>', []), [0]);
  listDevClean.igetObject(1, 12, F(bridgeDesc, 'usbManager', 'Landroid/hardware/usb/UsbManager;'));
  listDevClean.invokeVirtual(M('Landroid/hardware/usb/UsbManager;', 'getDeviceList', []), [1]);
  listDevClean.moveResultObject(1);
  listDevClean.ifEqz(1, 'finish_arr');
  listDevClean.invokeVirtual(M('Ljava/util/HashMap;', 'values', []), [1]);
  listDevClean.moveResultObject(1);
  listDevClean.invokeInterface(M('Ljava/util/Collection;', 'iterator', []), [1]);
  listDevClean.moveResultObject(1);

  listDevClean.label('dev_loop');
  listDevClean.invokeInterface(M('Ljava/util/Iterator;', 'hasNext', []), [1]);
  listDevClean.moveResult(10);
  listDevClean.ifEqz(10, 'finish_arr');
  listDevClean.invokeInterface(M('Ljava/util/Iterator;', 'next', []), [1]);
  listDevClean.moveResultObject(2);
  listDevClean.checkCast(2, T('Landroid/hardware/usb/UsbDevice;'));

  listDevClean.newInstance(3, T('Lorg/json/JSONObject;'));
  listDevClean.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [3]);

  for (const [jsonKey, getter] of [
    ['deviceId', 'getDeviceId'],
    ['vendorId', 'getVendorId'],
    ['productId', 'getProductId'],
  ] as const) {
    listDevClean.constString(10, S(jsonKey));
    listDevClean.invokeVirtual(M('Landroid/hardware/usb/UsbDevice;', getter, []), [2]);
    listDevClean.moveResult(11);
    listDevClean.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [3, 10, 11]);
  }

  for (const [jsonKey, getter, okLabel] of [
    ['deviceName', 'getDeviceName', 'dn_ok'],
    ['productName', 'getProductName', 'pn_ok'],
    ['manufacturerName', 'getManufacturerName', 'mn_ok'],
  ] as const) {
    listDevClean.constString(10, S(jsonKey));
    listDevClean.invokeVirtual(M('Landroid/hardware/usb/UsbDevice;', getter, []), [2]);
    listDevClean.moveResultObject(11);
    listDevClean.ifNez(11, okLabel);
    listDevClean.constString(11, S(''));
    listDevClean.label(okLabel);
    listDevClean.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [3, 10, 11]);
  }

  listDevClean.constString(10, S('hasPermission'));
  listDevClean.igetObject(11, 12, F(bridgeDesc, 'usbManager', 'Landroid/hardware/usb/UsbManager;'));
  listDevClean.invokeVirtual(
    M('Landroid/hardware/usb/UsbManager;', 'hasPermission', ['Landroid/hardware/usb/UsbDevice;']),
    [11, 2]
  );
  listDevClean.moveResult(11);
  listDevClean.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [3, 10, 11]);

  listDevClean.invokeDirect(
    M(bridgeDesc, 'findMassStorageInterface', ['Landroid/hardware/usb/UsbDevice;']),
    [12, 2]
  );
  listDevClean.moveResultObject(4); // v4 = msIface

  listDevClean.constString(10, S('massStorage'));
  listDevClean.const4(11, 0);
  listDevClean.ifEqz(4, 'not_ms');
  listDevClean.const4(11, 1);
  listDevClean.label('not_ms');
  listDevClean.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [3, 10, 11]);

  listDevClean.ifEqz(4, 'append_item');

  for (const [jsonKey, getter] of [
    ['interfaceId', 'getId'],
    ['interfaceClass', 'getInterfaceClass'],
    ['interfaceSubclass', 'getInterfaceSubclass'],
    ['interfaceProtocol', 'getInterfaceProtocol'],
  ] as const) {
    listDevClean.constString(10, S(jsonKey));
    listDevClean.invokeVirtual(M('Landroid/hardware/usb/UsbInterface;', getter, []), [4]);
    listDevClean.moveResult(11);
    listDevClean.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [3, 10, 11]);
  }

  listDevClean.const4(5, -1); // inEndpoint
  listDevClean.const4(6, -1); // outEndpoint
  listDevClean.const4(7, 0); // maxPacketSize
  listDevClean.invokeVirtual(M('Landroid/hardware/usb/UsbInterface;', 'getEndpointCount', []), [4]);
  listDevClean.moveResult(8);
  listDevClean.const4(9, 0);

  listDevClean.label('ep_loop');
  listDevClean.ifGe(9, 8, 'ep_done');
  listDevClean.invokeVirtual(M('Landroid/hardware/usb/UsbInterface;', 'getEndpoint', ['I']), [4, 9]);
  listDevClean.moveResultObject(2); // reuse v2 (ep) safely — done with UsbDevice!
  listDevClean.invokeVirtual(M('Landroid/hardware/usb/UsbEndpoint;', 'getType', []), [2]);
  listDevClean.moveResult(10);
  listDevClean.const4(11, 2); // USB_ENDPOINT_XFER_BULK = 2
  listDevClean.ifNe(10, 11, 'ep_next');
  listDevClean.invokeVirtual(M('Landroid/hardware/usb/UsbEndpoint;', 'getMaxPacketSize', []), [2]);
  listDevClean.moveResult(7);
  listDevClean.invokeVirtual(M('Landroid/hardware/usb/UsbEndpoint;', 'getDirection', []), [2]);
  listDevClean.moveResult(10);
  listDevClean.invokeVirtual(M('Landroid/hardware/usb/UsbEndpoint;', 'getAddress', []), [2]);
  listDevClean.moveResult(11);
  listDevClean.ifNez(10, 'ep_is_in');
  listDevClean.move(6, 11);
  listDevClean.goto16('ep_next');
  listDevClean.label('ep_is_in');
  listDevClean.move(5, 11);
  listDevClean.label('ep_next');
  listDevClean.addIntLit8(9, 9, 1);
  listDevClean.goto16('ep_loop');

  listDevClean.label('ep_done');
  listDevClean.constString(10, S('inEndpoint'));
  listDevClean.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [3, 10, 5]);
  listDevClean.constString(10, S('outEndpoint'));
  listDevClean.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [3, 10, 6]);
  listDevClean.constString(10, S('maxPacketSize'));
  listDevClean.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [3, 10, 7]);

  listDevClean.label('append_item');
  listDevClean.invokeVirtual(M('Lorg/json/JSONArray;', 'put', ['Ljava/lang/Object;']), [0, 3]);
  listDevClean.goto16('dev_loop');

  listDevClean.label('finish_arr');
  listDevClean.newInstance(3, T('Lorg/json/JSONObject;'));
  listDevClean.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [3]);
  listDevClean.constString(10, S('ok'));
  listDevClean.const4(11, 1);
  listDevClean.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [3, 10, 11]);
  listDevClean.constString(10, S('devices'));
  listDevClean.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [3, 10, 0]);
  listDevClean.invokeVirtual(M('Lorg/json/JSONObject;', 'toString', []), [3]);
  listDevClean.moveResultObject(0);
  listDevClean.returnObject(0);

  listDevClean.label('catch_all');
  listDevClean.tryEndJumpHandler('catch_all');
  listDevClean.moveException(0);
  listDevClean.invokeVirtual(M('Ljava/lang/Throwable;', 'getMessage', []), [0]);
  listDevClean.moveResultObject(0);
  listDevClean.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [12, 0]);
  listDevClean.moveResultObject(0);
  listDevClean.returnObject(0);

  // 8. @JavascriptInterface requestDevicePermission(int deviceId): String
  // regs=9: v0..v6 locals, v7(this), v8(deviceId)
  const reqPermAsm = new DalvikAsm();
  reqPermAsm.tryStart();
  reqPermAsm.invokeDirect(M(bridgeDesc, 'findUsbDevice', ['I']), [7, 8]);
  reqPermAsm.moveResultObject(0); // v0 = dev
  reqPermAsm.ifNez(0, 'found_dev');
  reqPermAsm.constString(0, S('USB device not found'));
  reqPermAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [7, 0]);
  reqPermAsm.moveResultObject(0);
  reqPermAsm.returnObject(0);

  reqPermAsm.label('found_dev');
  reqPermAsm.igetObject(1, 7, F(bridgeDesc, 'usbManager', 'Landroid/hardware/usb/UsbManager;'));
  reqPermAsm.invokeVirtual(
    M('Landroid/hardware/usb/UsbManager;', 'hasPermission', ['Landroid/hardware/usb/UsbDevice;']),
    [1, 0]
  );
  reqPermAsm.moveResult(2);
  reqPermAsm.ifEqz(2, 'need_prompt');

  // Already granted
  reqPermAsm.newInstance(3, T('Lorg/json/JSONObject;'));
  reqPermAsm.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [3]);
  reqPermAsm.constString(4, S('ok'));
  reqPermAsm.const4(5, 1);
  reqPermAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [3, 4, 5]);
  reqPermAsm.constString(4, S('granted'));
  reqPermAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [3, 4, 5]);
  reqPermAsm.constString(4, S('requested'));
  reqPermAsm.const4(5, 0);
  reqPermAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [3, 4, 5]);
  reqPermAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'toString', []), [3]);
  reqPermAsm.moveResultObject(0);
  reqPermAsm.returnObject(0);

  reqPermAsm.label('need_prompt');
  // Explicit intent required for Android 14 FLAG_MUTABLE PendingIntent!
  reqPermAsm.newInstance(2, T('Landroid/content/Intent;'));
  reqPermAsm.constString(3, S(permissionAction));
  reqPermAsm.invokeDirect(M('Landroid/content/Intent;', '<init>', ['Ljava/lang/String;']), [2, 3]);
  reqPermAsm.igetObject(3, 7, F(bridgeDesc, 'ctx', 'Landroid/content/Context;'));
  reqPermAsm.invokeVirtual(M('Landroid/content/Context;', 'getPackageName', []), [3]);
  reqPermAsm.moveResultObject(4);
  reqPermAsm.invokeVirtual(M('Landroid/content/Intent;', 'setPackage', ['Ljava/lang/String;']), [2, 4]);

  // flags = SDK_INT >= 31 ? (FLAG_UPDATE_CURRENT | FLAG_MUTABLE = 0x0a000000) : 0x08000000
  reqPermAsm.sget(4, F('Landroid/os/Build$VERSION;', 'SDK_INT', 'I'));
  reqPermAsm.const16(5, 31);
  reqPermAsm.const32(6, 0x08000000);
  reqPermAsm.ifLt(4, 5, 'flags_ready');
  reqPermAsm.const32(6, 0x0a000000);
  reqPermAsm.label('flags_ready');
  reqPermAsm.const4(4, 0); // requestCode = 0
  reqPermAsm.invokeStatic(
    M('Landroid/app/PendingIntent;', 'getBroadcast', [
      'Landroid/content/Context;',
      'I',
      'Landroid/content/Intent;',
      'I',
    ]),
    [3, 4, 2, 6]
  );
  reqPermAsm.moveResultObject(2); // v2 = PendingIntent
  reqPermAsm.invokeVirtual(
    M('Landroid/hardware/usb/UsbManager;', 'requestPermission', [
      'Landroid/hardware/usb/UsbDevice;',
      'Landroid/app/PendingIntent;',
    ]),
    [1, 0, 2]
  );

  reqPermAsm.newInstance(3, T('Lorg/json/JSONObject;'));
  reqPermAsm.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [3]);
  reqPermAsm.constString(4, S('ok'));
  reqPermAsm.const4(5, 1);
  reqPermAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [3, 4, 5]);
  reqPermAsm.constString(4, S('granted'));
  reqPermAsm.const4(6, 0);
  reqPermAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [3, 4, 6]);
  reqPermAsm.constString(4, S('requested'));
  reqPermAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [3, 4, 5]);
  reqPermAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'toString', []), [3]);
  reqPermAsm.moveResultObject(0);
  reqPermAsm.returnObject(0);

  reqPermAsm.label('catch_all');
  reqPermAsm.tryEndJumpHandler('catch_all');
  reqPermAsm.moveException(0);
  reqPermAsm.invokeVirtual(M('Ljava/lang/Throwable;', 'getMessage', []), [0]);
  reqPermAsm.moveResultObject(0);
  reqPermAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [7, 0]);
  reqPermAsm.moveResultObject(0);
  reqPermAsm.returnObject(0);

  // 9. @JavascriptInterface openDevice(int deviceId): String
  // regs=12: v0..v9 locals, v10(this), v11(deviceId)
  // v0: dev, v1: usbManager, v2: msIface, v3: inEp, v4: outEp, v5: epCount, v6: idx, v7: ep, v8..v9: tmp
  const openDevAsm = new DalvikAsm();
  openDevAsm.tryStart();
  openDevAsm.invokeVirtual(M(bridgeDesc, 'closeDevice', []), [10]);
  openDevAsm.invokeDirect(M(bridgeDesc, 'findUsbDevice', ['I']), [10, 11]);
  openDevAsm.moveResultObject(0); // v0 = dev
  openDevAsm.ifNez(0, 'has_dev');
  openDevAsm.constString(0, S('USB device not found'));
  openDevAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [10, 0]);
  openDevAsm.moveResultObject(0);
  openDevAsm.returnObject(0);

  openDevAsm.label('has_dev');
  openDevAsm.igetObject(1, 10, F(bridgeDesc, 'usbManager', 'Landroid/hardware/usb/UsbManager;'));
  openDevAsm.invokeVirtual(
    M('Landroid/hardware/usb/UsbManager;', 'hasPermission', ['Landroid/hardware/usb/UsbDevice;']),
    [1, 0]
  );
  openDevAsm.moveResult(8);
  openDevAsm.ifNez(8, 'has_perm');
  openDevAsm.constString(0, S('USB permission not granted yet'));
  openDevAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [10, 0]);
  openDevAsm.moveResultObject(0);
  openDevAsm.returnObject(0);

  openDevAsm.label('has_perm');
  openDevAsm.invokeDirect(
    M(bridgeDesc, 'findMassStorageInterface', ['Landroid/hardware/usb/UsbDevice;']),
    [10, 0]
  );
  openDevAsm.moveResultObject(2); // v2 = msIface
  openDevAsm.ifNez(2, 'has_iface');
  openDevAsm.label('no_ms_iface');
  openDevAsm.constString(0, S('No USB Mass Storage (Bulk-Only Transport) interface found on device'));
  openDevAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [10, 0]);
  openDevAsm.moveResultObject(0);
  openDevAsm.returnObject(0);

  openDevAsm.label('has_iface');
  openDevAsm.const4(3, 0); // inEp
  openDevAsm.const4(4, 0); // outEp
  openDevAsm.invokeVirtual(M('Landroid/hardware/usb/UsbInterface;', 'getEndpointCount', []), [2]);
  openDevAsm.moveResult(5);
  openDevAsm.const4(6, 0);
  openDevAsm.label('ep_loop');
  openDevAsm.ifGe(6, 5, 'ep_checked');
  openDevAsm.invokeVirtual(M('Landroid/hardware/usb/UsbInterface;', 'getEndpoint', ['I']), [2, 6]);
  openDevAsm.moveResultObject(7);
  openDevAsm.invokeVirtual(M('Landroid/hardware/usb/UsbEndpoint;', 'getType', []), [7]);
  openDevAsm.moveResult(8);
  openDevAsm.const4(9, 2); // BULK
  openDevAsm.ifNe(8, 9, 'ep_next');
  openDevAsm.invokeVirtual(M('Landroid/hardware/usb/UsbEndpoint;', 'getDirection', []), [7]);
  openDevAsm.moveResult(8);
  openDevAsm.ifNez(8, 'ep_in');
  openDevAsm.moveObject(4, 7);
  openDevAsm.goto16('ep_next');
  openDevAsm.label('ep_in');
  openDevAsm.moveObject(3, 7);
  openDevAsm.label('ep_next');
  openDevAsm.addIntLit8(6, 6, 1);
  openDevAsm.goto16('ep_loop');

  openDevAsm.label('ep_checked');
  openDevAsm.ifEqz(3, 'no_ms_iface');
  openDevAsm.ifEqz(4, 'no_ms_iface');

  // openDevice(dev)
  openDevAsm.invokeVirtual(
    M('Landroid/hardware/usb/UsbManager;', 'openDevice', ['Landroid/hardware/usb/UsbDevice;']),
    [1, 0]
  );
  openDevAsm.moveResultObject(5); // v5 = conn
  openDevAsm.ifNez(5, 'conn_ok');
  openDevAsm.constString(0, S('UsbManager.openDevice returned null'));
  openDevAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [10, 0]);
  openDevAsm.moveResultObject(0);
  openDevAsm.returnObject(0);

  openDevAsm.label('conn_ok');
  openDevAsm.const4(8, 1);
  openDevAsm.invokeVirtual(
    M('Landroid/hardware/usb/UsbDeviceConnection;', 'claimInterface', ['Landroid/hardware/usb/UsbInterface;', 'Z']),
    [5, 2, 8]
  );
  openDevAsm.moveResult(8);
  openDevAsm.ifNez(8, 'claimed');
  openDevAsm.invokeVirtual(M('Landroid/hardware/usb/UsbDeviceConnection;', 'close', []), [5]);
  openDevAsm.constString(0, S('UsbDeviceConnection.claimInterface failed'));
  openDevAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [10, 0]);
  openDevAsm.moveResultObject(0);
  openDevAsm.returnObject(0);

  openDevAsm.label('claimed');
  openDevAsm.iputObject(5, 10, F(bridgeDesc, 'conn', 'Landroid/hardware/usb/UsbDeviceConnection;'));
  openDevAsm.iputObject(2, 10, F(bridgeDesc, 'iface', 'Landroid/hardware/usb/UsbInterface;'));
  openDevAsm.iputObject(3, 10, F(bridgeDesc, 'inEp', 'Landroid/hardware/usb/UsbEndpoint;'));
  openDevAsm.iputObject(4, 10, F(bridgeDesc, 'outEp', 'Landroid/hardware/usb/UsbEndpoint;'));
  openDevAsm.iput(11, 10, F(bridgeDesc, 'activeDeviceId', 'I'));

  openDevAsm.newInstance(6, T('Lorg/json/JSONObject;'));
  openDevAsm.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [6]);
  openDevAsm.constString(8, S('ok'));
  openDevAsm.const4(9, 1);
  openDevAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [6, 8, 9]);
  openDevAsm.constString(8, S('deviceId'));
  openDevAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [6, 8, 11]);
  openDevAsm.constString(8, S('maxPacketSize'));
  openDevAsm.invokeVirtual(M('Landroid/hardware/usb/UsbEndpoint;', 'getMaxPacketSize', []), [4]);
  openDevAsm.moveResult(9);
  openDevAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [6, 8, 9]);
  openDevAsm.constString(8, S('inEndpoint'));
  openDevAsm.invokeVirtual(M('Landroid/hardware/usb/UsbEndpoint;', 'getAddress', []), [3]);
  openDevAsm.moveResult(9);
  openDevAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [6, 8, 9]);
  openDevAsm.constString(8, S('outEndpoint'));
  openDevAsm.invokeVirtual(M('Landroid/hardware/usb/UsbEndpoint;', 'getAddress', []), [4]);
  openDevAsm.moveResult(9);
  openDevAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [6, 8, 9]);
  openDevAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'toString', []), [6]);
  openDevAsm.moveResultObject(0);
  openDevAsm.returnObject(0);

  openDevAsm.label('catch_all');
  openDevAsm.tryEndJumpHandler('catch_all');
  openDevAsm.moveException(0);
  openDevAsm.invokeVirtual(M('Ljava/lang/Throwable;', 'getMessage', []), [0]);
  openDevAsm.moveResultObject(0);
  openDevAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [10, 0]);
  openDevAsm.moveResultObject(0);
  openDevAsm.returnObject(0);

  // 10. @JavascriptInterface scsiBbbExchange(String cbwB64, String dataOutB64, int expectedInLen, int timeoutMs): String
  // regs=16: v0..v10 locals, v11(this), v12(cbwB64), v13(dataOutB64), v14(expectedInLen), v15(timeoutMs)
  // Wait: arraylength opcode 0x21 works on v0..v15! Let's map locals cleanly:
  // v0: conn, v1: outEp, v2: inEp, v3: bytes/tmp, v4: len/tmp, v5: cbwSent,
  // v6: dataTransferred, v7: dataInB64, v8: cswRead, v9: cswB64, v10: tmpObj
  const scsiAsm = new DalvikAsm();
  scsiAsm.tryStart();
  scsiAsm.igetObject(0, 11, F(bridgeDesc, 'conn', 'Landroid/hardware/usb/UsbDeviceConnection;'));
  scsiAsm.igetObject(1, 11, F(bridgeDesc, 'outEp', 'Landroid/hardware/usb/UsbEndpoint;'));
  scsiAsm.igetObject(2, 11, F(bridgeDesc, 'inEp', 'Landroid/hardware/usb/UsbEndpoint;'));
  scsiAsm.ifEqz(0, 'not_open');
  scsiAsm.ifEqz(1, 'not_open');
  scsiAsm.ifNez(2, 'is_open');
  scsiAsm.label('not_open');
  scsiAsm.constString(3, S('No open USB Mass Storage device'));
  scsiAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [11, 3]);
  scsiAsm.moveResultObject(3);
  scsiAsm.returnObject(3);

  scsiAsm.label('is_open');
  // Decode CBW & send over outEp
  scsiAsm.const4(3, 0); // Base64.DEFAULT = 0
  scsiAsm.invokeStatic(M('Landroid/util/Base64;', 'decode', ['Ljava/lang/String;', 'I']), [12, 3]);
  scsiAsm.moveResultObject(3); // v3 = cbwBytes
  // v4 = cbwBytes.length
  scsiAsm.words.push(0x21 | (4 << 8) | (3 << 12)); // array-length v4, v3
  scsiAsm.invokeVirtual(
    M('Landroid/hardware/usb/UsbDeviceConnection;', 'bulkTransfer', [
      'Landroid/hardware/usb/UsbEndpoint;',
      '[B',
      'I',
      'I',
    ]),
    [0, 1, 3, 4, 15]
  );
  scsiAsm.moveResult(5); // v5 = cbwSent
  scsiAsm.ifGez(5, 'cbw_ok');
  scsiAsm.constString(3, S('CBW bulkTransfer failed'));
  scsiAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [11, 3]);
  scsiAsm.moveResultObject(3);
  scsiAsm.returnObject(3);

  scsiAsm.label('cbw_ok');
  scsiAsm.const4(6, 0); // dataTransferred = 0
  scsiAsm.constString(7, S('')); // dataInB64 = ""

  // Check if dataOutB64 non-null & non-empty
  scsiAsm.ifEqz(13, 'check_in');
  scsiAsm.invokeVirtual(M('Ljava/lang/String;', 'length', []), [13]);
  scsiAsm.moveResult(3);
  scsiAsm.ifLez(3, 'check_in');

  // Data OUT phase
  scsiAsm.const4(3, 0);
  scsiAsm.invokeStatic(M('Landroid/util/Base64;', 'decode', ['Ljava/lang/String;', 'I']), [13, 3]);
  scsiAsm.moveResultObject(3); // v3 = dataOutBytes
  scsiAsm.words.push(0x21 | (4 << 8) | (3 << 12)); // array-length v4, v3
  scsiAsm.invokeVirtual(
    M('Landroid/hardware/usb/UsbDeviceConnection;', 'bulkTransfer', [
      'Landroid/hardware/usb/UsbEndpoint;',
      '[B',
      'I',
      'I',
    ]),
    [0, 1, 3, 4, 15]
  );
  scsiAsm.moveResult(6);
  scsiAsm.goto16('read_csw');

  // Data IN phase
  scsiAsm.label('check_in');
  scsiAsm.ifLez(14, 'read_csw');
  scsiAsm.newArray(3, 14, T('[B'));
  scsiAsm.invokeVirtual(
    M('Landroid/hardware/usb/UsbDeviceConnection;', 'bulkTransfer', [
      'Landroid/hardware/usb/UsbEndpoint;',
      '[B',
      'I',
      'I',
    ]),
    [0, 2, 3, 14, 15]
  );
  scsiAsm.moveResult(6);
  scsiAsm.ifLez(6, 'read_csw');
  scsiAsm.const4(4, 0); // offset = 0
  scsiAsm.const4(10, 2); // Base64.NO_WRAP = 2
  scsiAsm.invokeStatic(
    M('Landroid/util/Base64;', 'encodeToString', ['[B', 'I', 'I', 'I']),
    [3, 4, 6, 10]
  );
  scsiAsm.moveResultObject(7);

  // CSW phase (13 bytes IN)
  scsiAsm.label('read_csw');
  scsiAsm.const16(4, 13);
  scsiAsm.newArray(3, 4, T('[B'));
  scsiAsm.invokeVirtual(
    M('Landroid/hardware/usb/UsbDeviceConnection;', 'bulkTransfer', [
      'Landroid/hardware/usb/UsbEndpoint;',
      '[B',
      'I',
      'I',
    ]),
    [0, 2, 3, 4, 15]
  );
  scsiAsm.moveResult(8); // v8 = cswRead
  scsiAsm.constString(9, S(''));
  scsiAsm.ifLez(8, 'build_resp');
  scsiAsm.const4(4, 0);
  scsiAsm.const4(10, 2);
  scsiAsm.invokeStatic(
    M('Landroid/util/Base64;', 'encodeToString', ['[B', 'I', 'I', 'I']),
    [3, 4, 8, 10]
  );
  scsiAsm.moveResultObject(9);

  scsiAsm.label('build_resp');
  scsiAsm.newInstance(3, T('Lorg/json/JSONObject;'));
  scsiAsm.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [3]);
  scsiAsm.constString(4, S('ok'));
  scsiAsm.const4(10, 1);
  scsiAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [3, 4, 10]);
  scsiAsm.constString(4, S('cbwSent'));
  scsiAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [3, 4, 5]);
  scsiAsm.constString(4, S('dataTransferred'));
  scsiAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [3, 4, 6]);
  scsiAsm.constString(4, S('cswRead'));
  scsiAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [3, 4, 8]);
  scsiAsm.constString(4, S('dataBase64'));
  scsiAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [3, 4, 7]);
  scsiAsm.constString(4, S('cswBase64'));
  scsiAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [3, 4, 9]);
  scsiAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'toString', []), [3]);
  scsiAsm.moveResultObject(3);
  scsiAsm.returnObject(3);

  scsiAsm.label('catch_all');
  scsiAsm.tryEndJumpHandler('catch_all');
  scsiAsm.moveException(3);
  scsiAsm.invokeVirtual(M('Ljava/lang/Throwable;', 'getMessage', []), [3]);
  scsiAsm.moveResultObject(3);
  scsiAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [11, 3]);
  scsiAsm.moveResultObject(3);
  scsiAsm.returnObject(3);

  // 11. @JavascriptInterface beginFileSave(String filename, String mimeType): String
  const beginSaveAsm = new DalvikAsm();
  // regs=10: v0..v6 locals, v7(this), v8(filename), v9(mimeType)
  // Step 1: safely close any previously open stream
  beginSaveAsm.tryStart();
  beginSaveAsm.igetObject(0, 7, F(bridgeDesc, 'activeSaveOs', 'Ljava/io/OutputStream;'));
  beginSaveAsm.ifEqz(0, 'begin_after_close');
  beginSaveAsm.invokeVirtual(M('Ljava/io/OutputStream;', 'close', []), [0]);
  beginSaveAsm.label('begin_after_close');
  beginSaveAsm.goto16('begin_clear_prev');
  beginSaveAsm.label('begin_close_catch');
  beginSaveAsm.tryEndJumpHandler('begin_close_catch');
  beginSaveAsm.moveException(0);
  beginSaveAsm.label('begin_clear_prev');
  beginSaveAsm.const4(0, 0);
  beginSaveAsm.iputObject(0, 7, F(bridgeDesc, 'activeSaveOs', 'Ljava/io/OutputStream;'));
  beginSaveAsm.iputObject(0, 7, F(bridgeDesc, 'activeSaveFile', 'Ljava/io/File;'));
  beginSaveAsm.iputObject(0, 7, F(bridgeDesc, 'activeSavePath', 'Ljava/lang/String;'));

  // Step 2: sanitize filename via new File(filename).getName() and mimeType default
  beginSaveAsm.ifNez(8, 'begin_have_raw_name');
  beginSaveAsm.constString(8, S('platypi-download.bin'));
  beginSaveAsm.label('begin_have_raw_name');
  beginSaveAsm.newInstance(0, T('Ljava/io/File;'));
  beginSaveAsm.invokeDirect(M('Ljava/io/File;', '<init>', ['Ljava/lang/String;']), [0, 8]);
  beginSaveAsm.invokeVirtual(M('Ljava/io/File;', 'getName', []), [0]);
  beginSaveAsm.moveResultObject(8);
  beginSaveAsm.ifEqz(8, 'begin_default_name');
  beginSaveAsm.invokeVirtual(M('Ljava/lang/String;', 'length', []), [8]);
  beginSaveAsm.moveResult(0);
  beginSaveAsm.ifNez(0, 'begin_check_mime');
  beginSaveAsm.label('begin_default_name');
  beginSaveAsm.constString(8, S('platypi-download.bin'));

  beginSaveAsm.label('begin_check_mime');
  beginSaveAsm.ifEqz(9, 'begin_default_mime');
  beginSaveAsm.invokeVirtual(M('Ljava/lang/String;', 'length', []), [9]);
  beginSaveAsm.moveResult(0);
  beginSaveAsm.ifNez(0, 'begin_try_mediastore');
  beginSaveAsm.label('begin_default_mime');
  beginSaveAsm.constString(9, S('application/octet-stream'));

  // Step 3: Android 10-15 (API >= 29) Scoped Storage MediaStore.Downloads (visible in Files -> Downloads, zero permissions!)
  beginSaveAsm.label('begin_try_mediastore');
  beginSaveAsm.sget(0, F('Landroid/os/Build$VERSION;', 'SDK_INT', 'I'));
  beginSaveAsm.const16(1, 29);
  beginSaveAsm.ifLt(0, 1, 'begin_legacy_public');

  beginSaveAsm.tryStart();
  beginSaveAsm.newInstance(0, T('Landroid/content/ContentValues;'));
  beginSaveAsm.invokeDirect(M('Landroid/content/ContentValues;', '<init>', []), [0]);
  beginSaveAsm.constString(1, S('_display_name'));
  beginSaveAsm.invokeVirtual(
    M('Landroid/content/ContentValues;', 'put', ['Ljava/lang/String;', 'Ljava/lang/String;']),
    [0, 1, 8]
  );
  beginSaveAsm.constString(1, S('mime_type'));
  beginSaveAsm.invokeVirtual(
    M('Landroid/content/ContentValues;', 'put', ['Ljava/lang/String;', 'Ljava/lang/String;']),
    [0, 1, 9]
  );
  beginSaveAsm.constString(1, S('relative_path'));
  beginSaveAsm.constString(2, S('Download/'));
  beginSaveAsm.invokeVirtual(
    M('Landroid/content/ContentValues;', 'put', ['Ljava/lang/String;', 'Ljava/lang/String;']),
    [0, 1, 2]
  );

  beginSaveAsm.igetObject(1, 7, F(bridgeDesc, 'ctx', 'Landroid/content/Context;'));
  beginSaveAsm.invokeVirtual(
    M('Landroid/content/Context;', 'getContentResolver', []),
    [1]
  );
  beginSaveAsm.moveResultObject(1); // v1 = ContentResolver
  beginSaveAsm.sgetObject(2, F('Landroid/provider/MediaStore$Downloads;', 'EXTERNAL_CONTENT_URI', 'Landroid/net/Uri;'));
  beginSaveAsm.invokeVirtual(
    M('Landroid/content/ContentResolver;', 'insert', ['Landroid/net/Uri;', 'Landroid/content/ContentValues;']),
    [1, 2, 0]
  );
  beginSaveAsm.moveResultObject(3); // v3 = Uri
  beginSaveAsm.ifEqz(3, 'begin_ms_fallback');
  beginSaveAsm.invokeVirtual(
    M('Landroid/content/ContentResolver;', 'openOutputStream', ['Landroid/net/Uri;']),
    [1, 3]
  );
  beginSaveAsm.moveResultObject(4); // v4 = OutputStream
  beginSaveAsm.ifEqz(4, 'begin_ms_fallback');

  beginSaveAsm.constString(2, S('Download/'));
  beginSaveAsm.invokeVirtual(M('Ljava/lang/String;', 'concat', ['Ljava/lang/String;']), [2, 8]);
  beginSaveAsm.moveResultObject(5); // v5 = "Download/<filename>"
  beginSaveAsm.const4(1, 0); // activeSaveFile = null (already indexed by MediaStore)
  beginSaveAsm.constString(6, S('mediastore'));
  beginSaveAsm.goto16('begin_write_ok');

  beginSaveAsm.label('begin_ms_fallback');
  beginSaveAsm.goto16('begin_legacy_public');
  beginSaveAsm.label('begin_mediastore_catch');
  beginSaveAsm.tryEndJumpHandler('begin_mediastore_catch');
  beginSaveAsm.moveException(0);

  // Step 4: Android 7-9 public Downloads fallback
  beginSaveAsm.label('begin_legacy_public');
  beginSaveAsm.tryStart();
  beginSaveAsm.constString(0, S('Download'));
  beginSaveAsm.invokeStatic(
    M('Landroid/os/Environment;', 'getExternalStoragePublicDirectory', ['Ljava/lang/String;']),
    [0]
  );
  beginSaveAsm.moveResultObject(0);
  beginSaveAsm.invokeVirtual(M('Ljava/io/File;', 'mkdirs', []), [0]);
  beginSaveAsm.moveResult(1);
  beginSaveAsm.newInstance(1, T('Ljava/io/File;'));
  beginSaveAsm.invokeDirect(
    M('Ljava/io/File;', '<init>', ['Ljava/io/File;', 'Ljava/lang/String;']),
    [1, 0, 8]
  );
  beginSaveAsm.newInstance(4, T('Ljava/io/FileOutputStream;'));
  beginSaveAsm.invokeDirect(
    M('Ljava/io/FileOutputStream;', '<init>', ['Ljava/io/File;']),
    [4, 1]
  );
  beginSaveAsm.invokeVirtual(M('Ljava/io/File;', 'getAbsolutePath', []), [1]);
  beginSaveAsm.moveResultObject(5);
  beginSaveAsm.constString(6, S('public-file'));
  beginSaveAsm.goto16('begin_write_ok');

  // Step 5: Final app-scoped external Download dir fallback
  beginSaveAsm.label('begin_public_catch');
  beginSaveAsm.tryEndJumpHandler('begin_public_catch');
  beginSaveAsm.moveException(0);
  beginSaveAsm.tryStart();
  beginSaveAsm.igetObject(0, 7, F(bridgeDesc, 'ctx', 'Landroid/content/Context;'));
  beginSaveAsm.constString(1, S('Download'));
  beginSaveAsm.invokeVirtual(
    M('Landroid/content/Context;', 'getExternalFilesDir', ['Ljava/lang/String;']),
    [0, 1]
  );
  beginSaveAsm.moveResultObject(0);
  beginSaveAsm.ifNez(0, 'begin_scoped_have_dir');
  beginSaveAsm.igetObject(0, 7, F(bridgeDesc, 'ctx', 'Landroid/content/Context;'));
  beginSaveAsm.invokeVirtual(M('Landroid/content/Context;', 'getFilesDir', []), [0]);
  beginSaveAsm.moveResultObject(0);

  beginSaveAsm.label('begin_scoped_have_dir');
  beginSaveAsm.invokeVirtual(M('Ljava/io/File;', 'mkdirs', []), [0]);
  beginSaveAsm.moveResult(1);
  beginSaveAsm.newInstance(1, T('Ljava/io/File;'));
  beginSaveAsm.invokeDirect(
    M('Ljava/io/File;', '<init>', ['Ljava/io/File;', 'Ljava/lang/String;']),
    [1, 0, 8]
  );
  beginSaveAsm.newInstance(4, T('Ljava/io/FileOutputStream;'));
  beginSaveAsm.invokeDirect(
    M('Ljava/io/FileOutputStream;', '<init>', ['Ljava/io/File;']),
    [4, 1]
  );
  beginSaveAsm.invokeVirtual(M('Ljava/io/File;', 'getAbsolutePath', []), [1]);
  beginSaveAsm.moveResultObject(5);
  beginSaveAsm.constString(6, S('app-private'));
  beginSaveAsm.goto16('begin_write_ok');

  beginSaveAsm.label('begin_save_catch');
  beginSaveAsm.tryEndJumpHandler('begin_save_catch');
  beginSaveAsm.moveException(0);
  beginSaveAsm.invokeVirtual(M('Ljava/lang/Throwable;', 'getMessage', []), [0]);
  beginSaveAsm.moveResultObject(0);
  beginSaveAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [7, 0]);
  beginSaveAsm.moveResultObject(0);
  beginSaveAsm.returnObject(0);

  beginSaveAsm.label('begin_write_ok');
  // Expects v4=OutputStream, v1=File|null, v5=displayPath, v6=storageKind
  beginSaveAsm.iputObject(4, 7, F(bridgeDesc, 'activeSaveOs', 'Ljava/io/OutputStream;'));
  beginSaveAsm.iputObject(1, 7, F(bridgeDesc, 'activeSaveFile', 'Ljava/io/File;'));
  beginSaveAsm.iputObject(5, 7, F(bridgeDesc, 'activeSavePath', 'Ljava/lang/String;'));
  beginSaveAsm.const4(3, 0);
  beginSaveAsm.iput(3, 7, F(bridgeDesc, 'activeSaveBytes', 'I'));

  beginSaveAsm.newInstance(3, T('Lorg/json/JSONObject;'));
  beginSaveAsm.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [3]);
  beginSaveAsm.constString(4, S('ok'));
  beginSaveAsm.const4(0, 1);
  beginSaveAsm.invokeVirtual(
    M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']),
    [3, 4, 0]
  );
  beginSaveAsm.moveResultObject(0);
  beginSaveAsm.constString(4, S('path'));
  beginSaveAsm.invokeVirtual(
    M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']),
    [3, 4, 5]
  );
  beginSaveAsm.moveResultObject(0);
  beginSaveAsm.constString(4, S('storage'));
  beginSaveAsm.invokeVirtual(
    M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']),
    [3, 4, 6]
  );
  beginSaveAsm.moveResultObject(0);
  beginSaveAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'toString', []), [3]);
  beginSaveAsm.moveResultObject(0);
  beginSaveAsm.returnObject(0);

  // 12. @JavascriptInterface appendFileChunk(String chunkBase64): String
  const appendChunkAsm = new DalvikAsm();
  // regs=7: v0..v4 locals, v5(this), v6(chunkBase64)
  appendChunkAsm.tryStart();
  appendChunkAsm.igetObject(0, 5, F(bridgeDesc, 'activeSaveOs', 'Ljava/io/OutputStream;'));
  appendChunkAsm.ifNez(0, 'has_active_fos');
  appendChunkAsm.constString(1, S('No active save file'));
  appendChunkAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [5, 1]);
  appendChunkAsm.moveResultObject(0);
  appendChunkAsm.returnObject(0);

  appendChunkAsm.label('has_active_fos');
  appendChunkAsm.const4(1, 0); // Base64.DEFAULT = 0
  appendChunkAsm.invokeStatic(
    M('Landroid/util/Base64;', 'decode', ['Ljava/lang/String;', 'I']),
    [6, 1]
  );
  appendChunkAsm.moveResultObject(1); // v1 = data byte[]
  appendChunkAsm.invokeVirtual(
    M('Ljava/io/OutputStream;', 'write', ['[B']),
    [0, 1]
  );
  appendChunkAsm.arrayLength(2, 1); // v2 = data.length
  appendChunkAsm.iget(3, 5, F(bridgeDesc, 'activeSaveBytes', 'I'));
  appendChunkAsm.addInt(3, 3, 2);
  appendChunkAsm.iput(3, 5, F(bridgeDesc, 'activeSaveBytes', 'I'));

  appendChunkAsm.newInstance(4, T('Lorg/json/JSONObject;'));
  appendChunkAsm.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [4]);
  appendChunkAsm.constString(1, S('ok'));
  appendChunkAsm.const4(2, 1);
  appendChunkAsm.invokeVirtual(
    M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']),
    [4, 1, 2]
  );
  appendChunkAsm.moveResultObject(1);
  appendChunkAsm.constString(1, S('bytes'));
  appendChunkAsm.invokeVirtual(
    M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']),
    [4, 1, 3]
  );
  appendChunkAsm.moveResultObject(1);
  appendChunkAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'toString', []), [4]);
  appendChunkAsm.moveResultObject(0);
  appendChunkAsm.returnObject(0);

  appendChunkAsm.label('append_chunk_catch');
  appendChunkAsm.tryEndJumpHandler('append_chunk_catch');
  appendChunkAsm.moveException(0);
  appendChunkAsm.invokeVirtual(M('Ljava/lang/Throwable;', 'getMessage', []), [0]);
  appendChunkAsm.moveResultObject(0);
  appendChunkAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [5, 0]);
  appendChunkAsm.moveResultObject(0);
  appendChunkAsm.returnObject(0);

  // 13. @JavascriptInterface finishFileSave(): String
  const finishSaveAsm = new DalvikAsm();
  // regs=7: v0..v5 locals, v6(this)
  finishSaveAsm.tryStart();
  finishSaveAsm.igetObject(0, 6, F(bridgeDesc, 'activeSaveOs', 'Ljava/io/OutputStream;'));
  finishSaveAsm.ifNez(0, 'finish_has_fos');
  finishSaveAsm.constString(1, S('No active save file'));
  finishSaveAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [6, 1]);
  finishSaveAsm.moveResultObject(0);
  finishSaveAsm.returnObject(0);

  finishSaveAsm.label('finish_has_fos');
  finishSaveAsm.invokeVirtual(M('Ljava/io/OutputStream;', 'flush', []), [0]);
  finishSaveAsm.invokeVirtual(M('Ljava/io/OutputStream;', 'close', []), [0]);
  finishSaveAsm.const4(1, 0);
  finishSaveAsm.iputObject(1, 6, F(bridgeDesc, 'activeSaveOs', 'Ljava/io/OutputStream;'));

  finishSaveAsm.igetObject(2, 6, F(bridgeDesc, 'activeSavePath', 'Ljava/lang/String;'));
  finishSaveAsm.igetObject(1, 6, F(bridgeDesc, 'activeSaveFile', 'Ljava/io/File;'));
  finishSaveAsm.ifEqz(1, 'finish_skip_scan');
  finishSaveAsm.invokeVirtual(M('Ljava/io/File;', 'getAbsolutePath', []), [1]);
  finishSaveAsm.moveResultObject(2); // v2 = absPath (String)

  finishSaveAsm.const4(3, 1);
  finishSaveAsm.newArray(3, 3, T('[Ljava/lang/String;'));
  finishSaveAsm.const4(4, 0);
  finishSaveAsm.aputObject(2, 3, 4);
  finishSaveAsm.igetObject(0, 6, F(bridgeDesc, 'ctx', 'Landroid/content/Context;'));
  finishSaveAsm.const4(4, 0);
  finishSaveAsm.invokeStatic(
    M(
      'Landroid/media/MediaScannerConnection;',
      'scanFile',
      ['Landroid/content/Context;', '[Ljava/lang/String;', '[Ljava/lang/String;', 'Landroid/media/MediaScannerConnection$OnScanCompletedListener;']
    ),
    [0, 3, 4, 4]
  );

  finishSaveAsm.label('finish_skip_scan');
  finishSaveAsm.ifNez(2, 'finish_have_path');
  finishSaveAsm.constString(2, S('Download/'));
  finishSaveAsm.label('finish_have_path');
  finishSaveAsm.iget(0, 6, F(bridgeDesc, 'activeSaveBytes', 'I'));
  finishSaveAsm.newInstance(3, T('Lorg/json/JSONObject;'));
  finishSaveAsm.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [3]);
  finishSaveAsm.constString(4, S('ok'));
  finishSaveAsm.const4(5, 1);
  finishSaveAsm.invokeVirtual(
    M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']),
    [3, 4, 5]
  );
  finishSaveAsm.moveResultObject(4);
  finishSaveAsm.constString(4, S('path'));
  finishSaveAsm.invokeVirtual(
    M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']),
    [3, 4, 2]
  );
  finishSaveAsm.moveResultObject(4);
  finishSaveAsm.constString(4, S('bytes'));
  finishSaveAsm.invokeVirtual(
    M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']),
    [3, 4, 0]
  );
  finishSaveAsm.moveResultObject(4);
  finishSaveAsm.invokeVirtual(M('Lorg/json/JSONObject;', 'toString', []), [3]);
  finishSaveAsm.moveResultObject(0);
  finishSaveAsm.returnObject(0);

  finishSaveAsm.label('finish_save_catch');
  finishSaveAsm.tryEndJumpHandler('finish_save_catch');
  finishSaveAsm.moveException(0);
  finishSaveAsm.invokeVirtual(M('Ljava/lang/Throwable;', 'getMessage', []), [0]);
  finishSaveAsm.moveResultObject(0);
  finishSaveAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [6, 0]);
  finishSaveAsm.moveResultObject(0);
  finishSaveAsm.returnObject(0);

  // 14. @JavascriptInterface saveToDownloads(String filename, String contentBase64, String mimeType): String
  const saveToDownloadsAsm = new DalvikAsm();
  // regs=9: v0..v4 locals, v5(this), v6(filename), v7(contentBase64), v8(mimeType)
  saveToDownloadsAsm.tryStart();
  saveToDownloadsAsm.invokeVirtual(
    M(bridgeDesc, 'beginFileSave', ['Ljava/lang/String;', 'Ljava/lang/String;']),
    [5, 6, 8]
  );
  saveToDownloadsAsm.moveResultObject(0);
  saveToDownloadsAsm.igetObject(1, 5, F(bridgeDesc, 'activeSaveOs', 'Ljava/io/OutputStream;'));
  saveToDownloadsAsm.ifNez(1, 'save_append');
  saveToDownloadsAsm.returnObject(0);

  saveToDownloadsAsm.label('save_append');
  saveToDownloadsAsm.invokeVirtual(
    M(bridgeDesc, 'appendFileChunk', ['Ljava/lang/String;']),
    [5, 7]
  );
  saveToDownloadsAsm.moveResultObject(0);
  saveToDownloadsAsm.igetObject(1, 5, F(bridgeDesc, 'activeSaveOs', 'Ljava/io/OutputStream;'));
  saveToDownloadsAsm.ifNez(1, 'save_finish');
  saveToDownloadsAsm.returnObject(0);

  saveToDownloadsAsm.label('save_finish');
  saveToDownloadsAsm.invokeVirtual(
    M(bridgeDesc, 'finishFileSave', []),
    [5]
  );
  saveToDownloadsAsm.moveResultObject(0);
  saveToDownloadsAsm.returnObject(0);

  saveToDownloadsAsm.label('save_down_catch');
  saveToDownloadsAsm.tryEndJumpHandler('save_down_catch');
  saveToDownloadsAsm.moveException(0);
  saveToDownloadsAsm.invokeVirtual(M('Ljava/lang/Throwable;', 'getMessage', []), [0]);
  saveToDownloadsAsm.moveResultObject(0);
  saveToDownloadsAsm.invokeDirect(M(bridgeDesc, 'errJson', ['Ljava/lang/String;']), [5, 0]);
  saveToDownloadsAsm.moveResultObject(0);
  saveToDownloadsAsm.returnObject(0);

  // Assemble all five classes into DEX: MainActivity, PlatyPiCrashHandler, PlatyPiWebChromeClient, PlatyPiWebViewClient, UsbMassStorageBridge
  const classes: DexClassSpec[] = [
    {
      descriptor: activityDesc,
      superDescriptor: 'Landroid/app/Activity;',
      accessFlags: 0x0001, // ACC_PUBLIC
      sourceFile: 'MainActivity.java',
      fields: [
        { name: 'filePathCallback', type: 'Landroid/webkit/ValueCallback;', accessFlags: 0x0002 },
        { name: 'safeModeBoot', type: 'Z', accessFlags: 0x0002 },
        { name: 'webView', type: 'Landroid/webkit/WebView;', accessFlags: 0x0002 },
      ],
      directMethods: [
        {
          name: '<init>',
          ret: 'V',
          params: [],
          accessFlags: 0x10001, // ACC_PUBLIC | ACC_CONSTRUCTOR
          code: mainInit.finalize(1, 1, 1),
        },
      ],
      virtualMethods: [
        {
          name: 'initWebView',
          ret: 'Z',
          params: ['Ljava/lang/String;', 'Z'],
          accessFlags: 0x0001, // ACC_PUBLIC
          code: mainInitWebView.finalize(8, 3, 5),
        },
        {
          name: 'onCreate',
          ret: 'V',
          params: ['Landroid/os/Bundle;'],
          accessFlags: 0x0004, // ACC_PROTECTED
          code: mainOnCreate.finalize(7, 2, 3),
        },
        {
          name: 'showFileChooser',
          ret: 'Z',
          params: ['Landroid/webkit/ValueCallback;'],
          accessFlags: 0x0001, // ACC_PUBLIC
          code: mainShowChooser.finalize(6, 2, 3),
        },
        {
          name: 'onActivityResult',
          ret: 'V',
          params: ['I', 'I', 'Landroid/content/Intent;'],
          accessFlags: 0x0004, // ACC_PROTECTED
          code: mainOnActivityResult.finalize(8, 4, 4),
        },
        {
          name: 'recoverWebViewSoftware',
          ret: 'Z',
          params: [],
          accessFlags: 0x0001, // ACC_PUBLIC
          code: mainRecoverSoftware.finalize(5, 1, 3),
        },
        {
          name: 'onBackPressed',
          ret: 'V',
          params: [],
          accessFlags: 0x0001, // ACC_PUBLIC
          code: mainOnBackPressed.finalize(3, 1, 1),
        },
        {
          name: 'onDestroy',
          ret: 'V',
          params: [],
          accessFlags: 0x0004, // ACC_PROTECTED
          code: mainOnDestroy.finalize(4, 1, 3),
        },
      ],
    },
    {
      descriptor: crashHandlerDesc,
      superDescriptor: 'Ljava/lang/Object;',
      interfaces: ['Ljava/lang/Thread$UncaughtExceptionHandler;'],
      accessFlags: 0x0001,
      sourceFile: 'PlatyPiCrashHandler.java',
      fields: [
        { name: 'ctx', type: 'Landroid/content/Context;', accessFlags: 0x0002 },
        { name: 'prev', type: 'Ljava/lang/Thread$UncaughtExceptionHandler;', accessFlags: 0x0002 },
      ],
      directMethods: [
        {
          name: '<init>',
          ret: 'V',
          params: ['Landroid/content/Context;', 'Ljava/lang/Thread$UncaughtExceptionHandler;'],
          accessFlags: 0x10001,
          code: crashInit.finalize(4, 3, 1),
        },
      ],
      virtualMethods: [
        {
          name: 'uncaughtException',
          ret: 'V',
          params: ['Ljava/lang/Thread;', 'Ljava/lang/Throwable;'],
          accessFlags: 0x0001,
          code: crashUncaught.finalize(8, 3, 3),
        },
      ],
    },
    {
      descriptor: chromeClientDesc,
      superDescriptor: 'Landroid/webkit/WebChromeClient;',
      accessFlags: 0x0001,
      sourceFile: 'PlatyPiWebChromeClient.java',
      fields: [
        { name: 'activity', type: activityDesc, accessFlags: 0x0002 },
      ],
      directMethods: [
        {
          name: '<init>',
          ret: 'V',
          params: [activityDesc],
          accessFlags: 0x10001,
          code: chromeInit.finalize(3, 2, 1),
        },
      ],
      virtualMethods: [
        {
          name: 'onConsoleMessage',
          ret: 'Z',
          params: ['Landroid/webkit/ConsoleMessage;'],
          accessFlags: 0x0001,
          code: chromeConsoleMsg.finalize(5, 2, 2),
        },
        {
          name: 'onShowFileChooser',
          ret: 'Z',
          params: [
            'Landroid/webkit/WebView;',
            'Landroid/webkit/ValueCallback;',
            'Landroid/webkit/WebChromeClient$FileChooserParams;',
          ],
          accessFlags: 0x0001,
          code: chromeShowChooser.finalize(7, 4, 2),
        },
      ],
    },
    {
      descriptor: webViewClientDesc,
      superDescriptor: 'Landroid/webkit/WebViewClient;',
      accessFlags: 0x0001,
      sourceFile: 'PlatyPiWebViewClient.java',
      fields: [
        { name: 'activity', type: activityDesc, accessFlags: 0x0002 },
        { name: 'fallbackUrl', type: 'Ljava/lang/String;', accessFlags: 0x0002 },
        { name: 'renderRetryCount', type: 'I', accessFlags: 0x0002 },
      ],
      directMethods: [
        {
          name: '<init>',
          ret: 'V',
          params: [activityDesc, 'Ljava/lang/String;', 'I'],
          accessFlags: 0x10001,
          code: wvcInit.finalize(5, 4, 1),
        },
      ],
      virtualMethods: [
        {
          name: 'onPageFinished',
          ret: 'V',
          params: ['Landroid/webkit/WebView;', 'Ljava/lang/String;'],
          accessFlags: 0x0001,
          code: wvcPageFinished.finalize(6, 3, 3),
        },
        {
          name: 'onReceivedError',
          ret: 'V',
          params: ['Landroid/webkit/WebView;', 'Landroid/webkit/WebResourceRequest;', 'Landroid/webkit/WebResourceError;'],
          accessFlags: 0x0001,
          code: wvcReceivedError.finalize(7, 4, 4),
        },
        {
          name: 'onRenderProcessGone',
          ret: 'Z',
          params: ['Landroid/webkit/WebView;', 'Landroid/webkit/RenderProcessGoneDetail;'],
          accessFlags: 0x0001,
          code: wvcRenderGone.finalize(8, 3, 5),
        },
      ],
    },
    {
      descriptor: bridgeDesc,
      superDescriptor: 'Ljava/lang/Object;',
      accessFlags: 0x0001, // ACC_PUBLIC
      sourceFile: 'UsbMassStorageBridge.java',
      fields: bridgeFieldSpecs,
      directMethods: [
        {
          name: '<init>',
          ret: 'V',
          params: ['Landroid/content/Context;'],
          accessFlags: 0x10001,
          code: bridgeInit.finalize(4, 2, 2),
        },
        {
          name: 'errJson',
          ret: 'Ljava/lang/String;',
          params: ['Ljava/lang/String;'],
          accessFlags: 0x0002,
          code: errJsonAsm.finalize(5, 2, 3),
        },
        {
          name: 'findMassStorageInterface',
          ret: 'Landroid/hardware/usb/UsbInterface;',
          params: ['Landroid/hardware/usb/UsbDevice;'],
          accessFlags: 0x0002,
          code: findIfaceAsm.finalize(9, 2, 2),
        },
        {
          name: 'findUsbDevice',
          ret: 'Landroid/hardware/usb/UsbDevice;',
          params: ['I'],
          accessFlags: 0x0002,
          code: findDevAsm.finalize(6, 2, 2),
        },
      ],
      virtualMethods: [
        {
          name: 'closeDevice',
          ret: 'Ljava/lang/String;',
          params: [],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: closeDevAsm.finalize(4, 1, 3),
        },
        {
          name: 'getModuleInfo',
          ret: 'Ljava/lang/String;',
          params: [],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: modInfoAsm.finalize(5, 1, 3),
        },
        {
          name: 'listMassStorageDevices',
          ret: 'Ljava/lang/String;',
          params: [],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: listDevClean.finalize(13, 1, 3),
        },
        {
          name: 'openDevice',
          ret: 'Ljava/lang/String;',
          params: ['I'],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: openDevAsm.finalize(12, 2, 3),
        },
        {
          name: 'requestDevicePermission',
          ret: 'Ljava/lang/String;',
          params: ['I'],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: reqPermAsm.finalize(9, 2, 4),
        },
        {
          name: 'scsiBbbExchange',
          ret: 'Ljava/lang/String;',
          params: ['Ljava/lang/String;', 'Ljava/lang/String;', 'I', 'I'],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: scsiAsm.finalize(16, 5, 5),
        },
        {
          name: 'saveToDownloads',
          ret: 'Ljava/lang/String;',
          params: ['Ljava/lang/String;', 'Ljava/lang/String;', 'Ljava/lang/String;'],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: saveToDownloadsAsm.finalize(9, 4, 3),
        },
        {
          name: 'beginFileSave',
          ret: 'Ljava/lang/String;',
          params: ['Ljava/lang/String;', 'Ljava/lang/String;'],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: beginSaveAsm.finalize(10, 3, 3),
        },
        {
          name: 'appendFileChunk',
          ret: 'Ljava/lang/String;',
          params: ['Ljava/lang/String;'],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: appendChunkAsm.finalize(7, 2, 3),
        },
        {
          name: 'finishFileSave',
          ret: 'Ljava/lang/String;',
          params: [],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: finishSaveAsm.finalize(7, 1, 4),
        },
      ],
    },
  ];

  return assembleMultiClassDex({
    classes,
    precomputedTables: tables,
  });
}

/**
 * Builds the Wear OS / Samsung Galaxy Watch Dalvik DEX (`classes.dex`):
 *  - `MainActivity`: configures WebView + starts `WatchHttpServer` listening on `0.0.0.0:3000`
 *    and exposes `WatchBridge` as `window.PlatyPiWatch`.
 *  - `WatchHttpServer`: lightweight embedded HTTP/1.1 + CORS static & JSON host on port 3000
 *    serving all `assets/www/*` files and `/api/health`, `/api/host-link/info`, `/api/watch/state`
 *    so any mobile phone on Wi-Fi can connect to `http://<watch-ip>:3000` with full PlatyPi capabilities.
 */
export function buildPlatyPiWatchDex(
  targetUrl: string,
  packageId = 'app.platypi.watch',
  hostPort = 3000
): Buffer {
  const pkgPath = packageId.replace(/\./g, '/');
  const activityDesc = `L${pkgPath}/MainActivity;`;
  const bridgeDesc = `L${pkgPath}/WatchBridge;`;
  const serverDesc = `L${pkgPath}/WatchHttpServer;`;
  const crashHandlerDesc = `L${pkgPath}/PlatyPiCrashHandler;`;
  const chromeClientDesc = `L${pkgPath}/PlatyPiWebChromeClient;`;
  const webViewClientDesc = `L${pkgPath}/PlatyPiWebViewClient;`;
  const safeModeUrl = targetUrl.includes('?') ? `${targetUrl}&safeMode=1` : `${targetUrl}?safeMode=1`;
  const defaultStateJson = JSON.stringify({
    ok: true,
    companionId: 'platygotchi',
    port: hostPort,
    hostEnabled: true,
  });
  const defaultHostInfoJson = JSON.stringify({
    ok: true,
    running: false,
    port: hostPort,
    ips: [],
    bindError: 'Host info unavailable',
  });
  const healthJson = JSON.stringify({
    ok: true,
    host: 'galaxy-watch',
    port: hostPort,
    mode: 'watch-host',
  });

  const extraStrings = [
    targetUrl,
    safeModeUrl,
    'PlatyPiWatch',
    'PlatyPiWatchHttp',
    'FATAL uncaught Java exception',
    'platypi_watch_crash.txt',
    'platypi_watch_state.json',
    'Unknown crash',
    'UTF-8',
    'WebView configured with LAYER_TYPE_SOFTWARE',
    'WebView initialization failed',
    'Recovering WebView in LAYER_TYPE_SOFTWARE mode',
    'WebView renderer process gone',
    ' ',
    '..',
    '/',
    'www',
    'www/index.html',
    'OPTIONS',
    'POST',
    'content-length:',
    '/api/health',
    '/api/host-link/info',
    '/api/watch/state',
    healthJson,
    defaultStateJson,
    defaultHostInfoJson,
    'Watch HTTP bind failed',
    'http://',
    ':',
    '/?touch=1',
    '/?pair=1&host=',
    '&port=',
    '&kind=galaxy-watch',
    'Galaxy Watch Wi-Fi',
    'wlan0',
    'watch-wifi',
    'wearos',
    'galaxy-watch',
    'ok',
    'running',
    'port',
    'bindError',
    'platform',
    'detectedOs',
    'defaultTargetKind',
    'ips',
    'pairingUrls',
    'label',
    'interfaceName',
    'address',
    'kind',
    'url',
    'pairUrl',
    'HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nConnection: close\r\n\r\n',
    'HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nConnection: close\r\n\r\n',
    'HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: *\r\nContent-Type: ',
    '\r\nConnection: close\r\n\r\n',
    '.html',
    '.js',
    '.css',
    '.json',
    '.png',
    '.jpg',
    '.jpeg',
    '.svg',
    '.ico',
    '.pdf',
    'text/html; charset=utf-8',
    'application/javascript; charset=utf-8',
    'text/css; charset=utf-8',
    'application/json; charset=utf-8',
    'image/png',
    'image/jpeg',
    'image/svg+xml',
    'image/x-icon',
    'application/pdf',
    'application/octet-stream',
    '',
  ];

  const extraTypes = [
    crashHandlerDesc,
    chromeClientDesc,
    webViewClientDesc,
    'Ljava/lang/Runnable;',
    'Ljava/lang/Thread;',
    'Ljava/lang/Thread$UncaughtExceptionHandler;',
    'Ljava/lang/StringBuilder;',
    'Ljava/lang/Integer;',
    'Ljava/lang/CharSequence;',
    'Landroid/util/Log;',
    'Landroid/view/Window;',
    'Landroid/view/View;',
    'Landroid/view/ViewParent;',
    'Landroid/view/ViewGroup;',
    'Landroid/graphics/Paint;',
    'Landroid/widget/TextView;',
    'Landroid/content/res/AssetManager;',
    'Landroid/webkit/WebView;',
    'Landroid/webkit/WebSettings;',
    'Landroid/webkit/WebViewClient;',
    'Landroid/webkit/WebChromeClient;',
    'Landroid/webkit/ConsoleMessage;',
    'Landroid/webkit/WebResourceRequest;',
    'Landroid/webkit/WebResourceError;',
    'Landroid/webkit/JavascriptInterface;',
    'Landroid/webkit/RenderProcessGoneDetail;',
    'Ljava/net/ServerSocket;',
    'Ljava/net/Socket;',
    'Ljava/net/SocketAddress;',
    'Ljava/net/InetSocketAddress;',
    'Ljava/net/NetworkInterface;',
    'Ljava/net/InetAddress;',
    'Ljava/net/Inet4Address;',
    'Ljava/util/Enumeration;',
    'Ljava/io/File;',
    'Ljava/io/InputStream;',
    'Ljava/io/OutputStream;',
    'Ljava/io/FileInputStream;',
    'Ljava/io/FileOutputStream;',
    'Ljava/io/ByteArrayOutputStream;',
    'Ljava/io/BufferedOutputStream;',
    'Ljava/io/InputStreamReader;',
    'Ljava/io/Reader;',
    'Ljava/io/BufferedReader;',
    'Lorg/json/JSONObject;',
    'Lorg/json/JSONArray;',
    '[Ljava/lang/String;',
    '[B',
    '[C',
  ];

  const extraFields: DexFieldRef[] = [
    { cls: 'Landroid/os/Build$VERSION;', name: 'SDK_INT', type: 'I' },
    { cls: activityDesc, name: 'webView', type: 'Landroid/webkit/WebView;' },
    { cls: activityDesc, name: 'safeModeBoot', type: 'Z' },
    { cls: activityDesc, name: 'watchServer', type: serverDesc },
    { cls: crashHandlerDesc, name: 'ctx', type: 'Landroid/content/Context;' },
    { cls: crashHandlerDesc, name: 'prev', type: 'Ljava/lang/Thread$UncaughtExceptionHandler;' },
    { cls: chromeClientDesc, name: 'activity', type: activityDesc },
    { cls: webViewClientDesc, name: 'activity', type: activityDesc },
    { cls: webViewClientDesc, name: 'fallbackUrl', type: 'Ljava/lang/String;' },
    { cls: webViewClientDesc, name: 'renderRetryCount', type: 'I' },
    { cls: bridgeDesc, name: 'srv', type: serverDesc },
    { cls: serverDesc, name: 'ctx', type: 'Landroid/content/Context;' },
    { cls: serverDesc, name: 'port', type: 'I' },
    { cls: serverDesc, name: 'running', type: 'Z' },
    { cls: serverDesc, name: 'bindError', type: 'Ljava/lang/String;' },
    { cls: serverDesc, name: 'serverSocket', type: 'Ljava/net/ServerSocket;' },
  ];

  const extraMethods: DexMethodRef[] = [
    { cls: 'Ljava/lang/Object;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Ljava/lang/Throwable;', name: 'toString', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Ljava/lang/String;', name: '<init>', ret: 'V', params: ['[C', 'I', 'I'] },
    { cls: 'Ljava/lang/String;', name: 'length', ret: 'I', params: [] },
    { cls: 'Ljava/lang/String;', name: 'equals', ret: 'Z', params: ['Ljava/lang/Object;'] },
    { cls: 'Ljava/lang/String;', name: 'split', ret: '[Ljava/lang/String;', params: ['Ljava/lang/String;'] },
    { cls: 'Ljava/lang/String;', name: 'indexOf', ret: 'I', params: ['I'] },
    { cls: 'Ljava/lang/String;', name: 'substring', ret: 'Ljava/lang/String;', params: ['I'] },
    { cls: 'Ljava/lang/String;', name: 'substring', ret: 'Ljava/lang/String;', params: ['I', 'I'] },
    { cls: 'Ljava/lang/String;', name: 'toLowerCase', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Ljava/lang/String;', name: 'startsWith', ret: 'Z', params: ['Ljava/lang/String;'] },
    { cls: 'Ljava/lang/String;', name: 'endsWith', ret: 'Z', params: ['Ljava/lang/String;'] },
    { cls: 'Ljava/lang/String;', name: 'contains', ret: 'Z', params: ['Ljava/lang/CharSequence;'] },
    { cls: 'Ljava/lang/String;', name: 'trim', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Ljava/lang/String;', name: 'concat', ret: 'Ljava/lang/String;', params: ['Ljava/lang/String;'] },
    { cls: 'Ljava/lang/String;', name: 'getBytes', ret: '[B', params: ['Ljava/lang/String;'] },
    { cls: 'Ljava/lang/StringBuilder;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Ljava/lang/StringBuilder;', name: 'append', ret: 'Ljava/lang/StringBuilder;', params: ['Ljava/lang/String;'] },
    { cls: 'Ljava/lang/StringBuilder;', name: 'append', ret: 'Ljava/lang/StringBuilder;', params: ['I'] },
    { cls: 'Ljava/lang/StringBuilder;', name: 'toString', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Ljava/lang/Integer;', name: 'parseInt', ret: 'I', params: ['Ljava/lang/String;'] },
    { cls: 'Ljava/lang/CharSequence;', name: 'toString', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Ljava/lang/Thread;', name: '<init>', ret: 'V', params: ['Ljava/lang/Runnable;', 'Ljava/lang/String;'] },
    { cls: 'Ljava/lang/Thread;', name: 'start', ret: 'V', params: [] },
    { cls: 'Ljava/lang/Thread;', name: 'getDefaultUncaughtExceptionHandler', ret: 'Ljava/lang/Thread$UncaughtExceptionHandler;', params: [] },
    { cls: 'Ljava/lang/Thread;', name: 'setDefaultUncaughtExceptionHandler', ret: 'V', params: ['Ljava/lang/Thread$UncaughtExceptionHandler;'] },
    { cls: 'Ljava/lang/Thread$UncaughtExceptionHandler;', name: 'uncaughtException', ret: 'V', params: ['Ljava/lang/Thread;', 'Ljava/lang/Throwable;'] },
    { cls: 'Landroid/util/Log;', name: 'i', ret: 'I', params: ['Ljava/lang/String;', 'Ljava/lang/String;'] },
    { cls: 'Landroid/util/Log;', name: 'w', ret: 'I', params: ['Ljava/lang/String;', 'Ljava/lang/String;'] },
    { cls: 'Landroid/util/Log;', name: 'e', ret: 'I', params: ['Ljava/lang/String;', 'Ljava/lang/String;', 'Ljava/lang/Throwable;'] },
    { cls: 'Landroid/util/Log;', name: 'getStackTraceString', ret: 'Ljava/lang/String;', params: ['Ljava/lang/Throwable;'] },
    { cls: 'Landroid/app/Activity;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Landroid/app/Activity;', name: 'onCreate', ret: 'V', params: ['Landroid/os/Bundle;'] },
    { cls: 'Landroid/app/Activity;', name: 'onBackPressed', ret: 'V', params: [] },
    { cls: 'Landroid/app/Activity;', name: 'onDestroy', ret: 'V', params: [] },
    { cls: 'Landroid/app/Activity;', name: 'setContentView', ret: 'V', params: ['Landroid/view/View;'] },
    { cls: 'Landroid/app/Activity;', name: 'getWindow', ret: 'Landroid/view/Window;', params: [] },
    { cls: 'Landroid/view/Window;', name: 'addFlags', ret: 'V', params: ['I'] },
    { cls: 'Landroid/content/Context;', name: 'getApplicationContext', ret: 'Landroid/content/Context;', params: [] },
    { cls: 'Landroid/content/Context;', name: 'getFilesDir', ret: 'Ljava/io/File;', params: [] },
    { cls: 'Landroid/content/Context;', name: 'getAssets', ret: 'Landroid/content/res/AssetManager;', params: [] },
    { cls: 'Landroid/content/res/AssetManager;', name: 'open', ret: 'Ljava/io/InputStream;', params: ['Ljava/lang/String;'] },
    { cls: 'Landroid/view/View;', name: 'setBackgroundColor', ret: 'V', params: ['I'] },
    { cls: 'Landroid/view/View;', name: 'setLayerType', ret: 'V', params: ['I', 'Landroid/graphics/Paint;'] },
    { cls: 'Landroid/view/View;', name: 'setPadding', ret: 'V', params: ['I', 'I', 'I', 'I'] },
    { cls: 'Landroid/view/View;', name: 'requestFocus', ret: 'Z', params: [] },
    { cls: 'Landroid/widget/TextView;', name: '<init>', ret: 'V', params: ['Landroid/content/Context;'] },
    { cls: 'Landroid/widget/TextView;', name: 'setText', ret: 'V', params: ['Ljava/lang/CharSequence;'] },
    { cls: 'Landroid/widget/TextView;', name: 'setTextColor', ret: 'V', params: ['I'] },
    { cls: 'Landroid/webkit/WebChromeClient;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Landroid/webkit/WebChromeClient;', name: 'onConsoleMessage', ret: 'Z', params: ['Landroid/webkit/ConsoleMessage;'] },
    { cls: 'Landroid/webkit/ConsoleMessage;', name: 'message', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setAllowContentAccess', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setAllowFileAccess', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setAllowFileAccessFromFileURLs', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setAllowUniversalAccessFromFileURLs', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setDatabaseEnabled', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setDomStorageEnabled', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setJavaScriptEnabled', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setLoadWithOverviewMode', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setLoadsImagesAutomatically', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setMixedContentMode', ret: 'V', params: ['I'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setUseWideViewPort', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebView;', name: '<init>', ret: 'V', params: ['Landroid/content/Context;'] },
    { cls: 'Landroid/webkit/WebView;', name: 'addJavascriptInterface', ret: 'V', params: ['Ljava/lang/Object;', 'Ljava/lang/String;'] },
    { cls: 'Landroid/webkit/WebView;', name: 'canGoBack', ret: 'Z', params: [] },
    { cls: 'Landroid/webkit/WebView;', name: 'goBack', ret: 'V', params: [] },
    { cls: 'Landroid/webkit/WebView;', name: 'stopLoading', ret: 'V', params: [] },
    { cls: 'Landroid/webkit/WebView;', name: 'destroy', ret: 'V', params: [] },
    { cls: 'Landroid/webkit/WebView;', name: 'getSettings', ret: 'Landroid/webkit/WebSettings;', params: [] },
    { cls: 'Landroid/webkit/WebView;', name: 'loadUrl', ret: 'V', params: ['Ljava/lang/String;'] },
    { cls: 'Landroid/webkit/WebView;', name: 'setWebChromeClient', ret: 'V', params: ['Landroid/webkit/WebChromeClient;'] },
    { cls: 'Landroid/webkit/WebView;', name: 'setWebViewClient', ret: 'V', params: ['Landroid/webkit/WebViewClient;'] },
    { cls: 'Landroid/webkit/WebViewClient;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Landroid/webkit/WebViewClient;', name: 'onPageFinished', ret: 'V', params: ['Landroid/webkit/WebView;', 'Ljava/lang/String;'] },
    { cls: 'Landroid/webkit/WebViewClient;', name: 'onReceivedError', ret: 'V', params: ['Landroid/webkit/WebView;', 'Landroid/webkit/WebResourceRequest;', 'Landroid/webkit/WebResourceError;'] },
    { cls: 'Landroid/webkit/WebResourceError;', name: 'getDescription', ret: 'Ljava/lang/CharSequence;', params: [] },
    { cls: 'Ljava/io/File;', name: '<init>', ret: 'V', params: ['Ljava/io/File;', 'Ljava/lang/String;'] },
    { cls: 'Ljava/io/File;', name: 'exists', ret: 'Z', params: [] },
    { cls: 'Ljava/io/InputStream;', name: 'read', ret: 'I', params: ['[B'] },
    { cls: 'Ljava/io/InputStream;', name: 'close', ret: 'V', params: [] },
    { cls: 'Ljava/io/OutputStream;', name: 'write', ret: 'V', params: ['[B'] },
    { cls: 'Ljava/io/OutputStream;', name: 'write', ret: 'V', params: ['[B', 'I', 'I'] },
    { cls: 'Ljava/io/OutputStream;', name: 'flush', ret: 'V', params: [] },
    { cls: 'Ljava/io/FileInputStream;', name: '<init>', ret: 'V', params: ['Ljava/io/File;'] },
    { cls: 'Ljava/io/FileInputStream;', name: 'read', ret: 'I', params: ['[B'] },
    { cls: 'Ljava/io/FileInputStream;', name: 'close', ret: 'V', params: [] },
    { cls: 'Ljava/io/FileOutputStream;', name: '<init>', ret: 'V', params: ['Ljava/io/File;'] },
    { cls: 'Ljava/io/FileOutputStream;', name: 'write', ret: 'V', params: ['[B'] },
    { cls: 'Ljava/io/FileOutputStream;', name: 'close', ret: 'V', params: [] },
    { cls: 'Ljava/io/ByteArrayOutputStream;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Ljava/io/ByteArrayOutputStream;', name: 'write', ret: 'V', params: ['[B', 'I', 'I'] },
    { cls: 'Ljava/io/ByteArrayOutputStream;', name: 'toString', ret: 'Ljava/lang/String;', params: ['Ljava/lang/String;'] },
    { cls: 'Ljava/io/BufferedOutputStream;', name: '<init>', ret: 'V', params: ['Ljava/io/OutputStream;'] },
    { cls: 'Ljava/io/InputStreamReader;', name: '<init>', ret: 'V', params: ['Ljava/io/InputStream;'] },
    { cls: 'Ljava/io/BufferedReader;', name: '<init>', ret: 'V', params: ['Ljava/io/Reader;'] },
    { cls: 'Ljava/io/BufferedReader;', name: 'readLine', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Ljava/io/BufferedReader;', name: 'read', ret: 'I', params: ['[C', 'I', 'I'] },
    { cls: 'Ljava/net/ServerSocket;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Ljava/net/ServerSocket;', name: 'setReuseAddress', ret: 'V', params: ['Z'] },
    { cls: 'Ljava/net/ServerSocket;', name: 'bind', ret: 'V', params: ['Ljava/net/SocketAddress;'] },
    { cls: 'Ljava/net/ServerSocket;', name: 'accept', ret: 'Ljava/net/Socket;', params: [] },
    { cls: 'Ljava/net/ServerSocket;', name: 'close', ret: 'V', params: [] },
    { cls: 'Ljava/net/InetSocketAddress;', name: '<init>', ret: 'V', params: ['I'] },
    { cls: 'Ljava/net/Socket;', name: 'getInputStream', ret: 'Ljava/io/InputStream;', params: [] },
    { cls: 'Ljava/net/Socket;', name: 'getOutputStream', ret: 'Ljava/io/OutputStream;', params: [] },
    { cls: 'Ljava/net/Socket;', name: 'close', ret: 'V', params: [] },
    { cls: 'Ljava/net/NetworkInterface;', name: 'getNetworkInterfaces', ret: 'Ljava/util/Enumeration;', params: [] },
    { cls: 'Ljava/net/NetworkInterface;', name: 'getInetAddresses', ret: 'Ljava/util/Enumeration;', params: [] },
    { cls: 'Ljava/net/InetAddress;', name: 'isLoopbackAddress', ret: 'Z', params: [] },
    { cls: 'Ljava/net/InetAddress;', name: 'isLinkLocalAddress', ret: 'Z', params: [] },
    { cls: 'Ljava/net/InetAddress;', name: 'getHostAddress', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Ljava/util/Enumeration;', name: 'hasMoreElements', ret: 'Z', params: [] },
    { cls: 'Ljava/util/Enumeration;', name: 'nextElement', ret: 'Ljava/lang/Object;', params: [] },
    { cls: 'Lorg/json/JSONObject;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Lorg/json/JSONObject;', name: 'put', ret: 'Lorg/json/JSONObject;', params: ['Ljava/lang/String;', 'Ljava/lang/Object;'] },
    { cls: 'Lorg/json/JSONObject;', name: 'put', ret: 'Lorg/json/JSONObject;', params: ['Ljava/lang/String;', 'I'] },
    { cls: 'Lorg/json/JSONObject;', name: 'put', ret: 'Lorg/json/JSONObject;', params: ['Ljava/lang/String;', 'Z'] },
    { cls: 'Lorg/json/JSONObject;', name: 'toString', ret: 'Ljava/lang/String;', params: [] },
    { cls: 'Lorg/json/JSONArray;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Lorg/json/JSONArray;', name: 'put', ret: 'Lorg/json/JSONArray;', params: ['Ljava/lang/Object;'] },
    { cls: 'Lorg/json/JSONArray;', name: 'length', ret: 'I', params: [] },
    { cls: 'Lorg/json/JSONArray;', name: 'optString', ret: 'Ljava/lang/String;', params: ['I'] },
    { cls: 'Lorg/json/JSONArray;', name: 'toString', ret: 'Ljava/lang/String;', params: [] },
  ];

  const serverFieldSpecs: DexClassFieldSpec[] = [
    { name: 'bindError', type: 'Ljava/lang/String;', accessFlags: 0x0001 },
    { name: 'ctx', type: 'Landroid/content/Context;', accessFlags: 0x0002 },
    { name: 'port', type: 'I', accessFlags: 0x0001 },
    { name: 'running', type: 'Z', accessFlags: 0x0001 },
    { name: 'serverSocket', type: 'Ljava/net/ServerSocket;', accessFlags: 0x0002 },
  ];

  const tables = createDexSymbolTables({
    classes: [
      {
        descriptor: activityDesc,
        superDescriptor: 'Landroid/app/Activity;',
        sourceFile: 'MainActivity.java',
        fields: [
          { name: 'safeModeBoot', type: 'Z', accessFlags: 0x0002 },
          { name: 'watchServer', type: serverDesc, accessFlags: 0x0002 },
          { name: 'webView', type: 'Landroid/webkit/WebView;', accessFlags: 0x0002 },
        ],
        methods: [
          { name: '<init>', ret: 'V', params: [] },
          { name: 'initWebView', ret: 'Z', params: ['Ljava/lang/String;', 'Z'] },
          { name: 'onCreate', ret: 'V', params: ['Landroid/os/Bundle;'] },
          { name: 'recoverWebViewSoftware', ret: 'Z', params: [] },
          { name: 'onBackPressed', ret: 'V', params: [] },
          { name: 'onDestroy', ret: 'V', params: [] },
        ],
      },
      {
        descriptor: crashHandlerDesc,
        superDescriptor: 'Ljava/lang/Object;',
        interfaces: ['Ljava/lang/Thread$UncaughtExceptionHandler;'],
        sourceFile: 'PlatyPiCrashHandler.java',
        fields: [
          { name: 'ctx', type: 'Landroid/content/Context;', accessFlags: 0x0002 },
          { name: 'prev', type: 'Ljava/lang/Thread$UncaughtExceptionHandler;', accessFlags: 0x0002 },
        ],
        methods: [
          {
            name: '<init>',
            ret: 'V',
            params: ['Landroid/content/Context;', 'Ljava/lang/Thread$UncaughtExceptionHandler;'],
          },
          { name: 'uncaughtException', ret: 'V', params: ['Ljava/lang/Thread;', 'Ljava/lang/Throwable;'] },
        ],
      },
      {
        descriptor: chromeClientDesc,
        superDescriptor: 'Landroid/webkit/WebChromeClient;',
        sourceFile: 'PlatyPiWebChromeClient.java',
        fields: [{ name: 'activity', type: activityDesc, accessFlags: 0x0002 }],
        methods: [
          { name: '<init>', ret: 'V', params: [activityDesc] },
          { name: 'onConsoleMessage', ret: 'Z', params: ['Landroid/webkit/ConsoleMessage;'] },
        ],
      },
      {
        descriptor: webViewClientDesc,
        superDescriptor: 'Landroid/webkit/WebViewClient;',
        sourceFile: 'PlatyPiWebViewClient.java',
        fields: [
          { name: 'activity', type: activityDesc, accessFlags: 0x0002 },
          { name: 'fallbackUrl', type: 'Ljava/lang/String;', accessFlags: 0x0002 },
          { name: 'renderRetryCount', type: 'I', accessFlags: 0x0002 },
        ],
        methods: [
          { name: '<init>', ret: 'V', params: [activityDesc, 'Ljava/lang/String;', 'I'] },
          { name: 'onPageFinished', ret: 'V', params: ['Landroid/webkit/WebView;', 'Ljava/lang/String;'] },
          {
            name: 'onReceivedError',
            ret: 'V',
            params: ['Landroid/webkit/WebView;', 'Landroid/webkit/WebResourceRequest;', 'Landroid/webkit/WebResourceError;'],
          },
          {
            name: 'onRenderProcessGone',
            ret: 'Z',
            params: ['Landroid/webkit/WebView;', 'Landroid/webkit/RenderProcessGoneDetail;'],
          },
        ],
      },
      {
        descriptor: bridgeDesc,
        superDescriptor: 'Ljava/lang/Object;',
        sourceFile: 'WatchBridge.java',
        fields: [{ name: 'srv', type: serverDesc, accessFlags: 0x0002 }],
        methods: [
          { name: '<init>', ret: 'V', params: [serverDesc] },
          {
            name: 'getWatchHostInfo',
            ret: 'Ljava/lang/String;',
            params: [],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
          {
            name: 'getWatchStateJson',
            ret: 'Ljava/lang/String;',
            params: [],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
          {
            name: 'saveWatchStateJson',
            ret: 'Z',
            params: ['Ljava/lang/String;'],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
          {
            name: 'restartHost',
            ret: 'Z',
            params: [],
            runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          },
        ],
      },
      {
        descriptor: serverDesc,
        superDescriptor: 'Ljava/lang/Object;',
        interfaces: ['Ljava/lang/Runnable;'],
        sourceFile: 'WatchHttpServer.java',
        fields: serverFieldSpecs,
        methods: [
          { name: '<init>', ret: 'V', params: ['Landroid/content/Context;', 'I'] },
          { name: 'startServer', ret: 'V', params: [] },
          { name: 'stopServer', ret: 'V', params: [] },
          { name: 'run', ret: 'V', params: [] },
          { name: 'handleClient', ret: 'V', params: ['Ljava/net/Socket;'] },
          { name: 'serveAsset', ret: 'V', params: ['Ljava/io/OutputStream;', 'Ljava/lang/String;'] },
          { name: 'writeJsonResponse', ret: 'V', params: ['Ljava/io/OutputStream;', 'Ljava/lang/String;'] },
          { name: 'guessMime', ret: 'Ljava/lang/String;', params: ['Ljava/lang/String;'] },
          { name: 'readStateJson', ret: 'Ljava/lang/String;', params: [] },
          { name: 'writeStateJson', ret: 'Z', params: ['Ljava/lang/String;'] },
          { name: 'buildLanIpsArray', ret: 'Lorg/json/JSONArray;', params: [] },
          { name: 'buildHostInfoJson', ret: 'Ljava/lang/String;', params: [] },
        ],
      },
    ],
    extraStrings,
    extraTypes,
    extraFields,
    extraMethods,
  });

  const { S, T, F, M } = tables;

  // 1. PlatyPiCrashHandler
  const crashInit = new DalvikAsm();
  crashInit.invokeDirect(M('Ljava/lang/Object;', '<init>', []), [1]);
  crashInit.iputObject(2, 1, F(crashHandlerDesc, 'ctx', 'Landroid/content/Context;'));
  crashInit.iputObject(3, 1, F(crashHandlerDesc, 'prev', 'Ljava/lang/Thread$UncaughtExceptionHandler;'));
  crashInit.returnVoid();

  const crashUncaught = new DalvikAsm();
  crashUncaught.tryStart();
  crashUncaught.constString(0, S('PlatyPiWatch'));
  crashUncaught.constString(1, S('FATAL uncaught Java exception'));
  crashUncaught.invokeStatic(M('Landroid/util/Log;', 'e', ['Ljava/lang/String;', 'Ljava/lang/String;', 'Ljava/lang/Throwable;']), [0, 1, 7]);
  crashUncaught.moveResult(2);
  crashUncaught.igetObject(0, 5, F(crashHandlerDesc, 'ctx', 'Landroid/content/Context;'));
  crashUncaught.ifEqz(0, 'delegate_prev');
  crashUncaught.invokeVirtual(M('Landroid/content/Context;', 'getFilesDir', []), [0]);
  crashUncaught.moveResultObject(0);
  crashUncaught.ifEqz(0, 'delegate_prev');
  crashUncaught.newInstance(1, T('Ljava/io/File;'));
  crashUncaught.constString(2, S('platypi_watch_crash.txt'));
  crashUncaught.invokeDirect(M('Ljava/io/File;', '<init>', ['Ljava/io/File;', 'Ljava/lang/String;']), [1, 0, 2]);
  crashUncaught.invokeStatic(M('Landroid/util/Log;', 'getStackTraceString', ['Ljava/lang/Throwable;']), [7]);
  crashUncaught.moveResultObject(2);
  crashUncaught.ifNez(2, 'has_trace');
  crashUncaught.constString(2, S('Unknown crash'));
  crashUncaught.label('has_trace');
  crashUncaught.constString(3, S('UTF-8'));
  crashUncaught.invokeVirtual(M('Ljava/lang/String;', 'getBytes', ['Ljava/lang/String;']), [2, 3]);
  crashUncaught.moveResultObject(2);
  crashUncaught.newInstance(3, T('Ljava/io/FileOutputStream;'));
  crashUncaught.invokeDirect(M('Ljava/io/FileOutputStream;', '<init>', ['Ljava/io/File;']), [3, 1]);
  crashUncaught.invokeVirtual(M('Ljava/io/FileOutputStream;', 'write', ['[B']), [3, 2]);
  crashUncaught.invokeVirtual(M('Ljava/io/FileOutputStream;', 'close', []), [3]);
  crashUncaught.goto16('delegate_prev');
  crashUncaught.label('crash_log_catch');
  crashUncaught.tryEndJumpHandler('crash_log_catch');
  crashUncaught.moveException(0);
  crashUncaught.label('delegate_prev');
  crashUncaught.tryStart();
  crashUncaught.igetObject(0, 5, F(crashHandlerDesc, 'prev', 'Ljava/lang/Thread$UncaughtExceptionHandler;'));
  crashUncaught.ifEqz(0, 'done_uncaught');
  crashUncaught.invokeInterface(M('Ljava/lang/Thread$UncaughtExceptionHandler;', 'uncaughtException', ['Ljava/lang/Thread;', 'Ljava/lang/Throwable;']), [0, 6, 7]);
  crashUncaught.label('done_uncaught');
  crashUncaught.returnVoid();
  crashUncaught.label('delegate_catch');
  crashUncaught.tryEndJumpHandler('delegate_catch');
  crashUncaught.moveException(0);
  crashUncaught.returnVoid();

  // 2. PlatyPiWebChromeClient
  const chromeInit = new DalvikAsm();
  chromeInit.invokeDirect(M('Landroid/webkit/WebChromeClient;', '<init>', []), [1]);
  chromeInit.iputObject(2, 1, F(chromeClientDesc, 'activity', activityDesc));
  chromeInit.returnVoid();

  const chromeConsole = new DalvikAsm();
  chromeConsole.const4(0, 1);
  chromeConsole.returnVal(0);

  // 3. PlatyPiWebViewClient
  const wvcInit = new DalvikAsm();
  wvcInit.invokeDirect(M('Landroid/webkit/WebViewClient;', '<init>', []), [1]);
  wvcInit.iputObject(2, 1, F(webViewClientDesc, 'activity', activityDesc));
  wvcInit.iputObject(3, 1, F(webViewClientDesc, 'fallbackUrl', 'Ljava/lang/String;'));
  wvcInit.iput(4, 1, F(webViewClientDesc, 'renderRetryCount', 'I'));
  wvcInit.returnVoid();

  const wvcFinished = new DalvikAsm();
  wvcFinished.invokeSuper(M('Landroid/webkit/WebViewClient;', 'onPageFinished', ['Landroid/webkit/WebView;', 'Ljava/lang/String;']), [0, 1, 2]);
  wvcFinished.returnVoid();

  const wvcErr = new DalvikAsm();
  wvcErr.invokeSuper(M('Landroid/webkit/WebViewClient;', 'onReceivedError', ['Landroid/webkit/WebView;', 'Landroid/webkit/WebResourceRequest;', 'Landroid/webkit/WebResourceError;']), [0, 1, 2, 3]);
  wvcErr.returnVoid();

  const wvcGone = new DalvikAsm();
  // regs=7: v0..v3 locals, v4(this), v5(wv), v6(detail)
  wvcGone.tryStart();
  wvcGone.constString(0, S('PlatyPiWatch'));
  wvcGone.constString(1, S('WebView renderer process gone'));
  wvcGone.invokeStatic(M('Landroid/util/Log;', 'w', ['Ljava/lang/String;', 'Ljava/lang/String;']), [0, 1]);
  wvcGone.moveResult(0);
  wvcGone.iget(0, 4, F(webViewClientDesc, 'renderRetryCount', 'I'));
  wvcGone.const4(1, 2);
  wvcGone.ifGe(0, 1, 'gone_done');
  wvcGone.addIntLit8(0, 0, 1);
  wvcGone.iput(0, 4, F(webViewClientDesc, 'renderRetryCount', 'I'));
  wvcGone.igetObject(0, 4, F(webViewClientDesc, 'activity', activityDesc));
  wvcGone.invokeVirtual(M(activityDesc, 'recoverWebViewSoftware', []), [0]);
  wvcGone.moveResult(0);
  wvcGone.const4(0, 1);
  wvcGone.returnVal(0);
  wvcGone.label('gone_catch');
  wvcGone.tryEndJumpHandler('gone_catch');
  wvcGone.moveException(0);
  wvcGone.label('gone_done');
  wvcGone.const4(0, 1);
  wvcGone.returnVal(0);

  // 4. WatchHttpServer
  const srvInit = new DalvikAsm();
  // regs=4: v0 local, v1(this), v2(ctx), v3(port)
  srvInit.invokeDirect(M('Ljava/lang/Object;', '<init>', []), [1]);
  srvInit.iputObject(2, 1, F(serverDesc, 'ctx', 'Landroid/content/Context;'));
  srvInit.iput(3, 1, F(serverDesc, 'port', 'I'));
  srvInit.const4(0, 0);
  srvInit.iputBoolean(0, 1, F(serverDesc, 'running', 'Z'));
  srvInit.constString(0, S(''));
  srvInit.iputObject(0, 1, F(serverDesc, 'bindError', 'Ljava/lang/String;'));
  srvInit.returnVoid();

  const srvStart = new DalvikAsm();
  // regs=5: v0..v3 locals, v4(this)
  srvStart.igetBoolean(0, 4, F(serverDesc, 'running', 'Z'));
  srvStart.ifNez(0, 'already_running');
  srvStart.const4(0, 1);
  srvStart.iputBoolean(0, 4, F(serverDesc, 'running', 'Z'));
  srvStart.tryStart();
  srvStart.newInstance(0, T('Ljava/lang/Thread;'));
  srvStart.constString(1, S('PlatyPiWatchHttp'));
  srvStart.invokeDirect(M('Ljava/lang/Thread;', '<init>', ['Ljava/lang/Runnable;', 'Ljava/lang/String;']), [0, 4, 1]);
  srvStart.invokeVirtual(M('Ljava/lang/Thread;', 'start', []), [0]);
  srvStart.returnVoid();
  srvStart.label('start_catch');
  srvStart.tryEndJumpHandler('start_catch');
  srvStart.moveException(0);
  srvStart.const4(1, 0);
  srvStart.iputBoolean(1, 4, F(serverDesc, 'running', 'Z'));
  srvStart.label('already_running');
  srvStart.returnVoid();

  const srvStop = new DalvikAsm();
  // regs=4: v0..v2 locals, v3(this)
  srvStop.const4(0, 0);
  srvStop.iputBoolean(0, 3, F(serverDesc, 'running', 'Z'));
  srvStop.tryStart();
  srvStop.igetObject(0, 3, F(serverDesc, 'serverSocket', 'Ljava/net/ServerSocket;'));
  srvStop.ifEqz(0, 'stop_done');
  srvStop.invokeVirtual(M('Ljava/net/ServerSocket;', 'close', []), [0]);
  srvStop.const4(0, 0);
  srvStop.iputObject(0, 3, F(serverDesc, 'serverSocket', 'Ljava/net/ServerSocket;'));
  srvStop.label('stop_done');
  srvStop.returnVoid();
  srvStop.label('stop_catch');
  srvStop.tryEndJumpHandler('stop_catch');
  srvStop.moveException(0);
  srvStop.returnVoid();

  const srvRun = new DalvikAsm();
  // regs=6: v0..v4 locals, v5(this)
  srvRun.tryStart();
  srvRun.newInstance(0, T('Ljava/net/ServerSocket;'));
  srvRun.invokeDirect(M('Ljava/net/ServerSocket;', '<init>', []), [0]);
  srvRun.const4(1, 1);
  srvRun.invokeVirtual(M('Ljava/net/ServerSocket;', 'setReuseAddress', ['Z']), [0, 1]);
  srvRun.newInstance(1, T('Ljava/net/InetSocketAddress;'));
  srvRun.iget(2, 5, F(serverDesc, 'port', 'I'));
  srvRun.invokeDirect(M('Ljava/net/InetSocketAddress;', '<init>', ['I']), [1, 2]);
  srvRun.invokeVirtual(M('Ljava/net/ServerSocket;', 'bind', ['Ljava/net/SocketAddress;']), [0, 1]);
  srvRun.iputObject(0, 5, F(serverDesc, 'serverSocket', 'Ljava/net/ServerSocket;'));
  srvRun.constString(1, S(''));
  srvRun.iputObject(1, 5, F(serverDesc, 'bindError', 'Ljava/lang/String;'));
  srvRun.label('accept_loop');
  srvRun.igetBoolean(1, 5, F(serverDesc, 'running', 'Z'));
  srvRun.ifEqz(1, 'run_done');
  srvRun.invokeVirtual(M('Ljava/net/ServerSocket;', 'accept', []), [0]);
  srvRun.moveResultObject(2);
  srvRun.ifEqz(2, 'accept_loop');
  srvRun.invokeVirtual(M(serverDesc, 'handleClient', ['Ljava/net/Socket;']), [5, 2]);
  srvRun.goto16('accept_loop');
  srvRun.label('run_done');
  srvRun.returnVoid();
  srvRun.label('run_catch');
  srvRun.tryEndJumpHandler('run_catch');
  srvRun.moveException(0);
  srvRun.invokeVirtual(M('Ljava/lang/Throwable;', 'toString', []), [0]);
  srvRun.moveResultObject(1);
  srvRun.ifNez(1, 'has_bind_err');
  srvRun.constString(1, S('Watch HTTP bind failed'));
  srvRun.label('has_bind_err');
  srvRun.iputObject(1, 5, F(serverDesc, 'bindError', 'Ljava/lang/String;'));
  srvRun.const4(1, 0);
  srvRun.iputBoolean(1, 5, F(serverDesc, 'running', 'Z'));
  srvRun.returnVoid();

  // readStateJson() -> String (regs=7, ins=1, outs=4)
  const srvReadState = new DalvikAsm();
  srvReadState.tryStart();
  srvReadState.igetObject(0, 6, F(serverDesc, 'ctx', 'Landroid/content/Context;'));
  srvReadState.ifEqz(0, 'default_state');
  srvReadState.invokeVirtual(M('Landroid/content/Context;', 'getFilesDir', []), [0]);
  srvReadState.moveResultObject(0);
  srvReadState.ifEqz(0, 'default_state');
  srvReadState.newInstance(1, T('Ljava/io/File;'));
  srvReadState.constString(2, S('platypi_watch_state.json'));
  srvReadState.invokeDirect(M('Ljava/io/File;', '<init>', ['Ljava/io/File;', 'Ljava/lang/String;']), [1, 0, 2]);
  srvReadState.invokeVirtual(M('Ljava/io/File;', 'exists', []), [1]);
  srvReadState.moveResult(2);
  srvReadState.ifEqz(2, 'default_state');
  srvReadState.newInstance(2, T('Ljava/io/FileInputStream;'));
  srvReadState.invokeDirect(M('Ljava/io/FileInputStream;', '<init>', ['Ljava/io/File;']), [2, 1]);
  srvReadState.newInstance(3, T('Ljava/io/ByteArrayOutputStream;'));
  srvReadState.invokeDirect(M('Ljava/io/ByteArrayOutputStream;', '<init>', []), [3]);
  srvReadState.const16(4, 4096);
  srvReadState.newArray(4, 4, T('[B'));
  srvReadState.label('state_loop');
  srvReadState.invokeVirtual(M('Ljava/io/FileInputStream;', 'read', ['[B']), [2, 4]);
  srvReadState.moveResult(5);
  srvReadState.ifLez(5, 'state_eof');
  srvReadState.const4(0, 0);
  srvReadState.invokeVirtual(M('Ljava/io/ByteArrayOutputStream;', 'write', ['[B', 'I', 'I']), [3, 4, 0, 5]);
  srvReadState.goto16('state_loop');
  srvReadState.label('state_eof');
  srvReadState.invokeVirtual(M('Ljava/io/FileInputStream;', 'close', []), [2]);
  srvReadState.constString(0, S('UTF-8'));
  srvReadState.invokeVirtual(M('Ljava/io/ByteArrayOutputStream;', 'toString', ['Ljava/lang/String;']), [3, 0]);
  srvReadState.moveResultObject(0);
  srvReadState.returnObject(0);
  srvReadState.label('read_state_catch');
  srvReadState.tryEndJumpHandler('read_state_catch');
  srvReadState.moveException(0);
  srvReadState.label('default_state');
  srvReadState.constString(0, S(defaultStateJson));
  srvReadState.returnObject(0);

  // writeStateJson(String json) -> boolean (regs=6, ins=2, outs=3)
  const srvWriteState = new DalvikAsm();
  srvWriteState.tryStart();
  srvWriteState.ifEqz(5, 'write_fail');
  srvWriteState.igetObject(0, 4, F(serverDesc, 'ctx', 'Landroid/content/Context;'));
  srvWriteState.ifEqz(0, 'write_fail');
  srvWriteState.invokeVirtual(M('Landroid/content/Context;', 'getFilesDir', []), [0]);
  srvWriteState.moveResultObject(0);
  srvWriteState.ifEqz(0, 'write_fail');
  srvWriteState.newInstance(1, T('Ljava/io/File;'));
  srvWriteState.constString(2, S('platypi_watch_state.json'));
  srvWriteState.invokeDirect(M('Ljava/io/File;', '<init>', ['Ljava/io/File;', 'Ljava/lang/String;']), [1, 0, 2]);
  srvWriteState.constString(2, S('UTF-8'));
  srvWriteState.invokeVirtual(M('Ljava/lang/String;', 'getBytes', ['Ljava/lang/String;']), [5, 2]);
  srvWriteState.moveResultObject(2);
  srvWriteState.newInstance(3, T('Ljava/io/FileOutputStream;'));
  srvWriteState.invokeDirect(M('Ljava/io/FileOutputStream;', '<init>', ['Ljava/io/File;']), [3, 1]);
  srvWriteState.invokeVirtual(M('Ljava/io/FileOutputStream;', 'write', ['[B']), [3, 2]);
  srvWriteState.invokeVirtual(M('Ljava/io/FileOutputStream;', 'close', []), [3]);
  srvWriteState.const4(0, 1);
  srvWriteState.returnVal(0);
  srvWriteState.label('write_catch');
  srvWriteState.tryEndJumpHandler('write_catch');
  srvWriteState.moveException(0);
  srvWriteState.label('write_fail');
  srvWriteState.const4(0, 0);
  srvWriteState.returnVal(0);

  // buildLanIpsArray() -> JSONArray (regs=7, ins=1, outs=2)
  const srvLanIps = new DalvikAsm();
  srvLanIps.newInstance(0, T('Lorg/json/JSONArray;'));
  srvLanIps.invokeDirect(M('Lorg/json/JSONArray;', '<init>', []), [0]);
  srvLanIps.tryStart();
  srvLanIps.invokeStatic(M('Ljava/net/NetworkInterface;', 'getNetworkInterfaces', []), []);
  srvLanIps.moveResultObject(1);
  srvLanIps.ifEqz(1, 'ips_done');
  srvLanIps.label('nif_loop');
  srvLanIps.invokeInterface(M('Ljava/util/Enumeration;', 'hasMoreElements', []), [1]);
  srvLanIps.moveResult(2);
  srvLanIps.ifEqz(2, 'ips_done');
  srvLanIps.invokeInterface(M('Ljava/util/Enumeration;', 'nextElement', []), [1]);
  srvLanIps.moveResultObject(2);
  srvLanIps.checkCast(2, T('Ljava/net/NetworkInterface;'));
  srvLanIps.invokeVirtual(M('Ljava/net/NetworkInterface;', 'getInetAddresses', []), [2]);
  srvLanIps.moveResultObject(2);
  srvLanIps.ifEqz(2, 'nif_loop');
  srvLanIps.label('addr_loop');
  srvLanIps.invokeInterface(M('Ljava/util/Enumeration;', 'hasMoreElements', []), [2]);
  srvLanIps.moveResult(3);
  srvLanIps.ifEqz(3, 'nif_loop');
  srvLanIps.invokeInterface(M('Ljava/util/Enumeration;', 'nextElement', []), [2]);
  srvLanIps.moveResultObject(3);
  srvLanIps.checkCast(3, T('Ljava/net/InetAddress;'));
  srvLanIps.invokeVirtual(M('Ljava/net/InetAddress;', 'isLoopbackAddress', []), [3]);
  srvLanIps.moveResult(4);
  srvLanIps.ifNez(4, 'addr_loop');
  srvLanIps.invokeVirtual(M('Ljava/net/InetAddress;', 'isLinkLocalAddress', []), [3]);
  srvLanIps.moveResult(4);
  srvLanIps.ifNez(4, 'addr_loop');
  srvLanIps.instanceOf(4, 3, T('Ljava/net/Inet4Address;'));
  srvLanIps.ifEqz(4, 'addr_loop');
  srvLanIps.invokeVirtual(M('Ljava/net/InetAddress;', 'getHostAddress', []), [3]);
  srvLanIps.moveResultObject(4);
  srvLanIps.ifEqz(4, 'addr_loop');
  srvLanIps.invokeVirtual(M('Lorg/json/JSONArray;', 'put', ['Ljava/lang/Object;']), [0, 4]);
  srvLanIps.moveResultObject(5);
  srvLanIps.goto16('addr_loop');
  srvLanIps.label('ips_catch');
  srvLanIps.tryEndJumpHandler('ips_catch');
  srvLanIps.moveException(1);
  srvLanIps.label('ips_done');
  srvLanIps.returnObject(0);

  // buildHostInfoJson() -> String (regs=11, ins=1, outs=3)
  // v0..v9 locals, v10(this)
  const srvHostInfo = new DalvikAsm();
  srvHostInfo.tryStart();
  srvHostInfo.invokeVirtual(M(serverDesc, 'buildLanIpsArray', []), [10]);
  srvHostInfo.moveResultObject(0); // ips
  srvHostInfo.newInstance(1, T('Lorg/json/JSONArray;'));
  srvHostInfo.invokeDirect(M('Lorg/json/JSONArray;', '<init>', []), [1]); // pairingUrls
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONArray;', 'length', []), [0]);
  srvHostInfo.moveResult(2); // count
  srvHostInfo.const4(3, 0); // i
  srvHostInfo.iget(4, 10, F(serverDesc, 'port', 'I')); // port
  srvHostInfo.label('pair_loop');
  srvHostInfo.ifGe(3, 2, 'pair_done');
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONArray;', 'optString', ['I']), [0, 3]);
  srvHostInfo.moveResultObject(5); // ip
  srvHostInfo.ifEqz(5, 'pair_next');
  srvHostInfo.newInstance(6, T('Lorg/json/JSONObject;'));
  srvHostInfo.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [6]);
  srvHostInfo.constString(7, S('label'));
  srvHostInfo.constString(8, S('Galaxy Watch Wi-Fi'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [6, 7, 8]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(7, S('interfaceName'));
  srvHostInfo.constString(8, S('wlan0'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [6, 7, 8]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(7, S('kind'));
  srvHostInfo.constString(8, S('watch-wifi'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [6, 7, 8]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(7, S('address'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [6, 7, 5]);
  srvHostInfo.moveResultObject(9);
  // Build url = "http://" + ip + ":" + port + "/?touch=1"
  srvHostInfo.newInstance(7, T('Ljava/lang/StringBuilder;'));
  srvHostInfo.invokeDirect(M('Ljava/lang/StringBuilder;', '<init>', []), [7]);
  srvHostInfo.constString(8, S('http://'));
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [7, 8]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [7, 5]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(8, S(':'));
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [7, 8]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['I']), [7, 4]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(8, S('/?touch=1'));
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [7, 8]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'toString', []), [7]);
  srvHostInfo.moveResultObject(8);
  srvHostInfo.constString(7, S('url'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [6, 7, 8]);
  srvHostInfo.moveResultObject(9);
  // Build pairUrl = "http://" + ip + ":" + port + "/?pair=1&host=" + ip + "&port=" + port + "&kind=galaxy-watch"
  srvHostInfo.newInstance(7, T('Ljava/lang/StringBuilder;'));
  srvHostInfo.invokeDirect(M('Ljava/lang/StringBuilder;', '<init>', []), [7]);
  srvHostInfo.constString(8, S('http://'));
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [7, 8]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [7, 5]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(8, S(':'));
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [7, 8]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['I']), [7, 4]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(8, S('/?pair=1&host='));
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [7, 8]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [7, 5]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(8, S('&port='));
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [7, 8]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['I']), [7, 4]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(8, S('&kind=galaxy-watch'));
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [7, 8]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.invokeVirtual(M('Ljava/lang/StringBuilder;', 'toString', []), [7]);
  srvHostInfo.moveResultObject(8);
  srvHostInfo.constString(7, S('pairUrl'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [6, 7, 8]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONArray;', 'put', ['Ljava/lang/Object;']), [1, 6]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.label('pair_next');
  srvHostInfo.addIntLit8(3, 3, 1);
  srvHostInfo.goto16('pair_loop');
  srvHostInfo.label('pair_done');
  // Root JSONObject
  srvHostInfo.newInstance(5, T('Lorg/json/JSONObject;'));
  srvHostInfo.invokeDirect(M('Lorg/json/JSONObject;', '<init>', []), [5]);
  srvHostInfo.constString(6, S('ok'));
  srvHostInfo.const4(7, 1);
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [5, 6, 7]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(6, S('running'));
  srvHostInfo.igetBoolean(7, 10, F(serverDesc, 'running', 'Z'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Z']), [5, 6, 7]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(6, S('port'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'I']), [5, 6, 4]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(6, S('bindError'));
  srvHostInfo.igetObject(7, 10, F(serverDesc, 'bindError', 'Ljava/lang/String;'));
  srvHostInfo.ifNez(7, 'has_err_obj');
  srvHostInfo.constString(7, S(''));
  srvHostInfo.label('has_err_obj');
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [5, 6, 7]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(6, S('platform'));
  srvHostInfo.constString(7, S('wearos'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [5, 6, 7]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(6, S('detectedOs'));
  srvHostInfo.constString(7, S('galaxy-watch'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [5, 6, 7]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(6, S('defaultTargetKind'));
  srvHostInfo.constString(7, S('galaxy-watch'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [5, 6, 7]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(6, S('ips'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [5, 6, 0]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.constString(6, S('pairingUrls'));
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'put', ['Ljava/lang/String;', 'Ljava/lang/Object;']), [5, 6, 1]);
  srvHostInfo.moveResultObject(9);
  srvHostInfo.invokeVirtual(M('Lorg/json/JSONObject;', 'toString', []), [5]);
  srvHostInfo.moveResultObject(0);
  srvHostInfo.returnObject(0);
  srvHostInfo.label('hostinfo_catch');
  srvHostInfo.tryEndJumpHandler('hostinfo_catch');
  srvHostInfo.moveException(0);
  srvHostInfo.constString(0, S(defaultHostInfoJson));
  srvHostInfo.returnObject(0);

  // guessMime(String path) -> String (regs=5, ins=2, outs=2: v0..v2 locals, v3(this), v4(path))
  const srvGuessMime = new DalvikAsm();
  const mimePairs: Array<[string, string]> = [
    ['.html', 'text/html; charset=utf-8'],
    ['.js', 'application/javascript; charset=utf-8'],
    ['.css', 'text/css; charset=utf-8'],
    ['.json', 'application/json; charset=utf-8'],
    ['.png', 'image/png'],
    ['.jpg', 'image/jpeg'],
    ['.jpeg', 'image/jpeg'],
    ['.svg', 'image/svg+xml'],
    ['.ico', 'image/x-icon'],
    ['.pdf', 'application/pdf'],
  ];
  srvGuessMime.invokeVirtual(M('Ljava/lang/String;', 'toLowerCase', []), [4]);
  srvGuessMime.moveResultObject(0);
  mimePairs.forEach(([ext, mime], idx) => {
    const nextLbl = `mime_next_${idx}`;
    srvGuessMime.constString(1, S(ext));
    srvGuessMime.invokeVirtual(M('Ljava/lang/String;', 'endsWith', ['Ljava/lang/String;']), [0, 1]);
    srvGuessMime.moveResult(2);
    srvGuessMime.ifEqz(2, nextLbl);
    srvGuessMime.constString(1, S(mime));
    srvGuessMime.returnObject(1);
    srvGuessMime.label(nextLbl);
  });
  srvGuessMime.constString(1, S('application/octet-stream'));
  srvGuessMime.returnObject(1);

  // writeJsonResponse(OutputStream out, String body) -> void (regs=7, ins=3, outs=2)
  // v0..v3 locals, v4(this), v5(out), v6(body)
  const srvWriteJson = new DalvikAsm();
  srvWriteJson.tryStart();
  srvWriteJson.constString(0, S('HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nConnection: close\r\n\r\n'));
  srvWriteJson.constString(1, S('UTF-8'));
  srvWriteJson.invokeVirtual(M('Ljava/lang/String;', 'getBytes', ['Ljava/lang/String;']), [0, 1]);
  srvWriteJson.moveResultObject(0);
  srvWriteJson.invokeVirtual(M('Ljava/io/OutputStream;', 'write', ['[B']), [5, 0]);
  srvWriteJson.invokeVirtual(M('Ljava/lang/String;', 'getBytes', ['Ljava/lang/String;']), [6, 1]);
  srvWriteJson.moveResultObject(0);
  srvWriteJson.invokeVirtual(M('Ljava/io/OutputStream;', 'write', ['[B']), [5, 0]);
  srvWriteJson.invokeVirtual(M('Ljava/io/OutputStream;', 'flush', []), [5]);
  srvWriteJson.label('wj_catch');
  srvWriteJson.tryEndJumpHandler('wj_catch');
  srvWriteJson.moveException(0);
  srvWriteJson.returnVoid();

  // serveAsset(OutputStream out, String reqPath) -> void (regs=10, ins=3, outs=4)
  // v0..v6 locals, v7(this), v8(out), v9(reqPath)
  const srvServeAsset = new DalvikAsm();
  srvServeAsset.tryStart();
  srvServeAsset.constString(0, S('/'));
  srvServeAsset.invokeVirtual(M('Ljava/lang/String;', 'equals', ['Ljava/lang/Object;']), [9, 0]);
  srvServeAsset.moveResult(1);
  srvServeAsset.ifNez(1, 'use_index');
  srvServeAsset.constString(0, S('..'));
  srvServeAsset.invokeVirtual(M('Ljava/lang/String;', 'contains', ['Ljava/lang/CharSequence;']), [9, 0]);
  srvServeAsset.moveResult(1);
  srvServeAsset.ifNez(1, 'use_index');
  srvServeAsset.constString(0, S('www'));
  srvServeAsset.invokeVirtual(M('Ljava/lang/String;', 'concat', ['Ljava/lang/String;']), [0, 9]);
  srvServeAsset.moveResultObject(0); // relPath = "www" + reqPath
  srvServeAsset.goto16('open_asset');
  srvServeAsset.label('use_index');
  srvServeAsset.constString(0, S('www/index.html'));
  srvServeAsset.label('open_asset');
  srvServeAsset.igetObject(1, 7, F(serverDesc, 'ctx', 'Landroid/content/Context;'));
  srvServeAsset.invokeVirtual(M('Landroid/content/Context;', 'getAssets', []), [1]);
  srvServeAsset.moveResultObject(1); // AssetManager
  srvServeAsset.tryStart();
  srvServeAsset.invokeVirtual(M('Landroid/content/res/AssetManager;', 'open', ['Ljava/lang/String;']), [1, 0]);
  srvServeAsset.moveResultObject(2); // InputStream
  srvServeAsset.goto16('write_asset_headers');
  srvServeAsset.label('open_asset_catch');
  srvServeAsset.tryEndJumpHandler('open_asset_catch');
  srvServeAsset.moveException(3);
  srvServeAsset.constString(0, S('www/index.html'));
  srvServeAsset.invokeVirtual(M('Landroid/content/res/AssetManager;', 'open', ['Ljava/lang/String;']), [1, 0]);
  srvServeAsset.moveResultObject(2);
  srvServeAsset.label('write_asset_headers');
  srvServeAsset.invokeVirtual(M(serverDesc, 'guessMime', ['Ljava/lang/String;']), [7, 0]);
  srvServeAsset.moveResultObject(3); // mime
  srvServeAsset.newInstance(4, T('Ljava/lang/StringBuilder;'));
  srvServeAsset.invokeDirect(M('Ljava/lang/StringBuilder;', '<init>', []), [4]);
  srvServeAsset.constString(5, S('HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: *\r\nContent-Type: '));
  srvServeAsset.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [4, 5]);
  srvServeAsset.moveResultObject(6);
  srvServeAsset.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [4, 3]);
  srvServeAsset.moveResultObject(6);
  srvServeAsset.constString(5, S('\r\nConnection: close\r\n\r\n'));
  srvServeAsset.invokeVirtual(M('Ljava/lang/StringBuilder;', 'append', ['Ljava/lang/String;']), [4, 5]);
  srvServeAsset.moveResultObject(6);
  srvServeAsset.invokeVirtual(M('Ljava/lang/StringBuilder;', 'toString', []), [4]);
  srvServeAsset.moveResultObject(4);
  srvServeAsset.constString(5, S('UTF-8'));
  srvServeAsset.invokeVirtual(M('Ljava/lang/String;', 'getBytes', ['Ljava/lang/String;']), [4, 5]);
  srvServeAsset.moveResultObject(4);
  srvServeAsset.invokeVirtual(M('Ljava/io/OutputStream;', 'write', ['[B']), [8, 4]);
  srvServeAsset.const16(4, 8192);
  srvServeAsset.newArray(4, 4, T('[B'));
  srvServeAsset.label('stream_loop');
  srvServeAsset.invokeVirtual(M('Ljava/io/InputStream;', 'read', ['[B']), [2, 4]);
  srvServeAsset.moveResult(5);
  srvServeAsset.ifLez(5, 'stream_eof');
  srvServeAsset.const4(6, 0);
  srvServeAsset.invokeVirtual(M('Ljava/io/OutputStream;', 'write', ['[B', 'I', 'I']), [8, 4, 6, 5]);
  srvServeAsset.goto16('stream_loop');
  srvServeAsset.label('stream_eof');
  srvServeAsset.invokeVirtual(M('Ljava/io/InputStream;', 'close', []), [2]);
  srvServeAsset.invokeVirtual(M('Ljava/io/OutputStream;', 'flush', []), [8]);
  srvServeAsset.label('asset_catch');
  srvServeAsset.tryEndJumpHandler('asset_catch');
  srvServeAsset.moveException(0);
  srvServeAsset.returnVoid();

  // handleClient(Socket sock) -> void (regs=13, ins=2, outs=4)
  // v0..v10 locals, v11(this), v12(socket)
  const srvHandleClient = new DalvikAsm();
  srvHandleClient.tryStart();
  srvHandleClient.invokeVirtual(M('Ljava/net/Socket;', 'getInputStream', []), [12]);
  srvHandleClient.moveResultObject(0);
  srvHandleClient.newInstance(1, T('Ljava/io/InputStreamReader;'));
  srvHandleClient.invokeDirect(M('Ljava/io/InputStreamReader;', '<init>', ['Ljava/io/InputStream;']), [1, 0]);
  srvHandleClient.newInstance(0, T('Ljava/io/BufferedReader;'));
  srvHandleClient.invokeDirect(M('Ljava/io/BufferedReader;', '<init>', ['Ljava/io/Reader;']), [0, 1]); // v0 = reader
  srvHandleClient.invokeVirtual(M('Ljava/io/BufferedReader;', 'readLine', []), [0]);
  srvHandleClient.moveResultObject(1); // v1 = reqLine
  srvHandleClient.ifEqz(1, 'hc_close');
  srvHandleClient.constString(2, S(' '));
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'split', ['Ljava/lang/String;']), [1, 2]);
  srvHandleClient.moveResultObject(2); // v2 = parts[]
  srvHandleClient.arrayLength(3, 2);
  srvHandleClient.const4(4, 2);
  srvHandleClient.ifLt(3, 4, 'hc_close');
  srvHandleClient.const4(4, 0);
  srvHandleClient.agetObject(1, 2, 4); // v1 = method
  srvHandleClient.const4(4, 1);
  srvHandleClient.agetObject(2, 2, 4); // v2 = rawTarget
  srvHandleClient.const16(4, 63); // '?'
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'indexOf', ['I']), [2, 4]);
  srvHandleClient.moveResult(3);
  srvHandleClient.ifLtz(3, 'path_ready');
  srvHandleClient.const4(4, 0);
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'substring', ['I', 'I']), [2, 4, 3]);
  srvHandleClient.moveResultObject(2); // v2 = path
  srvHandleClient.label('path_ready');
  // Parse headers, track v3 = contentLen
  srvHandleClient.const4(3, 0);
  srvHandleClient.label('hdr_loop');
  srvHandleClient.invokeVirtual(M('Ljava/io/BufferedReader;', 'readLine', []), [0]);
  srvHandleClient.moveResultObject(4);
  srvHandleClient.ifEqz(4, 'hdr_done');
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'length', []), [4]);
  srvHandleClient.moveResult(5);
  srvHandleClient.ifEqz(5, 'hdr_done');
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'toLowerCase', []), [4]);
  srvHandleClient.moveResultObject(4);
  srvHandleClient.constString(5, S('content-length:'));
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'startsWith', ['Ljava/lang/String;']), [4, 5]);
  srvHandleClient.moveResult(5);
  srvHandleClient.ifEqz(5, 'hdr_loop');
  srvHandleClient.tryStart();
  srvHandleClient.const16(5, 15);
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'substring', ['I']), [4, 5]);
  srvHandleClient.moveResultObject(4);
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'trim', []), [4]);
  srvHandleClient.moveResultObject(4);
  srvHandleClient.invokeStatic(M('Ljava/lang/Integer;', 'parseInt', ['Ljava/lang/String;']), [4]);
  srvHandleClient.moveResult(3);
  srvHandleClient.const16(5, 16384);
  srvHandleClient.ifLe(3, 5, 'len_clamp_done');
  srvHandleClient.move(3, 5);
  srvHandleClient.label('len_clamp_done');
  srvHandleClient.goto16('hdr_loop');
  srvHandleClient.label('cl_catch');
  srvHandleClient.tryEndJumpHandler('cl_catch');
  srvHandleClient.moveException(4);
  srvHandleClient.goto16('hdr_loop');
  srvHandleClient.label('hdr_done');
  // out = new BufferedOutputStream(socket.getOutputStream())
  srvHandleClient.invokeVirtual(M('Ljava/net/Socket;', 'getOutputStream', []), [12]);
  srvHandleClient.moveResultObject(4);
  srvHandleClient.newInstance(5, T('Ljava/io/BufferedOutputStream;'));
  srvHandleClient.invokeDirect(M('Ljava/io/BufferedOutputStream;', '<init>', ['Ljava/io/OutputStream;']), [5, 4]); // v5 = out
  // OPTIONS preflight
  srvHandleClient.constString(4, S('OPTIONS'));
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'equals', ['Ljava/lang/Object;']), [1, 4]);
  srvHandleClient.moveResult(6);
  srvHandleClient.ifEqz(6, 'chk_health');
  srvHandleClient.constString(4, S('HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nConnection: close\r\n\r\n'));
  srvHandleClient.constString(6, S('UTF-8'));
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'getBytes', ['Ljava/lang/String;']), [4, 6]);
  srvHandleClient.moveResultObject(4);
  srvHandleClient.invokeVirtual(M('Ljava/io/OutputStream;', 'write', ['[B']), [5, 4]);
  srvHandleClient.invokeVirtual(M('Ljava/io/OutputStream;', 'flush', []), [5]);
  srvHandleClient.goto16('hc_close');
  // /api/health
  srvHandleClient.label('chk_health');
  srvHandleClient.constString(4, S('/api/health'));
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'equals', ['Ljava/lang/Object;']), [2, 4]);
  srvHandleClient.moveResult(6);
  srvHandleClient.ifEqz(6, 'chk_host_info');
  srvHandleClient.constString(4, S(healthJson));
  srvHandleClient.invokeVirtual(M(serverDesc, 'writeJsonResponse', ['Ljava/io/OutputStream;', 'Ljava/lang/String;']), [11, 5, 4]);
  srvHandleClient.goto16('hc_close');
  // /api/host-link/info
  srvHandleClient.label('chk_host_info');
  srvHandleClient.constString(4, S('/api/host-link/info'));
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'equals', ['Ljava/lang/Object;']), [2, 4]);
  srvHandleClient.moveResult(6);
  srvHandleClient.ifEqz(6, 'chk_watch_state');
  srvHandleClient.invokeVirtual(M(serverDesc, 'buildHostInfoJson', []), [11]);
  srvHandleClient.moveResultObject(4);
  srvHandleClient.invokeVirtual(M(serverDesc, 'writeJsonResponse', ['Ljava/io/OutputStream;', 'Ljava/lang/String;']), [11, 5, 4]);
  srvHandleClient.goto16('hc_close');
  // /api/watch/state
  srvHandleClient.label('chk_watch_state');
  srvHandleClient.constString(4, S('/api/watch/state'));
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'equals', ['Ljava/lang/Object;']), [2, 4]);
  srvHandleClient.moveResult(6);
  srvHandleClient.ifEqz(6, 'serve_static');
  srvHandleClient.constString(4, S('POST'));
  srvHandleClient.invokeVirtual(M('Ljava/lang/String;', 'equals', ['Ljava/lang/Object;']), [1, 4]);
  srvHandleClient.moveResult(6);
  srvHandleClient.ifEqz(6, 'send_watch_state');
  srvHandleClient.ifLez(3, 'send_watch_state');
  srvHandleClient.newArray(4, 3, T('[C')); // char[contentLen]
  srvHandleClient.const4(6, 0);
  srvHandleClient.invokeVirtual(M('Ljava/io/BufferedReader;', 'read', ['[C', 'I', 'I']), [0, 4, 6, 3]);
  srvHandleClient.moveResult(7);
  srvHandleClient.ifLez(7, 'send_watch_state');
  srvHandleClient.newInstance(8, T('Ljava/lang/String;'));
  srvHandleClient.const4(6, 0);
  srvHandleClient.invokeDirect(M('Ljava/lang/String;', '<init>', ['[C', 'I', 'I']), [8, 4, 6, 7]);
  srvHandleClient.invokeVirtual(M(serverDesc, 'writeStateJson', ['Ljava/lang/String;']), [11, 8]);
  srvHandleClient.moveResult(6);
  srvHandleClient.label('send_watch_state');
  srvHandleClient.invokeVirtual(M(serverDesc, 'readStateJson', []), [11]);
  srvHandleClient.moveResultObject(4);
  srvHandleClient.invokeVirtual(M(serverDesc, 'writeJsonResponse', ['Ljava/io/OutputStream;', 'Ljava/lang/String;']), [11, 5, 4]);
  srvHandleClient.goto16('hc_close');
  // Static assets
  srvHandleClient.label('serve_static');
  srvHandleClient.invokeVirtual(M(serverDesc, 'serveAsset', ['Ljava/io/OutputStream;', 'Ljava/lang/String;']), [11, 5, 2]);
  srvHandleClient.goto16('hc_close');
  srvHandleClient.label('hc_catch');
  srvHandleClient.tryEndJumpHandler('hc_catch');
  srvHandleClient.moveException(0);
  srvHandleClient.label('hc_close');
  srvHandleClient.tryStart();
  srvHandleClient.invokeVirtual(M('Ljava/net/Socket;', 'close', []), [12]);
  srvHandleClient.returnVoid();
  srvHandleClient.label('close_catch');
  srvHandleClient.tryEndJumpHandler('close_catch');
  srvHandleClient.moveException(0);
  srvHandleClient.returnVoid();

  // 5. WatchBridge
  const wbInit = new DalvikAsm();
  wbInit.invokeDirect(M('Ljava/lang/Object;', '<init>', []), [1]);
  wbInit.iputObject(2, 1, F(bridgeDesc, 'srv', serverDesc));
  wbInit.returnVoid();

  const wbGetHostInfo = new DalvikAsm();
  wbGetHostInfo.igetObject(0, 1, F(bridgeDesc, 'srv', serverDesc));
  wbGetHostInfo.invokeVirtual(M(serverDesc, 'buildHostInfoJson', []), [0]);
  wbGetHostInfo.moveResultObject(0);
  wbGetHostInfo.returnObject(0);

  const wbGetState = new DalvikAsm();
  wbGetState.igetObject(0, 1, F(bridgeDesc, 'srv', serverDesc));
  wbGetState.invokeVirtual(M(serverDesc, 'readStateJson', []), [0]);
  wbGetState.moveResultObject(0);
  wbGetState.returnObject(0);

  const wbSaveState = new DalvikAsm();
  wbSaveState.igetObject(0, 1, F(bridgeDesc, 'srv', serverDesc));
  wbSaveState.invokeVirtual(M(serverDesc, 'writeStateJson', ['Ljava/lang/String;']), [0, 2]);
  wbSaveState.moveResult(0);
  wbSaveState.returnVal(0);

  const wbRestart = new DalvikAsm();
  wbRestart.igetObject(0, 1, F(bridgeDesc, 'srv', serverDesc));
  wbRestart.invokeVirtual(M(serverDesc, 'stopServer', []), [0]);
  wbRestart.invokeVirtual(M(serverDesc, 'startServer', []), [0]);
  wbRestart.const4(0, 1);
  wbRestart.returnVal(0);

  // 6. MainActivity
  const mainInit = new DalvikAsm();
  mainInit.invokeDirect(M('Landroid/app/Activity;', '<init>', []), [0]);
  mainInit.returnVoid();

  const mainInitWebView = new DalvikAsm();
  // regs=8: v0..v4 locals, v5(this), v6(url), v7(softwareLayer)
  mainInitWebView.tryStart();
  mainInitWebView.newInstance(0, T('Landroid/webkit/WebView;'));
  mainInitWebView.invokeDirect(M('Landroid/webkit/WebView;', '<init>', ['Landroid/content/Context;']), [0, 5]);
  mainInitWebView.iputObject(0, 5, F(activityDesc, 'webView', 'Landroid/webkit/WebView;'));
  mainInitWebView.const32(1, 0xff090c10);
  mainInitWebView.invokeVirtual(M('Landroid/view/View;', 'setBackgroundColor', ['I']), [0, 1]);
  mainInitWebView.ifEqz(7, 'skip_sw');
  mainInitWebView.const4(1, 1);
  mainInitWebView.const4(2, 0);
  mainInitWebView.invokeVirtual(M('Landroid/view/View;', 'setLayerType', ['I', 'Landroid/graphics/Paint;']), [0, 1, 2]);
  mainInitWebView.label('skip_sw');
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebView;', 'getSettings', []), [0]);
  mainInitWebView.moveResultObject(1);
  mainInitWebView.const4(2, 1);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setJavaScriptEnabled', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setDomStorageEnabled', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setDatabaseEnabled', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setAllowFileAccess', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setAllowContentAccess', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setAllowFileAccessFromFileURLs', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setAllowUniversalAccessFromFileURLs', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setUseWideViewPort', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setLoadWithOverviewMode', ['Z']), [1, 2]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setLoadsImagesAutomatically', ['Z']), [1, 2]);
  mainInitWebView.const4(2, 0);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebSettings;', 'setMixedContentMode', ['I']), [1, 2]);
  mainInitWebView.sget(1, F('Landroid/os/Build$VERSION;', 'SDK_INT', 'I'));
  mainInitWebView.const16(2, 26);
  mainInitWebView.ifLt(1, 2, 'legacy_wvc');
  mainInitWebView.newInstance(1, T(webViewClientDesc));
  mainInitWebView.invokeDirect(M(webViewClientDesc, '<init>', [activityDesc, 'Ljava/lang/String;', 'I']), [1, 5, 6, 7]);
  mainInitWebView.goto16('set_wvc');
  mainInitWebView.label('legacy_wvc');
  mainInitWebView.newInstance(1, T('Landroid/webkit/WebViewClient;'));
  mainInitWebView.invokeDirect(M('Landroid/webkit/WebViewClient;', '<init>', []), [1]);
  mainInitWebView.label('set_wvc');
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebView;', 'setWebViewClient', ['Landroid/webkit/WebViewClient;']), [0, 1]);
  mainInitWebView.newInstance(1, T(chromeClientDesc));
  mainInitWebView.invokeDirect(M(chromeClientDesc, '<init>', [activityDesc]), [1, 5]);
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebView;', 'setWebChromeClient', ['Landroid/webkit/WebChromeClient;']), [0, 1]);
  mainInitWebView.invokeVirtual(M('Landroid/app/Activity;', 'setContentView', ['Landroid/view/View;']), [5, 0]);
  mainInitWebView.invokeVirtual(M('Landroid/view/View;', 'requestFocus', []), [0]);
  mainInitWebView.moveResult(1);
  mainInitWebView.goto16('attach_bridge');
  mainInitWebView.label('wv_catch');
  mainInitWebView.tryEndJumpHandler('wv_catch');
  mainInitWebView.moveException(0);
  mainInitWebView.newInstance(1, T('Landroid/widget/TextView;'));
  mainInitWebView.invokeDirect(M('Landroid/widget/TextView;', '<init>', ['Landroid/content/Context;']), [1, 5]);
  mainInitWebView.const32(2, 0xff090c10);
  mainInitWebView.invokeVirtual(M('Landroid/view/View;', 'setBackgroundColor', ['I']), [1, 2]);
  mainInitWebView.const32(2, 0xffffffff);
  mainInitWebView.invokeVirtual(M('Landroid/widget/TextView;', 'setTextColor', ['I']), [1, 2]);
  mainInitWebView.constString(0, S('WebView initialization failed'));
  mainInitWebView.invokeVirtual(M('Landroid/widget/TextView;', 'setText', ['Ljava/lang/CharSequence;']), [1, 0]);
  mainInitWebView.invokeVirtual(M('Landroid/app/Activity;', 'setContentView', ['Landroid/view/View;']), [5, 1]);
  mainInitWebView.const4(0, 0);
  mainInitWebView.returnVal(0);

  mainInitWebView.label('attach_bridge');
  mainInitWebView.tryStart();
  mainInitWebView.igetObject(1, 5, F(activityDesc, 'watchServer', serverDesc));
  mainInitWebView.ifEqz(1, 'do_load');
  mainInitWebView.newInstance(2, T(bridgeDesc));
  mainInitWebView.invokeDirect(M(bridgeDesc, '<init>', [serverDesc]), [2, 1]);
  mainInitWebView.constString(3, S('PlatyPiWatch'));
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebView;', 'addJavascriptInterface', ['Ljava/lang/Object;', 'Ljava/lang/String;']), [0, 2, 3]);
  mainInitWebView.goto16('do_load');
  mainInitWebView.label('bridge_catch');
  mainInitWebView.tryEndJumpHandler('bridge_catch');
  mainInitWebView.moveException(1);

  mainInitWebView.label('do_load');
  mainInitWebView.tryStart();
  mainInitWebView.invokeVirtual(M('Landroid/webkit/WebView;', 'loadUrl', ['Ljava/lang/String;']), [0, 6]);
  mainInitWebView.label('load_catch');
  mainInitWebView.tryEndJumpHandler('load_catch');
  mainInitWebView.moveException(1);
  mainInitWebView.const4(0, 1);
  mainInitWebView.returnVal(0);

  const mainOnCreate = new DalvikAsm();
  // regs=7: v0..v4 locals, v5(this), v6(bundle)
  mainOnCreate.invokeSuper(M('Landroid/app/Activity;', 'onCreate', ['Landroid/os/Bundle;']), [5, 6]);
  mainOnCreate.tryStart();
  mainOnCreate.invokeVirtual(M('Landroid/app/Activity;', 'getWindow', []), [5]);
  mainOnCreate.moveResultObject(0);
  mainOnCreate.ifEqz(0, 'after_win');
  mainOnCreate.const16(1, 0x80); // FLAG_KEEP_SCREEN_ON
  mainOnCreate.invokeVirtual(M('Landroid/view/Window;', 'addFlags', ['I']), [0, 1]);
  mainOnCreate.label('after_win');
  mainOnCreate.invokeStatic(M('Ljava/lang/Thread;', 'getDefaultUncaughtExceptionHandler', []), []);
  mainOnCreate.moveResultObject(0);
  mainOnCreate.newInstance(1, T(crashHandlerDesc));
  mainOnCreate.invokeDirect(M(crashHandlerDesc, '<init>', ['Landroid/content/Context;', 'Ljava/lang/Thread$UncaughtExceptionHandler;']), [1, 5, 0]);
  mainOnCreate.invokeStatic(M('Ljava/lang/Thread;', 'setDefaultUncaughtExceptionHandler', ['Ljava/lang/Thread$UncaughtExceptionHandler;']), [1]);
  mainOnCreate.label('oncreate_prep_catch');
  mainOnCreate.tryEndJumpHandler('oncreate_prep_catch');
  mainOnCreate.moveException(0);

  // Start WatchHttpServer on port 3000
  mainOnCreate.tryStart();
  mainOnCreate.invokeVirtual(M('Landroid/content/Context;', 'getApplicationContext', []), [5]);
  mainOnCreate.moveResultObject(0);
  mainOnCreate.newInstance(1, T(serverDesc));
  mainOnCreate.const16(2, hostPort);
  mainOnCreate.invokeDirect(M(serverDesc, '<init>', ['Landroid/content/Context;', 'I']), [1, 0, 2]);
  mainOnCreate.iputObject(1, 5, F(activityDesc, 'watchServer', serverDesc));
  mainOnCreate.invokeVirtual(M(serverDesc, 'startServer', []), [1]);
  mainOnCreate.label('srv_start_catch');
  mainOnCreate.tryEndJumpHandler('srv_start_catch');
  mainOnCreate.moveException(0);

  mainOnCreate.const4(0, 0);
  mainOnCreate.constString(1, S(targetUrl));
  mainOnCreate.invokeVirtual(M(activityDesc, 'initWebView', ['Ljava/lang/String;', 'Z']), [5, 1, 0]);
  mainOnCreate.moveResult(0);
  mainOnCreate.returnVoid();

  const mainRecoverSoftware = new DalvikAsm();
  mainRecoverSoftware.constString(0, S(safeModeUrl));
  mainRecoverSoftware.const4(1, 1);
  mainRecoverSoftware.invokeVirtual(M(activityDesc, 'initWebView', ['Ljava/lang/String;', 'Z']), [4, 0, 1]);
  mainRecoverSoftware.moveResult(0);
  mainRecoverSoftware.returnVal(0);

  const mainOnBack = new DalvikAsm();
  mainOnBack.tryStart();
  mainOnBack.igetObject(0, 2, F(activityDesc, 'webView', 'Landroid/webkit/WebView;'));
  mainOnBack.ifEqz(0, 'super_back');
  mainOnBack.invokeVirtual(M('Landroid/webkit/WebView;', 'canGoBack', []), [0]);
  mainOnBack.moveResult(1);
  mainOnBack.ifEqz(1, 'super_back');
  mainOnBack.invokeVirtual(M('Landroid/webkit/WebView;', 'goBack', []), [0]);
  mainOnBack.returnVoid();
  mainOnBack.label('back_catch');
  mainOnBack.tryEndJumpHandler('back_catch');
  mainOnBack.moveException(0);
  mainOnBack.label('super_back');
  mainOnBack.invokeSuper(M('Landroid/app/Activity;', 'onBackPressed', []), [2]);
  mainOnBack.returnVoid();

  const mainOnDestroy = new DalvikAsm();
  mainOnDestroy.invokeSuper(M('Landroid/app/Activity;', 'onDestroy', []), [3]);
  mainOnDestroy.tryStart();
  mainOnDestroy.igetObject(0, 3, F(activityDesc, 'watchServer', serverDesc));
  mainOnDestroy.ifEqz(0, 'destroy_wv');
  mainOnDestroy.invokeVirtual(M(serverDesc, 'stopServer', []), [0]);
  mainOnDestroy.label('destroy_wv');
  mainOnDestroy.igetObject(0, 3, F(activityDesc, 'webView', 'Landroid/webkit/WebView;'));
  mainOnDestroy.ifEqz(0, 'destroy_done');
  mainOnDestroy.const4(1, 0);
  mainOnDestroy.iputObject(1, 3, F(activityDesc, 'webView', 'Landroid/webkit/WebView;'));
  mainOnDestroy.invokeVirtual(M('Landroid/webkit/WebView;', 'stopLoading', []), [0]);
  mainOnDestroy.invokeVirtual(M('Landroid/webkit/WebView;', 'destroy', []), [0]);
  mainOnDestroy.label('destroy_done');
  mainOnDestroy.returnVoid();
  mainOnDestroy.label('destroy_catch');
  mainOnDestroy.tryEndJumpHandler('destroy_catch');
  mainOnDestroy.moveException(0);
  mainOnDestroy.returnVoid();

  const classes: DexClassSpec[] = [
    {
      descriptor: activityDesc,
      superDescriptor: 'Landroid/app/Activity;',
      accessFlags: 0x0001,
      sourceFile: 'MainActivity.java',
      fields: [
        { name: 'safeModeBoot', type: 'Z', accessFlags: 0x0002 },
        { name: 'watchServer', type: serverDesc, accessFlags: 0x0002 },
        { name: 'webView', type: 'Landroid/webkit/WebView;', accessFlags: 0x0002 },
      ],
      directMethods: [
        { name: '<init>', ret: 'V', params: [], accessFlags: 0x10001, code: mainInit.finalize(1, 1, 1) },
      ],
      virtualMethods: [
        { name: 'initWebView', ret: 'Z', params: ['Ljava/lang/String;', 'Z'], accessFlags: 0x0001, code: mainInitWebView.finalize(8, 3, 4) },
        { name: 'onCreate', ret: 'V', params: ['Landroid/os/Bundle;'], accessFlags: 0x0004, code: mainOnCreate.finalize(7, 2, 3) },
        { name: 'recoverWebViewSoftware', ret: 'Z', params: [], accessFlags: 0x0001, code: mainRecoverSoftware.finalize(5, 1, 3) },
        { name: 'onBackPressed', ret: 'V', params: [], accessFlags: 0x0001, code: mainOnBack.finalize(3, 1, 1) },
        { name: 'onDestroy', ret: 'V', params: [], accessFlags: 0x0004, code: mainOnDestroy.finalize(4, 1, 1) },
      ],
    },
    {
      descriptor: crashHandlerDesc,
      superDescriptor: 'Ljava/lang/Object;',
      interfaces: ['Ljava/lang/Thread$UncaughtExceptionHandler;'],
      accessFlags: 0x0001,
      sourceFile: 'PlatyPiCrashHandler.java',
      fields: [
        { name: 'ctx', type: 'Landroid/content/Context;', accessFlags: 0x0002 },
        { name: 'prev', type: 'Ljava/lang/Thread$UncaughtExceptionHandler;', accessFlags: 0x0002 },
      ],
      directMethods: [
        {
          name: '<init>',
          ret: 'V',
          params: ['Landroid/content/Context;', 'Ljava/lang/Thread$UncaughtExceptionHandler;'],
          accessFlags: 0x10001,
          code: crashInit.finalize(4, 3, 1),
        },
      ],
      virtualMethods: [
        {
          name: 'uncaughtException',
          ret: 'V',
          params: ['Ljava/lang/Thread;', 'Ljava/lang/Throwable;'],
          accessFlags: 0x0001,
          code: crashUncaught.finalize(8, 3, 3),
        },
      ],
    },
    {
      descriptor: chromeClientDesc,
      superDescriptor: 'Landroid/webkit/WebChromeClient;',
      accessFlags: 0x0001,
      sourceFile: 'PlatyPiWebChromeClient.java',
      fields: [{ name: 'activity', type: activityDesc, accessFlags: 0x0002 }],
      directMethods: [
        { name: '<init>', ret: 'V', params: [activityDesc], accessFlags: 0x10001, code: chromeInit.finalize(3, 2, 1) },
      ],
      virtualMethods: [
        { name: 'onConsoleMessage', ret: 'Z', params: ['Landroid/webkit/ConsoleMessage;'], accessFlags: 0x0001, code: chromeConsole.finalize(2, 2, 0) },
      ],
    },
    {
      descriptor: webViewClientDesc,
      superDescriptor: 'Landroid/webkit/WebViewClient;',
      accessFlags: 0x0001,
      sourceFile: 'PlatyPiWebViewClient.java',
      fields: [
        { name: 'activity', type: activityDesc, accessFlags: 0x0002 },
        { name: 'fallbackUrl', type: 'Ljava/lang/String;', accessFlags: 0x0002 },
        { name: 'renderRetryCount', type: 'I', accessFlags: 0x0002 },
      ],
      directMethods: [
        { name: '<init>', ret: 'V', params: [activityDesc, 'Ljava/lang/String;', 'I'], accessFlags: 0x10001, code: wvcInit.finalize(5, 4, 1) },
      ],
      virtualMethods: [
        { name: 'onPageFinished', ret: 'V', params: ['Landroid/webkit/WebView;', 'Ljava/lang/String;'], accessFlags: 0x0001, code: wvcFinished.finalize(3, 3, 3) },
        {
          name: 'onReceivedError',
          ret: 'V',
          params: ['Landroid/webkit/WebView;', 'Landroid/webkit/WebResourceRequest;', 'Landroid/webkit/WebResourceError;'],
          accessFlags: 0x0001,
          code: wvcErr.finalize(4, 4, 4),
        },
        {
          name: 'onRenderProcessGone',
          ret: 'Z',
          params: ['Landroid/webkit/WebView;', 'Landroid/webkit/RenderProcessGoneDetail;'],
          accessFlags: 0x0001,
          code: wvcGone.finalize(7, 3, 2),
        },
      ],
    },
    {
      descriptor: bridgeDesc,
      superDescriptor: 'Ljava/lang/Object;',
      accessFlags: 0x0001,
      sourceFile: 'WatchBridge.java',
      fields: [{ name: 'srv', type: serverDesc, accessFlags: 0x0002 }],
      directMethods: [
        { name: '<init>', ret: 'V', params: [serverDesc], accessFlags: 0x10001, code: wbInit.finalize(3, 2, 1) },
      ],
      virtualMethods: [
        {
          name: 'getWatchHostInfo',
          ret: 'Ljava/lang/String;',
          params: [],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: wbGetHostInfo.finalize(2, 1, 1),
        },
        {
          name: 'getWatchStateJson',
          ret: 'Ljava/lang/String;',
          params: [],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: wbGetState.finalize(2, 1, 1),
        },
        {
          name: 'saveWatchStateJson',
          ret: 'Z',
          params: ['Ljava/lang/String;'],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: wbSaveState.finalize(3, 2, 2),
        },
        {
          name: 'restartHost',
          ret: 'Z',
          params: [],
          accessFlags: 0x0001,
          runtimeAnnotations: ['Landroid/webkit/JavascriptInterface;'],
          code: wbRestart.finalize(2, 1, 1),
        },
      ],
    },
    {
      descriptor: serverDesc,
      superDescriptor: 'Ljava/lang/Object;',
      interfaces: ['Ljava/lang/Runnable;'],
      accessFlags: 0x0001,
      sourceFile: 'WatchHttpServer.java',
      fields: serverFieldSpecs,
      directMethods: [
        { name: '<init>', ret: 'V', params: ['Landroid/content/Context;', 'I'], accessFlags: 0x10001, code: srvInit.finalize(4, 3, 1) },
      ],
      virtualMethods: [
        { name: 'startServer', ret: 'V', params: [], accessFlags: 0x0001, code: srvStart.finalize(5, 1, 3) },
        { name: 'stopServer', ret: 'V', params: [], accessFlags: 0x0001, code: srvStop.finalize(4, 1, 1) },
        { name: 'run', ret: 'V', params: [], accessFlags: 0x0001, code: srvRun.finalize(6, 1, 2) },
        { name: 'handleClient', ret: 'V', params: ['Ljava/net/Socket;'], accessFlags: 0x0001, code: srvHandleClient.finalize(13, 2, 4) },
        { name: 'serveAsset', ret: 'V', params: ['Ljava/io/OutputStream;', 'Ljava/lang/String;'], accessFlags: 0x0001, code: srvServeAsset.finalize(10, 3, 4) },
        { name: 'writeJsonResponse', ret: 'V', params: ['Ljava/io/OutputStream;', 'Ljava/lang/String;'], accessFlags: 0x0001, code: srvWriteJson.finalize(7, 3, 2) },
        { name: 'guessMime', ret: 'Ljava/lang/String;', params: ['Ljava/lang/String;'], accessFlags: 0x0001, code: srvGuessMime.finalize(5, 2, 2) },
        { name: 'readStateJson', ret: 'Ljava/lang/String;', params: [], accessFlags: 0x0001, code: srvReadState.finalize(7, 1, 4) },
        { name: 'writeStateJson', ret: 'Z', params: ['Ljava/lang/String;'], accessFlags: 0x0001, code: srvWriteState.finalize(6, 2, 3) },
        { name: 'buildLanIpsArray', ret: 'Lorg/json/JSONArray;', params: [], accessFlags: 0x0001, code: srvLanIps.finalize(7, 1, 2) },
        { name: 'buildHostInfoJson', ret: 'Ljava/lang/String;', params: [], accessFlags: 0x0001, code: srvHostInfo.finalize(11, 1, 3) },
      ],
    },
  ];

  return assembleMultiClassDex({
    classes,
    precomputedTables: tables,
  });
}
