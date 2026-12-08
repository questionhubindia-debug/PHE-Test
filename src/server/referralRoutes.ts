import type { Express, NextFunction, Request, Response } from 'express';
import type { Profile } from '../types/database.ts';
import type { StudentReferralPayload } from '../types/student.ts';
import { adminPhase3Store } from './adminPhase3Store.ts';
import { getAppOrigin, type AuthenticatedRequest } from './authMiddleware.ts';
import { PremiumHttpError, premiumStore } from './premiumStore.ts';
import {
  normalizeReferralCode,
  ReferralHttpError,
  referralStore,
} from './referralStore.ts';
import { cbtStore } from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

type MiddlewareFn = (req: AuthenticatedRequest, res: Response, next: NextFunction) => void;

function getClientIp(req: Request): string {
  const fwd = (req.headers['x-forwarded-for'] as string) || '';
  return (fwd.split(',')[0] || req.ip || 'unknown').trim();
}

function sendErr(res: Response, err: unknown, fallback: string): void {
  if (err instanceof ReferralHttpError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  if (err instanceof PremiumHttpError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  res.status(400).json({ error: err instanceof Error ? err.message : fallback });
}

export function registerStudentReferralRoutes(app: Express, requireAuth: MiddlewareFn): void {
  // 1. Public referral code validation (used on /register?ref=CODE to show referrer first name & welcome bonus)
  app.get('/api/referrals/validate/:code', async (req: Request, res: Response) => {
    try {
      await referralStore.ensureHydrated();
      const raw = String(req.params.code || '');
      const resolved = referralStore.resolveReferralCode(raw);
      const cfg = referralStore.getConfig();
      res.json({
        valid: resolved.valid && cfg.is_enabled,
        code: resolved.code,
        referrer_name: resolved.valid ? resolved.referrer_name : null,
        welcome_bonus_coins: cfg.is_enabled ? cfg.welcome_bonus_coins : 0,
        is_enabled: cfg.is_enabled,
      });
    } catch {
      res.status(500).json({ error: 'Unable to validate referral code.' });
    }
  });

  // 2. Public & authenticated Refer & Earn overview (/refer)
  app.get('/api/student/referrals', async (req: AuthenticatedRequest, res: Response) => {
    try {
      await Promise.all([
        referralStore.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(),
        req.user ? premiumStore.ensureUserHydrated(req.user.user_id) : Promise.resolve(),
      ]);

      const cfg = referralStore.getConfig();
      const upTgt = premiumStore.getPassConfig();
      const allExam = premiumStore.getAllExamPassConfig();
      const userSub = premiumStore.getUserPlanStatus(req.user ?? null);
      const origin = getAppOrigin(req).replace(/\/+$/, '');

      if (!req.user) {
        const guestPayload: StudentReferralPayload = {
          is_signed_in: false,
          config: cfg,
          wallet: {
            referral_code: '',
            share_url: `${origin}/register`,
            balance: 0,
            lifetime_earned: 0,
            lifetime_spent: 0,
            signup_coins_earned: 0,
            purchase_coins_earned: 0,
            signup_cap_remaining: cfg.max_signup_coins_cap,
            referred_by_code: null,
            referred_by_name: null,
          },
          active_plan: {
            plan_id: userSub.active_plan_id,
            plan_name: userSub.active_plan_name,
            expires_at: userSub.expires_at,
          },
          redeem_targets: [
            {
              plan_id: 'up_tgt_pass',
              name: upTgt.name,
              short_name: 'UP TGT Pass',
              coins_required: Math.max(1, Math.round(upTgt.price_inr)),
              price_inr: Math.max(1, Math.round(upTgt.price_inr)),
              validity_label: upTgt.validity_days ? `${upTgt.validity_days} Days` : 'Lifetime',
              already_owned: false,
            },
            {
              plan_id: 'all_exam_pass',
              name: allExam.name,
              short_name: 'All Exam Test Pass',
              coins_required: Math.max(1, Math.round(allExam.price_inr)),
              price_inr: Math.max(1, Math.round(allExam.price_inr)),
              validity_label: allExam.validity_days ? `${allExam.validity_days} Days` : 'Lifetime',
              already_owned: false,
            },
          ],
          stats: {
            total_referred: 0,
            subscribed_referred: 0,
          },
          referred_friends: [],
          transactions: [],
        };
        res.setHeader('Cache-Control', 'private, no-store');
        res.json(guestPayload);
        return;
      }

      const dashboard = await referralStore.getStudentDashboardData(req.user);
      const signupCapRemaining =
        cfg.max_signup_coins_cap > 0
          ? Math.max(0, cfg.max_signup_coins_cap - dashboard.wallet.signup_coins_earned)
          : 999999;

      const payload: StudentReferralPayload = {
        is_signed_in: true,
        config: cfg,
        wallet: {
          referral_code: dashboard.wallet.referral_code,
          share_url: `${origin}/register?ref=${encodeURIComponent(dashboard.wallet.referral_code)}`,
          balance: dashboard.wallet.balance,
          lifetime_earned: dashboard.wallet.lifetime_earned,
          lifetime_spent: dashboard.wallet.lifetime_spent,
          signup_coins_earned: dashboard.wallet.signup_coins_earned,
          purchase_coins_earned: dashboard.wallet.purchase_coins_earned,
          signup_cap_remaining: signupCapRemaining,
          referred_by_code: dashboard.wallet.referred_by_code,
          referred_by_name: dashboard.referred_by_name,
        },
        active_plan: {
          plan_id: userSub.active_plan_id,
          plan_name: userSub.active_plan_name,
          expires_at: userSub.expires_at,
        },
        redeem_targets: [
          {
            plan_id: 'up_tgt_pass',
            name: upTgt.name,
            short_name: 'UP TGT Pass',
            coins_required: Math.max(1, Math.round(upTgt.price_inr)),
            price_inr: Math.max(1, Math.round(upTgt.price_inr)),
            validity_label: upTgt.validity_days ? `${upTgt.validity_days} Days` : 'Lifetime',
            already_owned:
              userSub.active_plan_id === 'up_tgt_pass' ||
              userSub.active_plan_id === 'all_exam_pass',
          },
          {
            plan_id: 'all_exam_pass',
            name: allExam.name,
            short_name: 'All Exam Test Pass',
            coins_required: Math.max(1, Math.round(allExam.price_inr)),
            price_inr: Math.max(1, Math.round(allExam.price_inr)),
            validity_label: allExam.validity_days ? `${allExam.validity_days} Days` : 'Lifetime',
            already_owned: userSub.active_plan_id === 'all_exam_pass',
          },
        ],
        stats: {
          total_referred: dashboard.referred_friends.length,
          subscribed_referred: dashboard.referred_friends.filter((f) => f.status === 'subscribed')
            .length,
        },
        referred_friends: dashboard.referred_friends,
        transactions: dashboard.transactions,
      };

      res.setHeader('Cache-Control', 'private, no-store');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load Refer & Earn wallet right now.' });
    }
  });

  // 3. Claim a referral code post-OAuth/login for newly created accounts (<=24h old, not previously attributed)
  app.post('/api/student/referrals/claim', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const rawCode = typeof req.body?.referral_code === 'string' ? req.body.referral_code : '';
      const clean = normalizeReferralCode(rawCode);
      if (!clean) {
        res.status(400).json({ error: 'Enter a valid referral code.' });
        return;
      }

      const outcome = await referralStore.recordReferralOnSignup({
        newUser: user,
        referralCodeRaw: clean,
        clientIp: getClientIp(req),
        enforceFreshAccountWindow: true,
      });

      if (!outcome.applied) {
        res.status(400).json({ error: outcome.message });
        return;
      }

      res.json(outcome);
    } catch (err) {
      sendErr(res, err, 'Unable to apply referral code.');
    }
  });

  // 4. Redeem Coins for a 100% Free Subscription Pass (UP TGT Pass or All Exam Test Pass)
  app.post('/api/student/referrals/redeem-pass', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const rawPlan = req.body?.plan_id;
      const planId: 'up_tgt_pass' | 'all_exam_pass' =
        rawPlan === 'all_exam_pass' ? 'all_exam_pass' : 'up_tgt_pass';

      await Promise.all([
        referralStore.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(),
        premiumStore.ensureUserHydrated(user.user_id),
      ]);

      const outcome = await premiumStore.redeemPassWithCoins({
        user,
        planId,
      });

      res.status(201).json({
        unlocked: true,
        order_id: outcome.order.order_id,
        entitlement_id: outcome.entitlement.entitlement_id,
        plan_id: planId,
        coins_spent: outcome.coins_spent,
        balance_after: outcome.balance_after,
        message: `${outcome.pass_name} unlocked for free using ${outcome.coins_spent} Coins!`,
      });
    } catch (err) {
      sendErr(res, err, 'Unable to redeem coins for this subscription.');
    }
  });
}

export function registerAdminReferralRoutes(app: Express, requireAdmin: MiddlewareFn): void {
  // 5. Admin Refer & Earn Overview
  app.get('/api/admin/referrals/overview', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const overview = await referralStore.getAdminOverview();
      res.setHeader('Cache-Control', 'private, no-store');
      res.json(overview);
    } catch {
      res.status(500).json({ error: 'Unable to load referral program overview.' });
    }
  });

  // 6. Admin Update Refer & Earn Settings
  app.patch('/api/admin/referrals/config', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const updated = await referralStore.updateConfig({
        is_enabled: typeof body.is_enabled === 'boolean' ? body.is_enabled : undefined,
        signup_reward_coins:
          body.signup_reward_coins !== undefined ? Number(body.signup_reward_coins) : undefined,
        welcome_bonus_coins:
          body.welcome_bonus_coins !== undefined ? Number(body.welcome_bonus_coins) : undefined,
        up_tgt_purchase_bonus_coins:
          body.up_tgt_purchase_bonus_coins !== undefined
            ? Number(body.up_tgt_purchase_bonus_coins)
            : undefined,
        all_exam_purchase_bonus_coins:
          body.all_exam_purchase_bonus_coins !== undefined
            ? Number(body.all_exam_purchase_bonus_coins)
            : undefined,
        single_test_purchase_bonus_coins:
          body.single_test_purchase_bonus_coins !== undefined
            ? Number(body.single_test_purchase_bonus_coins)
            : undefined,
        max_signup_coins_cap:
          body.max_signup_coins_cap !== undefined ? Number(body.max_signup_coins_cap) : undefined,
        allow_partial_coin_discount:
          typeof body.allow_partial_coin_discount === 'boolean'
            ? body.allow_partial_coin_discount
            : undefined,
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'referral.config_update',
        resource_type: 'referral_config',
        resource_id: 'global',
        metadata: {
          is_enabled: updated.is_enabled,
          signup_reward_coins: updated.signup_reward_coins,
          up_tgt_purchase_bonus_coins: updated.up_tgt_purchase_bonus_coins,
          all_exam_purchase_bonus_coins: updated.all_exam_purchase_bonus_coins,
        },
      });
      await adminPhase3Store.flushRemoteConfig();

      res.json({ config: updated });
    } catch (err) {
      sendErr(res, err, 'Unable to update referral settings.');
    }
  });

  // 7. Admin Manual Coin Adjustment (Credit/Debit specific student wallet)
  app.post('/api/admin/referrals/adjust-coins', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { user_id, email, delta, reason } = req.body ?? {};
      let target: Profile | null = null;
      if (typeof user_id === 'string' && user_id.trim()) {
        target = isSupabaseConfigured()
          ? await supabaseStore.getProfileById(user_id.trim())
          : cbtStore.getProfileById(user_id.trim());
      } else if (typeof email === 'string' && email.trim()) {
        const needle = email.trim().toLowerCase();
        if (isSupabaseConfigured()) {
          const { profiles } = await supabaseStore.listAllProfilesAndAttempts();
          target = profiles.find((p) => p.email.toLowerCase() === needle) ?? null;
        } else {
          target = cbtStore.getProfileByEmail(needle);
        }
      }

      if (!target) {
        res.status(404).json({ error: 'Student account not found.' });
        return;
      }

      const result = await referralStore.adminAdjustCoins({
        targetUser: target,
        delta: Number(delta),
        reason: typeof reason === 'string' ? reason : 'Admin coin adjustment',
        actorEmail: req.user!.email,
      });

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'referral.coins_adjust',
        resource_type: 'referral_wallet',
        resource_id: target.user_id,
        metadata: { delta: result.tx.delta, balance_after: result.wallet.balance },
      });
      await adminPhase3Store.flushRemoteConfig();

      res.json(result);
    } catch (err) {
      sendErr(res, err, 'Unable to adjust student coins.');
    }
  });

  // 8. Admin Sync All Users' Referral IDs (Backfill every registered account + mirror to SQL tables)
  app.post('/api/admin/referrals/sync-all-users', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const outcome = await referralStore.provisionMissingWalletsForAllUsers();
      await referralStore.flushRemote();

      adminPhase3Store.logAudit({
        actor_id: req.user!.user_id,
        actor_name: req.user!.full_name,
        actor_email: req.user!.email,
        action: 'referral.sync_all_users',
        resource_type: 'referral_wallet',
        resource_id: 'all',
        metadata: outcome,
      });
      await adminPhase3Store.flushRemoteConfig();

      res.json(outcome);
    } catch (err) {
      sendErr(res, err, 'Unable to sync user referral IDs.');
    }
  });
}
