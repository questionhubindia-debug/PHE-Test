import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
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
        <div className="h-24 animate-pulse rounded-[18px] bg-white border border-[#e8e3ef]" />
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
          <button
            type="button"
            onClick={() => onNavigate('/mock-tests')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#6d28d9] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#5b21b6]"
          >
            Explore Tests
            <ArrowRight className="h-4 w-4" />
          </button>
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

      {/* New-Student Empty Welcome Banner */}
      {data.is_new_student && (
        <section className="rounded-[22px] bg-gradient-to-r from-[#5b21b6] via-[#6d28d9] to-[#be185d] p-6 text-white shadow-lg sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1 text-xs font-bold">
                <Sparkles className="h-3.5 w-3.5" />
                Getting Started
              </div>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight">
                Start your first Physical Education CBT mock test
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#f3e8ff]">
                You haven&apos;t attempted a mock test yet. Pick a full-length or topic-wise paper from the Test Series, review the exam instructions, and submit your answers to unlock detailed section accuracy and solutions.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/mock-tests')}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#6d28d9] hover:bg-[#f3e8ff]"
              >
                Explore Test Series
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/practice-questions')}
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-bold text-white hover:bg-white/20"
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
          <div className="flex h-full flex-col justify-between rounded-[20px] border border-[#e8e3ef] bg-white p-6 shadow-[0_8px_28px_rgba(36,20,65,0.05)]">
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
                  <span className="text-xs font-semibold text-[#6b6479]">
                    {data.continue_preparation.test.category_name}
                  </span>
                )}
              </div>

              {data.continue_preparation ? (
                <>
                  <h2 className="mt-4 text-xl font-extrabold text-[#181326]">
                    {data.continue_preparation.test.exam_name}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#6b6479]">
                    {data.continue_preparation.test.short_description}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-4 text-xs font-semibold text-[#4c455c]">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="h-4 w-4 text-[#6d28d9]" />
                      {data.continue_preparation.test.question_count} Questions
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-[#db2777]" />
                      {data.continue_preparation.test.duration_minutes} Minutes
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Award className="h-4 w-4 text-[#6d28d9]" />
                      {data.continue_preparation.test.total_marks} Marks
                    </span>
                  </div>
                </>
              ) : (
                <div className="mt-4">
                  <h2 className="text-lg font-bold text-[#181326]">No open mock tests right now</h2>
                  <p className="mt-1 text-sm text-[#6b6479]">
                    Browse subjects and topics in Practice Questions while new tests are published.
                  </p>
                </div>
              )}
            </div>

            {data.continue_preparation && (
              <div className="mt-6 flex flex-wrap gap-3 border-t border-[#f0ecf7] pt-5">
                {data.continue_preparation.type === 'resume_attempt' &&
                data.continue_preparation.attempt_id ? (
                  <button
                    type="button"
                    onClick={() => onResumeAttempt(data.continue_preparation!.attempt_id!)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#6d28d9] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#5b21b6]"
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
                    className="inline-flex items-center gap-2 rounded-xl bg-[#6d28d9] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#5b21b6]"
                  >
                    View Test &amp; Instructions
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('/practice-questions')}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#e8e3ef] bg-white px-4 py-2.5 text-sm font-semibold text-[#181326] hover:bg-[#f8f7fc]"
                >
                  <Compass className="h-4 w-4 text-[#6d28d9]" />
                  Practice by Topic
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="flex h-full flex-col rounded-[20px] border border-[#e8e3ef] bg-white p-6 shadow-[0_8px_28px_rgba(36,20,65,0.05)]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#181326]">Weekly Progress</h2>
                <p className="text-xs text-[#6b6479]">Actual activity over the last 7 days</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#f4f2f9] px-2.5 py-1 text-[11px] font-semibold text-[#524c63]">
                <Calendar className="h-3.5 w-3.5 text-[#6d28d9]" />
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
                    <span className="text-[10px] font-bold text-[#6b6479] tabular-nums">
                      {day.avg_score_pct !== null
                        ? `${day.avg_score_pct}%`
                        : day.attempts_count > 0
                          ? `${day.attempts_count}x`
                          : ''}
                    </span>
                    <div className="flex h-[110px] w-full items-end justify-center rounded-lg bg-[#f8f7fc] p-1">
                      <div
                        className={`w-6 rounded-md transition-all ${
                          day.attempts_count === 0
                            ? 'bg-[#e8e3ef]'
                            : day.is_today
                              ? 'bg-gradient-to-t from-[#6d28d9] to-[#db2777]'
                              : 'bg-[#a78bfa]'
                        }`}
                        style={{ height: `${heightPct}%` }}
                        title={`${day.day}: ${day.attempts_count} attempt(s)${
                          day.avg_score_pct !== null ? `, avg ${day.avg_score_pct}%` : ''
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[11px] font-semibold ${
                        day.is_today ? 'text-[#6d28d9]' : 'text-[#6b6479]'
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
              <h2 className="text-lg font-extrabold text-[#181326]">Recommended Tests</h2>
              <p className="text-xs text-[#6b6479]">
                Unattempted and high-priority PE exams aligned with your syllabus.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/mock-tests')}
              className="text-xs font-bold text-[#6d28d9] hover:text-[#5b21b6]"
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
      <section className="rounded-[20px] border border-[#e8e3ef] bg-white p-6 shadow-[0_8px_28px_rgba(36,20,65,0.05)]">
        <div className="mb-4 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-[#181326]">Recent Activity</h2>
            <p className="text-xs text-[#6b6479]">
              Your latest exam attempts and server-verified scores.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/results')}
            className="text-xs font-bold text-[#6d28d9] hover:text-[#5b21b6]"
          >
            All Results →
          </button>
        </div>

        {data.recent_activity.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#e8e3ef] bg-[#f8f7fc] p-6 text-center text-sm text-[#6b6479]">
            No attempts recorded yet. Your completed and in-progress exams will appear here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e8e3ef] text-[11px] font-bold uppercase tracking-wider text-[#8d859c]">
                  <th className="py-3 pr-4">Test Name</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0ecf7] text-sm">
                {data.recent_activity.map((item) => (
                  <tr key={item.attempt_id} className="hover:bg-[#f8f7fc]">
                    <td className="py-3.5 pr-4">
                      <div className="font-bold text-[#181326]">{item.exam_name}</div>
                      <div className="text-xs text-[#6b6479]">{item.category_name}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#6b6479]">
                      {formatShortDate(item.submitted_at || item.started_at)}
                    </td>
                    <td className="py-3.5 px-4 font-bold tabular-nums text-[#181326]">
                      {item.status === 'submitted' && item.score !== null ? (
                        <span>
                          {item.score}/{item.total_marks}{' '}
                          {item.percentage !== null && (
                            <span className="text-xs font-semibold text-[#6d28d9]">
                              ({item.percentage}%)
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-xs font-normal text-[#8d859c]">Pending</span>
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
                          className="rounded-lg bg-[#6d28d9] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#5b21b6]"
                        >
                          Resume
                        </button>
                      ) : item.review_allowed ? (
                        <button
                          type="button"
                          onClick={() => onOpenResultReview(item.attempt_id)}
                          className="rounded-lg border border-[#d8c8f5] bg-[#f3e8ff] px-3 py-1.5 text-xs font-bold text-[#6d28d9] hover:bg-[#e9d5ff]"
                        >
                          Review
                        </button>
                      ) : (
                        <span className="text-xs text-[#8d859c]">Review locked</span>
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
