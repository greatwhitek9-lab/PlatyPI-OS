import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLinuxBootableUsbImageSync } from '../src/utils/linuxUsbImageBuilder.ts';
import { DEFAULT_LINUX_USB_CONFIG } from '../src/utils/linuxUsbImageLogic.ts';
import { buildWindowsWritableUsbImageSync } from '../src/utils/windowsUsbImageBuilder.ts';
import { DEFAULT_WINDOWS_USB_CONFIG } from '../src/utils/windowsUsbImageLogic.ts';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const releasesDir = path.join(rootDir, 'releases');
const releaseManifestPath = path.join(releasesDir, 'release-manifest.json');

function readReleaseVersionName(): string {
  const parsed: unknown = JSON.parse(fs.readFileSync(releaseManifestPath, 'utf8'));
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !('versionName' in parsed) ||
    typeof parsed.versionName !== 'string' ||
    !parsed.versionName.trim()
  ) {
    throw new Error(`Missing a valid versionName in ${releaseManifestPath}`);
  }
  return parsed.versionName;
}

const versionName = readReleaseVersionName();
const images = [
  buildLinuxBootableUsbImageSync({
    config: DEFAULT_LINUX_USB_CONFIG,
    versionName,
    rootDir,
  }),
  buildWindowsWritableUsbImageSync({
    config: DEFAULT_WINDOWS_USB_CONFIG,
    versionName,
    rootDir,
  }),
];

fs.mkdirSync(releasesDir, { recursive: true });
const checksums: string[] = [];

for (const image of images) {
  if (image.gzippedBuffer.length === 0) {
    throw new Error(`Generated an empty release image: ${image.filename}`);
  }
  fs.writeFileSync(path.join(releasesDir, image.filename), image.gzippedBuffer);
  const actualSha256 = crypto.createHash('sha256').update(image.gzippedBuffer).digest('hex');
  if (actualSha256 !== image.downloadSha256) {
    throw new Error(`Checksum mismatch while writing ${image.filename}`);
  }
  checksums.push(`${actualSha256}  ${image.filename}`);
  console.log(`[PlatyPi Release] Built ${image.filename} (${image.downloadSize} bytes)`);
}

checksums.sort();
const checksumFilename = 'PlatyPi-Platform-USB-Images-SHA256SUMS.txt';
fs.writeFileSync(path.join(releasesDir, checksumFilename), `${checksums.join('\n')}\n`, 'utf8');
console.log(`[PlatyPi Release] Wrote ${checksumFilename}`);
