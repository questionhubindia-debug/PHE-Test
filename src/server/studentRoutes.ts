import type { Express, NextFunction, Request, Response } from 'express';
import type { AttemptHistoryItem, ExamCatalogItem, Profile } from '../types/database.ts';
import type {
  PublicHomePayload,
  StudentDashboardPayload,
  StudentPracticePayload,
  StudentProfilePayload,
  StudentResultsPayload,
  StudentSubjectSummary,
  StudentTestCardItem,
  StudentTestDetailPayload,
  StudentTestEligibility,
  StudentTestsListPayload,
  StudentTestType,
} from '../types/student.ts';
import { adminPhase3Store } from './adminPhase3Store.ts';
import { getOrSetCached } from './cache.ts';
import { decorateAndSanitizeSession } from './cbt/cbtRoutes.ts';
import { getCashfreeCredentials, PremiumHttpError, premiumStore } from './premiumStore.ts';
import { referralStore } from './referralStore.ts';
import { cbtStore } from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

interface AuthenticatedRequest extends Request {
  user?: Profile;
}

type MiddlewareFn = (req: AuthenticatedRequest, res: Response, next: NextFunction) => void;

const TARGET_EXAM_OPTIONS = [
  'UGC NET Physical Education',
  'TGT / PGT Physical Education',
  'KVS / NVS / DSSSB PE',
  'B.P.Ed / M.P.Ed Entrance',
  'State PET / SET Physical Education',
];

// In-flight idempotency map preventing duplicate attempt creation on rapid clicks/retries
const inFlightAttemptStarts = new Map<
  string,
  Promise<{ attempt_id: string; resumed: boolean; rawSession?: import('../types/database.ts').AttemptSessionPayload }>
>();

function isSchemaMissingError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes('schema cache') || msg.includes('does not exist') || msg.includes('pgrst205');
}

export function deriveTestType(exam: ExamCatalogItem): StudentTestType {
  const name = exam.exam_name.toLowerCase();
  if (
    name.includes('topic') ||
    name.includes('sectional') ||
    name.includes('drill') ||
    exam.section_count <= 1
  ) {
    return 'topic_wise';
  }
  return 'full_length';
}

function getAvailabilityState(
  startTime: string | null,
  endTime: string | null,
  nowMs: number
): 'open' | 'upcoming' | 'expired' {
  if (startTime) {
    const startMs = Date.parse(startTime);
    if (!Number.isNaN(startMs) && nowMs < startMs) return 'upcoming';
  }
  if (endTime) {
    const endMs = Date.parse(endTime);
    if (!Number.isNaN(endMs) && nowMs > endMs) return 'expired';
  }
  return 'open';
}

function isReviewAllowedForExam(
  examId: string,
  status: 'in_progress' | 'submitted',
  isPublished: boolean,
  nowMs: number
): { allowed: boolean; note: string | null } {
  if (status !== 'submitted') {
    return { allowed: false, note: 'Complete and submit the test to view solutions.' };
  }
  const meta = adminPhase3Store.getTestMeta(examId, isPublished);
  if (meta.review_policy === 'never') {
    return { allowed: false, note: 'Answer review is disabled for this test.' };
  }
  if (meta.review_policy === 'after_window' && meta.end_time) {
    const endMs = Date.parse(meta.end_time);
    if (!Number.isNaN(endMs) && nowMs < endMs) {
      return {
        allowed: false,
        note: `Review unlocks after ${new Date(endMs).toLocaleString()}.`,
      };
    }
  }
  return { allowed: true, note: null };
}

function buildShortDescription(exam: ExamCatalogItem): string {
  if (exam.sections.length > 0) {
    const names = exam.sections.slice(0, 3).map((s) => s.section_name).join(', ');
    const suffix = exam.sections.length > 3 ? ` +${exam.sections.length - 3} more` : '';
    return `Covers ${names}${suffix}.`;
  }
  return `Structured ${exam.category_name} computer-based mock assessment.`;
}

export function toExamSlug(examName: string): string {
  const base = examName
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return base || 'physical-education-mock-test';
}

function findExamByIdOrSlug(exams: ExamCatalogItem[], idOrSlug: string): ExamCatalogItem | undefined {
  const needle = idOrSlug.trim().toLowerCase();
  if (!needle) return undefined;
  return (
    exams.find((e) => e.exam_id.toLowerCase() === needle) ??
    exams.find((e) => toExamSlug(e.exam_name) === needle)
  );
}

function toStudentTestCard(
  exam: ExamCatalogItem,
  globalAttemptCount: number,
  nowMs: number,
  hasAccess?: boolean
): StudentTestCardItem {
  const meta = adminPhase3Store.getTestMeta(exam.exam_id, exam.is_published);
  const isPaid = Boolean(meta.is_paid) && Number(meta.price_inr ?? 0) > 0;
  const priceInr = isPaid ? Math.max(1, Number(meta.price_inr ?? 21)) : 0;
  const mrpInr = isPaid ? Math.max(priceInr, Number(meta.mrp_inr ?? 99)) : 0;
  return {
    exam_id: exam.exam_id,
    slug: toExamSlug(exam.exam_name),
    exam_name: exam.exam_name,
    category_id: exam.category_id,
    category_name: exam.category_name,
    test_type: deriveTestType(exam),
    short_description: buildShortDescription(exam),
    question_count: exam.question_count,
    duration_minutes: exam.duration_minutes,
    total_marks: Number(exam.total_marks),
    default_marks: Number(meta.default_marks),
    negative_marks: Number(meta.negative_marks),
    unanswered_score: Number(meta.unanswered_score),
    section_count: exam.section_count,
    section_names: exam.sections.map((s) => s.section_name),
    attempt_limit: meta.attempt_limit,
    start_time: meta.start_time,
    end_time: meta.end_time,
    availability_state: getAvailabilityState(meta.start_time, meta.end_time, nowMs),
    version: meta.version,
    language: meta.language,
    attempt_count_global: globalAttemptCount,
    pause_allowed: Boolean(meta.pause_allowed),
    is_free_mock: !isPaid,
    is_paid: isPaid,
    price_inr: priceInr,
    mrp_inr: mrpInr,
    included_in_pass: meta.included_in_pass !== false,
    has_access: hasAccess ?? !isPaid,
    created_at: exam.created_at,
  };
}

async function fetchPublishedExamsSafe(): Promise<ExamCatalogItem[]> {
  try {
    const exams = isSupabaseConfigured()
      ? await supabaseStore.listExams(false)
      : cbtStore.listExams(false);
    return exams.filter((exam) => {
      const meta = adminPhase3Store.getTestMeta(exam.exam_id, exam.is_published);
      return exam.is_published && meta.status === 'published';
    });
  } catch (err) {
    if (isSupabaseConfigured() && isSchemaMissingError(err)) {
      return cbtStore.listExams(false);
    }
    throw err;
  }
}

async function fetchCategoriesSafe() {
  try {
    return isSupabaseConfigured() ? await supabaseStore.listCategories() : cbtStore.listCategories();
  } catch (err) {
    if (isSupabaseConfigured() && isSchemaMissingError(err)) {
      return cbtStore.listCategories();
    }
    throw err;
  }
}

async function fetchPracticeTopicsSafe(): Promise<Array<{ topic: string; count: number }>> {
  try {
    return isSupabaseConfigured()
      ? await supabaseStore.listPracticeTopics()
      : cbtStore.listPracticeTopics();
  } catch (err) {
    if (isSupabaseConfigured() && isSchemaMissingError(err)) {
      return cbtStore.listPracticeTopics();
    }
    throw err;
  }
}

async function fetchAllExamsSafe(): Promise<ExamCatalogItem[]> {
  try {
    return isSupabaseConfigured()
      ? await supabaseStore.listExams(true)
      : cbtStore.listExams(true);
  } catch (err) {
    if (isSupabaseConfigured() && isSchemaMissingError(err)) {
      return cbtStore.listExams(true);
    }
    throw err;
  }
}

async function fetchUserAttemptsSafe(userId: string): Promise<AttemptHistoryItem[]> {
  try {
    return isSupabaseConfigured()
      ? await supabaseStore.listUserAttempts(userId)
      : cbtStore.listUserAttempts(userId);
  } catch (err) {
    if (isSupabaseConfigured() && isSchemaMissingError(err)) {
      return cbtStore.listUserAttempts(userId);
    }
    throw err;
  }
}

async function fetchGlobalAttemptCounts(examIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (isSupabaseConfigured()) {
    try {
      const counts = await supabaseStore.getAllExamAttemptCounts();
      for (const [id, count] of Object.entries(counts)) {
        map.set(id, count);
      }
      return map;
    } catch {
      // Fall through to local store counts if Supabase schema is missing
    }
  }
  for (const id of examIds) {
    map.set(id, cbtStore.getExamAttemptCount(id));
  }
  return map;
}

function buildActiveSubjectsSummary(
  topicCounts: Array<{ topic: string; count: number }>
): StudentSubjectSummary[] {
  const countMap = new Map<string, number>();
  for (const row of topicCounts) {
    countMap.set(row.topic.trim().toLowerCase(), row.count);
  }

  const activeSubjects = adminPhase3Store
    .listSubjects()
    .filter((s) => s.status === 'active');
  const activeTopics = adminPhase3Store
    .listTopics()
    .filter((t) => t.status === 'active');

  return activeSubjects.map((sub) => {
    const subTopics = activeTopics
      .filter((t) => t.subject_id === sub.subject_id)
      .map((t) => ({
        topic_id: t.topic_id,
        name: t.name,
        slug: t.slug,
        question_count: countMap.get(t.name.trim().toLowerCase()) ?? 0,
      }));
    const totalQ = subTopics.reduce((acc, t) => acc + t.question_count, 0);
    return {
      subject_id: sub.subject_id,
      name: sub.name,
      slug: sub.slug,
      description: sub.description,
      topic_count: subTopics.length,
      question_count: totalQ,
      topics: subTopics,
    };
  });
}

function examMatchesSubject(exam: ExamCatalogItem, subject: StudentSubjectSummary): boolean {
  const keywords = [
    subject.name.toLowerCase(),
    ...subject.topics.map((t) => t.name.toLowerCase()),
  ];
  const haystack = [
    exam.exam_name,
    exam.category_name,
    ...exam.sections.map((s) => s.section_name),
  ]
    .join(' ')
    .toLowerCase();
  return keywords.some((kw) => kw.length >= 3 && haystack.includes(kw));
}

export function registerStudentPlatformRoutes(
  app: Express,
  requireAuth: MiddlewareFn,
  getAppOrigin: (req: Request) => string
): void {
  // ---- Public Homepage Aggregated Feed (Strictly Published & Zero Answer Keys) ----

  app.get('/api/student/public-home', async (_req: Request, res: Response) => {
    try {
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(),
      ]);
      const payload = await getOrSetCached<PublicHomePayload>('student:public_home', 30_000, async () => {
        const nowMs = Date.now();
        const [exams, rawCategories, topicCounts, globalCounts] = await Promise.all([
          fetchPublishedExamsSafe(),
          fetchCategoriesSafe(),
          fetchPracticeTopicsSafe(),
          isSupabaseConfigured()
            ? fetchGlobalAttemptCounts([])
            : Promise.resolve<Map<string, number> | null>(null),
        ]);

        const enrichedCategories = adminPhase3Store.enrichCategories(rawCategories);
        const categories = adminPhase3Store.filterVisibleCategories(enrichedCategories);
        const visibleCategoryIds = new Set(categories.map((c) => c.category_id));
        const visibleExams = exams.filter((e) => visibleCategoryIds.has(e.category_id));
        const resolvedCounts = globalCounts ?? (await fetchGlobalAttemptCounts(visibleExams.map((e) => e.exam_id)));
        const cards = visibleExams.map((e) => toStudentTestCard(e, resolvedCounts.get(e.exam_id) ?? 0, nowMs));
        const subjects = buildActiveSubjectsSummary(topicCounts);
        const totalApprovedQuestions = topicCounts.reduce((acc, t) => acc + t.count, 0);

        const featured = [...cards]
          .sort((a, b) => b.question_count - a.question_count || b.attempt_count_global - a.attempt_count_global)
          .slice(0, 6);
        const latest = [...cards]
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
          .slice(0, 4);

        const openLiveCards = cards.filter((c) => c.availability_state === 'open');
        const liveSorted = [...(openLiveCards.length > 0 ? openLiveCards : cards)].sort(
          (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
        );
        const folderCounts = categories.map((cat) => {
          const allowedCatIds = adminPhase3Store.getCategoryFilterIds(cat.category_id, categories);
          const matching = openLiveCards.filter((c) => allowedCatIds.has(c.category_id));
          return {
            category_id: cat.category_id,
            category_name: cat.category_name,
            description: cat.description,
            parent_category_id: cat.parent_category_id,
            display_order: cat.display_order,
            test_count: matching.length,
            question_count: matching.reduce((acc, item) => acc + item.question_count, 0),
          };
        });

        const freePool = (openLiveCards.length > 0 ? openLiveCards : cards).filter((c) => c.is_free_mock);
        const freeNinetyExamId = '33333333-3333-4333-8333-333333331090';
        const freeTests = [...freePool].sort((a, b) => {
          if (a.exam_id === freeNinetyExamId && b.exam_id !== freeNinetyExamId) return -1;
          if (b.exam_id === freeNinetyExamId && a.exam_id !== freeNinetyExamId) return 1;
          return a.exam_id.localeCompare(b.exam_id);
        });

        return {
          featured_tests: featured,
          latest_tests: latest,
          free_tests: freeTests,
          subjects,
          categories: categories.map((c) => ({
            category_id: c.category_id,
            category_name: c.category_name,
            description: c.description,
            parent_category_id: c.parent_category_id,
            display_order: c.display_order,
          })),
          stats: {
            published_tests: cards.length,
            active_subjects: subjects.length,
            approved_questions: totalApprovedQuestions,
          },
          live_tests_summary: {
            total_live_tests: openLiveCards.length,
            free_tests_count: openLiveCards.filter((c) => c.is_free_mock).length,
            paid_tests_count: openLiveCards.filter((c) => c.is_paid).length,
            folder_counts: folderCounts,
            live_tests: liveSorted.slice(0, 8),
          },
        };
      });

      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load platform catalog right now.' });
    }
  });

  // ---- Password Recovery Endpoints (Section 8) ----

  app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
    try {
      const { email } = req.body ?? {};
      if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }

      if (isSupabaseConfigured()) {
        const redirectTo = `${getAppOrigin(req)}/reset-password`;
        try {
          await supabaseStore.sendPasswordResetEmail(email, redirectTo);
        } catch {
          // Intentionally swallow to prevent account enumeration
        }
      }

      res.json({
        sent: true,
        message:
          'If an account exists for that email address, a password recovery link has been sent. Please check your inbox and spam folder.',
      });
    } catch {
      res.status(500).json({ error: 'Unable to process password recovery request.' });
    }
  });

  app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
    try {
      const { access_token, new_password } = req.body ?? {};
      if (typeof access_token !== 'string' || access_token.trim().length < 16) {
        res.status(400).json({ error: 'A valid recovery session token is required. Open the link from your reset email.' });
        return;
      }
      if (typeof new_password !== 'string' || new_password.length < 8 || new_password.length > 128) {
        res.status(400).json({ error: 'New password must be at least 8 characters long.' });
        return;
      }

      if (!isSupabaseConfigured()) {
        res.status(400).json({ error: 'Password reset requires Supabase Auth to be active.' });
        return;
      }

      const profile = await supabaseStore.updateUserPasswordWithToken(access_token.trim(), new_password);
      res.json({
        updated: true,
        email: profile.email,
        message: 'Your password has been updated successfully. You can now sign in with your new password.',
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to reset password. Please request a fresh recovery link.',
      });
    }
  });

  // ---- Student Dashboard (Server-Aggregated Real Metrics, Owner-Scoped) ----

  app.get('/api/student/dashboard', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const nowMs = Date.now();
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(),
      ]);
      const [exams, attempts, globalCounts] = await Promise.all([
        fetchPublishedExamsSafe(),
        fetchUserAttemptsSafe(user.user_id),
        isSupabaseConfigured()
          ? fetchGlobalAttemptCounts([])
          : Promise.resolve<Map<string, number> | null>(null),
        premiumStore.ensureUserHydrated(user.user_id),
      ]);

      const resolvedCounts = globalCounts ?? (await fetchGlobalAttemptCounts(exams.map((e) => e.exam_id)));
      const examCards = exams.map((e) =>
        toStudentTestCard(
          e,
          resolvedCounts.get(e.exam_id) ?? 0,
          nowMs,
          premiumStore.checkExamAccess(user, e.exam_id, e.is_published, nowMs).allowed
        )
      );
      const cardById = new Map(examCards.map((c) => [c.exam_id, c]));

      const submitted = attempts.filter((a) => a.status === 'submitted');
      const percentages = submitted
        .filter((a) => a.total_marks > 0 && a.score !== null)
        .map((a) => Math.max(0, Math.min(100, Math.round((Number(a.score) / Number(a.total_marks)) * 100))));

      const avgPct =
        percentages.length > 0
          ? Math.round(percentages.reduce((s, p) => s + p, 0) / percentages.length)
          : null;
      const bestPct = percentages.length > 0 ? Math.max(...percentages) : null;

      // Reliably compute tracked practice time only from finalized attempts with valid timestamps
      let totalMinutes = 0;
      let hasTrackedDuration = false;
      for (const att of submitted) {
        if (att.started_at && att.submitted_at) {
          const mins = Math.max(
            1,
            Math.min(
              att.duration_minutes > 0 ? att.duration_minutes : 180,
              Math.round((Date.parse(att.submitted_at) - Date.parse(att.started_at)) / 60000)
            )
          );
          if (!Number.isNaN(mins) && mins > 0) {
            totalMinutes += mins;
            hasTrackedDuration = true;
          }
        }
      }

      // Continue preparation: active accessible attempt or top open unattempted test
      const inProgress = attempts.find((a) => {
        if (a.status !== 'in_progress') return false;
        const card = cardById.get(a.exam_id);
        return Boolean(card && card.has_access);
      });
      const attemptedExamIds = new Set(attempts.map((a) => a.exam_id));
      const openTests = examCards.filter((c) => c.availability_state === 'open');
      const accessibleOpen = openTests.filter((c) => c.has_access);
      const unattemptedOpen = (accessibleOpen.length > 0 ? accessibleOpen : openTests).filter(
        (c) => !attemptedExamIds.has(c.exam_id)
      );

      let continuePrep: StudentDashboardPayload['continue_preparation'] = null;
      if (inProgress && cardById.has(inProgress.exam_id)) {
        continuePrep = {
          type: 'resume_attempt',
          attempt_id: inProgress.attempt_id,
          test: cardById.get(inProgress.exam_id)!,
          started_at: inProgress.started_at,
        };
      } else if (unattemptedOpen[0] ?? accessibleOpen[0] ?? openTests[0]) {
        continuePrep = {
          type: 'recommended_test',
          test: (unattemptedOpen[0] ?? accessibleOpen[0] ?? openTests[0])!,
        };
      }

      // Recommended tests: prioritize unattempted tests matching target_exam or lowest-scoring categories
      const targetExam = adminPhase3Store.getStudentTargetExam(user.user_id);
      const recommended = [...(unattemptedOpen.length > 0 ? unattemptedOpen : openTests)]
        .sort((a, b) => {
          const aMatchesTarget = targetExam && a.exam_name.toLowerCase().includes(targetExam.toLowerCase().split(' ')[0]) ? 1 : 0;
          const bMatchesTarget = targetExam && b.exam_name.toLowerCase().includes(targetExam.toLowerCase().split(' ')[0]) ? 1 : 0;
          if (bMatchesTarget !== aMatchesTarget) return bMatchesTarget - aMatchesTarget;
          return b.question_count - a.question_count;
        })
        .slice(0, 3);

      // Weekly progress (last 7 days including today)
      const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const today = new Date(nowMs);
      today.setHours(0, 0, 0, 0);
      const weeklyProgress: StudentDashboardPayload['weekly_progress'] = [];

      for (let offset = 6; offset >= 0; offset -= 1) {
        const d = new Date(today);
        d.setDate(today.getDate() - offset);
        const nextD = new Date(d);
        nextD.setDate(d.getDate() + 1);
        const dayAttempts = attempts.filter((a) => {
          const t = Date.parse(a.submitted_at || a.started_at);
          return !Number.isNaN(t) && t >= d.getTime() && t < nextD.getTime();
        });
        const daySubmitted = dayAttempts.filter((a) => a.status === 'submitted' && a.total_marks > 0 && a.score !== null);
        const dayAvg =
          daySubmitted.length > 0
            ? Math.round(
                daySubmitted.reduce(
                  (sum, a) => sum + Math.max(0, Math.min(100, (Number(a.score) / Number(a.total_marks)) * 100)),
                  0
                ) / daySubmitted.length
              )
            : null;
        weeklyProgress.push({
          day: dayLabels[d.getDay()],
          date: d.toISOString().slice(0, 10),
          attempts_count: dayAttempts.length,
          avg_score_pct: dayAvg,
          is_today: offset === 0,
        });
      }

      const recentActivity = attempts.slice(0, 8).map((a) => {
        const pct =
          a.status === 'submitted' && a.score !== null && a.total_marks > 0
            ? Math.max(0, Math.min(100, Math.round((Number(a.score) / Number(a.total_marks)) * 100)))
            : null;
        const reviewCheck = isReviewAllowedForExam(a.exam_id, a.status, true, nowMs);
        return {
          attempt_id: a.attempt_id,
          exam_id: a.exam_id,
          exam_name: a.exam_name,
          category_name: a.category_name,
          status: a.status,
          started_at: a.started_at,
          submitted_at: a.submitted_at,
          score: a.score,
          total_marks: a.total_marks,
          percentage: pct,
          review_allowed: reviewCheck.allowed,
        };
      });

      const referralDash = await referralStore.getStudentDashboardData(user);
      const refCfg = referralStore.getConfig();
      const origin = getAppOrigin(req).replace(/\/+$/, '');

      const payload: StudentDashboardPayload = {
        student: {
          user_id: user.user_id,
          full_name: user.full_name,
          email: user.email,
          target_exam: targetExam,
        },
        referral: {
          referral_code: referralDash.wallet.referral_code,
          share_url: `${origin}/register?ref=${encodeURIComponent(referralDash.wallet.referral_code)}`,
          coin_balance: referralDash.wallet.balance,
          lifetime_earned: referralDash.wallet.lifetime_earned,
          total_referred: referralDash.referred_friends.length,
          subscribed_referred: referralDash.referred_friends.filter((f) => f.status === 'subscribed')
            .length,
          referred_by_code: referralDash.wallet.referred_by_code,
          signup_reward_coins: refCfg.signup_reward_coins,
          up_tgt_purchase_bonus_coins: refCfg.up_tgt_purchase_bonus_coins,
          all_exam_purchase_bonus_coins: refCfg.all_exam_purchase_bonus_coins,
          is_enabled: refCfg.is_enabled,
        },
        is_new_student: attempts.length === 0,
        kpis: {
          tests_attempted: attempts.length,
          completed_tests: submitted.length,
          average_score_pct: avgPct,
          best_score_pct: bestPct,
          practice_minutes: hasTrackedDuration ? totalMinutes : null,
        },
        continue_preparation: continuePrep,
        recommended_tests: recommended,
        weekly_progress: weeklyProgress,
        recent_activity: recentActivity,
      };

      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load dashboard analytics.' });
    }
  });

  // ---- Student Test Series Listing (Published Only, Search, Filters, Sort, Pagination) ----

  app.get('/api/student/tests', async (req: AuthenticatedRequest, res: Response) => {
    try {
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(),
      ]);
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const typeFilter = typeof req.query.type === 'string' ? req.query.type.trim() : 'all';
      const pricingFilter = typeof req.query.pricing === 'string' ? req.query.pricing.trim() : 'all';
      const categoryFilter = typeof req.query.category === 'string' ? req.query.category.trim() : 'all';
      const subjectFilter = typeof req.query.subject === 'string' ? req.query.subject.trim() : 'all';
      const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'latest';
      const page = Math.max(1, Math.min(100, Number.parseInt(String(req.query.page ?? '1'), 10) || 1));
      const pageSize = Math.max(1, Math.min(24, Number.parseInt(String(req.query.pageSize ?? '9'), 10) || 9));

      const cacheKey = `student:tests:${search}|${typeFilter}|${pricingFilter}|${categoryFilter}|${subjectFilter}|${sort}|${page}|${pageSize}`;
      const basePayload = await getOrSetCached<StudentTestsListPayload>(cacheKey, 30_000, async () => {
        const nowMs = Date.now();
        const [exams, rawCategories, topicCounts, globalCounts] = await Promise.all([
          fetchPublishedExamsSafe(),
          fetchCategoriesSafe(),
          fetchPracticeTopicsSafe(),
          isSupabaseConfigured()
            ? fetchGlobalAttemptCounts([])
            : Promise.resolve<Map<string, number> | null>(null),
        ]);

        const enrichedCategories = adminPhase3Store.enrichCategories(rawCategories);
        const categories = adminPhase3Store.filterVisibleCategories(enrichedCategories);
        const visibleCategoryIds = new Set(categories.map((c) => c.category_id));
        const visibleExams = exams.filter((e) => visibleCategoryIds.has(e.category_id));
        const normalizeSlug = (val: string) =>
          val
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');

        let allowedCategoryIds: Set<string> | null = null;
        if (categoryFilter !== 'all') {
          const matchedCat = categories.find(
            (c) =>
              c.category_id === categoryFilter ||
              normalizeSlug(c.category_name) === normalizeSlug(categoryFilter)
          );
          allowedCategoryIds = matchedCat
            ? adminPhase3Store.getCategoryFilterIds(matchedCat.category_id, categories)
            : new Set<string>([categoryFilter]);
        }

        const subjects = buildActiveSubjectsSummary(topicCounts);
        const selectedSubject =
          subjectFilter !== 'all'
            ? subjects.find((s) => s.subject_id === subjectFilter || s.slug === subjectFilter)
            : undefined;

        const resolvedCounts =
          globalCounts ?? (await fetchGlobalAttemptCounts(visibleExams.map((e) => e.exam_id)));

        const filtered = visibleExams.filter((exam) => {
          if (allowedCategoryIds && !allowedCategoryIds.has(exam.category_id)) {
            return false;
          }
          if (typeFilter === 'full_length' && deriveTestType(exam) !== 'full_length') {
            return false;
          }
          if (typeFilter === 'topic_wise' && deriveTestType(exam) !== 'topic_wise') {
            return false;
          }
          if (pricingFilter === 'free' || pricingFilter === 'paid') {
            const meta = adminPhase3Store.getTestMeta(exam.exam_id, exam.is_published);
            const examIsPaid = Boolean(meta.is_paid) && Number(meta.price_inr ?? 0) > 0;
            if (pricingFilter === 'free' && examIsPaid) return false;
            if (pricingFilter === 'paid' && !examIsPaid) return false;
          }
          if (selectedSubject && !examMatchesSubject(exam, selectedSubject)) {
            return false;
          }
          if (search) {
            const hay = [
              exam.exam_name,
              exam.category_name,
              ...exam.sections.map((s) => s.section_name),
            ]
              .join(' ')
              .toLowerCase();
            if (!hay.includes(search)) return false;
          }
          return true;
        });

        const cards = filtered.map((e) => toStudentTestCard(e, resolvedCounts.get(e.exam_id) ?? 0, nowMs));

        if (sort === 'popular') {
          cards.sort((a, b) => b.attempt_count_global - a.attempt_count_global || b.question_count - a.question_count);
        } else if (sort === 'duration') {
          cards.sort((a, b) => a.duration_minutes - b.duration_minutes);
        } else {
          cards.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
        }

        const total = cards.length;
        const totalPages = Math.max(1, Math.ceil(total / pageSize));
        const safePage = Math.min(page, totalPages);
        const startIdx = (safePage - 1) * pageSize;
        const pageItems = cards.slice(startIdx, startIdx + pageSize);

        return {
          items: pageItems,
          total,
          page: safePage,
          page_size: pageSize,
          total_pages: totalPages,
          categories: categories.map((c) => {
            const idsForCount = adminPhase3Store.getCategoryFilterIds(c.category_id, categories);
            const count = visibleExams.filter((ex) => idsForCount.has(ex.category_id)).length;
            return {
              category_id: c.category_id,
              category_name: c.category_name,
              description: c.description,
              parent_category_id: c.parent_category_id,
              display_order: c.display_order,
              test_count: count,
            };
          }),
          subjects: subjects.map((s) => ({
            subject_id: s.subject_id,
            name: s.name,
            slug: s.slug,
          })),
        };
      });

      const passSummary = premiumStore.getPassSummary();

      if (req.user) {
        const nowMs = Date.now();
        const user = req.user;
        await premiumStore.ensureUserHydrated(user.user_id);
        const enriched: StudentTestsListPayload = {
          ...basePayload,
          all_access_pass: passSummary,
          has_all_access_pass: premiumStore.hasAllAccessPass(user.user_id, nowMs),
          items: basePayload.items.map((item) => ({
            ...item,
            has_access: premiumStore.checkExamAccess(user, item.exam_id, true, nowMs).allowed,
          })),
        };
        res.setHeader('Cache-Control', 'private, no-store');
        res.json(enriched);
        return;
      }

      res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=180');
      res.json({
        ...basePayload,
        all_access_pass: passSummary,
        has_all_access_pass: false,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load test series.' });
    }
  });

  // ---- Student Test Details (Zero Answer Keys, Full Eligibility Computation) ----

  app.get('/api/student/tests/:testId', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const testId = String(req.params.testId || '').trim();
      if (!testId) {
        res.status(400).json({ error: 'Valid testId is required.' });
        return;
      }

      const nowMs = Date.now();
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(),
      ]);
      const [publishedExams, allAttemptCounts, allUserAttempts] = await Promise.all([
        fetchPublishedExamsSafe(),
        isSupabaseConfigured()
          ? fetchGlobalAttemptCounts([])
          : Promise.resolve<Map<string, number> | null>(null),
        req.user ? fetchUserAttemptsSafe(req.user.user_id) : Promise.resolve<AttemptHistoryItem[]>([]),
        req.user ? premiumStore.ensureUserHydrated(req.user.user_id) : Promise.resolve(),
      ]);
      const exam = findExamByIdOrSlug(publishedExams, testId);

      if (!exam) {
        res.status(404).json({
          error: 'This test is currently unavailable or unpublished.',
          eligibility: 'unpublished' satisfies StudentTestEligibility,
        });
        return;
      }

      const meta = adminPhase3Store.getTestMeta(exam.exam_id, exam.is_published);
      const isPublished = exam.is_published && meta.status === 'published';

      // Students must not inspect draft test contents
      if (!isPublished) {
        res.status(404).json({
          error: 'This test is currently unavailable or unpublished.',
          eligibility: 'unpublished' satisfies StudentTestEligibility,
        });
        return;
      }

      let access = premiumStore.checkExamAccess(req.user, exam.exam_id, exam.is_published, nowMs);
      if (req.user && !access.allowed && access.isPaid && getCashfreeCredentials().configured) {
        const synced = await premiumStore.syncPendingCashfreeOrdersForUser(req.user, false);
        if (synced.synced_count > 0) {
          access = premiumStore.checkExamAccess(req.user, exam.exam_id, exam.is_published, nowMs);
        }
      }
      const paidTestsCount = publishedExams.filter((e) => {
        const m = adminPhase3Store.getTestMeta(e.exam_id, e.is_published);
        return Boolean(m.is_paid);
      }).length;
      const globalCount = allAttemptCounts
        ? (allAttemptCounts.get(exam.exam_id) ?? 0)
        : cbtStore.getExamAttemptCount(exam.exam_id);
      const card = toStudentTestCard(exam, globalCount, nowMs, access.allowed);

      let studentAttemptsUsed = 0;
      let activeAttemptId: string | null = null;
      let latestSubmittedAttemptId: string | null = null;
      let eligibility: StudentTestEligibility = 'available';
      let eligibilityMessage = 'Ready to begin this examination.';

      if (card.availability_state === 'upcoming') {
        eligibility = 'not_yet_available';
        eligibilityMessage = meta.start_time
          ? `This test opens on ${new Date(meta.start_time).toLocaleString()}.`
          : 'This test is scheduled for a future date.';
      } else if (card.availability_state === 'expired') {
        eligibility = 'expired';
        eligibilityMessage = meta.end_time
          ? `The testing window closed on ${new Date(meta.end_time).toLocaleString()}.`
          : 'This test window has closed.';
      } else if (!req.user) {
        eligibility = 'login_required';
        eligibilityMessage = card.is_paid
          ? `Sign in to unlock this premium mock test (₹${card.price_inr}) using a coupon code or online payment.`
          : 'Sign in with your student account to start this test and save your progress.';
      } else {
        const userAttempts = allUserAttempts.filter((a) => a.exam_id === exam.exam_id);
        studentAttemptsUsed = userAttempts.length;
        const active = userAttempts.find((a) => a.status === 'in_progress');
        const latestSubmitted = userAttempts.find((a) => a.status === 'submitted');
        activeAttemptId = access.allowed ? (active?.attempt_id ?? null) : null;
        latestSubmittedAttemptId = latestSubmitted?.attempt_id ?? null;

        if (!access.allowed) {
          eligibility = 'payment_required';
          eligibilityMessage = `Unlock this premium mock test (₹${card.price_inr}) with a coupon code or online payment to attempt it.`;
        } else if (activeAttemptId) {
          eligibility = 'in_progress';
          eligibilityMessage = 'You have an active attempt in progress. Resume where you left off.';
        } else if (meta.attempt_limit !== null && studentAttemptsUsed >= meta.attempt_limit) {
          eligibility = 'limit_reached';
          eligibilityMessage = `You have used all ${meta.attempt_limit} allowed attempt(s) for this test.`;
        } else {
          eligibility = 'available';
          eligibilityMessage =
            meta.attempt_limit !== null
              ? `${Math.max(0, meta.attempt_limit - studentAttemptsUsed)} of ${meta.attempt_limit} attempt(s) remaining.`
              : 'You are eligible to begin this examination.';
        }
      }

      const defaultInstructions = adminPhase3Store.getSettings().default_instructions;
      const payload: StudentTestDetailPayload = {
        test: {
          ...card,
          instructions: exam.instructions?.trim() || defaultInstructions,
          sections: exam.sections,
          review_policy: meta.review_policy,
        },
        eligibility,
        eligibility_message: eligibilityMessage,
        has_access: access.allowed,
        access_source: access.source,
        payments_configured: getCashfreeCredentials().configured,
        all_access_pass: premiumStore.getPassSummary(paidTestsCount),
        student_attempts_used: studentAttemptsUsed,
        active_attempt_id: activeAttemptId,
        latest_submitted_attempt_id: latestSubmittedAttemptId,
      };

      if (!req.user && payload.payments_configured) {
        res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=120');
      } else {
        res.setHeader('Cache-Control', 'private, no-store');
      }
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load test details.' });
    }
  });

  // ---- Secure Attempt-Start Handoff with Duplicate-Start Idempotency (Section 12 & 18) ----

  app.post('/api/student/tests/:testId/start', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const testId = String(req.params.testId || '').trim();
    if (!testId) {
      res.status(400).json({ error: 'Valid testId is required.' });
      return;
    }

    const lockKey = `${user.user_id}:${testId}`;
    try {
      let pending = inFlightAttemptStarts.get(lockKey);
      if (!pending) {
        pending = (async () => {
          const nowMs = Date.now();
          await Promise.all([
            adminPhase3Store.ensureHydrated(),
            premiumStore.ensureGlobalConfigHydrated(),
          ]);
          const publishedExams = await fetchPublishedExamsSafe();
          await premiumStore.ensureUserHydrated(user.user_id);
          const exam = findExamByIdOrSlug(publishedExams, testId);
          if (!exam) {
            throw new Error('This test is not published or is no longer available.');
          }

          const access = premiumStore.checkExamAccess(user, exam.exam_id, exam.is_published, nowMs);
          if (!access.allowed) {
            throw new PremiumHttpError(
              402,
              'PAYMENT_REQUIRED',
              'This is a premium mock test. Unlock it with a coupon code or online payment before starting.'
            );
          }

          const meta = adminPhase3Store.getTestMeta(exam.exam_id, exam.is_published);
          const avail = getAvailabilityState(meta.start_time, meta.end_time, nowMs);
          if (avail === 'upcoming') {
            throw new Error('This test is not yet open for attempts.');
          }
          if (avail === 'expired') {
            throw new Error('The availability window for this test has ended.');
          }
          if (exam.question_count <= 0) {
            throw new Error('This test does not have any published questions yet.');
          }

          const existingAttempts = (await fetchUserAttemptsSafe(user.user_id)).filter(
            (a) => a.exam_id === exam.exam_id
          );
          const inProgress = existingAttempts.find((a) => a.status === 'in_progress');
          if (inProgress) {
            return { attempt_id: inProgress.attempt_id, resumed: true };
          }

          if (meta.attempt_limit !== null && existingAttempts.length >= meta.attempt_limit) {
            throw new Error(`Attempt limit reached (${meta.attempt_limit} allowed for this test).`);
          }

          // Server resolves active immutable test version & creates attempt
          let session;
          try {
            session = isSupabaseConfigured()
              ? await supabaseStore.startOrResumeAttempt(user.user_id, exam.exam_id, false, user)
              : cbtStore.startOrResumeAttempt(user.user_id, exam.exam_id, false);
          } catch (err) {
            if (isSupabaseConfigured() && isSchemaMissingError(err)) {
              cbtStore.ensureProfile(user);
              session = cbtStore.startOrResumeAttempt(user.user_id, exam.exam_id, false);
            } else {
              throw err;
            }
          }
          return { attempt_id: session.attempt.attempt_id, resumed: false, rawSession: session };
        })();
        inFlightAttemptStarts.set(lockKey, pending);
      }

      const result = await pending;
      let rawSession = result.rawSession;
      if (!rawSession) {
        try {
          rawSession = isSupabaseConfigured()
            ? await supabaseStore.getAttemptSession(result.attempt_id, user.user_id, user.role === 'admin')
            : cbtStore.getAttemptSession(result.attempt_id, user.user_id, user.role === 'admin');
        } catch (err) {
          if (isSupabaseConfigured() && isSchemaMissingError(err)) {
            cbtStore.ensureProfile(user);
            rawSession = cbtStore.getAttemptSession(result.attempt_id, user.user_id, user.role === 'admin');
          } else {
            throw err;
          }
        }
      }

      const decorated = decorateAndSanitizeSession(rawSession, Date.now());
      res.status(result.resumed ? 200 : 201).json({
        attempt_id: result.attempt_id,
        resumed: result.resumed,
        session: decorated.session,
      });
    } catch (err) {
      if (err instanceof PremiumHttpError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to start examination.',
      });
    } finally {
      inFlightAttemptStarts.delete(lockKey);
    }
  });

  // ---- Practice Questions Landing (Active Subjects, Topics, Approved Question Counts) ----

  app.get('/api/student/practice', async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const [topicCounts, exams, userAttempts] = await Promise.all([
        fetchPracticeTopicsSafe(),
        fetchPublishedExamsSafe(),
        req.user ? fetchUserAttemptsSafe(req.user.user_id) : Promise.resolve<AttemptHistoryItem[]>([]),
      ]);

      const subjects = buildActiveSubjectsSummary(topicCounts);
      const filteredSubjects = search
        ? subjects.filter(
            (s) =>
              s.name.toLowerCase().includes(search) ||
              s.description.toLowerCase().includes(search) ||
              s.topics.some((t) => t.name.toLowerCase().includes(search))
          )
        : subjects;

      const topics = topicCounts
        .map((row) => {
          const resolved = adminPhase3Store.resolveSubjectForTopicName(row.topic);
          const matchingTests = exams.filter((e) => {
            const hay = `${e.exam_name} ${e.category_name} ${e.sections.map((s) => s.section_name).join(' ')}`.toLowerCase();
            return hay.includes(row.topic.toLowerCase());
          }).length;
          return {
            topic_id: resolved.topic_id || `topic-${row.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            topic_name: row.topic,
            subject_id: resolved.subject_id,
            subject_name: resolved.subject_name,
            question_count: row.count,
            matching_tests_count: matchingTests,
          };
        })
        .filter((t) => {
          if (!search) return true;
          return (
            t.topic_name.toLowerCase().includes(search) ||
            t.subject_name.toLowerCase().includes(search)
          );
        });

      const recentTopics = req.user
        ? Array.from(new Set(userAttempts.slice(0, 6).map((a) => a.category_name))).slice(0, 4)
        : [];

      const payload: StudentPracticePayload = {
        subjects: filteredSubjects,
        topics,
        recent_topics: recentTopics,
      };
      if (!req.user) {
        res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      } else {
        res.setHeader('Cache-Control', 'private, no-store');
      }
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load practice subjects and topics.' });
    }
  });

  // ---- Student Profile (Owner-Scoped, Permitted Fields Only) ----

  app.get('/api/student/profile', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
      const user = req.user!;
      const [attempts, referralDash] = await Promise.all([
        fetchUserAttemptsSafe(user.user_id),
        referralStore.getStudentDashboardData(user),
      ]);
      const refCfg = referralStore.getConfig();
      const origin = getAppOrigin(req).replace(/\/+$/, '');
      const configuredTargets = adminPhase3Store.getSettings().target_exam_options;
      const payload: StudentProfilePayload = {
        user,
        target_exam: adminPhase3Store.getStudentTargetExam(user.user_id),
        available_target_exams:
          configuredTargets && configuredTargets.length > 0 ? configuredTargets : TARGET_EXAM_OPTIONS,
        referral: {
          referral_code: referralDash.wallet.referral_code,
          share_url: `${origin}/register?ref=${encodeURIComponent(referralDash.wallet.referral_code)}`,
          coin_balance: referralDash.wallet.balance,
          lifetime_earned: referralDash.wallet.lifetime_earned,
          total_referred: referralDash.referred_friends.length,
          subscribed_referred: referralDash.referred_friends.filter((f) => f.status === 'subscribed')
            .length,
          referred_by_code: referralDash.wallet.referred_by_code,
          signup_reward_coins: refCfg.signup_reward_coins,
          up_tgt_purchase_bonus_coins: refCfg.up_tgt_purchase_bonus_coins,
          all_exam_purchase_bonus_coins: refCfg.all_exam_purchase_bonus_coins,
          is_enabled: refCfg.is_enabled,
        },
        stats: {
          tests_attempted: attempts.length,
          completed_tests: attempts.filter((a) => a.status === 'submitted').length,
        },
      };
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load profile.' });
    }
  });

  app.patch('/api/student/profile', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const body = req.body ?? {};

      // Strictly block privilege escalation or restricted field tampering
      if ('role' in body || 'status' in body || 'admin_tier' in body || 'user_id' in body) {
        res.status(403).json({ error: 'You are not permitted to modify account role or status.' });
        return;
      }

      let updatedUser = user;
      if (typeof body.full_name === 'string') {
        const trimmed = body.full_name.trim();
        if (trimmed.length < 2 || trimmed.length > 80) {
          res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
          return;
        }
        try {
          updatedUser = isSupabaseConfigured()
            ? await supabaseStore.updateProfileName(user.user_id, trimmed)
            : cbtStore.updateProfileName(user.user_id, trimmed);
        } catch (err) {
          if (isSupabaseConfigured() && isSchemaMissingError(err)) {
            cbtStore.ensureProfile(user);
            updatedUser = cbtStore.updateProfileName(user.user_id, trimmed);
          } else {
            throw err;
          }
        }
      }

      let targetExam = adminPhase3Store.getStudentTargetExam(user.user_id);
      if (typeof body.target_exam === 'string') {
        targetExam = adminPhase3Store.setStudentTargetExam(user.user_id, body.target_exam);
      }

      res.json({
        user: updatedUser,
        target_exam: targetExam,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update profile.' });
    }
  });

  // ---- Student Results Overview (Owner-Scoped, Server-Calculated Scores Only) ----

  app.get('/api/student/results', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const nowMs = Date.now();
      const attempts = await fetchUserAttemptsSafe(user.user_id);

      const payload: StudentResultsPayload = {
        attempts: attempts.map((a) => {
          const pct =
            a.status === 'submitted' && a.score !== null && a.total_marks > 0
              ? Math.max(0, Math.min(100, Math.round((Number(a.score) / Number(a.total_marks)) * 100)))
              : null;
          const reviewCheck = isReviewAllowedForExam(a.exam_id, a.status, true, nowMs);
          return {
            attempt_id: a.attempt_id,
            exam_id: a.exam_id,
            exam_name: a.exam_name,
            category_name: a.category_name,
            status: a.status,
            started_at: a.started_at,
            submitted_at: a.submitted_at,
            score: a.score,
            total_marks: a.total_marks,
            percentage: pct,
            correct_count: a.correct_count,
            incorrect_count: a.incorrect_count,
            unanswered_count: a.unanswered_count,
            duration_minutes: a.duration_minutes,
            review_allowed: reviewCheck.allowed,
            review_policy_note: reviewCheck.note,
          };
        }),
      };

      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load results.' });
    }
  });
}
