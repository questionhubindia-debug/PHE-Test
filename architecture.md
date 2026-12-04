# The Physical Education (`thephysicaleducation.in`) — System Architecture

> **Website**: **The Physical Education** ([https://thephysicaleducation.in](https://thephysicaleducation.in))  
> **Founder**: Khilesh Sethiya (B.P.Ed., M.P.Ed., Ph.D. Scholar, UGC NET Qualified)  
> **System Architect & Developer**: Ashish Mehar ([me@ashishmehar.in](mailto:me@ashishmehar.in))  
> High-speed Computer-Based Testing (CBT) platform for Physical Education competitive exams (NTA UGC-NET / TGT / PGT / KVS / NVS / DSSSB / B.P.Ed. / M.P.Ed.), built with React 19, Vite 8, Tailwind CSS v4, Express 4, Vercel Serverless Functions, and Supabase PostgreSQL.

---

## 1. Executive Summary & Design Goals

**The Physical Education** (`thephysicaleducation.in`) is engineered for **zero-perceived-latency exam taking** on an NTA UGC-NET–style Computer-Based Testing interface while preserving strict server-side integrity for timing, answer keys, and grading.

### Core Architectural Principles
1. **0 ms Exam Interactions**: Clicking an option, saving, marking for review, or jumping across the 125-question palette updates the UI synchronously in browser memory while coalesced network writes run in the background.
2. **Split Serverless Topology**: On Vercel, latency-sensitive student, SEO (`/sitemap.xml`, `/robots.txt`), and CBT routes run in a lightweight function (`api/index.ts`), isolated from heavier Admin/JSON-import/Supabase-management routes (`api/admin.ts`).
3. **Zero-Leak Answer Key Isolation**: Correct options and explanations live in a dedicated RLS-protected table (`question_answer_key`) that is never queried during active exam sessions and only evaluated server-side upon final submission.
4. **Multi-Layer Caching & Clean SEO Permalinks**: Public catalog and metadata responses flow through Vercel Edge CDN (`s-maxage` + `stale-while-revalidate`), paired with clean canonical slug URLs (`/mock-tests/:slug`, `/physical-education-exams`, `/about-us`, legal pages), per-route Schema.org JSON-LD, and dynamic `/sitemap.xml`.
5. **Dual-Mode Storage**: Runs against Supabase PostgreSQL (with Row Level Security and RPC grading) in production, with an automatic in-memory/file fallback (`src/server/store.ts`) for instant local development without external credentials.
6. **Streamlined JSON Ingestion**: No AI/LLM or Excel runtime dependencies; admins upload structured JSON files directly into mock tests or the question bank with automatic schema normalization and cache invalidation.

---

## 2. Technology Stack

| Layer | Technology | Version / Notes |
| --- | --- | --- |
| **UI Framework** | React + TypeScript | React `19.0.1`, TypeScript `7.0.2` |
| **Bundler & Dev Server** | Vite + `@vitejs/plugin-react` | Vite `8.3.0`, SPA code-splitting via `React.lazy()` |
| **Styling** | Tailwind CSS v4 (`@tailwindcss/vite`) | `4.3.3`, utility-first CSS (`src/index.css`) |
| **Icons & Motion** | `lucide-react`, `motion` | `lucide-react` `0.546.0`, `motion` `12.23.24` |
| **API Runtime** | Express 4 + `tsx` | `express` `4.21.2`; Node/Express in dev (`server.ts`), split Vercel Functions in prod |
| **Database & Auth** | Supabase (`@supabase/supabase-js`) | `2.120.0`, PostgreSQL + Auth + RLS + `SECURITY DEFINER` RPC |
| **Hosting & Routing** | Vercel (`vercel.json`) | Static SPA CDN (`dist/`) + 2 Node.js Serverless Functions (`api/index.ts`, `api/admin.ts`) |

---

## 3. High-Level System Architecture

```text
                        ┌──────────────────────────────────────────────┐
                        │           Browser (React 19 SPA)             │
                        │  • History API Router + React.lazy() chunks  │
                        │  • Client Read Cache (studentApi.ts, 10–30s) │
                        │  • Prefetched Session Handoff (0ms Q1 load)  │
                        │  • NTA CBT Engine (0ms optimistic updates)   │
                        │  • LocalStorage Crash Recovery (cbtRecovery) │
                        └──────────────┬───────────────┬───────────────┘
                                       │               │
                 Static SPA Assets     │               │  HTTPS /api/* & /auth/callback
                 (HTML/JS/CSS/Images)  │               │
                                       ▼               ▼
                        ┌──────────────────────────────────────────────┐
                        │         Vercel Edge Network / CDN            │
                        │  • Serves /dist/* globally                   │
                        │  • Caches public GET /api/* (s-maxage + SWR) │
                        │  • Rewrites API paths to split functions     │
                        └──────────────┬───────────────┬───────────────┘
                                       │               │
          /api/student/*, /api/auth/*  │               │  /api/admin/*
          /api/exams, /auth/callback   │               │  /api/supabase/*
                                       │               │  /api/blueprint/*
                                       ▼               ▼
              ┌─────────────────────────────┐   ┌─────────────────────────────┐
              │  Hot Function (api/index.ts)│   │ Admin Function(api/admin.ts)│
              │  maxDuration: 15s           │   │ maxDuration: 30s            │
              │  createHotApiApp()          │   │ createAdminApiApp()         │
              │  • Local JWT/JWKS verify    │   │ • JSON Bulk Import Parser   │
              │  • Server SWR Cache         │   │ • Test & Question CRUD      │
              │  • CBT Attempt Lifecycle    │   │ • Student & Result Ops      │
              │  • Idempotent Submission    │   │ • Supabase Verify / Seed    │
              └──────────────┬──────────────┘   └──────────────┬──────────────┘
                             │                                 │
                             └────────────────┬────────────────┘
                                              │  @supabase/supabase-js (service_role)
                                              │  (or automatic fallback to src/server/store.ts)
                                              ▼
                        ┌──────────────────────────────────────────────┐
                        │           Supabase (PostgreSQL + Auth)       │
                        │  • 10 Core Tables + RLS enabled on all       │
                        │  • Table 7: question_answer_key (admin-only) │
                        │  • RPC: public.submit_exam_attempt(uuid)     │
                        │  • Trigger: on_auth_user_created -> profiles │
                        └──────────────────────────────────────────────┘
```

---

## 4. Repository & Module Structure

```text
/
├── api/
│   ├── index.ts                     # Vercel Serverless entry: Hot API (student, auth, CBT)
│   └── admin.ts                     # Vercel Serverless entry: Admin, JSON import, Supabase ops
├── server.ts                        # Local dev (Express + Vite middleware) & Node prod server (port 3000)
├── vercel.json                      # Build output, split function timeouts, Edge rewrite table
├── vite.config.ts                   # React + Tailwind v4 Vite configuration
├── .env.example                     # Server-side environment variable contract (no secrets)
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql   # 10 core CBT tables, 6 B-tree indexes, RLS, grading RPC
│       └── 002_admin_panel_phase3.sql # Extended admin tables (subjects, topics, versions, audit logs)
└── src/
    ├── main.tsx                     # React 19 root mount
    ├── App.tsx                      # History API SPA router, auth state, lazy route loader, session handoff
    ├── index.css                    # Tailwind CSS v4 import & global styles
    ├── types/
    │   ├── database.ts              # Core relational models (Profile, Exam, Question, Attempt, Review)
    │   ├── student.ts               # Student portal & CBT session/lifecycle payload types
    │   └── admin.ts                 # Admin dashboard, JSON import, student ops, audit types
    ├── lib/
    │   ├── api.ts                   # Base HTTP client, Bearer token storage, auth helpers
    │   ├── studentApi.ts            # Student portal client + 10–30s in-memory GET cache & dedupe
    │   ├── adminApi.ts              # Admin panel HTTP client
    │   ├── supabaseAdapter.ts       # Legacy/helper adapter for schema & verification
    │   └── cbt/
    │       ├── cbtApi.ts            # CBT session/answer/visit/pause/submit HTTP calls
    │       ├── cbtRecovery.ts       # LocalStorage crash-recovery buffer (no tokens/PII/answer keys)
    │       └── cbtStatus.ts         # 5-state NTA palette state machine & counter aggregation
    ├── components/
    │   ├── AuthModal.tsx            # Sign-in / Register / Admin login modal (lazy)
    │   ├── PeAdminView.tsx          # Simplified 4-tab Admin Panel shell (lazy)
    │   ├── PeResultsView.tsx        # Score card, section analytics, & post-submit question review
    │   ├── PeInstructionsAndExamViews.tsx # Shared exam instruction components
    │   ├── admin/
    │   │   ├── AdminDashboardAndTaxonomy.tsx # Overview metrics, recent imports/attempts
    │   │   ├── AdminJsonUploadModule.tsx     # JSON file uploader, preview, & import modes
    │   │   ├── AdminTestSeriesModule.tsx     # Mock test builder, publish toggle, preview
    │   │   ├── AdminQuestionBank.tsx         # Filterable question bank & CRUD editor
    │   │   └── AdminOperationsModules.tsx    # Students & Results inspection/suspension
    │   └── student/
    │       ├── PublicHomePage.tsx            # Public landing page & featured catalog
    │       ├── StudentAuthPages.tsx          # Dedicated login, register, password reset pages
    │       ├── StudentDashboardPage.tsx      # Logged-in student overview & recent attempts
    │       ├── StudentTestsPages.tsx         # Test catalog, test details, Start Exam trigger
    │       ├── StudentSecondaryPages.tsx     # Practice mode, results history, profile settings
    │       ├── StudentUiKit.tsx              # Shared UI primitives & navigation chrome
    │       └── cbt/
    │           ├── CbtExamPage.tsx           # NTA CBT orchestrator (0ms optimistic state + timers)
    │           ├── CbtTopAndBottomBars.tsx   # Navy header, candidate metadata band, action bar, footer
    │           ├── CbtWorkspaceAndSidebar.tsx# Question workspace, radio strip, collapsible 8-col palette
    │           └── CbtModals.tsx             # Pause, Submit summary, & Time-up modals
    └── server/
        ├── app.ts                   # Unified Express app composer (hot + admin) for local Node server
        ├── hotApp.ts                # Hot API: auth, OAuth callback, catalog, attempts, student + CBT routes
        ├── adminApp.ts              # Admin bundle: Supabase verify/seed, blueprint SQL, admin CRUD
        ├── authMiddleware.ts        # Local JWT/JWKS verification, token cache, role & suspension guards
        ├── cache.ts                 # In-memory Stale-While-Revalidate cache + in-flight deduplication
        ├── studentRoutes.ts         # Student portal endpoints + Edge Cache-Control headers
        ├── adminRoutes.ts           # Admin dashboard, JSON import, test series, question bank, students
        ├── jsonImport.ts            # Flexible JSON schema normalizer & validator (en/hi, option formats)
        ├── supabaseStore.ts         # Primary Supabase data access layer & cached queries
        ├── store.ts                 # Automatic in-memory/file fallback store when Supabase is unconfigured
        ├── adminPhase3Store.ts      # Supplemental admin metadata, suspension flags, import & audit history
        ├── bilingualBank125.ts      # Built-in 125-question bilingual (EN/HI) Physical Education mock bank
        ├── seedData.ts              # Default categories, exams, sections, and starter seed data
        └── cbt/
            ├── cbtRoutes.ts         # CBT session, answer upsert, visit, pause/resume, idempotent submit
            └── attemptLifecycle.ts  # Authoritative server timer, pause budget, per-question time tracking
```

---

## 5. Deployment Topology & Routing

The same Express route modules run in two deployment modes with zero code duplication:

### 5.1 Local Development & Node Server (`server.ts`)
- Runs a single Express process on **port `3000`** (`npm run dev` via `tsx server.ts`; production Node via `npm start` -> `node server.ts`).
- Calls `createApiApp()` (`src/server/app.ts`), which merges `createHotApiApp()` and `registerAdminBundleRoutes()`.
- In development, mounts Vite (`createServer({ middlewareMode: true })`) directly inside Express to serve React/TypeScript assets alongside `/api/*`.
- In production Node mode, serves static files from `dist/` with SPA fallback to `dist/index.html`.
- On startup, if Supabase is configured, triggers `ensureSupabaseCatalogSynced()` asynchronously to ensure the 125-question bilingual Physical Education mock test catalog is seeded.

### 5.2 Vercel Serverless Deployment (`vercel.json`)
- **Build**: `npm run build` (`vite build`) emits hashed static bundles to `dist/`.
- **Split Functions**:
  1. **`api/index.ts` (`maxDuration: 15s`)**: Wraps `createHotApiApp()`. Serves public catalog, authentication, Google OAuth callback, student portal, and all live CBT endpoints. Excludes admin, JSON import, and SQL migration assets for minimal cold-start footprint.
  2. **`api/admin.ts` (`maxDuration: 30s`, `includeFiles: "supabase/**"`)**: Wraps `createAdminApiApp()`. Serves `/api/admin/*`, `/api/supabase/*`, and `/api/blueprint/*`.
- **Rewrite Table**:
  - `/api/admin`, `/api/admin/(.*)`, `/api/supabase/(.*)`, `/api/blueprint/(.*)` → `/api/admin`
  - `/api`, `/api/(.*)`, `/auth/callback`, `/auth/callback/` → `/api/index`
  - `/((?!api/|auth/callback|assets/|src/assets/).*)` → `/index.html` (SPA History API fallback)

---

## 6. Frontend Architecture

### 6.1 SPA Routing & Code Splitting (`src/App.tsx`)
- Uses a lightweight custom **HTML5 History API router** (zero third-party router overhead) managing routes for public home, auth (`/login`, `/register`, `/forgot-password`, `/reset-password`), student portal (`/dashboard`, `/tests`, `/tests/:id`, `/practice`, `/results`, `/profile`), live CBT (`/attempts/:attemptId`), post-exam review (`/attempts/:attemptId/review`), and Admin Panel (`/admin`).
- **Lazy Chunks**: All non-landing views (`AuthModal`, `PeAdminView`, `CbtExamPage`, `PeResultsView`, `StudentAuthPages`, `StudentDashboardPage`, `StudentTestsPages`, `StudentSecondaryPages`) are loaded via `React.lazy()` wrapped in `<Suspense>`, keeping the initial bundle small.
- **Zero-Wait Session Handoff**: When a student clicks **Start Exam** in `StudentTestsPages.tsx`, `POST /api/student/tests/:testId/start` returns the complete `AttemptSessionPayload` (exam paper, sections, 125 questions, saved answers, and lifecycle state). `App.tsx` stores it in `prefetchedCbtSessionRef` and passes it directly as `initialSession` into `CbtExamPage`, eliminating the redundant `GET /session` round trip on mount.

### 6.2 NTA UGC-NET CBT Engine (`src/components/student/cbt/`)
The exam screen mirrors the official NTA UGC-NET CBT layout under **The Physical Education** (`thephysicaleducation.in`) branding, with a dedicated `100dvh` responsive mobile layout (compact header, 2×2 touch action grid, pinned submit confirmation modal, and mobile palette drawer with Submit Exam):
- **Header & Candidate Band (`CbtTopAndBottomBars.tsx`)**: Deep navy `#0b3564` top utility bar (`Home`, `Pause` if permitted, `Fullscreen`), candidate profile photo box, Candidate Name, Exam Name, Subject Name, live countdown timer badge, and bilingual switcher (`English` / `Hindi` / `English & Hindi`).
- **Unified Question Workspace (`CbtWorkspaceAndSidebar.tsx`)**:
  - Single scrollable question pane with quick scroll-to-bottom (`↓`) and scroll-to-top (`↑`) circle buttons.
  - Displays bilingual question stem, optional image, clickable `(1)`–`(4)` option statements, and a synchronized horizontal `1)`–`4)` radio button strip.
- **NTA Action Bar**:
  - Primary row: `SAVE & NEXT` (green), `CLEAR` (white), `SAVE & MARK FOR REVIEW` (amber), `MARK FOR REVIEW & NEXT` (blue).
  - Secondary row: `<< BACK`, `NEXT >>`, and `SUBMIT`.
- **Collapsible Right Palette Sidebar**:
  - Dashed status legend showing live counts across all 5 official NTA states (`Not Visited`, `Not Answered`, `Answered`, `Marked for Review`, `Answered & Marked for Review — will be considered for evaluation`) computed by `src/lib/cbt/cbtStatus.ts`.
  - Dense 8-column numbered question grid (`1`–`125`) with distinct shape/color badges matching each NTA state, plus a side collapse toggle (`>` / `<`).

### 6.3 0 ms Optimistic Execution, Coalesced Writes & Render Isolation
- **Instant Local State Updates**: Every option click, Clear, Save & Next, Save & Mark for Review, Mark for Review & Next, Back, Next, or Palette jump mutates React state synchronously in `0 ms` — never awaiting the network before advancing `currentIndex`.
- **Coalesced Network Sync**:
  - **Option click** (staying on question): debounces `PUT /api/student/attempts/:id/answers/:questionId` by **`320 ms`**.
  - **Save & Next / Save & Mark for Review / Mark for Review & Next**: cancels any pending debounce, advances `currentIndex` immediately, and fires **one single combined `PUT /answers/:questionId`** carrying `selected_option_id`, `marked_for_review`, `next_question_id`, `time_spent_delta_sec`, and `language` (eliminating a separate `POST /visit` request).
  - **Pure Navigation (`<< BACK`, `NEXT >>`, palette click)**: switches question in `0 ms` and debounces `POST /visit` by **`500 ms`**.
- **Out-of-Order Response Protection**: A per-question monotonic sequence counter (`answerSeqRef`) discards stale responses if an earlier network write finishes after a newer user click.
- **Render Optimization**:
  - `CbtStatusSidebar`, `CbtActionBar`, and `CbtSectionStrip` are wrapped in `React.memo` with memoized callbacks (`useCallback`) so 1-second timer ticks never re-render the 125-button question palette.
  - Parent callbacks (`onToast`, `onSubmitted`, `onExit`) are stored in refs inside `CbtExamPage` so parent re-renders or toast updates never re-trigger the session loader `useEffect`.
- **Offline Crash Recovery (`src/lib/cbt/cbtRecovery.ts`)**:
  - Every pending answer mutation and `last_question_id` is buffered in `localStorage` under `phe_cbt_recovery_<attemptId>` (storing only question/option UUIDs and review flags — never JWTs, PII, or answer keys).
  - Automatically flushes queued writes when connectivity returns (`online` event) and synchronously flushes all pending writes before calling `POST /submit`.

---

## 7. Backend API Surface

### 7.1 Hot API Function (`api/index.ts` → `createHotApiApp()`)

#### Auth & Session (`src/server/hotApp.ts`, `src/server/studentRoutes.ts`)
| Method | Endpoint | Auth | Caching / Notes |
| --- | --- | --- | --- |
| `GET` | `/api/auth/providers` | Public | Edge `300s / SWR 600s`; reports Supabase/Google availability |
| `GET` | `/api/auth/google/url` | Public | Generates Supabase Google OAuth URL targeting `/auth/callback` |
| `GET` | `/auth/callback` | Public | Popup-safe HTML bridge posting `SUPABASE_OAUTH_SUCCESS` via `postMessage` |
| `GET` | `/api/auth/me` | Optional | Returns resolved `Profile` or `null` |
| `GET` | `/api/auth/admin-status` | Public | Reports whether an admin account or `ADMIN_PASSCODE` is configured |
| `POST` | `/api/auth/register` | Public | Email/password student sign-up |
| `POST` | `/api/auth/login` | Public | Email/password login returning access token + profile |
| `POST` | `/api/auth/demo-student` | Public | Demo student login (local fallback / preview) |
| `POST` | `/api/auth/claim-admin` | Public | First-run admin password claim (when no admin exists) |
| `POST` | `/api/auth/admin-passcode` | Public | Server-side `ADMIN_PASSCODE` admin login |
| `POST` | `/api/auth/forgot-password` | Public | Triggers Supabase password recovery email |
| `POST` | `/api/auth/reset-password` | Public | Updates password using recovery token |

#### Public Catalog & Student Portal (`src/server/hotApp.ts`, `src/server/studentRoutes.ts`)
| Method | Endpoint | Auth | Caching / Notes |
| --- | --- | --- | --- |
| `GET` | `/api/categories` | Public | Edge `120s / SWR 600s` + Server SWR `120s` |
| `GET` | `/api/exams` | Optional | Edge `60s / SWR 300s` (published) + Server SWR `30s` |
| `GET` | `/api/practice/topics` | Public | Edge `60s / SWR 300s` + Server SWR `45s` |
| `GET` | `/api/student/public-home` | Public | Edge `60s / SWR 300s` + Server SWR `30s` |
| `GET` | `/api/student/tests` | Public | Edge `30s / SWR 180s`; filterable test catalog |
| `GET` | `/api/student/tests/:testId` | Optional | Edge `30s / SWR 180s` (unauth); private if logged in |
| `POST` | `/api/student/tests/:testId/start` | `requireAuth` | Starts or resumes attempt; returns full `AttemptSessionPayload` |
| `GET` | `/api/student/dashboard` | `requireAuth` | Private `no-store`; KPIs, recent attempts, readiness stats |
| `GET` | `/api/student/practice` | Optional | Topic practice feed |
| `GET` | `/api/student/results` | `requireAuth` | Submitted attempt history |
| `GET` / `PATCH` | `/api/student/profile` | `requireAuth` | View/update student profile |
| `PATCH` | `/api/profile` | `requireAuth` | Core profile name update |

#### Live CBT Engine (`src/server/cbt/cbtRoutes.ts` & legacy `/api/attempts/*` in `hotApp.ts`)
| Method | Endpoint | Auth | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/student/attempts/:attemptId` & `/session` | `requireAuth` | Hydrates full paper (no answer keys), saved answers, & server lifecycle |
| `PUT` | `/api/student/attempts/:attemptId/answers/:questionId` | `requireAuth` | Single-query upsert (`prevalidatedAttempt`); accepts optional `next_question_id` + `time_spent_delta_sec` |
| `PUT` | `/api/student/attempts/:attemptId/questions/:questionId/review` | `requireAuth` | Toggles `marked_for_review` flag |
| `POST` | `/api/student/attempts/:attemptId/visit` | `requireAuth` | Updates visited set, `last_question_id`, per-question elapsed time, language |
| `POST` | `/api/student/attempts/:attemptId/pause` | `requireAuth` | Pauses timer (when `pause_allowed`, max 3 pauses, 10 min each) |
| `POST` | `/api/student/attempts/:attemptId/resume` | `requireAuth` | Resumes attempt and extends authoritative `deadline_at` by paused duration |
| `POST` | `/api/student/attempts/:attemptId/submit` | `requireAuth` | Idempotent server-side grading via `inFlightSubmissions` lock + DB scoring |
| `GET` | `/api/student/attempts/:attemptId/result` | `requireAuth` | Score summary & section breakdown (submitted attempts only) |
| `GET` | `/api/student/attempts/:attemptId/review` | `requireAuth` | Full post-submission answer key + explanations (never exposed before submit) |

### 7.2 Admin API Function (`api/admin.ts` → `createAdminApiApp()`)
All `/api/admin/*` endpoints enforce `requireAdmin` (`role === 'admin'`). Write mutations automatically invoke `invalidateCatalogCaches()`.

| Group | Endpoints | Responsibility |
| --- | --- | --- |
| **Overview & Audit** | `GET /api/admin/dashboard`, `GET /api/admin/overview`, `GET /api/admin/audit-log` | Platform KPIs, content health, recent imports & attempts |
| **JSON Ingestion** | `POST /api/admin/import/json`, `GET /api/admin/import/history` | Validates, normalizes, and bulk-imports JSON question sets (`new_test`, `append_test`, `bank_only`) |
| **Mock Test Series** | `GET/POST /api/admin/test-series`, `PATCH/DELETE /api/admin/test-series/:examId`, `GET /api/admin/test-series/:examId/preview`, `POST/PATCH /api/admin/exams`, `POST /api/admin/exams/:examId/questions` | Full mock test lifecycle, publish controls, question mapping |
| **Question Bank** | `GET/POST /api/admin/questions/bank`, `GET/POST /api/admin/questions`, `PATCH/DELETE /api/admin/questions/:questionId`, `POST /api/admin/questions/:questionId/duplicate` | Paginated search, workflow status, CRUD, duplication |
| **Subjects & Topics** | `GET/POST /api/admin/subjects`, `PATCH /api/admin/subjects/:subjectId`, `POST/PATCH /api/admin/topics` | Subject/topic taxonomy management |
| **Student Operations** | `GET /api/admin/students`, `GET/PATCH /api/admin/students/:studentId` | Inspect student attempt history; activate/suspend accounts |
| **Supabase Ops** | `GET /api/supabase/verify`, `POST /api/supabase/seed`, `GET /api/blueprint/summary`, `GET /api/blueprint/sql` | Schema readiness verification, catalog seeding, SQL export |

---

## 8. Database Architecture (Supabase PostgreSQL)

### 8.1 Core 10-Table Schema (`supabase/migrations/001_initial_schema.sql`)

```text
auth.users ──(trigger)──► profiles (1)
                              │
                              ▼
exam_categories (2) ──► exams (3) ──► exam_sections (4)
                          │                 │
                          │                 ▼
                          ├──────► exam_question_map (8) ◄── questions (5) ──► question_options (6)
                          │                                       │
                          ▼                                       └──► question_answer_key (7) [PROTECTED]
                     exam_attempts (9) ──► attempt_answers (10)
```

| # | Table | Primary Key | Purpose & Key Columns |
| --- | --- | --- | --- |
| 1 | `profiles` | `user_id` (FK → `auth.users`) | `full_name`, `email`, `role` (`student` \| `admin`); auto-created via `on_auth_user_created` trigger |
| 2 | `exam_categories` | `category_id` | `category_name`, `description` |
| 3 | `exams` | `exam_id` | `category_id`, `exam_name`, `duration_minutes`, `total_marks`, `instructions`, `is_published` |
| 4 | `exam_sections` | `section_id` | `exam_id`, `section_name`, `section_order` |
| 5 | `questions` | `question_id` | `question_text`, `question_type` (`MCQ` \| `image-based`), `image_url`, `topic`, `difficulty`, `is_active` |
| 6 | `question_options` | `option_id` | `question_id`, `option_text`, `option_order` |
| 7 | `question_answer_key` | `question_id` | **Protected table**: `correct_option_id`, `explanation`; strict admin-only RLS (`answer_key_admin_only`) |
| 8 | `exam_question_map` | `(exam_id, question_id)` | `section_id`, `question_number`, `marks`, `negative_marks`; enables reusing questions across exams |
| 9 | `exam_attempts` | `attempt_id` | `user_id`, `exam_id`, `started_at`, `submitted_at`, `status` (`in_progress` \| `submitted`), `score`, `correct_count`, `incorrect_count`, `unanswered_count` |
| 10 | `attempt_answers` | `(attempt_id, question_id)` | `selected_option_id`, `marked_for_review`, `updated_at` |

### 8.2 Targeted B-Tree Indexes
1. `idx_exams_category` on `exams(category_id)`
2. `idx_exam_sections_exam` on `exam_sections(exam_id)`
3. `idx_question_options_question` on `question_options(question_id)`
4. `idx_exam_question_map_section` on `exam_question_map(exam_id, section_id, question_number)`
5. `idx_exam_attempts_user` on `exam_attempts(user_id, started_at DESC)`
6. `idx_attempt_answers_attempt` on `attempt_answers(attempt_id)`

### 8.3 Row Level Security (RLS) & Protected Grading
- **RLS is enabled on all 10 tables**:
  - Students can read only published exams, active questions/options, and their own `profiles`, `exam_attempts`, and `attempt_answers`.
  - `question_answer_key` blocks all non-admin reads at the database layer.
- **Tamper-Proof Server-Side Scoring**:
  - Final grading executes server-side via `public.submit_exam_attempt(uuid)` (`SECURITY DEFINER`) / `supabaseStore.submitAttempt()` using `service_role`.
  - An in-process `inFlightSubmissions` map in `cbtRoutes.ts` guarantees idempotency if a manual submit and timer auto-submit fire simultaneously.
  - Answer keys and explanations are returned exclusively through `/api/student/attempts/:attemptId/review` **after** `status === 'submitted'`.

### 8.4 Extended Admin Schema (`supabase/migrations/002_admin_panel_phase3.sql`)
Provides optional relational tables (`subjects`, `topics`, `question_versions`, `test_versions`, `import_jobs`, `import_job_rows`, `admin_audit_logs`, `platform_settings`) all protected by RLS and `service_role` grants. Currently, supplemental admin metadata (audit log, import history, student suspension flags) is also maintained in `src/server/adminPhase3Store.ts` so the Admin Panel works cleanly with only migration `001` applied.

---

## 9. Authentication & Security Architecture

### 9.1 Supported Auth Flows
1. **Google OAuth (Supabase)**: `GET /api/auth/google/url` opens an OAuth popup pointing to `/auth/callback`. The callback page extracts the Supabase access token from the URL fragment and sends `SUPABASE_OAUTH_SUCCESS` via `window.opener.postMessage` (with a direct URL-hash fallback in `App.tsx` if popups are blocked).
2. **Email & Password**: Standard student sign-up, sign-in, forgot-password, and reset-password backed by Supabase Auth (or local fallback).
3. **Admin Sign-In**: Supports `ADMIN_PASSCODE` env verification or first-run claimed admin credentials, issuing an admin session token.

### 9.2 Persistent Sessions & Zero-Network Local JWT Verification (`src/server/authMiddleware.ts`)
To keep users logged in reliably across browser refreshes and restarts while avoiding Supabase Auth network round trips on every CBT click:
1. All login, registration, Google OAuth (`/api/auth/session`), and admin auth endpoints issue a **30-day `HttpOnly` HMAC-SHA256 session cookie (`tpe_session`)** alongside a client-persisted token fallback (`tpe_auth_token`) for cross-origin preview frames, and `POST /api/auth/logout` clears the cookie on sign-out.
2. On page load, `App.tsx` hydrates via `GET /api/auth/me` before evaluating protected routes, keeping students logged in seamlessly even if they refresh mid-exam.
3. Incoming `Authorization: Bearer <token>` headers (and `tpe_session` cookies) are verified locally: Supabase JWTs via `verifySupabaseJwtLocally()` (ES256/RS256 JWKS cached 1 hour or HS256 via `SUPABASE_JWT_SECRET`, cached in `tokenProfileCache` for 60 s) and server session tokens via HMAC-SHA256.
4. `requireAuth` checks `adminPhase3Store.isUserSuspended(user_id)` and rejects suspended users with `403`. `requireAdmin` strictly enforces `user.role === 'admin'`.

### 9.3 Secret Boundaries
- All privileged secrets (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `SESSION_SECRET`, `ADMIN_PASSCODE`) remain strictly server-side (never prefixed with `VITE_`).
- The browser communicates exclusively with `/api/*` endpoints using short-lived user Bearer tokens.

---

## 10. Multi-Layer Caching & Performance Architecture

```text
Request Flow & Cache Layers:

[1] Client In-Memory Cache (src/lib/studentApi.ts)
    • 10–30s TTL on GET /api/student/* (max 60 entries) + in-flight dedupe
    • Cleared on login, logout, profile update, attempt start, and submission
        │ (miss)
        ▼
[2] Vercel Edge CDN (HTTP Cache-Control)
    • /api/auth/providers              -> s-maxage=300, stale-while-revalidate=600
    • /api/categories                  -> s-maxage=120, stale-while-revalidate=600
    • /api/exams, /practice/topics,
      /student/public-home             -> s-maxage=60,  stale-while-revalidate=300
    • /api/student/tests & /:id (anon) -> s-maxage=30,  stale-while-revalidate=180
    • Authenticated / CBT routes       -> private, no-store
        │ (miss)
        ▼
[3] Server Stale-While-Revalidate Cache (src/server/cache.ts)
    • Keyed SWR cache (max 250 entries, stale window = 4x TTL) + promise dedupe
    • exam_paper:<examId>              -> 300s (full paper, question set, option map)
    • catalog:categories               -> 120s
    • profile:<userId>                 -> 60s
    • attempt_header:<attemptId>       -> 60s (invalidated on submit)
    • catalog:practice_topics          -> 45s
    • exam_attempt_count:<examId>      -> 45s (invalidated on submit)
    • catalog:exams_published          -> 30s
    • student:public_home              -> 30s
    • Admin mutations immediately call invalidateCatalogCaches(examId)
        │ (miss)
        ▼
[4] Supabase PostgreSQL (Indexed Queries + Single-Upsert Answer Path)
```

### Hot-Path Query Eliminations During Live CBT
- **Before optimization**: Each click triggered auth HTTP verification + `exam_attempts` SELECT + `exam_paper` SELECT + `attempt_answers` UPSERT + separate `POST /visit` request + full session reload on toast.
- **Current hot path**: Local JWT cache hit (`0 ms`) + cached `attempt_header` (`0 ms`) + cached `exam_paper` option validation (`0 ms`) + **1 single `upsertAttemptAnswer` DB write** (`prevalidatedAttempt: true`) executed asynchronously in the background while the UI advances in `0 ms`.

---

## 11. Simplified JSON Admin Ingestion Pipeline

Located in `src/components/PeAdminView.tsx`, `src/components/admin/AdminJsonUploadModule.tsx`, `src/server/jsonImport.ts`, and `src/server/adminRoutes.ts`.

### 4-Tab Admin Panel
1. **Overview**: Active/draft question counts, published tests, registered students, attempts, content health, recent JSON imports, and recent attempts.
2. **Upload JSON**: Drag-and-drop or paste JSON payloads with instant preview before import.
3. **Tests & Questions**: Sub-views for **Mock Tests** (create/edit/publish/delete/preview) and **Question Bank** (search, filter, create/edit/duplicate/archive).
4. **Students & Results**: Student roster, attempt history drill-down, and account suspend/restore controls.

### JSON Normalizer (`src/server/jsonImport.ts`)
`normalizeJsonImportPayload()` accepts flexible JSON schemas and normalizes them into strict 4-option MCQs:
- **Import Modes**:
  - `new_test`: Creates a new mock exam (with configurable title, duration, marks, negative marks, category, publish flag) and maps all imported questions into sections.
  - `append_test`: Appends imported questions to an existing exam.
  - `bank_only`: Adds questions directly to the reusable question bank without creating an exam.
- **Flexible Input Parsing**: Supports options as `string[]`, `{ en, hi }` bilingual objects, `A/B/C/D` maps, or `option_a`–`option_d` fields; resolves correct answers by 0-based index, 1-based number, letter (`A`–`D`), or matching option text; rejects malformed rows with row-level error diagnostics.
- **Post-Import Sync**: Writes to Supabase (or local fallback), records an import audit entry, and immediately calls `invalidateCatalogCaches()`.

---

## 12. Concurrency, Scaling Characteristics & Production Roadmap

### Current Capacity Profile (Vercel + Supabase)
| Concurrency Band | Expected Behavior |
| --- | --- |
| **1 – 50 concurrent exam takers** | Instant UI (`0 ms`), ~3–20 ms cached API reads, smooth background answer writes on Vercel Hobby + Supabase Free. |
| **50 – 150 concurrent exam takers** | Remains smooth for students because UI transitions are client-side and writes are debounced (`320–500 ms`) and coalesced into single upserts. Public pages absorb traffic at the Vercel Edge CDN. |
| **200 – 500+ concurrent writers** | Supabase Free PostgreSQL connection limits and cold-start variance across multiple Vercel serverless instances become the primary bottleneck. |

### Known Serverless Caveats & Recommended Upgrades for High Scale
1. **Per-Instance Lifecycle & Admin Metadata**:
   - Currently, `src/server/cbt/attemptLifecycle.ts` persists pause/visit telemetry in memory + local JSON (`/tmp/cbt-lifecycle.json` on Vercel) and `src/server/adminPhase3Store.ts` stores supplemental audit/suspension metadata in memory/file.
   - Because Vercel scales horizontally across multiple serverless instances, **Upgrade Path**: persist `attempt_lifecycle` columns directly on `public.exam_attempts` (or Upstash Redis) and move suspension/audit logs exclusively into Supabase PostgreSQL tables (`002_admin_panel_phase3.sql`) so every instance shares identical state.
2. **Database Connection Pooling**:
   - At 200+ concurrent test takers, upgrade to **Supabase Pro** with **Supavisor transaction pooling** and keep the 6 B-tree indexes + single-upsert write path.
3. **Serverless Cold Starts**:
   - Already minimized by splitting `api/index.ts` from `api/admin.ts`. On Vercel Pro, Fluid Compute / warm instances further eliminate occasional 1–2 s cold-start spikes on first load.

---

## 13. Environment Variables Reference

Defined in `.env.example` (server-side only — never expose with `VITE_` prefix):

| Variable | Required | Purpose |
| --- | --- | --- |
| `APP_URL` | Recommended (Prod) | Public deployment base URL used to construct OAuth redirect URLs (e.g., `https://your-app.vercel.app`) |
| `SESSION_SECRET` | **Required (Prod)** | 32+ byte random hex string used to sign/verify server session tokens (`openssl rand -hex 32`) |
| `ADMIN_PASSCODE` | Optional | Server-side admin sign-in passcode; if omitted, first-run in-app Admin Setup allows claiming a hashed admin password |
| `SUPABASE_URL` | Required for Supabase | Supabase project URL (`https://<project>.supabase.co`) |
| `SUPABASE_ANON_KEY` | Required for Supabase | Supabase project anon key used for Auth client operations |
| `SUPABASE_SERVICE_ROLE_KEY` | Required for Supabase | Private server-side key bypassing RLS for trusted grading, admin writes, and catalog reads |
| `SUPABASE_JWT_SECRET` | Optional | Enables zero-network local HS256 JWT verification if the Supabase project uses legacy HS256 JWT signing (ES256/RS256 projects verify automatically via cached JWKS) |

---

## 14. Key Developer Commands

```bash
npm run dev      # Start unified Express + Vite dev server on http://localhost:3000
npm run lint     # TypeScript strict type-check (tsc --noEmit)
npm run build    # Production Vite SPA build into /dist
npm start        # Run Node production server (server.ts serving /dist + /api/*)
```
