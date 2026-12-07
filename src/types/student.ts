import type { ExamSection, Profile } from './database.ts';

export type StudentTestType = 'full_length' | 'topic_wise';

export type StudentTestEligibility =
  | 'available'
  | 'in_progress'
  | 'payment_required'
  | 'limit_reached'
  | 'not_yet_available'
  | 'expired'
  | 'unpublished'
  | 'login_required';

export type AccessSource = 'free' | 'admin' | 'purchased' | 'coupon' | 'all_access_pass' | 'admin_grant';

export interface AllAccessPassSummary {
  pass_id: string;
  name: string;
  tagline: string;
  price_inr: number;
  mrp_inr: number;
  validity_days: number | null;
  is_active: boolean;
  paid_tests_count?: number;
}

export interface StudentSubjectSummary {
  subject_id: string;
  name: string;
  slug: string;
  description: string;
  topic_count: number;
  question_count: number;
  topics: Array<{
    topic_id: string;
    name: string;
    slug: string;
    question_count: number;
  }>;
}

export interface StudentTestCardItem {
  exam_id: string;
  slug: string;
  exam_name: string;
  category_id: string;
  category_name: string;
  test_type: StudentTestType;
  short_description: string;
  question_count: number;
  duration_minutes: number;
  total_marks: number;
  default_marks: number;
  negative_marks: number;
  unanswered_score: number;
  section_count: number;
  section_names: string[];
  attempt_limit: number | null;
  start_time: string | null;
  end_time: string | null;
  availability_state: 'open' | 'upcoming' | 'expired';
  version: number;
  language: string;
  attempt_count_global: number;
  pause_allowed: boolean;
  is_free_mock: boolean;
  is_paid: boolean;
  price_inr: number;
  mrp_inr: number;
  included_in_pass: boolean;
  has_access?: boolean;
  created_at: string;
}

export interface StudentTestDetailPayload {
  test: StudentTestCardItem & {
    instructions: string;
    sections: ExamSection[];
    review_policy: 'after_submit' | 'after_window' | 'never';
  };
  eligibility: StudentTestEligibility;
  eligibility_message: string;
  has_access: boolean;
  access_source: AccessSource | null;
  payments_configured: boolean;
  all_access_pass: AllAccessPassSummary;
  student_attempts_used: number;
  active_attempt_id: string | null;
  latest_submitted_attempt_id: string | null;
}

export interface CouponValidationResult {
  valid: boolean;
  code: string;
  description: string;
  scope: 'any' | 'single_test' | 'all_access';
  discount_type: 'percent' | 'flat';
  discount_value: number;
  base_amount_inr: number;
  discount_inr: number;
  final_amount_inr: number;
  is_free_unlock: boolean;
}

export interface SubscribedTestItem {
  exam_id: string;
  slug: string;
  exam_name: string;
  category_name: string;
  test_type: StudentTestType;
  question_count: number;
  duration_minutes: number;
  total_marks: number;
  language: string;
  access_source: 'purchased' | 'coupon' | 'all_access_pass' | 'admin_grant';
  granted_at: string;
  expires_at: string | null;
  coupon_code: string | null;
}

export interface StudentEntitlementsPayload {
  has_all_access_pass: boolean;
  unlocked_exam_ids: string[];
  payments_configured: boolean;
  pass_config: AllAccessPassSummary;
  subscribed_tests: SubscribedTestItem[];
  entitlements: Array<{
    entitlement_id: string;
    scope: 'single_test' | 'all_access';
    exam_id: string | null;
    exam_name: string | null;
    source: string;
    coupon_code: string | null;
    granted_at: string;
    expires_at: string | null;
  }>;
  orders: Array<{
    order_id: string;
    scope: 'single_test' | 'all_access';
    exam_id: string | null;
    exam_name: string | null;
    final_amount_inr: number;
    coupon_code: string | null;
    gateway: string;
    status: string;
    created_at: string;
    paid_at: string | null;
  }>;
}

export interface PublicHomePayload {
  featured_tests: StudentTestCardItem[];
  latest_tests: StudentTestCardItem[];
  subjects: StudentSubjectSummary[];
  categories: Array<{
    category_id: string;
    category_name: string;
    description: string;
    parent_category_id?: string | null;
    display_order?: number;
  }>;
  stats: {
    published_tests: number;
    active_subjects: number;
    approved_questions: number;
  };
  live_tests_summary: {
    total_live_tests: number;
    free_tests_count: number;
    paid_tests_count: number;
    folder_counts: Array<{
      category_id: string;
      category_name: string;
      description?: string;
      parent_category_id?: string | null;
      display_order?: number;
      test_count: number;
      question_count: number;
    }>;
    live_tests: StudentTestCardItem[];
  };
}

export interface StudentTestsListPayload {
  items: StudentTestCardItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  categories: Array<{
    category_id: string;
    category_name: string;
    description?: string;
    parent_category_id?: string | null;
    display_order?: number;
    test_count?: number;
  }>;
  subjects: Array<{ subject_id: string; name: string; slug: string }>;
  all_access_pass?: AllAccessPassSummary;
  has_all_access_pass?: boolean;
}

export interface StudentDashboardPayload {
  student: {
    user_id: string;
    full_name: string;
    email: string;
    target_exam: string;
  };
  is_new_student: boolean;
  kpis: {
    tests_attempted: number;
    completed_tests: number;
    average_score_pct: number | null;
    best_score_pct: number | null;
    practice_minutes: number | null;
  };
  continue_preparation: {
    type: 'resume_attempt' | 'recommended_test';
    attempt_id?: string;
    test: StudentTestCardItem;
    started_at?: string;
  } | null;
  recommended_tests: StudentTestCardItem[];
  weekly_progress: Array<{
    day: string;
    date: string;
    attempts_count: number;
    avg_score_pct: number | null;
    is_today: boolean;
  }>;
  recent_activity: Array<{
    attempt_id: string;
    exam_id: string;
    exam_name: string;
    category_name: string;
    status: 'in_progress' | 'submitted';
    started_at: string;
    submitted_at: string | null;
    score: number | null;
    total_marks: number;
    percentage: number | null;
    review_allowed: boolean;
  }>;
}

export interface StudentProfilePayload {
  user: Profile;
  target_exam: string;
  available_target_exams: string[];
  stats: {
    tests_attempted: number;
    completed_tests: number;
  };
}

export interface StudentResultsPayload {
  attempts: Array<{
    attempt_id: string;
    exam_id: string;
    exam_name: string;
    category_name: string;
    status: 'in_progress' | 'submitted';
    started_at: string;
    submitted_at: string | null;
    score: number | null;
    total_marks: number;
    percentage: number | null;
    correct_count: number | null;
    incorrect_count: number | null;
    unanswered_count: number | null;
    duration_minutes: number;
    review_allowed: boolean;
    review_policy_note: string | null;
  }>;
}

export interface StudentPracticePayload {
  subjects: StudentSubjectSummary[];
  topics: Array<{
    topic_id: string;
    topic_name: string;
    subject_id: string | null;
    subject_name: string;
    question_count: number;
    matching_tests_count: number;
  }>;
  recent_topics: string[];
}
