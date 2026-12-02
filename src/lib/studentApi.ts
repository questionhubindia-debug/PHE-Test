import { getAuthToken } from './api.ts';
import type { AttemptSessionPayload, Profile } from '../types/database.ts';
import type {
  PublicHomePayload,
  StudentDashboardPayload,
  StudentPracticePayload,
  StudentProfilePayload,
  StudentResultsPayload,
  StudentTestDetailPayload,
  StudentTestsListPayload,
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
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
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

export const studentApi = {
  getPublicHome: () => studentRequest<PublicHomePayload>('/api/student/public-home'),

  getDashboard: () => studentRequest<StudentDashboardPayload>('/api/student/dashboard'),

  getTests: (params: {
    search?: string;
    type?: 'all' | 'full_length' | 'topic_wise';
    category?: string;
    subject?: string;
    sort?: 'latest' | 'popular' | 'duration';
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.type && params.type !== 'all') qs.set('type', params.type);
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.subject && params.subject !== 'all') qs.set('subject', params.subject);
    if (params.sort) qs.set('sort', params.sort);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    const query = qs.toString();
    return studentRequest<StudentTestsListPayload>(`/api/student/tests${query ? `?${query}` : ''}`);
  },

  getTestDetail: (testId: string) =>
    studentRequest<StudentTestDetailPayload>(`/api/student/tests/${encodeURIComponent(testId)}`),

  startTestAttempt: (testId: string) =>
    studentRequest<{ attempt_id: string; resumed: boolean; session: AttemptSessionPayload }>(
      `/api/student/tests/${encodeURIComponent(testId)}/start`,
      { method: 'POST' }
    ),

  getPractice: (search = '') => {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return studentRequest<StudentPracticePayload>(`/api/student/practice${qs}`);
  },

  getProfile: () => studentRequest<StudentProfilePayload>('/api/student/profile'),

  updateProfile: (body: { full_name?: string; target_exam?: string }) =>
    studentRequest<{ user: Profile; target_exam: string }>('/api/student/profile', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  getResults: () => studentRequest<StudentResultsPayload>('/api/student/results'),

  registerWithTarget: (body: {
    full_name: string;
    email: string;
    password: string;
    target_exam?: string;
  }) =>
    studentRequest<{ user: Profile; token: string }>('/api/auth/register', {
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
};
