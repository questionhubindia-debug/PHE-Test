import React from 'react';
import {
  Check,
  Home,
  Info,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { ExamSection } from '../../../types/database.ts';
import { formatClockHms } from '../../../lib/cbt/cbtStatus.ts';

interface CbtHeaderProps {
  candidateName: string;
  examName: string;
  subjectName: string;
  remainingSeconds: number;
  answeredCount: number;
  totalQuestions: number;
  language: string;
  syncState: 'saved' | 'saving' | 'offline' | 'error';
  pendingCount: number;
  pauseAllowed: boolean;
  isPaused: boolean;
  pauseBusy: boolean;
  isFullscreen: boolean;
  onExitToTests: () => void;
  onOpenInstructions: () => void;
  onChangeLanguage: (lang: string) => void;
  onRetrySync: () => void;
  onTogglePause: () => void;
  onToggleFullscreen: () => void;
  onOpenMobilePalette: () => void;
}

export const CbtHeader: React.FC<CbtHeaderProps> = ({
  candidateName,
  examName,
  subjectName,
  remainingSeconds,
  answeredCount,
  totalQuestions,
  language,
  syncState,
  pendingCount,
  pauseAllowed,
  isPaused,
  pauseBusy,
  isFullscreen,
  onExitToTests,
  onOpenInstructions,
  onChangeLanguage,
  onRetrySync,
  onTogglePause,
  onToggleFullscreen,
  onOpenMobilePalette,
}) => {
  const isCritical = remainingSeconds <= 60;
  const isWarning = !isCritical && remainingSeconds <= 300;
  const timerColorClass = isCritical
    ? 'bg-[#dc2626] animate-pulse'
    : isWarning
    ? 'bg-[#d97706]'
    : 'bg-[#0ea5e9]';

  return (
    <header className="shrink-0 z-20 bg-white border-b border-[#cbd5e1] shadow-2xs">
      {/* 1. Slim Deep Navy Top Utility Strip (authentic NTA top bar) */}
      <div className="min-h-8 sm:h-7 bg-[#0b3564] text-white px-2.5 sm:px-5 py-1 sm:py-0 flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          {syncState === 'saving' && (
            <span className="text-sky-200 font-medium truncate">Saving...</span>
          )}
          {syncState === 'saved' && (
            <span className="inline-flex items-center gap-1 text-emerald-200 font-medium whitespace-nowrap">
              <ShieldCheck className="w-3 h-3 shrink-0" />
              <span>Saved</span>
            </span>
          )}
          {(syncState === 'offline' || syncState === 'error') && (
            <button
              type="button"
              onClick={onRetrySync}
              className="text-amber-200 font-semibold underline underline-offset-2 hover:text-white truncate"
            >
              {syncState === 'offline'
                ? `Offline (${pendingCount}) · Retry`
                : `Sync (${pendingCount}) · Retry`}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
          {pauseAllowed && (
            <button
              type="button"
              disabled={pauseBusy}
              onClick={onTogglePause}
              className="inline-flex items-center gap-1 text-white/95 hover:text-white font-medium whitespace-nowrap"
            >
              {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{isPaused ? 'Resume' : 'Pause'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenInstructions}
            aria-label="Exam Instructions"
            className="inline-flex items-center gap-1 text-white/95 hover:text-white font-medium whitespace-nowrap"
          >
            <Info className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
            <span className="hidden sm:inline">Instructions</span>
            <span className="sm:hidden">Info</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="hidden sm:inline-flex items-center gap-1 text-white/90 hover:text-white font-medium whitespace-nowrap"
          >
            {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            <span className="hidden md:inline">{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
          </button>

          <button
            type="button"
            onClick={onExitToTests}
            className="inline-flex items-center gap-1 text-white hover:text-sky-200 font-semibold whitespace-nowrap"
          >
            <Home className="w-3 h-3" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={onOpenMobilePalette}
            aria-label="Open question palette"
            className="lg:hidden inline-flex items-center gap-1 bg-white/15 hover:bg-white/25 text-white rounded-[2px] px-2 py-0.5 font-semibold whitespace-nowrap tabular-nums"
          >
            <LayoutGrid className="w-3 h-3" />
            <span>
              Palette ({answeredCount}/{totalQuestions})
            </span>
          </button>
        </div>
      </div>

      {/* 2a. Compact Mobile Exam Header Band (< 640px) — keeps maximum vertical space for questions */}
      <div className="flex sm:hidden flex-col gap-1.5 px-3 py-2 bg-gradient-to-b from-white to-[#f8fafc]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#ea580c] to-[#16a34a] flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 text-white stroke-[3]" />
            </div>
            <div className="min-w-0">
              <div className="text-[12px] font-extrabold text-[#0b3564] truncate">
                thephysicaleducation.in
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              aria-live="polite"
              aria-label={`Remaining time ${formatClockHms(remainingSeconds)}`}
              className={`inline-block rounded-full px-2.5 py-0.5 text-[11.5px] font-bold text-white tabular-nums tracking-wide ${timerColorClass}`}
            >
              {formatClockHms(remainingSeconds)}
            </span>

            <label htmlFor="cbt-language-select-mobile" className="sr-only">
              Question Language
            </label>
            <select
              id="cbt-language-select-mobile"
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value)}
              className="h-7 rounded-[2px] border border-[#cbd5e1] bg-white px-1.5 text-[11px] font-semibold text-[#334155] focus:outline-none focus:border-[#0b3564]"
            >
              <option value="English">EN</option>
              <option value="Hindi">हिन्दी</option>
              <option value="English & Hindi">EN + हि</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] leading-tight">
          <span className="font-bold text-[#1d4ed8] truncate" title={examName}>
            {examName}
          </span>
          <span className="text-[#c2410c] font-semibold truncate shrink-0 max-w-[40%]" title={candidateName}>
            {candidateName}
          </span>
        </div>
      </div>

      {/* 2b. Desktop/Tablet Authentic NTA Brand + Candidate Metadata + Language Band (>= 640px) */}
      <div className="hidden sm:flex px-6 py-2.5 flex-wrap items-center justify-between gap-4 bg-gradient-to-b from-white to-[#f8fafc]">
        {/* Left: thephysicaleducation.in Institutional Mark + Candidate Profile Block */}
        <div className="flex flex-wrap items-center gap-5 lg:gap-7 min-w-0 flex-1">
          {/* Clean Brand Emblem */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#ea580c] to-[#16a34a] flex items-center justify-center shadow-2xs border-2 border-white ring-1 ring-[#cbd5e1]">
              <Check className="w-5 h-5 text-white stroke-[3]" />
            </div>
            <div className="leading-tight">
              <div className="text-[14.5px] font-extrabold tracking-tight text-[#0b3564]">
                thephysicaleducation.in
              </div>
              <div className="inline-block bg-[#3da83d] text-white text-[9.5px] font-bold px-1.5 py-[1px] rounded-[2px] italic tracking-wide mt-0.5">
                Computer Based Assessment
              </div>
            </div>
          </div>

          {/* Candidate Photo Frame + Key-Value Exam Details */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex w-[58px] h-[58px] border border-[#cbd5e1] bg-[#f8fafc] rounded-[2px] items-center justify-center text-[#475569] shrink-0"
              aria-hidden="true"
            >
              <User className="w-9 h-9 fill-[#475569]/80 text-[#475569]" />
            </div>

            <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-[12.5px] leading-snug min-w-0">
              <span className="text-[#475569] font-medium whitespace-nowrap">Candidate Name</span>
              <span className="text-[#64748b] font-semibold">:</span>
              <span className="font-bold text-[#c2410c] truncate max-w-[260px]" title={candidateName}>
                {candidateName}
              </span>

              <span className="text-[#475569] font-medium whitespace-nowrap">Exam Name</span>
              <span className="text-[#64748b] font-semibold">:</span>
              <span className="font-bold text-[#1d4ed8] truncate max-w-[340px]" title={examName}>
                {examName}
              </span>

              <span className="text-[#475569] font-medium whitespace-nowrap">Subject Name</span>
              <span className="text-[#64748b] font-semibold">:</span>
              <span className="font-bold text-[#1d4ed8] truncate max-w-[280px]" title={subjectName}>
                {subjectName}
              </span>

              <span className="text-[#475569] font-medium whitespace-nowrap">Remaining Time</span>
              <span className="text-[#64748b] font-semibold">:</span>
              <div>
                <span
                  aria-live="polite"
                  aria-label={`Remaining time ${formatClockHms(remainingSeconds)}`}
                  className={`inline-block rounded-full px-2.5 py-[1px] text-[12px] font-bold text-white tabular-nums tracking-wide ${timerColorClass}`}
                >
                  {formatClockHms(remainingSeconds)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Language Dropdown Selector */}
        <div className="flex items-center gap-2 shrink-0 ml-auto">
          <label htmlFor="cbt-language-select" className="sr-only">
            Question Language
          </label>
          <select
            id="cbt-language-select"
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value)}
            className="h-8 w-52 rounded-[2px] border border-[#cbd5e1] bg-white px-2.5 text-xs font-medium text-[#334155] focus:outline-none focus:border-[#0b3564]"
          >
            <option value="English">English</option>
            <option value="Hindi">हिन्दी (Hindi)</option>
            <option value="English & Hindi">English &amp; Hindi</option>
          </select>
        </div>
      </div>
    </header>
  );
};

interface CbtSectionStripProps {
  sections: ExamSection[];
  activeSectionId: string;
  onSelectSection: (sectionId: string) => void;
}

export const CbtSectionStrip: React.FC<CbtSectionStripProps> = React.memo(({
  sections,
  activeSectionId,
  onSelectSection,
}) => {
  if (sections.length <= 1) return null;

  return (
    <div className="bg-[#f1f5f9] border-b border-[#cbd5e1] px-3 sm:px-6 flex items-center gap-1 overflow-x-auto shrink-0">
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
              className={`relative px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isActive ? 'text-[#0b3564] bg-white border-x border-t border-[#cbd5e1] rounded-t-[3px] -mb-px' : 'text-[#475569] hover:text-[#0f172a]'
              }`}
            >
              {sec.section_name}
            </button>
          );
        })}
      </div>
    </div>
  );
});

interface CbtActionBarProps {
  canGoPrevious: boolean;
  canGoNext: boolean;
  hasSelection: boolean;
  isBusy: boolean;
  isPaused: boolean;
  onSaveAndNext: () => void;
  onClearResponse: () => void;
  onSaveAndMarkReview: () => void;
  onMarkReviewAndNext: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onOpenSubmitDialog: () => void;
}

export const CbtActionBar: React.FC<CbtActionBarProps> = React.memo(({
  canGoPrevious,
  canGoNext,
  hasSelection,
  isBusy,
  isPaused,
  onSaveAndNext,
  onClearResponse,
  onSaveAndMarkReview,
  onMarkReviewAndNext,
  onPrevious,
  onNext,
  onOpenSubmitDialog,
}) => {
  return (
    <div className="shrink-0 bg-white border-t border-[#e2e8f0] sm:border-t-0 px-3 sm:px-8 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-3 space-y-2 sm:space-y-2.5">
      {/* Primary Action Strip: 2x2 grid on phones, authentic inline NTA row on desktop */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          disabled={isPaused || isBusy}
          onClick={onSaveAndNext}
          className="h-9 sm:h-8 px-2.5 sm:px-3.5 rounded-[3px] bg-[#5cb85c] hover:bg-[#4cae4c] text-white text-[11px] sm:text-[11.5px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors shadow-2xs"
        >
          Save &amp; Next
        </button>

        <button
          type="button"
          disabled={isPaused || isBusy || !hasSelection}
          onClick={onClearResponse}
          className="h-9 sm:h-8 px-2.5 sm:px-3.5 rounded-[3px] border border-[#cbd5e1] bg-white hover:bg-[#f8fafc] text-[#334155] text-[11px] sm:text-[11.5px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors disabled:opacity-50"
        >
          Clear
        </button>

        <button
          type="button"
          disabled={isPaused || isBusy}
          onClick={onSaveAndMarkReview}
          className="h-9 sm:h-8 px-2 sm:px-3.5 rounded-[3px] bg-[#f0ad4e] hover:bg-[#ec971f] text-white text-[10.5px] sm:text-[11.5px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors shadow-2xs truncate"
        >
          <span className="sm:hidden">Save &amp; Mark</span>
          <span className="hidden sm:inline">Save &amp; Mark for Review</span>
        </button>

        <button
          type="button"
          disabled={isPaused || isBusy}
          onClick={onMarkReviewAndNext}
          className="h-9 sm:h-8 px-2 sm:px-3.5 rounded-[3px] bg-[#337ab7] hover:bg-[#286090] text-white text-[10.5px] sm:text-[11.5px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors shadow-2xs truncate"
        >
          <span className="sm:hidden">Mark &amp; Next</span>
          <span className="hidden sm:inline">Mark for Review &amp; Next</span>
        </button>
      </div>

      {/* Secondary Navigation Strip: << BACK | NEXT >> ... SUBMIT */}
      <div className="bg-[#f1f4f7] border border-[#e2e8f0] px-2.5 sm:px-3 py-1.5 sm:py-2 flex items-center justify-between gap-2 rounded-[2px]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isPaused || !canGoPrevious}
            onClick={onPrevious}
            className="h-8 sm:h-7 px-3 rounded-[2px] border border-[#cbd5e1] bg-white hover:bg-[#f8fafc] text-[#334155] text-[11px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors disabled:opacity-50"
          >
            &lt;&lt; Back
          </button>

          <button
            type="button"
            disabled={isPaused || !canGoNext}
            onClick={onNext}
            className="h-8 sm:h-7 px-3 rounded-[2px] border border-[#cbd5e1] bg-white hover:bg-[#f8fafc] text-[#334155] text-[11px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors disabled:opacity-50"
          >
            Next &gt;&gt;
          </button>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={onOpenSubmitDialog}
          className="h-8 sm:h-7 px-4 sm:px-5 rounded-[3px] bg-[#5cb85c] hover:bg-[#4cae4c] text-white text-[11.5px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors shadow-2xs"
        >
          Submit
        </button>
      </div>
    </div>
  );
});
