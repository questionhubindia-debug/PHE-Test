import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, LogOut, ShieldCheck } from 'lucide-react';
import {
  StudentFooter,
  StudentHeader,
  StudentWorkspaceShell,
} from './components/student/StudentUiKit.tsx';
import { api, clearApiReadCache, getAuthToken, setAuthToken } from './lib/api.ts';
import { applyPageSeo, ROUTE_SEO } from './lib/seo.ts';
import { clearStudentReadCache, safeRedirectPath, studentApi } from './lib/studentApi.ts';
import type { LegalDocKind } from './components/student/PublicContentPages.tsx';
import type {
  AttemptHistoryItem,
  AttemptReviewPayload,
  AttemptSessionPayload,
  ExamCategory,
  Profile,
} from './types/database.ts';

const loadPublicHomeModule = () => import('./components/student/PublicHomePage.tsx');
const loadAuthModalModule = () => import('./components/AuthModal.tsx');
const loadPeAdminModule = () => import('./components/PeAdminView.tsx');
const loadCbtExamModule = () => import('./components/student/cbt/CbtExamPage.tsx');
const loadStudentAuthModule = () => import('./components/student/StudentAuthPages.tsx');
const loadStudentDashboardModule = () => import('./components/student/StudentDashboardPage.tsx');
const loadStudentTestsModule = () => import('./components/student/StudentTestsPages.tsx');
const loadStudentSecondaryModule = () => import('./components/student/StudentSecondaryPages.tsx');
const loadStudentSubscriptionsModule = () => import('./components/student/StudentSubscriptionsPage.tsx');
const loadStudentFeedbackModule = () => import('./components/student/QuestionFeedbackWidget.tsx');
const loadPublicContentModule = () => import('./components/student/PublicContentPages.tsx');
const loadPricingModule = () => import('./components/student/PricingPage.tsx');
const loadDailyChallengeModule = () => import('./components/student/DailyChallengeAndLeaderboardPages.tsx');
const loadReferAndEarnModule = () => import('./components/student/ReferAndEarnPage.tsx');

const PublicHomePage = lazy(() => loadPublicHomeModule().then((m) => ({ default: m.PublicHomePage })));
const AuthModal = lazy(() => loadAuthModalModule().then((m) => ({ default: m.AuthModal })));
const PeAdminView = lazy(() => loadPeAdminModule().then((m) => ({ default: m.PeAdminView })));
const CbtExamPage = lazy(() => loadCbtExamModule().then((m) => ({ default: m.CbtExamPage })));
const LoginPage = lazy(() => loadStudentAuthModule().then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => loadStudentAuthModule().then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() =>
  loadStudentAuthModule().then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  loadStudentAuthModule().then((m) => ({ default: m.ResetPasswordPage }))
);
const StudentDashboardPage = lazy(() =>
  loadStudentDashboardModule().then((m) => ({ default: m.StudentDashboardPage }))
);
const StudentTestSeriesPage = lazy(() =>
  loadStudentTestsModule().then((m) => ({ default: m.StudentTestSeriesPage }))
);
const StudentTestDetailPage = lazy(() =>
  loadStudentTestsModule().then((m) => ({ default: m.StudentTestDetailPage }))
);
const StudentExamInstructionsPage = lazy(() =>
  loadStudentTestsModule().then((m) => ({
    default: m.StudentExamInstructionsPage,
  }))
);
const StudentPracticePage = lazy(() =>
  loadStudentSecondaryModule().then((m) => ({ default: m.StudentPracticePage }))
);
const StudentResultsPage = lazy(() =>
  loadStudentSecondaryModule().then((m) => ({ default: m.StudentResultsPage }))
);
const StudentProfilePage = lazy(() =>
  loadStudentSecondaryModule().then((m) => ({ default: m.StudentProfilePage }))
);
const StudentSubscriptionsPage = lazy(() =>
  loadStudentSubscriptionsModule().then((m) => ({
    default: m.StudentSubscriptionsPage,
  }))
);
const StudentFeedbackPage = lazy(() =>
  loadStudentFeedbackModule().then((m) => ({
    default: m.StudentFeedbackPage,
  }))
);
const AboutUsPage = lazy(() => loadPublicContentModule().then((m) => ({ default: m.AboutUsPage })));
const PhysicalEducationExamsPage = lazy(() =>
  loadPublicContentModule().then((m) => ({
    default: m.PhysicalEducationExamsPage,
  }))
);
const PhysicalEducationIndiaPage = lazy(() =>
  loadPublicContentModule().then((m) => ({
    default: m.PhysicalEducationIndiaPage,
  }))
);
const ContactUsPage = lazy(() => loadPublicContentModule().then((m) => ({ default: m.ContactUsPage })));
const LegalDocumentPage = lazy(() =>
  loadPublicContentModule().then((m) => ({ default: m.LegalDocumentPage }))
);
const NotFoundPage = lazy(() => loadPublicContentModule().then((m) => ({ default: m.NotFoundPage })));
const PricingPage = lazy(() => loadPricingModule().then((m) => ({ default: m.PricingPage })));
const DailyChallengePage = lazy(() =>
  loadDailyChallengeModule().then((m) => ({
    default: m.DailyChallengePage,
  }))
);
const WeeklyLeaderboardPage = lazy(() =>
  loadDailyChallengeModule().then((m) => ({
    default: m.WeeklyLeaderboardPage,
  }))
);
const ReferAndEarnPage = lazy(() =>
  loadReferAndEarnModule().then((m) => ({
    default: m.ReferAndEarnPage,
  }))
);

function RouteFallback() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 text-center text-xs font-medium text-[#5F6368]">
      Loading workspace…
    </div>
  );
}

function HomeHeroSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
      <div className="h-[340px] w-full animate-pulse rounded-2xl bg-[#1A1D3D]/90 sm:h-[400px]" />
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="h-24 animate-pulse rounded-xl bg-[#EAECEF]" />
        <div className="h-24 animate-pulse rounded-xl bg-[#EAECEF]" />
        <div className="h-24 animate-pulse rounded-xl bg-[#EAECEF]" />
      </div>
    </div>
  );
}

type RouteKind =
  | 'home'
  | 'mock_tests'
  | 'mock_test_detail'
  | 'mock_test_instructions'
  | 'practice_questions'
  | 'pricing'
  | 'refer'
  | 'daily_challenge'
  | 'leaderboard'
  | 'physical_education_india'
  | 'physical_education_exams'
  | 'about_us'
  | 'contact_us'
  | 'privacy_policy'
  | 'terms_and_conditions'
  | 'disclaimer'
  | 'refund_policy'
  | 'cookie_policy'
  | 'login'
  | 'register'
  | 'forgot_password'
  | 'reset_password'
  | 'student_dashboard'
  | 'student_exam'
  | 'student_results'
  | 'student_feedback'
  | 'student_subscriptions'
  | 'student_profile'
  | 'admin'
  | 'not_found';

interface ParsedRoute {
  pathname: string;
  search: URLSearchParams;
  kind: RouteKind;
  paramId?: string;
  canonicalRedirect?: string;
}

function parseLocation(fullUrl: string): ParsedRoute {
  const url = new URL(fullUrl, window.location.origin);
  const rawPath = url.pathname.replace(/\/+$/, '') || '/';
  const search = url.searchParams;
  const qs = search.toString() ? `?${search.toString()}` : '';

  if (rawPath === '/') return { pathname: '/', search, kind: 'home' };

  // Public SEO & legal permalinks
  if (rawPath === '/mock-tests') return { pathname: rawPath, search, kind: 'mock_tests' };
  if (rawPath === '/practice-questions') return { pathname: rawPath, search, kind: 'practice_questions' };
  if (rawPath === '/pricing') return { pathname: rawPath, search, kind: 'pricing' };
  if (rawPath === '/refer') return { pathname: rawPath, search, kind: 'refer' };
  if (rawPath === '/refer-and-earn') {
    return {
      pathname: '/refer',
      search,
      kind: 'refer',
      canonicalRedirect: `/refer${qs}`,
    };
  }
  if (rawPath === '/daily-challenge') return { pathname: rawPath, search, kind: 'daily_challenge' };
  if (rawPath === '/leaderboard') return { pathname: rawPath, search, kind: 'leaderboard' };
  if (rawPath === '/physical-education-india') {
    return { pathname: rawPath, search, kind: 'physical_education_india' };
  }
  if (rawPath === '/physical-education-exams') {
    return { pathname: rawPath, search, kind: 'physical_education_exams' };
  }
  if (rawPath === '/about-us') return { pathname: rawPath, search, kind: 'about_us' };
  if (rawPath === '/contact-us') return { pathname: rawPath, search, kind: 'contact_us' };
  if (rawPath === '/privacy-policy') return { pathname: rawPath, search, kind: 'privacy_policy' };
  if (rawPath === '/terms-and-conditions') {
    return { pathname: rawPath, search, kind: 'terms_and_conditions' };
  }
  if (rawPath === '/disclaimer') return { pathname: rawPath, search, kind: 'disclaimer' };
  if (rawPath === '/refund-and-cancellation-policy') {
    return { pathname: rawPath, search, kind: 'refund_policy' };
  }
  if (rawPath === '/cookie-policy') return { pathname: rawPath, search, kind: 'cookie_policy' };

  // Auth & workspace permalinks
  if (rawPath === '/login') return { pathname: rawPath, search, kind: 'login' };
  if (rawPath === '/register') return { pathname: rawPath, search, kind: 'register' };
  if (rawPath === '/forgot-password') return { pathname: rawPath, search, kind: 'forgot_password' };
  if (rawPath === '/reset-password') return { pathname: rawPath, search, kind: 'reset_password' };
  if (rawPath === '/dashboard') return { pathname: rawPath, search, kind: 'student_dashboard' };
  if (rawPath === '/results') return { pathname: rawPath, search, kind: 'student_results' };
  if (rawPath === '/feedback') return { pathname: rawPath, search, kind: 'student_feedback' };
  if (rawPath === '/subscriptions') return { pathname: rawPath, search, kind: 'student_subscriptions' };
  if (rawPath === '/profile') return { pathname: rawPath, search, kind: 'student_profile' };
  if (rawPath === '/admin' || rawPath.startsWith('/admin/')) {
    return { pathname: rawPath, search, kind: 'admin' };
  }

  const mockInstrMatch = rawPath.match(/^\/mock-tests\/([^/]+)\/instructions$/);
  if (mockInstrMatch) {
    return {
      pathname: rawPath,
      search,
      kind: 'mock_test_instructions',
      paramId: decodeURIComponent(mockInstrMatch[1]),
    };
  }

  const mockDetailMatch = rawPath.match(/^\/mock-tests\/([^/]+)$/);
  if (mockDetailMatch) {
    return {
      pathname: rawPath,
      search,
      kind: 'mock_test_detail',
      paramId: decodeURIComponent(mockDetailMatch[1]),
    };
  }

  const examMatch = rawPath.match(/^\/exam\/([^/]+)$/);
  if (examMatch) {
    return {
      pathname: rawPath,
      search,
      kind: 'student_exam',
      paramId: decodeURIComponent(examMatch[1]),
    };
  }

  // Legacy /student/* compatibility redirects -> canonical clean URLs
  if (rawPath === '/student') {
    return {
      pathname: '/dashboard',
      search,
      kind: 'student_dashboard',
      canonicalRedirect: `/dashboard${qs}`,
    };
  }
  if (rawPath === '/student/tests') {
    return {
      pathname: '/mock-tests',
      search,
      kind: 'mock_tests',
      canonicalRedirect: `/mock-tests${qs}`,
    };
  }
  if (rawPath === '/student/practice') {
    return {
      pathname: '/practice-questions',
      search,
      kind: 'practice_questions',
      canonicalRedirect: `/practice-questions${qs}`,
    };
  }
  if (rawPath === '/student/results') {
    return {
      pathname: '/results',
      search,
      kind: 'student_results',
      canonicalRedirect: `/results${qs}`,
    };
  }
  if (rawPath === '/student/feedback') {
    return {
      pathname: '/feedback',
      search,
      kind: 'student_feedback',
      canonicalRedirect: `/feedback${qs}`,
    };
  }
  if (rawPath === '/student/subscriptions') {
    return {
      pathname: '/subscriptions',
      search,
      kind: 'student_subscriptions',
      canonicalRedirect: `/subscriptions${qs}`,
    };
  }
  if (rawPath === '/student/profile') {
    return {
      pathname: '/profile',
      search,
      kind: 'student_profile',
      canonicalRedirect: `/profile${qs}`,
    };
  }

  const legacyInstrMatch = rawPath.match(/^\/student\/tests\/([^/]+)\/instructions$/);
  if (legacyInstrMatch) {
    const id = decodeURIComponent(legacyInstrMatch[1]);
    return {
      pathname: `/mock-tests/${encodeURIComponent(id)}/instructions`,
      search,
      kind: 'mock_test_instructions',
      paramId: id,
      canonicalRedirect: `/mock-tests/${encodeURIComponent(id)}/instructions${qs}`,
    };
  }

  const legacyDetailMatch = rawPath.match(/^\/student\/tests\/([^/]+)$/);
  if (legacyDetailMatch) {
    const id = decodeURIComponent(legacyDetailMatch[1]);
    return {
      pathname: `/mock-tests/${encodeURIComponent(id)}`,
      search,
      kind: 'mock_test_detail',
      paramId: id,
      canonicalRedirect: `/mock-tests/${encodeURIComponent(id)}${qs}`,
    };
  }

  const legacyExamMatch = rawPath.match(/^\/student\/exam\/([^/]+)$/);
  if (legacyExamMatch) {
    const id = decodeURIComponent(legacyExamMatch[1]);
    return {
      pathname: `/exam/${encodeURIComponent(id)}`,
      search,
      kind: 'student_exam',
      paramId: id,
      canonicalRedirect: `/exam/${encodeURIComponent(id)}${qs}`,
    };
  }

  return { pathname: rawPath, search, kind: 'not_found' };
}

export default function App() {
  const [locationUrl, setLocationUrl] = useState<string>(
    () => `${window.location.pathname}${window.location.search}`
  );
  const route = useMemo(() => parseLocation(locationUrl), [locationUrl]);

  const [user, setUser] = useState<Profile | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [categories, setCategories] = useState<ExamCategory[]>([]);
  const [attempts, setAttempts] = useState<AttemptHistoryItem[]>([]);

  const [activeReview, setActiveReview] = useState<AttemptReviewPayload | null>(null);
  const [loadingReview, setLoadingReview] = useState(false);

  const [adminAuthModalOpen, setAdminAuthModalOpen] = useState(false);

  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const prefetchedCbtSessionRef = useRef<AttemptSessionPayload | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastVisible(false), 3000);
  }, []);

  const navigate = useCallback((nextPath: string, replace = false) => {
    const target = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
    if (replace) {
      window.history.replaceState({}, '', target);
    } else {
      window.history.pushState({}, '', target);
    }
    setLocationUrl(target);
    window.scrollTo(0, 0);
  }, []);

  const prefetchRoute = useCallback(
    (path: string) => {
      const cleanPath = path.split('?')[0].replace(/\/+$/, '') || '/';
      if (cleanPath === '/') {
        void loadPublicHomeModule();
        void studentApi.getPublicHome().catch(() => {});
      } else if (cleanPath === '/mock-tests' || cleanPath.startsWith('/mock-tests/')) {
        void loadStudentTestsModule();
        if (cleanPath === '/mock-tests') {
          void studentApi.getTests({ page: 1, pageSize: 12 }).catch(() => {});
        }
      } else if (cleanPath === '/daily-challenge') {
        void loadDailyChallengeModule();
        void studentApi.getDailyChallenge().catch(() => {});
      } else if (cleanPath === '/leaderboard') {
        void loadDailyChallengeModule();
        void studentApi.getWeeklyLeaderboard().catch(() => {});
      } else if (cleanPath === '/pricing') {
        void loadPricingModule();
        void studentApi.getPricing().catch(() => {});
      } else if (cleanPath === '/refer') {
        void loadReferAndEarnModule();
        void studentApi.getReferrals().catch(() => {});
      } else if (cleanPath === '/practice-questions') {
        void loadStudentSecondaryModule();
        void studentApi.getPractice().catch(() => {});
      } else if (cleanPath === '/dashboard') {
        void loadStudentDashboardModule();
        if (user) void studentApi.getDashboard().catch(() => {});
      } else if (cleanPath === '/results') {
        void loadStudentSecondaryModule();
        if (user) void studentApi.getResults().catch(() => {});
      } else if (cleanPath === '/profile') {
        void loadStudentSecondaryModule();
        if (user) void studentApi.getProfile().catch(() => {});
      } else if (cleanPath === '/subscriptions') {
        void loadStudentSubscriptionsModule();
        if (user) void studentApi.getEntitlements().catch(() => {});
      } else if (cleanPath === '/feedback') {
        void loadStudentFeedbackModule();
        if (user) void studentApi.getMyQuestionFeedback({ includeQuestions: true }).catch(() => {});
      } else if (cleanPath === '/login' || cleanPath === '/register') {
        void loadStudentAuthModule();
      } else if (cleanPath === '/admin') {
        void loadPeAdminModule();
      } else {
        void loadPublicContentModule();
      }
    },
    [user]
  );

  // Quietly warm top route chunks during browser idle time so switching pages feels instant
  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const warmChunks = () => {
      void loadStudentTestsModule();
      void loadDailyChallengeModule();
      void loadPricingModule();
      if (user) {
        void loadStudentSecondaryModule();
        void loadStudentDashboardModule();
      }
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(warmChunks, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warmChunks, 1200);
    return () => window.clearTimeout(timer);
  }, [user]);

  // Automatically normalize legacy /student/* paths to clean canonical URLs
  useEffect(() => {
    if (route.canonicalRedirect) {
      window.history.replaceState({}, '', route.canonicalRedirect);
      setLocationUrl(route.canonicalRedirect);
    }
  }, [route.canonicalRedirect]);

  // Apply dynamic per-route SEO metadata, canonical URL, and JSON-LD structured data
  useEffect(() => {
    if (route.kind === 'mock_test_detail') {
      // StudentTestDetailPage applies exam-specific title, canonical slug & Course JSON-LD once loaded
      applyPageSeo({
        title: 'Physical Education Mock Test – The Physical Education',
        description:
          'Attempt this bilingual Physical Education CBT mock test on The Physical Education with server-verified scoring and post-submission explanations.',
        path: route.pathname,
      });
      return;
    }
    if (route.kind === 'mock_test_instructions') {
      applyPageSeo({
        title: 'Exam Instructions – The Physical Education',
        description: 'Review marking rules, timing, and guidelines before starting your CBT mock test.',
        path: route.pathname,
        robots: 'noindex, nofollow',
      });
      return;
    }
    if (route.kind === 'mock_tests') {
      const seg = route.search.get('segment')?.toLowerCase();
      if (seg === 'up-tgt') {
        applyPageSeo(ROUTE_SEO.up_tgt_segment);
        return;
      }
      if (seg === 'topic-wise-test') {
        applyPageSeo(ROUTE_SEO.topic_wise_segment);
        return;
      }
      if (seg === 'full-mock-test') {
        applyPageSeo(ROUTE_SEO.full_mock_segment);
        return;
      }
      if (seg === 'practice-set') {
        applyPageSeo(ROUTE_SEO.practice_set_segment);
        return;
      }
      if (seg === 'mock-tests') {
        applyPageSeo(ROUTE_SEO.mock_tests_segment);
        return;
      }
    }
    const preset = ROUTE_SEO[route.kind] ?? ROUTE_SEO.not_found;
    applyPageSeo(preset);
  }, [route.kind, route.pathname, route.search]);

  useEffect(() => {
    const onPopState = () => {
      setLocationUrl(`${window.location.pathname}${window.location.search}`);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Always hydrate session on load via HttpOnly cookie and/or persisted session token
  useEffect(() => {
    let cancelled = false;
    api
      .getMe()
      .then((me) => {
        if (cancelled) return;
        if (me.user) {
          if (me.token) {
            setAuthToken(me.token);
          }
          setUser(me.user);
        } else {
          setAuthToken(null);
        }
      })
      .catch(() => {
        if (!cancelled) setAuthToken(null);
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Fallback OAuth hash handler in case Supabase redirects to Site URL (/) instead of /auth/callback
  useEffect(() => {
    if (!window.location.hash || !window.location.hash.includes('access_token=')) return;
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const accessToken = hashParams.get('access_token');
    const authType = hashParams.get('type');
    if (!accessToken) return;

    if (authType === 'recovery') {
      if (window.location.pathname !== '/reset-password') {
        navigate(`/reset-password${window.location.hash}`, true);
      }
      return;
    }

    if (window.opener && window.opener !== window) {
      window.opener.postMessage(
        { type: 'SUPABASE_OAUTH_SUCCESS', access_token: accessToken },
        window.location.origin
      );
      window.close();
      return;
    }

    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    setAuthToken(accessToken);
    api
      .createSession(accessToken)
      .then((sessionRes) => {
        setAuthToken(sessionRes.token);
        setUser(sessionRes.user);
        notify(`Welcome, ${sessionRes.user.full_name}`);
        navigate('/dashboard', true);
      })
      .catch(() => {
        setAuthToken(null);
      });
  }, [navigate, notify]);

  const loadCategories = useCallback(async () => {
    try {
      if (user?.role === 'admin') {
        const { adminApi } = await import('./lib/adminApi.ts');
        const res = await adminApi.listCategories();
        setCategories(res.categories);
        return;
      }
      const res = await api.getCategories();
      setCategories(res.categories);
    } catch {
      // Categories loaded only for Admin Panel
    }
  }, [user?.role]);

  const loadAttempts = useCallback(async () => {
    try {
      const res = await api.listAttempts();
      setAttempts(res.attempts);
      return res.attempts;
    } catch {
      setAttempts([]);
      return [];
    }
  }, []);

  // Load fresh categories when visiting the Admin Panel or once admin session resolves
  useEffect(() => {
    if (route.kind === 'admin') {
      void loadCategories();
    }
  }, [route.kind, user?.role, loadCategories]);

  // Enforce protected student routes cleanly once session check settles
  const isProtectedStudentRoute =
    route.kind === 'student_dashboard' ||
    route.kind === 'mock_test_instructions' ||
    route.kind === 'student_exam' ||
    route.kind === 'student_results' ||
    route.kind === 'student_feedback' ||
    route.kind === 'student_subscriptions' ||
    route.kind === 'student_profile';

  useEffect(() => {
    if (!authChecking && isProtectedStudentRoute && !user) {
      const next = encodeURIComponent(
        `${route.pathname}${route.search.toString() ? `?${route.search.toString()}` : ''}`
      );
      navigate(`/login?next=${next}`, true);
    }
  }, [authChecking, isProtectedStudentRoute, user, route.pathname, route.search, navigate]);

  // Redirect already authenticated users away from /login or /register
  useEffect(() => {
    if (user && (route.kind === 'login' || route.kind === 'register')) {
      const next = safeRedirectPath(route.search.get('next'), '/dashboard');
      navigate(next, true);
    }
  }, [user, route.kind, route.search, navigate]);

  // Open specific attempt review if ?attempt= is present on /results
  const openResultReview = useCallback(
    async (attemptId: string, pushUrl = true) => {
      setLoadingReview(true);
      if (pushUrl) {
        navigate(`/results?attempt=${encodeURIComponent(attemptId)}`);
      }
      if (attempts.length === 0) {
        void loadAttempts();
      }
      try {
        const review = await api.getAttemptReview(attemptId);
        setActiveReview(review);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to load attempt review.');
        setActiveReview(null);
      } finally {
        setLoadingReview(false);
      }
    },
    [attempts.length, navigate, loadAttempts, notify]
  );

  useEffect(() => {
    if (route.kind !== 'student_results' || !user) return;
    const requestedAttempt = route.search.get('attempt');
    if (!requestedAttempt) {
      setActiveReview(null);
      return;
    }
    if (activeReview?.attempt.attempt_id === requestedAttempt) return;
    void openResultReview(requestedAttempt, false);
  }, [route.kind, route.search, user, activeReview?.attempt.attempt_id, openResultReview]);

  const claimPendingReferralIfAny = useCallback(async () => {
    let pendingCode = '';
    try {
      pendingCode = (window.sessionStorage.getItem('tpe_pending_referral_code') || '').trim().toUpperCase();
      if (pendingCode) {
        window.sessionStorage.removeItem('tpe_pending_referral_code');
      }
    } catch {
      return;
    }
    if (pendingCode.length < 4) return;
    try {
      const res = await studentApi.claimReferralCode(pendingCode);
      if (res.message) {
        notify(res.message);
      }
    } catch {
      // Non-blocking: e.g. already claimed or existing user account
    }
  }, [notify]);

  const handleStudentAuthenticated = useCallback(
    async (authedUser: Profile, token: string, redirectTo: string) => {
      clearStudentReadCache();
      clearApiReadCache();
      setAuthToken(token);
      setUser(authedUser);
      notify(`Welcome, ${authedUser.full_name}`);
      void claimPendingReferralIfAny();
      void loadAttempts();
      navigate(safeRedirectPath(redirectTo, '/dashboard'), true);
    },
    [claimPendingReferralIfAny, loadAttempts, navigate, notify]
  );

  const handleAdminAuthenticated = useCallback(
    (authedUser: Profile, token: string) => {
      clearStudentReadCache();
      clearApiReadCache();
      void import('./lib/adminApi.ts').then((m) => m.clearAdminReadCache()).catch(() => {});
      setAuthToken(token);
      setUser(authedUser);
      setAdminAuthModalOpen(false);
      notify(`Admin signed in as ${authedUser.full_name}`);
    },
    [notify]
  );

  const handleSignOut = useCallback(() => {
    clearStudentReadCache();
    clearApiReadCache();
    void import('./lib/adminApi.ts').then((m) => m.clearAdminReadCache()).catch(() => {});
    prefetchedCbtSessionRef.current = null;
    setAuthToken(null);
    setUser(null);
    setAttempts([]);
    setActiveReview(null);
    void api.logout().catch(() => {});
    notify('Signed out safely');
    navigate('/', true);
  }, [navigate, notify]);

  const handleResumeAttempt = useCallback(
    (attemptId: string) => {
      navigate(`/exam/${encodeURIComponent(attemptId)}`);
    },
    [navigate]
  );

  const handleAttemptStarted = useCallback(
    (attemptId: string, session?: AttemptSessionPayload) => {
      prefetchedCbtSessionRef.current = session ?? null;
      navigate(`/exam/${encodeURIComponent(attemptId)}`);
    },
    [navigate]
  );

  const handleExitCbtToTests = useCallback(() => {
    prefetchedCbtSessionRef.current = null;
    navigate('/mock-tests');
  }, [navigate]);

  const handleCbtSubmitted = useCallback(
    (attemptId: string, prefetchedReview?: AttemptReviewPayload | null) => {
      clearStudentReadCache(true);
      prefetchedCbtSessionRef.current = null;
      setActiveReview(prefetchedReview ?? null);
      void loadAttempts();
      navigate(`/results?attempt=${encodeURIComponent(attemptId)}`, true);
    },
    [loadAttempts, navigate]
  );

  /* ==========================================================================
   * 1. SEPARATE ROLE-PROTECTED ADMIN LAYOUT (/admin)
   * ========================================================================== */
  if (route.kind === 'admin') {
    return (
      <div className="min-h-screen w-full overflow-x-clip bg-[#F7F8FC] text-[#111827]">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-gradient-to-r from-[#1A1D3D] via-[#3B1653] to-[#6E1463] text-white">
          <div className="mx-auto flex min-h-[56px] max-w-[1440px] items-center justify-between gap-2 px-3 py-2 sm:min-h-[64px] sm:gap-4 sm:px-6 sm:py-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 text-[#FACC15] sm:h-9 sm:w-9">
                <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold leading-tight tracking-[-0.015em] sm:text-sm">
                  <span className="sm:hidden">TPE Admin</span>
                  <span className="hidden sm:inline">The Physical Education — Admin</span>
                </div>
                <div className="truncate text-[10.5px] text-[#D1D5DB] sm:text-[11px] sm:text-[#9CA3AF]">
                  {user?.role === 'admin'
                    ? `${user.full_name} (${user.email})`
                    : 'Role-protected workspace'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 sm:gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-white/20 whitespace-nowrap shrink-0 sm:gap-1.5 sm:px-3.5 sm:text-xs"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Site</span>
              </button>
              {user && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1.5 text-[11px] font-medium text-[#D1D5DB] hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0 sm:gap-1.5 sm:px-3.5 sm:text-xs"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1440px] px-3 py-4 sm:px-6 sm:py-6">
          <Suspense fallback={<RouteFallback />}>
            <PeAdminView
              user={user}
              categories={categories}
              onRequireAdminAuth={() => setAdminAuthModalOpen(true)}
              onCatalogChanged={() => {
                clearStudentReadCache();
                void loadCategories();
              }}
              onNotify={notify}
            />
          </Suspense>
        </main>

        {adminAuthModalOpen && (
          <Suspense fallback={null}>
            <AuthModal
              isOpen={adminAuthModalOpen}
              initialTab="admin"
              onClose={() => setAdminAuthModalOpen(false)}
              onAuthenticated={handleAdminAuthenticated}
            />
          </Suspense>
        )}

        <div className={`toast${toastVisible ? ' show' : ''}`} role="status" aria-live="polite">
          {toastMsg}
        </div>
      </div>
    );
  }

  /* ==========================================================================
   * 2. FULL-FOCUS CBT EXAMINATION ROUTE (/exam/:attemptId)
   * ========================================================================== */
  if (route.kind === 'student_exam') {
    const authToken = getAuthToken() ?? '';
    if (authChecking) {
      return <RouteFallback />;
    }
    if (!user || !route.paramId) {
      return null;
    }
    return (
      <>
        <Suspense fallback={<RouteFallback />}>
          <CbtExamPage
            attemptId={route.paramId}
            token={authToken}
            user={user}
            initialSession={
              prefetchedCbtSessionRef.current?.attempt.attempt_id === route.paramId
                ? prefetchedCbtSessionRef.current
                : null
            }
            onExitToTests={handleExitCbtToTests}
            onSubmitted={handleCbtSubmitted}
            onToast={notify}
          />
        </Suspense>
        <div className={`toast${toastVisible ? ' show' : ''}`} role="status" aria-live="polite">
          {toastMsg}
        </div>
      </>
    );
  }

  /* ==========================================================================
   * 3. PUBLIC, EDITORIAL, LEGAL, AUTH & 404 ROUTES
   * ========================================================================== */
  const legalDocKind: LegalDocKind | null =
    route.kind === 'privacy_policy' ||
    route.kind === 'terms_and_conditions' ||
    route.kind === 'disclaimer' ||
    route.kind === 'refund_policy' ||
    route.kind === 'cookie_policy'
      ? route.kind
      : null;

  const hasLocalSessionToken = Boolean(getAuthToken());
  const isPublicLayout =
    route.kind === 'home' ||
    route.kind === 'physical_education_india' ||
    route.kind === 'physical_education_exams' ||
    route.kind === 'about_us' ||
    route.kind === 'contact_us' ||
    legalDocKind !== null ||
    route.kind === 'not_found' ||
    route.kind === 'login' ||
    route.kind === 'register' ||
    route.kind === 'forgot_password' ||
    route.kind === 'reset_password' ||
    (!(user || (authChecking && hasLocalSessionToken)) &&
      (route.kind === 'mock_tests' ||
        route.kind === 'mock_test_detail' ||
        route.kind === 'practice_questions' ||
        route.kind === 'pricing' ||
        route.kind === 'refer' ||
        route.kind === 'daily_challenge' ||
        route.kind === 'leaderboard'));

  if (isPublicLayout) {
    const sortParam = route.search.get('sort');
    const safeSort: 'latest' | 'popular' | 'duration' =
      sortParam === 'popular' || sortParam === 'duration' ? sortParam : 'latest';

    return (
      <div className="flex min-h-screen flex-col bg-[#F7F8FC]">
        <StudentHeader
          user={user}
          currentPath={route.pathname}
          onNavigate={(p) => navigate(p)}
          onPrefetch={prefetchRoute}
          onSignOut={handleSignOut}
        />

        <div className="flex-1">
          {route.kind === 'home' && (
            <Suspense fallback={<HomeHeroSkeleton />}>
              <PublicHomePage user={user} onNavigate={(p) => navigate(p)} />
            </Suspense>
          )}

          {route.kind !== 'home' && (
            <Suspense fallback={<RouteFallback />}>
              {route.kind === 'physical_education_india' && (
                <PhysicalEducationIndiaPage onNavigate={(p) => navigate(p)} />
              )}

              {route.kind === 'physical_education_exams' && (
                <PhysicalEducationExamsPage onNavigate={(p) => navigate(p)} />
              )}

              {route.kind === 'about_us' && <AboutUsPage onNavigate={(p) => navigate(p)} />}

              {route.kind === 'contact_us' && <ContactUsPage onNavigate={(p) => navigate(p)} />}

              {legalDocKind && (
                <LegalDocumentPage kind={legalDocKind} onNavigate={(p) => navigate(p)} />
              )}

              {route.kind === 'not_found' && (
                <NotFoundPage pathname={route.pathname} onNavigate={(p) => navigate(p)} />
              )}

              {route.kind === 'login' && (
                <LoginPage
                  nextPath={route.search.get('next')}
                  onAuthenticated={(u, tok, dest) => void handleStudentAuthenticated(u, tok, dest)}
                  onNavigate={(p) => navigate(p)}
                />
              )}

              {route.kind === 'register' && (
                <RegisterPage
                  nextPath={route.search.get('next')}
                  initialReferralCode={route.search.get('ref')}
                  onAuthenticated={(u, tok, dest) => void handleStudentAuthenticated(u, tok, dest)}
                  onNavigate={(p) => navigate(p)}
                />
              )}

              {route.kind === 'forgot_password' && (
                <ForgotPasswordPage onNavigate={(p) => navigate(p)} />
              )}

              {route.kind === 'reset_password' && (
                <ResetPasswordPage onNavigate={(p) => navigate(p)} />
              )}

              {route.kind === 'mock_tests' && (
                <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                  <StudentTestSeriesPage
                    user={null}
                    initialSearch={route.search.get('search') || ''}
                    initialCategory={route.search.get('segment') || route.search.get('category') || 'all'}
                    initialPricing={
                      route.search.get('pricing') === 'free' || route.search.get('pricing') === 'paid'
                        ? (route.search.get('pricing') as 'free' | 'paid')
                        : 'all'
                    }
                    initialSort={safeSort}
                    onNavigate={(p) => navigate(p)}
                  />
                </div>
              )}

              {route.kind === 'mock_test_detail' && route.paramId && (
                <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                  <StudentTestDetailPage
                    testId={route.paramId}
                    user={null}
                    onNavigate={(p) => navigate(p)}
                    onResumeAttempt={handleResumeAttempt}
                    onOpenResultReview={(id) => void openResultReview(id)}
                  />
                </div>
              )}

              {route.kind === 'practice_questions' && (
                <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                  <StudentPracticePage
                    initialSearch={route.search.get('search') || ''}
                    onNavigate={(p) => navigate(p)}
                  />
                </div>
              )}

              {route.kind === 'pricing' && (
                <PricingPage user={null} onNavigate={(p) => navigate(p)} onNotify={notify} />
              )}

              {route.kind === 'refer' && (
                <ReferAndEarnPage user={null} onNavigate={(p) => navigate(p)} onNotify={notify} />
              )}

              {route.kind === 'daily_challenge' && (
                <DailyChallengePage user={null} onNavigate={(p) => navigate(p)} onNotify={notify} />
              )}

              {route.kind === 'leaderboard' && (
                <WeeklyLeaderboardPage user={null} onNavigate={(p) => navigate(p)} />
              )}
            </Suspense>
          )}
        </div>

        <StudentFooter onNavigate={(p) => navigate(p)} />

        <div className={`toast${toastVisible ? ' show' : ''}`} role="status" aria-live="polite">
          {toastMsg}
        </div>
      </div>
    );
  }

  /* ==========================================================================
   * 4. AUTHENTICATED STUDENT WORKSPACE SHELL (/dashboard, /mock-tests, etc.)
   * ========================================================================== */
  if (authChecking) {
    return <RouteFallback />;
  }

  const sortParam = route.search.get('sort');
  const safeSort: 'latest' | 'popular' | 'duration' =
    sortParam === 'popular' || sortParam === 'duration' ? sortParam : 'latest';

  return (
    <>
      <StudentWorkspaceShell
        user={user}
        currentPath={route.pathname}
        onNavigate={(p) => navigate(p)}
        onPrefetch={prefetchRoute}
        onSignOut={handleSignOut}
      >
        <Suspense fallback={<RouteFallback />}>
          {route.kind === 'student_dashboard' && (
            <StudentDashboardPage
              onNavigate={(p) => navigate(p)}
              onResumeAttempt={handleResumeAttempt}
              onOpenResultReview={(id) => void openResultReview(id)}
            />
          )}

          {route.kind === 'mock_tests' && (
            <StudentTestSeriesPage
              user={user}
              initialSearch={route.search.get('search') || ''}
              initialCategory={route.search.get('segment') || route.search.get('category') || 'all'}
              initialPricing={
                route.search.get('pricing') === 'free' || route.search.get('pricing') === 'paid'
                  ? (route.search.get('pricing') as 'free' | 'paid')
                  : 'all'
              }
              initialSort={safeSort}
              onNavigate={(p) => navigate(p)}
            />
          )}

          {route.kind === 'mock_test_detail' && route.paramId && (
            <StudentTestDetailPage
              testId={route.paramId}
              user={user}
              onNavigate={(p) => navigate(p)}
              onResumeAttempt={handleResumeAttempt}
              onOpenResultReview={(id) => void openResultReview(id)}
            />
          )}

          {route.kind === 'mock_test_instructions' && route.paramId && (
            <StudentExamInstructionsPage
              testId={route.paramId}
              user={user}
              onNavigate={(p) => navigate(p)}
              onAttemptStarted={handleAttemptStarted}
            />
          )}

          {route.kind === 'practice_questions' && (
            <StudentPracticePage
              initialSearch={route.search.get('search') || ''}
              onNavigate={(p) => navigate(p)}
            />
          )}

          {route.kind === 'pricing' && (
            <PricingPage
              user={user}
              embeddedInWorkspace
              onNavigate={(p) => navigate(p)}
              onNotify={notify}
            />
          )}

          {route.kind === 'refer' && (
            <ReferAndEarnPage
              user={user}
              embeddedInWorkspace
              onNavigate={(p) => navigate(p)}
              onNotify={notify}
            />
          )}

          {route.kind === 'daily_challenge' && (
            <DailyChallengePage user={user} onNavigate={(p) => navigate(p)} onNotify={notify} />
          )}

          {route.kind === 'leaderboard' && (
            <WeeklyLeaderboardPage user={user} onNavigate={(p) => navigate(p)} />
          )}

          {route.kind === 'student_results' && user && (
            <StudentResultsPage
              user={user}
              activeReview={activeReview}
              loadingReview={loadingReview}
              attemptsForReview={attempts}
              onSelectAttemptReview={(id) => void openResultReview(id)}
              onClearReview={() => {
                setActiveReview(null);
                navigate('/results');
              }}
              onResumeAttempt={handleResumeAttempt}
              onNavigate={(p) => navigate(p)}
              onNotify={notify}
            />
          )}

          {route.kind === 'student_feedback' && user && (
            <StudentFeedbackPage
              user={user}
              onNavigate={(p) => navigate(p)}
              onNotify={notify}
            />
          )}

          {route.kind === 'student_subscriptions' && user && (
            <StudentSubscriptionsPage
              user={user}
              onNavigate={(p) => navigate(p)}
              onNotify={notify}
            />
          )}

          {route.kind === 'student_profile' && user && (
            <StudentProfilePage
              onUserUpdated={(updated) => setUser(updated)}
              onSignOut={handleSignOut}
              onNotify={notify}
              onNavigate={(p) => navigate(p)}
            />
          )}
        </Suspense>
      </StudentWorkspaceShell>

      <div className={`toast${toastVisible ? ' show' : ''}`} role="status" aria-live="polite">
        {toastMsg}
      </div>
    </>
  );
}
