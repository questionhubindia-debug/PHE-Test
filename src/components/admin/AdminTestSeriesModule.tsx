import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { adminApi, type AdminTestSeriesItem } from '../../lib/adminApi.ts';
import type { EnrichedAdminQuestion } from '../../types/admin.ts';
import type { ExamCategory } from '../../types/database.ts';

interface AdminTestSeriesModuleProps {
  categories: ExamCategory[];
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}

export function AdminTestSeriesModule({
  categories,
  onCatalogChanged,
  onNotify,
}: AdminTestSeriesModuleProps) {
  const [tests, setTests] = useState<AdminTestSeriesItem[]>([]);
  const [approvedBank, setApprovedBank] = useState<EnrichedAdminQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Bulk selection & actions state
  const [selectedExamIds, setSelectedExamIds] = useState<Set<string>>(new Set());
  const [bulkActionCategoryId, setBulkActionCategoryId] = useState(categories[0]?.category_id ?? '');
  const [bulkActionPrice, setBulkActionPrice] = useState(21);
  const [bulkActionMrp, setBulkActionMrp] = useState(149);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Builder modal state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingTest, setEditingTest] = useState<AdminTestSeriesItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const upTgtCategoryId =
    categories.find((c) => c.category_name.toLowerCase().includes('up tgt'))?.category_id ??
    categories[0]?.category_id ??
    '';

  const [examName, setExamName] = useState('');
  const [categoryId, setCategoryId] = useState(upTgtCategoryId);
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [language, setLanguage] = useState('English & Hindi');
  const [defaultMarks, setDefaultMarks] = useState(3);
  const [negativeMarks, setNegativeMarks] = useState(1);
  const [unansweredScore, setUnansweredScore] = useState(0);
  const [attemptLimit, setAttemptLimit] = useState('');
  const [reviewPolicy, setReviewPolicy] = useState<'after_submit' | 'after_window' | 'never'>('after_submit');
  const [randomizeQuestions, setRandomizeQuestions] = useState(false);
  const [randomizeOptions, setRandomizeOptions] = useState(false);
  const [instructions, setInstructions] = useState(
    'UP TGT Marking Scheme: Each question carries +3 marks.\n1 mark (-1) will be deducted for each incorrect answer.\nThe test submits automatically when the timer reaches zero.'
  );
  const [sectionsText, setSectionsText] = useState('Anatomy & Physiology, Sports Science');
  const [selectedQIds, setSelectedQIds] = useState<Set<string>>(new Set());
  const [pickerTopicFilter, setPickerTopicFilter] = useState('');
  const [pickerDiffFilter, setPickerDiffFilter] = useState('');
  const [randomPickCount, setRandomPickCount] = useState(5);
  const [publishNow, setPublishNow] = useState(false);
  const [isPaid, setIsPaid] = useState(false);
  const [priceInr, setPriceInr] = useState(21);
  const [mrpInr, setMrpInr] = useState(99);
  const [includedInPass, setIncludedInPass] = useState(true);

  // Student Preview modal (no answer keys!)
  const [previewData, setPreviewData] = useState<{
    examName: string;
    duration: number;
    questions: Array<{
      question_number: number;
      question_id: string;
      question_text: string;
      topic: string;
      difficulty: string;
      options: Array<{ option_id: string; option_text: string }>;
    }>;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [testRes, bankRes] = await Promise.all([
        adminApi.listTestSeries(),
        adminApi.listQuestionBank({ status: 'approved', page: 1, pageSize: 100 }),
      ]);
      setTests(testRes.tests);
      setApprovedBank(bankRes.questions);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load test series.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!bulkActionCategoryId && upTgtCategoryId) {
      setBulkActionCategoryId(upTgtCategoryId);
    }
  }, [upTgtCategoryId, bulkActionCategoryId]);

  function openNewBuilder() {
    setEditingTest(null);
    setExamName('');
    setCategoryId(upTgtCategoryId);
    setDurationMinutes(120);
    setLanguage('English & Hindi');
    setDefaultMarks(3);
    setNegativeMarks(1);
    setUnansweredScore(0);
    setAttemptLimit('');
    setReviewPolicy('after_submit');
    setRandomizeQuestions(false);
    setRandomizeOptions(false);
    setInstructions(
      'UP TGT Marking Scheme: Each question carries +3 marks.\n1 mark (-1) will be deducted for each incorrect answer.\nThe test submits automatically when the timer reaches zero.'
    );
    setSectionsText('Anatomy & Physiology, Sports Science');
    setSelectedQIds(new Set());
    setPublishNow(false);
    setIsPaid(false);
    setPriceInr(21);
    setMrpInr(99);
    setIncludedInPass(true);
    setBuilderOpen(true);
  }

  function openEditBuilder(test: AdminTestSeriesItem) {
    setEditingTest(test);
    setExamName(test.exam_name);
    setCategoryId(test.category_id);
    setDurationMinutes(test.duration_minutes);
    setLanguage(test.meta.language);
    setDefaultMarks(test.meta.default_marks);
    setNegativeMarks(test.meta.negative_marks);
    setUnansweredScore(test.meta.unanswered_score);
    setAttemptLimit(test.meta.attempt_limit ? String(test.meta.attempt_limit) : '');
    setReviewPolicy(test.meta.review_policy);
    setRandomizeQuestions(test.meta.randomize_questions);
    setRandomizeOptions(test.meta.randomize_options);
    setInstructions(test.instructions);
    setSectionsText(test.sections.map((s) => s.section_name).join(', ') || 'General Physical Education');
    setSelectedQIds(new Set(test.question_ids));
    setPublishNow(test.meta.status === 'published');
    setIsPaid(Boolean(test.meta.is_paid));
    setPriceInr(Number(test.meta.price_inr ?? 21) || 21);
    setMrpInr(Number(test.meta.mrp_inr ?? 99) || 99);
    setIncludedInPass(test.meta.included_in_pass !== false);
    setBuilderOpen(true);
  }

  const filteredPool = approvedBank.filter((q) => {
    if (pickerTopicFilter && q.topic !== pickerTopicFilter) return false;
    if (pickerDiffFilter && q.difficulty !== pickerDiffFilter) return false;
    return true;
  });

  function handleRandomSelect() {
    const shuffled = [...filteredPool].sort(() => Math.random() - 0.5);
    const chosen = shuffled.slice(0, Math.max(1, randomPickCount));
    setSelectedQIds((prev) => {
      const next = new Set(prev);
      chosen.forEach((q) => next.add(q.question_id));
      return next;
    });
    onNotify(`Added ${chosen.length} random approved question(s) from current pool`);
  }

  async function handleSaveBuilder(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        exam_name: examName.trim(),
        category_id: categoryId || categories[0]?.category_id || '',
        duration_minutes: Number(durationMinutes),
        instructions,
        language,
        default_marks: Number(defaultMarks),
        negative_marks: Number(negativeMarks),
        unanswered_score: Number(unansweredScore),
        attempt_limit: attemptLimit ? Number(attemptLimit) : null,
        review_policy: reviewPolicy,
        randomize_questions: randomizeQuestions,
        randomize_options: randomizeOptions,
        sections: sectionsText.split(',').map((s) => s.trim()).filter(Boolean),
        question_ids: Array.from(selectedQIds),
        status: publishNow ? 'published' : 'draft',
        is_paid: isPaid,
        is_free_mock: !isPaid,
        price_inr: isPaid ? Math.max(1, Math.round(Number(priceInr))) : 0,
        mrp_inr: isPaid ? Math.max(1, Math.round(Number(mrpInr))) : 0,
        included_in_pass: includedInPass,
      };

      if (editingTest) {
        const res = await adminApi.updateTestSeries(editingTest.exam_id, payload);
        onNotify(
          editingTest.attempt_count > 0
            ? `Saved new test version v${res.test.meta.version} (existing attempts preserved)`
            : 'Test series updated'
        );
      } else {
        await adminApi.createTestSeries(payload);
        onNotify(publishNow ? 'Test series published to students' : 'Test series saved as Draft');
      }
      setBuilderOpen(false);
      await loadData();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save test series.');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(test: AdminTestSeriesItem, nextStatus: 'draft' | 'published' | 'archived') {
    try {
      await adminApi.updateTestSeries(test.exam_id, { status: nextStatus });
      onNotify(`"${test.exam_name}" set to ${nextStatus}`);
      await loadData();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed.');
    }
  }

  async function handleDeleteTest(test: AdminTestSeriesItem) {
    setDeletingId(test.exam_id);
    try {
      await adminApi.deleteTestSeries(test.exam_id);
      setConfirmDeleteId(null);
      onNotify(`Deleted "${test.exam_name}"`);
      await loadData();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete mock test.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleOpenPreview(test: AdminTestSeriesItem) {
    try {
      const res = await adminApi.previewTestSeries(test.exam_id);
      setPreviewData({
        examName: res.exam.exam_name,
        duration: res.exam.duration_minutes,
        questions: res.questions,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load preview.');
    }
  }

  async function handleBulkUpdate(
    patch: Omit<Parameters<typeof adminApi.bulkUpdateTestSeries>[0], 'exam_ids'>,
    successMsg: string
  ) {
    if (selectedExamIds.size === 0) return;
    setBulkBusy(true);
    try {
      await adminApi.bulkUpdateTestSeries({
        exam_ids: Array.from(selectedExamIds),
        ...patch,
      });
      onNotify(successMsg);
      setSelectedExamIds(new Set());
      await loadData();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk update failed.');
    } finally {
      setBulkBusy(false);
    }
  }

  const visibleTests = tests.filter((t) => {
    if (statusFilter !== 'all' && t.meta.status !== statusFilter) return false;
    if (categoryFilter !== 'all' && t.category_id !== categoryFilter) return false;
    return true;
  });

  const allVisibleSelected =
    visibleTests.length > 0 && visibleTests.every((t) => selectedExamIds.has(t.exam_id));

  const uniqueTopics = Array.from(new Set(approvedBank.map((q) => q.topic)));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="panel recent-panel" style={{ marginBottom: 0 }}>
        <div className="panel-head">
          <div>
            <h2>Test Series Builder ({tests.length})</h2>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
              Lifecycle: Draft → Published → Archived. Publishing freezes a version snapshot to protect historical attempts.
            </p>
          </div>
          <button type="button" className="primary" onClick={openNewBuilder}>
            + Create test series
          </button>
        </div>

        <div className="filter-row" style={{ marginBottom: 14 }}>
          {(['all', 'published', 'draft', 'archived'] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`filter${statusFilter === st ? ' active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'all' ? 'All tests' : st[0].toUpperCase() + st.slice(1)}
            </button>
          ))}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs text-[#1A1D3D]"
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.category_id} value={c.category_id}>
                {c.category_name}
              </option>
            ))}
          </select>
        </div>

        {selectedExamIds.size > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2.5 rounded-xl border border-[#F3D1EC] bg-[#FDF2FA]/70 px-4 py-3 text-xs">
            <strong className="text-[#8A1C7C] tabular-nums">
              {selectedExamIds.size} selected
            </strong>
            <span className="text-[#D1D5DB]">|</span>
            <select
              value={bulkActionCategoryId}
              onChange={(e) => setBulkActionCategoryId(e.target.value)}
              className="rounded-md border border-[#D1D5DB] bg-white px-2 py-1 text-xs"
            >
              {categories.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  Move to: {c.category_name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={bulkBusy || !bulkActionCategoryId}
              onClick={() =>
                void handleBulkUpdate(
                  { category_id: bulkActionCategoryId },
                  `Moved ${selectedExamIds.size} test(s) to selected category`
                )
              }
              className="small-outline"
            >
              Move Category
            </button>
            <span className="text-[#D1D5DB]">|</span>
            <input
              type="number"
              min={1}
              max={100000}
              value={bulkActionPrice}
              onChange={(e) => setBulkActionPrice(Number(e.target.value))}
              className="w-16 rounded-md border border-[#D1D5DB] bg-white px-2 py-1 text-xs tabular-nums"
              title="Price INR"
            />
            <input
              type="number"
              min={1}
              max={200000}
              value={bulkActionMrp}
              onChange={(e) => setBulkActionMrp(Number(e.target.value))}
              className="w-16 rounded-md border border-[#D1D5DB] bg-white px-2 py-1 text-xs tabular-nums"
              title="MRP INR"
            />
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() =>
                void handleBulkUpdate(
                  {
                    is_paid: true,
                    price_inr: Math.max(1, Math.round(bulkActionPrice)),
                    mrp_inr: Math.max(1, Math.round(bulkActionMrp)),
                    included_in_pass: true,
                  },
                  `Updated ${selectedExamIds.size} test(s) to Paid ₹${bulkActionPrice}`
                )
              }
              className="small-outline"
            >
              Set Paid
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() =>
                void handleBulkUpdate(
                  { is_paid: false, price_inr: 0, mrp_inr: 0, included_in_pass: false },
                  `Set ${selectedExamIds.size} test(s) to Free`
                )
              }
              className="small-outline"
            >
              Set Free
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() =>
                void handleBulkUpdate(
                  { status: 'published' },
                  `Published ${selectedExamIds.size} test(s)`
                )
              }
              className="small-outline"
              style={{ color: '#15803d', borderColor: '#bbf7d0' }}
            >
              Publish
            </button>
            <button
              type="button"
              onClick={() => setSelectedExamIds(new Set())}
              className="ml-auto text-xs font-medium text-[#5F6368] hover:text-[#111318] cursor-pointer"
            >
              Clear selection
            </button>
          </div>
        )}

        <div className="table-wrap">
          <table className="pe-table">
            <thead>
              <tr>
                <th style={{ width: 32 }}>
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    aria-label="Select all visible mock tests"
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedExamIds(new Set(visibleTests.map((t) => t.exam_id)));
                      } else {
                        setSelectedExamIds(new Set());
                      }
                    }}
                  />
                </th>
                <th>TITLE &amp; CATEGORY</th>
                <th>QUESTIONS</th>
                <th>DURATION</th>
                <th>PRICING</th>
                <th>VERSION</th>
                <th>ATTEMPTS</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: 24 }}>Loading test series…</td></tr>
              ) : visibleTests.length === 0 ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: 24 }}>No test series match this filter.</td></tr>
              ) : (
                visibleTests.map((t) => (
                  <tr key={t.exam_id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedExamIds.has(t.exam_id)}
                        aria-label={`Select ${t.exam_name}`}
                        onChange={() => {
                          setSelectedExamIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(t.exam_id)) next.delete(t.exam_id);
                            else next.add(t.exam_id);
                            return next;
                          });
                        }}
                      />
                    </td>
                    <td>
                      <strong>{t.exam_name}</strong>
                      <small>{t.category_name} · {t.total_marks} marks</small>
                    </td>
                    <td>{t.question_count}</td>
                    <td>{t.duration_minutes} min</td>
                    <td>
                      {t.meta.is_paid ? (
                        <span className="tag" style={{ background: '#FDF2FA', color: '#8A1C7C', borderColor: '#F3D1EC' }}>
                          Paid · ₹{t.meta.price_inr ?? 1}
                        </span>
                      ) : (
                        <span className="tag" style={{ background: '#ECFDF5', color: '#15803D', borderColor: '#BBF7D0' }}>
                          Free
                        </span>
                      )}
                    </td>
                    <td><span className="tag blue-tag">v{t.meta.version}</span></td>
                    <td>{t.attempt_count}</td>
                    <td>
                      <span className={`status ${t.meta.status === 'published' ? 'complete' : 'draft'}`}>
                        {t.meta.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="small-outline" onClick={() => openEditBuilder(t)}>
                          Configure
                        </button>
                        <button type="button" className="small-outline" onClick={() => void handleOpenPreview(t)}>
                          Preview
                        </button>
                        {t.meta.status !== 'published' ? (
                          <button
                            type="button"
                            className="small-outline"
                            style={{ color: '#15803d', borderColor: '#bbf7d0' }}
                            onClick={() => void handleQuickStatus(t, 'published')}
                          >
                            Publish
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="small-outline"
                            onClick={() => void handleQuickStatus(t, 'archived')}
                          >
                            Archive
                          </button>
                        )}
                        {confirmDeleteId === t.exam_id ? (
                          <>
                            <button
                              type="button"
                              className="small-outline"
                              style={{ color: '#b91c1c', borderColor: '#fecaca', background: '#fef2f2' }}
                              disabled={deletingId === t.exam_id}
                              onClick={() => void handleDeleteTest(t)}
                            >
                              {deletingId === t.exam_id ? 'Deleting…' : 'Confirm'}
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
                            onClick={() => setConfirmDeleteId(t.exam_id)}
                          >
                            Delete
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

      {/* Test Series Config & Question Picker Modal */}
      {builderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveBuilder}
            className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl shadow-xl p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingTest ? `Configure Test Series (v${editingTest.meta.version})` : 'Create Test Series'}
                </h2>
                {editingTest && editingTest.attempt_count > 0 && (
                  <p className="text-xs text-amber-700 mt-0.5">
                    This test already has {editingTest.attempt_count} attempt(s). Saving changes automatically freezes version v{editingTest.meta.version + 1} so prior attempts stay consistent.
                  </p>
                )}
              </div>
              <button type="button" className="outline-btn" onClick={() => setBuilderOpen(false)}>Close</button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700">
                Test title
                <input
                  type="text"
                  required
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Category
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.category_id} value={c.category_id}>{c.category_name}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-4 gap-3">
              <label className="block text-xs font-semibold text-slate-700">
                Duration (min)
                <input
                  type="number"
                  min={5}
                  max={300}
                  required
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Marks / Q
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  value={defaultMarks}
                  onChange={(e) => setDefaultMarks(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Negative marks
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  value={negativeMarks}
                  onChange={(e) => setNegativeMarks(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Review policy
                <select
                  value={reviewPolicy}
                  onChange={(e) => setReviewPolicy(e.target.value as 'after_submit' | 'after_window' | 'never')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="after_submit">After submit</option>
                  <option value="after_window">After exam window</option>
                  <option value="never">Disabled</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="block text-xs font-semibold text-slate-700">
                Sections (comma-separated)
                <input
                  type="text"
                  value={sectionsText}
                  onChange={(e) => setSectionsText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Language
                <input
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Attempt limit (optional)
                <input
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={attemptLimit}
                  onChange={(e) => setAttemptLimit(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={randomizeQuestions} onChange={(e) => setRandomizeQuestions(e.target.checked)} />
                Randomize question order
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={randomizeOptions} onChange={(e) => setRandomizeOptions(e.target.checked)} />
                Randomize option order
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-blue-700">
                <input type="checkbox" checked={publishNow} onChange={(e) => setPublishNow(e.target.checked)} />
                Publish immediately ({selectedQIds.size} questions · {(selectedQIds.size * defaultMarks).toFixed(2)} marks)
              </label>
            </div>

            {/* Pricing & Premium Access Policy */}
            <div className="rounded-lg border border-[#F3D1EC] bg-[#FDF2FA]/60 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-xs text-[#8A1C7C]">Pricing &amp; Access Policy</strong>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPaid}
                    onChange={(e) => setIsPaid(e.target.checked)}
                  />
                  Paid / Premium Mock Test
                </label>
              </div>
              {isPaid && (
                <div className="grid grid-cols-3 gap-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    Price (INR ₹)
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={priceInr}
                      onChange={(e) => setPriceInr(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    MRP (INR ₹)
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={mrpInr}
                      onChange={(e) => setMrpInr(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </label>
                  <label className="flex items-center gap-2 pt-5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includedInPass}
                      onChange={(e) => setIncludedInPass(e.target.checked)}
                    />
                    Included in All-Access Pass
                  </label>
                </div>
              )}
            </div>

            <label className="block text-xs font-semibold text-slate-700">
              Exam instructions
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </label>

            {/* Approved Question Pool Picker */}
            <div className="rounded-lg border border-slate-200 p-3 bg-slate-50 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-xs text-slate-800">
                  Select Approved Questions ({selectedQIds.size} selected)
                </strong>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={pickerTopicFilter}
                    onChange={(e) => setPickerTopicFilter(e.target.value)}
                    className="rounded border border-slate-200 px-2 py-1 text-xs bg-white"
                  >
                    <option value="">All topics</option>
                    {uniqueTopics.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <select
                    value={pickerDiffFilter}
                    onChange={(e) => setPickerDiffFilter(e.target.value)}
                    className="rounded border border-slate-200 px-2 py-1 text-xs bg-white"
                  >
                    <option value="">All difficulty</option>
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={randomPickCount}
                    onChange={(e) => setRandomPickCount(Number(e.target.value))}
                    className="w-14 rounded border border-slate-200 px-2 py-1 text-xs bg-white"
                  />
                  <button type="button" className="small-outline" onClick={handleRandomSelect}>
                    + Pick random
                  </button>
                </div>
              </div>

              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {filteredPool.map((q) => {
                  const checked = selectedQIds.has(q.question_id);
                  return (
                    <label
                      key={q.question_id}
                      className="flex items-start gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setSelectedQIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(q.question_id)) next.delete(q.question_id);
                            else next.add(q.question_id);
                            return next;
                          });
                        }}
                        className="mt-0.5"
                      />
                      <span className="flex-1 text-slate-700">
                        {q.question_text}
                        <span className="block text-[10px] text-slate-400">
                          {q.topic} · {q.difficulty}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="outline-btn" onClick={() => setBuilderOpen(false)}>Cancel</button>
              <button type="submit" className="primary" disabled={saving}>
                {saving ? 'Saving…' : publishNow ? 'Validate & Publish Test' : 'Save Draft'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Safe Student Preview Modal (Zero Answer Keys Leaked) */}
      {previewData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl p-6 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Student Preview — {previewData.examName}</h2>
                <p className="text-xs text-slate-500">
                  {previewData.questions.length} questions · {previewData.duration} min · Answer keys stripped for preview safety
                </p>
              </div>
              <button type="button" className="outline-btn" onClick={() => setPreviewData(null)}>Close</button>
            </div>

            {previewData.questions.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No questions assigned to this test yet.</p>
            ) : (
              <div className="space-y-3">
                {previewData.questions.map((q) => (
                  <div key={q.question_id} className="rounded-lg border border-slate-200 p-4 bg-slate-50/50">
                    <div className="text-xs text-slate-400 mb-1">
                      Question {q.question_number} · {q.topic} · {q.difficulty}
                    </div>
                    <p className="text-sm font-semibold text-slate-900 mb-2.5">{q.question_text}</p>
                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-700">
                      {q.options.map((opt, idx) => (
                        <div key={opt.option_id} className="rounded border border-slate-200 bg-white px-2.5 py-1.5">
                          {String.fromCharCode(65 + idx)}. {opt.option_text}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
