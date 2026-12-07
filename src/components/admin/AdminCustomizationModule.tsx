import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BookOpen, History, Plus, Save, SlidersHorizontal, X } from 'lucide-react';
import { adminApi } from '../../lib/adminApi.ts';
import type { AdminAuditLog, AdminSubject, AdminTopic, PlatformSettings } from '../../types/admin.ts';

interface AdminCustomizationModuleProps {
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}

export function AdminCustomizationModule({
  onCatalogChanged,
  onNotify,
}: AdminCustomizationModuleProps) {
  const [subTab, setSubTab] = useState<'defaults' | 'taxonomy' | 'audit'>('defaults');
  const [loading, setLoading] = useState(true);

  // Settings form state
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [platformName, setPlatformName] = useState('The Physical Education');
  const [defaultLanguage, setDefaultLanguage] = useState('English & Hindi');
  const [defaultMarks, setDefaultMarks] = useState(3);
  const [defaultNegativeMarks, setDefaultNegativeMarks] = useState(1);
  const [defaultReviewPolicy, setDefaultReviewPolicy] =
    useState<PlatformSettings['default_review_policy']>('after_submit');
  const [defaultPaidPrice, setDefaultPaidPrice] = useState(21);
  const [defaultPaidMrp, setDefaultPaidMrp] = useState(99);
  const [defaultInstructions, setDefaultInstructions] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [announcementBanner, setAnnouncementBanner] = useState('');
  const [targetExams, setTargetExams] = useState<string[]>([]);
  const [newTargetExam, setNewTargetExam] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Taxonomy state
  const [subjects, setSubjects] = useState<AdminSubject[]>([]);
  const [topics, setTopics] = useState<AdminTopic[]>([]);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectDesc, setNewSubjectDesc] = useState('');
  const [addingSubject, setAddingSubject] = useState(false);
  const [newTopicSubjectId, setNewTopicSubjectId] = useState('');
  const [newTopicName, setNewTopicName] = useState('');
  const [addingTopic, setAddingTopic] = useState(false);

  // Audit Log state
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [auditFilter, setAuditFilter] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, taxRes, auditRes] = await Promise.all([
        adminApi.getSettings(),
        adminApi.getSubjectsAndTopics(),
        adminApi.getAuditLogs(),
      ]);
      const s = settingsRes.settings;
      setSettings(s);
      setPlatformName(s.platform_name);
      setDefaultLanguage(s.default_language);
      setDefaultMarks(s.default_marks);
      setDefaultNegativeMarks(s.default_negative_marks);
      setDefaultReviewPolicy(s.default_review_policy);
      setDefaultPaidPrice(s.default_paid_price_inr ?? 21);
      setDefaultPaidMrp(s.default_paid_mrp_inr ?? 99);
      setDefaultInstructions(s.default_instructions);
      setSupportEmail(s.support_email ?? '');
      setAnnouncementBanner(s.announcement_banner ?? '');
      setTargetExams(s.target_exam_options ?? []);

      setSubjects(taxRes.subjects);
      setTopics(taxRes.topics);
      if (!newTopicSubjectId && taxRes.subjects[0]) {
        setNewTopicSubjectId(taxRes.subjects[0].subject_id);
      }

      setAuditLogs(auditRes.logs);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load customization settings.');
    } finally {
      setLoading(false);
    }
  }, [newTopicSubjectId, onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await adminApi.updateSettings({
        platform_name: platformName.trim(),
        default_language: defaultLanguage.trim(),
        default_marks: Number(defaultMarks),
        default_negative_marks: Number(defaultNegativeMarks),
        default_review_policy: defaultReviewPolicy,
        default_paid_price_inr: Number(defaultPaidPrice),
        default_paid_mrp_inr: Number(defaultPaidMrp),
        default_instructions: defaultInstructions.trim(),
        support_email: supportEmail.trim(),
        announcement_banner: announcementBanner.trim(),
        target_exam_options: targetExams,
      });
      setSettings(res.settings);
      onNotify('Platform settings saved');
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save platform settings.');
    } finally {
      setSavingSettings(false);
    }
  }

  function handleAddTargetExam() {
    const clean = newTargetExam.trim();
    if (clean.length < 2) return;
    if (targetExams.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setNewTargetExam('');
      return;
    }
    setTargetExams((prev) => [...prev, clean]);
    setNewTargetExam('');
  }

  async function handleCreateSubject(e: FormEvent) {
    e.preventDefault();
    if (newSubjectName.trim().length < 2) return;
    setAddingSubject(true);
    try {
      await adminApi.createSubject({
        name: newSubjectName.trim(),
        description: newSubjectDesc.trim(),
      });
      setNewSubjectName('');
      setNewSubjectDesc('');
      onNotify('Practice subject added');
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to add subject.');
    } finally {
      setAddingSubject(false);
    }
  }

  async function handleToggleSubjectStatus(subject: AdminSubject) {
    try {
      const nextStatus = subject.status === 'active' ? 'inactive' : 'active';
      await adminApi.updateSubject(subject.subject_id, { status: nextStatus });
      onNotify(`${subject.name} set to ${nextStatus}`);
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update subject.');
    }
  }

  async function handleCreateTopic(e: FormEvent) {
    e.preventDefault();
    if (!newTopicSubjectId || newTopicName.trim().length < 2) return;
    setAddingTopic(true);
    try {
      await adminApi.createTopic({
        subject_id: newTopicSubjectId,
        name: newTopicName.trim(),
      });
      setNewTopicName('');
      onNotify('Practice topic added');
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to add topic.');
    } finally {
      setAddingTopic(false);
    }
  }

  async function handleToggleTopicStatus(topic: AdminTopic) {
    try {
      const nextStatus = topic.status === 'active' ? 'inactive' : 'active';
      await adminApi.updateTopic(topic.topic_id, { status: nextStatus });
      onNotify(`${topic.name} set to ${nextStatus}`);
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update topic.');
    }
  }

  if (loading && !settings) {
    return (
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#5F6368]">
        Loading platform customization settings…
      </div>
    );
  }

  const filteredLogs = auditFilter.trim()
    ? auditLogs.filter((l) => {
        const q = auditFilter.trim().toLowerCase();
        return (
          l.action.toLowerCase().includes(q) ||
          l.actor_email.toLowerCase().includes(q) ||
          l.resource_type.toLowerCase().includes(q)
        );
      })
    : auditLogs;

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      {/* Sub-navigation */}
      <div className="flex w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-lg border border-[#E5E7EB] bg-white p-1 sm:inline-flex sm:w-auto sm:flex-wrap">
        {(
          [
            { id: 'defaults', label: 'Platform & Exam Defaults', icon: SlidersHorizontal },
            { id: 'taxonomy', label: `Subjects & Topics (${subjects.length})`, icon: BookOpen },
            { id: 'audit', label: `Audit Log (${auditLogs.length})`, icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                subTab === tab.id
                  ? 'bg-[#FDF2FA] text-[#8A1C7C]'
                  : 'text-[#5F6368] hover:text-[#1A1D3D]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Platform & Exam Defaults */}
      {subTab === 'defaults' && (
        <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-4 sm:space-y-6">
          <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-[#1A1D3D] sm:text-base">Brand &amp; Default Exam Rules</h2>
              <p className="mt-0.5 text-xs text-[#5F6368]">
                Configure default pricing, marking scheme, language, and instructions applied across new tests and student profiles.
              </p>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              <label className="block text-xs font-semibold text-[#374151]">
                Platform Name
                <input
                  type="text"
                  required
                  value={platformName}
                  onChange={(e) => setPlatformName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#374151]">
                Default Test Language
                <input
                  type="text"
                  value={defaultLanguage}
                  onChange={(e) => setDefaultLanguage(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#374151]">
                Support Email (Optional)
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  placeholder="support@thephysicaleducation.in"
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
              <label className="block text-xs font-semibold text-[#374151]">
                Default Marks / Q
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  max="100"
                  value={defaultMarks}
                  onChange={(e) => setDefaultMarks(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block text-xs font-semibold text-[#374151]">
                Default Negative Marks
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  max="50"
                  value={defaultNegativeMarks}
                  onChange={(e) => setDefaultNegativeMarks(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="col-span-2 block text-xs font-semibold text-[#374151] sm:col-span-1">
                Default Review Policy
                <select
                  value={defaultReviewPolicy}
                  onChange={(e) =>
                    setDefaultReviewPolicy(e.target.value as PlatformSettings['default_review_policy'])
                  }
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs"
                >
                  <option value="after_submit">Immediately after submit</option>
                  <option value="after_window">After exam window closes</option>
                  <option value="never">Disabled</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-[#374151]">
                Default Paid Test Price (₹)
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={defaultPaidPrice}
                  onChange={(e) => setDefaultPaidPrice(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block text-xs font-semibold text-[#374151]">
                Default Paid Test MRP (₹)
                <input
                  type="number"
                  min={1}
                  max={200000}
                  value={defaultPaidMrp}
                  onChange={(e) => setDefaultPaidMrp(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
            </div>

            <label className="block text-xs font-semibold text-[#374151]">
              Announcement Notice (Optional)
              <input
                type="text"
                maxLength={280}
                value={announcementBanner}
                onChange={(e) => setAnnouncementBanner(e.target.value)}
                placeholder="e.g., New KVS & UGC NET PE Batch 2026 live now"
                className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
              />
            </label>

            <label className="block text-xs font-semibold text-[#374151]">
              Default CBT Exam Instructions
              <textarea
                rows={4}
                value={defaultInstructions}
                onChange={(e) => setDefaultInstructions(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
              />
            </label>
          </div>

          {/* Student Target Exam Options */}
          <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1A1D3D]">Student Target Exam Options</h3>
              <p className="mt-0.5 text-xs text-[#5F6368]">
                Customize the exam goals students can pick in their profile to personalize recommended mock tests.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {targetExams.map((opt) => (
                <div
                  key={opt}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F7F8FC] px-3 py-1.5 text-xs font-medium text-[#1A1D3D]"
                >
                  <span className="truncate">{opt}</span>
                  <button
                    type="button"
                    onClick={() => setTargetExams((prev) => prev.filter((item) => item !== opt))}
                    aria-label={`Remove ${opt}`}
                    className="shrink-0 text-[#5F6368] hover:text-[#B91C1C] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={newTargetExam}
                onChange={(e) => setNewTargetExam(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTargetExam();
                  }
                }}
                placeholder="Add target exam option (e.g., UP TGT Physical Education)"
                className="w-full min-w-0 rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C] sm:flex-1"
              />
              <button
                type="button"
                onClick={handleAddTargetExam}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] hover:text-[#8A1C7C] whitespace-nowrap cursor-pointer sm:w-auto"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Option
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="text-xs text-[#5F6368] [overflow-wrap:anywhere]">
              {settings?.updated_by
                ? `Last updated by ${settings.updated_by} on ${new Date(settings.updated_at).toLocaleString()}`
                : 'Changes sync across the entire platform immediately.'}
            </div>
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 whitespace-nowrap cursor-pointer sm:w-auto"
            >
              <Save className="h-3.5 w-3.5" />
              {savingSettings ? 'Saving…' : 'Save Platform Settings'}
            </button>
          </div>
        </form>
      )}

      {/* Tab 2: Practice Subjects & Topics */}
      {subTab === 'taxonomy' && (
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
          {/* Subjects Column */}
          <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1A1D3D]">Practice Subjects ({subjects.length})</h3>
              <p className="mt-0.5 text-xs text-[#5F6368]">
                Subjects displayed in the Practice hub and Question Bank filters.
              </p>
            </div>

            <form onSubmit={(e) => void handleCreateSubject(e)} className="space-y-2.5">
              <input
                type="text"
                required
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                placeholder="New subject name (e.g., Sports Medicine)"
                className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs"
              />
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newSubjectDesc}
                  onChange={(e) => setNewSubjectDesc(e.target.value)}
                  placeholder="Short description"
                  className="w-full min-w-0 rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs sm:flex-1"
                />
                <button
                  type="submit"
                  disabled={addingSubject}
                  className="w-full rounded-lg bg-[#8A1C7C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 whitespace-nowrap cursor-pointer sm:w-auto"
                >
                  Add Subject
                </button>
              </div>
            </form>

            <div className="divide-y divide-[#EAECEF] border-t border-[#EAECEF]">
              {subjects.map((sub) => (
                <div key={sub.subject_id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#1A1D3D]">{sub.name}</div>
                    <div className="mt-0.5 text-[11px] text-[#5F6368]">{sub.description || '—'}</div>
                    <div className="mt-1 text-[11px] text-[#5F6368] tabular-nums">
                      {sub.topic_count ?? 0} topics · {sub.question_count ?? 0} questions
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleSubjectStatus(sub)}
                    className={`shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      sub.status === 'active'
                        ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]'
                        : 'border-[#E5E7EB] bg-[#F7F8FC] text-[#5F6368]'
                    }`}
                  >
                    {sub.status === 'active' ? 'Active' : 'Inactive'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Topics Column */}
          <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1A1D3D]">Practice Topics ({topics.length})</h3>
              <p className="mt-0.5 text-xs text-[#5F6368]">
                Topics map individual questions to their parent subjects.
              </p>
            </div>

            <form onSubmit={(e) => void handleCreateTopic(e)} className="space-y-2.5">
              <select
                value={newTopicSubjectId}
                onChange={(e) => setNewTopicSubjectId(e.target.value)}
                className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs"
              >
                {subjects.map((s) => (
                  <option key={s.subject_id} value={s.subject_id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  required
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.target.value)}
                  placeholder="New topic name (e.g., Sports Injuries)"
                  className="w-full min-w-0 rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs sm:flex-1"
                />
                <button
                  type="submit"
                  disabled={addingTopic}
                  className="w-full rounded-lg bg-[#8A1C7C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 whitespace-nowrap cursor-pointer sm:w-auto"
                >
                  Add Topic
                </button>
              </div>
            </form>

            <div className="divide-y divide-[#EAECEF] border-t border-[#EAECEF] max-h-[420px] overflow-y-auto pr-1">
              {topics.map((topic) => {
                const parent = subjects.find((s) => s.subject_id === topic.subject_id);
                return (
                  <div key={topic.topic_id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-[#1A1D3D]">{topic.name}</div>
                      <div className="truncate text-[11px] text-[#5F6368] tabular-nums">
                        {parent?.name ?? 'Physical Education'} · {topic.question_count ?? 0} questions
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleTopicStatus(topic)}
                      className={`shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                        topic.status === 'active'
                          ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]'
                          : 'border-[#E5E7EB] bg-[#F7F8FC] text-[#5F6368]'
                      }`}
                    >
                      {topic.status === 'active' ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Audit Log */}
      {subTab === 'audit' && (
        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-[#EAECEF] px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 sm:py-4">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#1A1D3D]">Admin Activity Audit Log</h3>
              <p className="text-xs text-[#5F6368]">
                Tracks category, pricing, subscription, test, and settings changes.
              </p>
            </div>
            <input
              type="text"
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
              placeholder="Filter by action or admin email…"
              className="w-full rounded-lg border border-[#D1D5DB] px-3 py-1.5 text-xs outline-none focus:border-[#8A1C7C] sm:w-60"
            />
          </div>

          {/* Mobile Audit Cards */}
          <div className="divide-y divide-[#EAECEF] sm:hidden">
            {filteredLogs.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#5F6368]">
                No audit events recorded yet.
              </div>
            ) : (
              filteredLogs.slice(0, 80).map((log) => (
                <div key={log.audit_id} className="px-4 py-3 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#1A1D3D] break-all">
                      {log.action}
                    </span>
                    <span className="shrink-0 rounded bg-[#F7F8FC] px-1.5 py-0.5 text-[10.5px] font-medium text-[#4B5563]">
                      {log.resource_type}
                    </span>
                  </div>
                  <div className="truncate text-[11px] text-[#4B5563]">
                    {log.actor_email || log.actor_name}
                  </div>
                  <div className="text-[10.5px] tabular-nums text-[#5F6368]">
                    {new Date(log.created_at).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Audit Table */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
                <tr>
                  <th className="px-5 py-3">Action</th>
                  <th className="px-5 py-3">Resource</th>
                  <th className="px-5 py-3">Admin</th>
                  <th className="px-5 py-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECEF]">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-[#5F6368]">
                      No audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.slice(0, 80).map((log) => (
                    <tr key={log.audit_id} className="hover:bg-[#FAFAFC]">
                      <td className="px-5 py-3 font-mono font-semibold text-[#1A1D3D]">{log.action}</td>
                      <td className="px-5 py-3 text-[#4B5563]">{log.resource_type}</td>
                      <td className="px-5 py-3 text-[#4B5563]">{log.actor_email || log.actor_name}</td>
                      <td className="px-5 py-3 text-right tabular-nums text-[#5F6368]">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
