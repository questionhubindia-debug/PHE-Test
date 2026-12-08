import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { adminApi, type AdminTestSeriesItem } from '../../lib/adminApi.ts';
import type {
  AdminStudentRecord,
  PaymentOrderRecord,
  UserEntitlementRecord,
} from '../../types/admin.ts';
import type { ExamAttempt, Profile } from '../../types/database.ts';

interface AdminStudentsModuleProps {
  onNotify: (msg: string) => void;
}

export function AdminStudentsModule({ onNotify }: AdminStudentsModuleProps) {
  const [students, setStudents] = useState<AdminStudentRecord[]>([]);
  const [tests, setTests] = useState<AdminTestSeriesItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'student' | 'admin' | 'all'>('student');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [selectedDetail, setSelectedDetail] = useState<{
    profile: Profile;
    meta: { status: 'active' | 'suspended'; support_notes: string; updated_at: string };
    attempts: Array<ExamAttempt & { exam_name: string; total_marks: number }>;
    entitlements: UserEntitlementRecord[];
    orders: PaymentOrderRecord[];
    referral_wallet?: {
      referral_code: string;
      coin_balance: number;
      referred_by_code: string | null;
      lifetime_earned: number;
      lifetime_spent: number;
      referred_count: number;
      converted_count: number;
    } | null;
  } | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick inline subscription grant inside student profile modal
  const [quickGrantScope, setQuickGrantScope] = useState<'all_access' | 'single_test'>('all_access');
  const [quickGrantExamId, setQuickGrantExamId] = useState('');
  const [quickGrantDays, setQuickGrantDays] = useState<'lifetime' | '30' | '90' | '365'>('365');
  const [subBusy, setSubBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, ts] = await Promise.all([
        adminApi.listStudents(),
        adminApi.listTestSeries(),
      ]);
      setStudents(res.students);
      setTests(ts.tests);
      if (!quickGrantExamId && ts.tests[0]) {
        setQuickGrantExamId(ts.tests[0].exam_id);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load students.');
    } finally {
      setLoading(false);
    }
  }, [onNotify, quickGrantExamId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openStudentDetail(studentId: string) {
    try {
      const detail = await adminApi.getStudentDetail(studentId);
      setSelectedDetail(detail);
      setNotesDraft(detail.meta.support_notes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load student profile.');
    }
  }

  async function handleToggleStatus(studentId: string, nextStatus: 'active' | 'suspended') {
    setSaving(true);
    try {
      await adminApi.updateStudent(studentId, { status: nextStatus });
      onNotify(`Account set to ${nextStatus}`);
      await load();
      if (selectedDetail?.profile.user_id === studentId) {
        await openStudentDetail(studentId);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveNotes(e: FormEvent) {
    e.preventDefault();
    if (!selectedDetail) return;
    setSaving(true);
    try {
      await adminApi.updateStudent(selectedDetail.profile.user_id, { support_notes: notesDraft });
      onNotify('Support notes saved');
      await openStudentDetail(selectedDetail.profile.user_id);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save notes.');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickGrantSubscription() {
    if (!selectedDetail) return;
    if (quickGrantScope === 'single_test' && !quickGrantExamId) {
      onNotify('Select a mock test to grant.');
      return;
    }
    setSubBusy(true);
    try {
      await adminApi.grantEntitlement({
        user_id: selectedDetail.profile.user_id,
        email: selectedDetail.profile.email,
        scope: quickGrantScope,
        exam_id: quickGrantScope === 'single_test' ? quickGrantExamId : null,
        validity_days: quickGrantDays === 'lifetime' ? null : Number(quickGrantDays),
      });
      onNotify('Subscription granted to student');
      await openStudentDetail(selectedDetail.profile.user_id);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to grant subscription.');
    } finally {
      setSubBusy(false);
    }
  }

  async function handleUpdateStudentEntitlement(
    entId: string,
    patch: { validity_days?: number | null; is_revoked?: boolean },
    msg: string
  ) {
    if (!selectedDetail) return;
    setSubBusy(true);
    try {
      await adminApi.updateEntitlement(entId, patch);
      onNotify(msg);
      await openStudentDetail(selectedDetail.profile.user_id);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update subscription.');
    } finally {
      setSubBusy(false);
    }
  }

  const studentOnlyCount = students.filter((s) => s.role === 'student').length;
  const attemptedStudentCount = students.filter((s) => s.role === 'student' && s.attempt_count > 0).length;
  const subscribedStudentCount = students.filter(
    (s) => s.role === 'student' && (s.active_subscriptions_count ?? 0) > 0
  ).length;
  const adminOnlyCount = students.filter((s) => s.role === 'admin').length;

  const visible = students.filter((s) => {
    if (roleFilter !== 'all' && s.role !== roleFilter) return false;
    if (statusFilter !== 'all' && s.account_status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        s.full_name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.referral_code || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="min-w-0 space-y-4">
      <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#1A1D3D]">
            Unique Students &amp; Subscriptions ({studentOnlyCount})
          </h2>
          <p className="mt-1 text-xs text-[#5F6368] tabular-nums">
            {studentOnlyCount} registered · {subscribedStudentCount} with active subscriptions ·{' '}
            {attemptedStudentCount} with exam attempts
          </p>
        </div>

        {/* Role & Status Filters + Search */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'student', label: `Students (${studentOnlyCount})` },
                { id: 'admin', label: `Admins (${adminOnlyCount})` },
                { id: 'all', label: `All (${students.length})` },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRoleFilter(r.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  roleFilter === r.id
                    ? 'bg-[#FDF2FA] text-[#8A1C7C] border border-[#F3D1EC]'
                    : 'border border-[#E5E7EB] bg-white text-[#5F6368] hover:text-[#1A1D3D]'
                }`}
              >
                {r.label}
              </button>
            ))}
            {(['all', 'active', 'suspended'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#FDF2FA] text-[#8A1C7C] border border-[#F3D1EC]'
                    : 'border border-[#E5E7EB] bg-white text-[#5F6368] hover:text-[#1A1D3D]'
                }`}
              >
                {st === 'all' ? 'All statuses' : st[0].toUpperCase() + st.slice(1)}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:ml-auto sm:w-64">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[#5F6368]">
              ⌕
            </span>
            <input
              type="text"
              placeholder="Search name, email, or Referral ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-[#D1D5DB] bg-white pl-7 pr-3 py-1.5 text-xs outline-none focus:border-[#8A1C7C]"
            />
          </div>
        </div>

        {/* Mobile Card List */}
        <div className="divide-y divide-[#EAECEF] rounded-lg border border-[#E5E7EB] sm:hidden">
          {loading ? (
            <div className="px-4 py-8 text-center text-xs text-[#5F6368]">
              Loading accounts…
            </div>
          ) : visible.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#5F6368]">
              No matching student records.
            </div>
          ) : (
            visible.map((s) => (
              <div key={s.user_id} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#1A1D3D]">{s.full_name}</div>
                    <div className="text-[11px] text-[#5F6368] [overflow-wrap:anywhere]">
                      {s.email}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      s.account_status === 'active'
                        ? 'bg-[#ECFDF5] text-[#15803D]'
                        : 'bg-[#FEF3C7] text-[#B45309]'
                    }`}
                  >
                    {s.account_status}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#5F6368] tabular-nums">
                  <span>
                    {s.role === 'admin' ? (
                      <span className="font-semibold text-[#1A1D3D]">Admin Access</span>
                    ) : s.has_all_access_pass ? (
                      <span className="font-semibold text-[#8A1C7C]">All-Access Pass</span>
                    ) : (s.subscribed_exam_ids?.length ?? 0) > 0 ? (
                      <span className="font-semibold text-[#15803D]">
                        {s.subscribed_exam_ids?.length} Mock Test
                        {(s.subscribed_exam_ids?.length ?? 0) === 1 ? '' : 's'}
                      </span>
                    ) : (
                      <span>Free</span>
                    )}
                  </span>
                  <span>·</span>
                  <span>{s.attempt_count} attempts ({s.submitted_count} done)</span>
                  <span>·</span>
                  <span className="font-semibold text-[#1A1D3D]">
                    Avg {s.submitted_count > 0 ? `${s.avg_score_pct}%` : '—'}
                  </span>
                  <span>·</span>
                  <span>Joined {new Date(s.created_at).toLocaleDateString()}</span>
                  {s.referral_code && (
                    <>
                      <span>·</span>
                      <span className="font-mono font-semibold text-[#8A1C7C]">
                        ID: {s.referral_code}
                      </span>
                      <span className="font-semibold text-[#B45309]">
                        ₹{s.coin_balance ?? 0} coins
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => void openStudentDetail(s.user_id)}
                    className="rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                  >
                    Manage
                  </button>
                  {s.role !== 'admin' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void handleToggleStatus(
                          s.user_id,
                          s.account_status === 'active' ? 'suspended' : 'active'
                        )
                      }
                      className="rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#5F6368] hover:border-[#8A1C7C] hover:text-[#1A1D3D] disabled:opacity-50 cursor-pointer"
                    >
                      {s.account_status === 'active' ? 'Suspend' : 'Activate'}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block overflow-x-auto rounded-lg border border-[#E5E7EB]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Subscription</th>
                <th className="px-4 py-3">Referral ID &amp; Coins</th>
                <th className="px-4 py-3">Registered</th>
                <th className="px-4 py-3">Attempts</th>
                <th className="px-4 py-3">Avg Score</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAECEF]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#5F6368]">
                    Loading accounts…
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#5F6368]">
                    No matching student records.
                  </td>
                </tr>
              ) : (
                visible.map((s) => (
                  <tr key={s.user_id} className="hover:bg-[#FAFAFC]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#1A1D3D]">{s.full_name}</div>
                      <div className="text-[11px] text-[#5F6368]">{s.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      {s.role === 'admin' ? (
                        <span className="text-xs font-semibold text-[#1A1D3D]">Admin Access</span>
                      ) : s.has_all_access_pass ? (
                        <span className="text-xs font-semibold text-[#8A1C7C]">All-Access Pass</span>
                      ) : (s.subscribed_exam_ids?.length ?? 0) > 0 ? (
                        <span className="text-xs font-semibold text-[#15803D] tabular-nums">
                          {s.subscribed_exam_ids?.length} Mock Test
                          {(s.subscribed_exam_ids?.length ?? 0) === 1 ? '' : 's'}
                        </span>
                      ) : (
                        <span className="text-xs text-[#5F6368]">Free</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {s.referral_code ? (
                        <div className="space-y-0.5">
                          <div className="font-mono text-[11px] font-bold text-[#8A1C7C]">
                            {s.referral_code}
                          </div>
                          <div className="text-[11px] font-semibold text-[#B45309] tabular-nums">
                            {s.coin_balance ?? 0} Coins (₹{s.coin_balance ?? 0})
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#9CA3AF]">Pending wallet</span>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#4B5563]">
                      {new Date(s.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#4B5563]">
                      {s.attempt_count} ({s.submitted_count} done)
                    </td>
                    <td className="px-4 py-3 tabular-nums font-semibold text-[#1A1D3D]">
                      {s.submitted_count > 0 ? `${s.avg_score_pct}%` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                          s.account_status === 'active'
                            ? 'bg-[#ECFDF5] text-[#15803D]'
                            : 'bg-[#FEF3C7] text-[#B45309]'
                        }`}
                      >
                        {s.account_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openStudentDetail(s.user_id)}
                          className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                        >
                          Manage
                        </button>
                        {s.role !== 'admin' && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void handleToggleStatus(
                                s.user_id,
                                s.account_status === 'active' ? 'suspended' : 'active'
                              )
                            }
                            className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5F6368] hover:border-[#8A1C7C] hover:text-[#1A1D3D] disabled:opacity-50 cursor-pointer"
                          >
                            {s.account_status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Student Detail & Subscription Management Modal */}
      {selectedDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-2.5 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl shadow-xl p-4 sm:p-6 space-y-4 sm:space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[#1A1D3D]">
                  {selectedDetail.profile.full_name}
                </h2>
                <p className="text-xs text-[#5F6368] [overflow-wrap:anywhere]">
                  {selectedDetail.profile.email} · Joined{' '}
                  {new Date(selectedDetail.profile.created_at).toLocaleDateString()} · Status:{' '}
                  {selectedDetail.meta.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="shrink-0 rounded-lg border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1D3D] hover:bg-[#F7F8FC] cursor-pointer"
              >
                Close
              </button>
            </div>

            {selectedDetail.referral_wallet && (
              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB]/70 p-3 sm:grid-cols-4">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#92400E]">
                    Permanent Referral ID
                  </div>
                  <div className="mt-0.5 font-mono text-xs font-bold text-[#1A1D3D]">
                    {selectedDetail.referral_wallet.referral_code}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#92400E]">
                    Coin Balance
                  </div>
                  <div className="mt-0.5 text-xs font-bold text-[#B45309] tabular-nums">
                    {selectedDetail.referral_wallet.coin_balance} Coins (₹
                    {selectedDetail.referral_wallet.coin_balance})
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#92400E]">
                    Referred Friends
                  </div>
                  <div className="mt-0.5 text-xs font-bold text-[#1A1D3D] tabular-nums">
                    {selectedDetail.referral_wallet.referred_count} joined ·{' '}
                    {selectedDetail.referral_wallet.converted_count} paid
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#92400E]">
                    Referred By Code
                  </div>
                  <div className="mt-0.5 font-mono text-xs font-semibold text-[#1A1D3D]">
                    {selectedDetail.referral_wallet.referred_by_code || 'Direct Signup'}
                  </div>
                </div>
              </div>
            )}

            {/* Inline Subscription Management */}
            <div className="rounded-xl border border-[#F3D1EC] bg-[#FDF2FA]/50 p-3.5 sm:p-4 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A1C7C]">
                  Subscriptions &amp; Access ({selectedDetail.entitlements.length})
                </h3>
                <p className="text-[11px] text-[#5F6368]">
                  Grant a Batch Pass or individual mock test directly to this student, or update/revoke existing access.
                </p>
              </div>

              <div className="grid gap-2.5 sm:flex sm:flex-wrap sm:items-end">
                <label className="block min-w-0 text-[11px] font-semibold text-[#374151]">
                  Plan
                  <select
                    value={quickGrantScope}
                    onChange={(e) =>
                      setQuickGrantScope(e.target.value === 'all_access' ? 'all_access' : 'single_test')
                    }
                    className="mt-1 block w-full sm:w-auto rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="all_access">All-Access Batch Pass</option>
                    <option value="single_test">Specific Mock Test</option>
                  </select>
                </label>

                {quickGrantScope === 'single_test' && (
                  <label className="block w-full min-w-0 sm:flex-1 text-[11px] font-semibold text-[#374151]">
                    Mock Test
                    <select
                      value={quickGrantExamId}
                      onChange={(e) => setQuickGrantExamId(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs"
                    >
                      {tests.map((t) => (
                        <option key={t.exam_id} value={t.exam_id}>
                          {t.exam_name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="block min-w-0 text-[11px] font-semibold text-[#374151]">
                  Validity
                  <select
                    value={quickGrantDays}
                    onChange={(e) =>
                      setQuickGrantDays(e.target.value as 'lifetime' | '30' | '90' | '365')
                    }
                    className="mt-1 block w-full sm:w-auto rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="365">1 Year</option>
                    <option value="90">90 Days</option>
                    <option value="30">30 Days</option>
                    <option value="lifetime">Lifetime</option>
                  </select>
                </label>

                <button
                  type="button"
                  disabled={subBusy}
                  onClick={() => void handleQuickGrantSubscription()}
                  className="w-full sm:w-auto rounded-lg bg-[#8A1C7C] px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {subBusy ? 'Saving…' : '+ Grant Access'}
                </button>
              </div>

              {selectedDetail.entitlements.length === 0 ? (
                <div className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-3 text-xs text-[#5F6368]">
                  This student has no active paid subscriptions yet.
                </div>
              ) : (
                <div className="divide-y divide-[#EAECEF] rounded-lg border border-[#E5E7EB] bg-white">
                  {selectedDetail.entitlements.map((ent) => (
                    <div
                      key={ent.entitlement_id}
                      className="flex flex-col gap-2 px-3 py-2.5 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#1A1D3D]">
                          {ent.scope === 'all_access'
                            ? ent.exam_name || 'All-Access Batch Pass'
                            : ent.exam_name || ent.exam_id}
                        </div>
                        <div className="text-[11px] text-[#5F6368] tabular-nums">
                          {ent.source.replace('_', ' ')} · Expires:{' '}
                          {ent.expires_at ? new Date(ent.expires_at).toLocaleDateString() : 'Lifetime'} ·{' '}
                          <span className={ent.is_revoked ? 'text-[#B91C1C] font-semibold' : 'text-[#15803D] font-semibold'}>
                            {ent.is_revoked ? 'Revoked' : 'Active'}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!ent.is_revoked ? (
                          <>
                            <button
                              type="button"
                              disabled={subBusy}
                              onClick={() =>
                                void handleUpdateStudentEntitlement(
                                  ent.entitlement_id,
                                  { validity_days: 365 },
                                  'Extended for 1 year'
                                )
                              }
                              className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                            >
                              +1 Yr
                            </button>
                            <button
                              type="button"
                              disabled={subBusy}
                              onClick={() =>
                                void handleUpdateStudentEntitlement(
                                  ent.entitlement_id,
                                  { validity_days: null },
                                  'Set to Lifetime'
                                )
                              }
                              className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                            >
                              Lifetime
                            </button>
                            <button
                              type="button"
                              disabled={subBusy}
                              onClick={() =>
                                void handleUpdateStudentEntitlement(
                                  ent.entitlement_id,
                                  { is_revoked: true },
                                  'Subscription revoked'
                                )
                              }
                              className="rounded-md border border-[#FECACA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              Revoke
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={subBusy}
                            onClick={() =>
                              void handleUpdateStudentEntitlement(
                                ent.entitlement_id,
                                { is_revoked: false },
                                'Subscription restored'
                              )
                            }
                            className="rounded-md border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Attempt History ({selectedDetail.attempts.length})
              </h3>

              {/* Mobile Attempt List */}
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 sm:hidden">
                {selectedDetail.attempts.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-[#5F6368]">
                    No exam attempts recorded.
                  </div>
                ) : (
                  selectedDetail.attempts.map((a) => (
                    <div key={a.attempt_id} className="p-3 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-semibold text-[#1A1D3D]">{a.exam_name}</div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            a.status === 'submitted'
                              ? 'bg-[#ECFDF5] text-[#15803D]'
                              : 'bg-[#FEF3C7] text-[#B45309]'
                          }`}
                        >
                          {a.status}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#5F6368] tabular-nums">
                        <span>{new Date(a.started_at).toLocaleString()}</span>
                        <span>·</span>
                        <span className="font-semibold text-[#1A1D3D]">
                          Score: {a.status === 'submitted' ? `${a.score ?? 0} / ${a.total_marks}` : '—'}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="hidden sm:block overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-[#F7F8FC] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
                    <tr>
                      <th className="px-3.5 py-2.5">Exam</th>
                      <th className="px-3.5 py-2.5">Date</th>
                      <th className="px-3.5 py-2.5">Score</th>
                      <th className="px-3.5 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedDetail.attempts.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3.5 py-4 text-center text-[#5F6368]">
                          No exam attempts recorded.
                        </td>
                      </tr>
                    ) : (
                      selectedDetail.attempts.map((a) => (
                        <tr key={a.attempt_id}>
                          <td className="px-3.5 py-2.5 font-semibold text-[#1A1D3D]">{a.exam_name}</td>
                          <td className="px-3.5 py-2.5 tabular-nums text-[#4B5563]">
                            {new Date(a.started_at).toLocaleString()}
                          </td>
                          <td className="px-3.5 py-2.5 tabular-nums text-[#1A1D3D]">
                            {a.status === 'submitted' ? `${a.score ?? 0} / ${a.total_marks}` : '—'}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                                a.status === 'submitted'
                                  ? 'bg-[#ECFDF5] text-[#15803D]'
                                  : 'bg-[#FEF3C7] text-[#B45309]'
                              }`}
                            >
                              {a.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <form onSubmit={handleSaveNotes} className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Internal admin support notes
                <textarea
                  rows={2}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Optional support note (audited, internal only)…"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 cursor-pointer"
                >
                  Save notes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
