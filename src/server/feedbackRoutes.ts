import type { Express, NextFunction, Request, Response } from 'express';
import type { Profile } from '../types/database.ts';
import type { QuestionFeedbackSnapshot, QuestionFeedbackStatus } from '../types/student.ts';
import { adminPhase3Store } from './adminPhase3Store.ts';
import type { AuthenticatedRequest } from './authMiddleware.ts';
import { invalidateCatalogCaches } from './cache.ts';
import { FeedbackHttpError, feedbackStore } from './feedbackStore.ts';
import { cbtStore } from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

type AuthMiddleware = (req: AuthenticatedRequest, res: Response, next: NextFunction) => void;

const VALID_STATUSES: QuestionFeedbackStatus[] = [
  'pending',
  'under_review',
  'resolved_fixed',
  'dismissed',
];

export function registerStudentFeedbackRoutes(app: Express, requireAuth: AuthMiddleware): void {
  // Student: submit question answer correctness / explanation feedback
  app.post('/api/student/question-feedback', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const created = await feedbackStore.submitFeedback({
        user: req.user!,
        question_id: typeof body.question_id === 'string' ? body.question_id : '',
        source: body.source,
        attempt_id: body.attempt_id,
        exam_id: body.exam_id,
        exam_name: body.exam_name,
        issue_type: body.issue_type,
        suggested_option_id: body.suggested_option_id,
        comment: body.comment,
      });

      res.status(201).json({
        feedback: created,
        message: 'Thank you! Your answer feedback has been submitted for admin review.',
      });
    } catch (err) {
      if (err instanceof FeedbackHttpError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to submit feedback right now.',
      });
    }
  });

  // Student: view own submitted feedback history + reportable questions from completed tests
  app.get('/api/student/question-feedback/mine', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const includeQuestions = req.query.include_questions === '1' || req.query.include_questions === 'true';
      const [mine, reportableQuestions] = await Promise.all([
        feedbackStore.listUserFeedback(req.user!.user_id),
        includeQuestions
          ? feedbackStore.listReportableQuestionsForUser(req.user!)
          : Promise.resolve([]),
      ]);

      res.setHeader('Cache-Control', 'private, no-store');
      res.json({
        items: mine.items,
        counts: mine.counts,
        reportable_questions: reportableQuestions,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load your question feedback history.' });
    }
  });
}

export function registerAdminFeedbackRoutes(app: Express, requireAdmin: AuthMiddleware): void {
  // Admin: list & monitor all student question feedback reports
  app.get('/api/admin/feedback', requireAdmin, async (req: Request, res: Response) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : 'all';
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const overview = await feedbackStore.getAdminOverview({ status, search });
      res.setHeader('Cache-Control', 'private, no-store');
      res.json(overview);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load question feedback queue.',
      });
    }
  });

  // Admin: update feedback status, add resolution note, and optionally apply fix to live question bank
  app.patch('/api/admin/feedback/:feedbackId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const feedbackId = String(req.params.feedbackId);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const status = VALID_STATUSES.includes(body.status as QuestionFeedbackStatus)
        ? (body.status as QuestionFeedbackStatus)
        : null;

      if (!status) {
        res.status(400).json({ error: 'Valid feedback status is required.' });
        return;
      }

      const adminNote = typeof body.admin_note === 'string' ? body.admin_note : undefined;
      let updatedSnapshot: QuestionFeedbackSnapshot | undefined;

      // Optional atomic question fix applied straight from Admin Feedback Inspector
      const fixPayload =
        body.apply_question_fix && typeof body.apply_question_fix === 'object'
          ? (body.apply_question_fix as Record<string, unknown>)
          : null;

      if (fixPayload) {
        const overview = await feedbackStore.getAdminOverview({ status: 'all' });
        const targetReport = overview.items.find((i) => i.feedback_id === feedbackId);
        if (!targetReport) {
          res.status(404).json({ error: 'Feedback report not found.' });
          return;
        }

        const patch: {
          question_text?: string;
          options?: [string, string, string, string];
          correct_index?: number;
          explanation?: string;
        } = {};

        if (typeof fixPayload.question_text === 'string' && fixPayload.question_text.trim().length >= 5) {
          patch.question_text = fixPayload.question_text.trim();
        }
        if (
          Array.isArray(fixPayload.options) &&
          fixPayload.options.length === 4 &&
          fixPayload.options.every((o) => typeof o === 'string' && o.trim().length > 0)
        ) {
          patch.options = fixPayload.options.map((o) => String(o).trim()) as [
            string,
            string,
            string,
            string,
          ];
        }
        if (
          typeof fixPayload.correct_index === 'number' &&
          Number.isInteger(fixPayload.correct_index) &&
          fixPayload.correct_index >= 0 &&
          fixPayload.correct_index <= 3
        ) {
          patch.correct_index = fixPayload.correct_index;
        }
        if (typeof fixPayload.explanation === 'string') {
          patch.explanation = fixPayload.explanation.trim();
        }

        if (Object.keys(patch).length > 0) {
          const updatedQuestion = isSupabaseConfigured()
            ? await supabaseStore.updateAdminQuestion(targetReport.question_id, patch)
            : cbtStore.updateAdminQuestion(targetReport.question_id, patch);

          const sortedOpts = [...updatedQuestion.options].sort(
            (a, b) => a.option_order - b.option_order
          );
          updatedSnapshot = {
            question_text: updatedQuestion.question_text,
            topic: updatedQuestion.topic,
            options: sortedOpts.map((o) => ({
              option_id: o.option_id,
              option_text: o.option_text,
              option_order: o.option_order,
            })),
            correct_option_id: updatedQuestion.answer_key.correct_option_id,
            explanation: updatedQuestion.answer_key.explanation ?? '',
          };

          invalidateCatalogCaches();

          adminPhase3Store.logAudit({
            actor_id: req.user!.user_id,
            actor_name: req.user!.full_name,
            actor_email: req.user!.email,
            action: 'question.fix_from_feedback',
            resource_type: 'question',
            resource_id: updatedQuestion.question_id,
            metadata: {
              feedback_id: feedbackId,
              updated_correct_index: patch.correct_index ?? null,
            },
          });
        }
      }

      const updated = await feedbackStore.updateFeedbackStatus({
        feedback_id: feedbackId,
        status,
        admin_note: adminNote,
        actorEmail: req.user!.email,
        updatedSnapshot,
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: `feedback.${status}`,
        resource_type: 'question_feedback',
        resource_id: feedbackId,
        metadata: {
          question_id: updated.question_id,
          applied_live_fix: Boolean(fixPayload),
        },
      });
      await adminPhase3Store.flushRemoteConfig();

      res.json({
        feedback: updated,
        applied_live_fix: Boolean(updatedSnapshot),
      });
    } catch (err) {
      if (err instanceof FeedbackHttpError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update feedback status.',
      });
    }
  });
}
