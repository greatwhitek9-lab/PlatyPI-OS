import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  buildAndroidManifestAxml,
  buildResourcesArsc,
  buildSignedAndroidApk,
  buildWebViewMainActivityDex,
  generateApkSigningIdentity,
} from './apkBuilder.ts';

function adler32(data: Uint8Array): number {
  let s1 = 1;
  let s2 = 0;
  for (let i = 0; i < data.length; i++) {
    s1 = (s1 + data[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  return ((s2 << 16) | s1) >>> 0;
}

describe('apkBuilder', () => {
  it('builds valid AXML AndroidManifest.xml with RES_XML_TYPE, ResourceMap, and sorted tags', () => {
    const axml = buildAndroidManifestAxml({
      packageId: 'app.platypi.companion',
      versionCode: 42,
      versionName: '2.1.0',
    });
    assert.equal(axml.readUInt16LE(0), 0x0003); // RES_XML_TYPE
    assert.equal(axml.readUInt16LE(2), 8);
    assert.equal(axml.readUInt32LE(4), axml.length);
    assert.equal(axml.readUInt16LE(8), 0x0001); // StringPool
    const spSize = axml.readUInt32LE(12);
    assert.equal(axml.readUInt16LE(8 + spSize), 0x0180); // ResourceMap immediately follows StringPool
    assert.ok(axml.includes(Buffer.from('app.platypi.companion', 'utf16le')));
    assert.ok(axml.includes(Buffer.from('2.1.0', 'utf16le')));
    // Verify android:configChanges resource ID (0x0101001f) is in the ResourceMap
    const resMapOff = 8 + spSize;
    const resMapSize = axml.readUInt32LE(resMapOff + 4);
    const resIds: number[] = [];
    for (let o = resMapOff + 8; o < resMapOff + resMapSize; o += 4) {
      resIds.push(axml.readUInt32LE(o));
    }
    assert.ok(resIds.includes(0x0101001f), 'ResourceMap must include android:configChanges (0x0101001f)');
    assert.ok(resIds.includes(0x010102d3), 'ResourceMap must include android:hardwareAccelerated (0x010102d3)');
    for (let i = 1; i < resIds.length; i++) {
      assert.ok(resIds[i - 1] < resIds[i], 'ResourceMap IDs must be strictly sorted ascending');
    }
  });

  it('builds valid binary resources.arsc with mipmap and string entries', () => {
    const arsc = buildResourcesArsc('app.platypi.companion', 'PlatyPi');
    assert.equal(arsc.readUInt16LE(0), 0x0002); // RES_TABLE_TYPE
    assert.equal(arsc.readUInt32LE(4), arsc.length);
    assert.equal(arsc.readUInt32LE(8), 1); // packageCount
    assert.ok(arsc.includes(Buffer.from('res/mipmap-xxxhdpi-v4/ic_launcher.png', 'utf16le')));
    assert.ok(arsc.includes(Buffer.from('PlatyPi', 'utf16le')));
  });

  it('builds valid Dalvik classes.dex (035) with valid Adler32, SHA1, and strictly sorted ID tables', () => {
    const dex = buildWebViewMainActivityDex('https://ais-pre-example.us-west1.run.app');
    assert.equal(dex.subarray(0, 8).toString('ascii'), 'dex\n035\0');
    assert.equal(dex.readUInt32LE(32), dex.length);
    assert.equal(dex.readUInt32LE(36), 0x70);
    assert.equal(dex.readUInt32LE(40), 0x12345678);

    const expectedSha1 = crypto.createHash('sha1').update(dex.subarray(32)).digest();
    assert.deepEqual(dex.subarray(12, 32), expectedSha1);
    assert.equal(dex.readUInt32LE(8), adler32(dex.subarray(12)));

    // Verify string_ids strictly sorted
    const stringCount = dex.readUInt32LE(56);
    const stringIdsOff = dex.readUInt32LE(60);
    const decodedStrings: string[] = [];
    for (let i = 0; i < stringCount; i++) {
      let ptr = dex.readUInt32LE(stringIdsOff + i * 4);
      // skip ULEB128 char count
      while ((dex[ptr++] & 0x80) !== 0) {
        // continue
      }
      const start = ptr;
      while (dex[ptr] !== 0) ptr++;
      decodedStrings.push(dex.subarray(start, ptr).toString('utf8'));
    }
    for (let i = 1; i < decodedStrings.length; i++) {
      assert.ok(
        Buffer.compare(Buffer.from(decodedStrings[i - 1], 'utf8'), Buffer.from(decodedStrings[i], 'utf8')) < 0,
        `string_ids out of order: ${decodedStrings[i - 1]} >= ${decodedStrings[i]}`
      );
    }
    assert.ok(decodedStrings.includes('https://ais-pre-example.us-west1.run.app'));
    assert.ok(decodedStrings.includes('Lapp/platypi/companion/MainActivity;'));

    // Verify type_ids strictly sorted by descriptor_idx
    const typeCount = dex.readUInt32LE(64);
    const typeIdsOff = dex.readUInt32LE(68);
    for (let i = 1; i < typeCount; i++) {
      assert.ok(
        dex.readUInt32LE(typeIdsOff + (i - 1) * 4) < dex.readUInt32LE(typeIdsOff + i * 4),
        'type_ids must be strictly sorted by string index'
      );
    }

    // Verify WebViewClient, WebChromeClient & responsive touch viewport settings are wired into MainActivity
    assert.ok(decodedStrings.includes('Landroid/webkit/WebViewClient;'));
    assert.ok(decodedStrings.includes('Landroid/webkit/WebChromeClient;'));
    assert.ok(decodedStrings.includes('setWebChromeClient'));
    assert.ok(decodedStrings.includes('setUseWideViewPort'));
    assert.ok(decodedStrings.includes('setLoadWithOverviewMode'));

    // ART DexFileVerifier::CheckMap — map_list offsets MUST be strictly ascending and aligned
    const mapOff = dex.readUInt32LE(52);
    assert.equal(mapOff % 4, 0, 'map_list offset must be 4-byte aligned');
    const mapCount = dex.readUInt32LE(mapOff);
    assert.ok(mapCount >= 10, 'map_list must list all DEX sections');
    assert.equal(mapOff + 4 + mapCount * 12, dex.length, 'map_list must terminate at end of DEX file');

    const aligned4Types = new Set([0x0000, 0x0001, 0x0002, 0x0003, 0x0005, 0x0006, 0x1000, 0x1001, 0x2001]);
    const seenTypes = new Set<number>();
    let prevOff = -1;
    for (let i = 0; i < mapCount; i++) {
      const off = mapOff + 4 + i * 12;
      const itemType = dex.readUInt16LE(off);
      const itemUnused = dex.readUInt16LE(off + 2);
      const itemSize = dex.readUInt32LE(off + 4);
      const itemOffset = dex.readUInt32LE(off + 8);
      assert.equal(itemUnused, 0, 'map_item unused field must be 0');
      assert.ok(itemSize > 0, `map_item 0x${itemType.toString(16)} must have positive size`);
      assert.ok(!seenTypes.has(itemType), `duplicate map_item type 0x${itemType.toString(16)}`);
      seenTypes.add(itemType);
      assert.ok(
        itemOffset > prevOff,
        `ART DexFileVerifier requires strictly ascending map_list offsets: 0x${itemOffset.toString(16)} <= 0x${prevOff.toString(16)}`
      );
      if (aligned4Types.has(itemType)) {
        assert.equal(itemOffset % 4, 0, `section 0x${itemType.toString(16)} must be 4-byte aligned`);
      }
      prevOff = itemOffset;
    }
  });

  it('produces a valid zipaligned, APK-v2 + v1 PKCS#7 signed APK passing openssl and unzip verification', () => {
    const iconPng = fs.existsSync('public/pwa-512x512.png')
      ? fs.readFileSync('public/pwa-512x512.png')
      : Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

    const identity = generateApkSigningIdentity('PlatyPi Release Signing', 'PlatyPi');
    const built = buildSignedAndroidApk({
      packageId: 'app.platypi.companion',
      appName: 'PlatyPi',
      versionName: '1.2.3',
      versionCode: 10203,
      targetUrl: 'https://ais-pre-mpn22dwctjsgyshrbvzore-266334406108.us-west1.run.app',
      iconPng512: iconPng,
      assets: [
        { path: 'assets/www/release.json', content: JSON.stringify({ version: '1.2.3' }) },
        {
          path: 'assets/www/src/assets/platypi_firmware_logo_long_filename_verification_12345.jpg',
          content: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
        },
      ],
      signingKeyPem: identity.privateKeyPem,
      signingCertDer: identity.certificateDer,
    });

    assert.equal(built.filename, 'PlatyPi.apk');
    assert.ok(built.buffer.length > 5000);
    assert.equal(built.signingFingerprint, identity.sha256Fingerprint);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'platypi-apk-test-'));
    const apkPath = path.join(tmpDir, 'PlatyPi.apk');
    const certPath = path.join(tmpDir, 'cert.der');
    fs.writeFileSync(apkPath, built.buffer);
    fs.writeFileSync(certPath, identity.certificateDer);

    try {
      // 1. Validate ZIP structure cleanly via unzip -t
      const unzipOut = execFileSync('unzip', ['-t', apkPath], { encoding: 'utf8' });
      assert.match(unzipOut, /No errors detected in compressed data/);

      // 2. Verify resources.arsc is uncompressed (STORED) and its data payload is 4-byte aligned
      const cdOff = built.buffer.readUInt32LE(built.buffer.length - 6);
      assert.equal(built.buffer.readUInt32LE(cdOff), 0x02014b50, 'EoCD cdOff must point to Central Directory');

      // Locate APK Signing Block v2 magic immediately before Central Directory
      const magic = built.buffer.subarray(cdOff - 16, cdOff).toString('ascii');
      assert.equal(magic, 'APK Sig Block 42');
      const v2EndSize = built.buffer.readBigUInt64LE(cdOff - 24);
      const blockStart = cdOff - Number(v2EndSize) - 8;
      assert.equal(built.buffer.readBigUInt64LE(blockStart), v2EndSize);

      // Verify RSA-SHA256 v2 signature against signedData bytes
      const v2PairId = built.buffer.readUInt32LE(blockStart + 16);
      assert.equal(v2PairId, 0x7109871a);
      const signersVecOff = blockStart + 20;
      const signerOff = signersVecOff + 8; // skip signers len(4) + signer[0] len(4)
      const signedDataLen = built.buffer.readUInt32LE(signerOff);
      const signedDataBytes = built.buffer.subarray(signerOff + 4, signerOff + 4 + signedDataLen);
      const sigsOff = signerOff + 4 + signedDataLen;
      const sigEntryOff = sigsOff + 8;
      const sigAlgId = built.buffer.readUInt32LE(sigEntryOff);
      assert.equal(sigAlgId, 0x0103);
      const sigBytesLen = built.buffer.readUInt32LE(sigEntryOff + 4);
      const sigBytes = built.buffer.subarray(sigEntryOff + 8, sigEntryOff + 8 + sigBytesLen);
      const certObj = new crypto.X509Certificate(identity.certificateDer);
      assert.equal(
        crypto.verify('RSA-SHA256', signedDataBytes, certObj.publicKey, sigBytes),
        true,
        'APK v2 RSA-SHA256 signature must verify cleanly'
      );

      // Verify resources.arsc, classes.dex, and EVERY STORED (method=0) entry are 4-byte aligned
      const arscTagIdx = built.buffer.indexOf(Buffer.from('resources.arsc', 'utf8'));
      assert.ok(arscTagIdx > 30);
      // Scan local headers up to blockStart
      let cursor = 0;
      let checkedArsc = false;
      let checkedDex = false;
      while (cursor < blockStart) {
        assert.equal(built.buffer.readUInt32LE(cursor), 0x04034b50);
        const method = built.buffer.readUInt16LE(cursor + 8);
        const compSize = built.buffer.readUInt32LE(cursor + 18);
        const nameLen = built.buffer.readUInt16LE(cursor + 26);
        const extraLen = built.buffer.readUInt16LE(cursor + 28);
        const name = built.buffer.subarray(cursor + 30, cursor + 30 + nameLen).toString('utf8');
        const dataStart = cursor + 30 + nameLen + extraLen;
        if (method === 0) {
          assert.equal(dataStart % 4, 0, `STORED entry ${name} must be 4-byte aligned`);
        }
        if (name === 'resources.arsc') {
          assert.equal(method, 0, 'resources.arsc must be STORED (uncompressed)');
          checkedArsc = true;
        }
        if (name === 'classes.dex') {
          assert.equal(method, 0, 'classes.dex must be STORED (uncompressed) for Android 10-15 mmap');
          checkedDex = true;
        }
        cursor = dataStart + compSize;
      }
      assert.equal(checkedArsc, true);
      assert.equal(checkedDex, true);

      // 3. Extract META-INF/MANIFEST.MF, META-INF/CERT.SF and META-INF/CERT.RSA and cryptographically verify
      execFileSync('unzip', ['-qq', apkPath, 'META-INF/MANIFEST.MF', 'META-INF/CERT.SF', 'META-INF/CERT.RSA', '-d', tmpDir]);
      const mfBytes = fs.readFileSync(path.join(tmpDir, 'META-INF/MANIFEST.MF'));
      const sfBytes = fs.readFileSync(path.join(tmpDir, 'META-INF/CERT.SF'));
      for (const fileText of [mfBytes.toString('utf8'), sfBytes.toString('utf8')]) {
        for (const line of fileText.split('\r\n')) {
          assert.ok(Buffer.byteLength(line, 'utf8') <= 72, `JAR line exceeded 72 bytes: ${line}`);
        }
      }
      const mfDigest = crypto.createHash('sha256').update(mfBytes).digest('base64');
      assert.ok(
        sfBytes.toString('utf8').includes(`SHA-256-Digest-Manifest: ${mfDigest}`),
        'CERT.SF SHA-256-Digest-Manifest must match MANIFEST.MF'
      );
      execFileSync('openssl', ['x509', '-inform', 'DER', '-in', certPath, '-noout', '-subject']);
      execFileSync('openssl', [
        'cms',
        '-verify',
        '-inform',
        'DER',
        '-in',
        path.join(tmpDir, 'META-INF/CERT.RSA'),
        '-content',
        path.join(tmpDir, 'META-INF/CERT.SF'),
        '-noverify',
        '-out',
        '/dev/null',
      ]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
