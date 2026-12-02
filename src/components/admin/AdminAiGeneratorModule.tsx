import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { adminApi } from '../../lib/adminApi.ts';
import type {
  AdminSubject,
  AdminTopic,
  AiGeneratedQuestionItem,
  AiGenerationJob,
  AiProviderId,
} from '../../types/admin.ts';
import type { QuestionDifficulty } from '../../types/database.ts';

interface AdminAiGeneratorModuleProps {
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}

export function AdminAiGeneratorModule({ onCatalogChanged, onNotify }: AdminAiGeneratorModuleProps) {
  const [subjects, setSubjects] = useState<AdminSubject[]>([]);
  const [topics, setTopics] = useState<AdminTopic[]>([]);
  const [jobs, setJobs] = useState<AiGenerationJob[]>([]);
  const [activeJob, setActiveJob] = useState<AiGenerationJob | null>(null);
  const [providerStatus, setProviderStatus] = useState({
    gemini_configured: false,
    nvidia_nim_configured: false,
    default_gemini_model: 'gemini-4-hydrogen',
    default_nvidia_model: 'meta/llama-3.3-70b-instruct',
  });

  // Generation config
  const [provider, setProvider] = useState<AiProviderId>('nvidia');
  const [subject, setSubject] = useState('Anatomy & Physiology');
  const [topic, setTopic] = useState('Anatomy');
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>('Medium');
  const [count, setCount] = useState(5);
  const [language, setLanguage] = useState('English');
  const [sourceContext, setSourceContext] = useState('');
  const [instructions, setInstructions] = useState('');
  const [generating, setGenerating] = useState(false);

  // Review selection & edits
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    question_text: string;
    options: [string, string, string, string];
    correct_index: number;
    explanation: string;
  } | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [tax, aiRes] = await Promise.all([
        adminApi.getSubjectsAndTopics(),
        adminApi.listAiJobs(),
      ]);
      setSubjects(tax.subjects);
      setTopics(tax.topics);
      setJobs(aiRes.jobs);
      setProviderStatus(aiRes.provider_status);
      // Prefer NVIDIA NIM if configured, else default smoothly to whichever is ready
      if (!aiRes.provider_status.nvidia_nim_configured && aiRes.provider_status.gemini_configured) {
        setProvider('google');
      }
      if (!activeJob && aiRes.jobs[0]) {
        setActiveJob(aiRes.jobs[0]);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load AI jobs.');
    }
  }, [activeJob, onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleGenerate(e: FormEvent) {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await adminApi.generateAiQuestions({
        provider,
        subject,
        topic,
        difficulty,
        count,
        language,
        source_context: sourceContext,
        instructions,
      });
      setActiveJob(res.job);
      setSelectedIds(new Set());
      onNotify(`Generated ${res.job.items.length} pending AI drafts via ${res.job.provider === 'nvidia' ? 'NVIDIA NIM' : 'Google Gemini'}`);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleReviewAction(itemIds: string[], action: 'approve' | 'reject') {
    if (!activeJob || itemIds.length === 0) return;
    setBusyItemId(itemIds[0]);
    try {
      const res = await adminApi.reviewAiQuestions({
        job_id: activeJob.job_id,
        item_ids: itemIds,
        action,
      });
      setActiveJob(res.job);
      setSelectedIds(new Set());
      await loadData();
      if (action === 'approve') {
        onCatalogChanged();
        onNotify(`Approved ${res.approved_count} question(s) into Supabase Question Bank`);
      } else {
        onNotify(`Rejected ${itemIds.length} draft(s)`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Review action failed.');
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleSaveInlineEdit(itemId: string) {
    if (!activeJob || !editDraft) return;
    setBusyItemId(itemId);
    try {
      const res = await adminApi.reviewAiQuestions({
        job_id: activeJob.job_id,
        item_ids: [itemId],
        action: 'edit',
        edits: editDraft,
      });
      setActiveJob(res.job);
      setEditingItemId(null);
      setEditDraft(null);
      onNotify('Draft updated');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save edits.');
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleRegenerateOne(itemId: string) {
    if (!activeJob) return;
    setBusyItemId(itemId);
    try {
      const res = await adminApi.regenerateAiQuestion({
        job_id: activeJob.job_id,
        item_id: itemId,
      });
      setActiveJob(res.job);
      onNotify('Regenerated replacement question');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Regeneration failed.');
    } finally {
      setBusyItemId(null);
    }
  }

  function startEditing(item: AiGeneratedQuestionItem) {
    setEditingItemId(item.item_id);
    setEditDraft({
      question_text: item.question_text,
      options: [...item.options] as [string, string, string, string],
      correct_index: item.correct_index,
      explanation: item.explanation,
    });
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {/* Generator Configuration Panel */}
      <form className="panel" style={{ marginBottom: 0 }} onSubmit={handleGenerate}>
        <div className="panel-head">
          <div>
            <h2>AI Question Generator</h2>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
              Generates validated MCQ drafts via NVIDIA NIM or Google Gemini. Generated questions always remain pending until approved by an admin.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className={`tag ${providerStatus.nvidia_nim_configured ? 'violet-tag' : 'orange-tag'}`}>
              NVIDIA NIM: {providerStatus.nvidia_nim_configured ? 'Ready' : 'Add NVIDIA_NIM_API_KEY in Secrets'}
            </span>
            <span className={`tag ${providerStatus.gemini_configured ? 'blue-tag' : 'orange-tag'}`}>
              Google Gemini: {providerStatus.gemini_configured ? 'Ready' : 'Unavailable'}
            </span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 12 }}>
          <label className="block text-xs font-semibold text-slate-700">
            AI Provider
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as AiProviderId)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              <option value="nvidia">NVIDIA NIM ({providerStatus.default_nvidia_model})</option>
              <option value="google">Google Gemini ({providerStatus.default_gemini_model})</option>
            </select>
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Subject
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              {subjects.map((s) => (
                <option key={s.subject_id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Topic
            <input
              type="text"
              required
              list="ai-topics-list"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <datalist id="ai-topics-list">
              {topics.map((t) => (
                <option key={t.topic_id} value={t.name} />
              ))}
            </datalist>
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Difficulty
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Question count (1–15)
            <input
              type="number"
              min={1}
              max={15}
              required
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Language
            <input
              type="text"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
          <label className="block text-xs font-semibold text-slate-700">
            Source notes / reviewed PDF excerpt (optional)
            <textarea
              rows={2}
              value={sourceContext}
              onChange={(e) => setSourceContext(e.target.value)}
              placeholder="Paste syllabus notes or textbook excerpts to ground questions…"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Additional instructions (optional)
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g., Focus on UGC NET Paper II applied scenario questions…"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </label>
        </div>

        <button type="submit" className="primary" disabled={generating}>
          {generating ? 'Generating & Validating AI Drafts…' : '✦ Generate AI Draft Questions →'}
        </button>
      </form>

      {/* Recent Jobs Switcher */}
      {jobs.length > 0 && (
        <div className="filter-row" style={{ marginBottom: 0 }}>
          {jobs.slice(0, 6).map((j) => (
            <button
              type="button"
              key={j.job_id}
              className={`filter${activeJob?.job_id === j.job_id ? ' active' : ''}`}
              onClick={() => {
                setActiveJob(j);
                setSelectedIds(new Set());
              }}
            >
              {j.topic} ({j.items.length}) · {j.provider.toUpperCase()}
            </button>
          ))}
        </div>
      )}

      {/* AI Draft Review Queue */}
      {activeJob && (
        <div className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-head">
            <div>
              <h2>
                Pending AI Drafts — {activeJob.subject} / {activeJob.topic}
              </h2>
              <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
                Provider: {activeJob.provider.toUpperCase()} ({activeJob.model}) · Created {new Date(activeJob.created_at).toLocaleString()}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="primary"
                disabled={selectedIds.size === 0}
                onClick={() => void handleReviewAction(Array.from(selectedIds), 'approve')}
              >
                Bulk approve selected ({selectedIds.size})
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 14 }}>
            {activeJob.items.map((item, idx) => {
              const isEditing = editingItemId === item.item_id && editDraft;
              const isPending = item.review_status === 'pending';

              return (
                <div
                  key={item.item_id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: 16,
                    background: item.review_status === 'approved' ? '#f7fdf9' : '#fcfdff',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {isPending && (
                        <input
                          type="checkbox"
                          checked={selectedIds.has(item.item_id)}
                          onChange={() => toggleSelect(item.item_id)}
                          aria-label={`Select draft ${idx + 1}`}
                        />
                      )}
                      <strong>Draft #{idx + 1}</strong>
                      <span className={`tag ${item.validation_status === 'valid' ? 'green-tag' : 'orange-tag'}`}>
                        {item.validation_status}
                      </span>
                      <span className={`status ${item.review_status === 'approved' ? 'complete' : 'draft'}`}>
                        {item.review_status}
                      </span>
                    </div>

                    {isPending && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="small-outline" onClick={() => startEditing(item)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className="small-outline"
                          disabled={busyItemId === item.item_id}
                          onClick={() => void handleRegenerateOne(item.item_id)}
                        >
                          ↻ Regenerate
                        </button>
                        <button
                          type="button"
                          className="small-outline"
                          style={{ color: '#15803d', borderColor: '#bbf7d0' }}
                          disabled={busyItemId === item.item_id}
                          onClick={() => void handleReviewAction([item.item_id], 'approve')}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="small-outline"
                          style={{ color: '#b91c1c' }}
                          disabled={busyItemId === item.item_id}
                          onClick={() => void handleReviewAction([item.item_id], 'reject')}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>

                  {item.validation_notes.length > 0 && (
                    <div style={{ marginBottom: 8, fontSize: 11, color: '#c2410c' }}>
                      {item.validation_notes.map((n, i) => (
                        <div key={i}>⚠ {n}</div>
                      ))}
                    </div>
                  )}

                  {isEditing ? (
                    <div style={{ display: 'grid', gap: 8 }}>
                      <textarea
                        rows={2}
                        value={editDraft.question_text}
                        onChange={(e) => setEditDraft({ ...editDraft, question_text: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        {(['A', 'B', 'C', 'D'] as const).map((letter, optIdx) => (
                          <input
                            key={letter}
                            type="text"
                            value={editDraft.options[optIdx]}
                            onChange={(e) => {
                              const next = [...editDraft.options] as [string, string, string, string];
                              next[optIdx] = e.target.value;
                              setEditDraft({ ...editDraft, options: next });
                            }}
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        ))}
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 8 }}>
                        <select
                          value={editDraft.correct_index}
                          onChange={(e) => setEditDraft({ ...editDraft, correct_index: Number(e.target.value) })}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                        >
                          <option value={0}>Correct: A</option>
                          <option value={1}>Correct: B</option>
                          <option value={2}>Correct: C</option>
                          <option value={3}>Correct: D</option>
                        </select>
                        <input
                          type="text"
                          value={editDraft.explanation}
                          onChange={(e) => setEditDraft({ ...editDraft, explanation: e.target.value })}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="primary" onClick={() => void handleSaveInlineEdit(item.item_id)}>
                          Save edits
                        </button>
                        <button type="button" className="outline-btn" onClick={() => setEditingItemId(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <p style={{ margin: '0 0 10px', fontWeight: 600 }}>{item.question_text}</p>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10, fontSize: 12 }}>
                        {item.options.map((opt, oIdx) => (
                          <div
                            key={oIdx}
                            style={{
                              padding: '7px 10px',
                              borderRadius: 7,
                              border: oIdx === item.correct_index ? '1px solid #86efac' : '1px solid var(--border)',
                              background: oIdx === item.correct_index ? '#ecfdf3' : '#fff',
                              color: oIdx === item.correct_index ? '#15803d' : '#344054',
                              fontWeight: oIdx === item.correct_index ? 600 : 400,
                            }}
                          >
                            {String.fromCharCode(65 + oIdx)}. {opt}
                          </div>
                        ))}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        <strong>Explanation:</strong> {item.explanation || '—'}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
