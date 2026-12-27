import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MANUAL_FILENAME } from '../src/utils/userManualContent.ts';
import { buildUserManualPdfBuffer } from '../src/utils/userManualPdfBuilder.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outPath = path.join(rootDir, 'public', MANUAL_FILENAME);

const pdfBuffer = await buildUserManualPdfBuffer({ rootDir });
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, pdfBuffer);
console.log(
  `[PlatyPi Manual] Wrote ${outPath} (${pdfBuffer.length} bytes, ${(pdfBuffer.length / 1024).toFixed(1)} KB)`
);
