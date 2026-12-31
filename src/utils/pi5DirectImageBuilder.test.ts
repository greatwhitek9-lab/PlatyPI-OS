import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  buildPi5DirectFlashImageSync,
  buildPi5DirectImagerRepoJson,
  formatPi5DirectImageFilename,
  generateStandalonePi5CmdlineTxt,
  generateStandalonePi5ConfigTxt,
  generateZeroPiOsGithubWorkflowYml,
  generateZeroPiOsStandaloneBakerSh,
  PI5_BOOTFS_DATA_START_SECTOR,
  PI5_BOOTFS_FAT_SECTORS,
  PI5_BOOTFS_RESERVED_SECTORS,
  PI5_BOOTFS_SECTORS,
  PI5_BOOTFS_START_LBA,
  PI5_BOOTFS_TOTAL_CLUSTERS,
  PI5_ROOTFS_SECTORS,
  PI5_ROOTFS_START_LBA,
  PI5_SECTOR_SIZE,
} from './pi5DirectImageBuilder';
import { PI5_PRESETS } from './pi5ImageBuilderLogic';

test('buildPi5DirectFlashImageSync builds a spec-compliant DOS MBR + FAT32 .img.gz image', () => {
  const config = { ...PI5_PRESETS['pi5-field'].defaultConfig };
  const built = buildPi5DirectFlashImageSync({
    config,
    versionName: '1.1.0-test',
    workspaceSnapshotJson: JSON.stringify({ ok: true, companion: 'platygotchi' }),
    captureExports: [{ filename: 'sample_beacon.json', content: '{"ssid":"TestNet"}' }],
  });

  assert.equal(built.filename, formatPi5DirectImageFilename(config));
  assert.match(built.filename, /^PlatyPi-OS-Pi5-PLATYPI-SD\.img\.gz$/);
  assert.equal(built.gzippedBuffer[0], 0x1f);
  assert.equal(built.gzippedBuffer[1], 0x8b);
  assert.ok(built.downloadSize < 150_000, 'Gzipped disk image should compress cleanly');
  assert.ok(built.filesWritten >= 17, 'Should include boot files, platypi_os scripts, snapshot, and capture');

  // Decompress and validate exact SHA-256 and byte length
  const raw = zlib.gunzipSync(built.gzippedBuffer);
  assert.equal(raw.length, built.extractSize);
  assert.equal(crypto.createHash('sha256').update(raw).digest('hex'), built.extractSha256);

  // Validate MBR boot signature & both partition entries
  assert.equal(raw[0x1fe], 0x55);
  assert.equal(raw[0x1ff], 0xaa);
  assert.equal(raw[0x1be], 0x80, 'Partition 1 (bootfs) must be active/bootable');
  assert.equal(raw[0x1be + 4], 0x0c, 'Partition 1 must be W95 FAT32 LBA (0x0C)');
  assert.equal(raw.readUInt32LE(0x1be + 8), PI5_BOOTFS_START_LBA);
  assert.equal(raw.readUInt32LE(0x1be + 12), PI5_BOOTFS_SECTORS);

  assert.equal(raw[0x1ce + 4], 0x83, 'Partition 2 must be Linux ext4 (0x83)');
  assert.equal(raw.readUInt32LE(0x1ce + 8), PI5_ROOTFS_START_LBA);
  assert.equal(raw.readUInt32LE(0x1ce + 12), PI5_ROOTFS_SECTORS);

  // Validate FAT32 VBR + Backup VBR + FSInfo + >= 65,525 clusters
  const bootOff = PI5_BOOTFS_START_LBA * PI5_SECTOR_SIZE;
  assert.equal(raw.subarray(bootOff + 3, bootOff + 11).toString('ascii'), 'PLATYPI5');
  assert.equal(raw.subarray(bootOff + 71, bootOff + 82).toString('ascii'), 'BOOTFS     ');
  assert.equal(raw.subarray(bootOff + 82, bootOff + 90).toString('ascii'), 'FAT32   ');
  assert.equal(raw[bootOff + 510], 0x55);
  assert.equal(raw[bootOff + 511], 0xaa);
  assert.ok(PI5_BOOTFS_TOTAL_CLUSTERS >= 65525, 'FAT32 spec requires >= 65,525 clusters');

  // Backup VBR at sector 6 matches primary VBR
  assert.deepEqual(
    raw.subarray(bootOff, bootOff + PI5_SECTOR_SIZE),
    raw.subarray(bootOff + 6 * PI5_SECTOR_SIZE, bootOff + 7 * PI5_SECTOR_SIZE)
  );

  // FSInfo sector signatures
  const fsInfoOff = bootOff + PI5_SECTOR_SIZE;
  assert.equal(raw.readUInt32LE(fsInfoOff), 0x41615252);
  assert.equal(raw.readUInt32LE(fsInfoOff + 484), 0x61417272);
  assert.equal(raw.readUInt32LE(fsInfoOff + 508), 0xaa550000);

  // FAT1 and FAT2 mirror check + FAT32 media markers
  const fat1Off = bootOff + PI5_BOOTFS_RESERVED_SECTORS * PI5_SECTOR_SIZE;
  const fatSizeBytes = PI5_BOOTFS_FAT_SECTORS * PI5_SECTOR_SIZE;
  assert.equal(raw.readUInt32LE(fat1Off), 0x0ffffff8);
  assert.equal(raw.readUInt32LE(fat1Off + 4), 0x0fffffff);
  assert.deepEqual(
    raw.subarray(fat1Off, fat1Off + fatSizeBytes),
    raw.subarray(fat1Off + fatSizeBytes, fat1Off + 2 * fatSizeBytes)
  );

  // Verify real config.txt & cmdline.txt content was written into FAT32 data clusters
  const dataRegion = raw.subarray(bootOff + PI5_BOOTFS_DATA_START_SECTOR * PI5_SECTOR_SIZE);
  const dataText = dataRegion.toString('latin1');
  assert.match(dataText, /kernel=kernel_2712\.img/);
  assert.match(dataText, new RegExp(`root=PARTUUID=${built.rootPartUuid}`));
  assert.match(dataText, /PlatyPi OS Standalone/);
});

test('standalone config.txt, cmdline.txt, bare-metal baker, and Pi Imager repo JSON match spec', () => {
  const nvmeConfig = { ...PI5_PRESETS['pi5-nvme-pro'].defaultConfig, hostname: 'outback-pi5' };
  const configTxt = generateStandalonePi5ConfigTxt(nvmeConfig);
  assert.match(configTxt, /arm_64bit=1/);
  assert.match(configTxt, /kernel=kernel_2712\.img/);
  assert.match(configTxt, /dtparam=pciex1_gen=3/);
  assert.match(configTxt, /dtoverlay=dwc2,dr_mode=peripheral/);

  const cmdline = generateStandalonePi5CmdlineTxt(nvmeConfig, 'deadbeef-02');
  assert.match(cmdline, /root=PARTUUID=deadbeef-02/);
  assert.match(cmdline, /rootdelay=5/);
  assert.match(cmdline, /modules-load=dwc2,g_ether/);

  const bakerSh = generateZeroPiOsStandaloneBakerSh(nvmeConfig, '1.1.0');
  assert.match(bakerSh, /mmdebstrap/);
  assert.match(bakerSh, /linux-image-rpi-2712/);
  assert.match(bakerSh, /Bypassing Raspberry Pi OS/i);
  assert.match(bakerSh, /rootdelay=5/);
  assert.match(bakerSh, /partprobe "\$LOOP_DEV"/);
  assert.match(bakerSh, /platypi-firstboot\.service/);

  const zeroWorkflow = generateZeroPiOsGithubWorkflowYml(nvmeConfig);
  assert.match(zeroWorkflow, /actions\/setup-node@v4/);
  assert.match(zeroWorkflow, /if \[ -f package-lock\.json \]/);
  assert.match(zeroWorkflow, /npm install --no-audit --no-fund/);

  const repoJson = JSON.parse(
    buildPi5DirectImagerRepoJson({
      versionName: '1.1.0',
      imageDownloadUrl: 'https://example.local/api/pi5-os/direct-image.img.gz',
      extractSize: 40894464,
      extractSha256: 'a'.repeat(64),
      downloadSize: 51200,
      downloadSha256: 'b'.repeat(64),
    })
  );
  assert.equal(repoJson.os_list[0].devices[0], 'pi5-64bit');
  assert.equal(repoJson.os_list[0].extract_sha256, 'a'.repeat(64));
  assert.equal(repoJson.os_list[0].image_download_sha256, 'b'.repeat(64));
});

test('buildPi5DirectFlashImageSync with rootDir embeds compiled platypi_system runtime and firstrun shim', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'platypi-img-root-'));
  try {
    fs.mkdirSync(path.join(tmpRoot, 'dist'), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, 'public'), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, 'portable-server.mjs'), '/* PLATYPI_EMBED_SERVER_MARKER */\n');
    fs.writeFileSync(path.join(tmpRoot, 'dist', 'index.html'), '<html>PLATYPI_EMBED_UI_MARKER</html>');
    fs.writeFileSync(path.join(tmpRoot, 'public', 'pwa-512x512.png'), 'PLATYPI_ICON_MARKER');

    const built = buildPi5DirectFlashImageSync({
      config: { ...PI5_PRESETS['pi5-field'].defaultConfig },
      versionName: '1.2.0-merged',
      rootDir: tmpRoot,
      sshConfig: { sshUser: 'reconop', sshPort: 2222 },
    });

    const raw = zlib.gunzipSync(built.gzippedBuffer);
    const bootOff = PI5_BOOTFS_START_LBA * PI5_SECTOR_SIZE;
    const dataText = raw.subarray(bootOff + PI5_BOOTFS_DATA_START_SECTOR * PI5_SECTOR_SIZE).toString('latin1');

    assert.match(dataText, /PLATYPI_EMBED_SERVER_MARKER/);
    assert.match(dataText, /PLATYPI_EMBED_UI_MARKER/);
    assert.match(dataText, /PLATYPI_ICON_MARKER/);
    assert.match(dataText, /exec \/bin\/bash \/boot\/firmware\/platypi-firstrun\.sh/);
    assert.match(dataText, /Port 2222/);
    assert.match(dataText, /reconop/);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
