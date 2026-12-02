-- ============================================================================
-- Physical Education CBT — Phase 3 Admin Panel SQL Migration (Supabase)
-- Extends the 10-table v1.0 schema with Subjects/Topics, Question Workflow,
-- Versioning, Bulk CSV/XLSX & PDF Imports, AI Jobs/Usage, Settings, and Audit Logs.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Subjects & Topics
create table if not exists public.subjects (
  subject_id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text not null default '',
  display_order integer not null default 0,
  status text not null default 'active' check (status in ('active', 'inactive', 'archived')),
  created_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.topics (
  topic_id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(subject_id) on delete restrict,
  parent_topic_id uuid references public.topics(topic_id) on delete set null,
  name text not null,
  slug text not null,
  display_order integer not null default 0,
  status text not null default 'active' check (status in ('active', 'inactive', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subject_id, slug)
);

-- 2. Question Workflow & Versioning
create table if not exists public.question_versions (
  version_id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(question_id) on delete cascade,
  version_number integer not null default 1,
  subject_id uuid references public.subjects(subject_id) on delete set null,
  topic_id uuid references public.topics(topic_id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'pending_review', 'approved', 'archived')),
  source text not null default 'manual' check (source in ('manual', 'csv', 'pdf', 'ai')),
  marks numeric(6,2) not null default 1,
  negative_marks numeric(6,2) not null default 0.25,
  tags text[] not null default '{}',
  syllabus_ref text not null default '',
  language text not null default 'English',
  snapshot jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now()
);

-- 3. Test Versions & Frozen Question Snapshots
create table if not exists public.test_versions (
  test_version_id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(exam_id) on delete cascade,
  version_number integer not null default 1,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  config jsonb not null default '{}'::jsonb,
  frozen_questions jsonb not null default '[]'::jsonb,
  published_at timestamptz,
  created_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now(),
  unique (exam_id, version_number)
);

-- 4. Bulk Import Jobs & Rows (CSV/XLSX and PDF)
create table if not exists public.import_jobs (
  job_id uuid primary key default gen_random_uuid(),
  job_type text not null check (job_type in ('csv', 'xlsx', 'pdf')),
  file_name text not null,
  status text not null default 'queued' check (status in ('queued', 'processing', 'needs_review', 'completed', 'failed')),
  total_rows integer not null default 0,
  imported_rows integer not null default 0,
  rejected_rows integer not null default 0,
  duplicate_rows integer not null default 0,
  error_rows integer not null default 0,
  target_status text not null default 'draft' check (target_status in ('draft', 'pending_review')),
  summary text not null default '',
  created_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.import_job_rows (
  row_id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.import_jobs(job_id) on delete cascade,
  row_number integer not null,
  source_page text,
  source_excerpt text,
  raw_payload jsonb not null default '{}'::jsonb,
  structured_payload jsonb not null default '{}'::jsonb,
  validation_errors text[] not null default '{}',
  warnings text[] not null default '{}',
  confidence numeric(4,2),
  review_status text not null default 'pending' check (review_status in ('pending', 'accepted', 'rejected', 'duplicate', 'error')),
  approved_question_id uuid references public.questions(question_id) on delete set null,
  created_at timestamptz not null default now()
);

-- 5. AI Generation Jobs, Draft Questions, Explanation Cache & Usage Logs
create table if not exists public.ai_generation_jobs (
  job_id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('nvidia', 'google')),
  model text not null,
  subject text not null,
  topic text not null,
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  requested_count integer not null default 5,
  language text not null default 'English',
  source_context text not null default '',
  instructions text not null default '',
  status text not null default 'queued' check (status in ('queued', 'processing', 'needs_review', 'completed', 'failed')),
  error_message text,
  created_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_generated_questions (
  item_id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.ai_generation_jobs(job_id) on delete cascade,
  question_text text not null,
  options jsonb not null default '[]'::jsonb,
  correct_index integer not null check (correct_index between 0 and 3),
  difficulty text not null default 'Medium',
  subject text not null,
  topic text not null,
  marks numeric(6,2) not null default 1,
  negative_marks numeric(6,2) not null default 0.25,
  explanation text not null default '',
  validation_status text not null default 'valid' check (validation_status in ('valid', 'warning', 'invalid')),
  validation_notes text[] not null default '{}',
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(user_id) on delete set null,
  approved_question_id uuid references public.questions(question_id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.question_explanations (
  explanation_id uuid primary key default gen_random_uuid(),
  question_id uuid not null unique references public.questions(question_id) on delete cascade,
  provider text not null default 'google',
  model text not null,
  prompt_version text not null default 'v1',
  explanation_text text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_usage_logs (
  log_id uuid primary key default gen_random_uuid(),
  provider text not null,
  model text not null,
  feature text not null check (feature in ('student_explanation', 'pdf_import', 'mcq_generation')),
  status text not null check (status in ('success', 'error', 'fallback')),
  actor_id uuid references public.profiles(user_id) on delete set null,
  tokens_estimate integer,
  error_message text,
  created_at timestamptz not null default now()
);

-- 6. Admin Audit Logs & Platform Settings
create table if not exists public.admin_audit_logs (
  audit_id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(user_id) on delete set null,
  actor_name text not null,
  actor_email text not null,
  action text not null,
  resource_type text not null,
  resource_id text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles(user_id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Enable RLS (Admin-only policies; service_role bypasses for protected server routes)
alter table public.subjects enable row level security;
alter table public.topics enable row level security;
alter table public.question_versions enable row level security;
alter table public.test_versions enable row level security;
alter table public.import_jobs enable row level security;
alter table public.import_job_rows enable row level security;
alter table public.ai_generation_jobs enable row level security;
alter table public.ai_generated_questions enable row level security;
alter table public.question_explanations enable row level security;
alter table public.ai_usage_logs enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.platform_settings enable row level security;

grant all on all tables in schema public to service_role;
notify pgrst, 'reload schema';
