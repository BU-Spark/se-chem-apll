import type { NodeAttempt, LessonSubmission } from '@prisma/client';
import { type WorkNode } from './submissions/content';
import { currentAttempts, evaluateWork } from './submissions/workState';

export type AnalyticsProgress = {
  studentId: string;
  attempts: NodeAttempt[];
  submissions: LessonSubmission[];
};
export type AnalyticsAssignment = {
  id: string;
  dueDate: Date | null;
  lateDeadline: Date | null;
  lesson: { title: string; lessonNodes: WorkNode[] };
};
export type MetricRow = {
  id: string;
  title: string;
  students: number;
  completed: number;
  completionRate: number | null;
  averageScore: number | null;
  passed: number;
  failed: number;
  unattempted: number;
  unfinished: number;
  overdue: number;
  attemptsStarted: number;
  attemptsCompleted: number;
};
export function bestQuiz(attempts: NodeAttempt[]) {
  return attempts
    .filter((a) => a.kind === 'QUIZ' && a.completedAt && a.score !== null)
    .sort((a, b) => b.score! - a.score! || a.id.localeCompare(b.id))[0];
}
export function deadlineScore(assignment: AnalyticsAssignment, attempts: NodeAttempt[], now: Date) {
  const deadline = assignment.lateDeadline ?? assignment.dueDate;
  if (!deadline || now <= deadline) return null;
  const current = currentAttempts(assignment.lesson.lessonNodes, attempts).filter(
    (a) => a.completedAt && a.completedAt <= deadline
  );
  const scores = assignment.lesson.lessonNodes
    .filter((n) => n.node.quizQuestions.length)
    .map((n) => bestQuiz(current.filter((a) => a.lessonNodeId === n.id))?.score ?? 0);
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
}
export function assignmentAnalytics(
  assignment: AnalyticsAssignment,
  studentIds: string[],
  progress: AnalyticsProgress[],
  now: Date
) {
  const nodes = assignment.lesson.lessonNodes;
  const records = new Map(progress.map((p) => [p.studentId, p]));
  const make = (id: string, title: string): MetricRow => ({
    id,
    title,
    students: studentIds.length,
    completed: 0,
    completionRate: null,
    averageScore: null,
    passed: 0,
    failed: 0,
    unattempted: 0,
    unfinished: 0,
    overdue: 0,
    attemptsStarted: 0,
    attemptsCompleted: 0,
  });
  const lesson = make(assignment.id, assignment.lesson.title);
  const rows = nodes.map((n) => make(n.id, n.node.title));
  const scores = rows.map(() => [] as number[]);
  const lessonScores: number[] = [];
  for (const studentId of studentIds) {
    const p = records.get(studentId);
    const attempts = currentAttempts(nodes, p?.attempts ?? []);
    const work = evaluateWork(nodes, attempts, !!p?.submissions.length);
    // A current submission must contain exactly the selected current-content task attempts.
    const currentIds = new Set(attempts.filter((a) => a.completedAt).map((a) => a.id));
    const submitted =
      p?.submissions.some((s) => {
        const snapshot = s.snapshot as { attemptIds?: string[] };
        const ids = snapshot.attemptIds ?? [];
        return ids.length > 0 && ids.every((id) => currentIds.has(id));
      }) ?? false;
    if (submitted) lesson.completed++;
    if (!attempts.length) lesson.unattempted++;
    else if (!submitted) lesson.unfinished++;
    if (!submitted && assignment.dueDate && now > assignment.dueDate) lesson.overdue++;
    const studentScores: number[] = [];
    let allPassed = true;
    let hasQuiz = false;
    rows.forEach((row, i) => {
      const mine = attempts.filter((a) => a.lessonNodeId === row.id);
      const best = bestQuiz(mine);
      row.attemptsStarted += mine.length;
      row.attemptsCompleted += mine.filter((a) => a.completedAt).length;
      if (work.states[i].terminal) row.completed++;
      if (!mine.length) row.unattempted++;
      else if (!work.states[i].terminal) row.unfinished++;
      if (!work.states[i].terminal && assignment.dueDate && now > assignment.dueDate) row.overdue++;
      if (nodes[i].node.quizQuestions.length) {
        hasQuiz = true;
        if (best) {
          scores[i].push(best.score!);
          studentScores.push(best.score!);
          if (best.isPassing) row.passed++;
          else row.failed++;
        }
        if (!best?.isPassing) allPassed = false;
      }
    });
    if (studentScores.length) {
      lessonScores.push(studentScores.reduce((a, b) => a + b, 0) / studentScores.length);
      if (hasQuiz && allPassed) lesson.passed++;
      else if (
        rows.some(
          (r, i) =>
            bestQuiz(attempts.filter((a) => a.lessonNodeId === r.id))?.isPassing === false &&
            nodes[i].node.quizQuestions.length
        )
      )
        lesson.failed++;
    }
    lesson.attemptsStarted += attempts.length;
    lesson.attemptsCompleted += attempts.filter((a) => a.completedAt).length;
  }
  [lesson, ...rows].forEach((row, i) => {
    const values = i === 0 ? lessonScores : scores[i - 1];
    row.averageScore = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    row.completionRate = row.students ? (row.completed / row.students) * 100 : null;
  });
  return { lesson, nodes: rows };
}
