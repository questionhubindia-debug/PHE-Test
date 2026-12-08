import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Coins,
  FileJson,
  Flame,
  Gift,
  Layers,
  MessageSquareWarning,
  Users,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi.ts';
import type { AdminDashboardSummary } from '../../types/admin.ts';

export type AdminModuleTab =
  | 'dashboard'
  | 'analytics'
  | 'json_upload'
  | 'catalog'
  | 'categories'
  | 'premium'
  | 'referrals'
  | 'feedback'
  | 'students'
  | 'settings';

interface AdminDashboardModuleProps {
  onNavigateTab: (tab: AdminModuleTab) => void;
  onRequireAdminAuth?: () => void;
}

export function AdminDashboardModule({
  onNavigateTab,
  onRequireAdminAuth,
}: AdminDashboardModuleProps) {
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getDashboard();
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !summary) {
    return (
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#5F6368]">
        Loading live Supabase overview…
      </div>
    );
  }

  if (error || !summary) {
    const isAuthErr = Boolean(error && /authentication|privileges|sign in/i.test(error));
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-white p-6 text-xs text-[#B91C1C]">
        <span>{error || 'Unable to load dashboard summary.'}</span>
        {isAuthErr && onRequireAdminAuth && (
          <button
            type="button"
            onClick={onRequireAdminAuth}
            className="rounded-lg bg-[#8A1C7C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] cursor-pointer"
          >
            Re-authenticate Admin
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      {/* 4 Core KPI Metrics */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
          <div className="text-[11px] font-medium text-[#5F6368] sm:text-xs">Published Tests</div>
          <div className="mt-1.5 text-xl font-bold tracking-[-0.02em] text-[#1A1D3D] tabular-nums sm:mt-2 sm:text-2xl">
            {summary.totals.published_tests}
          </div>
          <div className="mt-1 text-[11px] text-[#5F6368] tabular-nums sm:text-xs">
            {summary.totals.free_tests ?? 0} free · {summary.totals.paid_tests ?? 0} paid · {summary.totals.draft_tests} draft
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
          <div className="text-[11px] font-medium text-[#5F6368] sm:text-xs">Active Questions</div>
          <div className="mt-1.5 text-xl font-bold tracking-[-0.02em] text-[#1A1D3D] tabular-nums sm:mt-2 sm:text-2xl">
            {summary.totals.active_questions}
          </div>
          <div className="mt-1 text-[11px] text-[#5F6368] tabular-nums sm:text-xs">
            {summary.totals.draft_or_pending_questions} draft/pending
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
          <div className="text-[11px] font-medium text-[#5F6368] sm:text-xs">Unique Students</div>
          <div className="mt-1.5 text-xl font-bold tracking-[-0.02em] text-[#1A1D3D] tabular-nums sm:mt-2 sm:text-2xl">
            {summary.totals.registered_students}
          </div>
          <div className="mt-1 text-[11px] text-[#15803D] tabular-nums sm:text-xs">
            {summary.totals.students_attempted ?? 0} attempted ·{' '}
            {summary.supabase_connected ? 'Supabase' : 'Local'}
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
          <div className="text-[11px] font-medium text-[#5F6368] sm:text-xs">Exam Attempts</div>
          <div className="mt-1.5 text-xl font-bold tracking-[-0.02em] text-[#1A1D3D] tabular-nums sm:mt-2 sm:text-2xl">
            {summary.totals.total_attempts}
          </div>
          <div className="mt-1 text-[11px] text-[#5F6368] tabular-nums sm:text-xs">
            by {summary.totals.students_attempted ?? 0} student
            {(summary.totals.students_attempted ?? 0) === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Daily Challenge, Refer & Earn, and Question Feedback Live Snapshot */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#5F6368] sm:text-xs">
            <span>Daily Challenge (Today IST)</span>
            <Flame className="h-4 w-4 shrink-0 text-[#EA580C]" />
          </div>
          <div className="mt-1.5 text-xl font-bold tracking-[-0.02em] text-[#1A1D3D] tabular-nums sm:mt-2 sm:text-2xl">
            {summary.daily_challenge?.today_submissions ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-[#5F6368] tabular-nums sm:text-xs">
            {summary.daily_challenge?.week_submissions ?? 0} this week ·{' '}
            {summary.daily_challenge?.total_submissions ?? 0} total submissions
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#5F6368] sm:text-xs">
            <span>Permanent Referral IDs</span>
            <Gift className="h-4 w-4 shrink-0 text-[#8A1C7C]" />
          </div>
          <div className="mt-1.5 text-xl font-bold tracking-[-0.02em] text-[#1A1D3D] tabular-nums sm:mt-2 sm:text-2xl">
            {summary.referral_stats?.total_wallets ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-[#5F6368] tabular-nums sm:text-xs">
            {summary.referral_stats?.total_referrals ?? 0} referrals ·{' '}
            {summary.referral_stats?.converted_referrals ?? 0} converted
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#5F6368] sm:text-xs">
              <span>Circulating Referral Coins</span>
              <Coins className="h-4 w-4 shrink-0 text-[#D97706]" />
            </div>
            <div className="mt-1.5 text-xl font-bold tracking-[-0.02em] text-[#1A1D3D] tabular-nums sm:mt-2 sm:text-2xl">
              ₹{summary.referral_stats?.total_coins_circulating ?? 0}
            </div>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
            <span className={summary.referral_stats?.is_enabled !== false ? 'text-[#15803D] font-medium' : 'text-[#B45309] font-medium'}>
              {summary.referral_stats?.is_enabled !== false ? 'Program Active' : 'Paused'}
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('referrals')}
              className="font-semibold text-[#8A1C7C] hover:underline cursor-pointer"
            >
              Manage IDs →
            </button>
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#5F6368] sm:text-xs">
              <span>Open Question Reports</span>
              <MessageSquareWarning className="h-4 w-4 shrink-0 text-[#B45309]" />
            </div>
            <div className="mt-1.5 text-xl font-bold tracking-[-0.02em] text-[#1A1D3D] tabular-nums sm:mt-2 sm:text-2xl">
              {summary.question_feedback?.unresolved ?? 0}
            </div>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
            <span className="text-[#5F6368] tabular-nums">
              {summary.question_feedback?.total ?? 0} total comments
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('feedback')}
              className="font-semibold text-[#8A1C7C] hover:underline cursor-pointer"
            >
              Monitor →
            </button>
          </div>
        </div>
      </div>

      {/* Quick Actions + Recent Attempts */}
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-12">
        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 lg:col-span-5 space-y-3.5 sm:space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#1A1D3D] sm:text-base">Quick Actions</h2>
            <p className="mt-0.5 text-[11.5px] text-[#5F6368] sm:text-xs">
              Jump directly to uploading mock tests, editing questions, or reviewing student attempts.
            </p>
          </div>
          <div className="grid gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('json_upload')}
              className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-[#8A1C7C] px-3.5 py-3 text-left text-xs font-semibold text-white hover:bg-[#6E1463] cursor-pointer sm:px-4"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <FileJson className="h-4 w-4 shrink-0" />
                <span className="truncate">Upload JSON Mock Test</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('catalog')}
              className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-3 text-left text-xs font-semibold text-[#1A1D3D] hover:bg-[#FDF2FA] hover:border-[#F3D1EC] cursor-pointer sm:px-4"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <Layers className="h-4 w-4 shrink-0 text-[#8A1C7C]" />
                <span className="truncate">Manage Tests &amp; Question Bank</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#5F6368]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('students')}
              className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-3 text-left text-xs font-semibold text-[#1A1D3D] hover:bg-[#EFF6FF] hover:border-[#BFDBFE] cursor-pointer sm:px-4"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <Users className="h-4 w-4 shrink-0 text-[#2563EB]" />
                <span className="truncate">View Students &amp; Results</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#5F6368]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('referrals')}
              className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-3 text-left text-xs font-semibold text-[#1A1D3D] hover:bg-[#FDF2FA] hover:border-[#F3D1EC] cursor-pointer sm:px-4"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <Gift className="h-4 w-4 shrink-0 text-[#8A1C7C]" />
                <span className="truncate">Refer &amp; Earn &amp; Referral IDs</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#5F6368]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('feedback')}
              className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-3 text-left text-xs font-semibold text-[#1A1D3D] hover:bg-[#FFFBEB] hover:border-[#FDE68A] cursor-pointer sm:px-4"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <MessageSquareWarning className="h-4 w-4 shrink-0 text-[#B45309]" />
                <span className="truncate">
                  Question Answer Feedback ({summary.question_feedback?.unresolved ?? 0} open)
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#5F6368]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('analytics')}
              className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-3 text-left text-xs font-semibold text-[#1A1D3D] hover:bg-[#ECFDF5] hover:border-[#BBF7D0] cursor-pointer sm:px-4"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <BarChart3 className="h-4 w-4 shrink-0 text-[#0F766E]" />
                <span className="truncate">Website &amp; GA4 Analytics</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#5F6368]" />
            </button>
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#1A1D3D] sm:text-base">Recent Exam Attempts</h2>
              <p className="mt-0.5 text-[11px] text-[#5F6368]">
                Individual test attempts — repeat attempts still count as 1 unique student.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('students')}
              className="text-xs font-semibold text-[#8A1C7C] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View unique students
            </button>
          </div>

          {/* Mobile stacked attempt cards */}
          <div className="mt-3 divide-y divide-[#EAECEF] sm:hidden">
            {summary.recent_attempts.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#5F6368]">
                No student attempts recorded yet.
              </div>
            ) : (
              summary.recent_attempts.map((att) => (
                <div key={att.attempt_id} className="flex items-start justify-between gap-2.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-[#111318]">{att.student_name}</div>
                    <div className="truncate text-[11px] text-[#5F6368]">{att.student_email}</div>
                    <div className="mt-1 line-clamp-2 text-[11.5px] font-medium text-[#4B5563]">
                      {att.exam_name}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono text-xs font-semibold tabular-nums text-[#111318]">
                      {att.score !== null ? `${att.score}/${att.total_marks}` : '—'}
                    </div>
                    <span
                      className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        att.status === 'submitted'
                          ? 'bg-[#ECFDF3] text-[#15803D]'
                          : 'bg-[#FFF7ED] text-[#C2410C]'
                      }`}
                    >
                      {att.status === 'submitted' ? 'Submitted' : 'In Progress'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop attempts table */}
          <div className="mt-4 hidden overflow-x-auto sm:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
                <tr>
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Exam</th>
                  <th className="py-2 pr-3 text-right">Score</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECEF]">
                {summary.recent_attempts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[#5F6368]">
                      No student attempts recorded yet.
                    </td>
                  </tr>
                ) : (
                  summary.recent_attempts.map((att) => (
                    <tr key={att.attempt_id} className="hover:bg-[#F8F9FA]">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#111318]">{att.student_name}</div>
                        <div className="text-[11px] text-[#5F6368]">{att.student_email}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[#4B5563]">{att.exam_name}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-[#111318]">
                        {att.score !== null ? `${att.score}/${att.total_marks}` : '—'}
                      </td>
                      <td className="py-2.5 text-right font-medium text-[#4B5563]">
                        {att.status === 'submitted' ? 'Submitted' : 'In Progress'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent JSON Imports */}
      <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#1A1D3D] sm:text-base">Recent JSON Uploads</h2>
          <button
            type="button"
            onClick={() => onNavigateTab('json_upload')}
            className="text-xs font-semibold text-[#8A1C7C] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Upload new JSON
          </button>
        </div>

        {/* Mobile JSON imports list */}
        <div className="mt-3 divide-y divide-[#EAECEF] sm:hidden">
          {summary.recent_imports.length === 0 ? (
            <div className="py-5 text-center text-xs text-[#5F6368]">
              No JSON imports recorded in this session yet.
            </div>
          ) : (
            summary.recent_imports.map((imp) => (
              <div key={imp.import_id} className="flex items-start justify-between gap-2.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-[#111318]">{imp.file_name}</div>
                  <div className="truncate text-[11px] text-[#4B5563]">
                    {imp.exam_name || 'Question Bank'}
                  </div>
                  <div className="mt-0.5 text-[10.5px] tabular-nums text-[#5F6368]">
                    {new Date(imp.created_at).toLocaleString()}
                  </div>
                </div>
                <span className="shrink-0 rounded-md bg-[#FDF2FA] px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-[#8A1C7C]">
                  {imp.imported_count} Qs
                </span>
              </div>
            ))
          )}
        </div>

        {/* Desktop JSON imports table */}
        <div className="mt-4 hidden overflow-x-auto sm:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
              <tr>
                <th className="py-2 pr-4">File</th>
                <th className="py-2 pr-4">Test / Target</th>
                <th className="py-2 pr-4 text-right">Questions</th>
                <th className="py-2 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAECEF]">
              {summary.recent_imports.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-5 text-center text-[#5F6368]">
                    No JSON imports recorded in this session yet.
                  </td>
                </tr>
              ) : (
                summary.recent_imports.map((imp) => (
                  <tr key={imp.import_id} className="hover:bg-[#F8F9FA]">
                    <td className="py-2.5 pr-4 font-semibold text-[#111318]">{imp.file_name}</td>
                    <td className="py-2.5 pr-4 text-[#4B5563]">{imp.exam_name || 'Question Bank'}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{imp.imported_count}</td>
                    <td className="py-2.5 text-right tabular-nums text-[#5F6368]">
                      {new Date(imp.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
