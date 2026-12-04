import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, FileJson, Layers, Users } from 'lucide-react';
import { adminApi } from '../../lib/adminApi.ts';
import type { AdminDashboardSummary } from '../../types/admin.ts';

export type AdminModuleTab = 'dashboard' | 'json_upload' | 'catalog' | 'students';

interface AdminDashboardModuleProps {
  onNavigateTab: (tab: AdminModuleTab) => void;
}

export function AdminDashboardModule({ onNavigateTab }: AdminDashboardModuleProps) {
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
      <div className="rounded-xl border border-[#e8e3ef] bg-white p-8 text-center text-xs text-[#6b6479]">
        Loading live Supabase overview…
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="rounded-xl border border-[#fecaca] bg-white p-6 text-xs text-[#b91c1c]">
        {error || 'Unable to load dashboard summary.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 4 Core KPI Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#e8e3ef] bg-white p-5">
          <div className="text-xs font-medium text-[#6b6479]">Published Mock Tests</div>
          <div className="mt-2 text-2xl font-extrabold text-[#181326] tabular-nums">
            {summary.totals.published_tests}
          </div>
          <div className="mt-1 text-xs text-[#6b6479] tabular-nums">
            {summary.totals.draft_tests} draft tests
          </div>
        </div>

        <div className="rounded-xl border border-[#e8e3ef] bg-white p-5">
          <div className="text-xs font-medium text-[#6b6479]">Active Questions</div>
          <div className="mt-2 text-2xl font-extrabold text-[#181326] tabular-nums">
            {summary.totals.active_questions}
          </div>
          <div className="mt-1 text-xs text-[#6b6479] tabular-nums">
            {summary.totals.draft_or_pending_questions} draft or pending
          </div>
        </div>

        <div className="rounded-xl border border-[#e8e3ef] bg-white p-5">
          <div className="text-xs font-medium text-[#6b6479]">Registered Students</div>
          <div className="mt-2 text-2xl font-extrabold text-[#181326] tabular-nums">
            {summary.totals.registered_students}
          </div>
          <div className="mt-1 text-xs text-[#15803d]">
            {summary.supabase_connected ? 'Supabase connected' : 'Local fallback'}
          </div>
        </div>

        <div className="rounded-xl border border-[#e8e3ef] bg-white p-5">
          <div className="text-xs font-medium text-[#6b6479]">Total Attempts</div>
          <div className="mt-2 text-2xl font-extrabold text-[#181326] tabular-nums">
            {summary.totals.total_attempts}
          </div>
          <div className="mt-1 text-xs text-[#6b6479] tabular-nums">
            {summary.content_health.missing_explanations} missing explanations
          </div>
        </div>
      </div>

      {/* Quick Actions + Recent Uploads */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#e8e3ef] bg-white p-6 lg:col-span-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#181326]">Quick Actions</h2>
            <p className="mt-0.5 text-xs text-[#6b6479]">
              Jump directly to uploading mock tests, editing questions, or reviewing student attempts.
            </p>
          </div>
          <div className="grid gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('json_upload')}
              className="flex items-center justify-between rounded-lg bg-[#6d28d9] px-4 py-3 text-xs font-bold text-white hover:bg-[#5b21b6] whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-2">
                <FileJson className="h-4 w-4" />
                Upload JSON Mock Test
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('catalog')}
              className="flex items-center justify-between rounded-lg border border-[#e8e3ef] bg-white px-4 py-3 text-xs font-semibold text-[#181326] hover:bg-[#f8f7fc] whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#6d28d9]" />
                Manage Tests &amp; Question Bank
              </span>
              <ArrowRight className="h-4 w-4 text-[#6b6479]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('students')}
              className="flex items-center justify-between rounded-lg border border-[#e8e3ef] bg-white px-4 py-3 text-xs font-semibold text-[#181326] hover:bg-[#f8f7fc] whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-2">
                <Users className="h-4 w-4 text-[#6d28d9]" />
                View Students &amp; Results
              </span>
              <ArrowRight className="h-4 w-4 text-[#6b6479]" />
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#e8e3ef] bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#181326]">Recent Student Attempts</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('students')}
              className="text-xs font-semibold text-[#6d28d9] hover:underline whitespace-nowrap shrink-0"
            >
              View all students
            </button>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e8e3ef] text-[11px] font-semibold uppercase tracking-wide text-[#6b6479]">
                <tr>
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Exam</th>
                  <th className="py-2 pr-3 text-right">Score</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0ecf7]">
                {summary.recent_attempts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[#6b6479]">
                      No student attempts recorded yet.
                    </td>
                  </tr>
                ) : (
                  summary.recent_attempts.map((att) => (
                    <tr key={att.attempt_id} className="hover:bg-[#faf9fc]">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#181326]">{att.student_name}</div>
                        <div className="text-[11px] text-[#6b6479]">{att.student_email}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[#4c455c]">{att.exam_name}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-[#181326]">
                        {att.score !== null ? `${att.score}/${att.total_marks}` : '—'}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-[#4c455c]">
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
      <div className="rounded-xl border border-[#e8e3ef] bg-white p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#181326]">Recent JSON Uploads</h2>
          <button
            type="button"
            onClick={() => onNavigateTab('json_upload')}
            className="text-xs font-semibold text-[#6d28d9] hover:underline whitespace-nowrap shrink-0"
          >
            Upload new JSON
          </button>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e8e3ef] text-[11px] font-semibold uppercase tracking-wide text-[#6b6479]">
              <tr>
                <th className="py-2 pr-4">File</th>
                <th className="py-2 pr-4">Test / Target</th>
                <th className="py-2 pr-4 text-right">Questions</th>
                <th className="py-2 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0ecf7]">
              {summary.recent_imports.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-5 text-center text-[#6b6479]">
                    No JSON imports recorded in this session yet.
                  </td>
                </tr>
              ) : (
                summary.recent_imports.map((imp) => (
                  <tr key={imp.import_id} className="hover:bg-[#faf9fc]">
                    <td className="py-2.5 pr-4 font-semibold text-[#181326]">{imp.file_name}</td>
                    <td className="py-2.5 pr-4 text-[#4c455c]">{imp.exam_name || 'Question Bank'}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{imp.imported_count}</td>
                    <td className="py-2.5 text-right tabular-nums text-[#6b6479]">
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
