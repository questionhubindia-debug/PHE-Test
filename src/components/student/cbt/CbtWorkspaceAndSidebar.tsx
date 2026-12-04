import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ImageOff,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ActiveExamQuestion, AttemptAnswer, ExamSection } from '../../../types/database.ts';
import {
  deriveQuestionStatus,
  formatQuestionTime,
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
  questionElapsedSeconds: number;
  showQuestionTimer: boolean;
  disabled: boolean;
  onToggleQuestionTimer: () => void;
  onSelectOption: (optionId: string) => void;
}

export const CbtQuestionWorkspace: React.FC<CbtQuestionWorkspaceProps> = ({
  question,
  language = 'English',
  selectedOptionId,
  isMarkedForReview,
  questionElapsedSeconds,
  showQuestionTimer,
  disabled,
  onToggleQuestionTimer,
  onSelectOption,
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const scrollPaneRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setImageFailed(false);
    setZoomed(false);
    scrollPaneRef.current?.scrollTo({ top: 0 });
  }, [question.question_id]);

  const hasStimulus = Boolean(question.stimulus);
  const hasImage = Boolean(question.image_url);

  const scrollPaneTo = (direction: 'top' | 'bottom') => {
    const el = scrollPaneRef.current;
    if (!el) return;
    el.scrollTo({
      top: direction === 'bottom' ? el.scrollHeight : 0,
      behavior: 'smooth',
    });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white px-4 sm:px-8 pt-3 pb-1 overflow-hidden">
      {/* Question Header Strip: Question N: | Marks / Qn Timer + Scroll Down Circle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#64748b]/70 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[14.5px] sm:text-[16px] font-bold text-[#1e293b] tabular-nums whitespace-nowrap">
            Question {question.question_number}:
          </h2>
          {isMarkedForReview && (
            <span className="inline-block rounded-[2px] bg-[#f3e8ff] text-[#5b2e91] px-1.5 sm:px-2 py-0.5 text-[10.5px] sm:text-[11px] font-semibold whitespace-nowrap">
              Marked
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 ml-auto">
          {/* Marks + Question Timer (visible on both mobile phones and desktop) */}
          <div className="flex items-center gap-2 sm:gap-3 text-[11px] sm:text-[11.5px] text-[#475569] tabular-nums">
            <span className="whitespace-nowrap">
              <span className="hidden sm:inline">Marks: </span>
              <strong className="text-[#15803d]">+{question.marks}</strong>
              <span className="text-[#cbd5e1] mx-0.5 sm:mx-1">|</span>
              <strong className="text-[#dc2626]">-{question.negative_marks}</strong>
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="hidden sm:inline">Time:</span>
              <strong className="text-[#1e293b] min-w-[34px]">
                {showQuestionTimer ? formatQuestionTime(questionElapsedSeconds) : '--:--'}
              </strong>
              <button
                type="button"
                onClick={onToggleQuestionTimer}
                title={showQuestionTimer ? 'Hide question timer' : 'Show question timer'}
                aria-label={showQuestionTimer ? 'Hide question timer' : 'Show question timer'}
                className="text-[#64748b] hover:text-[#0f172a] p-0.5"
              >
                {showQuestionTimer ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
            </span>
          </div>

          <button
            type="button"
            onClick={() => scrollPaneTo('bottom')}
            title="Scroll to bottom of question"
            aria-label="Scroll to bottom of question"
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#1d6fe8] hover:bg-[#1558c0] text-white flex items-center justify-center shadow-2xs shrink-0"
          >
            <ArrowDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* Scrollable Main Question Content (NTA unified stem + (1)-(4) options + O 1) O 2) O 3) O 4) radio bar) */}
      <div
        ref={scrollPaneRef}
        className="flex-1 min-h-0 overflow-y-auto cbt-scroll py-4 pr-2 space-y-5"
      >
        {/* Optional Comprehension Passage */}
        {hasStimulus && question.stimulus && (
          <div className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-4 space-y-2.5 max-w-[82ch]">
            <p className="text-[13px] font-bold text-[#1e293b]">{question.stimulus.directions}</p>
            <div className="text-xs font-semibold text-[#1d4ed8]">{question.stimulus.title}</div>
            <div className="space-y-2 text-[13.5px] leading-relaxed text-[#334155]">
              {question.stimulus.paragraphs.map((para, idx) => (
                <p key={`${question.stimulus!.group_id}-p-${idx}`}>
                  {renderHighlightedParagraph(para, question.stimulus!.highlighted_terms)}
                </p>
              ))}
            </div>
          </div>
        )}

        {/* Optional Diagram / Figure */}
        {hasImage && question.image_url && (
          <div className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-3 max-w-[540px]">
            {!imageFailed ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#64748b]">
                  <span className="font-medium">Figure — {question.topic}</span>
                  <button
                    type="button"
                    onClick={() => setZoomed((z) => !z)}
                    className="inline-flex items-center gap-1 text-[#1d4ed8] font-semibold hover:underline"
                  >
                    {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                    {zoomed ? 'Reset size' : 'Enlarge'}
                  </button>
                </div>
                <div className="overflow-auto rounded-[2px] border border-[#e2e8f0] bg-white p-2 flex justify-center">
                  <img
                    src={question.image_url}
                    alt={`Diagram for Question ${question.question_number}`}
                    referrerPolicy="no-referrer"
                    onError={() => setImageFailed(true)}
                    className={`transition-transform duration-150 ${
                      zoomed ? 'max-w-none w-[140%]' : 'max-h-[300px] w-auto object-contain'
                    }`}
                  />
                </div>
              </div>
            ) : (
              <div className="py-6 flex flex-col items-center justify-center text-center text-[#64748b] gap-1.5">
                <ImageOff className="w-6 h-6 text-[#94a3b8]" />
                <p className="text-xs font-medium">Diagram preview unavailable.</p>
              </div>
            )}
          </div>
        )}

        {/* Question Stem */}
        <div className="max-w-[82ch] space-y-4 pl-0 sm:pl-2">
          <div className="text-[14.5px] sm:text-[15.5px] font-bold text-[#1e293b] leading-[1.6] whitespace-pre-line">
            {pickLocalizedText(question.question_text, language)}
          </div>

          {/* NTA Numbered Option List (1) .. (4) — clickable */}
          <div className="space-y-2 pt-1">
            {question.options.map((opt, idx) => {
              const isSelected = selectedOptionId === opt.option_id;
              return (
                <button
                  key={opt.option_id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectOption(opt.option_id)}
                  className={`w-full text-left flex items-start gap-4 px-2.5 py-1.5 rounded-[3px] transition-colors ${
                    isSelected
                      ? 'bg-[#eff6ff] text-[#0f172a] font-semibold'
                      : 'text-[#1e293b] hover:bg-[#f8fafc]'
                  } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
                >
                  <span className="font-semibold text-[#334155] shrink-0 tabular-nums w-7">
                    ({idx + 1})
                  </span>
                  <span className="text-[14px] sm:text-[14.5px] leading-[1.55]">
                    {pickLocalizedText(opt.option_text, language)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* NTA Horizontal Radio Strip: O 1)    O 2)    O 3)    O 4) */}
          <fieldset
            disabled={disabled}
            className="pt-5 pb-2 border-0 m-0 max-w-[660px]"
          >
            <legend className="sr-only">
              Select an answer choice for Question {question.question_number}
            </legend>
            <div className="grid grid-cols-4 gap-2 sm:gap-3">
              {question.options.map((opt, idx) => {
                const isSelected = selectedOptionId === opt.option_id;
                return (
                  <label
                    key={opt.option_id}
                    className={`inline-flex items-center justify-center sm:justify-start gap-2 px-2 py-2 sm:py-1.5 rounded-[3px] border sm:border-transparent cursor-pointer select-none transition-colors ${
                      isSelected
                        ? 'border-[#0b3564] bg-[#eff6ff] sm:bg-transparent text-[#0b3564] font-bold'
                        : 'border-[#e2e8f0] text-[#334155] font-medium hover:bg-[#f8fafc]'
                    } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
                  >
                    <input
                      type="radio"
                      name={`cbt-question-${question.question_id}`}
                      value={opt.option_id}
                      checked={isSelected}
                      onChange={() => onSelectOption(opt.option_id)}
                      className="h-4 w-4 accent-[#0b3564] cursor-pointer"
                    />
                    <span className="text-[14px] tabular-nums">{idx + 1})</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>
      </div>

      {/* Bottom Scroll-Up Circle & Rule */}
      <div className="flex items-center justify-end pt-1.5 pb-1.5 border-b border-[#64748b]/70 shrink-0">
        <button
          type="button"
          onClick={() => scrollPaneTo('top')}
          title="Scroll to top of question"
          aria-label="Scroll to top of question"
          className="w-7 h-7 rounded-full bg-[#1d6fe8] hover:bg-[#1558c0] text-white flex items-center justify-center shadow-2xs"
        >
          <ArrowUp className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>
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
  onOpenSubmitDialog?: () => void;
}

export const CbtStatusSidebar: React.FC<CbtStatusSidebarProps> = React.memo(({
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
  onOpenSubmitDialog,
}) => {
  const [showAllSections, setShowAllSections] = useState(true);

  const activeSection = sections.find((s) => s.section_id === activeSectionId) ?? sections[0];
  const visibleQuestions =
    sections.length <= 1 || showAllSections
      ? questions
      : questions.filter((q) => q.section_id === activeSection?.section_id);

  const sidebarContent = (
    <div className="h-full flex flex-col bg-white border-l border-[#e2e8f0] select-none px-3 py-2.5 gap-2.5">
      {/* Mobile Header Close Button */}
      <div className="flex lg:hidden items-center justify-between pb-1 border-b border-[#e2e8f0] shrink-0">
        <span className="text-xs font-bold text-[#0b3564]">Question Palette</span>
        <button
          type="button"
          onClick={onCloseMobileDrawer}
          aria-label="Close palette drawer"
          className="p-1 text-[#64748b] hover:text-[#0f172a]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Dotted-Border 5-State Legend Box (exact NTA UGC-NET layout) */}
      <div className="border border-dashed border-[#475569] bg-white p-3 shrink-0">
        <div className="grid grid-cols-2 gap-x-2.5 gap-y-2.5 text-[11px] text-[#334155] leading-tight">
          <div className="flex items-center gap-2">
            <span className="cbt-shape cbt-shape-not-visited w-6 h-6 text-[11px]">
              {counts.not_visited}
            </span>
            <span className="font-medium">Not Visited</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="cbt-shape cbt-shape-not-answered w-6 h-6 text-[11px]">
              {counts.not_answered}
            </span>
            <span className="font-medium">Not Answered</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="cbt-shape cbt-shape-answered w-6 h-6 text-[11px]">
              {counts.answered}
            </span>
            <span className="font-medium">Answered</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="cbt-shape cbt-shape-marked w-6 h-6 text-[11px]">
              {counts.marked_for_review}
            </span>
            <span className="font-medium">Marked for Review</span>
          </div>

          <div className="col-span-2 flex items-center gap-2.5 pt-0.5">
            <span className="cbt-shape cbt-shape-answered-marked w-6 h-6 text-[11px]">
              {counts.answered_marked}
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#22c55e] border border-white flex items-center justify-center">
                <Check className="w-2 h-2 text-white stroke-[3]" />
              </span>
            </span>
            <span className="font-medium text-[11px] text-[#334155] leading-snug">
              Answered &amp; Marked for Review (will be considered for evaluation)
            </span>
          </div>
        </div>
      </div>

      {/* Optional Multi-Section Toggle */}
      {sections.length > 1 && (
        <div className="flex items-center justify-between text-[11px] bg-[#f1f5f9] border border-[#cbd5e1] px-2.5 py-1.5 rounded-[2px] shrink-0">
          <span className="font-bold text-[#0b3564] truncate" title={activeSection?.section_name}>
            {showAllSections ? 'All Questions' : activeSection?.section_name}
          </span>
          <button
            type="button"
            onClick={() => setShowAllSections((v) => !v)}
            className="font-semibold text-[#1d4ed8] hover:underline shrink-0 ml-2"
          >
            {showAllSections ? 'Current Section' : 'Show All'}
          </button>
        </div>
      )}

      {/* Dense 8-Column Question Palette Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto cbt-scroll pr-1">
        <div className="grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-8 gap-1.5">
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
                className={`relative flex items-center justify-center transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#0b3564] ${
                  isCurrent ? 'ring-2 ring-[#0b3564] ring-offset-1 rounded-[3px]' : ''
                }`}
              >
                <span className={`cbt-shape ${getShapeClass(status)} w-full h-7 text-[11px]`}>
                  {q.question_number}
                </span>
                {status === 'answered_marked' && (
                  <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#22c55e] border border-white flex items-center justify-center pointer-events-none">
                    <Check className="w-2 h-2 text-white stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {/* Mobile Drawer Sticky Submit Button */}
      {onOpenSubmitDialog && (
        <div className="lg:hidden pt-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] border-t border-[#e2e8f0] shrink-0">
          <button
            type="button"
            onClick={() => {
              onCloseMobileDrawer();
              onOpenSubmitDialog();
            }}
            className="w-full h-10 rounded-[3px] bg-[#5cb85c] hover:bg-[#4cae4c] text-white text-xs font-bold uppercase tracking-wide shadow-xs"
          >
            Submit Exam
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Collapsible Sidebar with Black [>] Handle */}
      <div className="hidden lg:flex relative shrink-0 h-full">
        <button
          type="button"
          onClick={onToggleDesktopSidebar}
          aria-label={sidebarOpen ? 'Collapse question palette' : 'Expand question palette'}
          title={sidebarOpen ? 'Collapse palette' : 'Expand palette'}
          className="absolute -left-6 top-1/2 -translate-y-1/2 z-20 w-6 h-10 bg-black hover:bg-[#1e293b] text-white flex items-center justify-center rounded-l-[2px] shadow-sm transition-colors"
        >
          {sidebarOpen ? (
            <ChevronRight className="w-4 h-4 stroke-[2.75]" />
          ) : (
            <ChevronLeft className="w-4 h-4 stroke-[2.75]" />
          )}
        </button>

        {sidebarOpen && <aside className="w-[310px] xl:w-[335px] h-full shrink-0">{sidebarContent}</aside>}
      </div>

      {/* Tablet/Mobile Slide-Over Palette Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/45"
            onClick={onCloseMobileDrawer}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[300px] max-w-[88vw] h-full shadow-xl bg-white">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
});
