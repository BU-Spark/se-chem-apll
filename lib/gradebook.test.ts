import type { LessonSubmission, NodeAttempt } from '@prisma/client';
import Papa from 'papaparse';
import { workAttempt, workNode } from '@/test/mocks/work';
import { effectiveGradingMode, submissionPercentage, projectedGrade, gradebookCsv } from './gradebook';
import { gradeLabel } from '@/app/instructor/courses/[courseId]/gradebook/types';
jest.mock('@/lib/prisma', () => ({ prisma: {} }));
const node = workNode('n');
const other = workNode('other');
const attempt = (score: number, overrides = {}) => ({ ...workAttempt(node), score, ...overrides }) as NodeAttempt;
const receipt = (overrides = {}) =>
  ({
    id: 'r',
    progressId: 'p',
    idempotencyKey: 'key',
    passed: false,
    number: 1,
    submittedAt: new Date('2026-10-25'),
    penaltyPercent: 10,
    finalPercent: 36,
    rawPercent: 40,
    gradingStatus: 'GRADED',
    snapshot: { nodes: [{ attemptId: 'selected', score: 40 }] },
    ...overrides,
  }) as LessonSubmission;
const assignment = {
  id: 'a',
  dueDate: new Date('2026-10-26'),
  lateDeadline: new Date('2026-10-28'),
  lesson: { title: 'Atoms', lessonNodes: [node, other] },
};
it('inherits changes to course default unless an assignment overrides it', () => {
  expect(effectiveGradingMode('COMPLETION', null)).toBe('COMPLETION');
  expect(effectiveGradingMode('CORRECTNESS', null)).toBe('CORRECTNESS');
  expect(effectiveGradingMode('COMPLETION', 'CORRECTNESS')).toBe('CORRECTNESS');
});
it('credits completed failed checks and preserves stored penalty without changing receipts', () => {
  const submission = receipt();
  const original = JSON.stringify(submission);
  expect(submissionPercentage(submission, [], 'COMPLETION')).toBe(90);
  expect(submissionPercentage(submission, [], 'CORRECTNESS')).toBe(36);
  expect(JSON.stringify(submission)).toBe(original);
});
it('uses the best completed same-content quiz available at submission time', () => {
  const attempts = [
    attempt(40, { id: 'selected' }),
    attempt(90, { id: 'best' }),
    attempt(100, { id: 'draft', completedAt: null }),
    attempt(100, { id: 'old', contentKey: 'old' }),
    attempt(100, { id: 'later', completedAt: new Date('2026-10-26') }),
  ];
  expect(submissionPercentage(receipt(), attempts, 'CORRECTNESS')).toBe(81);
});
it('selects the best projected final grade for each mode with deterministic ties', () => {
  const older = receipt({ id: 'old', penaltyPercent: 0, snapshot: { nodes: [{ attemptId: 'missing', score: 20 }] } });
  const newer = receipt({
    id: 'new',
    number: 2,
    penaltyPercent: 10,
    snapshot: { nodes: [{ attemptId: 'missing', score: 100 }] },
  });
  expect(projectedGrade(assignment, [], [older, newer], 'COMPLETION', new Date()).submission?.id).toBe('old');
  expect(projectedGrade(assignment, [], [older, newer], 'CORRECTNESS', new Date()).submission?.id).toBe('new');
});
it('keeps missing work blank before close, then uses zero for unanswered correctness checks', () => {
  expect(projectedGrade(assignment, [], [], 'CORRECTNESS', assignment.lateDeadline).source).toBe('PENDING');
  expect(projectedGrade(assignment, [], [], 'CORRECTNESS', new Date('2026-10-29')).percent).toBe(0);
  expect(projectedGrade(assignment, [attempt(80)], [], 'CORRECTNESS', new Date('2026-10-29')).percent).toBe(40);
  expect(projectedGrade(assignment, [attempt(80)], [], 'COMPLETION', new Date('2026-10-29')).percent).toBe(50);
});
it('does not turn unfinished attempts into completion credit, but exhausted failures finish a node', () => {
  const draft = attempt(0, { completedAt: null });
  expect(projectedGrade(assignment, [draft], [], 'COMPLETION', new Date('2026-10-29')).percent).toBe(0);
  const failures = [1, 2, 3].map((i) => attempt(0, { id: String(i), isPassing: false }));
  expect(projectedGrade(assignment, failures, [], 'COMPLETION', new Date('2026-10-29')).percent).toBe(50);
});
it('represents submitted completion-only lessons as percentages', () => {
  const s = receipt({
    gradingStatus: 'COMPLETION_ONLY',
    snapshot: { nodes: [] },
    finalPercent: null,
    penaltyPercent: 0,
  });
  expect(submissionPercentage(s, [], 'CORRECTNESS')).toBe(100);
  expect(submissionPercentage(s, [], 'COMPLETION')).toBe(100);
});
it('exports the same rounded percentages as display and escapes untrusted cells', () => {
  const progress = {
    status: 'COMPLETED' as const,
    percentComplete: 100,
    best: null,
    percentage: 84.125,
    source: 'FALLBACK' as const,
  };
  const csv = gradebookCsv(
    [
      { id: 'a', title: '=SUM(1,2)' },
      { id: 'b', title: 'Missing' },
    ],
    [{ id: 's', name: ' =HYPERLINK("evil")', email: 'a@example.com', grades: { a: progress } }]
  );
  const values = Papa.parse<string[]>(csv.replace(/^\uFEFF/, ''), { skipEmptyLines: true }).data;
  expect(values[0][3]).toBe("'=SUM(1,2)");
  expect(values[1][1]).toBe('\' =HYPERLINK("evil")');
  expect(values[1].slice(3)).toEqual(['84.13', '']);
  expect(gradeLabel(progress)).toBe('84.13% · unsubmitted');
});
