import type { Express, NextFunction, Request, Response } from 'express';
import type {
  AttemptAnswer,
  AttemptReviewPayload,
  AttemptSessionPayload,
  ExamAttempt,
  Profile,
} from '../../types/database.ts';
import { adminPhase3Store } from '../adminPhase3Store.ts';
import { QUESTION_STIMULI } from '../seedData.ts';
import { cbtStore } from '../store.ts';
import { isSupabaseConfigured, supabaseStore } from '../supabaseStore.ts';
import { attemptLifecycleStore } from './attemptLifecycle.ts';

interface AuthenticatedRequest extends Request {
  user?: Profile;
}

type MiddlewareFn = (req: AuthenticatedRequest, res: Response, next: NextFunction) => void;

// Idempotency lock preventing double-scoring on simultaneous Submit + Timer-Expiry requests
const inFlightSubmissions = new Map<string, Promise<AttemptReviewPayload>>();

function isSchemaMissingError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes('schema cache') || msg.includes('does not exist') || msg.includes('pgrst205');
}

function checkReviewPolicy(
  examId: string,
  status: 'in_progress' | 'submitted',
  isPublished: boolean,
  nowMs = Date.now()
): { allowed: boolean; note: string | null } {
  if (status !== 'submitted') {
    return { allowed: false, note: 'Answer key and solutions remain locked until submission.' };
  }
  const meta = adminPhase3Store.getTestMeta(examId, isPublished);
  if (meta.review_policy === 'never') {
    return { allowed: false, note: 'Detailed answer review is disabled for this test.' };
  }
  if (meta.review_policy === 'after_window' && meta.end_time) {
    const endMs = Date.parse(meta.end_time);
    if (!Number.isNaN(endMs) && nowMs < endMs) {
      return {
        allowed: false,
        note: `Solutions unlock after ${new Date(endMs).toLocaleString()}.`,
      };
    }
  }
  return { allowed: true, note: null };
}

async function fetchRawSessionSafe(
  attemptId: string,
  userId: string,
  isAdmin: boolean
): Promise<AttemptSessionPayload> {
  try {
    return isSupabaseConfigured()
      ? await supabaseStore.getAttemptSession(attemptId, userId, isAdmin)
      : cbtStore.getAttemptSession(attemptId, userId, isAdmin);
  } catch (err) {
    if (isSupabaseConfigured() && isSchemaMissingError(err)) {
      return cbtStore.getAttemptSession(attemptId, userId, isAdmin);
    }
    throw err;
  }
}

async function fetchAttemptHeaderSafe(attemptId: string, userId: string, isAdmin: boolean) {
  try {
    return isSupabaseConfigured()
      ? await supabaseStore.getAttemptHeader(attemptId, userId, isAdmin)
      : cbtStore.getAttemptHeader(attemptId, userId, isAdmin);
  } catch (err) {
    if (isSupabaseConfigured() && isSchemaMissingError(err)) {
      return cbtStore.getAttemptHeader(attemptId, userId, isAdmin);
    }
    throw err;
  }
}

async function fetchSingleAnswerSafe(attemptId: string, questionId: string): Promise<AttemptAnswer | null> {
  try {
    return isSupabaseConfigured()
      ? await supabaseStore.getSingleAttemptAnswer(attemptId, questionId)
      : cbtStore.getSingleAttemptAnswer(attemptId, questionId);
  } catch (err) {
    if (isSupabaseConfigured() && isSchemaMissingError(err)) {
      return cbtStore.getSingleAttemptAnswer(attemptId, questionId);
    }
    throw err;
  }
}

async function upsertAnswerSafe(
  attemptId: string,
  userId: string,
  questionId: string,
  selectedOptionId: string | null,
  markedForReview: boolean,
  prevalidatedAttempt?: ExamAttempt
): Promise<AttemptAnswer> {
  try {
    return isSupabaseConfigured()
      ? await supabaseStore.upsertAttemptAnswer(
          attemptId,
          userId,
          questionId,
          selectedOptionId,
          markedForReview,
          prevalidatedAttempt
        )
      : cbtStore.upsertAttemptAnswer(
          attemptId,
          userId,
          questionId,
          selectedOptionId,
          markedForReview
        );
  } catch (err) {
    if (isSupabaseConfigured() && isSchemaMissingError(err)) {
      return cbtStore.upsertAttemptAnswer(
        attemptId,
        userId,
        questionId,
        selectedOptionId,
        markedForReview
      );
    }
    throw err;
  }
}

async function finalizeAttemptIdempotent(
  attemptId: string,
  userId: string,
  expired = false
): Promise<AttemptReviewPayload> {
  const existing = inFlightSubmissions.get(attemptId);
  if (existing) {
    return existing;
  }

  const work = (async () => {
    let review: AttemptReviewPayload;
    try {
      review = isSupabaseConfigured()
        ? await supabaseStore.submitAttempt(attemptId, userId)
        : cbtStore.submitAttempt(attemptId, userId);
    } catch (err) {
      if (isSupabaseConfigured() && isSchemaMissingError(err)) {
        review = cbtStore.submitAttempt(attemptId, userId);
      } else {
        throw err;
      }
    }
    attemptLifecycleStore.markFinalized(attemptId, expired);
    return review;
  })();

  inFlightSubmissions.set(attemptId, work);
  try {
    return await work;
  } finally {
    inFlightSubmissions.delete(attemptId);
  }
}

async function fetchReviewSafe(
  attemptId: string,
  userId: string,
  isAdmin: boolean
): Promise<AttemptReviewPayload> {
  try {
    return isSupabaseConfigured()
      ? await supabaseStore.getAttemptReview(attemptId, userId, isAdmin)
      : cbtStore.getAttemptReview(attemptId, userId, isAdmin);
  } catch (err) {
    if (isSupabaseConfigured() && isSchemaMissingError(err)) {
      return cbtStore.getAttemptReview(attemptId, userId, isAdmin);
    }
    throw err;
  }
}

export function decorateAndSanitizeSession(
  rawSession: AttemptSessionPayload,
  nowMs = Date.now()
): { session: AttemptSessionPayload; shouldAutoExpire: boolean } {
  const meta = adminPhase3Store.getTestMeta(rawSession.exam.exam_id, rawSession.exam.is_published);
  const firstQId = rawSession.questions[0]?.question_id ?? null;

  const { lifecycle, shouldAutoExpire } = attemptLifecycleStore.evaluateState(
    rawSession.attempt,
    rawSession.exam.duration_minutes,
    firstQId,
    Boolean(meta.pause_allowed),
    meta.language || 'English',
    nowMs
  );

  // Explicitly construct active question objects without any answer key or explanation fields
  const safeQuestions = rawSession.questions.map((q) => ({
    question_id: q.question_id,
    question_number: q.question_number,
    section_id: q.section_id,
    section_name: q.section_name,
    question_text: q.question_text,
    question_type: q.question_type,
    image_url: q.image_url,
    topic: q.topic,
    difficulty: q.difficulty,
    marks: q.marks,
    negative_marks: q.negative_marks,
    options: q.options.map((opt) => ({
      option_id: opt.option_id,
      question_id: opt.question_id,
      option_text: opt.option_text,
      option_order: opt.option_order,
    })),
    stimulus: q.stimulus ?? QUESTION_STIMULI[q.question_id] ?? null,
  }));

  const visitedMerged = Array.from(
    new Set([...lifecycle.visited_question_ids, ...Object.keys(rawSession.answers)])
  );

  return {
    shouldAutoExpire,
    session: {
      attempt: rawSession.attempt,
      exam: rawSession.exam,
      questions: safeQuestions,
      answers: rawSession.answers,
      server_time: new Date(nowMs).toISOString(),
      lifecycle: {
        ...lifecycle,
        visited_question_ids: visitedMerged,
      },
    },
  };
}

export function registerCbtRoutes(app: Express, requireAuth: MiddlewareFn): void {
  // 1. Load or resume authoritative CBT attempt session
  app.get(
    ['/api/student/attempts/:attemptId', '/api/student/attempts/:attemptId/session'],
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.user!;
        const attemptId = String(req.params.attemptId || '').trim();
        const [raw] = await Promise.all([
          fetchRawSessionSafe(attemptId, user.user_id, user.role === 'admin'),
          adminPhase3Store.ensureHydrated(),
        ]);
        if (raw.attempt.user_id !== user.user_id && user.role !== 'admin') {
          res.status(403).json({ error: 'Forbidden: You can only view your own attempt.' });
          return;
        }
        const nowMs = Date.now();
        const decorated = decorateAndSanitizeSession(raw, nowMs);

        // If authoritative server deadline has passed, auto-finalize immediately
        if (decorated.shouldAutoExpire && raw.attempt.status === 'in_progress') {
          await finalizeAttemptIdempotent(attemptId, raw.attempt.user_id, true);
          const refreshed = await fetchRawSessionSafe(attemptId, user.user_id, user.role === 'admin');
          const finalized = decorateAndSanitizeSession(refreshed, Date.now());
          res.json(finalized.session);
          return;
        }

        res.json(decorated.session);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load exam session.';
        res.status(msg.startsWith('Forbidden') ? 403 : 404).json({ error: msg });
      }
    }
  );

  // 2. Save or clear a question response (fast path: header + cached exam paper, zero full-paper reload)
  app.put(
    '/api/student/attempts/:attemptId/answers/:questionId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.user!;
        const attemptId = String(req.params.attemptId || '').trim();
        const questionId = String(req.params.questionId || '').trim();
        const {
          selected_option_id,
          marked_for_review,
          time_spent_delta_sec,
          next_question_id,
          language,
        } = req.body ?? {};

        if (
          selected_option_id !== null &&
          selected_option_id !== undefined &&
          typeof selected_option_id !== 'string'
        ) {
          res.status(400).json({ error: 'selected_option_id must be a string or null.' });
          return;
        }

        const [header] = await Promise.all([
          fetchAttemptHeaderSafe(attemptId, user.user_id, false),
          adminPhase3Store.ensureHydrated(),
        ]);
        if (header.attempt.user_id !== user.user_id) {
          res.status(403).json({ error: 'Forbidden: You can only update your own attempt.' });
          return;
        }

        const nowMs = Date.now();
        const meta = adminPhase3Store.getTestMeta(header.attempt.exam_id, header.is_published);
        const { lifecycle: currentLifecycle, shouldAutoExpire } = attemptLifecycleStore.evaluateState(
          header.attempt,
          header.duration_minutes,
          header.first_question_id,
          Boolean(meta.pause_allowed),
          meta.language || 'English',
          nowMs
        );

        if (header.attempt.status === 'submitted' || currentLifecycle.status === 'submitted') {
          res.status(409).json({
            error: 'This attempt has already been submitted and locked.',
            code: 'ATTEMPT_SUBMITTED',
          });
          return;
        }

        if (shouldAutoExpire || currentLifecycle.status === 'expired') {
          await finalizeAttemptIdempotent(attemptId, user.user_id, true);
          res.status(409).json({
            error: 'Exam time has expired. Your attempt has been automatically submitted.',
            code: 'ATTEMPT_EXPIRED',
            attempt_id: attemptId,
          });
          return;
        }

        if (currentLifecycle.status === 'paused') {
          res.status(409).json({
            error: 'This exam is currently paused. Resume the exam before saving answers.',
            code: 'ATTEMPT_PAUSED',
          });
          return;
        }

        let nextMarked: boolean;
        if (typeof marked_for_review === 'boolean') {
          nextMarked = marked_for_review;
        } else {
          const existingAnswer = await fetchSingleAnswerSafe(attemptId, questionId);
          nextMarked = Boolean(existingAnswer?.marked_for_review);
        }

        const saved = await upsertAnswerSafe(
          attemptId,
          user.user_id,
          questionId,
          selected_option_id ?? null,
          nextMarked,
          header.attempt
        );

        const validNextQuestionId =
          typeof next_question_id === 'string' && header.question_ids.has(next_question_id)
            ? next_question_id
            : null;

        const lifecycle = attemptLifecycleStore.recordVisitAndTime(
          header.attempt,
          header.duration_minutes,
          Boolean(meta.pause_allowed),
          {
            question_id: validNextQuestionId ?? questionId,
            previous_question_id: validNextQuestionId ? questionId : null,
            time_spent_delta_sec:
              typeof time_spent_delta_sec === 'number' ? time_spent_delta_sec : undefined,
            language: typeof language === 'string' ? language : undefined,
          }
        );

        res.json({
          answer: saved,
          lifecycle,
          server_time: new Date().toISOString(),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to save response.';
        const status = msg.startsWith('Forbidden') ? 403 : 400;
        res.status(status).json({ error: msg });
      }
    }
  );

  // 3. Dedicated mark-for-review update endpoint
  app.put(
    '/api/student/attempts/:attemptId/questions/:questionId/review',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.user!;
        const attemptId = String(req.params.attemptId || '').trim();
        const questionId = String(req.params.questionId || '').trim();
        const { marked_for_review } = req.body ?? {};

        if (typeof marked_for_review !== 'boolean') {
          res.status(400).json({ error: 'marked_for_review boolean is required.' });
          return;
        }

        const [header] = await Promise.all([
          fetchAttemptHeaderSafe(attemptId, user.user_id, false),
          adminPhase3Store.ensureHydrated(),
        ]);
        if (header.attempt.user_id !== user.user_id) {
          res.status(403).json({ error: 'Forbidden: You can only update your own attempt.' });
          return;
        }

        const meta = adminPhase3Store.getTestMeta(header.attempt.exam_id, header.is_published);
        const { lifecycle: currentLifecycle, shouldAutoExpire } = attemptLifecycleStore.evaluateState(
          header.attempt,
          header.duration_minutes,
          header.first_question_id,
          Boolean(meta.pause_allowed),
          meta.language || 'English',
          Date.now()
        );

        if (header.attempt.status === 'submitted') {
          res.status(409).json({ error: 'Attempt is already submitted.', code: 'ATTEMPT_SUBMITTED' });
          return;
        }
        if (shouldAutoExpire) {
          await finalizeAttemptIdempotent(attemptId, user.user_id, true);
          res.status(409).json({
            error: 'Exam time has expired and your attempt was submitted.',
            code: 'ATTEMPT_EXPIRED',
          });
          return;
        }
        if (currentLifecycle.status === 'paused') {
          res.status(409).json({ error: 'Resume the exam before changing review flags.', code: 'ATTEMPT_PAUSED' });
          return;
        }

        const existingAnswer = await fetchSingleAnswerSafe(attemptId, questionId);
        const saved = await upsertAnswerSafe(
          attemptId,
          user.user_id,
          questionId,
          existingAnswer?.selected_option_id ?? null,
          marked_for_review
        );

        const lifecycle = attemptLifecycleStore.recordVisitAndTime(
          header.attempt,
          header.duration_minutes,
          Boolean(meta.pause_allowed),
          { question_id: questionId }
        );

        res.json({ answer: saved, lifecycle, server_time: new Date().toISOString() });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to update review flag.';
        res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ error: msg });
      }
    }
  );

  // 4. Record visited question, per-question elapsed time, and language preference
  app.post(
    '/api/student/attempts/:attemptId/visit',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.user!;
        const attemptId = String(req.params.attemptId || '').trim();
        const { question_id, previous_question_id, time_spent_delta_sec, language } = req.body ?? {};

        if (typeof question_id !== 'string' || !question_id.trim()) {
          res.status(400).json({ error: 'question_id is required.' });
          return;
        }

        const [header] = await Promise.all([
          fetchAttemptHeaderSafe(attemptId, user.user_id, false),
          adminPhase3Store.ensureHydrated(),
        ]);
        if (header.attempt.user_id !== user.user_id) {
          res.status(403).json({ error: 'Forbidden: Attempt belongs to another student.' });
          return;
        }

        const meta = adminPhase3Store.getTestMeta(header.attempt.exam_id, header.is_published);
        const { lifecycle: currentLifecycle, shouldAutoExpire } = attemptLifecycleStore.evaluateState(
          header.attempt,
          header.duration_minutes,
          header.first_question_id,
          Boolean(meta.pause_allowed),
          meta.language || 'English',
          Date.now()
        );

        if (header.attempt.status === 'submitted') {
          res.json({ lifecycle: currentLifecycle, server_time: new Date().toISOString() });
          return;
        }
        if (shouldAutoExpire) {
          await finalizeAttemptIdempotent(attemptId, user.user_id, true);
          res.status(409).json({
            error: 'Exam time has expired and your attempt has been submitted.',
            code: 'ATTEMPT_EXPIRED',
          });
          return;
        }

        if (!header.question_ids.has(question_id)) {
          res.status(400).json({ error: 'Question does not belong to this exam.' });
          return;
        }

        const lifecycle = attemptLifecycleStore.recordVisitAndTime(
          header.attempt,
          header.duration_minutes,
          Boolean(meta.pause_allowed),
          {
            question_id,
            previous_question_id: typeof previous_question_id === 'string' ? previous_question_id : null,
            time_spent_delta_sec:
              typeof time_spent_delta_sec === 'number' ? time_spent_delta_sec : undefined,
            language: typeof language === 'string' ? language : undefined,
          }
        );

        res.json({ lifecycle, server_time: new Date().toISOString() });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to record question visit.';
        res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ error: msg });
      }
    }
  );

  // 5. Server-recorded Pause (only when test policy permits pause)
  app.post(
    '/api/student/attempts/:attemptId/pause',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.user!;
        const attemptId = String(req.params.attemptId || '').trim();
        const [header] = await Promise.all([
          fetchAttemptHeaderSafe(attemptId, user.user_id, false),
          adminPhase3Store.ensureHydrated(),
        ]);

        if (header.attempt.user_id !== user.user_id) {
          res.status(403).json({ error: 'Forbidden: You can only pause your own attempt.' });
          return;
        }

        const meta = adminPhase3Store.getTestMeta(header.attempt.exam_id, header.is_published);
        const { shouldAutoExpire } = attemptLifecycleStore.evaluateState(
          header.attempt,
          header.duration_minutes,
          header.first_question_id,
          Boolean(meta.pause_allowed)
        );
        if (shouldAutoExpire && header.attempt.status === 'in_progress') {
          await finalizeAttemptIdempotent(attemptId, user.user_id, true);
          res.status(409).json({
            error: 'Exam time has already expired.',
            code: 'ATTEMPT_EXPIRED',
          });
          return;
        }

        const lifecycle = attemptLifecycleStore.pauseAttempt(
          header.attempt,
          header.duration_minutes,
          header.first_question_id,
          Boolean(meta.pause_allowed)
        );

        res.json({ lifecycle, server_time: new Date().toISOString() });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to pause attempt.';
        res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ error: msg });
      }
    }
  );

  // 6. Server-recorded Resume (bounded pause time credited to deadline)
  app.post(
    '/api/student/attempts/:attemptId/resume',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.user!;
        const attemptId = String(req.params.attemptId || '').trim();
        const [header] = await Promise.all([
          fetchAttemptHeaderSafe(attemptId, user.user_id, false),
          adminPhase3Store.ensureHydrated(),
        ]);

        if (header.attempt.user_id !== user.user_id) {
          res.status(403).json({ error: 'Forbidden: You can only resume your own attempt.' });
          return;
        }

        const meta = adminPhase3Store.getTestMeta(header.attempt.exam_id, header.is_published);
        const lifecycle = attemptLifecycleStore.resumeAttempt(
          header.attempt,
          header.duration_minutes,
          header.first_question_id,
          Boolean(meta.pause_allowed)
        );

        if (lifecycle.remaining_seconds <= 0 && header.attempt.status === 'in_progress') {
          await finalizeAttemptIdempotent(attemptId, user.user_id, true);
          res.status(409).json({
            error: 'Exam time expired during pause. Your attempt has been automatically submitted.',
            code: 'ATTEMPT_EXPIRED',
          });
          return;
        }

        res.json({ lifecycle, server_time: new Date().toISOString() });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to resume attempt.';
        res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ error: msg });
      }
    }
  );

  // 7. Idempotent Submit & Server-Side Scoring (with optional atomic final answer flush)
  app.post(
    '/api/student/attempts/:attemptId/submit',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.user!;
        const attemptId = String(req.params.attemptId || '').trim();
        const [header] = await Promise.all([
          fetchAttemptHeaderSafe(attemptId, user.user_id, false),
          adminPhase3Store.ensureHydrated(),
        ]);

        if (header.attempt.user_id !== user.user_id) {
          res.status(403).json({ error: 'Forbidden: You can only submit your own attempt.' });
          return;
        }

        // If the client bundled pending/unsynced answers with the submit request, persist them before scoring
        if (header.attempt.status === 'in_progress' && Array.isArray(req.body?.answers)) {
          const validBatch = (req.body.answers as Array<Record<string, unknown>>).filter(
            (item) =>
              item &&
              typeof item.question_id === 'string' &&
              header.question_ids.has(item.question_id) &&
              (item.selected_option_id === null ||
                item.selected_option_id === undefined ||
                typeof item.selected_option_id === 'string')
          );
          if (validBatch.length > 0) {
            await Promise.all(
              validBatch.map((item) =>
                upsertAnswerSafe(
                  attemptId,
                  user.user_id,
                  String(item.question_id),
                  typeof item.selected_option_id === 'string' ? item.selected_option_id : null,
                  Boolean(item.marked_for_review),
                  header.attempt
                ).catch(() => null)
              )
            );
          }
        }

        const expiredFlag = Boolean(req.body?.reason === 'timer_expired');
        const review = await finalizeAttemptIdempotent(attemptId, user.user_id, expiredFlag);
        const policy = checkReviewPolicy(
          review.exam.exam_id,
          review.attempt.status,
          review.exam.is_published
        );

        res.json({
          attempt: review.attempt,
          exam: review.exam,
          section_performance: review.section_performance,
          review_allowed: policy.allowed,
          review_policy_note: policy.note,
          review: policy.allowed ? review : null,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to submit exam.';
        res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ error: msg });
      }
    }
  );

  // 8. Post-submission result summary (owner-scoped; hides answer keys if review disallowed)
  app.get(
    '/api/student/attempts/:attemptId/result',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.user!;
        const attemptId = String(req.params.attemptId || '').trim();
        const [review] = await Promise.all([
          fetchReviewSafe(attemptId, user.user_id, user.role === 'admin'),
          adminPhase3Store.ensureHydrated(),
        ]);
        const policy = checkReviewPolicy(
          review.exam.exam_id,
          review.attempt.status,
          review.exam.is_published
        );

        res.json({
          attempt: review.attempt,
          exam: review.exam,
          section_performance: review.section_performance,
          review_allowed: policy.allowed,
          review_policy_note: policy.note,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load result.';
        res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ error: msg });
      }
    }
  );

  // 9. Post-submission full answer review (strictly honors review_policy)
  app.get(
    '/api/student/attempts/:attemptId/review',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.user!;
        const attemptId = String(req.params.attemptId || '').trim();
        const [review] = await Promise.all([
          fetchReviewSafe(attemptId, user.user_id, user.role === 'admin'),
          adminPhase3Store.ensureHydrated(),
        ]);
        const policy = checkReviewPolicy(
          review.exam.exam_id,
          review.attempt.status,
          review.exam.is_published
        );

        if (!policy.allowed && user.role !== 'admin') {
          res.status(403).json({
            error: policy.note || 'Answer key review is not currently available for this test.',
          });
          return;
        }

        res.json(review);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load answer review.';
        res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ error: msg });
      }
    }
  );
}
