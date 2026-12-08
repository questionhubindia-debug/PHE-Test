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
import { referralStore } from './referralStore.ts';
import { cbtStore } from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

interface PremiumPersistedState {
  pass_config: AllAccessPassConfig;
  all_exam_pass_config?: AllAccessPassConfig;
  coupons: CouponRecord[];
  orders: PaymentOrderRecord[];
  entitlements: UserEntitlementRecord[];
  redemptions: CouponRedemptionRecord[];
  pass_up_tgt_v1?: boolean;
  pass_up_tgt_279?: boolean;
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
      name: 'UP TGT Physical Education — Complete Test Series',
      tagline:
        'Unlock all tests inside UP TGT (+3 / -1) bilingual mock test series in real NTA CBT format.',
      price_inr: 279,
      mrp_inr: 999,
      validity_days: 365,
      is_active: true,
      updated_at: now,
    },
    all_exam_pass_config: {
      pass_id: 'all_exam_pe_pro',
      name: 'All Exam Test Pass — Complete PE India',
      tagline:
        'Unlock UP TGT plus all upcoming UP PGT, LT Grade, UGC NET Paper 2, KVS, NVS, DSSSB, EMRS & B.P.Ed./M.P.Ed. tests with 20 Daily Challenge MCQs.',
      price_inr: 499,
      mrp_inr: 1999,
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
    pass_up_tgt_v1: true,
    pass_up_tgt_279: true,
  };
}

function timingSafeStringEquals(expected: string, provided: string): boolean {
  const cleanExpected = expected.trim();
  const cleanProvided = provided.trim();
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

export type CashfreeMode = 'sandbox' | 'production';

const CASHFREE_API_VERSION = '2023-08-01';

export function getCashfreeCredentials(): {
  configured: boolean;
  appId: string;
  secretKey: string;
  webhookSecret: string;
  mode: CashfreeMode;
  apiBaseUrl: string;
} {
  const appId = (process.env.CASHFREE_APP_ID || '').trim();
  const secretKey = (process.env.CASHFREE_SECRET_KEY || '').trim();
  const webhookSecret = (process.env.CASHFREE_WEBHOOK_SECRET || secretKey).trim();
  const rawEnv = (process.env.CASHFREE_ENV || '').trim().toLowerCase();
  const inferredSandbox =
    rawEnv === 'sandbox' ||
    rawEnv === 'test' ||
    (!rawEnv && (/^TEST/i.test(appId) || /_test_/i.test(secretKey)));
  const mode: CashfreeMode = inferredSandbox ? 'sandbox' : 'production';
  const apiBaseUrl =
    mode === 'sandbox' ? 'https://sandbox.cashfree.com/pg' : 'https://api.cashfree.com/pg';
  return {
    configured: Boolean(appId && secretKey),
    appId,
    secretKey,
    webhookSecret,
    mode,
    apiBaseUrl,
  };
}

function assertCashfreeModeMatchesKeys(creds: {
  appId: string;
  secretKey: string;
  mode: CashfreeMode;
}): void {
  const hasTestAppId = /^TEST/i.test(creds.appId);
  const hasTestSecret = /_test_/i.test(creds.secretKey);
  const hasProdSecret = /_prod_/i.test(creds.secretKey);

  if (creds.mode === 'sandbox') {
    if (hasTestAppId && hasProdSecret && !hasTestSecret) {
      throw new PremiumHttpError(
        400,
        'CASHFREE_ENV_MISMATCH',
        'Your CASHFREE_APP_ID is updated to a Test key (TEST...), but CASHFREE_SECRET_KEY is still a Production key (_prod_). Copy the Test Secret Key (_test_...) from Cashfree Test Mode → API Keys into AI Studio Secrets.'
      );
    }
    if (!hasTestAppId && hasTestSecret) {
      throw new PremiumHttpError(
        400,
        'CASHFREE_ENV_MISMATCH',
        'Your CASHFREE_SECRET_KEY is a Test key (_test_), but CASHFREE_APP_ID is still a Production App ID. Copy the Test App ID (TEST...) from Cashfree Test Mode → API Keys into AI Studio Secrets.'
      );
    }
    if (hasProdSecret || !hasTestAppId) {
      throw new PremiumHttpError(
        400,
        'CASHFREE_ENV_MISMATCH',
        'Cashfree is set to Sandbox mode (CASHFREE_ENV=sandbox), but your configured API keys are still Production keys. Switch Cashfree Dashboard to Test mode → Developers → API Keys and set both your Test App ID (TEST...) and Test Secret Key (_test_...), or set CASHFREE_ENV=production on a whitelisted domain.'
      );
    }
  }

  if (creds.mode === 'production' && (hasTestAppId || (hasTestSecret && !hasProdSecret))) {
    throw new PremiumHttpError(
      400,
      'CASHFREE_ENV_MISMATCH',
      'Cashfree is set to Production mode (CASHFREE_ENV=production), but one or both configured API keys are Sandbox/Test keys (TEST... / _test_). Set CASHFREE_ENV=sandbox for testing or switch both keys to Production API keys.'
    );
  }
}

function buildCashfreeHeaders(
  creds: { appId: string; secretKey: string },
  withJson = false
): Record<string, string> {
  const headers: Record<string, string> = {
    'x-client-id': creds.appId,
    'x-client-secret': creds.secretKey,
    'x-api-version': CASHFREE_API_VERSION,
  };
  if (withJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function assertSafeCashfreeOrderId(raw: string): string {
  const cleaned = raw.trim();
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(cleaned)) {
    throw new PremiumHttpError(400, 'INVALID_ORDER_ID', 'Invalid Cashfree order ID format.');
  }
  return cleaned;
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
  private cfSyncTimestamps = new Map<string, number>();
  private hydratedUsers = new Map<string, number>();
  private inFlightHydrations = new Map<string, Promise<void>>();
  private lastGlobalConfigHydratedAt = 0;
  private inFlightGlobalConfigHydration: Promise<void> | null = null;
  private lastAllUsersHydratedAt = 0;
  private inFlightAllUsersHydration: Promise<void> | null = null;

  constructor() {
    this.state = this.load();
  }

  public async ensureGlobalConfigHydrated(force = false): Promise<void> {
    if (!isSupabaseConfigured()) return;
    const now = Date.now();
    if (!force && now - this.lastGlobalConfigHydratedAt < 45_000) return;
    if (this.inFlightGlobalConfigHydration) {
      if (!force && this.lastGlobalConfigHydratedAt > 0) return;
      await this.inFlightGlobalConfigHydration;
      return;
    }
    const work = (async () => {
      try {
        const remote = await supabaseStore.loadGlobalConfigBlob<{
          pass_config?: AllAccessPassConfig;
          all_exam_pass_config?: AllAccessPassConfig;
          coupons?: CouponRecord[];
          pass_up_tgt_v1?: boolean;
          pass_up_tgt_279?: boolean;
        }>('premium-global-config.json');
        if (remote && typeof remote === 'object') {
          if (remote.pass_config && typeof remote.pass_config === 'object') {
            this.state.pass_config = { ...this.state.pass_config, ...remote.pass_config };
          }
          if (remote.all_exam_pass_config && typeof remote.all_exam_pass_config === 'object') {
            this.state.all_exam_pass_config = {
              ...(this.state.all_exam_pass_config ?? buildDefaultState().all_exam_pass_config!),
              ...remote.all_exam_pass_config,
            };
          }
          if (Array.isArray(remote.coupons)) {
            this.state.coupons = remote.coupons;
          }
          if (typeof remote.pass_up_tgt_v1 === 'boolean') {
            this.state.pass_up_tgt_v1 = remote.pass_up_tgt_v1;
          }
          if (typeof remote.pass_up_tgt_279 === 'boolean') {
            this.state.pass_up_tgt_279 = remote.pass_up_tgt_279;
          }
          this.save();
        }
        if (!this.state.pass_up_tgt_279) {
          this.state.pass_config = {
            ...this.state.pass_config,
            name: 'UP TGT Physical Education — Complete Test Series',
            tagline:
              'Unlock all tests inside UP TGT (+3 / -1) bilingual mock test series in real NTA CBT format.',
            price_inr: 279,
            mrp_inr: 999,
            is_active: true,
            updated_at: new Date().toISOString(),
          };
          this.state.pass_up_tgt_v1 = true;
          this.state.pass_up_tgt_279 = true;
          this.save();
          await this.flushGlobalConfig();
        }
        this.lastGlobalConfigHydratedAt = Date.now();
      } catch {
        // Non-fatal fallback
      }
    })().finally(() => {
      this.inFlightGlobalConfigHydration = null;
    });
    this.inFlightGlobalConfigHydration = work;
    if (force || this.lastGlobalConfigHydratedAt === 0) {
      await work;
    }
  }

  public async flushGlobalConfig(): Promise<void> {
    if (!isSupabaseConfigured()) return;
    this.lastGlobalConfigHydratedAt = Date.now();
    await supabaseStore.saveGlobalConfigBlob('premium-global-config.json', {
      pass_config: this.state.pass_config,
      all_exam_pass_config: this.getAllExamPassConfig(),
      coupons: this.state.coupons,
      pass_up_tgt_v1: Boolean(this.state.pass_up_tgt_v1),
      pass_up_tgt_279: Boolean(this.state.pass_up_tgt_279),
    });
  }

  public async hydrateAllUsersFromSupabase(force = false): Promise<void> {
    if (!isSupabaseConfigured()) return;
    const now = Date.now();
    if (!force && now - this.lastAllUsersHydratedAt < 45_000) return;
    if (this.inFlightAllUsersHydration) {
      if (!force && this.lastAllUsersHydratedAt > 0) return;
      await this.inFlightAllUsersHydration;
      return;
    }
    const work = (async () => {
      try {
        const allUsers = await supabaseStore.listAllUsersAppSubscriptions();
        let mutated = false;
        for (const row of allUsers) {
          this.hydratedUsers.set(row.user_id, Date.now());
          const remoteEnts = row.entitlements as UserEntitlementRecord[];
          for (const rEnt of remoteEnts) {
            if (!rEnt?.entitlement_id || rEnt.user_id !== row.user_id) continue;
            const enriched: UserEntitlementRecord = {
              ...rEnt,
              user_email: rEnt.user_email || row.email,
              user_name: rEnt.user_name || row.full_name,
            };
            const idx = this.state.entitlements.findIndex(
              (e) => e.entitlement_id === enriched.entitlement_id
            );
            if (idx === -1) {
              this.state.entitlements.push(enriched);
              mutated = true;
            } else {
              this.state.entitlements[idx] = { ...this.state.entitlements[idx], ...enriched };
              mutated = true;
            }
          }

          const remoteOrders = row.orders as PaymentOrderRecord[];
          for (const rOrd of remoteOrders) {
            if (!rOrd?.order_id || rOrd.user_id !== row.user_id) continue;
            const idx = this.state.orders.findIndex((o) => o.order_id === rOrd.order_id);
            if (idx === -1) {
              this.state.orders.push(rOrd);
              mutated = true;
            } else if (rOrd.status === 'paid' && this.state.orders[idx].status !== 'paid') {
              this.state.orders[idx] = { ...this.state.orders[idx], ...rOrd };
              mutated = true;
            }
          }

          const remoteRedemptions = row.redemptions as CouponRedemptionRecord[];
          for (const rRed of remoteRedemptions) {
            if (!rRed?.redemption_id || rRed.user_id !== row.user_id) continue;
            if (!this.state.redemptions.some((r) => r.redemption_id === rRed.redemption_id)) {
              this.state.redemptions.push(rRed);
              mutated = true;
            }
          }
        }
        if (mutated) {
          this.state.entitlements.sort(
            (a, b) => Date.parse(b.granted_at) - Date.parse(a.granted_at)
          );
          this.state.orders.sort(
            (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
          );
          this.state.redemptions.sort(
            (a, b) => Date.parse(b.redeemed_at) - Date.parse(a.redeemed_at)
          );
          this.save();
        }
        this.lastAllUsersHydratedAt = Date.now();
      } catch {
        // Non-fatal fallback
      }
    })().finally(() => {
      this.inFlightAllUsersHydration = null;
    });
    this.inFlightAllUsersHydration = work;
    if (force || this.lastAllUsersHydratedAt === 0) {
      await work;
    }
  }

  public async ensureUserHydrated(userId: string | null | undefined, force = false): Promise<void> {
    if (!userId || !isSupabaseConfigured()) return;
    const now = Date.now();
    const last = this.hydratedUsers.get(userId) ?? 0;
    if (!force && now - last < 60_000) return;

    const existing = this.inFlightHydrations.get(userId);
    if (existing) {
      if (!force && last > 0) return;
      await existing;
      return;
    }

    const work = (async () => {
      try {
        const remote = await supabaseStore.getUserAppSubscriptions(userId);
        if (!remote) {
          this.hydratedUsers.set(userId, Date.now());
          return;
        }

        let mutated = false;
        const remoteEnts = remote.entitlements as UserEntitlementRecord[];
        for (const rEnt of remoteEnts) {
          if (!rEnt?.entitlement_id || rEnt.user_id !== userId) continue;
          const idx = this.state.entitlements.findIndex(
            (e) => e.entitlement_id === rEnt.entitlement_id
          );
          if (idx === -1) {
            this.state.entitlements.unshift(rEnt);
            mutated = true;
          } else if (
            rEnt.is_revoked !== this.state.entitlements[idx].is_revoked ||
            rEnt.expires_at !== this.state.entitlements[idx].expires_at
          ) {
            this.state.entitlements[idx] = { ...this.state.entitlements[idx], ...rEnt };
            mutated = true;
          }
        }

        const remoteOrders = remote.orders as PaymentOrderRecord[];
        for (const rOrd of remoteOrders) {
          if (!rOrd?.order_id || rOrd.user_id !== userId) continue;
          const idx = this.state.orders.findIndex((o) => o.order_id === rOrd.order_id);
          if (idx === -1) {
            this.state.orders.unshift(rOrd);
            mutated = true;
          } else if (rOrd.status === 'paid' && this.state.orders[idx].status !== 'paid') {
            this.state.orders[idx] = { ...this.state.orders[idx], ...rOrd };
            mutated = true;
          }
        }

        const remoteRedemptions = remote.redemptions as CouponRedemptionRecord[];
        for (const rRed of remoteRedemptions) {
          if (!rRed?.redemption_id || rRed.user_id !== userId) continue;
          if (!this.state.redemptions.some((r) => r.redemption_id === rRed.redemption_id)) {
            this.state.redemptions.unshift(rRed);
            mutated = true;
          }
        }

        if (mutated) {
          this.save();
        }
        this.hydratedUsers.set(userId, Date.now());
        if (this.hydratedUsers.size > 500) {
          const oldest = this.hydratedUsers.keys().next().value;
          if (oldest !== undefined) this.hydratedUsers.delete(oldest);
        }
      } catch {
        // Ignore non-fatal hydration errors
      }
    })().finally(() => {
      this.inFlightHydrations.delete(userId);
    });

    this.inFlightHydrations.set(userId, work);
    if (force || last === 0) {
      await work;
    }
  }

  private async persistUserSubscriptions(userId: string): Promise<void> {
    if (!userId || !isSupabaseConfigured()) return;
    this.hydratedUsers.set(userId, Date.now());
    const userEntitlements = this.state.entitlements
      .filter((e) => e.user_id === userId)
      .slice(0, 100);
    const userOrders = this.state.orders
      .filter((o) => o.user_id === userId)
      .slice(0, 60);
    const userRedemptions = this.state.redemptions
      .filter((r) => r.user_id === userId)
      .slice(0, 60);

    await supabaseStore.saveUserAppSubscriptions(userId, {
      entitlements: userEntitlements,
      orders: userOrders,
      redemptions: userRedemptions,
    });
  }

  private load(): PremiumPersistedState {
    try {
      if (fs.existsSync(PREMIUM_FILE)) {
        const raw = fs.readFileSync(PREMIUM_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PremiumPersistedState>;
        const defaults = buildDefaultState();
        const has279 = Boolean(parsed.pass_up_tgt_279);
        const mergedPass = { ...defaults.pass_config, ...(parsed.pass_config ?? {}) };
        if (!has279) {
          mergedPass.price_inr = 279;
          mergedPass.mrp_inr = 999;
        }
        const mergedAllExamPass = {
          ...defaults.all_exam_pass_config!,
          ...(parsed.all_exam_pass_config ?? {}),
        };
        return {
          pass_config: mergedPass,
          all_exam_pass_config: mergedAllExamPass,
          coupons: Array.isArray(parsed.coupons) ? parsed.coupons : defaults.coupons,
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
          entitlements: Array.isArray(parsed.entitlements) ? parsed.entitlements : [],
          redemptions: Array.isArray(parsed.redemptions) ? parsed.redemptions : [],
          pass_up_tgt_v1: Boolean(parsed.pass_up_tgt_v1),
          pass_up_tgt_279: has279,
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

  public getAllExamPassConfig(): AllAccessPassConfig {
    if (!this.state.all_exam_pass_config) {
      this.state.all_exam_pass_config = buildDefaultState().all_exam_pass_config!;
    }
    return this.state.all_exam_pass_config;
  }

  public getPassConfigByPlan(planId?: string | null): AllAccessPassConfig {
    if (planId === 'all_exam_pass' || planId === 'all_exam_pe_pro') {
      return this.getAllExamPassConfig();
    }
    return this.getPassConfig();
  }

  public updateAllExamPassConfig(
    patch: Partial<Omit<AllAccessPassConfig, 'pass_id' | 'updated_at'>>
  ): AllAccessPassConfig {
    const cur = this.getAllExamPassConfig();
    const nextPrice =
      typeof patch.price_inr === 'number' && Number.isFinite(patch.price_inr)
        ? Math.max(1, Math.round(patch.price_inr))
        : cur.price_inr;
    const nextMrp =
      typeof patch.mrp_inr === 'number' && Number.isFinite(patch.mrp_inr)
        ? Math.max(nextPrice, Math.round(patch.mrp_inr))
        : Math.max(nextPrice, cur.mrp_inr);

    this.state.all_exam_pass_config = {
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
    return this.state.all_exam_pass_config;
  }

  public getUserPlanStatus(user: Profile | null | undefined): {
    is_signed_in: boolean;
    is_paid_member: boolean;
    has_all_access_pass: boolean;
    active_plan_id: 'free' | 'up_tgt_pass' | 'all_exam_pass';
    active_plan_name: string;
    daily_challenge_quota: number;
    expires_at: string | null;
  } {
    if (!user) {
      return {
        is_signed_in: false,
        is_paid_member: false,
        has_all_access_pass: false,
        active_plan_id: 'free',
        active_plan_name: 'Free Starter',
        daily_challenge_quota: 10,
        expires_at: null,
      };
    }

    const activeEnts = this.getActiveEntitlementsForUser(user.user_id);
    const allAccessEnts = activeEnts.filter((e) => e.scope === 'all_access');
    const allExamEnt = allAccessEnts.find((e) =>
      /all exam/i.test(e.exam_name || '')
    );
    const anyPassEnt = allExamEnt ?? allAccessEnts[0] ?? null;

    if (user.role === 'admin') {
      return {
        is_signed_in: true,
        is_paid_member: true,
        has_all_access_pass: true,
        active_plan_id: 'all_exam_pass',
        active_plan_name: 'All Exam Test Pass (Admin)',
        daily_challenge_quota: 20,
        expires_at: null,
      };
    }

    if (allExamEnt) {
      return {
        is_signed_in: true,
        is_paid_member: true,
        has_all_access_pass: true,
        active_plan_id: 'all_exam_pass',
        active_plan_name: allExamEnt.exam_name || this.getAllExamPassConfig().name,
        daily_challenge_quota: 20,
        expires_at: allExamEnt.expires_at,
      };
    }

    if (anyPassEnt) {
      return {
        is_signed_in: true,
        is_paid_member: true,
        has_all_access_pass: true,
        active_plan_id: 'up_tgt_pass',
        active_plan_name: anyPassEnt.exam_name || this.state.pass_config.name,
        daily_challenge_quota: 20,
        expires_at: anyPassEnt.expires_at,
      };
    }

    if (activeEnts.length > 0) {
      return {
        is_signed_in: true,
        is_paid_member: true,
        has_all_access_pass: false,
        active_plan_id: 'up_tgt_pass',
        active_plan_name: 'Paid Member',
        daily_challenge_quota: 20,
        expires_at: activeEnts[0].expires_at,
      };
    }

    return {
      is_signed_in: true,
      is_paid_member: false,
      has_all_access_pass: false,
      active_plan_id: 'free',
      active_plan_name: 'Free Starter',
      daily_challenge_quota: 10,
      expires_at: null,
    };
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
    const priceInr = isPaid ? Math.max(1, Number(meta.price_inr ?? 21)) : 0;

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
    planId?: 'up_tgt_pass' | 'all_exam_pass' | null;
  }): Promise<{
    order: PaymentOrderRecord;
    entitlement: UserEntitlementRecord;
    validation: CouponValidationResult;
  }> {
    const cleanCode = normalizeCouponCode(input.code);
    const chosenPass = this.getPassConfigByPlan(input.planId);
    const isAllExamUpgrade =
      input.scope === 'all_access' &&
      input.planId === 'all_exam_pass' &&
      this.getUserPlanStatus(input.user).active_plan_id !== 'all_exam_pass';

    return this.runWithLock(`coupon:${cleanCode}`, async () => {
      if (input.scope === 'all_access' && this.hasAllAccessPass(input.user.user_id) && !isAllExamUpgrade) {
        throw new PremiumHttpError(409, 'ALREADY_UNLOCKED', 'You already own this Pass.');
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
          `This coupon reduces the price to ₹${result.final_amount_inr}. Complete payment via Cashfree to unlock.`
        );
      }

      const now = new Date().toISOString();
      const targetName =
        input.scope === 'single_test' ? input.examName : chosenPass.name;
      const order: PaymentOrderRecord = {
        order_id: crypto.randomUUID(),
        user_id: input.user.user_id,
        user_email: input.user.email,
        user_name: input.user.full_name,
        scope: input.scope,
        exam_id: input.scope === 'single_test' ? input.examId : null,
        exam_name: targetName,
        base_amount_paise: result.base_amount_inr * 100,
        discount_paise: result.discount_inr * 100,
        final_amount_paise: 0,
        currency: 'INR',
        coupon_code: coupon.code,
        gateway: 'coupon_free',
        cashfree_order_id: null,
        cashfree_payment_id: null,
        razorpay_order_id: null,
        razorpay_payment_id: null,
        status: 'paid',
        failure_reason: null,
        created_at: now,
        paid_at: now,
      };

      const expiresAt =
        input.scope === 'all_access' && chosenPass.validity_days
          ? new Date(Date.now() + chosenPass.validity_days * 86_400_000).toISOString()
          : null;

      const entitlement: UserEntitlementRecord = {
        entitlement_id: crypto.randomUUID(),
        user_id: input.user.user_id,
        user_email: input.user.email,
        user_name: input.user.full_name,
        scope: input.scope,
        exam_id: input.scope === 'single_test' ? input.examId : null,
        exam_name: targetName,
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
      await this.persistUserSubscriptions(input.user.user_id);

      return { order, entitlement, validation: result };
    });
  }

  public async redeemPassWithCoins(input: {
    user: Profile;
    planId: 'up_tgt_pass' | 'all_exam_pass';
  }): Promise<{
    order: PaymentOrderRecord;
    entitlement: UserEntitlementRecord;
    coins_spent: number;
    balance_after: number;
    pass_name: string;
  }> {
    return this.runWithLock(`coins-redeem:${input.user.user_id}:${input.planId}`, async () => {
      const chosenPass = this.getPassConfigByPlan(input.planId);
      if (!chosenPass.is_active) {
        throw new PremiumHttpError(400, 'PASS_DISABLED', `${chosenPass.name} is currently unavailable.`);
      }

      const planStatus = this.getUserPlanStatus(input.user);
      const alreadyOwned =
        (input.planId === 'up_tgt_pass' &&
          (planStatus.active_plan_id === 'up_tgt_pass' || planStatus.active_plan_id === 'all_exam_pass')) ||
        (input.planId === 'all_exam_pass' && planStatus.active_plan_id === 'all_exam_pass');

      if (alreadyOwned) {
        throw new PremiumHttpError(409, 'ALREADY_UNLOCKED', `You already own ${chosenPass.name}.`);
      }

      const requiredCoins = Math.max(1, Math.round(chosenPass.price_inr));
      const orderId = crypto.randomUUID();

      // Atomically verify balance and deduct coins before issuing pass
      const debit = await referralStore.deductCoinsForOrder({
        user: input.user,
        coins: requiredCoins,
        orderId,
        description: `Redeemed ${requiredCoins} Coins for ${chosenPass.name}`,
        type: 'pass_redemption',
        strictBalanceCheck: true,
      });

      const now = new Date().toISOString();
      const expiresAt = chosenPass.validity_days
        ? new Date(Date.now() + chosenPass.validity_days * 86_400_000).toISOString()
        : null;

      const order: PaymentOrderRecord = {
        order_id: orderId,
        user_id: input.user.user_id,
        user_email: input.user.email,
        user_name: input.user.full_name,
        scope: 'all_access',
        exam_id: null,
        exam_name: chosenPass.name,
        base_amount_paise: requiredCoins * 100,
        discount_paise: requiredCoins * 100,
        final_amount_paise: 0,
        currency: 'INR',
        coupon_code: null,
        coins_used: debit.deducted,
        gateway: 'coins_free',
        razorpay_order_id: null,
        razorpay_payment_id: null,
        status: 'paid',
        failure_reason: null,
        created_at: now,
        paid_at: now,
      };

      const entitlement: UserEntitlementRecord = {
        entitlement_id: crypto.randomUUID(),
        user_id: input.user.user_id,
        user_email: input.user.email,
        user_name: input.user.full_name,
        scope: 'all_access',
        exam_id: null,
        exam_name: chosenPass.name,
        source: 'referral_coins',
        order_id: order.order_id,
        coupon_code: null,
        granted_by: null,
        granted_at: now,
        expires_at: expiresAt,
        is_revoked: false,
      };

      this.state.orders.unshift(order);
      this.state.entitlements.unshift(entitlement);
      this.save();
      await this.persistUserSubscriptions(input.user.user_id);

      return {
        order,
        entitlement,
        coins_spent: debit.deducted,
        balance_after: debit.balance_after,
        pass_name: chosenPass.name,
      };
    });
  }

  // ---- Cashfree PG v3 Order Creation, Polling & Webhook Verification ----

  public async createCashfreeOrder(input: {
    user: Profile;
    scope: 'single_test' | 'all_access';
    examId: string | null;
    examSlug?: string | null;
    examName: string | null;
    baseAmountInr: number;
    couponCode?: string | null;
    useCoins?: boolean;
    customerPhone?: string | null;
    appOrigin: string;
    planId?: 'up_tgt_pass' | 'all_exam_pass' | null;
  }): Promise<{
    order: PaymentOrderRecord;
    payment_session_id: string;
    cashfree_mode: CashfreeMode;
  }> {
    const creds = getCashfreeCredentials();
    if (!creds.configured) {
      throw new PremiumHttpError(
        503,
        'PAYMENT_GATEWAY_NOT_CONFIGURED',
        'Online payment gateway (Cashfree) keys are not configured yet. Use a valid coupon code to unlock or ask Admin to set CASHFREE_APP_ID and CASHFREE_SECRET_KEY.'
      );
    }
    assertCashfreeModeMatchesKeys(creds);

    const isAllExamUpgrade =
      input.scope === 'all_access' &&
      input.planId === 'all_exam_pass' &&
      this.getUserPlanStatus(input.user).active_plan_id !== 'all_exam_pass';

    if (input.scope === 'all_access' && this.hasAllAccessPass(input.user.user_id) && !isAllExamUpgrade) {
      throw new PremiumHttpError(409, 'ALREADY_UNLOCKED', 'You already own this Pass.');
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

    let coinsUsed = 0;
    const afterCouponInr = Math.max(1, baseInr - discountInr);
    if (input.useCoins) {
      await referralStore.ensureHydrated();
      const refCfg = referralStore.getConfig();
      if (refCfg.is_enabled && refCfg.allow_partial_coin_discount) {
        const walletBalance = referralStore.getWalletBalance(input.user.user_id);
        // Subtract coins already reserved by this user's recent unpaid Cashfree orders (< 30 min)
        const thirtyMinAgo = Date.now() - 30 * 60_000;
        const reservedCoins = this.state.orders
          .filter(
            (o) =>
              o.user_id === input.user.user_id &&
              o.status === 'created' &&
              Number(o.coins_used ?? 0) > 0 &&
              Date.parse(o.created_at) >= thirtyMinAgo
          )
          .reduce((acc, o) => acc + Number(o.coins_used ?? 0), 0);
        const availableCoins = Math.max(0, walletBalance - reservedCoins);
        if (availableCoins >= afterCouponInr && input.scope === 'all_access' && !appliedCoupon) {
          throw new PremiumHttpError(
            400,
            'USE_FREE_COIN_REDEEM',
            'You have enough coins to unlock this pass 100% free! Click "Unlock Free with Coins" instead of paying.'
          );
        }
        // Keep at least ₹1 for Cashfree PG checkout
        coinsUsed = Math.max(0, Math.min(availableCoins, afterCouponInr - 1));
      }
    }

    const totalDiscountInr = discountInr + coinsUsed;
    const finalInr = Math.max(1, baseInr - totalDiscountInr);
    const finalPaise = finalInr * 100;
    const internalOrderId = crypto.randomUUID();
    const cfOrderId = `tpe_${internalOrderId.replace(/-/g, '').slice(0, 28)}`;

    const safeCustomerId =
      input.user.user_id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 45) || 'student_user';
    const rawPhone = (input.customerPhone || '').replace(/\D/g, '');
    const safePhone = /^[6-9]\d{9}$/.test(rawPhone) ? rawPhone : '9999999999';

    const chosenPass = this.getPassConfigByPlan(input.planId);
    const cleanOrigin = input.appOrigin.replace(/\/+$/, '');
    const returnTarget =
      input.scope === 'single_test' && (input.examSlug || input.examId)
        ? `${cleanOrigin}/mock-tests/${encodeURIComponent(input.examSlug || input.examId!)}?cf_order_id={order_id}`
        : input.planId
          ? `${cleanOrigin}/pricing?cf_order_id={order_id}`
          : `${cleanOrigin}/mock-tests?cf_order_id={order_id}`;

    const orderMeta: Record<string, string> = {};
    if (cleanOrigin.startsWith('https://') || creds.mode === 'sandbox') {
      orderMeta.return_url = returnTarget;
    }
    if (cleanOrigin.startsWith('https://')) {
      orderMeta.notify_url = `${cleanOrigin}/api/webhooks/cashfree`;
    }

    const orderTags: Record<string, string> = {
      internal_order_id: internalOrderId,
      user_id: input.user.user_id,
      scope: input.scope,
    };
    if (input.scope === 'single_test' && input.examId) {
      orderTags.exam_id = input.examId;
    }
    if (appliedCoupon) {
      orderTags.coupon_code = appliedCoupon;
    }
    if (coinsUsed > 0) {
      orderTags.coins_used = String(coinsUsed);
    }
    const orderDisplayLabel = input.scope === 'single_test' ? input.examName : chosenPass.name;
    if (orderDisplayLabel) {
      const safeName = orderDisplayLabel
        .replace(/[^A-Za-z0-9 _.-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 90);
      if (safeName) {
        orderTags.exam_name = safeName;
      }
    }

    const cfRes = await fetch(`${creds.apiBaseUrl}/orders`, {
      method: 'POST',
      headers: buildCashfreeHeaders(creds, true),
      body: JSON.stringify({
        order_id: cfOrderId,
        order_amount: finalInr,
        order_currency: 'INR',
        customer_details: {
          customer_id: safeCustomerId,
          customer_name: (input.user.full_name || 'Student').trim().slice(0, 100) || 'Student',
          customer_email: input.user.email,
          customer_phone: safePhone,
        },
        ...(Object.keys(orderMeta).length > 0 ? { order_meta: orderMeta } : {}),
        order_tags: orderTags,
      }),
    });

    const cfBody = (await cfRes.json().catch(() => ({}))) as {
      order_id?: string;
      cf_order_id?: string | number;
      payment_session_id?: string;
      message?: string;
    };

    if (!cfRes.ok || !cfBody.payment_session_id) {
      throw new PremiumHttpError(
        502,
        'CASHFREE_ORDER_FAILED',
        cfBody.message || 'Unable to create Cashfree payment order right now.'
      );
    }

    const order: PaymentOrderRecord = {
      order_id: internalOrderId,
      user_id: input.user.user_id,
      user_email: input.user.email,
      user_name: input.user.full_name,
      scope: input.scope,
      exam_id: input.scope === 'single_test' ? input.examId : null,
      exam_name: input.scope === 'single_test' ? input.examName : chosenPass.name,
      base_amount_paise: baseInr * 100,
      discount_paise: totalDiscountInr * 100,
      final_amount_paise: finalPaise,
      currency: 'INR',
      coupon_code: appliedCoupon,
      coins_used: coinsUsed,
      gateway: 'cashfree',
      cashfree_order_id: cfBody.order_id || cfOrderId,
      cashfree_payment_id: null,
      razorpay_order_id: null,
      razorpay_payment_id: null,
      status: 'created',
      failure_reason: null,
      created_at: new Date().toISOString(),
      paid_at: null,
    };

    this.state.orders.unshift(order);
    this.save();
    await this.persistUserSubscriptions(input.user.user_id);

    return {
      order,
      payment_session_id: cfBody.payment_session_id,
      cashfree_mode: creds.mode,
    };
  }

  private async reconstructOrderFromCashfree(
    cashfreeOrderId: string,
    user: { user_id: string; email: string; full_name: string }
  ): Promise<PaymentOrderRecord | null> {
    const creds = getCashfreeCredentials();
    if (!creds.configured || !cashfreeOrderId) return null;
    const safeOrderId = assertSafeCashfreeOrderId(cashfreeOrderId);

    const res = await fetch(`${creds.apiBaseUrl}/orders/${encodeURIComponent(safeOrderId)}`, {
      method: 'GET',
      headers: buildCashfreeHeaders(creds),
    });
    if (!res.ok) return null;

    const cfOrd = (await res.json().catch(() => null)) as {
      order_id?: string;
      order_amount?: number;
      order_currency?: string;
      order_status?: string;
      created_at?: string;
      customer_details?: {
        customer_id?: string;
        customer_email?: string;
      };
      order_tags?: Record<string, string> | null;
    } | null;

    if (!cfOrd?.order_id) return null;

    const tags = cfOrd.order_tags ?? {};
    const tagUserId = (tags.user_id || '').trim();
    const tagEmail = (tags.user_email || '').trim().toLowerCase();
    const custEmail = (cfOrd.customer_details?.customer_email || '').trim().toLowerCase();
    const cleanUserId = user.user_id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 45);
    const custId = (cfOrd.customer_details?.customer_id || '').trim();

    const belongsToUser =
      (tagUserId && tagUserId === user.user_id) ||
      (tagEmail && tagEmail === user.email.toLowerCase()) ||
      (custEmail && custEmail === user.email.toLowerCase()) ||
      (custId && custId === cleanUserId);

    if (!belongsToUser) {
      return null;
    }

    const scope: 'single_test' | 'all_access' =
      tags.scope === 'all_access' ? 'all_access' : 'single_test';
    const examId = scope === 'single_test' && tags.exam_id ? tags.exam_id : null;
    const amountPaise = Math.max(100, Math.round(Number(cfOrd.order_amount ?? 1) * 100));

    const reconstructed: PaymentOrderRecord = {
      order_id: tags.internal_order_id || crypto.randomUUID(),
      user_id: user.user_id,
      user_email: user.email,
      user_name: user.full_name,
      scope,
      exam_id: examId,
      exam_name:
        scope === 'all_access'
          ? this.state.pass_config.name
          : tags.exam_name || 'Premium Mock Test',
      base_amount_paise: amountPaise,
      discount_paise: 0,
      final_amount_paise: amountPaise,
      currency: 'INR',
      coupon_code: tags.coupon_code || null,
      coins_used: tags.coins_used ? Math.max(0, Math.round(Number(tags.coins_used) || 0)) : 0,
      gateway: 'cashfree',
      cashfree_order_id: cfOrd.order_id,
      cashfree_payment_id: null,
      razorpay_order_id: null,
      razorpay_payment_id: null,
      status: 'created',
      failure_reason: null,
      created_at: cfOrd.created_at || new Date().toISOString(),
      paid_at: null,
    };

    const existing = this.state.orders.find(
      (o) => o.order_id === reconstructed.order_id || o.cashfree_order_id === cfOrd.order_id
    );
    if (existing) return existing;

    this.state.orders.unshift(reconstructed);
    this.save();
    return reconstructed;
  }

  public async verifyAndCheckCashfreeOrder(input: {
    user: Profile;
    orderId?: string | null;
    cashfreeOrderId: string;
  }): Promise<{
    paid: boolean;
    status: string;
    order?: PaymentOrderRecord;
    entitlement?: UserEntitlementRecord;
  }> {
    const creds = getCashfreeCredentials();
    if (!creds.configured) {
      return { paid: false, status: 'gateway_unconfigured' };
    }

    const cfOrderId = assertSafeCashfreeOrderId(input.cashfreeOrderId);

    return this.runWithLock(`order:${cfOrderId}`, async () => {
      let order = this.state.orders.find(
        (o) =>
          (input.orderId && o.order_id === input.orderId) ||
          o.cashfree_order_id === cfOrderId
      );

      if (!order) {
        order = (await this.reconstructOrderFromCashfree(cfOrderId, input.user)) ?? undefined;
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
          order.cashfree_payment_id || `cf_paid_${cfOrderId}`
        );
        return { paid: true, status: 'paid', ...finalized };
      }

      // 1. Server-to-server order verification with Cashfree PG Orders API
      const orderRes = await fetch(`${creds.apiBaseUrl}/orders/${encodeURIComponent(cfOrderId)}`, {
        method: 'GET',
        headers: buildCashfreeHeaders(creds),
      });

      if (!orderRes.ok) {
        return { paid: false, status: order.status, order };
      }

      const cfOrd = (await orderRes.json().catch(() => null)) as {
        order_id?: string;
        order_status?: string;
        order_amount?: number;
        order_currency?: string;
      } | null;

      if (!cfOrd) {
        return { paid: false, status: order.status, order };
      }

      // 2. Fetch payment attempts for exact cf_payment_id and SUCCESS confirmation
      let cfPaymentId: string | null = null;
      let hasSuccessfulPayment = false;
      const paymentsRes = await fetch(
        `${creds.apiBaseUrl}/orders/${encodeURIComponent(cfOrderId)}/payments`,
        {
          method: 'GET',
          headers: buildCashfreeHeaders(creds),
        }
      );

      if (paymentsRes.ok) {
        const paymentsList = (await paymentsRes.json().catch(() => [])) as Array<{
          cf_payment_id?: string | number;
          payment_status?: string;
          payment_amount?: number;
          payment_currency?: string;
        }>;
        if (Array.isArray(paymentsList)) {
          const successPay = paymentsList.find(
            (p) =>
              String(p.payment_status || '').toUpperCase() === 'SUCCESS' &&
              Math.round(Number(p.payment_amount ?? 0) * 100) === order!.final_amount_paise &&
              (!p.payment_currency || p.payment_currency === 'INR')
          );
          if (successPay) {
            hasSuccessfulPayment = true;
            cfPaymentId = successPay.cf_payment_id ? String(successPay.cf_payment_id) : null;
          }
        }
      }

      const orderAmountPaise = Math.round(Number(cfOrd.order_amount ?? 0) * 100);
      const isOrderPaid =
        String(cfOrd.order_status || '').toUpperCase() === 'PAID' &&
        (!cfOrd.order_currency || cfOrd.order_currency === 'INR') &&
        orderAmountPaise === order.final_amount_paise;

      if (isOrderPaid || hasSuccessfulPayment) {
        const finalized = await this.finalizePaidOrderInternal(
          order,
          cfPaymentId || `cf_paid_${cfOrderId}`
        );
        return { paid: true, status: 'paid', ...finalized };
      }

      const normalizedStatus = String(cfOrd.order_status || 'ACTIVE').toUpperCase();
      if (normalizedStatus === 'EXPIRED' || normalizedStatus === 'TERMINATED') {
        order.status = 'failed';
        order.failure_reason = `Cashfree order status: ${normalizedStatus}`;
        this.save();
        return { paid: false, status: 'failed', order };
      }

      return { paid: false, status: normalizedStatus.toLowerCase(), order };
    });
  }

  public async syncPendingCashfreeOrdersForUser(
    user: Profile,
    force = false
  ): Promise<{ synced_count: number }> {
    const creds = getCashfreeCredentials();
    if (!creds.configured) return { synced_count: 0 };

    const now = Date.now();
    const lastSync = this.cfSyncTimestamps.get(user.user_id) ?? 0;
    const minCooldownMs = force ? 2500 : 10000;
    if (now - lastSync < minCooldownMs) {
      return { synced_count: 0 };
    }
    this.cfSyncTimestamps.set(user.user_id, now);
    if (this.cfSyncTimestamps.size > 500) {
      const oldest = this.cfSyncTimestamps.keys().next().value;
      if (oldest !== undefined) this.cfSyncTimestamps.delete(oldest);
    }

    const dayAgoMs = Date.now() - 86_400_000;
    const pendingOrders = this.state.orders
      .filter(
        (o) =>
          o.user_id === user.user_id &&
          o.gateway === 'cashfree' &&
          o.status === 'created' &&
          Boolean(o.cashfree_order_id) &&
          Date.parse(o.created_at) >= dayAgoMs
      )
      .slice(0, 5);

    let syncedCount = 0;
    for (const pending of pendingOrders) {
      if (!pending.cashfree_order_id) continue;
      const checked = await this.verifyAndCheckCashfreeOrder({
        user,
        orderId: pending.order_id,
        cashfreeOrderId: pending.cashfree_order_id,
      }).catch(() => ({ paid: false }));
      if (checked.paid) {
        syncedCount += 1;
      }
    }

    return { synced_count: syncedCount };
  }

  public async handleCashfreeWebhook(
    rawBody: Buffer,
    signatureHeader: string,
    timestampHeader: string
  ): Promise<{ handled: boolean; reason?: string }> {
    const creds = getCashfreeCredentials();
    const webhookSecret = creds.webhookSecret;
    if (!webhookSecret) {
      return { handled: false, reason: 'Cashfree webhook secret not configured' };
    }

    const cleanSig = signatureHeader.trim();
    const cleanTs = timestampHeader.trim();
    if (!cleanSig || !cleanTs || !/^\d{10,16}$/.test(cleanTs)) {
      throw new PremiumHttpError(401, 'INVALID_WEBHOOK_HEADERS', 'Missing or invalid Cashfree webhook headers.');
    }

    const tsNum = Number(cleanTs);
    const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > 900_000) {
      throw new PremiumHttpError(401, 'STALE_WEBHOOK_TIMESTAMP', 'Webhook timestamp expired or out of window.');
    }

    const signedPayload = `${cleanTs}${rawBody.toString('utf8')}`;
    const expectedBase64 = crypto
      .createHmac('sha256', webhookSecret)
      .update(signedPayload)
      .digest('base64');

    if (!timingSafeStringEquals(expectedBase64, cleanSig)) {
      throw new PremiumHttpError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Cashfree webhook signature.');
    }

    const event = JSON.parse(rawBody.toString('utf8')) as {
      type?: string;
      data?: {
        order?: {
          order_id?: string;
          order_amount?: number;
          order_currency?: string;
          order_tags?: Record<string, string> | null;
        };
        payment?: {
          cf_payment_id?: string | number;
          payment_status?: string;
          payment_amount?: number;
          payment_currency?: string;
        };
        customer_details?: {
          customer_id?: string;
          customer_email?: string;
          customer_name?: string;
        };
      };
    };

    const paymentStatus = String(event.data?.payment?.payment_status || '').toUpperCase();
    const isSuccessEvent =
      event.type === 'PAYMENT_SUCCESS_WEBHOOK' || paymentStatus === 'SUCCESS';

    if (!isSuccessEvent) {
      return { handled: false, reason: `Ignored event ${event.type || paymentStatus}` };
    }

    const rawOrderId = event.data?.order?.order_id;
    if (!rawOrderId) {
      return { handled: false, reason: 'Missing order_id in Cashfree webhook payload' };
    }

    const cfOrderId = assertSafeCashfreeOrderId(rawOrderId);
    const cfPaymentId = event.data?.payment?.cf_payment_id
      ? String(event.data.payment.cf_payment_id)
      : `cf_webhook_${cfOrderId}`;

    let order = this.state.orders.find((o) => o.cashfree_order_id === cfOrderId);
    if (!order && creds.configured) {
      const tags = event.data?.order?.order_tags ?? {};
      const cust = event.data?.customer_details;
      const fallbackUserId = (tags.user_id || '').trim();
      const fallbackEmail = (tags.user_email || cust?.customer_email || '').trim();
      if (fallbackUserId && fallbackEmail) {
        order =
          (await this.reconstructOrderFromCashfree(cfOrderId, {
            user_id: fallbackUserId,
            email: fallbackEmail,
            full_name: cust?.customer_name || 'Student',
          })) ?? undefined;
      }
    }

    if (!order) {
      return { handled: false, reason: 'Order not found locally' };
    }

    const paidPaise = Math.round(
      Number(event.data?.payment?.payment_amount ?? event.data?.order?.order_amount ?? 0) * 100
    );
    if (paidPaise !== order.final_amount_paise) {
      return { handled: false, reason: 'Webhook amount mismatch' };
    }

    await this.runWithLock(`order:${cfOrderId}`, async () => {
      await this.finalizePaidOrderInternal(order!, cfPaymentId);
    });
    return { handled: true };
  }

  private async finalizePaidOrderInternal(
    order: PaymentOrderRecord,
    gatewayPaymentId: string
  ): Promise<{ order: PaymentOrderRecord; entitlement: UserEntitlementRecord }> {
    const now = new Date().toISOString();
    order.status = 'paid';
    if (order.gateway === 'cashfree') {
      order.cashfree_payment_id = gatewayPaymentId;
    } else {
      order.razorpay_payment_id = gatewayPaymentId;
    }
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
    await this.persistUserSubscriptions(order.user_id);

    // Deduct partial referral coins applied to this order (idempotent by order_id)
    const coinsToDeduct = Math.max(0, Math.round(Number(order.coins_used ?? 0)));
    if (coinsToDeduct > 0 && order.gateway === 'cashfree') {
      try {
        await referralStore.deductCoinsForOrder({
          user: {
            user_id: order.user_id,
            full_name: order.user_name,
            email: order.user_email,
          },
          coins: coinsToDeduct,
          orderId: order.order_id,
          description: `Applied ${coinsToDeduct} Coins discount on ${order.exam_name || 'Subscription'}`,
          type: 'checkout_discount',
          strictBalanceCheck: false,
        });
      } catch {
        // Non-fatal: payment already succeeded
      }
    }

    // Stage 2 Refer & Earn: credit big subscription bonus to referrer on real paid orders (idempotent)
    if ((order.gateway === 'cashfree' || order.gateway === 'razorpay') && order.final_amount_paise > 0) {
      const isAllExamOrder =
        order.scope === 'all_access' &&
        /all\s*exam/i.test(order.exam_name || '');
      try {
        await referralStore.awardReferralBonusForPaidOrder({
          orderId: order.order_id,
          buyerUserId: order.user_id,
          buyerName: order.user_name,
          scope: order.scope,
          planId:
            order.scope === 'all_access'
              ? isAllExamOrder
                ? 'all_exam_pass'
                : 'up_tgt_pass'
              : null,
          planLabel: order.exam_name || (order.scope === 'all_access' ? 'UP TGT Pass' : 'Mock Test'),
          finalPaidPaise: order.final_amount_paise,
          gateway: order.gateway,
        });
      } catch {
        // Non-fatal: entitlement already issued
      }
    }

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
    userEmail?: string;
    userId?: string;
    scope: 'single_test' | 'all_access';
    examId?: string | null;
    examName?: string | null;
    validityDays?: number | null;
    grantedBy: string;
  }): Promise<UserEntitlementRecord> {
    const cleanEmail = (input.userEmail || '').trim().toLowerCase();
    const cleanUserId = (input.userId || '').trim();
    if (!cleanEmail && !cleanUserId) {
      throw new PremiumHttpError(400, 'EMAIL_REQUIRED', 'Select a student or enter their email address.');
    }

    let profile: Profile | null = null;
    if (isSupabaseConfigured()) {
      const { profiles } = await supabaseStore.listAllProfilesAndAttempts();
      profile =
        (cleanUserId ? profiles.find((p) => p.user_id === cleanUserId) : null) ??
        (cleanEmail ? profiles.find((p) => p.email.toLowerCase() === cleanEmail) : null) ??
        null;
    }
    if (!profile) {
      profile =
        (cleanUserId ? cbtStore.getProfileById(cleanUserId) : null) ??
        (cleanEmail ? cbtStore.getProfileByEmail(cleanEmail) : null);
    }
    if (!profile) {
      throw new PremiumHttpError(
        404,
        'STUDENT_NOT_FOUND',
        `No registered account found for ${cleanEmail || cleanUserId}.`
      );
    }

    await this.ensureUserHydrated(profile.user_id, true);

    const now = new Date().toISOString();
    let expiresAt: string | null = null;
    if (input.validityDays !== undefined) {
      if (input.validityDays !== null && Number.isFinite(input.validityDays) && input.validityDays > 0) {
        expiresAt = new Date(Date.now() + Math.round(input.validityDays) * 86_400_000).toISOString();
      } else {
        expiresAt = null;
      }
    } else if (input.scope === 'all_access' && this.state.pass_config.validity_days) {
      expiresAt = new Date(
        Date.now() + this.state.pass_config.validity_days * 86_400_000
      ).toISOString();
    }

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
    await this.persistUserSubscriptions(profile.user_id);
    return entitlement;
  }

  public async updateEntitlement(
    entitlementId: string,
    patch: { expires_at?: string | null; validity_days?: number | null; is_revoked?: boolean }
  ): Promise<UserEntitlementRecord> {
    await this.hydrateAllUsersFromSupabase();
    const ent = this.state.entitlements.find((e) => e.entitlement_id === entitlementId);
    if (!ent) {
      throw new PremiumHttpError(404, 'ENTITLEMENT_NOT_FOUND', 'Subscription record not found.');
    }
    if (typeof patch.is_revoked === 'boolean') {
      ent.is_revoked = patch.is_revoked;
    }
    if (patch.validity_days !== undefined) {
      if (patch.validity_days === null) {
        ent.expires_at = null;
      } else if (Number.isFinite(patch.validity_days) && patch.validity_days > 0) {
        ent.expires_at = new Date(
          Date.now() + Math.round(patch.validity_days) * 86_400_000
        ).toISOString();
      }
    } else if (patch.expires_at !== undefined) {
      ent.expires_at = patch.expires_at ? patch.expires_at : null;
    }
    this.save();
    await this.persistUserSubscriptions(ent.user_id);
    return { ...ent };
  }

  public async revokeEntitlement(entitlementId: string): Promise<UserEntitlementRecord> {
    await this.hydrateAllUsersFromSupabase();
    const ent = this.state.entitlements.find((e) => e.entitlement_id === entitlementId);
    if (!ent) {
      throw new PremiumHttpError(404, 'ENTITLEMENT_NOT_FOUND', 'Entitlement record not found.');
    }
    ent.is_revoked = true;
    this.save();
    await this.persistUserSubscriptions(ent.user_id);
    return { ...ent };
  }
}

export const premiumStore = new PremiumStore();
