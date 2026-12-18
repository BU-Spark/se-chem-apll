import Link from 'next/link';
import { NODE_STATUS_LABELS, type NodeStatus } from '@/app/utils/progressStatus';
import { CheckIcon, CrossCircleIcon, HexagonIcon, QuizIcon, LockIcon, StarIcon } from './icons';
import styles from './RoadmapNode.module.css';

interface RoadmapNodeProps {
  title: string;
  isFoundational: boolean;
  quizOnly?: boolean;
  status: NodeStatus;
  // Where the node opens. Without one (locked, or before the lesson opens) the node is unavailable:
  // it can still be focused to read its tooltip, but does nothing.
  href?: string;
}

function NodeIcon({
  isFoundational,
  quizOnly,
  status,
}: Pick<RoadmapNodeProps, 'isFoundational' | 'quizOnly' | 'status'>) {
  if (status === 'COMPLETED') return <CheckIcon />;
  if (status === 'INCOMPLETE') return <CrossCircleIcon />;
  if (status === 'LOCKED') return <LockIcon />;
  if (quizOnly) return <QuizIcon />;
  return isFoundational ? <StarIcon /> : <HexagonIcon />;
}

// One node on a lesson roadmap: opens the node when it has an href; hover or focus shows its tooltip.
export default function RoadmapNode({ title, isFoundational, quizOnly, status, href }: RoadmapNodeProps) {
  const type = quizOnly ? 'Quiz Only' : isFoundational ? 'Foundational' : 'Regular';
  const statusLabel = NODE_STATUS_LABELS[status];
  const className = `${styles.node} ${styles[status]}`;
  const label = `${title}, ${type}, ${statusLabel}`;
  const content = (
    <>
      <NodeIcon quizOnly={quizOnly} isFoundational={isFoundational} status={status} />
      <span className={styles.tooltip} aria-hidden="true">
        <span className={styles.tooltipTitle}>{title}</span>
        <span className={styles.tooltipDetail}>
          {type} · {statusLabel}
        </span>
      </span>
    </>
  );

  return href ? (
    <Link href={href} className={className} aria-label={label}>
      {content}
    </Link>
  ) : (
    <button type="button" className={className} aria-label={label} aria-disabled="true">
      {content}
    </button>
  );
}
