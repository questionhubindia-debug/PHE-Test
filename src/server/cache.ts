import crypto from 'node:crypto';
import type { Profile } from '../types/database.ts';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  staleUntil: number;
}

const dataCache = new Map<string, CacheEntry<unknown>>();
const inFlightLoads = new Map<string, Promise<unknown>>();

const tokenProfileCache = new Map<string, { profile: Profile; expiresAt: number }>();
const MAX_TOKEN_CACHE_ENTRIES = 500;
const MAX_DATA_CACHE_ENTRIES = 500;

export async function getOrSetCached<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  staleWindowMs = ttlMs * 4
): Promise<T> {
  const now = Date.now();
  const existing = dataCache.get(key);
  if (existing && existing.expiresAt > now) {
    return existing.value as T;
  }

  // Serve warm data immediately while refreshing quietly in the background
  if (existing && existing.staleUntil > now) {
    if (!inFlightLoads.has(key)) {
      const bgWork = loader()
        .then((value) => {
          const ts = Date.now();
          dataCache.set(key, {
            value,
            expiresAt: ts + ttlMs,
            staleUntil: ts + ttlMs + staleWindowMs,
          });
          return value;
        })
        .catch(() => existing.value)
        .finally(() => {
          inFlightLoads.delete(key);
        });
      inFlightLoads.set(key, bgWork);
    }
    return existing.value as T;
  }

  const pending = inFlightLoads.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const work = (async () => {
    try {
      const value = await loader();
      if (dataCache.size >= MAX_DATA_CACHE_ENTRIES) {
        const firstKey = dataCache.keys().next().value;
        if (firstKey !== undefined) dataCache.delete(firstKey);
      }
      const ts = Date.now();
      dataCache.set(key, {
        value,
        expiresAt: ts + ttlMs,
        staleUntil: ts + ttlMs + staleWindowMs,
      });
      return value;
    } finally {
      inFlightLoads.delete(key);
    }
  })();

  inFlightLoads.set(key, work);
  return work;
}

export function getCachedValue<T>(key: string): T | null {
  const entry = dataCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    dataCache.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setCachedValue<T>(key: string, value: T, ttlMs: number): void {
  if (dataCache.size >= MAX_DATA_CACHE_ENTRIES) {
    const firstKey = dataCache.keys().next().value;
    if (firstKey !== undefined) dataCache.delete(firstKey);
  }
  const ts = Date.now();
  dataCache.set(key, { value, expiresAt: ts + ttlMs, staleUntil: ts + ttlMs * 5 });
}

export function invalidateCacheKey(key: string): void {
  dataCache.delete(key);
}

export function invalidateCachePrefix(prefix: string): void {
  for (const key of dataCache.keys()) {
    if (key.startsWith(prefix)) {
      dataCache.delete(key);
    }
  }
}

export function invalidateCatalogCaches(examId?: string): void {
  invalidateCachePrefix('catalog:');
  invalidateCachePrefix('student:');
  invalidateCachePrefix('attempt_review:');
  invalidateCachePrefix('admin:questions');
  invalidateCachePrefix('admin:question_summary');
  invalidateCachePrefix('admin:exams');
  invalidateCachePrefix('admin:exam_mapped_qids');
  invalidateCachePrefix('admin:dashboard');
  invalidateCachePrefix('admin:analytics');
  if (examId) {
    invalidateCacheKey(`exam_paper:${examId}`);
    invalidateCacheKey(`exam_keys:${examId}`);
  } else {
    invalidateCachePrefix('exam_paper:');
    invalidateCachePrefix('exam_keys:');
  }
}

export function invalidateAttemptCaches(userId?: string, examId?: string, attemptId?: string): void {
  invalidateCacheKey('catalog:all_exam_attempt_counts');
  invalidateCacheKey('admin:profiles_attempts');
  invalidateCachePrefix('admin:dashboard');
  invalidateCachePrefix('admin:analytics');
  if (userId) {
    invalidateCacheKey(`user_attempts:${userId}`);
  }
  if (examId) {
    invalidateCacheKey(`exam_attempt_count:${examId}`);
  }
  if (attemptId) {
    invalidateCacheKey(`attempt_header:${attemptId}`);
    invalidateCacheKey(`attempt_review:${attemptId}`);
  }
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function getCachedTokenProfile(token: string): Profile | null {
  const key = hashToken(token);
  const entry = tokenProfileCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    tokenProfileCache.delete(key);
    return null;
  }
  return entry.profile;
}

export function setCachedTokenProfile(token: string, profile: Profile, ttlMs = 60_000): void {
  if (tokenProfileCache.size >= MAX_TOKEN_CACHE_ENTRIES) {
    const firstKey = tokenProfileCache.keys().next().value;
    if (firstKey !== undefined) tokenProfileCache.delete(firstKey);
  }
  tokenProfileCache.set(hashToken(token), {
    profile,
    expiresAt: Date.now() + ttlMs,
  });
}

export function invalidateUserAuthCaches(userId: string): void {
  invalidateCacheKey(`profile:${userId}`);
  for (const [key, entry] of tokenProfileCache.entries()) {
    if (entry.profile.user_id === userId) {
      tokenProfileCache.delete(key);
    }
  }
}
