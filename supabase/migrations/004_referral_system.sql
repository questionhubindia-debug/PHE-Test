-- ============================================================================
-- The Physical Education — Referral System & Coin Wallet Tables
-- Migration 004 (Run in Supabase SQL Editor)
-- Gives every user a permanent unique Referral ID and full relational tracking
-- for signup rewards, subscription purchase bonuses, and coin ledger audits.
-- ============================================================================

-- 1. Global Referral Program Configuration (Single-Row Settings Table)
create table if not exists public.referral_settings (
  setting_id text primary key default 'global' check (setting_id = 'global'),
  is_enabled boolean not null default true,
  coin_value_inr integer not null default 1 check (coin_value_inr = 1),
  signup_reward_coins integer not null default 10 check (signup_reward_coins >= 0),
  welcome_bonus_coins integer not null default 10 check (welcome_bonus_coins >= 0),
  up_tgt_purchase_bonus_coins integer not null default 80 check (up_tgt_purchase_bonus_coins >= 0),
  all_exam_purchase_bonus_coins integer not null default 125 check (all_exam_purchase_bonus_coins >= 0),
  single_test_purchase_bonus_coins integer not null default 5 check (single_test_purchase_bonus_coins >= 0),
  max_signup_coins_cap integer not null default 100 check (max_signup_coins_cap >= 0),
  allow_partial_coin_discount boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.referral_settings (setting_id)
values ('global')
on conflict (setting_id) do nothing;

-- 2. User Referral Wallets (1:1 with profiles — Permanent Unique Referral ID per User)
create table if not exists public.referral_wallets (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  user_email text not null default '',
  user_name text not null default '',
  referral_code text not null unique,
  balance integer not null default 0 check (balance >= 0),
  lifetime_earned integer not null default 0 check (lifetime_earned >= 0),
  lifetime_spent integer not null default 0 check (lifetime_spent >= 0),
  signup_coins_earned integer not null default 0 check (signup_coins_earned >= 0),
  purchase_coins_earned integer not null default 0 check (purchase_coins_earned >= 0),
  referred_by_user_id uuid references public.profiles (user_id) on delete set null,
  referred_by_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint referral_wallets_no_self_ref check (referred_by_user_id is null or referred_by_user_id <> user_id)
);

create unique index if not exists idx_referral_wallets_code_upper
  on public.referral_wallets (upper(referral_code));
create index if not exists idx_referral_wallets_referred_by
  on public.referral_wallets (referred_by_user_id);

-- 3. Referral Attributions (Tracks Each Referrer -> Referred User Conversion)
create table if not exists public.referral_attributions (
  referral_id uuid primary key default gen_random_uuid(),
  referrer_user_id uuid not null references public.profiles (user_id) on delete cascade,
  referrer_code text not null,
  referred_user_id uuid not null unique references public.profiles (user_id) on delete cascade,
  referred_name text not null default '',
  referred_email text not null default '',
  status text not null default 'signed_up' check (status in ('signed_up', 'subscribed')),
  signup_coins_awarded integer not null default 0 check (signup_coins_awarded >= 0),
  welcome_coins_awarded integer not null default 0 check (welcome_coins_awarded >= 0),
  purchase_coins_awarded integer not null default 0 check (purchase_coins_awarded >= 0),
  signup_reward_blocked_reason text,
  ip_hash text,
  subscribed_plan_name text,
  rewarded_order_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  subscribed_at timestamptz,
  constraint referral_attributions_no_self_ref check (referrer_user_id <> referred_user_id)
);

create index if not exists idx_referral_attributions_referrer
  on public.referral_attributions (referrer_user_id, created_at desc);
create index if not exists idx_referral_attributions_status
  on public.referral_attributions (status, created_at desc);

-- 4. Coin Ledger (Immutable Audit Trail for Every Coin Credit & Debit)
create table if not exists public.referral_coin_ledger (
  tx_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  user_email text not null default '',
  tx_type text not null check (
    tx_type in (
      'referral_signup',
      'welcome_bonus',
      'referral_purchase',
      'pass_redemption',
      'checkout_discount',
      'admin_adjustment'
    )
  ),
  delta integer not null,
  balance_after integer not null check (balance_after >= 0),
  description text not null default '',
  reference_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_referral_coin_ledger_user
  on public.referral_coin_ledger (user_id, created_at desc);
create index if not exists idx_referral_coin_ledger_reference
  on public.referral_coin_ledger (reference_id)
  where reference_id is not null;

-- ============================================================================
-- Strict Row-Level Security (Owner Read-Only; Mutations via Backend Service Role)
-- ============================================================================
alter table public.referral_settings enable row level security;
alter table public.referral_wallets enable row level security;
alter table public.referral_attributions enable row level security;
alter table public.referral_coin_ledger enable row level security;

drop policy if exists "referral_settings_public_read" on public.referral_settings;
create policy "referral_settings_public_read"
  on public.referral_settings for select
  using (true);

drop policy if exists "referral_settings_service_write" on public.referral_settings;
create policy "referral_settings_service_write"
  on public.referral_settings for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

drop policy if exists "referral_wallets_owner_read" on public.referral_wallets;
create policy "referral_wallets_owner_read"
  on public.referral_wallets for select
  using (auth.uid() = user_id or auth.role() = 'service_role');

drop policy if exists "referral_wallets_service_write" on public.referral_wallets;
create policy "referral_wallets_service_write"
  on public.referral_wallets for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

drop policy if exists "referral_attributions_owner_read" on public.referral_attributions;
create policy "referral_attributions_owner_read"
  on public.referral_attributions for select
  using (
    auth.uid() = referrer_user_id
    or auth.uid() = referred_user_id
    or auth.role() = 'service_role'
  );

drop policy if exists "referral_attributions_service_write" on public.referral_attributions;
create policy "referral_attributions_service_write"
  on public.referral_attributions for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

drop policy if exists "referral_coin_ledger_owner_read" on public.referral_coin_ledger;
create policy "referral_coin_ledger_owner_read"
  on public.referral_coin_ledger for select
  using (auth.uid() = user_id or auth.role() = 'service_role');

drop policy if exists "referral_coin_ledger_service_write" on public.referral_coin_ledger;
create policy "referral_coin_ledger_service_write"
  on public.referral_coin_ledger for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

grant all on public.referral_settings to service_role;
grant all on public.referral_wallets to service_role;
grant all on public.referral_attributions to service_role;
grant all on public.referral_coin_ledger to service_role;
grant select on public.referral_settings to anon, authenticated;
grant select on public.referral_wallets, public.referral_attributions, public.referral_coin_ledger to authenticated;
