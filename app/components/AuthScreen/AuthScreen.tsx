import styles from './AuthScreen.module.css';

// Shared frame for the sign-in and sign-up pages: app title above a centered Clerk form.
export default function AuthScreen({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>APLL</h1>
      {children}
    </div>
  );
}
