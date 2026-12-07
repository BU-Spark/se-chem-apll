import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireInstructor, contentScope } from '@/lib/auth/server';
import { prisma } from '@/lib/prisma';
import { workNodeInclude } from '@/lib/submissions/content';
import { assignmentAnalytics } from '@/lib/courseAnalytics';
import CourseTabs from '@/app/components/CourseTabs';
import Analytics from './Analytics';
import styles from '../gradebook/page.module.css';
export const dynamic = 'force-dynamic';
export default async function AnalyticsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const user = await requireInstructor();
  const { courseId } = await params;
  const course = await prisma.course.findFirst({
    where: { id: courseId, ...contentScope(user) },
    include: {
      enrollments: { where: { role: 'STUDENT' }, select: { studentId: true } },
      courseLessons: {
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        include: {
          lesson: { include: { lessonNodes: { orderBy: { sortOrder: 'asc' }, include: workNodeInclude } } },
        },
      },
    },
  });
  if (!course) notFound();
  const studentIds = course.enrollments.map((e) => e.studentId);
  const progress = await prisma.courseLessonProgress.findMany({
    where: { courseLessonId: { in: course.courseLessons.map((l) => l.id) }, studentId: { in: studentIds } },
    include: { attempts: true, submissions: true },
  });
  const now = new Date();
  const data = course.courseLessons.map((a) =>
    assignmentAnalytics(
      a,
      studentIds,
      progress.filter((p) => p.courseLessonId === a.id),
      now
    )
  );
  return (
    <div>
      <header className={styles.header}>
        <h1>{course.title}</h1>
        <p>
          {course.code}
          {course.section ? ` · Section ${course.section}` : ''}
        </p>
      </header>
      <CourseTabs courseId={courseId} active="analytics" />
      <section className={styles.sectionIntro} aria-labelledby="analytics-heading">
        <div>
          <h2 id="analytics-heading" className={styles.heading}>
            Analytics
          </h2>
          <p className={styles.description}>Current student performance by lesson and node.</p>
        </div>
        <Link className={styles.secondaryLink} href={`/instructor/courses/${courseId}/gradebook`}>
          View gradebook
        </Link>
      </section>
      <details className={styles.metricHelp}>
        <summary>About these metrics</summary>
        <p>
          Completion uses all enrolled students; lesson completion requires a submission. Node completion is
          independent. Scores use each student’s best completed Knowledge Check, excluding students without completed
          checks. Pass/fail rates exclude unresolved work. Attempts include quizzes, checkpoints and reviews. Overdue
          counts overlap unattempted and in-progress counts.
        </p>
      </details>
      {!studentIds.length && <p>No students enrolled. Add students from the Students tab.</p>}
      <Analytics data={data} />
    </div>
  );
}
