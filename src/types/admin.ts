import type { QuestionDifficulty, QuestionType } from './database.ts';

export type AdminPermissionRole = 'super_admin' | 'admin';
export type EntityStatus = 'active' | 'inactive' | 'archived';
export type QuestionWorkflowStatus = 'draft' | 'pending_review' | 'approved' | 'archived';
export type QuestionSource = 'manual' | 'csv' | 'pdf' | 'ai';
export type JobStatus = 'queued' | 'processing' | 'needs_review' | 'completed' | 'failed';
export type AiProviderId = 'nvidia' | 'google';

export interface AdminSubject {
  subject_id: string;
  name: string;
  slug: string;
  description: string;
  display_order: number;
  status: EntityStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  topic_count?: number;
  question_count?: number;
}

export interface AdminTopic {
  topic_id: string;
  subject_id: string;
  parent_topic_id: string | null;
  name: string;
  slug: string;
  display_order: number;
  status: EntityStatus;
  created_at: string;
  updated_at: string;
  question_count?: number;
}

export interface QuestionWorkflowMeta {
  question_id: string;
  subject_id: string | null;
  topic_id: string | null;
  status: QuestionWorkflowStatus;
  source: QuestionSource;
  marks: number;
  negative_marks: number;
  tags: string[];
  syllabus_ref: string;
  language: string;
  version: number;
  updated_at: string;
  updated_by: string | null;
  version_history: Array<{
    version: number;
    question_text: string;
    options: string[];
    correct_index: number;
    explanation: string;
    saved_at: string;
    saved_by: string;
  }>;
}

export interface EnrichedAdminQuestion {
  question_id: string;
  question_text: string;
  question_type: QuestionType;
  image_url: string | null;
  topic: string;
  subject_name: string;
  subject_id: string | null;
  topic_id: string | null;
  difficulty: QuestionDifficulty;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  status: QuestionWorkflowStatus;
  source: QuestionSource;
  marks: number;
  negative_marks: number;
  tags: string[];
  syllabus_ref: string;
  language: string;
  version: number;
  missing_explanation: boolean;
  options: Array<{ option_id: string; option_text: string; option_order: number }>;
  correct_option_id: string;
  correct_index: number;
  explanation: string;
  used_in_exams: Array<{
    exam_id: string;
    exam_name: string;
    question_number: number;
    marks: number;
  }>;
  version_history: QuestionWorkflowMeta['version_history'];
}

export interface ImportJobRow {
  row_id: string;
  job_id: string;
  row_number: number;
  source_page?: string | null;
  source_excerpt?: string | null;
  question_text: string;
  options: [string, string, string, string];
  correct_index: number | null; // null when PDF has no explicit answer key
  subject: string;
  topic: string;
  difficulty: QuestionDifficulty;
  marks: number;
  negative_marks: number;
  explanation: string;
  validation_errors: string[];
  warnings: string[];
  confidence: number | null;
  review_status: 'pending' | 'accepted' | 'rejected' | 'duplicate' | 'error';
  approved_question_id?: string | null;
}

export interface ImportJob {
  job_id: string;
  job_type: 'csv' | 'xlsx' | 'pdf';
  file_name: string;
  status: JobStatus;
  total_rows: number;
  imported_rows: number;
  rejected_rows: number;
  duplicate_rows: number;
  error_rows: number;
  target_status: 'draft' | 'pending_review';
  summary: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  rows: ImportJobRow[];
}

export interface AiGeneratedQuestionItem {
  item_id: string;
  job_id: string;
  question_text: string;
  options: [string, string, string, string];
  correct_index: number;
  difficulty: QuestionDifficulty;
  subject: string;
  topic: string;
  marks: number;
  negative_marks: number;
  explanation: string;
  source_context: string;
  validation_status: 'valid' | 'warning' | 'invalid';
  validation_notes: string[];
  review_status: 'pending' | 'approved' | 'rejected';
  reviewed_by: string | null;
  approved_question_id: string | null;
  created_at: string;
}

export interface AiGenerationJob {
  job_id: string;
  provider: AiProviderId;
  model: string;
  subject: string;
  topic: string;
  difficulty: QuestionDifficulty;
  requested_count: number;
  language: string;
  source_context: string;
  instructions: string;
  status: JobStatus;
  error_message: string | null;
  created_by: string;
  created_at: string;
  items: AiGeneratedQuestionItem[];
}

export interface TestSeriesVersionRecord {
  version_number: number;
  status: 'draft' | 'published' | 'archived';
  published_at: string | null;
  created_at: string;
  created_by: string;
  question_ids: string[];
  total_marks: number;
  duration_minutes: number;
}

export interface TestSeriesMeta {
  exam_id: string;
  status: 'draft' | 'published' | 'archived';
  version: number;
  language: string;
  default_marks: number;
  negative_marks: number;
  unanswered_score: number;
  start_time: string | null;
  end_time: string | null;
  attempt_limit: number | null;
  review_policy: 'after_submit' | 'after_window' | 'never';
  randomize_questions: boolean;
  randomize_options: boolean;
  pause_allowed?: boolean;
  is_free_mock?: boolean;
  updated_at: string;
  versions: TestSeriesVersionRecord[];
}

export interface StudentAccountMeta {
  user_id: string;
  status: 'active' | 'suspended';
  support_notes: string;
  target_exam?: string;
  updated_at: string;
}

export interface AdminStudentRecord {
  user_id: string;
  full_name: string;
  email: string;
  role: 'student' | 'admin';
  admin_tier?: AdminPermissionRole;
  created_at: string;
  account_status: 'active' | 'suspended';
  support_notes: string;
  attempt_count: number;
  submitted_count: number;
  avg_score_pct: number;
  last_activity: string | null;
}

export interface AiUsageLog {
  log_id: string;
  provider: AiProviderId;
  model: string;
  feature: 'student_explanation' | 'pdf_import' | 'mcq_generation';
  status: 'success' | 'error' | 'fallback';
  actor_email: string;
  tokens_estimate: number | null;
  error_message: string | null;
  created_at: string;
}

export interface AdminAuditLog {
  audit_id: string;
  actor_id: string;
  actor_name: string;
  actor_email: string;
  action: string;
  resource_type: string;
  resource_id: string;
  metadata: Record<string, string | number | boolean | null>;
  created_at: string;
}

export interface PlatformSettings {
  platform_name: string;
  default_language: string;
  default_marks: number;
  default_negative_marks: number;
  default_instructions: string;
  default_review_policy: 'after_submit' | 'after_window' | 'never';
  ai_explanation_enabled: boolean;
  ai_pdf_import_enabled: boolean;
  ai_mcq_generator_enabled: boolean;
  ai_mcq_provider: AiProviderId;
  nvidia_nim_model: string;
  gemini_model: string;
  ai_rate_limit_per_hour: number;
  updated_at: string;
  updated_by: string | null;
}

export interface AdminDashboardSummary {
  totals: {
    subjects: number;
    topics: number;
    active_questions: number;
    draft_or_pending_questions: number;
    published_tests: number;
    draft_tests: number;
    registered_students: number;
    total_attempts: number;
    import_jobs_needing_attention: number;
  };
  content_health: {
    missing_explanations: number;
    incomplete_metadata: number;
    pending_review: number;
    pending_ai_drafts: number;
  };
  recent_activity: AdminAuditLog[];
  recent_attempts: Array<{
    attempt_id: string;
    student_name: string;
    student_email: string;
    exam_name: string;
    score: number | null;
    total_marks: number;
    status: string;
    started_at: string;
  }>;
  provider_status: {
    gemini_configured: boolean;
    nvidia_nim_configured: boolean;
    supabase_connected: boolean;
  };
}
