import React from 'react';
import { AlertTriangle, CheckCircle2, Info, PauseCircle, Play, X } from 'lucide-react';
import type { ExamCatalogItem } from '../../../types/database.ts';
import {
  formatClockHms,
  type SectionStatusSummary,
  type StatusCounts,
} from '../../../lib/cbt/cbtStatus.ts';

interface CbtInstructionsModalProps {
  open: boolean;
  exam: ExamCatalogItem;
  pauseAllowed: boolean;
  maxPauses: number;
  onClose: () => void;
}

export const CbtInstructionsModal: React.FC<CbtInstructionsModalProps> = ({
  open,
  exam,
  pauseAllowed,
  maxPauses,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cbt-instructions-title"
    >
      <div className="bg-white rounded-xl sm:rounded-lg border border-[#dbe2ea] shadow-xl max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-[#0b3564] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Info className="w-4 h-4 shrink-0" />
            <h2 id="cbt-instructions-title" className="text-sm font-bold truncate">
              Exam Instructions — {exam.exam_name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close instructions"
            className="p-1 rounded hover:bg-white/15 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 p-4 sm:p-5 overflow-y-auto cbt-scroll space-y-4 text-[13.5px] text-[#334155] leading-relaxed">
          <div className="grid grid-cols-3 gap-2 sm:gap-3 bg-[#f8fafc] border border-[#e2e8f0] rounded-md p-3 text-xs tabular-nums">
            <div>
              <div className="text-[#64748b]">Duration</div>
              <div className="font-bold text-[#0f172a] mt-0.5">{exam.duration_minutes} Mins</div>
            </div>
            <div>
              <div className="text-[#64748b]">Questions</div>
              <div className="font-bold text-[#0f172a] mt-0.5">{exam.question_count} Qs</div>
            </div>
            <div>
              <div className="text-[#64748b]">Max Marks</div>
              <div className="font-bold text-[#0f172a] mt-0.5">{exam.total_marks} Marks</div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold text-[#0f172a] mb-1.5">General Directions</h3>
            <p className="whitespace-pre-line text-[#475569]">{exam.instructions}</p>
          </div>

          <div>
            <h3 className="text-xs font-bold text-[#0f172a] mb-1.5">Exam Rules &amp; Timer Policy</h3>
            <ul className="list-disc pl-5 space-y-1 text-[#475569]">
              <li>The countdown timer is controlled by the server and submits automatically when time reaches zero.</li>
              <li>
                {pauseAllowed
                  ? `Pause & Resume is enabled on this test (up to ${maxPauses} server-recorded pauses). Questions are hidden while paused.`
                  : 'Pause is disabled for this strict timed examination.'}
              </li>
              <li>
                Questions marked &ldquo;Answered &amp; Marked for Review&rdquo; are evaluated for final scoring unless cleared before submission.
              </li>
              <li>Answer keys and explanations remain protected on the server until the test is submitted.</li>
            </ul>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#f8fafc] border-t border-[#e2e8f0] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto h-10 sm:h-9 px-5 rounded-[3px] bg-[#0b3564] hover:bg-[#092a50] text-white text-xs font-semibold"
          >
            Back to Exam
          </button>
        </div>
      </div>
    </div>
  );
};

interface CbtSubmitModalProps {
  open: boolean;
  examName: string;
  sectionSummaries: SectionStatusSummary[];
  totals: StatusCounts;
  submitting: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onConfirmSubmit: () => void;
}

export const CbtSubmitModal: React.FC<CbtSubmitModalProps> = ({
  open,
  examName,
  sectionSummaries,
  totals,
  submitting,
  errorMessage,
  onCancel,
  onConfirmSubmit,
}) => {
  if (!open) return null;

  const evaluatedCount = totals.answered + totals.answered_marked;
  const remainingUnanswered = totals.not_answered + totals.not_visited + totals.marked_for_review;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cbt-submit-title"
    >
      <div className="bg-white rounded-xl sm:rounded-lg border border-[#dbe2ea] shadow-2xl max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Pinned Header */}
        <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-[#0b3564] text-white flex items-center justify-between shrink-0">
          <h2 id="cbt-submit-title" className="text-sm font-bold">
            Submit Exam Confirmation
          </h2>
          {!submitting && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel submission"
              className="p-1 rounded hover:bg-white/15"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Scrollable Summary Body (keeps footer buttons permanently visible on phones) */}
        <div className="flex-1 min-h-0 overflow-y-auto cbt-scroll p-4 sm:p-5 space-y-3.5">
          <p className="text-[13px] sm:text-sm text-[#334155]">
            Are you sure you want to finish and submit{' '}
            <strong className="text-[#0f172a]">{examName}</strong>? Once submitted, you cannot
            change any answers.
          </p>

          {/* Compact Mobile Overview Cards */}
          <div className="grid grid-cols-3 gap-2 sm:hidden text-center tabular-nums">
            <div className="rounded-md border border-[#bbf7d0] bg-[#ecfdf3] py-2 px-1">
              <div className="text-[10px] font-semibold text-[#15803d]">Answered</div>
              <div className="text-base font-extrabold text-[#15803d]">{totals.answered}</div>
            </div>
            <div className="rounded-md border border-[#fed7aa] bg-[#fff7ed] py-2 px-1">
              <div className="text-[10px] font-semibold text-[#c2410c]">Not Ans.</div>
              <div className="text-base font-extrabold text-[#c2410c]">{totals.not_answered}</div>
            </div>
            <div className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] py-2 px-1">
              <div className="text-[10px] font-semibold text-[#475569]">Not Visited</div>
              <div className="text-base font-extrabold text-[#334155]">{totals.not_visited}</div>
            </div>
            <div className="rounded-md border border-[#e9d5ff] bg-[#faf5ff] py-2 px-1">
              <div className="text-[10px] font-semibold text-[#5b2e91]">Marked</div>
              <div className="text-base font-extrabold text-[#5b2e91]">{totals.marked_for_review}</div>
            </div>
            <div className="rounded-md border border-[#e9d5ff] bg-[#faf5ff] py-2 px-1 col-span-2">
              <div className="text-[10px] font-semibold text-[#5b2e91]">Ans &amp; Marked (Evaluated)</div>
              <div className="text-base font-extrabold text-[#5b2e91]">{totals.answered_marked}</div>
            </div>
          </div>

          <div className="overflow-x-auto border border-[#dbe2ea] rounded-md">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="bg-[#f3f5f8] text-[#475569] border-b border-[#dbe2ea]">
                  <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 font-bold">Section</th>
                  <th className="py-2 px-2 sm:py-2.5 sm:px-2.5 font-bold text-center">Answered</th>
                  <th className="py-2 px-2 sm:py-2.5 sm:px-2.5 font-bold text-center">Not Ans.</th>
                  <th className="py-2 px-2 sm:py-2.5 sm:px-2.5 font-bold text-center">Not Visited</th>
                  <th className="py-2 px-2 sm:py-2.5 sm:px-2.5 font-bold text-center">Marked</th>
                  <th className="py-2 px-2 sm:py-2.5 sm:px-2.5 font-bold text-center">Ans &amp; Marked</th>
                </tr>
              </thead>
              <tbody>
                {sectionSummaries.map((row) => (
                  <tr key={row.section_id} className="border-b border-[#eef2f6] text-[#334155]">
                    <td className="py-2 px-2.5 sm:py-2.5 sm:px-3 font-semibold text-[#1e293b]">{row.section_name}</td>
                    <td className="py-2 px-2 sm:py-2.5 sm:px-2.5 text-center font-semibold text-[#15803d]">{row.answered}</td>
                    <td className="py-2 px-2 sm:py-2.5 sm:px-2.5 text-center font-semibold text-[#e6511e]">{row.not_answered}</td>
                    <td className="py-2 px-2 sm:py-2.5 sm:px-2.5 text-center text-[#64748b]">{row.not_visited}</td>
                    <td className="py-2 px-2 sm:py-2.5 sm:px-2.5 text-center font-semibold text-[#5b2e91]">{row.marked_for_review}</td>
                    <td className="py-2 px-2 sm:py-2.5 sm:px-2.5 text-center font-semibold text-[#5b2e91]">{row.answered_marked}</td>
                  </tr>
                ))}
                <tr className="bg-[#f8fafc] font-bold text-[#0f172a]">
                  <td className="py-2 px-2.5 sm:py-2.5 sm:px-3">Total ({totals.total} Qs)</td>
                  <td className="py-2 px-2 sm:py-2.5 sm:px-2.5 text-center text-[#15803d]">{totals.answered}</td>
                  <td className="py-2 px-2 sm:py-2.5 sm:px-2.5 text-center text-[#e6511e]">{totals.not_answered}</td>
                  <td className="py-2 px-2 sm:py-2.5 sm:px-2.5 text-center text-[#475569]">{totals.not_visited}</td>
                  <td className="py-2 px-2 sm:py-2.5 sm:px-2.5 text-center text-[#5b2e91]">{totals.marked_for_review}</td>
                  <td className="py-2 px-2 sm:py-2.5 sm:px-2.5 text-center text-[#5b2e91]">{totals.answered_marked}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="flex items-start gap-2.5 rounded-md border border-[#e2e8f0] bg-[#f8fafc] p-3 text-xs text-[#475569]">
            {remainingUnanswered > 0 ? (
              <AlertTriangle className="w-4 h-4 text-[#b45309] shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#15803d] shrink-0 mt-0.5" />
            )}
            <div>
              <strong className="text-[#0f172a]">
                {evaluatedCount} of {totals.total} questions
              </strong>{' '}
              have a saved response and will be evaluated.{' '}
              {remainingUnanswered > 0
                ? `${remainingUnanswered} question(s) currently have no answer selected.`
                : 'Every question has a saved response.'}
            </div>
          </div>

          {errorMessage && (
            <div className="rounded-md border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-xs font-medium text-[#b91c1c]">
              {errorMessage}
            </div>
          )}
        </div>

        {/* Pinned Always-Visible Footer (Mobile + Desktop) */}
        <div className="px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#f8fafc] border-t border-[#dbe2ea] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="flex-1 sm:flex-none h-10 sm:h-9 px-4 rounded-[3px] border border-[#cbd5e1] bg-white text-[#334155] hover:bg-[#f1f5f9] text-xs font-semibold"
          >
            Continue Test
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirmSubmit}
            className="flex-1 sm:flex-none h-10 sm:h-9 px-5 rounded-[3px] bg-[#5cb85c] hover:bg-[#4cae4c] text-white text-xs font-bold uppercase tracking-wide shadow-xs"
          >
            {submitting ? 'Submitting...' : 'Yes, Submit Test'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface CbtPauseOverlayProps {
  examName: string;
  remainingSeconds: number;
  pauseCount: number;
  maxPauses: number;
  resuming: boolean;
  onResume: () => void;
}

export const CbtPauseOverlay: React.FC<CbtPauseOverlayProps> = ({
  examName,
  remainingSeconds,
  pauseCount,
  maxPauses,
  resuming,
  onResume,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 bg-[#0f172a]/85 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cbt-pause-title"
    >
      <div className="bg-white rounded-xl border border-[#dbe2ea] shadow-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-[#eff6ff] text-[#0b3564] mx-auto flex items-center justify-center">
          <PauseCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 id="cbt-pause-title" className="text-lg font-bold text-[#0f172a]">
            Exam Paused
          </h2>
          <p className="text-xs text-[#64748b]">{examName}</p>
        </div>
        <div className="rounded-lg bg-[#f8fafc] border border-[#e2e8f0] py-3 px-4 space-y-1">
          <div className="text-xs text-[#64748b]">Remaining Time (Locked on Server)</div>
          <div className="text-xl font-extrabold text-[#1e293b] tabular-nums">
            {formatClockHms(remainingSeconds)}
          </div>
          <div className="text-[11px] text-[#64748b]">
            Pause {pauseCount} of {maxPauses} used · Question screen hidden during pause
          </div>
        </div>
        <button
          type="button"
          disabled={resuming}
          onClick={onResume}
          className="w-full h-11 sm:h-10 rounded-[3px] bg-[#0b3564] hover:bg-[#092a50] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs"
        >
          <Play className="w-4 h-4" />
          <span>{resuming ? 'Resuming...' : 'Resume Exam'}</span>
        </button>
      </div>
    </div>
  );
};
