import { evaluateWork } from './workState';
import { workNode, workAttempt } from '@/test/mocks/work';

it('reopens only stale work and blocks new dependent work until prerequisites are current', () => {
  const a = workNode('a');
  const b = workNode('b');
  const old = workAttempt(a);
  a.passingPercent = 90;
  const state = evaluateWork([a, b], [old, workAttempt(b)], true, [{ sourceId: 'a', targetId: 'b' }]);
  expect(state.states[0]).toMatchObject({ needsUpdatedWork: true, terminal: false, canStartQuiz: true });
  expect(state.states[1]).toMatchObject({ terminal: true, prerequisitesReady: false, canImprove: false });
  expect(state.ready).toBe(false);
});

it('allows one improvement after submission and exposes its existing unfinished attempt for resume', () => {
  const node = workNode('n');
  const first = workAttempt(node);
  expect(evaluateWork([node], [first], false).states[0].canImprove).toBe(false);
  expect(evaluateWork([node], [first], true).states[0].canImprove).toBe(true);
  const improvement = workAttempt(node, { id: 'improvement', purpose: 'IMPROVEMENT', completedAt: null });
  expect(evaluateWork([node], [first, improvement], true).states[0]).toMatchObject({
    canImprove: false,
    improvementAttemptId: 'improvement',
    terminal: true,
  });
});

it('requires only a quiz, applies two attempts and unlocks downstream work after either terminal outcome', () => {
  const quiz = workNode('quiz');
  quiz.node.nodeType = 'QUIZ_ONLY';
  const next = workNode('next');
  const failed = workAttempt(quiz, { isPassing: false });
  const evaluate = (second?: boolean) =>
    evaluateWork(
      [quiz, next],
      second === undefined ? [failed] : [failed, workAttempt(quiz, { id: 'second', isPassing: second })],
      false,
      [{ sourceId: quiz.id, targetId: next.id }]
    ).states;
  expect(evaluate()[0]).toMatchObject({
    tasks: [{ kind: 'QUIZ' }],
    canStartQuiz: true,
    terminal: false,
    needsCheckpoint: false,
  });
  expect(evaluate()[1].prerequisitesReady).toBe(false);
  for (const passed of [true, false]) {
    const [result, dependent] = evaluate(passed);
    expect(result).toMatchObject({ outcome: passed ? 'COMPLETED' : 'INCOMPLETE', canStartQuiz: false, terminal: true });
    expect(dependent.prerequisitesReady).toBe(true);
  }
});

it.each(['QUIZ_ONLY', 'STANDARD'] as const)('preserves %s work when the limit changes', (nodeType) => {
  const node = workNode('quiz', 'Quiz', false);
  node.node.nodeType = nodeType;
  node.allowedAttempts = 1;
  const failed = workAttempt(node, { isPassing: false });
  const state = (attempts = [failed]) => evaluateWork([node], attempts, true).states[0];
  expect(state()).toMatchObject({ outcome: 'INCOMPLETE', canStartQuiz: false, canImprove: true });
  node.allowedAttempts = 4;
  const failures = [failed, ...['2', '3'].map((id) => workAttempt(node, { id, isPassing: false }))];
  expect(state(failures)).toMatchObject({ outcome: null, canStartQuiz: true, needsUpdatedWork: false });
  expect(
    state([...failures, workAttempt(node, { id: 'extra', purpose: 'IMPROVEMENT', isPassing: false })]).canStartQuiz
  ).toBe(true);
  expect(state([...failures, workAttempt(node, { id: '4', isPassing: false })]).outcome).toBe('INCOMPLETE');
  expect(state([failed, workAttempt(node, { id: 'pass' })])).toMatchObject({
    outcome: 'COMPLETED',
    canStartQuiz: false,
  });
  node.allowedAttempts = 2;
  expect(state(failures).outcome).toBe('INCOMPLETE');
});
