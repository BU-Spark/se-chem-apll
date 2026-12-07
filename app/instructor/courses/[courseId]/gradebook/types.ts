export type Submission = {
  id: string;
  number: number;
  submittedAt: string;
  rawPercent: number | null;
  penaltyPercent: number;
  finalPercent: number | null;
  passed: boolean;
  gradingStatus: 'GRADED' | 'COMPLETION_ONLY';
  snapshot: {
    fictional?: boolean;
    lessonTitle: string;
    hoursLate: number;
    policy: {
      dueDate: string | null;
      lateDeadline: string | null;
      latePenaltyType: 'NONE' | 'FIXED' | 'HOURLY' | 'DAILY';
      latePenaltyPercent: number;
    };
    nodes: { title: string; attemptId: string; score: number; passingPercent: number }[];
    attemptIds: string[];
  };
};
export type Progress = {
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
  percentComplete: number;
  best: Submission | null;
  percentage?: number | null;
  source?: 'SUBMISSION' | 'PENDING' | 'FALLBACK';
  fallback?: number | null;
  overdue?: boolean;
  startedAt?: string | null;
  completedAt?: string | null;
};
export type GradeRow = { id: string; name: string; email: string; grades: Record<string, Progress> };
export type GradeLesson = { id: string; title: string; gradingMode?: 'COMPLETION' | 'CORRECTNESS' };
export function gradeLabel(progress?: Progress) {
  if (progress && 'percentage' in progress) {
    if (progress.percentage != null)
      return `${Number(progress.percentage.toFixed(2))}%${progress.source === 'FALLBACK' ? ' · unsubmitted' : ''}`;
    if (progress.best) return 'No assessment data';
    if (progress.overdue) return 'Overdue · unsubmitted';
    return progress.status === 'IN_PROGRESS' || progress.status === 'COMPLETED'
      ? 'In progress · unsubmitted'
      : 'Not started';
  }
  if (progress?.best?.finalPercent != null) return `${Number(progress.best.finalPercent.toFixed(2))}%`;
  if (progress?.best?.gradingStatus === 'COMPLETION_ONLY') return 'Completed · no quizzes';
  if (progress?.fallback != null) return `${Number(progress.fallback.toFixed(2))}% · unsubmitted`;
  if (progress?.overdue) return 'Overdue · unsubmitted';
  if (progress?.status === 'COMPLETED') return 'Completed · ungraded';
  if (progress?.status === 'IN_PROGRESS') return 'In progress';
  return 'Not started';
}
export type Attempt = {
  id: string;
  score: number | null;
  isPassing: boolean | null;
  kind: string;
  startedAt: string;
  completedAt: string | null;
  snapshot: { nodeTitle: string };
};
export type Details = {
  progress: Omit<Progress, 'best'> | null;
  bestId: string | null;
  submissions: Submission[];
  nextCursor: string | null;
  attempts: Attempt[];
};
export type ResponseItem = {
  id: string;
  selectedIndices: number[];
  rawAnswer: string | null;
  isCorrect: boolean | null;
  createdAt: string;
  snapshot: { prompt: string; options: unknown };
};
