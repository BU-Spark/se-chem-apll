import type { NodeAttempt, LessonSubmission } from '@prisma/client';
import { workNode, workAttempt } from '@/test/mocks/work';
import { assignmentAnalytics, deadlineScore, type AnalyticsAssignment } from './courseAnalytics';
const node = workNode('n');
const second = workNode('second');
const due = new Date('2026-10-25T00:00:00Z');
const assignment: AnalyticsAssignment = {
  id: 'a',
  dueDate: due,
  lateDeadline: new Date('2026-10-26T00:00:00Z'),
  lesson: { title: 'Atoms', lessonNodes: [node, second] },
};
const attempt = (score: number, extra = {}) => ({ ...workAttempt(node), score, ...extra }) as NodeAttempt;
it('averages best scores per student and counts starts separately from completions', () => {
  const results = assignmentAnalytics(
    assignment,
    ['s1', 's2', 's3'],
    [
      {
        studentId: 's1',
        submissions: [],
        attempts: [
          attempt(40, { id: 'low', isPassing: false }),
          attempt(90),
          attempt(0, { id: 'draft', completedAt: null }),
        ],
      },
      { studentId: 's2', submissions: [], attempts: [attempt(50, { isPassing: false })] },
    ],
    due
  );
  expect(results.nodes[0]).toMatchObject({
    averageScore: 70,
    passed: 1,
    failed: 1,
    attemptsStarted: 4,
    attemptsCompleted: 3,
    students: 3,
    unattempted: 1,
  });
  expect(results.lesson.completed).toBe(0);
  expect(results.nodes[0].completed).toBe(1);
});
it('keeps unattempted work neutral until due and fallback unavailable until closing', () => {
  expect(assignmentAnalytics(assignment, ['s'], [], due).lesson.overdue).toBe(0);
  expect(assignmentAnalytics(assignment, ['s'], [], new Date(due.getTime() + 1)).lesson.overdue).toBe(1);
  expect(deadlineScore(assignment, [], assignment.lateDeadline!)).toBeNull();
  expect(deadlineScore(assignment, [attempt(80)], new Date('2026-10-27'))).toBe(40);
  expect(deadlineScore(assignment, [], new Date('2026-10-27'))).toBe(0);
});
it('excludes stale content and post-deadline attempts from fallback scoring', () => {
  expect(
    deadlineScore(
      assignment,
      [attempt(100, { contentKey: 'old' }), attempt(90, { completedAt: new Date('2026-10-27') })],
      new Date('2026-10-28')
    )
  ).toBe(0);
});
it('counts submitted current work separately from historical submissions', () => {
  const attempts = [attempt(90), { ...workAttempt(second), score: 80 } as NodeAttempt];
  const submission = { snapshot: { attemptIds: attempts.map((a) => a.id) } } as unknown as LessonSubmission;
  expect(
    assignmentAnalytics(assignment, ['s'], [{ studentId: 's', attempts, submissions: [submission] }], due).lesson
      .completionRate
  ).toBe(100);
  expect(
    assignmentAnalytics(
      assignment,
      ['s'],
      [
        {
          studentId: 's',
          attempts,
          submissions: [{ snapshot: { attemptIds: ['old'] } } as unknown as LessonSubmission],
        },
      ],
      due
    ).lesson.completed
  ).toBe(0);
});
it('returns null percentages for an empty roster', () => {
  expect(assignmentAnalytics(assignment, [], [], due).lesson).toMatchObject({
    completionRate: null,
    averageScore: null,
    students: 0,
  });
});
