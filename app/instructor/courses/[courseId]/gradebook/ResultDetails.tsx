'use client';
import { useEffect, useState } from 'react';
import MarkdownPreview from '@/app/components/QuestionBank/MarkdownPreview';
import { describeLatePenalty } from '@/app/utils/lessonSubmissionPolicy';
import type { Details, ResponseItem, Submission } from './types';
import styles from './page.module.css';
function useJson<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setData(null);
    setError(false);
    fetch(url, { signal: c.signal, cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const value = await r.json();
        if (!c.signal.aborted) setData(value);
      })
      .catch(() => {
        if (!c.signal.aborted) setError(true);
      });
    return () => c.abort();
  }, [url, retry]);
  return { data, error, retry: () => setRetry((n) => n + 1) };
}
const date = (v?: string | null) =>
  v
    ? new Date(v).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC'
    : 'Not recorded';
const pct = (n: number | null) => (n === null ? 'Completion only' : `${Number(n.toFixed(2))}%`);
function ErrorMessage({ retry }: { retry: () => void }) {
  return (
    <p role="alert">
      Could not load results.{' '}
      <button type="button" onClick={retry}>
        Retry
      </button>
    </p>
  );
}
function Answers({ url }: { url: string }) {
  const { data, error, retry } = useJson<{ responses: ResponseItem[] }>(url);
  if (error) return <ErrorMessage retry={retry} />;
  if (!data) return <p role="status">Loading answers…</p>;
  return (
    <div>
      {!data.responses.length && <p>No recorded answers.</p>}
      {data.responses.map((r) => {
        const options = r.snapshot.options;
        const choices = Array.isArray(options)
          ? options
          : options && typeof options === 'object' && 'choices' in options && Array.isArray(options.choices)
            ? options.choices
            : [];
        return (
          <article key={r.id} className={styles.answer}>
            <p>{r.isCorrect == null ? 'Ungraded' : r.isCorrect ? 'Correct' : 'Incorrect'}</p>
            <MarkdownPreview content={r.snapshot.prompt} />
            <strong>Recorded answer</strong>
            {r.rawAnswer != null ? (
              <pre className={styles.rawAnswer}>{r.rawAnswer}</pre>
            ) : (
              <ul>
                {r.selectedIndices.map((i) => (
                  <li key={i}>
                    Choice {i + 1}
                    {typeof choices[i] === 'string' && <MarkdownPreview content={choices[i]} />}
                  </li>
                ))}
              </ul>
            )}
            <p>{date(r.createdAt)}</p>
          </article>
        );
      })}
    </div>
  );
}
function AttemptAnswers({ id, url, label }: { id: string; url: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details className={styles.attempt} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{label}</summary>
      {open && <Answers url={`${url}&attemptId=${encodeURIComponent(id)}`} />}
    </details>
  );
}
function SubmissionView({ submission: s, best, url }: { submission: Submission; best: boolean; url: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <tr>
        <td>
          <button
            type="button"
            className={styles.submissionToggle}
            aria-expanded={open}
            aria-controls={`submission-${s.id}`}
            onClick={() => setOpen(!open)}
          >
            {open ? '▾' : '▸'} Submission #{s.number}
          </button>
          {best && <span className={styles.badge}>Original best</span>}
        </td>
        <td>{date(s.submittedAt)}</td>
        <td>{s.passed ? 'Passed' : 'Not passed'}</td>
        <td className={styles.score}>{pct(s.finalPercent)}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={4} className={styles.expandedCell}>
            <div id={`submission-${s.id}`} className={styles.submissionDetails}>
              {s.snapshot.fictional && <p className={styles.note}>Fictional demo result</p>}
              <dl className={styles.facts}>
                <dt>Raw score</dt>
                <dd>{pct(s.rawPercent)}</dd>
                <dt>Late penalty</dt>
                <dd>
                  {Number(s.penaltyPercent.toFixed(2))}% of earned score · {Number(s.snapshot.hoursLate.toFixed(3))}{' '}
                  hours late
                </dd>
                <dt>Due date</dt>
                <dd>{date(s.snapshot.policy.dueDate)}</dd>
                <dt>Late deadline</dt>
                <dd>{date(s.snapshot.policy.lateDeadline)}</dd>
                <dt>Policy</dt>
                <dd>{describeLatePenalty(s.snapshot.policy)}</dd>
              </dl>
              {!!s.snapshot.nodes.length && (
                <table className={styles.nodeTable}>
                  <caption>Knowledge Checks</caption>
                  <thead>
                    <tr>
                      <th scope="col">Node</th>
                      <th scope="col">Score</th>
                      <th scope="col">Pass threshold</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.snapshot.nodes.map((n) => (
                      <tr key={n.attemptId}>
                        <td>{n.title}</td>
                        <td>{pct(n.score)}</td>
                        <td>{n.passingPercent}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className={styles.note}>Recorded at submission. Node scores are weighted equally.</p>
              {s.snapshot.attemptIds.map((id, index) => (
                <AttemptAnswers
                  key={id}
                  id={id}
                  url={url}
                  label={`Submitted attempt ${index + 1} — view recorded answers`}
                />
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
export default function ResultDetails({
  courseId,
  studentId,
  lessonId,
}: {
  courseId: string;
  studentId: string;
  lessonId: string;
}) {
  const base = `/api/instructor/courses/${encodeURIComponent(courseId)}/gradebook?${new URLSearchParams({ studentId, assignmentId: lessonId })}`;
  const [cursor, setCursor] = useState<string | null>(null);
  const { data, error, retry } = useJson<Details>(base + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''));
  if (error) return <ErrorMessage retry={retry} />;
  if (!data) return <p role="status">Loading results…</p>;
  return (
    <>
      <dl className={styles.progressSummary}>
        <div>
          <dt>Progress</dt>
          <dd>{data.progress?.percentComplete ?? 0}%</dd>
        </div>
        <div>
          <dt>Started</dt>
          <dd>{date(data.progress?.startedAt)}</dd>
        </div>
      </dl>
      <h3>Submission history</h3>
      {!data.submissions.length && <p>No submissions yet.</p>}
      {!!data.submissions.length && (
        <div className={styles.tableScroll}>
          <table className={styles.submissionTable} aria-label="Submission history">
            <thead>
              <tr>
                <th scope="col">Submission</th>
                <th scope="col">Submitted</th>
                <th scope="col">Result</th>
                <th scope="col">Recorded score</th>
              </tr>
            </thead>
            <tbody>
              {data.submissions.map((s) => (
                <SubmissionView key={s.id} submission={s} best={s.id === data.bestId} url={base} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className={styles.paging}>
        {cursor && <button onClick={() => setCursor(null)}>Newest submissions</button>}
        {data.nextCursor && <button onClick={() => setCursor(data.nextCursor)}>Older submissions</button>}
      </div>
      <details className={styles.recentAttempts}>
        <summary>
          Recent attempts <span className={styles.note}>({data.attempts.length})</span>
        </summary>
        <p className={styles.note}>
          Up to 25 recent attempts. Submitted attempts are always accessible from submission history above.
        </p>
        {data.attempts.map((a) => (
          <AttemptAnswers
            key={a.id}
            id={a.id}
            url={base}
            label={`${a.snapshot.nodeTitle} · ${a.kind} · ${a.score === null ? (a.completedAt ? 'Completed' : 'In progress') : pct(a.score)} · ${date(a.startedAt)}`}
          />
        ))}
        {!data.attempts.length && <p>No recorded attempts.</p>}
      </details>
    </>
  );
}
