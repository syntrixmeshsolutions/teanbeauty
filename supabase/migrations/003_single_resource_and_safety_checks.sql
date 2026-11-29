-- =====================================================================
-- TEA N BEAUTY - Migration 003: Single Resource & Safety Checks
-- 1. Remove stylists/staff completely:
--    - Drop staff_for_services function
--    - Drop staff_services table
--    - Update business_hours to salon-level (drop staff_id)
--    - Update time_off to salon-level (drop staff_id)
--    - Remove staff_id from bookings
--    - Drop staff table
-- 2. Single-resource availability & exclusion constraint:
--    - Enforce no overlapping bookings across the entire salon (GIST constraint)
--    - Update get_available_slots(p_date date, p_block_minutes int)
--    - Update create_booking_hold(p_start_at timestamptz, p_items jsonb, p_profile_id uuid)
-- 3. Safety checks storage & RLS:
--    - Create booking_safety_checks table linked to bookings
--    - RLS policy: customer can read own safety checks, service_role/admins can read/write
--    - Update confirm_booking to store safety check answers in booking_safety_checks
-- =====================================================================

create extension if not exists btree_gist;

-- ---------------------------------------------------------------------
-- 1. CLEAN UP OBSOLETE STAFF HELPER FUNCTIONS & POLICIES
-- ---------------------------------------------------------------------
drop function if exists staff_for_services(uuid[]);
drop function if exists get_available_slots(date, int, uuid, uuid[]);
drop function if exists create_booking_hold(timestamptz, jsonb, uuid, uuid);
drop function if exists confirm_booking(uuid, uuid, text, text, text, text, text, boolean);

-- ---------------------------------------------------------------------
-- 2. REMOVE STAFF TABLES AND DEPENDENCIES
-- ---------------------------------------------------------------------
drop table if exists staff_services cascade;

-- Business hours: convert to single-resource salon hours
-- Keep 1 distinct row per weekday (Monday=1 .. Saturday=6, 10:00 - 18:00)
delete from business_hours
 where id not in (
   select distinct on (weekday) id from business_hours order by weekday, open_time
 );
alter table business_hours drop constraint if exists business_hours_staff_id_weekday_key;
alter table business_hours drop column if exists staff_id;
alter table business_hours drop constraint if exists business_hours_weekday_unique;
alter table business_hours add constraint business_hours_weekday_unique unique (weekday);

-- If no business hours exist, seed standard salon hours (Mon-Sat 10:00-18:00)
insert into business_hours (weekday, open_time, close_time)
select d, time '10:00', time '18:00'
  from generate_series(1, 6) as d
on conflict (weekday) do nothing;

-- Time off: salon-level closures (drop staff_id column)
alter table time_off drop column if exists staff_id;

-- Bookings: remove old multi-staff exclusion constraint and staff_id column
alter table bookings drop constraint if exists no_overlapping_bookings;
alter table bookings drop column if exists staff_id;

-- Drop staff table
drop table if exists staff cascade;

-- Clean up any historical overlapping test holds so the new constraint builds cleanly
update bookings
   set status = 'cancelled', cancel_reason = 'migrated_to_single_resource', updated_at = now()
 where status in ('held', 'confirmed')
   and id in (
     select b1.id from bookings b1
       join bookings b2 on b1.id <> b2.id
        and b2.status in ('held', 'confirmed')
        and tstzrange(b1.start_at, b1.blocked_until) && tstzrange(b2.start_at, b2.blocked_until)
        and b1.created_at > b2.created_at
   );

-- ---------------------------------------------------------------------
-- 3. SINGLE-RESOURCE EXCLUSION CONSTRAINT
-- Strictly enforces: ONLY ONE booking can exist at any time salon-wide.
-- blocked_until = end_at + 10 minute buffer.
-- Cancelled and expired bookings do not block slots.
-- ---------------------------------------------------------------------
alter table bookings
  add constraint no_overlapping_bookings
  exclude using gist (
    tstzrange(start_at, blocked_until) with &&
  )
  where (status in ('held', 'confirmed'));

-- ---------------------------------------------------------------------
-- 4. SAFETY CHECK STORAGE AND RLS
-- ---------------------------------------------------------------------
create table if not exists booking_safety_checks (
  id                 uuid primary key default gen_random_uuid(),
  booking_id         uuid not null unique references bookings(id) on delete cascade,
  allergies          text,
  skin_conditions    text,
  pregnancy          text,
  recent_treatments  text,
  other_notes        text,
  confirmed_accurate boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

alter table booking_safety_checks enable row level security;

drop policy if exists "customer can read own safety check" on booking_safety_checks;
create policy "customer can read own safety check" on booking_safety_checks
  for select using (
    exists (
      select 1 from bookings b
       where b.id = booking_safety_checks.booking_id
         and b.profile_id = auth.uid()
    )
  );

grant all on table booking_safety_checks to service_role;

-- ---------------------------------------------------------------------
-- 5. SINGLE-RESOURCE AVAILABILITY FUNCTION
-- ---------------------------------------------------------------------
create or replace function get_available_slots(
  p_date          date,
  p_block_minutes int
)
returns table (slot_start timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s       site_settings%rowtype;
  v_today date;
  v_open  time;
  v_close time;
begin
  select * into s from site_settings where id = 1;
  v_today := (now() at time zone s.timezone)::date;

  if p_date < v_today or p_date > v_today + s.max_advance_days then
    return;
  end if;

  select bh.open_time, bh.close_time
    into v_open, v_close
    from business_hours bh
   where bh.weekday = extract(isodow from p_date)::int;

  if not found or v_open is null or v_close is null or v_close <= v_open then
    return;
  end if;

  return query
  select g.slot
    from generate_series(
        (p_date + v_open) at time zone s.timezone,
        (p_date + v_close) at time zone s.timezone
            - make_interval(mins => p_block_minutes),
        make_interval(mins => s.slot_interval_minutes)
    ) as g(slot)
   where
     -- minimum notice
     g.slot >= now() + make_interval(mins => s.min_notice_minutes)
     -- not during salon closure / holiday
     and not exists (
            select 1 from time_off t
             where tstzrange(t.start_at, t.end_at)
                 && tstzrange(g.slot, g.slot + make_interval(mins => p_block_minutes)))
     -- not clashing with existing booking (including buffer)
     and not exists (
            select 1 from bookings b
             where (b.status = 'confirmed'
                    or (b.status = 'held' and b.hold_expires_at > now()))
               and tstzrange(b.start_at, b.blocked_until)
                   && tstzrange(g.slot,
                        g.slot + make_interval(mins => p_block_minutes + s.buffer_minutes)))
   order by g.slot;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. SINGLE-RESOURCE HOLD FUNCTION
-- ---------------------------------------------------------------------
create or replace function create_booking_hold(
  p_start_at   timestamptz,
  p_items      jsonb,
  p_profile_id uuid default null
)
returns bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  s         site_settings%rowtype;
  v_block   int;
  v_total   int;
  v_ids     uuid[];
  v_booking bookings;
  v_day     date;
begin
  select * into s from site_settings where id = 1;
  perform expire_stale_holds();

  select q.block_minutes, q.total_cents, q.service_ids
    into v_block, v_total, v_ids
    from quote_booking(p_items) q;

  v_day := (p_start_at at time zone s.timezone)::date;

  if not exists (
    select 1 from get_available_slots(v_day, v_block) a
     where a.slot_start = p_start_at
  ) then
    raise exception 'slot_unavailable';
  end if;

  begin
    insert into bookings (profile_id, start_at, end_at, blocked_until,
                          status, hold_expires_at, total_cents)
    values (p_profile_id, p_start_at,
            p_start_at + make_interval(mins => v_block),
            p_start_at + make_interval(mins => v_block + s.buffer_minutes),
            'held', now() + make_interval(mins => s.hold_minutes), v_total)
    returning * into v_booking;
  exception when exclusion_violation then
    raise exception 'slot_unavailable';
  end;

  insert into booking_items (booking_id, service_id, option_id, service_name,
                             option_label, price_cents, block_minutes)
  select v_booking.id, sv.id, so.id, sv.name, so.label,
         coalesce(sv.price_cents, 0) + coalesce(so.price_adjustment_cents, 0),
         sv.block_minutes + coalesce(so.duration_adjustment_min, 0)
    from jsonb_array_elements(p_items) e
    join services sv on sv.id = (e->>'service_id')::uuid
    left join service_options so on so.id = nullif(e->>'option_id', '')::uuid;

  return v_booking;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. CONFIRM BOOKING FUNCTION (WITH SAFETY CHECKS)
-- ---------------------------------------------------------------------
create or replace function confirm_booking(
  p_booking_id          uuid,
  p_manage_token        uuid,
  p_name                text,
  p_email               text,
  p_mobile              text,
  p_allergies           text    default null,
  p_skin_conditions     text    default null,
  p_pregnancy           text    default null,
  p_recent_treatments   text    default null,
  p_other_notes         text    default null,
  p_confirmed_accurate  boolean default true
)
returns bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  b bookings;
begin
  perform expire_stale_holds();

  select * into b from bookings
   where id = p_booking_id and manage_token = p_manage_token
   for update;
  if not found then raise exception 'booking_not_found'; end if;
  if b.status <> 'held' then raise exception 'hold_expired'; end if;

  update bookings
     set status = 'confirmed',
         hold_expires_at = null,
         guest_name = p_name,
         guest_email = p_email,
         guest_mobile = p_mobile,
         notes = p_other_notes,
         allergy_notes = p_allergies,
         safety_consent = p_confirmed_accurate,
         updated_at = now()
   where id = b.id
   returning * into b;

  insert into booking_safety_checks (
    booking_id,
    allergies,
    skin_conditions,
    pregnancy,
    recent_treatments,
    other_notes,
    confirmed_accurate
  )
  values (
    b.id,
    p_allergies,
    p_skin_conditions,
    p_pregnancy,
    p_recent_treatments,
    p_other_notes,
    p_confirmed_accurate
  )
  on conflict (booking_id) do update set
    allergies = excluded.allergies,
    skin_conditions = excluded.skin_conditions,
    pregnancy = excluded.pregnancy,
    recent_treatments = excluded.recent_treatments,
    other_notes = excluded.other_notes,
    confirmed_accurate = excluded.confirmed_accurate,
    updated_at = now();

  return b;
end;
$$;

-- ---------------------------------------------------------------------
-- 8. PERMISSIONS
-- ---------------------------------------------------------------------
revoke all on function get_available_slots(date, int) from public, anon, authenticated;
grant execute on function get_available_slots(date, int) to service_role;

revoke all on function create_booking_hold(timestamptz, jsonb, uuid) from public, anon, authenticated;
grant execute on function create_booking_hold(timestamptz, jsonb, uuid) to service_role;

revoke all on function confirm_booking(uuid, uuid, text, text, text, text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function confirm_booking(uuid, uuid, text, text, text, text, text, text, text, text, boolean) to service_role;
