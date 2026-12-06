import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
  createSeedDatabase,
  type DatabaseState,
  DEPRECATED_SEED_ATTEMPT_IDS,
  DEPRECATED_SEED_EXAM_IDS,
  DEPRECATED_SEED_OPTION_IDS,
  DEPRECATED_SEED_QUESTION_IDS,
  DEPRECATED_SEED_SECTION_IDS,
  IDS,
  LEGACY_CATEGORY_IDS,
  QUESTION_STIMULI,
} from './seedData.ts';

interface StoredCredential {
  user_id: string;
  password_hash: string; // format: salt:derivedKeyHex
}

interface PersistedData {
  db: DatabaseState;
  credentials: StoredCredential[];
  claimed_admin_user_id: string | null;
  up_tgt_migrated_v2?: boolean;
}

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'kinesis-data')
  : path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'cbt-store.json');

// Verify path confinement inside DATA_DIR
if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid store file path resolution');
}

// Runtime session signing secret: prefer SESSION_SECRET, else derive deterministically
// from configured server env vars so split Vercel functions share the exact same key.
function resolveSessionSecret(): string {
  const configured = (process.env.SESSION_SECRET || '').trim();
  if (configured) return configured;
  const fallbackSeed =
    (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim() ||
    (process.env.SUPABASE_JWT_SECRET || '').trim() ||
    (process.env.SUPABASE_ANON_KEY || '').trim() ||
    (process.env.ADMIN_PASSCODE || '').trim();
  if (fallbackSeed) {
    return crypto.createHash('sha256').update(`tpe-session-v1:${fallbackSeed}`).digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = resolveSessionSecret();
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days persistent session

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function constantTimeStringEquals(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export const PASSCODE_ADMIN_USER_ID = '00000000-0000-4000-8000-000000000001';

export function buildPasscodeAdminProfile(): Profile {
  return {
    user_id: PASSCODE_ADMIN_USER_ID,
    full_name: 'Exam Administrator',
    email: 'admin@thephysicaleducation.in',
    role: 'admin',
    created_at: '2026-01-01T00:00:00.000Z',
  };
}

export interface SessionTokenPayload {
  sub: string;
  role: 'student' | 'admin';
  exp: number;
}

export function signSessionToken(profile: Profile): string {
  const payload: SessionTokenPayload = {
    sub: profile.user_id,
    role: profile.role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function validateSafeImageUrl(url: string | null | undefined): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/images/') && !trimmed.includes('..')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    throw new Error('Only https:// URLs or internal asset paths are permitted for question images.');
  } catch {
    throw new Error('Invalid image URL. Provide a valid https:// URL or leave blank.');
  }
}

class CbtStore {
  private state: PersistedData;

  constructor() {
    this.state = this.loadInitialState();
    this.syncSeedUpdates();
  }

  private syncSeedUpdates(): void {
    const seed = createSeedDatabase();
    let changed = false;

    const deprecatedExams = new Set<string>(DEPRECATED_SEED_EXAM_IDS);
    const deprecatedSections = new Set<string>(DEPRECATED_SEED_SECTION_IDS);
    const deprecatedQuestions = new Set<string>(DEPRECATED_SEED_QUESTION_IDS);
    const deprecatedOptions = new Set<string>(DEPRECATED_SEED_OPTION_IDS);
    const deprecatedAttempts = new Set<string>(DEPRECATED_SEED_ATTEMPT_IDS);

    for (const att of this.state.db.exam_attempts) {
      if (deprecatedExams.has(att.exam_id)) {
        deprecatedAttempts.add(att.attempt_id);
      }
    }

    const filterLen = <T>(arr: T[], pred: (item: T) => boolean): T[] => {
      const next = arr.filter(pred);
      if (next.length !== arr.length) changed = true;
      return next;
    };

    this.state.db.attempt_answers = filterLen(
      this.state.db.attempt_answers,
      (a) => !deprecatedAttempts.has(a.attempt_id) && !deprecatedQuestions.has(a.question_id)
    );
    this.state.db.exam_attempts = filterLen(
      this.state.db.exam_attempts,
      (a) => !deprecatedAttempts.has(a.attempt_id) && !deprecatedExams.has(a.exam_id)
    );
    this.state.db.exam_question_map = filterLen(
      this.state.db.exam_question_map,
      (m) => !deprecatedExams.has(m.exam_id) && !deprecatedQuestions.has(m.question_id)
    );
    this.state.db.exam_sections = filterLen(
      this.state.db.exam_sections,
      (s) => !deprecatedExams.has(s.exam_id) && !deprecatedSections.has(s.section_id)
    );
    this.state.db.exams = filterLen(
      this.state.db.exams,
      (e) => !deprecatedExams.has(e.exam_id)
    );
    this.state.db.question_answer_key = filterLen(
      this.state.db.question_answer_key,
      (k) => !deprecatedQuestions.has(k.question_id)
    );
    this.state.db.question_options = filterLen(
      this.state.db.question_options,
      (o) => !deprecatedQuestions.has(o.question_id) && !deprecatedOptions.has(o.option_id)
    );
    this.state.db.questions = filterLen(
      this.state.db.questions,
      (q) => !deprecatedQuestions.has(q.question_id)
    );

    const legacyCatSet = new Set<string>(LEGACY_CATEGORY_IDS);
    const hasLegacyCategories = this.state.db.exam_categories.some(
      (c) =>
        legacyCatSet.has(c.category_id) ||
        (c.category_id === IDS.categories.mockTests && c.category_name === 'Physical Education')
    );

    if (hasLegacyCategories) {
      const mockCat = this.state.db.exam_categories.find(
        (c) => c.category_id === IDS.categories.mockTests
      );
      const mockSeed = seed.exam_categories.find((c) => c.category_id === IDS.categories.mockTests);
      if (mockCat && mockSeed) {
        mockCat.category_name = mockSeed.category_name;
        mockCat.description = mockSeed.description;
      } else if (mockSeed) {
        this.state.db.exam_categories.push(mockSeed);
      }
      for (const exam of this.state.db.exams) {
        if (legacyCatSet.has(exam.category_id)) {
          exam.category_id = exam.exam_name.toLowerCase().includes('history of physical education')
            ? IDS.categories.mockTests
            : IDS.categories.upTgt;
        }
      }
      this.state.db.exam_categories = this.state.db.exam_categories.filter(
        (c) => !legacyCatSet.has(c.category_id)
      );
      changed = true;
    }

    if (!this.state.up_tgt_migrated_v2) {
      const upgradedExamIds = new Set<string>();
      for (const exam of this.state.db.exams) {
        const isHistory = exam.exam_name.toLowerCase().includes('history of physical education');
        const desiredCat = isHistory ? IDS.categories.mockTests : IDS.categories.upTgt;
        if (exam.category_id !== desiredCat) {
          exam.category_id = desiredCat;
          changed = true;
        }
        if (!isHistory) {
          upgradedExamIds.add(exam.exam_id);
        }
      }
      const countsByExam = new Map<string, number>();
      for (const map of this.state.db.exam_question_map) {
        countsByExam.set(map.exam_id, (countsByExam.get(map.exam_id) ?? 0) + 1);
        if (upgradedExamIds.has(map.exam_id) && map.marks === 1 && map.negative_marks === 0.25) {
          map.marks = 3;
          map.negative_marks = 1;
          changed = true;
        }
      }
      for (const exam of this.state.db.exams) {
        if (upgradedExamIds.has(exam.exam_id)) {
          const sum = this.state.db.exam_question_map
            .filter((m) => m.exam_id === exam.exam_id)
            .reduce((acc, m) => acc + Number(m.marks || 0), 0);
          if (sum > 0 && exam.total_marks !== sum) {
            exam.total_marks = sum;
            changed = true;
          }
          const nextInst = exam.instructions
            .replace(/\+1 mark(s)?/gi, '+3 marks')
            .replace(/-0\.25 negative mark(ing)?/gi, '-1 negative marking');
          if (nextInst !== exam.instructions) {
            exam.instructions = nextInst;
            changed = true;
          }
        }
      }
      this.state.up_tgt_migrated_v2 = true;
      changed = true;
    }

    const existingCategoryIds = new Set(this.state.db.exam_categories.map((c) => c.category_id));
    for (const cat of seed.exam_categories) {
      if (!existingCategoryIds.has(cat.category_id)) {
        this.state.db.exam_categories.push(cat);
        changed = true;
      }
    }

    const existingExamsById = new Map(this.state.db.exams.map((e) => [e.exam_id, e]));
    for (const exam of seed.exams) {
      const existingExam = existingExamsById.get(exam.exam_id);
      if (!existingExam) {
        this.state.db.exams.unshift(exam);
        changed = true;
      } else if (
        existingExam.exam_name !== exam.exam_name ||
        existingExam.instructions !== exam.instructions ||
        existingExam.created_at !== exam.created_at
      ) {
        existingExam.exam_name = exam.exam_name;
        existingExam.instructions = exam.instructions;
        existingExam.created_at = exam.created_at;
        changed = true;
      }
    }

    const existingSectionIds = new Set(this.state.db.exam_sections.map((s) => s.section_id));
    for (const sec of seed.exam_sections) {
      if (!existingSectionIds.has(sec.section_id)) {
        this.state.db.exam_sections.push(sec);
        changed = true;
      }
    }

    const existingQuestionIds = new Set(this.state.db.questions.map((q) => q.question_id));
    for (const q of seed.questions) {
      if (!existingQuestionIds.has(q.question_id)) {
        this.state.db.questions.push(q);
        changed = true;
      }
    }

    const existingOptionIds = new Set(this.state.db.question_options.map((o) => o.option_id));
    for (const opt of seed.question_options) {
      if (!existingOptionIds.has(opt.option_id)) {
        this.state.db.question_options.push(opt);
        changed = true;
      }
    }

    const existingKeyIds = new Set(this.state.db.question_answer_key.map((k) => k.question_id));
    for (const key of seed.question_answer_key) {
      if (!existingKeyIds.has(key.question_id)) {
        this.state.db.question_answer_key.push(key);
        changed = true;
      }
    }

    const existingMappings = new Set(
      this.state.db.exam_question_map.map((m) => `${m.exam_id}:${m.question_id}`)
    );
    for (const map of seed.exam_question_map) {
      const composite = `${map.exam_id}:${map.question_id}`;
      if (!existingMappings.has(composite)) {
        this.state.db.exam_question_map.push(map);
        changed = true;
      }
    }

    if (changed) {
      this.persist();
    }
  }

  private loadInitialState(): PersistedData {
    try {
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as PersistedData;
        if (parsed?.db?.exams && Array.isArray(parsed.db.questions)) {
          return parsed;
        }
      }
    } catch {
      // Fall back to clean seed state if store is missing or unreadable
    }
    const fresh: PersistedData = {
      db: createSeedDatabase(),
      credentials: [],
      claimed_admin_user_id: null,
    };
    this.persist(fresh);
    return fresh;
  }

  private persist(data: PersistedData = this.state): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tempPath = `${STORE_PATH}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tempPath, STORE_PATH);
    } catch {
      // Non-fatal in read-only sandboxes; runtime state remains active in memory
    }
  }

  // ---- Auth & Profiles (Table 1: profiles) ----

  public getProfileById(userId: string): Profile | null {
    if (userId === PASSCODE_ADMIN_USER_ID && Boolean(process.env.ADMIN_PASSCODE?.trim())) {
      return buildPasscodeAdminProfile();
    }
    return this.state.db.profiles.find((p) => p.user_id === userId) ?? null;
  }

  public getProfileByEmail(email: string): Profile | null {
    const normalized = email.trim().toLowerCase();
    return this.state.db.profiles.find((p) => p.email.toLowerCase() === normalized) ?? null;
  }

  public updateProfileName(userId: string, fullName: string): Profile {
    const profile = this.state.db.profiles.find((p) => p.user_id === userId);
    if (!profile) throw new Error('Profile not found.');
    profile.full_name = fullName.trim();
    this.persist();
    return profile;
  }

  public listPracticeTopics(): Array<{ topic: string; count: number }> {
    const counts = new Map<string, number>();
    for (const q of this.state.db.questions) {
      if (!q.is_active) continue;
      const t = q.topic.trim() || 'General';
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([topic, count]) => ({ topic, count }))
      .sort((a, b) => b.count - a.count);
  }

  public getDemoStudentProfile(): Profile {
    let rahul = this.getProfileById(IDS.users.rahul);
    if (!rahul) {
      rahul = {
        user_id: IDS.users.rahul,
        full_name: 'Rahul Sharma',
        email: 'student@thephysicaleducation.in',
        role: 'student',
        created_at: new Date().toISOString(),
      };
      this.state.db.profiles.push(rahul);
      this.persist();
    }
    return rahul;
  }

  public registerStudent(fullName: string, email: string, password: string): Profile {
    const normalizedEmail = email.trim().toLowerCase();
    if (this.getProfileByEmail(normalizedEmail)) {
      throw new Error('An account with this email already exists.');
    }
    const profile: Profile = {
      user_id: crypto.randomUUID(),
      full_name: fullName.trim(),
      email: normalizedEmail,
      role: 'student',
      created_at: new Date().toISOString(),
    };
    this.state.db.profiles.push(profile);
    this.state.credentials.push({
      user_id: profile.user_id,
      password_hash: hashPassword(password),
    });
    this.persist();
    return profile;
  }

  public ensureProfile(profile: Profile): Profile {
    const existing = this.state.db.profiles.find((p) => p.user_id === profile.user_id);
    if (existing) return existing;
    this.state.db.profiles.push({ ...profile });
    this.persist();
    return profile;
  }

  public loginWithPassword(email: string, password: string): Profile | null {
    const profile = this.getProfileByEmail(email);
    if (!profile) return null;
    const cred = this.state.credentials.find((c) => c.user_id === profile.user_id);
    if (!cred) return null;
    if (!verifyPassword(password, cred.password_hash)) return null;
    return profile;
  }

  public getAdminAuthStatus(): { configured: boolean; mode: 'env_passcode' | 'claimed_password' | 'claim_required' } {
    if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
      return { configured: true, mode: 'env_passcode' };
    }
    if (this.state.claimed_admin_user_id) {
      return { configured: true, mode: 'claimed_password' };
    }
    return { configured: false, mode: 'claim_required' };
  }

  public claimFirstRunAdmin(fullName: string, email: string, password: string): Profile {
    const status = this.getAdminAuthStatus();
    if (status.mode !== 'claim_required') {
      throw new Error('Admin account has already been configured.');
    }
    const normalizedEmail = email.trim().toLowerCase();
    const existing = this.getProfileByEmail(normalizedEmail);
    if (existing) {
      throw new Error('That email is already registered. Choose a dedicated admin email.');
    }
    const profile: Profile = {
      user_id: crypto.randomUUID(),
      full_name: fullName.trim(),
      email: normalizedEmail,
      role: 'admin',
      created_at: new Date().toISOString(),
    };
    this.state.db.profiles.push(profile);
    this.state.credentials.push({
      user_id: profile.user_id,
      password_hash: hashPassword(password),
    });
    this.state.claimed_admin_user_id = profile.user_id;
    this.persist();
    return profile;
  }

  public loginAdminWithPasscode(passcode: string): Profile | null {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (!envPasscode) return null;
    if (!constantTimeStringEquals(passcode, envPasscode)) {
      return null;
    }
    let adminProfile = this.state.db.profiles.find((p) => p.user_id === PASSCODE_ADMIN_USER_ID);
    if (!adminProfile) {
      adminProfile = buildPasscodeAdminProfile();
      // Remove legacy random-UUID passcode admin rows so sessions stay deterministic across serverless functions
      this.state.db.profiles = this.state.db.profiles.filter(
        (p) =>
          !(
            p.role === 'admin' &&
            p.user_id !== this.state.claimed_admin_user_id &&
            (p.email === 'admin@thephysicaleducation.in' || p.email === 'admin@kinesiscbt.edu')
          )
      );
      this.state.db.profiles.push(adminProfile);
      this.persist();
    }
    return { ...adminProfile };
  }

  // ---- Categories & Exam Catalog (Tables 2, 3, 4, 8) ----

  public listCategories(): ExamCategory[] {
    return [...this.state.db.exam_categories].sort((a, b) =>
      a.category_name.localeCompare(b.category_name)
    );
  }

  public createCategory(name: string, description: string): ExamCategory {
    const cleanName = name.trim().slice(0, 120);
    if (cleanName.length < 2) {
      throw new Error('Category name must be at least 2 characters.');
    }
    const exists = this.state.db.exam_categories.some(
      (c) => c.category_name.toLowerCase() === cleanName.toLowerCase()
    );
    if (exists) {
      throw new Error(`Category "${cleanName}" already exists.`);
    }
    const category: ExamCategory = {
      category_id: crypto.randomUUID(),
      category_name: cleanName,
      description: description.trim().slice(0, 400),
    };
    this.state.db.exam_categories.push(category);
    this.persist();
    return category;
  }

  public updateCategory(
    categoryId: string,
    patch: { category_name?: string; description?: string }
  ): ExamCategory {
    const cat = this.state.db.exam_categories.find((c) => c.category_id === categoryId);
    if (!cat) throw new Error('Category not found.');
    if (typeof patch.category_name === 'string') {
      const cleanName = patch.category_name.trim().slice(0, 120);
      if (cleanName.length < 2) {
        throw new Error('Category name must be at least 2 characters.');
      }
      const dup = this.state.db.exam_categories.some(
        (c) =>
          c.category_id !== categoryId &&
          c.category_name.toLowerCase() === cleanName.toLowerCase()
      );
      if (dup) throw new Error(`Category "${cleanName}" already exists.`);
      cat.category_name = cleanName;
    }
    if (typeof patch.description === 'string') {
      cat.description = patch.description.trim().slice(0, 400);
    }
    this.persist();
    return { ...cat };
  }

  public deleteCategory(
    categoryId: string,
    reassignToCategoryId?: string | null
  ): { reassigned_exams: number } {
    const exists = this.state.db.exam_categories.some((c) => c.category_id === categoryId);
    if (!exists) throw new Error('Category not found.');
    const linked = this.state.db.exams.filter((e) => e.category_id === categoryId);
    let reassigned = 0;
    if (linked.length > 0) {
      const targetId = (reassignToCategoryId || '').trim();
      if (!targetId || targetId === categoryId) {
        throw new Error(
          `This category has ${linked.length} mock test(s). Select another category to move them into before deleting.`
        );
      }
      const targetExists = this.state.db.exam_categories.some((c) => c.category_id === targetId);
      if (!targetExists) {
        throw new Error('Selected destination category does not exist.');
      }
      for (const exam of linked) {
        exam.category_id = targetId;
        reassigned += 1;
      }
    }
    this.state.db.exam_categories = this.state.db.exam_categories.filter(
      (c) => c.category_id !== categoryId
    );
    this.persist();
    return { reassigned_exams: reassigned };
  }

  public bulkUpdateExamsCategory(examIds: string[], categoryId: string): number {
    const targetExists = this.state.db.exam_categories.some((c) => c.category_id === categoryId);
    if (!targetExists) throw new Error('Selected category does not exist.');
    const idSet = new Set(examIds);
    let updated = 0;
    for (const exam of this.state.db.exams) {
      if (idSet.has(exam.exam_id)) {
        exam.category_id = categoryId;
        updated += 1;
      }
    }
    if (updated > 0) this.persist();
    return updated;
  }

  public buildExamCatalogItem(exam: Exam): ExamCatalogItem {
    const category = this.state.db.exam_categories.find((c) => c.category_id === exam.category_id);
    const sections = this.state.db.exam_sections
      .filter((s) => s.exam_id === exam.exam_id)
      .sort((a, b) => a.section_order - b.section_order);
    const questionCount = this.state.db.exam_question_map.filter((m) => m.exam_id === exam.exam_id).length;

    return {
      ...exam,
      category_name: category?.category_name ?? 'Uncategorized',
      section_count: sections.length,
      question_count: questionCount,
      sections,
    };
  }

  public listExams(includeUnpublished: boolean): ExamCatalogItem[] {
    return this.state.db.exams
      .filter((e) => includeUnpublished || e.is_published)
      .map((e) => this.buildExamCatalogItem(e));
  }

  // ---- Active Exam & Attempts (Tables 5, 6, 8, 9, 10 — NEVER exposes Table 7!) ----

  private buildActiveQuestions(examId: string): ActiveExamQuestion[] {
    const sectionLookup = new Map<string, ExamSection>();
    for (const sec of this.state.db.exam_sections) {
      if (sec.exam_id === examId) sectionLookup.set(sec.section_id, sec);
    }

    const mappings = this.state.db.exam_question_map
      .filter((m) => m.exam_id === examId)
      .sort((a, b) => a.question_number - b.question_number);

    const results: ActiveExamQuestion[] = [];
    for (const mapping of mappings) {
      const q = this.state.db.questions.find((item) => item.question_id === mapping.question_id);
      if (!q) continue;
      const options = this.state.db.question_options
        .filter((o) => o.question_id === q.question_id)
        .sort((a, b) => a.option_order - b.option_order);
      results.push({
        question_id: q.question_id,
        question_number: mapping.question_number,
        section_id: mapping.section_id,
        section_name: sectionLookup.get(mapping.section_id)?.section_name ?? 'General',
        question_text: q.question_text,
        question_type: q.question_type,
        image_url: q.image_url,
        topic: q.topic,
        difficulty: q.difficulty,
        marks: mapping.marks,
        negative_marks: mapping.negative_marks,
        options,
        stimulus: QUESTION_STIMULI[q.question_id] ?? null,
      });
    }
    return results;
  }

  public startOrResumeAttempt(userId: string, examId: string, forceNew = false): AttemptSessionPayload {
    const exam = this.state.db.exams.find((e) => e.exam_id === examId);
    if (!exam || !exam.is_published) {
      throw new Error('Exam not found or not currently published.');
    }

    let attempt: ExamAttempt | undefined;
    if (!forceNew) {
      attempt = this.state.db.exam_attempts.find(
        (a) => a.user_id === userId && a.exam_id === examId && a.status === 'in_progress'
      );
    }

    if (!attempt) {
      attempt = {
        attempt_id: crypto.randomUUID(),
        user_id: userId,
        exam_id: examId,
        started_at: new Date().toISOString(),
        submitted_at: null,
        status: 'in_progress',
        score: null,
        correct_count: null,
        incorrect_count: null,
        unanswered_count: null,
      };
      this.state.db.exam_attempts.push(attempt);
      this.persist();
    }

    return this.buildAttemptSession(attempt);
  }

  private buildAttemptSession(attempt: ExamAttempt): AttemptSessionPayload {
    const exam = this.state.db.exams.find((e) => e.exam_id === attempt.exam_id);
    if (!exam) throw new Error('Exam record not found.');

    const answersMap: Record<string, AttemptAnswer> = {};
    for (const ans of this.state.db.attempt_answers) {
      if (ans.attempt_id === attempt.attempt_id) {
        answersMap[ans.question_id] = ans;
      }
    }

    return {
      attempt,
      exam: this.buildExamCatalogItem(exam),
      questions: this.buildActiveQuestions(exam.exam_id),
      answers: answersMap,
      server_time: new Date().toISOString(),
    };
  }

  public getAttemptSession(attemptId: string, userId: string, isAdmin: boolean): AttemptSessionPayload {
    const attempt = this.state.db.exam_attempts.find((a) => a.attempt_id === attemptId);
    if (!attempt) throw new Error('Attempt not found.');
    if (!isAdmin && attempt.user_id !== userId) {
      throw new Error('Forbidden: You can only access your own exam attempts.');
    }
    return this.buildAttemptSession(attempt);
  }

  public upsertAttemptAnswer(
    attemptId: string,
    userId: string,
    questionId: string,
    selectedOptionId: string | null,
    markedForReview: boolean
  ): AttemptAnswer {
    const attempt = this.state.db.exam_attempts.find((a) => a.attempt_id === attemptId);
    if (!attempt) throw new Error('Attempt not found.');
    if (attempt.user_id !== userId) {
      throw new Error('Forbidden: Attempt belongs to another user.');
    }
    if (attempt.status !== 'in_progress') {
      throw new Error('This attempt has already been submitted and locked.');
    }

    // Verify question belongs to this exam
    const mapped = this.state.db.exam_question_map.find(
      (m) => m.exam_id === attempt.exam_id && m.question_id === questionId
    );
    if (!mapped) {
      throw new Error('Question does not belong to this exam.');
    }

    // Verify option belongs to this question when non-null
    if (selectedOptionId !== null) {
      const validOpt = this.state.db.question_options.find(
        (o) => o.option_id === selectedOptionId && o.question_id === questionId
      );
      if (!validOpt) {
        throw new Error('Selected option does not belong to this question.');
      }
    }

    const updatedAt = new Date().toISOString();
    const existingIdx = this.state.db.attempt_answers.findIndex(
      (a) => a.attempt_id === attemptId && a.question_id === questionId
    );

    const record: AttemptAnswer = {
      attempt_id: attemptId,
      question_id: questionId,
      selected_option_id: selectedOptionId,
      marked_for_review: Boolean(markedForReview),
      updated_at: updatedAt,
    };

    if (existingIdx >= 0) {
      this.state.db.attempt_answers[existingIdx] = record;
    } else {
      this.state.db.attempt_answers.push(record);
    }

    this.persist();
    return record;
  }

  // ---- Server-Side Protected Scoring (Accesses Table 7: question_answer_key) ----

  public submitAttempt(attemptId: string, userId: string): AttemptReviewPayload {
    const attempt = this.state.db.exam_attempts.find((a) => a.attempt_id === attemptId);
    if (!attempt) throw new Error('Attempt not found.');
    if (attempt.user_id !== userId) {
      throw new Error('Forbidden: You can only submit your own exam attempt.');
    }

    if (attempt.status !== 'submitted') {
      const mappings = this.state.db.exam_question_map.filter((m) => m.exam_id === attempt.exam_id);
      let score = 0;
      let correctCount = 0;
      let incorrectCount = 0;
      let unansweredCount = 0;

      for (const mapping of mappings) {
        const answer = this.state.db.attempt_answers.find(
          (a) => a.attempt_id === attemptId && a.question_id === mapping.question_id
        );
        const key = this.state.db.question_answer_key.find((k) => k.question_id === mapping.question_id);

        if (!answer || !answer.selected_option_id) {
          unansweredCount += 1;
        } else if (key && answer.selected_option_id === key.correct_option_id) {
          correctCount += 1;
          score += mapping.marks;
        } else {
          incorrectCount += 1;
          score -= mapping.negative_marks;
        }
      }

      attempt.status = 'submitted';
      attempt.submitted_at = new Date().toISOString();
      attempt.score = Number(score.toFixed(2));
      attempt.correct_count = correctCount;
      attempt.incorrect_count = incorrectCount;
      attempt.unanswered_count = unansweredCount;
      this.persist();
    }

    return this.getAttemptReview(attemptId, userId, false);
  }

  public getAttemptReview(attemptId: string, userId: string, isAdmin: boolean): AttemptReviewPayload {
    const attempt = this.state.db.exam_attempts.find((a) => a.attempt_id === attemptId);
    if (!attempt) throw new Error('Attempt not found.');
    if (!isAdmin && attempt.user_id !== userId) {
      throw new Error('Forbidden: You can only view your own attempt review.');
    }
    if (attempt.status !== 'submitted') {
      throw new Error('Answer key review is locked until the exam attempt is submitted.');
    }

    const exam = this.state.db.exams.find((e) => e.exam_id === attempt.exam_id);
    if (!exam) throw new Error('Exam not found.');

    const activeQuestions = this.buildActiveQuestions(exam.exam_id);
    const examCatalog = this.buildExamCatalogItem(exam);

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
      const answer = this.state.db.attempt_answers.find(
        (a) => a.attempt_id === attemptId && a.question_id === q.question_id
      );
      const key = this.state.db.question_answer_key.find((k) => k.question_id === q.question_id);
      const selectedId = answer?.selected_option_id ?? null;
      const correctId = key?.correct_option_id ?? '';
      const isCorrect = selectedId !== null && selectedId === correctId;
      let marksAwarded = 0;
      if (selectedId !== null) {
        marksAwarded = isCorrect ? q.marks : -q.negative_marks;
      }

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
      attempt,
      exam: examCatalog,
      section_performance: Array.from(sectionStats.values()),
      questions: reviewQuestions,
    };
  }

  public listUserAttempts(userId: string): AttemptHistoryItem[] {
    return this.state.db.exam_attempts
      .filter((a) => a.user_id === userId)
      .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
      .map((a) => {
        const exam = this.state.db.exams.find((e) => e.exam_id === a.exam_id);
        const category = exam
          ? this.state.db.exam_categories.find((c) => c.category_id === exam.category_id)
          : undefined;
        const questionCount = this.state.db.exam_question_map.filter((m) => m.exam_id === a.exam_id).length;
        return {
          ...a,
          exam_name: exam?.exam_name ?? 'Archived Exam',
          category_name: category?.category_name ?? 'General',
          total_marks: exam?.total_marks ?? 0,
          duration_minutes: exam?.duration_minutes ?? 0,
          question_count: questionCount,
        };
      });
  }

  // ---- Blueprint Telemetry & Admin Studio ----

  public getTableRowCounts(): TableRowCounts {
    return {
      profiles: this.state.db.profiles.length,
      exam_categories: this.state.db.exam_categories.length,
      exams: this.state.db.exams.length,
      exam_sections: this.state.db.exam_sections.length,
      questions: this.state.db.questions.length,
      question_options: this.state.db.question_options.length,
      question_answer_key: this.state.db.question_answer_key.length,
      exam_question_map: this.state.db.exam_question_map.length,
      exam_attempts: this.state.db.exam_attempts.length,
      attempt_answers: this.state.db.attempt_answers.length,
    };
  }

  public getAdminOverview(): AdminOverviewPayload {
    const recent = [...this.state.db.exam_attempts]
      .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
      .slice(0, 20)
      .map((a) => {
        const student = this.state.db.profiles.find((p) => p.user_id === a.user_id);
        const exam = this.state.db.exams.find((e) => e.exam_id === a.exam_id);
        return {
          ...a,
          student_name: student?.full_name ?? 'Unknown Student',
          student_email: student?.email ?? '',
          exam_name: exam?.exam_name ?? 'Unknown Exam',
          total_marks: exam?.total_marks ?? 0,
        };
      });

    return {
      counts: this.getTableRowCounts(),
      recent_attempts: recent,
    };
  }

  public listAdminQuestions(): AdminQuestionRecord[] {
    return [...this.state.db.questions]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((q) => {
        const options = this.state.db.question_options
          .filter((o) => o.question_id === q.question_id)
          .sort((a, b) => a.option_order - b.option_order);
        const answerKey = this.state.db.question_answer_key.find((k) => k.question_id === q.question_id) ?? {
          question_id: q.question_id,
          correct_option_id: '',
          explanation: '',
        };
        const usedIn = this.state.db.exam_question_map
          .filter((m) => m.question_id === q.question_id)
          .map((m) => {
            const exam = this.state.db.exams.find((e) => e.exam_id === m.exam_id);
            return {
              exam_id: m.exam_id,
              exam_name: exam?.exam_name ?? 'Exam',
              question_number: m.question_number,
              marks: m.marks,
            };
          });
        return {
          ...q,
          options,
          answer_key: answerKey,
          used_in_exams: usedIn,
        };
      });
  }

  public createAdminQuestion(input: {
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
  }): AdminQuestionRecord {
    const safeImg = validateSafeImageUrl(input.image_url);
    const questionId = crypto.randomUUID();
    const now = new Date().toISOString();

    const newQuestion: Question = {
      question_id: questionId,
      question_text: input.question_text.trim(),
      question_type: input.question_type,
      image_url: safeImg,
      topic: input.topic.trim(),
      difficulty: input.difficulty,
      is_active: true,
      created_at: now,
    };

    const newOptions: QuestionOption[] = input.options.map((text, idx) => ({
      option_id: crypto.randomUUID(),
      question_id: questionId,
      option_text: text.trim(),
      option_order: idx + 1,
    }));

    const correctOption = newOptions[input.correct_index];
    if (!correctOption) {
      throw new Error('Correct option index must be between 0 and 3.');
    }

    const answerKey: QuestionAnswerKey = {
      question_id: questionId,
      correct_option_id: correctOption.option_id,
      explanation: input.explanation.trim(),
    };

    this.state.db.questions.push(newQuestion);
    this.state.db.question_options.push(...newOptions);
    this.state.db.question_answer_key.push(answerKey);

    if (input.assign_exam_id && input.assign_section_id) {
      this.mapQuestionToExamInternal({
        exam_id: input.assign_exam_id,
        question_id: questionId,
        section_id: input.assign_section_id,
        marks: input.marks ?? 3,
        negative_marks: input.negative_marks ?? 1,
      });
    }

    this.persist();
    return this.listAdminQuestions().find((q) => q.question_id === questionId)!;
  }

  public mapQuestionToExam(input: {
    exam_id: string;
    question_id: string;
    section_id: string;
    marks: number;
    negative_marks: number;
  }): ExamQuestionMap {
    const mapping = this.mapQuestionToExamInternal(input);
    this.persist();
    return mapping;
  }

  private mapQuestionToExamInternal(input: {
    exam_id: string;
    question_id: string;
    section_id: string;
    marks: number;
    negative_marks: number;
  }): ExamQuestionMap {
    const exam = this.state.db.exams.find((e) => e.exam_id === input.exam_id);
    if (!exam) throw new Error('Target exam not found.');
    const section = this.state.db.exam_sections.find(
      (s) => s.section_id === input.section_id && s.exam_id === input.exam_id
    );
    if (!section) throw new Error('Target section does not belong to this exam.');
    const question = this.state.db.questions.find((q) => q.question_id === input.question_id);
    if (!question) throw new Error('Question not found.');

    const existing = this.state.db.exam_question_map.find(
      (m) => m.exam_id === input.exam_id && m.question_id === input.question_id
    );
    if (existing) {
      throw new Error('This question is already assigned to the selected exam.');
    }

    const currentMaxNum = this.state.db.exam_question_map
      .filter((m) => m.exam_id === input.exam_id)
      .reduce((max, item) => Math.max(max, item.question_number), 0);

    const mapping: ExamQuestionMap = {
      exam_id: input.exam_id,
      question_id: input.question_id,
      section_id: input.section_id,
      question_number: currentMaxNum + 1,
      marks: Number(input.marks),
      negative_marks: Number(input.negative_marks),
    };

    this.state.db.exam_question_map.push(mapping);
    exam.total_marks = Number(
      this.state.db.exam_question_map
        .filter((m) => m.exam_id === input.exam_id)
        .reduce((sum, item) => sum + item.marks, 0)
        .toFixed(2)
    );
    return mapping;
  }

  public createAdminExam(input: {
    category_id: string;
    exam_name: string;
    duration_minutes: number;
    instructions: string;
    sections: string[];
    is_published: boolean;
  }): ExamCatalogItem {
    const category = this.state.db.exam_categories.find((c) => c.category_id === input.category_id);
    if (!category) throw new Error('Selected exam category does not exist.');

    const examId = crypto.randomUUID();
    const exam: Exam = {
      exam_id: examId,
      category_id: input.category_id,
      exam_name: input.exam_name.trim(),
      duration_minutes: Math.max(5, Math.min(300, Math.round(input.duration_minutes))),
      total_marks: 0,
      instructions: input.instructions.trim(),
      is_published: Boolean(input.is_published),
      created_at: new Date().toISOString(),
    };
    this.state.db.exams.push(exam);

    const cleanSections = input.sections.map((s) => s.trim()).filter(Boolean);
    const finalSections = cleanSections.length > 0 ? cleanSections : ['General Physical Education'];
    finalSections.forEach((name, idx) => {
      this.state.db.exam_sections.push({
        section_id: crypto.randomUUID(),
        exam_id: examId,
        section_name: name,
        section_order: idx + 1,
      });
    });

    this.persist();
    return this.buildExamCatalogItem(exam);
  }

  public toggleExamPublished(examId: string, isPublished: boolean): ExamCatalogItem {
    const exam = this.state.db.exams.find((e) => e.exam_id === examId);
    if (!exam) throw new Error('Exam not found.');
    exam.is_published = Boolean(isPublished);
    this.persist();
    return this.buildExamCatalogItem(exam);
  }

  public listPracticeQuestions(topic: string): Array<Question & { options: QuestionOption[] }> {
    return this.state.db.questions
      .filter((q) => q.is_active && q.topic.toLowerCase() === topic.trim().toLowerCase())
      .map((q) => ({
        ...q,
        options: this.state.db.question_options
          .filter((o) => o.question_id === q.question_id)
          .sort((a, b) => a.option_order - b.option_order),
      }));
  }

  public checkPracticeAnswer(
    questionId: string,
    selectedOptionId: string
  ): { is_correct: boolean; correct_option_id: string; explanation: string } {
    const key = this.state.db.question_answer_key.find((k) => k.question_id === questionId);
    if (!key) throw new Error('Answer key not found for this question.');
    const validOpt = this.state.db.question_options.find(
      (o) => o.option_id === selectedOptionId && o.question_id === questionId
    );
    if (!validOpt) throw new Error('Selected option does not belong to this question.');
    return {
      is_correct: key.correct_option_id === selectedOptionId,
      correct_option_id: key.correct_option_id,
      explanation: key.explanation,
    };
  }

  public updateAdminQuestion(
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
  ): AdminQuestionRecord {
    const q = this.state.db.questions.find((item) => item.question_id === questionId);
    if (!q) throw new Error('Question not found.');
    if (input.question_text !== undefined) q.question_text = input.question_text.trim();
    if (input.question_type !== undefined) q.question_type = input.question_type;
    if (input.image_url !== undefined) q.image_url = input.image_url?.trim() || null;
    if (input.topic !== undefined) q.topic = input.topic.trim();
    if (input.difficulty !== undefined) q.difficulty = input.difficulty;
    if (input.is_active !== undefined) q.is_active = Boolean(input.is_active);

    const opts = this.state.db.question_options
      .filter((o) => o.question_id === questionId)
      .sort((a, b) => a.option_order - b.option_order);
    if (input.options && input.options.length === 4) {
      opts.forEach((opt, idx) => {
        opt.option_text = input.options![idx].trim();
      });
    }
    const key = this.state.db.question_answer_key.find((k) => k.question_id === questionId);
    if (key) {
      if (typeof input.correct_index === 'number' && opts[input.correct_index]) {
        key.correct_option_id = opts[input.correct_index].option_id;
      }
      if (input.explanation !== undefined) {
        key.explanation = input.explanation.trim();
      }
    }
    this.persist();
    const updated = this.listAdminQuestions().find((item) => item.question_id === questionId);
    if (!updated) throw new Error('Question not found after update.');
    return updated;
  }

  public listAllProfilesAndAttempts(): {
    profiles: Profile[];
    attempts: Array<ExamAttempt & { exam_name: string; total_marks: number }>;
  } {
    const attempts = this.state.db.exam_attempts.map((a) => {
      const ex = this.state.db.exams.find((e) => e.exam_id === a.exam_id);
      return {
        ...a,
        exam_name: ex?.exam_name ?? 'Exam',
        total_marks: ex?.total_marks ?? 0,
      };
    });
    return {
      profiles: [...this.state.db.profiles],
      attempts,
    };
  }

  public getExamAttemptCount(examId: string): number {
    return this.state.db.exam_attempts.filter((a) => a.exam_id === examId).length;
  }

  public updateAdminExamAndQuestions(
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
  ): ExamCatalogItem {
    const exam = this.state.db.exams.find((e) => e.exam_id === examId);
    if (!exam) throw new Error('Exam not found.');
    if (input.exam_name !== undefined) exam.exam_name = input.exam_name.trim();
    if (input.category_id !== undefined) exam.category_id = input.category_id;
    if (input.duration_minutes !== undefined) exam.duration_minutes = input.duration_minutes;
    if (input.instructions !== undefined) exam.instructions = input.instructions.trim();
    if (input.is_published !== undefined) exam.is_published = Boolean(input.is_published);

    if (Array.isArray(input.question_ids)) {
      const sections = this.state.db.exam_sections
        .filter((s) => s.exam_id === examId)
        .sort((a, b) => a.section_order - b.section_order);
      let defaultSectionId = sections[0]?.section_id;
      if (!defaultSectionId) {
        defaultSectionId = crypto.randomUUID();
        this.state.db.exam_sections.push({
          section_id: defaultSectionId,
          exam_id: examId,
          section_name: 'General Physical Education',
          section_order: 1,
        });
      }
      this.state.db.exam_question_map = this.state.db.exam_question_map.filter((m) => m.exam_id !== examId);
      const uniqueIds = Array.from(new Set(input.question_ids));
      const marks = input.marks && input.marks > 0 ? input.marks : 3;
      const negMarks = input.negative_marks !== undefined && input.negative_marks >= 0 ? input.negative_marks : 1;
      uniqueIds.forEach((qid, idx) => {
        this.state.db.exam_question_map.push({
          exam_id: examId,
          question_id: qid,
          section_id: sections[idx % Math.max(1, sections.length)]?.section_id ?? defaultSectionId!,
          question_number: idx + 1,
          marks,
          negative_marks: negMarks,
        });
      });
      exam.total_marks = Number((uniqueIds.length * marks).toFixed(2));
    } else if (input.marks !== undefined || input.negative_marks !== undefined) {
      const mapped = this.state.db.exam_question_map.filter((m) => m.exam_id === examId);
      let sumMarks = 0;
      for (const m of mapped) {
        if (input.marks !== undefined && input.marks > 0) m.marks = input.marks;
        if (input.negative_marks !== undefined && input.negative_marks >= 0) {
          m.negative_marks = input.negative_marks;
        }
        sumMarks += Number(m.marks);
      }
      exam.total_marks = Number(sumMarks.toFixed(2));
    }

    this.persist();
    return this.buildExamCatalogItem(exam);
  }

  public getExamMappedQuestionIds(examId: string): string[] {
    return this.state.db.exam_question_map
      .filter((m) => m.exam_id === examId)
      .sort((a, b) => a.question_number - b.question_number)
      .map((m) => m.question_id);
  }

  public getAttemptHeader(
    attemptId: string,
    userId: string,
    isAdmin: boolean
  ): {
    attempt: ExamAttempt;
    duration_minutes: number;
    is_published: boolean;
    first_question_id: string | null;
    question_ids: Set<string>;
    existing_answer: AttemptAnswer | null;
  } {
    const attempt = this.state.db.exam_attempts.find((a) => a.attempt_id === attemptId);
    if (!attempt) throw new Error('Attempt not found.');
    if (!isAdmin && attempt.user_id !== userId) {
      throw new Error('Forbidden: You can only access your own exam attempts.');
    }
    const exam = this.state.db.exams.find((e) => e.exam_id === attempt.exam_id);
    if (!exam) throw new Error('Exam record not found.');
    const mapped = this.state.db.exam_question_map
      .filter((m) => m.exam_id === exam.exam_id)
      .sort((a, b) => a.question_number - b.question_number);
    return {
      attempt,
      duration_minutes: exam.duration_minutes,
      is_published: exam.is_published,
      first_question_id: mapped[0]?.question_id ?? null,
      question_ids: new Set(mapped.map((m) => m.question_id)),
      existing_answer: null,
    };
  }

  public getSingleAttemptAnswer(attemptId: string, questionId: string): AttemptAnswer | null {
    return (
      this.state.db.attempt_answers.find(
        (a) => a.attempt_id === attemptId && a.question_id === questionId
      ) ?? null
    );
  }

  public deleteAdminExam(examId: string): void {
    const attemptIds = new Set(
      this.state.db.exam_attempts.filter((a) => a.exam_id === examId).map((a) => a.attempt_id)
    );
    this.state.db.attempt_answers = this.state.db.attempt_answers.filter(
      (a) => !attemptIds.has(a.attempt_id)
    );
    this.state.db.exam_attempts = this.state.db.exam_attempts.filter((a) => a.exam_id !== examId);
    this.state.db.exam_question_map = this.state.db.exam_question_map.filter(
      (m) => m.exam_id !== examId
    );
    this.state.db.exam_sections = this.state.db.exam_sections.filter((s) => s.exam_id !== examId);
    this.state.db.exams = this.state.db.exams.filter((e) => e.exam_id !== examId);
    this.persist();
  }

  public deleteAdminQuestion(questionId: string): void {
    this.state.db.attempt_answers = this.state.db.attempt_answers.filter(
      (a) => a.question_id !== questionId
    );
    this.state.db.exam_question_map = this.state.db.exam_question_map.filter(
      (m) => m.question_id !== questionId
    );
    this.state.db.question_answer_key = this.state.db.question_answer_key.filter(
      (k) => k.question_id !== questionId
    );
    this.state.db.question_options = this.state.db.question_options.filter(
      (o) => o.question_id !== questionId
    );
    this.state.db.questions = this.state.db.questions.filter((q) => q.question_id !== questionId);
    this.persist();
  }

  public bulkImportJsonPaper(input: {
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
  }): {
    exam: ExamCatalogItem | null;
    created_question_ids: string[];
    imported_count: number;
  } {
    const now = new Date().toISOString();
    let examId: string | null = input.target_exam_id ?? null;
    let sectionMap = new Map<string, string>();
    let existingMaxQNum = 0;

    if (input.exam) {
      examId = crypto.randomUUID();
      const newExam: Exam = {
        exam_id: examId,
        category_id: input.exam.category_id,
        exam_name: input.exam.exam_name.trim(),
        duration_minutes: Math.max(5, Math.min(300, Math.round(input.exam.duration_minutes))),
        total_marks: 0,
        instructions: input.exam.instructions.trim(),
        is_published: Boolean(input.exam.is_published),
        created_at: now,
      };
      this.state.db.exams.push(newExam);

      const sectionNames = Array.from(
        new Set(
          input.questions.map((q) => (q.section_name || 'Section I').trim() || 'Section I')
        )
      );
      sectionNames.forEach((secName, idx) => {
        const secId = crypto.randomUUID();
        sectionMap.set(secName.toLowerCase(), secId);
        this.state.db.exam_sections.push({
          section_id: secId,
          exam_id: examId!,
          section_name: secName,
          section_order: idx + 1,
        });
      });
    } else if (examId) {
      const existingSections = this.state.db.exam_sections
        .filter((s) => s.exam_id === examId)
        .sort((a, b) => a.section_order - b.section_order);
      for (const s of existingSections) {
        sectionMap.set(s.section_name.toLowerCase(), s.section_id);
      }
      if (existingSections.length === 0) {
        const secId = crypto.randomUUID();
        sectionMap.set('section i', secId);
        this.state.db.exam_sections.push({
          section_id: secId,
          exam_id: examId,
          section_name: 'Section I',
          section_order: 1,
        });
      }
      existingMaxQNum = this.state.db.exam_question_map
        .filter((m) => m.exam_id === examId)
        .reduce((max, m) => Math.max(max, m.question_number), 0);
    }

    const createdIds: string[] = [];
    let addedMarks = 0;

    input.questions.forEach((item, idx) => {
      const qId = crypto.randomUUID();
      createdIds.push(qId);
      const safeImg = validateSafeImageUrl(item.image_url);

      this.state.db.questions.push({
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
      this.state.db.question_options.push(...opts);

      const correctOpt = opts[item.correct_index] ?? opts[0];
      this.state.db.question_answer_key.push({
        question_id: qId,
        correct_option_id: correctOpt.option_id,
        explanation: item.explanation.trim() || 'Reference answer key verified.',
      });

      if (examId) {
        const secKey = (item.section_name || 'Section I').trim().toLowerCase();
        let secId = sectionMap.get(secKey);
        if (!secId) {
          secId = crypto.randomUUID();
          sectionMap.set(secKey, secId);
          this.state.db.exam_sections.push({
            section_id: secId,
            exam_id: examId,
            section_name: (item.section_name || 'Section I').trim(),
            section_order: sectionMap.size,
          });
        }
        this.state.db.exam_question_map.push({
          exam_id: examId,
          question_id: qId,
          section_id: secId,
          question_number: existingMaxQNum + idx + 1,
          marks: item.marks,
          negative_marks: item.negative_marks,
        });
        addedMarks += item.marks;
      }
    });

    let examCatalog: ExamCatalogItem | null = null;
    if (examId) {
      const exam = this.state.db.exams.find((e) => e.exam_id === examId);
      if (exam) {
        exam.total_marks = Number(
          (this.state.db.exam_question_map
            .filter((m) => m.exam_id === examId)
            .reduce((sum, m) => sum + Number(m.marks), 0)).toFixed(2)
        );
        examCatalog = this.buildExamCatalogItem(exam);
      }
    }

    void addedMarks;
    this.persist();
    return {
      exam: examCatalog,
      created_question_ids: createdIds,
      imported_count: createdIds.length,
    };
  }
}

let lazyCbtStore: CbtStore | null = null;

export function getCbtStore(): CbtStore {
  if (!lazyCbtStore) {
    lazyCbtStore = new CbtStore();
  }
  return lazyCbtStore;
}

export const cbtStore: CbtStore = new Proxy({} as CbtStore, {
  get(_target, prop) {
    const instance = getCbtStore();
    const val = Reflect.get(instance, prop, instance);
    return typeof val === 'function' ? val.bind(instance) : val;
  },
});

