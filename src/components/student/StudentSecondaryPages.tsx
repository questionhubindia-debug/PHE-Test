import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Gift,
  KeyRound,
  LogOut,
  Mail,
  Play,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { studentApi } from '../../lib/studentApi.ts';
import type { AttemptHistoryItem, AttemptReviewPayload, Profile } from '../../types/database.ts';
import type {
  StudentEntitlementsPayload,
  StudentPracticePayload,
  StudentProfilePayload,
  StudentResultsPayload,
} from '../../types/student.ts';
import { PeResultsView } from '../PeResultsView.tsx';
import {
  AuthFormField,
  EmptyState,
  ErrorState,
  getInitials,
  LoadingSkeleton,
  PageHeading,
  StatusBadge,
  SubjectCard,
} from './StudentUiKit.tsx';

/* ============================================================================
 * 1. PRACTICE QUESTIONS LANDING (/student/practice)
 * ============================================================================ */

export function StudentPracticePage({
  initialSearch = '',
  onNavigate,
}: {
  initialSearch?: string;
  onNavigate: (path: string) => void;
}) {
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debounced, setDebounced] = useState(initialSearch);
  const [data, setData] = useState<StudentPracticePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(searchInput.trim()), 250);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const loadPractice = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await studentApi.getPractice(debounced);
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load practice subjects.');
    } finally {
      setLoading(false);
    }
  }, [debounced]);

  useEffect(() => {
    void loadPractice();
  }, [loadPractice]);

  return (
    <div className="space-y-7">
      <PageHeading
        eyebrow="Subject & Topic Preparation"
        title="Practice Questions"
        description="Explore active Physical Education subjects and topics backed by approved questions from the live bank."
        action={
          <div className="relative w-full sm:w-[270px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search subjects or topics…"
              aria-label="Search practice subjects and topics"
              className="w-full rounded-full border border-[#E5E7EB] bg-white py-2 pl-9 pr-3.5 text-sm text-[#111318] outline-none focus:border-[#2563EB]"
            />
          </div>
        }
      />

      {data && data.recent_topics.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5E7EB] bg-white px-4 py-3">
          <span className="text-xs font-medium text-[#5F6368]">Recently practiced:</span>
          {data.recent_topics.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onNavigate(`/mock-tests?search=${encodeURIComponent(cat)}`)}
              className="rounded-full border border-[#E5E7EB] bg-[#F4F5F7] px-3 py-1 text-xs font-medium text-[#111318] hover:bg-[#EAECEF]"
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton cards={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadPractice()} />
      ) : !data || (data.subjects.length === 0 && data.topics.length === 0) ? (
        <EmptyState
          title="No matching subjects or topics"
          description="Try searching with a broader Physical Education keyword such as Anatomy, Biomechanics, or Training."
          action={
            searchInput ? (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="rounded-full bg-[#111318] px-4 py-2 text-xs font-medium text-white hover:bg-[#272A33]"
              >
                Clear Search
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          {data.subjects.length > 0 && (
            <section>
              <h2 className="mb-4 text-lg font-medium tracking-[-0.02em] text-[#111318]">Core PE Subjects</h2>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {data.subjects.map((sub) => (
                  <SubjectCard
                    key={sub.subject_id}
                    subject={sub}
                    onSelectSubject={(s) =>
                      onNavigate(`/mock-tests?search=${encodeURIComponent(s.name.split(' ')[0])}`)
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {data.topics.length > 0 && (
            <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-medium tracking-[-0.02em] text-[#111318]">Topic-Wise Question Bank</h2>
                  <p className="text-xs text-[#5F6368]">
                    Approved question counts per topic. Select any topic to jump into matching tests.
                  </p>
                </div>
                <span className="text-xs font-medium text-[#5F6368] tabular-nums">
                  {data.topics.length} active topics
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.topics.map((topic) => (
                  <div
                    key={topic.topic_id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4 transition hover:border-[#CBD5E1] hover:bg-white"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#2563EB]">
                        {topic.subject_name}
                      </div>
                      <div className="truncate text-sm font-semibold text-[#111318]">
                        {topic.topic_name}
                      </div>
                      <div className="mt-1 text-xs text-[#5F6368] tabular-nums">
                        {topic.question_count} approved questions
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(`/mock-tests?search=${encodeURIComponent(topic.topic_name)}`)
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#8A1C7C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#6E1463]"
                    >
                      Practice
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. RESULTS OVERVIEW & DETAILED SOLUTION REVIEW (/student/results)
 * ============================================================================ */

export function StudentResultsPage({
  user,
  activeReview,
  loadingReview,
  attemptsForReview,
  onSelectAttemptReview,
  onClearReview,
  onResumeAttempt,
  onNavigate,
  onNotify,
}: {
  user: Profile;
  activeReview: AttemptReviewPayload | null;
  loadingReview: boolean;
  attemptsForReview: AttemptHistoryItem[];
  onSelectAttemptReview: (attemptId: string) => void;
  onClearReview: () => void;
  onResumeAttempt: (attemptId: string) => void;
  onNavigate: (path: string) => void;
  onNotify: (msg: string) => void;
}) {
  const [data, setData] = useState<StudentResultsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadResults = useCallback(async () => {
    setError(null);
    try {
      const payload = await studentApi.getResults();
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your results.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeReview || loadingReview) return;
    void loadResults();
  }, [loadResults, activeReview, loadingReview]);

  // Detailed post-submission analysis view
  if (activeReview || loadingReview) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onClearReview}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to All Attempts
        </button>
        <PeResultsView
          user={user}
          attempts={attemptsForReview}
          review={activeReview}
          loading={loadingReview}
          onSelectAttempt={onSelectAttemptReview}
          onExploreTests={() => onNavigate('/mock-tests')}
          onRequireAuth={() => onNavigate('/login')}
          onNotify={onNotify}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeading
        eyebrow="Server-Verified Reports"
        title="My Results"
        description="View finalized scores from your submitted tests and unlock answer keys when permitted."
        action={
          <button
            type="button"
            onClick={() => onNavigate('/mock-tests')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463]"
          >
            Attempt New Test
            <ArrowRight className="h-4 w-4" />
          </button>
        }
      />

      {loading ? (
        <LoadingSkeleton cards={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadResults()} />
      ) : !data || data.attempts.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="No completed tests yet"
          description="Complete and submit a published Physical Education mock test to see your finalized score, accuracy, and solutions here."
          action={
            <button
              type="button"
              onClick={() => onNavigate('/mock-tests')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#8A1C7C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#6E1463]"
            >
              Explore Test Series
              <ArrowRight className="h-4 w-4" />
            </button>
          }
        />
      ) : (
        <div className="space-y-3.5">
          {data.attempts.map((att) => (
            <div
              key={att.attempt_id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={att.status === 'submitted' ? 'success' : 'warning'}>
                    {att.status === 'submitted' ? 'Completed' : 'In Progress'}
                  </StatusBadge>
                  <span className="text-xs font-medium text-[#5F6368]">{att.category_name}</span>
                </div>
                <h3 className="mt-2 text-base font-semibold text-[#111318]">{att.exam_name}</h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-[#5F6368]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {new Date(att.submitted_at || att.started_at).toLocaleString()}
                  </span>
                  {att.status === 'submitted' && att.correct_count !== null && (
                    <span className="tabular-nums">
                      Correct: <strong className="text-[#15803D]">{att.correct_count}</strong> · Wrong:{' '}
                      <strong className="text-[#B91C1C]">{att.incorrect_count ?? 0}</strong> · Skipped:{' '}
                      <strong className="text-[#111318]">{att.unanswered_count ?? 0}</strong>
                    </span>
                  )}
                </div>
                {att.review_policy_note && !att.review_allowed && (
                  <p className="mt-1.5 text-xs font-medium text-[#B45309]">{att.review_policy_note}</p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-4">
                {att.status === 'submitted' && att.score !== null && (
                  <div className="text-right">
                    <div className="flex items-center justify-end gap-1 text-lg font-semibold text-[#111318] tabular-nums">
                      <Award className="h-4 w-4 text-[#2563EB]" />
                      {att.score}/{att.total_marks}
                    </div>
                    {att.percentage !== null && (
                      <div className="text-xs font-semibold text-[#2563EB] tabular-nums">
                        {att.percentage}% score
                      </div>
                    )}
                  </div>
                )}

                {att.status === 'in_progress' ? (
                  <button
                    type="button"
                    onClick={() => onResumeAttempt(att.attempt_id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Resume Exam
                  </button>
                ) : att.review_allowed ? (
                  <button
                    type="button"
                    onMouseEnter={() => void api.getAttemptReview(att.attempt_id).catch(() => {})}
                    onFocus={() => void api.getAttemptReview(att.attempt_id).catch(() => {})}
                    onClick={() => onSelectAttemptReview(att.attempt_id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#F3D1EC] bg-[#FDF2FA] px-4 py-2 text-xs font-semibold text-[#8A1C7C] hover:bg-[#8A1C7C] hover:text-white"
                  >
                    Review Solutions
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <span className="rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 py-2 text-xs font-medium text-[#6B7280]">
                    Review Locked
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. PROFILE & SETTINGS (/student/profile)
 * ============================================================================ */

export function StudentProfilePage({
  onUserUpdated,
  onSignOut,
  onNotify,
  onNavigate,
}: {
  onUserUpdated: (user: Profile) => void;
  onSignOut: () => void;
  onNotify: (msg: string) => void;
  onNavigate?: (path: string) => void;
}) {
  const [data, setData] = useState<StudentProfilePayload | null>(null);
  const [entitlementsData, setEntitlementsData] = useState<StudentEntitlementsPayload | null>(null);
  const [fullName, setFullName] = useState('');
  const [targetExam, setTargetExam] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedRefField, setCopiedRefField] = useState<'code' | 'link' | null>(null);

  function copyReferralItem(val: string, field: 'code' | 'link') {
    void navigator.clipboard?.writeText(val);
    setCopiedRefField(field);
    onNotify(field === 'code' ? 'Referral ID copied' : 'Referral invite link copied');
    window.setTimeout(() => setCopiedRefField(null), 2200);
  }

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [payload, ents] = await Promise.all([
        studentApi.getProfile(),
        studentApi.getEntitlements().catch(() => null),
      ]);
      setData(payload);
      setEntitlementsData(ents);
      setFullName(payload.user.full_name);
      setTargetExam(payload.target_exam || payload.available_target_exams[0] || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSavedNotice(null);
    const trimmed = fullName.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      onNotify('Full name must be between 2 and 80 characters.');
      return;
    }
    setSaving(true);
    try {
      const res = await studentApi.updateProfile({
        full_name: trimmed,
        target_exam: targetExam,
      });
      onUserUpdated(res.user);
      setData((prev) => (prev ? { ...prev, user: res.user, target_exam: res.target_exam } : prev));
      setSavedNotice('Profile settings updated successfully.');
      onNotify('Profile updated');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSendPasswordRecovery() {
    if (!data?.user.email || sendingReset) return;
    setSendingReset(true);
    try {
      const res = await studentApi.forgotPassword(data.user.email);
      onNotify(res.message);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to send recovery email.');
    } finally {
      setSendingReset(false);
    }
  }

  if (loading) {
    return <LoadingSkeleton cards={2} />;
  }

  if (error || !data) {
    return <ErrorState message={error || 'Unable to load profile.'} onRetry={() => void loadProfile()} />;
  }

  return (
    <div className="space-y-6">
      <PageHeading
        eyebrow="Account Settings"
        title="My Profile"
        description="Manage your student display name, target Physical Education exam category, and security preferences."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Profile Overview */}
        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#8A1C7C] to-[#1A1D3D] text-2xl font-bold text-white">
              {getInitials(data.user.full_name)}
            </div>
            <h2 className="mt-4 text-lg font-semibold text-[#111318]">{data.user.full_name}</h2>
            <p className="mt-0.5 text-xs text-[#5F6368]">{data.user.email}</p>

            <div className="mt-3 flex justify-center">
              <StatusBadge tone="purple">
                <UserIcon className="h-3 w-3" />
                {data.user.role === 'admin' ? 'Administrator' : 'Student Account'}
              </StatusBadge>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#EAECEF] pt-5">
              <div className="rounded-xl bg-[#F8F9FA] p-3">
                <div className="text-[11px] text-[#5F6368]">Attempted</div>
                <div className="mt-0.5 text-lg font-semibold text-[#111318] tabular-nums">
                  {data.stats.tests_attempted}
                </div>
              </div>
              <div className="rounded-xl bg-[#F8F9FA] p-3">
                <div className="text-[11px] text-[#5F6368]">Completed</div>
                <div className="mt-0.5 text-lg font-semibold text-[#15803D] tabular-nums">
                  {data.stats.completed_tests}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEE2E2]"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Editable Settings */}
        <div className="space-y-6 lg:col-span-8">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="rounded-2xl border border-[#E5E7EB] bg-white p-6"
          >
            <h2 className="text-base font-semibold text-[#111318]">Personal Information</h2>
            <p className="mt-1 text-xs text-[#5F6368]">
              Your email address is managed by authentication and remains read-only.
            </p>

            {savedNotice && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#15803D]">
                <CheckCircle2 className="h-4 w-4" />
                {savedNotice}
              </div>
            )}

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <AuthFormField id="profile-name" label="Full Name">
                <input
                  id="profile-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111318] outline-none focus:border-[#2563EB]"
                />
              </AuthFormField>

              <AuthFormField id="profile-email" label="Email Address (Read-Only)">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                  <input
                    id="profile-email"
                    type="email"
                    value={data.user.email}
                    disabled
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] py-2.5 pl-9 pr-3 text-sm text-[#5F6368]"
                  />
                </div>
              </AuthFormField>

              <div className="sm:col-span-2">
                <AuthFormField id="profile-target" label="Target Exam / Preparation Category">
                  <select
                    id="profile-target"
                    value={targetExam}
                    onChange={(e) => setTargetExam(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111318] outline-none focus:border-[#2563EB]"
                  >
                    {data.available_target_exams.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </AuthFormField>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-[#8A1C7C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#6E1463]"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving changes…' : 'Save Changes'}
              </button>
            </div>
          </form>

          {/* My Permanent Referral ID & Wallet Card */}
          {data.referral && (
            <div className="rounded-2xl border border-[#F3D1EC] bg-gradient-to-r from-[#FDF2FA] via-white to-[#F7F8FC] p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-[#111318]">
                    <Gift className="h-4 w-4 text-[#8A1C7C]" />
                    My Permanent Referral ID
                  </h2>
                  <p className="mt-1 text-xs text-[#5F6368]">
                    Share this unique Referral ID with friends. Every coin equals ₹1 toward mock test or batch passes.
                  </p>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/refer')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#8A1C7C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open Refer &amp; Earn
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#E5B8DE] bg-white p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                    Your Referral ID
                  </div>
                  <div className="mt-1 font-mono text-lg font-extrabold tracking-[0.12em] text-[#8A1C7C]">
                    {data.referral.referral_code}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                    Coin Balance
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-lg font-bold text-[#1A1D3D] tabular-nums">
                    <Coins className="h-4 w-4 text-[#8A1C7C]" />
                    {data.referral.coin_balance} Coins
                    <span className="text-xs font-medium text-[#15803D]">(₹{data.referral.coin_balance})</span>
                  </div>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                    Friends Invited
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#1A1D3D] tabular-nums">
                    {data.referral.total_referred}{' '}
                    <span className="text-xs font-medium text-[#5F6368]">
                      ({data.referral.subscribed_referred} upgraded)
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <div className="text-xs text-[#5F6368] truncate max-w-md">
                  Invite Link: <span className="font-mono text-[#1A1D3D]">{data.referral.share_url}</span>
                  {data.referral.referred_by_code && (
                    <span className="ml-2 text-[#15803D]">
                      · Joined via {data.referral.referred_by_code}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyReferralItem(data.referral!.referral_code, 'code')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5B8DE] bg-white px-3 py-1.5 text-xs font-semibold text-[#8A1C7C] hover:bg-[#FDF2FA] cursor-pointer"
                  >
                    {copiedRefField === 'code' ? (
                      <Check className="h-3.5 w-3.5 text-[#15803D]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedRefField === 'code' ? 'Copied ID' : 'Copy ID'}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyReferralItem(data.referral!.share_url, 'link')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer"
                  >
                    {copiedRefField === 'link' ? (
                      <Check className="h-3.5 w-3.5 text-[#15803D]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedRefField === 'link' ? 'Copied Link' : 'Copy Link'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Premium Unlocks & Purchases */}
          {entitlementsData && (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-[#111318]">
                    <Sparkles className="h-4 w-4 text-[#8A1C7C]" />
                    Unlocked Mock Tests &amp; Passes
                  </h2>
                  <p className="mt-1 text-xs text-[#5F6368]">
                    {entitlementsData.has_all_access_pass
                      ? 'Your All-Access Pass is active — all paid mock tests are unlocked.'
                      : 'Active single-test unlocks, coupon redemptions, and payment receipts.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {entitlementsData.has_all_access_pass && (
                    <StatusBadge tone="success">All-Access Pass Active</StatusBadge>
                  )}
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('/subscriptions')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#F3D1EC] bg-[#FDF2FA] px-3 py-1.5 text-xs font-semibold text-[#8A1C7C] hover:bg-[#8A1C7C] hover:text-white cursor-pointer"
                    >
                      Manage Subscriptions
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {entitlementsData.entitlements.length === 0 ? (
                <p className="rounded-xl bg-[#F8F9FA] p-4 text-xs text-[#5F6368]">
                  No paid mock tests unlocked yet. Open any premium mock test to unlock via coupon code or online payment.
                </p>
              ) : (
                <div className="space-y-2">
                  {entitlementsData.entitlements.map((ent) => (
                    <div
                      key={ent.entitlement_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EAECEF] bg-[#F8F9FA] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#111318]">
                          {ent.scope === 'all_access'
                            ? entitlementsData.pass_config.name
                            : ent.exam_name || ent.exam_id || 'Unlocked Mock Test'}
                        </div>
                        <div className="text-[11px] text-[#5F6368]">
                          Source: {ent.source.replace('_', ' ')}
                          {ent.coupon_code ? ` · Coupon: ${ent.coupon_code}` : ''}
                        </div>
                      </div>
                      <span className="font-medium text-[#15803D] tabular-nums">
                        Unlocked {new Date(ent.granted_at).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Security & Password Recovery */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-[#111318]">
                  <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
                  Password &amp; Account Security
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#5F6368]">
                  Need to update your password? We can send a secure password recovery link directly to{' '}
                  <strong className="text-[#111318]">{data.user.email}</strong>.
                </p>
              </div>
              <button
                type="button"
                disabled={sendingReset}
                onClick={() => void handleSendPasswordRecovery()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-medium text-[#111318] hover:bg-[#F4F5F7]"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {sendingReset ? 'Sending…' : 'Send Reset Link'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
