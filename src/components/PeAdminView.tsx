import { lazy, Suspense, useCallback, useState, type ComponentType } from 'react';
import {
  ArrowRight,
  BarChart3,
  FileJson,
  FileSpreadsheet,
  FolderTree,
  Gift,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Lock,
  MessageSquareWarning,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Users,
} from 'lucide-react';
import { AdminDashboardModule, type AdminModuleTab } from './admin/AdminDashboardAndTaxonomy.tsx';
import { adminApi } from '../lib/adminApi.ts';
import type { ExamCategory, Profile } from '../types/database.ts';

const loadAdminAnalyticsModule = () => import('./admin/AdminAnalyticsModule.tsx');
const loadAdminCategoriesModule = () => import('./admin/AdminCategoriesModule.tsx');
const loadAdminCustomizationModule = () => import('./admin/AdminCustomizationModule.tsx');
const loadAdminFeedbackModule = () => import('./admin/AdminFeedbackModule.tsx');
const loadAdminJsonUploadModule = () => import('./admin/AdminJsonUploadModule.tsx');
const loadAdminStudentsModule = () => import('./admin/AdminOperationsModules.tsx');
const loadAdminPremiumModule = () => import('./admin/AdminPremiumModule.tsx');
const loadAdminQuestionBank = () => import('./admin/AdminQuestionBank.tsx');
const loadAdminTestSeriesModule = () => import('./admin/AdminTestSeriesModule.tsx');

const AdminAnalyticsModule = lazy(() =>
  loadAdminAnalyticsModule().then((m) => ({ default: m.AdminAnalyticsModule }))
);
const AdminCategoriesModule = lazy(() =>
  loadAdminCategoriesModule().then((m) => ({ default: m.AdminCategoriesModule }))
);
const AdminCustomizationModule = lazy(() =>
  loadAdminCustomizationModule().then((m) => ({ default: m.AdminCustomizationModule }))
);
const AdminFeedbackModule = lazy(() =>
  loadAdminFeedbackModule().then((m) => ({ default: m.AdminFeedbackModule }))
);
const AdminJsonUploadModule = lazy(() =>
  loadAdminJsonUploadModule().then((m) => ({ default: m.AdminJsonUploadModule }))
);
const AdminStudentsModule = lazy(() =>
  loadAdminStudentsModule().then((m) => ({ default: m.AdminStudentsModule }))
);
const AdminPremiumModule = lazy(() =>
  loadAdminPremiumModule().then((m) => ({ default: m.AdminPremiumModule }))
);
const AdminQuestionBank = lazy(() =>
  loadAdminQuestionBank().then((m) => ({ default: m.AdminQuestionBank }))
);
const AdminTestSeriesModule = lazy(() =>
  loadAdminTestSeriesModule().then((m) => ({ default: m.AdminTestSeriesModule }))
);

function AdminTabSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
    </div>
  );
}

interface PeAdminViewProps {
  user: Profile | null;
  categories: ExamCategory[];
  onRequireAdminAuth: () => void;
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}

const ADMIN_TABS: Array<{
  id: AdminModuleTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'json_upload', label: 'Upload JSON', icon: FileJson },
  { id: 'catalog', label: 'Tests & Questions', icon: Layers },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'premium', label: 'Subscriptions & Pricing', icon: Tag },
  { id: 'referrals', label: 'Refer & Earn', icon: Gift },
  { id: 'feedback', label: 'Question Feedback', icon: MessageSquareWarning },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'settings', label: 'Customize', icon: SlidersHorizontal },
];

export function PeAdminView({
  user,
  categories,
  onRequireAdminAuth,
  onCatalogChanged,
  onNotify,
}: PeAdminViewProps) {
  const [activeTab, setActiveTab] = useState<AdminModuleTab>('dashboard');
  const [catalogView, setCatalogView] = useState<'tests' | 'questions'>('tests');

  const prefetchAdminTab = useCallback((tabId: AdminModuleTab) => {
    switch (tabId) {
      case 'analytics':
        void loadAdminAnalyticsModule();
        void adminApi.getAnalyticsOverview(30).catch(() => {});
        break;
      case 'json_upload':
        void loadAdminJsonUploadModule();
        void adminApi.getJsonImportHistory().catch(() => {});
        break;
      case 'catalog':
        void loadAdminTestSeriesModule();
        void adminApi.listTestSeries().catch(() => {});
        break;
      case 'categories':
        void loadAdminCategoriesModule();
        void adminApi.listCategories().catch(() => {});
        break;
      case 'premium':
        void loadAdminPremiumModule();
        void adminApi.getPremiumOverview().catch(() => {});
        break;
      case 'referrals':
        void loadAdminPremiumModule();
        void adminApi.getReferralOverview().catch(() => {});
        break;
      case 'feedback':
        void loadAdminFeedbackModule();
        void adminApi.getQuestionFeedback().catch(() => {});
        break;
      case 'students':
        void loadAdminStudentsModule();
        void adminApi.listStudents().catch(() => {});
        break;
      case 'settings':
        void loadAdminCustomizationModule();
        void adminApi.getSettings().catch(() => {});
        break;
      default:
        break;
    }
  }, []);

  if (!user || user.role !== 'admin') {
    return (
      <section className="mx-auto min-w-0 w-full max-w-5xl py-2 sm:py-6" id="admin">
        <div className="mb-5 sm:mb-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A1C7C]">
            Platform Management
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.03em] text-[#1A1D3D] sm:mt-1.5 sm:text-3xl">
            Admin Panel
          </h1>
          <p className="mt-1.5 max-w-2xl text-xs text-[#5F6368] sm:mt-2 sm:text-sm">
            Upload mock tests in JSON format, manage your question bank, publish test series, and monitor student attempts.
          </p>
        </div>

        <div className="grid gap-4 sm:gap-6 lg:grid-cols-12">
          <div className="min-w-0 flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-7 lg:col-span-7">
            <div>
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FDF2FA] text-[#8A1C7C] sm:h-12 sm:w-12">
                <Lock className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <h2 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-[#1A1D3D] sm:mt-5 sm:text-xl">
                Administrator Sign-In Required
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#5F6368] sm:mt-2.5 sm:text-sm">
                Every admin action is protected by server-side authentication and role checks. Sign in with your administrator credentials to manage mock tests and student records.
              </p>
              {user && user.role !== 'admin' && (
                <div className="mt-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs font-medium text-[#92400E] [overflow-wrap:anywhere] sm:px-4 sm:py-3">
                  Currently signed in as <strong>{user.full_name}</strong> ({user.email}) with a student role. Authenticate as an administrator below to switch sessions.
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3 sm:mt-7">
              <button
                type="button"
                onClick={onRequireAdminAuth}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#6E1463] whitespace-nowrap shrink-0 cursor-pointer sm:w-auto"
              >
                <ShieldCheck className="h-4 w-4" />
                Open Admin Sign-In
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-7 lg:col-span-5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8A1C7C]">
              Control Centre Capabilities
            </div>
            <div className="mt-4 space-y-4">
              {[
                {
                  icon: FileJson,
                  title: 'Direct JSON Upload',
                  desc: 'Upload full mock tests or MCQ arrays (including bilingual EN/HI) straight into Supabase.',
                },
                {
                  icon: FileSpreadsheet,
                  title: 'Mock Test Publishing',
                  desc: 'Configure durations, negative marking, publish drafts, or delete outdated tests.',
                },
                {
                  icon: HelpCircle,
                  title: 'Question Bank Editor',
                  desc: 'Search, filter, edit, approve, or delete individual questions with version history.',
                },
                {
                  icon: Users,
                  title: 'Students & Results',
                  desc: 'Review registered accounts, attempt scores, completion rates, and support notes.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2FA] text-[#8A1C7C] border border-[#F3D1EC]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1A1D3D]">{item.title}</div>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#5F6368]">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="page min-w-0 w-full max-w-full" id="admin">
      <div className="mb-4 flex flex-col justify-between gap-3 sm:mb-6 sm:flex-row sm:items-end sm:gap-4">
        <div className="min-w-0">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#8A1C7C] sm:text-[11px]">
            Platform Management · Control Centre
          </p>
          <h1 className="mt-1 text-xl font-bold tracking-[-0.03em] text-[#1A1D3D] sm:text-3xl">
            Admin Panel
          </h1>
          <p className="mt-1 text-xs text-[#5F6368] sm:mt-1.5 sm:text-sm">
            Upload JSON mock tests, manage questions, publish exams, and monitor student performance.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onMouseEnter={() => prefetchAdminTab('json_upload')}
            onFocus={() => prefetchAdminTab('json_upload')}
            onClick={() => setActiveTab('json_upload')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] whitespace-nowrap shrink-0 cursor-pointer sm:px-4 sm:py-2.5"
          >
            <FileJson className="h-3.5 w-3.5" />
            Upload JSON
          </button>
        </div>
      </div>

      {/* Admin Navigation — single swipeable strip on mobile, wrapped bar on larger screens */}
      <div
        className="mb-5 flex w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-xl border border-[#E5E7EB] bg-white p-1 sm:mb-6 sm:inline-flex sm:w-auto sm:flex-wrap"
        role="tablist"
        aria-label="Admin sections"
      >
        {ADMIN_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onMouseEnter={() => prefetchAdminTab(tab.id)}
              onFocus={() => prefetchAdminTab(tab.id)}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer sm:px-3.5 ${
                active
                  ? 'bg-[#8A1C7C] text-white'
                  : 'text-[#4B5563] hover:bg-[#FDF2FA] hover:text-[#8A1C7C]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-white' : 'text-[#8A1C7C]'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'dashboard' && (
        <AdminDashboardModule
          onNavigateTab={setActiveTab}
          onRequireAdminAuth={onRequireAdminAuth}
        />
      )}

      {activeTab !== 'dashboard' && (
        <Suspense fallback={<AdminTabSkeleton />}>
          {activeTab === 'analytics' && <AdminAnalyticsModule />}

          {activeTab === 'json_upload' && (
            <AdminJsonUploadModule
              categories={categories}
              onCatalogChanged={onCatalogChanged}
              onNotify={onNotify}
            />
          )}

          {activeTab === 'catalog' && (
            <div className="min-w-0 space-y-4">
              <div className="flex w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-lg border border-[#E5E7EB] bg-white p-1 sm:inline-flex sm:w-auto">
                <button
                  type="button"
                  onMouseEnter={() => void loadAdminTestSeriesModule()}
                  onClick={() => setCatalogView('tests')}
                  className={`flex-1 rounded-md px-3.5 py-1.5 text-center text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer sm:flex-initial ${
                    catalogView === 'tests'
                      ? 'bg-[#FDF2FA] text-[#8A1C7C]'
                      : 'text-[#5F6368] hover:text-[#1A1D3D]'
                  }`}
                >
                  Mock Tests
                </button>
                <button
                  type="button"
                  onMouseEnter={() => void loadAdminQuestionBank()}
                  onClick={() => setCatalogView('questions')}
                  className={`flex-1 rounded-md px-3.5 py-1.5 text-center text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer sm:flex-initial ${
                    catalogView === 'questions'
                      ? 'bg-[#FDF2FA] text-[#8A1C7C]'
                      : 'text-[#5F6368] hover:text-[#1A1D3D]'
                  }`}
                >
                  Question Bank
                </button>
              </div>

              {catalogView === 'tests' ? (
                <AdminTestSeriesModule
                  categories={categories}
                  onCatalogChanged={onCatalogChanged}
                  onNotify={onNotify}
                />
              ) : (
                <AdminQuestionBank onCatalogChanged={onCatalogChanged} onNotify={onNotify} />
              )}
            </div>
          )}

          {activeTab === 'categories' && (
            <AdminCategoriesModule
              onCatalogChanged={onCatalogChanged}
              onNotify={onNotify}
            />
          )}

          {(activeTab === 'premium' || activeTab === 'referrals') && (
            <AdminPremiumModule
              initialSubTab={activeTab === 'referrals' ? 'referrals' : 'subscriptions'}
              onCatalogChanged={onCatalogChanged}
              onNotify={onNotify}
            />
          )}

          {activeTab === 'feedback' && (
            <AdminFeedbackModule
              onCatalogChanged={onCatalogChanged}
              onNotify={onNotify}
            />
          )}

          {activeTab === 'students' && <AdminStudentsModule onNotify={onNotify} />}

          {activeTab === 'settings' && (
            <AdminCustomizationModule
              onCatalogChanged={onCatalogChanged}
              onNotify={onNotify}
            />
          )}
        </Suspense>
      )}
    </section>
  );
}
