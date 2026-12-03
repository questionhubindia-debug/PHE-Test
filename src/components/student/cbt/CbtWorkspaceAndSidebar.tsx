import React, { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, ImageOff, User, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { ActiveExamQuestion, AttemptAnswer, ExamSection } from '../../../types/database.ts';
import {
  deriveQuestionStatus,
  formatClockHms,
  type QuestionPaletteStatus,
  type StatusCounts,
} from '../../../lib/cbt/cbtStatus.ts';

function renderHighlightedParagraph(text: string, terms?: string[]): React.ReactNode {
  if (!terms || terms.length === 0) return text;
  const escaped = terms
    .filter((t) => t.trim().length > 0)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (escaped.length === 0) return text;

  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    const isMatch = terms.some((t) => t.toLowerCase() === part.toLowerCase());
    if (isMatch) {
      return (
        <strong key={idx} className="font-bold text-[#0f172a]">
          {part}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;

function pickLocalizedText(raw: string, language: string): string {
  if (!DEVANAGARI_RE.test(raw) || language === 'English & Hindi') {
    return raw;
  }
  const parts = raw.split(/\s+\/\s+/);
  if (parts.length < 2) {
    return raw;
  }
  const hindiParts = parts.filter((p) => DEVANAGARI_RE.test(p));
  const englishParts = parts.filter((p) => !DEVANAGARI_RE.test(p));
  if (language === 'Hindi' && hindiParts.length > 0) {
    return hindiParts.join(' / ');
  }
  if ((language === 'English' || language === 'English (Academic)') && englishParts.length > 0) {
    return englishParts.join(' / ');
  }
  return raw;
}

interface CbtQuestionWorkspaceProps {
  question: ActiveExamQuestion;
  language?: string;
  selectedOptionId: string | null;
  isMarkedForReview: boolean;
  disabled: boolean;
  onSelectOption: (optionId: string) => void;
}

export const CbtQuestionWorkspace: React.FC<CbtQuestionWorkspaceProps> = ({
  question,
  language = 'English & Hindi',
  selectedOptionId,
  isMarkedForReview,
  disabled,
  onSelectOption,
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const hasStimulus = Boolean(question.stimulus);
  const hasImage = Boolean(question.image_url);

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 bg-white overflow-y-auto lg:overflow-hidden">
      {/* LEFT PANEL: Passage / Stimulus / Anatomical Diagram / Directions */}
      <section
        aria-label="Question context and stimulus"
        className="lg:border-r border-b lg:border-b-0 border-[#dbe2ea] lg:overflow-y-auto cbt-scroll px-4 sm:px-6 py-5 bg-white"
      >
        {hasStimulus && question.stimulus ? (
          <div className="space-y-4 max-w-[65ch]">
            <p className="text-[14px] font-bold text-[#1e293b] leading-snug">
              {question.stimulus.directions}
            </p>
            <div className="text-xs font-semibold text-[#2b60b4] tracking-tight">
              {question.stimulus.title}
            </div>
            <div className="space-y-3.5 text-[14.5px] leading-[1.72] text-[#1e293b]">
              {question.stimulus.paragraphs.map((para, idx) => (
                <p key={`${question.stimulus!.group_id}-p-${idx}`}>
                  {renderHighlightedParagraph(para, question.stimulus!.highlighted_terms)}
                </p>
              ))}
            </div>
          </div>
        ) : hasImage && question.image_url ? (
          <div className="space-y-4">
            <p className="text-[14px] font-bold text-[#1e293b] leading-snug">
              Directions: Study the {question.topic} diagram carefully and select the most accurate
              option on the right.
            </p>
            <div className="rounded-lg border border-[#dbe2ea] bg-[#f8fafc] p-3">
              {!imageFailed ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#64748b]">
                    <span className="font-medium">Figure — {question.topic}</span>
                    <button
                      type="button"
                      onClick={() => setZoomed((z) => !z)}
                      className="inline-flex items-center gap-1 text-[#2b60b4] font-semibold hover:underline"
                    >
                      {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                      {zoomed ? 'Reset size' : 'Enlarge'}
                    </button>
                  </div>
                  <div className="overflow-auto rounded border border-[#e2e8f0] bg-white p-2 flex justify-center">
                    <img
                      src={question.image_url}
                      alt={`Diagram for Question ${question.question_number} (${question.topic})`}
                      referrerPolicy="no-referrer"
                      onError={() => setImageFailed(true)}
                      className={`rounded transition-transform duration-150 ${
                        zoomed ? 'max-w-none w-[140%]' : 'max-h-[340px] w-auto object-contain'
                      }`}
                    />
                  </div>
                </div>
              ) : (
                <div className="py-12 flex flex-col items-center justify-center text-center text-[#64748b] gap-2">
                  <ImageOff className="w-7 h-7 text-[#94a3b8]" />
                  <p className="text-xs font-medium">
                    Diagram preview unavailable — use the question statement on the right.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4 max-w-[60ch]">
            <p className="text-[14px] font-bold text-[#1e293b] leading-relaxed">
              Directions: Read the following Physical Education question carefully and choose the
              single best option from the four choices provided.
            </p>
            <div className="border-t border-[#e2e8f0] pt-4 space-y-2 text-[13.5px] text-[#475569] leading-relaxed">
              <p>
                <span className="font-semibold text-[#1e293b]">Section:</span> {question.section_name}
              </p>
              <p>
                <span className="font-semibold text-[#1e293b]">Subject Topic:</span> {question.topic}
              </p>
              <p>
                <span className="font-semibold text-[#1e293b]">Marking Rule:</span> +{question.marks}{' '}
                for a correct answer, -{question.negative_marks} for an incorrect answer, 0 for
                unanswered.
              </p>
              <p className="text-xs text-[#64748b] pt-2">
                Tip: You may click &ldquo;Mark for review &amp; next&rdquo; if you wish to revisit this
                question later. Answered items marked for review are still evaluated upon submission.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* RIGHT PANEL: Question Stem + Vertical Radio Options */}
      <section
        aria-label={`Question ${question.question_number}`}
        className="lg:overflow-y-auto cbt-scroll px-4 sm:px-6 py-5 pb-10 bg-white"
      >
        <div className="max-w-[66ch] space-y-5">
          {isMarkedForReview && (
            <div className="text-xs font-semibold text-[#6d4c9f]">
              Marked for review
            </div>
          )}

          <h2 className="text-[15.5px] sm:text-[16px] font-bold text-[#0f172a] leading-[1.6]">
            {pickLocalizedText(question.question_text, language)}
          </h2>

          <fieldset disabled={disabled} className="space-y-3 border-0 p-0 m-0">
            <legend className="sr-only">Answer choices for Question {question.question_number}</legend>
            {question.options.map((opt, idx) => {
              const isSelected = selectedOptionId === opt.option_id;
              const letter = String.fromCharCode(65 + idx);
              return (
                <label
                  key={opt.option_id}
                  className={`flex items-start gap-3.5 rounded-md border px-4 py-3 min-h-[46px] cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-[#2b60b4] bg-[#f0f6ff] text-[#0f172a]'
                      : 'border-[#e2e8f0] bg-white text-[#334155] hover:border-[#94a3b8] hover:bg-[#f8fafc]'
                  } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
                >
                  <input
                    type="radio"
                    name={`cbt-question-${question.question_id}`}
                    value={opt.option_id}
                    checked={isSelected}
                    onChange={() => onSelectOption(opt.option_id)}
                    className="mt-1 h-4 w-4 accent-[#2b60b4] shrink-0 cursor-pointer"
                  />
                  <span className="text-[14.5px] leading-[1.55] flex-1">
                    <span className="font-semibold text-[#475569] mr-2">({letter})</span>
                    <span>{pickLocalizedText(opt.option_text, language)}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
        </div>
      </section>
    </div>
  );
};

/* ---- Authentic 5-State Palette Shape Button ---- */
function getShapeClass(status: QuestionPaletteStatus): string {
  switch (status) {
    case 'answered':
      return 'cbt-shape-answered';
    case 'not_answered':
      return 'cbt-shape-not-answered';
    case 'marked_for_review':
      return 'cbt-shape-marked';
    case 'answered_marked':
      return 'cbt-shape-answered-marked';
    case 'not_visited':
    default:
      return 'cbt-shape-not-visited';
  }
}

function getStatusAriaLabel(status: QuestionPaletteStatus): string {
  switch (status) {
    case 'answered':
      return 'Answered';
    case 'not_answered':
      return 'Not Answered';
    case 'marked_for_review':
      return 'Marked for Review';
    case 'answered_marked':
      return 'Answered and Marked for Review';
    case 'not_visited':
    default:
      return 'Not Visited';
  }
}

interface CbtStatusSidebarProps {
  candidateName: string;
  remainingSeconds: number;
  questions: ActiveExamQuestion[];
  sections: ExamSection[];
  activeSectionId: string;
  currentQuestionId: string;
  answers: Record<string, AttemptAnswer>;
  visitedIds: Set<string>;
  counts: StatusCounts;
  sidebarOpen: boolean;
  mobileDrawerOpen: boolean;
  onToggleDesktopSidebar: () => void;
  onCloseMobileDrawer: () => void;
  onSelectQuestion: (questionId: string) => void;
}

export const CbtStatusSidebar: React.FC<CbtStatusSidebarProps> = ({
  candidateName,
  remainingSeconds,
  questions,
  sections,
  activeSectionId,
  currentQuestionId,
  answers,
  visitedIds,
  counts,
  sidebarOpen,
  mobileDrawerOpen,
  onToggleDesktopSidebar,
  onCloseMobileDrawer,
  onSelectQuestion,
}) => {
  const [showAllSections, setShowAllSections] = useState(false);

  const activeSection = sections.find((s) => s.section_id === activeSectionId) ?? sections[0];
  const visibleQuestions = showAllSections
    ? questions
    : questions.filter((q) => q.section_id === activeSection?.section_id);

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#f5f8fc] border-l border-[#dbe2ea] select-none">
      {/* Candidate Header */}
      <div className="bg-white border-b border-[#dbe2ea] px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[#e2e8f0] text-[#475569] flex items-center justify-center shrink-0">
            <User className="w-4 h-4" />
          </div>
          <span className="text-[13px] font-bold text-[#1e293b] truncate" title={candidateName}>
            {candidateName}
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobileDrawer}
          aria-label="Close palette drawer"
          className="lg:hidden p-1 text-[#64748b] hover:text-[#0f172a]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Compact Digital Time Left Box */}
      <div className="px-3.5 py-2 bg-white border-b border-[#dbe2ea] shrink-0">
        <div className="flex items-center justify-between text-xs text-[#334155]">
          <span className="font-medium text-[#64748b]">Time Left:</span>
          <span className="font-bold text-[#0f172a] tabular-nums tracking-wide">
            {formatClockHms(remainingSeconds)}
          </span>
        </div>
      </div>

      {/* 5-State Status Legend with Authentic Shapes & Live Counts */}
      <div className="px-3.5 py-3 bg-white border-b border-[#dbe2ea] shrink-0">
        <div className="grid grid-cols-2 gap-x-2 gap-y-2.5 text-[11px] text-[#334155] leading-tight">
          <div className="flex items-center gap-2">
            <span className="cbt-shape cbt-shape-answered w-6 h-6 text-[11px]">
              {counts.answered}
            </span>
            <span className="font-medium">Answered</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="cbt-shape cbt-shape-not-answered w-6 h-6 text-[11px]">
              {counts.not_answered}
            </span>
            <span className="font-medium">Not Answered</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="cbt-shape cbt-shape-not-visited w-6 h-6 text-[11px]">
              {counts.not_visited}
            </span>
            <span className="font-medium">Not Visited</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="cbt-shape cbt-shape-marked w-6 h-6 text-[11px]">
              {counts.marked_for_review}
            </span>
            <span className="font-medium">Marked for Review</span>
          </div>

          <div className="col-span-2 flex items-center gap-2 pt-0.5">
            <span className="cbt-shape cbt-shape-answered-marked w-6 h-6 text-[11px]">
              {counts.answered_marked}
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#22c55e] border border-white flex items-center justify-center">
                <Check className="w-2 h-2 text-white stroke-[3]" />
              </span>
            </span>
            <span className="font-medium text-[11px] text-[#334155]">
              Answered &amp; Marked for Review (will also be evaluated)
            </span>
          </div>
        </div>
      </div>

      {/* Current Section Banner */}
      <div className="bg-[#2b60b4] text-white px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
        <span className="text-xs font-bold truncate" title={activeSection?.section_name}>
          {showAllSections ? 'All Exam Sections' : activeSection?.section_name || 'Section'}
        </span>
        {sections.length > 1 && (
          <button
            type="button"
            onClick={() => setShowAllSections((v) => !v)}
            className="text-[11px] font-semibold text-white/90 hover:text-white underline underline-offset-2 shrink-0"
          >
            {showAllSections ? 'Section' : 'All'}
          </button>
        )}
      </div>

      {/* Choose a Question Palette Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto cbt-scroll px-3.5 py-3">
        <div className="text-[12px] font-bold text-[#334155] mb-3">Choose a Question</div>
        <div className="grid grid-cols-4 gap-2.5">
          {visibleQuestions.map((q) => {
            const status = deriveQuestionStatus(answers[q.question_id], visitedIds.has(q.question_id));
            const isCurrent = q.question_id === currentQuestionId;
            return (
              <button
                key={q.question_id}
                type="button"
                onClick={() => {
                  onSelectQuestion(q.question_id);
                  onCloseMobileDrawer();
                }}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`Question ${q.question_number}, ${getStatusAriaLabel(status)}${
                  isCurrent ? ', current question' : ''
                }`}
                className={`relative mx-auto flex items-center justify-center rounded-md p-1 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#2b60b4] ${
                  isCurrent ? 'ring-2 ring-[#0f172a] bg-white shadow-xs' : ''
                }`}
              >
                <span className={`cbt-shape ${getShapeClass(status)} w-9 h-8 text-xs`}>
                  {q.question_number}
                </span>
                {status === 'answered_marked' && (
                  <span className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full bg-[#22c55e] border border-white flex items-center justify-center pointer-events-none">
                    <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Collapsible Sidebar with Dark Vertical Toggle Handle */}
      <div className="hidden lg:flex relative shrink-0 h-full">
        <button
          type="button"
          onClick={onToggleDesktopSidebar}
          aria-label={sidebarOpen ? 'Collapse question palette' : 'Expand question palette'}
          title={sidebarOpen ? 'Collapse palette' : 'Expand palette'}
          className="absolute -left-4 top-1/2 -translate-y-1/2 z-20 w-4 h-12 rounded-l bg-[#334155] hover:bg-[#1e293b] text-white flex items-center justify-center shadow-sm transition-colors"
        >
          {sidebarOpen ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>

        {sidebarOpen && <aside className="w-[280px] h-full shrink-0">{sidebarContent}</aside>}
      </div>

      {/* Tablet/Mobile Slide-Over Palette Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/45"
            onClick={onCloseMobileDrawer}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[290px] max-w-[85vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
