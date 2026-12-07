import Illustration, { type IllustrationName } from '@/app/components/Illustration/Illustration';
import styles from './LessonDecor.module.css';

const pictures: IllustrationName[] = [
  'books-plain',
  'bookshelf',
  'laptop-plain',
  'mug',
  'test-tubes',
  'burner',
  'microscope',
  'lamp',
  'flask',
  'pencil',
];

// Three different pictures, always the same ones for the same lesson: a small hash of the
// id picks where to start, and the fixed offsets keep the three picks apart in the list.
export function pickPictures(lessonId: string): IllustrationName[] {
  const start = [...lessonId].reduce((hash, char) => (hash * 37 + char.charCodeAt(0)) % 1_000_003, 0);
  return [0, 3, 7].map((offset) => pictures[(start + offset) % pictures.length]);
}

/** Decorative pictures around the lesson map, in its top-left, top-right and bottom-right corners. */
export default function LessonDecor({ lessonId }: { lessonId: string }) {
  const [topLeft, topRight, bottomRight] = pickPictures(lessonId);
  return (
    <div className={styles.decor} aria-hidden="true">
      <Illustration name={topLeft} className={styles.topLeft} />
      <Illustration name={topRight} className={styles.topRight} />
      <Illustration name={bottomRight} className={styles.bottomRight} />
    </div>
  );
}
