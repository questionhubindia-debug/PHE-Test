import type { Express, NextFunction, Request, Response } from 'express';
import type { ExamCatalogItem, Profile } from '../types/database.ts';
import type { StudentEntitlementsPayload, SubscribedTestItem } from '../types/student.ts';
import { adminPhase3Store } from './adminPhase3Store.ts';
import { getAppOrigin, type AuthenticatedRequest } from './authMiddleware.ts';
import { invalidateCatalogCaches } from './cache.ts';
import {
  getCashfreeCredentials,
  PremiumHttpError,
  premiumStore,
} from './premiumStore.ts';
import { cbtStore } from './store.ts';
import { deriveTestType, toExamSlug } from './studentRoutes.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

type MiddlewareFn = (req: AuthenticatedRequest, res: Response, next: NextFunction) => void;

function isSchemaMissingError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes('schema cache') || msg.includes('does not exist') || msg.includes('pgrst205');
}

async function fetchPublishedExamsSafe(): Promise<ExamCatalogItem[]> {
  try {
    const exams = isSupabaseConfigured()
      ? await supabaseStore.listExams(false)
      : cbtStore.listExams(false);
    return exams.filter((e) => {
      const meta = adminPhase3Store.getTestMeta(e.exam_id, e.is_published);
      return e.is_published && meta.status === 'published';
    });
  } catch (err) {
    if (isSupabaseConfigured() && isSchemaMissingError(err)) {
      return cbtStore.listExams(false);
    }
    throw err;
  }
}

function getClientIp(req: Request): string {
  const fwd = (req.headers['x-forwarded-for'] as string) || '';
  return (fwd.split(',')[0] || req.ip || 'unknown').trim();
}

function resolveCheckoutTarget(
  publishedExams: ExamCatalogItem[],
  scopeRaw: unknown,
  examIdRaw: unknown,
  planIdRaw?: unknown
): {
  scope: 'single_test' | 'all_access';
  planId: 'up_tgt_pass' | 'all_exam_pass' | null;
  passName: string | null;
  exam: ExamCatalogItem | null;
  baseAmountInr: number;
} {
  const scope = scopeRaw === 'all_access' ? 'all_access' : 'single_test';
  if (scope === 'all_access') {
    const planId: 'up_tgt_pass' | 'all_exam_pass' =
      planIdRaw === 'all_exam_pass' ? 'all_exam_pass' : 'up_tgt_pass';
    const pass = premiumStore.getPassConfigByPlan(planId);
    if (!pass.is_active) {
      throw new PremiumHttpError(400, 'PASS_DISABLED', `${pass.name} is currently unavailable.`);
    }
    return {
      scope: 'all_access',
      planId,
      passName: pass.name,
      exam: null,
      baseAmountInr: Math.max(1, Math.round(pass.price_inr)),
    };
  }

  const examNeedle = typeof examIdRaw === 'string' ? examIdRaw.trim().toLowerCase() : '';
  if (!examNeedle) {
    throw new PremiumHttpError(400, 'EXAM_ID_REQUIRED', 'exam_id is required for single-test checkout.');
  }
  const exam = publishedExams.find((e) => e.exam_id.toLowerCase() === examNeedle) ?? null;
  if (!exam) {
    throw new PremiumHttpError(404, 'EXAM_NOT_FOUND', 'This mock test is not published or available.');
  }
  const meta = adminPhase3Store.getTestMeta(exam.exam_id, exam.is_published);
  if (!meta.is_paid || Number(meta.price_inr ?? 0) <= 0) {
    throw new PremiumHttpError(400, 'TEST_IS_FREE', 'This mock test is already free to attempt.');
  }
  return {
    scope: 'single_test',
    planId: null,
    passName: null,
    exam,
    baseAmountInr: Math.max(1, Math.round(Number(meta.price_inr ?? 1))),
  };
}

function sendError(res: Response, err: unknown, fallback: string): void {
  if (err instanceof PremiumHttpError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  res.status(400).json({ error: err instanceof Error ? err.message : fallback });
}

export function registerStudentPremiumRoutes(app: Express, requireAuth: MiddlewareFn): void {
  // 1. Authenticated student's entitlements, unlocked tests, orders & pass info
  app.get('/api/student/entitlements', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(),
        premiumStore.ensureUserHydrated(user.user_id),
      ]);
      if (getCashfreeCredentials().configured) {
        await premiumStore.syncPendingCashfreeOrdersForUser(user, false);
      }
      const published = await fetchPublishedExamsSafe();
      const paidTestsCount = published.filter((e) => {
        const meta = adminPhase3Store.getTestMeta(e.exam_id, e.is_published);
        return Boolean(meta.is_paid);
      }).length;
      const { hasAllAccessPass, examIds } = premiumStore.getUnlockedExamIdSet(user.user_id);
      const activeEnts = premiumStore.getActiveEntitlementsForUser(user.user_id);
      const orders = premiumStore.listStudentOrders(user.user_id);

      const allAccessEnt = activeEnts.find((e) => e.scope === 'all_access') ?? null;
      const singleEntByExam = new Map<string, (typeof activeEnts)[number]>();
      for (const ent of activeEnts) {
        if (ent.scope === 'single_test' && ent.exam_id && !singleEntByExam.has(ent.exam_id)) {
          singleEntByExam.set(ent.exam_id, ent);
        }
      }

      const subscribedTests: SubscribedTestItem[] = [];
      for (const exam of published) {
        const meta = adminPhase3Store.getTestMeta(exam.exam_id, exam.is_published);
        const directEnt = singleEntByExam.get(exam.exam_id);
        const viaBatch = Boolean(allAccessEnt && meta.is_paid && meta.included_in_pass !== false);
        if (!directEnt && !viaBatch) continue;
        const chosenEnt = directEnt ?? allAccessEnt!;
        const source: SubscribedTestItem['access_source'] = directEnt
          ? (directEnt.source === 'coupon' ||
            directEnt.source === 'admin_grant' ||
            directEnt.source === 'referral_coins'
              ? directEnt.source
              : 'purchased')
          : allAccessEnt?.source === 'referral_coins'
            ? 'referral_coins'
            : 'all_access_pass';
        subscribedTests.push({
          exam_id: exam.exam_id,
          slug: toExamSlug(exam.exam_name),
          exam_name: exam.exam_name,
          category_name: exam.category_name || 'Physical Education',
          test_type: deriveTestType(exam),
          question_count: exam.question_count,
          duration_minutes: exam.duration_minutes,
          total_marks: exam.total_marks,
          language: meta.language,
          access_source: source,
          granted_at: chosenEnt.granted_at,
          expires_at: chosenEnt.expires_at,
          coupon_code: chosenEnt.coupon_code,
        });
      }

      const payload: StudentEntitlementsPayload = {
        has_all_access_pass: hasAllAccessPass,
        unlocked_exam_ids: Array.from(examIds),
        payments_configured: getCashfreeCredentials().configured,
        pass_config: premiumStore.getPassSummary(paidTestsCount),
        subscribed_tests: subscribedTests,
        entitlements: activeEnts.map((e) => ({
          entitlement_id: e.entitlement_id,
          scope: e.scope,
          exam_id: e.exam_id,
          exam_name: e.exam_name ?? null,
          source: e.source,
          coupon_code: e.coupon_code,
          granted_at: e.granted_at,
          expires_at: e.expires_at,
        })),
        orders: orders.slice(0, 30).map((o) => ({
          order_id: o.order_id,
          scope: o.scope,
          exam_id: o.exam_id,
          exam_name: o.exam_name,
          final_amount_inr: Math.round(o.final_amount_paise / 100),
          coupon_code: o.coupon_code,
          gateway: o.gateway,
          status: o.status,
          created_at: o.created_at,
          paid_at: o.paid_at,
        })),
      };
      res.setHeader('Cache-Control', 'private, no-store');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load entitlements.' });
    }
  });

  // 2. Validate a coupon code server-side (rate-limited, never trusts client prices)
  app.post('/api/student/coupons/validate', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(),
        premiumStore.ensureUserHydrated(user.user_id),
      ]);
      premiumStore.assertCouponRateLimit(user.user_id, getClientIp(req));
      const { code, scope, exam_id, plan_id } = req.body ?? {};
      if (typeof code !== 'string' || !code.trim()) {
        res.status(400).json({ error: 'Enter a coupon code to validate.' });
        return;
      }

      const published = await fetchPublishedExamsSafe();
      const target = resolveCheckoutTarget(published, scope, exam_id, plan_id);
      const { result } = premiumStore.evaluateCouponForTarget({
        code,
        userId: user.user_id,
        scope: target.scope,
        examId: target.exam?.exam_id ?? null,
        baseAmountInr: target.baseAmountInr,
      });

      res.json(result);
    } catch (err) {
      sendError(res, err, 'Unable to validate coupon code.');
    }
  });

  // 3. Atomically redeem a 100%-discount coupon code to unlock access
  app.post('/api/student/coupons/redeem', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(),
        premiumStore.ensureUserHydrated(user.user_id),
      ]);
      premiumStore.assertCouponRateLimit(user.user_id, getClientIp(req));
      const { code, scope, exam_id, plan_id } = req.body ?? {};
      if (typeof code !== 'string' || !code.trim()) {
        res.status(400).json({ error: 'Coupon code is required.' });
        return;
      }

      const published = await fetchPublishedExamsSafe();
      const target = resolveCheckoutTarget(published, scope, exam_id, plan_id);
      const outcome = await premiumStore.redeemZeroCostCoupon({
        user,
        code,
        scope: target.scope,
        examId: target.exam?.exam_id ?? null,
        examName: target.exam?.exam_name ?? null,
        baseAmountInr: target.baseAmountInr,
        planId: target.planId,
      });

      res.status(201).json({
        unlocked: true,
        order_id: outcome.order.order_id,
        entitlement_id: outcome.entitlement.entitlement_id,
        scope: outcome.entitlement.scope,
        exam_id: outcome.entitlement.exam_id,
        coupon_code: outcome.validation.code,
        message:
          outcome.entitlement.scope === 'all_access'
            ? `${target.passName || 'Pass'} unlocked! You now have full test access and 20 Daily Challenge questions.`
            : `${target.exam?.exam_name ?? 'Mock test'} unlocked successfully!`,
      });
    } catch (err) {
      sendError(res, err, 'Unable to redeem coupon code.');
    }
  });

  // 4. Create server-authoritative Cashfree PG v3 checkout order
  app.post('/api/student/payments/create-order', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(),
        premiumStore.ensureUserHydrated(user.user_id),
      ]);
      const { scope, exam_id, plan_id, coupon_code, use_coins, customer_phone } = req.body ?? {};
      const published = await fetchPublishedExamsSafe();
      const target = resolveCheckoutTarget(published, scope, exam_id, plan_id);

      const { order, payment_session_id, cashfree_mode } = await premiumStore.createCashfreeOrder({
        user,
        scope: target.scope,
        examId: target.exam?.exam_id ?? null,
        examSlug: target.exam ? toExamSlug(target.exam.exam_name) : null,
        examName: target.exam?.exam_name ?? target.passName ?? null,
        baseAmountInr: target.baseAmountInr,
        couponCode: typeof coupon_code === 'string' ? coupon_code : null,
        useCoins: Boolean(use_coins),
        customerPhone: typeof customer_phone === 'string' ? customer_phone : null,
        appOrigin: getAppOrigin(req),
        planId: target.planId,
      });

      res.status(201).json({
        order_id: order.order_id,
        cashfree_order_id: order.cashfree_order_id!,
        payment_session_id,
        cashfree_mode,
        amount_paise: order.final_amount_paise,
        currency: order.currency,
        scope: order.scope,
        exam_id: order.exam_id,
        exam_name: order.exam_name,
        coupon_code: order.coupon_code,
        coins_used: order.coins_used ?? 0,
      });
    } catch (err) {
      sendError(res, err, 'Unable to initialize Cashfree payment order.');
    }
  });

  // 5. Server-to-server Cashfree order verification & entitlement unlock
  app.post('/api/student/payments/verify', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      await premiumStore.ensureUserHydrated(user.user_id);
      const { order_id, cashfree_order_id } = req.body ?? {};
      if (typeof cashfree_order_id !== 'string' || !cashfree_order_id.trim()) {
        res.status(400).json({ error: 'cashfree_order_id is required to verify payment.' });
        return;
      }

      const result = await premiumStore.verifyAndCheckCashfreeOrder({
        user,
        orderId: typeof order_id === 'string' && order_id.trim() ? order_id.trim() : null,
        cashfreeOrderId: cashfree_order_id.trim(),
      });

      if (!result.paid || !result.entitlement) {
        res.status(402).json({
          verified: false,
          paid: false,
          status: result.status,
          error: 'Payment is not marked as PAID on Cashfree yet. If you just paid, click Verify Payment Status in a few seconds.',
        });
        return;
      }

      res.json({
        verified: true,
        paid: true,
        order_id: result.order?.order_id ?? order_id ?? cashfree_order_id,
        entitlement_id: result.entitlement.entitlement_id,
        scope: result.entitlement.scope,
        exam_id: result.entitlement.exam_id,
        message:
          result.entitlement.scope === 'all_access'
            ? 'Payment verified! All-Access Pass is now active on your account.'
            : `${result.order?.exam_name ?? 'Mock test'} unlocked! You can start the exam right away.`,
      });
    } catch (err) {
      sendError(res, err, 'Payment verification failed.');
    }
  });

  // 5b. Poll / check specific Cashfree order status directly via Cashfree PG API
  app.post('/api/student/payments/check-status', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      await premiumStore.ensureUserHydrated(user.user_id);
      const { order_id, cashfree_order_id } = req.body ?? {};
      if (typeof cashfree_order_id !== 'string' || !cashfree_order_id.trim()) {
        res.status(400).json({ error: 'cashfree_order_id is required.' });
        return;
      }

      const result = await premiumStore.verifyAndCheckCashfreeOrder({
        user,
        orderId: typeof order_id === 'string' && order_id.trim() ? order_id.trim() : null,
        cashfreeOrderId: cashfree_order_id.trim(),
      });

      res.json({
        paid: result.paid,
        status: result.status,
        order_id: result.order?.order_id ?? null,
        entitlement_id: result.entitlement?.entitlement_id ?? null,
        scope: result.entitlement?.scope ?? null,
        exam_id: result.entitlement?.exam_id ?? null,
        message: result.paid
          ? result.entitlement?.scope === 'all_access'
            ? 'Payment confirmed! All-Access Pass is now active.'
            : `${result.order?.exam_name ?? 'Mock test'} unlocked! You can start the exam right away.`
          : 'Payment not confirmed yet on Cashfree.',
      });
    } catch (err) {
      sendError(res, err, 'Unable to check payment status.');
    }
  });

  // 5c. Sync pending Cashfree orders belonging to this signed-in student
  app.post('/api/student/payments/sync', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      await premiumStore.ensureUserHydrated(user.user_id, true);
      const cfOrderId =
        typeof req.body?.cashfree_order_id === 'string' ? req.body.cashfree_order_id.trim() : '';
      let extraSynced = 0;
      if (cfOrderId) {
        const direct = await premiumStore
          .verifyAndCheckCashfreeOrder({ user, cashfreeOrderId: cfOrderId })
          .catch(() => ({ paid: false }));
        if (direct.paid) extraSynced = 1;
      }
      const { synced_count } = await premiumStore.syncPendingCashfreeOrdersForUser(user, true);
      const { hasAllAccessPass, examIds } = premiumStore.getUnlockedExamIdSet(user.user_id);
      res.json({
        synced_count: Math.max(synced_count, extraSynced),
        has_all_access_pass: hasAllAccessPass,
        unlocked_exam_ids: Array.from(examIds),
      });
    } catch (err) {
      sendError(res, err, 'Unable to sync Cashfree payments.');
    }
  });

  // 6. Server-to-Server Cashfree Webhook (constant-time Base64 HMAC on timestamp + raw body)
  app.post('/api/webhooks/cashfree', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sig = String(req.headers['x-webhook-signature'] || '');
      const ts = String(req.headers['x-webhook-timestamp'] || '');
      if (!sig || !ts) {
        res.status(400).json({ error: 'Missing Cashfree webhook signature headers.' });
        return;
      }
      const rawBuf = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
      const result = await premiumStore.handleCashfreeWebhook(rawBuf, sig, ts);
      res.json({ ok: true, ...result });
    } catch (err) {
      sendError(res, err, 'Webhook processing error.');
    }
  });
}

export function registerAdminPremiumRoutes(app: Express, requireAdmin: MiddlewareFn): void {
  // List coupons, pass config, orders, entitlements, and Cashfree readiness
  app.get('/api/admin/premium/overview', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(true),
        premiumStore.hydrateAllUsersFromSupabase(true),
      ]);
      const { orders, entitlements, redemptions } = premiumStore.listAllOrdersAndEntitlements();
      res.json({
        payments_configured: getCashfreeCredentials().configured,
        pass_config: premiumStore.getPassConfig(),
        all_exam_pass_config: premiumStore.getAllExamPassConfig(),
        coupons: premiumStore.listCoupons(),
        orders,
        entitlements,
        redemptions,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load monetization overview.' });
    }
  });

  app.patch('/api/admin/premium/pass-config', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await premiumStore.ensureGlobalConfigHydrated();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const patch = {
        name: typeof body.name === 'string' ? body.name : undefined,
        tagline: typeof body.tagline === 'string' ? body.tagline : undefined,
        price_inr: body.price_inr !== undefined ? Number(body.price_inr) : undefined,
        mrp_inr: body.mrp_inr !== undefined ? Number(body.mrp_inr) : undefined,
        validity_days:
          body.validity_days === null
            ? null
            : body.validity_days !== undefined
              ? Number(body.validity_days)
              : undefined,
        is_active: typeof body.is_active === 'boolean' ? body.is_active : undefined,
      };
      const updated =
        body.plan_id === 'all_exam_pass'
          ? premiumStore.updateAllExamPassConfig(patch)
          : premiumStore.updatePassConfig(patch);

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'premium.pass_update',
        resource_type: 'pass_config',
        resource_id: updated.pass_id,
        metadata: { price_inr: updated.price_inr, mrp_inr: updated.mrp_inr, is_active: updated.is_active },
      });

      await Promise.all([
        premiumStore.flushGlobalConfig(),
        adminPhase3Store.flushRemoteConfig(),
      ]);
      invalidateCatalogCaches();
      res.json({ pass_config: updated });
    } catch (err) {
      sendError(res, err, 'Unable to update pass pricing.');
    }
  });

  app.post('/api/admin/premium/coupons', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await premiumStore.ensureGlobalConfigHydrated();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const coupon = premiumStore.createCoupon({
        code: String(body.code ?? ''),
        description: typeof body.description === 'string' ? body.description : '',
        discount_type: body.discount_type === 'flat' ? 'flat' : 'percent',
        discount_value: Number(body.discount_value ?? 0),
        scope:
          body.scope === 'single_test' || body.scope === 'all_access' ? body.scope : 'any',
        exam_ids: Array.isArray(body.exam_ids) ? body.exam_ids.map(String) : [],
        max_uses:
          body.max_uses === null || body.max_uses === undefined || body.max_uses === ''
            ? null
            : Number(body.max_uses),
        per_user_limit: body.per_user_limit ? Number(body.per_user_limit) : 1,
        expires_at: typeof body.expires_at === 'string' && body.expires_at ? body.expires_at : null,
        is_active: body.is_active !== false,
        created_by: req.user!.email,
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'coupon.create',
        resource_type: 'coupon',
        resource_id: coupon.coupon_id,
        metadata: {
          code: coupon.code,
          discount_type: coupon.discount_type,
          discount_value: coupon.discount_value,
          scope: coupon.scope,
        },
      });

      await Promise.all([
        premiumStore.flushGlobalConfig(),
        adminPhase3Store.flushRemoteConfig(),
      ]);
      res.status(201).json({ coupon });
    } catch (err) {
      sendError(res, err, 'Unable to create coupon.');
    }
  });

  app.patch('/api/admin/premium/coupons/:couponId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await premiumStore.ensureGlobalConfigHydrated();
      const couponId = String(req.params.couponId);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const coupon = premiumStore.updateCoupon(couponId, {
        description: typeof body.description === 'string' ? body.description : undefined,
        discount_type: body.discount_type === 'flat' || body.discount_type === 'percent' ? body.discount_type : undefined,
        discount_value: body.discount_value !== undefined ? Number(body.discount_value) : undefined,
        scope: body.scope === 'any' || body.scope === 'single_test' || body.scope === 'all_access' ? body.scope : undefined,
        max_uses:
          body.max_uses === null
            ? null
            : body.max_uses !== undefined && body.max_uses !== ''
              ? Number(body.max_uses)
              : undefined,
        per_user_limit: body.per_user_limit !== undefined ? Number(body.per_user_limit) : undefined,
        expires_at: body.expires_at !== undefined ? (String(body.expires_at || '') || null) : undefined,
        is_active: typeof body.is_active === 'boolean' ? body.is_active : undefined,
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'coupon.update',
        resource_type: 'coupon',
        resource_id: coupon.coupon_id,
        metadata: { code: coupon.code, is_active: coupon.is_active },
      });

      await Promise.all([
        premiumStore.flushGlobalConfig(),
        adminPhase3Store.flushRemoteConfig(),
      ]);
      res.json({ coupon });
    } catch (err) {
      sendError(res, err, 'Unable to update coupon.');
    }
  });

  app.delete('/api/admin/premium/coupons/:couponId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await premiumStore.ensureGlobalConfigHydrated();
      const couponId = String(req.params.couponId);
      premiumStore.deleteCoupon(couponId);
      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'coupon.delete',
        resource_type: 'coupon',
        resource_id: couponId,
      });
      await Promise.all([
        premiumStore.flushGlobalConfig(),
        adminPhase3Store.flushRemoteConfig(),
      ]);
      res.json({ deleted: true, coupon_id: couponId });
    } catch (err) {
      sendError(res, err, 'Unable to delete coupon.');
    }
  });

  app.post('/api/admin/premium/entitlements/grant', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      await premiumStore.ensureGlobalConfigHydrated();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const scope = body.scope === 'all_access' ? 'all_access' : 'single_test';
      const userId = typeof body.user_id === 'string' && body.user_id.trim() ? body.user_id.trim() : undefined;
      const userEmail = typeof body.email === 'string' && body.email.trim() ? body.email.trim() : undefined;

      let validityDays: number | null | undefined = undefined;
      if (body.validity_days === null || body.validity_days === '') {
        validityDays = null;
      } else if (body.validity_days !== undefined) {
        const parsed = Math.round(Number(body.validity_days));
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 3650) {
          res.status(400).json({ error: 'Validity days must be between 1 and 3650 (or leave empty for Lifetime).' });
          return;
        }
        validityDays = parsed;
      }

      if (scope === 'single_test') {
        const requestedExamIds = Array.isArray(body.exam_ids)
          ? Array.from(
              new Set(
                body.exam_ids
                  .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
                  .map((id) => id.trim())
              )
            ).slice(0, 50)
          : typeof body.exam_id === 'string' && body.exam_id.trim()
            ? [body.exam_id.trim()]
            : [];

        if (requestedExamIds.length === 0) {
          res.status(400).json({ error: 'Select at least one mock test when granting single-test access.' });
          return;
        }

        const exams = isSupabaseConfigured()
          ? await supabaseStore.listExams(true)
          : cbtStore.listExams(true);
        const examMap = new Map(exams.map((e) => [e.exam_id, e]));

        const granted = [];
        for (const examId of requestedExamIds) {
          const found = examMap.get(examId);
          if (!found) {
            res.status(404).json({ error: 'One or more selected exams could not be found.' });
            return;
          }
          const ent = await premiumStore.grantManualEntitlement({
            userId,
            userEmail,
            scope: 'single_test',
            examId: found.exam_id,
            examName: found.exam_name,
            validityDays,
            grantedBy: req.user!.email,
          });
          granted.push(ent);
          adminPhase3Store.logAudit({
            actor_id: req.user!.user_id,
            actor_name: req.user!.full_name,
            actor_email: req.user!.email,
            action: 'entitlement.grant',
            resource_type: 'entitlement',
            resource_id: ent.entitlement_id,
            metadata: {
              student_email: ent.user_email ?? '',
              scope: ent.scope,
              exam_id: ent.exam_id,
            },
          });
        }
        await adminPhase3Store.flushRemoteConfig();
        res.status(201).json({ entitlement: granted[0], entitlements: granted });
        return;
      }

      const entitlement = await premiumStore.grantManualEntitlement({
        userId,
        userEmail,
        scope: 'all_access',
        examId: null,
        examName: null,
        validityDays,
        grantedBy: req.user!.email,
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'entitlement.grant',
        resource_type: 'entitlement',
        resource_id: entitlement.entitlement_id,
        metadata: {
          student_email: entitlement.user_email ?? '',
          scope: entitlement.scope,
          exam_id: entitlement.exam_id,
        },
      });
      await adminPhase3Store.flushRemoteConfig();
      res.status(201).json({ entitlement, entitlements: [entitlement] });
    } catch (err) {
      sendError(res, err, 'Unable to grant access.');
    }
  });

  app.patch(
    '/api/admin/premium/entitlements/:entitlementId',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = String(req.params.entitlementId);
        const body = (req.body ?? {}) as Record<string, unknown>;
        const patch: { expires_at?: string | null; validity_days?: number | null; is_revoked?: boolean } = {};

        if (typeof body.is_revoked === 'boolean') {
          patch.is_revoked = body.is_revoked;
        }
        if (body.validity_days === null) {
          patch.validity_days = null;
        } else if (body.validity_days !== undefined && body.validity_days !== '') {
          const days = Math.round(Number(body.validity_days));
          if (!Number.isFinite(days) || days < 1 || days > 3650) {
            res.status(400).json({ error: 'Validity days must be between 1 and 3650.' });
            return;
          }
          patch.validity_days = days;
        } else if (body.expires_at !== undefined) {
          if (body.expires_at === null || body.expires_at === '') {
            patch.expires_at = null;
          } else if (typeof body.expires_at === 'string' && !Number.isNaN(Date.parse(body.expires_at))) {
            patch.expires_at = new Date(body.expires_at).toISOString();
          } else {
            res.status(400).json({ error: 'Provide a valid expiry date.' });
            return;
          }
        }

        const updated = await premiumStore.updateEntitlement(id, patch);
        adminPhase3Store.logAudit({
          actor_id: req.user!.user_id,
          actor_name: req.user!.full_name,
          actor_email: req.user!.email,
          action:
            patch.is_revoked === false
              ? 'entitlement.restore'
              : patch.is_revoked === true
                ? 'entitlement.revoke'
                : 'entitlement.update',
          resource_type: 'entitlement',
          resource_id: id,
          metadata: {
            student_email: updated.user_email ?? '',
            scope: updated.scope,
            is_revoked: updated.is_revoked,
            expires_at: updated.expires_at ?? 'lifetime',
          },
        });
        await adminPhase3Store.flushRemoteConfig();
        res.json({ entitlement: updated });
      } catch (err) {
        sendError(res, err, 'Unable to update subscription.');
      }
    }
  );

  app.delete(
    '/api/admin/premium/entitlements/:entitlementId',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = String(req.params.entitlementId);
        const revoked = await premiumStore.revokeEntitlement(id);
        adminPhase3Store.logAudit({
          actor_id: req.user!.user_id,
          actor_name: req.user!.full_name,
          actor_email: req.user!.email,
          action: 'entitlement.revoke',
          resource_type: 'entitlement',
          resource_id: id,
          metadata: { student_email: revoked.user_email ?? '', scope: revoked.scope },
        });
        await adminPhase3Store.flushRemoteConfig();
        res.json({ entitlement: revoked });
      } catch (err) {
        sendError(res, err, 'Unable to revoke entitlement.');
      }
    }
  );
}
