import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_SIX_GOTCHI_IDS,
  buildCompanionInteractionPayload,
  buildCompanionSystemInstruction,
  DEFAULT_INTERACTION_MODEL,
  extractAllModelOutputText,
  GOTCHI_SUMMARY_CATALOG,
  INTERACTION_MODEL_CATALOG,
  normalizeGotchiCompanionId,
  resolveInteractionModelId,
} from './geminiInteractionsLogic.ts';

test('includes all 7 Aussie cyber Gotchis with tech tools, firmware, software, and how-to playbooks', () => {
  assert.deepEqual(ALL_SIX_GOTCHI_IDS, [
    'platygotchi',
    'koalagotchi',
    'gatorgotchi',
    'dingogotchi',
    'echidnagotchi',
    'wombatgotchi',
    'tassiegotchi',
    'cassogotchi',
    'netgotchi',
  ]);
  for (const id of ALL_SIX_GOTCHI_IDS) {
    const info = GOTCHI_SUMMARY_CATALOG[id];
    assert.ok(info.name.length > 0);
    assert.ok(info.specialties.length > 0);
    assert.ok(info.hardwareTools.length >= 3, `${id} should list hardware tools`);
    assert.ok(info.firmware.length >= 2, `${id} should list firmware`);
    assert.ok(info.software.length >= 3, `${id} should list software`);
    assert.ok(info.howToUsePlaybook.includes('Step 1'), `${id} should include step-by-step usage`);

    const sys = buildCompanionSystemInstruction(id);
    assert.ok(sys.includes('HARDWARE & TECH TOOLS YOU MASTER'));
    assert.ok(sys.includes('FIRMWARE & PLATFORMS YOU KNOW'));
    assert.ok(sys.includes('SOFTWARE & CLI/UI STACK YOU USE'));
    assert.ok(sys.includes('HOW TO GUIDE THE OPERATOR'));
    assert.equal(normalizeGotchiCompanionId(id.toUpperCase()), id);
  }
  assert.equal(normalizeGotchiCompanionId('unknown-pet'), 'platygotchi');
});

test('resolveInteractionModelId defaults to lowest-cost gemini-3.5-flash-lite and rejects deprecated models', () => {
  assert.equal(DEFAULT_INTERACTION_MODEL, 'gemini-3.5-flash-lite');
  assert.deepEqual(resolveInteractionModelId(undefined), {
    ok: true,
    model: 'gemini-3.5-flash-lite',
  });
  assert.deepEqual(resolveInteractionModelId('gemini-4-hydrogen'), {
    ok: true,
    model: 'gemini-4-hydrogen',
  });
  assert.deepEqual(resolveInteractionModelId('gemini-3.5-flash-lite'), {
    ok: true,
    model: 'gemini-3.5-flash-lite',
  });
  assert.equal(INTERACTION_MODEL_CATALOG['gemini-3.5-flash-lite'].requiresPaidKey, false);
  assert.equal(INTERACTION_MODEL_CATALOG['gemini-4-hydrogen'].requiresPaidKey, false);
  assert.equal(INTERACTION_MODEL_CATALOG['gemini-4-neon'].requiresPaidKey, true);

  const rejected = resolveInteractionModelId('gemini-1.5-flash');
  assert.equal(rejected.ok, false);
});

test('buildCompanionInteractionPayload applies minimal thinking on flash-lite by default and enforces model-safe thinking_level', () => {
  const lowCost = buildCompanionInteractionPayload({
    model: 'gemini-3.5-flash-lite',
    companionId: 'platygotchi',
    systemInstruction: 'You are Platygotchi.',
    input: 'Give me a tshark Wi-Fi beacon filter.',
    maxOutputTokens: 650,
  });
  assert.equal(lowCost.model, 'gemini-3.5-flash-lite');
  assert.deepEqual(lowCost.generation_config, {
    thinking_level: 'minimal',
    max_output_tokens: 650,
  });

  const payload = buildCompanionInteractionPayload({
    model: 'gemini-4-hydrogen',
    companionId: 'wombatgotchi',
    systemInstruction: 'You are Wombatgotchi.',
    input: 'Inspect this ELF header safely.',
    previousInteractionId: 'int_abc12345',
    thinkingLevel: 'xhigh',
  });

  assert.equal(payload.model, 'gemini-4-hydrogen');
  assert.equal(payload.previous_interaction_id, 'int_abc12345');
  assert.deepEqual(payload.generation_config, { thinking_level: 'xhigh' });

  // Unsupported minimal thinking_level on gemini-4-hydrogen must be omitted to avoid 400
  const omittedInvalidThinking = buildCompanionInteractionPayload({
    model: 'gemini-4-hydrogen',
    companionId: 'dingogotchi',
    systemInstruction: 'You are Dingogotchi.',
    input: 'Explain RDAP fields.',
    thinkingLevel: 'minimal',
  });
  assert.equal(omittedInvalidThinking.generation_config, undefined);
});

test('extractAllModelOutputText combines text across multiple model_output steps', () => {
  const full = extractAllModelOutputText({
    output_text: 'Part 2',
    steps: [
      { type: 'user_input', content: [{ type: 'text', text: 'hi' }] },
      { type: 'model_output', content: [{ type: 'text', text: 'Part 1 ' }] },
      { type: 'model_output', content: [{ type: 'text', text: 'Part 2' }] },
    ],
  });
  assert.equal(full, 'Part 1 Part 2');
});
