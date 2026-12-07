import Link from 'next/link';
import styles from './CourseTabs.module.css';

export default function CourseTabs({
  courseId,
  active,
}: {
  courseId: string;
  active: 'edit' | 'students' | 'gradebook' | 'analytics';
}) {
  return (
    <nav className={styles.tabs} aria-label="Course navigation">
      {(
        [
          ['edit', 'Details'],
          ['students', 'Students'],
          ['gradebook', 'Gradebook'],
          ['analytics', 'Analytics'],
        ] as const
      ).map(([path, label]) => (
        <Link
          key={path}
          href={`/instructor/courses/${courseId}/${path}`}
          aria-current={active === path ? 'page' : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
