import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Folder, FolderOpen, Layers, Search, X } from 'lucide-react';
import { adminApi, type AdminTestSeriesItem } from '../../lib/adminApi.ts';
import type { EnrichedAdminQuestion } from '../../types/admin.ts';
import type { ExamCategory } from '../../types/database.ts';
import { AdminFolderPicker } from './AdminFolderPicker.tsx';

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
  const [searchQuery, setSearchQuery] = useState<string>('');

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

  const categoryById = new Map(categories.map((c) => [c.category_id, c]));
  const formatCategoryLabel = (cat: ExamCategory) => {
    const parts: string[] = [];
    const visited = new Set<string>();
    let cur: ExamCategory | undefined = cat;
    while (cur && !visited.has(cur.category_id)) {
      visited.add(cur.category_id);
      parts.unshift(cur.category_name);
      cur = cur.parent_category_id ? categoryById.get(cur.parent_category_id) : undefined;
    }
    return parts.join(' › ');
  };

  const upTgtCategoryId =
    categories.find((c) => c.category_name.toLowerCase().includes('topic wise'))?.category_id ??
    categories.find((c) => c.category_name.toLowerCase().includes('full mock'))?.category_id ??
    categories.find((c) => Boolean(c.parent_category_id))?.category_id ??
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

  const childrenByParent = useMemo(() => {
    const map = new Map<string, ExamCategory[]>();
    for (const c of categories) {
      if (!c.parent_category_id) continue;
      const list = map.get(c.parent_category_id) ?? [];
      list.push(c);
      map.set(c.parent_category_id, list);
    }
    return map;
  }, [categories]);

  const rootFolders = useMemo(
    () => categories.filter((c) => !c.parent_category_id || !categoryById.has(c.parent_category_id)),
    [categories]
  );

  const testCountsByCategoryId = useMemo(() => {
    const direct = new Map<string, number>();
    for (const t of tests) {
      if (statusFilter !== 'all' && t.meta.status !== statusFilter) continue;
      direct.set(t.category_id, (direct.get(t.category_id) ?? 0) + 1);
    }
    const subtree = new Map<string, number>();
    const compute = (id: string, visited = new Set<string>()): number => {
      if (subtree.has(id)) return subtree.get(id)!;
      if (visited.has(id)) return 0;
      visited.add(id);
      const kids = childrenByParent.get(id) ?? [];
      const total =
        (direct.get(id) ?? 0) + kids.reduce((acc, k) => acc + compute(k.category_id, visited), 0);
      subtree.set(id, total);
      return total;
    };
    for (const c of categories) {
      compute(c.category_id);
    }
    return subtree;
  }, [tests, statusFilter, categories, childrenByParent]);

  const getAncestorChain = (catId: string): ExamCategory[] => {
    const chain: ExamCategory[] = [];
    const visited = new Set<string>();
    let cur = categoryById.get(catId);
    while (cur && !visited.has(cur.category_id)) {
      visited.add(cur.category_id);
      chain.unshift(cur);
      cur = cur.parent_category_id ? categoryById.get(cur.parent_category_id) : undefined;
    }
    return chain;
  };

  const activeCategoryObj = categoryFilter !== 'all' ? categoryById.get(categoryFilter) : undefined;
  const activeChain = activeCategoryObj ? getAncestorChain(activeCategoryObj.category_id) : [];
  const activeRootFolder =
    activeChain[0] ?? (rootFolders.length === 1 ? rootFolders[0] : null);
  const level1Subfolders = activeRootFolder
    ? childrenByParent.get(activeRootFolder.category_id) ?? []
    : [];
  const activeLevel1Folder = activeChain[1] ?? null;
  const level2Subfolders = activeLevel1Folder
    ? childrenByParent.get(activeLevel1Folder.category_id) ?? []
    : [];

  const statusFilteredCount = useMemo(
    () => tests.filter((t) => statusFilter === 'all' || t.meta.status === statusFilter).length,
    [tests, statusFilter]
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const visibleTests = tests.filter((t) => {
    if (statusFilter !== 'all' && t.meta.status !== statusFilter) return false;
    if (categoryFilter !== 'all') {
      const allowedIds = new Set<string>([categoryFilter]);
      const queue = [categoryFilter];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const c of categories) {
          if (c.parent_category_id === cur && !allowedIds.has(c.category_id)) {
            allowedIds.add(c.category_id);
            queue.push(c.category_id);
          }
        }
      }
      if (!allowedIds.has(t.category_id)) return false;
    }
    if (normalizedSearch) {
      const catObj = categoryById.get(t.category_id);
      const pathText = catObj ? formatCategoryLabel(catObj) : t.category_name;
      const hay = `${t.exam_name} ${pathText}`.toLowerCase();
      if (!hay.includes(normalizedSearch)) return false;
    }
    return true;
  });

  const allVisibleSelected =
    visibleTests.length > 0 && visibleTests.every((t) => selectedExamIds.has(t.exam_id));

  const uniqueTopics = Array.from(new Set(approvedBank.map((q) => q.topic)));

  return (
    <div className="min-w-0 space-y-4">
      <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#1A1D3D] sm:text-lg">
              Test Series Builder ({visibleTests.length}
              {visibleTests.length !== tests.length ? ` of ${tests.length}` : ''})
            </h2>
            <p className="mt-1 text-xs text-[#5F6368]">
              Lifecycle: Draft → Published → Archived. Publishing freezes a version snapshot to protect historical attempts.
            </p>
          </div>
          <button
            type="button"
            className="inline-flex w-full items-center justify-center rounded-lg bg-[#8A1C7C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6E1463] whitespace-nowrap shrink-0 cursor-pointer sm:w-auto"
            onClick={openNewBuilder}
          >
            + Create test series
          </button>
        </div>

        {/* Status Tabs + Search + Searchable Tree Folder Picker */}
        <div className="mt-4 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex w-full items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 lg:w-auto lg:flex-wrap lg:pb-0">
            {(['all', 'published', 'draft', 'archived'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                  statusFilter === st
                    ? 'border-[#F3D1EC] bg-[#FDF2FA] text-[#8A1C7C]'
                    : 'border-[#E5E7EB] bg-white text-[#5F6368] hover:text-[#1A1D3D]'
                }`}
                onClick={() => setStatusFilter(st)}
              >
                {st === 'all' ? 'All tests' : st[0].toUpperCase() + st.slice(1)}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-52">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search mock tests…"
                aria-label="Search mock tests"
                className="w-full rounded-lg border border-[#D1D5DB] bg-white py-1.5 pl-8 pr-7 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#4B5563] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <AdminFolderPicker
              categories={categories}
              value={categoryFilter}
              onChange={setCategoryFilter}
              allowAll
              allLabel="All folders"
              countsByCategoryId={testCountsByCategoryId}
              totalCount={statusFilteredCount}
              compact
              className="w-full sm:w-64"
              ariaLabel="Jump to folder"
            />
          </div>
        </div>

        {/* 1-Click Cascading Folder & Topic Explorer Bar */}
        {categories.length > 0 && (
          <div className="mt-3 rounded-xl border border-[#EAECEF] bg-[#FAFAFC] p-2.5 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-[#1A1D3D] text-white'
                    : 'bg-white border border-[#E5E7EB] text-[#374151] hover:border-[#8A1C7C]/40 hover:text-[#8A1C7C]'
                }`}
              >
                <Layers className="h-3 w-3" />
                <span>All</span>
                <span
                  className={`text-[10.5px] tabular-nums ${
                    categoryFilter === 'all' ? 'text-white/80' : 'text-[#6B7280]'
                  }`}
                >
                  ({statusFilteredCount})
                </span>
              </button>

              {rootFolders.length > 1 &&
                rootFolders.map((root) => {
                  const isRootSelected = activeChain[0]?.category_id === root.category_id;
                  const count = testCountsByCategoryId.get(root.category_id) ?? 0;
                  return (
                    <button
                      key={root.category_id}
                      type="button"
                      onClick={() => setCategoryFilter(root.category_id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        isRootSelected
                          ? 'bg-[#8A1C7C] text-white'
                          : 'bg-white border border-[#E5E7EB] text-[#374151] hover:border-[#8A1C7C]/40 hover:text-[#8A1C7C]'
                      }`}
                    >
                      <FolderOpen className="h-3 w-3" />
                      <span>{root.category_name}</span>
                      <span
                        className={`text-[10.5px] tabular-nums ${
                          isRootSelected ? 'text-white/80' : 'text-[#6B7280]'
                        }`}
                      >
                        ({count})
                      </span>
                    </button>
                  );
                })}

              {level1Subfolders.map((sub) => {
                const isSubActive =
                  categoryFilter === sub.category_id ||
                  activeLevel1Folder?.category_id === sub.category_id;
                const count = testCountsByCategoryId.get(sub.category_id) ?? 0;
                const topicKids = childrenByParent.get(sub.category_id) ?? [];
                return (
                  <button
                    key={sub.category_id}
                    type="button"
                    onClick={() =>
                      setCategoryFilter(
                        categoryFilter === sub.category_id ? 'all' : sub.category_id
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      isSubActive
                        ? 'bg-[#8A1C7C] text-white shadow-xs'
                        : 'bg-white border border-[#E5E7EB] text-[#374151] hover:border-[#8A1C7C]/40 hover:bg-[#FDF2FA]/60 hover:text-[#8A1C7C]'
                    }`}
                  >
                    {isSubActive ? (
                      <FolderOpen className="h-3 w-3 shrink-0" />
                    ) : (
                      <Folder className="h-3 w-3 shrink-0 text-[#8A1C7C]/75" />
                    )}
                    <span>{sub.category_name}</span>
                    <span
                      className={`text-[10.5px] tabular-nums ${
                        isSubActive ? 'text-white/85' : 'text-[#6B7280]'
                      }`}
                    >
                      ({count})
                    </span>
                    {topicKids.length > 0 && (
                      <span
                        className={`rounded px-1 text-[9.5px] font-bold ${
                          isSubActive
                            ? 'bg-white/20 text-white'
                            : 'bg-[#FDF2FA] text-[#8A1C7C]'
                        }`}
                      >
                        {topicKids.length} topics
                      </span>
                    )}
                  </button>
                );
              })}

              {categoryFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#8A1C7C] hover:bg-[#FDF2FA] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Clear
                </button>
              )}
            </div>

            {/* Level-2 Topic Subfolder Strip (appears automatically when Topic Wise Test is clicked) */}
            {activeLevel1Folder && level2Subfolders.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[#EAECEF] pt-2">
                <button
                  type="button"
                  onClick={() => setCategoryFilter(activeLevel1Folder.category_id)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    categoryFilter === activeLevel1Folder.category_id
                      ? 'border-[#1A1D3D] bg-[#1A1D3D] text-white'
                      : 'border-[#E5E7EB] bg-white text-[#374151] hover:border-[#8A1C7C]/40 hover:text-[#8A1C7C]'
                  }`}
                >
                  <span>All {activeLevel1Folder.category_name}</span>
                  <span className="tabular-nums opacity-80">
                    ({testCountsByCategoryId.get(activeLevel1Folder.category_id) ?? 0})
                  </span>
                </button>

                {level2Subfolders.map((topic) => {
                  const isTopicActive = categoryFilter === topic.category_id;
                  const count = testCountsByCategoryId.get(topic.category_id) ?? 0;
                  return (
                    <button
                      key={topic.category_id}
                      type="button"
                      onClick={() =>
                        setCategoryFilter(
                          isTopicActive ? activeLevel1Folder.category_id : topic.category_id
                        )
                      }
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                        isTopicActive
                          ? 'border-[#8A1C7C] bg-[#8A1C7C] text-white'
                          : 'border-[#E5E7EB] bg-white text-[#374151] hover:border-[#8A1C7C]/40 hover:bg-[#FDF2FA]/60 hover:text-[#8A1C7C]'
                      }`}
                    >
                      <span>{topic.category_name}</span>
                      <span className="tabular-nums opacity-80">({count})</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {selectedExamIds.size > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[#F3D1EC] bg-[#FDF2FA]/70 px-3.5 py-3 text-xs sm:px-4">
            <strong className="text-[#8A1C7C] tabular-nums">
              {selectedExamIds.size} selected
            </strong>
            <AdminFolderPicker
              categories={categories}
              value={bulkActionCategoryId}
              onChange={setBulkActionCategoryId}
              prefixLabel="Move to:"
              compact
              className="w-full sm:w-64"
              ariaLabel="Move selected tests to folder"
            />
            <button
              type="button"
              disabled={bulkBusy || !bulkActionCategoryId}
              onClick={() =>
                void handleBulkUpdate(
                  { category_id: bulkActionCategoryId },
                  `Moved ${selectedExamIds.size} test(s) to selected folder`
                )
              }
              className="small-outline"
            >
              Move Folder
            </button>
            <div className="flex items-center gap-1.5">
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
            </div>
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
              className="rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#15803D] hover:bg-[#ECFDF5] cursor-pointer"
            >
              Publish
            </button>
            <button
              type="button"
              onClick={() => setSelectedExamIds(new Set())}
              className="ml-auto text-xs font-medium text-[#5F6368] hover:text-[#111318] cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}

        {/* Mobile Card List */}
        <div className="mt-4 sm:hidden">
          {visibleTests.length > 0 && (
            <label className="mb-2 inline-flex items-center gap-2 text-xs font-medium text-[#4B5563] cursor-pointer">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={(e) => {
                  if (e.target.checked) {
                    setSelectedExamIds(new Set(visibleTests.map((t) => t.exam_id)));
                  } else {
                    setSelectedExamIds(new Set());
                  }
                }}
              />
              Select all visible ({visibleTests.length})
            </label>
          )}
          <div className="divide-y divide-[#EAECEF] rounded-xl border border-[#E5E7EB]">
            {loading ? (
              <div className="px-4 py-6 text-center text-xs text-[#5F6368]">
                Loading test series…
              </div>
            ) : visibleTests.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-[#5F6368]">
                No test series match this filter.
              </div>
            ) : (
              visibleTests.map((t) => (
                <div key={t.exam_id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start gap-2.5">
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
                      className="mt-1 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold leading-snug text-[#1A1D3D]">
                        {t.exam_name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#5F6368]">
                        {(() => {
                          const catObj = categoryById.get(t.category_id);
                          return catObj ? formatCategoryLabel(catObj) : t.category_name;
                        })()} · {t.total_marks} marks
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        t.meta.status === 'published'
                          ? 'bg-[#ECFDF3] text-[#15803D]'
                          : 'bg-[#FFF7ED] text-[#C2410C]'
                      }`}
                    >
                      {t.meta.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 font-semibold text-[#2563EB] tabular-nums">
                      v{t.meta.version}
                    </span>
                    {t.meta.is_paid ? (
                      <span className="rounded bg-[#FDF2FA] px-1.5 py-0.5 font-semibold text-[#8A1C7C] tabular-nums">
                        Paid · ₹{t.meta.price_inr ?? 1}
                      </span>
                    ) : (
                      <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 font-semibold text-[#15803D]">
                        Free
                      </span>
                    )}
                    <span className="text-[#5F6368] tabular-nums">
                      {t.question_count} Qs · {t.duration_minutes}m · {t.attempt_count} att.
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <button type="button" className="small-outline" onClick={() => openEditBuilder(t)}>
                      Configure
                    </button>
                    <button type="button" className="small-outline" onClick={() => void handleOpenPreview(t)}>
                      Preview
                    </button>
                    {t.meta.status !== 'published' ? (
                      <button
                        type="button"
                        className="rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#15803D] cursor-pointer"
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
                          className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] cursor-pointer"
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
                        className="rounded-lg border border-[#FECACA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] cursor-pointer"
                        onClick={() => setConfirmDeleteId(t.exam_id)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Desktop Table */}
        <div className="mt-4 hidden overflow-x-auto sm:block">
          <table className="pe-table">
            <thead>
              <tr>
                <th className="w-8">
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
                <tr><td colSpan={9} className="p-6 text-center">Loading test series…</td></tr>
              ) : visibleTests.length === 0 ? (
                <tr><td colSpan={9} className="p-6 text-center">No test series match this filter.</td></tr>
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
                      <small>
                        {(() => {
                          const catObj = categoryById.get(t.category_id);
                          return catObj ? formatCategoryLabel(catObj) : t.category_name;
                        })()} · {t.total_marks} marks
                      </small>
                    </td>
                    <td>{t.question_count}</td>
                    <td>{t.duration_minutes} min</td>
                    <td>
                      {t.meta.is_paid ? (
                        <span className="tag border border-[#F3D1EC] bg-[#FDF2FA] text-[#8A1C7C]">
                          Paid · ₹{t.meta.price_inr ?? 1}
                        </span>
                      ) : (
                        <span className="tag border border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]">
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
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" className="small-outline" onClick={() => openEditBuilder(t)}>
                          Configure
                        </button>
                        <button type="button" className="small-outline" onClick={() => void handleOpenPreview(t)}>
                          Preview
                        </button>
                        {t.meta.status !== 'published' ? (
                          <button
                            type="button"
                            className="small-outline text-[#15803D] border-[#BBF7D0]"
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
                              className="small-outline text-[#B91C1C] border-[#FECACA] bg-[#FEF2F2]"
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
                            className="small-outline text-[#B91C1C] border-[#FECACA]"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-2.5 sm:p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveBuilder}
            className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl shadow-xl p-4 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  {editingTest ? `Configure Test Series (v${editingTest.meta.version})` : 'Create Test Series'}
                </h2>
                {editingTest && editingTest.attempt_count > 0 && (
                  <p className="text-xs text-amber-700 mt-0.5">
                    This test already has {editingTest.attempt_count} attempt(s). Saving changes automatically freezes version v{editingTest.meta.version + 1} so prior attempts stay consistent.
                  </p>
                )}
              </div>
              <button type="button" className="outline-btn shrink-0" onClick={() => setBuilderOpen(false)}>Close</button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              <div className="block text-xs font-semibold text-slate-700">
                <span>Folder / Category</span>
                <AdminFolderPicker
                  categories={categories}
                  value={categoryId}
                  onChange={setCategoryId}
                  countsByCategoryId={testCountsByCategoryId}
                  className="mt-1"
                  ariaLabel="Test series folder"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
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
                  <label className="col-span-2 flex items-center gap-2 pt-1 text-xs font-medium text-slate-700 cursor-pointer sm:col-span-1 sm:pt-5">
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
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <strong className="text-xs text-slate-800">
                  Select Approved Questions ({selectedQIds.size} selected)
                </strong>
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                  <select
                    value={pickerTopicFilter}
                    onChange={(e) => setPickerTopicFilter(e.target.value)}
                    className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs bg-white sm:w-auto sm:py-1"
                  >
                    <option value="">All topics</option>
                    {uniqueTopics.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <select
                    value={pickerDiffFilter}
                    onChange={(e) => setPickerDiffFilter(e.target.value)}
                    className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs bg-white sm:w-auto sm:py-1"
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
                    className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs bg-white sm:w-14 sm:py-1"
                  />
                  <button type="button" className="small-outline w-full sm:w-auto" onClick={handleRandomSelect}>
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
                        className="mt-0.5 shrink-0"
                      />
                      <span className="min-w-0 flex-1 text-slate-700">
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

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button type="button" className="outline-btn w-full sm:w-auto" onClick={() => setBuilderOpen(false)}>Cancel</button>
              <button type="submit" className="primary w-full sm:w-auto" disabled={saving}>
                {saving ? 'Saving…' : publishNow ? 'Validate & Publish Test' : 'Save Draft'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Safe Student Preview Modal (Zero Answer Keys Leaked) */}
      {previewData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-2.5 sm:p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl p-4 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 break-words">Student Preview — {previewData.examName}</h2>
                <p className="text-xs text-slate-500">
                  {previewData.questions.length} questions · {previewData.duration} min · Answer keys stripped for preview safety
                </p>
              </div>
              <button type="button" className="outline-btn shrink-0" onClick={() => setPreviewData(null)}>Close</button>
            </div>

            {previewData.questions.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No questions assigned to this test yet.</p>
            ) : (
              <div className="space-y-3">
                {previewData.questions.map((q) => (
                  <div key={q.question_id} className="rounded-lg border border-slate-200 p-3.5 sm:p-4 bg-slate-50/50">
                    <div className="text-xs text-slate-400 mb-1">
                      Question {q.question_number} · {q.topic} · {q.difficulty}
                    </div>
                    <p className="text-sm font-semibold text-slate-900 mb-2.5">{q.question_text}</p>
                    <div className="grid grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-2">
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
