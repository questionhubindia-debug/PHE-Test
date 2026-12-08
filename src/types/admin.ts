import type { QuestionDifficulty, QuestionType } from './database.ts';

export type AdminPermissionRole = 'super_admin' | 'admin';
export type EntityStatus = 'active' | 'inactive' | 'archived';
export type QuestionWorkflowStatus = 'draft' | 'pending_review' | 'approved' | 'archived';
export type QuestionSource = 'manual' | 'json' | 'csv' | 'pdf' | 'ai';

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

export interface JsonImportHistoryItem {
  import_id: string;
  file_name: string;
  mode: 'new_test' | 'append_test' | 'bank_only';
  exam_id: string | null;
  exam_name: string | null;
  imported_count: number;
  skipped_count: number;
  published: boolean;
  imported_by: string;
  created_at: string;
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
  is_paid?: boolean;
  price_inr?: number;
  mrp_inr?: number;
  included_in_pass?: boolean;
  updated_at: string;
  versions: TestSeriesVersionRecord[];
}

export type CouponDiscountType = 'percent' | 'flat';
export type CouponScope = 'any' | 'single_test' | 'all_access';

export interface CouponRecord {
  coupon_id: string;
  code: string;
  description: string;
  discount_type: CouponDiscountType;
  discount_value: number;
  scope: CouponScope;
  exam_ids: string[];
  max_uses: number | null;
  per_user_limit: number;
  used_count: number;
  expires_at: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentOrderRecord {
  order_id: string;
  user_id: string;
  user_email: string;
  user_name: string;
  scope: 'single_test' | 'all_access';
  exam_id: string | null;
  exam_name: string | null;
  base_amount_paise: number;
  discount_paise: number;
  final_amount_paise: number;
  currency: 'INR';
  coupon_code: string | null;
  coins_used?: number;
  gateway: 'cashfree' | 'razorpay' | 'coupon_free' | 'coins_free' | 'admin_grant';
  cashfree_order_id?: string | null;
  cashfree_payment_id?: string | null;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  status: 'created' | 'paid' | 'failed' | 'refunded';
  failure_reason: string | null;
  created_at: string;
  paid_at: string | null;
}

export interface UserEntitlementRecord {
  entitlement_id: string;
  user_id: string;
  user_email?: string;
  user_name?: string;
  scope: 'single_test' | 'all_access';
  exam_id: string | null;
  exam_name?: string | null;
  source: 'purchased' | 'coupon' | 'all_access_pass' | 'referral_coins' | 'admin_grant';
  order_id: string | null;
  coupon_code: string | null;
  granted_by: string | null;
  granted_at: string;
  expires_at: string | null;
  is_revoked: boolean;
}

export interface CouponRedemptionRecord {
  redemption_id: string;
  coupon_id: string;
  coupon_code: string;
  user_id: string;
  scope: 'single_test' | 'all_access';
  exam_id: string | null;
  order_id: string | null;
  discount_paise: number;
  redeemed_at: string;
}

export interface AllAccessPassConfig {
  pass_id: string;
  name: string;
  tagline: string;
  price_inr: number;
  mrp_inr: number;
  validity_days: number | null;
  is_active: boolean;
  updated_at: string;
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
  has_all_access_pass?: boolean;
  active_subscriptions_count?: number;
  subscribed_exam_ids?: string[];
  referral_code?: string | null;
  coin_balance?: number;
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
  default_paid_price_inr?: number;
  default_paid_mrp_inr?: number;
  target_exam_options?: string[];
  support_email?: string;
  announcement_banner?: string;
  updated_at: string;
  updated_by: string | null;
}

export interface AdminDashboardSummary {
  totals: {
    active_questions: number;
    draft_or_pending_questions: number;
    published_tests: number;
    draft_tests: number;
    free_tests?: number;
    paid_tests?: number;
    registered_students: number;
    students_attempted: number;
    total_attempts: number;
  };
  content_health: {
    missing_explanations: number;
    pending_review: number;
  };
  daily_challenge?: {
    date_ist: string;
    week_key: string;
    today_submissions: number;
    week_submissions: number;
    total_submissions: number;
  };
  referral_stats?: {
    is_enabled: boolean;
    total_wallets: number;
    total_referrals: number;
    converted_referrals: number;
    total_coins_circulating: number;
  };
  question_feedback?: {
    total: number;
    pending: number;
    under_review: number;
    resolved_fixed: number;
    dismissed: number;
    unresolved: number;
  };
  recent_imports: JsonImportHistoryItem[];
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
  supabase_connected: boolean;
}

export interface AdminQuestionFeedbackItem {
  feedback_id: string;
  question_id: string;
  user_id: string | null;
  user_name: string;
  user_email: string;
  source: 'mock_test' | 'daily_challenge' | 'student_section';
  attempt_id: string | null;
  exam_id: string | null;
  exam_name: string | null;
  issue_type:
    | 'wrong_answer_key'
    | 'wrong_explanation'
    | 'question_error'
    | 'translation_issue'
    | 'other';
  suggested_option_id: string | null;
  suggested_option_label: string | null;
  comment: string;
  question_snapshot: {
    question_text: string;
    topic: string;
    options: Array<{ option_id: string; option_text: string; option_order: number }>;
    correct_option_id: string;
    explanation: string;
  };
  live_question?: {
    question_id: string;
    question_text: string;
    topic: string;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    options: Array<{ option_id: string; option_text: string; option_order: number }>;
    correct_option_id: string;
    correct_index: number;
    explanation: string;
    is_active: boolean;
  } | null;
  status: 'pending' | 'under_review' | 'resolved_fixed' | 'dismissed';
  admin_note: string;
  resolved_by: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

export interface AdminQuestionFeedbackOverview {
  database_status: {
    sql_table_ready: boolean;
    storage_mode: 'supabase_sql_table' | 'supabase_config_blob' | 'local_json';
    migration_file: string;
    row_count: number | null;
  };
  summary: {
    total: number;
    pending: number;
    under_review: number;
    resolved_fixed: number;
    dismissed: number;
    unresolved: number;
    unique_questions_flagged: number;
  };
  items: AdminQuestionFeedbackItem[];
}

