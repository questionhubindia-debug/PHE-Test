import type { Express, Response } from 'express';
import type { AdminQuestionRecord, ExamCatalogItem, ExamCategory } from '../types/database.ts';
import type {
  DailyChallengePayload,
  DailyChallengeResultSummary,
  PricingPlanSummary,
  StudentPricingPayload,
  WeeklyLeaderboardPayload,
} from '../types/student.ts';
import { adminPhase3Store } from './adminPhase3Store.ts';
import type { AuthenticatedRequest } from './authMiddleware.ts';
import { getOrSetCached } from './cache.ts';
import {
  dailyChallengeStore,
  FREE_DAILY_QUOTA,
  getIstDateAndWeekInfo,
  MAX_STREAK_BONUS,
  PAID_DAILY_QUOTA,
  pickDailyCandidateQuestions,
  pickDailyQuestionsForDate,
  POINTS_PER_CORRECT,
  STREAK_BONUS_PER_DAY,
  stripQuestionForClient,
} from './dailyChallengeStore.ts';
import { getCashfreeCredentials, premiumStore } from './premiumStore.ts';
import { referralStore } from './referralStore.ts';
import { cbtStore } from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

async function loadPricingCatalogSummary(): Promise<{
  exams: ExamCatalogItem[];
  categories: ExamCategory[];
  activeQuestionsCount: number;
}> {
  if (isSupabaseConfigured()) {
    try {
      const [exams, categories, topicCounts] = await Promise.all([
        supabaseStore.listExams(false),
        supabaseStore.listCategories(),
        supabaseStore.listPracticeTopics(),
      ]);
      const activeQuestionsCount = topicCounts.reduce((sum, t) => sum + t.count, 0);
      return { exams, categories, activeQuestionsCount };
    } catch {
      // Fallback to local store if Supabase temporarily unreachable
    }
  }
  const localQuestions = cbtStore.listAdminQuestions();
  return {
    exams: cbtStore.listExams(false),
    categories: cbtStore.listCategories(),
    activeQuestionsCount: localQuestions.filter((q) => q.is_active !== false).length,
  };
}

export async function getDailyChallengePool(dateIst: string): Promise<AdminQuestionRecord[]> {
  return getOrSetCached<AdminQuestionRecord[]>(`catalog:daily_pool:${dateIst}`, 3_600_000, async () => {
    if (isSupabaseConfigured()) {
      try {
        const stubs = await supabaseStore.listActiveQuestionStubs();
        const candidateStubs = pickDailyCandidateQuestions(dateIst, stubs, PAID_DAILY_QUOTA + 12);
        if (candidateStubs.length > 0) {
          const hydrated = await supabaseStore.hydrateQuestionsByIds(candidateStubs);
          const verified = hydrated.filter(
            (q) =>
              q.is_active !== false &&
              q.question_text?.trim().length > 5 &&
              Array.isArray(q.options) &&
              q.options.length >= 2 &&
              Boolean(q.answer_key?.correct_option_id) &&
              q.options.some((o) => o.option_id === q.answer_key.correct_option_id)
          );
          if (verified.length > 0) {
            return verified.slice(0, PAID_DAILY_QUOTA);
          }
        }
      } catch {
        // Fallback to local store below
      }
    }
    return pickDailyQuestionsForDate(dateIst, cbtStore.listAdminQuestions(), PAID_DAILY_QUOTA);
  });
}

export async function warmDailyChallengeCache(): Promise<void> {
  try {
    const istInfo = getIstDateAndWeekInfo();
    await Promise.all([
      dailyChallengeStore.ensureHydrated(),
      getDailyChallengePool(istInfo.date_ist),
    ]);
  } catch {
    // Non-fatal background cache warm-up
  }
}

export function registerEngagementRoutes(app: Express): void {
  // 1. Live Pricing Plans + Catalog Stats + Current User Subscription Status
  app.get('/api/student/pricing', async (req: AuthenticatedRequest, res: Response) => {
    try {
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(),
        referralStore.ensureHydrated(),
        req.user ? premiumStore.ensureUserHydrated(req.user.user_id) : Promise.resolve(),
      ]);

      const basePricing = await getOrSetCached(
        'student:pricing_base',
        60_000,
        async () => {
          const { exams, categories, activeQuestionsCount } = await loadPricingCatalogSummary();
          const visibleCategories = adminPhase3Store.filterVisibleCategories(
            adminPhase3Store.enrichCategories(categories)
          );
          const visibleCatIds = new Set(visibleCategories.map((c) => c.category_id));

          const published = exams.filter((e) => {
            const meta = adminPhase3Store.getTestMeta(e.exam_id, e.is_published);
            return e.is_published && meta.status === 'published' && visibleCatIds.has(e.category_id);
          });

          const paidTests = published.filter((e) => {
            const meta = adminPhase3Store.getTestMeta(e.exam_id, e.is_published);
            return Boolean(meta.is_paid);
          });
          const freeTests = published.length - paidTests.length;

          // Count UP TGT subfolders cleanly
          const catById = new Map(visibleCategories.map((c) => [c.category_id, c]));
          const topicWiseParent = visibleCategories.find((c) =>
            /topic\s*wise/i.test(c.category_name)
          );
          const fullMockFolder = visibleCategories.find((c) =>
            /full\s*mock/i.test(c.category_name)
          );
          const practiceSetFolder = visibleCategories.find((c) =>
            /practice\s*set/i.test(c.category_name)
          );
          const topicSubfolders = topicWiseParent
            ? visibleCategories.filter((c) => c.parent_category_id === topicWiseParent.category_id)
            : [];
          const topicSubIds = new Set([
            ...(topicWiseParent ? [topicWiseParent.category_id] : []),
            ...topicSubfolders.map((c) => c.category_id),
          ]);

          let topicWiseCount = 0;
          let fullMockCount = 0;
          let practiceSetCount = 0;
          const singlePrices: number[] = [];

          for (const e of published) {
            const meta = adminPhase3Store.getTestMeta(e.exam_id, e.is_published);
            if (meta.is_paid && Number(meta.price_inr) > 0) {
              singlePrices.push(Math.round(Number(meta.price_inr)));
            }
            if (topicSubIds.has(e.category_id)) {
              topicWiseCount += 1;
            } else if (fullMockFolder && e.category_id === fullMockFolder.category_id) {
              fullMockCount += 1;
            } else if (practiceSetFolder && e.category_id === practiceSetFolder.category_id) {
              practiceSetCount += 1;
            } else {
              const catName = catById.get(e.category_id)?.category_name || '';
              if (/full\s*mock/i.test(catName)) fullMockCount += 1;
              else if (/practice/i.test(catName)) practiceSetCount += 1;
              else topicWiseCount += 1;
            }
          }

          const singleTestPrice = singlePrices.length > 0 ? Math.min(...singlePrices) : 21;
          const upTgtPass = premiumStore.getPassConfig();
          const allExamPass = premiumStore.getAllExamPassConfig();

          const plans: PricingPlanSummary[] = [
            {
              plan_id: 'free',
              short_name: 'Free Starter',
              name: 'Free Starter Plan',
              tagline:
                'Start practicing bilingual Physical Education CBT tests and join the Weekly Leaderboard at ₹0.',
              price_inr: 0,
              mrp_inr: 0,
              validity_days: null,
              validity_label: 'Free Forever',
              is_active: true,
              daily_challenge_quota: FREE_DAILY_QUOTA,
              exam_scope_label: `${freeTests} Free Sample Mocks + Practice MCQs`,
              highlights: [
                `Access all ${freeTests} free UP TGT sample mock tests`,
                `Daily ${FREE_DAILY_QUOTA} Questions Challenge (EN + हिन्दी)`,
                'Weekly Leaderboard rank & streak tracking',
                'Instant post-submission score & bilingual explanations',
                'Pay-per-test option (₹' + singleTestPrice + '/test) anytime',
              ],
              checkout_scope: 'free',
            },
            {
              plan_id: 'up_tgt_pass',
              short_name: 'UP TGT Pass',
              name: upTgtPass.name,
              tagline: upTgtPass.tagline,
              price_inr: upTgtPass.price_inr,
              mrp_inr: upTgtPass.mrp_inr,
              validity_days: upTgtPass.validity_days,
              validity_label: upTgtPass.validity_days ? `${upTgtPass.validity_days} Days Validity` : 'Lifetime Access',
              is_active: upTgtPass.is_active,
              is_popular: true,
              daily_challenge_quota: PAID_DAILY_QUOTA,
              exam_scope_label: `All ${published.length} UP TGT Tests (${topicWiseCount} Topic + ${fullMockCount} Full + ${practiceSetCount} Practice)`,
              highlights: [
                `Unlock all ${published.length} live UP TGT CBT tests (${activeQuestionsCount.toLocaleString('en-IN')}+ MCQs)`,
                `All ${topicSubfolders.length || 8} Topic-Wise folders, Full Mock Tests & Practice Sets`,
                `Daily ${PAID_DAILY_QUOTA} Questions Challenge (2x Free quota + 2x leaderboard potential)`,
                'Verified +3 / -1 UP TGT negative-marking analytics',
                'Bilingual English & हिन्दी switcher + Pause & Resume',
              ],
              checkout_scope: 'all_access',
            },
            {
              plan_id: 'all_exam_pass',
              short_name: 'All Exam Test Pass',
              name: allExamPass.name,
              tagline: allExamPass.tagline,
              price_inr: allExamPass.price_inr,
              mrp_inr: allExamPass.mrp_inr,
              validity_days: allExamPass.validity_days,
              validity_label: allExamPass.validity_days ? `${allExamPass.validity_days} Days Validity` : 'Lifetime Access',
              is_active: allExamPass.is_active,
              daily_challenge_quota: PAID_DAILY_QUOTA,
              exam_scope_label: 'UP TGT + UP PGT, LT Grade, UGC NET, KVS/NVS/DSSSB/EMRS & B.P.Ed.',
              highlights: [
                'Everything inside UP TGT Complete Pass unlocked immediately',
                'Automatic access to all new UP PGT, LT Grade & UGC NET Paper 2 series',
                'Includes upcoming KVS, NVS, DSSSB PET, EMRS & RPSC PTI test folders',
                `Daily ${PAID_DAILY_QUOTA} Questions Challenge (2x quota) & Pro Leaderboard badge`,
                'Priority syllabus updates, full bilingual solutions & analytics',
              ],
              checkout_scope: 'all_access',
            },
          ];

          return {
            plans,
            single_test_price_inr: singleTestPrice,
            payments_configured: getCashfreeCredentials().configured,
            catalog_stats: {
              published_tests: published.length,
              free_tests: freeTests,
              paid_tests: paidTests.length,
              topic_wise_tests: topicWiseCount,
              full_mock_tests: fullMockCount,
              practice_set_tests: practiceSetCount,
              total_questions: activeQuestionsCount,
              topic_subfolders: topicSubfolders.length || 8,
            },
          };
        },
        300_000
      );

      const userSub = premiumStore.getUserPlanStatus(req.user ?? null);
      const referralConfig = referralStore.getConfig();

      const payload: StudentPricingPayload = {
        ...basePricing,
        user_subscription: {
          ...userSub,
          coin_balance: req.user ? referralStore.getWalletBalance(req.user.user_id) : 0,
          allow_partial_coin_discount:
            referralConfig.is_enabled && referralConfig.allow_partial_coin_discount,
        },
      };

      res.setHeader(
        'Cache-Control',
        req.user ? 'private, no-store' : 'public, s-maxage=30, stale-while-revalidate=180'
      );
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load pricing plans right now.' });
    }
  });

  // 2. Daily Questions Challenge — 10 Questions for Free/Guest, 20 Questions for Paid Subscribers
  app.get('/api/student/daily-challenge', async (req: AuthenticatedRequest, res: Response) => {
    try {
      await Promise.all([
        premiumStore.ensureGlobalConfigHydrated(),
        req.user ? premiumStore.ensureUserHydrated(req.user.user_id) : Promise.resolve(),
        dailyChallengeStore.ensureHydrated(),
      ]);

      const istInfo = getIstDateAndWeekInfo();
      const userSub = premiumStore.getUserPlanStatus(req.user ?? null);
      const quota = userSub.is_paid_member ? PAID_DAILY_QUOTA : FREE_DAILY_QUOTA;

      const fullDailyPool = await getDailyChallengePool(istInfo.date_ist);
      const allowedQuestions = fullDailyPool.slice(0, quota);
      const lockedBonusCount = Math.max(0, fullDailyPool.length - allowedQuestions.length);

      const existingSub = req.user
        ? dailyChallengeStore.getUserSubmissionForDate(req.user.user_id, istInfo.date_ist)
        : null;

      let todaySubmission: DailyChallengeResultSummary | null = null;
      if (existingSub) {
        const graded = dailyChallengeStore.gradeQuestions({
          questions: fullDailyPool.slice(0, existingSub.quota_used),
          answers: existingSub.answers,
          isPaidMember: existingSub.tier === 'paid',
          dateIst: existingSub.date_ist,
          timeTakenSeconds: existingSub.time_taken_seconds,
          priorStreakIfNew: 1,
          isOfficialRanked: true,
        });
        todaySubmission = dailyChallengeStore.buildSubmissionResultSummary(
          existingSub,
          graded.review,
          istInfo.date_ist
        );
      }

      const streakInfo = req.user
        ? dailyChallengeStore.getUserStreakInfo(req.user.user_id, istInfo.date_ist)
        : { current_streak: 0, best_streak: 0 };

      const board = dailyChallengeStore.getWeeklyLeaderboard(
        istInfo.week_key,
        istInfo.date_ist,
        req.user?.user_id ?? null
      );

      const payload: DailyChallengePayload = {
        date_ist: istInfo.date_ist,
        date_label: istInfo.date_label,
        week_key: istInfo.week_key,
        week_label: istInfo.week_label,
        is_signed_in: userSub.is_signed_in,
        is_paid_member: userSub.is_paid_member,
        active_plan_name: userSub.active_plan_name,
        quota: allowedQuestions.length,
        free_quota: FREE_DAILY_QUOTA,
        paid_quota: PAID_DAILY_QUOTA,
        locked_bonus_count: lockedBonusCount,
        already_submitted_today: Boolean(existingSub),
        current_streak: streakInfo.current_streak,
        best_streak: streakInfo.best_streak,
        // Strictly omit correct_option_id and explanation before submission
        questions: allowedQuestions.map((q, idx) => stripQuestionForClient(q, idx)),
        today_submission: todaySubmission,
        top_leaderboard_preview: board.entries.slice(0, 5),
      };

      res.setHeader('Cache-Control', 'private, no-store');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load today’s Daily Challenge.' });
    }
  });

  // 3. Submit Daily Challenge — Server-Side Grading, Quota Enforcement & Weekly Leaderboard Sync
  app.post('/api/student/daily-challenge/submit', async (req: AuthenticatedRequest, res: Response) => {
    try {
      await Promise.all([
        premiumStore.ensureGlobalConfigHydrated(),
        req.user ? premiumStore.ensureUserHydrated(req.user.user_id) : Promise.resolve(),
        dailyChallengeStore.ensureHydrated(),
      ]);

      const rawAnswers = req.body?.answers;
      if (!rawAnswers || typeof rawAnswers !== 'object' || Array.isArray(rawAnswers)) {
        res.status(400).json({ error: 'answers object is required.' });
        return;
      }

      const sanitizedAnswers: Record<string, string> = {};
      for (const [qId, optId] of Object.entries(rawAnswers as Record<string, unknown>).slice(0, 30)) {
        if (typeof qId === 'string' && typeof optId === 'string' && qId.trim() && optId.trim()) {
          sanitizedAnswers[qId.trim()] = optId.trim();
        }
      }

      const timeTakenRaw = Number(req.body?.time_taken_seconds ?? 0);
      const timeTakenSeconds = Number.isFinite(timeTakenRaw)
        ? Math.max(0, Math.min(7200, Math.round(timeTakenRaw)))
        : 0;

      const istInfo = getIstDateAndWeekInfo();
      const userSub = premiumStore.getUserPlanStatus(req.user ?? null);
      const quota = userSub.is_paid_member ? PAID_DAILY_QUOTA : FREE_DAILY_QUOTA;

      const fullDailyPool = await getDailyChallengePool(istInfo.date_ist);
      const allowedQuestions = fullDailyPool.slice(0, quota);

      if (allowedQuestions.length === 0) {
        res.status(404).json({ error: 'No active questions available for today’s challenge.' });
        return;
      }

      // Authenticated user: record official submission once per IST day toward Weekly Leaderboard
      if (req.user) {
        const outcome = await dailyChallengeStore.recordOfficialSubmission({
          user: req.user,
          isPaidMember: userSub.is_paid_member,
          dateIst: istInfo.date_ist,
          weekKey: istInfo.week_key,
          questions: allowedQuestions,
          answers: sanitizedAnswers,
          timeTakenSeconds,
        });

        const summary = dailyChallengeStore.buildSubmissionResultSummary(
          outcome.submission,
          outcome.review,
          istInfo.date_ist
        );
        res.status(outcome.alreadySubmitted ? 200 : 201).json(summary);
        return;
      }

      // Guest user: still grade server-side and return full bilingual explanations (unranked)
      const graded = dailyChallengeStore.gradeQuestions({
        questions: allowedQuestions,
        answers: sanitizedAnswers,
        isPaidMember: false,
        dateIst: istInfo.date_ist,
        timeTakenSeconds,
        priorStreakIfNew: 1,
        isOfficialRanked: false,
      });

      const guestSummary: DailyChallengeResultSummary = {
        date_ist: istInfo.date_ist,
        is_official_ranked: false,
        is_paid_member: false,
        quota_used: allowedQuestions.length,
        total_questions: allowedQuestions.length,
        attempted_count: graded.attempted_count,
        correct_count: graded.correct_count,
        incorrect_count: graded.incorrect_count,
        skipped_count: graded.skipped_count,
        accuracy_pct: graded.accuracy_pct,
        points_earned: graded.points_earned,
        streak_bonus: 0,
        total_points_awarded: graded.points_earned,
        time_taken_seconds: timeTakenSeconds,
        submitted_at: new Date().toISOString(),
        current_streak: 0,
        weekly_rank: null,
        weekly_points: 0,
        review: graded.review,
      };

      res.json(guestSummary);
    } catch {
      res.status(500).json({ error: 'Unable to grade your Daily Challenge right now.' });
    }
  });

  // 4. Weekly Leaderboard (Monday–Sunday IST, Zero PII)
  app.get('/api/student/leaderboard/weekly', async (req: AuthenticatedRequest, res: Response) => {
    try {
      await Promise.all([
        premiumStore.ensureGlobalConfigHydrated(),
        req.user ? premiumStore.ensureUserHydrated(req.user.user_id) : Promise.resolve(),
        dailyChallengeStore.ensureHydrated(),
      ]);

      const istInfo = getIstDateAndWeekInfo();
      const userSub = premiumStore.getUserPlanStatus(req.user ?? null);
      const board = dailyChallengeStore.getWeeklyLeaderboard(
        istInfo.week_key,
        istInfo.date_ist,
        req.user?.user_id ?? null
      );
      const todayCompleted = Boolean(
        req.user && dailyChallengeStore.getUserSubmissionForDate(req.user.user_id, istInfo.date_ist)
      );

      const payload: WeeklyLeaderboardPayload = {
        week_key: istInfo.week_key,
        week_label: istInfo.week_label,
        week_start_ist: istInfo.week_start_ist,
        week_end_ist: istInfo.week_end_ist,
        resets_in_label: istInfo.resets_in_label,
        total_participants: board.total_participants,
        entries: board.entries,
        current_user_entry: board.current_user_entry,
        is_signed_in: userSub.is_signed_in,
        is_paid_member: userSub.is_paid_member,
        today_completed: todayCompleted,
        scoring_rules: {
          points_per_correct: POINTS_PER_CORRECT,
          streak_bonus_per_day: STREAK_BONUS_PER_DAY,
          max_streak_bonus: MAX_STREAK_BONUS,
          free_daily_questions: FREE_DAILY_QUOTA,
          paid_daily_questions: PAID_DAILY_QUOTA,
        },
      };

      res.setHeader('Cache-Control', 'private, no-store');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load the Weekly Leaderboard right now.' });
    }
  });
}
