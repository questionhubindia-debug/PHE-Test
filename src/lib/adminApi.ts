import { getAuthToken } from './api.ts';
import type {
  AdminAuditLog,
  AdminDashboardSummary,
  AdminPermissionRole,
  AdminStudentRecord,
  AdminSubject,
  AdminTopic,
  AiGenerationJob,
  AiProviderId,
  AiUsageLog,
  EnrichedAdminQuestion,
  EntityStatus,
  ImportJob,
  PlatformSettings,
  QuestionWorkflowStatus,
  TestSeriesMeta,
} from '../types/admin.ts';
import type { ExamAttempt, ExamCatalogItem, Profile, QuestionDifficulty, QuestionType } from '../types/database.ts';

async function adminRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(path, { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload?.error === 'string' ? payload.error : `Request failed (${response.status})`);
  }
  return payload as T;
}

export interface AdminTestSeriesItem extends ExamCatalogItem {
  meta: TestSeriesMeta;
  question_ids: string[];
  attempt_count: number;
}

export interface AdminReportsPayload {
  questions: {
    total: number;
    by_topic: Record<string, number>;
    by_difficulty: Record<string, number>;
    by_status: Record<string, number>;
  };
  tests: { total: number; published: number; draft: number };
  students: {
    total: number;
    total_attempts: number;
    submitted_attempts: number;
    completion_rate: number;
  };
  imports: { total_jobs: number; completed: number; needs_review: number; failed: number };
  ai_usage: {
    total_calls: number;
    success: number;
    errors: number;
    fallbacks: number;
    recent_logs: AiUsageLog[];
  };
}

export const adminApi = {
  // Dashboard
  getDashboard: () =>
    adminRequest<{ summary: AdminDashboardSummary; admin_tier: AdminPermissionRole }>('/api/admin/dashboard'),

  // Subjects & Topics
  getSubjectsAndTopics: () =>
    adminRequest<{ subjects: AdminSubject[]; topics: AdminTopic[] }>('/api/admin/subjects'),
  createSubject: (body: { name: string; description: string; display_order?: number }) =>
    adminRequest<{ subject: AdminSubject }>('/api/admin/subjects', { method: 'POST', body: JSON.stringify(body) }),
  updateSubject: (
    subjectId: string,
    body: Partial<{ name: string; description: string; display_order: number; status: EntityStatus }>
  ) =>
    adminRequest<{ subject: AdminSubject }>(`/api/admin/subjects/${subjectId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  createTopic: (body: { subject_id: string; name: string; parent_topic_id?: string | null; display_order?: number }) =>
    adminRequest<{ topic: AdminTopic }>('/api/admin/topics', { method: 'POST', body: JSON.stringify(body) }),
  updateTopic: (
    topicId: string,
    body: Partial<{ name: string; subject_id: string; parent_topic_id: string | null; display_order: number; status: EntityStatus }>
  ) =>
    adminRequest<{ topic: AdminTopic }>(`/api/admin/topics/${topicId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  // Question Bank
  listQuestionBank: (params?: {
    search?: string;
    subject?: string;
    topic?: string;
    difficulty?: string;
    status?: string;
    source?: string;
    missing_explanation?: boolean;
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.subject) qs.set('subject', params.subject);
    if (params?.topic) qs.set('topic', params.topic);
    if (params?.difficulty) qs.set('difficulty', params.difficulty);
    if (params?.status) qs.set('status', params.status);
    if (params?.source) qs.set('source', params.source);
    if (params?.missing_explanation) qs.set('missing_explanation', 'true');
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    return adminRequest<{
      total: number;
      page: number;
      pageSize: number;
      questions: EnrichedAdminQuestion[];
      all_count: number;
    }>(`/api/admin/questions/bank?${qs.toString()}`);
  },
  createBankQuestion: (body: {
    question_text: string;
    question_type: QuestionType;
    image_url?: string | null;
    subject_id?: string | null;
    topic_id?: string | null;
    topic: string;
    difficulty: QuestionDifficulty;
    options: [string, string, string, string];
    correct_index: number;
    marks: number;
    negative_marks: number;
    explanation: string;
    status: QuestionWorkflowStatus;
    tags?: string;
    syllabus_ref?: string;
    language?: string;
  }) =>
    adminRequest<{ question: EnrichedAdminQuestion }>('/api/admin/questions/bank', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateBankQuestion: (questionId: string, body: Record<string, unknown>) =>
    adminRequest<{ question: EnrichedAdminQuestion }>(`/api/admin/questions/${questionId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  duplicateBankQuestion: (questionId: string) =>
    adminRequest<{ question: EnrichedAdminQuestion }>(`/api/admin/questions/${questionId}/duplicate`, {
      method: 'POST',
    }),

  // Bulk Imports (CSV/XLSX & PDF)
  downloadSampleCsv: async (): Promise<string> => {
    const token = getAuthToken();
    const res = await fetch('/api/admin/import/sample-csv', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Unable to download sample template.');
    return res.text();
  },
  previewCsvImport: (body: { file_name: string; base64_content?: string; csv_text?: string }) =>
    adminRequest<{
      headers: string[];
      total_rows: number;
      preview_rows: Array<Record<string, string>>;
      suggested_mapping: Record<string, string>;
    }>('/api/admin/import/csv/preview', { method: 'POST', body: JSON.stringify(body) }),
  commitCsvImport: (body: {
    file_name: string;
    base64_content?: string;
    csv_text?: string;
    mapping: Record<string, string>;
    target_status: 'draft' | 'pending_review';
    default_subject: string;
    default_topic: string;
    commit_valid?: boolean;
  }) =>
    adminRequest<{ job: ImportJob }>('/api/admin/import/csv', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  importPdf: (body: { file_name: string; base64_pdf: string; default_subject: string; default_topic: string }) =>
    adminRequest<{ job: ImportJob }>('/api/admin/import/pdf', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listImportJobs: () => adminRequest<{ jobs: ImportJob[] }>('/api/admin/import/jobs'),
  updateImportRow: (jobId: string, rowId: string, body: Record<string, unknown>) =>
    adminRequest<{ job: ImportJob }>(`/api/admin/import/${jobId}/rows/${rowId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  // AI Question Generator
  listAiJobs: () =>
    adminRequest<{
      jobs: AiGenerationJob[];
      provider_status: {
        gemini_configured: boolean;
        nvidia_nim_configured: boolean;
        default_gemini_model: string;
        default_nvidia_model: string;
      };
    }>('/api/admin/ai/jobs'),
  generateAiQuestions: (body: {
    provider: AiProviderId;
    subject: string;
    topic: string;
    difficulty: QuestionDifficulty;
    count: number;
    language: string;
    source_context: string;
    instructions: string;
  }) =>
    adminRequest<{ job: AiGenerationJob }>('/api/admin/ai/generate-questions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  regenerateAiQuestion: (body: { job_id: string; item_id: string; extra_instruction?: string }) =>
    adminRequest<{ job: AiGenerationJob }>('/api/admin/ai/regenerate-question', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  reviewAiQuestions: (body: {
    job_id: string;
    item_ids: string[];
    action: 'approve' | 'reject' | 'edit';
    edits?: Record<string, unknown>;
  }) =>
    adminRequest<{ job: AiGenerationJob; approved_count: number }>('/api/admin/ai/review-questions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Test Series Builder
  listTestSeries: () => adminRequest<{ tests: AdminTestSeriesItem[] }>('/api/admin/test-series'),
  createTestSeries: (body: Record<string, unknown>) =>
    adminRequest<{ test: AdminTestSeriesItem }>('/api/admin/test-series', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateTestSeries: (examId: string, body: Record<string, unknown>) =>
    adminRequest<{ test: AdminTestSeriesItem }>(`/api/admin/test-series/${examId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  previewTestSeries: (examId: string) =>
    adminRequest<{
      exam: ExamCatalogItem;
      questions: Array<{
        question_number: number;
        question_id: string;
        question_text: string;
        question_type: string;
        image_url: string | null;
        topic: string;
        difficulty: string;
        options: Array<{ option_id: string; option_text: string }>;
      }>;
    }>(`/api/admin/test-series/${examId}/preview`),

  // Students
  listStudents: () => adminRequest<{ students: AdminStudentRecord[] }>('/api/admin/students'),
  getStudentDetail: (studentId: string) =>
    adminRequest<{
      profile: Profile;
      meta: { status: 'active' | 'suspended'; support_notes: string; updated_at: string };
      attempts: Array<ExamAttempt & { exam_name: string; total_marks: number }>;
    }>(`/api/admin/students/${studentId}`),
  updateStudent: (
    studentId: string,
    body: { status?: 'active' | 'suspended'; support_notes?: string; admin_tier?: AdminPermissionRole }
  ) =>
    adminRequest<{ meta: { status: 'active' | 'suspended'; support_notes: string } }>(
      `/api/admin/students/${studentId}`,
      { method: 'PATCH', body: JSON.stringify(body) }
    ),

  // Reports, Settings & Audit Log
  getReports: () => adminRequest<AdminReportsPayload>('/api/admin/reports'),
  getSettings: () =>
    adminRequest<{
      settings: PlatformSettings;
      provider_status: {
        gemini_configured: boolean;
        nvidia_nim_configured: boolean;
        default_gemini_model: string;
        default_nvidia_model: string;
      };
      admin_tier: AdminPermissionRole;
    }>('/api/admin/settings'),
  updateSettings: (body: Partial<PlatformSettings>) =>
    adminRequest<{ settings: PlatformSettings }>('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  getAuditLogs: (params?: { action?: string; resource_type?: string }) => {
    const qs = new URLSearchParams();
    if (params?.action) qs.set('action', params.action);
    if (params?.resource_type) qs.set('resource_type', params.resource_type);
    return adminRequest<{ logs: AdminAuditLog[] }>(`/api/admin/audit-log?${qs.toString()}`);
  },

  // Safe Student Answer Explanation (Section 10 — Google Gemini)
  getStudentAiExplanation: (attempt_id: string, question_id: string) =>
    adminRequest<{
      explanation: string;
      source: 'gemini' | 'stored' | 'fallback';
      model?: string;
      cached: boolean;
      note?: string;
    }>('/api/ai/explanation', {
      method: 'POST',
      body: JSON.stringify({ attempt_id, question_id }),
    }),
};
