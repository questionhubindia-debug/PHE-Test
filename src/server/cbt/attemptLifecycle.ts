import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AttemptLifecycleState, CbtLifecycleStatus, ExamAttempt } from '../../types/database.ts';

interface StoredAttemptLifecycle {
  attempt_id: string;
  deadline_at: string;
  paused_at: string | null;
  total_paused_ms: number;
  pause_count: number;
  max_pauses: number;
  max_pause_seconds: number;
  visited_question_ids: string[];
  question_time_seconds: Record<string, number>;
  last_question_id: string | null;
  language: string;
  expired: boolean;
  updated_at: string;
}

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'kinesis-data')
  : path.resolve(process.cwd(), 'data');
const LIFECYCLE_PATH = path.resolve(DATA_DIR, 'cbt-lifecycle.json');

if (!LIFECYCLE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid CBT lifecycle file path resolution');
}

const DEFAULT_MAX_PAUSES = 3;
const DEFAULT_MAX_PAUSE_SECONDS = 600; // 10 minutes max per pause window

class AttemptLifecycleStore {
  private records: Record<string, StoredAttemptLifecycle> = {};

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(LIFECYCLE_PATH)) {
        const raw = fs.readFileSync(LIFECYCLE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Record<string, StoredAttemptLifecycle>;
        if (parsed && typeof parsed === 'object') {
          this.records = parsed;
        }
      }
    } catch {
      this.records = {};
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tempPath = `${LIFECYCLE_PATH}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(this.records, null, 2), 'utf8');
      fs.renameSync(tempPath, LIFECYCLE_PATH);
    } catch {
      // Non-fatal in read-only sandboxes
    }
  }

  public ensureRecord(
    attempt: ExamAttempt,
    durationMinutes: number,
    firstQuestionId: string | null,
    defaultLanguage = 'English'
  ): StoredAttemptLifecycle {
    const existing = this.records[attempt.attempt_id];
    if (existing) {
      if (firstQuestionId && existing.visited_question_ids.length === 0) {
        existing.visited_question_ids.push(firstQuestionId);
        existing.last_question_id = existing.last_question_id ?? firstQuestionId;
        this.persist();
      }
      return existing;
    }

    const startedMs = Date.parse(attempt.started_at);
    const safeStartMs = Number.isNaN(startedMs) ? Date.now() : startedMs;
    const durationMs = Math.max(1, durationMinutes) * 60_000;
    const deadlineIso = new Date(safeStartMs + durationMs).toISOString();

    const record: StoredAttemptLifecycle = {
      attempt_id: attempt.attempt_id,
      deadline_at: deadlineIso,
      paused_at: null,
      total_paused_ms: 0,
      pause_count: 0,
      max_pauses: DEFAULT_MAX_PAUSES,
      max_pause_seconds: DEFAULT_MAX_PAUSE_SECONDS,
      visited_question_ids: firstQuestionId ? [firstQuestionId] : [],
      question_time_seconds: {},
      last_question_id: firstQuestionId,
      language: defaultLanguage || 'English',
      expired: false,
      updated_at: new Date().toISOString(),
    };

    this.records[attempt.attempt_id] = record;
    this.persist();
    return record;
  }

  public evaluateState(
    attempt: ExamAttempt,
    durationMinutes: number,
    firstQuestionId: string | null,
    pauseAllowed: boolean,
    defaultLanguage = 'English',
    nowMs = Date.now()
  ): { lifecycle: AttemptLifecycleState; shouldAutoExpire: boolean } {
    const rec = this.ensureRecord(attempt, durationMinutes, firstQuestionId, defaultLanguage);
    const deadlineMs = Date.parse(rec.deadline_at);

    if (attempt.status === 'submitted') {
      const status: CbtLifecycleStatus = rec.expired ? 'expired' : 'submitted';
      return {
        shouldAutoExpire: false,
        lifecycle: {
          deadline_at: rec.deadline_at,
          status,
          pause_allowed: pauseAllowed,
          paused_at: null,
          remaining_seconds: 0,
          pause_count: rec.pause_count,
          max_pauses: rec.max_pauses,
          max_pause_seconds: rec.max_pause_seconds,
          visited_question_ids: [...rec.visited_question_ids],
          question_time_seconds: { ...rec.question_time_seconds },
          last_question_id: rec.last_question_id,
          language: rec.language,
        },
      };
    }

    if (rec.paused_at) {
      const pausedAtMs = Date.parse(rec.paused_at);
      const elapsedPauseMs = Number.isNaN(pausedAtMs) ? 0 : Math.max(0, nowMs - pausedAtMs);
      // If pause itself exceeded max_pause_seconds, remaining time starts draining past the cap
      const excessPauseMs = Math.max(0, elapsedPauseMs - rec.max_pause_seconds * 1000);
      const effectiveRemainingMs = Math.max(0, deadlineMs - pausedAtMs - excessPauseMs);
      const remainingSeconds = Math.max(0, Math.ceil(effectiveRemainingMs / 1000));

      return {
        shouldAutoExpire: remainingSeconds <= 0,
        lifecycle: {
          deadline_at: rec.deadline_at,
          status: remainingSeconds <= 0 ? 'expired' : 'paused',
          pause_allowed: pauseAllowed,
          paused_at: rec.paused_at,
          remaining_seconds: remainingSeconds,
          pause_count: rec.pause_count,
          max_pauses: rec.max_pauses,
          max_pause_seconds: rec.max_pause_seconds,
          visited_question_ids: [...rec.visited_question_ids],
          question_time_seconds: { ...rec.question_time_seconds },
          last_question_id: rec.last_question_id,
          language: rec.language,
        },
      };
    }

    const remainingMs = Math.max(0, deadlineMs - nowMs);
    const remainingSeconds = Math.ceil(remainingMs / 1000);
    const shouldAutoExpire = remainingMs <= 0;

    return {
      shouldAutoExpire,
      lifecycle: {
        deadline_at: rec.deadline_at,
        status: shouldAutoExpire ? 'expired' : 'in_progress',
        pause_allowed: pauseAllowed,
        paused_at: null,
        remaining_seconds: remainingSeconds,
        pause_count: rec.pause_count,
        max_pauses: rec.max_pauses,
        max_pause_seconds: rec.max_pause_seconds,
        visited_question_ids: [...rec.visited_question_ids],
        question_time_seconds: { ...rec.question_time_seconds },
        last_question_id: rec.last_question_id,
        language: rec.language,
      },
    };
  }

  public recordVisitAndTime(
    attempt: ExamAttempt,
    durationMinutes: number,
    pauseAllowed: boolean,
    input: {
      question_id: string;
      previous_question_id?: string | null;
      time_spent_delta_sec?: number;
      language?: string;
    }
  ): AttemptLifecycleState {
    const rec = this.ensureRecord(attempt, durationMinutes, input.question_id);
    if (input.question_id && !rec.visited_question_ids.includes(input.question_id)) {
      rec.visited_question_ids.push(input.question_id);
    }
    if (input.question_id) {
      rec.last_question_id = input.question_id;
    }
    const delta =
      typeof input.time_spent_delta_sec === 'number' && Number.isFinite(input.time_spent_delta_sec)
        ? Math.max(0, Math.min(300, Math.round(input.time_spent_delta_sec)))
        : 0;
    const targetTimeQid = input.previous_question_id || input.question_id;
    if (delta > 0 && targetTimeQid) {
      rec.question_time_seconds[targetTimeQid] = (rec.question_time_seconds[targetTimeQid] ?? 0) + delta;
    }
    if (typeof input.language === 'string' && input.language.trim().length >= 2 && input.language.trim().length <= 32) {
      rec.language = input.language.trim();
    }
    rec.updated_at = new Date().toISOString();
    this.persist();

    return this.evaluateState(attempt, durationMinutes, input.question_id, pauseAllowed, rec.language).lifecycle;
  }

  public pauseAttempt(
    attempt: ExamAttempt,
    durationMinutes: number,
    firstQuestionId: string | null,
    pauseAllowed: boolean,
    nowMs = Date.now()
  ): AttemptLifecycleState {
    if (!pauseAllowed) {
      throw new Error('Pause is disabled by exam policy for this test.');
    }
    if (attempt.status === 'submitted') {
      throw new Error('Cannot pause an attempt that has already been submitted.');
    }
    const rec = this.ensureRecord(attempt, durationMinutes, firstQuestionId);
    const evaluated = this.evaluateState(attempt, durationMinutes, firstQuestionId, pauseAllowed, rec.language, nowMs);
    if (evaluated.shouldAutoExpire) {
      throw new Error('Exam timer has expired.');
    }
    if (rec.paused_at) {
      return evaluated.lifecycle;
    }
    if (rec.pause_count >= rec.max_pauses) {
      throw new Error(`Maximum pause limit (${rec.max_pauses}) has been reached for this attempt.`);
    }

    rec.paused_at = new Date(nowMs).toISOString();
    rec.pause_count += 1;
    rec.updated_at = rec.paused_at;
    this.persist();

    return this.evaluateState(attempt, durationMinutes, firstQuestionId, pauseAllowed, rec.language, nowMs).lifecycle;
  }

  public resumeAttempt(
    attempt: ExamAttempt,
    durationMinutes: number,
    firstQuestionId: string | null,
    pauseAllowed: boolean,
    nowMs = Date.now()
  ): AttemptLifecycleState {
    if (attempt.status === 'submitted') {
      throw new Error('Cannot resume a submitted attempt.');
    }
    const rec = this.ensureRecord(attempt, durationMinutes, firstQuestionId);
    if (!rec.paused_at) {
      return this.evaluateState(attempt, durationMinutes, firstQuestionId, pauseAllowed, rec.language, nowMs).lifecycle;
    }

    const pausedAtMs = Date.parse(rec.paused_at);
    const rawPauseMs = Number.isNaN(pausedAtMs) ? 0 : Math.max(0, nowMs - pausedAtMs);
    // Bounded pause extension: student only gets deadline shifted up to max_pause_seconds
    const creditedPauseMs = Math.min(rawPauseMs, rec.max_pause_seconds * 1000);
    const prevDeadlineMs = Date.parse(rec.deadline_at);
    const newDeadlineMs = (Number.isNaN(prevDeadlineMs) ? nowMs : prevDeadlineMs) + creditedPauseMs;

    rec.deadline_at = new Date(newDeadlineMs).toISOString();
    rec.total_paused_ms += creditedPauseMs;
    rec.paused_at = null;
    rec.updated_at = new Date(nowMs).toISOString();
    this.persist();

    return this.evaluateState(attempt, durationMinutes, firstQuestionId, pauseAllowed, rec.language, nowMs).lifecycle;
  }

  public markFinalized(attemptId: string, expired = false): void {
    const rec = this.records[attemptId];
    if (rec) {
      rec.paused_at = null;
      rec.expired = Boolean(expired);
      rec.updated_at = new Date().toISOString();
      this.persist();
    }
  }
}

export const attemptLifecycleStore = new AttemptLifecycleStore();
