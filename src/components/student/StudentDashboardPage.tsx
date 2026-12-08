import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Compass,
  Copy,
  FileText,
  Gift,
  Layers,
  Play,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { studentApi } from '../../lib/studentApi.ts';
import type { StudentDashboardPayload } from '../../types/student.ts';
import {
  ErrorState,
  LoadingSkeleton,
  MetricCard,
  PageHeading,
  StatusBadge,
  TestCard,
} from './StudentUiKit.tsx';

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatPracticeMinutes(minutes: number | null): { value: string; subtext: string } {
  if (minutes === null) {
    return { value: '—', subtext: 'Tracked once you submit a timed test' };
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return {
    value: h > 0 ? `${h}h ${m}m` : `${m}m`,
    subtext: 'Verified timed exam duration',
  };
}

export function StudentDashboardPage({
  onNavigate,
  onResumeAttempt,
  onOpenResultReview,
}: {
  onNavigate: (path: string) => void;
  onResumeAttempt: (attemptId: string) => void;
  onOpenResultReview: (attemptId: string) => void;
}) {
  const [data, setData] = useState<StudentDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);

  function copyReferralText(value: string, field: 'code' | 'link') {
    void navigator.clipboard?.writeText(value);
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 2200);
  }

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await studentApi.getDashboard();
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 animate-pulse rounded-2xl bg-white border border-[#E5E7EB]" />
        <LoadingSkeleton cards={3} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        message={error || 'Unable to load dashboard data.'}
        onRetry={() => void loadDashboard()}
      />
    );
  }

  const firstName = data.student.full_name.trim().split(/\s+/)[0] || 'Student';
  const practiceInfo = formatPracticeMinutes(data.kpis.practice_minutes);
  const maxBar = Math.max(
    1,
    ...data.weekly_progress.map((d) => (d.avg_score_pct !== null ? d.avg_score_pct : d.attempts_count * 25))
  );

  return (
    <div className="space-y-7">
      {/* Header */}
      <PageHeading
        eyebrow="Student Dashboard"
        title={`Welcome back, ${firstName}`}
        description={
          data.student.target_exam
            ? `Preparing for ${data.student.target_exam}. Stay consistent with weekly mock tests and topic drills.`
            : 'Track your Physical Education mock test progress, resume active exams, and review finalized scores.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/subscriptions')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer"
            >
              <Layers className="h-4 w-4 text-[#8A1C7C]" />
              My Subscriptions
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mock-tests')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#8A1C7C] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#6E1463] cursor-pointer"
            >
              Explore Tests
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        }
      />

      {/* KPI Cards — Strictly Real Server Data */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Tests Attempted"
          value={String(data.kpis.tests_attempted)}
          subtext={`${data.kpis.completed_tests} completed & scored`}
          icon={<FileText className="h-4 w-4" />}
          accent="purple"
        />
        <MetricCard
          label="Average Score"
          value={data.kpis.average_score_pct !== null ? `${data.kpis.average_score_pct}%` : '—'}
          subtext={
            data.kpis.completed_tests > 0
              ? 'Across finalized attempts'
              : 'Complete a mock to see average'
          }
          icon={<TrendingUp className="h-4 w-4" />}
          accent="magenta"
        />
        <MetricCard
          label="Best Score"
          value={data.kpis.best_score_pct !== null ? `${data.kpis.best_score_pct}%` : '—'}
          subtext={
            data.kpis.best_score_pct !== null ? 'Highest finalized result' : 'No finalized score yet'
          }
          icon={<Award className="h-4 w-4" />}
          accent="success"
        />
        <MetricCard
          label="Practice Time"
          value={practiceInfo.value}
          subtext={practiceInfo.subtext}
          icon={<Clock className="h-4 w-4" />}
          accent="warning"
        />
      </div>

      {/* Personal Referral ID & Coins Highlight Card */}
      {data.referral && (
        <section className="rounded-2xl border border-[#F3D1EC] bg-gradient-to-r from-[#FDF2FA] via-white to-[#EFF6FF] p-5 sm:p-6 shadow-xs">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.08em] text-[#8A1C7C]">
                <Gift className="h-4 w-4" />
                <span>Your Permanent Referral ID</span>
                <span className="text-[#9CA3AF]">·</span>
                <span className="text-[#15803D] tabular-nums">
                  {data.referral.coin_balance} Coins (₹{data.referral.coin_balance})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <code className="rounded-xl border border-[#E5B8DE] bg-white px-4 py-2 font-mono text-lg font-extrabold tracking-[0.14em] text-[#1A1D3D] shadow-2xs">
                  {data.referral.referral_code}
                </code>
                <div className="text-xs text-[#4B5563]">
                  <div className="font-semibold text-[#1A1D3D]">
                    {data.referral.total_referred} friend{data.referral.total_referred === 1 ? '' : 's'} joined
                    {data.referral.subscribed_referred > 0
                      ? ` · ${data.referral.subscribed_referred} upgraded`
                      : ''}
                  </div>
                  <div>
                    Earn +{data.referral.signup_reward_coins} Coins on signup &amp; up to +{data.referral.all_exam_purchase_bonus_coins} Coins on pass upgrades.
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => copyReferralText(data.referral!.referral_code, 'code')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#E5B8DE] bg-white px-3.5 py-2 text-xs font-semibold text-[#8A1C7C] transition hover:bg-[#FDF2FA] whitespace-nowrap cursor-pointer"
              >
                {copiedField === 'code' ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedField === 'code' ? 'ID Copied' : 'Copy Referral ID'}
              </button>
              <button
                type="button"
                onClick={() => copyReferralText(data.referral!.share_url, 'link')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] whitespace-nowrap cursor-pointer"
              >
                {copiedField === 'link' ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Coins className="h-3.5 w-3.5 text-[#8A1C7C]" />}
                {copiedField === 'link' ? 'Link Copied' : 'Copy Invite Link'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/refer')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#6E1463] whitespace-nowrap cursor-pointer"
              >
                Refer &amp; Earn
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* New-Student Empty Welcome Banner */}
      {data.is_new_student && (
        <section className="rounded-2xl bg-gradient-to-r from-[#1A1D3D] via-[#4E165C] to-[#8A1C7C] p-6 text-white shadow-sm sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#FACC15]">
                <Sparkles className="h-3.5 w-3.5" />
                Getting Started
              </div>
              <h2 className="mt-2.5 text-2xl font-bold tracking-[-0.025em]">
                Start your first Physical Education CBT mock test
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-white/85">
                You haven&apos;t attempted a mock test yet. Pick a full-length or topic-wise paper from the Test Series, review the exam instructions, and submit your answers to unlock detailed section accuracy and solutions.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/mock-tests')}
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#8A1C7C] transition hover:bg-[#FDF2FA]"
              >
                Explore Test Series
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/practice-questions')}
                className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                <BookOpen className="h-4 w-4" />
                Practice Questions
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Continue Preparation + Weekly Progress */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="flex h-full flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <StatusBadge
                  tone={data.continue_preparation?.type === 'resume_attempt' ? 'warning' : 'purple'}
                >
                  {data.continue_preparation?.type === 'resume_attempt'
                    ? 'Attempt In Progress'
                    : 'Continue Preparation'}
                </StatusBadge>
                {data.continue_preparation && (
                  <span className="text-xs font-medium text-[#5F6368]">
                    {data.continue_preparation.test.category_name}
                  </span>
                )}
              </div>

              {data.continue_preparation ? (
                <>
                  <h2 className="mt-4 text-xl font-medium tracking-[-0.02em] text-[#111318]">
                    {data.continue_preparation.test.exam_name}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#5F6368]">
                    {data.continue_preparation.test.short_description}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-4 text-xs font-medium text-[#4B5563]">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="h-4 w-4 text-[#2563EB]" />
                      {data.continue_preparation.test.question_count} Questions
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-[#4B5563]" />
                      {data.continue_preparation.test.duration_minutes} Minutes
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Award className="h-4 w-4 text-[#2563EB]" />
                      {data.continue_preparation.test.total_marks} Marks
                    </span>
                  </div>
                </>
              ) : (
                <div className="mt-4">
                  <h2 className="text-lg font-semibold text-[#111318]">No open mock tests right now</h2>
                  <p className="mt-1 text-sm text-[#5F6368]">
                    Browse subjects and topics in Practice Questions while new tests are published.
                  </p>
                </div>
              )}
            </div>

            {data.continue_preparation && (
              <div className="mt-6 flex flex-wrap gap-3 border-t border-[#EAECEF] pt-5">
                {data.continue_preparation.type === 'resume_attempt' &&
                data.continue_preparation.attempt_id ? (
                  <button
                    type="button"
                    onClick={() => onResumeAttempt(data.continue_preparation!.attempt_id!)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#8A1C7C] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#6E1463]"
                  >
                    <Play className="h-4 w-4" />
                    Resume Examination
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(
                        `/mock-tests/${data.continue_preparation!.test.slug || data.continue_preparation!.test.exam_id}`
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-[#8A1C7C] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#6E1463]"
                  >
                    View Test &amp; Instructions
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('/practice-questions')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C]"
                >
                  <Compass className="h-4 w-4 text-[#8A1C7C]" />
                  Practice by Topic
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="flex h-full flex-col rounded-2xl border border-[#E5E7EB] bg-white p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#111318]">Weekly Progress</h2>
                <p className="text-xs text-[#5F6368]">Actual activity over the last 7 days</p>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5F6368]">
                <Calendar className="h-3.5 w-3.5 text-[#2563EB]" />
                7 Days
              </span>
            </div>

            <div className="mt-6 flex flex-1 items-end justify-between gap-2 pt-4" style={{ minHeight: 165 }}>
              {data.weekly_progress.map((day) => {
                const metricVal =
                  day.avg_score_pct !== null ? day.avg_score_pct : day.attempts_count * 25;
                const heightPct =
                  day.attempts_count > 0 ? Math.max(18, Math.round((metricVal / maxBar) * 100)) : 8;
                return (
                  <div key={day.date} className="flex flex-1 flex-col items-center gap-2">
                    <span className="text-[10px] font-semibold text-[#5F6368] tabular-nums">
                      {day.avg_score_pct !== null
                        ? `${day.avg_score_pct}%`
                        : day.attempts_count > 0
                          ? `${day.attempts_count}x`
                          : ''}
                    </span>
                    <div className="flex h-[110px] w-full items-end justify-center rounded-lg bg-[#F8F9FA] p-1">
                      <div
                        className={`w-6 rounded-md transition-all ${
                          day.attempts_count === 0
                            ? 'bg-[#EAECEF]'
                            : day.is_today
                              ? 'bg-[#8A1C7C]'
                              : 'bg-[#D89AD0]'
                        }`}
                        style={{ height: `${heightPct}%` }}
                        title={`${day.day}: ${day.attempts_count} attempt(s)${
                          day.avg_score_pct !== null ? `, avg ${day.avg_score_pct}%` : ''
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[11px] font-medium ${
                        day.is_today ? 'text-[#8A1C7C] font-bold' : 'text-[#6B7280]'
                      }`}
                    >
                      {day.day}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Recommended Tests */}
      {data.recommended_tests.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-medium tracking-[-0.02em] text-[#111318]">Recommended Tests</h2>
              <p className="text-xs text-[#5F6368]">
                Unattempted and high-priority PE exams aligned with your syllabus.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/mock-tests')}
              className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
            >
              View all →
            </button>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.recommended_tests.map((test) => (
              <TestCard
                key={test.exam_id}
                test={test}
                onViewTest={(slug) => onNavigate(`/mock-tests/${slug}`)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Recent Activity */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
        <div className="mb-4 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-medium tracking-[-0.02em] text-[#111318]">Recent Activity</h2>
            <p className="text-xs text-[#5F6368]">
              Your latest exam attempts and server-verified scores.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/results')}
            className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
          >
            All Results →
          </button>
        </div>

        {data.recent_activity.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F8F9FA] p-6 text-center text-sm text-[#5F6368]">
            No attempts recorded yet. Your completed and in-progress exams will appear here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#EAECEF] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                  <th className="py-3 pr-4">Test Name</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECEF] text-sm">
                {data.recent_activity.map((item) => (
                  <tr key={item.attempt_id} className="hover:bg-[#F8F9FA]">
                    <td className="py-3.5 pr-4">
                      <div className="font-semibold text-[#111318]">{item.exam_name}</div>
                      <div className="text-xs text-[#5F6368]">{item.category_name}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#5F6368]">
                      {formatShortDate(item.submitted_at || item.started_at)}
                    </td>
                    <td className="py-3.5 px-4 font-semibold tabular-nums text-[#111318]">
                      {item.status === 'submitted' && item.score !== null ? (
                        <span>
                          {item.score}/{item.total_marks}{' '}
                          {item.percentage !== null && (
                            <span className="text-xs font-medium text-[#2563EB]">
                              ({item.percentage}%)
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-xs font-normal text-[#6B7280]">Pending</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {item.status === 'submitted' ? (
                        <StatusBadge tone="success">
                          <CheckCircle2 className="h-3 w-3" />
                          Completed
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone="warning">In Progress</StatusBadge>
                      )}
                    </td>
                    <td className="py-3.5 pl-4 text-right">
                      {item.status === 'in_progress' ? (
                        <button
                          type="button"
                          onClick={() => onResumeAttempt(item.attempt_id)}
                          className="rounded-lg bg-[#8A1C7C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#6E1463]"
                        >
                          Resume
                        </button>
                      ) : item.review_allowed ? (
                        <button
                          type="button"
                          onClick={() => onOpenResultReview(item.attempt_id)}
                          className="rounded-lg border border-[#F3D1EC] bg-[#FDF2FA] px-3.5 py-1.5 text-xs font-semibold text-[#8A1C7C] hover:bg-[#8A1C7C] hover:text-white"
                        >
                          Review
                        </button>
                      ) : (
                        <span className="text-xs text-[#6B7280]">Review locked</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
