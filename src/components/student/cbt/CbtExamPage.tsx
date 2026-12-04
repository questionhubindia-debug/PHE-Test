import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import type {
  AttemptAnswer,
  AttemptLifecycleState,
  AttemptSessionPayload,
  Profile,
} from '../../../types/database.ts';
import { cbtApi, CbtApiError } from '../../../lib/cbt/cbtApi.ts';
import {
  clearCbtRecovery,
  clearPendingMutation,
  readCbtRecovery,
  saveLastQuestionId,
  savePendingMutation,
} from '../../../lib/cbt/cbtRecovery.ts';
import {
  computeSectionBreakdown,
  computeStatusCounts,
} from '../../../lib/cbt/cbtStatus.ts';
import { CbtInstructionsModal, CbtPauseOverlay, CbtSubmitModal } from './CbtModals.tsx';
import { CbtActionBar, CbtHeader, CbtSectionStrip } from './CbtTopAndBottomBars.tsx';
import { CbtQuestionWorkspace, CbtStatusSidebar } from './CbtWorkspaceAndSidebar.tsx';

interface CbtExamPageProps {
  attemptId: string;
  token: string;
  user: Profile;
  onExitToTests: () => void;
  onSubmitted: (attemptId: string) => void;
  onToast?: (message: string) => void;
}

export const CbtExamPage: React.FC<CbtExamPageProps> = ({
  attemptId,
  token,
  user,
  onExitToTests,
  onSubmitted,
  onToast,
}) => {
  const [session, setSession] = useState<AttemptSessionPayload | null>(null);
  const [lifecycle, setLifecycle] = useState<AttemptLifecycleState | null>(null);
  const [answers, setAnswers] = useState<Record<string, AttemptAnswer>>({});
  const [visitedIds, setVisitedIds] = useState<Set<string>>(() => new Set());
  const [questionTimes, setQuestionTimes] = useState<Record<string, number>>({});
  const [currentIndex, setCurrentIndex] = useState(0);

  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [language, setLanguage] = useState('English');
  const [showQuestionTimer, setShowQuestionTimer] = useState(true);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<'saved' | 'saving' | 'offline' | 'error'>('saved');
  const [pendingCount, setPendingCount] = useState(0);
  const [pauseBusy, setPauseBusy] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const autoSubmitFiredRef = useRef(false);
  const questionEnteredAtRef = useRef<number>(Date.now());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const notify = useCallback(
    (msg: string) => {
      if (onToast) onToast(msg);
    },
    [onToast]
  );

  const syncLifecycleFromServer = useCallback(
    (nextLifecycle: AttemptLifecycleState, serverTimeIso: string) => {
      const serverMs = Date.parse(serverTimeIso);
      if (!Number.isNaN(serverMs)) {
        setServerOffsetMs(serverMs - Date.now());
      }
      setLifecycle(nextLifecycle);
      setRemainingSeconds(nextLifecycle.remaining_seconds);
      setVisitedIds((prev) => {
        const merged = new Set(prev);
        for (const id of nextLifecycle.visited_question_ids) merged.add(id);
        return merged;
      });
    },
    []
  );

  // Flush any queued pending mutations from local recovery storage
  const flushPendingMutations = useCallback(async () => {
    const recovery = readCbtRecovery(attemptId);
    const items = Object.values(recovery.pending);
    setPendingCount(items.length);
    if (items.length === 0) return;

    setSyncState('saving');
    let failedCount = 0;
    for (const item of items) {
      try {
        const res = await cbtApi.saveAnswer(
          attemptId,
          item.question_id,
          {
            selected_option_id: item.selected_option_id,
            marked_for_review: item.marked_for_review,
          },
          token
        );
        clearPendingMutation(attemptId, item.question_id);
        if (isMountedRef.current) {
          setAnswers((prev) => ({ ...prev, [item.question_id]: res.answer }));
          syncLifecycleFromServer(res.lifecycle, res.server_time);
        }
      } catch (err) {
        if (err instanceof CbtApiError && (err.code === 'ATTEMPT_EXPIRED' || err.code === 'ATTEMPT_SUBMITTED')) {
          clearCbtRecovery(attemptId);
          onSubmitted(attemptId);
          return;
        }
        failedCount += 1;
      }
    }

    if (isMountedRef.current) {
      setPendingCount(failedCount);
      setSyncState(
        failedCount === 0 ? 'saved' : typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error'
      );
    }
  }, [attemptId, onSubmitted, syncLifecycleFromServer, token]);

  // Initial authoritative session load + recovery merge
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    cbtApi
      .getSession(attemptId, token)
      .then((data) => {
        if (!active) return;

        // If already submitted or expired on server, hand off directly to results
        if (
          data.attempt.status === 'submitted' ||
          data.lifecycle?.status === 'submitted' ||
          data.lifecycle?.status === 'expired'
        ) {
          clearCbtRecovery(attemptId);
          onSubmitted(attemptId);
          return;
        }

        const serverMs = Date.parse(data.server_time);
        if (!Number.isNaN(serverMs)) {
          setServerOffsetMs(serverMs - Date.now());
        }

        const recovery = readCbtRecovery(attemptId);
        const mergedAnswers: Record<string, AttemptAnswer> = { ...data.answers };
        for (const pending of Object.values(recovery.pending)) {
          const existing = mergedAnswers[pending.question_id];
          if (!existing || Date.parse(pending.updated_at) > Date.parse(existing.updated_at)) {
            mergedAnswers[pending.question_id] = {
              attempt_id: attemptId,
              question_id: pending.question_id,
              selected_option_id: pending.selected_option_id,
              marked_for_review: pending.marked_for_review,
              updated_at: pending.updated_at,
            };
          }
        }

        const initVisited = new Set<string>(data.lifecycle?.visited_question_ids ?? []);
        for (const qid of Object.keys(mergedAnswers)) {
          initVisited.add(qid);
        }

        // Restore exact last question position
        const targetQId =
          recovery.last_question_id ||
          data.lifecycle?.last_question_id ||
          data.questions[0]?.question_id;
        const foundIdx = Math.max(
          0,
          data.questions.findIndex((q) => q.question_id === targetQId)
        );
        if (data.questions[foundIdx]) {
          initVisited.add(data.questions[foundIdx].question_id);
        }

        setSession(data);
        setLifecycle(data.lifecycle ?? null);
        setAnswers(mergedAnswers);
        setVisitedIds(initVisited);
        setQuestionTimes(data.lifecycle?.question_time_seconds ?? {});
        setRemainingSeconds(
          data.lifecycle?.remaining_seconds ?? Math.max(60, data.exam.duration_minutes * 60)
        );
        setLanguage(data.lifecycle?.language || 'English');
        setCurrentIndex(foundIdx);
        questionEnteredAtRef.current = Date.now();
        setPendingCount(Object.keys(recovery.pending).length);
        setLoading(false);

        if (Object.keys(recovery.pending).length > 0) {
          void flushPendingMutations();
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load examination session.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [attemptId, flushPendingMutations, onSubmitted, token]);

  // Network online/offline listeners
  useEffect(() => {
    const handleOnline = () => {
      void flushPendingMutations();
    };
    const handleOffline = () => {
      setSyncState('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushPendingMutations]);

  // Fullscreen state listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Warn before accidental browser refresh/close while active
  useEffect(() => {
    if (!session || session.attempt.status === 'submitted') return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [session]);

  const currentQuestion = session?.questions[currentIndex] ?? null;
  const isPaused = lifecycle?.status === 'paused';

  // Final idempotent submit handler
  const handleFinalSubmit = useCallback(
    async (reason: 'manual' | 'timer_expired' = 'manual') => {
      if (submitting) return;
      setSubmitting(true);
      setSubmitError(null);
      try {
        // Attempt to flush any queued offline mutations before final grading
        await flushPendingMutations();
        await cbtApi.submitAttempt(attemptId, token, reason);
        clearCbtRecovery(attemptId);
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        notify(
          reason === 'timer_expired'
            ? 'Time expired — your exam has been submitted automatically.'
            : 'Exam submitted successfully.'
        );
        onSubmitted(attemptId);
      } catch (err) {
        if (err instanceof CbtApiError && (err.code === 'ATTEMPT_EXPIRED' || err.code === 'ATTEMPT_SUBMITTED')) {
          clearCbtRecovery(attemptId);
          onSubmitted(attemptId);
          return;
        }
        setSubmitError(err instanceof Error ? err.message : 'Unable to submit exam. Please retry.');
        setSubmitting(false);
        if (reason === 'timer_expired') {
          autoSubmitFiredRef.current = false;
        }
      }
    },
    [attemptId, flushPendingMutations, notify, onSubmitted, submitting, token]
  );

  // Authoritative countdown + per-question elapsed seconds tick
  useEffect(() => {
    if (!session || !lifecycle || isPaused || submitting) return;

    const timer = window.setInterval(() => {
      const deadlineMs = Date.parse(lifecycle.deadline_at);
      if (!Number.isNaN(deadlineMs)) {
        const nowServerMs = Date.now() + serverOffsetMs;
        const nextSec = Math.max(0, Math.ceil((deadlineMs - nowServerMs) / 1000));
        setRemainingSeconds(nextSec);

        if (nextSec <= 0 && !autoSubmitFiredRef.current) {
          autoSubmitFiredRef.current = true;
          void handleFinalSubmit('timer_expired');
          return;
        }
      }

      if (currentQuestion) {
        setQuestionTimes((prev) => ({
          ...prev,
          [currentQuestion.question_id]: (prev[currentQuestion.question_id] ?? 0) + 1,
        }));
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [currentQuestion, handleFinalSubmit, isPaused, lifecycle, serverOffsetMs, session, submitting]);

  const computeElapsedDelta = useCallback(() => {
    const delta = Math.max(0, Math.round((Date.now() - questionEnteredAtRef.current) / 1000));
    questionEnteredAtRef.current = Date.now();
    return Math.min(300, delta);
  }, []);

  // Optimistic answer persistence with offline queue fallback
  const persistQuestionState = useCallback(
    async (
      questionId: string,
      selectedOptionId: string | null,
      markedForReview: boolean,
      includeDelta = false
    ) => {
      const updatedAt = new Date().toISOString();
      const optimistic: AttemptAnswer = {
        attempt_id: attemptId,
        question_id: questionId,
        selected_option_id: selectedOptionId,
        marked_for_review: markedForReview,
        updated_at: updatedAt,
      };

      setAnswers((prev) => ({ ...prev, [questionId]: optimistic }));
      setVisitedIds((prev) => {
        const next = new Set(prev);
        next.add(questionId);
        return next;
      });

      savePendingMutation(
        attemptId,
        {
          question_id: questionId,
          selected_option_id: selectedOptionId,
          marked_for_review: markedForReview,
          updated_at: updatedAt,
        },
        questionId
      );

      setSyncState('saving');
      try {
        const res = await cbtApi.saveAnswer(
          attemptId,
          questionId,
          {
            selected_option_id: selectedOptionId,
            marked_for_review: markedForReview,
            time_spent_delta_sec: includeDelta ? computeElapsedDelta() : undefined,
          },
          token
        );
        clearPendingMutation(attemptId, questionId);
        if (isMountedRef.current) {
          setAnswers((prev) => ({ ...prev, [questionId]: res.answer }));
          syncLifecycleFromServer(res.lifecycle, res.server_time);
          const remainingPending = Object.keys(readCbtRecovery(attemptId).pending).length;
          setPendingCount(remainingPending);
          setSyncState(remainingPending === 0 ? 'saved' : 'error');
        }
      } catch (err) {
        if (err instanceof CbtApiError && (err.code === 'ATTEMPT_EXPIRED' || err.code === 'ATTEMPT_SUBMITTED')) {
          clearCbtRecovery(attemptId);
          notify('Exam time expired — your attempt was automatically submitted.');
          onSubmitted(attemptId);
          return;
        }
        if (err instanceof CbtApiError && err.code === 'ATTEMPT_PAUSED') {
          notify('Exam is paused. Resume to save responses.');
          return;
        }
        if (isMountedRef.current) {
          const remainingPending = Object.keys(readCbtRecovery(attemptId).pending).length;
          setPendingCount(remainingPending);
          setSyncState(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
        }
      }
    },
    [attemptId, computeElapsedDelta, notify, onSubmitted, syncLifecycleFromServer, token]
  );

  // Navigate to a question index while recording visit & elapsed seconds
  const navigateToIndex = useCallback(
    (nextIndex: number) => {
      if (!session) return;
      const bounded = Math.max(0, Math.min(session.questions.length - 1, nextIndex));
      const targetQ = session.questions[bounded];
      if (!targetQ) return;

      const prevQId = session.questions[currentIndex]?.question_id ?? null;
      const delta = computeElapsedDelta();

      setCurrentIndex(bounded);
      setVisitedIds((prev) => {
        const next = new Set(prev);
        next.add(targetQ.question_id);
        return next;
      });
      saveLastQuestionId(attemptId, targetQ.question_id);

      void cbtApi
        .recordVisit(
          attemptId,
          {
            question_id: targetQ.question_id,
            previous_question_id: prevQId,
            time_spent_delta_sec: delta,
            language,
          },
          token
        )
        .then((res) => {
          if (isMountedRef.current) {
            syncLifecycleFromServer(res.lifecycle, res.server_time);
          }
        })
        .catch((err) => {
          if (err instanceof CbtApiError && err.code === 'ATTEMPT_EXPIRED') {
            clearCbtRecovery(attemptId);
            onSubmitted(attemptId);
          }
        });
    },
    [attemptId, computeElapsedDelta, currentIndex, language, onSubmitted, session, syncLifecycleFromServer, token]
  );

  // Primary CBT Action Handlers
  const handleSelectOption = (optionId: string) => {
    if (!currentQuestion || isPaused) return;
    const existing = answers[currentQuestion.question_id];
    void persistQuestionState(
      currentQuestion.question_id,
      optionId,
      Boolean(existing?.marked_for_review),
      false
    );
  };

  const handleSaveAndNext = () => {
    if (!currentQuestion || !session || isPaused) return;
    const existing = answers[currentQuestion.question_id];
    // Save & Next clears the review flag so answered items show green (Answered), unanswered show red (Not Answered)
    void persistQuestionState(
      currentQuestion.question_id,
      existing?.selected_option_id ?? null,
      false,
      true
    );
    if (currentIndex < session.questions.length - 1) {
      navigateToIndex(currentIndex + 1);
    } else {
      notify('Response saved. Click Submit Test when ready to finish.');
    }
  };

  const handleSaveAndMarkReview = () => {
    if (!currentQuestion || !session || isPaused) return;
    const existing = answers[currentQuestion.question_id];
    if (!existing?.selected_option_id) {
      notify('Please select an option to use Save & Mark for Review.');
      return;
    }
    void persistQuestionState(
      currentQuestion.question_id,
      existing.selected_option_id,
      true,
      true
    );
    if (currentIndex < session.questions.length - 1) {
      navigateToIndex(currentIndex + 1);
    } else {
      notify('Response saved & marked for review.');
    }
  };

  const handleMarkReviewAndNext = () => {
    if (!currentQuestion || !session || isPaused) return;
    const existing = answers[currentQuestion.question_id];
    void persistQuestionState(
      currentQuestion.question_id,
      existing?.selected_option_id ?? null,
      true,
      true
    );
    if (currentIndex < session.questions.length - 1) {
      navigateToIndex(currentIndex + 1);
    } else {
      notify('Question marked for review.');
    }
  };

  const handleClearResponse = () => {
    if (!currentQuestion || isPaused) return;
    void persistQuestionState(currentQuestion.question_id, null, false, false);
  };

  const handleSelectSection = (sectionId: string) => {
    if (!session) return;
    const idx = session.questions.findIndex((q) => q.section_id === sectionId);
    if (idx >= 0) {
      navigateToIndex(idx);
    }
  };

  const handleSelectQuestionById = (questionId: string) => {
    if (!session) return;
    const idx = session.questions.findIndex((q) => q.question_id === questionId);
    if (idx >= 0) {
      navigateToIndex(idx);
    }
  };

  const handleTogglePause = async () => {
    if (!lifecycle?.pause_allowed || pauseBusy) return;
    setPauseBusy(true);
    try {
      if (isPaused) {
        const res = await cbtApi.resumeAttempt(attemptId, token);
        syncLifecycleFromServer(res.lifecycle, res.server_time);
        questionEnteredAtRef.current = Date.now();
        notify('Exam resumed.');
      } else {
        const res = await cbtApi.pauseAttempt(attemptId, token);
        syncLifecycleFromServer(res.lifecycle, res.server_time);
        notify('Exam paused. Timer locked on server.');
      }
    } catch (err) {
      if (err instanceof CbtApiError && err.code === 'ATTEMPT_EXPIRED') {
        clearCbtRecovery(attemptId);
        onSubmitted(attemptId);
        return;
      }
      notify(err instanceof Error ? err.message : 'Unable to update pause state.');
    } finally {
      setPauseBusy(false);
    }
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen?.()
        .catch(() => notify('Fullscreen is restricted by the browser preview frame.'));
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleChangeLanguage = (nextLang: string) => {
    setLanguage(nextLang);
    if (currentQuestion) {
      void cbtApi
        .recordVisit(attemptId, { question_id: currentQuestion.question_id, language: nextLang }, token)
        .catch(() => {});
    }
  };

  const counts = useMemo(
    () =>
      session
        ? computeStatusCounts(session.questions, answers, visitedIds)
        : { answered: 0, not_answered: 0, not_visited: 0, marked_for_review: 0, answered_marked: 0, total: 0 },
    [answers, session, visitedIds]
  );

  const sectionSummaries = useMemo(
    () =>
      session
        ? computeSectionBreakdown(session.questions, session.exam.sections, answers, visitedIds)
        : [],
    [answers, session, visitedIds]
  );

  if (loading) {
    return (
      <div className="h-screen w-screen bg-[#f5f8fc] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-7 h-7 text-[#2b60b4] animate-spin" />
        <p className="text-sm font-semibold text-[#1e293b]">
          Loading secure CBT examination workspace...
        </p>
        <p className="text-xs text-[#64748b]">
          Verifying server timer and restoring saved responses
        </p>
      </div>
    );
  }

  if (loadError || !session || !currentQuestion) {
    return (
      <div className="h-screen w-screen bg-[#f5f8fc] flex items-center justify-center p-6">
        <div className="bg-white border border-[#dbe2ea] rounded-xl max-w-md w-full p-6 text-center space-y-4 shadow-sm">
          <div className="w-11 h-11 rounded-full bg-[#fef2f2] text-[#b91c1c] mx-auto flex items-center justify-center">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#0f172a]">Unable to open exam session</h2>
            <p className="text-xs text-[#64748b] leading-relaxed">
              {loadError || 'This exam session could not be restored.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onExitToTests}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded bg-[#2b60b4] hover:bg-[#224f96] text-white text-xs font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Test Series</span>
          </button>
        </div>
      </div>
    );
  }

  const currentAnswer = answers[currentQuestion.question_id];

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-white text-[#1e293b]">
      {/* 1. Top Navy Utility Bar + Brand & Candidate Info Header Band */}
      <CbtHeader
        candidateName={user.full_name}
        examName={session.exam.exam_name}
        subjectName={currentQuestion.section_name || currentQuestion.topic}
        remainingSeconds={remainingSeconds}
        language={language}
        syncState={syncState}
        pendingCount={pendingCount}
        pauseAllowed={Boolean(lifecycle?.pause_allowed)}
        isPaused={isPaused}
        pauseBusy={pauseBusy}
        isFullscreen={isFullscreen}
        onExitToTests={onExitToTests}
        onOpenInstructions={() => setInstructionsOpen(true)}
        onChangeLanguage={handleChangeLanguage}
        onRetrySync={() => void flushPendingMutations()}
        onTogglePause={() => void handleTogglePause()}
        onToggleFullscreen={handleToggleFullscreen}
        onOpenMobilePalette={() => setMobileDrawerOpen(true)}
      />

      {/* 2. Main Body: Left Workspace + NTA Action Buttons & Right Collapsible Palette Sidebar */}
      <div className="flex-1 min-h-0 flex overflow-hidden bg-white">
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden bg-white">
          <CbtSectionStrip
            sections={session.exam.sections}
            activeSectionId={currentQuestion.section_id}
            onSelectSection={handleSelectSection}
          />

          <CbtQuestionWorkspace
            question={currentQuestion}
            language={language}
            selectedOptionId={currentAnswer?.selected_option_id ?? null}
            isMarkedForReview={Boolean(currentAnswer?.marked_for_review)}
            questionElapsedSeconds={questionTimes[currentQuestion.question_id] ?? 0}
            showQuestionTimer={showQuestionTimer}
            disabled={isPaused || submitting}
            onToggleQuestionTimer={() => setShowQuestionTimer((v) => !v)}
            onSelectOption={handleSelectOption}
          />

          <CbtActionBar
            canGoPrevious={currentIndex > 0}
            canGoNext={currentIndex < session.questions.length - 1}
            hasSelection={Boolean(currentAnswer?.selected_option_id)}
            isBusy={submitting}
            isPaused={isPaused}
            onSaveAndNext={handleSaveAndNext}
            onClearResponse={handleClearResponse}
            onSaveAndMarkReview={handleSaveAndMarkReview}
            onMarkReviewAndNext={handleMarkReviewAndNext}
            onPrevious={() => navigateToIndex(currentIndex - 1)}
            onNext={() => navigateToIndex(currentIndex + 1)}
            onOpenSubmitDialog={() => {
              setSubmitError(null);
              setSubmitModalOpen(true);
            }}
          />
        </main>

        <CbtStatusSidebar
          questions={session.questions}
          sections={session.exam.sections}
          activeSectionId={currentQuestion.section_id}
          currentQuestionId={currentQuestion.question_id}
          answers={answers}
          visitedIds={visitedIds}
          counts={counts}
          sidebarOpen={sidebarOpen}
          mobileDrawerOpen={mobileDrawerOpen}
          onToggleDesktopSidebar={() => setSidebarOpen((v) => !v)}
          onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
          onSelectQuestion={handleSelectQuestionById}
        />
      </div>

      {/* 3. Institutional Deep Navy Footer Strip */}
      <footer className="h-7 bg-[#0b3564] text-white/90 text-[11px] flex items-center justify-center shrink-0 px-4 select-none">
        <span>&copy; Kinesis PE CBT &middot; Computer-Based Examination Interface</span>
      </footer>

      {/* 4. In-App Modals & Pause Overlay */}
      <CbtInstructionsModal
        open={instructionsOpen}
        exam={session.exam}
        pauseAllowed={Boolean(lifecycle?.pause_allowed)}
        maxPauses={lifecycle?.max_pauses ?? 3}
        onClose={() => setInstructionsOpen(false)}
      />

      <CbtSubmitModal
        open={submitModalOpen}
        examName={session.exam.exam_name}
        sectionSummaries={sectionSummaries}
        totals={counts}
        submitting={submitting}
        errorMessage={submitError}
        onCancel={() => setSubmitModalOpen(false)}
        onConfirmSubmit={() => void handleFinalSubmit('manual')}
      />

      {isPaused && lifecycle && (
        <CbtPauseOverlay
          examName={session.exam.exam_name}
          remainingSeconds={remainingSeconds}
          pauseCount={lifecycle.pause_count}
          maxPauses={lifecycle.max_pauses}
          resuming={pauseBusy}
          onResume={() => void handleTogglePause()}
        />
      )}
    </div>
  );
};
