import Link from 'next/link';
import { requireInstructor } from '@/lib/auth/server';
import { notFound } from 'next/navigation';
import { loadGradebook } from '@/lib/gradebook';
import CourseTabs from '@/app/components/CourseTabs';
import Gradebook from './Gradebook';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';
export default async function GradebookPage({ params }: { params: Promise<{ courseId: string }> }) {
  const user = await requireInstructor();
  const { courseId } = await params;
  const result = await loadGradebook(user, courseId);
  if (!result) notFound();
  const { course, lessons, rows } = result;
  return (
    <div>
      <header className={styles.header}>
        <h1>{course.title || 'Untitled course'}</h1>
        <p>
          {course.code}
          {course.section ? ` · Section ${course.section}` : ''}
        </p>
      </header>
      <CourseTabs courseId={courseId} active="gradebook" />
      <section className={styles.sectionIntro} aria-labelledby="gradebook-heading">
        <div>
          <h2 id="gradebook-heading" className={styles.heading}>
            Gradebook
          </h2>
          <p className={styles.description}>
            Grades follow the course default and lesson overrides. Nodes are weighted equally.
          </p>
        </div>
        <Link
          className={styles.exportButton}
          href={`/api/instructor/courses/${encodeURIComponent(courseId)}/gradebook/export`}
        >
          Export CSV
        </Link>
      </section>
      <Gradebook courseId={courseId} lessons={lessons} rows={rows} />
    </div>
  );
}
