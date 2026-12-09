import type {
  AttemptAnswer,
  AttemptLifecycleState,
  AttemptReviewPayload,
  AttemptSessionPayload,
  ExamAttempt,
  ExamCatalogItem,
  SectionPerformance,
} from '../../types/database.ts';

export class CbtApiError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'CbtApiError';
    this.status = status;
    this.code = code;
  }
}

async function cbtRequest<T>(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(path, { credentials: 'same-origin', ...options, headers });
  const text = await response.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  if (!response.ok) {
    const msg =
      typeof data.error === 'string'
        ? data.error
        : `Request failed with status ${response.status}`;
    const code = typeof data.code === 'string' ? data.code : undefined;
    throw new CbtApiError(msg, response.status, code);
  }

  return data as unknown as T;
}

export interface SaveAnswerResponse {
  answer: AttemptAnswer;
  lifecycle: AttemptLifecycleState;
  server_time: string;
}

export interface SubmitAttemptResponse {
  attempt: ExamAttempt;
  exam: ExamCatalogItem;
  section_performance: SectionPerformance[];
  review_allowed: boolean;
  review_policy_note: string | null;
  review: AttemptReviewPayload | null;
}

export const cbtApi = {
  getSession(attemptId: string, token: string): Promise<AttemptSessionPayload> {
    return cbtRequest<AttemptSessionPayload>(
      `/api/student/attempts/${encodeURIComponent(attemptId)}/session`,
      token
    );
  },

  saveAnswer(
    attemptId: string,
    questionId: string,
    body: {
      selected_option_id: string | null;
      marked_for_review: boolean;
      time_spent_delta_sec?: number;
      next_question_id?: string | null;
      language?: string;
    },
    token: string
  ): Promise<SaveAnswerResponse> {
    return cbtRequest<SaveAnswerResponse>(
      `/api/student/attempts/${encodeURIComponent(attemptId)}/answers/${encodeURIComponent(questionId)}`,
      token,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      }
    );
  },

  recordVisit(
    attemptId: string,
    body: {
      question_id: string;
      previous_question_id?: string | null;
      time_spent_delta_sec?: number;
      language?: string;
    },
    token: string
  ): Promise<{ lifecycle: AttemptLifecycleState; server_time: string }> {
    return cbtRequest(
      `/api/student/attempts/${encodeURIComponent(attemptId)}/visit`,
      token,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  },

  pauseAttempt(
    attemptId: string,
    token: string
  ): Promise<{ lifecycle: AttemptLifecycleState; server_time: string }> {
    return cbtRequest(
      `/api/student/attempts/${encodeURIComponent(attemptId)}/pause`,
      token,
      { method: 'POST' }
    );
  },

  resumeAttempt(
    attemptId: string,
    token: string
  ): Promise<{ lifecycle: AttemptLifecycleState; server_time: string }> {
    return cbtRequest(
      `/api/student/attempts/${encodeURIComponent(attemptId)}/resume`,
      token,
      { method: 'POST' }
    );
  },

  submitAttempt(
    attemptId: string,
    token: string,
    reason: 'manual' | 'timer_expired' = 'manual',
    answers?: Array<{
      question_id: string;
      selected_option_id: string | null;
      marked_for_review: boolean;
    }>
  ): Promise<SubmitAttemptResponse> {
    return cbtRequest<SubmitAttemptResponse>(
      `/api/student/attempts/${encodeURIComponent(attemptId)}/submit`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({ reason, answers }),
      }
    );
  },
};
