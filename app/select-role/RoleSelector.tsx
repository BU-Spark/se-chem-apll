'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { APP_NAME } from '@/app/brand';
import styles from './page.module.css';

type Role = 'STUDENT' | 'INSTRUCTOR' | null;
export default function RoleSelector({
  currentRole,
  admin,
  debug = false,
}: {
  currentRole: Role;
  admin: boolean;
  debug?: boolean;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function select(appRole: Role) {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch('/api/me/role', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appRole }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error ?? 'Unable to change role.');
      }
      router.push(appRole === 'INSTRUCTOR' ? '/instructor' : appRole === 'STUDENT' ? '/student' : '/select-role');
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to change role.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className={styles.container}>
      <div className={styles.card}>
        <h1 className={styles.title}>{debug ? 'Switch role' : `Welcome to ${APP_NAME}`}</h1>
        <p className={styles.subtitle}>Choose the student or instructor experience.</p>
        {currentRole && (
          <p className={styles.info}>Current role: {currentRole === 'STUDENT' ? 'Student' : 'Instructor'}</p>
        )}
        {admin && <p className={styles.info}>Your administrator access remains available in either role.</p>}
        <p className={styles.info}>
          <Link href="/workspaces" className={styles.link}>
            Open workspaces
          </Link>
        </p>
        <div className={styles.roleButtons}>
          <button disabled={saving} className={styles.roleButton} onClick={() => select('STUDENT')}>
            <span className={styles.roleTitle}>Student</span>
            <span className={styles.roleDescription}>Work through your enrolled courses</span>
          </button>
          <button disabled={saving} className={styles.roleButton} onClick={() => select('INSTRUCTOR')}>
            <span className={styles.roleTitle}>Instructor</span>
            <span className={styles.roleDescription}>Manage courses, lessons, and nodes</span>
          </button>
        </div>
        {debug && (
          <p className={styles.info}>
            <button
              disabled={saving || currentRole === null}
              className={styles.clearButton}
              onClick={() => select(null)}
            >
              Clear role &amp; go to selection
            </button>
          </p>
        )}
        {saving && (
          <p role="status" className={styles.saving}>
            Saving role…
          </p>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        {admin && (
          <p className={styles.info}>
            <Link href="/admin" className={styles.link}>
              Administration
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
