/**
 * Safe non-sensitive CBT draft recovery storage.
 * Stores ONLY pending answer selections and last active question ID keyed by attemptId.
 * Never stores auth tokens, passwords, PII, or answer keys.
 */

export interface PendingAnswerMutation {
  question_id: string;
  selected_option_id: string | null;
  marked_for_review: boolean;
  updated_at: string;
}

interface CbtRecoveryPayload {
  pending: Record<string, PendingAnswerMutation>;
  last_question_id: string | null;
}

const KEY_PREFIX = 'phe_cbt_recovery_';

function storageKey(attemptId: string): string {
  return `${KEY_PREFIX}${attemptId}`;
}

export function readCbtRecovery(attemptId: string): CbtRecoveryPayload {
  try {
    const raw = window.localStorage.getItem(storageKey(attemptId));
    if (!raw) return { pending: {}, last_question_id: null };
    const parsed = JSON.parse(raw) as Partial<CbtRecoveryPayload>;
    return {
      pending: parsed.pending && typeof parsed.pending === 'object' ? parsed.pending : {},
      last_question_id: typeof parsed.last_question_id === 'string' ? parsed.last_question_id : null,
    };
  } catch {
    return { pending: {}, last_question_id: null };
  }
}

export function savePendingMutation(
  attemptId: string,
  mutation: PendingAnswerMutation,
  lastQuestionId?: string | null
): void {
  try {
    const current = readCbtRecovery(attemptId);
    current.pending[mutation.question_id] = mutation;
    if (lastQuestionId) {
      current.last_question_id = lastQuestionId;
    }
    window.localStorage.setItem(storageKey(attemptId), JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearPendingMutation(attemptId: string, questionId: string): void {
  try {
    const current = readCbtRecovery(attemptId);
    delete current.pending[questionId];
    window.localStorage.setItem(storageKey(attemptId), JSON.stringify(current));
  } catch {
    // Ignore storage errors
  }
}

export function saveLastQuestionId(attemptId: string, questionId: string): void {
  try {
    const current = readCbtRecovery(attemptId);
    current.last_question_id = questionId;
    window.localStorage.setItem(storageKey(attemptId), JSON.stringify(current));
  } catch {
    // Ignore storage errors
  }
}

export function clearCbtRecovery(attemptId: string): void {
  try {
    window.localStorage.removeItem(storageKey(attemptId));
  } catch {
    // Ignore storage errors
  }
}
