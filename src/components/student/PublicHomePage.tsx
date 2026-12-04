import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  FileText,
  GraduationCap,
  HelpCircle,
  Languages,
  Layers,
  Lock,
  ShieldCheck,
  Target,
  Timer,
} from 'lucide-react';
import { HOME_FAQS } from '../../lib/seo.ts';
import { studentApi } from '../../lib/studentApi.ts';
import type { Profile } from '../../types/database.ts';
import type { PublicHomePayload } from '../../types/student.ts';
import {
  CrawlLink,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  SubjectCard,
  TestCard,
} from './StudentUiKit.tsx';

const FLAGSHIP_EXAM_ID = '33333333-3333-4333-8333-333333333304';

const EXAM_COVERAGE_PILLARS = [
  {
    tag: 'National Eligibility',
    title: 'UGC NET & State SET Physical Education',
    desc: 'All 10 Paper 2 units with bilingual CBT practice, timed pacing, and concept-level post-exam answer review.',
  },
  {
    tag: 'Teacher Recruitment',
    title: 'TGT & PGT Physical Education (KVS, NVS, DSSSB, UP)',
    desc: 'Exam-oriented 125-question mock tests with +1 / -0.25 negative marking across Anatomy, Rules, Training & History.',
  },
  {
    tag: 'University Entrances',
    title: 'B.P.Ed., M.P.Ed. & CUET PG Physical Education',
    desc: 'Structured syllabus drills and timed tests tailored for LNIPE, BHU, DU, and central university entrance patterns.',
  },
];

export function PublicHomePage({
  user,
  onNavigate,
}: {
  user: Profile | null;
  onNavigate: (path: string) => void;
}) {
  const [data, setData] = useState<PublicHomePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const loadHome = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await studentApi.getPublicHome();
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform catalog.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHome();
  }, [loadHome]);

  const flagshipTest =
    data?.featured_tests.find((t) => t.exam_id === FLAGSHIP_EXAM_ID) ??
    data?.featured_tests.find((t) => t.is_free_mock) ??
    data?.featured_tests[0] ??
    data?.latest_tests[0] ??
    null;

  const freeMockPath = flagshipTest
    ? `/mock-tests/${flagshipTest.slug || flagshipTest.exam_id}`
    : '/mock-tests';

  const extraLatestTests =
    data?.latest_tests.filter(
      (t) => !data.featured_tests.some((f) => f.exam_id === t.exam_id)
    ) ?? [];

  const quickTiles = [
    {
      title: 'Bilingual CBT Mock Test',
      desc: '125-question English & हिन्दी full-length Physical Education exam',
      icon: FileText,
      accent: 'from-[#6d28d9] to-[#7c3aed]',
      path: freeMockPath,
      requiresAuth: false,
    },
    {
      title: 'Practice Questions',
      desc: 'Topic-wise Physical Education MCQs across all core units',
      icon: BookOpen,
      accent: 'from-[#db2777] to-[#ec4899]',
      path: '/practice-questions',
      requiresAuth: false,
    },
    {
      title: 'Exam & Syllabus Guide',
      desc: 'UGC NET, KVS, NVS, DSSSB, UP TGT/PGT & B.P.Ed/M.P.Ed roadmap',
      icon: Layers,
      accent: 'from-[#5b21b6] to-[#9333ea]',
      path: '/physical-education-exams',
      requiresAuth: false,
    },
    {
      title: 'Results & Analytics',
      desc: user ? 'Review completed scorecards & answer explanations' : 'Sign in to track scores & section accuracy',
      icon: BarChart3,
      accent: 'from-[#be185d] to-[#6d28d9]',
      path: user ? '/results' : '/login?next=%2Fresults',
      requiresAuth: !user,
    },
  ];

  return (
    <div className="bg-[#f8f7fc] text-[#181326]">
      {/* 1. Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#2e1065] via-[#5b21b6] to-[#9d174d] text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18% 25%, #f472b6 0%, transparent 45%), radial-gradient(circle at 82% 70%, #a78bfa 0%, transparent 45%)',
          }}
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pt-14 pb-20 sm:px-6 sm:pt-16 sm:pb-24 lg:grid-cols-12 lg:px-8 lg:pt-20 lg:pb-28">
          <div className="lg:col-span-7">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#f3e8ff]">
              <Activity className="h-3.5 w-3.5 text-[#f9a8d4]" />
              The Physical Education · India’s Exam Preparation Platform
            </p>

            <h1 className="mt-4 text-3xl font-extrabold leading-[1.1] tracking-tight text-white [text-wrap:balance] sm:text-5xl">
              Physical Education Mock Tests for UGC NET, TGT &amp; PGT Exams
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#ede9fe] sm:text-lg">
              Prepare smart with bilingual (English &amp; हिन्दी) computer-based mock tests, unit-wise practice MCQs, and server-verified score analysis built for Physical Education aspirants across India.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <CrawlLink
                href={freeMockPath}
                onNavigate={onNavigate}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-[#5b21b6] shadow-lg transition hover:bg-[#f3e8ff] whitespace-nowrap shrink-0"
              >
                Start 125-Q Mock Test
                <ArrowRight className="h-4 w-4" />
              </CrawlLink>
              <CrawlLink
                href="/physical-education-exams"
                onNavigate={onNavigate}
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 py-3.5 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20 whitespace-nowrap shrink-0"
              >
                Explore Exam Guide
              </CrawlLink>
            </div>

            {data && (
              <div className="mt-9 grid max-w-lg grid-cols-3 gap-4 border-t border-white/15 pt-6">
                <div>
                  <div className="text-2xl font-extrabold tabular-nums text-white">
                    {flagshipTest?.question_count ?? data.stats.approved_questions}
                  </div>
                  <div className="text-xs text-[#ddd6fe]">Bilingual Questions</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold tabular-nums text-white">
                    {flagshipTest?.section_count ?? 5}
                  </div>
                  <div className="text-xs text-[#ddd6fe]">Exam Sections</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold tabular-nums text-white">
                    {flagshipTest?.duration_minutes ?? 120}m
                  </div>
                  <div className="text-xs text-[#ddd6fe]">Timed CBT Duration</div>
                </div>
              </div>
            )}
          </div>

          {/* Flagship Exam Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-[22px] border border-white/20 bg-white/10 p-5 shadow-2xl backdrop-blur-md">
              <div className="rounded-2xl bg-white p-5 text-[#181326] shadow-sm">
                <div className="flex items-center justify-between gap-2 border-b border-[#e8e3ef] pb-3.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f3e8ff] text-[#6d28d9]">
                      <Target className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[#181326]">Live Bilingual CBT Engine</div>
                      <div className="text-[11px] text-[#6b6479]">English &amp; हिन्दी · NTA-Style Interface</div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#be185d] whitespace-nowrap shrink-0 tabular-nums">
                    <Timer className="h-3.5 w-3.5" />
                    {flagshipTest ? `${flagshipTest.duration_minutes} Min` : '120 Min'}
                  </span>
                </div>

                <div className="mt-4 space-y-2.5">
                  <div className="rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] p-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#6d28d9]">
                      Physical Education Exam Blueprint
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs font-semibold text-[#181326]">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#15803d]" />
                        Anatomy &amp; Physiology
                      </div>
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#15803d]" />
                        Track &amp; Field Rules
                      </div>
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#15803d]" />
                        Biomechanics &amp; Training
                      </div>
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#15803d]" />
                        Olympic &amp; Sports History
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl border border-[#e8e3ef] p-2.5">
                      <div className="text-[11px] text-[#6b6479]">Languages</div>
                      <div className="mt-0.5 text-xs font-extrabold text-[#6d28d9]">EN / हिन्दी</div>
                    </div>
                    <div className="rounded-xl border border-[#e8e3ef] p-2.5">
                      <div className="text-[11px] text-[#6b6479]">Main Mock</div>
                      <div className="mt-0.5 text-xs font-extrabold tabular-nums text-[#2b60b4]">
                        {flagshipTest ? `${flagshipTest.question_count} Qs · ${flagshipTest.duration_minutes}m` : '125 Qs · 120m'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#e8e3ef] p-2.5">
                      <div className="text-[11px] text-[#6b6479]">Marking</div>
                      <div className="mt-0.5 text-xs font-extrabold tabular-nums text-[#15803d]">+1 / -0.25</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Quick-Access Navigation Tiles */}
      <section className="relative z-10 mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {quickTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <CrawlLink
                key={tile.title}
                href={tile.path}
                onNavigate={onNavigate}
                className="group flex items-start gap-3.5 rounded-[18px] border border-[#e8e3ef] bg-white p-5 text-left shadow-[0_10px_30px_rgba(36,20,65,0.08)] transition hover:-translate-y-0.5 hover:border-[#cdb8f6]"
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${tile.accent} text-white shadow-sm`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-[#181326] group-hover:text-[#6d28d9]">
                    {tile.title}
                    {tile.requiresAuth && <Lock className="h-3.5 w-3.5 text-[#8d859c]" />}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#6b6479]">{tile.desc}</p>
                </div>
              </CrawlLink>
            );
          })}
        </div>
      </section>

      {/* 3. Flagship / Featured Mock Test */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">
              Official Physical Education Question Bank
            </p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#181326] sm:text-3xl">
              {data && data.featured_tests.length === 1
                ? 'Flagship Physical Education Mock Test'
                : 'Featured Physical Education Test Series'}
            </h2>
            <p className="mt-1.5 text-sm text-[#6b6479]">
              Full-length computer-based Physical Education examination with live English &amp; हिन्दी switching and post-exam review.
            </p>
          </div>
          <CrawlLink
            href="/mock-tests"
            onNavigate={onNavigate}
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-[#e8e3ef] bg-white px-4 py-2.5 text-xs font-bold text-[#6d28d9] hover:bg-[#f3e8ff] sm:self-auto whitespace-nowrap shrink-0"
          >
            Open Test Catalog
            <ArrowRight className="h-4 w-4" />
          </CrawlLink>
        </div>

        {loading ? (
          <LoadingSkeleton cards={1} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadHome()} />
        ) : !data || data.featured_tests.length === 0 ? (
          <EmptyState
            title="No published tests available yet"
            description="Published Physical Education mock tests will appear here automatically once released."
          />
        ) : data.featured_tests.length === 1 ? (
          (() => {
            const test = data.featured_tests[0];
            const testPath = `/mock-tests/${test.slug || test.exam_id}`;
            return (
              <article className="overflow-hidden rounded-[22px] border border-[#e8e3ef] bg-white shadow-[0_12px_36px_rgba(36,20,65,0.07)]">
                <div className="grid lg:grid-cols-12">
                  <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#6b6479]">
                        <span className="font-bold text-[#6d28d9]">{test.category_name}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-bold text-[#15803d]">Available Now</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Languages className="h-3.5 w-3.5 text-[#6d28d9]" />
                          {test.language}
                        </span>
                      </div>

                      <h3 className="mt-3 text-2xl font-extrabold leading-snug tracking-tight text-[#181326] sm:text-[26px]">
                        <CrawlLink href={testPath} onNavigate={onNavigate} className="hover:text-[#6d28d9]">
                          {test.exam_name}
                        </CrawlLink>
                      </h3>

                      <p className="mt-2.5 text-sm leading-relaxed text-[#6b6479]">
                        Complete 125-question Physical Education examination structured into 5 timed sections of 25 questions each. Switch seamlessly between English, हिन्दी, or Bilingual side-by-side mode inside the exam interface.
                      </p>

                      {test.section_names.length > 0 && (
                        <div className="mt-5 border-t border-[#f0ecf7] pt-4">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#8d859c]">
                            Included Exam Sections ({test.section_count})
                          </div>
                          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-semibold text-[#4c455c]">
                            {test.section_names.map((sec, idx) => (
                              <span key={sec} className="inline-flex items-center gap-1.5">
                                <span className="text-[#6d28d9] tabular-nums">0{idx + 1}.</span>
                                {sec}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-[#6b6479]">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <CheckCircle2 className="h-4 w-4 text-[#15803d]" />
                        Pause &amp; Resume enabled
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <ShieldCheck className="h-4 w-4 text-[#6d28d9]" />
                        Server-verified scoring &amp; instant explanations
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between border-t border-[#e8e3ef] bg-[#f8f7fc] p-6 sm:p-8 lg:col-span-5 lg:border-t-0 lg:border-l">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#6d28d9]">
                        Exam Format &amp; Scoring
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-3">
                        <div className="rounded-xl border border-[#e8e3ef] bg-white p-3.5 text-center">
                          <div className="flex items-center justify-center gap-1 text-[11px] text-[#6b6479]">
                            <HelpCircle className="h-3.5 w-3.5 text-[#6d28d9]" />
                            Questions
                          </div>
                          <div className="mt-1 text-xl font-extrabold text-[#181326] tabular-nums">
                            {test.question_count}
                          </div>
                        </div>
                        <div className="rounded-xl border border-[#e8e3ef] bg-white p-3.5 text-center">
                          <div className="flex items-center justify-center gap-1 text-[11px] text-[#6b6479]">
                            <Clock className="h-3.5 w-3.5 text-[#db2777]" />
                            Minutes
                          </div>
                          <div className="mt-1 text-xl font-extrabold text-[#181326] tabular-nums">
                            {test.duration_minutes}
                          </div>
                        </div>
                        <div className="rounded-xl border border-[#e8e3ef] bg-white p-3.5 text-center">
                          <div className="flex items-center justify-center gap-1 text-[11px] text-[#6b6479]">
                            <Award className="h-3.5 w-3.5 text-[#6d28d9]" />
                            Max Marks
                          </div>
                          <div className="mt-1 text-xl font-extrabold text-[#181326] tabular-nums">
                            {test.total_marks}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 space-y-2 rounded-xl border border-[#e8e3ef] bg-white p-4 text-xs text-[#4c455c]">
                        <div className="flex justify-between">
                          <span>Correct Answer</span>
                          <strong className="text-[#15803d] tabular-nums">+{test.default_marks} mark</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Incorrect Answer</span>
                          <strong className="text-[#b91c1c] tabular-nums">-{test.negative_marks} mark</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Attempt Policy</span>
                          <strong className="text-[#181326]">
                            {test.attempt_limit !== null ? `${test.attempt_limit} attempt(s)` : 'Multiple attempts'}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <CrawlLink
                      href={testPath}
                      onNavigate={onNavigate}
                      className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6d28d9] px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#5b21b6]"
                    >
                      Attempt Mock Test
                      <ArrowRight className="h-4 w-4" />
                    </CrawlLink>
                  </div>
                </div>
              </article>
            );
          })()
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.featured_tests.map((test) => (
              <TestCard
                key={test.exam_id}
                test={test}
                onViewTest={(slug) => onNavigate(`/mock-tests/${slug}`)}
              />
            ))}
          </div>
        )}
      </section>

      {/* 4. Competitive Exams Covered Across India (SEO Pillar Strip) */}
      <section className="border-t border-[#e8e3ef] bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">
                India Physical Education Exam Coverage
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#181326] sm:text-3xl">
                Designed for Every Major Physical Education Exam
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-[#6b6479]">
                Aligned with official exam blueprints for university eligibility, central &amp; state school teacher recruitment, and degree entrances.
              </p>
            </div>
            <CrawlLink
              href="/physical-education-exams"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-1.5 self-start rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] px-4 py-2.5 text-xs font-bold text-[#6d28d9] hover:bg-[#f3e8ff] sm:self-auto whitespace-nowrap shrink-0"
            >
              Read Complete Exam Guide
              <ArrowRight className="h-4 w-4" />
            </CrawlLink>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {EXAM_COVERAGE_PILLARS.map((item) => (
              <article
                key={item.title}
                className="flex flex-col justify-between rounded-[18px] border border-[#e8e3ef] bg-[#f8f7fc] p-6"
              >
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#be185d]">
                    {item.tag}
                  </p>
                  <h3 className="mt-2 text-lg font-extrabold leading-snug text-[#181326]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#4c455c]">{item.desc}</p>
                </div>
                <CrawlLink
                  href="/physical-education-exams"
                  onNavigate={onNavigate}
                  className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[#6d28d9] hover:text-[#5b21b6]"
                >
                  View Syllabus &amp; Pattern
                  <ArrowRight className="h-3.5 w-3.5" />
                </CrawlLink>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Subject-Wise Preparation */}
      <section className="border-t border-[#e8e3ef] bg-[#f8f7fc] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#be185d]">
                Structured Physical Education Syllabus
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#181326] sm:text-3xl">
                Subject-Wise Preparation
              </h2>
              <p className="mt-1.5 text-sm text-[#6b6479]">
                Strengthen your fundamentals across every core Physical Education and Sports Science domain.
              </p>
            </div>
            <CrawlLink
              href="/practice-questions"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-1.5 self-start rounded-xl border border-[#e8e3ef] bg-white px-4 py-2.5 text-xs font-bold text-[#6d28d9] hover:bg-[#f3e8ff] sm:self-auto whitespace-nowrap shrink-0"
            >
              Explore All Subjects
              <ArrowRight className="h-4 w-4" />
            </CrawlLink>
          </div>

          {loading ? (
            <LoadingSkeleton cards={4} />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadHome()} />
          ) : !data || data.subjects.length === 0 ? (
            <EmptyState
              title="Subjects are being organized"
              description="Active Physical Education subjects will appear here once configured."
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {data.subjects.map((sub) => (
                <SubjectCard
                  key={sub.subject_id}
                  subject={sub}
                  onSelectSubject={(s) =>
                    onNavigate(`/practice-questions?search=${encodeURIComponent(s.name)}`)
                  }
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 6. Platform Benefits + Founder E-E-A-T Spotlight */}
      <section className="border-t border-[#e8e3ef] bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">
                Built for Real CBT Confidence
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#181326] sm:text-3xl">
                Everything You Need to Score Higher in Physical Education
              </h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {[
                  {
                    icon: Clock,
                    title: 'Authentic NTA-Style CBT Engine',
                    text: 'Section tabs, live countdown timer, instant 0 ms question palette, and mark-for-review workflow mirroring national Physical Education CBT exams.',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'Protected Server-Side Scoring',
                    text: 'Answer keys remain locked on the server during active sessions and unlock only after official submission.',
                  },
                  {
                    icon: BarChart3,
                    title: 'Section-Wise Accuracy Analytics',
                    text: 'Pinpoint exact scoring patterns across Anatomy, Biomechanics, Sports Training, and Test & Measurement.',
                  },
                  {
                    icon: Compass,
                    title: 'Persistent Sessions & Resume',
                    text: 'Stay logged in across refreshes and autosave every response continuously so interrupted tests resume cleanly.',
                  },
                ].map((benefit) => {
                  const Icon = benefit.icon;
                  return (
                    <div
                      key={benefit.title}
                      className="rounded-[18px] border border-[#e8e3ef] bg-[#f8f7fc] p-5"
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#6d28d9] shadow-sm">
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="mt-3.5 text-base font-bold text-[#181326]">{benefit.title}</h3>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-[#4c455c]">{benefit.text}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Founder Trust & Academic Leadership Card */}
            <div className="lg:col-span-5">
              <div className="flex h-full flex-col justify-between rounded-[22px] bg-gradient-to-br from-[#2e1065] via-[#5b21b6] to-[#9d174d] p-7 text-white shadow-xl">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[#f9a8d4]">
                    <GraduationCap className="h-4 w-4" />
                    Founded by an Educator &amp; Researcher
                  </p>
                  <h3 className="mt-3 text-2xl font-extrabold leading-tight">
                    Guided by Khilesh Sethiya
                  </h3>
                  <p className="mt-1 text-xs font-semibold text-[#f3e8ff]">
                    B.P.Ed., M.P.Ed., Ph.D. Scholar · UGC NET Qualified · Founder – The Physical Education
                  </p>
                  <p className="mt-4 text-sm leading-relaxed text-[#ede9fe]">
                    Built with first-hand experience across UGC NET, TGT, and PGT Physical Education recruitment examinations to deliver quality, affordable, and exam-oriented preparation to aspirants across India.
                  </p>
                  <ul className="mt-5 space-y-2.5 text-sm text-white/95">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#f9a8d4]" />
                      <span>Curated bilingual mock test series &amp; topic-wise MCQs</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#f9a8d4]" />
                      <span>Prepare Smart. Practice More. Achieve Success.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#f9a8d4]" />
                      <span>Empowering Physical Education Aspirants Across India</span>
                    </li>
                  </ul>
                </div>

                <div className="mt-7 flex flex-wrap gap-3">
                  <CrawlLink
                    href="/about-us"
                    onNavigate={onNavigate}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#5b21b6] transition hover:bg-[#f3e8ff] whitespace-nowrap"
                  >
                    Meet Our Founder
                    <ArrowRight className="h-4 w-4" />
                  </CrawlLink>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Additional Newly Published Tests */}
      {extraLatestTests.length > 0 && (
        <section className="border-t border-[#e8e3ef] bg-[#f8f7fc] py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">
                  Recently Added
                </p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#181326]">
                  More Published Physical Education Mock Tests
                </h2>
              </div>
              <CrawlLink
                href="/mock-tests?sort=latest"
                onNavigate={onNavigate}
                className="text-xs font-bold text-[#6d28d9] hover:text-[#5b21b6]"
              >
                Browse full catalog →
              </CrawlLink>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {extraLatestTests.map((test) => (
                <TestCard
                  key={test.exam_id}
                  test={test}
                  onViewTest={(slug) => onNavigate(`/mock-tests/${slug}`)}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8. Frequently Asked Questions (Synced 1:1 with FAQPage JSON-LD) */}
      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">
            Help &amp; Guidance
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#181326] sm:text-3xl">
            Physical Education Preparation — Frequently Asked Questions
          </h2>
          <p className="mt-1.5 text-sm text-[#6b6479]">
            Quick answers about UGC NET, TGT/PGT mock tests, bilingual switching, scoring, and account sessions.
          </p>
        </div>

        <div className="mt-8 space-y-3">
          {HOME_FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="overflow-hidden rounded-[16px] border border-[#e8e3ef] bg-white"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-[#181326] hover:bg-[#f8f7fc]"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#6d28d9] transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-[#f0ecf7] px-5 py-4 text-sm leading-relaxed text-[#4c455c]">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
