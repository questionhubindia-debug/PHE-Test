import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { adminApi } from '../../lib/adminApi.ts';
import type {
  AdminSubject,
  AdminTopic,
  EnrichedAdminQuestion,
  QuestionWorkflowStatus,
} from '../../types/admin.ts';
import type { QuestionDifficulty, QuestionType } from '../../types/database.ts';

interface AdminQuestionBankProps {
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}

const STATUS_BADGES: Record<QuestionWorkflowStatus, { label: string; bg: string; color: string }> = {
  draft: { label: 'Draft', bg: '#f1f5f9', color: '#475569' },
  pending_review: { label: 'Pending review', bg: '#fff7ed', color: '#c2410c' },
  approved: { label: 'Approved', bg: '#ecfdf3', color: '#15803d' },
  archived: { label: 'Archived', bg: '#fef2f2', color: '#b91c1c' },
};

export function AdminQuestionBank({ onCatalogChanged, onNotify }: AdminQuestionBankProps) {
  const [questions, setQuestions] = useState<EnrichedAdminQuestion[]>([]);
  const [subjects, setSubjects] = useState<AdminSubject[]>([]);
  const [topics, setTopics] = useState<AdminTopic[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [missingExpOnly, setMissingExpOnly] = useState(false);

  // Editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<EnrichedAdminQuestion | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [qText, setQText] = useState('');
  const [qType, setQType] = useState<QuestionType>('MCQ');
  const [qImageUrl, setQImageUrl] = useState('');
  const [qSubjectId, setQSubjectId] = useState('');
  const [qTopic, setQTopic] = useState('Anatomy');
  const [qDifficulty, setQDifficulty] = useState<QuestionDifficulty>('Medium');
  const [qMarks, setQMarks] = useState(1);
  const [qNegMarks, setQNegMarks] = useState(0.25);
  const [qOptions, setQOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [qCorrectIdx, setQCorrectIdx] = useState(0);
  const [qExplanation, setQExplanation] = useState('');
  const [qStatus, setQStatus] = useState<QuestionWorkflowStatus>('draft');
  const [qTags, setQTags] = useState('');
  const [qSyllabusRef, setQSyllabusRef] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [bankRes, taxRes] = await Promise.all([
        adminApi.listQuestionBank({
          search: search.trim() || undefined,
          subject: subjectFilter || undefined,
          difficulty: difficultyFilter || undefined,
          status: statusFilter || undefined,
          source: sourceFilter || undefined,
          missing_explanation: missingExpOnly || undefined,
          page,
          pageSize,
        }),
        adminApi.getSubjectsAndTopics(),
      ]);
      setQuestions(bankRes.questions);
      setTotal(bankRes.total);
      setSubjects(taxRes.subjects);
      setTopics(taxRes.topics);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load question bank.');
    } finally {
      setLoading(false);
    }
  }, [difficultyFilter, missingExpOnly, onNotify, page, search, sourceFilter, statusFilter, subjectFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openNewEditor() {
    setEditingQuestion(null);
    setQText('');
    setQType('MCQ');
    setQImageUrl('');
    setQSubjectId(subjects[0]?.subject_id ?? '');
    setQTopic(topics[0]?.name ?? 'Anatomy');
    setQDifficulty('Medium');
    setQMarks(1);
    setQNegMarks(0.25);
    setQOptions(['', '', '', '']);
    setQCorrectIdx(0);
    setQExplanation('');
    setQStatus('draft');
    setQTags('');
    setQSyllabusRef('');
    setEditorOpen(true);
  }

  function openEditModal(q: EnrichedAdminQuestion) {
    setEditingQuestion(q);
    setQText(q.question_text);
    setQType(q.question_type);
    setQImageUrl(q.image_url ?? '');
    setQSubjectId(q.subject_id ?? subjects[0]?.subject_id ?? '');
    setQTopic(q.topic);
    setQDifficulty(q.difficulty);
    setQMarks(q.marks);
    setQNegMarks(q.negative_marks);
    setQOptions([
      q.options[0]?.option_text ?? '',
      q.options[1]?.option_text ?? '',
      q.options[2]?.option_text ?? '',
      q.options[3]?.option_text ?? '',
    ]);
    setQCorrectIdx(q.correct_index);
    setQExplanation(q.explanation);
    setQStatus(q.status);
    setQTags(q.tags.join(', '));
    setQSyllabusRef(q.syllabus_ref);
    setEditorOpen(true);
  }

  async function handleSaveQuestion(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const matchedTopic = topics.find((t) => t.name.toLowerCase() === qTopic.trim().toLowerCase());
      if (editingQuestion) {
        await adminApi.updateBankQuestion(editingQuestion.question_id, {
          question_text: qText.trim(),
          question_type: qType,
          image_url: qType === 'image-based' ? qImageUrl.trim() || null : null,
          subject_id: qSubjectId || null,
          topic_id: matchedTopic?.topic_id ?? null,
          topic: qTopic.trim(),
          difficulty: qDifficulty,
          options: qOptions,
          correct_index: qCorrectIdx,
          marks: Number(qMarks),
          negative_marks: Number(qNegMarks),
          explanation: qExplanation.trim(),
          status: qStatus,
          tags: qTags,
          syllabus_ref: qSyllabusRef.trim(),
        });
        onNotify(
          editingQuestion.status === 'approved'
            ? `Question updated (new version v${editingQuestion.version + 1} recorded)`
            : 'Question updated'
        );
      } else {
        await adminApi.createBankQuestion({
          question_text: qText.trim(),
          question_type: qType,
          image_url: qType === 'image-based' ? qImageUrl.trim() || null : null,
          subject_id: qSubjectId || null,
          topic_id: matchedTopic?.topic_id ?? null,
          topic: qTopic.trim(),
          difficulty: qDifficulty,
          options: qOptions,
          correct_index: qCorrectIdx,
          marks: Number(qMarks),
          negative_marks: Number(qNegMarks),
          explanation: qExplanation.trim(),
          status: qStatus,
          tags: qTags,
          syllabus_ref: qSyllabusRef.trim(),
        });
        onNotify('Question saved to Supabase Question Bank');
      }
      setEditorOpen(false);
      await loadData();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save question.');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(q: EnrichedAdminQuestion, nextStatus: QuestionWorkflowStatus) {
    try {
      await adminApi.updateBankQuestion(q.question_id, { status: nextStatus });
      onNotify(`Question moved to ${STATUS_BADGES[nextStatus].label}`);
      await loadData();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed.');
    }
  }

  async function handleDuplicate(q: EnrichedAdminQuestion) {
    try {
      await adminApi.duplicateBankQuestion(q.question_id);
      onNotify('Question duplicated as Draft');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Duplicate failed.');
    }
  }

  async function handleDeleteQuestion(q: EnrichedAdminQuestion) {
    setDeletingId(q.question_id);
    try {
      await adminApi.deleteBankQuestion(q.question_id);
      setConfirmDeleteId(null);
      onNotify('Question deleted');
      await loadData();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete question.');
    } finally {
      setDeletingId(null);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="panel recent-panel" style={{ marginBottom: 0 }}>
        <div className="panel-head">
          <div>
            <h2>Question Bank ({total})</h2>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
              Lifecycle: Draft → Pending Review → Approved → Archived. Approved edits automatically store a version snapshot.
            </p>
          </div>
          <button type="button" className="primary" onClick={openNewEditor}>
            + Add question
          </button>
        </div>

        {/* Filters */}
        <div className="filter-row" style={{ marginBottom: 14 }}>
          <div className="search" style={{ marginLeft: 0 }}>
            <span>⌕</span>
            <input
              type="text"
              placeholder="Search question, topic, tags…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setPage(1);
            }}
            className="filter"
          >
            <option value="">All subjects</option>
            {subjects.map((s) => (
              <option key={s.subject_id} value={s.subject_id}>{s.name}</option>
            ))}
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) => {
              setDifficultyFilter(e.target.value);
              setPage(1);
            }}
            className="filter"
          >
            <option value="">All difficulties</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="filter"
          >
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="pending_review">Pending review</option>
            <option value="approved">Approved</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
            className="filter"
          >
            <option value="">All sources</option>
            <option value="manual">Manual</option>
            <option value="json">JSON Upload</option>
          </select>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#475467', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={missingExpOnly}
              onChange={(e) => {
                setMissingExpOnly(e.target.checked);
                setPage(1);
              }}
            />
            Missing explanation
          </label>
        </div>

        {/* Table */}
        <div className="table-wrap">
          <table className="pe-table">
            <thead>
              <tr>
                <th>QUESTION PREVIEW</th>
                <th>SUBJECT / TOPIC</th>
                <th>DIFFICULTY</th>
                <th>MARKS</th>
                <th>SOURCE</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: 24 }}>Loading questions…</td></tr>
              ) : questions.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: 24 }}>No questions match your filters.</td></tr>
              ) : (
                questions.map((q) => {
                  const badge = STATUS_BADGES[q.status];
                  return (
                    <tr key={q.question_id}>
                      <td style={{ maxWidth: 320, whiteSpace: 'normal' }}>
                        <strong>{q.question_text.slice(0, 96)}{q.question_text.length > 96 ? '…' : ''}</strong>
                        <small>
                          v{q.version} · {q.question_type}
                          {q.missing_explanation ? ' · ⚠ Missing explanation' : ''}
                        </small>
                      </td>
                      <td>
                        <strong>{q.subject_name}</strong>
                        <small>{q.topic}</small>
                      </td>
                      <td>{q.difficulty}</td>
                      <td>+{q.marks} / −{q.negative_marks}</td>
                      <td style={{ textTransform: 'uppercase', fontSize: 10, fontWeight: 700 }}>{q.source}</td>
                      <td>
                        <span className="status" style={{ background: badge.bg, color: badge.color }}>
                          {badge.label}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button type="button" className="small-outline" onClick={() => openEditModal(q)}>
                            Edit
                          </button>
                          {q.status === 'draft' && (
                            <button
                              type="button"
                              className="small-outline"
                              onClick={() => void handleQuickStatus(q, 'pending_review')}
                            >
                              Submit
                            </button>
                          )}
                          {(q.status === 'draft' || q.status === 'pending_review') && (
                            <button
                              type="button"
                              className="small-outline"
                              style={{ color: '#15803d', borderColor: '#bbf7d0' }}
                              onClick={() => void handleQuickStatus(q, 'approved')}
                            >
                              Approve
                            </button>
                          )}
                          <button type="button" className="small-outline" onClick={() => void handleDuplicate(q)}>
                            Copy
                          </button>
                          {q.status !== 'archived' && (
                            <button
                              type="button"
                              className="small-outline"
                              onClick={() => void handleQuickStatus(q, 'archived')}
                            >
                              Archive
                            </button>
                          )}
                          {confirmDeleteId === q.question_id ? (
                            <>
                              <button
                                type="button"
                                className="small-outline"
                                style={{ color: '#b91c1c', borderColor: '#fecaca', background: '#fef2f2' }}
                                disabled={deletingId === q.question_id}
                                onClick={() => void handleDeleteQuestion(q)}
                              >
                                {deletingId === q.question_id ? 'Deleting…' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                className="small-outline"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="small-outline"
                              style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                              onClick={() => setConfirmDeleteId(q.question_id)}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 4px 6px', fontSize: 12, color: 'var(--muted)' }}>
          <span>Page {page} of {totalPages} ({total} matching questions)</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="small-outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ← Prev
            </button>
            <button
              type="button"
              className="small-outline"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next →
            </button>
          </div>
        </div>
      </div>

      {/* Question Editor Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveQuestion}
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingQuestion ? `Edit Question (v${editingQuestion.version})` : 'Create Question'}
                </h2>
                {editingQuestion?.status === 'approved' && (
                  <p className="text-xs text-amber-700 mt-0.5">
                    Editing an approved question saves a snapshot of v{editingQuestion.version} to version history.
                  </p>
                )}
              </div>
              <button type="button" className="outline-btn" onClick={() => setEditorOpen(false)}>Close</button>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Question text
                <textarea
                  rows={3}
                  required
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>

              <div className="grid grid-cols-3 gap-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Subject
                  <select
                    value={qSubjectId}
                    onChange={(e) => setQSubjectId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">General PE</option>
                    {subjects.filter((s) => s.status !== 'archived').map((s) => (
                      <option key={s.subject_id} value={s.subject_id}>{s.name}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-slate-700">
                  Topic
                  <input
                    type="text"
                    required
                    list="pe-topics-datalist"
                    value={qTopic}
                    onChange={(e) => setQTopic(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <datalist id="pe-topics-datalist">
                    {topics.filter((t) => t.status !== 'archived').map((t) => (
                      <option key={t.topic_id} value={t.name} />
                    ))}
                  </datalist>
                </label>

                <label className="block text-xs font-semibold text-slate-700">
                  Difficulty
                  <select
                    value={qDifficulty}
                    onChange={(e) => setQDifficulty(e.target.value as QuestionDifficulty)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Type
                  <select
                    value={qType}
                    onChange={(e) => setQType(e.target.value as QuestionType)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="MCQ">MCQ</option>
                    <option value="image-based">Image-based</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-slate-700">
                  Marks
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    required
                    value={qMarks}
                    onChange={(e) => setQMarks(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-700">
                  Negative marks
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    required
                    value={qNegMarks}
                    onChange={(e) => setQNegMarks(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-700">
                  Workflow status
                  <select
                    value={qStatus}
                    onChange={(e) => setQStatus(e.target.value as QuestionWorkflowStatus)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="draft">Draft</option>
                    <option value="pending_review">Pending review</option>
                    <option value="approved">Approved</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
              </div>

              {qType === 'image-based' && (
                <label className="block text-xs font-semibold text-slate-700">
                  Diagram / Image URL
                  <input
                    type="url"
                    value={qImageUrl}
                    onChange={(e) => setQImageUrl(e.target.value)}
                    placeholder="https://…"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
              )}

              <div className="grid grid-cols-2 gap-3">
                {(['A', 'B', 'C', 'D'] as const).map((letter, idx) => (
                  <label key={letter} className="block text-xs font-semibold text-slate-700">
                    Option {letter}
                    <input
                      type="text"
                      required
                      value={qOptions[idx]}
                      onChange={(e) => {
                        const next = [...qOptions] as [string, string, string, string];
                        next[idx] = e.target.value;
                        setQOptions(next);
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Correct option (single-answer)
                  <select
                    value={qCorrectIdx}
                    onChange={(e) => setQCorrectIdx(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value={0}>Option A</option>
                    <option value={1}>Option B</option>
                    <option value={2}>Option C</option>
                    <option value={3}>Option D</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-slate-700">
                  Tags (comma-separated)
                  <input
                    type="text"
                    value={qTags}
                    onChange={(e) => setQTags(e.target.value)}
                    placeholder="bones, skeletal, UGC-NET"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-700">
                  Syllabus reference
                  <input
                    type="text"
                    value={qSyllabusRef}
                    onChange={(e) => setQSyllabusRef(e.target.value)}
                    placeholder="Unit 2.1"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                Explanation (stored in protected question_answer_key)
                <textarea
                  rows={2}
                  value={qExplanation}
                  onChange={(e) => setQExplanation(e.target.value)}
                  placeholder="Provide factual sports science explanation…"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>

              {editingQuestion && editingQuestion.version_history.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs font-bold text-slate-700 mb-1.5">
                    Version History ({editingQuestion.version_history.length} previous)
                  </div>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto text-xs text-slate-600">
                    {editingQuestion.version_history.map((snap) => (
                      <div key={snap.version}>
                        <strong>v{snap.version}</strong> ({new Date(snap.saved_at).toLocaleString()} by {snap.saved_by}):{' '}
                        {snap.question_text.slice(0, 75)}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="outline-btn" onClick={() => setEditorOpen(false)}>Cancel</button>
              <button type="submit" className="primary" disabled={saving}>
                {saving ? 'Saving…' : editingQuestion ? 'Save changes' : 'Create question'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
