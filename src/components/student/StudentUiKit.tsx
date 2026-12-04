import { useState, type MouseEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { Profile } from '../../types/database.ts';
import type { StudentSubjectSummary, StudentTestCardItem } from '../../types/student.ts';

export function getInitials(name?: string | null): string {
  if (!name) return 'PE';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (name.slice(0, 2) || 'PE').toUpperCase();
}

export function CrawlLink({
  href,
  onNavigate,
  className,
  title,
  children,
}: {
  href: string;
  onNavigate: (path: string) => void;
  className?: string;
  title?: string;
  children: ReactNode;
}) {
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onNavigate(href);
    }
  }
  return (
    <a href={href} title={title} onClick={handleClick} className={className}>
      {children}
    </a>
  );
}

export function BrandLogo({ onClick }: { onClick?: () => void }) {
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    if (onClick && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onClick();
    }
  }

  return (
    <a
      href="/"
      onClick={handleClick}
      className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6d28d9] rounded-lg shrink-0"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6d28d9] to-[#db2777] text-white font-extrabold tracking-tight shadow-sm">
        <GraduationCap className="h-5 w-5" />
      </div>
      <div className="leading-tight">
        <div className="text-[15px] sm:text-[16px] font-extrabold tracking-tight text-[#181326] whitespace-nowrap">
          The Physical <span className="text-[#6d28d9]">Education</span>
        </div>
        <div className="text-[11px] font-medium text-[#6b6479] whitespace-nowrap">
          thephysicaleducation.in
        </div>
      </div>
    </a>
  );
}

/* ---- Status Badge ---- */

export function StatusBadge({
  tone = 'purple',
  children,
}: {
  tone?: 'purple' | 'magenta' | 'success' | 'warning' | 'danger' | 'neutral';
  children: ReactNode;
}) {
  const styles: Record<string, string> = {
    purple: 'bg-[#f3e8ff] text-[#6d28d9] border-[#e4d4fd]',
    magenta: 'bg-[#fdf2f8] text-[#be185d] border-[#fbcfe8]',
    success: 'bg-[#ecfdf3] text-[#15803d] border-[#bbf7d0]',
    warning: 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]',
    danger: 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]',
    neutral: 'bg-[#f4f2f9] text-[#524c63] border-[#e8e3ef]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold leading-none ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

/* ---- Public Header (Clean 1-Row, 3-Zone Navigation) ---- */

export function StudentHeader({
  user,
  currentPath,
  onNavigate,
  onSignOut,
}: {
  user: Profile | null;
  currentPath: string;
  onNavigate: (path: string) => void;
  onSignOut: () => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryNav = [
    { label: 'Home', path: '/' },
    { label: 'Mock Tests', path: '/mock-tests' },
    { label: 'Exam Guide', path: '/physical-education-exams' },
    { label: 'Practice', path: '/practice-questions' },
    { label: 'About Us', path: '/about-us' },
  ];

  const mobileLinks = [
    ...primaryNav,
    { label: 'Contact Us', path: '/contact-us' },
    ...(user
      ? [
          { label: 'Dashboard', path: '/dashboard' },
          { label: 'My Results', path: '/results' },
          { label: 'My Profile', path: '/profile' },
        ]
      : []),
    ...(user?.role === 'admin' ? [{ label: 'Admin Panel', path: '/admin' }] : []),
  ];

  function go(path: string) {
    setMobileOpen(false);
    onNavigate(path);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#e8e3ef] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <BrandLogo onClick={() => go('/')} />

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          {primaryNav.map((item) => {
            const active =
              item.path === '/'
                ? currentPath === '/'
                : currentPath === item.path || currentPath.startsWith(`${item.path}/`);
            return (
              <CrawlLink
                key={item.path}
                href={item.path}
                onNavigate={go}
                className={`inline-flex items-center rounded-lg px-3.5 py-2 text-[13px] font-semibold whitespace-nowrap shrink-0 transition ${
                  active
                    ? 'bg-[#f3e8ff] text-[#6d28d9]'
                    : 'text-[#4c455c] hover:bg-[#f4f2f9] hover:text-[#181326]'
                }`}
              >
                {item.label}
              </CrawlLink>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex shrink-0">
          {user ? (
            <>
              <CrawlLink
                href="/dashboard"
                onNavigate={go}
                className="inline-flex items-center gap-2 rounded-lg bg-[#6d28d9] px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm hover:bg-[#5b21b6] whitespace-nowrap shrink-0"
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </CrawlLink>
              <CrawlLink
                href="/profile"
                onNavigate={go}
                title={user.full_name}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e8e3ef] bg-[#f3e8ff] text-xs font-extrabold text-[#6d28d9] shrink-0"
              >
                {getInitials(user.full_name)}
              </CrawlLink>
            </>
          ) : (
            <>
              <CrawlLink
                href="/login"
                onNavigate={go}
                className="rounded-lg border border-[#e8e3ef] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#181326] hover:border-[#d5cce6] hover:bg-[#f8f7fc] whitespace-nowrap shrink-0"
              >
                Sign In
              </CrawlLink>
              <CrawlLink
                href="/register"
                onNavigate={go}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#6d28d9] px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm hover:bg-[#5b21b6] whitespace-nowrap shrink-0"
              >
                Start Free
                <ArrowRight className="h-4 w-4" />
              </CrawlLink>
            </>
          )}
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#e8e3ef] bg-white text-[#181326] md:hidden"
          aria-label="Toggle menu"
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#e8e3ef] bg-white px-4 py-4 shadow-lg md:hidden">
          <div className="flex flex-col gap-1">
            {mobileLinks.map((item) => (
              <CrawlLink
                key={item.path}
                href={item.path}
                onNavigate={go}
                className="rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-[#181326] hover:bg-[#f4f2f9]"
              >
                {item.label}
              </CrawlLink>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2 border-t border-[#e8e3ef] pt-4">
            {user ? (
              <>
                <CrawlLink
                  href="/dashboard"
                  onNavigate={go}
                  className="w-full rounded-lg bg-[#6d28d9] px-4 py-2.5 text-center text-sm font-semibold text-white"
                >
                  Open Student Dashboard
                </CrawlLink>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onSignOut();
                  }}
                  className="w-full rounded-lg border border-[#e8e3ef] px-4 py-2.5 text-center text-sm font-semibold text-[#6b6479]"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <CrawlLink
                  href="/register"
                  onNavigate={go}
                  className="w-full rounded-lg bg-[#6d28d9] px-4 py-2.5 text-center text-sm font-semibold text-white"
                >
                  Create Free Account
                </CrawlLink>
                <CrawlLink
                  href="/login"
                  onNavigate={go}
                  className="w-full rounded-lg border border-[#e8e3ef] px-4 py-2.5 text-center text-sm font-semibold text-[#181326]"
                >
                  Sign In
                </CrawlLink>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

/* ---- Authenticated Student Workspace Shell ---- */

const STUDENT_NAV_ITEMS = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, exact: true },
  { label: 'Mock Tests', path: '/mock-tests', icon: FileText, exact: false },
  { label: 'Practice Questions', path: '/practice-questions', icon: BookOpen, exact: false },
  { label: 'My Results', path: '/results', icon: BarChart3, exact: false },
  { label: 'My Profile', path: '/profile', icon: UserIcon, exact: false },
];

export function StudentWorkspaceShell({
  user,
  currentPath,
  onNavigate,
  onSignOut,
  children,
}: {
  user: Profile | null;
  currentPath: string;
  onNavigate: (path: string) => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  function go(path: string) {
    setDrawerOpen(false);
    onNavigate(path);
  }

  const activeLabel =
    STUDENT_NAV_ITEMS.find((item) =>
      item.exact
        ? currentPath === item.path
        : currentPath === item.path || currentPath.startsWith(`${item.path}/`)
    )?.label ?? 'Student Portal';

  return (
    <div className="flex min-h-screen bg-[#f8f7fc] text-[#181326]">
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#181326]/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[264px] shrink-0 flex-col border-r border-[#e8e3ef] bg-white px-4 py-5 transition-transform duration-200 lg:static lg:translate-x-0 ${
          drawerOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-1 pb-6">
          <BrandLogo onClick={() => go('/')} />
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="rounded-lg p-1.5 text-[#6b6479] hover:bg-[#f4f2f9] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-2 pb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#8d859c]">
          Student Workspace
        </div>

        <nav className="flex flex-1 flex-col gap-1" aria-label="Student navigation">
          {STUDENT_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? currentPath === item.path
              : currentPath === item.path || currentPath.startsWith(`${item.path}/`);
            return (
              <CrawlLink
                key={item.path}
                href={item.path}
                onNavigate={go}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-semibold transition ${
                  active
                    ? 'bg-gradient-to-r from-[#6d28d9] to-[#7c3aed] text-white shadow-sm'
                    : 'text-[#4c455c] hover:bg-[#f4f2f9] hover:text-[#181326]'
                }`}
              >
                <Icon className={`h-[18px] w-[18px] ${active ? 'text-white' : 'text-[#6d28d9]'}`} />
                <span>{item.label}</span>
              </CrawlLink>
            );
          })}
        </nav>

        <div className="mt-6 rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] p-3.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#6d28d9]">
            <Compass className="h-4 w-4" />
            PE Exam Readiness
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-[#6b6479]">
            Prepare Smart. Practice More. Achieve Success with timed bilingual mocks each week.
          </p>
        </div>

        <div className="mt-4 border-t border-[#e8e3ef] pt-4">
          {user ? (
            <div className="flex items-center gap-2.5">
              <CrawlLink
                href="/profile"
                onNavigate={go}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 text-left hover:bg-[#f4f2f9]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f3e8ff] text-xs font-extrabold text-[#6d28d9]">
                  {getInitials(user.full_name)}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-bold text-[#181326]">{user.full_name}</div>
                  <div className="truncate text-[11px] text-[#6b6479]">{user.email}</div>
                </div>
              </CrawlLink>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e8e3ef] text-[#6b6479] hover:border-[#fecaca] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <CrawlLink
              href={`/login?next=${encodeURIComponent(currentPath)}`}
              onNavigate={go}
              className="block w-full rounded-xl bg-[#6d28d9] px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-[#5b21b6]"
            >
              Sign In to Track Progress
            </CrawlLink>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-4 border-b border-[#e8e3ef] bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#e8e3ef] bg-white text-[#181326] lg:hidden"
              aria-label="Open student menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-[#6b6479] min-w-0">
              <CrawlLink
                href="/"
                onNavigate={go}
                className="font-medium hover:text-[#6d28d9] truncate max-w-[140px] sm:max-w-none"
              >
                The Physical Education
              </CrawlLink>
              <span>/</span>
              <span className="font-bold text-[#181326] truncate">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user?.role === 'admin' && (
              <CrawlLink
                href="/admin"
                onNavigate={go}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8c8f5] bg-[#f3e8ff] px-2.5 sm:px-3 py-2 text-xs font-bold text-[#6d28d9] hover:bg-[#ead8fd] whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Admin</span>
                <span className="hidden md:inline">Panel</span>
              </CrawlLink>
            )}
            <CrawlLink
              href="/mock-tests"
              onNavigate={go}
              title="Browse Mock Tests"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e8e3ef] bg-[#f8f7fc] px-2.5 sm:px-3 py-2 text-xs font-semibold text-[#4c455c] hover:border-[#d8c8f5] hover:text-[#6d28d9] whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Browse Mock Tests</span>
            </CrawlLink>
            {user ? (
              <CrawlLink
                href="/profile"
                onNavigate={go}
                className="flex items-center gap-2 rounded-xl border border-[#e8e3ef] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#181326] hover:bg-[#f8f7fc]"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#f3e8ff] text-[11px] font-extrabold text-[#6d28d9]">
                  {getInitials(user.full_name)}
                </span>
                <span className="hidden max-w-[140px] truncate sm:inline">{user.full_name}</span>
              </CrawlLink>
            ) : (
              <CrawlLink
                href={`/login?next=${encodeURIComponent(currentPath)}`}
                onNavigate={go}
                className="rounded-lg bg-[#6d28d9] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5b21b6]"
              >
                Sign In
              </CrawlLink>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>

        <footer className="border-t border-[#e8e3ef] bg-white px-4 py-4 text-xs text-[#6b6479] sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-2 sm:flex-row">
            <span>© 2026 The Physical Education (thephysicaleducation.in)</span>
            <div className="flex flex-wrap items-center gap-4">
              <CrawlLink href="/mock-tests" onNavigate={go} className="hover:text-[#6d28d9]">
                Mock Tests
              </CrawlLink>
              <CrawlLink href="/about-us" onNavigate={go} className="hover:text-[#6d28d9]">
                About Us
              </CrawlLink>
              <CrawlLink href="/privacy-policy" onNavigate={go} className="hover:text-[#6d28d9]">
                Privacy
              </CrawlLink>
              <CrawlLink href="/contact-us" onNavigate={go} className="hover:text-[#6d28d9]">
                Contact
              </CrawlLink>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

/* ---- Public SEO & Legal Footer ---- */

export function StudentFooter({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <footer className="border-t border-[#e8e3ef] bg-[#181326] text-[#d6d0e3]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#6d28d9] to-[#db2777] text-white">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <div className="text-base font-extrabold text-white">The Physical Education</div>
                <div className="text-xs text-[#a99fc0]">thephysicaleducation.in</div>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#b7aecb]">
              Empowering Physical Education aspirants across India with bilingual CBT mock tests, topic-wise practice MCQs, and exam-oriented preparation for UGC NET, TGT, PGT, KVS, NVS, DSSSB, B.P.Ed., and M.P.Ed.
            </p>
            <p className="mt-3 text-xs font-semibold text-[#ddd6fe]">
              Founded by Khilesh Sethiya · Prepare Smart. Practice More. Achieve Success.
            </p>
          </div>

          <div className="lg:col-span-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Physical Education
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li>
                <CrawlLink href="/mock-tests" onNavigate={onNavigate} className="hover:text-white">
                  Mock Test Series
                </CrawlLink>
              </li>
              <li>
                <CrawlLink
                  href="/physical-education-exams"
                  onNavigate={onNavigate}
                  className="hover:text-white"
                >
                  Physical Education Exams Guide
                </CrawlLink>
              </li>
              <li>
                <CrawlLink
                  href="/practice-questions"
                  onNavigate={onNavigate}
                  className="hover:text-white"
                >
                  Practice Questions &amp; MCQs
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/dashboard" onNavigate={onNavigate} className="hover:text-white">
                  Student Dashboard
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/results" onNavigate={onNavigate} className="hover:text-white">
                  Results &amp; Score Reports
                </CrawlLink>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Platform</h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li>
                <CrawlLink href="/about-us" onNavigate={onNavigate} className="hover:text-white">
                  About Us &amp; Founder
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/contact-us" onNavigate={onNavigate} className="hover:text-white">
                  Contact Us
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/register" onNavigate={onNavigate} className="hover:text-white">
                  Create Free Account
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/login" onNavigate={onNavigate} className="hover:text-white">
                  Student Sign In
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/admin" onNavigate={onNavigate} className="hover:text-white">
                  Admin Panel
                </CrawlLink>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Legal &amp; Policies</h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li>
                <CrawlLink href="/privacy-policy" onNavigate={onNavigate} className="hover:text-white">
                  Privacy Policy
                </CrawlLink>
              </li>
              <li>
                <CrawlLink
                  href="/terms-and-conditions"
                  onNavigate={onNavigate}
                  className="hover:text-white"
                >
                  Terms &amp; Conditions
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/disclaimer" onNavigate={onNavigate} className="hover:text-white">
                  Disclaimer
                </CrawlLink>
              </li>
              <li>
                <CrawlLink
                  href="/refund-and-cancellation-policy"
                  onNavigate={onNavigate}
                  className="hover:text-white"
                >
                  Refund &amp; Cancellation Policy
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/cookie-policy" onNavigate={onNavigate} className="hover:text-white">
                  Cookie Policy
                </CrawlLink>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-[#9e94b5] md:flex-row">
          <span>
            © 2026 The Physical Education (thephysicaleducation.in). All rights reserved.
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#a78bfa]" />
              Server-verified CBT scoring
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 text-[#c8c0d8]">
              Engineered by <strong className="text-white">Ashish Mehar</strong>
              <a
                href="mailto:me@ashishmehar.in"
                className="inline-flex items-center gap-1 text-[#c4b5fd] hover:text-white hover:underline"
              >
                <Mail className="h-3 w-3" />
                me@ashishmehar.in
              </a>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ---- Page Heading ---- */

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        {eyebrow && (
          <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#6d28d9]">
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl font-extrabold tracking-tight text-[#181326] sm:text-[28px]">
          {title}
        </h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-[#6b6479]">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ---- Metric Card ---- */

export function MetricCard({
  label,
  value,
  subtext,
  icon,
  accent = 'purple',
}: {
  label: string;
  value: string;
  subtext?: string;
  icon: ReactNode;
  accent?: 'purple' | 'magenta' | 'success' | 'warning';
}) {
  const iconBg: Record<string, string> = {
    purple: 'bg-[#f3e8ff] text-[#6d28d9]',
    magenta: 'bg-[#fdf2f8] text-[#db2777]',
    success: 'bg-[#ecfdf3] text-[#15803d]',
    warning: 'bg-[#fffbeb] text-[#b45309]',
  };
  return (
    <div className="rounded-[18px] border border-[#e8e3ef] bg-white p-5 shadow-[0_8px_28px_rgba(36,20,65,0.05)]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[#6b6479]">{label}</span>
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconBg[accent]}`}>
          {icon}
        </div>
      </div>
      <div className="mt-3 text-2xl font-extrabold tracking-tight text-[#181326] tabular-nums">
        {value}
      </div>
      {subtext && <p className="mt-1 text-xs text-[#6b6479]">{subtext}</p>}
    </div>
  );
}

/* ---- Test Card ---- */

export function TestCard({
  test,
  onViewTest,
}: {
  test: StudentTestCardItem;
  onViewTest: (testSlugOrId: string) => void;
}) {
  const isFull = test.test_type === 'full_length';
  const targetKey = test.slug || test.exam_id;
  const href = `/mock-tests/${targetKey}`;
  const availBadge =
    test.availability_state === 'upcoming'
      ? { tone: 'warning' as const, label: 'Scheduled' }
      : test.availability_state === 'expired'
        ? { tone: 'danger' as const, label: 'Window Closed' }
        : { tone: 'success' as const, label: 'Available Now' };

  function handleOpen(e: MouseEvent<HTMLAnchorElement>) {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onViewTest(targetKey);
    }
  }

  return (
    <article className="group flex flex-col rounded-[18px] border border-[#e8e3ef] bg-white p-5 shadow-[0_8px_28px_rgba(36,20,65,0.05)] transition hover:-translate-y-0.5 hover:border-[#cdb8f6] hover:shadow-[0_14px_34px_rgba(109,40,217,0.10)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {test.is_free_mock ? (
            <StatusBadge tone="success">Free Mock Test</StatusBadge>
          ) : (
            <StatusBadge tone={isFull ? 'purple' : 'magenta'}>
              {isFull ? 'Full-Length Mock' : 'Topic-Wise Test'}
            </StatusBadge>
          )}
        </div>
        <StatusBadge tone={availBadge.tone}>{availBadge.label}</StatusBadge>
      </div>

      <div className="mt-3.5 text-[11px] font-bold uppercase tracking-wider text-[#8d859c]">
        {test.category_name}
      </div>
      <h3 className="mt-1 text-[17px] font-bold leading-snug text-[#181326] group-hover:text-[#6d28d9]">
        <a href={href} onClick={handleOpen} className="hover:underline">
          {test.exam_name}
        </a>
      </h3>
      <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-[#6b6479]">
        {test.short_description}
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-[#f0ecf7] bg-[#f8f7fc] p-3 text-center">
        <div>
          <div className="flex items-center justify-center gap-1 text-[11px] text-[#6b6479]">
            <HelpCircle className="h-3.5 w-3.5 text-[#6d28d9]" />
            Questions
          </div>
          <div className="mt-0.5 text-sm font-extrabold text-[#181326] tabular-nums">
            {test.question_count}
          </div>
        </div>
        <div className="border-x border-[#e8e3ef]">
          <div className="flex items-center justify-center gap-1 text-[11px] text-[#6b6479]">
            <Clock className="h-3.5 w-3.5 text-[#db2777]" />
            Duration
          </div>
          <div className="mt-0.5 text-sm font-extrabold text-[#181326] tabular-nums">
            {test.duration_minutes}m
          </div>
        </div>
        <div>
          <div className="flex items-center justify-center gap-1 text-[11px] text-[#6b6479]">
            <Award className="h-3.5 w-3.5 text-[#6d28d9]" />
            Marks
          </div>
          <div className="mt-0.5 text-sm font-extrabold text-[#181326] tabular-nums">
            {test.total_marks}
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 pt-1 text-xs text-[#6b6479]">
        <span>
          {test.attempt_limit !== null ? `Limit: ${test.attempt_limit} attempt(s)` : 'Multiple attempts'}
        </span>
        <span className="tabular-nums">-{test.negative_marks} negative</span>
      </div>

      <a
        href={href}
        onClick={handleOpen}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6d28d9] px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#5b21b6]"
      >
        View Test
        <ArrowRight className="h-4 w-4" />
      </a>
    </article>
  );
}

/* ---- Subject Card ---- */

export function SubjectCard({
  subject,
  onSelectSubject,
}: {
  subject: StudentSubjectSummary;
  onSelectSubject: (subject: StudentSubjectSummary) => void;
}) {
  return (
    <div className="flex flex-col rounded-[18px] border border-[#e8e3ef] bg-white p-5 shadow-[0_8px_28px_rgba(36,20,65,0.05)] transition hover:border-[#cdb8f6]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#f3e8ff] to-[#fdf2f8] text-[#6d28d9]">
          <BookOpen className="h-5 w-5" />
        </div>
        <StatusBadge tone="neutral">{subject.topic_count} topics</StatusBadge>
      </div>
      <h3 className="mt-4 text-base font-bold text-[#181326]">{subject.name}</h3>
      <p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-[#6b6479]">{subject.description}</p>
      <div className="mt-4 flex items-center justify-between border-t border-[#f0ecf7] pt-3.5 text-xs">
        <span className="font-semibold text-[#4c455c] tabular-nums">
          {subject.question_count} approved questions
        </span>
        <button
          type="button"
          onClick={() => onSelectSubject(subject)}
          className="inline-flex items-center gap-1 font-bold text-[#6d28d9] hover:text-[#5b21b6]"
        >
          Practice
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

/* ---- Empty / Error / Loading Skeleton ---- */

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[18px] border border-dashed border-[#d8cfe8] bg-white px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f3e8ff] text-[#6d28d9]">
        {icon ?? <BookOpen className="h-6 w-6" />}
      </div>
      <h3 className="mt-4 text-lg font-bold text-[#181326]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#6b6479]">{description}</p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[18px] border border-[#fecaca] bg-[#fef2f2] px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#b91c1c] shadow-sm">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-base font-bold text-[#7f1d1d]">Something went wrong</h3>
      <p className="mt-1 max-w-md text-sm text-[#991b1b]">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#b91c1c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991b1b]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Try Again
        </button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: cards }).map((_, idx) => (
        <div
          key={idx}
          className="h-[260px] animate-pulse rounded-[18px] border border-[#e8e3ef] bg-white p-5"
        >
          <div className="flex justify-between">
            <div className="h-5 w-24 rounded bg-[#ece7f6]" />
            <div className="h-5 w-20 rounded bg-[#ece7f6]" />
          </div>
          <div className="mt-5 h-5 w-3/4 rounded bg-[#ece7f6]" />
          <div className="mt-2 h-4 w-full rounded bg-[#f4f2f9]" />
          <div className="mt-6 h-16 w-full rounded-xl bg-[#f4f2f9]" />
          <div className="mt-6 h-10 w-full rounded-xl bg-[#ece7f6]" />
        </div>
      ))}
    </div>
  );
}

/* ---- Pagination ---- */

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-[#e8e3ef] bg-white px-4 py-3">
      <span className="text-xs font-semibold text-[#6b6479] tabular-nums">
        Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#e8e3ef] px-3 py-1.5 text-xs font-semibold text-[#181326] hover:bg-[#f8f7fc] disabled:opacity-45"
        >
          <ChevronLeft className="h-4 w-4" />
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#e8e3ef] px-3 py-1.5 text-xs font-semibold text-[#181326] hover:bg-[#f8f7fc] disabled:opacity-45"
        >
          Next
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/* ---- Auth Form Field & Password Field ---- */

export function AuthFormField({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string | null;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-bold text-[#181326]">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-[11px] text-[#6b6479]">{hint}</p>}
      {error && <p className="mt-1 text-xs font-medium text-[#b91c1c]">{error}</p>}
    </div>
  );
}

export function PasswordField({
  id,
  value,
  onChange,
  placeholder = '••••••••',
  autoComplete = 'current-password',
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="w-full rounded-xl border border-[#e8e3ef] bg-white px-3.5 py-2.5 pr-11 text-sm text-[#181326] outline-none transition focus:border-[#6d28d9] focus:ring-2 focus:ring-[#6d28d9]/15"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute inset-y-0 right-2 flex items-center px-2 text-[#6b6479] hover:text-[#181326]"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
