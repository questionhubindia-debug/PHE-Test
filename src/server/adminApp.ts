import 'dotenv/config';
import type { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { QuestionDifficulty, QuestionType } from '../types/database.ts';
import { registerAdminPhase3Routes } from './adminRoutes.ts';
import { createBaseExpressApp, requireAdmin, type AuthenticatedRequest } from './authMiddleware.ts';
import { BILINGUAL_MOCK_IDS } from './bilingualBank125.ts';
import { invalidateCatalogCaches } from './cache.ts';
import { PDF_MOCK_20_EXAM_IDS } from './pdfMockBank20.ts';
import { registerAdminPremiumRoutes } from './premiumRoutes.ts';
import { createSeedDatabase, DEPRECATED_SEED_EXAM_IDS } from './seedData.ts';
import { cbtStore } from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

const MIGRATION_PATH = path.resolve(process.cwd(), 'supabase', 'migrations', '001_initial_schema.sql');

export async function ensureSupabaseCatalogSynced(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const pruned = await supabaseStore.pruneDeprecatedSeedCatalog();
    const existingExams = await supabaseStore.listExams(true);
    const existingById = new Map(existingExams.map((e) => [e.exam_id, e]));
    const existingIdSet = new Set(existingExams.map((e) => e.exam_id));
    const hasDeprecated = existingExams.some((e) =>
      (DEPRECATED_SEED_EXAM_IDS as readonly string[]).includes(e.exam_id)
    );
    const hasBilingual125 = existingIdSet.has(BILINGUAL_MOCK_IDS.examId);
    const missingPdf20 = PDF_MOCK_20_EXAM_IDS.some((id) => !existingIdSet.has(id));
    const seed = createSeedDatabase();
    const hasExamMetadataDrift = seed.exams.some((se) => {
      const current = existingById.get(se.exam_id);
      return (
        !current ||
        current.exam_name !== se.exam_name ||
        Date.parse(current.created_at) !== Date.parse(se.created_at)
      );
    });
    if (
      pruned ||
      hasDeprecated ||
      existingExams.length === 0 ||
      !hasBilingual125 ||
      missingPdf20 ||
      hasExamMetadataDrift
    ) {
      await supabaseStore.seedCatalogToSupabase();
      console.log(`Synchronized Supabase catalog: 125-Q Mock + ${PDF_MOCK_20_EXAM_IDS.length} PDF Bilingual Mock Tests active.`);
    }
  } catch (err) {
    console.warn('Supabase catalog sync skipped:', err instanceof Error ? err.message : String(err));
  }
}

export function registerAdminBundleRoutes(app: Express): void {
  // ---- Supabase Live Verification & One-Click PE Seed ----

  app.get('/api/supabase/verify', async (_req: Request, res: Response) => {
    try {
      const report = await supabaseStore.verifyAllTables();
      res.json(report);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Supabase verification failed.' });
    }
  });

  app.post('/api/supabase/seed', async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!isSupabaseConfigured()) {
        res.status(400).json({ error: 'Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.' });
        return;
      }
      const countsBefore = await supabaseStore.getTableRowCounts();
      const isCatalogEmpty = countsBefore.exam_categories === 0 && countsBefore.exams === 0;
      if (!isCatalogEmpty && req.user?.role !== 'admin') {
        res.status(403).json({ error: 'Catalog already contains data. Admin access is required to re-seed.' });
        return;
      }
      const result = await supabaseStore.seedCatalogToSupabase();
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Supabase seed failed.' });
    }
  });

  // ---- Blueprint Metadata ----

  app.get('/api/blueprint/summary', async (_req: Request, res: Response) => {
    try {
      const counts = isSupabaseConfigured()
        ? await supabaseStore.getTableRowCounts()
        : cbtStore.getTableRowCounts();
      res.json({ counts, mode: isSupabaseConfigured() ? 'supabase' : 'local_fallback' });
    } catch {
      res.json({ counts: cbtStore.getTableRowCounts(), mode: 'local_fallback' });
    }
  });

  app.get('/api/blueprint/sql', (_req: Request, res: Response) => {
    try {
      const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
      res.json({ filename: '001_initial_schema.sql', sql });
    } catch {
      res.status(500).json({ error: 'Unable to read SQL migration file.' });
    }
  });

  // ---- Core Admin Routes (Strict role = 'admin' enforcement) ----

  app.get('/api/admin/overview', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const overview = isSupabaseConfigured()
        ? await supabaseStore.getAdminOverview()
        : cbtStore.getAdminOverview();
      res.json(overview);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load overview.' });
    }
  });

  app.get('/api/admin/questions', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const questions = isSupabaseConfigured()
        ? await supabaseStore.listAdminQuestions()
        : cbtStore.listAdminQuestions();
      res.json({ questions });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load questions.' });
    }
  });

  app.post('/api/admin/questions', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        question_text,
        question_type,
        image_url,
        topic,
        difficulty,
        options,
        correct_index,
        explanation,
        assign_exam_id,
        assign_section_id,
        marks,
        negative_marks,
      } = req.body ?? {};

      const validTypes: QuestionType[] = ['MCQ', 'image-based'];
      const validDiffs: QuestionDifficulty[] = ['Easy', 'Medium', 'Hard'];

      if (typeof question_text !== 'string' || question_text.trim().length < 5) {
        res.status(400).json({ error: 'Question text must be at least 5 characters.' });
        return;
      }
      if (!validTypes.includes(question_type)) {
        res.status(400).json({ error: 'Invalid question_type.' });
        return;
      }
      if (!validDiffs.includes(difficulty)) {
        res.status(400).json({ error: 'Invalid difficulty.' });
        return;
      }
      if (typeof topic !== 'string' || !topic.trim()) {
        res.status(400).json({ error: 'Topic is required.' });
        return;
      }
      if (!Array.isArray(options) || options.length !== 4 || options.some((o) => typeof o !== 'string' || !o.trim())) {
        res.status(400).json({ error: 'Exactly 4 non-empty options are required.' });
        return;
      }
      if (typeof correct_index !== 'number' || !Number.isInteger(correct_index) || correct_index < 0 || correct_index > 3) {
        res.status(400).json({ error: 'correct_index must be 0, 1, 2, or 3.' });
        return;
      }
      if (typeof explanation !== 'string' || !explanation.trim()) {
        res.status(400).json({ error: 'Answer explanation is required for question_answer_key.' });
        return;
      }

      const payload = {
        question_text,
        question_type,
        image_url: typeof image_url === 'string' ? image_url : null,
        topic,
        difficulty,
        options: options as [string, string, string, string],
        correct_index,
        explanation,
        assign_exam_id: typeof assign_exam_id === 'string' ? assign_exam_id : undefined,
        assign_section_id: typeof assign_section_id === 'string' ? assign_section_id : undefined,
        marks: typeof marks === 'number' && marks > 0 ? marks : 3,
        negative_marks: typeof negative_marks === 'number' && negative_marks >= 0 ? negative_marks : 1,
      };

      const created = isSupabaseConfigured()
        ? await supabaseStore.createAdminQuestion(payload)
        : cbtStore.createAdminQuestion(payload);

      invalidateCatalogCaches(payload.assign_exam_id);
      res.status(201).json({ question: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create question.' });
    }
  });

  app.post('/api/admin/exams', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { category_id, exam_name, duration_minutes, instructions, sections, is_published } = req.body ?? {};
      if (typeof category_id !== 'string' || !category_id.trim()) {
        res.status(400).json({ error: 'category_id is required.' });
        return;
      }
      if (typeof exam_name !== 'string' || exam_name.trim().length < 3) {
        res.status(400).json({ error: 'Exam title must be at least 3 characters.' });
        return;
      }
      if (typeof duration_minutes !== 'number' || duration_minutes < 5 || duration_minutes > 300) {
        res.status(400).json({ error: 'Duration must be between 5 and 300 minutes.' });
        return;
      }
      const payload = {
        category_id,
        exam_name,
        duration_minutes,
        instructions: typeof instructions === 'string' ? instructions : '',
        sections: Array.isArray(sections) ? sections.filter((s): s is string => typeof s === 'string') : [],
        is_published: Boolean(is_published),
      };
      const exam = isSupabaseConfigured()
        ? await supabaseStore.createAdminExam(payload)
        : cbtStore.createAdminExam(payload);
      invalidateCatalogCaches(exam.exam_id);
      res.status(201).json({ exam });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create exam.' });
    }
  });

  app.patch('/api/admin/exams/:examId', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { is_published } = req.body ?? {};
      if (typeof is_published !== 'boolean') {
        res.status(400).json({ error: 'is_published boolean is required.' });
        return;
      }
      const examId = String(req.params.examId);
      const exam = isSupabaseConfigured()
        ? await supabaseStore.toggleExamPublished(examId, is_published)
        : cbtStore.toggleExamPublished(examId, is_published);
      invalidateCatalogCaches(examId);
      res.json({ exam });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update exam.' });
    }
  });

  app.post('/api/admin/exams/:examId/questions', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { question_id, section_id, marks, negative_marks } = req.body ?? {};
      if (typeof question_id !== 'string' || typeof section_id !== 'string') {
        res.status(400).json({ error: 'question_id and section_id are required.' });
        return;
      }
      const examId = String(req.params.examId);
      const payload = {
        exam_id: examId,
        question_id,
        section_id,
        marks: typeof marks === 'number' && marks > 0 ? marks : 3,
        negative_marks: typeof negative_marks === 'number' && negative_marks >= 0 ? negative_marks : 1,
      };
      const mapping = isSupabaseConfigured()
        ? await supabaseStore.mapQuestionToExam(payload)
        : cbtStore.mapQuestionToExam(payload);
      invalidateCatalogCaches(examId);
      res.status(201).json({ mapping });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to assign question.' });
    }
  });

  registerAdminPhase3Routes(app, requireAdmin);
  registerAdminPremiumRoutes(app, requireAdmin);
}

export function createAdminApiApp(): Express {
  const app = createBaseExpressApp();
  registerAdminBundleRoutes(app);
  return app;
}
