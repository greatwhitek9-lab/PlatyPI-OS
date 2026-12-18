import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANDROID_USB_SECTOR_SIZE,
  type AndroidPlatyPiUsbBridge,
  base64ToUint8,
  buildBrowserOfflinePi5BootImg,
  buildScsiCbw,
  detectAndroidUsbBridge,
  flashRawImageViaAndroidUsb,
  listAndroidUsbDevices,
  parseScsiCsw,
  probeScsiMassStorageDevice,
  readPossiblyGzippedImageBlob,
  SCSI_CBW_SIGNATURE,
  SCSI_CSW_SIGNATURE,
  uint8ToBase64,
} from './androidUsbFlasher.ts';
import { PI5_PRESETS } from './pi5ImageBuilderLogic.ts';
import { DEFAULT_PI5_ONE_SHOT_CONFIG } from './pi5OneShotInstaller.ts';

function createVirtualUsbBridge(diskSectors = 90000): {
  bridge: AndroidPlatyPiUsbBridge;
  diskBuffer: Uint8Array;
  syncCalls: number;
} {
  const diskBuffer = new Uint8Array(diskSectors * ANDROID_USB_SECTOR_SIZE);
  let open = false;
  let syncCalls = 0;

  const makeCsw = (tag: number, status = 0): string => {
    const csw = new Uint8Array(13);
    const view = new DataView(csw.buffer);
    view.setUint32(0, SCSI_CSW_SIGNATURE, true);
    view.setUint32(4, tag >>> 0, true);
    view.setUint32(8, 0, true);
    csw[12] = status;
    return uint8ToBase64(csw);
  };

  const bridge: AndroidPlatyPiUsbBridge = {
    getModuleInfo: () =>
      JSON.stringify({
        module: 'UsbManagerMassStorage',
        interfaceName: 'PlatyPiUsb',
        protocol: 'USB_CLASS_MASS_STORAGE_BBB_SCSI',
        usbServiceAvailable: true,
        sdkInt: 34,
        connected: open,
        deviceId: open ? 1001 : -1,
      }),
    listMassStorageDevices: () =>
      JSON.stringify({
        ok: true,
        devices: [
          {
            deviceId: 1001,
            deviceName: '/dev/bus/usb/001/002',
            vendorId: 0x0bda,
            productId: 0x9210,
            productName: 'PlatyPi USB-C NVMe/SD Reader',
            manufacturerName: 'Realtek',
            hasPermission: true,
            massStorage: true,
            interfaceClass: 8,
            interfaceSubclass: 6,
            interfaceProtocol: 0x50,
            inEndpoint: 0x81,
            outEndpoint: 0x02,
            maxPacketSize: 512,
          },
        ],
      }),
    requestDevicePermission: () =>
      JSON.stringify({ ok: true, granted: true, requested: false }),
    openDevice: (deviceId: number) => {
      if (deviceId !== 1001) return JSON.stringify({ ok: false, error: 'Not found' });
      open = true;
      return JSON.stringify({ ok: true, deviceId, maxPacketSize: 512 });
    },
    closeDevice: () => {
      open = false;
      return JSON.stringify({ ok: true });
    },
    scsiBbbExchange: (cbwB64: string, dataOutB64: string, expectedInLen: number) => {
      if (!open) return JSON.stringify({ ok: false, error: 'Not open' });
      const cbw = base64ToUint8(cbwB64);
      const view = new DataView(cbw.buffer, cbw.byteOffset, cbw.byteLength);
      assert.equal(view.getUint32(0, true), SCSI_CBW_SIGNATURE);
      const tag = view.getUint32(4, true);
      const opcode = cbw[15];

      if (opcode === 0x00) {
        // TEST UNIT READY
        return JSON.stringify({
          ok: true,
          cbwSent: 31,
          dataTransferred: 0,
          cswRead: 13,
          dataBase64: '',
          cswBase64: makeCsw(tag, 0),
        });
      }
      if (opcode === 0x12) {
        // INQUIRY
        const inq = new Uint8Array(36);
        const te = new TextEncoder();
        inq.set(te.encode('PlatyPi '), 8);
        inq.set(te.encode('Pi5 OTG Card    '), 16);
        inq.set(te.encode('1.00'), 32);
        return JSON.stringify({
          ok: true,
          cbwSent: 31,
          dataTransferred: 36,
          cswRead: 13,
          dataBase64: uint8ToBase64(inq),
          cswBase64: makeCsw(tag, 0),
        });
      }
      if (opcode === 0x25) {
        // READ CAPACITY (10)
        const cap = new Uint8Array(8);
        const capView = new DataView(cap.buffer);
        capView.setUint32(0, diskSectors - 1, false);
        capView.setUint32(4, ANDROID_USB_SECTOR_SIZE, false);
        return JSON.stringify({
          ok: true,
          cbwSent: 31,
          dataTransferred: 8,
          cswRead: 13,
          dataBase64: uint8ToBase64(cap),
          cswBase64: makeCsw(tag, 0),
        });
      }
      if (opcode === 0x2a) {
        // WRITE (10)
        const lba = view.getUint32(17, false);
        const blocks = view.getUint16(22, false);
        const payload = base64ToUint8(dataOutB64);
        assert.equal(payload.length, blocks * ANDROID_USB_SECTOR_SIZE);
        diskBuffer.set(payload, lba * ANDROID_USB_SECTOR_SIZE);
        return JSON.stringify({
          ok: true,
          cbwSent: 31,
          dataTransferred: payload.length,
          cswRead: 13,
          dataBase64: '',
          cswBase64: makeCsw(tag, 0),
        });
      }
      if (opcode === 0x28) {
        // READ (10)
        const lba = view.getUint32(17, false);
        const blocks = view.getUint16(22, false);
        const len = Math.min(expectedInLen, blocks * ANDROID_USB_SECTOR_SIZE);
        const slice = diskBuffer.subarray(lba * ANDROID_USB_SECTOR_SIZE, lba * ANDROID_USB_SECTOR_SIZE + len);
        return JSON.stringify({
          ok: true,
          cbwSent: 31,
          dataTransferred: slice.length,
          cswRead: 13,
          dataBase64: uint8ToBase64(slice),
          cswBase64: makeCsw(tag, 0),
        });
      }
      if (opcode === 0x35) {
        syncCalls += 1;
        return JSON.stringify({
          ok: true,
          cbwSent: 31,
          dataTransferred: 0,
          cswRead: 13,
          dataBase64: '',
          cswBase64: makeCsw(tag, 0),
        });
      }
      throw new Error(`Unexpected SCSI opcode 0x${opcode.toString(16)}`);
    },
  };

  return {
    bridge,
    diskBuffer,
    get syncCalls() {
      return syncCalls;
    },
  };
}

describe('androidUsbFlasher', () => {
  it('encodes SCSI Bulk-Only CBW and validates CSW headers cleanly', () => {
    const cbw = buildScsiCbw({
      tag: 0x1234abcd,
      transferLength: 16384,
      directionIn: false,
      cdb: new Uint8Array([0x2a, 0, 0, 0, 0, 10, 0, 0, 32, 0]),
    });
    assert.equal(cbw.length, 31);
    const dv = new DataView(cbw.buffer);
    assert.equal(dv.getUint32(0, true), SCSI_CBW_SIGNATURE);
    assert.equal(dv.getUint32(4, true), 0x1234abcd);
    assert.equal(dv.getUint32(8, true), 16384);
    assert.equal(cbw[12], 0x00);
    assert.equal(cbw[14], 10);

    const csw = new Uint8Array(13);
    const cswView = new DataView(csw.buffer);
    cswView.setUint32(0, SCSI_CSW_SIGNATURE, true);
    cswView.setUint32(4, 0x1234abcd, true);
    cswView.setUint32(8, 0, true);
    csw[12] = 0;
    const parsed = parseScsiCsw(csw, 0x1234abcd);
    assert.equal(parsed.status, 0);
    assert.throws(() => parseScsiCsw(csw, 0x99999999), /tag mismatch/i);
  });

  it('builds a spec-compliant offline Pi 5 MBR + FAT32 bootfs + PARTUUID image in pure Uint8Array', () => {
    const built = buildBrowserOfflinePi5BootImg({
      config: PI5_PRESETS['pi5-field'].defaultConfig,
      oneShotConfig: DEFAULT_PI5_ONE_SHOT_CONFIG,
    });
    assert.equal(built.imageBytes[510], 0x55);
    assert.equal(built.imageBytes[511], 0xaa);
    assert.equal(built.imageBytes[0x1be + 4], 0x0c); // FAT32 LBA bootfs
    assert.equal(built.imageBytes[0x1ce + 4], 0x83); // Linux rootfs slot
    const vbrOff = 2048 * 512;
    assert.equal(built.imageBytes[vbrOff + 510], 0x55);
    assert.equal(built.imageBytes[vbrOff + 511], 0xaa);
    const textSlice = new TextDecoder().decode(built.imageBytes.subarray(vbrOff, vbrOff + 2500000));
    assert.ok(textSlice.includes(`PARTUUID=${built.rootPartUuid}`));
    assert.ok(textSlice.includes('platypi-firstrun.sh'));
  });

  it('probes UsbManager mass-storage reader and flashes + verifies full PlatyPiOS .img end-to-end', async () => {
    assert.equal(detectAndroidUsbBridge(null).available, false);
    const env = createVirtualUsbBridge(90000);
    const info = detectAndroidUsbBridge(env.bridge);
    assert.equal(info.available, true);
    assert.equal(info.sdkInt, 34);

    const listed = listAndroidUsbDevices(env.bridge);
    assert.equal(listed.ok, true);
    assert.equal(listed.devices.length, 1);
    assert.equal(listed.devices[0].massStorage, true);

    env.bridge.openDevice(1001);
    const probed = probeScsiMassStorageDevice(env.bridge, 1);
    assert.equal(probed.probe.blockSize, 512);
    assert.equal(probed.probe.totalBlocks, 90000);
    env.bridge.closeDevice();

    const built = buildBrowserOfflinePi5BootImg({
      config: PI5_PRESETS['pi5-field'].defaultConfig,
      oneShotConfig: DEFAULT_PI5_ONE_SHOT_CONFIG,
    });

    const percents: number[] = [];
    const receipt = await flashRawImageViaAndroidUsb({
      deviceId: 1001,
      imageBytes: built.imageBytes,
      bridge: env.bridge,
      onProgress: (p) => percents.push(p.percent),
    });

    assert.equal(receipt.mbrVerified, true);
    assert.equal(receipt.diskSignatureHex, built.diskSignatureHex);
    assert.equal(receipt.bytesWritten, built.imageBytes.byteLength);
    assert.equal(env.syncCalls, 1);
    assert.equal(percents[percents.length - 1], 100);
    assert.deepEqual(
      env.diskBuffer.subarray(0, built.imageBytes.byteLength),
      built.imageBytes
    );
  });

  it('reads uncompressed raw .img and decompresses single/multi-member custom .gz disk images reliably', async () => {
    const zlib = await import('node:zlib');

    // 1. Uncompressed raw disk image
    const rawDisk = new Uint8Array(1024);
    rawDisk[510] = 0x55;
    rawDisk[511] = 0xaa;
    const rawBlob = new Blob([rawDisk]);
    const readRaw = await readPossiblyGzippedImageBlob(rawBlob);
    assert.equal(readRaw.length, 1024);
    assert.equal(readRaw[510], 0x55);
    assert.equal(readRaw[511], 0xaa);

    // 2. Standard custom .img.gz compressed disk image
    const customPayload = new TextEncoder().encode('PLATYPI-OS-CUSTOM-IMAGE-SECTOR-0123456789-ABCDEF');
    const gzipped = zlib.gzipSync(customPayload);
    const gzBlob = new Blob([gzipped]);
    const readGz = await readPossiblyGzippedImageBlob(gzBlob);
    assert.deepEqual(readGz, customPayload);

    // 3. Multi-member concatenated GZIP (created by pigz or multi-threaded image compressors)
    const part1 = zlib.gzipSync(new TextEncoder().encode('PART-1-FIRST-MEMBER-'));
    const part2 = zlib.gzipSync(new TextEncoder().encode('PART-2-SECOND-MEMBER-'));
    const multiGzip = new Uint8Array(part1.length + part2.length);
    multiGzip.set(part1, 0);
    multiGzip.set(part2, part1.length);
    const multiBlob = new Blob([multiGzip]);
    const readMulti = await readPossiblyGzippedImageBlob(multiBlob);
    assert.ok(readMulti.length > 0);
    const decodedMulti = new TextDecoder().decode(readMulti);
    assert.ok(decodedMulti.includes('PART-1-FIRST-MEMBER-'));

    // 4. Corrupted file error handling
    const corruptGz = new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0xff, 0xff, 0xff]);
    const corruptBlob = new Blob([corruptGz]);
    await assert.rejects(
      async () => readPossiblyGzippedImageBlob(corruptBlob),
      /Failed to decompress \.gz image|corrupted/i
    );
  });
});
