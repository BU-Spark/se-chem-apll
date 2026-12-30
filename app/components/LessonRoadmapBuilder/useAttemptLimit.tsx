import { useState } from 'react';
import { quizAttemptsAllowed, validAttemptLimit } from '@/lib/nodeOutcomes';
import styles from './LessonRoadmapBuilder.module.css';

export function useAttemptLimit(foundational: boolean, initial?: number | null) {
  const [custom, setCustom] = useState<string | null>(initial == null ? null : String(initial));
  const value = custom ?? String(quizAttemptsAllowed(foundational));
  return {
    reset: () => setCustom(null),
    valid: validAttemptLimit(Number(value)),
    allowedAttempts: custom === null ? null : Number(custom),
    field: (
      <label className={styles.popupField}>
        Number of allowed attempts
        <input type="number" min={1} required value={value} onChange={(event) => setCustom(event.target.value)} />
        {foundational && <small>Includes the initial knowledge check.</small>}
      </label>
    ),
  };
}
