import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceTrainingScenario,
  canStartTrainingSession,
  confirmOperatorOptIn,
  createInitialTrainingState,
  serializeTrainingAuditLog,
  startTrainingSession,
  submitOperatorAnswer,
  TRAINING_SCENARIOS,
  triggerImmediateStop,
} from './trainingArenaLogic';

test('training session blocks start until BOTH operators explicitly check consent and opt in', () => {
  let state = createInitialTrainingState('cooperative', 1234);
  assert.equal(canStartTrainingSession(state).allowed, false);

  // Only operator A opts in
  state = {
    ...state,
    operatorA: { ...state.operatorA, consentChecked: true },
  };
  state = confirmOperatorOptIn(state, 'operator-a');
  assert.equal(state.operatorA.optedIn, true);
  assert.equal(canStartTrainingSession(state).allowed, false);

  // Attempting to start still fails
  const blocked = startTrainingSession(state);
  assert.equal(blocked.status, 'consent');

  // Now operator B checks consent and opts in
  state = {
    ...state,
    operatorB: { ...state.operatorB, consentChecked: true },
  };
  state = confirmOperatorOptIn(state, 'operator-b');
  assert.equal(canStartTrainingSession(state).allowed, true);

  const started = startTrainingSession(state);
  assert.equal(started.status, 'active');
  assert.ok(started.logs.some((l) => l.level === 'consent'));
});

test('both operators can answer synthetic scenarios and advance cleanly to completion', () => {
  let state = createInitialTrainingState('competitive', 999);
  state = {
    ...state,
    operatorA: { ...state.operatorA, consentChecked: true },
    operatorB: { ...state.operatorB, consentChecked: true },
  };
  state = confirmOperatorOptIn(state, 'operator-a');
  state = confirmOperatorOptIn(state, 'operator-b');
  state = startTrainingSession(state);

  for (let i = 0; i < TRAINING_SCENARIOS.length; i++) {
    const scen = TRAINING_SCENARIOS[i];
    const correctOpt = scen.options.find((o) => o.isCorrect)!;
    const wrongOpt = scen.options.find((o) => !o.isCorrect)!;
    state = submitOperatorAnswer(state, 'operator-a', correctOpt.id);
    state = submitOperatorAnswer(state, 'operator-b', wrongOpt.id);
    state = advanceTrainingScenario(state);
  }

  assert.equal(state.status, 'completed');
  assert.equal(state.operatorA.correctCount, TRAINING_SCENARIOS.length);
  assert.ok(state.operatorA.score > state.operatorB.score);

  const auditJson = JSON.parse(serializeTrainingAuditLog(state));
  assert.equal(auditJson.schema, 'platypi.training-audit.v1');
  assert.ok(auditJson.logs.length >= TRAINING_SCENARIOS.length * 2);
});

test('triggerImmediateStop halts an active session immediately and resets mutual opt-ins', () => {
  let state = createInitialTrainingState('cooperative', 555);
  state = {
    ...state,
    operatorA: { ...state.operatorA, consentChecked: true },
    operatorB: { ...state.operatorB, consentChecked: true },
  };
  state = confirmOperatorOptIn(state, 'operator-a');
  state = confirmOperatorOptIn(state, 'operator-b');
  state = startTrainingSession(state);
  assert.equal(state.status, 'active');

  const stopped = triggerImmediateStop(state, 'Operator-Alpha');
  assert.equal(stopped.status, 'stopped');
  assert.equal(stopped.operatorA.optedIn, false);
  assert.equal(stopped.operatorB.optedIn, false);
  assert.equal(stopped.logs[0].level, 'stop');
});
