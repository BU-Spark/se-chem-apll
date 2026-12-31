import type { NodeStatus } from '@/app/utils/progressStatus';
import { quizAttemptsAllowed } from './nodeOutcomes';
import { prisma } from '@/lib/prisma';
import { courseProgressPercent, getStudentCourse } from '@/lib/studentCourses';
import { getStudentLessonRoadmap } from '@/lib/studentLessonRoadmap';

export type NodeScreen =
  | 'LOCKED'
  | 'CLOSED'
  | 'COMPLETE'
  | 'INCOMPLETE'
  | 'INTRO'
  | 'QUIZ'
  | 'QUIZ_RETRY'
  | 'REFRESH'
  | 'RETRY'
  | 'VIDEO_RESULT';

/**
 * One pause in a node's video, in the instructor's order. A question's content comes from the
 * student's attempt; a note carries its text and is only shown, never answered or graded.
 * at: seconds into the video, or null for after the video ends.
 */
export type TimelineItem =
  | { kind: 'QUESTION'; id: string; at: number | null }
  | { kind: 'NOTE'; id: string; at: number | null; prompt: string };

export interface NodeHistory {
  isFoundational: boolean;
  quizOnly?: boolean;
  failedQuizzes: number;
  // The video lesson was finished after the most recent failed quiz (or at all, before any fail).
  watchedVideoSinceFail: boolean;
}

/**
 * Which screen a student sees for a node. Completed and incomplete come from the node's status,
 * which counts the allowed quiz tries.
 * Quiz only: quiz → pass: complete · 1st fail: retry quiz directly · 2nd fail: incomplete.
 * Regular: intro → video → video result → quiz → pass: complete · 1st fail: "keep moving forward"
 * → video → video result → quiz → 2nd fail: incomplete.
 * Foundational: the same, after a knowledge check quiz first → pass: complete · fail: "refresh
 * your knowledge" (in place of the intro) → video → … → 3rd fail: incomplete.
 */
export function nodeScreen(
  status: NodeStatus,
  { isFoundational, quizOnly, failedQuizzes, watchedVideoSinceFail }: NodeHistory
): NodeScreen {
  if (status === 'LOCKED') return 'LOCKED';
  if (status === 'COMPLETED') return 'COMPLETE';
  if (status === 'INCOMPLETE') return 'INCOMPLETE';
  if (quizOnly) return failedQuizzes === 0 ? 'QUIZ' : 'QUIZ_RETRY';
  if (isFoundational && failedQuizzes === 0) return 'QUIZ';
  if (watchedVideoSinceFail) return 'VIDEO_RESULT';
  if (failedQuizzes === 0) return 'INTRO';
  if (isFoundational && failedQuizzes === 1) return 'REFRESH';
  return 'RETRY';
}

// The video lesson opens from the intro or after a failed quiz, and stays open to rewatch.
export const canWatchVideo = (screen: NodeScreen) =>
  screen === 'INTRO' || screen === 'REFRESH' || screen === 'RETRY' || screen === 'VIDEO_RESULT';

/**
 * Initial quizzes render on the node page. Quiz-only retries open directly on the quiz page.
 * For standard nodes the quiz page follows the video lesson.
 */
export const canOpenQuiz = (screen: NodeScreen, hasVideoQuestions: boolean) =>
  screen === 'QUIZ_RETRY' || screen === 'VIDEO_RESULT' || (canWatchVideo(screen) && !hasVideoQuestions);

type ScoredAttempt = { completedAt: Date | null; responses: { isCorrect: boolean | null }[] };

const scoreOf = (attempt: ScoredAttempt | undefined) =>
  attempt && {
    correct: attempt.responses.filter((response) => response.isCorrect).length,
    total: attempt.responses.length,
  };

/**
 * Everything the node pages need for one student, or null when the student can't see the node
 * (not enrolled, draft or hidden lesson, or a node that isn't in this lesson).
 */
export async function getStudentNode(
  studentId: string,
  courseId: string,
  courseLessonId: string,
  lessonNodeId: string
) {
  const roadmap = await getStudentLessonRoadmap(studentId, courseId, courseLessonId);
  const node = roadmap?.nodes.find((roadmapNode) => roadmapNode.id === lessonNodeId);
  if (!roadmap || !node) return null;

  const [details, attempts, videoProgress, course] = await Promise.all([
    // The roadmap above already found this node, so it exists.
    prisma.lessonNode.findUniqueOrThrow({
      where: { id: lessonNodeId },
      select: {
        passingPercent: true,
        node: {
          select: {
            learningObjectives: true,
            quizQuestions: { take: 1, select: { id: true } },
            videoUrl: true,
            muxPlaybackId: true,
            checkpoints: {
              orderBy: { sortOrder: 'asc' },
              select: {
                timeOffsetSeconds: true,
                questions: { orderBy: { sortOrder: 'asc' }, select: { id: true, kind: true, prompt: true } },
              },
            },
          },
        },
      },
    }),
    prisma.nodeAttempt.findMany({
      where: {
        userId: studentId,
        courseLessonId,
        lessonNodeId,
        contentKey: node.currentContentKey,
        kind: { in: ['QUIZ', 'CHECKPOINT', 'REVIEW'] },
        completedAt: { not: null },
      },
      orderBy: { completedAt: 'desc' },
      select: {
        purpose: true,
        kind: true,
        isPassing: true,
        completedAt: true,
        responses: { select: { isCorrect: true } },
      },
    }),
    node.quizOnly
      ? null
      : prisma.nodeVideoProgress.findUnique({
          where: { studentId_courseLessonId_lessonNodeId: { studentId, courseLessonId, lessonNodeId } },
          select: { positionSeconds: true, watchedAt: true, updatedAt: true },
        }),
    getStudentCourse(studentId, courseId),
  ]);

  const quizzes = attempts.filter((attempt) => attempt.kind === 'QUIZ');
  const failedQuizzes = quizzes.filter((attempt) => attempt.isPassing === false);
  const lastFailAt = failedQuizzes[0]?.completedAt;
  const videoSinceFail = attempts.find(
    (attempt) => attempt.kind === 'CHECKPOINT' && (!lastFailAt || attempt.completedAt! > lastFailAt)
  );
  const videoScore = scoreOf(videoSinceFail);
  const timeline: TimelineItem[] = details.node.checkpoints.flatMap((checkpoint) =>
    checkpoint.questions.map(({ id, kind, prompt }) =>
      kind === 'NOTE'
        ? { kind, id, at: checkpoint.timeOffsetSeconds, prompt }
        : { kind, id, at: checkpoint.timeOffsetSeconds }
    )
  );
  const hasVideoQuestions = timeline.some((item) => item.kind === 'QUESTION');
  // A video without questions has no attempt, so its saved watch shows it was watched.
  const watchedAt = videoProgress?.watchedAt;
  const watchedWithoutQuestions = !hasVideoQuestions && watchedAt != null && (!lastFailAt || watchedAt > lastFailAt);

  const hasQuiz = details.node.quizQuestions.length > 0;

  const limit = quizAttemptsAllowed(node.isFoundational, node.allowedAttempts);
  const used = quizzes.filter((a) => a.purpose !== 'IMPROVEMENT').length;
  // Nodes the map can't open show as locked; past due, every node shows the review screen.
  let screen: NodeScreen;
  if (!node.canOpen) screen = 'LOCKED';
  else if (roadmap.availability === 'CLOSED') screen = 'CLOSED';
  else if (
    node.needsCheckpoint &&
    !['LOCKED', 'COMPLETED', 'INCOMPLETE'].includes(node.status) &&
    (used >= limit || quizzes.some((attempt) => attempt.isPassing))
  )
    screen = 'INTRO';
  else
    screen = nodeScreen(node.status, {
      quizOnly: node.quizOnly,
      isFoundational: hasQuiz && node.isFoundational,
      failedQuizzes: failedQuizzes.length,
      watchedVideoSinceFail: Boolean(videoSinceFail) || (hasQuiz && watchedWithoutQuestions),
    });

  return {
    quizAttempts: { limit, remaining: Math.max(0, limit - used) },
    hasQuiz,
    courseTitle: roadmap.courseTitle,
    lessonTitle: roadmap.lessonTitle,
    node: { ...node, learningObjectives: details.node.learningObjectives },
    screen,
    lastQuiz: scoreOf(quizzes[0]),
    // Video questions passed by the same pass mark as the node's quiz.
    lastVideo: videoScore && {
      ...videoScore,
      passed: videoScore.total === 0 || (100 * videoScore.correct) / videoScore.total >= details.passingPercent,
    },
    video: { url: details.node.videoUrl, muxPlaybackId: details.node.muxPlaybackId },
    timeline,
    hasVideoQuestions,
    // Where the student left the video this round; a failed quiz since then starts it over.
    resumeAt:
      videoProgress && (!lastFailAt || videoProgress.updatedAt > lastFailAt) ? videoProgress.positionSeconds : 0,
    coursePercent: courseProgressPercent(course?.lessons ?? []),
  };
}
