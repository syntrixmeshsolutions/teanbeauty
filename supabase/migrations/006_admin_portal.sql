-- =====================================================================
-- TEA N BEAUTY - Migration 006: Admin Portal, Access Control & RLS
-- 1. Create admins table and is_admin() security definer function
-- 2. Add admin_override flag to bookings
-- 3. Update single-resource exclusion constraint to respect admin_override
-- 4. Enable RLS and add comprehensive admin policies across all tables
-- 5. Seed admin placeholder
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ADMINS TABLE & HELPER FUNCTION
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique,
  created_at timestamptz not null default now()
);

create unique index if not exists admins_lower_email_idx on public.admins (lower(email));

-- is_admin() checks if the calling user (or given email) exists in admins
create or replace function public.is_admin(p_email text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  if p_email is not null and trim(p_email) <> '' then
    v_email := lower(trim(p_email));
  else
    v_email := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  end if;

  if v_email = '' then
    return false;
  end if;

  return exists (
    select 1 from public.admins
     where lower(public.admins.email) = v_email
  );
end;
$$;

revoke all on function public.is_admin(text) from public;
grant execute on function public.is_admin(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2. ADMIN OVERRIDE FLAG & EXCLUSION CONSTRAINT
-- When admin_override is false (default for all regular customer bookings),
-- PostgreSQL strictly forbids any overlapping active bookings.
-- When admin_override is true, the admin has explicitly bypassed the check.
-- ---------------------------------------------------------------------
alter table public.bookings
  add column if not exists admin_override boolean not null default false;

-- Recreate exclusion constraint to enforce single-resource salon rule
-- unless admin_override is explicitly set to true.
alter table public.bookings drop constraint if exists no_overlapping_bookings;

alter table public.bookings
  add constraint no_overlapping_bookings
  exclude using gist (
    tstzrange(start_at, blocked_until) with &&
  )
  where (status in ('held', 'confirmed') and not admin_override);

-- ---------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (RLS) FOR ADMINS
-- ---------------------------------------------------------------------
alter table public.admins enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_items enable row level security;
alter table public.booking_safety_checks enable row level security;
alter table public.services enable row level security;
alter table public.service_options enable row level security;
alter table public.service_categories enable row level security;
alter table public.business_hours enable row level security;
alter table public.time_off enable row level security;
alter table public.site_settings enable row level security;

-- Admins table: admins can view admins list
drop policy if exists "admin read admins" on public.admins;
create policy "admin read admins" on public.admins
  for select using (public.is_admin());

-- Bookings table: admins can select, insert, update, delete
drop policy if exists "admin full access on bookings" on public.bookings;
create policy "admin full access on bookings" on public.bookings
  for all using (public.is_admin()) with check (public.is_admin());

-- Booking items table: admins can select, insert, update, delete
drop policy if exists "admin full access on booking_items" on public.booking_items;
create policy "admin full access on booking_items" on public.booking_items
  for all using (public.is_admin()) with check (public.is_admin());

-- Booking safety checks: admins can select, insert, update, delete
drop policy if exists "admin full access on booking_safety_checks" on public.booking_safety_checks;
create policy "admin full access on booking_safety_checks" on public.booking_safety_checks
  for all using (public.is_admin()) with check (public.is_admin());

-- Services table: admins can select, insert, update, delete
drop policy if exists "admin full access on services" on public.services;
create policy "admin full access on services" on public.services
  for all using (public.is_admin()) with check (public.is_admin());

-- Service options table: admins can select, insert, update, delete
drop policy if exists "admin full access on service_options" on public.service_options;
create policy "admin full access on service_options" on public.service_options
  for all using (public.is_admin()) with check (public.is_admin());

-- Service categories table: admins can select, insert, update, delete
drop policy if exists "admin full access on service_categories" on public.service_categories;
create policy "admin full access on service_categories" on public.service_categories
  for all using (public.is_admin()) with check (public.is_admin());

-- Business hours table: public read, admin full access
drop policy if exists "public read business hours" on public.business_hours;
create policy "public read business hours" on public.business_hours
  for select using (true);

drop policy if exists "admin full access on business_hours" on public.business_hours;
create policy "admin full access on business_hours" on public.business_hours
  for all using (public.is_admin()) with check (public.is_admin());

-- Time off table: public read, admin full access
drop policy if exists "public read time off" on public.time_off;
create policy "public read time off" on public.time_off
  for select using (true);

drop policy if exists "admin full access on time_off" on public.time_off;
create policy "admin full access on time_off" on public.time_off
  for all using (public.is_admin()) with check (public.is_admin());

-- Site settings table: admin full update access (public already has select)
drop policy if exists "admin full access on site_settings" on public.site_settings;
create policy "admin full access on site_settings" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 4. SEED ADMIN EMAIL PLACEHOLDER
-- Replace 'YOUR_EMAIL_HERE' with your real Google login email before running!
-- ---------------------------------------------------------------------
insert into public.admins (email)
values (lower('YOUR_EMAIL_HERE'))
on conflict (email) do nothing;
