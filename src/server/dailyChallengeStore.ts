import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AdminQuestionRecord, Profile, Question } from '../types/database.ts';
import type {
  DailyChallengeQuestionItem,
  DailyChallengeResultSummary,
  DailyChallengeReviewItem,
  WeeklyLeaderboardEntry,
} from '../types/student.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

export const FREE_DAILY_QUOTA = 10;
export const PAID_DAILY_QUOTA = 20;
export const POINTS_PER_CORRECT = 10;
export const STREAK_BONUS_PER_DAY = 5;
export const MAX_STREAK_BONUS = 25;

export interface StoredDailySubmission {
  submission_id: string;
  user_id: string;
  display_name: string;
  tier: 'paid' | 'free';
  date_ist: string; // YYYY-MM-DD in IST
  week_key: string; // YYYY-Www (Monday-Sunday IST)
  quota_used: number;
  total_questions: number;
  attempted_count: number;
  correct_count: number;
  incorrect_count: number;
  skipped_count: number;
  accuracy_pct: number;
  points_earned: number;
  streak_bonus: number;
  total_points_awarded: number;
  time_taken_seconds: number;
  answers: Record<string, string>;
  submitted_at: string;
}

interface DailyChallengePersistedState {
  submissions: StoredDailySubmission[];
}

const DATA_DIR = path.join(os.tmpdir(), 'tpe-runtime-data');
const DAILY_CHALLENGE_FILE = path.resolve(DATA_DIR, 'daily-challenge.json');

if (!DAILY_CHALLENGE_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid daily challenge store path');
}

const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+5:30

function getIstParts(nowMs = Date.now()): {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  dateIst: string;
  istDateObj: Date;
} {
  const ist = new Date(nowMs + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const day = ist.getUTCDate();
  const dayOfWeek = ist.getUTCDay();
  const dateIst = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, dayOfWeek, dateIst, istDateObj: ist };
}

function formatShortIstDate(dateUtc: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${dateUtc.getUTCDate()} ${months[dateUtc.getUTCMonth()]}`;
}

function formatFullIstDate(dateUtc: Date): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[dateUtc.getUTCDay()]}, ${dateUtc.getUTCDate()} ${months[dateUtc.getUTCMonth()]} ${dateUtc.getUTCFullYear()}`;
}

export function getIstDateAndWeekInfo(nowMs = Date.now()): {
  date_ist: string;
  date_label: string;
  week_key: string;
  week_label: string;
  week_start_ist: string;
  week_end_ist: string;
  resets_in_label: string;
} {
  const { year, month, day, dayOfWeek, dateIst, istDateObj } = getIstParts(nowMs);
  const daysSinceMonday = (dayOfWeek + 6) % 7;

  const mondayUtc = new Date(Date.UTC(year, month - 1, day - daysSinceMonday));
  const sundayUtc = new Date(Date.UTC(year, month - 1, day - daysSinceMonday + 6));
  const nextMondayUtc = new Date(Date.UTC(year, month - 1, day - daysSinceMonday + 7));

  // ISO week number calculated on IST Monday
  const thursdayUtc = new Date(Date.UTC(mondayUtc.getUTCFullYear(), mondayUtc.getUTCMonth(), mondayUtc.getUTCDate() + 3));
  const firstJan = new Date(Date.UTC(thursdayUtc.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((thursdayUtc.getTime() - firstJan.getTime()) / 86_400_000 + 1) / 7);
  const weekKey = `${thursdayUtc.getUTCFullYear()}-W${String(weekNum).padStart(2, '0')}`;

  const weekStartStr = `${mondayUtc.getUTCFullYear()}-${String(mondayUtc.getUTCMonth() + 1).padStart(2, '0')}-${String(mondayUtc.getUTCDate()).padStart(2, '0')}`;
  const weekEndStr = `${sundayUtc.getUTCFullYear()}-${String(sundayUtc.getUTCMonth() + 1).padStart(2, '0')}-${String(sundayUtc.getUTCDate()).padStart(2, '0')}`;

  // Time remaining until next Monday 00:00 IST
  const nextMondayEpochMs = nextMondayUtc.getTime() - IST_OFFSET_MS;
  const remainingMs = Math.max(0, nextMondayEpochMs - nowMs);
  const remDays = Math.floor(remainingMs / 86_400_000);
  const remHours = Math.floor((remainingMs % 86_400_000) / 3_600_000);
  const resetsInLabel =
    remDays > 0 ? `Resets in ${remDays}d ${remHours}h (Mon 12 AM IST)` : `Resets in ${Math.max(1, remHours)}h (Mon 12 AM IST)`;

  return {
    date_ist: dateIst,
    date_label: formatFullIstDate(istDateObj),
    week_key: weekKey,
    week_label: `${formatShortIstDate(mondayUtc)} – ${formatShortIstDate(sundayUtc)}`,
    week_start_ist: weekStartStr,
    week_end_ist: weekEndStr,
    resets_in_label: resetsInLabel,
  };
}

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function createSeededRng(seedText: string): () => number {
  const digest = crypto.createHash('sha256').update(seedText).digest();
  let state = digest.readUInt32LE(0) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(items: T[], rng: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function sanitizeDisplayName(fullName: string | null | undefined): string {
  const cleaned = String(fullName || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
  if (!cleaned) return 'PE Aspirant';
  // Never leak an email address if someone registered with email as their name
  if (cleaned.includes('@')) {
    const local = cleaned.split('@')[0]?.replace(/[._-]+/g, ' ').trim();
    return local ? local.slice(0, 28) : 'PE Aspirant';
  }
  return cleaned;
}

export function getNameInitials(name: string): string {
  const parts = sanitizeDisplayName(name).split(' ').filter(Boolean);
  if (parts.length === 0) return 'PE';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function selectFromBalancedTopics<T extends { question_id: string; question_text?: string; topic?: string }>(
  dateIst: string,
  eligible: T[],
  count: number
): T[] {
  if (eligible.length === 0) return [];
  const sorted = eligible.slice().sort((a, b) => a.question_id.localeCompare(b.question_id));

  // Deduplicate by normalized question stem so the daily quiz never repeats identical MCQs
  const deduped: T[] = [];
  const seenStems = new Set<string>();
  for (const q of sorted) {
    const stem = String(q.question_text || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .slice(0, 120);
    if (!stem || seenStems.has(stem)) continue;
    seenStems.add(stem);
    deduped.push(q);
  }

  const rng = createSeededRng(`tpe-daily-challenge:${dateIst}:v1`);

  // Group by topic and round-robin across shuffled buckets for balanced Physical Education coverage
  const topicBuckets = new Map<string, T[]>();
  for (const q of deduped) {
    const topicKey = (q.topic || 'General Physical Education').trim().toLowerCase();
    const list = topicBuckets.get(topicKey);
    if (list) list.push(q);
    else topicBuckets.set(topicKey, [q]);
  }

  const bucketKeys = deterministicShuffle(Array.from(topicBuckets.keys()).sort(), rng);
  const shuffledBuckets = bucketKeys.map((k) => deterministicShuffle(topicBuckets.get(k)!, rng));

  const picked: T[] = [];
  let cursor = 0;
  while (picked.length < count && picked.length < deduped.length) {
    let addedInPass = false;
    for (const bucket of shuffledBuckets) {
      if (cursor < bucket.length) {
        picked.push(bucket[cursor]);
        addedInPass = true;
        if (picked.length >= count) break;
      }
    }
    if (!addedInPass) break;
    cursor += 1;
  }

  return picked;
}

export function pickDailyCandidateQuestions(
  dateIst: string,
  stubs: Question[],
  count = PAID_DAILY_QUOTA + 12
): Question[] {
  const eligible = stubs.filter(
    (q) => q.is_active !== false && q.question_text?.trim().length > 5
  );
  return selectFromBalancedTopics(dateIst, eligible, count);
}

export function pickDailyQuestionsForDate(
  dateIst: string,
  allQuestions: AdminQuestionRecord[],
  count = PAID_DAILY_QUOTA
): AdminQuestionRecord[] {
  const eligible = allQuestions.filter(
    (q) =>
      q.is_active !== false &&
      q.question_text?.trim().length > 5 &&
      Array.isArray(q.options) &&
      q.options.length >= 2 &&
      Boolean(q.answer_key?.correct_option_id) &&
      q.options.some((o) => o.option_id === q.answer_key.correct_option_id)
  );
  return selectFromBalancedTopics(dateIst, eligible, count);
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_RE = /[A-Za-z]/;

function splitBilingualField(raw: string | null | undefined): { en: string; hi?: string } {
  const text = String(raw || '').trim();
  if (!text) return { en: '' };
  if (!DEVANAGARI_RE.test(text)) return { en: text };
  if (!LATIN_RE.test(text)) return { en: text, hi: text };

  // Check newline-separated bilingual blocks first
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length >= 2) {
    const enLines: string[] = [];
    const hiLines: string[] = [];
    for (const line of lines) {
      if (DEVANAGARI_RE.test(line) && !LATIN_RE.test(line)) {
        hiLines.push(line);
      } else if (DEVANAGARI_RE.test(line) && line.includes(' / ')) {
        const parts = line.split(' / ');
        const enPart = parts.filter((p) => !DEVANAGARI_RE.test(p)).join(' / ').trim();
        const hiPart = parts.filter((p) => DEVANAGARI_RE.test(p)).join(' / ').trim();
        if (enPart) enLines.push(enPart);
        if (hiPart) hiLines.push(hiPart);
      } else if (DEVANAGARI_RE.test(line)) {
        hiLines.push(line);
      } else {
        enLines.push(line);
      }
    }
    if (enLines.length > 0 && hiLines.length > 0) {
      return { en: enLines.join('\n'), hi: hiLines.join('\n') };
    }
  }

  // Fallback for single-line "English / हिन्दी" options
  if (text.includes('/')) {
    const idx = text.indexOf('/');
    const left = text.slice(0, idx).trim();
    const right = text.slice(idx + 1).trim();
    if (left && right) {
      if (DEVANAGARI_RE.test(right) && !DEVANAGARI_RE.test(left)) {
        return { en: left, hi: right };
      }
      if (DEVANAGARI_RE.test(left) && !DEVANAGARI_RE.test(right)) {
        return { en: right, hi: left };
      }
    }
  }

  return { en: text };
}

function normalizeDifficulty(raw: string | undefined): 'easy' | 'medium' | 'hard' {
  const lower = String(raw || 'medium').toLowerCase();
  if (lower === 'easy') return 'easy';
  if (lower === 'hard') return 'hard';
  return 'medium';
}

export function stripQuestionForClient(
  q: AdminQuestionRecord,
  index: number
): DailyChallengeQuestionItem {
  const stem = splitBilingualField(q.question_text);
  return {
    question_id: q.question_id,
    question_number: index + 1,
    topic: q.topic || 'Physical Education',
    difficulty: normalizeDifficulty(q.difficulty),
    question_text: stem.en,
    question_text_hi: stem.hi,
    options: [...q.options]
      .sort((a, b) => a.option_order - b.option_order)
      .map((opt) => {
        const optText = splitBilingualField(opt.option_text);
        return {
          option_id: opt.option_id,
          option_text: optText.en,
          option_text_hi: optText.hi,
          option_order: opt.option_order,
        };
      }),
  };
}

class DailyChallengeStore {
  private state: DailyChallengePersistedState;
  private lastHydratedAt = 0;
  private inFlightHydration: Promise<void> | null = null;

  constructor() {
    this.state = this.load();
  }

  private load(): DailyChallengePersistedState {
    if (!isSupabaseConfigured()) {
      try {
        if (fs.existsSync(DAILY_CHALLENGE_FILE)) {
          const raw = fs.readFileSync(DAILY_CHALLENGE_FILE, 'utf8');
          const parsed = JSON.parse(raw) as Partial<DailyChallengePersistedState>;
          if (Array.isArray(parsed.submissions)) {
            return { submissions: parsed.submissions };
          }
        }
      } catch {
        // Ignore corrupt local file
      }
    }
    return { submissions: [] };
  }

  private save(): void {
    if (isSupabaseConfigured()) return;
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${DAILY_CHALLENGE_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
      fs.renameSync(tmp, DAILY_CHALLENGE_FILE);
    } catch {
      // Non-fatal in read-only runtimes
    }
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
        const remote = await supabaseStore.loadGlobalConfigBlob<DailyChallengePersistedState>(
          'daily-challenge-state.json'
        );
        if (remote && Array.isArray(remote.submissions)) {
          const byId = new Map<string, StoredDailySubmission>();
          for (const sub of this.state.submissions) {
            if (sub?.submission_id) byId.set(sub.submission_id, sub);
          }
          for (const sub of remote.submissions) {
            if (sub?.submission_id) byId.set(sub.submission_id, sub);
          }
          this.state.submissions = Array.from(byId.values())
            .sort((a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at))
            .slice(0, 2000);
          this.save();
        }
        this.lastHydratedAt = Date.now();
      } catch {
        // Non-fatal fallback
      }
    })().finally(() => {
      this.inFlightHydration = null;
    });
    this.inFlightHydration = work;
    if (force || this.lastHydratedAt === 0) {
      await work;
    }
  }

  private async flushRemote(): Promise<void> {
    if (!isSupabaseConfigured()) return;
    this.lastHydratedAt = Date.now();
    try {
      await supabaseStore.saveGlobalConfigBlob('daily-challenge-state.json', {
        submissions: this.state.submissions.slice(0, 2000),
      });
    } catch {
      // Non-fatal
    }
  }

  public getUserSubmissionForDate(userId: string, dateIst: string): StoredDailySubmission | null {
    return (
      this.state.submissions.find((s) => s.user_id === userId && s.date_ist === dateIst) ?? null
    );
  }

  public getUserStreakInfo(userId: string, todayIst: string): {
    current_streak: number;
    best_streak: number;
  } {
    const uniqueDates = Array.from(
      new Set(
        this.state.submissions
          .filter((s) => s.user_id === userId)
          .map((s) => s.date_ist)
      )
    ).sort();

    if (uniqueDates.length === 0) {
      return { current_streak: 0, best_streak: 0 };
    }

    const dateSet = new Set(uniqueDates);
    let current = 0;
    let cursor = dateSet.has(todayIst) ? todayIst : addDaysToDateKey(todayIst, -1);
    while (dateSet.has(cursor)) {
      current += 1;
      cursor = addDaysToDateKey(cursor, -1);
    }

    let best = 1;
    let run = 1;
    for (let i = 1; i < uniqueDates.length; i += 1) {
      if (addDaysToDateKey(uniqueDates[i - 1], 1) === uniqueDates[i]) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 1;
      }
    }

    return { current_streak: current, best_streak: Math.max(best, current) };
  }

  public gradeQuestions(input: {
    questions: AdminQuestionRecord[];
    answers: Record<string, string>;
    isPaidMember: boolean;
    dateIst: string;
    timeTakenSeconds: number;
    priorStreakIfNew: number;
    isOfficialRanked: boolean;
    submittedAt?: string;
    overrideStreak?: number;
  }): {
    review: DailyChallengeReviewItem[];
    attempted_count: number;
    correct_count: number;
    incorrect_count: number;
    skipped_count: number;
    accuracy_pct: number;
    points_earned: number;
    streak_bonus: number;
    total_points_awarded: number;
  } {
    let attempted = 0;
    let correct = 0;
    let incorrect = 0;

    const review: DailyChallengeReviewItem[] = input.questions.map((q, idx) => {
      const rawSel = input.answers[q.question_id];
      const validSel =
        typeof rawSel === 'string' && q.options.some((o) => o.option_id === rawSel)
          ? rawSel
          : null;
      const isCorrect = Boolean(validSel && validSel === q.answer_key.correct_option_id);

      if (validSel) {
        attempted += 1;
        if (isCorrect) correct += 1;
        else incorrect += 1;
      }

      const stem = splitBilingualField(q.question_text);
      const exp = splitBilingualField(
        q.answer_key.explanation || 'Refer to the official Physical Education syllabus concept.'
      );
      return {
        question_id: q.question_id,
        question_number: idx + 1,
        topic: q.topic || 'Physical Education',
        question_text: stem.en,
        question_text_hi: stem.hi,
        options: [...q.options]
          .sort((a, b) => a.option_order - b.option_order)
          .map((opt) => {
            const optText = splitBilingualField(opt.option_text);
            return {
              option_id: opt.option_id,
              option_text: optText.en,
              option_text_hi: optText.hi,
              option_order: opt.option_order,
            };
          }),
        selected_option_id: validSel,
        correct_option_id: q.answer_key.correct_option_id,
        is_correct: isCorrect,
        explanation: exp.en,
        explanation_hi: exp.hi,
      };
    });

    const total = input.questions.length;
    const skipped = Math.max(0, total - attempted);
    const accuracyPct = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
    const pointsEarned = correct * POINTS_PER_CORRECT;
    const effectiveStreak = input.overrideStreak ?? Math.max(1, input.priorStreakIfNew);
    const streakBonus =
      correct > 0 ? Math.min(MAX_STREAK_BONUS, effectiveStreak * STREAK_BONUS_PER_DAY) : 0;

    return {
      review,
      attempted_count: attempted,
      correct_count: correct,
      incorrect_count: incorrect,
      skipped_count: skipped,
      accuracy_pct: accuracyPct,
      points_earned: pointsEarned,
      streak_bonus: streakBonus,
      total_points_awarded: pointsEarned + streakBonus,
    };
  }

  public async recordOfficialSubmission(input: {
    user: Profile;
    isPaidMember: boolean;
    dateIst: string;
    weekKey: string;
    questions: AdminQuestionRecord[];
    answers: Record<string, string>;
    timeTakenSeconds: number;
  }): Promise<{
    alreadySubmitted: boolean;
    submission: StoredDailySubmission;
    review: DailyChallengeReviewItem[];
  }> {
    const existing = this.getUserSubmissionForDate(input.user.user_id, input.dateIst);
    if (existing) {
      const graded = this.gradeQuestions({
        questions: input.questions.slice(0, existing.quota_used),
        answers: existing.answers,
        isPaidMember: existing.tier === 'paid',
        dateIst: existing.date_ist,
        timeTakenSeconds: existing.time_taken_seconds,
        priorStreakIfNew: 1,
        isOfficialRanked: true,
        submittedAt: existing.submitted_at,
      });
      return { alreadySubmitted: true, submission: existing, review: graded.review };
    }

    const yesterday = addDaysToDateKey(input.dateIst, -1);
    const prevStreak = this.getUserStreakInfo(input.user.user_id, yesterday).current_streak;
    const nextStreak = prevStreak + 1;

    const graded = this.gradeQuestions({
      questions: input.questions,
      answers: input.answers,
      isPaidMember: input.isPaidMember,
      dateIst: input.dateIst,
      timeTakenSeconds: input.timeTakenSeconds,
      priorStreakIfNew: nextStreak,
      isOfficialRanked: true,
    });

    const sanitizedAnswers: Record<string, string> = {};
    for (const q of input.questions) {
      const sel = input.answers[q.question_id];
      if (typeof sel === 'string' && q.options.some((o) => o.option_id === sel)) {
        sanitizedAnswers[q.question_id] = sel;
      }
    }

    const submission: StoredDailySubmission = {
      submission_id: crypto.randomUUID(),
      user_id: input.user.user_id,
      display_name: sanitizeDisplayName(input.user.full_name),
      tier: input.isPaidMember ? 'paid' : 'free',
      date_ist: input.dateIst,
      week_key: input.weekKey,
      quota_used: input.questions.length,
      total_questions: input.questions.length,
      attempted_count: graded.attempted_count,
      correct_count: graded.correct_count,
      incorrect_count: graded.incorrect_count,
      skipped_count: graded.skipped_count,
      accuracy_pct: graded.accuracy_pct,
      points_earned: graded.points_earned,
      streak_bonus: graded.streak_bonus,
      total_points_awarded: graded.total_points_awarded,
      time_taken_seconds: Math.max(0, Math.min(7200, Math.round(input.timeTakenSeconds))),
      answers: sanitizedAnswers,
      submitted_at: new Date().toISOString(),
    };

    this.state.submissions.unshift(submission);
    if (this.state.submissions.length > 2000) {
      this.state.submissions = this.state.submissions.slice(0, 2000);
    }
    this.save();
    await this.flushRemote();

    return { alreadySubmitted: false, submission, review: graded.review };
  }

  public getWeeklyLeaderboard(
    weekKey: string,
    todayIst: string,
    currentUserId: string | null
  ): {
    entries: WeeklyLeaderboardEntry[];
    current_user_entry: WeeklyLeaderboardEntry | null;
    total_participants: number;
  } {
    const weekSubs = this.state.submissions.filter((s) => s.week_key === weekKey);
    const byUser = new Map<
      string,
      {
        user_id: string;
        display_name: string;
        tier: 'paid' | 'free';
        weekly_points: number;
        challenges_completed: number;
        correct_answers: number;
        total_answered: number;
        latest_submitted_at: number;
      }
    >();

    for (const sub of weekSubs) {
      const existing = byUser.get(sub.user_id);
      const subTs = Date.parse(sub.submitted_at) || 0;
      if (!existing) {
        byUser.set(sub.user_id, {
          user_id: sub.user_id,
          display_name: sanitizeDisplayName(sub.display_name),
          tier: sub.tier,
          weekly_points: sub.total_points_awarded,
          challenges_completed: 1,
          correct_answers: sub.correct_count,
          total_answered: sub.attempted_count,
          latest_submitted_at: subTs,
        });
      } else {
        existing.weekly_points += sub.total_points_awarded;
        existing.challenges_completed += 1;
        existing.correct_answers += sub.correct_count;
        existing.total_answered += sub.attempted_count;
        if (sub.tier === 'paid') existing.tier = 'paid';
        if (subTs > existing.latest_submitted_at) {
          existing.latest_submitted_at = subTs;
          existing.display_name = sanitizeDisplayName(sub.display_name);
        }
      }
    }

    const sorted = Array.from(byUser.values()).sort((a, b) => {
      if (b.weekly_points !== a.weekly_points) return b.weekly_points - a.weekly_points;
      const accA = a.total_answered > 0 ? a.correct_answers / a.total_answered : 0;
      const accB = b.total_answered > 0 ? b.correct_answers / b.total_answered : 0;
      if (accB !== accA) return accB - accA;
      if (b.correct_answers !== a.correct_answers) return b.correct_answers - a.correct_answers;
      return a.latest_submitted_at - b.latest_submitted_at;
    });

    const ranked: WeeklyLeaderboardEntry[] = sorted.map((row, idx) => {
      const streak = this.getUserStreakInfo(row.user_id, todayIst).current_streak;
      const accuracyPct =
        row.total_answered > 0 ? Math.round((row.correct_answers / row.total_answered) * 100) : 0;
      return {
        rank: idx + 1,
        display_name: row.display_name,
        initials: getNameInitials(row.display_name),
        tier: row.tier,
        weekly_points: row.weekly_points,
        challenges_completed: row.challenges_completed,
        correct_answers: row.correct_answers,
        total_answered: row.total_answered,
        accuracy_pct: accuracyPct,
        streak_days: streak,
        is_current_user: Boolean(currentUserId && row.user_id === currentUserId),
      };
    });

    const currentUserEntry = ranked.find((e) => e.is_current_user) ?? null;

    return {
      entries: ranked.slice(0, 50),
      current_user_entry: currentUserEntry,
      total_participants: ranked.length,
    };
  }

  public buildSubmissionResultSummary(
    submission: StoredDailySubmission,
    review: DailyChallengeReviewItem[],
    todayIst: string
  ): DailyChallengeResultSummary {
    const streak = this.getUserStreakInfo(submission.user_id, todayIst).current_streak;
    const board = this.getWeeklyLeaderboard(submission.week_key, todayIst, submission.user_id);
    return {
      date_ist: submission.date_ist,
      is_official_ranked: true,
      is_paid_member: submission.tier === 'paid',
      quota_used: submission.quota_used,
      total_questions: submission.total_questions,
      attempted_count: submission.attempted_count,
      correct_count: submission.correct_count,
      incorrect_count: submission.incorrect_count,
      skipped_count: submission.skipped_count,
      accuracy_pct: submission.accuracy_pct,
      points_earned: submission.points_earned,
      streak_bonus: submission.streak_bonus,
      total_points_awarded: submission.total_points_awarded,
      time_taken_seconds: submission.time_taken_seconds,
      submitted_at: submission.submitted_at,
      current_streak: streak,
      weekly_rank: board.current_user_entry?.rank ?? null,
      weekly_points: board.current_user_entry?.weekly_points ?? submission.total_points_awarded,
      review,
    };
  }

  public getAdminDailySummary(dateIst: string, weekKey: string): {
    date_ist: string;
    week_key: string;
    today_submissions: number;
    week_submissions: number;
    total_submissions: number;
  } {
    let todayCount = 0;
    let weekCount = 0;
    for (const s of this.state.submissions) {
      if (s.date_ist === dateIst) todayCount += 1;
      if (s.week_key === weekKey) weekCount += 1;
    }
    return {
      date_ist: dateIst,
      week_key: weekKey,
      today_submissions: todayCount,
      week_submissions: weekCount,
      total_submissions: this.state.submissions.length,
    };
  }
}

export const dailyChallengeStore = new DailyChallengeStore();
