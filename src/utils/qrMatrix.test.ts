import test from 'node:test';
import assert from 'node:assert/strict';
import { generateQrMatrix, renderQrSvg } from './qrMatrix';

test('generateQrMatrix encodes pairing URLs with valid finder patterns and SVG output', () => {
  const url = 'http://192.168.1.42:3000/?pair=1&host=192.168.1.42&kind=windows';
  const qr = generateQrMatrix(url);
  assert.ok(qr.version >= 2 && qr.version <= 6);
  assert.equal(qr.modules.length, qr.size);
  assert.equal(qr.modules[0].length, qr.size);

  // Verify top-left 7x7 finder outer border is dark and (1,1) is light
  for (let i = 0; i < 7; i++) {
    assert.equal(qr.modules[0][i], true);
    assert.equal(qr.modules[6][i], true);
    assert.equal(qr.modules[i][0], true);
    assert.equal(qr.modules[i][6], true);
  }
  assert.equal(qr.modules[1][1], false);
  assert.equal(qr.modules[3][3], true);

  // Top-right finder dark module at (size-8, 8)
  assert.equal(qr.modules[qr.size - 8][8], true);

  const svg = renderQrSvg(url);
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.includes('<path d="M'));
  assert.ok(svg.endsWith('</svg>'));
});
