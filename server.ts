import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { adminPhase3Store } from './src/server/adminPhase3Store.ts';
import { registerAdminPhase3Routes } from './src/server/adminRoutes.ts';
import { registerCbtRoutes } from './src/server/cbt/cbtRoutes.ts';
import { registerStudentPlatformRoutes } from './src/server/studentRoutes.ts';
import { cbtStore, signSessionToken, verifySessionToken } from './src/server/store.ts';
import {
  buildGoogleOAuthUrl,
  getSupabaseAuthCapability,
  isSupabaseConfigured,
  supabaseStore,
} from './src/server/supabaseStore.ts';
import type { Profile, QuestionDifficulty, QuestionType } from './src/types/database.ts';

interface AuthenticatedRequest extends Request {
  user?: Profile;
}

const PORT = 3000;
const MIGRATION_PATH = path.resolve(process.cwd(), 'supabase', 'migrations', '001_initial_schema.sql');

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

async function attachOptionalUser(req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (token) {
      if (isSupabaseConfigured()) {
        const sbProfile = await supabaseStore.resolveUserFromAccessToken(token);
        if (sbProfile) {
          req.user = sbProfile;
          next();
          return;
        }
      }
      const payload = verifySessionToken(token);
      if (payload) {
        const profile = isSupabaseConfigured()
          ? (await supabaseStore.getProfileById(payload.sub)) ?? cbtStore.getProfileById(payload.sub)
          : cbtStore.getProfileById(payload.sub);
        if (profile) {
          req.user = profile;
        }
      }
    }
  } catch {
    // Unauthenticated if token resolution fails
  }
  next();
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  if (req.user.role !== 'admin' && adminPhase3Store.isUserSuspended(req.user.user_id)) {
    res.status(403).json({ error: 'This student account has been suspended by an administrator.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin privileges are required to access this resource.' });
    return;
  }
  next();
}

function getAppOrigin(req: Request): string {
  const forwardedHost = (req.headers['x-forwarded-host'] as string || '').split(',')[0].trim();
  const rawHost = forwardedHost || (req.headers.host || '').trim();
  if (rawHost && !/^localhost(:\d+)?$/i.test(rawHost) && !/^127\.0\.0\.1(:\d+)?$/.test(rawHost)) {
    const proto = ((req.headers['x-forwarded-proto'] as string) || 'https').split(',')[0].trim();
    return `${proto}://${rawHost}`.replace(/\/$/, '');
  }
  const configured = (process.env.APP_URL || '').trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  return `${proto}://${rawHost || `localhost:${PORT}`}`;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '16mb' }));
  app.use((req, res, next) => {
    void attachOptionalUser(req as AuthenticatedRequest, res, next);
  });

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

  // ---- Authentication Routes (Supabase Auth + Google OAuth + Local Fallback) ----

  app.get('/api/auth/providers', (_req: Request, res: Response) => {
    res.json(getSupabaseAuthCapability());
  });

  app.get('/api/auth/google/url', (req: Request, res: Response) => {
    try {
      const redirectTo = `${getAppOrigin(req)}/auth/callback`;
      const url = buildGoogleOAuthUrl(redirectTo);
      res.json({ url, redirectTo });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Google sign-in is not configured.' });
    }
  });

  // Popup callback route for Supabase Google OAuth (iframe-safe postMessage)
  app.get(['/auth/callback', '/auth/callback/'], (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Completing Sign In — Kinesis CBT</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #F8FAFC; color: #0F172A; }
      .box { background: #fff; border: 1px solid #E2E8F0; border-radius: 12px; padding: 24px 28px; max-width: 380px; text-align: center; }
      p { margin: 8px 0 0; font-size: 14px; color: #475569; }
    </style>
  </head>
  <body>
    <div class="box">
      <strong id="status">Completing Google Sign-In...</strong>
      <p id="detail">This window will close automatically.</p>
    </div>
    <script>
      (function () {
        var hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        var queryParams = new URLSearchParams(window.location.search);
        var accessToken = hashParams.get('access_token');
        var authType = hashParams.get('type') || queryParams.get('type');
        var errDesc = hashParams.get('error_description') || queryParams.get('error_description') || queryParams.get('error');

        if (authType === 'recovery' && accessToken) {
          window.location.replace('/reset-password' + window.location.hash);
          return;
        }
        if (accessToken && window.opener) {
          window.opener.postMessage({ type: 'SUPABASE_OAUTH_SUCCESS', access_token: accessToken }, window.location.origin);
          window.close();
        } else if (errDesc && window.opener) {
          window.opener.postMessage({ type: 'SUPABASE_OAUTH_ERROR', error: errDesc }, window.location.origin);
          window.close();
        } else if (accessToken) {
          window.location.replace('/student');
        } else {
          document.getElementById('status').textContent = 'Sign-in could not be completed';
          document.getElementById('detail').textContent = errDesc || 'Please close this window and try again.';
        }
      })();
    </script>
  </body>
</html>`);
  });

  app.get('/api/auth/me', (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.user ?? null });
  });

  app.get('/api/auth/admin-status', async (_req: Request, res: Response) => {
    try {
      const status = isSupabaseConfigured()
        ? await supabaseStore.getAdminAuthStatus()
        : cbtStore.getAdminAuthStatus();
      res.json(status);
    } catch {
      res.json(cbtStore.getAdminAuthStatus());
    }
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const { full_name, email, password, target_exam } = req.body ?? {};
      if (typeof full_name !== 'string' || full_name.trim().length < 2 || full_name.trim().length > 80) {
        res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
        return;
      }
      if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }

      if (isSupabaseConfigured()) {
        const result = await supabaseStore.registerStudent(full_name, email, password);
        if (typeof target_exam === 'string' && target_exam.trim()) {
          adminPhase3Store.setStudentTargetExam(result.user.user_id, target_exam);
        }
        res.status(201).json(result);
        return;
      }

      const profile = cbtStore.registerStudent(full_name, email, password);
      if (typeof target_exam === 'string' && target_exam.trim()) {
        adminPhase3Store.setStudentTargetExam(profile.user_id, target_exam);
      }
      const token = signSessionToken(profile);
      res.status(201).json({ user: profile, token });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body ?? {};
      if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      if (isSupabaseConfigured()) {
        const result = await supabaseStore.loginWithPassword(email, password);
        if (!result) {
          res.status(401).json({ error: 'Invalid email or password.' });
          return;
        }
        res.json(result);
        return;
      }

      const profile = cbtStore.loginWithPassword(email, password);
      if (!profile) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      const token = signSessionToken(profile);
      res.json({ user: profile, token });
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Sign-in failed.' });
    }
  });

  // Student-only preview login (used only when running in local fallback mode)
  app.post('/api/auth/demo-student', (_req: Request, res: Response) => {
    if (isSupabaseConfigured()) {
      res.status(400).json({
        error: 'Supabase Auth is active — please sign in with Google or register a student account.',
      });
      return;
    }
    try {
      const profile = cbtStore.getDemoStudentProfile();
      const token = signSessionToken(profile);
      res.json({ user: profile, token });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Demo login unavailable.' });
    }
  });

  app.post('/api/auth/claim-admin', async (req: Request, res: Response) => {
    try {
      const { full_name, email, password } = req.body ?? {};
      if (typeof full_name !== 'string' || full_name.trim().length < 2) {
        res.status(400).json({ error: 'Admin name must be at least 2 characters.' });
        return;
      }
      if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        res.status(400).json({ error: 'Enter a valid admin email address.' });
        return;
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Admin password must be at least 8 characters long.' });
        return;
      }

      if (isSupabaseConfigured()) {
        const result = await supabaseStore.claimFirstRunAdmin(full_name, email, password);
        res.status(201).json(result);
        return;
      }

      const profile = cbtStore.claimFirstRunAdmin(full_name, email, password);
      const token = signSessionToken(profile);
      res.status(201).json({ user: profile, token });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Admin setup failed.';
      res.status(msg.includes('already') ? 403 : 400).json({ error: msg });
    }
  });

  app.post('/api/auth/admin-passcode', (req: Request, res: Response) => {
    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || !passcode) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }
    const profile = cbtStore.loginAdminWithPasscode(passcode);
    if (!profile) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    const token = signSessionToken(profile);
    res.json({ user: profile, token });
  });

  // ---- Public Exam Catalog (Tables 2, 3, 4) ----

  const isSchemaMissingError = (err: unknown): boolean => {
    const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    return msg.includes('schema cache') || msg.includes('does not exist') || msg.includes('pgrst205');
  };

  app.get('/api/categories', async (_req: Request, res: Response) => {
    try {
      const categories = isSupabaseConfigured()
        ? await supabaseStore.listCategories()
        : cbtStore.listCategories();
      res.json({ categories, supabaseSchemaPending: false });
    } catch (err) {
      if (isSupabaseConfigured() && isSchemaMissingError(err)) {
        res.json({ categories: cbtStore.listCategories(), supabaseSchemaPending: true });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load categories.' });
    }
  });

  app.get('/api/exams', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const includeUnpublished = req.user?.role === 'admin' && req.query.all === 'true';
      const exams = isSupabaseConfigured()
        ? await supabaseStore.listExams(includeUnpublished)
        : cbtStore.listExams(includeUnpublished);
      res.json({ exams, supabaseSchemaPending: false });
    } catch (err) {
      if (isSupabaseConfigured() && isSchemaMissingError(err)) {
        const includeUnpublished = req.user?.role === 'admin' && req.query.all === 'true';
        res.json({ exams: cbtStore.listExams(includeUnpublished), supabaseSchemaPending: true });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load exams.' });
    }
  });

  app.get('/api/practice/topics', async (_req: Request, res: Response) => {
    try {
      const topics = isSupabaseConfigured()
        ? await supabaseStore.listPracticeTopics()
        : cbtStore.listPracticeTopics();
      res.json({ topics });
    } catch (err) {
      if (isSupabaseConfigured() && isSchemaMissingError(err)) {
        res.json({ topics: cbtStore.listPracticeTopics() });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load practice topics.' });
    }
  });

  app.patch('/api/profile', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { full_name } = req.body ?? {};
      if (typeof full_name !== 'string' || full_name.trim().length < 2 || full_name.trim().length > 80) {
        res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
        return;
      }
      let user: Profile;
      try {
        user = isSupabaseConfigured()
          ? await supabaseStore.updateProfileName(req.user!.user_id, full_name)
          : cbtStore.updateProfileName(req.user!.user_id, full_name);
      } catch (err) {
        if (isSupabaseConfigured() && isSchemaMissingError(err)) {
          cbtStore.ensureProfile(req.user!);
          user = cbtStore.updateProfileName(req.user!.user_id, full_name);
        } else {
          throw err;
        }
      }
      res.json({ user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update profile.' });
    }
  });

  // ---- Student Exam Attempt Lifecycle (Tables 8, 9, 10 — Table 7 strictly protected) ----

  app.get('/api/attempts', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      let attempts;
      try {
        attempts = isSupabaseConfigured()
          ? await supabaseStore.listUserAttempts(req.user!.user_id)
          : cbtStore.listUserAttempts(req.user!.user_id);
      } catch (err) {
        if (isSupabaseConfigured() && isSchemaMissingError(err)) {
          attempts = cbtStore.listUserAttempts(req.user!.user_id);
        } else {
          throw err;
        }
      }
      res.json({ attempts });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load attempts.' });
    }
  });

  app.post('/api/attempts', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { exam_id, force_new } = req.body ?? {};
      if (typeof exam_id !== 'string' || !exam_id.trim()) {
        res.status(400).json({ error: 'exam_id is required.' });
        return;
      }
      let session;
      try {
        session = isSupabaseConfigured()
          ? await supabaseStore.startOrResumeAttempt(req.user!.user_id, exam_id, Boolean(force_new))
          : cbtStore.startOrResumeAttempt(req.user!.user_id, exam_id, Boolean(force_new));
      } catch (err) {
        if (isSupabaseConfigured() && isSchemaMissingError(err)) {
          cbtStore.ensureProfile(req.user!);
          session = cbtStore.startOrResumeAttempt(req.user!.user_id, exam_id, Boolean(force_new));
        } else {
          throw err;
        }
      }
      res.status(201).json(session);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to start exam.' });
    }
  });

  app.get('/api/attempts/:attemptId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      let session;
      try {
        session = isSupabaseConfigured()
          ? await supabaseStore.getAttemptSession(
              String(req.params.attemptId),
              req.user!.user_id,
              req.user!.role === 'admin'
            )
          : cbtStore.getAttemptSession(
              String(req.params.attemptId),
              req.user!.user_id,
              req.user!.role === 'admin'
            );
      } catch (err) {
        if (isSupabaseConfigured() && isSchemaMissingError(err)) {
          session = cbtStore.getAttemptSession(
            String(req.params.attemptId),
            req.user!.user_id,
            req.user!.role === 'admin'
          );
        } else {
          throw err;
        }
      }
      res.json(session);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load attempt.';
      res.status(msg.startsWith('Forbidden') ? 403 : 404).json({ error: msg });
    }
  });

  app.put('/api/attempts/:attemptId/answers', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { question_id, selected_option_id, marked_for_review } = req.body ?? {};
      if (typeof question_id !== 'string' || !question_id.trim()) {
        res.status(400).json({ error: 'question_id is required.' });
        return;
      }
      if (selected_option_id !== null && selected_option_id !== undefined && typeof selected_option_id !== 'string') {
        res.status(400).json({ error: 'selected_option_id must be a string or null.' });
        return;
      }
      let saved;
      try {
        saved = isSupabaseConfigured()
          ? await supabaseStore.upsertAttemptAnswer(
              String(req.params.attemptId),
              req.user!.user_id,
              question_id,
              selected_option_id ?? null,
              Boolean(marked_for_review)
            )
          : cbtStore.upsertAttemptAnswer(
              String(req.params.attemptId),
              req.user!.user_id,
              question_id,
              selected_option_id ?? null,
              Boolean(marked_for_review)
            );
      } catch (err) {
        if (isSupabaseConfigured() && isSchemaMissingError(err)) {
          saved = cbtStore.upsertAttemptAnswer(
            String(req.params.attemptId),
            req.user!.user_id,
            question_id,
            selected_option_id ?? null,
            Boolean(marked_for_review)
          );
        } else {
          throw err;
        }
      }
      res.json({ answer: saved });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save response.';
      res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ error: msg });
    }
  });

  app.post('/api/attempts/:attemptId/submit', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      let review;
      try {
        review = isSupabaseConfigured()
          ? await supabaseStore.submitAttempt(String(req.params.attemptId), req.user!.user_id)
          : cbtStore.submitAttempt(String(req.params.attemptId), req.user!.user_id);
      } catch (err) {
        if (isSupabaseConfigured() && isSchemaMissingError(err)) {
          review = cbtStore.submitAttempt(String(req.params.attemptId), req.user!.user_id);
        } else {
          throw err;
        }
      }
      res.json(review);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to submit exam.';
      res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ error: msg });
    }
  });

  app.get('/api/attempts/:attemptId/review', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      let review;
      try {
        review = isSupabaseConfigured()
          ? await supabaseStore.getAttemptReview(
              String(req.params.attemptId),
              req.user!.user_id,
              req.user!.role === 'admin'
            )
          : cbtStore.getAttemptReview(
              String(req.params.attemptId),
              req.user!.user_id,
              req.user!.role === 'admin'
            );
      } catch (err) {
        if (isSupabaseConfigured() && isSchemaMissingError(err)) {
          review = cbtStore.getAttemptReview(
            String(req.params.attemptId),
            req.user!.user_id,
            req.user!.role === 'admin'
          );
        } else {
          throw err;
        }
      }
      res.json(review);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load review.';
      res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ error: msg });
    }
  });

  // ---- Admin Studio Routes (Strict role = 'admin' enforcement) ----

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
        marks: typeof marks === 'number' && marks > 0 ? marks : 1,
        negative_marks: typeof negative_marks === 'number' && negative_marks >= 0 ? negative_marks : 0.25,
      };

      const created = isSupabaseConfigured()
        ? await supabaseStore.createAdminQuestion(payload)
        : cbtStore.createAdminQuestion(payload);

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
      const exam = isSupabaseConfigured()
        ? await supabaseStore.toggleExamPublished(String(req.params.examId), is_published)
        : cbtStore.toggleExamPublished(String(req.params.examId), is_published);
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
      const payload = {
        exam_id: String(req.params.examId),
        question_id,
        section_id,
        marks: typeof marks === 'number' && marks > 0 ? marks : 1,
        negative_marks: typeof negative_marks === 'number' && negative_marks >= 0 ? negative_marks : 0.25,
      };
      const mapping = isSupabaseConfigured()
        ? await supabaseStore.mapQuestionToExam(payload)
        : cbtStore.mapQuestionToExam(payload);
      res.status(201).json({ mapping });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to assign question.' });
    }
  });

  // ---- Phase 3 Admin Panel & Safe Gemini Explanation Routes ----
  registerAdminPhase3Routes(app, requireAuth, requireAdmin);

  // ---- Phase 4 Student Platform Routes ----
  registerStudentPlatformRoutes(app, requireAuth, getAppOrigin);

  // ---- Phase 5 CBT Exam Engine Routes ----
  registerCbtRoutes(app, requireAuth);

  // ---- Frontend Serving (Vite Dev Middleware or Built Static Dist) ----

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const modeLabel = isSupabaseConfigured() ? 'Supabase PostgreSQL' : 'Local Fallback';
    console.log(`Kinesis CBT server listening on http://0.0.0.0:${PORT} [${modeLabel}]`);

    if (isSupabaseConfigured()) {
      void (async () => {
        try {
          const counts = await supabaseStore.getTableRowCounts();
          if (counts.exam_categories === 0 && counts.exams === 0) {
            await supabaseStore.seedCatalogToSupabase();
            console.log('Seeded default PE exam catalog & Free Mock Test into Supabase.');
          }
        } catch {
          // Non-blocking: schema may not be initialized yet
        }
      })();
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start Kinesis CBT server:', err);
  process.exit(1);
});
