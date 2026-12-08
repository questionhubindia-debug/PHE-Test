# The Physical Education (`thephysicaleducation.in`) — Complete Feature, Specification & Architecture Report

> **Platform Name**: **The Physical Education** ([https://thephysicaleducation.in](https://thephysicaleducation.in))  
> **Domain Focus**: Bilingual (English & हिन्दी) Competitive Computer-Based Testing (CBT) Platform for Physical Education India (UP TGT `+3 / -1`, UP PGT, UGC NET Paper 2, KVS, NVS, DSSSB, RPSC PTI, LT Grade, EMRS, B.P.Ed. & M.P.Ed. Entrances)  
> **Report Location**: `/report.md` (Project Root)

---

## 1. Platform Overview & Core Stack

**The Physical Education** is a full-stack React + TypeScript Single Page Application backed by modular Express REST APIs, Vercel Edge & Serverless Functions, and Supabase PostgreSQL with Row Level Security (RLS), `SECURITY DEFINER` grading RPCs, Cashfree Payment Gateway integration, Refer & Earn coin wallet, Daily Challenge + Weekly Leaderboard, Student Question Feedback monitoring, and a 10-tab Role-Protected Admin Control Centre.

| Layer | Technology / Specification |
| --- | --- |
| **Frontend Framework** | React `19.0.1`, TypeScript `7.0.2`, Vite `8.3.0`, Tailwind CSS v4 (`4.3.3`) |
| **Icons & Typography** | `lucide-react` (`0.546.0`), `DM Sans`, `JetBrains Mono`, `Noto Sans Devanagari` |
| **Backend Runtime** | Express `4.21.2` + `compression` (`1.8.2`), `tsx` (`4.21.0`) in local dev (`server.ts`, Port `3000`) |
| **Database & Auth** | Supabase (`@supabase/supabase-js` `2.120.0`) — PostgreSQL + Auth + RLS + RPC (`submit_exam_attempt`), with local fallback (`src/server/store.ts`) |
| **Payment Gateway** | Cashfree PG API (`v2023-08-01`) + HMAC-SHA256 Webhook verification |
| **Analytics & SEO** | Google Tag Manager (`GTM-WX3VFSKP`), Server-Side GA4 Data API reporting, Server-side dynamic HTML meta + JSON-LD injector (`seoHead.ts`), dynamic `/sitemap.xml` & `/robots.txt` |
| **Deployment Topology** | Vercel Static CDN (`dist/`) + Split Serverless Functions (`api/index.ts` `15s`, `api/admin.ts` `30s`) via `vercel.json` |

---

## 2. Complete Feature Inventory

### 2.1 Public Portal & SEO Pages (`src/App.tsx`, `PublicHomePage.tsx`, `PublicContentPages.tsx`)
1. **Home Landing Page (`/`)**:
   - Promotional hero slider with clickable 5-slide exam track cards (`India's First PE Real-CBT`, `UP TGT (+3 / -1)`, `Free 125-Q Mock`, `UGC NET Paper 2`, `KVS / NVS / B.P.Ed.`).
   - Quick-discovery navigation strip across UP TGT segments (`Topic Wise Test`, `Full Mock Test`, `Practice Set`), Physical Education India guide, Pricing, Daily Challenge, and Practice MCQs.
   - Compact **Free Mock Tests** showcase (3 × 10-Question Bilingual Quick Sets + 1 × 90-MCQ Full Paper under UP TGT `+3 / -1` marking).
   - Exam track cards, bilingual platform differentiators, FAQ accordion (`HOME_FAQS`), and footer links.
2. **Test Catalog & Exam Preview (`/mock-tests`, `/mock-tests/:idOrSlug`)**:
   - Segment filtering (`up-tgt`, `topic-wise-test`, `full-mock-test`, `practice-set`, `mock-tests`), nested folder hierarchy filtering, free/paid toggle, keyword search, sorting (`latest`, `popular`, `duration`), pagination (`9` items/page).
   - Detailed test landing page with syllabus sections, marking scheme, schedule window state (`live`, `upcoming`, `expired`), attempt limits, access status (`free`, `unlocked`, `all_access`, `locked`), and Course Schema.org JSON-LD.
3. **Exam Instructions Gate (`/mock-tests/:idOrSlug/instructions`)**:
   - Protected pre-exam screen displaying official NTA rules, section breakdown, marking rules, checkbox consent, and **Start Examination** button returning a pre-loaded `AttemptSessionPayload` (zero redundant fetch when entering CBT).
4. **Practice Question Explorer (`/practice-questions`)**:
   - Topic-wise MCQ exploration backed by active question counts and bilingual search.
5. **Editorial & Legal Permalinks**:
   - `/physical-education-india`, `/physical-education-exams`, `/about-us`, `/contact-us`, `/privacy-policy`, `/terms-and-conditions`, `/disclaimer`, `/refund-and-cancellation-policy`, `/cookie-policy`.
   - Automatic canonical HTTP 301 & SPA redirects from legacy `/student/*` and `/refer-and-earn` routes to clean root permalinks.

### 2.2 Official NTA UGC-NET Bilingual CBT Engine (`src/components/student/cbt/`)
1. **Official NTA UI Parity & Mobile `100dvh` Mode**:
   - Deep navy `#0b3564` header with `Home`, `Pause` (when enabled), and `Fullscreen` controls.
   - Candidate metadata strip: avatar badge, Candidate Name, Exam Title, Subject/Section strip, live server-anchored countdown timer (`HH:MM:SS`), and instant **Language Switcher** (`English`, `Hindi`, `English & Hindi`).
   - Single-pane question workspace (`CbtWorkspaceAndSidebar.tsx`) with top/bottom scroll shortcuts, image-based question rendering, `(1)`–`(4)` clickable option cards, and synchronized `1)`–`4)` radio strip.
2. **5-State Question Palette & Action Controls**:
   - Action row: `SAVE & NEXT`, `CLEAR`, `SAVE & MARK FOR REVIEW`, `MARK FOR REVIEW & NEXT`, plus `<< BACK`, `NEXT >>`, and `SUBMIT`.
   - 8-column collapsible question grid tracking official states via `src/lib/cbt/cbtStatus.ts`:
     1. `Not Visited`
     2. `Not Answered`
     3. `Answered`
     4. `Marked for Review`
     5. `Answered & Marked for Review` (counted for evaluation)
3. **Zero-Latency Optimistic Execution & Crash Recovery**:
   - Option clicks, saves, and palette jumps update React state in `0 ms` without waiting on the network.
   - Debounced answer sync (`320 ms` on option selection; immediate coalesced `PUT` with `next_question_id` & `time_spent_delta_sec` on `SAVE & NEXT`; `500 ms` debounced `POST /visit`).
   - Monotonic per-question sequence guard (`answerSeqRef`) drops out-of-order responses.
   - Local crash recovery (`src/lib/cbt/cbtRecovery.ts`) buffers unsynced answers under `phe_cbt_recovery_<attemptId>` in `localStorage` (UUIDs & flags only — zero tokens/PII/answer keys) and flushes automatically on reconnect or before submit.
4. **Authoritative Server Timer, Pauses & Idempotent Submission (`attemptLifecycle.ts`, `cbtRoutes.ts`)**:
   - Server-tracked `deadline_at`, per-question elapsed seconds, `pause_allowed` quota (up to `3` pauses, max `10 min` each), and deadline extension upon resume.
   - Lock-protected submission (`inFlightSubmissions`) invokes `public.submit_exam_attempt(uuid)` / `supabaseStore.submitAttempt()`, preventing double submission on simultaneous auto-submit + manual click.

### 2.3 Post-Exam Results, Analytics & Review (`/results`, `PeResultsView.tsx`)
- Attempt history table with status (`In Progress` / `Submitted`), scores, accuracy %, and section breakdown.
- Detailed post-submission Question Review unlocks **only after `status === 'submitted'`**, showing user selection, official answer key from `question_answer_key`, bilingual explanation, marks awarded (`+marks` / `-negative_marks`), and a built-in **Report Answer / Question Issue** button.

### 2.4 Daily Challenge & Weekly Leaderboard (`/daily-challenge`, `/leaderboard`, `dailyChallengeStore.ts`)
- **IST-Synchronized Daily Quiz**: Refreshes daily at `00:00 IST` (`UTC+5:30`) using deterministic daily question selection from active MCQs.
- **Tiered Quotas**:
  - **Free / Guest / Signed-In Users**: `10` MCQs per day.
  - **Paid Pass Members** (`UP TGT Pass` or `All Exam Pass`): `20` MCQs per day (`10` bonus MCQs unlocked).
- **Scoring & Streak Multipliers**:
  - `+10` points per correct answer.
  - Consecutive-day streak bonus: `+5` points per streak day, capped at `+25` points/day (`STREAK_BONUS_PER_DAY = 5`, `MAX_STREAK_BONUS = 25`).
- **Weekly Leaderboard (`/leaderboard`)**:
  - Aggregates weekly IST Monday–Sunday (`YYYY-Www`) submissions, showing rank, student display name, tier badge, best accuracy, total weekly points, active streaks, and live countdown until Monday `00:00 IST` reset.
- **Sub-10ms Warm Serving**: Pre-warmed at server boot (`warmDailyChallengeCache()`) and served with SWR caching (`engagementRoutes.ts`).

### 2.5 Premium Monetization, Coupons & Cashfree Checkout (`/pricing`, `/subscriptions`, `premiumStore.ts`, `premiumRoutes.ts`)
1. **Subscription Tiers (Server-Authoritative INR Pricing)**:
   - **UP TGT Physical Education — Complete Test Series (`up_tgt_pass`)**: Default `₹279` (MRP `₹999`, `365 days` validity) — unlocks all UP TGT mock tests.
   - **All Exam Test Pass — Complete PE India (`all_exam_pass`)**: Default `₹499` (MRP `₹1,999`, `365 days` validity) — unlocks UP TGT + UP PGT, LT Grade, UGC NET Paper 2, KVS, NVS, DSSSB, EMRS, B.P.Ed./M.P.Ed. + 20 Daily Challenge MCQs.
   - **Single Test Unlock (`single_test`)**: Per-test pricing (configurable per exam in Admin Panel; default `₹21`, MRP `₹99`).
2. **Coupons & Discounts**:
   - Percentage or flat INR coupons scoped to `any`, `single_test`, or `all_access` (and optional `exam_ids`), enforcing `max_uses`, `per_user_limit`, and `expires_at`.
   - `100%` coupons redeem directly without gateway payment.
   - Partial Referral Coin redemption stacks cleanly during checkout (`1 Coin = ₹1` discount, leaving minimum `₹1` payable on Cashfree PG when coins cover less than 100%, or server-calculated discount).
3. **Cashfree Payment Pipeline**:
   - Creates Cashfree PG Orders (`orders` API `2023-08-01`) with automatic `sandbox` vs `production` credential mismatch detection.
   - Supports live verification polling (`/api/student/payments/verify`, `/check-status`, `/sync`) + remote order reconstruction (`reconstructOrderFromCashfree`) across serverless instances.
   - Webhook handler (`POST /api/webhooks/cashfree`) verifies `x-webhook-signature` HMAC-SHA256 in constant time and enforces a `15-minute` timestamp window before idempotently issuing entitlements, deducting applied coins, and crediting referrer bonuses.

### 2.6 Refer & Earn + Coin Wallet (`/refer`, `referralStore.ts`, `referralRoutes.ts`)
- Every user receives a permanent unique referral code (`referral_wallets`, 1:1 with `profiles`) upon registration, OAuth sign-in, or `/api/auth/me`.
- **Reward Mechanics** (configurable via Admin Panel / `referral_settings`):
  - **Referrer Signup Reward**: `10 Coins` when a friend registers via referral link/code (capped at `max_signup_coins_cap = 100 Coins`).
  - **Referred Friend Welcome Bonus**: `10 Coins` upon signup (`welcome_bonus_coins`).
  - **Subscription Purchase Bonuses**:
    - UP TGT Pass (`₹279`): `+80 Coins` to referrer.
    - All Exam Pass (`₹499`): `+125 Coins` to referrer.
    - Single Test Purchase: `+5 Coins` to referrer.
- **Anti-Abuse Controls**: Self-referral blocked (DB check + store guard), fresh-account claim window check, HMAC-hashed IP rate limiting (`REFERRAL_IP_SALT`), and order-level idempotency (`rewarded_order_ids`).
- **Coin Redemptions**: Students can redeem coins directly for passes (`/api/student/referrals/redeem-pass`) or apply partial coin discounts on Cashfree checkout. All credits/debits write immutable rows to `referral_coin_ledger`.

### 2.7 Student Question Feedback & Answer Error Pipeline (`/feedback`, `QuestionFeedbackWidget.tsx`, `feedbackStore.ts`, `feedbackRoutes.ts`)
- **Three Submission Entry Points**:
  1. Directly from **Mock Test Question Review** (`mock_test` source)
  2. Directly from **Daily Challenge Question Review** (`daily_challenge` source)
  3. Standalone **Question Feedback Workspace (`/feedback`)** with searchable question picker across all active/attempted questions (`student_section` source)
- **Structured Issue Categories**: `wrong_answer_key`, `wrong_explanation`, `question_error`, `translation_issue`, `other`, optional `suggested_option_id`, and detailed student comment + frozen `question_snapshot` JSON.
- **Admin Monitoring & Resolution Queue**: Connected directly to Admin Panel → **Question Feedback** (`AdminFeedbackModule.tsx`) with status filters (`pending`, `under_review`, `resolved_fixed`, `dismissed`), optional live question/answer-key correction sync, admin resolution notes, and timestamped audit tracking.

### 2.8 Role-Protected 10-Tab Admin Control Centre (`/admin`, `PeAdminView.tsx`, `src/components/admin/*`)
Every admin endpoint enforces `requireAdmin` (`role === 'admin'`). Tabs:
1. **Overview (`AdminDashboardAndTaxonomy.tsx`)**: Platform KPIs (questions, published tests, students, attempts, recent JSON imports, recent attempts, Supabase verification & seed trigger).
2. **Analytics (`AdminAnalyticsModule.tsx`)**: Google Analytics 4 Data API integration (`realtime_active_users`, 30-day sessions/views/users trend, top pages, acquisition channels) via `GA4_SERVICE_ACCOUNT_JSON` + `GA4_PROPERTY_ID`, paired with GTM `GTM-WX3VFSKP`.
3. **Upload JSON (`AdminJsonUploadModule.tsx`, `jsonImport.ts`)**: Bulk JSON ingestion in 3 modes (`new_test`, `append_test`, `bank_only`) accepting arrays, `{ en, hi }` bilingual objects, `A/B/C/D` or `option_a`–`option_d` schemas, 0/1-based/letter/text answer matching, and row-level validation preview.
4. **Tests & Questions (`AdminTestSeriesModule.tsx`, `AdminQuestionBank.tsx`)**: Full Mock Test builder/editor, bulk status actions, schedule windows (`start_time`/`end_time`), attempt limits, preview, publish toggle, paginated Question Bank search/CRUD/duplication/workflow status, and version history.
5. **Categories (`AdminCategoriesModule.tsx`)**: Create, edit, nest, hide/show, and reassign categories/folders safely before deletion.
6. **Subscriptions & Pricing (`AdminPremiumModule.tsx`)**: Configure `up_tgt_pass`, `all_exam_pass`, and default single-test prices, create/edit/delete coupons, inspect Cashfree orders & coupon redemptions, manually grant/extend/revoke student entitlements.
7. **Refer & Earn (`AdminPremiumModule.tsx` referrals view)**: Adjust global coin rates/caps, inspect referral attributions & wallets, manually credit/debit student coin balances, and run bulk wallet sync (`sync-all-users`).
8. **Question Feedback (`AdminFeedbackModule.tsx`)**: Triage student-reported wrong answers/explanations, update statuses, write resolution notes, and jump to question fixes.
9. **Students (`AdminOperationsModules.tsx`)**: Inspect registered students, profile details, attempt drill-downs, and suspend/reactivate accounts (`isUserSuspended`).
10. **Customize (`AdminCustomizationModule.tsx`)**: Platform defaults (name, default bilingual language, `+marks`/`-negative_marks`, review policy, default pricing, instructions, support email, announcement banner, target exam options), Subject/Topic taxonomy manager, and filterable Admin Audit Log.

---

## 3. System Architecture & Topology

### 3.1 Split-Bundle Architecture (Local Unified Node vs. Vercel Production)

```text
                        ┌──────────────────────────────────────────────┐
                        │           Browser (React 19 SPA)             │
                        │  • History API Router + React.lazy() Chunks  │
                        │  • Client Read Cache (studentApi.ts, 10–30s) │
                        │  • Prefetched CBT Session Handoff (0 ms Q1)  │
                        │  • Optimistic CBT UI + localStorage Recovery │
                        └──────────────┬───────────────┬───────────────┘
                                       │               │
                                       ▼               ▼
                        ┌──────────────────────────────────────────────┐
                        │         Vercel Edge Network / CDN            │
                        │  • Static /dist/* & /src/assets/*            │
                        │  • Caches public GET /api/* (s-maxage + SWR) │
                        │  • Rewrites routes to 2 serverless bundles   │
                        └──────────────┬───────────────┬───────────────┘
                                       │               │
    /api/*, /auth/callback,            │               │  /api/admin/*, /api/supabase/*,
    /sitemap.xml, /robots.txt          │               │  /api/blueprint/*
                                       ▼               ▼
              ┌─────────────────────────────┐   ┌─────────────────────────────┐
              │  Hot Function (api/index.ts)│   │ Admin Function(api/admin.ts)│
              │  maxDuration: 15s           │   │ maxDuration: 30s            │
              │  createHotApiApp()          │   │ createAdminApiApp()         │
              │  • Auth + OAuth + Sessions  │   │ • JSON Import + Test/Q CRUD │
              │  • Public Catalog + SEO     │   │ • Pricing, Referrals, Audit │
              │  • CBT Lifecycle + Submit   │   │ • Feedback Monitor + GA4    │
              │  • Cashfree + Feedback + DC │   │ • Supabase Verify / Seed    │
              └──────────────┬──────────────┘   └──────────────┬──────────────┘
                             │                                 │
                             └────────────────┬────────────────┘
                                              │ @supabase/supabase-js (service_role)
                                              │ (Fallback: src/server/store.ts JSON stores)
                                              ▼
                        ┌──────────────────────────────────────────────┐
                        │       Supabase PostgreSQL + Auth + RLS       │
                        │  • Migrations 001–005 (20+ tables + triggers)│
                        │  • Protected Table: question_answer_key      │
                        │  • SECURITY DEFINER RPC: submit_exam_attempt │
                        └──────────────────────────────────────────────┘
```

- **Local Development / Node Server (`server.ts`)**: Mounts `createApiApp()` (uniting `createHotApiApp()` + `registerAdminBundleRoutes()`), attaches Vite dev middleware (with SSR SEO head injection & HTML escaping in `seoHead.ts`), runs on `0.0.0.0:3000`, and warms catalog, Daily Challenge, and referral wallets on boot.
- **Production Vercel Build (`vite.config.ts`, `vercel.json`)**: `vite build` bundles vendor chunks (`vendor-react`, `vendor-icons`), copies `src/assets` into `dist/src/assets`, and prunes unreferenced `dist/assets/aistudio`. Edge rewrites route hot student/CBT traffic to `api/index.ts` and heavy admin/migration routes to `api/admin.ts`.

---

## 4. Database Architecture (`supabase/migrations/`)

| Migration | Tables / Objects Created | Key Purpose & Security |
| --- | --- | --- |
| **`001_initial_schema.sql`** | `profiles`, `exam_categories`, `exams`, `exam_sections`, `questions`, `question_options`, `question_answer_key`, `exam_question_map`, `exam_attempts`, `attempt_answers`, `is_admin()`, `submit_exam_attempt(uuid)`, `handle_new_user()` trigger | Core 10-table CBT schema with 6 B-tree indexes and RLS on all tables. `question_answer_key` is strictly admin-only (`answer_key_admin_only`); grading executes atomically inside PostgreSQL or trusted server RPC. |
| **`002_admin_panel_phase3.sql`** | `subjects`, `topics`, `question_versions`, `test_versions`, `import_jobs`, `import_job_rows`, `admin_audit_logs`, `platform_settings` | Admin taxonomy, question/test versioning, bulk JSON import logs, platform customization settings, and audit trail (RLS enabled, `service_role` managed). |
| **`003_premium_monetization.sql`** | `coupons`, `payment_orders`, `test_entitlements`, `coupon_redemptions` | Server-authoritative INR paise pricing (`cashfree`/`razorpay`/`coupon_free`/`admin_grant`), coupon caps, and per-user active entitlements. `coupons` is `service_role`-only to block coupon enumeration. |
| **`004_referral_system.sql`** | `referral_settings`, `referral_wallets`, `referral_attributions`, `referral_coin_ledger` | Global reward config, 1:1 user wallets with unique referral codes & self-referral constraints, signup/purchase attribution audit, and immutable coin ledger. |
| **`005_question_feedback.sql`** | `question_feedback` | Question correctness/explanation reports (`mock_test`, `daily_challenge`, `student_section`), frozen question snapshot JSONB, and admin resolution status/notes. |

### Profile & Foreign-Key Synchronization Pipeline (`supabaseStore.ts`, `authMiddleware.ts`, `hotApp.ts`)
- **`ensureSupabaseProfile(profile)`**: Deduplicates concurrent profile bootstrap via `inFlightProfileEnsures`, verifies/creates parent `auth.users` rows (creating a passwordless auth identity for the synthetic Passcode Admin `00000000-0000-4000-8000-000000000001`), handles `profiles_email_key` uniqueness conflicts safely, and upserts `public.profiles` with explicit role preservation.
- **Attempt Start Protection (`startOrResumeAttempt`)**: Guarantees the parent `public.profiles` row exists in PostgreSQL before inserting into `exam_attempts` (with single automatic FK recovery retry), preventing `exam_attempts_user_id_fkey` errors for Passcode Admin, Google OAuth, and newly registered accounts alike.

---

## 5. Authentication, Security & Multi-Layer Caching

### 5.1 Authentication & Session Model (`authMiddleware.ts`)
- **Dual-Channel Session Persistence**: Issues a **30-day `HttpOnly`, `SameSite=Lax` (or `None; Secure` inside cross-site frames) HMAC-SHA256 `tpe_session` cookie** alongside Bearer token support (`tpe_auth_token`) for preview iframes.
- **Zero-Network Token Verification**:
  - Local HMAC session tokens verify in `<0.1 ms` via `timingSafeEqual` + `tokenProfileCache` (up to `500` entries, `5 min` TTL).
  - Supabase JWTs verify locally via cached JWKS (`ES256`/`RS256`, 1h JWKS TTL) or `SUPABASE_JWT_SECRET` (`HS256`) before ever falling back to `supabase.auth.getUser()`.
- **Role & Abuse Guards**:
  - `requireAuth` rejects unauthenticated (`401`) and suspended (`403`) accounts.
  - `requireAdmin` enforces `req.user.role === 'admin'` (`403`).
  - Self-registration hardcodes `role: 'student'`; OAuth popup listener verifies `event.origin === window.location.origin`.

### 5.2 Multi-Layer Caching Strategy
1. **Browser Read Cache (`src/lib/studentApi.ts`)**: `10–30 s` in-memory GET cache (`60` entries max) + in-flight request deduplication; cleared cleanly on auth changes, attempt start, and submission.
2. **Vercel Edge CDN (`Cache-Control`)**:
   - `/robots.txt`: `s-maxage=3600, stale-while-revalidate=86400`
   - `/sitemap.xml`: `s-maxage=300, stale-while-revalidate=3600`
   - `/api/auth/providers`: `s-maxage=300, stale-while-revalidate=600`
   - `/api/categories`: `s-maxage=30–120, stale-while-revalidate=120–600`
   - `/api/exams`, `/api/practice/topics`, `/api/student/public-home`: `s-maxage=60, stale-while-revalidate=300`
   - Authenticated/CBT endpoints: `private, no-store`
3. **Server Stale-While-Revalidate Cache (`src/server/cache.ts`)**: `250`-entry SWR cache (`staleWindow = 4× TTL`) + promise dedupe for `exam_paper:<id>` (`300s`), `catalog:categories` (`120s`), `profile:<id>` (`300s`), `attempt_header:<id>` (`60s`), `catalog:practice_topics` (`45s`), immediately invalidated on admin catalog mutations (`invalidateCatalogCaches()`).

---

## 6. Complete API Endpoint Matrix

### 6.1 Hot Serverless Bundle (`api/index.ts` → `createHotApiApp()`)
- **Auth & Sessions (`hotApp.ts`, `studentRoutes.ts`)**: `GET /api/auth/providers`, `GET /api/auth/google/url`, `GET /auth/callback`, `GET /api/auth/me`, `POST /api/auth/session`, `POST /api/auth/logout`, `GET /api/auth/admin-status`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/demo-student`, `POST /api/auth/claim-admin`, `POST /api/auth/admin-passcode`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- **Public Catalog & SEO (`hotApp.ts`)**: `GET /api/categories`, `GET /api/exams`, `GET /api/practice/topics`, `PATCH /api/profile`, `GET /robots.txt`, `GET /sitemap.xml`
- **Student Portal (`studentRoutes.ts`)**: `GET /api/student/public-home`, `GET /api/student/dashboard`, `GET /api/student/tests`, `GET /api/student/tests/:testId`, `POST /api/student/tests/:testId/start`, `GET /api/student/practice`, `GET/PATCH /api/student/profile`, `GET /api/student/results`
- **Live CBT Engine (`cbtRoutes.ts` & legacy `/api/attempts/*`)**:
  - `GET /api/student/attempts/:attemptId` & `/session`
  - `PUT /api/student/attempts/:attemptId/answers/:questionId`
  - `PUT /api/student/attempts/:attemptId/questions/:questionId/review`
  - `POST /api/student/attempts/:attemptId/visit`
  - `POST /api/student/attempts/:attemptId/pause` & `/resume`
  - `POST /api/student/attempts/:attemptId/submit`
  - `GET /api/student/attempts/:attemptId/result` & `/review`
- **Daily Challenge & Leaderboard (`engagementRoutes.ts`)**: `GET /api/student/pricing`, `GET /api/student/daily-challenge`, `POST /api/student/daily-challenge/submit`, `GET /api/student/leaderboard/weekly`
- **Premium & Cashfree (`premiumRoutes.ts`)**: `GET /api/student/entitlements`, `POST /api/student/coupons/validate`, `POST /api/student/coupons/redeem`, `POST /api/student/payments/create-order`, `POST /api/student/payments/verify`, `POST /api/student/payments/check-status`, `POST /api/student/payments/sync`, `POST /api/webhooks/cashfree`
- **Refer & Earn (`referralRoutes.ts`)**: `GET /api/referrals/validate/:code`, `GET /api/student/referrals`, `POST /api/student/referrals/claim`, `POST /api/student/referrals/redeem-pass`
- **Student Feedback (`feedbackRoutes.ts`)**: `POST /api/student/question-feedback`, `GET /api/student/question-feedback/mine`

### 6.2 Admin Serverless Bundle (`api/admin.ts` → `createAdminApiApp()`)
- **Supabase & Schema Ops (`adminApp.ts`)**: `GET /api/supabase/verify`, `POST /api/supabase/seed`, `GET /api/blueprint/summary`, `GET /api/blueprint/sql`
- **Core Catalog & Overview (`adminApp.ts`, `adminRoutes.ts`)**: `GET /api/admin/overview`, `GET /api/admin/dashboard`, `GET/POST /api/admin/questions`, `GET/POST /api/admin/questions/bank`, `PATCH/DELETE /api/admin/questions/:questionId`, `POST /api/admin/questions/:questionId/duplicate`, `GET/POST /api/admin/exams`, `PATCH /api/admin/exams/:examId`, `POST /api/admin/exams/:examId/questions`
- **Test Series, Categories & Imports (`adminRoutes.ts`)**: `GET/POST /api/admin/import/json` (`history`), `GET/POST/PATCH/DELETE /api/admin/test-series`, `POST /api/admin/test-series/bulk`, `GET /api/admin/test-series/:examId/preview`, category CRUD & reassignment
- **Students, Settings, Audit & GA4 (`adminRoutes.ts`)**: `GET /api/admin/students`, `GET/PATCH /api/admin/students/:studentId`, `GET/POST/PATCH /api/admin/subjects`, `POST/PATCH /api/admin/topics`, `GET/PATCH /api/admin/settings`, `GET /api/admin/audit-log`, `GET /api/admin/analytics/overview`, `POST /api/admin/analytics/check`
- **Monetization, Referrals & Feedback Admin (`premiumRoutes.ts`, `referralRoutes.ts`, `feedbackRoutes.ts`)**: `GET /api/admin/premium/overview`, `PATCH /api/admin/premium/pass-config`, `POST/PATCH/DELETE /api/admin/premium/coupons`, `POST/PATCH/DELETE /api/admin/premium/entitlements`, `GET /api/admin/referrals/overview`, `PATCH /api/admin/referrals/config`, `POST /api/admin/referrals/adjust-coins`, `POST /api/admin/referrals/sync-all-users`, `GET /api/admin/feedback`, `PATCH /api/admin/feedback/:feedbackId`

---

## 7. Server-Side Environment Contract (`.env.example`)

All sensitive keys live strictly on the server (never prefixed with `VITE_`):

| Variable | Role |
| --- | --- |
| `APP_URL` | Canonical deployment origin for OAuth redirects (e.g. `https://thephysicaleducation.in`) |
| `SESSION_SECRET` | `32+` byte hex key for `tpe_session` HMAC-SHA256 signing |
| `ADMIN_PASSCODE` | Optional server-side admin passcode (falls back to first-run claimed admin password) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` | Supabase PostgreSQL, Auth, JWKS/HS256 verification, and service-role persistence |
| `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV`, `CASHFREE_WEBHOOK_SECRET` | Cashfree PG order creation, verification, and webhook signature validation |
| `GA4_PROPERTY_ID`, `GA4_SERVICE_ACCOUNT_JSON`, `GOOGLE_ANALYTICS_API_KEY` | Google Analytics 4 Data API reporting inside Admin Analytics |

---

## 8. Build & Runtime Scripts (`package.json`)

```bash
npm run dev      # Express + Vite unified dev server on port 3000
npm run lint     # Strict TypeScript check (tsc --noEmit)
npm run build    # Vite production SPA bundle -> dist/
npm start        # Production Node.js server (server.ts)
```
