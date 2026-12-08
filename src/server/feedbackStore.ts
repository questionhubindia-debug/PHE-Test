import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AdminQuestionRecord, Profile } from '../types/database.ts';
import type {
  AdminQuestionFeedbackItem,
  AdminQuestionFeedbackOverview,
} from '../types/admin.ts';
import type {
  QuestionFeedbackIssueType,
  QuestionFeedbackSnapshot,
  QuestionFeedbackSource,
  QuestionFeedbackStatus,
  ReportableQuestionItem,
  StudentQuestionFeedbackItem,
} from '../types/student.ts';
import { adminPhase3Store } from './adminPhase3Store.ts';
import { dailyChallengeStore, getIstDateAndWeekInfo } from './dailyChallengeStore.ts';
import { getDailyChallengePool } from './engagementRoutes.ts';
import { cbtStore } from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

export interface QuestionFeedbackRecord {
  feedback_id: string;
  question_id: string;
  user_id: string | null;
  user_name: string;
  user_email: string;
  source: QuestionFeedbackSource;
  attempt_id: string | null;
  exam_id: string | null;
  exam_name: string | null;
  issue_type: QuestionFeedbackIssueType;
  suggested_option_id: string | null;
  suggested_option_label: string | null;
  comment: string;
  question_snapshot: QuestionFeedbackSnapshot;
  status: QuestionFeedbackStatus;
  admin_note: string;
  resolved_by: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

interface FeedbackPersistedState {
  items: QuestionFeedbackRecord[];
}

const VALID_ISSUE_TYPES: QuestionFeedbackIssueType[] = [
  'wrong_answer_key',
  'wrong_explanation',
  'question_error',
  'translation_issue',
  'other',
];

const VALID_SOURCES: QuestionFeedbackSource[] = [
  'mock_test',
  'daily_challenge',
  'student_section',
];

const VALID_STATUSES: QuestionFeedbackStatus[] = [
  'pending',
  'under_review',
  'resolved_fixed',
  'dismissed',
];

const DATA_DIR = path.join(os.tmpdir(), 'tpe-runtime-data');
const FEEDBACK_FILE = path.resolve(DATA_DIR, 'question-feedback-state.json');

if (!FEEDBACK_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid question feedback store path');
}

export class FeedbackHttpError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function sanitizeText(raw: string, maxLen: number): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function normalizeSnapshot(raw: unknown): QuestionFeedbackSnapshot {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawOptions = Array.isArray(obj.options) ? obj.options : [];
  return {
    question_text: typeof obj.question_text === 'string' ? obj.question_text : '',
    topic: typeof obj.topic === 'string' ? obj.topic : '',
    options: rawOptions
      .map((o, idx) => {
        const rec = o && typeof o === 'object' ? (o as Record<string, unknown>) : {};
        return {
          option_id: typeof rec.option_id === 'string' ? rec.option_id : '',
          option_text: typeof rec.option_text === 'string' ? rec.option_text : '',
          option_order: Number(rec.option_order ?? idx + 1) || idx + 1,
        };
      })
      .filter((o) => Boolean(o.option_id || o.option_text)),
    correct_option_id: typeof obj.correct_option_id === 'string' ? obj.correct_option_id : '',
    explanation: typeof obj.explanation === 'string' ? obj.explanation : '',
  };
}

function normalizeRecord(raw: Record<string, unknown>): QuestionFeedbackRecord {
  const issueType = VALID_ISSUE_TYPES.includes(raw.issue_type as QuestionFeedbackIssueType)
    ? (raw.issue_type as QuestionFeedbackIssueType)
    : 'wrong_answer_key';
  const source = VALID_SOURCES.includes(raw.source as QuestionFeedbackSource)
    ? (raw.source as QuestionFeedbackSource)
    : 'mock_test';
  const status = VALID_STATUSES.includes(raw.status as QuestionFeedbackStatus)
    ? (raw.status as QuestionFeedbackStatus)
    : 'pending';
  const nowIso = new Date().toISOString();

  return {
    feedback_id: String(raw.feedback_id || crypto.randomUUID()),
    question_id: String(raw.question_id || ''),
    user_id: typeof raw.user_id === 'string' && raw.user_id.trim() ? raw.user_id.trim() : null,
    user_name: typeof raw.user_name === 'string' ? raw.user_name : 'Student',
    user_email: typeof raw.user_email === 'string' ? raw.user_email : '',
    source,
    attempt_id: typeof raw.attempt_id === 'string' && raw.attempt_id.trim() ? raw.attempt_id.trim() : null,
    exam_id: typeof raw.exam_id === 'string' && raw.exam_id.trim() ? raw.exam_id.trim() : null,
    exam_name: typeof raw.exam_name === 'string' && raw.exam_name.trim() ? raw.exam_name.trim() : null,
    issue_type: issueType,
    suggested_option_id:
      typeof raw.suggested_option_id === 'string' && raw.suggested_option_id.trim()
        ? raw.suggested_option_id.trim()
        : null,
    suggested_option_label:
      typeof raw.suggested_option_label === 'string' && raw.suggested_option_label.trim()
        ? raw.suggested_option_label.trim()
        : null,
    comment: typeof raw.comment === 'string' ? raw.comment : '',
    question_snapshot: normalizeSnapshot(raw.question_snapshot),
    status,
    admin_note: typeof raw.admin_note === 'string' ? raw.admin_note : '',
    resolved_by:
      typeof raw.resolved_by === 'string' && raw.resolved_by.trim() ? raw.resolved_by.trim() : null,
    created_at: typeof raw.created_at === 'string' && raw.created_at ? raw.created_at : nowIso,
    updated_at: typeof raw.updated_at === 'string' && raw.updated_at ? raw.updated_at : nowIso,
    resolved_at:
      typeof raw.resolved_at === 'string' && raw.resolved_at.trim() ? raw.resolved_at.trim() : null,
  };
}

class QuestionFeedbackStore {
  private state: FeedbackPersistedState;
  private lastHydratedAt = 0;
  private inFlightHydration: Promise<void> | null = null;
  private sqlTableReady = false;
  private legacyBlobChecked = false;
  private writeLock: Promise<void> = Promise.resolve();

  constructor() {
    this.state = this.loadLocal();
  }

  private async runLocked<T>(fn: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.writeLock;
    this.writeLock = new Promise<void>((r) => {
      release = r;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private loadLocal(): FeedbackPersistedState {
    if (!isSupabaseConfigured()) {
      try {
        if (!fs.existsSync(DATA_DIR)) {
          fs.mkdirSync(DATA_DIR, { recursive: true });
        }
        if (fs.existsSync(FEEDBACK_FILE)) {
          const parsed = JSON.parse(fs.readFileSync(FEEDBACK_FILE, 'utf8')) as {
            items?: Array<Record<string, unknown>>;
          };
          if (parsed && Array.isArray(parsed.items)) {
            return {
              items: parsed.items.map(normalizeRecord).filter((r) => Boolean(r.question_id)),
            };
          }
        }
      } catch {
        // Ignore corrupt local file and use empty state
      }
    }
    return { items: [] };
  }

  private persistLocal(): void {
    if (isSupabaseConfigured()) return;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(FEEDBACK_FILE, JSON.stringify(this.state), 'utf8');
    } catch {
      // Serverless / read-only FS fallback
    }
  }

  private async persistRecordAndBlob(record?: QuestionFeedbackRecord): Promise<void> {
    this.persistLocal();
    if (!isSupabaseConfigured()) return;

    const tasks: Array<Promise<unknown>> = [
      supabaseStore.saveGlobalConfigBlob('question-feedback-state.json', this.state),
    ];

    if (record) {
      tasks.push(
        supabaseStore.upsertQuestionFeedbackRow({
          feedback_id: record.feedback_id,
          question_id: record.question_id,
          user_id: record.user_id,
          user_name: record.user_name,
          user_email: record.user_email,
          source: record.source,
          attempt_id: record.attempt_id,
          exam_id: record.exam_id,
          exam_name: record.exam_name,
          issue_type: record.issue_type,
          suggested_option_id: record.suggested_option_id,
          suggested_option_label: record.suggested_option_label,
          comment: record.comment,
          question_snapshot: record.question_snapshot,
          status: record.status,
          admin_note: record.admin_note,
          resolved_by: record.resolved_by,
          created_at: record.created_at,
          updated_at: record.updated_at,
          resolved_at: record.resolved_at,
        }).then((ok) => {
          if (ok) this.sqlTableReady = true;
        })
      );
    }

    await Promise.allSettled(tasks);
  }

  public async ensureHydrated(force = false): Promise<void> {
    if (!isSupabaseConfigured()) return;
    const now = Date.now();
    if (!force && now - this.lastHydratedAt < 45_000) return;
    if (this.inFlightHydration) {
      if (!force && this.lastHydratedAt > 0) return;
      return this.inFlightHydration;
    }

    const work = (async () => {
      try {
        const sqlLoad = await supabaseStore.loadQuestionFeedbackRows();
        if (sqlLoad.tableReady) {
          this.sqlTableReady = true;
          const byId = new Map<string, QuestionFeedbackRecord>();
          for (const raw of sqlLoad.rows) {
            const norm = normalizeRecord(raw);
            if (norm.question_id) byId.set(norm.feedback_id, norm);
          }

          // Merge any pre-migration blob/local records into the SQL table once per process
          const unsyncedRows: Array<Record<string, unknown>> = [];
          if (!this.legacyBlobChecked || force) {
            this.legacyBlobChecked = true;
            const blob = await supabaseStore.loadGlobalConfigBlob<FeedbackPersistedState>(
              'question-feedback-state.json'
            );
            for (const localItem of [...this.state.items, ...(blob?.items ?? []).map((x) => normalizeRecord(x as unknown as Record<string, unknown>))]) {
              if (localItem.question_id && !byId.has(localItem.feedback_id)) {
                byId.set(localItem.feedback_id, localItem);
                unsyncedRows.push(localItem as unknown as Record<string, unknown>);
              }
            }
          } else {
            for (const localItem of this.state.items) {
              if (localItem.question_id && !byId.has(localItem.feedback_id)) {
                byId.set(localItem.feedback_id, localItem);
              }
            }
          }
          if (unsyncedRows.length > 0) {
            await supabaseStore.syncQuestionFeedbackSnapshot(unsyncedRows);
          }
          this.state.items = Array.from(byId.values()).sort((a, b) =>
            b.created_at.localeCompare(a.created_at)
          );
          this.persistLocal();
          this.lastHydratedAt = Date.now();
          return;
        }

        this.sqlTableReady = false;
        const blob = await supabaseStore.loadGlobalConfigBlob<FeedbackPersistedState>(
          'question-feedback-state.json'
        );
        if (blob && Array.isArray(blob.items)) {
          const byId = new Map<string, QuestionFeedbackRecord>();
          for (const item of blob.items) {
            const norm = normalizeRecord(item as unknown as Record<string, unknown>);
            if (norm.question_id) byId.set(norm.feedback_id, norm);
          }
          for (const item of this.state.items) {
            if (item.question_id && !byId.has(item.feedback_id)) {
              byId.set(item.feedback_id, item);
            }
          }
          this.state.items = Array.from(byId.values()).sort((a, b) =>
            b.created_at.localeCompare(a.created_at)
          );
          this.persistLocal();
        }
        this.lastHydratedAt = Date.now();
      } catch {
        // Keep local state on transient error
      } finally {
        this.inFlightHydration = null;
      }
    })();

    this.inFlightHydration = work;
    if (force || this.lastHydratedAt === 0) {
      return work;
    }
  }

  private async resolveQuestionRecord(questionId: string): Promise<AdminQuestionRecord | null> {
    if (isSupabaseConfigured()) {
      const fromDb = await supabaseStore.lookupAdminQuestionById(questionId);
      if (fromDb) return fromDb;
    }
    return cbtStore.listAdminQuestions().find((q) => q.question_id === questionId) ?? null;
  }

  public async submitFeedback(input: {
    user: Profile;
    question_id: string;
    source?: unknown;
    attempt_id?: unknown;
    exam_id?: unknown;
    exam_name?: unknown;
    issue_type?: unknown;
    suggested_option_id?: unknown;
    comment?: unknown;
  }): Promise<StudentQuestionFeedbackItem> {
    await this.ensureHydrated();

    const questionId = typeof input.question_id === 'string' ? input.question_id.trim() : '';
    if (!questionId) {
      throw new FeedbackHttpError(400, 'MISSING_QUESTION_ID', 'question_id is required.');
    }

    const issueType = VALID_ISSUE_TYPES.includes(input.issue_type as QuestionFeedbackIssueType)
      ? (input.issue_type as QuestionFeedbackIssueType)
      : null;
    if (!issueType) {
      throw new FeedbackHttpError(400, 'INVALID_ISSUE_TYPE', 'Please select a valid issue type.');
    }

    const source: QuestionFeedbackSource = VALID_SOURCES.includes(input.source as QuestionFeedbackSource)
      ? (input.source as QuestionFeedbackSource)
      : 'mock_test';

    const rawComment = typeof input.comment === 'string' ? input.comment : '';
    const comment = sanitizeText(rawComment, 1500);
    if (comment.length < 5) {
      throw new FeedbackHttpError(
        400,
        'COMMENT_TOO_SHORT',
        'Please write at least 5 characters explaining why the answer or question looks incorrect.'
      );
    }

    const question = await this.resolveQuestionRecord(questionId);
    if (!question) {
      throw new FeedbackHttpError(404, 'QUESTION_NOT_FOUND', 'Question could not be found.');
    }

    const sortedOpts = [...question.options].sort((a, b) => a.option_order - b.option_order);
    let suggestedOptionId: string | null = null;
    let suggestedOptionLabel: string | null = null;

    if (typeof input.suggested_option_id === 'string' && input.suggested_option_id.trim()) {
      const candidateId = input.suggested_option_id.trim();
      const idx = sortedOpts.findIndex((o) => o.option_id === candidateId);
      if (idx === -1) {
        throw new FeedbackHttpError(
          400,
          'INVALID_SUGGESTED_OPTION',
          'Selected suggested option does not belong to this question.'
        );
      }
      const opt = sortedOpts[idx];
      const letter = String.fromCharCode(65 + idx);
      suggestedOptionId = opt.option_id;
      suggestedOptionLabel = `Option ${letter}: ${sanitizeText(opt.option_text, 160)}`;
    }

    const attemptId =
      typeof input.attempt_id === 'string' && input.attempt_id.trim()
        ? sanitizeText(input.attempt_id, 80)
        : null;
    const examId =
      typeof input.exam_id === 'string' && input.exam_id.trim()
        ? sanitizeText(input.exam_id, 80)
        : null;
    const examName =
      typeof input.exam_name === 'string' && input.exam_name.trim()
        ? sanitizeText(input.exam_name, 140)
        : null;

    return this.runLocked(async () => {
      const nowMs = Date.now();
      const userOpenForQuestion = this.state.items.filter(
        (item) =>
          item.user_id === input.user.user_id &&
          item.question_id === questionId &&
          (item.status === 'pending' || item.status === 'under_review')
      );

      if (
        userOpenForQuestion.some((item) => nowMs - Date.parse(item.created_at) < 5 * 60 * 1000)
      ) {
        throw new FeedbackHttpError(
          429,
          'DUPLICATE_FEEDBACK',
          'You already submitted feedback for this question recently. An admin is reviewing it.'
        );
      }

      if (userOpenForQuestion.length >= 2) {
        throw new FeedbackHttpError(
          429,
          'OPEN_REPORT_LIMIT',
          'You already have open feedback reports under review for this question.'
        );
      }

      const nowIso = new Date().toISOString();
      const record: QuestionFeedbackRecord = {
        feedback_id: crypto.randomUUID(),
        question_id: question.question_id,
        user_id: input.user.user_id,
        user_name: sanitizeText(input.user.full_name || 'Student', 80) || 'Student',
        user_email: sanitizeText(input.user.email || '', 120),
        source,
        attempt_id: attemptId,
        exam_id: examId,
        exam_name: examName,
        issue_type: issueType,
        suggested_option_id: suggestedOptionId,
        suggested_option_label: suggestedOptionLabel,
        comment,
        question_snapshot: {
          question_text: question.question_text,
          topic: question.topic,
          options: sortedOpts.map((o) => ({
            option_id: o.option_id,
            option_text: o.option_text,
            option_order: o.option_order,
          })),
          correct_option_id: question.answer_key.correct_option_id,
          explanation: question.answer_key.explanation ?? '',
        },
        status: 'pending',
        admin_note: '',
        resolved_by: null,
        created_at: nowIso,
        updated_at: nowIso,
        resolved_at: null,
      };

      this.state.items.unshift(record);
      await this.persistRecordAndBlob(record);
      return this.toStudentItem(record);
    });
  }

  private toStudentItem(r: QuestionFeedbackRecord): StudentQuestionFeedbackItem {
    return {
      feedback_id: r.feedback_id,
      question_id: r.question_id,
      source: r.source,
      attempt_id: r.attempt_id,
      exam_id: r.exam_id,
      exam_name: r.exam_name,
      issue_type: r.issue_type,
      suggested_option_id: r.suggested_option_id,
      suggested_option_label: r.suggested_option_label,
      comment: r.comment,
      question_snapshot: r.question_snapshot,
      status: r.status,
      admin_note: r.admin_note,
      resolved_by: r.resolved_by,
      created_at: r.created_at,
      updated_at: r.updated_at,
      resolved_at: r.resolved_at,
    };
  }

  public getQuickSummary(): {
    total: number;
    pending: number;
    under_review: number;
    resolved_fixed: number;
    dismissed: number;
    unresolved: number;
  } {
    let pending = 0;
    let underReview = 0;
    let resolvedFixed = 0;
    let dismissed = 0;

    for (const item of this.state.items) {
      if (item.status === 'pending') pending += 1;
      else if (item.status === 'under_review') underReview += 1;
      else if (item.status === 'resolved_fixed') resolvedFixed += 1;
      else if (item.status === 'dismissed') dismissed += 1;
    }

    return {
      total: this.state.items.length,
      pending,
      under_review: underReview,
      resolved_fixed: resolvedFixed,
      dismissed,
      unresolved: pending + underReview,
    };
  }

  public async listUserFeedback(userId: string): Promise<{
    items: StudentQuestionFeedbackItem[];
    counts: {
      total: number;
      pending: number;
      under_review: number;
      resolved_fixed: number;
      dismissed: number;
    };
  }> {
    await this.ensureHydrated();
    const mine = this.state.items.filter((r) => r.user_id === userId);
    let pending = 0;
    let underReview = 0;
    let resolvedFixed = 0;
    let dismissed = 0;
    for (const r of mine) {
      if (r.status === 'pending') pending += 1;
      else if (r.status === 'under_review') underReview += 1;
      else if (r.status === 'resolved_fixed') resolvedFixed += 1;
      else if (r.status === 'dismissed') dismissed += 1;
    }
    return {
      items: mine.map((r) => this.toStudentItem(r)),
      counts: {
        total: mine.length,
        pending,
        under_review: underReview,
        resolved_fixed: resolvedFixed,
        dismissed,
      },
    };
  }

  public async listReportableQuestionsForUser(user: Profile): Promise<ReportableQuestionItem[]> {
    const items: ReportableQuestionItem[] = [];
    const seenIds = new Set<string>();

    try {
      await Promise.all([adminPhase3Store.ensureHydrated(), dailyChallengeStore.ensureHydrated()]);
      const nowMs = Date.now();
      const attempts = isSupabaseConfigured()
        ? await supabaseStore.listUserAttempts(user.user_id)
        : cbtStore.listUserAttempts(user.user_id);

      const submittedAttempts = attempts
        .filter((a) => a.status === 'submitted')
        .slice(0, 3);

      for (const att of submittedAttempts) {
        try {
          const review = isSupabaseConfigured()
            ? await supabaseStore.getAttemptReview(att.attempt_id, user.user_id, user.role === 'admin')
            : cbtStore.getAttemptReview(att.attempt_id, user.user_id, user.role === 'admin');
          const meta = adminPhase3Store.getTestMeta(review.exam.exam_id, review.exam.is_published);
          if (meta.review_policy === 'never') continue;
          if (meta.review_policy === 'after_window' && meta.end_time) {
            const endMs = Date.parse(meta.end_time);
            if (!Number.isNaN(endMs) && nowMs < endMs) continue;
          }

          for (const q of review.questions.slice(0, 125)) {
            if (seenIds.has(q.question_id)) continue;
            seenIds.add(q.question_id);
            items.push({
              question_id: q.question_id,
              question_text: q.question_text,
              topic: q.section_name || review.exam.category_name,
              source: 'mock_test',
              exam_id: review.exam.exam_id,
              exam_name: review.exam.exam_name,
              attempt_id: review.attempt.attempt_id,
              options: q.options.map((o) => ({
                option_id: o.option_id,
                option_text: o.option_text,
                option_order: o.option_order,
              })),
              correct_option_id: q.correct_option_id,
              explanation: q.explanation,
            });
          }
        } catch {
          // Skip unavailable attempt review
        }
      }

      // Include today's submitted Daily Challenge questions if user submitted today
      const istInfo = getIstDateAndWeekInfo();
      const dailySub = dailyChallengeStore.getUserSubmissionForDate(user.user_id, istInfo.date_ist);
      if (dailySub) {
        const pool = await getDailyChallengePool(istInfo.date_ist);
        for (const q of pool.slice(0, dailySub.quota_used)) {
          if (seenIds.has(q.question_id)) continue;
          seenIds.add(q.question_id);
          items.push({
            question_id: q.question_id,
            question_text: q.question_text,
            topic: q.topic,
            source: 'daily_challenge',
            exam_id: null,
            exam_name: `Daily Challenge (${istInfo.date_label})`,
            attempt_id: null,
            options: [...q.options]
              .sort((a, b) => a.option_order - b.option_order)
              .map((o) => ({
                option_id: o.option_id,
                option_text: o.option_text,
                option_order: o.option_order,
              })),
            correct_option_id: q.answer_key.correct_option_id,
            explanation: q.answer_key.explanation ?? '',
          });
        }
      }
    } catch {
      // Return whatever questions were resolved safely
    }

    return items.slice(0, 180);
  }

  public async getAdminOverview(filters?: {
    status?: string;
    search?: string;
  }): Promise<AdminQuestionFeedbackOverview> {
    await this.ensureHydrated();
    const tableStatus = isSupabaseConfigured()
      ? await supabaseStore.getQuestionFeedbackTableStatus()
      : { ready: false, row_count: null };
    this.sqlTableReady = tableStatus.ready;

    const quick = this.getQuickSummary();
    const uniqueFlagged = new Set(this.state.items.map((i) => i.question_id)).size;

    const statusFilter = (filters?.status || '').trim();
    const searchNeedle = (filters?.search || '').trim().toLowerCase();

    let filtered = [...this.state.items];
    if (statusFilter && statusFilter !== 'all') {
      filtered = filtered.filter((item) => item.status === statusFilter);
    }
    if (searchNeedle) {
      filtered = filtered.filter(
        (item) =>
          item.comment.toLowerCase().includes(searchNeedle) ||
          item.question_snapshot.question_text.toLowerCase().includes(searchNeedle) ||
          item.question_snapshot.topic.toLowerCase().includes(searchNeedle) ||
          item.user_name.toLowerCase().includes(searchNeedle) ||
          item.user_email.toLowerCase().includes(searchNeedle) ||
          (item.exam_name || '').toLowerCase().includes(searchNeedle) ||
          item.question_id.toLowerCase().includes(searchNeedle)
      );
    }

    // Load live question state for the returned feedback items (deduplicated)
    const uniqueQIds = Array.from(new Set(filtered.slice(0, 200).map((i) => i.question_id)));
    const liveMap = new Map<string, AdminQuestionRecord>();
    await Promise.all(
      uniqueQIds.map(async (qId) => {
        const q = await this.resolveQuestionRecord(qId);
        if (q) liveMap.set(qId, q);
      })
    );

    const enrichedItems: AdminQuestionFeedbackItem[] = filtered.slice(0, 200).map((item) => {
      const liveQ = liveMap.get(item.question_id);
      const sortedOpts = liveQ
        ? [...liveQ.options].sort((a, b) => a.option_order - b.option_order)
        : [];
      const correctIdx = liveQ
        ? Math.max(
            0,
            sortedOpts.findIndex((o) => o.option_id === liveQ.answer_key.correct_option_id)
          )
        : 0;

      return {
        ...item,
        live_question: liveQ
          ? {
              question_id: liveQ.question_id,
              question_text: liveQ.question_text,
              topic: liveQ.topic,
              difficulty: liveQ.difficulty,
              options: sortedOpts.map((o) => ({
                option_id: o.option_id,
                option_text: o.option_text,
                option_order: o.option_order,
              })),
              correct_option_id: liveQ.answer_key.correct_option_id,
              correct_index: correctIdx,
              explanation: liveQ.answer_key.explanation ?? '',
              is_active: liveQ.is_active,
            }
          : null,
      };
    });

    return {
      database_status: {
        sql_table_ready: tableStatus.ready,
        storage_mode: tableStatus.ready
          ? 'supabase_sql_table'
          : isSupabaseConfigured()
            ? 'supabase_config_blob'
            : 'local_json',
        migration_file: 'supabase/migrations/005_question_feedback.sql',
        row_count: tableStatus.row_count,
      },
      summary: {
        ...quick,
        unique_questions_flagged: uniqueFlagged,
      },
      items: enrichedItems,
    };
  }

  public async updateFeedbackStatus(input: {
    feedback_id: string;
    status: QuestionFeedbackStatus;
    admin_note?: string;
    actorEmail: string;
    updatedSnapshot?: QuestionFeedbackSnapshot;
  }): Promise<QuestionFeedbackRecord> {
    await this.ensureHydrated();
    if (!VALID_STATUSES.includes(input.status)) {
      throw new FeedbackHttpError(400, 'INVALID_STATUS', 'Invalid feedback status.');
    }

    return this.runLocked(async () => {
      const idx = this.state.items.findIndex((r) => r.feedback_id === input.feedback_id);
      if (idx === -1) {
        throw new FeedbackHttpError(404, 'FEEDBACK_NOT_FOUND', 'Feedback report not found.');
      }
      const current = this.state.items[idx];
      const nowIso = new Date().toISOString();
      const isTerminal = input.status === 'resolved_fixed' || input.status === 'dismissed';

      const updated: QuestionFeedbackRecord = {
        ...current,
        status: input.status,
        admin_note:
          input.admin_note !== undefined
            ? sanitizeText(input.admin_note, 1000)
            : current.admin_note,
        resolved_by: isTerminal ? input.actorEmail : current.resolved_by,
        resolved_at: isTerminal ? nowIso : null,
        updated_at: nowIso,
        question_snapshot: input.updatedSnapshot ?? current.question_snapshot,
      };

      this.state.items[idx] = updated;
      await this.persistRecordAndBlob(updated);
      return updated;
    });
  }
}

export const feedbackStore = new QuestionFeedbackStore();
