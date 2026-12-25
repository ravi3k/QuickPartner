-- Home Sathi — Production PostgreSQL / Supabase Schema
-- Complete normalized 28-table schema with constraints, indexes, and Row Level Security.

create extension if not exists "pgcrypto";

-- Enums
create type user_role as enum ('customer', 'professional', 'admin');
create type kyc_status as enum ('PENDING', 'APPROVED', 'REJECTED');
create type booking_type as enum ('INSTANT', 'SCHEDULED', 'RECURRING');
create type booking_status as enum (
  'PENDING_PAYMENT', 'PAYMENT_CONFIRMED', 'ASSIGNING', 'ASSIGNED',
  'PROFESSIONAL_ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED',
  'CANCELLED', 'REASSIGNMENT_REQUIRED', 'REFUND_PENDING', 'REFUNDED', 'FAILED'
);
create type payment_status as enum ('CREATED', 'VERIFIED', 'FAILED', 'REFUNDED');

-- 1. profiles
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'customer',
  full_name text not null,
  phone text unique not null,
  email text,
  loyalty_points int not null default 0 check (loyalty_points >= 0),
  wallet_credits int not null default 0 check (wallet_credits >= 0),
  referral_code text unique not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. service_areas
create table service_areas (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null,
  pincodes text[] not null,
  center_lat double precision not null,
  center_lng double precision not null,
  radius_km numeric(5,2) not null default 5.0,
  instant_available boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. addresses
create table addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  label text not null,
  line1 text not null,
  landmark text,
  locality text not null,
  city text not null,
  pincode text not null check (pincode ~ '^[0-9]{6}$'),
  lat double precision,
  lng double precision,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index idx_addresses_user on addresses(user_id);

-- 4. service_categories
create table service_categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  description text,
  sort_order int not null default 1,
  active boolean not null default true
);

-- 5. services
create table services (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references service_categories(id),
  slug text unique not null,
  name text not null,
  short_description text not null,
  description text not null,
  image_url text,
  price_inr int not null check (price_inr > 0),
  duration_minutes int not null check (duration_minutes >= 15),
  required_skills text[] not null default '{}',
  equipment_required text[] not null default '{}',
  is_launch_core boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 6. service_addons
create table service_addons (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references services(id) on delete cascade,
  name text not null,
  price_inr int not null check (price_inr >= 0),
  duration_minutes int not null default 10,
  active boolean not null default true
);

-- 7. professionals
create table professionals (
  id uuid primary key references profiles(id) on delete cascade,
  locality text not null,
  city text not null,
  kyc_status kyc_status not null default 'PENDING',
  background_verified boolean not null default false,
  training_status text not null default 'PENDING',
  is_online boolean not null default false,
  rating numeric(3,2) not null default 0.00,
  completed_jobs int not null default 0,
  completion_rate numeric(5,2) not null default 100.00,
  attendance_rate numeric(5,2) not null default 100.00,
  bank_account_last4 text,
  created_at timestamptz not null default now()
);

-- 8. professional_documents (restricted KYC access)
create table professional_documents (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references professionals(id) on delete cascade,
  doc_type text not null,
  storage_path text not null,
  masked_number text not null,
  status kyc_status not null default 'PENDING',
  reviewed_by uuid references profiles(id),
  uploaded_at timestamptz not null default now()
);

-- 9. professional_skills
create table professional_skills (
  professional_id uuid not null references professionals(id) on delete cascade,
  service_id uuid not null references services(id) on delete cascade,
  certified boolean not null default false,
  primary key (professional_id, service_id)
);

-- 10. professional_availability
create table professional_availability (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references professionals(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  is_available boolean not null default true
);

-- 11. professional_locations (privacy-retained only during active bookings)
create table professional_locations (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references professionals(id) on delete cascade,
  booking_id uuid,
  lat double precision not null,
  lng double precision not null,
  recorded_at timestamptz not null default now()
);

-- 12. coupons
create table coupons (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  title text not null,
  discount_type text not null check (discount_type in ('FLAT', 'PERCENT')),
  discount_value int not null check (discount_value > 0),
  max_discount int not null check (max_discount > 0),
  min_order_value int not null default 0,
  usage_limit int not null default 500,
  used_count int not null default 0,
  active boolean not null default true,
  expires_at timestamptz
);

-- 13. subscriptions
create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references profiles(id),
  plan_code text not null,
  price_monthly int not null,
  status text not null check (status in ('ACTIVE', 'PAUSED', 'CANCELLED')),
  renews_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- 14. bookings
create table bookings (
  id uuid primary key default gen_random_uuid(),
  booking_code text unique not null,
  customer_id uuid not null references profiles(id),
  address_id uuid not null references addresses(id),
  assigned_professional_id uuid references professionals(id),
  booking_type booking_type not null,
  status booking_status not null default 'PENDING_PAYMENT',
  scheduled_start timestamptz not null,
  scheduled_end timestamptz not null,
  duration_minutes int not null,
  subtotal_inr int not null,
  discount_inr int not null default 0,
  platform_fee_inr int not null,
  tax_inr int not null,
  total_inr int not null,
  coupon_id uuid references coupons(id),
  start_otp_hash text not null,
  completion_otp_hash text not null,
  start_otp_verified boolean not null default false,
  completion_otp_verified boolean not null default false,
  photo_consent_granted boolean not null default false,
  instructions text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_bookings_customer on bookings(customer_id);
create index idx_bookings_pro_window on bookings(assigned_professional_id, scheduled_start, scheduled_end);
create index idx_bookings_status on bookings(status);

-- 15. booking_items
create table booking_items (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  service_id uuid not null references services(id),
  quantity int not null default 1 check (quantity > 0),
  unit_price_inr int not null,
  addon_ids uuid[] not null default '{}',
  line_total_inr int not null
);

-- 16. booking_assignments
create table booking_assignments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  professional_id uuid not null references professionals(id),
  match_score numeric(5,2) not null,
  assignment_type text not null check (assignment_type in ('AUTO', 'MANUAL_OVERRIDE')),
  status text not null check (status in ('OFFERED', 'ACCEPTED', 'REJECTED', 'TIMEOUT', 'REASSIGNED')),
  override_reason text,
  created_at timestamptz not null default now()
);

-- 17. booking_status_history (immutable append-only)
create table booking_status_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  from_status booking_status,
  to_status booking_status not null,
  actor_id uuid references profiles(id),
  actor_role text not null,
  reason text not null,
  created_at timestamptz not null default now()
);

-- 18. subscription_visits
create table subscription_visits (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references subscriptions(id) on delete cascade,
  booking_id uuid references bookings(id),
  scheduled_for date not null,
  status text not null default 'SCHEDULED'
);

-- 19. payments
create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id),
  provider_order_id text unique not null,
  provider_payment_id text unique,
  method text not null,
  amount_inr int not null,
  status payment_status not null default 'CREATED',
  webhook_verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- 20. refunds
create table refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references payments(id),
  booking_id uuid not null references bookings(id),
  amount_inr int not null,
  reason text not null,
  status text not null check (status in ('PENDING', 'PROCESSED', 'REJECTED')),
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 21. reviews
create table reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid unique not null references bookings(id),
  customer_id uuid not null references profiles(id),
  professional_id uuid not null references professionals(id),
  rating smallint not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);

-- 22. notifications
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  message text not null,
  channel text not null check (channel in ('IN_APP', 'PUSH', 'SMS', 'EMAIL')),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 23. support_tickets
create table support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id),
  booking_id uuid references bookings(id),
  subject text not null,
  status text not null default 'OPEN',
  created_at timestamptz not null default now()
);

-- 24. complaints
create table complaints (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings(id),
  reporter_id uuid not null references profiles(id),
  category text not null,
  severity text not null check (severity in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  description text not null,
  status text not null default 'OPEN',
  resolution_note text,
  created_at timestamptz not null default now()
);

-- 25. referral_rewards
create table referral_rewards (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references profiles(id),
  referee_id uuid not null references profiles(id),
  reward_inr int not null default 100,
  status text not null default 'CREDITED',
  created_at timestamptz not null default now()
);

-- 26. professional_payouts
create table professional_payouts (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references professionals(id),
  booking_id uuid references bookings(id),
  gross_amount_inr int not null,
  platform_deduction_inr int not null,
  travel_allowance_inr int not null default 0,
  incentive_inr int not null default 0,
  cancellation_comp_inr int not null default 0,
  net_payout_inr int not null,
  status text not null check (status in ('SCHEDULED', 'PROCESSING', 'SETTLED')),
  settlement_week text not null,
  created_at timestamptz not null default now()
);

-- 27. admin_roles
create table admin_roles (
  user_id uuid primary key references profiles(id) on delete cascade,
  permission_scope text[] not null default '{}',
  granted_at timestamptz not null default now()
);

-- 28. audit_logs (immutable append-only)
create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references profiles(id),
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  details text not null,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security on all sensitive tables
alter table profiles enable row level security;
alter table addresses enable row level security;
alter table professionals enable row level security;
alter table professional_documents enable row level security;
alter table bookings enable row level security;
alter table payments enable row level security;
alter table refunds enable row level security;
alter table professional_payouts enable row level security;
alter table complaints enable row level security;
alter table audit_logs enable row level security;

-- Example RLS policies
create policy "Users view own profile" on profiles for select using (auth.uid() = id);
create policy "Users manage own addresses" on addresses for all using (auth.uid() = user_id);
create policy "Customers view own bookings" on bookings for select using (auth.uid() = customer_id);
create policy "Professionals view assigned bookings" on bookings for select using (auth.uid() = assigned_professional_id);
create policy "Only admins read audit logs" on audit_logs for select using (
  exists (select 1 from admin_roles ar where ar.user_id = auth.uid())
);
