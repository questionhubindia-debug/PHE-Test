import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarClock,
  CheckCircle2,
  Clock,
  Filter,
  HelpCircle,
  Layers,
  Lock,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { applyPageSeo, buildExamCourseJsonLd } from '../../lib/seo.ts';
import { studentApi } from '../../lib/studentApi.ts';
import type { AttemptSessionPayload, Profile } from '../../types/database.ts';
import type { StudentTestDetailPayload, StudentTestsListPayload } from '../../types/student.ts';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeading,
  Pagination,
  StatusBadge,
  TestCard,
} from './StudentUiKit.tsx';

/* ============================================================================
 * 1. TEST SERIES LISTING (/student/tests)
 * ============================================================================ */

export function StudentTestSeriesPage({
  initialSearch = '',
  initialSort = 'latest',
  onNavigate,
}: {
  initialSearch?: string;
  initialSort?: 'latest' | 'popular' | 'duration';
  onNavigate: (path: string) => void;
}) {
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [typeFilter, setTypeFilter] = useState<'all' | 'full_length' | 'topic_wise'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [sort, setSort] = useState<'latest' | 'popular' | 'duration'>(initialSort);
  const [page, setPage] = useState(1);
  const [filtersOpenMobile, setFiltersOpenMobile] = useState(false);

  const [data, setData] = useState<StudentTestsListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadTests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await studentApi.getTests({
        search: debouncedSearch,
        type: typeFilter,
        category: categoryFilter,
        subject: subjectFilter,
        sort,
        page,
        pageSize: 9,
      });
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load published test series.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, typeFilter, categoryFilter, subjectFilter, sort, page]);

  useEffect(() => {
    void loadTests();
  }, [loadTests]);

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    subjectFilter !== 'all';

  function resetFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setSubjectFilter('all');
    setSort('latest');
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <PageHeading
        eyebrow="Published Catalog"
        title="Test Series"
        description="Browse published full-length mock tests and topic-wise Physical Education drills."
      />

      {/* Filter & Search Bar */}
      <div className="rounded-[18px] border border-[#e8e3ef] bg-white p-4 shadow-[0_8px_28px_rgba(36,20,65,0.04)]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Type Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Tests' },
                { id: 'full_length', label: 'Full-Length' },
                { id: 'topic_wise', label: 'Topic-Wise' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTypeFilter(tab.id);
                  setPage(1);
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                  typeFilter === tab.id
                    ? 'bg-[#6d28d9] text-white'
                    : 'bg-[#f4f2f9] text-[#4c455c] hover:bg-[#ece7f6]'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setFiltersOpenMobile((prev) => !prev)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#e8e3ef] px-3 py-2 text-xs font-semibold text-[#181326] lg:hidden"
            >
              <Filter className="h-3.5 w-3.5 text-[#6d28d9]" />
              Filters
            </button>
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:w-[290px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8d859c]" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by test name or topic…"
              aria-label="Search test series"
              className="w-full rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] py-2 pl-9 pr-3 text-sm text-[#181326] outline-none transition focus:border-[#6d28d9] focus:bg-white"
            />
          </div>
        </div>

        {/* Secondary Filters (Collapsible on Mobile) */}
        <div
          className={`mt-3.5 grid gap-3 border-t border-[#f0ecf7] pt-3.5 sm:grid-cols-3 lg:grid-cols-4 ${
            filtersOpenMobile ? 'grid' : 'hidden lg:grid'
          }`}
        >
          <select
            aria-label="Filter by exam category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#e8e3ef] bg-white px-3 py-2 text-xs font-semibold text-[#181326] outline-none focus:border-[#6d28d9]"
          >
            <option value="all">All Categories</option>
            {(data?.categories ?? []).map((cat) => (
              <option key={cat.category_id} value={cat.category_id}>
                {cat.category_name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by subject"
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#e8e3ef] bg-white px-3 py-2 text-xs font-semibold text-[#181326] outline-none focus:border-[#6d28d9]"
          >
            <option value="all">All PE Subjects</option>
            {(data?.subjects ?? []).map((sub) => (
              <option key={sub.subject_id} value={sub.subject_id}>
                {sub.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort tests"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as 'latest' | 'popular' | 'duration');
              setPage(1);
            }}
            className="rounded-xl border border-[#e8e3ef] bg-white px-3 py-2 text-xs font-semibold text-[#181326] outline-none focus:border-[#6d28d9]"
          >
            <option value="latest">Sort: Latest Published</option>
            <option value="popular">Sort: Most Popular</option>
            <option value="duration">Sort: Shortest Duration</option>
          </select>

          <div className="flex items-center justify-between gap-2 sm:col-span-3 lg:col-span-1 lg:justify-end">
            {data && (
              <span className="text-xs font-semibold text-[#6b6479] tabular-nums">
                {data.total} {data.total === 1 ? 'test' : 'tests'} found
              </span>
            )}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-[#e8e3ef] px-2.5 py-1.5 text-xs font-semibold text-[#6d28d9] hover:bg-[#f3e8ff]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <LoadingSkeleton cards={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadTests()} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? 'No matching tests found' : 'No published tests available yet'}
          description={
            hasActiveFilters
              ? 'Try clearing your search term or switching category and subject filters.'
              : 'Published PE mock examinations will appear here once released.'
          }
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl bg-[#6d28d9] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#5b21b6]"
              >
                Reset All Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((test) => (
              <TestCard
                key={test.exam_id}
                test={test}
                onViewTest={(slug) => onNavigate(`/mock-tests/${slug}`)}
              />
            ))}
          </div>
          <Pagination
            page={data.page}
            totalPages={data.total_pages}
            onPageChange={(next) => {
              setPage(next);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. TEST DETAILS (/student/tests/:testId)
 * ============================================================================ */

export function StudentTestDetailPage({
  testId,
  user,
  onNavigate,
  onResumeAttempt,
  onOpenResultReview,
}: {
  testId: string;
  user: Profile | null;
  onNavigate: (path: string) => void;
  onResumeAttempt: (attemptId: string) => void;
  onOpenResultReview: (attemptId: string) => void;
}) {
  const [detail, setDetail] = useState<StudentTestDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await studentApi.getTestDetail(testId);
      setDetail(payload);
      const slug = payload.test.slug || payload.test.exam_id;
      const canonicalPath = `/mock-tests/${slug}`;
      if (window.location.pathname !== canonicalPath) {
        window.history.replaceState({}, '', canonicalPath);
      }
      applyPageSeo({
        title: `${payload.test.exam_name} – The Physical Education`,
        description: `${payload.test.short_description} ${payload.test.question_count} questions, ${payload.test.duration_minutes} minutes, ${payload.test.language}.`.slice(
          0,
          160
        ),
        path: canonicalPath,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Mock Tests', path: '/mock-tests' },
          { name: payload.test.exam_name, path: canonicalPath },
        ],
        extraJsonLd: [
          buildExamCourseJsonLd({
            name: payload.test.exam_name,
            description: payload.test.short_description,
            slug,
            category: payload.test.category_name,
            questionCount: payload.test.question_count,
            durationMinutes: payload.test.duration_minutes,
            language: payload.test.language,
            isFree: payload.test.is_free_mock,
          }),
        ],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This test could not be found.');
    } finally {
      setLoading(false);
    }
  }, [testId, user?.user_id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading) {
    return <LoadingSkeleton cards={2} />;
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onNavigate('/mock-tests')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6d28d9] hover:text-[#5b21b6]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Mock Tests
        </button>
        <ErrorState
          message={error || 'This test is currently unavailable or unpublished.'}
          onRetry={() => void loadDetail()}
        />
      </div>
    );
  }

  const { test, eligibility, eligibility_message } = detail;

  const eligibilityBannerTone =
    eligibility === 'available' || eligibility === 'in_progress'
      ? 'border-[#bbf7d0] bg-[#ecfdf3] text-[#15803d]'
      : eligibility === 'login_required'
        ? 'border-[#e4d4fd] bg-[#f3e8ff] text-[#6d28d9]'
        : eligibility === 'not_yet_available'
          ? 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]'
          : 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]';

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => onNavigate('/mock-tests')}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6d28d9] hover:text-[#5b21b6]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Mock Tests
      </button>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Details */}
        <div className="space-y-6 lg:col-span-8">
          <div className="rounded-[20px] border border-[#e8e3ef] bg-white p-6 shadow-[0_8px_28px_rgba(36,20,65,0.05)] sm:p-7">
            <div className="flex flex-wrap items-center gap-2">
              {test.is_free_mock && <StatusBadge tone="success">Free Mock Test</StatusBadge>}
              <StatusBadge tone={test.test_type === 'full_length' ? 'purple' : 'magenta'}>
                {test.test_type === 'full_length' ? 'Full-Length Mock' : 'Topic-Wise Test'}
              </StatusBadge>
              <StatusBadge tone="neutral">{test.category_name}</StatusBadge>
              <StatusBadge tone="neutral">{test.language}</StatusBadge>
            </div>

            <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-[#181326] sm:text-3xl">
              {test.exam_name}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#6b6479]">{test.short_description}</p>

            {/* Key Specs */}
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-[#6b6479]">
                  <HelpCircle className="h-3.5 w-3.5 text-[#6d28d9]" />
                  Questions
                </div>
                <div className="mt-1 text-xl font-extrabold tabular-nums text-[#181326]">
                  {test.question_count}
                </div>
              </div>
              <div className="rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-[#6b6479]">
                  <Clock className="h-3.5 w-3.5 text-[#db2777]" />
                  Duration
                </div>
                <div className="mt-1 text-xl font-extrabold tabular-nums text-[#181326]">
                  {test.duration_minutes}m
                </div>
              </div>
              <div className="rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-[#6b6479]">
                  <Award className="h-3.5 w-3.5 text-[#6d28d9]" />
                  Total Marks
                </div>
                <div className="mt-1 text-xl font-extrabold tabular-nums text-[#181326]">
                  {test.total_marks}
                </div>
              </div>
              <div className="rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-[#6b6479]">
                  <Layers className="h-3.5 w-3.5 text-[#db2777]" />
                  Sections
                </div>
                <div className="mt-1 text-xl font-extrabold tabular-nums text-[#181326]">
                  {test.section_count}
                </div>
              </div>
            </div>

            {/* Marking Scheme & Sections */}
            <div className="mt-6 grid gap-5 border-t border-[#f0ecf7] pt-6 sm:grid-cols-2">
              <div>
                <h2 className="text-sm font-bold text-[#181326]">Marking Scheme</h2>
                <ul className="mt-3 space-y-2 text-xs text-[#4c455c]">
                  <li className="flex justify-between rounded-lg bg-[#f8f7fc] px-3 py-2">
                    <span>Correct Answer</span>
                    <strong className="text-[#15803d] tabular-nums">+{test.default_marks} mark(s)</strong>
                  </li>
                  <li className="flex justify-between rounded-lg bg-[#f8f7fc] px-3 py-2">
                    <span>Incorrect Answer</span>
                    <strong className="text-[#b91c1c] tabular-nums">-{test.negative_marks} mark(s)</strong>
                  </li>
                  <li className="flex justify-between rounded-lg bg-[#f8f7fc] px-3 py-2">
                    <span>Unanswered</span>
                    <strong className="tabular-nums">{test.unanswered_score} mark(s)</strong>
                  </li>
                </ul>
              </div>

              <div>
                <h2 className="text-sm font-bold text-[#181326]">Subject &amp; Section Coverage</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {test.sections.map((sec) => (
                    <span
                      key={sec.section_id}
                      className="rounded-lg border border-[#e8e3ef] bg-[#f8f7fc] px-3 py-1.5 text-xs font-semibold text-[#181326]"
                    >
                      {sec.section_order}. {sec.section_name}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Instructions Preview */}
            <div className="mt-6 border-t border-[#f0ecf7] pt-6">
              <h2 className="text-sm font-bold text-[#181326]">Instructions Summary</h2>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#4c455c]">
                {test.instructions
                  .split(/\n+/)
                  .map((line) => line.trim())
                  .filter(Boolean)
                  .map((line, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6d28d9]" />
                      <span>{line}</span>
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Sticky Eligibility & Action Card */}
        <div className="lg:col-span-4">
          <div className="sticky top-[92px] rounded-[20px] border border-[#e8e3ef] bg-white p-6 shadow-[0_10px_30px_rgba(36,20,65,0.06)]">
            <h2 className="text-base font-extrabold text-[#181326]">Attempt Eligibility</h2>

            <div className={`mt-4 rounded-xl border p-3.5 text-xs font-semibold ${eligibilityBannerTone}`}>
              {eligibility_message}
            </div>

            <div className="mt-5 space-y-3 text-xs text-[#4c455c]">
              <div className="flex items-center justify-between">
                <span>Allowed Attempts</span>
                <strong className="text-[#181326]">
                  {test.attempt_limit !== null ? test.attempt_limit : 'Unlimited'}
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span>Pause Policy</span>
                <strong className="text-[#181326]">
                  {test.pause_allowed ? 'Pause Allowed (up to 3)' : 'Strict Timed (No Pause)'}
                </strong>
              </div>
              {user && (
                <div className="flex items-center justify-between">
                  <span>Your Attempts Used</span>
                  <strong className="text-[#181326] tabular-nums">{detail.student_attempts_used}</strong>
                </div>
              )}
              {(test.start_time || test.end_time) && (
                <div className="rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] p-3">
                  <div className="flex items-center gap-1.5 font-bold text-[#181326]">
                    <CalendarClock className="h-3.5 w-3.5 text-[#6d28d9]" />
                    Availability Window
                  </div>
                  {test.start_time && (
                    <div className="mt-1 text-[11px] text-[#6b6479]">
                      Opens: {new Date(test.start_time).toLocaleString()}
                    </div>
                  )}
                  {test.end_time && (
                    <div className="mt-0.5 text-[11px] text-[#6b6479]">
                      Closes: {new Date(test.end_time).toLocaleString()}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 space-y-2.5">
              {eligibility === 'login_required' && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      `/login?next=${encodeURIComponent(`/mock-tests/${test.slug || test.exam_id}`)}`
                    )
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6d28d9] px-4 py-3 text-sm font-bold text-white hover:bg-[#5b21b6]"
                >
                  <Lock className="h-4 w-4" />
                  Sign In to Start Test
                </button>
              )}

              {eligibility === 'in_progress' && detail.active_attempt_id && (
                <button
                  type="button"
                  onClick={() => onResumeAttempt(detail.active_attempt_id!)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6d28d9] px-4 py-3 text-sm font-bold text-white hover:bg-[#5b21b6]"
                >
                  <Play className="h-4 w-4" />
                  Continue Active Attempt
                </button>
              )}

              {eligibility === 'available' && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(`/mock-tests/${test.slug || test.exam_id}/instructions`)
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6d28d9] px-4 py-3 text-sm font-bold text-white hover:bg-[#5b21b6]"
                >
                  Proceed to Instructions
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}

              {(eligibility === 'limit_reached' ||
                eligibility === 'expired' ||
                eligibility === 'not_yet_available') && (
                <button
                  type="button"
                  disabled
                  className="w-full rounded-xl bg-[#ece7f6] px-4 py-3 text-sm font-bold text-[#6b6479]"
                >
                  {eligibility === 'limit_reached'
                    ? 'Attempt Limit Reached'
                    : eligibility === 'not_yet_available'
                      ? 'Not Yet Open'
                      : 'Window Expired'}
                </button>
              )}

              {detail.latest_submitted_attempt_id && (
                <button
                  type="button"
                  onClick={() => onOpenResultReview(detail.latest_submitted_attempt_id!)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#e8e3ef] bg-white px-4 py-2.5 text-xs font-bold text-[#6d28d9] hover:bg-[#f3e8ff]"
                >
                  View Previous Attempt Result
                </button>
              )}
            </div>

            <div className="mt-5 flex items-start gap-2 rounded-xl bg-[#f8f7fc] p-3 text-[11px] leading-relaxed text-[#6b6479]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#6d28d9]" />
              <span>
                Answer keys are securely withheld on the server during testing and verified after submission.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. EXAM INSTRUCTIONS & SECURE ATTEMPT-START HANDOFF
 *    (/student/tests/:testId/instructions)
 * ============================================================================ */

export function StudentExamInstructionsPage({
  testId,
  onNavigate,
  onAttemptStarted,
}: {
  testId: string;
  onNavigate: (path: string) => void;
  onAttemptStarted: (attemptId: string, session: AttemptSessionPayload) => void;
}) {
  const [detail, setDetail] = useState<StudentTestDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await studentApi.getTestDetail(testId);
      setDetail(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load exam instructions.');
    } finally {
      setLoading(false);
    }
  }, [testId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleStartExam() {
    if (!agreed || starting) return;
    setStarting(true);
    setStartError(null);
    try {
      const res = await studentApi.startTestAttempt(testId);
      onAttemptStarted(res.attempt_id, res.session);
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Unable to start examination.');
      setStarting(false);
    }
  }

  if (loading) {
    return <LoadingSkeleton cards={1} />;
  }

  if (error || !detail) {
    return (
      <ErrorState
        message={error || 'Exam instructions could not be loaded.'}
        onRetry={() => void loadDetail()}
      />
    );
  }

  const { test, eligibility, eligibility_message } = detail;
  const canStart = eligibility === 'available' || eligibility === 'in_progress';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <button
        type="button"
        onClick={() => onNavigate(`/mock-tests/${test.slug || test.exam_id}`)}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6d28d9] hover:text-[#5b21b6]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Test Details
      </button>

      <div className="rounded-[22px] border border-[#e8e3ef] bg-white p-6 shadow-[0_12px_34px_rgba(36,20,65,0.06)] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0ecf7] pb-5">
          <div>
            <StatusBadge tone="purple">Exam Instructions</StatusBadge>
            <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#181326]">
              {test.exam_name}
            </h1>
            <p className="mt-1 text-xs text-[#6b6479]">{test.category_name}</p>
          </div>
          <div className="rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] px-4 py-2.5 text-right">
            <div className="text-[11px] font-semibold text-[#6b6479]">Duration</div>
            <div className="text-lg font-extrabold text-[#6d28d9] tabular-nums">
              {test.duration_minutes} mins
            </div>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-[#f8f7fc] p-3">
            <div className="text-[11px] text-[#6b6479]">Questions</div>
            <div className="text-base font-extrabold text-[#181326] tabular-nums">
              {test.question_count}
            </div>
          </div>
          <div className="rounded-xl bg-[#f8f7fc] p-3">
            <div className="text-[11px] text-[#6b6479]">Total Marks</div>
            <div className="text-base font-extrabold text-[#181326] tabular-nums">
              {test.total_marks}
            </div>
          </div>
          <div className="rounded-xl bg-[#f8f7fc] p-3">
            <div className="text-[11px] text-[#6b6479]">Correct Answer</div>
            <div className="text-base font-extrabold text-[#15803d] tabular-nums">
              +{test.default_marks}
            </div>
          </div>
          <div className="rounded-xl bg-[#f8f7fc] p-3">
            <div className="text-[11px] text-[#6b6479]">Negative Marking</div>
            <div className="text-base font-extrabold text-[#b91c1c] tabular-nums">
              -{test.negative_marks}
            </div>
          </div>
        </div>

        {/* Structured Rules */}
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div className="rounded-xl border border-[#e8e3ef] p-4">
            <h2 className="text-sm font-bold text-[#181326]">Navigation &amp; Answer Rules</h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#4c455c]">
              <li>Switch freely between sections and questions using the question palette.</li>
              <li>Use <strong>Save &amp; Next</strong> to save your response and move forward.</li>
              <li>Use <strong>Mark for Review</strong> to flag questions you want to revisit.</li>
              <li>Use <strong>Clear Response</strong> to unselect a chosen option before submission.</li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#e8e3ef] p-4">
            <h2 className="text-sm font-bold text-[#181326]">Timer &amp; Submission Behavior</h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#4c455c]">
              <li>The countdown timer is controlled by the server once your attempt begins.</li>
              <li>
                {test.pause_allowed
                  ? 'Pause & Resume is enabled on this mock (up to 3 server-recorded pauses). Questions are hidden while paused.'
                  : 'Strict exam timing is active — pause is disabled for this test.'}
              </li>
              <li>Your responses are autosaved continuously and recover safely after refresh.</li>
              <li>The exam submits automatically when the server timer reaches 00:00:00.</li>
            </ul>
          </div>
        </div>

        {/* Test-Specific Instructions */}
        <div className="mt-5 rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] p-4">
          <h2 className="text-sm font-bold text-[#181326]">Specific Examination Guidelines</h2>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-[#4c455c]">
            {test.instructions
              .split(/\n+/)
              .map((line) => line.trim())
              .filter(Boolean)
              .map((line, i) => (
                <li key={i}>{line}</li>
              ))}
          </ol>
        </div>

        {/* Important Warnings */}
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#fde68a] bg-[#fffbeb] p-4 text-xs leading-relaxed text-[#92400e]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309]" />
          <div>
            <strong>Important:</strong> Ensure a stable internet connection before beginning. Once submitted, an attempt is locked and cannot be edited.
          </div>
        </div>

        {!canStart && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#fecaca] bg-[#fef2f2] p-4 text-xs font-semibold text-[#991b1b]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{eligibility_message}</span>
          </div>
        )}

        {startError && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#fecaca] bg-[#fef2f2] p-4 text-xs font-semibold text-[#991b1b]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{startError}</span>
          </div>
        )}

        {/* Confirmation Checkbox & Start CTA */}
        <div className="mt-6 border-t border-[#f0ecf7] pt-6">
          <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-[#181326]">
            <input
              type="checkbox"
              checked={agreed}
              disabled={!canStart || starting}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#6d28d9]"
            />
            <span className="font-medium">
              I have read and understood all exam instructions, marking rules, and timer behavior, and I am ready to begin this examination.
            </span>
          </label>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onNavigate(`/mock-tests/${test.slug || test.exam_id}`)}
              className="rounded-xl border border-[#e8e3ef] bg-white px-4 py-2.5 text-sm font-semibold text-[#4c455c] hover:bg-[#f8f7fc]"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={!agreed || !canStart || starting}
              onClick={() => void handleStartExam()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6d28d9] to-[#db2777] px-6 py-3 text-sm font-bold text-white shadow-md transition hover:opacity-95 disabled:opacity-45"
            >
              <Play className="h-4 w-4" />
              {starting
                ? 'Preparing secure exam session…'
                : eligibility === 'in_progress'
                  ? 'Resume Examination'
                  : 'Start Examination'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
