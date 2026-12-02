import { useState } from 'react';
import { AdminAiGeneratorModule } from './admin/AdminAiGeneratorModule.tsx';
import {
  AdminDashboardModule,
  AdminSubjectsTopicsModule,
  type AdminModuleTab,
} from './admin/AdminDashboardAndTaxonomy.tsx';
import { AdminImportsModule } from './admin/AdminImportsModule.tsx';
import {
  AdminAuditLogModule,
  AdminReportsModule,
  AdminSettingsModule,
  AdminStudentsModule,
} from './admin/AdminOperationsModules.tsx';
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

const ADMIN_TABS: Array<{ id: AdminModuleTab; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'subjects', label: 'Subjects & Topics' },
  { id: 'questions', label: 'Question Bank' },
  { id: 'imports', label: 'Imports (CSV / PDF)' },
  { id: 'ai_generator', label: 'AI Generator' },
  { id: 'test_series', label: 'Test Series' },
  { id: 'students', label: 'Students' },
  { id: 'reports', label: 'Reports' },
  { id: 'settings', label: 'Settings' },
  { id: 'audit_log', label: 'Audit Log' },
];

export function PeAdminView({
  user,
  categories,
  onRequireAdminAuth,
  onCatalogChanged,
  onNotify,
}: PeAdminViewProps) {
  const [activeTab, setActiveTab] = useState<AdminModuleTab>('dashboard');

  if (!user || user.role !== 'admin') {
    return (
      <section className="page" id="admin">
        <div className="page-heading">
          <div>
            <p className="eyebrow">PLATFORM MANAGEMENT</p>
            <h1>Admin Panel</h1>
            <p className="muted">Manage subjects, questions, imports, AI generation, test series, and students.</p>
          </div>
        </div>
        <div className="panel" style={{ maxWidth: 640, padding: 30 }}>
          <h2 style={{ marginBottom: 8 }}>Administrator access required</h2>
          <p className="muted" style={{ lineHeight: 1.6, marginBottom: 20 }}>
            Every admin screen and mutation is protected by server-side authentication and role checks. Sign in with your administrator account to access the Phase 3 Control Centre.
          </p>
          <button type="button" className="primary" onClick={onRequireAdminAuth}>
            Open Admin Access <span>→</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="page" id="admin">
      <div className="page-heading" style={{ marginBottom: 16 }}>
        <div>
          <p className="eyebrow">PLATFORM MANAGEMENT · PHASE 3 CONTROL CENTRE</p>
          <h1>Admin Panel</h1>
          <p className="muted">
            Manage subjects, question bank lifecycle, CSV/PDF imports, AI MCQ generation, versioned test series, and student records.
          </p>
        </div>
      </div>

      {/* 10-Module Admin Blueprint Navigation */}
      <div className="filter-row" style={{ marginBottom: 20 }}>
        {ADMIN_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`filter${activeTab === tab.id ? ' active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'dashboard' && <AdminDashboardModule onNavigateTab={setActiveTab} />}
      {activeTab === 'subjects' && <AdminSubjectsTopicsModule onNotify={onNotify} />}
      {activeTab === 'questions' && (
        <AdminQuestionBank onCatalogChanged={onCatalogChanged} onNotify={onNotify} />
      )}
      {activeTab === 'imports' && (
        <AdminImportsModule onCatalogChanged={onCatalogChanged} onNotify={onNotify} />
      )}
      {activeTab === 'ai_generator' && (
        <AdminAiGeneratorModule onCatalogChanged={onCatalogChanged} onNotify={onNotify} />
      )}
      {activeTab === 'test_series' && (
        <AdminTestSeriesModule
          categories={categories}
          onCatalogChanged={onCatalogChanged}
          onNotify={onNotify}
        />
      )}
      {activeTab === 'students' && <AdminStudentsModule onNotify={onNotify} />}
      {activeTab === 'reports' && <AdminReportsModule onNotify={onNotify} />}
      {activeTab === 'settings' && <AdminSettingsModule onNotify={onNotify} />}
      {activeTab === 'audit_log' && <AdminAuditLogModule onNotify={onNotify} />}
    </section>
  );
}
