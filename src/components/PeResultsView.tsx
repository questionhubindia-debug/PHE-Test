import { useState } from 'react';
import { adminApi } from '../lib/adminApi.ts';
import type { AttemptHistoryItem, AttemptReviewPayload, Profile } from '../types/database.ts';

interface PeResultsViewProps {
  user: Profile | null;
  attempts: AttemptHistoryItem[];
  review: AttemptReviewPayload | null;
  loading: boolean;
  onSelectAttempt: (attemptId: string) => void;
  onExploreTests: () => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

function formatDurationTaken(startedAt: string, submittedAt: string | null): string {
  if (!submittedAt) return '—';
  const diffSec = Math.max(
    1,
    Math.round((new Date(submittedAt).getTime() - new Date(startedAt).getTime()) / 1000)
  );
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function PeResultsView({
  user,
  attempts,
  review,
  loading,
  onSelectAttempt,
  onExploreTests,
  onRequireAuth,
  onNotify,
}: PeResultsViewProps) {
  const [showKey, setShowKey] = useState(true);
  const [aiExplanations, setAiExplanations] = useState<
    Record<string, { text: string; source: string; cached: boolean }>
  >({});
  const [loadingExplainId, setLoadingExplainId] = useState<string | null>(null);
  const submittedAttempts = attempts.filter((a) => a.status === 'submitted');

  async function handleAskGeminiExplanation(questionId: string) {
    if (!review) return;
    setLoadingExplainId(questionId);
    try {
      const res = await adminApi.getStudentAiExplanation(review.attempt.attempt_id, questionId);
      setAiExplanations((prev) => ({
        ...prev,
        [questionId]: {
          text: res.explanation,
          source: res.source === 'gemini' ? `Google Gemini${res.cached ? ' (cached)' : ''}` : 'Reference key',
          cached: res.cached,
        },
      }));
      if (res.note) onNotify(res.note);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to generate explanation.');
    } finally {
      setLoadingExplainId(null);
    }
  }

  function handleDownloadReport() {
    if (!review) {
      onNotify('Complete a mock test first to download a report.');
      return;
    }
    const score = Number(review.attempt.score ?? 0);
    const maxMarks = Math.max(1, Number(review.exam.total_marks || 1));
    const pct = Math.max(0, Math.min(100, Math.round((score / maxMarks) * 100)));

    const lines: string[] = [
      'PE CBT — PERFORMANCE REPORT',
      '========================================',
      `Exam: ${review.exam.exam_name}`,
      `Category: ${review.exam.category_name}`,
      `Student: ${user?.full_name ?? 'Student'} (${user?.email ?? ''})`,
      `Submitted: ${review.attempt.submitted_at ? new Date(review.attempt.submitted_at).toLocaleString() : '—'}`,
      `Score: ${score} / ${maxMarks} (${pct}%)`,
      `Correct: ${review.attempt.correct_count ?? 0} | Incorrect: ${review.attempt.incorrect_count ?? 0} | Unanswered: ${review.attempt.unanswered_count ?? 0}`,
      `Time Taken: ${formatDurationTaken(review.attempt.started_at, review.attempt.submitted_at)}`,
      '',
      'SECTION-WISE PERFORMANCE',
      '----------------------------------------',
      ...review.section_performance.map((sec) => {
        const secAcc = sec.total_questions > 0 ? Math.round((sec.correct / sec.total_questions) * 100) : 0;
        return `- ${sec.section_name}: ${secAcc}% (${sec.correct}/${sec.total_questions} correct, ${sec.marks_obtained}/${sec.max_marks} marks)`;
      }),
      '',
      'ANSWER KEY & EXPLANATIONS',
      '----------------------------------------',
      ...review.questions.map((q, idx) => {
        const selected = q.options.find((o) => o.option_id === q.selected_option_id)?.option_text ?? 'Unanswered';
        const correct = q.options.find((o) => o.option_id === q.correct_option_id)?.option_text ?? '—';
        return [
          `Q${idx + 1}. ${q.question_text}`,
          `   Your answer: ${selected} | Correct answer: ${correct} | Marks: ${q.marks_awarded}`,
          `   Explanation: ${q.explanation}`,
        ].join('\n');
      }),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${review.exam.exam_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-report.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('Performance report downloaded');
  }

  if (!user) {
    return (
      <section className="page" id="results">
        <div className="page-heading">
          <div>
            <p className="eyebrow">YOUR PERFORMANCE</p>
            <h1>Results &amp; Analysis</h1>
            <p className="muted">Review your progress and identify areas to improve.</p>
          </div>
        </div>
        <div className="panel" style={{ textAlign: 'center', padding: '42px 20px' }}>
          <h2 style={{ marginBottom: 8 }}>Sign in to view your results</h2>
          <p className="muted" style={{ marginBottom: 20 }}>
            Your submitted attempts, section-wise accuracy, and unlocked answer keys are saved to your account.
          </p>
          <button type="button" className="primary" onClick={onRequireAuth}>
            Sign in / Continue with Google <span>→</span>
          </button>
        </div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="page" id="results">
        <div className="page-heading">
          <div>
            <p className="eyebrow">YOUR PERFORMANCE</p>
            <h1>Results &amp; Analysis</h1>
            <p className="muted">Loading your scored report from Supabase…</p>
          </div>
        </div>
      </section>
    );
  }

  if (!review) {
    return (
      <section className="page" id="results">
        <div className="page-heading">
          <div>
            <p className="eyebrow">YOUR PERFORMANCE</p>
            <h1>Results &amp; Analysis</h1>
            <p className="muted">Review your progress and identify areas to improve.</p>
          </div>
        </div>
        <div className="panel" style={{ textAlign: 'center', padding: '42px 20px' }}>
          <h2 style={{ marginBottom: 8 }}>No completed examinations yet</h2>
          <p className="muted" style={{ marginBottom: 20 }}>
            Complete and submit any mock test to unlock your score breakdown, topic accuracy, and answer key.
          </p>
          <button type="button" className="primary" onClick={onExploreTests}>
            Explore tests <span>→</span>
          </button>
        </div>
      </section>
    );
  }

  const score = Number(review.attempt.score ?? 0);
  const maxMarks = Math.max(1, Number(review.exam.total_marks || 1));
  const pct = Math.max(0, Math.min(100, Math.round((score / maxMarks) * 100)));

  return (
    <section className="page" id="results">
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR PERFORMANCE</p>
          <h1>Results &amp; Analysis</h1>
          <p className="muted">Review your progress and identify areas to improve.</p>
        </div>
        <button type="button" className="outline-btn" onClick={handleDownloadReport}>
          ↓ Download report
        </button>
      </div>

      {submittedAttempts.length > 1 && (
        <div className="filter-row">
          {submittedAttempts.slice(0, 6).map((item) => (
            <button
              type="button"
              key={item.attempt_id}
              className={`filter${item.attempt_id === review.attempt.attempt_id ? ' active' : ''}`}
              onClick={() => onSelectAttempt(item.attempt_id)}
            >
              {item.exam_name} ({item.score ?? 0}/{item.total_marks})
            </button>
          ))}
        </div>
      )}

      <div className="result-hero panel">
        <div>
          <p className="eyebrow">{review.exam.exam_name.toUpperCase()}</p>
          <h2>Your score</h2>
          <div className="score">
            {score}
            <span>/{maxMarks}</span>
          </div>
          <span className="status complete">Completed</span>
        </div>
        <div
          className="score-ring"
          style={{
            background: `conic-gradient(var(--blue) 0 ${pct}%, #e8eef8 ${pct}% 100%)`,
          }}
        >
          <div>
            <strong>{pct}%</strong>
            <small>Score</small>
          </div>
        </div>
      </div>

      <div className="stats-grid result-stats">
        <div className="stat-card">
          <p>Correct answers</p>
          <strong className="green-text">{review.attempt.correct_count ?? 0}</strong>
        </div>
        <div className="stat-card">
          <p>Incorrect answers</p>
          <strong className="red-text">{review.attempt.incorrect_count ?? 0}</strong>
        </div>
        <div className="stat-card">
          <p>Unanswered</p>
          <strong>{review.attempt.unanswered_count ?? 0}</strong>
        </div>
        <div className="stat-card">
          <p>Time taken</p>
          <strong>{formatDurationTaken(review.attempt.started_at, review.attempt.submitted_at)}</strong>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Topic-wise performance</h2>
          <span className="muted">Accuracy</span>
        </div>
        <div className="topic-bars">
          {review.section_performance.map((sec) => {
            const secPct =
              sec.total_questions > 0
                ? Math.round((sec.correct / sec.total_questions) * 100)
                : 0;
            return (
              <div key={sec.section_id}>
                <label>
                  <span>
                    {sec.section_name} ({sec.correct}/{sec.total_questions})
                  </span>
                  <b>{secPct}%</b>
                </label>
                <div className="progress">
                  <span style={{ width: `${secPct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Answer key &amp; explanations</h2>
          <button
            type="button"
            className="text-btn"
            onClick={() => setShowKey((prev) => !prev)}
          >
            {showKey ? 'Hide details' : 'Show details'}
          </button>
        </div>

        {showKey && (
          <div style={{ display: 'grid', gap: 16 }}>
            {review.questions.map((q, idx) => {
              const selectedOpt = q.options.find((o) => o.option_id === q.selected_option_id);
              const correctOpt = q.options.find((o) => o.option_id === q.correct_option_id);
              const badgeStatus =
                q.selected_option_id === null
                  ? { label: 'Unanswered', bg: '#f1f5f9', color: '#475569' }
                  : q.is_correct
                    ? { label: `+${q.marks_awarded} Correct`, bg: '#ecfdf3', color: '#15803d' }
                    : { label: `${q.marks_awarded} Incorrect`, bg: '#fef2f2', color: '#dc2626' };
              const aiExp = aiExplanations[q.question_id];

              return (
                <div
                  key={q.question_id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: 16,
                    background: '#fcfdff',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      marginBottom: 8,
                    }}
                  >
                    <strong style={{ fontSize: 13 }}>
                      Q{idx + 1}. {q.section_name}
                    </strong>
                    <span
                      className="status"
                      style={{ background: badgeStatus.bg, color: badgeStatus.color }}
                    >
                      {badgeStatus.label}
                    </span>
                  </div>
                  <p style={{ margin: '0 0 10px', fontWeight: 600, color: 'var(--text)' }}>
                    {q.question_text}
                  </p>
                  <div style={{ fontSize: 12, color: '#475467', display: 'grid', gap: 4 }}>
                    <div>
                      <strong>Your response:</strong>{' '}
                      <span>{selectedOpt ? selectedOpt.option_text : 'Not answered'}</span>
                    </div>
                    <div>
                      <strong>Correct answer:</strong>{' '}
                      <span className="green-text" style={{ fontWeight: 600 }}>
                        {correctOpt ? correctOpt.option_text : '—'}
                      </span>
                    </div>
                    {q.explanation && (
                      <div style={{ marginTop: 6, color: 'var(--muted)', lineHeight: 1.5 }}>
                        <strong>Explanation:</strong> {q.explanation}
                      </div>
                    )}

                    <div style={{ marginTop: 10 }}>
                      {!aiExp ? (
                        <button
                          type="button"
                          className="small-outline"
                          disabled={loadingExplainId === q.question_id}
                          onClick={() => void handleAskGeminiExplanation(q.question_id)}
                        >
                          {loadingExplainId === q.question_id
                            ? 'Generating concept explanation…'
                            : '✦ Detailed AI explanation (Gemini)'}
                        </button>
                      ) : (
                        <div
                          style={{
                            marginTop: 4,
                            padding: '10px 12px',
                            borderRadius: 8,
                            background: '#eff6ff',
                            border: '1px solid #cfe0ff',
                            color: '#1e3a8a',
                            lineHeight: 1.55,
                          }}
                        >
                          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>
                            {aiExp.source}
                          </div>
                          <div>{aiExp.text}</div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
