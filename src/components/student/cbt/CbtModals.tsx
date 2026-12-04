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
      <div className="bg-white rounded-lg border border-[#dbe2ea] shadow-xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-[#0b3564] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4" />
            <h2 id="cbt-instructions-title" className="text-sm font-bold">
              Exam Instructions — {exam.exam_name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close instructions"
            className="p-1 rounded hover:bg-white/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto cbt-scroll space-y-4 text-[13.5px] text-[#334155] leading-relaxed">
          <div className="grid grid-cols-3 gap-3 bg-[#f8fafc] border border-[#e2e8f0] rounded-md p-3 text-xs tabular-nums">
            <div>
              <div className="text-[#64748b]">Duration</div>
              <div className="font-bold text-[#0f172a] mt-0.5">{exam.duration_minutes} Minutes</div>
            </div>
            <div>
              <div className="text-[#64748b]">Total Questions</div>
              <div className="font-bold text-[#0f172a] mt-0.5">{exam.question_count} Questions</div>
            </div>
            <div>
              <div className="text-[#64748b]">Maximum Marks</div>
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

        <div className="px-5 py-3 bg-[#f8fafc] border-t border-[#e2e8f0] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-5 rounded-[3px] bg-[#0b3564] hover:bg-[#092a50] text-white text-xs font-semibold"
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cbt-submit-title"
    >
      <div className="bg-white rounded-lg border border-[#dbe2ea] shadow-2xl max-w-2xl w-full overflow-hidden">
        <div className="px-5 py-3.5 bg-[#0b3564] text-white flex items-center justify-between">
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

        <div className="p-5 space-y-4">
          <p className="text-sm text-[#334155]">
            Are you sure you want to finish and submit{' '}
            <strong className="text-[#0f172a]">{examName}</strong>? Once submitted, you cannot
            change any answers.
          </p>

          <div className="overflow-x-auto border border-[#dbe2ea] rounded-md">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="bg-[#f3f5f8] text-[#475569] border-b border-[#dbe2ea]">
                  <th className="py-2.5 px-3 font-bold">Section</th>
                  <th className="py-2.5 px-2.5 font-bold text-center">Answered</th>
                  <th className="py-2.5 px-2.5 font-bold text-center">Not Answered</th>
                  <th className="py-2.5 px-2.5 font-bold text-center">Not Visited</th>
                  <th className="py-2.5 px-2.5 font-bold text-center">Marked</th>
                  <th className="py-2.5 px-2.5 font-bold text-center">Ans &amp; Marked</th>
                </tr>
              </thead>
              <tbody>
                {sectionSummaries.map((row) => (
                  <tr key={row.section_id} className="border-b border-[#eef2f6] text-[#334155]">
                    <td className="py-2.5 px-3 font-semibold text-[#1e293b]">{row.section_name}</td>
                    <td className="py-2.5 px-2.5 text-center font-semibold text-[#15803d]">{row.answered}</td>
                    <td className="py-2.5 px-2.5 text-center font-semibold text-[#e6511e]">{row.not_answered}</td>
                    <td className="py-2.5 px-2.5 text-center text-[#64748b]">{row.not_visited}</td>
                    <td className="py-2.5 px-2.5 text-center font-semibold text-[#5b2e91]">{row.marked_for_review}</td>
                    <td className="py-2.5 px-2.5 text-center font-semibold text-[#5b2e91]">{row.answered_marked}</td>
                  </tr>
                ))}
                <tr className="bg-[#f8fafc] font-bold text-[#0f172a]">
                  <td className="py-2.5 px-3">Total ({totals.total} Qs)</td>
                  <td className="py-2.5 px-2.5 text-center text-[#15803d]">{totals.answered}</td>
                  <td className="py-2.5 px-2.5 text-center text-[#e6511e]">{totals.not_answered}</td>
                  <td className="py-2.5 px-2.5 text-center text-[#475569]">{totals.not_visited}</td>
                  <td className="py-2.5 px-2.5 text-center text-[#5b2e91]">{totals.marked_for_review}</td>
                  <td className="py-2.5 px-2.5 text-center text-[#5b2e91]">{totals.answered_marked}</td>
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

        <div className="px-5 py-3.5 bg-[#f8fafc] border-t border-[#dbe2ea] flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="h-9 px-4 rounded-[3px] border border-[#cbd5e1] bg-white text-[#334155] hover:bg-[#f1f5f9] text-xs font-semibold"
          >
            Continue Test
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirmSubmit}
            className="h-9 px-5 rounded-[3px] bg-[#5cb85c] hover:bg-[#4cae4c] text-white text-xs font-bold uppercase tracking-wide shadow-xs"
          >
            {submitting ? 'Submitting & Grading...' : 'Yes, Submit Test'}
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
      <div className="bg-white rounded-xl border border-[#dbe2ea] shadow-2xl max-w-md w-full p-6 text-center space-y-4">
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
          className="w-full h-10 rounded-[3px] bg-[#0b3564] hover:bg-[#092a50] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs"
        >
          <Play className="w-4 h-4" />
          <span>{resuming ? 'Resuming...' : 'Resume Exam'}</span>
        </button>
      </div>
    </div>
  );
};
