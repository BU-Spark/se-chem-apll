import type { GradingMode, LessonSubmission, NodeAttempt } from '@prisma/client';
import { prisma } from './prisma';
import { contentScope, type Principal } from './auth/policy';
import { workNodeInclude } from './submissions/content';
import { currentAttempts, evaluateWork } from './submissions/workState';
import { deadlineScore, type AnalyticsAssignment } from './courseAnalytics';
import type { GradeRow, Submission } from '@/app/instructor/courses/[courseId]/gradebook/types';

export function effectiveGradingMode(course: GradingMode, override?: GradingMode | null): GradingMode {
  return override ?? course;
}
/** Project recorded work without changing immutable receipts or trusting current content for historical grades. */
export function submissionPercentage(submission: LessonSubmission, attempts: NodeAttempt[], mode: GradingMode) {
  if (mode === 'COMPLETION') return 100 * (1 - submission.penaltyPercent / 100);
  const snapshot = submission.snapshot as { nodes?: { attemptId: string; score: number }[] };
  if (!snapshot.nodes?.length)
    return submission.gradingStatus === 'COMPLETION_ONLY'
      ? 100 * (1 - submission.penaltyPercent / 100)
      : submission.finalPercent;
  const scores = snapshot.nodes.map((n) => {
    const selected = attempts.find((a) => a.id === n.attemptId);
    if (!selected) return n.score;
    return Math.max(
      n.score,
      ...attempts
        .filter(
          (a) =>
            a.lessonNodeId === selected.lessonNodeId &&
            a.contentKey === selected.contentKey &&
            a.kind === 'QUIZ' &&
            a.completedAt &&
            a.completedAt <= submission.submittedAt &&
            a.score !== null
        )
        .map((a) => a.score!)
    );
  });
  return (scores.reduce((a, b) => a + b, 0) / scores.length) * (1 - submission.penaltyPercent / 100);
}
export function projectedGrade(
  assignment: AnalyticsAssignment,
  attempts: NodeAttempt[],
  submissions: LessonSubmission[],
  mode: GradingMode,
  now: Date
) {
  const ranked = submissions
    .map((s) => ({ submission: s, percent: submissionPercentage(s, attempts, mode) }))
    .sort(
      (a, b) =>
        (b.percent ?? -1) - (a.percent ?? -1) ||
        a.submission.submittedAt.getTime() - b.submission.submittedAt.getTime() ||
        a.submission.number - b.submission.number
    );
  if (ranked.length)
    return { percent: ranked[0].percent, source: 'SUBMISSION' as const, submission: ranked[0].submission };
  const deadline = assignment.lateDeadline ?? assignment.dueDate;
  if (!deadline || now <= deadline) return { percent: null, source: 'PENDING' as const, submission: null };
  const eligible = attempts.filter((a) => a.completedAt && a.completedAt <= deadline);
  const nodes = assignment.lesson.lessonNodes;
  const percent =
    mode === 'CORRECTNESS'
      ? deadlineScore(assignment, eligible, now)
      : nodes.length
        ? (evaluateWork(nodes, currentAttempts(nodes, eligible), false).states.filter((s) => s.terminal).length /
            nodes.length) *
          100
        : null;
  return { percent, source: 'FALLBACK' as const, submission: null };
}

export async function loadGradebook(user: Principal, courseId: string, now = new Date()) {
  const course = await prisma.course.findFirst({
    where: { id: courseId, ...contentScope(user) },
    select: {
      id: true,
      title: true,
      code: true,
      section: true,
      gradingMode: true,
      enrollments: {
        where: { role: 'STUDENT' },
        select: { student: { select: { id: true, name: true, email: true } } },
        orderBy: { studentId: 'asc' },
      },
      courseLessons: {
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          gradingMode: true,
          dueDate: true,
          lateDeadline: true,
          lesson: { select: { title: true, lessonNodes: { include: workNodeInclude } } },
        },
      },
    },
  });
  if (!course) return null;
  const lessons = course.courseLessons.map((a) => ({
    id: a.id,
    title: a.lesson.title || 'Untitled lesson',
    gradingMode: effectiveGradingMode(course.gradingMode ?? 'CORRECTNESS', a.gradingMode),
  }));
  const progress =
    course.enrollments.length && lessons.length
      ? await prisma.courseLessonProgress.findMany({
          where: {
            studentId: { in: course.enrollments.map((e) => e.student.id) },
            courseLessonId: { in: lessons.map((l) => l.id) },
          },
          select: {
            studentId: true,
            courseLessonId: true,
            status: true,
            percentComplete: true,
            attempts: true,
            submissions: true,
          },
        })
      : [];
  const records = new Map(progress.map((p) => [`${p.studentId}:${p.courseLessonId}`, p]));
  const rows: GradeRow[] = course.enrollments.map(({ student }) => ({
    id: student.id,
    name: student.name?.trim() || student.email,
    email: student.email,
    grades: Object.fromEntries(
      course.courseLessons.map((a, index) => {
        const p = records.get(`${student.id}:${a.id}`);
        const grade = projectedGrade(a, p?.attempts ?? [], p?.submissions ?? [], lessons[index].gradingMode, now);
        return [
          a.id,
          {
            status: p?.status ?? 'NOT_STARTED',
            percentComplete: p?.percentComplete ?? 0,
            best: grade.submission ? (JSON.parse(JSON.stringify(grade.submission)) as Submission) : null,
            percentage: grade.percent,
            source: grade.source,
            overdue: !p?.submissions.length && !!a.dueDate && now > a.dueDate,
          },
        ];
      })
    ),
  }));
  return { course, lessons, rows };
}

// Keep numeric grades numeric in CSV. Pending and non-gradable results are empty, never fabricated zeros.
export function gradebookCsv(lessons: { id: string; title: string }[], rows: GradeRow[]) {
  const cell = (value: string) => {
    const safe = /^[\s]*[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const records = [
    ['Student ID', 'Name', 'Email', ...lessons.map((l) => l.title)],
    ...rows.map((r) => [
      r.id,
      r.name,
      r.email,
      ...lessons.map((l) => {
        const value = r.grades[l.id]?.percentage;
        return value == null ? '' : String(Number(value.toFixed(2)));
      }),
    ]),
  ];
  return '\uFEFF' + records.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
