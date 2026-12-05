-- ============================================================================
-- Physical Education CBT — Premium Monetization, Coupons & Entitlements
-- Migration 003 (Run in Supabase SQL Editor)
-- ============================================================================

-- 1. Discount & Unlock Coupons
create table if not exists public.coupons (
  coupon_id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text not null default '',
  discount_type text not null check (discount_type in ('percent', 'flat')),
  discount_value integer not null check (discount_value > 0),
  scope text not null default 'any' check (scope in ('any', 'single_test', 'all_access')),
  exam_ids jsonb not null default '[]'::jsonb,
  max_uses integer check (max_uses is null or max_uses > 0),
  per_user_limit integer not null default 1 check (per_user_limit > 0),
  used_count integer not null default 0 check (used_count >= 0),
  expires_at timestamptz,
  is_active boolean not null default true,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_coupons_code_upper on public.coupons (upper(code));

-- 2. Payment Orders (Server-Authoritative INR Paise Pricing)
create table if not exists public.payment_orders (
  order_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  user_email text not null default '',
  user_name text not null default '',
  scope text not null check (scope in ('single_test', 'all_access')),
  exam_id uuid references public.exams (exam_id) on delete set null,
  exam_name text,
  base_amount_paise integer not null check (base_amount_paise >= 0),
  discount_paise integer not null default 0 check (discount_paise >= 0),
  final_amount_paise integer not null check (final_amount_paise >= 0),
  currency text not null default 'INR',
  coupon_code text,
  gateway text not null check (gateway in ('cashfree', 'razorpay', 'coupon_free', 'admin_grant')),
  cashfree_order_id text unique,
  cashfree_payment_id text unique,
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  status text not null default 'created' check (status in ('created', 'paid', 'failed', 'refunded')),
  failure_reason text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists idx_payment_orders_user on public.payment_orders (user_id, created_at desc);
create index if not exists idx_payment_orders_cf_order on public.payment_orders (cashfree_order_id);
create index if not exists idx_payment_orders_rzp_order on public.payment_orders (razorpay_order_id);

-- 3. User Exam / All-Access Entitlements
create table if not exists public.test_entitlements (
  entitlement_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  scope text not null check (scope in ('single_test', 'all_access')),
  exam_id uuid references public.exams (exam_id) on delete cascade,
  source text not null check (source in ('purchased', 'coupon', 'all_access_pass', 'admin_grant')),
  order_id uuid references public.payment_orders (order_id) on delete set null,
  coupon_code text,
  granted_by text,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  is_revoked boolean not null default false
);

create index if not exists idx_entitlements_user_active
  on public.test_entitlements (user_id, scope, exam_id)
  where is_revoked = false;

-- 4. Coupon Redemptions Audit & Per-User Cap Tracking
create table if not exists public.coupon_redemptions (
  redemption_id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons (coupon_id) on delete cascade,
  coupon_code text not null,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  scope text not null check (scope in ('single_test', 'all_access')),
  exam_id uuid references public.exams (exam_id) on delete set null,
  order_id uuid references public.payment_orders (order_id) on delete set null,
  discount_paise integer not null default 0,
  redeemed_at timestamptz not null default now()
);

create index if not exists idx_coupon_redemptions_user_code
  on public.coupon_redemptions (user_id, coupon_code);

-- Strict Row-Level Security
alter table public.coupons enable row level security;
alter table public.payment_orders enable row level security;
alter table public.test_entitlements enable row level security;
alter table public.coupon_redemptions enable row level security;

-- Coupons are never directly readable by students (prevents scraping/enumeration)
drop policy if exists "coupons_service_only" on public.coupons;
create policy "coupons_service_only"
  on public.coupons for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

-- Students may read only their own payment orders & entitlements; mutations via backend service_role only
drop policy if exists "payment_orders_owner_read" on public.payment_orders;
create policy "payment_orders_owner_read"
  on public.payment_orders for select
  using (auth.uid() = user_id or auth.role() = 'service_role');

drop policy if exists "test_entitlements_owner_read" on public.test_entitlements;
create policy "test_entitlements_owner_read"
  on public.test_entitlements for select
  using (auth.uid() = user_id or auth.role() = 'service_role');

drop policy if exists "coupon_redemptions_owner_read" on public.coupon_redemptions;
create policy "coupon_redemptions_owner_read"
  on public.coupon_redemptions for select
  using (auth.uid() = user_id or auth.role() = 'service_role');

grant all on public.coupons to service_role;
grant all on public.payment_orders to service_role;
grant all on public.test_entitlements to service_role;
grant all on public.coupon_redemptions to service_role;
grant select on public.payment_orders, public.test_entitlements, public.coupon_redemptions to authenticated;
