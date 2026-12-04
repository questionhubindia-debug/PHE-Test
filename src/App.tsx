import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, LogOut, ShieldCheck } from 'lucide-react';
import { PublicHomePage } from './components/student/PublicHomePage.tsx';
import {
  StudentFooter,
  StudentHeader,
  StudentWorkspaceShell,
} from './components/student/StudentUiKit.tsx';
import { api, getAuthToken, setAuthToken } from './lib/api.ts';
import { clearStudentReadCache, safeRedirectPath } from './lib/studentApi.ts';
import type {
  AttemptHistoryItem,
  AttemptReviewPayload,
  AttemptSessionPayload,
  ExamCategory,
  Profile,
} from './types/database.ts';

const AuthModal = lazy(() =>
  import('./components/AuthModal.tsx').then((m) => ({ default: m.AuthModal }))
);
const PeAdminView = lazy(() =>
  import('./components/PeAdminView.tsx').then((m) => ({ default: m.PeAdminView }))
);
const CbtExamPage = lazy(() =>
  import('./components/student/cbt/CbtExamPage.tsx').then((m) => ({ default: m.CbtExamPage }))
);
const LoginPage = lazy(() =>
  import('./components/student/StudentAuthPages.tsx').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./components/student/StudentAuthPages.tsx').then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('./components/student/StudentAuthPages.tsx').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./components/student/StudentAuthPages.tsx').then((m) => ({ default: m.ResetPasswordPage }))
);
const StudentDashboardPage = lazy(() =>
  import('./components/student/StudentDashboardPage.tsx').then((m) => ({ default: m.StudentDashboardPage }))
);
const StudentTestSeriesPage = lazy(() =>
  import('./components/student/StudentTestsPages.tsx').then((m) => ({ default: m.StudentTestSeriesPage }))
);
const StudentTestDetailPage = lazy(() =>
  import('./components/student/StudentTestsPages.tsx').then((m) => ({ default: m.StudentTestDetailPage }))
);
const StudentExamInstructionsPage = lazy(() =>
  import('./components/student/StudentTestsPages.tsx').then((m) => ({
    default: m.StudentExamInstructionsPage,
  }))
);
const StudentPracticePage = lazy(() =>
  import('./components/student/StudentSecondaryPages.tsx').then((m) => ({ default: m.StudentPracticePage }))
);
const StudentResultsPage = lazy(() =>
  import('./components/student/StudentSecondaryPages.tsx').then((m) => ({ default: m.StudentResultsPage }))
);
const StudentProfilePage = lazy(() =>
  import('./components/student/StudentSecondaryPages.tsx').then((m) => ({ default: m.StudentProfilePage }))
);

function RouteFallback() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 text-center text-xs font-medium text-[#6b6479]">
      Loading workspace…
    </div>
  );
}

interface ParsedRoute {
  pathname: string;
  search: URLSearchParams;
  kind:
    | 'home'
    | 'login'
    | 'register'
    | 'forgot_password'
    | 'reset_password'
    | 'student_dashboard'
    | 'student_tests'
    | 'student_test_detail'
    | 'student_test_instructions'
    | 'student_exam'
    | 'student_practice'
    | 'student_results'
    | 'student_profile'
    | 'admin';
  paramId?: string;
}

function parseLocation(fullUrl: string): ParsedRoute {
  const url = new URL(fullUrl, window.location.origin);
  const rawPath = url.pathname.replace(/\/+$/, '') || '/';
  const search = url.searchParams;

  if (rawPath === '/') return { pathname: '/', search, kind: 'home' };
  if (rawPath === '/login') return { pathname: rawPath, search, kind: 'login' };
  if (rawPath === '/register') return { pathname: rawPath, search, kind: 'register' };
  if (rawPath === '/forgot-password') return { pathname: rawPath, search, kind: 'forgot_password' };
  if (rawPath === '/reset-password') return { pathname: rawPath, search, kind: 'reset_password' };
  if (rawPath === '/admin' || rawPath.startsWith('/admin/')) {
    return { pathname: rawPath, search, kind: 'admin' };
  }
  if (rawPath === '/student') return { pathname: rawPath, search, kind: 'student_dashboard' };
  if (rawPath === '/student/tests') return { pathname: rawPath, search, kind: 'student_tests' };
  if (rawPath === '/student/practice') return { pathname: rawPath, search, kind: 'student_practice' };
  if (rawPath === '/student/results') return { pathname: rawPath, search, kind: 'student_results' };
  if (rawPath === '/student/profile') return { pathname: rawPath, search, kind: 'student_profile' };

  const instrMatch = rawPath.match(/^\/student\/tests\/([^/]+)\/instructions$/);
  if (instrMatch) {
    return {
      pathname: rawPath,
      search,
      kind: 'student_test_instructions',
      paramId: decodeURIComponent(instrMatch[1]),
    };
  }

  const detailMatch = rawPath.match(/^\/student\/tests\/([^/]+)$/);
  if (detailMatch) {
    return {
      pathname: rawPath,
      search,
      kind: 'student_test_detail',
      paramId: decodeURIComponent(detailMatch[1]),
    };
  }

  const examMatch = rawPath.match(/^\/student\/exam\/([^/]+)$/);
  if (examMatch) {
    return {
      pathname: rawPath,
      search,
      kind: 'student_exam',
      paramId: decodeURIComponent(examMatch[1]),
    };
  }

  return { pathname: '/', search, kind: 'home' };
}

export default function App() {
  const [locationUrl, setLocationUrl] = useState<string>(
    () => `${window.location.pathname}${window.location.search}`
  );
  const route = useMemo(() => parseLocation(locationUrl), [locationUrl]);

  const [user, setUser] = useState<Profile | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() => Boolean(getAuthToken()));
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setLocationUrl(`${window.location.pathname}${window.location.search}`);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Hydrate existing session only when a token already exists in localStorage
  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }
    let cancelled = false;
    api
      .getMe()
      .then((me) => {
        if (cancelled) return;
        if (me.user) {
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
      .getMe()
      .then((me) => {
        if (me.user) {
          setUser(me.user);
          notify(`Welcome, ${me.user.full_name}`);
          navigate('/student', true);
        } else {
          setAuthToken(null);
        }
      })
      .catch(() => {
        setAuthToken(null);
      });
  }, [navigate, notify]);

  const loadCategories = useCallback(async () => {
    try {
      const res = await api.getCategories();
      setCategories(res.categories);
    } catch {
      // Categories loaded only for Admin Panel
    }
  }, []);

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

  // Only load categories when visiting the Admin Panel (keeps / fast with zero extra requests)
  useEffect(() => {
    if (route.kind === 'admin' && categories.length === 0) {
      void loadCategories();
    }
  }, [route.kind, categories.length, loadCategories]);

  // Enforce protected student routes cleanly once session check settles
  const isProtectedStudentRoute =
    route.kind === 'student_dashboard' ||
    route.kind === 'student_test_instructions' ||
    route.kind === 'student_exam' ||
    route.kind === 'student_results' ||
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
      const next = safeRedirectPath(route.search.get('next'), '/student');
      navigate(next, true);
    }
  }, [user, route.kind, route.search, navigate]);

  // Open specific attempt review if ?attempt= is present on /student/results
  const openResultReview = useCallback(
    async (attemptId: string, pushUrl = true) => {
      setLoadingReview(true);
      if (pushUrl) {
        navigate(`/student/results?attempt=${encodeURIComponent(attemptId)}`);
      }
      try {
        const [review] = await Promise.all([api.getAttemptReview(attemptId), loadAttempts()]);
        setActiveReview(review);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to load attempt review.');
        setActiveReview(null);
      } finally {
        setLoadingReview(false);
      }
    },
    [navigate, loadAttempts, notify]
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

  const handleStudentAuthenticated = useCallback(
    async (authedUser: Profile, token: string, redirectTo: string) => {
      clearStudentReadCache();
      setAuthToken(token);
      setUser(authedUser);
      notify(`Welcome, ${authedUser.full_name}`);
      void loadAttempts();
      navigate(safeRedirectPath(redirectTo, '/student'), true);
    },
    [loadAttempts, navigate, notify]
  );

  const handleAdminAuthenticated = useCallback(
    (authedUser: Profile, token: string) => {
      clearStudentReadCache();
      setAuthToken(token);
      setUser(authedUser);
      setAdminAuthModalOpen(false);
      notify(`Admin signed in as ${authedUser.full_name}`);
    },
    [notify]
  );

  const handleSignOut = useCallback(() => {
    clearStudentReadCache();
    prefetchedCbtSessionRef.current = null;
    setAuthToken(null);
    setUser(null);
    setAttempts([]);
    setActiveReview(null);
    notify('Signed out safely');
    navigate('/', true);
  }, [navigate, notify]);

  const handleResumeAttempt = useCallback(
    (attemptId: string) => {
      navigate(`/student/exam/${encodeURIComponent(attemptId)}`);
    },
    [navigate]
  );

  const handleAttemptStarted = useCallback(
    (attemptId: string, session?: AttemptSessionPayload) => {
      prefetchedCbtSessionRef.current = session ?? null;
      navigate(`/student/exam/${encodeURIComponent(attemptId)}`);
    },
    [navigate]
  );

  const handleExitCbtToTests = useCallback(() => {
    prefetchedCbtSessionRef.current = null;
    navigate('/student/tests');
  }, [navigate]);

  const handleCbtSubmitted = useCallback(
    (attemptId: string) => {
      clearStudentReadCache();
      prefetchedCbtSessionRef.current = null;
      setActiveReview(null);
      void loadAttempts();
      navigate(`/student/results?attempt=${encodeURIComponent(attemptId)}`, true);
    },
    [loadAttempts, navigate]
  );

  /* ==========================================================================
   * 1. SEPARATE ROLE-PROTECTED ADMIN LAYOUT (/admin)
   * ========================================================================== */
  if (route.kind === 'admin') {
    return (
      <div className="min-h-screen bg-[#f8f7fc] text-[#181326]">
        <header className="sticky top-0 z-30 border-b border-[#2e1065]/40 bg-[#181326] text-white">
          <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6d28d9] to-[#db2777] text-white shadow-sm">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold leading-tight tracking-tight">
                  Kinesis PE CBT — Admin Panel
                </div>
                <div className="text-[11px] text-[#b7aecb]">
                  {user?.role === 'admin'
                    ? `Signed in as ${user.full_name} (${user.email})`
                    : 'Role-protected examination operations workspace'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Student Site
              </button>
              {user && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-[#d6d0e3] hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
          <Suspense fallback={<RouteFallback />}>
            <PeAdminView
              user={user}
              categories={categories}
              onRequireAdminAuth={() => setAdminAuthModalOpen(true)}
              onCatalogChanged={() => void loadCategories()}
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
   * 2. FULL-FOCUS CBT EXAMINATION ROUTE (/student/exam/:attemptId)
   * ========================================================================== */
  if (route.kind === 'student_exam') {
    const authToken = getAuthToken();
    if (authChecking) {
      return <RouteFallback />;
    }
    if (!user || !authToken || !route.paramId) {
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
   * 3. PUBLIC ROUTES (/, /login, /register, /forgot-password, /reset-password)
   *    + PUBLIC BROWSING OF TESTS/PRACTICE WHEN UNAUTHENTICATED
   * ========================================================================== */
  const isPublicLayout =
    route.kind === 'home' ||
    route.kind === 'login' ||
    route.kind === 'register' ||
    route.kind === 'forgot_password' ||
    route.kind === 'reset_password' ||
    (!user &&
      (route.kind === 'student_tests' ||
        route.kind === 'student_test_detail' ||
        route.kind === 'student_practice'));

  if (isPublicLayout) {
    const sortParam = route.search.get('sort');
    const safeSort: 'latest' | 'popular' | 'duration' =
      sortParam === 'popular' || sortParam === 'duration' ? sortParam : 'latest';

    return (
      <div className="flex min-h-screen flex-col bg-[#f8f7fc]">
        <StudentHeader
          user={user}
          currentPath={route.pathname}
          onNavigate={(p) => navigate(p)}
          onSignOut={handleSignOut}
        />

        <div className="flex-1">
          {route.kind === 'home' && <PublicHomePage user={user} onNavigate={(p) => navigate(p)} />}

          {route.kind !== 'home' && (
            <Suspense fallback={<RouteFallback />}>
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

              {route.kind === 'student_tests' && (
                <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                  <StudentTestSeriesPage
                    initialSearch={route.search.get('search') || ''}
                    initialSort={safeSort}
                    onNavigate={(p) => navigate(p)}
                  />
                </div>
              )}

              {route.kind === 'student_test_detail' && route.paramId && (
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

              {route.kind === 'student_practice' && (
                <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                  <StudentPracticePage
                    initialSearch={route.search.get('search') || ''}
                    onNavigate={(p) => navigate(p)}
                  />
                </div>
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
   * 4. AUTHENTICATED STUDENT WORKSPACE SHELL (/student/*)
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

          {route.kind === 'student_tests' && (
            <StudentTestSeriesPage
              initialSearch={route.search.get('search') || ''}
              initialSort={safeSort}
              onNavigate={(p) => navigate(p)}
            />
          )}

          {route.kind === 'student_test_detail' && route.paramId && (
            <StudentTestDetailPage
              testId={route.paramId}
              user={user}
              onNavigate={(p) => navigate(p)}
              onResumeAttempt={handleResumeAttempt}
              onOpenResultReview={(id) => void openResultReview(id)}
            />
          )}

          {route.kind === 'student_test_instructions' && route.paramId && (
            <StudentExamInstructionsPage
              testId={route.paramId}
              onNavigate={(p) => navigate(p)}
              onAttemptStarted={handleAttemptStarted}
            />
          )}

          {route.kind === 'student_practice' && (
            <StudentPracticePage
              initialSearch={route.search.get('search') || ''}
              onNavigate={(p) => navigate(p)}
            />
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
                navigate('/student/results');
              }}
              onResumeAttempt={handleResumeAttempt}
              onNavigate={(p) => navigate(p)}
              onNotify={notify}
            />
          )}

          {route.kind === 'student_profile' && user && (
            <StudentProfilePage
              onUserUpdated={(updated) => setUser(updated)}
              onSignOut={handleSignOut}
              onNotify={notify}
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
