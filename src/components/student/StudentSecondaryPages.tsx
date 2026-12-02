import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  Mail,
  Play,
  Save,
  Search,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { studentApi } from '../../lib/studentApi.ts';
import type { AttemptHistoryItem, AttemptReviewPayload, Profile } from '../../types/database.ts';
import type {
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
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8d859c]" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search subjects or topics…"
              aria-label="Search practice subjects and topics"
              className="w-full rounded-xl border border-[#e8e3ef] bg-white py-2.5 pl-9 pr-3 text-sm text-[#181326] outline-none focus:border-[#6d28d9]"
            />
          </div>
        }
      />

      {data && data.recent_topics.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e8e3ef] bg-white px-4 py-3">
          <span className="text-xs font-bold text-[#6b6479]">Recently practiced:</span>
          {data.recent_topics.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onNavigate(`/student/tests?search=${encodeURIComponent(cat)}`)}
              className="rounded-lg bg-[#f3e8ff] px-3 py-1 text-xs font-semibold text-[#6d28d9] hover:bg-[#e9d5ff]"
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
                className="rounded-xl bg-[#6d28d9] px-4 py-2 text-xs font-bold text-white"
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
              <h2 className="mb-4 text-lg font-extrabold text-[#181326]">Core PE Subjects</h2>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {data.subjects.map((sub) => (
                  <SubjectCard
                    key={sub.subject_id}
                    subject={sub}
                    onSelectSubject={(s) =>
                      onNavigate(`/student/tests?search=${encodeURIComponent(s.name.split(' ')[0])}`)
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {data.topics.length > 0 && (
            <section className="rounded-[20px] border border-[#e8e3ef] bg-white p-6 shadow-[0_8px_28px_rgba(36,20,65,0.05)]">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-extrabold text-[#181326]">Topic-Wise Question Bank</h2>
                  <p className="text-xs text-[#6b6479]">
                    Approved question counts per topic. Select any topic to jump into matching tests.
                  </p>
                </div>
                <StatusBadge tone="purple">{data.topics.length} active topics</StatusBadge>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.topics.map((topic) => (
                  <div
                    key={topic.topic_id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] p-4 transition hover:border-[#cdb8f6] hover:bg-white"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#6d28d9]">
                        {topic.subject_name}
                      </div>
                      <div className="truncate text-sm font-bold text-[#181326]">
                        {topic.topic_name}
                      </div>
                      <div className="mt-1 text-xs text-[#6b6479] tabular-nums">
                        {topic.question_count} approved questions
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(`/student/tests?search=${encodeURIComponent(topic.topic_name)}`)
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#6d28d9] px-3 py-2 text-xs font-bold text-white hover:bg-[#5b21b6]"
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
    setLoading(true);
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
    void loadResults();
  }, [loadResults, activeReview?.attempt.attempt_id]);

  // Detailed post-submission analysis view (Phase 5/6 review shell + Gemini explanations)
  if (activeReview || loadingReview) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onClearReview}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6d28d9] hover:text-[#5b21b6]"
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
          onExploreTests={() => onNavigate('/student/tests')}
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
            onClick={() => onNavigate('/student/tests')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#6d28d9] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#5b21b6]"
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
              onClick={() => onNavigate('/student/tests')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#6d28d9] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#5b21b6]"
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
              className="flex flex-col justify-between gap-4 rounded-[18px] border border-[#e8e3ef] bg-white p-5 shadow-[0_8px_28px_rgba(36,20,65,0.04)] sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={att.status === 'submitted' ? 'success' : 'warning'}>
                    {att.status === 'submitted' ? 'Completed' : 'In Progress'}
                  </StatusBadge>
                  <span className="text-xs font-semibold text-[#6b6479]">{att.category_name}</span>
                </div>
                <h3 className="mt-2 text-base font-extrabold text-[#181326]">{att.exam_name}</h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-[#6b6479]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {new Date(att.submitted_at || att.started_at).toLocaleString()}
                  </span>
                  {att.status === 'submitted' && att.correct_count !== null && (
                    <span className="tabular-nums">
                      Correct: <strong className="text-[#15803d]">{att.correct_count}</strong> · Wrong:{' '}
                      <strong className="text-[#b91c1c]">{att.incorrect_count ?? 0}</strong> · Skipped:{' '}
                      <strong>{att.unanswered_count ?? 0}</strong>
                    </span>
                  )}
                </div>
                {att.review_policy_note && !att.review_allowed && (
                  <p className="mt-1.5 text-xs font-medium text-[#b45309]">{att.review_policy_note}</p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-4">
                {att.status === 'submitted' && att.score !== null && (
                  <div className="text-right">
                    <div className="flex items-center justify-end gap-1 text-lg font-extrabold text-[#181326] tabular-nums">
                      <Award className="h-4 w-4 text-[#6d28d9]" />
                      {att.score}/{att.total_marks}
                    </div>
                    {att.percentage !== null && (
                      <div className="text-xs font-bold text-[#6d28d9] tabular-nums">
                        {att.percentage}% score
                      </div>
                    )}
                  </div>
                )}

                {att.status === 'in_progress' ? (
                  <button
                    type="button"
                    onClick={() => onResumeAttempt(att.attempt_id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#6d28d9] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#5b21b6]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Resume Exam
                  </button>
                ) : att.review_allowed ? (
                  <button
                    type="button"
                    onClick={() => onSelectAttemptReview(att.attempt_id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8c8f5] bg-[#f3e8ff] px-4 py-2.5 text-xs font-bold text-[#6d28d9] hover:bg-[#e9d5ff]"
                  >
                    Review Solutions
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <span className="rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] px-3.5 py-2 text-xs font-semibold text-[#8d859c]">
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
}: {
  onUserUpdated: (user: Profile) => void;
  onSignOut: () => void;
  onNotify: (msg: string) => void;
}) {
  const [data, setData] = useState<StudentProfilePayload | null>(null);
  const [fullName, setFullName] = useState('');
  const [targetExam, setTargetExam] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await studentApi.getProfile();
      setData(payload);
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
          <div className="rounded-[20px] border border-[#e8e3ef] bg-white p-6 text-center shadow-[0_8px_28px_rgba(36,20,65,0.05)]">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6d28d9] to-[#db2777] text-2xl font-extrabold text-white shadow-md">
              {getInitials(data.user.full_name)}
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-[#181326]">{data.user.full_name}</h2>
            <p className="mt-0.5 text-xs text-[#6b6479]">{data.user.email}</p>

            <div className="mt-3 flex justify-center">
              <StatusBadge tone="purple">
                <UserIcon className="h-3 w-3" />
                {data.user.role === 'admin' ? 'Administrator' : 'Student Account'}
              </StatusBadge>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#f0ecf7] pt-5">
              <div className="rounded-xl bg-[#f8f7fc] p-3">
                <div className="text-[11px] text-[#6b6479]">Attempted</div>
                <div className="mt-0.5 text-lg font-extrabold text-[#181326] tabular-nums">
                  {data.stats.tests_attempted}
                </div>
              </div>
              <div className="rounded-xl bg-[#f8f7fc] p-3">
                <div className="text-[11px] text-[#6b6479]">Completed</div>
                <div className="mt-0.5 text-lg font-extrabold text-[#15803d] tabular-nums">
                  {data.stats.completed_tests}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-2.5 text-xs font-bold text-[#b91c1c] hover:bg-[#fee2e2]"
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
            className="rounded-[20px] border border-[#e8e3ef] bg-white p-6 shadow-[0_8px_28px_rgba(36,20,65,0.05)]"
          >
            <h2 className="text-base font-extrabold text-[#181326]">Personal Information</h2>
            <p className="mt-1 text-xs text-[#6b6479]">
              Your email address is managed by authentication and remains read-only.
            </p>

            {savedNotice && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#bbf7d0] bg-[#ecfdf3] px-3.5 py-2.5 text-xs font-semibold text-[#15803d]">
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
                  className="w-full rounded-xl border border-[#e8e3ef] bg-white px-3.5 py-2.5 text-sm text-[#181326] outline-none focus:border-[#6d28d9]"
                />
              </AuthFormField>

              <AuthFormField id="profile-email" label="Email Address (Read-Only)">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8d859c]" />
                  <input
                    id="profile-email"
                    type="email"
                    value={data.user.email}
                    disabled
                    className="w-full rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] py-2.5 pl-9 pr-3 text-sm text-[#6b6479]"
                  />
                </div>
              </AuthFormField>

              <div className="sm:col-span-2">
                <AuthFormField id="profile-target" label="Target Exam / Preparation Category">
                  <select
                    id="profile-target"
                    value={targetExam}
                    onChange={(e) => setTargetExam(e.target.value)}
                    className="w-full rounded-xl border border-[#e8e3ef] bg-white px-3.5 py-2.5 text-sm text-[#181326] outline-none focus:border-[#6d28d9]"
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
                className="inline-flex items-center gap-2 rounded-xl bg-[#6d28d9] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#5b21b6]"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving changes…' : 'Save Changes'}
              </button>
            </div>
          </form>

          {/* Security & Password Recovery */}
          <div className="rounded-[20px] border border-[#e8e3ef] bg-white p-6 shadow-[0_8px_28px_rgba(36,20,65,0.05)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-extrabold text-[#181326]">
                  <ShieldCheck className="h-4 w-4 text-[#6d28d9]" />
                  Password &amp; Account Security
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#6b6479]">
                  Need to update your password? We can send a secure password recovery link directly to{' '}
                  <strong>{data.user.email}</strong>.
                </p>
              </div>
              <button
                type="button"
                disabled={sendingReset}
                onClick={() => void handleSendPasswordRecovery()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#d8c8f5] bg-[#f3e8ff] px-4 py-2.5 text-xs font-bold text-[#6d28d9] hover:bg-[#e9d5ff]"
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
