import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  ActiveExamQuestion,
  AdminOverviewPayload,
  AdminQuestionRecord,
  AttemptAnswer,
  AttemptHistoryItem,
  AttemptReviewPayload,
  AttemptSessionPayload,
  Exam,
  ExamAttempt,
  ExamCatalogItem,
  ExamCategory,
  ExamQuestionMap,
  ExamSection,
  Profile,
  Question,
  QuestionAnswerKey,
  QuestionDifficulty,
  QuestionOption,
  QuestionType,
  ReviewQuestionItem,
  SectionPerformance,
  TableRowCounts,
} from '../types/database.ts';
import {
  getCachedTokenProfile,
  getOrSetCached,
  invalidateAttemptCaches,
  invalidateCacheKey,
  invalidateCatalogCaches,
  invalidateUserAuthCaches,
  setCachedTokenProfile,
} from './cache.ts';
import {
  createSeedDatabase,
  DEFAULT_UP_TGT_CATEGORY_IDS,
  DEPRECATED_SEED_EXAM_IDS,
  DEPRECATED_SEED_QUESTION_IDS,
  DEPRECATED_SEED_SECTION_IDS,
  IDS,
  LEGACY_CATEGORY_IDS,
  QUESTION_STIMULI,
} from './seedData.ts';
import { buildFreeTenMarkSeedRecords, RETIRED_FREE_MOCK_EXAM_IDS } from './freeTenMarkMocks.ts';
import {
  buildPasscodeAdminProfile,
  PASSCODE_ADMIN_USER_ID,
  validateSafeImageUrl,
} from './store.ts';

export const BLUEPRINT_TABLE_NAMES: Array<keyof TableRowCounts> = [
  'profiles',
  'exam_categories',
  'exams',
  'exam_sections',
  'questions',
  'question_options',
  'question_answer_key',
  'exam_question_map',
  'exam_attempts',
  'attempt_answers',
];

export interface TableVerificationResult {
  table: keyof TableRowCounts;
  exists: boolean;
  row_count: number | null;
  error: string | null;
}

export interface SupabaseVerificationPayload {
  mode: 'supabase' | 'local_fallback';
  configured: boolean;
  has_url: boolean;
  has_anon_key: boolean;
  has_service_role_key: boolean;
  connected: boolean;
  all_tables_ready: boolean;
  discovered_tables?: string[];
  tables: TableVerificationResult[];
  message: string;
}

function getEnvTrimmed(key: string): string {
  return (process.env[key] || '').trim();
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getEnvTrimmed('SUPABASE_URL') && getEnvTrimmed('SUPABASE_SERVICE_ROLE_KEY'));
}

export function getSupabaseAuthCapability(): {
  supabaseActive: boolean;
  googleOAuthReady: boolean;
} {
  const hasUrl = Boolean(getEnvTrimmed('SUPABASE_URL'));
  const hasService = Boolean(getEnvTrimmed('SUPABASE_SERVICE_ROLE_KEY'));
  return {
    supabaseActive: hasUrl && hasService,
    googleOAuthReady: hasUrl,
  };
}

let cachedAdminClient: SupabaseClient | null = null;
let cachedAnonClient: SupabaseClient | null = null;
let cachedUrl = '';
let cachedServiceKey = '';
let cachedAnonKey = '';

function getAdminClient(): SupabaseClient {
  const url = getEnvTrimmed('SUPABASE_URL');
  const serviceKey = getEnvTrimmed('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.');
  }
  if (!cachedAdminClient || cachedUrl !== url || cachedServiceKey !== serviceKey) {
    cachedAdminClient = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    cachedUrl = url;
    cachedServiceKey = serviceKey;
  }
  return cachedAdminClient;
}

function getAnonClient(): SupabaseClient {
  const url = getEnvTrimmed('SUPABASE_URL');
  const anonKey = getEnvTrimmed('SUPABASE_ANON_KEY') || getEnvTrimmed('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey) {
    throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY must be configured.');
  }
  if (!cachedAnonClient || cachedUrl !== url || cachedAnonKey !== anonKey) {
    cachedAnonClient = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    cachedAnonKey = anonKey;
  }
  return cachedAnonClient;
}

export function buildGoogleOAuthUrl(redirectTo: string): string {
  const url = getEnvTrimmed('SUPABASE_URL');
  if (!url) {
    throw new Error('SUPABASE_URL is not configured yet. Add it in Settings -> Secrets.');
  }
  const base = url.replace(/\/$/, '');
  const params = new URLSearchParams({
    provider: 'google',
    redirect_to: redirectTo,
  });
  return `${base}/auth/v1/authorize?${params.toString()}`;
}

interface CachedExamPaper {
  exam: ExamCatalogItem;
  questions: ActiveExamQuestion[];
  questionIdSet: Set<string>;
  optionIdsByQuestion: Map<string, Set<string>>;
}

interface VerifiedJwtPayload {
  sub: string;
  exp: number;
  email?: string;
  user_metadata?: Record<string, unknown>;
}

interface JwkEntry {
  kid?: string;
  kty: string;
  crv?: string;
  x?: string;
  y?: string;
  n?: string;
  e?: string;
  alg?: string;
}

let cachedJwks: { url: string; keys: JwkEntry[]; fetchedAt: number } | null = null;

async function fetchSupabaseJwks(supabaseUrl: string): Promise<JwkEntry[]> {
  const jwksUrl = `${supabaseUrl.replace(/\/$/, '')}/auth/v1/.well-known/jwks.json`;
  if (cachedJwks && cachedJwks.url === jwksUrl && Date.now() - cachedJwks.fetchedAt < 3_600_000) {
    return cachedJwks.keys;
  }
  try {
    const res = await fetch(jwksUrl, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return cachedJwks?.keys ?? [];
    const data = (await res.json()) as { keys?: JwkEntry[] };
    const keys = Array.isArray(data?.keys) ? data.keys : [];
    cachedJwks = { url: jwksUrl, keys, fetchedAt: Date.now() };
    return keys;
  } catch {
    return cachedJwks?.keys ?? [];
  }
}

async function verifySupabaseJwtLocally(token: string): Promise<VerifiedJwtPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
      iss?: string;
      email?: string;
      user_metadata?: Record<string, unknown>;
    };
    if (!payload?.sub || typeof payload.exp !== 'number') return null;
    if (payload.exp * 1000 <= Date.now()) return null;

    const supabaseUrl = getEnvTrimmed('SUPABASE_URL').replace(/\/$/, '');
    if (payload.iss && supabaseUrl && !payload.iss.startsWith(supabaseUrl)) {
      return null;
    }

    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
    const sigBuf = Buffer.from(sigB64, 'base64url');

    if (header.alg === 'HS256') {
      const secret = getEnvTrimmed('SUPABASE_JWT_SECRET');
      if (!secret) return null;
      const expected = crypto.createHmac('sha256', secret).update(signingInput).digest();
      if (sigBuf.length !== expected.length || !crypto.timingSafeEqual(sigBuf, expected)) {
        return null;
      }
      return {
        sub: payload.sub,
        exp: payload.exp,
        email: payload.email,
        user_metadata: payload.user_metadata,
      };
    }

    if (header.alg === 'ES256' || header.alg === 'RS256') {
      if (!supabaseUrl) return null;
      const keys = await fetchSupabaseJwks(supabaseUrl);
      const jwk = header.kid ? keys.find((k) => k.kid === header.kid) : keys[0];
      if (!jwk) return null;
      const publicKey = crypto.createPublicKey({ key: jwk as unknown as crypto.JsonWebKey, format: 'jwk' });
      const ok =
        header.alg === 'ES256'
          ? crypto.verify('sha256', signingInput, { key: publicKey, dsaEncoding: 'ieee-p1363' }, sigBuf)
          : crypto.verify('RSA-SHA256', signingInput, publicKey, sigBuf);
      if (!ok) return null;
      return {
        sub: payload.sub,
        exp: payload.exp,
        email: payload.email,
        user_metadata: payload.user_metadata,
      };
    }

    return null;
  } catch {
    return null;
  }
}

async function fetchAllRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
  pageSize = 1000
): Promise<T[]> {
  const firstRes = await fetchPage(0, pageSize - 1);
  if (firstRes.error) throw new Error(firstRes.error.message);
  const firstBatch = (firstRes.data ?? []) as T[];
  if (firstBatch.length < pageSize) {
    return firstBatch;
  }

  const all: T[] = [...firstBatch];
  const PARALLEL_BATCHES = 4;
  for (let offset = pageSize; offset < 50_000; offset += pageSize * PARALLEL_BATCHES) {
    const offsets = Array.from({ length: PARALLEL_BATCHES }, (_, idx) => offset + idx * pageSize).filter(
      (start) => start < 50_000
    );
    const pages = await Promise.all(
      offsets.map(async (start) => {
        const { data, error } = await fetchPage(start, start + pageSize - 1);
        if (error) throw new Error(error.message);
        return (data ?? []) as T[];
      })
    );
    let done = false;
    for (const batch of pages) {
      all.push(...batch);
      if (batch.length < pageSize) {
        done = true;
        break;
      }
    }
    if (done) break;
  }
  return all;
}

export class SupabaseCbtStore {
  public async verifyAllTables(): Promise<SupabaseVerificationPayload> {
    const url = getEnvTrimmed('SUPABASE_URL');
    const anonKey = getEnvTrimmed('SUPABASE_ANON_KEY');
    const serviceKey = getEnvTrimmed('SUPABASE_SERVICE_ROLE_KEY');
    const hasUrl = Boolean(url);
    const hasAnon = Boolean(anonKey);
    const hasService = Boolean(serviceKey);

    if (!hasUrl || !hasService) {
      return {
        mode: 'local_fallback',
        configured: false,
        has_url: hasUrl,
        has_anon_key: hasAnon,
        has_service_role_key: hasService,
        connected: false,
        all_tables_ready: false,
        tables: BLUEPRINT_TABLE_NAMES.map((table) => ({
          table,
          exists: false,
          row_count: null,
          error: 'Waiting for SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Settings -> Secrets.',
        })),
        message:
          'Add SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in Settings -> Secrets, then click Verify Supabase Tables.',
      };
    }

    const looksLikePublishable =
      serviceKey.startsWith('sb_publishable_') || (hasAnon && serviceKey === anonKey);

    const client = getAdminClient();
    const results = await Promise.all(
      BLUEPRINT_TABLE_NAMES.map(async (table): Promise<TableVerificationResult> => {
        try {
          const { count, error, status } = await client
            .from(table)
            .select('*', { count: 'exact' })
            .limit(0);
          if (error || status >= 400) {
            return {
              table,
              exists: false,
              row_count: null,
              error: error?.message || `HTTP ${status} — table not found in public schema`,
            };
          }
          return { table, exists: true, row_count: count ?? 0, error: null };
        } catch (err) {
          return {
            table,
            exists: false,
            row_count: null,
            error: err instanceof Error ? err.message : 'Query failed',
          };
        }
      })
    );

    const anyReachable = results.some((r) => r.exists);
    const allReady = results.every((r) => r.exists);
    const missing = results.filter((r) => !r.exists).map((r) => r.table);
    const hasPermDenied = results.some((r) => (r.error || '').toLowerCase().includes('permission denied'));

    let discoveredTables: string[] = [];
    if (!allReady) {
      try {
        const specRes = await fetch(`${url.replace(/\/$/, '')}/rest/v1/`, {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            Accept: 'application/openapi+json',
          },
        });
        if (specRes.ok) {
          const spec = (await specRes.json()) as { paths?: Record<string, unknown> };
          discoveredTables = Object.keys(spec.paths ?? {})
            .filter((p) => p.startsWith('/') && p.length > 1 && !p.startsWith('/rpc/'))
            .map((p) => p.slice(1));
        }
      } catch {
        // Ignore OpenAPI inspection failure
      }
    }

    let message: string;
    if (allReady) {
      message = 'Connected to Supabase — all 10 blueprint tables verified and live.';
    } else if (looksLikePublishable) {
      message =
        'SUPABASE_SERVICE_ROLE_KEY appears to be a publishable/anon key instead of your Secret (service_role) key. Replace it in Settings -> Secrets with your Secret / service_role key.';
    } else if (hasPermDenied) {
      message =
        'All 10 tables exist in Supabase, but PostgreSQL returned permission denied. Run the GRANT block at the bottom of 001_initial_schema.sql in Supabase SQL Editor and re-verify.';
    } else if (anyReachable) {
      message = `Connected to Supabase, but ${missing.length} table(s) are missing: ${missing.join(', ')}. Run 001_initial_schema.sql in Supabase SQL Editor.`;
    } else if (discoveredTables.length > 0) {
      message = `Connected to Supabase, found existing tables (${discoveredTables.join(', ')}), but the 10 PE CBT blueprint tables are not present yet.`;
    } else {
      message =
        'Connected to Supabase, but the public schema has 0 exposed tables. Run supabase/migrations/001_initial_schema.sql in your Supabase SQL Editor.';
    }

    return {
      mode: 'supabase',
      configured: true,
      has_url: hasUrl,
      has_anon_key: hasAnon,
      has_service_role_key: hasService,
      connected: anyReachable || discoveredTables.length > 0,
      all_tables_ready: allReady,
      discovered_tables: discoveredTables,
      tables: results,
      message,
    };
  }

  public async pruneDeprecatedSeedCatalog(): Promise<boolean> {
    const client = getAdminClient();
    const depExams = [...DEPRECATED_SEED_EXAM_IDS];
    const depSections = [...DEPRECATED_SEED_SECTION_IDS];
    const depQuestions = [...DEPRECATED_SEED_QUESTION_IDS];

    const [{ data: staleExams }, { data: staleQuestions }] = await Promise.all([
      client.from('exams').select('exam_id').in('exam_id', depExams).limit(1),
      client.from('questions').select('question_id').in('question_id', depQuestions).limit(1),
    ]);

    if ((staleExams?.length ?? 0) === 0 && (staleQuestions?.length ?? 0) === 0) {
      return false;
    }

    const { data: staleAttempts } = await client
      .from('exam_attempts')
      .select('attempt_id')
      .in('exam_id', depExams);
    const staleAttemptIds = ((staleAttempts ?? []) as Array<{ attempt_id: string }>).map(
      (a) => a.attempt_id
    );

    if (staleAttemptIds.length > 0) {
      await client.from('attempt_answers').delete().in('attempt_id', staleAttemptIds);
      await client.from('exam_attempts').delete().in('attempt_id', staleAttemptIds);
    }

    await client.from('attempt_answers').delete().in('question_id', depQuestions);
    await client.from('exam_question_map').delete().in('exam_id', depExams);
    await client.from('exam_question_map').delete().in('question_id', depQuestions);
    await client.from('exam_sections').delete().in('exam_id', depExams);
    await client.from('exam_sections').delete().in('section_id', depSections);
    await client.from('exams').delete().in('exam_id', depExams);
    await client.from('question_answer_key').delete().in('question_id', depQuestions);
    await client.from('question_options').delete().in('question_id', depQuestions);
    await client.from('questions').delete().in('question_id', depQuestions);
    return true;
  }

  public async resetCatalogToCleanUpTgtFolders(): Promise<{
    deleted_exams: number;
    deleted_questions: number;
    deleted_attempts: number;
    counts: TableRowCounts;
  }> {
    if (!isSupabaseConfigured()) {
      return {
        deleted_exams: 0,
        deleted_questions: 0,
        deleted_attempts: 0,
        counts: {
          profiles: 0,
          exam_categories: 0,
          exams: 0,
          exam_sections: 0,
          questions: 0,
          question_options: 0,
          question_answer_key: 0,
          exam_question_map: 0,
          exam_attempts: 0,
          attempt_answers: 0,
        },
      };
    }

    const client = getAdminClient();
    const seed = createSeedDatabase();

    const deleteByColumnInChunks = async (
      table: string,
      column: string,
      ids: string[],
      chunkSize = 150
    ) => {
      for (let i = 0; i < ids.length; i += chunkSize) {
        const chunk = ids.slice(i, i + chunkSize);
        if (chunk.length === 0) continue;
        const { error } = await client.from(table).delete().in(column, chunk);
        if (error) {
          throw new Error(`Failed clearing ${table} by ${column}: ${error.message}`);
        }
      }
    };

    // 1. Collect all existing attempt IDs, exam IDs, and question IDs
    const [attemptRows, examRows, questionRows, categoryRows] = await Promise.all([
      fetchAllRows<{ attempt_id: string }>((from, to) =>
        client.from('exam_attempts').select('attempt_id').order('attempt_id').range(from, to)
      ),
      fetchAllRows<{ exam_id: string }>((from, to) =>
        client.from('exams').select('exam_id').order('exam_id').range(from, to)
      ),
      fetchAllRows<{ question_id: string }>((from, to) =>
        client.from('questions').select('question_id').order('question_id').range(from, to)
      ),
      fetchAllRows<{ category_id: string }>((from, to) =>
        client.from('exam_categories').select('category_id').order('category_id').range(from, to)
      ),
    ]);

    const attemptIds = attemptRows.map((r) => r.attempt_id);
    const examIds = examRows.map((r) => r.exam_id);
    const questionIds = questionRows.map((r) => r.question_id);

    // 2. Delete in strict PostgreSQL FK-safe order (children before parents)
    if (attemptIds.length > 0) {
      await deleteByColumnInChunks('attempt_answers', 'attempt_id', attemptIds);
      await deleteByColumnInChunks('exam_attempts', 'attempt_id', attemptIds);
    }

    if (questionIds.length > 0) {
      await deleteByColumnInChunks('attempt_answers', 'question_id', questionIds);
    }

    if (examIds.length > 0) {
      await deleteByColumnInChunks('exam_question_map', 'exam_id', examIds);
      await deleteByColumnInChunks('exam_sections', 'exam_id', examIds);
      await deleteByColumnInChunks('exams', 'exam_id', examIds);
    }

    if (questionIds.length > 0) {
      await deleteByColumnInChunks('exam_question_map', 'question_id', questionIds);
      await deleteByColumnInChunks('question_answer_key', 'question_id', questionIds);
      await deleteByColumnInChunks('question_options', 'question_id', questionIds);
      await deleteByColumnInChunks('questions', 'question_id', questionIds);
    }

    // 3. Remove all non-default categories first (avoids category_name UNIQUE conflict), then upsert UP TGT + 3 subfolders
    const keepSet = new Set<string>(DEFAULT_UP_TGT_CATEGORY_IDS);
    const obsoleteCategoryIds = categoryRows
      .map((r) => r.category_id)
      .filter((id) => !keepSet.has(id));
    if (obsoleteCategoryIds.length > 0) {
      await deleteByColumnInChunks('exam_categories', 'category_id', obsoleteCategoryIds);
    }

    const { error: catUpsertErr } = await client
      .from('exam_categories')
      .upsert(seed.exam_categories as never[], { onConflict: 'category_id' });
    if (catUpsertErr) {
      throw new Error(`Failed setting UP TGT categories: ${catUpsertErr.message}`);
    }

    invalidateCatalogCaches();
    invalidateAttemptCaches();
    const counts = await this.getTableRowCounts();
    return {
      deleted_exams: examIds.length,
      deleted_questions: questionIds.length,
      deleted_attempts: attemptIds.length,
      counts,
    };
  }

  public async seedCatalogToSupabase(): Promise<{ seeded: boolean; counts: TableRowCounts }> {
    const client = getAdminClient();
    const seed = createSeedDatabase();

    await this.pruneDeprecatedSeedCatalog();

    const upsertChunked = async <T extends object>(
      table: string,
      rows: T[],
      onConflict: string,
      chunkSize = 200
    ) => {
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize);
        const { error } = await client.from(table).upsert(chunk as never[], { onConflict });
        if (error) throw new Error(`${table} seed failed: ${error.message}`);
      }
    };

    // Upsert default UP TGT folder + 3 subfolders (never re-inserts deleted mock tests)
    await upsertChunked('exam_categories', seed.exam_categories, 'category_id');
    await client
      .from('exams')
      .update({ category_id: IDS.categories.upTgt })
      .in('category_id', [...LEGACY_CATEGORY_IDS]);
    await client
      .from('exam_categories')
      .delete()
      .in('category_id', [...LEGACY_CATEGORY_IDS]);

    if (seed.exams.length > 0) {
      await upsertChunked('exams', seed.exams, 'exam_id');
    }
    if (seed.exam_sections.length > 0) {
      await upsertChunked('exam_sections', seed.exam_sections, 'section_id');
    }
    if (seed.questions.length > 0) {
      await upsertChunked('questions', seed.questions, 'question_id');
    }
    if (seed.question_options.length > 0) {
      await upsertChunked('question_options', seed.question_options, 'option_id');
    }
    if (seed.question_answer_key.length > 0) {
      await upsertChunked('question_answer_key', seed.question_answer_key, 'question_id');
    }
    if (seed.exam_question_map.length > 0) {
      await upsertChunked('exam_question_map', seed.exam_question_map, 'exam_id,question_id');
    }

    invalidateCatalogCaches();
    await this.ensureFreeTenMarkMocksSynced();
    const counts = await this.getTableRowCounts();
    return { seeded: true, counts };
  }

  public async ensureFreeTenMarkMocksSynced(): Promise<boolean> {
    if (!isSupabaseConfigured()) return false;
    const client = getAdminClient();
    const records = buildFreeTenMarkSeedRecords();
    const targetExamIds = records.exams.map((e) => e.exam_id);

    const expectedExamById = new Map(
      records.exams.map((e) => [e.exam_id, e])
    );

    const [{ data: existingExams }, { data: existingMappings }, { data: existingCategory }, { data: retiredExams }] =
      await Promise.all([
        client.from('exams').select('exam_id, total_marks, exam_name, instructions').in('exam_id', targetExamIds),
        client
          .from('exam_question_map')
          .select('question_id, marks, negative_marks')
          .in('exam_id', targetExamIds),
        client
          .from('exam_categories')
          .select('category_id')
          .eq('category_id', records.category.category_id)
          .maybeSingle(),
        client
          .from('exams')
          .select('exam_id, is_published')
          .in('exam_id', RETIRED_FREE_MOCK_EXAM_IDS),
      ]);

    const allExamsHaveExpectedMarks =
      (existingExams?.length ?? 0) >= targetExamIds.length &&
      (existingExams ?? []).every((e) => {
        const expected = expectedExamById.get(e.exam_id);
        return (
          Boolean(expected) &&
          Number(e.total_marks) === Number(expected!.total_marks) &&
          e.exam_name === expected!.exam_name &&
          e.instructions === expected!.instructions
        );
      });
    const allMappingsHaveThreeMinusOne =
      (existingMappings?.length ?? 0) >= records.mappings.length &&
      (existingMappings ?? []).every((m) => Number(m.marks) === 3 && Number(m.negative_marks) === 1);

    if (
      existingCategory &&
      (retiredExams?.length ?? 0) === 0 &&
      allExamsHaveExpectedMarks &&
      allMappingsHaveThreeMinusOne
    ) {
      return false;
    }

    if (retiredExams && retiredExams.length > 0) {
      for (const retired of retiredExams) {
        const { count: attemptCount } = await client
          .from('exam_attempts')
          .select('attempt_id', { count: 'exact', head: true })
          .eq('exam_id', retired.exam_id);

        if ((attemptCount ?? 0) === 0) {
          await client.from('exam_question_map').delete().eq('exam_id', retired.exam_id);
          await client.from('exam_sections').delete().eq('exam_id', retired.exam_id);
          await client.from('exams').delete().eq('exam_id', retired.exam_id);
        } else if (retired.is_published) {
          await client.from('exams').update({ is_published: false }).eq('exam_id', retired.exam_id);
        }
      }
    }

    const upsertChunked = async <T extends object>(
      table: string,
      rows: T[],
      onConflict: string,
      chunkSize = 200
    ) => {
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize);
        const { error } = await client.from(table).upsert(chunk as never[], { onConflict });
        if (error) throw new Error(`${table} free mock sync failed: ${error.message}`);
      }
    };

    await upsertChunked('exam_categories', [records.category], 'category_id');
    await upsertChunked('exams', records.exams, 'exam_id');
    await upsertChunked('exam_sections', records.sections, 'section_id');
    await upsertChunked('questions', records.questions, 'question_id');
    await upsertChunked('question_options', records.options, 'option_id');
    await upsertChunked('question_answer_key', records.answerKeys, 'question_id');
    await upsertChunked('exam_question_map', records.mappings, 'exam_id,question_id');

    invalidateCatalogCaches();
    console.log(
      `Synced ${records.exams.length} Free 10-Question Bilingual Mock Sets (+3 / -1, ${records.mappings.length} MCQs) to Supabase.`
    );
    return true;
  }

  // ---- Auth & Profiles (Table 1) ----

  public async resolveUserFromAccessToken(accessToken: string): Promise<Profile | null> {
    if (accessToken.split('.').length !== 3) return null;

    const cached = getCachedTokenProfile(accessToken);
    if (cached) return cached;

    // Fast path: verify JWT signature locally in memory (no HTTP call to Supabase Auth)
    const verifiedJwt = await verifySupabaseJwtLocally(accessToken);
    if (verifiedJwt) {
      const ttlMs = Math.min(300_000, Math.max(10_000, verifiedJwt.exp * 1000 - Date.now()));
      const existing = await this.getProfileById(verifiedJwt.sub);
      if (existing) {
        setCachedTokenProfile(accessToken, existing, ttlMs);
        return existing;
      }
    }

    // Fallback or first-time OAuth user bootstrap via Supabase Auth
    const client = getAdminClient();
    const { data, error } = await client.auth.getUser(accessToken);
    if (error || !data.user) return null;

    const authUser = data.user;
    const existing = await this.getProfileById(authUser.id);
    if (existing) {
      setCachedTokenProfile(accessToken, existing, 300_000);
      return existing;
    }

    const email = (authUser.email || '').trim().toLowerCase();
    const meta = authUser.user_metadata || {};
    const fullName =
      (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
      (typeof meta.name === 'string' && meta.name.trim()) ||
      (email ? email.split('@')[0] : 'Student');

    const newProfile: Profile = {
      user_id: authUser.id,
      full_name: fullName,
      email: email || `${authUser.id}@users.local`,
      role: 'student',
      created_at: new Date().toISOString(),
    };

    const resolved = await this.ensureSupabaseProfile(newProfile);
    invalidateUserAuthCaches(resolved.user_id);
    invalidateAttemptCaches();
    setCachedTokenProfile(accessToken, resolved, 300_000);
    return resolved;
  }

  private inFlightProfileEnsures = new Map<string, Promise<Profile>>();

  public async ensureSupabaseProfile(profile: Profile): Promise<Profile> {
    const existing = await this.getProfileById(profile.user_id);
    if (existing && (profile.role !== 'admin' || existing.role === 'admin')) {
      return existing;
    }

    const inFlight = this.inFlightProfileEnsures.get(profile.user_id);
    if (inFlight) {
      return inFlight;
    }

    const work = (async () => {
      const admin = getAdminClient();

      const { data: dbRow } = await admin
        .from('profiles')
        .select('*')
        .eq('user_id', profile.user_id)
        .maybeSingle();

      if (dbRow) {
        const typed = dbRow as Profile;
        if (profile.role === 'admin' && typed.role !== 'admin') {
          const { data: promoted, error: promoteErr } = await admin
            .from('profiles')
            .update({ role: 'admin', full_name: profile.full_name })
            .eq('user_id', profile.user_id)
            .select()
            .single();
          if (promoteErr || !promoted) {
            throw new Error(promoteErr?.message || 'Unable to synchronize admin role.');
          }
          invalidateUserAuthCaches(profile.user_id);
          return promoted as Profile;
        }
        invalidateUserAuthCaches(profile.user_id);
        return typed;
      }

      const normalizedEmail =
        (profile.email || '').trim().toLowerCase() || `${profile.user_id}@users.local`;
      let targetEmail = normalizedEmail;

      const { data: authLookup, error: authLookupErr } = await admin.auth.admin.getUserById(
        profile.user_id
      );
      if (authLookupErr || !authLookup?.user) {
        const createRes = await admin.auth.admin.createUser({
          id: profile.user_id,
          email: targetEmail,
          email_confirm: true,
          user_metadata: {
            full_name: profile.full_name,
            synthetic_passcode_admin: profile.user_id === PASSCODE_ADMIN_USER_ID,
          },
        });

        if (createRes.error) {
          const errMsg = createRes.error.message.toLowerCase();
          const alreadySameId = errMsg.includes('already') && errMsg.includes('id');
          if (!alreadySameId) {
            targetEmail = `${profile.user_id}@system.thephysicaleducation.in`;
            const retryRes = await admin.auth.admin.createUser({
              id: profile.user_id,
              email: targetEmail,
              email_confirm: true,
              user_metadata: {
                full_name: profile.full_name,
                synthetic_passcode_admin: profile.user_id === PASSCODE_ADMIN_USER_ID,
              },
            });
            if (retryRes.error) {
              const { data: afterRace } = await admin.auth.admin.getUserById(profile.user_id);
              if (!afterRace?.user) {
                throw new Error(retryRes.error.message || 'Unable to provision user identity.');
              }
            }
          }
        }
      } else if (authLookup.user.email) {
        targetEmail = authLookup.user.email.trim().toLowerCase() || targetEmail;
      }

      const candidateProfile: Profile = {
        user_id: profile.user_id,
        full_name: profile.full_name.trim() || 'Student',
        email: targetEmail,
        role: profile.role,
        created_at: profile.created_at || new Date().toISOString(),
      };

      let { data: upserted, error: upsertErr } = await admin
        .from('profiles')
        .upsert(candidateProfile, { onConflict: 'user_id' })
        .select()
        .single();

      if (upsertErr && /profiles_email_key|duplicate key|unique/i.test(upsertErr.message)) {
        const fallbackEmail = `${profile.user_id}@system.thephysicaleducation.in`;
        const retryUpsert = await admin
          .from('profiles')
          .upsert({ ...candidateProfile, email: fallbackEmail }, { onConflict: 'user_id' })
          .select()
          .single();
        upserted = retryUpsert.data;
        upsertErr = retryUpsert.error;
      }

      if (upsertErr || !upserted) {
        throw new Error(upsertErr?.message || 'Unable to synchronize user profile in database.');
      }

      invalidateUserAuthCaches(profile.user_id);
      invalidateAttemptCaches(profile.user_id);
      return upserted as Profile;
    })().finally(() => {
      this.inFlightProfileEnsures.delete(profile.user_id);
    });

    this.inFlightProfileEnsures.set(profile.user_id, work);
    return work;
  }

  public async ensureProfileFromAuthId(userId: string): Promise<Profile | null> {
    if (userId === PASSCODE_ADMIN_USER_ID && Boolean(getEnvTrimmed('ADMIN_PASSCODE'))) {
      return this.ensureSupabaseProfile(buildPasscodeAdminProfile());
    }
    const existing = await this.getProfileById(userId);
    if (existing) return existing;

    const admin = getAdminClient();
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error || !data?.user) return null;

    const authUser = data.user;
    const email = (authUser.email || '').trim().toLowerCase();
    const meta = authUser.user_metadata || {};
    const fullName =
      (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
      (typeof meta.name === 'string' && meta.name.trim()) ||
      (email ? email.split('@')[0] : 'Student');

    return this.ensureSupabaseProfile({
      user_id: authUser.id,
      full_name: fullName,
      email: email || `${authUser.id}@users.local`,
      role: 'student',
      created_at: authUser.created_at || new Date().toISOString(),
    });
  }

  public async registerStudent(
    fullName: string,
    email: string,
    password: string
  ): Promise<{ user: Profile; token: string }> {
    const admin = getAdminClient();
    const anon = getAnonClient();
    const normalizedEmail = email.trim().toLowerCase();

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName.trim() },
    });
    if (createErr || !created.user) {
      throw new Error(createErr?.message || 'Registration failed.');
    }

    const profile: Profile = {
      user_id: created.user.id,
      full_name: fullName.trim(),
      email: normalizedEmail,
      role: 'student',
      created_at: new Date().toISOString(),
    };
    const { error: profErr } = await admin.from('profiles').upsert(profile, { onConflict: 'user_id' });
    if (profErr) {
      await admin.auth.admin.deleteUser(created.user.id).catch(() => {});
      throw new Error(profErr.message || 'Unable to create student profile.');
    }
    invalidateUserAuthCaches(profile.user_id);
    invalidateAttemptCaches();

    const { data: signedIn, error: signInErr } = await anon.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    if (signInErr || !signedIn.session) {
      throw new Error(signInErr?.message || 'Account created, please sign in.');
    }

    return { user: profile, token: signedIn.session.access_token };
  }

  public async loginWithPassword(email: string, password: string): Promise<{ user: Profile; token: string } | null> {
    const anon = getAnonClient();
    const { data, error } = await anon.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error || !data.session) return null;
    const profile = await this.resolveUserFromAccessToken(data.session.access_token);
    if (!profile) return null;
    return { user: profile, token: data.session.access_token };
  }

  public async sendPasswordResetEmail(email: string, redirectTo: string): Promise<void> {
    const anon = getAnonClient();
    const normalized = email.trim().toLowerCase();
    // Always attempt silently; caller returns a neutral message without exposing account existence
    await anon.auth.resetPasswordForEmail(normalized, { redirectTo });
  }

  public async updateUserPasswordWithToken(accessToken: string, newPassword: string): Promise<Profile> {
    const admin = getAdminClient();
    const { data, error } = await admin.auth.getUser(accessToken);
    if (error || !data.user) {
      throw new Error('Recovery link is invalid or has expired. Please request a new password reset link.');
    }
    const { error: updErr } = await admin.auth.admin.updateUserById(data.user.id, {
      password: newPassword,
    });
    if (updErr) {
      throw new Error(updErr.message || 'Unable to update password.');
    }
    const profile = await this.resolveUserFromAccessToken(accessToken);
    if (!profile) {
      throw new Error('Password updated, please sign in with your new password.');
    }
    return profile;
  }

  public async getAdminAuthStatus(): Promise<{
    configured: boolean;
    mode: 'env_passcode' | 'claimed_password' | 'claim_required';
  }> {
    if (getEnvTrimmed('ADMIN_PASSCODE').length > 0) {
      return { configured: true, mode: 'env_passcode' };
    }
    const client = getAdminClient();
    const { count } = await client
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('role', 'admin');
    if ((count ?? 0) > 0) {
      return { configured: true, mode: 'claimed_password' };
    }
    return { configured: false, mode: 'claim_required' };
  }

  public async claimFirstRunAdmin(
    fullName: string,
    email: string,
    password: string
  ): Promise<{ user: Profile; token: string }> {
    const status = await this.getAdminAuthStatus();
    if (status.mode !== 'claim_required') {
      throw new Error('Admin account has already been configured.');
    }
    const admin = getAdminClient();
    const anon = getAnonClient();
    const normalizedEmail = email.trim().toLowerCase();

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName.trim() },
    });
    if (createErr || !created.user) {
      throw new Error(createErr?.message || 'Unable to create admin account.');
    }

    const profile: Profile = {
      user_id: created.user.id,
      full_name: fullName.trim(),
      email: normalizedEmail,
      role: 'admin',
      created_at: new Date().toISOString(),
    };
    const { error: profErr } = await admin.from('profiles').upsert(profile, { onConflict: 'user_id' });
    if (profErr) throw new Error(profErr.message);

    const { data: signedIn, error: signInErr } = await anon.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    if (signInErr || !signedIn.session) {
      throw new Error(signInErr?.message || 'Admin account created, please sign in.');
    }

    return { user: profile, token: signedIn.session.access_token };
  }

  public async getProfileById(userId: string): Promise<Profile | null> {
    return getOrSetCached<Profile | null>(`profile:${userId}`, 300_000, async () => {
      const client = getAdminClient();
      const { data, error } = await client.from('profiles').select('*').eq('user_id', userId).maybeSingle();
      if (error || !data) return null;
      return data as Profile;
    });
  }

  public async updateProfileName(userId: string, fullName: string): Promise<Profile> {
    const client = getAdminClient();
    const { data, error } = await client
      .from('profiles')
      .update({ full_name: fullName.trim() })
      .eq('user_id', userId)
      .select()
      .single();
    if (error || !data) throw new Error(error?.message || 'Unable to update profile.');
    invalidateUserAuthCaches(userId);
    return data as Profile;
  }

  public async listPracticeTopics(): Promise<Array<{ topic: string; count: number }>> {
    return getOrSetCached('catalog:practice_topics', 180_000, async () => {
      const client = getAdminClient();
      const rows = await fetchAllRows<{ topic: string }>((from, to) =>
        client.from('questions').select('topic').eq('is_active', true).order('question_id').range(from, to)
      );
      const counts = new Map<string, number>();
      for (const row of rows) {
        const t = (row.topic || 'General').trim();
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
      return Array.from(counts.entries())
        .map(([topic, count]) => ({ topic, count }))
        .sort((a, b) => b.count - a.count);
    }, 600_000);
  }

  // ---- Categories & Exams (Tables 2, 3, 4, 8) ----

  public async listCategories(): Promise<ExamCategory[]> {
    return getOrSetCached('catalog:categories', 300_000, async () => {
      const client = getAdminClient();
      const { data, error } = await client.from('exam_categories').select('*').order('category_name');
      if (error) throw new Error(error.message);
      return (data ?? []) as ExamCategory[];
    }, 900_000);
  }

  public async createCategory(name: string, description: string): Promise<ExamCategory> {
    const cleanName = name.trim().slice(0, 120);
    if (cleanName.length < 2) {
      throw new Error('Category name must be at least 2 characters.');
    }
    const client = getAdminClient();
    const { data, error } = await client
      .from('exam_categories')
      .insert({
        category_id: crypto.randomUUID(),
        category_name: cleanName,
        description: description.trim().slice(0, 400),
      })
      .select('*')
      .single();
    if (error || !data) {
      if (error?.message?.toLowerCase().includes('duplicate') || error?.message?.toLowerCase().includes('unique')) {
        throw new Error(`Category "${cleanName}" already exists.`);
      }
      throw new Error(error?.message || 'Unable to create category.');
    }
    invalidateCatalogCaches();
    return data as ExamCategory;
  }

  public async updateCategory(
    categoryId: string,
    patch: { category_name?: string; description?: string }
  ): Promise<ExamCategory> {
    const client = getAdminClient();
    const updateBody: Record<string, string> = {};
    if (typeof patch.category_name === 'string') {
      const cleanName = patch.category_name.trim().slice(0, 120);
      if (cleanName.length < 2) {
        throw new Error('Category name must be at least 2 characters.');
      }
      updateBody.category_name = cleanName;
    }
    if (typeof patch.description === 'string') {
      updateBody.description = patch.description.trim().slice(0, 400);
    }
    if (Object.keys(updateBody).length === 0) {
      throw new Error('Provide a category name or description to update.');
    }
    const { data, error } = await client
      .from('exam_categories')
      .update(updateBody)
      .eq('category_id', categoryId)
      .select('*')
      .single();
    if (error || !data) {
      if (error?.message?.toLowerCase().includes('duplicate') || error?.message?.toLowerCase().includes('unique')) {
        throw new Error('Another category with that name already exists.');
      }
      throw new Error(error?.message || 'Category not found.');
    }
    invalidateCatalogCaches();
    return data as ExamCategory;
  }

  public async deleteCategory(
    categoryId: string,
    reassignToCategoryId?: string | null
  ): Promise<{ reassigned_exams: number }> {
    const client = getAdminClient();
    const { data: linkedExams, error: examErr } = await client
      .from('exams')
      .select('exam_id')
      .eq('category_id', categoryId);
    if (examErr) throw new Error(examErr.message);

    const linkedCount = (linkedExams ?? []).length;
    let reassigned = 0;

    if (linkedCount > 0) {
      const targetId = (reassignToCategoryId || '').trim();
      if (!targetId || targetId === categoryId) {
        throw new Error(
          `This category has ${linkedCount} mock test(s). Select another category to move them into before deleting.`
        );
      }
      const { data: targetCat } = await client
        .from('exam_categories')
        .select('category_id')
        .eq('category_id', targetId)
        .maybeSingle();
      if (!targetCat) {
        throw new Error('Selected destination category does not exist.');
      }
      const { error: moveErr } = await client
        .from('exams')
        .update({ category_id: targetId })
        .eq('category_id', categoryId);
      if (moveErr) throw new Error(moveErr.message);
      reassigned = linkedCount;
    }

    const { error: delErr } = await client
      .from('exam_categories')
      .delete()
      .eq('category_id', categoryId);
    if (delErr) throw new Error(delErr.message);

    invalidateCatalogCaches();
    return { reassigned_exams: reassigned };
  }

  public async bulkUpdateExamsCategory(examIds: string[], categoryId: string): Promise<number> {
    if (examIds.length === 0) return 0;
    const client = getAdminClient();
    const { data: targetCat } = await client
      .from('exam_categories')
      .select('category_id')
      .eq('category_id', categoryId)
      .maybeSingle();
    if (!targetCat) {
      throw new Error('Selected category does not exist.');
    }
    const { data, error } = await client
      .from('exams')
      .update({ category_id: categoryId })
      .in('exam_id', examIds)
      .select('exam_id');
    if (error) throw new Error(error.message);
    invalidateCatalogCaches();
    return (data ?? []).length;
  }

  private async buildExamCatalogItems(exams: Exam[]): Promise<ExamCatalogItem[]> {
    if (exams.length === 0) return [];
    const client = getAdminClient();
    const examIds = exams.map((e) => e.exam_id);

    const [categories, sections, mappings] = await Promise.all([
      this.listCategories(),
      fetchAllRows<ExamSection>((from, to) =>
        client.from('exam_sections').select('*').in('exam_id', examIds).order('section_order').order('section_id').range(from, to)
      ),
      fetchAllRows<{ exam_id: string }>((from, to) =>
        client.from('exam_question_map').select('exam_id').in('exam_id', examIds).order('exam_id').order('question_number').range(from, to)
      ),
    ]);

    const catMap = new Map<string, string>();
    for (const c of categories) {
      catMap.set(c.category_id, c.category_name);
    }

    const qCountByExam = new Map<string, number>();
    for (const m of mappings) {
      qCountByExam.set(m.exam_id, (qCountByExam.get(m.exam_id) ?? 0) + 1);
    }

    return exams.map((exam) => {
      const examSections = ((sections ?? []) as ExamSection[])
        .filter((s) => s.exam_id === exam.exam_id)
        .sort((a, b) => a.section_order - b.section_order);
      return {
        ...exam,
        total_marks: Number(exam.total_marks),
        category_name: catMap.get(exam.category_id) ?? 'Uncategorized',
        section_count: examSections.length,
        question_count: qCountByExam.get(exam.exam_id) ?? 0,
        sections: examSections,
      };
    });
  }

  public async listExams(includeUnpublished: boolean): Promise<ExamCatalogItem[]> {
    if (!includeUnpublished) {
      return getOrSetCached('catalog:exams_published', 120_000, async () => {
        const client = getAdminClient();
        const { data, error } = await client
          .from('exams')
          .select('*')
          .eq('is_published', true)
          .order('created_at', { ascending: true });
        if (error) throw new Error(error.message);
        return this.buildExamCatalogItems((data ?? []) as Exam[]);
      }, 600_000);
    }
    return getOrSetCached('admin:exams_all', 120_000, async () => {
      const client = getAdminClient();
      const { data, error } = await client.from('exams').select('*').order('created_at', { ascending: true });
      if (error) throw new Error(error.message);
      return this.buildExamCatalogItems((data ?? []) as Exam[]);
    }, 600_000);
  }

  private async getExamSummaryMap(): Promise<
    Map<
      string,
      {
        exam_name: string;
        category_name: string;
        total_marks: number;
        duration_minutes: number;
        question_count: number;
      }
    >
  > {
    return getOrSetCached(
      'catalog:exam_summary_map',
      180_000,
      async () => {
        const client = getAdminClient();
        const [categories, examsRes, mappings] = await Promise.all([
          this.listCategories(),
          client
            .from('exams')
            .select('exam_id, category_id, exam_name, duration_minutes, total_marks'),
          fetchAllRows<{ exam_id: string }>((from, to) =>
            client.from('exam_question_map').select('exam_id').order('exam_id').range(from, to)
          ),
        ]);
        if (examsRes.error) throw new Error(examsRes.error.message);

        const catMap = new Map<string, string>();
        for (const c of categories) catMap.set(c.category_id, c.category_name);

        const qCountByExam = new Map<string, number>();
        for (const m of mappings) {
          qCountByExam.set(m.exam_id, (qCountByExam.get(m.exam_id) ?? 0) + 1);
        }

        const map = new Map<
          string,
          {
            exam_name: string;
            category_name: string;
            total_marks: number;
            duration_minutes: number;
            question_count: number;
          }
        >();
        for (const ex of (examsRes.data ?? []) as Array<{
          exam_id: string;
          category_id: string;
          exam_name: string;
          duration_minutes: number;
          total_marks: number;
        }>) {
          map.set(ex.exam_id, {
            exam_name: ex.exam_name,
            category_name: catMap.get(ex.category_id) ?? 'General',
            total_marks: Number(ex.total_marks),
            duration_minutes: Number(ex.duration_minutes),
            question_count: qCountByExam.get(ex.exam_id) ?? 0,
          });
        }
        return map;
      },
      600_000
    );
  }

  // ---- Active Exam Session (NEVER reads Table 7: question_answer_key) ----

  private async buildActiveQuestions(examId: string): Promise<ActiveExamQuestion[]> {
    const client = getAdminClient();
    const [{ data: sections }, { data: mappings }] = await Promise.all([
      client.from('exam_sections').select('*').eq('exam_id', examId).order('section_order'),
      client.from('exam_question_map').select('*').eq('exam_id', examId).order('question_number'),
    ]);

    const mapList = (mappings ?? []) as ExamQuestionMap[];
    if (mapList.length === 0) return [];

    const questionIds = mapList.map((m) => m.question_id);
    const [{ data: questions }, { data: options }] = await Promise.all([
      client.from('questions').select('*').in('question_id', questionIds),
      client.from('question_options').select('*').in('question_id', questionIds).order('option_order'),
    ]);

    const secMap = new Map<string, string>();
    for (const s of (sections ?? []) as ExamSection[]) secMap.set(s.section_id, s.section_name);

    const qMap = new Map<string, Question>();
    for (const q of (questions ?? []) as Question[]) qMap.set(q.question_id, q);

    const optList = (options ?? []) as QuestionOption[];
    const results: ActiveExamQuestion[] = [];

    for (const m of mapList) {
      const q = qMap.get(m.question_id);
      if (!q) continue;
      const qOpts = optList
        .filter((o) => o.question_id === q.question_id)
        .sort((a, b) => a.option_order - b.option_order);
      results.push({
        question_id: q.question_id,
        question_number: m.question_number,
        section_id: m.section_id,
        section_name: secMap.get(m.section_id) ?? 'General',
        question_text: q.question_text,
        question_type: q.question_type,
        image_url: q.image_url,
        topic: q.topic,
        difficulty: q.difficulty,
        marks: Number(m.marks),
        negative_marks: Number(m.negative_marks),
        options: qOpts,
        stimulus: QUESTION_STIMULI[q.question_id] ?? null,
      });
    }
    return results;
  }

  private async getCachedExamPaper(examId: string): Promise<CachedExamPaper> {
    return getOrSetCached<CachedExamPaper>(`exam_paper:${examId}`, 300_000, async () => {
      const client = getAdminClient();
      const [{ data: examRow, error: exErr }, questions] = await Promise.all([
        client.from('exams').select('*').eq('exam_id', examId).single(),
        this.buildActiveQuestions(examId),
      ]);
      if (exErr || !examRow) throw new Error('Exam record not found.');
      const [examCatalog] = await this.buildExamCatalogItems([examRow as Exam]);
      const questionIdSet = new Set<string>();
      const optionIdsByQuestion = new Map<string, Set<string>>();
      for (const q of questions) {
        questionIdSet.add(q.question_id);
        optionIdsByQuestion.set(q.question_id, new Set(q.options.map((o) => o.option_id)));
      }
      return {
        exam: examCatalog,
        questions,
        questionIdSet,
        optionIdsByQuestion,
      };
    });
  }

  private async getCachedExamAnswerKeys(
    examId: string,
    questionIds: string[]
  ): Promise<Map<string, QuestionAnswerKey>> {
    return getOrSetCached<Map<string, QuestionAnswerKey>>(`exam_keys:${examId}`, 300_000, async () => {
      if (questionIds.length === 0) return new Map();
      const client = getAdminClient();
      const { data: keysRows, error } = await client
        .from('question_answer_key')
        .select('*')
        .in('question_id', questionIds);
      if (error) throw new Error(error.message);
      const map = new Map<string, QuestionAnswerKey>();
      for (const k of (keysRows ?? []) as QuestionAnswerKey[]) {
        map.set(k.question_id, k);
      }
      return map;
    });
  }

  private buildReviewPayload(
    attempt: ExamAttempt,
    paper: CachedExamPaper,
    answersRows: AttemptAnswer[],
    keyMap: Map<string, QuestionAnswerKey>
  ): AttemptReviewPayload {
    const examCatalog = paper.exam;
    const activeQuestions = paper.questions;

    const ansMap = new Map<string, AttemptAnswer>();
    for (const a of answersRows) ansMap.set(a.question_id, a);

    const sectionStats = new Map<string, SectionPerformance>();
    for (const sec of examCatalog.sections) {
      sectionStats.set(sec.section_id, {
        section_id: sec.section_id,
        section_name: sec.section_name,
        total_questions: 0,
        correct: 0,
        incorrect: 0,
        unanswered: 0,
        marks_obtained: 0,
        max_marks: 0,
      });
    }

    const reviewQuestions: ReviewQuestionItem[] = activeQuestions.map((q) => {
      const answer = ansMap.get(q.question_id);
      const key = keyMap.get(q.question_id);
      const selectedId = answer?.selected_option_id ?? null;
      const correctId = key?.correct_option_id ?? '';
      const isCorrect = selectedId !== null && selectedId === correctId;
      let marksAwarded = 0;
      if (selectedId !== null) marksAwarded = isCorrect ? q.marks : -q.negative_marks;

      const secStat = sectionStats.get(q.section_id);
      if (secStat) {
        secStat.total_questions += 1;
        secStat.max_marks = Number((secStat.max_marks + q.marks).toFixed(2));
        secStat.marks_obtained = Number((secStat.marks_obtained + marksAwarded).toFixed(2));
        if (selectedId === null) secStat.unanswered += 1;
        else if (isCorrect) secStat.correct += 1;
        else secStat.incorrect += 1;
      }

      return {
        ...q,
        selected_option_id: selectedId,
        marked_for_review: answer?.marked_for_review ?? false,
        correct_option_id: correctId,
        explanation: key?.explanation ?? '',
        is_correct: isCorrect,
        marks_awarded: Number(marksAwarded.toFixed(2)),
      };
    });

    return {
      attempt: {
        ...attempt,
        score: attempt.score !== null ? Number(attempt.score) : null,
      },
      exam: examCatalog,
      section_performance: Array.from(sectionStats.values()),
      questions: reviewQuestions,
    };
  }

  private async buildAttemptSession(
    attempt: ExamAttempt,
    preloadedPaper?: CachedExamPaper,
    isBrandNewAttempt = false
  ): Promise<AttemptSessionPayload> {
    const client = getAdminClient();
    const [paper, answersRes] = await Promise.all([
      preloadedPaper ? Promise.resolve(preloadedPaper) : this.getCachedExamPaper(attempt.exam_id),
      isBrandNewAttempt
        ? Promise.resolve({ data: [] as AttemptAnswer[] })
        : client.from('attempt_answers').select('*').eq('attempt_id', attempt.attempt_id),
    ]);

    const answersMap: Record<string, AttemptAnswer> = {};
    for (const ans of (answersRes.data ?? []) as AttemptAnswer[]) {
      answersMap[ans.question_id] = ans;
    }

    return {
      attempt: {
        ...attempt,
        score: attempt.score !== null ? Number(attempt.score) : null,
      },
      exam: paper.exam,
      questions: paper.questions,
      answers: answersMap,
      server_time: new Date().toISOString(),
    };
  }

  public async startOrResumeAttempt(
    userId: string,
    examId: string,
    forceNew = false,
    fallbackProfile?: Profile
  ): Promise<AttemptSessionPayload> {
    const client = getAdminClient();
    const [paper, existingRes] = await Promise.all([
      this.getCachedExamPaper(examId),
      forceNew
        ? Promise.resolve({ data: null })
        : client
            .from('exam_attempts')
            .select('*')
            .eq('user_id', userId)
            .eq('exam_id', examId)
            .eq('status', 'in_progress')
            .order('started_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
    ]);

    if (!paper.exam.is_published) {
      throw new Error('Exam not found or not currently published.');
    }

    let attempt: ExamAttempt | null = existingRes.data ? (existingRes.data as ExamAttempt) : null;
    let isBrandNew = false;

    if (!attempt) {
      const ensureParentProfile = async (forceRefresh = false) => {
        if (forceRefresh) {
          invalidateUserAuthCaches(userId);
        }
        const existingProfile = forceRefresh ? null : await this.getProfileById(userId);
        if (!existingProfile) {
          if (userId === PASSCODE_ADMIN_USER_ID && Boolean(getEnvTrimmed('ADMIN_PASSCODE'))) {
            await this.ensureSupabaseProfile(buildPasscodeAdminProfile());
          } else if (fallbackProfile) {
            await this.ensureSupabaseProfile(fallbackProfile);
          } else {
            const repaired = await this.ensureProfileFromAuthId(userId);
            if (!repaired) {
              throw new Error('Account profile could not be verified. Please sign out and sign in again.');
            }
          }
        }
      };

      await ensureParentProfile(false);

      let { data: created, error: createErr } = await client
        .from('exam_attempts')
        .insert({
          user_id: userId,
          exam_id: examId,
          status: 'in_progress',
        })
        .select()
        .single();

      if (createErr && /exam_attempts_user_id_fkey|foreign key constraint/i.test(createErr.message)) {
        await ensureParentProfile(true);
        const retryInsert = await client
          .from('exam_attempts')
          .insert({
            user_id: userId,
            exam_id: examId,
            status: 'in_progress',
          })
          .select()
          .single();
        created = retryInsert.data;
        createErr = retryInsert.error;
      }

      if (createErr || !created) throw new Error(createErr?.message || 'Unable to start attempt.');
      attempt = created as ExamAttempt;
      isBrandNew = true;
      invalidateAttemptCaches(userId, examId, attempt.attempt_id);
    }

    return this.buildAttemptSession(attempt, paper, isBrandNew);
  }

  public async getAttemptSession(attemptId: string, userId: string, isAdmin: boolean): Promise<AttemptSessionPayload> {
    const client = getAdminClient();
    const { data: attempt, error } = await client
      .from('exam_attempts')
      .select('*')
      .eq('attempt_id', attemptId)
      .maybeSingle();
    if (error || !attempt) throw new Error('Attempt not found.');
    if (!isAdmin && attempt.user_id !== userId) {
      throw new Error('Forbidden: You can only access your own exam attempts.');
    }
    return this.buildAttemptSession(attempt as ExamAttempt);
  }

  public async getAttemptHeader(
    attemptId: string,
    userId: string,
    isAdmin: boolean
  ): Promise<{
    attempt: ExamAttempt;
    duration_minutes: number;
    is_published: boolean;
    first_question_id: string | null;
    question_ids: Set<string>;
  }> {
    const attempt = await getOrSetCached<ExamAttempt>(
      `attempt_header:${attemptId}`,
      60_000,
      async () => {
        const client = getAdminClient();
        const { data: attemptRow, error } = await client
          .from('exam_attempts')
          .select('*')
          .eq('attempt_id', attemptId)
          .maybeSingle();
        if (error || !attemptRow) throw new Error('Attempt not found.');
        const row = attemptRow as ExamAttempt;
        return {
          ...row,
          score: row.score !== null ? Number(row.score) : null,
        };
      }
    );

    if (!isAdmin && attempt.user_id !== userId) {
      throw new Error('Forbidden: You can only access your own exam attempts.');
    }

    const paper = await this.getCachedExamPaper(attempt.exam_id);
    return {
      attempt,
      duration_minutes: paper.exam.duration_minutes,
      is_published: paper.exam.is_published,
      first_question_id: paper.questions[0]?.question_id ?? null,
      question_ids: paper.questionIdSet,
    };
  }

  public async getSingleAttemptAnswer(attemptId: string, questionId: string): Promise<AttemptAnswer | null> {
    const client = getAdminClient();
    const { data } = await client
      .from('attempt_answers')
      .select('*')
      .eq('attempt_id', attemptId)
      .eq('question_id', questionId)
      .maybeSingle();
    return (data as AttemptAnswer | null) ?? null;
  }

  public async upsertAttemptAnswer(
    attemptId: string,
    userId: string,
    questionId: string,
    selectedOptionId: string | null,
    markedForReview: boolean,
    prevalidatedAttempt?: ExamAttempt
  ): Promise<AttemptAnswer> {
    const client = getAdminClient();
    let attempt = prevalidatedAttempt;
    if (!attempt) {
      const header = await this.getAttemptHeader(attemptId, userId, false);
      attempt = header.attempt;
    }
    if (attempt.user_id !== userId) throw new Error('Forbidden: Attempt belongs to another user.');
    if (attempt.status !== 'in_progress') throw new Error('This attempt has already been submitted and locked.');

    const paper = await this.getCachedExamPaper(attempt.exam_id);
    if (!paper.questionIdSet.has(questionId)) {
      throw new Error('Question does not belong to this exam.');
    }
    if (selectedOptionId !== null) {
      const validOpts = paper.optionIdsByQuestion.get(questionId);
      if (!validOpts || !validOpts.has(selectedOptionId)) {
        throw new Error('Selected option does not belong to this question.');
      }
    }

    const record: AttemptAnswer = {
      attempt_id: attemptId,
      question_id: questionId,
      selected_option_id: selectedOptionId,
      marked_for_review: Boolean(markedForReview),
      updated_at: new Date().toISOString(),
    };

    const { error: saveErr } = await client
      .from('attempt_answers')
      .upsert(record, { onConflict: 'attempt_id,question_id' });
    if (saveErr) throw new Error(saveErr.message || 'Unable to save answer.');
    return record;
  }

  // ---- Server-Side Protected Scoring (Accesses Table 7: question_answer_key) ----

  public async submitAttempt(attemptId: string, userId: string): Promise<AttemptReviewPayload> {
    const client = getAdminClient();
    const [{ data: attemptRow }, { data: answersData }] = await Promise.all([
      client.from('exam_attempts').select('*').eq('attempt_id', attemptId).maybeSingle(),
      client.from('attempt_answers').select('*').eq('attempt_id', attemptId),
    ]);
    if (!attemptRow) throw new Error('Attempt not found.');
    const attempt = attemptRow as ExamAttempt;
    if (attempt.user_id !== userId) throw new Error('Forbidden: You can only submit your own exam attempt.');

    const answersRows = (answersData ?? []) as AttemptAnswer[];
    const paper = await this.getCachedExamPaper(attempt.exam_id);
    const qIds = paper.questions.map((q) => q.question_id);
    const keyMap = await this.getCachedExamAnswerKeys(attempt.exam_id, qIds);

    if (attempt.status === 'submitted') {
      return this.buildReviewPayload(attempt, paper, answersRows, keyMap);
    }

    const answerMap = new Map<string, AttemptAnswer>();
    for (const a of answersRows) answerMap.set(a.question_id, a);

    let score = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;

    for (const q of paper.questions) {
      const ans = answerMap.get(q.question_id);
      const key = keyMap.get(q.question_id);
      if (!ans || !ans.selected_option_id) {
        unansweredCount += 1;
      } else if (key && ans.selected_option_id === key.correct_option_id) {
        correctCount += 1;
        score += Number(q.marks);
      } else {
        incorrectCount += 1;
        score -= Number(q.negative_marks);
      }
    }

    const submittedAt = new Date().toISOString();
    const finalScore = Number(score.toFixed(2));
    const { error: updErr } = await client
      .from('exam_attempts')
      .update({
        status: 'submitted',
        submitted_at: submittedAt,
        score: finalScore,
        correct_count: correctCount,
        incorrect_count: incorrectCount,
        unanswered_count: unansweredCount,
      })
      .eq('attempt_id', attemptId);
    if (updErr) throw new Error(updErr.message);

    invalidateCacheKey(`attempt_header:${attemptId}`);
    invalidateAttemptCaches(userId, attempt.exam_id, attemptId);

    const updatedAttempt: ExamAttempt = {
      ...attempt,
      status: 'submitted',
      submitted_at: submittedAt,
      score: finalScore,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      unanswered_count: unansweredCount,
    };

    return this.buildReviewPayload(updatedAttempt, paper, answersRows, keyMap);
  }

  public async getAttemptReview(attemptId: string, userId: string, isAdmin: boolean): Promise<AttemptReviewPayload> {
    const cached = await getOrSetCached<{ owner_id: string; payload: AttemptReviewPayload }>(
      `attempt_review:${attemptId}`,
      180_000,
      async () => {
        const client = getAdminClient();
        const [{ data: attemptRow }, { data: answersData }] = await Promise.all([
          client.from('exam_attempts').select('*').eq('attempt_id', attemptId).maybeSingle(),
          client.from('attempt_answers').select('*').eq('attempt_id', attemptId),
        ]);
        if (!attemptRow) throw new Error('Attempt not found.');
        const attempt = attemptRow as ExamAttempt;
        if (attempt.status !== 'submitted') {
          throw new Error('Answer key review is locked until the exam attempt is submitted.');
        }

        const paper = await this.getCachedExamPaper(attempt.exam_id);
        const qIds = paper.questions.map((q) => q.question_id);
        const keyMap = await this.getCachedExamAnswerKeys(attempt.exam_id, qIds);

        return {
          owner_id: attempt.user_id,
          payload: this.buildReviewPayload(attempt, paper, (answersData ?? []) as AttemptAnswer[], keyMap),
        };
      },
      600_000
    );

    if (!isAdmin && cached.owner_id !== userId) {
      throw new Error('Forbidden: You can only view your own attempt review.');
    }
    return cached.payload;
  }

  public async listUserAttempts(userId: string): Promise<AttemptHistoryItem[]> {
    return getOrSetCached<AttemptHistoryItem[]>(`user_attempts:${userId}`, 20_000, async () => {
      const client = getAdminClient();
      const { data: attemptsData, error } = await client
        .from('exam_attempts')
        .select('*')
        .eq('user_id', userId)
        .order('started_at', { ascending: false });
      if (error) throw new Error(error.message);

      const attempts = (attemptsData ?? []) as ExamAttempt[];
      if (attempts.length === 0) return [];

      const examMap = await this.getExamSummaryMap();

      return attempts.map((a) => {
        const ex = examMap.get(a.exam_id);
        return {
          ...a,
          score: a.score !== null ? Number(a.score) : null,
          exam_name: ex?.exam_name ?? 'Archived Exam',
          category_name: ex?.category_name ?? 'General',
          total_marks: ex?.total_marks ?? 0,
          duration_minutes: ex?.duration_minutes ?? 0,
          question_count: ex?.question_count ?? 0,
        };
      });
    }, 90_000);
  }

  // ---- Blueprint Counts & Admin Studio ----

  public async getTableRowCounts(): Promise<TableRowCounts> {
    const client = getAdminClient();
    const entries = await Promise.all(
      BLUEPRINT_TABLE_NAMES.map(async (table) => {
        const { count, error, status } = await client
          .from(table)
          .select('*', { count: 'exact' })
          .limit(0);
        if (error || status >= 400) {
          throw new Error(error?.message || `Table ${table} not found`);
        }
        return [table, count ?? 0] as const;
      })
    );
    return Object.fromEntries(entries) as unknown as TableRowCounts;
  }

  public async getAdminOverview(): Promise<AdminOverviewPayload> {
    const client = getAdminClient();
    const [counts, { data: recentData }] = await Promise.all([
      this.getTableRowCounts(),
      client.from('exam_attempts').select('*').order('started_at', { ascending: false }).limit(20),
    ]);

    const attempts = (recentData ?? []) as ExamAttempt[];
    const userIds = Array.from(new Set(attempts.map((a) => a.user_id)));
    const examIds = Array.from(new Set(attempts.map((a) => a.exam_id)));

    const [{ data: profiles }, { data: exams }] = await Promise.all([
      userIds.length > 0 ? client.from('profiles').select('*').in('user_id', userIds) : Promise.resolve({ data: [] }),
      examIds.length > 0 ? client.from('exams').select('*').in('exam_id', examIds) : Promise.resolve({ data: [] }),
    ]);

    const profMap = new Map<string, Profile>();
    for (const p of (profiles ?? []) as Profile[]) profMap.set(p.user_id, p);
    const examMap = new Map<string, Exam>();
    for (const e of (exams ?? []) as Exam[]) examMap.set(e.exam_id, e);

    return {
      counts,
      recent_attempts: attempts.map((a) => {
        const student = profMap.get(a.user_id);
        const exam = examMap.get(a.exam_id);
        return {
          ...a,
          score: a.score !== null ? Number(a.score) : null,
          student_name: student?.full_name ?? 'Unknown Student',
          student_email: student?.email ?? '',
          exam_name: exam?.exam_name ?? 'Unknown Exam',
          total_marks: exam ? Number(exam.total_marks) : 0,
        };
      }),
    };
  }

  public async getAdminQuestionSummaryRows(): Promise<
    Array<{ question_id: string; is_active: boolean; explanation: string }>
  > {
    return getOrSetCached(
      'admin:question_summary',
      120_000,
      async () => {
        const client = getAdminClient();
        const [questions, keys] = await Promise.all([
          fetchAllRows<{ question_id: string; is_active: boolean }>((from, to) =>
            client.from('questions').select('question_id, is_active').order('question_id').range(from, to)
          ),
          fetchAllRows<{ question_id: string; explanation: string }>((from, to) =>
            client.from('question_answer_key').select('question_id, explanation').order('question_id').range(from, to)
          ),
        ]);
        const expMap = new Map<string, string>();
        for (const k of keys) expMap.set(k.question_id, k.explanation ?? '');
        return questions.map((q) => ({
          question_id: q.question_id,
          is_active: q.is_active,
          explanation: expMap.get(q.question_id) ?? '',
        }));
      },
      600_000
    );
  }

  public async getAllExamMappedQuestionIdsMap(): Promise<Record<string, string[]>> {
    return getOrSetCached<Record<string, string[]>>(
      'admin:exam_mapped_qids',
      120_000,
      async () => {
        const client = getAdminClient();
        const rows = await fetchAllRows<{ exam_id: string; question_id: string; question_number: number }>(
          (from, to) =>
            client
              .from('exam_question_map')
              .select('exam_id, question_id, question_number')
              .order('exam_id')
              .order('question_number')
              .range(from, to)
        );
        const grouped: Record<string, string[]> = {};
        for (const r of rows) {
          if (!grouped[r.exam_id]) grouped[r.exam_id] = [];
          grouped[r.exam_id].push(r.question_id);
        }
        return grouped;
      },
      600_000
    );
  }

  public async listAdminQuestions(): Promise<AdminQuestionRecord[]> {
    return getOrSetCached<AdminQuestionRecord[]>('admin:questions_all', 120_000, async () => {
      const client = getAdminClient();
      const [questions, optList, keys, mapList, exams] = await Promise.all([
        fetchAllRows<Question>((from, to) =>
          client.from('questions').select('*').order('created_at', { ascending: false }).order('question_id').range(from, to)
        ),
        fetchAllRows<QuestionOption>((from, to) =>
          client.from('question_options').select('*').order('question_id').order('option_order').range(from, to)
        ),
        fetchAllRows<QuestionAnswerKey>((from, to) =>
          client.from('question_answer_key').select('*').order('question_id').range(from, to)
        ),
        fetchAllRows<ExamQuestionMap>((from, to) =>
          client.from('exam_question_map').select('*').order('exam_id').order('question_number').range(from, to)
        ),
        fetchAllRows<{ exam_id: string; exam_name: string }>((from, to) =>
          client.from('exams').select('exam_id, exam_name').order('exam_id').range(from, to)
        ),
      ]);

      const examNameMap = new Map<string, string>();
      for (const e of exams) {
        examNameMap.set(e.exam_id, e.exam_name);
      }

      const optsByQ = new Map<string, QuestionOption[]>();
      for (const o of optList) {
        const list = optsByQ.get(o.question_id);
        if (list) list.push(o);
        else optsByQ.set(o.question_id, [o]);
      }

      const keyMap = new Map<string, QuestionAnswerKey>();
      for (const k of keys) keyMap.set(k.question_id, k);

      const mapsByQ = new Map<string, ExamQuestionMap[]>();
      for (const m of mapList) {
        const list = mapsByQ.get(m.question_id);
        if (list) list.push(m);
        else mapsByQ.set(m.question_id, [m]);
      }

      return questions.map((q) => ({
        ...q,
        options: (optsByQ.get(q.question_id) ?? []).sort((a, b) => a.option_order - b.option_order),
        answer_key: keyMap.get(q.question_id) ?? {
          question_id: q.question_id,
          correct_option_id: '',
          explanation: '',
        },
        used_in_exams: (mapsByQ.get(q.question_id) ?? []).map((m) => ({
          exam_id: m.exam_id,
          exam_name: examNameMap.get(m.exam_id) ?? 'Exam',
          question_number: m.question_number,
          marks: Number(m.marks),
        })),
      }));
    }, 600_000);
  }

  public async listActiveQuestionStubs(): Promise<Question[]> {
    return getOrSetCached<Question[]>('catalog:question_stubs_active', 1_800_000, async () => {
      const client = getAdminClient();
      return fetchAllRows<Question>((from, to) =>
        client
          .from('questions')
          .select('question_id, question_text, question_text_hi, question_type, image_url, topic, difficulty, is_active, created_at')
          .eq('is_active', true)
          .order('question_id')
          .range(from, to)
      );
    });
  }

  public async hydrateQuestionsByIds(stubs: Question[]): Promise<AdminQuestionRecord[]> {
    if (stubs.length === 0) return [];
    const ids = stubs.map((q) => q.question_id);
    const client = getAdminClient();
    const [{ data: optRows, error: optErr }, { data: keyRows, error: keyErr }] = await Promise.all([
      client
        .from('question_options')
        .select('*')
        .in('question_id', ids)
        .order('option_order', { ascending: true }),
      client
        .from('question_answer_key')
        .select('*')
        .in('question_id', ids),
    ]);
    if (optErr) throw new Error(optErr.message);
    if (keyErr) throw new Error(keyErr.message);

    const optsByQ = new Map<string, QuestionOption[]>();
    for (const o of (optRows ?? []) as QuestionOption[]) {
      const list = optsByQ.get(o.question_id);
      if (list) list.push(o);
      else optsByQ.set(o.question_id, [o]);
    }

    const keyMap = new Map<string, QuestionAnswerKey>();
    for (const k of (keyRows ?? []) as QuestionAnswerKey[]) {
      keyMap.set(k.question_id, k);
    }

    return stubs.map((q) => ({
      ...q,
      options: (optsByQ.get(q.question_id) ?? []).sort((a, b) => a.option_order - b.option_order),
      answer_key: keyMap.get(q.question_id) ?? {
        question_id: q.question_id,
        correct_option_id: '',
        explanation: '',
      },
      used_in_exams: [],
    }));
  }

  public async createAdminQuestion(input: {
    question_text: string;
    question_type: QuestionType;
    image_url?: string | null;
    topic: string;
    difficulty: QuestionDifficulty;
    options: [string, string, string, string];
    correct_index: number;
    explanation: string;
    assign_exam_id?: string;
    assign_section_id?: string;
    marks?: number;
    negative_marks?: number;
  }): Promise<AdminQuestionRecord> {
    const client = getAdminClient();
    const safeImg = validateSafeImageUrl(input.image_url);
    const questionId = crypto.randomUUID();

    const { error: qErr } = await client.from('questions').insert({
      question_id: questionId,
      question_text: input.question_text.trim(),
      question_type: input.question_type,
      image_url: safeImg,
      topic: input.topic.trim(),
      difficulty: input.difficulty,
      is_active: true,
    });
    if (qErr) throw new Error(qErr.message);

    const newOptions: QuestionOption[] = input.options.map((text, idx) => ({
      option_id: crypto.randomUUID(),
      question_id: questionId,
      option_text: text.trim(),
      option_order: idx + 1,
    }));

    const { error: optErr } = await client.from('question_options').insert(newOptions);
    if (optErr) throw new Error(optErr.message);

    const correctOpt = newOptions[input.correct_index];
    if (!correctOpt) throw new Error('Correct option index must be between 0 and 3.');

    const { error: keyErr } = await client.from('question_answer_key').insert({
      question_id: questionId,
      correct_option_id: correctOpt.option_id,
      explanation: input.explanation.trim(),
    });
    if (keyErr) throw new Error(keyErr.message);

    if (input.assign_exam_id && input.assign_section_id) {
      await this.mapQuestionToExam({
        exam_id: input.assign_exam_id,
        question_id: questionId,
        section_id: input.assign_section_id,
        marks: input.marks ?? 3,
        negative_marks: input.negative_marks ?? 1,
      });
    }

    invalidateCatalogCaches(input.assign_exam_id);
    const all = await this.listAdminQuestions();
    return all.find((q) => q.question_id === questionId)!;
  }

  public async mapQuestionToExam(input: {
    exam_id: string;
    question_id: string;
    section_id: string;
    marks: number;
    negative_marks: number;
  }): Promise<ExamQuestionMap> {
    const client = getAdminClient();
    const { data: existingMaps } = await client
      .from('exam_question_map')
      .select('question_number, marks')
      .eq('exam_id', input.exam_id);

    const rows = (existingMaps ?? []) as Array<{ question_number: number; marks: number }>;
    const nextNum = rows.reduce((max, r) => Math.max(max, r.question_number), 0) + 1;

    const { data: created, error } = await client
      .from('exam_question_map')
      .insert({
        exam_id: input.exam_id,
        question_id: input.question_id,
        section_id: input.section_id,
        question_number: nextNum,
        marks: Number(input.marks),
        negative_marks: Number(input.negative_marks),
      })
      .select()
      .single();
    if (error || !created) throw new Error(error?.message || 'Unable to map question to exam.');

    const newTotalMarks = Number(
      (rows.reduce((sum, r) => sum + Number(r.marks), 0) + Number(input.marks)).toFixed(2)
    );
    await client.from('exams').update({ total_marks: newTotalMarks }).eq('exam_id', input.exam_id);
    invalidateCatalogCaches(input.exam_id);

    return created as ExamQuestionMap;
  }

  public async createAdminExam(input: {
    category_id: string;
    exam_name: string;
    duration_minutes: number;
    instructions: string;
    sections: string[];
    is_published: boolean;
  }): Promise<ExamCatalogItem> {
    const client = getAdminClient();
    const { data: examRow, error } = await client
      .from('exams')
      .insert({
        category_id: input.category_id,
        exam_name: input.exam_name.trim(),
        duration_minutes: Math.max(5, Math.min(300, Math.round(input.duration_minutes))),
        total_marks: 0,
        instructions: input.instructions.trim(),
        is_published: Boolean(input.is_published),
      })
      .select()
      .single();
    if (error || !examRow) throw new Error(error?.message || 'Unable to create exam.');

    const cleanSections = input.sections.map((s) => s.trim()).filter(Boolean);
    const finalSections = cleanSections.length > 0 ? cleanSections : ['General Physical Education'];
    const { error: secErr } = await client.from('exam_sections').insert(
      finalSections.map((name, idx) => ({
        exam_id: examRow.exam_id,
        section_name: name,
        section_order: idx + 1,
      }))
    );
    if (secErr) throw new Error(secErr.message);

    invalidateCatalogCaches();
    const [catalogItem] = await this.buildExamCatalogItems([examRow as Exam]);
    return catalogItem;
  }

  public async toggleExamPublished(examId: string, isPublished: boolean): Promise<ExamCatalogItem> {
    const client = getAdminClient();
    const { data: updated, error } = await client
      .from('exams')
      .update({ is_published: Boolean(isPublished) })
      .eq('exam_id', examId)
      .select()
      .single();
    if (error || !updated) throw new Error(error?.message || 'Exam not found.');
    invalidateCatalogCaches(examId);
    const [catalogItem] = await this.buildExamCatalogItems([updated as Exam]);
    return catalogItem;
  }

  public async listPracticeQuestions(topic: string): Promise<Array<Question & { options: QuestionOption[] }>> {
    const client = getAdminClient();
    const { data: questions, error } = await client
      .from('questions')
      .select('*')
      .eq('is_active', true)
      .ilike('topic', topic.trim());
    if (error) throw new Error(error.message);
    const qList = (questions ?? []) as Question[];
    if (qList.length === 0) return [];

    const qIds = qList.map((q) => q.question_id);
    const { data: options, error: optErr } = await client
      .from('question_options')
      .select('*')
      .in('question_id', qIds)
      .order('option_order');
    if (optErr) throw new Error(optErr.message);

    const optList = (options ?? []) as QuestionOption[];
    return qList.map((q) => ({
      ...q,
      options: optList.filter((o) => o.question_id === q.question_id).sort((a, b) => a.option_order - b.option_order),
    }));
  }

  public async checkPracticeAnswer(
    questionId: string,
    selectedOptionId: string
  ): Promise<{ is_correct: boolean; correct_option_id: string; explanation: string }> {
    const client = getAdminClient();
    const [{ data: validOpt }, { data: key }] = await Promise.all([
      client
        .from('question_options')
        .select('option_id')
        .eq('option_id', selectedOptionId)
        .eq('question_id', questionId)
        .maybeSingle(),
      client.from('question_answer_key').select('*').eq('question_id', questionId).maybeSingle(),
    ]);
    if (!validOpt) throw new Error('Selected option does not belong to this question.');
    if (!key) throw new Error('Answer key not found for this question.');
    return {
      is_correct: key.correct_option_id === selectedOptionId,
      correct_option_id: key.correct_option_id,
      explanation: key.explanation,
    };
  }

  public async updateAdminQuestion(
    questionId: string,
    input: {
      question_text?: string;
      question_type?: QuestionType;
      image_url?: string | null;
      topic?: string;
      difficulty?: QuestionDifficulty;
      is_active?: boolean;
      options?: [string, string, string, string];
      correct_index?: number;
      explanation?: string;
    }
  ): Promise<AdminQuestionRecord> {
    const client = getAdminClient();
    const questionPatch: Record<string, unknown> = {};
    if (input.question_text !== undefined) questionPatch.question_text = input.question_text.trim();
    if (input.question_type !== undefined) questionPatch.question_type = input.question_type;
    if (input.image_url !== undefined) questionPatch.image_url = input.image_url?.trim() || null;
    if (input.topic !== undefined) questionPatch.topic = input.topic.trim();
    if (input.difficulty !== undefined) questionPatch.difficulty = input.difficulty;
    if (input.is_active !== undefined) questionPatch.is_active = Boolean(input.is_active);

    if (Object.keys(questionPatch).length > 0) {
      const { error } = await client.from('questions').update(questionPatch).eq('question_id', questionId);
      if (error) throw new Error(error.message);
    }

    const { data: existingOpts, error: optErr } = await client
      .from('question_options')
      .select('*')
      .eq('question_id', questionId)
      .order('option_order');
    if (optErr) throw new Error(optErr.message);
    const orderedOpts = (existingOpts ?? []) as QuestionOption[];

    if (input.options && input.options.length === 4) {
      for (let i = 0; i < 4; i += 1) {
        const target = orderedOpts[i];
        if (target) {
          const { error: uErr } = await client
            .from('question_options')
            .update({ option_text: input.options[i].trim() })
            .eq('option_id', target.option_id);
          if (uErr) throw new Error(uErr.message);
        }
      }
    }

    const keyPatch: Record<string, unknown> = {};
    if (typeof input.correct_index === 'number' && orderedOpts[input.correct_index]) {
      keyPatch.correct_option_id = orderedOpts[input.correct_index].option_id;
    }
    if (input.explanation !== undefined) {
      keyPatch.explanation = input.explanation.trim();
    }
    if (Object.keys(keyPatch).length > 0) {
      const { error: kErr } = await client
        .from('question_answer_key')
        .update(keyPatch)
        .eq('question_id', questionId);
      if (kErr) throw new Error(kErr.message);
    }

    invalidateCatalogCaches();
    const all = await this.listAdminQuestions();
    const updated = all.find((q) => q.question_id === questionId);
    if (!updated) throw new Error('Question not found after update.');
    return updated;
  }

  public async listAllProfilesAndAttempts(): Promise<{
    profiles: Profile[];
    attempts: Array<ExamAttempt & { exam_name: string; total_marks: number }>;
  }> {
    return getOrSetCached('admin:profiles_attempts', 30_000, async () => {
      const client = getAdminClient();
      const [profRes, attRes, examRes] = await Promise.all([
        client.from('profiles').select('*').order('created_at', { ascending: false }),
        client.from('exam_attempts').select('*').order('started_at', { ascending: false }),
        client.from('exams').select('exam_id, exam_name, total_marks'),
      ]);
      if (profRes.error) throw new Error(profRes.error.message);
      if (attRes.error) throw new Error(attRes.error.message);

      const examMap = new Map<string, { exam_name: string; total_marks: number }>();
      for (const ex of (examRes.data ?? []) as Array<{ exam_id: string; exam_name: string; total_marks: number }>) {
        examMap.set(ex.exam_id, { exam_name: ex.exam_name, total_marks: Number(ex.total_marks) });
      }

      const attempts = ((attRes.data ?? []) as ExamAttempt[]).map((a) => {
        const ex = examMap.get(a.exam_id);
        return {
          ...a,
          score: a.score === null ? null : Number(a.score),
          exam_name: ex?.exam_name ?? 'Exam',
          total_marks: ex?.total_marks ?? 0,
        };
      });

      return {
        profiles: (profRes.data ?? []) as Profile[],
        attempts,
      };
    }, 180_000);
  }

  public async getAllExamAttemptCounts(): Promise<Record<string, number>> {
    return getOrSetCached<Record<string, number>>('catalog:all_exam_attempt_counts', 120_000, async () => {
      const client = getAdminClient();
      try {
        const rows = await fetchAllRows<{ exam_id: string }>((from, to) =>
          client.from('exam_attempts').select('exam_id').order('attempt_id').range(from, to)
        );
        const counts: Record<string, number> = {};
        for (const row of rows) {
          counts[row.exam_id] = (counts[row.exam_id] ?? 0) + 1;
        }
        return counts;
      } catch {
        return {};
      }
    }, 300_000);
  }

  public async getExamAttemptCount(examId: string): Promise<number> {
    const allCounts = await this.getAllExamAttemptCounts();
    return allCounts[examId] ?? 0;
  }

  public async updateAdminExamAndQuestions(
    examId: string,
    input: {
      exam_name?: string;
      category_id?: string;
      duration_minutes?: number;
      instructions?: string;
      is_published?: boolean;
      question_ids?: string[];
      marks?: number;
      negative_marks?: number;
    }
  ): Promise<ExamCatalogItem> {
    const client = getAdminClient();
    const patch: Record<string, unknown> = {};
    if (input.exam_name !== undefined) patch.exam_name = input.exam_name.trim();
    if (input.category_id !== undefined) patch.category_id = input.category_id;
    if (input.duration_minutes !== undefined) patch.duration_minutes = input.duration_minutes;
    if (input.instructions !== undefined) patch.instructions = input.instructions.trim();
    if (input.is_published !== undefined) patch.is_published = Boolean(input.is_published);

    if (Object.keys(patch).length > 0) {
      const { error } = await client.from('exams').update(patch).eq('exam_id', examId);
      if (error) throw new Error(error.message);
    }

    if (Array.isArray(input.question_ids)) {
      const { data: secData } = await client
        .from('exam_sections')
        .select('*')
        .eq('exam_id', examId)
        .order('section_order');
      const sections = (secData ?? []) as ExamSection[];
      let defaultSectionId = sections[0]?.section_id;
      if (!defaultSectionId) {
        defaultSectionId = crypto.randomUUID();
        await client.from('exam_sections').insert({
          section_id: defaultSectionId,
          exam_id: examId,
          section_name: 'General Physical Education',
          section_order: 1,
        });
      }

      await client.from('exam_question_map').delete().eq('exam_id', examId);
      const uniqueIds = Array.from(new Set(input.question_ids));
      const marks = input.marks && input.marks > 0 ? input.marks : 3;
      const negMarks = input.negative_marks !== undefined && input.negative_marks >= 0 ? input.negative_marks : 1;

      if (uniqueIds.length > 0) {
        const rows = uniqueIds.map((qid, idx) => ({
          exam_id: examId,
          question_id: qid,
          section_id: sections[idx % Math.max(1, sections.length)]?.section_id ?? defaultSectionId,
          question_number: idx + 1,
          marks,
          negative_marks: negMarks,
        }));
        const { error: mapErr } = await client.from('exam_question_map').insert(rows);
        if (mapErr) throw new Error(mapErr.message);
      }

      const totalMarks = Number((uniqueIds.length * marks).toFixed(2));
      await client.from('exams').update({ total_marks: totalMarks }).eq('exam_id', examId);
    } else if (input.marks !== undefined || input.negative_marks !== undefined) {
      const mapPatch: Record<string, number> = {};
      if (input.marks !== undefined && input.marks > 0) mapPatch.marks = Number(input.marks);
      if (input.negative_marks !== undefined && input.negative_marks >= 0) {
        mapPatch.negative_marks = Number(input.negative_marks);
      }
      if (Object.keys(mapPatch).length > 0) {
        await client.from('exam_question_map').update(mapPatch).eq('exam_id', examId);
        const { data: allMapRows } = await client
          .from('exam_question_map')
          .select('marks')
          .eq('exam_id', examId);
        const totalMarks = Number(
          ((allMapRows ?? []) as Array<{ marks: number }>)
            .reduce((sum, r) => sum + Number(r.marks), 0)
            .toFixed(2)
        );
        await client.from('exams').update({ total_marks: totalMarks }).eq('exam_id', examId);
      }
    }

    const { data: examRow, error: fetchErr } = await client
      .from('exams')
      .select('*')
      .eq('exam_id', examId)
      .single();
    if (fetchErr || !examRow) throw new Error(fetchErr?.message || 'Exam not found.');
    invalidateCatalogCaches(examId);
    const [catalogItem] = await this.buildExamCatalogItems([examRow as Exam]);
    return catalogItem;
  }

  public async getExamMappedQuestionIds(examId: string): Promise<string[]> {
    const client = getAdminClient();
    const { data, error } = await client
      .from('exam_question_map')
      .select('question_id, question_number')
      .eq('exam_id', examId)
      .order('question_number');
    if (error) return [];
    return ((data ?? []) as Array<{ question_id: string }>).map((r) => r.question_id);
  }

  public async deleteAdminExam(examId: string): Promise<void> {
    const client = getAdminClient();
    const { data: attRows } = await client.from('exam_attempts').select('attempt_id').eq('exam_id', examId);
    const attIds = ((attRows ?? []) as Array<{ attempt_id: string }>).map((a) => a.attempt_id);
    if (attIds.length > 0) {
      await client.from('attempt_answers').delete().in('attempt_id', attIds);
      await client.from('exam_attempts').delete().in('attempt_id', attIds);
    }
    await client.from('exam_question_map').delete().eq('exam_id', examId);
    await client.from('exam_sections').delete().eq('exam_id', examId);
    const { error } = await client.from('exams').delete().eq('exam_id', examId);
    if (error) throw new Error(error.message);
    invalidateCatalogCaches(examId);
  }

  public async deleteAdminQuestion(questionId: string): Promise<void> {
    const client = getAdminClient();
    await client.from('attempt_answers').delete().eq('question_id', questionId);
    await client.from('exam_question_map').delete().eq('question_id', questionId);
    await client.from('question_answer_key').delete().eq('question_id', questionId);
    await client.from('question_options').delete().eq('question_id', questionId);
    const { error } = await client.from('questions').delete().eq('question_id', questionId);
    if (error) throw new Error(error.message);
    invalidateCatalogCaches();
  }

  public async bulkImportJsonPaper(input: {
    exam?: {
      exam_name: string;
      category_id: string;
      duration_minutes: number;
      instructions: string;
      is_published: boolean;
    } | null;
    target_exam_id?: string | null;
    questions: Array<{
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
      section_name?: string;
      is_active: boolean;
    }>;
  }): Promise<{
    exam: ExamCatalogItem | null;
    created_question_ids: string[];
    imported_count: number;
  }> {
    const client = getAdminClient();
    const now = new Date().toISOString();
    let examId: string | null = input.target_exam_id ?? null;
    const sectionMap = new Map<string, string>();
    let existingMaxQNum = 0;

    if (input.exam) {
      examId = crypto.randomUUID();
      const { error: exErr } = await client.from('exams').insert({
        exam_id: examId,
        category_id: input.exam.category_id,
        exam_name: input.exam.exam_name.trim(),
        duration_minutes: Math.max(5, Math.min(300, Math.round(input.exam.duration_minutes))),
        total_marks: 0,
        instructions: input.exam.instructions.trim(),
        is_published: Boolean(input.exam.is_published),
        created_at: now,
      });
      if (exErr) throw new Error(`Exam creation failed: ${exErr.message}`);

      const sectionNames = Array.from(
        new Set(input.questions.map((q) => (q.section_name || 'Section I').trim() || 'Section I'))
      );
      const sectionRows = sectionNames.map((secName, idx) => {
        const secId = crypto.randomUUID();
        sectionMap.set(secName.toLowerCase(), secId);
        return {
          section_id: secId,
          exam_id: examId!,
          section_name: secName,
          section_order: idx + 1,
        };
      });
      if (sectionRows.length > 0) {
        const { error: secErr } = await client.from('exam_sections').insert(sectionRows);
        if (secErr) throw new Error(`Exam sections failed: ${secErr.message}`);
      }
    } else if (examId) {
      const [{ data: secRows }, { data: mapRows }] = await Promise.all([
        client.from('exam_sections').select('*').eq('exam_id', examId).order('section_order'),
        client.from('exam_question_map').select('question_number').eq('exam_id', examId),
      ]);
      const existingSecs = (secRows ?? []) as ExamSection[];
      for (const s of existingSecs) {
        sectionMap.set(s.section_name.toLowerCase(), s.section_id);
      }
      if (existingSecs.length === 0) {
        const secId = crypto.randomUUID();
        sectionMap.set('section i', secId);
        await client.from('exam_sections').insert({
          section_id: secId,
          exam_id: examId,
          section_name: 'Section I',
          section_order: 1,
        });
      }
      existingMaxQNum = ((mapRows ?? []) as Array<{ question_number: number }>).reduce(
        (max, m) => Math.max(max, m.question_number),
        0
      );
    }

    const questionRows: Question[] = [];
    const optionRows: QuestionOption[] = [];
    const answerKeyRows: QuestionAnswerKey[] = [];
    const mapRows: ExamQuestionMap[] = [];
    const extraSectionRows: ExamSection[] = [];
    const createdIds: string[] = [];

    input.questions.forEach((item, idx) => {
      const qId = crypto.randomUUID();
      createdIds.push(qId);
      const safeImg = validateSafeImageUrl(item.image_url);

      questionRows.push({
        question_id: qId,
        question_text: item.question_text.trim(),
        question_type: item.question_type,
        image_url: safeImg,
        topic: item.topic.trim(),
        difficulty: item.difficulty,
        is_active: item.is_active,
        created_at: now,
      });

      const opts: QuestionOption[] = item.options.map((text, oIdx) => ({
        option_id: crypto.randomUUID(),
        question_id: qId,
        option_text: text.trim(),
        option_order: oIdx + 1,
      }));
      optionRows.push(...opts);

      const correctOpt = opts[item.correct_index] ?? opts[0];
      answerKeyRows.push({
        question_id: qId,
        correct_option_id: correctOpt.option_id,
        explanation: item.explanation.trim() || 'Reference answer key verified.',
      });

      if (examId) {
        const secName = (item.section_name || 'Section I').trim() || 'Section I';
        const secKey = secName.toLowerCase();
        let secId = sectionMap.get(secKey);
        if (!secId) {
          secId = crypto.randomUUID();
          sectionMap.set(secKey, secId);
          extraSectionRows.push({
            section_id: secId,
            exam_id: examId,
            section_name: secName,
            section_order: sectionMap.size,
          });
        }
        mapRows.push({
          exam_id: examId,
          question_id: qId,
          section_id: secId,
          question_number: existingMaxQNum + idx + 1,
          marks: item.marks,
          negative_marks: item.negative_marks,
        });
      }
    });

    const insertChunked = async <T extends object>(table: string, rows: T[], chunkSize = 200) => {
      for (let i = 0; i < rows.length; i += chunkSize) {
        const { error } = await client.from(table).insert(rows.slice(i, i + chunkSize) as never[]);
        if (error) throw new Error(`${table} batch insert failed: ${error.message}`);
      }
    };

    if (extraSectionRows.length > 0) {
      await insertChunked('exam_sections', extraSectionRows);
    }
    await insertChunked('questions', questionRows);
    await insertChunked('question_options', optionRows);
    await insertChunked('question_answer_key', answerKeyRows);
    if (mapRows.length > 0) {
      await insertChunked('exam_question_map', mapRows);
    }

    let examCatalog: ExamCatalogItem | null = null;
    if (examId) {
      const { data: allMarksRows } = await client
        .from('exam_question_map')
        .select('marks')
        .eq('exam_id', examId);
      const totalMarks = Number(
        ((allMarksRows ?? []) as Array<{ marks: number }>)
          .reduce((sum, r) => sum + Number(r.marks), 0)
          .toFixed(2)
      );
      await client.from('exams').update({ total_marks: totalMarks }).eq('exam_id', examId);
      const { data: examRow } = await client.from('exams').select('*').eq('exam_id', examId).single();
      if (examRow) {
        const [item] = await this.buildExamCatalogItems([examRow as Exam]);
        examCatalog = item;
      }
    }

    invalidateCatalogCaches(examId ?? undefined);
    return {
      exam: examCatalog,
      created_question_ids: createdIds,
      imported_count: createdIds.length,
    };
  }

  public async warmHotCaches(): Promise<void> {
    if (!isSupabaseConfigured()) return;
    try {
      const [publishedExams] = await Promise.all([
        this.listExams(false),
        this.listExams(true),
        this.listCategories(),
        this.listPracticeTopics(),
        this.getAllExamAttemptCounts(),
        this.getExamSummaryMap(),
        this.listActiveQuestionStubs(),
        this.getAdminQuestionSummaryRows(),
        this.getAllExamMappedQuestionIdsMap(),
        this.listAllProfilesAndAttempts(),
      ]);
      // Pre-warm the top 3 published exam papers + answer keys so CBT start/submit is near-instant
      const topExams = publishedExams.slice(0, 3);
      await Promise.all(
        topExams.map(async (exam) => {
          const paper = await this.getCachedExamPaper(exam.exam_id);
          await this.getCachedExamAnswerKeys(
            exam.exam_id,
            paper.questions.map((q) => q.question_id)
          );
        })
      );
    } catch {
      // Non-fatal background cache warm-up
    }
  }

  public async getUserAppSubscriptions(userId: string): Promise<{
    entitlements: unknown[];
    orders: unknown[];
    redemptions: unknown[];
  } | null> {
    if (!isSupabaseConfigured() || !userId) return null;
    try {
      const admin = getAdminClient();
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error || !data?.user) return null;
      const appMeta = (data.user.app_metadata ?? {}) as Record<string, unknown>;
      const raw = appMeta.tpe_subscriptions as
        | { entitlements?: unknown[]; orders?: unknown[]; redemptions?: unknown[] }
        | undefined;
      if (!raw || typeof raw !== 'object') return null;
      return {
        entitlements: Array.isArray(raw.entitlements) ? raw.entitlements : [],
        orders: Array.isArray(raw.orders) ? raw.orders : [],
        redemptions: Array.isArray(raw.redemptions) ? raw.redemptions : [],
      };
    } catch {
      return null;
    }
  }

  public async saveUserAppSubscriptions(
    userId: string,
    payload: {
      entitlements: unknown[];
      orders: unknown[];
      redemptions: unknown[];
    }
  ): Promise<void> {
    if (!isSupabaseConfigured() || !userId) return;
    try {
      const admin = getAdminClient();
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error || !data?.user) return;
      const existingAppMeta = (data.user.app_metadata ?? {}) as Record<string, unknown>;
      await admin.auth.admin.updateUserById(userId, {
        app_metadata: {
          ...existingAppMeta,
          tpe_subscriptions: payload,
        },
      });
    } catch {
      // Non-fatal fallback; local store remains available
    }
  }

  public async listAllUsersAppSubscriptions(): Promise<
    Array<{
      user_id: string;
      email: string;
      full_name: string;
      entitlements: unknown[];
      orders: unknown[];
      redemptions: unknown[];
    }>
  > {
    if (!isSupabaseConfigured()) return [];
    const results: Array<{
      user_id: string;
      email: string;
      full_name: string;
      entitlements: unknown[];
      orders: unknown[];
      redemptions: unknown[];
    }> = [];
    try {
      const admin = getAdminClient();
      for (let page = 1; page <= 5; page += 1) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
        if (error || !data?.users?.length) break;
        for (const u of data.users) {
          const appMeta = (u.app_metadata ?? {}) as Record<string, unknown>;
          const raw = appMeta.tpe_subscriptions as
            | { entitlements?: unknown[]; orders?: unknown[]; redemptions?: unknown[] }
            | undefined;
          if (!raw || typeof raw !== 'object') continue;
          const userMeta = (u.user_metadata ?? {}) as Record<string, unknown>;
          results.push({
            user_id: u.id,
            email: u.email ?? '',
            full_name:
              typeof userMeta.full_name === 'string' && userMeta.full_name.trim()
                ? userMeta.full_name.trim()
                : (u.email?.split('@')[0] ?? 'Student'),
            entitlements: Array.isArray(raw.entitlements) ? raw.entitlements : [],
            orders: Array.isArray(raw.orders) ? raw.orders : [],
            redemptions: Array.isArray(raw.redemptions) ? raw.redemptions : [],
          });
        }
        if (data.users.length < 1000) break;
      }
    } catch {
      // Non-fatal fallback
    }
    return results;
  }

  public async loadGlobalConfigBlob<T>(
    key:
      | 'admin-phase3-config.json'
      | 'premium-global-config.json'
      | 'daily-challenge-state.json'
      | 'referral-coins-state.json'
      | 'question-feedback-state.json'
  ): Promise<T | null> {
    if (!isSupabaseConfigured()) return null;
    try {
      const admin = getAdminClient();
      const { data, error } = await admin.storage.from('tpe-platform-config').download(key);
      if (error || !data) return null;
      const text = await data.text();
      if (!text.trim()) return null;
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  }

  public async saveGlobalConfigBlob(
    key:
      | 'admin-phase3-config.json'
      | 'premium-global-config.json'
      | 'daily-challenge-state.json'
      | 'referral-coins-state.json'
      | 'question-feedback-state.json',
    payload: unknown
  ): Promise<void> {
    if (!isSupabaseConfigured()) return;
    try {
      const admin = getAdminClient();
      const bucket = 'tpe-platform-config';
      const jsonBuffer = Buffer.from(JSON.stringify(payload), 'utf8');
      const firstTry = await admin.storage.from(bucket).upload(key, jsonBuffer, {
        contentType: 'application/json',
        upsert: true,
      });
      if (firstTry.error) {
        // Auto-create private bucket on first write if missing
        await admin.storage
          .createBucket(bucket, {
            public: false,
            allowedMimeTypes: ['application/json'],
          })
          .catch(() => {});
        await admin.storage.from(bucket).upload(key, jsonBuffer, {
          contentType: 'application/json',
          upsert: true,
        });
      }
    } catch {
      // Non-fatal fallback; local file remains persisted
    }
  }

  // ---- Referral System Relational SQL Table Integration (Migration 004) ----

  public async getReferralTablesStatus(): Promise<{
    ready: boolean;
    tables: Array<{ table: string; exists: boolean; row_count: number | null }>;
  }> {
    const names = [
      'referral_settings',
      'referral_wallets',
      'referral_attributions',
      'referral_coin_ledger',
    ];
    if (!isSupabaseConfigured()) {
      return {
        ready: false,
        tables: names.map((table) => ({ table, exists: false, row_count: null })),
      };
    }
    const admin = getAdminClient();
    const results = await Promise.all(
      names.map(async (table) => {
        try {
          const { count, error } = await admin
            .from(table)
            .select('*', { count: 'exact', head: true });
          if (error) return { table, exists: false, row_count: null };
          return { table, exists: true, row_count: count ?? 0 };
        } catch {
          return { table, exists: false, row_count: null };
        }
      })
    );
    return {
      ready: results.every((r) => r.exists),
      tables: results,
    };
  }

  public async loadReferralTablesSnapshot(): Promise<{
    tablesReady: boolean;
    settings: Record<string, unknown> | null;
    wallets: Array<Record<string, unknown>>;
    attributions: Array<Record<string, unknown>>;
    ledger: Array<Record<string, unknown>>;
  }> {
    if (!isSupabaseConfigured()) {
      return { tablesReady: false, settings: null, wallets: [], attributions: [], ledger: [] };
    }
    try {
      const admin = getAdminClient();
      const [settingsRes, walletsRes, attrsRes, ledgerRes] = await Promise.all([
        admin.from('referral_settings').select('*').eq('setting_id', 'global').maybeSingle(),
        admin.from('referral_wallets').select('*').limit(5000),
        admin
          .from('referral_attributions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(5000),
        admin
          .from('referral_coin_ledger')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(5000),
      ]);

      if (settingsRes.error || walletsRes.error || attrsRes.error || ledgerRes.error) {
        return { tablesReady: false, settings: null, wallets: [], attributions: [], ledger: [] };
      }

      return {
        tablesReady: true,
        settings: (settingsRes.data as Record<string, unknown> | null) ?? null,
        wallets: (walletsRes.data as Array<Record<string, unknown>> | null) ?? [],
        attributions: (attrsRes.data as Array<Record<string, unknown>> | null) ?? [],
        ledger: (ledgerRes.data as Array<Record<string, unknown>> | null) ?? [],
      };
    } catch {
      return { tablesReady: false, settings: null, wallets: [], attributions: [], ledger: [] };
    }
  }

  public async syncReferralTablesSnapshot(input: {
    config: {
      is_enabled: boolean;
      coin_value_inr: number;
      signup_reward_coins: number;
      welcome_bonus_coins: number;
      up_tgt_purchase_bonus_coins: number;
      all_exam_purchase_bonus_coins: number;
      single_test_purchase_bonus_coins: number;
      max_signup_coins_cap: number;
      allow_partial_coin_discount: boolean;
      updated_at: string;
    };
    wallets: Array<{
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
    }>;
    attributions: Array<{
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
    }>;
    ledger: Array<{
      tx_id: string;
      user_id: string;
      user_email: string;
      type: string;
      delta: number;
      balance_after: number;
      description: string;
      reference_id: string | null;
      created_at: string;
    }>;
  }): Promise<boolean> {
    if (!isSupabaseConfigured()) return false;
    try {
      const admin = getAdminClient();
      const { error: settingsErr } = await admin.from('referral_settings').upsert(
        {
          setting_id: 'global',
          is_enabled: input.config.is_enabled,
          coin_value_inr: 1,
          signup_reward_coins: input.config.signup_reward_coins,
          welcome_bonus_coins: input.config.welcome_bonus_coins,
          up_tgt_purchase_bonus_coins: input.config.up_tgt_purchase_bonus_coins,
          all_exam_purchase_bonus_coins: input.config.all_exam_purchase_bonus_coins,
          single_test_purchase_bonus_coins: input.config.single_test_purchase_bonus_coins,
          max_signup_coins_cap: input.config.max_signup_coins_cap,
          allow_partial_coin_discount: input.config.allow_partial_coin_discount,
          updated_at: input.config.updated_at,
        },
        { onConflict: 'setting_id' }
      );
      if (settingsErr) return false;

      const upsertInChunks = async <T extends object>(
        table: string,
        rows: T[],
        onConflict: string
      ) => {
        for (let i = 0; i < rows.length; i += 200) {
          const chunk = rows.slice(i, i + 200);
          if (chunk.length === 0) continue;
          const { error } = await admin.from(table).upsert(chunk as never[], { onConflict });
          if (error) throw error;
        }
      };

      if (input.wallets.length > 0) {
        await upsertInChunks('referral_wallets', input.wallets, 'user_id');
      }
      if (input.attributions.length > 0) {
        await upsertInChunks('referral_attributions', input.attributions, 'referral_id');
      }
      if (input.ledger.length > 0) {
        const ledgerRows = input.ledger.slice(0, 1000).map((tx) => ({
          tx_id: tx.tx_id,
          user_id: tx.user_id,
          user_email: tx.user_email,
          tx_type: tx.type,
          delta: tx.delta,
          balance_after: tx.balance_after,
          description: tx.description,
          reference_id: tx.reference_id,
          created_at: tx.created_at,
        }));
        await upsertInChunks('referral_coin_ledger', ledgerRows, 'tx_id');
      }
      return true;
    } catch {
      return false;
    }
  }

  // ---- Student Question Answer Feedback SQL Integration (Migration 005) ----

  public async lookupAdminQuestionById(questionId: string): Promise<AdminQuestionRecord | null> {
    if (!isSupabaseConfigured() || !questionId.trim()) return null;
    try {
      const client = getAdminClient();
      const { data: qRow, error } = await client
        .from('questions')
        .select('*')
        .eq('question_id', questionId.trim())
        .maybeSingle();
      if (error || !qRow) return null;
      const [hydrated] = await this.hydrateQuestionsByIds([qRow as Question]);
      return hydrated ?? null;
    } catch {
      return null;
    }
  }

  public async getQuestionFeedbackTableStatus(): Promise<{
    ready: boolean;
    row_count: number | null;
  }> {
    if (!isSupabaseConfigured()) {
      return { ready: false, row_count: null };
    }
    try {
      const admin = getAdminClient();
      const { count, error } = await admin
        .from('question_feedback')
        .select('*', { count: 'exact', head: true });
      if (error) return { ready: false, row_count: null };
      return { ready: true, row_count: count ?? 0 };
    } catch {
      return { ready: false, row_count: null };
    }
  }

  public async loadQuestionFeedbackRows(): Promise<{
    tableReady: boolean;
    rows: Array<Record<string, unknown>>;
  }> {
    if (!isSupabaseConfigured()) {
      return { tableReady: false, rows: [] };
    }
    try {
      const admin = getAdminClient();
      const { data, error } = await admin
        .from('question_feedback')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(5000);
      if (error) {
        return { tableReady: false, rows: [] };
      }
      return {
        tableReady: true,
        rows: (data as Array<Record<string, unknown>> | null) ?? [],
      };
    } catch {
      return { tableReady: false, rows: [] };
    }
  }

  public async upsertQuestionFeedbackRow(row: Record<string, unknown>): Promise<boolean> {
    if (!isSupabaseConfigured()) return false;
    try {
      const admin = getAdminClient();
      const { error } = await admin
        .from('question_feedback')
        .upsert(row, { onConflict: 'feedback_id' });
      return !error;
    } catch {
      return false;
    }
  }

  public async syncQuestionFeedbackSnapshot(
    rows: Array<Record<string, unknown>>
  ): Promise<boolean> {
    if (!isSupabaseConfigured()) return false;
    try {
      const admin = getAdminClient();
      const probe = await admin
        .from('question_feedback')
        .select('*', { count: 'exact', head: true });
      if (probe.error) return false;
      for (let i = 0; i < rows.length; i += 200) {
        const chunk = rows.slice(i, i + 200);
        if (chunk.length === 0) continue;
        const { error } = await admin
          .from('question_feedback')
          .upsert(chunk, { onConflict: 'feedback_id' });
        if (error) return false;
      }
      return true;
    } catch {
      return false;
    }
  }
}

export const supabaseStore = new SupabaseCbtStore();
