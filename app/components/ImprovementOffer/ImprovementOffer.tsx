import Link from 'next/link';
import buttons from '@/app/styles/buttons.module.css';
import styles from './ImprovementOffer.module.css';

// The one improvement attempt a finished node allows per version, offered on its result screen.
export default function ImprovementOffer({ href, resuming }: { href: string; resuming?: boolean }) {
  return (
    <div className={styles.offer}>
      <p className={styles.text}>
        One improvement attempt is available for this version of the node. Finishing it resubmits your lesson with the
        current late penalty. Your highest final grade is retained.
      </p>
      <Link href={href} className={buttons.secondary}>
        {resuming ? 'Resume improvement attempt' : 'Improve grade'}
      </Link>
    </div>
  );
}
