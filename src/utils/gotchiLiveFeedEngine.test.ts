import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendGotchiFeedEntry,
  buildLiveRunTranscript,
  completeGotchiLiveRun,
  createGotchiLiveRun,
  formatLivePayloadPreview,
  formatPlainEnglishStep,
  summarizeActiveRuns,
} from './gotchiLiveFeedEngine.ts';

describe('gotchiLiveFeedEngine', () => {
  it('formats plain English updates with gotchi, tool, action, and optional input', () => {
    assert.equal(
      formatPlainEnglishStep('Platygotchi', 'Host Radio', 'scanning 5 GHz & 6 GHz channels', 'bands=5ghz,6ghz'),
      'Platygotchi is scanning 5 GHz & 6 GHz channels on Host Radio using bands=5ghz,6ghz.'
    );
    assert.equal(
      formatPlainEnglishStep('Tassiegotchi', 'DNS Check', 'verifying records.'),
      'Tassiegotchi is verifying records on DNS Check.'
    );
  });

  it('redacts sensitive keys and bearer tokens and truncates oversized payloads', () => {
    const preview = formatLivePayloadPreview({
      target: 'example.com',
      apiKey: 'secret-1234',
      authorization: 'Bearer abc.def.ghi',
      note: 'Authorization: Bearer tok_987654',
    });
    assert.match(preview, /"apiKey": "\[REDACTED\]"/);
    assert.match(preview, /"authorization": "\[REDACTED\]"/);
    assert.match(preview, /Bearer \[REDACTED\]/);
    assert.doesNotMatch(preview, /secret-1234/);
    assert.doesNotMatch(preview, /tok_987654/);

    const huge = formatLivePayloadPreview('x'.repeat(900), 100);
    assert.match(huge, /\(\+800 chars truncated\)/);
  });

  it('tracks live run lifecycle from start through input, command, output, and summary', () => {
    const started = createGotchiLiveRun(
      {
        title: 'Multi-Adapter Fusion Sweep',
        mode: 'multi-tool',
        gotchiName: 'Platygotchi',
        toolName: 'Fusion Scanner',
        tools: ['Wi-Fi Radio', 'BLE Radio'],
        command: 'GET /api/live/fusion-scan',
        input: { bands: ['2.4ghz', '5ghz', '6ghz'] },
        progressTotal: 3,
      },
      '2026-12-27T15:00:00.000Z'
    );

    assert.equal(started.status, 'running');
    assert.equal(started.progressTotal, 3);
    assert.equal(started.entries.length, 3);
    assert.match(started.lastInput, /6ghz/);

    const stepped = appendGotchiFeedEntry(
      started,
      {
        kind: 'output',
        toolName: 'Wi-Fi Radio',
        summary: 'Received 2 access points across 5 GHz and 6 GHz.',
        payload: { count: 2, bandCounts: { '2.4ghz': 0, '5ghz': 1, '6ghz': 1 } },
        progressDone: 2,
      },
      '2026-12-27T15:00:01.250Z'
    );
    assert.equal(stepped.progressDone, 2);
    assert.match(stepped.lastOutput, /"6ghz": 1/);
    assert.equal(stepped.entries[stepped.entries.length - 1].elapsedMs, 1250);

    const finished = completeGotchiLiveRun(
      stepped,
      {
        status: 'completed',
        summary: 'Platygotchi finished fusing 2 live access points.',
        output: { ok: true, detections: 2 },
      },
      '2026-12-27T15:00:02.000Z'
    );
    assert.equal(finished.status, 'completed');
    assert.equal(finished.progressDone, 3);
    assert.ok(finished.completedAtIso);

    const transcript = buildLiveRunTranscript(finished);
    assert.match(transcript, /Multi-Adapter Fusion Sweep \[Multi-Tool\]/);
    assert.match(transcript, /\+1\.25s/);
    assert.match(transcript, /Platygotchi finished fusing 2 live access points\./);

    const summary = summarizeActiveRuns([started, finished]);
    assert.equal(summary.runningCount, 1);
    assert.equal(summary.totalCount, 2);
  });
});
