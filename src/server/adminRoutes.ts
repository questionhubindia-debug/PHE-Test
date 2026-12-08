import type { Express, NextFunction, Request, Response } from 'express';
import { adminPhase3Store } from './adminPhase3Store.ts';
import { getOrSetCached, invalidateCatalogCaches } from './cache.ts';
import { dailyChallengeStore, getIstDateAndWeekInfo } from './dailyChallengeStore.ts';
import { fetchGa4AnalyticsOverview, sanitizePropertyId } from './ga4Analytics.ts';
import { feedbackStore } from './feedbackStore.ts';
import { normalizeJsonImportPayload } from './jsonImport.ts';
import { premiumStore } from './premiumStore.ts';
import { referralStore } from './referralStore.ts';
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

  const marks = body.marks !== undefined ? Number(body.marks) : 3;
  const negative_marks = body.negative_marks !== undefined ? Number(body.negative_marks) : 1;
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
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        referralStore.ensureHydrated(),
        dailyChallengeStore.ensureHydrated(),
        feedbackStore.ensureHydrated(),
      ]);

      const summary = await getOrSetCached<AdminDashboardSummary>(
        'admin:dashboard_summary',
        30_000,
        async () => {
          const [questionSummaryRows, exams, profilesAndAttempts] = await Promise.all([
            isSupabaseConfigured()
              ? supabaseStore.getAdminQuestionSummaryRows()
              : Promise.resolve(
                  cbtStore.listAdminQuestions().map((q) => ({
                    question_id: q.question_id,
                    is_active: q.is_active,
                    explanation: q.answer_key.explanation ?? '',
                  }))
                ),
            isSupabaseConfigured() ? supabaseStore.listExams(true) : Promise.resolve(cbtStore.listExams(true)),
            isSupabaseConfigured()
              ? supabaseStore.listAllProfilesAndAttempts()
              : Promise.resolve(cbtStore.listAllProfilesAndAttempts()),
          ]);

          let activeQuestions = 0;
          let draftOrPending = 0;
          let pendingReview = 0;
          let missingExplanations = 0;

          for (const q of questionSummaryRows) {
            const meta = adminPhase3Store.getQuestionMeta(q.question_id, q.is_active);
            const effStatus = !q.is_active && meta.status === 'approved' ? 'archived' : meta.status;
            if (effStatus === 'approved' && q.is_active) activeQuestions += 1;
            if (effStatus === 'draft' || effStatus === 'pending_review') draftOrPending += 1;
            if (effStatus === 'pending_review') pendingReview += 1;
            if ((q.explanation || '').trim().length < 10) missingExplanations += 1;
          }

          const publishedExams = exams.filter((e) => e.is_published);
          const publishedTests = publishedExams.length;
          let freeTests = 0;
          let paidTests = 0;
          for (const ex of publishedExams) {
            const meta = adminPhase3Store.getTestMeta(ex.exam_id, ex.is_published);
            if (meta.is_paid) paidTests += 1;
            else freeTests += 1;
          }
          const studentStats = buildDeduplicatedStudentStats(
            profilesAndAttempts.profiles,
            profilesAndAttempts.attempts
          );
          const istInfo = getIstDateAndWeekInfo();
          const dailySummary = dailyChallengeStore.getAdminDailySummary(istInfo.date_ist, istInfo.week_key);
          const referralQuick = referralStore.getQuickSummary();
          const referralConfig = referralStore.getConfig();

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

          return {
            totals: {
              active_questions: activeQuestions,
              draft_or_pending_questions: draftOrPending,
              published_tests: publishedTests,
              draft_tests: exams.length - publishedTests,
              free_tests: freeTests,
              paid_tests: paidTests,
              registered_students: studentStats.uniqueRegisteredStudents,
              students_attempted: studentStats.uniqueAttemptedStudents,
              total_attempts: profilesAndAttempts.attempts.length,
            },
            content_health: {
              missing_explanations: missingExplanations,
              pending_review: pendingReview,
            },
            daily_challenge: dailySummary,
            referral_stats: {
              is_enabled: referralConfig.is_enabled,
              ...referralQuick,
            },
            question_feedback: feedbackStore.getQuickSummary(),
            recent_imports: adminPhase3Store.listJsonImports().slice(0, 8),
            recent_activity: adminPhase3Store.listAuditLogs({ limit: 8 }),
            recent_attempts: recentAttempts,
            supabase_connected: isSupabaseConfigured(),
          };
        },
        150_000
      );

      const adminTier = adminPhase3Store.getAdminTier(req.user!.user_id);
      res.json({ summary, admin_tier: adminTier });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load admin dashboard.' });
    }
  });

  // ---- 1b. Exam Categories Management (Full CRUD + Nested Folders + Reorder + Visibility + Live Sync) ----
  app.get('/api/admin/categories', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
      const [rawCategories, exams] = await Promise.all([
        isSupabaseConfigured() ? supabaseStore.listCategories() : Promise.resolve(cbtStore.listCategories()),
        isSupabaseConfigured() ? supabaseStore.listExams(true) : Promise.resolve(cbtStore.listExams(true)),
      ]);
      const categories = adminPhase3Store.enrichCategories(rawCategories);
      const counts = new Map<string, number>();
      for (const ex of exams) {
        counts.set(ex.category_id, (counts.get(ex.category_id) ?? 0) + 1);
      }
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({
        categories: categories.map((c) => {
          const directCount = counts.get(c.category_id) ?? 0;
          const subtreeIds = adminPhase3Store.getCategoryFilterIds(c.category_id, rawCategories);
          let totalCount = 0;
          for (const id of subtreeIds) {
            totalCount += counts.get(id) ?? 0;
          }
          return {
            ...c,
            exam_count: directCount,
            direct_exam_count: directCount,
            total_exam_count: totalCount,
          };
        }),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load exam categories.' });
    }
  });

  app.post('/api/admin/categories', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const category_name = typeof body.category_name === 'string' ? body.category_name.trim() : '';
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      const rawParentId =
        typeof body.parent_category_id === 'string' && body.parent_category_id.trim()
          ? body.parent_category_id.trim()
          : null;
      const displayOrder =
        typeof body.display_order === 'number' && Number.isFinite(body.display_order)
          ? Math.max(0, Math.round(body.display_order))
          : undefined;
      const isVisible = typeof body.is_visible === 'boolean' ? body.is_visible : true;

      if (category_name.length < 2 || category_name.length > 120) {
        res.status(400).json({ error: 'Category name must be between 2 and 120 characters.' });
        return;
      }

      const rawCats = isSupabaseConfigured()
        ? await supabaseStore.listCategories()
        : cbtStore.listCategories();
      const existingCats = adminPhase3Store.enrichCategories(rawCats);
      if (rawParentId) {
        const parentCat = existingCats.find((c) => c.category_id === rawParentId);
        if (!parentCat) {
          res.status(400).json({ error: 'Selected parent folder does not exist.' });
          return;
        }
        const parentDepth = adminPhase3Store.getCategoryDepth(rawParentId, rawCats);
        if (parentDepth >= 2) {
          res.status(400).json({ error: 'Folders can be nested up to 3 levels deep.' });
          return;
        }
      }

      const created = isSupabaseConfigured()
        ? await supabaseStore.createCategory(category_name, description)
        : cbtStore.createCategory(category_name, description);

      const siblingCount = existingCats.filter(
        (c) => (c.parent_category_id ?? null) === rawParentId
      ).length;
      const meta = adminPhase3Store.setCategoryMeta(created.category_id, {
        parent_category_id: rawParentId,
        display_order: displayOrder ?? siblingCount + 1,
        is_visible: isVisible,
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'category.create',
        resource_type: 'category',
        resource_id: created.category_id,
        metadata: {
          category_name: created.category_name,
          parent_category_id: meta.parent_category_id,
          is_visible: meta.is_visible !== false,
        },
      });
      await adminPhase3Store.flushRemoteConfig();
      invalidateCatalogCaches();
      res.status(201).json({
        category: {
          ...created,
          parent_category_id: meta.parent_category_id,
          display_order: meta.display_order,
          is_visible: meta.is_visible !== false,
          exam_count: 0,
          direct_exam_count: 0,
          total_exam_count: 0,
        },
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create category.' });
    }
  });

  app.post('/api/admin/categories/reorder', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const categoryId = typeof body.category_id === 'string' ? body.category_id.trim() : '';
      const direction = body.direction === 'up' || body.direction === 'down' ? body.direction : null;
      if (!categoryId || !direction) {
        res.status(400).json({ error: 'Provide category_id and direction ("up" or "down").' });
        return;
      }

      const rawCats = isSupabaseConfigured()
        ? await supabaseStore.listCategories()
        : cbtStore.listCategories();
      const moved = adminPhase3Store.reorderCategorySibling(categoryId, direction, rawCats);
      if (!moved) {
        res.status(400).json({ error: 'Folder is already at the boundary of its group.' });
        return;
      }

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'category.reorder',
        resource_type: 'category',
        resource_id: categoryId,
        metadata: { direction },
      });
      await adminPhase3Store.flushRemoteConfig();
      invalidateCatalogCaches();
      res.json({ reordered: true, category_id: categoryId, direction });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to reorder folder.' });
    }
  });

  app.post('/api/admin/categories/sync', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated(true);
      const rawCats = isSupabaseConfigured()
        ? await supabaseStore.listCategories()
        : cbtStore.listCategories();
      const syncStats = adminPhase3Store.syncCategoryMetaWithLive(rawCats);
      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'category.sync',
        resource_type: 'category',
        resource_id: 'all',
        metadata: syncStats,
      });
      await adminPhase3Store.flushRemoteConfig();
      invalidateCatalogCaches();
      res.json({
        synced: true,
        ...syncStats,
        categories: adminPhase3Store.enrichCategories(rawCats),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to synchronize folders.' });
    }
  });

  app.patch('/api/admin/categories/:categoryId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
      const categoryId = String(req.params.categoryId);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const patch: { category_name?: string; description?: string } = {};
      if (typeof body.category_name === 'string') patch.category_name = body.category_name;
      if (typeof body.description === 'string') patch.description = body.description;
      const hasParentPatch = Object.prototype.hasOwnProperty.call(body, 'parent_category_id');
      const hasOrderPatch = typeof body.display_order === 'number' && Number.isFinite(body.display_order);
      const hasVisiblePatch = typeof body.is_visible === 'boolean';

      if (
        patch.category_name === undefined &&
        patch.description === undefined &&
        !hasParentPatch &&
        !hasOrderPatch &&
        !hasVisiblePatch
      ) {
        res.status(400).json({
          error: 'Provide a category name, description, parent folder, order, or visibility to update.',
        });
        return;
      }

      const rawCats = isSupabaseConfigured()
        ? await supabaseStore.listCategories()
        : cbtStore.listCategories();
      const existingCats = adminPhase3Store.enrichCategories(rawCats);
      const currentCat = existingCats.find((c) => c.category_id === categoryId);
      if (!currentCat) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }

      let nextParentId: string | null | undefined = undefined;
      if (hasParentPatch) {
        nextParentId =
          typeof body.parent_category_id === 'string' && body.parent_category_id.trim()
            ? body.parent_category_id.trim()
            : null;
        if (nextParentId === categoryId) {
          res.status(400).json({ error: 'A folder cannot be placed inside itself.' });
          return;
        }
        if (nextParentId) {
          const parentCat = existingCats.find((c) => c.category_id === nextParentId);
          if (!parentCat) {
            res.status(400).json({ error: 'Selected parent folder does not exist.' });
            return;
          }
          const descendants = adminPhase3Store.getCategoryFilterIds(categoryId, rawCats);
          if (descendants.has(nextParentId)) {
            res.status(400).json({ error: 'A folder cannot be moved inside one of its own subfolders.' });
            return;
          }
          const newParentDepth = adminPhase3Store.getCategoryDepth(nextParentId, rawCats);
          const subtreeHeight = adminPhase3Store.getSubtreeMaxHeight(categoryId, rawCats);
          if (newParentDepth + 1 + subtreeHeight > 2) {
            res.status(400).json({
              error: 'Folders can be nested up to 3 levels deep (moving this folder with its subfolders would exceed 3 levels).',
            });
            return;
          }
        }
      }

      const updated =
        patch.category_name !== undefined || patch.description !== undefined
          ? isSupabaseConfigured()
            ? await supabaseStore.updateCategory(categoryId, patch)
            : cbtStore.updateCategory(categoryId, patch)
          : currentCat;

      const meta = adminPhase3Store.setCategoryMeta(categoryId, {
        ...(hasParentPatch ? { parent_category_id: nextParentId } : {}),
        ...(hasOrderPatch ? { display_order: Math.max(0, Math.round(Number(body.display_order))) } : {}),
        ...(hasVisiblePatch ? { is_visible: Boolean(body.is_visible) } : {}),
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'category.update',
        resource_type: 'category',
        resource_id: updated.category_id,
        metadata: {
          category_name: updated.category_name,
          parent_category_id: meta.parent_category_id,
          is_visible: meta.is_visible !== false,
        },
      });
      await adminPhase3Store.flushRemoteConfig();
      invalidateCatalogCaches();
      res.json({
        category: {
          ...updated,
          parent_category_id: meta.parent_category_id,
          display_order: meta.display_order,
          is_visible: meta.is_visible !== false,
        },
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update category.' });
    }
  });

  app.delete('/api/admin/categories/:categoryId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
      const categoryId = String(req.params.categoryId);
      const existingCats = adminPhase3Store.enrichCategories(
        isSupabaseConfigured() ? await supabaseStore.listCategories() : cbtStore.listCategories()
      );
      const childSubfolders = existingCats.filter((c) => c.parent_category_id === categoryId);
      if (childSubfolders.length > 0) {
        res.status(400).json({
          error: `Delete or move the ${childSubfolders.length} subfolder(s) inside this folder before deleting it.`,
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const reassignTo =
        typeof req.query.reassign_to === 'string' && req.query.reassign_to.trim()
          ? req.query.reassign_to.trim()
          : typeof body.reassign_to === 'string' && body.reassign_to.trim()
            ? body.reassign_to.trim()
            : null;

      const result = isSupabaseConfigured()
        ? await supabaseStore.deleteCategory(categoryId, reassignTo)
        : cbtStore.deleteCategory(categoryId, reassignTo);

      adminPhase3Store.deleteCategoryMeta(categoryId);
      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'category.delete',
        resource_type: 'category',
        resource_id: categoryId,
        metadata: { reassigned_exams: result.reassigned_exams, reassign_to: reassignTo ?? '' },
      });
      await adminPhase3Store.flushRemoteConfig();
      invalidateCatalogCaches();
      res.json({ deleted: true, category_id: categoryId, reassigned_exams: result.reassigned_exams });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to delete category.' });
    }
  });

  // ---- 2. Subjects & Topics Metadata ----
  app.get('/api/admin/subjects', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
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

  app.post('/api/admin/subjects', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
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
      await adminPhase3Store.flushRemoteConfig();
      invalidateCatalogCaches();
      res.status(201).json({ subject });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create subject.' });
    }
  });

  app.patch('/api/admin/subjects/:subjectId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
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
      await adminPhase3Store.flushRemoteConfig();
      invalidateCatalogCaches();
      res.json({ subject });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update subject.' });
    }
  });

  app.post('/api/admin/topics', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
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
      await adminPhase3Store.flushRemoteConfig();
      invalidateCatalogCaches();
      res.status(201).json({ topic });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create topic.' });
    }
  });

  app.patch('/api/admin/topics/:topicId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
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
      await adminPhase3Store.flushRemoteConfig();
      invalidateCatalogCaches();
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
      await adminPhase3Store.ensureHydrated();
      const settings = adminPhase3Store.getSettings();
      const rawCategories = isSupabaseConfigured()
        ? await supabaseStore.listCategories()
        : cbtStore.listCategories();
      const categories = adminPhase3Store.enrichCategories(rawCategories);
      const fullMockCat = categories.find((c) =>
        c.category_name.toLowerCase().includes('full mock')
      );
      const firstSubfolder = categories.find((c) => Boolean(c.parent_category_id));
      const upTgtCat = categories.find((c) =>
        c.category_name.toLowerCase().includes('up tgt')
      );
      const defaultCategoryId =
        fullMockCat?.category_id ??
        firstSubfolder?.category_id ??
        upTgtCat?.category_id ??
        categories[0]?.category_id ??
        '';
      if (!defaultCategoryId) {
        res.status(400).json({ error: 'No exam categories found. Create or seed a category first.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const fileName =
        typeof body.file_name === 'string' && body.file_name.trim()
          ? body.file_name.trim()
          : 'uploaded-questions.json';

      const normalized = normalizeJsonImportPayload(
        body,
        defaultCategoryId,
        settings.default_marks,
        settings.default_negative_marks
      );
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

      const defaultLang = normalized.exam?.language ?? settings.default_language;
      result.created_question_ids.forEach((qId, idx) => {
        const qItem = normalized.questions[idx];
        adminPhase3Store.setQuestionSourceAndStatus(
          qId,
          'json',
          qItem?.is_active ? 'approved' : 'draft',
          {
            marks: qItem?.marks ?? settings.default_marks,
            negative_marks: qItem?.negative_marks ?? settings.default_negative_marks,
            language: defaultLang,
            updated_by: req.user!.email,
          }
        );
      });

      if (result.exam) {
        const defaults = adminPhase3Store.getSettings();
        const isPaid = Boolean(body.is_paid);
        const priceInr = isPaid
          ? Math.max(1, Math.min(100000, Math.round(Number(body.price_inr ?? defaults.default_paid_price_inr ?? 21) || 21)))
          : 0;
        const mrpInr = isPaid
          ? Math.max(priceInr, Math.min(200000, Math.round(Number(body.mrp_inr ?? defaults.default_paid_mrp_inr ?? 99) || 99)))
          : 0;

        adminPhase3Store.upsertTestMeta(
          result.exam.exam_id,
          {
            status: result.exam.is_published ? 'published' : 'draft',
            language: normalized.exam?.language ?? defaults.default_language,
            default_marks: normalized.exam?.default_marks ?? defaults.default_marks,
            negative_marks: normalized.exam?.negative_marks ?? defaults.default_negative_marks,
            is_paid: isPaid,
            is_free_mock: !isPaid,
            price_inr: priceInr,
            mrp_inr: mrpInr,
            included_in_pass: body.included_in_pass !== undefined ? Boolean(body.included_in_pass) : isPaid,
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

      await adminPhase3Store.flushRemoteConfig();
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
      await adminPhase3Store.ensureHydrated();
      const [exams, attemptCountsByExam, mappedQIdsByExam] = await Promise.all([
        isSupabaseConfigured() ? supabaseStore.listExams(true) : Promise.resolve(cbtStore.listExams(true)),
        isSupabaseConfigured() ? supabaseStore.getAllExamAttemptCounts() : Promise.resolve<Record<string, number>>({}),
        isSupabaseConfigured()
          ? supabaseStore.getAllExamMappedQuestionIdsMap()
          : Promise.resolve<Record<string, string[]>>({}),
      ]);
      const enriched = exams.map((exam) => {
        const question_ids = isSupabaseConfigured()
          ? (mappedQIdsByExam[exam.exam_id] ?? [])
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
      });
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

      await adminPhase3Store.ensureHydrated();
      const settings = adminPhase3Store.getSettings();
      const marks = Number(body.default_marks ?? settings.default_marks) || settings.default_marks;
      const negMarks = Number(body.negative_marks ?? settings.default_negative_marks);
      const safeNegMarks = Number.isFinite(negMarks) && negMarks >= 0 ? negMarks : settings.default_negative_marks;

      const finalExam =
        question_ids.length > 0
          ? isSupabaseConfigured()
            ? await supabaseStore.updateAdminExamAndQuestions(created.exam_id, {
                question_ids,
                marks,
                negative_marks: safeNegMarks,
              })
            : cbtStore.updateAdminExamAndQuestions(created.exam_id, {
                question_ids,
                marks,
                negative_marks: safeNegMarks,
              })
          : created;

      const isPaidProvided = typeof body.is_paid === 'boolean';
      const isPaid = isPaidProvided ? Boolean(body.is_paid) : false;
      const priceInr = isPaid ? Math.max(1, Math.round(Number(body.price_inr ?? 21) || 21)) : 0;
      const mrpInr = isPaid ? Math.max(priceInr, Math.round(Number(body.mrp_inr ?? 99) || 99)) : 0;

      const meta = adminPhase3Store.upsertTestMeta(
        finalExam.exam_id,
        {
          status: wantPublish ? 'published' : 'draft',
          language: typeof body.language === 'string' ? body.language : settings.default_language,
          default_marks: marks,
          negative_marks: safeNegMarks,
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
          pause_allowed: body.pause_allowed !== undefined ? Boolean(body.pause_allowed) : !isPaid,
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

      await adminPhase3Store.flushRemoteConfig();
      invalidateCatalogCaches(finalExam.exam_id);
      res.status(201).json({ test: { ...finalExam, meta, question_ids, attempt_count: 0 } });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create test series.' });
    }
  });

  app.post('/api/admin/test-series/bulk', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawIds = Array.isArray(body.exam_ids) ? body.exam_ids : [];
      const examIds = Array.from(
        new Set(rawIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).map((id) => id.trim()))
      ).slice(0, 200);
      if (examIds.length === 0) {
        res.status(400).json({ error: 'Select at least one mock test to update.' });
        return;
      }

      const categoryId = typeof body.category_id === 'string' && body.category_id.trim() ? body.category_id.trim() : null;
      const nextStatus: 'draft' | 'published' | 'archived' | undefined =
        body.status === 'draft' || body.status === 'published' || body.status === 'archived'
          ? body.status
          : undefined;

      if (categoryId) {
        if (isSupabaseConfigured()) {
          await supabaseStore.bulkUpdateExamsCategory(examIds, categoryId);
        } else {
          cbtStore.bulkUpdateExamsCategory(examIds, categoryId);
        }
      }

      if (nextStatus) {
        const isPub = nextStatus === 'published';
        for (const examId of examIds) {
          if (isSupabaseConfigured()) {
            await supabaseStore.updateAdminExamAndQuestions(examId, { is_published: isPub });
          } else {
            cbtStore.updateAdminExamAndQuestions(examId, { is_published: isPub });
          }
        }
      }

      const metaPatch: Parameters<typeof adminPhase3Store.bulkUpdateTestMeta>[1] = {};
      if (typeof body.is_paid === 'boolean') metaPatch.is_paid = body.is_paid;
      if (body.price_inr !== undefined) {
        const p = Math.round(Number(body.price_inr));
        if (!Number.isFinite(p) || p < 0 || p > 100000) {
          res.status(400).json({ error: 'Selling price must be between ₹0 and ₹1,00,000.' });
          return;
        }
        metaPatch.price_inr = p;
      }
      if (body.mrp_inr !== undefined) {
        const m = Math.round(Number(body.mrp_inr));
        if (!Number.isFinite(m) || m < 0 || m > 200000) {
          res.status(400).json({ error: 'MRP must be between ₹0 and ₹2,00,000.' });
          return;
        }
        metaPatch.mrp_inr = m;
      }
      if (typeof body.included_in_pass === 'boolean') metaPatch.included_in_pass = body.included_in_pass;
      if (nextStatus) metaPatch.status = nextStatus;
      if (typeof body.language === 'string' && body.language.trim()) metaPatch.language = body.language.trim().slice(0, 60);
      if (body.default_marks !== undefined) {
        const dm = Number(body.default_marks);
        if (!Number.isFinite(dm) || dm <= 0 || dm > 100) {
          res.status(400).json({ error: 'Default marks must be between 0.25 and 100.' });
          return;
        }
        metaPatch.default_marks = dm;
      }
      if (body.negative_marks !== undefined) {
        const nm = Number(body.negative_marks);
        if (!Number.isFinite(nm) || nm < 0 || nm > 50) {
          res.status(400).json({ error: 'Negative marks must be between 0 and 50.' });
          return;
        }
        metaPatch.negative_marks = nm;
      }
      if (body.review_policy === 'after_submit' || body.review_policy === 'after_window' || body.review_policy === 'never') {
        metaPatch.review_policy = body.review_policy;
      }
      if (typeof body.pause_allowed === 'boolean') metaPatch.pause_allowed = body.pause_allowed;
      if (typeof body.randomize_questions === 'boolean') metaPatch.randomize_questions = body.randomize_questions;
      if (typeof body.randomize_options === 'boolean') metaPatch.randomize_options = body.randomize_options;

      if (Object.keys(metaPatch).length > 0) {
        adminPhase3Store.bulkUpdateTestMeta(examIds, metaPatch);
      }

      if (metaPatch.default_marks !== undefined || metaPatch.negative_marks !== undefined) {
        for (const examId of examIds) {
          if (isSupabaseConfigured()) {
            await supabaseStore.updateAdminExamAndQuestions(examId, {
              marks: metaPatch.default_marks,
              negative_marks: metaPatch.negative_marks,
            });
          } else {
            cbtStore.updateAdminExamAndQuestions(examId, {
              marks: metaPatch.default_marks,
              negative_marks: metaPatch.negative_marks,
            });
          }
        }
      }

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'test.bulk_update',
        resource_type: 'exam',
        resource_id: `${examIds.length}-tests`,
        metadata: {
          count: examIds.length,
          category_id: categoryId ?? '',
          status: nextStatus ?? '',
          is_paid: typeof body.is_paid === 'boolean' ? String(body.is_paid) : '',
          price_inr: body.price_inr !== undefined ? Number(body.price_inr) : '',
        },
      });

      await adminPhase3Store.flushRemoteConfig();
      invalidateCatalogCaches();
      res.json({ updated_count: examIds.length });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to bulk update mock tests.' });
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
          pause_allowed: body.pause_allowed !== undefined ? Boolean(body.pause_allowed) : undefined,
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

      await adminPhase3Store.flushRemoteConfig();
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
      await adminPhase3Store.flushRemoteConfig();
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

  // ---- 6. Student Management (With Live Subscriptions) ----
  app.get('/api/admin/students', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.hydrateAllUsersFromSupabase(),
        referralStore.ensureHydrated(),
      ]);
      const { profiles, attempts } = isSupabaseConfigured()
        ? await supabaseStore.listAllProfilesAndAttempts()
        : cbtStore.listAllProfilesAndAttempts();

      const { records } = buildDeduplicatedStudentStats(profiles, attempts);
      const { entitlements } = premiumStore.listAllOrdersAndEntitlements();
      const nowMs = Date.now();
      const isEntActive = (e: (typeof entitlements)[number]) => {
        if (e.is_revoked) return false;
        if (e.expires_at) {
          const ms = Date.parse(e.expires_at);
          if (!Number.isNaN(ms) && ms < nowMs) return false;
        }
        return true;
      };

      const enrichedRecords = records.map((student) => {
        const emailLower = (student.email || '').trim().toLowerCase();
        const activeEnts = entitlements.filter(
          (e) =>
            isEntActive(e) &&
            (e.user_id === student.user_id ||
              (emailLower && (e.user_email || '').trim().toLowerCase() === emailLower))
        );
        const hasPass = activeEnts.some((e) => e.scope === 'all_access');
        const examIds = Array.from(
          new Set(activeEnts.filter((e) => e.scope === 'single_test' && e.exam_id).map((e) => e.exam_id!))
        );
        const wallet = referralStore.getWalletForIdentitySync(student.user_id, student.email);
        return {
          ...student,
          has_all_access_pass: hasPass,
          active_subscriptions_count: activeEnts.length,
          subscribed_exam_ids: examIds,
          referral_code: wallet?.referral_code ?? null,
          coin_balance: wallet?.balance ?? 0,
        };
      });

      res.json({ students: enrichedRecords });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load students.' });
    }
  });

  app.get('/api/admin/students/:studentId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const studentId = String(req.params.studentId);
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.hydrateAllUsersFromSupabase(),
        referralStore.ensureHydrated(),
      ]);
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
      const emailLower = (profile.email || '').trim().toLowerCase();
      const userAttempts = attempts.filter((a) => matchingIds.has(a.user_id));
      const meta = adminPhase3Store.getStudentMeta(studentId);
      const { entitlements, orders } = premiumStore.listAllOrdersAndEntitlements();
      const userEntitlements = entitlements.filter(
        (e) =>
          matchingIds.has(e.user_id) ||
          (emailLower && (e.user_email || '').trim().toLowerCase() === emailLower)
      );
      const userOrders = orders.filter(
        (o) =>
          matchingIds.has(o.user_id) ||
          (emailLower && (o.user_email || '').trim().toLowerCase() === emailLower)
      );
      let wallet = referralStore.getWalletForIdentitySync(profile.user_id, profile.email);
      if (!wallet) {
        wallet = await referralStore.ensureUserWalletPersisted(profile);
      }
      const refCounts = referralStore.getReferralCountsForUser(wallet.user_id);
      res.json({
        profile,
        meta,
        attempts: userAttempts,
        entitlements: userEntitlements,
        orders: userOrders,
        referral_wallet: {
          referral_code: wallet.referral_code,
          coin_balance: wallet.balance,
          referred_by_code: wallet.referred_by_code,
          lifetime_earned: wallet.lifetime_earned,
          lifetime_spent: wallet.lifetime_spent,
          referred_count: refCounts.referred_count,
          converted_count: refCounts.converted_count,
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load student details.' });
    }
  });

  app.patch('/api/admin/students/:studentId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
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

      await adminPhase3Store.flushRemoteConfig();
      res.json({ meta });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update student record.' });
    }
  });

  // ---- 7. Platform Customization & Settings ----
  app.get('/api/admin/settings', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
      res.json({ settings: adminPhase3Store.getSettings() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load platform settings.' });
    }
  });

  app.patch('/api/admin/settings', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const patch: Partial<import('../types/admin.ts').PlatformSettings> = {};

      if (typeof body.platform_name === 'string') {
        const clean = body.platform_name.trim().slice(0, 100);
        if (clean.length < 2) {
          res.status(400).json({ error: 'Platform name must be at least 2 characters.' });
          return;
        }
        patch.platform_name = clean;
      }
      if (typeof body.default_language === 'string' && body.default_language.trim()) {
        patch.default_language = body.default_language.trim().slice(0, 60);
      }
      if (body.default_marks !== undefined) {
        const m = Number(body.default_marks);
        if (!Number.isFinite(m) || m <= 0 || m > 100) {
          res.status(400).json({ error: 'Default marks must be between 0.25 and 100.' });
          return;
        }
        patch.default_marks = m;
      }
      if (body.default_negative_marks !== undefined) {
        const nm = Number(body.default_negative_marks);
        if (!Number.isFinite(nm) || nm < 0 || nm > 50) {
          res.status(400).json({ error: 'Default negative marks must be between 0 and 50.' });
          return;
        }
        patch.default_negative_marks = nm;
      }
      if (typeof body.default_instructions === 'string') {
        patch.default_instructions = body.default_instructions.trim().slice(0, 4000);
      }
      if (
        body.default_review_policy === 'after_submit' ||
        body.default_review_policy === 'after_window' ||
        body.default_review_policy === 'never'
      ) {
        patch.default_review_policy = body.default_review_policy;
      }
      if (body.default_paid_price_inr !== undefined) {
        const p = Math.round(Number(body.default_paid_price_inr));
        if (!Number.isFinite(p) || p < 1 || p > 100000) {
          res.status(400).json({ error: 'Default paid test price must be between ₹1 and ₹1,00,000.' });
          return;
        }
        patch.default_paid_price_inr = p;
      }
      if (body.default_paid_mrp_inr !== undefined) {
        const mrp = Math.round(Number(body.default_paid_mrp_inr));
        if (!Number.isFinite(mrp) || mrp < 1 || mrp > 200000) {
          res.status(400).json({ error: 'Default paid test MRP must be between ₹1 and ₹2,00,000.' });
          return;
        }
        patch.default_paid_mrp_inr = mrp;
      }
      if (Array.isArray(body.target_exam_options)) {
        const cleaned = Array.from(
          new Set(
            body.target_exam_options
              .filter((v): v is string => typeof v === 'string')
              .map((v) => v.trim().slice(0, 80))
              .filter((v) => v.length >= 2)
          )
        ).slice(0, 20);
        if (cleaned.length > 0) {
          patch.target_exam_options = cleaned;
        }
      }
      if (typeof body.support_email === 'string') {
        const trimmed = body.support_email.trim().slice(0, 120);
        if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
          res.status(400).json({ error: 'Enter a valid support email address or leave it blank.' });
          return;
        }
        patch.support_email = trimmed;
      }
      if (typeof body.announcement_banner === 'string') {
        patch.announcement_banner = body.announcement_banner.trim().slice(0, 280);
      }

      const updated = adminPhase3Store.updateSettings(patch, req.user!.email);
      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'settings.update',
        resource_type: 'settings',
        resource_id: 'platform',
        metadata: {
          platform_name: updated.platform_name,
          default_paid_price_inr: updated.default_paid_price_inr ?? 21,
        },
      });
      await adminPhase3Store.flushRemoteConfig();
      invalidateCatalogCaches();
      res.json({ settings: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save platform settings.' });
    }
  });

  app.get('/api/admin/audit-log', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    await adminPhase3Store.ensureHydrated();
    const logs = adminPhase3Store.listAuditLogs({
      action: typeof req.query.action === 'string' ? req.query.action : undefined,
      resource_type: typeof req.query.resource_type === 'string' ? req.query.resource_type : undefined,
      limit: Number(req.query.limit ?? 100) || 100,
    });
    res.json({ logs });
  });

  async function buildPlatformAnalyticsSnapshot(daysInput: unknown, propertyIdOverride?: string | null) {
    const allowedDays = [7, 14, 30, 90];
    const parsedDays = Number(daysInput);
    const days = allowedDays.includes(parsedDays) ? parsedDays : 30;

    await Promise.all([adminPhase3Store.ensureHydrated(), premiumStore.hydrateAllUsersFromSupabase()]);

    const [exams, profilesAndAttempts, ga4] = await Promise.all([
      isSupabaseConfigured() ? supabaseStore.listExams(true) : Promise.resolve(cbtStore.listExams(true)),
      isSupabaseConfigured()
        ? supabaseStore.listAllProfilesAndAttempts()
        : Promise.resolve(cbtStore.listAllProfilesAndAttempts()),
      fetchGa4AnalyticsOverview({ days, propertyIdOverride }),
    ]);

    const { orders, entitlements } = premiumStore.listAllOrdersAndEntitlements();
    const studentStats = buildDeduplicatedStudentStats(
      profilesAndAttempts.profiles,
      profilesAndAttempts.attempts
    );

    const cutoffMs = Date.now() - days * 86_400_000;
    const windowAttempts = profilesAndAttempts.attempts.filter((a) => {
      const ts = Date.parse(a.started_at || '');
      return Number.isFinite(ts) ? ts >= cutoffMs : false;
    });
    const submittedCount = windowAttempts.filter((a) => a.status === 'submitted').length;
    const paidOrders = orders.filter((o) => o.status === 'paid');
    const paidRevenueInr = Math.round(
      paidOrders.reduce((sum, o) => sum + Number(o.final_amount_paise ?? 0), 0) / 100
    );
    const activeEntitlements = entitlements.filter(
      (e) => !e.is_revoked && (!e.expires_at || Date.parse(e.expires_at) > Date.now())
    ).length;

    const dailyBucketMap = new Map<string, { attempts: number; submitted: number; signups: number }>();
    for (let offset = days - 1; offset >= 0; offset -= 1) {
      const d = new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);
      dailyBucketMap.set(d, { attempts: 0, submitted: 0, signups: 0 });
    }
    for (const att of windowAttempts) {
      const dayKey = (att.started_at || '').slice(0, 10);
      const bucket = dailyBucketMap.get(dayKey);
      if (bucket) {
        bucket.attempts += 1;
        if (att.status === 'submitted') bucket.submitted += 1;
      }
    }
    const seenStudentEmails = new Set<string>();
    for (const p of profilesAndAttempts.profiles) {
      if (p.role !== 'student') continue;
      const key = normalizeStudentIdentityKey(p);
      if (seenStudentEmails.has(key)) continue;
      seenStudentEmails.add(key);
      const dayKey = (p.created_at || '').slice(0, 10);
      const bucket = dailyBucketMap.get(dayKey);
      if (bucket) bucket.signups += 1;
    }

    const examStatMap = new Map<
      string,
      { exam_id: string; exam_name: string; attempts: number; submitted: number; pctSum: number }
    >();
    for (const ex of exams) {
      examStatMap.set(ex.exam_id, {
        exam_id: ex.exam_id,
        exam_name: ex.exam_name,
        attempts: 0,
        submitted: 0,
        pctSum: 0,
      });
    }
    for (const att of profilesAndAttempts.attempts) {
      const existing = examStatMap.get(att.exam_id) ?? {
        exam_id: att.exam_id,
        exam_name: att.exam_name,
        attempts: 0,
        submitted: 0,
        pctSum: 0,
      };
      existing.attempts += 1;
      if (att.status === 'submitted') {
        existing.submitted += 1;
        const pct = att.total_marks > 0 ? ((att.score ?? 0) / att.total_marks) * 100 : 0;
        existing.pctSum += Math.max(0, Math.min(100, pct));
      }
      examStatMap.set(att.exam_id, existing);
    }

    const topTests = Array.from(examStatMap.values())
      .sort((a, b) => b.attempts - a.attempts)
      .slice(0, 8)
      .map((item) => ({
        exam_id: item.exam_id,
        exam_name: item.exam_name,
        attempts: item.attempts,
        submitted: item.submitted,
        avg_score_pct: item.submitted > 0 ? Math.round(item.pctSum / item.submitted) : 0,
      }));

    return {
      days,
      platform: {
        registered_students: studentStats.uniqueRegisteredStudents,
        active_test_takers: studentStats.uniqueAttemptedStudents,
        total_attempts_all_time: profilesAndAttempts.attempts.length,
        window_attempts: windowAttempts.length,
        window_submitted: submittedCount,
        completion_rate_pct:
          windowAttempts.length > 0 ? Math.round((submittedCount / windowAttempts.length) * 100) : 0,
        published_tests: exams.filter((e) => e.is_published).length,
        paid_orders: paidOrders.length,
        paid_revenue_inr: Math.round(paidRevenueInr),
        active_entitlements: activeEntitlements,
        daily_series: Array.from(dailyBucketMap.entries()).map(([date, counts]) => ({
          date,
          ...counts,
        })),
        top_tests: topTests,
      },
      ga4,
    };
  }

  app.get('/api/admin/analytics/overview', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const daysParam = Number(req.query.days);
      const safeDays = [7, 14, 30, 90].includes(daysParam) ? daysParam : 30;
      const snapshot = await getOrSetCached(
        `admin:analytics:${safeDays}`,
        30_000,
        () => buildPlatformAnalyticsSnapshot(safeDays),
        180_000
      );
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load analytics.' });
    }
  });

  app.post('/api/admin/analytics/check', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawPropertyId = typeof body.property_id === 'string' ? body.property_id.trim() : '';
      const propertyId = rawPropertyId ? sanitizePropertyId(rawPropertyId) : null;
      if (rawPropertyId && !propertyId) {
        const looksLikeMeasurementId = /^(G-|GTM-)?[A-Z0-9]{6,14}$/i.test(rawPropertyId) && /[a-z]/i.test(rawPropertyId);
        res.status(400).json({
          error: looksLikeMeasurementId
            ? `"${rawPropertyId}" is a Measurement / Tag ID (G-... / GTM-...), not a GA4 Property ID. Find your numeric Property ID (e.g., 412345678) in Google Analytics → Admin → Property Settings → Property Details.`
            : 'Enter a valid numeric GA4 Property ID (4–20 digits, e.g., 412345678) from Google Analytics → Admin → Property Details.',
        });
        return;
      }
      const snapshot = await buildPlatformAnalyticsSnapshot(body.days, propertyId);
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to test GA4 connection.' });
    }
  });
}
