# Admin Panel Blueprint

## Physical Education CBT Test-Prep Platform

**Stack:** Next.js + TypeScript, GitHub, Vercel, Supabase\
**AI providers:** Google Gemini and NVIDIA NIM\
**Scope:** Phase 3 --- Admin Panel

## 1. Purpose and principles

The Admin Panel is the control centre for managing subjects, topics,
questions, imports, AI-assisted question creation, test series,
students, settings, and activity.

Principles: - Protect every admin page and mutation with server-side
authentication and authorization. - Supabase is the source of truth. -
Never expose answer keys to students during a live test. - AI-generated
and PDF-extracted questions remain drafts until reviewed and approved. -
Published test versions must remain stable for existing attempts. -
Validate imports and show errors before committing. - Audit important
administrative actions.

## 2. Roles and permissions

  -----------------------------------------------------------------------
  Role                                Access
  ----------------------------------- -----------------------------------
  Super Admin                         Full access, role management,
                                      platform settings, audit logs

  Admin / Content Editor              Manage subjects, topics, questions,
                                      imports, tests, and student records
                                      according to permissions
  -----------------------------------------------------------------------

Check roles from trusted server-side data, not client-supplied values.
Use Supabase RLS as an additional protection. Keep service-role and AI
keys server-only.

## 3. Navigation and routes

### Main navigation

-   Dashboard
-   Subjects & Topics
-   Question Bank
-   Imports: CSV/Excel, PDF, Import History
-   AI Question Generator
-   Test Series
-   Students
-   Reports / Activity
-   Settings
-   Audit Log

### Suggested routes

``` text
/admin
/admin/subjects
/admin/subjects/[subjectId]
/admin/topics
/admin/questions
/admin/questions/new
/admin/questions/[questionId]
/admin/imports
/admin/imports/csv
/admin/imports/pdf
/admin/imports/[jobId]
/admin/ai-question-generator
/admin/test-series
/admin/test-series/new
/admin/test-series/[testId]
/admin/students
/admin/students/[studentId]
/admin/reports
/admin/settings
/admin/audit-log
```

## 4. Dashboard

### Summary cards

-   Total subjects and topics
-   Active questions
-   Draft / pending-review questions
-   Published test series
-   Registered students
-   Recent attempts
-   Import jobs needing attention

### Dashboard sections

-   Recent admin activity
-   Content health: missing explanations, incomplete metadata, pending
    review
-   Quick actions: add question, import file/PDF, generate questions,
    create test

Use real Supabase data; do not display invented metrics.

## 5. Subjects and Topics

### Subjects

Create, edit, reorder, activate/deactivate, and archive subjects. Show
topic and question counts.

Suggested fields: name, slug, description, display order, status,
created_by, timestamps.

### Topics

Topics belong to a subject. Support create/edit/reorder/archive and
optional parent topics or units.

Suggested fields: subject_id, name, slug, parent_topic_id (optional),
display_order, status.

Archive referenced subjects/topics instead of deleting them.

## 6. Question Bank

### List page

Search and paginate questions. Columns: question preview, subject,
topic, difficulty, type, marks, status, updated date, actions.

Filters: - Subject / topic - Difficulty: easy, medium, hard - Status:
draft, pending review, approved, archived - Source: manual, CSV, PDF,
AI - Missing explanation - Date range

Actions: view, edit, duplicate, archive, submit for review, approve.

### Question editor

Initial format: single-answer MCQ.

Required fields: - Question text - Subject and topic - Four options -
Correct option - Difficulty - Marks - Optional negative marks -
Explanation - Status

Optional metadata: image/diagram, source, tags, syllabus reference,
language, question version.

### Validation

-   Required text and all options present
-   Options not accidentally duplicated
-   Exactly one correct option for single-answer MCQ
-   Valid active subject/topic
-   Valid numeric marks
-   Flag missing explanations
-   Validate attachments and source metadata

### Lifecycle

`Draft → Pending Review → Approved → Archived`

Version approved questions used in tests rather than silently changing
them.

## 7. CSV / Excel Bulk Import

### Workflow

``` text
Upload CSV/XLSX → Parse → Map columns → Validate → Preview
→ Confirm → Import as draft/pending review → Report
```

Features: - Sample template download - Column mapping - Preview rows -
Row-level validation errors - Duplicate detection - Choose draft or
pending-review status - Download error report

Show total, imported, rejected, duplicate, and error counts. Never
silently discard invalid rows.

## 8. PDF Question Importer

Support: - Text PDFs using text extraction - Scanned/image PDFs using
OCR - Mixed PDFs using extraction plus OCR fallback

### Workflow

``` text
Upload PDF → Create job → Extract/OCR → Identify questions/options/key
→ Structure content → Admin review → Validate → Save drafts
→ Approve → Question Bank
```

Review screen should show the source page/excerpt, extracted question,
options, answer if explicitly found, explanation if present,
subject/topic, warnings/confidence, and edit/accept/reject controls.

Rules: - Do not invent answers when the PDF has no answer key. -
Preserve source references. - Mark ambiguous answers for manual
review. - Never auto-publish. - Use asynchronous jobs for large
OCR/extraction tasks.

## 9. AI Question Generator

### Inputs

Subject, topic, difficulty, question count, language, format, source
notes/text, optional reviewed PDF content, and instructions.

### Provider allocation

  Feature                                    Provider
  ------------------------------------------ ---------------
  Student answer explanations                Google Gemini
  PDF understanding / semantic structuring   Google Gemini
  Admin MCQ generation                       NVIDIA NIM

Select and test the actual NIM model for Physical Education questions
and structured output.

### Workflow

``` text
Admin configures generation → Server checks permission/input
→ NVIDIA NIM request → Parse and validate JSON
→ Save pending AI drafts → Admin reviews/edits/rejects/approves
→ Approved questions enter Question Bank
```

Validate each question: question text, four options, one proposed
correct option, difficulty, subject/topic, marks, explanation, and
source context where applicable.

Controls: edit, regenerate one/selected, approve, reject, bulk approve
selected. Never auto-publish generated questions.

## 10. Student Answer Explanations

Provider: Google Gemini.

Safe flow: 1. Student opens a permitted completed-test review. 2. Server
checks attempt completion and review permissions. 3. Server fetches the
question, correct answer, and approved explanation from Supabase. 4.
Server sends context to Gemini. 5. Return and optionally cache the
explanation.

The student does not provide the answer key. Do not reveal explanations
during live tests unless allowed by test rules. AI does not score tests.
Scoring remains deterministic in the CBT engine using stored answers and
test rules. Fall back to a stored explanation if AI fails.

## 11. Test Series Builder

### Test list

Show title, subject(s), question count, duration, status, version,
updated date, and actions. Filter by draft/published/archived, subject,
and date.

### Test configuration

-   Title, description, subject, instructions, language
-   Manual question selection
-   Selection by topic/difficulty
-   Random selection from eligible pools
-   Duration
-   Marks per question / total marks
-   Negative marking
-   Unanswered score
-   Start/end time (optional)
-   Attempt limit (optional)
-   Review policy
-   Randomize question and option order (optional)

### Lifecycle

`Draft → Published → Archived`

Before publishing, validate approved questions, duration, scoring, total
marks, instructions, and freeze the selected question set into a test
version.

### Version integrity

Once a version has attempts, do not change its question set or scoring
rules for those attempts. Create a new version for substantive changes.
Preserve question versions and answer snapshots needed for consistent
scoring and review.

## 12. Student Management

### List

Name, email, registration date, account status, attempt count, last
activity. Filter by status, registration date, and activity.

### Profile

Basic account details, status, attempt history, scores, completion
status, and approved support notes if implemented.

### Actions

View profile, activate/suspend account, view attempt details, and use
secure supported account recovery.

Never display passwords or authentication tokens. Any
impersonation/support mode must be explicitly designed and audited.

## 13. Reports and Audit Log

Initial reports: - Questions by subject/topic/difficulty/status - Test
publication status - Student registrations - Attempt counts and
completion - Import success/failure - AI usage and failures

Audit actions include question changes/approval, imports, PDF review, AI
generation/approval, test publication/versioning, student status
changes, role and settings changes.

Record actor, action, resource, timestamp, and safe metadata. Do not log
secrets.

## 14. Settings

### Platform

Branding, default language, default marks/negative marking, test
instructions, review policy.

### Admin/security

Admin accounts, role assignments, permissions, audit access. Only Super
Admins manage roles and security settings.

### AI

Provider/model configuration, feature toggles, usage limits, and rate
limits.

API keys belong in Vercel environment variables or a server-side secret
manager---not browser code, client-readable database rows, or GitHub.

## 15. Recommended database entities

Confirm exact names against the Phase 2 Supabase schema.

### Content

-   `subjects`
-   `topics`
-   `questions`
-   `question_versions`
-   `question_options` (if normalized)
-   `tags` / `question_tags`

### Tests

-   `test_series`
-   `test_versions`
-   `test_version_questions`

### Users and attempts

-   `profiles`
-   `user_roles`
-   `test_attempts`
-   `attempt_answers`

### Imports

-   `import_jobs`
-   `import_job_rows`
-   Storage references for uploaded files

### AI and operations

-   `ai_generation_jobs`
-   `ai_generated_questions`
-   `question_explanations`
-   `ai_usage_logs`
-   `admin_audit_logs`

Suggested AI fields: - Generation job: provider, model, subject/topic,
difficulty/count, source, status, error, creator, timestamps - Generated
question: job_id, structured data, validation status, review status,
reviewer, approved question_id - Explanation cache: question_version_id,
provider/model, prompt version, explanation, timestamp - Usage log:
provider/model, feature, status, token metadata if available, cost
estimate if available, timestamp

## 16. Application Architecture

``` text
Admin browser
  ↓
Next.js Admin UI
  ↓
Protected Server Actions / Route Handlers
  ↓
Authorization + validation
  ├── Supabase (database/auth/storage)
  ├── Google Gemini
  └── NVIDIA NIM
```

### Suggested API routes

``` text
/api/admin/questions
/api/admin/import/csv
/api/admin/import/pdf
/api/admin/import/[jobId]
/api/admin/ai/generate-questions
/api/admin/ai/review-questions
/api/admin/ai/regenerate-question
/api/admin/test-series
/api/admin/students
/api/ai/explanation
```

### Suggested source structure

``` text
src/
├── app/
│   ├── admin/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── subjects/
│   │   ├── topics/
│   │   ├── questions/
│   │   ├── imports/
│   │   ├── ai-question-generator/
│   │   ├── test-series/
│   │   ├── students/
│   │   ├── reports/
│   │   └── settings/
│   └── api/
│       ├── admin/
│       └── ai/
├── components/admin/
│   ├── admin-sidebar.tsx
│   ├── admin-header.tsx
│   ├── data-table/
│   ├── question-editor/
│   ├── import-wizard/
│   ├── pdf-review/
│   ├── ai-question-review/
│   └── test-builder/
└── lib/
    ├── supabase/
    ├── auth/
    ├── validation/
    ├── imports/
    ├── pdf/
    ├── ai/
    │   ├── gemini.ts
    │   ├── nvidia-nim.ts
    │   └── schemas.ts
    └── audit/
```

## 17. Environment variables

``` env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

GOOGLE_AI_API_KEY=
NVIDIA_NIM_API_KEY=

AI_EXPLANATION_PROVIDER=google
AI_PDF_PROVIDER=google
AI_QUESTION_GENERATION_PROVIDER=nvidia
```

Never prefix service-role or AI keys with `NEXT_PUBLIC_`. Keep
`.env.local` out of Git and configure production secrets in Vercel.

## 18. UI / UX requirements

-   Responsive desktop, tablet, and mobile layout
-   Persistent desktop sidebar; collapsible mobile navigation
-   Page titles, breadcrumbs, and clear primary actions
-   Search, filters, pagination, and bulk actions
-   Confirm destructive/high-impact actions
-   Loading, empty, success, and error states
-   Clear save status for long forms
-   Accessible labels, keyboard navigation, and contrast
-   Consistent status labels
-   Student preview that does not leak answers

## 19. Reliability and error handling

-   Validate on client and server; server validation is authoritative.
-   Limit file size, file type, row count, and AI batch size.
-   Use jobs for large imports and AI batches.
-   Support safe retries and idempotency where practical.
-   Rate-limit AI endpoints and enforce usage limits.
-   Handle provider errors, timeouts, and rate limits.
-   Preserve source references for review.
-   Display job states: queued, processing, completed, failed, needs
    review.
-   Never expose stack traces or secrets to users.

## 20. Implementation roadmap

1.  Admin layout, navigation, authorization, audit foundation
2.  Subjects and topics CRUD/archive
3.  Question Bank, editor, review lifecycle, versioning
4.  CSV/XLSX import, mapping, validation, preview, report
5.  PDF extraction/OCR, question structuring, review
6.  NVIDIA NIM generation, validation, draft review
7.  Test builder, publish validation, versioning
8.  Student management and reports
9.  RLS/security testing, rate limits, accessibility, responsive testing

## 21. Definition of done

The Admin Panel is ready for initial production use when: - Only
authorized admins can access admin pages and mutations. -
Subjects/topics can be managed safely. - Questions can be created,
edited, reviewed, approved, and archived. - CSV/XLSX imports report
row-level errors. - PDF import supports text and scanned files with
human review. - AI questions are validated and require approval. - Test
series can be configured, previewed, published, and versioned. -
Authorized admins can view student records and attempts. - Answer keys
and API secrets are not exposed. - Important actions are audited. -
GitHub/Vercel/Supabase deployment is working.

## 22. Product boundary

This document covers **Phase 3: Admin Panel**. The student platform, CBT
attempt engine, and result calculation are separate phases, but the
Admin Panel prepares secure, versioned content for them.

GitHub stores source code, Vercel deploys the Next.js application and
server API routes, Supabase stores application data/auth/storage, and
Gemini/NVIDIA NIM provide AI assistance. AI does not replace validation,
admin approval, or deterministic scoring.
