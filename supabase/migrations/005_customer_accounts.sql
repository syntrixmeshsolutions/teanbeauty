-- =====================================================================
-- TEA N BEAUTY - Migration 005: Customer Accounts & Authentication
-- 1. Link bookings to users: add user_id column and indices
-- 2. Trigger on auth.users to auto-populate profiles and link guest bookings
-- 3. Stored procedures for cancellation and rescheduling
-- 4. RLS policies for customers on bookings, items, and safety checks
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ADD USER_ID TO BOOKINGS
-- ---------------------------------------------------------------------
alter table bookings
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create index if not exists bookings_user_id_idx on bookings (user_id);
create index if not exists bookings_guest_email_idx on bookings (lower(guest_email));

-- ---------------------------------------------------------------------
-- 2. PROFILE AUTO-CREATION & GUEST BOOKING LINKING TRIGGER
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name  text;
  v_first_name text;
  v_last_name  text;
begin
  v_full_name  := coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '');
  v_first_name := split_part(v_full_name, ' ', 1);
  v_last_name  := nullif(trim(substr(v_full_name, length(v_first_name) + 1)), '');

  insert into public.profiles (id, first_name, last_name, email)
  values (new.id, v_first_name, v_last_name, new.email)
  on conflict (id) do update set
    first_name = coalesce(public.profiles.first_name, excluded.first_name),
    last_name  = coalesce(public.profiles.last_name, excluded.last_name),
    email      = coalesce(excluded.email, public.profiles.email),
    updated_at = now();

  -- Link any past guest bookings made with this email address
  if new.email is not null then
    update public.bookings
       set user_id = new.id,
           profile_id = coalesce(profile_id, new.id)
     where user_id is null
       and lower(guest_email) = lower(new.email);
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill any existing auth users to link their guest bookings right now
update public.bookings b
   set user_id = u.id,
       profile_id = coalesce(b.profile_id, u.id)
  from auth.users u
 where b.user_id is null
   and b.guest_email is not null
   and lower(b.guest_email) = lower(u.email);

-- ---------------------------------------------------------------------
-- 3. RLS POLICIES FOR CUSTOMERS
-- ---------------------------------------------------------------------
alter table bookings enable row level security;
alter table booking_items enable row level security;
alter table booking_safety_checks enable row level security;
alter table profiles enable row level security;

-- Profiles: customers can read and update their own profile
drop policy if exists "own profile read" on profiles;
create policy "own profile read" on profiles
  for select using (auth.uid() = id);

drop policy if exists "own profile update" on profiles;
create policy "own profile update" on profiles
  for update using (auth.uid() = id);

-- Bookings: read own bookings (linked by user_id, profile_id, or guest_email matching jwt email)
drop policy if exists "own bookings read" on bookings;
create policy "own bookings read" on bookings
  for select using (
    auth.uid() = user_id
    or auth.uid() = profile_id
    or (guest_email is not null and lower(guest_email) = lower(auth.jwt() ->> 'email'))
  );

-- Bookings: update own bookings (e.g. modify or cancel)
drop policy if exists "own bookings update" on bookings;
create policy "own bookings update" on bookings
  for update using (
    auth.uid() = user_id
    or auth.uid() = profile_id
    or (guest_email is not null and lower(guest_email) = lower(auth.jwt() ->> 'email'))
  );

-- Booking items: read items for own bookings
drop policy if exists "own booking items read" on booking_items;
create policy "own booking items read" on booking_items
  for select using (
    exists (
      select 1 from bookings b
       where b.id = booking_items.booking_id
         and (
           b.user_id = auth.uid()
           or b.profile_id = auth.uid()
           or (b.guest_email is not null and lower(b.guest_email) = lower(auth.jwt() ->> 'email'))
         )
    )
  );

-- Safety checks: read own safety checks
drop policy if exists "customer can read own safety check" on booking_safety_checks;
create policy "customer can read own safety check" on booking_safety_checks
  for select using (
    exists (
      select 1 from bookings b
       where b.id = booking_safety_checks.booking_id
         and (
           b.user_id = auth.uid()
           or b.profile_id = auth.uid()
           or (b.guest_email is not null and lower(b.guest_email) = lower(auth.jwt() ->> 'email'))
         )
    )
  );

-- ---------------------------------------------------------------------
-- 4. STORED PROCEDURE: CANCEL BOOKING (AUTHENTICATED)
-- ---------------------------------------------------------------------
create or replace function cancel_booking_authenticated(
  p_booking_id uuid,
  p_user_id    uuid,
  p_reason     text default null
)
returns bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  s site_settings%rowtype;
  b bookings;
begin
  select * into s from site_settings where id = 1;

  select * into b from bookings
   where id = p_booking_id
     and (
       user_id = p_user_id
       or profile_id = p_user_id
       or lower(guest_email) in (select lower(email) from auth.users where id = p_user_id)
     )
   for update;

  if not found then
    raise exception 'booking_not_found';
  end if;

  if b.status = 'confirmed'
     and b.start_at - now() < make_interval(hours => s.cancellation_cutoff_hours) then
    raise exception 'too_late_to_cancel';
  end if;

  if b.status not in ('held', 'confirmed') then
    raise exception 'not_cancellable';
  end if;

  update bookings
     set status = 'cancelled',
         cancelled_at = now(),
         cancel_reason = coalesce(p_reason, 'cancelled_by_customer'),
         updated_at = now()
   where id = b.id
   returning * into b;

  return b;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. STORED PROCEDURE: RESCHEDULE BOOKING (AUTHENTICATED)
-- ---------------------------------------------------------------------
create or replace function reschedule_booking(
  p_booking_id   uuid,
  p_user_id      uuid,
  p_new_start_at timestamptz
)
returns bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  s             site_settings%rowtype;
  b             bookings;
  v_block_min   int;
  v_day         date;
  v_open        time;
  v_close       time;
begin
  select * into s from site_settings where id = 1;

  -- 1. Verify ownership and status
  select * into b from bookings
   where id = p_booking_id
     and (
       user_id = p_user_id
       or profile_id = p_user_id
       or lower(guest_email) in (select lower(email) from auth.users where id = p_user_id)
     )
   for update;

  if not found then
    raise exception 'booking_not_found';
  end if;

  if b.status <> 'confirmed' then
    raise exception 'not_reschedulable';
  end if;

  -- 2. Verify cancellation cutoff (must be >= 24h notice to reschedule online)
  if b.start_at - now() < make_interval(hours => s.cancellation_cutoff_hours) then
    raise exception 'too_late_to_reschedule';
  end if;

  -- 3. Calculate total block minutes of all items in this booking
  select coalesce(sum(block_minutes), 0)
    into v_block_min
    from booking_items
   where booking_id = b.id;

  if v_block_min <= 0 then
    raise exception 'invalid_booking_items';
  end if;

  -- 4. Verify new date is within booking window
  v_day := (p_new_start_at at time zone s.timezone)::date;
  if v_day < (now() at time zone s.timezone)::date or v_day > (now() at time zone s.timezone)::date + s.max_advance_days then
    raise exception 'date_out_of_range';
  end if;

  -- 5. Verify salon business hours for that day
  select bh.open_time, bh.close_time
    into v_open, v_close
    from business_hours bh
   where bh.weekday = extract(isodow from v_day)::int;

  if not found or v_open is null or v_close is null or v_close <= v_open then
    raise exception 'salon_closed';
  end if;

  -- Verify within operating hours and minimum notice
  if p_new_start_at < now() + make_interval(mins => s.min_notice_minutes) then
    raise exception 'insufficient_notice';
  end if;

  if (p_new_start_at at time zone s.timezone)::time < v_open or
     ((p_new_start_at + make_interval(mins => v_block_min)) at time zone s.timezone)::time > v_close then
    raise exception 'outside_business_hours';
  end if;

  -- 6. Verify salon is not closed for time off
  if exists (
    select 1 from time_off t
     where tstzrange(t.start_at, t.end_at)
         && tstzrange(p_new_start_at, p_new_start_at + make_interval(mins => v_block_min))
  ) then
    raise exception 'slot_unavailable';
  end if;

  -- 7. Check no clash with other bookings (excluding itself!)
  if exists (
    select 1 from bookings other
     where other.id <> b.id
       and (other.status = 'confirmed'
            or (other.status = 'held' and other.hold_expires_at > now()))
       and tstzrange(other.start_at, other.blocked_until)
           && tstzrange(p_new_start_at, p_new_start_at + make_interval(mins => v_block_min + s.buffer_minutes))
  ) then
    raise exception 'slot_unavailable';
  end if;

  -- 8. Apply reschedule atomically
  begin
    update bookings
       set start_at      = p_new_start_at,
           end_at        = p_new_start_at + make_interval(mins => v_block_min),
           blocked_until = p_new_start_at + make_interval(mins => v_block_min + s.buffer_minutes),
           updated_at    = now()
     where id = b.id
     returning * into b;
  exception when exclusion_violation then
    raise exception 'slot_unavailable';
  end;

  return b;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. PERMISSIONS
-- ---------------------------------------------------------------------
revoke all on function cancel_booking_authenticated(uuid, uuid, text) from public, anon;
grant execute on function cancel_booking_authenticated(uuid, uuid, text) to authenticated, service_role;

revoke all on function reschedule_booking(uuid, uuid, timestamptz) from public, anon;
grant execute on function reschedule_booking(uuid, uuid, timestamptz) to authenticated, service_role;
