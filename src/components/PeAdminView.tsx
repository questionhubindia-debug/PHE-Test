import { useState, type ComponentType } from 'react';
import {
  ArrowRight,
  FileJson,
  FileSpreadsheet,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Lock,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AdminDashboardModule, type AdminModuleTab } from './admin/AdminDashboardAndTaxonomy.tsx';
import { AdminJsonUploadModule } from './admin/AdminJsonUploadModule.tsx';
import { AdminStudentsModule } from './admin/AdminOperationsModules.tsx';
import { AdminQuestionBank } from './admin/AdminQuestionBank.tsx';
import { AdminTestSeriesModule } from './admin/AdminTestSeriesModule.tsx';
import type { ExamCategory, Profile } from '../types/database.ts';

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
  { id: 'json_upload', label: 'Upload JSON', icon: FileJson },
  { id: 'catalog', label: 'Tests & Questions', icon: Layers },
  { id: 'students', label: 'Students & Results', icon: Users },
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

  if (!user || user.role !== 'admin') {
    return (
      <section className="mx-auto max-w-5xl py-6" id="admin">
        <div className="mb-8">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">
            Platform Management
          </p>
          <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-[#181326]">
            Admin Panel
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#6b6479]">
            Upload mock tests in JSON format, manage your question bank, publish test series, and monitor student attempts.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-2xl border border-[#e8e3ef] bg-white p-7 lg:col-span-7">
            <div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f3e8ff] text-[#6d28d9]">
                <Lock className="h-6 w-6" />
              </div>
              <h2 className="mt-5 text-xl font-extrabold text-[#181326]">
                Administrator Sign-In Required
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#6b6479]">
                Every admin action is protected by server-side authentication and role checks. Sign in with your administrator credentials to manage mock tests and student records.
              </p>
              {user && user.role !== 'admin' && (
                <div className="mt-4 rounded-xl border border-[#fde68a] bg-[#fffbeb] px-4 py-3 text-xs font-medium text-[#92400e]">
                  Currently signed in as <strong>{user.full_name}</strong> ({user.email}) with a student role. Authenticate as an administrator below to switch sessions.
                </div>
              )}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onRequireAdminAuth}
                className="inline-flex items-center gap-2 rounded-xl bg-[#6d28d9] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#5b21b6] whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-4 w-4" />
                Open Admin Sign-In
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#e8e3ef] bg-white p-7 lg:col-span-5">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#6d28d9]">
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
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f8f7fc] text-[#6d28d9] border border-[#e8e3ef]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#181326]">{item.title}</div>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#6b6479]">{item.desc}</p>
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
    <section className="page" id="admin">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">
            Platform Management · Control Centre
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#181326] sm:text-3xl">
            Admin Panel
          </h1>
          <p className="mt-1.5 text-sm text-[#6b6479]">
            Upload JSON mock tests, manage questions, publish exams, and monitor student performance.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('json_upload')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#6d28d9] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#5b21b6] whitespace-nowrap shrink-0"
          >
            <FileJson className="h-3.5 w-3.5" />
            Upload JSON
          </button>
        </div>
      </div>

      {/* Simplified 4-Tab Admin Navigation */}
      <div
        className="mb-6 inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#e8e3ef] bg-white p-1"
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
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                active
                  ? 'bg-[#6d28d9] text-white'
                  : 'text-[#4c455c] hover:bg-[#f4f2f9] hover:text-[#181326]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-white' : 'text-[#6d28d9]'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'dashboard' && <AdminDashboardModule onNavigateTab={setActiveTab} />}

      {activeTab === 'json_upload' && (
        <AdminJsonUploadModule
          categories={categories}
          onCatalogChanged={onCatalogChanged}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'catalog' && (
        <div className="space-y-4">
          <div className="inline-flex items-center gap-1 rounded-lg border border-[#e8e3ef] bg-white p-1">
            <button
              type="button"
              onClick={() => setCatalogView('tests')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                catalogView === 'tests'
                  ? 'bg-[#f3e8ff] text-[#6d28d9]'
                  : 'text-[#6b6479] hover:text-[#181326]'
              }`}
            >
              Mock Tests
            </button>
            <button
              type="button"
              onClick={() => setCatalogView('questions')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                catalogView === 'questions'
                  ? 'bg-[#f3e8ff] text-[#6d28d9]'
                  : 'text-[#6b6479] hover:text-[#181326]'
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

      {activeTab === 'students' && <AdminStudentsModule onNotify={onNotify} />}
    </section>
  );
}
