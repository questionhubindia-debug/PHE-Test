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
      return s.full_name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="panel recent-panel" style={{ marginBottom: 0 }}>
        <div className="panel-head">
          <div>
            <h2>Unique Students &amp; Subscriptions ({studentOnlyCount})</h2>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
              {studentOnlyCount} registered · {subscribedStudentCount} with active subscriptions ·{' '}
              {attemptedStudentCount} with exam attempts
            </p>
          </div>
        </div>

        <div className="filter-row" style={{ marginBottom: 14 }}>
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
              className={`filter${roleFilter === r.id ? ' active' : ''}`}
              onClick={() => setRoleFilter(r.id)}
            >
              {r.label}
            </button>
          ))}
          {(['all', 'active', 'suspended'] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`filter${statusFilter === st ? ' active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'all' ? 'All statuses' : st[0].toUpperCase() + st.slice(1)}
            </button>
          ))}
          <div className="search">
            <span>⌕</span>
            <input
              type="text"
              placeholder="Search name or email…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="table-wrap">
          <table className="pe-table">
            <thead>
              <tr>
                <th>USER</th>
                <th>SUBSCRIPTION</th>
                <th>REGISTERED</th>
                <th>ATTEMPTS</th>
                <th>AVG SCORE</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: 24 }}>Loading accounts…</td></tr>
              ) : visible.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: 24 }}>No matching student records.</td></tr>
              ) : (
                visible.map((s) => (
                  <tr key={s.user_id}>
                    <td>
                      <strong>{s.full_name}</strong>
                      <small>{s.email}</small>
                    </td>
                    <td>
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
                    <td className="tabular-nums">{new Date(s.created_at).toLocaleDateString()}</td>
                    <td className="tabular-nums">{s.attempt_count} ({s.submitted_count} done)</td>
                    <td className="tabular-nums"><strong>{s.submitted_count > 0 ? `${s.avg_score_pct}%` : '—'}</strong></td>
                    <td>
                      <span className={`status ${s.account_status === 'active' ? 'complete' : 'draft'}`}>
                        {s.account_status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="small-outline" onClick={() => void openStudentDetail(s.user_id)}>
                          Manage
                        </button>
                        {s.role !== 'admin' && (
                          <button
                            type="button"
                            className="small-outline"
                            disabled={saving}
                            onClick={() =>
                              void handleToggleStatus(
                                s.user_id,
                                s.account_status === 'active' ? 'suspended' : 'active'
                              )
                            }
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl shadow-xl p-6 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#1A1D3D]">{selectedDetail.profile.full_name}</h2>
                <p className="text-xs text-[#5F6368]">
                  {selectedDetail.profile.email} · Joined {new Date(selectedDetail.profile.created_at).toLocaleDateString()} · Status: {selectedDetail.meta.status}
                </p>
              </div>
              <button type="button" className="outline-btn" onClick={() => setSelectedDetail(null)}>Close</button>
            </div>

            {/* Inline Subscription Management */}
            <div className="rounded-xl border border-[#F3D1EC] bg-[#FDF2FA]/50 p-4 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A1C7C]">
                  Subscriptions &amp; Access ({selectedDetail.entitlements.length})
                </h3>
                <p className="text-[11px] text-[#5F6368]">
                  Grant a Batch Pass or individual mock test directly to this student, or update/revoke existing access.
                </p>
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <label className="text-[11px] font-semibold text-[#374151]">
                  Plan
                  <select
                    value={quickGrantScope}
                    onChange={(e) =>
                      setQuickGrantScope(e.target.value === 'all_access' ? 'all_access' : 'single_test')
                    }
                    className="mt-1 block rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="all_access">All-Access Batch Pass</option>
                    <option value="single_test">Specific Mock Test</option>
                  </select>
                </label>

                {quickGrantScope === 'single_test' && (
                  <label className="flex-1 min-w-[200px] text-[11px] font-semibold text-[#374151]">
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

                <label className="text-[11px] font-semibold text-[#374151]">
                  Validity
                  <select
                    value={quickGrantDays}
                    onChange={(e) =>
                      setQuickGrantDays(e.target.value as 'lifetime' | '30' | '90' | '365')
                    }
                    className="mt-1 block rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs"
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
                  className="rounded-lg bg-[#8A1C7C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 whitespace-nowrap cursor-pointer"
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
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <div>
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
                      <div className="flex items-center gap-1.5">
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
                              className="small-outline"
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
                              className="small-outline"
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
                              className="small-outline"
                              style={{ color: '#b91c1c', borderColor: '#fecaca' }}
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
                            className="small-outline"
                            style={{ color: '#15803d', borderColor: '#bbf7d0' }}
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
              <div className="table-wrap border border-slate-200 rounded-lg">
                <table className="pe-table">
                  <thead>
                    <tr>
                      <th>EXAM</th>
                      <th>DATE</th>
                      <th>SCORE</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedDetail.attempts.length === 0 ? (
                      <tr><td colSpan={4} style={{ textAlign: 'center', padding: 16 }}>No exam attempts recorded.</td></tr>
                    ) : (
                      selectedDetail.attempts.map((a) => (
                        <tr key={a.attempt_id}>
                          <td><strong>{a.exam_name}</strong></td>
                          <td className="tabular-nums">{new Date(a.started_at).toLocaleString()}</td>
                          <td className="tabular-nums">{a.status === 'submitted' ? `${a.score ?? 0} / ${a.total_marks}` : '—'}</td>
                          <td><span className={`status ${a.status === 'submitted' ? 'complete' : 'draft'}`}>{a.status}</span></td>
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
              <div className="flex justify-end gap-2">
                <button type="submit" className="primary" disabled={saving}>Save notes</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
