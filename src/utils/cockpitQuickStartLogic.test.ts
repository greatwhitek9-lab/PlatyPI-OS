import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultQuickStartState,
  getQuickStartProgress,
  loadQuickStartState,
  markQuickStartStepDone,
  normalizeQuickStartState,
  saveQuickStartState,
  toggleQuickStartStep,
} from './cockpitQuickStartLogic.ts';

test('normalizeQuickStartState deduplicates and drops invalid step IDs', () => {
  const state = normalizeQuickStartState({
    dismissed: true,
    completedStepIds: ['pi5-touch', 'invalid-step', 'pi5-touch', 'token-store'],
  });
  assert.equal(state.dismissed, true);
  assert.deepEqual(state.completedStepIds, ['pi5-touch', 'token-store']);
});

test('markQuickStartStepDone and toggleQuickStartStep track progress accurately', () => {
  let state = createDefaultQuickStartState();
  assert.deepEqual(getQuickStartProgress(state), {
    completed: 0,
    total: 4,
    percent: 0,
    allComplete: false,
  });

  state = markQuickStartStepDone(state, 'pi5-touch');
  state = markQuickStartStepDone(state, 'pi5-touch');
  assert.deepEqual(state.completedStepIds, ['pi5-touch']);
  assert.equal(getQuickStartProgress(state).percent, 25);

  state = toggleQuickStartStep(state, 'pi5-touch');
  assert.deepEqual(state.completedStepIds, []);

  for (const id of ['pi5-touch', 'drivers-check', 'token-store', 'guide-wiki'] as const) {
    state = markQuickStartStepDone(state, id);
  }
  assert.deepEqual(getQuickStartProgress(state), {
    completed: 4,
    total: 4,
    percent: 100,
    allComplete: true,
  });
});

test('loadQuickStartState and saveQuickStartState round-trip and swallow storage errors', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  saveQuickStartState({ dismissed: false, completedStepIds: ['drivers-check'] }, mockStorage);
  assert.deepEqual(loadQuickStartState(mockStorage), {
    dismissed: false,
    completedStepIds: ['drivers-check'],
  });

  const throwingStorage = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  assert.deepEqual(loadQuickStartState(throwingStorage), createDefaultQuickStartState());
  assert.doesNotThrow(() =>
    saveQuickStartState({ dismissed: true, completedStepIds: [] }, throwingStorage)
  );
});
