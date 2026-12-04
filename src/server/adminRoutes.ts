import type { Express, NextFunction, Request, Response } from 'express';
import { adminPhase3Store } from './adminPhase3Store.ts';
import { invalidateCatalogCaches } from './cache.ts';
import { normalizeJsonImportPayload } from './jsonImport.ts';
import { cbtStore } from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';
import type {
  AdminDashboardSummary,
  AdminPermissionRole,
  AdminStudentRecord,
  EnrichedAdminQuestion,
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

function normalizeStudentIdentityKey(profile: { user_id: string; email?: string | null }): string {
  const cleanEmail = (profile.email || '').trim().toLowerCase();
  return cleanEmail || `id:${profile.user_id}`;
}

function buildDeduplicatedStudentStats<
  TAttempt extends {
    user_id: string;
    status: string;
    score: number | null;
    total_marks: number;
    started_at: string;
    submitted_at: string | null;
  }
>(profiles: Profile[], attempts: TAttempt[]) {
  const grouped = new Map<
    string,
    {
      canonical: Profile;
      userIds: Set<string>;
      earliestCreatedAt: string;
    }
  >();

  for (const p of profiles) {
    const emailKey = normalizeStudentIdentityKey(p);
    const groupKey = `${p.role}:${emailKey}`;
    const existing = grouped.get(groupKey);
    if (!existing) {
      grouped.set(groupKey, {
        canonical: p,
        userIds: new Set([p.user_id]),
        earliestCreatedAt: p.created_at,
      });
    } else {
      existing.userIds.add(p.user_id);
      if (p.created_at && existing.earliestCreatedAt && p.created_at < existing.earliestCreatedAt) {
        existing.earliestCreatedAt = p.created_at;
      }
      if ((!existing.canonical.full_name || existing.canonical.full_name === 'Student') && p.full_name) {
        existing.canonical = { ...existing.canonical, full_name: p.full_name };
      }
    }
  }

  const userIdToStudentKey = new Map<string, string>();
  let uniqueRegisteredStudents = 0;

  for (const entry of grouped.values()) {
    if (entry.canonical.role === 'student') {
      uniqueRegisteredStudents += 1;
      const identityKey = normalizeStudentIdentityKey(entry.canonical);
      for (const uid of entry.userIds) {
        userIdToStudentKey.set(uid, identityKey);
      }
    }
  }

  const attemptedStudentKeys = new Set<string>();
  for (const att of attempts) {
    const mapped = userIdToStudentKey.get(att.user_id);
    if (mapped) {
      attemptedStudentKeys.add(mapped);
    } else {
      const prof = profiles.find((p) => p.user_id === att.user_id);
      if (!prof || prof.role === 'student') {
        attemptedStudentKeys.add(prof ? normalizeStudentIdentityKey(prof) : `id:${att.user_id}`);
      }
    }
  }

  const records: AdminStudentRecord[] = [];
  for (const entry of grouped.values()) {
    const p = entry.canonical;
    const userAttempts = attempts
      .filter((a) => entry.userIds.has(a.user_id))
      .sort((a, b) => (b.started_at || '').localeCompare(a.started_at || ''));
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

    records.push({
      user_id: p.user_id,
      full_name: p.full_name,
      email: p.email,
      role: p.role,
      admin_tier: p.role === 'admin' ? adminPhase3Store.getAdminTier(p.user_id) : undefined,
      created_at: entry.earliestCreatedAt,
      account_status: meta.status,
      support_notes: meta.support_notes,
      attempt_count: userAttempts.length,
      submitted_count: submitted.length,
      avg_score_pct: avgPct,
      last_activity: lastActivity,
    });
  }

  records.sort((a, b) => {
    const aKey = a.last_activity ?? a.created_at;
    const bKey = b.last_activity ?? b.created_at;
    return (bKey || '').localeCompare(aKey || '');
  });

  return {
    records,
    uniqueRegisteredStudents,
    uniqueAttemptedStudents: attemptedStudentKeys.size,
  };
}

export function registerAdminPhase3Routes(app: Express, requireAdmin: AuthMiddleware): void {
  // ---- 1. Admin Dashboard Summary ----
  app.get('/api/admin/dashboard', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const [questionsRaw, exams, profilesAndAttempts] = await Promise.all([
        listLiveQuestions(),
        isSupabaseConfigured() ? supabaseStore.listExams(true) : Promise.resolve(cbtStore.listExams(true)),
        isSupabaseConfigured()
          ? supabaseStore.listAllProfilesAndAttempts()
          : Promise.resolve(cbtStore.listAllProfilesAndAttempts()),
      ]);

      const enriched = questionsRaw.map(enrichQuestion);
      const activeQuestions = enriched.filter((q) => q.status === 'approved' && q.is_active).length;
      const draftOrPending = enriched.filter((q) => q.status === 'draft' || q.status === 'pending_review').length;
      const missingExplanations = enriched.filter((q) => q.missing_explanation).length;
      const pendingReview = enriched.filter((q) => q.status === 'pending_review').length;
      const publishedTests = exams.filter((e) => e.is_published).length;
      const studentStats = buildDeduplicatedStudentStats(
        profilesAndAttempts.profiles,
        profilesAndAttempts.attempts
      );

      const profileById = new Map<string, Profile>();
      for (const p of profilesAndAttempts.profiles) {
        profileById.set(p.user_id, p);
      }

      const recentAttempts = profilesAndAttempts.attempts.slice(0, 8).map((a) => {
        const student = profileById.get(a.user_id);
        return {
          ...a,
          score: a.score !== null ? Number(a.score) : null,
          student_name: student?.full_name ?? 'Unknown Student',
          student_email: student?.email ?? '',
          exam_name: a.exam_name,
          total_marks: a.total_marks,
        };
      });

      const summary: AdminDashboardSummary = {
        totals: {
          active_questions: activeQuestions,
          draft_or_pending_questions: draftOrPending,
          published_tests: publishedTests,
          draft_tests: exams.length - publishedTests,
          registered_students: studentStats.uniqueRegisteredStudents,
          students_attempted: studentStats.uniqueAttemptedStudents,
          total_attempts: profilesAndAttempts.attempts.length,
        },
        content_health: {
          missing_explanations: missingExplanations,
          pending_review: pendingReview,
        },
        recent_imports: adminPhase3Store.listJsonImports().slice(0, 8),
        recent_activity: adminPhase3Store.listAuditLogs({ limit: 8 }),
        recent_attempts: recentAttempts,
        supabase_connected: isSupabaseConfigured(),
      };

      const adminTier = adminPhase3Store.getAdminTier(req.user!.user_id);
      res.json({ summary, admin_tier: adminTier });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load admin dashboard.' });
    }
  });

  // ---- 2. Subjects & Topics Metadata ----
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

  // ---- 3. Question Bank ----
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

      invalidateCatalogCaches();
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

      invalidateCatalogCaches();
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

      invalidateCatalogCaches();
      const refreshed = (await listLiveQuestions()).find((q) => q.question_id === created.question_id);
      res.status(201).json({ question: refreshed ? enrichQuestion(refreshed) : enrichQuestion(created) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to duplicate question.' });
    }
  });

  app.delete('/api/admin/questions/:questionId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const questionId = String(req.params.questionId);
      if (isSupabaseConfigured()) {
        await supabaseStore.deleteAdminQuestion(questionId);
      } else {
        cbtStore.deleteAdminQuestion(questionId);
      }
      adminPhase3Store.deleteQuestionMeta(questionId);
      invalidateCatalogCaches();

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'question.delete',
        resource_type: 'question',
        resource_id: questionId,
      });

      res.json({ deleted: true, question_id: questionId });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to delete question.' });
    }
  });

  // ---- 4. Direct JSON Upload (Mock Tests & Question Bank) ----
  app.get('/api/admin/import/history', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ imports: adminPhase3Store.listJsonImports() });
  });

  app.post('/api/admin/import/json', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const categories = isSupabaseConfigured()
        ? await supabaseStore.listCategories()
        : cbtStore.listCategories();
      const defaultCategoryId = categories[0]?.category_id ?? '';
      if (!defaultCategoryId) {
        res.status(400).json({ error: 'No exam categories found. Create or seed a category first.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const fileName =
        typeof body.file_name === 'string' && body.file_name.trim()
          ? body.file_name.trim()
          : 'uploaded-questions.json';

      const normalized = normalizeJsonImportPayload(body, defaultCategoryId);
      if (normalized.questions.length === 0) {
        res.status(400).json({
          error: normalized.errors[0]?.message ?? 'No valid questions found in JSON file.',
          validation_errors: normalized.errors,
        });
        return;
      }

      const result = isSupabaseConfigured()
        ? await supabaseStore.bulkImportJsonPaper({
            exam: normalized.exam
              ? {
                  exam_name: normalized.exam.exam_name,
                  category_id: normalized.exam.category_id,
                  duration_minutes: normalized.exam.duration_minutes,
                  instructions: normalized.exam.instructions,
                  is_published: normalized.exam.is_published,
                }
              : null,
            target_exam_id: normalized.target_exam_id,
            questions: normalized.questions,
          })
        : cbtStore.bulkImportJsonPaper({
            exam: normalized.exam
              ? {
                  exam_name: normalized.exam.exam_name,
                  category_id: normalized.exam.category_id,
                  duration_minutes: normalized.exam.duration_minutes,
                  instructions: normalized.exam.instructions,
                  is_published: normalized.exam.is_published,
                }
              : null,
            target_exam_id: normalized.target_exam_id,
            questions: normalized.questions,
          });

      const defaultLang = normalized.exam?.language ?? 'English & Hindi';
      result.created_question_ids.forEach((qId, idx) => {
        const qItem = normalized.questions[idx];
        adminPhase3Store.setQuestionSourceAndStatus(
          qId,
          'json',
          qItem?.is_active ? 'approved' : 'draft',
          {
            marks: qItem?.marks ?? 1,
            negative_marks: qItem?.negative_marks ?? 0.25,
            language: defaultLang,
            updated_by: req.user!.email,
          }
        );
      });

      if (result.exam) {
        adminPhase3Store.upsertTestMeta(
          result.exam.exam_id,
          {
            status: result.exam.is_published ? 'published' : 'draft',
            language: normalized.exam?.language ?? 'English & Hindi',
            default_marks: normalized.exam?.default_marks ?? 1,
            negative_marks: normalized.exam?.negative_marks ?? 0.25,
          },
          {
            hasExistingAttempts: false,
            created_by: req.user!.email,
            question_ids: result.created_question_ids,
            total_marks: result.exam.total_marks,
            duration_minutes: result.exam.duration_minutes,
            status: result.exam.is_published ? 'published' : 'draft',
          }
        );
      }

      const historyItem = adminPhase3Store.recordJsonImport({
        file_name: fileName,
        mode: normalized.mode,
        exam_id: result.exam?.exam_id ?? null,
        exam_name: result.exam?.exam_name ?? null,
        imported_count: result.imported_count,
        skipped_count: normalized.errors.length,
        published: result.exam ? result.exam.is_published : normalized.questions.some((q) => q.is_active),
        imported_by: req.user!.email,
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'import.json',
        resource_type: result.exam ? 'exam' : 'question',
        resource_id: result.exam?.exam_id ?? 'bank',
        metadata: {
          file_name: fileName,
          mode: normalized.mode,
          imported_count: result.imported_count,
          skipped_count: normalized.errors.length,
        },
      });

      invalidateCatalogCaches(result.exam?.exam_id ?? undefined);
      res.status(201).json({
        exam: result.exam,
        imported_count: result.imported_count,
        skipped_count: normalized.errors.length,
        validation_errors: normalized.errors,
        created_question_ids: result.created_question_ids,
        history_item: historyItem,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to import JSON file.' });
    }
  });

  // ---- 5. Test Series Builder & Delete ----
  app.get('/api/admin/test-series', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const [exams, attemptCountsByExam] = await Promise.all([
        isSupabaseConfigured() ? supabaseStore.listExams(true) : Promise.resolve(cbtStore.listExams(true)),
        isSupabaseConfigured() ? supabaseStore.getAllExamAttemptCounts() : Promise.resolve<Record<string, number>>({}),
      ]);
      const enriched = await Promise.all(
        exams.map(async (exam) => {
          const question_ids = isSupabaseConfigured()
            ? await supabaseStore.getExamMappedQuestionIds(exam.exam_id)
            : cbtStore.getExamMappedQuestionIds(exam.exam_id);
          const attempt_count = isSupabaseConfigured()
            ? (attemptCountsByExam[exam.exam_id] ?? 0)
            : cbtStore.getExamAttemptCount(exam.exam_id);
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

      const isPaidProvided = typeof body.is_paid === 'boolean';
      const isPaid = isPaidProvided ? Boolean(body.is_paid) : false;
      const priceInr = isPaid ? Math.max(1, Math.round(Number(body.price_inr ?? 1) || 1)) : 0;
      const mrpInr = isPaid ? Math.max(priceInr, Math.round(Number(body.mrp_inr ?? 99) || 99)) : 0;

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
          is_paid: isPaid,
          is_free_mock: !isPaid,
          price_inr: priceInr,
          mrp_inr: mrpInr,
          included_in_pass: body.included_in_pass !== undefined ? Boolean(body.included_in_pass) : isPaid,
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

      invalidateCatalogCaches(finalExam.exam_id);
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

      const currentMeta = adminPhase3Store.getTestMeta(examId, updatedExam.is_published);
      const nextIsPaid =
        typeof body.is_paid === 'boolean' ? body.is_paid : Boolean(currentMeta.is_paid);
      const nextPriceInr = nextIsPaid
        ? Math.max(1, Math.round(Number(body.price_inr ?? currentMeta.price_inr ?? 1) || 1))
        : 0;
      const nextMrpInr = nextIsPaid
        ? Math.max(nextPriceInr, Math.round(Number(body.mrp_inr ?? currentMeta.mrp_inr ?? 99) || 99))
        : 0;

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
          is_paid: typeof body.is_paid === 'boolean' ? nextIsPaid : undefined,
          is_free_mock: typeof body.is_paid === 'boolean' ? !nextIsPaid : undefined,
          price_inr:
            typeof body.is_paid === 'boolean' || body.price_inr !== undefined
              ? nextPriceInr
              : undefined,
          mrp_inr:
            typeof body.is_paid === 'boolean' || body.mrp_inr !== undefined
              ? nextMrpInr
              : undefined,
          included_in_pass:
            body.included_in_pass !== undefined ? Boolean(body.included_in_pass) : undefined,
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

      invalidateCatalogCaches(examId);
      res.json({ test: { ...updatedExam, meta, question_ids: nextQIds, attempt_count: attemptCount } });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update test series.' });
    }
  });

  app.delete('/api/admin/test-series/:examId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const examId = String(req.params.examId);
      if (isSupabaseConfigured()) {
        await supabaseStore.deleteAdminExam(examId);
      } else {
        cbtStore.deleteAdminExam(examId);
      }
      adminPhase3Store.deleteTestMeta(examId);
      invalidateCatalogCaches(examId);

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'test.delete',
        resource_type: 'exam',
        resource_id: examId,
      });

      res.json({ deleted: true, exam_id: examId });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to delete test series.' });
    }
  });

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

  // ---- 6. Student Management ----
  app.get('/api/admin/students', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const { profiles, attempts } = isSupabaseConfigured()
        ? await supabaseStore.listAllProfilesAndAttempts()
        : cbtStore.listAllProfilesAndAttempts();

      const { records } = buildDeduplicatedStudentStats(profiles, attempts);
      res.json({ students: records });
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
      const identityKey = normalizeStudentIdentityKey(profile);
      const matchingIds = new Set(
        profiles
          .filter((p) => p.role === profile.role && normalizeStudentIdentityKey(p) === identityKey)
          .map((p) => p.user_id)
      );
      matchingIds.add(studentId);
      const userAttempts = attempts.filter((a) => matchingIds.has(a.user_id));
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

  app.get('/api/admin/audit-log', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const logs = adminPhase3Store.listAuditLogs({
      action: typeof req.query.action === 'string' ? req.query.action : undefined,
      resource_type: typeof req.query.resource_type === 'string' ? req.query.resource_type : undefined,
      limit: Number(req.query.limit ?? 100) || 100,
    });
    res.json({ logs });
  });
}
