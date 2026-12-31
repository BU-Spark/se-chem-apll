import Link from 'next/link';
import NodeScreenFrame from '@/app/components/NodeScreenFrame/NodeScreenFrame';
import NodeProgressSummary from '@/app/components/NodeProgressSummary/NodeProgressSummary';
import Illustration from '@/app/components/Illustration/Illustration';
import buttons from '@/app/styles/buttons.module.css';
import screen from '@/app/components/NodeScreenFrame/nodeScreen.module.css';

interface KeepMovingForwardProps {
  remaining?: number;
  correct: number;
  total: number;
  coursePercent: number;
  lessonHref: string;
  quizOnly?: boolean;
  retryHref: string;
}

export default function KeepMovingForward({
  remaining,
  correct,
  total,
  coursePercent,
  lessonHref,
  retryHref,
  quizOnly,
}: KeepMovingForwardProps) {
  return (
    <NodeScreenFrame closeHref={lessonHref}>
      <h1 className={screen.title}>Keep Moving Forward</h1>
      <NodeProgressSummary correct={correct} total={total} coursePercent={coursePercent} />
      <p className={screen.lead}>Try Again, You&rsquo;ve Got This!</p>
      <Illustration name="plant" className={screen.illustration} />
      <p className={screen.text}>
        {!quizOnly && 'Give the Video Lesson another try. Review what you learned and take another shot. '}
        {remaining === undefined || remaining === 1
          ? 'You have one quiz attempt left.'
          : `You have ${remaining} quiz attempts left.`}
      </p>
      <div className={screen.actions}>
        <Link href={lessonHref} className={buttons.secondary}>
          Back
        </Link>
        <Link href={retryHref} className={buttons.primary}>
          {quizOnly ? 'Retry Quiz' : 'Retry'}
        </Link>
      </div>
    </NodeScreenFrame>
  );
}
