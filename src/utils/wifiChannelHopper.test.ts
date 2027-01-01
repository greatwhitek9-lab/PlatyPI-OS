import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceHopSequence,
  CHANNEL_HOP_PRESETS,
  channelToFrequencyMhz,
  getChannelsForBand,
  inferBandFromFrequencyMhz,
  isValidChannelForBand,
  makeChannelTarget,
  resolveHopSequence,
  validateChannelTuneInput,
} from './wifiChannelHopper.ts';

test('channelToFrequencyMhz resolves 2.4 GHz, 5 GHz, and 6 GHz without Ch 5 collision', () => {
  // Channel 5 exists on BOTH 2.4 GHz (2432 MHz) and 6 GHz PSC (5975 MHz)
  assert.equal(channelToFrequencyMhz(5, '2.4'), 2432);
  assert.equal(channelToFrequencyMhz(5, '6'), 5975);

  assert.equal(channelToFrequencyMhz(1, '2.4'), 2412);
  assert.equal(channelToFrequencyMhz(6, '2.4'), 2437);
  assert.equal(channelToFrequencyMhz(14, '2.4'), 2484);

  assert.equal(channelToFrequencyMhz(36, '5'), 5180);
  assert.equal(channelToFrequencyMhz(149, '5'), 5745);

  assert.equal(channelToFrequencyMhz(37, '6'), 6135);
  assert.equal(channelToFrequencyMhz(181, '6'), 6855);

  // Invalid channel for band returns null
  assert.equal(channelToFrequencyMhz(36, '2.4'), null);
  assert.equal(channelToFrequencyMhz(6, '5'), null);
  assert.equal(channelToFrequencyMhz(6, '6'), null);
});

test('inferBandFromFrequencyMhz classifies standard frequencies cleanly', () => {
  assert.equal(inferBandFromFrequencyMhz(2437), '2.4');
  assert.equal(inferBandFromFrequencyMhz(5180), '5');
  assert.equal(inferBandFromFrequencyMhz(5975), '6');
  assert.equal(inferBandFromFrequencyMhz(900), null);
});

test('isValidChannelForBand and getChannelsForBand match IEEE channel tables', () => {
  assert.equal(isValidChannelForBand(11, '2.4'), true);
  assert.equal(isValidChannelForBand(15, '2.4'), false);
  assert.equal(isValidChannelForBand(165, '5'), true);
  assert.equal(isValidChannelForBand(21, '6'), true);
  assert.equal(isValidChannelForBand(22, '6'), false);

  assert.ok(getChannelsForBand('2.4').includes(11));
  assert.ok(getChannelsForBand('5').includes(149));
  assert.ok(getChannelsForBand('6').includes(37));
});

test('resolveHopSequence and advanceHopSequence cycle through presets cleanly', () => {
  const locked = resolveHopSequence('locked', 149, '5');
  assert.equal(locked.length, 1);
  assert.equal(locked[0].channel, 149);
  assert.equal(locked[0].band, '5');
  assert.equal(locked[0].frequencyMhz, 5745);

  const tri = resolveHopSequence('triband');
  assert.ok(tri.some((t) => t.band === '2.4'));
  assert.ok(tri.some((t) => t.band === '5'));
  assert.ok(tri.some((t) => t.band === '6'));

  const step1 = advanceHopSequence(tri, 0);
  assert.equal(step1.nextIndex, 1);
  assert.equal(step1.target.channel, tri[1].channel);

  const wrap = advanceHopSequence(tri, tri.length - 1);
  assert.equal(wrap.nextIndex, 0);
  assert.equal(wrap.target.channel, tri[0].channel);

  assert.ok(CHANNEL_HOP_PRESETS.length >= 6);
});

test('validateChannelTuneInput guards against injection and out-of-band channels', () => {
  const ok6 = validateChannelTuneInput({ interfaceId: 'wlan1', channel: 5, band: '6' });
  assert.equal(ok6.ok, true);
  if (ok6.ok) {
    assert.equal(ok6.frequencyMhz, 5975);
    assert.equal(ok6.band, '6');
  }

  const badFlag = validateChannelTuneInput({ interfaceId: '-wlan1', channel: 6, band: '2.4' });
  assert.equal(badFlag.ok, false);

  const badChannel = validateChannelTuneInput({ interfaceId: 'wlan1', channel: 999, band: '5' });
  assert.equal(badChannel.ok, false);

  const badTarget = makeChannelTarget(999, '2.4');
  assert.equal(badTarget.channel, 6);
  assert.equal(badTarget.frequencyMhz, 2437);
});
