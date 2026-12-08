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

export type AccessSource =
  | 'free'
  | 'admin'
  | 'purchased'
  | 'coupon'
  | 'all_access_pass'
  | 'referral_coins'
  | 'admin_grant';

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
  access_source: 'purchased' | 'coupon' | 'all_access_pass' | 'referral_coins' | 'admin_grant';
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
  free_tests?: StudentTestCardItem[];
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

export interface StudentReferralSummary {
  referral_code: string;
  share_url: string;
  coin_balance: number;
  lifetime_earned: number;
  total_referred: number;
  subscribed_referred: number;
  referred_by_code: string | null;
  signup_reward_coins: number;
  up_tgt_purchase_bonus_coins: number;
  all_exam_purchase_bonus_coins: number;
  is_enabled: boolean;
}

export interface StudentDashboardPayload {
  student: {
    user_id: string;
    full_name: string;
    email: string;
    target_exam: string;
  };
  referral?: StudentReferralSummary;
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
  referral?: StudentReferralSummary;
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

export type PricingPlanId = 'free' | 'up_tgt_pass' | 'all_exam_pass';

export interface PricingPlanSummary {
  plan_id: PricingPlanId;
  name: string;
  short_name: string;
  tagline: string;
  price_inr: number;
  mrp_inr: number;
  validity_days: number | null;
  validity_label: string;
  is_active: boolean;
  is_popular?: boolean;
  daily_challenge_quota: number;
  exam_scope_label: string;
  highlights: string[];
  checkout_scope: 'free' | 'all_access';
}

export interface StudentPricingPayload {
  plans: PricingPlanSummary[];
  single_test_price_inr: number;
  payments_configured: boolean;
  catalog_stats: {
    published_tests: number;
    free_tests: number;
    paid_tests: number;
    topic_wise_tests: number;
    full_mock_tests: number;
    practice_set_tests: number;
    total_questions: number;
    topic_subfolders: number;
  };
  user_subscription: {
    is_signed_in: boolean;
    is_paid_member: boolean;
    has_all_access_pass: boolean;
    active_plan_id: PricingPlanId;
    active_plan_name: string;
    daily_challenge_quota: number;
    expires_at: string | null;
    coin_balance?: number;
    allow_partial_coin_discount?: boolean;
  };
}

export interface DailyChallengeQuestionItem {
  question_id: string;
  question_number: number;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  question_text: string;
  question_text_hi?: string;
  options: Array<{
    option_id: string;
    option_text: string;
    option_text_hi?: string;
    option_order: number;
  }>;
}

export interface DailyChallengeReviewItem {
  question_id: string;
  question_number: number;
  topic: string;
  question_text: string;
  question_text_hi?: string;
  options: Array<{
    option_id: string;
    option_text: string;
    option_text_hi?: string;
    option_order: number;
  }>;
  selected_option_id: string | null;
  correct_option_id: string;
  is_correct: boolean;
  explanation: string;
  explanation_hi?: string;
}

export interface DailyChallengeResultSummary {
  date_ist: string;
  is_official_ranked: boolean;
  is_paid_member: boolean;
  quota_used: number;
  total_questions: number;
  attempted_count: number;
  correct_count: number;
  incorrect_count: number;
  skipped_count: number;
  accuracy_pct: number;
  points_earned: number;
  streak_bonus: number;
  total_points_awarded: number;
  time_taken_seconds: number;
  submitted_at: string;
  current_streak: number;
  weekly_rank: number | null;
  weekly_points: number;
  review: DailyChallengeReviewItem[];
}

export interface WeeklyLeaderboardEntry {
  rank: number;
  display_name: string;
  initials: string;
  tier: 'paid' | 'free';
  weekly_points: number;
  challenges_completed: number;
  correct_answers: number;
  total_answered: number;
  accuracy_pct: number;
  streak_days: number;
  is_current_user: boolean;
}

export interface DailyChallengePayload {
  date_ist: string;
  date_label: string;
  week_key: string;
  week_label: string;
  is_signed_in: boolean;
  is_paid_member: boolean;
  active_plan_name: string;
  quota: number;
  free_quota: number;
  paid_quota: number;
  locked_bonus_count: number;
  already_submitted_today: boolean;
  current_streak: number;
  best_streak: number;
  questions: DailyChallengeQuestionItem[];
  today_submission: DailyChallengeResultSummary | null;
  top_leaderboard_preview: WeeklyLeaderboardEntry[];
}

export interface WeeklyLeaderboardPayload {
  week_key: string;
  week_label: string;
  week_start_ist: string;
  week_end_ist: string;
  resets_in_label: string;
  total_participants: number;
  entries: WeeklyLeaderboardEntry[];
  current_user_entry: WeeklyLeaderboardEntry | null;
  is_signed_in: boolean;
  is_paid_member: boolean;
  today_completed: boolean;
  scoring_rules: {
    points_per_correct: number;
    streak_bonus_per_day: number;
    max_streak_bonus: number;
    free_daily_questions: number;
    paid_daily_questions: number;
  };
}

export interface ReferralConfig {
  is_enabled: boolean;
  coin_value_inr: number;
  signup_reward_coins: number;
  welcome_bonus_coins: number;
  up_tgt_purchase_bonus_coins: number;
  all_exam_purchase_bonus_coins: number;
  single_test_purchase_bonus_coins: number;
  max_signup_coins_cap: number;
  allow_partial_coin_discount: boolean;
  updated_at: string;
}

export interface ReferredFriendItem {
  referral_id: string;
  friend_name: string;
  friend_email_masked: string;
  status: 'signed_up' | 'subscribed';
  signup_coins_awarded: number;
  purchase_coins_awarded: number;
  total_coins_earned: number;
  subscribed_plan_name: string | null;
  joined_at: string;
  subscribed_at: string | null;
}

export interface CoinTransactionItem {
  tx_id: string;
  type:
    | 'referral_signup'
    | 'welcome_bonus'
    | 'referral_purchase'
    | 'pass_redemption'
    | 'checkout_discount'
    | 'admin_adjustment';
  delta: number;
  balance_after: number;
  description: string;
  created_at: string;
}

export interface StudentReferralPayload {
  is_signed_in: boolean;
  config: ReferralConfig;
  wallet: {
    referral_code: string;
    share_url: string;
    balance: number;
    lifetime_earned: number;
    lifetime_spent: number;
    signup_coins_earned: number;
    purchase_coins_earned: number;
    signup_cap_remaining: number;
    referred_by_code: string | null;
    referred_by_name: string | null;
  };
  active_plan: {
    plan_id: PricingPlanId;
    plan_name: string;
    expires_at: string | null;
  };
  redeem_targets: Array<{
    plan_id: 'up_tgt_pass' | 'all_exam_pass';
    name: string;
    short_name: string;
    coins_required: number;
    price_inr: number;
    validity_label: string;
    already_owned: boolean;
  }>;
  stats: {
    total_referred: number;
    subscribed_referred: number;
  };
  referred_friends: ReferredFriendItem[];
  transactions: CoinTransactionItem[];
}

export type QuestionFeedbackIssueType =
  | 'wrong_answer_key'
  | 'wrong_explanation'
  | 'question_error'
  | 'translation_issue'
  | 'other';

export type QuestionFeedbackSource = 'mock_test' | 'daily_challenge' | 'student_section';

export type QuestionFeedbackStatus =
  | 'pending'
  | 'under_review'
  | 'resolved_fixed'
  | 'dismissed';

export interface QuestionFeedbackSnapshot {
  question_text: string;
  topic: string;
  options: Array<{ option_id: string; option_text: string; option_order: number }>;
  correct_option_id: string;
  explanation: string;
}

export interface StudentQuestionFeedbackItem {
  feedback_id: string;
  question_id: string;
  source: QuestionFeedbackSource;
  attempt_id: string | null;
  exam_id: string | null;
  exam_name: string | null;
  issue_type: QuestionFeedbackIssueType;
  suggested_option_id: string | null;
  suggested_option_label: string | null;
  comment: string;
  question_snapshot: QuestionFeedbackSnapshot;
  status: QuestionFeedbackStatus;
  admin_note: string;
  resolved_by: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

export interface ReportableQuestionItem {
  question_id: string;
  question_text: string;
  topic: string;
  source: QuestionFeedbackSource;
  exam_id: string | null;
  exam_name: string;
  attempt_id: string | null;
  options: Array<{ option_id: string; option_text: string; option_order: number }>;
  correct_option_id: string;
  explanation: string;
}

export interface StudentMyFeedbackPayload {
  items: StudentQuestionFeedbackItem[];
  counts: {
    total: number;
    pending: number;
    under_review: number;
    resolved_fixed: number;
    dismissed: number;
  };
  reportable_questions: ReportableQuestionItem[];
}



