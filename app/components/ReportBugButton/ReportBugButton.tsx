import styles from './ReportBugButton.module.css';

// The Skipstone bug report form (Google Forms).
const BUG_REPORT_FORM_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSdZNcx6bJN0ZismkOKEGaDIPxmNjVewzvA13Rw1Oc9jXr6PGQ/viewform';

// Opens the bug report form in a new tab, so the student's lesson stays open where they were.
export default function ReportBugButton() {
  return (
    <a href={BUG_REPORT_FORM_URL} target="_blank" rel="noopener noreferrer" className={styles.button}>
      {/* Bug icon */}
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="8" y="6" width="8" height="14" rx="4" />
        <path d="M12 20v-9M9 6.5 7.5 4M15 6.5 16.5 4M8 10H4M16 10h4M8 15H4M16 15h4" />
      </svg>
      Report a bug
    </a>
  );
}
