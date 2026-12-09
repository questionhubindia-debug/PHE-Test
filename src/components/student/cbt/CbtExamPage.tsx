import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import type {
  AttemptAnswer,
  AttemptLifecycleState,
  AttemptReviewPayload,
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
  initialSession?: AttemptSessionPayload | null;
  onExitToTests: () => void;
  onSubmitted: (attemptId: string, prefetchedReview?: AttemptReviewPayload | null) => void;
  onToast?: (message: string) => void;
}

export const CbtExamPage: React.FC<CbtExamPageProps> = ({
  attemptId,
  token,
  user,
  initialSession = null,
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

  const [loading, setLoading] = useState(() => !initialSession);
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

  // Refs prevent unstable parent callbacks or rapid async responses from ever triggering full reloads or stale overwrites
  const onSubmittedRef = useRef(onSubmitted);
  const onToastRef = useRef(onToast);
  onSubmittedRef.current = onSubmitted;
  onToastRef.current = onToast;

  const initialSessionRef = useRef(initialSession);
  const autoSubmitFiredRef = useRef(false);
  const questionEnteredAtRef = useRef<number>(Date.now());
  const isMountedRef = useRef(true);
  const answerSeqRef = useRef<Record<string, number>>({});
  const optionDebounceTimersRef = useRef<Record<string, number>>({});
  const visitDebounceTimerRef = useRef<number | null>(null);
  const inFlightSavesRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      for (const timerId of Object.values(optionDebounceTimersRef.current)) {
        window.clearTimeout(timerId);
      }
      optionDebounceTimersRef.current = {};
      if (visitDebounceTimerRef.current !== null) {
        window.clearTimeout(visitDebounceTimerRef.current);
      }
    };
  }, []);

  const notify = useCallback((msg: string) => {
    onToastRef.current?.(msg);
  }, []);

  const syncClockAndLifecycle = useCallback(
    (nextLifecycle: AttemptLifecycleState, serverTimeIso: string, updateTimer = false) => {
      const serverMs = Date.parse(serverTimeIso);
      if (!Number.isNaN(serverMs)) {
        setServerOffsetMs(serverMs - Date.now());
      }
      setLifecycle(nextLifecycle);
      if (updateTimer) {
        setRemainingSeconds(nextLifecycle.remaining_seconds);
      }
    },
    []
  );

  // Flush any queued pending mutations from local recovery storage
  const flushPendingMutations = useCallback(async () => {
    // Cancel any debounced saves first since pending mutations already have the latest optimistic values
    for (const timerId of Object.values(optionDebounceTimersRef.current)) {
      window.clearTimeout(timerId);
    }
    optionDebounceTimersRef.current = {};

    const recovery = readCbtRecovery(attemptId);
    const items = Object.values(recovery.pending);
    setPendingCount(items.length);
    if (items.length === 0) return;

    setSyncState('saving');
    let failedCount = 0;
    let expiredOrSubmitted = false;

    const results = await Promise.all(
      items.map(async (item): Promise<{ lifecycle: AttemptLifecycleState; serverTime: string } | null> => {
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
          return { lifecycle: res.lifecycle, serverTime: res.server_time };
        } catch (err) {
          if (err instanceof CbtApiError && (err.code === 'ATTEMPT_EXPIRED' || err.code === 'ATTEMPT_SUBMITTED')) {
            expiredOrSubmitted = true;
            return null;
          }
          failedCount += 1;
          return null;
        }
      })
    );

    if (expiredOrSubmitted) {
      clearCbtRecovery(attemptId);
      onSubmittedRef.current(attemptId);
      return;
    }

    if (isMountedRef.current) {
      const latestClock = [...results].reverse().find((r): r is { lifecycle: AttemptLifecycleState; serverTime: string } => r !== null);
      if (latestClock) {
        syncClockAndLifecycle(latestClock.lifecycle, latestClock.serverTime, false);
      }
      setPendingCount(failedCount);
      setSyncState(
        failedCount === 0 ? 'saved' : typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error'
      );
    }
  }, [attemptId, syncClockAndLifecycle, token]);

  const hydrateSession = useCallback(
    (data: AttemptSessionPayload) => {
      // If already submitted or expired on server, hand off directly to results
      if (
        data.attempt.status === 'submitted' ||
        data.lifecycle?.status === 'submitted' ||
        data.lifecycle?.status === 'expired'
      ) {
        clearCbtRecovery(attemptId);
        onSubmittedRef.current(attemptId);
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
    },
    [attemptId, flushPendingMutations]
  );

  // Initial authoritative session load — ONLY runs when attemptId or token changes (never on toast/parent re-render!)
  useEffect(() => {
    let active = true;
    const prefetched = initialSessionRef.current;
    if (prefetched && prefetched.attempt.attempt_id === attemptId && prefetched.lifecycle) {
      initialSessionRef.current = null;
      hydrateSession(prefetched);
      return;
    }

    setLoading(true);
    setLoadError(null);

    cbtApi
      .getSession(attemptId, token)
      .then((data) => {
        if (!active) return;
        hydrateSession(data);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load examination session.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [attemptId, token, hydrateSession]);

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
        // Cancel any in-flight option debounce timers so final state is captured
        for (const timerId of Object.values(optionDebounceTimersRef.current)) {
          window.clearTimeout(timerId);
        }
        optionDebounceTimersRef.current = {};

        // Merge local state + pending recovery mutations into a single atomic batch for submitAttempt
        const recovery = readCbtRecovery(attemptId);
        const finalAnswerMap = new Map<
          string,
          { question_id: string; selected_option_id: string | null; marked_for_review: boolean }
        >();
        for (const ans of Object.values(answers)) {
          if (ans.selected_option_id !== null || ans.marked_for_review) {
            finalAnswerMap.set(ans.question_id, {
              question_id: ans.question_id,
              selected_option_id: ans.selected_option_id,
              marked_for_review: Boolean(ans.marked_for_review),
            });
          }
        }
        for (const pending of Object.values(recovery.pending)) {
          finalAnswerMap.set(pending.question_id, {
            question_id: pending.question_id,
            selected_option_id: pending.selected_option_id,
            marked_for_review: Boolean(pending.marked_for_review),
          });
        }

        const submitRes = await cbtApi.submitAttempt(
          attemptId,
          token,
          reason,
          Array.from(finalAnswerMap.values())
        );
        clearCbtRecovery(attemptId);
        setPendingCount(0);
        setSyncState('saved');
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        notify(
          reason === 'timer_expired'
            ? 'Time expired — your exam has been submitted automatically.'
            : 'Exam submitted successfully.'
        );
        onSubmittedRef.current(attemptId, submitRes.review ?? null);
      } catch (err) {
        if (err instanceof CbtApiError && (err.code === 'ATTEMPT_EXPIRED' || err.code === 'ATTEMPT_SUBMITTED')) {
          clearCbtRecovery(attemptId);
          onSubmittedRef.current(attemptId);
          return;
        }
        setSubmitError(err instanceof Error ? err.message : 'Unable to submit exam. Please retry.');
        setSubmitting(false);
        if (reason === 'timer_expired') {
          autoSubmitFiredRef.current = false;
        }
      }
    },
    [answers, attemptId, notify, submitting, token]
  );

  // Authoritative countdown + per-question elapsed seconds tick
  const currentQuestionIdRef = useRef<string | null>(null);
  currentQuestionIdRef.current = currentQuestion?.question_id ?? null;

  useEffect(() => {
    if (!session || !lifecycle || isPaused || submitting) return;

    const deadlineMs = Date.parse(lifecycle.deadline_at);
    const timer = window.setInterval(() => {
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

      const activeQId = currentQuestionIdRef.current;
      if (activeQId) {
        setQuestionTimes((prev) => ({
          ...prev,
          [activeQId]: (prev[activeQId] ?? 0) + 1,
        }));
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [handleFinalSubmit, isPaused, lifecycle?.deadline_at, serverOffsetMs, session, submitting]);

  const computeElapsedDelta = useCallback(() => {
    const delta = Math.max(0, Math.round((Date.now() - questionEnteredAtRef.current) / 1000));
    questionEnteredAtRef.current = Date.now();
    return Math.min(300, delta);
  }, []);

  // Non-blocking background persistence with monotonic sequence guard (never overwrites newer clicks)
  const sendAnswerSave = useCallback(
    async (
      questionId: string,
      selectedOptionId: string | null,
      markedForReview: boolean,
      seq: number,
      opts?: { includeDelta?: boolean; nextQuestionId?: string | null; language?: string }
    ) => {
      inFlightSavesRef.current += 1;
      setSyncState('saving');
      try {
        const res = await cbtApi.saveAnswer(
          attemptId,
          questionId,
          {
            selected_option_id: selectedOptionId,
            marked_for_review: markedForReview,
            time_spent_delta_sec: opts?.includeDelta ? computeElapsedDelta() : undefined,
            next_question_id: opts?.nextQuestionId ?? undefined,
            language: opts?.language,
          },
          token
        );

        // Only clear pending mutation if this response is still the latest edit for this question
        if (answerSeqRef.current[questionId] === seq) {
          clearPendingMutation(attemptId, questionId);
        }

        if (isMountedRef.current) {
          const serverMs = Date.parse(res.server_time);
          if (!Number.isNaN(serverMs)) {
            setServerOffsetMs(serverMs - Date.now());
          }
          const remainingPending = Object.keys(readCbtRecovery(attemptId).pending).length;
          setPendingCount(remainingPending);
          inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
          if (inFlightSavesRef.current === 0) {
            setSyncState(remainingPending === 0 ? 'saved' : 'error');
          }
        }
      } catch (err) {
        inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
        if (err instanceof CbtApiError && (err.code === 'ATTEMPT_EXPIRED' || err.code === 'ATTEMPT_SUBMITTED')) {
          clearCbtRecovery(attemptId);
          notify('Exam time expired — your attempt was automatically submitted.');
          onSubmittedRef.current(attemptId);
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
    [attemptId, computeElapsedDelta, notify, token]
  );

  const persistQuestionState = useCallback(
    (
      questionId: string,
      selectedOptionId: string | null,
      markedForReview: boolean,
      opts?: {
        debounceMs?: number;
        includeDelta?: boolean;
        nextQuestionId?: string | null;
        language?: string;
      }
    ) => {
      // Cancel any pending debounced option save for this question
      const pendingTimer = optionDebounceTimersRef.current[questionId];
      if (pendingTimer !== undefined) {
        window.clearTimeout(pendingTimer);
        delete optionDebounceTimersRef.current[questionId];
      }

      const seq = (answerSeqRef.current[questionId] ?? 0) + 1;
      answerSeqRef.current[questionId] = seq;

      const updatedAt = new Date().toISOString();
      const optimistic: AttemptAnswer = {
        attempt_id: attemptId,
        question_id: questionId,
        selected_option_id: selectedOptionId,
        marked_for_review: markedForReview,
        updated_at: updatedAt,
      };

      // Synchronous 0ms UI update
      setAnswers((prev) => ({ ...prev, [questionId]: optimistic }));
      setVisitedIds((prev) => {
        if (prev.has(questionId) && (!opts?.nextQuestionId || prev.has(opts.nextQuestionId))) {
          return prev;
        }
        const next = new Set(prev);
        next.add(questionId);
        if (opts?.nextQuestionId) next.add(opts.nextQuestionId);
        return next;
      });

      // Local crash-recovery write
      savePendingMutation(
        attemptId,
        {
          question_id: questionId,
          selected_option_id: selectedOptionId,
          marked_for_review: markedForReview,
          updated_at: updatedAt,
        },
        opts?.nextQuestionId ?? questionId
      );

      if (opts?.debounceMs && opts.debounceMs > 0) {
        optionDebounceTimersRef.current[questionId] = window.setTimeout(() => {
          delete optionDebounceTimersRef.current[questionId];
          void sendAnswerSave(questionId, selectedOptionId, markedForReview, seq, opts);
        }, opts.debounceMs);
      } else {
        void sendAnswerSave(questionId, selectedOptionId, markedForReview, seq, opts);
      }
    },
    [attemptId, sendAnswerSave]
  );

  // Instant 0ms navigation with debounced background visit telemetry (never blocks or flickers UI)
  const navigateToIndex = useCallback(
    (nextIndex: number, skipVisitPing = false) => {
      if (!session) return;
      const bounded = Math.max(0, Math.min(session.questions.length - 1, nextIndex));
      const targetQ = session.questions[bounded];
      if (!targetQ) return;

      const prevQId = session.questions[currentIndex]?.question_id ?? null;

      // Instant synchronous navigation
      setCurrentIndex(bounded);
      setVisitedIds((prev) => {
        if (prev.has(targetQ.question_id)) return prev;
        const next = new Set(prev);
        next.add(targetQ.question_id);
        return next;
      });
      saveLastQuestionId(attemptId, targetQ.question_id);

      if (skipVisitPing) {
        return;
      }

      const delta = computeElapsedDelta();
      if (visitDebounceTimerRef.current !== null) {
        window.clearTimeout(visitDebounceTimerRef.current);
      }
      visitDebounceTimerRef.current = window.setTimeout(() => {
        visitDebounceTimerRef.current = null;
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
              const serverMs = Date.parse(res.server_time);
              if (!Number.isNaN(serverMs)) {
                setServerOffsetMs(serverMs - Date.now());
              }
            }
          })
          .catch((err) => {
            if (err instanceof CbtApiError && err.code === 'ATTEMPT_EXPIRED') {
              clearCbtRecovery(attemptId);
              onSubmittedRef.current(attemptId);
            }
          });
      }, 500);
    },
    [attemptId, computeElapsedDelta, currentIndex, language, session, token]
  );

  // Primary CBT Action Handlers (all 0ms instant UI + single coalesced background request)
  const handleSelectOption = useCallback(
    (optionId: string) => {
      if (!currentQuestion || isPaused) return;
      const existing = answers[currentQuestion.question_id];
      persistQuestionState(
        currentQuestion.question_id,
        optionId,
        Boolean(existing?.marked_for_review),
        { debounceMs: 320 }
      );
    },
    [answers, currentQuestion, isPaused, persistQuestionState]
  );

  const handleSaveAndNext = useCallback(() => {
    if (!currentQuestion || !session || isPaused) return;
    const existing = answers[currentQuestion.question_id];
    const hasNext = currentIndex < session.questions.length - 1;
    const nextQ = hasNext ? session.questions[currentIndex + 1] : null;

    // Single combined request: saves answer + records next question visit in 1 HTTP call
    persistQuestionState(
      currentQuestion.question_id,
      existing?.selected_option_id ?? null,
      false,
      {
        includeDelta: true,
        nextQuestionId: nextQ?.question_id ?? null,
        language,
      }
    );

    if (hasNext) {
      navigateToIndex(currentIndex + 1, true);
    } else {
      notify('Response saved. Click Submit when ready to finish.');
    }
  }, [answers, currentIndex, currentQuestion, isPaused, language, navigateToIndex, notify, persistQuestionState, session]);

  const handleSaveAndMarkReview = useCallback(() => {
    if (!currentQuestion || !session || isPaused) return;
    const existing = answers[currentQuestion.question_id];
    if (!existing?.selected_option_id) {
      notify('Select an option first, or use Mark for Review & Next.');
      return;
    }
    const hasNext = currentIndex < session.questions.length - 1;
    const nextQ = hasNext ? session.questions[currentIndex + 1] : null;

    persistQuestionState(
      currentQuestion.question_id,
      existing.selected_option_id,
      true,
      {
        includeDelta: true,
        nextQuestionId: nextQ?.question_id ?? null,
        language,
      }
    );

    if (hasNext) {
      navigateToIndex(currentIndex + 1, true);
    } else {
      notify('Response saved & marked for review.');
    }
  }, [answers, currentIndex, currentQuestion, isPaused, language, navigateToIndex, notify, persistQuestionState, session]);

  const handleMarkReviewAndNext = useCallback(() => {
    if (!currentQuestion || !session || isPaused) return;
    const existing = answers[currentQuestion.question_id];
    const hasNext = currentIndex < session.questions.length - 1;
    const nextQ = hasNext ? session.questions[currentIndex + 1] : null;

    persistQuestionState(
      currentQuestion.question_id,
      existing?.selected_option_id ?? null,
      true,
      {
        includeDelta: true,
        nextQuestionId: nextQ?.question_id ?? null,
        language,
      }
    );

    if (hasNext) {
      navigateToIndex(currentIndex + 1, true);
    } else {
      notify('Question marked for review.');
    }
  }, [answers, currentIndex, currentQuestion, isPaused, language, navigateToIndex, notify, persistQuestionState, session]);

  const handleClearResponse = useCallback(() => {
    if (!currentQuestion || isPaused) return;
    persistQuestionState(currentQuestion.question_id, null, false);
  }, [currentQuestion, isPaused, persistQuestionState]);

  const handlePrevious = useCallback(() => {
    navigateToIndex(currentIndex - 1);
  }, [currentIndex, navigateToIndex]);

  const handleNext = useCallback(() => {
    navigateToIndex(currentIndex + 1);
  }, [currentIndex, navigateToIndex]);

  const handleOpenSubmitDialog = useCallback(() => {
    setSubmitError(null);
    setSubmitModalOpen(true);
  }, []);

  const handleSelectSection = useCallback(
    (sectionId: string) => {
      if (!session) return;
      const idx = session.questions.findIndex((q) => q.section_id === sectionId);
      if (idx >= 0) {
        navigateToIndex(idx);
      }
    },
    [navigateToIndex, session]
  );

  const handleSelectQuestionById = useCallback(
    (questionId: string) => {
      if (!session) return;
      const idx = session.questions.findIndex((q) => q.question_id === questionId);
      if (idx >= 0) {
        navigateToIndex(idx);
      }
    },
    [navigateToIndex, session]
  );

  const handleToggleDesktopSidebar = useCallback(() => {
    setSidebarOpen((v) => !v);
  }, []);

  const handleCloseMobileDrawer = useCallback(() => {
    setMobileDrawerOpen(false);
  }, []);

  const handleToggleQuestionTimer = useCallback(() => {
    setShowQuestionTimer((v) => !v);
  }, []);

  const handleTogglePause = useCallback(async () => {
    if (!lifecycle?.pause_allowed || pauseBusy) return;
    setPauseBusy(true);
    try {
      if (isPaused) {
        const res = await cbtApi.resumeAttempt(attemptId, token);
        syncClockAndLifecycle(res.lifecycle, res.server_time, true);
        questionEnteredAtRef.current = Date.now();
        notify('Exam resumed.');
      } else {
        const res = await cbtApi.pauseAttempt(attemptId, token);
        syncClockAndLifecycle(res.lifecycle, res.server_time, true);
        notify('Exam paused. Timer locked on server.');
      }
    } catch (err) {
      if (err instanceof CbtApiError && err.code === 'ATTEMPT_EXPIRED') {
        clearCbtRecovery(attemptId);
        onSubmittedRef.current(attemptId);
        return;
      }
      notify(err instanceof Error ? err.message : 'Unable to update pause state.');
    } finally {
      setPauseBusy(false);
    }
  }, [attemptId, isPaused, lifecycle?.pause_allowed, notify, pauseBusy, syncClockAndLifecycle, token]);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen?.()
        .catch(() => notify('Fullscreen is restricted by the browser preview frame.'));
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, [notify]);

  const handleChangeLanguage = useCallback(
    (nextLang: string) => {
      setLanguage(nextLang);
      const qId = currentQuestionIdRef.current;
      if (qId) {
        void cbtApi
          .recordVisit(attemptId, { question_id: qId, language: nextLang }, token)
          .catch(() => {});
      }
    },
    [attemptId, token]
  );

  const counts = useMemo(
    () =>
      session
        ? computeStatusCounts(session.questions, answers, visitedIds)
        : { answered: 0, not_answered: 0, not_visited: 0, marked_for_review: 0, answered_marked: 0, total: 0 },
    [answers, session, visitedIds]
  );

  const sectionSummaries = useMemo(
    () =>
      session && submitModalOpen
        ? computeSectionBreakdown(session.questions, session.exam.sections, answers, visitedIds)
        : [],
    [answers, session, submitModalOpen, visitedIds]
  );

  if (loading) {
    return (
      <div className="h-[100dvh] w-full bg-[#f5f8fc] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-7 h-7 text-[#0b3564] animate-spin" />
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
      <div className="h-[100dvh] w-full bg-[#f5f8fc] flex items-center justify-center p-6">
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
            className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-[3px] bg-[#0b3564] hover:bg-[#092a50] text-white text-xs font-semibold"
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
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-white text-[#1e293b]">
      {/* 1. Top Navy Utility Bar + Brand & Candidate Info Header Band */}
      <CbtHeader
        candidateName={user.full_name}
        examName={session.exam.exam_name}
        subjectName={currentQuestion.section_name || currentQuestion.topic}
        remainingSeconds={remainingSeconds}
        answeredCount={counts.answered + counts.answered_marked}
        totalQuestions={counts.total}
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
            onToggleQuestionTimer={handleToggleQuestionTimer}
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
            onPrevious={handlePrevious}
            onNext={handleNext}
            onOpenSubmitDialog={handleOpenSubmitDialog}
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
          onToggleDesktopSidebar={handleToggleDesktopSidebar}
          onCloseMobileDrawer={handleCloseMobileDrawer}
          onSelectQuestion={handleSelectQuestionById}
          onOpenSubmitDialog={handleOpenSubmitDialog}
        />
      </div>

      {/* 3. Institutional Deep Navy Footer Strip (hidden on compact mobile screens to maximize question space) */}
      <footer className="hidden sm:flex h-7 bg-[#0b3564] text-white/90 text-[11px] items-center justify-center shrink-0 px-4 select-none">
        <span>&copy; The Physical Education (thephysicaleducation.in) &middot; Computer-Based Examination Interface</span>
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
