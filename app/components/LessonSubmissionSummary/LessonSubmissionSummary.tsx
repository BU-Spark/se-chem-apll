import type { StudentLessonSubmission } from '@/lib/studentLessonSubmission';
import DeadlineTime from './DeadlineTime';
import styles from './LessonSubmissionSummary.module.css';

const windowLabels = {
  NOT_OPEN: 'Not open yet',
  ON_TIME: 'Open',
  LATE: 'Open for late work',
  CLOSED: 'Closed',
} satisfies Record<StudentLessonSubmission['window'], string>;

function gradeLabel(best: StudentLessonSubmission['best']) {
  if (!best) return 'Not submitted';
  if (best.finalPercent === null) return 'Submitted';
  return `${Number(best.finalPercent.toFixed(2))}%`;
}

/** The lesson's deadlines, submission window, and grade as a label/value list. */
export default function LessonSubmissionSummary({
  submission: { dueDate, lateDeadline, window, best },
}: {
  submission: StudentLessonSubmission;
}) {
  return (
    <dl className={styles.summary}>
      <dt>Due</dt>
      <dd>{dueDate ? <DeadlineTime isoDate={dueDate.toISOString()} showUtc={false} /> : 'No due date'}</dd>
      <dt>Late work</dt>
      <dd>
        {lateDeadline ? (
          <>
            Until <DeadlineTime isoDate={lateDeadline.toISOString()} showUtc={false} />
          </>
        ) : (
          'Not accepted'
        )}
      </dd>
      <dt>Submissions</dt>
      <dd>{windowLabels[window]}</dd>
      <dt>Grade</dt>
      <dd>{gradeLabel(best)}</dd>
    </dl>
  );
}
