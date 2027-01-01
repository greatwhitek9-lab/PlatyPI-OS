import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanionId } from '../data/seedData';
import {
  SPECIES_HEAD_ANCHORS,
  buildCrownTransform,
  buildVisorTransform,
  computeOverlayMotionStyle,
  getGotchiHeadAnchor,
  resolveModelTier,
} from './gotchiHeadAnchors.ts';

const ALL_COMPANIONS: CompanionId[] = [
  'platygotchi',
  'koalagotchi',
  'gatorgotchi',
  'dingogotchi',
  'echidnagotchi',
  'wombatgotchi',
  'tassiegotchi',
  'cassogotchi',
  'netgotchi',
];

test('SPECIES_HEAD_ANCHORS defines valid finite head and gear coordinates across all tiers', () => {
  assert.equal(Object.keys(SPECIES_HEAD_ANCHORS).length, 9);
  for (const id of ALL_COMPANIONS) {
    for (const tier of ['base', 'apex', 'kaiju'] as const) {
      const a = getGotchiHeadAnchor(id, tier);
      assert.ok(Number.isFinite(a.crownX) && a.crownX > 80 && a.crownX < 320, `${id}:${tier} crownX`);
      assert.ok(Number.isFinite(a.crownY) && a.crownY > 20 && a.crownY < 140, `${id}:${tier} crownY`);
      assert.ok(Number.isFinite(a.visorX) && a.visorX > 80 && a.visorX < 320, `${id}:${tier} visorX`);
      assert.ok(Number.isFinite(a.visorY) && a.visorY > 25 && a.visorY < 170, `${id}:${tier} visorY`);
      assert.ok(a.visorW >= 40 && a.visorW <= 200, `${id}:${tier} visorW`);
      assert.ok(a.chestY > a.visorY && a.chestY < 380, `${id}:${tier} chestY`);
      assert.ok(a.packX > 60 && a.packX < 340, `${id}:${tier} packX`);
      assert.ok(a.moduleY > 140 && a.moduleY < 390, `${id}:${tier} moduleY`);
      assert.ok(a.headScale >= 0.5 && a.headScale <= 2.0, `${id}:${tier} headScale`);
      assert.ok(a.hatScale >= 0.5 && a.hatScale <= 2.0, `${id}:${tier} hatScale`);
      assert.ok(a.facingDir === -1 || a.facingDir === 0 || a.facingDir === 1, `${id}:${tier} facingDir`);
    }
  }
});

test('Anatomical placement reflects distinct base and evolved portrait compositions', () => {
  const dingoBase = getGotchiHeadAnchor('dingogotchi', 'base');
  const dingoKaiju = getGotchiHeadAnchor('dingogotchi', 'kaiju');
  const platyKaiju = getGotchiHeadAnchor('platygotchi', 'kaiju');
  const tassieBase = getGotchiHeadAnchor('tassiegotchi', 'base');
  const tassieKaiju = getGotchiHeadAnchor('tassiegotchi', 'kaiju');

  assert.ok(dingoBase.crownX > 240, 'dingogotchi base crownX should be right-shifted');
  assert.ok(dingoKaiju.crownX < 220, 'dingogotchi kaiju stands upright near center');
  assert.ok(platyKaiju.crownX < 150, 'platygotchi kaiju lunges forward-left');
  assert.ok(tassieBase.headScale > 1.5, 'tassiegotchi base is close-up bust');
  assert.ok(tassieKaiju.headScale < 1.0, 'tassiegotchi kaiju is full-body framing');
  assert.deepEqual(getGotchiHeadAnchor('netgotchi', 'base'), getGotchiHeadAnchor('cassogotchi', 'base'));
  assert.deepEqual(getGotchiHeadAnchor('netgotchi', 'kaiju'), getGotchiHeadAnchor('cassogotchi', 'kaiju'));
});

test('resolveModelTier derives modelTier cleanly from imageSrc or stage', () => {
  assert.equal(resolveModelTier(1, '/src/assets/images/platygotchi_kaiju_3d_123.jpg'), 'kaiju');
  assert.equal(resolveModelTier(6, '/src/assets/images/platygotchi_base_3d_123.jpg'), 'base');
  assert.equal(resolveModelTier(5), 'kaiju');
  assert.equal(resolveModelTier(3), 'apex');
  assert.equal(resolveModelTier(1), 'base');
});

test('Transform builders produce well-formed SVG transforms and honor facing direction', () => {
  const platy = getGotchiHeadAnchor('platygotchi');
  const dingo = getGotchiHeadAnchor('dingogotchi');
  const platyHair = buildCrownTransform(platy, { kind: 'hair', flipByFacing: true });
  const dingoHair = buildCrownTransform(dingo, { kind: 'hair', flipByFacing: true });
  assert.match(platyHair, /^translate\(164 83\) rotate\(-3\) scale\(-0\.84 0\.84\)$/);
  assert.match(dingoHair, /^translate\(261 82\) rotate\(2\) scale\(0\.68 0\.68\)$/);

  const visor = buildVisorTransform(getGotchiHeadAnchor('koalagotchi'));
  assert.match(visor, /^translate\(214 122\) rotate\(0\) scale\(0\.96 0\.923\)$/);
});

test('computeOverlayMotionStyle stays finite and clamps excessive values', () => {
  assert.equal(computeOverlayMotionStyle(0, 0, 0), 'translate3d(0.000%, 0.000%, 0) rotate(0.000deg)');
  assert.equal(
    computeOverlayMotionStyle(0.5, -0.5, 1.5),
    'translate3d(8.000%, -8.000%, 0) rotate(10.000deg)'
  );
  assert.equal(
    computeOverlayMotionStyle(Number.NaN, Number.POSITIVE_INFINITY, Number.NaN),
    'translate3d(0.000%, 0.000%, 0) rotate(0.000deg)'
  );
});
