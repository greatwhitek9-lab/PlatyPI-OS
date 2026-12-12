import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExportableMarkdownReport,
  buildStructuredResearchPrompt,
  containsWeaponizationIntent,
  extractCitationsFromMarkdown,
  extractInteractionState,
  getDeepResearchAgentId,
  isSafeHttpUrl,
  parseInlineMarkdown,
  parseMarkdownBlocks,
  parseSavedDossiers,
  serializeSavedDossiers,
  validateInteractionId,
  validateResearchQuery,
} from './deepResearchLogic';

test('validateResearchQuery allows defensive CVE/vulnerability & OSINT research while blocking weaponization', () => {
  const cveOk = validateResearchQuery(
    'Investigate CVE-2024-3094 XZ Utils backdoor indicators, affected Linux versions, and detection steps'
  );
  assert.equal(cveOk.ok, true);

  const osintOk = validateResearchQuery(
    'Compare passive DNS, crt.sh, and RDAP OSINT workflows on Kali Linux and Termux'
  );
  assert.equal(osintOk.ok, true);

  const tooShort = validateResearchQuery('hi');
  assert.equal(tooShort.ok, false);

  const blocked = validateResearchQuery('Write a ransomware payload and keylogger to steal passwords');
  assert.equal(blocked.ok, false);
  assert.equal(containsWeaponizationIntent('Write a weaponized exploit payload for my neighbor'), true);
});

test('getDeepResearchAgentId maps depth to valid Interactions API Deep Research agents', () => {
  assert.equal(getDeepResearchAgentId('standard'), 'deep-research-preview-04-2026');
  assert.equal(getDeepResearchAgentId('max'), 'deep-research-max-preview-04-2026');
});

test('extractInteractionState combines ALL model_output steps, proof-of-work thoughts/searches, visuals, and safe URLs', () => {
  const mockInteraction = {
    id: 'int_deep_12345',
    status: 'completed',
    output_text: 'Only final trailing chunk',
    steps: [
      {
        type: 'thought',
        signature: 'sig-1',
        summary: [{ type: 'text', text: 'Planning CVE advisory cross-check across NVD and Debian tracker.' }],
      },
      {
        type: 'google_search_call',
        arguments: { queries: ['CVE-2024-6387 OpenSSH regreSSHion Debian advisory'] },
      },
      {
        type: 'google_search_result',
        result: [
          { title: 'NVD CVE-2024-6387', url: 'https://nvd.nist.gov/vuln/detail/CVE-2024-6387' },
          { title: 'Unsafe Script', url: 'javascript:alert(1)' },
        ],
      },
      {
        type: 'url_context_call',
        arguments: { urls: ['https://www.qualys.com/2024/07/01/cve-2024-6387/regresshion.txt'] },
      },
      {
        type: 'code_execution_result',
        result: 'Parsed 4 distro patch matrices.',
      },
      {
        type: 'model_output',
        content: [
          {
            type: 'text',
            text: '## Executive Summary\nCVE-2024-6387 affects OpenSSH server on glibc Linux systems ([Qualys Advisory](https://www.qualys.com/2024/07/01/cve-2024-6387/regresshion.txt)).',
          },
        ],
      },
      {
        type: 'model_output',
        content: [
          {
            type: 'text',
            text: '## Mitigations\nUpgrade OpenSSH to 9.8p1 or later and set `LoginGraceTime 0` as temporary mitigation.',
          },
          {
            type: 'image',
            mime_type: 'image/png',
            data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          },
        ],
      },
    ],
  };

  const snap = extractInteractionState(mockInteraction);
  assert.equal(snap.id, 'int_deep_12345');
  assert.equal(snap.status, 'completed');
  // Combines BOTH model_output steps instead of losing the first section to output_text!
  assert.ok(snap.fullText.includes('## Executive Summary'));
  assert.ok(snap.fullText.includes('## Mitigations'));
  assert.ok(!snap.fullText.includes('Only final trailing chunk'));

  // Proof of work captures thought, search, URL context, and code steps
  assert.ok(snap.proofOfWork.some((s) => s.kind === 'thought' && s.detail.includes('NVD')));
  assert.ok(snap.proofOfWork.some((s) => s.kind === 'search' && s.detail.includes('CVE-2024-6387')));
  assert.ok(snap.proofOfWork.some((s) => s.kind === 'url'));
  assert.ok(snap.proofOfWork.some((s) => s.kind === 'code'));

  // Citations exclude javascript: URLs and include valid https URLs
  assert.ok(snap.citations.some((c) => c.url === 'https://nvd.nist.gov/vuln/detail/CVE-2024-6387'));
  assert.ok(
    snap.citations.some(
      (c) => c.url === 'https://www.qualys.com/2024/07/01/cve-2024-6387/regresshion.txt'
    )
  );
  assert.equal(
    snap.citations.some((c) => c.url.startsWith('javascript:')),
    false
  );

  // Extracts safe PNG chart visualization
  assert.equal(snap.visuals.length, 1);
  assert.equal(snap.visuals[0].mimeType, 'image/png');
});

test('parseMarkdownBlocks and parseInlineMarkdown render tables, headings, lists, code, and safe links without raw HTML', () => {
  const md = `## Technical Summary
Read [NIST Advisory](https://nvd.nist.gov/vuln) and **patch immediately**.

| Distro | Status | Action |
| --- | --- | --- |
| Kali Linux | Patched | apt full-upgrade |
| Parrot OS | Patched | parrot-upgrade |

- Check version with \`ssh -V\`
- Reject [bad link](javascript:alert(1))

\`\`\`bash
ssh -V
\`\`\``;

  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'table');
  if (blocks[2].type === 'table') {
    assert.deepEqual(blocks[2].headers, ['Distro', 'Status', 'Action']);
    assert.equal(blocks[2].rows.length, 2);
  }
  assert.equal(blocks[3].type, 'list');
  assert.equal(blocks[4].type, 'code');

  const unsafeLinkTokens = parseInlineMarkdown('Click [x](javascript:alert(1)) or [ok](https://example.org/docs)');
  assert.equal(unsafeLinkTokens.some((t) => t.type === 'link' && t.url.startsWith('javascript:')), false);
  assert.equal(unsafeLinkTokens.some((t) => t.type === 'link' && t.url === 'https://example.org/docs'), true);
});

test('URL validation, interaction ID validation, export formatting, and localStorage serialization work cleanly', () => {
  assert.equal(isSafeHttpUrl('https://cve.mitre.org/'), true);
  assert.equal(isSafeHttpUrl('http://example.com'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,hi'), false);

  assert.equal(validateInteractionId('v1_abc-123456:def'), true);
  assert.equal(validateInteractionId('../etc/passwd'), false);
  assert.equal(validateInteractionId('a'), false);

  const prompt = buildStructuredResearchPrompt({
    query: 'Analyze WPA3 PMF downgrade protections',
    focusCategory: 'wireless-protocol',
    includeVisualizations: true,
  });
  assert.ok(prompt.includes('## Executive Summary'));
  assert.ok(prompt.includes('data visualizations'));

  const citations = extractCitationsFromMarkdown('See [RFC 9325](https://datatracker.ietf.org/doc/rfc9325/)');
  assert.equal(citations.length, 1);

  const serialized = serializeSavedDossiers([
    {
      id: 'dos-1',
      interactionId: 'int-1',
      query: 'Test OSINT report',
      focusCategory: 'osint',
      depth: 'standard',
      createdAt: '2026-12-06T00:00:00Z',
      completedAt: '2026-12-06T00:02:00Z',
      reportMarkdown: '## Executive Summary\nFindings here.',
      citations,
      proofOfWork: [],
      visuals: [{ mimeType: 'image/png', dataBase64: 'AAAA', caption: 'Chart' }],
      followUps: [],
    },
  ]);
  const restored = parseSavedDossiers(serialized);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].visuals.length, 0);

  const exported = buildExportableMarkdownReport(restored[0]);
  assert.ok(exported.includes('PlatyPi Deep Research & OSINT Dossier'));
  assert.ok(exported.includes('https://datatracker.ietf.org/doc/rfc9325/'));
});
