import { requireStudent } from '@/lib/auth/server';
import StudentNav from '@/app/components/StudentNav/StudentNav';
import PageBackground from '@/app/components/PageBackground/PageBackground';
import ReportBugButton from '@/app/components/ReportBugButton/ReportBugButton';
import styles from './layout.module.css';

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  await requireStudent();

  return (
    <div className={styles.shell}>
      <PageBackground />
      <main className={styles.main}>{children}</main>
      <StudentNav />
      <ReportBugButton />
    </div>
  );
}
