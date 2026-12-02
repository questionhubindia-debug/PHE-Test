import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { adminApi, type AdminReportsPayload } from '../../lib/adminApi.ts';
import type {
  AdminAuditLog,
  AdminPermissionRole,
  AdminStudentRecord,
  AiProviderId,
  PlatformSettings,
} from '../../types/admin.ts';
import type { ExamAttempt, Profile } from '../../types/database.ts';

// ---- 7. Student Management Module ----

interface AdminStudentsModuleProps {
  onNotify: (msg: string) => void;
}

export function AdminStudentsModule({ onNotify }: AdminStudentsModuleProps) {
  const [students, setStudents] = useState<AdminStudentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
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

  const visible = students.filter((s) => {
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
            <h2>Student Management ({students.length})</h2>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
              Inspect profiles, attempt histories, and account status. Passwords and auth tokens are never displayed.
            </p>
          </div>
        </div>

        <div className="filter-row" style={{ marginBottom: 14 }}>
          {(['all', 'active', 'suspended'] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`filter${statusFilter === st ? ' active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'all' ? 'All accounts' : st[0].toUpperCase() + st.slice(1)}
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
                      <span className={`tag ${s.role === 'admin' ? 'violet-tag' : 'blue-tag'}`}>
                        {s.role === 'admin' ? (s.admin_tier === 'super_admin' ? 'Super Admin' : 'Admin') : 'Student'}
                      </span>
                    </td>
                    <td>{new Date(s.created_at).toLocaleDateString()}</td>
                    <td>{s.attempt_count} ({s.submitted_count} done)</td>
                    <td><strong>{s.submitted_count > 0 ? `${s.avg_score_pct}%` : '—'}</strong></td>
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
                          <td>{new Date(a.started_at).toLocaleString()}</td>
                          <td>{a.status === 'submitted' ? `${a.score ?? 0} / ${a.total_marks}` : '—'}</td>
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

// ---- 8. Reports & AI Usage Module ----

export function AdminReportsModule({ onNotify }: { onNotify: (msg: string) => void }) {
  const [report, setReport] = useState<AdminReportsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminApi
      .getReports()
      .then(setReport)
      .catch((err) => onNotify(err instanceof Error ? err.message : 'Unable to load reports.'))
      .finally(() => setLoading(false));
  }, [onNotify]);

  if (loading || !report) {
    return (
      <div className="panel" style={{ textAlign: 'center', padding: 36 }}>
        <p className="muted" style={{ margin: 0 }}>Generating real-time reports from Supabase…</p>
      </div>
    );
  }

  const maxTopicCount = Math.max(1, ...Object.values(report.questions.by_topic));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="stats-grid" style={{ marginBottom: 0 }}>
        <div className="stat-card">
          <p>Question bank total</p>
          <strong>{report.questions.total}</strong>
          <small className="positive">{report.questions.by_status.approved ?? 0} approved</small>
        </div>
        <div className="stat-card">
          <p>Attempt completion</p>
          <strong>{report.students.completion_rate}<span className="unit">%</span></strong>
          <small className="muted">{report.students.submitted_attempts}/{report.students.total_attempts} submitted</small>
        </div>
        <div className="stat-card">
          <p>Import jobs</p>
          <strong>{report.imports.total_jobs}</strong>
          <small className="muted">{report.imports.completed} done · {report.imports.failed} failed</small>
        </div>
        <div className="stat-card">
          <p>AI requests</p>
          <strong>{report.ai_usage.total_calls}</strong>
          <small className="positive">{report.ai_usage.success} ok · {report.ai_usage.errors} err</small>
        </div>
      </div>

      <div className="content-grid" style={{ marginBottom: 0 }}>
        <div className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-head">
            <h2>Questions by topic</h2>
            <span className="muted" style={{ fontSize: 11 }}>Distribution</span>
          </div>
          <div className="topic-bars">
            {Object.entries(report.questions.by_topic).map(([topic, count]) => (
              <div key={topic}>
                <label>
                  <span>{topic}</span>
                  <b>{count}</b>
                </label>
                <div className="progress">
                  <span style={{ width: `${Math.round((count / maxTopicCount) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-head">
            <h2>Difficulty &amp; workflow status</h2>
          </div>
          <div style={{ display: 'grid', gap: 10, fontSize: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, background: '#fafbfc', border: '1px solid var(--border)' }}>
              <span>Easy / Medium / Hard</span>
              <strong>
                {report.questions.by_difficulty.Easy ?? 0} / {report.questions.by_difficulty.Medium ?? 0} / {report.questions.by_difficulty.Hard ?? 0}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, background: '#fafbfc', border: '1px solid var(--border)' }}>
              <span>Draft / Pending Review</span>
              <strong>
                {report.questions.by_status.draft ?? 0} / {report.questions.by_status.pending_review ?? 0}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, background: '#fafbfc', border: '1px solid var(--border)' }}>
              <span>Published / Draft Tests</span>
              <strong>{report.tests.published} / {report.tests.draft}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, background: '#fafbfc', border: '1px solid var(--border)' }}>
              <span>AI Explanation Fallbacks</span>
              <strong>{report.ai_usage.fallbacks}</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="panel recent-panel" style={{ marginBottom: 0 }}>
        <div className="panel-head">
          <h2>AI Provider Usage &amp; Failures</h2>
        </div>
        <div className="table-wrap">
          <table className="pe-table">
            <thead>
              <tr>
                <th>FEATURE</th>
                <th>PROVIDER &amp; MODEL</th>
                <th>STATUS</th>
                <th>ACTOR</th>
                <th>TIME</th>
              </tr>
            </thead>
            <tbody>
              {report.ai_usage.recent_logs.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 20 }}>No AI calls logged yet.</td></tr>
              ) : (
                report.ai_usage.recent_logs.map((log) => (
                  <tr key={log.log_id}>
                    <td><strong>{log.feature}</strong></td>
                    <td>{log.provider.toUpperCase()} · {log.model}</td>
                    <td>
                      <span className={`status ${log.status === 'success' ? 'complete' : 'draft'}`}>
                        {log.status}
                      </span>
                      {log.error_message && <small>{log.error_message.slice(0, 60)}</small>}
                    </td>
                    <td>{log.actor_email}</td>
                    <td>{new Date(log.created_at).toLocaleString()}</td>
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

// ---- 9. Settings Module (Platform, Security/Roles, AI Providers) ----

export function AdminSettingsModule({ onNotify }: { onNotify: (msg: string) => void }) {
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [adminTier, setAdminTier] = useState<AdminPermissionRole>('admin');
  const [providerStatus, setProviderStatus] = useState({
    gemini_configured: false,
    nvidia_nim_configured: false,
    default_gemini_model: 'gemini-4-hydrogen',
    default_nvidia_model: 'meta/llama-3.3-70b-instruct',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminApi
      .getSettings()
      .then((res) => {
        setSettings(res.settings);
        setAdminTier(res.admin_tier);
        setProviderStatus(res.provider_status);
      })
      .catch((err) => onNotify(err instanceof Error ? err.message : 'Unable to load settings.'));
  }, [onNotify]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await adminApi.updateSettings(settings);
      setSettings(res.settings);
      onNotify('Platform & AI settings saved');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  }

  if (!settings) {
    return <div className="panel" style={{ padding: 30, textAlign: 'center' }}><p className="muted">Loading settings…</p></div>;
  }

  const isSuperAdmin = adminTier === 'super_admin';

  return (
    <form className="panel" style={{ marginBottom: 0 }} onSubmit={handleSave}>
      <div className="panel-head">
        <div>
          <h2>Platform, Security &amp; AI Settings</h2>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
            Your role: <strong>{isSuperAdmin ? 'Super Admin (Full settings access)' : 'Admin / Content Editor (Read-only security settings)'}</strong>. API keys remain strictly in server environment secrets.
          </p>
        </div>
        <span className={`tag ${isSuperAdmin ? 'green-tag' : 'orange-tag'}`}>
          {isSuperAdmin ? 'Super Admin' : 'Editor'}
        </span>
      </div>

      <div style={{ display: 'grid', gap: 18 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <label className="block text-xs font-semibold text-slate-700">
            Platform branding
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={settings.platform_name}
              onChange={(e) => setSettings({ ...settings, platform_name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Default language
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={settings.default_language}
              onChange={(e) => setSettings({ ...settings, default_language: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Default marks / question
            <input
              type="number"
              step="0.25"
              disabled={!isSuperAdmin}
              value={settings.default_marks}
              onChange={(e) => setSettings({ ...settings, default_marks: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Default negative marks
            <input
              type="number"
              step="0.25"
              disabled={!isSuperAdmin}
              value={settings.default_negative_marks}
              onChange={(e) => setSettings({ ...settings, default_negative_marks: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </label>
        </div>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 10px' }}>AI Provider Allocation &amp; Limits</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <span className={`tag ${providerStatus.gemini_configured ? 'blue-tag' : 'orange-tag'}`}>
              Google Gemini ({settings.gemini_model}): {providerStatus.gemini_configured ? 'Active (Server Secret)' : 'Unavailable'}
            </span>
            <span className={`tag ${providerStatus.nvidia_nim_configured ? 'violet-tag' : 'orange-tag'}`}>
              NVIDIA NIM ({settings.nvidia_nim_model}): {providerStatus.nvidia_nim_configured ? 'Active (Server Secret)' : 'Set NVIDIA_NIM_API_KEY in Secrets'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 12 }}>
            <label className="block text-xs font-semibold text-slate-700">
              Default MCQ Generator Provider
              <select
                disabled={!isSuperAdmin}
                value={settings.ai_mcq_provider}
                onChange={(e) => setSettings({ ...settings, ai_mcq_provider: e.target.value as AiProviderId })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="nvidia">NVIDIA NIM (Recommended per Blueprint)</option>
                <option value="google">Google Gemini</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              NVIDIA NIM Model ID
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={settings.nvidia_nim_model}
                onChange={(e) => setSettings({ ...settings, nvidia_nim_model: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              AI Rate Limit (requests / hour)
              <input
                type="number"
                min={5}
                max={200}
                disabled={!isSuperAdmin}
                value={settings.ai_rate_limit_per_hour}
                onChange={(e) => setSettings({ ...settings, ai_rate_limit_per_hour: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
          </div>

          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12 }}>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                disabled={!isSuperAdmin}
                checked={settings.ai_explanation_enabled}
                onChange={(e) => setSettings({ ...settings, ai_explanation_enabled: e.target.checked })}
              />
              Enable Student Gemini Explanations
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                disabled={!isSuperAdmin}
                checked={settings.ai_pdf_import_enabled}
                onChange={(e) => setSettings({ ...settings, ai_pdf_import_enabled: e.target.checked })}
              />
              Enable PDF Gemini Importer
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                disabled={!isSuperAdmin}
                checked={settings.ai_mcq_generator_enabled}
                onChange={(e) => setSettings({ ...settings, ai_mcq_generator_enabled: e.target.checked })}
              />
              Enable AI MCQ Generator
            </label>
          </div>
        </div>

        <div>
          <button type="submit" className="primary" disabled={!isSuperAdmin || saving}>
            {saving ? 'Saving…' : 'Save settings'}
          </button>
        </div>
      </div>
    </form>
  );
}

// ---- 10. Audit Log Module ----

export function AdminAuditLogModule({ onNotify }: { onNotify: (msg: string) => void }) {
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [resourceFilter, setResourceFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getAuditLogs({ resource_type: resourceFilter || undefined });
      setLogs(res.logs);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load audit log.');
    } finally {
      setLoading(false);
    }
  }, [onNotify, resourceFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="panel recent-panel" style={{ marginBottom: 0 }}>
      <div className="panel-head">
        <div>
          <h2>Admin Audit Log ({logs.length})</h2>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
            Immutable record of administrative actions, actors, and safe metadata (secrets are never logged).
          </p>
        </div>
        <select
          value={resourceFilter}
          onChange={(e) => setResourceFilter(e.target.value)}
          className="filter"
        >
          <option value="">All resources</option>
          <option value="subject">Subjects</option>
          <option value="topic">Topics</option>
          <option value="question">Questions</option>
          <option value="import_job">Import Jobs</option>
          <option value="ai_generation_job">AI Generation</option>
          <option value="exam">Test Series</option>
          <option value="profile">Students &amp; Roles</option>
          <option value="platform_settings">Settings</option>
        </select>
      </div>

      <div className="table-wrap">
        <table className="pe-table">
          <thead>
            <tr>
              <th>ACTION</th>
              <th>ACTOR</th>
              <th>RESOURCE</th>
              <th>DETAILS</th>
              <th>TIMESTAMP</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>Loading audit trail…</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>No audit entries recorded yet.</td></tr>
            ) : (
              logs.map((log) => (
                <tr key={log.audit_id}>
                  <td><strong>{log.action}</strong></td>
                  <td>
                    <strong>{log.actor_name}</strong>
                    <small>{log.actor_email}</small>
                  </td>
                  <td>{log.resource_type}</td>
                  <td style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {Object.entries(log.metadata)
                      .map(([k, v]) => `${k}: ${String(v)}`)
                      .join(' · ') || '—'}
                  </td>
                  <td>{new Date(log.created_at).toLocaleString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
