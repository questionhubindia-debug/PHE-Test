import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import { adminPhase3Store } from './adminPhase3Store.ts';
import {
  assertAiRateLimit,
  extractQuestionsFromPdfWithGemini,
  generateMcqsWithProvider,
  generateStudentExplanationWithGemini,
  getAiProviderStatus,
} from './aiProviders.ts';
import {
  parseSpreadsheetFile,
  SAMPLE_CSV_TEMPLATE,
  validateMappedSpreadsheetRows,
  type ColumnMapping,
} from './importParsers.ts';
import { cbtStore } from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';
import type {
  AdminDashboardSummary,
  AdminPermissionRole,
  AdminStudentRecord,
  AiGeneratedQuestionItem,
  AiProviderId,
  EnrichedAdminQuestion,
  ImportJob,
  QuestionWorkflowStatus,
} from '../types/admin.ts';
import type { AdminQuestionRecord, Profile, QuestionDifficulty, QuestionType } from '../types/database.ts';

interface AuthenticatedRequest extends Request {
  user?: Profile;
}

type AuthMiddleware = (req: AuthenticatedRequest, res: Response, next: NextFunction) => void;

async function listLiveQuestions(): Promise<AdminQuestionRecord[]> {
  return isSupabaseConfigured()
    ? await supabaseStore.listAdminQuestions()
    : cbtStore.listAdminQuestions();
}

function enrichQuestion(q: AdminQuestionRecord): EnrichedAdminQuestion {
  const meta = adminPhase3Store.getQuestionMeta(q.question_id, q.is_active);
  const resolved = adminPhase3Store.resolveSubjectForTopicName(q.topic);
  const subjectObj = meta.subject_id
    ? adminPhase3Store.listSubjects().find((s) => s.subject_id === meta.subject_id)
    : null;
  const correctIdx = Math.max(
    0,
    q.options.findIndex((o) => o.option_id === q.answer_key.correct_option_id)
  );
  const explanation = q.answer_key.explanation ?? '';

  return {
    question_id: q.question_id,
    question_text: q.question_text,
    question_type: q.question_type,
    image_url: q.image_url,
    topic: q.topic,
    subject_name: subjectObj?.name ?? resolved.subject_name,
    subject_id: meta.subject_id ?? resolved.subject_id,
    topic_id: meta.topic_id ?? resolved.topic_id,
    difficulty: q.difficulty,
    is_active: q.is_active,
    created_at: q.created_at,
    updated_at: meta.updated_at || q.created_at,
    status: !q.is_active && meta.status === 'approved' ? 'archived' : meta.status,
    source: meta.source,
    marks: meta.marks,
    negative_marks: meta.negative_marks,
    tags: meta.tags,
    syllabus_ref: meta.syllabus_ref,
    language: meta.language,
    version: meta.version,
    missing_explanation: explanation.trim().length < 10,
    options: q.options.map((o) => ({
      option_id: o.option_id,
      option_text: o.option_text,
      option_order: o.option_order,
    })),
    correct_option_id: q.answer_key.correct_option_id,
    correct_index: correctIdx,
    explanation,
    used_in_exams: q.used_in_exams,
    version_history: meta.version_history,
  };
}

function validateQuestionPayload(body: Record<string, unknown>): {
  question_text: string;
  question_type: QuestionType;
  image_url: string | null;
  topic: string;
  difficulty: QuestionDifficulty;
  options: [string, string, string, string];
  correct_index: number;
  explanation: string;
  marks: number;
  negative_marks: number;
} {
  const validTypes: QuestionType[] = ['MCQ', 'image-based'];
  const validDiffs: QuestionDifficulty[] = ['Easy', 'Medium', 'Hard'];

  const question_text = typeof body.question_text === 'string' ? body.question_text.trim() : '';
  if (question_text.length < 5) throw new Error('Question text must be at least 5 characters.');

  const question_type: QuestionType = validTypes.includes(body.question_type as QuestionType)
    ? (body.question_type as QuestionType)
    : 'MCQ';

  const difficulty: QuestionDifficulty = validDiffs.includes(body.difficulty as QuestionDifficulty)
    ? (body.difficulty as QuestionDifficulty)
    : 'Medium';

  const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
  if (!topic) throw new Error('Topic is required.');

  const rawOptions = body.options;
  if (!Array.isArray(rawOptions) || rawOptions.length !== 4 || rawOptions.some((o) => typeof o !== 'string' || !o.trim())) {
    throw new Error('Exactly 4 non-empty options are required.');
  }
  const options = rawOptions.map((o) => o.trim()) as [string, string, string, string];
  if (new Set(options.map((o) => o.toLowerCase())).size < 4) {
    throw new Error('Duplicate option text detected. All 4 options must be distinct.');
  }

  const correct_index = Number(body.correct_index);
  if (!Number.isInteger(correct_index) || correct_index < 0 || correct_index > 3) {
    throw new Error('Exactly one correct option (0–3) must be selected.');
  }

  const marks = body.marks !== undefined ? Number(body.marks) : 1;
  const negative_marks = body.negative_marks !== undefined ? Number(body.negative_marks) : 0.25;
  if (!Number.isFinite(marks) || marks <= 0) throw new Error('Marks must be a positive number.');
  if (!Number.isFinite(negative_marks) || negative_marks < 0) throw new Error('Negative marks must be 0 or greater.');

  const explanation = typeof body.explanation === 'string' ? body.explanation.trim() : '';
  const image_url = typeof body.image_url === 'string' && body.image_url.trim() ? body.image_url.trim() : null;

  return {
    question_text,
    question_type,
    image_url,
    topic,
    difficulty,
    options,
    correct_index,
    explanation,
    marks,
    negative_marks,
  };
}

export function registerAdminPhase3Routes(
  app: Express,
  requireAuth: AuthMiddleware,
  requireAdmin: AuthMiddleware
): void {
  // ---- 1. Admin Dashboard Summary (Real Supabase Data) ----
  app.get('/api/admin/dashboard', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const [questionsRaw, exams, profilesAndAttempts, overview] = await Promise.all([
        listLiveQuestions(),
        isSupabaseConfigured() ? supabaseStore.listExams(true) : Promise.resolve(cbtStore.listExams(true)),
        isSupabaseConfigured()
          ? supabaseStore.listAllProfilesAndAttempts()
          : Promise.resolve(cbtStore.listAllProfilesAndAttempts()),
        isSupabaseConfigured() ? supabaseStore.getAdminOverview() : Promise.resolve(cbtStore.getAdminOverview()),
      ]);

      const enriched = questionsRaw.map(enrichQuestion);
      const subjects = adminPhase3Store.listSubjects();
      const topics = adminPhase3Store.listTopics();
      const importJobs = adminPhase3Store.listImportJobs();
      const aiJobs = adminPhase3Store.listAiJobs();

      const activeQuestions = enriched.filter((q) => q.status === 'approved' && q.is_active).length;
      const draftOrPending = enriched.filter((q) => q.status === 'draft' || q.status === 'pending_review').length;
      const missingExplanations = enriched.filter((q) => q.missing_explanation).length;
      const incompleteMetadata = enriched.filter((q) => !q.subject_id || !q.topic.trim()).length;
      const pendingReview = enriched.filter((q) => q.status === 'pending_review').length;
      const pendingAiDrafts = aiJobs.reduce(
        (sum, job) => sum + job.items.filter((i) => i.review_status === 'pending').length,
        0
      );
      const importsNeedingAttention = importJobs.filter(
        (j) => j.status === 'needs_review' || j.status === 'failed'
      ).length;

      const publishedTests = exams.filter((e) => e.is_published).length;
      const studentsOnly = profilesAndAttempts.profiles.filter((p) => p.role === 'student').length;
      const providerStatus = getAiProviderStatus();

      const summary: AdminDashboardSummary = {
        totals: {
          subjects: subjects.filter((s) => s.status !== 'archived').length,
          topics: topics.filter((t) => t.status !== 'archived').length,
          active_questions: activeQuestions,
          draft_or_pending_questions: draftOrPending,
          published_tests: publishedTests,
          draft_tests: exams.length - publishedTests,
          registered_students: studentsOnly,
          total_attempts: profilesAndAttempts.attempts.length,
          import_jobs_needing_attention: importsNeedingAttention,
        },
        content_health: {
          missing_explanations: missingExplanations,
          incomplete_metadata: incompleteMetadata,
          pending_review: pendingReview,
          pending_ai_drafts: pendingAiDrafts,
        },
        recent_activity: adminPhase3Store.listAuditLogs({ limit: 8 }),
        recent_attempts: overview.recent_attempts.slice(0, 8),
        provider_status: {
          gemini_configured: providerStatus.gemini_configured,
          nvidia_nim_configured: providerStatus.nvidia_nim_configured,
          supabase_connected: isSupabaseConfigured(),
        },
      };

      const adminTier = adminPhase3Store.getAdminTier(req.user!.user_id);
      res.json({ summary, admin_tier: adminTier });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load admin dashboard.' });
    }
  });

  // ---- 2. Subjects & Topics CRUD / Archive ----
  app.get('/api/admin/subjects', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const questionsRaw = await listLiveQuestions();
      const enriched = questionsRaw.map(enrichQuestion);
      const topics = adminPhase3Store.listTopics();
      const subjects = adminPhase3Store.listSubjects().map((sub) => {
        const subTopics = topics.filter((t) => t.subject_id === sub.subject_id);
        const qCount = enriched.filter(
          (q) => q.subject_id === sub.subject_id || q.subject_name.toLowerCase() === sub.name.toLowerCase()
        ).length;
        return { ...sub, topic_count: subTopics.length, question_count: qCount };
      });
      const topicsWithCounts = topics.map((t) => ({
        ...t,
        question_count: enriched.filter(
          (q) => q.topic_id === t.topic_id || q.topic.toLowerCase() === t.name.toLowerCase()
        ).length,
      }));
      res.json({ subjects, topics: topicsWithCounts });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load subjects & topics.' });
    }
  });

  app.post('/api/admin/subjects', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    try {
      const { name, description, display_order } = req.body ?? {};
      if (typeof name !== 'string' || name.trim().length < 2) {
        res.status(400).json({ error: 'Subject name must be at least 2 characters.' });
        return;
      }
      const subject = adminPhase3Store.createSubject({
        name,
        description: typeof description === 'string' ? description : '',
        display_order: typeof display_order === 'number' ? display_order : undefined,
        created_by: req.user!.user_id,
      });
      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'subject.create',
        resource_type: 'subject',
        resource_id: subject.subject_id,
        metadata: { name: subject.name },
      });
      res.status(201).json({ subject });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create subject.' });
    }
  });

  app.patch('/api/admin/subjects/:subjectId', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    try {
      const { name, description, display_order, status } = req.body ?? {};
      const subject = adminPhase3Store.updateSubject(String(req.params.subjectId), {
        name: typeof name === 'string' ? name : undefined,
        description: typeof description === 'string' ? description : undefined,
        display_order: typeof display_order === 'number' ? display_order : undefined,
        status: ['active', 'inactive', 'archived'].includes(status) ? status : undefined,
      });
      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: status === 'archived' ? 'subject.archive' : 'subject.update',
        resource_type: 'subject',
        resource_id: subject.subject_id,
        metadata: { name: subject.name, status: subject.status },
      });
      res.json({ subject });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update subject.' });
    }
  });

  app.post('/api/admin/topics', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    try {
      const { subject_id, name, parent_topic_id, display_order } = req.body ?? {};
      if (typeof subject_id !== 'string' || !subject_id.trim()) {
        res.status(400).json({ error: 'subject_id is required.' });
        return;
      }
      if (typeof name !== 'string' || name.trim().length < 2) {
        res.status(400).json({ error: 'Topic name must be at least 2 characters.' });
        return;
      }
      const topic = adminPhase3Store.createTopic({
        subject_id,
        name,
        parent_topic_id: typeof parent_topic_id === 'string' && parent_topic_id.trim() ? parent_topic_id : null,
        display_order: typeof display_order === 'number' ? display_order : undefined,
      });
      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'topic.create',
        resource_type: 'topic',
        resource_id: topic.topic_id,
        metadata: { name: topic.name, subject_id: topic.subject_id },
      });
      res.status(201).json({ topic });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create topic.' });
    }
  });

  app.patch('/api/admin/topics/:topicId', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    try {
      const { name, subject_id, parent_topic_id, display_order, status } = req.body ?? {};
      const topic = adminPhase3Store.updateTopic(String(req.params.topicId), {
        name: typeof name === 'string' ? name : undefined,
        subject_id: typeof subject_id === 'string' ? subject_id : undefined,
        parent_topic_id: parent_topic_id !== undefined ? parent_topic_id || null : undefined,
        display_order: typeof display_order === 'number' ? display_order : undefined,
        status: ['active', 'inactive', 'archived'].includes(status) ? status : undefined,
      });
      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: status === 'archived' ? 'topic.archive' : 'topic.update',
        resource_type: 'topic',
        resource_id: topic.topic_id,
        metadata: { name: topic.name, status: topic.status },
      });
      res.json({ topic });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update topic.' });
    }
  });

  // ---- 3. Question Bank (Search, Filters, Pagination, Editor, Lifecycle, Versioning) ----
  app.get('/api/admin/questions/bank', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const all = (await listLiveQuestions()).map(enrichQuestion);
      const qSearch = String(req.query.search ?? '').trim().toLowerCase();
      const subjectFilter = String(req.query.subject ?? '').trim().toLowerCase();
      const topicFilter = String(req.query.topic ?? '').trim().toLowerCase();
      const diffFilter = String(req.query.difficulty ?? '').trim();
      const statusFilter = String(req.query.status ?? '').trim();
      const sourceFilter = String(req.query.source ?? '').trim();
      const missingExp = req.query.missing_explanation === 'true';

      let filtered = all;
      if (qSearch) {
        filtered = filtered.filter(
          (q) =>
            q.question_text.toLowerCase().includes(qSearch) ||
            q.topic.toLowerCase().includes(qSearch) ||
            q.subject_name.toLowerCase().includes(qSearch) ||
            q.tags.some((t) => t.toLowerCase().includes(qSearch))
        );
      }
      if (subjectFilter) {
        filtered = filtered.filter(
          (q) => q.subject_id === subjectFilter || q.subject_name.toLowerCase() === subjectFilter
        );
      }
      if (topicFilter) {
        filtered = filtered.filter((q) => q.topic.toLowerCase() === topicFilter);
      }
      if (diffFilter) {
        filtered = filtered.filter((q) => q.difficulty === diffFilter);
      }
      if (statusFilter) {
        filtered = filtered.filter((q) => q.status === statusFilter);
      }
      if (sourceFilter) {
        filtered = filtered.filter((q) => q.source === sourceFilter);
      }
      if (missingExp) {
        filtered = filtered.filter((q) => q.missing_explanation);
      }

      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const pageSize = Math.max(5, Math.min(100, Number(req.query.pageSize ?? 15) || 15));
      const start = (page - 1) * pageSize;

      res.json({
        total: filtered.length,
        page,
        pageSize,
        questions: filtered.slice(start, start + pageSize),
        all_count: all.length,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load question bank.' });
    }
  });

  app.post('/api/admin/questions/bank', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const validated = validateQuestionPayload(body);
      const validStatuses: QuestionWorkflowStatus[] = ['draft', 'pending_review', 'approved', 'archived'];
      const status: QuestionWorkflowStatus = validStatuses.includes(body.status as QuestionWorkflowStatus)
        ? (body.status as QuestionWorkflowStatus)
        : 'draft';

      const created = isSupabaseConfigured()
        ? await supabaseStore.createAdminQuestion({
            ...validated,
            explanation: validated.explanation || 'Explanation pending editorial review.',
            assign_exam_id: typeof body.assign_exam_id === 'string' ? body.assign_exam_id : undefined,
            assign_section_id: typeof body.assign_section_id === 'string' ? body.assign_section_id : undefined,
          })
        : cbtStore.createAdminQuestion({
            ...validated,
            explanation: validated.explanation || 'Explanation pending editorial review.',
            assign_exam_id: typeof body.assign_exam_id === 'string' ? body.assign_exam_id : undefined,
            assign_section_id: typeof body.assign_section_id === 'string' ? body.assign_section_id : undefined,
          });

      // Keep draft/pending/archived questions inactive for student practice until approved
      if (status !== 'approved') {
        if (isSupabaseConfigured()) {
          await supabaseStore.updateAdminQuestion(created.question_id, { is_active: false });
        } else {
          cbtStore.updateAdminQuestion(created.question_id, { is_active: false });
        }
      }

      const tags = Array.isArray(body.tags)
        ? body.tags.map((t) => String(t).trim()).filter(Boolean)
        : typeof body.tags === 'string'
          ? body.tags.split(',').map((t) => t.trim()).filter(Boolean)
          : [];

      adminPhase3Store.upsertQuestionMeta(created.question_id, {
        subject_id: typeof body.subject_id === 'string' && body.subject_id ? body.subject_id : null,
        topic_id: typeof body.topic_id === 'string' && body.topic_id ? body.topic_id : null,
        status,
        source: 'manual',
        marks: validated.marks,
        negative_marks: validated.negative_marks,
        tags,
        syllabus_ref: typeof body.syllabus_ref === 'string' ? body.syllabus_ref.trim() : '',
        language: typeof body.language === 'string' && body.language.trim() ? body.language.trim() : 'English',
        updated_by: req.user!.email,
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'question.create',
        resource_type: 'question',
        resource_id: created.question_id,
        metadata: { topic: validated.topic, status, difficulty: validated.difficulty },
      });

      const refreshed = (await listLiveQuestions()).find((q) => q.question_id === created.question_id);
      res.status(201).json({ question: refreshed ? enrichQuestion(refreshed) : enrichQuestion(created) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create question.' });
    }
  });

  app.patch('/api/admin/questions/:questionId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const questionId = String(req.params.questionId);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const existingRaw = (await listLiveQuestions()).find((q) => q.question_id === questionId);
      if (!existingRaw) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }

      const existingEnriched = enrichQuestion(existingRaw);
      const validStatuses: QuestionWorkflowStatus[] = ['draft', 'pending_review', 'approved', 'archived'];
      const nextStatus: QuestionWorkflowStatus | undefined = validStatuses.includes(
        body.status as QuestionWorkflowStatus
      )
        ? (body.status as QuestionWorkflowStatus)
        : undefined;

      const isContentEdit =
        body.question_text !== undefined ||
        body.options !== undefined ||
        body.correct_index !== undefined ||
        body.explanation !== undefined;

      if (isContentEdit) {
        const validated = validateQuestionPayload({
          question_text: body.question_text ?? existingRaw.question_text,
          question_type: body.question_type ?? existingRaw.question_type,
          image_url: body.image_url !== undefined ? body.image_url : existingRaw.image_url,
          topic: body.topic ?? existingRaw.topic,
          difficulty: body.difficulty ?? existingRaw.difficulty,
          options: body.options ?? existingRaw.options.map((o) => o.option_text),
          correct_index: body.correct_index ?? existingEnriched.correct_index,
          explanation: body.explanation !== undefined ? body.explanation : existingRaw.answer_key.explanation,
          marks: body.marks ?? existingEnriched.marks,
          negative_marks: body.negative_marks ?? existingEnriched.negative_marks,
        });

        const isActive = (nextStatus ?? existingEnriched.status) === 'approved';
        if (isSupabaseConfigured()) {
          await supabaseStore.updateAdminQuestion(questionId, { ...validated, is_active: isActive });
        } else {
          cbtStore.updateAdminQuestion(questionId, { ...validated, is_active: isActive });
        }

        const tags = Array.isArray(body.tags)
          ? body.tags.map((t) => String(t).trim()).filter(Boolean)
          : typeof body.tags === 'string'
            ? body.tags.split(',').map((t) => t.trim()).filter(Boolean)
            : existingEnriched.tags;

        // Version approved questions rather than silently overwriting them
        adminPhase3Store.upsertQuestionMeta(
          questionId,
          {
            subject_id: body.subject_id !== undefined ? (String(body.subject_id || '') || null) : existingEnriched.subject_id,
            topic_id: body.topic_id !== undefined ? (String(body.topic_id || '') || null) : existingEnriched.topic_id,
            status: nextStatus ?? existingEnriched.status,
            marks: validated.marks,
            negative_marks: validated.negative_marks,
            tags,
            syllabus_ref: typeof body.syllabus_ref === 'string' ? body.syllabus_ref.trim() : existingEnriched.syllabus_ref,
            language: typeof body.language === 'string' ? body.language.trim() : existingEnriched.language,
            updated_by: req.user!.email,
          },
          existingEnriched.status === 'approved'
            ? {
                question_text: existingRaw.question_text,
                options: existingRaw.options.map((o) => o.option_text),
                correct_index: existingEnriched.correct_index,
                explanation: existingRaw.answer_key.explanation,
                saved_by: req.user!.email,
              }
            : undefined
        );
      } else if (nextStatus) {
        const isActive = nextStatus === 'approved';
        if (isSupabaseConfigured()) {
          await supabaseStore.updateAdminQuestion(questionId, { is_active: isActive });
        } else {
          cbtStore.updateAdminQuestion(questionId, { is_active: isActive });
        }
        adminPhase3Store.upsertQuestionMeta(questionId, {
          status: nextStatus,
          updated_by: req.user!.email,
        });
      }

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: nextStatus ? `question.${nextStatus}` : 'question.update',
        resource_type: 'question',
        resource_id: questionId,
        metadata: { status: nextStatus ?? existingEnriched.status, edited_content: isContentEdit },
      });

      const refreshed = (await listLiveQuestions()).find((q) => q.question_id === questionId);
      res.json({ question: refreshed ? enrichQuestion(refreshed) : existingEnriched });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update question.' });
    }
  });

  app.post('/api/admin/questions/:questionId/duplicate', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const questionId = String(req.params.questionId);
      const sourceRaw = (await listLiveQuestions()).find((q) => q.question_id === questionId);
      if (!sourceRaw) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }
      const sourceEnriched = enrichQuestion(sourceRaw);
      const copyPayload = {
        question_text: `${sourceRaw.question_text} (Copy)`,
        question_type: sourceRaw.question_type,
        image_url: sourceRaw.image_url,
        topic: sourceRaw.topic,
        difficulty: sourceRaw.difficulty,
        options: sourceRaw.options.map((o) => o.option_text) as [string, string, string, string],
        correct_index: sourceEnriched.correct_index,
        explanation: sourceRaw.answer_key.explanation || 'Explanation pending review.',
      };
      const created = isSupabaseConfigured()
        ? await supabaseStore.createAdminQuestion(copyPayload)
        : cbtStore.createAdminQuestion(copyPayload);

      if (isSupabaseConfigured()) {
        await supabaseStore.updateAdminQuestion(created.question_id, { is_active: false });
      } else {
        cbtStore.updateAdminQuestion(created.question_id, { is_active: false });
      }

      adminPhase3Store.upsertQuestionMeta(created.question_id, {
        subject_id: sourceEnriched.subject_id,
        topic_id: sourceEnriched.topic_id,
        status: 'draft',
        source: 'manual',
        marks: sourceEnriched.marks,
        negative_marks: sourceEnriched.negative_marks,
        tags: sourceEnriched.tags,
        syllabus_ref: sourceEnriched.syllabus_ref,
        language: sourceEnriched.language,
        updated_by: req.user!.email,
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'question.duplicate',
        resource_type: 'question',
        resource_id: created.question_id,
        metadata: { duplicated_from: questionId },
      });

      const refreshed = (await listLiveQuestions()).find((q) => q.question_id === created.question_id);
      res.status(201).json({ question: refreshed ? enrichQuestion(refreshed) : enrichQuestion(created) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to duplicate question.' });
    }
  });

  // ---- 4. Bulk CSV / XLSX & PDF Importer ----
  app.get('/api/admin/import/sample-csv', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="pe-cbt-sample-questions.csv"');
    res.send(SAMPLE_CSV_TEMPLATE);
  });

  app.post('/api/admin/import/csv/preview', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { file_name, base64_content, csv_text } = req.body ?? {};
      if (typeof file_name !== 'string' || !file_name.trim()) {
        res.status(400).json({ error: 'file_name is required.' });
        return;
      }
      const parsed = await parseSpreadsheetFile({
        fileName: file_name,
        base64Content: typeof base64_content === 'string' ? base64_content : undefined,
        csvText: typeof csv_text === 'string' ? csv_text : undefined,
      });
      res.json({
        headers: parsed.headers,
        total_rows: parsed.rows.length,
        preview_rows: parsed.rows.slice(0, 10),
        suggested_mapping: parsed.suggested_mapping,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to parse spreadsheet.' });
    }
  });

  app.post('/api/admin/import/csv', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        file_name,
        base64_content,
        csv_text,
        mapping,
        target_status,
        default_subject,
        default_topic,
        commit_valid,
      } = req.body ?? {};
      if (typeof file_name !== 'string' || !file_name.trim()) {
        res.status(400).json({ error: 'file_name is required.' });
        return;
      }
      const parsed = await parseSpreadsheetFile({
        fileName: file_name,
        base64Content: typeof base64_content === 'string' ? base64_content : undefined,
        csvText: typeof csv_text === 'string' ? csv_text : undefined,
      });

      const jobId = crypto.randomUUID();
      const existingQuestions = await listLiveQuestions();
      const validatedRows = validateMappedSpreadsheetRows({
        jobId,
        rows: parsed.rows,
        mapping: (mapping ?? parsed.suggested_mapping) as ColumnMapping,
        existingQuestionTexts: existingQuestions.map((q) => q.question_text),
        defaultSubject: typeof default_subject === 'string' ? default_subject : 'Physical Education',
        defaultTopic: typeof default_topic === 'string' ? default_topic : 'General Physical Education',
      });

      const finalTargetStatus: 'draft' | 'pending_review' =
        target_status === 'pending_review' ? 'pending_review' : 'draft';

      let importedCount = 0;
      if (commit_valid !== false) {
        for (const row of validatedRows) {
          if (row.review_status !== 'pending' || row.correct_index === null) continue;
          const created = isSupabaseConfigured()
            ? await supabaseStore.createAdminQuestion({
                question_text: row.question_text,
                question_type: 'MCQ',
                image_url: null,
                topic: row.topic,
                difficulty: row.difficulty,
                options: row.options,
                correct_index: row.correct_index,
                explanation: row.explanation || 'Imported via CSV/XLSX — explanation pending review.',
                marks: row.marks,
                negative_marks: row.negative_marks,
              })
            : cbtStore.createAdminQuestion({
                question_text: row.question_text,
                question_type: 'MCQ',
                image_url: null,
                topic: row.topic,
                difficulty: row.difficulty,
                options: row.options,
                correct_index: row.correct_index,
                explanation: row.explanation || 'Imported via CSV/XLSX — explanation pending review.',
                marks: row.marks,
                negative_marks: row.negative_marks,
              });

          // Never auto-publish imported items — remain draft or pending_review until approved
          if (isSupabaseConfigured()) {
            await supabaseStore.updateAdminQuestion(created.question_id, { is_active: false });
          } else {
            cbtStore.updateAdminQuestion(created.question_id, { is_active: false });
          }

          adminPhase3Store.setQuestionSourceAndStatus(created.question_id, 'csv', finalTargetStatus, {
            marks: row.marks,
            negative_marks: row.negative_marks,
            updated_by: req.user!.email,
          });

          row.review_status = 'accepted';
          row.approved_question_id = created.question_id;
          importedCount += 1;
        }
      }

      const duplicateCount = validatedRows.filter((r) => r.review_status === 'duplicate').length;
      const errorCount = validatedRows.filter((r) => r.review_status === 'error').length;
      const pendingCount = validatedRows.filter((r) => r.review_status === 'pending').length;

      const now = new Date().toISOString();
      const job: ImportJob = {
        job_id: jobId,
        job_type: file_name.toLowerCase().endsWith('.xlsx') ? 'xlsx' : 'csv',
        file_name,
        status: errorCount > 0 || duplicateCount > 0 || pendingCount > 0 ? 'needs_review' : 'completed',
        total_rows: validatedRows.length,
        imported_rows: importedCount,
        rejected_rows: 0,
        duplicate_rows: duplicateCount,
        error_rows: errorCount,
        target_status: finalTargetStatus,
        summary: `Imported ${importedCount} of ${validatedRows.length} rows as ${finalTargetStatus}. Duplicates: ${duplicateCount}, Errors: ${errorCount}.`,
        created_by: req.user!.email,
        created_at: now,
        updated_at: now,
        rows: validatedRows,
      };

      adminPhase3Store.createImportJob(job);
      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'import.csv_xlsx',
        resource_type: 'import_job',
        resource_id: jobId,
        metadata: {
          file_name,
          total: validatedRows.length,
          imported: importedCount,
          duplicates: duplicateCount,
          errors: errorCount,
        },
      });

      res.status(201).json({ job });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bulk import failed.' });
    }
  });

  app.post('/api/admin/import/pdf', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const settings = adminPhase3Store.getSettings();
    if (!settings.ai_pdf_import_enabled) {
      res.status(403).json({ error: 'PDF AI Importer is currently disabled in Admin Settings.' });
      return;
    }

    const { file_name, base64_pdf, default_subject, default_topic } = req.body ?? {};
    if (typeof file_name !== 'string' || !file_name.trim() || typeof base64_pdf !== 'string' || !base64_pdf.trim()) {
      res.status(400).json({ error: 'file_name and base64_pdf are required.' });
      return;
    }

    const jobId = crypto.randomUUID();
    const now = new Date().toISOString();

    try {
      assertAiRateLimit(`pdf:${req.user!.user_id}`, settings.ai_rate_limit_per_hour);
      const extraction = await extractQuestionsFromPdfWithGemini({
        base64Pdf: base64_pdf,
        fileName: file_name,
        defaultSubject: typeof default_subject === 'string' && default_subject.trim() ? default_subject.trim() : 'Physical Education',
        defaultTopic: typeof default_topic === 'string' && default_topic.trim() ? default_topic.trim() : 'General Physical Education',
        model: settings.gemini_model,
      });

      const rows = extraction.items.map((item, idx) => {
        const validation_errors: string[] = [];
        if (item.question_text.length < 6) validation_errors.push('Extracted question text is incomplete.');
        if (item.options.some((o) => !o)) validation_errors.push('One or more options are missing.');
        if (item.correct_index === null) validation_errors.push('Select correct answer before approving (PDF did not specify key).');

        return {
          row_id: crypto.randomUUID(),
          job_id: jobId,
          row_number: idx + 1,
          source_page: item.source_page,
          source_excerpt: item.source_excerpt,
          question_text: item.question_text,
          options: item.options,
          correct_index: item.correct_index,
          subject: typeof default_subject === 'string' && default_subject.trim() ? default_subject.trim() : 'Physical Education',
          topic: item.topic,
          difficulty: item.difficulty,
          marks: settings.default_marks,
          negative_marks: settings.default_negative_marks,
          explanation: item.explanation,
          validation_errors,
          warnings: item.warnings,
          confidence: item.confidence,
          review_status: 'pending' as const,
          approved_question_id: null,
        };
      });

      const job: ImportJob = {
        job_id: jobId,
        job_type: 'pdf',
        file_name,
        status: rows.length > 0 ? 'needs_review' : 'completed',
        total_rows: rows.length,
        imported_rows: 0,
        rejected_rows: 0,
        duplicate_rows: 0,
        error_rows: rows.filter((r) => r.validation_errors.length > 0).length,
        target_status: 'draft',
        summary: `Extracted ${rows.length} candidate questions via Google Gemini (${extraction.model}). Review each item before saving to Question Bank.`,
        created_by: req.user!.email,
        created_at: now,
        updated_at: now,
        rows,
      };

      adminPhase3Store.createImportJob(job);
      adminPhase3Store.logAiUsage({
        provider: 'google',
        model: extraction.model,
        feature: 'pdf_import',
        status: 'success',
        actor_email: req.user!.email,
        tokens_estimate: extraction.tokens_estimate,
        error_message: null,
      });
      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'import.pdf_extract',
        resource_type: 'import_job',
        resource_id: jobId,
        metadata: { file_name, extracted_count: rows.length, model: extraction.model },
      });

      res.status(201).json({ job });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF extraction failed.';
      adminPhase3Store.logAiUsage({
        provider: 'google',
        model: settings.gemini_model,
        feature: 'pdf_import',
        status: 'error',
        actor_email: req.user!.email,
        tokens_estimate: null,
        error_message: msg,
      });
      adminPhase3Store.createImportJob({
        job_id: jobId,
        job_type: 'pdf',
        file_name,
        status: 'failed',
        total_rows: 0,
        imported_rows: 0,
        rejected_rows: 0,
        duplicate_rows: 0,
        error_rows: 1,
        target_status: 'draft',
        summary: msg,
        created_by: req.user!.email,
        created_at: now,
        updated_at: now,
        rows: [],
      });
      res.status(400).json({ error: msg });
    }
  });

  app.get('/api/admin/import/jobs', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ jobs: adminPhase3Store.listImportJobs() });
  });

  app.get('/api/admin/import/:jobId', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const job = adminPhase3Store.getImportJob(String(req.params.jobId));
    if (!job) {
      res.status(404).json({ error: 'Import job not found.' });
      return;
    }
    res.json({ job });
  });

  app.patch('/api/admin/import/:jobId/rows/:rowId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const jobId = String(req.params.jobId);
      const rowId = String(req.params.rowId);
      const job = adminPhase3Store.getImportJob(jobId);
      if (!job) {
        res.status(404).json({ error: 'Import job not found.' });
        return;
      }
      const existingRow = job.rows.find((r) => r.row_id === rowId);
      if (!existingRow) {
        res.status(404).json({ error: 'Import row not found.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const action = String(body.action ?? 'edit');

      if (action === 'reject') {
        const updatedJob = adminPhase3Store.updateImportJobRow(jobId, rowId, { review_status: 'rejected' });
        res.json({ job: updatedJob });
        return;
      }

      const nextQuestionText = typeof body.question_text === 'string' ? body.question_text.trim() : existingRow.question_text;
      const nextOptions = Array.isArray(body.options) && body.options.length === 4
        ? (body.options.map((o) => String(o ?? '').trim()) as [string, string, string, string])
        : existingRow.options;
      const nextCorrect = body.correct_index !== undefined
        ? (body.correct_index === null ? null : Number(body.correct_index))
        : existingRow.correct_index;
      const nextTopic = typeof body.topic === 'string' ? body.topic.trim() : existingRow.topic;
      const nextDiff = (['Easy', 'Medium', 'Hard'].includes(String(body.difficulty)) ? body.difficulty : existingRow.difficulty) as QuestionDifficulty;
      const nextExp = typeof body.explanation === 'string' ? body.explanation.trim() : existingRow.explanation;

      if (action === 'accept_draft' || action === 'approve') {
        if (nextCorrect === null || nextCorrect < 0 || nextCorrect > 3) {
          res.status(400).json({ error: 'Select a valid correct answer (A–D) before accepting this item.' });
          return;
        }
        const validated = validateQuestionPayload({
          question_text: nextQuestionText,
          question_type: 'MCQ',
          topic: nextTopic,
          difficulty: nextDiff,
          options: nextOptions,
          correct_index: nextCorrect,
          explanation: nextExp,
          marks: existingRow.marks,
          negative_marks: existingRow.negative_marks,
        });

        const created = isSupabaseConfigured()
          ? await supabaseStore.createAdminQuestion({
              ...validated,
              explanation: validated.explanation || 'Verified from imported document.',
            })
          : cbtStore.createAdminQuestion({
              ...validated,
              explanation: validated.explanation || 'Verified from imported document.',
            });

        const targetWorkflow: QuestionWorkflowStatus = action === 'approve' ? 'approved' : 'draft';
        if (targetWorkflow !== 'approved') {
          if (isSupabaseConfigured()) {
            await supabaseStore.updateAdminQuestion(created.question_id, { is_active: false });
          } else {
            cbtStore.updateAdminQuestion(created.question_id, { is_active: false });
          }
        }

        adminPhase3Store.setQuestionSourceAndStatus(
          created.question_id,
          job.job_type === 'pdf' ? 'pdf' : 'csv',
          targetWorkflow,
          {
            marks: validated.marks,
            negative_marks: validated.negative_marks,
            updated_by: req.user!.email,
          }
        );

        const updatedJob = adminPhase3Store.updateImportJobRow(jobId, rowId, {
          question_text: validated.question_text,
          options: validated.options,
          correct_index: validated.correct_index,
          topic: validated.topic,
          difficulty: validated.difficulty,
          explanation: validated.explanation,
          validation_errors: [],
          review_status: 'accepted',
          approved_question_id: created.question_id,
        });

        adminPhase3Store.logAudit({
          actor_id: req.user!.user_id,
          actor_name: req.user!.full_name,
          actor_email: req.user!.email,
          action: action === 'approve' ? 'import.row_approve' : 'import.row_save_draft',
          resource_type: 'question',
          resource_id: created.question_id,
          metadata: { job_id: jobId, source: job.job_type },
        });

        res.json({ job: updatedJob });
        return;
      }

      const updatedJob = adminPhase3Store.updateImportJobRow(jobId, rowId, {
        question_text: nextQuestionText,
        options: nextOptions,
        correct_index: nextCorrect,
        topic: nextTopic,
        difficulty: nextDiff,
        explanation: nextExp,
      });
      res.json({ job: updatedJob });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update import row.' });
    }
  });

  // ---- 5. AI Question Generator (NVIDIA NIM default + Google Gemini optional) ----
  app.get('/api/admin/ai/jobs', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.json({
      jobs: adminPhase3Store.listAiJobs(),
      provider_status: getAiProviderStatus(),
    });
  });

  app.post('/api/admin/ai/generate-questions', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const settings = adminPhase3Store.getSettings();
    if (!settings.ai_mcq_generator_enabled) {
      res.status(403).json({ error: 'AI Question Generator is disabled in Admin Settings.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const subject = typeof body.subject === 'string' && body.subject.trim() ? body.subject.trim() : 'Physical Education';
    const topic = typeof body.topic === 'string' && body.topic.trim() ? body.topic.trim() : subject;
    const difficulty = (['Easy', 'Medium', 'Hard'].includes(String(body.difficulty))
      ? body.difficulty
      : 'Medium') as QuestionDifficulty;
    const count = Math.max(1, Math.min(15, Number(body.count ?? 5) || 5));
    const language = typeof body.language === 'string' && body.language.trim() ? body.language.trim() : 'English';
    const source_context = typeof body.source_context === 'string' ? body.source_context.trim() : '';
    const instructions = typeof body.instructions === 'string' ? body.instructions.trim() : '';
    const provider: AiProviderId =
      body.provider === 'google' || body.provider === 'nvidia' ? body.provider : settings.ai_mcq_provider;

    const jobId = crypto.randomUUID();
    const now = new Date().toISOString();

    try {
      assertAiRateLimit(`ai_gen:${req.user!.user_id}`, settings.ai_rate_limit_per_hour);
      const generated = await generateMcqsWithProvider({
        provider,
        model: provider === 'nvidia' ? settings.nvidia_nim_model : settings.gemini_model,
        subject,
        topic,
        difficulty,
        count,
        language,
        source_context,
        instructions,
      });

      const items: AiGeneratedQuestionItem[] = generated.items.map((cand) => ({
        item_id: crypto.randomUUID(),
        job_id: jobId,
        question_text: cand.question_text,
        options: cand.options,
        correct_index: cand.correct_index,
        difficulty: cand.difficulty,
        subject,
        topic,
        marks: settings.default_marks,
        negative_marks: settings.default_negative_marks,
        explanation: cand.explanation,
        source_context: source_context.slice(0, 300),
        validation_status: cand.validation_status,
        validation_notes: cand.validation_notes,
        review_status: 'pending',
        reviewed_by: null,
        approved_question_id: null,
        created_at: now,
      }));

      const job = adminPhase3Store.createAiJob({
        job_id: jobId,
        provider: generated.provider,
        model: generated.model,
        subject,
        topic,
        difficulty,
        requested_count: count,
        language,
        source_context,
        instructions,
        status: 'needs_review',
        error_message: null,
        created_by: req.user!.email,
        created_at: now,
        items,
      });

      adminPhase3Store.logAiUsage({
        provider: generated.provider,
        model: generated.model,
        feature: 'mcq_generation',
        status: 'success',
        actor_email: req.user!.email,
        tokens_estimate: generated.tokens_estimate,
        error_message: null,
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'ai.generate_mcqs',
        resource_type: 'ai_generation_job',
        resource_id: jobId,
        metadata: { provider: generated.provider, model: generated.model, topic, count: items.length },
      });

      res.status(201).json({ job });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI question generation failed.';
      adminPhase3Store.logAiUsage({
        provider,
        model: provider === 'nvidia' ? settings.nvidia_nim_model : settings.gemini_model,
        feature: 'mcq_generation',
        status: 'error',
        actor_email: req.user!.email,
        tokens_estimate: null,
        error_message: msg,
      });
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/admin/ai/regenerate-question', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const settings = adminPhase3Store.getSettings();
      const { job_id, item_id, extra_instruction } = req.body ?? {};
      const job = adminPhase3Store.getAiJob(String(job_id ?? ''));
      if (!job) {
        res.status(404).json({ error: 'AI generation job not found.' });
        return;
      }
      assertAiRateLimit(`ai_gen:${req.user!.user_id}`, settings.ai_rate_limit_per_hour);
      const regenerated = await generateMcqsWithProvider({
        provider: job.provider,
        model: job.model,
        subject: job.subject,
        topic: job.topic,
        difficulty: job.difficulty,
        count: 1,
        language: job.language,
        source_context: job.source_context,
        instructions: [job.instructions, typeof extra_instruction === 'string' ? extra_instruction : ''].filter(Boolean).join('\n'),
      });

      const cand = regenerated.items[0];
      const updatedJob = adminPhase3Store.updateAiJobItem(job.job_id, String(item_id), {
        question_text: cand.question_text,
        options: cand.options,
        correct_index: cand.correct_index,
        difficulty: cand.difficulty,
        explanation: cand.explanation,
        validation_status: cand.validation_status,
        validation_notes: cand.validation_notes,
        review_status: 'pending',
      });

      adminPhase3Store.logAiUsage({
        provider: regenerated.provider,
        model: regenerated.model,
        feature: 'mcq_generation',
        status: 'success',
        actor_email: req.user!.email,
        tokens_estimate: regenerated.tokens_estimate,
        error_message: null,
      });

      res.json({ job: updatedJob });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to regenerate question.' });
    }
  });

  app.post('/api/admin/ai/review-questions', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { job_id, item_ids, action, edits } = req.body ?? {};
      const job = adminPhase3Store.getAiJob(String(job_id ?? ''));
      if (!job) {
        res.status(404).json({ error: 'AI generation job not found.' });
        return;
      }

      const targetIds: string[] = Array.isArray(item_ids) ? item_ids.map(String) : [];
      if (targetIds.length === 0) {
        res.status(400).json({ error: 'Select at least one AI draft question.' });
        return;
      }

      let latestJob = job;
      let approvedCount = 0;

      for (const itemId of targetIds) {
        const item = latestJob.items.find((i) => i.item_id === itemId);
        if (!item) continue;

        if (action === 'edit' && edits && typeof edits === 'object') {
          latestJob = adminPhase3Store.updateAiJobItem(job.job_id, itemId, {
            question_text: typeof edits.question_text === 'string' ? edits.question_text.trim() : item.question_text,
            options: Array.isArray(edits.options) && edits.options.length === 4
              ? (edits.options.map((o: unknown) => String(o ?? '').trim()) as [string, string, string, string])
              : item.options,
            correct_index: typeof edits.correct_index === 'number' ? edits.correct_index : item.correct_index,
            explanation: typeof edits.explanation === 'string' ? edits.explanation.trim() : item.explanation,
          });
          continue;
        }

        if (action === 'reject') {
          latestJob = adminPhase3Store.updateAiJobItem(job.job_id, itemId, {
            review_status: 'rejected',
            reviewed_by: req.user!.email,
          });
          continue;
        }

        if (action === 'approve' && item.review_status !== 'approved') {
          const validated = validateQuestionPayload({
            question_text: item.question_text,
            question_type: 'MCQ',
            topic: item.topic,
            difficulty: item.difficulty,
            options: item.options,
            correct_index: item.correct_index,
            explanation: item.explanation,
            marks: item.marks,
            negative_marks: item.negative_marks,
          });

          const created = isSupabaseConfigured()
            ? await supabaseStore.createAdminQuestion({
                ...validated,
                explanation: validated.explanation || 'Approved AI-generated Physical Education question.',
              })
            : cbtStore.createAdminQuestion({
                ...validated,
                explanation: validated.explanation || 'Approved AI-generated Physical Education question.',
              });

          adminPhase3Store.setQuestionSourceAndStatus(created.question_id, 'ai', 'approved', {
            marks: validated.marks,
            negative_marks: validated.negative_marks,
            updated_by: req.user!.email,
          });

          latestJob = adminPhase3Store.updateAiJobItem(job.job_id, itemId, {
            review_status: 'approved',
            reviewed_by: req.user!.email,
            approved_question_id: created.question_id,
          });
          approvedCount += 1;
        }
      }

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: `ai.review_${String(action)}`,
        resource_type: 'ai_generation_job',
        resource_id: job.job_id,
        metadata: { count: targetIds.length, approved_count: approvedCount },
      });

      res.json({ job: latestJob, approved_count: approvedCount });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to review AI questions.' });
    }
  });

  // ---- 6. Test Series Builder, Publish Validation, Versioning & Safe Student Preview ----
  app.get('/api/admin/test-series', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const exams = isSupabaseConfigured() ? await supabaseStore.listExams(true) : cbtStore.listExams(true);
      const enriched = await Promise.all(
        exams.map(async (exam) => {
          const [question_ids, attempt_count] = await Promise.all([
            isSupabaseConfigured()
              ? supabaseStore.getExamMappedQuestionIds(exam.exam_id)
              : Promise.resolve(cbtStore.getExamMappedQuestionIds(exam.exam_id)),
            isSupabaseConfigured()
              ? supabaseStore.getExamAttemptCount(exam.exam_id)
              : Promise.resolve(cbtStore.getExamAttemptCount(exam.exam_id)),
          ]);
          const meta = adminPhase3Store.getTestMeta(exam.exam_id, exam.is_published);
          return {
            ...exam,
            meta,
            question_ids,
            attempt_count,
          };
        })
      );
      res.json({ tests: enriched });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load test series.' });
    }
  });

  app.post('/api/admin/test-series', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const exam_name = typeof body.exam_name === 'string' ? body.exam_name.trim() : '';
      const category_id = typeof body.category_id === 'string' ? body.category_id.trim() : '';
      const duration_minutes = Number(body.duration_minutes ?? 60);
      if (exam_name.length < 3) throw new Error('Test title must be at least 3 characters.');
      if (!category_id) throw new Error('Category is required.');
      if (!Number.isFinite(duration_minutes) || duration_minutes < 5 || duration_minutes > 300) {
        throw new Error('Duration must be between 5 and 300 minutes.');
      }

      const sections = Array.isArray(body.sections)
        ? body.sections.map((s) => String(s).trim()).filter(Boolean)
        : ['General Physical Education'];

      const question_ids = Array.isArray(body.question_ids) ? body.question_ids.map(String) : [];
      const wantPublish = body.status === 'published' || body.is_published === true;
      if (wantPublish && question_ids.length === 0) {
        throw new Error('Add at least 1 approved question before publishing a test series.');
      }

      const created = isSupabaseConfigured()
        ? await supabaseStore.createAdminExam({
            category_id,
            exam_name,
            duration_minutes,
            instructions: typeof body.instructions === 'string' ? body.instructions : '',
            sections,
            is_published: wantPublish,
          })
        : cbtStore.createAdminExam({
            category_id,
            exam_name,
            duration_minutes,
            instructions: typeof body.instructions === 'string' ? body.instructions : '',
            sections,
            is_published: wantPublish,
          });

      const marks = Number(body.default_marks ?? 1) || 1;
      const negMarks = Number(body.negative_marks ?? 0.25);

      const finalExam =
        question_ids.length > 0
          ? isSupabaseConfigured()
            ? await supabaseStore.updateAdminExamAndQuestions(created.exam_id, {
                question_ids,
                marks,
                negative_marks: Number.isFinite(negMarks) && negMarks >= 0 ? negMarks : 0.25,
              })
            : cbtStore.updateAdminExamAndQuestions(created.exam_id, {
                question_ids,
                marks,
                negative_marks: Number.isFinite(negMarks) && negMarks >= 0 ? negMarks : 0.25,
              })
          : created;

      const meta = adminPhase3Store.upsertTestMeta(
        finalExam.exam_id,
        {
          status: wantPublish ? 'published' : 'draft',
          language: typeof body.language === 'string' ? body.language : 'English',
          default_marks: marks,
          negative_marks: Number.isFinite(negMarks) && negMarks >= 0 ? negMarks : 0.25,
          unanswered_score: Number(body.unanswered_score ?? 0) || 0,
          start_time: typeof body.start_time === 'string' && body.start_time ? body.start_time : null,
          end_time: typeof body.end_time === 'string' && body.end_time ? body.end_time : null,
          attempt_limit: body.attempt_limit ? Number(body.attempt_limit) : null,
          review_policy:
            body.review_policy === 'after_window' || body.review_policy === 'never'
              ? body.review_policy
              : 'after_submit',
          randomize_questions: Boolean(body.randomize_questions),
          randomize_options: Boolean(body.randomize_options),
        },
        {
          hasExistingAttempts: false,
          created_by: req.user!.email,
          question_ids,
          total_marks: finalExam.total_marks,
          duration_minutes: finalExam.duration_minutes,
          status: wantPublish ? 'published' : 'draft',
        }
      );

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: wantPublish ? 'test.create_and_publish' : 'test.create_draft',
        resource_type: 'exam',
        resource_id: finalExam.exam_id,
        metadata: { exam_name: finalExam.exam_name, question_count: question_ids.length, version: meta.version },
      });

      res.status(201).json({ test: { ...finalExam, meta, question_ids, attempt_count: 0 } });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create test series.' });
    }
  });

  app.patch('/api/admin/test-series/:examId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const examId = String(req.params.examId);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const attemptCount = isSupabaseConfigured()
        ? await supabaseStore.getExamAttemptCount(examId)
        : cbtStore.getExamAttemptCount(examId);
      const currentQIds = isSupabaseConfigured()
        ? await supabaseStore.getExamMappedQuestionIds(examId)
        : cbtStore.getExamMappedQuestionIds(examId);

      const nextQIds = Array.isArray(body.question_ids) ? body.question_ids.map(String) : currentQIds;
      const nextStatus: 'draft' | 'published' | 'archived' | undefined =
        body.status === 'draft' || body.status === 'published' || body.status === 'archived'
          ? body.status
          : undefined;

      if (nextStatus === 'published' && nextQIds.length === 0) {
        res.status(400).json({ error: 'Publish validation failed: select at least 1 approved question.' });
        return;
      }

      const marks = body.default_marks !== undefined ? Number(body.default_marks) : undefined;
      const negMarks = body.negative_marks !== undefined ? Number(body.negative_marks) : undefined;

      const updatedExam = isSupabaseConfigured()
        ? await supabaseStore.updateAdminExamAndQuestions(examId, {
            exam_name: typeof body.exam_name === 'string' ? body.exam_name : undefined,
            category_id: typeof body.category_id === 'string' ? body.category_id : undefined,
            duration_minutes: body.duration_minutes !== undefined ? Number(body.duration_minutes) : undefined,
            instructions: typeof body.instructions === 'string' ? body.instructions : undefined,
            is_published: nextStatus ? nextStatus === 'published' : undefined,
            question_ids: Array.isArray(body.question_ids) ? nextQIds : undefined,
            marks,
            negative_marks: negMarks,
          })
        : cbtStore.updateAdminExamAndQuestions(examId, {
            exam_name: typeof body.exam_name === 'string' ? body.exam_name : undefined,
            category_id: typeof body.category_id === 'string' ? body.category_id : undefined,
            duration_minutes: body.duration_minutes !== undefined ? Number(body.duration_minutes) : undefined,
            instructions: typeof body.instructions === 'string' ? body.instructions : undefined,
            is_published: nextStatus ? nextStatus === 'published' : undefined,
            question_ids: Array.isArray(body.question_ids) ? nextQIds : undefined,
            marks,
            negative_marks: negMarks,
          });

      const meta = adminPhase3Store.upsertTestMeta(
        examId,
        {
          status: nextStatus ?? (updatedExam.is_published ? 'published' : 'draft'),
          language: typeof body.language === 'string' ? body.language : undefined,
          default_marks: marks,
          negative_marks: negMarks,
          unanswered_score: body.unanswered_score !== undefined ? Number(body.unanswered_score) : undefined,
          start_time: body.start_time !== undefined ? (String(body.start_time || '') || null) : undefined,
          end_time: body.end_time !== undefined ? (String(body.end_time || '') || null) : undefined,
          attempt_limit: body.attempt_limit !== undefined ? (body.attempt_limit ? Number(body.attempt_limit) : null) : undefined,
          review_policy:
            body.review_policy === 'after_submit' || body.review_policy === 'after_window' || body.review_policy === 'never'
              ? body.review_policy
              : undefined,
          randomize_questions: body.randomize_questions !== undefined ? Boolean(body.randomize_questions) : undefined,
          randomize_options: body.randomize_options !== undefined ? Boolean(body.randomize_options) : undefined,
        },
        nextStatus === 'published' || Array.isArray(body.question_ids)
          ? {
              hasExistingAttempts: attemptCount > 0,
              created_by: req.user!.email,
              question_ids: nextQIds,
              total_marks: updatedExam.total_marks,
              duration_minutes: updatedExam.duration_minutes,
              status: nextStatus ?? (updatedExam.is_published ? 'published' : 'draft'),
            }
          : undefined
      );

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: nextStatus ? `test.${nextStatus}` : 'test.update',
        resource_type: 'exam',
        resource_id: examId,
        metadata: { version: meta.version, question_count: nextQIds.length, existing_attempts: attemptCount },
      });

      res.json({ test: { ...updatedExam, meta, question_ids: nextQIds, attempt_count: attemptCount } });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update test series.' });
    }
  });

  // Safe Student Preview — strictly strips answer keys & explanations
  app.get('/api/admin/test-series/:examId/preview', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const examId = String(req.params.examId);
      const exams = isSupabaseConfigured() ? await supabaseStore.listExams(true) : cbtStore.listExams(true);
      const exam = exams.find((e) => e.exam_id === examId);
      if (!exam) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }
      const qIds = isSupabaseConfigured()
        ? await supabaseStore.getExamMappedQuestionIds(examId)
        : cbtStore.getExamMappedQuestionIds(examId);
      const allQuestions = await listLiveQuestions();
      const qMap = new Map(allQuestions.map((q) => [q.question_id, q]));

      const previewQuestions = qIds
        .map((id, idx) => {
          const q = qMap.get(id);
          if (!q) return null;
          return {
            question_number: idx + 1,
            question_id: q.question_id,
            question_text: q.question_text,
            question_type: q.question_type,
            image_url: q.image_url,
            topic: q.topic,
            difficulty: q.difficulty,
            options: q.options.map((o) => ({ option_id: o.option_id, option_text: o.option_text })),
          };
        })
        .filter(Boolean);

      res.json({ exam, questions: previewQuestions });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to build student preview.' });
    }
  });

  // ---- 7. Student Management ----
  app.get('/api/admin/students', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const { profiles, attempts } = isSupabaseConfigured()
        ? await supabaseStore.listAllProfilesAndAttempts()
        : cbtStore.listAllProfilesAndAttempts();

      const students: AdminStudentRecord[] = profiles.map((p) => {
        const userAttempts = attempts.filter((a) => a.user_id === p.user_id);
        const submitted = userAttempts.filter((a) => a.status === 'submitted');
        const avgPct =
          submitted.length > 0
            ? Math.round(
                submitted.reduce((sum, a) => {
                  const pct = a.total_marks > 0 ? ((a.score ?? 0) / a.total_marks) * 100 : 0;
                  return sum + Math.max(0, Math.min(100, pct));
                }, 0) / submitted.length
              )
            : 0;
        const meta = adminPhase3Store.getStudentMeta(p.user_id);
        const lastActivity = userAttempts[0]?.submitted_at ?? userAttempts[0]?.started_at ?? null;

        return {
          user_id: p.user_id,
          full_name: p.full_name,
          email: p.email,
          role: p.role,
          admin_tier: p.role === 'admin' ? adminPhase3Store.getAdminTier(p.user_id) : undefined,
          created_at: p.created_at,
          account_status: meta.status,
          support_notes: meta.support_notes,
          attempt_count: userAttempts.length,
          submitted_count: submitted.length,
          avg_score_pct: avgPct,
          last_activity: lastActivity,
        };
      });

      res.json({ students });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load students.' });
    }
  });

  app.get('/api/admin/students/:studentId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const studentId = String(req.params.studentId);
      const { profiles, attempts } = isSupabaseConfigured()
        ? await supabaseStore.listAllProfilesAndAttempts()
        : cbtStore.listAllProfilesAndAttempts();
      const profile = profiles.find((p) => p.user_id === studentId);
      if (!profile) {
        res.status(404).json({ error: 'Student account not found.' });
        return;
      }
      const userAttempts = attempts.filter((a) => a.user_id === studentId);
      const meta = adminPhase3Store.getStudentMeta(studentId);
      res.json({
        profile,
        meta,
        attempts: userAttempts,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load student details.' });
    }
  });

  app.patch('/api/admin/students/:studentId', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    try {
      const studentId = String(req.params.studentId);
      const { status, support_notes, admin_tier } = req.body ?? {};

      if (admin_tier === 'super_admin' || admin_tier === 'admin') {
        const actorTier = adminPhase3Store.getAdminTier(req.user!.user_id);
        if (actorTier !== 'super_admin') {
          res.status(403).json({ error: 'Only Super Admins can change admin permission tiers.' });
          return;
        }
        adminPhase3Store.setAdminTier(studentId, admin_tier as AdminPermissionRole);
        adminPhase3Store.logAudit({
          actor_id: req.user!.user_id,
          actor_name: req.user!.full_name,
          actor_email: req.user!.email,
          action: 'role.update_tier',
          resource_type: 'profile',
          resource_id: studentId,
          metadata: { admin_tier },
        });
      }

      const meta = adminPhase3Store.updateStudentMeta(studentId, {
        status: status === 'active' || status === 'suspended' ? status : undefined,
        support_notes: typeof support_notes === 'string' ? support_notes.slice(0, 1000) : undefined,
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: status ? `student.${status}` : 'student.update_notes',
        resource_type: 'profile',
        resource_id: studentId,
        metadata: { status: meta.status },
      });

      res.json({ meta });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update student record.' });
    }
  });

  // ---- 8. Reports, Settings & Audit Log ----
  app.get('/api/admin/reports', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const [questionsRaw, exams, profilesAndAttempts] = await Promise.all([
        listLiveQuestions(),
        isSupabaseConfigured() ? supabaseStore.listExams(true) : Promise.resolve(cbtStore.listExams(true)),
        isSupabaseConfigured()
          ? supabaseStore.listAllProfilesAndAttempts()
          : Promise.resolve(cbtStore.listAllProfilesAndAttempts()),
      ]);

      const enriched = questionsRaw.map(enrichQuestion);
      const byTopic: Record<string, number> = {};
      const byDifficulty: Record<string, number> = { Easy: 0, Medium: 0, Hard: 0 };
      const byStatus: Record<string, number> = { draft: 0, pending_review: 0, approved: 0, archived: 0 };

      for (const q of enriched) {
        byTopic[q.topic] = (byTopic[q.topic] ?? 0) + 1;
        byDifficulty[q.difficulty] = (byDifficulty[q.difficulty] ?? 0) + 1;
        byStatus[q.status] = (byStatus[q.status] ?? 0) + 1;
      }

      const attempts = profilesAndAttempts.attempts;
      const submittedAttempts = attempts.filter((a) => a.status === 'submitted').length;
      const importJobs = adminPhase3Store.listImportJobs();
      const aiUsage = adminPhase3Store.listAiUsageLogs(60);

      res.json({
        questions: { total: enriched.length, by_topic: byTopic, by_difficulty: byDifficulty, by_status: byStatus },
        tests: {
          total: exams.length,
          published: exams.filter((e) => e.is_published).length,
          draft: exams.filter((e) => !e.is_published).length,
        },
        students: {
          total: profilesAndAttempts.profiles.filter((p) => p.role === 'student').length,
          total_attempts: attempts.length,
          submitted_attempts: submittedAttempts,
          completion_rate: attempts.length > 0 ? Math.round((submittedAttempts / attempts.length) * 100) : 0,
        },
        imports: {
          total_jobs: importJobs.length,
          completed: importJobs.filter((j) => j.status === 'completed').length,
          needs_review: importJobs.filter((j) => j.status === 'needs_review').length,
          failed: importJobs.filter((j) => j.status === 'failed').length,
        },
        ai_usage: {
          total_calls: aiUsage.length,
          success: aiUsage.filter((u) => u.status === 'success').length,
          errors: aiUsage.filter((u) => u.status === 'error').length,
          fallbacks: aiUsage.filter((u) => u.status === 'fallback').length,
          recent_logs: aiUsage.slice(0, 25),
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to generate reports.' });
    }
  });

  app.get('/api/admin/settings', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.json({
      settings: adminPhase3Store.getSettings(),
      provider_status: getAiProviderStatus(),
      admin_tier: adminPhase3Store.getAdminTier(req.user!.user_id),
    });
  });

  app.patch('/api/admin/settings', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    try {
      const actorTier = adminPhase3Store.getAdminTier(req.user!.user_id);
      if (actorTier !== 'super_admin') {
        res.status(403).json({ error: 'Only Super Admins can modify platform and AI security settings.' });
        return;
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      const updated = adminPhase3Store.updateSettings(
        {
          platform_name: typeof body.platform_name === 'string' && body.platform_name.trim() ? body.platform_name.trim() : undefined,
          default_language: typeof body.default_language === 'string' ? body.default_language.trim() : undefined,
          default_marks: body.default_marks !== undefined ? Math.max(0.5, Number(body.default_marks) || 1) : undefined,
          default_negative_marks:
            body.default_negative_marks !== undefined ? Math.max(0, Number(body.default_negative_marks) || 0) : undefined,
          default_instructions: typeof body.default_instructions === 'string' ? body.default_instructions : undefined,
          default_review_policy:
            body.default_review_policy === 'after_submit' ||
            body.default_review_policy === 'after_window' ||
            body.default_review_policy === 'never'
              ? body.default_review_policy
              : undefined,
          ai_explanation_enabled: body.ai_explanation_enabled !== undefined ? Boolean(body.ai_explanation_enabled) : undefined,
          ai_pdf_import_enabled: body.ai_pdf_import_enabled !== undefined ? Boolean(body.ai_pdf_import_enabled) : undefined,
          ai_mcq_generator_enabled:
            body.ai_mcq_generator_enabled !== undefined ? Boolean(body.ai_mcq_generator_enabled) : undefined,
          ai_mcq_provider: body.ai_mcq_provider === 'google' || body.ai_mcq_provider === 'nvidia' ? body.ai_mcq_provider : undefined,
          nvidia_nim_model: typeof body.nvidia_nim_model === 'string' && body.nvidia_nim_model.trim() ? body.nvidia_nim_model.trim() : undefined,
          ai_rate_limit_per_hour:
            body.ai_rate_limit_per_hour !== undefined
              ? Math.max(5, Math.min(200, Number(body.ai_rate_limit_per_hour) || 40))
              : undefined,
        },
        req.user!.email
      );

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'settings.update',
        resource_type: 'platform_settings',
        resource_id: 'global',
        metadata: {
          ai_mcq_provider: updated.ai_mcq_provider,
          ai_explanation_enabled: updated.ai_explanation_enabled,
          ai_pdf_import_enabled: updated.ai_pdf_import_enabled,
        },
      });

      res.json({ settings: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save settings.' });
    }
  });

  app.get('/api/admin/audit-log', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const logs = adminPhase3Store.listAuditLogs({
      action: typeof req.query.action === 'string' ? req.query.action : undefined,
      resource_type: typeof req.query.resource_type === 'string' ? req.query.resource_type : undefined,
      limit: Number(req.query.limit ?? 100) || 100,
    });
    res.json({ logs });
  });

  // ---- 9. Safe Student Answer Explanations (Section 10 — Google Gemini) ----
  app.post('/api/ai/explanation', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { attempt_id, question_id } = req.body ?? {};
    if (typeof attempt_id !== 'string' || typeof question_id !== 'string') {
      res.status(400).json({ error: 'attempt_id and question_id are required.' });
      return;
    }

    try {
      // 1. Server verifies attempt ownership & submitted status (NEVER allows live-test answer leaks!)
      const review = isSupabaseConfigured()
        ? await supabaseStore.getAttemptReview(attempt_id, req.user!.user_id, req.user!.role === 'admin')
        : cbtStore.getAttemptReview(attempt_id, req.user!.user_id, req.user!.role === 'admin');

      const question = review.questions.find((q) => q.question_id === question_id);
      if (!question) {
        res.status(404).json({ error: 'Question not found in this completed examination.' });
        return;
      }

      const settings = adminPhase3Store.getSettings();
      const storedFallback = question.explanation || 'No explanation stored for this question.';

      if (!settings.ai_explanation_enabled) {
        res.json({ explanation: storedFallback, source: 'stored', cached: false });
        return;
      }

      // 2. Check cached Gemini explanation
      const cached = adminPhase3Store.getCachedExplanation(question_id);
      if (cached) {
        res.json({ explanation: cached.explanation, source: 'gemini', model: cached.model, cached: true });
        return;
      }

      // 3. Call Google Gemini strictly on server with verified Supabase answer key
      assertAiRateLimit(`explain:${req.user!.user_id}`, settings.ai_rate_limit_per_hour);
      const correctOpt = question.options.find((o) => o.option_id === question.correct_option_id);
      const selectedOpt = question.options.find((o) => o.option_id === question.selected_option_id);

      try {
        const result = await generateStudentExplanationWithGemini({
          question_text: question.question_text,
          options: question.options.map((o) => o.option_text),
          correct_option_text: correctOpt?.option_text ?? 'Verified option',
          selected_option_text: selectedOpt?.option_text ?? null,
          stored_explanation: storedFallback,
          topic: question.topic,
          model: settings.gemini_model,
        });

        adminPhase3Store.setCachedExplanation(question_id, {
          explanation: result.explanation,
          provider: 'google',
          model: result.model,
        });
        adminPhase3Store.logAiUsage({
          provider: 'google',
          model: result.model,
          feature: 'student_explanation',
          status: 'success',
          actor_email: req.user!.email,
          tokens_estimate: result.tokens_estimate,
          error_message: null,
        });

        res.json({ explanation: result.explanation, source: 'gemini', model: result.model, cached: false });
      } catch (aiErr) {
        // Safe graceful fallback to stored explanation per Blueprint Section 10
        adminPhase3Store.logAiUsage({
          provider: 'google',
          model: settings.gemini_model,
          feature: 'student_explanation',
          status: 'fallback',
          actor_email: req.user!.email,
          tokens_estimate: null,
          error_message: aiErr instanceof Error ? aiErr.message : 'Gemini unavailable',
        });
        res.json({
          explanation: storedFallback,
          source: 'fallback',
          cached: false,
          note: 'Showing verified reference explanation while AI tutor is unavailable.',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch explanation.';
      res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ error: msg });
    }
  });
}
