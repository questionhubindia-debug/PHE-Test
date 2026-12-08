import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Profile } from '../types/database.ts';
import type {
  CoinTransactionItem,
  ReferralConfig,
  ReferredFriendItem,
} from '../types/student.ts';
import { cbtStore } from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

export interface ReferralWalletRecord {
  user_id: string;
  user_email: string;
  user_name: string;
  referral_code: string;
  balance: number;
  lifetime_earned: number;
  lifetime_spent: number;
  signup_coins_earned: number;
  purchase_coins_earned: number;
  referred_by_user_id: string | null;
  referred_by_code: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReferralAttributionRecord {
  referral_id: string;
  referrer_user_id: string;
  referrer_code: string;
  referred_user_id: string;
  referred_name: string;
  referred_email: string;
  status: 'signed_up' | 'subscribed';
  signup_coins_awarded: number;
  welcome_coins_awarded: number;
  purchase_coins_awarded: number;
  signup_reward_blocked_reason: string | null;
  ip_hash: string | null;
  subscribed_plan_name: string | null;
  rewarded_order_ids: string[];
  created_at: string;
  subscribed_at: string | null;
}

export interface CoinLedgerRecord extends CoinTransactionItem {
  user_id: string;
  user_email: string;
  reference_id: string | null;
}

interface ReferralPersistedState {
  config: ReferralConfig;
  wallets: Record<string, ReferralWalletRecord>;
  code_to_user_id: Record<string, string>;
  attributions: ReferralAttributionRecord[];
  ledger: CoinLedgerRecord[];
  ip_signup_events: Array<{ ip_hash: string; referrer_user_id: string; at: number }>;
  processed_order_coin_debits: Record<string, number>;
  processed_order_referral_bonuses: Record<string, number>;
}

const DATA_DIR = path.join(os.tmpdir(), 'tpe-runtime-data');
const REFERRAL_FILE = path.resolve(DATA_DIR, 'referral-coins-state.json');

if (!REFERRAL_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid referral store path');
}

const IP_HASH_SALT = (
  process.env.REFERRAL_IP_SALT ||
  process.env.SESSION_SECRET ||
  crypto.randomBytes(32).toString('hex')
).trim();

function buildDefaultConfig(): ReferralConfig {
  return {
    is_enabled: true,
    coin_value_inr: 1,
    signup_reward_coins: 10,
    welcome_bonus_coins: 10,
    up_tgt_purchase_bonus_coins: 80,
    all_exam_purchase_bonus_coins: 125,
    single_test_purchase_bonus_coins: 5,
    max_signup_coins_cap: 100,
    allow_partial_coin_discount: true,
    updated_at: new Date().toISOString(),
  };
}

function buildDefaultState(): ReferralPersistedState {
  return {
    config: buildDefaultConfig(),
    wallets: {},
    code_to_user_id: {},
    attributions: [],
    ledger: [],
    ip_signup_events: [],
    processed_order_coin_debits: {},
    processed_order_referral_bonuses: {},
  };
}

export function normalizeReferralCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
}

export function hashClientIp(ip: string | null | undefined): string | null {
  const clean = (ip || '').trim();
  if (!clean || clean === 'unknown') return null;
  return crypto.createHmac('sha256', IP_HASH_SALT).update(clean).digest('hex').slice(0, 24);
}

function maskNameForDisplay(fullName: string, email: string): string {
  const trimmed = (fullName || '').trim();
  if (trimmed.length >= 2) return trimmed.slice(0, 48);
  const prefix = (email || '').split('@')[0] || 'Student';
  return prefix.slice(0, 24);
}

function maskEmailForReferrer(email: string): string {
  const [local = '', domain = ''] = (email || '').split('@');
  if (!local || !domain) return 'student';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export class ReferralHttpError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

class ReferralStore {
  private state: ReferralPersistedState;
  private locks = new Map<string, Promise<unknown>>();
  private lastHydratedAt = 0;
  private inFlightHydration: Promise<void> | null = null;

  constructor() {
    this.state = this.load();
  }

  private async runWithLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const nextChain = prev.then(() => gate);
    this.locks.set(key, nextChain);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(key) === nextChain) {
        this.locks.delete(key);
      }
    }
  }

  private load(): ReferralPersistedState {
    const defaults = buildDefaultState();
    if (!isSupabaseConfigured()) {
      try {
        if (fs.existsSync(REFERRAL_FILE)) {
          const raw = fs.readFileSync(REFERRAL_FILE, 'utf8');
          const parsed = JSON.parse(raw) as Partial<ReferralPersistedState>;
          if (parsed && typeof parsed === 'object') {
            return {
              config: { ...defaults.config, ...(parsed.config ?? {}) },
              wallets: parsed.wallets && typeof parsed.wallets === 'object' ? parsed.wallets : {},
              code_to_user_id:
                parsed.code_to_user_id && typeof parsed.code_to_user_id === 'object'
                  ? parsed.code_to_user_id
                  : {},
              attributions: Array.isArray(parsed.attributions) ? parsed.attributions : [],
              ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
              ip_signup_events: Array.isArray(parsed.ip_signup_events) ? parsed.ip_signup_events : [],
              processed_order_coin_debits:
                parsed.processed_order_coin_debits && typeof parsed.processed_order_coin_debits === 'object'
                  ? parsed.processed_order_coin_debits
                  : {},
              processed_order_referral_bonuses:
                parsed.processed_order_referral_bonuses &&
                typeof parsed.processed_order_referral_bonuses === 'object'
                  ? parsed.processed_order_referral_bonuses
                  : {},
            };
          }
        }
      } catch {
        // Fallback to defaults
      }
    }
    return defaults;
  }

  private saveLocal(): void {
    // Trim IP events older than 48h to keep state lean
    const cutoff = Date.now() - 48 * 3_600_000;
    this.state.ip_signup_events = this.state.ip_signup_events
      .filter((e) => e.at >= cutoff)
      .slice(-1000);
    if (isSupabaseConfigured()) return;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(REFERRAL_FILE, JSON.stringify(this.state), 'utf8');
    } catch {
      // Non-fatal in serverless read-only environments
    }
  }

  public async flushRemote(): Promise<void> {
    this.saveLocal();
    if (!isSupabaseConfigured()) return;
    await Promise.allSettled([
      supabaseStore.saveGlobalConfigBlob('referral-coins-state.json', this.state),
      supabaseStore.syncReferralTablesSnapshot({
        config: this.state.config,
        wallets: Object.values(this.state.wallets),
        attributions: this.state.attributions,
        ledger: this.state.ledger,
      }),
    ]);
  }

  public async ensureHydrated(force = false): Promise<void> {
    if (!isSupabaseConfigured()) return;
    const now = Date.now();
    if (!force && now - this.lastHydratedAt < 45_000) return;
    if (this.inFlightHydration) {
      if (!force && this.lastHydratedAt > 0) return;
      await this.inFlightHydration;
      return;
    }
    const work = (async () => {
      try {
        const [remoteBlob, sqlSnapshot] = await Promise.all([
          supabaseStore.loadGlobalConfigBlob<Partial<ReferralPersistedState>>(
            'referral-coins-state.json'
          ),
          supabaseStore.loadReferralTablesSnapshot(),
        ]);

        const defaults = buildDefaultState();

        if (remoteBlob && typeof remoteBlob === 'object') {
          this.state = {
            config: { ...defaults.config, ...(remoteBlob.config ?? {}) },
            wallets:
              remoteBlob.wallets && typeof remoteBlob.wallets === 'object' ? remoteBlob.wallets : {},
            code_to_user_id:
              remoteBlob.code_to_user_id && typeof remoteBlob.code_to_user_id === 'object'
                ? remoteBlob.code_to_user_id
                : {},
            attributions: Array.isArray(remoteBlob.attributions) ? remoteBlob.attributions : [],
            ledger: Array.isArray(remoteBlob.ledger) ? remoteBlob.ledger : [],
            ip_signup_events: Array.isArray(remoteBlob.ip_signup_events)
              ? remoteBlob.ip_signup_events
              : [],
            processed_order_coin_debits:
              remoteBlob.processed_order_coin_debits &&
              typeof remoteBlob.processed_order_coin_debits === 'object'
                ? remoteBlob.processed_order_coin_debits
                : {},
            processed_order_referral_bonuses:
              remoteBlob.processed_order_referral_bonuses &&
              typeof remoteBlob.processed_order_referral_bonuses === 'object'
                ? remoteBlob.processed_order_referral_bonuses
                : {},
          };
        }

        // If PostgreSQL migration 004 tables are active, merge relational records as authoritative source
        if (sqlSnapshot.tablesReady) {
          if (sqlSnapshot.settings) {
            const s = sqlSnapshot.settings;
            this.state.config = {
              ...this.state.config,
              is_enabled:
                typeof s.is_enabled === 'boolean' ? s.is_enabled : this.state.config.is_enabled,
              coin_value_inr: 1,
              signup_reward_coins: Number(
                s.signup_reward_coins ?? this.state.config.signup_reward_coins
              ),
              welcome_bonus_coins: Number(
                s.welcome_bonus_coins ?? this.state.config.welcome_bonus_coins
              ),
              up_tgt_purchase_bonus_coins: Number(
                s.up_tgt_purchase_bonus_coins ?? this.state.config.up_tgt_purchase_bonus_coins
              ),
              all_exam_purchase_bonus_coins: Number(
                s.all_exam_purchase_bonus_coins ?? this.state.config.all_exam_purchase_bonus_coins
              ),
              single_test_purchase_bonus_coins: Number(
                s.single_test_purchase_bonus_coins ??
                  this.state.config.single_test_purchase_bonus_coins
              ),
              max_signup_coins_cap: Number(
                s.max_signup_coins_cap ?? this.state.config.max_signup_coins_cap
              ),
              allow_partial_coin_discount:
                typeof s.allow_partial_coin_discount === 'boolean'
                  ? s.allow_partial_coin_discount
                  : this.state.config.allow_partial_coin_discount,
              updated_at: String(s.updated_at ?? this.state.config.updated_at),
            };
          }

          if (sqlSnapshot.wallets.length > 0) {
            for (const row of sqlSnapshot.wallets) {
              const uid = String(row.user_id || '');
              const code = normalizeReferralCode(String(row.referral_code || ''));
              if (!uid || !code) continue;
              const rec: ReferralWalletRecord = {
                user_id: uid,
                user_email: String(row.user_email || ''),
                user_name: String(row.user_name || 'Student'),
                referral_code: code,
                balance: Math.max(0, Number(row.balance ?? 0)),
                lifetime_earned: Math.max(0, Number(row.lifetime_earned ?? 0)),
                lifetime_spent: Math.max(0, Number(row.lifetime_spent ?? 0)),
                signup_coins_earned: Math.max(0, Number(row.signup_coins_earned ?? 0)),
                purchase_coins_earned: Math.max(0, Number(row.purchase_coins_earned ?? 0)),
                referred_by_user_id: row.referred_by_user_id ? String(row.referred_by_user_id) : null,
                referred_by_code: row.referred_by_code ? String(row.referred_by_code) : null,
                created_at: String(row.created_at || new Date().toISOString()),
                updated_at: String(row.updated_at || new Date().toISOString()),
              };
              this.state.wallets[uid] = rec;
              this.state.code_to_user_id[code] = uid;
            }
          }

          if (sqlSnapshot.attributions.length > 0) {
            const seenAttrIds = new Set<string>();
            const mergedAttrs: ReferralAttributionRecord[] = [];
            for (const row of sqlSnapshot.attributions) {
              const rid = String(row.referral_id || '');
              if (!rid || seenAttrIds.has(rid)) continue;
              seenAttrIds.add(rid);
              mergedAttrs.push({
                referral_id: rid,
                referrer_user_id: String(row.referrer_user_id || ''),
                referrer_code: String(row.referrer_code || ''),
                referred_user_id: String(row.referred_user_id || ''),
                referred_name: String(row.referred_name || 'Student'),
                referred_email: String(row.referred_email || ''),
                status: row.status === 'subscribed' ? 'subscribed' : 'signed_up',
                signup_coins_awarded: Number(row.signup_coins_awarded ?? 0),
                welcome_coins_awarded: Number(row.welcome_coins_awarded ?? 0),
                purchase_coins_awarded: Number(row.purchase_coins_awarded ?? 0),
                signup_reward_blocked_reason: row.signup_reward_blocked_reason
                  ? String(row.signup_reward_blocked_reason)
                  : null,
                ip_hash: row.ip_hash ? String(row.ip_hash) : null,
                subscribed_plan_name: row.subscribed_plan_name
                  ? String(row.subscribed_plan_name)
                  : null,
                rewarded_order_ids: Array.isArray(row.rewarded_order_ids)
                  ? (row.rewarded_order_ids as string[])
                  : [],
                created_at: String(row.created_at || new Date().toISOString()),
                subscribed_at: row.subscribed_at ? String(row.subscribed_at) : null,
              });
            }
            this.state.attributions = mergedAttrs;
          }

          if (sqlSnapshot.ledger.length > 0) {
            const seenTx = new Set<string>();
            const mergedLedger: CoinLedgerRecord[] = [];
            for (const row of sqlSnapshot.ledger) {
              const txId = String(row.tx_id || '');
              if (!txId || seenTx.has(txId)) continue;
              seenTx.add(txId);
              mergedLedger.push({
                tx_id: txId,
                user_id: String(row.user_id || ''),
                user_email: String(row.user_email || ''),
                type: String(row.tx_type || 'admin_adjustment') as CoinLedgerRecord['type'],
                delta: Number(row.delta ?? 0),
                balance_after: Number(row.balance_after ?? 0),
                description: String(row.description || ''),
                reference_id: row.reference_id ? String(row.reference_id) : null,
                created_at: String(row.created_at || new Date().toISOString()),
              });
            }
            this.state.ledger = mergedLedger;
          }

          // If SQL tables exist but have fewer wallets than local/blob, push existing data up once
          if (
            Object.keys(this.state.wallets).length > sqlSnapshot.wallets.length ||
            this.state.attributions.length > sqlSnapshot.attributions.length
          ) {
            void supabaseStore.syncReferralTablesSnapshot({
              config: this.state.config,
              wallets: Object.values(this.state.wallets),
              attributions: this.state.attributions,
              ledger: this.state.ledger,
            });
          }
        }

        // Always rebuild code_to_user_id index from wallets to guarantee consistency
        for (const w of Object.values(this.state.wallets)) {
          if (w.referral_code) {
            this.state.code_to_user_id[w.referral_code] = w.user_id;
          }
        }

        this.saveLocal();
        this.lastHydratedAt = Date.now();
      } catch {
        // Keep local state
      }
    })().finally(() => {
      this.inFlightHydration = null;
    });
    this.inFlightHydration = work;
    if (force || this.lastHydratedAt === 0) {
      await work;
    }
  }

  public getConfig(): ReferralConfig {
    return { ...this.state.config };
  }

  public async updateConfig(patch: Partial<ReferralConfig>): Promise<ReferralConfig> {
    await this.ensureHydrated(true);
    const cur = this.state.config;
    const clampInt = (val: unknown, min: number, max: number, fallback: number): number => {
      if (val === undefined || val === null || val === '') return fallback;
      const n = Math.round(Number(val));
      if (!Number.isFinite(n)) return fallback;
      return Math.max(min, Math.min(max, n));
    };

    this.state.config = {
      is_enabled: typeof patch.is_enabled === 'boolean' ? patch.is_enabled : cur.is_enabled,
      coin_value_inr: 1,
      signup_reward_coins: clampInt(patch.signup_reward_coins, 0, 200, cur.signup_reward_coins),
      welcome_bonus_coins: clampInt(patch.welcome_bonus_coins, 0, 200, cur.welcome_bonus_coins),
      up_tgt_purchase_bonus_coins: clampInt(
        patch.up_tgt_purchase_bonus_coins,
        0,
        500,
        cur.up_tgt_purchase_bonus_coins
      ),
      all_exam_purchase_bonus_coins: clampInt(
        patch.all_exam_purchase_bonus_coins,
        0,
        1000,
        cur.all_exam_purchase_bonus_coins
      ),
      single_test_purchase_bonus_coins: clampInt(
        patch.single_test_purchase_bonus_coins,
        0,
        100,
        cur.single_test_purchase_bonus_coins
      ),
      max_signup_coins_cap: clampInt(patch.max_signup_coins_cap, 0, 5000, cur.max_signup_coins_cap),
      allow_partial_coin_discount:
        typeof patch.allow_partial_coin_discount === 'boolean'
          ? patch.allow_partial_coin_discount
          : cur.allow_partial_coin_discount,
      updated_at: new Date().toISOString(),
    };
    await this.flushRemote();
    return this.getConfig();
  }

  private generateUniqueCode(user: Pick<Profile, 'user_id' | 'full_name' | 'email'>): string {
    const cleanName = (user.full_name || user.email.split('@')[0] || 'TPE')
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 5);
    const prefix = cleanName.length >= 3 ? cleanName : `${cleanName}PE`.slice(0, 4);
    const baseHash = crypto
      .createHash('sha256')
      .update(user.user_id)
      .digest('hex')
      .toUpperCase();

    for (let attempt = 0; attempt < 12; attempt += 1) {
      const suffix =
        attempt === 0
          ? baseHash.slice(0, 4)
          : crypto.randomBytes(2).toString('hex').toUpperCase();
      const candidate = `${prefix}${suffix}`.slice(0, 10);
      const existingOwner = this.state.code_to_user_id[candidate];
      if (!existingOwner || existingOwner === user.user_id) {
        return candidate;
      }
    }
    return `PE${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  }

  public ensureWallet(user: Pick<Profile, 'user_id' | 'full_name' | 'email'>): {
    wallet: ReferralWalletRecord;
    created: boolean;
  } {
    const existing = this.state.wallets[user.user_id];
    if (existing) {
      let dirty = false;
      if (user.full_name && existing.user_name !== user.full_name) {
        existing.user_name = user.full_name;
        dirty = true;
      }
      if (user.email && existing.user_email !== user.email) {
        existing.user_email = user.email;
        dirty = true;
      }
      if (!this.state.code_to_user_id[existing.referral_code]) {
        this.state.code_to_user_id[existing.referral_code] = existing.user_id;
        dirty = true;
      }
      if (dirty) existing.updated_at = new Date().toISOString();
      return { wallet: existing, created: false };
    }

    const code = this.generateUniqueCode(user);
    const now = new Date().toISOString();
    const wallet: ReferralWalletRecord = {
      user_id: user.user_id,
      user_email: user.email,
      user_name: user.full_name || user.email.split('@')[0] || 'Student',
      referral_code: code,
      balance: 0,
      lifetime_earned: 0,
      lifetime_spent: 0,
      signup_coins_earned: 0,
      purchase_coins_earned: 0,
      referred_by_user_id: null,
      referred_by_code: null,
      created_at: now,
      updated_at: now,
    };
    this.state.wallets[user.user_id] = wallet;
    this.state.code_to_user_id[code] = user.user_id;
    return { wallet, created: true };
  }

  public getWalletByUserIdSync(userId: string): ReferralWalletRecord | null {
    const existing = this.state.wallets[userId];
    return existing ? { ...existing } : null;
  }

  public getWalletForIdentitySync(
    userId: string,
    email?: string | null
  ): ReferralWalletRecord | null {
    const direct = this.state.wallets[userId];
    if (direct) return { ...direct };
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) return null;
    for (const w of Object.values(this.state.wallets)) {
      if ((w.user_email || '').trim().toLowerCase() === cleanEmail) {
        return { ...w };
      }
    }
    return null;
  }

  public getReferralCountsForUser(userId: string): {
    referred_count: number;
    converted_count: number;
  } {
    let referredCount = 0;
    let convertedCount = 0;
    for (const a of this.state.attributions) {
      if (a.referrer_user_id === userId) {
        referredCount += 1;
        if (a.status === 'subscribed') convertedCount += 1;
      }
    }
    return { referred_count: referredCount, converted_count: convertedCount };
  }

  public async ensureUserWalletPersisted(
    user: Pick<Profile, 'user_id' | 'full_name' | 'email'>
  ): Promise<ReferralWalletRecord> {
    if (this.lastHydratedAt > 0 && this.state.wallets[user.user_id]) {
      return { ...this.state.wallets[user.user_id] };
    }
    await this.ensureHydrated();
    const { wallet, created } = this.ensureWallet(user);
    if (created) {
      await this.flushRemote();
    }
    return { ...wallet };
  }

  public async provisionMissingWalletsForAllUsers(): Promise<{
    total_profiles: number;
    newly_provisioned: number;
    total_wallets: number;
  }> {
    await this.ensureHydrated(true);
    let profiles: Profile[] = [];
    if (isSupabaseConfigured()) {
      try {
        const res = await supabaseStore.listAllProfilesAndAttempts();
        profiles = res.profiles;
      } catch {
        profiles = [];
      }
    } else {
      profiles = cbtStore.listAllProfilesAndAttempts().profiles;
    }

    let newlyProvisioned = 0;
    for (const p of profiles) {
      if (!p?.user_id) continue;
      const { created } = this.ensureWallet(p);
      if (created) newlyProvisioned += 1;
    }
    if (newlyProvisioned > 0) {
      await this.flushRemote();
    }
    return {
      total_profiles: profiles.length,
      newly_provisioned: newlyProvisioned,
      total_wallets: Object.keys(this.state.wallets).length,
    };
  }

  public getWalletBalance(userId: string): number {
    return Math.max(0, Math.round(this.state.wallets[userId]?.balance ?? 0));
  }

  public resolveReferralCode(rawCode: string): {
    valid: boolean;
    code: string;
    referrer_name: string | null;
    referrer_user_id: string | null;
  } {
    const code = normalizeReferralCode(rawCode);
    if (!code || code.length < 4) {
      return { valid: false, code, referrer_name: null, referrer_user_id: null };
    }
    const ownerId = this.state.code_to_user_id[code];
    if (!ownerId) {
      return { valid: false, code, referrer_name: null, referrer_user_id: null };
    }
    const wallet = this.state.wallets[ownerId];
    if (!wallet) {
      return { valid: false, code, referrer_name: null, referrer_user_id: null };
    }
    return {
      valid: true,
      code,
      referrer_name: maskNameForDisplay(wallet.user_name, wallet.user_email),
      referrer_user_id: ownerId,
    };
  }

  private pushLedger(entry: Omit<CoinLedgerRecord, 'tx_id' | 'created_at'>): CoinLedgerRecord {
    const record: CoinLedgerRecord = {
      tx_id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      ...entry,
    };
    this.state.ledger.unshift(record);
    if (this.state.ledger.length > 5000) {
      this.state.ledger = this.state.ledger.slice(0, 5000);
    }
    return record;
  }

  /**
   * Stage 1: Bind a newly registered/logged-in student to a referrer and award
   * the small signup/login coin reward + optional welcome bonus safely.
   */
  public async recordReferralOnSignup(input: {
    newUser: Profile;
    referralCodeRaw: string;
    clientIp?: string | null;
    enforceFreshAccountWindow?: boolean;
  }): Promise<{
    applied: boolean;
    message: string;
    welcome_coins_awarded: number;
    signup_coins_awarded_to_referrer: number;
  }> {
    await this.ensureHydrated();
    const cfg = this.state.config;
    if (!cfg.is_enabled) {
      return {
        applied: false,
        message: 'Referral program is currently paused.',
        welcome_coins_awarded: 0,
        signup_coins_awarded_to_referrer: 0,
      };
    }

    const code = normalizeReferralCode(input.referralCodeRaw);
    if (!code) {
      return {
        applied: false,
        message: 'No referral code provided.',
        welcome_coins_awarded: 0,
        signup_coins_awarded_to_referrer: 0,
      };
    }

    return this.runWithLock(`referral-claim:${input.newUser.user_id}`, async () => {
      const { wallet: newWallet } = this.ensureWallet(input.newUser);

      // Immutable: already attributed once
      if (newWallet.referred_by_user_id) {
        return {
          applied: false,
          message: 'A referral code has already been applied to your account.',
          welcome_coins_awarded: 0,
          signup_coins_awarded_to_referrer: 0,
        };
      }

      // If claimed post-signup (e.g. Google OAuth), ensure account is newly created (<= 24h)
      if (input.enforceFreshAccountWindow) {
        const createdMs = Date.parse(input.newUser.created_at || '');
        if (!Number.isNaN(createdMs) && Date.now() - createdMs > 24 * 3_600_000) {
          return {
            applied: false,
            message: 'Referral codes can only be applied on new accounts within 24 hours of signup.',
            welcome_coins_awarded: 0,
            signup_coins_awarded_to_referrer: 0,
          };
        }
      }

      const referrerId = this.state.code_to_user_id[code];
      if (!referrerId) {
        return {
          applied: false,
          message: 'Referral code not found.',
          welcome_coins_awarded: 0,
          signup_coins_awarded_to_referrer: 0,
        };
      }

      const referrerWallet = this.state.wallets[referrerId];
      if (!referrerWallet) {
        return {
          applied: false,
          message: 'Referral code owner not found.',
          welcome_coins_awarded: 0,
          signup_coins_awarded_to_referrer: 0,
        };
      }

      // Block self-referrals by user_id or normalized email
      if (
        referrerWallet.user_id === input.newUser.user_id ||
        referrerWallet.user_email.trim().toLowerCase() === input.newUser.email.trim().toLowerCase()
      ) {
        return {
          applied: false,
          message: 'You cannot refer your own account.',
          welcome_coins_awarded: 0,
          signup_coins_awarded_to_referrer: 0,
        };
      }

      // Guard: prevent circular A->B and B->A referrals
      if (referrerWallet.referred_by_user_id === input.newUser.user_id) {
        return {
          applied: false,
          message: 'Mutual referral loops are not allowed.',
          welcome_coins_awarded: 0,
          signup_coins_awarded_to_referrer: 0,
        };
      }

      // Anti-abuse check for Stage-1 signup coins (IP hash rate-limit + referrer free-signup cap)
      const ipHash = hashClientIp(input.clientIp);
      const nowMs = Date.now();
      const dayCutoff = nowMs - 24 * 3_600_000;
      const recentIpEvents = ipHash
        ? this.state.ip_signup_events.filter((e) => e.ip_hash === ipHash && e.at >= dayCutoff)
        : [];
      const ipHitSameReferrer = recentIpEvents.some((e) => e.referrer_user_id === referrerId);
      const ipHitTooMany = recentIpEvents.length >= 2;

      let blockedReason: string | null = null;
      let signupCoinsToReferrer = cfg.signup_reward_coins;
      let welcomeCoinsToNewUser = cfg.welcome_bonus_coins;

      if (ipHitSameReferrer || ipHitTooMany) {
        blockedReason = 'Same network signup limit reached (purchase bonus still eligible)';
        signupCoinsToReferrer = 0;
        welcomeCoinsToNewUser = 0;
      } else if (
        cfg.max_signup_coins_cap > 0 &&
        referrerWallet.signup_coins_earned >= cfg.max_signup_coins_cap
      ) {
        blockedReason = `Referrer reached ${cfg.max_signup_coins_cap} free-signup coin cap (purchase bonus still eligible)`;
        signupCoinsToReferrer = 0;
      } else if (
        cfg.max_signup_coins_cap > 0 &&
        referrerWallet.signup_coins_earned + signupCoinsToReferrer > cfg.max_signup_coins_cap
      ) {
        signupCoinsToReferrer = Math.max(0, cfg.max_signup_coins_cap - referrerWallet.signup_coins_earned);
      }

      const nowIso = new Date().toISOString();
      newWallet.referred_by_user_id = referrerWallet.user_id;
      newWallet.referred_by_code = code;
      newWallet.updated_at = nowIso;

      if (signupCoinsToReferrer > 0) {
        referrerWallet.balance += signupCoinsToReferrer;
        referrerWallet.lifetime_earned += signupCoinsToReferrer;
        referrerWallet.signup_coins_earned += signupCoinsToReferrer;
        referrerWallet.updated_at = nowIso;
        this.pushLedger({
          user_id: referrerWallet.user_id,
          user_email: referrerWallet.user_email,
          type: 'referral_signup',
          delta: signupCoinsToReferrer,
          balance_after: referrerWallet.balance,
          description: `Referral signup reward — ${maskNameForDisplay(input.newUser.full_name, input.newUser.email)} joined`,
          reference_id: input.newUser.user_id,
        });
      }

      if (welcomeCoinsToNewUser > 0) {
        newWallet.balance += welcomeCoinsToNewUser;
        newWallet.lifetime_earned += welcomeCoinsToNewUser;
        newWallet.updated_at = nowIso;
        this.pushLedger({
          user_id: newWallet.user_id,
          user_email: newWallet.user_email,
          type: 'welcome_bonus',
          delta: welcomeCoinsToNewUser,
          balance_after: newWallet.balance,
          description: `Welcome referral bonus using code ${code}`,
          reference_id: referrerWallet.user_id,
        });
      }

      if (ipHash && (signupCoinsToReferrer > 0 || welcomeCoinsToNewUser > 0)) {
        this.state.ip_signup_events.push({
          ip_hash: ipHash,
          referrer_user_id: referrerWallet.user_id,
          at: nowMs,
        });
      }

      this.state.attributions.unshift({
        referral_id: crypto.randomUUID(),
        referrer_user_id: referrerWallet.user_id,
        referrer_code: code,
        referred_user_id: input.newUser.user_id,
        referred_name: maskNameForDisplay(input.newUser.full_name, input.newUser.email),
        referred_email: input.newUser.email,
        status: 'signed_up',
        signup_coins_awarded: signupCoinsToReferrer,
        welcome_coins_awarded: welcomeCoinsToNewUser,
        purchase_coins_awarded: 0,
        signup_reward_blocked_reason: blockedReason,
        ip_hash: ipHash,
        subscribed_plan_name: null,
        rewarded_order_ids: [],
        created_at: nowIso,
        subscribed_at: null,
      });

      await this.flushRemote();

      return {
        applied: true,
        message:
          welcomeCoinsToNewUser > 0
            ? `Referral code ${code} applied! You earned ${welcomeCoinsToNewUser} Welcome Coins.`
            : `Referral code ${code} linked to your account.`,
        welcome_coins_awarded: welcomeCoinsToNewUser,
        signup_coins_awarded_to_referrer: signupCoinsToReferrer,
      };
    });
  }

  /**
   * Stage 2: Credit big bonus coins to the referrer when their referred student
   * completes a REAL paid Cashfree purchase (idempotent per order_id).
   */
  public async awardReferralBonusForPaidOrder(input: {
    orderId: string;
    buyerUserId: string;
    buyerName: string;
    scope: 'single_test' | 'all_access';
    planId: 'up_tgt_pass' | 'all_exam_pass' | null;
    planLabel: string;
    finalPaidPaise: number;
    gateway: string;
  }): Promise<{ rewarded: boolean; coins: number; referrer_user_id: string | null }> {
    await this.ensureHydrated();
    const cfg = this.state.config;

    // Only real paid gateway purchases qualify (never 100% free coupons, admin grants, or coin-only redemptions)
    if (
      !cfg.is_enabled ||
      (input.gateway !== 'cashfree' && input.gateway !== 'razorpay') ||
      input.finalPaidPaise <= 0
    ) {
      return { rewarded: false, coins: 0, referrer_user_id: null };
    }

    return this.runWithLock(`order-referral:${input.orderId}`, async () => {
      if (this.state.processed_order_referral_bonuses[input.orderId] !== undefined) {
        return { rewarded: false, coins: 0, referrer_user_id: null };
      }

      const buyerWallet = this.state.wallets[input.buyerUserId];
      if (!buyerWallet?.referred_by_user_id) {
        this.state.processed_order_referral_bonuses[input.orderId] = 0;
        return { rewarded: false, coins: 0, referrer_user_id: null };
      }

      const referrerWallet = this.state.wallets[buyerWallet.referred_by_user_id];
      if (!referrerWallet || referrerWallet.user_id === input.buyerUserId) {
        this.state.processed_order_referral_bonuses[input.orderId] = 0;
        return { rewarded: false, coins: 0, referrer_user_id: null };
      }

      let bonusCoins = 0;
      if (input.scope === 'all_access') {
        bonusCoins =
          input.planId === 'all_exam_pass'
            ? cfg.all_exam_purchase_bonus_coins
            : cfg.up_tgt_purchase_bonus_coins;
      } else {
        bonusCoins = cfg.single_test_purchase_bonus_coins;
      }

      // Cap bonus so reward never exceeds 50% of actual cash paid (protects platform unit economics)
      const actualPaidInr = Math.floor(input.finalPaidPaise / 100);
      const maxEconomicBonus = Math.max(0, Math.floor(actualPaidInr * 0.5));
      bonusCoins = Math.min(bonusCoins, maxEconomicBonus);

      if (bonusCoins <= 0) {
        this.state.processed_order_referral_bonuses[input.orderId] = 0;
        return { rewarded: false, coins: 0, referrer_user_id: referrerWallet.user_id };
      }

      const nowIso = new Date().toISOString();
      referrerWallet.balance += bonusCoins;
      referrerWallet.lifetime_earned += bonusCoins;
      referrerWallet.purchase_coins_earned += bonusCoins;
      referrerWallet.updated_at = nowIso;

      this.pushLedger({
        user_id: referrerWallet.user_id,
        user_email: referrerWallet.user_email,
        type: 'referral_purchase',
        delta: bonusCoins,
        balance_after: referrerWallet.balance,
        description: `Subscription referral bonus — ${maskNameForDisplay(input.buyerName, buyerWallet.user_email)} bought ${input.planLabel}`,
        reference_id: input.orderId,
      });

      const attr = this.state.attributions.find((a) => a.referred_user_id === input.buyerUserId);
      if (attr) {
        attr.status = 'subscribed';
        attr.purchase_coins_awarded += bonusCoins;
        attr.subscribed_plan_name = input.planLabel;
        attr.subscribed_at = attr.subscribed_at || nowIso;
        if (!attr.rewarded_order_ids.includes(input.orderId)) {
          attr.rewarded_order_ids.push(input.orderId);
        }
      }

      this.state.processed_order_referral_bonuses[input.orderId] = bonusCoins;
      await this.flushRemote();

      return { rewarded: true, coins: bonusCoins, referrer_user_id: referrerWallet.user_id };
    });
  }

  /**
   * Atomically deduct coins when a user redeems coins for a 100% free pass/test
   * or when a partial-coin Cashfree order completes.
   */
  public async deductCoinsForOrder(input: {
    user: Pick<Profile, 'user_id' | 'full_name' | 'email'>;
    coins: number;
    orderId: string;
    description: string;
    type: 'pass_redemption' | 'checkout_discount';
    strictBalanceCheck: boolean;
  }): Promise<{ deducted: number; balance_after: number }> {
    await this.ensureHydrated();
    const cleanCoins = Math.max(0, Math.round(input.coins));
    if (cleanCoins <= 0) {
      return { deducted: 0, balance_after: this.getWalletBalance(input.user.user_id) };
    }

    return this.runWithLock(`wallet:${input.user.user_id}`, async () => {
      if (this.state.processed_order_coin_debits[input.orderId] !== undefined) {
        return {
          deducted: this.state.processed_order_coin_debits[input.orderId],
          balance_after: this.getWalletBalance(input.user.user_id),
        };
      }

      const { wallet } = this.ensureWallet(input.user);
      if (input.strictBalanceCheck && wallet.balance < cleanCoins) {
        throw new ReferralHttpError(
          400,
          'INSUFFICIENT_COINS',
          `You need ${cleanCoins} coins to unlock this, but your wallet has ${wallet.balance} coins.`
        );
      }

      const toDeduct = Math.min(wallet.balance, cleanCoins);
      wallet.balance = Math.max(0, wallet.balance - toDeduct);
      wallet.lifetime_spent += toDeduct;
      wallet.updated_at = new Date().toISOString();

      if (toDeduct > 0) {
        this.pushLedger({
          user_id: wallet.user_id,
          user_email: wallet.user_email,
          type: input.type,
          delta: -toDeduct,
          balance_after: wallet.balance,
          description: input.description,
          reference_id: input.orderId,
        });
      }

      this.state.processed_order_coin_debits[input.orderId] = toDeduct;
      await this.flushRemote();
      return { deducted: toDeduct, balance_after: wallet.balance };
    });
  }

  public async adminAdjustCoins(input: {
    targetUser: Pick<Profile, 'user_id' | 'full_name' | 'email'>;
    delta: number;
    reason: string;
    actorEmail: string;
  }): Promise<{ wallet: ReferralWalletRecord; tx: CoinLedgerRecord }> {
    await this.ensureHydrated(true);
    const cleanDelta = Math.round(Number(input.delta));
    if (!Number.isFinite(cleanDelta) || cleanDelta === 0 || Math.abs(cleanDelta) > 10000) {
      throw new ReferralHttpError(
        400,
        'INVALID_COIN_DELTA',
        'Coin adjustment must be a non-zero whole number between -10000 and +10000.'
      );
    }

    return this.runWithLock(`wallet:${input.targetUser.user_id}`, async () => {
      const { wallet } = this.ensureWallet(input.targetUser);
      const nextBalance = Math.max(0, wallet.balance + cleanDelta);
      const actualDelta = nextBalance - wallet.balance;
      wallet.balance = nextBalance;
      if (actualDelta > 0) {
        wallet.lifetime_earned += actualDelta;
      } else {
        wallet.lifetime_spent += Math.abs(actualDelta);
      }
      wallet.updated_at = new Date().toISOString();

      const tx = this.pushLedger({
        user_id: wallet.user_id,
        user_email: wallet.user_email,
        type: 'admin_adjustment',
        delta: actualDelta,
        balance_after: wallet.balance,
        description: `${input.reason.trim() || 'Admin coin adjustment'} (by ${input.actorEmail})`,
        reference_id: null,
      });

      await this.flushRemote();
      return { wallet: { ...wallet }, tx };
    });
  }

  public async getStudentDashboardData(user: Profile): Promise<{
    wallet: ReferralWalletRecord;
    referred_friends: ReferredFriendItem[];
    transactions: CoinTransactionItem[];
    referred_by_name: string | null;
  }> {
    await this.ensureHydrated();
    const { wallet, created } = this.ensureWallet(user);
    if (created) {
      await this.flushRemote();
    }

    const friends: ReferredFriendItem[] = this.state.attributions
      .filter((a) => a.referrer_user_id === user.user_id)
      .slice(0, 50)
      .map((a) => ({
        referral_id: a.referral_id,
        friend_name: a.referred_name,
        friend_email_masked: maskEmailForReferrer(a.referred_email),
        status: a.status,
        signup_coins_awarded: a.signup_coins_awarded,
        purchase_coins_awarded: a.purchase_coins_awarded,
        total_coins_earned: a.signup_coins_awarded + a.purchase_coins_awarded,
        subscribed_plan_name: a.subscribed_plan_name,
        joined_at: a.created_at,
        subscribed_at: a.subscribed_at,
      }));

    const transactions: CoinTransactionItem[] = this.state.ledger
      .filter((tx) => tx.user_id === user.user_id)
      .slice(0, 40)
      .map((tx) => ({
        tx_id: tx.tx_id,
        type: tx.type,
        delta: tx.delta,
        balance_after: tx.balance_after,
        description: tx.description,
        created_at: tx.created_at,
      }));

    const referrerWallet = wallet.referred_by_user_id
      ? this.state.wallets[wallet.referred_by_user_id]
      : null;

    return {
      wallet: { ...wallet },
      referred_friends: friends,
      transactions,
      referred_by_name: referrerWallet
        ? maskNameForDisplay(referrerWallet.user_name, referrerWallet.user_email)
        : null,
    };
  }

  public getQuickSummary(): {
    total_wallets: number;
    total_referrals: number;
    converted_referrals: number;
    total_coins_circulating: number;
  } {
    const wallets = Object.values(this.state.wallets);
    let circulating = 0;
    for (const w of wallets) {
      circulating += Math.max(0, Number(w.balance ?? 0));
    }
    let converted = 0;
    for (const a of this.state.attributions) {
      if (a.status === 'subscribed') converted += 1;
    }
    return {
      total_wallets: wallets.length,
      total_referrals: this.state.attributions.length,
      converted_referrals: converted,
      total_coins_circulating: circulating,
    };
  }

  public async getAdminOverview(): Promise<{
    config: ReferralConfig;
    database_status: {
      sql_tables_ready: boolean;
      storage_mode: 'supabase_sql_tables' | 'supabase_config_blob' | 'local_json';
      tables: Array<{ table: string; exists: boolean; row_count: number | null }>;
      migration_file: string;
    };
    summary: {
      total_wallets: number;
      total_referrals: number;
      converted_referrals: number;
      total_coins_issued: number;
      total_coins_redeemed: number;
      total_coins_circulating: number;
    };
    top_referrers: Array<{
      user_id: string;
      user_name: string;
      user_email: string;
      referral_code: string;
      referred_by_code: string | null;
      balance: number;
      lifetime_earned: number;
      lifetime_spent: number;
      referred_count: number;
      converted_count: number;
      created_at: string;
    }>;
    all_wallets: Array<{
      user_id: string;
      user_name: string;
      user_email: string;
      referral_code: string;
      referred_by_code: string | null;
      balance: number;
      lifetime_earned: number;
      lifetime_spent: number;
      referred_count: number;
      converted_count: number;
      created_at: string;
    }>;
    recent_referrals: ReferralAttributionRecord[];
    recent_transactions: CoinLedgerRecord[];
  }> {
    await this.provisionMissingWalletsForAllUsers();
    const tableStatus = await supabaseStore.getReferralTablesStatus();
    const wallets = Object.values(this.state.wallets);
    const countByReferrer = new Map<string, { total: number; converted: number }>();
    for (const a of this.state.attributions) {
      const cur = countByReferrer.get(a.referrer_user_id) ?? { total: 0, converted: 0 };
      cur.total += 1;
      if (a.status === 'subscribed') cur.converted += 1;
      countByReferrer.set(a.referrer_user_id, cur);
    }

    const totalCoinsIssued = wallets.reduce((acc, w) => acc + w.lifetime_earned, 0);
    const totalCoinsRedeemed = wallets.reduce((acc, w) => acc + w.lifetime_spent, 0);
    const totalCoinsCirculating = wallets.reduce((acc, w) => acc + w.balance, 0);
    const convertedReferrals = this.state.attributions.filter((a) => a.status === 'subscribed').length;

    const allWallets = wallets
      .map((w) => {
        const counts = countByReferrer.get(w.user_id) ?? { total: 0, converted: 0 };
        return {
          user_id: w.user_id,
          user_name: w.user_name,
          user_email: w.user_email,
          referral_code: w.referral_code,
          referred_by_code: w.referred_by_code,
          balance: w.balance,
          lifetime_earned: w.lifetime_earned,
          lifetime_spent: w.lifetime_spent,
          referred_count: counts.total,
          converted_count: counts.converted,
          created_at: w.created_at,
        };
      })
      .sort(
        (a, b) =>
          b.converted_count - a.converted_count ||
          b.referred_count - a.referred_count ||
          b.balance - a.balance ||
          Date.parse(b.created_at) - Date.parse(a.created_at)
      );

    const topReferrers = allWallets
      .filter((w) => w.referred_count > 0 || w.balance > 0 || w.lifetime_earned > 0)
      .slice(0, 30);

    const storageMode = !isSupabaseConfigured()
      ? 'local_json'
      : tableStatus.ready
        ? 'supabase_sql_tables'
        : 'supabase_config_blob';

    return {
      config: this.getConfig(),
      database_status: {
        sql_tables_ready: tableStatus.ready,
        storage_mode: storageMode,
        tables: tableStatus.tables,
        migration_file: 'supabase/migrations/004_referral_system.sql',
      },
      summary: {
        total_wallets: wallets.length,
        total_referrals: this.state.attributions.length,
        converted_referrals: convertedReferrals,
        total_coins_issued: totalCoinsIssued,
        total_coins_redeemed: totalCoinsRedeemed,
        total_coins_circulating: totalCoinsCirculating,
      },
      top_referrers: topReferrers,
      all_wallets: allWallets.slice(0, 250),
      recent_referrals: this.state.attributions.slice(0, 50),
      recent_transactions: this.state.ledger.slice(0, 50),
    };
  }
}

export const referralStore = new ReferralStore();
