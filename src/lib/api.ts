import type {
  AdminOverviewPayload,
  AdminQuestionRecord,
  AttemptAnswer,
  AttemptHistoryItem,
  AttemptReviewPayload,
  AttemptSessionPayload,
  ExamCatalogItem,
  ExamCategory,
  ExamQuestionMap,
  Profile,
  QuestionDifficulty,
  QuestionType,
  TableRowCounts,
} from '../types/database.ts';

const AUTH_TOKEN_STORAGE_KEY = 'tpe_auth_token';

function readStoredToken(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const val = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

// Hydrated from localStorage on reload as a fallback alongside the HttpOnly server session cookie
let inMemoryToken: string | null = readStoredToken();

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (token) {
        window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
      } else {
        window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage quota or privacy-mode errors; HttpOnly cookie still persists the session
  }
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

const apiReadCache = new Map<string, { data: unknown; expiresAt: number; staleUntil: number }>();
const apiInFlightGets = new Map<string, Promise<unknown>>();

export function clearApiReadCache(): void {
  apiReadCache.clear();
}

async function cachedApiGet<T>(path: string, ttlMs = 15_000): Promise<T> {
  const tokenKey = (inMemoryToken || 'anon').slice(-12);
  const key = `${tokenKey}:${path}`;
  const now = Date.now();
  const cached = apiReadCache.get(key);

  if (cached && cached.expiresAt > now) {
    return cached.data as T;
  }

  if (cached && cached.staleUntil > now) {
    if (!apiInFlightGets.has(key)) {
      const bgWork = request<T>(path)
        .then((data) => {
          const ts = Date.now();
          apiReadCache.set(key, { data, expiresAt: ts + ttlMs, staleUntil: ts + ttlMs * 4 });
          return data;
        })
        .catch(() => cached.data as T)
        .finally(() => {
          apiInFlightGets.delete(key);
        });
      apiInFlightGets.set(key, bgWork);
    }
    return cached.data as T;
  }

  const pending = apiInFlightGets.get(key);
  if (pending) return pending as Promise<T>;

  const work = request<T>(path)
    .then((data) => {
      if (apiReadCache.size > 40) {
        const first = apiReadCache.keys().next().value;
        if (first !== undefined) apiReadCache.delete(first);
      }
      const ts = Date.now();
      apiReadCache.set(key, { data, expiresAt: ts + ttlMs, staleUntil: ts + ttlMs * 4 });
      return data;
    })
    .finally(() => {
      apiInFlightGets.delete(key);
    });
  apiInFlightGets.set(key, work);
  return work;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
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
  return payload as T;
}

export interface AuthResponse {
  user: Profile;
  token: string;
}

export interface AdminAuthStatus {
  configured: boolean;
  mode: 'env_passcode' | 'claimed_password' | 'claim_required';
}

export interface AuthProvidersStatus {
  supabaseActive: boolean;
  googleOAuthReady: boolean;
}

export interface TableVerificationItem {
  table: keyof TableRowCounts;
  exists: boolean;
  row_count: number | null;
  error: string | null;
}

export interface SupabaseVerificationReport {
  mode: 'supabase' | 'local_fallback';
  configured: boolean;
  has_url: boolean;
  has_anon_key: boolean;
  has_service_role_key: boolean;
  connected: boolean;
  all_tables_ready: boolean;
  tables: TableVerificationItem[];
  message: string;
}

export const api = {
  // Auth
  getMe: () => request<{ user: Profile | null; token?: string | null }>('/api/auth/me'),
  createSession: (access_token: string) =>
    request<AuthResponse>('/api/auth/session', {
      method: 'POST',
      body: JSON.stringify({ access_token }),
    }),
  logout: () => {
    clearApiReadCache();
    return request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },
  getAuthProviders: () => request<AuthProvidersStatus>('/api/auth/providers'),
  getGoogleOAuthUrl: () => request<{ url: string; redirectTo: string }>('/api/auth/google/url'),
  getAdminStatus: () => request<AdminAuthStatus>('/api/auth/admin-status'),
  registerStudent: (body: { full_name: string; email: string; password: string }) =>
    request<AuthResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  loginDemoStudent: () => request<AuthResponse>('/api/auth/demo-student', { method: 'POST' }),
  claimAdmin: (body: { full_name: string; email: string; password: string }) =>
    request<AuthResponse>('/api/auth/claim-admin', { method: 'POST', body: JSON.stringify(body) }),
  loginAdminPasscode: (passcode: string) =>
    request<AuthResponse>('/api/auth/admin-passcode', { method: 'POST', body: JSON.stringify({ passcode }) }),

  // Supabase Live Verification & Seeding
  verifySupabaseTables: () => request<SupabaseVerificationReport>('/api/supabase/verify'),
  seedSupabaseCatalog: () => request<{ seeded: boolean; counts: TableRowCounts }>('/api/supabase/seed', { method: 'POST' }),

  // Catalog & Blueprint
  getCategories: () => cachedApiGet<{ categories: ExamCategory[]; supabaseSchemaPending?: boolean }>('/api/categories', 60_000),
  getExams: (all = false) =>
    cachedApiGet<{ exams: ExamCatalogItem[]; supabaseSchemaPending?: boolean }>(`/api/exams${all ? '?all=true' : ''}`, 30_000),
  getPracticeTopics: () => cachedApiGet<{ topics: Array<{ topic: string; count: number }> }>('/api/practice/topics', 60_000),
  updateProfileName: (full_name: string) =>
    request<{ user: Profile }>('/api/profile', { method: 'PATCH', body: JSON.stringify({ full_name }) }),
  getBlueprintSummary: () => request<{ counts: TableRowCounts; mode?: string }>('/api/blueprint/summary'),
  getBlueprintSql: () => request<{ filename: string; sql: string }>('/api/blueprint/sql'),

  // Student CBT Attempts
  listAttempts: () => cachedApiGet<{ attempts: AttemptHistoryItem[] }>('/api/attempts', 12_000),
  startAttempt: (exam_id: string, force_new = false) => {
    clearApiReadCache();
    return request<AttemptSessionPayload>('/api/attempts', {
      method: 'POST',
      body: JSON.stringify({ exam_id, force_new }),
    });
  },
  getAttemptSession: (attemptId: string) => request<AttemptSessionPayload>(`/api/attempts/${attemptId}`),
  saveAnswer: (
    attemptId: string,
    body: { question_id: string; selected_option_id: string | null; marked_for_review: boolean }
  ) =>
    request<{ answer: AttemptAnswer }>(`/api/attempts/${attemptId}/answers`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  submitAttempt: (attemptId: string) => {
    clearApiReadCache();
    return request<AttemptReviewPayload>(`/api/attempts/${attemptId}/submit`, { method: 'POST' });
  },
  getAttemptReview: (attemptId: string) =>
    cachedApiGet<AttemptReviewPayload>(`/api/attempts/${attemptId}/review`, 90_000),

  // Admin Studio
  getAdminOverview: () => request<AdminOverviewPayload>('/api/admin/overview'),
  getAdminQuestions: () => request<{ questions: AdminQuestionRecord[] }>('/api/admin/questions'),
  createAdminQuestion: (body: {
    question_text: string;
    question_type: QuestionType;
    image_url?: string | null;
    topic: string;
    difficulty: QuestionDifficulty;
    options: [string, string, string, string];
    correct_index: number;
    explanation: string;
    assign_exam_id?: string;
    assign_section_id?: string;
    marks?: number;
    negative_marks?: number;
  }) =>
    request<{ question: AdminQuestionRecord }>('/api/admin/questions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  createAdminExam: (body: {
    category_id: string;
    exam_name: string;
    duration_minutes: number;
    instructions: string;
    sections: string[];
    is_published: boolean;
  }) =>
    request<{ exam: ExamCatalogItem }>('/api/admin/exams', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  toggleExamPublished: (examId: string, is_published: boolean) =>
    request<{ exam: ExamCatalogItem }>(`/api/admin/exams/${examId}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_published }),
    }),
  mapQuestionToExam: (
    examId: string,
    body: { question_id: string; section_id: string; marks: number; negative_marks: number }
  ) =>
    request<{ mapping: ExamQuestionMap }>(`/api/admin/exams/${examId}/questions`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
