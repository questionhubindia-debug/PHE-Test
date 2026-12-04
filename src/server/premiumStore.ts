import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AllAccessPassConfig,
  CouponDiscountType,
  CouponRecord,
  CouponRedemptionRecord,
  CouponScope,
  PaymentOrderRecord,
  UserEntitlementRecord,
} from '../types/admin.ts';
import type { Profile } from '../types/database.ts';
import type { AccessSource, AllAccessPassSummary, CouponValidationResult } from '../types/student.ts';
import { adminPhase3Store } from './adminPhase3Store.ts';
import { cbtStore } from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

interface PremiumPersistedState {
  pass_config: AllAccessPassConfig;
  coupons: CouponRecord[];
  orders: PaymentOrderRecord[];
  entitlements: UserEntitlementRecord[];
  redemptions: CouponRedemptionRecord[];
}

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'kinesis-data')
  : path.resolve(process.cwd(), 'data');
const PREMIUM_FILE = path.resolve(DATA_DIR, 'premium-store.json');

if (!PREMIUM_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid premium store path');
}

function buildDefaultState(): PremiumPersistedState {
  const now = new Date().toISOString();
  return {
    pass_config: {
      pass_id: 'all_access_pe_pro',
      name: 'Physical Education Pro — All-Access Pass',
      tagline:
        'Unlock all 20+ bilingual TGT, PGT, KVS, NVS, DSSSB & UGC NET PDF mock tests in real NTA CBT format.',
      price_inr: 299,
      mrp_inr: 999,
      validity_days: 365,
      is_active: true,
      updated_at: now,
    },
    coupons: [
      {
        coupon_id: '11111111-1111-4111-8111-111111110100',
        code: 'TPEFREE100',
        description: '100% Free Launch Unlock — Unlock any Mock Test or All-Access Pass',
        discount_type: 'percent',
        discount_value: 100,
        scope: 'any',
        exam_ids: [],
        max_uses: 500,
        per_user_limit: 5,
        used_count: 0,
        expires_at: null,
        is_active: true,
        created_by: 'system',
        created_at: now,
        updated_at: now,
      },
      {
        coupon_id: '11111111-1111-4111-8111-111111110050',
        code: 'PE50',
        description: '50% Launch Discount on Mock Tests & All-Access Pass',
        discount_type: 'percent',
        discount_value: 50,
        scope: 'any',
        exam_ids: [],
        max_uses: 1000,
        per_user_limit: 5,
        used_count: 0,
        expires_at: null,
        is_active: true,
        created_by: 'system',
        created_at: now,
        updated_at: now,
      },
    ],
    orders: [],
    entitlements: [],
    redemptions: [],
  };
}

function timingSafeHexEquals(expectedHex: string, providedHex: string): boolean {
  const cleanExpected = expectedHex.trim().toLowerCase();
  const cleanProvided = providedHex.trim().toLowerCase();
  if (!cleanExpected || !cleanProvided || cleanExpected.length !== cleanProvided.length) {
    return false;
  }
  const a = Buffer.from(cleanExpected, 'utf8');
  const b = Buffer.from(cleanProvided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function normalizeCouponCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
}

export function getRazorpayCredentials(): {
  configured: boolean;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
} {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return {
    configured: Boolean(keyId && keySecret),
    keyId,
    keySecret,
    webhookSecret,
  };
}

export class PremiumHttpError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

class PremiumStore {
  private state: PremiumPersistedState;
  private locks = new Map<string, Promise<unknown>>();
  private couponAttempts = new Map<string, number[]>();
  private rzpSyncTimestamps = new Map<string, number>();

  constructor() {
    this.state = this.load();
  }

  private load(): PremiumPersistedState {
    try {
      if (fs.existsSync(PREMIUM_FILE)) {
        const raw = fs.readFileSync(PREMIUM_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PremiumPersistedState>;
        const defaults = buildDefaultState();
        return {
          pass_config: { ...defaults.pass_config, ...(parsed.pass_config ?? {}) },
          coupons: Array.isArray(parsed.coupons) ? parsed.coupons : defaults.coupons,
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
          entitlements: Array.isArray(parsed.entitlements) ? parsed.entitlements : [],
          redemptions: Array.isArray(parsed.redemptions) ? parsed.redemptions : [],
        };
      }
    } catch {
      // Fallback to fresh defaults if file is unreadable
    }
    const fresh = buildDefaultState();
    this.save(fresh);
    return fresh;
  }

  private save(state = this.state): void {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmpFile = `${PREMIUM_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
      fs.renameSync(tmpFile, PREMIUM_FILE);
    } catch {
      // Ignore write failures in read-only runtimes
    }
  }

  private async runWithLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(key) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    const wrapped = next.then(
      () => undefined,
      () => undefined
    );
    this.locks.set(key, wrapped);
    try {
      return await next;
    } finally {
      if (this.locks.get(key) === wrapped) {
        this.locks.delete(key);
      }
    }
  }

  // Sliding window rate limiter to prevent coupon brute-force enumeration
  public assertCouponRateLimit(userId: string, clientIp: string): void {
    const key = `${userId}:${clientIp || 'unknown'}`;
    const now = Date.now();
    const windowMs = 10 * 60 * 1000; // 10 minutes
    const maxAttempts = 15;
    const recent = (this.couponAttempts.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxAttempts) {
      throw new PremiumHttpError(
        429,
        'COUPON_RATE_LIMITED',
        'Too many coupon verification attempts. Please wait a few minutes and try again.'
      );
    }
    recent.push(now);
    this.couponAttempts.set(key, recent);
    if (this.couponAttempts.size > 500) {
      const firstKey = this.couponAttempts.keys().next().value;
      if (firstKey !== undefined) this.couponAttempts.delete(firstKey);
    }
  }

  // ---- Pass Configuration ----

  public getPassSummary(paidTestsCount?: number): AllAccessPassSummary {
    const cfg = this.state.pass_config;
    return {
      pass_id: cfg.pass_id,
      name: cfg.name,
      tagline: cfg.tagline,
      price_inr: cfg.price_inr,
      mrp_inr: cfg.mrp_inr,
      validity_days: cfg.validity_days,
      is_active: cfg.is_active,
      paid_tests_count: paidTestsCount,
    };
  }

  public getPassConfig(): AllAccessPassConfig {
    return this.state.pass_config;
  }

  public updatePassConfig(patch: Partial<Omit<AllAccessPassConfig, 'pass_id' | 'updated_at'>>): AllAccessPassConfig {
    const cur = this.state.pass_config;
    const nextPrice =
      typeof patch.price_inr === 'number' && Number.isFinite(patch.price_inr)
        ? Math.max(1, Math.round(patch.price_inr))
        : cur.price_inr;
    const nextMrp =
      typeof patch.mrp_inr === 'number' && Number.isFinite(patch.mrp_inr)
        ? Math.max(nextPrice, Math.round(patch.mrp_inr))
        : Math.max(nextPrice, cur.mrp_inr);

    this.state.pass_config = {
      ...cur,
      name: typeof patch.name === 'string' && patch.name.trim() ? patch.name.trim().slice(0, 120) : cur.name,
      tagline:
        typeof patch.tagline === 'string' && patch.tagline.trim()
          ? patch.tagline.trim().slice(0, 240)
          : cur.tagline,
      price_inr: nextPrice,
      mrp_inr: nextMrp,
      validity_days:
        patch.validity_days === null
          ? null
          : typeof patch.validity_days === 'number' && patch.validity_days > 0
            ? Math.round(patch.validity_days)
            : cur.validity_days,
      is_active: typeof patch.is_active === 'boolean' ? patch.is_active : cur.is_active,
      updated_at: new Date().toISOString(),
    };
    this.save();
    return this.state.pass_config;
  }

  // ---- Entitlement Checks (Authoritative Server Gate) ----

  public getActiveEntitlementsForUser(userId: string, nowMs = Date.now()): UserEntitlementRecord[] {
    return this.state.entitlements.filter((e) => {
      if (e.user_id !== userId || e.is_revoked) return false;
      if (e.expires_at) {
        const expMs = Date.parse(e.expires_at);
        if (!Number.isNaN(expMs) && expMs <= nowMs) return false;
      }
      return true;
    });
  }

  public hasAllAccessPass(userId: string, nowMs = Date.now()): boolean {
    return this.getActiveEntitlementsForUser(userId, nowMs).some((e) => e.scope === 'all_access');
  }

  public getUnlockedExamIdSet(userId: string, nowMs = Date.now()): {
    hasAllAccessPass: boolean;
    examIds: Set<string>;
  } {
    const active = this.getActiveEntitlementsForUser(userId, nowMs);
    const hasAll = active.some((e) => e.scope === 'all_access');
    const examIds = new Set<string>();
    for (const ent of active) {
      if (ent.scope === 'single_test' && ent.exam_id) {
        examIds.add(ent.exam_id);
      }
    }
    return { hasAllAccessPass: hasAll, examIds };
  }

  public checkExamAccess(
    user: Profile | undefined | null,
    examId: string,
    isPublished: boolean,
    nowMs = Date.now()
  ): { allowed: boolean; source: AccessSource | null; isPaid: boolean; priceInr: number } {
    const meta = adminPhase3Store.getTestMeta(examId, isPublished);
    const isPaid = Boolean(meta.is_paid) && Number(meta.price_inr ?? 0) > 0;
    const priceInr = isPaid ? Math.max(1, Number(meta.price_inr ?? 1)) : 0;

    if (user?.role === 'admin') {
      return { allowed: true, source: 'admin', isPaid, priceInr };
    }
    if (!isPaid) {
      return { allowed: true, source: 'free', isPaid: false, priceInr: 0 };
    }
    if (!user) {
      return { allowed: false, source: null, isPaid: true, priceInr };
    }

    const active = this.getActiveEntitlementsForUser(user.user_id, nowMs);
    const direct = active.find((e) => e.scope === 'single_test' && e.exam_id === examId);
    if (direct) {
      return { allowed: true, source: direct.source, isPaid: true, priceInr };
    }
    if (meta.included_in_pass !== false) {
      const passEnt = active.find((e) => e.scope === 'all_access');
      if (passEnt) {
        return { allowed: true, source: 'all_access_pass', isPaid: true, priceInr };
      }
    }
    return { allowed: false, source: null, isPaid: true, priceInr };
  }

  // ---- Server-Computed Pricing & Coupon Evaluation ----

  public evaluateCouponForTarget(input: {
    code: string;
    userId: string;
    scope: 'single_test' | 'all_access';
    examId?: string | null;
    baseAmountInr: number;
    nowMs?: number;
  }): { coupon: CouponRecord; result: CouponValidationResult } {
    const nowMs = input.nowMs ?? Date.now();
    const cleanCode = normalizeCouponCode(input.code);
    if (!cleanCode) {
      throw new PremiumHttpError(400, 'INVALID_COUPON', 'Enter a valid coupon code.');
    }

    const coupon = this.state.coupons.find((c) => c.code.toUpperCase() === cleanCode);
    if (!coupon || !coupon.is_active) {
      throw new PremiumHttpError(404, 'COUPON_NOT_FOUND', 'This coupon code is invalid or inactive.');
    }

    if (coupon.expires_at) {
      const expMs = Date.parse(coupon.expires_at);
      if (!Number.isNaN(expMs) && nowMs > expMs) {
        throw new PremiumHttpError(400, 'COUPON_EXPIRED', 'This coupon code has expired.');
      }
    }

    if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
      throw new PremiumHttpError(400, 'COUPON_EXHAUSTED', 'This coupon has reached its maximum usage limit.');
    }

    const userRedemptions = this.state.redemptions.filter(
      (r) => r.user_id === input.userId && r.coupon_id === coupon.coupon_id
    ).length;
    if (userRedemptions >= coupon.per_user_limit) {
      throw new PremiumHttpError(
        400,
        'COUPON_USER_LIMIT',
        'You have already used this coupon code the maximum number of times.'
      );
    }

    if (coupon.scope !== 'any' && coupon.scope !== input.scope) {
      throw new PremiumHttpError(
        400,
        'COUPON_WRONG_SCOPE',
        coupon.scope === 'all_access'
          ? 'This coupon is only valid on the All-Access Pass.'
          : 'This coupon is only valid on individual mock test purchases.'
      );
    }

    if (coupon.exam_ids.length > 0) {
      if (input.scope !== 'single_test' || !input.examId || !coupon.exam_ids.includes(input.examId)) {
        throw new PremiumHttpError(
          400,
          'COUPON_EXAM_RESTRICTED',
          'This coupon is restricted to specific mock tests only.'
        );
      }
    }

    const baseInr = Math.max(0, Math.round(input.baseAmountInr));
    let discountInr = 0;
    if (coupon.discount_type === 'percent') {
      const pct = Math.max(1, Math.min(100, coupon.discount_value));
      discountInr = Math.round((baseInr * pct) / 100);
    } else {
      discountInr = Math.min(baseInr, Math.max(1, coupon.discount_value));
    }
    discountInr = Math.max(0, Math.min(baseInr, discountInr));
    const finalInr = Math.max(0, baseInr - discountInr);

    return {
      coupon,
      result: {
        valid: true,
        code: coupon.code,
        description: coupon.description,
        scope: coupon.scope,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
        base_amount_inr: baseInr,
        discount_inr: discountInr,
        final_amount_inr: finalInr,
        is_free_unlock: finalInr === 0,
      },
    };
  }

  // ---- Atomic Coupon-Only Unlock (Requires final_amount_inr === 0) ----

  public async redeemZeroCostCoupon(input: {
    user: Profile;
    code: string;
    scope: 'single_test' | 'all_access';
    examId: string | null;
    examName: string | null;
    baseAmountInr: number;
  }): Promise<{
    order: PaymentOrderRecord;
    entitlement: UserEntitlementRecord;
    validation: CouponValidationResult;
  }> {
    const cleanCode = normalizeCouponCode(input.code);
    return this.runWithLock(`coupon:${cleanCode}`, async () => {
      if (input.scope === 'all_access' && this.hasAllAccessPass(input.user.user_id)) {
        throw new PremiumHttpError(409, 'ALREADY_UNLOCKED', 'You already own the All-Access Pass.');
      }
      if (
        input.scope === 'single_test' &&
        input.examId &&
        this.checkExamAccess(input.user, input.examId, true).allowed
      ) {
        throw new PremiumHttpError(409, 'ALREADY_UNLOCKED', 'This mock test is already unlocked on your account.');
      }

      const { coupon, result } = this.evaluateCouponForTarget({
        code: cleanCode,
        userId: input.user.user_id,
        scope: input.scope,
        examId: input.examId,
        baseAmountInr: input.baseAmountInr,
      });

      if (result.final_amount_inr > 0) {
        throw new PremiumHttpError(
          400,
          'PAYMENT_REQUIRED_AFTER_DISCOUNT',
          `This coupon reduces the price to ₹${result.final_amount_inr}. Complete payment via Razorpay to unlock.`
        );
      }

      const now = new Date().toISOString();
      const order: PaymentOrderRecord = {
        order_id: crypto.randomUUID(),
        user_id: input.user.user_id,
        user_email: input.user.email,
        user_name: input.user.full_name,
        scope: input.scope,
        exam_id: input.scope === 'single_test' ? input.examId : null,
        exam_name: input.scope === 'single_test' ? input.examName : this.state.pass_config.name,
        base_amount_paise: result.base_amount_inr * 100,
        discount_paise: result.discount_inr * 100,
        final_amount_paise: 0,
        currency: 'INR',
        coupon_code: coupon.code,
        gateway: 'coupon_free',
        razorpay_order_id: null,
        razorpay_payment_id: null,
        status: 'paid',
        failure_reason: null,
        created_at: now,
        paid_at: now,
      };

      const expiresAt =
        input.scope === 'all_access' && this.state.pass_config.validity_days
          ? new Date(Date.now() + this.state.pass_config.validity_days * 86_400_000).toISOString()
          : null;

      const entitlement: UserEntitlementRecord = {
        entitlement_id: crypto.randomUUID(),
        user_id: input.user.user_id,
        user_email: input.user.email,
        user_name: input.user.full_name,
        scope: input.scope,
        exam_id: input.scope === 'single_test' ? input.examId : null,
        exam_name: input.scope === 'single_test' ? input.examName : this.state.pass_config.name,
        source: 'coupon',
        order_id: order.order_id,
        coupon_code: coupon.code,
        granted_by: null,
        granted_at: now,
        expires_at: expiresAt,
        is_revoked: false,
      };

      const redemption: CouponRedemptionRecord = {
        redemption_id: crypto.randomUUID(),
        coupon_id: coupon.coupon_id,
        coupon_code: coupon.code,
        user_id: input.user.user_id,
        scope: input.scope,
        exam_id: input.scope === 'single_test' ? input.examId : null,
        order_id: order.order_id,
        discount_paise: result.discount_inr * 100,
        redeemed_at: now,
      };

      coupon.used_count += 1;
      coupon.updated_at = now;
      this.state.orders.unshift(order);
      this.state.entitlements.unshift(entitlement);
      this.state.redemptions.unshift(redemption);
      this.save();

      return { order, entitlement, validation: result };
    });
  }

  // ---- Razorpay Order Creation & Cryptographic Payment Verification ----

  public async createRazorpayOrder(input: {
    user: Profile;
    scope: 'single_test' | 'all_access';
    examId: string | null;
    examName: string | null;
    baseAmountInr: number;
    couponCode?: string | null;
  }): Promise<{
    order: PaymentOrderRecord;
    razorpay_key_id: string;
  }> {
    const creds = getRazorpayCredentials();
    if (!creds.configured) {
      throw new PremiumHttpError(
        503,
        'PAYMENT_GATEWAY_NOT_CONFIGURED',
        'Online payment gateway (Razorpay) keys are not configured yet. Use a valid coupon code to unlock or ask Admin to set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.'
      );
    }

    if (input.scope === 'all_access' && this.hasAllAccessPass(input.user.user_id)) {
      throw new PremiumHttpError(409, 'ALREADY_UNLOCKED', 'You already own the All-Access Pass.');
    }
    if (
      input.scope === 'single_test' &&
      input.examId &&
      this.checkExamAccess(input.user, input.examId, true).allowed
    ) {
      throw new PremiumHttpError(409, 'ALREADY_UNLOCKED', 'This mock test is already unlocked on your account.');
    }

    const baseInr = Math.max(1, Math.round(input.baseAmountInr));
    let discountInr = 0;
    let appliedCoupon: string | null = null;

    if (input.couponCode && input.couponCode.trim()) {
      const evaluated = this.evaluateCouponForTarget({
        code: input.couponCode,
        userId: input.user.user_id,
        scope: input.scope,
        examId: input.examId,
        baseAmountInr: baseInr,
      });
      discountInr = evaluated.result.discount_inr;
      appliedCoupon = evaluated.coupon.code;
      if (evaluated.result.final_amount_inr === 0) {
        throw new PremiumHttpError(
          400,
          'USE_FREE_COUPON_REDEEM',
          'This coupon grants 100% free access. Click "Unlock with Coupon" instead of paying.'
        );
      }
    }

    const finalInr = Math.max(1, baseInr - discountInr);
    const finalPaise = finalInr * 100;
    const internalOrderId = crypto.randomUUID();
    const receipt = `tpe_${internalOrderId.replace(/-/g, '').slice(0, 28)}`;

    const authHeader = `Basic ${Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64')}`;
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: finalPaise,
        currency: 'INR',
        receipt,
        notes: {
          internal_order_id: internalOrderId,
          user_id: input.user.user_id,
          user_email: input.user.email.slice(0, 200),
          scope: input.scope,
          exam_id: input.examId || '',
          exam_name: (input.examName || '').slice(0, 200),
          coupon_code: appliedCoupon || '',
        },
      }),
    });

    const rzpBody = (await rzpRes.json().catch(() => ({}))) as {
      id?: string;
      amount?: number;
      error?: { description?: string };
    };
    if (!rzpRes.ok || !rzpBody.id) {
      throw new PremiumHttpError(
        502,
        'RAZORPAY_ORDER_FAILED',
        rzpBody.error?.description || 'Unable to create Razorpay payment order right now.'
      );
    }

    const order: PaymentOrderRecord = {
      order_id: internalOrderId,
      user_id: input.user.user_id,
      user_email: input.user.email,
      user_name: input.user.full_name,
      scope: input.scope,
      exam_id: input.scope === 'single_test' ? input.examId : null,
      exam_name: input.scope === 'single_test' ? input.examName : this.state.pass_config.name,
      base_amount_paise: baseInr * 100,
      discount_paise: discountInr * 100,
      final_amount_paise: finalPaise,
      currency: 'INR',
      coupon_code: appliedCoupon,
      gateway: 'razorpay',
      razorpay_order_id: rzpBody.id,
      razorpay_payment_id: null,
      status: 'created',
      failure_reason: null,
      created_at: new Date().toISOString(),
      paid_at: null,
    };

    this.state.orders.unshift(order);
    this.save();

    return { order, razorpay_key_id: creds.keyId };
  }

  private async reconstructOrderFromRazorpay(
    razorpayOrderId: string,
    user: { user_id: string; email: string; full_name: string }
  ): Promise<PaymentOrderRecord | null> {
    const creds = getRazorpayCredentials();
    if (!creds.configured || !razorpayOrderId) return null;
    const authHeader = `Basic ${Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64')}`;
    const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpayOrderId)}`, {
      method: 'GET',
      headers: { Authorization: authHeader },
    });
    if (!res.ok) return null;
    const rzpOrder = (await res.json().catch(() => null)) as {
      id?: string;
      amount?: number;
      amount_paid?: number;
      currency?: string;
      status?: string;
      notes?: Record<string, string>;
      created_at?: number;
    } | null;
    if (!rzpOrder?.id) return null;

    const notes = rzpOrder.notes ?? {};
    const noteUserId = (notes.user_id || '').trim();
    const noteEmail = (notes.user_email || '').trim().toLowerCase();
    const belongsToUser =
      (noteUserId && noteUserId === user.user_id) ||
      (noteEmail && noteEmail === user.email.toLowerCase());
    if (!belongsToUser) {
      return null;
    }

    const scope: 'single_test' | 'all_access' =
      notes.scope === 'all_access' ? 'all_access' : 'single_test';
    const examId = scope === 'single_test' && notes.exam_id ? notes.exam_id : null;
    const amountPaise = Math.max(100, Number(rzpOrder.amount ?? 100));
    const createdAtIso = rzpOrder.created_at
      ? new Date(rzpOrder.created_at * 1000).toISOString()
      : new Date().toISOString();

    const reconstructed: PaymentOrderRecord = {
      order_id: notes.internal_order_id || crypto.randomUUID(),
      user_id: user.user_id,
      user_email: user.email,
      user_name: user.full_name,
      scope,
      exam_id: examId,
      exam_name:
        scope === 'all_access'
          ? this.state.pass_config.name
          : notes.exam_name || 'Premium Mock Test',
      base_amount_paise: amountPaise,
      discount_paise: 0,
      final_amount_paise: amountPaise,
      currency: 'INR',
      coupon_code: notes.coupon_code || null,
      gateway: 'razorpay',
      razorpay_order_id: rzpOrder.id,
      razorpay_payment_id: null,
      status: 'created',
      failure_reason: null,
      created_at: createdAtIso,
      paid_at: null,
    };

    const existing = this.state.orders.find(
      (o) => o.order_id === reconstructed.order_id || o.razorpay_order_id === rzpOrder.id
    );
    if (existing) return existing;

    this.state.orders.unshift(reconstructed);
    this.save();
    return reconstructed;
  }

  public async verifyAndCaptureRazorpayPayment(input: {
    userId: string;
    userEmail?: string;
    userName?: string;
    orderId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }): Promise<{ order: PaymentOrderRecord; entitlement: UserEntitlementRecord }> {
    const creds = getRazorpayCredentials();
    if (!creds.configured) {
      throw new PremiumHttpError(503, 'PAYMENT_GATEWAY_NOT_CONFIGURED', 'Razorpay credentials are not configured.');
    }

    return this.runWithLock(`order:${input.razorpayOrderId || input.orderId}`, async () => {
      let order = this.state.orders.find(
        (o) => o.order_id === input.orderId || o.razorpay_order_id === input.razorpayOrderId
      );
      if (!order && input.razorpayOrderId && input.userEmail) {
        order =
          (await this.reconstructOrderFromRazorpay(input.razorpayOrderId, {
            user_id: input.userId,
            email: input.userEmail,
            full_name: input.userName || 'Student',
          })) ?? undefined;
      }
      if (!order) {
        throw new PremiumHttpError(404, 'ORDER_NOT_FOUND', 'Payment order not found.');
      }
      if (order.user_id !== input.userId) {
        throw new PremiumHttpError(403, 'FORBIDDEN_ORDER', 'This payment order belongs to a different account.');
      }
      if (order.razorpay_order_id !== input.razorpayOrderId) {
        throw new PremiumHttpError(400, 'ORDER_MISMATCH', 'Razorpay order ID mismatch.');
      }

      const expectedSig = crypto
        .createHmac('sha256', creds.keySecret)
        .update(`${input.razorpayOrderId}|${input.razorpayPaymentId}`)
        .digest('hex');

      if (!timingSafeHexEquals(expectedSig, input.razorpaySignature)) {
        order.status = 'failed';
        order.failure_reason = 'Invalid cryptographic payment signature';
        this.save();
        throw new PremiumHttpError(400, 'INVALID_SIGNATURE', 'Payment signature verification failed.');
      }

      // Idempotent return if webhook, polling, or retry already completed this order
      if (order.status === 'paid') {
        const existingEnt = this.state.entitlements.find(
          (e) => e.order_id === order!.order_id && !e.is_revoked
        );
        if (existingEnt) {
          return { order, entitlement: existingEnt };
        }
      }

      // Server-to-server verification against Razorpay Payments API to confirm amount & captured/authorized status
      const authHeader = `Basic ${Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64')}`;
      const payRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(input.razorpayPaymentId)}`, {
        method: 'GET',
        headers: { Authorization: authHeader },
      });
      if (payRes.ok) {
        const payData = (await payRes.json().catch(() => ({}))) as {
          status?: string;
          amount?: number;
          currency?: string;
          order_id?: string;
        };
        if (payData.order_id && payData.order_id !== input.razorpayOrderId) {
          throw new PremiumHttpError(400, 'PAYMENT_ORDER_MISMATCH', 'Payment does not match order.');
        }
        if (typeof payData.amount === 'number' && payData.amount !== order.final_amount_paise) {
          throw new PremiumHttpError(400, 'AMOUNT_TAMPER_DETECTED', 'Paid amount does not match expected total.');
        }
        if (payData.currency && payData.currency !== 'INR') {
          throw new PremiumHttpError(400, 'CURRENCY_MISMATCH', 'Invalid payment currency.');
        }
        if (payData.status && !['captured', 'authorized'].includes(payData.status)) {
          throw new PremiumHttpError(400, 'PAYMENT_NOT_CAPTURED', `Payment status is ${payData.status}.`);
        }
      }

      return this.finalizePaidOrderInternal(order, input.razorpayPaymentId);
    });
  }

  public async checkAndSyncRazorpayOrder(input: {
    user: Profile;
    orderId?: string | null;
    razorpayOrderId: string;
  }): Promise<{
    paid: boolean;
    status: string;
    order?: PaymentOrderRecord;
    entitlement?: UserEntitlementRecord;
  }> {
    const creds = getRazorpayCredentials();
    if (!creds.configured) {
      return { paid: false, status: 'gateway_unconfigured' };
    }
    const rzpOrderId = input.razorpayOrderId.trim();
    if (!rzpOrderId) {
      throw new PremiumHttpError(400, 'ORDER_ID_REQUIRED', 'razorpay_order_id is required.');
    }

    return this.runWithLock(`order:${rzpOrderId}`, async () => {
      let order = this.state.orders.find(
        (o) =>
          (input.orderId && o.order_id === input.orderId) ||
          o.razorpay_order_id === rzpOrderId
      );

      if (!order) {
        order =
          (await this.reconstructOrderFromRazorpay(rzpOrderId, input.user)) ?? undefined;
      }

      if (!order) {
        throw new PremiumHttpError(404, 'ORDER_NOT_FOUND', 'Payment order not found for your account.');
      }
      if (order.user_id !== input.user.user_id) {
        throw new PremiumHttpError(403, 'FORBIDDEN_ORDER', 'This payment order belongs to a different account.');
      }

      if (order.status === 'paid') {
        const finalized = await this.finalizePaidOrderInternal(
          order,
          order.razorpay_payment_id || `rzp_paid_${rzpOrderId}`
        );
        return { paid: true, status: 'paid', ...finalized };
      }

      const authHeader = `Basic ${Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64')}`;

      // 1. Check /v1/orders/{id}/payments directly on Razorpay (works immediately for UPI QR even if checkout.js misses callback)
      const paymentsRes = await fetch(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(rzpOrderId)}/payments`,
        {
          method: 'GET',
          headers: { Authorization: authHeader },
        }
      );

      if (paymentsRes.ok) {
        const paymentsBody = (await paymentsRes.json().catch(() => ({}))) as {
          items?: Array<{
            id?: string;
            status?: string;
            amount?: number;
            currency?: string;
          }>;
        };
        const items = Array.isArray(paymentsBody.items) ? paymentsBody.items : [];
        const capturedPay = items.find(
          (p) =>
            p.status === 'captured' &&
            Number(p.amount) === order!.final_amount_paise &&
            (!p.currency || p.currency === 'INR')
        );
        if (capturedPay?.id) {
          const finalized = await this.finalizePaidOrderInternal(order, capturedPay.id);
          return { paid: true, status: 'paid', ...finalized };
        }

        const authorizedPay = items.find(
          (p) =>
            p.status === 'authorized' &&
            Number(p.amount) === order!.final_amount_paise &&
            (!p.currency || p.currency === 'INR')
        );
        if (authorizedPay?.id) {
          // Attempt auto-capture on Razorpay; if already captured or capture succeeds, unlock!
          const capRes = await fetch(
            `https://api.razorpay.com/v1/payments/${encodeURIComponent(authorizedPay.id)}/capture`,
            {
              method: 'POST',
              headers: {
                Authorization: authHeader,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                amount: order.final_amount_paise,
                currency: 'INR',
              }),
            }
          );
          let capturedNow = capRes.ok;
          if (!capturedNow) {
            const recheckRes = await fetch(
              `https://api.razorpay.com/v1/payments/${encodeURIComponent(authorizedPay.id)}`,
              {
                method: 'GET',
                headers: { Authorization: authHeader },
              }
            );
            if (recheckRes.ok) {
              const recheckBody = (await recheckRes.json().catch(() => null)) as {
                status?: string;
                amount?: number;
                currency?: string;
              } | null;
              capturedNow =
                recheckBody?.status === 'captured' &&
                Number(recheckBody.amount) === order.final_amount_paise &&
                (!recheckBody.currency || recheckBody.currency === 'INR');
            }
          }
          if (capturedNow) {
            const finalized = await this.finalizePaidOrderInternal(order, authorizedPay.id);
            return { paid: true, status: 'paid', ...finalized };
          }
        }
      }

      // 2. Fallback: check /v1/orders/{id} status directly
      const orderRes = await fetch(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(rzpOrderId)}`,
        {
          method: 'GET',
          headers: { Authorization: authHeader },
        }
      );
      if (orderRes.ok) {
        const rzpOrd = (await orderRes.json().catch(() => null)) as {
          status?: string;
          amount?: number;
          amount_paid?: number;
        } | null;
        if (
          rzpOrd?.status === 'paid' &&
          Number(rzpOrd.amount_paid ?? 0) >= order.final_amount_paise
        ) {
          const finalized = await this.finalizePaidOrderInternal(order, `rzp_paid_${rzpOrderId}`);
          return { paid: true, status: 'paid', ...finalized };
        }
      }

      return { paid: false, status: order.status, order };
    });
  }

  public async syncRecentRazorpayOrdersForUser(
    user: Profile,
    force = false
  ): Promise<{ synced_count: number }> {
    const creds = getRazorpayCredentials();
    if (!creds.configured) return { synced_count: 0 };

    const now = Date.now();
    const lastSync = this.rzpSyncTimestamps.get(user.user_id) ?? 0;
    const minCooldownMs = force ? 2500 : 12000;
    if (now - lastSync < minCooldownMs) {
      return { synced_count: 0 };
    }
    this.rzpSyncTimestamps.set(user.user_id, now);
    if (this.rzpSyncTimestamps.size > 500) {
      const oldest = this.rzpSyncTimestamps.keys().next().value;
      if (oldest !== undefined) this.rzpSyncTimestamps.delete(oldest);
    }

    try {
      const authHeader = `Basic ${Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64')}`;
      const res = await fetch('https://api.razorpay.com/v1/orders?count=25', {
        method: 'GET',
        headers: { Authorization: authHeader },
      });
      if (!res.ok) return { synced_count: 0 };

      const body = (await res.json().catch(() => ({}))) as {
        items?: Array<{
          id?: string;
          status?: string;
          amount?: number;
          amount_paid?: number;
          attempts?: number;
          created_at?: number;
          notes?: Record<string, string>;
        }>;
      };
      const items = Array.isArray(body.items) ? body.items : [];
      let syncedCount = 0;
      let attemptedChecks = 0;
      const dayAgoSec = Math.floor(Date.now() / 1000) - 86_400;

      for (const rzpOrd of items) {
        if (!rzpOrd.id) continue;
        const notes = rzpOrd.notes ?? {};
        const noteUserId = (notes.user_id || '').trim();
        const noteEmail = (notes.user_email || '').trim().toLowerCase();
        const belongsToUser =
          (noteUserId && noteUserId === user.user_id) ||
          (noteEmail && noteEmail === user.email.toLowerCase());
        if (!belongsToUser) continue;

        const isPaidOnRzp =
          rzpOrd.status === 'paid' ||
          (Number(rzpOrd.amount_paid ?? 0) > 0 &&
            Number(rzpOrd.amount_paid ?? 0) >= Number(rzpOrd.amount ?? 0));
        const isRecentAttempted =
          !isPaidOnRzp &&
          rzpOrd.status === 'attempted' &&
          Number(rzpOrd.attempts ?? 0) > 0 &&
          Number(rzpOrd.created_at ?? 0) >= dayAgoSec &&
          attemptedChecks < 3;

        if (!isPaidOnRzp && !isRecentAttempted) continue;
        if (isRecentAttempted) attemptedChecks += 1;

        const alreadyUnlocked = this.state.orders.some(
          (o) =>
            o.razorpay_order_id === rzpOrd.id &&
            o.status === 'paid' &&
            this.state.entitlements.some((e) => e.order_id === o.order_id && !e.is_revoked)
        );
        if (alreadyUnlocked) continue;

        const checked = await this.checkAndSyncRazorpayOrder({
          user,
          razorpayOrderId: rzpOrd.id,
        }).catch(() => ({ paid: false }));
        if (checked.paid) {
          syncedCount += 1;
        }
      }

      return { synced_count: syncedCount };
    } catch {
      return { synced_count: 0 };
    }
  }

  public async handleRazorpayWebhook(rawBody: Buffer, signatureHeader: string): Promise<{ handled: boolean; reason?: string }> {
    const creds = getRazorpayCredentials();
    const webhookSecret = creds.webhookSecret || creds.keySecret;
    if (!webhookSecret) {
      return { handled: false, reason: 'Webhook secret not configured' };
    }
    const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
    if (!timingSafeHexEquals(expected, signatureHeader)) {
      throw new PremiumHttpError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Razorpay webhook signature.');
    }

    const event = JSON.parse(rawBody.toString('utf8')) as {
      event?: string;
      payload?: {
        payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string; status?: string } };
        order?: { entity?: { id?: string; amount_paid?: number } };
      };
    };

    if (event.event !== 'payment.captured' && event.event !== 'order.paid') {
      return { handled: false, reason: `Ignored event ${event.event}` };
    }

    const paymentEntity = event.payload?.payment?.entity;
    const rzpOrderId = paymentEntity?.order_id || event.payload?.order?.entity?.id;
    const rzpPaymentId = paymentEntity?.id;
    if (!rzpOrderId) {
      return { handled: false, reason: 'Missing order_id in webhook payload' };
    }

    const order = this.state.orders.find((o) => o.razorpay_order_id === rzpOrderId);
    if (!order) {
      return { handled: false, reason: 'Order not found locally' };
    }

    if (
      typeof paymentEntity?.amount === 'number' &&
      paymentEntity.amount !== order.final_amount_paise
    ) {
      return { handled: false, reason: 'Webhook amount mismatch' };
    }

    await this.runWithLock(`order:${order.order_id}`, async () => {
      await this.finalizePaidOrderInternal(order, rzpPaymentId || order.razorpay_payment_id || 'webhook_paid');
    });
    return { handled: true };
  }

  private async finalizePaidOrderInternal(
    order: PaymentOrderRecord,
    razorpayPaymentId: string
  ): Promise<{ order: PaymentOrderRecord; entitlement: UserEntitlementRecord }> {
    const now = new Date().toISOString();
    order.status = 'paid';
    order.razorpay_payment_id = razorpayPaymentId;
    order.paid_at = order.paid_at || now;
    order.failure_reason = null;

    let entitlement = this.state.entitlements.find(
      (e) => e.order_id === order.order_id && !e.is_revoked
    );

    if (!entitlement) {
      const expiresAt =
        order.scope === 'all_access' && this.state.pass_config.validity_days
          ? new Date(Date.now() + this.state.pass_config.validity_days * 86_400_000).toISOString()
          : null;

      entitlement = {
        entitlement_id: crypto.randomUUID(),
        user_id: order.user_id,
        user_email: order.user_email,
        user_name: order.user_name,
        scope: order.scope,
        exam_id: order.scope === 'single_test' ? order.exam_id : null,
        exam_name: order.exam_name,
        source: order.scope === 'all_access' ? 'all_access_pass' : 'purchased',
        order_id: order.order_id,
        coupon_code: order.coupon_code,
        granted_by: null,
        granted_at: now,
        expires_at: expiresAt,
        is_revoked: false,
      };
      this.state.entitlements.unshift(entitlement);
    }

    // Record coupon redemption idempotently if a discount coupon was attached
    if (order.coupon_code) {
      const alreadyRecorded = this.state.redemptions.some((r) => r.order_id === order.order_id);
      if (!alreadyRecorded) {
        const coupon = this.state.coupons.find(
          (c) => c.code.toUpperCase() === order.coupon_code!.toUpperCase()
        );
        if (coupon) {
          coupon.used_count += 1;
          coupon.updated_at = now;
          this.state.redemptions.unshift({
            redemption_id: crypto.randomUUID(),
            coupon_id: coupon.coupon_id,
            coupon_code: coupon.code,
            user_id: order.user_id,
            scope: order.scope,
            exam_id: order.exam_id,
            order_id: order.order_id,
            discount_paise: order.discount_paise,
            redeemed_at: now,
          });
        }
      }
    }

    this.save();
    return { order, entitlement };
  }

  // ---- Student History ----

  public listStudentOrders(userId: string): PaymentOrderRecord[] {
    return this.state.orders.filter((o) => o.user_id === userId);
  }

  // ---- Admin Coupon & Entitlement Management ----

  public listCoupons(): CouponRecord[] {
    return [...this.state.coupons].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }

  public createCoupon(input: {
    code: string;
    description: string;
    discount_type: CouponDiscountType;
    discount_value: number;
    scope: CouponScope;
    exam_ids?: string[];
    max_uses?: number | null;
    per_user_limit?: number;
    expires_at?: string | null;
    is_active?: boolean;
    created_by: string;
  }): CouponRecord {
    const code = normalizeCouponCode(input.code);
    if (code.length < 3) {
      throw new PremiumHttpError(400, 'INVALID_CODE', 'Coupon code must be at least 3 alphanumeric characters.');
    }
    if (this.state.coupons.some((c) => c.code.toUpperCase() === code)) {
      throw new PremiumHttpError(409, 'DUPLICATE_CODE', `Coupon "${code}" already exists.`);
    }
    const discountValue = Math.round(Number(input.discount_value));
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      throw new PremiumHttpError(400, 'INVALID_DISCOUNT', 'Discount value must be greater than 0.');
    }
    if (input.discount_type === 'percent' && discountValue > 100) {
      throw new PremiumHttpError(400, 'INVALID_DISCOUNT', 'Percentage discount cannot exceed 100%.');
    }

    const now = new Date().toISOString();
    const record: CouponRecord = {
      coupon_id: crypto.randomUUID(),
      code,
      description: (input.description || '').trim().slice(0, 200),
      discount_type: input.discount_type,
      discount_value: discountValue,
      scope: input.scope,
      exam_ids: Array.isArray(input.exam_ids) ? input.exam_ids.filter(Boolean) : [],
      max_uses:
        input.max_uses === null || input.max_uses === undefined
          ? null
          : Math.max(1, Math.round(Number(input.max_uses))),
      per_user_limit: Math.max(1, Math.round(Number(input.per_user_limit ?? 1))),
      used_count: 0,
      expires_at: input.expires_at ? input.expires_at : null,
      is_active: input.is_active ?? true,
      created_by: input.created_by,
      created_at: now,
      updated_at: now,
    };
    this.state.coupons.unshift(record);
    this.save();
    return record;
  }

  public updateCoupon(
    couponId: string,
    patch: Partial<{
      description: string;
      discount_type: CouponDiscountType;
      discount_value: number;
      scope: CouponScope;
      exam_ids: string[];
      max_uses: number | null;
      per_user_limit: number;
      expires_at: string | null;
      is_active: boolean;
    }>
  ): CouponRecord {
    const coupon = this.state.coupons.find((c) => c.coupon_id === couponId);
    if (!coupon) throw new PremiumHttpError(404, 'COUPON_NOT_FOUND', 'Coupon not found.');
    if (patch.description !== undefined) coupon.description = patch.description.trim().slice(0, 200);
    if (patch.discount_type) coupon.discount_type = patch.discount_type;
    if (typeof patch.discount_value === 'number' && patch.discount_value > 0) {
      const val = Math.round(patch.discount_value);
      coupon.discount_value = coupon.discount_type === 'percent' ? Math.min(100, val) : val;
    }
    if (patch.scope) coupon.scope = patch.scope;
    if (Array.isArray(patch.exam_ids)) coupon.exam_ids = patch.exam_ids.filter(Boolean);
    if (patch.max_uses !== undefined) {
      coupon.max_uses = patch.max_uses === null ? null : Math.max(1, Math.round(patch.max_uses));
    }
    if (typeof patch.per_user_limit === 'number' && patch.per_user_limit > 0) {
      coupon.per_user_limit = Math.round(patch.per_user_limit);
    }
    if (patch.expires_at !== undefined) coupon.expires_at = patch.expires_at || null;
    if (typeof patch.is_active === 'boolean') coupon.is_active = patch.is_active;
    coupon.updated_at = new Date().toISOString();
    this.save();
    return coupon;
  }

  public deleteCoupon(couponId: string): void {
    const before = this.state.coupons.length;
    this.state.coupons = this.state.coupons.filter((c) => c.coupon_id !== couponId);
    if (this.state.coupons.length === before) {
      throw new PremiumHttpError(404, 'COUPON_NOT_FOUND', 'Coupon not found.');
    }
    this.save();
  }

  public listAllOrdersAndEntitlements(): {
    orders: PaymentOrderRecord[];
    entitlements: UserEntitlementRecord[];
    redemptions: CouponRedemptionRecord[];
  } {
    return {
      orders: [...this.state.orders].slice(0, 250),
      entitlements: [...this.state.entitlements].slice(0, 250),
      redemptions: [...this.state.redemptions].slice(0, 250),
    };
  }

  public async grantManualEntitlement(input: {
    userEmail: string;
    scope: 'single_test' | 'all_access';
    examId?: string | null;
    examName?: string | null;
    grantedBy: string;
  }): Promise<UserEntitlementRecord> {
    const cleanEmail = input.userEmail.trim().toLowerCase();
    if (!cleanEmail) {
      throw new PremiumHttpError(400, 'EMAIL_REQUIRED', 'Student email address is required.');
    }

    let profile: Profile | null = null;
    if (isSupabaseConfigured()) {
      const { profiles } = await supabaseStore.listAllProfilesAndAttempts();
      profile = profiles.find((p) => p.email.toLowerCase() === cleanEmail) ?? null;
    }
    if (!profile) {
      profile = cbtStore.getProfileByEmail(cleanEmail);
    }
    if (!profile) {
      throw new PremiumHttpError(404, 'STUDENT_NOT_FOUND', `No registered account found for ${cleanEmail}.`);
    }

    const now = new Date().toISOString();
    const expiresAt =
      input.scope === 'all_access' && this.state.pass_config.validity_days
        ? new Date(Date.now() + this.state.pass_config.validity_days * 86_400_000).toISOString()
        : null;

    const entitlement: UserEntitlementRecord = {
      entitlement_id: crypto.randomUUID(),
      user_id: profile.user_id,
      user_email: profile.email,
      user_name: profile.full_name,
      scope: input.scope,
      exam_id: input.scope === 'single_test' ? input.examId ?? null : null,
      exam_name:
        input.scope === 'single_test' ? input.examName ?? 'Mock Test' : this.state.pass_config.name,
      source: 'admin_grant',
      order_id: null,
      coupon_code: null,
      granted_by: input.grantedBy,
      granted_at: now,
      expires_at: expiresAt,
      is_revoked: false,
    };

    this.state.entitlements.unshift(entitlement);
    this.save();
    return entitlement;
  }

  public revokeEntitlement(entitlementId: string): UserEntitlementRecord {
    const ent = this.state.entitlements.find((e) => e.entitlement_id === entitlementId);
    if (!ent) {
      throw new PremiumHttpError(404, 'ENTITLEMENT_NOT_FOUND', 'Entitlement record not found.');
    }
    ent.is_revoked = true;
    this.save();
    return ent;
  }
}

export const premiumStore = new PremiumStore();
