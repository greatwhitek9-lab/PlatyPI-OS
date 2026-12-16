import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CC1101_BANDS,
  buildRfExportArtifacts,
  buildRfInspectionCaptureRecord,
  filterRfCapturedPackets,
  frequencyToBinIndex,
  generateReceiveOnlyRfBatch,
  generateWaterfallSpectrumRow,
  nrf24ChannelToMhz,
} from './nrfSubGhzInspectorLogic.ts';

test('nrf24ChannelToMhz clamps to valid 2400-2525 MHz ISM range', () => {
  assert.equal(nrf24ChannelToMhz(0), 2400);
  assert.equal(nrf24ChannelToMhz(76), 2476);
  assert.equal(nrf24ChannelToMhz(125), 2525);
  assert.equal(nrf24ChannelToMhz(-10), 2400);
  assert.equal(nrf24ChannelToMhz(999), 2525);
});

test('generateWaterfallSpectrumRow places measurable carrier peak at the packet frequency bin', () => {
  const packets = generateReceiveOnlyRfBatch({
    radioMode: 'cc1101',
    cc1101Band: '433',
    tick: 1,
    startSeq: 1,
    count: 2,
    nowMs: 1700000000000,
  });
  const row = generateWaterfallSpectrumRow({
    radioMode: 'cc1101',
    cc1101Band: '433',
    activePackets: packets,
    tick: 1,
    binCount: 64,
  });

  assert.equal(row.length, 64);
  const spec = CC1101_BANDS['433'];
  const firstBin = frequencyToBinIndex(packets[0].frequencyMhz, spec.startMhz, spec.endMhz, 64);
  assert.ok(
    row[firstBin] > -80,
    `Expected strong carrier peak at bin ${firstBin}, got ${row[firstBin]} dBm`
  );
});

test('filterRfCapturedPackets filters accurately by radio, min RSSI, CRC validity, and text query', () => {
  const nrf = generateReceiveOnlyRfBatch({
    radioMode: 'nrf24',
    cc1101Band: '433',
    tick: 2,
    startSeq: 1,
    count: 4,
  });
  const cc = generateReceiveOnlyRfBatch({
    radioMode: 'cc1101',
    cc1101Band: '433',
    tick: 2,
    startSeq: 5,
    count: 4,
  });
  const all = [...nrf, ...cc];

  const onlyCc = filterRfCapturedPackets(all, {
    radio: 'cc1101',
    minRssiDbm: -100,
    crcValidOnly: false,
    query: '',
  });
  assert.equal(onlyCc.length, 4);
  assert.ok(onlyCc.every((p) => p.radio === 'cc1101'));

  const highRssiCrc = filterRfCapturedPackets(all, {
    radio: 'all',
    minRssiDbm: -60,
    crcValidOnly: true,
    query: '',
  });
  assert.ok(highRssiCrc.every((p) => p.rssiDbm >= -60 && p.crcValid));

  const queryFiltered = filterRfCapturedPackets(all, {
    radio: 'all',
    minRssiDbm: -100,
    crcValidOnly: false,
    query: '0xD391',
  });
  assert.ok(queryFiltered.length >= 1);
  assert.ok(queryFiltered.every((p) => p.addressOrSyncHex.includes('0xD391')));
});

test('buildRfExportArtifacts outputs only checked safe formats and buildRfInspectionCaptureRecord creates valid /captures entry', () => {
  const packets = generateReceiveOnlyRfBatch({
    radioMode: 'nrf24',
    cc1101Band: '433',
    tick: 3,
    startSeq: 1,
    count: 3,
  });

  const criteria = { radio: 'nrf24' as const, minRssiDbm: -95, crcValidOnly: false, query: '' };
  const exports = buildRfExportArtifacts(
    packets,
    { wiresharkFilter: true, jsonLog: true, csvTable: true, studyReport: true },
    criteria
  );
  assert.equal(exports.length, 4);
  assert.ok(exports.some((e) => e.filename.endsWith('.txt') && e.content.includes('tshark')));
  assert.ok(exports.some((e) => e.filename.endsWith('.json') && e.content.includes('platypi.rf.inspection.v1')));
  assert.ok(exports.some((e) => e.filename.endsWith('.csv') && e.content.includes('frequency_mhz')));
  assert.ok(exports.some((e) => e.filename.endsWith('.md') && e.content.includes('Receive-Only')));

  const record = buildRfInspectionCaptureRecord({
    radioMode: 'cc1101',
    cc1101Band: '433',
    packets: generateReceiveOnlyRfBatch({ radioMode: 'cc1101', cc1101Band: '433', tick: 1, startSeq: 1, count: 2 }),
  });
  assert.equal(record.folder, '/captures/subghz-cc1101');
  assert.equal(record.protocol, 'Sub-GHz');
  assert.ok(record.filename.endsWith('.pcap'));
});
