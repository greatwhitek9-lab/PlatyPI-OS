import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlatyPiIcoBytes } from './icoBuilder';

test('buildPlatyPiIcoBytes emits a valid multi-resolution Windows ICO with 16/32/48/256px Firmware Crest images', () => {
  const ico = buildPlatyPiIcoBytes();
  const view = new DataView(ico.buffer, ico.byteOffset, ico.byteLength);

  // ICONDIR header: reserved=0, type=1 (ICO), count >= 1 (4 entries when public/platypi.ico exists)
  assert.equal(view.getUint16(0, true), 0);
  assert.equal(view.getUint16(2, true), 1);
  const count = view.getUint16(4, true);
  assert.ok(count >= 4, `Expected multi-res ICO (>= 4 entries), got ${count}`);

  const seenSizes: number[] = [];
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 16;
    const width = ico[off] === 0 ? 256 : ico[off];
    const height = ico[off + 1] === 0 ? 256 : ico[off + 1];
    assert.equal(width, height);
    const bytesInRes = view.getUint32(off + 8, true);
    const imgOffset = view.getUint32(off + 12, true);
    assert.ok(imgOffset >= 6 + count * 16);
    assert.ok(imgOffset + bytesInRes <= ico.byteLength);
    seenSizes.push(width);
  }

  assert.deepEqual(seenSizes, [16, 32, 48, 256]);
});

