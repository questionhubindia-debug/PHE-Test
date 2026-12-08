import { getAuthToken } from './api.ts';
import type { AttemptSessionPayload, Profile } from '../types/database.ts';
import type {
  CouponValidationResult,
  DailyChallengePayload,
  DailyChallengeResultSummary,
  PublicHomePayload,
  StudentDashboardPayload,
  StudentEntitlementsPayload,
  StudentMyFeedbackPayload,
  StudentPracticePayload,
  StudentPricingPayload,
  StudentProfilePayload,
  StudentQuestionFeedbackItem,
  StudentReferralPayload,
  StudentResultsPayload,
  StudentTestDetailPayload,
  StudentTestsListPayload,
  WeeklyLeaderboardPayload,
  QuestionFeedbackIssueType,
  QuestionFeedbackSource,
} from '../types/student.ts';

async function studentRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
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

  let payload: Record<string, unknown> = {};
  const rawText = await response.text().catch(() => '');
  if (rawText) {
    try {
      payload = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      if (response.ok) {
        throw new Error(
          `Expected JSON from ${path} but received non-JSON content (HTTP ${response.status}). Ensure the backend API is deployed and reachable.`
        );
      }
    }
  }
  if (!response.ok) {
    throw new Error(
      typeof payload?.error === 'string' ? payload.error : `Request failed (${response.status})`
    );
  }
  return payload as T;
}

/**
 * Prevents open redirects by allowing only internal single-slash application routes.
 */
export function safeRedirectPath(candidate: string | null | undefined, fallback = '/student'): string {
  if (!candidate || typeof candidate !== 'string') return fallback;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  if (/^\/(login|register|forgot-password|reset-password)\b/i.test(trimmed)) {
    return fallback;
  }
  if (trimmed.includes('://') || trimmed.includes('\n') || trimmed.includes('\r')) {
    return fallback;
  }
  return trimmed;
}

const readCache = new Map<string, { data: unknown; expiresAt: number; staleUntil: number }>();
const inFlightGets = new Map<string, Promise<unknown>>();

export function clearStudentReadCache(onlyUserData = false): void {
  if (!onlyUserData) {
    readCache.clear();
    return;
  }
  for (const key of readCache.keys()) {
    if (
      key.includes('/api/student/dashboard') ||
      key.includes('/api/student/results') ||
      key.includes('/api/student/profile') ||
      key.includes('/api/student/tests') ||
      key.includes('/api/student/entitlements') ||
      key.includes('/api/student/pricing') ||
      key.includes('/api/student/daily-challenge') ||
      key.includes('/api/student/leaderboard') ||
      key.includes('/api/student/question-feedback')
    ) {
      readCache.delete(key);
    }
  }
}

async function cachedStudentGet<T>(path: string, ttlMs = 20_000): Promise<T> {
  const token = getAuthToken() || 'anon';
  const key = `${token.slice(-12)}:${path}`;
  const now = Date.now();
  const cached = readCache.get(key);

  if (cached && cached.expiresAt > now) {
    return cached.data as T;
  }

  // Stale-while-revalidate: return warm cached data immediately while refreshing quietly in background
  if (cached && cached.staleUntil > now) {
    if (!inFlightGets.has(key)) {
      const bgWork = studentRequest<T>(path)
        .then((data) => {
          const ts = Date.now();
          readCache.set(key, { data, expiresAt: ts + ttlMs, staleUntil: ts + ttlMs * 4 });
          return data;
        })
        .catch(() => cached.data as T)
        .finally(() => {
          inFlightGets.delete(key);
        });
      inFlightGets.set(key, bgWork);
    }
    return cached.data as T;
  }

  const pending = inFlightGets.get(key);
  if (pending) {
    return pending as Promise<T>;
  }
  const work = studentRequest<T>(path)
    .then((data) => {
      if (readCache.size > 60) {
        const first = readCache.keys().next().value;
        if (first !== undefined) readCache.delete(first);
      }
      const ts = Date.now();
      readCache.set(key, { data, expiresAt: ts + ttlMs, staleUntil: ts + ttlMs * 4 });
      return data;
    })
    .finally(() => {
      inFlightGets.delete(key);
    });
  inFlightGets.set(key, work);
  return work;
}

export const studentApi = {
  getPublicHome: () => cachedStudentGet<PublicHomePayload>('/api/student/public-home', 30_000),

  getDashboard: () => cachedStudentGet<StudentDashboardPayload>('/api/student/dashboard', 10_000),

  getTests: (params: {
    search?: string;
    type?: 'all' | 'full_length' | 'topic_wise';
    pricing?: 'all' | 'free' | 'paid';
    category?: string;
    subject?: string;
    sort?: 'latest' | 'popular' | 'duration';
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.type && params.type !== 'all') qs.set('type', params.type);
    if (params.pricing && params.pricing !== 'all') qs.set('pricing', params.pricing);
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.subject && params.subject !== 'all') qs.set('subject', params.subject);
    if (params.sort) qs.set('sort', params.sort);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    const query = qs.toString();
    return cachedStudentGet<StudentTestsListPayload>(
      `/api/student/tests${query ? `?${query}` : ''}`,
      25_000
    );
  },

  getTestDetail: (testId: string, forceRefresh = false) => {
    if (forceRefresh) {
      clearStudentReadCache(true);
    }
    return cachedStudentGet<StudentTestDetailPayload>(
      `/api/student/tests/${encodeURIComponent(testId)}`,
      forceRefresh ? 0 : 15_000
    );
  },

  startTestAttempt: async (testId: string) => {
    clearStudentReadCache(true);
    return studentRequest<{ attempt_id: string; resumed: boolean; session: AttemptSessionPayload }>(
      `/api/student/tests/${encodeURIComponent(testId)}/start`,
      { method: 'POST' }
    );
  },

  getPractice: (search = '') => {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return cachedStudentGet<StudentPracticePayload>(`/api/student/practice${qs}`, 25_000);
  },

  getProfile: () => cachedStudentGet<StudentProfilePayload>('/api/student/profile', 15_000),

  updateProfile: async (body: { full_name?: string; target_exam?: string }) => {
    const res = await studentRequest<{ user: Profile; target_exam: string }>('/api/student/profile', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    clearStudentReadCache();
    return res;
  },

  getResults: () => cachedStudentGet<StudentResultsPayload>('/api/student/results', 10_000),

  registerWithTarget: (body: {
    full_name: string;
    email: string;
    password: string;
    target_exam?: string;
    referral_code?: string;
  }) =>
    studentRequest<{
      user: Profile;
      token: string;
      referral_applied?: boolean;
      welcome_coins_awarded?: number;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  forgotPassword: (email: string) =>
    studentRequest<{ sent: boolean; message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (body: { access_token: string; new_password: string }) =>
    studentRequest<{ updated: boolean; email: string; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Premium Unlock, Coupons & Cashfree Payments
  getEntitlements: () =>
    cachedStudentGet<StudentEntitlementsPayload>('/api/student/entitlements', 15_000),

  validateCoupon: (body: {
    code: string;
    scope: 'single_test' | 'all_access';
    exam_id?: string | null;
    plan_id?: 'up_tgt_pass' | 'all_exam_pass' | null;
  }) =>
    studentRequest<CouponValidationResult>('/api/student/coupons/validate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  redeemCoupon: async (body: {
    code: string;
    scope: 'single_test' | 'all_access';
    exam_id?: string | null;
    plan_id?: 'up_tgt_pass' | 'all_exam_pass' | null;
  }) => {
    const res = await studentRequest<{
      unlocked: boolean;
      order_id: string;
      entitlement_id: string;
      scope: 'single_test' | 'all_access';
      exam_id: string | null;
      coupon_code: string;
      message: string;
    }>('/api/student/coupons/redeem', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    clearStudentReadCache(true);
    return res;
  },

  createPaymentOrder: (body: {
    scope: 'single_test' | 'all_access';
    exam_id?: string | null;
    plan_id?: 'up_tgt_pass' | 'all_exam_pass' | null;
    coupon_code?: string | null;
    use_coins?: boolean;
    customer_phone?: string | null;
  }) =>
    studentRequest<{
      order_id: string;
      cashfree_order_id: string;
      payment_session_id: string;
      cashfree_mode: 'sandbox' | 'production';
      amount_paise: number;
      currency: string;
      scope: 'single_test' | 'all_access';
      exam_id: string | null;
      exam_name: string | null;
      coupon_code: string | null;
      coins_used?: number;
    }>('/api/student/payments/create-order', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  verifyPayment: async (body: { order_id?: string | null; cashfree_order_id: string }) => {
    const res = await studentRequest<{
      verified: boolean;
      paid: boolean;
      order_id: string;
      entitlement_id: string;
      scope: 'single_test' | 'all_access';
      exam_id: string | null;
      message: string;
    }>('/api/student/payments/verify', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    clearStudentReadCache(true);
    return res;
  },

  checkPaymentStatus: async (body: { order_id?: string | null; cashfree_order_id: string }) => {
    const res = await studentRequest<{
      paid: boolean;
      status: string;
      order_id: string | null;
      entitlement_id: string | null;
      scope: 'single_test' | 'all_access' | null;
      exam_id: string | null;
      message: string;
    }>('/api/student/payments/check-status', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (res.paid) {
      clearStudentReadCache(true);
    }
    return res;
  },

  syncPayments: async (cashfreeOrderId?: string | null) => {
    const res = await studentRequest<{
      synced_count: number;
      has_all_access_pass: boolean;
      unlocked_exam_ids: string[];
    }>('/api/student/payments/sync', {
      method: 'POST',
      body: JSON.stringify(cashfreeOrderId ? { cashfree_order_id: cashfreeOrderId } : {}),
    });
    if (res.synced_count > 0) {
      clearStudentReadCache(true);
    }
    return res;
  },

  // Pricing Page, Daily 10/20 Challenge & Weekly Leaderboard
  getPricing: (forceRefresh = false) => {
    if (forceRefresh) clearStudentReadCache(true);
    return cachedStudentGet<StudentPricingPayload>('/api/student/pricing', forceRefresh ? 0 : 15_000);
  },

  getDailyChallenge: (forceRefresh = false) => {
    if (forceRefresh) clearStudentReadCache(true);
    return cachedStudentGet<DailyChallengePayload>(
      '/api/student/daily-challenge',
      forceRefresh ? 0 : 10_000
    );
  },

  submitDailyChallenge: async (body: {
    answers: Record<string, string>;
    time_taken_seconds?: number;
  }) => {
    const res = await studentRequest<DailyChallengeResultSummary>(
      '/api/student/daily-challenge/submit',
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
    clearStudentReadCache(true);
    return res;
  },

  getWeeklyLeaderboard: (forceRefresh = false) => {
    if (forceRefresh) clearStudentReadCache(true);
    return cachedStudentGet<WeeklyLeaderboardPayload>(
      '/api/student/leaderboard/weekly',
      forceRefresh ? 0 : 10_000
    );
  },

  // Refer & Earn Coins System
  validateReferralCode: (code: string) =>
    studentRequest<{
      valid: boolean;
      code: string;
      referrer_name: string | null;
      welcome_bonus_coins: number;
      is_enabled: boolean;
    }>(`/api/referrals/validate/${encodeURIComponent(code.trim())}`),

  getReferrals: (forceRefresh = false) => {
    if (forceRefresh) clearStudentReadCache(true);
    return cachedStudentGet<StudentReferralPayload>(
      '/api/student/referrals',
      forceRefresh ? 0 : 10_000
    );
  },

  claimReferralCode: async (referralCode: string) => {
    const res = await studentRequest<{
      applied: boolean;
      message: string;
      welcome_coins_awarded: number;
      signup_coins_awarded_to_referrer: number;
    }>('/api/student/referrals/claim', {
      method: 'POST',
      body: JSON.stringify({ referral_code: referralCode }),
    });
    clearStudentReadCache(true);
    return res;
  },

  redeemPassWithCoins: async (planId: 'up_tgt_pass' | 'all_exam_pass') => {
    const res = await studentRequest<{
      unlocked: boolean;
      order_id: string;
      entitlement_id: string;
      plan_id: 'up_tgt_pass' | 'all_exam_pass';
      coins_spent: number;
      balance_after: number;
      message: string;
    }>('/api/student/referrals/redeem-pass', {
      method: 'POST',
      body: JSON.stringify({ plan_id: planId }),
    });
    clearStudentReadCache(true);
    return res;
  },

  // Question Answer Correctness Feedback
  getMyQuestionFeedback: (options?: { includeQuestions?: boolean; forceRefresh?: boolean }) => {
    if (options?.forceRefresh) clearStudentReadCache(true);
    const qs = options?.includeQuestions ? '?include_questions=1' : '';
    return cachedStudentGet<StudentMyFeedbackPayload>(
      `/api/student/question-feedback/mine${qs}`,
      options?.forceRefresh ? 0 : 10_000
    );
  },

  submitQuestionFeedback: async (body: {
    question_id: string;
    source: QuestionFeedbackSource;
    attempt_id?: string | null;
    exam_id?: string | null;
    exam_name?: string | null;
    issue_type: QuestionFeedbackIssueType;
    suggested_option_id?: string | null;
    comment: string;
  }) => {
    const res = await studentRequest<{
      feedback: StudentQuestionFeedbackItem;
      message: string;
    }>('/api/student/question-feedback', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    clearStudentReadCache(true);
    return res;
  },
};


