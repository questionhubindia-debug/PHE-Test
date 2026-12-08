import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Compass,
  Dumbbell,
  FileText,
  Flame,
  Gift,
  GraduationCap,
  HeartPulse,
  HelpCircle,
  Languages,
  Layers,
  LayoutDashboard,
  Lock,
  Share2,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { HOME_FAQS } from '../../lib/seo.ts';
import { studentApi } from '../../lib/studentApi.ts';
import type { Profile } from '../../types/database.ts';
import type { PublicHomePayload } from '../../types/student.ts';
import {
  BrandMark,
  CrawlLink,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  SubjectCard,
  TestCard,
} from './StudentUiKit.tsx';

import posterIndiaFirst from '../../assets/images/poster_india_first_cbt_1796553405514.jpg';
import posterUpTgt from '../../assets/images/poster_up_tgt_pricing_1796553407457.jpg';
import posterFreeMock from '../../assets/images/poster_free_125q_mock_1796553408513.jpg';
import posterUgcNet from '../../assets/images/poster_ugc_net_paper2_1796553408502.jpg';
import posterKvsNvs from '../../assets/images/poster_kvs_nvs_entrances_1796553409580.jpg';

const FLAGSHIP_EXAM_ID = '33333333-3333-4333-8333-333333333304';
const FREE_MOCK_CATEGORY_ID = '22222222-2222-4222-8222-222222222214';
const FREE_NINETY_EXAM_ID = '33333333-3333-4333-8333-333333331090';

const TEN_QUESTION_SET_HIGHLIGHTS: Record<string, { setLabel: string; topics: string }> = {
  '33333333-3333-4333-8333-333333331001': {
    setLabel: 'Set 1 · 10 Qs · 30 Marks',
    topics: 'Digestive Enzymes, Synovial Joints, Adult CPR, Weightlifting Plates & Muscle Anatomy',
  },
  '33333333-3333-4333-8333-333333331004': {
    setLabel: 'Set 2 · 10 Qs · 30 Marks',
    topics: 'Human Liver & WBC, YMCA History, WHO Health, Thorndike Learning, Strains & FIBA Court',
  },
  '33333333-3333-4333-8333-333333331005': {
    setLabel: 'Set 3 · 10 Qs · 30 Marks',
    topics: 'Bacterial Pathogens, Carbohydrates, Maslow Hierarchy, Olympic History, Hockey & 110m Hurdles',
  },
};

const TRENDING_LINKS = [
  { label: 'Physical Education India', href: '/physical-education-india' },
  { label: 'UP TGT (+3 / -1)', href: '/mock-tests?segment=up-tgt' },
  { label: 'Topic Wise Test', href: '/mock-tests?segment=topic-wise-test' },
  { label: 'Full Mock Test', href: '/mock-tests?segment=full-mock-test' },
  { label: 'Practice Set', href: '/mock-tests?segment=practice-set' },
  { label: 'UGC NET PE Paper 2', href: '/physical-education-exams' },
  { label: 'KVS & NVS TGT/PGT PE', href: '/physical-education-exams' },
  { label: 'B.P.Ed. & M.P.Ed. Entrance', href: '/physical-education-exams' },
  { label: 'Topic-Wise PE MCQs', href: '/practice-questions' },
];

const EXAM_TRACK_PACKAGES = [
  {
    badge: 'UP TGT · 01',
    badgeColor: 'text-[#8A1C7C]',
    title: 'Topic Wise Test',
    subtitle: 'Chapter & Unit-Focused UP TGT Drills',
    bullets: [
      'Official +3 / -1 UP TGT marking pattern',
      'Subject & chapter-wise accuracy building',
      'Bilingual English & हिन्दी CBT interface',
      'Instant solutions & weak-topic review',
    ],
    ctaLabel: 'Open Topic Wise Tests',
    href: '/mock-tests?segment=topic-wise-test',
  },
  {
    badge: 'UP TGT · 02',
    badgeColor: 'text-[#2563EB]',
    title: 'Full Mock Test',
    subtitle: 'Complete 125-Question Exam Simulation',
    bullets: [
      'Full-length timed NTA CBT exam papers',
      'Authentic mark-for-review question palette',
      'Strict +3 correct / -1 negative scoring',
      'Section-wise speed & rank analytics',
    ],
    ctaLabel: 'Open Full Mock Tests',
    href: '/mock-tests?segment=full-mock-test',
  },
  {
    badge: 'UP TGT · 03',
    badgeColor: 'text-[#0F766E]',
    title: 'Practice Set',
    subtitle: 'Daily Speed & Accuracy Practice Sets',
    bullets: [
      'Curated UP TGT exam-oriented MCQ sets',
      'Rapid revision before exam day',
      'Pause, resume & detailed explanations',
      'Mobile-friendly bilingual practice flow',
    ],
    ctaLabel: 'Open Practice Sets',
    href: '/mock-tests?segment=practice-set',
  },
  {
    badge: 'All-India PE Exams',
    badgeColor: 'text-[#4338CA]',
    title: 'UGC NET, KVS, NVS & B.P.Ed.',
    subtitle: 'Complete Syllabus Guide & MCQ Practice',
    bullets: [
      'Core foundations, anatomy & kinesiology',
      'Sports training, psychology & rules',
      'Instant answer check & explanations',
      'Structured syllabus roadmaps & guides',
    ],
    ctaLabel: 'Explore Exam Guides',
    href: '/physical-education-exams',
  },
];

const WHY_PLATFORM_CARDS = [
  {
    icon: BookOpen,
    bg: 'bg-[#EFF6FF]',
    color: 'text-[#2563EB]',
    title: 'Exam-Oriented PE Question Bank',
    desc: 'Every question is structured around real UGC NET, KVS, NVS, DSSSB, UP TGT/PGT, and B.P.Ed./M.P.Ed. blueprints.',
  },
  {
    icon: Languages,
    bg: 'bg-[#FDF2FA]',
    color: 'text-[#8A1C7C]',
    title: 'True Bilingual (English & हिन्दी)',
    desc: 'Switch effortlessly between English, Hindi, or dual side-by-side mode inside the live CBT interface without losing progress.',
  },
  {
    icon: ShieldCheck,
    bg: 'bg-[#FFFBEB]',
    color: 'text-[#D97706]',
    title: 'Server-Verified NTA CBT Scoring',
    desc: 'Authentic NTA palette shapes, zero-latency question navigation, protected answer keys, and transparent negative marking.',
  },
  {
    icon: GraduationCap,
    bg: 'bg-[#ECFDF5]',
    color: 'text-[#0F766E]',
    title: 'Led by Academic Leadership',
    desc: 'Founded by Khilesh Sethiya (B.P.Ed., M.P.Ed., Ph.D. Scholar, UGC NET Qualified) with first-hand competitive exam expertise.',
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
  const [activeSlide, setActiveSlide] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [mobileQuickGroup, setMobileQuickGroup] = useState(0);
  const [failedPosters, setFailedPosters] = useState<Record<string, boolean>>({});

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

  const approvedCount = data?.stats.approved_questions ?? 0;
  const totalLiveTests = data?.live_tests_summary?.total_live_tests ?? data?.stats.published_tests ?? 0;
  const freeTestsCount = data?.live_tests_summary?.free_tests_count ?? 0;
  const paidTestsCount =
    data?.live_tests_summary?.paid_tests_count ?? Math.max(0, totalLiveTests - freeTestsCount);
  const folderCounts = data?.live_tests_summary?.folder_counts ?? [];
  const rootFolders = folderCounts.filter((f) => !f.parent_category_id);
  const upTgtFolder =
    rootFolders.find((f) => f.category_name.toLowerCase().includes('up tgt')) ??
    rootFolders[0] ??
    null;
  const upTgtSubfolders = upTgtFolder
    ? folderCounts.filter((f) => f.parent_category_id === upTgtFolder.category_id)
    : folderCounts.filter((f) => Boolean(f.parent_category_id));
  const extraRootFolders = upTgtFolder
    ? rootFolders.filter(
        (f) => f.category_id !== upTgtFolder.category_id && f.category_id !== FREE_MOCK_CATEGORY_ID
      )
    : [];
  const upTgtCount = upTgtFolder?.test_count ?? totalLiveTests;
  const upTgtFreeCount = Math.max(0, upTgtCount - paidTestsCount);
  const upTgtPaidCount = Math.max(0, upTgtCount - upTgtFreeCount);
  const liveTestsList = (data?.live_tests_summary?.live_tests ?? data?.latest_tests ?? []).slice(0, 4);

  const allFreeTests = data?.free_tests ?? [];
  const featuredNinetyMock =
    allFreeTests.find((t) => t.exam_id === FREE_NINETY_EXAM_ID) ?? null;
  const tenQuestionFreeSets = allFreeTests.filter(
    (t) => t.exam_id !== FREE_NINETY_EXAM_ID
  );
  const totalFreeQuestions = allFreeTests.reduce((sum, t) => sum + t.question_count, 0);
  const leadFreeSetPath = featuredNinetyMock
    ? `/mock-tests/${featuredNinetyMock.slug || featuredNinetyMock.exam_id}`
    : allFreeTests[0]
      ? `/mock-tests/${allFreeTests[0].slug || allFreeTests[0].exam_id}`
      : '/mock-tests?pricing=free';

  const normalizeFolderSlug = (name: string) =>
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

  const dynamicTrendingLinks = (() => {
    if (folderCounts.length === 0) return TRENDING_LINKS;
    const links: Array<{ label: string; href: string }> = [
      { label: 'Physical Education India', href: '/physical-education-india' },
    ];
    for (const root of rootFolders) {
      links.push({
        label: root.category_name,
        href: `/mock-tests?segment=${normalizeFolderSlug(root.category_name)}`,
      });
      const kids = folderCounts.filter((f) => f.parent_category_id === root.category_id);
      for (const kid of kids) {
        links.push({
          label: kid.category_name,
          href: `/mock-tests?segment=${normalizeFolderSlug(kid.category_name)}`,
        });
      }
    }
    links.push(
      { label: 'UGC NET PE Paper 2', href: '/physical-education-exams' },
      { label: 'KVS & NVS TGT/PGT PE', href: '/physical-education-exams' },
      { label: 'Topic-Wise PE MCQs', href: '/practice-questions' }
    );
    return links;
  })();

  const heroSlides = [
    {
      id: 'india-first',
      tabLabel: '1. India’s First',
      gradient: 'from-[#141736] via-[#4C1566] to-[#8A1C7C]',
      posterImage: posterIndiaFirst,
      posterAlt:
        'Physical Education India — The Physical Education Real NTA CBT Mock Test Series poster with English & Hindi support',
      eyebrow: 'Physical Education India · Real NTA CBT Platform · English & हिन्दी',
      highlightTop: 'Physical Education India',
      highlightAccent: 'Real CBT Mock Test Series',
      subtitle:
        'India’s first dedicated Physical Education CBT test series platform — practice UP TGT (+3/-1), UGC NET, KVS, NVS, DSSSB, RPSC PTI & B.P.Ed./M.P.Ed. mocks in English & हिन्दी.',
      cardTitle: 'Real CBT Exam Experience',
      cardMeta: totalLiveTests > 0 ? `${totalLiveTests} Live Tests` : 'Real NTA CBT Format',
      cardRows: [
        {
          label: 'Live Series',
          value: totalLiveTests > 0 ? `${totalLiveTests} Active Mocks` : 'UP TGT Structured Series',
        },
        { label: 'Exam Interface', value: 'Real NTA CBT UI' },
        {
          label: 'Question Medium',
          value: approvedCount > 0 ? `${approvedCount} Bilingual MCQs` : 'English & हिन्दी',
        },
        { label: 'Scoring Engine', value: 'Server-Verified' },
      ],
      ctaLabel: 'Start Real CBT Mock Test',
      ctaHref: freeMockPath,
      secondaryLabel: 'Explore All Test Series',
      secondaryHref: '/mock-tests',
    },
    {
      id: 'up-tgt',
      tabLabel: '2. UP TGT (+3 / -1)',
      gradient: 'from-[#2B0C38] via-[#6E1463] to-[#9D174D]',
      posterImage: posterUpTgt,
      posterAlt:
        'UP TGT Physical Education Mock Test Series poster featuring +3 / -1 official marking pattern, Topic Wise Tests, Full Mock Tests, and Practice Sets',
      eyebrow: 'Primary Focus · UP TGT Physical Education Folder',
      highlightTop: 'UP TGT Physical Education',
      highlightAccent: 'Topic Wise · Full Mock · Practice Sets',
      subtitle:
        'Dedicated UP TGT folder built on the official +3 marks per question and -1 negative marking pattern — systematically structured into Topic Wise Tests, Full Mock Tests, and Practice Sets.',
      cardTitle: 'UP TGT Test Series',
      cardMeta: '₹999 MRP · ₹279 Offer',
      cardRows: [
        {
          label: 'UP TGT Catalog',
          value: upTgtCount > 0 ? `${upTgtCount} Published` : '3 Organized Folders',
        },
        { label: 'Subfolders', value: 'Topic · Full · Practice' },
        { label: 'Marking Scheme', value: '+3 / -1 Pattern' },
        { label: 'Unlock All UP TGT', value: 'Just ₹279' },
      ],
      ctaLabel: 'Open UP TGT Folder',
      ctaHref: '/mock-tests?segment=up-tgt',
      secondaryLabel: 'Browse All Subfolders',
      secondaryHref: '/mock-tests',
    },
    {
      id: 'free-mock',
      tabLabel: '3. Free 125-Q Mock',
      gradient: 'from-[#1A1D3D] via-[#53175E] to-[#8A1C7C]',
      posterImage: posterFreeMock,
      posterAlt:
        '125 Questions Free Mock Test poster featuring 120 minutes Real NTA CBT interface, instant English & Hindi switch, mark for review palette, and bilingual explanations',
      eyebrow: 'All-India Bilingual CBT Mock · Free Access',
      highlightTop: '125-Question Full-Length',
      highlightAccent: 'Free Bilingual CBT Mock Test',
      subtitle:
        'Experience a complete 120-minute NTA-style Computer-Based Test with instant English & हिन्दी language switching, review palette, and detailed explanations.',
      cardTitle: 'Live CBT Exam Blueprint',
      cardMeta: 'Free Mock · Bilingual',
      cardRows: [
        { label: 'Total Questions', value: `${flagshipTest?.question_count ?? 125} MCQs` },
        { label: 'Exam Duration', value: `${flagshipTest?.duration_minutes ?? 120} Minutes` },
        { label: 'Marking Scheme', value: '+3 / -1' },
        { label: 'Medium', value: 'English & हिन्दी' },
      ],
      ctaLabel: 'Attempt Mock Test Now',
      ctaHref: freeMockPath,
      secondaryLabel: 'Browse All Tests',
      secondaryHref: '/mock-tests',
    },
    {
      id: 'ugc-net',
      tabLabel: '4. UGC NET Paper 2',
      gradient: 'from-[#101935] via-[#1E3A8A] to-[#2563EB]',
      posterImage: posterUgcNet,
      posterAlt:
        'UGC NET & State SET Physical Education Paper 2 poster featuring all 10 units complete test series, anatomy, kinesiology, biomechanics, sports psychology, and instant analytics',
      eyebrow: 'UGC NET & State SET · Paper 2 Physical Education',
      highlightTop: 'UGC NET Physical Education',
      highlightAccent: 'All 10 Units Structured Prep',
      subtitle:
        'Master Anatomy, Exercise Physiology, Kinesiology, Biomechanics, Sports Psychology, Training Methods, and Test & Measurement with section analytics.',
      cardTitle: 'Paper 2 Syllabus Highlights',
      cardMeta: '10 Units · NTA Format',
      cardRows: [
        { label: 'Core Units', value: '10 Complete Units' },
        { label: 'Exam Interface', value: 'Authentic NTA CBT' },
        { label: 'Response Safety', value: 'Auto-Save & Resume' },
        { label: 'Score Reports', value: 'Instant Explanations' },
      ],
      ctaLabel: 'Read Exam & Syllabus Guide',
      ctaHref: '/physical-education-exams',
      secondaryLabel: 'Start Practice MCQs',
      secondaryHref: '/practice-questions',
    },
    {
      id: 'entrances-practice',
      tabLabel: '5. KVS · NVS · B.P.Ed.',
      gradient: 'from-[#0F2A2E] via-[#115E59] to-[#0F766E]',
      posterImage: posterKvsNvs,
      posterAlt:
        'KVS, NVS, DSSSB, B.P.Ed. & M.P.Ed. topic-wise bilingual question bank poster featuring 1,333+ verified MCQs and free practice access',
      eyebrow: 'KVS · NVS · DSSSB · B.P.Ed. & M.P.Ed. Entrances',
      highlightTop: 'Recruitment & Entrance Exams',
      highlightAccent: 'Topic-Wise Bilingual MCQ Bank',
      subtitle:
        'Sharpen accuracy and speed for central & state Physical Education teacher recruitment and university entrance tests across India.',
      cardTitle: 'Topic-Wise Question Bank',
      cardMeta: 'Instant Answer Check',
      cardRows: [
        {
          label: 'Question Bank',
          value: approvedCount > 0 ? `${approvedCount}+ Verified` : 'Bilingual PE MCQs',
        },
        { label: 'Subject Coverage', value: `${data?.subjects.length ?? 4}+ Core Domains` },
        { label: 'Practice Mode', value: 'Instant Answer Check' },
        { label: 'Access', value: 'Free to Start' },
      ],
      ctaLabel: 'Open Practice Questions',
      ctaHref: '/practice-questions',
      secondaryLabel: 'Meet Our Founder',
      secondaryHref: '/about-us',
    },
  ];

  const SLIDE_TRANSLATE_CLASSES = [
    'translate-x-0',
    '-translate-x-full',
    '-translate-x-[200%]',
    '-translate-x-[300%]',
    '-translate-x-[400%]',
  ] as const;

  const goToPrevSlide = useCallback(() => {
    setActiveSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  }, [heroSlides.length]);

  const goToNextSlide = useCallback(() => {
    setActiveSlide((prev) => (prev + 1) % heroSlides.length);
  }, [heroSlides.length]);

  useEffect(() => {
    if (carouselPaused) return;
    const id = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [carouselPaused, heroSlides.length]);

  const extraLatestTests =
    data?.latest_tests.filter(
      (t) =>
        !data.featured_tests.some((f) => f.exam_id === t.exam_id) &&
        !liveTestsList.some((l) => l.exam_id === t.exam_id)
    ) ?? [];

  const quickCategoryGroups = [
    {
      heading: 'Popular',
      mobileLabel: 'Popular',
      sub: 'Focused PE exam segments',
      items: [
        { label: 'UP TGT', tag: 'FOCUS', icon: Target, tint: 'bg-[#FDF2FA] text-[#8A1C7C]', href: '/mock-tests?segment=up-tgt' },
        { label: 'Topic Wise', icon: Layers, tint: 'bg-[#EFF6FF] text-[#2563EB]', href: '/mock-tests?segment=topic-wise-test' },
        { label: 'Full Mock', icon: FileText, tint: 'bg-[#ECFDF5] text-[#0F766E]', href: '/mock-tests?segment=full-mock-test' },
        { label: 'Practice Set', icon: Flame, tint: 'bg-[#FFFBEB] text-[#D97706]', href: '/mock-tests?segment=practice-set' },
        { label: 'UGC NET', icon: GraduationCap, tint: 'bg-[#EEF2FF] text-[#4338CA]', href: '/physical-education-exams' },
        { label: 'B.P.Ed.', icon: BookOpen, tint: 'bg-[#FEF2F2] text-[#DC2626]', href: '/physical-education-exams' },
      ],
    },
    {
      heading: 'Core Subjects',
      mobileLabel: 'Subjects',
      sub: 'Topic-wise syllabus drills',
      items: [
        { label: 'Anatomy', icon: HeartPulse, tint: 'bg-[#FEF2F2] text-[#DC2626]', href: '/practice-questions?search=Anatomy' },
        { label: 'Biomechanics', icon: Activity, tint: 'bg-[#EFF6FF] text-[#2563EB]', href: '/practice-questions?search=Biomechanics' },
        { label: 'Training', icon: Dumbbell, tint: 'bg-[#FDF2FA] text-[#8A1C7C]', href: '/practice-questions?search=Training' },
        { label: 'Test & Meas.', icon: Target, tint: 'bg-[#ECFDF5] text-[#0F766E]', href: '/practice-questions?search=Measurement' },
        { label: 'Kinesiology', icon: Compass, tint: 'bg-[#FFFBEB] text-[#D97706]', href: '/practice-questions?search=Kinesiology' },
        { label: 'PE History', icon: BookOpen, tint: 'bg-[#EEF2FF] text-[#4338CA]', href: '/practice-questions?search=History' },
      ],
    },
    {
      heading: 'Free Practice',
      mobileLabel: 'Free Prep',
      sub: 'Exam-pattern preparation tools',
      items: [
        { label: 'Practice MCQs', tag: 'FREE', icon: HelpCircle, tint: 'bg-[#ECFDF5] text-[#0F766E]', href: '/practice-questions' },
        { label: 'Live CBT', icon: Timer, tint: 'bg-[#FDF2FA] text-[#8A1C7C]', href: freeMockPath },
        { label: 'Bilingual', icon: Languages, tint: 'bg-[#EFF6FF] text-[#2563EB]', href: freeMockPath },
        { label: 'Exam Guide', icon: Layers, tint: 'bg-[#FFFBEB] text-[#D97706]', href: '/physical-education-exams' },
        { label: 'Scorecards', icon: BarChart3, tint: 'bg-[#EEF2FF] text-[#4338CA]', href: user ? '/results' : '/login?next=%2Fresults' },
        { label: 'Dashboard', icon: LayoutDashboard, tint: 'bg-[#FEF2F2] text-[#DC2626]', href: user ? '/dashboard' : '/login?next=%2Fdashboard' },
      ],
    },
    {
      heading: 'Platform',
      mobileLabel: 'Platform',
      sub: 'Account & guidance',
      items: [
        { label: 'About Us', icon: GraduationCap, tint: 'bg-[#FDF2FA] text-[#8A1C7C]', href: '/about-us' },
        { label: 'Founder', icon: UserCheck, tint: 'bg-[#EFF6FF] text-[#2563EB]', href: '/about-us' },
        { label: 'Contact Us', icon: Compass, tint: 'bg-[#ECFDF5] text-[#0F766E]', href: '/contact-us' },
        { label: 'Sign In', icon: Lock, tint: 'bg-[#FFFBEB] text-[#D97706]', href: user ? '/profile' : '/login' },
        { label: 'Register', tag: 'NEW', icon: Sparkles, tint: 'bg-[#FDF2FA] text-[#8A1C7C]', href: user ? '/dashboard' : '/register' },
        { label: 'Results', icon: ShieldCheck, tint: 'bg-[#EEF2FF] text-[#4338CA]', href: user ? '/results' : '/login?next=%2Fresults' },
      ],
    },
  ];

  return (
    <div className="bg-[#F7F8FC] text-[#111827]">
      {/* 1. Trending Exams Strip */}
      <div className="border-b border-[#E5E7EB] bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-2.5 overflow-x-auto px-3.5 py-1.5 sm:gap-3 sm:px-6 sm:py-2 lg:px-8 no-scrollbar">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#FDF2FA] border border-[#F3D1EC] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#8A1C7C] sm:text-[11px]">
            <Flame className="h-3 w-3 text-[#8A1C7C]" />
            Trending
          </span>
          <div className="flex items-center gap-3.5 text-[11.5px] font-medium text-[#374151] whitespace-nowrap sm:gap-4 sm:text-[12px]">
            {dynamicTrendingLinks.map((item) => (
              <CrawlLink
                key={`${item.href}-${item.label}`}
                href={item.href}
                onNavigate={onNavigate}
                className="transition hover:text-[#8A1C7C]"
              >
                {item.label}
              </CrawlLink>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Interactive Homepage Hero Slider (Compact on Mobile, Full Split Showcase on Desktop) */}
      <section
        aria-roledescription="carousel"
        aria-label="Featured Physical Education Programs"
        className="relative bg-white pt-2.5 pb-3.5 sm:pt-4 sm:pb-6"
        onMouseEnter={() => setCarouselPaused(true)}
        onMouseLeave={() => setCarouselPaused(false)}
        onFocusCapture={() => setCarouselPaused(true)}
        onBlurCapture={() => setCarouselPaused(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            goToPrevSlide();
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            goToNextSlide();
          }
        }}
        onTouchStart={(e) => {
          setTouchStartX(e.touches[0]?.clientX ?? null);
        }}
        onTouchEnd={(e) => {
          if (touchStartX === null) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartX;
          const delta = endX - touchStartX;
          setTouchStartX(null);
          if (Math.abs(delta) > 45) {
            if (delta > 0) goToPrevSlide();
            else goToNextSlide();
          }
        }}
      >
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-2xl bg-[#141736] text-white shadow-[0_10px_28px_rgba(26,29,61,0.16)] sm:shadow-[0_14px_34px_rgba(26,29,61,0.18)]">
            <div
              className={`flex transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                SLIDE_TRANSLATE_CLASSES[activeSlide] ?? 'translate-x-0'
              }`}
            >
              {heroSlides.map((slide, idx) => {
                const isActive = activeSlide === idx;
                const HeadingTag = idx === 0 ? 'h1' : 'h2';
                const posterFailed = Boolean(failedPosters[slide.id]);
                return (
                  <div
                    key={slide.id}
                    aria-hidden={!isActive}
                    className={`relative w-full shrink-0 bg-gradient-to-r ${slide.gradient}`}
                  >
                    <div
                      className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-3xl"
                      aria-hidden="true"
                    />
                    <div
                      className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-[#2563EB]/20 blur-3xl"
                      aria-hidden="true"
                    />

                    <div className="relative grid items-center gap-3 px-3 py-3 sm:gap-6 sm:px-10 sm:py-6 lg:grid-cols-12 lg:gap-8 lg:px-14 lg:py-7">
                      {/* Left editorial copy (Visible on Desktop; concise screen-reader heading + compact bar on Mobile) */}
                      <div className="order-2 min-w-0 lg:order-1 lg:col-span-5">
                        <p className="hidden truncate text-[11.5px] font-semibold tracking-[0.02em] text-[#FDE68A] lg:block">
                          {slide.eyebrow}
                        </p>

                        <HeadingTag className="sr-only lg:not-sr-only lg:mt-2.5 lg:text-[32px] lg:font-extrabold lg:leading-[1.14] lg:tracking-[-0.025em] lg:text-white lg:[text-wrap:balance] xl:text-[36px]">
                          <span className="block text-[#FACC15]">{slide.highlightTop}</span>
                          <span className="mt-1 block">{slide.highlightAccent}</span>
                        </HeadingTag>

                        <p className="hidden text-[14.5px] leading-relaxed text-white/90 lg:mt-3.5 lg:line-clamp-3 lg:block">
                          {slide.subtitle}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 lg:mt-5 lg:gap-2.5">
                          <CrawlLink
                            href={slide.ctaHref}
                            onNavigate={onNavigate}
                            tabIndex={isActive ? 0 : -1}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FACC15] px-4 py-2 text-[12px] font-bold text-[#1A1D3D] shadow-sm transition hover:bg-[#FDE047] whitespace-nowrap sm:flex-none sm:px-5 sm:py-2.5 sm:text-[13px] sm:gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                          >
                            {slide.ctaLabel}
                            <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                          </CrawlLink>
                          <CrawlLink
                            href={slide.secondaryHref}
                            onNavigate={onNavigate}
                            tabIndex={isActive ? 0 : -1}
                            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-3.5 py-2 text-[12px] font-semibold text-white backdrop-blur-xs transition hover:bg-white/20 whitespace-nowrap sm:px-4 sm:py-2.5 sm:text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                          >
                            {slide.secondaryLabel}
                          </CrawlLink>
                        </div>
                      </div>

                      {/* 16:9 YouTube-Thumbnail Promotional Poster Showcase (Primary Visual on Mobile & Desktop) */}
                      <div className="order-1 min-w-0 lg:order-2 lg:col-span-7">
                        <CrawlLink
                          href={slide.ctaHref}
                          onNavigate={onNavigate}
                          tabIndex={isActive ? 0 : -1}
                          className="group block overflow-hidden rounded-xl border border-white/20 bg-white shadow-[0_12px_32px_rgba(0,0,0,0.28)] transition duration-200 hover:border-[#FACC15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
                        >
                          <div className="relative aspect-video w-full overflow-hidden bg-[#141736]">
                            {!posterFailed ? (
                              <img
                                src={slide.posterImage}
                                alt={slide.posterAlt}
                                referrerPolicy="no-referrer"
                                loading={idx === 0 ? 'eager' : 'lazy'}
                                onError={() =>
                                  setFailedPosters((prev) => ({ ...prev, [slide.id]: true }))
                                }
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.015]"
                              />
                            ) : (
                              <div className="flex h-full w-full flex-col justify-between bg-white p-5 text-[#1A1D3D] sm:p-7">
                                <div>
                                  <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#8A1C7C]">
                                    {slide.cardTitle} · {slide.cardMeta}
                                  </div>
                                  <div className="mt-1.5 text-lg font-extrabold leading-tight sm:text-2xl">
                                    {slide.highlightTop} — {slide.highlightAccent}
                                  </div>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  {slide.cardRows.map((row) => (
                                    <div
                                      key={row.label}
                                      className="rounded-lg border border-[#EAECEF] bg-[#F7F8FC] px-3 py-2"
                                    >
                                      <div className="text-[10.5px] font-medium text-[#6B7280]">
                                        {row.label}
                                      </div>
                                      <div className="text-xs font-bold text-[#1A1D3D] tabular-nums sm:text-sm">
                                        {row.value}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </CrawlLink>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Carousel prev/next controls (tablet/desktop sides) */}
            <button
              type="button"
              onClick={goToPrevSlide}
              aria-label="Previous slide"
              className="absolute left-2.5 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[#1A1D3D] shadow-md transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] sm:inline-flex"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={goToNextSlide}
              aria-label="Next slide"
              className="absolute right-2.5 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[#1A1D3D] shadow-md transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] sm:inline-flex"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            {/* Bottom slide switcher bar + mobile arrow controls */}
            <div className="relative flex items-center justify-between gap-2 border-t border-white/15 bg-black/25 px-3 py-2 sm:px-6 sm:py-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {heroSlides.map((slide, idx) => {
                  const isActive = activeSlide === idx;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setActiveSlide(idx)}
                      aria-current={isActive ? 'true' : undefined}
                      className={`min-h-[34px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition whitespace-nowrap shrink-0 sm:px-3 sm:py-1.5 sm:text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] ${
                        isActive
                          ? 'bg-[#FACC15] text-[#1A1D3D]'
                          : 'bg-white/10 text-white/85 hover:bg-white/20 hover:text-white'
                      }`}
                    >
                      {slide.tabLabel}
                    </button>
                  );
                })}
              </div>

              <div className="flex shrink-0 items-center gap-1 sm:hidden">
                <button
                  type="button"
                  onClick={goToPrevSlide}
                  aria-label="Previous slide"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={goToNextSlide}
                  aria-label="Next slide"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. UP TGT Structured Exam Folders (Directly below slider) */}
      <section id="live-tests" className="pt-6 pb-8 sm:pt-8 sm:pb-10">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#8A1C7C] sm:text-xs">
                Structured Exam Folders · +3 / -1 Pattern
              </p>
              <h2 className="mt-1 flex flex-wrap items-baseline gap-2.5 text-xl font-bold tracking-[-0.025em] text-[#1A1D3D] sm:mt-1.5 sm:text-[28px]">
                <span>UP TGT Physical Education Folders</span>
                {totalLiveTests > 0 && (
                  <span className="text-sm font-bold text-[#8A1C7C] tabular-nums sm:text-base">
                    · {totalLiveTests} Live {totalLiveTests === 1 ? 'Test' : 'Tests'}
                  </span>
                )}
              </h2>
              <p className="mt-1 text-[13px] text-[#4B5563] sm:text-sm">
                Systematically organized into Topic Wise Test, Full Mock Test, and Practice Set inside the UP TGT folder.
              </p>
            </div>
            <CrawlLink
              href="/mock-tests?segment=up-tgt"
              onNavigate={onNavigate}
              className="inline-flex min-h-[40px] items-center gap-1.5 self-start rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#6E1463] sm:self-auto whitespace-nowrap shrink-0"
            >
              <span>
                {totalLiveTests > 0 ? `Browse All ${totalLiveTests} Live Tests` : 'Open UP TGT Folder'}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </CrawlLink>
          </div>

          {/* Clean Single-Elevation Folder Strip (Live Parent + Subfolders synced with Admin Panel) */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:mt-6 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {upTgtFolder && (
              <CrawlLink
                href={`/mock-tests?segment=${normalizeFolderSlug(upTgtFolder.category_name)}`}
                onNavigate={onNavigate}
                className="group flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_2px_10px_rgba(26,29,61,0.03)] transition hover:border-[#8A1C7C] hover:shadow-md sm:p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#8A1C7C]">
                      Main Exam Folder
                    </span>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FDF2FA] text-[#8A1C7C]">
                      <Target className="h-4 w-4" />
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-lg font-extrabold tracking-tight text-[#1A1D3D] group-hover:text-[#8A1C7C]">
                    {upTgtFolder.category_name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#6B7280]">
                    {upTgtFolder.description ||
                      'Complete Physical Education series on the official +3 / -1 marking scheme.'}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#F3F4F6] pt-3 text-xs font-semibold text-[#1A1D3D] tabular-nums">
                  <span>
                    {upTgtCount > 0
                      ? upTgtFreeCount > 0
                        ? `${upTgtCount} ${upTgtCount === 1 ? 'Test' : 'Tests'} · ${upTgtFreeCount} Free · ${upTgtPaidCount} Paid`
                        : `${upTgtCount} Paid ${upTgtCount === 1 ? 'Test' : 'Tests'} · +3 / -1`
                      : `${upTgtSubfolders.length} Subfolders · +3 / -1`}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#8A1C7C] transition-transform group-hover:translate-x-0.5" />
                </div>
              </CrawlLink>
            )}

            {(upTgtSubfolders.length > 0
              ? upTgtSubfolders
              : !data
                ? [
                    {
                      category_id: 'sub-1',
                      category_name: 'Topic Wise Test',
                      description: 'Chapter and topic-focused UP TGT Physical Education tests.',
                      test_count: 0,
                      question_count: 0,
                    },
                    {
                      category_id: 'sub-2',
                      category_name: 'Full Mock Test',
                      description: 'Complete exam-pattern UP TGT full-length CBT mock tests.',
                      test_count: 0,
                      question_count: 0,
                    },
                    {
                      category_id: 'sub-3',
                      category_name: 'Practice Set',
                      description: 'Structured UP TGT practice sets for daily accuracy drills.',
                      test_count: 0,
                      question_count: 0,
                    },
                  ]
                : []
            ).map((sub, idx) => {
              const nestedTopicCount = folderCounts.filter(
                (f) => f.parent_category_id === sub.category_id
              ).length;
              return (
                <CrawlLink
                  key={sub.category_id}
                  href={`/mock-tests?segment=${normalizeFolderSlug(sub.category_name)}`}
                  onNavigate={onNavigate}
                  className="group flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_2px_10px_rgba(26,29,61,0.03)] transition hover:border-[#8A1C7C] hover:shadow-md sm:p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#6B7280] tabular-nums">
                        {upTgtFolder?.category_name || 'UP TGT'} · {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F7F8FC] text-[#8A1C7C] group-hover:bg-[#FDF2FA]">
                        <Layers className="h-4 w-4" />
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-lg font-extrabold tracking-tight text-[#1A1D3D] group-hover:text-[#8A1C7C]">
                      {sub.category_name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#6B7280]">
                      {sub.description ||
                        'Curated bilingual Physical Education CBT tests with detailed explanations.'}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#F3F4F6] pt-3 text-xs font-semibold text-[#4B5563] tabular-nums">
                    <span>
                      {sub.test_count > 0
                        ? `${sub.test_count} ${sub.test_count === 1 ? 'Test' : 'Tests'} · ${
                            nestedTopicCount > 0
                              ? `${nestedTopicCount} Topics`
                              : `${sub.question_count} MCQs`
                          }`
                        : 'Open Folder'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#8A1C7C] transition-transform group-hover:translate-x-0.5" />
                  </div>
                </CrawlLink>
              );
            })}

            {extraRootFolders.map((extraRoot) => (
              <CrawlLink
                key={extraRoot.category_id}
                href={`/mock-tests?segment=${normalizeFolderSlug(extraRoot.category_name)}`}
                onNavigate={onNavigate}
                className="group flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_2px_10px_rgba(26,29,61,0.03)] transition hover:border-[#8A1C7C] hover:shadow-md sm:p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#8A1C7C]">
                      Exam Folder
                    </span>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FDF2FA] text-[#8A1C7C]">
                      <Target className="h-4 w-4" />
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-lg font-extrabold tracking-tight text-[#1A1D3D] group-hover:text-[#8A1C7C]">
                    {extraRoot.category_name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#6B7280]">
                    {extraRoot.description ||
                      'Structured bilingual Physical Education CBT test series.'}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#F3F4F6] pt-3 text-xs font-semibold text-[#4B5563] tabular-nums">
                  <span>
                    {extraRoot.test_count > 0
                      ? `${extraRoot.test_count} ${extraRoot.test_count === 1 ? 'Test' : 'Tests'} · ${extraRoot.question_count} MCQs`
                      : 'Open Folder'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#8A1C7C] transition-transform group-hover:translate-x-0.5" />
                </div>
              </CrawlLink>
            ))}
          </div>
        </div>
      </section>

      {/* 3b. Large Free Physical Education Mock Test Hub */}
      <section
        id="free-mock-tests"
        aria-label="Free Physical Education Mock Tests"
        className="border-y border-[#E5E7EB] bg-white py-12 sm:py-16 lg:py-20"
      >
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8">
          {/* Split Header Banner + Live Free Catalog Metrics */}
          <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-7">
              <p className="text-[11px] font-bold uppercase tracking-[0.11em] text-[#15803D] sm:text-xs">
                100% Free Access · 90-MCQ Full Paper + 3 Bilingual 10-Question Sets · +3 / -1 Pattern
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#1A1D3D] [text-wrap:balance] sm:text-[34px] lg:text-[40px] lg:leading-[1.12]">
                Free Physical Education Mock Test Hub
              </h2>
              <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-[#4B5563] sm:text-[15.5px]">
                Attempt our full 90-Question UP TGT Free Mock Test (270 Marks · 90 Minutes) alongside 3 dedicated 10-Question Bilingual Free Mock Sets (Sets 1, 2 &amp; 3 — 30 Marks · 10 Minutes each) on the +3 / -1 pattern in English &amp; हिन्दी.
              </p>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#D4E7DA] bg-[#F4FBF6] p-5 sm:p-6">
                <div className="grid grid-cols-3 divide-x divide-[#D4E7DA] text-center">
                  <div className="px-2">
                    <div className="text-2xl font-extrabold tracking-tight text-[#15803D] tabular-nums sm:text-3xl">
                      {allFreeTests.length > 0 ? allFreeTests.length : '4'}
                    </div>
                    <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4B5563]">
                      Free Tests
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-2xl font-extrabold tracking-tight text-[#1A1D3D] tabular-nums sm:text-3xl">
                      {totalFreeQuestions > 0 ? totalFreeQuestions : '120'}
                    </div>
                    <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4B5563]">
                      Free MCQs
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-2xl font-extrabold tracking-tight text-[#1A1D3D] tabular-nums sm:text-3xl">
                      +3 / -1
                    </div>
                    <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4B5563]">
                      Marking
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                  <CrawlLink
                    href={leadFreeSetPath}
                    onNavigate={onNavigate}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#166534] whitespace-nowrap"
                  >
                    <span>Start 90-MCQ Free Mock</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </CrawlLink>
                  <CrawlLink
                    href="/mock-tests?pricing=free"
                    onNavigate={onNavigate}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#C6DFCD] bg-white px-4 py-2.5 text-xs font-semibold text-[#1A1D3D] transition hover:border-[#15803D] hover:text-[#15803D] whitespace-nowrap shrink-0"
                  >
                    View Free Section
                  </CrawlLink>
                </div>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="mt-8">
              <LoadingSkeleton cards={3} />
            </div>
          ) : error ? (
            <div className="mt-8">
              <ErrorState message={error} onRetry={() => void loadHome()} />
            </div>
          ) : allFreeTests.length === 0 ? (
            <div className="mt-8">
              <EmptyState
                title="Free Mock Tests Loading"
                description="Published free Physical Education mock tests will appear here."
              />
            </div>
          ) : (
            <div className="mt-8 space-y-8 sm:mt-10">
              {featuredNinetyMock && (() => {
                const ninetyPath = `/mock-tests/${featuredNinetyMock.slug || featuredNinetyMock.exam_id}`;
                return (
                  <article className="group rounded-2xl border border-[#BFE0C9] bg-[#F7FCF9] p-6 transition hover:border-[#15803D] hover:bg-white hover:shadow-[0_14px_32px_rgba(21,128,61,0.08)] sm:p-8">
                    <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] font-bold uppercase tracking-[0.06em]">
                          <span className="text-[#15803D]">
                            Full 90-MCQ Paper · Q1–Q90 Exact Sequence
                          </span>
                          <span aria-hidden="true" className="text-[#9CA3AF]">·</span>
                          <span className="font-semibold text-[#4B5563]">
                            {featuredNinetyMock.language || 'English & Hindi'}
                          </span>
                        </div>
                        <h3 className="mt-2 text-xl font-extrabold tracking-[-0.02em] text-[#1A1D3D] transition-colors group-hover:text-[#15803D] sm:text-2xl">
                          <CrawlLink href={ninetyPath} onNavigate={onNavigate}>
                            {featuredNinetyMock.exam_name}
                          </CrawlLink>
                        </h3>
                        <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-[#4B5563]">
                          Complete 90-question bilingual UP TGT Physical Education mock test across History, Anatomy, Physiology, Kinesiology, Sports Medicine, Training, Measurement, Psychology, and Rules — preserving the exact Q1–Q90 sequence with instant bilingual explanations.
                        </p>
                      </div>

                      <div className="flex flex-col gap-4 lg:w-[380px] lg:shrink-0">
                        <div className="grid grid-cols-3 divide-x divide-[#D9E7DD] rounded-xl border border-[#DCEADE] bg-white py-3 text-center tabular-nums">
                          <div className="px-2">
                            <div className="text-lg font-extrabold text-[#1A1D3D]">
                              {featuredNinetyMock.question_count}
                            </div>
                            <div className="text-[10.5px] font-medium text-[#6B7280]">Questions</div>
                          </div>
                          <div className="px-2">
                            <div className="text-lg font-extrabold text-[#15803D]">
                              {featuredNinetyMock.total_marks}
                            </div>
                            <div className="text-[10.5px] font-medium text-[#6B7280]">
                              Marks (+{featuredNinetyMock.default_marks} / -{featuredNinetyMock.negative_marks})
                            </div>
                          </div>
                          <div className="px-2">
                            <div className="text-lg font-extrabold text-[#1A1D3D]">
                              {featuredNinetyMock.duration_minutes}m
                            </div>
                            <div className="text-[10.5px] font-medium text-[#6B7280]">Duration</div>
                          </div>
                        </div>

                        <CrawlLink
                          href={ninetyPath}
                          onNavigate={onNavigate}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] px-5 py-2.5 text-[13.5px] font-bold text-white transition hover:bg-[#166534] whitespace-nowrap"
                        >
                          <span>Start 90-MCQ Free Mock</span>
                          <ArrowRight className="h-4 w-4 shrink-0" />
                        </CrawlLink>
                      </div>
                    </div>
                  </article>
                );
              })()}

              {tenQuestionFreeSets.length > 0 && (
                <div>
                  <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                    <div>
                      <h3 className="text-lg font-bold tracking-[-0.015em] text-[#1A1D3D] sm:text-xl">
                        3 Bilingual 10-Question Free Mock Sets (Sets 1, 2 &amp; 3)
                      </h3>
                      <p className="mt-0.5 text-xs text-[#4B5563] sm:text-[13px]">
                        10 questions per set (+3 marks per right answer = 30 Marks, -1 negative marking) in English &amp; हिन्दी · Target: TGT, PGT, KVS, NVS, DSSSB &amp; EMRS.
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#15803D] tabular-nums whitespace-nowrap shrink-0">
                      10 Questions · 30 Marks (+3 / -1) · 10 Minutes Each
                    </span>
                  </div>

                  <div className="grid gap-5 lg:grid-cols-3">
                    {tenQuestionFreeSets.map((test, idx) => {
                      const info = TEN_QUESTION_SET_HIGHLIGHTS[test.exam_id];
                      const targetPath = `/mock-tests/${test.slug || test.exam_id}`;
                      return (
                        <article
                          key={test.exam_id}
                          className="group flex flex-col justify-between rounded-2xl border border-[#DCE4EE] bg-[#FAFBFD] p-6 transition hover:border-[#15803D] hover:bg-white hover:shadow-[0_14px_32px_rgba(21,128,61,0.08)] sm:p-7"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 text-[11.5px]">
                              <span className="font-bold uppercase tracking-[0.06em] text-[#15803D]">
                                {info?.setLabel ?? `Set ${idx + 1} · ${test.total_marks} Marks`}
                              </span>
                              <span className="font-semibold text-[#4B5563]">
                                {test.language || 'English & Hindi'}
                              </span>
                            </div>

                            <h4 className="mt-2.5 text-lg font-extrabold leading-snug tracking-[-0.02em] text-[#1A1D3D] transition-colors group-hover:text-[#15803D] sm:text-[19px]">
                              <CrawlLink href={targetPath} onNavigate={onNavigate}>
                                {test.exam_name}
                              </CrawlLink>
                            </h4>

                            <p className="mt-2 text-[12.5px] leading-relaxed text-[#4B5563]">
                              {info?.topics ?? test.short_description}
                            </p>

                            <div className="mt-5 grid grid-cols-3 divide-x divide-[#E5E7EB] rounded-xl border border-[#EAECEF] bg-white py-3 text-center tabular-nums">
                              <div className="px-2">
                                <div className="text-base font-extrabold text-[#1A1D3D]">
                                  {test.question_count}
                                </div>
                                <div className="text-[10.5px] font-medium text-[#6B7280]">Questions</div>
                              </div>
                              <div className="px-2">
                                <div className="text-base font-extrabold text-[#15803D]">
                                  {test.total_marks}
                                </div>
                                <div className="text-[10.5px] font-medium text-[#6B7280]">
                                  Marks (+{test.default_marks} / -{test.negative_marks})
                                </div>
                              </div>
                              <div className="px-2">
                                <div className="text-base font-extrabold text-[#1A1D3D]">
                                  {test.duration_minutes}m
                                </div>
                                <div className="text-[10.5px] font-medium text-[#6B7280]">Duration</div>
                              </div>
                            </div>
                          </div>

                          <div className="mt-6">
                            <CrawlLink
                              href={targetPath}
                              onNavigate={onNavigate}
                              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] px-5 py-2.5 text-[13px] font-bold text-white transition hover:bg-[#166534] whitespace-nowrap"
                            >
                              <span>Start 10-Question Free Test</span>
                              <ArrowRight className="h-4 w-4 shrink-0" />
                            </CrawlLink>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 4. Quick-Access Category Box (Segmented Tabs on Mobile, 4-Column Grid on Tablet/Desktop) */}
      <section className="pb-8 pt-1 sm:pb-12 sm:pt-2">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 shadow-[0_4px_18px_rgba(26,29,61,0.04)] sm:p-6">
            {/* Mobile compact segmented view */}
            <div className="md:hidden">
              <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#F3F4F6] p-1">
                {quickCategoryGroups.map((group, gIdx) => {
                  const active = mobileQuickGroup === gIdx;
                  return (
                    <button
                      key={group.heading}
                      type="button"
                      onClick={() => setMobileQuickGroup(gIdx)}
                      className={`min-h-[38px] rounded-lg px-1.5 py-1.5 text-center text-[11px] font-semibold whitespace-nowrap truncate transition ${
                        active
                          ? 'bg-white text-[#8A1C7C] shadow-xs'
                          : 'text-[#4B5563] hover:text-[#1A1D3D]'
                      }`}
                    >
                      {group.mobileLabel}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                {quickCategoryGroups[mobileQuickGroup]?.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <CrawlLink
                      key={item.label}
                      href={item.href}
                      onNavigate={onNavigate}
                      className="group relative flex min-h-[70px] flex-col items-center justify-center rounded-xl border border-[#F3F4F6] bg-[#FAFAFC] p-2 text-center transition active:scale-[0.98] hover:border-[#F3D1EC] hover:bg-[#FDF2FA]/60"
                    >
                      {item.tag && (
                        <span className="absolute top-1 right-1 rounded bg-[#8A1C7C] px-1 py-[1px] text-[8.5px] font-bold uppercase tracking-wide text-white">
                          {item.tag}
                        </span>
                      )}
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.tint}`}
                      >
                        <Icon className="h-[17px] w-[17px]" />
                      </span>
                      <span className="mt-1.5 text-[11px] font-semibold leading-tight text-[#374151]">
                        {item.label}
                      </span>
                    </CrawlLink>
                  );
                })}
              </div>
            </div>

            {/* Tablet & Desktop 4-Column Quick-Access Box */}
            <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-6 lg:divide-x lg:divide-[#EAECEF]">
              {quickCategoryGroups.map((group, gIdx) => (
                <div key={group.heading} className={gIdx > 0 ? 'lg:pl-6' : ''}>
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-[14.5px] font-bold text-[#1A1D3D]">{group.heading}</h2>
                    <span className="text-[11px] text-[#6B7280]">{group.sub}</span>
                  </div>
                  <div className="mt-3.5 grid grid-cols-3 gap-2.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <CrawlLink
                          key={item.label}
                          href={item.href}
                          onNavigate={onNavigate}
                          className="group relative flex flex-col items-center rounded-xl border border-transparent p-2 text-center transition hover:border-[#F3D1EC] hover:bg-[#FDF2FA]/60"
                        >
                          {item.tag && (
                            <span className="absolute -top-1 right-1 rounded bg-[#8A1C7C] px-1.5 py-[1px] text-[9px] font-bold uppercase tracking-wide text-white">
                              {item.tag}
                            </span>
                          )}
                          <span
                            className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.tint} transition-transform group-hover:scale-105`}
                          >
                            <Icon className="h-[18px] w-[18px]" />
                          </span>
                          <span className="mt-1.5 text-[11.5px] font-semibold leading-tight text-[#374151] group-hover:text-[#8A1C7C]">
                            {item.label}
                          </span>
                        </CrawlLink>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Newly Added Live Sets Quick Launch */}
          {!loading && !error && liveTestsList.length > 0 && (
            <div className="mt-8 sm:mt-10">
              <div className="mb-3.5 flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-bold text-[#1A1D3D] sm:text-[17px]">
                  Latest Live {upTgtFolder?.category_name || 'UP TGT'} Sets
                </h3>
                <CrawlLink
                  href={
                    upTgtFolder
                      ? `/mock-tests?segment=${normalizeFolderSlug(upTgtFolder.category_name)}`
                      : '/mock-tests'
                  }
                  onNavigate={onNavigate}
                  className="text-xs font-semibold text-[#8A1C7C] hover:underline whitespace-nowrap shrink-0"
                >
                  View all {upTgtCount} tests →
                </CrawlLink>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
                {liveTestsList.map((test) => (
                  <TestCard
                    key={test.exam_id}
                    test={test}
                    onViewTest={(slug) => onNavigate(`/mock-tests/${slug}`)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5. Popular Mock Tests & Exam Packages */}
      <section className="border-t border-[#E5E7EB] bg-white py-9 sm:py-14">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:mb-8 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#8A1C7C] sm:text-xs">
                India’s First Physical Education CBT Test Series
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-[-0.025em] text-[#1A1D3D] sm:mt-1.5 sm:text-[28px]">
                Popular Mock Tests &amp; Exam Packages
              </h2>
              <p className="mt-1 text-[13px] text-[#4B5563] sm:text-sm">
                Real NTA-format bilingual CBT mock tests and structured test series built exclusively for Physical Education aspirants across India.
              </p>
            </div>
            <CrawlLink
              href="/mock-tests"
              onNavigate={onNavigate}
              className="inline-flex min-h-[40px] items-center gap-1.5 self-start rounded-lg border border-[#F3D1EC] bg-[#FDF2FA] px-4 py-2 text-xs font-semibold text-[#8A1C7C] transition hover:bg-[#8A1C7C] hover:text-white sm:self-auto whitespace-nowrap shrink-0"
            >
              View All Mock Tests
              <ArrowRight className="h-3.5 w-3.5" />
            </CrawlLink>
          </div>

          {loading ? (
            <LoadingSkeleton cards={4} />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadHome()} />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {(data?.featured_tests ?? []).map((test) => (
                <TestCard
                  key={test.exam_id}
                  test={test}
                  onViewTest={(slug) => onNavigate(`/mock-tests/${slug}`)}
                />
              ))}

              {/* Fill remaining slots up to 4 columns with structured Exam Track Packages */}
              {EXAM_TRACK_PACKAGES.slice(
                0,
                Math.max(0, 4 - (data?.featured_tests.length ?? 0))
              ).map((pkg) => (
                <article
                  key={pkg.title}
                  className="group flex flex-col rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_2px_10px_rgba(26,29,61,0.04)] transition hover:border-[#D6A6CF] hover:shadow-[0_10px_28px_rgba(26,29,61,0.08)]"
                >
                  <span className={`text-[11px] font-bold uppercase tracking-[0.07em] ${pkg.badgeColor}`}>
                    {pkg.badge}
                  </span>
                  <h3 className="mt-1.5 text-[16.5px] font-bold leading-snug tracking-[-0.015em] text-[#1A1D3D]">
                    {pkg.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#6B7280]">{pkg.subtitle}</p>

                  <ul className="mt-4 space-y-2 border-t border-[#F3F4F6] pt-3.5 text-[12.5px] text-[#374151]">
                    {pkg.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto pt-5">
                    <CrawlLink
                      href={pkg.href}
                      onNavigate={onNavigate}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#F3D1EC] bg-[#FDF2FA] px-4 py-2.5 text-[13px] font-semibold text-[#8A1C7C] transition group-hover:border-[#8A1C7C] group-hover:bg-[#8A1C7C] group-hover:text-white"
                    >
                      {pkg.ctaLabel}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </CrawlLink>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Extra recently added mock tests if > 1 published */}
          {extraLatestTests.length > 0 && (
            <div className="mt-10 border-t border-[#EAECEF] pt-10">
              <div className="mb-5 flex items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-[#1A1D3D]">Latest Published Mock Tests</h3>
                <CrawlLink
                  href="/mock-tests?sort=latest"
                  onNavigate={onNavigate}
                  className="text-xs font-semibold text-[#8A1C7C] hover:underline"
                >
                  See all latest →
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
          )}
        </div>
      </section>

      {/* 5. Guidely-Style "All-in-One Package" Dark Showcase Split Section */}
      <section className="border-t border-[#E5E7EB] bg-[#F7F8FC] py-10 sm:py-16">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8">
          <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-8">
            {/* Left Sleek Dark Midnight-Navy to Plum Showcase Card */}
            <div className="lg:col-span-5">
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1A1D3D] via-[#3A1554] to-[#7A186F] p-5 text-white shadow-[0_18px_40px_rgba(26,29,61,0.22)] sm:rounded-3xl sm:p-8">
                <div
                  className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-[#2563EB]/25 blur-2xl"
                  aria-hidden="true"
                />
                <div className="relative">
                  <div className="flex items-center gap-3">
                    <BrandMark className="h-9 w-9" inverted />
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#FACC15]">
                        India’s 1st PE Real-CBT Suite
                      </div>
                      <div className="text-lg font-bold text-white">The Physical Education</div>
                    </div>
                  </div>

                  <p className="mt-3 text-[13px] leading-relaxed text-white/85 sm:mt-4 sm:text-sm">
                    India’s first dedicated Physical Education test series platform with a real NTA Computer-Based Test (CBT) interface—bilingual mocks, topic drills, and deep score analytics in one place.
                  </p>

                  <div className="mt-4 grid gap-2 sm:mt-6 sm:space-y-0 sm:gap-3">
                    {[
                      { icon: FileText, text: `${flagshipTest?.question_count ?? 125}-Question Full-Length Bilingual CBT` },
                      { icon: Languages, text: 'Seamless English & हिन्दी Question Toggle' },
                      { icon: ShieldCheck, text: 'Server-Verified Scoring & Instant Solutions' },
                      { icon: Clock, text: '24×7 Web & Mobile Practice with Auto-Save' },
                    ].map((row) => {
                      const Icon = row.icon;
                      return (
                        <div
                          key={row.text}
                          className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-[12.5px] font-medium text-white backdrop-blur-xs sm:px-4 sm:py-2.5 sm:text-[13px]"
                        >
                          <Icon className="h-4 w-4 shrink-0 text-[#FACC15]" />
                          <span>{row.text}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Clean Feature Breakdown */}
            <div className="lg:col-span-7">
              <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#8A1C7C] sm:text-xs">
                Exam-Ready Preparation Ecosystem
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-[-0.025em] text-[#1A1D3D] sm:mt-1.5 sm:text-[32px]">
                Get Complete Preparation for Every Physical Education Exam
              </h2>
              <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[#4B5563] sm:mt-2.5 sm:text-sm">
                Quality content, smarter CBT practice, and authentic NTA exam timing—engineered for speed, zero lag on every question click, and persistent student accounts.
              </p>

              <div className="mt-5 grid gap-4 sm:mt-7 sm:grid-cols-2 sm:gap-5">
                {[
                  {
                    icon: FileText,
                    title: 'Full-Length & Sectional Mocks',
                    desc: 'Practice real 120-minute CBT papers divided into balanced 25-question sections with negative marking.',
                  },
                  {
                    icon: BookOpen,
                    title: 'Topic-Wise MCQ Practice',
                    desc: 'Drill Anatomy, Physiology, Biomechanics, Sports Training, and Test & Measurement at your own pace.',
                  },
                  {
                    icon: BarChart3,
                    title: 'Section-Wise Score Analytics',
                    desc: 'Review every attempted question with correct answer keys, accuracy breakdowns, and detailed explanations.',
                  },
                  {
                    icon: Compass,
                    title: 'Zero-Lag Exam Experience',
                    desc: 'Instant 0 ms question switching, reliable mobile exam controls, and automatic response saving.',
                  },
                ].map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div key={feat.title} className="flex items-start gap-3 sm:gap-3.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2FA] border border-[#F3D1EC] text-[#8A1C7C] sm:h-10 sm:w-10">
                        <Icon className="h-[17px] w-[17px] sm:h-[18px] sm:w-[18px]" />
                      </span>
                      <div>
                        <h3 className="text-[14px] font-bold text-[#1A1D3D] sm:text-[14.5px]">{feat.title}</h3>
                        <p className="mt-0.5 text-[12px] leading-relaxed text-[#4B5563] sm:mt-1 sm:text-[12.5px]">{feat.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:mt-8 sm:gap-3">
                <CrawlLink
                  href={freeMockPath}
                  onNavigate={onNavigate}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#8A1C7C] px-5 py-2.5 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#6E1463] sm:px-6 sm:py-3 sm:text-sm"
                >
                  Start Free Mock Test
                  <ArrowRight className="h-4 w-4" />
                </CrawlLink>
                <CrawlLink
                  href="/physical-education-exams"
                  onNavigate={onNavigate}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#D1D5DB] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] sm:px-5 sm:py-3 sm:text-sm"
                >
                  View Syllabus Guide
                </CrawlLink>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Subject-Wise Preparation Grid */}
      <section className="border-t border-[#E5E7EB] bg-white py-9 sm:py-14">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:mb-8 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#2563EB] sm:text-xs">
                Structured Physical Education Syllabus
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-[-0.025em] text-[#1A1D3D] sm:mt-1.5 sm:text-[28px]">
                Subject-Wise Preparation
              </h2>
              <p className="mt-1 text-[13px] text-[#4B5563] sm:text-sm">
                Strengthen your command across every core Physical Education and Sports Science domain.
              </p>
            </div>
            <CrawlLink
              href="/practice-questions"
              onNavigate={onNavigate}
              className="inline-flex min-h-[40px] items-center gap-1.5 self-start rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2 text-xs font-semibold text-[#1D4ED8] transition hover:bg-[#2563EB] hover:text-white sm:self-auto whitespace-nowrap shrink-0"
            >
              Explore All Subjects
              <ArrowRight className="h-3.5 w-3.5" />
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

      {/* 7. Why The Physical Education? + Founder Khilesh Sethiya Spotlight */}
      <section className="border-t border-[#E5E7EB] bg-[#F7F8FC] py-10 sm:py-16">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#8A1C7C] sm:text-xs">
              Why The Physical Education?
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-[-0.025em] text-[#1A1D3D] [text-wrap:balance] sm:mt-1.5 sm:text-[32px]">
              India’s First Physical Education-Based Test Series Platform with Real CBT Format
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-[13px] text-[#4B5563] sm:text-sm">
              Purpose-built for Physical Education aspirants—combining authentic NTA CBT exam simulation, academic depth, and live bilingual English &amp; हिन्दी support.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3.5 sm:mt-10 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
            {WHY_PLATFORM_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="flex flex-row items-start gap-3.5 rounded-2xl border border-[#E5E7EB] bg-white p-4 text-left shadow-[0_3px_12px_rgba(26,29,61,0.04)] sm:flex-col sm:items-center sm:p-6 sm:text-center"
                >
                  <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl sm:h-14 sm:w-14 sm:rounded-2xl ${card.bg} ${card.color}`}>
                    <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[14.5px] font-bold text-[#1A1D3D] sm:mt-1 sm:text-[15.5px]">{card.title}</h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-[#4B5563] sm:mt-2 sm:text-[13px]">{card.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Founder Khilesh Sethiya Academic Trust Card */}
          <div className="mt-7 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_4px_18px_rgba(26,29,61,0.05)] sm:mt-10">
            <div className="grid items-center lg:grid-cols-12">
              <div className="p-5 sm:p-8 lg:col-span-8">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#8A1C7C]">
                  Meet Our Founder &amp; Academic Mentor
                </p>
                <h3 className="mt-2 text-xl font-bold tracking-[-0.02em] text-[#1A1D3D] sm:text-2xl">
                  Khilesh Sethiya — Founder, The Physical Education
                </h3>
                <p className="mt-1 text-xs font-semibold text-[#2563EB]">
                  B.P.Ed., M.P.Ed., Pursuing Ph.D. in Physical Education · UGC NET Qualified
                </p>
                <p className="mt-2.5 text-[13px] leading-relaxed text-[#4B5563] sm:mt-3 sm:text-sm">
                  With a strong academic foundation and hands-on experience in UGC NET, TGT, and PGT Physical Education recruitment examinations, Khilesh Sethiya founded The Physical Education to provide quality, affordable, and exam-oriented preparation resources to aspirants across India.
                </p>
                <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-[#1A1D3D] sm:mt-4 sm:gap-x-5 sm:gap-y-2">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                    Bilingual Study Materials
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                    Exam-Focused Mock Series
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                    Prepare Smart. Practice More. Achieve Success.
                  </span>
                </div>
              </div>
              <div className="flex h-full flex-col justify-center border-t border-[#EAECEF] bg-gradient-to-br from-[#FDF2FA] to-[#EFF6FF] p-5 sm:p-8 lg:col-span-4 lg:border-t-0 lg:border-l">
                <div className="text-xs font-bold uppercase tracking-[0.08em] text-[#8A1C7C]">
                  Our Mission &amp; Vision
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#374151] sm:text-[13px]">
                  Empowering Physical Education aspirants across India through authentic CBT mock tests, topic-wise practice MCQs, and clear academic guidance.
                </p>
                <CrawlLink
                  href="/about-us"
                  onNavigate={onNavigate}
                  className="mt-4 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#1A1D3D] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#8A1C7C] sm:mt-5"
                >
                  Read Founder Profile &amp; Mission
                  <ArrowRight className="h-3.5 w-3.5" />
                </CrawlLink>
              </div>
            </div>
          </div>

          {/* 4-Metric Trust Strip */}
          <div className="mt-6 grid grid-cols-2 gap-3.5 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:mt-8 sm:grid-cols-4 sm:gap-4 sm:p-6">
            <div className="flex flex-col items-center text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF2FA] text-[#8A1C7C] sm:h-11 sm:w-11">
                <HelpCircle className="h-5 w-5" />
              </span>
              <div className="mt-2 text-lg font-extrabold text-[#1A1D3D] tabular-nums sm:mt-2.5 sm:text-xl">
                {approvedCount > 0 ? `${approvedCount}+` : 'Bilingual'}
              </div>
              <div className="text-[11px] font-medium text-[#6B7280] sm:text-xs">
                {approvedCount > 0 ? 'Verified Bilingual MCQs' : 'English & हिन्दी CBT'}
              </div>
            </div>
            <div className="flex flex-col items-center text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] sm:h-11 sm:w-11">
                <Layers className="h-5 w-5" />
              </span>
              <div className="mt-2 text-lg font-extrabold text-[#1A1D3D] tabular-nums sm:mt-2.5 sm:text-xl">
                {flagshipTest?.section_count ?? 5} Sections
              </div>
              <div className="text-[11px] font-medium text-[#6B7280] sm:text-xs">Structured Exam Blueprint</div>
            </div>
            <div className="flex flex-col items-center text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFFBEB] text-[#D97706] sm:h-11 sm:w-11">
                <Clock className="h-5 w-5" />
              </span>
              <div className="mt-2 text-lg font-extrabold text-[#1A1D3D] tabular-nums sm:mt-2.5 sm:text-xl">
                {flagshipTest?.duration_minutes ?? 120} Min
              </div>
              <div className="text-[11px] font-medium text-[#6B7280] sm:text-xs">Timed NTA CBT Engine</div>
            </div>
            <div className="flex flex-col items-center text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0F766E] sm:h-11 sm:w-11">
                <Award className="h-5 w-5" />
              </span>
              <div className="mt-2 text-lg font-extrabold text-[#1A1D3D] tabular-nums sm:mt-2.5 sm:text-xl">
                8+ Exams
              </div>
              <div className="text-[11px] font-medium text-[#6B7280] sm:text-xs">NET, TGT, PGT, B.P.Ed, M.P.Ed</div>
            </div>
          </div>
        </div>
      </section>

      {/* 7.5 Refer Friends & Earn Coins Highlight */}
      <section className="border-t border-[#E5E7EB] bg-white py-9 sm:py-14">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-3xl border border-[#F3D1EC] bg-gradient-to-br from-[#FDF2FA] via-white to-[#EFF6FF] p-5 shadow-[0_6px_24px_rgba(138,28,124,0.08)] sm:p-9">
            <div className="grid items-center gap-7 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-3.5">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.09em] text-[#8A1C7C]">
                  <Gift className="h-4 w-4" />
                  <span>Refer &amp; Earn Coins · 1 Coin = ₹1 Discount</span>
                </div>
                <h2 className="text-xl font-bold tracking-[-0.025em] text-[#1A1D3D] sm:text-[30px] leading-tight">
                  Share Your Personal Referral ID &amp; Unlock Mock Tests with Coins
                </h2>
                <p className="max-w-2xl text-[13.5px] leading-relaxed text-[#4B5563] sm:text-sm">
                  Every registered student automatically receives a permanent Referral ID (for example <span className="font-mono font-bold text-[#8A1C7C]">TPE••••••</span>). Invite your B.P.Ed., M.P.Ed., UP TGT, or UGC NET batchmates and redeem Coins directly at checkout.
                </p>

                <div className="grid gap-3 pt-2 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-[#8A1C7C]">1. Signup Bonus</div>
                    <div className="mt-1 text-base font-extrabold text-[#1A1D3D] tabular-nums">+10 Coins Each</div>
                    <p className="mt-0.5 text-[11.5px] text-[#5F6368]">Both you and your friend earn Coins on signup.</p>
                  </div>
                  <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-[#2563EB]">2. Pass Upgrade</div>
                    <div className="mt-1 text-base font-extrabold text-[#1A1D3D] tabular-nums">+80 to +125 Coins</div>
                    <p className="mt-0.5 text-[11.5px] text-[#5F6368]">Earned when your friend buys UP TGT or All-Exam Pass.</p>
                  </div>
                  <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-[#15803D]">3. Instant Checkout</div>
                    <div className="mt-1 text-base font-extrabold text-[#1A1D3D] tabular-nums">100% Redeemable</div>
                    <p className="mt-0.5 text-[11.5px] text-[#5F6368]">Use Coins for full or partial checkout discounts.</p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-2xl border border-[#E5B8DE] bg-white p-5 sm:p-6 shadow-sm">
                  <div className="flex items-center justify-between gap-2 border-b border-[#F3F4F6] pb-3.5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF2FA] text-[#8A1C7C]">
                        <Coins className="h-5 w-5" />
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-[#6B7280]">Every Student Gets</div>
                        <div className="text-sm font-bold text-[#1A1D3D]">Unique Permanent Referral ID</div>
                      </div>
                    </div>
                    <Share2 className="h-4 w-4 text-[#8A1C7C]" />
                  </div>

                  <ul className="mt-4 space-y-2.5 text-[12.5px] text-[#374151]">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                      <span>Stored permanently in your student account and referral ledger</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                      <span>One-click WhatsApp share &amp; auto-filled referral invite link</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                      <span>Live coin wallet balance &amp; transaction history</span>
                    </li>
                  </ul>

                  <div className="mt-5 flex flex-wrap gap-2.5">
                    <CrawlLink
                      href="/refer"
                      onNavigate={onNavigate}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#6E1463] whitespace-nowrap"
                    >
                      {user ? 'View My Referral ID' : 'Get My Referral ID'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </CrawlLink>
                    {!user && (
                      <CrawlLink
                        href="/register"
                        onNavigate={onNavigate}
                        className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-[#D1D5DB] bg-white px-4 py-2.5 text-xs font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] whitespace-nowrap"
                      >
                        Register Free
                      </CrawlLink>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Full-Width Plum-Navy CTA Banner */}
      <section className="bg-gradient-to-r from-[#8A1C7C] via-[#5E1A75] to-[#1A1D3D] py-9 text-white sm:py-12">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="text-xl font-bold tracking-[-0.025em] [text-wrap:balance] sm:text-3xl">
            Practice on India’s First Real-CBT Physical Education Platform
          </h2>
          <p className="mt-2 text-[13px] text-white/85 sm:mt-2.5 sm:text-base">
            Experience real exam-hall CBT testing for UGC NET, TGT, PGT, and B.P.Ed./M.P.Ed. entrances. Prepare Smart. Practice More. Achieve Success.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:mt-6 sm:gap-3">
            <CrawlLink
              href={user ? '/dashboard' : '/register'}
              onNavigate={onNavigate}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-white px-6 py-2.5 text-[13px] font-bold text-[#8A1C7C] shadow-md transition hover:bg-[#FDF2FA] sm:px-7 sm:py-3 sm:text-sm"
            >
              {user ? 'Open Student Dashboard' : 'Sign Up Free Now'}
              <ArrowRight className="h-4 w-4" />
            </CrawlLink>
            <CrawlLink
              href={freeMockPath}
              onNavigate={onNavigate}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-white/35 bg-white/10 px-5 py-2.5 text-[13px] font-semibold text-white transition hover:bg-white/20 sm:px-6 sm:py-3 sm:text-sm"
            >
              Try Free 125-Q Mock Test
            </CrawlLink>
          </div>
        </div>
      </section>

      {/* 9. Categorized Exam Directory & Quick Access Cards */}
      <section className="border-b border-[#E5E7EB] bg-white py-9 sm:py-14">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="grid gap-5 sm:grid-cols-2 sm:gap-6 lg:col-span-8 lg:grid-cols-3">
              <div>
                <h3 className="flex items-center gap-2 text-[14px] font-bold text-[#1A1D3D]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FDF2FA] text-[#8A1C7C]">
                    <GraduationCap className="h-4 w-4" />
                  </span>
                  UGC NET &amp; SET
                </h3>
                <ul className="mt-3 space-y-2 text-[12.5px] text-[#4B5563]">
                  <li>
                    <CrawlLink href="/physical-education-exams" onNavigate={onNavigate} className="hover:text-[#8A1C7C]">
                      • UGC NET Paper 2 Physical Education
                    </CrawlLink>
                  </li>
                  <li>
                    <CrawlLink href="/mock-tests" onNavigate={onNavigate} className="hover:text-[#8A1C7C]">
                      • UGC NET Bilingual CBT Mock Tests
                    </CrawlLink>
                  </li>
                  <li>
                    <CrawlLink href="/physical-education-exams" onNavigate={onNavigate} className="hover:text-[#8A1C7C]">
                      • State SET Physical Education
                    </CrawlLink>
                  </li>
                  <li>
                    <CrawlLink href="/practice-questions" onNavigate={onNavigate} className="hover:text-[#8A1C7C]">
                      • Research &amp; Statistics PE MCQs
                    </CrawlLink>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="flex items-center gap-2 text-[14px] font-bold text-[#1A1D3D]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                    <Award className="h-4 w-4" />
                  </span>
                  TGT &amp; PGT Recruitment
                </h3>
                <ul className="mt-3 space-y-2 text-[12.5px] text-[#4B5563]">
                  <li>
                    <CrawlLink href="/mock-tests" onNavigate={onNavigate} className="hover:text-[#8A1C7C]">
                      • KVS TGT Physical &amp; Health Education
                    </CrawlLink>
                  </li>
                  <li>
                    <CrawlLink href="/mock-tests" onNavigate={onNavigate} className="hover:text-[#8A1C7C]">
                      • NVS PGT Physical Education
                    </CrawlLink>
                  </li>
                  <li>
                    <CrawlLink href="/mock-tests" onNavigate={onNavigate} className="hover:text-[#8A1C7C]">
                      • DSSSB Physical Education Teacher (PET)
                    </CrawlLink>
                  </li>
                  <li>
                    <CrawlLink href="/physical-education-exams" onNavigate={onNavigate} className="hover:text-[#8A1C7C]">
                      • UP TGT / PGT &amp; HTET / Rajasthan PTI
                    </CrawlLink>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="flex items-center gap-2 text-[14px] font-bold text-[#1A1D3D]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
                    <BookOpen className="h-4 w-4" />
                  </span>
                  Entrances &amp; Core Units
                </h3>
                <ul className="mt-3 space-y-2 text-[12.5px] text-[#4B5563]">
                  <li>
                    <CrawlLink href="/physical-education-india" onNavigate={onNavigate} className="hover:text-[#8A1C7C]">
                      • Physical Education in India Guide
                    </CrawlLink>
                  </li>
                  <li>
                    <CrawlLink href="/physical-education-exams" onNavigate={onNavigate} className="hover:text-[#8A1C7C]">
                      • B.P.Ed., M.P.Ed. &amp; CUET PG Prep
                    </CrawlLink>
                  </li>
                  <li>
                    <CrawlLink href="/practice-questions?search=Anatomy" onNavigate={onNavigate} className="hover:text-[#8A1C7C]">
                      • Anatomy &amp; Exercise Physiology
                    </CrawlLink>
                  </li>
                  <li>
                    <CrawlLink href="/practice-questions?search=Biomechanics" onNavigate={onNavigate} className="hover:text-[#8A1C7C]">
                      • Kinesiology, Biomechanics &amp; Training
                    </CrawlLink>
                  </li>
                </ul>
              </div>
            </div>

            {/* Right Quick Access Cards */}
            <div className="space-y-3 lg:col-span-4">
              <div className="text-xs font-bold uppercase tracking-[0.08em] text-[#6B7280]">
                Quick Access
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                {[
                  {
                    icon: FileText,
                    bg: 'bg-[#FDF2FA] text-[#8A1C7C]',
                    title: 'Free 125-Q Bilingual Mock',
                    sub: 'Attempt full NTA CBT exam now',
                    href: freeMockPath,
                  },
                  {
                    icon: HelpCircle,
                    bg: 'bg-[#EFF6FF] text-[#2563EB]',
                    title: 'Topic-Wise Practice Quiz',
                    sub: 'Instant answer keys & explanations',
                    href: '/practice-questions',
                  },
                  {
                    icon: BarChart3,
                    bg: 'bg-[#ECFDF5] text-[#0F766E]',
                    title: 'Score Reports & Analytics',
                    sub: 'Track section accuracy over time',
                    href: user ? '/results' : '/login?next=%2Fresults',
                  },
                ].map((qa) => {
                  const Icon = qa.icon;
                  return (
                    <CrawlLink
                      key={qa.title}
                      href={qa.href}
                      onNavigate={onNavigate}
                      className="flex min-h-[58px] items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] p-3 transition hover:border-[#F3D1EC] hover:bg-white"
                    >
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${qa.bg}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[#1A1D3D]">{qa.title}</div>
                        <div className="text-[11.5px] text-[#6B7280]">{qa.sub}</div>
                      </div>
                      <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-[#9CA3AF]" />
                    </CrawlLink>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 9b. Daily Challenge, Weekly Leaderboard & Exam Passes */}
      <section className="border-t border-[#EAECEF] bg-white py-9 sm:py-12">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#8A1C7C]">
                Daily Practice &amp; Passes
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-[-0.025em] text-[#1A1D3D] sm:text-[26px]">
                Daily Challenge, Weekly Leaderboard &amp; Transparent Plans
              </h2>
            </div>
            <CrawlLink
              href="/pricing"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8A1C7C] hover:underline sm:text-sm"
            >
              Compare All Plans
              <ArrowRight className="h-4 w-4" />
            </CrawlLink>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <CrawlLink
              href="/daily-challenge"
              onNavigate={onNavigate}
              className="group flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#F7F8FC] p-5 transition hover:border-[#8A1C7C] hover:bg-white"
            >
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8A1C7C]">
                  <Flame className="h-4 w-4" />
                  Daily Questions Challenge
                </div>
                <h3 className="mt-2 text-base font-bold text-[#1A1D3D]">
                  10 Free Qs/Day · Paid Gets 20
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
                  Fresh bilingual Physical Education MCQs every day at 12 AM IST with instant explanations and streak bonuses.
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#8A1C7C]">
                Attempt Today&apos;s Challenge <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </div>
            </CrawlLink>

            <CrawlLink
              href="/leaderboard"
              onNavigate={onNavigate}
              className="group flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#F7F8FC] p-5 transition hover:border-[#8A1C7C] hover:bg-white"
            >
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1A1D3D]">
                  <Trophy className="h-4 w-4 text-[#8A1C7C]" />
                  Weekly Leaderboard
                </div>
                <h3 className="mt-2 text-base font-bold text-[#1A1D3D]">
                  Mon–Sun All-India Rankings
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
                  Earn +10 pts per correct answer plus consecutive-day streak bonuses and track your live rank across India.
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#1A1D3D] group-hover:text-[#8A1C7C]">
                View Weekly Standings <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </div>
            </CrawlLink>

            <CrawlLink
              href="/pricing"
              onNavigate={onNavigate}
              className="group flex flex-col justify-between rounded-2xl border border-[#F2D6EE] bg-[#FDF2FA] p-5 transition hover:border-[#8A1C7C]"
            >
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8A1C7C]">
                  <Sparkles className="h-4 w-4" />
                  Exam Passes &amp; Comparison
                </div>
                <h3 className="mt-2 text-base font-bold text-[#1A1D3D]">
                  UP TGT (₹279) &amp; All Exam Pass (₹499)
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
                  Compare Free, UP TGT Pass, and All Exam Test Pass side by side. Instant Cashfree UPI &amp; coupon activation.
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#8A1C7C]">
                See Pricing &amp; Feature Compare <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </div>
            </CrawlLink>
          </div>
        </div>
      </section>

      {/* 10. Frequently Asked Questions */}
      <section className="bg-[#F7F8FC] py-9 sm:py-14">
        <div className="mx-auto max-w-3xl px-3.5 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#8A1C7C] sm:text-xs">
              Help &amp; Guidance
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-[-0.025em] text-[#1A1D3D] sm:mt-1.5 sm:text-[28px]">
              Frequently Asked Questions
            </h2>
            <p className="mt-1 text-[13px] text-[#4B5563] sm:text-sm">
              Answers about Physical Education mock tests, bilingual English/Hindi switching, scoring, and persistent sessions.
            </p>
          </div>

          <div className="mt-5 divide-y divide-[#EAECEF] rounded-2xl border border-[#E5E7EB] bg-white shadow-xs sm:mt-7">
            {HOME_FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex min-h-[50px] w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-[13.5px] font-semibold text-[#1A1D3D] transition hover:bg-[#FDF2FA]/50 sm:px-6 sm:py-4 sm:text-[14px]"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#6B7280] transition-transform ${
                        isOpen ? 'rotate-180 text-[#8A1C7C]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 text-[13px] leading-relaxed text-[#4B5563] sm:px-6 sm:pb-5 sm:text-[13.5px]">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
