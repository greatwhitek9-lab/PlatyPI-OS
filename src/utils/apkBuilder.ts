import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { computeCrc32 } from './zipBuilder.ts';
import { buildPlatyPiUsbDex, buildPlatyPiWatchDex } from './apkDexUsbModule.ts';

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
  isWatch?: boolean;
  watchHostPort?: number;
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
  isWatch?: boolean;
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
    { name: 'launchMode', id: 0x0101001d },
    { name: 'configChanges', id: 0x0101001f },
    { name: 'value', id: 0x01010024 },
    { name: 'resource', id: 0x01010025 },
    { name: 'minSdkVersion', id: 0x0101020c },
    { name: 'versionCode', id: 0x0101021b },
    { name: 'versionName', id: 0x0101021c },
    { name: 'targetSdkVersion', id: 0x01010270 },
    { name: 'maxSdkVersion', id: 0x01010271 },
    { name: 'required', id: 0x0101028e },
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
  strIndex('uses-feature');
  strIndex('uses-permission');
  strIndex('application');
  strIndex('activity');
  strIndex('intent-filter');
  strIndex('action');
  strIndex('category');
  strIndex('meta-data');
  strIndex(options.packageId);
  strIndex(options.versionName);
  if (!options.isWatch) {
    strIndex('android.hardware.usb.host');
  }
  strIndex('android.permission.INTERNET');
  strIndex('android.permission.ACCESS_NETWORK_STATE');
  strIndex('android.permission.ACCESS_WIFI_STATE');
  strIndex('android.permission.READ_EXTERNAL_STORAGE');
  strIndex('android.permission.WRITE_EXTERNAL_STORAGE');
  strIndex(activityClass);
  strIndex('android.intent.action.MAIN');
  strIndex('android.intent.category.LAUNCHER');
  if (!options.isWatch) {
    strIndex('android.hardware.usb.action.USB_DEVICE_ATTACHED');
  }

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
    { ns: ANDROID_NS, name: 'minSdkVersion', type: 'int', value: options.isWatch ? 30 : 24 },
    { ns: ANDROID_NS, name: 'targetSdkVersion', type: 'int', value: options.isWatch ? 35 : 34 },
  ]);
  pushEndTag('uses-sdk');

  if (options.isWatch) {
    pushStartTag('uses-feature', [
      { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.hardware.type.watch' },
      { ns: ANDROID_NS, name: 'required', type: 'bool', value: true },
    ]);
    pushEndTag('uses-feature');
  } else {
    pushStartTag('uses-feature', [
      { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.hardware.usb.host' },
      { ns: ANDROID_NS, name: 'required', type: 'bool', value: false },
    ]);
    pushEndTag('uses-feature');
  }

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.INTERNET' },
  ]);
  pushEndTag('uses-permission');

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.ACCESS_NETWORK_STATE' },
  ]);
  pushEndTag('uses-permission');

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.ACCESS_WIFI_STATE' },
  ]);
  pushEndTag('uses-permission');

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.CHANGE_NETWORK_STATE' },
  ]);
  pushEndTag('uses-permission');

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.CHANGE_WIFI_STATE' },
  ]);
  pushEndTag('uses-permission');

  if (options.isWatch) {
    pushStartTag('uses-permission', [
      { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.WAKE_LOCK' },
    ]);
    pushEndTag('uses-permission');

    pushStartTag('uses-permission', [
      { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.FOREGROUND_SERVICE' },
    ]);
    pushEndTag('uses-permission');
  }

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.ACCESS_COARSE_LOCATION' },
  ]);
  pushEndTag('uses-permission');

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.ACCESS_FINE_LOCATION' },
  ]);
  pushEndTag('uses-permission');

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.BLUETOOTH_SCAN' },
  ]);
  pushEndTag('uses-permission');

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.BLUETOOTH_CONNECT' },
  ]);
  pushEndTag('uses-permission');

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.READ_EXTERNAL_STORAGE' },
    { ns: ANDROID_NS, name: 'maxSdkVersion', type: 'int', value: 32 },
  ]);
  pushEndTag('uses-permission');

  pushStartTag('uses-permission', [
    { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.permission.WRITE_EXTERNAL_STORAGE' },
    { ns: ANDROID_NS, name: 'maxSdkVersion', type: 'int', value: 28 },
  ]);
  pushEndTag('uses-permission');

  pushStartTag('application', [
    { ns: ANDROID_NS, name: 'theme', type: 'ref', value: 0x7f040000 }, // @style/AppTheme
    { ns: ANDROID_NS, name: 'label', type: 'ref', value: 0x7f020000 }, // @string/app_name
    { ns: ANDROID_NS, name: 'icon', type: 'ref', value: 0x7f010000 }, // @mipmap/ic_launcher
    { ns: ANDROID_NS, name: 'hardwareAccelerated', type: 'bool', value: true },
    { ns: ANDROID_NS, name: 'usesCleartextTraffic', type: 'bool', value: true },
    { ns: ANDROID_NS, name: 'roundIcon', type: 'ref', value: 0x7f010000 }, // @mipmap/ic_launcher
  ]);

  if (options.isWatch) {
    pushStartTag('meta-data', [
      { ns: ANDROID_NS, name: 'name', type: 'string', value: 'com.google.android.wearable.standalone' },
      { ns: ANDROID_NS, name: 'value', type: 'bool', value: true },
    ]);
    pushEndTag('meta-data');
  }

  pushStartTag('activity', [
    { ns: ANDROID_NS, name: 'theme', type: 'ref', value: 0x7f040000 }, // @style/AppTheme
    { ns: ANDROID_NS, name: 'name', type: 'string', value: activityClass },
    { ns: ANDROID_NS, name: 'exported', type: 'bool', value: true },
    { ns: ANDROID_NS, name: 'launchMode', type: 'int', value: 1 }, // singleTop
    // orientation (0x0080) | screenSize (0x0400) | keyboardHidden (0x0020) | screenLayout (0x0100) | smallestScreenSize (0x0800) | uiMode (0x0200) | density (0x1000) = 0x1fa0
    { ns: ANDROID_NS, name: 'configChanges', type: 'int', value: 0x1fa0 },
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
  if (!options.isWatch) {
    pushStartTag('intent-filter', []);
    pushStartTag('action', [
      { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.hardware.usb.action.USB_DEVICE_ATTACHED' },
    ]);
    pushEndTag('action');
    pushEndTag('intent-filter');
    pushStartTag('meta-data', [
      { ns: ANDROID_NS, name: 'name', type: 'string', value: 'android.hardware.usb.action.USB_DEVICE_ATTACHED' },
      { ns: ANDROID_NS, name: 'resource', type: 'ref', value: 0x7f030000 }, // @xml/device_filter
    ]);
    pushEndTag('meta-data');
  }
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

/**
 * Builds Android binary XML (`res/xml/device_filter.xml`) matching USB Mass Storage devices,
 * Great Scott Gadgets Ubertooth One (`1d50:6002` / `1d50:6003`), Heltec T114 v2 (`239a`),
 * and Biscuit / Biscuit Pro Wardriver boards (`303a`, `10c4`, `1a86`) for OTG USB_DEVICE_ATTACHED.
 */
export function buildUsbDeviceFilterXmlAxml(): Buffer {
  const stringTable: string[] = [];
  const strIndex = (val: string): number => {
    const existing = stringTable.indexOf(val);
    if (existing !== -1) return existing;
    stringTable.push(val);
    return stringTable.length - 1;
  };

  strIndex('resources');
  strIndex('usb-device');
  strIndex('class');
  strIndex('vendor-id');
  strIndex('product-id');

  const chunks: Buffer[] = [];
  let lineNum = 1;

  const pushStartTag = (tag: string, attrs: AxmlAttrSpec[]) => {
    const attrCount = attrs.length;
    const totalSize = 16 + 20 + attrCount * 20;
    const buf = Buffer.alloc(totalSize);
    buf.writeUInt16LE(0x0102, 0);
    buf.writeUInt16LE(16, 2);
    buf.writeUInt32LE(totalSize, 4);
    buf.writeUInt32LE(lineNum++, 8);
    buf.writeInt32LE(-1, 12);
    buf.writeInt32LE(-1, 16);
    buf.writeInt32LE(strIndex(tag), 20);
    buf.writeUInt16LE(20, 24);
    buf.writeUInt16LE(20, 26);
    buf.writeUInt16LE(attrCount, 28);
    buf.writeUInt16LE(0, 30);
    buf.writeUInt16LE(0, 32);
    buf.writeUInt16LE(0, 34);

    for (let i = 0; i < attrCount; i++) {
      const a = attrs[i];
      const off = 36 + i * 20;
      buf.writeInt32LE(-1, off);
      buf.writeInt32LE(strIndex(a.name), off + 4);
      const valIdx = strIndex(String(a.value));
      buf.writeInt32LE(valIdx, off + 8);
      buf.writeUInt16LE(8, off + 12);
      buf.writeUInt8(0, off + 14);
      buf.writeUInt8(0x03, off + 15); // TYPE_STRING
      buf.writeInt32LE(valIdx, off + 16);
    }
    chunks.push(buf);
  };

  const pushEndTag = (tag: string) => {
    const buf = Buffer.alloc(24);
    buf.writeUInt16LE(0x0103, 0);
    buf.writeUInt16LE(16, 2);
    buf.writeUInt32LE(24, 4);
    buf.writeUInt32LE(lineNum++, 8);
    buf.writeInt32LE(-1, 12);
    buf.writeInt32LE(-1, 16);
    buf.writeInt32LE(strIndex(tag), 20);
    chunks.push(buf);
  };

  const deviceRules: AxmlAttrSpec[][] = [
    // USB Mass Storage (microSD / NVMe OTG readers)
    [{ ns: null, name: 'class', type: 'string', value: '8' }],
    // Ubertooth One operational (0x1D50:0x6002) & DFU (0x1D50:0x6003)
    [
      { ns: null, name: 'vendor-id', type: 'string', value: '7504' },
      { ns: null, name: 'product-id', type: 'string', value: '24578' },
    ],
    [
      { ns: null, name: 'vendor-id', type: 'string', value: '7504' },
      { ns: null, name: 'product-id', type: 'string', value: '24579' },
    ],
    // HackRF One (0x1D50:0x6089) & GreatFET / Yard Stick One (0x1D50:0xCC15)
    [
      { ns: null, name: 'vendor-id', type: 'string', value: '7504' },
      { ns: null, name: 'product-id', type: 'string', value: '24713' },
    ],
    [
      { ns: null, name: 'vendor-id', type: 'string', value: '7504' },
      { ns: null, name: 'product-id', type: 'string', value: '52245' },
    ],
    // Realtek USB Wi-Fi adapters & RTL-SDR dongles (0x0BDA)
    [{ ns: null, name: 'vendor-id', type: 'string', value: '3034' }],
    // Qualcomm Atheros AR9271 / AR7015 USB Wi-Fi (0x0CF3)
    [{ ns: null, name: 'vendor-id', type: 'string', value: '3315' }],
    // MediaTek MT7612U / MT7961 / MT7921AU USB Wi-Fi (0x0E8D)
    [{ ns: null, name: 'vendor-id', type: 'string', value: '3725' }],
    // Netgear Nighthawk / A8000 / A7000 MT7921AU / MT7612U USB Wi-Fi (0x0846)
    [{ ns: null, name: 'vendor-id', type: 'string', value: '2118' }],
    // TP-Link Archer / RTL8812AU / RTL8821CU / UB500 USB Adapters (0x2357)
    [{ ns: null, name: 'vendor-id', type: 'string', value: '9047' }],
    // Ralink RT5370 / RT3070 / RT5572 USB Wi-Fi (0x148F)
    [{ ns: null, name: 'vendor-id', type: 'string', value: '5263' }],
    // Heltec T114 v2 / Adafruit nRF52840 (0x239A) & Nordic nRF52840 (0x1915)
    [{ ns: null, name: 'vendor-id', type: 'string', value: '9114' }],
    [{ ns: null, name: 'vendor-id', type: 'string', value: '6421' }],
    // Biscuit & Biscuit Pro ESP32-S3 (0x303A) & USB-UART bridges (SiLabs 0x10C4, WCH 0x1A86, FTDI 0x0403)
    [{ ns: null, name: 'vendor-id', type: 'string', value: '12346' }],
    [{ ns: null, name: 'vendor-id', type: 'string', value: '4292' }],
    [{ ns: null, name: 'vendor-id', type: 'string', value: '6790' }],
    [{ ns: null, name: 'vendor-id', type: 'string', value: '1027' }],
    // u-blox GNSS/GPS receivers (0x1546)
    [{ ns: null, name: 'vendor-id', type: 'string', value: '5446' }],
  ];

  pushStartTag('resources', []);
  for (const attrs of deviceRules) {
    pushStartTag('usb-device', attrs);
    pushEndTag('usb-device');
  }
  pushEndTag('resources');

  const stringPoolChunk = buildUtf16StringPoolChunk(stringTable);
  const body = Buffer.concat([stringPoolChunk, ...chunks]);
  const xmlHeader = Buffer.alloc(8);
  xmlHeader.writeUInt16LE(0x0003, 0);
  xmlHeader.writeUInt16LE(8, 2);
  xmlHeader.writeUInt32LE(8 + body.length, 4);
  return Buffer.concat([xmlHeader, body]);
}

// ============================================================================
// 4. Android Binary Resource Table (resources.arsc)
// ============================================================================

export function buildResourcesArsc(packageId: string, appName: string): Buffer {
  const iconMdpiPath = 'res/mipmap-mdpi-v4/ic_launcher.png';
  const iconHdpiPath = 'res/mipmap-hdpi-v4/ic_launcher.png';
  const iconXhdpiPath = 'res/mipmap-xhdpi-v4/ic_launcher.png';
  const iconXxhdpiPath = 'res/mipmap-xxhdpi-v4/ic_launcher.png';
  const iconXxxhdpiPath = 'res/mipmap-xxxhdpi-v4/ic_launcher.png';
  const deviceFilterPath = 'res/xml/device_filter.xml';

  const globalStringPool = buildUtf16StringPoolChunk([
    iconMdpiPath,    // 0
    iconHdpiPath,    // 1
    iconXhdpiPath,   // 2
    iconXxhdpiPath,  // 3
    iconXxxhdpiPath, // 4
    appName,         // 5
    deviceFilterPath,// 6
  ]);
  const typeStringsPool = buildUtf16StringPoolChunk(['mipmap', 'string', 'xml', 'style']);
  const keyStringsPool = buildUtf16StringPoolChunk(['ic_launcher', 'app_name', 'device_filter', 'AppTheme']);

  const buildTypeChunk = (typeId: number, keyIdx: number, globalStrIdx: number, density: number): Buffer => {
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
    if (density > 0) {
      // ResTable_config.density sits at offset 14 (0x0E) inside ResTable_config (20 + 14 = 34)
      typeBuf.writeUInt16LE(density, 34);
    }
    typeBuf.writeUInt32LE(0, typeHeaderSize); // entry offset 0

    const eOff = typeHeaderSize + entryTableSize;
    typeBuf.writeUInt16LE(8, eOff); // ResTable_entry.size
    typeBuf.writeUInt16LE(0x0002, eOff + 2); // FLAG_PUBLIC
    typeBuf.writeUInt32LE(keyIdx, eOff + 4); // key index in keyStringsPool

    typeBuf.writeUInt16LE(8, eOff + 8); // Res_value.size
    typeBuf.writeUInt8(0, eOff + 10); // res0
    typeBuf.writeUInt8(0x03, eOff + 11); // TYPE_STRING
    typeBuf.writeUInt32LE(globalStrIdx, eOff + 12);

    return typeBuf;
  };

  const buildTypeGroup = (
    typeId: number,
    keyIdx: number,
    variants: Array<{ density: number; globalStrIdx: number }>,
    specFlags = 0
  ): Buffer => {
    // ResTable_typeSpec (0x0202)
    const spec = Buffer.alloc(20);
    spec.writeUInt16LE(0x0202, 0);
    spec.writeUInt16LE(16, 2);
    spec.writeUInt32LE(20, 4);
    spec.writeUInt8(typeId, 8);
    spec.writeUInt8(0, 9);
    spec.writeUInt16LE(0, 10);
    spec.writeUInt32LE(1, 12); // entryCount
    spec.writeUInt32LE(specFlags >>> 0, 16);

    const typeChunks = variants.map((v) => buildTypeChunk(typeId, keyIdx, v.globalStrIdx, v.density));
    return Buffer.concat([spec, ...typeChunks]);
  };

  const buildStyleTypeGroup = (typeId: number, keyIdx: number): Buffer => {
    const spec = Buffer.alloc(20);
    spec.writeUInt16LE(0x0202, 0);
    spec.writeUInt16LE(16, 2);
    spec.writeUInt32LE(20, 4);
    spec.writeUInt8(typeId, 8);
    spec.writeUInt8(0, 9);
    spec.writeUInt16LE(0, 10);
    spec.writeUInt32LE(1, 12); // entryCount
    spec.writeUInt32LE(0, 16); // default spec flags

    // Style items MUST be sorted by ascending attribute resource ID
    const styleItems: Array<{ attrId: number; valueType: number; data: number }> = [
      { attrId: 0x01010031, valueType: 0x1c, data: 0xff090c10 }, // android:colorBackground
      { attrId: 0x01010054, valueType: 0x1c, data: 0xff090c10 }, // android:windowBackground
      { attrId: 0x01010056, valueType: 0x12, data: 0xffffffff }, // android:windowNoTitle = true
      { attrId: 0x010102cd, valueType: 0x12, data: 0x00000000 }, // android:windowActionBar = false
    ];

    // ResTable_type (0x0201) containing a complex ResTable_map_entry for @style/AppTheme
    const configSize = 64;
    const typeHeaderSize = 20 + configSize; // 84
    const entryTableSize = 4;
    const mapEntrySize = 16; // ResTable_entry (8) + parent (4) + count (4)
    const mapItemSize = 12; // ResTable_map: name (4) + Res_value (8)
    const totalTypeSize = typeHeaderSize + entryTableSize + mapEntrySize + styleItems.length * mapItemSize;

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
    typeBuf.writeUInt16LE(mapEntrySize, eOff); // ResTable_map_entry.size = 16
    typeBuf.writeUInt16LE(0x0003, eOff + 2); // FLAG_COMPLEX | FLAG_PUBLIC
    typeBuf.writeUInt32LE(keyIdx, eOff + 4); // key index in keyStringsPool ('AppTheme')
    typeBuf.writeUInt32LE(0x0103022e, eOff + 8); // parent = @android:style/Theme.Material.NoActionBar
    typeBuf.writeUInt32LE(styleItems.length, eOff + 12);

    for (let i = 0; i < styleItems.length; i++) {
      const item = styleItems[i];
      const mOff = eOff + mapEntrySize + i * mapItemSize;
      typeBuf.writeUInt32LE(item.attrId >>> 0, mOff);
      typeBuf.writeUInt16LE(8, mOff + 4); // Res_value.size
      typeBuf.writeUInt8(0, mOff + 6); // res0
      typeBuf.writeUInt8(item.valueType, mOff + 7);
      typeBuf.writeUInt32LE(item.data >>> 0, mOff + 8);
    }

    return Buffer.concat([spec, typeBuf]);
  };

  // Multi-density mipmap configs prevent Android 12-16 SplashScreen / OneUI from 4x upscaling 512px PNG to 2048px
  const mipmapGroup = buildTypeGroup(
    1,
    0,
    [
      { density: 0, globalStrIdx: 0 },
      { density: 160, globalStrIdx: 0 },
      { density: 240, globalStrIdx: 1 },
      { density: 320, globalStrIdx: 2 },
      { density: 480, globalStrIdx: 3 },
      { density: 640, globalStrIdx: 4 },
    ],
    0x0100 // ACONFIGURATION_DENSITY
  );
  const stringGroup = buildTypeGroup(2, 1, [{ density: 0, globalStrIdx: 5 }]); // 0x7f020000 -> appName
  const xmlGroup = buildTypeGroup(3, 2, [{ density: 0, globalStrIdx: 6 }]); // 0x7f030000 -> deviceFilterPath
  const styleGroup = buildStyleTypeGroup(4, 3); // 0x7f040000 -> AppTheme

  const pkgHeaderSize = 288;
  const typeStringsOffset = pkgHeaderSize;
  const keyStringsOffset = typeStringsOffset + typeStringsPool.length;
  const pkgBody = Buffer.concat([typeStringsPool, keyStringsPool, mipmapGroup, stringGroup, xmlGroup, styleGroup]);
  const pkgTotalSize = pkgHeaderSize + pkgBody.length;

  const pkgHeader = Buffer.alloc(pkgHeaderSize);
  pkgHeader.writeUInt16LE(0x0200, 0); // RES_TABLE_PACKAGE_TYPE
  pkgHeader.writeUInt16LE(pkgHeaderSize, 2);
  pkgHeader.writeUInt32LE(pkgTotalSize, 4);
  pkgHeader.writeUInt32LE(0x7f, 8); // package id
  Buffer.from(packageId.slice(0, 127), 'utf16le').copy(pkgHeader, 12);
  pkgHeader.writeUInt32LE(typeStringsOffset, 268);
  pkgHeader.writeUInt32LE(4, 272); // lastPublicType
  pkgHeader.writeUInt32LE(keyStringsOffset, 276);
  pkgHeader.writeUInt32LE(4, 280); // lastPublicKey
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

export function buildWebViewMainActivityDex(targetUrl: string, packageId = 'app.platypi.companion'): Buffer {
  return buildPlatyPiUsbDex(targetUrl, packageId);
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
    isWatch: options.isWatch,
  });
  const resourcesArsc = buildResourcesArsc(packageId, appName);
  const classesDex = options.isWatch
    ? buildPlatyPiWatchDex(options.targetUrl, packageId, options.watchHostPort ?? 3000)
    : buildWebViewMainActivityDex(options.targetUrl, packageId);

  const deviceFilterXml = buildUsbDeviceFilterXmlAxml();

  const icon512 = Buffer.from(options.iconPng512);
  const icon192 = Buffer.from(options.iconPng192 ?? options.iconPng512);
  const iconMask = Buffer.from(options.iconMaskable512 ?? options.iconPng512);

  const unsignedEntries: ApkRawEntry[] = [
    { path: 'AndroidManifest.xml', data: manifestXml, storeUncompressed: false, align4: false },
    { path: 'res/xml/device_filter.xml', data: deviceFilterXml, storeUncompressed: false, align4: false },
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
    filename: options.isWatch ? 'PlatyPi-GalaxyWatch.apk' : 'PlatyPi.apk',
    packageId,
    versionName,
    versionCode,
    sha256,
    signingFingerprint: signingIdentity.sha256Fingerprint,
    signingIdentity,
  };
}
