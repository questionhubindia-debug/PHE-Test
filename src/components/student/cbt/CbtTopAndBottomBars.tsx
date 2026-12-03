import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Info,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  ShieldCheck,
} from 'lucide-react';
import type { ActiveExamQuestion, ExamSection } from '../../../types/database.ts';
import { formatClockHms, formatQuestionTime } from '../../../lib/cbt/cbtStatus.ts';

interface CbtHeaderProps {
  examName: string;
  remainingSeconds: number;
  pauseAllowed: boolean;
  isPaused: boolean;
  pauseBusy: boolean;
  isFullscreen: boolean;
  onTogglePause: () => void;
  onToggleFullscreen: () => void;
  onOpenMobilePalette: () => void;
}

export const CbtHeader: React.FC<CbtHeaderProps> = ({
  examName,
  remainingSeconds,
  pauseAllowed,
  isPaused,
  pauseBusy,
  isFullscreen,
  onTogglePause,
  onToggleFullscreen,
  onOpenMobilePalette,
}) => {
  const isCritical = remainingSeconds <= 60;
  const isWarning = !isCritical && remainingSeconds <= 300;

  return (
    <header className="h-[54px] bg-[#2b60b4] text-white px-3 sm:px-4 flex items-center justify-between gap-3 shrink-0 shadow-sm z-20">
      {/* Brand + Exam Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-md bg-white text-[#2b60b4] font-extrabold text-xs tracking-tight flex items-center justify-center shrink-0 shadow-xs">
          PHE
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <span className="hidden sm:inline text-sm font-bold tracking-tight whitespace-nowrap shrink-0">
            PHE Test
          </span>
          <span className="hidden sm:inline text-white/40 shrink-0">|</span>
          <h1
            className="text-xs sm:text-[14px] font-semibold text-white truncate"
            title={examName}
          >
            {examName}
          </h1>
        </div>
      </div>

      {/* Right Utility Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Server-authoritative Timer */}
        <div
          className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs sm:text-[13px] font-semibold tabular-nums whitespace-nowrap shadow-xs ${
            isCritical
              ? 'bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca]'
              : isWarning
              ? 'bg-[#fffbeb] text-[#b45309] border border-[#fde68a]'
              : 'bg-white text-[#1e293b]'
          }`}
          aria-live="polite"
          aria-label={`Time remaining ${formatClockHms(remainingSeconds)}`}
        >
          <span className="hidden md:inline font-medium text-[#475569]">Time Left:</span>
          <span className="font-bold tracking-wide">{formatClockHms(remainingSeconds)}</span>
        </div>

        {/* Conditional Pause Button (shown ONLY when test policy enables pause) */}
        {pauseAllowed && (
          <button
            type="button"
            disabled={pauseBusy}
            onClick={onTogglePause}
            className="inline-flex items-center gap-1.5 bg-white text-[#1e293b] hover:bg-[#f1f5f9] rounded px-3 py-1.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-white"
          >
            {isPaused ? <Play className="w-3.5 h-3.5 text-[#2b60b4]" /> : <Pause className="w-3.5 h-3.5 text-[#2b60b4]" />}
            <span>{isPaused ? 'Resume' : 'Pause'}</span>
          </button>
        )}

        {/* Fullscreen Toggle */}
        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          className="inline-flex items-center justify-center w-8 h-8 rounded bg-white text-[#1e293b] hover:bg-[#f1f5f9] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-white"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>

        {/* Mobile/Tablet Palette Drawer Trigger */}
        <button
          type="button"
          onClick={onOpenMobilePalette}
          aria-label="Open question palette"
          className="lg:hidden inline-flex items-center gap-1 bg-white/15 hover:bg-white/25 text-white rounded px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>Palette</span>
        </button>
      </div>
    </header>
  );
};

interface CbtSectionAndInfoStripProps {
  sections: ExamSection[];
  activeSectionId: string;
  currentQuestion: ActiveExamQuestion;
  questionElapsedSeconds: number;
  showQuestionTimer: boolean;
  language: string;
  syncState: 'saved' | 'saving' | 'offline' | 'error';
  pendingCount: number;
  onSelectSection: (sectionId: string) => void;
  onOpenInstructions: () => void;
  onToggleQuestionTimer: () => void;
  onChangeLanguage: (lang: string) => void;
  onRetrySync: () => void;
}

export const CbtSectionAndInfoStrip: React.FC<CbtSectionAndInfoStripProps> = ({
  sections,
  activeSectionId,
  currentQuestion,
  questionElapsedSeconds,
  showQuestionTimer,
  language,
  syncState,
  pendingCount,
  onSelectSection,
  onOpenInstructions,
  onToggleQuestionTimer,
  onChangeLanguage,
  onRetrySync,
}) => {
  return (
    <div className="shrink-0 bg-white">
      {/* Row 1: Section Tabs + Instructions Info Icon + Language Dropdown */}
      <div className="bg-[#f3f5f8] border-b border-[#dbe2ea] px-3 sm:px-5 flex items-center justify-between gap-3 min-h-[42px] overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0" role="tablist" aria-label="Exam Sections">
          {sections.map((sec) => {
            const isActive = sec.section_id === activeSectionId;
            return (
              <button
                key={sec.section_id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectSection(sec.section_id)}
                className={`relative px-3 py-2.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'text-[#2b60b4]'
                    : 'text-[#475569] hover:text-[#1e293b]'
                }`}
              >
                {sec.section_name}
                {isActive && (
                  <span className="absolute left-0 right-0 bottom-0 h-[2.5px] bg-[#2b60b4]" />
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenInstructions}
            title="View Test Instructions & Marking Scheme"
            aria-label="View test instructions"
            className="ml-1 inline-flex items-center justify-center w-7 h-7 rounded-full text-[#2b60b4] hover:bg-[#e2e8f0] transition-colors shrink-0"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Language Selector */}
        <div className="flex items-center gap-2 shrink-0 py-1">
          <label htmlFor="cbt-language-select" className="sr-only">
            Question Language
          </label>
          <select
            id="cbt-language-select"
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value)}
            className="h-7 rounded border border-[#cbd5e1] bg-white px-2.5 text-xs font-medium text-[#334155] focus:outline-none focus:border-[#2b60b4]"
          >
            <option value="English & Hindi">English &amp; Hindi</option>
            <option value="English">English</option>
            <option value="Hindi">हिन्दी (Hindi)</option>
          </select>
        </div>
      </div>

      {/* Row 2: Question Number, Per-Question Time, Marks, Sync Status */}
      <div className="bg-white border-b border-[#dbe2ea] px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-[13px]">
        <div className="flex items-center gap-3">
          <span className="font-bold text-[#1e293b] tabular-nums">
            Question No. {currentQuestion.question_number}
          </span>
          <span className="hidden sm:inline text-[#94a3b8]">·</span>
          <span className="hidden sm:inline text-[#64748b] text-xs font-medium">
            {currentQuestion.topic}
          </span>
        </div>

        <div className="flex items-center gap-3 sm:gap-5 tabular-nums">
          {/* Save Sync Indicator */}
          {syncState === 'saving' && (
            <span className="text-[11px] font-medium text-[#2b60b4]">Saving...</span>
          )}
          {syncState === 'saved' && (
            <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-medium text-[#15803d]">
              <ShieldCheck className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
          {(syncState === 'offline' || syncState === 'error') && (
            <button
              type="button"
              onClick={onRetrySync}
              className="text-[11px] font-semibold text-[#b45309] underline underline-offset-2 hover:text-[#92400e]"
            >
              {syncState === 'offline'
                ? `Offline (${pendingCount} queued) · Retry`
                : `Sync delayed (${pendingCount}) · Retry`}
            </button>
          )}

          {/* Per-question timer */}
          <div className="flex items-center gap-1.5 text-[#475569] font-medium">
            <span>Qn. Time :</span>
            <span className="font-semibold text-[#1e293b] min-w-[38px]">
              {showQuestionTimer ? formatQuestionTime(questionElapsedSeconds) : '--:--'}
            </span>
            <button
              type="button"
              onClick={onToggleQuestionTimer}
              title={showQuestionTimer ? 'Hide question timer' : 'Show question timer'}
              aria-label={showQuestionTimer ? 'Hide question timer' : 'Show question timer'}
              className="text-[#64748b] hover:text-[#1e293b] p-0.5 rounded"
            >
              {showQuestionTimer ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Marks */}
          <div className="flex items-center gap-1.5 font-semibold">
            <span className="text-[#475569] font-medium">Marks :</span>
            <span className="text-[#15803d]">+{currentQuestion.marks}</span>
            <span className="text-[#cbd5e1]">|</span>
            <span className="text-[#dc2626]">-{currentQuestion.negative_marks}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

interface CbtActionBarProps {
  canGoPrevious: boolean;
  isLastQuestion: boolean;
  hasSelection: boolean;
  isBusy: boolean;
  isPaused: boolean;
  sidebarOpen: boolean;
  onMarkReviewAndNext: () => void;
  onClearResponse: () => void;
  onPrevious: () => void;
  onSaveAndNext: () => void;
  onOpenSubmitDialog: () => void;
}

export const CbtActionBar: React.FC<CbtActionBarProps> = ({
  canGoPrevious,
  isLastQuestion,
  hasSelection,
  isBusy,
  isPaused,
  sidebarOpen,
  onMarkReviewAndNext,
  onClearResponse,
  onPrevious,
  onSaveAndNext,
  onOpenSubmitDialog,
}) => {
  return (
    <footer className="bg-white border-t border-[#dbe2ea] shrink-0 z-20 flex items-stretch">
      {/* Main workspace actions */}
      <div className="flex-1 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isPaused || isBusy}
            onClick={onMarkReviewAndNext}
            className="h-9 px-3 sm:px-4 rounded border border-[#cbd5e1] bg-white text-[#1e293b] hover:bg-[#f8fafc] text-xs sm:text-[13px] font-semibold whitespace-nowrap transition-colors"
          >
            Mark for review &amp; next
          </button>

          <button
            type="button"
            disabled={isPaused || isBusy || !hasSelection}
            onClick={onClearResponse}
            className="h-9 px-3 sm:px-4 rounded border border-[#cbd5e1] bg-white text-[#1e293b] hover:bg-[#f8fafc] text-xs sm:text-[13px] font-semibold whitespace-nowrap transition-colors"
          >
            Clear Response
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isPaused || !canGoPrevious}
            onClick={onPrevious}
            className="inline-flex items-center gap-1 h-9 px-3 sm:px-4 rounded border border-[#cbd5e1] bg-white text-[#1e293b] hover:bg-[#f8fafc] text-xs sm:text-[13px] font-semibold whitespace-nowrap transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          <button
            type="button"
            disabled={isPaused || isBusy}
            onClick={onSaveAndNext}
            className="inline-flex items-center gap-1 h-9 px-4 sm:px-5 rounded bg-[#2b60b4] hover:bg-[#224f96] text-white text-xs sm:text-[13px] font-semibold whitespace-nowrap shadow-xs transition-colors"
          >
            <span>{isLastQuestion ? 'Save Response' : 'Save & Next'}</span>
            {!isLastQuestion && <ChevronRight className="w-4 h-4" />}
          </button>

          {/* Submit button on mobile/tablet or when desktop sidebar is collapsed */}
          <button
            type="button"
            disabled={isBusy}
            onClick={onOpenSubmitDialog}
            className={`${
              sidebarOpen ? 'lg:hidden' : 'inline-flex'
            } items-center justify-center h-9 px-4 rounded bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs sm:text-[13px] font-semibold whitespace-nowrap shadow-xs transition-colors`}
          >
            Submit Test
          </button>
        </div>
      </div>

      {/* Dedicated Submit zone aligned directly under the desktop status sidebar */}
      {sidebarOpen && (
        <div className="hidden lg:flex w-[280px] shrink-0 border-l border-[#dbe2ea] bg-[#f8fafc] px-4 py-2.5 items-center justify-center">
          <button
            type="button"
            disabled={isBusy}
            onClick={onOpenSubmitDialog}
            className="w-full h-9 rounded bg-[#2b60b4] hover:bg-[#224f96] text-white text-[13px] font-semibold whitespace-nowrap shadow-xs transition-colors"
          >
            Submit Test
          </button>
        </div>
      )}
    </footer>
  );
};
