import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AdminAuditLog,
  AdminPermissionRole,
  AdminSubject,
  AdminTopic,
  EntityStatus,
  JsonImportHistoryItem,
  PlatformSettings,
  QuestionSource,
  QuestionWorkflowMeta,
  QuestionWorkflowStatus,
  StudentAccountMeta,
  TestSeriesMeta,
} from '../types/admin.ts';

interface Phase3PersistedState {
  subjects: AdminSubject[];
  topics: AdminTopic[];
  question_meta: Record<string, QuestionWorkflowMeta>;
  json_imports: JsonImportHistoryItem[];
  test_meta: Record<string, TestSeriesMeta>;
  student_meta: Record<string, StudentAccountMeta>;
  admin_tiers: Record<string, AdminPermissionRole>;
  audit_logs: AdminAuditLog[];
  settings: PlatformSettings;
}

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'kinesis-data')
  : path.resolve(process.cwd(), 'data');
const PHASE3_FILE = path.join(DATA_DIR, 'admin-phase3.json');

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

function buildDefaultState(): Phase3PersistedState {
  const now = new Date().toISOString();
  const s1 = 'sub-anatomy-physiology';
  const s2 = 'sub-sports-science';
  const s3 = 'sub-training-coaching';
  const s4 = 'sub-test-measurement';

  const subjects: AdminSubject[] = [
    {
      subject_id: s1,
      name: 'Anatomy & Physiology',
      slug: 'anatomy-physiology',
      description: 'Human skeletal, muscular, cardiovascular, and respiratory systems in exercise.',
      display_order: 1,
      status: 'active',
      created_by: null,
      created_at: now,
      updated_at: now,
    },
    {
      subject_id: s2,
      name: 'Biomechanics & Kinesiology',
      slug: 'biomechanics-kinesiology',
      description: 'Planes, axes, levers, kinematics, and movement efficiency in sports.',
      display_order: 2,
      status: 'active',
      created_by: null,
      created_at: now,
      updated_at: now,
    },
    {
      subject_id: s3,
      name: 'Sports Training & Psychology',
      slug: 'sports-training-psychology',
      description: 'Periodization, overload, motivation, arousal, and coaching pedagogy.',
      display_order: 3,
      status: 'active',
      created_by: null,
      created_at: now,
      updated_at: now,
    },
    {
      subject_id: s4,
      name: 'Test, Measurement & Evaluation',
      slug: 'test-measurement-evaluation',
      description: 'Physical fitness batteries, anthropometry, reliability, and validity.',
      display_order: 4,
      status: 'active',
      created_by: null,
      created_at: now,
      updated_at: now,
    },
  ];

  const topics: AdminTopic[] = [
    { topic_id: 'top-anatomy', subject_id: s1, parent_topic_id: null, name: 'Anatomy', slug: 'anatomy', display_order: 1, status: 'active', created_at: now, updated_at: now },
    { topic_id: 'top-exercise-phys', subject_id: s1, parent_topic_id: null, name: 'Exercise Physiology', slug: 'exercise-physiology', display_order: 2, status: 'active', created_at: now, updated_at: now },
    { topic_id: 'top-biomechanics', subject_id: s2, parent_topic_id: null, name: 'Biomechanics', slug: 'biomechanics', display_order: 1, status: 'active', created_at: now, updated_at: now },
    { topic_id: 'top-sports-training', subject_id: s3, parent_topic_id: null, name: 'Sports Training', slug: 'sports-training', display_order: 1, status: 'active', created_at: now, updated_at: now },
    { topic_id: 'top-sports-psych', subject_id: s3, parent_topic_id: null, name: 'Sports Psychology', slug: 'sports-psychology', display_order: 2, status: 'active', created_at: now, updated_at: now },
    { topic_id: 'top-sports-coaching', subject_id: s3, parent_topic_id: null, name: 'Sports Coaching', slug: 'sports-coaching', display_order: 3, status: 'active', created_at: now, updated_at: now },
    { topic_id: 'top-test-measure', subject_id: s4, parent_topic_id: null, name: 'Test & Measurement', slug: 'test-measurement', display_order: 1, status: 'active', created_at: now, updated_at: now },
  ];

  const settings: PlatformSettings = {
    platform_name: 'The Physical Education',
    default_language: 'English & Hindi',
    default_marks: 1,
    default_negative_marks: 0.25,
    default_instructions:
      'Each question carries 1 mark.\n0.25 marks will be deducted for each incorrect answer.\nUse Mark for Review to revisit items before submission.\nThe test submits automatically when the timer reaches zero.',
    default_review_policy: 'after_submit',
    updated_at: now,
    updated_by: null,
  };

  return {
    subjects,
    topics,
    question_meta: {},
    json_imports: [],
    test_meta: {},
    student_meta: {},
    admin_tiers: {},
    audit_logs: [],
    settings,
  };
}

class AdminPhase3Store {
  private state: Phase3PersistedState;

  constructor() {
    this.state = this.load();
  }

  private load(): Phase3PersistedState {
    try {
      if (fs.existsSync(PHASE3_FILE)) {
        const raw = fs.readFileSync(PHASE3_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<Phase3PersistedState>;
        const defaults = buildDefaultState();
        const rawTestMeta = parsed.test_meta ?? {};
        const cleanedTestMeta: Record<string, TestSeriesMeta> = {};
        const deprecatedIds = new Set([
          '33333333-3333-4333-8333-333333333300',
          '33333333-3333-4333-8333-333333333301',
          '33333333-3333-4333-8333-333333333302',
          '33333333-3333-4333-8333-333333333303',
        ]);
        for (const [k, v] of Object.entries(rawTestMeta)) {
          if (!deprecatedIds.has(k)) cleanedTestMeta[k] = v;
        }
        return {
          subjects: Array.isArray(parsed.subjects) && parsed.subjects.length > 0 ? parsed.subjects : defaults.subjects,
          topics: Array.isArray(parsed.topics) && parsed.topics.length > 0 ? parsed.topics : defaults.topics,
          question_meta: parsed.question_meta ?? {},
          json_imports: Array.isArray(parsed.json_imports) ? parsed.json_imports : [],
          test_meta: cleanedTestMeta,
          student_meta: parsed.student_meta ?? {},
          admin_tiers: parsed.admin_tiers ?? {},
          audit_logs: Array.isArray(parsed.audit_logs) ? parsed.audit_logs : [],
          settings: { ...defaults.settings, ...(parsed.settings ?? {}) },
        };
      }
    } catch {
      // Fallback to default state if corrupted
    }
    const fresh = buildDefaultState();
    this.save(fresh);
    return fresh;
  }

  private save(state = this.state): void {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(PHASE3_FILE, JSON.stringify(state, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only sandboxes
    }
  }

  // ---- Audit Logs ----

  public logAudit(entry: {
    actor_id: string;
    actor_name: string;
    actor_email: string;
    action: string;
    resource_type: string;
    resource_id?: string;
    metadata?: Record<string, string | number | boolean | null>;
  }): AdminAuditLog {
    const safeMeta: Record<string, string | number | boolean | null> = {};
    for (const [k, v] of Object.entries(entry.metadata ?? {})) {
      if (/key|secret|token|password/i.test(k)) continue;
      safeMeta[k] = v;
    }
    const record: AdminAuditLog = {
      audit_id: crypto.randomUUID(),
      actor_id: entry.actor_id,
      actor_name: entry.actor_name,
      actor_email: entry.actor_email,
      action: entry.action,
      resource_type: entry.resource_type,
      resource_id: entry.resource_id ?? '',
      metadata: safeMeta,
      created_at: new Date().toISOString(),
    };
    this.state.audit_logs.unshift(record);
    if (this.state.audit_logs.length > 250) {
      this.state.audit_logs = this.state.audit_logs.slice(0, 250);
    }
    this.save();
    return record;
  }

  public listAuditLogs(filters?: { action?: string; resource_type?: string; limit?: number }): AdminAuditLog[] {
    let list = this.state.audit_logs;
    if (filters?.action) {
      const a = filters.action.toLowerCase();
      list = list.filter((l) => l.action.toLowerCase().includes(a));
    }
    if (filters?.resource_type) {
      list = list.filter((l) => l.resource_type === filters.resource_type);
    }
    return list.slice(0, filters?.limit ?? 100);
  }

  // ---- JSON Import History ----

  public recordJsonImport(entry: Omit<JsonImportHistoryItem, 'import_id' | 'created_at'>): JsonImportHistoryItem {
    const item: JsonImportHistoryItem = {
      ...entry,
      import_id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };
    this.state.json_imports.unshift(item);
    if (this.state.json_imports.length > 50) {
      this.state.json_imports = this.state.json_imports.slice(0, 50);
    }
    this.save();
    return item;
  }

  public listJsonImports(): JsonImportHistoryItem[] {
    return this.state.json_imports;
  }

  // ---- Admin Roles / Super Admin Tier ----

  public getAdminTier(userId: string): AdminPermissionRole {
    if (Object.keys(this.state.admin_tiers).length === 0) {
      this.state.admin_tiers[userId] = 'super_admin';
      this.save();
      return 'super_admin';
    }
    return this.state.admin_tiers[userId] ?? 'admin';
  }

  public setAdminTier(userId: string, tier: AdminPermissionRole): void {
    this.state.admin_tiers[userId] = tier;
    this.save();
  }

  // ---- Subjects & Topics ----

  public listSubjects(): AdminSubject[] {
    return [...this.state.subjects].sort((a, b) => a.display_order - b.display_order);
  }

  public listTopics(subjectId?: string): AdminTopic[] {
    const filtered = subjectId
      ? this.state.topics.filter((t) => t.subject_id === subjectId)
      : this.state.topics;
    return [...filtered].sort((a, b) => a.display_order - b.display_order);
  }

  public createSubject(input: {
    name: string;
    description: string;
    display_order?: number;
    created_by: string;
  }): AdminSubject {
    const name = input.name.trim();
    const slug = slugify(name);
    if (this.state.subjects.some((s) => s.slug === slug)) {
      throw new Error('A subject with this name already exists.');
    }
    const now = new Date().toISOString();
    const subject: AdminSubject = {
      subject_id: crypto.randomUUID(),
      name,
      slug,
      description: input.description.trim(),
      display_order: input.display_order ?? this.state.subjects.length + 1,
      status: 'active',
      created_by: input.created_by,
      created_at: now,
      updated_at: now,
    };
    this.state.subjects.push(subject);
    this.save();
    return subject;
  }

  public updateSubject(
    subjectId: string,
    patch: Partial<{ name: string; description: string; display_order: number; status: EntityStatus }>
  ): AdminSubject {
    const subject = this.state.subjects.find((s) => s.subject_id === subjectId);
    if (!subject) throw new Error('Subject not found.');
    if (patch.name !== undefined && patch.name.trim()) {
      subject.name = patch.name.trim();
      subject.slug = slugify(subject.name);
    }
    if (patch.description !== undefined) subject.description = patch.description.trim();
    if (typeof patch.display_order === 'number') subject.display_order = patch.display_order;
    if (patch.status) subject.status = patch.status;
    subject.updated_at = new Date().toISOString();
    this.save();
    return subject;
  }

  public createTopic(input: {
    subject_id: string;
    name: string;
    parent_topic_id?: string | null;
    display_order?: number;
  }): AdminTopic {
    const subject = this.state.subjects.find((s) => s.subject_id === input.subject_id);
    if (!subject) throw new Error('Valid subject_id is required.');
    const name = input.name.trim();
    const slug = slugify(name);
    if (this.state.topics.some((t) => t.subject_id === input.subject_id && t.slug === slug)) {
      throw new Error('This topic already exists under the selected subject.');
    }
    const now = new Date().toISOString();
    const topic: AdminTopic = {
      topic_id: crypto.randomUUID(),
      subject_id: input.subject_id,
      parent_topic_id: input.parent_topic_id || null,
      name,
      slug,
      display_order:
        input.display_order ??
        this.state.topics.filter((t) => t.subject_id === input.subject_id).length + 1,
      status: 'active',
      created_at: now,
      updated_at: now,
    };
    this.state.topics.push(topic);
    this.save();
    return topic;
  }

  public updateTopic(
    topicId: string,
    patch: Partial<{
      name: string;
      subject_id: string;
      parent_topic_id: string | null;
      display_order: number;
      status: EntityStatus;
    }>
  ): AdminTopic {
    const topic = this.state.topics.find((t) => t.topic_id === topicId);
    if (!topic) throw new Error('Topic not found.');
    if (patch.name !== undefined && patch.name.trim()) {
      topic.name = patch.name.trim();
      topic.slug = slugify(topic.name);
    }
    if (patch.subject_id) topic.subject_id = patch.subject_id;
    if (patch.parent_topic_id !== undefined) topic.parent_topic_id = patch.parent_topic_id;
    if (typeof patch.display_order === 'number') topic.display_order = patch.display_order;
    if (patch.status) topic.status = patch.status;
    topic.updated_at = new Date().toISOString();
    this.save();
    return topic;
  }

  public resolveSubjectForTopicName(topicName: string): {
    subject_id: string | null;
    subject_name: string;
    topic_id: string | null;
  } {
    const norm = topicName.trim().toLowerCase();
    const matchedTopic = this.state.topics.find((t) => t.name.toLowerCase() === norm);
    if (matchedTopic) {
      const sub = this.state.subjects.find((s) => s.subject_id === matchedTopic.subject_id);
      return {
        subject_id: sub?.subject_id ?? null,
        subject_name: sub?.name ?? 'Physical Education',
        topic_id: matchedTopic.topic_id,
      };
    }
    return { subject_id: null, subject_name: 'Physical Education', topic_id: null };
  }

  // ---- Question Workflow & Versioning Meta ----

  public getQuestionMeta(questionId: string, defaultActive = true): QuestionWorkflowMeta {
    const existing = this.state.question_meta[questionId];
    if (existing) return existing;
    return {
      question_id: questionId,
      subject_id: null,
      topic_id: null,
      status: defaultActive ? 'approved' : 'draft',
      source: 'manual',
      marks: this.state.settings.default_marks,
      negative_marks: this.state.settings.default_negative_marks,
      tags: [],
      syllabus_ref: '',
      language: this.state.settings.default_language,
      version: 1,
      updated_at: new Date().toISOString(),
      updated_by: null,
      version_history: [],
    };
  }

  public upsertQuestionMeta(
    questionId: string,
    patch: Partial<Omit<QuestionWorkflowMeta, 'question_id' | 'version_history'>>,
    snapshotBeforeEdit?: {
      question_text: string;
      options: string[];
      correct_index: number;
      explanation: string;
      saved_by: string;
    }
  ): QuestionWorkflowMeta {
    const current = this.getQuestionMeta(questionId, true);
    const nextHistory = [...current.version_history];
    let nextVersion = current.version;

    if (snapshotBeforeEdit && current.status === 'approved') {
      nextHistory.unshift({
        version: current.version,
        question_text: snapshotBeforeEdit.question_text,
        options: snapshotBeforeEdit.options,
        correct_index: snapshotBeforeEdit.correct_index,
        explanation: snapshotBeforeEdit.explanation,
        saved_at: new Date().toISOString(),
        saved_by: snapshotBeforeEdit.saved_by,
      });
      nextVersion = current.version + 1;
    }

    const updated: QuestionWorkflowMeta = {
      ...current,
      ...patch,
      question_id: questionId,
      version: nextVersion,
      updated_at: new Date().toISOString(),
      version_history: nextHistory.slice(0, 15),
    };
    this.state.question_meta[questionId] = updated;
    this.save();
    return updated;
  }

  public setQuestionSourceAndStatus(
    questionId: string,
    source: QuestionSource,
    status: QuestionWorkflowStatus,
    extra?: Partial<QuestionWorkflowMeta>
  ): QuestionWorkflowMeta {
    return this.upsertQuestionMeta(questionId, { ...extra, source, status });
  }

  public deleteQuestionMeta(questionId: string): void {
    delete this.state.question_meta[questionId];
    this.save();
  }

  // ---- Test Series Metadata & Versioning ----

  public getTestMeta(examId: string, isPublished: boolean): TestSeriesMeta {
    const isPdfMock = examId.startsWith('33333333-3333-4333-8333-333333330');
    const isFlagship125Mock = examId === '33333333-3333-4333-8333-333333333304';
    const isSeededBilingualMock = isFlagship125Mock || isPdfMock;
    const defaultPaid = isPdfMock;
    const defaultPriceInr = defaultPaid ? 1 : 0;
    const defaultMrpInr = defaultPaid ? 99 : 0;
    const existing = this.state.test_meta[examId];
    if (existing) {
      const isPaid =
        typeof existing.is_paid === 'boolean'
          ? existing.is_paid
          : typeof existing.is_free_mock === 'boolean'
            ? !existing.is_free_mock
            : defaultPaid;
      const priceInr = isPaid
        ? Math.max(1, Number(existing.price_inr ?? (defaultPriceInr || 1)))
        : 0;
      const mrpInr = isPaid
        ? Math.max(priceInr, Number(existing.mrp_inr ?? (defaultMrpInr || 99)))
        : 0;
      return {
        ...existing,
        pause_allowed: existing.pause_allowed ?? !defaultPaid,
        is_free_mock: !isPaid,
        is_paid: isPaid,
        price_inr: priceInr,
        mrp_inr: mrpInr,
        included_in_pass: existing.included_in_pass ?? isPaid,
        language: isSeededBilingualMock && existing.language === 'English' ? 'English & Hindi' : existing.language,
      };
    }
    return {
      exam_id: examId,
      status: isPublished ? 'published' : 'draft',
      version: 1,
      language: isSeededBilingualMock ? 'English & Hindi' : this.state.settings.default_language,
      default_marks: this.state.settings.default_marks,
      negative_marks: this.state.settings.default_negative_marks,
      unanswered_score: 0,
      start_time: null,
      end_time: null,
      attempt_limit: null,
      review_policy: this.state.settings.default_review_policy,
      randomize_questions: false,
      randomize_options: false,
      pause_allowed: !defaultPaid,
      is_free_mock: !defaultPaid,
      is_paid: defaultPaid,
      price_inr: defaultPriceInr,
      mrp_inr: defaultMrpInr,
      included_in_pass: defaultPaid,
      updated_at: new Date().toISOString(),
      versions: [],
    };
  }

  public upsertTestMeta(
    examId: string,
    patch: Partial<Omit<TestSeriesMeta, 'exam_id' | 'versions'>>,
    freezeVersion?: {
      hasExistingAttempts: boolean;
      created_by: string;
      question_ids: string[];
      total_marks: number;
      duration_minutes: number;
      status: 'draft' | 'published' | 'archived';
    }
  ): TestSeriesMeta {
    const current = this.getTestMeta(examId, false);
    const versions = [...current.versions];
    let nextVersion = current.version;

    if (freezeVersion) {
      if (freezeVersion.hasExistingAttempts && versions.length > 0) {
        nextVersion = current.version + 1;
      }
      versions.unshift({
        version_number: nextVersion,
        status: freezeVersion.status,
        published_at: freezeVersion.status === 'published' ? new Date().toISOString() : null,
        created_at: new Date().toISOString(),
        created_by: freezeVersion.created_by,
        question_ids: freezeVersion.question_ids,
        total_marks: freezeVersion.total_marks,
        duration_minutes: freezeVersion.duration_minutes,
      });
    }

    const updated: TestSeriesMeta = {
      ...current,
      ...patch,
      exam_id: examId,
      version: nextVersion,
      updated_at: new Date().toISOString(),
      versions: versions.slice(0, 20),
    };
    this.state.test_meta[examId] = updated;
    this.save();
    return updated;
  }

  public deleteTestMeta(examId: string): void {
    delete this.state.test_meta[examId];
    this.save();
  }

  // ---- Student Account Status & Notes ----

  public getStudentMeta(userId: string): StudentAccountMeta {
    return (
      this.state.student_meta[userId] ?? {
        user_id: userId,
        status: 'active',
        support_notes: '',
        updated_at: new Date().toISOString(),
      }
    );
  }

  public isUserSuspended(userId: string): boolean {
    return this.state.student_meta[userId]?.status === 'suspended';
  }

  public updateStudentMeta(
    userId: string,
    patch: Partial<{ status: 'active' | 'suspended'; support_notes: string; target_exam: string }>
  ): StudentAccountMeta {
    const current = this.getStudentMeta(userId);
    const updated: StudentAccountMeta = {
      ...current,
      ...patch,
      user_id: userId,
      updated_at: new Date().toISOString(),
    };
    this.state.student_meta[userId] = updated;
    this.save();
    return updated;
  }

  public getStudentTargetExam(userId: string): string {
    return (this.state.student_meta[userId]?.target_exam || '').trim();
  }

  public setStudentTargetExam(userId: string, targetExam: string): string {
    const clean = targetExam.trim().slice(0, 80);
    this.updateStudentMeta(userId, { target_exam: clean });
    return clean;
  }

  // ---- Platform Settings ----

  public getSettings(): PlatformSettings {
    return this.state.settings;
  }

  public updateSettings(patch: Partial<PlatformSettings>, updatedBy: string): PlatformSettings {
    this.state.settings = {
      ...this.state.settings,
      ...patch,
      updated_at: new Date().toISOString(),
      updated_by: updatedBy,
    };
    this.save();
    return this.state.settings;
  }
}

export const adminPhase3Store = new AdminPhase3Store();
