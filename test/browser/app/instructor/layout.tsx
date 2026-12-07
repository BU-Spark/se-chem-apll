// Use production instructor spacing while keeping authentication isolated in the fixture.
import styles from '@/app/components/InstructorShell/shell.module.css';
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.shell} style={{ fontFamily: 'Arial, sans-serif' }}>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
