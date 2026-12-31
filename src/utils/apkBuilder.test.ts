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
  buildUsbDeviceFilterXmlAxml,
  buildWebViewMainActivityDex,
  generateApkSigningIdentity,
} from './apkBuilder.ts';
import { buildPlatyPiWatchDex } from './apkDexUsbModule.ts';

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
    assert.ok(resIds.includes(0x01010000), 'ResourceMap must include android:theme (0x01010000)');
    assert.ok(resIds.includes(0x0101001f), 'ResourceMap must include android:configChanges (0x0101001f)');
    assert.ok(resIds.includes(0x01010025), 'ResourceMap must include android:resource (0x01010025)');
    assert.ok(resIds.includes(0x01010271), 'ResourceMap must include android:maxSdkVersion (0x01010271)');
    assert.ok(resIds.includes(0x0101028e), 'ResourceMap must include android:required (0x0101028e)');
    assert.ok(resIds.includes(0x010102d3), 'ResourceMap must include android:hardwareAccelerated (0x010102d3)');
    assert.ok(axml.includes(Buffer.from('android.hardware.usb.host', 'utf16le')));
    assert.ok(axml.includes(Buffer.from('android.hardware.usb.action.USB_DEVICE_ATTACHED', 'utf16le')));
    assert.ok(axml.includes(Buffer.from('android.permission.ACCESS_WIFI_STATE', 'utf16le')));
    assert.ok(axml.includes(Buffer.from('android.permission.READ_EXTERNAL_STORAGE', 'utf16le')));
    assert.ok(axml.includes(Buffer.from('android.permission.WRITE_EXTERNAL_STORAGE', 'utf16le')));
    // Verify 0x7f040000 (@style/AppTheme) reference appears in manifest AXML (on <application> and <activity>)
    const themeRefBuf = Buffer.alloc(4);
    themeRefBuf.writeUInt32LE(0x7f040000, 0);
    assert.ok(axml.includes(themeRefBuf), 'AndroidManifest.xml must reference @style/AppTheme (0x7f040000)');
    for (let i = 1; i < resIds.length; i++) {
      assert.ok(resIds[i - 1] < resIds[i], 'ResourceMap IDs must be strictly sorted ascending');
    }

    const filterXml = buildUsbDeviceFilterXmlAxml();
    assert.equal(filterXml.readUInt16LE(0), 0x0003); // RES_XML_TYPE
    assert.ok(filterXml.includes(Buffer.from('usb-device', 'utf16le')));
    assert.ok(filterXml.includes(Buffer.from('7504', 'utf16le')));
    assert.ok(filterXml.includes(Buffer.from('24578', 'utf16le')));
    assert.ok(filterXml.includes(Buffer.from('12346', 'utf16le')));
  });

  it('builds valid binary resources.arsc with multi-density mipmap, string, xml, and complete AppTheme style entries', () => {
    const arsc = buildResourcesArsc('app.platypi.companion', 'PlatyPi');
    assert.equal(arsc.readUInt16LE(0), 0x0002); // RES_TABLE_TYPE
    assert.equal(arsc.readUInt32LE(4), arsc.length);
    assert.equal(arsc.readUInt32LE(8), 1); // packageCount
    assert.ok(arsc.includes(Buffer.from('res/mipmap-mdpi-v4/ic_launcher.png', 'utf16le')));
    assert.ok(arsc.includes(Buffer.from('res/mipmap-hdpi-v4/ic_launcher.png', 'utf16le')));
    assert.ok(arsc.includes(Buffer.from('res/mipmap-xhdpi-v4/ic_launcher.png', 'utf16le')));
    assert.ok(arsc.includes(Buffer.from('res/mipmap-xxhdpi-v4/ic_launcher.png', 'utf16le')));
    assert.ok(arsc.includes(Buffer.from('res/mipmap-xxxhdpi-v4/ic_launcher.png', 'utf16le')));
    assert.ok(arsc.includes(Buffer.from('res/xml/device_filter.xml', 'utf16le')));
    assert.ok(arsc.includes(Buffer.from('PlatyPi', 'utf16le')));
    assert.ok(arsc.includes(Buffer.from('style', 'utf16le')));
    assert.ok(arsc.includes(Buffer.from('AppTheme', 'utf16le')));
    const parentThemeBuf = Buffer.alloc(4);
    parentThemeBuf.writeUInt32LE(0x0103022e, 0);
    assert.ok(arsc.includes(parentThemeBuf), 'AppTheme must inherit @android:style/Theme.Material.NoActionBar (0x0103022e)');
    for (const attrId of [0x01010031, 0x01010054, 0x01010056, 0x010102cd]) {
      const buf = Buffer.alloc(4);
      buf.writeUInt32LE(attrId, 0);
      assert.ok(arsc.includes(buf), `AppTheme must configure attribute 0x${attrId.toString(16)}`);
    }
  });

  it('builds valid Dalvik classes.dex (035) with UsbMassStorageBridge, @JavascriptInterface annotations, and strictly sorted ID tables', () => {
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
    assert.ok(decodedStrings.includes('Lapp/platypi/companion/UsbMassStorageBridge;'));
    assert.ok(decodedStrings.includes('Landroid/hardware/usb/UsbManager;'));
    assert.ok(decodedStrings.includes('Landroid/hardware/usb/UsbDeviceConnection;'));
    assert.ok(decodedStrings.includes('Landroid/webkit/JavascriptInterface;'));
    assert.ok(decodedStrings.includes('PlatyPiUsb'));
    assert.ok(decodedStrings.includes('addJavascriptInterface'));
    assert.ok(decodedStrings.includes('bulkTransfer'));
    assert.ok(decodedStrings.includes('listMassStorageDevices'));
    assert.ok(decodedStrings.includes('requestDevicePermission'));
    assert.ok(decodedStrings.includes('openDevice'));
    assert.ok(decodedStrings.includes('scsiBbbExchange'));

    // Verify type_ids strictly sorted by descriptor_idx
    const typeCount = dex.readUInt32LE(64);
    const typeIdsOff = dex.readUInt32LE(68);
    for (let i = 1; i < typeCount; i++) {
      assert.ok(
        dex.readUInt32LE(typeIdsOff + (i - 1) * 4) < dex.readUInt32LE(typeIdsOff + i * 4),
        'type_ids must be strictly sorted by string index'
      );
    }

    // Verify field_ids strictly sorted by (class_idx, name_idx, type_idx)
    const fieldCount = dex.readUInt32LE(80);
    const fieldIdsOff = dex.readUInt32LE(84);
    assert.ok(fieldCount >= 7, 'field_ids must contain UsbMassStorageBridge & Build.VERSION.SDK_INT fields');
    for (let i = 1; i < fieldCount; i++) {
      const aOff = fieldIdsOff + (i - 1) * 8;
      const bOff = fieldIdsOff + i * 8;
      const aCls = dex.readUInt16LE(aOff);
      const aTyp = dex.readUInt16LE(aOff + 2);
      const aName = dex.readUInt32LE(aOff + 4);
      const bCls = dex.readUInt16LE(bOff);
      const bTyp = dex.readUInt16LE(bOff + 2);
      const bName = dex.readUInt32LE(bOff + 4);
      const cmp = aCls - bCls || aName - bName || aTyp - bTyp;
      assert.ok(cmp < 0, `field_ids[${i - 1}] >= field_ids[${i}]`);
    }

    // Verify method_ids strictly sorted by (class_idx, name_idx, proto_idx)
    const methodCount = dex.readUInt32LE(88);
    const methodIdsOff = dex.readUInt32LE(92);
    for (let i = 1; i < methodCount; i++) {
      const aOff = methodIdsOff + (i - 1) * 8;
      const bOff = methodIdsOff + i * 8;
      const aCls = dex.readUInt16LE(aOff);
      const aProto = dex.readUInt16LE(aOff + 2);
      const aName = dex.readUInt32LE(aOff + 4);
      const bCls = dex.readUInt16LE(bOff);
      const bProto = dex.readUInt16LE(bOff + 2);
      const bName = dex.readUInt32LE(bOff + 4);
      const cmp = aCls - bCls || aName - bName || aProto - bProto;
      assert.ok(cmp < 0, `method_ids[${i - 1}] >= method_ids[${i}]`);
    }

    // Verify class_defs (MainActivity + PlatyPiCrashHandler + PlatyPiWebChromeClient + PlatyPiWebViewClient + UsbMassStorageBridge) and @JavascriptInterface VISIBILITY_RUNTIME
    const classDefsCount = dex.readUInt32LE(96);
    const classDefsOff = dex.readUInt32LE(100);
    assert.equal(
      classDefsCount,
      5,
      'classes.dex must define MainActivity, PlatyPiCrashHandler, PlatyPiWebChromeClient, PlatyPiWebViewClient, and UsbMassStorageBridge'
    );
    let bridgeAnnDirOff = 0;
    let crashHandlerIfaceOff = 0;
    for (let c = 0; c < classDefsCount; c++) {
      const clsTypeIdx = dex.readUInt32LE(classDefsOff + c * 32);
      const clsDesc = decodedStrings[dex.readUInt32LE(typeIdsOff + clsTypeIdx * 4)];
      const ifacesOff = dex.readUInt32LE(classDefsOff + c * 32 + 12);
      if (clsDesc.endsWith('PlatyPiCrashHandler;')) {
        crashHandlerIfaceOff = ifacesOff;
      }
      const annOff = dex.readUInt32LE(classDefsOff + c * 32 + 20);
      if (annOff > 0) {
        bridgeAnnDirOff = annOff;
      }
    }
    assert.ok(
      crashHandlerIfaceOff > 0 && crashHandlerIfaceOff % 4 === 0,
      'PlatyPiCrashHandler must reference 4-byte aligned TYPE_LIST for Thread$UncaughtExceptionHandler'
    );
    assert.equal(dex.readUInt32LE(crashHandlerIfaceOff), 1);
    const crashHandlerIfaceTypeIdx = dex.readUInt16LE(crashHandlerIfaceOff + 4);
    assert.equal(
      decodedStrings[dex.readUInt32LE(typeIdsOff + crashHandlerIfaceTypeIdx * 4)],
      'Ljava/lang/Thread$UncaughtExceptionHandler;'
    );
    assert.ok(bridgeAnnDirOff > 0 && bridgeAnnDirOff % 4 === 0, 'UsbMassStorageBridge must have 4-byte aligned annotations_directory_item');
    const annotatedMethodCount = dex.readUInt32LE(bridgeAnnDirOff + 8);
    assert.equal(annotatedMethodCount, 10, 'All 10 PlatyPiUsb / Android bridge methods must carry @JavascriptInterface');
    let prevMethodIdx = -1;
    for (let i = 0; i < annotatedMethodCount; i++) {
      const mIdx = dex.readUInt32LE(bridgeAnnDirOff + 16 + i * 8);
      const setOff = dex.readUInt32LE(bridgeAnnDirOff + 16 + i * 8 + 4);
      assert.ok(mIdx > prevMethodIdx, 'annotations_directory_item method_annotations must be sorted strictly ascending');
      prevMethodIdx = mIdx;
      assert.equal(setOff % 4, 0, 'annotation_set_item must be 4-byte aligned');
      assert.equal(dex.readUInt32LE(setOff), 1);
      const annItemOff = dex.readUInt32LE(setOff + 4);
      assert.equal(dex[annItemOff], 0x01, '@JavascriptInterface visibility MUST be VISIBILITY_RUNTIME (0x01)');
    }

    // Verify CrashHandler, Safe Mode recovery, lifecycle, WebViewClient, WebChromeClient, and download storage methods
    assert.ok(decodedStrings.includes('Lapp/platypi/companion/PlatyPiCrashHandler;'));
    assert.ok(decodedStrings.includes('Ljava/lang/Thread$UncaughtExceptionHandler;'));
    assert.ok(decodedStrings.includes('uncaughtException'));
    assert.ok(decodedStrings.includes('platypi_booting.flag'));
    assert.ok(decodedStrings.includes('platypi_last_crash.txt'));
    assert.ok(decodedStrings.includes('recoverWebViewSoftware'));
    assert.ok(decodedStrings.includes('initWebView'));
    assert.ok(decodedStrings.includes('setLayerType'));
    assert.ok(decodedStrings.includes('onBackPressed'));
    assert.ok(decodedStrings.includes('onDestroy'));
    assert.ok(decodedStrings.includes('Landroid/webkit/WebViewClient;'));
    assert.ok(decodedStrings.includes('Lapp/platypi/companion/PlatyPiWebViewClient;'));
    assert.ok(decodedStrings.includes('onPageFinished'));
    assert.ok(decodedStrings.includes('onReceivedError'));
    assert.ok(decodedStrings.includes('onRenderProcessGone'));
    assert.ok(decodedStrings.includes('onConsoleMessage'));
    assert.ok(decodedStrings.includes('destroy'));
    assert.ok(decodedStrings.includes('Landroid/webkit/WebChromeClient;'));
    assert.ok(decodedStrings.includes('Lapp/platypi/companion/PlatyPiWebChromeClient;'));
    assert.ok(decodedStrings.includes('onShowFileChooser'));
    assert.ok(decodedStrings.includes('showFileChooser'));
    assert.ok(decodedStrings.includes('saveToDownloads'));
    assert.ok(decodedStrings.includes('beginFileSave'));
    assert.ok(decodedStrings.includes('appendFileChunk'));
    assert.ok(decodedStrings.includes('finishFileSave'));
    assert.ok(decodedStrings.includes('setWebChromeClient'));
    assert.ok(decodedStrings.includes('setMixedContentMode'));
    assert.ok(decodedStrings.includes('setBackgroundColor'));
    assert.ok(decodedStrings.includes('setUseWideViewPort'));
    assert.ok(decodedStrings.includes('setLoadWithOverviewMode'));

    // ART DexFileVerifier::CheckMap — map_list offsets MUST be strictly ascending and aligned
    const mapOff = dex.readUInt32LE(52);
    assert.equal(mapOff % 4, 0, 'map_list offset must be 4-byte aligned');
    const mapCount = dex.readUInt32LE(mapOff);
    assert.ok(mapCount >= 14, 'map_list must list all multi-class DEX & annotation sections');
    assert.equal(mapOff + 4 + mapCount * 12, dex.length, 'map_list must terminate at end of DEX file');

    const aligned4Types = new Set([0x0000, 0x0001, 0x0002, 0x0003, 0x0004, 0x0005, 0x0006, 0x1000, 0x1001, 0x1003, 0x2001, 0x2006]);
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

    // Disassemble every method in classes.dex to guarantee zero index drift / VerifyError hazards
    const protoCount = dex.readUInt32LE(72);
    const protoIdsOff = dex.readUInt32LE(76);
    const readType = (tIdx: number) => {
      assert.ok(tIdx < typeCount, `type_idx ${tIdx} out of bounds`);
      return decodedStrings[dex.readUInt32LE(typeIdsOff + tIdx * 4)];
    };
    const readField = (fIdx: number) => {
      assert.ok(fIdx < fieldCount, `field_idx ${fIdx} out of bounds`);
      const o = fieldIdsOff + fIdx * 8;
      return `${readType(dex.readUInt16LE(o))}->${decodedStrings[dex.readUInt32LE(o + 4)]}:${readType(dex.readUInt16LE(o + 2))}`;
    };
    const readMethod = (mIdx: number) => {
      assert.ok(mIdx < methodCount, `method_idx ${mIdx} out of bounds`);
      const o = methodIdsOff + mIdx * 8;
      const pIdx = dex.readUInt16LE(o + 2);
      assert.ok(pIdx < protoCount, `proto_idx ${pIdx} out of bounds`);
      void protoIdsOff;
      return `${readType(dex.readUInt16LE(o))}->${decodedStrings[dex.readUInt32LE(o + 4)]}`;
    };
    const readUleb = (pos: { v: number }) => {
      let res = 0;
      let shift = 0;
      let b = 0;
      do {
        b = dex[pos.v++];
        res |= (b & 0x7f) << shift;
        shift += 7;
      } while (b & 0x80);
      return res;
    };

    const decodedMainInitStrings: string[] = [];
    const newInstInitMismatches: string[] = [];
    let mainOnCreateTries = 0;
    let mainInitWebViewTries = 0;
    let mainInitHasTextViewFallback = false;

    for (let c = 0; c < classDefsCount; c++) {
      const cdOff = dex.readUInt32LE(classDefsOff + c * 32 + 24);
      const pos = { v: cdOff };
      readUleb(pos); // static_fields
      const inf = readUleb(pos);
      const dm = readUleb(pos);
      const vm = readUleb(pos);
      for (let i = 0; i < inf; i++) {
        readUleb(pos);
        readUleb(pos);
      }
      for (const cnt of [dm, vm]) {
        let mIdx = 0;
        for (let i = 0; i < cnt; i++) {
          mIdx += readUleb(pos);
          readUleb(pos); // accessFlags
          const co = readUleb(pos);
          const ownerAndName = readMethod(mIdx);
          const regs = dex.readUInt16LE(co);
          const ins = dex.readUInt16LE(co + 2);
          const outs = dex.readUInt16LE(co + 4);
          const tries = dex.readUInt16LE(co + 6);
          const insnsSz = dex.readUInt32LE(co + 12);
          assert.ok(ins <= regs, `${ownerAndName} ins (${ins}) > regs (${regs})`);
          const w = Array.from({ length: insnsSz }, (_, k) => dex.readUInt16LE(co + 16 + k * 2));

          if (ownerAndName.endsWith('MainActivity;->onCreate')) {
            mainOnCreateTries = tries;
          }
          if (ownerAndName.endsWith('MainActivity;->initWebView')) {
            mainInitWebViewTries = tries;
          }

          // Verify try_item ranges are non-overlapping, in-bounds, and catch-all handlers point to move-exception (0x0d)
          if (tries > 0) {
            const triesBase = co + 16 + insnsSz * 2 + (insnsSz % 2 === 1 ? 2 : 0);
            const handlersBase = triesBase + tries * 8;
            let prevTryEnd = -1;
            for (let t = 0; t < tries; t++) {
              const startAddr = dex.readUInt32LE(triesBase + t * 8);
              const insnCount = dex.readUInt16LE(triesBase + t * 8 + 4);
              const hOff = dex.readUInt16LE(triesBase + t * 8 + 6);
              assert.ok(insnCount > 0, `${ownerAndName} empty try block`);
              assert.ok(startAddr >= prevTryEnd, `${ownerAndName} overlapping or unsorted try_item ${t}`);
              assert.ok(startAddr + insnCount <= insnsSz, `${ownerAndName} try block exceeds insnsSz`);
              prevTryEnd = startAddr + insnCount;
              const hPos = { v: handlersBase + hOff };
              // Skip sleb128(0) = 0x00, read uleb128 catch_all_addr
              const slebZero = dex[hPos.v++];
              assert.equal(slebZero, 0x00, `${ownerAndName} expected sleb128(0) catch-all marker`);
              const catchAddr = readUleb(hPos);
              assert.ok(catchAddr < insnsSz, `${ownerAndName} catchAddr out of range`);
              assert.equal(w[catchAddr] & 0xff, 0x0d, `${ownerAndName} catch handler must start with move-exception (0x0d)`);
            }
          }

          let pendingNewType: string | null = null;
          for (let pc = 0; pc < w.length; ) {
            const op = w[pc] & 0xff;
            if (op === 0x1a) {
              const rA = (w[pc] >>> 8) & 0xff;
              assert.ok(rA < regs, `${ownerAndName}@${pc} reg v${rA} >= regs ${regs}`);
              const sVal = decodedStrings[w[pc + 1]];
              assert.ok(sVal !== undefined, `${ownerAndName} invalid const-string idx`);
              if (
                ownerAndName.endsWith('MainActivity;->onCreate') ||
                ownerAndName.endsWith('MainActivity;->initWebView')
              ) {
                decodedMainInitStrings.push(sVal);
              }
              pc += 2;
            } else if (op === 0x1f || op === 0x20 || op === 0x22) {
              const rA = (w[pc] >>> 8) & 0xff;
              assert.ok(rA < regs, `${ownerAndName}@${pc} reg v${rA} >= regs ${regs}`);
              const tDesc = readType(w[pc + 1]);
              if (op === 0x22) pendingNewType = tDesc;
              if (ownerAndName.endsWith('MainActivity;->initWebView') && tDesc === 'Landroid/widget/TextView;') {
                mainInitHasTextViewFallback = true;
              }
              pc += 2;
            } else if (op === 0x23) {
              const arrType = readType(w[pc + 1]);
              assert.ok(
                arrType === '[B' || arrType === '[Landroid/net/Uri;' || arrType === '[Ljava/lang/String;',
                `Unexpected new-array type: ${arrType}`
              );
              pc += 2;
            } else if ([0x52, 0x54, 0x55, 0x59, 0x5b, 0x5c, 0x60].includes(op)) {
              readField(w[pc + 1]);
              pc += 2;
            } else if ([0x6e, 0x6f, 0x70, 0x71, 0x72].includes(op)) {
              const argCount = (w[pc] >>> 12) & 0xf;
              assert.ok(
                argCount <= outs,
                `${ownerAndName}@${pc} outs (${outs}) < invoke argCount (${argCount})`
              );
              const regsWord = w[pc + 2];
              const argRegs = [
                regsWord & 0xf,
                (regsWord >>> 4) & 0xf,
                (regsWord >>> 8) & 0xf,
                (regsWord >>> 12) & 0xf,
                (w[pc] >>> 8) & 0xf,
              ];
              for (let a = 0; a < argCount; a++) {
                assert.ok(argRegs[a] < regs, `${ownerAndName}@${pc} arg reg v${argRegs[a]} >= regs ${regs}`);
              }
              const mSig = readMethod(w[pc + 1]);
              if (op === 0x70 && pendingNewType && mSig.endsWith('-><init>')) {
                const calleeCls = mSig.split('->')[0];
                if (calleeCls !== pendingNewType) {
                  newInstInitMismatches.push(`${ownerAndName}@${pc}: new-instance ${pendingNewType} vs ${mSig}`);
                }
                pendingNewType = null;
              }
              pc += 3;
            } else if ([0x13, 0x29, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x3b, 0x3c, 0x3d, 0xd8].includes(op)) {
              pc += 2;
            } else if (op === 0x14) {
              pc += 3;
            } else {
              pc += 1;
            }
          }
        }
      }
    }

    assert.deepEqual(newInstInitMismatches, [], 'Every new-instance must match its <init> constructor class');
    assert.equal(mainOnCreateTries, 2, 'MainActivity.onCreate must isolate CrashHandler setup and boot flag check into 2 non-overlapping try/catch blocks');
    assert.equal(mainInitWebViewTries, 3, 'MainActivity.initWebView must isolate WebView, UsbMassStorageBridge, and loadUrl into 3 non-overlapping try/catch blocks');
    assert.equal(mainInitHasTextViewFallback, true, 'MainActivity.initWebView must render a visible TextView fallback if WebView throws');
    assert.ok(decodedMainInitStrings.includes('https://ais-pre-example.us-west1.run.app'));
    assert.ok(decodedMainInitStrings.includes('PlatyPiUsb'));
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

      // 3. Extract META-INF/MANIFEST.MF, META-INF/CERT.SF and META-INF/CERT.RSA and verify res/xml/device_filter.xml
      const listOut = execFileSync('unzip', ['-Z1', apkPath], { encoding: 'utf8' });
      assert.ok(listOut.includes('res/xml/device_filter.xml'), 'APK must bundle res/xml/device_filter.xml');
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

  it('passes strict Dalvik opcode checks across all methods in classes.dex (no aput on object arrays, matching iget/iput types, valid catch handlers)', () => {
    const dex = buildWebViewMainActivityDex('file:///android_asset/www/index.html?touch=1');
    const readUleb128 = (off: number): [number, number] => {
      let res = 0;
      let shift = 0;
      let p = off;
      while (true) {
        const b = dex[p++];
        res |= (b & 0x7f) << shift;
        if ((b & 0x80) === 0) return [res, p];
        shift += 7;
      }
    };
    const readSleb128 = (off: number): [number, number] => {
      let res = 0;
      let shift = 0;
      let p = off;
      while (true) {
        const b = dex[p++];
        res |= (b & 0x7f) << shift;
        shift += 7;
        if ((b & 0x80) === 0) {
          if (shift < 32 && (b & 0x40) !== 0) res |= -(1 << shift);
          return [res, p];
        }
      }
    };
    const opLen = (op: number): number => {
      if (
        [0x00, 0x01, 0x04, 0x07, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x12, 0x1d, 0x1e, 0x21, 0x27, 0x28].includes(op) ||
        (op >= 0x7b && op <= 0x8f) ||
        (op >= 0xb0 && op <= 0xcf)
      ) {
        return 1;
      }
      if (
        [0x02, 0x05, 0x08, 0x13, 0x15, 0x16, 0x19, 0x1a, 0x1c, 0x1f, 0x20, 0x22, 0x23, 0x29].includes(op) ||
        (op >= 0x2d && op <= 0x3d) ||
        (op >= 0x44 && op <= 0x6d) ||
        (op >= 0x90 && op <= 0xaf) ||
        (op >= 0xd0 && op <= 0xe2)
      ) {
        return 2;
      }
      if ([0x03, 0x06, 0x09, 0x14, 0x17, 0x1b, 0x24, 0x25, 0x26, 0x2a, 0x2b, 0x2c].includes(op) || (op >= 0x6e && op <= 0x78)) {
        return 3;
      }
      if (op === 0x18) return 5;
      throw new Error(`Unknown Dalvik opcode 0x${op.toString(16)}`);
    };

    const stringCount = dex.readUInt32LE(56);
    const stringIdsOff = dex.readUInt32LE(60);
    const strings: string[] = [];
    for (let i = 0; i < stringCount; i++) {
      const [, start] = readUleb128(dex.readUInt32LE(stringIdsOff + i * 4));
      let end = start;
      while (dex[end] !== 0) end++;
      strings.push(dex.subarray(start, end).toString('utf8'));
    }

    const typeCount = dex.readUInt32LE(64);
    const typeIdsOff = dex.readUInt32LE(68);
    const types: string[] = [];
    for (let i = 0; i < typeCount; i++) {
      types.push(strings[dex.readUInt32LE(typeIdsOff + i * 4)]);
    }

    const fieldCount = dex.readUInt32LE(80);
    const fieldIdsOff = dex.readUInt32LE(84);
    const fields: Array<{ cls: string; type: string; name: string }> = [];
    for (let i = 0; i < fieldCount; i++) {
      const off = fieldIdsOff + i * 8;
      fields.push({
        cls: types[dex.readUInt16LE(off)],
        type: types[dex.readUInt16LE(off + 2)],
        name: strings[dex.readUInt32LE(off + 4)],
      });
    }

    const methodCount = dex.readUInt32LE(88);
    const methodIdsOff = dex.readUInt32LE(92);
    const methods: Array<{ cls: string; proto: number; name: string }> = [];
    for (let i = 0; i < methodCount; i++) {
      const off = methodIdsOff + i * 8;
      methods.push({
        cls: types[dex.readUInt16LE(off)],
        proto: dex.readUInt16LE(off + 2),
        name: strings[dex.readUInt32LE(off + 4)],
      });
    }

    const classDefsCount = dex.readUInt32LE(96);
    const classDefsOff = dex.readUInt32LE(100);
    let aputObjectCount = 0;
    const directMethodIndices = new Set<number>();

    for (let c = 0; c < classDefsCount; c++) {
      const cdataOff = dex.readUInt32LE(classDefsOff + c * 32 + 24);
      let p = cdataOff;
      const [sf, p1] = readUleb128(p);
      const [inf, p2] = readUleb128(p1);
      const [dm, p3] = readUleb128(p2);
      p = p3;
      const [, p4] = readUleb128(p);
      p = p4;
      for (let i = 0; i < sf + inf; i++) {
        [, p] = readUleb128(p);
        [, p] = readUleb128(p);
      }
      let mIdx = 0;
      for (let i = 0; i < dm; i++) {
        const [d, np] = readUleb128(p);
        mIdx += d;
        directMethodIndices.add(mIdx);
        [, p] = readUleb128(np);
        [, p] = readUleb128(p);
      }
    }

    for (let c = 0; c < classDefsCount; c++) {
      const clsTypeIdx = dex.readUInt32LE(classDefsOff + c * 32);
      const clsName = types[clsTypeIdx];
      let p = dex.readUInt32LE(classDefsOff + c * 32 + 24);
      const [sf, p1] = readUleb128(p);
      const [inf, p2] = readUleb128(p1);
      const [dm, p3] = readUleb128(p2);
      const [vm, p4] = readUleb128(p3);
      p = p4;
      for (let i = 0; i < sf + inf; i++) {
        [, p] = readUleb128(p);
        [, p] = readUleb128(p);
      }

      for (const cnt of [dm, vm]) {
        let mIdx = 0;
        for (let i = 0; i < cnt; i++) {
          const [d, pA] = readUleb128(p);
          mIdx += d;
          const [, pB] = readUleb128(pA);
          const [codeOff, pC] = readUleb128(pB);
          p = pC;
          const mLabel = `${clsName}.${methods[mIdx].name}`;
          const regs = dex.readUInt16LE(codeOff);
          const triesSize = dex.readUInt16LE(codeOff + 6);
          const insnsSize = dex.readUInt32LE(codeOff + 12);
          const insns: number[] = [];
          for (let w = 0; w < insnsSize; w++) {
            insns.push(dex.readUInt16LE(codeOff + 16 + w * 2));
          }

          const validPcs = new Map<number, number>();
          let pc = 0;
          while (pc < insnsSize) {
            const op = insns[pc] & 0xff;
            const ln = opLen(op);
            assert.ok(pc + ln <= insnsSize, `${mLabel} pc=${pc}: truncated opcode 0x${op.toString(16)}`);
            validPcs.set(pc, op);

            // Catch primitive aput (0x4b) ever being emitted in this DEX (all array puts in our classes are object arrays)
            assert.notEqual(
              op,
              0x4b,
              `${mLabel} pc=${pc}: primitive aput (0x4b) emitted; object arrays require aput-object (0x4d)`
            );
            if (op === 0x4d) aputObjectCount++;

            if (op >= 0x52 && op <= 0x58) {
              const f = fields[insns[pc + 1]];
              const exp = f.type.startsWith('L') || f.type.startsWith('[') ? 0x54 : f.type === 'Z' ? 0x55 : 0x52;
              assert.equal(op, exp, `${mLabel} pc=${pc}: iget opcode mismatch for ${f.name}:${f.type}`);
            }
            if (op >= 0x59 && op <= 0x5f) {
              const f = fields[insns[pc + 1]];
              const exp = f.type.startsWith('L') || f.type.startsWith('[') ? 0x5b : f.type === 'Z' ? 0x5c : 0x59;
              assert.equal(op, exp, `${mLabel} pc=${pc}: iput opcode mismatch for ${f.name}:${f.type}`);
            }
            if (op === 0x70) {
              const targetIdx = insns[pc + 1];
              const tm = methods[targetIdx];
              assert.ok(
                tm.name === '<init>' || (directMethodIndices.has(targetIdx) && tm.cls === clsName),
                `${mLabel} pc=${pc}: invalid invoke-direct target ${tm.cls}.${tm.name}`
              );
            }
            if (op === 0x6f) {
              const tm = methods[insns[pc + 1]];
              assert.notEqual(tm.cls, clsName, `${mLabel} pc=${pc}: invoke-super cannot target self`);
            }
            if (op === 0x0a || op === 0x0c || op === 0x0d || op === 0x1a) {
              const r = (insns[pc] >> 8) & 0xff;
              assert.ok(r < regs, `${mLabel} pc=${pc}: register v${r} >= regs ${regs}`);
            }
            pc += ln;
          }
          assert.equal(pc, insnsSize, `${mLabel}: instruction walk did not end at insnsSize`);

          if (triesSize > 0) {
            const triesOff = codeOff + 16 + insnsSize * 2 + (insnsSize % 2 === 1 ? 2 : 0);
            const handlersBase = triesOff + triesSize * 8;
            for (let t = 0; t < triesSize; t++) {
              const ho = dex.readUInt16LE(triesOff + t * 8 + 6);
              const [ssz, hpStart] = readSleb128(handlersBase + ho);
              let hp = hpStart;
              for (let h = 0; h < Math.abs(ssz); h++) {
                [, hp] = readUleb128(hp);
                const [addr, np] = readUleb128(hp);
                hp = np;
                assert.equal(validPcs.get(addr), 0x0d, `${mLabel}: typed catch handler at pc=${addr} must start with move-exception`);
              }
              if (ssz <= 0) {
                const [caAddr] = readUleb128(hp);
                assert.equal(validPcs.get(caAddr), 0x0d, `${mLabel}: catch-all handler at pc=${caAddr} must start with move-exception`);
              }
            }
          }
        }
      }
    }

    assert.equal(aputObjectCount, 2, 'Expected both MainActivity.onActivityResult and UsbMassStorageBridge.finishFileSave to emit aput-object (0x4d)');
  });

  it('builds valid Wear OS Watch DEX with embedded WatchHttpServer on port 3000 passing Dalvik checks', () => {
    const dex = buildPlatyPiWatchDex(
      'file:///android_asset/www/index.html?watch=1&touch=1',
      'app.platypi.watch',
      3000
    );
    assert.equal(dex.subarray(0, 8).toString('ascii'), 'dex\n035\0');
    assert.equal(dex.readUInt32LE(32), dex.length, 'Watch DEX file_size header mismatch');
    const classDefsCount = dex.readUInt32LE(96);
    assert.equal(classDefsCount, 6, 'Watch DEX must contain 6 sorted classes including WatchHttpServer and WatchBridge');

    const readUleb128 = (off: number): [number, number] => {
      let res = 0;
      let shift = 0;
      let p = off;
      while (true) {
        const b = dex[p++];
        res |= (b & 0x7f) << shift;
        if ((b & 0x80) === 0) return [res, p];
        shift += 7;
      }
    };
    const opLen = (op: number): number => {
      if (
        [0x00, 0x01, 0x04, 0x07, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x12, 0x1d, 0x1e, 0x21, 0x27, 0x28].includes(op) ||
        (op >= 0x7b && op <= 0x8f) ||
        (op >= 0xb0 && op <= 0xcf)
      ) {
        return 1;
      }
      if (
        [0x02, 0x05, 0x08, 0x13, 0x15, 0x16, 0x19, 0x1a, 0x1c, 0x1f, 0x20, 0x22, 0x23, 0x29].includes(op) ||
        (op >= 0x2d && op <= 0x3d) ||
        (op >= 0x44 && op <= 0x6d) ||
        (op >= 0x90 && op <= 0xaf) ||
        (op >= 0xd0 && op <= 0xe2)
      ) {
        return 2;
      }
      if ([0x03, 0x06, 0x09, 0x14, 0x17, 0x1b, 0x24, 0x25, 0x26, 0x2a, 0x2b, 0x2c].includes(op) || (op >= 0x6e && op <= 0x78)) {
        return 3;
      }
      if (op === 0x18) return 5;
      throw new Error(`Unknown Dalvik opcode 0x${op.toString(16)}`);
    };

    const stringCount = dex.readUInt32LE(56);
    const stringIdsOff = dex.readUInt32LE(60);
    const strings: string[] = [];
    for (let i = 0; i < stringCount; i++) {
      const [, start] = readUleb128(dex.readUInt32LE(stringIdsOff + i * 4));
      let end = start;
      while (dex[end] !== 0) end++;
      strings.push(dex.subarray(start, end).toString('utf8'));
    }

    for (const required of ['PlatyPiWatch', '/api/watch/state', '/api/host-link/info', 'platypi_watch_state.json']) {
      assert.ok(strings.includes(required), `Watch DEX missing required string: ${required}`);
    }

    const typeCount = dex.readUInt32LE(64);
    const typeIdsOff = dex.readUInt32LE(68);
    const types: string[] = [];
    for (let i = 0; i < typeCount; i++) {
      types.push(strings[dex.readUInt32LE(typeIdsOff + i * 4)]);
    }

    const classDefsOff = dex.readUInt32LE(100);
    for (let c = 0; c < classDefsCount; c++) {
      const clsName = types[dex.readUInt32LE(classDefsOff + c * 32)];
      let p = dex.readUInt32LE(classDefsOff + c * 32 + 24);
      const [sf, p1] = readUleb128(p);
      const [inf, p2] = readUleb128(p1);
      const [dm, p3] = readUleb128(p2);
      const [vm, p4] = readUleb128(p3);
      p = p4;
      for (let i = 0; i < sf + inf; i++) {
        [, p] = readUleb128(p);
        [, p] = readUleb128(p);
      }
      for (const cnt of [dm, vm]) {
        for (let i = 0; i < cnt; i++) {
          [, p] = readUleb128(p);
          [, p] = readUleb128(p);
          const [codeOff, np] = readUleb128(p);
          p = np;
          const regs = dex.readUInt16LE(codeOff);
          const ins = dex.readUInt16LE(codeOff + 2);
          const outs = dex.readUInt16LE(codeOff + 4);
          const insnsSize = dex.readUInt32LE(codeOff + 12);
          assert.ok(ins <= regs, `${clsName} ins > regs`);
          let pc = 0;
          while (pc < insnsSize) {
            const word = dex.readUInt16LE(codeOff + 16 + pc * 2);
            const op = word & 0xff;
            const ln = opLen(op);
            assert.ok(pc + ln <= insnsSize, `${clsName} pc=${pc}: truncated opcode 0x${op.toString(16)}`);
            if (op >= 0x6e && op <= 0x72) {
              const argCount = (word >>> 12) & 0xf;
              assert.ok(argCount <= outs, `${clsName} pc=${pc}: outs < argCount`);
            }
            pc += ln;
          }
          assert.equal(pc, insnsSize, `${clsName} instruction walk did not terminate cleanly`);
        }
      }
    }
  });

  it('builds a signed Wear OS PlatyPi-GalaxyWatch.apk with watch feature and valid APK signatures', () => {
    const iconPng = fs.existsSync('public/pwa-512x512.png')
      ? fs.readFileSync('public/pwa-512x512.png')
      : Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

    const identity = generateApkSigningIdentity('PlatyPi Watch Signing', 'PlatyPi');
    const built = buildSignedAndroidApk({
      packageId: 'app.platypi.watch',
      appName: 'PlatyPi Watch',
      versionName: '1.1.0',
      versionCode: 10100,
      targetUrl: 'file:///android_asset/www/index.html?watch=1&touch=1',
      iconPng512: iconPng,
      assets: [{ path: 'assets/www/index.html', content: '<html><body>Watch</body></html>' }],
      signingKeyPem: identity.privateKeyPem,
      signingCertDer: identity.certificateDer,
      isWatch: true,
      watchHostPort: 3000,
    });

    assert.equal(built.filename, 'PlatyPi-GalaxyWatch.apk');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'platypi-watch-apk-'));
    const apkPath = path.join(tmpDir, 'PlatyPi-GalaxyWatch.apk');
    fs.writeFileSync(apkPath, built.buffer);
    try {
      const unzipOut = execFileSync('unzip', ['-t', apkPath], { encoding: 'utf8' });
      assert.match(unzipOut, /No errors detected in compressed data/);
      const zipEntries = execFileSync('unzip', ['-Z1', apkPath], { encoding: 'utf8' })
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      assert.equal(
        zipEntries.some((entry) => entry.startsWith('lib/') || entry.endsWith('.so')),
        false,
        'Watch APK should be universal DEX with zero native .so libraries so it runs on both armeabi-v7a and arm64-v8a'
      );
      const manifestBuf = execFileSync('unzip', ['-p', apkPath, 'AndroidManifest.xml']);
      const utf16Text = manifestBuf.toString('utf16le');
      assert.ok(utf16Text.includes('android.hardware.type.watch'));
      assert.ok(utf16Text.includes('com.google.android.wearable.standalone'));
      assert.ok(utf16Text.includes('app.platypi.watch'));
      assert.ok(!utf16Text.includes('USB_DEVICE_ATTACHED'), 'Watch APK manifest must omit phone USB OTG intent filter');

      // Parse AXML StringPool + uses-sdk integer attributes to verify exact minSdk=30 / targetSdk=35
      const spOff = 8;
      const spSize = manifestBuf.readUInt32LE(spOff + 4);
      const strCount = manifestBuf.readUInt32LE(spOff + 8);
      const strsStart = manifestBuf.readUInt32LE(spOff + 20);
      const strings: string[] = [];
      for (let i = 0; i < strCount; i++) {
        const entryOff = spOff + strsStart + manifestBuf.readUInt32LE(spOff + 28 + i * 4);
        const charLen = manifestBuf.readUInt16LE(entryOff);
        strings.push(manifestBuf.subarray(entryOff + 2, entryOff + 2 + charLen * 2).toString('utf16le'));
      }
      const resMapOff = spOff + spSize;
      const resMapSize = manifestBuf.readUInt32LE(resMapOff + 4);
      let cursor = resMapOff + resMapSize;
      const usesSdk: Record<string, number> = {};
      while (cursor < manifestBuf.length) {
        const chunkType = manifestBuf.readUInt16LE(cursor);
        const chunkSize = manifestBuf.readUInt32LE(cursor + 4);
        if (chunkType === 0x0102) {
          const nameIdx = manifestBuf.readInt32LE(cursor + 20);
          if (strings[nameIdx] === 'uses-sdk') {
            const attrCount = manifestBuf.readUInt16LE(cursor + 28);
            const attrStart = cursor + 36;
            for (let a = 0; a < attrCount; a++) {
              const aOff = attrStart + a * 20;
              const aName = strings[manifestBuf.readInt32LE(aOff + 4)];
              const aData = manifestBuf.readInt32LE(aOff + 16);
              usesSdk[aName] = aData;
            }
          }
        }
        cursor += chunkSize;
      }
      assert.equal(usesSdk.minSdkVersion, 30, 'Watch APK minSdkVersion must be 30 (Wear OS 3.0 / Galaxy Watch 4+)');
      assert.equal(usesSdk.targetSdkVersion, 35, 'Watch APK targetSdkVersion must be 35 (Android 15 / Wear OS 6)');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
