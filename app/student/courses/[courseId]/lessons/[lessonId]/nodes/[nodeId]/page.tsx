import { notFound, redirect } from 'next/navigation';
import { requireStudent } from '@/lib/auth/server';
import { getStudentNode } from '@/lib/studentNode';
import { ROUTES } from '@/app/routes';
import NodeQuiz from '@/app/components/NodeQuiz/NodeQuiz';
import NodeIntro from '@/app/components/NodeIntro/NodeIntro';
import NodeComplete from '@/app/components/NodeComplete/NodeComplete';
import RefreshKnowledge from '@/app/components/RefreshKnowledge/RefreshKnowledge';
import VideoResult from '@/app/components/VideoResult/VideoResult';
import KeepMovingForward from '@/app/components/KeepMovingForward/KeepMovingForward';
import NodeIncomplete from '@/app/components/NodeIncomplete/NodeIncomplete';
import NodeClosed from '@/app/components/NodeClosed/NodeClosed';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ courseId: string; lessonId: string; nodeId: string }>;
}

// Shows the screen for where the student is in the node's workflow (see nodeScreen).
export default async function StudentNodePage({ params }: PageProps) {
  const student = await requireStudent();

  const { courseId, lessonId, nodeId } = await params;
  const view = await getStudentNode(student.id, courseId, lessonId, nodeId);
  if (!view) notFound();

  const lessonHref = ROUTES.studentLesson(courseId, lessonId);
  const nodeHref = ROUTES.studentNode(courseId, lessonId, nodeId);
  const videoHref = ROUTES.studentNode(courseId, lessonId, nodeId, 'video');
  const quizHref = ROUTES.studentNode(courseId, lessonId, nodeId, 'quiz');
  // Nodes the map can't open (locked, or before the lesson opens) go back to the map.
  if (view.screen === 'LOCKED') redirect(lessonHref);

  const improvement = {
    improvementHref:
      view.node.openForWork && view.node.prerequisitesReady && (view.node.canImprove || view.node.improvementAttemptId)
        ? `${quizHref}?improve=1`
        : undefined,
    resumingImprovement: !!view.node.improvementAttemptId,
  };
  const quizScore = { correct: view.lastQuiz?.correct ?? 0, total: view.lastQuiz?.total ?? 0 };

  switch (view.screen) {
    case 'INTRO':
      return (
        <NodeIntro
          nodeTitle={view.node.title}
          learningObjectives={view.node.learningObjectives}
          lessonHref={lessonHref}
          videoHref={videoHref}
        />
      );
    case 'COMPLETE':
      return (
        <NodeComplete {...improvement} lessonHref={lessonHref} {...quizScore} coursePercent={view.coursePercent} />
      );
    case 'REFRESH':
      return (
        <RefreshKnowledge
          remaining={view.quizAttempts.remaining}
          lessonHref={lessonHref}
          videoHref={videoHref}
          learningObjectives={view.node.learningObjectives}
          {...quizScore}
          coursePercent={view.coursePercent}
        />
      );
    case 'QUIZ_RETRY':
    case 'RETRY':
      return (
        <KeepMovingForward
          remaining={view.quizAttempts.remaining}
          {...quizScore}
          coursePercent={view.coursePercent}
          lessonHref={lessonHref}
          quizOnly={view.node.quizOnly}
          retryHref={view.node.quizOnly ? quizHref : videoHref}
        />
      );
    case 'CLOSED':
      return (
        <NodeClosed
          {...quizScore}
          coursePercent={view.coursePercent}
          lessonHref={lessonHref}
          quizOnly={view.node.quizOnly}
          videoUrl={view.video.url}
        />
      );
    case 'INCOMPLETE':
      return (
        <NodeIncomplete {...improvement} {...quizScore} coursePercent={view.coursePercent} lessonHref={lessonHref} />
      );
    case 'VIDEO_RESULT':
      // A video without questions has no result to show: the student goes on to the quiz.
      if (!view.lastVideo) redirect(quizHref);
      return (
        <VideoResult
          passed={view.lastVideo.passed}
          isFoundational={view.node.isFoundational}
          correct={view.lastVideo.correct}
          total={view.lastVideo.total}
          coursePercent={view.coursePercent}
          lessonHref={lessonHref}
          rewatchHref={`${videoHref}?restart=1`}
          quizHref={quizHref}
        />
      );
    default:
      return (
        <NodeQuiz
          quizAttempts={view.quizAttempts}
          courseLessonId={lessonId}
          lessonNodeId={nodeId}
          nodeTitle={view.node.title}
          lessonHref={lessonHref}
          startImmediately={view.node.quizOnly}
          doneHref={nodeHref}
        />
      );
  }
}
