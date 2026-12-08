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
import type { ExamCategory } from '../types/database.ts';
import { invalidateCatalogCaches } from './cache.ts';
import { DEFAULT_CATEGORY_HIERARCHY, type CategoryHierarchyMeta } from './seedData.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

interface Phase3PersistedState {
  subjects: AdminSubject[];
  topics: AdminTopic[];
  category_meta: Record<string, CategoryHierarchyMeta>;
  question_meta: Record<string, QuestionWorkflowMeta>;
  json_imports: JsonImportHistoryItem[];
  test_meta: Record<string, TestSeriesMeta>;
  student_meta: Record<string, StudentAccountMeta>;
  admin_tiers: Record<string, AdminPermissionRole>;
  audit_logs: AdminAuditLog[];
  settings: PlatformSettings;
  catalog_organized_up_tgt_v1?: boolean;
  catalog_moved_to_up_tgt_v2?: boolean;
  pricing_up_tgt_49_v3?: boolean;
  pricing_up_tgt_21_v4?: boolean;
  catalog_reset_uptgt_subfolders_v5?: boolean;
  free_section_three_sets_only_v6?: boolean;
  free_section_add_ninety_v7?: boolean;
}

const FREE_SECTION_ONLY_EXAM_IDS = new Set([
  '33333333-3333-4333-8333-333333331001',
  '33333333-3333-4333-8333-333333331004',
  '33333333-3333-4333-8333-333333331005',
  '33333333-3333-4333-8333-333333331090',
]);

const DATA_DIR = path.join(os.tmpdir(), 'tpe-runtime-data');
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
    default_marks: 3,
    default_negative_marks: 1,
    default_instructions:
      'Each question carries 3 marks.\n1 mark will be deducted for each incorrect answer (-1 negative marking).\nUse Mark for Review to revisit items before submission.\nThe test submits automatically when the timer reaches zero.',
    default_review_policy: 'after_submit',
    default_paid_price_inr: 21,
    default_paid_mrp_inr: 99,
    target_exam_options: [
      'UP TGT Physical Education',
      'UP PGT Physical Education',
      'UGC NET Physical Education',
      'KVS / NVS / DSSSB PE',
      'B.P.Ed / M.P.Ed Entrance',
    ],
    support_email: '',
    announcement_banner: '',
    updated_at: now,
    updated_by: null,
  };

  return {
    subjects,
    topics,
    category_meta: { ...DEFAULT_CATEGORY_HIERARCHY },
    question_meta: {},
    json_imports: [],
    test_meta: {},
    student_meta: {},
    admin_tiers: {},
    audit_logs: [],
    settings,
    catalog_organized_up_tgt_v1: true,
    catalog_moved_to_up_tgt_v2: true,
    pricing_up_tgt_49_v3: true,
    pricing_up_tgt_21_v4: true,
    catalog_reset_uptgt_subfolders_v5: false,
    free_section_three_sets_only_v6: false,
    free_section_add_ninety_v7: false,
  };
}

class AdminPhase3Store {
  private state: Phase3PersistedState;
  private lastHydratedAt = 0;
  private inFlightHydration: Promise<void> | null = null;

  constructor() {
    this.state = this.load();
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
        const remote = await supabaseStore.loadGlobalConfigBlob<Partial<Phase3PersistedState>>(
          'admin-phase3-config.json'
        );
        if (remote && typeof remote === 'object') {
          const defaults = buildDefaultState();
          if (Array.isArray(remote.subjects) && remote.subjects.length > 0) {
            this.state.subjects = remote.subjects;
          }
          if (Array.isArray(remote.topics) && remote.topics.length > 0) {
            this.state.topics = remote.topics;
          }
          if (remote.category_meta && typeof remote.category_meta === 'object') {
            this.state.category_meta = { ...this.state.category_meta, ...remote.category_meta };
          }
          if (remote.test_meta && typeof remote.test_meta === 'object') {
            this.state.test_meta = { ...this.state.test_meta, ...remote.test_meta };
          }
          if (remote.student_meta && typeof remote.student_meta === 'object') {
            this.state.student_meta = { ...this.state.student_meta, ...remote.student_meta };
          }
          if (remote.settings && typeof remote.settings === 'object') {
            this.state.settings = { ...defaults.settings, ...this.state.settings, ...remote.settings };
          }
          if (typeof remote.catalog_organized_up_tgt_v1 === 'boolean') {
            this.state.catalog_organized_up_tgt_v1 = remote.catalog_organized_up_tgt_v1;
          }
          if (typeof remote.catalog_moved_to_up_tgt_v2 === 'boolean') {
            this.state.catalog_moved_to_up_tgt_v2 = remote.catalog_moved_to_up_tgt_v2;
          }
          if (typeof remote.pricing_up_tgt_49_v3 === 'boolean') {
            this.state.pricing_up_tgt_49_v3 = remote.pricing_up_tgt_49_v3;
          }
          if (typeof remote.pricing_up_tgt_21_v4 === 'boolean') {
            this.state.pricing_up_tgt_21_v4 = remote.pricing_up_tgt_21_v4;
          }
          if (typeof remote.catalog_reset_uptgt_subfolders_v5 === 'boolean') {
            this.state.catalog_reset_uptgt_subfolders_v5 = remote.catalog_reset_uptgt_subfolders_v5;
          }
          if (typeof remote.free_section_three_sets_only_v6 === 'boolean') {
            this.state.free_section_three_sets_only_v6 = remote.free_section_three_sets_only_v6;
          }
          if (typeof remote.free_section_add_ninety_v7 === 'boolean') {
            this.state.free_section_add_ninety_v7 = remote.free_section_add_ninety_v7;
          }
          if (Array.isArray(remote.audit_logs) && remote.audit_logs.length > 0) {
            const seen = new Set(this.state.audit_logs.map((a) => a.audit_id));
            for (const entry of remote.audit_logs) {
              if (entry?.audit_id && !seen.has(entry.audit_id)) {
                this.state.audit_logs.push(entry);
                seen.add(entry.audit_id);
              }
            }
            this.state.audit_logs.sort(
              (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
            );
            this.state.audit_logs = this.state.audit_logs.slice(0, 250);
          }
          this.save();
        }
        let needsRemoteFlush = false;
        if (!this.state.catalog_reset_uptgt_subfolders_v5) {
          const defaults = buildDefaultState();
          await supabaseStore.resetCatalogToCleanUpTgtFolders();
          this.state.test_meta = {};
          this.state.question_meta = {};
          this.state.json_imports = [];
          this.state.category_meta = { ...DEFAULT_CATEGORY_HIERARCHY };
          this.state.settings = {
            ...defaults.settings,
            ...this.state.settings,
            default_marks: 3,
            default_negative_marks: 1,
            default_paid_price_inr: 21,
            default_paid_mrp_inr: 99,
          };
          this.state.catalog_organized_up_tgt_v1 = true;
          this.state.catalog_moved_to_up_tgt_v2 = true;
          this.state.pricing_up_tgt_49_v3 = true;
          this.state.pricing_up_tgt_21_v4 = true;
          this.state.catalog_reset_uptgt_subfolders_v5 = true;
          needsRemoteFlush = true;
        }
        if (!this.state.free_section_three_sets_only_v6) {
          const paidPrice = Math.max(1, Math.round(Number(this.state.settings.default_paid_price_inr ?? 21)));
          const paidMrp = Math.max(paidPrice, Math.round(Number(this.state.settings.default_paid_mrp_inr ?? 99)));
          for (const [id, meta] of Object.entries(this.state.test_meta)) {
            if (!FREE_SECTION_ONLY_EXAM_IDS.has(id) && (!meta.is_paid || meta.is_free_mock)) {
              this.state.test_meta[id] = {
                ...meta,
                is_paid: true,
                is_free_mock: false,
                price_inr: Math.max(1, Number(meta.price_inr || paidPrice)),
                mrp_inr: Math.max(paidPrice, Number(meta.mrp_inr || paidMrp)),
                included_in_pass: true,
              };
            }
          }
          this.state.free_section_three_sets_only_v6 = true;
          needsRemoteFlush = true;
        }
        if (!this.state.free_section_add_ninety_v7) {
          delete this.state.test_meta['33333333-3333-4333-8333-333333331090'];
          this.state.free_section_add_ninety_v7 = true;
          needsRemoteFlush = true;
        }
        if (needsRemoteFlush) {
          this.save();
          await this.flushRemoteConfig();
          invalidateCatalogCaches();
        }
        this.lastHydratedAt = Date.now();
      } catch (err) {
        console.warn(
          'AdminPhase3 hydration skipped:',
          err instanceof Error ? err.message : String(err)
        );
      }
    })().finally(() => {
      this.inFlightHydration = null;
    });
    this.inFlightHydration = work;
    if (force || this.lastHydratedAt === 0) {
      await work;
    }
  }

  public async flushRemoteConfig(): Promise<void> {
    if (!isSupabaseConfigured()) return;
    this.lastHydratedAt = Date.now();
    await supabaseStore.saveGlobalConfigBlob('admin-phase3-config.json', {
      subjects: this.state.subjects,
      topics: this.state.topics,
      category_meta: this.state.category_meta,
      test_meta: this.state.test_meta,
      student_meta: this.state.student_meta,
      settings: this.state.settings,
      audit_logs: this.state.audit_logs.slice(0, 120),
      catalog_organized_up_tgt_v1: Boolean(this.state.catalog_organized_up_tgt_v1),
      catalog_moved_to_up_tgt_v2: Boolean(this.state.catalog_moved_to_up_tgt_v2),
      pricing_up_tgt_49_v3: Boolean(this.state.pricing_up_tgt_49_v3),
      pricing_up_tgt_21_v4: Boolean(this.state.pricing_up_tgt_21_v4),
      catalog_reset_uptgt_subfolders_v5: Boolean(this.state.catalog_reset_uptgt_subfolders_v5),
      free_section_three_sets_only_v6: Boolean(this.state.free_section_three_sets_only_v6),
      free_section_add_ninety_v7: Boolean(this.state.free_section_add_ninety_v7),
    });
  }

  public isCatalogOrganizedUpTgtV1(): boolean {
    return Boolean(this.state.catalog_organized_up_tgt_v1);
  }

  public markCatalogOrganizedUpTgtV1(): void {
    this.state.catalog_organized_up_tgt_v1 = true;
    this.save();
  }

  // ---- Category Folder Hierarchy Metadata ----

  public getCategoryMeta(categoryId: string): CategoryHierarchyMeta {
    const stored = this.state.category_meta?.[categoryId];
    if (stored) {
      return {
        parent_category_id: stored.parent_category_id ?? null,
        display_order: Number.isFinite(Number(stored.display_order))
          ? Number(stored.display_order)
          : 99,
        is_visible: stored.is_visible !== false,
      };
    }
    const fallback = DEFAULT_CATEGORY_HIERARCHY[categoryId];
    if (fallback) {
      return {
        parent_category_id: fallback.parent_category_id ?? null,
        display_order: fallback.display_order,
        is_visible: fallback.is_visible !== false,
      };
    }
    return { parent_category_id: null, display_order: 99, is_visible: true };
  }

  public setCategoryMeta(
    categoryId: string,
    patch: Partial<CategoryHierarchyMeta>
  ): CategoryHierarchyMeta {
    const current = this.getCategoryMeta(categoryId);
    const updated: CategoryHierarchyMeta = {
      parent_category_id:
        patch.parent_category_id !== undefined
          ? patch.parent_category_id || null
          : current.parent_category_id,
      display_order:
        typeof patch.display_order === 'number' && Number.isFinite(patch.display_order)
          ? Math.max(0, Math.round(patch.display_order))
          : current.display_order,
      is_visible:
        typeof patch.is_visible === 'boolean'
          ? patch.is_visible
          : current.is_visible !== false,
    };
    if (!this.state.category_meta) this.state.category_meta = {};
    this.state.category_meta[categoryId] = updated;
    this.save();
    return updated;
  }

  public deleteCategoryMeta(categoryId: string): void {
    if (!this.state.category_meta) return;
    delete this.state.category_meta[categoryId];
    for (const [id, meta] of Object.entries(this.state.category_meta)) {
      if (meta.parent_category_id === categoryId) {
        this.state.category_meta[id] = { ...meta, parent_category_id: null };
      }
    }
    this.save();
  }

  public enrichCategories<T extends ExamCategory>(
    categories: T[]
  ): Array<T & { parent_category_id: string | null; display_order: number; is_visible: boolean }> {
    const idSet = new Set(categories.map((c) => c.category_id));
    const enriched = categories.map((cat) => {
      const meta = this.getCategoryMeta(cat.category_id);
      const safeParent =
        meta.parent_category_id &&
        meta.parent_category_id !== cat.category_id &&
        idSet.has(meta.parent_category_id)
          ? meta.parent_category_id
          : null;
      return {
        ...cat,
        parent_category_id: safeParent,
        display_order: meta.display_order,
        is_visible: meta.is_visible !== false,
      };
    });

    const sortByOrder = (
      a: { display_order: number; category_name: string },
      b: { display_order: number; category_name: string }
    ) => a.display_order - b.display_order || a.category_name.localeCompare(b.category_name);

    const roots = enriched.filter((c) => !c.parent_category_id).sort(sortByOrder);
    const childrenByParent = new Map<
      string,
      Array<T & { parent_category_id: string | null; display_order: number; is_visible: boolean }>
    >();
    for (const item of enriched) {
      if (!item.parent_category_id) continue;
      const list = childrenByParent.get(item.parent_category_id) ?? [];
      list.push(item);
      childrenByParent.set(item.parent_category_id, list);
    }

    const ordered: Array<
      T & { parent_category_id: string | null; display_order: number; is_visible: boolean }
    > = [];
    const seen = new Set<string>();
    const visit = (
      node: T & { parent_category_id: string | null; display_order: number; is_visible: boolean }
    ) => {
      if (seen.has(node.category_id)) return;
      seen.add(node.category_id);
      ordered.push(node);
      const children = (childrenByParent.get(node.category_id) ?? []).sort(sortByOrder);
      for (const child of children) {
        visit(child);
      }
    };
    for (const root of roots) {
      visit(root);
    }
    for (const item of enriched) {
      if (!seen.has(item.category_id)) {
        visit(item);
      }
    }
    return ordered;
  }

  public filterVisibleCategories<
    T extends ExamCategory & {
      parent_category_id: string | null;
      display_order: number;
      is_visible: boolean;
    },
  >(enrichedCategories: T[]): T[] {
    const byId = new Map(enrichedCategories.map((c) => [c.category_id, c]));
    const isEffectivelyVisible = (cat: T): boolean => {
      const visited = new Set<string>();
      let cur: T | undefined = cat;
      while (cur && !visited.has(cur.category_id)) {
        visited.add(cur.category_id);
        if (cur.is_visible === false) return false;
        cur = cur.parent_category_id ? byId.get(cur.parent_category_id) : undefined;
      }
      return true;
    };
    return enrichedCategories.filter(isEffectivelyVisible);
  }

  public getCategoryDepth(categoryId: string, categories: ExamCategory[]): number {
    const enriched = this.enrichCategories(categories);
    const byId = new Map(enriched.map((c) => [c.category_id, c]));
    let depth = 0;
    const visited = new Set<string>();
    let cur = byId.get(categoryId);
    while (cur && cur.parent_category_id && !visited.has(cur.category_id)) {
      visited.add(cur.category_id);
      depth += 1;
      cur = byId.get(cur.parent_category_id);
    }
    return depth;
  }

  public getSubtreeMaxHeight(categoryId: string, categories: ExamCategory[]): number {
    const enriched = this.enrichCategories(categories);
    const childrenByParent = new Map<string, string[]>();
    for (const cat of enriched) {
      if (!cat.parent_category_id) continue;
      const list = childrenByParent.get(cat.parent_category_id) ?? [];
      list.push(cat.category_id);
      childrenByParent.set(cat.parent_category_id, list);
    }
    const measure = (id: string, visited = new Set<string>()): number => {
      if (visited.has(id)) return 0;
      visited.add(id);
      const kids = childrenByParent.get(id) ?? [];
      if (kids.length === 0) return 0;
      return 1 + Math.max(...kids.map((k) => measure(k, visited)));
    };
    return measure(categoryId);
  }

  public reorderCategorySibling(
    categoryId: string,
    direction: 'up' | 'down',
    categories: ExamCategory[]
  ): boolean {
    const enriched = this.enrichCategories(categories);
    const target = enriched.find((c) => c.category_id === categoryId);
    if (!target) return false;
    const siblings = enriched.filter(
      (c) => (c.parent_category_id ?? null) === (target.parent_category_id ?? null)
    );
    const currentIdx = siblings.findIndex((c) => c.category_id === categoryId);
    if (currentIdx === -1) return false;
    const swapIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1;
    if (swapIdx < 0 || swapIdx >= siblings.length) return false;

    const reordered = [...siblings];
    const [moved] = reordered.splice(currentIdx, 1);
    reordered.splice(swapIdx, 0, moved);

    if (!this.state.category_meta) this.state.category_meta = {};
    reordered.forEach((sib, idx) => {
      const existing = this.getCategoryMeta(sib.category_id);
      this.state.category_meta[sib.category_id] = {
        ...existing,
        parent_category_id: target.parent_category_id ?? null,
        display_order: idx + 1,
      };
    });
    this.save();
    return true;
  }

  public syncCategoryMetaWithLive(categories: ExamCategory[]): {
    total_folders: number;
    pruned_stale_entries: number;
  } {
    const liveIds = new Set(categories.map((c) => c.category_id));
    if (!this.state.category_meta) this.state.category_meta = {};
    let pruned = 0;
    for (const id of Object.keys(this.state.category_meta)) {
      if (!liveIds.has(id)) {
        delete this.state.category_meta[id];
        pruned += 1;
      }
    }

    const enriched = this.enrichCategories(categories);
    const groups = new Map<string, typeof enriched>();
    for (const cat of enriched) {
      const key = cat.parent_category_id ?? '__root__';
      const list = groups.get(key) ?? [];
      list.push(cat);
      groups.set(key, list);
    }

    for (const [, siblings] of groups) {
      siblings.forEach((cat, idx) => {
        this.state.category_meta[cat.category_id] = {
          parent_category_id: cat.parent_category_id ?? null,
          display_order: idx + 1,
          is_visible: cat.is_visible !== false,
        };
      });
    }
    this.save();
    return {
      total_folders: enriched.length,
      pruned_stale_entries: pruned,
    };
  }

  public getCategoryFilterIds(selectedCategoryId: string, categories: ExamCategory[]): Set<string> {
    const enriched = this.enrichCategories(categories);
    const childrenByParent = new Map<string, string[]>();
    for (const cat of enriched) {
      if (!cat.parent_category_id) continue;
      const list = childrenByParent.get(cat.parent_category_id) ?? [];
      list.push(cat.category_id);
      childrenByParent.set(cat.parent_category_id, list);
    }
    const ids = new Set<string>([selectedCategoryId]);
    const queue = [selectedCategoryId];
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const childId of childrenByParent.get(current) ?? []) {
        if (!ids.has(childId)) {
          ids.add(childId);
          queue.push(childId);
        }
      }
    }
    return ids;
  }

  private load(): Phase3PersistedState {
    if (!isSupabaseConfigured()) {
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
          const hasV5Reset = Boolean(parsed.catalog_reset_uptgt_subfolders_v5);
          const mergedSettings = { ...defaults.settings, ...(parsed.settings ?? {}) };
          const mergedCategoryMeta: Record<string, CategoryHierarchyMeta> = {
            ...DEFAULT_CATEGORY_HIERARCHY,
            ...(parsed.category_meta && typeof parsed.category_meta === 'object'
              ? parsed.category_meta
              : {}),
          };
          return {
            subjects: Array.isArray(parsed.subjects) && parsed.subjects.length > 0 ? parsed.subjects : defaults.subjects,
            topics: Array.isArray(parsed.topics) && parsed.topics.length > 0 ? parsed.topics : defaults.topics,
            category_meta: mergedCategoryMeta,
            question_meta: hasV5Reset ? (parsed.question_meta ?? {}) : {},
            json_imports: hasV5Reset && Array.isArray(parsed.json_imports) ? parsed.json_imports : [],
            test_meta: hasV5Reset ? cleanedTestMeta : {},
            student_meta: parsed.student_meta ?? {},
            admin_tiers: parsed.admin_tiers ?? {},
            audit_logs: Array.isArray(parsed.audit_logs) ? parsed.audit_logs : [],
            settings: mergedSettings,
            catalog_organized_up_tgt_v1: true,
            catalog_moved_to_up_tgt_v2: true,
            pricing_up_tgt_49_v3: true,
            pricing_up_tgt_21_v4: true,
            catalog_reset_uptgt_subfolders_v5: hasV5Reset,
          };
        }
      } catch {
        // Fallback to default state if corrupted
      }
    }
    const fresh = buildDefaultState();
    this.save(fresh);
    return fresh;
  }

  private save(state = this.state): void {
    if (isSupabaseConfigured()) return;
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(PHASE3_FILE, JSON.stringify(state), 'utf8');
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
    const isDedicatedFreeSet = FREE_SECTION_ONLY_EXAM_IDS.has(examId);
    const isFlagship125Mock = examId === '33333333-3333-4333-8333-333333333304';
    const isSeededBilingualMock = isFlagship125Mock || isPdfMock || isDedicatedFreeSet;
    const defaultPaid = !isDedicatedFreeSet;
    const configuredPaidPrice = Math.max(1, Math.round(Number(this.state.settings.default_paid_price_inr ?? 21)));
    const configuredPaidMrp = Math.max(
      configuredPaidPrice,
      Math.round(Number(this.state.settings.default_paid_mrp_inr ?? 99))
    );
    const defaultPriceInr = defaultPaid ? configuredPaidPrice : 0;
    const defaultMrpInr = defaultPaid ? configuredPaidMrp : 0;
    const existing = this.state.test_meta[examId];
    if (existing) {
      const isPaid =
        typeof existing.is_paid === 'boolean'
          ? existing.is_paid
          : typeof existing.is_free_mock === 'boolean'
            ? !existing.is_free_mock
            : defaultPaid;
      const priceInr = isPaid
        ? Math.max(1, Number(existing.price_inr ?? (defaultPriceInr || 21)))
        : 0;
      const mrpInr = isPaid
        ? Math.max(priceInr, Number(existing.mrp_inr ?? (defaultMrpInr || 99)))
        : 0;
      return {
        ...existing,
        default_marks: isDedicatedFreeSet ? 3 : existing.default_marks,
        negative_marks: isDedicatedFreeSet ? 1 : existing.negative_marks,
        pause_allowed: existing.pause_allowed ?? !defaultPaid,
        is_free_mock: !isPaid,
        is_paid: isPaid,
        price_inr: priceInr,
        mrp_inr: mrpInr,
        included_in_pass: existing.included_in_pass ?? isPaid,
        language: isSeededBilingualMock && existing.language === 'English' ? 'English & Hindi' : existing.language,
      };
    }
    const defaultMarksForTest = isDedicatedFreeSet ? 3 : this.state.settings.default_marks;
    const defaultNegForTest = isDedicatedFreeSet ? 1 : this.state.settings.default_negative_marks;
    return {
      exam_id: examId,
      status: isPublished ? 'published' : 'draft',
      version: 1,
      language: isSeededBilingualMock ? 'English & Hindi' : this.state.settings.default_language,
      default_marks: defaultMarksForTest,
      negative_marks: defaultNegForTest,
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

  public bulkUpdateTestMeta(
    examIds: string[],
    patch: Partial<{
      is_paid: boolean;
      price_inr: number;
      mrp_inr: number;
      included_in_pass: boolean;
      status: 'draft' | 'published' | 'archived';
      language: string;
      default_marks: number;
      negative_marks: number;
      review_policy: 'after_submit' | 'after_window' | 'never';
      pause_allowed: boolean;
      randomize_questions: boolean;
      randomize_options: boolean;
    }>
  ): number {
    let count = 0;
    for (const examId of examIds) {
      if (!examId) continue;
      const current = this.getTestMeta(examId, false);
      const nextIsPaid =
        typeof patch.is_paid === 'boolean' ? patch.is_paid : Boolean(current.is_paid);
      const nextPrice = nextIsPaid
        ? Math.max(1, Math.round(Number(patch.price_inr ?? current.price_inr ?? 1) || 1))
        : 0;
      const nextMrp = nextIsPaid
        ? Math.max(nextPrice, Math.round(Number(patch.mrp_inr ?? current.mrp_inr ?? 99) || 99))
        : 0;
      const cleanPatch: Partial<Omit<TestSeriesMeta, 'exam_id' | 'versions'>> = {
        ...patch,
        is_paid: nextIsPaid,
        is_free_mock: !nextIsPaid,
        price_inr: nextPrice,
        mrp_inr: nextMrp,
      };
      this.upsertTestMeta(examId, cleanPatch);
      count += 1;
    }
    return count;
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
