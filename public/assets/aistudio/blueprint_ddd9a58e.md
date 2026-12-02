# Phase 4 --- Student Platform Blueprint

**Project:** PE CBT Exam Practice Platform\
**File:** `blueprint.md`\
**Phase:** 4 --- Student Platform\
**Scope:** Public student experience, authentication, dashboard, test
discovery, test details, exam instructions, profile, and secure handoff
to Phase 5.

## 1. Objective

Build a complete, responsive student-facing platform connected to the
existing Phase 2 Supabase database and Phase 3 admin system. The visual
direction should follow the supplied Guidely-inspired reference: vibrant
purple and magenta accents, rich promotional sections, attractive test
cards, clear subject categories, strong typography, and a distinctive
education-platform identity.

Do not rebuild existing infrastructure or duplicate the database.
Confirm the existing schema and route conventions before implementation.

### Included

-   Homepage and public navigation
-   Registration, login, email verification, logout
-   Forgot/reset password
-   Student dashboard
-   Test series listing, search, filters, pagination
-   Test details
-   Exam instructions
-   Student profile/settings
-   Practice questions landing page
-   Results overview shell
-   Responsive design, loading/error/empty states
-   Supabase Auth, queries, RLS and route protection
-   Secure handoff to the Phase 5 CBT engine

### Not included

Phase 5 owns the complete exam engine: timer, question navigation,
question palette, answer autosave, review/marking, final submission,
scoring, and exam recovery. Phase 4 only validates eligibility and
creates an attempt before redirecting to the exam route.

## 2. Design system

### Visual principles

-   Primary brand: rich purple
-   Secondary accent: magenta/pink
-   Background: soft neutral lavender-gray
-   Content surfaces: white with restrained borders and shadows
-   Strong page headings and readable body text
-   Rounded cards, but avoid excessive pill-shaped elements
-   Selective gradients for hero/featured content
-   Consistent icons from the project's installed icon library
-   Responsive layout with touch-friendly controls

Avoid repetitive plain white cards, excessive empty space, random icon
colors, too many gradients, tiny low-contrast text, and hardcoded demo
metrics in production.

### Suggested tokens

``` css
:root {
  --brand-primary: #6d28d9;
  --brand-primary-hover: #5b21b6;
  --brand-secondary: #db2777;
  --brand-soft: #f3e8ff;
  --page-bg: #f8f7fc;
  --surface: #ffffff;
  --surface-muted: #f4f2f9;
  --text-primary: #181326;
  --text-secondary: #6b6479;
  --border: #e8e3ef;
  --success: #15803d;
  --warning: #b45309;
  --danger: #b91c1c;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 18px;
  --radius-xl: 24px;
  --shadow-card: 0 8px 28px rgba(36, 20, 65, .06);
}
```

Treat these as starting values; align with the existing design system
where one exists.

## 3. Routes and page inventory

### Public routes

  Route                Page
  -------------------- --------------------------------------------
  `/`                  Homepage
  `/login`             Login
  `/register`          Registration
  `/forgot-password`   Password recovery
  `/reset-password`    Password reset
  `/auth/callback`     Auth callback, if needed by Supabase setup

### Student routes

  Route                                    Page
  ---------------------------------------- -----------------------
  `/student`                               Dashboard
  `/student/tests`                         Test series
  `/student/tests/[testId]`                Test details
  `/student/tests/[testId]/instructions`   Exam instructions
  `/student/practice`                      Practice landing page
  `/student/results`                       Results overview
  `/student/profile`                       Profile and settings

### Phase 5 route reservation

`/student/exam/[attemptId]` --- CBT interface, implemented in Phase 5.

## 4. Global student layout

Public pages use a top navigation and footer. Authenticated pages use a
student workspace shell.

### Navigation

-   Dashboard
-   Test Series
-   Practice Questions
-   My Results
-   My Profile
-   Notifications/account menu

Do not show the Admin Panel as an "Admin Preview" item in student
navigation. Admins must use a separate role-protected admin layout and
routes.

### Mobile

-   Responsive header and mobile menu
-   Stacked cards and full-width actions
-   Filters in a drawer or collapsible area
-   Touch-friendly targets
-   Tables become readable cards or horizontally scroll only when
    necessary

### Shared components

`StudentHeader`, `StudentNavigation`, `StudentFooter`, `PageHeading`,
`PrimaryButton`, `SecondaryButton`, `TestCard`, `SubjectCard`,
`MetricCard`, `StatusBadge`, `SearchInput`, `FilterSelect`,
`EmptyState`, `LoadingSkeleton`, `ErrorState`, `ConfirmDialog`,
`Pagination`, `AuthFormField`.

Build reusable components rather than copying page-specific markup.

## 5. Homepage --- `/`

### Purpose

Explain the platform and direct visitors to registration, tests, and
practice.

### Sections

1.  Header and navigation
2.  Hero banner
3.  Quick-access category tiles
4.  Featured test series
5.  Subject-wise preparation
6.  Platform benefits
7.  AI-assisted learning feature
8.  Recommended/latest mock tests
9.  FAQ or support section
10. Footer

### Hero content

**Headline:** Prepare Smarter for Physical Education Exams\
**Supporting text:** Practice subject-wise questions, attempt mock
tests, and track your preparation with a structured PE exam platform.\
**Primary CTA:** Explore Test Series\
**Secondary CTA:** Create Free Account

Use a branded educational or PE-related visual. Avoid unrelated stock
images.

### Quick access

-   Test Series
-   Practice Questions
-   Subject Preparation
-   Results and Progress (login required)

### Featured test card

Display title, test type, question count, duration, marks, availability,
and a View Test action. Show a price/free label only if payment
functionality exists.

Load published tests and active subjects from Supabase. Include loading,
empty, retry/error, and unauthenticated states.

## 6. Registration --- `/register`

### Fields

-   Full name
-   Email
-   Password
-   Confirm password
-   Target exam/preparation category only if supported by the profile
    schema
-   Terms acceptance

### Validation

-   Required name, trimmed
-   Valid email format
-   Password follows configured policy
-   Confirmation matches
-   Terms accepted
-   Duplicate email errors handled clearly

### Flow

1.  Student submits form.
2.  Validate input.
3.  Create account through Supabase Auth.
4.  Send verification email if enabled.
5.  Create or complete profile through the trusted profile flow.
6.  Show verification guidance or redirect according to configured auth
    behavior.

### Security

-   Never store passwords in application tables.
-   Never let users assign their own admin role.
-   Set role through a secure default/trusted server flow.
-   Add rate limiting or abuse protection where available.

### UI

Focused form, show/hide password, inline validation, loading/disabled
submit, login link, terms/privacy links, success/error feedback.

## 7. Login --- `/login`

Fields: email and password.

Actions: Login, show/hide password, Forgot Password, Create Account.

Authenticate through Supabase Auth. Redirect authenticated students to
`/student` or a validated safe destination. Prevent open redirects. Do
not expose sensitive account existence information in errors.

Handle invalid credentials, unverified email if required, disabled
account if supported, network errors, and loading state.

## 8. Password recovery

### `/forgot-password`

-   Email field
-   Request Supabase recovery email
-   Neutral confirmation message that does not reveal whether the email
    exists

### `/reset-password`

-   New password
-   Confirm password
-   Validate recovery session
-   Update password through Supabase Auth
-   Show success and redirect to login/dashboard

## 9. Student dashboard --- `/student`

### Header

-   Greeting using student's display name
-   Short preparation message
-   Explore Tests CTA

### KPI cards

-   Tests attempted
-   Average score
-   Practice time, only if reliably tracked
-   Best score

All metrics must use real student data. Do not use demo numbers in
production.

### Sections

**Continue preparation:** Relevant published test or recent preparation
item.\
**Recommended tests:** Featured tests, unattempted tests, or tests
linked to weak topics when performance data exists.\
**Weekly progress:** Actual attempt/activity data.\
**Recent activity:** Test name, date, finalized score, status, and
Review action only when review is allowed.

### New-student empty state

Welcome message, explanation of how to start, Explore Test Series CTA,
and Practice Questions CTA.

Use server-side queries or secure aggregate RPCs for statistics. Avoid
loading all attempts into the browser for aggregation.

## 10. Test series --- `/student/tests`

### Controls

-   Search by test name
-   All tests
-   Full-length
-   Topic-wise
-   Subject filter if applicable
-   Sort by latest or configured popularity
-   Pagination/load more

### Card content

-   Test type badge
-   Subject/category
-   Title and short description
-   Questions
-   Duration
-   Marks
-   Attempt limit/availability where relevant
-   View Test action

Only published, student-available tests may be returned. Search/filter
server-side when needed. Never include correct answers or private
question metadata.

States: loading, no tests, no search matches, error/retry, reset
filters.

## 11. Test details --- `/student/tests/[testId]`

Show: - Title and description - Test type - Subject/topic coverage -
Question count - Duration - Total marks - Marking and negative marking -
Allowed attempts - Availability window if configured - Instructions
summary

Primary action: Start Test or Continue, according to attempt state and
Phase 5 support.

Handle available, attempted, limit reached, not yet available, expired,
unpublished, and login-required states.

The student response must not contain answer keys, internal notes,
private explanations, or admin metadata.

## 12. Exam instructions --- `/student/tests/[testId]/instructions`

### Layout

-   Test title and overview
-   Duration and question count
-   Total marks and negative marking
-   Navigation rules
-   Answer selection and submission rules
-   Timer behavior
-   Important warnings
-   Confirmation checkbox
-   Start Examination button

Instruction wording should be configurable or stored with the test
version. Do not promise CBT features that Phase 5 has not implemented.

### Secure attempt-start handoff

When the student confirms: 1. Verify authenticated student. 2. Verify
test is published and available. 3. Check attempt eligibility and
attempt limit. 4. Resolve active immutable test version. 5. Create
attempt through trusted server-side operation. 6. Return attempt ID. 7.
Redirect to `/student/exam/[attemptId]`.

The browser must not choose scoring values, answer keys, another
student's attempt ID, or an arbitrary test version.

### Duplicate-start protection

Use a transaction or idempotency strategy to prevent repeated
clicks/network retries from creating unintended attempts.

## 13. Practice landing page --- `/student/practice`

Purpose: help students enter subject/topic-based practice.

Include: - Search subjects/topics - Subject cards - Topic list -
Question count if accurate and intended to be public - Practice CTA -
Recently practiced topics if tracked

Phase 4 may build the subject/topic selection page. The full
practice-question interface, answer checking, and AI explanation
workflow should follow the existing project architecture and applicable
phase scope.

Load active subjects/topics and approved question availability from the
database.

## 14. Profile and settings --- `/student/profile`

Sections: - Profile overview - Full name - Email (read-only if managed
by Auth) - Target exam/category if supported - Update profile - Password
change/recovery - Logout - Support/account request link if supported

Load only the authenticated user's profile. Permit updates only to
approved fields. Never allow role, status, or admin permissions to be
changed by the student.

## 15. Results overview --- `/student/results`

Phase 4 can create the page shell and display finalized attempts when
result data is available.

Include: - Empty state for no completed tests - Completed attempt list -
Test name/date - Final score if calculated and finalized - Review link
only when permitted

Official scoring and detailed answer review depend on Phase 5/6. Never
calculate official scores in client code.

## 16. Supabase data integration

Reuse Phase 2 schema. Confirm actual names before implementation.

  Entity                     Purpose
  -------------------------- --------------------------------------
  Supabase Auth users        Identity/authentication
  `profiles`                 Student profile and role metadata
  `subjects`                 Subject categories
  `topics`                   Topic hierarchy
  `test_series`              Test metadata and publication status
  `test_versions`            Immutable published configuration
  `test_version_questions`   Questions assigned to version
  `test_attempts`            Student attempt records
  `attempt_answers`          Answer records, mainly Phase 5

If existing tables use different names, use those names and do not
create duplicate entities.

### Data rules

-   Students can read published test metadata.
-   Draft test data is admin-only.
-   Answer keys must never appear in student-facing listing/details.
-   Profile access is owner-scoped.
-   Attempt access is owner-scoped, with authorized admin access.
-   Published test versions should remain immutable once attempts exist.

## 17. Authentication, RLS and secrets

Enable RLS on user-sensitive tables.

Policy principles: - Students read/update only permitted profile
fields. - Students read published tests only. - Students cannot read
answer keys. - Students read only their own attempts. - Students cannot
grant themselves admin role. - Admin actions require trusted
authorization.

Hiding a button is not security; enforce authorization server-side and
through RLS.

Secrets: - Supabase service-role key stays server-only. - Never use
`NEXT_PUBLIC_` for service-role or AI provider keys. - Keep local
secrets in `.env.local`. - Store production secrets in Vercel
environment settings. - Never commit secrets to GitHub.

## 18. API/server operations

Follow existing API conventions. Suggested responsibilities:

-   `GET /api/student/dashboard`
-   `GET /api/student/tests`
-   `GET /api/student/tests/[testId]`
-   `GET /api/student/profile`
-   `PATCH /api/student/profile`
-   `GET /api/student/results`
-   `POST /api/student/tests/[testId]/start`

The start endpoint validates identity, publication, availability,
attempt limit, and active version before creating the attempt.

API requirements: - Return only necessary student-visible fields. -
Validate query parameters and request bodies. - Use consistent errors. -
Do not return stack traces/internal database errors. - Paginate large
lists.

## 19. Suggested folder structure

Adapt to existing project conventions; do not duplicate routes or
infrastructure.

``` text
src/
  app/
    (public)/
      page.tsx
      login/page.tsx
      register/page.tsx
      forgot-password/page.tsx
      reset-password/page.tsx
    student/
      layout.tsx
      page.tsx
      tests/
        page.tsx
        [testId]/
          page.tsx
          instructions/page.tsx
      practice/page.tsx
      results/page.tsx
      profile/page.tsx
    api/
      student/
        dashboard/route.ts
        tests/route.ts
        tests/[testId]/route.ts
        tests/[testId]/start/route.ts
        profile/route.ts
        results/route.ts
  components/
    student/
      student-header.tsx
      student-navigation.tsx
      student-footer.tsx
      page-heading.tsx
      test-card.tsx
      subject-card.tsx
      metric-card.tsx
      status-badge.tsx
      search-input.tsx
      empty-state.tsx
      loading-skeleton.tsx
    auth/
      auth-form-field.tsx
      password-field.tsx
  lib/
    supabase/client.ts
    supabase/server.ts
    auth/require-student.ts
    auth/safe-redirect.ts
    validations/auth.ts
    validations/profile.ts
    validations/test-query.ts
```

## 20. Implementation order

### Step 1 --- Inspect current repository

-   Review routes/layouts and current components.
-   Confirm Phase 2 table names and relationships.
-   Confirm Supabase Auth settings.
-   Check existing design tokens and icon package.
-   Identify reusable Phase 1--3 code.

### Step 2 --- Student design system

-   Define tokens, typography, spacing, radii, shadows.
-   Build student shell/navigation.
-   Build reusable buttons, cards, badges, forms, and states.
-   Add responsive behavior.

### Step 3 --- Authentication

-   Registration and login
-   Logout
-   Email verification
-   Forgot/reset password
-   Protected routes
-   Secure profile creation

### Step 4 --- Homepage

-   Hero and CTAs
-   Quick access
-   Featured tests
-   Subject categories
-   Benefits and footer

### Step 5 --- Dashboard

-   Real metrics
-   Continue preparation
-   Recommended tests
-   Recent activity
-   New-student empty state

### Step 6 --- Test series

-   Published listing
-   Search and filters
-   Pagination
-   Test cards

### Step 7 --- Details and instructions

-   Test metadata and availability
-   Marking scheme
-   Instructions and confirmation
-   Secure attempt-start handoff

### Step 8 --- Profile, practice and results shells

-   Profile editing
-   Subject/topic practice landing
-   Results overview and empty state

### Step 9 --- QA and deployment

-   Verify RLS and route protection
-   Verify admin/student separation
-   Test responsive layouts
-   Test auth edge cases
-   Test expired/unavailable tests
-   Test duplicate start requests
-   Verify no answer-key leakage
-   Check Vercel environment variables

## 21. Acceptance checklist

### Authentication

-   [ ] Registration works
-   [ ] Verification works if enabled
-   [ ] Login/logout work
-   [ ] Password recovery works
-   [ ] Protected routes require auth
-   [ ] Student cannot grant admin access

### Homepage

-   [ ] Responsive navigation and hero
-   [ ] Published tests load
-   [ ] Subject categories use database data
-   [ ] CTA links work
-   [ ] Loading/error states exist

### Dashboard

-   [ ] Correct student greeting
-   [ ] Metrics are real
-   [ ] Activity is owner-scoped
-   [ ] New-student state works

### Test series

-   [ ] Only published tests appear
-   [ ] Search and filters work
-   [ ] Cards show accurate test metadata
-   [ ] Pagination works when needed

### Details/instructions

-   [ ] Metadata is correct
-   [ ] Availability states handled
-   [ ] Instructions appear before start
-   [ ] Eligibility checked server-side
-   [ ] Duplicate attempt creation prevented
-   [ ] Answer keys are not exposed
-   [ ] Handoff to Phase 5 works

### Security and quality

-   [ ] RLS verified
-   [ ] Service-role key server-only
-   [ ] Student/admin layouts separate
-   [ ] No demo data in production
-   [ ] Keyboard navigation/focus states work
-   [ ] Mobile experience usable
-   [ ] No broken routes or console errors

## 22. Definition of done

Phase 4 is complete when a student can:

1.  Visit the public homepage.
2.  Register and authenticate securely.
3.  Access a personalized dashboard.
4.  Browse and filter published test series.
5.  View test details.
6.  Read exam instructions.
7.  Confirm eligibility and create an authorized attempt.
8.  Continue to the Phase 5 CBT engine.
9.  Manage their profile.
10. View accessible results/activity without seeing another student's
    data.

**Deliverable:** A complete, responsive, secure student platform
connected to the existing Supabase database and ready for Phase 5 ---
CBT Exam Engine.
