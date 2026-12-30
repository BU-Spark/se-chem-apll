'use client';

import { useState, useEffect } from 'react';
import { useAttemptLimit } from './useAttemptLimit';
import styles from './LessonRoadmapBuilder.module.css';

interface Props {
  title: string;
  quizOnly: boolean;
  quizBankCount: number;
  quizSelectableCount?: number;
  initialPassingPercent: string;
  initialAllowedAttempts?: number | null;
  initialQuizQuestionCount: string;
  initialIsRequired: boolean;
  onSave: (settings: {
    passingPercent: string;
    allowedAttempts: number | null;
    quizQuestionCount: string;
    isRequired: boolean;
  }) => void;
  onClose: () => void;
}

export default function NodeEditPopup({
  title,
  quizOnly,
  quizBankCount,
  quizSelectableCount,
  initialPassingPercent,
  initialAllowedAttempts,
  initialQuizQuestionCount,
  initialIsRequired,
  onSave,
  onClose,
}: Props) {
  const [passingPercent, setPassingPercent] = useState(initialPassingPercent);
  const [quizQuestionCount, setQuizQuestionCount] = useState(initialQuizQuestionCount);
  const [isRequired, setIsRequired] = useState(!quizOnly && initialIsRequired);
  const attempts = useAttemptLimit(isRequired, initialAllowedAttempts);
  const [formError, setFormError] = useState<string | null>(null);
  const selectableCount = quizSelectableCount ?? quizBankCount;

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function handleSave() {
    if (
      passingPercent === '' ||
      !Number.isInteger(Number(passingPercent)) ||
      Number(passingPercent) < 0 ||
      Number(passingPercent) > 100
    ) {
      setFormError('Choose a whole-number pass threshold between 0 and 100.');
      return;
    }

    if (quizBankCount > 0 && !attempts.valid) {
      setFormError('Allowed attempts must be a positive whole number.');
      return;
    }
    if (quizBankCount === 0) {
      if (quizQuestionCount !== '0' && quizQuestionCount !== '') {
        setFormError('Quiz question count must be 0 when there is no quiz bank.');
        return;
      }
    } else if (
      quizQuestionCount === '' ||
      !Number.isInteger(Number(quizQuestionCount)) ||
      Number(quizQuestionCount) < 1
    ) {
      setFormError('Quiz question count must be a whole number of at least 1.');
      return;
    }

    onSave({ allowedAttempts: attempts.allowedAttempts, passingPercent, quizQuestionCount, isRequired });
  }

  const requestedCount = Number(quizQuestionCount);
  const hasRequestedCount = quizQuestionCount !== '' && Number.isInteger(requestedCount);
  const showEqualMessage = selectableCount > 0 && hasRequestedCount && requestedCount === selectableCount;
  const showGreaterMessage = selectableCount > 0 && hasRequestedCount && requestedCount > selectableCount;

  return (
    <div className={styles.popupBackdrop} onClick={onClose}>
      <div
        className={styles.popupPanel}
        role="dialog"
        aria-label="Edit node settings"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.popupHeader}>
          <h2 className={styles.popupTitle}>{title}</h2>
          <button type="button" className={styles.popupClose} onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className={styles.popupSettings}>
          <label className={styles.popupField}>
            Pass threshold (%)
            <input
              type="number"
              min={0}
              max={100}
              required
              placeholder="e.g. 70"
              value={passingPercent}
              onChange={(e) => {
                setFormError(null);
                setPassingPercent(e.target.value);
              }}
              autoFocus
            />
          </label>

          {quizBankCount > 0 && (
            <label className={styles.popupField}>
              Quiz questions
              <input
                type="number"
                min={1}
                required
                placeholder="e.g. 5"
                value={quizQuestionCount}
                onChange={(e) => {
                  setFormError(null);
                  setQuizQuestionCount(e.target.value);
                }}
              />
            </label>
          )}

          {quizOnly ? (
            <p className={styles.popupHint}>Quiz Only</p>
          ) : (
            <label className={styles.popupCheckbox}>
              <input type="checkbox" checked={isRequired} onChange={(e) => setIsRequired(e.target.checked)} />
              Foundational
            </label>
          )}

          {quizBankCount > 0 && attempts.field}
          {showEqualMessage && (
            <p className={styles.popupHint}>
              {selectableCount < quizBankCount
                ? 'Quiz will include every block and untagged question; tagged blocks still vary.'
                : `Quiz will show all ${requestedCount} bank questions — no variability.`}
            </p>
          )}
          {showGreaterMessage && (
            <p className={styles.popupHintWarning}>
              Requested {requestedCount} but only {selectableCount} can be selected
              {selectableCount < quizBankCount ? ' after grouping question blocks' : ''}; only {selectableCount} will be
              shown.
            </p>
          )}

          {formError && <p className={styles.popupFormError}>{formError}</p>}

          <button type="button" className={styles.popupAddBtn} onClick={handleSave}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
