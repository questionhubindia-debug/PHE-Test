import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Flag,
  MessageSquarePlus,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { studentApi } from '../../lib/studentApi.ts';
import type { Profile } from '../../types/database.ts';
import type {
  QuestionFeedbackIssueType,
  QuestionFeedbackSource,
  QuestionFeedbackStatus,
  ReportableQuestionItem,
  StudentMyFeedbackPayload,
  StudentQuestionFeedbackItem,
} from '../../types/student.ts';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeading } from './StudentUiKit.tsx';

export const ISSUE_TYPE_LABELS: Record<QuestionFeedbackIssueType, string> = {
  wrong_answer_key: 'Wrong Answer Key',
  wrong_explanation: 'Incorrect Explanation',
  question_error: 'Question / Typo Error',
  translation_issue: 'Hindi / English Translation',
  other: 'Other Issue',
};

export const FEEDBACK_STATUS_META: Record<
  QuestionFeedbackStatus,
  { label: string; className: string }
> = {
  pending: {
    label: 'Pending Review',
    className: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
  },
  under_review: {
    label: 'Under Review',
    className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]',
  },
  resolved_fixed: {
    label: 'Resolved · Fixed',
    className: 'border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]',
  },
  dismissed: {
    label: 'Reviewed · No Change',
    className: 'border-[#E5E7EB] bg-[#F3F4F6] text-[#4B5563]',
  },
};

interface QuestionFeedbackButtonProps {
  questionId: string;
  questionText: string;
  options: Array<{ option_id: string; option_text: string; option_order?: number }>;
  correctOptionId: string;
  source: QuestionFeedbackSource;
  attemptId?: string | null;
  examId?: string | null;
  examName?: string | null;
  user: Profile | null;
  existingFeedback?: StudentQuestionFeedbackItem | null;
  onSubmitted?: (item: StudentQuestionFeedbackItem) => void;
  onRequireAuth?: () => void;
  onNotify?: (msg: string) => void;
}

export function QuestionFeedbackButton({
  questionId,
  options,
  correctOptionId,
  source,
  attemptId,
  examId,
  examName,
  user,
  existingFeedback,
  onSubmitted,
  onRequireAuth,
  onNotify,
}: QuestionFeedbackButtonProps) {
  const [open, setOpen] = useState(false);
  const [issueType, setIssueType] = useState<QuestionFeedbackIssueType>('wrong_answer_key');
  const [suggestedOptionId, setSuggestedOptionId] = useState<string>('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localSubmitted, setLocalSubmitted] = useState<StudentQuestionFeedbackItem | null>(null);

  const activeReport = localSubmitted ?? existingFeedback ?? null;
  const sortedOptions = useMemo(
    () =>
      [...options].sort((a, b) => (a.option_order ?? 0) - (b.option_order ?? 0)),
    [options]
  );

  function handleToggle() {
    if (!user) {
      onRequireAuth?.();
      return;
    }
    setError(null);
    setOpen((prev) => !prev);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireAuth?.();
      return;
    }
    const cleanComment = comment.trim();
    if (cleanComment.length < 5) {
      setError('Please write at least 5 characters explaining what looks incorrect.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await studentApi.submitQuestionFeedback({
        question_id: questionId,
        source,
        attempt_id: attemptId ?? null,
        exam_id: examId ?? null,
        exam_name: examName ?? null,
        issue_type: issueType,
        suggested_option_id: suggestedOptionId || null,
        comment: cleanComment,
      });
      setLocalSubmitted(res.feedback);
      setOpen(false);
      setComment('');
      setSuggestedOptionId('');
      onSubmitted?.(res.feedback);
      onNotify?.('Feedback sent to admin team');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send feedback.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-3 border-t border-[#EAECEF] pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {activeReport ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${
                FEEDBACK_STATUS_META[activeReport.status].className
              }`}
            >
              {activeReport.status === 'resolved_fixed' ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <Clock className="h-3 w-3" />
              )}
              {FEEDBACK_STATUS_META[activeReport.status].label}
            </span>
            <span className="text-[#5F6368]">
              Reported: {ISSUE_TYPE_LABELS[activeReport.issue_type]}
            </span>
          </div>
        ) : (
          <span className="text-[11.5px] text-[#6B7280]">
            Think this answer key or explanation is wrong?
          </span>
        )}

        <button
          type="button"
          onClick={handleToggle}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:bg-[#FDF2FA] hover:text-[#8A1C7C] cursor-pointer"
        >
          <Flag className="h-3.5 w-3.5 text-[#8A1C7C]" />
          {open
            ? 'Close Feedback'
            : activeReport
              ? 'Add Another Comment'
              : 'Comment / Report Answer'}
        </button>
      </div>

      {activeReport && !open && (
        <div className="mt-2 rounded-lg border border-[#EAECEF] bg-[#F8FAFC] px-3 py-2 text-xs text-[#374151]">
          <div>
            <span className="font-semibold text-[#1A1D3D]">Your comment:</span>{' '}
            {activeReport.comment}
            {activeReport.suggested_option_label && (
              <span className="ml-1.5 font-medium text-[#8A1C7C]">
                · Suggested: {activeReport.suggested_option_label}
              </span>
            )}
          </div>
          {activeReport.admin_note && (
            <div className="mt-1 border-t border-[#E5E7EB] pt-1 text-[#15803D]">
              <span className="font-semibold">Admin response:</span> {activeReport.admin_note}
            </div>
          )}
        </div>
      )}

      {open && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="mt-3 rounded-xl border border-[#F3D1EC] bg-[#FDF8FC] p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#1A1D3D]">
              Report Question / Suggest Answer Correction
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-1 text-[#6B7280] hover:bg-white hover:text-[#1A1D3D] cursor-pointer"
              aria-label="Close feedback form"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
                Issue Type
              </label>
              <select
                value={issueType}
                onChange={(e) => setIssueType(e.target.value as QuestionFeedbackIssueType)}
                className="w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
              >
                {Object.entries(ISSUE_TYPE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
                Which option do you think is correct? (Optional)
              </label>
              <select
                value={suggestedOptionId}
                onChange={(e) => setSuggestedOptionId(e.target.value)}
                className="w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
              >
                <option value="">Not specifying an option</option>
                {sortedOptions.map((opt, idx) => {
                  const letter = String.fromCharCode(65 + idx);
                  const isCurrentKey = opt.option_id === correctOptionId;
                  return (
                    <option key={opt.option_id} value={opt.option_id}>
                      {letter}. {opt.option_text.slice(0, 70)}
                      {isCurrentKey ? ' (Current Answer Key)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
              Your Comment / Reference
            </label>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={1500}
              placeholder="Explain why the marked answer looks wrong (for example, official UP TGT / NCERT / textbook reference)…"
              className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111827] placeholder-[#9CA3AF] outline-none focus:border-[#8A1C7C]"
              required
            />
          </div>

          {error && (
            <div className="flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#6E1463] disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Sending…' : 'Submit to Admin'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/* ============================================================================
 * DEDICATED STUDENT FEEDBACK SECTION (/feedback)
 * Lets students comment on answers from recent completed tests / daily sets
 * and track Admin Panel review statuses & replies.
 * ============================================================================ */

export function StudentFeedbackPage({
  user,
  onNavigate,
  onNotify,
}: {
  user: Profile;
  onNavigate: (path: string) => void;
  onNotify: (msg: string) => void;
}) {
  const [data, setData] = useState<StudentMyFeedbackPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedQuestionId, setSelectedQuestionId] = useState('');
  const [issueType, setIssueType] = useState<QuestionFeedbackIssueType>('wrong_answer_key');
  const [suggestedOptionId, setSuggestedOptionId] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [questionSearch, setQuestionSearch] = useState('');

  const loadFeedback = useCallback(async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const payload = await studentApi.getMyQuestionFeedback({
        includeQuestions: true,
        forceRefresh: force,
      });
      setData(payload);
      if (payload.reportable_questions.length > 0) {
        setSelectedQuestionId((prev) =>
          prev && payload.reportable_questions.some((q) => q.question_id === prev)
            ? prev
            : payload.reportable_questions[0].question_id
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your feedback reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeedback(false);
  }, [loadFeedback, user.user_id]);

  const filteredQuestions = useMemo<ReportableQuestionItem[]>(() => {
    if (!data?.reportable_questions) return [];
    const q = questionSearch.trim().toLowerCase();
    if (!q) return data.reportable_questions;
    return data.reportable_questions.filter(
      (item) =>
        item.question_text.toLowerCase().includes(q) ||
        item.exam_name.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q)
    );
  }, [data, questionSearch]);

  const selectedQuestion = useMemo(
    () =>
      data?.reportable_questions.find((q) => q.question_id === selectedQuestionId) ??
      filteredQuestions[0] ??
      null,
    [data, filteredQuestions, selectedQuestionId]
  );

  async function handleSubmitFeedback(e: FormEvent) {
    e.preventDefault();
    if (!selectedQuestion) return;
    const clean = comment.trim();
    if (clean.length < 5) {
      setFormError('Please enter at least 5 characters explaining the answer issue.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await studentApi.submitQuestionFeedback({
        question_id: selectedQuestion.question_id,
        source: 'student_section',
        attempt_id: selectedQuestion.attempt_id,
        exam_id: selectedQuestion.exam_id,
        exam_name: selectedQuestion.exam_name,
        issue_type: issueType,
        suggested_option_id: suggestedOptionId || null,
        comment: clean,
      });
      setComment('');
      setSuggestedOptionId('');
      onNotify('Answer feedback submitted to Admin Panel');
      await loadFeedback(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        eyebrow="Quality & Answer Key Review"
        title="Question Feedback"
        description="Comment if you spot a wrong answer key, unclear explanation, or typo in any completed test or Daily Challenge. Every report goes straight to the Admin Panel."
        action={
          <button
            type="button"
            onClick={() => onNavigate('/results')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer"
          >
            Open My Results
          </button>
        }
      />

      {loading ? (
        <LoadingSkeleton cards={3} />
      ) : error || !data ? (
        <ErrorState
          message={error || 'Unable to load your feedback reports.'}
          onRetry={() => void loadFeedback(true)}
        />
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <div className="text-[11px] font-medium text-[#5F6368]">Total Submitted</div>
              <div className="mt-1 text-2xl font-bold text-[#1A1D3D] tabular-nums">
                {data.counts.total}
              </div>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <div className="text-[11px] font-medium text-[#5F6368]">Pending Review</div>
              <div className="mt-1 text-2xl font-bold text-[#B45309] tabular-nums">
                {data.counts.pending}
              </div>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <div className="text-[11px] font-medium text-[#5F6368]">Under Review</div>
              <div className="mt-1 text-2xl font-bold text-[#2563EB] tabular-nums">
                {data.counts.under_review}
              </div>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <div className="text-[11px] font-medium text-[#5F6368]">Resolved &amp; Fixed</div>
              <div className="mt-1 text-2xl font-bold text-[#15803D] tabular-nums">
                {data.counts.resolved_fixed}
              </div>
            </div>
          </div>

          {/* Submit Feedback Form from Completed Questions */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F4F6] pb-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#1A1D3D]">
                  <MessageSquarePlus className="h-4 w-4 text-[#8A1C7C]" />
                  Comment on an Answer
                </h2>
                <p className="mt-0.5 text-xs text-[#5F6368]">
                  Pick any question from your completed Mock Tests or Daily Challenge, or click &ldquo;Comment / Report Answer&rdquo; inside any solution review.
                </p>
              </div>
            </div>

            {data.reportable_questions.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F8FAFC] p-5 text-center">
                <p className="text-xs font-medium text-[#4B5563]">
                  Submit any Mock Test or today&apos;s Daily Challenge first to unlock answer keys and comment on any question directly.
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('/daily-challenge')}
                    className="rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] cursor-pointer"
                  >
                    Try Daily Challenge
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/mock-tests')}
                    className="rounded-lg border border-[#D1D5DB] bg-white px-4 py-2 text-xs font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                  >
                    Browse Mock Tests
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmitFeedback(e)} className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-xs font-semibold text-[#374151]">
                      Search Recent Questions
                    </label>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
                      <input
                        type="search"
                        value={questionSearch}
                        onChange={(e) => setQuestionSearch(e.target.value)}
                        placeholder="Filter by exam, topic, or question text…"
                        className="w-full rounded-lg border border-[#D1D5DB] bg-white py-2 pl-8 pr-3 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-7">
                    <label className="mb-1 block text-xs font-semibold text-[#374151]">
                      Select Question ({filteredQuestions.length})
                    </label>
                    <select
                      value={selectedQuestion?.question_id || ''}
                      onChange={(e) => {
                        setSelectedQuestionId(e.target.value);
                        setSuggestedOptionId('');
                      }}
                      className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
                    >
                      {filteredQuestions.map((q, idx) => (
                        <option key={q.question_id} value={q.question_id}>
                          [{q.exam_name}] Q{idx + 1}: {q.question_text.slice(0, 90)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedQuestion && (
                  <div className="rounded-xl border border-[#EAECEF] bg-[#F8FAFC] p-4 space-y-2.5">
                    <div className="text-[11px] font-semibold text-[#6B7280]">
                      {selectedQuestion.exam_name} · {selectedQuestion.topic}
                    </div>
                    <p className="text-sm font-semibold text-[#1A1D3D]">
                      {selectedQuestion.question_text}
                    </p>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {selectedQuestion.options.map((opt, idx) => {
                        const letter = String.fromCharCode(65 + idx);
                        const isKey = opt.option_id === selectedQuestion.correct_option_id;
                        return (
                          <div
                            key={opt.option_id}
                            className={`rounded-lg border px-3 py-2 text-xs ${
                              isKey
                                ? 'border-[#86EFAC] bg-[#ECFDF5] font-semibold text-[#14532D]'
                                : 'border-[#E5E7EB] bg-white text-[#374151]'
                            }`}
                          >
                            <span className="font-bold">{letter}.</span> {opt.option_text}
                            {isKey && (
                              <span className="ml-1.5 text-[10.5px] font-bold text-[#15803D]">
                                (Marked Correct)
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#374151]">
                      What seems incorrect?
                    </label>
                    <select
                      value={issueType}
                      onChange={(e) => setIssueType(e.target.value as QuestionFeedbackIssueType)}
                      className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
                    >
                      {Object.entries(ISSUE_TYPE_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#374151]">
                      Suggested Correct Option (Optional)
                    </label>
                    <select
                      value={suggestedOptionId}
                      onChange={(e) => setSuggestedOptionId(e.target.value)}
                      className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
                    >
                      <option value="">Not specifying an option</option>
                      {selectedQuestion?.options.map((opt, idx) => (
                        <option key={opt.option_id} value={opt.option_id}>
                          {String.fromCharCode(65 + idx)}. {opt.option_text.slice(0, 80)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#374151]">
                    Comment / Explanation
                  </label>
                  <textarea
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    maxLength={1500}
                    placeholder="Share why you believe the answer key should be updated, or provide textbook/syllabus proof…"
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111827] placeholder-[#9CA3AF] outline-none focus:border-[#8A1C7C]"
                    required
                  />
                </div>

                {formError && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting || !selectedQuestion}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {submitting ? 'Submitting…' : 'Submit Answer Feedback'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Student's Submitted Feedback History */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
            <h2 className="text-base font-bold text-[#1A1D3D]">My Submitted Reports</h2>
            <p className="mt-0.5 text-xs text-[#5F6368]">
              Track live admin review status and corrections for every question you flagged.
            </p>

            {data.items.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  icon={<ShieldCheck className="h-6 w-6" />}
                  title="No answer feedback submitted yet"
                  description="Whenever you spot a questionable answer in a test result or Daily Challenge, click Comment / Report Answer and it will appear here."
                />
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[#EAECEF]">
                {data.items.map((item) => {
                  const statusMeta = FEEDBACK_STATUS_META[item.status];
                  return (
                    <div key={item.feedback_id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${statusMeta.className}`}
                          >
                            {statusMeta.label}
                          </span>
                          <span className="font-semibold text-[#1A1D3D]">
                            {ISSUE_TYPE_LABELS[item.issue_type]}
                          </span>
                          <span className="text-[#6B7280]">
                            · {item.exam_name || item.question_snapshot.topic || 'Question Bank'}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#6B7280] tabular-nums">
                          {new Date(item.created_at).toLocaleString()}
                        </span>
                      </div>

                      <p className="text-sm font-semibold text-[#1A1D3D]">
                        {item.question_snapshot.question_text}
                      </p>

                      <div className="rounded-lg bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#374151] space-y-1">
                        <div>
                          <span className="font-semibold text-[#1A1D3D]">Your comment:</span>{' '}
                          {item.comment}
                        </div>
                        {item.suggested_option_label && (
                          <div className="text-[#8A1C7C] font-medium">
                            Suggested correct answer: {item.suggested_option_label}
                          </div>
                        )}
                        {item.admin_note && (
                          <div className="border-t border-[#E5E7EB] pt-1 text-[#15803D]">
                            <span className="font-semibold">Admin resolution note:</span>{' '}
                            {item.admin_note}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
