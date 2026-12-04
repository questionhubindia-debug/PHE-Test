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

  return (
    <header className="shrink-0 z-20 bg-white border-b border-[#cbd5e1] shadow-2xs">
      {/* 1. Slim Deep Navy Top Utility Strip (authentic NTA top bar) */}
      <div className="h-7 bg-[#0b3564] text-white px-3 sm:px-5 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-3">
          {syncState === 'saving' && (
            <span className="text-sky-200 font-medium">Saving response...</span>
          )}
          {syncState === 'saved' && (
            <span className="hidden sm:inline-flex items-center gap-1 text-emerald-200 font-medium">
              <ShieldCheck className="w-3 h-3" />
              Saved
            </span>
          )}
          {(syncState === 'offline' || syncState === 'error') && (
            <button
              type="button"
              onClick={onRetrySync}
              className="text-amber-200 font-semibold underline underline-offset-2 hover:text-white"
            >
              {syncState === 'offline'
                ? `Offline (${pendingCount} queued) · Retry`
                : `Sync delayed (${pendingCount}) · Retry`}
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          {pauseAllowed && (
            <button
              type="button"
              disabled={pauseBusy}
              onClick={onTogglePause}
              className="inline-flex items-center gap-1 text-white/90 hover:text-white font-medium whitespace-nowrap"
            >
              {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{isPaused ? 'Resume' : 'Pause'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenInstructions}
            className="inline-flex items-center gap-1 text-white/90 hover:text-white font-medium whitespace-nowrap"
          >
            <Info className="w-3 h-3" />
            <span className="hidden sm:inline">Instructions</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="inline-flex items-center gap-1 text-white/90 hover:text-white font-medium whitespace-nowrap"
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
            className="lg:hidden inline-flex items-center gap-1 bg-white/15 hover:bg-white/25 text-white rounded-[2px] px-2 py-0.5 font-semibold whitespace-nowrap"
          >
            <LayoutGrid className="w-3 h-3" />
            <span>Palette</span>
          </button>
        </div>
      </div>

      {/* 2. White Brand + Candidate Metadata + Language Band */}
      <div className="px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 bg-gradient-to-b from-white to-[#f8fafc]">
        {/* Left: Kinesis PE CBT Institutional Mark + Candidate Profile Block */}
        <div className="flex flex-wrap items-center gap-4 sm:gap-7 min-w-0 flex-1">
          {/* Clean Brand Emblem */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#ea580c] to-[#16a34a] flex items-center justify-center shadow-2xs border-2 border-white ring-1 ring-[#cbd5e1]">
              <Check className="w-5 h-5 text-white stroke-[3]" />
            </div>
            <div className="leading-tight">
              <div className="text-[14px] sm:text-[15px] font-extrabold tracking-tight text-[#0b3564]">
                Kinesis PE CBT
              </div>
              <div className="inline-block bg-[#3da83d] text-white text-[9.5px] font-bold px-1.5 py-[1px] rounded-[2px] italic tracking-wide mt-0.5">
                Computer Based Assessment
              </div>
            </div>
          </div>

          {/* Candidate Photo Frame + Key-Value Exam Details */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="hidden xs:flex sm:flex w-[58px] h-[58px] border border-[#cbd5e1] bg-[#f8fafc] rounded-[2px] items-center justify-center text-[#475569] shrink-0"
              aria-hidden="true"
            >
              <User className="w-9 h-9 fill-[#475569]/80 text-[#475569]" />
            </div>

            <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-[12px] sm:text-[12.5px] leading-snug min-w-0">
              <span className="text-[#475569] font-medium whitespace-nowrap">Candidate Name</span>
              <span className="text-[#64748b] font-semibold">:</span>
              <span className="font-bold text-[#c2410c] truncate max-w-[200px] sm:max-w-[260px]" title={candidateName}>
                {candidateName}
              </span>

              <span className="text-[#475569] font-medium whitespace-nowrap">Exam Name</span>
              <span className="text-[#64748b] font-semibold">:</span>
              <span className="font-bold text-[#1d4ed8] truncate max-w-[200px] sm:max-w-[340px]" title={examName}>
                {examName}
              </span>

              <span className="text-[#475569] font-medium whitespace-nowrap">Subject Name</span>
              <span className="text-[#64748b] font-semibold">:</span>
              <span className="font-bold text-[#1d4ed8] truncate max-w-[200px] sm:max-w-[280px]" title={subjectName}>
                {subjectName}
              </span>

              <span className="text-[#475569] font-medium whitespace-nowrap">Remaining Time</span>
              <span className="text-[#64748b] font-semibold">:</span>
              <div>
                <span
                  aria-live="polite"
                  aria-label={`Remaining time ${formatClockHms(remainingSeconds)}`}
                  className={`inline-block rounded-full px-2.5 py-[1px] text-[12px] font-bold text-white tabular-nums tracking-wide ${
                    isCritical
                      ? 'bg-[#dc2626] animate-pulse'
                      : isWarning
                      ? 'bg-[#d97706]'
                      : 'bg-[#0ea5e9]'
                  }`}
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
            className="h-8 w-44 sm:w-52 rounded-[2px] border border-[#cbd5e1] bg-white px-2.5 text-xs font-medium text-[#334155] focus:outline-none focus:border-[#0b3564]"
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
    <div className="bg-[#f1f5f9] border-b border-[#cbd5e1] px-4 sm:px-6 flex items-center gap-1 overflow-x-auto shrink-0">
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
    <div className="shrink-0 bg-white px-4 sm:px-8 pb-3 pt-2 space-y-2.5">
      {/* Primary Action Strip: SAVE & NEXT | CLEAR | SAVE & MARK FOR REVIEW | MARK FOR REVIEW & NEXT */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={isPaused || isBusy}
          onClick={onSaveAndNext}
          className="h-8 px-3.5 rounded-[3px] bg-[#5cb85c] hover:bg-[#4cae4c] text-white text-[11.5px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors shadow-2xs"
        >
          Save &amp; Next
        </button>

        <button
          type="button"
          disabled={isPaused || isBusy || !hasSelection}
          onClick={onClearResponse}
          className="h-8 px-3.5 rounded-[3px] border border-[#cbd5e1] bg-white hover:bg-[#f8fafc] text-[#334155] text-[11.5px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors"
        >
          Clear
        </button>

        <button
          type="button"
          disabled={isPaused || isBusy}
          onClick={onSaveAndMarkReview}
          className="h-8 px-3.5 rounded-[3px] bg-[#f0ad4e] hover:bg-[#ec971f] text-white text-[11.5px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors shadow-2xs"
        >
          Save &amp; Mark for Review
        </button>

        <button
          type="button"
          disabled={isPaused || isBusy}
          onClick={onMarkReviewAndNext}
          className="h-8 px-3.5 rounded-[3px] bg-[#337ab7] hover:bg-[#286090] text-white text-[11.5px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors shadow-2xs"
        >
          Mark for Review &amp; Next
        </button>
      </div>

      {/* Secondary Navigation Strip: << BACK | NEXT >> ... SUBMIT */}
      <div className="bg-[#f1f4f7] border border-[#e2e8f0] px-3 py-2 flex items-center justify-between gap-2 rounded-[2px]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isPaused || !canGoPrevious}
            onClick={onPrevious}
            className="h-7 px-3 rounded-[2px] border border-[#cbd5e1] bg-white hover:bg-[#f8fafc] text-[#334155] text-[11px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors"
          >
            &lt;&lt; Back
          </button>

          <button
            type="button"
            disabled={isPaused || !canGoNext}
            onClick={onNext}
            className="h-7 px-3 rounded-[2px] border border-[#cbd5e1] bg-white hover:bg-[#f8fafc] text-[#334155] text-[11px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors"
          >
            Next &gt;&gt;
          </button>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={onOpenSubmitDialog}
          className="h-7 px-4 rounded-[3px] bg-[#5cb85c] hover:bg-[#4cae4c] text-white text-[11.5px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors shadow-2xs"
        >
          Submit
        </button>
      </div>
    </div>
  );
});
