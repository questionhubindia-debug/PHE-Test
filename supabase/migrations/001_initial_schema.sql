-- ============================================================================
-- Physical Education CBT — Database Blueprint v1.0
-- Production PostgreSQL / Supabase Migration (10 Tables + RLS + Scoring RPC)
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Table 1: profiles (linked to Supabase auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Table 2: exam_categories
-- ----------------------------------------------------------------------------
create table if not exists public.exam_categories (
  category_id uuid primary key default gen_random_uuid(),
  category_name text not null unique,
  description text not null default ''
);

-- ----------------------------------------------------------------------------
-- Table 3: exams
-- ----------------------------------------------------------------------------
create table if not exists public.exams (
  exam_id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.exam_categories (category_id) on delete restrict,
  exam_name text not null,
  duration_minutes integer not null check (duration_minutes > 0),
  total_marks numeric(6,2) not null check (total_marks >= 0),
  instructions text not null default '',
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Table 4: exam_sections
-- ----------------------------------------------------------------------------
create table if not exists public.exam_sections (
  section_id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (exam_id) on delete cascade,
  section_name text not null,
  section_order integer not null check (section_order > 0),
  unique (exam_id, section_order)
);

-- ----------------------------------------------------------------------------
-- Table 5: questions
-- ----------------------------------------------------------------------------
create table if not exists public.questions (
  question_id uuid primary key default gen_random_uuid(),
  question_text text not null,
  question_type text not null default 'MCQ' check (question_type in ('MCQ', 'image-based')),
  image_url text,
  topic text not null,
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Table 6: question_options
-- ----------------------------------------------------------------------------
create table if not exists public.question_options (
  option_id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (question_id) on delete cascade,
  option_text text not null,
  option_order integer not null check (option_order > 0),
  unique (question_id, option_order)
);

-- ----------------------------------------------------------------------------
-- Table 7: question_answer_key (PROTECTED DATA — NO STUDENT DIRECT READS)
-- ----------------------------------------------------------------------------
create table if not exists public.question_answer_key (
  question_id uuid primary key references public.questions (question_id) on delete cascade,
  correct_option_id uuid not null references public.question_options (option_id) on delete restrict,
  explanation text not null default ''
);

-- ----------------------------------------------------------------------------
-- Table 8: exam_question_map (Composite PK allows reusing questions across exams)
-- ----------------------------------------------------------------------------
create table if not exists public.exam_question_map (
  exam_id uuid not null references public.exams (exam_id) on delete cascade,
  question_id uuid not null references public.questions (question_id) on delete restrict,
  section_id uuid not null references public.exam_sections (section_id) on delete cascade,
  question_number integer not null check (question_number > 0),
  marks numeric(5,2) not null default 1 check (marks > 0),
  negative_marks numeric(5,2) not null default 0 check (negative_marks >= 0),
  primary key (exam_id, question_id),
  unique (exam_id, question_number)
);

-- ----------------------------------------------------------------------------
-- Table 9: exam_attempts
-- ----------------------------------------------------------------------------
create table if not exists public.exam_attempts (
  attempt_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  exam_id uuid not null references public.exams (exam_id) on delete restrict,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  score numeric(6,2),
  correct_count integer,
  incorrect_count integer,
  unanswered_count integer
);

-- ----------------------------------------------------------------------------
-- Table 10: attempt_answers (Composite PK powers Save & Next / Review Palette)
-- ----------------------------------------------------------------------------
create table if not exists public.attempt_answers (
  attempt_id uuid not null references public.exam_attempts (attempt_id) on delete cascade,
  question_id uuid not null references public.questions (question_id) on delete restrict,
  selected_option_id uuid references public.question_options (option_id) on delete set null,
  marked_for_review boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

-- ----------------------------------------------------------------------------
-- Performance Indexes
-- ----------------------------------------------------------------------------
create index if not exists idx_exams_category on public.exams (category_id);
create index if not exists idx_exam_sections_exam on public.exam_sections (exam_id, section_order);
create index if not exists idx_question_options_question on public.question_options (question_id, option_order);
create index if not exists idx_exam_question_map_section on public.exam_question_map (exam_id, section_id, question_number);
create index if not exists idx_exam_attempts_user on public.exam_attempts (user_id, started_at desc);
create index if not exists idx_attempt_answers_attempt on public.attempt_answers (attempt_id);

-- ----------------------------------------------------------------------------
-- Helper Function: Check if current authenticated user is an admin
-- ----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where user_id = auth.uid()
      and role = 'admin'
  );
$$;

-- ----------------------------------------------------------------------------
-- Row-Level Security (RLS) Policies
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.exam_categories enable row level security;
alter table public.exams enable row level security;
alter table public.exam_sections enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.question_answer_key enable row level security;
alter table public.exam_question_map enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.attempt_answers enable row level security;

-- Profiles: users read/update own profile (role locked); admins read all
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (auth.uid() = user_id or public.is_admin());
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = user_id and role = 'student');
create policy "profiles_update_own_name" on public.profiles
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id and role = (select role from public.profiles where user_id = auth.uid()));

-- Catalog tables: readable by authenticated users for published exams; admins manage all
create policy "categories_select_all" on public.exam_categories for select using (true);
create policy "categories_admin_all" on public.exam_categories for all using (public.is_admin());

create policy "exams_select_published" on public.exams for select using (is_published = true or public.is_admin());
create policy "exams_admin_all" on public.exams for all using (public.is_admin());

create policy "sections_select_published" on public.exam_sections
  for select using (
    exists (select 1 from public.exams e where e.exam_id = exam_sections.exam_id and (e.is_published or public.is_admin()))
  );
create policy "sections_admin_all" on public.exam_sections for all using (public.is_admin());

create policy "questions_select_active" on public.questions for select using (is_active = true or public.is_admin());
create policy "questions_admin_all" on public.questions for all using (public.is_admin());

create policy "options_select_all" on public.question_options for select using (true);
create policy "options_admin_all" on public.question_options for all using (public.is_admin());

create policy "map_select_published" on public.exam_question_map
  for select using (
    exists (select 1 from public.exams e where e.exam_id = exam_question_map.exam_id and (e.is_published or public.is_admin()))
  );
create policy "map_admin_all" on public.exam_question_map for all using (public.is_admin());

-- CRITICAL PROTECTION: Table 7 (question_answer_key) — ONLY admins can read directly.
-- Students NEVER query this table while an exam is in progress.
create policy "answer_key_admin_only" on public.question_answer_key
  for all using (public.is_admin());

-- Attempts: students manage only their own attempts; scoring fields updated via server RPC
create policy "attempts_select_own_or_admin" on public.exam_attempts
  for select using (auth.uid() = user_id or public.is_admin());
create policy "attempts_insert_own" on public.exam_attempts
  for insert with check (auth.uid() = user_id and status = 'in_progress');

-- Attempt answers: students upsert answers only while their own attempt is in_progress
create policy "attempt_answers_select_own" on public.attempt_answers
  for select using (
    exists (select 1 from public.exam_attempts a where a.attempt_id = attempt_answers.attempt_id and (a.user_id = auth.uid() or public.is_admin()))
  );
create policy "attempt_answers_upsert_in_progress" on public.attempt_answers
  for all using (
    exists (
      select 1 from public.exam_attempts a
      where a.attempt_id = attempt_answers.attempt_id
        and a.user_id = auth.uid()
        and a.status = 'in_progress'
    )
  );

-- ----------------------------------------------------------------------------
-- Server-Side Protected Scoring RPC (runs as SECURITY DEFINER in PostgreSQL)
-- ----------------------------------------------------------------------------
create or replace function public.submit_exam_attempt(p_attempt_id uuid)
returns public.exam_attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.exam_attempts;
  v_score numeric(6,2) := 0;
  v_correct integer := 0;
  v_incorrect integer := 0;
  v_unanswered integer := 0;
begin
  select * into v_attempt
  from public.exam_attempts
  where attempt_id = p_attempt_id
    and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'Attempt not found or unauthorized';
  end if;

  if v_attempt.status = 'submitted' then
    return v_attempt;
  end if;

  select
    coalesce(sum(
      case
        when aa.selected_option_id is null then 0
        when aa.selected_option_id = qak.correct_option_id then eqm.marks
        else -eqm.negative_marks
      end
    ), 0),
    count(*) filter (where aa.selected_option_id = qak.correct_option_id),
    count(*) filter (where aa.selected_option_id is not null and aa.selected_option_id <> qak.correct_option_id),
    count(*) filter (where aa.selected_option_id is null)
  into v_score, v_correct, v_incorrect, v_unanswered
  from public.exam_question_map eqm
  join public.question_answer_key qak on qak.question_id = eqm.question_id
  left join public.attempt_answers aa
    on aa.attempt_id = p_attempt_id
   and aa.question_id = eqm.question_id
  where eqm.exam_id = v_attempt.exam_id;

  update public.exam_attempts
  set
    status = 'submitted',
    submitted_at = now(),
    score = v_score,
    correct_count = v_correct,
    incorrect_count = v_incorrect,
    unanswered_count = v_unanswered
  where attempt_id = p_attempt_id
  returning * into v_attempt;

  return v_attempt;
end;
$$;

-- ----------------------------------------------------------------------------
-- Auth Trigger: Automatically populate public.profiles on Google / Email Sign-Up
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, full_name, email, role)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(new.email, '@', 1)
    ),
    new.email,
    'student'
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ----------------------------------------------------------------------------
-- Explicit PostgreSQL Role Grants & PostgREST Schema Cache Reload
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

grant select on
  public.exam_categories,
  public.exams,
  public.exam_sections,
  public.questions,
  public.question_options,
  public.exam_question_map
to anon, authenticated;

grant select, insert, update on
  public.profiles,
  public.exam_attempts,
  public.attempt_answers
to authenticated;

grant execute on function public.submit_exam_attempt(uuid) to authenticated;

notify pgrst, 'reload schema';


