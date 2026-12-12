import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAllReleaseFiles } from '../src/utils/releasePipeline.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const manifest = buildAllReleaseFiles(rootDir);
console.log(
  `[PlatyPi Release] Built ${manifest.artifacts.length} pre-built release files (v${manifest.versionName}, APK ${manifest.apkBytes} bytes, sha256=${manifest.apkSha256.slice(0, 12)}) in ./releases/`
);
