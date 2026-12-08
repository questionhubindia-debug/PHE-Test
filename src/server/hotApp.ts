import 'dotenv/config';
import type { Express, Request, Response } from 'express';
import type { Profile } from '../types/database.ts';
import { adminPhase3Store } from './adminPhase3Store.ts';
import {
  clearSessionCookie,
  createBaseExpressApp,
  getAppOrigin,
  isSchemaMissingError,
  requireAuth,
  setSessionCookie,
  type AuthenticatedRequest,
} from './authMiddleware.ts';
import { getOrSetCached } from './cache.ts';
import { registerCbtRoutes } from './cbt/cbtRoutes.ts';
import { registerEngagementRoutes } from './engagementRoutes.ts';
import { registerStudentFeedbackRoutes } from './feedbackRoutes.ts';
import { registerStudentPremiumRoutes } from './premiumRoutes.ts';
import { premiumStore } from './premiumStore.ts';
import { registerStudentReferralRoutes } from './referralRoutes.ts';
import { referralStore } from './referralStore.ts';
import { resolvePublicSeoOrigin } from './seoHead.ts';
import { cbtStore } from './store.ts';
import { registerStudentPlatformRoutes, toExamSlug } from './studentRoutes.ts';
import {
  buildGoogleOAuthUrl,
  getSupabaseAuthCapability,
  isSupabaseConfigured,
  supabaseStore,
} from './supabaseStore.ts';

export function registerHotApiRoutes(app: Express): void {
  // ---- Authentication Routes (Supabase Auth + Google OAuth + Persistent Session Cookie) ----

  app.get('/api/auth/providers', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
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
    <title>Completing Sign In — The Physical Education</title>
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
          window.location.replace('/dashboard' + window.location.hash);
        } else {
          document.getElementById('status').textContent = 'Sign-in could not be completed';
          document.getElementById('detail').textContent = errDesc || 'Please close this window and try again.';
        }
      })();
    </script>
  </body>
</html>`);
  });

  app.get('/api/auth/me', async (req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.user) {
      const cachedWallet = referralStore.getWalletByUserIdSync(req.user.user_id);
      const wallet = cachedWallet ?? (await referralStore.ensureUserWalletPersisted(req.user).catch(() => null));
      const token = setSessionCookie(req, res, req.user);
      res.json({ user: req.user, token, referral_code: wallet?.referral_code ?? null });
      return;
    }
    res.json({ user: null, token: null, referral_code: null });
  });

  // Exchange an OAuth Supabase access token for a 30-day persistent HttpOnly session cookie
  app.post('/api/auth/session', async (req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const bodyToken = typeof req.body?.access_token === 'string' ? req.body.access_token.trim() : '';
      let profile = req.user ?? null;
      if (!profile && bodyToken && isSupabaseConfigured()) {
        profile = await supabaseStore.resolveUserFromAccessToken(bodyToken);
      }
      if (!profile) {
        res.status(401).json({ error: 'Unable to verify authentication session.' });
        return;
      }
      const wallet = await referralStore.ensureUserWalletPersisted(profile).catch(() => null);
      const sessionToken = setSessionCookie(req, res, profile);
      res.json({ user: profile, token: sessionToken, referral_code: wallet?.referral_code ?? null });
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Unable to establish session.' });
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    clearSessionCookie(req, res);
    res.json({ ok: true });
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
      const { full_name, email, password, target_exam, referral_code } = req.body ?? {};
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

      const fwd = (req.headers['x-forwarded-for'] as string) || '';
      const clientIp = (fwd.split(',')[0] || req.ip || 'unknown').trim();

      if (isSupabaseConfigured()) {
        const result = await supabaseStore.registerStudent(full_name, email, password);
        if (typeof target_exam === 'string' && target_exam.trim()) {
          adminPhase3Store.setStudentTargetExam(result.user.user_id, target_exam);
        }
        let referralOutcome: { applied: boolean; welcome_coins_awarded: number; message: string } | null = null;
        if (typeof referral_code === 'string' && referral_code.trim()) {
          referralOutcome = await referralStore
            .recordReferralOnSignup({
              newUser: result.user,
              referralCodeRaw: referral_code,
              clientIp,
              enforceFreshAccountWindow: false,
            })
            .catch(() => null);
        }
        const wallet = await referralStore.ensureUserWalletPersisted(result.user).catch(() => null);
        const sessionToken = setSessionCookie(req, res, result.user);
        res.status(201).json({
          user: result.user,
          token: sessionToken,
          referral_code: wallet?.referral_code ?? null,
          referral_applied: Boolean(referralOutcome?.applied),
          welcome_coins_awarded: referralOutcome?.welcome_coins_awarded ?? 0,
        });
        return;
      }

      const profile = cbtStore.registerStudent(full_name, email, password);
      if (typeof target_exam === 'string' && target_exam.trim()) {
        adminPhase3Store.setStudentTargetExam(profile.user_id, target_exam);
      }
      let referralOutcome: { applied: boolean; welcome_coins_awarded: number; message: string } | null = null;
      if (typeof referral_code === 'string' && referral_code.trim()) {
        referralOutcome = await referralStore
          .recordReferralOnSignup({
            newUser: profile,
            referralCodeRaw: referral_code,
            clientIp,
            enforceFreshAccountWindow: false,
          })
          .catch(() => null);
      }
      const wallet = await referralStore.ensureUserWalletPersisted(profile).catch(() => null);
      const token = setSessionCookie(req, res, profile);
      res.status(201).json({
        user: profile,
        token,
        referral_code: wallet?.referral_code ?? null,
        referral_applied: Boolean(referralOutcome?.applied),
        welcome_coins_awarded: referralOutcome?.welcome_coins_awarded ?? 0,
      });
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
        const wallet = await referralStore.ensureUserWalletPersisted(result.user).catch(() => null);
        const sessionToken = setSessionCookie(req, res, result.user);
        res.json({
          user: result.user,
          token: sessionToken,
          referral_code: wallet?.referral_code ?? null,
        });
        return;
      }

      const profile = cbtStore.loginWithPassword(email, password);
      if (!profile) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      const wallet = await referralStore.ensureUserWalletPersisted(profile).catch(() => null);
      const token = setSessionCookie(req, res, profile);
      res.json({
        user: profile,
        token,
        referral_code: wallet?.referral_code ?? null,
      });
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Sign-in failed.' });
    }
  });

  app.post('/api/auth/demo-student', (req: Request, res: Response) => {
    if (isSupabaseConfigured()) {
      res.status(400).json({
        error: 'Supabase Auth is active — please sign in with Google or register a student account.',
      });
      return;
    }
    try {
      const profile = cbtStore.getDemoStudentProfile();
      const token = setSessionCookie(req, res, profile);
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
        const sessionToken = setSessionCookie(req, res, result.user);
        res.status(201).json({ user: result.user, token: sessionToken });
        return;
      }

      const profile = cbtStore.claimFirstRunAdmin(full_name, email, password);
      const token = setSessionCookie(req, res, profile);
      res.status(201).json({ user: profile, token });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Admin setup failed.';
      res.status(msg.includes('already') ? 403 : 400).json({ error: msg });
    }
  });

  app.post('/api/auth/admin-passcode', async (req: Request, res: Response) => {
    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || !passcode) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }
    let profile = cbtStore.loginAdminWithPasscode(passcode);
    if (!profile) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    if (isSupabaseConfigured()) {
      try {
        profile = await supabaseStore.ensureSupabaseProfile(profile);
      } catch (err) {
        if (!isSchemaMissingError(err)) {
          res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to sync admin profile.' });
          return;
        }
      }
    }
    const token = setSessionCookie(req, res, profile);
    res.json({ user: profile, token });
  });

  // ---- Public Exam Catalog (Tables 2, 3, 4) ----

  app.get('/api/categories', async (req: AuthenticatedRequest, res: Response) => {
    try {
      await adminPhase3Store.ensureHydrated();
      const rawCategories = isSupabaseConfigured()
        ? await supabaseStore.listCategories()
        : cbtStore.listCategories();
      const enriched = adminPhase3Store.enrichCategories(rawCategories);
      const isAdminCaller = req.user?.role === 'admin';
      const categories = isAdminCaller
        ? enriched
        : adminPhase3Store.filterVisibleCategories(enriched);
      res.setHeader(
        'Cache-Control',
        isAdminCaller ? 'private, no-store' : 'public, s-maxage=30, stale-while-revalidate=120'
      );
      res.json({ categories, supabaseSchemaPending: false });
    } catch (err) {
      if (isSupabaseConfigured() && isSchemaMissingError(err)) {
        const categories = adminPhase3Store.enrichCategories(cbtStore.listCategories());
        res.json({ categories, supabaseSchemaPending: true });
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
      if (!includeUnpublished) {
        res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      }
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
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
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
      const cleanExamId = exam_id.trim();
      await Promise.all([
        adminPhase3Store.ensureHydrated(),
        premiumStore.ensureUserHydrated(req.user!.user_id),
      ]);
      const access = premiumStore.checkExamAccess(req.user, cleanExamId, true);
      if (!access.allowed) {
        res.status(402).json({
          error: 'This is a premium mock test. Unlock it with a coupon code or online payment to begin.',
          code: 'PAYMENT_REQUIRED',
        });
        return;
      }
      const meta = adminPhase3Store.getTestMeta(cleanExamId, true);
      const nowMs = Date.now();
      if (meta.start_time && Date.parse(meta.start_time) > nowMs) {
        res.status(400).json({ error: 'This test is not yet open for attempts.' });
        return;
      }
      if (meta.end_time && Date.parse(meta.end_time) <= nowMs) {
        res.status(400).json({ error: 'The availability window for this test has ended.' });
        return;
      }
      let session;
      try {
        session = isSupabaseConfigured()
          ? await supabaseStore.startOrResumeAttempt(req.user!.user_id, cleanExamId, Boolean(force_new), req.user)
          : cbtStore.startOrResumeAttempt(req.user!.user_id, cleanExamId, Boolean(force_new));
      } catch (err) {
        if (isSupabaseConfigured() && isSchemaMissingError(err)) {
          cbtStore.ensureProfile(req.user!);
          session = cbtStore.startOrResumeAttempt(req.user!.user_id, cleanExamId, Boolean(force_new));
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
      await premiumStore.ensureUserHydrated(req.user!.user_id);
      const access = premiumStore.checkExamAccess(req.user, session.exam.exam_id, session.exam.is_published);
      if (!access.allowed) {
        res.status(402).json({
          error: 'This is a premium mock test. Unlock it with a coupon code or online payment to continue.',
          code: 'PAYMENT_REQUIRED',
        });
        return;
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

  // ---- Search Engine Crawl Directives & Dynamic XML Sitemap ----

  app.get('/robots.txt', (req: Request, res: Response) => {
    const baseUrl = resolvePublicSeoOrigin(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        'Disallow: /admin',
        'Disallow: /dashboard',
        'Disallow: /results',
        'Disallow: /feedback',
        'Disallow: /subscriptions',
        'Disallow: /profile',
        'Disallow: /exam/',
        'Disallow: /login',
        'Disallow: /register',
        'Disallow: /forgot-password',
        'Disallow: /reset-password',
        'Disallow: /auth/',
        '',
        `Sitemap: ${baseUrl}/sitemap.xml`,
        '',
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', async (req: Request, res: Response) => {
    const baseUrl = resolvePublicSeoOrigin(req);
    const xml = await getOrSetCached(`seo:sitemap:${baseUrl}`, 60_000, async () => {
      const today = new Date().toISOString().slice(0, 10);
      const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

      const staticEntries: Array<{ path: string; changefreq: string; priority: string }> = [
        { path: '/', changefreq: 'daily', priority: '1.0' },
        { path: '/physical-education-india', changefreq: 'weekly', priority: '0.95' },
        { path: '/mock-tests', changefreq: 'daily', priority: '0.95' },
        { path: '/pricing', changefreq: 'weekly', priority: '0.92' },
        { path: '/refer', changefreq: 'weekly', priority: '0.88' },
        { path: '/daily-challenge', changefreq: 'daily', priority: '0.90' },
        { path: '/leaderboard', changefreq: 'daily', priority: '0.88' },
        { path: '/physical-education-exams', changefreq: 'weekly', priority: '0.90' },
        { path: '/practice-questions', changefreq: 'weekly', priority: '0.85' },
        { path: '/about-us', changefreq: 'monthly', priority: '0.80' },
        { path: '/contact-us', changefreq: 'monthly', priority: '0.60' },
        { path: '/privacy-policy', changefreq: 'yearly', priority: '0.40' },
        { path: '/terms-and-conditions', changefreq: 'yearly', priority: '0.40' },
        { path: '/disclaimer', changefreq: 'yearly', priority: '0.40' },
        { path: '/refund-and-cancellation-policy', changefreq: 'yearly', priority: '0.40' },
        { path: '/cookie-policy', changefreq: 'yearly', priority: '0.40' },
      ];

      const toFolderSlug = (name: string) =>
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');

      let folderEntries: Array<{ path: string; changefreq: string; priority: string }> = [];
      let examEntries: Array<{ path: string; lastmod: string }> = [];
      try {
        await adminPhase3Store.ensureHydrated();
        const [rawCategories, exams] = await Promise.all([
          isSupabaseConfigured() ? supabaseStore.listCategories() : Promise.resolve(cbtStore.listCategories()),
          isSupabaseConfigured() ? supabaseStore.listExams(false) : Promise.resolve(cbtStore.listExams(false)),
        ]);
        const visibleFolders = adminPhase3Store.filterVisibleCategories(
          adminPhase3Store.enrichCategories(rawCategories)
        );
        const visibleFolderIds = new Set(visibleFolders.map((c) => c.category_id));
        const seenSlugs = new Set<string>();
        for (const folder of visibleFolders) {
          const slug = toFolderSlug(folder.category_name);
          if (!slug || seenSlugs.has(slug)) continue;
          seenSlugs.add(slug);
          const depth = adminPhase3Store.getCategoryDepth(folder.category_id, rawCategories);
          folderEntries.push({
            path: `/mock-tests?segment=${slug}`,
            changefreq: 'daily',
            priority: depth === 0 ? '0.95' : depth === 1 ? '0.90' : '0.85',
          });
        }
        examEntries = exams
          .filter((e) => e.is_published && visibleFolderIds.has(e.category_id))
          .map((e) => ({
            path: `/mock-tests/${toExamSlug(e.exam_name)}`,
            lastmod: (e.created_at || today).slice(0, 10),
          }));
      } catch {
        const fallbackExams = cbtStore.listExams(false);
        examEntries = fallbackExams
          .filter((e) => e.is_published)
          .map((e) => ({
            path: `/mock-tests/${toExamSlug(e.exam_name)}`,
            lastmod: today,
          }));
      }

      const urlsXml = [
        ...staticEntries.map(
          (item) => `  <url>
    <loc>${escapeXml(`${baseUrl}${item.path}`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${item.changefreq}</changefreq>
    <priority>${item.priority}</priority>
  </url>`
        ),
        ...folderEntries.map(
          (item) => `  <url>
    <loc>${escapeXml(`${baseUrl}${item.path}`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${item.changefreq}</changefreq>
    <priority>${item.priority}</priority>
  </url>`
        ),
        ...examEntries.map(
          (item) => `  <url>
    <loc>${escapeXml(`${baseUrl}${item.path}`)}</loc>
    <lastmod>${item.lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`
        ),
      ].join('\n');

      return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlsXml}
</urlset>
`;
    });

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.send(xml);
  });

  registerStudentPlatformRoutes(app, requireAuth, getAppOrigin);
  registerStudentPremiumRoutes(app, requireAuth);
  registerStudentReferralRoutes(app, requireAuth);
  registerStudentFeedbackRoutes(app, requireAuth);
  registerEngagementRoutes(app);
  registerCbtRoutes(app, requireAuth);
}

export function createHotApiApp(): Express {
  const app = createBaseExpressApp();
  registerHotApiRoutes(app);
  return app;
}
