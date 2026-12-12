import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { computeCrc32 } from './zipBuilder.ts';

export interface BuildApkOptions {
  packageId?: string;
  appName?: string;
  versionName?: string;
  versionCode?: number;
  targetUrl: string;
  iconPng512: Uint8Array;
  iconPng192?: Uint8Array;
  iconMaskable512?: Uint8Array;
  assets?: Array<{ path: string; content: Uint8Array | string }>;
  signingKeyPem?: string;
  signingCertDer?: Uint8Array;
}

export interface ApkSigningIdentity {
  privateKeyPem: string;
  certificateDer: Buffer;
  sha256Fingerprint: string;
}

export interface BuiltApkArtifact {
  buffer: Buffer;
  filename: string;
  packageId: string;
  versionName: string;
  versionCode: number;
  sha256: string;
  signingFingerprint: string;
  signingIdentity: ApkSigningIdentity;
}

// ============================================================================
// 1. Minimal ASN.1 DER Builder for X.509 v3 Certificate & PKCS#7 SignedData
// ============================================================================

function derLen(len: number): Buffer {
  if (len < 0x80) return Buffer.from([len]);
  const bytes: number[] = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTlv(tag: number, content: Uint8Array): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLen(content.length), Buffer.from(content)]);
}

function derSeq(...items: Uint8Array[]): Buffer {
  return derTlv(0x30, Buffer.concat(items.map((x) => Buffer.from(x))));
}

function derSet(...items: Uint8Array[]): Buffer {
  return derTlv(0x31, Buffer.concat(items.map((x) => Buffer.from(x))));
}

function derInt(value: number | bigint | Uint8Array): Buffer {
  if (value instanceof Uint8Array) {
    let b = Buffer.from(value);
    while (b.length > 1 && b[0] === 0 && (b[1] & 0x80) === 0) {
      b = b.subarray(1);
    }
    if (b.length === 0 || (b[0] & 0x80) !== 0) {
      b = Buffer.concat([Buffer.from([0]), b]);
    }
    return derTlv(0x02, b);
  }
  let n = typeof value === 'bigint' ? value : BigInt(value);
  if (n === 0n) return derTlv(0x02, Buffer.from([0]));
  const bytes: number[] = [];
  while (n > 0n) {
    bytes.unshift(Number(n & 0xffn));
    n >>= 8n;
  }
  if ((bytes[0] & 0x80) !== 0) bytes.unshift(0);
  return derTlv(0x02, Buffer.from(bytes));
}

function derOid(oidStr: string): Buffer {
  const parts = oidStr.split('.').map(Number);
  const out: number[] = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let v = parts[i];
    if (v === 0) {
      out.push(0);
      continue;
    }
    const enc: number[] = [];
    while (v > 0) {
      enc.unshift((v & 0x7f) | (enc.length > 0 ? 0x80 : 0));
      v >>>= 7;
    }
    out.push(...enc);
  }
  return derTlv(0x06, Buffer.from(out));
}

function derNull(): Buffer {
  return Buffer.from([0x05, 0x00]);
}

function derOctet(data: Uint8Array): Buffer {
  return derTlv(0x04, data);
}

function derBitString(data: Uint8Array, unusedBits = 0): Buffer {
  return derTlv(0x03, Buffer.concat([Buffer.from([unusedBits]), Buffer.from(data)]));
}

function derUtf8(str: string): Buffer {
  return derTlv(0x0c, Buffer.from(str, 'utf8'));
}

function derPrintable(str: string): Buffer {
  return derTlv(0x13, Buffer.from(str, 'ascii'));
}

function derGeneralizedTime(date: Date): Buffer {
  const iso = date.toISOString().replace(/[-:T]/g, '').slice(0, 14) + 'Z';
  return derTlv(0x18, Buffer.from(iso, 'ascii'));
}

function derUtcTime(date: Date): Buffer {
  const iso = date.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z';
  return derTlv(0x17, Buffer.from(iso, 'ascii'));
}

function derCtx(tagNum: number, content: Uint8Array, constructed = true): Buffer {
  return derTlv((constructed ? 0xa0 : 0x80) | (tagNum & 0x1f), content);
}

const OID_RSA_ENCRYPTION = '1.2.840.113549.1.1.1';
const OID_SHA256_WITH_RSA = '1.2.840.113549.1.1.11';
const OID_SHA256 = '2.16.840.1.101.3.4.2.1';
const OID_PKCS7_DATA = '1.2.840.113549.1.7.1';
const OID_PKCS7_SIGNED_DATA = '1.2.840.113549.1.7.2';
const OID_CONTENT_TYPE = '1.2.840.113549.1.9.3';
const OID_MESSAGE_DIGEST = '1.2.840.113549.1.9.4';

function buildX509Name(commonName: string, org: string, orgUnit: string): Buffer {
  return derSeq(
    derSet(derSeq(derOid('2.5.4.6'), derPrintable('AU'))),
    derSet(derSeq(derOid('2.5.4.10'), derUtf8(org))),
    derSet(derSeq(derOid('2.5.4.11'), derUtf8(orgUnit))),
    derSet(derSeq(derOid('2.5.4.3'), derUtf8(commonName)))
  );
}

/**
 * Generates an RSA-2048 keypair and self-signed X.509 v3 certificate in pure Node.js crypto.
 */
export function generateApkSigningIdentity(
  commonName = 'PlatyPi Release Signing',
  org = 'PlatyPi'
): ApkSigningIdentity {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicExponent: 0x10001,
  });
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;

  const serial = Buffer.concat([Buffer.from([0x01]), crypto.randomBytes(7)]);
  const name = buildX509Name(commonName, org, 'Android');
  const notBefore = new Date('2025-01-01T00:00:00Z');
  const notAfter = new Date('2052-01-01T00:00:00Z');
  const algId = derSeq(derOid(OID_SHA256_WITH_RSA), derNull());

  const tbsCertificate = derSeq(
    derCtx(0, derInt(2)), // v3 (2)
    derInt(serial),
    algId,
    name,
    derSeq(derUtcTime(notBefore), derGeneralizedTime(notAfter)),
    name,
    spkiDer
  );

  const signature = crypto.sign('RSA-SHA256', tbsCertificate, privateKeyPem);
  const certificateDer = derSeq(tbsCertificate, algId, derBitString(signature));
  const sha256Fingerprint = crypto.createHash('sha256').update(certificateDer).digest('hex');

  return {
    privateKeyPem,
    certificateDer,
    sha256Fingerprint,
  };
}

interface ParsedCertMetadata {
  issuerDer: Buffer;
  serialIntDer: Buffer;
}

function readDerLength(buf: Buffer, offset: number): { length: number; next: number } {
  const first = buf[offset];
  if ((first & 0x80) === 0) return { length: first, next: offset + 1 };
  const numBytes = first & 0x7f;
  let len = 0;
  for (let i = 0; i < numBytes; i++) {
    len = (len << 8) | buf[offset + 1 + i];
  }
  return { length: len, next: offset + 1 + numBytes };
}

function readDerElement(buf: Buffer, offset: number): { tag: number; contentStart: number; length: number; end: number; raw: Buffer } {
  const tag = buf[offset];
  const { length, next } = readDerLength(buf, offset + 1);
  const end = next + length;
  return {
    tag,
    contentStart: next,
    length,
    end,
    raw: buf.subarray(offset, end),
  };
}

function parseCertificateIssuerAndSerial(certDer: Buffer): ParsedCertMetadata {
  const top = readDerElement(certDer, 0);
  const tbs = readDerElement(certDer, top.contentStart);
  let cursor = tbs.contentStart;
  const first = readDerElement(certDer, cursor);
  let serialEl = first;
  if ((first.tag & 0xe0) === 0xa0) {
    // Explicit [0] version tag present
    cursor = first.end;
    serialEl = readDerElement(certDer, cursor);
  }
  const sigAlgEl = readDerElement(certDer, serialEl.end);
  const issuerEl = readDerElement(certDer, sigAlgEl.end);
  return {
    issuerDer: issuerEl.raw,
    serialIntDer: serialEl.raw,
  };
}

function buildPkcs7SignatureBlock(
  sfBytes: Uint8Array,
  privateKeyPem: string,
  certDer: Buffer
): Buffer {
  const { issuerDer, serialIntDer } = parseCertificateIssuerAndSerial(certDer);
  const sfDigest = crypto.createHash('sha256').update(sfBytes).digest();

  const sha256Alg = derSeq(derOid(OID_SHA256), derNull());
  const rsaAlg = derSeq(derOid(OID_RSA_ENCRYPTION), derNull());

  const attrContentType = derSeq(derOid(OID_CONTENT_TYPE), derSet(derOid(OID_PKCS7_DATA)));
  const attrMessageDigest = derSeq(derOid(OID_MESSAGE_DIGEST), derSet(derOctet(sfDigest)));
  // Sorted in ascending DER byte order for SET OF
  const authAttrsList = [attrContentType, attrMessageDigest].sort(Buffer.compare);
  const signedAttrsSet = derSet(...authAttrsList);
  const sigInput = signedAttrsSet;
  const rsaSig = crypto.sign('RSA-SHA256', sigInput, privateKeyPem);

  const authAttrsImplicit = derCtx(0, signedAttrsSet.subarray(1 + derLen(signedAttrsSet.length - 2).length), true);
  // Build clean implicit [0] content directly from serialized attrs
  const innerAttrs = Buffer.concat(authAttrsList);
  const implicitAuthAttrs = derCtx(0, innerAttrs, true);

  const signerInfo = derSeq(
    derInt(1),
    derSeq(issuerDer, serialIntDer),
    sha256Alg,
    implicitAuthAttrs,
    rsaAlg,
    derOctet(rsaSig)
  );
  void authAttrsImplicit;

  const signedData = derSeq(
    derInt(1),
    derSet(sha256Alg),
    derSeq(derOid(OID_PKCS7_DATA)), // detached content
    derCtx(0, certDer, true),
    derSet(signerInfo)
  );

  return derSeq(derOid(OID_PKCS7_SIGNED_DATA), derCtx(0, signedData, true));
}

// ============================================================================
// 2. Android Binary String Pool Helper (UTF-16LE, 4-byte aligned)
// ============================================================================

function buildUtf16StringPoolChunk(strings: string[]): Buffer {
  const encodedEntries: Buffer[] = [];
  const offsets: number[] = [];
  let cursor = 0;

  for (const s of strings) {
    offsets.push(cursor);
    const charLen = s.length;
    const lenBuf =
      charLen < 0x8000
        ? Buffer.from([charLen & 0xff, (charLen >> 8) & 0xff])
        : Buffer.from([
            ((charLen >> 16) & 0x7f) | 0x80,
            (charLen >> 24) & 0xff,
            charLen & 0xff,
            (charLen >> 8) & 0xff,
          ]);
    const textBuf = Buffer.from(s, 'utf16le');
    const nullBuf = Buffer.from([0x00, 0x00]);
    const entry = Buffer.concat([lenBuf, textBuf, nullBuf]);
    encodedEntries.push(entry);
    cursor += entry.length;
  }

  let stringsData = Buffer.concat(encodedEntries);
  const pad = (4 - (stringsData.length % 4)) % 4;
  if (pad > 0) {
    stringsData = Buffer.concat([stringsData, Buffer.alloc(pad, 0)]);
  }

  const headerSize = 28;
  const offsetsSize = strings.length * 4;
  const stringsStart = headerSize + offsetsSize;
  const totalSize = stringsStart + stringsData.length;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0x0001, 0); // RES_STRING_POOL_TYPE
  header.writeUInt16LE(headerSize, 2);
  header.writeUInt32LE(totalSize, 4);
  header.writeUInt32LE(strings.length, 8);
  header.writeUInt32LE(0, 12); // styleCount
  header.writeUInt32LE(0, 16); // flags: UTF-16LE
  header.writeUInt32LE(stringsStart, 20);
  header.writeUInt32LE(0, 24); // stylesStart

  const offsetsBuf = Buffer.alloc(offsetsSize);
  for (let i = 0; i < offsets.length; i++) {
    offsetsBuf.writeUInt32LE(offsets[i], i * 4);
  }

  return Buffer.concat([header, offsetsBuf, stringsData]);
}

// ============================================================================
// 3. Android Binary XML (AXML) Encoder for AndroidManifest.xml
// ============================================================================

interface AxmlAttrSpec {
  ns: string | null;
  name: string;
  resourceId?: number;
  type: 'string' | 'int' | 'bool' | 'ref';
  value: string | number | boolean;
}

export function buildAndroidManifestAxml(options: {
  packageId: string;
  versionCode: number;
  versionName: string;
  activityName?: string;
}): Buffer {
  const ANDROID_NS = 'http://schemas.android.com/apk/res/android';
  const activityClass = options.activityName ?? `${options.packageId}.MainActivity`;

  // Resource ID attributes MUST occupy indices 0..resourceIds.length-1 matching ResourceMap
  const resourceAttrs: Array<{ name: string; id: number }> = [
    { name: 'theme', id: 0x01010000 },
    { name: 'label', id: 0x01010001 },
    { name: 'icon', id: 0x01010002 },
    { name: 'name', id: 0x01010003 },
    { name: 'exported', id: 0x01010010 },
    { name: 'configChanges', id: 0x0101001f },
    { name: 'minSdkVersion', id: 0x0101020c },
    { name: 'versionCode', id: 0x0101021b },
    { name: 'versionName', id: 0x0101021c },
    { name: 'targetSdkVersion', id: 0x01010270 },
    { name: 'hardwareAccelerated', id: 0x010102d3 },
    { name: 'usesCleartextTraffic', id: 0x010104ec },
    { name: 'roundIcon', id: 0x0101052c },
  ];

  const stringTable: string[] = resourceAttrs.map((a) => a.name);
  const strIndex = (val: string): number => {
    const existing = stringTable.indexOf(val);
    if (existing !== -1) return existing;
    stringTable.push(val);
    return stringTable.length - 1;
  };

  // Pre-register strings cleanly
  const nsPrefixIdx = strIndex('android');
  const nsUriIdx = strIndex(ANDROID_NS);
  strIndex('package');
  strIndex('manifest');
  strIndex('uses-sdk');
  strIndex('uses-permission');
  strIndex('application');
  strIndex('activity');
  strIndex('intent-filter');
  strIndex('action');
  strIndex('category');
  strIndex(options.packageId);
  strIndex(options.versionName);
  strIndex('android.permission.INTERNET');
  strIndex('android.permission.ACCESS_NETWORK_STATE');
  strIndex(activityClass);
  strIndex('android.intent.action.MAIN');
  strIndex('android.intent.category.LAUNCHER');

  const chunks: Buffer[] = [];
  let lineNum = 1;

  const pushNs = (isStart: boolean) => {
    const buf = Buffer.alloc(24);
    buf.writeUInt16LE(isStart ? 0x0100 : 0x0101, 0);
    buf.writeUInt16LE(16, 2);
    buf.writeUInt32LE(24, 4);
    buf.writeUInt32LE(lineNum++, 8);
    buf.writeInt32LE(-1, 12);
    buf.writeInt32LE(nsPrefixIdx, 16);
    buf.writeInt32LE(nsUriIdx, 20);
    chunks.push(buf);
  };

  const pushStartTag = (tag: string, attrs: AxmlAttrSpec[]) => {
    const attrCount = attrs.length;
    const totalSize = 16 + 20 + attrCount * 20;
    const buf = Buffer.alloc(totalSize);
    buf.writeUInt16LE(0x0102, 0); // RES_XML_START_ELEMENT_TYPE
    buf.writeUInt16LE(16, 2);
    buf.writeUInt32LE(totalSize, 4);
    buf.writeUInt32LE(lineNum++, 8);
    buf.writeInt32LE(-1, 12);
    buf.writeInt32LE(-1, 16); // element ns
    buf.writeInt32LE(strIndex(tag), 20);
    buf.writeUInt16LE(20, 24); // attributeStart
    buf.writeUInt16LE(20, 26); // attributeSize
    buf.writeUInt16LE(attrCount, 28);
    buf.writeUInt16LE(0, 30); // idIndex
    buf.writeUInt16LE(0, 32); // classIndex
    buf.writeUInt16LE(0, 34); // styleIndex

    for (let i = 0; i < attrCount; i++) {
      const a = attrs[i];
      const off = 36 + i * 20;
      buf.writeInt32LE(a.ns ? strIndex(a.ns) : -1, off);
      buf.writeInt32LE(strIndex(a.name), off + 4);
      if (a.type === 'string') {
        const valIdx = strIndex(String(a.value));
        buf.writeInt32LE(valIdx, off + 8); // rawValue
        buf.writeUInt16LE(8, off + 12);
        buf.writeUInt8(0, off + 14);
        buf.writeUInt8(0x03, off + 15); // TYPE_STRING
        buf.writeInt32LE(valIdx, off + 16);
      } else if (a.type === 'int') {
        buf.writeInt32LE(-1, off + 8);
        buf.writeUInt16LE(8, off + 12);
        buf.writeUInt8(0, off + 14);
        buf.writeUInt8(0x10, off + 15); // TYPE_INT_DEC
        buf.writeInt32LE(Number(a.value), off + 16);
      } else if (a.type === 'bool') {
        buf.writeInt32LE(-1, off + 8);
        buf.writeUInt16LE(8, off + 12);
        buf.writeUInt8(0, off + 14);
        buf.writeUInt8(0x12, off + 15); // TYPE_INT_BOOLEAN
        buf.writeInt32LE(a.value ? -1 : 0, off + 16);
      } else {
        buf.writeInt32LE(-1, off + 8);
        buf.writeUInt16LE(8, off + 12);
        buf.writeUInt8(0, off + 14);
        buf.writeUInt8(0x01, off + 15); // TYPE_REFERENCE
        buf.writeUInt32LE(Number(a.value) >>> 0, off + 16);
      }
    }
    chunks.push(buf);
  };

  const pushEndTag = (tag: string) => {
    const buf = Buffer.alloc(24);
    buf.writeUInt16LE(0x0103, 0); // RES_XML_END_ELEMENT_TYPE
    buf.writeUInt16LE(16, 2);
    buf.writeUInt32LE(24, 4);
    buf.writeUInt32LE(lineNum++, 8);
    buf.writeInt32LE(-1, 12);
    buf.writeInt32LE(-1, 16);
    buf.writeInt32LE(strIndex(tag), 20);
    chunks.push(buf);
  };

  pushNs(true);
  pushStartTag('manifest', [
    { ns: ANDROID_NS, name: 'versionCode', type: 'int', value: options.versionCode },
    { ns: ANDROID_NS, name: 'versionName', type: 'string', value: options.versionName },
    { ns: null, name: 'package', type: 'string', value: options.packageId },
  ]);

  pushStartTag('uses-sdk', [
    { ns: ANDROID_NS, name: 'minSdkVersion', type: 'int', value: 24 },
    { ns: ANDROID_NS, name: 'targetSdkVersion', type: 'int', value: 34 },
  ]);
  pushEndTag('uses-sdk');

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.INTERNET' },
  ]);
  pushEndTag('uses-permission');

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.ACCESS_NETWORK_STATE' },
  ]);
  pushEndTag('uses-permission');

  pushStartTag('application', [
    { ns: ANDROID_NS, name: 'theme', type: 'ref', value: 0x01030129 }, // @android:style/Theme.DeviceDefault.NoActionBar
    { ns: ANDROID_NS, name: 'label', type: 'ref', value: 0x7f020000 }, // @string/app_name
    { ns: ANDROID_NS, name: 'icon', type: 'ref', value: 0x7f010000 }, // @mipmap/ic_launcher
    { ns: ANDROID_NS, name: 'hardwareAccelerated', type: 'bool', value: true },
    { ns: ANDROID_NS, name: 'usesCleartextTraffic', type: 'bool', value: true },
    { ns: ANDROID_NS, name: 'roundIcon', type: 'ref', value: 0x7f010000 }, // @mipmap/ic_launcher
  ]);

  pushStartTag('activity', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: activityClass },
    { ns: ANDROID_NS, name: 'exported', type: 'bool', value: true },
    // orientation (0x0080) | screenSize (0x0400) | keyboardHidden (0x0020) = 0x04a0
    { ns: ANDROID_NS, name: 'configChanges', type: 'int', value: 0x04a0 },
  ]);
  pushStartTag('intent-filter', []);
  pushStartTag('action', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.intent.action.MAIN' },
  ]);
  pushEndTag('action');
  pushStartTag('category', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.intent.category.LAUNCHER' },
  ]);
  pushEndTag('category');
  pushEndTag('intent-filter');
  pushEndTag('activity');

  pushEndTag('application');
  pushEndTag('manifest');
  pushNs(false);

  const stringPoolChunk = buildUtf16StringPoolChunk(stringTable);
  const resMapSize = 8 + resourceAttrs.length * 4;
  const resMapChunk = Buffer.alloc(resMapSize);
  resMapChunk.writeUInt16LE(0x0180, 0); // RES_XML_RESOURCE_MAP_TYPE
  resMapChunk.writeUInt16LE(8, 2);
  resMapChunk.writeUInt32LE(resMapSize, 4);
  for (let i = 0; i < resourceAttrs.length; i++) {
    resMapChunk.writeUInt32LE(resourceAttrs[i].id, 8 + i * 4);
  }

  const body = Buffer.concat([stringPoolChunk, resMapChunk, ...chunks]);
  const xmlHeader = Buffer.alloc(8);
  xmlHeader.writeUInt16LE(0x0003, 0); // RES_XML_TYPE
  xmlHeader.writeUInt16LE(8, 2);
  xmlHeader.writeUInt32LE(8 + body.length, 4);
  return Buffer.concat([xmlHeader, body]);
}

// ============================================================================
// 4. Android Binary Resource Table (resources.arsc)
// ============================================================================

export function buildResourcesArsc(packageId: string, appName: string): Buffer {
  const iconResPath = 'res/mipmap-xxxhdpi-v4/ic_launcher.png';
  const globalStringPool = buildUtf16StringPoolChunk([iconResPath, appName]);
  const typeStringsPool = buildUtf16StringPoolChunk(['mipmap', 'string']);
  const keyStringsPool = buildUtf16StringPoolChunk(['ic_launcher', 'app_name']);

  const buildTypeGroup = (typeId: number, keyIdx: number, globalStrIdx: number): Buffer => {
    // ResTable_typeSpec (0x0202)
    const spec = Buffer.alloc(20);
    spec.writeUInt16LE(0x0202, 0);
    spec.writeUInt16LE(16, 2);
    spec.writeUInt32LE(20, 4);
    spec.writeUInt8(typeId, 8);
    spec.writeUInt8(0, 9);
    spec.writeUInt16LE(0, 10);
    spec.writeUInt32LE(1, 12); // entryCount
    spec.writeUInt32LE(0, 16); // default spec flags

    // ResTable_type (0x0201)
    const configSize = 64;
    const typeHeaderSize = 20 + configSize; // 84
    const entryTableSize = 4;
    const entrySize = 16; // ResTable_entry (8) + Res_value (8)
    const totalTypeSize = typeHeaderSize + entryTableSize + entrySize;

    const typeBuf = Buffer.alloc(totalTypeSize);
    typeBuf.writeUInt16LE(0x0201, 0);
    typeBuf.writeUInt16LE(typeHeaderSize, 2);
    typeBuf.writeUInt32LE(totalTypeSize, 4);
    typeBuf.writeUInt8(typeId, 8);
    typeBuf.writeUInt8(0, 9);
    typeBuf.writeUInt16LE(0, 10);
    typeBuf.writeUInt32LE(1, 12); // entryCount
    typeBuf.writeUInt32LE(typeHeaderSize + entryTableSize, 16); // entriesStart
    typeBuf.writeUInt32LE(configSize, 20); // ResTable_config.size = 64
    typeBuf.writeUInt32LE(0, typeHeaderSize); // entry offset 0

    const eOff = typeHeaderSize + entryTableSize;
    typeBuf.writeUInt16LE(8, eOff); // ResTable_entry.size
    typeBuf.writeUInt16LE(0, eOff + 2); // flags
    typeBuf.writeUInt32LE(keyIdx, eOff + 4); // key index in keyStringsPool

    typeBuf.writeUInt16LE(8, eOff + 8); // Res_value.size
    typeBuf.writeUInt8(0, eOff + 10); // res0
    typeBuf.writeUInt8(0x03, eOff + 11); // TYPE_STRING
    typeBuf.writeUInt32LE(globalStrIdx, eOff + 12);

    return Buffer.concat([spec, typeBuf]);
  };

  const mipmapGroup = buildTypeGroup(1, 0, 0); // 0x7f010000 -> iconResPath
  const stringGroup = buildTypeGroup(2, 1, 1); // 0x7f020000 -> appName

  const pkgHeaderSize = 288;
  const typeStringsOffset = pkgHeaderSize;
  const keyStringsOffset = typeStringsOffset + typeStringsPool.length;
  const pkgBody = Buffer.concat([typeStringsPool, keyStringsPool, mipmapGroup, stringGroup]);
  const pkgTotalSize = pkgHeaderSize + pkgBody.length;

  const pkgHeader = Buffer.alloc(pkgHeaderSize);
  pkgHeader.writeUInt16LE(0x0200, 0); // RES_TABLE_PACKAGE_TYPE
  pkgHeader.writeUInt16LE(pkgHeaderSize, 2);
  pkgHeader.writeUInt32LE(pkgTotalSize, 4);
  pkgHeader.writeUInt32LE(0x7f, 8); // package id
  Buffer.from(packageId.slice(0, 127), 'utf16le').copy(pkgHeader, 12);
  pkgHeader.writeUInt32LE(typeStringsOffset, 268);
  pkgHeader.writeUInt32LE(2, 272); // lastPublicType
  pkgHeader.writeUInt32LE(keyStringsOffset, 276);
  pkgHeader.writeUInt32LE(2, 280); // lastPublicKey
  pkgHeader.writeUInt32LE(0, 284); // typeIdOffset

  const pkgChunk = Buffer.concat([pkgHeader, pkgBody]);
  const tableHeaderSize = 12;
  const tableTotalSize = tableHeaderSize + globalStringPool.length + pkgChunk.length;
  const tableHeader = Buffer.alloc(tableHeaderSize);
  tableHeader.writeUInt16LE(0x0002, 0); // RES_TABLE_TYPE
  tableHeader.writeUInt16LE(tableHeaderSize, 2);
  tableHeader.writeUInt32LE(tableTotalSize, 4);
  tableHeader.writeUInt32LE(1, 8); // packageCount

  return Buffer.concat([tableHeader, globalStringPool, pkgChunk]);
}

// ============================================================================
// 5. Pure-TS Dalvik Executable (classes.dex, v035) WebView Shell Generator
// ============================================================================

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

export function buildWebViewMainActivityDex(targetUrl: string, packageId = 'app.platypi.companion'): Buffer {
  const activityDesc = `L${packageId.replace(/\./g, '/')}/MainActivity;`;

  interface MethodSig {
    cls: string;
    name: string;
    ret: string;
    params: string[];
  }

  const requiredMethods: MethodSig[] = [
    { cls: 'Landroid/app/Activity;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Landroid/app/Activity;', name: 'onCreate', ret: 'V', params: ['Landroid/os/Bundle;'] },
    { cls: 'Landroid/app/Activity;', name: 'setContentView', ret: 'V', params: ['Landroid/view/View;'] },
    { cls: 'Landroid/webkit/WebChromeClient;', name: '<init>', ret: 'V', params: [] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setAllowFileAccess', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setAllowFileAccessFromFileURLs', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setAllowUniversalAccessFromFileURLs', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setDatabaseEnabled', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setDomStorageEnabled', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setJavaScriptEnabled', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setLoadWithOverviewMode', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebSettings;', name: 'setUseWideViewPort', ret: 'V', params: ['Z'] },
    { cls: 'Landroid/webkit/WebView;', name: '<init>', ret: 'V', params: ['Landroid/content/Context;'] },
    { cls: 'Landroid/webkit/WebView;', name: 'getSettings', ret: 'Landroid/webkit/WebSettings;', params: [] },
    { cls: 'Landroid/webkit/WebView;', name: 'loadUrl', ret: 'V', params: ['Ljava/lang/String;'] },
    { cls: 'Landroid/webkit/WebView;', name: 'setWebChromeClient', ret: 'V', params: ['Landroid/webkit/WebChromeClient;'] },
    { cls: 'Landroid/webkit/WebView;', name: 'setWebViewClient', ret: 'V', params: ['Landroid/webkit/WebViewClient;'] },
    { cls: 'Landroid/webkit/WebViewClient;', name: '<init>', ret: 'V', params: [] },
    { cls: activityDesc, name: '<init>', ret: 'V', params: [] },
    { cls: activityDesc, name: 'onCreate', ret: 'V', params: ['Landroid/os/Bundle;'] },
  ];

  const shortyFor = (ret: string, params: string[]) => {
    const mapChar = (d: string) => (d.startsWith('L') || d.startsWith('[') ? 'L' : d);
    return mapChar(ret) + params.map(mapChar).join('');
  };

  const stringSet = new Set<string>(['MainActivity.java', targetUrl]);
  const typeSet = new Set<string>();
  for (const m of requiredMethods) {
    stringSet.add(m.name);
    stringSet.add(m.cls);
    stringSet.add(m.ret);
    stringSet.add(shortyFor(m.ret, m.params));
    typeSet.add(m.cls);
    typeSet.add(m.ret);
    for (const p of m.params) {
      stringSet.add(p);
      typeSet.add(p);
    }
  }

  // Strictly sort strings in MUTF-8 unsigned byte order
  const strings = Array.from(stringSet).sort((a, b) =>
    Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'))
  );
  const sIdx = (s: string) => strings.indexOf(s);

  // Strictly sort types by descriptor string index
  const types = Array.from(typeSet).sort((a, b) => sIdx(a) - sIdx(b));
  const tIdx = (t: string) => types.indexOf(t);

  // Deduplicate and sort protos by (retTypeIdx, param typeIdx...)
  interface ProtoEntry {
    shorty: string;
    ret: string;
    params: string[];
    retIdx: number;
    paramIdxs: number[];
    key: string;
  }
  const protoMap = new Map<string, ProtoEntry>();
  for (const m of requiredMethods) {
    const key = `${m.ret}(${m.params.join(',')})`;
    if (!protoMap.has(key)) {
      protoMap.set(key, {
        shorty: shortyFor(m.ret, m.params),
        ret: m.ret,
        params: m.params,
        retIdx: tIdx(m.ret),
        paramIdxs: m.params.map(tIdx),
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
  const pIdx = (ret: string, params: string[]) =>
    protos.findIndex((p) => p.key === `${ret}(${params.join(',')})`);

  // Sort methods by (class_idx, name_idx, proto_idx)
  interface MethodEntry extends MethodSig {
    clsIdx: number;
    nameIdx: number;
    protoIdx: number;
  }
  const methods: MethodEntry[] = requiredMethods
    .map((m) => ({
      ...m,
      clsIdx: tIdx(m.cls),
      nameIdx: sIdx(m.name),
      protoIdx: pIdx(m.ret, m.params),
    }))
    .sort((a, b) => a.clsIdx - b.clsIdx || a.nameIdx - b.nameIdx || a.protoIdx - b.protoIdx);
  const mIdx = (cls: string, name: string, params: string[]) =>
    methods.findIndex(
      (m) =>
        m.cls === cls &&
        m.name === name &&
        m.params.length === params.length &&
        m.params.every((p, i) => p === params[i])
    );

  // Layout fixed header + ID sections
  const headerSize = 0x70;
  const stringIdsOff = headerSize;
  const typeIdsOff = stringIdsOff + strings.length * 4;
  const protoIdsOff = typeIdsOff + types.length * 4;
  const methodIdsOff = protoIdsOff + protos.length * 12;
  const classDefsOff = methodIdsOff + methods.length * 8;
  const dataOff = classDefsOff + 32; // 1 class_def

  const dataChunks: Buffer[] = [];
  let dataCursor = dataOff;
  const padData4 = () => {
    const pad = (4 - (dataCursor % 4)) % 4;
    if (pad > 0) {
      dataChunks.push(Buffer.alloc(pad, 0));
      dataCursor += pad;
    }
  };

  // 1. TYPE_LIST section (4-byte aligned, only protos with params.length > 0)
  const protoParamOffs = new Map<string, number>();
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

  // 2. CODE_ITEM section (4-byte aligned)
  const buildCodeItem = (
    regs: number,
    ins: number,
    outs: number,
    insns: number[]
  ): Buffer => {
    const buf = Buffer.alloc(16 + insns.length * 2);
    buf.writeUInt16LE(regs, 0);
    buf.writeUInt16LE(ins, 2);
    buf.writeUInt16LE(outs, 4);
    buf.writeUInt16LE(0, 6); // tries_size
    buf.writeUInt32LE(0, 8); // debug_info_off
    buf.writeUInt32LE(insns.length, 12);
    for (let i = 0; i < insns.length; i++) {
      buf.writeUInt16LE(insns[i] & 0xffff, 16 + i * 2);
    }
    return buf;
  };

  // <init>()V
  const initInsns = [
    0x1070,
    mIdx('Landroid/app/Activity;', '<init>', []),
    0x0000, // invoke-direct {v0}
    0x000e, // return-void
  ];

  // onCreate(Bundle savedInstanceState) -> registers: v0..v3 locals, v4(p0 this), v5(p1 bundle)
  const onCreateInsns = [
    // invoke-super {v4, v5}, Activity.onCreate(Bundle)
    0x206f, mIdx('Landroid/app/Activity;', 'onCreate', ['Landroid/os/Bundle;']), 0x0054,
    // new-instance v0, WebView
    0x0022, tIdx('Landroid/webkit/WebView;'),
    // invoke-direct {v0, v4}, WebView.<init>(Context)
    0x2070, mIdx('Landroid/webkit/WebView;', '<init>', ['Landroid/content/Context;']), 0x0040,
    // invoke-virtual {v0}, WebView.getSettings()
    0x106e, mIdx('Landroid/webkit/WebView;', 'getSettings', []), 0x0000,
    // move-result-object v1
    0x010c,
    // const/4 v2, 1
    0x1212,
    // invoke-virtual {v1, v2}, WebSettings.setJavaScriptEnabled(Z)
    0x206e, mIdx('Landroid/webkit/WebSettings;', 'setJavaScriptEnabled', ['Z']), 0x0021,
    // invoke-virtual {v1, v2}, WebSettings.setDomStorageEnabled(Z)
    0x206e, mIdx('Landroid/webkit/WebSettings;', 'setDomStorageEnabled', ['Z']), 0x0021,
    // invoke-virtual {v1, v2}, WebSettings.setDatabaseEnabled(Z)
    0x206e, mIdx('Landroid/webkit/WebSettings;', 'setDatabaseEnabled', ['Z']), 0x0021,
    // invoke-virtual {v1, v2}, WebSettings.setAllowFileAccess(Z)
    0x206e, mIdx('Landroid/webkit/WebSettings;', 'setAllowFileAccess', ['Z']), 0x0021,
    // invoke-virtual {v1, v2}, WebSettings.setAllowFileAccessFromFileURLs(Z)
    0x206e, mIdx('Landroid/webkit/WebSettings;', 'setAllowFileAccessFromFileURLs', ['Z']), 0x0021,
    // invoke-virtual {v1, v2}, WebSettings.setAllowUniversalAccessFromFileURLs(Z)
    0x206e, mIdx('Landroid/webkit/WebSettings;', 'setAllowUniversalAccessFromFileURLs', ['Z']), 0x0021,
    // invoke-virtual {v1, v2}, WebSettings.setUseWideViewPort(Z) — 1:1 touch CSS viewport
    0x206e, mIdx('Landroid/webkit/WebSettings;', 'setUseWideViewPort', ['Z']), 0x0021,
    // invoke-virtual {v1, v2}, WebSettings.setLoadWithOverviewMode(Z) — responsive screen fit
    0x206e, mIdx('Landroid/webkit/WebSettings;', 'setLoadWithOverviewMode', ['Z']), 0x0021,
    // new-instance v3, WebViewClient
    0x0322, tIdx('Landroid/webkit/WebViewClient;'),
    // invoke-direct {v3}, WebViewClient.<init>()
    0x1070, mIdx('Landroid/webkit/WebViewClient;', '<init>', []), 0x0003,
    // invoke-virtual {v0, v3}, WebView.setWebViewClient(WebViewClient)
    0x206e, mIdx('Landroid/webkit/WebView;', 'setWebViewClient', ['Landroid/webkit/WebViewClient;']), 0x0030,
    // new-instance v3, WebChromeClient
    0x0322, tIdx('Landroid/webkit/WebChromeClient;'),
    // invoke-direct {v3}, WebChromeClient.<init>()
    0x1070, mIdx('Landroid/webkit/WebChromeClient;', '<init>', []), 0x0003,
    // invoke-virtual {v0, v3}, WebView.setWebChromeClient(WebChromeClient)
    0x206e, mIdx('Landroid/webkit/WebView;', 'setWebChromeClient', ['Landroid/webkit/WebChromeClient;']), 0x0030,
    // invoke-virtual {v4, v0}, Activity.setContentView(View)
    0x206e, mIdx('Landroid/app/Activity;', 'setContentView', ['Landroid/view/View;']), 0x0004,
    // const-string v3, targetUrl
    0x031a, sIdx(targetUrl),
    // invoke-virtual {v0, v3}, WebView.loadUrl(String)
    0x206e, mIdx('Landroid/webkit/WebView;', 'loadUrl', ['Ljava/lang/String;']), 0x0030,
    // return-void
    0x000e,
  ];

  padData4();
  const codeFirstOff = dataCursor;
  const initCodeOff = dataCursor;
  const initCodeBuf = buildCodeItem(1, 1, 1, initInsns);
  dataChunks.push(initCodeBuf);
  dataCursor += initCodeBuf.length;

  padData4();
  const onCreateCodeOff = dataCursor;
  const onCreateCodeBuf = buildCodeItem(6, 2, 2, onCreateInsns);
  dataChunks.push(onCreateCodeBuf);
  dataCursor += onCreateCodeBuf.length;

  // 3. CLASS_DATA_ITEM (before or after strings — placing right here keeps code_item contiguous)
  const classDataOff = dataCursor;
  const initMethodIdx = mIdx(activityDesc, '<init>', []);
  const onCreateMethodIdx = mIdx(activityDesc, 'onCreate', ['Landroid/os/Bundle;']);
  const classDataBuf = Buffer.concat([
    encodeUleb128(0), // static_fields_size
    encodeUleb128(0), // instance_fields_size
    encodeUleb128(1), // direct_methods_size (<init>)
    encodeUleb128(1), // virtual_methods_size (onCreate override)
    // direct_method[0]: <init>
    encodeUleb128(initMethodIdx),
    encodeUleb128(0x10001), // ACC_PUBLIC | ACC_CONSTRUCTOR
    encodeUleb128(initCodeOff),
    // virtual_method[0]: onCreate
    encodeUleb128(onCreateMethodIdx),
    encodeUleb128(0x0004), // ACC_PROTECTED
    encodeUleb128(onCreateCodeOff),
  ]);
  dataChunks.push(classDataBuf);
  dataCursor += classDataBuf.length;

  // 4. STRING_DATA_ITEM section
  const stringDataOffs: number[] = [];
  const stringDataFirstOff = dataCursor;
  for (const s of strings) {
    stringDataOffs.push(dataCursor);
    const mutf8 = Buffer.from(s, 'utf8');
    const entry = Buffer.concat([encodeUleb128(s.length), mutf8, Buffer.from([0x00])]);
    dataChunks.push(entry);
    dataCursor += entry.length;
  }

  // 5. MAP_LIST at end (4-byte aligned; ART DexFileVerifier mandates strictly ascending file offsets)
  padData4();
  const mapOff = dataCursor;
  const mapItems: Array<{ type: number; count: number; off: number }> = [
    { type: 0x0000, count: 1, off: 0 }, // TYPE_HEADER_ITEM
    { type: 0x0001, count: strings.length, off: stringIdsOff }, // TYPE_STRING_ID_ITEM
    { type: 0x0002, count: types.length, off: typeIdsOff }, // TYPE_TYPE_ID_ITEM
    { type: 0x0003, count: protos.length, off: protoIdsOff }, // TYPE_PROTO_ID_ITEM
    { type: 0x0005, count: methods.length, off: methodIdsOff }, // TYPE_METHOD_ID_ITEM
    { type: 0x0006, count: 1, off: classDefsOff }, // TYPE_CLASS_DEF_ITEM
    ...(typeListCount > 0 ? [{ type: 0x1001, count: typeListCount, off: typeListFirstOff }] : []), // TYPE_TYPE_LIST
    { type: 0x2001, count: 2, off: codeFirstOff }, // TYPE_CODE_ITEM
    { type: 0x2000, count: 1, off: classDataOff }, // TYPE_CLASS_DATA_ITEM
    { type: 0x2002, count: strings.length, off: stringDataFirstOff }, // TYPE_STRING_DATA_ITEM
    { type: 0x1000, count: 1, off: mapOff }, // TYPE_MAP_LIST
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

  // Assemble full DEX buffer
  const out = Buffer.alloc(fileSize);

  // Header
  Buffer.from('dex\n035\0', 'ascii').copy(out, 0);
  out.writeUInt32LE(fileSize, 32);
  out.writeUInt32LE(headerSize, 36);
  out.writeUInt32LE(0x12345678, 40); // endian_tag
  out.writeUInt32LE(0, 44); // link_size
  out.writeUInt32LE(0, 48); // link_off
  out.writeUInt32LE(mapOff, 52);
  out.writeUInt32LE(strings.length, 56);
  out.writeUInt32LE(stringIdsOff, 60);
  out.writeUInt32LE(types.length, 64);
  out.writeUInt32LE(typeIdsOff, 68);
  out.writeUInt32LE(protos.length, 72);
  out.writeUInt32LE(protoIdsOff, 76);
  out.writeUInt32LE(0, 80); // field_ids_size
  out.writeUInt32LE(0, 84); // field_ids_off
  out.writeUInt32LE(methods.length, 88);
  out.writeUInt32LE(methodIdsOff, 92);
  out.writeUInt32LE(1, 96); // class_defs_size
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
  for (let i = 0; i < methods.length; i++) {
    const m = methods[i];
    const off = methodIdsOff + i * 8;
    out.writeUInt16LE(m.clsIdx, off);
    out.writeUInt16LE(m.protoIdx, off + 2);
    out.writeUInt32LE(sIdx(m.name), off + 4);
  }

  // class_defs[0]
  out.writeUInt32LE(tIdx(activityDesc), classDefsOff);
  out.writeUInt32LE(0x0001, classDefsOff + 4); // ACC_PUBLIC
  out.writeUInt32LE(tIdx('Landroid/app/Activity;'), classDefsOff + 8);
  out.writeUInt32LE(0, classDefsOff + 12); // interfaces_off
  out.writeUInt32LE(sIdx('MainActivity.java'), classDefsOff + 16);
  out.writeUInt32LE(0, classDefsOff + 20); // annotations_off
  out.writeUInt32LE(classDataOff, classDefsOff + 24);
  out.writeUInt32LE(0, classDefsOff + 28); // static_values_off

  // Copy data section
  Buffer.concat(dataChunks).copy(out, dataOff);

  // Compute SHA-1 over [32..fileSize) then Adler-32 over [12..fileSize)
  const sha1 = crypto.createHash('sha1').update(out.subarray(32)).digest();
  sha1.copy(out, 12);
  const chk = adler32(out.subarray(12));
  out.writeUInt32LE(chk, 8);

  return out;
}

// ============================================================================
// 6. Zipaligned APK Archive + APK Signature Scheme v2 Block + v1 JAR Signer
// ============================================================================

interface ApkRawEntry {
  path: string;
  data: Buffer;
  storeUncompressed: boolean;
  align4: boolean;
}

function buildApkZipSections(entries: ApkRawEntry[]): {
  section1Entries: Buffer;
  section3CentralDir: Buffer;
  section4Eocd: Buffer;
} {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.path, 'utf8');
    const crc = computeCrc32(entry.data) >>> 0;

    let method = 0;
    let payload = entry.data;
    if (!entry.storeUncompressed && entry.data.length > 0) {
      const deflated = zlib.deflateRawSync(entry.data, { level: 6 });
      if (deflated.length < entry.data.length) {
        method = 8;
        payload = deflated;
      }
    }

    const headerBaseLen = 30 + nameBuf.length;
    // Align every STORED (uncompressed) entry to a 4-byte boundary (matches zipalign -p 4)
    const alignPad = method === 0 ? (4 - ((offset + headerBaseLen) % 4)) % 4 : 0;
    const extraBuf = alignPad > 0 ? Buffer.alloc(alignPad, 0) : Buffer.alloc(0);

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0x0800, 6); // UTF-8
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10);
    lfh.writeUInt16LE(0x5421, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(entry.data.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(extraBuf.length, 28);

    localParts.push(lfh, nameBuf, extraBuf, payload);

    const cdfh = Buffer.alloc(46);
    cdfh.writeUInt32LE(0x02014b50, 0);
    cdfh.writeUInt16LE(0x031e, 4);
    cdfh.writeUInt16LE(20, 6);
    cdfh.writeUInt16LE(0x0800, 8);
    cdfh.writeUInt16LE(method, 10);
    cdfh.writeUInt16LE(0, 12);
    cdfh.writeUInt16LE(0x5421, 14);
    cdfh.writeUInt32LE(crc, 16);
    cdfh.writeUInt32LE(payload.length, 20);
    cdfh.writeUInt32LE(entry.data.length, 24);
    cdfh.writeUInt16LE(nameBuf.length, 28);
    cdfh.writeUInt16LE(0, 30);
    cdfh.writeUInt16LE(0, 32);
    cdfh.writeUInt16LE(0, 34);
    cdfh.writeUInt16LE(0, 36);
    cdfh.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    cdfh.writeUInt32LE(offset, 42);

    cdParts.push(cdfh, nameBuf);
    offset += 30 + nameBuf.length + extraBuf.length + payload.length;
  }

  const section1Entries = Buffer.concat(localParts);
  const section3CentralDir = Buffer.concat(cdParts);

  const section4Eocd = Buffer.alloc(22);
  section4Eocd.writeUInt32LE(0x06054b50, 0);
  section4Eocd.writeUInt16LE(0, 4);
  section4Eocd.writeUInt16LE(0, 6);
  section4Eocd.writeUInt16LE(entries.length, 8);
  section4Eocd.writeUInt16LE(entries.length, 10);
  section4Eocd.writeUInt32LE(section3CentralDir.length, 12);
  section4Eocd.writeUInt32LE(section1Entries.length, 16); // updated after v2 block splice
  section4Eocd.writeUInt16LE(0, 20);

  return { section1Entries, section3CentralDir, section4Eocd };
}

function lp32(data: Uint8Array): Buffer {
  const header = Buffer.alloc(4);
  header.writeUInt32LE(data.length, 0);
  return Buffer.concat([header, Buffer.from(data)]);
}

function computeApkV2Digest(sections: Buffer[]): Buffer {
  const CHUNK_SIZE = 1024 * 1024;
  const chunkDigests: Buffer[] = [];
  for (const sec of sections) {
    if (sec.length === 0) {
      const h = Buffer.alloc(5);
      h[0] = 0xa5;
      h.writeUInt32LE(0, 1);
      chunkDigests.push(crypto.createHash('sha256').update(h).digest());
      continue;
    }
    for (let pos = 0; pos < sec.length; pos += CHUNK_SIZE) {
      const slice = sec.subarray(pos, Math.min(pos + CHUNK_SIZE, sec.length));
      const prefix = Buffer.alloc(5);
      prefix[0] = 0xa5;
      prefix.writeUInt32LE(slice.length, 1);
      chunkDigests.push(crypto.createHash('sha256').update(prefix).update(slice).digest());
    }
  }
  const topPrefix = Buffer.alloc(5);
  topPrefix[0] = 0x5a;
  topPrefix.writeUInt32LE(chunkDigests.length, 1);
  return crypto
    .createHash('sha256')
    .update(topPrefix)
    .update(Buffer.concat(chunkDigests))
    .digest();
}

function buildApkSigningBlockV2(
  digestSha256: Buffer,
  privateKeyPem: string,
  certDer: Buffer
): Buffer {
  const ALG_RSASSA_PKCS1_SHA256 = 0x0103;
  const algBuf = Buffer.alloc(4);
  algBuf.writeUInt32LE(ALG_RSASSA_PKCS1_SHA256, 0);

  const pubKeyDer = crypto
    .createPublicKey(privateKeyPem)
    .export({ type: 'spki', format: 'der' }) as Buffer;

  const digestEntry = Buffer.concat([algBuf, lp32(digestSha256)]);
  const digests = lp32(lp32(digestEntry));
  const certificates = lp32(lp32(certDer));
  const additionalAttrs = lp32(Buffer.alloc(0));
  const signedDataInner = Buffer.concat([digests, certificates, additionalAttrs]);

  const rsaSig = crypto.sign('RSA-SHA256', signedDataInner, privateKeyPem);
  const signatureEntry = Buffer.concat([algBuf, lp32(rsaSig)]);
  const signatures = lp32(lp32(signatureEntry));

  const signerInner = Buffer.concat([lp32(signedDataInner), signatures, lp32(pubKeyDer)]);
  const signers = lp32(lp32(signerInner));

  const pairHeader = Buffer.alloc(12);
  pairHeader.writeBigUInt64LE(BigInt(4 + signers.length), 0);
  pairHeader.writeUInt32LE(0x7109871a, 8); // APK Signature Scheme v2 Block ID

  const pairBytes = Buffer.concat([pairHeader, signers]);
  const blockBodySize = BigInt(pairBytes.length + 24); // +8 trailing size +16 magic

  const startSize = Buffer.alloc(8);
  startSize.writeBigUInt64LE(blockBodySize, 0);
  const endSize = Buffer.alloc(8);
  endSize.writeBigUInt64LE(blockBodySize, 0);
  const magic = Buffer.from('APK Sig Block 42', 'ascii');

  return Buffer.concat([startSize, pairBytes, endSize, magic]);
}

function foldJarManifestLine(line: string): string {
  if (Buffer.byteLength(line, 'utf8') <= 70) {
    return line;
  }
  const chunks: string[] = [];
  let current = '';
  let maxBytes = 70; // Reserve room for CRLF so every line is <= 72 bytes UTF-8
  for (const ch of line) {
    const next = current + ch;
    if (Buffer.byteLength(next, 'utf8') > maxBytes) {
      chunks.push(current);
      current = ` ${ch}`;
      maxBytes = 70;
    } else {
      current = next;
    }
  }
  if (current) {
    chunks.push(current);
  }
  return chunks.join('\r\n');
}

function buildJarV1ManifestAndSf(
  contentEntries: Array<{ path: string; data: Buffer }>
): { manifestMf: Buffer; certSf: Buffer } {
  const mainHeaderBlock =
    [
      'Manifest-Version: 1.0',
      'Built-By: PlatyPi Release Builder',
      'Created-By: PlatyPi Pure-TS APK Compiler',
    ]
      .map(foldJarManifestLine)
      .join('\r\n') + '\r\n\r\n';

  const manifestSections: string[] = [mainHeaderBlock];
  const sfEntries: Array<{ nameLine: string; entryDigestB64: string }> = [];

  for (const entry of contentEntries) {
    const digestB64 = crypto.createHash('sha256').update(entry.data).digest('base64');
    const nameLine = foldJarManifestLine(`Name: ${entry.path}`);
    const digestLine = foldJarManifestLine(`SHA-256-Digest: ${digestB64}`);
    const entryBlock = `${nameLine}\r\n${digestLine}\r\n\r\n`;
    manifestSections.push(entryBlock);
    sfEntries.push({
      nameLine,
      entryDigestB64: crypto.createHash('sha256').update(entryBlock, 'utf8').digest('base64'),
    });
  }

  const manifestMf = Buffer.from(manifestSections.join(''), 'utf8');
  const manifestDigestB64 = crypto.createHash('sha256').update(manifestMf).digest('base64');
  const mainAttrsDigestB64 = crypto
    .createHash('sha256')
    .update(mainHeaderBlock, 'utf8')
    .digest('base64');

  const sfSections: string[] = [
    [
      'Signature-Version: 1.0',
      'Created-By: PlatyPi Pure-TS APK Compiler',
      `SHA-256-Digest-Manifest: ${manifestDigestB64}`,
      `SHA-256-Digest-Manifest-Main-Attributes: ${mainAttrsDigestB64}`,
      'X-Android-APK-Signed: 2',
    ]
      .map(foldJarManifestLine)
      .join('\r\n') + '\r\n\r\n',
  ];

  for (const item of sfEntries) {
    sfSections.push(
      `${item.nameLine}\r\n${foldJarManifestLine(`SHA-256-Digest: ${item.entryDigestB64}`)}\r\n\r\n`
    );
  }

  const certSf = Buffer.from(sfSections.join(''), 'utf8');
  return { manifestMf, certSf };
}

/**
 * Builds an installable, zipaligned, APK-v2 + JAR-v1 signed Android `.apk` binary in pure Node.js/TS
 * without requiring Java JDK, Gradle, Android SDK, or GitHub Actions.
 */
export function buildSignedAndroidApk(options: BuildApkOptions): BuiltApkArtifact {
  const packageId = options.packageId ?? 'app.platypi.companion';
  const appName = options.appName ?? 'PlatyPi';
  const versionName = options.versionName ?? '1.0.0';
  const versionCode = Math.max(1, Math.floor(options.versionCode ?? 1));

  const signingIdentity: ApkSigningIdentity =
    options.signingKeyPem && options.signingCertDer && options.signingCertDer.length > 0
      ? {
          privateKeyPem: options.signingKeyPem,
          certificateDer: Buffer.from(options.signingCertDer),
          sha256Fingerprint: crypto
            .createHash('sha256')
            .update(options.signingCertDer)
            .digest('hex'),
        }
      : generateApkSigningIdentity();

  const manifestXml = buildAndroidManifestAxml({
    packageId,
    versionCode,
    versionName,
    activityName: `${packageId}.MainActivity`,
  });
  const resourcesArsc = buildResourcesArsc(packageId, appName);
  const classesDex = buildWebViewMainActivityDex(options.targetUrl, packageId);

  const icon512 = Buffer.from(options.iconPng512);
  const icon192 = Buffer.from(options.iconPng192 ?? options.iconPng512);
  const iconMask = Buffer.from(options.iconMaskable512 ?? options.iconPng512);

  const unsignedEntries: ApkRawEntry[] = [
    { path: 'AndroidManifest.xml', data: manifestXml, storeUncompressed: false, align4: false },
    { path: 'classes.dex', data: classesDex, storeUncompressed: true, align4: true },
    { path: 'res/mipmap-mdpi-v4/ic_launcher.png', data: icon192, storeUncompressed: true, align4: true },
    { path: 'res/mipmap-hdpi-v4/ic_launcher.png', data: icon192, storeUncompressed: true, align4: true },
    { path: 'res/mipmap-xhdpi-v4/ic_launcher.png', data: icon192, storeUncompressed: true, align4: true },
    { path: 'res/mipmap-xxhdpi-v4/ic_launcher.png', data: icon512, storeUncompressed: true, align4: true },
    { path: 'res/mipmap-xxxhdpi-v4/ic_launcher.png', data: icon512, storeUncompressed: true, align4: true },
    { path: 'res/drawable-nodpi-v4/platypi_crest.png', data: iconMask, storeUncompressed: true, align4: true },
    ...(options.assets ?? []).map((asset) => ({
      path: asset.path.replace(/^\/+/, ''),
      data: typeof asset.content === 'string' ? Buffer.from(asset.content, 'utf8') : Buffer.from(asset.content),
      storeUncompressed: false,
      align4: false,
    })),
  ];

  // v1 JAR signature entries computed over unsigned content
  const { manifestMf, certSf } = buildJarV1ManifestAndSf(
    [...unsignedEntries, { path: 'resources.arsc', data: resourcesArsc, storeUncompressed: true, align4: true }].map(
      (e) => ({ path: e.path, data: e.data })
    )
  );
  const certRsa = buildPkcs7SignatureBlock(
    certSf,
    signingIdentity.privateKeyPem,
    signingIdentity.certificateDer
  );

  // Place META-INF first, resources.arsc uncompressed & 4-byte aligned (Android 11+ mandatory)
  const allEntries: ApkRawEntry[] = [
    { path: 'META-INF/MANIFEST.MF', data: manifestMf, storeUncompressed: false, align4: false },
    { path: 'META-INF/CERT.SF', data: certSf, storeUncompressed: false, align4: false },
    { path: 'META-INF/CERT.RSA', data: certRsa, storeUncompressed: false, align4: false },
    ...unsignedEntries,
    { path: 'resources.arsc', data: resourcesArsc, storeUncompressed: true, align4: true },
  ];

  const { section1Entries, section3CentralDir, section4Eocd } = buildApkZipSections(allEntries);

  // APK v2 digest hashes [Section 1, Section 3, Section 4 (with pre-signing cdOffset = section1Entries.length)]
  const v2Digest = computeApkV2Digest([section1Entries, section3CentralDir, section4Eocd]);
  const v2Block = buildApkSigningBlockV2(
    v2Digest,
    signingIdentity.privateKeyPem,
    signingIdentity.certificateDer
  );

  // Update EoCD centralDirOffset to point after APK Signing Block
  const finalEocd = Buffer.from(section4Eocd);
  finalEocd.writeUInt32LE(section1Entries.length + v2Block.length, 16);

  const finalApk = Buffer.concat([section1Entries, v2Block, section3CentralDir, finalEocd]);
  const sha256 = crypto.createHash('sha256').update(finalApk).digest('hex');

  return {
    buffer: finalApk,
    filename: 'PlatyPi.apk',
    packageId,
    versionName,
    versionCode,
    sha256,
    signingFingerprint: signingIdentity.sha256Fingerprint,
    signingIdentity,
  };
}
