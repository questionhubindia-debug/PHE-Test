import { getAuthToken } from './api.ts';
import type {
  AdminAuditLog,
  AdminDashboardSummary,
  AdminPermissionRole,
  AdminQuestionFeedbackItem,
  AdminQuestionFeedbackOverview,
  AdminStudentRecord,
  AdminSubject,
  AdminTopic,
  AllAccessPassConfig,
  CouponDiscountType,
  CouponRecord,
  CouponRedemptionRecord,
  CouponScope,
  EnrichedAdminQuestion,
  EntityStatus,
  JsonImportHistoryItem,
  PaymentOrderRecord,
  PlatformSettings,
  QuestionWorkflowStatus,
  TestSeriesMeta,
  UserEntitlementRecord,
} from '../types/admin.ts';
import type { ExamAttempt, ExamCatalogItem, ExamCategory, Profile, QuestionDifficulty, QuestionType } from '../types/database.ts';

const adminReadCache = new Map<string, { data: unknown; expiresAt: number; staleUntil: number }>();
const adminInFlightGets = new Map<string, Promise<unknown>>();

export function clearAdminReadCache(): void {
  adminReadCache.clear();
}

async function adminRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
    headers,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload?.error === 'string' ? payload.error : `Request failed (${response.status})`);
  }
  if (method !== 'GET' && method !== 'HEAD') {
    clearAdminReadCache();
  }
  return payload as T;
}

async function cachedAdminGet<T>(path: string, ttlMs = 20_000): Promise<T> {
  const token = getAuthToken() || 'anon';
  const key = `${token.slice(-12)}:${path}`;
  const now = Date.now();
  const cached = adminReadCache.get(key);

  if (cached && cached.expiresAt > now) {
    return cached.data as T;
  }

  if (cached && cached.staleUntil > now) {
    if (!adminInFlightGets.has(key)) {
      const bgWork = adminRequest<T>(path)
        .then((data) => {
          const ts = Date.now();
          adminReadCache.set(key, { data, expiresAt: ts + ttlMs, staleUntil: ts + ttlMs * 4 });
          return data;
        })
        .catch(() => cached.data as T)
        .finally(() => {
          adminInFlightGets.delete(key);
        });
      adminInFlightGets.set(key, bgWork);
    }
    return cached.data as T;
  }

  const pending = adminInFlightGets.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const work = adminRequest<T>(path)
    .then((data) => {
      if (adminReadCache.size > 60) {
        const first = adminReadCache.keys().next().value;
        if (first !== undefined) adminReadCache.delete(first);
      }
      const ts = Date.now();
      adminReadCache.set(key, { data, expiresAt: ts + ttlMs, staleUntil: ts + ttlMs * 4 });
      return data;
    })
    .finally(() => {
      adminInFlightGets.delete(key);
    });
  adminInFlightGets.set(key, work);
  return work;
}

export interface AdminCategoryItem extends ExamCategory {
  exam_count: number;
  direct_exam_count?: number;
  total_exam_count?: number;
  is_visible?: boolean;
}

export interface AdminTestSeriesItem extends ExamCatalogItem {
  meta: TestSeriesMeta;
  question_ids: string[];
  attempt_count: number;
}

export interface JsonImportResponse {
  exam: ExamCatalogItem | null;
  imported_count: number;
  skipped_count: number;
  validation_errors: Array<{ row_number: number; message: string }>;
  created_question_ids: string[];
  history_item: JsonImportHistoryItem;
}

export interface AdminPremiumOverview {
  payments_configured: boolean;
  pass_config: AllAccessPassConfig;
  coupons: CouponRecord[];
  orders: PaymentOrderRecord[];
  entitlements: UserEntitlementRecord[];
  redemptions: CouponRedemptionRecord[];
}

export const adminApi = {
  // Dashboard
  getDashboard: () =>
    cachedAdminGet<{ summary: AdminDashboardSummary; admin_tier: AdminPermissionRole }>('/api/admin/dashboard', 25_000),

  // Exam Categories
  listCategories: () => cachedAdminGet<{ categories: AdminCategoryItem[] }>('/api/admin/categories', 30_000),
  createCategory: (body: {
    category_name: string;
    description?: string;
    parent_category_id?: string | null;
    display_order?: number;
    is_visible?: boolean;
  }) =>
    adminRequest<{ category: AdminCategoryItem }>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateCategory: (
    categoryId: string,
    body: {
      category_name?: string;
      description?: string;
      parent_category_id?: string | null;
      display_order?: number;
      is_visible?: boolean;
    }
  ) =>
    adminRequest<{ category: ExamCategory }>(`/api/admin/categories/${categoryId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  reorderCategory: (categoryId: string, direction: 'up' | 'down') =>
    adminRequest<{ reordered: boolean; category_id: string; direction: 'up' | 'down' }>(
      '/api/admin/categories/reorder',
      {
        method: 'POST',
        body: JSON.stringify({ category_id: categoryId, direction }),
      }
    ),
  syncCategories: () =>
    adminRequest<{
      synced: boolean;
      total_folders: number;
      pruned_stale_entries: number;
      categories: ExamCategory[];
    }>('/api/admin/categories/sync', {
      method: 'POST',
    }),
  deleteCategory: (categoryId: string, reassignToCategoryId?: string | null) => {
    const qs = reassignToCategoryId ? `?reassign_to=${encodeURIComponent(reassignToCategoryId)}` : '';
    return adminRequest<{ deleted: boolean; category_id: string; reassigned_exams: number }>(
      `/api/admin/categories/${categoryId}${qs}`,
      { method: 'DELETE' }
    );
  },

  // Subjects & Topics
  getSubjectsAndTopics: () =>
    cachedAdminGet<{ subjects: AdminSubject[]; topics: AdminTopic[] }>('/api/admin/subjects', 30_000),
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
    return cachedAdminGet<{
      total: number;
      page: number;
      pageSize: number;
      questions: EnrichedAdminQuestion[];
      all_count: number;
    }>(`/api/admin/questions/bank?${qs.toString()}`, 25_000);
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
  deleteBankQuestion: (questionId: string) =>
    adminRequest<{ deleted: boolean; question_id: string }>(`/api/admin/questions/${questionId}`, {
      method: 'DELETE',
    }),

  // Direct JSON Upload
  importJsonPaper: (body: Record<string, unknown>) =>
    adminRequest<JsonImportResponse>('/api/admin/import/json', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getJsonImportHistory: () =>
    cachedAdminGet<{ imports: JsonImportHistoryItem[] }>('/api/admin/import/history', 25_000),

  // Test Series Builder
  listTestSeries: () => cachedAdminGet<{ tests: AdminTestSeriesItem[] }>('/api/admin/test-series', 25_000),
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
  deleteTestSeries: (examId: string) =>
    adminRequest<{ deleted: boolean; exam_id: string }>(`/api/admin/test-series/${examId}`, {
      method: 'DELETE',
    }),
  bulkUpdateTestSeries: (body: {
    exam_ids: string[];
    category_id?: string;
    is_paid?: boolean;
    price_inr?: number;
    mrp_inr?: number;
    included_in_pass?: boolean;
    status?: 'draft' | 'published' | 'archived';
    language?: string;
    default_marks?: number;
    negative_marks?: number;
    review_policy?: 'after_submit' | 'after_window' | 'never';
    pause_allowed?: boolean;
    randomize_questions?: boolean;
    randomize_options?: boolean;
  }) =>
    adminRequest<{ updated_count: number }>('/api/admin/test-series/bulk', {
      method: 'POST',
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
  listStudents: () => cachedAdminGet<{ students: AdminStudentRecord[] }>('/api/admin/students', 25_000),
  getStudentDetail: (studentId: string) =>
    cachedAdminGet<{
      profile: Profile;
      meta: { status: 'active' | 'suspended'; support_notes: string; updated_at: string };
      attempts: Array<ExamAttempt & { exam_name: string; total_marks: number }>;
      entitlements: UserEntitlementRecord[];
      orders: PaymentOrderRecord[];
      referral_wallet?: {
        referral_code: string;
        coin_balance: number;
        referred_by_code: string | null;
        lifetime_earned: number;
        lifetime_spent: number;
        referred_count: number;
        converted_count: number;
      } | null;
    }>(`/api/admin/students/${studentId}`, 20_000),
  updateStudent: (
    studentId: string,
    body: { status?: 'active' | 'suspended'; support_notes?: string; admin_tier?: AdminPermissionRole }
  ) =>
    adminRequest<{ meta: { status: 'active' | 'suspended'; support_notes: string } }>(
      `/api/admin/students/${studentId}`,
      { method: 'PATCH', body: JSON.stringify(body) }
    ),

  // Platform Settings & Customization
  getSettings: () => cachedAdminGet<{ settings: PlatformSettings }>('/api/admin/settings', 30_000),
  updateSettings: (body: Partial<PlatformSettings>) =>
    adminRequest<{ settings: PlatformSettings }>('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  // Audit Log
  getAuditLogs: (params?: { action?: string; resource_type?: string }) => {
    const qs = new URLSearchParams();
    if (params?.action) qs.set('action', params.action);
    if (params?.resource_type) qs.set('resource_type', params.resource_type);
    return cachedAdminGet<{ logs: AdminAuditLog[] }>(`/api/admin/audit-log?${qs.toString()}`, 20_000);
  },

  // Premium, Coupons & Entitlements
  getPremiumOverview: () => cachedAdminGet<AdminPremiumOverview>('/api/admin/premium/overview', 25_000),
  updatePassConfig: (
    body: Partial<{
      name: string;
      tagline: string;
      price_inr: number;
      mrp_inr: number;
      validity_days: number | null;
      is_active: boolean;
    }>
  ) =>
    adminRequest<{ pass_config: AllAccessPassConfig }>('/api/admin/premium/pass-config', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  createCoupon: (body: {
    code: string;
    description?: string;
    discount_type: CouponDiscountType;
    discount_value: number;
    scope: CouponScope;
    exam_ids?: string[];
    max_uses?: number | null;
    per_user_limit?: number;
    expires_at?: string | null;
    is_active?: boolean;
  }) =>
    adminRequest<{ coupon: CouponRecord }>('/api/admin/premium/coupons', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateCoupon: (couponId: string, body: Record<string, unknown>) =>
    adminRequest<{ coupon: CouponRecord }>(`/api/admin/premium/coupons/${couponId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteCoupon: (couponId: string) =>
    adminRequest<{ deleted: boolean; coupon_id: string }>(`/api/admin/premium/coupons/${couponId}`, {
      method: 'DELETE',
    }),
  grantEntitlement: (body: {
    user_id?: string;
    email?: string;
    scope: 'single_test' | 'all_access';
    exam_id?: string | null;
    exam_ids?: string[];
    validity_days?: number | null;
  }) =>
    adminRequest<{ entitlement: UserEntitlementRecord; entitlements?: UserEntitlementRecord[] }>(
      '/api/admin/premium/entitlements/grant',
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    ),
  updateEntitlement: (
    entitlementId: string,
    body: { expires_at?: string | null; validity_days?: number | null; is_revoked?: boolean }
  ) =>
    adminRequest<{ entitlement: UserEntitlementRecord }>(
      `/api/admin/premium/entitlements/${entitlementId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    ),
  revokeEntitlement: (entitlementId: string) =>
    adminRequest<{ entitlement: UserEntitlementRecord }>(
      `/api/admin/premium/entitlements/${entitlementId}`,
      { method: 'DELETE' }
    ),

  // Analytics & Google Analytics Data API
  getAnalyticsOverview: (days: 7 | 14 | 30 | 90 = 30) =>
    cachedAdminGet<AdminAnalyticsOverviewPayload>(`/api/admin/analytics/overview?days=${days}`, 30_000),
  checkGa4Connection: (body: { property_id?: string; days?: 7 | 14 | 30 | 90 }) =>
    adminRequest<AdminAnalyticsOverviewPayload>('/api/admin/analytics/check', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Refer & Earn Coins Program
  getReferralOverview: () =>
    cachedAdminGet<AdminReferralOverviewPayload>('/api/admin/referrals/overview', 25_000),
  updateReferralConfig: (body: Partial<AdminReferralOverviewPayload['config']>) =>
    adminRequest<{ config: AdminReferralOverviewPayload['config'] }>('/api/admin/referrals/config', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  adjustStudentCoins: (body: { user_id?: string; email?: string; delta: number; reason?: string }) =>
    adminRequest<{
      wallet: { user_id: string; balance: number };
      tx: { tx_id: string; delta: number; balance_after: number };
    }>('/api/admin/referrals/adjust-coins', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  syncAllReferralWallets: () =>
    adminRequest<{
      total_profiles: number;
      newly_provisioned: number;
      total_wallets: number;
    }>('/api/admin/referrals/sync-all-users', {
      method: 'POST',
    }),

  // Question Answer Feedback Monitoring
  getQuestionFeedback: (params?: { status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const query = qs.toString();
    return cachedAdminGet<AdminQuestionFeedbackOverview>(
      `/api/admin/feedback${query ? `?${query}` : ''}`,
      20_000
    );
  },
  updateQuestionFeedback: (
    feedbackId: string,
    body: {
      status: 'pending' | 'under_review' | 'resolved_fixed' | 'dismissed';
      admin_note?: string;
      apply_question_fix?: {
        question_text?: string;
        options?: [string, string, string, string];
        correct_index?: number;
        explanation?: string;
      };
    }
  ) =>
    adminRequest<{ feedback: AdminQuestionFeedbackItem; applied_live_fix: boolean }>(
      `/api/admin/feedback/${encodeURIComponent(feedbackId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    ),
};

export interface AdminReferralWalletRow {
  user_id: string;
  user_name: string;
  user_email: string;
  referral_code: string;
  referred_by_code: string | null;
  balance: number;
  lifetime_earned: number;
  lifetime_spent: number;
  referred_count: number;
  converted_count: number;
  created_at: string;
}

export interface AdminReferralOverviewPayload {
  config: {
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
  };
  database_status?: {
    sql_tables_ready: boolean;
    storage_mode: 'supabase_sql_tables' | 'supabase_config_blob' | 'local_json';
    tables: Array<{ table: string; exists: boolean; row_count: number | null }>;
    migration_file: string;
  };
  summary: {
    total_wallets: number;
    total_referrals: number;
    converted_referrals: number;
    total_coins_issued: number;
    total_coins_redeemed: number;
    total_coins_circulating: number;
  };
  top_referrers: AdminReferralWalletRow[];
  all_wallets?: AdminReferralWalletRow[];
  recent_referrals: Array<{
    referral_id: string;
    referrer_code: string;
    referred_name: string;
    referred_email: string;
    status: 'signed_up' | 'subscribed';
    signup_coins_awarded: number;
    purchase_coins_awarded: number;
    signup_reward_blocked_reason: string | null;
    subscribed_plan_name: string | null;
    created_at: string;
    subscribed_at: string | null;
  }>;
  recent_transactions: Array<{
    tx_id: string;
    user_email: string;
    type: string;
    delta: number;
    balance_after: number;
    description: string;
    created_at: string;
  }>;
}

export interface AdminAnalyticsOverviewPayload {
  days: number;
  platform: {
    registered_students: number;
    active_test_takers: number;
    total_attempts_all_time: number;
    window_attempts: number;
    window_submitted: number;
    completion_rate_pct: number;
    published_tests: number;
    paid_orders: number;
    paid_revenue_inr: number;
    active_entitlements: number;
    daily_series: Array<{ date: string; attempts: number; submitted: number; signups: number }>;
    top_tests: Array<{
      exam_id: string;
      exam_name: string;
      attempts: number;
      submitted: number;
      avg_score_pct: number;
    }>;
  };
  ga4: {
    status: 'connected' | 'api_key_requires_oauth' | 'unconfigured' | 'error';
    gtm_container_id: string;
    property_id_configured: boolean;
    property_id_masked: string | null;
    has_api_key: boolean;
    has_service_account: boolean;
    message: string;
    realtime_active_users: number | null;
    totals: {
      active_users: number;
      sessions: number;
      page_views: number;
      avg_session_seconds: number;
    } | null;
    daily: Array<{ date: string; activeUsers: number; sessions: number; pageViews: number }>;
    top_pages: Array<{ path: string; views: number; activeUsers: number }>;
    channels: Array<{ channel: string; sessions: number; activeUsers: number }>;
  };
}

