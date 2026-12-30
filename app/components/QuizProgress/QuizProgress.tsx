import styles from './QuizProgress.module.css';

interface QuizProgressProps {
  title: string;
  // How many bars are filled in.
  filled: number;
  // The question (or video segment) the student is on, shown as "current/total Questions".
  current: number;
  total: number;
  unit?: 'Questions' | 'Segments';
}

// Title, one bar per question or segment, and "1/3 Questions"; used by the quiz and the video lesson.
export default function QuizProgress({ title, filled, current, total, unit = 'Questions' }: QuizProgressProps) {
  return (
    <header className={styles.header}>
      <p className={styles.title}>{title}</p>
      <div className={styles.bars} aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i < filled ? styles.done : styles.todo} />
        ))}
      </div>
      {total > 0 && (
        <p className={styles.label}>
          {current}/{total} {unit}
        </p>
      )}
    </header>
  );
}
