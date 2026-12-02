import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { adminApi } from '../../lib/adminApi.ts';
import type { AdminDashboardSummary, AdminSubject, AdminTopic } from '../../types/admin.ts';

export type AdminModuleTab =
  | 'dashboard'
  | 'subjects'
  | 'questions'
  | 'imports'
  | 'ai_generator'
  | 'test_series'
  | 'students'
  | 'reports'
  | 'settings'
  | 'audit_log';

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
      <div className="panel" style={{ textAlign: 'center', padding: '36px 20px' }}>
        <p className="muted" style={{ margin: 0 }}>Loading live Supabase admin metrics…</p>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="panel" style={{ padding: 24 }}>
        <p className="red-text" style={{ margin: 0 }}>{error || 'Unable to load dashboard summary.'}</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* Summary Cards (Real Supabase Data) */}
      <div className="stats-grid" style={{ marginBottom: 0 }}>
        <div className="stat-card">
          <div className="stat-icon blue">▤</div>
          <p>Subjects &amp; topics</p>
          <strong>
            {summary.totals.subjects} <span className="unit">/ {summary.totals.topics}</span>
          </strong>
          <small className="muted">Active taxonomy items</small>
        </div>
        <div className="stat-card">
          <div className="stat-icon green">✓</div>
          <p>Active questions</p>
          <strong>{summary.totals.active_questions}</strong>
          <small className={summary.totals.draft_or_pending_questions > 0 ? 'muted' : 'positive'}>
            {summary.totals.draft_or_pending_questions} draft / pending review
          </small>
        </div>
        <div className="stat-card">
          <div className="stat-icon violet">★</div>
          <p>Published test series</p>
          <strong>{summary.totals.published_tests}</strong>
          <small className="muted">{summary.totals.draft_tests} in draft</small>
        </div>
        <div className="stat-card">
          <div className="stat-icon orange">♙</div>
          <p>Registered students</p>
          <strong>{summary.totals.registered_students}</strong>
          <small className="positive">{summary.totals.total_attempts} exam attempts</small>
        </div>
      </div>

      {/* Quick Actions & Content Health */}
      <div className="content-grid" style={{ marginBottom: 0 }}>
        <div className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-head">
            <h2>Quick actions</h2>
            <span className="tag blue-tag">Control Centre</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button type="button" className="primary" onClick={() => onNavigateTab('questions')}>
              + Add question
            </button>
            <button type="button" className="outline-btn" onClick={() => onNavigateTab('imports')}>
              ↑ Import CSV / PDF
            </button>
            <button type="button" className="outline-btn" onClick={() => onNavigateTab('ai_generator')}>
              ✦ AI MCQ Generator
            </button>
            <button type="button" className="outline-btn" onClick={() => onNavigateTab('test_series')}>
              ▤ Create test series
            </button>
          </div>
          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)', display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 11 }}>
            <span className={`tag ${summary.provider_status.supabase_connected ? 'green-tag' : 'orange-tag'}`}>
              Supabase: {summary.provider_status.supabase_connected ? 'Connected' : 'Fallback'}
            </span>
            <span className={`tag ${summary.provider_status.gemini_configured ? 'blue-tag' : 'orange-tag'}`}>
              Google Gemini: {summary.provider_status.gemini_configured ? 'Ready' : 'Not configured'}
            </span>
            <span className={`tag ${summary.provider_status.nvidia_nim_configured ? 'violet-tag' : 'orange-tag'}`}>
              NVIDIA NIM: {summary.provider_status.nvidia_nim_configured ? 'Ready' : 'Key needed in Secrets'}
            </span>
          </div>
        </div>

        <div className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-head">
            <h2>Content health</h2>
            <span className="muted" style={{ fontSize: 11 }}>Quality queue</span>
          </div>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 8, background: '#fafbfc', border: '1px solid var(--border)' }}>
              <span style={{ fontSize: 12 }}>Questions missing explanations</span>
              <strong className={summary.content_health.missing_explanations > 0 ? 'red-text' : 'green-text'}>
                {summary.content_health.missing_explanations}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 8, background: '#fafbfc', border: '1px solid var(--border)' }}>
              <span style={{ fontSize: 12 }}>Pending editorial review</span>
              <strong>{summary.content_health.pending_review}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 8, background: '#fafbfc', border: '1px solid var(--border)' }}>
              <span style={{ fontSize: 12 }}>AI drafts awaiting approval</span>
              <strong>{summary.content_health.pending_ai_drafts}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 8, background: '#fafbfc', border: '1px solid var(--border)' }}>
              <span style={{ fontSize: 12 }}>Import jobs needing attention</span>
              <strong>{summary.totals.import_jobs_needing_attention}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Admin Activity */}
      <div className="panel recent-panel" style={{ marginBottom: 0 }}>
        <div className="panel-head">
          <h2>Recent admin activity</h2>
          <button type="button" className="text-btn" onClick={() => onNavigateTab('audit_log')}>
            Full audit log →
          </button>
        </div>
        <div className="table-wrap">
          <table className="pe-table">
            <thead>
              <tr>
                <th>ACTION</th>
                <th>ACTOR</th>
                <th>RESOURCE</th>
                <th>TIMESTAMP</th>
              </tr>
            </thead>
            <tbody>
              {summary.recent_activity.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: 20 }}>
                    No administrative actions logged yet. Actions appear here automatically.
                  </td>
                </tr>
              ) : (
                summary.recent_activity.map((log) => (
                  <tr key={log.audit_id}>
                    <td><strong>{log.action}</strong></td>
                    <td>{log.actor_name} <small>{log.actor_email}</small></td>
                    <td>{log.resource_type}</td>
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

interface AdminSubjectsTopicsModuleProps {
  onNotify: (msg: string) => void;
}

export function AdminSubjectsTopicsModule({ onNotify }: AdminSubjectsTopicsModuleProps) {
  const [subjects, setSubjects] = useState<AdminSubject[]>([]);
  const [topics, setTopics] = useState<AdminTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');

  const [newSubName, setNewSubName] = useState('');
  const [newSubDesc, setNewSubDesc] = useState('');
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicSubjectId, setNewTopicSubjectId] = useState('');
  const [newTopicParentId, setNewTopicParentId] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getSubjectsAndTopics();
      setSubjects(res.subjects);
      setTopics(res.topics);
      if (!newTopicSubjectId && res.subjects[0]) {
        setNewTopicSubjectId(res.subjects[0].subject_id);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load subjects.');
    } finally {
      setLoading(false);
    }
  }, [newTopicSubjectId, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreateSubject(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.createSubject({ name: newSubName.trim(), description: newSubDesc.trim() });
      setNewSubName('');
      setNewSubDesc('');
      onNotify('Subject created');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create subject.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateTopic(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.createTopic({
        subject_id: newTopicSubjectId || subjects[0]?.subject_id || '',
        name: newTopicName.trim(),
        parent_topic_id: newTopicParentId || null,
      });
      setNewTopicName('');
      setNewTopicParentId('');
      onNotify('Topic created');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create topic.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubjectStatus(sub: AdminSubject, nextStatus: 'active' | 'inactive' | 'archived') {
    try {
      await adminApi.updateSubject(sub.subject_id, { status: nextStatus });
      onNotify(`Subject "${sub.name}" set to ${nextStatus}`);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function handleTopicStatus(topic: AdminTopic, nextStatus: 'active' | 'inactive' | 'archived') {
    try {
      await adminApi.updateTopic(topic.topic_id, { status: nextStatus });
      onNotify(`Topic "${topic.name}" set to ${nextStatus}`);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function handleReorderSubject(sub: AdminSubject, delta: number) {
    try {
      await adminApi.updateSubject(sub.subject_id, { display_order: Math.max(0, sub.display_order + delta) });
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reorder failed.');
    }
  }

  const visibleTopics =
    selectedSubjectId === 'all' ? topics : topics.filter((t) => t.subject_id === selectedSubjectId);

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* Subjects Management */}
      <div className="panel recent-panel" style={{ marginBottom: 0 }}>
        <div className="panel-head">
          <div>
            <h2>Subjects</h2>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
              Archive referenced subjects instead of hard-deleting them to protect historical attempts.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateSubject} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <input
            type="text"
            required
            placeholder="New subject name (e.g., Sports Nutrition)"
            value={newSubName}
            onChange={(e) => setNewSubName(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs flex-1 min-w-[200px]"
          />
          <input
            type="text"
            placeholder="Short description"
            value={newSubDesc}
            onChange={(e) => setNewSubDesc(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs flex-1 min-w-[220px]"
          />
          <button type="submit" className="primary" disabled={saving}>
            + Add subject
          </button>
        </form>

        <div className="table-wrap">
          <table className="pe-table">
            <thead>
              <tr>
                <th>ORDER</th>
                <th>SUBJECT</th>
                <th>TOPICS</th>
                <th>QUESTIONS</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: 20 }}>Loading subjects…</td></tr>
              ) : (
                subjects.map((sub) => (
                  <tr key={sub.subject_id}>
                    <td>
                      <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                        <button type="button" className="small-outline" onClick={() => void handleReorderSubject(sub, -1)}>↑</button>
                        <span>{sub.display_order}</span>
                        <button type="button" className="small-outline" onClick={() => void handleReorderSubject(sub, 1)}>↓</button>
                      </div>
                    </td>
                    <td>
                      <strong>{sub.name}</strong>
                      <small>{sub.description || sub.slug}</small>
                    </td>
                    <td>{sub.topic_count ?? 0}</td>
                    <td>{sub.question_count ?? 0}</td>
                    <td>
                      <span className={`status ${sub.status === 'active' ? 'complete' : 'draft'}`}>
                        {sub.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="small-outline"
                          onClick={() => setSelectedSubjectId(sub.subject_id)}
                        >
                          Topics
                        </button>
                        {sub.status !== 'active' ? (
                          <button
                            type="button"
                            className="small-outline"
                            onClick={() => void handleSubjectStatus(sub, 'active')}
                          >
                            Activate
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="small-outline"
                            onClick={() => void handleSubjectStatus(sub, 'archived')}
                          >
                            Archive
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

      {/* Topics Management */}
      <div className="panel recent-panel" style={{ marginBottom: 0 }}>
        <div className="panel-head">
          <h2>Topics &amp; Units</h2>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs bg-white"
            >
              <option value="all">All subjects</option>
              {subjects.map((s) => (
                <option key={s.subject_id} value={s.subject_id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>

        <form onSubmit={handleCreateTopic} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <select
            value={newTopicSubjectId}
            onChange={(e) => setNewTopicSubjectId(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
          >
            {subjects.map((s) => (
              <option key={s.subject_id} value={s.subject_id}>{s.name}</option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="New topic name (e.g., Cardiovascular Endurance)"
            value={newTopicName}
            onChange={(e) => setNewTopicName(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs flex-1 min-w-[200px]"
          />
          <select
            value={newTopicParentId}
            onChange={(e) => setNewTopicParentId(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
          >
            <option value="">No parent unit (top-level)</option>
            {topics
              .filter((t) => !newTopicSubjectId || t.subject_id === newTopicSubjectId)
              .map((t) => (
                <option key={t.topic_id} value={t.topic_id}>Under: {t.name}</option>
              ))}
          </select>
          <button type="submit" className="primary" disabled={saving}>
            + Add topic
          </button>
        </form>

        <div className="table-wrap">
          <table className="pe-table">
            <thead>
              <tr>
                <th>TOPIC</th>
                <th>SUBJECT</th>
                <th>QUESTIONS</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {visibleTopics.map((topic) => {
                const sub = subjects.find((s) => s.subject_id === topic.subject_id);
                const parent = topic.parent_topic_id
                  ? topics.find((t) => t.topic_id === topic.parent_topic_id)
                  : null;
                return (
                  <tr key={topic.topic_id}>
                    <td>
                      <strong>{topic.name}</strong>
                      <small>{parent ? `Unit under ${parent.name}` : topic.slug}</small>
                    </td>
                    <td>{sub?.name ?? '—'}</td>
                    <td>{topic.question_count ?? 0}</td>
                    <td>
                      <span className={`status ${topic.status === 'active' ? 'complete' : 'draft'}`}>
                        {topic.status}
                      </span>
                    </td>
                    <td>
                      {topic.status !== 'active' ? (
                        <button
                          type="button"
                          className="small-outline"
                          onClick={() => void handleTopicStatus(topic, 'active')}
                        >
                          Activate
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="small-outline"
                          onClick={() => void handleTopicStatus(topic, 'archived')}
                        >
                          Archive
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
