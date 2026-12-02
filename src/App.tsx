import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, LogOut, ShieldCheck } from 'lucide-react';
import { AuthModal } from './components/AuthModal.tsx';
import { PeAdminView } from './components/PeAdminView.tsx';
import { PeExamView } from './components/PeInstructionsAndExamViews.tsx';
import { PublicHomePage } from './components/student/PublicHomePage.tsx';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './components/student/StudentAuthPages.tsx';
import { StudentDashboardPage } from './components/student/StudentDashboardPage.tsx';
import {
  StudentPracticePage,
  StudentProfilePage,
  StudentResultsPage,
} from './components/student/StudentSecondaryPages.tsx';
import {
  StudentExamInstructionsPage,
  StudentTestDetailPage,
  StudentTestSeriesPage,
} from './components/student/StudentTestsPages.tsx';
import {
  ErrorState,
  LoadingSkeleton,
  StudentFooter,
  StudentHeader,
  StudentWorkspaceShell,
} from './components/student/StudentUiKit.tsx';
import { api, setAuthToken } from './lib/api.ts';
import { safeRedirectPath } from './lib/studentApi.ts';
import type {
  AttemptHistoryItem,
  AttemptReviewPayload,
  AttemptSessionPayload,
  ExamCategory,
  Profile,
} from './types/database.ts';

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
  const [categories, setCategories] = useState<ExamCategory[]>([]);
  const [attempts, setAttempts] = useState<AttemptHistoryItem[]>([]);

  const [activeSession, setActiveSession] = useState<AttemptSessionPayload | null>(null);
  const [loadingExamSession, setLoadingExamSession] = useState(false);
  const [examSessionError, setExamSessionError] = useState<string | null>(null);

  const [activeReview, setActiveReview] = useState<AttemptReviewPayload | null>(null);
  const [loadingReview, setLoadingReview] = useState(false);

  const [adminAuthModalOpen, setAdminAuthModalOpen] = useState(false);

  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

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

  const loadCategories = useCallback(async () => {
    try {
      const res = await api.getCategories();
      setCategories(res.categories);
    } catch {
      // Categories used primarily by Admin Panel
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

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  // Enforce protected student routes cleanly
  const isProtectedStudentRoute =
    route.kind === 'student_dashboard' ||
    route.kind === 'student_test_instructions' ||
    route.kind === 'student_exam' ||
    route.kind === 'student_results' ||
    route.kind === 'student_profile';

  useEffect(() => {
    if (isProtectedStudentRoute && !user) {
      const next = encodeURIComponent(`${route.pathname}${route.search.toString() ? `?${route.search.toString()}` : ''}`);
      navigate(`/login?next=${next}`, true);
    }
  }, [isProtectedStudentRoute, user, route.pathname, route.search, navigate]);

  // Redirect already authenticated users away from /login or /register
  useEffect(() => {
    if (user && (route.kind === 'login' || route.kind === 'register')) {
      const next = safeRedirectPath(route.search.get('next'), '/student');
      navigate(next, true);
    }
  }, [user, route.kind, route.search, navigate]);

  // Load exam session when navigating directly to /student/exam/:attemptId
  useEffect(() => {
    if (route.kind !== 'student_exam' || !route.paramId || !user) return;
    if (activeSession && activeSession.attempt.attempt_id === route.paramId) return;

    let cancelled = false;
    setLoadingExamSession(true);
    setExamSessionError(null);
    api
      .getAttemptSession(route.paramId)
      .then((session) => {
        if (!cancelled) setActiveSession(session);
      })
      .catch((err) => {
        if (!cancelled) {
          setExamSessionError(err instanceof Error ? err.message : 'Unable to load exam attempt.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingExamSession(false);
      });
    return () => {
      cancelled = true;
    };
  }, [route.kind, route.paramId, user, activeSession]);

  // Open specific attempt review if ?attempt= is present on /student/results
  const openResultReview = useCallback(
    async (attemptId: string, pushUrl = true) => {
      setLoadingReview(true);
      if (pushUrl) {
        navigate(`/student/results?attempt=${encodeURIComponent(attemptId)}`);
      }
      try {
        const [review] = await Promise.all([
          api.getAttemptReview(attemptId),
          loadAttempts(),
        ]);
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
      setAuthToken(token);
      setUser(authedUser);
      notify(`Welcome, ${authedUser.full_name}`);
      await loadAttempts();
      navigate(safeRedirectPath(redirectTo, '/student'), true);
    },
    [loadAttempts, navigate, notify]
  );

  const handleAdminAuthenticated = useCallback(
    (authedUser: Profile, token: string) => {
      setAuthToken(token);
      setUser(authedUser);
      setAdminAuthModalOpen(false);
      notify(`Admin signed in as ${authedUser.full_name}`);
    },
    [notify]
  );

  const handleSignOut = useCallback(() => {
    setAuthToken(null);
    setUser(null);
    setAttempts([]);
    setActiveSession(null);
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
    (attemptId: string, session: AttemptSessionPayload) => {
      setActiveSession(session);
      navigate(`/student/exam/${encodeURIComponent(attemptId)}`);
    },
    [navigate]
  );

  const handleExamSubmitted = useCallback(
    async (review: AttemptReviewPayload) => {
      setActiveSession(null);
      setActiveReview(review);
      await loadAttempts();
      notify('Examination submitted and graded');
      navigate(`/student/results?attempt=${encodeURIComponent(review.attempt.attempt_id)}`, true);
    },
    [loadAttempts, navigate, notify]
  );

  /* ==========================================================================
   * 1. SEPARATE ROLE-PROTECTED ADMIN LAYOUT (/admin)
   * ========================================================================== */
  if (route.kind === 'admin') {
    return (
      <div className="min-h-screen bg-[#f6f8fb] text-[#172033]">
        <header className="sticky top-0 z-30 border-b border-[#e5eaf1] bg-[#0f172a] text-white">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2563eb] text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold leading-tight">Kinesis PE CBT — Admin Portal</div>
                <div className="text-[11px] text-slate-400">Separate role-protected operations workspace</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Student Site
              </button>
              {user && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
          <PeAdminView
            user={user}
            categories={categories}
            onRequireAdminAuth={() => setAdminAuthModalOpen(true)}
            onCatalogChanged={() => void loadCategories()}
            onNotify={notify}
          />
        </main>

        <AuthModal
          isOpen={adminAuthModalOpen}
          initialTab="admin"
          onClose={() => setAdminAuthModalOpen(false)}
          onAuthenticated={handleAdminAuthenticated}
        />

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
    return (
      <div className="min-h-screen bg-[#f6f8fb] px-3 py-4 sm:px-6">
        <div className="mx-auto max-w-[1380px]">
          {loadingExamSession ? (
            <LoadingSkeleton cards={2} />
          ) : examSessionError || !activeSession ? (
            <ErrorState
              message={examSessionError || 'Exam session could not be loaded.'}
              onRetry={() => navigate('/student/tests')}
            />
          ) : (
            <PeExamView
              session={activeSession}
              onSubmitted={(review) => void handleExamSubmitted(review)}
              onNotify={notify}
            />
          )}
        </div>
        <div className={`toast${toastVisible ? ' show' : ''}`} role="status" aria-live="polite">
          {toastMsg}
        </div>
      </div>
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
      </StudentWorkspaceShell>

      <div className={`toast${toastVisible ? ' show' : ''}`} role="status" aria-live="polite">
        {toastMsg}
      </div>
    </>
  );
}
