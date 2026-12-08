import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  Medal,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { studentApi } from '../../lib/studentApi.ts';
import type { Profile } from '../../types/database.ts';
import type {
  DailyChallengePayload,
  DailyChallengeResultSummary,
  StudentQuestionFeedbackItem,
  WeeklyLeaderboardEntry,
  WeeklyLeaderboardPayload,
} from '../../types/student.ts';
import { QuestionFeedbackButton } from './QuestionFeedbackWidget.tsx';

type LangMode = 'both' | 'en' | 'hi';

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/* ============================================================================
 * 1. DAILY QUESTIONS CHALLENGE PAGE (10 Free / 20 Paid)
 * ============================================================================ */
export function DailyChallengePage({
  user,
  onNavigate,
  onNotify,
}: {
  user: Profile | null;
  onNavigate: (path: string) => void;
  onNotify?: (msg: string) => void;
}) {
  const [payload, setPayload] = useState<DailyChallengePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [langMode, setLangMode] = useState<LangMode>('both');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<DailyChallengeResultSummary | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'correct' | 'incorrect'>('all');
  const [practiceReplay, setPracticeReplay] = useState(false);
  const [myReports, setMyReports] = useState<StudentQuestionFeedbackItem[]>([]);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!user || !result) return;
    let cancelled = false;
    studentApi
      .getMyQuestionFeedback()
      .then((res) => {
        if (!cancelled) setMyReports(res.items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.user_id, Boolean(result)]);

  const reportByQuestionId = useMemo(() => {
    const map = new Map<string, StudentQuestionFeedbackItem>();
    for (const r of myReports) {
      if (!map.has(r.question_id)) map.set(r.question_id, r);
    }
    return map;
  }, [myReports]);

  const loadChallenge = async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const data = await studentApi.getDailyChallenge(forceRefresh);
      setPayload(data);
      if (data.today_submission && !practiceReplay) {
        setResult(data.today_submission);
      } else {
        setResult(null);
      }
      setCurrentIdx(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load today’s Daily Challenge.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadChallenge(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.user_id]);

  // Run elapsed stopwatch while quiz is active
  useEffect(() => {
    if (loading || !payload || result || payload.questions.length === 0) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }
    timerRef.current = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [loading, payload, result]);

  const questions = payload?.questions ?? [];
  const currentQuestion = questions[currentIdx] ?? null;
  const answeredCount = useMemo(
    () => questions.filter((q) => Boolean(answers[q.question_id])).length,
    [questions, answers]
  );

  async function handleSubmit() {
    if (!payload || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const graded = await studentApi.submitDailyChallenge({
        answers,
        time_taken_seconds: elapsedSeconds,
      });
      setResult(graded);
      setPracticeReplay(false);
      onNotify?.(
        graded.is_official_ranked
          ? `Challenge submitted! +${graded.total_points_awarded} pts added to Weekly Leaderboard.`
          : `Scored ${graded.correct_count}/${graded.total_questions}! Sign in to save on Weekly Leaderboard.`
      );
      // Quietly refresh leaderboard preview in background
      studentApi
        .getDailyChallenge(true)
        .then((fresh) => setPayload(fresh))
        .catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit challenge right now.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleStartReplay() {
    setPracticeReplay(true);
    setResult(null);
    setAnswers({});
    setCurrentIdx(0);
    setElapsedSeconds(0);
  }

  const filteredReview = useMemo(() => {
    if (!result) return [];
    if (reviewFilter === 'correct') return result.review.filter((r) => r.is_correct);
    if (reviewFilter === 'incorrect') return result.review.filter((r) => !r.is_correct);
    return result.review;
  }, [result, reviewFilter]);

  return (
    <div className="bg-[#F7F8FC]">
      {/* Top Header Band */}
      <section className="border-b border-[#EAECEF] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8A1C7C]">
                Daily Questions Challenge
              </p>
              <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.025em] text-[#1A1D3D] sm:text-3xl [text-wrap:balance]">
                {payload
                  ? `Today’s ${payload.quota}-Question Bilingual Challenge`
                  : 'Daily Physical Education Challenge'}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#4B5563] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[#8A1C7C]" />
                  {payload?.date_label ?? 'Today (IST)'}
                </span>
                <span aria-hidden="true" className="text-[#D1D5DB]">·</span>
                <span>
                  Your Quota:{' '}
                  <strong className="text-[#1A1D3D]">
                    {payload?.is_paid_member ? '20 Questions (Paid Tier)' : '10 Questions (Free Tier)'}
                  </strong>
                </span>
                {payload && payload.current_streak > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[#D1D5DB]">·</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#B45309]">
                      <Flame className="h-3.5 w-3.5" />
                      {payload.current_streak}-Day Streak
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Language Switcher */}
              <div
                className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#F7F8FC] p-0.5 text-xs font-semibold"
                role="group"
                aria-label="Question language"
              >
                {(
                  [
                    { id: 'both', label: 'EN + हिं' },
                    { id: 'en', label: 'English' },
                    { id: 'hi', label: 'हिन्दी' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLangMode(item.id)}
                    className={`rounded-md px-2.5 py-1.5 transition cursor-pointer ${
                      langMode === item.id
                        ? 'bg-white text-[#8A1C7C] shadow-xs'
                        : 'text-[#4B5563] hover:text-[#1A1D3D]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('/leaderboard')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer"
              >
                <Trophy className="h-3.5 w-3.5 text-[#8A1C7C]" />
                Weekly Leaderboard
              </button>
            </div>
          </div>

          {/* Free vs Paid Quota Strip */}
          {payload && !payload.is_paid_member && payload.locked_bonus_count > 0 && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F2D6EE] bg-[#FDF2FA] px-4 py-3 text-xs">
              <div className="flex items-center gap-2 text-[#4B5563]">
                <Lock className="h-4 w-4 shrink-0 text-[#8A1C7C]" />
                <span>
                  <strong className="text-[#1A1D3D]">Free users get {payload.free_quota} questions/day.</strong>{' '}
                  +{payload.locked_bonus_count} bonus questions are locked today — upgrade to UP TGT Pass or All Exam Pass for{' '}
                  <strong className="text-[#8A1C7C]">{payload.paid_quota} Daily Questions</strong> and 2x Weekly Leaderboard points.
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/pricing')}
                className="inline-flex items-center gap-1 font-bold text-[#8A1C7C] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Unlock 20 Qs/Day →
              </button>
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {error && (
          <div className="mb-6 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 lg:col-span-8">
              <div className="flex items-center justify-between border-b border-[#F3F4F6] pb-4">
                <div className="h-4 w-36 animate-pulse rounded bg-[#EAECEF]" />
                <div className="h-6 w-20 animate-pulse rounded-lg bg-[#EAECEF]" />
              </div>
              <div className="mt-5 space-y-2.5">
                <div className="h-5 w-11/12 animate-pulse rounded bg-[#EAECEF]" />
                <div className="h-5 w-3/4 animate-pulse rounded bg-[#EAECEF]" />
              </div>
              <div className="mt-6 space-y-3">
                {[0, 1, 2, 3].map((k) => (
                  <div
                    key={k}
                    className="h-12 w-full animate-pulse rounded-xl border border-[#F3F4F6] bg-[#F7F8FC]"
                  />
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 lg:col-span-4">
              <div className="h-4 w-32 animate-pulse rounded bg-[#EAECEF]" />
              <div className="mt-4 grid grid-cols-5 gap-2">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div key={idx} className="h-9 animate-pulse rounded-lg bg-[#F3F4F6]" />
                ))}
              </div>
              <div className="mt-6 h-24 animate-pulse rounded-xl bg-[#FDF2FA]" />
            </div>
          </div>
        ) : !payload ? null : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* MAIN ZONE (8 cols): Quiz Runner OR Result & Review */}
            <div className="space-y-6 lg:col-span-8">
              {result ? (
                <>
                  {/* Result Summary Card */}
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F3F4F6] pb-5">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#15803D]">
                          {result.is_official_ranked
                            ? 'Official Daily Challenge Completed'
                            : 'Practice Run Completed (Unranked Guest)'}
                        </p>
                        <h2 className="mt-1 text-2xl font-extrabold text-[#1A1D3D] tabular-nums">
                          {result.correct_count} / {result.total_questions} Correct ({result.accuracy_pct}% Accuracy)
                        </h2>
                        <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
                          Time taken: {formatTimer(result.time_taken_seconds)} · Attempted {result.attempted_count} · Skipped {result.skipped_count}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleStartReplay}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Practice Again
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('/leaderboard')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#6E1463] cursor-pointer"
                        >
                          <Trophy className="h-3.5 w-3.5" />
                          View Rank
                        </button>
                      </div>
                    </div>

                    {/* Score Metrics Row */}
                    <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                      <div className="border-r border-[#F3F4F6] pr-3">
                        <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                          Points Awarded
                        </div>
                        <div className="mt-1 text-2xl font-extrabold text-[#8A1C7C] tabular-nums">
                          +{result.total_points_awarded}
                        </div>
                        <div className="text-[11px] text-[#6B7280] tabular-nums">
                          {result.points_earned} pts + {result.streak_bonus} streak
                        </div>
                      </div>
                      <div className="sm:border-r sm:border-[#F3F4F6] sm:pr-3">
                        <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                          Weekly Rank
                        </div>
                        <div className="mt-1 text-2xl font-extrabold text-[#1A1D3D] tabular-nums">
                          {result.weekly_rank ? `#${result.weekly_rank}` : '—'}
                        </div>
                        <div className="text-[11px] text-[#6B7280] tabular-nums">
                          {result.weekly_points} pts this week
                        </div>
                      </div>
                      <div className="border-r border-[#F3F4F6] pr-3">
                        <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                          Current Streak
                        </div>
                        <div className="mt-1 text-2xl font-extrabold text-[#B45309] tabular-nums">
                          {result.current_streak}d
                        </div>
                        <div className="text-[11px] text-[#6B7280]">Consecutive days</div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                          Plan Quota
                        </div>
                        <div className="mt-1 text-2xl font-extrabold text-[#1A1D3D] tabular-nums">
                          {result.quota_used} Qs
                        </div>
                        <div className="text-[11px] text-[#6B7280]">
                          {result.is_paid_member ? 'Paid 2x Quota' : 'Free Tier'}
                        </div>
                      </div>
                    </div>

                    {/* Guest Sign-In Prompt OR Free Upgrade CTA */}
                    {!user && (
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] p-4">
                        <p className="text-xs text-[#374151]">
                          <strong className="text-[#1A1D3D]">Sign in to save your score &amp; appear on this week&apos;s Leaderboard.</strong>{' '}
                          Guest attempts show instant explanations but aren&apos;t ranked.
                        </p>
                        <button
                          type="button"
                          onClick={() => onNavigate(`/login?next=${encodeURIComponent('/daily-challenge')}`)}
                          className="rounded-lg bg-[#1A1D3D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#11132A] cursor-pointer"
                        >
                          Sign In &amp; Compete
                        </button>
                      </div>
                    )}

                    {user && !payload.is_paid_member && (
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F2D6EE] bg-[#FDF2FA] p-4">
                        <p className="text-xs text-[#374151]">
                          <strong className="text-[#1A1D3D]">Want 10 more questions every day?</strong>{' '}
                          Upgrade to UP TGT Pass or All Exam Pass to get 20 Daily Questions and double your Weekly Leaderboard score potential.
                        </p>
                        <button
                          type="button"
                          onClick={() => onNavigate('/pricing')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          View Plans
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Detailed Bilingual Answer Key & Explanations */}
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F4F6] pb-4">
                      <div>
                        <h3 className="text-base font-bold text-[#1A1D3D]">
                          Answer Key &amp; Bilingual Explanations
                        </h3>
                        <p className="text-xs text-[#6B7280]">
                          Review every question from today&apos;s set with verified answers.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        {(
                          [
                            { id: 'all', label: `All (${result.review.length})` },
                            { id: 'correct', label: `Correct (${result.correct_count})` },
                            {
                              id: 'incorrect',
                              label: `Wrong / Skipped (${result.incorrect_count + result.skipped_count})`,
                            },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setReviewFilter(tab.id)}
                            className={`rounded-lg border px-2.5 py-1.5 transition cursor-pointer ${
                              reviewFilter === tab.id
                                ? 'border-[#8A1C7C] bg-[#FDF2FA] text-[#8A1C7C]'
                                : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#D1D5DB]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-5 divide-y divide-[#F3F4F6]">
                      {filteredReview.map((item) => (
                        <div key={item.question_id} className="py-5 first:pt-0 last:pb-0">
                          <div className="flex items-start justify-between gap-3">
                            <div className="text-xs font-bold text-[#6B7280] tabular-nums">
                              Q{item.question_number} · {item.topic}
                            </div>
                            {item.is_correct ? (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#15803D]">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Correct (+10 pts)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#B91C1C]">
                                <XCircle className="h-3.5 w-3.5" />
                                {item.selected_option_id ? 'Incorrect' : 'Skipped'}
                              </span>
                            )}
                          </div>

                          <div className="mt-2 space-y-1 text-sm font-semibold text-[#1A1D3D]">
                            {(langMode === 'both' || langMode === 'en') && <p>{item.question_text}</p>}
                            {(langMode === 'both' || langMode === 'hi') && item.question_text_hi && (
                              <p className="font-medium text-[#374151]">{item.question_text_hi}</p>
                            )}
                          </div>

                          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {item.options.map((opt, idx) => {
                              const letter = String.fromCharCode(65 + idx);
                              const isCorrectOpt = opt.option_id === item.correct_option_id;
                              const isSelectedOpt = opt.option_id === item.selected_option_id;
                              let style = 'border-[#E5E7EB] bg-[#FAFAFC] text-[#374151]';
                              if (isCorrectOpt) {
                                style = 'border-[#86EFAC] bg-[#ECFDF5] text-[#14532D] font-semibold';
                              } else if (isSelectedOpt && !isCorrectOpt) {
                                style = 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]';
                              }
                              return (
                                <div
                                  key={opt.option_id}
                                  className={`rounded-lg border px-3 py-2 text-xs ${style}`}
                                >
                                  <span className="mr-1.5 font-bold">{letter}.</span>
                                  {(langMode === 'both' || langMode === 'en') && opt.option_text}
                                  {langMode === 'both' && opt.option_text_hi && (
                                    <span className="block pl-4 text-[11px] opacity-85">
                                      {opt.option_text_hi}
                                    </span>
                                  )}
                                  {langMode === 'hi' && (opt.option_text_hi || opt.option_text)}
                                </div>
                              );
                            })}
                          </div>

                          {(item.explanation || item.explanation_hi) && (
                            <div className="mt-3 rounded-lg bg-[#F7F8FC] px-3.5 py-2.5 text-xs leading-relaxed text-[#374151]">
                              <span className="font-bold text-[#1A1D3D]">Explanation: </span>
                              {(langMode === 'both' || langMode === 'en') && item.explanation}
                              {(langMode === 'both' || langMode === 'hi') && item.explanation_hi && (
                                <span className="mt-1 block text-[#4B5563]">{item.explanation_hi}</span>
                              )}
                            </div>
                          )}

                          <QuestionFeedbackButton
                            questionId={item.question_id}
                            questionText={item.question_text}
                            options={item.options}
                            correctOptionId={item.correct_option_id}
                            source="daily_challenge"
                            examName={`Daily Challenge (${payload.date_label})`}
                            user={user}
                            existingFeedback={reportByQuestionId.get(item.question_id) ?? null}
                            onSubmitted={(created) =>
                              setMyReports((prev) => [created, ...prev])
                            }
                            onRequireAuth={() =>
                              onNavigate(`/login?next=${encodeURIComponent('/daily-challenge')}`)
                            }
                            onNotify={onNotify}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : currentQuestion ? (
                /* ACTIVE QUIZ RUNNER */
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
                  {/* Quiz Progress Bar & Stopwatch */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F4F6] pb-4">
                    <div className="text-xs font-semibold text-[#4B5563] tabular-nums">
                      Question <strong className="text-[#1A1D3D]">{currentIdx + 1}</strong> of{' '}
                      <strong className="text-[#1A1D3D]">{questions.length}</strong> ·{' '}
                      <span className="text-[#8A1C7C]">{currentQuestion.topic}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-semibold text-[#4B5563] tabular-nums">
                      <span>
                        Answered: <strong className="text-[#1A1D3D]">{answeredCount}/{questions.length}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#1A1D3D]">
                        <Clock className="h-3.5 w-3.5 text-[#8A1C7C]" />
                        {formatTimer(elapsedSeconds)}
                      </span>
                    </div>
                  </div>

                  {/* Question Number Navigator Strip */}
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {questions.map((q, idx) => {
                      const isCurrent = idx === currentIdx;
                      const isAnswered = Boolean(answers[q.question_id]);
                      return (
                        <button
                          key={q.question_id}
                          type="button"
                          onClick={() => setCurrentIdx(idx)}
                          aria-label={`Go to question ${idx + 1}`}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg border text-xs font-bold tabular-nums transition cursor-pointer ${
                            isCurrent
                              ? 'border-[#8A1C7C] bg-[#8A1C7C] text-white'
                              : isAnswered
                                ? 'border-[#86EFAC] bg-[#ECFDF5] text-[#15803D]'
                                : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#8A1C7C]'
                          }`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                    {!payload.is_paid_member &&
                      Array.from({ length: payload.locked_bonus_count }).map((_, i) => (
                        <button
                          key={`locked-${i}`}
                          type="button"
                          onClick={() => onNavigate('/pricing')}
                          title="Paid Pass unlocks 20 Daily Questions"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-dashed border-[#D6A6CF] bg-[#FDF2FA]/60 text-[10px] font-semibold text-[#8A1C7C] tabular-nums cursor-pointer"
                        >
                          <Lock className="h-3 w-3" />
                        </button>
                      ))}
                  </div>

                  {/* Question Stem */}
                  <div className="mt-6 space-y-2">
                    {(langMode === 'both' || langMode === 'en') && (
                      <h2 className="text-base font-bold leading-relaxed text-[#1A1D3D] sm:text-lg">
                        {currentQuestion.question_number}. {currentQuestion.question_text}
                      </h2>
                    )}
                    {(langMode === 'both' || langMode === 'hi') && currentQuestion.question_text_hi && (
                      <p
                        className={`leading-relaxed ${
                          langMode === 'hi'
                            ? 'text-base font-bold text-[#1A1D3D] sm:text-lg'
                            : 'text-sm font-medium text-[#374151]'
                        }`}
                      >
                        {langMode === 'hi' ? `${currentQuestion.question_number}. ` : ''}
                        {currentQuestion.question_text_hi}
                      </p>
                    )}
                  </div>

                  {/* Options */}
                  <div className="mt-5 space-y-2.5">
                    {currentQuestion.options.map((opt, idx) => {
                      const letter = String.fromCharCode(65 + idx);
                      const selected = answers[currentQuestion.question_id] === opt.option_id;
                      return (
                        <button
                          key={opt.option_id}
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [currentQuestion.question_id]: opt.option_id,
                            }))
                          }
                          className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                            selected
                              ? 'border-[#8A1C7C] bg-[#FDF2FA]'
                              : 'border-[#E5E7EB] bg-white hover:border-[#D6A6CF]'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                              selected
                                ? 'bg-[#8A1C7C] text-white'
                                : 'bg-[#F3F4F6] text-[#4B5563]'
                            }`}
                          >
                            {letter}
                          </span>
                          <span className="text-xs leading-relaxed text-[#1A1D3D] sm:text-sm">
                            {(langMode === 'both' || langMode === 'en') && (
                              <span className="font-medium">{opt.option_text}</span>
                            )}
                            {langMode === 'both' && opt.option_text_hi && (
                              <span className="mt-0.5 block text-xs text-[#4B5563]">
                                {opt.option_text_hi}
                              </span>
                            )}
                            {langMode === 'hi' && (
                              <span className="font-medium">
                                {opt.option_text_hi || opt.option_text}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Navigation & Submit Footer */}
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#F3F4F6] pt-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={currentIdx === 0}
                        onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Previous
                      </button>
                      {answers[currentQuestion.question_id] && (
                        <button
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => {
                              const next = { ...prev };
                              delete next[currentQuestion.question_id];
                              return next;
                            })
                          }
                          className="rounded-lg px-3 py-2 text-xs font-semibold text-[#6B7280] hover:text-[#1A1D3D] cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {currentIdx < questions.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A1D3D] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#11132A] cursor-pointer"
                        >
                          Save &amp; Next
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      ) : null}

                      <button
                        type="button"
                        disabled={submitting || answeredCount === 0}
                        onClick={() => void handleSubmit()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#6E1463] disabled:opacity-50 cursor-pointer"
                      >
                        {submitting ? 'Grading…' : `Submit Challenge (${answeredCount}/${questions.length})`}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#4B5563]">
                  No active questions are available right now. Please check back shortly.
                </div>
              )}
            </div>

            {/* RIGHT SIDEBAR (4 cols): Live Weekly Leaderboard Snapshot + Rules */}
            <aside className="space-y-6 lg:col-span-4">
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#1A1D3D]">This Week&apos;s Top Aspirants</h2>
                    <p className="text-[11px] text-[#6B7280]">{payload.week_label} (IST)</p>
                  </div>
                  <Trophy className="h-4 w-4 text-[#8A1C7C]" />
                </div>

                {payload.top_leaderboard_preview.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-[#E5E7EB] bg-[#F7F8FC] p-4 text-center text-xs text-[#4B5563]">
                    No ranked submissions yet this week. Submit today&apos;s challenge to claim <strong>Rank #1</strong>!
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-[#F3F4F6]">
                    {payload.top_leaderboard_preview.map((row) => (
                      <div
                        key={`${row.rank}-${row.display_name}`}
                        className={`flex items-center justify-between gap-2 py-2.5 text-xs ${
                          row.is_current_user ? 'font-bold text-[#8A1C7C]' : 'text-[#1A1D3D]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="w-5 text-center font-extrabold tabular-nums text-[#6B7280]">
                            #{row.rank}
                          </span>
                          <span className="truncate font-semibold">{row.display_name}</span>
                          {row.tier === 'paid' && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A1C7C]">
                              PRO
                            </span>
                          )}
                        </div>
                        <span className="font-bold tabular-nums">{row.weekly_points} pts</span>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('/leaderboard')}
                  className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer"
                >
                  Open Full Weekly Leaderboard
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <h2 className="text-sm font-bold text-[#1A1D3D]">Daily Challenge Rules</h2>
                <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#4B5563]">
                  <li>
                    <strong className="text-[#1A1D3D]">Free Tier:</strong> 10 curated bilingual questions/day (up to 125 pts/day with streak).
                  </li>
                  <li>
                    <strong className="text-[#8A1C7C]">Paid Tier (UP TGT / All Exam):</strong> 20 questions/day (up to 225 pts/day with streak).
                  </li>
                  <li>
                    <strong className="text-[#1A1D3D]">Scoring:</strong> +10 pts per correct answer + 5 pts per consecutive day streak (max +25/day).
                  </li>
                  <li>
                    <strong className="text-[#1A1D3D]">Fair Play:</strong> First official submission each day counts toward the Monday–Sunday Weekly Leaderboard.
                  </li>
                </ul>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. WEEKLY LEADERBOARD PAGE (/leaderboard)
 * ============================================================================ */
export function WeeklyLeaderboardPage({
  user,
  onNavigate,
}: {
  user: Profile | null;
  onNavigate: (path: string) => void;
}) {
  const [data, setData] = useState<WeeklyLeaderboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    studentApi
      .getWeeklyLeaderboard(false)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load Weekly Leaderboard.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.user_id]);

  const topThree: WeeklyLeaderboardEntry[] = (data?.entries ?? []).slice(0, 3);

  return (
    <div className="bg-[#F7F8FC]">
      {/* Header */}
      <section className="border-b border-[#EAECEF] bg-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8A1C7C]">
                All-India Weekly Standings
              </p>
              <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.025em] text-[#1A1D3D] sm:text-3xl">
                Weekly Physical Education Leaderboard
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#4B5563] tabular-nums">
                <span>Week: {data?.week_label ?? 'Current Week (IST)'}</span>
                <span aria-hidden="true" className="text-[#D1D5DB]">·</span>
                <span>{data?.resets_in_label ?? 'Resets every Monday 12 AM IST'}</span>
                <span aria-hidden="true" className="text-[#D1D5DB]">·</span>
                <span>{data?.total_participants ?? 0} Ranked Aspirants</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('/daily-challenge')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#6E1463] cursor-pointer sm:text-sm"
              >
                <Flame className="h-4 w-4" />
                {data?.today_completed ? 'View Today’s Result' : 'Attempt Today’s Challenge'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/pricing')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-4 py-2.5 text-xs font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer sm:text-sm"
              >
                20 Qs/Day Plans
              </button>
            </div>
          </div>

          {/* Your Weekly Standing Band */}
          {data && (
            <div className="mt-6 rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] p-4 sm:px-5">
              {!data.is_signed_in ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#374151] sm:text-sm">
                    <strong className="text-[#1A1D3D]">Sign in to join the Weekly Leaderboard.</strong>{' '}
                    Complete today&apos;s Daily Challenge (10 Free / 20 Paid questions) to track your rank.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/login?next=${encodeURIComponent('/leaderboard')}`)}
                    className="rounded-lg bg-[#1A1D3D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#11132A] cursor-pointer"
                  >
                    Sign In Now
                  </button>
                </div>
              ) : data.current_user_entry ? (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#8A1C7C] text-sm font-extrabold text-white tabular-nums">
                      #{data.current_user_entry.rank}
                    </div>
                    <div>
                      <div className="text-xs font-bold uppercase tracking-[0.06em] text-[#6B7280]">
                        Your Weekly Standing
                      </div>
                      <div className="text-sm font-bold text-[#1A1D3D]">
                        {data.current_user_entry.display_name}{' '}
                        <span className="text-xs font-semibold text-[#8A1C7C]">
                          · {data.current_user_entry.tier === 'paid' ? 'Paid Pro (20 Qs/day)' : 'Free Tier (10 Qs/day)'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-6 text-xs tabular-nums">
                    <div>
                      <div className="text-[#6B7280]">Points</div>
                      <div className="text-base font-extrabold text-[#8A1C7C]">
                        {data.current_user_entry.weekly_points}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#6B7280]">Accuracy</div>
                      <div className="text-base font-extrabold text-[#1A1D3D]">
                        {data.current_user_entry.accuracy_pct}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[#6B7280]">Challenges</div>
                      <div className="text-base font-extrabold text-[#1A1D3D]">
                        {data.current_user_entry.challenges_completed}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#6B7280]">Streak</div>
                      <div className="text-base font-extrabold text-[#B45309]">
                        {data.current_user_entry.streak_days}d
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#374151] sm:text-sm">
                    You haven&apos;t entered this week&apos;s leaderboard yet. Finish today&apos;s{' '}
                    <strong>{data.is_paid_member ? '20-question' : '10-question'}</strong> challenge to get ranked!
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/daily-challenge')}
                    className="rounded-lg bg-[#8A1C7C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] cursor-pointer"
                  >
                    Start Challenge →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-[360px] animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
        ) : !data || data.entries.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center">
            <Trophy className="mx-auto h-10 w-10 text-[#8A1C7C]" />
            <h2 className="mt-3 text-lg font-bold text-[#1A1D3D]">
              This Week&apos;s Leaderboard Just Opened
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#4B5563] sm:text-sm">
              No aspirant has submitted a Daily Challenge in the {data?.week_label ?? 'current'} cycle yet. Be the first to complete today&apos;s challenge and claim Rank #1.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/daily-challenge')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#8A1C7C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#6E1463] cursor-pointer"
              >
                Take Today&apos;s Daily Challenge
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/pricing')}
                className="inline-flex items-center gap-2 rounded-lg border border-[#D1D5DB] bg-white px-5 py-2.5 text-sm font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer"
              >
                Explore 20 Qs/Day Plans
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Top 3 Podium Cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {topThree.map((entry) => {
                const isFirst = entry.rank === 1;
                return (
                  <div
                    key={`podium-${entry.rank}-${entry.display_name}`}
                    className={`rounded-2xl border bg-white p-5 ${
                      isFirst ? 'border-2 border-[#8A1C7C]' : 'border-[#E5E7EB]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider tabular-nums ${
                          isFirst ? 'text-[#8A1C7C]' : 'text-[#4B5563]'
                        }`}
                      >
                        {isFirst ? <Trophy className="h-4 w-4" /> : <Medal className="h-4 w-4" />}
                        Rank #{entry.rank}
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                        {entry.tier === 'paid' ? 'Pro · 20 Qs' : 'Free · 10 Qs'}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F3E8F2] text-xs font-extrabold text-[#8A1C7C]">
                        {entry.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[#1A1D3D]">
                          {entry.display_name}
                          {entry.is_current_user ? ' (You)' : ''}
                        </div>
                        <div className="text-xs text-[#6B7280] tabular-nums">
                          {entry.accuracy_pct}% accuracy · {entry.streak_days}d streak
                        </div>
                      </div>
                    </div>
                    <div className="mt-4 flex items-baseline justify-between border-t border-[#F3F4F6] pt-3 tabular-nums">
                      <span className="text-xs text-[#6B7280]">
                        {entry.challenges_completed} challenge{entry.challenges_completed === 1 ? '' : 's'}
                      </span>
                      <span className="text-xl font-extrabold text-[#1A1D3D]">
                        {entry.weekly_points} <span className="text-xs font-semibold text-[#6B7280]">pts</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Full Rankings Table */}
            <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#EAECEF] bg-[#F8F9FB] text-[11px] font-bold uppercase tracking-[0.06em] text-[#4B5563]">
                      <th className="px-5 py-3.5">Rank</th>
                      <th className="px-4 py-3.5">Aspirant</th>
                      <th className="px-4 py-3.5 text-center">Plan Tier</th>
                      <th className="px-4 py-3.5 text-right">Challenges</th>
                      <th className="px-4 py-3.5 text-right">Accuracy</th>
                      <th className="px-4 py-3.5 text-right">Streak</th>
                      <th className="px-5 py-3.5 text-right">Weekly Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6] text-xs sm:text-sm tabular-nums">
                    {data.entries.map((entry) => (
                      <tr
                        key={`row-${entry.rank}-${entry.display_name}`}
                        className={entry.is_current_user ? 'bg-[#FDF2FA]' : 'hover:bg-[#FAFAFC]'}
                      >
                        <td className="px-5 py-3.5 font-extrabold text-[#1A1D3D]">#{entry.rank}</td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#F3F4F6] text-[11px] font-bold text-[#1A1D3D]">
                              {entry.initials}
                            </span>
                            <span className="font-semibold text-[#1A1D3D]">
                              {entry.display_name}
                              {entry.is_current_user && (
                                <span className="ml-1.5 text-xs font-bold text-[#8A1C7C]">(You)</span>
                              )}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-center text-xs font-semibold">
                          {entry.tier === 'paid' ? (
                            <span className="text-[#8A1C7C]">Pro · 20 Qs</span>
                          ) : (
                            <span className="text-[#6B7280]">Free · 10 Qs</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right font-medium text-[#374151]">
                          {entry.challenges_completed}
                        </td>
                        <td className="px-4 py-3.5 text-right font-medium text-[#374151]">
                          {entry.accuracy_pct}% ({entry.correct_answers}/{entry.total_answered})
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[#B45309]">
                          {entry.streak_days}d
                        </td>
                        <td className="px-5 py-3.5 text-right font-extrabold text-[#1A1D3D]">
                          {entry.weekly_points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* How Ranking Works Strip */}
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1A1D3D]">
              <Award className="h-4 w-4 text-[#8A1C7C]" />
              Points Per Question
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
              Every correct Daily Challenge answer earns <strong>+{data?.scoring_rules.points_per_correct ?? 10} points</strong>. Ties break by higher accuracy percentage first.
            </p>
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1A1D3D]">
              <Flame className="h-4 w-4 text-[#B45309]" />
              Daily Streak Bonus
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
              Maintain a daily habit to earn <strong>+{data?.scoring_rules.streak_bonus_per_day ?? 5} bonus points</strong> per consecutive day (up to +{data?.scoring_rules.max_streak_bonus ?? 25}/day).
            </p>
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1A1D3D]">
              <Sparkles className="h-4 w-4 text-[#8A1C7C]" />
              Free (10 Qs) vs Paid (20 Qs)
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
              Free accounts solve 10 questions/day. UP TGT &amp; All Exam Pass holders unlock <strong>20 questions/day</strong> for double practice and higher weekly totals.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
