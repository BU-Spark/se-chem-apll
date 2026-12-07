import Link from 'next/link';
import { UserButton } from '@clerk/nextjs';
import styles from './page.module.css';

export default async function AccountSetup({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>Finish account setup</h1>
        <p>
          {reason === '403'
            ? 'Verify your primary email in your account settings before continuing.'
            : reason === '409'
              ? 'We could not link your account. The email may already belong to another account. Contact an administrator if retrying does not help.'
              : 'Sign in again to finish setting up your account.'}
        </p>
        <UserButton />
        <p>
          <Link href="/" className={styles.link}>
            Try again
          </Link>
        </p>
      </div>
    </main>
  );
}
