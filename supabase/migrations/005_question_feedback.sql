-- ============================================================================
-- The Physical Education — Student Question Answer Feedback & Monitoring Table
-- Migration 005 (Run in Supabase SQL Editor)
-- Allows students to comment on question answer correctness / explanations
-- and connects directly to the Admin Panel monitoring queue.
-- ============================================================================

create table if not exists public.question_feedback (
  feedback_id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (question_id) on delete cascade,
  user_id uuid references public.profiles (user_id) on delete set null,
  user_name text not null default '',
  user_email text not null default '',
  source text not null default 'mock_test' check (
    source in ('mock_test', 'daily_challenge', 'student_section')
  ),
  attempt_id text,
  exam_id text,
  exam_name text,
  issue_type text not null default 'wrong_answer_key' check (
    issue_type in (
      'wrong_answer_key',
      'wrong_explanation',
      'question_error',
      'translation_issue',
      'other'
    )
  ),
  suggested_option_id text,
  suggested_option_label text,
  comment text not null,
  question_snapshot jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (
    status in ('pending', 'under_review', 'resolved_fixed', 'dismissed')
  ),
  admin_note text not null default '',
  resolved_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists idx_question_feedback_status_created
  on public.question_feedback (status, created_at desc);

create index if not exists idx_question_feedback_question
  on public.question_feedback (question_id, created_at desc);

create index if not exists idx_question_feedback_user
  on public.question_feedback (user_id, created_at desc);

-- ============================================================================
-- Strict Row-Level Security (Owner Read-Only; Mutations via Backend Service Role)
-- ============================================================================
alter table public.question_feedback enable row level security;

drop policy if exists "question_feedback_owner_read" on public.question_feedback;
create policy "question_feedback_owner_read"
  on public.question_feedback for select
  using (auth.uid() = user_id or auth.role() = 'service_role');

drop policy if exists "question_feedback_service_write" on public.question_feedback;
create policy "question_feedback_service_write"
  on public.question_feedback for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

grant all on public.question_feedback to service_role;
grant select on public.question_feedback to authenticated;
