import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api.ts';
import type {
  AttemptAnswer,
  AttemptReviewPayload,
  AttemptSessionPayload,
  ExamCatalogItem,
} from '../types/database.ts';

interface PeInstructionsViewProps {
  exam: ExamCatalogItem | null;
  starting: boolean;
  onBack: () => void;
  onStartExam: (exam: ExamCatalogItem) => void;
}

function getExamSymbol(examName: string): string {
  const words = examName
    .replace(/[^a-zA-Z\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return (examName.slice(0, 2) || 'PE').toUpperCase();
}

export function PeInstructionsView({
  exam,
  starting,
  onBack,
  onStartExam,
}: PeInstructionsViewProps) {
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    setAgreed(false);
  }, [exam?.exam_id]);

  if (!exam) {
    return (
      <section className="page" id="instructions">
        <div className="page-heading">
          <div>
            <p className="eyebrow">BEFORE YOU BEGIN</p>
            <h1>Exam Instructions</h1>
            <p className="muted">Select a test from Test Series to view its instructions.</p>
          </div>
          <button type="button" className="outline-btn" onClick={onBack}>
            ← Back to Test Series
          </button>
        </div>
      </section>
    );
  }

  const customLines = exam.instructions
    .split(/\n+/)
    .map((line) => line.replace(/^[-•*\d.)\s]+/, '').trim())
    .filter(Boolean);

  const instructionItems =
    customLines.length >= 3
      ? customLines
      : [
          `This test contains ${exam.question_count} questions across ${exam.section_count || 1} section${exam.section_count === 1 ? '' : 's'}.`,
          `Total duration is ${exam.duration_minutes} minutes for ${exam.total_marks} maximum marks.`,
          ...customLines,
          'You can navigate between questions using the question palette.',
          'Use "Mark for review" to revisit a question before submission.',
          'Your responses are saved automatically as you proceed through the test.',
          'The test will be submitted automatically when the timer reaches zero.',
        ];

  return (
    <section className="page" id="instructions">
      <div className="page-heading">
        <div>
          <p className="eyebrow">BEFORE YOU BEGIN</p>
          <h1>Exam Instructions</h1>
          <p className="muted">Please read the instructions carefully before starting.</p>
        </div>
        <button type="button" className="outline-btn" onClick={onBack}>
          ← Back to Test Series
        </button>
      </div>

      <div className="panel instructions-panel">
        <div className="exam-title">
          <div className="test-symbol">{getExamSymbol(exam.exam_name)}</div>
          <div>
            <h2>{exam.exam_name}</h2>
            <p className="muted">{exam.category_name}</p>
          </div>
        </div>

        <div className="test-meta large-meta">
          <span>◷ {exam.duration_minutes} minutes</span>
          <span>▤ {exam.question_count} questions</span>
          <span>★ {exam.total_marks} marks</span>
          <span>
            📑 {exam.section_count} section{exam.section_count === 1 ? '' : 's'}
          </span>
        </div>

        <hr />

        <h3>General instructions</h3>
        <ol className="instruction-list">
          {instructionItems.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ol>

        <label className="checkline">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          <span>I have read and understood the instructions.</span>
        </label>

        <button
          type="button"
          className="primary"
          disabled={!agreed || starting}
          onClick={() => onStartExam(exam)}
        >
          {starting ? 'Starting examination…' : 'Start examination'} <span>→</span>
        </button>
      </div>
    </section>
  );
}

interface PeExamViewProps {
  session: AttemptSessionPayload;
  onSubmitted: (review: AttemptReviewPayload) => void;
  onNotify: (msg: string) => void;
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = String(Math.floor(safe / 3600)).padStart(2, '0');
  const m = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function PeExamView({ session, onSubmitted, onNotify }: PeExamViewProps) {
  const { attempt, exam, questions } = session;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AttemptAnswer>>(session.answers);
  const [visited, setVisited] = useState<Set<string>>(() => {
    const initial = new Set<string>(Object.keys(session.answers));
    if (questions[0]) initial.add(questions[0].question_id);
    return initial;
  });
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Sync remaining time from server clock
  const endTimestampMs = useMemo(() => {
    const startedMs = new Date(attempt.started_at).getTime();
    const serverMs = new Date(session.server_time).getTime();
    const driftMs = serverMs - Date.now();
    return startedMs + exam.duration_minutes * 60 * 1000 - driftMs;
  }, [attempt.started_at, exam.duration_minutes, session.server_time]);

  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    Math.max(0, Math.floor((endTimestampMs - Date.now()) / 1000))
  );
  const autoSubmittedRef = useRef(false);

  // Reset when attempt changes
  useEffect(() => {
    setAnswers(session.answers);
    const initial = new Set<string>(Object.keys(session.answers));
    if (session.questions[0]) initial.add(session.questions[0].question_id);
    setVisited(initial);
    setCurrentIndex(0);
    autoSubmittedRef.current = false;
  }, [session.attempt.attempt_id, session.answers, session.questions]);

  useEffect(() => {
    const tick = () => {
      const secs = Math.max(0, Math.floor((endTimestampMs - Date.now()) / 1000));
      setRemainingSeconds(secs);
      if (secs <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void finalizeSubmit(true);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endTimestampMs, attempt.attempt_id]);

  const currentQuestion = questions[currentIndex];
  const currentAnswer = currentQuestion ? answers[currentQuestion.question_id] : undefined;

  function goToQuestion(idx: number) {
    if (idx < 0 || idx >= questions.length) return;
    setCurrentIndex(idx);
    const target = questions[idx];
    if (target) {
      setVisited((prev) => {
        if (prev.has(target.question_id)) return prev;
        const next = new Set(prev);
        next.add(target.question_id);
        return next;
      });
    }
  }

  async function persistAnswer(
    questionId: string,
    selectedOptionId: string | null,
    markedForReview: boolean
  ) {
    setSaveError(null);
    const optimistic: AttemptAnswer = {
      attempt_id: attempt.attempt_id,
      question_id: questionId,
      selected_option_id: selectedOptionId,
      marked_for_review: markedForReview,
      updated_at: new Date().toISOString(),
    };
    setAnswers((prev) => ({ ...prev, [questionId]: optimistic }));
    try {
      const res = await api.saveAnswer(attempt.attempt_id, {
        question_id: questionId,
        selected_option_id: selectedOptionId,
        marked_for_review: markedForReview,
      });
      setAnswers((prev) => ({ ...prev, [questionId]: res.answer }));
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save response.');
    }
  }

  function handleSelectOption(optionId: string) {
    if (!currentQuestion) return;
    void persistAnswer(
      currentQuestion.question_id,
      optionId,
      Boolean(currentAnswer?.marked_for_review)
    );
  }

  function handleClearResponse() {
    if (!currentQuestion) return;
    void persistAnswer(
      currentQuestion.question_id,
      null,
      Boolean(currentAnswer?.marked_for_review)
    );
  }

  function handleToggleReview() {
    if (!currentQuestion) return;
    void persistAnswer(
      currentQuestion.question_id,
      currentAnswer?.selected_option_id ?? null,
      !currentAnswer?.marked_for_review
    );
  }

  function handleSaveAndNext() {
    if (currentIndex < questions.length - 1) {
      goToQuestion(currentIndex + 1);
    } else {
      setShowSubmitModal(true);
    }
  }

  async function finalizeSubmit(auto = false) {
    if (submitting) return;
    setSubmitting(true);
    setShowSubmitModal(false);
    try {
      const review = await api.submitAttempt(attempt.attempt_id);
      onNotify(auto ? 'Time is up. Examination submitted.' : 'Examination submitted and scored.');
      onSubmitted(review);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to submit examination.');
      setSubmitting(false);
    }
  }

  function getPaletteStatus(questionId: string): 'review' | 'answered' | 'unanswered' | 'unseen' {
    const ans = answers[questionId];
    if (ans?.marked_for_review) return 'review';
    if (ans?.selected_option_id) return 'answered';
    if (visited.has(questionId)) return 'unanswered';
    return 'unseen';
  }

  const answeredCount = questions.filter((q) => Boolean(answers[q.question_id]?.selected_option_id)).length;
  const reviewCount = questions.filter((q) => Boolean(answers[q.question_id]?.marked_for_review)).length;
  const unansweredCount = questions.length - answeredCount;

  const sections = useMemo(() => {
    const map = new Map<string, { section_id: string; section_name: string; firstIndex: number }>();
    questions.forEach((q, idx) => {
      if (!map.has(q.section_id)) {
        map.set(q.section_id, {
          section_id: q.section_id,
          section_name: q.section_name,
          firstIndex: idx,
        });
      }
    });
    return Array.from(map.values());
  }, [questions]);

  if (!currentQuestion) {
    return (
      <section className="page" id="exam">
        <div className="panel" style={{ textAlign: 'center', padding: '40px 20px' }}>
          <p className="muted">This exam does not have any mapped questions yet.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="page" id="exam">
      <div className="exam-app">
        <header className="exam-top">
          <div className="brand">
            <div className="brand-mark">PE</div>
            <strong>thephysicaleducation.in</strong>
          </div>
          <div className="exam-name">{exam.exam_name}</div>
          <div className="timer">
            <small>TIME LEFT</small>
            <strong>{formatTimer(remainingSeconds)}</strong>
          </div>
          <button
            type="button"
            className="submit-btn"
            disabled={submitting}
            onClick={() => setShowSubmitModal(true)}
          >
            {submitting ? 'Submitting…' : 'Submit test'}
          </button>
        </header>

        <div className="exam-body">
          <section className="question-area">
            <div className="section-strip">
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {sections.length > 1 ? (
                  sections.map((sec) => {
                    const isCurrentSection = sec.section_id === currentQuestion.section_id;
                    return (
                      <button
                        type="button"
                        key={sec.section_id}
                        onClick={() => goToQuestion(sec.firstIndex)}
                        style={{
                          border: isCurrentSection ? '1px solid #cfe0ff' : '1px solid transparent',
                          background: isCurrentSection ? '#eff6ff' : 'transparent',
                          color: isCurrentSection ? '#2563eb' : '#667085',
                          fontWeight: isCurrentSection ? 700 : 500,
                          borderRadius: 6,
                          padding: '4px 9px',
                          fontSize: 11,
                        }}
                      >
                        {sec.section_name}
                      </button>
                    );
                  })
                ) : (
                  <span>{currentQuestion.section_name}</span>
                )}
              </div>
              <span>
                Question {currentIndex + 1} of {questions.length}
              </span>
            </div>

            <div className="question-header">
              <strong>Question {currentIndex + 1}</strong>
              <div>
                <span className="mark-info">+{currentQuestion.marks}</span>
                {currentQuestion.negative_marks > 0 && (
                  <span className="mark-info negative">−{currentQuestion.negative_marks}</span>
                )}
              </div>
            </div>

            {saveError && (
              <div
                style={{
                  margin: '12px 24px 0',
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: 12,
                }}
                role="alert"
              >
                {saveError}
              </div>
            )}

            <div className="question-content">
              <h2>{currentQuestion.question_text}</h2>

              {currentQuestion.question_type === 'image-based' && currentQuestion.image_url && (
                <figure
                  style={{
                    margin: '0 0 22px',
                    maxWidth: 480,
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    overflow: 'hidden',
                    background: '#f8fafc',
                  }}
                >
                  <img
                    src={currentQuestion.image_url}
                    alt={`Reference diagram for question ${currentIndex + 1}`}
                    style={{ width: '100%', maxHeight: 280, objectFit: 'contain', display: 'block' }}
                  />
                </figure>
              )}

              <div className="options">
                {currentQuestion.options.map((opt, optIdx) => {
                  const isSelected = currentAnswer?.selected_option_id === opt.option_id;
                  const letter = String.fromCharCode(65 + optIdx);
                  return (
                    <label
                      key={opt.option_id}
                      className={`option${isSelected ? ' selected' : ''}`}
                      onClick={() => handleSelectOption(opt.option_id)}
                    >
                      <input
                        type="radio"
                        name={`answer-${currentQuestion.question_id}`}
                        checked={isSelected}
                        onChange={() => handleSelectOption(opt.option_id)}
                      />
                      <span>
                        {letter}. {opt.option_text}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="question-actions">
              <button type="button" className="outline-btn" onClick={handleClearResponse}>
                Clear response
              </button>
              <button type="button" className="review-btn" onClick={handleToggleReview}>
                {currentAnswer?.marked_for_review ? '★ Remove review' : '☆ Mark for review'}
              </button>
              <div className="push" />
              <button
                type="button"
                className="outline-btn"
                disabled={currentIndex === 0}
                onClick={() => goToQuestion(currentIndex - 1)}
              >
                ← Previous
              </button>
              <button type="button" className="primary" onClick={handleSaveAndNext}>
                {currentIndex === questions.length - 1 ? 'Review & Submit →' : 'Save & Next →'}
              </button>
            </div>
          </section>

          <aside className="palette-panel">
            <div className="palette-heading">
              <div>
                <strong>Question palette</strong>
                <small>Navigate to any question</small>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Toggle question palette"
                onClick={() => setPaletteOpen((prev) => !prev)}
              >
                {paletteOpen ? '⌃' : '⌄'}
              </button>
            </div>

            {paletteOpen && (
              <>
                <div className="legend">
                  <span>
                    <i className="legend-dot answered" />
                    Answered
                  </span>
                  <span>
                    <i className="legend-dot unanswered" />
                    Not answered
                  </span>
                  <span>
                    <i className="legend-dot review" />
                    Review
                  </span>
                  <span>
                    <i className="legend-dot unseen" />
                    Not visited
                  </span>
                </div>

                <div className="palette">
                  {questions.map((q, idx) => {
                    const status = getPaletteStatus(q.question_id);
                    return (
                      <button
                        type="button"
                        key={q.question_id}
                        className={`${status}${idx === currentIndex ? ' current' : ''}`}
                        onClick={() => goToQuestion(idx)}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div className="palette-footer">
              <span>{answeredCount} answered</span>
              <span>{reviewCount} review</span>
            </div>
          </aside>
        </div>
      </div>

      {/* In-app Submit Confirmation Modal (never window.confirm) */}
      {showSubmitModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-exam-modal-title"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl p-6 space-y-5">
            <div>
              <h2 id="submit-exam-modal-title" className="text-lg font-bold text-slate-900">
                Submit Examination?
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Once submitted, your answers will be graded securely on the server and the answer key will be unlocked.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border border-slate-200 p-3 bg-emerald-50/60">
                <div className="text-xl font-bold text-emerald-700">{answeredCount}</div>
                <div className="text-[11px] text-slate-600 mt-0.5">Answered</div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 bg-slate-50">
                <div className="text-xl font-bold text-slate-700">{unansweredCount}</div>
                <div className="text-[11px] text-slate-600 mt-0.5">Unanswered</div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 bg-violet-50/70">
                <div className="text-xl font-bold text-violet-700">{reviewCount}</div>
                <div className="text-[11px] text-slate-600 mt-0.5">For review</div>
              </div>
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                className="outline-btn"
                onClick={() => setShowSubmitModal(false)}
              >
                Continue exam
              </button>
              <button
                type="button"
                className="submit-btn"
                disabled={submitting}
                onClick={() => void finalizeSubmit(false)}
              >
                {submitting ? 'Submitting…' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
