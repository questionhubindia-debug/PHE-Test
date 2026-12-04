import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { adminApi } from '../../lib/adminApi.ts';
import type { AdminStudentRecord } from '../../types/admin.ts';
import type { ExamAttempt, Profile } from '../../types/database.ts';

interface AdminStudentsModuleProps {
  onNotify: (msg: string) => void;
}

export function AdminStudentsModule({ onNotify }: AdminStudentsModuleProps) {
  const [students, setStudents] = useState<AdminStudentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'student' | 'admin' | 'all'>('student');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [selectedDetail, setSelectedDetail] = useState<{
    profile: Profile;
    meta: { status: 'active' | 'suspended'; support_notes: string; updated_at: string };
    attempts: Array<ExamAttempt & { exam_name: string; total_marks: number }>;
  } | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listStudents();
      setStudents(res.students);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load students.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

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

  const studentOnlyCount = students.filter((s) => s.role === 'student').length;
  const attemptedStudentCount = students.filter((s) => s.role === 'student' && s.attempt_count > 0).length;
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
            <h2>Unique Students &amp; Results ({studentOnlyCount})</h2>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
              {studentOnlyCount} unique registered student{studentOnlyCount === 1 ? '' : 's'} ({attemptedStudentCount}{' '}
              with attempts) · Repeat attempts by the same email are grouped under one student.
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
                <th>ROLE</th>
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
                      {s.role === 'admin' ? (s.admin_tier === 'super_admin' ? 'Super Admin' : 'Admin') : 'Student'}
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
                          Profile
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

      {/* Student Detail Modal */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{selectedDetail.profile.full_name}</h2>
                <p className="text-xs text-slate-500">
                  {selectedDetail.profile.email} · Joined {new Date(selectedDetail.profile.created_at).toLocaleDateString()} · Status: {selectedDetail.meta.status}
                </p>
              </div>
              <button type="button" className="outline-btn" onClick={() => setSelectedDetail(null)}>Close</button>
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
