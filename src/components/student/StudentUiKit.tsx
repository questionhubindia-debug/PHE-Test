import { useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Flame,
  Gift,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  Tag,
  Trophy,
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
  onPrefetch,
  className,
  title,
  tabIndex,
  children,
}: {
  href: string;
  onNavigate: (path: string) => void;
  onPrefetch?: (path: string) => void;
  className?: string;
  title?: string;
  tabIndex?: number;
  children: ReactNode;
}) {
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onNavigate(href);
    }
  }
  return (
    <a
      href={href}
      title={title}
      tabIndex={tabIndex}
      onMouseEnter={onPrefetch ? () => onPrefetch(href) : undefined}
      onFocus={onPrefetch ? () => onPrefetch(href) : undefined}
      onClick={handleClick}
      className={className}
    >
      {children}
    </a>
  );
}

/** Brand emblem selecting the exact uploaded PNG icon resolution for the rendered size */
export function BrandMark({
  className = 'h-8 w-8',
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-0.5 ${
        inverted ? 'ring-1 ring-white/30 shadow-xs' : 'border border-[#E5E7EB]'
      } ${className}`}
    >
      <img
        src="/android-chrome-192x192.png"
        srcSet="/favicon-16x16.png 16w, /favicon-32x32.png 32w, /apple-touch-icon.png 180w, /android-chrome-192x192.png 192w, /android-chrome-512x512.png 512w"
        sizes="(max-width: 640px) 32px, 40px"
        width={36}
        height={36}
        decoding="async"
        alt="The Physical Education logo"
        referrerPolicy="no-referrer"
        className="h-full w-full object-contain"
      />
    </span>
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
      className="inline-flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8A1C7C] rounded-lg shrink-0"
    >
      <BrandMark className="h-9 w-9 shrink-0" />
      <span className="text-[16px] sm:text-[17px] font-bold tracking-[-0.025em] text-[#1A1D3D] whitespace-nowrap">
        The <span className="text-[#8A1C7C]">Physical</span> Education
      </span>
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
    purple: 'bg-[#FDF2FA] text-[#8A1C7C] border-[#F3D1EC]',
    magenta: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    success: 'bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0]',
    warning: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    danger: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    neutral: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-semibold leading-snug ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

/* ---- Public Header (Guidely-Inspired High-Trust Clean Portal Header) ---- */

export function StudentHeader({
  user,
  currentPath,
  onNavigate,
  onPrefetch,
  onSignOut,
}: {
  user: Profile | null;
  currentPath: string;
  onNavigate: (path: string) => void;
  onPrefetch?: (path: string) => void;
  onSignOut: () => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopSearchOpen, setDesktopSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const primaryNav = [
    { label: 'Mock Tests', path: '/mock-tests' },
    { label: 'Daily Challenge', path: '/daily-challenge' },
    { label: 'Leaderboard', path: '/leaderboard' },
    { label: 'Pricing', path: '/pricing' },
    { label: 'Refer & Earn', path: '/refer' },
    { label: 'Practice MCQs', shortSuffix: ' MCQs', path: '/practice-questions' },
  ];

  const mobileLinks = [
    { label: 'Home', path: '/' },
    { label: 'Mock Tests', path: '/mock-tests' },
    { label: 'Daily Challenge', path: '/daily-challenge' },
    { label: 'Leaderboard', path: '/leaderboard' },
    { label: 'Pricing', path: '/pricing' },
    { label: 'Refer & Earn', path: '/refer' },
    { label: 'Practice MCQs', path: '/practice-questions' },
    { label: 'Exam Guide', path: '/physical-education-exams' },
    { label: 'About Us', path: '/about-us' },
    { label: 'Contact', path: '/contact-us' },
    ...(user
      ? [
          { label: 'Dashboard', path: '/dashboard' },
          { label: 'Subscriptions', path: '/subscriptions' },
          { label: 'My Results', path: '/results' },
          { label: 'My Profile', path: '/profile' },
        ]
      : []),
    ...(user?.role === 'admin' ? [{ label: 'Admin Panel', path: '/admin' }] : []),
  ];

  function go(path: string) {
    setMobileOpen(false);
    setDesktopSearchOpen(false);
    onNavigate(path);
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      go('/mock-tests');
      return;
    }
    go(`/mock-tests?search=${encodeURIComponent(q)}`);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E7EB] bg-white shadow-[0_1px_3px_rgba(26,29,61,0.04)]">
      {/* Row 1: Brand + Navigation + Global Search Toggle + Auth CTAs */}
      <div className="mx-auto flex h-[56px] sm:h-[64px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 xl:gap-5">
          <BrandLogo onClick={() => go('/')} />

          <nav className="hidden items-center gap-0.5 xl:gap-1 lg:flex" aria-label="Main navigation">
            {primaryNav.map((item) => {
              const active =
                item.path === '/'
                  ? currentPath === '/'
                  : currentPath === item.path || currentPath.startsWith(`${item.path}/`);
              const isRefer = item.path === '/refer';
              return (
                <CrawlLink
                  key={item.path}
                  href={item.path}
                  onNavigate={go}
                  onPrefetch={onPrefetch}
                  className={`inline-flex items-center rounded-lg px-2 py-1.5 text-[12.5px] xl:px-2.5 xl:text-[13px] whitespace-nowrap shrink-0 transition ${
                    active
                      ? 'bg-[#FDF2FA] font-semibold text-[#8A1C7C]'
                      : isRefer
                        ? 'font-semibold text-[#8A1C7C] hover:bg-[#FDF2FA]'
                        : 'font-medium text-[#374151] hover:bg-[#F7F8FC] hover:text-[#8A1C7C]'
                  }`}
                >
                  {isRefer && <Gift className="mr-1 h-3.5 w-3.5 text-[#8A1C7C]" />}
                  {'shortSuffix' in item && item.shortSuffix ? (
                    <>
                      <span>Practice</span>
                      <span className="hidden xl:inline">{item.shortSuffix}</span>
                    </>
                  ) : (
                    item.label
                  )}
                </CrawlLink>
              );
            })}
          </nav>
        </div>

        <div className="hidden items-center gap-2 md:flex shrink-0">
          <button
            type="button"
            onClick={() => setDesktopSearchOpen((prev) => !prev)}
            aria-label="Search mock tests"
            aria-expanded={desktopSearchOpen}
            title="Search mock tests"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition cursor-pointer ${
              desktopSearchOpen
                ? 'border-[#8A1C7C] bg-[#FDF2FA] text-[#8A1C7C]'
                : 'border-[#E5E7EB] bg-[#F7F8FC] text-[#4B5563] hover:border-[#8A1C7C] hover:text-[#8A1C7C]'
            }`}
          >
            {desktopSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
          </button>

          {user ? (
            <>
              <CrawlLink
                href="/dashboard"
                onNavigate={go}
                onPrefetch={onPrefetch}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-3.5 py-2 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#6E1463] whitespace-nowrap shrink-0"
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Dashboard
              </CrawlLink>
              <CrawlLink
                href="/profile"
                onNavigate={go}
                onPrefetch={onPrefetch}
                title={user.full_name}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F3D1EC] bg-[#FDF2FA] text-xs font-bold text-[#8A1C7C] transition hover:border-[#8A1C7C] shrink-0"
              >
                {getInitials(user.full_name)}
              </CrawlLink>
            </>
          ) : (
            <>
              <CrawlLink
                href="/login"
                onNavigate={go}
                onPrefetch={onPrefetch}
                className="rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] whitespace-nowrap shrink-0"
              >
                Login
              </CrawlLink>
              <CrawlLink
                href="/register"
                onNavigate={go}
                onPrefetch={onPrefetch}
                className="inline-flex items-center rounded-lg bg-[#8A1C7C] px-3.5 py-2 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#6E1463] whitespace-nowrap shrink-0"
              >
                <span>Register</span>
                <span className="hidden xl:inline">&nbsp;for Free</span>
              </CrawlLink>
            </>
          )}
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#1A1D3D] lg:hidden shrink-0"
          aria-label="Toggle menu"
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {desktopSearchOpen && (
        <div className="hidden border-t border-[#E5E7EB] bg-[#F7F8FC] px-4 py-2.5 md:block">
          <form onSubmit={handleSearchSubmit} className="mx-auto flex max-w-2xl items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search mock tests, UP TGT, UGC NET, anatomy topics..."
                aria-label="Search Physical Education mock tests"
                className="w-full rounded-lg border border-[#D1D5DB] bg-white py-2 pl-9 pr-3 text-sm text-[#111827] placeholder-[#6B7280] outline-none focus:border-[#8A1C7C] focus:ring-2 focus:ring-[#8A1C7C]/15"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#6E1463] cursor-pointer"
            >
              Search
            </button>
          </form>
        </div>
      )}

      {mobileOpen && (
        <div className="border-t border-[#E5E7EB] bg-white px-4 py-4 shadow-lg lg:hidden">
          <form onSubmit={handleSearchSubmit} className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search mock tests or topics..."
              className="w-full rounded-lg border border-[#E5E7EB] bg-[#F7F8FC] py-2 pl-9 pr-3 text-sm text-[#111827] outline-none focus:border-[#8A1C7C] focus:bg-white"
            />
          </form>
          <div className="flex flex-col gap-1">
            {mobileLinks.map((item) => (
              <CrawlLink
                key={item.path}
                href={item.path}
                onNavigate={go}
                className="rounded-lg px-3.5 py-2.5 text-left text-sm font-medium text-[#1A1D3D] hover:bg-[#FDF2FA] hover:text-[#8A1C7C]"
              >
                {item.label}
              </CrawlLink>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2 border-t border-[#E5E7EB] pt-4">
            {user ? (
              <>
                <CrawlLink
                  href="/dashboard"
                  onNavigate={go}
                  className="w-full rounded-lg bg-[#8A1C7C] px-4 py-2.5 text-center text-sm font-semibold text-white"
                >
                  Open Student Dashboard
                </CrawlLink>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onSignOut();
                  }}
                  className="w-full rounded-lg border border-[#E5E7EB] px-4 py-2.5 text-center text-sm font-medium text-[#4B5563]"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <CrawlLink
                  href="/register"
                  onNavigate={go}
                  className="w-full rounded-lg bg-[#8A1C7C] px-4 py-2.5 text-center text-sm font-semibold text-white"
                >
                  Register for Free
                </CrawlLink>
                <CrawlLink
                  href="/login"
                  onNavigate={go}
                  className="w-full rounded-lg border border-[#D1D5DB] px-4 py-2.5 text-center text-sm font-semibold text-[#1A1D3D]"
                >
                  Login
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
  { label: 'Daily Challenge', path: '/daily-challenge', icon: Flame, exact: false },
  { label: 'Weekly Leaderboard', path: '/leaderboard', icon: Trophy, exact: false },
  { label: 'Pricing & Plans', path: '/pricing', icon: Tag, exact: false },
  { label: 'Refer & Earn', path: '/refer', icon: Gift, exact: false },
  { label: 'Subscriptions', path: '/subscriptions', icon: Layers, exact: false },
  { label: 'Practice Questions', path: '/practice-questions', icon: BookOpen, exact: false },
  { label: 'My Results', path: '/results', icon: BarChart3, exact: false },
  { label: 'Question Feedback', path: '/feedback', icon: Flag, exact: false },
  { label: 'My Profile', path: '/profile', icon: UserIcon, exact: false },
];

export function StudentWorkspaceShell({
  user,
  currentPath,
  onNavigate,
  onPrefetch,
  onSignOut,
  children,
}: {
  user: Profile | null;
  currentPath: string;
  onNavigate: (path: string) => void;
  onPrefetch?: (path: string) => void;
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
    <div className="flex min-h-screen bg-[#F7F8FC] text-[#111827]">
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#1A1D3D]/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[264px] shrink-0 flex-col border-r border-[#E5E7EB] bg-white px-4 py-5 transition-transform duration-200 lg:static lg:translate-x-0 ${
          drawerOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-1 pb-6">
          <BrandLogo onClick={() => go('/')} />
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-2.5 pb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B7280]">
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
                onPrefetch={onPrefetch}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-medium transition ${
                  active
                    ? 'bg-[#8A1C7C] text-white shadow-xs'
                    : 'text-[#4B5563] hover:bg-[#FDF2FA] hover:text-[#8A1C7C]'
                }`}
              >
                <Icon className={`h-[17px] w-[17px] ${active ? 'text-white' : 'text-[#6B7280]'}`} />
                <span>{item.label}</span>
              </CrawlLink>
            );
          })}
        </nav>

        <div className="mt-6 rounded-xl border border-[#F3D1EC] bg-[#FDF2FA] p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#8A1C7C]">
            <Compass className="h-4 w-4 text-[#8A1C7C]" />
            India’s 1st PE Real-CBT
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-[#4B5563]">
            Prepare Smart. Practice More. Achieve Success with real NTA-format bilingual PE mock tests.
          </p>
        </div>

        <div className="mt-4 border-t border-[#E5E7EB] pt-4">
          {user ? (
            <div className="flex items-center gap-2.5">
              <CrawlLink
                href="/profile"
                onNavigate={go}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 text-left hover:bg-[#F7F8FC]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#F3D1EC] bg-[#FDF2FA] text-xs font-bold text-[#8A1C7C]">
                  {getInitials(user.full_name)}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold text-[#111827]">{user.full_name}</div>
                  <div className="truncate text-[11px] text-[#6B7280]">{user.email}</div>
                </div>
              </CrawlLink>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E5E7EB] text-[#6B7280] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <CrawlLink
              href={`/login?next=${encodeURIComponent(currentPath)}`}
              onNavigate={go}
              className="block w-full rounded-lg bg-[#8A1C7C] px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-[#6E1463]"
            >
              Sign In to Track Progress
            </CrawlLink>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[64px] items-center justify-between gap-4 border-b border-[#E5E7EB] bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#1A1D3D] lg:hidden"
              aria-label="Open student menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-[#6B7280] min-w-0">
              <CrawlLink
                href="/"
                onNavigate={go}
                className="font-medium hover:text-[#8A1C7C] truncate max-w-[150px] sm:max-w-none"
              >
                The Physical Education
              </CrawlLink>
              <span className="text-[#9CA3AF]">/</span>
              <span className="font-semibold text-[#1A1D3D] truncate">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user?.role === 'admin' && (
              <CrawlLink
                href="/admin"
                onNavigate={go}
                onPrefetch={onPrefetch}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Admin</span>
                <span className="hidden md:inline">Panel</span>
              </CrawlLink>
            )}
            <CrawlLink
              href="/mock-tests"
              onNavigate={go}
              onPrefetch={onPrefetch}
              title="Browse Mock Tests"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F7F8FC] px-3 py-1.5 text-xs font-medium text-[#4B5563] hover:border-[#F3D1EC] hover:bg-[#FDF2FA] hover:text-[#8A1C7C] whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Browse Mock Tests</span>
            </CrawlLink>
            {user ? (
              <CrawlLink
                href="/profile"
                onNavigate={go}
                className="flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white py-1 pl-1 pr-2.5 text-xs font-medium text-[#111827] hover:border-[#F3D1EC]"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FDF2FA] text-[11px] font-bold text-[#8A1C7C]">
                  {getInitials(user.full_name)}
                </span>
                <span className="hidden max-w-[140px] truncate sm:inline">{user.full_name}</span>
              </CrawlLink>
            ) : (
              <CrawlLink
                href={`/login?next=${encodeURIComponent(currentPath)}`}
                onNavigate={go}
                className="rounded-lg bg-[#8A1C7C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#6E1463]"
              >
                Login
              </CrawlLink>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>

        <footer className="border-t border-[#E5E7EB] bg-white px-4 py-4 text-xs text-[#6B7280] sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-2 sm:flex-row">
            <span>© 2026 The Physical Education (thephysicaleducation.in)</span>
            <div className="flex flex-wrap items-center gap-4">
              <CrawlLink href="/mock-tests" onNavigate={go} className="hover:text-[#8A1C7C]">
                Mock Tests
              </CrawlLink>
              <CrawlLink href="/about-us" onNavigate={go} className="hover:text-[#8A1C7C]">
                About Us
              </CrawlLink>
              <CrawlLink href="/privacy-policy" onNavigate={go} className="hover:text-[#8A1C7C]">
                Privacy
              </CrawlLink>
              <CrawlLink href="/contact-us" onNavigate={go} className="hover:text-[#8A1C7C]">
                Contact
              </CrawlLink>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

/* ---- Public SEO & Legal Footer (Guidely Clean Light Multi-Column Style) ---- */

export function StudentFooter({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <footer className="border-t border-[#E5E7EB] bg-[#F9FAFB] text-[#4B5563]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <BrandLogo onClick={() => onNavigate('/')} />
            <p className="mt-3.5 max-w-sm text-[13.5px] leading-relaxed text-[#4B5563]">
              The Physical Education India — India’s first Physical Education CBT test series platform with real NTA format for UP TGT, UGC NET, KVS, NVS, DSSSB, RPSC PTI, B.P.Ed., and M.P.Ed. aspirants across India.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#F3D1EC] bg-[#FDF2FA] px-3 py-1.5 text-xs font-medium text-[#8A1C7C]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              Founded by Khilesh Sethiya · UGC NET Qualified
            </div>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-[13px] font-bold text-[#1A1D3D]">Company</h3>
            <ul className="mt-3.5 space-y-2.5 text-[13px]">
              <li>
                <CrawlLink href="/about-us" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  About Us &amp; Founder
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/contact-us" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Contact Us
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/privacy-policy" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Privacy Policy
                </CrawlLink>
              </li>
              <li>
                <CrawlLink
                  href="/terms-and-conditions"
                  onNavigate={onNavigate}
                  className="transition hover:text-[#8A1C7C]"
                >
                  Terms &amp; Conditions
                </CrawlLink>
              </li>
              <li>
                <CrawlLink
                  href="/refund-and-cancellation-policy"
                  onNavigate={onNavigate}
                  className="transition hover:text-[#8A1C7C]"
                >
                  Refund Policy
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/disclaimer" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Disclaimer
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/cookie-policy" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Cookie Policy
                </CrawlLink>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="text-[13px] font-bold text-[#1A1D3D]">Useful Links</h3>
            <ul className="mt-3.5 space-y-2.5 text-[13px]">
              <li>
                <CrawlLink href="/physical-education-india" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Physical Education in India
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/mock-tests" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Mock Test Series
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/pricing" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Pricing &amp; Exam Passes
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/refer" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Refer &amp; Earn Free Pass
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/daily-challenge" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Daily Questions Challenge
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/leaderboard" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Weekly Leaderboard
                </CrawlLink>
              </li>
              <li>
                <CrawlLink
                  href="/physical-education-exams"
                  onNavigate={onNavigate}
                  className="transition hover:text-[#8A1C7C]"
                >
                  Physical Education Exams Guide
                </CrawlLink>
              </li>
              <li>
                <CrawlLink
                  href="/practice-questions"
                  onNavigate={onNavigate}
                  className="transition hover:text-[#8A1C7C]"
                >
                  Topic-Wise Practice MCQs
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/dashboard" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Student Dashboard
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/subscriptions" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  My Subscriptions
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/results" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Results &amp; Score Reports
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/register" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Create Free Account
                </CrawlLink>
              </li>
              <li>
                <CrawlLink href="/admin" onNavigate={onNavigate} className="transition hover:text-[#8A1C7C]">
                  Admin Panel
                </CrawlLink>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="text-[13px] font-bold text-[#1A1D3D]">Get in Touch</h3>
            <div className="mt-3.5 space-y-3.5 text-[13px]">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FDF2FA] text-[#8A1C7C]">
                  <MapPin className="h-3.5 w-3.5" />
                </span>
                <div>
                  <div className="font-semibold text-[#1A1D3D]">Platform</div>
                  <div className="text-xs text-[#6B7280]">thephysicaleducation.in · Serving Aspirants Across India</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                  <Mail className="h-3.5 w-3.5" />
                </span>
                <div>
                  <div className="font-semibold text-[#1A1D3D]">System Architecture &amp; Tech</div>
                  <div className="text-xs text-[#6B7280]">
                    Ashish Mehar ·{' '}
                    <a href="mailto:me@ashishmehar.in" className="font-medium text-[#2563EB] hover:underline">
                      me@ashishmehar.in
                    </a>
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs text-[#4B5563]">
                <strong className="text-[#1A1D3D]">Prepare Smart. Practice More. Achieve Success.</strong>
                <p className="mt-1 text-[11.5px] text-[#6B7280]">
                  Server-verified NTA CBT simulation with persistent student sessions.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-[#E5E7EB] pt-6 text-xs text-[#6B7280] md:flex-row">
          <span>© 2026 The Physical Education (thephysicaleducation.in). All rights reserved.</span>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#8A1C7C]" />
              Server-verified CBT scoring
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Engineered by <strong className="font-semibold text-[#1A1D3D]">Ashish Mehar</strong> (
              <a href="mailto:me@ashishmehar.in" className="text-[#2563EB] hover:underline">
                me@ashishmehar.in
              </a>
              )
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
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#8A1C7C]">
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-[#1A1D3D] sm:text-[30px]">
          {title}
        </h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-[#4B5563]">{description}</p>}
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
    purple: 'bg-[#FDF2FA] text-[#8A1C7C]',
    magenta: 'bg-[#EFF6FF] text-[#2563EB]',
    success: 'bg-[#ECFDF5] text-[#15803D]',
    warning: 'bg-[#FFFBEB] text-[#B45309]',
  };
  return (
    <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_2px_8px_rgba(26,29,61,0.03)]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-[#6B7280]">{label}</span>
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconBg[accent]}`}>
          {icon}
        </div>
      </div>
      <div className="mt-3 text-2xl font-bold tracking-[-0.02em] text-[#1A1D3D] tabular-nums">
        {value}
      </div>
      {subtext && <p className="mt-1 text-xs text-[#6B7280]">{subtext}</p>}
    </div>
  );
}

/* ---- Test Card (Guidely-Style Package Card with Crisp Checkmarks & Plum Action) ---- */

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
  const availLabel =
    test.availability_state === 'upcoming'
      ? 'Scheduled'
      : test.availability_state === 'expired'
        ? 'Window Closed'
        : 'Live Now';
  const availColor =
    test.availability_state === 'upcoming'
      ? 'text-[#B45309]'
      : test.availability_state === 'expired'
        ? 'text-[#B91C1C]'
        : 'text-[#15803D]';

  const isPaid = Boolean(test.is_paid) && test.price_inr > 0;
  const isUnlocked = !isPaid || Boolean(test.has_access);
  const topLeftLabel = !isPaid
    ? 'Free Mock Test'
    : isUnlocked
      ? 'Unlocked · CBT Mock'
      : isFull
        ? 'Premium · Full-Length CBT'
        : 'Premium · Topic-Wise CBT';
  const topLeftTone = !isPaid || isUnlocked ? 'text-[#15803D]' : 'text-[#8A1C7C]';

  function handleOpen(e: MouseEvent<HTMLAnchorElement>) {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onViewTest(targetKey);
    }
  }

  return (
    <article className="group flex flex-col rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_2px_10px_rgba(26,29,61,0.04)] transition hover:border-[#D6A6CF] hover:shadow-[0_10px_28px_rgba(138,28,124,0.08)]">
      <div className="flex items-center justify-between gap-2 text-[11.5px]">
        <span className={`font-semibold ${topLeftTone}`}>{topLeftLabel}</span>
        <span className={`font-semibold ${availColor}`}>{availLabel}</span>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#2563EB]">
          {test.category_name}
        </span>
        {isPaid && !isUnlocked && (
          <span className="text-xs font-bold text-[#1A1D3D] tabular-nums">
            {test.mrp_inr > test.price_inr && (
              <span className="mr-1 font-normal text-[#9CA3AF] line-through">
                ₹{test.mrp_inr}
              </span>
            )}
            ₹{test.price_inr}
          </span>
        )}
      </div>

      <h3 className="mt-1 text-[16.5px] font-bold leading-snug tracking-[-0.015em] text-[#1A1D3D] group-hover:text-[#8A1C7C] transition-colors">
        <a href={href} onClick={handleOpen}>
          {test.exam_name}
        </a>
      </h3>

      <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-[#4B5563]">
        {test.short_description}
      </p>

      <ul className="mt-4 space-y-2 border-t border-[#F3F4F6] pt-3.5 text-[12.5px] text-[#374151]">
        <li className="flex items-center gap-2 tabular-nums">
          <Check className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
          <span>
            <strong className="font-semibold text-[#1A1D3D]">{test.question_count}</strong> Questions ·{' '}
            <strong className="font-semibold text-[#1A1D3D]">{test.duration_minutes}</strong> Minutes
          </span>
        </li>
        <li className="flex items-center gap-2 tabular-nums">
          <Check className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
          <span>
            Max Marks: <strong className="font-semibold text-[#1A1D3D]">{test.total_marks}</strong> (
            +{test.default_marks} /{' '}
            {test.negative_marks > 0 ? `-${test.negative_marks}` : '0 negative'})
          </span>
        </li>
        <li className="flex items-center gap-2">
          <Check className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
          <span>
            {test.language} · {test.attempt_limit !== null ? `${test.attempt_limit} attempt(s)` : 'Multiple attempts'}
          </span>
        </li>
      </ul>

      <div className="mt-auto pt-5">
        <a
          href={href}
          onClick={handleOpen}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#F3D1EC] bg-[#FDF2FA] px-4 py-2.5 text-[13px] font-semibold text-[#8A1C7C] transition group-hover:border-[#8A1C7C] group-hover:bg-[#8A1C7C] group-hover:text-white"
        >
          {isPaid && !isUnlocked ? (
            <>
              <Lock className="h-3.5 w-3.5" />
              Unlock · ₹{test.price_inr}
            </>
          ) : (
            <>
              View Mock Test
              <ArrowRight className="h-3.5 w-3.5" />
            </>
          )}
        </a>
      </div>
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
    <div className="group flex flex-col rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_2px_8px_rgba(26,29,61,0.03)] transition hover:border-[#D6A6CF] hover:shadow-[0_10px_24px_rgba(138,28,124,0.07)]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF2FA] text-[#8A1C7C] group-hover:bg-[#8A1C7C] group-hover:text-white transition-colors">
          <BookOpen className="h-4.5 w-4.5" />
        </div>
        <span className="text-xs font-medium text-[#6B7280] tabular-nums">
          {subject.topic_count} topics
        </span>
      </div>
      <h3 className="mt-4 text-[15.5px] font-bold tracking-[-0.015em] text-[#1A1D3D]">
        {subject.name}
      </h3>
      <p className="mt-1.5 flex-1 text-[12.5px] leading-relaxed text-[#4B5563]">{subject.description}</p>
      <div className="mt-4 flex items-center justify-between border-t border-[#F3F4F6] pt-3.5 text-xs">
        <span className="font-medium text-[#4B5563] tabular-nums">
          {subject.question_count} questions
        </span>
        <button
          type="button"
          onClick={() => onSelectSubject(subject)}
          className="inline-flex items-center gap-1 font-semibold text-[#8A1C7C] hover:text-[#6E1463]"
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
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2FA] text-[#8A1C7C]">
        {icon ?? <BookOpen className="h-5 w-5" />}
      </div>
      <h3 className="mt-4 text-lg font-bold text-[#1A1D3D]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#4B5563]">{description}</p>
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
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#B91C1C] shadow-sm">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-base font-bold text-[#7F1D1D]">Something went wrong</h3>
      <p className="mt-1 max-w-md text-sm text-[#991B1B]">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991B1B]"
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
          className="h-[270px] animate-pulse rounded-2xl border border-[#E5E7EB] bg-white p-5"
        >
          <div className="flex justify-between">
            <div className="h-4 w-28 rounded bg-[#E5E7EB]" />
            <div className="h-4 w-16 rounded bg-[#E5E7EB]" />
          </div>
          <div className="mt-5 h-5 w-3/4 rounded bg-[#E5E7EB]" />
          <div className="mt-2 h-4 w-full rounded bg-[#F3F4F6]" />
          <div className="mt-6 space-y-2">
            <div className="h-3.5 w-2/3 rounded bg-[#F3F4F6]" />
            <div className="h-3.5 w-3/4 rounded bg-[#F3F4F6]" />
            <div className="h-3.5 w-1/2 rounded bg-[#F3F4F6]" />
          </div>
          <div className="mt-6 h-10 w-full rounded-lg bg-[#FDF2FA]" />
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
    <div className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3">
      <span className="text-xs font-medium text-[#6B7280] tabular-nums">
        Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] px-3.5 py-1.5 text-xs font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] hover:text-[#8A1C7C] disabled:opacity-45"
        >
          <ChevronLeft className="h-4 w-4" />
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] px-3.5 py-1.5 text-xs font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] hover:text-[#8A1C7C] disabled:opacity-45"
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
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-[#1A1D3D]">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-[11px] text-[#6B7280]">{hint}</p>}
      {error && <p className="mt-1 text-xs font-medium text-[#B91C1C]">{error}</p>}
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
        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 pr-11 text-sm text-[#111827] outline-none transition focus:border-[#8A1C7C] focus:ring-2 focus:ring-[#8A1C7C]/15"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute inset-y-0 right-2 flex items-center px-2 text-[#6B7280] hover:text-[#1A1D3D]"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
