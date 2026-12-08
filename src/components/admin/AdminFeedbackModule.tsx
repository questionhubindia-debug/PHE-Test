import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  Eye,
  Flag,
  RefreshCw,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi.ts';
import type {
  AdminQuestionFeedbackItem,
  AdminQuestionFeedbackOverview,
} from '../../types/admin.ts';
import type { QuestionFeedbackIssueType, QuestionFeedbackStatus } from '../../types/student.ts';

const ISSUE_LABELS: Record<QuestionFeedbackIssueType, string> = {
  wrong_answer_key: 'Wrong Answer Key',
  wrong_explanation: 'Incorrect Explanation',
  question_error: 'Question / Typo Error',
  translation_issue: 'Hindi / English Translation',
  other: 'Other Issue',
};

const SOURCE_LABELS: Record<AdminQuestionFeedbackItem['source'], string> = {
  mock_test: 'Mock Test Review',
  daily_challenge: 'Daily Challenge',
  student_section: 'Feedback Section',
};

const STATUS_BADGE: Record<QuestionFeedbackStatus, { label: string; className: string }> = {
  pending: {
    label: 'Pending',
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

interface AdminFeedbackModuleProps {
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}

export function AdminFeedbackModule({ onCatalogChanged, onNotify }: AdminFeedbackModuleProps) {
  const [data, setData] = useState<AdminQuestionFeedbackOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Inspector / Fix Modal
  const [selected, setSelected] = useState<AdminQuestionFeedbackItem | null>(null);
  const [nextStatus, setNextStatus] = useState<QuestionFeedbackStatus>('resolved_fixed');
  const [adminNote, setAdminNote] = useState('');
  const [applyLiveFix, setApplyLiveFix] = useState(false);
  const [fixQuestionText, setFixQuestionText] = useState('');
  const [fixOptions, setFixOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [fixCorrectIdx, setFixCorrectIdx] = useState(0);
  const [fixExplanation, setFixExplanation] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await adminApi.getQuestionFeedback({
        status: statusFilter,
        search: debouncedSearch || undefined,
      });
      setData(overview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student question feedback.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch]);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback]);

  function openInspector(item: AdminQuestionFeedbackItem) {
    setSelected(item);
    setNextStatus(item.status === 'pending' ? 'resolved_fixed' : item.status);
    setAdminNote(item.admin_note || '');
    setApplyLiveFix(false);

    const live = item.live_question;
    const snap = item.question_snapshot;
    const opts = live?.options ?? snap.options;
    const padded: [string, string, string, string] = [
      opts[0]?.option_text ?? '',
      opts[1]?.option_text ?? '',
      opts[2]?.option_text ?? '',
      opts[3]?.option_text ?? '',
    ];
    const currentCorrectId = live?.correct_option_id ?? snap.correct_option_id;
    const detectedIdx = Math.max(
      0,
      opts.findIndex((o) => o.option_id === currentCorrectId)
    );

    setFixQuestionText(live?.question_text ?? snap.question_text);
    setFixOptions(padded);
    setFixCorrectIdx(detectedIdx);
    setFixExplanation(live?.explanation ?? snap.explanation ?? '');
  }

  async function handleSaveResolution(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const res = await adminApi.updateQuestionFeedback(selected.feedback_id, {
        status: nextStatus,
        admin_note: adminNote.trim(),
        apply_question_fix: applyLiveFix
          ? {
              question_text: fixQuestionText.trim(),
              options: fixOptions,
              correct_index: fixCorrectIdx,
              explanation: fixExplanation.trim(),
            }
          : undefined,
      });
      if (res.applied_live_fix) {
        onCatalogChanged();
        onNotify('Question updated in bank and feedback resolved');
      } else {
        onNotify('Feedback status updated');
      }
      setSelected(null);
      await loadFeedback();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save resolution.');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(item: AdminQuestionFeedbackItem, status: QuestionFeedbackStatus) {
    try {
      await adminApi.updateQuestionFeedback(item.feedback_id, { status });
      onNotify(`Marked report as ${STATUS_BADGE[status].label}`);
      await loadFeedback();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update status.');
    }
  }

  return (
    <div className="min-w-0 space-y-5">
      {/* Database Table Status Banner */}
      {data && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            data.database_status.sql_table_ready
              ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#14532D]'
              : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
          }`}
        >
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 shrink-0" />
            {data.database_status.sql_table_ready ? (
              <span>
                <strong>Supabase Table Connected:</strong> <code>public.question_feedback</code> is live (
                {data.database_status.row_count ?? data.summary.total} rows synced).
              </span>
            ) : (
              <span>
                <strong>Storage Fallback Active ({data.database_status.storage_mode}):</strong> Run{' '}
                <code>{data.database_status.migration_file}</code> in Supabase SQL Editor to enable the dedicated relational <code>question_feedback</code> table (existing reports auto-sync).
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void loadFeedback()}
            className="inline-flex items-center gap-1 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1A1D3D] hover:bg-[#F9FAFB] cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
        </div>
      )}

      {/* KPI Cards */}
      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="text-[11px] font-medium text-[#5F6368]">Pending Review</div>
            <div className="mt-1.5 text-2xl font-bold text-[#B45309] tabular-nums">
              {data.summary.pending}
            </div>
            <div className="mt-0.5 text-[11px] text-[#5F6368]">Awaiting admin check</div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="text-[11px] font-medium text-[#5F6368]">Under Review</div>
            <div className="mt-1.5 text-2xl font-bold text-[#2563EB] tabular-nums">
              {data.summary.under_review}
            </div>
            <div className="mt-0.5 text-[11px] text-[#5F6368]">Being verified</div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="text-[11px] font-medium text-[#5F6368]">Resolved &amp; Fixed</div>
            <div className="mt-1.5 text-2xl font-bold text-[#15803D] tabular-nums">
              {data.summary.resolved_fixed}
            </div>
            <div className="mt-0.5 text-[11px] text-[#5F6368]">
              {data.summary.dismissed} dismissed
            </div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="text-[11px] font-medium text-[#5F6368]">Total Student Comments</div>
            <div className="mt-1.5 text-2xl font-bold text-[#1A1D3D] tabular-nums">
              {data.summary.total}
            </div>
            <div className="mt-0.5 text-[11px] text-[#5F6368] tabular-nums">
              Across {data.summary.unique_questions_flagged} unique questions
            </div>
          </div>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'pending', label: 'Pending' },
              { id: 'under_review', label: 'Under Review' },
              { id: 'resolved_fixed', label: 'Resolved' },
              { id: 'dismissed', label: 'Dismissed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                statusFilter === tab.id
                  ? 'border-[#8A1C7C] bg-[#FDF2FA] text-[#8A1C7C]'
                  : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#D1D5DB]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search question, student, comment…"
            className="w-full rounded-lg border border-[#D1D5DB] bg-white py-2 pl-8 pr-3 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
          />
        </div>
      </div>

      {/* Feedback Queue */}
      {loading && !data ? (
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#5F6368]">
          Loading student question feedback…
        </div>
      ) : error ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-5 text-xs text-[#B91C1C]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-white p-10 text-center">
          <Flag className="mx-auto h-7 w-7 text-[#9CA3AF]" />
          <div className="mt-2 text-sm font-semibold text-[#1A1D3D]">
            No student answer reports match this filter
          </div>
          <p className="mt-1 text-xs text-[#5F6368]">
            Whenever a student comments on an answer key in Mock Test Results, Daily Challenge, or Question Feedback, it appears here immediately.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.items.map((item) => {
            const badge = STATUS_BADGE[item.status];
            const snap = item.question_snapshot;
            const live = item.live_question;
            const currentKeyId = live?.correct_option_id ?? snap.correct_option_id;
            const opts = live?.options ?? snap.options;
            const currentKeyText =
              opts.find((o) => o.option_id === currentKeyId)?.option_text ?? '—';

            return (
              <div
                key={item.feedback_id}
                className="rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${badge.className}`}
                      >
                        {item.status === 'resolved_fixed' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {badge.label}
                      </span>
                      <span className="font-bold text-[#8A1C7C]">
                        {ISSUE_LABELS[item.issue_type]}
                      </span>
                      <span className="text-[#6B7280]">
                        · {SOURCE_LABELS[item.source]}
                        {item.exam_name ? ` · ${item.exam_name}` : ''}
                        {snap.topic ? ` · ${snap.topic}` : ''}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-[#1A1D3D]">
                      {live?.question_text ?? snap.question_text}
                    </h3>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {item.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => void handleQuickStatus(item, 'under_review')}
                        className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
                      >
                        Mark Under Review
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openInspector(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6E1463] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Inspect &amp; Fix
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 rounded-lg border border-[#EAECEF] bg-[#F8FAFC] p-3 text-xs sm:grid-cols-12">
                  <div className="sm:col-span-7 space-y-1">
                    <div className="font-semibold text-[#1A1D3D]">
                      Student Comment ({item.user_name} · {item.user_email || 'Registered Student'})
                    </div>
                    <p className="text-[#374151] leading-relaxed">{item.comment}</p>
                    {item.suggested_option_label && (
                      <div className="font-semibold text-[#8A1C7C]">
                        Student suggests: {item.suggested_option_label}
                      </div>
                    )}
                  </div>
                  <div className="sm:col-span-5 space-y-1 border-t border-[#E5E7EB] pt-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
                    <div className="font-semibold text-[#15803D]">
                      Current Answer Key: <span className="font-medium text-[#111827]">{currentKeyText}</span>
                    </div>
                    <div className="text-[11px] text-[#6B7280] tabular-nums">
                      Reported {new Date(item.created_at).toLocaleString()}
                    </div>
                    {item.admin_note && (
                      <div className="text-[11px] text-[#1D4ED8]">
                        <strong>Admin note:</strong> {item.admin_note}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inspect & Resolve Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EAECEF] pb-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#8A1C7C]">
                  {ISSUE_LABELS[selected.issue_type]} · {SOURCE_LABELS[selected.source]}
                </div>
                <h2 className="mt-1 text-base font-bold text-[#1A1D3D]">
                  Inspect Question &amp; Student Feedback
                </h2>
                <p className="mt-0.5 text-xs text-[#5F6368]">
                  Reported by <strong>{selected.user_name}</strong> ({selected.user_email}) on{' '}
                  {new Date(selected.created_at).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveResolution(e)} className="mt-4 space-y-4">
              {/* Student Claim Box */}
              <div className="rounded-xl border border-[#F3D1EC] bg-[#FDF8FC] p-3.5 text-xs space-y-1.5">
                <div className="font-bold text-[#1A1D3D]">Student&apos;s Comment</div>
                <p className="text-[#374151] leading-relaxed">{selected.comment}</p>
                {selected.suggested_option_label && (
                  <div className="font-semibold text-[#8A1C7C]">
                    Student suggested correct answer: {selected.suggested_option_label}
                  </div>
                )}
              </div>

              {/* Options Comparison */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#1A1D3D]">
                  Question &amp; Options ({selected.live_question?.topic ?? selected.question_snapshot.topic})
                </div>
                <p className="rounded-lg bg-[#F8FAFC] p-3 text-sm font-semibold text-[#1A1D3D]">
                  {selected.live_question?.question_text ?? selected.question_snapshot.question_text}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(selected.live_question?.options ?? selected.question_snapshot.options).map(
                    (opt, idx) => {
                      const letter = String.fromCharCode(65 + idx);
                      const isLiveKey =
                        opt.option_id ===
                        (selected.live_question?.correct_option_id ??
                          selected.question_snapshot.correct_option_id);
                      const isStudentPick = opt.option_id === selected.suggested_option_id;
                      return (
                        <div
                          key={opt.option_id}
                          className={`rounded-lg border px-3 py-2 text-xs ${
                            isLiveKey
                              ? 'border-[#86EFAC] bg-[#ECFDF5] font-semibold text-[#14532D]'
                              : isStudentPick
                                ? 'border-[#E5B8DE] bg-[#FDF2FA] font-semibold text-[#8A1C7C]'
                                : 'border-[#E5E7EB] bg-white text-[#374151]'
                          }`}
                        >
                          <span className="font-bold">{letter}.</span> {opt.option_text}
                          {isLiveKey && (
                            <span className="ml-1.5 text-[10.5px] font-bold text-[#15803D]">
                              [Current Key]
                            </span>
                          )}
                          {isStudentPick && (
                            <span className="ml-1.5 text-[10.5px] font-bold text-[#8A1C7C]">
                              [Student Pick]
                            </span>
                          )}
                        </div>
                      );
                    }
                  )}
                </div>
              </div>

              {/* Optional Direct Fix Toggle */}
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-3">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#1A1D3D]">
                    <Wrench className="h-4 w-4 text-[#8A1C7C]" />
                    Fix Question / Answer Key Directly in Question Bank
                  </div>
                  <input
                    type="checkbox"
                    checked={applyLiveFix}
                    onChange={(e) => {
                      setApplyLiveFix(e.target.checked);
                      if (e.target.checked) setNextStatus('resolved_fixed');
                    }}
                    className="h-4 w-4 accent-[#8A1C7C]"
                  />
                </label>

                {applyLiveFix && (
                  <div className="space-y-3 border-t border-[#E5E7EB] pt-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
                        Question Text
                      </label>
                      <textarea
                        rows={2}
                        value={fixQuestionText}
                        onChange={(e) => setFixQuestionText(e.target.value)}
                        className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
                        required
                      />
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      {fixOptions.map((optText, idx) => (
                        <div key={idx} className="space-y-1">
                          <label className="flex items-center justify-between text-[11px] font-semibold text-[#4B5563]">
                            <span>Option {String.fromCharCode(65 + idx)}</span>
                            <span className="inline-flex items-center gap-1 text-[#15803D]">
                              <input
                                type="radio"
                                name="fix_correct_index"
                                checked={fixCorrectIdx === idx}
                                onChange={() => setFixCorrectIdx(idx)}
                                className="accent-[#15803D]"
                              />
                              Correct Answer
                            </span>
                          </label>
                          <input
                            type="text"
                            value={optText}
                            onChange={(e) => {
                              const next = [...fixOptions] as [string, string, string, string];
                              next[idx] = e.target.value;
                              setFixOptions(next);
                            }}
                            className="w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
                            required
                          />
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
                        Updated Answer Explanation
                      </label>
                      <textarea
                        rows={2}
                        value={fixExplanation}
                        onChange={(e) => setFixExplanation(e.target.value)}
                        className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Status + Admin Reply */}
              <div className="grid gap-3 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-xs font-semibold text-[#374151]">
                    Resolution Status
                  </label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as QuestionFeedbackStatus)}
                    className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
                  >
                    <option value="pending">Pending</option>
                    <option value="under_review">Under Review</option>
                    <option value="resolved_fixed">Resolved · Fixed</option>
                    <option value="dismissed">Reviewed · No Change</option>
                  </select>
                </div>
                <div className="sm:col-span-8">
                  <label className="mb-1 block text-xs font-semibold text-[#374151]">
                    Admin Reply Note (Shown to Student)
                  </label>
                  <input
                    type="text"
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    maxLength={1000}
                    placeholder="e.g. Answer key verified & updated to Option B as per UP TGT official key."
                    className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#EAECEF] pt-4">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-lg border border-[#D1D5DB] bg-white px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-60 cursor-pointer"
                >
                  {saving
                    ? 'Saving…'
                    : applyLiveFix
                      ? 'Save Question Fix & Resolve'
                      : 'Update Feedback Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
